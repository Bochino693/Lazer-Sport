"""OS JOGOS LIVRES DO PORTAL (LEIA-ME-V10, seções 157 e 163): jogos de código aberto, no repositório.

O PEDIDO. "veja os mais famosos e adicione" e, depois, "você não adicionou
nenhum jogo como já tinha falado, você deve inserir jogos, com as capas e tudo
mais". Jogo com dono (Subway Surfers, Angry Birds, Flappy Bird...) NÃO entra:
grátis para jogar não é licença para redistribuir. Entram só jogos cuja
LICENÇA permite publicar num site comercial com anúncios, copiados da FONTE
OFICIAL do autor (o repositório dele), numa versão fixa (o commit), com o
crédito na página do jogo.

ONDE MORAM (seção 163). Na pasta `jogos_livres/<slug>/` do PRÓPRIO
repositório do site: os arquivos do jogo (já sem o anúncio e a estatística do
autor), o arquivo de LICENÇA original e o CREDITO.txt (autor, fonte, commit,
o que foi mudado). `jogos_livres/manifesto.json` diz a versão de cada um (o
resumo dos arquivos). Antes, o jogo só entrava rodando um comando no Shell do
Render, que baixava do GitHub na hora -- ninguém rodou e o portal ficou sem
eles. Agora vão junto com o código: a publicação leva os arquivos, a migração
de dados cadastra os jogos (com capa, descrição, controles, crédito e licença)
e cada subida do servidor confere a versão e a capa (gunicorn.conf.py). Sem
rede, sem Cloudinary, sem ninguém rodar nada.

COMO SÃO SERVIDOS. Pelo mesmo caminho dos jogos web (core/views_jogos_web.py,
seção 156): /jogos/<slug>/web/<versão>/<arquivo>, no quadro isolado, com a
política "só o site" e o armazenamento na memória no index.html. A diferença:
`web_origem = "repositorio"` e o arquivo vem da pasta, não do banco.

PARA ATUALIZAR OU PÔR UM JOGO NOVO (no computador de quem programa):
    python manage.py importar_jogos_livres [slug]
baixa o commit fixado do repositório oficial, confere a licença, limpa, grava
a pasta e o manifesto (e cadastra no banco local). Depois: commit, e uma
migração de dados com o slug novo (como a 0232).

O QUE FICA DE FORA (e por quê) está no LEIA-ME, seções 157 e 163.
"""

from __future__ import annotations

import fnmatch
import hashlib
import json
import posixpath
import re
from pathlib import Path

from . import capas_geradas

#: A pasta dos jogos livres, na raiz do repositório.
PASTA = Path(__file__).resolve().parent.parent / "jogos_livres"
#: A origem dos jogos web que moram na pasta (JogoCadastrado.web_origem).
ORIGEM = "repositorio"
#: Fora sempre: o que não é do jogo (testes, capturas, dependências de desenvolvimento).
SEMPRE_FORA = ("node_modules/*", "test/*", "tests/*", "spec/*", "screenshots/*", "screenshot*", ".github/*",
               "docs/*", "doc/*", "*.min.js.map", "*.js.map", "*.css.map", "package.json", "package-lock.json",
               "yarn.lock", "bower.json", "composer.json", "manifest.webmanifest", "CNAME")
#: Quanto a pasta de um jogo pode ter (o repositório do site não pode engordar à toa).
TAMANHO_MAXIMO = 8 * 1024 * 1024

#: Cada jogo: de onde vem (o repositório oficial e o commit), a licença (e o trecho que
#: tem de estar no arquivo de licença do repositório), o autor e como aparece no portal.
#: `motivo` era o desenho da capa antiga (hoje a capa é a ilustrada, seção 166); `excluir`, o que não vai
#: para a pasta; `ajustes`, as trocas no código (cada uma explicada no CREDITO.txt).
CATALOGO = (
    {
        "slug": "jogo-2048", "nome": "2048", "repo": "https://github.com/gabrielecirulli/2048",
        "commit": "478b6ec346e3787f589e4af751378d06ded4cbbc", "licenca": "MIT", "arquivo_licenca": "LICENSE.txt", "marca_licenca": "The MIT License",
        "autor": "Gabriele Cirulli", "categoria": "puzzle", "cor": "#edc22e", "proporcao": "retrato", "motivo": "blocos",
        "chamada": "Junte os números iguais até chegar ao 2048.",
        "descricao": "O quebra-cabeça de números que virou febre: deslize as peças, junte as iguais e chegue ao 2048.",
        "comandos": "Setas do teclado ou deslize o dedo na tela. Controle de Xbox: direcional.",
        "excluir": ("Rakefile", "style/*.scss", "style/helpers.scss"),
    },
    {
        "slug": "hextris", "nome": "Hextris", "repo": "https://github.com/Hextris/hextris",
        "commit": "3f4847dc8fd7dab3d1c87e6324b9159d92fbd396", "licenca": "GPL-3.0", "arquivo_licenca": "LICENSE.md", "marca_licenca": "GNU GENERAL PUBLIC LICENSE",
        "autor": "Logan Engstrom, Garrett Finucane, Noah Moroze e Michael Yang", "categoria": "puzzle", "cor": "#e74c3c",
        "proporcao": "retrato", "motivo": "hexagono",
        "chamada": "Gire o hexágono e empilhe as cores.",
        "descricao": "Blocos coloridos caem dos seis lados: gire o hexágono para juntar três da mesma cor antes que a pilha transborde.",
        "comandos": "Setas esquerda e direita giram; no celular, toque nos lados da tela. Espaço pausa. Controle de Xbox: direcional.",
        "excluir": ("a.js",),
    },
    {
        "slug": "clumsy-bird", "nome": "Clumsy Bird", "repo": "https://github.com/ellisonleao/clumsy-bird",
        "commit": "fae3d487d5102af29fb3f78431cbd45e9b83aed3", "licenca": "GPL-3.0", "arquivo_licenca": "LICENSE.md", "marca_licenca": "GNU GENERAL PUBLIC LICENSE",
        "autor": "Ellison Leão", "categoria": "acao", "cor": "#4ec0ca", "proporcao": "retrato", "motivo": "passaro",
        "chamada": "Bata as asas e passe pelos obstáculos.",
        "descricao": "Um passarinho desajeitado, um toque para subir e canos pelo caminho. Quanto mais longe, mais pontos.",
        "comandos": "Toque na tela, clique ou Espaço para bater as asas. Controle de Xbox: A.",
        "excluir": ("Gruntfile.js", "Procfile", "app.json", "humans.txt"),
    },
    {
        "slug": "a-dark-room", "nome": "A Dark Room", "repo": "https://github.com/doublespeakgames/adarkroom",
        "commit": "1fada4620b6c66bd07bf15a3f1eb8223df8bc1d7", "licenca": "MPL-2.0", "arquivo_licenca": "LICENSE.md", "marca_licenca": "Mozilla Public License Version 2.0",
        "autor": "Doublespeak Games (Michael Townsend e Amir Rajan)", "categoria": "rpg", "cor": "#9a8f80", "proporcao": "paisagem",
        "motivo": "fogueira",
        "chamada": "Um quarto escuro, uma fogueira e um mundo a descobrir.",
        "descricao": "O clássico jogo de texto, em português: acenda o fogo, junte lenha, construa a vila e explore o mundo lá fora.",
        "comandos": "Toque ou clique nos botões. No mapa: setas ou WASD. Melhor no computador ou no tablet deitado.",
        # só o português do Brasil (as outras 25 línguas pesariam 1,5 MB a mais) e sem a página que
        # manda o celular para as lojas de aplicativo dos autores
        "excluir": ("lang/*", "mobileWarning.html", "browserWarning.html", "dev-server.js", "tools/*"),
        "incluir": ("lang/langs.js", "lang/main.css", "lang/pt_br/*"),
        "ajustes": (
            ("index.html", "\t\tif(!lang){\n\t\t\ttry {", "\t\tif(!lang){ lang = 'pt_br'; }\n\t\tif(!lang){\n\t\t\ttry {",
             "abre em português do Brasil"),
            ("script/engine.js", "if(Engine.isMobile()) {\n        window.location = 'mobileWarning.html';",
             "if(false && Engine.isMobile()) {\n        window.location = 'mobileWarning.html';",
             "não manda o celular para a página das lojas de aplicativo (o jogo abre no celular também)"),
            ("script/audio.js", "return fetch(request).then(function (response) {",
             "return fetch(request).catch(function () { return new Response(new ArrayBuffer(0)); }).then(function (response) {",
             "sem os sons .flac do original (5 MB): o jogo segue em silêncio, sem erro"),
        ),
    },
    {
        "slug": "radius-raid", "nome": "Radius Raid", "repo": "https://github.com/jackrugile/radius-raid-js13k",
        "commit": "361ab5166570cfc8a29a4fc15c9afba566117b66", "licenca": "MIT", "arquivo_licenca": "LICENSE.md", "marca_licenca": "The MIT License",
        "autor": "Jack Rugile", "categoria": "tiro", "cor": "#ff3d6e", "proporcao": "paisagem", "motivo": "nave",
        "chamada": "Sobreviva às ondas de inimigos no espaço.",
        "descricao": "Tiro espacial frenético: mova a nave, mire com o mouse e destrua as ondas de inimigos que só aumentam.",
        "comandos": "WASD ou setas movem; o mouse mira e atira; P pausa. Pede teclado e mouse (computador).",
        "excluir": ("min.html", "min.zip"),
    },
    {
        "slug": "astray", "nome": "Astray", "repo": "https://github.com/wwwtyro/Astray",
        "commit": "d3c4f61f2cbbe35752fbfa205f85a41d7f9fe0f0", "licenca": "Unlicense (domínio público)", "arquivo_licenca": "License.md",
        "marca_licenca": "released into the public domain",
        "autor": "Rye Terrell", "categoria": "puzzle", "cor": "#c79a4b", "proporcao": "paisagem", "motivo": "labirinto",
        "chamada": "Leve a bola até a saída do labirinto 3D.",
        "descricao": "Um labirinto em 3D com física de verdade: incline o caminho e leve a bola até a saída. Cada fase, um labirinto maior.",
        "comandos": "Setas do teclado ou WASD movem a bola. Controle de Xbox: direcional.",
        "ajustes": (
            ("index.html", "loadTexture('/", "loadTexture('",
             "as texturas são lidas da pasta do jogo (o original as procurava na raiz do site)"),
        ),
    },
    {
        "slug": "torre-de-blocos", "nome": "Torre de Blocos", "repo": "https://github.com/iamkun/tower_game",
        "commit": "c6fa84afe179b661fa71cf7cc8788d0c47ca2875", "licenca": "MIT", "arquivo_licenca": "LICENSE", "marca_licenca": "MIT License",
        "autor": "BMQB, Inc. (iamkun)", "categoria": "puzzle", "cor": "#5aa9e6", "proporcao": "retrato", "motivo": "torre",
        "chamada": "Empilhe os andares sem deixar a torre cair.",
        "descricao": "Solte cada andar na hora certa e construa o prédio mais alto. Errou a mira, o andar diminui.",
        "comandos": "Toque na tela ou clique para soltar o andar. Controle de Xbox: A.",
        "excluir": ("index.js", "src/*", "README.zh-CN.md"),
    },
)

