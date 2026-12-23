"""Os quadros das estatísticas: o melhor gráfico para cada assunto (LEIA-ME-V10, seção 195).

O painel de sempre (core/analises.py) responde "quanto, e quando". Aqui mora o
resto: DE ONDE veio, ONDE se perdeu, EM QUE HORA, COM O QUE se parece. Cada
quadro escolhe a forma pelo trabalho que o número faz:

  funil      quantos passam de uma etapa para a outra (visita -> carrinho -> pago);
  partes     um total repartido em poucas fatias (com cupom x sem cupom);
  barras     muitas categorias, ou uma lista em ordem (estados, situações);
  faixas     como os valores se espalham (quantas propostas de cada tamanho);
  calor      dia da semana x hora do dia;
  dispersao  duas medidas do mesmo item (visto x pedido);
  linhas     duas ou mais séries da mesma unidade, no mesmo eixo.

SEM NÚMERO INVENTADO, SEM CAIXA VAZIA. O quadro sem dado não é desenhado: o
título dele vai para `vazios`, e a tela os junta numa linha só. Quadro com
defeito vai para o log e some; os outros continuam (a mesma regra das fontes).

A LEITURA é uma frase tirada das contas, com regra fixa e número mínimo de
casos (MINIMO): com três pedidos no mês não existe "o melhor dia da semana".

PEDIDO À PARTE. Os quadros têm endereço próprio (/analises/<tipo>/quadros/): o
painel abre na mesma rapidez de antes, e eles chegam em seguida. Ficam dois
minutos no cache, como o resto.
"""

from __future__ import annotations

import datetime as dt
import logging
from decimal import Decimal
from statistics import median

from django.core.cache import cache
from django.db.models import Count, F, Q, Sum
from django.db.models.functions import Coalesce, ExtractHour, ExtractIsoWeekDay
from django.utils import timezone

from . import analises
from .analises import (
    CACHE_SEGUNDOS,
    DIAS_DA_SEMANA_LONGOS,
    DINHEIRO,
    _fuso,
    _json_numero,
    _local_ingenuo,
    _ponto_de_retorno,
    _trunc,
    balde_de,
    rotulos_da_janela,
)

log = logging.getLogger(__name__)

#: Com menos casos do que isto, nenhuma frase tira conclusão.
MINIMO = 12
#: As fatias de um quadro de partes; o resto vira "Outros".
MAXIMO_DE_PARTES = 5
MAXIMO_DE_BARRAS = 10
MAXIMO_DE_PONTOS = 90
#: Quantos itens a comparação aceita: as cores fixas da tela são estas.
MAXIMO_PARA_COMPARAR = 4


# ======================================================================
# o jeito de escrever
# ======================================================================
def _n(valor):
    if isinstance(valor, float) and not valor.is_integer():
        return f"{valor:,.1f}".replace(",", "X").replace(".", ",").replace("X", ".")
    return f"{int(valor):,}".replace(",", ".")


def _reais(valor):
    texto = f"{float(valor or 0):,.2f}".replace(",", "X").replace(".", ",").replace("X", ".")
    return f"R$\u00a0{texto}"  # o espaço que não quebra: "R$" não fica sozinho no fim da linha


def _pct(parte, total):
    if not total:
        return "0%"
    valor = float(parte) * 100 / float(total)
    if 0 < valor < 1:
        return "menos de 1%"
    return f"{round(valor)}%"


def _escrever(valor, formato):
    return _reais(valor) if formato == "dinheiro" else _n(valor)


def _lista(nomes):
    nomes = list(nomes)
    if len(nomes) <= 1:
        return "".join(nomes)
    return f"{', '.join(nomes[:-1])} e {nomes[-1]}"


# ======================================================================
# as formas (cada uma devolve o dicionário do quadro, ou None sem dado)
# ======================================================================
def funil(etapas, leitura=None, largo=False):
    """etapas: [(rótulo, valor, ajuda)] na ordem em que acontecem."""
    if not etapas or not etapas[0][1]:
        return None
    primeira, anterior, saida = etapas[0][1], None, []
    for rotulo, valor, ajuda in etapas:
        valor = int(valor or 0)
        saida.append({
            "rotulo": rotulo, "valor": valor, "ajuda": ajuda,
            # de cada 100 da etapa anterior, quantos chegaram aqui (e desde o começo)
            "passou": None if anterior is None else (round(valor * 100 / anterior, 1) if anterior else 0),
            "do_inicio": round(valor * 100 / primeira, 1),
        })
        anterior = valor
    if leitura is None and primeira >= MINIMO:
        # onde mais se perde: a etapa com a menor passagem, entre as que tinham de onde vir
        quedas = [(e["passou"], saida[i]["rotulo"], e["rotulo"]) for i, e in enumerate(saida[1:]) if saida[i]["valor"]]
        if quedas:
            menor, de, para = min(quedas)
            leitura = f"A maior perda está entre “{de}” e “{para}”: passam {_n(round(menor) if menor >= 10 else menor)} de cada 100."
    return {"forma": "funil", "itens": saida, "leitura": leitura or "", "largo": largo}


def _fatias(pares, limite, formato):
    """[(rótulo, valor, extra)] -> as maiores e, no fim, "Outros" com a soma do resto."""
    pares = [par if len(par) == 3 else (*par, None) for par in pares]
    pares = [par for par in pares if par[1]]
    if len(pares) > limite:
        maiores = sorted(pares, key=lambda par: -float(par[1]))[:limite - 1]
        dentro = {id(par) for par in maiores}
        resto = [par for par in pares if id(par) not in dentro]
        pares = maiores + [(f"Outros ({len(resto)})", sum((par[1] for par in resto), type(resto[0][1])(0)), None)]
    total = sum(float(par[1]) for par in pares)
    itens = []
    for rotulo, valor, extra in pares:
        itens.append({"rotulo": str(rotulo), "valor": _json_numero(valor, formato), "parte": round(float(valor) * 100 / total, 1) if total else 0, **(extra or {})})
    return itens, total


def partes(pares, formato="inteiro", leitura=None, estados=None):
    """Um total em poucas fatias. A cor é de cada nome (o lugar dele na lista), e não de quem apareceu.

    `estados` ({nome: "bom" | "atencao" | "ruim"}): quando a fatia é uma SITUAÇÃO,
    a cor é a do estado no resto do painel (verde, amarelo, vermelho), e não a de série.
    """
    pares = [(nome, valor, {"cor": lugar}) for lugar, (nome, valor) in enumerate(pares)]
    if len(pares) > MAXIMO_DE_PARTES and sum(1 for par in pares if par[1]) > MAXIMO_DE_PARTES - 1:
        pares = [(nome, valor, None) for nome, valor, _ in pares]
    itens, total = _fatias(pares, MAXIMO_DE_PARTES, formato)
    for lugar, item in enumerate(itens):
        item.setdefault("cor", lugar)
    if len({item["cor"] for item in itens}) < len(itens) or any(item["cor"] >= MAXIMO_DE_PARTES for item in itens):
        for lugar, item in enumerate(itens):
            item["cor"] = lugar
    if not itens:
        return None
    for item in itens:
        if estados and item["rotulo"] in estados:
            item["estado"] = estados[item["rotulo"]]
    if len(itens) == 1:
        leitura = leitura or f"Tudo em “{itens[0]['rotulo']}”."
    elif leitura is None and (formato == "dinheiro" or total >= MINIMO):
        maior = max(itens, key=lambda item: item["valor"])
        leitura = f"A maior parte: {maior['rotulo']}, com {_pct(maior['valor'], total)} do total."
    return {"forma": "partes", "formato": formato, "itens": itens, "total": _json_numero(total, formato), "leitura": leitura or ""}


