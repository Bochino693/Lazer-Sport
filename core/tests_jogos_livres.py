"""OS JOGOS LIVRES (LEIA-ME-V10, seções 157 e 163): a curadoria, a pasta do repositório, o cadastro sozinho."""

import json
import re
import shutil
import subprocess
import tempfile
from io import BytesIO
from pathlib import Path
from unittest import mock

from django.contrib.auth import get_user_model
from django.core.cache import cache
from django.core.management import call_command
from django.test import TestCase

from . import fichas, jogos_livres, jogos_web
from .models import FichaJogo, JogoCadastrado

#: Nomes de marcas de terceiros que não podem aparecer em jogo da curadoria.
MARCAS = ("mario", "sonic", "pac-man", "pacman", "flappy", "angry", "subway", "tetris", "zelda", "pokemon", "minecraft",
          "outrun", "breakout", "space invaders", "asteroids", "kaboom", "drive mad", "bubble shooter", "connect four",
          "lig 4", "othello", "minesweeper", "sokoban", "candy crush", "bejeweled")
#: As licenças que deixam publicar num site comercial.
LICENCAS = r"^(MIT|GPL-[23]\.0|MPL-2\.0|Unlicense|zlib|BSD|Apache-2\.0|WTFPL|CC0)"


class CuradoriaTests(TestCase):
    def test_cada_jogo_tem_licenca_fonte_oficial_commit_e_credito(self):
        slugs = set()
        for jogo in jogos_livres.CATALOGO:
            with self.subTest(jogo=jogo["slug"]):
                self.assertNotIn(jogo["slug"], slugs)
                slugs.add(jogo["slug"])
                self.assertRegex(jogo["commit"], r"^[0-9a-f]{40}$")
                self.assertTrue(jogo["repo"].startswith("https://github.com/"))
                for campo in ("licenca", "arquivo_licenca", "marca_licenca", "autor", "descricao", "comandos", "categoria", "chamada"):
                    self.assertTrue(jogo[campo], campo)
                self.assertRegex(jogo["licenca"], LICENCAS)
                nome = (jogo["nome"] + " " + jogo["slug"]).lower()
                self.assertFalse([m for m in MARCAS if m in nome], "marca de terceiro no nome")
                self.assertIn(jogo["categoria"], dict(JogoCadastrado.CATEGORIAS))
                self.assertIn(jogo["proporcao"], dict(JogoCadastrado.PROPORCOES))
                self.assertLessEqual(len(jogo["licenca"]), 60)

    def test_limpar_tira_anuncio_e_estatistica_de_outros_sites(self):
        html = ('<head><script src="https://ajax.googleapis.com/jquery.js"></script><script src="lib/jquery.js"></script>'
                '<script async src="https://www.googletagmanager.com/gtag/js?id=G-X"></script>'
                "<script>window.dataLayer=[];function gtag(){};gtag('config','G-X');</script></head>"
                '<body><ins class="adsbygoogle" data-ad-client="ca-pub-1"></ins><script>var jogo=1;</script></body>')
        limpo = jogos_livres.limpar_pagina(html)
        self.assertNotIn("googleapis", limpo)
        self.assertNotIn("gtag", limpo)
        self.assertNotIn("adsbygoogle", limpo)
        self.assertIn('src="lib/jquery.js"', limpo)
        self.assertIn("var jogo=1;", limpo)

    def test_a_capa_e_nossa_quadrada_leve_e_muda_com_o_desenho(self):
        from PIL import Image

        dados = jogos_livres.CATALOGO[0]
        bruta = jogos_livres.capa(dados)
        imagem = Image.open(BytesIO(bruta))
        self.assertEqual((imagem.size, imagem.format), ((600, 600), "WEBP"))
        self.assertLess(len(bruta), 80 * 1024)  # o portal continua leve
        outra = dict(dados, cor="#123456")
        self.assertNotEqual(jogos_livres.nome_da_capa(dados), jogos_livres.nome_da_capa(outra))


