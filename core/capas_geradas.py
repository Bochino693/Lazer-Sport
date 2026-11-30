"""AS CAPAS ILUSTRADAS DOS JOGOS (LEIA-ME-V10, seção 166): arte NOSSA, desenhada por código.

O PEDIDO DO DONO: "MELHORE AS CAPAS, PONHA ARTES BOAS E ORIGINAIS". Os jogos
sem capa enviada pela equipe (as ROMs de PlayStation, N64, GBA...) e os jogos
livres ganham uma capa ilustrada, feita aqui, sem nada de ninguém: nenhuma
capa oficial, logotipo, personagem de franquia ou pessoa real -- só cenas
genéricas desenhadas com formas (a pista, as plataformas, o castelo...).

COMO A CAPA É MONTADA
  1. A CENA vem do GÊNERO do cadastro (corrida: a pista em perspectiva com um
     carrinho nosso; plataforma: ilhas flutuantes, moedas e gemas; RPG: o
     castelo distante e a fogueira; quebra-cabeça: blocos em 3D; tiro: a nave,
     a nebulosa e as explosões; luta: o ringue com os holofotes; esporte: o
     campo, a quadra; cartas: a mesa de feltro; tabuleiro: o tabuleiro de
     madeira...). Sem gênero, a paisagem da ilha flutuante.
  2. O ESTILO vem da GERAÇÃO do console, sem logotipo de fabricante: pixel-art
     de 8 bits (poucas cores, pixel grande; o portátil verdinho em 4 tons de
     verde, o de vermelho e preto em 4 vermelhos), pixel-art de 16 bits (mais
     cores, pixel menor), low-poly das gerações 32/64 bits (o fundo em
     triângulos facetados), neon de fliperama (brilho e linhas de tubo) e o
     desenho liso e luminoso dos jogos de navegador e dos portáteis novos.
  3. A MOLDURA e a TIPOGRAFIA também seguem a geração (a borda em degraus do
     8 bits, o título em degradê "cromado" do 16 bits, o chanfro do 3D, o tubo
     de neon), nas fontes da casa (Titan One e Fredoka). O nome do jogo fica
     embaixo, grande, numa faixa escura -- os cantos de cima são dos selos do
     cartão (o console, "Novo", a ficha).
  4. A VARIAÇÃO: a semente é o slug (mais o número do "Gerar outra" do painel).
     Ela escolhe a hora do dia, as cores, a curva da pista, quantas ilhas, o
     esporte, a mesa... Duas capas do mesmo gênero não saem iguais.

Desenhada em 1280 px e entregue em WebP de 640 x 640 (o cartão usa 320 e o
dobro serve à tela de alta densidade: core/arquivos_no_banco devolve a de 320
pelo endereço ".w320.webp"). Só Pillow: roda no Render, sem GPU nem navegador.
"""

from __future__ import annotations

import colorsys
import hashlib
import math
import random
from functools import lru_cache
from io import BytesIO
from pathlib import Path

#: Mudou o desenho? Suba a versão: as capas geradas são refeitas (o nome muda com a assinatura).
VERSAO = "1"
#: O lado da capa entregue (o dobro do cartão, para a tela de alta densidade).
LADO = 640
#: O lado em que a cena é desenhada (reduzida depois: bordas lisas).
_TRABALHO = 1280
_FONTES = Path(__file__).resolve().parent / "static/site/arena/jogos/strike-kids"
NOITE = (7, 14, 36)
AMARELO = (255, 210, 63)
#: A cor que o cadastro põe quando ninguém escolheu (não serve para tingir a capa).
COR_PADRAO = "#ff3df2"

GENEROS = {
    "acao": "Ação", "aventura": "Aventura", "corrida": "Corrida", "esporte": "Esporte", "luta": "Luta",
    "plataforma": "Plataforma", "puzzle": "Quebra-cabeça", "rpg": "RPG", "tiro": "Tiro", "musica": "Música",
    "infantil": "Infantil", "cartas": "Cartas", "tabuleiro": "Tabuleiro", "arcade": "Arcade",
    "estrategia": "Estratégia", "outros": "",
}

# ---------------------------------------------------------------- a geração do console

#: código do emulador -> o estilo da arte (a geração, de forma genérica)
ESTILO_DO_SISTEMA = {
    **dict.fromkeys(("nes", "segaMS", "atari2600", "atari5200", "atari7800", "coleco", "c64", "c128",
                     "vic20", "plus4", "pet", "lynx", "ngp", "ws", "segaGG", "dos"), "8bits"),
    "gb": "gb", "vb": "vb",
    **dict.fromkeys(("snes", "segaMD", "pce", "pcfx", "gba", "amiga", "segaCD", "sega32x"), "16bits"),
    **dict.fromkeys(("psx", "n64", "segaSaturn", "3do", "jaguar"), "3d"),
    **dict.fromkeys(("arcade", "mame"), "neon"),
    **dict.fromkeys(("psp", "nds"), "liso"),
}
#: o nome curto da geração, no canto da faixa do título
NOME_DO_ESTILO = {"8bits": "8 BITS", "gb": "PORTÁTIL", "vb": "8 BITS", "16bits": "16 BITS", "3d": "3D",
                  "neon": "FLIPERAMA", "liso": "", "html": ""}

#: sem gênero no cadastro: um tema pela plataforma (nunca o personagem do jogo)
TEMA_DO_ESTILO = {"8bits": "paisagem", "gb": "paisagem", "vb": "tiro", "16bits": "paisagem", "3d": "paisagem",
                  "neon": "arcade", "liso": "paisagem", "html": "paisagem"}


def estilo_de(sistema: str) -> str:
    return ESTILO_DO_SISTEMA.get(sistema or "", "html")


# ---------------------------------------------------------------- os dados e a assinatura

#: o motivo de cada jogo livre (core/jogos_livres.CATALOGO) -> a variante da cena do gênero dele
VARIANTE_DO_MOTIVO = {"blocos": "pecas", "hexagono": "hexagonos", "labirinto": "labirinto", "joias": "joias",
                      "bolhas": "bolhas", "cobra": "cobra", "gato": "pontos", "minas": "minas", "torre": "cubos",
                      "passaro": "ceu"}


def variante_do_livre(slug: str) -> str:
    from .jogos_livres import por_slug

    dados = por_slug(slug)
    return VARIANTE_DO_MOTIVO.get((dados or {}).get("motivo", ""), "")


def dados_do_jogo(jogo, semente=None) -> dict:
    """O que a capa precisa de um JogoCadastrado (ou do modelo da migração)."""
    plataforma = ""
    try:
        from .jogos_emulador import SISTEMAS

        if jogo.sistema in SISTEMAS:
            plataforma = SISTEMAS[jogo.sistema].nome
    except Exception:  # noqa: BLE001 -- o nome do console é só um enfeite
        pass
    return {
        "nome": (jogo.nome or "").strip() or jogo.slug,
        "slug": jogo.slug,
        "categoria": jogo.categoria or "",
        "sistema": "" if jogo.sistema == "auto" else (jogo.sistema or ""),
        "cor": jogo.cor or "",
        "semente": int(getattr(jogo, "capa_semente", 0) or 0) if semente is None else int(semente),
        "licenca": (getattr(jogo, "licenca", "") or "").split(" ")[0],
        "plataforma_nome": plataforma,
        # o jogo livre tem o motivo dele (as peças numeradas, o labirinto, a cobrinha...)
        "variante": variante_do_livre(jogo.slug) if getattr(jogo, "licenca", "") else "",
    }


def assinatura(dados) -> str:
    """O que muda a capa (o desenho, o nome, o gênero, o console, a cor, a semente, a licença): 8 letras."""
    partes = [VERSAO, dados["nome"], dados.get("slug", ""), dados.get("categoria", ""), dados.get("sistema", ""),
              (dados.get("cor") or "").lower(), str(dados.get("semente", 0)), dados.get("licenca", ""), dados.get("variante", "")]
    return hashlib.sha1("|".join(partes).encode()).hexdigest()[:8]


# ---------------------------------------------------------------- cores

def _rgb(cor):
    cor = (cor or "#3fd0ff").lstrip("#")
    if len(cor) == 3:
        cor = "".join(c * 2 for c in cor)
    try:
        return tuple(int(cor[i:i + 2], 16) for i in (0, 2, 4))
    except ValueError:
        return (63, 208, 255)


def hsv(h, s, v, a=None):
    r, g, b = colorsys.hsv_to_rgb(h % 1.0, max(0, min(1, s)), max(0, min(1, v)))
    cor = (int(r * 255), int(g * 255), int(b * 255))
    return cor + (a,) if a is not None else cor


def mistura(a, b, t):
    return tuple(int(a[i] * (1 - t) + b[i] * t) for i in range(3))


def clara(c, t=.45):
    return mistura(c, (255, 255, 255), t)


def escura(c, t=.5):
    return mistura(c, (0, 0, 0), t)


def com(c, a):
    return tuple(c[:3]) + (int(a),)


class Paleta:
    """As cores de uma capa: o matiz do jogo (ou da semente) e a hora do dia."""

    def __init__(self, dados, sorte: random.Random, periodo=None):
        cor = (dados.get("cor") or "").lower()
        if cor and cor != COR_PADRAO:
            h, s, _v = colorsys.rgb_to_hsv(*[c / 255 for c in _rgb(cor)])
            self.h = (h + sorte.uniform(-.04, .04)) % 1.0
            if s < .2:
                self.h = sorte.random()
        else:
            self.h = sorte.random()
        self.periodo = periodo or sorte.choice(("dia", "tarde", "noite", "aurora"))
        h = self.h
        self.acento = hsv(h, .78, 1)
        self.acento2 = hsv(h + sorte.choice((.12, -.12, .5, .38)), .7, 1)
        self.ouro = (255, 205, 60)
        if self.periodo == "dia":
            self.ceu = [hsv(.58 + (h - .58) * .08, .55, .95), hsv(.55, .28, 1), hsv(.12, .18, 1)]
            self.horizonte = hsv(.1, .25, 1)
            self.terra = hsv(.3 + sorte.uniform(-.05, .05), .55, .55)
            self.luz = (255, 248, 220)
        elif self.periodo == "tarde":
            self.ceu = [hsv(.72, .55, .45), hsv(.9, .5, .85), hsv(.07, .7, 1)]
            self.horizonte = hsv(.08, .75, 1)
            self.terra = hsv(.78, .45, .28)
            self.luz = (255, 190, 110)
        elif self.periodo == "noite":
            self.ceu = [hsv(.64, .8, .12), hsv(.68 + (h - .68) * .2, .7, .3), hsv(h, .55, .45)]
            self.horizonte = hsv(h, .5, .55)
            self.terra = hsv(.66, .5, .14)
            self.luz = (200, 220, 255)
        else:  # aurora: verde-azulado e rosa
            self.ceu = [hsv(.6, .8, .2), hsv(.48, .7, .45), hsv(.92, .35, .85)]
            self.horizonte = hsv(.92, .35, .95)
            self.terra = hsv(.55, .45, .22)
            self.luz = (220, 255, 240)

    @property
    def escuro(self):
        return self.periodo in ("noite", "aurora")


# ---------------------------------------------------------------- a tela de desenho

@lru_cache(maxsize=64)
def fonte(nome, tamanho):
    from PIL import ImageFont

    return ImageFont.truetype(str(_FONTES / nome), int(tamanho))


