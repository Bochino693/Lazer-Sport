"""AS CAPAS DOS JOGOS LIVRES (LEIA-ME-V10, seções 157 e 163): arte NOSSA, desenhada por código.

Nada de logo, captura ou arte de outra pessoa: cada capa é a cor do jogo num
degradê para a noite do portal, um MOTIVO desenhado aqui (as peças do
quebra-cabeça, a estrada da corrida, as cartas, o tabuleiro, o cartucho...),
o nome do jogo nas fontes da casa (Titan One e Fredoka, as do Strike Kids) e o
selo amarelo "JOGO LIVRE · <licença>". Quadrada (600 x 600, WebP leve): o
cartão do portal mostra a capa INTEIRA, sem cortar.

Desenhada em 1200 px e reduzida para 600 (as bordas saem lisas).
"""

from __future__ import annotations

import hashlib
import math
import random
from io import BytesIO
from pathlib import Path

#: Mudou o desenho? Suba a versão: as capas são refeitas na próxima publicação.
VERSAO_DO_DESENHO = "5"
LADO = 600
_ESCALA = 2
_FONTES = Path(__file__).resolve().parent / "static/site/arena/jogos/strike-kids"
NOITE = (7, 14, 36)
AMARELO = (255, 210, 63)

#: Os nomes dos gêneros na capa.
GENEROS = {
    "acao": "Ação", "aventura": "Aventura", "corrida": "Corrida", "esporte": "Esporte", "luta": "Luta",
    "plataforma": "Plataforma", "puzzle": "Quebra-cabeça", "rpg": "RPG", "tiro": "Tiro", "musica": "Música",
    "infantil": "Infantil", "cartas": "Cartas", "tabuleiro": "Tabuleiro", "arcade": "Arcade", "estrategia": "Estratégia", "outros": "Jogo",
}

#: O motivo de cada gênero, quando o jogo não diz o dele.
MOTIVO_DO_GENERO = {
    "puzzle": "blocos", "acao": "estrelas", "arcade": "estrelas", "tiro": "nave", "corrida": "estrada",
    "plataforma": "plataformas", "cartas": "cartas", "tabuleiro": "tabuleiro", "rpg": "fogueira",
    "aventura": "fogueira", "infantil": "bolhas", "estrategia": "torre",
}


def assinatura(dados) -> str:
    """O que muda a capa (o desenho, o nome, a cor, o motivo, a licença): 8 letras."""
    partes = [VERSAO_DO_DESENHO, dados["nome"], dados.get("cor", ""), dados.get("motivo", ""),
              dados.get("categoria", ""), dados.get("licenca", ""), dados.get("sistema", "")]
    return hashlib.sha1("|".join(partes).encode()).hexdigest()[:8]


def _rgb(cor):
    cor = (cor or "#3fd0ff").lstrip("#")
    return tuple(int(cor[i:i + 2], 16) for i in (0, 2, 4))


def _mistura(a, b, t):
    return tuple(int(a[i] * (1 - t) + b[i] * t) for i in range(3))


def _clara(cor, t=.45):
    return _mistura(cor, (255, 255, 255), t)


def _escura(cor, t=.5):
    return _mistura(cor, (0, 0, 0), t)