class PastaDoRepositorioTests(TestCase):
    """Os arquivos dos jogos moram no repositório: conferidos aqui, sem rede."""

    def test_cada_jogo_tem_a_pasta_a_licenca_o_credito_e_o_manifesto_em_dia(self):
        manifesto = json.loads((jogos_livres.PASTA / "manifesto.json").read_text())
        total = 0
        for dados in jogos_livres.CATALOGO:
            with self.subTest(jogo=dados["slug"]):
                pasta = jogos_livres.PASTA / dados["slug"]
                licenca = pasta / Path(dados["arquivo_licenca"]).name
                self.assertTrue(licenca.is_file(), "a licença original vai junto (GPL/MPL pedem)")
                self.assertIn(dados["marca_licenca"], licenca.read_text(errors="replace"))
                credito = (pasta / "CREDITO.txt").read_text()
                for trecho in (dados["autor"], dados["repo"], dados["commit"], dados["licenca"]):
                    self.assertIn(trecho, credito)
                self.assertTrue((pasta / dados.get("entrada", "index.html")).is_file())
                # a pasta mudou e o manifesto não? A versão (o endereço) ficaria velha no cache
                self.assertEqual(manifesto[dados["slug"]]["versao"], jogos_livres.versao_da_pasta(dados["slug"]))
                self.assertEqual(manifesto[dados["slug"]]["commit"], dados["commit"])
                tamanho = sum(p.stat().st_size for p in pasta.rglob("*") if p.is_file())
                self.assertLessEqual(tamanho, jogos_livres.TAMANHO_MAXIMO + 64 * 1024)
                total += tamanho
        self.assertEqual(set(manifesto), {j["slug"] for j in jogos_livres.CATALOGO})
        self.assertLess(total, 60 * 1024 * 1024)  # o repositório não engorda além do razoável

    def test_as_paginas_nao_falam_com_outros_sites(self):
        externo = re.compile(r"<script\b[^>]*\bsrc=[\"']https?://|adsbygoogle|googletagmanager|google-analytics\.com/", re.I)
        for dados in jogos_livres.CATALOGO:
            for pagina in (jogos_livres.PASTA / dados["slug"]).rglob("*.htm*"):
                with self.subTest(pagina=str(pagina.relative_to(jogos_livres.PASTA))):
                    self.assertIsNone(externo.search(pagina.read_text(errors="replace")))

    def test_arquivo_servido_nao_sai_da_pasta(self):
        self.assertIsNotNone(jogos_livres.arquivo_servido("hextris", "index.html"))
        for caminho in ("../manifesto.json", "../../core/models.py", "/etc/passwd", "CREDITO.txt", "LICENSE.md",
                        "nada.js", "js\\main.js"):
            with self.subTest(caminho=caminho):
                self.assertIsNone(jogos_livres.arquivo_servido("hextris", caminho))
        self.assertIsNone(jogos_livres.arquivo_servido("nao-existe", "index.html"))


def rodar_a_migracao():
    """A migração 0232, como roda na publicação (na suíte ela fica desligada: JOGOS_LIVRES_NA_MIGRACAO)."""
    from importlib import import_module

    from django.apps import apps
    from django.test import override_settings

    with override_settings(JOGOS_LIVRES_NA_MIGRACAO=True):
        import_module("core.migrations.0232_jogos_livres_no_repositorio").cadastrar(apps, None)


