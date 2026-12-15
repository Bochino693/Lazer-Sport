"""As telas do painel para o documento de assinatura do orçamento aprovado.

A regra de negócio mora em `documento_assinatura.py`; aqui fica só o que o
painel mostra e o que ele pede:

  * a tela do documento (o cartão com o QR, o relógio de 24 horas, o link,
    o WhatsApp e, depois, o "Assinado por ..." com o PDF);
  * gerar (e gerar de novo, enquanto ninguém assinou);
  * o link -- UM SÓ por documento (seção 172): o cartão recebe o vigente
    em qualquer PC; um novo só quando ele vence ou no "Gerar novo link";
  * o estado, que o cartão consulta a cada 10 segundos enquanto está aberto;
  * a via para imprimir ou salvar em PDF.

QUEM PODE. A mesma permissão de editar o orçamento no bloco comercial
(`orcamentos_editar_comercial`: Vendas, Ambulante e Gestão), que é a de
enviar a proposta ao cliente -- mandar o termo para assinar é o mesmo
gesto. E a mesma carteira: o Ambulante só vê os orçamentos dele
(`limitar_orcamentos`), inclusive por URL direta.
"""

from __future__ import annotations

from urllib.parse import quote

from django.conf import settings
from django.core.exceptions import PermissionDenied
from django.http import JsonResponse
from django.shortcuts import get_object_or_404, redirect, render
from django.template.loader import render_to_string
from django.urls import reverse
from django.utils import timezone
from django.views.generic import View

from . import contrato
from . import documento_assinatura as svc
from . import documento_servico
from .etapas_do_pedido import etapas as etapas_do_pedido
from .context_processors import invalidar_avisos
from .models import DocumentoAssinatura, Orcamento
from .permissoes import capacidades, limitar_orcamentos
from .utils import ErroDeFormulario, endereco_do_site, pede_json
from .validacoes import mascarar_documento
from .views import OrcamentoInternoRequiredMixin

URLCONF = "sistema_interno.urls"


def pode_documento(user) -> bool:
    """Quem gera, renova e acompanha o documento de assinatura."""
    return capacidades(user)["orcamentos_editar_comercial"]


def _sem_cache(resposta):
    """O cartão nunca vem do cache: um QR guardado seria um link vencido.

    A navegação do painel guarda as telas que visitou e antecipa as que o
    dedo encosta (ls-soft-navigation.js). `no-store` tira esta tela dos
    dois -- e o link em si nem vem no HTML: o cartão o pede ao abrir.
    """
    resposta["Cache-Control"] = "no-store"
    resposta["X-LS-No-Store"] = "1"
    return resposta


#: A cara do cartão mora no serviço, porque a lista de orçamentos e a
#: janela do orçamento dizem a mesma palavra (ver `views_gestao`).
situacao_do_cartao = svc.situacao_do_cartao


def _conversa_whatsapp(telefone, mensagem):
    from .views_gestao import OrcamentosInnerView

    return OrcamentosInnerView.conversa_whatsapp(telefone, mensagem)


def pode_ver_a_via(user) -> bool:
    """Quem LÊ e imprime o documento do orçamento: quem o gera (Comercial) e
    quem vê as assinaturas dos orçamentos (o Financeiro, seção 138)."""
    return pode_documento(user) or capacidades(user)["assinaturas_orcamentos"]


