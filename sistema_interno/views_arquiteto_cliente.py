"""O CLIENTE E O LUGAR DO PROJETO 3D: buscar quem já está no cadastro, o estado e a cidade (LEIA-ME-V10, seção 202).

O campo da tela é static/interno/arquiteto/campo-cliente.js. A busca de
clientes é a mesma dos orçamentos (`buscar_clientes_orcamento`), com a mesma
permissão; o cadastro novo é o da aba Clientes (`clientes_inner`). Aqui ficam
as cidades e o que o servidor confere ao guardar.
"""

from __future__ import annotations

from django.db.models import Q
from django.http import JsonResponse
from django.urls import reverse
from django.views import View

from core.cidades import cidades_da_uf, procurar
from core.mapa_estados import UFS, uf_de

from .arquiteto import regras
from .busca_local import sem_acento
from .models import Cliente
from .utils import ErroDeFormulario
from .views import GestorInternoRequiredMixin

#: O maior id que cabe na coluna: número maior que isso é endereço mexido à mão, não cliente.
_MAIOR_ID = 2**63 - 1


def dados_do_campo(projeto=None):
    """O que o campo precisa para abrir: os endereços, os 27 estados e quem já está ligado."""
    return {
        "clientes": reverse("buscar_clientes_orcamento"), "cidades": reverse("arquiteto_cidades"), "cadastrar": reverse("clientes_inner"),
        "estados": list(UFS.items()), "tipos": Cliente.Tipo.choices, "ligado": ligado(projeto) if projeto else None,
    }


def ligado(projeto):
    """Quem é o cliente ligado ao projeto, do jeito que a busca entrega; None sem ligação."""
    from . import clientes as svc

    return svc.opcao_de_busca(projeto.cliente) if projeto.cliente_id else None


def por_cliente(projeto, dados):
    """Liga o projeto ao cadastro escolhido na lista; sem escolha, guarda o nome digitado.

    `cliente_id` manda: dois clientes com o mesmo nome não se confundem.
    Sem ele, o nome que é de um só ainda liga sozinho (é o que as abas de
    antes mandam), a não ser que a pessoa tenha pedido para usar o nome sem
    cadastro (`cliente_solto`).
    """
    nome = regras.texto(dados.get("cliente"), 140)
    escolhido = str(dados.get("cliente_id") or "").strip()
    projeto.cliente, projeto.cliente_nome = None, nome
    if escolhido:
        existe = escolhido.isascii() and escolhido.isdigit() and int(escolhido) <= _MAIOR_ID
        cliente = Cliente.objects.filter(pk=int(escolhido)).first() if existe else None
        if cliente is None:
            raise ErroDeFormulario("Este cliente não está mais no cadastro. Escolha outro ou use o nome sem cadastro.", campo="cliente")
        projeto.cliente, projeto.cliente_nome = cliente, cliente.nome_cliente
    elif nome and dados.get("cliente_solto") != "1":
        achados = list(Cliente.objects.filter(nome_cliente__sem_acento=sem_acento(nome))[:2])
        if len(achados) == 1:
            projeto.cliente = achados[0]


def por_lugar(projeto, dados):
    """A cidade (ou o endereço) e o estado. O estado vale pela sigla ou pelo nome; o que não existe volta com aviso."""
    projeto.local = regras.texto(dados.get("local"), 200)
    if "uf" in dados:
        digitado = regras.texto(dados.get("uf"), 40)
        projeto.uf = uf_de(digitado)
        if digitado and not projeto.uf:
            raise ErroDeFormulario(f"“{digitado}” não é um estado. Escolha pela lista (ex.: SP ou São Paulo).", campo="uf")
        if not digitado:
            # "Campinas - SP" escrito inteiro na cidade: cada parte vai para o seu campo
            projeto.local, projeto.uf = projeto.cidade_e_uf


def filtro_da_busca(q):
    """A busca da lista de projetos: nome, cliente, cidade e estado, sem acento e em qualquer ordem."""
    def casa(pedaco):
        limpo = sem_acento(pedaco)
        filtro = (
            Q(nome__sem_acento__contains=limpo) | Q(cliente_nome__sem_acento__contains=limpo)
            | Q(cliente__nome_cliente__sem_acento__contains=limpo) | Q(local__sem_acento__contains=limpo)
        )
        uf = uf_de(pedaco)
        return filtro | Q(uf=uf) if uf else filtro

    filtro, todas = casa(q), Q()
    for palavra in q.split()[:6]:
        todas &= casa(palavra)
    return filtro | todas


class CidadesArquitetoView(GestorInternoRequiredMixin, View):
    """?uf=SP: as cidades do estado. ?q=campi: as cidades do país com esse nome, cada uma com o seu estado."""

    def get(self, request):
        uf = uf_de(request.GET.get("uf"))
        cidades = [[nome, uf] for nome in cidades_da_uf(uf)] if uf else procurar((request.GET.get("q") or "")[:80])
        resposta = JsonResponse({"status": "sucesso", "cidades": cidades})
        resposta["Cache-Control"] = "private, max-age=86400"
        return resposta
