"""Painel interno (interno.lazersport.com).

O foco deste módulo é o estoque de materiais: o que existe, onde está
guardado, quanto foi pago e quem mexeu.
"""

from decimal import Decimal

from django.contrib import messages
from django.contrib.auth import authenticate, login, logout, update_session_auth_hash
from django.contrib.auth.models import User
from django.core.exceptions import ValidationError
from django.core.paginator import Paginator
from django.core.validators import validate_email
from django.db import IntegrityError, transaction
from django.db.models import Count, DecimalField, F, OuterRef, ProtectedError, Q, Subquery, Sum, Value
from django.db.models.functions import Coalesce
from django.http import JsonResponse
from django.shortcuts import get_object_or_404, redirect, render
from django.urls import reverse
from django.utils import timezone
from django.views.generic import View

from core.models import Manutencao, Pedido, Venda
from core.utils import FreteCalculoError, calcular_frete_detalhado

from . import clientes as svc_clientes

from .models import (
    CentralPedidos,
    CentralVendas,
    Cliente,
    EstoqueMaterial,
    Fornecedor,
    Gerente,
    Material,
    MovimentoEstoque,
    Orcamento,
    OrdemServico,
    OrdemProducao,
    TipoMaterial,
)
from .context_processors import invalidar_avisos
from .permissoes import (
    AMBULANTE,
    CRIACAO,
    FINANCEIRO,
    GESTAO,
    PRODUCAO,
    VENDAS,
    capacidades,
    faz_parte_da_equipe,
    tem_funcao,
)
from .exclusoes import forcando, pode_excluir, remover
from .utils import (
    ErroDeFormulario,
    data,
    decimal_br,
    exigir_confirmacao_exclusao,
    inteiro,
    pede_json,
    texto,
)


ZERO = Value(Decimal("0.00"), output_field=DecimalField(max_digits=14, decimal_places=2))

# quantidade * preço pago: o total investido no que está guardado.
VALOR_EM_ESTOQUE = Coalesce(
    Sum(
        F("saldo_valor"),
        output_field=DecimalField(max_digits=14, decimal_places=2),
    ),
    ZERO,
)


# O que cada compra somou ao estoque: o total gravado no movimento (exato,
# mesmo com o unitário arredondado em 2 casas -- a nota de parafuso a
# R$ 0,034) e, no histórico antigo sem ele, quantidade x unitário.
VALOR_DA_COMPRA = Coalesce(
    F("variacao_valor"),
    F("quantidade") * F("valor_unitario"),
    output_field=DecimalField(max_digits=22, decimal_places=2),
)


#: Marca na sessão de quem chegou pelo link de baixar o Gerador SEM estar
#: logado (views_licencas.GeradorBaixarInnerView): depois de entrar, o
#: login leva para a tela das licenças, onde está o botão, e não para a
#: home. É só essa tela -- não é um "next" livre, que abriria redirecionamento.
SESSAO_QUER_O_GERADOR = "interno_quer_o_gerador"


class InternoRequiredMixin(View):
    """Só entra pelo subdomínio interno e só com conta de equipe."""

    funcoes_necessarias = ()

    @staticmethod
    def destino_do_usuario(user):
        acesso = capacidades(user)
        if acesso["gestao"]:
            return "home_inner"
        if acesso["financeiro"]:
            return "financeiro_inner"
        if acesso["vendas"]:
            return "orcamentos_inner"
        if acesso["ambulante"]:
            return "orcamentos_inner"
        if acesso["producao"]:
            return "minha_producao"
        if acesso["criacao"]:
            return "brinquedos_admin"
        return "login_inner"

    def dispatch(self, request, *args, **kwargs):
        # A flag vem do SubdomainURLMiddleware. Antes a checagem era
        # feita de novo aqui com startswith('interno.'), o que duplicava
        # a regra e deixava de fora qualquer host alternativo.
        if not getattr(request, "is_interno", False):
            return redirect("/")

        if not request.user.is_authenticated:
            return redirect("login_inner")

        if not faz_parte_da_equipe(request.user):
            return redirect("login_inner")

        if self.funcoes_necessarias and not tem_funcao(
            request.user, *self.funcoes_necessarias
        ):
            return redirect(self.destino_do_usuario(request.user))

        return super().dispatch(request, *args, **kwargs)


def eh_gestor_interno(user):
    """Compatibilidade dos templates antigos com a função Gestão."""
    return tem_funcao(user, GESTAO)


class GestorInternoRequiredMixin(InternoRequiredMixin):
    """Compatibilidade: telas comerciais aceitam a equipe de propostas."""

    funcoes_necessarias = (VENDAS, AMBULANTE, GESTAO)


class OrcamentoInternoRequiredMixin(InternoRequiredMixin):
    """A proposta reúne Comercial e Financeiro sem abrir todo o CRM."""

    funcoes_necessarias = (VENDAS, AMBULANTE, FINANCEIRO, GESTAO)


class FinanceiroInternoRequiredMixin(InternoRequiredMixin):
    funcoes_necessarias = (FINANCEIRO, GESTAO)


class ProducaoInternoRequiredMixin(InternoRequiredMixin):
    funcoes_necessarias = (PRODUCAO,)


class EstoqueInternoRequiredMixin(InternoRequiredMixin):
    funcoes_necessarias = (PRODUCAO, GESTAO)


class ManutencaoInternoRequiredMixin(InternoRequiredMixin):
    funcoes_necessarias = (PRODUCAO, GESTAO)


class OrdemServicoInternoRequiredMixin(InternoRequiredMixin):
    funcoes_necessarias = (PRODUCAO, FINANCEIRO, GESTAO)


class CriacaoInternoRequiredMixin(InternoRequiredMixin):
    funcoes_necessarias = (CRIACAO,)


class SuperusuarioInternoRequiredMixin(InternoRequiredMixin):
    """Delegar acesso altera segurança da empresa: somente o super."""

    def dispatch(self, request, *args, **kwargs):
        if (
            getattr(request, "is_interno", False)
            and request.user.is_authenticated
            and faz_parte_da_equipe(request.user)
            and not request.user.is_superuser
        ):
            return redirect(self.destino_do_usuario(request.user))
        return super().dispatch(request, *args, **kwargs)