class CadastroSozinhoTests(TestCase):
    """A migração 0232 cadastra os jogos, como faz na publicação."""

    def setUp(self):
        rodar_a_migracao()

    def test_os_sete_entram_publicados_com_capa_credito_e_versao_da_pasta(self):
        manifesto = jogos_livres.manifesto()
        for slug in jogos_livres.PRIMEIRA_LEVA:
            with self.subTest(jogo=slug):
                jogo = JogoCadastrado.objects.get(slug=slug)
                dados = jogos_livres.por_slug(slug)
                self.assertTrue(jogo.ativo)
                self.assertFalse(jogo.particular)
                self.assertIsNotNone(jogo.declaracao_direitos_em)
                self.assertEqual((jogo.web_origem, jogo.web_versao), (jogos_livres.ORIGEM, manifesto[slug]["versao"]))
                self.assertEqual((jogo.licenca, jogo.autor, jogo.fonte_url, jogo.fonte_commit),
                                 (dados["licenca"], dados["autor"], dados["repo"], dados["commit"]))
                self.assertEqual((jogo.descricao, jogo.comandos, jogo.categoria), (dados["descricao"], dados["comandos"], dados["categoria"]))
                self.assertIn(jogos_livres.nome_da_capa(dados)[:-5], jogo.capa.name)
                self.assertTrue(jogo.capa_url)

    def test_rodar_de_novo_nao_duplica_nem_muda_nada(self):
        antes = JogoCadastrado.objects.count()
        self.assertEqual(antes, len(jogos_livres.PRIMEIRA_LEVA))
        rodar_a_migracao()
        self.assertEqual(jogos_livres.garantir(JogoCadastrado, criar=True), [])
        self.assertEqual(JogoCadastrado.objects.count(), antes)

    def test_sem_a_migracao_ligada_nada_e_cadastrado(self):
        from importlib import import_module

        from django.apps import apps

        JogoCadastrado.objects.all().delete()
        import_module("core.migrations.0232_jogos_livres_no_repositorio").cadastrar(apps, None)
        self.assertFalse(JogoCadastrado.objects.exists())

    def test_o_que_a_equipe_mudou_fica_e_o_apagado_nao_volta_na_subida(self):
        JogoCadastrado.objects.filter(slug="hextris").update(nome="Hextris da Casa", particular=True, ativo=False)
        JogoCadastrado.objects.filter(slug="astray").delete()
        jogos_livres.garantir(JogoCadastrado)  # a subida do servidor
        hextris = JogoCadastrado.objects.get(slug="hextris")
        self.assertEqual((hextris.nome, hextris.particular, hextris.ativo), ("Hextris da Casa", True, False))
        self.assertFalse(JogoCadastrado.objects.filter(slug="astray").exists())

    def test_a_pasta_mudou_a_subida_troca_a_versao_e_refaz_a_capa(self):
        JogoCadastrado.objects.filter(slug="jogo-2048").update(web_versao="antiga", capa="banco/jogos/capas/livre-jogo-2048-velha.webp")
        feito = jogos_livres.garantir(JogoCadastrado)
        jogo = JogoCadastrado.objects.get(slug="jogo-2048")
        self.assertEqual(jogo.web_versao, jogos_livres.manifesto()["jogo-2048"]["versao"])
        self.assertIn(jogos_livres.nome_da_capa(jogos_livres.por_slug("jogo-2048"))[:-5], jogo.capa.name)
        self.assertIn("jogo-2048: capa", feito)

    def test_capa_enviada_pela_equipe_e_jogo_trocado_por_apk_ficam(self):
        JogoCadastrado.objects.filter(slug="hextris").update(capa="banco/jogos/capas/foto-da-equipe_abc123.webp",
                                                             web_origem="apk", web_versao="doapk")
        jogos_livres.garantir(JogoCadastrado)
        jogo = JogoCadastrado.objects.get(slug="hextris")
        self.assertEqual((jogo.capa.name, jogo.web_origem, jogo.web_versao),
                         ("banco/jogos/capas/foto-da-equipe_abc123.webp", "apk", "doapk"))

    def test_capa_que_falha_nao_impede_o_cadastro(self):
        JogoCadastrado.objects.filter(slug="radius-raid").delete()
        avisos = []
        with mock.patch.object(jogos_livres, "capa", side_effect=RuntimeError("sem fonte")):
            jogos_livres.garantir(JogoCadastrado, slugs=["radius-raid"], criar=True, avisar=avisos.append)
        jogo = JogoCadastrado.objects.get(slug="radius-raid")
        self.assertFalse(jogo.capa)
        self.assertTrue(any("capa não foi guardada" in a for a in avisos))
        jogos_livres.garantir(JogoCadastrado)  # a próxima subida faz a capa
        self.assertTrue(JogoCadastrado.objects.get(slug="radius-raid").capa)


