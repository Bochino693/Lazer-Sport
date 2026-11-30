"""AS FICHAS DOS JOGOS: jogos que só começam com pontos (LEIA-ME-V10, seção 161).

O pedido do dono: "vamos ter jogos que somente com pontos pode iniciar, cada
um com uma quantidade para jogar, como uma ficha... assim ciclando os pontos."

* O PREÇO: `FichaJogo` (por slug: vale para os jogos da casa e para os
  cadastrados). 0 = grátis (o padrão). Minutos por ficha: 15 (padrão).
* A COMPRA (`comprar`): numa transação, com a CARTEIRA TRAVADA
  (`select_for_update`). O saldo nunca fica negativo; duas abas pedindo
  juntas não pagam duas vezes (a segunda encontra o passe já valendo e o
  recebe de volta, sem cobrança). Para pôr mais uma ficha com o passe ainda
  valendo, é preciso pedir (`mais=True`) e só nos últimos 2 minutos.
* O PASSE CONTA TEMPO DE JOGO, NÃO RELÓGIO. Escolha: o tempo da ficha anda
  com o mesmo pulso dos presentes (seção 153.1) -- só com a página DO JOGO à
  vista e a pessoa mexendo. Aba escondida, celular bloqueado, pausa para o
  lanche: a ficha não gasta. Pelo relógio, uma criança que deixa a aba de
  lado perderia a ficha sem jogar. O relógio de parede só dá o teto
  (`fim_relogio`: 4 vezes os minutos, no mínimo 2 h), para um passe não
  ficar guardado para sempre.
* A DEVOLUÇÃO AUTOMÁTICA: comprou e nenhum pulso chegou nos primeiros 2
  minutos (o jogo não abriu, a internet caiu, fechou a aba), os pontos voltam
  sozinhos -- no próximo contato da conta com o site (o selo do saldo, o
  pulso, a página "Meus pontos", outra compra) ou pelo comando
  `devolver_fichas` (para o agendador). Extrato: "Ficha devolvida: <jogo>".
* OS ARQUIVOS: o jogo web (HTML5, APK web) só abre com a chave assinada que
  carrega o passe; o emulador só entrega a lista de arquivos com o passe da
  conta; o recorde dos jogos da casa só vale com o passe. Ver o LEIA-ME.

Pontos não viram dinheiro e não há sorte em nada disto: o preço é fixo.
"""

from __future__ import annotations

import datetime as dt
import secrets

from django.core.cache import cache
from django.db import transaction
from django.utils import timezone

CACHE_CONFIG = "ls:fichas:config"
#: Sem nenhum pulso nos primeiros N segundos, os pontos voltam.
DEVOLVER_SEM_PULSO = 120
#: O aviso "usar outra ficha?" e a janela para pôr mais uma.
AVISO_FIM = 120
MINUTOS_PADRAO = 15


class ErroFicha(Exception):
    def __init__(self, texto, codigo="erro", **extra):
        super().__init__(texto)
        self.texto = texto
        self.codigo = codigo
        self.extra = extra


# ------------------------------------------------------------------ o preço de cada jogo

def config() -> dict:
    """{slug: (custo, minutos)} só dos jogos que custam; mora no cache (5 min, limpo ao salvar)."""
    dados = cache.get(CACHE_CONFIG)
    if dados is None:
        from .models import FichaJogo

        dados = {f.slug: (f.custo, f.minutos or MINUTOS_PADRAO) for f in FichaJogo.objects.filter(custo__gt=0)}
        cache.set(CACHE_CONFIG, dados, 300)
    return dados


def da(slug) -> tuple[int, int] | None:
    return config().get(slug) if slug else None


def limpar_config():
    cache.delete(CACHE_CONFIG)
    try:
        from .home_cache import invalidate_public_catalog_caches

        invalidate_public_catalog_caches()  # o selo da ficha nas capas do portal
    except Exception:  # noqa: BLE001 -- o cache se renova sozinho em minutos
        pass


