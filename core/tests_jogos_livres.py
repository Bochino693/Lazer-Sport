"""OS JOGOS LIVRES (LEIA-ME-V10, seção 157): a curadoria, a limpeza e a importação."""

import re
import shutil
import subprocess
import tempfile
from pathlib import Path
from unittest import mock

from django.core.files.storage import FileSystemStorage
from django.core.management import call_command
from django.test import TestCase

from . import jogos_livres
from .models import ArquivoJogoWeb, JogoCadastrado

#: Nomes de marcas de terceiros que não podem aparecer em jogo da curadoria.
MARCAS = ("mario", "sonic", "pac-man", "pacman", "flappy", "angry", "subway", "tetris", "zelda", "pokemon", "minecraft")


class CuradoriaTests(TestCase):
    def test_cada_jogo_tem_licenca_fonte_oficial_commit_e_credito(self):
        slugs = set()
        for jogo in jogos_livres.CATALOGO:
            with self.subTest(jogo=jogo["slug"]):
                self.assertNotIn(jogo["slug"], slugs)
                slugs.add(jogo["slug"])
                self.assertRegex(jogo["commit"], r"^[0-9a-f]{40}$")
                self.assertTrue(jogo["repo"].startswith("https://github.com/"))
                for campo in ("licenca", "arquivo_licenca", "marca_licenca", "autor", "descricao", "comandos", "categoria"):
                    self.assertTrue(jogo[campo], campo)
                # só licenças que permitem publicar num site comercial
                self.assertRegex(jogo["licenca"], r"^(MIT|GPL-3\.0|MPL-2\.0|Unlicense|zlib|BSD|Apache)")
                nome = (jogo["nome"] + " " + jogo["slug"]).lower()
                self.assertFalse([m for m in MARCAS if m in nome], "marca de terceiro no nome")
                self.assertIn(jogo["categoria"], dict(JogoCadastrado.CATEGORIAS))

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

    def test_a_capa_e_nossa(self):
        from io import BytesIO

        from PIL import Image

        imagem = Image.open(BytesIO(jogos_livres.capa(jogos_livres.CATALOGO[0])))
        self.assertEqual(imagem.size, (600, 600))


class ImportacaoTests(TestCase):
    def setUp(self):
        pasta = tempfile.mkdtemp()
        self.addCleanup(shutil.rmtree, pasta, ignore_errors=True)
        disco = FileSystemStorage(location=pasta, base_url="/media/")
        for modelo, campo in ((JogoCadastrado, "capa"), (ArquivoJogoWeb, "arquivo")):
            trocar = mock.patch.object(modelo._meta.get_field(campo), "storage", disco)
            trocar.start()
            self.addCleanup(trocar.stop)
        # um "repositório oficial" de mentira, com licença MIT e o Google Analytics do autor
        self.repos = Path(tempfile.mkdtemp())
        self.addCleanup(shutil.rmtree, self.repos, ignore_errors=True)
        repo = self.repos / "joguinho"
        repo.mkdir()
        (repo / "LICENSE").write_text("MIT License\n\nCopyright (c) Autor")
        (repo / "index.html").write_text(
            "<!doctype html><html><head><script src='https://www.googletagmanager.com/gtag/js?id=G-1'></script>"
            "</head><body><canvas></canvas><script src='jogo.js'></script></body></html>")
        (repo / "jogo.js").write_text("console.log(1)")
        (repo / "programa.exe").write_bytes(b"MZ")
        git = ["git", "-c", "user.email=t@t", "-c", "user.name=t"]
        subprocess.run(git + ["init", "-q"], cwd=repo, check=True)
        subprocess.run(git + ["add", "."], cwd=repo, check=True)
        subprocess.run(git + ["commit", "-q", "-m", "x"], cwd=repo, check=True)
        commit = subprocess.run(["git", "rev-parse", "HEAD"], cwd=repo, capture_output=True, text=True).stdout.strip()
        self.catalogo = ({
            "slug": "joguinho", "nome": "Joguinho", "repo": "https://github.com/autor/joguinho", "commit": commit,
            "licenca": "MIT", "arquivo_licenca": "LICENSE", "marca_licenca": "MIT License", "autor": "Autor",
            "categoria": "puzzle", "cor": "#22aa88", "proporcao": "paisagem", "chamada": "c", "descricao": "d", "comandos": "e",
        },)

    def importar(self, *args):
        with mock.patch.object(jogos_livres, "CATALOGO", self.catalogo):
            call_command("importar_jogos_livres", *args, "--de", str(self.repos), stdout=open("/dev/null", "w"),
                         stderr=open("/dev/null", "w"))

    def test_publica_com_credito_sem_rastreio_e_so_uma_vez(self):
        self.importar()
        jogo = JogoCadastrado.objects.get(slug="joguinho")
        self.assertFalse(jogo.particular)
        self.assertEqual((jogo.licenca, jogo.autor, jogo.fonte_commit), ("MIT", "Autor", self.catalogo[0]["commit"]))
        self.assertIsNotNone(jogo.declaracao_direitos_em)
        caminhos = set(ArquivoJogoWeb.objects.values_list("caminho", flat=True))
        self.assertEqual(caminhos, {"index.html", "jogo.js"})
        index = ArquivoJogoWeb.objects.get(caminho="index.html").arquivo.read().decode()
        self.assertNotIn("googletagmanager", index)
        pagina = self.client.get("/jogos/joguinho/")
        self.assertContains(pagina, "Jogo livre de <strong>Autor</strong>")
        self.assertContains(pagina, "https://github.com/autor/joguinho")
        resposta = self.client.get(jogo.url_para_jogar)
        self.assertIn("connect-src 'self'", resposta["Content-Security-Policy"])
        versao = jogo.web_versao
        self.importar()  # de novo: já está na versão fixada
        jogo.refresh_from_db()
        self.assertEqual(jogo.web_versao, versao)

    def test_licenca_que_nao_confere_nao_publica(self):
        self.catalogo[0]["marca_licenca"] = "GNU GENERAL PUBLIC LICENSE"
        self.importar()
        self.assertFalse(JogoCadastrado.objects.exists())

    def test_commit_diferente_nao_publica(self):
        self.catalogo[0]["commit"] = "0" * 40
        self.importar()
        self.assertFalse(JogoCadastrado.objects.exists())