#: Para os jogos de tela fixa (o canvas de 640 px): a página cabe no celular, sem rolar.
_CABER_NA_TELA = ('<meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1">'
                  '<style>html,body{margin:0;background:#101828;height:100%;overflow:hidden}'
                  'canvas{display:block;margin:0 auto;max-width:100vw;max-height:100vh;width:auto;height:auto;touch-action:none}</style>')
_POR_QUE_CABER = "a página ganhou o ajuste de tela (o jogo encolhe para caber no celular, sem rolar)"
_SETAS = "esquerda:37,cima:38,baixo:40,direita:39"


def _pagina_littlejs(titulo, extras=""):
    """A entrada nossa para um jogo curto do LittleJS (o que o base.html dos exemplos faz)."""
    return ("<!doctype html><html lang=\"pt-BR\"><head><meta charset=\"utf-8\">"
            "<meta name=\"viewport\" content=\"width=device-width,initial-scale=1,maximum-scale=1\">"
            f"<title>{titulo}</title><style>html,body{{margin:0;background:#000;overflow:hidden}}</style></head><body>"
            "<script src=\"littlejs.min.js\"></script><script>'use strict';"
            "canvasFixedSize=vec2(960,540);tileDefaultBleed=.5;canvasPixelated=false;debugWatermark=false;showEngineVersion=false;"
            "function gameInit(){}function gameUpdate(){}function gameUpdatePost(){}function gameRender(){}function gameRenderPost(){}"
            "function glCanEnable(){return glCanBeEnabled;}</script>"
            f"<script src=\"jogo.js\"></script>{extras}"
            "<script>engineInit(gameInit,gameUpdate,gameUpdatePost,gameRender,gameRenderPost,['tiles.png']);</script>"
            "</body></html>")


_LITTLEJS = {"repo": "https://github.com/KilledByAPixel/LittleJS", "commit": "03ec8a843ec78a43a6af08bdaab42baf9e11ee10",
             "licenca": "MIT", "arquivo_licenca": "LICENSE", "marca_licenca": "The MIT License", "autor": "Frank Force (LittleJS)",
             "licencas_extras": ("COPYRIGHT.txt",)}
_REMBOUND = {"licenca": "MIT", "arquivo_licenca": "LICENSE", "marca_licenca": "The MIT License", "autor": "Rembound.com"}
_MALBRAN = {"repo": "https://github.com/TomMalbran/games", "commit": "ad25e5be146850942cb42cf98c2c342a8a45cea2", "licenca": "MIT",
            "arquivo_licenca": "LICENSE", "marca_licenca": "The MIT License", "autor": "Tomás Malbrán"}
_JAKE = {"licenca": "MIT", "marca_licenca": "Permission is hereby granted, free of charge", "autor": "Jake Gordon"}

