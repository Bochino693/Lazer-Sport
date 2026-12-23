"""O que cada tela de gestão mede, e de onde vem cada número (core/analises.py).

Só o que o banco tem de verdade. Onde o sistema não guarda data (evento e
projeto não têm "criado em"), a tela mede o que está ligado a eles -- os
brinquedos do evento, as montagens 3D do projeto -- e diz isso no aviso.

PERMISSÃO. Cada tipo pede as MESMAS funções da tela em que aparece
(sistema_interno/urls.py): quem não abre a tela de cupons também não lê os
números dos cupons pelo endereço JSON.
"""

from __future__ import annotations

from dataclasses import dataclass, field
from typing import Callable

from django.db.models import CharField, Count, F, Q, Sum, Value
from django.db.models.functions import Cast, Concat

from .analises import DINHEIRO, Fonte, Metrica, dinheiro_da_linha

#: O pedido que já é venda: pago e daí em diante (cancelado e aguardando ficam de fora).
PEDIDO_PAGO = ("pago", "em_preparacao", "saiu_entrega", "finalizado")


@dataclass
class Tipo:
    codigo: str
    rotulo: str
    singular: str
    funcoes: tuple
    metricas: list
    fontes: Callable
    modelo: object
    principal: str
    nomes: Callable | None = None
    somente_super: bool = False
    avisos: list = field(default_factory=list)
    tem_objeto: bool = True
    #: o título do ranking ao lado do gráfico
    ranking_titulo: str = "Quem mais rendeu"

    @property
    def tom(self):
        return TOM_DO_ASSUNTO.get(self.codigo, "magenta")


#: A COR DE CADA ASSUNTO (LEIA-ME-V10, seção 196). É a da área dele, a mesma no
#: cartão, no topo, nos gráficos e na ficha: dinheiro é laranja, fábrica é azul,
#: catálogo é magenta e pessoas é violeta. Os nomes são os de analises.TONS.
TOM_DO_ASSUNTO = {
    **dict.fromkeys(("venda", "cliente", "pedido"), "acento"),
    **dict.fromkeys(("producao", "estoque", "servico", "manutencao"), "info"),
    **dict.fromkeys(("brinquedo", "peca", "combo", "promocao", "cupom", "evento", "projeto"), "magenta"),
    **dict.fromkeys(("usuario", "jogo"), "violet"),
}


def _funcoes():
    from sistema_interno.permissoes import CRIACAO, FINANCEIRO, GESTAO, VENDAS

    return CRIACAO, FINANCEIRO, GESTAO, VENDAS


# ----------------------------------------------------------------------
# métricas reaproveitadas
# ----------------------------------------------------------------------

AVISO_REGISTRO = (
    "Visitas e idas ao carrinho passaram a ser registradas por hora com esta "
    "tela; antes disso o site só guardava o total de cliques de cada produto."
)

VISITAS = Metrica("visitas", "Visitas", "bi-eye", ajuda="Aberturas da página no site.")
CARRINHO = Metrica("carrinho", "No carrinho", "bi-cart-plus", ajuda="Unidades postas no carrinho (site e aplicativo).")
CURTIDAS = Metrica("curtidas", "Curtidas", "bi-heart", ajuda="Curtidas no site e no aplicativo.")
DESEJOS = Metrica("desejos", "Lista de desejos", "bi-bookmark-heart", ajuda="Entradas na lista de desejos.")
ORCAMENTOS = Metrica("orcamentos", "Em orçamentos", "bi-file-earmark-text", ajuda="Propostas criadas com o item (versões substituídas não contam).")
APROVADOS = Metrica("aprovados", "Aprovados", "bi-check2-circle", ajuda="Propostas com o item aprovadas pelo cliente (pela data da resposta).")
VALOR_APROVADO = Metrica("valor_aprovado", "Valor aprovado", "bi-cash-coin", "dinheiro", ajuda="Soma das linhas do item nas propostas aprovadas.")
PEDIDOS = Metrica("pedidos", "Pedidos", "bi-bag-check", ajuda="Pedidos pagos da loja com o item.")
RECEITA = Metrica("receita", "Receita", "bi-currency-dollar", "dinheiro", ajuda="Soma das linhas do item nos pedidos pagos.")


def _interacoes(alvo, objeto_ids=None):
    from .models import InteracaoPorHora

    consulta = InteracaoPorHora.objects.filter(alvo=alvo, evento__in=("visita", "carrinho"))
    if objeto_ids is not None:
        consulta = consulta.filter(objeto_id__in=objeto_ids)
    return Fonte(
        "interacoes", consulta, "hora", {"v": Sum("quantidade")},
        {("visita", "v"): "visitas", ("carrinho", "v"): "carrinho"},
        separar_por="evento", campo_objeto="objeto_id",
        registro=(alvo, ("visita", "carrinho")),
    )


