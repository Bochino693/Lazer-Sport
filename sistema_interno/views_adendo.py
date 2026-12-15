"""As telas do painel para o ADENDO de um documento já assinado (LEIA-ME-V10, 172).

O dono pediu o adendo no contrato; o contrato que JÁ foi assinado não muda.
O caminho: "Gerar adendo" no cartão do documento assinado (o contrato do
orçamento ou a ordem de serviço), que cria um documento curto, só com o
adendo (`documento_adendo.py`). Ele tem a tela dele, com o MESMO cartão
(o QR, o link único de 24 horas, o WhatsApp, o "já assinou?" a cada 10
segundos, o diário, o assinado com o traço e o PDF) e o mesmo script.

QUEM PODE. O mesmo que no documento original: no orçamento, quem gera o
documento (`orcamentos_editar_comercial`, com a carteira do Ambulante);
na O.S., quem edita a O.S. A VIA (o PDF) é leitura: abre também para o
Financeiro, como a do original.
"""

from __future__ import annotations

from django.core.exceptions import PermissionDenied
from django.http import JsonResponse
from django.shortcuts import get_object_or_404, render
from django.template.loader import render_to_string
from django.urls import reverse
from django.views.generic import View

from . import documento_adendo as adendos
from . import documento_assinatura as svc
from .context_processors import invalidar_avisos
from .models import DocumentoAssinatura, Orcamento
from .permissoes import capacidades, limitar_orcamentos
from .utils import ErroDeFormulario
from .validacoes import mascarar_documento
from .views import InternoRequiredMixin
from .views_documento_assinatura import (
    _conversa_whatsapp,
    _sem_cache,
    marca_do_diario,
    pode_documento,
    pode_ver_a_via,
    resposta_do_link,
)

URLCONF = "sistema_interno.urls"


def pode_mexer_no_original(user, original, *, leitura=False) -> bool:
    """A permissão do documento original (gera/acompanha, ou só lê a via)."""
    acesso = capacidades(user)
    if original.orcamento_id:
        if not (pode_ver_a_via(user) if leitura else pode_documento(user)):
            return False
        return limitar_orcamentos(user, Orcamento.objects.filter(pk=original.orcamento_id)).exists()
    if original.ordem_servico_id:
        return acesso["ordens_servico"] and (leitura or acesso["ordens_servico_editar"])
    return False


def pagina_do_original(original) -> str:
    if original.orcamento_id:
        return reverse("documento_assinatura_inner", args=[original.orcamento_id], urlconf=URLCONF)
    return reverse("assinatura_os_inner", args=[original.ordem_servico_id], urlconf=URLCONF)


def contexto_dos_adendos(request, original, *, orcamento=None) -> dict:
    """O bloco "Adendos" do cartão de um documento ASSINADO (uma consulta)."""
    if original is None or not original.assinado or original.adendo_de_id or original.pedido_id:
        return {"pode_adendo": False, "adendos": []}
    lista = adendos.adendos_para_o_cartao(original)
    sugestao = observacao = ""
    falta_no_papel = False
    if orcamento is not None:
        from .contrato import texto_livre

        sugestao = texto_livre(orcamento.adendo_contrato)
        observacao = texto_livre(orcamento.observacoes)
        # o adendo escrito no orçamento que não está no papel assinado (nem
        # num adendo): o cartão lembra e o "Gerar adendo" já vem com ele
        no_papel = ((original.conteudo or {}).get("adendo") or {}).get("texto") or ""
        assinados = {item["texto"] for item in lista if item["assinado"]}
        falta_no_papel = bool(sugestao) and sugestao != no_papel and sugestao not in assinados
    return {
        "pode_adendo": True,
        "adendos": lista,
        "url_gerar_adendo": reverse("adendo_gerar", args=[original.pk], urlconf=URLCONF),
        "sugestao_adendo": sugestao,
        "sugestao_observacao": observacao,
        "adendo_falta_no_papel": falta_no_papel,
    }


class GerarAdendoView(InternoRequiredMixin, View):
    """POST: o adendo do documento assinado. Devolve o caminho da tela dele."""

    def post(self, request, pk):
        original = get_object_or_404(
            DocumentoAssinatura.objects.select_related("orcamento", "ordem_servico", "adendo_de"), pk=pk,
        )
        # a permissão é a do documento de origem (o de um adendo é o original
        # dele; o serviço recusa o "adendo de adendo" com a frase da tela)
        dono = original.adendo_de if original.adendo_de_id else original
        if not pode_mexer_no_original(request.user, dono):
            raise PermissionDenied("O adendo é de quem gera o documento original.")
        try:
            adendo = adendos.gerar_adendo(original, request.POST.get("texto"), request.user)
        except ErroDeFormulario as erro:
            from .assinatura_representante import erro_em_json

            corpo = erro_em_json(erro)
            corpo.setdefault("titulo", "O adendo não saiu")
            corpo.setdefault("campo", "")
            return JsonResponse(corpo, status=409)
        invalidar_avisos(request.user)
        return JsonResponse({
            "status": "sucesso",
            "msg": "Adendo gerado. Mande o link para o cliente assinar.",
            "documento": adendo.pk,
            "url": adendos.urls_do_adendo(adendo.pk)["pagina"],
        })


