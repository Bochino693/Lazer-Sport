"""ANÚNCIOS COM RECOMPENSA NA ÁREA DE JOGOS (LEIA-ME-V10, seção 153.2).

O PEDIDO. "Na área de jogos devemos pôr anúncios para o usuário assistir e
nós ganharmos dinheiro." Funciona JÁ com vídeos de parceiros que a equipe
cadastra no painel; o Google (Ad Placement API) entra quando a conta for
aprovada, só ligando a configuração (seção 153.3).

A REGRA.
  * A pessoa ESCOLHE assistir ("Assistir e ganhar N pontos"): nada
    interrompe o jogo sem ela pedir.
  * Só ganha quem está logado e assiste ATÉ O FIM. Quem não entrou assiste
    e é convidado a entrar ou criar conta para guardar os pontos.
  * Limite de anúncios com pontos por dia e intervalo mínimo entre eles
    (configuráveis).

O FIM É CONFERIDO NO SERVIDOR. Começar (`comecar`) cria uma EXIBIÇÃO com um
token aleatório e a hora; terminar (`terminar`) só paga se já passou o tempo
mínimo do vídeo desde o começo, e marca a exibição como concluída -- o mesmo
token não vale de novo, e chamar a URL de terminar sem esperar não dá nada.
O pagamento trava a carteira da conta (`select_for_update`): dois términos
ao mesmo tempo não passam do limite do dia.

OS NÚMEROS (o que se mostra a quem anuncia) saem das exibições: quantas
começaram, quantas foram até o fim, cliques e pontos, por dia e por anúncio.
"""

from __future__ import annotations

import datetime as dt
import logging
import secrets

from django.core.cache import cache
from django.db import transaction
from django.db.models import Count, Max, Q, Sum
from django.utils import timezone

from . import recompensas_jogos as regras

log = logging.getLogger(__name__)

#: Uma exibição vale para terminar até tanto depois do mínimo (depois, expirou).
VALIDADE_DO_TOKEN = 30 * 60
#: Visitante sem conta: no máximo tantas exibições por sessão e dia (conta de robô não infla os números).
VISITANTE_POR_DIA = 20
CHAVE_NO_AR = "ls:anuncios-jogos-no-ar"


class ErroAnuncio(Exception):
    """Falha prevista: vira recado para a pessoa. `motivo` é a chave que a página entende."""

    def __init__(self, texto, motivo="erro", **extras):
        super().__init__(texto)
        self.motivo = motivo
        self.extras = extras


# ------------------------------------------------------------------ os vídeos no ar

def videos_no_ar(dia=None):
    from .models import VideoAnuncioJogos

    dia = dia or timezone.localdate()
    candidatos = VideoAnuncioJogos.objects.filter(ativo=True).filter(
        Q(inicio__isnull=True) | Q(inicio__lte=dia), Q(fim__isnull=True) | Q(fim__gte=dia),
    ).order_by("ordem", "-id")
    return [v for v in candidatos if v.endereco]


def ha_video_no_ar() -> bool:
    """Se há vídeo de parceiro no ar hoje (no cache por 1 min; salvar um vídeo limpa)."""
    from .models import VideoAnuncioJogos
    from .objetos_3d import tabela_pronta

    guardado = cache.get(CHAVE_NO_AR)
    if guardado is not None:
        return guardado
    try:
        tem = tabela_pronta(VideoAnuncioJogos) and bool(videos_no_ar())
    except Exception:  # noqa: BLE001 -- banco fora do ar: sem anúncio agora
        log.warning("Anúncios dos jogos: não deu para ver os vídeos no ar")
        return False
    cache.set(CHAVE_NO_AR, tem, 60)
    return tem


def esquecer_no_ar():
    cache.delete(CHAVE_NO_AR)


# ------------------------------------------------------------------ o limite da conta

def inicio_do_dia(agora=None):
    agora = agora or timezone.now()
    return timezone.make_aware(dt.datetime.combine(timezone.localdate(agora), dt.time.min))


def situacao(usuario, cfg=None, agora=None) -> dict:
    """Quantos anúncios com pontos a conta ainda pode ver hoje e quando pode o próximo (uma consulta)."""
    from .models import ExibicaoAnuncioJogos

    cfg = cfg or regras.config()
    agora = agora or timezone.now()
    base = {"pontos": cfg.pontos_por_anuncio, "limite": cfg.anuncios_por_dia, "intervalo": cfg.intervalo_anuncios}
    if not getattr(usuario, "is_authenticated", False):
        return {**base, "pode_ganhar": False, "motivo": "entrar", "restantes": cfg.anuncios_por_dia, "faltam": 0}
    feitos = ExibicaoAnuncioJogos.objects.filter(
        usuario=usuario, pontos__gt=0, concluida__gte=inicio_do_dia(agora),
    ).aggregate(n=Count("id"), ultimo=Max("concluida"))
    restantes = max(0, cfg.anuncios_por_dia - (feitos["n"] or 0))
    faltam = 0
    if feitos["ultimo"]:
        faltam = max(0, int(cfg.intervalo_anuncios * 60 - (agora - feitos["ultimo"]).total_seconds()))
    motivo = ""
    if not cfg.anuncios_ligados:
        motivo = "desligado"
    elif restantes <= 0:
        motivo = "limite"
    elif faltam > 0:
        motivo = "intervalo"
    return {**base, "pode_ganhar": not motivo, "motivo": motivo, "restantes": restantes, "faltam": faltam}