class Tela:
    """A cena em 1280 px, em coordenadas de 0 a 1. O fundo e a frente são camadas separadas
    (o estilo low-poly faceta só o fundo; o pixel reduz as duas juntas)."""

    def __init__(self, lado=_TRABALHO):
        from PIL import Image, ImageDraw

        self.S = lado
        self.fundo = Image.new("RGBA", (lado, lado), NOITE + (255,))
        self.alvo = self.fundo
        self.d = ImageDraw.Draw(self.fundo)
        self._frente = None

    # coordenadas
    def p(self, x, y):
        return (x * self.S, y * self.S)

    def pts(self, lista):
        return [(x * self.S, y * self.S) for x, y in lista]

    def caixa(self, x0, y0, x1, y1):
        return [x0 * self.S, y0 * self.S, x1 * self.S, y1 * self.S]

    def frente(self):
        """Daqui em diante, desenha na camada da frente (os objetos)."""
        from PIL import Image, ImageDraw

        if self._frente is None:
            self._frente = Image.new("RGBA", (self.S, self.S), (0, 0, 0, 0))
        self.alvo = self._frente
        self.d = ImageDraw.Draw(self._frente)

    @property
    def camada_da_frente(self):
        return self._frente

    # formas
    def poli(self, pontos, cor, contorno=None, largura=0):
        self.d.polygon(self.pts(pontos), fill=cor, outline=contorno, width=int(largura * self.S) if largura else 0)

    def elipse(self, cx, cy, rx, ry, cor, contorno=None, largura=0):
        self.d.ellipse(self.caixa(cx - rx, cy - ry, cx + rx, cy + ry), fill=cor, outline=contorno,
                       width=int(largura * self.S) if largura else 0)

    def circulo(self, cx, cy, r, cor, **kw):
        self.elipse(cx, cy, r, r, cor, **kw)

    def ret(self, x0, y0, x1, y1, cor, raio=0, contorno=None, largura=0):
        caixa = self.caixa(min(x0, x1), min(y0, y1), max(x0, x1), max(y0, y1))
        if raio:
            self.d.rounded_rectangle(caixa, radius=int(raio * self.S), fill=cor, outline=contorno,
                                     width=int(largura * self.S) if largura else 0)
        else:
            self.d.rectangle(caixa, fill=cor, outline=contorno, width=int(largura * self.S) if largura else 0)

    def linha(self, pontos, cor, largura=.004):
        self.d.line(self.pts(pontos), fill=cor, width=max(1, int(largura * self.S)), joint="curve")

    def texto(self, x, y, texto, tamanho, cor, nome="titan_one.ttf", ancora="mm"):
        self.d.text(self.p(x, y), texto, font=fonte(nome, tamanho * self.S), fill=cor, anchor=ancora)

    # luz
    def brilho(self, cx, cy, r, cor, forca=200, achatado=1.0):
        """Um halo de luz suave (desenhado pequeno, desfocado e ampliado: barato)."""
        from PIL import Image, ImageDraw, ImageFilter

        n = 160
        halo = Image.new("RGBA", (n, n), com(cor, 0))
        ImageDraw.Draw(halo).ellipse([n * .3, n * (.5 - .2 * achatado), n * .7, n * (.5 + .2 * achatado)],
                                     fill=com(cor, forca))
        halo = halo.filter(ImageFilter.GaussianBlur(n * .09))
        lado = int(r * 2.5 * self.S)
        if lado < 4:
            return
        halo = halo.resize((lado, lado), Image.BILINEAR)
        self.alvo.alpha_composite(halo, (int(cx * self.S - lado / 2), int(cy * self.S - lado / 2)))

    def ceu(self, cores, y0=0.0, y1=1.0):
        """O degradê vertical de várias paradas."""
        n = len(cores) - 1
        topo, base = int(y0 * self.S), int(y1 * self.S)
        for y in range(topo, base):
            t = (y - topo) / max(1, base - topo - 1) * n
            i = min(n - 1, int(t))
            self.d.line([(0, y), (self.S, y)], fill=mistura(cores[i], cores[i + 1], t - i) + (255,))

    def estrelas(self, sorte, n, y1=.6, cor=(255, 255, 255)):
        for _ in range(n):
            x, y = sorte.random(), sorte.random() * y1
            r = sorte.choice((.0015, .002, .003, .0045))
            self.circulo(x, y, r, com(cor, sorte.randint(110, 255)))
        for _ in range(max(1, n // 25)):
            x, y = sorte.random(), sorte.random() * y1 * .8
            self.cintilar(x, y, .018, cor)

    def cintilar(self, x, y, r, cor=(255, 255, 255)):
        self.poli([(x, y - r), (x + r * .18, y - r * .18), (x + r, y), (x + r * .18, y + r * .18), (x, y + r),
                   (x - r * .18, y + r * .18), (x - r, y), (x - r * .18, y - r * .18)], com(cor, 235))

    def montanhas(self, sorte, base, altura, cor, picos=6, aspereza=.5, neve=None):
        """Uma serra (deslocamento do ponto médio), da esquerda à direita, até o chão."""
        pontos = [(0.0, base - altura * sorte.uniform(.2, .6)), (1.0, base - altura * sorte.uniform(.2, .6))]
        escala = altura
        for _ in range(picos):
            novos = []
            for (x0, y0), (x1, y1) in zip(pontos, pontos[1:]):
                novos.append((x0, y0))
                ym = (y0 + y1) / 2 + sorte.uniform(-1, 1) * escala * .5
                novos.append(((x0 + x1) / 2, max(base - altura, min(base, ym))))
            novos.append(pontos[-1])
            pontos = novos
            escala *= aspereza
        self.poli(pontos + [(1.0, 1.0), (0.0, 1.0)], cor)
        if neve:
            for (x0, y0), (x1, y1), (x2, y2) in zip(pontos, pontos[1:], pontos[2:]):
                if y1 < y0 and y1 < y2 and y1 < base - altura * .62:
                    a = (base - altura * .55 - y1) * .6
                    self.poli([(x1, y1), (x1 + a * .9, y1 + a), (x1 + a * .3, y1 + a * .8), (x1, y1 + a * 1.1),
                               (x1 - a * .35, y1 + a * .8), (x1 - a * .9, y1 + a)], neve)
        return pontos

    def colinas(self, sorte, base, altura, cor, ondas=2.0):
        fase, fase2 = sorte.random() * 6.3, sorte.random() * 6.3
        pontos = [(i / 60, base - altura * (.5 + .35 * math.sin(i / 60 * ondas * 6.28 + fase)
                                           + .15 * math.sin(i / 60 * ondas * 15 + fase2))) for i in range(61)]
        self.poli(pontos + [(1, 1), (0, 1)], cor)

    def nuvem(self, cx, cy, w, cor):
        for dx, dy, r in ((-.32, .06, .22), (-.12, -.04, .3), (.12, -.06, .27), (.32, .05, .2), (0, .08, .26)):
            self.elipse(cx + dx * w, cy + dy * w, r * w, r * w * .8, cor)
        self.ret(cx - .45 * w, cy + .02 * w, cx + .45 * w, cy + .2 * w, cor, raio=.09 * w)

    def pinheiro(self, x, base, h, cor):
        for k in range(3):
            topo = base - h * (1 - k * .26)
            larg = h * (.22 + k * .08)
            self.poli([(x, topo), (x + larg, base - h * k * .22 + h * .02 - h * .25 * (2 - k) * .3),
                       (x - larg, base - h * k * .22 + h * .02 - h * .25 * (2 - k) * .3)], cor)
        self.ret(x - h * .03, base - h * .12, x + h * .03, base, cor)

    def cidade(self, sorte, base, altura, cor, janelas=None):
        x = -0.02
        while x < 1.02:
            w = sorte.uniform(.04, .09)
            h = altura * sorte.uniform(.35, 1)
            self.ret(x, base - h, x + w, base + .01, cor)
            if sorte.random() < .3:
                self.ret(x + w * .4, base - h - altura * .08, x + w * .48, base - h, cor)
            if janelas:
                for jy in range(int(h / .022)):
                    for jx in range(int(w / .018)):
                        if sorte.random() < .32:
                            self.ret(x + .006 + jx * .018, base - h + .01 + jy * .022,
                                     x + .013 + jx * .018, base - h + .02 + jy * .022, janelas)
            x += w + sorte.uniform(0, .015)

    def raios_de_luz(self, origem, alvos, cor, forca=50):
        from PIL import Image, ImageDraw, ImageFilter

        n = 256
        camada = Image.new("RGBA", (n, n), com(cor, 0))
        d = ImageDraw.Draw(camada)
        for (x0, x1, y) in alvos:
            d.polygon([(origem[0] * n, origem[1] * n), (x0 * n, y * n), (x1 * n, y * n)], fill=com(cor, forca))
        camada = camada.filter(ImageFilter.GaussianBlur(3)).resize((self.S, self.S), Image.BILINEAR)
        self.alvo.alpha_composite(camada)


# ---------------------------------------------------------------- as cenas (uma por gênero)
# Cada cena desenha a tela INTEIRA (o título vem por cima, embaixo, numa faixa escura):
# o foco fica entre 12% e 66% da altura.

def _cena_corrida(t, s, p):
    hz = .36
    t.ceu(p.ceu + [p.horizonte], 0, hz + .01)
    if p.escuro:
        t.estrelas(s, 70, hz * .9)
    sol_x = s.uniform(.25, .75)
    t.brilho(sol_x, hz - .02, .3, p.luz if p.escuro else p.ouro, 170)
    t.circulo(sol_x, hz - .04, .085, com(clara(p.horizonte, .5) if not p.escuro else (235, 240, 255), 255))
    cenario = s.choice(("serra", "cidade", "deserto"))
    if cenario == "cidade":
        t.cidade(s, hz + .005, .16, com(escura(p.terra, .2), 255), janelas=com(p.ouro, 200) if p.escuro else None)
    else:
        t.montanhas(s, hz + .01, .13, com(mistura(p.terra, p.horizonte, .45), 255), picos=6)
        t.montanhas(s, hz + .01, .07, com(mistura(p.terra, p.horizonte, .2), 255), picos=7)
    chao = hsv(.1, .45, .8) if cenario == "deserto" else p.terra
    t.ret(0, hz, 1, 1, com(chao, 255))
    curva = s.uniform(-.32, .32)
    n = 26
    for i in range(n):
        t0, t1 = (i / n) ** 1.9, ((i + 1) / n) ** 1.9
        y0, y1 = hz + (1.02 - hz) * t0, hz + (1.02 - hz) * t1
        c0, c1 = .5 + curva * (1 - t0) ** 2.2, .5 + curva * (1 - t1) ** 2.2
        w0, w1 = .012 + .62 * t0, .012 + .62 * t1
        faixa = i % 2 == 0
        t.poli([(0, y0), (1, y0), (1, y1), (0, y1)], com(clara(chao, .08) if faixa else chao, 255))
        z0, z1 = w0 * 1.16, w1 * 1.16
        t.poli([(c0 - z0, y0), (c0 + z0, y0), (c1 + z1, y1), (c1 - z1, y1)],
               com((235, 40, 50) if faixa else (245, 245, 245), 255))
        t.poli([(c0 - w0, y0), (c0 + w0, y0), (c1 + w1, y1), (c1 - w1, y1)], com((58, 62, 78), 255))
        if faixa:
            m0, m1 = w0 * .05, w1 * .05
            t.poli([(c0 - m0, y0), (c0 + m0, y0), (c1 + m1, y1), (c1 - m1, y1)], com((250, 250, 250), 255))
        if i % 4 == 1 and i > 4:
            for lado in (-1, 1):
                x, h = c0 + lado * w0 * 1.45, .05 + .25 * t0
                t.ret(x - .002 - .004 * t0, y0 - h, x + .002 + .004 * t0, y0, com((40, 44, 60), 255))
                if p.escuro:
                    t.brilho(x, y0 - h, .03 + .06 * t0, p.ouro, 200)
                t.circulo(x, y0 - h, .004 + .01 * t0, com((255, 240, 190), 255))
    t.frente()
    # as linhas de velocidade
    for _ in range(26):
        lado = s.choice((-1, 1))
        y = s.uniform(.3, .95)
        x = .5 + lado * s.uniform(.35, .7)
        comp = s.uniform(.08, .22)
        t.linha([(x, y), (x + lado * comp, y + (y - hz) * comp * 1.2)], com((255, 255, 255), s.randint(70, 150)), .003)
    # o carrinho (nosso: uma cunha esportiva vista por trás, sem marca)
    cx, cy, w = .5 + curva * .1, .47, .16
    corpo = p.acento
    t.elipse(cx, cy + w * .42, w * 1.15, w * .14, (0, 0, 0, 120))
    for lado in (-1, 1):
        t.ret(cx + lado * w * .95, cy + w * .05, cx + lado * w * .62, cy + w * .42, (22, 22, 28, 255), raio=w * .06)
    t.poli([(cx - w, cy + w * .3), (cx - w * 1.04, cy), (cx - w * .8, cy - w * .2), (cx + w * .8, cy - w * .2),
            (cx + w * 1.04, cy), (cx + w, cy + w * .3)], com(corpo, 255))
    t.poli([(cx - w * .62, cy - w * .2), (cx - w * .44, cy - w * .52), (cx + w * .44, cy - w * .52),
            (cx + w * .62, cy - w * .2)], com(escura(corpo, .25), 255))
    t.poli([(cx - w * .5, cy - w * .24), (cx - w * .38, cy - w * .46), (cx + w * .38, cy - w * .46),
            (cx + w * .5, cy - w * .24)], com(mistura((30, 40, 70), p.luz, .35), 255))
    t.poli([(cx - w * .35, cy - w * .44), (cx - w * .1, cy - w * .44), (cx - w * .25, cy - w * .26),
            (cx - w * .44, cy - w * .26)], (255, 255, 255, 70))
    t.ret(cx - w * 1.08, cy - w * .32, cx + w * 1.08, cy - w * .24, com(escura(corpo, .4), 255), raio=w * .03)
    for lado in (-1, 1):
        t.ret(cx + lado * w * .7, cy - w * .26, cx + lado * w * .64, cy - w * .18, com(escura(corpo, .4), 255))
    t.ret(cx - w * .98, cy + w * .02, cx + w * .98, cy + w * .2, com(escura(corpo, .35), 255), raio=w * .05)
    for lado in (-1, 1):
        t.brilho(cx + lado * w * .74, cy + w * .1, w * .55, (255, 40, 40), 210, achatado=.6)
        t.ret(cx + lado * w * .92, cy + w * .05, cx + lado * w * .56, cy + w * .16, (255, 70, 60, 255), raio=w * .04)
    t.ret(cx - w * .22, cy + w * .06, cx + w * .22, cy + w * .16, (30, 30, 36, 255), raio=w * .03)
    t.brilho(cx, cy + w * .45, w * .5, p.acento2, 140, achatado=.4)


def _plataforma_flutuante(t, s, x, y, w, grama, terra):
    h = w * s.uniform(.35, .55)
    t.poli([(x - w / 2, y), (x + w / 2, y), (x + w * .38, y + h * .55), (x + w * .12, y + h), (x - w * .1, y + h * .9),
            (x - w * .4, y + h * .5)], com(terra, 255))
    t.poli([(x - w * .1, y + h * .9), (x + w * .12, y + h), (x + w * .02, y + h * 1.25)], com(escura(terra, .2), 255))
    t.ret(x - w / 2 - .004, y - .018, x + w / 2 + .004, y + .022, com(grama, 255), raio=.018)
    t.ret(x - w / 2 + .01, y - .016, x + w / 2 - .02, y - .006, com(clara(grama, .35), 255), raio=.006)
    for k in range(int(w / .05)):
        bx = x - w / 2 + .03 + k * .05
        t.poli([(bx - .012, y + .02), (bx + .012, y + .02), (bx, y + .045)], com(grama, 255))


def _cena_plataforma(t, s, p):
    if s.random() < .6 and p.periodo != "dia":
        p.__init__({"cor": "#%02x%02x%02x" % hsv(p.h, .7, .9)}, s, "dia")
    t.ceu(p.ceu, 0, 1)
    if p.escuro:
        t.estrelas(s, 60, .5)
    else:
        t.brilho(s.uniform(.6, .85), .22, .22, (255, 250, 220), 160)
    for _ in range(4):
        t.nuvem(s.uniform(.05, .95), s.uniform(.12, .5), s.uniform(.12, .22), (255, 255, 255, 170 if p.escuro else 230))
    t.colinas(s, .78, .22, com(mistura(p.terra, p.ceu[1], .5), 255), 1.5)
    t.colinas(s, .86, .2, com(mistura(p.terra, p.ceu[1], .22), 255), 2.2)
    bioma = s.choice(("grama", "neve", "deserto", "doce", "grama"))
    grama, terra = {"grama": (hsv(.3, .7, .75), hsv(.07, .55, .55)), "neve": ((240, 248, 255), hsv(.6, .25, .55)),
                    "deserto": (hsv(.12, .55, .95), hsv(.06, .6, .6)), "doce": (hsv(.92, .45, 1), hsv(.08, .5, .5))}[bioma]
    t.frente()
    ilhas = [(.22, .56, .34), (.62, .44, .3), (.86, .26, .18), (.36, .27, .2)]
    s.shuffle(ilhas)
    ilhas = ilhas[:s.randint(3, 4)]
    if s.random() < .5:
        ilhas = [(1 - x, y, w) for x, y, w in ilhas]
    for x, y, w in ilhas:
        _plataforma_flutuante(t, s, x, y, w, grama, terra)
    # as moedas, num arco entre as ilhas
    (xa, ya, _), (xb, yb, _) = ilhas[0], ilhas[1]
    for k in range(5):
        u = (k + .5) / 5
        x = xa + (xb - xa) * u
        y = ya + (yb - ya) * u - math.sin(u * math.pi) * .14 - .05
        t.brilho(x, y, .05, p.ouro, 120)
        t.elipse(x, y, .03, .036, com((215, 140, 20), 255))
        t.elipse(x - .003, y - .001, .024, .031, com(p.ouro, 255))
        t.elipse(x - .011, y - .009, .006, .013, com((255, 245, 190), 255))
    # as gemas em cima das outras ilhas
    for x, y, w in ilhas[2:]:
        g = .035
        cor = p.acento2
        t.brilho(x, y - .07, .08, cor, 170)
        t.poli([(x - g, y - .07), (x - g * .5, y - .07 - g * .7), (x + g * .5, y - .07 - g * .7), (x + g, y - .07),
                (x, y - .07 + g * 1.1)], com(cor, 255))
        t.poli([(x - g * .5, y - .07 - g * .7), (x + g * .5, y - .07 - g * .7), (x, y - .07)], com(clara(cor, .5), 255))
        t.poli([(x - g, y - .07), (x, y - .07), (x, y - .07 + g * 1.1)], com(escura(cor, .25), 255))
    # a bandeira de chegada na primeira ilha
    x, y, w = ilhas[0]
    fx = x + w * .3
    t.ret(fx - .004, y - .17, fx + .004, y, (240, 240, 240, 255))
    t.poli([(fx + .004, y - .17), (fx + .09, y - .145), (fx + .004, y - .12)], com(p.acento, 255))
    t.circulo(fx, y - .175, .009, com(p.ouro, 255))
    for _ in range(6):
        t.cintilar(s.uniform(.1, .9), s.uniform(.15, .6), s.uniform(.008, .016))


def _castelo(t, x, base, h, cor, janela):
    w = h * .9
    t.ret(x - w / 2, base - h * .5, x + w / 2, base, cor)
    for k in range(5):
        if k % 2 == 0:
            t.ret(x - w / 2 + k * w / 4.5, base - h * .56, x - w / 2 + k * w / 4.5 + w / 9, base - h * .5, cor)
    for dx, th in ((-w * .55, .8), (w * .55, .8), (0, 1.0)):
        tw = h * .2
        t.ret(x + dx - tw / 2, base - h * th, x + dx + tw / 2, base, cor)
        t.poli([(x + dx - tw * .7, base - h * th), (x + dx + tw * .7, base - h * th), (x + dx, base - h * th - h * .3)], cor)
        t.ret(x + dx - tw * .15, base - h * th * .75, x + dx + tw * .15, base - h * th * .62, janela)
        t.linha([(x + dx, base - h * th - h * .3), (x + dx, base - h * th - h * .42)], cor, .003)
        t.poli([(x + dx, base - h * th - h * .42), (x + dx + h * .1, base - h * th - h * .38), (x + dx, base - h * th - h * .34)], janela)
    t.ret(x - h * .08, base - h * .22, x + h * .08, base, janela, raio=h * .06)


def _fogueira(t, s, x, y, tam, p):
    t.brilho(x, y - tam * .3, tam * 4.5, (255, 140, 40), 170)
    for k in range(3):
        a = -.5 + k * .5
        t.poli([(x - tam * 1.1 * math.cos(a), y + tam * .05 - tam * .3 * math.sin(a)),
                (x + tam * 1.1 * math.cos(a), y + tam * .05 + tam * .3 * math.sin(a)),
                (x + tam * 1.1 * math.cos(a), y + tam * .2 + tam * .3 * math.sin(a)),
                (x - tam * 1.1 * math.cos(a), y + tam * .2 - tam * .3 * math.sin(a))], (96, 58, 34, 255))
    for dx, h, cor in ((-.45, 1.5, (255, 90, 30)), (.4, 1.7, (255, 120, 30)), (0, 2.3, (255, 170, 40)), (0, 1.3, (255, 235, 150))):
        t.poli([(x + dx * tam - tam * .55, y + tam * .1), (x + dx * tam + tam * .55, y + tam * .1),
                (x + dx * tam + tam * .3, y - h * tam * .45), (x + dx * tam + tam * .05, y - h * tam),
                (x + dx * tam - tam * .3, y - h * tam * .5)], com(cor, 255))
    for _ in range(14):
        t.circulo(x + s.uniform(-1.4, 1.4) * tam, y - s.uniform(2, 6) * tam, s.uniform(.002, .005), (255, 200, 90, 230))


def _cena_rpg(t, s, p):
    p.periodo = s.choice(("tarde", "noite", "aurora", "noite"))
    p.__init__({"cor": "#%02x%02x%02x" % hsv(p.h, .7, .9)}, s, p.periodo)
    t.ceu(p.ceu + [p.horizonte], 0, .62)
    t.estrelas(s, 90, .5)
    lua_x = s.uniform(.55, .8)
    t.brilho(lua_x, .24, .2, p.luz, 120)
    t.circulo(lua_x, .24, .06, (250, 245, 225, 255))
    t.circulo(lua_x + .025, .225, .05, com(p.ceu[1], 255))
    t.montanhas(s, .58, .26, com(mistura(p.terra, p.horizonte, .4), 255), picos=7, neve=(230, 236, 255, 255))
    lado = s.choice((-1, 1))
    cx = .5 + lado * s.uniform(.12, .22)
    t.colinas(s, .6, .08, com(mistura(p.terra, p.horizonte, .2), 255), 1.2)
    _castelo(t, cx, .5, .2, com(escura(p.terra, .35), 255), com(p.ouro, 255))
    t.brilho(cx, .45, .14, p.ouro, 60)
    t.montanhas(s, .7, .1, com(escura(p.terra, .15), 255), picos=5, aspereza=.6)
    t.frente()
    for k in range(9):
        x = (k / 8) * .32 if k < 5 else 1 - ((k - 5) / 3) * .26
        t.pinheiro(x + s.uniform(-.02, .02), .8 + s.uniform(-.02, .03), s.uniform(.24, .36), com(escura(p.terra, .55), 255))
    t.ret(0, .78, 1, 1, com(escura(p.terra, .5), 255))
    fx = .5 - lado * .1
    _fogueira(t, s, fx, .6, .045, p)
    # a espada fincada (genérica)
    ex = fx + lado * .16
    t.poli([(ex - .008, .46), (ex + .008, .46), (ex + .008, .6), (ex, .62), (ex - .008, .6)], (210, 220, 235, 255))
    t.ret(ex - .035, .45, ex + .035, .465, com(p.ouro, 255), raio=.006)
    t.ret(ex - .006, .4, ex + .006, .45, (110, 70, 40, 255))
    t.circulo(ex, .395, .011, com(p.acento, 255))


def _cena_aventura(t, s, p):
    p.periodo = s.choice(("dia", "tarde"))
    p.__init__({"cor": "#%02x%02x%02x" % hsv(p.h, .7, .9)}, s, p.periodo)
    t.ceu(p.ceu, 0, .7)
    t.brilho(.2, .1, .4, p.luz, 120)
    t.raios_de_luz((.15, -.05), [(.3, .42, 1), (.52, .6, 1), (.68, .78, 1)], p.luz, 55)
    t.montanhas(s, .6, .2, com(mistura(hsv(.4, .5, .5), p.ceu[1], .5), 255), picos=6)
    # o templo em degraus
    cx, base = s.uniform(.45, .6), .6
    pedra = hsv(.1, .25, .62) if p.periodo == "dia" else hsv(.05, .35, .45)
    for k in range(5):
        w, h = .34 - k * .055, .05
        t.ret(cx - w / 2, base - (k + 1) * h, cx + w / 2, base - k * h + .002, com(mistura(pedra, (0, 0, 0), k * .04), 255))
        t.ret(cx - w / 2, base - (k + 1) * h, cx + w / 2, base - (k + 1) * h + .008, com(clara(pedra, .2), 255))
    t.ret(cx - .05, base - .32, cx + .05, base - .25, com(escura(pedra, .1), 255))
    t.ret(cx - .022, base - .3, cx + .022, base - .25, (30, 22, 18, 255), raio=.01)
    t.ret(cx - .018, base - .25, cx + .018, base + .001, com(clara(pedra, .1), 255))
    t.brilho(cx, base - .28, .06, p.acento2, 180)
    t.circulo(cx, base - .285, .01, com(clara(p.acento2, .4), 255))
    t.ret(0, .6, 1, 1, com(hsv(.32, .55, .32), 255))
    # o rio
    t.poli([(cx - .02, .6), (cx + .02, .6), (cx + .3, 1), (cx - .2, 1)], com(hsv(.53, .55, .75), 255))
    t.frente()
    verde = hsv(.33, .65, .3)
    for lado in (0, 1):
        for k in range(6):
            x = (lado - .5) * 1.1 + .5 + (-1 if lado else 1) * k * .035 * s.uniform(.6, 1.3)
            y = s.uniform(.1, .75)
            t.elipse(x, y, s.uniform(.06, .14), s.uniform(.03, .06), com(mistura(verde, (0, 0, 0), s.random() * .4), 255))
        t.ret(lado - .06, .0, lado + .06, 1, com(escura(verde, .4), 255))
    for _ in range(4):
        bx, by = s.uniform(.3, .8), s.uniform(.15, .35)
        t.linha([(bx - .02, by - .01), (bx, by), (bx + .02, by - .01)], (40, 30, 30, 220), .004)


def _cubo(t, x, y, a, cor):
    """Um cubo isométrico de aresta `a` com a quina de cima em (x, y)."""
    dx, dy = a * .866, a * .5
    topo = [(x, y), (x + dx, y + dy), (x, y + 2 * dy), (x - dx, y + dy)]
    t.poli(topo, com(clara(cor, .35), 255))
    t.poli([(x - dx, y + dy), (x, y + 2 * dy), (x, y + 2 * dy + a), (x - dx, y + dy + a)], com(cor, 255))
    t.poli([(x + dx, y + dy), (x, y + 2 * dy), (x, y + 2 * dy + a), (x + dx, y + dy + a)], com(escura(cor, .32), 255))
    t.linha([(x - dx * .7, y + dy * .9), (x - dx * .3, y + dy * .5)], (255, 255, 255, 120), .004)


def _fundo_de_jogo_de_mesa(t, s, p):
    t.ceu([hsv(p.h + .55, .6, .2), hsv(p.h + .6, .55, .35), hsv(p.h, .5, .3)])
    for _ in range(5):
        t.brilho(s.random(), s.uniform(.1, .7), s.uniform(.15, .3), hsv(p.h + s.uniform(-.2, .2), .6, 1), 90)
    for k in range(12):
        t.linha([(k / 11, 0), (k / 11 - .3, 1)], (255, 255, 255, 14), .002)


def _cores_vivas(p):
    return [p.acento, p.acento2, hsv(p.h + .25, .7, 1), hsv(p.h - .2, .65, 1), p.ouro]


def _grade_em_perspectiva(topo, base, n, meia_topo, meia_base, cx=.5):
    def ponto(i, j):
        u = j / n
        y = topo + (base - topo) * (u ** 1.15)
        meia = meia_topo + (meia_base - meia_topo) * u
        return cx - meia + 2 * meia * i / n, y
    return ponto


def _puzzle_pecas(t, s, p, minas=False):
    """As peças numeradas num tabuleiro inclinado (ou o campo com as minas e as bandeiras)."""
    n = 4 if not minas else 6
    ponto = _grade_em_perspectiva(.1, .66, n, .27, .43)
    a, b, c, d = ponto(0, 0), ponto(n, 0), ponto(n, n), ponto(0, n)
    t.poli([(a[0] - .03, a[1] - .03), (b[0] + .03, b[1] - .03), (c[0] + .04, c[1] + .04), (d[0] - .04, d[1] + .04)],
           com(escura(p.acento, .55), 255))
    t.poli([(d[0] - .04, d[1] + .04), (c[0] + .04, c[1] + .04), (c[0] + .04, c[1] + .07), (d[0] - .04, d[1] + .07)],
           com(escura(p.acento, .75), 255))
    numeros = ["2", "4", "8", "16", "32", "64", "128", "256", "512", "1024", "2048"]
    for j in range(n):
        for i in range(n):
            q = [ponto(i + .08, j + .08), ponto(i + .92, j + .08), ponto(i + .92, j + .92), ponto(i + .08, j + .92)]
            cx = sum(v[0] for v in q) / 4
            cy = sum(v[1] for v in q) / 4
            larg = q[1][0] - q[0][0]
            if minas:
                aberta = s.random() < .5
                cor = clara(p.acento, .75) if aberta else clara(p.acento, .25)
                t.poli([(x, y + larg * .12) for x, y in q], com(escura(cor, .35), 255))
                t.poli(q, com(cor, 255))
                sorteio = s.random()
                if aberta and sorteio < .45:
                    num = s.choice("1123")
                    t.texto(cx, cy, num, larg * .62, com({"1": (40, 90, 220), "2": (30, 140, 60), "3": (210, 40, 50)}[num], 255))
                elif not aberta and sorteio < .25:
                    t.ret(cx - larg * .03, cy - larg * .3, cx + larg * .03, cy + larg * .25, (40, 40, 50, 255))
                    t.poli([(cx + larg * .03, cy - larg * .3), (cx + larg * .32, cy - larg * .18), (cx + larg * .03, cy - larg * .05)], (230, 50, 50, 255))
                elif aberta and sorteio > .9:
                    for k in range(8):
                        ang = k * math.pi / 4
                        t.linha([(cx, cy), (cx + larg * .32 * math.cos(ang), cy + larg * .32 * math.sin(ang))], (30, 30, 40, 255), .006)
                    t.circulo(cx, cy, larg * .22, (30, 30, 40, 255))
                    t.circulo(cx - larg * .07, cy - larg * .07, larg * .06, (255, 255, 255, 200))
                continue
            if s.random() < .2:
                t.poli(q, com(escura(p.acento, .35), 255))
                continue
            k = min(len(numeros) - 1, int(s.random() ** 1.6 * len(numeros)))
            cor = mistura(clara(p.ouro, .5), hsv(p.h + .02 * k, .8, 1), k / len(numeros))
            t.poli([(x, y + larg * .14) for x, y in q], com(escura(cor, .35), 255))
            t.poli(q, com(cor, 255))
            t.poli([q[0], q[1], (q[1][0], q[1][1] + larg * .12), (q[0][0], q[0][1] + larg * .12)], com(clara(cor, .3), 255))
            texto = numeros[k]
            tam = larg * (.5 if len(texto) <= 2 else .38 if len(texto) == 3 else .3)
            t.texto(cx, cy + larg * .04, texto, tam, com(escura(cor, .65), 255))


def _labirinto_perfeito(s, n):
    """Um labirinto sem ciclos (busca em profundidade): as paredes que sobram."""
    visitado = {(0, 0)}
    pilha = [(0, 0)]
    abertas = set()
    while pilha:
        i, j = pilha[-1]
        vizinhos = [(i + di, j + dj) for di, dj in ((1, 0), (-1, 0), (0, 1), (0, -1))
                    if 0 <= i + di < n and 0 <= j + dj < n and (i + di, j + dj) not in visitado]
        if not vizinhos:
            pilha.pop()
            continue
        v = s.choice(vizinhos)
        abertas.add(frozenset(((i, j), v)))
        visitado.add(v)
        pilha.append(v)
    return abertas


def _puzzle_labirinto(t, s, p):
    n, x0, y0, lado = 8, .2, .08, .6
    passo = lado / n
    abertas = _labirinto_perfeito(s, n)
    t.ret(x0 - .03, y0 - .03, x0 + lado + .03, y0 + lado + .03, com(escura(p.acento, .7), 230), raio=.03)
    neon = clara(p.acento, .25)
    t.brilho(.5, y0 + lado / 2, .4, p.acento, 80)
    for i in range(n):
        for j in range(n):
            x, y = x0 + i * passo, y0 + j * passo
            if i + 1 < n and frozenset(((i, j), (i + 1, j))) not in abertas:
                t.linha([(x + passo, y), (x + passo, y + passo)], com(neon, 255), .011)
            if j + 1 < n and frozenset(((i, j), (i, j + 1))) not in abertas:
                t.linha([(x, y + passo), (x + passo, y + passo)], com(neon, 255), .011)
    t.ret(x0, y0, x0 + lado, y0 + lado, None, contorno=com(neon, 255), largura=.012)
    bx, by = x0 + passo / 2, y0 + passo / 2
    t.brilho(bx, by, .05, (255, 255, 255), 200)
    t.circulo(bx, by, passo * .3, (255, 255, 255, 255))
    gx, gy = x0 + lado - passo / 2, y0 + lado - passo / 2
    t.brilho(gx, gy, .06, p.ouro, 220)
    t.cintilar(gx, gy, passo * .42, p.ouro)


def _hexagono(t, cx, cy, r, cor, borda=None):
    pontos = [(cx + r * math.cos(math.radians(60 * k + 30)), cy + r * math.sin(math.radians(60 * k + 30))) for k in range(6)]
    t.poli(pontos, cor, contorno=borda, largura=.003 if borda else 0)


def _puzzle_hexagonos(t, s, p):
    cores = _cores_vivas(p)
    r = .062
    cx, cy = .5, .36
    t.brilho(cx, cy, .35, p.acento, 110)
    for q in range(-4, 5):
        for rr in range(-4, 5):
            if abs(q + rr) > 4:
                continue
            x = cx + r * math.sqrt(3) * (q + rr / 2)
            y = cy + r * 1.5 * rr
            anel = max(abs(q), abs(rr), abs(q + rr))
            if anel == 0:
                continue
            if s.random() < .3 + anel * .08:
                _hexagono(t, x, y, r * .9, com(escura(p.acento, .7), 160))
                continue
            cor = cores[(anel + s.randint(0, 1)) % len(cores)]
            _hexagono(t, x, y + r * .14, r * .92, com(escura(cor, .45), 255))
            _hexagono(t, x, y, r * .92, com(cor, 255))
            _hexagono(t, x - r * .12, y - r * .14, r * .35, com(clara(cor, .45), 255))
    _hexagono(t, cx, cy + r * .14, r * .95, (210, 210, 225, 255))
    _hexagono(t, cx, cy, r * .95, (255, 255, 255, 255))


def _gema(t, x, y, g, cor, forma):
    if forma == 0:
        t.poli([(x - g, y - g * .2), (x - g * .55, y - g * .8), (x + g * .55, y - g * .8), (x + g, y - g * .2), (x, y + g)], com(cor, 255))
        t.poli([(x - g * .55, y - g * .8), (x + g * .55, y - g * .8), (x + g * .3, y - g * .2), (x - g * .3, y - g * .2)], com(clara(cor, .45), 255))
        t.poli([(x - g, y - g * .2), (x - g * .3, y - g * .2), (x, y + g)], com(escura(cor, .2), 255))
    elif forma == 1:
        t.poli([(x, y - g), (x + g * .85, y), (x, y + g), (x - g * .85, y)], com(cor, 255))
        t.poli([(x, y - g), (x + g * .85, y), (x, y)], com(clara(cor, .4), 255))
        t.poli([(x - g * .85, y), (x, y + g), (x, y)], com(escura(cor, .25), 255))
    else:
        _hexagono(t, x, y, g, com(cor, 255))
        _hexagono(t, x - g * .15, y - g * .15, g * .5, com(clara(cor, .4), 255))
    t.circulo(x - g * .35, y - g * .45, g * .12, (255, 255, 255, 220))


def _puzzle_joias(t, s, p):
    cores = [(255, 70, 110), (255, 205, 60), (70, 200, 255), (90, 230, 130), (190, 110, 255)]
    n, x0, y0, passo = 6, .17, .06, .11
    t.ret(x0 - .04, y0 - .04, x0 + n * passo + .02, y0 + n * passo + .02, com(escura(p.acento, .7), 220), raio=.03)
    for i in range(n):
        for j in range(n):
            x, y = x0 + i * passo + passo / 2 - .01, y0 + j * passo + passo / 2 - .01
            if (i + j) % 2 == 0:
                t.ret(x - passo / 2, y - passo / 2, x + passo / 2, y + passo / 2, com(escura(p.acento, .6), 200))
            k = s.randrange(5)
            _gema(t, x, y, passo * .38, cores[k], k % 3)
    for _ in range(5):
        x, y = s.uniform(x0, x0 + n * passo), s.uniform(y0, y0 + n * passo)
        t.brilho(x, y, .05, (255, 255, 255), 160)
        t.cintilar(x, y, .02)


def _puzzle_pontos(t, s, p):
    """A grade de bolinhas desencontradas (as casas que se fecham uma a uma)."""
    r = .042
    for i in range(7):
        for j in range(8):
            x = .14 + j * r * 2.15 + (r * 1.07 if i % 2 else 0)
            y = .06 + i * r * 1.9
            cheio = s.random() < .32
            cor = escura(p.acento, .25) if cheio else clara(p.acento, .6)
            t.circulo(x, y + .006, r * .85, com(escura(cor, .35), 255))
            t.circulo(x, y, r * .85, com(cor, 255))
            if not cheio:
                t.circulo(x - r * .3, y - r * .3, r * .22, (255, 255, 255, 160))
    x, y = .5 + r * 1.07, .06 + 3 * r * 1.9
    t.brilho(x, y, .12, p.ouro, 220)
    t.circulo(x, y, r * .85, com(p.ouro, 255))
    t.cintilar(x, y, r * .7, (255, 255, 255))


def _puzzle_cubos(t, s, p):
    cores = _cores_vivas(p)
    a = .085
    ox, oy = .5, .2
    alturas = {}
    for i in range(3):
        for j in range(3):
            alturas[(i, j)] = s.choice((1, 1, 2, 2, 3)) if (i, j) != (0, 0) else 3
    t.elipse(.5, .66, .34, .07, (0, 0, 0, 90))
    for soma in range(5):
        for i in range(3):
            j = soma - i
            if not 0 <= j < 3:
                continue
            for k in range(alturas[(i, j)]):
                x = ox + (i - j) * a * .866
                y = oy + (i + j) * a * .5 + .2 - k * a
                _cubo(t, x, y, a, cores[(i * 2 + j + k) % len(cores)])
    for _ in range(4):
        x, y = s.choice((s.uniform(.1, .25), s.uniform(.75, .9))), s.uniform(.2, .55)
        aa = s.uniform(.035, .055)
        t.brilho(x, y + aa, aa * 1.6, (255, 255, 255), 70)
        _cubo(t, x, y, aa, s.choice(cores))
    for _ in range(5):
        x, y, r = s.uniform(.1, .9), s.uniform(.15, .6), s.uniform(.012, .025)
        c = s.choice(cores)
        t.circulo(x, y, r, com(c, 255))
        t.circulo(x - r * .3, y - r * .3, r * .35, (255, 255, 255, 170))


_PUZZLES = {"cubos": _puzzle_cubos, "pecas": _puzzle_pecas, "minas": lambda t, s, p: _puzzle_pecas(t, s, p, minas=True),
            "labirinto": _puzzle_labirinto, "hexagonos": _puzzle_hexagonos, "joias": _puzzle_joias, "pontos": _puzzle_pontos}


def _cena_puzzle(t, s, p):
    variante = p.variante if p.variante in _PUZZLES else s.choice(("cubos", "pecas", "labirinto", "hexagonos", "joias", "cubos"))
    _fundo_de_jogo_de_mesa(t, s, p)
    t.frente()
    _PUZZLES[variante](t, s, p)


def _nave(t, x, y, w, cor, cor2):
    t.brilho(x, y + w * 1.1, w * .9, (90, 220, 255), 230, achatado=1.6)
    t.poli([(x - w * .18, y + w * .55), (x + w * .18, y + w * .55), (x + w * .1, y + w * 1.05), (x - w * .1, y + w * 1.05)],
           (140, 240, 255, 255))
    t.poli([(x, y - w), (x + w * .2, y - w * .2), (x + w, y + w * .45), (x + w * .9, y + w * .62), (x + w * .2, y + w * .5),
            (x, y + w * .62), (x - w * .2, y + w * .5), (x - w * .9, y + w * .62), (x - w, y + w * .45), (x - w * .2, y - w * .2)],
           com(clara(cor, .2), 255))
    t.poli([(x, y - w), (x + w * .2, y - w * .2), (x + w, y + w * .45), (x + w * .9, y + w * .62), (x + w * .2, y + w * .5),
            (x, y + w * .62)], com(escura(cor, .25), 255))
    t.poli([(x + w * .55, y + w * .2), (x + w * .75, y - w * .1), (x + w * .72, y + w * .3)], com(cor2, 255))
    t.poli([(x - w * .55, y + w * .2), (x - w * .75, y - w * .1), (x - w * .72, y + w * .3)], com(cor2, 255))
    t.elipse(x, y - w * .25, w * .1, w * .26, (40, 60, 100, 255))
    t.elipse(x - w * .03, y - w * .32, w * .04, w * .12, (200, 240, 255, 200))


def _explosao(t, s, x, y, r, cor):
    t.brilho(x, y, r * 2.2, cor, 220)
    pontos = []
    for k in range(16):
        a = k / 16 * 6.283
        rr = r * (1 if k % 2 == 0 else s.uniform(.45, .6))
        pontos.append((x + rr * math.cos(a), y + rr * math.sin(a)))
    t.poli(pontos, com(clara(cor, .2), 255))
    t.circulo(x, y, r * .45, (255, 250, 220, 255))


def _cena_tiro(t, s, p):
    t.ceu([hsv(p.h + .6, .8, .05), hsv(p.h + .65, .7, .15), hsv(p.h, .6, .2)])
    for _ in range(6):
        t.brilho(s.random(), s.uniform(0, .8), s.uniform(.18, .35), hsv(p.h + s.uniform(-.15, .15), .7, .9), s.randint(60, 120),
                 achatado=s.uniform(.5, 1.2))
    t.estrelas(s, 150, 1)
    px, py, pr = s.choice((.18, .8)), s.uniform(.22, .4), s.uniform(.1, .15)
    t.brilho(px, py, pr * 1.5, p.acento2, 90)
    t.circulo(px, py, pr, com(escura(p.acento2, .3), 255))
    t.circulo(px - pr * .25, py - pr * .25, pr * .75, com(escura(p.acento2, .05), 255))
    t.circulo(px - pr * .1, py - pr * .1, pr * .85, com(escura(p.acento2, .2), 120))
    t.elipse(px, py, pr * 1.8, pr * .35, None, contorno=com(clara(p.acento2, .4), 220), largura=.008)
    t.frente()
    for _ in range(5):
        ax, ay, ar = s.uniform(.05, .95), s.uniform(.15, .75), s.uniform(.02, .05)
        pontos = [(ax + ar * s.uniform(.7, 1.1) * math.cos(k * .9), ay + ar * s.uniform(.7, 1.1) * math.sin(k * .9)) for k in range(7)]
        t.poli(pontos, (110, 100, 120, 255))
        t.circulo(ax - ar * .2, ay - ar * .2, ar * .25, (80, 72, 90, 255))
    nx, ny = s.uniform(.38, .62), .46
    for k in (-1, 1):
        for d in range(3):
            y = ny - .2 - d * .12
            t.brilho(nx + k * .055, y, .03, p.acento, 200, achatado=2.5)
            t.ret(nx + k * .055 - .004, y - .035, nx + k * .055 + .004, y + .035, (255, 255, 255, 255), raio=.004)
    _explosao(t, s, s.uniform(.2, .4), s.uniform(.16, .3), .045, (255, 150, 40))
    _explosao(t, s, s.uniform(.6, .8), s.uniform(.14, .26), .035, (255, 90, 140))
    _nave(t, nx, ny, .12, p.acento, p.acento2)


def _acao_ceu(t, s, p):
    """O voo: o céu aberto, as nuvens em camadas, o vento e uma pipa (nada de bicho de jogo nenhum)."""
    p.__init__({"cor": "#%02x%02x%02x" % hsv(p.h, .7, .9)}, s, s.choice(("dia", "tarde")))
    t.ceu(p.ceu + [p.horizonte])
    t.brilho(s.uniform(.6, .85), .2, .25, p.luz, 160)
    for camada in range(3):
        for _ in range(3):
            t.nuvem(s.uniform(0, 1), .3 + camada * .16 + s.uniform(-.04, .04), .14 + camada * .06,
                    com(clara(p.horizonte, .5 + camada * .15), 150 + camada * 40))
    t.frente()
    for _ in range(9):
        x, y = s.uniform(0, .8), s.uniform(.1, .6)
        t.linha([(x, y), (x + s.uniform(.1, .25), y - .01)], (255, 255, 255, 150), .004)
    kx, ky = s.uniform(.42, .62), .28
    cor, cor2 = p.acento, p.acento2
    t.brilho(kx, ky, .14, cor, 110)
    t.poli([(kx, ky - .14), (kx + .09, ky), (kx, ky + .16), (kx - .09, ky)], com(cor, 255))
    t.poli([(kx, ky - .14), (kx + .09, ky), (kx, ky)], com(clara(cor, .35), 255))
    t.poli([(kx - .09, ky), (kx, ky + .16), (kx, ky)], com(cor2, 255))
    t.linha([(kx, ky - .14), (kx, ky + .16)], (255, 255, 255, 180), .003)
    t.linha([(kx - .09, ky), (kx + .09, ky)], (255, 255, 255, 180), .003)
    rabo = [(kx, ky + .16)]
    for k in range(1, 9):
        rabo.append((kx - .02 * k + .02 * math.sin(k), ky + .16 + .035 * k))
    t.linha(rabo, (255, 255, 255, 200), .003)
    for k in range(1, 8, 2):
        x, y = rabo[k]
        t.poli([(x - .015, y - .008), (x + .015, y + .008), (x + .015, y - .008), (x - .015, y + .008)], com(s.choice((cor, cor2, p.ouro)), 255))
    t.linha([(kx, ky + .02), (kx + .3, .75)], (255, 255, 255, 120), .002)


def _acao_lagoa(t, s, p):
    """Debaixo d'água: a luz entrando, as bolhas, as plantas e os peixinhos (formas simples, nossas)."""
    t.ceu([hsv(.5 + (p.h - .5) * .1, .6, .55), hsv(.55, .75, .3), hsv(.6, .8, .12)])
    t.raios_de_luz((.4, -.1), [(.2, .35, 1), (.45, .55, 1), (.65, .8, 1)], (200, 255, 255), 45)
    for k in range(7):
        x = k / 6 + s.uniform(-.05, .05)
        h = s.uniform(.2, .45)
        t.linha([(x, 1), (x + .03, 1 - h * .5), (x - .02, 1 - h)], com(hsv(.35, .6, .45), 220), .012)
    t.frente()
    for _ in range(4):
        x, y, w = s.uniform(.15, .85), s.uniform(.18, .55), s.uniform(.05, .09)
        cor = hsv(s.random(), .7, 1)
        lado = s.choice((-1, 1))
        t.brilho(x, y, w * 1.4, cor, 100)
        t.elipse(x, y, w, w * .55, com(cor, 255))
        t.poli([(x - lado * w * .9, y), (x - lado * w * 1.5, y - w * .45), (x - lado * w * 1.5, y + w * .45)], com(escura(cor, .2), 255))
        t.circulo(x + lado * w * .5, y - w * .12, w * .12, (255, 255, 255, 255))
        t.circulo(x + lado * w * .53, y - w * .12, w * .06, (20, 20, 30, 255))
    for _ in range(22):
        x, y, r = s.uniform(.05, .95), s.uniform(.05, .7), s.uniform(.006, .024)
        t.circulo(x, y, r, None, contorno=(220, 250, 255, 200), largura=.003)
        t.circulo(x - r * .3, y - r * .3, r * .25, (255, 255, 255, 200))


def _cena_acao(t, s, p):
    if p.variante == "ceu" or (not p.variante and s.random() < .3):
        return _acao_ceu(t, s, p)
    if p.variante == "lagoa" or p.variante == "bolhas" or (not p.variante and s.random() < .3):
        return _acao_lagoa(t, s, p)
    _acao_meteoro(t, s, p)


def _acao_meteoro(t, s, p):
    t.ceu([hsv(p.h + .6, .7, .12), hsv(p.h + .7, .6, .3), hsv(p.h + .05, .7, .7)], 0, .75)
    t.estrelas(s, 40, .4)
    for _ in range(3):
        x = s.uniform(.1, .9)
        pontos = [(x, 0)]
        y = 0
        while y < .5:
            y += s.uniform(.05, .1)
            x += s.uniform(-.06, .06)
            pontos.append((x, y))
        t.brilho(pontos[-1][0], pontos[-1][1], .1, (190, 210, 255), 90)
        t.linha(pontos, (220, 230, 255, 230), .006)
    t.cidade(s, .72, .3, com(escura(p.terra, .3), 255), janelas=com(p.ouro, 190))
    t.ret(0, .72, 1, 1, com(escura(p.terra, .5), 255))
    t.frente()
    mx, my = s.uniform(.35, .65), s.uniform(.3, .4)
    ang = s.uniform(-.7, -.35) * s.choice((1, -1))
    for k in range(12):
        u = k / 12
        t.circulo(mx - math.sin(ang) * u * .55, my - math.cos(abs(ang)) * u * .5, .07 * (1 - u) + .01,
                  com(mistura((255, 240, 180), p.acento, u), int(220 * (1 - u))))
    t.brilho(mx, my, .22, p.acento, 230)
    t.circulo(mx, my, .075, com(clara(p.acento, .3), 255))
    t.circulo(mx, my, .045, (255, 255, 240, 255))
    for _ in range(18):
        a = s.uniform(0, 6.28)
        d = s.uniform(.1, .25)
        t.linha([(mx + math.cos(a) * d, my + math.sin(a) * d), (mx + math.cos(a) * (d + .05), my + math.sin(a) * (d + .05))],
                com(clara(p.acento, .5), 200), .005)


def _arcade_tijolos(t, s, p):
    t.ceu([hsv(p.h + .6, .7, .08), hsv(p.h + .65, .6, .22)])
    for k in range(17):
        t.linha([(k / 16, 0), (k / 16, 1)], com(p.acento, 22), .002)
        t.linha([(0, k / 16), (1, k / 16)], com(p.acento, 22), .002)
    t.frente()
    for fila in range(5):
        cor = hsv(p.h + fila * .09, .75, 1)
        for col in range(8):
            if s.random() < .14:
                continue
            x, y = .06 + col * .113, .1 + fila * .052
            t.brilho(x + .05, y + .02, .05, cor, 60)
            t.ret(x, y, x + .1, y + .042, com(cor, 255), raio=.008)
            t.ret(x + .006, y + .005, x + .094, y + .014, com(clara(cor, .45), 255), raio=.004)
    bx, by = s.uniform(.3, .7), .46
    for k in range(8):
        t.circulo(bx - .02 * k, by + .025 * k, .02 * (1 - k / 9), (255, 255, 255, 180 - k * 20))
    t.brilho(bx, by, .07, (255, 255, 255), 220)
    t.circulo(bx, by, .02, (255, 255, 255, 255))
    px = bx - .12
    t.brilho(px + .1, .62, .1, p.acento2, 150, achatado=.4)
    t.ret(px, .605, px + .2, .63, com(clara(p.acento2, .3), 255), raio=.012)
    for _ in range(8):
        x, y = s.uniform(.1, .9), s.uniform(.12, .38)
        t.ret(x, y, x + .012, y + .012, com(hsv(s.random(), .7, 1), 255))


def _arcade_bolhas(t, s, p):
    t.ceu([hsv(p.h + .55, .65, .18), hsv(p.h + .6, .6, .38)])
    for _ in range(4):
        t.brilho(s.random(), s.uniform(.1, .6), .25, hsv(p.h + s.uniform(-.2, .2), .6, 1), 70)
    t.frente()
    cores = [(255, 90, 90), (255, 210, 63), (80, 200, 255), (120, 230, 120), (200, 120, 255)]
    r = .052
    for i in range(6):
        for j in range(9):
            x = .07 + j * r * 2 + (r if i % 2 else 0)
            y = .05 + i * r * 1.75
            if i > 3 and s.random() < .5 or x > .97:
                continue
            cor = s.choice(cores)
            t.circulo(x, y, r * .96, com(escura(cor, .3), 255))
            t.circulo(x - r * .06, y - r * .06, r * .86, com(cor, 255))
            t.elipse(x - r * .32, y - r * .36, r * .26, r * .18, (255, 255, 255, 190))
    ax, ay = .5, .64
    ang = math.radians(s.uniform(-35, 35) - 90)
    for k in range(1, 7):
        t.circulo(ax + math.cos(ang) * k * .045, ay + math.sin(ang) * k * .045, .007, (255, 255, 255, 220 - k * 25))
    cor = s.choice(cores)
    t.brilho(ax, ay, .08, cor, 160)
    t.circulo(ax, ay, r, com(cor, 255))
    t.elipse(ax - r * .32, ay - r * .36, r * .26, r * .18, (255, 255, 255, 190))


def _arcade_cobra(t, s, p):
    t.ceu([hsv(p.h + .55, .6, .1), hsv(p.h + .5, .55, .22)])
    n, x0, y0 = 11, .07, .03
    passo = .86 / n
    for i in range(n + 1):
        t.linha([(x0 + i * passo, y0), (x0 + i * passo, y0 + n * passo)], com(p.acento, 40), .002)
        t.linha([(x0, y0 + i * passo), (x0 + n * passo, y0 + i * passo)], com(p.acento, 40), .002)
    t.frente()
    i, j, caminho = 2, 6, []
    direcao = (1, 0)
    for k in range(17):
        caminho.append((i, j))
        if s.random() < .3 or not (0 <= i + direcao[0] < n and 1 <= j + direcao[1] < 7):
            opcoes = [d for d in ((1, 0), (0, -1), (0, 1), (-1, 0)) if d != (-direcao[0], -direcao[1])
                      and 0 <= i + d[0] < n and 1 <= j + d[1] < 7 and (i + d[0], j + d[1]) not in caminho]
            if not opcoes:
                break
            direcao = s.choice(opcoes)
        if (i + direcao[0], j + direcao[1]) in caminho:
            break
        i, j = i + direcao[0], j + direcao[1]
    verde = hsv(p.h + .33, .7, .95)
    for k, (i, j) in enumerate(caminho):
        cor = mistura(escura(verde, .4), verde, k / max(1, len(caminho) - 1))
        t.ret(x0 + i * passo + .004, y0 + j * passo + .004, x0 + (i + 1) * passo - .004, y0 + (j + 1) * passo - .004, com(cor, 255), raio=.018)
    i, j = caminho[-1]
    t.brilho(x0 + (i + .5) * passo, y0 + (j + .5) * passo, .06, verde, 150)
    t.circulo(x0 + (i + .65) * passo, y0 + (j + .35) * passo, .008, (20, 20, 30, 255))
    livres = [(a, b) for a in range(1, n - 1) for b in range(1, 6) if (a, b) not in caminho]
    ai, aj = s.choice(livres)
    ax, ay = x0 + (ai + .5) * passo, y0 + (aj + .5) * passo
    t.brilho(ax, ay, .07, (255, 60, 60), 180)
    t.circulo(ax, ay, passo * .38, (235, 50, 60, 255))
    t.ret(ax - .003, ay - passo * .55, ax + .003, ay - passo * .3, (110, 70, 40, 255))
    t.elipse(ax + .015, ay - passo * .45, .014, .007, (90, 200, 90, 255))


def _cena_arcade(t, s, p):
    variante = p.variante if p.variante in ("synthwave", "tijolos", "bolhas", "cobra") else s.choice(("synthwave", "tijolos", "bolhas", "synthwave"))
    if variante != "synthwave":
        return {"tijolos": _arcade_tijolos, "bolhas": _arcade_bolhas, "cobra": _arcade_cobra}[variante](t, s, p)
    hz = .52
    t.ceu([hsv(.7, .8, .12), hsv(p.h, .7, .45), hsv(p.h + .1, .6, 1)], 0, hz)
    t.estrelas(s, 60, .4)
    sx = .5
    t.brilho(sx, hz - .12, .3, hsv(p.h + .1, .6, 1), 150)
    for k in range(20):
        y0 = hz - .27 + k * .0135
        meia = math.sqrt(max(0, .2 ** 2 - (y0 - (hz - .07)) ** 2))
        if k > 9 and k % 2:
            continue
        t.ret(sx - meia, y0, sx + meia, y0 + .0135, com(mistura(p.ouro, hsv(p.h + .9, .8, 1), k / 20), 255))
    t.montanhas(s, hz + .01, .14, com(hsv(.72, .7, .2), 255), picos=5, aspereza=.55)
    t.ret(0, hz, 1, 1, com(hsv(.72, .8, .08), 255))
    grade = hsv(p.h + .45, .8, 1)
    for k in range(-14, 15):
        t.linha([(.5 + k * .012, hz), (.5 + k * .16, 1.05)], com(grade, 200), .003)
    for k in range(14):
        y = hz + (1.05 - hz) * (k / 14) ** 2.2
        t.linha([(0, y), (1, y)], com(grade, 200), .003)
    t.frente()
    neon = [p.acento, p.acento2, hsv(p.h + .45, .8, 1), p.ouro]
    for k in range(6):
        x, y, r = s.uniform(.1, .9), s.uniform(.15, .62), s.uniform(.03, .06)
        c = neon[k % 4]
        forma = k % 3
        t.brilho(x, y, r * 1.7, c, 150)
        if forma == 0:
            t.circulo(x, y, r, None, contorno=com(clara(c, .4), 255), largura=.008)
        elif forma == 1:
            t.poli([(x, y - r), (x + r, y + r * .8), (x - r, y + r * .8)], None, contorno=com(clara(c, .4), 255), largura=.008)
        else:
            t.ret(x - r, y - r * .3, x + r, y + r * .3, com(clara(c, .4), 255), raio=r * .3)
            t.ret(x - r * .3, y - r, x + r * .3, y + r, com(clara(c, .4), 255), raio=r * .3)
    bx, by = s.uniform(.3, .7), s.uniform(.38, .5)
    t.brilho(bx, by, .06, (255, 255, 255), 200)
    t.circulo(bx, by, .022, (255, 255, 255, 255))
    t.ret(bx - .1, by + .1, bx + .1, by + .118, com(clara(p.acento, .4), 255), raio=.009)


def _luva(t, x, y, r, cor, espelho=1):
    """Uma luva de boxe de lado: o punho para o meio (espelho -1: está à esquerda), o punho de pano para fora."""
    fora = -espelho
    t.ret(x + fora * r * 1.55, y - r * .5, x + fora * r * .7, y + r * .6, com(clara(cor, .75), 255), raio=r * .14)
    t.ret(x + fora * r * 1.55, y - r * .1, x + fora * r * .7, y + r * .05, com(escura(cor, .1), 255))
    t.elipse(x, y, r * 1.05, r * .85, com(cor, 255))
    t.elipse(x - fora * r * .35, y + r * .2, r * .62, r * .55, com(escura(cor, .18), 255))
    t.elipse(x + fora * r * .1, y - r * .45, r * .55, r * .32, com(clara(cor, .12), 255))
    t.elipse(x - fora * r * .15, y - r * .45, r * .35, r * .15, (255, 255, 255, 120))


def _impacto(t, s, cx, cy, p):
    t.brilho(cx, cy, .25, p.ouro, 230)
    pontos = [(cx + (.17 if k % 2 == 0 else .07) * math.cos(k / 14 * 6.283), cy + (.17 if k % 2 == 0 else .07) * math.sin(k / 14 * 6.283))
              for k in range(14)]
    t.poli(pontos, com(p.ouro, 255))
    t.circulo(cx, cy, .05, (255, 255, 240, 255))
    cores = s.choice((((220, 40, 50), (40, 90, 235)), ((240, 150, 30), (120, 60, 220)), ((30, 170, 90), (230, 50, 120))))
    _luva(t, cx - .2, cy + .02, .07, cores[0], espelho=-1)
    _luva(t, cx + .2, cy + .02, .07, cores[1], espelho=1)


def _cena_dojo(t, s, p):
    """A outra arena da luta: o salão de madeira com a janela redonda para o pôr do sol e as lanternas."""
    parede = hsv(.07, .45, .3)
    t.ceu([escura(parede, .4), parede])
    jx, jy, r = .5 + s.uniform(-.1, .1), .32, .24
    t.circulo(jx, jy, r + .02, com(escura(parede, .5), 255))
    t.d.ellipse(t.caixa(jx - r, jy - r, jx + r, jy + r), fill=com(p.horizonte, 255))
    for k in range(int(r * 2 / .012)):
        y = jy - r + k * .012
        meia = math.sqrt(max(0, r * r - (y - jy) ** 2))
        t.ret(jx - meia, y, jx + meia, y + .013, com(mistura(p.ceu[0], p.horizonte, k / (r * 2 / .012)), 255))
    t.circulo(jx, jy + .07, .07, com(clara(p.horizonte, .55), 255))
    t.d.chord(t.caixa(jx - r, jy - r, jx + r, jy + r), 40, 140, fill=com(escura(p.terra, .2), 255))
    t.d.chord(t.caixa(jx - r, jy - r, jx + r, jy + r), 55, 100, fill=com(escura(p.terra, .45), 255))
    for k in range(-1, 2):
        t.ret(jx + k * r * .7 - .004, jy - r, jx + k * r * .7 + .004, jy + r, com(escura(parede, .5), 255))
    t.ret(jx - r, jy - .004, jx + r, jy + .004, com(escura(parede, .5), 255))
    piso = hsv(.09, .5, .62)
    t.poli([(0, .6), (1, .6), (1, 1), (0, 1)], com(piso, 255))
    for k in range(16):
        t.linha([(.5 + (k - 8) * .06, .6), (.5 + (k - 8) * .2, 1)], com(escura(piso, .2), 255), .003)
    for x in (.04, .96):
        t.ret(x - .04, 0, x + .04, .6, com(escura(parede, .55), 255))
    t.frente()
    for x in (.14, .86):
        t.linha([(x, 0), (x, .1)], (40, 30, 20, 255), .003)
        t.brilho(x, .16, .1, (255, 120, 60), 170)
        t.elipse(x, .16, .045, .06, com(hsv(.02, .8, .9), 255))
        t.ret(x - .03, .095, x + .03, .11, (40, 30, 20, 255))
        t.ret(x - .03, .21, x + .03, .225, (40, 30, 20, 255))
    _impacto(t, s, .5, .42, p)


def _cena_luta(t, s, p):
    if s.random() < .45:
        return _cena_dojo(t, s, p)
    t.ceu([(8, 8, 18), hsv(p.h, .6, .22), (10, 10, 22)])
    for _ in range(140):
        x, y = s.random(), s.uniform(.3, .58)
        t.circulo(x, y, s.uniform(.003, .009), com(hsv(s.random(), .3, 1), s.randint(60, 180)))
    t.cidade(s, .6, .1, (14, 14, 28, 255))
    cores_luz = [p.acento, p.acento2, (255, 255, 255)]
    t.raios_de_luz((.15, -.02), [(.25, .5, .75)], cores_luz[0], 70)
    t.raios_de_luz((.85, -.02), [(.5, .75, .75)], cores_luz[1], 70)
    t.raios_de_luz((.5, -.05), [(.35, .65, .8)], (255, 255, 255), 45)
    # o ringue em perspectiva
    lona = hsv(p.h + s.choice((0, .5)), .45, .55)
    t.poli([(.12, .62), (.88, .62), (1.05, .95), (-.05, .95)], com(lona, 255))
    t.poli([(-.05, .95), (1.05, .95), (1.05, 1), (-.05, 1)], com(escura(lona, .5), 255))
    t.frente()
    for x0, x1, y0, y1 in ((.12, -.05, .62, .95), (.88, 1.05, .62, .95)):
        t.ret(x0 - .01, y0 - .2, x0 + .01, y0, (200, 200, 210, 255))
        t.ret(x1 - .015, y1 - .3, x1 + .015, y1, (200, 200, 210, 255))
    for k, cor in enumerate(((235, 40, 50), (245, 245, 245), (40, 90, 235))):
        dy = k * .06
        t.linha([(.12, .44 + dy), (.88, .44 + dy)], com(cor, 255), .007)
        t.linha([(.12, .44 + dy), (-.05, .67 + dy * 1.5)], com(cor, 255), .009)
        t.linha([(.88, .44 + dy), (1.05, .67 + dy * 1.5)], com(cor, 255), .009)
    _impacto(t, s, .5, .4, p)


def _cena_esporte(t, s, p):
    esporte = s.choice(("futebol", "basquete", "tenis"))
    # o esporte que o PRÓPRIO NOME diz (uma palavra comum, nunca o conteúdo de um jogo comercial)
    import unicodedata

    nome = "".join(c for c in unicodedata.normalize("NFD", p.nome.lower()) if unicodedata.category(c) != "Mn")
    for palavras, qual in ((("futebol", "gol", "golaco", "penalti", "chute"), "futebol"),
                           (("basquete", "basket", "cesta", "enterrada"), "basquete"), (("tenis",), "tenis")):
        if any(palavra in nome.replace("-", " ").split() or nome.startswith(palavra) for palavra in palavras):
            esporte = qual
    hz = .4
    t.ceu([hsv(.64, .8, .12), hsv(p.h, .5, .3)], 0, hz)
    for k in range(3):
        x = .15 + k * .35 + s.uniform(-.05, .05)
        t.ret(x - .05, .05, x + .05, .12, (60, 60, 70, 255))
        for i in range(4):
            for j in range(2):
                t.circulo(x - .036 + i * .024, .07 + j * .028, .009, (255, 255, 235, 255))
        t.brilho(x, .085, .16, (255, 255, 230), 150)
        t.ret(x - .004, .12, x + .004, .3, (60, 60, 70, 255))
    t.ret(0, .28, 1, hz + .01, com(escura(p.terra, .3), 255))
    for _ in range(180):
        t.circulo(s.random(), s.uniform(.29, hz), .005, com(hsv(s.random(), .5, .9), s.randint(80, 200)))
    if esporte == "futebol":
        verde = hsv(.33, .65, .55)
        n = 10
        for i in range(n):
            y0, y1 = hz + (1 - hz) * (i / n) ** 1.6, hz + (1 - hz) * ((i + 1) / n) ** 1.6
            t.ret(0, y0, 1, y1 + .002, com(clara(verde, .08) if i % 2 else verde, 255))
        linha = (240, 245, 240, 230)
        t.poli([(.18, hz + .02), (.82, hz + .02), (1.1, 1.02), (-.1, 1.02)], None, contorno=linha, largura=.005)
        t.linha([(.5, hz + .02), (.5, 1.02)], linha, .005)
        t.elipse(.5, .66, .2, .07, None, contorno=linha, largura=.005)
    elif esporte == "basquete":
        madeira = hsv(.08, .55, .8)
        t.poli([(0, hz), (1, hz), (1, 1), (0, 1)], com(madeira, 255))
        for k in range(20):
            t.linha([(.5 + (k - 10) * .02, hz), (.5 + (k - 10) * .14, 1)], com(escura(madeira, .12), 255), .002)
        t.poli([(.38, hz + .02), (.62, hz + .02), (.7, .7), (.3, .7)], com(p.acento, 200))
        t.elipse(.5, .7, .2, .06, None, contorno=(250, 250, 250, 230), largura=.005)
    else:
        quadra = hsv(s.choice((.6, .06)), .55, .65)
        t.ret(0, hz, 1, 1, com(escura(quadra, .2), 255))
        t.poli([(.22, hz + .03), (.78, hz + .03), (1, .98), (0, .98)], com(quadra, 255), contorno=(250, 250, 250, 255), largura=.005)
        t.linha([(.5, hz + .03), (.5, .98)], (250, 250, 250, 255), .004)
    t.frente()
    if esporte == "tenis":
        t.ret(.08, .5, .92, .53, (250, 250, 250, 255))
        for k in range(34):
            t.linha([(.08 + k * .025, .53), (.08 + k * .025, .64)], (230, 230, 230, 160), .002)
        t.linha([(.08, .59), (.92, .59)], (230, 230, 230, 160), .002)
        bx, by = s.uniform(.35, .65), .32
        t.brilho(bx, by, .1, (230, 255, 80), 130)
        t.circulo(bx, by, .045, (215, 240, 60, 255))
        t.d.arc(t.caixa(bx - .07, by - .03, bx + .01, by + .06), 290, 70, fill=(255, 255, 255, 255), width=int(.006 * t.S))
    elif esporte == "basquete":
        t.ret(.36, .1, .64, .26, (245, 245, 250, 235), contorno=(200, 40, 40, 255), largura=.006)
        t.elipse(.5, .27, .07, .016, None, contorno=(255, 110, 30, 255), largura=.008)
        for k in range(7):
            t.linha([(.43 + k * .023, .275), (.46 + k * .013, .35)], (255, 255, 255, 200), .003)
        bx, by = s.uniform(.3, .7), .5
        t.brilho(bx, by, .12, (255, 140, 40), 120)
        t.circulo(bx, by, .07, (240, 120, 30, 255))
        t.linha([(bx - .07, by), (bx + .07, by)], (40, 20, 10, 255), .005)
        t.linha([(bx, by - .07), (bx, by + .07)], (40, 20, 10, 255), .005)
        t.d.arc(t.caixa(bx - .1, by - .07, bx - .02, by + .07), 300, 60, fill=(40, 20, 10, 255), width=int(.005 * t.S))
        t.d.arc(t.caixa(bx + .02, by - .07, bx + .1, by + .07), 120, 240, fill=(40, 20, 10, 255), width=int(.005 * t.S))
    else:
        t.ret(.3, .4, .7, .42, (250, 250, 250, 255))
        t.ret(.3, .4, .31, .5, (250, 250, 250, 255))
        t.ret(.69, .4, .7, .5, (250, 250, 250, 255))
        for k in range(12):
            t.linha([(.31 + k * .033, .42), (.31 + k * .033, .5)], (255, 255, 255, 110), .002)
        bx, by = s.uniform(.32, .68), .58
        t.elipse(bx, by + .07, .06, .015, (0, 0, 0, 110))
        t.circulo(bx, by, .065, (250, 250, 250, 255))
        cx_, cy_ = bx + .008, by - .005
        t.poli([(cx_ + .025 * math.cos(k * 1.2566 - 1.57), cy_ + .025 * math.sin(k * 1.2566 - 1.57)) for k in range(5)], (30, 30, 40, 255))
        for k in range(5):
            a = k * 1.2566 - 1.57
            t.linha([(cx_ + .025 * math.cos(a), cy_ + .025 * math.sin(a)), (cx_ + .055 * math.cos(a), cy_ + .055 * math.sin(a))], (60, 60, 70, 255), .004)
        t.circulo(bx - .02, by - .025, .012, (255, 255, 255, 200))
        for k in range(3):
            t.linha([(bx - .1 - k * .03, by - .02 + k * .025), (bx - .2 - k * .03, by - .02 + k * .025)], (255, 255, 255, 120), .005)


_NAIPES = ("copas", "espadas", "ouros", "paus")


def _naipe(d, naipe, cx, cy, r, tinta):
    if naipe == "copas":
        d.ellipse([cx - r, cy - r * .7, cx, cy + r * .2], fill=tinta)
        d.ellipse([cx, cy - r * .7, cx + r, cy + r * .2], fill=tinta)
        d.polygon([(cx - r * .97, cy - r * .1), (cx + r * .97, cy - r * .1), (cx, cy + r)], fill=tinta)
    elif naipe == "ouros":
        d.polygon([(cx, cy - r), (cx + r * .72, cy), (cx, cy + r), (cx - r * .72, cy)], fill=tinta)
    elif naipe == "espadas":
        d.ellipse([cx - r, cy - r * .2, cx, cy + r * .6], fill=tinta)
        d.ellipse([cx, cy - r * .2, cx + r, cy + r * .6], fill=tinta)
        d.polygon([(cx - r * .97, cy + r * .2), (cx + r * .97, cy + r * .2), (cx, cy - r)], fill=tinta)
        d.polygon([(cx, cy + r * .2), (cx - r * .35, cy + r), (cx + r * .35, cy + r)], fill=tinta)
    else:
        for dx, dy in ((0, -.45), (-.45, .1), (.45, .1)):
            d.ellipse([cx + (dx - .4) * r, cy + (dy - .4) * r, cx + (dx + .4) * r, cy + (dy + .4) * r], fill=tinta)
        d.polygon([(cx, cy), (cx - r * .35, cy + r), (cx + r * .35, cy + r)], fill=tinta)


def _carta(lado, valor, naipe, fundo_cor=(255, 255, 255)):
    from PIL import Image, ImageDraw

    w, h = int(lado * .7), int(lado)
    carta = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    d = ImageDraw.Draw(carta)
    d.rounded_rectangle([0, 0, w - 1, h - 1], radius=int(w * .1), fill=fundo_cor + (255,), outline=(190, 190, 200, 255), width=max(2, w // 60))
    tinta = (215, 35, 55, 255) if naipe in ("copas", "ouros") else (28, 28, 40, 255)
    f = fonte("titan_one.ttf", h * .16)
    d.text((w * .1, h * .05), valor, font=f, fill=tinta)
    _naipe(d, naipe, w * .17, h * .3, w * .09, tinta)
    _naipe(d, naipe, w * .55, h * .58, w * .26, tinta)
    return carta


def _colar_carta(t, carta, x, y, ang):
    from PIL import Image

    sombra = Image.new("RGBA", carta.size, (0, 0, 0, 0))
    sombra.putalpha(carta.getchannel("A").point(lambda v: v // 3))
    for img, desvio in ((sombra, .01), (carta, 0)):
        girada = img.rotate(-ang, expand=True, resample=Image.BICUBIC) if ang else img
        t.alvo.alpha_composite(girada, (int(x * t.S - girada.width / 2 + desvio * t.S), int(y * t.S - girada.height / 2 + desvio * t.S)))


def _verso_de_carta(lado, cor):
    from PIL import Image, ImageDraw

    w, h = int(lado * .7), int(lado)
    carta = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    d = ImageDraw.Draw(carta)
    d.rounded_rectangle([0, 0, w - 1, h - 1], radius=int(w * .1), fill=(255, 255, 255, 255))
    d.rounded_rectangle([w * .07, w * .07, w * .93, h - w * .07], radius=int(w * .07), fill=cor + (255,))
    for k in range(-6, 12):
        d.line([(k * w * .14, w * .07), (k * w * .14 + h, h)], fill=clara(cor, .25) + (255,), width=max(2, w // 40))
    d.rounded_rectangle([w * .07, w * .07, w * .93, h - w * .07], radius=int(w * .07), outline=(255, 255, 255, 255), width=max(2, w // 50))
    return carta


def _cena_cartas(t, s, p):
    if "spider" in p.nome.lower() or s.random() < .45:
        return _cartas_colunas(t, s, p)
    _cartas_leque(t, s, p)


def _cartas_colunas(t, s, p):
    """A paciência na mesa: as colunas de cartas em cascata, o monte virado e as cartas que já subiram."""
    feltro = hsv(s.choice((.36, .58, .98, .78)), .65, .5)
    t.ceu([escura(feltro, .6), escura(feltro, .15), escura(feltro, .5)])
    t.brilho(.5, .35, .55, clara(feltro, .3), 150)
    t.frente()
    verso = escura(p.acento, .1)
    lado = int(t.S * .17)
    for k in range(4):
        x = .14 + k * .145
        _colar_carta(t, _carta(lado, s.choice(["A", "K", "Q", "J"]), _NAIPES[k]), x, .14, 0)
    _colar_carta(t, _verso_de_carta(lado, verso), .87, .14, 0)
    for col in range(6):
        x = .12 + col * .152
        fechadas = col
        for k in range(fechadas):
            _colar_carta(t, _verso_de_carta(lado, verso), x, .36 + k * .035, 0)
        for k in range(s.randint(1, 3)):
            valor = s.choice(["2", "3", "5", "7", "9", "10", "J", "Q"])
            _colar_carta(t, _carta(lado, valor, s.choice(_NAIPES)), x, .36 + fechadas * .035 + k * .06, 0)


def _cartas_leque(t, s, p):
    from PIL import Image

    feltro = hsv(s.choice((.36, .58, .98, .78)), .65, .5)
    t.ceu([escura(feltro, .7), escura(feltro, .2), escura(feltro, .55)])
    t.brilho(.5, .42, .55, clara(feltro, .3), 170)
    t.elipse(.5, .45, .62, .4, None, contorno=com(escura(feltro, .4), 200), largura=.012)
    t.elipse(.5, .45, .58, .36, None, contorno=com(p.ouro, 90), largura=.004)
    t.frente()
    valores = s.sample(["A", "K", "Q", "J", "10", "7", "9", "A"], 5)
    naipes = [s.choice(_NAIPES) for _ in valores]
    centro_x, centro_y = .5 + s.uniform(-.05, .05), .7
    for k, ang in enumerate((-32, -16, 0, 16, 32)):
        carta = _carta(int(t.S * .34), valores[k], naipes[k])
        sombra = Image.new("RGBA", carta.size, (0, 0, 0, 0))
        sombra.putalpha(carta.getchannel("A").point(lambda v: v // 3))
        for img, desvio in ((sombra, .012), (carta, 0)):
            girada = img.rotate(-ang, expand=True, resample=Image.BICUBIC)
            x = centro_x + math.sin(math.radians(ang)) * .36
            y = centro_y - math.cos(math.radians(ang)) * .36
            t.alvo.alpha_composite(girada, (int(x * t.S - girada.width / 2 + desvio * t.S), int(y * t.S - girada.height / 2 + desvio * t.S)))
    for k, (x, y) in enumerate(((.14, .62), (.86, .6), (.18, .26))):
        cor = (p.acento, p.acento2, (240, 240, 240))[k]
        for n in range(s.randint(3, 6)):
            yy = y - n * .016
            t.elipse(x, yy + .008, .055, .02, com(escura(cor, .4), 255))
            t.elipse(x, yy, .055, .02, com(cor, 255))
            t.elipse(x, yy, .035, .012, None, contorno=(255, 255, 255, 200), largura=.004)


def _cena_tabuleiro(t, s, p):
    madeira = hsv(.07, .6, s.uniform(.35, .55))
    t.ceu([escura(madeira, .65), escura(madeira, .3)])
    for k in range(40):
        y = k / 40 + s.uniform(-.01, .01)
        t.linha([(0, y), (1, y + s.uniform(-.02, .02))], com(escura(madeira, .5), 40), .003)
    t.brilho(.5, .3, .6, (255, 220, 160), 120)
    # o tabuleiro em perspectiva
    topo, base, n = .2, .78, 8

    def ponto(i, j):
        u = j / n
        y = topo + (base - topo) * (u ** 1.2)
        meia = .26 + .2 * u
        return .5 - meia + 2 * meia * i / n, y

    a, b, c, d = ponto(0, 0), ponto(n, 0), ponto(n, n), ponto(0, n)
    t.poli([(a[0] - .03, a[1] - .02), (b[0] + .03, b[1] - .02), (c[0] + .045, c[1] + .035), (d[0] - .045, d[1] + .035)],
           com(escura(madeira, .45), 255))
    t.poli([(d[0] - .045, d[1] + .035), (c[0] + .045, c[1] + .035), (c[0] + .045, c[1] + .06), (d[0] - .045, d[1] + .06)],
           com(escura(madeira, .65), 255))
    clara_, escura_ = clara(hsv(p.h, .2, .9), .5), escura(hsv(p.h, .55, .6), .25)
    for j in range(n):
        for i in range(n):
            t.poli([ponto(i, j), ponto(i + 1, j), ponto(i + 1, j + 1), ponto(i, j + 1)], com(clara_ if (i + j) % 2 == 0 else escura_, 255))
    t.frente()
    casas = s.sample([(i, j) for i in range(n) for j in range(n) if (i + j) % 2], 10)
    xadrez = "xadrez" in p.nome.lower() or "chess" in p.nome.lower() or (not "dama" in p.nome.lower() and s.random() < .4)
    for k, (i, j) in enumerate(sorted(casas, key=lambda c: c[1])):
        a, c = ponto(i, j), ponto(i + 1, j + 1)
        cx, cy = (a[0] + c[0]) / 2, (a[1] + c[1]) / 2
        r = (c[0] - a[0]) * .38
        tinta = (245, 240, 230) if k % 2 else (40, 34, 40)
        if xadrez:
            # as peças genéricas do xadrez (peão, torre, bispo) em pé na casa
            h = r * 2.6
            t.elipse(cx, cy + r * .2, r * .95, r * .4, com(escura(tinta, .45), 255))
            t.elipse(cx, cy, r * .95, r * .4, com(tinta, 255))
            t.poli([(cx - r * .55, cy), (cx + r * .55, cy), (cx + r * .25, cy - h * .7), (cx - r * .25, cy - h * .7)], com(tinta, 255))
            t.poli([(cx + r * .15, cy), (cx + r * .55, cy), (cx + r * .25, cy - h * .7), (cx + r * .08, cy - h * .7)], com(escura(tinta, .2), 255))
            tipo = k % 3
            if tipo == 0:
                t.circulo(cx, cy - h * .82, r * .42, com(tinta, 255))
            elif tipo == 1:
                t.ret(cx - r * .45, cy - h * .95, cx + r * .45, cy - h * .68, com(tinta, 255))
                for m in (-1, 0, 1):
                    t.ret(cx + m * r * .32 - r * .1, cy - h * 1.05, cx + m * r * .32 + r * .1, cy - h * .95, com(tinta, 255))
            else:
                t.elipse(cx, cy - h * .88, r * .32, r * .5, com(tinta, 255))
                t.circulo(cx, cy - h * 1.12, r * .12, com(tinta, 255))
            t.elipse(cx, cy - h * .7, r * .38, r * .12, com(clara(tinta, .2) if tinta[0] < 128 else escura(tinta, .1), 255))
            continue
        if k % 2 == 0:
            tinta = escura(p.acento, .1) if s.random() < .5 else tinta
        t.elipse(cx, cy + r * .25, r, r * .55, com(escura(tinta, .45), 255))
        t.ret(cx - r, cy, cx + r, cy + r * .25, com(escura(tinta, .45), 255))
        t.elipse(cx, cy, r, r * .55, com(tinta, 255))
        t.elipse(cx, cy, r * .6, r * .32, None, contorno=com(clara(tinta, .25), 255), largura=.003)
    for k, (x, y) in enumerate(((.16, .82), (.85, .78))):
        a = .055
        t.ret(x - a, y - a, x + a, y + a, (250, 248, 240, 255), raio=.018)
        t.ret(x - a, y + a * .6, x + a, y + a * 1.15, (200, 196, 190, 255), raio=.014)
        for dx, dy in ([(0, 0)], [(-.5, -.5), (.5, .5)], [(-.5, -.5), (0, 0), (.5, .5)], [(-.5, -.5), (.5, -.5), (-.5, .5), (.5, .5)])[(k * 2 + s.randint(0, 1)) % 4]:
            t.circulo(x + dx * a, y + dy * a, .011, (30, 30, 40, 255))


def _estrategia_fortaleza(t, s, p):
    """A defesa: a fortaleza no alto do morro, a estrada que sobe sinuosa e as torres de guarda."""
    t.ceu(p.ceu + [p.horizonte], 0, .6)
    if p.escuro:
        t.estrelas(s, 70, .45)
    t.montanhas(s, .5, .16, com(mistura(p.terra, p.horizonte, .45), 255), picos=6)
    t.colinas(s, .62, .2, com(hsv(.3, .5, .5 if not p.escuro else .3), 255), 1.1)
    t.ret(0, .62, 1, 1, com(hsv(.3, .5, .45 if not p.escuro else .25), 255))
    estrada = hsv(.1, .35, .75 if not p.escuro else .45)
    pontos = [(.5 + .25 * math.sin(k * .9 + s.random() * .2), .95 - k * .055) for k in range(10)]
    t.linha(pontos, com(estrada, 255), .045)
    t.frente()
    cx, base = pontos[-1][0], pontos[-1][1] + .02
    pedra = hsv(.08, .15, .78 if not p.escuro else .55)
    t.ret(cx - .17, base - .14, cx + .17, base, com(pedra, 255))
    for m in range(8):
        t.ret(cx - .17 + m * .044, base - .165, cx - .17 + m * .044 + .025, base - .14, com(pedra, 255))
    for dx in (-.19, .19):
        t.ret(cx + dx - .045, base - .24, cx + dx + .045, base, com(escura(pedra, .1), 255))
        t.poli([(cx + dx - .06, base - .24), (cx + dx + .06, base - .24), (cx + dx, base - .33)], com(p.acento, 255))
        t.ret(cx + dx - .012, base - .18, cx + dx + .012, base - .14, com(p.ouro if p.escuro else (40, 30, 30), 255))
    t.ret(cx - .035, base - .07, cx + .035, base, (60, 40, 30, 255), raio=.03)
    t.linha([(cx, base - .165), (cx, base - .27)], (240, 240, 240, 255), .004)
    t.poli([(cx, base - .27), (cx + .07, base - .25), (cx, base - .23)], com(p.acento2, 255))
    for k in range(3, 9, 2):
        x, y = pontos[k]
        lado = .1 if k % 4 == 1 else -.1
        tx = x + lado
        t.ret(tx - .022, y - .09, tx + .022, y, com(escura(pedra, .15), 255))
        t.poli([(tx - .032, y - .09), (tx + .032, y - .09), (tx, y - .14)], com(p.acento, 255))
        if p.escuro:
            t.brilho(tx, y - .06, .04, p.ouro, 170)


def _cena_estrategia(t, s, p):
    if "torre" in p.nome.lower() or "castelo" in p.nome.lower() or s.random() < .45:
        return _estrategia_fortaleza(t, s, p)
    _estrategia_mapa(t, s, p)


def _estrategia_mapa(t, s, p):
    t.ceu(p.ceu + [p.horizonte], 0, .5)
    for _ in range(3):
        t.nuvem(s.uniform(.1, .9), s.uniform(.08, .25), s.uniform(.1, .16), (255, 255, 255, 140))
    t.montanhas(s, .4, .12, com(mistura(p.terra, p.horizonte, .45), 255), picos=6)
    t.ret(0, .4, 1, 1, com(hsv(.58, .55, .55), 255))
    t.frente()
    n = 6
    ox, oy, a = .5, .32, .085
    tipos = {}
    for i in range(n):
        for j in range(n):
            dist = abs(i - 2.5) + abs(j - 2.5)
            tipos[(i, j)] = "agua" if dist > 4.2 or s.random() < .12 else s.choice(("grama", "grama", "grama", "areia", "morro"))
    cores = {"agua": hsv(.56, .6, .75), "grama": hsv(.3, .6, .7), "areia": hsv(.12, .45, .9), "morro": hsv(.25, .35, .5)}
    for soma in range(2 * n - 1):
        for i in range(n):
            j = soma - i
            if not 0 <= j < n:
                continue
            tipo = tipos[(i, j)]
            x = ox + (i - j) * a * .866
            y = oy + (i + j) * a * .5
            h = 0 if tipo == "agua" else (.045 if tipo == "morro" else .02)
            cor = cores[tipo]
            topo = [(x, y - h), (x + a * .866, y + a * .5 - h), (x, y + a - h), (x - a * .866, y + a * .5 - h)]
            if h:
                t.poli([(x - a * .866, y + a * .5 - h), (x, y + a - h), (x, y + a), (x - a * .866, y + a * .5)], com(escura(cor, .2), 255))
                t.poli([(x + a * .866, y + a * .5 - h), (x, y + a - h), (x, y + a), (x + a * .866, y + a * .5)], com(escura(cor, .38), 255))
            t.poli(topo, com(cor, 255), contorno=com(clara(cor, .2), 255), largura=.0015)
            if tipo == "grama" and s.random() < .35:
                for k in range(2):
                    tx, ty = x + s.uniform(-.03, .03), y + a * .4 - h
                    t.poli([(tx, ty - .05), (tx + .018, ty), (tx - .018, ty)], com(hsv(.33, .7, .4), 255))
            elif tipo == "morro" and s.random() < .6:
                t.poli([(x, y - h - .045), (x + .04, y + a * .4 - h), (x - .04, y + a * .4 - h)], com(hsv(.1, .2, .55), 255))
                t.poli([(x, y - h - .045), (x + .013, y - h - .025), (x - .013, y - h - .025)], (245, 245, 250, 255))
    for k, cor in enumerate((p.acento, p.acento2)):
        i, j = (1, 3) if k == 0 else (4, 2)
        x = ox + (i - j) * a * .866
        y = oy + (i + j) * a * .5 + a * .45 - .02
        t.ret(x - .03, y - .07, x + .03, y, com(clara(cor, .5), 255))
        for m in range(3):
            t.ret(x - .03 + m * .024, y - .085, x - .018 + m * .024, y - .07, com(clara(cor, .5), 255))
        t.ret(x - .008, y - .03, x + .008, y, (50, 40, 40, 255), raio=.006)
        t.linha([(x, y - .085), (x, y - .14)], (240, 240, 240, 255), .003)
        t.poli([(x, y - .14), (x + .05, y - .125), (x, y - .11)], com(cor, 255))


def _cena_musica(t, s, p):
    t.ceu([(8, 6, 20), hsv(p.h + .7, .6, .2), (12, 8, 24)])
    t.raios_de_luz((.2, -.05), [(.05, .35, 1)], p.acento, 60)
    t.raios_de_luz((.8, -.05), [(.65, .95, 1)], p.acento2, 60)
    t.raios_de_luz((.5, -.05), [(.4, .6, 1)], (255, 255, 255), 35)
    t.ret(0, .72, 1, 1, (18, 14, 30, 255))
    t.frente()
    for k in range(13):
        x = .1 + k * .065
        h = (.08 + .3 * abs(math.sin(k * .7 + s.random() * 3))) * s.uniform(.7, 1.1)
        for m in range(int(h / .028)):
            y = .62 - m * .028
            cor = mistura(p.acento2, p.acento, m / 12)
            t.ret(x, y - .022, x + .05, y, com(cor, 255), raio=.004)
    t.brilho(.5, .45, .45, p.acento, 90)
    dx, dy = s.choice((.24, .76)), .3
    t.circulo(dx, dy, .14, (20, 20, 26, 255))
    for r in (.12, .1, .08):
        t.circulo(dx, dy, r, None, contorno=(50, 50, 60, 255), largura=.003)
    t.circulo(dx, dy, .045, com(p.acento, 255))
    t.circulo(dx, dy, .008, (20, 20, 26, 255))
    t.d.arc(t.caixa(dx - .13, dy - .13, dx + .13, dy + .13), 200, 250, fill=(255, 255, 255, 120), width=int(.01 * t.S))
    for _ in range(4):
        nx, ny = s.uniform(.15, .85), s.uniform(.14, .4)
        if abs(nx - dx) < .18 and abs(ny - dy) < .18:
            nx = 1 - nx
        cor = com(clara(s.choice((p.acento, p.acento2, p.ouro)), .3), 255)
        t.elipse(nx, ny, .026, .02, cor)
        t.ret(nx + .018, ny - .1, nx + .026, ny, cor)
        if s.random() < .5:
            t.poli([(nx + .026, ny - .1), (nx + .07, ny - .07), (nx + .07, ny - .05), (nx + .026, ny - .08)], cor)
    for x in (.06, .94):
        t.ret(x - .06, .5, x + .06, .78, (30, 28, 40, 255), raio=.01)
        t.circulo(x, .58, .035, (60, 58, 70, 255))
        t.circulo(x, .7, .05, (60, 58, 70, 255))
        t.circulo(x, .7, .02, com(p.acento, 255))


def _cena_infantil(t, s, p):
    t.ceu([hsv(.55, .35, 1), hsv(.85, .2, 1)])
    sx, sy = s.choice((.2, .8)), .24
    t.brilho(sx, sy, .2, (255, 230, 120), 170)
    for k in range(12):
        a = k / 12 * 6.283
        t.linha([(sx + .1 * math.cos(a), sy + .1 * math.sin(a)), (sx + .14 * math.cos(a), sy + .14 * math.sin(a))], (255, 200, 60, 255), .012)
    t.circulo(sx, sy, .085, (255, 214, 80, 255))
    t.circulo(sx - .028, sy - .01, .01, (90, 60, 30, 255))
    t.circulo(sx + .028, sy - .01, .01, (90, 60, 30, 255))
    t.d.arc(t.caixa(sx - .035, sy - .01, sx + .035, sy + .045), 20, 160, fill=(90, 60, 30, 255), width=int(.007 * t.S))
    arco_x = 1 - sx
    for k, cor in enumerate(((255, 90, 90), (255, 170, 60), (255, 225, 80), (110, 210, 110), (90, 170, 255), (170, 110, 240))):
        r = .42 - k * .032
        t.d.arc(t.caixa(arco_x - r, .62 - r, arco_x + r, .62 + r), 180, 360, fill=com(cor, 230), width=int(.034 * t.S))
    for k in range(3):
        t.nuvem(s.uniform(.1, .9), s.uniform(.1, .3), .1, (255, 255, 255, 240))
    t.colinas(s, .78, .16, com(hsv(.95, .35, 1), 255), 1.3)
    t.colinas(s, .86, .16, com(hsv(.35, .45, .9), 255), 1.8)
    t.frente()
    for k in range(4):
        bx, by = s.uniform(.1, .9), s.uniform(.2, .5)
        cor = hsv(s.random(), .65, 1)
        t.linha([(bx, by + .07), (bx + s.uniform(-.03, .03), by + .25)], (90, 90, 100, 200), .003)
        t.elipse(bx, by, .05, .065, com(cor, 255))
        t.poli([(bx, by + .062), (bx + .012, by + .078), (bx - .012, by + .078)], com(cor, 255))
        t.elipse(bx - .016, by - .025, .012, .018, (255, 255, 255, 170))
    for k, letra in enumerate("ABC"):
        x, y = .34 + k * .13, .66 - (k % 2) * .02
        cor = (p.acento, p.acento2, p.ouro)[k]
        _cubo(t, x, y - .09, .075, cor)
        t.texto(x - .032, y - .002, letra, .045, (255, 255, 255, 230))


def _cena_paisagem(t, s, p):
    """Sem gênero: a ilha flutuante com o cristal, sobre as nuvens (o estilo da geração faz o resto)."""
    t.ceu(p.ceu + [p.horizonte])
    if p.escuro:
        t.estrelas(s, 90, .6)
    else:
        t.brilho(s.uniform(.2, .8), .18, .25, p.luz, 150)
    for _ in range(5):
        t.nuvem(s.uniform(0, 1), s.uniform(.55, .85), s.uniform(.18, .3), com(clara(p.horizonte, .4), 200))
    t.montanhas(s, .7, .18, com(mistura(p.terra, p.horizonte, .55), 200), picos=6)
    t.frente()
    cx, cy, w = .5 + s.uniform(-.08, .08), .46, .5
    t.poli([(cx - w / 2, cy), (cx + w / 2, cy), (cx + w * .3, cy + .1), (cx + w * .1, cy + .22), (cx - w * .05, cy + .26),
            (cx - w * .25, cy + .12)], com(hsv(.07, .45, .45), 255))
    t.poli([(cx + w * .1, cy + .22), (cx - w * .05, cy + .26), (cx + w * .2, cy + .08)], com(hsv(.07, .45, .35), 255))
    t.ret(cx - w / 2 - .01, cy - .025, cx + w / 2 + .01, cy + .025, com(hsv(.3 + s.uniform(-.05, .08), .6, .7), 255), raio=.025)
    qx = cx + w * .42
    t.ret(qx - .012, cy, qx + .012, .95, com(clara(hsv(.55, .4, 1), .3), 170))
    t.brilho(qx, .9, .06, (255, 255, 255), 120)
    for k in range(3):
        px = cx - w * .35 + k * .06
        t.pinheiro(px, cy - .01, .1 + k * .02, com(hsv(.33, .6, .35), 255))
    cor = p.acento2
    t.brilho(cx + .02, cy - .16, .2, cor, 200)
    t.poli([(cx + .02, cy - .32), (cx + .07, cy - .16), (cx + .02, cy - .02), (cx - .03, cy - .16)], com(cor, 255))
    t.poli([(cx + .02, cy - .32), (cx + .07, cy - .16), (cx + .02, cy - .02)], com(escura(cor, .25), 255))
    t.poli([(cx + .02, cy - .32), (cx - .005, cy - .16), (cx - .03, cy - .16)], com(clara(cor, .5), 255))
    for _ in range(8):
        t.cintilar(cx + s.uniform(-.2, .25), cy - s.uniform(.05, .35), s.uniform(.008, .016))


CENAS = {
    "corrida": _cena_corrida, "plataforma": _cena_plataforma, "rpg": _cena_rpg, "aventura": _cena_aventura,
    "puzzle": _cena_puzzle, "tiro": _cena_tiro, "acao": _cena_acao, "arcade": _cena_arcade, "luta": _cena_luta,
    "esporte": _cena_esporte, "cartas": _cena_cartas, "tabuleiro": _cena_tabuleiro, "estrategia": _cena_estrategia,
    "musica": _cena_musica, "infantil": _cena_infantil, "paisagem": _cena_paisagem,
}


# ---------------------------------------------------------------- os estilos (a geração do console)

def _juntar(t):
    imagem = t.fundo.copy()
    if t.camada_da_frente is not None:
        imagem.alpha_composite(t.camada_da_frente)
    return imagem.convert("RGB")


#: os 4 tons dos portáteis de tela de uma cor (de forma genérica: tons nossos)
_TONS = {
    "gb": [(24, 48, 30), (62, 104, 52), (132, 168, 72), (206, 224, 140)],
    "vb": [(10, 0, 0), (90, 0, 6), (170, 10, 20), (250, 40, 50)],
}


def _pixel(t, lado_pixel, cores, tons=None):
    from PIL import Image

    imagem = _juntar(t)
    pequena = imagem.resize((lado_pixel, lado_pixel), Image.BOX)
    if tons:
        cinza = pequena.convert("L")
        paleta = Image.new("P", (1, 1))
        plano = [c for tom in tons for c in tom]
        paleta.putpalette(plano + plano[-3:] * (256 - len(tons)))
        # o contraste dos portáteis: o cinza esticado antes de cair nos 4 tons
        cinza = cinza.point(lambda v: max(0, min(255, int((v - 30) * 1.35))))
        pequena = Image.merge("RGB", (cinza, cinza, cinza)).quantize(palette=paleta, dither=Image.Dither.NONE)
    else:
        pequena = pequena.quantize(colors=cores, method=Image.Quantize.MEDIANCUT, dither=Image.Dither.FLOYDSTEINBERG)
    return pequena.convert("RGB").resize((LADO, LADO), Image.NEAREST)


def _low_poly(t, sorte):
    """O fundo em triângulos facetados (a malha com os vértices tremidos); a frente em tons chapados."""
    from PIL import Image, ImageDraw, ImageOps

    fundo = t.fundo.convert("RGB")
    n = 18
    S = t.S
    passo = S / n
    vertices = {}
    for i in range(n + 1):
        for j in range(n + 1):
            borda = i in (0, n) or j in (0, n)
            dx = 0 if borda else sorte.uniform(-.33, .33) * passo
            dy = 0 if borda else sorte.uniform(-.33, .33) * passo
            vertices[(i, j)] = (i * passo + dx, j * passo + dy)
    facetado = fundo.copy()
    d = ImageDraw.Draw(facetado)

    def ponto(v):
        return fundo.getpixel((int(min(S - 1, max(0, v[0]))), int(min(S - 1, max(0, v[1])))))
    for i in range(n):
        for j in range(n):
            a, b, c, e = vertices[(i, j)], vertices[(i + 1, j)], vertices[(i + 1, j + 1)], vertices[(i, j + 1)]
            tris = ((a, b, c), (a, c, e)) if (i + j) % 2 else ((a, b, e), (b, c, e))
            for k, tri in enumerate(tris):
                cx = min(S - 1, max(0, sum(v[0] for v in tri) / 3))
                cy = min(S - 1, max(0, sum(v[1] for v in tri) / 3))
                cor = fundo.getpixel((int(cx), int(cy)))
                amostras = [ponto(v) for v in tri] + [ponto(((tri[0][0] + tri[1][0]) / 2, (tri[0][1] + tri[1][1]) / 2)),
                                                       ponto(((tri[1][0] + tri[2][0]) / 2, (tri[1][1] + tri[2][1]) / 2))]
                if max(max(abs(a[c] - cor[c]) for c in range(3)) for a in amostras) > 70:
                    continue  # uma borda (a pista, a linha da quadra, a janela): fica como está
                luz = 1.05 if k == 0 else .95
                d.polygon(tri, fill=tuple(min(255, int(v * luz)) for v in cor))
    base = facetado.convert("RGBA")
    if t.camada_da_frente is not None:
        frente = t.camada_da_frente
        # o halo de luz vira anéis chapados (como o 3D antigo fazia a luz), não uma mancha
        alfa = frente.getchannel("A").point(lambda v: min(255, (v + 20) // 64 * 72))
        rgb = ImageOps.posterize(frente.convert("RGB"), 3)
        chapada = rgb.convert("RGBA")
        chapada.putalpha(alfa)
        base.alpha_composite(chapada)
    return base.convert("RGB").resize((LADO, LADO), Image.LANCZOS)


def _neon(t):
    from PIL import Image, ImageChops, ImageDraw, ImageFilter

    imagem = _juntar(t).resize((LADO, LADO), Image.LANCZOS)
    claro = imagem.point(lambda v: 0 if v < 150 else int((v - 150) * 2.4))
    brilho = claro.resize((LADO // 4, LADO // 4), Image.BILINEAR).filter(ImageFilter.GaussianBlur(5)).resize((LADO, LADO), Image.BILINEAR)
    imagem = ImageChops.screen(imagem, brilho)
    linhas = Image.new("RGBA", (LADO, LADO), (0, 0, 0, 0))
    d = ImageDraw.Draw(linhas)
    for y in range(0, LADO, 4):
        d.line([(0, y), (LADO, y)], fill=(0, 0, 0, 46))
    imagem = imagem.convert("RGBA")
    imagem.alpha_composite(linhas)
    return imagem.convert("RGB")


@lru_cache(maxsize=1)
def _grao():
    from PIL import Image

    sorte = random.Random(166)
    lado = LADO // 2
    return Image.frombytes("L", (lado, lado), bytes(max(0, min(255, int(sorte.gauss(128, 30)))) for _ in range(lado * lado)))


def _liso(t, sorte):
    from PIL import Image, ImageChops, ImageFilter

    imagem = _juntar(t).resize((LADO, LADO), Image.LANCZOS)
    claro = imagem.point(lambda v: 0 if v < 190 else int((v - 190) * 2.2))
    brilho = claro.resize((LADO // 4, LADO // 4), Image.BILINEAR).filter(ImageFilter.GaussianBlur(4)).resize((LADO, LADO), Image.BILINEAR)
    imagem = ImageChops.screen(imagem, brilho)
    # um grão fino (a textura de papel/impressão), igual em toda capa (a mesma capa sai sempre igual)
    grao = _grao().resize((LADO, LADO), Image.NEAREST).convert("RGB")
    return Image.blend(imagem, ImageChops.overlay(imagem, grao), .1)


# ---------------------------------------------------------------- a moldura e o título

def _vinheta(imagem, forca=150):
    from PIL import Image, ImageDraw, ImageFilter

    n = 128
    mascara = Image.new("L", (n, n), forca)
    ImageDraw.Draw(mascara).ellipse([-n * .15, -n * .2, n * 1.15, n * 1.05], fill=0)
    mascara = mascara.filter(ImageFilter.GaussianBlur(n * .12)).resize(imagem.size, Image.BILINEAR)
    escuro = Image.new("RGB", imagem.size, NOITE)
    return Image.composite(escuro, imagem, mascara)


def _pe_escuro(imagem, topo_do_titulo):
    """A faixa escura do título: começa um pouco acima do rótulo e fica quase cheia atrás das letras."""
    from PIL import Image, ImageDraw

    lado = imagem.size[0]
    inicio = max(0, topo_do_titulo - 80)
    cheio = topo_do_titulo + 70
    mascara = Image.new("L", imagem.size, 0)
    d = ImageDraw.Draw(mascara)
    for y in range(inicio, lado):
        u = min(1.0, (y - inicio) / max(1, cheio - inicio))
        d.line([(0, y), (lado, y)], fill=int(222 * (u ** 1.5)))
    return Image.composite(Image.new("RGB", imagem.size, NOITE), imagem, mascara)


def topo_do_titulo(nome, selo) -> int:
    _f, tamanho, linhas = _ajustar_titulo(nome, LADO - 88)
    return LADO - 46 - (56 if selo else 0) - len(linhas) * int(tamanho) - 44


def _quebrar(desenho, texto, f, largura):
    """As linhas do título, equilibradas: "Herói de / 8 Bits", e não "Herói de 8 / Bits"."""
    palavras = texto.split() or [texto]
    linhas, atual = [], ""
    for palavra in palavras:
        teste = (atual + " " + palavra).strip()
        if desenho.textlength(teste, font=f) > largura and atual:
            linhas.append(atual)
            atual = palavra
        else:
            atual = teste
    linhas.append(atual)
    n = len(linhas)
    if n == 1 or len(palavras) > 9:
        return linhas
    # com o mesmo número de linhas, o corte em que a linha mais comprida é a menor
    from itertools import combinations

    melhor, nota = linhas, None
    for cortes in combinations(range(1, len(palavras)), n - 1):
        partes = [" ".join(palavras[a:b]) for a, b in zip((0,) + cortes, cortes + (len(palavras),))]
        maior = max(desenho.textlength(x, font=f) for x in partes)
        if maior <= largura and (nota is None or maior < nota):
            melhor, nota = partes, maior
    return melhor


def _ajustar_titulo(nome, largura, maximo=100, minimo=44, linhas_max=3):
    from PIL import Image, ImageDraw

    rascunho = ImageDraw.Draw(Image.new("L", (8, 8)))
    tamanho = maximo
    while True:
        f = fonte("titan_one.ttf", tamanho)
        linhas = _quebrar(rascunho, nome, f, largura)
        cabe = all(rascunho.textlength(linha, font=f) <= largura for linha in linhas)
        if (len(linhas) <= 2 or (len(linhas) <= linhas_max and tamanho <= 64)) and cabe:
            return f, tamanho, linhas
        if tamanho <= minimo:
            return f, tamanho, linhas[:linhas_max]
        tamanho -= 4


def _titulo(imagem, nome, estilo, p, rotulo, selo):
    from PIL import Image, ImageDraw, ImageFilter

    L = LADO
    margem = 44
    f, tamanho, linhas = _ajustar_titulo(nome, L - 2 * margem)
    altura_linha = int(tamanho * 1.0)
    base_y = L - 46 - (56 if selo else 0)
    y0 = base_y - len(linhas) * altura_linha
    acento = p.acento

    # a camada do texto (o pixel desenha pequeno e amplia: as letras saem em pixel)
    fator = {"8bits": 3, "gb": 3, "vb": 3, "16bits": 2}.get(estilo, 1)
    W = L // fator
    texto = Image.new("RGBA", (W, W), (0, 0, 0, 0))
    d = ImageDraw.Draw(texto)
    fp = fonte("titan_one.ttf", tamanho / fator)
    contorno = max(1, round((7 if fator == 1 else 6) / fator))

    if estilo in ("gb", "vb"):
        tons = _TONS[estilo]
        cor_texto, cor_contorno, cor_sombra = tons[3], tons[0], tons[1]
    else:
        cor_texto, cor_contorno, cor_sombra = (255, 255, 255), escura(acento, .72), escura(acento, .55)

    for k, linha in enumerate(linhas):
        y = (y0 + k * altura_linha) / fator
        x = margem / fator
        desloc = max(1, round(6 / fator))
        d.text((x + desloc, y + desloc), linha, font=fp, fill=cor_sombra + (255,), stroke_width=contorno, stroke_fill=cor_sombra + (255,))
        d.text((x, y), linha, font=fp, fill=cor_texto + (255,), stroke_width=contorno, stroke_fill=cor_contorno + (255,))

    if estilo == "16bits" or estilo == "3d":
        # o degradê do título: amarelo-ouro para laranja (16 bits) ou prata para a cor do jogo (3D)
        mascara = Image.new("L", (W, W), 0)
        dm = ImageDraw.Draw(mascara)
        for k, linha in enumerate(linhas):
            dm.text((margem / fator, (y0 + k * altura_linha) / fator), linha, font=fp, fill=255)
        topo, fim = ((255, 250, 190), (255, 140, 30)) if estilo == "16bits" else ((255, 255, 255), clara(acento, .25))
        degrade = Image.new("RGBA", (W, W))
        dg = ImageDraw.Draw(degrade)
        for k in range(len(linhas)):
            a = int((y0 + k * altura_linha) / fator)
            b = int(a + tamanho / fator * 1.05)
            for y in range(a, b):
                u = (y - a) / max(1, b - a)
                cor = mistura(topo, fim, u if estilo == "16bits" else (u * 1.6 if u < .55 else .3 + (u - .55)))
                dg.line([(0, y), (W, y)], fill=cor + (255,))
        texto.paste(degrade, (0, 0), mascara)
        if estilo == "3d":
            # o chanfro: um fio claro em cima das letras
            fio = Image.new("RGBA", (W, W), (255, 255, 255, 0))
            fio.putalpha(mascara.point(lambda v: v // 3))
            texto.alpha_composite(fio, (0, -2))
    if fator > 1:
        texto = texto.resize((L, L), Image.NEAREST)
        texto.putalpha(texto.getchannel("A").point(lambda v: 255 if v > 110 else 0))
    if estilo == "neon":
        halo = Image.new("RGBA", (L, L), com(acento, 0))
        halo.putalpha(texto.getchannel("A").filter(ImageFilter.GaussianBlur(10)).point(lambda v: min(255, v * 2)))
        tinta = Image.new("RGBA", (L, L), com(acento, 255))
        tinta.putalpha(halo.getchannel("A"))
        imagem = imagem.convert("RGBA")
        imagem.alpha_composite(tinta)
    else:
        imagem = imagem.convert("RGBA")
        sombra = Image.new("RGBA", (L, L), (0, 0, 0, 0))
        sombra.putalpha(texto.getchannel("A").filter(ImageFilter.GaussianBlur(8)).point(lambda v: v * 2 // 3))
        imagem.alpha_composite(sombra, (0, 6))
    imagem.alpha_composite(texto)

    d = ImageDraw.Draw(imagem)
    pequena = fonte("fredoka_700.ttf", 25)
    # o rótulo do gênero (e da geração) em cima do título
    if rotulo:
        larg = d.textlength(rotulo, font=pequena)
        y = y0 - 44
        fundo_rotulo = acento if estilo not in ("gb", "vb") else _TONS[estilo][2]
        tinta_rotulo = (18, 14, 30) if sum(fundo_rotulo) > 330 else (255, 255, 255)
        if estilo in ("8bits", "gb", "vb", "16bits"):
            d.rectangle([margem, y, margem + larg + 28, y + 36], fill=fundo_rotulo + (255,))
        else:
            d.rounded_rectangle([margem, y, margem + larg + 28, y + 36], radius=18, fill=fundo_rotulo + (255,))
        d.text((margem + 14, y + 18), rotulo, font=pequena, fill=tinta_rotulo + (255,), anchor="lm")
    if selo:
        f_selo = fonte("fredoka_700.ttf", 27)
        larg = d.textlength(selo, font=f_selo)
        y = L - 84
        d.rounded_rectangle([margem, y, margem + larg + 34, y + 44], radius=22, fill=AMARELO + (255,))
        d.text((margem + 17, y + 22), selo, font=f_selo, fill=(36, 22, 0, 255), anchor="lm")
    return imagem.convert("RGB")


def _moldura(imagem, estilo, p):
    from PIL import ImageDraw

    L = LADO
    d = ImageDraw.Draw(imagem)
    if estilo in ("8bits", "gb", "vb"):
        cor = _TONS[estilo][1] if estilo in _TONS else escura(p.acento, .3)
        clara_ = _TONS[estilo][3] if estilo in _TONS else clara(p.acento, .3)
        q = 15  # um "pixel" da moldura (a borda em degraus)
        for k in range(2):
            d.rectangle([k * q, k * q, L - 1 - k * q, L - 1 - k * q], outline=(cor if k == 0 else clara_), width=q)
        for cx, cy in ((0, 0), (L - q * 3, 0), (0, L - q * 3), (L - q * 3, L - q * 3)):
            d.rectangle([cx, cy, cx + q * 3, cy + q * 3], fill=NOITE)
            d.rectangle([cx + q, cy + q, cx + q * 2, cy + q * 2], fill=cor)
    elif estilo == "16bits":
        d.rectangle([0, 0, L - 1, L - 1], outline=escura(p.acento, .55), width=10)
        d.rectangle([10, 10, L - 11, L - 11], outline=clara(p.acento, .35), width=4)
        d.rectangle([14, 14, L - 15, L - 15], outline=escura(p.acento, .4), width=2)
    elif estilo == "3d":
        for k in range(12):
            u = k / 11
            d.rectangle([k, k, L - 1 - k, L - 1 - k], outline=mistura((205, 210, 225), escura(p.acento, .55), u))
        d.line([(12, L * .62), (12, L - 13)], fill=p.acento, width=4)
    elif estilo == "neon":
        for k, a in ((14, 60), (10, 120), (6, 255)):
            d.rounded_rectangle([12 - k / 2, 12 - k / 2, L - 13 + k / 2, L - 13 + k / 2], radius=34, outline=clara(p.acento, .2 if a == 255 else 0) if a == 255 else escura(p.acento, .3), width=3)
        d.rounded_rectangle([12, 12, L - 13, L - 13], radius=34, outline=clara(p.acento, .55), width=4)
    else:
        d.rectangle([0, 0, L - 1, L - 1], outline=escura(p.acento, .5), width=4)
    return imagem


# ---------------------------------------------------------------- a capa

def tema_da_cena(dados) -> str:
    categoria = dados.get("categoria") or ""
    if categoria in CENAS:
        return categoria
    return TEMA_DO_ESTILO[estilo_de(dados.get("sistema", ""))]


def desenhar(dados):
    """A capa ilustrada (uma imagem PIL RGB de LADO x LADO)."""
    sorte = random.Random(f"{dados.get('slug', '')}:{dados.get('semente', 0)}:{dados['nome']}")
    estilo = estilo_de(dados.get("sistema", ""))
    cena = tema_da_cena(dados)
    p = Paleta(dados, sorte)
    p.nome = dados["nome"]
    p.variante = dados.get("variante", "")
    t = Tela()
    CENAS[cena](t, sorte, p)

    if estilo == "8bits":
        imagem = _pixel(t, 128, 16)
    elif estilo in ("gb", "vb"):
        imagem = _pixel(t, 128, 4, tons=_TONS[estilo])
    elif estilo == "16bits":
        imagem = _pixel(t, 214, 40)
    elif estilo == "3d":
        imagem = _low_poly(t, sorte)
    elif estilo == "neon":
        imagem = _neon(t)
    else:
        imagem = _liso(t, sorte)

    imagem = _vinheta(imagem, 120 if estilo not in ("gb", "vb") else 60)
    genero = GENEROS.get(dados.get("categoria", ""), "")
    geracao = NOME_DO_ESTILO.get(estilo, "")
    rotulo = " · ".join(x for x in (genero.upper(), geracao) if x)
    selo = f"JOGO LIVRE · {dados['licenca']}" if dados.get("licenca") else ""
    imagem = _pe_escuro(imagem, topo_do_titulo(dados["nome"], selo))
    imagem = _titulo(imagem, dados["nome"], estilo, p, rotulo, selo)
    return _moldura(imagem, estilo, p)


def capa(dados, qualidade=80) -> bytes:
    """A capa em WebP (640 x 640)."""
    saida = BytesIO()
    desenhar(dados).save(saida, format="WEBP", quality=qualidade, method=6)
    return saida.getvalue()


# ---------------------------------------------------------------- guardar e entregar (o Render)
# A capa é desenhada UMA vez e guardada no armazenamento da casa (o banco, seção 130 -- nada de
# Cloudinary): `JogoCadastrado.capa_gerada`, com a assinatura no nome. O cartão aponta para ela;
# enquanto ela não existe (jogo novo, desenho novo), aponta para /midia/capa-gerada/<slug>/<assinatura>.webp,
# que desenha na hora, guarda e redireciona para a guardada. O painel desenha ao salvar, e o servidor,
# logo depois de subir, desenha as que faltam (gunicorn.conf.py), uma de cada vez.

import posixpath  # noqa: E402
import re  # noqa: E402
import threading  # noqa: E402

#: Quantas capas se desenham ao mesmo tempo (o resto espera a vez: o Render tem meia CPU).
DESENHOS_JUNTOS = 2
ESPERA_DA_VEZ = 25
_vez = threading.BoundedSemaphore(DESENHOS_JUNTOS)
_travas: dict[str, threading.Lock] = {}
_trava_das_travas = threading.Lock()
#: O endereço da capa que ainda vai ser desenhada (lazer/urls.py).
ROTA = "/midia/capa-gerada/"


class SemVez(Exception):
    """A fila de desenho não andou a tempo (o navegador tenta de novo)."""


def capa_e_nossa(nome: str, slug: str, livre: bool = False) -> bool:
    """A capa no campo `capa` foi feita por código (e não enviada pela equipe)? Então a ilustrada a substitui.

    São nossas: a dos jogos livres (livre-<slug>-..., seção 163; e a da importação antiga, <slug>.webp)
    e a do antigo "Criar capa" do painel (capa-gerada.png, desenhada no navegador: o tema do console e o nome).
    """
    base = posixpath.basename(nome or "")
    if not base:
        return False
    if base.startswith(f"livre-{slug}-") or base.startswith("capa-gerada"):
        return True
    return livre and (base.startswith(f"{slug}.") or base.startswith(f"{slug}_"))


def nome_do_arquivo(dados) -> str:
    return f"{dados['slug']}-{assinatura(dados)}.webp"


def _esta_em_dia(jogo, dados) -> bool:
    nome = posixpath.basename(getattr(jogo.capa_gerada, "name", "") or "")
    return bool(nome) and nome.startswith(nome_do_arquivo(dados)[:-5])


def endereco(jogo, largura=None) -> str:
    """O endereço da capa ilustrada do jogo. Conta de texto: nada de banco nem de desenho."""
    if not getattr(jogo, "slug", ""):
        return ""
    dados = dados_do_jogo(jogo)
    if _esta_em_dia(jogo, dados):
        try:
            url = jogo.capa_gerada.url
        except Exception:  # noqa: BLE001 -- sem endereço, a rota que desenha
            url = ""
        if url:
            if largura:
                from .arquivos_no_banco import endereco_com_largura, e_endereco_do_banco

                return endereco_com_largura(url, largura) if e_endereco_do_banco(url) else url
            return url
    fim = f".w{int(largura)}.webp" if largura else ".webp"
    return f"{ROTA}{jogo.slug}/{assinatura(dados)}{fim}"


def pequena(url: str, largura: int = 320) -> str:
    """A mesma capa na largura do cartão (a foto do banco e a ilustrada que ainda vai ser desenhada)."""
    if not url:
        return ""
    if url.startswith(ROTA) and url.endswith(".webp") and not re.search(r"\.w\d+\.webp$", url):
        return url[:-5] + f".w{int(largura)}.webp"
    from .arquivos_no_banco import e_endereco_do_banco, endereco_com_largura

    if e_endereco_do_banco(url) and "?" not in url:
        return endereco_com_largura(url, largura)
    return url


def _trava(slug):
    with _trava_das_travas:
        return _travas.setdefault(slug, threading.Lock())


def garantir(jogo, espera=ESPERA_DA_VEZ) -> bool:
    """Desenha e guarda a capa ilustrada se ela falta ou mudou. True se desenhou.

    Uma por vez por jogo (dois pedidos juntos não desenham duas vezes) e no máximo
    DESENHOS_JUNTOS no processo. A capa velha sai do banco depois que a nova entrou.
    """
    from django.core.files.base import ContentFile

    dados = dados_do_jogo(jogo)
    if _esta_em_dia(jogo, dados):
        return False
    with _trava(jogo.slug):
        Modelo = type(jogo)
        guardado = Modelo.objects.filter(pk=jogo.pk).values_list("capa_gerada", flat=True).first()
        if guardado is not None and guardado != (jogo.capa_gerada.name or ""):
            jogo.capa_gerada.name = guardado  # outro pedido acabou de desenhar
            if _esta_em_dia(jogo, dados):
                return False
        if not _vez.acquire(timeout=espera):
            raise SemVez()
        try:
            bruto = capa(dados)
        finally:
            _vez.release()
        antigo = jogo.capa_gerada.name or ""
        jogo.capa_gerada.save(nome_do_arquivo(dados), ContentFile(bruto), save=False)
        Modelo.objects.filter(pk=jogo.pk).update(capa_gerada=jogo.capa_gerada.name)
        if antigo and antigo != jogo.capa_gerada.name:
            try:
                jogo.capa_gerada.storage.delete(antigo)
            except Exception:  # noqa: BLE001 -- a velha que ficou não aparece em lugar nenhum
                pass
    return True


def preparar_todas(prazo=None, avisar=None) -> int:
    """Desenha as capas que faltam (ou mudaram), uma de cada vez, até o prazo em segundos. Devolve quantas."""
    import time

    from .models import JogoCadastrado

    avisar = avisar or (lambda texto: None)
    inicio, feitas = time.monotonic(), 0
    for jogo in JogoCadastrado.objects.order_by("ordem", "nome"):
        if prazo is not None and time.monotonic() - inicio > prazo:
            break
        try:
            if garantir(jogo):
                feitas += 1
        except Exception as erro:  # noqa: BLE001 -- uma capa que falha não impede as outras
            avisar(f"capa ilustrada de {jogo.slug} não foi feita: {erro!r}")
    if feitas:
        avisar(f"{feitas} capa(s) ilustrada(s) desenhada(s)")
    return feitas


def data_url(dados) -> str:
    """A prévia do painel (o jogo ainda não salvo): a capa como data: URL, sem guardar nada."""
    import base64

    return "data:image/webp;base64," + base64.b64encode(capa(dados)).decode()
