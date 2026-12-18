"""O catálogo do GERADOR (APK e EXE): de onde vem o código de cada jogo.

O Gerador é o programa de Windows (pasta gerador_apk/ deste repositório)
que monta o jogo de UMA máquina -- o APK (TV Box Android) ou o EXE
(máquina com Windows): pede o serial ao site, baixa o código do jogo do
GitHub, grava o serial (só o hash) dentro do jogo, liga a criptografia e
chama o Godot. Ele não tem nada fixo dentro dele:
tudo o que precisa saber sobre os jogos vem DESTE arquivo, pela API
(core/api/gerador_views.py). Jogo novo ou repositório que mudou de nome:
muda aqui e todos os PCs passam a ver, sem atualizar o programa.

Cada jogo da casa (core/arena.JOGOS) tem uma ou mais VARIANTES de montagem
(ex.: o Strike Kids tem a versão de TV Box e a de Windows; o Gol Flash Arena
é Godot 4.6.1 e o Strike Kids é Godot 3.6). Uma variante pode ser GUARDADA:
sai do Gerador sem o site esquecer o que ela foi (VARIANTES_GUARDADAS).

JOGO NOVO ENTRA SOZINHO: além das fichas fixas deste arquivo, o catálogo
soma os jogos que o site descobriu no GitHub (core/gerador_descoberta.py,
tabela JogoDescoberto). Por isso quem precisa de "todas as versões" ou de
"a versão com este id" usa todas_as_variantes() e variante_por_id() -- e
não VARIANTES / VARIANTES_POR_ID, que são só as fixas.

Os dois segredos ficam SÓ no ambiente do servidor (Render), nunca no
código nem nos repositórios dos jogos:

  GERADOR_CHAVE_CRIPTO   a chave AES-256 (64 hex) da criptografia dos
                         scripts. É a MESMA para todos os jogos e precisa
                         ser a mesma usada para compilar os templates.
  GERADOR_GITHUB_TOKEN   token do GitHub só de LEITURA dos repositórios dos
                         jogos. Com ele os repositórios podem (e devem)
                         ficar PRIVADOS: o site pede ao GitHub um link
                         temporário de download e entrega ao Gerador, sem
                         o token sair do servidor. É com ele também que o
                         site busca o PRÓPRIO Gerador para quem está logado
                         no painel (link_do_app, no fim deste arquivo).
"""
from __future__ import annotations

import base64
import hashlib
import re
from concurrent.futures import ThreadPoolExecutor

import requests
from django.conf import settings
from django.core.cache import cache

from core import arena

#: Motores do Godot que o Gerador sabe montar (o Gerador baixa o editor
#: certo e compila os templates criptografados de cada um).
MOTORES = ("3.6", "4.6.1")