def barras(pares, formato="inteiro", leitura=None, em_ordem=True, com_parte=True):
    """Muitas categorias. `em_ordem=False` respeita a ordem dada (as situações têm ordem própria)."""
    pares = [par for par in pares if par[1]]
    if em_ordem:
        pares = sorted(pares, key=lambda par: -float(par[1]))
    itens, total = _fatias(pares, MAXIMO_DE_BARRAS, formato)
    if not itens:
        return None
    if leitura is None and em_ordem and len(itens) >= 4 and com_parte and (formato == "dinheiro" or total >= MINIMO):
        dois = itens[0]["valor"] + itens[1]["valor"]
        leitura = f"{itens[0]['rotulo']} e {itens[1]['rotulo']} somam {_pct(dois, total)}."
    return {"forma": "barras", "formato": formato, "itens": itens, "com_parte": com_parte, "leitura": leitura or ""}


def faixas(valores, limites, unidade, texto_da_mediana, dinheiro=False):
    """O histograma: quantos caem em cada faixa. limites: [(até, rótulo)], o último com até=None."""
    valores = [float(v) for v in valores if v is not None and float(v) >= 0]
    if not valores:
        return None
    contas = [0] * len(limites)
    for valor in valores:
        for i, (ate, _) in enumerate(limites):
            if ate is None or valor <= ate:
                contas[i] += 1
                break
    meio = median(valores)
    escrito = _reais(meio) if dinheiro else _n(round(meio, 1))
    return {
        "forma": "faixas", "formato": "inteiro", "unidade": unidade,
        "itens": [{"rotulo": rotulo, "valor": conta} for (_, rotulo), conta in zip(limites, contas)],
        "leitura": texto_da_mediana.format(escrito) if len(valores) >= MINIMO else "",
        "casos": len(valores),
    }


def calor(consulta, campo, agregado, jan, unidade):
    """Dia da semana x hora. A cor é a MÉDIA por dia (em 30 dias há cinco terças e quatro quartas)."""
    if jan.dias < 7:
        return None
    fuso = _fuso()
    linhas = (
        consulta.filter(jan.filtro(campo, so_atual=True))
        .annotate(_dia=ExtractIsoWeekDay(campo, tzinfo=fuso), _hora=ExtractHour(campo, tzinfo=fuso))
        .values("_dia", "_hora").annotate(_v=agregado).order_by()
    )
    matriz = [[0] * 24 for _ in range(7)]
    for linha in linhas:
        if linha["_dia"] and linha["_hora"] is not None:
            matriz[linha["_dia"] - 1][linha["_hora"]] = int(linha["_v"] or 0)
    total = sum(map(sum, matriz))
    if not total:
        return None
    vezes = [0] * 7
    dia = timezone.localtime(jan.inicio, fuso).date()
    while dia <= jan.ultimo_dia:
        vezes[dia.weekday()] += 1
        dia += dt.timedelta(days=1)
    media = [[round(valor / vezes[d], 2) if vezes[d] else 0 for valor in horas] for d, horas in enumerate(matriz)]
    leitura = ""
    if total >= MINIMO * 4:
        maior, d, h = max((media[d][h], d, h) for d in range(7) for h in range(24))
        por_dia = [sum(horas) for horas in media]
        forte = por_dia.index(max(por_dia))
        # a hora cheia só vira frase quando não é um pico de um dia só
        if maior and matriz[d][h] >= 4:
            leitura = f"O dia mais forte é {DIAS_DA_SEMANA_LONGOS[forte]}; a hora mais cheia, {DIAS_DA_SEMANA_LONGOS[d]} das {h}h às {(h + 1) % 24}h."
        else:
            leitura = f"O dia mais forte é {DIAS_DA_SEMANA_LONGOS[forte]}."
    return {
        "forma": "calor", "formato": "inteiro", "unidade": unidade, "dias": list(DIAS_DA_SEMANA_LONGOS),
        "matriz": matriz, "media": media, "vezes": vezes, "leitura": leitura, "largo": True,
    }


def dispersao(pontos, eixo_x, eixo_y, tipo, nome_plural):
    """pontos: [(id, nome, x, y, foto)]. Separa quem é visto e pedido, só visto, e pouco visto mas pedido."""
    pontos = [p for p in pontos if p[2] or p[3]]
    if len(pontos) < 4:
        return None
    pontos.sort(key=lambda p: (-(p[2] + p[3]), str(p[1])))
    meio_x = median(p[2] for p in pontos)
    com_procura = [p[3] for p in pontos if p[3]]
    meio_y = median(com_procura) if com_procura else 1
    itens, sem_pedido = [], []
    for pk, nome, x, y, foto in pontos:
        if x >= meio_x and not y:
            grupo = "vitrine"
            sem_pedido.append((x, nome))
        elif x >= meio_x and y >= meio_y:
            grupo = "campeao"
        elif x < meio_x and y >= meio_y:
            grupo = "joia"
        else:
            grupo = "comum"
        itens.append({"id": pk, "nome": nome, "x": x, "y": y, "grupo": grupo, "foto": foto})
    leitura = ""
    if sum(p[2] for p in pontos) >= MINIMO * 4:
        joias = [i["nome"] for i in itens if i["grupo"] == "joia"]
        if sem_pedido:
            nomes = [nome for _, nome in sorted(sem_pedido, reverse=True)[:3]]
            resto = len(sem_pedido) - len(nomes)
            leitura = f"Muito vistos e nada pedidos: {_lista(nomes)}{f' (e mais {resto})' if resto else ''}. Vale rever preço, foto ou texto."
        elif joias:
            leitura = f"Pouco vistos e bem pedidos: {_lista(joias[:3])}. Vale mostrar mais."
    return {
        "forma": "dispersao", "formato": "inteiro", "tipo": tipo, "eixo_x": eixo_x, "eixo_y": eixo_y,
        "meio_x": meio_x, "meio_y": meio_y, "itens": itens[:MAXIMO_DE_PONTOS], "de_fora": max(0, len(itens) - MAXIMO_DE_PONTOS),
        "nome_plural": nome_plural, "leitura": leitura, "largo": True,
    }


def linhas(series, jan, formato="inteiro", leitura=None):
    """series: [(nome, consulta, campo de data, agregado)]: a mesma unidade, no mesmo eixo."""
    baldes = jan.baldes()
    indice = {balde: i for i, balde in enumerate(baldes)}
    agora = _local_ingenuo(jan.agora)
    saida = []
    for nome, consulta, campo, agregado in series:
        valores = [0] * len(baldes)
        for linha in (
            consulta.filter(jan.filtro(campo, so_atual=True))
            .annotate(_balde=_trunc(campo, "hour" if jan.unidade == "hora" else "day"))
            .values("_balde").annotate(_v=agregado).order_by()
        ):
            posicao = indice.get(balde_de(_local_ingenuo(linha["_balde"]), jan.unidade))
            if posicao is not None:
                valores[posicao] += linha["_v"] or 0
        saida.append({
            "nome": nome, "total": _json_numero(sum(valores), formato),
            "valores": [None if baldes[i] > agora else _json_numero(v, formato) for i, v in enumerate(valores)],
        })
    if not any(serie["total"] for serie in saida):
        return None
    if callable(leitura):
        leitura = leitura(saida)
    return {"forma": "linhas", "formato": formato, "rotulos": rotulos_da_janela(jan), "series": saida, "leitura": leitura or "", "largo": True}


# ======================================================================
# as contas que mais de um assunto usa
# ======================================================================
def _rotulos(escolhas):
    return dict(getattr(escolhas, "choices", escolhas))


def _por_campo(consulta, campo, escolhas=None, agregado=None, vazio="Não informado"):
    """[(rótulo, valor)] de um campo; com `escolhas`, na ordem delas (cor e lugar fixos)."""
    contas = {linha[campo]: linha["_v"] for linha in consulta.values(campo).annotate(_v=agregado or Count("pk")).order_by()}
    if escolhas is None:
        juntas = {}
        for chave, valor in contas.items():
            nome = str(chave).strip() if chave not in (None, "") else vazio
            juntas[nome] = juntas.get(nome, 0) + (valor or 0)
        return list(juntas.items())
    nomes = _rotulos(escolhas)
    pares = [(nome, contas.pop(chave, 0)) for chave, nome in nomes.items()]
    sobra = sum((v or 0 for v in contas.values()), 0)
    return pares + ([(vazio, sobra)] if sobra else [])