def _favoritos(campo, objeto_ids=None):
    from .models import Favorito

    consulta = Favorito.objects.filter(**{f"{campo}__isnull": False})
    if objeto_ids is not None:
        consulta = consulta.filter(**{f"{campo}__in": objeto_ids})
    return Fonte(
        "favoritos", consulta, "criacao", {"v": Count("id")},
        {("curtida", "v"): "curtidas", ("desejo", "v"): "desejos"},
        separar_por="tipo", campo_objeto=f"{campo}_id",
    )


def _orcamentos_do_item(campo, objeto_ids=None):
    from sistema_interno.models import ItemOrcamento, Orcamento

    base = ItemOrcamento.objects.filter(**{f"{campo}__isnull": False})
    if objeto_ids is not None:
        base = base.filter(**{f"{campo}_id__in": objeto_ids})
    criados = base.exclude(orcamento__status=Orcamento.Status.SUBSTITUIDO)
    aprovados = base.filter(orcamento__status=Orcamento.Status.APROVADO)
    return [
        Fonte(
            "orcamentos", criados, "orcamento__criacao",
            {"n": Count("orcamento_id", distinct=True)}, {(None, "n"): "orcamentos"},
            campo_objeto=f"{campo}_id",
        ),
        Fonte(
            "aprovados", aprovados, "orcamento__respondido_em",
            {"n": Count("orcamento_id", distinct=True), "valor": dinheiro_da_linha()},
            {(None, "n"): "aprovados", (None, "valor"): "valor_aprovado"},
            campo_objeto=f"{campo}_id",
        ),
    ]


def _pedidos_do_item(tipo_item, objeto_ids=None):
    from .models import ItemPedido

    consulta = ItemPedido.objects.filter(tipo_item=tipo_item, pedido__status__in=PEDIDO_PAGO)
    if objeto_ids is not None:
        consulta = consulta.filter(object_id__in=objeto_ids)
    return Fonte(
        "pedidos", consulta, "pedido__criacao",
        {"n": Count("pedido_id", distinct=True), "valor": Sum("subtotal")},
        {(None, "n"): "pedidos", (None, "valor"): "receita"},
        campo_objeto="object_id",
    )


def _ids(objeto_id):
    return None if objeto_id is None else [objeto_id]


def _nomes(modelo, campo, foto=None):
    """id -> o nome; com `foto` (o tipo, em core/analises_fotos.py), {"nome", "foto"} na mesma consulta."""
    def nomes(ids):
        consulta = modelo.objects.filter(pk__in=[i for i in ids if isinstance(i, int)])
        if foto is None:
            return dict(consulta.values_list("pk", campo))
        from .analises_fotos import endereco, expressao

        linhas = consulta.annotate(_foto=expressao(foto)).values_list("pk", campo, "_foto")
        return {pk: {"nome": nome, "foto": endereco(foto, arquivo)} for pk, nome, arquivo in linhas}
    return nomes


# ----------------------------------------------------------------------
# brinquedo, peça, combo, promoção
# ----------------------------------------------------------------------

def _fontes_brinquedo(objeto_id):
    ids = _ids(objeto_id)
    return [
        _interacoes("brinquedo", ids),
        _favoritos("brinquedo", ids),
        *_orcamentos_do_item("brinquedo", ids),
        _pedidos_do_item("brinquedo", ids),
    ]


def _fontes_peca(objeto_id):
    ids = _ids(objeto_id)
    return [
        _interacoes("peca", ids),
        _favoritos("peca", ids),
        *_orcamentos_do_item("peca", ids),
        _pedidos_do_item("pecas", ids),
    ]


def _fontes_combo(objeto_id):
    ids = _ids(objeto_id)
    return [_interacoes("combo", ids), _pedidos_do_item("combo", ids)]


def _fontes_promocao(objeto_id):
    ids = _ids(objeto_id)
    return [_interacoes("promocao", ids), _pedidos_do_item("promocao", ids)]


# ----------------------------------------------------------------------
# cupom
# ----------------------------------------------------------------------

USOS = Metrica("usos", "Usos", "bi-ticket-perforated", ajuda="Pedidos pagos que usaram o cupom.")
DESCONTO = Metrica(
    "desconto", "Desconto concedido", "bi-percent", "dinheiro", subir_e_bom=None,
    ajuda="Quanto os pedidos pagos deixaram de cobrar pelo cupom.",
)
RECEITA_CUPOM = Metrica("receita", "Receita com cupom", "bi-currency-dollar", "dinheiro", ajuda="Total dos pedidos pagos com o cupom.")
RESGATES = Metrica("resgates", "Resgates por pontos", "bi-stars", ajuda="Cupons trocados por pontos na loja do aplicativo.", so_geral=True)


