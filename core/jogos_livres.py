"""OS JOGOS LIVRES DO PORTAL (LEIA-ME-V10, seção 157): curadoria de jogos de código aberto.

O PEDIDO. "veja os mais famosos e adicione". Jogo com dono (Subway Surfers, Angry
Birds, Flappy Bird...) NÃO entra: grátis para jogar não é licença para
redistribuir. Entram só jogos cuja LICENÇA permite publicar num site comercial
com anúncios, baixados da FONTE OFICIAL do autor (o repositório dele), numa
versão fixa (o commit), com o crédito na página do jogo.

COMO ENTRAM. `python manage.py importar_jogos_livres` (idempotente): baixa cada
jogo do repositório oficial no commit fixado, confere a licença no arquivo do
próprio repositório, tira o que fala com terceiros (anúncio e estatística de
outros sites: o Google Analytics do autor, o AdSense do autor, CDNs), e publica
pelo mesmo caminho dos jogos web (core/jogos_web.py). Público, com a declaração
de direitos gravada como "importação de jogo livre" e a licença no cadastro.

O QUE FICA DE FORA (e por quê) está no LEIA-ME, seção 157.
"""

from __future__ import annotations

import re

#: Cada jogo: de onde vem (o repositório oficial e o commit), a licença (e o trecho que
#: tem de estar no arquivo de licença do repositório), o autor e como aparece no portal.
CATALOGO = (
    {
        "slug": "jogo-2048", "nome": "2048", "repo": "https://github.com/gabrielecirulli/2048",
        "commit": "478b6ec346e3787f589e4af751378d06ded4cbbc", "licenca": "MIT", "arquivo_licenca": "LICENSE.txt", "marca_licenca": "The MIT License",
        "autor": "Gabriele Cirulli", "categoria": "puzzle", "cor": "#edc22e", "proporcao": "retrato",
        "chamada": "Junte os números iguais até chegar ao 2048.",
        "descricao": "O quebra-cabeça de números que virou febre: deslize as peças, junte as iguais e chegue ao 2048.",
        "comandos": "Setas do teclado ou deslize o dedo. Controle: direcional.",
    },
    {
        "slug": "hextris", "nome": "Hextris", "repo": "https://github.com/Hextris/hextris",
        "commit": "3f4847dc8fd7dab3d1c87e6324b9159d92fbd396", "licenca": "GPL-3.0", "arquivo_licenca": "LICENSE.md", "marca_licenca": "GNU GENERAL PUBLIC LICENSE",
        "autor": "Logan Engstrom, Garrett Finucane, Noah Moroze e Michael Yang", "categoria": "puzzle", "cor": "#e74c3c",
        "proporcao": "retrato",
        "chamada": "Gire o hexágono e empilhe as cores.",
        "descricao": "Blocos coloridos caem dos seis lados: gire o hexágono para juntar três da mesma cor antes que a pilha transborde.",
        "comandos": "Setas esquerda e direita giram; no celular, toque nos lados. Espaço pausa.",
    },
    {
        "slug": "clumsy-bird", "nome": "Clumsy Bird", "repo": "https://github.com/ellisonleao/clumsy-bird",
        "commit": "fae3d487d5102af29fb3f78431cbd45e9b83aed3", "licenca": "GPL-3.0", "arquivo_licenca": "LICENSE.md", "marca_licenca": "GNU GENERAL PUBLIC LICENSE",
        "autor": "Ellison Leão", "categoria": "acao", "cor": "#4ec0ca", "proporcao": "retrato",
        "chamada": "Bata as asas e passe pelos canos.",
        "descricao": "Um passarinho desajeitado, um toque para subir e canos pelo caminho. Quanto mais longe, mais pontos.",
        "comandos": "Toque, clique ou Espaço para bater as asas. Controle: A.",
    },
    {
        "slug": "a-dark-room", "nome": "A Dark Room", "repo": "https://github.com/doublespeakgames/adarkroom",
        "commit": "1fada4620b6c66bd07bf15a3f1eb8223df8bc1d7", "licenca": "MPL-2.0", "arquivo_licenca": "LICENSE.md", "marca_licenca": "Mozilla Public License Version 2.0",
        "autor": "Doublespeak Games (Michael Townsend e Amir Rajan)", "categoria": "rpg", "cor": "#9a8f80", "proporcao": "paisagem",
        "chamada": "Um quarto escuro, uma fogueira e um mundo a descobrir.",
        "descricao": "O clássico jogo de texto: acenda o fogo, junte lenha, construa a vila e explore o mundo lá fora.",
        "comandos": "Toque ou clique nos botões. Mapa: setas ou WASD.",
    },
    {
        "slug": "radius-raid", "nome": "Radius Raid", "repo": "https://github.com/jackrugile/radius-raid-js13k",
        "commit": "361ab5166570cfc8a29a4fc15c9afba566117b66", "licenca": "MIT", "arquivo_licenca": "LICENSE.md", "marca_licenca": "The MIT License",
        "autor": "Jack Rugile", "categoria": "tiro", "cor": "#ff3d6e", "proporcao": "paisagem",
        "chamada": "Sobreviva às ondas de inimigos no espaço.",
        "descricao": "Tiro espacial frenético: mova a nave, mire com o mouse e destrua as ondas de inimigos que só aumentam.",
        "comandos": "WASD ou setas movem; o mouse mira e atira; P pausa.",
    },
    {
        "slug": "astray", "nome": "Astray", "repo": "https://github.com/wwwtyro/Astray",
        "commit": "d3c4f61f2cbbe35752fbfa205f85a41d7f9fe0f0", "licenca": "Unlicense (domínio público)", "arquivo_licenca": "License.md",
        "marca_licenca": "released into the public domain",
        "autor": "Rye Terrell", "categoria": "puzzle", "cor": "#c79a4b", "proporcao": "paisagem",
        "chamada": "Leve a bola até a saída do labirinto 3D.",
        "descricao": "Um labirinto em 3D com física de verdade: incline o caminho e leve a bola até a saída. Cada fase, um labirinto maior.",
        "comandos": "Setas do teclado movem a bola. Controle: direcional.",
    },
    {
        "slug": "torre-de-blocos", "nome": "Torre de Blocos", "repo": "https://github.com/iamkun/tower_game",
        "commit": "c6fa84afe179b661fa71cf7cc8788d0c47ca2875", "licenca": "MIT", "arquivo_licenca": "LICENSE", "marca_licenca": "MIT License",
        "autor": "BMQB, Inc. (iamkun)", "categoria": "puzzle", "cor": "#5aa9e6", "proporcao": "retrato",
        "chamada": "Empilhe os andares sem deixar a torre cair.",
        "descricao": "Solte cada andar na hora certa e construa o prédio mais alto. Errou a mira, o andar diminui.",
        "comandos": "Toque ou clique para soltar o andar. Controle: A.",
    },
)