def _por_uf(consulta, campo, agregado=None):
    contas = {}
    for linha in consulta.exclude(**{f"{campo}__isnull": True}).exclude(**{campo: ""}).values(campo).annotate(_v=agregado or Count("pk")).order_by():
        uf = str(linha[campo]).strip().upper()
        contas[uf] = contas.get(uf, 0) + (linha["_v"] or 0)
    return list(contas.items())


def _pessoa(prefixo, linha):
    nome = f"{linha[f'{prefixo}__first_name'] or ''} {linha[f'{prefixo}__last_name'] or ''}".strip()
    return nome or linha[f"{prefixo}__username"] or "Sem responsável"


def _por_pessoa(consulta, campo, agregado=None):
    linhas_ = consulta.values(f"{campo}_id", f"{campo}__first_name", f"{campo}__last_name", f"{campo}__username").annotate(_v=agregado or Count("pk")).order_by()
    contas = {}
    for linha in linhas_:
        nome = _pessoa(campo, linha)
        contas[nome] = contas.get(nome, 0) + (linha["_v"] or 0)
    return list(contas.items())


def _dias_entre(consulta, inicio, fim):
    return [
        (b - a).total_seconds() / 86400
        for a, b in consulta.filter(**{f"{inicio}__isnull": False, f"{fim}__isnull": False}).values_list(inicio, fim)
        if b >= a
    ]


FAIXAS_DE_DIAS = [(1, "Até 1 dia"), (3, "2 a 3"), (7, "4 a 7"), (15, "8 a 15"), (30, "16 a 30"), (60, "31 a 60"), (None, "Mais de 60")]
FAIXAS_DE_VALOR = [
    (500, "Até 500"), (2000, "500 a 2 mil"), (5000, "2 a 5 mil"), (10000, "5 a 10 mil"),
    (30000, "10 a 30 mil"), (80000, "30 a 80 mil"), (None, "Mais de 80 mil"),
]
FAIXAS_DE_PEDIDO = [(100, "Até 100"), (300, "100 a 300"), (700, "300 a 700"), (1500, "700 a 1,5 mil"), (5000, "1,5 a 5 mil"), (15000, "5 a 15 mil"), (None, "Mais de 15 mil")]


def _faixas_sem_ponta_vazia(quadro):
    """Tira as faixas vazias das pontas (as do meio ficam: o buraco também conta algo)."""
    if quadro:
        itens = quadro["itens"]
        while len(itens) > 3 and not itens[-1]["valor"]:
            itens.pop()
        while len(itens) > 3 and not itens[0]["valor"]:
            itens.pop(0)
    return quadro


class _Conta:
    """O que os quadros do mesmo assunto dividem: cada consulta sai uma vez só."""

    def __init__(self, jan):
        self.jan = jan
        self._guardado = {}

    def uma_vez(self, chave, conta):
        if chave not in self._guardado:
            self._guardado[chave] = conta()
        return self._guardado[chave]

    def interacoes(self, alvo):
        """{objeto: visitas}, total de visitas, total de idas ao carrinho."""
        def conta():
            from .models import InteracaoPorHora

            visitas, carrinho = {}, 0
            for objeto, evento, valor in (
                InteracaoPorHora.objects.filter(alvo=alvo, evento__in=("visita", "carrinho")).filter(self.jan.filtro("hora", so_atual=True))
                .values_list("objeto_id", "evento").annotate(_v=Sum("quantidade")).order_by()
            ):
                if evento == "visita":
                    visitas[objeto] = valor
                else:
                    carrinho += valor
            return visitas, sum(visitas.values()), carrinho
        return self.uma_vez(("interacoes", alvo), conta)

    def pedidos_por_item(self, tipo_item):
        """{objeto: pedidos pagos}, pedidos feitos, pedidos pagos (com algum item deste tipo)."""
        def conta():
            from .analises_tipos import PEDIDO_PAGO
            from .models import ItemPedido

            base = ItemPedido.objects.filter(tipo_item=tipo_item).filter(self.jan.filtro("pedido__criacao", so_atual=True))
            pago = Q(pedido__status__in=PEDIDO_PAGO)
            totais = base.aggregate(feitos=Count("pedido_id", distinct=True), pagos=Count("pedido_id", distinct=True, filter=pago))
            por_item = dict(base.filter(pago, object_id__isnull=False).values_list("object_id").annotate(_v=Count("pedido_id", distinct=True)).order_by())
            return por_item, totais["feitos"], totais["pagos"]
        return self.uma_vez(("pedidos", tipo_item), conta)

    def orcamentos_por_item(self, campo):
        def conta():
            from sistema_interno.models import ItemOrcamento, Orcamento

            base = (
                ItemOrcamento.objects.filter(**{f"{campo}__isnull": False}).exclude(orcamento__status=Orcamento.Status.SUBSTITUIDO)
                .filter(self.jan.filtro("orcamento__criacao", so_atual=True))
            )
            return dict(base.values_list(f"{campo}_id").annotate(_v=Count("orcamento_id", distinct=True)).order_by())
        return self.uma_vez(("orcamentos", campo), conta)


# ======================================================================
# produtos: brinquedo, peça, combo, promoção e evento
# ======================================================================
def _funil_da_loja(conta, alvo, tipo_item):
    _, visitas, carrinho = conta.interacoes(alvo)
    _, feitos, pagos = conta.pedidos_por_item(tipo_item)
    return funil([
        ("Visitas", visitas, "Aberturas da página"),
        ("No carrinho", carrinho, "Unidades postas no carrinho"),
        ("Pedidos feitos", feitos, "Pedidos do site com o item"),
        ("Pedidos pagos", pagos, "Os que viraram venda"),
    ])


def _etapas_do_orcamento(base, prefixo=""):
    from sistema_interno.models import Orcamento

    conta = lambda filtro=None: Count(f"{prefixo}id", distinct=True, filter=filtro)  # noqa: E731
    campo = lambda nome, valor: Q(**{f"{prefixo}{nome}": valor})  # noqa: E731
    return base.aggregate(
        feitos=conta(), enviados=conta(campo("enviado_em__isnull", False)),
        aprovados=conta(campo("status", Orcamento.Status.APROVADO)),
        pagos=conta(campo("status", Orcamento.Status.APROVADO) & campo("status_pagamento", Orcamento.StatusPagamento.PAGO)),
    )


def _funil_do_orcamento(etapas):
    return funil([
        ("Orçamentos feitos", etapas["feitos"], "Propostas criadas no período"),
        ("Enviados", etapas["enviados"], "Os que foram ao cliente"),
        ("Aprovados", etapas["aprovados"], "Os que o cliente aceitou"),
        ("Pagos", etapas["pagos"], "Os quitados por completo"),
    ])


def _funil_do_orcamento_do_item(conta, campo):
    from sistema_interno.models import ItemOrcamento, Orcamento

    base = (
        ItemOrcamento.objects.filter(**{f"{campo}__isnull": False}).exclude(orcamento__status=Orcamento.Status.SUBSTITUIDO)
        .filter(conta.jan.filtro("orcamento__criacao", so_atual=True))
    )
    return _funil_do_orcamento(_etapas_do_orcamento(base, "orcamento__"))


def _calor_das_visitas(conta, alvo, ids=None):
    from .models import InteracaoPorHora

    consulta = InteracaoPorHora.objects.filter(alvo=alvo, evento="visita")
    if ids is not None:
        consulta = consulta.filter(objeto_id__in=ids)
    return calor(consulta, "hora", Sum("quantidade"), conta.jan, ("visita", "visitas"))