def _fontes_cupom(objeto_id):
    from .models import Cupom, Pedido, ResgateCupom

    pedidos = Pedido.objects.filter(status__in=PEDIDO_PAGO).exclude(cupom_codigo__isnull=True).exclude(cupom_codigo="")
    if objeto_id is not None:
        codigo = Cupom.objects.filter(pk=objeto_id).values_list("codigo", flat=True).first()
        pedidos = pedidos.filter(cupom_codigo__iexact=codigo) if codigo else pedidos.none()
    fontes = [
        Fonte(
            "pedidos_com_cupom", pedidos, "criacao",
            {"n": Count("id"), "desconto": Sum("valor_desconto"), "valor": Sum("total_final")},
            {(None, "n"): "usos", (None, "desconto"): "desconto", (None, "valor"): "receita"},
            campo_objeto="cupom_codigo",
        ),
    ]
    if objeto_id is None:
        fontes.append(Fonte("resgates", ResgateCupom.objects.all(), "criacao", {"n": Count("id")}, {(None, "n"): "resgates"}))
    return fontes


def _nomes_cupom(codigos):
    from .models import Cupom

    textos = [c for c in codigos if isinstance(c, str)]
    achados = {}
    for pk, codigo in Cupom.objects.filter(codigo__in=textos).values_list("pk", "codigo"):
        achados.setdefault(codigo, pk)
    return {codigo: {"id": achados.get(codigo), "nome": codigo} for codigo in textos}


# ----------------------------------------------------------------------
# evento: o que os brinquedos do evento fizeram
# ----------------------------------------------------------------------

def _brinquedos_de_eventos():
    from .models import Eventos

    mapa = {}
    for evento_id, brinquedo_id in Eventos.brinquedos.through.objects.values_list("eventos_id", "brinquedos_id"):
        mapa.setdefault(brinquedo_id, []).append(evento_id)
    return mapa


def _fontes_evento(objeto_id):
    from .models import Eventos

    if objeto_id is not None:
        ids = list(Eventos.brinquedos.through.objects.filter(eventos_id=objeto_id).values_list("brinquedos_id", flat=True))
        agrupar = None
    else:
        mapa = _brinquedos_de_eventos()
        ids = list(mapa)
        agrupar = lambda brinquedo_id: mapa.get(brinquedo_id, [])  # noqa: E731
    fontes = [_interacoes("brinquedo", ids), _favoritos("brinquedo", ids), _pedidos_do_item("brinquedo", ids)]
    for fonte in fontes:
        fonte.agrupar_ranking = agrupar
    return fontes


# ----------------------------------------------------------------------
# projeto
# ----------------------------------------------------------------------

ESPACOS = Metrica("espacos", "Espaços projetados", "bi-badge-3d", ajuda="Projetos novos em Montar espaço kids 3D.", so_geral=True)
ESPACOS_APROVADOS = Metrica("espacos_aprovados", "Espaços aprovados", "bi-patch-check", ajuda="Projetos aprovados pela primeira vez (a revisão R01).", so_geral=True)
PEDIDOS_3D = Metrica("pedidos_3d", "Pedidos 3D do site (antigos)", "bi-box-seam", ajuda="Espaços que o cliente montava no site; a área saiu do ar em dezembro de 2026.", so_geral=True)
FECHADOS_3D = Metrica("fechados_3d", "Pedidos 3D fechados", "bi-patch-check", ajuda="Pedidos 3D do site marcados como fechados (pela data do pedido).", so_geral=True)
NOVOS_PROJETOS = Metrica("novos_projetos", "Projetos cadastrados", "bi-folder-plus", ajuda="Brinquedos projetados cadastrados no painel.", so_geral=True)
MONTAGENS = Metrica("montagens", "Montagens 3D", "bi-boxes", ajuda="Montagens feitas no laboratório 3D para o projeto.")


def _fontes_projeto(objeto_id):
    from .models import BrinquedosProjeto, MontagemTresD, PedidoProjeto3D, Projetos

    montagens = MontagemTresD.objects.filter(projeto__isnull=False)
    if objeto_id is not None:
        projetado = Projetos.objects.filter(pk=objeto_id).values_list("brinquedo_projetado_id", flat=True).first()
        montagens = montagens.filter(projeto_id=projetado or 0)
        return [Fonte("montagens", montagens, "criacao", {"n": Count("id")}, {(None, "n"): "montagens"})]
    from sistema_interno.models import ProjetoArquiteto, RevisaoProjeto

    mapa = dict(Projetos.objects.exclude(brinquedo_projetado__isnull=True).values_list("brinquedo_projetado_id", "pk"))
    return [
        Fonte("espacos", ProjetoArquiteto.objects.all(), "criacao", {"n": Count("id")}, {(None, "n"): "espacos"}),
        Fonte("espacos_aprovados", RevisaoProjeto.objects.filter(numero=1), "criacao", {"n": Count("id")}, {(None, "n"): "espacos_aprovados"}),
        Fonte(
            "pedidos_3d", PedidoProjeto3D.objects.all(), "criacao",
            {"n": Count("id"), "fechados": Count("id", filter=Q(status="fechado"))},
            {(None, "n"): "pedidos_3d", (None, "fechados"): "fechados_3d"},
        ),
        Fonte("novos_projetos", BrinquedosProjeto.objects.all(), "criacao", {"n": Count("id")}, {(None, "n"): "novos_projetos"}),
        Fonte(
            "montagens", montagens, "criacao", {"n": Count("id")}, {(None, "n"): "montagens"},
            campo_objeto="projeto_id",
            agrupar_ranking=lambda projetado: [mapa[projetado]] if projetado in mapa else [],
        ),
    ]


