"""O ADENDO de um documento JÁ ASSINADO (LEIA-ME-V10, seção 172).

O dono: "Passe meu adendo já para o documento neste da Ana". Um documento
assinado não se altera: o retrato e o hash são a prova do que o cliente
assinou. O caminho certo é um documento NOVO, curto, só com o adendo:

  * referencia o original (o papel, o número, o código, a data de emissão,
    quem assinou e quando, e o SHA-256 dele);
  * tem uma cláusula só -- a cláusula adicional, numerada depois da última
    do original (e dos adendos já assinados) -- e a frase de que as demais
    cláusulas continuam valendo;
  * é assinado pelo MESMO fluxo: o link único de 24 horas, o traço, o CPF
    conferido (o do cadastro ou o de quem assinou o original), a
    assinatura do representante depois de assinado (seção 152), a via e a
    cópia do cliente;
  * aparece na tela Assinaturas (pelo objeto do original), no cartão do
    original e no histórico do orçamento.

ONDE MORA. `DocumentoAssinatura` com `adendo_de` apontando para o original
e SEM origem própria (orçamento, O.S. e pedido vazios): nenhuma regra de
"o documento do orçamento" o confunde com o contrato. Um adendo esperando
assinatura é substituído quando outro é gerado (os links dele morrem); o
assinado fica para sempre.
"""

from __future__ import annotations

import logging

from django.db import transaction
from django.urls import reverse
from django.utils import timezone

from .models import AtividadeOrcamento, DocumentoAssinatura
from .utils import ErroDeFormulario

log = logging.getLogger(__name__)

URLCONF = "sistema_interno.urls"

TIPO = "adendo"
#: Muda quando o TEXTO do adendo mudar (o retrato guarda a versão).
VERSAO_DO_MODELO = "2026-12-adendo1"

AGUARDANDO = DocumentoAssinatura.Situacao.AGUARDANDO
ASSINADO = DocumentoAssinatura.Situacao.ASSINADO
SUBSTITUIDO = DocumentoAssinatura.Situacao.SUBSTITUIDO


def e_adendo(conteudo) -> bool:
    return (conteudo or {}).get("tipo") == TIPO


def origem_do_original(original):
    """("orcamento", orçamento) ou ("ordem", O.S.) -- de onde o original veio."""
    if original.orcamento_id:
        return "orcamento", original.orcamento
    if original.ordem_servico_id:
        return "ordem", original.ordem_servico
    return "", None


def adendos_de(original):
    """Os adendos vivos do original (assinados e o que espera), do mais antigo ao mais novo."""
    return list(
        DocumentoAssinatura.objects
        .filter(adendo_de=original)
        .exclude(situacao=SUBSTITUIDO)
        .defer("assinatura_png")
        .order_by("id")
    )


def _ultima_clausula(original, assinados) -> int:
    """A última cláusula em vigor: a do original (com o adendo dele, se tem) e a dos adendos assinados."""
    from .contrato import ultima_clausula

    conteudo = original.conteudo or {}
    numero = ultima_clausula(conteudo.get("secoes"))
    numero = max(numero, int(((conteudo.get("adendo") or {}).get("numero")) or 0))
    for adendo in assinados:
        numero = max(numero, int((((adendo.conteudo or {}).get("adendo") or {}).get("numero")) or 0))
    return numero


def _papel(conteudo) -> dict:
    """Como o adendo chama o original e as partes."""
    from .documento_assinatura import e_servico

    if e_servico(conteudo):
        return {
            "papel": "Ordem de serviço", "papel_texto": "a ordem de serviço",
            "titulo": "ADENDO À ORDEM DE SERVIÇO", "titulo_curto": "Adendo à ordem de serviço",
            "empresa": "CONTRATADA", "cliente": "CONTRATANTE",
            "do_original": "da ordem de serviço acima identificada",
        }
    from .documento_servico import papel_curto

    papel = papel_curto(conteudo)
    return {
        "papel": papel, "papel_texto": f"o {papel.lower()}",
        "titulo": "ADENDO AO CONTRATO", "titulo_curto": "Adendo ao contrato",
        "empresa": "VENDEDOR", "cliente": "COMPRADOR",
        "do_original": f"do {papel.lower()} acima identificado",
    }


def _data_hora(quando) -> str:
    return timezone.localtime(quando).strftime("%d/%m/%Y às %H:%M") if quando else ""