#: A segunda leva (seção 164): mais gêneros -- cartas, tabuleiro, corrida, plataforma, arcade.
SEGUNDA_LEVA_CATALOGO = (
    {
        **_REMBOUND, "slug": "trio-de-joias", "nome": "Trio de Joias", "repo": "https://github.com/rembound/Match-3-Game-HTML5",
        "commit": "be7df47403668623ed40073fa87d39d9b4c7da2d", "categoria": "puzzle", "cor": "#7c3aed", "proporcao": "paisagem",
        "motivo": "joias", "entrada": "match3.html",
        "chamada": "Troque as joias e faça trincas da mesma cor.",
        "descricao": "Troque duas joias vizinhas para formar fileiras de três ou mais da mesma cor. As peças somem, novas caem e os pontos sobem.",
        "comandos": "Clique (ou toque) numa joia e depois na vizinha para trocar. Também dá para arrastar com o mouse.",
        "ajustes": (("match3.html", "<title>Rembound.com Example</title>", "<title>Trio de Joias</title>" + _CABER_NA_TELA, _POR_QUE_CABER),),
    },
    {
        **_REMBOUND, "slug": "estoura-bolhas", "nome": "Estoura Bolhas", "repo": "https://github.com/rembound/Bubble-Shooter-HTML5",
        "commit": "2e62806ef5d7471f77566bc1cf6f2ac17a584c4d", "categoria": "arcade", "cor": "#0ea5e9", "proporcao": "quadrado",
        "motivo": "bolhas", "entrada": "bubble-shooter.html",
        "chamada": "Mire, atire e estoure três bolhas iguais.",
        "descricao": "Mire o canhão e atire a bolha colorida: junte três ou mais da mesma cor para estourar o grupo e limpar a tela.",
        "comandos": "Mire com o mouse e clique para atirar. No celular, toque onde quer mandar a bolha.",
        "ajustes": (("bubble-shooter.html", "<title>Rembound.com Example</title>", "<title>Estoura Bolhas</title>" + _CABER_NA_TELA, _POR_QUE_CABER),),
    },
    {
        **_REMBOUND, "slug": "cobrinha", "nome": "Cobrinha", "repo": "https://github.com/rembound/Snake-Game-HTML5",
        "commit": "91030dd3cbec5b88fd67887ce6a51e4f108eeed0", "categoria": "arcade", "cor": "#16a34a", "proporcao": "paisagem",
        "motivo": "cobra", "entrada": "snake.html", "comum": ("toque-teclas.js",),
        "chamada": "Coma as maçãs e cresça sem bater em si mesma.",
        "descricao": "O clássico da cobrinha: cada maçã deixa a cobra maior e o jogo mais difícil. Não bata nas paredes nem no próprio rabo.",
        "comandos": "Setas ou WASD mudam a direção. No celular, os botões de seta na tela. Controle de Xbox: direcional.",
        "ajustes": (("snake.html", "<title>Rembound.com Example</title>",
                     "<title>Cobrinha</title>" + _CABER_NA_TELA + f'<script src="toque-teclas.js" data-teclas="{_SETAS}"></script>',
                     _POR_QUE_CABER + " e os botões de seta no celular"),),
    },
    {
        **_JAKE, "slug": "mini-plataforma", "nome": "Mini Plataforma", "repo": "https://github.com/jakesgordon/javascript-tiny-platformer",
        "commit": "50cbd06c410efe768b7c76f4458387a194130339", "arquivo_licenca": "LICENSE", "categoria": "plataforma",
        "cor": "#f97316", "proporcao": "paisagem", "motivo": "plataformas", "comum": ("toque-teclas.js",),
        "chamada": "Pule, pegue o tesouro e fuja dos monstros.",
        "descricao": "Um jogo de plataforma enxuto e gostoso: corra, pule nas plataformas, pegue o ouro e pise nos monstros para tirá-los do caminho.",
        "comandos": "Setas para andar e Espaço para pular. No celular, os botões na tela. Controle de Xbox: direcional e A (pelo teclado do sistema).",
        "ajustes": (("index.html", "</head>", '<meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1">'
                     '<script src="toque-teclas.js" data-teclas="esquerda:37,direita:39,pular:32"></script></head>',
                     "os botões na tela para o celular"),),
    },
    {
        **_JAKE, "slug": "torre-giratoria", "nome": "Torre Giratória", "repo": "https://github.com/jakesgordon/javascript-tower-platformer",
        "commit": "d242450d05af9e43c5901f8797935228d5f8ee6b", "arquivo_licenca": "license", "categoria": "plataforma",
        "cor": "#a855f7", "proporcao": "paisagem", "motivo": "torre", "comum": ("toque-teclas.js",),
        "chamada": "Suba a torre que gira, degrau por degrau.",
        "descricao": "A torre gira enquanto você sobe: pule de plataforma em plataforma, pegue as moedas e desvie dos monstros até o topo.",
        "comandos": "Setas para andar e subir, Espaço para pular. No celular, os botões na tela.",
        "ajustes": (("index.html", "</head>", '<meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1">'
                     '<script src="toque-teclas.js" data-teclas="esquerda:37,direita:39,cima:38,pular:32"></script></head>',
                     "os botões na tela para o celular"),),
    },
    {
        "slug": "cerque-o-gato", "nome": "Cerque o Gato", "repo": "https://github.com/ganlvtech/phaser-catch-the-cat",
        "ramo": "gh-pages", "commit": "634fa1a9cf88d9d631ce957748557f6ed260f7f1", "licenca_no_commit": "75b67f97a405dd5b0fc8a48d8f647efb72f070a3",
        "licenca": "MIT", "arquivo_licenca": "LICENSE", "marca_licenca": "MIT License", "autor": "Ganlv (ganlvtech)",
        "categoria": "puzzle", "cor": "#f59e0b", "proporcao": "retrato", "motivo": "gato",
        "chamada": "Feche o caminho antes que o gato fuja.",
        "descricao": "Toque nos círculos para levantar muros. A cada jogada o gato anda uma casa: cerque o bichano antes que ele chegue à borda.",
        "comandos": "Toque ou clique num círculo para pôr um muro. \"Voltar\" desfaz; \"Recomeçar\" começa outro.",
        "ajustes": tuple(("catch-the-cat.js", f'"{zh}"', f'"{pt}"', "os textos traduzidos do chinês para o português") for zh, pt in (
            ("代码错误，当前位置不存在", "Erro no jogo: posição inválida"), ("回退", "Voltar"), ("您点击了 ", "Você tocou em "),
            ("无路可退！！！", "Não dá para voltar mais!"), ("游戏已经结束，重新开局", "Fim de jogo. Começando outro."),
            ("点击位置已经是墙了，禁止点击", "Aí já tem muro."), ("点击位置是猫当前位置，禁止点击", "Aí está o gato."),
            ("点击小圆点，围住小猫", "Toque nos círculos e cerque o gato"), ("猫已经无路可走，你赢了", "O gato ficou sem saída. Você ganhou!"),
            ("猫已经跑到地图边缘了，你输了", "O gato fugiu pela borda. Você perdeu!"), ("猫认输，你赢了！", "O gato desistiu. Você ganhou!"),
            ("重置", "Recomeçar"))) + (
            ("index.html", "<title>Catch The Cat</title>", '<title>Cerque o Gato</title><meta name="viewport" content="width=device-width,initial-scale=1">',
             "o título em português e o ajuste de tela do celular"),),
    },
    {
        "slug": "campo-minado", "nome": "Campo Minado", "repo": "https://github.com/pwmarcz/kaboom", "commit": "2c5cc170ae7a2ac6faf4da348e13b50c5c3dddb4",
        "licenca": "MIT", "arquivo_licenca": "LICENSE", "marca_licenca": "Permission is hereby granted, free of charge",
        "autor": "Paweł Marczewski", "categoria": "puzzle", "cor": "#64748b", "proporcao": "quadrado", "motivo": "minas",
        "chamada": "Abra as casas sem pisar na mina -- sem chute.",
        "descricao": "O campo minado justo: o jogo nunca obriga a chutar. Abra as casas, marque as minas com a bandeira e limpe o campo.",
        "comandos": "Clique para abrir; botão direito (ou toque longo no celular) marca a bandeira. Escolha o nível e toque em Novo jogo.",
        "ajustes": (
            ("index.html", '<button class="btn btn-primary w-100" id="new-game"">New game</button>',
             '<button type="button" onclick="newGame()" class="btn btn-primary w-100" id="new-game">Novo jogo</button>',
             "o Novo jogo funciona no quadro isolado (sem enviar formulário) e em português"),
            ("index.html", ">I'm too young to die<", ">Fácil (8 × 8)<", "os níveis em português"),
            ("index.html", ">Hey, not too rough<", ">Médio (10 × 10)<", "os níveis em português"),
            ("index.html", ">Hurt me plenty<", ">Difícil (15 × 15)<", "os níveis em português"),
            ("index.html", ">Ultra-Violence<", ">Muito difícil (10 × 10, 50 minas)<", "os níveis em português"),
            ("index.html", '<div class="input-group-text">width</div>', '<div class="input-group-text">largura</div>', "os campos em português"),
            ("index.html", '<div class="input-group-text">height</div>', '<div class="input-group-text">altura</div>', "os campos em português"),
            ("index.html", '<div class="input-group-text">mines</div>', '<div class="input-group-text">minas</div>', "os campos em português"),
        ),
    },
    {
        "slug": "damas", "nome": "Damas", "repo": "https://github.com/codethejason/checkers", "commit": "1612d4dbc1d44895d8ca7e3e77bfecba8cc7dab4",
        "licenca": "GPL-2.0", "arquivo_licenca": "LICENSE", "marca_licenca": "GNU GENERAL PUBLIC LICENSE", "autor": "Jason Yu (codethejason)",
        "categoria": "tabuleiro", "cor": "#b45309", "proporcao": "quadrado", "motivo": "tabuleiro",
        "chamada": "O jogo de damas para dois, no mesmo aparelho.",
        "descricao": "Damas clássicas para duas pessoas no mesmo aparelho: mova na diagonal, capture as peças do outro e chegue ao fim para virar dama.",
        "comandos": "Toque (ou clique) na peça e depois na casa para onde ela vai. Dois jogadores, um de cada vez.",
        "excluir": ("style.sass",),
        "terceiros": (("jquery.min.js", "npm:jquery@2.1.3/dist/jquery.min.js", "jQuery 2.1.3 (MIT, a versão que o jogo pedia do CDN do Google), local"),
                      ("LICENCA-jquery.txt", "npm:jquery@2.1.3/MIT-LICENSE.txt", "a licença do jQuery")),
        "ajustes": (("index.html", "https://ajax.googleapis.com/ajax/libs/jquery/2.1.3/jquery.min.js", "jquery.min.js",
                     "o jQuery vem da cópia local, não do CDN"),),
    },
    {
        "slug": "xadrez", "nome": "Xadrez", "repo": "https://github.com/kbjorklu/chess", "commit": "61c19eaa8afbb54a73870c2be883023b06a455bc",
        "licenca": "MIT", "arquivo_licenca": "LICENSE", "marca_licenca": "The MIT License", "autor": "Kaj Björklund",
        "categoria": "tabuleiro", "cor": "#334155", "proporcao": "paisagem", "motivo": "tabuleiro", "entrada": "chess.html",
        "chamada": "Xadrez contra o computador, no navegador.",
        "descricao": "Uma partida de xadrez contra o computador: arraste as peças, veja os lances ao lado e tente dar o xeque-mate.",
        "comandos": "Arraste a peça com o mouse ou o dedo (ou clique no lance da lista ao lado).",
        "excluir": ("build/*", "src/*.html"),
        "terceiros": (("jquery.min.js", "npm:jquery@1.9.1/jquery.min.js", "jQuery 1.9.1 (MIT), local no lugar do CDN"),
                      ("jquery-ui.min.js", "npm:jquery-ui-dist@1.12.1/jquery-ui.min.js", "jQuery UI 1.12.1 (MIT), local no lugar do 1.10 do CDN"),
                      ("jquery-ui.min.css", "npm:jquery-ui-dist@1.12.1/jquery-ui.min.css", "o tema do jQuery UI, local"),
                      ("jquery.ui.touch-punch.min.js", "npm:jquery-ui-touch-punch@0.2.3/jquery.ui.touch-punch.min.js",
                       "jQuery UI Touch Punch 0.2.3 (MIT/GPL), local: o arrastar com o dedo"),
                      ("LICENCA-jquery.txt", "npm:jquery@1.9.1/MIT-LICENSE.txt", "a licença do jQuery"),
                      ("LICENCA-jquery-ui.txt", "npm:jquery-ui-dist@1.12.1/LICENSE.txt", "a licença do jQuery UI")),
        "ajustes": (
            ("chess.html", "https://code.jquery.com/ui/1.10.0/themes/base/jquery-ui.css", "jquery-ui.min.css", "o tema do jQuery UI local"),
            ("chess.html", "https://code.jquery.com/jquery-1.9.0.min.js", "jquery.min.js", "o jQuery local"),
            ("chess.html", "https://code.jquery.com/ui/1.10.0/jquery-ui.min.js", "jquery-ui.min.js", "o jQuery UI local"),
            ("chess.html", "https://cdnjs.cloudflare.com/ajax/libs/jqueryui-touch-punch/0.2.2/jquery.ui.touch-punch.min.js",
             "jquery.ui.touch-punch.min.js", "o Touch Punch local"),
            ("chess.html", '<!--[if lt IE 9]><script src="https://cdnjs.cloudflare.com/ajax/libs/augment.js/1.0.0/augment.min.js"></script><![endif]-->',
             "", "sem o reforço do Internet Explorer 8 (que vinha de um CDN)"),
        ),
    },
    {
        "slug": "onoff", "nome": "ONOFF", "repo": "https://github.com/starzonmyarmz/js13k-2018", "commit": "cb1e2e4615af6195aeb0dade06c08738511dd3b6",
        "licenca": "MIT", "arquivo_licenca": "LICENSE", "marca_licenca": "MIT License", "autor": "Daniel Marino e Brad Dunbar",
        "categoria": "plataforma", "cor": "#ef4444", "proporcao": "paisagem", "motivo": "plataformas", "comum": ("toque-teclas.js",),
        "chamada": "Liga, desliga e pula entre duas dimensões.",
        "descricao": "25 fases de plataforma rápidas: troque entre a dimensão clara e a escura para fazer as plataformas aparecerem e fugir dos espinhos.",
        "comandos": "Setas para andar e pular; Espaço troca a dimensão. No celular, os botões na tela. Controle de Xbox: funciona.",
        "excluir": ("refs/*", "bin/*", "editor.html", "editor.js", "postcss.config.js"),
        "ajustes": (("index.html", "<head>", '<head><meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1">'
                     '<script src="toque-teclas.js" data-teclas="esquerda:37,direita:39,pular:38,troca:32"></script>',
                     "os botões na tela para o celular"),),
    },
    {
        "slug": "paciencia", "nome": "Paciência", "repo": "https://github.com/gcedo/react-solitaire", "ramo": "gh-pages",
        "commit": "528afb8360749ead9e885191031cf6214f33b601", "licenca_no_commit": "44035db7a952f4927ad13978c632f26635ee343b",
        "licenca": "MIT", "arquivo_licenca": "LICENSE", "marca_licenca": "The MIT License", "autor": "Edoardo Colombo (gcedo)",
        "categoria": "cartas", "cor": "#15803d", "proporcao": "paisagem", "motivo": "cartas", "subpasta": "dist",
        "chamada": "A paciência clássica: do Ás ao Rei, naipe por naipe.",
        "descricao": "O jogo de cartas de uma pessoa só: monte as colunas alternando as cores e leve cada naipe, do Ás ao Rei, para as pilhas de cima.",
        "comandos": "Arraste as cartas com o mouse. Clique no monte para virar a próxima carta.",
        "ajustes": (("index.html", "<title>React Solitaire</title>", '<title>Paciência</title><meta charset="utf-8">'
                     '<style>html,body{margin:0;background:#0b6b3a}</style>', "o título em português e o fundo verde de mesa"),),
    },
    {
        "slug": "the-pond", "nome": "The Pond", "repo": "https://github.com/Zolmeister/pond", "commit": "68fa8b542bff6c405cce83a6bd433e16e7b4e7f6",
        "licenca": "GPL-3.0", "arquivo_licenca": "COPYING", "marca_licenca": "GNU GENERAL PUBLIC LICENSE", "licencas_extras": ("LICENSE",),
        "autor": "Zolmeister", "categoria": "acao", "cor": "#0891b2", "proporcao": "paisagem", "motivo": "bolhas",
        "chamada": "Nade, coma os peixes menores e cresça.",
        "descricao": "Um peixe num lago colorido: coma os menores, fuja dos maiores e cresça de fase em fase, com música relaxante.",
        "comandos": "Mouse ou dedo: o peixe segue o ponteiro; segure para acelerar.",
        "excluir": ("publishing/*", "assets/bg1.ogg", "Procfile", "assets/*.ttf"),  # a fonte tem licença própria (OFL): fica a do navegador
        "ajustes": (("index.html", """              // Analytics
              (function(i,s,o,g,r,a,m){i['GoogleAnalyticsObject']=r;i[r]=i[r]||function(){
              (i[r].q=i[r].q||[]).push(arguments)},i[r].l=1*new Date();a=s.createElement(o),
              m=s.getElementsByTagName(o)[0];a.async=1;a.src=g;m.parentNode.insertBefore(a,m)
              })(window,document,'script','//www.google-analytics.com/analytics.js','ga');

              ga('create', 'UA-30570115-5', 'zolmeister.com');
              ga('send', 'pageview');""", "              // (sem a estatística do autor)",
                     "sem o Google Analytics do autor (o resto do carregador do jogo ficou)"),),
    },
    {
        "slug": "defesa-da-torre", "nome": "Defesa da Torre", "repo": "https://github.com/oldj/html5-tower-defense",
        "commit": "e3e009c7673121e98d6ff02c85fb442c774b6391", "licenca": "MIT", "arquivo_licenca": "License.md", "marca_licenca": "MIT License",
        "autor": "oldj", "categoria": "estrategia", "cor": "#1d4ed8", "proporcao": "paisagem", "motivo": "torre", "subpasta": "build",
        "entrada": "td.html",
        "chamada": "Construa torres e segure as ondas de monstros.",
        "descricao": "Estratégia de defesa: espalhe torres pelo caminho, melhore as melhores e não deixe as ondas de monstros chegarem ao fim.",
        "comandos": "Clique na torre do menu e depois no mapa para construir; clique numa torre para melhorar ou vender.",
        "excluir": ("td-pkg-zh-min.js", "readme.txt"),
        "ajustes": (
            ("td.html", "td-pkg-zh-min.js?_t=1293962401.7", "td-pkg-en-min.js", "o jogo em inglês (o pacote em chinês ficou de fora)"),
            ("td.html", "<h1>HTML5 塔防游戏</h1>", "<h1>Defesa da Torre</h1>", "o título em português"),
            ("td.html", "加载中...", "Carregando...", "o aviso de carregar em português"),
            ("td.html", "抱歉，您的浏览器不支持 HTML 5 Canvas 标签，请使用 IE9 / Chrome / Opera 等浏览器浏览本页以获得最佳效果。",
             "Seu navegador não mostra este jogo.", "o aviso de navegador em português"),
            ("td.html", ">关于</a>", ">Sobre</a>", "os links do rodapé em português"),
            ("td.html", ">源码</a>", ">Código-fonte</a>", "os links do rodapé em português"),
        ),
    },
    {
        **_LITTLEJS, "slug": "quebra-blocos", "nome": "Quebra-Blocos", "categoria": "arcade", "cor": "#db2777", "proporcao": "paisagem",
        "motivo": "estrelas",
        "chamada": "Rebata a bola e quebre todos os blocos.",
        "descricao": "Mova a raquete, rebata a bola e quebre os blocos coloridos, com faíscas, sons e o brilho de fliperama.",
        "comandos": "Mouse ou dedo movem a raquete; clique ou toque solta a bola. Controle de Xbox: analógico.",
        "arquivos": (("littlejs.esm.min.js", "dist/littlejs.esm.min.js"), ("game.js", "examples/breakout/game.js"),
                     ("gameObjects.js", "examples/breakout/gameObjects.js"), ("tiles.png", "examples/breakout/tiles.png"),
                     ("index.html", "examples/breakout/index.html")),
        "ajustes": (("game.js", "'../../dist/littlejs.esm.js'", "'./littlejs.esm.min.js'", "o motor vem da pasta do jogo"),
                    ("gameObjects.js", "'../../dist/littlejs.esm.js'", "'./littlejs.esm.min.js'", "o motor vem da pasta do jogo"),
                    ("index.html", "<title>LittleJS Breakout Game</title>", "<title>Quebra-Blocos</title>", "o título em português"),
                    ("index.html", "<link rel=icon type=image/png href=../favicon.png>", "", "sem o ícone da pasta de exemplos")),
    },
    {
        **_LITTLEJS, "slug": "corrida-no-circuito", "nome": "Corrida no Circuito", "categoria": "corrida", "cor": "#dc2626",
        "proporcao": "paisagem", "motivo": "estrada",
        "chamada": "Acelere pelas colinas e bata o seu tempo de volta.",
        "descricao": "Corrida em 3D numa pista cheia de subidas e curvas: passe pelos portais, faça a volta mais rápida e bata o seu recorde.",
        "comandos": "Setas ou WASD aceleram e viram. No celular, os botões na tela. Controle de Xbox: analógico e gatilhos.",
        "comum": ("toque-teclas.js",),
        "arquivos": (("littlejs.min.js", "dist/littlejs.min.js"), ("jogo.js", "examples/shorts/render3dRacingGame.js"),
                     ("tiles.png", "examples/shorts/tiles.png")),
        "criar": (("index.html", _pagina_littlejs("Corrida no Circuito",
                   f'<script src="toque-teclas.js" data-teclas="{_SETAS}"></script>')),),
    },
    {
        **_MALBRAN, "slug": "paciencia-spider", "nome": "Paciência Spider", "categoria": "cartas", "cor": "#1e3a8a",
        "proporcao": "paisagem", "motivo": "cartas", "entrada": "spider/index.html",
        "so": ("spider/*", "utils/*"), "excluir": ("spider/fonts/*", "spider/design/*.less", "utils/*.md"),
        "chamada": "Monte as sequências do Rei ao Ás, naipe por naipe.",
        "descricao": "A paciência das oito colunas: organize as cartas do Rei ao Ás do mesmo naipe para tirá-las da mesa. Um, dois ou quatro naipes.",
        "comandos": "Arraste as cartas com o mouse ou o dedo; toque no monte para distribuir mais uma fileira. Z desfaz.",
    },
    {
        **_MALBRAN, "slug": "defensores-da-base", "nome": "Defensores da Base", "categoria": "estrategia", "cor": "#7c2d12",
        "proporcao": "paisagem", "motivo": "torre", "entrada": "defender/index.html",
        "so": ("defender/*", "utils/*"), "excluir": ("defender/fonts/*", "utils/*.md"),
        "chamada": "Monte as torres e segure as ondas pelo caminho.",
        "descricao": "Defesa de torres com vários mapas: compre torres de tipos diferentes, melhore cada uma e não deixe nenhum monstro passar.",
        "comandos": "Clique (ou toque) numa torre da barra e depois no mapa; clique na torre para melhorar ou vender. Atalhos no teclado.",
    },
)
CATALOGO = CATALOGO + SEGUNDA_LEVA_CATALOGO
#: Os slugs da segunda leva (a migração 0234 cadastra estes).
SEGUNDA_LEVA = tuple(j["slug"] for j in SEGUNDA_LEVA_CATALOGO)