#: As variantes de montagem. Campos:
#:   id        identificador único da variante (vai no histórico)
#:   jogo      slug do jogo (core/arena.JOGOS ou EXTRAS abaixo)
#:   nome      como aparece no Gerador
#:   repo      dono/nome no GitHub
#:   ref       branch de onde sai o APK
#:   pasta     pasta do projeto Godot dentro do repositório ("" = raiz)
#:   motor     "3.6" ou "4.6.1"
#:   preset    nome EXATO do preset no export_presets.cfg
#:   plataforma "android" (sai .apk) ou "windows" (sai .exe, com o jogo dentro)
#:   aparelho  para qual aparelho é (só informativo)
VARIANTES = [
    {
        "id": "strike-kids", "jogo": "strike-kids", "nome": "Strike Kids — TV Box",
        "repo": "Bochino693/beta", "ref": "main", "pasta": "strike-kids-gles2",
        "motor": "3.6", "preset": "Android TV Box", "plataforma": "android", "aparelho": "TV Box Android (GLES2)",
    },
    {
        "id": "dragon-bowling-tvbox", "jogo": "dragon-bowling", "nome": "Dragon Bowling — TV Box Android 7 (Mali-450)",
        "repo": "Bochino693/DragonBowling1-android7.1", "ref": "main", "pasta": "",
        "motor": "3.6", "preset": "Android", "plataforma": "android", "aparelho": "TV Box Android 7.1 (Mali-450)",
    },
    {
        "id": "lazer-shot", "jogo": "lazer-shot", "nome": "Lazer Shot — TV Box (Mali-450)",
        "repo": "Bochino693/lazer-shot", "ref": "main", "pasta": "",
        "motor": "3.6", "preset": "Android", "plataforma": "android", "aparelho": "TV Box Android (Mali-450)",
    },
    {
        "id": "super-boxing", "jogo": "super-boxing", "nome": "Super Boxing — TV Box Android 7",
        "repo": "Bochino693/super-boxing-android7", "ref": "main", "pasta": "",
        "motor": "3.6", "preset": "Android", "plataforma": "android", "aparelho": "TV Box Android 7 (S905L)",
    },
    {
        "id": "slam-arena", "jogo": "slam-arena", "nome": "Slam Arena — TV Box",
        "repo": "Bochino693/basquete-vertical", "ref": "main", "pasta": "",
        "motor": "3.6", "preset": "Android TV Box", "plataforma": "android", "aparelho": "TV Box Android (GLES2)",
    },
    {
        "id": "swish-arena", "jogo": "swish-arena", "nome": "Swish Arena — TV Box",
        "repo": "Bochino693/basquete-horizontal-android", "ref": "main", "pasta": "",
        "motor": "3.6", "preset": "Android", "plataforma": "android", "aparelho": "TV Box Android (S905L)",
    },
    {
        "id": "gol-flash-arena", "jogo": "gol-flash-arena", "nome": "Gol Flash Arena (Olho no Lance) — TV Box",
        "repo": "Bochino693/beta7", "ref": "main", "pasta": "",
        "motor": "4.6.1", "preset": "Android TV Box", "plataforma": "android", "aparelho": "TV Box Android",
    },
    {
        "id": "craque-de-botao", "jogo": "craque-de-botao", "nome": "Craque de Botão — TV Box",
        "repo": "Bochino693/button-shot-com", "ref": "main", "pasta": "",
        "motor": "3.6", "preset": "Android", "plataforma": "android", "aparelho": "TV Box Android",
    },
    {
        "id": "grid-blast", "jogo": "grid-blast", "nome": "GRID BLAST — TV Box",
        "repo": "Bochino693/beta700", "ref": "main", "pasta": "grid_blast/godot",
        "motor": "3.6", "preset": "Android (TV Box)", "plataforma": "android", "aparelho": "TV Box Android",
    },    # ---- Windows (.exe, com o jogo embutido num arquivo só) ----
    {
        "id": "strike-kids-windows", "jogo": "strike-kids", "nome": "Strike Kids — Windows (.exe)",
        "repo": "Bochino693/beta", "ref": "main", "pasta": "strike-kids-gles2",
        "motor": "3.6", "preset": "Windows Desktop", "plataforma": "windows", "aparelho": "PC Windows 64 bits",
    },
    {
        "id": "slam-arena-windows", "jogo": "slam-arena", "nome": "Slam Arena — Windows (.exe)",
        "repo": "Bochino693/basquete-vertical", "ref": "main", "pasta": "",
        "motor": "3.6", "preset": "Windows Desktop", "plataforma": "windows", "aparelho": "PC Windows 64 bits",
    },
    {
        "id": "gol-flash-arena-windows", "jogo": "gol-flash-arena", "nome": "Gol Flash Arena (Olho no Lance) — Windows (.exe)",
        "repo": "Bochino693/beta7", "ref": "main", "pasta": "",
        "motor": "4.6.1", "preset": "Olho no Lance - Windows", "plataforma": "windows", "aparelho": "PC Windows 64 bits",
    },
    {
        "id": "hit-music-windows", "jogo": "hit-music", "nome": "Hit Music — Windows (.exe)",
        "repo": "Bochino693/hit-music-game", "ref": "main", "pasta": "",
        "motor": "4.6.1", "preset": "Windows Desktop", "plataforma": "windows", "aparelho": "PC Windows 64 bits (quiosque)",
    },
]

#: Variantes GUARDADAS: já saíram pelo Gerador e hoje estão FORA dele. O
#: Gerador não as mostra, não confere e não baixa. O site continua sabendo:
#:   * o NOME delas -- o histórico dos APKs/EXEs já montados não fica mudo;
#:   * de qual REPOSITÓRIO vinham -- a procura de jogos novos no GitHub não
#:     toma esse repositório por um jogo novo (seria um "Dragon Bowling"
#:     repetido na tela do Gerador).
#: Para uma variante voltar: mover a ficha de volta para VARIANTES.
#:
#: Dragon Bowling (17/12/2026): o repositório do jogo é o
#: DragonBowling1-android7.1 (dito pelo dono). O boliche-and-raiz ficou
#: PRIVADO no GitHub e o site não o lê: a conferência dos jogos acusava
#: erro no Dragon Bowling a cada vez e as duas versões abaixo não baixavam.
VARIANTES_GUARDADAS = [
    {
        "id": "dragon-bowling-pro-ultra", "jogo": "dragon-bowling", "nome": "Dragon Bowling — Pro Ultra 4K (Android 10)",
        "repo": "Bochino693/boliche-and-raiz", "ref": "main", "pasta": "",
        "motor": "4.6.1", "preset": "Pro Ultra 4K Android 10", "plataforma": "android", "aparelho": "TV Box Android 10 (4K)",
    },
    {
        "id": "dragon-bowling-windows", "jogo": "dragon-bowling", "nome": "Dragon Bowling — Windows (.exe)",
        "repo": "Bochino693/boliche-and-raiz", "ref": "main", "pasta": "",
        "motor": "4.6.1", "preset": "Windows Desktop", "plataforma": "windows", "aparelho": "PC Windows 64 bits",
    },
]