def retrato_do_adendo(original, texto, *, depois_de, sequencia, dados, quando) -> dict:
    """O papel do adendo, como será assinado. Só texto já escrito."""
    from .contrato import adendo_do_retrato, dados_do_vendedor, data_por_extenso
    from .documento_assinatura import _empresa, documento_pontuado
    from .documento_servico import numero_do_documento
    from .validacoes import chave_documento, documento_valido

    conteudo = original.conteudo or {}
    papel = _papel(conteudo)
    numero_original = numero_do_documento(conteudo)
    codigo = ((conteudo.get("orcamento") or {}).get("codigo") or conteudo.get("codigo") or "")
    versao = (conteudo.get("orcamento") or {}).get("versao") or conteudo.get("versao") or 1
    vendedor = dados_do_vendedor(dados)
    # O COMPRADOR é o do original; o CPF/CNPJ conferido na assinatura é o do
    # cadastro ou, sem ele, o de quem assinou o original.
    cliente = dict(conteudo.get("cliente") or {})
    if not documento_valido(chave_documento(cliente.get("documento", ""))) and original.assinante_documento:
        cliente["documento"] = documento_pontuado(original.assinante_documento)
    assinado_em = _data_hora(original.assinado_em)
    referencia = (
        f"{papel['papel']} nº {numero_original}"
        + (f" (código {codigo})" if codigo else "")
        + (f", emitido em {conteudo.get('emitido_em_texto')}" if conteudo.get("emitido_em_texto") else "")
        + f", assinado eletronicamente por {original.assinante_nome or 'o cliente'}"
        + (f" em {assinado_em}" if assinado_em else "")
        + f", com a integridade SHA-256 {original.hash_conteudo}"
    )
    abertura = (
        f"As partes do {referencia} -- de um lado, {vendedor['nome_fantasia'] or 'a empresa'}"
        + (f" ({vendedor['razao_social']}, CNPJ {vendedor['cnpj']})" if vendedor.get("razao_social") else "")
        + f", na qualidade de {papel['empresa']}, e, do outro lado, {cliente.get('nome') or 'o cliente'}, "
        f"na qualidade de {papel['cliente']} -- resolvem aditá-lo com a cláusula abaixo."
    ).replace(" -- ", " — ")
    return {
        "modelo": VERSAO_DO_MODELO,
        "tipo": TIPO,
        "titulo": papel["titulo"],
        "titulo_curto": papel["titulo_curto"],
        "sequencia": sequencia,
        "numero": f"{numero_original}-A{sequencia}",
        "emitido_em": quando.isoformat(timespec="seconds"),
        "emitido_em_texto": quando.strftime("%d/%m/%Y às %H:%M"),
        "empresa": _empresa(),
        "vendedor": vendedor,
        "prestador": vendedor,
        "partes": {"empresa": papel["empresa"], "cliente": papel["cliente"]},
        "cliente": cliente,
        # o número e o código de sempre (WhatsApp, rodapé, Meus pedidos)
        "orcamento": dict(conteudo.get("orcamento") or {}),
        "ordem": dict(conteudo.get("ordem") or {}),
        "original": {
            "papel": papel["papel"],
            "numero": numero_original,
            "versao": versao,
            "codigo": codigo,
            "emitido_em_texto": conteudo.get("emitido_em_texto", ""),
            "assinado_em_texto": assinado_em,
            "assinante": original.assinante_nome,
            "hash": original.hash_conteudo,
            "codigo_publico": str(original.codigo_publico),
        },
        "abertura": abertura,
        "adendo": adendo_do_retrato(texto, None, depois_de=depois_de),
        "permanece": (
            "Permanecem inalteradas e em pleno vigor todas as demais cláusulas e condições "
            f"{papel['do_original']}, que este adendo passa a integrar."
        ),
        "fecho": "E, por estarem assim justos e contratados, as partes firmam o presente adendo.",
        "local_data": f"{vendedor['cidade']}, {data_por_extenso(quando.date())}" if vendedor.get("cidade") else data_por_extenso(quando.date()),
    }


