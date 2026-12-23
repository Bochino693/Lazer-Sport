"""A tela Estatísticas: todos os assuntos num lugar só (LEIA-ME-V10, seção 194).

"Tudo em paralelo" põe o número principal de cada assunto lado a lado, no mesmo
período e no mesmo eixo de tempo; tocar num deles abre o assunto inteiro, com o
painel de sempre e os quadros de core/analises_quadros.py.

CADA UM VÊ O QUE JÁ ABRE. Os assuntos saem de core/analises_tipos.py, com as
funções de cada tela: quem não abre Pedidos não vê o assunto, nem na lista, nem
pelo endereço (a tela volta para o começo, e o JSON responde 403 sozinho).
"""

from __future__ import annotations

from django.shortcuts import redirect, render
from django.urls import reverse

from core.analises_tipos import tipo as tipo_por_codigo

from .permissoes import tem_funcao
from .views import InternoRequiredMixin

#: (código do tipo, nome curto, ícone, o título, a tela do assunto, o nome dela), em grupos.
GRUPOS = (
    ("Dinheiro", (
        ("venda", "Vendas", "bi-cash-coin", "Como estão as vendas", "vendas_metricas_inner", "Métricas de venda"),
        ("cliente", "Orçamentos", "bi-file-earmark-text-fill", "Como estão os clientes e orçamentos", "orcamentos_inner", "Orçamentos"),
        ("pedido", "Pedidos do site", "bi-box2-heart-fill", "Como estão os pedidos da loja", "pedidos_inner", "Pedidos"),
    )),
    ("Fábrica", (
        ("producao", "Produção", "bi-hammer", "Como está a produção", "lista_montagem", "Lista de montagem"),
        ("estoque", "Estoque", "bi-box-seam-fill", "Como está o estoque", "dashboard_estoque", "Reposição e itens de maior valor"),
        ("servico", "Serviços", "bi-clipboard2-check-fill", "Como estão as Ordens de Serviço", "ordens_servico_inner", "Ordens de Serviço"),
        ("manutencao", "Manutenções", "bi-wrench-adjustable-circle-fill", "Como estão as manutenções", "manutencao_inner", "Manutenções"),
    )),
    ("Catálogo", (
        ("brinquedo", "Brinquedos", "bi-joystick", "Como estão os brinquedos", "dashboards", "Cliques desde o começo do site"),
        ("peca", "Peças", "bi-wrench-adjustable", "Como estão as peças de reposição", "pecas_admin", "Peças de reposição"),
        ("combo", "Combos", "bi-boxes", "Como estão os combos", "combos_admin", "Combos"),
        ("promocao", "Promoções", "bi-tags-fill", "Como estão as promoções", "promocoes_admin", "Promoções"),
        ("cupom", "Cupons", "bi-ticket-perforated-fill", "Como estão os cupons", "cupons_admin", "Cupons"),
        ("evento", "Eventos", "bi-calendar2-event-fill", "Como estão os eventos", "eventos_admin", "Eventos"),
        ("projeto", "Espaços 3D", "bi-badge-3d-fill", "Como estão os projetos", "projetos_admin", "Projetos"),
    )),
    ("Pessoas", (
        ("usuario", "Contas", "bi-people-fill", "Como estão as contas", "clients", "Contas de clientes"),
        ("jogo", "Jogos", "bi-controller", "Como estão os jogos", "jogos_inner", "Jogos do portal"),
    )),
)


def pode_ver(user, tipo):
    """A mesma pergunta de core.views_analises._JsonDaEquipe.autorizar."""
    if tipo is None or (tipo.somente_super and not user.is_superuser):
        return False
    return not tipo.funcoes or tem_funcao(user, *tipo.funcoes)


def assuntos_de(user):
    """[{"grupo", "assuntos": [...]}] só com o que a pessoa abre."""
    grupos = []
    for nome, linhas in GRUPOS:
        assuntos = [
            {"codigo": codigo, "nome": curto, "icone": icone, "titulo": titulo, "tela": reverse(rota), "tela_nome": tela_nome, "url": reverse("analises_json", args=[codigo])}
            for codigo, curto, icone, titulo, rota, tela_nome in linhas
            if pode_ver(user, tipo_por_codigo(codigo))
        ]
        if assuntos:
            grupos.append({"grupo": nome, "assuntos": assuntos})
    return grupos


class EstatisticasView(InternoRequiredMixin):
    http_method_names = ["get"]

    def get(self, request):
        grupos = assuntos_de(request.user)
        todos = {a["codigo"]: a for grupo in grupos for a in grupo["assuntos"]}
        if not todos:
            return redirect(self.destino_do_usuario(request.user))
        pedido = (request.GET.get("assunto") or "").strip().lower()
        if pedido and pedido not in todos:
            return redirect("estatisticas")
        if not pedido and len(todos) == 1:
            # um assunto só (quem vende): não há o que pôr em paralelo, abre direto nele
            pedido = next(iter(todos))
        return render(request, "estatisticas_inner.html", {"grupos": grupos, "assunto": todos.get(pedido), "quantos": len(todos)})
