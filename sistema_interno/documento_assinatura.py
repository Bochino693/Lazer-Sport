"""O documento para assinatura do orçamento aprovado, e o link de 24 horas.

O PEDIDO, nas palavras do cliente: "após o orçamento estar como pago, vc
deve analisar o seguinte: como já está pago, finalizado, vc deve pôr uma
opção de gerar documento, no qual vc gera um documento de assinatura
digital para o cliente assinar no telefone dele em um link que vai ser
gerado a cada 5 minutos, para o usuário assinar, com validações de tempo e
tudo, sem muita burocracia e muita programação."

E DEPOIS A ORDEM MUDOU: "após o orçamento atingir aprovado, que você deve
gerar a assinatura, a opção de pagamento deve ser o último estágio,
terminando o pagamento 100% deve registrar como venda." O termo sai na
APROVAÇÃO (aprovado -> assinatura -> pagamento -> venda) e é um termo de
compra: itens, total, as condições de pagamento escritas no orçamento e o
que já tinha entrado até a emissão. Ele não diz "pago" quando não está.

E DEPOIS O DOCUMENTO VIROU O CONTRATO (LEIA-ME-V10, seção 109): "no
contrato final de assinatura, devem ter essas cláusulas, fotos do item
também e melhor aproveitamento das folhas". O papel de agora é o
INSTRUMENTO PARTICULAR DE COMPRA E VENDA da empresa -- o quadro dos itens,
VENDEDOR e COMPRADOR, as onze cláusulas, a foto de cada item na 1ª, o
valor por extenso na 2ª, o prazo na 3ª e as assinaturas. O texto e os
dados moram em `contrato.py`; os dados do vendedor, em `DadosContrato`
(o contrato não sai sem eles: ver `gerar`). Os termos de antes continuam
abrindo, assinando e saindo em PDF como eram.

COMO FICOU, EM QUATRO PEÇAS:

  1. O RETRATO (`retrato`). Na hora de gerar, o orçamento é copiado para um
     JSON: empresa, cliente, itens, valores, condições de pagamento e de
     entrega e a declaração. Esse JSON é o documento -- o orçamento pode
     ser editado depois que o papel não muda -- e o SHA-256 dele
     (`hash_do_retrato`) é a impressão digital que vai na auditoria. O
     hash é calculado UMA vez, ao gerar, e nunca comparado com o orçamento
     vivo: registrar o pagamento depois (o estágio seguinte) não refaz,
     não suspende e não "desatualiza" o documento.

  2. O LINK (`emitir_link` / `ler_link`). É um `TimestampSigner` do Django
     com sal próprio, sobre "id do documento + começo do hash". Não há
     tabela de tokens: a assinatura HMAC garante que ninguém fabrica um
     link, o carimbo de tempo dentro dele diz quando ele nasceu, e o
     servidor recusa o que tiver mais de 24 horas (VALIDADE_DO_LINK). Gerar o documento de
     novo muda o hash (e o id): todos os links velhos morrem juntos.

  3. A ASSINATURA (`assinar`). Nome completo, CPF/CNPJ (conferido com o do
     cadastro, quando o cadastro tem), "Li e concordo" e o traço do dedo,
     em PNG, com teto de tamanho. Fica gravado com data, IP, navegador e o
     hash conferido naquele instante. Assinado, não se assina de novo.

  4. O FREIO (`tentativas_estouradas`). Um teto curto de envios por IP no
     cache, como o do "Monte seu projeto": quem erra o CPF três vezes não
     é barrado, quem martela o formulário é.
"""

from __future__ import annotations

import base64
import binascii
import hashlib
import io
import json
import re
import time
from dataclasses import dataclass
from decimal import Decimal

from django.conf import settings
from django.core import signing
from django.core.cache import cache
from django.db import transaction
from django.db.models import F
from django.utils import timezone
from django.utils.crypto import salted_hmac

from core.email_utils import cnpj_empresa, nome_empresa

from .models import AtividadeOrcamento, DocumentoAssinatura, Orcamento
from .utils import ErroDeFormulario
from .validacoes import (
    chave_documento,
    documento_valido,
    mascarar_documento,
    tipo_documento,
)


#: Quanto tempo um link vale, em segundos. Era o número do pedido ("um link
#: que vai ser gerado a cada 5 minutos"); depois o dono pediu "deixe o tempo
#: de assinatura 10 min agora em vez de 5". O painel renova o link nesse
#: ritmo e o servidor recusa o que passar dele -- na abertura E no envio.
#: Agora: "mude o tempo de assinatura dos clientes para 24 horas em vez de
#: 10 minutos" (LEIA-ME-V10, seção 136). O cliente recebe o link e assina
#: quando puder, no mesmo dia ou no seguinte; o servidor continua recusando
#: o que passar do prazo, e o link de uma versão substituída ou suspensa cai
#: na hora, como sempre. Vale para o contrato e para a ordem de serviço do
#: CLIENTE; o termo do colaborador (rh/termo.py) tem o prazo dele.
#: Todo texto que fala do tempo do link lê daqui (`prazo_do_link`).
VALIDADE_DO_LINK = 24 * 60 * 60

#: O APARELHO QUE ABRIU NÃO PRECISA DE LINK NOVO (o dono: "quando estiver na
#: mesma tela não deve relogar, poupando tempo"). Quem abriu um link válido
#: tem esse tempo, no mesmo navegador, para ler e assinar -- mesmo que o
#: prazo do link acabe no meio. Enquanto o link vale (24 horas), o aparelho
#: assina até o link vencer; a sessão do aparelho só entra quando o link
#: vence com o contrato aberto.
TEMPO_PARA_ASSINAR = 30 * 60


def minutos_do_link():
    """Os minutos do link (1440, com o link de 24 horas). Para conta; o texto
    que o cliente lê é o de `prazo_do_link`."""
    return VALIDADE_DO_LINK // 60


