"""O ORÇAMENTO QUE SAI DE UM PROJETO 3D (LEIA-ME-V10, seção 204).

O projeto (ou uma opção guardada para o cliente) vira um RASCUNHO igual ao da
tela de orçamentos: a máquina do catálogo com a quantidade e o preço do
cadastro, e cada estrutura sob medida com nome, medida e o que vai dentro.

VALOR NÃO SE INVENTA. O que é sob medida, e a máquina que está "sob consulta",
entram em 0,00 com a marca `falta_valor`: a janela abre com o campo vazio, a
lista avisa e a proposta não sai para o cliente até alguém preencher. Quando a
equipe salva a janela, os valores passam a ser os que ela escreveu e a marca
sai (0,00 digitado por ela é cortesia, como em qualquer proposta).
"""

from __future__ import annotations

from decimal import Decimal

from django.db.models import F
from django.urls import reverse
from django.utils import timezone

from core.objetos_3d import tabela_pronta

from .arquiteto import orcar
from .models import AvaliacaoBlocoOrcamento, Brinquedos, ItemOrcamento, Orcamento, OrcamentoDoProjeto
from .permissoes import capacidades, limitar_orcamentos, origem_padrao_orcamento
from .utils import ErroDeFormulario

ZERO = Decimal("0.00")
#: O que a tela precisa de cada ligação, numa consulta só (sem os documentos do 3D).
CAMPOS = (
    "orcamento_id", "nome", "de_opcao", "falta_valor", "opcao_id", "projeto_id", "projeto__codigo", "projeto__passeio_ligado",
    "projeto__link_das_opcoes__codigo", "projeto__link_das_opcoes__ligado", "opcao__no_link__nome",
)


def _dinheiro(valor):
    return "R$ " + f"{Decimal(valor):,.2f}".replace(",", "_").replace(".", ",").replace("_", ".")


def janela_do(orcamento_id):
    """O endereço que abre este orçamento na janela de editar."""
    return f"{reverse('orcamentos_inner', urlconf='sistema_interno.urls')}?q={orcamento_id}&editar={orcamento_id}"


# ======================================================================
# A LIGAÇÃO, PARA AS TELAS DE ORÇAMENTO
# ======================================================================
def _publico(v):
    """O 3D que o cliente pode abrir hoje: o da opção mandada, ou o passeio do projeto. "" sem link ligado."""
    from .views_arquiteto import _endereco_do_site

    if v["de_opcao"]:
        if v["opcao_id"] and v["projeto__link_das_opcoes__ligado"] and v["opcao__no_link__nome"]:
            return f"{_endereco_do_site()}/opcoes/{v['projeto__link_das_opcoes__codigo']}/#ver-opcao-{v['opcao_id']}"
        return ""
    return f"{_endereco_do_site()}/passeio/{v['projeto__codigo']}/" if v["projeto_id"] and v["projeto__passeio_ligado"] else ""


def _editor(v):
    if not v["projeto_id"]:
        return ""
    url = reverse("arquiteto_projeto", args=[v["projeto_id"]], urlconf="sistema_interno.urls")
    return f"{url}?opcao={v['opcao_id']}" if v["opcao_id"] else url


def com_ligacoes(consulta):
    """A ligação junto da própria consulta da lista: a tela de orçamentos não paga outra ida ao banco (seção 209)."""
    return consulta.annotate(**{f"lig_{c}": F(f"do_projeto__{c}") for c in CAMPOS}) if tabela_pronta(OrcamentoDoProjeto) else consulta


def por_ligacoes(orcamentos):
    """Marca em cada orçamento da página de que projeto ele saiu: do que veio em `com_ligacoes`, ou com uma consulta para todos."""
    if orcamentos and all("lig_orcamento_id" in o.__dict__ for o in orcamentos):
        for o in orcamentos:
            o.ligacao_do_projeto = {c: getattr(o, f"lig_{c}") for c in CAMPOS} if o.lig_orcamento_id else None
            o.itens_sem_valor = itens_sem_valor(o)
        return
    achados = {}
    if orcamentos and tabela_pronta(OrcamentoDoProjeto):
        achados = {v["orcamento_id"]: v for v in OrcamentoDoProjeto.objects.filter(orcamento_id__in=[o.pk for o in orcamentos]).values(*CAMPOS)}
    for o in orcamentos:
        o.ligacao_do_projeto = achados.get(o.pk)
        o.itens_sem_valor = itens_sem_valor(o)