#: As ROMs livres de console (seção 165): compiladas do código-fonte oficial, no commit fixado,
#: e jogadas pelo emulador do site (só os consoles cujo núcleo permite uso comercial: o NES com o
#: FCEUmm e o Game Boy com o Gambatte, os dois GPL-2.0). `rom`: (nome na pasta, onde o build deixa).
#: O código-fonte do commit vai junto, comprimido (fonte_junto): a GPL pede o código ao lado da ROM.
TERCEIRA_LEVA_CATALOGO = (
    {
        "slug": "thwaite", "nome": "Thwaite", "repo": "https://github.com/pinobatch/thwaite-nes",
        "commit": "00e36745188bc165990f60eed6b093c3ce6ad0e3", "licenca": "GPL-3.0", "arquivo_licenca": "LICENSE.txt",
        "marca_licenca": "GNU GENERAL PUBLIC LICENSE", "autor": "Damian Yerrick (PinoBatch)", "sistema": "nes",
        "plataforma_nome": "NES", "categoria": "acao", "cor": "#f43f5e", "proporcao": "classico", "motivo": "cartucho",
        "arquivos": (("thwaite.nes", "thwaite.nes"),), "entrada": "thwaite.nes", "fonte_junto": True,
        "compilar": "make (ca65/ld65 do cc65 2.19, Python 3 com Pillow)",
        "chamada": "Defenda as casinhas dos mísseis que caem do céu.",
        "descricao": "Um jogo de Nintendinho feito hoje: mire e dispare das duas torres para estourar os mísseis antes que eles acertem as casas da vila.",
        "comandos": "Direcional move a mira; A dispara da torre da direita e B da esquerda; Start pausa. No celular, o controle aparece na tela; controle de Xbox também serve.",
        "acoes": "A: Disparar (torre da direita)\nB: Disparar (torre da esquerda)\nStart: Pausar",
    },
    {
        "slug": "libbet", "nome": "Libbet e o Piso Mágico", "repo": "https://github.com/pinobatch/libbet",
        "commit": "1232e71dc1ac852786ad9825316e19d2b341bc4a", "licenca": "zlib", "arquivo_licenca": "LICENSE",
        "marca_licenca": "zlib License", "autor": "Damian Yerrick (PinoBatch)", "sistema": "gb", "plataforma_nome": "Game Boy",
        "categoria": "puzzle", "cor": "#84cc16", "proporcao": "quadrado", "motivo": "cartucho",
        "arquivos": (("libbet.gb", "libbet.gb"),), "entrada": "libbet.gb", "fonte_junto": True,
        "compilar": "make (RGBDS 1.0.4, Python 3 com Pillow)",
        "chamada": "Role pelo piso e pinte quase tudo antes de sair.",
        "descricao": "Libbet rola pelo piso de um porão misterioso: cubra 90% das casas sem passar duas vezes no mesmo lugar e role até a saída. Quebra-cabeça de Game Boy.",
        "comandos": "Direcional rola; A com o direcional pula. No celular, o controle aparece na tela; controle de Xbox também serve.",
        "acoes": "A: Pular (com o direcional)",
    },
    {
        "slug": "ucity", "nome": "µCity", "repo": "https://github.com/AntonioND/ucity",
        "commit": "71fb08e7ca53fe4228e66316968d9c6bea3439ba", "licenca": "GPL-3.0 (código) e CC BY-SA 4.0 (artes)",
        "arquivo_licenca": "gpl-3.0.txt", "marca_licenca": "GNU GENERAL PUBLIC LICENSE", "autor": "Antonio Niño Díaz",
        "sistema": "gb", "plataforma_nome": "Game Boy Color", "categoria": "estrategia", "cor": "#0d9488", "proporcao": "quadrado",
        "motivo": "cartucho", "arquivos": (("ucity.gbc", "ucity.gbc"),), "entrada": "ucity.gbc", "fonte_junto": True,
        "compilar": "make (RGBDS 1.0.4)",
        "chamada": "Construa e cuide da sua própria cidade.",
        "descricao": "Um simulador de cidade completo no Game Boy Color: zonas, ruas, energia, escolas e impostos. Faça a cidade crescer sem deixar faltar nada.",
        "comandos": "Direcional move o cursor; A constrói/escolhe; B volta; Start abre o menu. No celular, o controle aparece na tela.",
        "acoes": "A: Construir / escolher\nB: Voltar\nStart: Menu",
    },
)
CATALOGO = CATALOGO + TERCEIRA_LEVA_CATALOGO
#: Os slugs das ROMs (a migração 0235 cadastra estes).
TERCEIRA_LEVA = tuple(j["slug"] for j in TERCEIRA_LEVA_CATALOGO)
#: As extensões de ROM que a pasta guarda e o site entrega ao emulador.
ROMS = (".nes", ".gb", ".gbc")

