"""Jogo novo no GitHub entra SOZINHO no Gerador.

Antes, jogo novo só aparecia no Gerador depois de alguém escrever a ficha
dele à mão em core/gerador_apk.VARIANTES. Agora o site olha o GitHub:

  1. lista os repositórios do dono (GERADOR_GITHUB_DONOS);
  2. em cada um que ainda não conhece -- ou que recebeu código novo desde a
     última olhada (o `pushed_at` do GitHub mudou) -- procura o
     `project.godot` perto da raiz (até 3 pastas de profundidade);
  3. achou: lê do próprio projeto o nome, o motor (Godot 3 ou 4) e os
     presets do `export_presets.cfg`, e o jogo passa a sair no Gerador.
     Sem preset para uma plataforma, a versão vai com o preset VAZIO: o
     Gerador cria o preset e coloca a trava de licença na hora de montar.

O que foi olhado fica em core.models.JogoDescoberto (inclusive o que NÃO é
jogo, para não ser olhado de novo a cada procura). A procura acontece quando
o Gerador pede a lista de jogos (GET /api/v1/gerador/jogos/) e a última foi
há mais de INTERVALO_S; `?atualizar=1` procura na hora. Se o GitHub falhar,
nada quebra: a lista que o site já conhece continua valendo.

O que fica FORA: repositório arquivado, fork, os que já têm ficha no catálogo
fixo (core/gerador_apk.VARIANTES e VARIANTES_GUARDADAS), o repositório do
próprio Gerador e os de GERADOR_GITHUB_IGNORAR. No painel (Licenças das máquinas) dá para ocultar um
jogo, trocar o nome que aparece e mandar procurar agora.

A listagem dos repositórios usa a API do GitHub (não tem outro jeito), que
sem token tem cota de 60 consultas por hora por endereço. Uma procura em
que nada mudou custa UMA consulta por dono; com o GERADOR_GITHUB_TOKEN a
cota deixa de ser assunto e os repositórios podem ser privados.
"""
from __future__ import annotations

import hashlib
import logging
import re
from concurrent.futures import ThreadPoolExecutor
from datetime import timedelta
from urllib.parse import quote

from django.conf import settings
from django.core.cache import cache
from django.db import DatabaseError, IntegrityError, transaction
from django.utils import timezone
from django.utils.text import slugify

from core import arena, gerador_apk
from core.gerador_apk import ErroFonte

log = logging.getLogger(__name__)

#: De quanto em quanto tempo o site procura sozinho (quando o Gerador pede a lista).
INTERVALO_S = 10 * 60
#: Depois de uma procura que falhou, tenta de novo mais cedo.
INTERVALO_APOS_FALHA_S = 3 * 60
#: "Procurar agora" (?atualizar=1 ou o botão do painel) não passa disto.
INTERVALO_FORCADO_S = 30
#: Quantos repositórios novos ou mudados o site olha por procura (os de envio mais recente primeiro).
MAX_INSPECOES = 12
#: Um repositório cuja olhada falhou só é olhado de novo depois disto.
ESPERA_APOS_ERRO = timedelta(minutes=30)
#: Até onde o project.godot pode estar ("a/b/project.godot" = 3).
PROFUNDIDADE = 3
#: Por quantos segundos a lista dos descobertos fica na memória do servidor.
LEMBRAR_LISTA_S = 20
#: Páginas de 100 repositórios lidas por dono.
MAX_PAGINAS = 5

#: Repositórios que não são jogo do Gerador mesmo tendo projeto Godot
#: (cópias antigas de jogos que já estão no catálogo). GERADOR_GITHUB_IGNORAR soma a estes.
IGNORAR_PADRAO = ("beta-advanced", "boliche2-and", "beta-13")

#: Como cada plataforma aparece no nome da versão e para qual aparelho é.
ROTULOS = {
    "android": ("TV Box", "TV Box Android"),
    "windows": ("Windows (.exe)", "PC Windows 64 bits"),
}
#: O "platform=" do export_presets.cfg -> a plataforma do Gerador.
PLATAFORMA_DO_PRESET = {"android": "android", "windows desktop": "windows"}
#: O que aparece no Gerador embaixo do nome de um jogo que entrou sozinho.
MAQUINA = "Jogo novo (entrou pelo GitHub)"

