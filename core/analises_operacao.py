"""Os assuntos da fábrica e do dinheiro nas estatísticas (LEIA-ME-V10, seção 195).

Vendas, produção, estoque, ordens de serviço e manutenções entram no MESMO
motor das outras telas (core/analises.py): mesmos períodos, mesma comparação
com o período anterior, mesmo cache. Aqui só se diz de onde sai cada número.

AS VENDAS são as da tela "Métricas de venda" (sistema_interno/metricas_vendas.py,
seção 147), canal por canal e sem contar duas vezes: o pedido pago do site, o
orçamento pago por completo e a O.S. paga que não nasceu de um orçamento que já
virou venda. Se a regra mudar lá, muda aqui também (há teste que compara).
"""

from __future__ import annotations

from django.db.models import Count, DecimalField, F, Q, Sum
from django.db.models.functions import Abs, Coalesce

from .analises import Fonte, Metrica

DINHEIRO_DO_ESTOQUE = DecimalField(max_digits=22, decimal_places=2)

#: O valor de um movimento do estoque: o total gravado e, no histórico antigo
#: sem ele, quantidade x unitário (sistema_interno.views.VALOR_DA_COMPRA). A
#: saída é gravada negativa: aqui interessa o tamanho dela.
VALOR_DO_MOVIMENTO = Abs(Coalesce(F("variacao_valor"), F("quantidade") * F("valor_unitario"), output_field=DINHEIRO_DO_ESTOQUE))


# ----------------------------------------------------------------------
# vendas: os três canais
# ----------------------------------------------------------------------
METRICAS_VENDA = [
    Metrica("valor", "Vendido", "bi-cash-coin", "dinheiro", ajuda="Site, orçamentos e O.S. somados, pela data do pagamento."),
    Metrica("vendas", "Vendas", "bi-bag-check", ajuda="Pedidos pagos do site, orçamentos pagos por completo e O.S. pagas; a mesma venda nunca conta duas vezes."),
    Metrica("ticket", "Ticket médio", "bi-receipt", "dinheiro", ajuda="Vendido ÷ vendas.", razao=("valor", "vendas")),
    Metrica("valor_site", "Pelo site", "bi-globe2", "dinheiro", ajuda="Pedidos pagos da loja."),
    Metrica("valor_orcamento", "Por orçamento", "bi-file-earmark-text", "dinheiro", ajuda="Orçamentos pagos por completo."),
    Metrica("valor_servicos", "Em serviços", "bi-wrench-adjustable", "dinheiro", ajuda="Ordens de Serviço pagas."),
]


def vendas_do_site():
    from .models import Venda

    return Venda.objects.filter(pedido__isnull=False).exclude(pedido__status="cancelado")


def vendas_de_orcamento():
    from .models import Venda

    return Venda.objects.filter(pedido__isnull=True, orcamento__isnull=False)


def servicos_pagos():
    from sistema_interno.models import OrdemServico

    return (
        OrdemServico.objects.filter(status_pagamento=OrdemServico.StatusPagamento.PAGO)
        .exclude(status__in=(OrdemServico.Status.CANCELADA, OrdemServico.Status.SUBSTITUIDA))
        .exclude(orcamento__venda__isnull=False)
    )


def fontes_venda(objeto_id):
    def canal(chave, consulta, campo):
        return Fonte(
            chave, consulta, campo,
            {"n": Count("id"), "valor": Sum("valor_pago"), "do_canal": Sum("valor_pago")},
            {(None, "n"): "vendas", (None, "valor"): "valor", (None, "do_canal"): f"valor_{chave}"},
        )

    return [
        canal("site", vendas_do_site(), "criacao"),
        canal("orcamento", vendas_de_orcamento(), "criacao"),
        canal("servicos", servicos_pagos(), "pago_em"),
    ]