def texto_do_motivo(sit) -> str:
    if sit["motivo"] == "limite":
        return f"Você já assistiu os {sit['limite']} anúncios com pontos de hoje. Amanhã tem mais!"
    if sit["motivo"] == "intervalo":
        minutos = max(1, (sit["faltam"] + 59) // 60)
        return f"O próximo anúncio com pontos libera em {minutos} min. Bom jogo até lá!"
    if sit["motivo"] == "desligado":
        return "Os anúncios com pontos estão desligados agora."
    return ""


# ------------------------------------------------------------------ começar e terminar

def _visitante(request) -> str:
    from .jogadas import _visitante as numero_da_sessao

    return numero_da_sessao(request)


def comecar(request, fonte="video", agora=None) -> dict:
    """Cria a exibição (o token) e diz o que mostrar. Levanta ErroAnuncio quando não dá."""
    from .models import ExibicaoAnuncioJogos

    cfg = regras.config()
    agora = agora or timezone.now()
    if not cfg.anuncios_ligados:
        raise ErroAnuncio("Os anúncios estão desligados agora.", "desligado")
    usuario = request.user if request.user.is_authenticated else None
    sit = situacao(usuario or request.user, cfg, agora)
    if usuario and not sit["pode_ganhar"]:
        raise ErroAnuncio(texto_do_motivo(sit), sit["motivo"], situacao=sit)
    if usuario is None:
        chave = "jogos_anuncios_visitante"
        conta = request.session.get(chave) or {}
        hoje = timezone.localdate(agora).isoformat()
        vistos = conta.get("n", 0) if conta.get("dia") == hoje else 0
        if vistos >= VISITANTE_POR_DIA:
            raise ErroAnuncio("Por hoje chega de anúncios. Entre na sua conta para ganhar pontos com eles!", "limite")
        request.session[chave] = {"dia": hoje, "n": vistos + 1}

    video = None
    if fonte == ExibicaoAnuncioJogos.GOOGLE:
        if not regras.google_ativo(cfg):
            raise ErroAnuncio("Sem anúncio agora.", "sem_anuncio")
        minimo = regras.GOOGLE_MINIMO
    else:
        fonte = ExibicaoAnuncioJogos.VIDEO
        lista = videos_no_ar(timezone.localdate(agora))
        if not lista:
            raise ErroAnuncio("Sem anúncio agora. Volte daqui a pouco!", "sem_anuncio")
        # um depois do outro, na ordem do painel (a vez é de cada sessão): rodízio, não sorteio
        vez = int(request.session.get("jogos_anuncio_vez") or 0)
        video = lista[vez % len(lista)]
        request.session["jogos_anuncio_vez"] = (vez + 1) % 10_000
        minimo = max(1, int(video.duracao_minima or 1))

    exibicao = ExibicaoAnuncioJogos.objects.create(
        token=secrets.token_urlsafe(32),
        usuario=usuario,
        visitante="" if usuario else _visitante(request),
        video=video,
        fonte=fonte,
        inicio=agora,
        minimo=minimo,
    )
    dados = {
        "token": exibicao.token,
        "fonte": fonte,
        "minimo": minimo,
        "pontos": cfg.pontos_por_anuncio,
        "pode_ganhar": bool(usuario),
        "restantes": sit["restantes"],
    }
    if video is not None:
        from django.urls import reverse

        dados["video"] = {
            "url": video.endereco,
            "titulo": video.titulo,
            "parceiro": video.parceiro,
            "botao": video.botao or "Conhecer",
            "clique": reverse("jogos_anuncio_clique", args=[exibicao.token]) if video.link else "",
        }
    return dados


def terminar(request, token, agora=None) -> dict:
    """Confere o tempo no servidor, marca a exibição como vista e paga (uma vez só)."""
    from . import pontos as servico_pontos
    from .models import CarteiraPontos, ExibicaoAnuncioJogos, PontoGanho

    cfg = regras.config()
    agora = agora or timezone.now()
    token = str(token or "")[:64]
    if not token:
        raise ErroAnuncio("Anúncio não encontrado.", "token")
    with transaction.atomic():
        exibicao = ExibicaoAnuncioJogos.objects.select_for_update().filter(token=token).first()
        usuario = request.user if request.user.is_authenticated else None
        if exibicao is None:
            raise ErroAnuncio("Anúncio não encontrado.", "token")
        dono = exibicao.usuario_id == usuario.pk if usuario else (
            exibicao.usuario_id is None and exibicao.visitante == _visitante(request))
        if not dono:
            raise ErroAnuncio("Anúncio não encontrado.", "token")
        if exibicao.concluida is not None:
            raise ErroAnuncio("Este anúncio já foi contado.", "repetido")
        passou = (agora - exibicao.inicio).total_seconds()
        if passou < exibicao.minimo:
            raise ErroAnuncio("Assista até o fim para ganhar os pontos.", "cedo", faltam=int(exibicao.minimo - passou + 1))
        if passou > exibicao.minimo + VALIDADE_DO_TOKEN:
            raise ErroAnuncio("Este anúncio expirou. Comece outro.", "expirou")
        exibicao.concluida = agora
        resposta = {"pontos": 0, "pode_ganhar": bool(usuario)}
        if usuario is not None:
            # a carteira travada: dois términos juntos não passam do limite do dia
            CarteiraPontos.objects.get_or_create(usuario=usuario)
            CarteiraPontos.objects.select_for_update().filter(usuario=usuario).first()
            sit = situacao(usuario, cfg, agora)
            if sit["pode_ganhar"] and cfg.pontos_por_anuncio > 0:
                exibicao.pontos = cfg.pontos_por_anuncio
                PontoGanho.objects.create(
                    usuario=usuario,
                    origem=PontoGanho.Origem.ANUNCIO,
                    chave=f"anuncio:{exibicao.pk}",
                    pontos=exibicao.pontos,
                    descricao="Anúncio assistido",
                )
                resposta["pontos"] = exibicao.pontos
            else:
                resposta["motivo"] = texto_do_motivo(sit)
        exibicao.save(update_fields=["concluida", "pontos"])
        if usuario is not None:
            resposta["saldo"] = servico_pontos._recalcular_carteira(usuario).saldo if resposta["pontos"] else (
                CarteiraPontos.objects.filter(usuario=usuario).values_list("saldo", flat=True).first() or 0)
            resposta["situacao"] = situacao(usuario, cfg, agora)
    return resposta


def clicou(token) -> str:
    """Conta o clique (uma vez por exibição) e devolve para onde ir ('' se não há)."""
    from .models import ExibicaoAnuncioJogos

    exibicao = ExibicaoAnuncioJogos.objects.select_related("video").filter(token=str(token)[:64]).first()
    if exibicao is None or exibicao.video is None or not exibicao.video.link:
        return ""
    if not exibicao.clicou:
        ExibicaoAnuncioJogos.objects.filter(pk=exibicao.pk).update(clicou=True)
    return exibicao.video.link


# ------------------------------------------------------------------ os números do painel

def numeros(dias: int = 14, hoje=None) -> dict:
    """Exibições, vistas até o fim, cliques e pontos: por dia e por anúncio (duas consultas)."""
    from django.db.models.functions import TruncDate

    from .models import ExibicaoAnuncioJogos

    fim = hoje or timezone.localdate()
    inicio = fim - dt.timedelta(days=dias - 1)
    desde = timezone.make_aware(dt.datetime.combine(inicio, dt.time.min))
    base = ExibicaoAnuncioJogos.objects.filter(inicio__gte=desde)
    contas = dict(
        exibicoes=Count("id"),
        vistas=Count("id", filter=Q(concluida__isnull=False)),
        cliques=Count("id", filter=Q(clicou=True)),
        pontos=Sum("pontos"),
    )
    por_dia = {
        linha["dia"]: linha
        for linha in base.annotate(dia=TruncDate("inicio", tzinfo=timezone.get_current_timezone()))
        .values("dia").annotate(**contas)
    }
    linhas = []
    for i in range(dias):
        d = fim - dt.timedelta(days=i)
        achado = por_dia.get(d) or {}
        linhas.append({"dia": d, **{k: achado.get(k) or 0 for k in contas}})
    por_anuncio = []
    for linha in base.values("fonte", "video_id", "video__titulo", "video__parceiro").annotate(**contas).order_by("-exibicoes"):
        exib = linha["exibicoes"] or 0
        por_anuncio.append({
            "titulo": linha["video__titulo"] or ("Google" if linha["fonte"] == "google" else "(vídeo removido)"),
            "parceiro": linha["video__parceiro"] or ("Anúncios do Google" if linha["fonte"] == "google" else ""),
            "fonte": linha["fonte"],
            "exibicoes": exib,
            "vistas": linha["vistas"] or 0,
            "cliques": linha["cliques"] or 0,
            "pontos": linha["pontos"] or 0,
            "taxa": round(100 * (linha["vistas"] or 0) / exib) if exib else 0,
        })
    totais = {k: sum(l[k] for l in linhas) for k in contas}
    totais["taxa"] = round(100 * totais["vistas"] / totais["exibicoes"]) if totais["exibicoes"] else 0
    return {"dias": linhas, "por_anuncio": por_anuncio, **totais}
