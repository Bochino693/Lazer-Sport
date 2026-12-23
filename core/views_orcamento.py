"""A página de orçamento que o CLIENTE abre.

Mora no `core`, e não no `sistema_interno`, por um motivo prático: o painel
interno responde em interno.lazersport.com.br, atrás de login de equipe.
Uma página hospedada lá seria inalcançável para o cliente. Aqui ela sai no
site principal, aberta, identificada apenas pelo token do orçamento.

O QUE ISSO SIGNIFICA PARA A SEGURANÇA. Quem tem o link vê a proposta e pode
responder por ela — é o mesmo contrato de um link de rastreio ou de uma
fatura por e-mail, e é o que faz o cliente não precisar de senha. O que
sustenta isso:

  * o token tem 192 bits de aleatoriedade (`gerar_token_orcamento`), então
    não se chega a um orçamento chutando o de outro;
  * a página não expõe nada além da própria proposta — sem cliente, sem
    histórico, sem link para o painel;
  * a resposta é registrada uma única vez. Recebido o "aprovo", o mesmo
    link vira comprovante e para de aceitar mudança;
  * proposta vencida não aceita resposta. Vencimento é regra comercial, e
    quem reabre é a equipe, dando nova validade.
"""

import json
import logging

from django.conf import settings
from django.core.exceptions import ObjectDoesNotExist
from django.db import transaction
from django.templatetags.static import static
from django.http import Http404
from django.shortcuts import get_object_or_404, redirect, render
from django.utils import timezone
from django.views.decorators.http import require_http_methods
from django.views.generic import View

from . import arena, variantes
from .impressao import densidade, peso_do_documento
from .objetos_3d import tabela_pronta
from sistema_interno.templatetags.interno_extras import estatico
from core.models import EnderecoEmpresa
from core.email_utils import cnpj_empresa, dados_bancarios_empresa, nome_empresa
from sistema_interno import orcamento_do_projeto
from sistema_interno.models import Orcamento
from sistema_interno.assinaturas import criar_aceite, documento_mascarado
from sistema_interno.validacoes import documento_valido, tipo_documento
from sistema_interno.utils import endereco_do_site


def carregar_orcamento_exibicao(*, bloquear=False, **filtros):
    """Busca a proposta pelo token, já com o que a página desenha.

    prefetch dos itens e do brinquedo de cada item: sem isso a página faz
    uma consulta por linha só para mostrar a foto, que é justamente o que
    mais aparece num orçamento grande.
    """
    consulta = (
        Orcamento.objects
        .select_related("cliente", "responsavel", "aceite_eletronico")
        .prefetch_related(
            "cliente__enderecos",
            "itens__brinquedo",
            # A galeria tipada entra junto: é dela que sai a capa do
            # brinquedo cadastrado pelo painel (ver `ItemOrcamento.imagem`),
            # e sem o prefetch a página voltaria a consultar por linha.
            "itens__brinquedo__imagens_brinquedo",
            "itens__produto",
            "itens__peca__imagem_peca_reposicao",
            # O objeto 3D do brinquedo (o "Ver em 3D" da linha): trazido
            # junto, e só quando a tabela existe (ver `objetos_3d`).
            *(("itens__brinquedo__objeto_3d",) if tabela_pronta() else ()),
        )
    )
    if bloquear:
        # SÓ A LINHA DO ORÇAMENTO (`of=("self",)`). O cliente, o
        # responsável e o aceite vêm por LEFT OUTER JOIN (os três podem
        # faltar), e o PostgreSQL recusa "FOR UPDATE" no lado anulável de
        # um JOIN: sem o `of`, TODA resposta do cliente na página da
        # proposta (aprovar, pedir ajustes, recusar) estourava 500 no ar
        # -- e passava nos testes, porque o SQLite ignora a trava inteira.
        # Ver LEIA-ME-V10, seção 111.
        consulta = consulta.select_for_update(of=("self",))
    return get_object_or_404(consulta, **filtros)


def _carregar(token):
    return carregar_orcamento_exibicao(token=token)