#: O que sai das páginas dos jogos: anúncio e estatística de outros sites (o portal tem os seus).
_SCRIPT_EXTERNO = re.compile(r"<script\b[^>]*\bsrc=[\"']https?://[^\"']*[\"'][^>]*>\s*</script>", re.I)
_SCRIPT_RASTREIO = re.compile(r"<script\b[^>]*>(?:(?!</script>).)*?(?:gtag\(|adsbygoogle|google-analytics|googletagmanager)(?:(?!</script>).)*?</script>", re.I | re.S)
_INS_ANUNCIO = re.compile(r"<ins\b[^>]*adsbygoogle[^>]*>.*?</ins>", re.I | re.S)


def limpar_pagina(html: str) -> str:
    """Tira de um .html do jogo os scripts de fora (anúncio, estatística, CDN) -- o jogo usa a cópia local."""
    html = _SCRIPT_EXTERNO.sub("", html)
    html = _SCRIPT_RASTREIO.sub("", html)
    return _INS_ANUNCIO.sub("", html)


def capa(dados) -> bytes:
    """A capa nossa, gerada aqui (sem logo de ninguém): a cor do jogo, o nome e o selo "jogo livre"."""
    from io import BytesIO
    from pathlib import Path

    from PIL import Image, ImageDraw, ImageFont

    lado = 600
    cor = dados.get("cor", "#3fd0ff").lstrip("#")
    r, g, b = (int(cor[i:i + 2], 16) for i in (0, 2, 4))
    imagem = Image.new("RGB", (lado, lado), (5, 11, 31))
    desenho = ImageDraw.Draw(imagem)
    for y in range(lado):  # o degradê da cor do jogo para a noite do portal
        t = y / lado
        desenho.line([(0, y), (lado, y)], fill=(int(r * (1 - t) + 5 * t), int(g * (1 - t) + 11 * t), int(b * (1 - t) + 31 * t)))
    for i in range(7):  # anéis suaves, a "cena" da capa
        raio = 80 + i * 60
        desenho.ellipse([lado * .72 - raio, lado * .28 - raio, lado * .72 + raio, lado * .28 + raio], outline=(255, 255, 255), width=1)
    fonte_dir = Path(__file__).resolve().parent / "static/site/arena/jogos/strike-kids"
    nome = dados["nome"]
    tamanho = 120 if len(nome) <= 6 else 92 if len(nome) <= 10 else 70
    fonte = ImageFont.truetype(str(fonte_dir / "titan_one.ttf"), tamanho)
    pequena = ImageFont.truetype(str(fonte_dir / "fredoka_700.ttf"), 30)
    linhas, atual = [], ""
    for palavra in nome.split():
        teste = (atual + " " + palavra).strip()
        if desenho.textlength(teste, font=fonte) > lado - 80 and atual:
            linhas.append(atual)
            atual = palavra
        else:
            atual = teste
    linhas.append(atual)
    y = lado - 120 - len(linhas) * (tamanho + 6)
    for linha in linhas:
        desenho.text((42, y + 4), linha, font=fonte, fill=(0, 0, 0))
        desenho.text((40, y), linha, font=fonte, fill=(255, 255, 255))
        y += tamanho + 6
    selo = "JOGO LIVRE · " + dados["licenca"].split(" ")[0]
    largura = desenho.textlength(selo, font=pequena)
    desenho.rounded_rectangle([40, lado - 90, 40 + largura + 36, lado - 40], radius=25, fill=(255, 210, 63))
    desenho.text((58, lado - 86), selo, font=pequena, fill=(26, 15, 0))
    saida = BytesIO()
    imagem.save(saida, format="WEBP", quality=88)
    return saida.getvalue()