class RespostaJSONMixin:
    """Erro de validação volta pro modal em vez de recarregar a página."""

    rota_padrao = "stock"

    def erro(self, request, mensagem, /, status=400, *, titulo="", campo="", acao=None, **extras):
        # Ação declarada em ACOES_SEM_TRANSACAO não abriu transação, então
        # não tem nada para desfazer -- e marcar rollback aqui derrubaria
        # a transação de quem chamou (em teste, a do próprio TestCase),
        # impedindo qualquer consulta seguinte.
        if not getattr(self, "_acao_sem_transacao", False):
            transaction.set_rollback(True)

        if pede_json(request):
            # A JANELA DO ERRO (seção 123): `msg` continua sendo o texto de
            # sempre; `titulo`, `campo` e `acao` vão quando a ação os tem.
            corpo = {"status": "erro", "msg": mensagem}
            if titulo:
                corpo["titulo"] = titulo
            if campo:
                corpo["campo"] = campo
            if acao:
                corpo["acao"] = acao
            for chave, valor in extras.items():
                if chave not in self.CAMPOS_RESERVADOS:
                    corpo[chave] = valor
            return JsonResponse(corpo, status=status)
        # O envio comum (formulário sem fetch) volta para a lista com o
        # motivo num toast -- antes voltava calado, e "não aconteceu nada"
        # parecia "deu certo". Ver core/ls_aviso.py.
        messages.error(request, mensagem, extra_tags=f"titulo:{titulo}" if titulo else "")
        return redirect(self.rota_padrao)

    #: Chaves que a resposta usa para dizer se deu certo. Nenhum extra
    #: pode ocupá-las -- ver `sucesso`.
    CAMPOS_RESERVADOS = ("status", "msg")

    def sucesso(self, request, mensagem, /, **extras):
        """Resposta de sucesso, com os dados extras que a tela pediu.

        A BARRA NA ASSINATURA NÃO É ENFEITE. Sem ela, um extra chamado
        `mensagem` -- nome óbvio para "o texto que vai ao cliente" -- não
        cai em `**extras`: colide com este parâmetro e a ação estoura com
        TypeError. Posicional-só, qualquer nome de extra é aceito.

        OS EXTRAS NÃO PODEM SOBRESCREVER `status` E `msg`.

        Isto já custou caro uma vez: a ação de enviar orçamento passava
        `status=orcamento.status` como extra, o dicionário final saía com
        `"status": "rascunho"` no lugar de `"sucesso"`, e o JavaScript --
        que confere `json.status !== "sucesso"` -- tratava um envio bem
        sucedido como falha. O link da proposta nunca aparecia na tela e a
        mensagem de sucesso ia parar na tarja vermelha de erro.

        O acidente é silencioso porque o servidor responde 200 e o teste
        de servidor passa. Por isso a proteção mora aqui, e não na
        lembrança de quem escreve a próxima ação: extra com nome
        reservado é renomeado, e quem lê a resposta continua achando o
        valor -- só que em outra chave.
        """
        invalidar_avisos(getattr(request, "user", None))

        if not pede_json(request):
            # O mesmo recado do JSON, como toast na tela de volta.
            messages.success(request, mensagem)
            return redirect(self.rota_padrao)

        corpo = {}
        for chave, valor in extras.items():
            if chave in self.CAMPOS_RESERVADOS:
                corpo[f"{chave}_do_registro"] = valor
            else:
                corpo[chave] = valor

        corpo["status"] = "sucesso"
        corpo["msg"] = mensagem

        return JsonResponse(corpo)

    def despachar_acao(self, request):
        acao = request.POST.get("action", "")
        metodo = getattr(self, f"acao_{acao}", None)

        if metodo is None:
            raise ErroDeFormulario("Ação inválida.")

        return metodo(request)

    #: Ações que NÃO rodam dentro de uma transação.
    #
    # Quase tudo aqui salva um cadastro inteiro e precisa de tudo-ou-nada.
    # Envio de proposta é outra coisa: ele registra a TENTATIVA, e a
    # tentativa que interessa guardar é justamente a que falhou. Dentro da
    # transação, o rollback do erro apagava o registro junto -- e o
    # histórico ficava sem a única linha que explicava o problema.
    ACOES_SEM_TRANSACAO = ()

    def post(self, request, *args, **kwargs):
        acao = request.POST.get("action", "")
        self._acao_sem_transacao = acao in self.ACOES_SEM_TRANSACAO

        if self._acao_sem_transacao:
            return self._executar(request)

        with transaction.atomic():
            return self._executar(request)

    def _executar(self, request):
        try:
            return self.despachar_acao(request)
        except ErroDeFormulario as exc:
            return self.erro(
                request, str(exc), status=getattr(exc, "status", None) or 400,
                titulo=getattr(exc, "titulo", ""), campo=getattr(exc, "campo", ""),
                acao=getattr(exc, "acao", None),
            )
        except ValueError as exc:
            return self.erro(request, str(exc))
        except ProtectedError as exc:
            # ProtectedError É um IntegrityError: sem esta linha, excluir um
            # material usado numa ficha técnica respondia "Já existe um
            # registro com esses dados. Confira o nome e o local" -- a
            # mensagem de cadastro duplicado, para uma exclusão.
            dependentes = sorted({str(obj) for obj in exc.protected_objects})[:3]
            return self.erro(
                request,
                "Não dá para excluir: outro registro depende deste"
                + (f" ({', '.join(dependentes)})" if dependentes else "")
                + ". Desative em vez de excluir.",
            )
        except IntegrityError:
            return self.erro(
                request,
                "Já existe um registro com esses dados. "
                "Confira o nome e o local antes de salvar.",
            )


# ======================================================================
# ACESSO
# ======================================================================
class LoginInternoView(View):
    template_name = "login_inner.html"

    def get(self, request):
        if request.user.is_authenticated:
            return redirect("home_inner")
        return render(request, self.template_name)

    def post(self, request):
        # Usuário ou e-mail, com o freio de senhas erradas (contas/freio.py):
        # a mesma pausa do site, do /system/ e do aplicativo.
        from contas.freio import autenticar

        tentativa = autenticar(
            request,
            request.POST.get("login"),
            request.POST.get("password"),
            origem="painel",
        )
        user = tentativa.usuario

        if tentativa.bloqueada:
            return render(request, self.template_name, {
                "error": tentativa.mensagem,
            }, status=429)

        if not user:
            return render(request, self.template_name, {
                "error": "Usuário ou senha inválidos.",
            })

        if not faz_parte_da_equipe(user):
            return render(request, self.template_name, {
                "error": "Usuário sem permissão para acesso interno.",
            })

        login(request, user)
        if request.session.pop(SESSAO_QUER_O_GERADOR, False) and user.is_superuser:
            messages.info(request, "Pronto, você entrou. Agora é só clicar em “Baixar o Gerador”.")
            return redirect("licencas_inner")
        return redirect(InternoRequiredMixin.destino_do_usuario(user))


class LogoutInnerView(View):
    def post(self, request):
        logout(request)
        return render(request, "logout_inner.html")


class MinhaContaView(InternoRequiredMixin, View):
    """Dados da própria pessoa; separado do admin e acessível no tablet."""

    template_name = "minha_conta.html"

    def get(self, request):
        from core.email_utils import remetente, responder_para, smtp_configurado

        return render(request, self.template_name, {
            # Quem envia proposta precisa saber, sem abrir documentação,
            # se o e-mail sai deste servidor -- e para onde volta a
            # resposta do cliente.
            "email_configurado": smtp_configurado(),
            "email_remetente": remetente(),
            "email_resposta": responder_para(request.user),
        })

    def post(self, request):
        if request.POST.get("action") == "testar_email":
            return self._testar_email(request)

        user = request.user
        primeiro_nome = (request.POST.get("first_name") or "").strip()[:150]
        sobrenome = (request.POST.get("last_name") or "").strip()[:150]
        email = (request.POST.get("email") or "").strip().lower()

        if not primeiro_nome:
            messages.error(request, "Informe seu nome.")
            return render(request, self.template_name, status=400)
        # O e-mail pela regra das contas (contas/emails.py): normalizado,
        # livre em todas as outras contas e nos endereços do allauth.
        from contas.emails import EmailIndisponivel, mensagem_de, sincronizar_enderecos, validar_email_de_conta
        try:
            email = validar_email_de_conta(email, usuario=user, pela_equipe=True, obrigatorio=True)
        except EmailIndisponivel as exc:
            messages.error(
                request,
                "Este e-mail já está sendo usado por outra conta." if exc.code == "em_uso" else mensagem_de(exc),
            )
            return render(request, self.template_name, status=400)

        email_mudou = email != (user.email or "")
        user.first_name = primeiro_nome
        user.last_name = sobrenome
        user.email = email
        user.save(update_fields=["first_name", "last_name", "email"])
        if email_mudou:
            sincronizar_enderecos(user)

        try:
            gerente = user.gerente
        except (AttributeError, Gerente.DoesNotExist):
            gerente = None
        if gerente:
            gerente.nome = user.get_full_name()
            gerente.telefone = (request.POST.get("telefone") or "").strip()[:20]
            gerente.save(update_fields=["nome", "telefone", "atualizado"])

        senha_atual = request.POST.get("senha_atual") or ""
        senha_nova = request.POST.get("senha_nova") or ""
        senha_confirmacao = request.POST.get("senha_confirmacao") or ""
        if senha_atual or senha_nova or senha_confirmacao:
            if not user.check_password(senha_atual):
                messages.error(request, "A senha atual está incorreta; os demais dados foram salvos.")
                return redirect("minha_conta_inner")
            from contas.senhas import validar_senha

            erros_senha = validar_senha(senha_nova, user)
            if erros_senha:
                messages.error(
                    request,
                    "A nova senha não foi aceita: " + " ".join(erros_senha) + " Os demais dados foram salvos.",
                )
                return redirect("minha_conta_inner")
            if senha_nova != senha_confirmacao:
                messages.error(request, "A confirmação da nova senha não confere.")
                return redirect("minha_conta_inner")
            user.set_password(senha_nova)
            user.save(update_fields=["password"])
            update_session_auth_hash(request, user)
            messages.success(request, "Conta e senha atualizadas.")
        else:
            messages.success(request, "Seus dados foram atualizados.")

        return redirect("minha_conta_inner")

    def _testar_email(self, request):
        """Manda um e-mail de teste para o próprio usuário.

        POR QUE ISTO EXISTE. "Enviei a proposta e o cliente não recebeu"
        era um beco sem saída: ninguém tinha como saber se o problema era
        o endereço do cliente, a caixa dele ou o servidor de e-mail. Um
        teste para a própria conta separa as três coisas em dez segundos,
        e o erro do provedor aparece na tela em vez de ficar no log.
        """
        from django.core.mail import EmailMultiAlternatives

        from core.email_utils import remetente, responder_para, smtp_configurado

        destino = (request.user.email or "").strip()
        if not destino:
            messages.error(
                request,
                "Cadastre seu e-mail acima antes de testar o envio.",
            )
            return redirect("minha_conta_inner")

        # Os dois erros de servidor são folha (`modal`, core/ls_aviso.py), e
        # não toast: param o envio de propostas, e o texto é para ler com calma.
        if not smtp_configurado():
            messages.error(
                request,
                "O servidor de e-mail ainda não está configurado nesta "
                "hospedagem: faltam EMAIL_HOST_USER e EMAIL_HOST_PASSWORD. "
                "O passo a passo está em docs/CONFIGURAR_EMAIL.md.",
                extra_tags="modal; titulo:E-mail não configurado; icone:email",
            )
            return redirect("minha_conta_inner")

        mensagem = EmailMultiAlternatives(
            subject="Teste de envio — Lazer & Sport",
            body=(
                "Se você está lendo isto, o envio de e-mail do sistema está "
                "funcionando: as propostas saem por aqui.\n\n"
                "Responda esta mensagem para conferir também o endereço de "
                "resposta."
            ),
            from_email=remetente(),
            to=[destino],
            reply_to=responder_para(request.user),
        )

        try:
            enviados = mensagem.send(fail_silently=False)
        except Exception as erro:
            messages.error(
                request,
                f"O servidor de e-mail recusou o envio: {type(erro).__name__}: "
                f"{erro}",
                extra_tags="modal; titulo:O e-mail não saiu; icone:email",
            )
            return redirect("minha_conta_inner")

        if enviados != 1:
            messages.error(
                request,
                "O servidor aceitou a conexão mas não confirmou o envio.",
            )
            return redirect("minha_conta_inner")

        messages.success(
            request,
            f"E-mail de teste enviado para {destino}. Se não chegar em "
            "alguns minutos, confira a caixa de spam.",
        )
        return redirect("minha_conta_inner")