def _visto_e_pedido(conta, alvo, tipo_item, campo_orcamento, nomes, nome_plural):
    visitas, _, _ = conta.interacoes(alvo)
    pedidos, _, _ = conta.pedidos_por_item(tipo_item)
    orcamentos = conta.orcamentos_por_item(campo_orcamento) if campo_orcamento else {}
    achados = nomes(set(visitas) | set(pedidos) | set(orcamentos))
    # o que saiu do catálogo não tem nome (nem ficha): fica fora do desenho
    pontos = [(pk, item["nome"], visitas.get(pk, 0), pedidos.get(pk, 0) + orcamentos.get(pk, 0), item["foto"]) for pk, item in achados.items()]
    return dispersao(pontos, "Visitas", "Pedidos e orçamentos" if campo_orcamento else "Pedidos pagos", alvo, nome_plural)


def _visitas_por_categoria(conta):
    from .models import Brinquedos

    visitas, _, _ = conta.interacoes("brinquedo")
    contas = {}
    for brinquedo, nome in Brinquedos.objects.filter(pk__in=list(visitas)).values_list("pk", "categorias_brinquedos__nome_categoria"):
        nome = nome or "Sem categoria"
        contas[nome] = contas.get(nome, 0) + visitas[brinquedo]
    # um brinquedo pode ter duas categorias: a soma passa do total, e por isso não há "%"
    return barras(contas.items(), com_parte=False)


def _quadros_produto(alvo, tipo_item, campo_orcamento, modelo, campo_nome, nome_plural):
    def montar(conta):
        from .analises_tipos import _nomes

        lista = [("funil_loja", "Da visita à venda no site", "o caminho na loja, no período", lambda: _funil_da_loja(conta, alvo, tipo_item))]
        if campo_orcamento:
            lista.append(("funil_orcamento", "Do orçamento ao pagamento", "as propostas do período que têm o item", lambda: _funil_do_orcamento_do_item(conta, campo_orcamento)))
        lista += [
            ("visto_pedido", "Quem é visto e quem é pedido", "cada ponto é um item; toque para abrir a ficha", lambda: _visto_e_pedido(conta, alvo, tipo_item, campo_orcamento, _nomes(modelo(), campo_nome, alvo), nome_plural)),
            ("calor", "Quando as pessoas olham", "média de visitas em cada hora da semana", lambda: _calor_das_visitas(conta, alvo)),
        ]
        if alvo == "brinquedo":
            lista.append(("categorias", "Visitas por categoria", "brinquedo em duas categorias conta nas duas", lambda: _visitas_por_categoria(conta)))
        return lista
    return montar


def _modelo(nome):
    def pegar():
        from . import models

        return getattr(models, nome)
    return pegar


def _quadros_evento(conta):
    from .models import Eventos, InteracaoPorHora

    ligacoes = conta.uma_vez("ligacoes", lambda: list(Eventos.brinquedos.through.objects.values_list("eventos_id", "brinquedos_id")))
    ids = {brinquedo for _, brinquedo in ligacoes}

    def por_evento():
        nomes = dict(Eventos.objects.values_list("pk", "titulo"))
        visitas, _, _ = conta.interacoes("brinquedo")
        contas = {}
        for evento, brinquedo in ligacoes:
            contas[evento] = contas.get(evento, 0) + visitas.get(brinquedo, 0)
        return barras([(nomes.get(pk) or f"#{pk}", valor) for pk, valor in contas.items()], com_parte=False)

    def funil_do_evento():
        from .analises_tipos import PEDIDO_PAGO
        from .models import ItemPedido

        dentro = InteracaoPorHora.objects.filter(alvo="brinquedo", objeto_id__in=ids).filter(conta.jan.filtro("hora", so_atual=True))
        somas = dentro.aggregate(v=Sum("quantidade", filter=Q(evento="visita")), c=Sum("quantidade", filter=Q(evento="carrinho")))
        pedidos = (
            ItemPedido.objects.filter(tipo_item="brinquedo", object_id__in=ids).filter(conta.jan.filtro("pedido__criacao", so_atual=True))
            .aggregate(feitos=Count("pedido_id", distinct=True), pagos=Count("pedido_id", distinct=True, filter=Q(pedido__status__in=PEDIDO_PAGO)))
        )
        return funil([
            ("Visitas", somas["v"] or 0, "Às páginas dos brinquedos dos eventos"),
            ("No carrinho", somas["c"] or 0, "Unidades postas no carrinho"),
            ("Pedidos feitos", pedidos["feitos"], "Pedidos do site com algum deles"),
            ("Pedidos pagos", pedidos["pagos"], "Os que viraram venda"),
        ])

    return [
        ("funil_loja", "Da visita à venda no site", "os brinquedos de todos os eventos", funil_do_evento),
        ("por_evento", "Visitas em cada evento", "um brinquedo em dois eventos conta nos dois", por_evento),
        ("calor", "Quando as pessoas olham", "média de visitas em cada hora da semana", lambda: _calor_das_visitas(conta, "brinquedo", ids)),
    ]


# ======================================================================
# cupom, projeto
# ======================================================================
def _quadros_cupom(conta):
    from .analises_tipos import PEDIDO_PAGO
    from .models import Pedido

    jan = conta.jan
    pagos = Pedido.objects.filter(status__in=PEDIDO_PAGO)
    com = Q(cupom_codigo__isnull=False) & ~Q(cupom_codigo="")

    def totais():
        return conta.uma_vez("cupom", lambda: pagos.filter(jan.filtro("criacao", so_atual=True)).aggregate(
            com=Count("pk", filter=com), sem=Count("pk", filter=~com),
            valor_com=Sum("total_final", filter=com), valor_sem=Sum("total_final", filter=~com),
        ))

    def ticket():
        t = totais()
        if not t["com"] or not t["sem"]:
            return None
        a, b = (t["valor_com"] or 0) / t["com"], (t["valor_sem"] or 0) / t["sem"]
        frase = ""
        if min(t["com"], t["sem"]) >= 5 and a and b:
            maior, menor, quem = (a, b, "com") if a >= b else (b, a, "sem")
            frase = f"Quem compra {quem} cupom gasta {_pct(maior - menor, menor)} a mais por pedido."
        return barras([("Com cupom", a), ("Sem cupom", b)], "dinheiro", leitura=frase, em_ordem=False, com_parte=False)

    return [
        ("com_sem", "Pedidos com e sem cupom", "dos pedidos pagos no período", lambda: partes([("Com cupom", totais()["com"]), ("Sem cupom", totais()["sem"])], leitura=f"{_pct(totais()['com'], totais()['com'] + totais()['sem'])} dos pedidos usaram cupom.")),
        ("ticket", "Quanto cada pedido gasta", "ticket médio dos pedidos pagos", ticket),
        ("no_tempo", "Com e sem cupom, lado a lado", "pedidos pagos", lambda: linhas([("Com cupom", pagos.filter(com), "criacao", Count("pk")), ("Sem cupom", pagos.exclude(com), "criacao", Count("pk"))], jan)),
    ]


def _quadros_projeto(conta):
    from sistema_interno.models import ProjetoArquiteto, ProjetoPublicado, RevisaoProjeto

    from .models import PedidoProjeto3D

    jan = conta.jan

    def resumos():
        return conta.uma_vez("resumos", lambda: [r for r in ProjetoArquiteto.objects.filter(jan.filtro("criacao", so_atual=True)).values_list("resumo", flat=True) if isinstance(r, dict)])

    def areas():
        limites = [(30, "Até 30 m²"), (60, "30 a 60"), (120, "60 a 120"), (250, "120 a 250"), (500, "250 a 500"), (None, "Mais de 500")]
        return _faixas_sem_ponta_vazia(faixas([r.get("area") for r in resumos() if r.get("area")], limites, ("projeto", "projetos"), "Metade dos espaços tem até {} m²."))

    def temas():
        contas = {}
        for r in resumos():
            if r.get("tema"):
                contas[str(r["tema"])] = contas.get(str(r["tema"]), 0) + 1
        return barras(contas.items())

    return [
        ("situacao", "Em que pé estão os projetos", "todos os espaços, agora", lambda: barras(_por_campo(ProjetoArquiteto.objects.all(), "situacao", ProjetoArquiteto.Situacao), em_ordem=False)),
        ("no_tempo", "Projetados e aprovados, lado a lado", "espaços em cada período", lambda: linhas([("Projetados", ProjetoArquiteto.objects.all(), "criacao", Count("pk")), ("Aprovados", RevisaoProjeto.objects.filter(numero=1), "criacao", Count("pk"))], jan)),
        ("areas", "Tamanho dos espaços", "área da sala dos projetos do período", areas),
        ("temas", "Temas mais usados", "nos projetos do período", temas),
        ("visitas", "Projetos mais vistos no site", "visitas desde a publicação", lambda: barras(list(ProjetoPublicado.objects.filter(visitas__gt=0).values_list("titulo", "visitas")))),
        ("pedidos_site", "Pedidos 3D antigos do site", "a situação de cada um, no período", lambda: partes(_por_campo(PedidoProjeto3D.objects.filter(jan.filtro("criacao", so_atual=True)), "status", PedidoProjeto3D.STATUS))),
    ]