#: Os slugs da primeira leva (a migração 0232 cadastra estes).
PRIMEIRA_LEVA = tuple(j["slug"] for j in CATALOGO[:7])

#: O que sai das páginas dos jogos: anúncio e estatística de outros sites (o portal tem os seus).
_SCRIPT_EXTERNO = re.compile(r"<script\b[^>]*\bsrc=[\"']https?://[^\"']*[\"'][^>]*>\s*</script>", re.I)
_SCRIPT_RASTREIO = re.compile(r"<script\b[^>]*>(?:(?!</script>).)*?(?:gtag\(|adsbygoogle|google-analytics|googletagmanager)(?:(?!</script>).)*?</script>", re.I | re.S)
_INS_ANUNCIO = re.compile(r"<ins\b[^>]*adsbygoogle[^>]*>.*?</ins>", re.I | re.S)
#: A folha de estilo, a fonte e o "preconnect" de outros sites (o Google Fonts do autor...).
_LINK_EXTERNO = re.compile(r"<link\b(?=[^>]*\brel=[\"']?(?:stylesheet|preconnect|dns-prefetch|preload|prefetch))"
                           r"(?=[^>]*\bhref=[\"'](?:https?:)?//)[^>]*>", re.I)


def limpar_pagina(html: str) -> str:
    """Tira de um .html do jogo os scripts de fora (anúncio, estatística, CDN) -- o jogo usa a cópia local."""
    html = _SCRIPT_EXTERNO.sub("", html)
    html = _SCRIPT_RASTREIO.sub("", html)
    html = _LINK_EXTERNO.sub("", html)
    return _INS_ANUNCIO.sub("", html)