#: Cores para os jogos novos (a mesma para o mesmo jogo, sempre).
PALETA = ("#22d3ee", "#a78bfa", "#f472b6", "#34d399", "#fbbf24", "#60a5fa", "#fb7185", "#4ade80", "#f97316", "#38bdf8")

_CHAVE_LISTA = "gerador:descobertos"
_CHAVE_VEZ = "gerador:descoberta:vez"
_CHAVE_FORCADA = "gerador:descoberta:forcada"
_CHAVE_RODANDO = "gerador:descoberta:rodando"
_CHAVE_ESTADO = "gerador:descoberta:estado"

_DONO = re.compile(r"^[A-Za-z0-9](?:[A-Za-z0-9-]{0,38})$")


# ---------------------------------------------------------------- configuração

def _lista_da_configuracao(nome: str) -> list:
    bruto = getattr(settings, nome, "") or ""
    if isinstance(bruto, (list, tuple)):
        partes = [str(p) for p in bruto]
    else:
        partes = str(bruto).replace(";", ",").split(",")
    return [p.strip() for p in partes if p.strip()]


def donos() -> list:
    """De quem são os repositórios olhados (GERADOR_GITHUB_DONOS). Vazio = a procura fica desligada."""
    return [d for d in _lista_da_configuracao("GERADOR_GITHUB_DONOS") if _DONO.match(d)]


def _ignorados() -> set:
    nomes = set(IGNORAR_PADRAO) | set(_lista_da_configuracao("GERADOR_GITHUB_IGNORAR"))
    return {n.lower() for n in nomes}


def _repos_fixos() -> set:
    """Os repositórios que já têm ficha escrita à mão -- em uso ou guardada -- e o do próprio Gerador."""
    fixos = gerador_apk.repositorios_com_ficha()
    app = (getattr(settings, "GERADOR_APP_REPO", "") or "").strip().lower()
    if app:
        fixos.add(app)
    return fixos


def _slugs_fixos() -> set:
    return set(arena.JOGOS_POR_SLUG) | {j["slug"] for j in gerador_apk.EXTRAS} | {v["jogo"] for v in gerador_apk.VARIANTES}


# ---------------------------------------------------------------- ler o projeto

def _texto(valor: str) -> str:
    """O conteúdo de um valor entre aspas do Godot ("Galáxia X" -> Galáxia X), sem caractere invisível."""
    valor = (valor or "").strip()
    if len(valor) >= 2 and valor[0] == '"' and valor[-1] == '"':
        valor = valor[1:-1].replace('\\"', '"').replace("\\\\", "\\")
    # o nome vem de um arquivo do repositório e vai para a tela do Gerador e do painel
    return "".join(c for c in valor if c.isprintable()).strip()


def _linhas_por_secao(texto: str):
    """(seção, chave, valor) de um arquivo de configuração do Godot (project.godot, export_presets.cfg)."""
    secao = ""
    for linha in (texto or "").splitlines():
        linha = linha.strip()
        if not linha or linha[0] == ";":
            continue
        if linha[0] == "[" and linha[-1] == "]":
            secao = linha[1:-1].strip()
            continue
        chave, igual, valor = linha.partition("=")
        if igual:
            yield secao, chave.strip(), valor.strip()