# ----------------------------------------------------------------------
# cliente (carteira do painel)
# ----------------------------------------------------------------------

NOVOS_CLIENTES = Metrica("novos", "Clientes novos", "bi-person-plus", ajuda="Cadastros novos na carteira.", so_geral=True)
PROPOSTAS = Metrica("orcamentos", "Orçamentos", "bi-file-earmark-text", ajuda="Propostas criadas (versões substituídas não contam).")
PROPOSTAS_APROVADAS = Metrica("aprovados", "Aprovados", "bi-check2-circle", ajuda="Propostas aprovadas (pela data da resposta).")
VALOR_PROPOSTAS = Metrica("valor_aprovado", "Valor aprovado", "bi-cash-coin", "dinheiro", ajuda="Total das propostas aprovadas: o valor fechado ou itens + frete − desconto.")
RECUSADOS = Metrica("recusados", "Recusados", "bi-x-circle", subir_e_bom=False, ajuda="Propostas recusadas (pela data da resposta).")


def _fontes_cliente(objeto_id):
    from sistema_interno.models import Cliente, ItemOrcamento, Orcamento

    orcamentos = Orcamento.objects.all()
    itens = ItemOrcamento.objects.all()
    if objeto_id is not None:
        orcamentos = orcamentos.filter(cliente_id=objeto_id)
        itens = itens.filter(orcamento__cliente_id=objeto_id)
    aprovado = Orcamento.Status.APROVADO
    respondidos = orcamentos.filter(status__in=(aprovado, Orcamento.Status.RECUSADO))
    fontes = [
        Fonte(
            "propostas", orcamentos.exclude(status=Orcamento.Status.SUBSTITUIDO), "criacao",
            {"n": Count("id")}, {(None, "n"): "orcamentos"}, campo_objeto="cliente_id",
        ),
        # O total da proposta é o valor fechado, quando existe; senão, itens + frete − desconto.
        # São três fontes somadas, para tudo continuar agrupado no banco.
        Fonte(
            "respostas", respondidos, "respondido_em",
            {
                "aprovados": Count("id", filter=Q(status=aprovado)),
                "recusados": Count("id", filter=Q(status=Orcamento.Status.RECUSADO)),
                "fechado": Sum("valor_final", filter=Q(status=aprovado, valor_final__isnull=False)),
                "ajuste": Sum(F("frete") - F("desconto"), output_field=DINHEIRO, filter=Q(status=aprovado, valor_final__isnull=True)),
            },
            {(None, "aprovados"): "aprovados", (None, "recusados"): "recusados", (None, "fechado"): "valor_aprovado", (None, "ajuste"): "valor_aprovado"},
            campo_objeto="cliente_id",
        ),
        Fonte(
            "itens_aprovados", itens.filter(orcamento__status=aprovado, orcamento__valor_final__isnull=True),
            "orcamento__respondido_em", {"valor": dinheiro_da_linha()}, {(None, "valor"): "valor_aprovado"},
            campo_objeto="orcamento__cliente_id",
        ),
    ]
    if objeto_id is None:
        fontes.append(Fonte("clientes", Cliente.objects.all(), "criacao", {"n": Count("id")}, {(None, "n"): "novos"}))
    return fontes


# ----------------------------------------------------------------------
# pedido (loja)
# ----------------------------------------------------------------------

PEDIDOS_CRIADOS = Metrica("criados", "Pedidos feitos", "bi-bag", ajuda="Todos os pedidos criados, pagos ou não.")
PEDIDOS_PAGOS = Metrica("pagos", "Pedidos pagos", "bi-bag-check", ajuda="Pagos e daí em diante (em preparação, entrega, finalizado).")
RECEITA_LOJA = Metrica("receita", "Receita", "bi-currency-dollar", "dinheiro", ajuda="Total final dos pedidos pagos (com frete).")
TICKET = Metrica("ticket", "Ticket médio", "bi-receipt", "dinheiro", ajuda="Receita ÷ pedidos pagos.", razao=("receita", "pagos"))
CANCELADOS = Metrica("cancelados", "Cancelados", "bi-x-octagon", subir_e_bom=False, ajuda="Pedidos cancelados ou com o Pix expirado.")
ITENS_VENDIDOS = Metrica("itens", "Itens vendidos", "bi-box2", ajuda="Unidades nos pedidos pagos.")