def por_slug(slug):
    return next((j for j in CATALOGO if j["slug"] == slug), None)


def dados_da_capa(dados) -> dict:
    """O jogo livre para a capa ilustrada (core/capas_geradas.py): o gênero, o console e o selo da licença."""
    return {"nome": dados["nome"], "slug": dados["slug"], "categoria": dados.get("categoria", ""),
            "sistema": dados.get("sistema", ""), "cor": dados.get("cor", ""), "semente": 0,
            "licenca": dados["licenca"].split(" ")[0], "plataforma_nome": dados.get("plataforma_nome", ""),
            "variante": capas_geradas.VARIANTE_DO_MOTIVO.get(dados.get("motivo", ""), "")}


def capa(dados) -> bytes:
    """A capa do jogo livre: a ilustrada da casa, com o selo "JOGO LIVRE · <licença>" (seção 166)."""
    return capas_geradas.capa(dados_da_capa(dados))


# ---------------------------------------------------------------- a pasta do repositório

def _tipos():
    from .jogos_web import TIPOS

    return TIPOS


def _casa(caminho, padroes):
    return any(fnmatch.fnmatch(caminho, p) or caminho.startswith(p.rstrip("*")) and p.endswith("/*") for p in padroes)


def selecionar(dados, raiz: Path):
    """Os arquivos do jogo no clone do repositório oficial: [(caminho, bytes)], limpos e ajustados.

    Só os tipos de jogo de navegador (os mesmos dos APKs, core/jogos_web.TIPOS),
    sem o que `excluir` e SEMPRE_FORA tiram (a não ser o que `incluir` traz de
    volta), sem links simbólicos nem arquivos escondidos. As páginas perdem o
    anúncio e a estatística do autor; os `ajustes` trocam trechos do código
    (cada troca TEM de achar o trecho: se o autor mudou o arquivo, para).
    """
    from .jogos_web import ARQUIVO_MAXIMO

    tipos = _tipos()
    arquivos = {}
    if dados.get("arquivos"):
        # o jogo montado com peças do repositório (o motor e o código de um exemplo do LittleJS...)
        for destino, origem in dados["arquivos"]:
            arquivos[destino] = (raiz / origem).read_bytes()
    else:
        base = raiz / dados["subpasta"] if dados.get("subpasta") else raiz
        for caminho in sorted(base.rglob("*")):
            relativo = caminho.relative_to(base).as_posix()
            if relativo.startswith(".") or "/." in relativo or not caminho.is_file() or caminho.is_symlink():
                continue
            if caminho.suffix.lower() not in tipos or caminho.stat().st_size > ARQUIVO_MAXIMO:
                continue
            if dados.get("so") and not _casa(relativo, dados["so"]):
                continue  # o repositório tem vários jogos: só as pastas deste
            fora = _casa(relativo, SEMPRE_FORA + tuple(dados.get("excluir", ())))
            if fora and not _casa(relativo, dados.get("incluir", ())):
                continue
            arquivos[relativo] = caminho.read_bytes()
    for destino, texto in dados.get("criar", ()):
        arquivos[destino] = texto.encode("utf-8")  # a página de entrada nossa (o jogo montado)
    for nome in dados.get("comum", ()):
        arquivos[nome] = (PASTA / "_comum" / nome).read_bytes()  # código nosso (os botões na tela)
    # os ajustes vêm ANTES da limpeza: trocam a biblioteca do CDN pela cópia local, ou tiram só o
    # trecho da estatística de um <script> que também carrega o jogo (a limpeza levaria o bloco todo)
    for arquivo, antes, depois, _porque in dados.get("ajustes", ()):
        texto = arquivos[arquivo].decode("utf-8")
        if antes not in texto:
            raise ValueError(f"{dados['slug']}: o ajuste de {arquivo} não achou o trecho (o autor mudou o arquivo?)")
        arquivos[arquivo] = texto.replace(antes, depois).encode("utf-8")
    for caminho in list(arquivos):
        if caminho.lower().endswith((".html", ".htm")):
            arquivos[caminho] = limpar_pagina(arquivos[caminho].decode("utf-8", errors="replace")).encode("utf-8")
    entrada = dados.get("entrada", "index.html")
    if entrada not in arquivos:
        raise ValueError(f"{dados['slug']}: falta o {entrada}")
    total = sum(len(v) for v in arquivos.values())
    if total > TAMANHO_MAXIMO:
        raise ValueError(f"{dados['slug']}: {total // 1024} KB passa do teto de {TAMANHO_MAXIMO // 1024} KB por jogo")
    return sorted(arquivos.items())


