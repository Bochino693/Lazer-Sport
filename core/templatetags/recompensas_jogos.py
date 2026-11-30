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
    # o jogo desta página e o preço da ficha dele (seção 161): o relógio e a ficha vêm mesmo com o resto desligado
    from core import fichas

    presenca = context.get("presenca_jogos") or {}
    jogo = presenca.get("jogo") if isinstance(presenca, dict) else ""
    if jogo == "auto":  # a página dos jogos da casa: o jogo em foco
        atual = context.get("atual") or {}
        jogo = atual.get("slug", "") if isinstance(atual, dict) else ""
    preco = fichas.da(jogo) if jogo else None
    if not lista and not anuncio and not google_script and not preco:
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
        "jogo": jogo or "",
        "ficha": {"custo": preco[0], "minutos": preco[1], "url": reverse("jogo_ficha", args=[jogo])} if preco else None,
        "urls": {
            "pontos": reverse("meus_pontos"),
            "tempo": reverse("jogos_tempo"),
            "abrir": reverse("jogos_presente_abrir"),
            "comecar": reverse("jogos_anuncio_comecar"),
            "terminar": reverse("jogos_anuncio_terminar"),
            "entrar": reverse("login") + "?next=" + volta + "#login-box",
            "criar": reverse("registrar") + "?next=" + volta + "#register-box",
        },
    }


@register.simple_tag
def ficha_do_jogo(slug):
    """O preço da ficha do jogo (seção 161): {"custo", "minutos"} ou None (grátis). Do cache, sem consulta."""
    from core import fichas

    preco = fichas.da(slug)
    return {"custo": preco[0], "minutos": preco[1]} if preco else None
