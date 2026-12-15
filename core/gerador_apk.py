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
(ex.: o Dragon Bowling tem a versão de TV Box Android 7 em Godot 3.6 e a
Pro Ultra 4K em Godot 4.6.1, em repositórios diferentes).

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
        "id": "dragon-bowling-pro-ultra", "jogo": "dragon-bowling", "nome": "Dragon Bowling — Pro Ultra 4K (Android 10)",
        "repo": "Bochino693/boliche-and-raiz", "ref": "main", "pasta": "",
        "motor": "4.6.1", "preset": "Pro Ultra 4K Android 10", "plataforma": "android", "aparelho": "TV Box Android 10 (4K)",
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
        "id": "dragon-bowling-windows", "jogo": "dragon-bowling", "nome": "Dragon Bowling — Windows (.exe)",
        "repo": "Bochino693/boliche-and-raiz", "ref": "main", "pasta": "",
        "motor": "4.6.1", "preset": "Windows Desktop", "plataforma": "windows", "aparelho": "PC Windows 64 bits",
    },
    {
        "id": "hit-music-windows", "jogo": "hit-music", "nome": "Hit Music — Windows (.exe)",
        "repo": "Bochino693/hit-music-game", "ref": "main", "pasta": "",
        "motor": "4.6.1", "preset": "Windows Desktop", "plataforma": "windows", "aparelho": "PC Windows 64 bits (quiosque)",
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
_EXTRAS_POR_SLUG = {j["slug"]: j for j in EXTRAS}

_HEX64 = re.compile(r"^[0-9a-fA-F]{64}$")
_SHA = re.compile(r"^[0-9a-f]{40}$")
_REPO = re.compile(r"^[A-Za-z0-9_.-]+/[A-Za-z0-9_.-]+$")
_REF = re.compile(r"^(?!.*\.\.)[A-Za-z0-9][A-Za-z0-9._/-]{0,99}$")


def jogo_existe(slug: str) -> bool:
    """O slug é de um jogo que o Gerador conhece (arena ou extra)?"""
    return slug in arena.JOGOS_POR_SLUG or slug in _EXTRAS_POR_SLUG


def titulo_do_jogo(slug: str) -> str:
    """Nome legível de um jogo do Gerador (arena primeiro, depois os extras)."""
    info = arena.JOGOS_POR_SLUG.get(slug) or _EXTRAS_POR_SLUG.get(slug)
    return info["titulo"] if info else slug


def jogos_do_gerador():
    """A lista que o Gerador mostra: cada jogo com as suas variantes."""
    jogos = []
    todos = list(arena.JOGOS) + [j for j in EXTRAS if j["slug"] not in arena.JOGOS_POR_SLUG]
    for jogo in todos:
        variantes = [
            {k: v[k] for k in ("id", "nome", "repo", "ref", "pasta", "motor", "preset", "plataforma", "aparelho")}
            for v in VARIANTES if v["jogo"] == jogo["slug"]
        ]
        jogos.append({
            "slug": jogo["slug"],
            "titulo": jogo["titulo"],
            "maquina": jogo.get("maquina", ""),
            "cor": jogo.get("cor") or "#ff6b1a",
            "variantes": variantes,
            "sem_montagem": "" if variantes else SEM_MONTAGEM.get(jogo["slug"], "Sem montagem cadastrada no Gerador."),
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
    """O commit atual de TODAS as versões, de uma vez: {"commits": {id: sha}, "erros": {id: motivo}}.

    É a conferência do Gerador ("saiu código novo?"). Cada repositório é
    consultado uma vez só, todos ao mesmo tempo; um repositório com
    problema não atrapalha os outros -- ele vai em "erros", com o motivo.
    """
    variantes = list(VARIANTES if variantes is None else variantes)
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
    repo = (getattr(settings, "GERADOR_APP_REPO", "") or "").strip()
    tag = (getattr(settings, "GERADOR_APP_TAG", "") or "").strip()
    if not _REPO.match(repo) or not _TAG.match(tag):
        raise ErroFonte("GERADOR_APP_REPO ou GERADOR_APP_TAG inválido no servidor.")

    base = f"https://api.github.com/repos/{repo}"
    r = _pedir_ao_github(f"{base}/releases/tags/{tag}", timeout, headers=_cabecalhos_github())
    if r.status_code == 404:
        raise ErroFonte(
            f"O GitHub não achou a versão publicada do Gerador ({repo}, release “{tag}”). "
            "Se o repositório é privado, dê ao GERADOR_GITHUB_TOKEN do servidor acesso de leitura a ele."
        )
    if r.status_code in (401, 403):
        raise ErroFonte(f"O GitHub recusou o acesso a {repo} (HTTP {r.status_code}). Confira o GERADOR_GITHUB_TOKEN.")
    if r.status_code != 200:
        raise ErroFonte(f"O GitHub respondeu HTTP {r.status_code} ao procurar a versão publicada do Gerador.")
    try:
        anexos = r.json().get("assets") or []
    except (ValueError, AttributeError) as exc:
        raise ErroFonte("O GitHub devolveu a versão do Gerador em formato inesperado.") from exc
    anexo = next((a for a in anexos if isinstance(a, dict) and a.get("name") == nome), None)
    if not anexo or not isinstance(anexo.get("id"), int):
        raise ErroFonte(
            f"A versão publicada do Gerador está sem o arquivo {nome}. "
            "Rode o build “Gerador (Windows .exe + .zip)” nas Actions do repositório do Gerador."
        )

    # Com Accept: application/octet-stream o GitHub responde com um
    # redirecionamento para o arquivo. Não seguimos: o link é o que interessa.
    z = _pedir_ao_github(
        f"{base}/releases/assets/{anexo['id']}", timeout,
        headers={**_cabecalhos_github(), "Accept": "application/octet-stream"},
        allow_redirects=False,
    )
    url = z.headers.get("Location", "")
    if z.status_code not in (301, 302, 303, 307, 308) or not url.startswith("https://"):
        raise ErroFonte(f"O GitHub não entregou o link do {nome} (HTTP {z.status_code}).")
    digital = str(anexo.get("digest") or "")
    return {
        "nome": nome,
        "url": url,
        "tamanho": anexo.get("size") or 0,
        "atualizado": anexo.get("updated_at") or "",
        "sha256": digital[7:] if digital.startswith("sha256:") else "",
    }
