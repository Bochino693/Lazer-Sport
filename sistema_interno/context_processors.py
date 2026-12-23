"""O que toda página do painel recebe sem pedir.

Antes este arquivo contava vendas, pedidos, manutenções e produção com
regras escritas aqui dentro, e a home recontava estoque crítico com outra
regra. Agora quem sabe o que é pendência é `avisos.py`, e aqui só se
traduz aquilo para o que os templates usam.

Os `count_*` continuam existindo porque as bolinhas do menu lateral são
montadas com eles em base_inner.html — e o painel /adm também usa
count_manutencao. São derivados dos MESMOS avisos, e não de consultas
próprias: enquanto forem a mesma conta, o número na bolinha e o número na
central não podem divergir.

POR QUE TUDO É PREGUIÇOSO. Este é um context processor global: roda em
toda página do site, não só no painel. A versão antiga disparava quatro
COUNT para qualquer usuário da equipe navegando na loja, e a central de
avisos precisa de mais. Embrulhado em SimpleLazyObject, nada é consultado
enquanto o template não pedir o valor — e a loja nunca pede. O cálculo em
si acontece uma vez só por requisição, por mais chaves que sejam lidas.
"""

import hashlib

from django.conf import settings
from django.core.cache import cache
from django.utils.functional import SimpleLazyObject

from .avisos import coletar
from .permissoes import capacidades, faz_parte_da_equipe
from .pulso import agora as pulso_agora

#: Estado de quem não é da equipe. O template nunca encontra variável
#: faltando, e nenhuma consulta é feita para chegar aqui.
VAZIO = {
    "avisos": [],
    "avisos_urgentes": 0,
    "total_avisos": 0,
    "count_vendas": 0,
    "count_pedidos": 0,
    "count_manutencao": 0,
    "count_producao": 0,
    "count_orcamentos": 0,
    "count_ordens_servico": 0,
    "count_clientes_incompletos": 0,
    "eh_gestor_interno": False,
    "permissoes_interno": {},
}


def _apurar(usuario):
    """Roda as consultas e monta tudo que os templates podem pedir."""
    avisos = coletar(usuario)
    por_chave = {aviso.chave: aviso.quantidade for aviso in avisos}
    orcamentos_notificados = frozenset().union(*(
        aviso.orcamentos for aviso in avisos if aviso.orcamentos
    ))
    sem_orcamento = [aviso for aviso in avisos if not aviso.orcamentos]
    orcamentos_urgentes = frozenset().union(*(
        aviso.orcamentos
        for aviso in avisos
        if aviso.orcamentos and aviso.urgente
    ))

    return {
        "avisos": avisos,
        # Uma negociação conta uma vez. Validade, resposta, atividade e
        # versões continuam explicadas em linhas separadas na central, mas
        # não podem fazer a mesma proposta ocupar duas bolinhas no sino.
        "avisos_urgentes": (
            len(orcamentos_urgentes)
            + sum(a.quantidade for a in sem_orcamento if a.urgente)
        ),
        "total_avisos": (
            len(orcamentos_notificados)
            + sum(a.quantidade for a in sem_orcamento)
        ),

        # As bolinhas do menu. Em Orçamentos, o número é a fila comercial
        # ainda não finalizada, e não somente os casos vencidos, próximos
        # do vencimento ou alterados por um colega. Aprovação, recusa,
        # expiração e versões substituídas saem dessa fila.
        "count_vendas": por_chave.get("vendas", 0),
        "count_pedidos": por_chave.get("pedidos", 0),
        "count_manutencao": por_chave.get("manutencoes", 0),
        "count_producao": por_chave.get("producao", 0),
        "count_orcamentos": por_chave.get("orcamentos_em_aberto", 0),
        "count_ordens_servico": por_chave.get("ordens_servico", 0),
        "count_clientes_incompletos": por_chave.get("clientes_incompletos", 0),
    }


def _apurar_com_cache(usuario, versao_atividade=None):
    """Reaproveita os contadores durante a troca rápida entre telas.

    A central custa vários COUNT no banco remoto e antes repetia todos em
    cada clique do menu. Um intervalo curto mantém o aviso operacional vivo,
    mas faz uma sequência Clientes → Orçamentos → Produção pagar a conta uma
    vez só.

    QUEM DECIDE SE O GUARDADO AINDA VALE É O BANCO, e não o relógio. A
    chave carrega o pulso -- um resumo de tudo que o sino conta, lido do
    único lugar que todos os workers enxergam igual. Enquanto ninguém
    mexer em nada, a chave é a mesma e o cache responde. Assim que
    QUALQUER pessoa cadastrar, alterar ou apagar qualquer coisa, a chave
    muda para todo mundo ao mesmo tempo, e o próximo pulso de cada painel
    aberto já traz o número novo. Ver `pulso.py`.

    O prazo continua existindo, mas mudou de papel: era ele que decidia a
    frescura -- e por isso o aviso de um colega demorava até 45 segundos
    para aparecer, no worker de cada um. Agora ele só impede que uma
    fotografia velha ocupe memória para sempre.
    """
    try:
        ttl = max(5, int(getattr(settings, "INTERNO_AVISOS_CACHE_TTL", 20)))
    except (TypeError, ValueError):
        ttl = 20

    chave = _chave_avisos(usuario, versao_atividade)
    apurado = cache.get(chave)
    if apurado is None:
        apurado = _apurar(usuario)
        cache.set(chave, apurado, ttl)
    return apurado