class JogarTests(TestCase):
    def setUp(self):
        rodar_a_migracao()

    def test_portal_e_pagina_do_jogo_com_capa_e_credito(self):
        portal = self.client.get("/jogos/")
        for nome in ("2048", "Hextris", "Clumsy Bird", "A Dark Room", "Radius Raid", "Astray", "Torre de Blocos"):
            self.assertContains(portal, nome)
        self.assertContains(portal, 'loading="lazy"')
        pagina = self.client.get("/jogos/hextris/")
        self.assertContains(pagina, "Jogo livre de <strong>Logan Engstrom")
        self.assertContains(pagina, "https://github.com/Hextris/hextris")
        self.assertContains(pagina, "GPL-3.0")

    def test_os_arquivos_saem_da_pasta_isolados_e_so_com_o_site(self):
        jogo = JogoCadastrado.objects.get(slug="hextris")
        entrada = self.client.get(jogo.url_para_jogar)
        self.assertEqual(entrada.status_code, 200)
        self.assertIn("sandbox allow-scripts", entrada["Content-Security-Policy"])
        self.assertIn("connect-src 'self'", entrada["Content-Security-Policy"])
        self.assertIn(b"armazenamento na mem", entrada.content)  # o calço do localStorage
        self.assertIn("immutable", entrada["Cache-Control"])
        script = self.client.get(jogo.url_para_jogar.replace("index.html", "js/main.js"))
        self.assertEqual(script.status_code, 200)
        self.assertTrue(script["Content-Type"].startswith("text/javascript"))
        self.assertEqual(script["Access-Control-Allow-Origin"], "*")
        base = jogo.url_para_jogar.rsplit("/", 1)[0]
        for caminho in ("CREDITO.txt", "LICENSE.md", "..%2Fmanifesto.json", "nada.js"):
            with self.subTest(caminho=caminho):
                self.assertEqual(self.client.get(f"{base}/{caminho}").status_code, 404)
        self.assertEqual(self.client.get("/jogos/hextris/web/versao-velha/index.html").status_code, 404)

    def test_jogo_livre_por_ficha_so_abre_com_o_passe(self):
        from . import pontos
        from .models import PontoGanho

        cache.clear()
        jogo = JogoCadastrado.objects.get(slug="astray")
        FichaJogo.objects.create(slug="astray", custo=30, minutos=15)
        fichas.limpar_config()
        self.addCleanup(cache.clear)
        self.assertEqual(self.client.get(jogos_web.url_publica(jogo)).status_code, 404)
        usuario = get_user_model().objects.create_user("jogadora", "j@exemplo.test", "x")
        usuario.perfil.telefone = "(11) 91234-5678"
        usuario.perfil.save(update_fields=["telefone"])
        PontoGanho.objects.create(usuario=usuario, origem=PontoGanho.Origem.AJUSTE, chave="ajuste:100", pontos=100)
        pontos._recalcular_carteira(usuario)
        compra = fichas.comprar(usuario, "astray")
        com_passe = jogos_web.url_assinada(jogo.slug, jogo.web_versao, passe=compra["passe"].token)
        self.assertEqual(self.client.get(com_passe).status_code, 200)


