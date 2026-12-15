"""A assinatura do representante SINTÉTICA para os testes (LEIA-ME-V10, seção 174).

Sem a assinatura do representante cadastrada nenhum documento é gerado e
nenhuma proposta é enviada. Os testes que geram documento (ou enviam
proposta) cadastram ANTES este rabisco desenhado em código -- a assinatura
de verdade nunca entra no repositório (seção 152).

Não passa por `assinatura_representante.tratar` (o Pillow de propósito
fica fora do caminho de cada `setUp`): grava direto o PNG transparente que o
tratamento produziria, e limpa o cache, como `salvar` faz.

    from .apoio_assinatura_teste import ComAssinaturaDoRepresentante

    class MeusTestes(ComAssinaturaDoRepresentante, TestCase):
        ...

ou, numa base que já tem `setUp`, `cadastrar_assinatura_sintetica()`.
"""

from __future__ import annotations

import hashlib
import io
from functools import lru_cache


@lru_cache(maxsize=1)
def png_sintetico() -> bytes:
    """Um rabisco azul num PNG transparente (420 x 120), desenhado em código."""
    from PIL import Image, ImageDraw

    imagem = Image.new("RGBA", (420, 120), (0, 0, 0, 0))
    desenho = ImageDraw.Draw(imagem)
    pontos = [(12, 92), (70, 24), (118, 96), (176, 20), (236, 90), (300, 28), (356, 84), (408, 40)]
    desenho.line(pontos, fill=(24, 34, 120, 255), width=6, joint="curve")
    desenho.arc([20, 10, 400, 112], 170, 380, fill=(24, 34, 120, 255), width=4)
    saida = io.BytesIO()
    imagem.save(saida, format="PNG")
    return saida.getvalue()


def cadastrar_assinatura_sintetica(usuario=None):
    """Cadastra (troca) a assinatura do representante pelo rabisco sintético."""
    from . import assinatura_representante
    from .models import AssinaturaRepresentante

    png = png_sintetico()
    AssinaturaRepresentante.objects.all().delete()
    linha = AssinaturaRepresentante.objects.create(
        png=png, largura=420, altura=120, sha256=hashlib.sha256(png).hexdigest(),
        enviada_por=usuario if getattr(usuario, "is_authenticated", False) else None,
    )
    assinatura_representante.esquecer()
    # o cache já quente, como no servidor depois da primeira tela: os
    # testes que contam consultas não pagam a leitura da imagem
    assinatura_representante.imagem_atual()
    return linha


class ComAssinaturaDoRepresentante:
    """Mistura para TestCase: a assinatura sintética cadastrada em cada teste."""

    def setUp(self):
        super().setUp()
        cadastrar_assinatura_sintetica()
