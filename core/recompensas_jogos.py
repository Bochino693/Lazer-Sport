"""PRESENTES PELO TEMPO DE JOGO (LEIA-ME-V10, seção 153).

O PEDIDO. "A cada 30 min na área de jogo, abre um presente, depois de 2h e
assim sucessivamente, 3 por dia; apresente a pontuação agora, se houver, bem
enquadrado e certinho."

A REGRA. Conforme o tempo de jogo do DIA (somado em toda a área de jogos: o
portal, a página de cada jogo), a conta ganha presentes: o 1º aos 30 min, o
2º às 2 h, o 3º às 4 h -- os marcos, os pontos de cada um e o limite por dia
ficam na configuração (o painel da Gestão). O presente SEMPRE dá o prêmio do
marco: pontos fixos ou, se a Gestão quiser, um cupom da loja de pontos num
dos presentes. Não há sorteio nem chance (prêmio ao acaso é "vale-brinde",
que no Brasil pede autorização -- Lei 5.768/71).

O TEMPO É CONTADO NO SERVIDOR. A página manda um pulso a cada INTERVALO
segundos, só com a aba à vista e a pessoa mexendo (recompensas-jogos.js). O
servidor não confia no que a página diz: cada pulso soma o tempo REAL desde o
pulso anterior DESTA conta, com teto (TETO_POR_PULSO). Assim

  * mandar pulsos em rajada não acelera nada (soma o relógio, não o pulso);
  * duas abas não contam em dobro (o "desde o anterior" é da conta);
  * aba escondida ou parada para de pulsar, e o pulso que volta depois de um
    intervalo maior que JANELA não soma nada.

UMA VEZ POR MARCO. Abrir trava a linha do dia (`select_for_update`) e grava o
presente com chave única (conta, dia, número) e a linha do extrato com chave
única (conta, origem, "presente:<dia>:<n>"): dois toques ou duas abas não
abrem o mesmo presente duas vezes.

SÓ COM CONTA. Quem não entrou vê o presente chegar (contado no aparelho) e é
convidado a entrar ou criar conta -- sem conta, não ganha.
"""

from __future__ import annotations

import datetime as dt
import logging
import re

from django.core.cache import cache
from django.db import DatabaseError, IntegrityError, transaction
from django.utils import timezone

log = logging.getLogger(__name__)

#: De quanto em quanto tempo a página pulsa (a resposta diz; o JavaScript segue).
INTERVALO = 60
#: O máximo que um pulso soma (o intervalo, mais folga para a rede).
TETO_POR_PULSO = 75
#: Pulso que chega mais de tanto depois do anterior não soma: a aba esteve
#: escondida, parada ou fechada nesse meio-tempo.
JANELA = 100
#: Pulsos mais próximos que isto, da mesma conta, nem vão ao banco.
PULSO_MINIMO = 20

#: O código de editor do AdSense: "ca-pub-" e 16 dígitos.
FORMATO_CLIENTE = re.compile(r"^ca-pub-\d{16}$")

CHAVE_CONFIG = "ls:config-recompensas-jogos"
CONFIG_SEGUNDOS = 300
#: No máximo tantos marcos na configuração.
MARCOS_MAXIMO = 6
#: O anúncio do Google: o mínimo de segundos entre começar e o "visto" (seção 153.3). O Google
#: não tem confirmação servidor a servidor para anúncios de jogos na web: o "visto" é o
#: `adViewed` da página; este mínimo só impede chamar a URL de terminar na hora.
GOOGLE_MINIMO = 5
#: O script oficial do AdSense (Ad Placement API); o código de editor vai em ?client=.
GOOGLE_SCRIPT = "https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js"
#: A linha do ads.txt do Google (o "f08c47fec0942fa0" é o identificador fixo do Google).
ADS_TXT = "google.com, {pub}, DIRECT, f08c47fec0942fa0\n"


class ErroPresente(Exception):
    """Falha prevista ao abrir: vira recado para a pessoa."""


# ------------------------------------------------------------------ configuração

def config():
    """A configuração (do cache; a linha nasce com os padrões se ainda não existe)."""
    from .models import ConfigRecompensasJogos
    from .objetos_3d import tabela_pronta

    guardada = cache.get(CHAVE_CONFIG)
    if guardada is not None:
        return guardada
    if not tabela_pronta(ConfigRecompensasJogos):
        return ConfigRecompensasJogos(pk=1)
    try:
        linha = ConfigRecompensasJogos.objects.select_related("presente_recompensa").filter(pk=1).first()
        if linha is None:
            linha = ConfigRecompensasJogos(pk=1)
            linha.save()
    except DatabaseError:
        log.warning("Recompensas dos jogos: não deu para ler a configuração")
        return ConfigRecompensasJogos(pk=1)
    cache.set(CHAVE_CONFIG, linha, CONFIG_SEGUNDOS)
    return linha