def modelo_3d_do_item(item):
    """O endereço do .glb da linha da proposta ("" quando ela não tem 3D).

    O CLIENTE VÊ O QUE ESTÁ COMPRANDO, NÃO SÓ A FOTO. A linha que tem objeto
    3D ganha o "Ver em 3D": girar, aproximar e trocar as cores, como na
    página do brinquedo -- a conversa sai de "é parecido com a foto" para
    "é isto aqui".

    A regra é a da página do brinquedo (`views.modelo_3d_da_vitrine`): o
    objeto do cadastro vence, tirado no painel não aparece, e sem cadastro
    vale o objeto que o site fez para a máquina, pelo nome. Linha de
    produção ou escrita à mão acha o 3D pelo nome da descrição; peça de
    reposição não tem. Nunca derruba a proposta: sem 3D, segue a foto.
    """
    try:
        if item.brinquedo_id and item.brinquedo:
            from .views import modelo_3d_da_vitrine

            # o produto com adesivos sem 3D próprio (o Basquete Home): o 3D do adesivo que tem
            return modelo_3d_da_vitrine(item.brinquedo) or next(
                (m["url"] for m in variantes.modelos_do_item(item)), "")
        if item.peca_id:
            return ""
        modelo = arena.modelo_da_maquina(item.descricao or "")
        return estatico(modelo["arquivo"]) if modelo else ""
    except Exception:
        logging.getLogger(__name__).exception("Proposta %s: o 3D do item %s não abriu", item.orcamento_id, item.pk)
        return ""


def itens_em_3d(orcamento):
    """Quantas linhas da proposta abrem em 3D (a mensagem do WhatsApp avisa).

    NA LISTA, NENHUMA CONSULTA A MAIS. A lista do painel monta a mensagem de
    cada proposta e já traz os itens por prefetch (com o brinquedo e o
    objeto 3D dele): aqui se usa esse cache, e não uma consulta por linha.
    Fora dela (a janela de envio de uma proposta só), consulta própria, com
    o objeto 3D junto.
    """
    if "itens" in getattr(orcamento, "_prefetched_objects_cache", {}):
        itens = orcamento.itens.all()
    else:
        from sistema_interno.models import ItemOrcamento

        itens = (
            ItemOrcamento.objects.filter(orcamento=orcamento)
            .select_related("brinquedo")
            .prefetch_related(*(("brinquedo__objeto_3d",) if tabela_pronta() else ()))
        )
    return sum(1 for item in itens if modelo_3d_do_item(item))