def _fontes_pedido(objeto_id):
    from .models import ItemPedido, Pedido

    pago = Q(status__in=PEDIDO_PAGO)
    return [
        Fonte(
            "pedidos", Pedido.objects.all(), "criacao",
            {
                "criados": Count("id"),
                "pagos": Count("id", filter=pago),
                "receita": Sum("total_final", filter=pago),
                "cancelados": Count("id", filter=Q(status="cancelado")),
            },
            {(None, "criados"): "criados", (None, "pagos"): "pagos", (None, "receita"): "receita", (None, "cancelados"): "cancelados"},
        ),
        Fonte(
            "itens", ItemPedido.objects.filter(pedido__status__in=PEDIDO_PAGO).exclude(object_id__isnull=True), "pedido__criacao",
            {"n": Sum("quantidade")}, {(None, "n"): "itens"},
            campo_objeto="item_chave",
            expressao_objeto=Concat("tipo_item", Value(":"), Cast("object_id", CharField())),
        ),
    ]


# ----------------------------------------------------------------------
# usuário (contas do site e do painel)
# ----------------------------------------------------------------------

CADASTROS = Metrica("cadastros", "Cadastros novos", "bi-person-plus", ajuda="Contas criadas no período (site, aplicativo, Google, Apple e painel).", so_geral=True)
ATIVOS = Metrica(
    "ativos", "Contas ativas", "bi-activity", so_geral=True,
    ajuda="Contas distintas que usaram o site, o aplicativo ou o painel.",
    ranking_unidade=("dia com acesso", "dias com acesso"),
)
PEDIDOS_CONTAS = Metrica("pedidos", "Pedidos pagos", "bi-bag-check", ajuda="Pedidos pagos feitos pelas contas.")
GASTO = Metrica("gasto", "Gasto na loja", "bi-currency-dollar", "dinheiro", ajuda="Total final dos pedidos pagos.")
FAVORITOS_CONTAS = Metrica("favoritos", "Curtidas e desejos", "bi-heart", ajuda="Curtidas e entradas na lista de desejos feitas com a conta logada.")
DIAS_DE_ACESSO = Metrica(
    "acessos", "Dias com acesso", "bi-calendar-check", so_objeto=True,
    ajuda="Dias em que a conta usou o site, o aplicativo ou o painel.",
    forma="colunas",
    titulos={"dia": "Em que dias apareceu", "semana": "Dias com acesso em cada semana", "mes": "Dias com acesso em cada mês"},
)
PONTOS = Metrica("pontos", "Pontos ganhos", "bi-stars", ajuda="Pontos do programa de fidelidade.", so_objeto=True)
JOGADAS_CONTAS = Metrica("jogadas", "Jogadas", "bi-controller", ajuda="Cada Jogar no portal de jogos feito com a conta logada.")


# ----------------------------------------------------------------------
# jogo (portal Lazer & Sport Games): cada Jogar com data, JogadaRegistrada
# ----------------------------------------------------------------------

JOGADAS = Metrica("jogadas", "Jogadas", "bi-controller", ajuda="Cada Jogar (a mesma pessoa no mesmo jogo em até 3 min conta uma vez).")
JOGADORES = Metrica("com_conta", "Pessoas com conta", "bi-person-check", ajuda="Contas distintas que jogaram no período.")
VISITANTES = Metrica("visitantes", "Visitantes", "bi-incognito", ajuda="Visitantes sem conta distintos (um número da sessão, que não diz quem é).")
JOGADAS_EQUIPE = Metrica("equipe", "Jogadas da equipe", "bi-shield-lock", subir_e_bom=None, ajuda="Jogadas de contas da equipe (staff), que também contam nas jogadas.")


def _fontes_jogo(objeto_id):
    from .models import JogadaRegistrada, JogoCadastrado

    base = JogadaRegistrada.objects.all()
    if objeto_id is not None:
        slug = JogoCadastrado.objects.filter(pk=objeto_id).values_list("slug", flat=True).first()
        base = base.filter(jogo=slug) if slug else base.none()
    return [
        Fonte(
            "jogadas", base, "quando",
            {"n": Count("id"), "equipe": Count("id", filter=Q(equipe=True))},
            {(None, "n"): "jogadas", (None, "equipe"): "equipe"},
            campo_objeto="jogo",
        ),
        Fonte(
            "com_conta", base.filter(usuario__isnull=False), "quando",
            {"n": Count("usuario", distinct=True)}, {(None, "n"): "com_conta"}, aditiva=False,
        ),
        Fonte(
            "visitantes", base.filter(usuario__isnull=True).exclude(visitante=""), "quando",
            {"n": Count("visitante", distinct=True)}, {(None, "n"): "visitantes"}, aditiva=False,
        ),
    ]