def nome_do_jogo(slug) -> str:
    from . import arena
    from .models import JogoCadastrado

    if slug in arena.JOGOS_POR_SLUG:
        return arena.JOGOS_POR_SLUG[slug]["titulo"]
    return JogoCadastrado.objects.filter(slug=slug).values_list("nome", flat=True).first() or slug


def todos_os_jogos() -> list[dict]:
    """Os jogos do portal (os da casa e os cadastrados ativos), para o painel."""
    from . import arena
    from .models import JogoCadastrado

    lista = [{"slug": j["slug"], "nome": j["titulo"], "tipo": "Da casa"} for j in arena.JOGOS]
    for j in JogoCadastrado.objects.filter(ativo=True).order_by("ordem", "nome").only("slug", "nome", "web_versao", "apk", "sistema"):
        tipo = "HTML5" if j.web_versao else ("Console" if j.sistema else "Cadastrado")
        lista.append({"slug": j.slug, "nome": j.nome, "tipo": tipo})
    return lista


# ------------------------------------------------------------------ o passe

def _chave_passe(token):
    return f"ls:passe:{token}"


def _chave_ativo(usuario_id, slug):
    return f"ls:passe-ativo:{usuario_id}:{slug}"


def _chave_pendente(usuario_id):
    return f"ls:ficha-pendente:{usuario_id}"


def _guardar_no_cache(passe):
    fim = passe.fim_relogio.timestamp()
    tempo = max(60, int(fim - timezone.now().timestamp()))
    cache.set(_chave_passe(passe.token), (passe.usuario_id, passe.slug, fim), tempo)
    cache.set(_chave_ativo(passe.usuario_id, passe.slug), passe.token, tempo)


def _tirar_do_cache(passe):
    cache.delete(_chave_passe(passe.token))
    cache.delete(_chave_ativo(passe.usuario_id, passe.slug))


def restante(passe) -> int:
    return max(0, passe.segundos_limite - passe.segundos)


def situacao_do_passe(passe) -> dict | None:
    if passe is None:
        return None
    return {
        "slug": passe.slug,
        "estado": passe.estado,
        "restante": restante(passe),
        "limite": passe.segundos_limite,
        "jogados": passe.segundos,
        "aviso": AVISO_FIM,
        "pulsou": passe.primeiro_pulso_em is not None,
    }


def _vencido(passe, agora) -> bool:
    return passe.estado == passe.Estado.ATIVO and (restante(passe) <= 0 or agora >= passe.fim_relogio)


def passe_ativo(usuario, slug, agora=None, travar=False):
    """O passe valendo da conta neste jogo (ou None). Fecha o que venceu."""
    from .models import PasseFicha

    if not getattr(usuario, "is_authenticated", False):
        return None
    agora = agora or timezone.now()
    consulta = PasseFicha.objects.filter(usuario=usuario, slug=slug, estado=PasseFicha.Estado.ATIVO).order_by("-comprado_em")
    if travar:
        consulta = consulta.select_for_update()
    passe = consulta.first()
    if passe is not None and _vencido(passe, agora):
        passe.estado = PasseFicha.Estado.ACABOU
        passe.save(update_fields=["estado"])
        _tirar_do_cache(passe)
        return None
    return passe


def token_vale(slug, token) -> bool:
    """Para os arquivos do jogo: o passe deste token vale para este jogo? (cache primeiro)."""
    from .models import PasseFicha

    if not token:
        return False
    guardado = cache.get(_chave_passe(token))
    if guardado is not None:
        return guardado[1] == slug and guardado[2] > timezone.now().timestamp()
    passe = PasseFicha.objects.filter(token=token, slug=slug, estado=PasseFicha.Estado.ATIVO).first()
    if passe is None or _vencido(passe, timezone.now()):
        return False
    _guardar_no_cache(passe)
    return True