# ----------------------------------------------------------------------
# produção: as máquinas da lista de montagem
# ----------------------------------------------------------------------
METRICAS_PRODUCAO = [
    Metrica("chegaram", "Entraram na fila", "bi-inbox", ajuda="Máquinas, espaços, peças e kits que chegaram para fazer (de pedidos e orçamentos)."),
    Metrica("montagem", "Entraram em montagem", "bi-hammer", ajuda="As que começaram a ser feitas."),
    Metrica("prontas", "Ficaram prontas", "bi-check2-circle", ajuda="As de pedidos e orçamentos que ficaram prontos por inteiro."),
    Metrica("entregues", "Entregues", "bi-truck", ajuda="As de pedidos e orçamentos entregues ao cliente."),
]


def unidades_que_valem():
    from sistema_interno.models import UnidadeMontagem

    return UnidadeMontagem.objects.exclude(situacao=UnidadeMontagem.Situacao.CANCELADA)


def _o_proprio_nome(nomes):
    return {nome: {"id": None, "nome": nome} for nome in nomes if isinstance(nome, str)}


def fontes_producao(objeto_id):
    base = unidades_que_valem()
    return [
        Fonte(codigo, base.filter(**{f"{campo}__isnull": False}), campo, {"n": Count("id")}, {(None, "n"): codigo}, campo_objeto="nome")
        for codigo, campo in (
            ("chegaram", "chegada"), ("montagem", "entrou_em"),
            ("prontas", "producao__pronto_em"), ("entregues", "producao__entregue_em"),
        )
    ]


# ----------------------------------------------------------------------
# estoque: o que entrou e o que saiu
# ----------------------------------------------------------------------
METRICAS_ESTOQUE = [
    Metrica("valor_saidas", "Usado na fábrica", "bi-box-arrow-up-right", "dinheiro", subir_e_bom=None, ajuda="O valor do material que saiu do estoque."),
    Metrica("valor_entradas", "Comprado", "bi-box-arrow-in-down", "dinheiro", subir_e_bom=None, ajuda="O valor do material que entrou no estoque."),
    Metrica("saidas", "Saídas", "bi-dash-circle", subir_e_bom=None, ajuda="Quantas vezes algo saiu do estoque."),
    Metrica("entradas", "Entradas", "bi-plus-circle", subir_e_bom=None, ajuda="Quantas vezes algo entrou no estoque."),
    Metrica("ajustes", "Ajustes de contagem", "bi-sliders", subir_e_bom=False, ajuda="Quantas vezes a contagem não bateu e foi corrigida."),
]


def _nomes_material(ids):
    from sistema_interno.models import Material

    return dict(Material.objects.filter(pk__in=[i for i in ids if isinstance(i, int)]).values_list("pk", "nome_material"))


def fontes_estoque(objeto_id):
    from sistema_interno.models import MovimentoEstoque

    return [
        Fonte(
            "movimentos", MovimentoEstoque.objects.all(), "ocorrido_em",
            {"n": Count("id"), "valor": Sum(VALOR_DO_MOVIMENTO, output_field=DINHEIRO_DO_ESTOQUE)},
            {
                ("entrada", "valor"): "valor_entradas", ("saida", "valor"): "valor_saidas",
                ("entrada", "n"): "entradas", ("saida", "n"): "saidas", ("ajuste", "n"): "ajustes",
            },
            separar_por="tipo", campo_objeto="estoque__material_id",
        ),
    ]


# ----------------------------------------------------------------------
# ordens de serviço e manutenções
# ----------------------------------------------------------------------
METRICAS_SERVICO = [
    Metrica("abertas", "O.S. abertas", "bi-clipboard2-plus", subir_e_bom=None, ajuda="Ordens de Serviço criadas (rascunhos e versões trocadas não contam)."),
    Metrica("concluidas", "Concluídas", "bi-clipboard2-check", ajuda="Pela data da conclusão."),
    Metrica("recebido", "Recebido", "bi-cash-coin", "dinheiro", ajuda="O valor das O.S. pagas, pela data do pagamento."),
]


def ordens_que_valem():
    from sistema_interno.models import OrdemServico

    return OrdemServico.objects.exclude(status__in=(OrdemServico.Status.RASCUNHO, OrdemServico.Status.SUBSTITUIDA))


