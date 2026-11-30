"""JOGO DE NAVEGADOR DE VÁRIOS ARQUIVOS, GUARDADO PELO SITE (LEIA-ME-V10, seção 156).

DE ONDE VEM. Dois caminhos usam isto:
  * o APK de um jogo HTML5 empacotado (Cordova, Capacitor, Construct, Phaser...):
    a pasta `assets/www/` (ou `assets/public/`) do APK é o jogo de navegador
    pronto -- o servidor tira essa pasta do APK, com cuidado, e publica;
  * os jogos livres de código aberto (seção 157), baixados das fontes oficiais.

O QUE NUNCA ACONTECE. Nada do APK roda no servidor: ele é aberto como ZIP, só
para LER a lista e copiar os arquivos da pasta do jogo. APK nativo (Java/Kotlin,
Unity, Unreal...) não roda no navegador: é recusado com a frase de app e nem é
guardado (ou, com o Serviço Android ligado, vai para ele: seção 159).

AS TRAVAS DO ZIP (contra pacote malicioso): tamanho total extraído, número de
arquivos, tamanho de cada arquivo, razão de compressão (bomba de ZIP), caminho
com "..", absoluto, com barra invertida ou byte nulo, link simbólico, e só os
tipos de arquivo que um jogo de navegador usa. Cada arquivo é lido com teto.

COMO É SERVIDO. /jogos/<slug>/web/<chave>/<caminho>: cada arquivo do jogo,
do armazenamento de jogos, com o tipo certo. O HTML (e o SVG) sai com a
política "sandbox" no cabeçalho: mesmo aberto fora do quadro, ele não tem a
origem do site (não lê cookie, sessão nem o resto do site). Os outros arquivos
saem com CORS aberto, porque o quadro isolado (origem opaca) pede assim.
A <chave> é a versão do jogo (público) ou uma assinatura de 12 h (particular:
o quadro isolado não leva o cookie da sessão, então a autorização vai no
endereço).
"""

from __future__ import annotations

import hashlib
import mimetypes
import posixpath
import secrets
import stat
import zipfile

from django.core import signing

MB = 1024 * 1024
#: O jogo extraído inteiro, no máximo.
TOTAL_MAXIMO = 120 * MB
#: Cada arquivo do jogo, no máximo.
ARQUIVO_MAXIMO = 40 * MB
#: Quantos arquivos, no máximo.
ARQUIVOS_MAXIMO = 3000
#: Um arquivo que descomprime mais de tantas vezes o tamanho comprimido (e é grande) é bomba.
RAZAO_MAXIMA = 200
SAL = "core.jogos_web.chave"
VALIDADE_DA_CHAVE = 12 * 3600

#: Os tipos de arquivo que um jogo de navegador usa (o resto do APK fica de fora).
TIPOS = {
    ".html": "text/html; charset=utf-8", ".htm": "text/html; charset=utf-8",
    ".js": "text/javascript; charset=utf-8", ".mjs": "text/javascript; charset=utf-8",
    ".css": "text/css; charset=utf-8", ".json": "application/json", ".map": "application/json",
    ".txt": "text/plain; charset=utf-8", ".xml": "text/xml; charset=utf-8", ".csv": "text/csv; charset=utf-8",
    ".png": "image/png", ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".gif": "image/gif", ".webp": "image/webp",
    ".svg": "image/svg+xml", ".ico": "image/x-icon", ".bmp": "image/bmp",
    ".mp3": "audio/mpeg", ".ogg": "audio/ogg", ".oga": "audio/ogg", ".wav": "audio/wav", ".m4a": "audio/mp4",
    ".aac": "audio/aac", ".opus": "audio/ogg", ".mp4": "video/mp4", ".webm": "video/webm",
    ".woff": "font/woff", ".woff2": "font/woff2", ".ttf": "font/ttf", ".otf": "font/otf", ".eot": "application/vnd.ms-fontobject",
    ".wasm": "application/wasm", ".data": "application/octet-stream", ".bin": "application/octet-stream",
    ".pck": "application/octet-stream", ".mem": "application/octet-stream",
    ".atlas": "text/plain; charset=utf-8", ".fnt": "text/plain; charset=utf-8", ".glsl": "text/plain; charset=utf-8",
    ".tmx": "text/xml; charset=utf-8", ".tsx": "text/xml; charset=utf-8", ".plist": "text/xml; charset=utf-8",
    ".c3p": "application/octet-stream", ".spritefont": "text/plain; charset=utf-8",
}

