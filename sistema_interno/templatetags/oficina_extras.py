"""O que o Montar espaço kids 3D mostra dos objetos montados (LEIA-ME-V10, seção 209).

    {% load oficina_extras %}{% espaco_ou_objeto %}

Uma porta só para montar: na lista de projetos, a pessoa escolhe "Espaço" ou "Objeto", e o que a equipe já montou aparece
ali mesmo. Fica dentro de `#arquitetoLista`, antes do formulário do projeto novo; `?ver=objetos` já abre nos objetos.
O montador é do superadministrador (views_montar_3d.py): quem não o abre vê a lista de projetos como sempre foi.
"""

from django import template

register = template.Library()


@register.inclusion_tag("includes/espaco_ou_objeto.html", takes_context=True)
def espaco_ou_objeto(context, limite=12):
    # aqui dentro: as telas só carregam o montador de objetos quando a lista pede
    from ..views_montar_3d import montagens_do_acervo

    pedido = context.get("request")
    if not getattr(getattr(pedido, "user", None), "is_superuser", False):
        return {"pode": False}
    montagens = montagens_do_acervo()
    return {
        "pode": True,
        "montagens": montagens[:limite], "total": len(montagens),
        "objetos": pedido.GET.get("ver") == "objetos",
    }
