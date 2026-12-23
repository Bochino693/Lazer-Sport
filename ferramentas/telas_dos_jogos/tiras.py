"""As imagens da tela e do letreiro de cada simulador kids: a parada (tela.webp), a tira de 40 quadros (jogo.webp), a mais leve (jogo-leve.webp) e o letreiro."""
import sys
from PIL import Image
FILMES, LETREIROS, SAIDA = sys.argv[1:4]
N, COL, LIN, EMENDA = 40, 5, 8, 4
JOGOS = {"aviao": (36, 46), "carro": (33, 6), "lancha": (48, 53), "moto": (60, 16)}  # onde o trecho começa e o quadro da foto
for k, (de, foto) in JOGOS.items():
    q = lambda i: Image.open(f"{FILMES}/{k}/q{i:03d}.png").convert("RGB")
    destino = f"{SAIDA}/simulador-{k}"
    q(foto).save(f"{destino}/tela.webp", quality=84, method=6)
    quadros = [q(de + i) for i in range(N)]
    for i in range(EMENDA):  # o fim do trecho entra no começo dele aos poucos: o filme recomeça sem susto
        quadros[N - EMENDA + i] = Image.blend(quadros[N - EMENDA + i], q(de - EMENDA + i), (i + 1) / (EMENDA + 1))
    for nome, l, a in (("jogo", 320, 180), ("jogo-leve", 192, 108)):
        tira = Image.new("RGB", (COL * l, LIN * a))
        for i, im in enumerate(quadros):
            tira.paste(im.resize((l, a), Image.LANCZOS), ((i % COL) * l, (i // COL) * a))
        tira.save(f"{destino}/{nome}.webp", quality=62, method=6)
    Image.open(f"{LETREIROS}/letreiro-{k}.png").convert("RGB").save(f"{destino}/letreiro.webp", quality=86, method=6)