def ler_projeto(texto: str) -> dict:
    """O que o site precisa saber de um project.godot.

    {"nome", "motor", "renderizador", "sem_montagem"}: o motor é "3.6"
    (config_version 4), "4.6.1" (config_version 5, salvo até o Godot 4.6) ou
    "" -- e aí "sem_montagem" diz por quê.
    """
    dados = {}
    for secao, chave, valor in _linhas_por_secao(texto):
        dados.setdefault((secao, chave), valor)
    try:
        versao_config = int(dados.get(("", "config_version"), "") or 0)
    except ValueError:
        versao_config = 0
    nome = _texto(dados.get(("application", "config/name"), ""))[:120]
    marcas = re.findall(r'"([^"]*)"', dados.get(("application", "config/features"), ""))

    motor, motivo, renderizador = "", "", ""
    if versao_config == 4:
        motor = "3.6"
        renderizador = _texto(dados.get(("rendering", "quality/driver/driver_name"), "")).lower() or "gles3"
    elif versao_config == 5:
        salvo_em = next((m for m in marcas if re.fullmatch(r"\d+\.\d+", m)), "")
        if salvo_em and tuple(int(p) for p in salvo_em.split(".")) > (4, 6):
            motivo = f"O jogo foi salvo no Godot {salvo_em}, mais novo que o 4.6.1 que o Gerador usa."
        else:
            motor = "4.6.1"
        renderizador = _texto(dados.get(("rendering", "renderer/rendering_method"), "")).lower()
        if not renderizador:
            marcas_min = {m.lower() for m in marcas}
            if "gl compatibility" in marcas_min:
                renderizador = "gl_compatibility"
            elif "mobile" in marcas_min:
                renderizador = "mobile"
            else:
                renderizador = "forward_plus"
    elif versao_config > 5:
        motivo = "O jogo foi feito num Godot mais novo do que os que o Gerador monta (3.6 e 4.6.1)."
    elif versao_config > 0:
        motivo = "O jogo foi feito num Godot antigo (anterior ao 3), que o Gerador não monta."
    else:
        motivo = "Não deu para ler a versão do Godot no project.godot do jogo."
    return {"nome": nome, "motor": motor, "renderizador": renderizador[:30], "sem_montagem": motivo}


def ler_presets(texto: str) -> list:
    """Os presets do export_presets.cfg que o Gerador usa: [{"nome", "plataforma"}], na ordem do arquivo."""
    presets, achados = [], {}
    for secao, chave, valor in _linhas_por_secao(texto):
        # só a seção do preset ("[preset.0]"); as opções dele ("[preset.0.options]") não interessam
        if re.fullmatch(r"preset\.\d+", secao) and chave in ("name", "platform"):
            achados.setdefault(secao, {}).setdefault(chave, _texto(valor))
    for preset in achados.values():
        plataforma = PLATAFORMA_DO_PRESET.get((preset.get("platform") or "").lower())
        nome = (preset.get("name") or "")[:120]
        if plataforma and nome:
            presets.append({"nome": nome, "plataforma": plataforma})
    return presets


def _monta_sem_preset(motor: str, plataforma: str, renderizador: str) -> bool:
    """O Gerador consegue criar sozinho o preset desta plataforma?

    Godot 3: Android (TV Box) e Windows. Godot 4: Windows sempre; Android só
    se o jogo usa o renderizador de celular ou o de compatibilidade (o
    Forward+ é de computador -- TV Box não roda).
    """
    if motor == "3.6":
        return True
    if motor == "4.6.1":
        return plataforma == "windows" or renderizador in ("mobile", "gl_compatibility")
    return False


def variantes_de(jogo: dict) -> list:
    """As versões de montagem de um jogo descoberto, no formato de core/gerador_apk.VARIANTES."""
    if not jogo.get("motor") or not jogo.get("slug"):
        return []
    variantes = []
    for plataforma in gerador_apk.PLATAFORMAS:
        preset = next((p["nome"] for p in jogo.get("presets") or []
                       if isinstance(p, dict) and p.get("plataforma") == plataforma and p.get("nome")), None)
        if preset is None:
            if not _monta_sem_preset(jogo["motor"], plataforma, jogo.get("renderizador") or ""):
                continue
            preset = ""       # o Gerador cria o preset e coloca a trava
        rotulo, aparelho = ROTULOS[plataforma]
        variantes.append({
            "id": f"{jogo['slug']}-{plataforma}", "jogo": jogo["slug"], "nome": f"{jogo['titulo']} — {rotulo}",
            "repo": jogo["repo"], "ref": jogo["ref"], "pasta": jogo.get("pasta") or "",
            "motor": jogo["motor"], "preset": preset, "plataforma": plataforma, "aparelho": aparelho,
        })
    return variantes


def cor_do_slug(slug: str) -> str:
    return PALETA[int(hashlib.sha256((slug or "").encode()).hexdigest()[:8], 16) % len(PALETA)]


# ---------------------------------------------------------------- a lista (para o catálogo)