def contexto_orcamento(orcamento, *, previsualizacao=False, request=None):
    """Dados compartilhados pela página pública e pela prévia interna."""
    itens = list(orcamento.itens.all())
    com_adesivos = variantes.produtos_com_adesivos()
    for item in itens:
        item.modelo_3d = modelo_3d_do_item(item)
        # os adesivos (LEIA-ME 72): o produto é um só, com um 3D por adesivo para trocar no "Ver em 3D"
        modelos = variantes.modelos_do_item(item, com_adesivos)
        item.adesivos3d = json.dumps([{"nome": m["nome"], "url": m["url"]} for m in modelos]) if modelos else ""
        if not item.modelo_3d and modelos:
            item.modelo_3d = modelos[0]["url"]
        # na prévia da equipe, a linha do projeto 3D que ainda espera o valor (seção 204)
        item.sem_valor = previsualizacao and orcamento_do_projeto.sem_valor(orcamento, item)
    endereco_cliente = (
        orcamento.cliente.endereco_principal
        if orcamento.cliente_id and orcamento.cliente else None
    )
    empresa = EnderecoEmpresa.objects.filter(ativo=True).first()
    responsavel = "Equipe Lazer & Sport"
    if orcamento.responsavel_id and orcamento.responsavel:
        responsavel = (
            orcamento.responsavel.get_full_name().strip()
            or orcamento.responsavel.username
        )

    # CARTÃO DE PRÉ-VISUALIZAÇÃO DO LINK.
    #
    # No WhatsApp a proposta chega como um link, e link cru parece spam.
    # Com as marcas Open Graph abaixo o aplicativo desenha um cartão com
    # a foto do primeiro brinquedo, o número da proposta e o total -- que
    # é o mais perto de "mandar a imagem junto" que uma conversa aberta
    # pelo próprio atendente permite.
    def _endereco_da_foto(item):
        # A foto vive no Cloudinary. Se a chave da conta não estiver
        # configurada nesta hospedagem, montar o endereço levanta erro --
        # e uma proposta não pode deixar de abrir para o cliente porque a
        # miniatura do WhatsApp falhou. Sem foto, entra a logo.
        try:
            imagem = item.imagem
            return imagem.url if imagem else ""
        except Exception:
            return ""

    imagem_previa = ""
    for item in itens:
        imagem_previa = _endereco_da_foto(item)
        if imagem_previa:
            break
    if not imagem_previa:
        imagem_previa = static("images/logoofi.png")

    # O ENDEREÇO DO CARTÃO É O CANÔNICO, não o host de quem abriu.
    #
    # `request.build_absolute_uri` devolveria o host da vez -- com www ou
    # sem, http em desenvolvimento, o domínio interno numa prévia. O
    # WhatsApp guarda o cartão pela og:url, então dois hosts para a mesma
    # proposta viram dois cartões, e um deles aponta para um endereço que
    # o servidor de pré-visualização do aplicativo não alcança.
    base_publica = endereco_do_site(request) if request is not None else ""
    endereco_publico = (
        f"{base_publica}{orcamento.caminho_publico}"
        if base_publica and orcamento.token
        else (request.build_absolute_uri() if request is not None else "")
    )
    if base_publica and not imagem_previa.startswith("http"):
        imagem_previa = f"{base_publica}{imagem_previa}"
    elif request is not None and not imagem_previa.startswith("http"):
        imagem_previa = request.build_absolute_uri(imagem_previa)

    try:
        aceite = orcamento.aceite_eletronico
    except ObjectDoesNotExist:
        aceite = None

    # A PROPOSTA SAI ASSINADA PELA LAZER & SPORT (LEIA-ME-V10, seção 174): o
    # bloco do fim, com a assinatura do representante (desenhada na hora, a
    # de Dados do contrato), o nome dele e o da fábrica. Sem assinatura
    # cadastrada a proposta já enviada continua abrindo, sem o bloco; o
    # envio novo é que fica barrado (views_gestao.acao_enviar).
    from sistema_interno.assinatura_representante import bloco_da_proposta

    assinatura_empresa = bloco_da_proposta()

    contexto = {
        "orcamento": orcamento,
        "itens": itens,
        "assinatura_empresa": assinatura_empresa,
        # na prévia do painel, a falta vira a tarja que avisa que não sai
        "falta_assinatura_empresa": previsualizacao and not assinatura_empresa,
        # QUÃO APERTADA A FOLHA PRECISA SAIR. Ver `core/impressao.py`.
        #
        # O peso conta o documento inteiro, e não só os itens: uma
        # proposta de três itens com uma página de observações ocupa mais
        # folha do que uma de dez itens secos.
        "densidade_folha": densidade(peso_do_documento(
            itens=len(itens),
            textos=(orcamento.observacoes,),
            com_pagamento=True,
            # o bloco assinado do fim (seção 174) também ocupa folha
            com_assinatura=bool(assinatura_empresa),
        )),
        "imagem_previa": imagem_previa,
        "endereco_publico": endereco_publico,
        "empresa": empresa,
        "empresa_nome": nome_empresa(),
        "empresa_cnpj": cnpj_empresa(),
        "dados_bancarios": dados_bancarios_empresa(),
        # O CONTATO DA PROPOSTA É O DA EMPRESA, não o de quem montou.
        #
        # A ordem aqui é deliberada: a configuração da hospedagem manda,
        # e o cadastro de endereço só entra se ela estiver vazia. Era o
        # contrário, e a proposta saía com o telefone pessoal gravado num
        # cadastro antigo -- o cliente ligava para a pessoa errada.
        "telefone_empresa": (
            getattr(settings, "ORCAMENTO_TELEFONE", "")
            or (empresa.telefone if empresa else "")
        ),
        "whatsapp_empresa": getattr(settings, "ORCAMENTO_WHATSAPP", ""),
        "email_empresa": getattr(settings, "ORCAMENTO_EMAIL", ""),
        "instagram_empresa": getattr(settings, "ORCAMENTO_INSTAGRAM", ""),
        "endereco_cliente": endereco_cliente,
        "responsavel_nome": responsavel,
        "previsualizacao": previsualizacao,
        # o espaço do cliente em 3D, quando a proposta saiu de um projeto e o link está ligado (seção 204)
        "espaco_3d": orcamento_do_projeto.para_o_cliente(orcamento),
        "quantidade_itens": sum(item.quantidade for item in itens),
        # quantas linhas abrem em 3D: o aviso no topo dos itens e a janela do visor
        "itens_3d": sum(1 for item in itens if item.modelo_3d),
        "subtotal": orcamento.subtotal,
        "total": orcamento.total,
        # o desconto digitado, ou a diferença até o valor final combinado
        "desconto_aplicado": orcamento.desconto_aplicado,
        "acrescimo_aplicado": orcamento.acrescimo_aplicado,
        "vencido": orcamento.vencido,
        "respondido": orcamento.respondido,
        "aceite": aceite,
        "aceite_documento_mascarado": documento_mascarado(aceite),
        "dias_para_vencer": orcamento.dias_para_vencer,
        # A proposta só aceita resposta enquanto está viva: já respondida
        # vira comprovante, vencida precisa de nova validade dada pela
        # equipe. O template usa isto para decidir entre mostrar os botões
        # ou explicar por que eles não estão lá.
        "pode_responder": (
            not previsualizacao
            and orcamento.status == Orcamento.Status.AGUARDANDO_RESPOSTA
            and not orcamento.vencido
        ),
        "hoje": timezone.localdate(),
    }
    return contexto


