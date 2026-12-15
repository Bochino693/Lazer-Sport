"""Os avisos de "falta a assinatura do representante" no painel (LEIA-ME-V10, seção 174).

O dono: "que vergonha mandar pro cliente e a dele não vir assinada; todo
documento gerado já deve vir com a assinatura dele no lugar." Sem a
assinatura cadastrada em Dados do contrato, nenhum documento é gerado e
nenhuma proposta é enviada (`assinatura_representante.exigir`). Aqui mora o
que AVISA antes de alguém tentar:

  * `faixa_do_representante`: a faixa fixa no alto de toda tela do painel,
    para a Gestão, o Comercial e a Produção (e, na tela Assinaturas, para
    quem a abre);
  * `sem_representante`: o que o cartão do documento (orçamento, O.S. e
    adendo) precisa para avisar e deixar de pedir link.

Lê o cache de cinco minutos da assinatura (`cadastrada()`), que salvar e
remover limpam na hora: nenhuma consulta a mais por tela. A faixa nunca
derruba a tela.
"""

from __future__ import annotations

import logging

from django import template

register = template.Library()
log = logging.getLogger(__name__)

#: telas em que a faixa só repetiria o que está embaixo
SEM_FAIXA = {"dados_contrato_inner"}


def _pode_cadastrar(acesso) -> bool:
    return bool(acesso.get("dados_contrato") or acesso.get("superusuario"))


@register.inclusion_tag("partes/faixa_representante.html", takes_context=True)
def faixa_do_representante(context):
    vazio = {"mostrar": False}
    request = context.get("request")
    usuario = getattr(request, "user", None)
    if not getattr(usuario, "is_authenticated", False):
        return vazio
    try:
        from sistema_interno import assinatura_representante as ar
        from sistema_interno.permissoes import capacidades

        rota = getattr(getattr(request, "resolver_match", None), "url_name", "") or ""
        if rota in SEM_FAIXA:
            return vazio
        acesso = capacidades(usuario)
        quem = (
            acesso.get("gestao") or acesso.get("orcamentos_editar_comercial")
            or acesso.get("producao") or acesso.get("superusuario")
            or (rota == "assinaturas_inner" and acesso.get("assinaturas"))
        )
        if not quem or ar.cadastrada():
            return vazio
        return {
            "mostrar": True,
            "pode": _pode_cadastrar(acesso),
            "url": ar.url_dados_contrato(),
            "titulo": ar.TITULO_FALTA,
        }
    except Exception:  # noqa: BLE001 -- a faixa nunca derruba a tela
        log.exception("Faixa da assinatura do representante não pôde ser montada")
    return vazio


@register.simple_tag(takes_context=True)
def sem_representante(context, documento=None, orcamento=None):
    """{"falta", "pode", "url", "papel_atrasado"} para o cartão do documento.

    `papel_atrasado`: o contrato do orçamento que espera assinatura ficou para
    trás do pedido (salvar não o refez porque falta a assinatura) -- só é
    calculado quando falta a assinatura.
    """
    from sistema_interno import assinatura_representante as ar
    from sistema_interno.permissoes import capacidades

    try:
        falta = not ar.cadastrada()
    except Exception:  # noqa: BLE001
        falta = False
    if not falta:
        return {"falta": False}
    if documento is not None and getattr(documento, "assinado", False):
        # o assinado continua como está (com a assinatura que tinha)
        return {"falta": False}
    request = context.get("request")
    acesso = capacidades(getattr(request, "user", None)) if request is not None else {}
    atrasado = False
    if documento is not None and orcamento is not None and getattr(documento, "aguardando", False):
        try:
            from sistema_interno import documento_assinatura as svc

            atrasado = not svc.mesmo_papel(orcamento, documento)
        except Exception:  # noqa: BLE001 -- na dúvida, sem a linha a mais
            atrasado = False
    return {
        "falta": True,
        "pode": _pode_cadastrar(acesso),
        "url": ar.url_dados_contrato(),
        "papel_atrasado": atrasado,
    }