def _ligacao(orcamento):
    if not orcamento.pk:
        return None
    if not hasattr(orcamento, "ligacao_do_projeto"):
        orcamento.ligacao_do_projeto = OrcamentoDoProjeto.objects.filter(orcamento_id=orcamento.pk).values(*CAMPOS).first() if tabela_pronta(OrcamentoDoProjeto) else None
    return orcamento.ligacao_do_projeto


def sem_valor(orcamento, item):
    """A linha que nasceu sem preço e ninguém preencheu ainda."""
    ligacao = _ligacao(orcamento)
    return bool(ligacao and ligacao["falta_valor"] and orcamento.status == Orcamento.Status.RASCUNHO and not item.valor_unitario)


def itens_sem_valor(orcamento):
    """Quantas linhas esperam o valor. Só o rascunho que veio de projeto pode ter."""
    if orcamento.status != Orcamento.Status.RASCUNHO or not _ligacao(orcamento):
        return 0
    return sum(sem_valor(orcamento, item) for item in orcamento.itens.all())


def para_a_janela(orcamento):
    """O cartão do projeto na janela do orçamento; None na proposta que não veio de projeto."""
    ligacao = _ligacao(orcamento)
    if not ligacao:
        return None
    return {"nome": ligacao["nome"], "opcao": ligacao["de_opcao"], "editor": _editor(ligacao), "publico": _publico(ligacao), "faltam": itens_sem_valor(orcamento)}


def para_o_cliente(orcamento):
    """O 3D do espaço na página da proposta e na mensagem: só o que já está com o link ligado."""
    ligacao = _ligacao(orcamento)
    return _publico(ligacao) if ligacao else ""


def exigir_valores(orcamento):
    """Proposta com valor por preencher não sai, não vai para negociação e não é aprovada."""
    faltam = itens_sem_valor(orcamento)
    if faltam:
        raise ErroDeFormulario(
            f"Este orçamento veio de um projeto 3D e {'um item ainda está' if faltam == 1 else f'{faltam} itens ainda estão'} sem valor. Abra o orçamento, preencha e salve.",
            titulo="Falta preencher o valor", acao={"rotulo": "Preencher agora", "url": janela_do(orcamento.pk)},
        )


def valores_conferidos(orcamento):
    """A equipe salvou a janela: daqui em diante os valores são os que ela escreveu."""
    if tabela_pronta(OrcamentoDoProjeto):
        OrcamentoDoProjeto.objects.filter(orcamento_id=orcamento.pk, falta_valor=True).update(falta_valor=False, atualizado=timezone.now())


def herdar(anterior, nova):
    """A versão nova da proposta continua ligada ao mesmo projeto."""
    if not tabela_pronta(OrcamentoDoProjeto):
        return
    v = OrcamentoDoProjeto.objects.filter(orcamento_id=anterior.pk).first()
    if v:
        OrcamentoDoProjeto.objects.create(projeto_id=v.projeto_id, opcao_id=v.opcao_id, nome=v.nome, de_opcao=v.de_opcao, orcamento=nova, falta_valor=v.falta_valor, criado_por_id=v.criado_por_id)


# ======================================================================
# DO LADO DO PROJETO
# ======================================================================
def existentes(projeto_id, user):
    """Os orçamentos que já saíram deste projeto, do mais novo para o mais antigo (a versão substituída fica na história da nova)."""
    if not tabela_pronta(OrcamentoDoProjeto):
        return []
    ligacoes = list(OrcamentoDoProjeto.objects.filter(projeto_id=projeto_id).exclude(orcamento__status=Orcamento.Status.SUBSTITUIDO).values(*CAMPOS))
    if not ligacoes:
        return []
    meus = {o.pk: o for o in limitar_orcamentos(user, Orcamento.objects.filter(pk__in=[v["orcamento_id"] for v in ligacoes])).prefetch_related("itens")}
    lista = []
    for v in ligacoes:
        o = meus.get(v["orcamento_id"])
        dados = {"id": v["orcamento_id"], "nome": v["nome"], "opcao": v["opcao_id"], "de_opcao": v["de_opcao"]}
        if o is None:  # é de outro vendedor: existe, mas não abre aqui
            lista.append({**dados, "situacao": "Feito por outro vendedor", "total": "", "faltam": 0, "em": "", "url": ""})
            continue
        o.ligacao_do_projeto = v
        lista.append({
            **dados, "situacao": o.get_status_display(), "total": _dinheiro(o.total), "faltam": itens_sem_valor(o),
            "em": timezone.localtime(o.criacao).strftime("%d/%m/%Y") if o.criacao else "", "url": janela_do(o.pk),
        })
    return lista