class _BaseDocumento(OrcamentoInternoRequiredMixin, View):
    #: Só a via (ler e imprimir) abre para quem não gera o documento.
    so_leitura = False

    def orcamento(self, request, pk):
        if not (pode_ver_a_via(request.user) if self.so_leitura else pode_documento(request.user)):
            raise PermissionDenied(
                "O documento de assinatura pertence a quem edita o orçamento (Comercial)."
            )
        return get_object_or_404(
            limitar_orcamentos(
                request.user,
                # Itens, O.S. e produção já vêm junto: a tela (régua, total,
                # retrato do contrato) lia os itens até 7 vezes, e cada
                # leitura custa uma viagem ao banco (~170 ms no ar).
                Orcamento.objects
                .select_related("cliente", "responsavel", "ordem_servico", "producao")
                .prefetch_related("itens"),
            ),
            pk=pk,
        )

    @staticmethod
    def urls(orcamento):
        return {
            "pagina": reverse("documento_assinatura_inner", args=[orcamento.pk], urlconf=URLCONF),
            "link": reverse("documento_assinatura_link", args=[orcamento.pk], urlconf=URLCONF),
            "estado": reverse("documento_assinatura_estado", args=[orcamento.pk], urlconf=URLCONF),
            "via": reverse("documento_assinatura_via", args=[orcamento.pk], urlconf=URLCONF),
            "lista": reverse("orcamentos_inner", urlconf=URLCONF),
        }

    def contexto_cartao(self, request, orcamento, documento):
        conteudo = (documento.conteudo if documento else None) or {}
        # O que impede o CONTRATO de sair (os dados do vendedor, a forma de
        # pagamento): o cartão de "Gerar" mostra a lista e trava o botão; o
        # servidor recusa do mesmo jeito (`documento_assinatura.gerar`).
        observacoes = (
            contrato.observacoes(orcamento)
            if documento is None and orcamento.status == Orcamento.Status.APROVADO
            else []
        )
        # O PAPEL (seção 124): contrato de compra e venda ou ordem de serviço
        # de manutenção. Os chips do "Gerar" chegam com a sugestão dos itens.
        modelo_sugerido, motivo_sugestao = ("", "")
        if documento is None and orcamento.status == Orcamento.Status.APROVADO:
            modelo_sugerido, motivo_sugestao = documento_servico.sugestao_do_orcamento(orcamento)
        return {
            "modelos": documento_servico.MODELOS,
            "modelo_sugerido": modelo_sugerido,
            "motivo_sugestao": motivo_sugestao,
            "e_servico": svc.e_servico(conteudo),
            "pendencias": [],
            "observacoes_contrato": observacoes,
            # A Cláusula 3ª de um contrato gerado agora (o lugar único do prazo).
            "prazo_entrega": contrato.prazo_de_entrega_do_orcamento(orcamento),
            "pode_dados_contrato": capacidades(request.user)["dados_contrato"],
            "url_dados_contrato": reverse("dados_contrato_inner", urlconf=URLCONF),
            "e_contrato": svc.e_contrato(conteudo),
            "orcamento": orcamento,
            "documento": documento,
            "situacao_cartao": situacao_do_cartao(orcamento, documento),
            "motivo_suspensao": (
                svc.motivo_da_suspensao(documento, orcamento)
                if documento is not None and not documento.assinado else ""
            ),
            "conteudo": conteudo,
            # O orçamento mudou depois do documento (o adendo, as observações):
            # o cartão avisa e oferece o "Gerar de novo" (seção 172).
            "mudancas_do_orcamento": svc.mudancas_do_orcamento(orcamento, documento),
            "urls": self.urls(orcamento),
            "validade_minutos": svc.VALIDADE_DO_LINK // 60,
            "validade_segundos": svc.VALIDADE_DO_LINK,
            "validade_texto": svc.prazo_do_link(),
            "validade_relogio": svc.relogio_do_prazo(svc.VALIDADE_DO_LINK),
            # o diário de bordo e o cliente com o contrato aberto (seção 109)
            "diario": svc.linhas_do_diario(documento) if documento else [],
            "cliente_com_o_contrato": svc.aberto_agora(documento),
            "marca_do_diario": marca_do_diario(documento),
            "tempo_para_assinar_min": svc.TEMPO_PARA_ASSINAR // 60,
            "whatsapp_cliente": orcamento.whatsapp_destinatario,
            "assinatura_img": svc.assinatura_data_url(documento) if documento else "",
            "documento_assinante": (
                mascarar_documento(documento.assinante_documento)
                if documento and documento.assinante_documento else ""
            ),
            # Sem documento, o resumo mostra o orçamento de agora.
            "itens": [] if documento else list(orcamento.itens.all()),
            # A régua do pedido (seção 117): as seis fases e o próximo passo.
            "etapas": etapas_do_pedido(orcamento, request.user, tela="contrato"),
            # O documento ASSINADO ganha os adendos (seção 172): a lista e o
            # "Gerar adendo" (uma consulta, só no assinado).
            **self._adendos(request, orcamento, documento),
        }

    @staticmethod
    def _adendos(request, orcamento, documento):
        if documento is None or not documento.assinado:
            return {"pode_adendo": False, "adendos": []}
        from .views_adendo import contexto_dos_adendos

        return contexto_dos_adendos(request, documento, orcamento=orcamento)

    def partes_html(self, request, orcamento, documento):
        """O cartão e o resumo, renderizados para o JSON trocar na tela."""
        contexto = self.contexto_cartao(request, orcamento, documento)
        return {
            "html": render_to_string("documento_assinatura/cartao.html", contexto, request=request),
            "resumo": render_to_string("documento_assinatura/resumo.html", contexto, request=request),
            "etapas": render_to_string("partes/etapas_do_pedido.html", contexto, request=request),
        }