#: Jogos que ainda não estão no site público (core/arena.JOGOS), mas já
#: saem pelo Gerador. Quando entrarem no arena, saem daqui.
EXTRAS = [
    {"slug": "grid-blast", "titulo": "GRID BLAST", "maquina": "Jogo novo (em teste)", "cor": "#22d3ee"},
]

#: Plataformas que o Gerador monta.
PLATAFORMAS = ("android", "windows")

#: Jogos da casa que AINDA NÃO têm montagem nenhuma (o motivo aparece no
#: Gerador, para ninguém achar que é defeito).
SEM_MONTAGEM = {}

VARIANTES_POR_ID = {v["id"]: v for v in VARIANTES}
_GUARDADAS_POR_ID = {v["id"]: v for v in VARIANTES_GUARDADAS}
_EXTRAS_POR_SLUG = {j["slug"]: j for j in EXTRAS}

_HEX64 = re.compile(r"^[0-9a-fA-F]{64}$")
_SHA = re.compile(r"^[0-9a-f]{40}$")
_REPO = re.compile(r"^[A-Za-z0-9_.-]+/[A-Za-z0-9_.-]+$")
_REF = re.compile(r"^(?!.*\.\.)[A-Za-z0-9][A-Za-z0-9._/-]{0,99}$")


#: O que o Gerador recebe de cada variante (o "jogo" vai um nível acima).
_CAMPOS_DA_VARIANTE = ("id", "nome", "repo", "ref", "pasta", "motor", "preset", "plataforma", "aparelho")


def descobertos(incluir_ocultos: bool = False) -> list:
    """Os jogos que entraram sozinhos pelo GitHub (core/gerador_descoberta.jogos_descobertos)."""
    from core import gerador_descoberta

    return gerador_descoberta.jogos_descobertos(incluir_ocultos)


def todas_as_variantes(incluir_ocultos: bool = False) -> list:
    """As variantes fixas (VARIANTES) mais as dos jogos descobertos no GitHub."""
    return list(VARIANTES) + [v for j in descobertos(incluir_ocultos) for v in j["variantes"]]


def variante_por_id(ident: str, incluir_ocultos: bool = False):
    """A variante com esse id (fixa ou de jogo descoberto); None se não existe.

    `incluir_ocultos` é para quem só quer o NOME de uma montagem antiga
    (histórico do painel): acha também a de um jogo que foi ocultado e a
    que foi guardada (VARIANTES_GUARDADAS). Sem ele, variante guardada é
    desconhecida: o Gerador não recebe o código dela.
    """
    ident = (ident or "").strip()
    fixa = VARIANTES_POR_ID.get(ident)
    if fixa is not None or not ident:
        return fixa
    if incluir_ocultos and ident in _GUARDADAS_POR_ID:
        return _GUARDADAS_POR_ID[ident]
    return next((v for j in descobertos(incluir_ocultos) for v in j["variantes"] if v["id"] == ident), None)


def repositorios_com_ficha() -> set:
    """Os repositórios (em minúsculas) que têm ficha escrita à mão: os das variantes e os das guardadas.

    A procura de jogos novos (core/gerador_descoberta) não olha nenhum deles como jogo novo."""
    return {v["repo"].lower() for v in list(VARIANTES) + list(VARIANTES_GUARDADAS)}


def ids_com_ficha() -> set:
    """Os ids de variante já usados por uma ficha (em uso ou guardada): jogo novo não pode repetir."""
    return set(VARIANTES_POR_ID) | set(_GUARDADAS_POR_ID)


def jogo_existe(slug: str) -> bool:
    """O slug é de um jogo que o Gerador conhece (arena, extra ou descoberto que aparece no Gerador)?"""
    if slug in arena.JOGOS_POR_SLUG or slug in _EXTRAS_POR_SLUG:
        return True
    return bool(slug) and any(j["slug"] == slug for j in descobertos())