# ======================================================================
# HOME
# ======================================================================
class LembrarClienteView(InternoRequiredMixin, View):
    """O atalho da fila de urgências: um clique lembra o cliente.

    O aviso "esta proposta vence em 2 dias" era só um aviso. Para agir, a
    pessoa abria a tela de Orçamentos, achava a linha, abria a janela de
    envio, conferia o telefone e mandava -- cinco passos para a única
    coisa que a urgência pedia. Na prática o item era lido, adiado, e a
    proposta vencia.

    Reaproveita `notificacoes_cliente.lembrar_validade`, que é o mesmo
    lembrete que o observador manda sozinho. Duas portas para a mesma
    ação, e não duas ações parecidas: o registro, o texto e a regra de
    "uma vez por proposta" são os mesmos, tenha vindo do relógio ou do
    dedo de alguém.
    """

    def post(self, request, pk):
        from core.email_utils import smtp_configurado

        from .notificacoes_cliente import lembrar_validade
        from .permissoes import limitar_orcamentos

        # A MESMA REGRA DO "ENVIAR" DA LISTA (seção 116): falar com o
        # cliente é do Comercial. O atalho também aparece na folha do sino,
        # e uma conta só do Financeiro (que vê o aviso pelo bloco de preço)
        # não manda lembrete -- como não manda a proposta.
        if not capacidades(request.user)["orcamentos_editar_comercial"]:
            return JsonResponse({
                "status": "erro",
                "msg": "Somente o Comercial fala com o cliente sobre a proposta.",
            }, status=403)

        orcamento = get_object_or_404(
            limitar_orcamentos(request.user, Orcamento.objects.all()), pk=pk,
        )

        if orcamento.status != Orcamento.Status.AGUARDANDO_RESPOSTA:
            return JsonResponse({
                "status": "erro",
                "msg": (
                    "Esta proposta não está aguardando resposta: não há o "
                    "que lembrar."
                ),
            }, status=400)

        if not (orcamento.email_destinatario or "").strip():
            return JsonResponse({
                "status": "erro",
                "msg": (
                    "O cliente não tem e-mail no cadastro. Abra a proposta "
                    "para mandar pelo WhatsApp."
                ),
            }, status=400)

        # HOSPEDAGEM SEM E-MAIL NÃO É FALHA TEMPORÁRIA.
        #
        # Sem esta conferência, a recusa saía como 5xx -- e a camada de
        # resiliência transforma 5xx em "a conexão oscilou, tente de
        # novo". A pessoa tentaria a vida inteira: não há o que oscilar,
        # falta configuração. Dizer isso, com o caminho que funciona
        # agora, é a única resposta útil.
        if not smtp_configurado():
            return JsonResponse({
                "status": "erro",
                "msg": (
                    "O envio por e-mail não está ligado nesta hospedagem. "
                    "Abra a proposta e mande pelo WhatsApp."
                ),
            }, status=400)

        if lembrar_validade(orcamento, request=request):
            return JsonResponse({
                "status": "sucesso",
                "msg": f"Lembrete enviado para {orcamento.email_destinatario}.",
            })

        return JsonResponse({
            "status": "erro",
            "msg": (
                "Não consegui enviar agora. O motivo ficou registrado no "
                "histórico de envios da proposta."
            ),
        }, status=502)


class HomeInnerView(InternoRequiredMixin, View):
    def get(self, request):
        if not tem_funcao(request.user, GESTAO):
            return redirect(self.destino_do_usuario(request.user))

        hoje = timezone.localdate()
        estoques = EstoqueMaterial.objects.select_related("material")

        resumo = estoques.aggregate(
            locais=Count("id"),
            pecas=Coalesce(Sum("quantidade"), 0),
            investido=VALOR_EM_ESTOQUE,
        )

        criticos = EstoqueMaterial.objects.criticos().select_related("material")

        orcamentos_base = (
            Orcamento.objects.filter(status__in=Orcamento.EM_ABERTO)
            .order_by("validade", "-criacao")
        )
        # Antes a home carregava TODOS os itens de TODOS os orçamentos em
        # aberto apenas para descobrir quais venciam em três dias. Agora o
        # banco filtra validade; só as cinco propostas desenhadas trazem itens.
        orcamentos_abertos = list(
            orcamentos_base.select_related("cliente").prefetch_related("itens")[:5]
        )
        orcamentos_vencendo = list(
            orcamentos_base
            .filter(validade__lte=hoje + timezone.timedelta(days=3))
            .select_related("cliente")[:20]
        )
        pedidos_abertos = (
            Pedido.objects.exclude(status__in=["finalizado", "cancelado"])
            .select_related("cliente").order_by("-criacao")
        )
        manutencoes_abertas = (
            Manutencao.objects.filter(status__in=["P", "A"])
            .select_related("brinquedo", "usuario__user").order_by("criado_em")
        )
        ordens_servico_abertas = (
            OrdemServico.objects.filter(status__in=OrdemServico.ABERTAS)
            .select_related("cliente", "tecnico")
            .order_by("agendada_para", "criacao")
        )
        producao_aberta = (
            OrdemProducao.objects.exclude(status__in=[
                OrdemProducao.Status.CONCLUIDA, OrdemProducao.Status.CANCELADA,
            ])
            .select_related("produto", "colaborador")
            .prefetch_related("etapas_execucao")
            .order_by("prevista_para", "criacao")
        )

        # ====================================================================
        # A FILA DE URGÊNCIAS RESOLVE, E NÃO SÓ APONTA
        #
        # Cada item daqui levava para uma tela. Chegando lá, a pessoa ainda
        # tinha de achar a linha, abrir a janela de envio, conferir o
        # telefone e mandar -- cinco passos para fazer a única coisa que a
        # urgência pedia. Na prática o item era lido, adiado, e a proposta
        # vencia.
        #
        # Agora quem tem um caminho óbvio traz o BOTÃO junto. Lembrar o
        # cliente de uma proposta a vencer é um clique, sem sair da tela.
        # Onde não há caminho óbvio (uma produção bloqueada precisa de
        # decisão humana), o item continua levando para onde se decide.
        # ====================================================================
        # AS LISTAS CURTAS UMA VEZ SÓ. A fila de cima usa as três primeiras
        # manutenções e O.S., e os quadros de baixo as cinco primeiras, da
        # MESMA consulta e na MESMA ordem: eram duas idas ao banco para cada
        # uma (LEIA-ME-V10, seção 120).
        manutencoes_lista = list(manutencoes_abertas[:5])
        ordens_servico_lista = list(ordens_servico_abertas[:5])

        # OS NÚMEROS DO TOPO NUMA IDA SÓ. Eram nove COUNT, cada um uma
        # viagem ao Supabase (~170 ms). As consultas são as mesmas de antes;
        # só viajam juntas (avisos.contar_juntos).
        from .avisos import contar_juntos

        totais = contar_juntos({
            "materiais": Material.objects.filter(ativo=True),
            "criticos": criticos,
            "orcamentos_abertos": orcamentos_base,
            "orcamentos_vencendo": orcamentos_base.filter(
                validade__lte=hoje + timezone.timedelta(days=3)
            ),
            "pedidos": pedidos_abertos,
            "manutencoes": manutencoes_abertas,
            "ordens_servico": ordens_servico_abertas,
            "producao": producao_aberta,
            "vendas": Venda.objects.filter(confirmado=False),
        })

        fila_trabalho = []
        for orcamento in orcamentos_vencendo[:3]:
            dias = orcamento.dias_para_vencer
            tem_email = bool((orcamento.email_destinatario or "").strip())
            fila_trabalho.append({
                "nivel": "critico" if dias < 0 else "atencao",
                "icone": "bi-file-earmark-text",
                "titulo": f"Orçamento #{orcamento.pk} · {orcamento.destinatario}",
                "detalhe": (
                    f"Vencido há {abs(dias)} dia(s). Renove ou fale com o cliente."
                    if dias < 0 else
                    ("Vence hoje. Faça o retorno ao cliente." if dias == 0 else
                     f"Vence em {dias} dia(s). Ainda dá tempo de acompanhar.")
                ),
                "url": f"{reverse('orcamentos_inner', urlconf='sistema_interno.urls')}?q={orcamento.pk}",
                "acao": "Abrir proposta",
                # Só oferece o atalho quando ele tem como funcionar:
                # proposta ainda no prazo e cliente com e-mail no cadastro.
                # Botão que falha ao ser tocado ensina a não tocar em
                # botão nenhum.
                "atalho": (
                    {
                        "tipo": "lembrar",
                        "id": orcamento.pk,
                        "rotulo": "Lembrar cliente",
                        "icone": "bi-send",
                    }
                    if dias >= 0 and tem_email else None
                ),
            })
        for manutencao in manutencoes_lista[:3]:
            fila_trabalho.append({
                "nivel": "atencao" if manutencao.status == "P" else "info",
                "icone": "bi-wrench-adjustable",
                "titulo": manutencao.nome_equipamento,
                "detalhe": "Novo chamado esperando triagem." if manutencao.status == "P" else "Serviço em andamento.",
                "url": reverse("manutencao_inner", urlconf="sistema_interno.urls"),
                "acao": "Ver manutenção",
            })
        for ordem_servico in ordens_servico_lista[:3]:
            fila_trabalho.append({
                "nivel": (
                    "critico"
                    if ordem_servico.prioridade == OrdemServico.Prioridade.URGENTE
                    else "atencao"
                ),
                "icone": "bi-clipboard2-pulse",
                "titulo": f"{ordem_servico.numero_documento} · {ordem_servico.destinatario}",
                "detalhe": (
                    f"{ordem_servico.get_status_display()} · {ordem_servico.equipamento}"
                ),
                "url": reverse("ordens_servico_inner", urlconf="sistema_interno.urls")
                + f"?q={ordem_servico.pk}",
                "acao": "Abrir O.S.",
            })
        for ordem in producao_aberta.filter(
            status__in=[OrdemProducao.Status.BLOQUEADA, OrdemProducao.Status.PAUSADA]
        )[:3]:
            fila_trabalho.append({
                "nivel": "critico" if ordem.status == OrdemProducao.Status.BLOQUEADA else "atencao",
                "icone": "bi-hammer",
                "titulo": f"Produção #{ordem.pk} · {ordem.produto}",
                "detalhe": f"{ordem.get_status_display()}. A equipe precisa de uma decisão.",
                "url": reverse("producao_ordem_detalhe", kwargs={"pk": ordem.pk}, urlconf="sistema_interno.urls"),
                "acao": "Resolver etapa",
            })
        fila_trabalho.sort(key=lambda item: {"critico": 0, "atencao": 1, "info": 2}[item["nivel"]])

        ctx = {
            "hoje": hoje,
            "materiais": Material.objects.filter(ativo=True),
            "total_materiais": totais["materiais"],
            "total_locais": resumo["locais"],
            "total_pecas": resumo["pecas"],
            "valor_investido": resumo["investido"],
            "criticos": criticos[:8],
            "total_criticos": totais["criticos"],
            "ultimos_movimentos": (
                MovimentoEstoque.objects
                .select_related("estoque__material", "responsavel")[:8]
            ),
            "fila_trabalho": fila_trabalho[:7],
            "orcamentos_abertos": orcamentos_abertos,
            "total_orcamentos_abertos": totais["orcamentos_abertos"],
            "total_orcamentos_vencendo": totais["orcamentos_vencendo"],
            "pedidos_abertos": pedidos_abertos[:5],
            "total_pedidos_abertos": totais["pedidos"],
            "manutencoes_abertas": manutencoes_lista,
            "total_manutencoes_abertas": totais["manutencoes"],
            "ordens_servico_abertas": ordens_servico_lista,
            "total_ordens_servico_abertas": totais["ordens_servico"],
            "producao_aberta": producao_aberta[:5],
            "total_producao_aberta": totais["producao"],
            "vendas_a_confirmar": totais["vendas"],
        }
        return render(request, "home_inner.html", ctx)


