"""ANÚNCIOS E PRESENTES DOS JOGOS (/site/recompensas-jogos/; LEIA-ME-V10, seção 153).

A tela da Gestão (e do dono) para o que dá pontos na área de jogos:

* os PRESENTES PELO TEMPO DE JOGO: liga/desliga, os marcos (minutos de jogo no
  dia) e os pontos de cada presente, o limite por dia e, se quiser, um cupom da
  loja de pontos no lugar dos pontos em um dos presentes;
* os NÚMEROS: presentes abertos e pontos dados, por dia.

As regras moram em core/recompensas_jogos.py; aqui só se lê, confere e grava
a configuração. Sem select: as escolhas são chips.
"""

from __future__ import annotations

from django.shortcuts import render
from django.views.generic import View

from core import recompensas_jogos as regras
from core.models import ConfigRecompensasJogos, RecompensaCupom

from .permissoes import GESTAO
from .utils import ErroDeFormulario
from .views import InternoRequiredMixin, RespostaJSONMixin

#: Quantas linhas de marco a tela mostra (as vazias não contam).
LINHAS_DE_MARCO = regras.MARCOS_MAXIMO
#: Quantos dias de números a tela mostra.
DIAS_DE_NUMEROS = 14


def _inteiro(request, campo, rotulo, minimo, maximo, padrao=None):
    bruto = (request.POST.get(campo) or "").strip()
    if not bruto:
        if padrao is not None:
            return padrao
        raise ErroDeFormulario(f"Informe {rotulo}.", campo=campo, titulo="Confira o campo")
    if not bruto.isdigit() or not (minimo <= int(bruto) <= maximo):
        raise ErroDeFormulario(
            f"{rotulo[0].upper() + rotulo[1:]}: use um número inteiro de {minimo} a {maximo}.",
            campo=campo, titulo="Confira o campo",
        )
    return int(bruto)


class RecompensasJogosView(RespostaJSONMixin, InternoRequiredMixin, View):
    template_name = "recompensas_jogos_inner.html"
    rota_padrao = "recompensas_jogos"
    #: Cobrado no dispatch (o superusuário passa): vale para o GET e o POST.
    funcoes_necessarias = (GESTAO,)

    def get(self, request):
        cfg = regras.config()
        minutos = regras.ler_numeros(cfg.presentes_marcos)
        pontos = regras.ler_numeros(cfg.presentes_pontos)
        linhas = []
        for i in range(LINHAS_DE_MARCO):
            linhas.append({
                "numero": i + 1,
                "minutos": minutos[i] if i < len(minutos) else "",
                "pontos": pontos[i] if i < len(pontos) else "",
            })
        return render(request, self.template_name, {
            "cfg": cfg,
            "linhas_marco": linhas,
            "recompensas": list(RecompensaCupom.objects.filter(ativo=True).order_by("ordem", "custo_pontos")),
            "presentes": regras.numeros_dos_presentes(DIAS_DE_NUMEROS),
            "dias_de_numeros": DIAS_DE_NUMEROS,
        })

    # ------------------------------------------------------------ os presentes
    def acao_salvar_presentes(self, request):
        cfg = ConfigRecompensasJogos.objects.select_for_update().filter(pk=1).first() or ConfigRecompensasJogos(pk=1)
        cfg.presentes_ligados = request.POST.get("presentes_ligados") in ("1", "on", "true")

        minutos, pontos = [], []
        for i in range(1, LINHAS_DE_MARCO + 1):
            m = (request.POST.get(f"marco_{i}") or "").strip()
            p = (request.POST.get(f"pontos_{i}") or "").strip()
            if not m and not p:
                continue
            m = _inteiro(request, f"marco_{i}", f"os minutos do {i}º presente", 1, 24 * 60)
            p = _inteiro(request, f"pontos_{i}", f"os pontos do {i}º presente", 0, 5000)
            if minutos and m <= minutos[-1]:
                raise ErroDeFormulario(
                    f"O {i}º presente precisa vir depois do anterior ({minutos[-1]} min): "
                    "os marcos vão crescendo (ex.: 30, 120, 240).",
                    campo=f"marco_{i}", titulo="Confira os marcos",
                )
            minutos.append(m)
            pontos.append(p)
        if cfg.presentes_ligados and not minutos:
            raise ErroDeFormulario("Informe pelo menos um marco (minutos e pontos) ou desligue os presentes.",
                                   campo="marco_1", titulo="Confira os marcos")
        cfg.presentes_marcos = ",".join(map(str, minutos))
        cfg.presentes_pontos = ",".join(map(str, pontos))
        cfg.presentes_por_dia = _inteiro(request, "presentes_por_dia", "o limite de presentes por dia", 0, LINHAS_DE_MARCO)

        numero = _inteiro(request, "presente_cupom_numero", "o presente que dá cupom", 0, LINHAS_DE_MARCO, padrao=0)
        recompensa = None
        if numero:
            ident = (request.POST.get("presente_recompensa") or "").strip()
            recompensa = RecompensaCupom.objects.filter(pk=ident, ativo=True).first() if ident.isdigit() else None
            if recompensa is None:
                raise ErroDeFormulario("Escolha qual cupom da loja de pontos vai no presente (ou “Nenhum”).",
                                       campo="presente_recompensa", titulo="Falta o cupom")
            if numero > len(minutos):
                raise ErroDeFormulario(f"Não há o {numero}º presente: cadastre o marco dele ou escolha outro.",
                                       campo="presente_cupom_numero", titulo="Confira o cupom")
        cfg.presente_cupom_numero = numero
        cfg.presente_recompensa = recompensa
        cfg.atualizado_por = request.user
        cfg.save()
        return self.sucesso(request, "Presentes salvos. Valem a partir do próximo pulso de quem está jogando.")