def titulo_do_jogo(slug: str) -> str:
    """Nome legível de um jogo do Gerador (arena primeiro, depois os extras e os descobertos)."""
    info = arena.JOGOS_POR_SLUG.get(slug) or _EXTRAS_POR_SLUG.get(slug)
    if info is None and slug:
        # mesmo oculto: a máquina que já tem licença dele continua com o nome certo
        info = next((j for j in descobertos(incluir_ocultos=True) if j["slug"] == slug), None)
    return info["titulo"] if info else slug


def jogos_do_gerador():
    """A lista que o Gerador mostra: cada jogo com as suas variantes.

    Primeiro os da casa e os extras (fichas fixas), depois os que entraram
    sozinhos pelo GitHub ("automatico": True). Variante com "preset" vazio =
    o jogo não trouxe preset para aquela plataforma: o Gerador cria o
    preset e coloca a trava de licença na hora de montar.
    """
    jogos = []
    todos = list(arena.JOGOS) + [j for j in EXTRAS if j["slug"] not in arena.JOGOS_POR_SLUG]
    for jogo in todos:
        variantes = [
            {k: v[k] for k in _CAMPOS_DA_VARIANTE}
            for v in VARIANTES if v["jogo"] == jogo["slug"]
        ]
        jogos.append({
            "slug": jogo["slug"],
            "titulo": jogo["titulo"],
            "maquina": jogo.get("maquina", ""),
            "cor": jogo.get("cor") or "#ff6b1a",
            "variantes": variantes,
            "sem_montagem": "" if variantes else SEM_MONTAGEM.get(jogo["slug"], "Sem montagem cadastrada no Gerador."),
            "automatico": False,
        })
    for jogo in descobertos():
        variantes = [{k: v[k] for k in _CAMPOS_DA_VARIANTE} for v in jogo["variantes"]]
        jogos.append({
            "slug": jogo["slug"],
            "titulo": jogo["titulo"],
            "maquina": jogo["maquina"],
            "cor": jogo["cor"],
            "variantes": variantes,
            "sem_montagem": "" if variantes else (jogo["sem_montagem"] or "Sem montagem cadastrada no Gerador."),
            "automatico": True,
        })
    return jogos


# ---------------------------------------------------------------- chave

def chave_cripto() -> str:
    """A chave AES-256 (64 hex, minúscula) do ambiente; "" se não configurada ou inválida."""
    chave = (getattr(settings, "GERADOR_CHAVE_CRIPTO", "") or "").strip()
    return chave.lower() if _HEX64.match(chave) else ""


def digital_da_chave(chave: str) -> str:
    """Impressão digital curta da chave (para conferir sem mostrar a chave).

    O Gerador grava a mesma digital junto dos templates que compilou: se a
    chave do site mudar, ele percebe que os templates ficaram velhos (e não
    monta APK que não abre).
    """
    if not chave:
        return ""
    return hashlib.sha256(("lazer-sport-gerador:" + chave.lower()).encode()).hexdigest()[:16]


# ---------------------------------------------------------------- GitHub

class ErroFonte(Exception):
    """Não deu para conseguir o link do código no GitHub."""


def _token_github() -> str:
    return (getattr(settings, "GERADOR_GITHUB_TOKEN", "") or "").strip()


def _cabecalhos_github():
    cab = {
        "Accept": "application/vnd.github+json",
        "X-GitHub-Api-Version": "2022-11-28",
        "User-Agent": "lazer-sport-gerador",
    }
    token = _token_github()
    if token:
        cab["Authorization"] = f"Bearer {token}"
    return cab


#: Por quantos segundos o site lembra o commit de uma branch. É só o bastante
#: para várias versões do MESMO repositório (TV Box e Windows) custarem uma
#: consulta: a conferência continua vendo o que foi enviado agora há pouco.
LEMBRAR_COMMIT_S = 20


def _ler_refs(corpo: bytes) -> dict:
    """{nome do ref: commit} do anúncio do git -- o que o `git ls-remote` lê.

    O formato é o "pkt-line": cada linha vem com 4 dígitos hexadecimais do
    tamanho na frente; "0000" separa os blocos. A primeira linha de refs
    traz, depois de um byte zero, as capacidades do servidor (ignoradas).
    """
    refs, i, n = {}, 0, len(corpo)
    while i + 4 <= n:
        try:
            tamanho = int(corpo[i:i + 4], 16)
        except ValueError:
            break
        if tamanho == 0:
            i += 4
            continue
        if tamanho < 4:
            break
        linha = corpo[i + 4:i + tamanho].split(b"\0", 1)[0].rstrip(b"\n")
        i += tamanho
        sha, _, nome = linha.partition(b" ")
        sha = sha.decode("ascii", "replace").lower()
        if nome and _SHA.match(sha):
            refs[nome.decode("utf-8", "replace")] = sha
    return refs


