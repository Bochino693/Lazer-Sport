"""Formatação de números do painel interno.

`{{ valor|floatformat:2|intcomma }}` parece o caminho óbvio, mas em
pt-BR devolve "5,140,00": o intcomma não consegue converter a string
que o floatformat já localizou e cai no separador americano. Aqui o
número é formatado uma vez só, direto do Decimal.
"""

from decimal import Decimal, InvalidOperation

from django import template
from django.utils.formats import number_format

register = template.Library()


def _para_decimal(valor):
    if valor is None or valor == "":
        return None
    if isinstance(valor, Decimal):
        return valor
    try:
        return Decimal(str(valor))
    except (InvalidOperation, ValueError, TypeError):
        return None


@register.filter
def moeda(valor):
    """1234567.8 -> 1.234.567,80"""
    from core.formatos import dinheiro

    return dinheiro(valor)


@register.filter
def reais(valor):
    """1234567.8 -> R$ 1.234.567,80 -- o cifrão junto, uma vez só.

    Existe porque `R$ {{ x|moeda }}` espalhado por cinquenta templates é
    cinquenta chances de alguém escrever `R$ {{ x }}` sem o filtro -- que
    foi exatamente o que aconteceu. Com o cifrão dentro, esquecer o
    filtro apaga o cifrão junto, e o erro salta aos olhos.
    """
    from core.formatos import dinheiro

    return dinheiro(valor, prefixo="R$")


@register.filter
def porcento(valor):
    """20 -> 20%; 12.5 -> 12,5%.

    Sem o zero à toa: "20,00% OFF" num selo de promoção ocupa espaço
    dizendo menos que "20% OFF". Sem espaço antes do sinal, que é a
    convenção em português.
    """
    from core.formatos import medida as _medida

    escrito = _medida(valor, unidade="")
    return f"{escrito}%" if escrito else ""


@register.filter
def medida(valor, unidade="m"):
    """2.00 -> 2 m; 2.50 -> 2,5 m. Vazio continua vazio.

    `{{ brinquedo.altura_m|medida }}` ou `{{ peso|medida:"kg" }}`. Ver
    `core/formatos.py`: os zeros à direita caem de propósito, porque é
    assim que se lê uma fita métrica.
    """
    from core.formatos import medida as _medida

    return _medida(valor, unidade)


@register.filter
def numero(valor):
    """5140 -> 5.140"""
    convertido = _para_decimal(valor)
    if convertido is None:
        return "0"

    return number_format(int(convertido), force_grouping=True)


@register.filter
def da_nota(valor, minimo=0):
    """Quantidade ou valor de nota fiscal, até 4 casas: 5.0000 -> 5; 1.9830 -> 1,983.

    A nota imprime 4 casas, e parafuso a R$ 0,034 não pode virar "0,03" na
    conferência (seção 115). `|da_nota:2` garante as 2 casas do dinheiro
    (3.4 -> 3,40; 0.034 -> 0,034).
    """
    convertido = _para_decimal(valor)
    if convertido is None:
        return "0"
    convertido = convertido.quantize(Decimal("0.0001")).normalize()
    casas = max(-convertido.as_tuple().exponent, 0)
    try:
        casas = max(casas, int(minimo or 0))
    except (TypeError, ValueError):
        pass
    return number_format(convertido, decimal_pos=casas, force_grouping=True)


# ======================================================================
# A VERSÃO DO ESTÁTICO SAI DO ARQUIVO, E NÃO DA MEMÓRIA DE QUEM EDITA
# ======================================================================
# O QUE ACONTECEU. A folha do painel era pedida como
# `{% static 'interno/interno_modern.css' %}?v=35` -- um número digitado
# à mão. Quem mexia no CSS precisava lembrar de trocá-lo. Uma rodada
# inteira de correções de cor foi para produção com o `v=35` intacto, e
# durante 24 horas (o `max-age` do WhiteNoise) todo navegador que já
# tinha aberto o painel continuou usando a folha velha.
#
# O sintoma é cruel de diagnosticar: o HTML é sempre novo, porque página
# não se cacheia; só o CSS fica para trás. A tela mostra a marcação nova
# com o estilo antigo, e a leitura óbvia é "a correção não funcionou" --
# quando ela nunca chegou.
#
# Aqui a versão é a impressão digital do conteúdo. Mudou o arquivo,
# mudou a URL, o navegador busca de novo; não mudou, ele reaproveita o
# que tem. Não há número para lembrar, então não há número para
# esquecer.