def invalidar_avisos(usuario, versao_atividade=None):
    """Faz qualquer variante do cache refletir uma ação operacional.

    A geração entra em todas as chaves do usuário. Só apagar a chave base
    deixava viva a variante usada pelo endpoint em tempo real.
    """
    if getattr(usuario, "pk", None):
        chave = _chave_geracao(usuario)
        try:
            cache.incr(chave)
        except ValueError:
            cache.set(chave, 1, None)


def _chave_avisos(usuario, versao_atividade=None):
    # O instante de criação diferencia uma conta real de outra que reutilize
    # o mesmo id após limpeza/importação do banco — e também impede que o
    # cache local sobreviva entre casos isolados da suíte de testes.
    criado = getattr(usuario, "date_joined", None)
    versao = int(criado.timestamp() * 1_000_000) if criado else 0
    atividade = ""
    if versao_atividade is not None:
        # A revisão combina atividade comercial e estado das O.S. Hash
        # curto mantém a chave válida em qualquer backend de cache.
        token = hashlib.sha1(
            str(versao_atividade).encode("utf-8")
        ).hexdigest()[:16]
        atividade = f":a{token}"
    geracao = cache.get(_chave_geracao(usuario), 0) or 0
    # O PULSO ENTRA NA CHAVE DE TODA VARIANTE.
    #
    # `geracao` é por usuário e vive na memória de UM worker: só limpava o
    # cache de quem gravou, e só no processo que atendeu a gravação. Ela
    # fica -- resolve o caso de quem acabou de salvar e recarrega na hora
    # --, mas quem garante que os colegas vejam é o pulso, que vem do
    # banco e vale para todos.
    return (
        f"interno:avisos:v5:{usuario.pk}:{versao}:"
        f"g{geracao}:p{pulso_agora()}{atividade}"
    )


def _chave_geracao(usuario):
    return f"interno:avisos:geracao:{usuario.pk}"


def fab_counts(request):
    """Avisos do painel + as contagens que os menus usam."""
    usuario = getattr(request, "user", None)

    if usuario is None or not usuario.is_authenticated:
        return dict(VAZIO)

    if not faz_parte_da_equipe(usuario):
        return dict(VAZIO)

    acesso = capacidades(usuario)

    # Um único cálculo compartilhado por todas as chaves: o SimpleLazyObject
    # de fora memoriza o resultado, e os de dentro apenas leem dele.
    # A MESMA CHAVE DO ENDEREÇO DE AVISOS, e não uma variante só do HTML.
    #
    # A página era desenhada com uma chave e atualizada com outra: duas
    # fotografias independentes do mesmo número, cada uma com o seu prazo.
    # Hoje as bolinhas do painel são preenchidas pelo JavaScript e a
    # diferença não aparecia ali, mas continuava de pé para qualquer tela
    # que imprimisse o número direto. Agora as duas entradas nascem do
    # mesmo pulso e não têm como divergir.
    apurado = SimpleLazyObject(lambda: _apurar_com_cache(usuario))

    def campo(chave):
        return SimpleLazyObject(lambda: apurado[chave])

    contexto = {
        chave: campo(chave)
        for chave in (
            "avisos",
            "avisos_urgentes",
            "total_avisos",
            "count_vendas",
            "count_pedidos",
            "count_manutencao",
            "count_producao",
            "count_orcamentos",
            "count_ordens_servico",
            "count_clientes_incompletos",
        )
    }
    contexto["eh_gestor_interno"] = acesso["gestao"]
    contexto["permissoes_interno"] = acesso
    # o menu lateral e os atalhos do topo, por função (seção 114)
    from .menu import apps_do_usuario, menu_do_usuario

    # o quadro dos aplicativos, em cima das funções (seção 193)
    contexto["apps_do_menu"] = SimpleLazyObject(lambda: apps_do_usuario(acesso))
    contexto["menu_funcoes"] = menu = SimpleLazyObject(lambda: menu_do_usuario(acesso))
    # os botões do topo: as funções e a Administração (Minha área fica só na lateral)
    contexto["atalhos_no_topo"] = SimpleLazyObject(lambda: [grupo for grupo in menu if grupo.no_topo])
    if acesso.get("usuarios"):
        # o menu "Pessoas" dividido por função (só o superusuário; a conta
        # só acontece se o menu for desenhado)
        from .permissoes import resumo_de_usuarios

        contexto["usuarios_por_funcao"] = SimpleLazyObject(resumo_de_usuarios)
    # O freio de mão da banda, lido pelo JavaScript do painel a partir do
    # corpo da página. Ver `ECONOMIA_DE_DADOS` em settings.
    contexto["economia_de_dados"] = getattr(settings, "ECONOMIA_DE_DADOS", True)
    return contexto
