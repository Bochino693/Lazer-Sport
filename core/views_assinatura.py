"""A página em que o CLIENTE assina, no telefone dele, o termo de compra.

Mora no `core` pelo mesmo motivo da proposta (ver `views_orcamento.py`): o
painel responde em interno.lazersport.com.br, atrás de login de equipe, e
o cliente não tem login. Aqui a página sai no site, aberta, e quem abre a
porta é o link de 24 horas gerado pelo painel.

O QUE SUSTENTA ISSO (o resto está em `sistema_interno/documento_assinatura.py`):

  * o link é um `TimestampSigner` com sal próprio, preso ao id e ao hash do
    documento: não se fabrica, não se aproveita de outro documento e morre
    em 24 horas -- conferido ao ABRIR e de novo ao ENVIAR;
  * a página mostra o documento daquele link e mais nada: nenhum outro
    orçamento, nenhum id de cadastro, nenhum caminho para o painel;
  * o envio leva o CSRF do Django, passa por um freio curto por IP e trava
    a linha do documento: duas abas assinando juntas, só a primeira grava;
  * assinado, o documento não se assina de novo -- o link vira o
    comprovante, com a cópia para baixar.
"""

from __future__ import annotations

import logging
import time
from datetime import datetime, timezone as dt_timezone

from django.conf import settings
from django.db import transaction
from django.http import Http404, JsonResponse
from django.shortcuts import get_object_or_404, redirect, render
from django.urls import reverse
from django.utils import timezone
from django.views.decorators.http import require_http_methods

from core.registro_cadastro import ip_da_requisicao
from sistema_interno import documento_assinatura as svc
from sistema_interno.documento_servico import numero_do_documento, papel_curto
from sistema_interno.models import DocumentoAssinatura
from sistema_interno.validacoes import mascarar_documento

log = logging.getLogger(__name__)


def _cabecalhos(resposta):
    """Página de link pessoal: fora do cache, fora do Google, sem vazar o link.

    `Referrer-Policy` porque o token está no endereço: um clique para fora
    (o WhatsApp da empresa) não pode levar o link junto no cabeçalho.
    """
    resposta["Cache-Control"] = "no-store"
    resposta["X-Robots-Tag"] = "noindex, nofollow"
    resposta["Referrer-Policy"] = "no-referrer"
    return resposta


def _contato_empresa():
    return {
        "whatsapp_empresa": getattr(settings, "ORCAMENTO_WHATSAPP", ""),
        "telefone_empresa": getattr(settings, "ORCAMENTO_TELEFONE", ""),
    }


def codigo_do_documento(documento) -> str:
    """"Contrato nº 0012/2026 · LS-7K3QX9 · integridade 3f2a9c1b0e".

    O que identifica o papel em qualquer folha impressa: o número (o do
    orçamento), o código que o cliente digita em Meus pedidos e o começo
    do SHA-256 -- quem tiver uma folha solta acha o resto.
    """
    conteudo = documento.conteudo or {}
    orcamento = conteudo.get("orcamento") or {}
    if svc.e_adendo(conteudo):
        # o adendo (seção 172): "Adendo 0012/2026-A1 · LS-7K3QX9 · integridade ..."
        partes = [f"Adendo {conteudo.get('numero', '')}".strip()]
        codigo = (conteudo.get("original") or {}).get("codigo")
        if codigo:
            partes.append(codigo)
        if documento.hash_conteudo:
            partes.append(f"integridade {documento.hash_conteudo[:10]}")
        return " · ".join(partes)
    if svc.e_servico(conteudo):
        # a ordem de serviço (seção 124): "Ordem de serviço OS-00042/2026 · ..."
        partes = [f"Ordem de serviço {numero_do_documento(conteudo)}".strip()]
        if conteudo.get("codigo"):
            partes.append(conteudo["codigo"])
        if documento.hash_conteudo:
            partes.append(f"integridade {documento.hash_conteudo[:10]}")
        return " · ".join(partes)
    partes = [
        f"{'Contrato' if svc.e_contrato(conteudo) else 'Documento'} nº {orcamento.get('numero', '')}".strip(),
    ]
    if orcamento.get("codigo"):
        partes.append(orcamento["codigo"])
    if documento.hash_conteudo:
        partes.append(f"integridade {documento.hash_conteudo[:10]}")
    return " · ".join(partes)