# ======================================================================
# ESTOQUE DE MATERIAIS
# ======================================================================
class CadastrosDeEstoqueMixin:
    """Material, tipo e fornecedor -- cadastrados de onde forem precisos.

    POR QUE ISTO VIROU UM MIXIN. As três ações moravam só na tela de
    Materiais, e a tela de Estoque dizia, num texto cinza: "Material
    novo? Cadastre em Materiais". Na prática, quem estava lançando a
    compra de uma lona saía do formulário meio preenchido, cadastrava o
    material na outra tela, voltava e digitava tudo de novo -- ou,
    muito mais comum, escolhia um material parecido que já existia e
    deixava o estoque errado.

    O mesmo problema, o mesmo remédio do orçamento: cadastrar sem sair
    de onde se está. E, como são as MESMAS regras, elas ficam num lugar
    só: se "material precisa de unidade válida" valesse numa tela e não
    na outra, a segunda porta seria a que estraga o cadastro.
    """

    def acao_save_material(self, request):
        material_id = request.POST.get("id")
        material = (
            get_object_or_404(Material, pk=material_id)
            if material_id else Material()
        )

        material.nome_material = texto(
            request, "nome_material",
            obrigatorio=True, rotulo="o nome do material", limite=90,
        )
        material.descricao = texto(request, "descricao", limite=150)
        # O cliente não escolhe nem sobrescreve o identificador do estoque.
        material.unidade = (
            request.POST.get("unidade") or Material.Unidade.UNIDADE
        )

        if material.unidade not in Material.Unidade.values:
            raise ErroDeFormulario("Escolha uma unidade de medida válida.")

        tipo_id = (request.POST.get("tipo_material") or "").strip()
        material.tipo_material = (
            get_object_or_404(TipoMaterial, pk=tipo_id)
            if tipo_id.isdigit() else None
        )
        material.ativo = request.POST.get("ativo") == "on"
        if request.FILES.get("foto"):
            from .fotos_materiais import preparar_foto
            material.foto, material.foto_miniatura = preparar_foto(request.FILES["foto"])
        elif request.POST.get("remover_foto") == "on":
            material.foto = ""
            material.foto_miniatura = ""
        material.save()

        return self.sucesso(
            request,
            f"Material '{material.nome_material}' salvo.",
            id=material.pk,
            # O nome volta porque quem cadastrou de dentro do estoque
            # precisa ver o item aparecer JÁ ESCOLHIDO na linha, sem
            # recarregar a tela e perder o resto do formulário.
            nome=material.nome_material,
            codigo_interno=material.codigo_interno,
        )

    def acao_delete_material(self, request):
        material = get_object_or_404(Material, pk=request.POST.get("id"))

        if material.historico_codigos.exists():
            raise ErroDeFormulario("Este material possui histórico de códigos. Desative-o para preservar suas referências.")

        if material.estoque.exists():
            raise ErroDeFormulario(
                "Este material ainda tem saldo em estoque. "
                "Zere os locais de guarda ou desative o material."
            )

        fichas = list(material.fichas.select_related("produto")[:3])
        if fichas:
            produtos = ", ".join(sorted({str(ficha.produto) for ficha in fichas}))
            raise ErroDeFormulario(
                f"Este material está na ficha técnica de {produtos}. Tire-o da ficha "
                "ou desative o material."
            )

        nome = material.nome_material
        material.delete()
        return self.sucesso(request, f"Material '{nome}' excluído.")

    def acao_save_tipo(self, request):
        tipo_id = request.POST.get("id")
        tipo = (
            get_object_or_404(TipoMaterial, pk=tipo_id)
            if tipo_id else TipoMaterial()
        )
        tipo.descricao = texto(
            request, "descricao",
            obrigatorio=True, rotulo="o nome do tipo", limite=120,
        )
        tipo.save()
        return self.sucesso(
            request, f"Tipo '{tipo.descricao}' salvo.",
            id=tipo.pk, nome=tipo.descricao,
        )

    def acao_save_fornecedor(self, request):
        fornecedor_id = request.POST.get("id")
        fornecedor = (
            get_object_or_404(Fornecedor, pk=fornecedor_id)
            if fornecedor_id else Fornecedor()
        )
        fornecedor.nome = " ".join(texto(
            request, "nome",
            obrigatorio=True, rotulo="o nome do fornecedor", limite=120,
        ).split())
        repetido = Fornecedor.objects.filter(nome__iexact=fornecedor.nome)
        if fornecedor.pk:
            repetido = repetido.exclude(pk=fornecedor.pk)
        if repetido.exists():
            raise ErroDeFormulario(
                f"Já existe um fornecedor chamado “{fornecedor.nome}”. Escolha-o na lista "
                "(ou diferencie o nome, por exemplo com a cidade)."
            )
        fornecedor.telefone = texto(request, "telefone", limite=20)
        fornecedor.email = texto(request, "email", limite=150)
        fornecedor.cnpj = texto(request, "cnpj", limite=20)
        fornecedor.site = texto(request, "site", limite=200)
        fornecedor.observacoes = texto(request, "observacoes")
        fornecedor.ativo = request.POST.get("ativo") == "on"
        fornecedor.save()

        return self.sucesso(
            request, f"Fornecedor '{fornecedor.nome}' salvo.",
            id=fornecedor.pk, nome=fornecedor.nome,
        )

    def acao_delete_fornecedor(self, request):
        fornecedor = get_object_or_404(Fornecedor, pk=request.POST.get("id"))
        nome = fornecedor.nome
        fornecedor.delete()
        return self.sucesso(request, f"Fornecedor '{nome}' excluído.")