class DocumentoAssinaturaInnerView(_BaseDocumento):
    """A tela do documento: o cartão, e o "Gerar" (POST)."""

    def get(self, request, pk):
        orcamento = self.orcamento(request, pk)
        documento = svc.documento_atual(orcamento)
        contexto = self.contexto_cartao(request, orcamento, documento)
        return _sem_cache(render(request, "documento_assinatura_inner.html", contexto))

    def post(self, request, pk):
        orcamento = self.orcamento(request, pk)
        if request.POST.get("action") != "gerar":
            return JsonResponse({"status": "erro", "msg": "Ação inválida."}, status=400)
        try:
            documento = svc.gerar(
                orcamento, request.user, modelo=request.POST.get("modelo") or None,
            )
        except ErroDeFormulario as erro:
            if pede_json(request):
                # a janela de app: o título e o botão que resolve (a falta da
                # assinatura do representante leva a Dados do contrato, seção 174)
                from .assinatura_representante import erro_em_json

                return JsonResponse(erro_em_json(erro), status=getattr(erro, "status", None) or 409)
            return redirect(self.urls(orcamento)["pagina"])
        invalidar_avisos(request.user)
        orcamento.refresh_from_db()
        if pede_json(request):
            return JsonResponse({
                "status": "sucesso",
                "msg": "Documento gerado. O link de assinatura já está valendo.",
                "documento": documento.pk,
                **self.partes_html(request, orcamento, documento),
            })
        return redirect(self.urls(orcamento)["pagina"])


class LinkDocumentoAssinaturaView(_BaseDocumento):
    """O link de 24 horas do documento (o vigente, ou um novo quando é a
    hora), com o QR e a conversa do WhatsApp prontos."""

    def get(self, request, pk):
        # Gerar link conta no histórico do documento: só por POST.
        return JsonResponse({"status": "erro", "msg": "Use POST."}, status=405)

    def post(self, request, pk):
        orcamento = self.orcamento(request, pk)
        documento = svc.documento_atual(orcamento)
        if documento is None or not documento.aguardando:
            return JsonResponse({
                "status": "erro",
                "msg": (
                    "Este documento já foi assinado." if documento and documento.assinado
                    else "Gere o documento antes de pedir o link."
                ),
                "situacao": documento.situacao if documento else "",
            }, status=409)

        motivo = svc.motivo_da_suspensao(documento, orcamento)
        if motivo:
            return JsonResponse({
                "status": "erro",
                "msg": (
                    "O orçamento não está mais pago, e este documento (do modelo "
                    "antigo) diz que está. Acerte o pagamento ou gere o "
                    "documento de novo."
                    if motivo == "pagamento" else
                    f"O orçamento não está mais aprovado (hoje: "
                    f"{orcamento.get_status_display().lower()}): não há compra "
                    "para o cliente assinar, e nenhum link sai."
                ),
                "situacao": "suspenso",
            }, status=409)

        return resposta_do_link(
            request, documento,
            telefone=orcamento.whatsapp_destinatario,
            conversa=_conversa_whatsapp,
        )


def resposta_do_link(request, documento, *, telefone, conversa):
    """O JSON do link para o cartão (orçamento e O.S.): o link VIGENTE.

    UM LINK SÓ (seção 172): abrir o cartão em outro PC, atualizar a página
    ou tocar no WhatsApp devolve o mesmo link e o mesmo prazo enquanto ele
    vale (`documento_assinatura.link_vigente`). Um link novo só sai quando
    o vigente venceu ou com `novo=1` -- o "Gerar novo link", que derruba o
    anterior (a folha de confirmação do cartão avisa).
    """
    # SEM A ASSINATURA DO REPRESENTANTE (seção 174), o documento que espera
    # o cliente está bloqueado: nenhum link sai (a página de assinar diria
    # "Documento em revisão"). A janela leva a Dados do contrato.
    from . import assinatura_representante as ar

    if not ar.cadastrada(no_banco=True):
        erro = ar.FaltaAssinatura(
            "Falta a assinatura do representante. Cadastre em Dados do contrato: até lá este "
            "documento fica bloqueado para o cliente assinar e nenhum link sai."
        )
        return JsonResponse({**ar.erro_em_json(erro), "sem_representante": True}, status=409)
    canal = request.POST.get("canal") if request.POST.get("canal") in ("painel", "whatsapp") else "painel"
    novo = request.POST.get("novo") == "1"
    por = ""
    if novo and getattr(request.user, "is_authenticated", False):
        por = request.user.get_full_name() or request.user.get_username()
    vigente = svc.link_vigente(documento, canal=canal, novo=novo, por=por)
    caminho = reverse("documento_assinatura_publico", args=[vigente.token], urlconf=settings.ROOT_URLCONF)
    link = f"{endereco_do_site(request)}{caminho}"
    mensagem = svc.mensagem_whatsapp(documento, link, vigente.expira_em)
    return JsonResponse({
        "status": "sucesso",
        "documento": documento.pk,
        "link": link,
        "qr": svc.qr_svg(link),
        # Milissegundos, como o relógio do navegador conta. O cartão
        # desconta a diferença entre o relógio dele e o do servidor -- e o
        # prazo é o MESMO em todos os PCs (o do link vigente).
        "expira_em": vigente.expira_em * 1000,
        "expira_texto": svc.texto_do_vencimento(vigente.expira_em),
        "agora": int(timezone.now().timestamp() * 1000),
        "validade": svc.VALIDADE_DO_LINK,
        "validade_texto": svc.prazo_do_link(),
        "numero": vigente.numero,
        # saiu agora (o primeiro, o que venceu, ou o "Gerar novo link")?
        "novo": vigente.novo,
        "mensagem": mensagem,
        "whatsapp": conversa(telefone, mensagem),
        "whatsapp_sem_numero": f"https://wa.me/?text={quote(mensagem, safe='')}",
    })