def _lado_da_empresa(documento, conteudo):
    """A assinatura do representante e os nomes do lado da empresa, quando ela entra."""
    from sistema_interno import assinatura_representante

    imagem = assinatura_representante.para_o_documento(documento)
    if not imagem:
        return {
            "assinatura_representante_img": "", "assinatura_representante_nota": "",
            "representante_nome": "", "representante_empresa": "",
        }
    # os nomes são os do retrato (o documento guarda quem o assinava pela
    # empresa); o documento antigo, sem eles, usa os de Dados do contrato
    parte = conteudo.get("vendedor") or conteudo.get("prestador") or {}
    nome, empresa = parte.get("representante_nome") or "", parte.get("nome_fantasia") or ""
    if not nome or not empresa:
        from sistema_interno.models import DadosContrato

        dados = DadosContrato.atual()
        nome, empresa = nome or dados.representante_nome, empresa or dados.nome_fantasia
    return {
        "assinatura_representante_img": imagem,
        "assinatura_representante_nota": assinatura_representante.NOTA,
        "representante_nome": nome,
        "representante_empresa": empresa,
    }


def contexto_da_folha(documento, *, painel=False):
    """O que a folha do documento precisa, no painel e no site.

    O CPF/CNPJ do cliente sai inteiro só no painel. Na página do link ele
    aparece mascarado: é justamente o número que o cliente digita para
    assinar, e mostrá-lo inteiro ali transformaria a conferência em cópia.
    """
    conteudo = documento.conteudo or {}
    cliente = conteudo.get("cliente") or {}
    documento_cliente = cliente.get("documento", "")
    return {
        "documento": documento,
        "doc": conteudo,
        "painel": painel,
        "e_contrato": svc.e_contrato(conteudo),
        # O ADENDO de um documento assinado (seção 172): a página fala dele.
        "e_adendo": svc.e_adendo(conteudo),
        # A ORDEM DE SERVIÇO (seção 124): a página fala dela, e o número é
        # o da O.S. (ou o do orçamento de manutenção).
        "e_servico": svc.e_servico(conteudo),
        "numero_documento": numero_do_documento(conteudo),
        "papel_curto": papel_curto(conteudo),
        # O código que vai no rodapé de cada página impressa e no pé da folha.
        "codigo_contrato": codigo_do_documento(documento),
        "cliente_documento": (
            documento_cliente if painel or not documento_cliente
            else mascarar_documento(documento_cliente)
        ),
        "assinatura_img": svc.assinatura_data_url(documento),
        # A ASSINATURA DO REPRESENTANTE DA EMPRESA (LEIA-ME-V10, seções 152 e
        # 173): desenhada na hora, no documento assinado (os antigos também)
        # e no que espera o cliente -- as prévias. Nada é gravado no
        # documento (o retrato e os hashes não mudam).
        **_lado_da_empresa(documento, conteudo),
        "assinante_documento": (
            svc.documento_pontuado(documento.assinante_documento) if painel
            else mascarar_documento(documento.assinante_documento)
        ) if documento.assinante_documento else "",
        **_contato_empresa(),
    }


def _tela_de_aviso(request, situacao, documento=None, *, status, mensagem="", motivo=""):
    """Expirou, foi trocado ou não existe: uma tela de app, e não um erro."""
    numero = ""
    if documento is not None:
        numero = numero_do_documento(documento.conteudo)
    contexto = {
        "estado": situacao,
        "e_servico": documento is not None and svc.e_servico(documento.conteudo),
        "e_adendo": documento is not None and svc.e_adendo(documento.conteudo),
        "numero": numero,
        "mensagem_extra": mensagem,
        # Por que o termo está suspenso: "aprovacao" ou "pagamento" (ver
        # `documento_assinatura.motivo_da_suspensao`).
        "motivo": motivo,
        "prazo_do_link": svc.prazo_do_link(),
        **_contato_empresa(),
    }
    return _cabecalhos(render(request, "assinatura_publica.html", contexto, status=status))


def _resposta_de_envio(request, situacao, documento, *, status, mensagem):
    """O POST que não grava: JSON para o formulário, ou a tela de aviso."""
    if request.headers.get("Accept", "").startswith("application/json"):
        corpo = {"ok": False, "situacao": situacao, "msg": mensagem}
        if situacao == "assinado" and documento is not None:
            corpo["destino"] = reverse("documento_assinado_publico", args=[documento.codigo_publico])
        return _cabecalhos(JsonResponse(corpo, status=status))
    if situacao == "assinado" and documento is not None:
        return redirect("documento_assinado_publico", codigo=documento.codigo_publico)
    return _tela_de_aviso(request, situacao, documento, status=status, mensagem=mensagem)


STATUS_DA_SITUACAO = {"expirado": 410, "substituido": 410, "suspenso": 410, "invalido": 404, "revisao": 409}

#: Sem a assinatura do representante cadastrada (LEIA-ME-V10, seção 174).
MENSAGEM_REVISAO = (
    "Documento em revisão: ele não pode ser assinado agora. Nada foi salvo; "
    "peça um novo link ao atendente."
)