class EstoqueInnerView(
    CadastrosDeEstoqueMixin, RespostaJSONMixin, EstoqueInternoRequiredMixin, View,
):
    rota_padrao = "stock"

    def get(self, request):
        busca = (request.GET.get("q") or "").strip()
        tipo = (request.GET.get("tipo") or "").strip()
        fornecedor = (request.GET.get("fornecedor") or "").strip()
        situacao = (request.GET.get("situacao") or "").strip()

        estoques = (
            EstoqueMaterial.objects
            .select_related("material", "material__tipo_material", "fornecedor")
            .annotate(quantidade_movimentos=Count("movimentos"))
        )

        if busca:
            estoques = estoques.filter(
                Q(material__nome_material__icontains=busca)
                | Q(material__codigo_interno__icontains=busca)
                | Q(descricao_local__icontains=busca)
                | Q(nota_fiscal__icontains=busca)
                | Q(fornecedor__nome__icontains=busca)
            )

        if tipo.isdigit():
            estoques = estoques.filter(material__tipo_material_id=tipo)

        if fornecedor.isdigit():
            estoques = estoques.filter(fornecedor_id=fornecedor)

        estoques = list(estoques)

        # situação depende de estoque_minimo, então é filtrada em Python:
        # traduzir a regra para SQL só para repetir a lógica duas vezes
        # sairia mais caro do que percorrer a lista de locais de guarda.
        if situacao in (EstoqueMaterial.CRITICO, EstoqueMaterial.ATENCAO, EstoqueMaterial.ESTAVEL):
            estoques = [e for e in estoques if e.situacao == situacao]

        investido = sum((e.valor_total for e in estoques), Decimal("0.00"))
        criticos = [e for e in estoques if e.situacao == EstoqueMaterial.CRITICO]

        ctx = {
            "estoques": estoques,
            "materiais": Material.objects.filter(ativo=True),
            "tipos": TipoMaterial.objects.all().order_by("descricao"),
            "fornecedores": Fornecedor.objects.filter(ativo=True),
            "tipos_cliente": Cliente.Tipo.choices,
            "buffets": Cliente.objects.filter(ativo=True, tipo=Cliente.Tipo.BUFFET).order_by("nome_cliente"),
            # A janela de material novo mora aqui dentro (ver
            # `CadastrosDeEstoqueMixin`), e ela precisa da mesma lista de
            # unidades da tela de Materiais -- senão o cadastro rápido
            # nasceria sempre "Unidade" e a lona entraria contada em peça.
            "unidades": Material.Unidade.choices,
            "busca": busca,
            "tipo_ativo": tipo,
            "fornecedor_ativo": fornecedor,
            "situacao_ativa": situacao,
            "total_locais": len(estoques),
            "total_pecas": sum(e.quantidade for e in estoques),
            "valor_investido": investido,
            "total_criticos": len(criticos),
            "estoques_dados": [self.serializar(e) for e in estoques],
            "tipos_movimento": MovimentoEstoque.Tipo.choices,
            "hoje": timezone.localdate(),
            "superusuario": bool(request.user.is_superuser),
        }
        return render(request, "estoque_inner.html", ctx)

    @staticmethod
    def serializar(estoque):
        return {
            "id": estoque.id,
            "material_id": estoque.material_id,
            "material": estoque.material.nome_material,
            "descricao_local": estoque.descricao_local,
            "quantidade": estoque.quantidade,
            "preco_fornecedor": f"{estoque.preco_fornecedor:.2f}".replace(".", ","),
            "fornecedor_id": estoque.fornecedor_id or "",
            "estoque_minimo": estoque.estoque_minimo,
            "nota_fiscal": estoque.nota_fiscal,
            "comprado_em": estoque.comprado_em.isoformat() if estoque.comprado_em else "",
            "observacoes": estoque.observacoes,
        }

    # ---------------- ações ----------------
    def acao_save(self, request):
        estoque_id = request.POST.get("id")
        estoque = (
            get_object_or_404(EstoqueMaterial.objects.select_for_update(), pk=estoque_id)
            if estoque_id else EstoqueMaterial()
        )

        material_id = texto(request, "material", obrigatorio=True, rotulo="o material")
        if estoque.pk and str(estoque.material_id) != material_id:
            raise ErroDeFormulario("Não é possível trocar o material de um saldo existente. Cadastre outro local de estoque.")
        estoque.material = get_object_or_404(Material, pk=material_id)
        estoque.descricao_local = " ".join(texto(
            request, "descricao_local",
            obrigatorio=True, rotulo="o local de guarda", limite=90,
        ).split())
        # O preço só é obrigatório quando entra quantidade: um local novo
        # ainda vazio (o material vai chegar) nascia travado pedindo "valor
        # pago" de uma compra que não existe -- e a pessoa digitava 0.
        preco_informado = decimal_br(
            request.POST.get("preco_fornecedor"),
            "Valor pago por unidade",
            limite=Decimal("9999999999.99"),
        )

        # O MESMO MATERIAL NO MESMO LOCAL É UM SALDO SÓ ("soma se houver
        # juntos"). Antes, cadastrar de novo a lona no Galpão A -- o jeito
        # natural de lançar a segunda compra -- esbarrava no banco e voltava
        # "Já existe um registro com esses dados", sem dizer qual nem o que
        # fazer. Agora a compra é SOMADA ao saldo que já estava lá.
        mesmo_lugar = EstoqueMaterial.objects.select_for_update().filter(
            material=estoque.material, descricao_local__iexact=estoque.descricao_local,
        )
        if estoque.pk:
            mesmo_lugar = mesmo_lugar.exclude(pk=estoque.pk)
        mesmo_lugar = mesmo_lugar.first()
        if mesmo_lugar and estoque.pk:
            raise ErroDeFormulario(
                f"{estoque.material} já tem um saldo em “{mesmo_lugar.descricao_local}”. "
                "Use outro nome de local, ou movimente aquele saldo."
            )
        if mesmo_lugar:
            return self._somar_ao_saldo(request, mesmo_lugar, preco_informado)

        if not estoque.pk:
            estoque.preco_fornecedor = preco_informado or Decimal("0.00")
        estoque.estoque_minimo = inteiro(
            request.POST.get("estoque_minimo"), "Quantidade mínima",
        ) or 0
        estoque.nota_fiscal = texto(request, "nota_fiscal", limite=60)
        estoque.comprado_em = data(request.POST.get("comprado_em"), "Data da compra")
        estoque.observacoes = texto(request, "observacoes")

        fornecedor_id = (request.POST.get("fornecedor") or "").strip()
        estoque.fornecedor = (
            get_object_or_404(Fornecedor, pk=fornecedor_id)
            if fornecedor_id.isdigit() else None
        )

        # A quantidade inicial só é aceita no cadastro. Depois disso ela
        # muda por movimento, para o histórico não ficar com buraco.
        quantidade_inicial = 0
        if not estoque.pk:
            quantidade_inicial = inteiro(
                request.POST.get("quantidade"), "Quantidade", minimo=0,
            ) or 0
            if quantidade_inicial and preco_informado is None:
                raise ErroDeFormulario("Informe o valor pago por unidade (pode ser zero).")
            estoque.quantidade = 0
            estoque.saldo_valor = Decimal("0.00")

        estoque.save()

        if not estoque_id and quantidade_inicial:
            MovimentoEstoque.registrar(
                estoque, MovimentoEstoque.Tipo.ENTRADA, quantidade_inicial,
                valor_unitario=estoque.preco_fornecedor,
                fornecedor=estoque.fornecedor,
                data_compra=estoque.comprado_em or timezone.localdate(),
                documento=estoque.nota_fiscal,
                motivo="Cadastro inicial do item",
                responsavel=request.user,
            )

        return self.sucesso(
            request,
            f"{estoque.material} salvo em {estoque.descricao_local}.",
            id=estoque.pk,
        )

    def _somar_ao_saldo(self, request, estoque, preco):
        """O cadastro repetido (mesmo material, mesmo local) vira ENTRADA."""
        quantidade = inteiro(request.POST.get("quantidade"), "Quantidade", minimo=0) or 0
        if not quantidade:
            raise ErroDeFormulario(
                f"{estoque.material} já está cadastrado em “{estoque.descricao_local}”. Para "
                "somar uma compra, informe a quantidade (ou use Movimentar → Entrada)."
            )
        if preco is None:
            raise ErroDeFormulario("Informe o valor pago por unidade (pode ser zero).")
        fornecedor_id = (request.POST.get("fornecedor") or "").strip()
        movimento = MovimentoEstoque.registrar(
            estoque, MovimentoEstoque.Tipo.ENTRADA, quantidade,
            valor_unitario=preco,
            fornecedor=get_object_or_404(Fornecedor, pk=fornecedor_id) if fornecedor_id.isdigit() else None,
            data_compra=data(request.POST.get("comprado_em"), "Data da compra") or timezone.localdate(),
            documento=texto(request, "nota_fiscal", limite=60),
            motivo="Compra somada ao saldo que já estava neste local",
            responsavel=request.user,
        )
        return self.sucesso(
            request,
            f"{estoque.material} já estava em {estoque.descricao_local}: {quantidade} somado(s) "
            f"ao saldo, que agora é {movimento.quantidade_resultante}.",
            id=estoque.pk,
            saldo=movimento.quantidade_resultante,
        )

    def acao_movimento(self, request):
        estoque = get_object_or_404(
            EstoqueMaterial, pk=request.POST.get("id"),
        )
        tipo = (request.POST.get("tipo") or "").strip()

        if tipo not in MovimentoEstoque.Tipo.values:
            raise ErroDeFormulario("Escolha entrada, saída ou ajuste.")

        quantidade = inteiro(
            request.POST.get("quantidade"),
            "Quantidade",
            obrigatorio=True,
            minimo=0 if tipo == MovimentoEstoque.Tipo.AJUSTE else 1,
        )

        valor = decimal_br(
            request.POST.get("valor_unitario"),
            "Valor pago por unidade",
            limite=Decimal("9999999999.99"),
        )

        fornecedor_id = request.POST.get("fornecedor")
        fornecedor = get_object_or_404(Fornecedor, pk=fornecedor_id) if fornecedor_id else None
        cliente_id = (request.POST.get("cliente") or "").strip()
        cliente = (
            get_object_or_404(Cliente, pk=cliente_id, ativo=True)
            if cliente_id else None
        )
        cliente_anonimo = request.POST.get("cliente_anonimo") == "1"
        if tipo == MovimentoEstoque.Tipo.SAIDA and cliente is None and not cliente_anonimo:
            raise ErroDeFormulario("Escolha o cliente que receberá o material.")
        movimento = MovimentoEstoque.registrar(
                estoque,
                tipo,
                quantidade,
                valor_unitario=valor,
                fornecedor=fornecedor,
                cliente=cliente,
                cliente_anonimo=cliente_anonimo,
                data_compra=data(request.POST.get("data_compra"), "Data da compra") or timezone.localdate(),
                documento=texto(request, "documento", limite=60),
                motivo=texto(request, "motivo", limite=150),
                responsavel=request.user,
            )

        return self.sucesso(
            request,
            (
                f"{movimento.get_tipo_display()} registrada. "
                f"Saldo agora: {movimento.quantidade_resultante}."
            ),
            saldo=movimento.quantidade_resultante,
        )

    def acao_save_cliente_rapido(self, request):
        """Mesmo cadastro completo usado dentro do orçamento."""
        cliente = svc_clientes.salvar_cliente(request)
        svc_clientes.salvar_endereco(request, cliente)
        return self.sucesso(
            request,
            f"Cliente '{cliente.nome_cliente}' cadastrado e selecionado.",
            cliente=svc_clientes.opcao_de_busca(cliente),
        )

    def acao_calcular_frete_cliente(self, request):
        cep = texto(request, "cep", obrigatorio=True, rotulo="o CEP", limite=18)
        numero = texto(request, "numero", limite=10)
        try:
            calculo = calcular_frete_detalhado(cep, numero)
        except FreteCalculoError as exc:
            raise ErroDeFormulario(str(exc)) from exc
        return self.sucesso(
            request,
            "Estimativa de frete calculada.",
            valor_frete=calculo["valor_frete"],
            distancia_km=calculo["distancia_km"],
            tempo_estimado_min=calculo["tempo_estimado_min"],
            estimado=calculo["estimado"],
        )

    def acao_delete(self, request):
        estoque = get_object_or_404(EstoqueMaterial.objects.select_for_update(), pk=request.POST.get("id"))
        regra_normal = not estoque.quantidade and not estoque.movimentos.exists()
        if not pode_excluir(request.user, regra_normal):
            raise ErroDeFormulario(
                "Este local possui saldo ou histórico. Use os movimentos para "
                "ajustar o saldo; somente um superusuário pode remover todo o "
                "item e seu histórico financeiro."
            )
        exigir_confirmacao_exclusao(request)
        nome = str(estoque)
        movimentos = estoque.movimentos.count()
        saldo = estoque.quantidade
        exclusao_forcada = forcando(request.user, regra_normal)
        remover(
            estoque,
            autor=request.user,
            tipo="estoque",
            identificacao=nome,
            resumo=f"Saldo removido: {saldo}. Movimentos removidos: {movimentos}.",
            motivo=texto(request, "motivo_exclusao", limite=240),
            forcada=exclusao_forcada,
        )
        complemento = (
            f" Saldo {saldo} e {movimentos} movimento(s) também foram removidos."
            if exclusao_forcada else ""
        )
        return self.sucesso(request, f"{nome} removido do estoque.{complemento}")