def conta_tem_passe(usuario, slug) -> bool:
    """Para o emulador e o recorde: a conta tem um passe valendo neste jogo? (cache primeiro)."""
    if not getattr(usuario, "is_authenticated", False):
        return False
    token = cache.get(_chave_ativo(usuario.pk, slug))
    if token and token_vale(slug, token):
        return True
    passe = passe_ativo(usuario, slug)
    if passe is None:
        return False
    _guardar_no_cache(passe)
    return True


# ------------------------------------------------------------------ comprar

def comprar(usuario, slug, mais=False, agora=None) -> dict:
    """Usa uma ficha: tira os pontos (carteira travada) e devolve o passe. Idempotente entre abas."""
    from . import pontos as servico_pontos
    from .models import CarteiraPontos, PasseFicha, PontoGanho

    if not getattr(usuario, "is_authenticated", False):
        raise ErroFicha("Entre na sua conta para usar fichas.", "entrar")
    preco = da(slug)
    if not preco:
        raise ErroFicha("Este jogo é grátis.", "gratis")
    custo, minutos = preco
    agora = agora or timezone.now()
    nome = nome_do_jogo(slug)
    devolver_pendentes(usuario, agora)
    with transaction.atomic():
        CarteiraPontos.objects.get_or_create(usuario=usuario)
        carteira = CarteiraPontos.objects.select_for_update().get(usuario=usuario)
        passe = passe_ativo(usuario, slug, agora, travar=True)
        if passe is None and mais:
            # "usar outra ficha" logo depois de acabar: o mesmo passe volta a valer (o jogo aberto continua,
            # o endereço dos arquivos não muda) -- só se acabou há pouco e o teto do relógio não passou
            recente = (PasseFicha.objects.select_for_update()
                       .filter(usuario=usuario, slug=slug, estado=PasseFicha.Estado.ACABOU, fim_relogio__gt=agora,
                               ultimo_pulso_em__gte=agora - dt.timedelta(minutes=15))
                       .order_by("-comprado_em").first())
            if recente is not None:
                recente.estado = PasseFicha.Estado.ATIVO
                passe = recente
        if passe is not None and not mais:
            # a outra aba já pagou: o mesmo passe, sem cobrar de novo
            return {"passe": passe, "saldo": carteira.saldo, "cobrou": False, "nome": nome}
        if passe is not None and restante(passe) > AVISO_FIM:
            raise ErroFicha("A sua ficha ainda está valendo.", "valendo")
        if carteira.saldo < custo:
            faltam = custo - carteira.saldo
            raise ErroFicha(f"Faltam {faltam} ponto{'s' if faltam != 1 else ''} para jogar.", "saldo",
                            faltam=faltam, saldo=carteira.saldo, custo=custo)
        if passe is None:
            passe = PasseFicha.objects.create(
                usuario=usuario, slug=slug, nome=nome[:120], token=secrets.token_urlsafe(24), custo=custo,
                segundos_limite=minutos * 60, comprado_em=agora,
                fim_relogio=agora + dt.timedelta(minutes=max(120, minutos * 4)),
            )
            chave = f"ficha:{passe.pk}"
        else:
            passe.compras += 1
            passe.custo += custo
            passe.segundos_limite += minutos * 60
            passe.fim_relogio = max(passe.fim_relogio, agora + dt.timedelta(minutes=max(120, minutos * 4)))
            passe.save(update_fields=["compras", "custo", "segundos_limite", "fim_relogio", "estado"])
            chave = f"ficha:{passe.pk}:{passe.compras}"
        PontoGanho.objects.create(usuario=usuario, origem=PontoGanho.Origem.FICHA, chave=chave, pontos=-custo,
                                  descricao=f"Ficha: {nome}"[:140])
        carteira = servico_pontos._recalcular_carteira(usuario)
    _guardar_no_cache(passe)
    cache.set(_chave_pendente(usuario.pk), 1, DEVOLVER_SEM_PULSO + 3600)
    return {"passe": passe, "saldo": carteira.saldo, "cobrou": True, "nome": nome}


# ------------------------------------------------------------------ o pulso e a devolução