def _sem_representante() -> bool:
    """O documento que espera o cliente fica BLOQUEADO enquanto não houver
    assinatura do representante cadastrada: o cliente nunca assina um papel
    sem a assinatura da empresa (lido do banco, não do cache)."""
    from sistema_interno import assinatura_representante

    return not assinatura_representante.cadastrada(no_banco=True)


@require_http_methods(["GET", "POST"])
def assinar_documento(request, token):
    if request.method == "POST":
        return _enviar_assinatura(request, token)

    leitura = svc.ler_link(token)
    if leitura.situacao == "assinado":
        return redirect("documento_assinado_publico", codigo=leitura.documento.codigo_publico)
    ate = _liberado(request, leitura)
    if not ate:
        return _tela_de_aviso(
            request, leitura.situacao, leitura.documento,
            status=STATUS_DA_SITUACAO[leitura.situacao],
            motivo=leitura.motivo,
        )
    if _sem_representante():
        return _tela_de_aviso(request, "revisao", leitura.documento, status=STATUS_DA_SITUACAO["revisao"])
    if leitura.valido:
        # O APARELHO QUE ABRIU NÃO PRECISA DE LINK NOVO: tem TEMPO_PARA_ASSINAR
        # para ler e assinar (o painel para de girar o QR e anota no diário).
        # Com o link valendo 24 horas, o prazo do aparelho é o do próprio
        # link (seção 136): o relógio da página não zera em 30 minutos com
        # o link ainda bom. A marca da sessão segura quem estiver com o
        # contrato aberto quando o link vencer.
        ate = max(leitura.expira_em, svc.liberar_aparelho(request.session, leitura.documento))
        svc.registrar_abertura(leitura.documento, request.META.get("HTTP_USER_AGENT", ""))

    contexto = contexto_da_folha(leitura.documento)
    contexto.update({
        "estado": "assinar",
        "token": token,
        # O relógio da página: até quando ESTE aparelho assina, em ms. O
        # navegador desconta a diferença do relógio dele (`agora`).
        "expira_em_ms": ate * 1000,
        "segundos_restantes": max(0, ate - int(time.time())),
        # O QUE O CLIENTE LÊ é o prazo do LINK (seção 172): o mesmo em
        # qualquer aparelho e o mesmo que o painel mostra. A folga do
        # aparelho que já abriu (TEMPO_PARA_ASSINAR) fica em silêncio.
        **_prazo_da_pagina(leitura.expira_em if leitura.valido else ate),
    })
    return _cabecalhos(render(request, "assinatura_publica.html", contexto))


def _prazo_da_pagina(ate) -> dict:
    """O que a página de assinar escreve sobre o prazo: "até quando" em data
    e hora e o prazo em palavras. Sem relógio na tela (seção 136)."""
    return {
        "assinar_ate": timezone.localtime(datetime.fromtimestamp(ate, tz=dt_timezone.utc)),
        "prazo_do_link": svc.prazo_do_link(),
    }


def _liberado(request, leitura) -> int:
    """Até quando (s) este aparelho assina: o link válido, ou o aparelho que já abriu.

    O link vencido NÃO barra quem já estava com o contrato aberto neste
    navegador (sessão) -- desde que o documento seja a mesma versão e não
    tenha sido substituído nem suspenso (`ler_link` diz isso antes do
    relógio). Para os outros, o link vencido continua vencido.
    """
    if leitura.valido:
        return leitura.expira_em
    if leitura.situacao == "expirado" and leitura.documento is not None:
        return svc.aparelho_liberado(request.session, leitura.documento)
    return 0