def _commit_pelo_git(repo: str, ref: str, timeout: float) -> str:
    """O commit atual da branch, perguntado como o `git ls-remote` pergunta.

    Este caminho NÃO gasta a cota da API do GitHub (60 consultas por hora
    sem token, dividida com todo mundo que sai pelo mesmo endereço do
    servidor). Era ela que fazia a conferência dos jogos falhar "do nada".
    Devolve "" se por aqui não deu (quem chamou tenta a API).
    """
    cab = {"User-Agent": "git/2.40 (lazer-sport-gerador)", "Accept": "*/*"}
    token = _token_github()
    if token:
        cab["Authorization"] = "Basic " + base64.b64encode(f"x-access-token:{token}".encode()).decode()
    try:
        r = requests.get(f"https://github.com/{repo}.git/info/refs?service=git-upload-pack",
                         headers=cab, timeout=timeout)
    except requests.RequestException:
        return ""
    if r.status_code != 200:
        return ""
    refs = _ler_refs(getattr(r, "content", b"") or b"")
    if not refs:
        return ""
    # tag anotada: o commit é o da linha "^{}"
    sha = refs.get(f"refs/heads/{ref}") or refs.get(f"refs/tags/{ref}^{{}}") or refs.get(f"refs/tags/{ref}")
    if not sha:
        raise ErroFonte(f"O repositório {repo} não tem a branch {ref}.")
    return sha


def _commit_pela_api(repo: str, ref: str, timeout: float) -> str:
    try:
        r = requests.get(f"https://api.github.com/repos/{repo}/commits/{ref}",
                         headers={**_cabecalhos_github(), "Accept": "application/vnd.github.sha"}, timeout=timeout)
    except requests.RequestException as exc:
        raise ErroFonte(f"GitHub fora do ar ou lento: {exc.__class__.__name__}.") from exc
    if r.status_code == 404:
        raise ErroFonte(
            f"O GitHub não achou {repo} (branch {ref}). Se o repositório é privado, "
            "configure GERADOR_GITHUB_TOKEN no servidor com acesso de leitura a ele."
        )
    if r.status_code in (403, 429) and str((r.headers or {}).get("x-ratelimit-remaining", "")) == "0":
        raise ErroFonte("O GitHub limitou as consultas do servidor por agora (cota por hora). "
                        "Tente de novo em alguns minutos; com o GERADOR_GITHUB_TOKEN isso não acontece.")
    if r.status_code in (401, 403):
        raise ErroFonte(f"O GitHub recusou o acesso a {repo} (HTTP {r.status_code}). Confira o GERADOR_GITHUB_TOKEN.")
    if r.status_code != 200:
        raise ErroFonte(f"O GitHub respondeu HTTP {r.status_code} ao procurar o commit de {repo}.")
    sha = r.text.strip().lower()
    if not _SHA.match(sha):
        raise ErroFonte("O GitHub devolveu um commit em formato inesperado.")
    return sha


def commit_atual(repo: str, ref: str, timeout: float = 8.0) -> str:
    """O commit em que a branch está AGORA no GitHub (40 hex)."""
    if not _REPO.match(repo or "") or not _REF.match(ref or ""):
        raise ErroFonte("Repositório inválido no catálogo.")
    if _SHA.match(ref):
        return ref
    chave = f"gerador:commit:{repo.lower()}@{ref}"
    sha = cache.get(chave)
    if sha:
        return sha
    sha = _commit_pelo_git(repo, ref, timeout) or _commit_pela_api(repo, ref, timeout)
    cache.set(chave, sha, LEMBRAR_COMMIT_S)
    return sha


def _link_do_zip(repo: str, sha: str, timeout: float) -> str:
    """De onde o Gerador baixa o zip deste commit.

    Com GERADOR_GITHUB_TOKEN o GitHub devolve um link TEMPORÁRIO (vale
    poucos minutos) que já leva a autorização dentro: o Gerador baixa sem
    nunca ver o token, e o repositório pode ser privado. Sem o token só
    funciona com repositório público, e o link é o endereço público do zip
    (não gasta consulta nenhuma).
    """
    if not _token_github():
        return f"https://codeload.github.com/{repo}/zip/{sha}"
    try:
        z = requests.get(f"https://api.github.com/repos/{repo}/zipball/{sha}", headers=_cabecalhos_github(),
                         allow_redirects=False, timeout=timeout)
    except requests.RequestException as exc:
        raise ErroFonte(f"GitHub fora do ar ou lento: {exc.__class__.__name__}.") from exc
    url = (z.headers or {}).get("Location", "")
    if z.status_code not in (301, 302, 303, 307, 308) or not url.startswith("https://"):
        raise ErroFonte(f"O GitHub não entregou o link do zip de {repo} (HTTP {z.status_code}).")
    return url


