"""Licenças das máquinas: gerar o serial (ativador) de cada máquina.

Esta tela mora no painel interno e só abre para o SUPERADMINISTRADOR (o
dono), como a dos jogos. Ela lista os JOGOS OFICIAIS da Lazer & Sport (os
da casa, em core/arena.JOGOS -- Dragon Bowling, Super Boxing, Lazer Shot
e companhia), e NÃO os jogos cadastrados no portal.

O FLUXO é 100% OFFLINE e tem três passos:

  1. aqui no site você GERA o serial (o ativador) do jogo, dizendo para
     qual ESTABELECIMENTO/máquina é;
  2. no PC você roda o GRAVAR_SERIAL.bat do jogo, cola o serial: o .bat
     grava o serial dentro do jogo E JÁ MONTA O APK com ele embutido;
  3. instala esse APK na TV Box da máquina.

O APK NÃO sobe para o site: o ativador já vai embutido nele. Este site é
só o CATÁLOGO de qual serial é de qual máquina -- não liga nem derruba
nada na rua.
"""
from __future__ import annotations

from django.contrib import messages
from django.db import DatabaseError
from django.db.models import Count
from django.shortcuts import redirect, render
from django.views import View

from core import arena
from core.models import Estabelecimentos, LicencaMaquina
from core.objetos_3d import tabela_pronta

from .templatetags.interno_extras import estatico
from .views import SuperusuarioInternoRequiredMixin


class LicencasInnerView(SuperusuarioInternoRequiredMixin, View):
    """Lista os jogos OFICIAIS da casa, gera seriais e mostra as máquinas."""

    rota_padrao = "licencas_inner"
    template_name = "licencas_inner.html"

    def _jogos_oficiais(self, contagem):
        """Os 9 jogos da casa (core/arena.JOGOS) com a arte e quantos seriais já saíram."""
        jogos = []
        for jogo in arena.JOGOS:
            jogos.append({
                "slug": jogo["slug"],
                "titulo": jogo["titulo"],
                "maquina": jogo["maquina"],
                "chamada": jogo.get("chamada", ""),
                "cor": jogo.get("cor") or "#ff6b1a",
                "capa": estatico(jogo["capa"]) if jogo.get("capa") else "",
                "n_licencas": contagem.get(jogo["slug"], 0),
            })
        return jogos

    def get(self, request):
        # Antes do migrate a tela explica em vez de cair (como a de jogos).
        if not tabela_pronta(LicencaMaquina):
            return render(request, self.template_name, {"tabela_ausente": True})
        try:
            contagem = dict(
                LicencaMaquina.objects.values_list("jogo_slug")
                .annotate(n=Count("id"))
                .values_list("jogo_slug", "n")
            )
            licencas = list(
                LicencaMaquina.objects.select_related("jogo", "estabelecimento")
                .order_by("-criacao")
            )
            estabelecimentos = list(
                Estabelecimentos.objects.order_by("nome_estabelecimento")
                .only("id", "nome_estabelecimento")
            )
        except DatabaseError:
            # deploy antes do migrate (a coluna ainda não existe)
            return render(request, self.template_name, {"tabela_ausente": True})

        jogos = self._jogos_oficiais(contagem)
        total = len(licencas)
        estab_atendidos = len({lic.estabelecimento_id for lic in licencas if lic.estabelecimento_id})
        proximo_numero = max((lic.numero_maquina for lic in licencas if lic.numero_maquina), default=0) + 1
        return render(request, self.template_name, {
            "jogos": jogos,
            "licencas": licencas,
            "estabelecimentos": estabelecimentos,
            "total": total,
            "jogos_com_serial": sum(1 for j in jogos if j["n_licencas"]),
            "estab_atendidos": estab_atendidos,
            "proximo_numero": proximo_numero,
        })

    def post(self, request):
        if request.POST.get("acao") != "gerar":
            return redirect("licencas_inner")

        slug = (request.POST.get("jogo") or "").strip()
        jogo = arena.JOGOS_POR_SLUG.get(slug)
        if not jogo:
            messages.error(request, "Escolha um jogo oficial da Lazer & Sport.")
            return redirect("licencas_inner")

        try:
            quantidade = int(request.POST.get("quantidade") or 1)
        except (TypeError, ValueError):
            quantidade = 1
        quantidade = max(1, min(500, quantidade))

        # O estabelecimento é DIGITADO pelo nome: reaproveita um com o mesmo
        # nome (sem diferenciar maiúsculas) ou cria um novo na hora.
        estab = None
        estab_nome = (request.POST.get("estabelecimento_nome") or "").strip()
        if estab_nome:
            estab = (Estabelecimentos.objects
                     .filter(nome_estabelecimento__iexact=estab_nome).first())
            if estab is None:
                estab = Estabelecimentos.objects.create(nome_estabelecimento=estab_nome[:180])

        apelido = (request.POST.get("apelido") or "").strip()[:80]

        criadas = LicencaMaquina.criar_varias(
            quantidade=quantidade, jogo_slug=slug, estabelecimento=estab,
        )
        # Apelido (identificação da máquina): um só quando é 1; numerado quando são vários.
        if apelido and criadas:
            if len(criadas) == 1:
                criadas[0].apelido = apelido[:80]
            else:
                for i, lic in enumerate(criadas, 1):
                    lic.apelido = f"{apelido} #{i}"[:80]
            LicencaMaquina.objects.bulk_update(criadas, ["apelido"])

        onde = f" ({estab.nome_estabelecimento})" if estab else ""
        if len(criadas) == 1:
            lic = criadas[0]
            messages.success(
                request,
                f"Máquina Nº {lic.numero_maquina:04d} — serial de “{jogo['titulo']}”"
                f"{onde}: {lic.serial}. Escreva o Nº {lic.numero_maquina:04d} dentro da máquina.",
            )
        else:
            n1 = criadas[0].numero_maquina
            n2 = criadas[-1].numero_maquina
            messages.success(
                request,
                f"{len(criadas)} seriais gerados para “{jogo['titulo']}”{onde} — "
                f"máquinas Nº {n1:04d} a {n2:04d}.",
            )
        return redirect("licencas_inner")
