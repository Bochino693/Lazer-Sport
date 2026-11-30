"""O que a página da área de jogos precisa para os presentes e os anúncios (LEIA-ME-V10, seção 153).

`{% recompensas_jogos as rj %}` devolve a configuração pronta para o JavaScript
(recompensas-jogos.js), ou None quando nada está ligado. Lê só a configuração,
que mora no cache: a página não ganha consulta ao banco por causa disto (o
tempo do dia e o presente pronto vêm no primeiro pulso, depois de a página abrir).
"""

from __future__ import annotations

from django import template
from django.urls import reverse

from core import recompensas_jogos as regras

register = template.Library()


@register.simple_tag(takes_context=True)
def recompensas_jogos(context):
    request = context.get("request")
    if request is None:
        return None
    cfg = regras.config()
    lista = regras.marcos(cfg) if cfg.presentes_ligados else []
    if not lista:
        return None
    logado = bool(request.user.is_authenticated)
    volta = request.get_full_path()
    return {
        "logado": logado,
        "intervalo": regras.INTERVALO,
        "presentes": {
            "marcos": [{"minutos": m, "pontos": p, "cupom": regras._tem_cupom(cfg, i + 1)} for i, (m, p) in enumerate(lista)],
        },
        "urls": {
            "tempo": reverse("jogos_tempo"),
            "abrir": reverse("jogos_presente_abrir"),
            "entrar": reverse("login") + "?next=" + volta + "#login-box",
            "criar": reverse("registrar") + "?next=" + volta + "#register-box",
        },
    }