def esquecer_lista():
    """Joga fora a lista lembrada (chamado sempre que um JogoDescoberto muda)."""
    cache.delete(_CHAVE_LISTA)


def jogos_descobertos(incluir_ocultos: bool = False) -> list:
    """Os jogos que entraram sozinhos, prontos para o catálogo do Gerador.

    Cada um: {"slug", "titulo", "maquina", "cor", "repo", "ref", "pasta",
    "motor", "oculto", "e_jogo", "sem_montagem", "variantes"}. Ficam de fora
    os que hoje já têm ficha fixa (mesmo repositório ou mesmo slug). Sem
    `incluir_ocultos`, só os que aparecem no Gerador (é jogo e não está
    oculto). Se a tabela ainda não existe (site no ar antes do migrate),
    devolve lista vazia.
    """
    lista = cache.get(_CHAVE_LISTA)
    if lista is None:
        from core.models import JogoDescoberto
        from core.objetos_3d import tabela_pronta

        if not tabela_pronta(JogoDescoberto):      # site no ar antes do migrate
            return []
        try:
            linhas = list(
                JogoDescoberto.objects.exclude(slug__isnull=True).exclude(slug="")
                .values("slug", "titulo", "cor", "repo", "ref", "pasta", "motor", "renderizador",
                        "presets", "oculto", "e_jogo", "sem_montagem")
                .order_by("titulo", "repo")
            )
        except DatabaseError:
            return []
        fixos, slugs = _repos_fixos(), _slugs_fixos()
        lista = []
        for j in linhas:
            if j["repo"].lower() in fixos or j["slug"] in slugs:
                continue
            j["titulo"] = j["titulo"] or j["repo"].split("/")[-1]
            j["cor"] = j["cor"] or cor_do_slug(j["slug"])
            j["maquina"] = MAQUINA
            j["variantes"] = variantes_de(j) if j["e_jogo"] else []
            if j["e_jogo"] and not j["variantes"] and not j["sem_montagem"]:
                j["sem_montagem"] = "Sem montagem que o Gerador saiba fazer."
            lista.append(j)
        cache.set(_CHAVE_LISTA, lista, LEMBRAR_LISTA_S)
    if incluir_ocultos:
        return lista
    return [j for j in lista if j["e_jogo"] and not j["oculto"]]


# ---------------------------------------------------------------- GitHub

def _pedir(url: str, timeout: float, aceita: str = "", com_api: bool = True):
    if com_api:
        cab = gerador_apk._cabecalhos_github()
    else:
        cab = {"User-Agent": "lazer-sport-gerador"}
    if aceita:
        cab["Accept"] = aceita
    return gerador_apk._pedir_ao_github(url, timeout, headers=cab)


def _recusa(r, o_que: str) -> ErroFonte:
    """O motivo, em português, de o GitHub não ter respondido 200."""
    if r.status_code in (403, 429) and str((r.headers or {}).get("x-ratelimit-remaining", "")) == "0":
        return ErroFonte("O GitHub limitou as consultas do servidor por agora (cota por hora). "
                         "A procura tenta de novo sozinha; com o GERADOR_GITHUB_TOKEN isso não acontece.")
    if r.status_code in (401, 403):
        return ErroFonte(f"O GitHub recusou o acesso ao {o_que} (HTTP {r.status_code}). Confira o GERADOR_GITHUB_TOKEN.")
    return ErroFonte(f"O GitHub respondeu HTTP {r.status_code} ao {o_que}.")