def devolver_pendentes(usuario, agora=None) -> int:
    """Devolve as fichas sem nenhum pulso nos primeiros 2 minutos. Devolve quantas."""
    from . import pontos as servico_pontos
    from .models import PasseFicha, PontoGanho

    agora = agora or timezone.now()
    limite = agora - dt.timedelta(seconds=DEVOLVER_SEM_PULSO)
    devolvidas = 0
    with transaction.atomic():
        for passe in PasseFicha.objects.select_for_update().filter(
            usuario=usuario, estado=PasseFicha.Estado.ATIVO, primeiro_pulso_em__isnull=True, comprado_em__lt=limite,
        ):
            passe.estado = PasseFicha.Estado.DEVOLVIDO
            passe.save(update_fields=["estado"])
            PontoGanho.objects.get_or_create(
                usuario=usuario, origem=PontoGanho.Origem.FICHA_DEVOLVIDA, chave=f"ficha-devolvida:{passe.pk}",
                defaults={"pontos": passe.custo, "descricao": f"Ficha devolvida: {passe.nome or passe.slug}"[:140]},
            )
            _tirar_do_cache(passe)
            devolvidas += 1
        if devolvidas:
            servico_pontos._recalcular_carteira(usuario)
    return devolvidas


def devolver_se_preciso(usuario) -> int:
    """O atalho barato (sem banco) para quem não comprou ficha nos últimos minutos."""
    if not getattr(usuario, "is_authenticated", False) or not cache.get(_chave_pendente(usuario.pk)):
        return 0
    from .models import PasseFicha

    if not PasseFicha.objects.filter(usuario=usuario, estado=PasseFicha.Estado.ATIVO, primeiro_pulso_em__isnull=True).exists():
        cache.delete(_chave_pendente(usuario.pk))
        return 0
    return devolver_pendentes(usuario)


def creditar(usuario, slug, credito, agora=None) -> dict | None:
    """O pulso da página do jogo: soma o tempo de jogo ao passe (o mesmo crédito dos presentes)."""
    from .models import PasseFicha

    if not slug or not da(slug):
        return None
    agora = agora or timezone.now()
    devolver_pendentes(usuario, agora)
    with transaction.atomic():
        passe = passe_ativo(usuario, slug, agora, travar=True)
        if passe is None:
            return None
        desde_a_compra = max(0, int((agora - passe.comprado_em).total_seconds()))
        passe.segundos = min(passe.segundos_limite, passe.segundos + min(int(credito), desde_a_compra))
        if passe.primeiro_pulso_em is None:
            passe.primeiro_pulso_em = agora
        passe.ultimo_pulso_em = agora
        campos = ["segundos", "primeiro_pulso_em", "ultimo_pulso_em"]
        if restante(passe) <= 0:
            passe.estado = PasseFicha.Estado.ACABOU
            campos.append("estado")
        passe.save(update_fields=campos)
    if passe.estado != PasseFicha.Estado.ATIVO:
        _tirar_do_cache(passe)
    return situacao_do_passe(passe)


# ------------------------------------------------------------------ os números do painel

def numeros(dias: int = 14) -> dict:
    """Fichas usadas, devolvidas e pontos movimentados por jogo (últimos `dias`), numa consulta."""
    from django.db.models import Count, Q, Sum

    from .models import PasseFicha

    desde = timezone.now() - dt.timedelta(days=dias)
    linhas = (
        PasseFicha.objects.filter(comprado_em__gte=desde).values("slug")
        .annotate(
            fichas=Sum("compras"),
            devolvidas=Count("id", filter=Q(estado=PasseFicha.Estado.DEVOLVIDO)),
            pontos=Sum("custo", filter=~Q(estado=PasseFicha.Estado.DEVOLVIDO)),
            jogados=Sum("segundos"),
        )
    )
    return {l["slug"]: {**l, "pontos": l["pontos"] or 0, "minutos": (l["jogados"] or 0) // 60} for l in linhas}