def _nomes_jogo(slugs):
    """slug -> nome e, para os cadastrados pelo painel, o id (a ficha abre deles)."""
    from django.templatetags.static import static

    from . import arena
    from .analises_fotos import LARGURA
    from .capas_geradas import pequena
    from .fotos import reduzir_imagem
    from .models import JogoCadastrado

    textos = [s for s in slugs if isinstance(s, str)]
    nomes = {
        j["slug"]: {"id": None, "nome": j["titulo"], "foto": static(j["capa"]) if j.get("capa") else None}
        for j in arena.JOGOS if j["slug"] in textos
    }
    # os campos de que a capa precisa (core.capas_geradas.dados_do_jogo), e só eles
    campos = ("slug", "nome", "categoria", "sistema", "cor", "licenca", "capa", "capa_gerada", "capa_semente")
    for jogo in JogoCadastrado.objects.filter(slug__in=textos).only(*campos):
        nomes[jogo.slug] = {"id": jogo.pk, "nome": jogo.nome, "foto": pequena(reduzir_imagem(jogo.capa_url, LARGURA), LARGURA) or None}
    return nomes


def _fontes_usuario(objeto_id):
    from django.contrib.auth.models import User

    from .models import AcessoDiario, Favorito, JogadaRegistrada, Pedido, PontoGanho

    pedidos = Pedido.objects.filter(status__in=PEDIDO_PAGO, cliente__user__isnull=False)
    favoritos = Favorito.objects.filter(usuario__isnull=False)
    if objeto_id is not None:
        return [
            Fonte(
                "pedidos", pedidos.filter(cliente__user_id=objeto_id), "criacao",
                {"n": Count("id"), "gasto": Sum("total_final")}, {(None, "n"): "pedidos", (None, "gasto"): "gasto"},
            ),
            Fonte("favoritos", favoritos.filter(usuario_id=objeto_id), "criacao", {"n": Count("id")}, {(None, "n"): "favoritos"}),
            # O acesso só guarda o DIA (com o primeiro e o último sinal): em
            # "Hoje" a ficha mostra o dia da conta -- entrou às 09:12, último
            # sinal às 11:40 -- no lugar de um gráfico por hora que não existe.
            Fonte(
                "acessos", AcessoDiario.objects.filter(usuario_id=objeto_id), "dia", {"n": Count("id")},
                {(None, "n"): "acessos"}, campo_e_data=True,
                pessoas=lambda jan: _pessoas_do_dia(jan, usuario_id=objeto_id),
            ),
            Fonte(
                "pontos", PontoGanho.objects.filter(usuario_id=objeto_id, pontos__gt=0), "criacao",
                {"n": Sum("pontos")}, {(None, "n"): "pontos"},
            ),
            Fonte("jogadas", JogadaRegistrada.objects.filter(usuario_id=objeto_id), "quando", {"n": Count("id")}, {(None, "n"): "jogadas"}),
        ]
    return [
        Fonte(
            "cadastros", User.objects.all(), "date_joined", {"n": Count("id")}, {(None, "n"): "cadastros"},
            lista=_cadastros_recentes,
        ),
        # A série conta PESSOAS distintas por dia; o ranking, os DIAS de cada
        # pessoa; e em "Hoje" (o acesso só guarda o dia) vão as pessoas do dia.
        Fonte(
            "ativos", AcessoDiario.objects.all(), "dia", {"n": Count("usuario", distinct=True)},
            {(None, "n"): "ativos"}, aditiva=False, campo_e_data=True,
            campo_objeto="usuario_id", agregados_ranking={"n": Count("id")}, pessoas=_pessoas_do_dia,
        ),
        Fonte(
            "pedidos", pedidos, "criacao", {"n": Count("id"), "gasto": Sum("total_final")},
            {(None, "n"): "pedidos", (None, "gasto"): "gasto"}, campo_objeto="cliente__user_id",
        ),
        Fonte("favoritos", favoritos, "criacao", {"n": Count("id")}, {(None, "n"): "favoritos"}, campo_objeto="usuario_id"),
        Fonte(
            "jogadas", JogadaRegistrada.objects.filter(usuario__isnull=False), "quando", {"n": Count("id")},
            {(None, "n"): "jogadas"}, campo_objeto="usuario_id",
        ),
    ]


#: Quantas pessoas a linha do tempo de "Hoje" traz (o total vai à parte).
PESSOAS_DO_DIA = 40
CADASTROS_RECENTES = 8


def _nomes_usuario(ids):
    """id -> nome, avatar e a última vez em que a conta foi vista (uma consulta)."""
    from django.contrib.auth.models import User

    from .presenca import cartao_da_conta, situacao_da_conta, tem_funcao_de_equipe

    validos = [i for i in ids if isinstance(i, int)]
    nomes = {}
    contas = User.objects.filter(pk__in=validos).select_related("perfil", "presenca").prefetch_related(
        "socialaccount_set"
    ).annotate(_tem_funcao=tem_funcao_de_equipe())
    for conta in contas:
        cartao = cartao_da_conta(conta)
        estado = situacao_da_conta(conta)
        nomes[conta.pk] = {
            "id": conta.pk,
            "nome": cartao["nome"],
            "avatar": {"iniciais": cartao["iniciais"], "cor": cartao["cor"], "foto": cartao["foto"]},
            "detalhe": estado["texto"],
            "online": estado["online"],
        }
    return nomes