def gerar_adendo(original, texto, usuario):
    """O adendo do documento ASSINADO: um documento novo, esperando a assinatura.

    O que esperava assinatura (de um adendo anterior) vira substituído na
    mesma transação: os links dele morrem. Recusa, com a frase da tela: o
    original que ainda não foi assinado (o adendo vai no orçamento e no
    "Gerar de novo"), o adendo de um adendo, o texto vazio ou comprido.
    """
    from .contrato import TAMANHO_MAXIMO_DO_ADENDO, texto_livre
    from .documento_assinatura import anotar, hash_do_retrato, registrar_no_historico
    from .models import DadosContrato

    texto = texto_livre(texto, limite=None)
    if not texto:
        raise ErroDeFormulario("Escreva o texto do adendo.", titulo="Falta o texto", campo="texto")
    if len(texto) > TAMANHO_MAXIMO_DO_ADENDO:
        raise ErroDeFormulario(
            f"O adendo tem {len(texto)} caracteres: use no máximo {TAMANHO_MAXIMO_DO_ADENDO}.",
            titulo="Adendo comprido demais", campo="texto",
        )
    with transaction.atomic():
        original = DocumentoAssinatura.objects.select_for_update().get(pk=original.pk)
        if original.adendo_de_id:
            raise ErroDeFormulario(
                "Este já é um adendo. Gere o adendo novo pelo documento original.",
                titulo="Adendo de um adendo",
            )
        if not original.assinado:
            raise ErroDeFormulario(
                "O adendo por documento separado é para o que JÁ foi assinado. Este ainda "
                "espera a assinatura: escreva o adendo no orçamento e use “Gerar de novo”.",
                titulo="Ainda não assinado",
            )
        if original.pedido_id:
            raise ErroDeFormulario("O contrato do pedido do site não recebe adendo pelo painel.")
        # sem a assinatura do representante, nada sai (seção 174)
        from . import assinatura_representante

        assinatura_representante.exigir(travar=True)
        vivos = list(
            DocumentoAssinatura.objects.select_for_update()
            .filter(adendo_de=original).exclude(situacao=SUBSTITUIDO).order_by("id")
        )
        assinados = [doc for doc in vivos if doc.assinado]
        for doc in vivos:
            if not doc.assinado:
                doc.situacao = SUBSTITUIDO
                doc.save(update_fields=["situacao", "atualizado"])
        conteudo = retrato_do_adendo(
            original, texto,
            depois_de=_ultima_clausula(original, assinados),
            sequencia=len(assinados) + 1,
            dados=DadosContrato.atual(),
            quando=timezone.localtime(),
        )
        adendo = DocumentoAssinatura.objects.create(
            adendo_de=original,
            conteudo=conteudo,
            hash_conteudo=hash_do_retrato(conteudo),
            criado_por=usuario if getattr(usuario, "is_authenticated", False) else None,
        )
    por = (usuario.get_full_name() or usuario.username) if getattr(usuario, "is_authenticated", False) else "equipe"
    rotulo = conteudo["adendo"]["rotulo"].rstrip(".")
    anotar(adendo, "gerado", por=por)
    anotar(original, "adendo", por=por, clausula=rotulo)
    if original.orcamento_id:
        registrar_no_historico(
            original.orcamento, usuario, AtividadeOrcamento.Tipo.DOCUMENTO,
            f"Adendo ao contrato gerado ({rotulo}) · integridade {adendo.hash_conteudo[:12]}…",
        )
    return adendo


def depois_de_assinar(adendo):
    """O rastro do adendo assinado: o histórico do orçamento e o diário do original."""
    from .documento_assinatura import anotar, registrar_no_historico
    from .validacoes import mascarar_documento

    try:
        original = adendo.adendo_de
        rotulo = (((adendo.conteudo or {}).get("adendo") or {}).get("rotulo") or "").rstrip(".")
        anotar(original, "adendo_assinado", nome=adendo.assinante_nome, clausula=rotulo)
        if original.orcamento_id:
            links = adendo.links_gerados
            registrar_no_historico(
                original.orcamento, None, AtividadeOrcamento.Tipo.ASSINATURA,
                (
                    f"Adendo ao contrato ({rotulo}) assinado no celular · "
                    f"{mascarar_documento(adendo.assinante_documento)} · {links} "
                    f"link{'s' if links != 1 else ''} gerado{'s' if links != 1 else ''}"
                ),
                autor_nome=f"{adendo.assinante_nome} (cliente)",
            )
    except Exception:  # noqa: BLE001 -- o rastro, não o trabalho
        log.exception("Rastro do adendo assinado %s", adendo.pk)


def urls_do_adendo(adendo_pk) -> dict:
    return {
        "pagina": reverse("adendo_inner", args=[adendo_pk], urlconf=URLCONF),
        "link": reverse("adendo_link", args=[adendo_pk], urlconf=URLCONF),
        "estado": reverse("adendo_estado", args=[adendo_pk], urlconf=URLCONF),
        "via": reverse("adendo_via", args=[adendo_pk], urlconf=URLCONF),
    }


def adendos_para_o_cartao(original) -> list[dict]:
    """Os adendos do original, prontos para o cartão: rótulo, situação e caminho."""
    saida = []
    for adendo in adendos_de(original):
        conteudo = adendo.conteudo or {}
        saida.append({
            "pk": adendo.pk,
            "rotulo": ((conteudo.get("adendo") or {}).get("rotulo") or "").rstrip("."),
            "texto": (conteudo.get("adendo") or {}).get("texto") or "",
            "numero": conteudo.get("numero", ""),
            "assinado": adendo.assinado,
            "assinante": adendo.assinante_nome,
            "assinado_em": adendo.assinado_em,
            "criacao": adendo.criacao,
            "url": urls_do_adendo(adendo.pk)["pagina"],
            "via": urls_do_adendo(adendo.pk)["via"],
        })
    return saida