def publicar(dados, arquivos) -> str:
    """Cria (ou atualiza) o cadastro do jogo livre, com o crédito, e publica os arquivos."""
    from django.core.files.base import ContentFile
    from django.utils import timezone

    from . import jogos_web
    from .models import JogoCadastrado

    limpos = []
    for caminho, conteudo in arquivos:
        if caminho.lower().endswith((".html", ".htm")):
            conteudo = limpar_pagina(conteudo.decode("utf-8", errors="replace")).encode("utf-8")
        limpos.append((caminho, conteudo))
    jogo = JogoCadastrado.objects.filter(slug=dados["slug"]).first() or JogoCadastrado(slug=dados["slug"])
    novo = jogo.pk is None
    for campo in ("nome", "chamada", "descricao", "comandos", "cor", "categoria", "proporcao"):
        setattr(jogo, campo, dados[campo])
    jogo.particular = False
    jogo.licenca = dados["licenca"]
    jogo.autor = dados["autor"]
    jogo.fonte_url = dados["repo"]
    jogo.fonte_commit = dados["commit"]
    if not jogo.declaracao_direitos_em:
        # a "declaração" do jogo livre é a licença conferida no repositório do autor
        jogo.declaracao_direitos_em = timezone.now()
    if novo:
        jogo.ativo = True
        jogo.ordem = 200
    if novo or not jogo.capa:
        jogo.capa.save(f"{dados['slug']}.webp", ContentFile(capa(dados)), save=False)
    jogo._web_pendente = True
    jogo.save()
    versao = jogos_web.publicar(jogo, limpos, "livre")
    return f"{'cadastrado' if novo else 'atualizado'} ({len(limpos)} arquivos, versão {versao})"
