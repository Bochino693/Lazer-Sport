"""OS PONTOS NO SITE (LEIA-ME-V10, seção 160).

Duas coisas:

* O SALDO À PARTE: GET /conta/pontos/saldo/ devolve só o saldo de quem está
  logado, sem cache (no-store, private). O número NUNCA vai no HTML: várias
  páginas saem inteiras do cache (a da loja, a do produto, o portal) e o
  saldo é de cada pessoa -- se fosse no HTML, poderia passar de uma pessoa
  para outra. O selo do topo (ls-pontos.js) pede o número depois de a
  página abrir. Uma consulta (a carteira), além da sessão e da conta.

* A PÁGINA "MEUS PONTOS" (/conta/pontos/): o saldo, o próximo presente pelo
  tempo de jogo, a loja de pontos (as recompensas que existem; o resgate é
  SÓ no aplicativo, regra do dono -- `RecompensaCupom.exibir_na_vitrine_site`),
  os cupons já trocados e o extrato. Antes, o extrato só existia pela API do
  aplicativo. Particular: sai com "private, no-store".
"""

from __future__ import annotations

from collections import OrderedDict

from django.http import JsonResponse
from django.shortcuts import render
from django.urls import reverse
from django.utils import timezone

from . import pontos as servico_pontos
from .models import CarteiraPontos, PontoGanho, RecompensaCupom

#: O ícone e a cor de cada linha do extrato (os ícones do site, icones.txt; os pontos usam o nosso).
VISUAL_DA_ORIGEM = {
    PontoGanho.Origem.PRESENTE_JOGO: ("presente", "bau"),  # o ícone do baú da casa (partials/icone_bau.html)
    PontoGanho.Origem.ANUNCIO: ("anuncio", "fa-play"),
    PontoGanho.Origem.CURTIDA: ("curtida", "fa-heart"),
    PontoGanho.Origem.META_DESEJO: ("meta", "fa-star"),
    PontoGanho.Origem.META_CURTIDA: ("meta", "fa-trophy"),
    PontoGanho.Origem.RESGATE: ("resgate", "fa-ticket"),
    PontoGanho.Origem.AJUSTE: ("ajuste", "fa-pen"),
    PontoGanho.Origem.FICHA: ("ficha", "pontos"),
    PontoGanho.Origem.FICHA_DEVOLVIDA: ("ficha", "fa-rotate-right"),
}


def _sem_cache(resposta):
    resposta["Cache-Control"] = "private, no-store, max-age=0"
    resposta["Vary"] = "Cookie"
    return resposta


def saldo_json(request):
    """O saldo de quem está logado, sem cache. Sem conta: {"logado": false}."""
    if not request.user.is_authenticated:
        return _sem_cache(JsonResponse({"logado": False}))
    from . import fichas

    fichas.devolver_se_preciso(request.user)  # a ficha sem pulso volta sozinha (seção 161); sem compra recente, nem vai ao banco
    saldo = CarteiraPontos.objects.filter(usuario=request.user).values_list("saldo", flat=True).first()
    return _sem_cache(JsonResponse({"logado": True, "saldo": int(saldo or 0), "url": reverse("meus_pontos")}))


def _dia_rotulo(dia, hoje):
    if dia == hoje:
        return "Hoje"
    if (hoje - dia).days == 1:
        return "Ontem"
    return dia.strftime("%d/%m/%Y")


def extrato_por_dia(linhas, hoje=None):
    """As linhas do extrato agrupadas por dia (do mais novo ao mais velho), com o visual de cada uma."""
    hoje = hoje or timezone.localdate()
    dias = OrderedDict()
    for linha in linhas:
        quando = timezone.localtime(linha.criacao)
        tipo, icone = VISUAL_DA_ORIGEM.get(linha.origem, ("ajuste", "fa-pen"))
        dias.setdefault(quando.date(), []).append({
            "descricao": linha.descricao or linha.get_origem_display(),
            "origem": linha.get_origem_display(),
            "tipo": tipo,
            "icone": icone,
            "pontos": linha.pontos,
            "hora": quando.strftime("%H:%M"),
        })
    return [{"dia": d, "rotulo": _dia_rotulo(d, hoje), "linhas": itens} for d, itens in dias.items()]