#: Os nomes de pasta do HTML5 dentro do APK, na ordem.
PASTAS_DO_APK = ("assets/www/", "assets/public/")

#: Quando o jogo Cordova pede o cordova.js e o APK não o traz (ele vem do Android): este, que
#: só avisa o "deviceready" para o jogo começar -- nada de plugin nativo.
CORDOVA_FALSO = (
    "/* Lazer & Sport: o jogo roda no navegador, sem o Android por trás. */\n"
    "(function(){var d=function(){try{document.dispatchEvent(new Event('deviceready'));}catch(e){}};"
    "if(document.readyState==='loading'){document.addEventListener('DOMContentLoaded',function(){setTimeout(d,0);});}"
    "else{setTimeout(d,0);}window.cordova=window.cordova||{platformId:'browser',version:'browser'};})();\n"
)

#: Entra no começo do index.html: o quadro isolado não tem localStorage (a origem é opaca)
#: e muito jogo quebra sem ele -- aqui ele ganha um na memória (o progresso dura a partida).
CALCO = (
    "<script>/* Lazer & Sport: armazenamento na memória para o quadro isolado */(function(){"
    "function m(){var d={},o=Object.create(window.Storage?Storage.prototype:Object.prototype);"
    "o.getItem=function(k){return Object.prototype.hasOwnProperty.call(d,k)?d[k]:null};"
    "o.setItem=function(k,v){d[k]=String(v)};o.removeItem=function(k){delete d[k]};o.clear=function(){d={}};"
    "o.key=function(i){return Object.keys(d)[i]||null};"
    "Object.defineProperty(o,'length',{get:function(){return Object.keys(d).length}});return o}"
    "['localStorage','sessionStorage'].forEach(function(n){try{window[n].getItem('x')}catch(e){"
    "try{Object.defineProperty(window,n,{value:m(),configurable:true})}catch(e2){}}});})();</script>"
)


class PacoteInvalido(ValueError):
    """O pacote não serve (corrompido, perigoso ou grande demais)."""


class ApkNativo(ValueError):
    """O APK é de um jogo nativo de Android: não roda no navegador."""

    def __init__(self, motor="desconhecido"):
        super().__init__(MENSAGEM_NATIVO)
        self.motor = motor


MENSAGEM_NATIVO = (
    "Este APK é um jogo nativo de Android e não roda no navegador. "
    "Só jogos HTML5 empacotados em APK funcionam no site."
)


def _caminho_seguro(nome: str) -> str:
    """O caminho do arquivo dentro do pacote, já conferido (levanta PacoteInvalido)."""
    if "\x00" in nome or "\\" in nome or nome.startswith("/") or (len(nome) > 1 and nome[1] == ":"):
        raise PacoteInvalido(f"O pacote tem um caminho perigoso: {nome[:80]!r}.")
    partes = nome.split("/")
    if any(p in ("..",) for p in partes):
        raise PacoteInvalido(f"O pacote tem um caminho que sai da pasta: {nome[:80]!r}.")
    limpo = posixpath.normpath(nome)
    if limpo.startswith("../") or limpo == ".." or limpo.startswith("/"):
        raise PacoteInvalido(f"O pacote tem um caminho que sai da pasta: {nome[:80]!r}.")
    return limpo


def _e_link(info: zipfile.ZipInfo) -> bool:
    return stat.S_ISLNK(info.external_attr >> 16)