def link_da_fonte(variante: dict, timeout: float = 8.0) -> dict:
    """O commit atual da branch e um link de download (zip) desse commit."""
    repo, ref = variante["repo"], variante["ref"]
    sha = commit_atual(repo, ref, timeout)
    return {"repo": repo, "ref": ref, "sha": sha, "url": _link_do_zip(repo, sha, timeout)}


def commits_das_variantes(variantes=None, timeout: float = 6.0) -> dict:
    """O commit atual de TODAS as versões (fixas e descobertas), de uma vez: {"commits": {id: sha}, "erros": {id: motivo}}.

    É a conferência do Gerador ("saiu código novo?"). Cada repositório é
    consultado uma vez só, todos ao mesmo tempo; um repositório com
    problema não atrapalha os outros -- ele vai em "erros", com o motivo.
    """
    variantes = list(todas_as_variantes() if variantes is None else variantes)
    fontes = {}
    for v in variantes:
        fontes.setdefault((v["repo"], v["ref"]), []).append(v["id"])

    def consultar(par):
        try:
            return par, commit_atual(par[0], par[1], timeout), ""
        except ErroFonte as exc:
            return par, "", str(exc)
        except Exception as exc:  # nada pode derrubar a conferência inteira
            return par, "", f"Erro ao consultar o GitHub: {exc.__class__.__name__}."

    commits, erros = {}, {}
    if fontes:
        with ThreadPoolExecutor(max_workers=min(8, len(fontes))) as turma:
            for par, sha, erro in turma.map(consultar, list(fontes)):
                for ident in fontes[par]:
                    if sha:
                        commits[ident] = sha
                    else:
                        erros[ident] = erro
    return {"commits": commits, "erros": erros}


def github_configurado() -> bool:
    return bool(_token_github())


# ---------------------------------------------------------------- o próprio Gerador

#: Os arquivos do Gerador que o site entrega: nome curto -> nome na release.
ARQUIVOS_DO_APP = {
    "exe": "GeradorLazerSport.exe",
    "zip": "GeradorLazerSport.zip",
}

_TAG = re.compile(r"^[A-Za-z0-9_.-]+$")


def _pedir_ao_github(url: str, timeout: float, **extra):
    try:
        return requests.get(url, timeout=timeout, **extra)
    except requests.RequestException as exc:
        raise ErroFonte(f"GitHub fora do ar ou lento: {exc.__class__.__name__}.") from exc


#: "Gerador Lazer & Sport 2.1.0" -> 2.1.0 (o título que o build dá à release).
_VERSAO = re.compile(r"(?<![\d.])(\d+\.\d+\.\d+)(?![\d.])")

#: Por quanto tempo o site lembra a versão publicada do Gerador (e uma falha ao perguntar).
#: Eram dez minutos: versão recém-publicada demorava a aparecer para quem
#: ainda usa um Gerador que não sabe pedir "na hora" (até a 2.1.2).
LEMBRAR_VERSAO_S = 2 * 60
LEMBRAR_FALHA_DA_VERSAO_S = 2 * 60
#: O botão "Conferir agora" do Gerador (gerador/eu/?atualizar=1) não aceita a
#: versão lembrada: o site pergunta de novo ao GitHub. Só não pergunta se
#: acabou de perguntar -- o botão não pode gastar a cota de consultas do
#: servidor, e uma resposta de segundos atrás ainda é "agora".
VERSAO_NA_HORA_MIN_S = 30
_CHAVE_VERSAO = "gerador:app:versao"
_CHAVE_VERSAO_RECENTE = "gerador:app:versao:recente"


def versao_da_release(release) -> str:
    """A versão escrita no título da release ("" se o título não traz versão)."""
    if not isinstance(release, dict):
        return ""
    achou = _VERSAO.search(str(release.get("name") or ""))
    return achou.group(1) if achou else ""


class SemRelease(ErroFonte):
    """O GitHub não achou a release pedida (ou o repositório é privado e o token não chega nele)."""