def marca_do_diario(documento) -> str:
    """O que, no diário, merece refazer o cartão: tudo menos os links girados."""
    if documento is None:
        return ""
    eventos = [e for e in (documento.diario or []) if e.get("tipo") != "link"]
    vezes = sum(int(e.get("vezes") or 1) for e in eventos)
    return f"{vezes}-{1 if svc.aberto_agora(documento) else 0}"


class EstadoDocumentoAssinaturaView(_BaseDocumento):
    """O que o cartão pergunta a cada 10 segundos: já assinou?

    Leve de propósito: uma consulta. O HTML do cartão só vem quando muda
    (documento outro, ou outra situação), e é ele que troca o QR pelo
    "Assinado por ..." sem recarregar a tela.
    """

    def get(self, request, pk):
        orcamento = self.orcamento(request, pk)
        documento = svc.documento_atual(orcamento)
        corpo = {
            "status": "sucesso",
            "documento": documento.pk if documento else None,
            "situacao": situacao_do_cartao(orcamento, documento),
            "assinado": bool(documento and documento.assinado),
        }
        visto_doc = request.GET.get("documento", "")
        visto_situacao = request.GET.get("situacao", "")
        # o diário (abriu, recusou...) e o "aberto" também trocam o cartão;
        # os links que ESTE painel gira não (senão o cartão se refaria a cada link)
        corpo["diario"] = marca_do_diario(documento)
        mudou = (
            str(corpo["documento"] or "") != visto_doc
            or corpo["situacao"] != visto_situacao
            or ("diario" in request.GET and request.GET.get("diario", "") != corpo["diario"])
        )
        corpo["mudou"] = mudou
        if mudou:
            corpo.update(self.partes_html(request, orcamento, documento))
            if documento and documento.assinado:
                corpo["msg"] = (
                    f"{documento.assinante_nome} assinou o documento do orçamento "
                    f"#{orcamento.pk}."
                )
            elif documento and visto_doc and str(documento.pk) != visto_doc:
                # Refeito em outra tela (a proposta mudou antes da assinatura,
                # seção 123): o cartão troca, e quem olha fica sabendo.
                corpo["msg"] = (
                    "O contrato foi refeito com o pedido atualizado: o link "
                    "anterior deixou de valer e o novo já está aqui."
                )
        resposta = JsonResponse(corpo)
        resposta["Cache-Control"] = "no-store"
        return resposta


class ViaDocumentoAssinaturaInnerView(_BaseDocumento):
    """A via para imprimir ou salvar em PDF, vista de dentro do painel.

    O projeto não tem biblioteca de PDF (nem weasyprint, nem reportlab):
    a via é uma página pronta para a impressão do navegador, com o botão
    "Salvar em PDF" -- o mesmo caminho da proposta ("Imprimir ou salvar em
    PDF"). Com `?imprimir=1` a janela de impressão abre sozinha: é o
    "Baixar PDF" do cartão.

    É a única tela do documento que o Financeiro abre (`so_leitura`): ele
    lê e imprime o contrato assinado, e volta para a lista das assinaturas.
    """

    so_leitura = True

    def get(self, request, pk):
        orcamento = self.orcamento(request, pk)
        escolhido = request.GET.get("documento", "")
        if escolhido.isdigit():
            documento = get_object_or_404(
                DocumentoAssinatura, pk=int(escolhido), orcamento=orcamento,
            )
        else:
            documento = svc.documento_atual(orcamento)
        if documento is None:
            # sem documento: quem gera vai para o cartão; quem só lê, para a lista
            return redirect(
                self.urls(orcamento)["pagina"] if pode_documento(request.user)
                else reverse("assinaturas_inner", urlconf=URLCONF)
            )

        from core.views_assinatura import contexto_da_folha

        contexto = contexto_da_folha(documento, painel=True)
        contexto["voltar_url"] = (
            self.urls(orcamento)["pagina"] if pode_documento(request.user)
            else reverse("assinaturas_inner", urlconf=URLCONF)
        )
        contexto["imprimir_ao_abrir"] = request.GET.get("imprimir") == "1"
        return _sem_cache(render(request, "assinatura_via.html", contexto))