# ======================================================================
# MATERIAIS, TIPOS E FORNECEDORES
# ======================================================================
class MateriaisInnerView(
    CadastrosDeEstoqueMixin, RespostaJSONMixin, EstoqueInternoRequiredMixin, View,
):
    rota_padrao = "materiais_inner"

    def acao_prever_codigos(self, request):
        from .codigos_materiais import padronizar_codigos
        alteracoes = padronizar_codigos()
        return self.sucesso(request, "Prévia sem alterações.", alteracoes=alteracoes)

    def acao_padronizar_codigos(self, request):
        if request.POST.get("confirmacao") != "PADRONIZAR":
            raise ErroDeFormulario("Digite PADRONIZAR para confirmar.")
        from .codigos_materiais import padronizar_codigos
        alteracoes = padronizar_codigos(aplicar=True)
        return self.sucesso(request, f"{len(alteracoes)} códigos padronizados. Códigos anteriores preservados no histórico.")

    def get(self, request):
        busca = (request.GET.get("q") or "").strip()

        materiais = (
            Material.objects
            .select_related("tipo_material")
            .prefetch_related("estoque")
        )

        if busca:
            materiais = materiais.filter(
                Q(nome_material__icontains=busca)
                | Q(codigo_interno__icontains=busca)
                | Q(historico_codigos__anterior__icontains=busca)
                | Q(descricao__icontains=busca)
            ).distinct()

        pagina = Paginator(materiais.order_by("nome_material", "pk"), 36).get_page(request.GET.get("page"))
        materiais = list(pagina.object_list)
        tipos = list(TipoMaterial.objects.annotate(total_itens=Count("material")).order_by("descricao"))
        fornecedores = list(Fornecedor.objects.annotate(total_itens=Count("estoques")))

        ctx = {
            "materiais": materiais,
            "tipos": tipos,
            "fornecedores": fornecedores,
            "pagina": pagina,
            "busca": busca,
            "unidades": Material.Unidade.choices,
            "total_materiais": pagina.paginator.count,
            "total_tipos": len(tipos),
            "total_fornecedores": sum(f.ativo for f in fornecedores),
            "materiais_dados": [
                {
                    "id": m.id,
                    "nome_material": m.nome_material,
                    "descricao": m.descricao or "",
                    "codigo_interno": m.codigo_interno,
                    "foto_url": m.foto.url if m.foto else "",
                    "unidade": m.unidade,
                    "tipo_material": m.tipo_material_id or "",
                    "ativo": m.ativo,
                }
                for m in materiais
            ],
            "tipos_dados": [
                {"id": t.id, "descricao": t.descricao}
                for t in tipos
            ],
            "fornecedores_dados": [
                {
                    "id": f.id,
                    "nome": f.nome,
                    "telefone": f.telefone,
                    "email": f.email,
                    "cnpj": f.cnpj,
                    "site": f.site,
                    "observacoes": f.observacoes,
                    "ativo": f.ativo,
                }
                for f in fornecedores
            ],
        }
        return render(request, "material_inner.html", ctx)



