"""Os endereços dos presentes pelo tempo de jogo (LEIA-ME-V10, seção 153).

  POST /jogos/tempo/           o pulso da página (só com conta): soma o tempo e diz se há presente
  POST /jogos/presente/abrir/  abre o presente pronto: o prêmio e o saldo

As regras e as travas moram em core/recompensas_jogos.py. Aqui: conta, CSRF
(o middleware cobra; a página manda o X-CSRFToken), mesmo site e robôs fora.
"""

from __future__ import annotations

import logging

from django.db import DatabaseError
from django.http import JsonResponse
from django.views import View

from . import recompensas_jogos as regras

log = logging.getLogger(__name__)


def _json(dados, status=200):
    resposta = JsonResponse(dados, status=status)
    resposta["Cache-Control"] = "no-store"
    return resposta


def _barrado(request):
    """A resposta de recusa comum (sem conta, de outro site, robô), ou None."""
    from . import presenca_jogos
    from .views_jogos import _mesmo_site

    if not _mesmo_site(request):
        return _json({"ok": False, "erro": "de outro site"}, 403)
    if not request.user.is_authenticated:
        return _json({"ok": False, "erro": "Entre na sua conta para guardar o prêmio.", "entrar": True}, 403)
    if presenca_jogos.e_robo(request):
        return _json({"ok": False, "erro": "robô"}, 403)
    return None


class TempoDeJogoView(View):
    """O pulso: a aba à vista, com a pessoa mexendo, a cada `regras.INTERVALO` segundos."""

    http_method_names = ["post"]

    def post(self, request):
        recusa = _barrado(request)
        if recusa:
            return recusa
        if not regras.pode_pulsar(request.user):
            return _json({"ok": False, "erro": "devagar", "intervalo": regras.INTERVALO}, 429)
        try:
            dados = regras.pulsar(request.user)
        except DatabaseError:
            log.warning("Tempo de jogo: não deu para somar o pulso")
            return _json({"ok": False, "erro": "tente de novo", "intervalo": regras.INTERVALO}, 503)
        return _json({"ok": True, "intervalo": regras.INTERVALO, **dados})


class AbrirPresenteView(View):
    """Abre o próximo presente pronto (uma vez por marco: a trava está em `regras.abrir`)."""

    http_method_names = ["post"]

    def post(self, request):
        recusa = _barrado(request)
        if recusa:
            return recusa
        try:
            dados = regras.abrir(request.user)
        except regras.ErroPresente as erro:
            return _json({"ok": False, "erro": str(erro), "situacao": regras.situacao_de(request.user)}, 409)
        except DatabaseError:
            log.warning("Presente do tempo de jogo: não deu para abrir")
            return _json({"ok": False, "erro": "Não deu para abrir agora. Tente de novo em instantes."}, 503)
        return _json({"ok": True, **dados})