def duracao(minutos) -> str:
    minutos = max(0, int(minutos))
    if minutos < 60:
        return f"{minutos} min"
    h, m = divmod(minutos, 60)
    return f"{h} h" + (f" {m} min" if m else "")


def resumo_dos_presentes(sit, marcos) -> dict | None:
    """Os marcos do dia (aberto, pronto, próximo, depois), o texto do próximo e o anel (0-100)."""
    if not marcos:
        return None
    sit = sit or {"segundos": 0, "abertos": 0, "pronto": None, "proximo": None}
    segundos, abertos = sit.get("segundos", 0), sit.get("abertos", 0)
    lista = []
    for i, (minutos, pontos) in enumerate(marcos, start=1):
        if i <= abertos:
            estado = "aberto"
        elif segundos >= minutos * 60:
            estado = "pronto"
        elif not any(m["estado"] == "proximo" for m in lista):
            estado = "proximo"
        else:
            estado = "depois"
        lista.append({"numero": i, "minutos": minutos, "rotulo": duracao(minutos), "pontos": pontos, "estado": estado})
    percentual, texto = 100, ""
    if sit.get("pronto"):
        texto = "Seu presente está pronto: abra na área de jogos."
    elif sit.get("proximo"):
        alvo = sit["proximo"]["minutos"] * 60
        antes = marcos[sit["proximo"]["numero"] - 2][0] * 60 if sit["proximo"]["numero"] > 1 else 0
        percentual = int(max(0, min(100, (segundos - antes) * 100 / max(1, alvo - antes))))
        texto = f"Próximo presente em {duracao(-(-sit['proximo']['faltam'] // 60))} de jogo"
    else:
        texto = "Presentes de hoje completos: volta amanhã."
    return {
        "marcos": lista, "abertos": min(abertos, len(marcos)), "total": len(marcos), "percentual": percentual,
        "texto": texto, "jogado": duracao(segundos // 60),
    }


def meus_pontos(request):
    """A página "Meus pontos": com conta, o saldo e tudo o mais; sem conta, como ganhar e o convite."""
    from . import recompensas_jogos as regras

    logado = request.user.is_authenticated
    recompensas = list(
        RecompensaCupom.objects.filter(ativo=True, exibir_na_vitrine_site=True).order_by("ordem", "custo_pontos")[:6]
    )
    contexto = {
        "logado": logado,
        "recompensas": recompensas,
        "volta": request.get_full_path(),
        "pontos_por_curtida": servico_pontos.PONTOS_POR_CURTIDA,
    }
    cfg = regras.config()
    contexto["marcos"] = regras.marcos(cfg) if cfg.presentes_ligados else []
    contexto["pontos_por_anuncio"] = cfg.pontos_por_anuncio if cfg.anuncios_ligados else 0
    contexto["anuncios_por_dia"] = cfg.anuncios_por_dia if cfg.anuncios_ligados else 0
    contexto["presentes"] = resumo_dos_presentes(None, contexto["marcos"])
    if logado:
        from . import fichas

        fichas.devolver_se_preciso(request.user)
        carteira = CarteiraPontos.objects.filter(usuario=request.user).first()
        saldo = carteira.saldo if carteira else 0
        linhas = list(PontoGanho.objects.filter(usuario=request.user).order_by("-criacao", "-id")[:60])
        cupons = list(servico_pontos.meus_cupons(request.user)[:6])
        agora = timezone.now()
        contexto.update({
            "saldo": saldo,
            "total_ganho": carteira.total_ganho if carteira else 0,
            "extrato": extrato_por_dia(linhas),
            "tem_extrato": bool(linhas),
            "cupons": [{"r": c, "valido": c.expira_em > agora and c.cupom.ativo and (c.cupom.quantidade_uso is None or c.cupom.quantidade_uso > 0)} for c in cupons],
        })
        contexto["presentes"] = resumo_dos_presentes(regras.situacao_de(request.user) if contexto["marcos"] else None, contexto["marcos"])
        for r in recompensas:
            r.faltam = max(0, r.custo_pontos - saldo)
            r.percentual = 100 if not r.custo_pontos else min(100, int(saldo * 100 / r.custo_pontos))
    resposta = render(request, "meus_pontos.html", contexto)
    return _sem_cache(resposta)