# ======================================================================
# orçamentos (clientes), pedidos da loja, vendas
# ======================================================================
def _quadros_cliente(conta):
    from sistema_interno.models import Orcamento

    jan = conta.jan
    base = Orcamento.objects.exclude(status=Orcamento.Status.SUBSTITUIDO).filter(jan.filtro("criacao", so_atual=True))
    aprovados = Orcamento.objects.filter(status=Orcamento.Status.APROVADO).filter(jan.filtro("respondido_em", so_atual=True))

    def valores():
        """O total de cada proposta: o valor fechado ou, sem ele, itens + frete − desconto (a regra de analises_tipos)."""
        def conta_():
            soma = Sum(F("itens__quantidade") * F("itens__valor_unitario"), output_field=DINHEIRO)
            linhas_ = base.annotate(_itens=soma).values_list("valor_final", "_itens", "frete", "desconto")
            return [fechado if fechado is not None else (itens or 0) + (frete or 0) - (desconto or 0) for fechado, itens, frete, desconto in linhas_]
        return conta.uma_vez("valores", conta_)

    def resposta():
        respondidos = Orcamento.objects.filter(status__in=(Orcamento.Status.APROVADO, Orcamento.Status.RECUSADO)).filter(jan.filtro("respondido_em", so_atual=True))
        return _faixas_sem_ponta_vazia(faixas(_dias_entre(respondidos, "enviado_em", "respondido_em"), FAIXAS_DE_DIAS, ("resposta", "respostas"), "Metade dos clientes responde em até {} dias."))

    return [
        ("funil", "Do orçamento ao pagamento", "as propostas criadas no período", lambda: _funil_do_orcamento(_etapas_do_orcamento(base))),
        ("situacao", "Em que pé estão", "as propostas criadas no período", lambda: barras(_por_campo(base, "status", [par for par in Orcamento.Status.choices if par[0] != Orcamento.Status.SUBSTITUIDO]), em_ordem=False)),
        ("no_tempo", "Feitos e aprovados, lado a lado", "o aprovado conta no dia da resposta", lambda: linhas([("Feitos", Orcamento.objects.exclude(status=Orcamento.Status.SUBSTITUIDO), "criacao", Count("pk")), ("Aprovados", Orcamento.objects.filter(status=Orcamento.Status.APROVADO), "respondido_em", Count("pk")), ("Recusados", Orcamento.objects.filter(status=Orcamento.Status.RECUSADO), "respondido_em", Count("pk"))], jan)),
        ("valores", "Tamanho das propostas", "em reais, as criadas no período", lambda: _faixas_sem_ponta_vazia(faixas(valores(), FAIXAS_DE_VALOR, ("proposta", "propostas"), "Metade das propostas é de até {}.", dinheiro=True))),
        ("resposta", "Quanto o cliente demora a responder", "do envio à resposta, em dias", resposta),
        ("origem", "De onde vieram", "as propostas criadas no período", lambda: partes(_por_campo(base, "origem", Orcamento.Origem))),
        ("quem", "Aprovados por quem atendeu", "propostas aprovadas no período", lambda: barras(_por_pessoa(aprovados, "responsavel"))),
    ]


def _quadros_pedido(conta):
    from .analises_tipos import PEDIDO_PAGO
    from .models import Pedido

    jan = conta.jan
    base = Pedido.objects.filter(jan.filtro("criacao", so_atual=True))
    pagos = base.filter(status__in=PEDIDO_PAGO)

    def etapas():
        t = base.aggregate(
            feitos=Count("pk"), pagos=Count("pk", filter=Q(status__in=PEDIDO_PAGO)),
            saiu=Count("pk", filter=Q(status__in=("saiu_entrega", "finalizado"))), fim=Count("pk", filter=Q(status="finalizado")),
        )
        return funil([
            ("Pedidos feitos", t["feitos"], "Todos os do período"), ("Pagos", t["pagos"], "Pagos e daí em diante"),
            ("Saíram para entrega", t["saiu"], "Ou prontos para retirar"), ("Finalizados", t["fim"], "Entregues ou retirados"),
        ])

    return [
        ("funil", "Do pedido à entrega", "os pedidos feitos no período", etapas),
        ("pagamento", "Como os clientes pagam", "dos pedidos pagos", lambda: partes(_por_campo(pagos, "forma_pagamento", Pedido.FORMA_PAGAMENTO_CHOICES))),
        ("calor", "Quando os pedidos chegam", "média de pedidos em cada hora da semana", lambda: calor(Pedido.objects.all(), "criacao", Count("pk"), jan, ("pedido", "pedidos"))),
        ("valores", "Tamanho dos pedidos", "em reais, dos pedidos pagos", lambda: _faixas_sem_ponta_vazia(faixas(pagos.values_list("total_final", flat=True), FAIXAS_DE_PEDIDO, ("pedido", "pedidos"), "Metade dos pedidos é de até {}.", dinheiro=True))),
        ("situacao", "Em que pé estão", "os pedidos feitos no período", lambda: barras(_por_campo(base, "status", Pedido._meta.get_field("status").choices), em_ordem=False)),
        ("estados", "Para onde vão", "pedidos pagos, por estado", lambda: barras(_por_uf(pagos, "estado"))),
        ("envio", "Entrega ou retirada", "dos pedidos pagos", lambda: partes(_por_campo(pagos, "tipo_envio", Pedido._meta.get_field("tipo_envio").choices))),
    ]


def _quadros_venda(conta):
    from sistema_interno.models import Orcamento

    from .analises_operacao import servicos_pagos, vendas_de_orcamento, vendas_do_site

    jan = conta.jan
    canais = (("Site", vendas_do_site(), "criacao"), ("Orçamento", vendas_de_orcamento(), "criacao"), ("Serviços", servicos_pagos(), "pago_em"))

    def valores():
        return conta.uma_vez("valores", lambda: [
            [v or 0 for v in consulta.filter(jan.filtro(campo, so_atual=True)).values_list("valor_pago", flat=True)] for _, consulta, campo in canais
        ])

    def formas():
        contas = {}
        for _, consulta, campo in canais[:2]:
            for nome, valor in _por_campo(consulta.filter(jan.filtro(campo, so_atual=True)), "forma_pagamento", consulta.model._meta.get_field("forma_pagamento").choices, Sum("valor_pago")):
                contas[nome] = contas.get(nome, 0) + (valor or 0)
        return barras(contas.items(), "dinheiro")

    def quem():
        vendidos = Orcamento.objects.filter(venda__isnull=False).filter(jan.filtro("venda__criacao", so_atual=True))
        return barras(_por_pessoa(vendidos, "responsavel", Sum("venda__valor_pago")), "dinheiro")

    return [
        ("no_tempo", "Os três canais, lado a lado", "valor vendido em cada um", lambda: linhas([(nome, consulta, campo, Sum("valor_pago")) for nome, consulta, campo in canais], jan, "dinheiro")),
        ("canais", "De onde vem o dinheiro", "valor vendido no período", lambda: partes([(canal[0], sum(valor)) for canal, valor in zip(canais, valores())], "dinheiro")),
        ("quantas", "Quantas vendas em cada canal", "no período", lambda: partes([(canal[0], len(valor)) for canal, valor in zip(canais, valores())])),
        ("valores", "Tamanho das vendas", "em reais, os três canais", lambda: _faixas_sem_ponta_vazia(faixas([v for canal in valores() for v in canal], FAIXAS_DE_VALOR, ("venda", "vendas"), "Metade das vendas é de até {}.", dinheiro=True))),
        ("formas", "Como foi pago", "site e orçamentos", formas),
        ("quem", "Orçamentos vendidos por quem atendeu", "valor pago no período", quem),
    ]


