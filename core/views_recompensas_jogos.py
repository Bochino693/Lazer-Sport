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
        from . import fichas

        try:
            dados = regras.pulsar(request.user)
            # a página de um jogo por ficha manda qual é: o mesmo tempo anda a ficha (seção 161)
            jogo = str(_corpo(request).get("jogo") or "")[:80]
            dados["ficha"] = fichas.creditar(request.user, jogo, dados.pop("credito", 0)) if jogo else None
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


# ---------------------------------------------------------------- os anúncios com recompensa (seção 153.2)

def _corpo(request) -> dict:
    import json

    try:
        pedido = json.loads(request.body[:2048] or b"{}")
    except ValueError:
        return {}
    return pedido if isinstance(pedido, dict) else {}


def _barrado_sem_conta(request):
    """Os anúncios aceitam quem não entrou (vê e é convidado a entrar); robôs e outros sites, não."""
    from . import presenca_jogos
    from .views_jogos import _mesmo_site

    if not _mesmo_site(request):
        return _json({"ok": False, "erro": "de outro site"}, 403)
    if presenca_jogos.e_robo(request):
        return _json({"ok": False, "erro": "robô"}, 403)
    return None


class ComecarAnuncioView(View):
    """POST /jogos/anuncio/comecar/ {fonte}: a exibição (o token) e o vídeo a mostrar."""

    http_method_names = ["post"]

    def post(self, request):
        from . import anuncios_jogos

        recusa = _barrado_sem_conta(request)
        if recusa:
            return recusa
        fonte = str(_corpo(request).get("fonte") or "video")
        try:
            dados = anuncios_jogos.comecar(request, fonte)
        except anuncios_jogos.ErroAnuncio as erro:
            return _json({"ok": False, "erro": str(erro), "motivo": erro.motivo, **erro.extras}, 409)
        except DatabaseError:
            log.warning("Anúncio dos jogos: não deu para começar")
            return _json({"ok": False, "erro": "Sem anúncio agora.", "motivo": "sem_anuncio"}, 503)
        return _json({"ok": True, **dados})


class TerminarAnuncioView(View):
    """POST /jogos/anuncio/terminar/ {token}: confere o tempo no servidor e paga (uma vez)."""

    http_method_names = ["post"]

    def post(self, request):
        from . import anuncios_jogos

        recusa = _barrado_sem_conta(request)
        if recusa:
            return recusa
        try:
            dados = anuncios_jogos.terminar(request, _corpo(request).get("token"))
        except anuncios_jogos.ErroAnuncio as erro:
            return _json({"ok": False, "erro": str(erro), "motivo": erro.motivo, **erro.extras}, 409)
        except DatabaseError:
            log.warning("Anúncio dos jogos: não deu para terminar")
            return _json({"ok": False, "erro": "Não deu para contar agora. Tente de novo."}, 503)
        return _json({"ok": True, **dados})


class CliqueAnuncioView(View):
    """GET /jogos/anuncio/clique/<token>/: conta o clique no vídeo e leva ao parceiro."""

    def get(self, request, token):
        from django.http import Http404
        from django.shortcuts import redirect

        from . import anuncios_jogos

        destino = anuncios_jogos.clicou(token)
        if not destino:
            raise Http404
        return redirect(destino)


def ads_txt(request):
    """/ads.txt: a linha do Google, só quando há código de editor válido (seção 153.3)."""
    from django.http import Http404, HttpResponse

    linha = regras.linha_ads_txt()
    if not linha:
        raise Http404
    resposta = HttpResponse(linha, content_type="text/plain; charset=utf-8")
    resposta["Cache-Control"] = "public, max-age=3600"
    return resposta


# ------------------------------------------------------------------ as fichas dos jogos (seção 161)

def _dados_da_ficha(request, slug, passe=None):
    """O preço, o saldo, o passe valendo e, no jogo web, o endereço com o passe."""
    from . import fichas
    from .models import CarteiraPontos

    custo, minutos = fichas.da(slug) or (0, 0)
    dados = {"ok": True, "slug": slug, "custo": custo, "minutos": minutos, "logado": request.user.is_authenticated}
    if request.user.is_authenticated:
        dados["saldo"] = CarteiraPontos.objects.filter(usuario=request.user).values_list("saldo", flat=True).first() or 0
        if passe is None:
            passe = fichas.passe_ativo(request.user, slug)
        dados["passe"] = fichas.situacao_do_passe(passe)
        if passe is not None and passe.estado == passe.Estado.ATIVO:
            dados["src"] = _endereco_com_passe(slug, passe.token)
    return dados


def _endereco_com_passe(slug, token):
    """O jogo web (HTML5, APK web): a chave do endereço carrega o passe. Outros: None (o passe vai pela sessão)."""
    from . import jogos_web
    from .models import JogoCadastrado

    jogo = JogoCadastrado.objects.filter(slug=slug, ativo=True).only("slug", "web_versao", "web_entrada").first()
    if jogo is None or not jogo.web_versao:
        return None
    return jogos_web.url_assinada(slug, jogo.web_versao, jogo.web_entrada or "index.html", passe=token)


class FichaDoJogoView(View):
    """GET: o preço e o passe valendo. POST {mais}: usa uma ficha (core/fichas.comprar)."""

    http_method_names = ["get", "post"]

    def get(self, request, slug):
        from . import fichas

        if request.user.is_authenticated:
            fichas.devolver_se_preciso(request.user)
        return _json(_dados_da_ficha(request, slug))

    def post(self, request, slug):
        from . import fichas

        recusa = _barrado(request)
        if recusa:
            return recusa
        try:
            r = fichas.comprar(request.user, slug, mais=bool(_corpo(request).get("mais")))
        except fichas.ErroFicha as erro:
            status = {"entrar": 403, "gratis": 404, "saldo": 402, "valendo": 409}.get(erro.codigo, 400)
            corpo = {"ok": False, "erro": erro.texto, "codigo": erro.codigo, **erro.extra}
            if erro.codigo == "saldo":
                corpo["jeitos"] = _jeitos_de_ganhar()
            return _json(corpo, status)
        except DatabaseError:
            log.warning("Ficha: não deu para usar agora")
            return _json({"ok": False, "erro": "Não deu para usar a ficha agora. Tente de novo."}, 503)
        dados = _dados_da_ficha(request, slug, passe=r["passe"])
        dados.update({"saldo": r["saldo"], "cobrou": r["cobrou"], "nome": r["nome"]})
        return _json(dados)


def _jeitos_de_ganhar():
    cfg = regras.config()
    jeitos = []
    lista = regras.marcos(cfg) if cfg.presentes_ligados else []
    if lista:
        jeitos.append({"tipo": "presente", "texto": "Presentes pelo tempo de jogo: " + ", ".join(f"{p} pontos" for _, p in lista)})
    if cfg.anuncios_ligados:
        jeitos.append({"tipo": "anuncio", "texto": f"Assista a um anúncio até o fim: {cfg.pontos_por_anuncio} pontos"})
    jeitos.append({"tipo": "jogos", "texto": "Jogue os jogos grátis para juntar tempo e abrir presentes"})
    return jeitos