def google_ativo(cfg=None) -> bool:
    """O Google só entra ligado E com um código de editor no formato certo (seção 153.3)."""
    cfg = cfg or config()
    cliente = getattr(cfg, "google_cliente", "") or ""
    return bool(getattr(cfg, "google_ligado", False) and FORMATO_CLIENTE.match(cliente))


def linha_ads_txt(cfg=None) -> str:
    """A linha do /ads.txt do Google ("" sem código de editor válido). A mesma do endereço e do painel."""
    cfg = cfg or config()
    cliente = getattr(cfg, "google_cliente", "") or ""
    return ADS_TXT.format(pub=cliente[3:]) if FORMATO_CLIENTE.match(cliente) else ""


def google_na_pagina(cfg=None) -> bool:
    """O script do Google entra na página da área de jogos: ligado e com algo para fazer lá."""
    cfg = cfg or config()
    return google_ativo(cfg) and bool(getattr(cfg, "google_automaticos", False) or cfg.anuncios_ligados)


def ler_numeros(texto: str) -> list[int]:
    """'30, 120,240' -> [30, 120, 240] (ignora o que não é número)."""
    numeros = []
    for parte in (texto or "").replace(";", ",").split(","):
        parte = parte.strip()
        if parte.isdigit():
            numeros.append(int(parte))
    return numeros


def marcos(cfg=None) -> list[tuple[int, int]]:
    """[(minutos, pontos), ...] dos presentes do dia, em ordem e no limite por dia."""
    cfg = cfg or config()
    minutos = ler_numeros(cfg.presentes_marcos)
    pontos = ler_numeros(cfg.presentes_pontos)
    lista = []
    anterior = 0
    for i, m in enumerate(minutos[:MARCOS_MAXIMO]):
        if m <= anterior:
            continue  # marcos sempre crescendo (o painel já recusa; aqui é o cinto)
        anterior = m
        lista.append((m, pontos[i] if i < len(pontos) else (pontos[-1] if pontos else 0)))
    return lista[: max(0, int(cfg.presentes_por_dia or 0))]


# ------------------------------------------------------------------ a situação do dia

def situacao(linha, cfg=None) -> dict:
    """O que a página precisa: tempo do dia, presente pronto e o próximo marco."""
    cfg = cfg or config()
    lista = marcos(cfg) if cfg.presentes_ligados else []
    segundos = linha.segundos if linha else 0
    abertos = linha.presentes if linha else 0
    pronto = proximo = None
    if abertos < len(lista):
        minutos, pontos = lista[abertos]
        info = {"numero": abertos + 1, "minutos": minutos, "pontos": pontos, "cupom": _tem_cupom(cfg, abertos + 1)}
        if segundos >= minutos * 60:
            pronto = info
        else:
            proximo = {**info, "faltam": minutos * 60 - segundos}
    return {
        "ligado": bool(cfg.presentes_ligados and lista),
        "segundos": segundos,
        "abertos": abertos,
        "total": len(lista),
        "pronto": pronto,
        "proximo": proximo,
        "marcos": [m for m, _ in lista],
    }


def _tem_cupom(cfg, numero) -> bool:
    return bool(cfg.presente_cupom_numero and cfg.presente_cupom_numero == numero and cfg.presente_recompensa_id)


def hoje() -> dt.date:
    return timezone.localdate()


# ------------------------------------------------------------------ o pulso

def pode_pulsar(usuario) -> bool:
    """Pulso em cima de pulso (menos de PULSO_MINIMO s) nem vai ao banco."""
    return cache.add(f"ls:pulso-jogo:{usuario.pk}", 1, PULSO_MINIMO)


def pulsar(usuario, agora=None) -> dict:
    """Soma o tempo desde o último pulso da conta (com teto) e devolve a situação."""
    from .models import TempoDeJogoDia

    agora = agora or timezone.now()
    dia = timezone.localdate(agora)
    with transaction.atomic():
        linha, _ = TempoDeJogoDia.objects.select_for_update().get_or_create(usuario=usuario, dia=dia)
        credito = 0
        if linha.ultimo_pulso is not None:
            passou = (agora - linha.ultimo_pulso).total_seconds()
            if 0 < passou <= JANELA:
                credito = int(min(passou, TETO_POR_PULSO))
        linha.segundos = min(linha.segundos + credito, 24 * 3600)
        linha.ultimo_pulso = agora
        linha.pulsos += 1
        linha.save(update_fields=["segundos", "ultimo_pulso", "pulsos"])
    # o crédito deste pulso também anda a ficha do jogo aberto (core/fichas.py, seção 161)
    return {**situacao(linha), "credito": credito}


