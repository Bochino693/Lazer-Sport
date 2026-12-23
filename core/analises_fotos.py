"""A foto de cada item nas estatísticas: o pódio, o ranking e os pontos (LEIA-ME-V10, seção 196).

NENHUMA IDA A MAIS AO BANCO. O painel fala com um banco em outra região (cada
consulta custa ~170 ms de ida e volta): a foto vem na MESMA consulta que busca o
nome (`expressao`, anotada em core.analises_tipos._nomes). Só o ranking de
Pedidos, que tira o nome do próprio pedido, faz uma consulta para as fotos --
uma, de todos os tipos juntos (`fotos_de`, por UNION).

A FOTO É PEQUENA: 240 px (core.fotos.reduzir_imagem). E a que só o Cloudinary
tinha, fora do ar (seção 133), conta como sem foto: a tela põe o ícone do assunto.
"""

from __future__ import annotations

from django.db.models import CharField, F, OuterRef, Subquery, Value
from django.db.models.functions import Coalesce, NullIf

LARGURA = 240


def _primeira(modelo, dono, *ordem):
    return Subquery(modelo.objects.filter(**{dono: OuterRef("pk")}).order_by(*ordem).values("imagem")[:1], output_field=CharField())


def expressao(tipo):
    """O nome do arquivo da foto de cada linha do modelo daquele tipo."""
    from .models import ImagemBrinquedo, ImagemEvento, ImagemPeca, ImagemProjetoBrinquedo

    if tipo == "brinquedo":
        # a capa; sem ela, a primeira da galeria (a mesma regra da ficha)
        return Coalesce(NullIf(F("imagem_brinquedo"), Value("")), _primeira(ImagemBrinquedo, "brinquedo", "ordem", "id"), output_field=CharField())
    if tipo == "peca":
        return _primeira(ImagemPeca, "peca_reposicao", "ordem", "id")
    if tipo == "combo":
        return F("imagem_combo")
    if tipo == "promocao":
        return Coalesce(NullIf(F("imagem_promocao"), Value("")), F("brinquedos__imagem_brinquedo"), output_field=CharField())
    if tipo == "evento":
        return _primeira(ImagemEvento, "evento", "id")
    if tipo == "projeto":
        return Subquery(
            ImagemProjetoBrinquedo.objects.filter(brinquedo__projeto=OuterRef("pk")).order_by("id").values("imagem")[:1],
            output_field=CharField(),
        )
    raise ValueError(f"tipo sem foto: {tipo}")


def _campo(tipo):
    from .models import Brinquedos, Combos, ImagemEvento, ImagemPeca, ImagemProjetoBrinquedo, Promocoes

    modelo, campo = {
        "brinquedo": (Brinquedos, "imagem_brinquedo"), "peca": (ImagemPeca, "imagem"), "combo": (Combos, "imagem_combo"),
        "promocao": (Promocoes, "imagem_promocao"), "evento": (ImagemEvento, "imagem"), "projeto": (ImagemProjetoBrinquedo, "imagem"),
    }[tipo]
    return modelo._meta.get_field(campo)


def endereco(tipo, nome):
    """O endereço da foto reduzida, ou None (sem foto, ou foto que não sai de lugar nenhum agora)."""
    from .fotos import foto_disponivel, reduzir_imagem, url_da_imagem

    nome = str(nome or "")
    if not nome:
        return None
    campo = _campo(tipo)
    arquivo = campo.attr_class(None, campo, nome)
    if not foto_disponivel(arquivo):
        return None
    return reduzir_imagem(url_da_imagem(arquivo), LARGURA) or None


def fotos_de(pares):
    """{(tipo, id): endereço} de itens de vários tipos, numa consulta só."""
    from .models import Brinquedos, Combos, PecasReposicao, Promocoes

    modelos = {"brinquedo": Brinquedos, "peca": PecasReposicao, "combo": Combos, "promocao": Promocoes}
    por_tipo = {}
    for tipo, pk in pares:
        if tipo in modelos:
            por_tipo.setdefault(tipo, set()).add(pk)
    partes = [
        modelos[tipo].objects.filter(pk__in=ids).order_by().annotate(_tipo=Value(tipo, output_field=CharField()), _foto=Coalesce(expressao(tipo), Value(""), output_field=CharField()))
        .values_list("_tipo", "pk", "_foto")
        for tipo, ids in por_tipo.items()
    ]
    if not partes:
        return {}
    linhas = partes[0].union(*partes[1:], all=True) if len(partes) > 1 else partes[0]
    return {(tipo, pk): foto for tipo, pk, nome in linhas if (foto := endereco(tipo, nome))}