def _listar_repos(timeout: float) -> list:
    """Os repositórios dos donos, como o GitHub os lista agora (o de envio mais recente primeiro)."""
    meus = {d.lower() for d in donos()}
    fontes = [f"https://api.github.com/users/{d}/repos?type=owner&sort=pushed&per_page=100" for d in donos()]
    if gerador_apk.github_configurado():
        # só com o token aparecem os PRIVADOS
        fontes.append("https://api.github.com/user/repos?sort=pushed&per_page=100"
                      "&affiliation=owner,collaborator,organization_member")
    achados = {}
    for base in fontes:
        for pagina in range(1, MAX_PAGINAS + 1):
            r = _pedir(f"{base}&page={pagina}", timeout)
            if r.status_code != 200:
                raise _recusa(r, "listar os repositórios")
            try:
                itens = r.json()
            except ValueError as exc:
                raise ErroFonte("O GitHub devolveu a lista de repositórios em formato inesperado.") from exc
            if not isinstance(itens, list):
                raise ErroFonte("O GitHub devolveu a lista de repositórios em formato inesperado.")
            for item in itens:
                if not isinstance(item, dict):
                    continue
                nome = str(item.get("full_name") or "")
                dono = str((item.get("owner") or {}).get("login") or nome.split("/")[0])
                ref = str(item.get("default_branch") or "main")
                if dono.lower() not in meus or not gerador_apk._REPO.match(nome) or not gerador_apk._REF.match(ref):
                    continue
                achados[nome.lower()] = {
                    "repo": nome, "ref": ref, "github_id": item.get("id") if isinstance(item.get("id"), int) else None,
                    "pushed_at": str(item.get("pushed_at") or "")[:40],
                    "fora": bool(item.get("archived") or item.get("fork") or item.get("disabled")),
                }
            if len(itens) < 100:
                break
    return sorted(achados.values(), key=lambda i: i["pushed_at"], reverse=True)


def _ler_arquivo(repo: str, ref: str, caminho: str, timeout: float):
    """O texto de um arquivo do repositório; None se o arquivo não existe.

    Sem token vem do endereço público dos arquivos (não gasta a cota da
    API); com token vem pela API, que também abre repositório privado.
    """
    if gerador_apk.github_configurado():
        r = _pedir(f"https://api.github.com/repos/{repo}/contents/{quote(caminho)}?ref={quote(ref, safe='')}",
                   timeout, aceita="application/vnd.github.raw+json")
    else:
        r = _pedir(f"https://raw.githubusercontent.com/{repo}/{quote(ref)}/{quote(caminho)}", timeout, com_api=False)
    if r.status_code == 404:
        return None
    if r.status_code != 200:
        raise _recusa(r, f"ler {caminho} de {repo}")
    return (r.text or "")[:400_000]


def _caminho_limpo(caminho: str) -> bool:
    """Um caminho comum de arquivo (a pasta dele vai para o Gerador, que a abre dentro do zip do jogo)."""
    return bool(caminho) and "\\" not in caminho and not caminho.startswith("/") \
        and all(p not in ("", ".", "..") and p.isprintable() for p in caminho.split("/"))


def _inspecionar(repo: str, ref: str, timeout: float) -> dict:
    """Olha UM repositório: é jogo? De qual Godot? Com quais presets?

    {"e_jogo": False, "aviso"} ou {"e_jogo": True, "pasta", "nome", "motor",
    "renderizador", "presets", "sem_montagem"}. Problema com o GitHub vira ErroFonte.
    """
    r = _pedir(f"https://api.github.com/repos/{repo}/git/trees/{quote(ref, safe='')}?recursive=1", timeout)
    if r.status_code in (404, 409):      # repositório vazio (ou a branch ainda não existe)
        return {"e_jogo": False, "aviso": "", "vazio": True}
    if r.status_code != 200:
        raise _recusa(r, f"olhar os arquivos de {repo}")
    try:
        corpo = r.json()
        arvore = corpo.get("tree") or []
    except (ValueError, AttributeError) as exc:
        raise ErroFonte(f"O GitHub devolveu os arquivos de {repo} em formato inesperado.") from exc
    arquivos = {str(a.get("path") or "") for a in arvore if isinstance(a, dict) and a.get("type") == "blob"}
    projetos = sorted(
        (c for c in arquivos if c.rsplit("/", 1)[-1] == "project.godot" and c.count("/") < PROFUNDIDADE
         and _caminho_limpo(c)),
        key=lambda c: (c.count("/"), c),
    )
    if not projetos:
        aviso = ""
        if corpo.get("truncated"):
            aviso = "O GitHub cortou a lista de arquivos; se for jogo, o project.godot precisa estar perto da raiz."
        return {"e_jogo": False, "aviso": aviso}
    caminho = projetos[0]
    pasta = caminho.rsplit("/", 1)[0] if "/" in caminho else ""
    texto = _ler_arquivo(repo, ref, caminho, timeout)
    if texto is None:
        raise ErroFonte(f"O GitHub não entregou o project.godot de {repo}.")
    projeto = ler_projeto(texto)
    presets = []
    caminho_presets = f"{pasta}/export_presets.cfg" if pasta else "export_presets.cfg"
    if caminho_presets in arquivos:
        presets = ler_presets(_ler_arquivo(repo, ref, caminho_presets, timeout) or "")
    return {"e_jogo": True, "pasta": pasta[:200], "presets": presets, **projeto}


