"""As fotos do lugar do cliente: conferidas, regravadas e com os cantos marcados.

Cada imagem é aberta e regravada aqui (JPEG, no máximo 1600 px): o que não é
imagem não entra, e os dados do aparelho gravados na foto (o EXIF, com o
lugar onde ela foi tirada) ficam para trás. Quem usa é o Arquiteto 3D
(sistema_interno/views_arquiteto.py). Vieram do "Monte seu espaço", que saiu
do site (LEIA-ME 191).
"""

from __future__ import annotations

import io
import json

#: Cada imagem que chega (a tela manda bem menos: até 1600 px em JPEG).
TAMANHO_DA_IMAGEM = 12 * 1024 * 1024
#: O lado maior da imagem guardada.
LADO_GUARDADO = 1600


class ImagemInvalida(ValueError):
    pass


def preparar_imagem(arquivo, nome, *, transparencia=False):
    """A imagem que chegou, conferida e regravada: JPEG, até LADO_GUARDADO px, sem os dados do aparelho.

    `transparencia`: o logotipo recortado (com fundo transparente de verdade) sai em PNG, para virar adesivo.

    Levanta ImagemInvalida se não for uma imagem (JPEG, PNG ou WEBP) de tamanho razoável.
    """
    from django.core.files.base import ContentFile
    from PIL import Image, ImageOps, UnidentifiedImageError

    if getattr(arquivo, "size", 0) > TAMANHO_DA_IMAGEM:
        raise ImagemInvalida("Uma das fotos é grande demais.")
    try:
        bruto = arquivo.read()
        with Image.open(io.BytesIO(bruto)) as conferir:
            conferir.verify()
        with Image.open(io.BytesIO(bruto)) as imagem:
            if imagem.format not in {"JPEG", "PNG", "WEBP"}:
                raise ImagemInvalida("Mande as fotos em JPG ou PNG.")
            if imagem.width * imagem.height > 40_000_000:
                raise ImagemInvalida("Uma das fotos é grande demais.")
            imagem = ImageOps.exif_transpose(imagem)
            if transparencia and (imagem.mode in {"RGBA", "LA", "PA"} or "transparency" in imagem.info):
                recortada = imagem.convert("RGBA")
                if recortada.getchannel("A").getextrema()[0] < 250:
                    recortada.thumbnail((LADO_GUARDADO, LADO_GUARDADO))
                    saida = io.BytesIO()
                    # só os pontos da imagem: nenhum texto nem dado que veio no arquivo
                    limpa = Image.new("RGBA", recortada.size)
                    limpa.paste(recortada)
                    limpa.save(saida, "PNG", optimize=True)
                    return ContentFile(saida.getvalue(), name=nome.rsplit(".", 1)[0] + ".png")
            if imagem.mode != "RGB":
                fundo = Image.new("RGB", imagem.size, (255, 255, 255))
                fundo.paste(imagem.convert("RGBA"), mask=imagem.convert("RGBA").split()[-1])
                imagem = fundo
            imagem.thumbnail((LADO_GUARDADO, LADO_GUARDADO))
            saida = io.BytesIO()
            # sem exif=: a foto regravada não leva os dados do aparelho
            imagem.save(saida, "JPEG", quality=85, optimize=True)
    except ImagemInvalida:
        raise
    except (UnidentifiedImageError, OSError, ValueError, Image.DecompressionBombError) as erro:
        raise ImagemInvalida("Uma das fotos não abriu. Mande em JPG ou PNG.") from erro
    return ContentFile(saida.getvalue(), name=nome)


def cantos_da_foto(texto):
    """Os quatro cantos marcados na foto: {pontos [[x, y] x4], giro, frente} ou {} se não vierem certos."""
    try:
        c = json.loads(texto or "{}")
    except (ValueError, TypeError):
        return {}
    if not isinstance(c, dict):
        return {}
    pontos = c.get("pontos")
    if not (isinstance(pontos, list) and len(pontos) == 4):
        return {}
    limpos = []
    for p in pontos:
        if not (isinstance(p, (list, tuple)) and len(p) == 2):
            return {}
        try:
            x, y = float(p[0]), float(p[1])
        except (TypeError, ValueError):
            return {}
        # fração da foto; o canto fora dela vai um pouco além (o palco tem margem)
        if not (-3 <= x <= 4 and -3 <= y <= 4):
            return {}
        limpos.append([round(x, 5), round(y, 5)])
    giro = c.get("giro")
    return {
        "pontos": limpos,
        "giro": giro if isinstance(giro, int) and 0 <= giro <= 3 else 0,
        "frente": c.get("frente") is not False,
    }