def credito(dados) -> str:
    """O CREDITO.txt da pasta do jogo: quem fez, a licença, a fonte e o que a Lazer & Sport mudou."""
    linhas = [
        f"{dados['nome']}",
        "",
        f"Autor: {dados['autor']}",
        f"Licença: {dados['licenca']} (o texto está em {dados['arquivo_licenca'].rsplit('/', 1)[-1]}, nesta pasta)",
        f"Código-fonte oficial: {dados['repo']}",
        f"Versão (commit): {dados['commit']}",
        "",
        "Copiado do repositório oficial pela Lazer & Sport para rodar no portal de jogos",
        "(https://www.lazersport.com.br/jogos/). O código-fonte desta versão é esta",
        "pasta e o repositório oficial acima.",
        "",
        "O que a Lazer & Sport mudou:",
        "  * só os arquivos que o jogo usa no navegador vieram (sem testes, capturas e",
        "    arquivos de desenvolvimento);",
        "  * as páginas perderam os scripts de outros sites (estatística, anúncio e",
        "    bibliotecas de CDN: o jogo usa a cópia local);",
    ]
    if dados.get("compilar"):
        linhas[-4:] = [
            f"  * a ROM ({dados['entrada']}) foi COMPILADA pela Lazer & Sport a partir do código-fonte",
            f"    oficial deste commit, sem mudar nada: {dados['compilar']};",
            f"  * o código-fonte completo deste commit está nesta pasta ({nome_da_fonte(dados)});",
        ]
    for arquivo, _antes, _depois, porque in dados.get("ajustes", ()):
        linhas.append(f"  * {arquivo}: {porque};")
    for destino, _texto in dados.get("criar", ()):
        linhas.append(f"  * {destino}: página de entrada escrita pela Lazer & Sport (carrega o motor e o jogo);")
    for nome in dados.get("comum", ()):
        linhas.append(f"  * {nome}: botões na tela para o celular, escritos pela Lazer & Sport;")
    for destino, _origem, porque in dados.get("terceiros", ()):
        linhas.append(f"  * {destino}: {porque};")
    linhas[-1] = linhas[-1].rstrip(";") + "."
    return "\n".join(linhas) + "\n"


def origem_de_terceiro(origem: str, npm: Path) -> Path:
    """"npm:<pacote>@<versão>/<caminho>" -> o arquivo no pacote do npm já aberto em `npm/<pacote>-<versão>/package/`."""
    if not origem.startswith("npm:"):
        raise ValueError(f"origem de terceiro desconhecida: {origem}")
    pacote, _, caminho = origem[4:].partition("/")
    nome, _, versao = pacote.rpartition("@")
    return npm / f"{nome.replace('/', '-')}-{versao}" / "package" / caminho


def escrever_na_pasta(dados, raiz: Path, pasta: Path = PASTA, raiz_licenca: Path | None = None, npm: Path | None = None):
    """Grava o jogo em `pasta/<slug>/` (a licença original, o CREDITO.txt e os arquivos). (quantos, bytes)

    `raiz_licenca`: onde está o arquivo de licença (o ramo principal, quando o jogo
    vem do ramo publicado "gh-pages", que não traz a licença). `npm`: a pasta com os
    pacotes do npm abertos (as bibliotecas de terceiros que o jogo pedia de um CDN).
    """
    import shutil

    arquivos = selecionar(dados, raiz)
    destino = pasta / dados["slug"]
    if destino.exists():
        shutil.rmtree(destino)
    destino.mkdir(parents=True)
    for caminho, conteudo in arquivos:
        alvo = destino / caminho
        alvo.parent.mkdir(parents=True, exist_ok=True)
        alvo.write_bytes(conteudo)
    for destino_terceiro, origem, _porque in dados.get("terceiros", ()):
        alvo = destino / destino_terceiro
        alvo.parent.mkdir(parents=True, exist_ok=True)
        alvo.write_bytes(origem_de_terceiro(origem, npm).read_bytes())
    licenca = (raiz_licenca or raiz) / dados["arquivo_licenca"]
    (destino / licenca.name).write_bytes(licenca.read_bytes())
    for extra in dados.get("licencas_extras", ()):  # os avisos de terceiros que o próprio repositório traz
        (destino / Path(extra).name).write_bytes(((raiz_licenca or raiz) / extra).read_bytes())
    if dados.get("fonte_junto"):
        (destino / nome_da_fonte(dados)).write_bytes(_fonte_comprimida(raiz, dados["commit"]))
    (destino / "CREDITO.txt").write_text(credito(dados), encoding="utf-8")
    return len(arquivos), sum(len(c) for _, c in arquivos)


def nome_da_fonte(dados) -> str:
    return f"codigo-fonte-{dados['commit'][:12]}.tar.xz"


def _fonte_comprimida(raiz: Path, commit: str) -> bytes:
    """O código-fonte do commit fixado (git archive), comprimido: o que a GPL pede ao lado da ROM."""
    import lzma
    import subprocess

    tar = subprocess.run(["git", "archive", "--format=tar", commit], cwd=raiz, capture_output=True, check=True, timeout=300).stdout
    return lzma.compress(tar, preset=9 | lzma.PRESET_EXTREME)


def arquivos_da_pasta(slug, pasta: Path = PASTA):
    """[(caminho, Path)] do que o site serve de um jogo (os tipos de jogo de navegador)."""
    raiz = pasta / slug
    if not raiz.is_dir():
        return []
    tipos = _tipos()
    return [(p.relative_to(raiz).as_posix(), p) for p in sorted(raiz.rglob("*"))
            if p.is_file() and not p.is_symlink() and (p.suffix.lower() in tipos or p.suffix.lower() in ROMS)
            and p.name != "CREDITO.txt"]


def versao_da_pasta(slug, pasta: Path = PASTA) -> str:
    """O resumo dos arquivos do jogo (12 letras): mudou um arquivo, muda a versão (e o endereço)."""
    resumo = hashlib.sha256()
    for caminho, arquivo in arquivos_da_pasta(slug, pasta):
        resumo.update(caminho.encode() + b"\0" + hashlib.sha256(arquivo.read_bytes()).digest())
    return resumo.hexdigest()[:12]


def atualizar_manifesto(pasta: Path = PASTA):
    """Grava `manifesto.json`: a versão, quantos arquivos e o tamanho de cada jogo da pasta."""
    dados = {}
    for jogo in CATALOGO:
        arquivos = arquivos_da_pasta(jogo["slug"], pasta)
        if arquivos:
            dados[jogo["slug"]] = {"versao": versao_da_pasta(jogo["slug"], pasta), "arquivos": len(arquivos),
                                   "tamanho": sum(p.stat().st_size for _, p in arquivos), "commit": jogo["commit"]}
    (pasta / "manifesto.json").write_text(json.dumps(dados, indent=1, sort_keys=True) + "\n", encoding="utf-8")
    _MANIFESTOS.clear()
    return dados


_MANIFESTOS: dict = {}


def manifesto(pasta: Path = PASTA) -> dict:
    """O manifesto.json (lido uma vez por processo; {} se não existe)."""
    chave = str(pasta)
    if chave not in _MANIFESTOS:
        try:
            _MANIFESTOS[chave] = json.loads((pasta / "manifesto.json").read_text(encoding="utf-8"))
        except (OSError, ValueError):
            _MANIFESTOS[chave] = {}
    return _MANIFESTOS[chave]