def _enviar_assinatura(request, token):
    ip, _ = ip_da_requisicao(request)
    if svc.tentativas_estouradas(ip):
        return _resposta_de_envio(
            request, "limite", None, status=429,
            mensagem="Muitas tentativas seguidas. Espere alguns minutos e tente de novo.",
        )

    with transaction.atomic():
        leitura = svc.ler_link(token, bloquear=True)
        documento = leitura.documento
        if leitura.situacao == "assinado":
            quando = documento.assinado_em
            return _resposta_de_envio(
                request, "assinado", documento, status=409,
                mensagem=(
                    "Este documento já foi assinado"
                    + (f" em {quando:%d/%m/%Y}" if quando else "")
                    + ". Nada foi alterado."
                ),
            )
        if not leitura.valido and not _liberado(request, leitura):
            mensagens = {
                "expirado": "O tempo do link acabou antes do envio. Nada foi salvo: peça um novo link ao atendente.",
                "substituido": (
                    "Este link foi trocado por um link novo do mesmo documento. Nada foi salvo; peça o link novo ao atendente."
                    if leitura.motivo == "link" else
                    "Este link é de uma versão anterior do contrato: o pedido foi atualizado e o contrato refeito. Nada foi salvo; peça o link novo ao atendente."
                ),
                "suspenso": (
                    "Este documento está suspenso: o pagamento do pedido mudou. Nada foi salvo; fale com o atendente."
                    if leitura.motivo == "pagamento" else
                    "Esta ordem de serviço está suspensa: a O.S. foi cancelada ou trocada por uma versão nova. Nada foi salvo; fale com o atendente."
                    if leitura.motivo == "ordem" else
                    "Este documento está suspenso: o pedido mudou depois que ele saiu. Nada foi salvo; fale com o atendente."
                ),
                "invalido": "Link inválido. Nada foi salvo.",
            }
            return _resposta_de_envio(
                request, leitura.situacao, documento,
                status=STATUS_DA_SITUACAO[leitura.situacao],
                mensagem=mensagens[leitura.situacao],
            )

        # SEM A ASSINATURA DA EMPRESA, NINGUÉM ASSINA (seção 174). A linha da
        # assinatura fica travada até gravar: um "Remover" ao mesmo tempo espera.
        from sistema_interno import assinatura_representante

        try:
            assinatura_representante.exigir(travar=True)
        except assinatura_representante.FaltaAssinatura:
            return _resposta_de_envio(
                request, "revisao", documento, status=STATUS_DA_SITUACAO["revisao"],
                mensagem=MENSAGEM_REVISAO,
            )

        try:
            nome, cpf_cnpj = svc.conferir_campos(
                documento,
                nome=request.POST.get("nome"),
                cpf_cnpj=request.POST.get("documento"),
                concordo=request.POST.get("concordo") in ("1", "on", "true"),
            )
            png = svc.png_da_assinatura(request.POST.get("assinatura"))
        except svc.AssinaturaRecusada as recusa:
            # no diário de bordo: o que travou o cliente (sem o CPF digitado)
            svc.anotar(documento, "recusa", campo=recusa.campo, motivo=str(recusa)[:120])
            corpo = {"ok": False, "situacao": "campo", "campo": recusa.campo, "msg": str(recusa)}
            if request.headers.get("Accept", "").startswith("application/json"):
                return _cabecalhos(JsonResponse(corpo, status=400))
            contexto = contexto_da_folha(documento)
            ate = _liberado(request, leitura)
            contexto.update({
                "estado": "assinar",
                "token": token,
                "expira_em_ms": ate * 1000,
                "segundos_restantes": max(0, ate - int(time.time())),
                **_prazo_da_pagina(leitura.expira_em if leitura.valido else ate),
                "erro": str(recusa),
                "erro_campo": recusa.campo,
                "nome_tentado": request.POST.get("nome", "")[:160],
                "documento_tentado": request.POST.get("documento", "")[:20],
            })
            return _cabecalhos(render(request, "assinatura_publica.html", contexto, status=400))

        svc.assinar(
            documento,
            nome=nome,
            cpf_cnpj=cpf_cnpj,
            png=png,
            ip=ip,
            navegador=request.META.get("HTTP_USER_AGENT", ""),
        )

    # O telefone da equipe toca -- e nada disso pode virar erro para o
    # cliente, que acabou de assinar.
    try:
        from sistema_interno.notificacoes import avisar_documento_assinado

        avisar_documento_assinado(documento)
    except Exception:
        log.exception("Não consegui avisar a equipe da assinatura do documento %s", documento.pk)

    destino = reverse("documento_assinado_publico", args=[documento.codigo_publico]) + "?pronto=1"
    if request.headers.get("Accept", "").startswith("application/json"):
        return _cabecalhos(JsonResponse({"ok": True, "destino": destino}))
    return redirect(destino)


@require_http_methods(["GET"])
def documento_assinado(request, codigo):
    """O comprovante: "assinado em ...", a folha com a assinatura e o PDF.

    Só existe para documento assinado. O código é aleatório (UUID4), como o
    token da proposta: é a cópia do cliente, e quem tem o link a abre.
    """
    documento = get_object_or_404(
        DocumentoAssinatura.objects.select_related("orcamento", "ordem_servico"),
        codigo_publico=codigo,
    )
    if not documento.assinado:
        raise Http404("Documento ainda não assinado.")
    contexto = contexto_da_folha(documento)
    contexto.update({
        "estado": "assinado",
        "acabou_de_assinar": request.GET.get("pronto") == "1",
        "imprimir_ao_abrir": request.GET.get("imprimir") == "1",
    })
    return _cabecalhos(render(request, "assinatura_publica.html", contexto))