# ======================================================================
# MOVIMENTAÇÕES
# ======================================================================
class MovimentacoesInnerView(RespostaJSONMixin, EstoqueInternoRequiredMixin, View):
    rota_padrao = "movimentacoes_inner"

    def acao_associar_cliente(self, request):
        """Setter explícito para completar baixas históricas sem destinatário."""
        movimento = get_object_or_404(
            MovimentoEstoque.objects.select_for_update(),
            pk=request.POST.get("movimento_id"),
            tipo=MovimentoEstoque.Tipo.SAIDA,
        )
        cliente = get_object_or_404(
            Cliente, pk=request.POST.get("cliente"), ativo=True,
        )
        movimento.cliente = cliente
        movimento.cliente_anonimo = False
        movimento.save(update_fields=["cliente", "cliente_anonimo", "atualizado"])
        return self.sucesso(
            request,
            f"Saída associada ao cliente '{cliente.nome_cliente}'.",
            movimento_id=movimento.pk,
            cliente_id=cliente.pk,
            cliente_nome=cliente.nome_cliente,
        )

    def acao_delete_movimento(self, request):
        if not request.user.is_superuser:
            return self.erro(request, "Somente o superusuário pode excluir movimentações.", status=403)
        movimento = get_object_or_404(
            MovimentoEstoque.objects.select_for_update().select_related("estoque"),
            pk=request.POST.get("movimento_id"),
        )
        exigir_confirmacao_exclusao(request)
        ultimo = movimento.estoque.movimentos.order_by("-ocorrido_em", "-id").first()
        if not ultimo or ultimo.pk != movimento.pk:
            raise ErroDeFormulario(
                "Por segurança, somente a movimentação mais recente deste item pode ser excluída. "
                "Exclua primeiro as movimentações posteriores."
            )
        estoque = movimento.estoque
        if movimento.tipo == MovimentoEstoque.Tipo.ENTRADA:
            estoque.quantidade = movimento.quantidade_resultante - movimento.quantidade
        elif movimento.tipo == MovimentoEstoque.Tipo.SAIDA:
            estoque.quantidade = movimento.quantidade_resultante + movimento.quantidade
        else:
            anterior = (
                estoque.movimentos.exclude(pk=movimento.pk)
                .order_by("-ocorrido_em", "-id").first()
            )
            if not anterior:
                raise ErroDeFormulario(
                    "Este ajuste não possui saldo anterior confiável para restauração. "
                    "Registre um novo ajuste corretivo em vez de excluí-lo."
                )
            estoque.quantidade = anterior.quantidade_resultante
        saldo = None
        if movimento.saldo_valor_resultante is not None and movimento.variacao_valor is not None:
            saldo = movimento.saldo_valor_resultante - movimento.variacao_valor
        if saldo is None:
            saldo = Decimal(str(estoque.preco_fornecedor or 0)) * estoque.quantidade
        estoque.saldo_valor = saldo
        estoque.preco_fornecedor = (
            (saldo / estoque.quantidade).quantize(Decimal("0.01"))
            if estoque.quantidade else Decimal("0.00")
        )
        estoque.custo_estimado = bool(estoque.quantidade and movimento.custo_estimado)
        estoque.save(update_fields=["quantidade", "saldo_valor", "preco_fornecedor", "custo_estimado", "atualizado"])
        identificacao = str(movimento)
        movimento.delete()
        return self.sucesso(request, f"Movimentação '{identificacao}' excluída e saldo restaurado.")

    def get(self, request):
        tipo = (request.GET.get("tipo") or "").strip()
        busca = (request.GET.get("q") or "").strip()

        # Data digitada torta vira filtro vazio, não erro 500.
        try:
            desde = data(request.GET.get("desde"), "Data inicial")
            ate = data(request.GET.get("ate"), "Data final")
        except ErroDeFormulario:
            desde = ate = None

        movimentos = (
            MovimentoEstoque.objects
            .select_related("estoque__material", "estoque__fornecedor", "responsavel", "cliente")
            .annotate(
                ultimo_id_estoque=Subquery(
                    MovimentoEstoque.objects
                    .filter(estoque_id=OuterRef("estoque_id"))
                    .order_by("-ocorrido_em", "-id")
                    .values("id")[:1]
                )
            )
        )

        if tipo in MovimentoEstoque.Tipo.values:
            movimentos = movimentos.filter(tipo=tipo)

        if busca:
            movimentos = movimentos.filter(
                Q(estoque__material__nome_material__icontains=busca)
                | Q(estoque__material__codigo_interno__icontains=busca)
                | Q(estoque__descricao_local__icontains=busca)
                | Q(documento__icontains=busca)
                | Q(motivo__icontains=busca)
                | Q(cliente__nome_cliente__icontains=busca)
            )

        if desde:
            movimentos = movimentos.filter(ocorrido_em__date__gte=desde)
        if ate:
            movimentos = movimentos.filter(ocorrido_em__date__lte=ate)

        totais = movimentos.aggregate(
            registros=Count("pk"),
            entradas=Count("pk", filter=Q(tipo="entrada")),
            saidas=Count("pk", filter=Q(tipo="saida")),
            comprado=Sum(VALOR_DA_COMPRA, filter=Q(tipo="entrada"), output_field=DecimalField(max_digits=22, decimal_places=2)),
            consumido=Sum("variacao_valor", filter=Q(tipo="saida")),
            ajustes=Sum("variacao_valor", filter=Q(tipo="ajuste")),
            sem_custo=Count("pk", filter=Q(tipo__in=["saida", "ajuste"], variacao_valor__isnull=True)),
            sem_preco=Count("pk", filter=Q(tipo="entrada", valor_unitario__isnull=True)),
            estimados=Count("pk", filter=Q(custo_estimado=True)),
        )
        pagina = Paginator(movimentos, 48).get_page(request.GET.get("page"))
        movimentos = list(pagina.object_list)
        filtros = request.GET.copy()
        filtros.pop("page", None)

        ctx = {
            "movimentos": movimentos,
            "pagina": pagina,
            "filtros_url": filtros.urlencode(),
            "tipos": MovimentoEstoque.Tipo.choices,
            "tipo_ativo": tipo,
            "busca": busca,
            "desde": desde.isoformat() if desde else "",
            "ate": ate.isoformat() if ate else "",
            "total_movimentos": totais["registros"],
            "total_entradas": totais["entradas"],
            "total_saidas": totais["saidas"],
            "valor_comprado": totais["comprado"] or Decimal("0.00"),
            "custo_saidas": -(totais["consumido"] or Decimal("0.00")),
            "valor_ajustes": totais["ajustes"] or Decimal("0.00"),
            "sem_custo": totais["sem_custo"],
            "sem_preco": totais["sem_preco"],
            "estimados": totais["estimados"],
            "clientes": Cliente.objects.filter(ativo=True).order_by("nome_cliente"),
            "saidas_sem_cliente": movimentos and sum(1 for m in movimentos if m.tipo == "saida" and not m.cliente_id) or 0,
            "superusuario": bool(request.user.is_superuser),
        }
        return render(request, "saidas_estoque.html", ctx)


class BuscaClientesEstoqueView(EstoqueInternoRequiredMixin, View):
    """Busca remota do estoque, com a mesma ficha usada no orçamento."""
    LIMITE = 20

    def get(self, request):
        termo = (request.GET.get("q") or "").strip()[:80]
        clientes = Cliente.objects.filter(ativo=True).select_related("parceiro").prefetch_related("enderecos")
        if termo:
            clientes = svc_clientes.buscar(clientes, termo).order_by("nome_cliente")
        else:
            clientes = clientes.order_by("nome_cliente")
        resposta = JsonResponse({
            "status": "sucesso",
            "opcoes": [svc_clientes.opcao_de_busca(c) for c in clientes[:self.LIMITE]],
        })
        resposta["Cache-Control"] = "private, max-age=60"
        return resposta


# ======================================================================
# DASHBOARD DO ESTOQUE
# ======================================================================
class DashboardEstoqueView(EstoqueInternoRequiredMixin, View):
    def get(self, request):
        estoques = list(
            EstoqueMaterial.objects
            .select_related("material", "material__tipo_material", "fornecedor")
        )

        investido = sum((e.valor_total for e in estoques), Decimal("0.00"))

        por_tipo = {}
        for item in estoques:
            chave = (
                item.material.tipo_material.descricao
                if item.material.tipo_material else "Sem tipo"
            )
            atual = por_tipo.setdefault(
                chave, {"nome": chave, "valor": Decimal("0.00"), "pecas": 0},
            )
            atual["valor"] += item.valor_total
            atual["pecas"] += item.quantidade

        for linha in por_tipo.values():
            # String com ponto: vai direto pro width do CSS, e em pt-BR
            # o template localizaria o float para "12,5" -- que a regra
            # de estilo descarta.
            fatia = float(linha["valor"] / investido * 100) if investido else 0.0
            linha["percentual"] = f"{fatia:.1f}"

        por_fornecedor = (
            MovimentoEstoque.objects.filter(tipo=MovimentoEstoque.Tipo.ENTRADA)
            .values("fornecedor_nome")
            .annotate(valor=Sum(VALOR_DA_COMPRA, output_field=DecimalField(max_digits=22, decimal_places=2)), itens=Count("id"))
            .order_by("-valor")[:8]
        )

        limite = timezone.now() - timezone.timedelta(days=30)

        ctx = {
            "total_locais": len(estoques),
            "total_pecas": sum(e.quantidade for e in estoques),
            "valor_investido": investido,
            "criticos": [
                e for e in estoques if e.situacao == EstoqueMaterial.CRITICO
            ],
            "mais_valiosos": sorted(
                estoques, key=lambda e: e.valor_total, reverse=True,
            )[:10],
            "por_tipo": sorted(
                por_tipo.values(), key=lambda x: x["valor"], reverse=True,
            ),
            "por_fornecedor": por_fornecedor,
            "movimentos_mes": (
                MovimentoEstoque.objects
                .filter(ocorrido_em__gte=limite)
                .select_related("estoque__material", "responsavel")[:12]
            ),
            "comprado_no_mes": sum(
                (
                    m.valor_total or Decimal("0.00")
                    for m in MovimentoEstoque.objects.filter(
                        ocorrido_em__gte=limite,
                        tipo=MovimentoEstoque.Tipo.ENTRADA,
                    )
                ),
                Decimal("0.00"),
            ),
        }
        return render(request, "dashboard_estoque.html", ctx)