def _pessoas_do_dia(jan, usuario_id=None):
    """Quem usou o site, o aplicativo ou o painel no dia da janela.

    Do último sinal para trás, com o primeiro e o último sinal de cada conta
    (em minutos desde a meia-noite, para a linha do tempo do painel). Com
    `usuario_id`, só o dia daquela conta (a aba Gráficos da ficha dela).
    """
    from django.utils import timezone

    from .models import AcessoDiario
    from .presenca import cartao_da_conta, papel_da_conta, tem_funcao_de_equipe

    def minutos(momento):
        local = timezone.localtime(momento)
        return local.hour * 60 + local.minute

    dia = timezone.localtime(jan.inicio).date()
    acessos = AcessoDiario.objects.filter(dia=dia)
    if usuario_id is not None:
        acessos = acessos.filter(usuario_id=usuario_id)
    linhas = list(
        acessos.select_related("usuario__perfil")
        .annotate(_tem_funcao=tem_funcao_de_equipe("usuario_id"))
        .order_by("-ultimo", "usuario_id")[:PESSOAS_DO_DIA]
    )
    itens = []
    for linha in linhas:
        cartao = cartao_da_conta(linha.usuario, papel_da_conta(linha.usuario, linha._tem_funcao))
        cartao.update({
            "de": f"{timezone.localtime(linha.primeiro):%H:%M}",
            "ate": f"{timezone.localtime(linha.ultimo):%H:%M}",
            "inicio": minutos(linha.primeiro),
            "fim": max(minutos(linha.primeiro), minutos(linha.ultimo)),
        })
        itens.append(cartao)
    total = len(itens) if len(itens) < PESSOAS_DO_DIA else acessos.count()
    return {"total": total, "itens": itens, "da_conta": usuario_id is not None}


def _cadastros_recentes(jan):
    """As contas criadas no período, da mais nova para trás (a lista ao lado do gráfico)."""
    from django.contrib.auth.models import User
    from django.utils import timezone

    from .presenca import cartao_da_conta, tem_funcao_de_equipe

    contas = (
        User.objects.filter(jan.filtro("date_joined", so_atual=True))
        .select_related("perfil")
        .prefetch_related("socialaccount_set")
        .annotate(_tem_funcao=tem_funcao_de_equipe())
        .order_by("-date_joined", "-pk")[:CADASTROS_RECENTES]
    )
    itens = []
    for conta in contas:
        cartao = cartao_da_conta(conta)
        itens.append({
            "id": conta.pk,
            "tipo": "usuario",
            "nome": cartao["nome"],
            "avatar": {"iniciais": cartao["iniciais"], "cor": cartao["cor"], "foto": cartao["foto"]},
            "detalhe": cartao["papel_rotulo"],
            "quando": f"{timezone.localtime(conta.date_joined):%d/%m, %H:%M}",
        })
    return {"titulo": "Cadastros mais recentes", "sub": "as contas criadas no período", "itens": itens}


def _nomes_item_pedido(chaves):
    """'tipo:id' -> o nome gravado no pedido (o produto pode ter mudado de nome) e a foto de hoje."""
    from .analises_fotos import fotos_de
    from .models import ItemPedido

    tipos_detalhe = {"brinquedo": "brinquedo", "combo": "combo", "promocao": "promocao", "pecas": "peca"}
    pares = []
    for chave in chaves:
        if isinstance(chave, str) and ":" in chave:
            tipo, _, pk = chave.partition(":")
            if pk.isdigit():
                pares.append((tipo, int(pk)))
    if not pares:
        return {}
    filtro = Q()
    for tipo, pk in pares:
        filtro |= Q(tipo_item=tipo, object_id=pk)
    nomes = {}
    for tipo, pk, nome in ItemPedido.objects.filter(filtro).order_by("-id").values_list("tipo_item", "object_id", "nome_item"):
        nomes.setdefault(f"{tipo}:{pk}", {"id": pk, "nome": nome, "tipo": tipos_detalhe.get(tipo)})
    fotos = fotos_de((item["tipo"], item["id"]) for item in nomes.values())
    for item in nomes.values():
        item["foto"] = fotos.get((item["tipo"], item["id"]))
    return nomes


# ----------------------------------------------------------------------
# o catálogo de tipos
# ----------------------------------------------------------------------