def com_preco(linhas):
    """Junta a cada linha o brinquedo do cadastro e o preço dele: o mesmo que a tela de orçamento sugere (sem sistema de ficha)."""
    brinquedos = Brinquedos.objects.in_bulk({q["ref"] for q in linhas if q["ref"]})
    for q in linhas:
        q["brinquedo"] = brinquedos.get(q["ref"])
        # o preço zerado no cadastro é preço que ninguém pôs, não brinde
        q["valor"] = (q["brinquedo"].valor_brinquedo or None) if q["brinquedo"] else None
    return linhas


def linha_json(q):
    return {
        "chave": q["chave"], "grupo": q["grupo"], "nome": q["nome"], "medida": q["medida"], "qtd": q["qtd"], "adesivo": q["adesivo"], "marcada": q["marcada"],
        "dentro": [f"{i['qtd']} × {i['nome']}" if i["qtd"] > 1 else i["nome"] for i in q["dentro"]], "valor": _dinheiro(q["valor"]) if q["valor"] is not None else "",
    }


def criar(user, projeto, doc, linhas, *, nome, opcao=None):
    """Grava o rascunho, os itens, os dois blocos pendentes e a ligação. Quem chama já conferiu a permissão e a repetição."""
    if not linhas:
        raise ErroDeFormulario("Marque pelo menos um item para o orçamento.")
    if len(linhas) > orcar.MAX_LINHAS:
        raise ErroDeFormulario(f"Um orçamento aceita no máximo {orcar.MAX_LINHAS} itens. Desmarque alguns.")
    if not capacidades(user)["orcamentos_criar"]:
        raise ErroDeFormulario("Criar orçamento cabe ao Comercial.")
    from .clientes import opcao_de_busca

    cadastro = opcao_de_busca(projeto.cliente) if projeto.cliente_id else {}
    orcamento = Orcamento.objects.create(
        cliente=projeto.cliente, nome_cliente=(projeto.cliente_texto or "")[:120], whatsapp_cliente=(cadastro.get("whatsapp") or "")[:24], email_cliente=cadastro.get("email") or "",
        status=Orcamento.Status.RASCUNHO, origem=origem_padrao_orcamento(user), validade=Orcamento.validade_padrao(), responsavel=user, observacoes=orcar.observacoes(nome if opcao else "", doc, linhas),
    )
    ItemOrcamento.objects.bulk_create([
        ItemOrcamento(orcamento=orcamento, descricao=orcar.descricao(q), brinquedo=q["brinquedo"], quantidade=q["qtd"], valor_unitario=q["valor"] if q["valor"] is not None else ZERO) for q in linhas
    ])
    AvaliacaoBlocoOrcamento.objects.bulk_create([AvaliacaoBlocoOrcamento(orcamento=orcamento, bloco=b, status=AvaliacaoBlocoOrcamento.Status.PENDENTE) for b in AvaliacaoBlocoOrcamento.Bloco.values])
    OrcamentoDoProjeto.objects.create(projeto=projeto, opcao=opcao, nome=nome[:140], de_opcao=bool(opcao), orcamento=orcamento, falta_valor=any(q["valor"] is None for q in linhas), criado_por=user)
    return orcamento


__all__ = [
    "com_ligacoes", "com_preco", "criar", "existentes", "exigir_valores", "herdar", "itens_sem_valor", "janela_do", "linha_json", "para_a_janela", "para_o_cliente",
    "por_ligacoes", "sem_valor", "valores_conferidos",
]