def arquivo_servido(slug: str, caminho: str, pasta: Path = PASTA):
    """O arquivo `caminho` do jogo `slug` na pasta, ou None (fora da pasta, tipo que não é de jogo, não existe)."""
    from .jogos_web import PacoteInvalido, _caminho_seguro

    try:
        caminho = _caminho_seguro(caminho)
    except PacoteInvalido:
        return None
    if posixpath.splitext(caminho)[1].lower() not in _tipos() or posixpath.basename(caminho) == "CREDITO.txt":
        return None
    raiz = (pasta / slug).resolve()
    alvo = (raiz / caminho).resolve()
    if raiz not in alvo.parents or not alvo.is_file():
        return None
    return alvo


# ---------------------------------------------------------------- o cadastro no banco

def _capa_antiga_nossa(jogo, slug) -> bool:
    """A capa do campo `capa` feita por nós (a da seção 163, ou a da importação antiga). A enviada pela equipe, não."""
    return capas_geradas.capa_e_nossa(getattr(jogo.capa, "name", "") or "", slug, livre=True)


def chave_da_rom(dados, versao) -> str:
    """Onde o emulador acha a ROM (ArquivoEmulador.chave): "livre:<slug>/<versão>/<arquivo>"."""
    return f"{PREFIXO_DA_ROM}{dados['slug']}/{versao}/{dados['entrada']}"


#: A chave do ArquivoEmulador que aponta para a pasta do repositório (e não para o balde).
PREFIXO_DA_ROM = "livre:"


def _garantir_rom(Jogo, jogo, dados, info) -> bool:
    """O ArquivoEmulador da ROM, apontando para a pasta na versão do manifesto. True se mudou algo."""
    Arquivo = Jogo._meta.apps.get_model("core", "ArquivoEmulador")
    chave = chave_da_rom(dados, info["versao"])
    rom = PASTA / dados["slug"] / dados["entrada"]
    tamanho = rom.stat().st_size if rom.is_file() else 0
    atual = Arquivo.objects.filter(jogo_id=jogo.pk, nome=dados["entrada"]).first()
    if atual is None:
        Arquivo.objects.create(jogo_id=jogo.pk, nome=dados["entrada"], papel="jogo", tamanho=tamanho, lote="livre", chave=chave)
        return True
    if atual.chave.startswith(PREFIXO_DA_ROM) and (atual.chave != chave or atual.tamanho != tamanho):
        Arquivo.objects.filter(pk=atual.pk).update(chave=chave, tamanho=tamanho)
        return True
    return False


def rom_servida(slug: str, versao: str, nome: str, pasta: Path = PASTA):
    """O arquivo da ROM livre, só na versão do manifesto e só com extensão de ROM; ou None."""
    dados = por_slug(slug)
    if not dados or dados.get("entrada") != nome or posixpath.splitext(nome)[1].lower() not in ROMS:
        return None
    if manifesto(pasta).get(slug, {}).get("versao") != versao:
        return None
    alvo = pasta / slug / nome
    return alvo if alvo.is_file() and not alvo.is_symlink() else None


def garantir(Jogo, slugs=None, criar=False, avisar=None, pasta: Path = PASTA):
    """Os jogos livres no banco, conferidos: cadastra (com `criar`), põe na versão da pasta e retira a capa antiga.

    Pode rodar quantas vezes for (a migração de dados, a subida do servidor, o
    comando): o que já está certo só é conferido. `Jogo` é o modelo (o da
    migração ou o de verdade). Não mexe no que a equipe mudou no painel: o
    nome, a descrição, a visibilidade, o "ativo" e a capa enviada continuam
    como estão. Jogo apagado no painel só volta se uma migração nova pedir
    (`criar` só na migração). Devolve a lista do que fez.
    """
    from django.db import transaction
    from django.utils import timezone

    avisar = avisar or (lambda texto: None)
    dados_da_pasta = manifesto(pasta)
    escolhidos = [j for j in CATALOGO if (slugs is None or j["slug"] in slugs) and j["slug"] in dados_da_pasta]
    existentes = {j.slug: j for j in Jogo.objects.filter(slug__in=[j["slug"] for j in escolhidos])}
    feito = []
    for dados in escolhidos:
        slug, info = dados["slug"], dados_da_pasta[dados["slug"]]
        credito_ = {"licenca": dados["licenca"][:60], "autor": dados["autor"][:160], "fonte_url": dados["repo"],
                    "fonte_commit": dados["commit"]}
        if dados.get("sistema"):  # a ROM: roda pelo emulador do site, sem nada de jogo web
            web = {"sistema": dados["sistema"], "acoes": dados.get("acoes", ""), **credito_,
                   "emulador_resumo": f"{dados['entrada']} (jogo livre, da pasta do repositório)"[:200]}
        else:
            web = {"web_versao": info["versao"], "web_entrada": dados.get("entrada", "index.html"), "web_origem": ORIGEM,
                   "web_tamanho": info["tamanho"], **credito_}
        jogo = existentes.get(slug)
        if jogo is None:
            if not criar:
                continue
            jogo = Jogo(slug=slug, nome=dados["nome"], chamada=dados["chamada"], descricao=dados["descricao"],
                        comandos=dados["comandos"], cor=dados["cor"], categoria=dados["categoria"],
                        proporcao=dados["proporcao"], ativo=True, particular=False, ordem=200,
                        # a "declaração" do jogo livre é a licença conferida no repositório do autor
                        declaracao_direitos_em=timezone.now(), **web)
            jogo.save()
            feito.append(f"{slug}: cadastrado")
        elif dados.get("sistema"):
            if jogo.sistema == dados["sistema"] and jogo.fonte_url == dados["repo"]:
                mudou = {campo: valor for campo, valor in credito_.items() if getattr(jogo, campo) != valor}
                if mudou:
                    Jogo.objects.filter(pk=jogo.pk).update(**mudou)
        elif jogo.web_origem in ("", ORIGEM, "livre") and not jogo.endereco and not jogo.arquivo_html:
            # o jogo livre (o desta pasta, ou o da importação antiga pelo banco): na versão da pasta
            mudou = {campo: valor for campo, valor in web.items() if getattr(jogo, campo) != valor}
            if mudou:
                Jogo.objects.filter(pk=jogo.pk).update(**mudou)
                for campo, valor in mudou.items():
                    setattr(jogo, campo, valor)
                feito.append(f"{slug}: versão {info['versao']}")
        if dados.get("sistema") and jogo.sistema == dados["sistema"] and jogo.fonte_url == dados["repo"]:
            if _garantir_rom(Jogo, jogo, dados, info):
                feito.append(f"{slug}: ROM {info['versao']}")
        # A CAPA (seção 166): a ilustrada da casa (JogoCadastrado.capa_gerada), desenhada quando falta --
        # pelo cartão do portal ou logo depois da subida (gunicorn.conf.py). A antiga, desenhada aqui no
        # campo da capa ENVIADA (seção 163), sai: aquele campo fica só para a capa que a equipe envia.
        if _capa_antiga_nossa(jogo, slug):
            antiga = jogo.capa.name
            try:
                with transaction.atomic():
                    Jogo.objects.filter(pk=jogo.pk).update(capa="")
                feito.append(f"{slug}: capa antiga retirada")
            except Exception as erro:  # noqa: BLE001 -- a antiga não aparece mais; a próxima subida tenta de novo
                avisar(f"{slug}: a capa antiga não foi retirada ({erro!r})")
            else:
                try:
                    jogo.capa.storage.delete(antiga)
                except Exception:  # noqa: BLE001 -- o arquivo que sobrou não aparece em lugar nenhum
                    pass
    if feito:
        try:  # o catálogo do portal guardado neste processo (o da subida nasce vazio; o do comando, não)
            from .home_cache import invalidate_public_catalog_caches

            invalidate_public_catalog_caches()
        except Exception:  # noqa: BLE001 -- o cache se renova sozinho
            pass
    for linha in feito:
        avisar(linha)
    return feito