def situacao_de(usuario) -> dict:
    from .models import TempoDeJogoDia

    return situacao(TempoDeJogoDia.objects.filter(usuario=usuario, dia=hoje()).first())


# ------------------------------------------------------------------ abrir o presente

def abrir(usuario, agora=None) -> dict:
    """Abre o próximo presente pronto. Devolve o prêmio, o saldo e a situação nova."""
    from . import pontos as servico_pontos
    from .models import PontoGanho, PresenteTempoJogo, RecompensaCupom, TempoDeJogoDia

    if not getattr(usuario, "is_authenticated", False):
        raise ErroPresente("Entre na sua conta para abrir o presente e guardar o prêmio.")
    cfg = config()
    if not cfg.presentes_ligados:
        raise ErroPresente("Os presentes estão desligados agora.")
    lista = marcos(cfg)
    agora = agora or timezone.now()
    dia = timezone.localdate(agora)
    try:
        with transaction.atomic():
            linha = TempoDeJogoDia.objects.select_for_update().filter(usuario=usuario, dia=dia).first()
            abertos = linha.presentes if linha else 0
            if abertos >= len(lista):
                raise ErroPresente("Você já abriu todos os presentes de hoje. Amanhã tem mais!")
            minutos, pontos = lista[abertos]
            if linha is None or linha.segundos < minutos * 60:
                faltam = max(1, (minutos * 60 - (linha.segundos if linha else 0) + 59) // 60)
                raise ErroPresente(f"Ainda não: faltam {faltam} min de jogo para este presente.")
            numero = abertos + 1

            premio = {"tipo": "pontos", "pontos": pontos}
            resgate = None
            if _tem_cupom(cfg, numero):
                perfil = getattr(usuario, "perfil", None)
                recompensa = RecompensaCupom.objects.select_for_update().filter(pk=cfg.presente_recompensa_id).first()
                if perfil is not None and recompensa is not None and recompensa.disponivel:
                    resgate = servico_pontos.emitir_cupom(usuario, perfil, recompensa, 0)
                    premio = {
                        "tipo": "cupom",
                        "pontos": 0,
                        "cupom": resgate.cupom.codigo,
                        "desconto": f"{recompensa.desconto_percentual:.0f}%",
                        "nome": recompensa.nome,
                        "validade": timezone.localtime(resgate.expira_em).strftime("%d/%m/%Y"),
                    }
                # sem perfil, sem estoque ou desativada: o presente dá os pontos dele

            PresenteTempoJogo.objects.create(
                usuario=usuario, dia=dia, numero=numero, marco_minutos=minutos,
                pontos=premio["pontos"], resgate=resgate, aberto_em=agora,
            )
            PontoGanho.objects.create(
                usuario=usuario,
                origem=PontoGanho.Origem.PRESENTE_JOGO,
                chave=f"presente:{dia.isoformat()}:{numero}",
                pontos=premio["pontos"],
                descricao=(
                    "Presente do tempo de jogo" if premio["tipo"] == "pontos"
                    else f"Presente do tempo de jogo: cupom {premio['desconto']} ({premio['cupom']})"
                )[:140],
            )
            linha.presentes = numero
            linha.save(update_fields=["presentes"])
            carteira = servico_pontos._recalcular_carteira(usuario)
    except IntegrityError:
        # o mesmo presente aberto agora há pouco, por outra aba
        raise ErroPresente("Este presente já foi aberto.")
    return {"premio": premio, "numero": numero, "saldo": carteira.saldo, "situacao": situacao(linha, cfg)}


# ------------------------------------------------------------------ os números do painel

def numeros_dos_presentes(dias: int = 14, hoje_=None) -> dict:
    """Presentes abertos e pontos dados, por dia (os últimos `dias`), numa consulta."""
    from django.db.models import Count, Sum

    from .models import PresenteTempoJogo

    fim = hoje_ or hoje()
    inicio = fim - dt.timedelta(days=dias - 1)
    por_dia = {
        linha["dia"]: linha
        for linha in PresenteTempoJogo.objects.filter(dia__gte=inicio, dia__lte=fim)
        .values("dia").annotate(abertos=Count("id"), pontos=Sum("pontos"), cupons=Count("resgate"))
    }
    linhas = []
    for i in range(dias):
        d = fim - dt.timedelta(days=i)
        achado = por_dia.get(d) or {}
        linhas.append({
            "dia": d,
            "abertos": achado.get("abertos") or 0,
            "pontos": achado.get("pontos") or 0,
            "cupons": achado.get("cupons") or 0,
        })
    return {
        "dias": linhas,
        "abertos": sum(l["abertos"] for l in linhas),
        "pontos": sum(l["pontos"] for l in linhas),
        "cupons": sum(l["cupons"] for l in linhas),
    }
