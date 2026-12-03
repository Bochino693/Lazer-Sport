"""Licenças das máquinas: gerar o serial e catalogar o APK de cada máquina.

Esta tela mora no painel interno e só abre para o SUPERADMINISTRADOR (o
dono), como a dos jogos. O serial sai aqui no formato
XXXX-XXXX-XXXX-XXXX; é ele que você cola no GRAVAR_SERIAL.bat do jogo
(tools\\preparar_licenca.ps1), monta o APK e sobe a cópia de volta aqui.

O jogo roda 100% OFFLINE: este site é o CATÁLOGO (qual serial e qual APK
são de qual máquina), NÃO um interruptor remoto -- gerar/apagar aqui não
liga nem derruba a máquina na rua.
"""
from __future__ import annotations

from django.contrib import messages
from django.db import DatabaseError
from django.db.models import Count
from django.shortcuts import get_object_or_404, redirect, render
from django.views import View

from core.models import JogoCadastrado, LicencaMaquina
from core.objetos_3d import tabela_pronta

from .views import SuperusuarioInternoRequiredMixin


class LicencasInnerView(SuperusuarioInternoRequiredMixin, View):
    """Lista os jogos, gera seriais e mostra as máquinas que já têm serial."""

    rota_padrao = "licencas_inner"
    template_name = "licencas_inner.html"

    def get(self, request):
        # Antes do migrate a tela explica em vez de cair (como a de jogos).
        if not (tabela_pronta(JogoCadastrado) and tabela_pronta(LicencaMaquina)):
            return render(request, self.template_name, {"tabela_ausente": True})
        try:
            jogos = list(
                JogoCadastrado.objects.order_by("ordem", "nome")
                .annotate(n_licencas=Count("licencas"))
            )
            licencas = list(
                LicencaMaquina.objects.select_related("jogo", "estabelecimento")
                .order_by("-criacao")
            )
            com_apk = sum(1 for lic in licencas if lic.apk)
            jogos_com_serial = sum(1 for jogo in jogos if jogo.n_licencas)
        except DatabaseError:
            # deploy antes do migrate 0240 (a coluna do APK ainda não existe)
            return render(request, self.template_name, {"tabela_ausente": True})

        total = len(licencas)
        return render(request, self.template_name, {
            "jogos": jogos,
            "licencas": licencas,
            "total": total,
            "com_apk": com_apk,
            "sem_apk": total - com_apk,
            "jogos_com_serial": jogos_com_serial,
        })

    def post(self, request):
        if request.POST.get("acao") != "gerar":
            return redirect("licencas_inner")

        jogo = get_object_or_404(JogoCadastrado, pk=request.POST.get("jogo"))
        try:
            quantidade = int(request.POST.get("quantidade") or 1)
        except (TypeError, ValueError):
            quantidade = 1
        quantidade = max(1, min(500, quantidade))

        criadas = LicencaMaquina.criar_varias(jogo, quantidade)
        if len(criadas) == 1:
            messages.success(
                request, f"Serial gerado para “{jogo.nome}”: {criadas[0].serial}"
            )
        else:
            messages.success(
                request, f"{len(criadas)} seriais gerados para “{jogo.nome}”."
            )
        return redirect("licencas_inner")