class ImportacaoTests(TestCase):
    """O comando copia do repositório oficial para a pasta (aqui, uma pasta temporária)."""

    def setUp(self):
        self.repos = Path(tempfile.mkdtemp())
        self.destino = Path(tempfile.mkdtemp())
        self.addCleanup(shutil.rmtree, self.repos, ignore_errors=True)
        self.addCleanup(shutil.rmtree, self.destino, ignore_errors=True)
        repo = self.repos / "joguinho"
        repo.mkdir()
        (repo / "LICENSE").write_text("MIT License\n\nCopyright (c) Autor")
        (repo / "index.html").write_text(
            "<!doctype html><html><head><script src='https://www.googletagmanager.com/gtag/js?id=G-1'></script>"
            "</head><body><canvas></canvas><script src='jogo.js'></script></body></html>")
        (repo / "jogo.js").write_text("var nivel = 1;")
        (repo / "programa.exe").write_bytes(b"MZ")
        (repo / "screenshots").mkdir()
        (repo / "screenshots" / "tela.png").write_bytes(b"\x89PNG")
        git = ["git", "-c", "user.email=t@t", "-c", "user.name=t"]
        subprocess.run(git + ["init", "-q"], cwd=repo, check=True)
        subprocess.run(git + ["add", "."], cwd=repo, check=True)
        subprocess.run(git + ["commit", "-q", "-m", "x"], cwd=repo, check=True)
        commit = subprocess.run(["git", "rev-parse", "HEAD"], cwd=repo, capture_output=True, text=True).stdout.strip()
        self.catalogo = ({
            "slug": "joguinho", "nome": "Joguinho", "repo": "https://github.com/autor/joguinho", "commit": commit,
            "licenca": "MIT", "arquivo_licenca": "LICENSE", "marca_licenca": "MIT License", "autor": "Autor",
            "categoria": "puzzle", "cor": "#22aa88", "proporcao": "paisagem", "chamada": "c", "descricao": "d", "comandos": "e",
            "ajustes": (("jogo.js", "nivel = 1", "nivel = 2", "começa no nível 2"),),
        },)

    def importar(self, *args):
        with mock.patch.object(jogos_livres, "CATALOGO", self.catalogo):
            call_command("importar_jogos_livres", *args, "--de", str(self.repos), "--pasta", str(self.destino),
                         stdout=open("/dev/null", "w"), stderr=open("/dev/null", "w"))

    def test_copia_limpa_ajusta_credita_e_cadastra(self):
        self.importar()
        pasta = self.destino / "joguinho"
        self.assertEqual({p.name for p in pasta.iterdir()}, {"index.html", "jogo.js", "LICENSE", "CREDITO.txt"})
        self.assertNotIn("googletagmanager", (pasta / "index.html").read_text())
        self.assertEqual((pasta / "jogo.js").read_text(), "var nivel = 2;")
        self.assertIn("jogo.js: começa no nível 2", (pasta / "CREDITO.txt").read_text())
        manifesto = json.loads((self.destino / "manifesto.json").read_text())
        self.assertEqual(manifesto["joguinho"]["arquivos"], 2)
        jogo = JogoCadastrado.objects.get(slug="joguinho")
        self.assertEqual((jogo.web_origem, jogo.web_versao, jogo.licenca), (jogos_livres.ORIGEM, manifesto["joguinho"]["versao"], "MIT"))

    def test_licenca_que_nao_confere_nao_copia(self):
        self.catalogo[0]["marca_licenca"] = "GNU GENERAL PUBLIC LICENSE"
        self.importar()
        self.assertFalse((self.destino / "joguinho").exists())
        self.assertFalse(JogoCadastrado.objects.filter(slug="joguinho").exists())

    def test_commit_diferente_nao_copia(self):
        self.catalogo[0]["commit"] = "0" * 40
        self.importar()
        self.assertFalse((self.destino / "joguinho").exists())

    def test_ajuste_que_nao_acha_o_trecho_para(self):
        self.catalogo[0]["ajustes"] = (("jogo.js", "nao existe", "x", "y"),)
        self.importar()
        self.assertFalse((self.destino / "joguinho").exists())
