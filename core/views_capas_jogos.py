"""A CAPA ILUSTRADA QUE AINDA VAI SER DESENHADA (LEIA-ME-V10, seção 166).

/midia/capa-gerada/<slug>/<assinatura>.webp (e ".w320.webp", a do cartão): desenha a capa do jogo
(core/capas_geradas.py), guarda no banco (JogoCadastrado.capa_gerada) e redireciona para a guardada
(/midia/banco/..., com o cache de um ano). Na segunda vez, só redireciona. Mora em /midia/ porque
o painel (interno.) mostra as mesmas capas do site.
"""

from __future__ import annotations

import logging
import re

from django.http import Http404, HttpResponse, HttpResponseRedirect

from . import capas_geradas
from .arquivos_no_banco import LARGURAS, e_endereco_do_banco, endereco_com_largura
from .models import JogoCadastrado

log = logging.getLogger(__name__)


def _redirecionar(url, cache="public, max-age=86400"):
    resposta = HttpResponseRedirect(url)
    resposta["Cache-Control"] = cache
    return resposta


def capa_gerada(request, slug, assinatura, largura=None):
    if request.method not in ("GET", "HEAD"):
        raise Http404
    if not re.fullmatch(r"[0-9a-f]{8}", assinatura or "") or (largura is not None and largura not in LARGURAS):
        raise Http404("Capa não encontrada.")
    jogo = JogoCadastrado.objects.filter(slug=slug).first()
    if jogo is None or (jogo.particular and not getattr(request.user, "is_staff", False)):
        raise Http404("Jogo não encontrado")
    atual = capas_geradas.assinatura(capas_geradas.dados_do_jogo(jogo))
    if assinatura != atual:
        # o endereço de um desenho antigo (o catálogo guardado antes da mudança): o de agora
        return _redirecionar(f"{capas_geradas.ROTA}{slug}/{atual}{f'.w{largura}' if largura else ''}.webp", "public, max-age=60")
    try:
        capas_geradas.garantir(jogo)
    except capas_geradas.SemVez:
        resposta = HttpResponse("Tente de novo em instantes.", status=503, content_type="text/plain; charset=utf-8")
        resposta["Retry-After"] = "2"
        resposta["Cache-Control"] = "no-store"
        return resposta
    url = jogo.capa_gerada.url
    if largura and e_endereco_do_banco(url):
        url = endereco_com_largura(url, largura)
    return _redirecionar(url)
