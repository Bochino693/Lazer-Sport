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

from . import capas_jogos_livres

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
#: `motivo` é o desenho da capa (core/capas_jogos_livres.py); `excluir`, o que não vai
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


def capa(dados) -> bytes:
    """A capa nossa, desenhada por código (core/capas_jogos_livres.py)."""
    return capas_jogos_livres.capa(dados)


def nome_da_capa(dados) -> str:
    """O nome do arquivo da capa: muda quando o desenho muda (e a capa é refeita)."""
    return f"livre-{dados['slug']}-{capas_jogos_livres.assinatura(dados)}.webp"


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
    base = raiz / dados.get("subpasta", "") if dados.get("subpasta") else raiz
    arquivos = {}
    for caminho in sorted(base.rglob("*")):
        relativo = caminho.relative_to(base).as_posix()
        if relativo.startswith(".") or "/." in relativo or not caminho.is_file() or caminho.is_symlink():
            continue
        if caminho.suffix.lower() not in tipos or caminho.stat().st_size > ARQUIVO_MAXIMO:
            continue
        fora = _casa(relativo, SEMPRE_FORA + tuple(dados.get("excluir", ())))
        if fora and not _casa(relativo, dados.get("incluir", ())):
            continue
        conteudo = caminho.read_bytes()
        if relativo.lower().endswith((".html", ".htm")):
            conteudo = limpar_pagina(conteudo.decode("utf-8", errors="replace")).encode("utf-8")
        arquivos[relativo] = conteudo
    for arquivo, antes, depois, _porque in dados.get("ajustes", ()):
        texto = arquivos[arquivo].decode("utf-8")
        if antes not in texto:
            raise ValueError(f"{dados['slug']}: o ajuste de {arquivo} não achou o trecho (o autor mudou o arquivo?)")
        arquivos[arquivo] = texto.replace(antes, depois).encode("utf-8")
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
    for arquivo, _antes, _depois, porque in dados.get("ajustes", ()):
        linhas.append(f"  * {arquivo}: {porque};")
    for destino, _origem, porque in dados.get("terceiros", ()):
        linhas.append(f"  * {destino}: {porque};")
    linhas[-1] = linhas[-1].rstrip(";") + "."
    return "\n".join(linhas) + "\n"


def escrever_na_pasta(dados, raiz: Path, pasta: Path = PASTA):
    """Grava o jogo em `pasta/<slug>/` (a licença original, o CREDITO.txt e os arquivos). (quantos, bytes)"""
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
        alvo.write_bytes(Path(origem).read_bytes())
    licenca = raiz / dados["arquivo_licenca"]
    (destino / licenca.name).write_bytes(licenca.read_bytes())
    (destino / "CREDITO.txt").write_text(credito(dados), encoding="utf-8")
    return len(arquivos), sum(len(c) for _, c in arquivos)


def arquivos_da_pasta(slug, pasta: Path = PASTA):
    """[(caminho, Path)] do que o site serve de um jogo (os tipos de jogo de navegador)."""
    raiz = pasta / slug
    if not raiz.is_dir():
        return []
    tipos = _tipos()
    return [(p.relative_to(raiz).as_posix(), p) for p in sorted(raiz.rglob("*"))
            if p.is_file() and not p.is_symlink() and p.suffix.lower() in tipos and p.name != "CREDITO.txt"]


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

def _capa_e_nossa(jogo, slug) -> bool:
    """A capa vazia ou feita por nós (esta, ou a da importação antiga): pode ser refeita. A enviada pela equipe, não."""
    nome = posixpath.basename(getattr(jogo.capa, "name", "") or "")
    return not nome or nome.startswith(f"livre-{slug}-") or nome.startswith(f"{slug}.") or nome.startswith(f"{slug}_")


def garantir(Jogo, slugs=None, criar=False, avisar=None, pasta: Path = PASTA):
    """Os jogos livres no banco, conferidos: cadastra (com `criar`), põe na versão da pasta e faz a capa.

    Pode rodar quantas vezes for (a migração de dados, a subida do servidor, o
    comando): o que já está certo só é conferido. `Jogo` é o modelo (o da
    migração ou o de verdade). Não mexe no que a equipe mudou no painel: o
    nome, a descrição, a visibilidade, o "ativo" e a capa enviada continuam
    como estão. Jogo apagado no painel só volta se uma migração nova pedir
    (`criar` só na migração). Devolve a lista do que fez.
    """
    from django.core.files.base import ContentFile
    from django.db import transaction
    from django.utils import timezone

    avisar = avisar or (lambda texto: None)
    dados_da_pasta = manifesto(pasta)
    escolhidos = [j for j in CATALOGO if (slugs is None or j["slug"] in slugs) and j["slug"] in dados_da_pasta]
    existentes = {j.slug: j for j in Jogo.objects.filter(slug__in=[j["slug"] for j in escolhidos])}
    feito = []
    for dados in escolhidos:
        slug, info = dados["slug"], dados_da_pasta[dados["slug"]]
        web = {"web_versao": info["versao"], "web_entrada": dados.get("entrada", "index.html"), "web_origem": ORIGEM,
               "web_tamanho": info["tamanho"], "licenca": dados["licenca"][:60], "autor": dados["autor"][:160],
               "fonte_url": dados["repo"], "fonte_commit": dados["commit"]}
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
        elif jogo.web_origem in ("", ORIGEM, "livre") and not jogo.endereco and not jogo.arquivo_html:
            # o jogo livre (o desta pasta, ou o da importação antiga pelo banco): na versão da pasta
            mudou = {campo: valor for campo, valor in web.items() if getattr(jogo, campo) != valor}
            if mudou:
                Jogo.objects.filter(pk=jogo.pk).update(**mudou)
                for campo, valor in mudou.items():
                    setattr(jogo, campo, valor)
                feito.append(f"{slug}: versão {info['versao']}")
        nome_capa = nome_da_capa(dados)
        if _capa_e_nossa(jogo, slug) and not posixpath.basename(jogo.capa.name or "").startswith(nome_capa[:-5]):
            try:
                with transaction.atomic():
                    jogo.capa.save(nome_capa, ContentFile(capa(dados)), save=False)
                    Jogo.objects.filter(pk=jogo.pk).update(capa=jogo.capa.name)
                feito.append(f"{slug}: capa")
            except Exception as erro:  # noqa: BLE001 -- sem a capa, o cartão mostra a arte de reserva; a próxima subida tenta de novo
                avisar(f"{slug}: a capa não foi guardada ({erro!r})")
    if feito:
        try:  # o catálogo do portal guardado neste processo (o da subida nasce vazio; o do comando, não)
            from .home_cache import invalidate_public_catalog_caches

            invalidate_public_catalog_caches()
        except Exception:  # noqa: BLE001 -- o cache se renova sozinho
            pass
    for linha in feito:
        avisar(linha)
    return feito