class _BaseAdendo(InternoRequiredMixin, View):
    so_leitura = False

    def adendo(self, request, pk):
        adendo = get_object_or_404(
            DocumentoAssinatura.objects.select_related(
                "adendo_de", "adendo_de__orcamento", "adendo_de__ordem_servico", "criado_por",
            ),
            pk=pk, adendo_de__isnull=False,
        )
        if not pode_mexer_no_original(request.user, adendo.adendo_de, leitura=self.so_leitura):
            raise PermissionDenied("O adendo é de quem cuida do documento original.")
        return adendo

    @staticmethod
    def telefone(original) -> str:
        if original.orcamento_id:
            return original.orcamento.whatsapp_destinatario
        if original.ordem_servico_id:
            return original.ordem_servico.whatsapp_destinatario
        return ""

    def contexto(self, request, adendo):
        original = adendo.adendo_de
        conteudo = adendo.conteudo or {}
        return {
            "documento": adendo,
            "original": original,
            "conteudo": conteudo,
            "e_adendo": True,
            "e_servico": False,
            "e_contrato": False,
            "situacao_cartao": adendo.situacao,
            "motivo_suspensao": "",
            "urls": {**adendos.urls_do_adendo(adendo.pk), "lista": pagina_do_original(original)},
            "url_original": pagina_do_original(original),
            "validade_minutos": svc.VALIDADE_DO_LINK // 60,
            "validade_segundos": svc.VALIDADE_DO_LINK,
            "validade_texto": svc.prazo_do_link(),
            "validade_relogio": svc.relogio_do_prazo(svc.VALIDADE_DO_LINK),
            "diario": svc.linhas_do_diario(adendo),
            "cliente_com_o_contrato": svc.aberto_agora(adendo),
            "marca_do_diario": marca_do_diario(adendo),
            "whatsapp_cliente": self.telefone(original),
            "assinatura_img": svc.assinatura_data_url(adendo),
            "documento_assinante": (
                mascarar_documento(adendo.assinante_documento) if adendo.assinante_documento else ""
            ),
        }

    def partes_html(self, request, adendo):
        contexto = self.contexto(request, adendo)
        return {
            "html": render_to_string("documento_assinatura/cartao.html", contexto, request=request),
            "resumo": render_to_string("documento_assinatura/resumo_adendo.html", contexto, request=request),
        }


class AdendoInnerView(_BaseAdendo):
    """A tela do adendo: o cartão (QR, link único, WhatsApp, assinado e PDF)."""

    def get(self, request, pk):
        adendo = self.adendo(request, pk)
        return _sem_cache(render(request, "adendo_inner.html", self.contexto(request, adendo)))


class LinkAdendoView(_BaseAdendo):
    """O link de 24 horas do adendo (o vigente: um só, seção 172)."""

    def get(self, request, pk):
        return JsonResponse({"status": "erro", "msg": "Use POST."}, status=405)

    def post(self, request, pk):
        adendo = self.adendo(request, pk)
        if not adendo.aguardando:
            return JsonResponse({
                "status": "erro",
                "msg": (
                    "Este adendo já foi assinado." if adendo.assinado
                    else "Este adendo foi substituído por outro: abra o mais novo."
                ),
                "situacao": adendo.situacao,
            }, status=409)
        return resposta_do_link(
            request, adendo, telefone=self.telefone(adendo.adendo_de), conversa=_conversa_whatsapp,
        )


class EstadoAdendoView(_BaseAdendo):
    """O que o cartão pergunta a cada 10 segundos: já assinou?"""

    def get(self, request, pk):
        adendo = self.adendo(request, pk)
        corpo = {
            "status": "sucesso",
            "documento": adendo.pk,
            "situacao": adendo.situacao,
            "assinado": adendo.assinado,
            "diario": marca_do_diario(adendo),
        }
        mudou = (
            str(adendo.pk) != request.GET.get("documento", "")
            or adendo.situacao != request.GET.get("situacao", "")
            or ("diario" in request.GET and request.GET.get("diario", "") != corpo["diario"])
        )
        corpo["mudou"] = mudou
        if mudou:
            corpo.update(self.partes_html(request, adendo))
            if adendo.assinado:
                corpo["msg"] = f"{adendo.assinante_nome} assinou o adendo."
        resposta = JsonResponse(corpo)
        resposta["Cache-Control"] = "no-store"
        return resposta


class ViaAdendoView(_BaseAdendo):
    """A via do adendo para imprimir ou salvar em PDF (a mesma folha do cliente)."""

    so_leitura = True

    def get(self, request, pk):
        adendo = self.adendo(request, pk)
        from core.views_assinatura import contexto_da_folha

        contexto = contexto_da_folha(adendo, painel=True)
        original = adendo.adendo_de
        pode_cartao = pode_mexer_no_original(request.user, original)
        contexto["voltar_url"] = (
            adendos.urls_do_adendo(adendo.pk)["pagina"] if pode_cartao
            else reverse("assinaturas_inner", urlconf=URLCONF)
        )
        contexto["imprimir_ao_abrir"] = request.GET.get("imprimir") == "1"
        return _sem_cache(render(request, "assinatura_via.html", contexto))