def ler_pasta(pacote: zipfile.ZipFile, pasta: str) -> list[tuple[str, bytes]]:
    """Os arquivos da `pasta` do pacote, com as travas: [(caminho relativo, bytes)]."""
    arquivos = []
    total = 0
    infos = pacote.infolist()
    if len(infos) > 50_000:
        raise PacoteInvalido("O pacote tem arquivos demais.")
    for info in infos:
        nome = _caminho_seguro(info.filename)
        if info.is_dir() or not nome.startswith(pasta):
            continue
        if _e_link(info):
            raise PacoteInvalido("O pacote tem um link simbólico na pasta do jogo: recusado.")
        relativo = nome[len(pasta):]
        if not relativo:
            continue
        extensao = posixpath.splitext(relativo)[1].lower()
        if extensao not in TIPOS and posixpath.basename(relativo) != "cordova.js":
            continue  # o que não é de jogo de navegador fica de fora
        if info.file_size > ARQUIVO_MAXIMO:
            raise PacoteInvalido(f"O arquivo {relativo[:60]} tem mais de {ARQUIVO_MAXIMO // MB} MB.")
        if info.file_size > MB and info.compress_size and info.file_size / info.compress_size > RAZAO_MAXIMA:
            raise PacoteInvalido("O pacote parece uma bomba de ZIP (um arquivo cresce demais ao abrir): recusado.")
        total += info.file_size
        if total > TOTAL_MAXIMO:
            raise PacoteInvalido(f"O jogo passa de {TOTAL_MAXIMO // MB} MB aberto.")
        if len(arquivos) >= ARQUIVOS_MAXIMO:
            raise PacoteInvalido(f"O jogo tem mais de {ARQUIVOS_MAXIMO} arquivos.")
        with pacote.open(info) as fonte:
            dados = fonte.read(ARQUIVO_MAXIMO + 1)
        if len(dados) > ARQUIVO_MAXIMO or len(dados) != info.file_size:
            raise PacoteInvalido(f"O arquivo {relativo[:60]} não confere com o tamanho declarado.")
        arquivos.append((relativo, dados))
    return arquivos


def html5_do_apk(arquivo) -> tuple[str, list[tuple[str, bytes]]]:
    """Abre o APK (como ZIP, só lendo) e devolve (pasta, arquivos) do jogo HTML5 de dentro.

    Levanta `ApkNativo` (com o motor reconhecido) quando não há jogo HTML5, e
    `PacoteInvalido` quando o pacote não serve.
    """
    from . import jogos_apk

    arquivo.seek(0)
    try:
        with zipfile.ZipFile(arquivo) as pacote:
            nomes = pacote.namelist()
            if "AndroidManifest.xml" not in nomes:
                raise PacoteInvalido("Esse pacote não é um APK: falta o AndroidManifest.xml.")
            for nome in nomes:
                _caminho_seguro(nome)
            motor, _ = jogos_apk.reconhecer(nomes)
            minusculos = {n.lower(): n for n in nomes}
            for pasta in PASTAS_DO_APK:
                if pasta + "index.html" in minusculos:
                    real = minusculos[pasta + "index.html"][: -len("index.html")]
                    arquivos = ler_pasta(pacote, real)
                    if not any(c.lower() == "index.html" for c, _ in arquivos):
                        break
                    return real, arquivos
            raise ApkNativo(motor)
    except zipfile.BadZipFile as exc:
        raise PacoteInvalido("O APK está corrompido ou incompleto (o pacote não abre).") from exc
    finally:
        arquivo.seek(0)


def preparar_entrada(dados: bytes) -> bytes:
    """O index.html com o armazenamento na memória logo no começo do <head>."""
    texto = dados.decode("utf-8", errors="replace")
    baixo = texto.lower()
    pos = baixo.find("<head")
    if pos >= 0:
        fim = baixo.find(">", pos)
        if fim >= 0:
            return (texto[: fim + 1] + CALCO + texto[fim + 1:]).encode("utf-8")
    return (CALCO + texto).encode("utf-8")