def texto_do_prazo(segundos) -> str:
    """Um prazo em palavras: "24 horas", "10 minutos", "1 hora e 30 minutos"."""
    minutos = max(1, int(segundos) // 60)
    horas, resto = divmod(minutos, 60)
    partes = []
    if horas:
        partes.append(f"{horas} hora{'s' if horas != 1 else ''}")
    if resto:
        partes.append(f"{resto} minuto{'s' if resto != 1 else ''}")
    return " e ".join(partes)


def relogio_do_prazo(segundos) -> str:
    """O prazo como o relógio do cartão o escreve: "24h00" com uma hora ou
    mais, "9:59" abaixo disso (o mesmo formato do documento-assinatura.js)."""
    segundos = max(0, int(segundos))
    if segundos >= 3600:
        return f"{segundos // 3600}h{segundos % 3600 // 60:02d}"
    return f"{segundos // 60}:{segundos % 60:02d}"


def prazo_do_link() -> str:
    """O tempo do link, para os textos ("o link vale 24 horas")."""
    return texto_do_prazo(VALIDADE_DO_LINK)

CHAVE_DA_SESSAO = "assinatura_aberta"

#: Quantas linhas o diário de bordo guarda (as mais novas).
TAMANHO_DO_DIARIO = 80

#: O sal separa estes links de qualquer outra coisa que o projeto assine
#: com a mesma SECRET_KEY: um valor assinado para outro fim nunca passa
#: por link de documento.
SAL_DO_LINK = "sistema_interno.documento_assinatura.link"

#: Quantos caracteres do hash viajam no link. 16 hexadecimais (64 bits)
#: bastam para amarrar o link à VERSÃO do documento -- quem garante que o
#: link não foi fabricado é a assinatura HMAC, não este pedaço.
PEDACO_DO_HASH = 16

#: O PNG do traço, depois de decodificado. Um traço de dedo num quadro de
#: celular dá 10-40 KB; 300 KB é folga para tela grande e densa, e corta
#: qualquer tentativa de usar o campo como depósito.
TAMANHO_MAXIMO_DA_ASSINATURA = 300 * 1024
LADO_MAXIMO_DA_ASSINATURA = 2400

#: O freio do envio público: tentativas por IP numa janela.
TENTATIVAS_POR_JANELA = 12
JANELA_DAS_TENTATIVAS = 10 * 60

#: Muda quando o TEXTO do documento mudar: o retrato guarda a versão, e
#: um documento antigo continua dizendo o que dizia. "2026-11c" é o
#: CONTRATO de compra e venda (`contrato.py`, LEIA-ME-V10, seção 109).
VERSAO_DO_MODELO = "2026-11c"

#: O "termo de compra" de antes do contrato (só a declaração, sem
#: cláusulas). Os gerados com ele continuam valendo como eram.
MODELO_DO_TERMO = "2026-11b"

#: O modelo de antes, o "termo de compra e recibo" do orçamento PAGO. A
#: declaração dele diz "o pagamento foi feito e está quitado": se o
#: pagamento for desfeito antes de o cliente assinar, essa frase deixa de
#: ser verdade, e por isso só ESTE modelo ainda é suspenso pelo pagamento
#: (ver `motivo_da_suspensao`). O de agora é suspenso só pela aprovação.
MODELO_DO_RECIBO = "2026-11"


# ======================================================================
# 1. O RETRATO
# ======================================================================
def _dinheiro(valor) -> str:
    return f"{Decimal(valor or 0).quantize(Decimal('0.01')):.2f}"


def _endereco_completo(endereco) -> str:
    """O "Endereço completo" do COMPRADOR, como um contrato escreve.

    "Rua das Flores, 120, sala 3 – Jardim Exemplo – São Paulo/SP – CEP
    01234-000" (e o país, quando não é o Brasil).
    """
    if not endereco:
        return ""
    rua = ", ".join(p for p in (
        (getattr(endereco, "endereco", "") or "").strip(),
        (getattr(endereco, "numero", "") or "").strip(),
        (getattr(endereco, "complemento", "") or "").strip(),
    ) if p)
    cidade = "/".join(p for p in (
        (getattr(endereco, "cidade", "") or "").strip(),
        (getattr(endereco, "estado", "") or "").strip(),
    ) if p)
    pais = (getattr(endereco, "pais", "") or "").strip()
    partes = [
        rua,
        (getattr(endereco, "bairro", "") or "").strip(),
        cidade,
        f"CEP {endereco.cep}" if (getattr(endereco, "cep", "") or "").strip() else "",
        pais if pais and pais.lower() != "brasil" else "",
    ]
    return " – ".join(p for p in partes if p)


def _linha_do_endereco(endereco, rua_campo="endereco") -> str:
    if not endereco:
        return ""
    rua = getattr(endereco, rua_campo, "") or getattr(endereco, "rua", "") or ""
    numero = getattr(endereco, "numero", "") or ""
    partes = [
        ", ".join(p for p in (rua, numero) if p),
        getattr(endereco, "bairro", "") or "",
        "/".join(p for p in (
            getattr(endereco, "cidade", "") or "",
            getattr(endereco, "estado", "") or "",
        ) if p),
        f"CEP {endereco.cep}" if getattr(endereco, "cep", "") else "",
    ]
    return " · ".join(p for p in partes if p)


def _data_br(quando) -> str:
    if not quando:
        return ""
    if hasattr(quando, "hour"):
        quando = timezone.localtime(quando)
    return quando.strftime("%d/%m/%Y")


def _empresa() -> dict:
    """Os "Dados da empresa" que a proposta já usa, no mesmo lugar."""
    from core.models import EnderecoEmpresa

    cadastro = EnderecoEmpresa.objects.filter(ativo=True).order_by("id").first()
    return {
        "nome": nome_empresa(),
        "cnpj": cnpj_empresa(),
        "endereco": _linha_do_endereco(cadastro, rua_campo="rua"),
        "telefone": (
            getattr(settings, "ORCAMENTO_TELEFONE", "")
            or (cadastro.telefone if cadastro and cadastro.telefone else "")
        ),
        "email": getattr(settings, "ORCAMENTO_EMAIL", "") or "",
    }


def _moeda(valor) -> str:
    from core.formatos import dinheiro

    return dinheiro(valor)


def retrato(orcamento, dados=None, *, quando=None) -> dict:
    """O documento inteiro, como ele será assinado: o CONTRATO.

    Só texto e números já formatados para a leitura -- nada de id interno
    de cadastro, token ou link. O retrato é o que vai para a tela do
    cliente, para o PDF e para o hash, e os três têm de ser a mesma coisa.
    O texto das cláusulas vai junto (`contrato.partes_do_contrato`): o que
    foi assinado não muda se o arquivo do contrato mudar amanhã.
    """
    from . import contrato
    from .models import DadosContrato

    dados = dados or DadosContrato.atual()
    empresa = _empresa()
    cliente = orcamento.cliente if orcamento.cliente_id else None
    endereco_cliente = cliente.endereco_principal if cliente else None
    responsavel = ""
    if orcamento.responsavel_id and orcamento.responsavel:
        responsavel = (
            orcamento.responsavel.get_full_name().strip()
            or orcamento.responsavel.get_username()
        )

    # `quando`: o instante do papel (a emissão e a data do fecho). Só
    # `mesmo_papel` o passa, para comparar com um documento já emitido.
    agora = timezone.localtime(quando) if quando else timezone.localtime()
    partes = contrato.partes_do_contrato(orcamento, dados, quando=agora)
    return {
        "modelo": VERSAO_DO_MODELO,
        **partes,
        # As observações do orçamento e o adendo (seção 172): no papel, e
        # por isso no hash.
        **contrato.extras_do_orcamento(orcamento, partes["secoes"]),
        "emitido_em": agora.isoformat(timespec="seconds"),
        "emitido_em_texto": agora.strftime("%d/%m/%Y às %H:%M"),
        "empresa": empresa,
        # O COMPRADOR: o cadastro do cliente, e o contato que o orçamento usa.
        "cliente": {
            "nome": orcamento.destinatario,
            "documento": (cliente.documento or "").strip() if cliente else "",
            "telefone": (
                orcamento.whatsapp_destinatario
                or (cliente.telefone if cliente and cliente.telefone else "")
            ),
            "email": orcamento.email_destinatario or "",
            "endereco": _endereco_completo(endereco_cliente),
        },
        "orcamento": {
            "id": orcamento.pk,
            "numero": orcamento.numero_documento,
            "codigo": orcamento.codigo or "",
            "versao": orcamento.versao,
            "data": _data_br(orcamento.criacao),
            "aprovado_em": _data_br(orcamento.respondido_em),
            "responsavel": responsavel or "Equipe Lazer & Sport",
        },
        # O quadro "Quantidade | Equipamento" e as fotos da Cláusula 1ª.
        "itens": contrato.itens_do_contrato(orcamento),
        "valores": {
            "subtotal": _dinheiro(orcamento.subtotal),
            "frete": _dinheiro(orcamento.frete),
            "desconto": _dinheiro(orcamento.desconto_aplicado),
            "acrescimo": _dinheiro(orcamento.acrescimo_aplicado),
            "total": _dinheiro(orcamento.total),
            # O recebido ATÉ A EMISSÃO (o pagamento é o estágio seguinte):
            # o retrato não acompanha o que entrar depois.
            "pago": _dinheiro(orcamento.valor_pago),
            "saldo": _dinheiro(orcamento.saldo_pagamento),
        },
        "pagamento": {
            "situacao": orcamento.get_status_pagamento_display(),
            "quitado": orcamento.quitado,
            "pago_em": _data_br(orcamento.pago_em),
            # As condições escritas no orçamento ("Pix", "50% na entrada e
            # 50% na entrega"): é o que o cliente concorda em pagar.
            "forma": (orcamento.forma_pagamento or "").strip(),
            "observacao": (orcamento.observacao_pagamento or "").strip(),
        },
        "condicoes": {
            "forma_envio": (orcamento.forma_envio or "").strip(),
            "observacoes": (orcamento.observacoes or "").strip(),
        },
    }


def mudancas_do_orcamento(orcamento, documento) -> list[str]:
    """O que o orçamento de AGORA tem e o documento que espera assinatura não.

    O retrato é congelado: o que o dono escreve depois no adendo ou nas
    observações só entra no papel ao "Gerar de novo" (a janela do orçamento
    já refaz sozinha o contrato que espera assinatura quando salva; isto
    cobre o documento gerado ANTES de o papel levar o adendo e as
    observações -- o caso que o dono contou -- e o que mudar por outro
    caminho). Devolve ["o adendo", "as observações"] (o que mudou), sem
    consulta: o orçamento e o documento já estão na mão.
    """
    from .contrato import texto_livre

    if documento is None or not documento.aguardando or not documento.orcamento_id:
        return []
    conteudo = documento.conteudo or {}
    servico = e_servico(conteudo)
    if not (servico or e_contrato(conteudo)):
        return []
    mudou = []
    no_papel = ((conteudo.get("adendo") or {}).get("texto") or "")
    if texto_livre(getattr(orcamento, "adendo_contrato", "")) != no_papel:
        mudou.append("o adendo")
    if not servico and texto_livre(orcamento.observacoes) != (conteudo.get("observacoes_contrato") or ""):
        mudou.append("as observações")
    return mudou


#: O que o retrato do CONTRATO guarda e o papel não mostra: o recebido até
#: a emissão (o pagamento é o estágio seguinte, seção 81). Na ordem de
#: serviço a situação do pagamento é impressa, e por isso conta lá.
_FORA_DO_PAPEL_DO_CONTRATO = {
    "valores": ("pago", "saldo"),
    "pagamento": ("situacao", "quitado", "pago_em"),
}


def _na_forma_do_papel(valor):
    """O retrato como a folha o desenha: o texto com as quebras de linha de
    qualquer navegador ("\r\n" ou "\n") e sem espaço sobrando."""
    from .contrato import texto_livre

    if isinstance(valor, dict):
        return {chave: _na_forma_do_papel(item) for chave, item in valor.items()}
    if isinstance(valor, (list, tuple)):
        return [_na_forma_do_papel(item) for item in valor]
    if isinstance(valor, str):
        return texto_livre(valor, limite=None)
    return valor


def _com_o_prazo_do_papel(orcamento, conteudo):
    """O orçamento com o prazo de entrega que o papel guardado escreveu.

    Sem prazo digitado no orçamento, a Cláusula 3ª lê a fila da fábrica
    (`contrato.prazo_de_entrega_do_orcamento`, seção 112), que anda sozinha
    a cada pedido novo. Isso não é mudança feita na janela: para comparar
    o papel, vale o prazo que o documento já escreveu. (Uma cópia em
    memória; nada é gravado.)
    """
    import copy

    prazo = conteudo.get("prazo") or {}
    if getattr(orcamento, "prazo_producao_dias", None) is not None or not prazo.get("padrao"):
        return orcamento
    try:
        dias = int(prazo.get("dias"))
    except (TypeError, ValueError):
        return orcamento
    copia = copy.copy(orcamento)
    copia.prazo_producao_dias = dias
    return copia


def mesmo_papel(orcamento, documento) -> bool:
    """O documento que espera assinatura já diz o que o orçamento de AGORA diria?

    O DONO: "toda vez que eu retorno, ele está gerando um novo link" (seção
    173). Salvar o orçamento pela janela REFAZ o contrato que espera
    assinatura quando algo do papel muda (seção 123) -- e o documento novo
    vem com outro link. Só que a janela reescreve campos sem mudá-los (o
    navegador devolve "\r\n" nas quebras de linha, um valor volta como
    "10.50"), e um "Salvar" sem mudança nenhuma refazia o contrato.

    Aqui o papel é montado de novo, no MESMO instante do documento (a data
    de emissão e a do fecho iguais), e comparado com o retrato guardado, na
    forma em que a folha os desenha. Igual: nada a refazer -- o documento e
    o link dele ficam. Diferente (um item, um valor, o adendo, o cliente,
    os dados do vendedor...): o contrato é refeito, como sempre. O termo
    antigo (de antes do contrato) nunca é "igual": refazer o troca pelo
    contrato. Só leitura; nada é gravado.
    """
    from datetime import datetime

    from . import documento_servico

    conteudo = (documento.conteudo if documento is not None else None) or {}
    try:
        quando = datetime.fromisoformat(conteudo.get("emitido_em") or "")
    except (TypeError, ValueError):
        return False
    if timezone.is_naive(quando):
        return False
    try:
        if e_servico(conteudo):
            novo = documento_servico.retrato_do_orcamento(orcamento, quando=timezone.localtime(quando))
        elif e_contrato(conteudo) and not e_adendo(conteudo):
            novo = retrato(_com_o_prazo_do_papel(orcamento, conteudo), quando=quando)
            if (conteudo.get("prazo") or {}).get("padrao") and isinstance(novo.get("prazo"), dict):
                novo["prazo"]["padrao"] = True
        else:
            return False
    except Exception:  # noqa: BLE001 -- na dúvida, o contrato é refeito como antes
        import logging

        logging.getLogger(__name__).exception("mesmo_papel do orçamento %s", getattr(orcamento, "pk", None))
        return False
    guardado, agora = _na_forma_do_papel(conteudo), _na_forma_do_papel(novo)
    if not e_servico(conteudo):
        for parte, chaves in _FORA_DO_PAPEL_DO_CONTRATO.items():
            for chave in chaves:
                (guardado.get(parte) or {}).pop(chave, None)
                (agora.get(parte) or {}).pop(chave, None)
    return guardado == agora


def e_contrato(conteudo) -> bool:
    """O documento é o contrato (e não o termo de compra de antes)?"""
    from .contrato import e_contrato as _e_contrato

    return _e_contrato(conteudo)


def e_adendo(conteudo) -> bool:
    """O documento é o ADENDO de um documento já assinado (seção 172)?"""
    return (conteudo or {}).get("tipo") == "adendo"


def e_servico(conteudo) -> bool:
    """O documento é a ORDEM DE SERVIÇO (manutenção e serviços, seção 124)?"""
    from .documento_servico import e_servico as _e_servico

    return _e_servico(conteudo)


def hash_do_retrato(conteudo: dict) -> str:
    """SHA-256 do retrato em JSON canônico (chaves ordenadas, sem espaço).

    Canônico porque o mesmo conteúdo tem de dar o mesmo hash amanhã, em
    outro servidor e depois de ir e voltar do banco: a ordem das chaves e
    os espaços não podem entrar na conta.
    """
    serializado = json.dumps(
        conteudo, ensure_ascii=False, sort_keys=True, separators=(",", ":"),
    ).encode("utf-8")
    return hashlib.sha256(serializado).hexdigest()


# ======================================================================
# GERAR
# ======================================================================
def documento_atual(orcamento):
    """O documento que vale agora: o assinado, ou o que espera assinatura."""
    return (
        DocumentoAssinatura.objects
        .filter(orcamento=orcamento)
        .exclude(situacao=DocumentoAssinatura.Situacao.SUBSTITUIDO)
        .order_by("-id")
        .first()
    )


def registrar_no_historico(orcamento, autor, tipo, resumo, *, autor_nome=""):
    """Uma linha no histórico do orçamento (o sino da equipe lê daqui).

    Como `registrar_atividade_orcamento` do painel: o histórico é o rastro,
    não o trabalho. Se ele falhar, o documento continua gerado e assinado.
    """
    import logging

    try:
        if autor_nome:
            return AtividadeOrcamento.objects.create(
                orcamento=orcamento,
                orcamento_numero=orcamento.pk,
                cliente=orcamento.destinatario[:120],
                autor=None,
                autor_nome=autor_nome[:150],
                tipo=tipo,
                resumo=(resumo or "")[:240],
            )
        return AtividadeOrcamento.registrar(orcamento, autor, tipo, resumo=resumo)
    except Exception:
        logging.getLogger(__name__).exception(
            "Não consegui registrar no histórico do orçamento %s", orcamento.pk,
        )
        return None


def motivo_da_suspensao(documento, orcamento=None) -> str:
    """Por que o documento que espera assinatura não pode ser assinado agora.

    "" quando pode. "aprovacao": o orçamento deixou de estar aprovado
    depois de o termo sair (recusado, expirado, substituído por outra
    versão) -- não há mais a compra que o papel descreve. "pagamento": só
    no termo do modelo antigo (`MODELO_DO_RECIBO`), que declara o
    pagamento quitado, e o pagamento foi desfeito.

    O PAGAMENTO NÃO SUSPENDE O TERMO DE AGORA. Ele é o estágio seguinte:
    entrar dinheiro (ou corrigir o valor) depois de gerar ou de assinar não
    mexe no documento, que conta o recebido até a emissão.
    """
    if documento.adendo_de_id:
        # o adendo de um documento assinado (seção 172): o original está
        # assinado e não muda; nada o suspende
        return ""
    if documento.pedido_id:
        # o contrato do pedido do site (seção 145): cancelado suspende
        from .documento_pedido import motivo_da_suspensao_do_pedido

        return motivo_da_suspensao_do_pedido(documento)
    if documento.ordem_servico_id and not documento.orcamento_id:
        # o documento da O.S. (seção 124): cancelada ou substituída suspende
        from .documento_servico import motivo_da_suspensao_da_ordem

        return motivo_da_suspensao_da_ordem(documento)
    orcamento = orcamento or documento.orcamento
    if orcamento.status != Orcamento.Status.APROVADO:
        return "aprovacao"
    if (
        (documento.conteudo or {}).get("modelo") == MODELO_DO_RECIBO
        and not orcamento.quitado
    ):
        return "pagamento"
    return ""


def situacao_do_cartao(orcamento, documento) -> str:
    """A cara do cartão, numa palavra -- a mesma na tela, no estado e na lista.

    "gerar" (aprovado, sem documento), "bloqueado" (ainda não aprovado),
    "aguardando", "assinado", "suspenso" (ver `motivo_da_suspensao`). O
    cartão aberto compara a dele com a do servidor a cada 10 segundos; se
    mudar (assinou, alguém gerou de novo, a aprovação caiu), troca.
    """
    if documento is None:
        return "gerar" if orcamento.status == Orcamento.Status.APROVADO else "bloqueado"
    if not documento.assinado and motivo_da_suspensao(documento, orcamento):
        return "suspenso"
    return documento.situacao


def gerar(orcamento, usuario, *, motivo="", modelo=None):
    """Congela o orçamento num documento novo. Só para orçamento APROVADO.

    Seja qual for o pagamento: o termo vem antes dele (aprovado ->
    assinatura -> pagamento), e o retrato conta o que já entrou até agora.
    O anterior que ainda esperava assinatura vira "substituído" na mesma
    transação, e com isso todos os links dele morrem (ver `ler_link`).
    Depois de assinado não há "gerar de novo": o assinado é o documento.

    `motivo`: por que foi refeito sem ninguém apertar "Gerar de novo" --
    a proposta mudou na janela antes da assinatura (seção 123,
    `edicao_orcamento`). Vai para o histórico e para o diário do novo.

    `modelo`: o papel ("compra_venda" ou "servico", os chips do cartão).
    Sem ele, o do documento que está sendo refeito ou, no primeiro, o que
    os itens sugerem -- a ORDEM DE SERVIÇO do orçamento de manutenção
    (`documento_servico`, LEIA-ME-V10 seção 124). Também sem pagamento.
    """
    with transaction.atomic():
        # A linha do orçamento travada: dois cliques em "Gerar" de duas
        # abas não produzem dois documentos esperando assinatura.
        # Sem select_related: no PostgreSQL o FOR UPDATE não aceita o lado
        # anulável de um LEFT JOIN (o cliente é opcional no orçamento).
        orcamento = Orcamento.objects.select_for_update().get(pk=orcamento.pk)
        if orcamento.status != Orcamento.Status.APROVADO:
            raise ErroDeFormulario(
                "O documento para assinatura só é gerado com o orçamento "
                f"aprovado. Hoje ele está como “{orcamento.get_status_display()}”"
                + (
                    ": registre a aprovação do cliente primeiro."
                    if orcamento.status in Orcamento.EM_ABERTO else
                    ", e não há compra para o cliente assinar."
                )
            )
        if not orcamento.itens.exists():
            raise ErroDeFormulario("Este orçamento não tem itens para o documento.")
        # NADA TRAVA O CONTRATO (o dono: "a assinatura está travando... nem
        # precisa travar"): a condição de pagamento é lida do orçamento e o
        # representante em branco vira "seu representante legal" (contrato.py).
        from .models import DadosContrato

        dados = DadosContrato.atual()

        anteriores = list(
            DocumentoAssinatura.objects.select_for_update()
            .filter(orcamento=orcamento)
            .exclude(situacao=DocumentoAssinatura.Situacao.SUBSTITUIDO)
        )
        if any(doc.assinado for doc in anteriores):
            raise ErroDeFormulario(
                "Este orçamento já tem um documento assinado. Ele é o "
                "documento que vale; baixe o PDF pelo cartão."
            )
        # SEM A ASSINATURA DO REPRESENTANTE, NADA SAI (seção 174): o anterior
        # continua como estava (a recusa desfaz a transação inteira).
        from . import assinatura_representante

        assinatura_representante.exigir(travar=True)
        links_antes = sum(doc.links_gerados for doc in anteriores)
        for doc in anteriores:
            doc.situacao = DocumentoAssinatura.Situacao.SUBSTITUIDO
            doc.save(update_fields=["situacao", "atualizado"])

        from . import documento_servico

        escolhido = documento_servico.modelo_do_orcamento(orcamento, modelo, anteriores)
        if escolhido == documento_servico.MODELO_SERVICO:
            conteudo = documento_servico.retrato_do_orcamento(orcamento, dados)
        else:
            conteudo = retrato(orcamento, dados)
        documento = DocumentoAssinatura.objects.create(
            orcamento=orcamento,
            conteudo=conteudo,
            hash_conteudo=hash_do_retrato(conteudo),
            criado_por=usuario if getattr(usuario, "is_authenticated", False) else None,
        )

    resumo = f"{documento_servico.papel_curto(conteudo)} · integridade {documento.hash_conteudo[:12]}…"
    if anteriores:
        resumo = (
            ("Contrato refeito: " + motivo + " " if motivo else "Documento refeito ")
            + f"(o anterior saiu com {links_antes} "
            f"link{'s' if links_antes != 1 else ''} gerado{'s' if links_antes != 1 else ''}) · "
            f"integridade {documento.hash_conteudo[:12]}…"
        )
    registrar_no_historico(orcamento, usuario, AtividadeOrcamento.Tipo.DOCUMENTO, resumo)
    por = ""
    if getattr(usuario, "is_authenticated", False):
        por = usuario.get_full_name() or usuario.username
    if motivo and anteriores:
        anotar(documento, "gerado", por=por or "equipe", motivo=motivo[:120])
    else:
        anotar(documento, "gerado", por=por or "equipe")
    return documento


def aposentar(orcamento, usuario, *, motivo=""):
    """Tira de circulação o contrato que espera assinatura, SEM gerar outro.

    Para a proposta que mudou depois de o contrato sair e não pode ganhar
    um novo agora (ela não está aprovada: em negociação, o contrato estava
    suspenso). Sem isto, o suspenso voltaria a valer -- com os itens velhos
    -- no dia em que ela fosse aprovada de novo. Os links dele morrem como
    no "Gerar de novo". O assinado nunca é tocado. Devolve quantos saíram.
    """
    with transaction.atomic():
        vivos = list(
            DocumentoAssinatura.objects.select_for_update()
            .filter(orcamento=orcamento, situacao=DocumentoAssinatura.Situacao.AGUARDANDO)
        )
        for doc in vivos:
            doc.situacao = DocumentoAssinatura.Situacao.SUBSTITUIDO
            doc.save(update_fields=["situacao", "atualizado"])
    if vivos:
        links = sum(doc.links_gerados for doc in vivos)
        registrar_no_historico(
            orcamento, usuario, AtividadeOrcamento.Tipo.DOCUMENTO,
            "Contrato retirado" + (f": {motivo}" if motivo else "")
            + f" ({links} link{'s' if links != 1 else ''} deixa{'m' if links != 1 else ''} de valer)",
        )
    return len(vivos)


# ======================================================================
# 2. O LINK DE 5 MINUTOS
# ======================================================================
class _AssinadorDoLink(signing.TimestampSigner):
    """O `TimestampSigner` do Django, com a assinatura em letras e números.

    POR QUE TROCAR O FORMATO DA ASSINATURA. O padrão do Django escreve o
    HMAC em base64 de URL, que usa "-" e "_". O "_" já derrubou o link da
    proposta no WhatsApp: o aplicativo o trata como marca de itálico e o
    cliente recebia o endereço sem os sublinhados -- um 404 (ver
    `gerar_token_orcamento`). Aqui o mesmo HMAC sai em base 62, e o
    separador é o ponto: o link inteiro é feito de [0-9A-Za-z.].

    Só a forma muda. A chave, o sal, o algoritmo, a conferência em tempo
    constante e a checagem de idade são os do Django.
    """

    def signature(self, value, key=None):
        key = key or self.key
        digest = salted_hmac(
            self.salt + "signer", value, key, algorithm=self.algorithm,
        ).digest()
        return signing.b62_encode(int.from_bytes(digest, "big"))


def _assinador():
    return _AssinadorDoLink(salt=SAL_DO_LINK, sep=".")


def _carga(documento) -> str:
    return f"{documento.pk}.{documento.hash_conteudo[:PEDACO_DO_HASH]}"


def _token_com_carimbo(documento, carimbo: int) -> str:
    """O token do documento com ESTE carimbo de tempo dentro dele.

    É exatamente o que o `TimestampSigner.sign` faria naquele segundo: a
    carga, o carimbo em base 62 e o HMAC de tudo. Por isso o mesmo carimbo
    dá o MESMO token -- é assim que o servidor devolve o link vigente sem
    guardar o token (`link_vigente`).
    """
    assinador = _assinador()
    valor = f"{_carga(documento)}{assinador.sep}{signing.b62_encode(int(carimbo))}"
    return signing.Signer.sign(assinador, valor)


def emitir_link(documento, canal="painel", *, substituir=False, por=""):
    """Um token NOVO, que vale VALIDADE_DO_LINK (24 horas) a partir de agora.

    Vira o link vigente do documento (`link_carimbo`). Com `substituir`
    (o "Gerar novo link" do cartão), os links anteriores deixam de valer
    (`links_validos_desde`): o carimbo novo é sempre maior que o do
    vigente, para o link novo nunca sair igual ao velho.

    Conta no documento quantos links já saíram (o histórico mostra o
    número, não uma linha por link). `F()` para dois painéis abertos não
    perderem a conta um do outro. No diário de bordo, os links seguidos do
    mesmo canal viram uma linha só ("links 1 a 6 · QR do balcão"); o link
    trocado de propósito tem a linha dele.
    """
    anterior = (
        DocumentoAssinatura.objects.filter(pk=documento.pk)
        .values_list("link_carimbo", flat=True).first()
    )
    carimbo = int(time.time())
    if substituir and anterior:
        carimbo = max(carimbo, int(anterior) + 1)
    token = _token_com_carimbo(documento, carimbo)
    campos = {
        "links_gerados": F("links_gerados") + 1,
        "ultimo_link_em": timezone.now(),
        "link_carimbo": carimbo,
    }
    if substituir:
        campos["links_validos_desde"] = carimbo
    DocumentoAssinatura.objects.filter(pk=documento.pk).update(**campos)
    documento.refresh_from_db(fields=["links_gerados", "ultimo_link_em", "link_carimbo", "links_validos_desde"])
    if substituir:
        anotar(documento, "link_trocado", numero=documento.links_gerados, canal=canal, por=por or "equipe")
    else:
        anotar(documento, "link", numero=documento.links_gerados, canal=canal)
    return token, carimbo + VALIDADE_DO_LINK


@dataclass
class LinkDoDocumento:
    """O link de agora do documento: o token, até quando vale e se saiu agora."""

    token: str
    expira_em: int
    novo: bool
    numero: int

    def __iter__(self):
        # `token, expira_em = link_vigente(...)`, como o `emitir_link`
        return iter((self.token, self.expira_em))


def link_vigente(documento, canal="painel", *, novo=False, por="") -> LinkDoDocumento:
    """O link do documento -- UM SÓ, o mesmo em qualquer computador.

    O dono: "em PCs diferentes, ao acessar o documento de assinatura, ele
    reinicia; somente um usuário deve iniciar; ao atualizar recomeça o
    tempo". O cartão do painel pedia um link NOVO toda vez que abria (em
    cada PC, a cada atualização da página), e o relógio recomeçava.
    ("Não sempre": com o cliente já com o contrato aberto, o cartão não
    pedia.) Agora:

      * enquanto o link vigente vale, ele volta IGUAL (o mesmo token e o
        mesmo prazo, contando desde quando foi emitido) -- nada é contado
        nem anotado;
      * um link novo só sai quando o vigente venceu, quando o documento é
        novo (gerado de novo: outro id e outro hash), ou com `novo=True`
        (o "Gerar novo link", explícito, que derruba o anterior).

    A linha do documento fica travada enquanto se decide: dois PCs abrindo
    o cartão no mesmo instante recebem o mesmo link, e não dois.
    """
    with transaction.atomic():
        travado = (
            DocumentoAssinatura.objects.select_for_update()
            .only("id", "hash_conteudo", "link_carimbo", "links_gerados")
            .get(pk=documento.pk)
        )
        carimbo = travado.link_carimbo
        if not novo and carimbo and int(carimbo) + VALIDADE_DO_LINK >= int(time.time()):
            documento.link_carimbo = carimbo
            return LinkDoDocumento(
                token=_token_com_carimbo(documento, int(carimbo)),
                expira_em=int(carimbo) + VALIDADE_DO_LINK,
                novo=False,
                numero=travado.links_gerados,
            )
        token, expira_em = emitir_link(documento, canal=canal, substituir=novo, por=por)
    return LinkDoDocumento(token=token, expira_em=expira_em, novo=True, numero=documento.links_gerados)


def texto_do_vencimento(expira_em: int) -> str:
    """"10/12 às 14:30": até quando o link vale, na hora de São Paulo."""
    from datetime import datetime, timezone as dt_timezone

    quando = timezone.localtime(datetime.fromtimestamp(int(expira_em), tz=dt_timezone.utc))
    return quando.strftime("%d/%m às %H:%M")


# ======================================================================
# O DIÁRIO DE BORDO E O APARELHO QUE JÁ ABRIU
# ======================================================================
CANAIS_DO_LINK = {
    "painel": "QR do balcão",
    "whatsapp": "WhatsApp",
    "cliente": "Meus pedidos, pelo cliente",
}


def anotar(documento, tipo, **dados):
    """Uma linha no diário de bordo do documento (nunca derruba quem chama).

    Os links seguidos do mesmo canal se juntam numa linha; a recusa
    seguida do mesmo campo também (quem erra o CPF três vezes vira "3x").
    """
    import logging

    try:
        agora = timezone.now().isoformat()
        diario = list(DocumentoAssinatura.objects.filter(pk=documento.pk).values_list("diario", flat=True).first() or [])
        ultimo = diario[-1] if diario else None
        if tipo == "link" and ultimo and ultimo.get("tipo") == "link" and ultimo.get("canal") == dados.get("canal"):
            ultimo["ate"] = dados.get("numero")
            ultimo["fim"] = agora
        elif tipo == "recusa" and ultimo and ultimo.get("tipo") == "recusa" and ultimo.get("campo") == dados.get("campo"):
            ultimo["vezes"] = int(ultimo.get("vezes") or 1) + 1
            ultimo["fim"] = agora
        else:
            diario.append({"quando": agora, "tipo": tipo, **dados})
        diario = diario[-TAMANHO_DO_DIARIO:]
        DocumentoAssinatura.objects.filter(pk=documento.pk).update(diario=diario)
        documento.diario = diario
    except Exception:  # noqa: BLE001 -- o diário é o rastro, não o trabalho
        logging.getLogger(__name__).exception("Diário de bordo do documento %s", getattr(documento, "pk", None))


def _hora(texto):
    from datetime import datetime

    try:
        return timezone.localtime(datetime.fromisoformat(texto))
    except (TypeError, ValueError):
        return None


def linhas_do_diario(documento) -> list[dict]:
    """O diário em frases, do mais novo ao mais antigo: [{"quando", "icone", "texto"}]."""
    linhas = []
    # a ordem de serviço (seção 124) fala dela mesma; o resto, do contrato
    os_ = e_servico(documento.conteudo)
    papel, artigo = ("Ordem de serviço", "a ordem de serviço") if os_ else ("Contrato", "o contrato")
    if e_adendo(documento.conteudo):
        papel, artigo = "Adendo", "o adendo"
    for evento in reversed(list(documento.diario or [])):
        tipo = evento.get("tipo")
        quando = _hora(evento.get("fim") or evento.get("quando"))
        if tipo == "gerado" and evento.get("motivo"):
            # refeito sozinho porque a proposta mudou antes da assinatura (seção 123)
            icone, texto = "bi-arrow-repeat", f"{papel} refeit{'a' if os_ else 'o'} por {evento.get('por') or 'equipe'}: {evento['motivo']}"
        elif tipo == "gerado":
            icone, texto = "bi-file-earmark-plus", f"{papel} gerad{'a' if os_ else 'o'} por {evento.get('por') or 'equipe'}"
        elif tipo == "link":
            canal = CANAIS_DO_LINK.get(evento.get("canal"), "painel")
            de, ate = evento.get("numero"), evento.get("ate")
            numeros = f"links {de} a {ate}" if ate and ate != de else f"link {de}"
            icone, texto = "bi-qr-code", f"{numeros.capitalize()} · {canal}"
        elif tipo == "link_trocado":
            canal = CANAIS_DO_LINK.get(evento.get("canal"), "painel")
            icone, texto = "bi-arrow-clockwise", (
                f"Link nº {evento.get('numero')} gerado por {evento.get('por') or 'equipe'} · {canal}: "
                "o anterior deixou de valer"
            )
        elif tipo == "adendo":
            icone, texto = "bi-file-earmark-plus", f"Adendo ({evento.get('clausula') or 'cláusula adicional'}) gerado por {evento.get('por') or 'equipe'}"
        elif tipo == "adendo_assinado":
            icone, texto = "bi-patch-check", f"Adendo ({evento.get('clausula') or 'cláusula adicional'}) assinado por {evento.get('nome') or 'cliente'}"
        elif tipo == "aberto":
            icone, texto = "bi-phone", f"O cliente abriu {artigo} ({evento.get('aparelho') or 'aparelho'})"
        elif tipo == "recusa":
            vezes = int(evento.get("vezes") or 1)
            icone = "bi-exclamation-circle"
            texto = f"Envio recusado: {evento.get('motivo') or 'campo a corrigir'}" + (f" ({vezes}x)" if vezes > 1 else "")
        elif tipo == "assinado":
            icone, texto = "bi-patch-check-fill", f"Assinado por {evento.get('nome') or 'cliente'}"
        else:
            continue
        linhas.append({"quando": quando, "icone": icone, "texto": texto, "tipo": tipo})
    return linhas


def aparelho_de(navegador: str) -> str:
    texto = (navegador or "").lower()
    if "iphone" in texto or "ipad" in texto:
        return "iPhone"
    if "android" in texto:
        return "Android"
    if "mobile" in texto:
        return "celular"
    return "computador"


def aberto_agora(documento) -> bool:
    """O cliente está com o contrato aberto (abriu há menos de TEMPO_PARA_ASSINAR)?"""
    if documento is None or not documento.aguardando or not documento.aberto_em:
        return False
    return (timezone.now() - documento.aberto_em).total_seconds() < TEMPO_PARA_ASSINAR


def liberar_aparelho(sessao, documento) -> int:
    """O aparelho que abriu um link válido assina sem link novo. Devolve até quando (s)."""
    marcas = dict(sessao.get(CHAVE_DA_SESSAO) or {})
    chave = str(documento.pk)
    agora = int(time.time())
    marca = marcas.get(chave)
    pedaco = documento.hash_conteudo[:PEDACO_DO_HASH]
    if marca and marca.get("hash") == pedaco and int(marca.get("ate") or 0) > agora:
        return int(marca["ate"])
    ate = agora + TEMPO_PARA_ASSINAR
    marcas = {k: v for k, v in marcas.items() if int((v or {}).get("ate") or 0) > agora}
    marcas[chave] = {"hash": pedaco, "ate": ate}
    sessao[CHAVE_DA_SESSAO] = marcas
    return ate


def aparelho_liberado(sessao, documento) -> int:
    """Até quando (s) este aparelho ainda assina este documento; 0 se não."""
    marca = (sessao.get(CHAVE_DA_SESSAO) or {}).get(str(documento.pk)) if documento else None
    if not marca or marca.get("hash") != documento.hash_conteudo[:PEDACO_DO_HASH]:
        return 0
    ate = int(marca.get("ate") or 0)
    return ate if ate > int(time.time()) else 0


def registrar_abertura(documento, navegador):
    """A primeira abertura vira `aberto_em` e uma linha no diário."""
    agora = timezone.now()
    primeira = not documento.aberto_em or (agora - documento.aberto_em).total_seconds() >= TEMPO_PARA_ASSINAR
    DocumentoAssinatura.objects.filter(pk=documento.pk).update(aberto_em=agora)
    documento.aberto_em = agora
    if primeira:
        anotar(documento, "aberto", aparelho=aparelho_de(navegador))


def _nasceu_em(token) -> int:
    """O carimbo de tempo de dentro do token (só depois de conferido)."""
    try:
        return signing.b62_decode(token.rsplit(".", 2)[1])
    except (IndexError, ValueError):
        return 0


@dataclass
class LeituraDoLink:
    """O que o link aberto pelo cliente quer dizer.

    `situacao` é uma de: "valido", "expirado", "substituido" (o documento
    foi refeito; com `motivo` "link", a equipe gerou um link novo e este
    deixou de valer), "suspenso" (o orçamento deixou de estar aprovado;
    `motivo` diz o porquê, ver `motivo_da_suspensao`), "assinado" ou
    "invalido". `expira_em` é o
    instante (segundos desde 1970) em que ele deixa de valer -- é dele que
    sai o relógio da página.
    """

    situacao: str
    documento: DocumentoAssinatura | None = None
    expira_em: int = 0
    motivo: str = ""

    @property
    def valido(self):
        return self.situacao == "valido"

    @property
    def segundos_restantes(self):
        return max(0, int(self.expira_em - time.time()))


_FORMATO_DO_TOKEN = re.compile(r"^[0-9]+\.[0-9a-f]{%d}\.[0-9A-Za-z]+\.[0-9A-Za-z]+$" % PEDACO_DO_HASH)


def ler_link(token, *, bloquear=False) -> LeituraDoLink:
    """Confere o token e devolve o documento dele, com o veredito.

    A ORDEM IMPORTA. Primeiro a assinatura (link fabricado ou cortado é
    "invalido", e nada do banco é consultado). Depois o documento: o já
    assinado responde "assinado" mesmo com o link vencido -- quem tem o
    link é quem assinou, e merece o comprovante, não um "expirou". Só então
    a versão (hash) e por último o relógio.
    """
    token = (token or "").strip()
    if len(token) > 200 or not _FORMATO_DO_TOKEN.match(token):
        return LeituraDoLink("invalido")
    assinador = _assinador()
    try:
        carga = assinador.unsign(token, max_age=VALIDADE_DO_LINK)
        expirado = False
    except signing.SignatureExpired:
        carga = assinador.unsign(token)
        expirado = True
    except signing.BadSignature:
        return LeituraDoLink("invalido")

    pk, _, pedaco = carga.partition(".")
    consulta = DocumentoAssinatura.objects.select_related(
        "orcamento", "orcamento__cliente", "ordem_servico", "pedido", "adendo_de",
    )
    if bloquear:
        consulta = consulta.select_for_update(of=("self",))
    documento = consulta.filter(pk=pk).first() if pk.isdigit() else None
    if documento is None:
        return LeituraDoLink("invalido")

    expira_em = _nasceu_em(token) + VALIDADE_DO_LINK
    if documento.assinado:
        return LeituraDoLink("assinado", documento, expira_em)
    if (
        documento.situacao == DocumentoAssinatura.Situacao.SUBSTITUIDO
        or documento.hash_conteudo[:PEDACO_DO_HASH] != pedaco
    ):
        return LeituraDoLink("substituido", documento, expira_em)
    # O LINK TROCADO (seção 172): a equipe tocou em "Gerar novo link" depois
    # que este saiu. Ele não vale mais, mesmo dentro das 24 horas.
    if documento.links_validos_desde and _nasceu_em(token) < int(documento.links_validos_desde):
        return LeituraDoLink("substituido", documento, expira_em, "link")
    # A compra que o papel descreve deixou de existir (o orçamento foi
    # recusado, expirou ou virou outra versão) -- ou, no termo antigo que
    # declara "quitado", o pagamento foi desfeito. Pagamento que entra
    # depois NÃO suspende o termo de agora: ver `motivo_da_suspensao`.
    motivo = motivo_da_suspensao(documento)
    if motivo:
        return LeituraDoLink("suspenso", documento, expira_em, motivo)
    if expirado:
        return LeituraDoLink("expirado", documento, expira_em)
    return LeituraDoLink("valido", documento, expira_em)


def qr_svg(texto: str) -> str:
    """O QR do link em SVG, desenhado aqui (sem rede, sem imagem gravada).

    Uma linha de caminho por corrida de módulos escuros: o QR de um link de
    ~90 caracteres sai com 3-4 KB, leve o bastante para viajar a cada
    renovação dentro do JSON, e nítido em qualquer tamanho de tela -- o
    cliente aponta a câmera para o monitor do balcão.
    """
    import qrcode
    from qrcode.constants import ERROR_CORRECT_M

    qr = qrcode.QRCode(version=None, error_correction=ERROR_CORRECT_M, border=2)
    qr.add_data(texto)
    qr.make(fit=True)
    matriz = qr.get_matrix()
    lado = len(matriz)
    trechos = []
    for y, linha in enumerate(matriz):
        x = 0
        while x < lado:
            if linha[x]:
                inicio = x
                while x < lado and linha[x]:
                    x += 1
                trechos.append(f"M{inicio} {y}h{x - inicio}v1h-{x - inicio}z")
            else:
                x += 1
    return (
        f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {lado} {lado}" '
        f'shape-rendering="crispEdges" role="img" aria-label="QR Code do link de assinatura">'
        f'<rect width="{lado}" height="{lado}" fill="#fff"/>'
        f'<path fill="#0b0712" d="{"".join(trechos)}"/></svg>'
    )


def linha_do_prazo_no_whatsapp(expira_em=None) -> str:
    """A linha do prazo na conversa: o link é UM só (seção 172), então ela
    diz até quando ele vale, e não "a partir de agora"."""
    if expira_em:
        return (
            f"⏱️ O link vale *{prazo_do_link()}* desde que foi gerado: até "
            f"*{texto_do_vencimento(expira_em)}*. Se passar, é só pedir outro aqui."
        )
    return f"⏱️ O link vale por *{prazo_do_link()}*. Se passar, é só pedir outro aqui."


def mensagem_whatsapp(documento, link, expira_em=None) -> str:
    """O texto pronto da conversa, com o link de 24 horas.

    "Aprovado", e não "pago": o termo sai na aprovação, antes do
    pagamento -- e é verdade também para os termos antigos, que saíram de
    orçamento aprovado e pago.
    """
    conteudo = documento.conteudo or {}
    if e_adendo(conteudo):
        original = conteudo.get("original") or {}
        nome = (conteudo.get("cliente") or {}).get("nome", "")
        return "\n".join([
            f"Olá, {nome}! 👋" if nome else "Olá! 👋",
            "",
            f"Há um *adendo* ao seu {original.get('papel', 'contrato').lower()} nº {original.get('numero', '')} "
            "para assinar, direto no seu celular. É uma cláusula a mais; o resto continua como você assinou.",
            "Leia e assine aqui:",
            link,
            "",
            linha_do_prazo_no_whatsapp(expira_em),
            f"{nome_empresa()} · CNPJ {cnpj_empresa()}",
        ])
    if e_servico(conteudo) and conteudo.get("origem") == "ordem":
        from .documento_servico import mensagem_whatsapp as da_ordem

        return da_ordem(documento, link, expira_em)
    numero = (conteudo.get("orcamento") or {}).get("numero", "")
    nome = (conteudo.get("cliente") or {}).get("nome", "")
    papel = (
        "a ordem de serviço" if e_servico(conteudo)
        else "o contrato de compra e venda" if e_contrato(conteudo)
        else "o termo de compra"
    )
    return "\n".join([
        f"Olá, {nome}! 👋" if nome else "Olá! 👋",
        "",
        f"Seu pedido nº {numero} foi *aprovado*. Obrigado! ✅",
        f"Agora é só assinar {papel}, direto no seu celular. Assine aqui:",
        link,
        "",
        linha_do_prazo_no_whatsapp(expira_em),
        f"{nome_empresa()} · CNPJ {cnpj_empresa()}",
    ])


# ======================================================================
# 3. A ASSINATURA
# ======================================================================
class AssinaturaRecusada(Exception):
    """Um campo do formulário não passou. `campo` diz qual."""

    def __init__(self, mensagem, campo=""):
        super().__init__(mensagem)
        self.campo = campo


def png_da_assinatura(data_url: str) -> bytes:
    """O traço do dedo, conferido e regravado como um PNG limpo.

    O navegador manda `data:image/png;base64,...`. Aqui se confere tudo o
    que dá para conferir sem confiar no aparelho: o tamanho antes de
    decodificar, que é mesmo um PNG, as medidas, e que há traço (um quadro
    em branco não é assinatura). Regravar pelo Pillow tira qualquer pedaço
    extra que viesse dentro do arquivo.
    """
    from PIL import Image, UnidentifiedImageError

    texto = (data_url or "").strip()
    prefixo = "data:image/png;base64,"
    if not texto.startswith(prefixo):
        raise AssinaturaRecusada("Assine no quadro com o dedo (ou o mouse).", "assinatura")
    corpo = texto[len(prefixo):]
    # base64 tem 4 caracteres para cada 3 bytes: conferir antes de abrir.
    if len(corpo) > TAMANHO_MAXIMO_DA_ASSINATURA * 4 // 3 + 8:
        raise AssinaturaRecusada("A imagem da assinatura ficou grande demais. Limpe e assine de novo.", "assinatura")
    try:
        bruto = base64.b64decode(corpo, validate=True)
    except (binascii.Error, ValueError):
        raise AssinaturaRecusada("A assinatura não chegou inteira. Assine de novo.", "assinatura")
    if len(bruto) > TAMANHO_MAXIMO_DA_ASSINATURA or not bruto.startswith(b"\x89PNG\r\n\x1a\n"):
        raise AssinaturaRecusada("A assinatura não chegou inteira. Assine de novo.", "assinatura")
    try:
        imagem = Image.open(io.BytesIO(bruto))
        if imagem.format != "PNG":
            raise AssinaturaRecusada("A assinatura não chegou inteira. Assine de novo.", "assinatura")
        largura, altura = imagem.size
        if not (40 <= largura <= LADO_MAXIMO_DA_ASSINATURA and 20 <= altura <= LADO_MAXIMO_DA_ASSINATURA):
            raise AssinaturaRecusada("A assinatura não chegou inteira. Assine de novo.", "assinatura")
        imagem = imagem.convert("RGBA")
    except (UnidentifiedImageError, OSError, Image.DecompressionBombError):
        raise AssinaturaRecusada("A assinatura não chegou inteira. Assine de novo.", "assinatura")

    # Traço = pixel visível e escuro. O quadro manda o fundo transparente;
    # se vier branco, o escuro ainda separa o traço do papel.
    cinza = imagem.convert("LA")
    tinta = Image.eval(cinza.getchannel("L"), lambda v: 255 if v < 160 else 0)
    visivel = Image.eval(cinza.getchannel("A"), lambda v: 255 if v > 40 else 0)
    from PIL import ImageChops

    traco = ImageChops.multiply(tinta, visivel)
    caixa = traco.getbbox()
    if not caixa or (caixa[2] - caixa[0]) < 12 and (caixa[3] - caixa[1]) < 12:
        raise AssinaturaRecusada("O quadro está em branco. Assine com o dedo antes de enviar.", "assinatura")

    saida = io.BytesIO()
    imagem.save(saida, format="PNG", optimize=True)
    return saida.getvalue()


def conferir_campos(documento, *, nome, cpf_cnpj, concordo):
    """Nome completo, CPF/CNPJ que confere e o "Li e concordo".

    O CPF/CNPJ é conferido pelos dígitos e, quando o cadastro do cliente
    tem um documento válido, tem de ser ESSE: é o que impede um terceiro
    com o link na mão de assinar no nome do cliente com um CPF qualquer.
    """
    nome = re.sub(r"\s+", " ", (nome or "").strip())[:160]
    palavras = [p for p in nome.split(" ") if len(p.strip(".")) >= 2]
    if len(palavras) < 2:
        raise AssinaturaRecusada("Escreva o nome completo (nome e sobrenome).", "nome")

    chave = chave_documento(cpf_cnpj)
    if not documento_valido(chave):
        rotulo = tipo_documento(chave)
        raise AssinaturaRecusada(
            f"{'CPF ou CNPJ' if rotulo == 'documento' else rotulo} inválido. "
            "Confira os números.",
            "documento",
        )
    do_cadastro = chave_documento(((documento.conteudo or {}).get("cliente") or {}).get("documento", ""))
    if documento_valido(do_cadastro) and do_cadastro != chave:
        raise AssinaturaRecusada(
            f"Este {tipo_documento(chave)} não confere com o do cadastro "
            f"({mascarar_documento(do_cadastro)}). Confira os números ou "
            "fale com o atendente.",
            "documento",
        )
    if not concordo:
        raise AssinaturaRecusada("Marque “Li e concordo” para assinar.", "concordo")
    return nome, chave


def assinar(documento, *, nome, cpf_cnpj, png, ip, navegador):
    """Grava a assinatura. Quem chama já travou a linha e conferiu o link."""
    documento.situacao = DocumentoAssinatura.Situacao.ASSINADO
    documento.assinado_em = timezone.now()
    documento.assinante_nome = nome
    documento.assinante_documento = cpf_cnpj
    documento.assinatura_png = png
    documento.assinatura_ip = ip or None
    documento.assinatura_navegador = (navegador or "")[:400]
    documento.hash_assinado = hash_do_retrato(documento.conteudo)
    anotar(documento, "assinado", nome=nome)
    documento.save(update_fields=[
        "situacao", "assinado_em", "assinante_nome", "assinante_documento",
        "assinatura_png", "assinatura_ip", "assinatura_navegador",
        "hash_assinado", "atualizado",
    ])
    if documento.adendo_de_id:
        # o adendo de um documento assinado (seção 172)
        from .documento_adendo import depois_de_assinar as depois_do_adendo

        depois_do_adendo(documento)
        return documento
    if documento.pedido_id:
        # o contrato do pedido do site (seção 145): não há histórico de
        # orçamento; a equipe é avisada por quem chama (a página de assinar)
        return documento
    if documento.ordem_servico_id and not documento.orcamento_id:
        # a ordem de serviço da O.S. (seção 124): assinar é a ciência dela
        from .documento_servico import depois_de_assinar

        depois_de_assinar(documento)
        return documento
    links = documento.links_gerados
    from .documento_servico import papel_curto

    registrar_no_historico(
        documento.orcamento,
        None,
        AtividadeOrcamento.Tipo.ASSINATURA,
        (
            papel_curto(documento.conteudo)
            + (" assinada" if e_servico(documento.conteudo) else " assinado")
            + " no celular · "
            f"{mascarar_documento(cpf_cnpj)} · {links} link{'s' if links != 1 else ''} "
            f"gerado{'s' if links != 1 else ''} até a assinatura"
        ),
        autor_nome=f"{nome} (cliente)",
    )
    return documento


def documento_pontuado(valor) -> str:
    """52998224725 -> 529.982.247-25 (e o CNPJ com barra). O resto, como veio."""
    chave = chave_documento(valor)
    if len(chave) == 11 and chave.isdigit():
        return f"{chave[:3]}.{chave[3:6]}.{chave[6:9]}-{chave[9:]}"
    if len(chave) == 14:
        return f"{chave[:2]}.{chave[2:5]}.{chave[5:8]}/{chave[8:12]}-{chave[12:]}"
    return (valor or "").strip()


def assinatura_data_url(documento) -> str:
    """O PNG gravado, pronto para um <img src>."""
    if not documento.assinatura_png:
        return ""
    return "data:image/png;base64," + base64.b64encode(bytes(documento.assinatura_png)).decode("ascii")


# ======================================================================
# 4. O FREIO
# ======================================================================
def tentativas_estouradas(ip) -> bool:
    """Conta um envio deste IP e diz se passou do teto da janela.

    No cache, e só o resumo do IP, como o freio do "Monte seu projeto": o
    número some sozinho quando a janela passa. Sem cache que funcione, não
    freia -- o freio é conforto, a validação de verdade é a do link.
    """
    chave = "doc-assinatura:envios:" + hashlib.sha256((ip or "sem-ip").encode()).hexdigest()[:24]
    try:
        if cache.add(chave, 1, JANELA_DAS_TENTATIVAS):
            return False
        return cache.incr(chave) > TENTATIVAS_POR_JANELA
    except Exception:  # noqa: BLE001
        return False
