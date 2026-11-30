"""As páginas e os endereços do Android na nuvem (core/android_nuvem.py; LEIA-ME-V10, seção 162)."""

from __future__ import annotations

from django.http import Http404
from django.shortcuts import get_object_or_404, render
from django.utils.decorators import method_decorator
from django.views import View
from django.views.decorators.clickjacking import xframe_options_sameorigin

from . import android_nuvem
from .views_recompensas_jogos import _barrado, _json


def _jogo(slug, request):
    from .models import JogoCadastrado

    jogo = JogoCadastrado.objects.filter(slug=slug, ativo=True).exclude(android_pacote="").first()
    if jogo is None or (jogo.particular and not request.user.is_staff):
        raise Http404("Jogo não encontrado")
    return jogo


@method_decorator(xframe_options_sameorigin, name="dispatch")
class JogoAndroidView(View):
    """O reprodutor: a tela do Android em tela cheia (o pulso, os presentes e as fichas valem aqui)."""

    def get(self, request, slug):
        from django.urls import reverse

        jogo = _jogo(slug, request)
        resposta = render(request, "jogo_android.html", {
            "jogo": jogo,
            "ligado": android_nuvem.ativo(),
            "presenca_jogos": {"jogo": jogo.slug},
            "urls": {"pedir": reverse("jogo_android_sessao", args=[jogo.slug]), "voltar": reverse("jogo", args=[jogo.slug])},
        })
        resposta["Cache-Control"] = "private, no-store"
        resposta["X-Robots-Tag"] = "noindex"
        return resposta


class PedirSessaoView(View):
    http_method_names = ["post"]

    def post(self, request, slug):
        recusa = _barrado(request)
        if recusa:
            return recusa
        jogo = _jogo(slug, request)
        try:
            sessao = android_nuvem.pedir(request.user, jogo)
        except android_nuvem.ErroAndroid as erro:
            status = {"entrar": 403, "desligado": 503, "ficha": 402, "jogo": 404}.get(erro.codigo, 502)
            return _json({"ok": False, "erro": erro.texto, "codigo": erro.codigo}, status)
        return _json(android_nuvem.situacao(sessao, tocar=False))


class SessaoView(View):
    """GET: a fila e o tempo (e a chave curta da imagem). POST .../encerrar/: sair."""

    http_method_names = ["get", "post"]

    def _sessao(self, request, token):
        from .models import SessaoAndroid

        if not request.user.is_authenticated:
            raise Http404
        return get_object_or_404(SessaoAndroid.objects.select_related("jogo"), token=token, usuario=request.user)

    def get(self, request, token):
        return _json(android_nuvem.situacao(self._sessao(request, token)))

    def post(self, request, token):
        sessao = self._sessao(request, token)
        android_nuvem.encerrar(sessao, "saiu")
        sessao.refresh_from_db()
        return _json(android_nuvem.situacao(sessao, tocar=False))