def publicar(jogo, arquivos: list[tuple[str, bytes]], origem: str, entrada: str = "index.html"):
    """Guarda os arquivos como uma VERSÃO nova do jogo e troca a versão de uma vez.

    A versão antiga sai depois de a nova estar inteira (quem estava jogando não
    perde o jogo no meio do carregamento).
    """
    from django.core.files.base import ContentFile
    from django.db import transaction

    from .models import ArquivoJogoWeb

    caminhos = {c for c, _ in arquivos}
    if entrada not in caminhos:
        raise PacoteInvalido(f"O jogo não tem o {entrada}.")
    resumo = hashlib.sha256()
    for caminho, dados in sorted(arquivos):
        resumo.update(caminho.encode() + b"\0" + hashlib.sha256(dados).digest())
    versao = resumo.hexdigest()[:10] + secrets.token_hex(2)
    antigos = list(ArquivoJogoWeb.objects.filter(jogo=jogo).exclude(versao=versao))
    novos = []
    try:
        for caminho, dados in arquivos:
            if caminho == entrada:
                dados = preparar_entrada(dados)
            linha = ArquivoJogoWeb(jogo=jogo, versao=versao, caminho=caminho[:300], tamanho=len(dados))
            linha.arquivo.save(f"{jogo.slug}-{versao}-{len(novos)}{posixpath.splitext(caminho)[1].lower()[:8]}",
                               ContentFile(dados), save=False)
            novos.append(linha)
        with transaction.atomic():
            ArquivoJogoWeb.objects.bulk_create(novos, batch_size=200)
            jogo.web_versao = versao
            jogo.web_entrada = entrada
            jogo.web_origem = origem
            jogo.web_tamanho = sum(n.tamanho for n in novos)
            jogo.save(update_fields=["web_versao", "web_entrada", "web_origem", "web_tamanho"])
    except Exception:
        for linha in novos:
            _apagar(linha)
        raise

    def limpar():
        for linha in antigos:
            _apagar(linha)
        ArquivoJogoWeb.objects.filter(pk__in=[a.pk for a in antigos]).delete()

    transaction.on_commit(limpar)
    return versao


def _apagar(linha):
    try:
        if linha.arquivo:
            linha.arquivo.delete(save=False)
    except Exception:  # noqa: BLE001 -- melhor esforço
        pass


def chave_assinada(slug: str, versao: str, passe: str | None = None) -> str:
    dados = {"s": slug, "v": versao}
    if passe:
        dados["p"] = passe  # o jogo por ficha (seção 161): a chave só vale com o passe valendo
    return signing.dumps(dados, salt=SAL)


def chave_vale(jogo, chave: str) -> bool:
    """Pública: a versão. Particular: a assinatura (12 h) de quem abriu a página.

    Jogo por ficha (core/fichas.py, seção 161): nem a versão nem a assinatura
    sozinhas -- só a assinatura que carrega um passe VALENDO deste jogo.
    """
    from . import fichas

    if not jogo.web_versao:
        return False
    por_ficha = bool(fichas.da(jogo.slug))
    if not jogo.particular and not por_ficha and chave == jogo.web_versao:
        return True
    try:
        dados = signing.loads(chave, salt=SAL, max_age=VALIDADE_DA_CHAVE)
    except signing.BadSignature:
        return False
    if dados.get("s") != jogo.slug or dados.get("v") != jogo.web_versao:
        return False
    return fichas.token_vale(jogo.slug, dados.get("p")) if por_ficha else True


def url_publica(jogo) -> str:
    from django.urls import reverse

    return reverse("jogo_web", args=[jogo.slug, jogo.web_versao, jogo.web_entrada or "index.html"])


def url_assinada(slug: str, versao: str, entrada: str = "index.html", passe: str | None = None) -> str:
    from django.urls import reverse

    return reverse("jogo_web", args=[slug, chave_assinada(slug, versao, passe), entrada])


def tipo_do_arquivo(caminho: str) -> str:
    extensao = posixpath.splitext(caminho)[1].lower()
    return TIPOS.get(extensao) or mimetypes.guess_type(caminho)[0] or "application/octet-stream"