def fontes_servico(objeto_id):
    from sistema_interno.models import OrdemServico

    base = ordens_que_valem()
    pagas = base.filter(status_pagamento=OrdemServico.StatusPagamento.PAGO).exclude(status=OrdemServico.Status.CANCELADA)
    return [
        Fonte("abertas", base, "criacao", {"n": Count("id")}, {(None, "n"): "abertas"}, campo_objeto="equipamento"),
        Fonte("concluidas", base.filter(status=OrdemServico.Status.CONCLUIDA), "concluida_em", {"n": Count("id")}, {(None, "n"): "concluidas"}, campo_objeto="equipamento"),
        Fonte("recebido", pagas, "pago_em", {"valor": Sum("valor_pago")}, {(None, "valor"): "recebido"}, campo_objeto="equipamento"),
    ]


METRICAS_MANUTENCAO = [
    Metrica("pedidas", "Manutenções pedidas", "bi-wrench-adjustable-circle", subir_e_bom=None, ajuda="Pedidos de manutenção que os clientes abriram pelo site e pelo aplicativo."),
    Metrica("concluidas", "Já concluídas", "bi-check2-circle", ajuda="Das pedidas em cada dia, quantas já foram resolvidas."),
]


def fontes_manutencao(objeto_id):
    from .models import Manutencao

    return [
        Fonte(
            "pedidas", Manutencao.objects.all(), "criado_em",
            {"n": Count("id"), "concluidas": Count("id", filter=Q(status="C"))},
            {(None, "n"): "pedidas", (None, "concluidas"): "concluidas"},
            campo_objeto="brinquedo_id",
        ),
    ]


def tipos_da_operacao():
    """Os tipos deste arquivo, na forma de core/analises_tipos.Tipo."""
    from sistema_interno.models import MovimentoEstoque, OrdemServico, UnidadeMontagem
    from sistema_interno.permissoes import FINANCEIRO, GESTAO, PRODUCAO

    from .analises_tipos import Tipo, _nomes
    from .models import Brinquedos, Manutencao, Venda

    def nomes_manutencao(ids):
        nomes = {pk: {"id": None, "nome": nome} for pk, nome in _nomes(Brinquedos, "nome_brinquedo")(ids).items()}
        return nomes

    # as mesmas funções de cada tela: vendas_financeiro, lista_montagem_tudo,
    # estoque, ordens_servico e manutencoes (sistema_interno/permissoes.py)
    return {
        "venda": Tipo(
            "venda", "Vendas", "venda", (FINANCEIRO, GESTAO), METRICAS_VENDA, fontes_venda, Venda, "valor", tem_objeto=False,
            avisos=["São as mesmas vendas da tela Métricas de venda: o orçamento só entra quando está pago por completo."],
        ),
        "producao": Tipo(
            "producao", "Produção", "máquina", (PRODUCAO, GESTAO, FINANCEIRO), METRICAS_PRODUCAO, fontes_producao, UnidadeMontagem,
            "chegaram", _o_proprio_nome, tem_objeto=False, ranking_titulo="O que mais se fez",
            avisos=["Pronta e entregue contam pelo pedido ou orçamento inteiro: a máquina só entra quando tudo o que foi pedido junto ficou pronto."],
        ),
        "estoque": Tipo(
            "estoque", "Estoque", "material", (PRODUCAO, GESTAO), METRICAS_ESTOQUE, fontes_estoque, MovimentoEstoque,
            "valor_saidas", _nomes_material, tem_objeto=False, ranking_titulo="Materiais que mais mexeram",
        ),
        "servico": Tipo(
            "servico", "Ordens de Serviço", "O.S.", (PRODUCAO, FINANCEIRO, GESTAO), METRICAS_SERVICO, fontes_servico, OrdemServico,
            "abertas", _o_proprio_nome, tem_objeto=False, ranking_titulo="Equipamentos mais atendidos",
        ),
        "manutencao": Tipo(
            "manutencao", "Manutenções", "manutenção", (PRODUCAO, GESTAO), METRICAS_MANUTENCAO, fontes_manutencao, Manutencao,
            "pedidas", nomes_manutencao, tem_objeto=False, ranking_titulo="Brinquedos com mais pedidos",
        ),
    }
