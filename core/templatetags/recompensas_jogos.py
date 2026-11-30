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
from sistema_interno.templatetags.interno_extras import estatico

register = template.Library()


@register.simple_tag(takes_context=True)
def recompensas_jogos(context):
    request = context.get("request")
    if request is None:
        return None
    from core import anuncios_jogos

    cfg = regras.config()
    lista = regras.marcos(cfg) if cfg.presentes_ligados else []
    google = regras.google_ativo(cfg)
    anuncio = bool(cfg.anuncios_ligados and (google or anuncios_jogos.ha_video_no_ar()))
    # o script do Google também vem só para os anúncios automáticos (seção 154)
    google_script = regras.google_na_pagina(cfg)
    if not lista and not anuncio and not google_script:
        return None
    logado = bool(request.user.is_authenticated)
    volta = request.get_full_path()
    return {
        "logado": logado,
        "intervalo": regras.INTERVALO,
        "presentes": {
            "marcos": [{"minutos": m, "pontos": p, "cupom": regras._tem_cupom(cfg, i + 1)} for i, (m, p) in enumerate(lista)],
        },
        # o baú animado (seção 159): o recompensas-jogos.js só baixa quando o presente aparece
        "bau": {"js": estatico("site/paginas/bau-presente.js"), "css": estatico("site/paginas/bau-presente.css")} if lista else None,
        "anuncio": {"pontos": cfg.pontos_por_anuncio, "video": not google or anuncios_jogos.ha_video_no_ar()} if anuncio else None,
        # o Google (seção 153.3): o anuncios-jogos.js carrega o script dele só com isto, depois de a página abrir
        "google": {
            "cliente": cfg.google_cliente,
            "infantil": bool(cfg.google_infantil),
            "teste": bool(cfg.google_teste),
            "script": regras.GOOGLE_SCRIPT,
            "automaticos": bool(cfg.google_automaticos),
        } if google_script else None,
        "urls": {
            "tempo": reverse("jogos_tempo"),
            "abrir": reverse("jogos_presente_abrir"),
            "comecar": reverse("jogos_anuncio_comecar"),
            "terminar": reverse("jogos_anuncio_terminar"),
            "entrar": reverse("login") + "?next=" + volta + "#login-box",
            "criar": reverse("registrar") + "?next=" + volta + "#register-box",
        },
    }