import hashlib
import posixpath
import re
from pathlib import Path

from django.conf import settings
from django.contrib.staticfiles import finders
from django.templatetags.static import static
from django.utils.html import format_html_join

from core.estaticos import SUFIXOS_DE_PROGRAMA, pasta_de_modulos, versao_dos_modulos

#: Hash por caminho. Em produção os arquivos não mudam enquanto o
#: processo vive, então calcular uma vez é o certo -- e ler o CSS inteiro
#: a cada requisição de página seria caro à toa.
_IMPRESSOES = {}


def _caminho_no_disco(caminho):
    """Onde este estático está agora: no app (dev) ou no STATIC_ROOT (prod).

    `finders` só enxerga os diretórios de origem, e é o que vale em
    desenvolvimento. Em produção o `collectstatic` já juntou tudo no
    STATIC_ROOT, e é de lá que o WhiteNoise serve.
    """
    achado = finders.find(caminho)
    if achado:
        return Path(achado)

    raiz = getattr(settings, "STATIC_ROOT", None)
    if raiz:
        candidato = Path(raiz) / caminho
        if candidato.is_file():
            return candidato
    return None


def _impressao_digital(caminho):
    # A impressão já calculada sai daqui, sem procurar o arquivo de novo.
    # Era o `finders.find` que custava: ele percorre as pastas de estáticos
    # de todos os apps a cada chamada (~20 µs), e uma página do site chama
    # `estatico` de trinta a cem vezes -- o hash já estava guardado, a
    # procura não. Em desenvolvimento continua procurando: a chave leva o
    # mtime, e salvar o CSS tem de bastar.
    if not settings.DEBUG and caminho in _IMPRESSOES:
        return _IMPRESSOES[caminho]
    arquivo = _caminho_no_disco(caminho)
    if arquivo is None:
        # Estático que não existe não pode derrubar a página inteira: sem
        # versão, o navegador ainda carrega o arquivo (ou toma 404 nele
        # sozinho), e o resto da tela continua de pé.
        return ""

    # Em desenvolvimento o arquivo muda debaixo do processo, então a
    # chave carrega o mtime: salvar o CSS e recarregar precisa bastar.
    chave = (caminho, arquivo.stat().st_mtime_ns) if settings.DEBUG else caminho
    if pasta_de_modulos(caminho):
        # O módulo carrega os vizinhos pelo nome: a versão é a da pasta toda,
        # senão a correção num deles não chega a quem já abriu a tela.
        if settings.DEBUG:
            chave = (caminho, max(a.stat().st_mtime_ns for a in arquivo.parent.rglob("*") if a.suffix in SUFIXOS_DE_PROGRAMA))
        if chave not in _IMPRESSOES:
            _IMPRESSOES[chave] = versao_dos_modulos(arquivo.parent)
        return _IMPRESSOES[chave]
    if chave not in _IMPRESSOES:
        _IMPRESSOES[chave] = hashlib.sha256(
            arquivo.read_bytes()
        ).hexdigest()[:10]
    return _IMPRESSOES[chave]


@register.simple_tag
def estatico(caminho):
    """Como `{% static %}`, com uma versão que acompanha o conteúdo.

    Use no lugar de `{% static '...' %}?v=N` para qualquer CSS ou JS do
    painel. O `?v=` continua existindo na URL -- é ele que faz o
    navegador buscar de novo --, só não é mais digitado por ninguém.
    """
    endereco = static(caminho)
    versao = _impressao_digital(caminho)
    return f"{endereco}?v={versao}" if versao else endereco


#: O que um módulo importa ao abrir (`import x from "./y.js"`). O `import("./y.js")` fica de fora: é o que se busca só quando precisa.
_IMPORTA = re.compile(r"""(?:\bfrom|\bimport)\s*["'](\.{1,2}/[^"'\s]+\.js(?:\?[^"'\s]*)?)["']""")
_ADIANTADOS = {}


