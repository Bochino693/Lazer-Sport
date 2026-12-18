"""A compressão das respostas sem comprimir o que já vem comprimido (LEIA-ME-V10, seção 189).

O GZipMiddleware do Django comprime TODA resposta que passa por ele -- e os
arquivos do static passam (o WhiteNoise fica depois dele na lista). Para o
CSS e o JS isso não acontecia: o WhiteNoise já entrega o .gz pronto, feito no
collectstatic, e a resposta chega com Content-Encoding. Mas o que o
collectstatic não comprime de propósito -- os núcleos do emulador (.data, que
já são 7z), as fotos (.jpg, .png, .webp), as fontes .woff2, os sons -- o Django
comprimia de novo, NA HORA, a cada pedido:

  * o servidor gastava processador para nada (o fceumm-wasm.data de 1.053.503
    bytes saía com 1.054.015: maior que o original; o ícone de 32 KB, idem);
  * a resposta perdia o Content-Length (a compressão é em fluxo): o emulador
    mostrava "Baixando o núcleo 0,52 MB" em vez da porcentagem, e o
    Cloudflare não sabia o tamanho;
  * o ETag virava "fraco" (W/), e um pedido de parte do arquivo (Range, 206)
    sairia comprimido -- quebrado.

Aqui o mesmo GZipMiddleware, mas que deixa passar como está:
  * tudo o que vem do STATIC_URL (o WhiteNoise já decidiu: ou tem o .gz, ou o
    arquivo não ganha nada com a compressão);
  * os tipos que já são comprimidos (imagem, vídeo, som, fontes woff, zip, 7z,
    APK, wasm comprimido...), venham de onde vierem;
  * a resposta parcial (206).
O resto (as páginas, o JSON, os jogos livres em HTML/JS, as ROMs pequenas)
continua comprimido como antes.
"""

from django.conf import settings
from django.middleware.gzip import GZipMiddleware

#: O começo do Content-Type de quem já chega comprimido (comprimir de novo só gasta).
TIPOS_JA_COMPRIMIDOS = (
    "image/",
    "video/",
    "audio/",
    "font/woff",
    "application/font-woff",
    "application/zip",
    "application/x-zip",
    "application/gzip",
    "application/x-gzip",
    "application/x-7z",
    "application/x-rar",
    "application/x-brotli",
    "application/vnd.android.package-archive",
    "application/pdf",
)
#: O SVG é imagem, mas é texto: esse continua comprimido.
TIPOS_DE_TEXTO = ("image/svg+xml",)


def ja_comprimido(content_type: str) -> bool:
    """O tipo já vem comprimido (comprimir de novo não economiza nada)?"""
    tipo = (content_type or "").split(";", 1)[0].strip().lower()
    if not tipo or tipo in TIPOS_DE_TEXTO:
        return False
    return tipo.startswith(TIPOS_JA_COMPRIMIDOS)


def e_do_static(caminho: str) -> bool:
    prefixo = getattr(settings, "STATIC_URL", "/static/") or "/static/"
    if not prefixo.startswith("/"):
        prefixo = "/" + prefixo
    return (caminho or "").startswith(prefixo)


class GZipSeletivoMiddleware(GZipMiddleware):
    """O GZipMiddleware, menos para o static e para o que já vem comprimido."""

    def process_response(self, request, response):
        if response.status_code == 206 or e_do_static(getattr(request, "path", "")):
            return response
        if ja_comprimido(response.get("Content-Type", "")):
            return response
        return super().process_response(request, response)