# ======================================================================
# TELAS EXISTENTES
# ======================================================================
# ======================================================================
# PEDIDOS E VENDAS DA LOJA
# ======================================================================
# O SELO CONTAVA UMA TABELA E A TELA MOSTRAVA OUTRA.
#
# A bolinha do menu sempre contou `core.Pedido` -- o pedido que o cliente
# faz no site, que é o que a palavra "pedido" significa para quem usa o
# painel. Estas duas telas, porém, listavam `CentralPedidos` e
# `CentralVendas`, tabelas internas de uma época anterior que nunca
# receberam uma linha sequer.
#
# O resultado era o pior tipo de defeito: o menu dizia "6 pedidos", a
# pessoa clicava e encontrava "Nenhum pedido na central". Nada estava
# quebrado a ponto de dar erro -- só não era o mesmo assunto. E como as
# duas fontes nunca se cruzavam, nenhum teste percebia.
#
# Agora as telas leem a MESMA tabela que o selo conta. `tests_pedidos.py`
# compara os dois números e reprova se voltarem a divergir.
class VendasView(FinanceiroInternoRequiredMixin, View):
    """As vendas: as do site (pedido pago) e as do painel.

    UM FUNIL SÓ (LEIA-ME-V10, seção 89). O pedido do site vira venda no
    pagamento aprovado e o orçamento no 100% pago -- a mesma `core.Venda`,
    uma por origem. A linha mostra o tempo de produção (lido da origem) e
    imprime as etiquetas das máquinas.

    A VENDA DE ORÇAMENTO. "Terminando o pagamento 100% deve registrar como
    venda": o orçamento quitado ganha uma `core.Venda` (ver
    `Orcamento.registrar_pagamento`), já confirmada -- o dinheiro foi
    anotado por quem recebeu. Ela aparece aqui com o cliente e o número do
    orçamento, e a etiqueta "Orçamento" separa as duas origens.
    """

    POR_PAGINA = 36

    def get(self, request):
        consulta = (
            Venda.objects
            .select_related(
                "pedido", "pedido__cliente__user",
                "orcamento", "orcamento__cliente",
            )
            .order_by("-criacao", "-id")
        )
        # Abre no que a bolinha conta, como em Pedidos: quem entra aqui
        # quer ver o que ainda espera confirmação, não o histórico.
        filtro = (request.GET.get("filtro") or "a_confirmar").strip()
        if filtro == "a_confirmar":
            consulta = consulta.filter(confirmado=False)
        elif filtro == "confirmadas":
            consulta = consulta.filter(confirmado=True)

        pagina = Paginator(consulta, self.POR_PAGINA).get_page(
            request.GET.get("page")
        )
        return render(request, "vendas_inner.html", {
            "vendas": pagina.object_list,
            "page_obj": pagina,
            "total_registros": pagina.paginator.count,
            "filtro_ativo": filtro,
            "valor_confirmado": Venda.objects.filter(confirmado=True).aggregate(
                soma=Sum("valor_pago"),
            )["soma"] or Decimal("0.00"),
            "cartoes": (
                ("a_confirmar", "A confirmar",
                 Venda.objects.filter(confirmado=False).count(),
                 "bi-hourglass-split", "yellow", "É o que a bolinha conta"),
                ("confirmadas", "Confirmadas",
                 Venda.objects.filter(confirmado=True).count(),
                 "bi-check2-circle", "green", "Toque para filtrar"),
                ("todas", "Tudo", Venda.objects.count(),
                 "bi-list-ul", "blue", "Toque para filtrar"),
            ),
        })


class MetricasDeVendasView(FinanceiroInternoRequiredMixin, View):
    """As métricas de venda unificadas: site, orçamento e serviços (seção 147).

    Só leitura, para o Financeiro e a Gestão (a mesma porta da tela de
    Vendas). O período vem de um chip; os números, de `metricas_vendas`.
    """

    def get(self, request):
        from . import metricas_vendas

        periodo = metricas_vendas.ler_periodo(request.GET.get("periodo"))
        contexto = metricas_vendas.apurar(periodo)
        contexto["chips_periodo"] = [
            {"chave": chave, "rotulo": rotulo, "ativo": chave == periodo}
            for chave, rotulo, _dias in metricas_vendas.PERIODOS
        ]
        return render(request, "metricas_vendas_inner.html", contexto)


class PedidosView(FinanceiroInternoRequiredMixin, View):
    POR_PAGINA = 36

    #: Mesma definição de "em aberto" que a central de avisos usa para
    #: contar. Duas listas para o mesmo conceito acabam divergindo, e foi
    #: exatamente o que aconteceu aqui.
    ENCERRADOS = ("finalizado", "cancelado")

    def get(self, request):
        consulta = (
            Pedido.objects
            # a venda vem junto: a linha diz "venda #12" sem uma consulta
            # por pedido (LEIA-ME-V10, seção 89)
            .select_related("cliente__user", "venda", "producao")
            # a lista de montagem de cada pedido (seção 112), sem consulta por linha
            .prefetch_related("itens", "producao__unidades")
            .order_by("-criacao", "-id")
        )
        filtro = (request.GET.get("filtro") or "abertos").strip()
        if filtro == "abertos":
            consulta = consulta.exclude(status__in=self.ENCERRADOS)
        elif filtro == "finalizados":
            consulta = consulta.filter(status="finalizado")
        elif filtro == "cancelados":
            consulta = consulta.filter(status="cancelado")

        pagina = Paginator(consulta, self.POR_PAGINA).get_page(
            request.GET.get("page")
        )
        # O ANDAMENTO DE CADA LINHA: os passos que a folha oferece a partir
        # da situação de agora (views_funil). Já em JSON, no atributo do
        # botão -- abrir a folha não pergunta nada ao servidor.
        import json

        from .views_funil import opcoes_de_andamento, transportadoras_para_envio

        pedidos = list(pagina.object_list)
        for pedido in pedidos:
            pedido.opcoes_andamento = json.dumps(
                opcoes_de_andamento(pedido), ensure_ascii=False,
            )
            # O acesso reverso sem venda levanta DoesNotExist; o
            # `select_related` já trouxe a resposta, e aqui ela vira None.
            pedido.venda_da_linha = getattr(pedido, "venda", None)
            # a fila e a etapa de agora na fábrica (lista de montagem, seção 112)
            from .montagem import producao_vista_do_pedido

            pedido.producao_vista = producao_vista_do_pedido(pedido)
        abertos = Pedido.objects.exclude(status__in=self.ENCERRADOS).count()
        return render(request, "pedidos_inner.html", {
            "pedidos": pedidos,
            # os chips da folha do envio (seção 106): só a página que tem
            # um pedido com frete a caminho, ou a caminho de sair, precisa
            "transportadoras_envio": (
                transportadoras_para_envio()
                if any(not p.retirada and p.status in Pedido.SITUACOES_PAGAS for p in pedidos)
                else []
            ),
            "page_obj": pagina,
            "total_registros": pagina.paginator.count,
            "filtro_ativo": filtro,
            "cartoes": (
                ("abertos", "Em aberto", abertos, "bi-hourglass-split", "yellow"),
                ("finalizados", "Finalizados",
                 Pedido.objects.filter(status="finalizado").count(),
                 "bi-check2-circle", "green"),
                ("cancelados", "Cancelados",
                 Pedido.objects.filter(status="cancelado").count(),
                 "bi-x-circle", "red"),
                ("todos", "Tudo", Pedido.objects.count(), "bi-list-ul", "blue"),
            ),
        })


class ManutencaoInnerView(ManutencaoInternoRequiredMixin, View):
    def get(self, request):
        from . import fragmento
        from .sincronia import revisao_modulo
        revisao_lista = revisao_modulo(request.user, "manutencoes")
        pagina = Paginator(
            Manutencao.objects
            .select_related("usuario__user", "brinquedo")
            .order_by("-criado_em", "-id"),
            36,
        ).get_page(request.GET.get("page"))
        return fragmento.responder(request, "manutencao_inner.html", "partes/manutencoes_lista.html", {
            "manutencoes": pagina.object_list,
            "page_obj": pagina,
            "total_registros": pagina.paginator.count,
            "revisao_lista": revisao_lista,
        })