# ======================================================================
# fábrica: produção, estoque, O.S., manutenções
# ======================================================================
def _quadros_producao(conta):
    from sistema_interno.models import UnidadeMontagem
    from sistema_interno.montagem import NOME_DA_ETAPA, ORDEM_GERAL

    from .analises_operacao import unidades_que_valem

    jan = conta.jan
    base = unidades_que_valem()
    prontas = base.filter(producao__pronto_em__isnull=False).filter(jan.filtro("producao__pronto_em", so_atual=True))
    Situacao = UnidadeMontagem.Situacao

    def prazo():
        no_prazo = atrasadas = 0
        for prevista, pronta in prontas.filter(previsao_ate__isnull=False).values_list("previsao_ate", "producao__pronto_em"):
            if timezone.localtime(pronta).date() <= prevista:
                no_prazo += 1
            else:
                atrasadas += 1
        total = no_prazo + atrasadas
        return partes([("No prazo", no_prazo), ("Depois do prazo", atrasadas)], leitura=f"{_pct(no_prazo, total)} ficaram prontas no prazo previsto." if total >= 5 else "", estados={"No prazo": "bom", "Depois do prazo": "ruim"})

    def etapas():
        contas = dict(base.filter(situacao=Situacao.PRODUCAO).values_list("etapa").annotate(_v=Count("pk")).order_by())
        pares = [("Ainda sem etapa feita", contas.pop("", 0))] + [(NOME_DA_ETAPA.get(chave, chave), contas.pop(chave, 0)) for chave in ORDEM_GERAL]
        return barras(pares + [(str(chave), valor) for chave, valor in contas.items()], em_ordem=False)

    def atrasadas_agora():
        hoje = timezone.localtime(jan.agora).date()
        abertas = base.filter(situacao__in=(Situacao.FILA, Situacao.PRODUCAO))
        t = abertas.aggregate(
            atrasada=Count("pk", filter=Q(previsao_ate__lt=hoje)), dia=Count("pk", filter=Q(previsao_ate__gte=hoje)), sem=Count("pk", filter=Q(previsao_ate__isnull=True)),
        )
        frase = f"{_n(t['atrasada'])} {'passou' if t['atrasada'] == 1 else 'passaram'} da previsão e ainda não {'ficou pronta' if t['atrasada'] == 1 else 'ficaram prontas'}." if t["atrasada"] else ""
        return partes([("Em dia", t["dia"]), ("Passou da previsão", t["atrasada"]), ("Sem previsão", t["sem"])], leitura=frase, estados={"Em dia": "bom", "Passou da previsão": "ruim", "Sem previsão": "atencao"})

    return [
        ("no_tempo", "O que chega e o que fica pronto", "máquinas, espaços, peças e kits", lambda: linhas([("Chegaram", base, "chegada", Count("pk")), ("Ficaram prontas", base.filter(producao__pronto_em__isnull=False), "producao__pronto_em", Count("pk"))], jan, leitura=lambda s: f"Chegaram {_n(s[0]['total'])} e ficaram prontas {_n(s[1]['total'])}: a fila {'cresceu' if s[0]['total'] > s[1]['total'] else 'diminuiu'}." if s[0]["total"] + s[1]["total"] >= MINIMO and s[0]["total"] != s[1]["total"] else "")),
        ("agora", "A fila está em dia?", "o que ainda não ficou pronto, agora", atrasadas_agora),
        ("situacao", "Em que pé está cada máquina", "as que ainda não foram entregues, agora", lambda: barras(_por_campo(base.exclude(situacao=Situacao.ENTREGUE), "situacao", [par for par in Situacao.choices if par[0] not in (Situacao.CANCELADA, Situacao.ENTREGUE)]), em_ordem=False)),
        ("etapas", "Onde estão as que já começaram", "a última etapa feita de cada uma, agora", etapas),
        ("prazo", "Cumprimento do prazo", "as que ficaram prontas no período", prazo),
        ("tempo", "Quanto demora para fazer", "de entrar em montagem até ficar pronta", lambda: _faixas_sem_ponta_vazia(faixas(_dias_entre(prontas, "entrou_em", "producao__pronto_em"), FAIXAS_DE_DIAS, ("máquina", "máquinas"), "Metade fica pronta em até {} dias."))),
        ("trilha", "O que se faz", "o que chegou no período", lambda: partes(_por_campo(base.filter(jan.filtro("chegada", so_atual=True)), "trilha", UnidadeMontagem.Trilha))),
    ]


def _quadros_estoque(conta):
    from sistema_interno.models import EstoqueMaterial, MovimentoEstoque

    from .analises_operacao import DINHEIRO_DO_ESTOQUE, VALOR_DO_MOVIMENTO

    jan = conta.jan
    movimentos = MovimentoEstoque.objects.all()
    soma = Sum(VALOR_DO_MOVIMENTO, output_field=DINHEIRO_DO_ESTOQUE)

    def estoques():
        return conta.uma_vez("estoques", lambda: list(EstoqueMaterial.objects.select_related("material", "material__tipo_material")))

    def situacao():
        nomes = (("estavel", "Saldo bom"), ("atencao", "Perto do mínimo"), ("critico", "Repor já"))
        chaves = {EstoqueMaterial.ESTAVEL: "estavel", EstoqueMaterial.ATENCAO: "atencao", EstoqueMaterial.CRITICO: "critico"}
        contas = {}
        for e in estoques():
            chave = chaves.get(e.situacao, "estavel")
            contas[chave] = contas.get(chave, 0) + 1
        criticos = contas.get("critico", 0)
        return partes([(nome, contas.get(chave, 0)) for chave, nome in nomes], leitura=f"{_n(criticos)} {'material precisa' if criticos == 1 else 'materiais precisam'} de reposição agora." if criticos else "Nenhum material abaixo do mínimo." if contas else "", estados={"Saldo bom": "bom", "Perto do mínimo": "atencao", "Repor já": "ruim"})

    def por_tipo():
        contas = {}
        for e in estoques():
            nome = e.material.tipo_material.descricao if e.material.tipo_material else "Sem tipo"
            contas[nome] = contas.get(nome, Decimal("0")) + (e.valor_total or 0)
        return barras(contas.items(), "dinheiro")

    def fornecedores():
        entradas = movimentos.filter(tipo=MovimentoEstoque.Tipo.ENTRADA).filter(jan.filtro("ocorrido_em", so_atual=True))
        return barras(_por_campo(entradas, "fornecedor_nome", agregado=soma, vazio="Sem fornecedor"), "dinheiro")

    def balanco(series):
        entrou, saiu = series[0]["total"], series[1]["total"]
        if not entrou or not saiu:
            return ""
        return f"Entrou {_reais(entrou)} e saiu {_reais(saiu)}: o estoque {'cresceu' if entrou > saiu else 'diminuiu'} {_reais(abs(entrou - saiu))}."

    return [
        ("no_tempo", "O que entra e o que sai", "em reais", lambda: linhas([("Comprado", movimentos.filter(tipo="entrada"), "ocorrido_em", soma), ("Usado na fábrica", movimentos.filter(tipo="saida"), "ocorrido_em", soma)], jan, "dinheiro", balanco)),
        ("situacao", "Como está o saldo", "cada material em cada local, agora", situacao),
        ("tipos", "Onde está o dinheiro do estoque", "valor guardado por tipo de material, agora", por_tipo),
        ("fornecedores", "De quem se compra", "valor das entradas do período", fornecedores),
    ]