def _release_do_app(timeout: float, tag_em: str = "GERADOR_APP_TAG", o_que: str = "a versão publicada do Gerador"):
    """(endereço da API do repositório, a release publicada do Gerador como o GitHub a devolve).

    `tag_em` diz qual configuração guarda o nome da release: a do programa
    (GERADOR_APP_TAG) ou a dos motores prontos (GERADOR_MOTORES_TAG)."""
    repo = (getattr(settings, "GERADOR_APP_REPO", "") or "").strip()
    tag = (getattr(settings, tag_em, "") or "").strip()
    if not _REPO.match(repo) or not _TAG.match(tag):
        raise ErroFonte(f"GERADOR_APP_REPO ou {tag_em} inválido no servidor.")

    base = f"https://api.github.com/repos/{repo}"
    r = _pedir_ao_github(f"{base}/releases/tags/{tag}", timeout, headers=_cabecalhos_github())
    if r.status_code == 404:
        raise SemRelease(
            f"O GitHub não achou {o_que} ({repo}, release “{tag}”). "
            "Se o repositório é privado, dê ao GERADOR_GITHUB_TOKEN do servidor acesso de leitura a ele."
        )
    if r.status_code in (403, 429) and str((r.headers or {}).get("x-ratelimit-remaining", "")) == "0":
        raise ErroFonte("O GitHub limitou as consultas do servidor por agora (cota por hora). "
                        "Tente de novo em alguns minutos; com o GERADOR_GITHUB_TOKEN isso não acontece.")
    if r.status_code in (401, 403):
        raise ErroFonte(f"O GitHub recusou o acesso a {repo} (HTTP {r.status_code}). Confira o GERADOR_GITHUB_TOKEN.")
    if r.status_code != 200:
        raise ErroFonte(f"O GitHub respondeu HTTP {r.status_code} ao procurar {o_que}.")
    try:
        release = r.json()
        release.get("assets")
    except (ValueError, AttributeError) as exc:
        raise ErroFonte(f"O GitHub devolveu {o_que} em formato inesperado.") from exc
    return base, release


def _link_do_anexo(base: str, anexo: dict, nome: str, timeout: float) -> str:
    """O endereço TEMPORÁRIO de um anexo de release (vale poucos minutos e já leva a autorização).

    Com Accept: application/octet-stream o GitHub responde com um
    redirecionamento para o arquivo. Não seguimos: o link é o que interessa."""
    z = _pedir_ao_github(
        f"{base}/releases/assets/{anexo['id']}", timeout,
        headers={**_cabecalhos_github(), "Accept": "application/octet-stream"},
        allow_redirects=False,
    )
    url = z.headers.get("Location", "")
    if z.status_code not in (301, 302, 303, 307, 308) or not url.startswith("https://"):
        raise ErroFonte(f"O GitHub não entregou o link do {nome} (HTTP {z.status_code}).")
    return url


def _sha256_do_anexo(anexo: dict) -> str:
    digital = str(anexo.get("digest") or "")
    sha256 = digital[7:].lower() if digital.startswith("sha256:") else ""
    return sha256 if _HEX64.match(sha256) else ""


def _lembrar_versao(versao: str, por: int):
    """Guarda a versão que o GitHub acabou de dizer (e que a consulta é de agora)."""
    cache.set(_CHAVE_VERSAO, versao, por)
    cache.set(_CHAVE_VERSAO_RECENTE, 1, VERSAO_NA_HORA_MIN_S)


def versao_publicada_do_app(timeout: float = 3.0, na_hora: bool = False) -> str:
    """A versão do Gerador que está publicada agora ("" se não deu para saber).

    É o que o Gerador compara com a versão dele para se atualizar sozinho.
    Vai junto no gerador/eu/, então NUNCA levanta erro nem demora: o site
    lembra a resposta por LEMBRAR_VERSAO_S e, se o GitHub falhar, devolve ""
    (o login do Gerador não depende do GitHub).

    `na_hora` é a pessoa clicando em "Conferir agora": a versão lembrada não
    serve -- o site pergunta de novo ao GitHub, a menos que a última
    consulta tenha sido há menos de VERSAO_NA_HORA_MIN_S. (Em 17/12 a 2.1.2
    saiu, o dono clicou três minutos depois e ouviu "você está na versão
    mais nova": era a 2.1.1 que o site ainda lembrava.)
    """
    lembrada = cache.get(_CHAVE_VERSAO)
    if lembrada is not None and (not na_hora or cache.get(_CHAVE_VERSAO_RECENTE)):
        return lembrada
    try:
        versao = versao_da_release(_release_do_app(timeout)[1])
        _lembrar_versao(versao, LEMBRAR_VERSAO_S)
    except ErroFonte:
        versao = ""
        _lembrar_versao(versao, LEMBRAR_FALHA_DA_VERSAO_S)
    except Exception:  # nada aqui pode derrubar o login do Gerador
        versao = ""
    return versao