def _como_e_servido(caminho):
    """O arquivo que o navegador recebe: o do STATIC_ROOT em produção (com o `?v=` nos imports), o do app em desenvolvimento."""
    raiz = getattr(settings, "STATIC_ROOT", None)
    if raiz and not settings.DEBUG and (Path(raiz) / caminho).is_file():
        return Path(raiz) / caminho
    achado = finders.find(caminho)
    return Path(achado) if achado else None


def _modulos_de(entrada):
    """Todos os módulos que `entrada` puxa, no endereço exato em que o navegador vai pedir cada um."""
    vistos, fila = {}, [(entrada, "")]
    while fila:
        caminho, versao = fila.pop(0)
        if caminho in vistos:
            continue
        arquivo = _como_e_servido(caminho)
        if arquivo is None or not arquivo.is_file():
            continue
        vistos[caminho] = versao
        for alvo in _IMPORTA.findall(arquivo.read_text(encoding="utf-8", errors="replace")):
            nome, _, busca = alvo.partition("?")
            fila.append((posixpath.normpath(posixpath.join(posixpath.dirname(caminho), nome)), busca))
    return vistos


@register.simple_tag
def adiantar_modulos(*entradas):
    """`<link rel="modulepreload">` de cada módulo que a tela vai usar.

    Sem isto o navegador só descobre um módulo depois de ler o anterior, e
    no celular cada degrau dessa escada é uma ida e volta à rede. Com a
    lista na página ele busca todos juntos. O endereço tem de ser
    igualzinho ao do import, senão o arquivo é baixado duas vezes: por isso
    sai do próprio arquivo servido.
    """
    chave = entradas
    if settings.DEBUG or chave not in _ADIANTADOS:
        enderecos = {}
        for entrada in entradas:
            for caminho, busca in _modulos_de(entrada).items():
                endereco = estatico(caminho) if caminho in entradas and not caminho.startswith("vendor/") else static(caminho) + (f"?{busca}" if busca else "")
                enderecos.setdefault(endereco, None)
        _ADIANTADOS[chave] = format_html_join("\n", '<link rel="modulepreload" href="{}">', ((e,) for e in enderecos))
    return _ADIANTADOS[chave]


@register.inclusion_tag("includes/prazo_producao.html")
def campo_prazo(objeto, compacto=False):
    """O campo do prazo de produção de um pedido ou orçamento (seção 89).

    O mesmo desenho que o producao-etiquetas.js monta na janela do
    orçamento: o número de dias úteis, gravado sozinho ao sair do campo, e
    a previsão embaixo. O número e a nota saem de `views_funil`, a mesma
    conta da resposta do servidor depois de gravar.
    """
    from ..views_funil import dados_do_prazo, prazo_editavel

    dados = dados_do_prazo(objeto)
    tipo = "orcamento" if objeto.__class__.__name__ == "Orcamento" else "pedido"
    return {
        "prazo": dados,
        "editavel": prazo_editavel(objeto),
        "id_campo": f"prazo-{tipo}-{objeto.pk}",
        "compacto": compacto,
    }



# ----------------------------------------------------------------------
# O PRAZO DE ENTREGA ANTES DA COMPRA (LEIA-ME-V10, seção 112)
# ----------------------------------------------------------------------
@register.inclusion_tag("partials/prazo_entrega.html")
def prazo_de_entrega(objeto=None, carrinho=None, quantidade=1, pedido=None):
    """"Fica pronto em 4 dias úteis" -- ou com a fila: "20 a 35 dias úteis".

    A conta é a da lista de montagem (sistema_interno.montagem): a fila de
    agora + a montagem pelo m³; brinquedão um por vez; peça em 3 dias. Um
    erro aqui nunca derruba a página do produto: a linha só não aparece.
    """
    import logging

    from sistema_interno import montagem

    try:
        if pedido is not None:
            prazo = montagem.prazo_de_entrega(pedido)
        elif carrinho is not None:
            prazo = montagem.prazo_do_carrinho(carrinho)
        else:
            prazo = montagem.prazo_do_produto(objeto, int(quantidade or 1))
    except Exception:  # noqa: BLE001
        logging.getLogger(__name__).exception("prazo_de_entrega: falhou")
        prazo = None
    return {"prazo": prazo}
