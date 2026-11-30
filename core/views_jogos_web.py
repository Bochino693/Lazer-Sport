"""Os arquivos de um jogo web guardado pelo site (core/jogos_web.py; LEIA-ME-V10, seção 156).

O jogo livre (seção 163) mora na pasta jogos_livres/ do repositório: o mesmo endereço, os
mesmos cabeçalhos e a mesma chave; só o arquivo vem do disco em vez do banco.
"""

from __future__ import annotations

from django.http import FileResponse, Http404, HttpResponse
from django.utils.decorators import method_decorator
from django.views import View
from django.views.decorators.clickjacking import xframe_options_sameorigin

from . import jogos_livres, jogos_web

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
            "id", "slug", "particular", "web_versao", "web_entrada", "web_origem").first()
        if jogo is None or not jogo_web_chave_ok(jogo, chave):
            raise Http404("Jogo não encontrado")
        if jogo.web_origem == jogos_livres.ORIGEM:
            return self._da_pasta(jogo, caminho)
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

    def _da_pasta(self, jogo, caminho):
        """O jogo livre que mora na pasta do repositório (core/jogos_livres.py, seção 163)."""
        arquivo = jogos_livres.arquivo_servido(jogo.slug, caminho)
        if arquivo is None:
            if caminho.rsplit("/", 1)[-1] == "cordova.js":
                resposta = HttpResponse(jogos_web.CORDOVA_FALSO, content_type="text/javascript; charset=utf-8")
                return self._cabecalhos(resposta, jogo, caminho)
            raise Http404("Arquivo não encontrado")
        if caminho == (jogo.web_entrada or "index.html"):
            # a entrada ganha o armazenamento na memória (o quadro isolado não tem), como a do banco
            resposta = HttpResponse(jogos_web.preparar_entrada(arquivo.read_bytes()), content_type=jogos_web.tipo_do_arquivo(caminho))
        else:
            resposta = FileResponse(arquivo.open("rb"), content_type=jogos_web.tipo_do_arquivo(caminho))
            resposta["Content-Length"] = str(arquivo.stat().st_size)
        return self._cabecalhos(resposta, jogo, caminho)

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


class RomLivreView(View):
    """A ROM de um jogo livre de console (seção 165), da pasta do repositório, para o emulador do site.

    O mesmo nível de proteção das partes dos outros jogos de console (seção 161): o endereço só
    chega ao reprodutor pelo passe; quem já tem o endereço baixa. A versão no endereço: o arquivo
    nunca muda nele (cache de um ano).
    """

    def get(self, request, slug, versao, nome):
        arquivo = jogos_livres.rom_servida(slug, versao, nome)
        if arquivo is None:
            raise Http404("Arquivo não encontrado")
        resposta = FileResponse(arquivo.open("rb"), content_type="application/octet-stream")
        resposta["Content-Length"] = str(arquivo.stat().st_size)
        resposta["X-Content-Type-Options"] = "nosniff"
        resposta["Access-Control-Allow-Origin"] = "*"
        resposta["Cross-Origin-Resource-Policy"] = "cross-origin"
        resposta["X-Robots-Tag"] = "noindex"
        resposta["Cache-Control"] = "public, max-age=31536000, immutable"
        return resposta

    head = get