def capa(dados) -> bytes:
    """A capa do jogo (WebP 600 x 600)."""
    from PIL import Image, ImageDraw, ImageFilter, ImageFont

    lado = LADO * _ESCALA
    cor = _rgb(dados.get("cor"))
    semente = random.Random(dados["slug"])

    # 1. o degradê: a cor do jogo em cima, a noite do portal embaixo (na diagonal)
    fundo = Image.new("RGB", (lado, lado), NOITE)
    faixa = Image.linear_gradient("L").resize((lado, lado))
    fundo.paste(Image.new("RGB", (lado, lado), _mistura(cor, NOITE, .08)), mask=faixa.point(lambda v: 255 - v))
    diagonal = Image.linear_gradient("L").rotate(45, expand=True).resize((lado, lado))
    fundo = Image.composite(fundo, Image.new("RGB", (lado, lado), _escura(cor, .55)), diagonal.point(lambda v: 255 - v // 3))

    # 2. a luz atrás do motivo
    luz = Image.new("L", (lado, lado), 0)
    ImageDraw.Draw(luz).ellipse([lado * .18, lado * .02, lado * .98, lado * .78], fill=150)
    luz = luz.filter(ImageFilter.GaussianBlur(lado * .09))
    fundo = Image.composite(Image.new("RGB", (lado, lado), _clara(cor, .35)), fundo, luz)

    # 3. o motivo (camada transparente, com sombra suave)
    camada = Image.new("RGBA", (lado, lado), (0, 0, 0, 0))
    motivo = dados.get("motivo") or MOTIVO_DO_GENERO.get(dados.get("categoria", ""), "estrelas")
    pincel = ImageDraw.Draw(camada)
    pincel.imagem = camada  # o motivo das cartas cola cartas giradas na camada
    _MOTIVOS.get(motivo, _estrelas)(pincel, lado, cor, semente, dados)
    # um pouco menor e mais para baixo: os cantos de cima são dos selos do cartão (HTML5, Novo, a ficha)
    menor = camada.resize((int(lado * .86), int(lado * .86)), Image.LANCZOS)
    camada = Image.new("RGBA", (lado, lado), (0, 0, 0, 0))
    camada.alpha_composite(menor, (int(lado * .12), int(lado * .1)))
    sombra = Image.new("RGBA", (lado, lado), (0, 0, 0, 0))
    sombra.putalpha(camada.getchannel("A").point(lambda v: v * 0.55))
    sombra = sombra.filter(ImageFilter.GaussianBlur(14))
    base = fundo.convert("RGBA")
    base.alpha_composite(sombra, (0, 18))
    base.alpha_composite(camada)

    # 4. o pé escuro, para o nome ler bem
    pe = Image.linear_gradient("L").resize((lado, lado)).point(lambda v: max(0, (v - 110)) * 255 // 145)
    escuro = Image.new("RGBA", (lado, lado), NOITE + (235,))
    escuro.putalpha(pe.point(lambda v: v * 235 // 255))
    base.alpha_composite(escuro)

    # 5. o nome, o gênero e o selo
    desenho = ImageDraw.Draw(base)
    margem = 70
    nome = dados["nome"]
    tamanho = 200
    fonte = ImageFont.truetype(str(_FONTES / "titan_one.ttf"), tamanho)
    while tamanho > 96:
        fonte = ImageFont.truetype(str(_FONTES / "titan_one.ttf"), tamanho)
        linhas = _quebrar(desenho, nome, fonte, lado - 2 * margem)
        if len(linhas) <= 2 and all(desenho.textlength(l, font=fonte) <= lado - 2 * margem for l in linhas):
            break
        tamanho -= 8
    linhas = _quebrar(desenho, nome, fonte, lado - 2 * margem)[:2]
    pequena = ImageFont.truetype(str(_FONTES / "fredoka_700.ttf"), 50)
    y_selo = lado - 150
    y = y_selo - 40 - len(linhas) * int(tamanho * 1.02)
    for linha in linhas:
        desenho.text((margem + 6, y + 10), linha, font=fonte, fill=(0, 0, 0, 150))
        desenho.text((margem, y), linha, font=fonte, fill=(255, 255, 255, 255))
        y += int(tamanho * 1.02)
    selo = "JOGO LIVRE · " + dados["licenca"].split(" ")[0]
    largura = desenho.textlength(selo, font=pequena)
    desenho.rounded_rectangle([margem, y_selo, margem + largura + 64, y_selo + 84], radius=42, fill=AMARELO + (255,))
    desenho.text((margem + 32, y_selo + 12), selo, font=pequena, fill=(36, 22, 0, 255))
    genero = GENEROS.get(dados.get("categoria", ""), "")
    plataforma = dados.get("plataforma_nome") or "HTML5"
    livre = lado - margem - (margem + largura + 96)
    for rotulo in (f"{genero} · {plataforma}" if genero else plataforma, genero or plataforma, ""):
        if desenho.textlength(rotulo, font=pequena) <= livre:
            break
    desenho.text((margem + largura + 96, y_selo + 14), rotulo, font=pequena, fill=(255, 255, 255, 210))

    saida = BytesIO()
    base.convert("RGB").resize((LADO, LADO), Image.LANCZOS).save(saida, format="WEBP", quality=84, method=6)
    return saida.getvalue()


def _quebrar(desenho, texto, fonte, largura):
    linhas, atual = [], ""
    for palavra in texto.split():
        teste = (atual + " " + palavra).strip()
        if desenho.textlength(teste, font=fonte) > largura and atual:
            linhas.append(atual)
            atual = palavra
        else:
            atual = teste
    linhas.append(atual)
    return linhas


# ---------------------------------------------------------------- os motivos
# Cada um desenha na metade de cima (o nome fica embaixo), em formas simples.

def _blocos(d, lado, cor, sorte, dados):
    """Peças de quebra-cabeça: a grade de quadradinhos arredondados com números."""
    from PIL import ImageFont

    n, passo, x0, y0 = 3, 190, lado * .42, lado * .07
    fonte = ImageFont.truetype(str(_FONTES / "titan_one.ttf"), 70)
    numeros = ["2", "4", "8", "16", "32", "64", "128", "256", "512"]
    for i in range(n):
        for j in range(n):
            if sorte.random() < .18:
                continue
            t = (i * n + j) / (n * n)
            tom = _mistura(_clara(cor, .7), _escura(cor, .15), t)
            x, y = x0 + j * passo, y0 + i * passo
            d.rounded_rectangle([x, y, x + passo - 22, y + passo - 22], radius=30, fill=tom + (255,))
            texto = numeros[(i * n + j) % len(numeros)]
            w = d.textlength(texto, font=fonte)
            d.text((x + (passo - 22 - w) / 2, y + 48), texto, font=fonte, fill=_escura(cor, .55) + (255,))


def _hexagono(d, lado, cor, sorte, dados):
    cx, cy = lado * .66, lado * .32
    cores = [(231, 76, 60), (241, 196, 15), (52, 152, 219), (46, 204, 113)]
    for anel in range(4, 0, -1):
        r = 70 + anel * 62
        for k in range(6):
            a0, a1 = math.radians(60 * k - 90), math.radians(60 * (k + 1) - 90)
            pontos = [(cx + r * math.cos(a0), cy + r * math.sin(a0)), (cx + r * math.cos(a1), cy + r * math.sin(a1)),
                      (cx + (r - 50) * math.cos(a1), cy + (r - 50) * math.sin(a1)), (cx + (r - 50) * math.cos(a0), cy + (r - 50) * math.sin(a0))]
            if sorte.random() < .55:
                d.polygon(pontos, fill=cores[(anel + k) % 4] + (255,))
    pontos = [(cx + 64 * math.cos(math.radians(60 * k - 90)), cy + 64 * math.sin(math.radians(60 * k - 90))) for k in range(6)]
    d.polygon(pontos, fill=(255, 255, 255, 255))


def _estrelas(d, lado, cor, sorte, dados):
    """Arcade: estrelas, um planeta com anel e rastros de luz."""
    for _ in range(70):
        x, y, r = sorte.uniform(0, lado), sorte.uniform(0, lado * .7), sorte.choice((3, 4, 6, 8))
        d.ellipse([x - r, y - r, x + r, y + r], fill=(255, 255, 255, sorte.randint(120, 255)))
    cx, cy, r = lado * .7, lado * .3, 170
    d.ellipse([cx - r, cy - r, cx + r, cy + r], fill=_clara(cor, .3) + (255,))
    d.ellipse([cx - r + 40, cy - r + 30, cx + r - 90, cy + r - 120], fill=_clara(cor, .55) + (255,))
    d.arc([cx - 300, cy - 70, cx + 300, cy + 90], 160, 380, fill=AMARELO + (255,), width=22)


def _nave(d, lado, cor, sorte, dados):
    _estrelas(d, lado, cor, sorte, dados)
    cx, cy = lado * .38, lado * .36
    d.polygon([(cx, cy - 120), (cx + 80, cy + 90), (cx, cy + 50), (cx - 80, cy + 90)], fill=(255, 255, 255, 255))
    d.polygon([(cx, cy - 60), (cx + 30, cy + 30), (cx - 30, cy + 30)], fill=cor + (255,))
    for k in range(6):
        a = math.radians(k * 60 + 15)
        x, y = cx + 300 * math.cos(a), cy + 220 * math.sin(a)
        d.regular_polygon((x, y, 34), 4, rotation=45, fill=(255, 80, 120, 230))


def _estrada(d, lado, cor, sorte, dados):
    """Corrida: a estrada em perspectiva até o horizonte, com o sol e as faixas."""
    horizonte = lado * .3
    d.ellipse([lado * .5 - 150, horizonte - 170, lado * .5 + 150, horizonte + 130], fill=AMARELO + (255,))
    d.rectangle([0, horizonte, lado, lado * .78], fill=_escura(cor, .55) + (255,))
    d.polygon([(lado * .47, horizonte), (lado * .53, horizonte), (lado * 1.1, lado * .78), (-lado * .1, lado * .78)],
              fill=(60, 64, 80, 255))
    for k in range(7):
        t0, t1 = (k / 7) ** 1.8, ((k + .5) / 7) ** 1.8
        y0, y1 = horizonte + (lado * .78 - horizonte) * t0, horizonte + (lado * .78 - horizonte) * t1
        w0, w1 = 4 + 30 * t0, 4 + 30 * t1
        d.polygon([(lado / 2 - w0, y0), (lado / 2 + w0, y0), (lado / 2 + w1, y1), (lado / 2 - w1, y1)], fill=(255, 255, 255, 255))
    for lado_ in (-1, 1):
        for k in range(8):
            t = (k / 8) ** 1.6
            y = horizonte + (lado * .78 - horizonte) * t
            x = lado / 2 + lado_ * (lado * .03 + lado * .62 * t)
            h = 12 + 50 * t
            d.rectangle([x - h * .3, y - h, x + h * .3, y], fill=((255, 60, 60) if k % 2 else (255, 255, 255)) + (255,))


def _plataformas(d, lado, cor, sorte, dados):
    """Plataforma: blocos flutuando, moedas e o herói pulando."""
    for (x, y, w) in ((.08, .52, .34), (.5, .38, .3), (.3, .2, .22), (.72, .12, .22)):
        x, y, w = x * lado, y * lado, w * lado
        d.rounded_rectangle([x, y, x + w, y + 46], radius=14, fill=_clara(cor, .2) + (255,))
        d.rectangle([x, y + 30, x + w, y + 46], fill=_escura(cor, .3) + (255,))
    for k in range(5):
        x, y = lado * (.18 + k * .15), lado * (.42 - k * .06)
        d.ellipse([x - 22, y - 22, x + 22, y + 22], fill=AMARELO + (255,))
    hx, hy = lado * .62, lado * .22
    d.rounded_rectangle([hx - 45, hy - 70, hx + 45, hy + 40], radius=26, fill=(255, 255, 255, 255))
    d.ellipse([hx - 10, hy - 45, hx + 22, hy - 13], fill=(30, 30, 50, 255))


def _cartas(d, lado, cor, sorte, dados):
    """Cartas: um leque de cartas com naipes desenhados aqui."""
    from PIL import Image, ImageDraw

    centro = (lado * .58, lado * .55)
    for k, angulo in enumerate((-30, -12, 6, 24)):
        carta = Image.new("RGBA", (260, 370), (0, 0, 0, 0))
        dc = ImageDraw.Draw(carta)
        dc.rounded_rectangle([0, 0, 259, 369], radius=26, fill=(255, 255, 255, 255), outline=_escura(cor, .2) + (255,), width=6)
        vermelho = k % 2 == 0
        tinta = (220, 40, 60, 255) if vermelho else (30, 30, 46, 255)
        if vermelho:
            dc.ellipse([70, 120, 135, 185], fill=tinta)
            dc.ellipse([125, 120, 190, 185], fill=tinta)
            dc.polygon([(72, 165), (188, 165), (130, 250)], fill=tinta)
        else:
            dc.ellipse([80, 150, 140, 210], fill=tinta)
            dc.ellipse([120, 150, 180, 210], fill=tinta)
            dc.polygon([(130, 100), (78, 175), (182, 175)], fill=tinta)
            dc.polygon([(130, 180), (110, 250), (150, 250)], fill=tinta)
        girada = carta.rotate(-angulo, expand=True, resample=Image.BICUBIC)
        x = int(centro[0] + math.sin(math.radians(angulo)) * 260 - girada.width / 2)
        y = int(centro[1] - math.cos(math.radians(angulo)) * 260 - girada.height / 2)
        d.imagem.alpha_composite(girada, (max(0, x), max(0, y)))


def _tabuleiro(d, lado, cor, sorte, dados):
    """Tabuleiro: as casas em perspectiva e as peças redondas."""
    topo, fundo_ = lado * .1, lado * .72
    n = 6

    def ponto(i, j):
        t = j / n
        y = topo + (fundo_ - topo) * (t ** 1.15)
        meia = lado * (.22 + .3 * t)
        return lado * .56 - meia + 2 * meia * i / n, y

    for j in range(n):
        for i in range(n):
            a, b, c, e = ponto(i, j), ponto(i + 1, j), ponto(i + 1, j + 1), ponto(i, j + 1)
            tom = _clara(cor, .65) if (i + j) % 2 == 0 else _escura(cor, .45)
            d.polygon([a, b, c, e], fill=tom + (255,))
    for (i, j, branca) in ((1, 4, True), (3, 3, False), (4, 4, True), (2, 1, False), (4, 1, True), (0, 2, False)):
        a, c = ponto(i, j), ponto(i + 1, j + 1)
        cx, cy = (a[0] + c[0]) / 2, (a[1] + c[1]) / 2
        r = (c[0] - a[0]) * .36
        tinta = (250, 250, 250) if branca else (30, 30, 40)
        d.ellipse([cx - r, cy - r * .7 + 8, cx + r, cy + r * .7 + 8], fill=_escura(tinta, .4) + (255,))
        d.ellipse([cx - r, cy - r * .7, cx + r, cy + r * .7], fill=tinta + (255,))


def _fogueira(d, lado, cor, sorte, dados):
    cx, cy = lado * .62, lado * .42
    d.ellipse([cx - 330, cy - 330, cx + 330, cy + 300], fill=(255, 170, 60, 60))
    for (dx, h, tom) in ((-70, 230, (255, 120, 40)), (60, 260, (255, 150, 50)), (0, 330, (255, 200, 70)), (0, 180, (255, 245, 180))):
        d.polygon([(cx + dx - 70, cy + 80), (cx + dx + 70, cy + 80), (cx + dx + 10, cy + 80 - h)], fill=tom + (255,))
    d.rounded_rectangle([cx - 160, cy + 80, cx + 160, cy + 115], radius=16, fill=(110, 70, 40, 255))


def _labirinto(d, lado, cor, sorte, dados):
    passo, x0, y0, n = 70, lado * .36, lado * .04, 10
    for i in range(n + 1):
        for j in range(n + 1):
            x, y = x0 + j * passo, y0 + i * passo
            if sorte.random() < .5 and j < n:
                d.rounded_rectangle([x - 9, y - 9, x + passo + 9, y + 9], radius=9, fill=_clara(cor, .55) + (255,))
            if sorte.random() < .5 and i < n:
                d.rounded_rectangle([x - 9, y - 9, x + 9, y + passo + 9], radius=9, fill=_clara(cor, .55) + (255,))
    bx, by = x0 + passo * 4.5, y0 + passo * 4.5
    d.ellipse([bx - 30, by - 30, bx + 30, by + 30], fill=(255, 255, 255, 255))


def _torre(d, lado, cor, sorte, dados):
    base_y, x = lado * .62, lado * .6
    for k in range(6):
        w = 300 - k * 16
        dx = sorte.uniform(-30, 30)
        tom = _mistura(_clara(cor, .5), _escura(cor, .2), k / 6)
        d.rounded_rectangle([x - w / 2 + dx, base_y - (k + 1) * 84, x + w / 2 + dx, base_y - k * 84 - 8], radius=12, fill=tom + (255,))
        for janela in range(4):
            jx = x - w / 2 + dx + 36 + janela * (w - 72) / 3.4
            d.rectangle([jx, base_y - (k + 1) * 84 + 26, jx + 36, base_y - (k + 1) * 84 + 60], fill=AMARELO + (230,))
    d.line([(x + 140, 0), (x + 140, base_y - 6 * 84 - 30)], fill=(255, 255, 255, 220), width=8)


def _passaro(d, lado, cor, sorte, dados):
    """Um passarinho redondo voando entre as nuvens (desenho nosso)."""
    for (x, y, r) in ((.12, .12, 80), (.78, .08, 100), (.66, .5, 70), (.2, .48, 60)):
        x, y = x * lado, y * lado
        for dx, dy, f in ((-1, .2, .8), (0, 0, 1), (1, .25, .75)):
            d.ellipse([x + dx * r - r * f, y + dy * r - r * f, x + dx * r + r * f, y + dy * r + r * f], fill=(255, 255, 255, 230))
    cx, cy = lado * .46, lado * .3
    d.ellipse([cx - 120, cy - 100, cx + 120, cy + 100], fill=AMARELO + (255,))
    d.ellipse([cx - 110, cy - 10, cx - 10, cy + 70], fill=(255, 170, 40, 255))
    d.ellipse([cx + 25, cy - 60, cx + 95, cy + 10], fill=(255, 255, 255, 255))
    d.ellipse([cx + 55, cy - 40, cx + 83, cy - 12], fill=(20, 20, 30, 255))
    d.polygon([(cx + 105, cy + 10), (cx + 180, cy + 30), (cx + 105, cy + 55)], fill=(255, 110, 40, 255))
    for k in range(3):
        d.line([(cx - 230 - k * 40, cy - 40 + k * 40), (cx - 150 - k * 40, cy - 40 + k * 40)], fill=(255, 255, 255, 200), width=12)


def _bolhas(d, lado, cor, sorte, dados):
    cores = [(255, 90, 90), (255, 210, 63), (80, 200, 255), (120, 230, 120), (200, 120, 255)]
    for i in range(5):
        for j in range(7):
            if sorte.random() < .2:
                continue
            x = lado * .12 + j * 150 + (75 if i % 2 else 0)
            y = lado * .06 + i * 130
            tom = sorte.choice(cores)
            d.ellipse([x - 66, y - 66, x + 66, y + 66], fill=tom + (255,))
            d.ellipse([x - 40, y - 46, x - 6, y - 12], fill=(255, 255, 255, 170))


def _joias(d, lado, cor, sorte, dados):
    cores = [(255, 70, 110), (255, 210, 63), (70, 200, 255), (90, 230, 130), (190, 110, 255)]
    for i in range(4):
        for j in range(5):
            x, y = lado * .2 + j * 170, lado * .08 + i * 150
            tom = cores[(i * 2 + j * 3 + sorte.randint(0, 1)) % 5]
            d.regular_polygon((x, y, 62), 6 if (i + j) % 3 else 4, rotation=(45 if (i + j) % 3 == 0 else 0), fill=tom + (255,))
            d.regular_polygon((x - 12, y - 14, 20), 3, fill=(255, 255, 255, 150))


def _cobra(d, lado, cor, sorte, dados):
    caminho = [(2, 1), (3, 1), (4, 1), (5, 1), (5, 2), (5, 3), (4, 3), (3, 3), (2, 3), (2, 4), (2, 5), (3, 5), (4, 5)]
    passo, x0, y0 = 120, lado * .02, lado * -.08
    for k, (i, j) in enumerate(caminho):
        x, y = x0 + i * passo, y0 + j * passo
        tom = _mistura((120, 235, 120), (40, 160, 70), k / len(caminho))
        d.rounded_rectangle([x + 6, y + 6, x + passo - 6, y + passo - 6], radius=34, fill=tom + (255,))
    x, y = x0 + 4 * passo, y0 + 5 * passo
    d.ellipse([x + 70, y + 30, x + 100, y + 60], fill=(20, 20, 30, 255))
    ax, ay = x0 + 7 * passo, y0 + 3 * passo
    d.ellipse([ax + 10, ay + 10, ax + passo - 10, ay + passo - 10], fill=(240, 60, 60, 255))
    d.rectangle([ax + passo / 2 - 5, ay - 10, ax + passo / 2 + 5, ay + 20], fill=(110, 70, 40, 255))


def _minas(d, lado, cor, sorte, dados):
    passo, x0, y0 = 120, lado * .3, lado * .02
    for i in range(5):
        for j in range(6):
            x, y = x0 + j * passo, y0 + i * passo
            aberta = sorte.random() < .45
            d.rounded_rectangle([x + 6, y + 6, x + passo - 6, y + passo - 6], radius=16,
                                fill=(_clara(cor, .75) if aberta else _clara(cor, .25)) + (255,))
    for (i, j) in ((1, 2), (3, 4)):
        x, y = x0 + j * passo + passo / 2, y0 + i * passo + passo / 2
        for k in range(8):
            a = math.radians(k * 45)
            d.line([(x, y), (x + 46 * math.cos(a), y + 46 * math.sin(a))], fill=(25, 25, 35, 255), width=12)
        d.ellipse([x - 32, y - 32, x + 32, y + 32], fill=(25, 25, 35, 255))
    fx, fy = x0 + 4 * passo + 40, y0 + passo + 20
    d.rectangle([fx, fy, fx + 10, fy + 80], fill=(30, 30, 30, 255))
    d.polygon([(fx + 10, fy), (fx + 70, fy + 22), (fx + 10, fy + 44)], fill=(240, 50, 50, 255))


def _gato(d, lado, cor, sorte, dados):
    raio = 56
    for i in range(6):
        for j in range(8):
            x = lado * .14 + j * raio * 1.9 + (raio * .95 if i % 2 else 0)
            y = lado * .04 + i * raio * 1.65
            cheio = sorte.random() < .3
            d.ellipse([x - raio * .8, y - raio * .8, x + raio * .8, y + raio * .8],
                      fill=(_escura(cor, .35) if cheio else _clara(cor, .6)) + (255,))
    cx, cy = lado * .62, lado * .3
    d.ellipse([cx - 110, cy - 90, cx + 110, cy + 110], fill=(255, 255, 255, 255))
    d.polygon([(cx - 105, cy - 20), (cx - 95, cy - 150), (cx - 25, cy - 80)], fill=(255, 255, 255, 255))
    d.polygon([(cx + 105, cy - 20), (cx + 95, cy - 150), (cx + 25, cy - 80)], fill=(255, 255, 255, 255))
    for ox in (-45, 45):
        d.ellipse([cx + ox - 16, cy - 10, cx + ox + 16, cy + 28], fill=(30, 30, 40, 255))
    d.polygon([(cx - 12, cy + 45), (cx + 12, cy + 45), (cx, cy + 60)], fill=(255, 120, 150, 255))


def _memoria(d, lado, cor, sorte, dados):
    frutas = [(240, 60, 60), (255, 210, 63), (120, 220, 90), (200, 110, 255)]
    for i in range(3):
        for j in range(4):
            x, y = lado * .14 + j * 230, lado * .03 + i * 215
            virada = (i * 4 + j) % 3 == 0
            d.rounded_rectangle([x, y, x + 200, y + 190], radius=26, fill=((255, 255, 255) if virada else _clara(cor, .35)) + (255,))
            if virada:
                tom = frutas[(i + j) % 4]
                d.ellipse([x + 55, y + 50, x + 145, y + 140], fill=tom + (255,))
            else:
                d.regular_polygon((x + 100, y + 95, 40), 4, rotation=45, fill=(255, 255, 255, 140))


def _cartucho(d, lado, cor, sorte, dados):
    """Os jogos de console livres: um cartucho estilizado e pixels, sem logo de ninguém."""
    for _ in range(46):
        x, y = sorte.randrange(0, lado, 40), sorte.randrange(0, int(lado * .7), 40)
        d.rectangle([x, y, x + 30, y + 30], fill=_clara(cor, sorte.uniform(.2, .8)) + (sorte.randint(60, 160),))
    cx, cy = lado * .6, lado * .34
    d.rounded_rectangle([cx - 230, cy - 230, cx + 230, cy + 220], radius=30, fill=(70, 72, 86, 255))
    d.polygon([(cx + 150, cy - 230), (cx + 230, cy - 150), (cx + 230, cy - 230)], fill=(0, 0, 0, 0))
    d.rounded_rectangle([cx - 180, cy - 170, cx + 160, cy + 120], radius=20, fill=_clara(cor, .15) + (255,))
    for k in range(5):
        d.rectangle([cx - 150 + k * 60, cy - 130, cx - 110 + k * 60, cy - 90], fill=(255, 255, 255, 200 - k * 30))
    for k in range(6):
        d.rectangle([cx - 170 + k * 62, cy + 160, cx - 130 + k * 62, cy + 220], fill=(210, 170, 60, 255))


_MOTIVOS = {
    "blocos": _blocos, "hexagono": _hexagono, "estrelas": _estrelas, "nave": _nave, "estrada": _estrada,
    "plataformas": _plataformas, "cartas": _cartas, "tabuleiro": _tabuleiro, "fogueira": _fogueira,
    "labirinto": _labirinto, "torre": _torre, "passaro": _passaro, "bolhas": _bolhas, "joias": _joias,
    "cobra": _cobra, "minas": _minas, "gato": _gato, "memoria": _memoria, "cartucho": _cartucho,
}