class OrcamentoPublicoView(View):
    """Apresenta a proposta e recebe a decisão do cliente."""

    template_name = "orcamento_publico.html"

    def get(self, request, token):
        orcamento = _carregar(token)

        # Rascunho não tem link para ninguém: se a equipe ainda está
        # montando a proposta, o cliente não deveria estar vendo. 404 e não
        # 403 de propósito — para quem tem o link, a página simplesmente
        # ainda não existe.
        if orcamento.status == Orcamento.Status.RASCUNHO:
            raise Http404("Orçamento ainda não enviado.")

        return render(
            request,
            self.template_name,
            contexto_orcamento(orcamento, request=request),
        )

    def post(self, request, token):
        with transaction.atomic():
            # Trava só esta proposta. Duas abas podem clicar juntas, mas
            # apenas a primeira grava; a outra reencontra a resposta pronta.
            orcamento = carregar_orcamento_exibicao(token=token, bloquear=True)

            contexto = contexto_orcamento(orcamento, request=request)
            if not contexto["pode_responder"]:
                return redirect("orcamento_publico", token=token)

            decisao = (request.POST.get("decisao") or "").strip()
            if decisao not in ("aprovar", "ajustes", "recusar"):
                contexto["erro"] = "Escolha aprovar, pedir ajustes ou recusar a proposta."
                return render(request, self.template_name, contexto, status=400)

            nome = (request.POST.get("nome") or "").strip()
            contexto["nome_tentado"] = nome
            contexto["documento_tentado"] = (
                request.POST.get("documento_assinante") or ""
            ).strip()
            contexto["consentimento_tentado"] = (
                request.POST.get("consentimento_aceite") or ""
            ) in ("1", "on")
            if not nome:
                contexto["erro"] = "Escreva seu nome para registrar a resposta."
                contexto["decisao_tentada"] = decisao
                return render(request, self.template_name, contexto, status=400)

            if decisao == "aprovar":
                documento = (request.POST.get("documento_assinante") or "").strip()
                if not documento_valido(documento):
                    contexto["erro"] = (
                        f"{tipo_documento(documento).capitalize()} inválido. "
                        "Confira os caracteres e os dígitos verificadores."
                    )
                    contexto["decisao_tentada"] = decisao
                    return render(request, self.template_name, contexto, status=400)
                if (request.POST.get("consentimento_aceite") or "") not in ("1", "on"):
                    contexto["erro"] = "Marque a confirmação para aprovar eletronicamente."
                    contexto["decisao_tentada"] = decisao
                    return render(request, self.template_name, contexto, status=400)

            if decisao == "ajustes":
                orcamento.status = Orcamento.Status.EM_NEGOCIACAO
                orcamento.respondido_em = timezone.now()
                orcamento.respondido_por = nome[:120]
                orcamento.motivo_negociacao = (
                    request.POST.get("motivo") or ""
                ).strip()
                if not orcamento.motivo_negociacao:
                    contexto["erro"] = "Conte o que precisa mudar para prepararmos outra versão."
                    contexto["decisao_tentada"] = decisao
                    return render(request, self.template_name, contexto, status=400)
                orcamento.save(update_fields=[
                    "status", "respondido_em", "respondido_por",
                    "motivo_negociacao", "atualizado",
                ])
            else:
                orcamento.registrar_resposta(
                    aprovado=decisao == "aprovar",
                    nome=nome,
                    motivo=request.POST.get("motivo") or "",
                )
                if decisao == "aprovar":
                    criar_aceite(
                        orcamento,
                        request,
                        nome=nome,
                        documento=request.POST.get("documento_assinante") or "",
                    )

        # O TELEFONE DA EQUIPE TOCA AGORA.
        #
        # Quem está na estrada montando um brinquedo não tem o painel
        # aberto: sem isso, um "aprovado" fica parado até alguém sentar na
        # bancada, e nesse meio-tempo a data pode ser vendida de novo.
        #
        # Nada disso pode atrapalhar o cliente. Ele acabou de decidir, a
        # resposta já está gravada, e um serviço de push fora do ar não
        # pode virar tela de erro para ele -- por isso o try largo.
        try:
            from sistema_interno.notificacoes import avisar_resposta_do_cliente

            avisar_resposta_do_cliente(orcamento)
        except Exception:
            logging.getLogger(__name__).exception(
                "Não consegui avisar a equipe sobre a resposta do orçamento %s",
                orcamento.pk,
            )

        # Redireciona em vez de renderizar: sem isso, atualizar a página
        # reenviaria o formulário, e o cliente veria um aviso do navegador
        # perguntando se quer responder de novo a uma proposta já decidida.
        return redirect("orcamento_publico", token=token)


# A view é de classe, mas a rota fica mais legível assim, e é o formato que
# o resto de core/urls.py usa.
orcamento_publico = require_http_methods(["GET", "POST"])(
    OrcamentoPublicoView.as_view()
)
