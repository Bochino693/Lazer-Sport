"""Os projetos do Arquiteto 3D na página Projetos do site (LEIA-ME-V10, seção 191).

A equipe escolhe, projeto por projeto, o que aparece (`ProjetoPublicado.visivel`).
O site mostra a cópia publicada: a imagem de capa, o título e o texto escritos
para o público e o 3D para girar, medir e passear. O nome interno, o cliente e
a conversa nunca saem daqui.

Enquanto nenhum projeto em 3D está visível, o site segue com a galeria de
fotos de antes; com o primeiro visível, a galeria dá lugar aos projetos em 3D.
"""

from __future__ import annotations

from django.conf import settings
from django.db import transaction
from django.urls import reverse
from django.utils.text import slugify

from core.home_cache import invalidate_public_catalog_caches
from core.objetos_3d import tabela_pronta

from .models import ProjetoPublicado

#: O que a lista precisa; o documento (`dados`) só é lido na página de um projeto.
CAMPOS = ("id", "titulo", "texto", "medidas", "itens", "capa", "atualizado")


def visiveis():
    return ProjetoPublicado.objects.filter(visivel=True)


def endereco(publicado):
    """O endereço no site (`urlconf`: o painel, em interno., tem outro mapa de endereços)."""
    return reverse("projeto_3d", args=[publicado.pk, slugify(publicado.titulo)[:70] or "projeto"], urlconf=settings.ROOT_URLCONF)


def endereco_da_capa(publicado):
    """O endereço muda quando a capa muda: o navegador pode guardar à vontade."""
    if not publicado.capa:
        return ""
    versao = int(publicado.atualizado.timestamp()) if publicado.atualizado else 0
    return reverse("projeto_3d_capa", args=[publicado.pk, versao], urlconf=settings.ROOT_URLCONF)


def cartoes(limite=None):
    """Os projetos visíveis, prontos para o template (dicionários simples: vão para o cache público)."""
    if not tabela_pronta(ProjetoPublicado):
        return []
    lista = visiveis().only(*CAMPOS)
    return [
        {"id": p.pk, "titulo": p.titulo, "texto": p.texto, "medidas": p.medidas, "itens": (p.itens or [])[:30], "url": endereco(p), "capa": endereco_da_capa(p)}
        for p in (lista[:limite] if limite else lista)
    ]


def avisar_o_site():
    """A lista e a Home saem do cache do catálogo: mudou o que aparece, a próxima visita já vê."""
    invalidate_public_catalog_caches()
    transaction.on_commit(invalidate_public_catalog_caches)
