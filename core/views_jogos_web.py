"""Os arquivos de um jogo web guardado pelo site (core/jogos_web.py; LEIA-ME-V10, seção 156)."""

from __future__ import annotations

from django.http import FileResponse, Http404, HttpResponse
from django.utils.decorators import method_decorator
from django.views import View
from django.views.decorators.clickjacking import xframe_options_sameorigin

from . import jogos_web

#: O HTML e o SVG do jogo, mesmo abertos fora do quadro, ficam sem a origem do site.
SANDBOX = "sandbox allow-scripts allow-pointer-lock allow-orientation-lock allow-popups"
#: E o jogo só fala com o próprio site: nada de anúncio, estatística ou fonte de outros sites
#: (o jogo livre que trazia o Google Analytics do autor, por exemplo). Privacidade do jogador.
SO_O_SITE = ("default-src 'self' data: blob: 'unsafe-inline' 'unsafe-eval'; "
             "connect-src 'self' data: blob:; img-src 'self' data: blob:; media-src 'self' data: blob:; "
             "font-src 'self' data:; frame-src 'none'; object-src 'none'")


@method_decorator(xframe_options_sameorigin, name="dispatch")
class ArquivoJogoWebView(View):
    def get(self, request, slug, chave, caminho):
        from .models import ArquivoJogoWeb, JogoCadastrado

        jogo = JogoCadastrado.objects.filter(slug=slug, ativo=True).only(
            "id", "slug", "particular", "web_versao", "web_entrada").first()
        if jogo is None or not jogo_web_chave_ok(jogo, chave):
            raise Http404("Jogo não encontrado")
        try:
            caminho = jogos_web._caminho_seguro(caminho)
        except jogos_web.PacoteInvalido:
            raise Http404("Arquivo não encontrado")
        linha = ArquivoJogoWeb.objects.filter(jogo=jogo, versao=jogo.web_versao, caminho=caminho).first()
        if linha is None:
            if caminho.rsplit("/", 1)[-1] == "cordova.js":
                resposta = HttpResponse(jogos_web.CORDOVA_FALSO, content_type="text/javascript; charset=utf-8")
                return self._cabecalhos(resposta, jogo, caminho)
            raise Http404("Arquivo não encontrado")
        try:
            arquivo = linha.arquivo.open("rb")
        except Exception:  # noqa: BLE001 -- o armazenamento perdeu o arquivo
            raise Http404("Arquivo não encontrado")
        resposta = FileResponse(arquivo, content_type=jogos_web.tipo_do_arquivo(caminho))
        if linha.tamanho:
            resposta["Content-Length"] = str(linha.tamanho)
        return self._cabecalhos(resposta, jogo, caminho)

    head = get

    @staticmethod
    def _cabecalhos(resposta, jogo, caminho):
        resposta["X-Content-Type-Options"] = "nosniff"
        resposta["Access-Control-Allow-Origin"] = "*"
        resposta["Cross-Origin-Resource-Policy"] = "cross-origin"
        resposta["X-Robots-Tag"] = "noindex"
        if caminho.lower().endswith((".html", ".htm", ".svg", ".xml")):
            resposta["Content-Security-Policy"] = SANDBOX + "; " + SO_O_SITE
        # a versão está no endereço: o arquivo não muda; o particular não fica em cache compartilhado
        resposta["Cache-Control"] = "private, max-age=3600" if jogo.particular else "public, max-age=604800, immutable"
        return resposta


def jogo_web_chave_ok(jogo, chave):
    return jogos_web.chave_vale(jogo, chave)