def _quadros_servico(conta):
    from sistema_interno.models import OrdemServico

    from .analises_operacao import ordens_que_valem

    jan = conta.jan
    todas = ordens_que_valem()
    base = todas.filter(jan.filtro("criacao", so_atual=True))
    feitas = todas.filter(status=OrdemServico.Status.CONCLUIDA, concluida_em__isnull=False)
    fora = (OrdemServico.Status.RASCUNHO, OrdemServico.Status.SUBSTITUIDA)
    return [
        ("no_tempo", "Abertas e concluídas, lado a lado", "Ordens de Serviço", lambda: linhas([("Abertas", todas, "criacao", Count("pk")), ("Concluídas", feitas, "concluida_em", Count("pk"))], jan)),
        ("situacao", "Em que pé estão", "as abertas no período", lambda: barras(_por_campo(base, "status", [par for par in OrdemServico.Status.choices if par[0] not in fora]), em_ordem=False)),
        ("tipos", "Que serviço se faz", "as abertas no período", lambda: partes(_por_campo(base, "tipo", OrdemServico.Tipo))),
        ("prioridade", "Prioridade", "as abertas no período", lambda: partes(_por_campo(base, "prioridade", OrdemServico.Prioridade))),
        ("tempo", "Quanto demora para resolver", "da abertura à conclusão, em dias", lambda: _faixas_sem_ponta_vazia(faixas(_dias_entre(feitas.filter(jan.filtro("concluida_em", so_atual=True)), "criacao", "concluida_em"), FAIXAS_DE_DIAS, ("O.S.", "O.S."), "Metade se resolve em até {} dias."))),
        ("tecnicos", "Quem atende", "concluídas no período", lambda: barras(_por_pessoa(feitas.filter(jan.filtro("concluida_em", so_atual=True)), "tecnico"))),
    ]


def _quadros_manutencao(conta):
    from .models import Manutencao

    jan = conta.jan
    base = Manutencao.objects.filter(jan.filtro("criado_em", so_atual=True))
    return [
        ("situacao", "Em que pé estão", "as pedidas no período", lambda: partes(_por_campo(base, "status", Manutencao.STATUS_CHOICES))),
        ("estados", "De onde pedem", "por estado", lambda: barras(_por_uf(base, "estado"))),
        ("calor", "Quando pedem", "média de pedidos em cada hora da semana", lambda: calor(Manutencao.objects.all(), "criado_em", Count("pk"), jan, ("pedido", "pedidos"))),
    ]


# ======================================================================
# pessoas e jogos (só o superadministrador)
# ======================================================================
def _quadros_usuario(conta):
    from django.contrib.auth.models import User

    from .models import AcessoDiario, RegistroCadastro

    jan = conta.jan

    def dias_de_acesso():
        if jan.dias < 7:
            return None
        dias = list(AcessoDiario.objects.filter(jan.filtro("dia", so_atual=True, campo_e_data=True)).values_list("usuario_id").annotate(_v=Count("pk")).order_by().values_list("_v", flat=True))
        limites = [(1, "1 dia"), (2, "2 dias"), (4, "3 a 4"), (7, "5 a 7"), (14, "8 a 14"), (30, "15 a 30"), (None, "Mais de 30")]
        quadro = _faixas_sem_ponta_vazia(faixas(dias, limites, ("conta", "contas"), "{}"))
        if quadro:
            voltaram = sum(1 for d in dias if d > 1)
            quadro["leitura"] = f"{_pct(voltaram, len(dias))} das contas ativas voltaram em mais de um dia." if len(dias) >= MINIMO else ""
        return quadro

    return [
        ("origem", "Por onde se cadastram", "cadastros feitos por clientes, no período", lambda: partes(_por_campo(RegistroCadastro.objects.filter(jan.filtro("criacao", so_atual=True)), "origem", RegistroCadastro.Origem))),
        ("volta", "Quantos dias cada conta volta", "das contas que entraram no período", dias_de_acesso),
        ("calor", "Quando se cadastram", "média de contas novas em cada hora da semana", lambda: calor(User.objects.all(), "date_joined", Count("pk"), jan, ("conta", "contas"))),
        ("estados", "De onde são", "pela região do cadastro", lambda: barras(_por_campo(RegistroCadastro.objects.filter(jan.filtro("criacao", so_atual=True)).exclude(estado=""), "estado"))),
    ]


def _quadros_jogo(conta):
    from .models import JogadaRegistrada

    jan = conta.jan
    base = JogadaRegistrada.objects.filter(jan.filtro("quando", so_atual=True))

    def quem():
        t = base.aggregate(
            da_equipe=Count("pk", filter=Q(equipe=True)), com_conta=Count("pk", filter=Q(equipe=False, usuario__isnull=False)), sem_conta=Count("pk", filter=Q(equipe=False, usuario__isnull=True)),
        )
        return partes([("Clientes com conta", t["com_conta"]), ("Visitantes", t["sem_conta"]), ("Equipe", t["da_equipe"])])

    def vezes():
        # cada pessoa: a conta ou, sem conta, o aparelho do visitante
        clientes = base.filter(equipe=False).exclude(usuario__isnull=True, visitante="")
        por_pessoa = clientes.values("usuario_id", "visitante").annotate(_v=Count("pk")).order_by()
        somas = {}
        for linha in por_pessoa:
            pessoa = linha["usuario_id"] or linha["visitante"]
            somas[pessoa] = somas.get(pessoa, 0) + linha["_v"]
        limites = [(1, "Uma vez"), (3, "2 a 3"), (7, "4 a 7"), (15, "8 a 15"), (None, "Mais de 15")]
        quadro = _faixas_sem_ponta_vazia(faixas(somas.values(), limites, ("pessoa", "pessoas"), "{}"))
        if quadro:
            de_novo = sum(1 for v in somas.values() if v > 1)
            quadro["leitura"] = f"{_pct(de_novo, len(somas))} das pessoas jogaram mais de uma vez." if len(somas) >= MINIMO else ""
        return quadro

    return [
        ("quem", "Quem joga", "jogadas do período", quem),
        ("vezes", "Quantas vezes cada pessoa joga", "clientes e visitantes, no período", vezes),
        ("calor", "Quando se joga", "média de jogadas em cada hora da semana", lambda: calor(JogadaRegistrada.objects.all(), "quando", Count("pk"), jan, ("jogada", "jogadas"))),
    ]


QUADROS = {
    "brinquedo": _quadros_produto("brinquedo", "brinquedo", "brinquedo", _modelo("Brinquedos"), "nome_brinquedo", "brinquedos"),
    "peca": _quadros_produto("peca", "pecas", "peca", _modelo("PecasReposicao"), "nome", "peças"),
    "combo": _quadros_produto("combo", "combo", None, _modelo("Combos"), "descricao", "combos"),
    "promocao": _quadros_produto("promocao", "promocao", None, _modelo("Promocoes"), "descricao", "promoções"),
    "evento": _quadros_evento,
    "cupom": _quadros_cupom,
    "projeto": _quadros_projeto,
    "cliente": _quadros_cliente,
    "pedido": _quadros_pedido,
    "venda": _quadros_venda,
    "producao": _quadros_producao,
    "estoque": _quadros_estoque,
    "servico": _quadros_servico,
    "manutencao": _quadros_manutencao,
    "usuario": _quadros_usuario,
    "jogo": _quadros_jogo,
}


# ======================================================================
# a leitura do período (as frases do topo)
# ======================================================================
def _frase_da_metrica(m, periodo):
    """"Visitas: 1.240, 24% a mais que antes (1.000)": serve para qualquer rótulo, sem concordar errado."""
    if m["vazia"] or m["total"] is None:
        return None
    agora = _escrever(m["total"], m["formato"])
    antes = _escrever(m["anterior"] or 0, m["formato"])
    quando = {"ontem": "ontem", "dia anterior": "no dia anterior"}.get(periodo["anterior_curto"], "no período anterior")
    if m["direcao"] == "novo":
        return f"{m['rotulo']}: {agora}; {quando} não houve nada."
    if m["variacao"] is None or m["direcao"] == "sem_base":
        return f"{m['rotulo']}: {agora} (ainda sem um período anterior inteiro para comparar)."
    if m["direcao"] == "igual":
        return f"{m['rotulo']}: {agora}, o mesmo que {quando}."
    lado = "a mais" if m["direcao"] == "sobe" else "a menos"
    return f"{m['rotulo']}: {agora}, {_n(round(abs(m['variacao'])) or 1)}% {lado} que {quando} ({antes})."