# ---------------------------------------------------------------- a procura

def _nome_do_repo(repo: str) -> str:
    return repo.split("/")[-1].replace("-", " ").replace("_", " ").strip().title()


def _slug_livre(titulo: str, repo: str, ocupados: set) -> str:
    """Um slug que ninguém usa. Cabe com folga nos 60 caracteres do id da versão ("<slug>-android")."""
    base = slugify(titulo)[:46].strip("-") or slugify(repo.split("/")[-1])[:46].strip("-") or "jogo"
    candidato, n = base, 2
    while candidato in ocupados or any(f"{candidato}-{p}" in gerador_apk.ids_com_ficha() for p in gerador_apk.PLATAFORMAS):
        candidato = f"{base}-{n}"
        n += 1
    return candidato


def _guardar_estado(**estado) -> dict:
    estado.setdefault("quando", timezone.now().isoformat())
    cache.set(_CHAVE_ESTADO, estado, 24 * 3600)
    return estado


def estado_da_procura() -> dict:
    """O resultado da última procura DESTE servidor ({} se ainda não houve)."""
    return cache.get(_CHAVE_ESTADO) or {}


def procurar(timeout: float = 5.0) -> dict:
    """Uma procura inteira no GitHub. Nunca levanta erro.

    Devolve (e guarda para o painel) {"ok", "erro", "novos": [nomes],
    "olhados": quantos repositórios foram abertos, "faltam": quantos ficaram
    para a próxima, "quando"}.
    """
    from core.models import JogoDescoberto
    from core.objetos_3d import tabela_pronta

    if not donos():
        return {"ok": False, "erro": "A procura está desligada (GERADOR_GITHUB_DONOS vazio).",
                "novos": [], "olhados": 0, "faltam": 0, "quando": ""}
    if not tabela_pronta(JogoDescoberto):
        return _guardar_estado(ok=False, erro="O banco ainda não tem a tabela dos jogos descobertos (falta o migrate).",
                               novos=[], olhados=0, faltam=0)
    try:
        repos = _listar_repos(timeout)
    except ErroFonte as exc:
        log.warning("Gerador: a procura de jogos novos não conseguiu listar os repositórios: %s", exc)
        return _guardar_estado(ok=False, erro=str(exc), novos=[], olhados=0, faltam=0)

    try:
        conhecidos = list(JogoDescoberto.objects.all())
    except DatabaseError:
        return _guardar_estado(ok=False, erro="O banco ainda não tem a tabela dos jogos descobertos (falta o migrate).",
                               novos=[], olhados=0, faltam=0)
    por_repo = {j.repo.lower(): j for j in conhecidos}
    por_id = {j.github_id: j for j in conhecidos if j.github_id}

    fixos, ignorados, agora = _repos_fixos(), _ignorados(), timezone.now()
    fila = []
    for info in repos:
        nome = info["repo"].lower()
        if info["fora"] or nome in fixos or nome in ignorados or nome.split("/")[-1] in ignorados:
            continue
        linha = por_repo.get(nome) or (por_id.get(info["github_id"]) if info["github_id"] else None)
        if linha is not None and linha.pushed_at == info["pushed_at"] and linha.repo == info["repo"] \
                and linha.ref == info["ref"]:
            continue        # nada mudou desde a última olhada
        if linha is not None and linha.erro and linha.inspecionado_em \
                and agora - linha.inspecionado_em < ESPERA_APOS_ERRO:
            continue        # falhou agora há pouco: espera
        fila.append((info, linha))
    agora_vai, faltam = fila[:MAX_INSPECOES], max(0, len(fila) - MAX_INSPECOES)

    def olhar(par):
        info = par[0]
        try:
            return _inspecionar(info["repo"], info["ref"], timeout), ""
        except ErroFonte as exc:
            return None, str(exc)
        except Exception as exc:  # um repositório esquisito não derruba a procura
            return None, f"Erro ao olhar o repositório: {exc.__class__.__name__}."

    resultados = []
    if agora_vai:
        with ThreadPoolExecutor(max_workers=min(MAX_INSPECOES, len(agora_vai))) as turma:
            resultados = list(turma.map(olhar, agora_vai))

    ocupados = _slugs_fixos() | {j.slug for j in conhecidos if j.slug}
    novos, erros = [], []
    for (info, linha), (achado, erro) in zip(agora_vai, resultados):
        if linha is None:
            linha = JogoDescoberto(repo=info["repo"])
        linha.repo, linha.ref = info["repo"], info["ref"]
        if info["github_id"]:
            linha.github_id = info["github_id"]
        linha.inspecionado_em = agora
        if achado is not None and achado.get("vazio") and linha.e_jogo:
            # um jogo que já sai no Gerador não some por causa de uma resposta vazia do GitHub
            achado, erro = None, f"O GitHub não mostrou os arquivos de {info['repo']} (branch {info['ref']})."
        if achado is None:
            linha.erro = erro[:300]
            erros.append(f"{info['repo']}: {erro}")
        else:
            linha.erro = (achado.get("aviso") or "")[:300]
            linha.pushed_at = info["pushed_at"]
            era_jogo = linha.e_jogo
            linha.e_jogo = bool(achado["e_jogo"])
            if achado["e_jogo"]:
                nome = achado["nome"] or _nome_do_repo(info["repo"])
                # o nome acompanha o projeto, a não ser que alguém o tenha trocado no painel
                if not linha.titulo or linha.titulo == linha.nome_projeto:
                    linha.titulo = nome
                linha.nome_projeto = nome
                linha.pasta, linha.motor = achado["pasta"], achado["motor"]
                linha.renderizador, linha.presets = achado["renderizador"], achado["presets"]
                linha.sem_montagem = achado["sem_montagem"][:200]
                if not linha.slug:
                    linha.slug = _slug_livre(linha.titulo, info["repo"], ocupados)
                    ocupados.add(linha.slug)
                if not linha.cor:
                    linha.cor = cor_do_slug(linha.slug)
                if not era_jogo:
                    novos.append(linha.titulo)
        try:
            with transaction.atomic():
                linha.save()
        except IntegrityError:
            # outro processo do servidor gravou o mesmo repositório ao mesmo tempo: o dele vale
            if achado is not None and achado["e_jogo"] and linha.titulo in novos:
                novos.remove(linha.titulo)
        except DatabaseError as exc:
            erros.append(f"{info['repo']}: não deu para gravar ({exc.__class__.__name__}).")
    esquecer_lista()
    if novos:
        log.info("Gerador: jogos novos descobertos no GitHub: %s", ", ".join(novos))
    return _guardar_estado(ok=True, erro="; ".join(erros)[:600], novos=novos,
                           olhados=len(agora_vai), faltam=faltam)


def procurar_se_preciso(forcar: bool = False):
    """Procura se já passou o intervalo (ou se mandaram procurar agora). Nunca levanta erro.

    Devolve o resultado da procura, ou None quando não era hora (ou outra
    procura já está em andamento neste servidor).
    """
    try:
        if not donos():
            return None
        if forcar:
            if not cache.add(_CHAVE_FORCADA, 1, INTERVALO_FORCADO_S):
                return None
        elif cache.get(_CHAVE_VEZ):
            return None
        if not cache.add(_CHAVE_RODANDO, 1, 90):
            return None
        try:
            cache.set(_CHAVE_VEZ, 1, INTERVALO_S)
            estado = procurar()
            if not estado.get("ok"):
                cache.set(_CHAVE_VEZ, 1, INTERVALO_APOS_FALHA_S)
            return estado
        finally:
            cache.delete(_CHAVE_RODANDO)
    except Exception:  # a lista de jogos nunca pode cair por causa da procura
        log.exception("Gerador: a procura de jogos novos falhou")
        return None