def _tipos():
    from django.contrib.auth.models import User

    from sistema_interno.models import Cliente

    from .models import Brinquedos, Combos, Cupom, Eventos, JogoCadastrado, PecasReposicao, Pedido, Projetos, Promocoes

    CRIACAO, FINANCEIRO, GESTAO, VENDAS = _funcoes()
    produto = [VISITAS, CARRINHO, CURTIDAS, DESEJOS, ORCAMENTOS, APROVADOS, VALOR_APROVADO, PEDIDOS, RECEITA]
    return {
        "brinquedo": Tipo(
            "brinquedo", "Brinquedos", "brinquedo", (CRIACAO,), produto, _fontes_brinquedo, Brinquedos,
            "visitas", _nomes(Brinquedos, "nome_brinquedo", "brinquedo"), avisos=[AVISO_REGISTRO],
        ),
        "peca": Tipo(
            "peca", "Peças de reposição", "peça", (CRIACAO,), produto, _fontes_peca, PecasReposicao,
            "visitas", _nomes(PecasReposicao, "nome", "peca"), avisos=[AVISO_REGISTRO],
        ),
        "combo": Tipo(
            "combo", "Combos", "combo", (CRIACAO,), [VISITAS, CARRINHO, PEDIDOS, RECEITA], _fontes_combo, Combos,
            "visitas", _nomes(Combos, "descricao", "combo"), avisos=[AVISO_REGISTRO],
        ),
        "promocao": Tipo(
            "promocao", "Promoções", "promoção", (CRIACAO,), [VISITAS, CARRINHO, PEDIDOS, RECEITA], _fontes_promocao, Promocoes,
            "visitas", _nomes(Promocoes, "descricao", "promocao"), avisos=[AVISO_REGISTRO],
        ),
        "cupom": Tipo(
            "cupom", "Cupons", "cupom", (CRIACAO, GESTAO), [USOS, DESCONTO, RECEITA_CUPOM, RESGATES], _fontes_cupom, Cupom,
            "usos", _nomes_cupom,
            avisos=["O uso conta pelo código gravado no pedido pago (o pedido guarda o código do momento da compra)."],
        ),
        "evento": Tipo(
            "evento", "Eventos", "evento", (CRIACAO,),
            [
                Metrica("visitas", "Visitas aos brinquedos", "bi-eye", ajuda="Visitas às páginas dos brinquedos do evento."),
                Metrica("curtidas", "Curtidas dos brinquedos", "bi-heart"),
                Metrica("pedidos", "Pedidos dos brinquedos", "bi-bag-check"),
                Metrica("receita", "Receita dos brinquedos", "bi-currency-dollar", "dinheiro"),
            ],
            _fontes_evento, Eventos, "visitas", _nomes(Eventos, "titulo", "evento"),
            avisos=["O evento não guarda data própria: os números são dos brinquedos ligados a cada evento.", AVISO_REGISTRO],
        ),
        "projeto": Tipo(
            "projeto", "Projetos", "projeto", (CRIACAO,), [ESPACOS, ESPACOS_APROVADOS, NOVOS_PROJETOS, MONTAGENS, PEDIDOS_3D, FECHADOS_3D], _fontes_projeto, Projetos,
            "espacos", _nomes(Projetos, "titulo", "projeto"),
            avisos=["A página do projeto no site não tem contador de visitas: aqui entram os espaços feitos no painel, as montagens 3D e os pedidos 3D antigos do site."],
        ),
        "cliente": Tipo(
            "cliente", "Clientes", "cliente", (VENDAS, GESTAO),
            [NOVOS_CLIENTES, PROPOSTAS, PROPOSTAS_APROVADAS, VALOR_PROPOSTAS, RECUSADOS], _fontes_cliente, Cliente,
            "orcamentos", _nomes(Cliente, "nome_cliente"),
        ),
        "pedido": Tipo(
            "pedido", "Pedidos da loja", "pedido", (FINANCEIRO, GESTAO),
            [PEDIDOS_CRIADOS, PEDIDOS_PAGOS, RECEITA_LOJA, TICKET, CANCELADOS, ITENS_VENDIDOS], _fontes_pedido, Pedido,
            "receita", _nomes_item_pedido, tem_objeto=False,
        ),
        "jogo": Tipo(
            "jogo", "Jogos", "jogo", (), [JOGADAS, JOGADORES, VISITANTES, JOGADAS_EQUIPE], _fontes_jogo, JogoCadastrado,
            "jogadas", _nomes_jogo, somente_super=True,
            avisos=["As jogadas de antes de o portal guardar a data de cada uma não entram: a contagem começa a partir daí."],
        ),
        "usuario": Tipo(
            "usuario", "Usuários", "usuário", (),
            [CADASTROS, ATIVOS, DIAS_DE_ACESSO, PEDIDOS_CONTAS, GASTO, FAVORITOS_CONTAS, JOGADAS_CONTAS, PONTOS],
            _fontes_usuario, User, "cadastros", _nomes_usuario, somente_super=True,
            ranking_titulo="Mais ativos",
            avisos=[
                "“Contas ativas” conta quem usou o site, o aplicativo ou o painel em cada dia. "
                "Esse registro é recente: de antes dele só existe a data do último login.",
            ],
        ),
    }


_CACHE_TIPOS = {}


def tipos():
    if not _CACHE_TIPOS:
        from .analises_operacao import tipos_da_operacao

        _CACHE_TIPOS.update({**_tipos(), **tipos_da_operacao()})
    return _CACHE_TIPOS


def tipo(codigo):
    return tipos().get((codigo or "").strip().lower())