def _tom(m):
    if m["direcao"] not in ("sobe", "desce", "novo") or m["subir_e_bom"] is None:
        return "neutro"
    return "bom" if (m["direcao"] != "desce") == bool(m["subir_e_bom"]) else "ruim"


def leituras(dados):
    """Até cinco frases, da mais geral para a mais específica, só com o que os números sustentam."""
    periodo = dados["periodo"]
    metricas = {m["codigo"]: m for m in dados["metricas"] if m.get("total") is not None}
    principal = metricas.get(dados["principal"])
    saida = []
    if not principal or principal["vazia"]:
        return saida
    saida.append({"tom": _tom(principal), "icone": principal["icone"], "texto": _frase_da_metrica(principal, periodo)})

    def base_de(m):
        return max(float(m["total"] or 0), float(m["anterior"] or 0))

    # as outras que mais mudaram, com base suficiente para a porcentagem dizer algo
    outras = [
        m for m in metricas.values()
        if m is not principal and not m["vazia"] and m["variacao"] is not None and abs(m["variacao"]) >= 10
        and (m["formato"] == "dinheiro" or base_de(m) >= MINIMO)
    ]
    outras.sort(key=lambda m: -min(abs(m["variacao"]), 400))
    for lado in ("bom", "ruim"):
        achada = next((m for m in outras if _tom(m) == lado), None)
        if achada:
            saida.append({"tom": lado, "icone": achada["icone"], "texto": _frase_da_metrica(achada, periodo)})

    semana = principal.get("semana")
    if semana and periodo["dias"] >= 28 and sum(semana) and (principal["formato"] == "dinheiro" or sum(semana) >= MINIMO * 4):
        melhor = semana.index(max(semana))
        parte = semana[melhor] * 100 / sum(semana)
        if parte >= 18:  # um dia comum tem 14%: só se fala do que se destaca
            saida.append({"tom": "neutro", "icone": "bi-calendar-week", "texto": f"{principal['rotulo']}: {DIAS_DA_SEMANA_LONGOS[melhor]} concentra {round(parte)}% do período."})

    ranking = principal.get("ranking") or []
    if len(ranking) >= 5 and principal["total"] and not principal.get("ranking_unidade") and (principal["formato"] == "dinheiro" or principal["total"] >= MINIMO * 2):
        tres = sum(item["valor"] for item in ranking[:3])
        parte = tres * 100 / float(principal["total"])
        if 25 <= parte <= 100:
            saida.append({"tom": "neutro", "icone": "bi-trophy", "texto": f"Os três primeiros ({_lista(item['nome'] for item in ranking[:3])}) somam {round(parte)}% de tudo em “{principal['rotulo']}”."})
    return saida[:5]


# ======================================================================
# os endereços
# ======================================================================
def _chave(prefixo, tipo, jan, extra=""):
    return f"lsa:{prefixo}:v1:{tipo.codigo}:{extra}:{jan.codigo}:{jan.de or ''}:{jan.ate or ''}:{timezone.localtime(jan.inicio):%Y%m%d}"


def montar(tipo, jan, usar_cache=True):
    """{"leituras", "quadros", "vazios"} de um assunto no período."""
    chave = _chave("quadros", tipo, jan)
    guardado = cache.get(chave) if usar_cache else None
    if guardado is not None:
        return guardado
    dados = analises.calcular(tipo, jan, usar_cache=usar_cache)
    quadros, vazios, houve_falha = [], [], False
    conta = _Conta(jan)
    for codigo, titulo, sub, fazer in (QUADROS[tipo.codigo](conta) if tipo.codigo in QUADROS else ()):
        try:
            with _ponto_de_retorno():
                quadro = fazer()
        except Exception:  # noqa: BLE001 -- um quadro com defeito não leva os outros
            log.exception("analises: o quadro %s falhou (tipo=%s periodo=%s)", codigo, tipo.codigo, jan.codigo)
            houve_falha = True
            continue
        if quadro is None:
            vazios.append(titulo)
        else:
            quadros.append({"codigo": codigo, "titulo": titulo, "sub": sub, **quadro})
    try:
        frases = leituras(dados)
    except Exception:  # noqa: BLE001 -- as frases são um a mais: os números seguem
        log.exception("analises: as leituras falharam (tipo=%s periodo=%s)", tipo.codigo, jan.codigo)
        frases, houve_falha = [], True
    resposta = {
        "tipo": tipo.codigo, "periodo": dados["periodo"], "leituras": frases, "quadros": quadros, "vazios": vazios,
        "incompleto": houve_falha,
    }
    if usar_cache and not houve_falha:
        cache.set(chave, resposta, CACHE_SEGUNDOS)
    return resposta


def comparar(tipo, jan, ids):
    """Os mesmos números de 2 a 4 itens, métrica por métrica, no mesmo período."""
    dados = [(pk, analises.calcular(tipo, jan, objeto_id=pk)) for pk in ids]
    nomes = nomes_dos_itens(tipo, ids)
    metricas = []
    for posicao, modelo in enumerate(dados[0][1]["metricas"]):
        itens = []
        for pk, resposta in dados:
            m = resposta["metricas"][posicao]
            itens.append({"id": pk, "total": m.get("total"), "anterior": m.get("anterior"), "variacao": m.get("variacao"), "direcao": m.get("direcao"), "serie": m.get("serie"), "vazia": m.get("vazia", True)})
        if all(item["vazia"] for item in itens):
            continue
        # quem vai melhor: só quando existe um lado bom e um único na frente
        melhor = None
        if modelo.get("subir_e_bom") is not None:
            valores = [(item["total"] or 0, item["id"]) for item in itens]
            alvo = (max if modelo["subir_e_bom"] else min)(v for v, _ in valores)
            na_frente = [pk for v, pk in valores if v == alvo]
            melhor = na_frente[0] if len(na_frente) == 1 else None
        metricas.append({
            "codigo": modelo["codigo"], "rotulo": modelo["rotulo"], "icone": modelo["icone"], "formato": modelo["formato"], "ajuda": modelo["ajuda"],
            "melhor": melhor, "itens": itens,
        })
    primeiro = dados[0][1]
    return {
        "tipo": tipo.codigo, "periodo": primeiro["periodo"], "rotulos": primeiro["rotulos"],
        "itens": [{"id": pk, "nome": nomes.get(pk) or f"#{pk}"} for pk in ids], "metricas": metricas,
    }


#: O campo do nome de cada tipo que se compara item a item (e em que ordem a lista abre).
CAMPO_DO_NOME = {
    "brinquedo": "nome_brinquedo", "peca": "nome", "combo": "descricao", "promocao": "descricao", "cupom": "codigo",
    "evento": "titulo", "projeto": "titulo", "cliente": "nome_cliente", "jogo": "nome",
}


def nomes_dos_itens(tipo, ids):
    return dict(tipo.modelo.objects.filter(pk__in=ids).values_list("pk", CAMPO_DO_NOME[tipo.codigo]))


def itens_para_comparar(tipo, busca="", limite=24):
    """A lista de onde se escolhe: os que casam com a busca, em ordem alfabética."""
    campo = CAMPO_DO_NOME[tipo.codigo]
    consulta = tipo.modelo.objects.all()
    for palavra in (busca or "").split()[:6]:
        consulta = consulta.filter(**{f"{campo}__icontains": palavra})
    pares = list(consulta.order_by(campo, "pk").values_list("pk", campo)[:limite + 1])
    return {"itens": [{"id": pk, "nome": nome or f"#{pk}"} for pk, nome in pares[:limite]], "tem_mais": len(pares) > limite}