def link_do_app(arquivo: str = "exe", timeout: float = 8.0) -> dict:
    """Um link TEMPORÁRIO para baixar o próprio Gerador (o .exe ou o .zip).

    O programa mora na release do app-generator (GERADOR_APP_REPO e
    GERADOR_APP_TAG), que o GitHub monta a cada versão. O site pede com o
    GERADOR_GITHUB_TOKEN e o GitHub devolve um endereço que vale poucos
    minutos e já leva a autorização dentro -- o mesmo esquema do código dos
    jogos (link_da_fonte). Assim o repositório do Gerador pode ser PRIVADO e
    o token não sai do servidor.

    QUEM pode baixar não é decidido aqui: é a view do painel interno
    (sistema_interno/views_licencas.GeradorBaixarInnerView) que exige o
    superadministrador logado antes de chamar esta função.
    """
    nome = ARQUIVOS_DO_APP.get(arquivo)
    if not nome:
        raise ErroFonte("Arquivo do Gerador desconhecido.")
    base, release = _release_do_app(timeout)
    anexos = release.get("assets") or []
    if not isinstance(anexos, list):
        anexos = []
    anexo = next((a for a in anexos if isinstance(a, dict) and a.get("name") == nome), None)
    if not anexo or not isinstance(anexo.get("id"), int):
        raise ErroFonte(
            f"A versão publicada do Gerador está sem o arquivo {nome}. "
            "Rode o build “Gerador (Windows .exe + .zip)” nas Actions do repositório do Gerador."
        )

    url = _link_do_anexo(base, anexo, nome, timeout)
    versao = versao_da_release(release)
    _lembrar_versao(versao, LEMBRAR_VERSAO_S)               # aproveita a consulta
    return {
        "nome": nome,
        "url": url,
        "tamanho": anexo.get("size") or 0,
        "atualizado": anexo.get("updated_at") or "",
        "sha256": _sha256_do_anexo(anexo),
        "versao": versao,
    }


# ---------------------------------------------------------------- os motores prontos

#: O nome de um motor pronto: motor-<godot>-<plataforma>-<começo do sha256>.<apk|exe>
#: (quem dá o nome é o Gerador: lsgerador/motores.py, nome_publicado).
_ARQUIVO_DE_MOTOR = re.compile(r"^motor-\d+(?:\.\d+){1,2}-(?:android|windows)-[0-9a-f]{12}\.(?:apk|exe)$")


class MotorNaoPublicado(ErroFonte):
    """O motor pedido não está na release dos motores (o Gerador compila no PC, como antes)."""


def nome_de_motor_valido(arquivo: str) -> bool:
    return bool(_ARQUIVO_DE_MOTOR.match(arquivo or ""))


def link_do_motor(arquivo: str, timeout: float = 8.0) -> dict:
    """Um link TEMPORÁRIO para o Gerador baixar um MOTOR PRONTO do Godot.

    Até a versão 2.1.5 o Gerador compilava o Godot inteiro no PC de quem
    gera, com a chave da máquina (30 minutos a mais de 1 hora na primeira
    vez de cada motor, com a tela "carregando"). Da 2.1.6 em diante o motor
    é compilado UMA vez nas Actions do repositório do Gerador, com uma chave
    de lugar, e publicado na release GERADOR_MOTORES_TAG; o Gerador baixa o
    arquivo e só troca a chave. O Gerador confere o sha256 contra o que ELE
    traz escrito: nada do que este link entrega é aceito sem conferir.

    O Gerador tenta este link primeiro (vale com o repositório PRIVADO: o
    token não sai do servidor) e, se o site não souber responder, o
    endereço público da release. Não é segredo o que vai no arquivo -- a
    chave de lugar não abre jogo nenhum --, mas o pedido é só de quem usa o
    Gerador (a view exige o superadministrador).
    """
    if not nome_de_motor_valido(arquivo):
        raise MotorNaoPublicado("Nome de motor pronto inválido.")
    try:
        base, release = _release_do_app(timeout, "GERADOR_MOTORES_TAG", "a release dos motores prontos do Gerador")
    except SemRelease as exc:
        raise MotorNaoPublicado(str(exc)) from exc
    anexos = release.get("assets") or []
    if not isinstance(anexos, list):
        anexos = []
    anexo = next((a for a in anexos if isinstance(a, dict) and a.get("name") == arquivo), None)
    if not anexo or not isinstance(anexo.get("id"), int):
        raise MotorNaoPublicado(f"O motor {arquivo} não está publicado na release dos motores do Gerador.")
    return {
        "arquivo": arquivo,
        "url": _link_do_anexo(base, anexo, arquivo, timeout),
        "tamanho": anexo.get("size") or 0,
        "sha256": _sha256_do_anexo(anexo),
    }
