"""O Brinquedão Modelo 1 (a floresta) e o Kid Play: os objetos 3D feitos pela foto do produto.

O que estes testes protegem:

  * cada nome do cadastro liga o .glb dele, e só ele; os outros brinquedões
    continuam com os deles; o .glb e as fotos existem e o arquivo é leve;
  * a medida é a que está dentro do .glb: a do Modelo 1 é a do cadastro
    (2,60 × 7 × 2 m); a do Kid Play, que o cadastro não tem, sai marcada como
    estimada em toda parte;
  * a montagem é a da foto: no Modelo 1 a cama elástica à esquerda, a piscina
    de bolinhas à direita e o tobogã em cima dela; no Kid Play a torre alta à
    esquerda, as rampas à direita e o tobogã e o escorregador na frente;
  * aparecem na arena antes do cadastro e, cadastrados, tomam o lugar sem
    duplicar; no "Monte seu projeto" são modelos prontos de brinquedão;
  * o passeio por dentro tem caminho próprio e não encosta em nada.
"""

import re
import shutil
import subprocess
from pathlib import Path

from django.contrib.staticfiles import finders
from django.core.cache import cache
from django.test import SimpleTestCase, TestCase
from django.urls import reverse

from . import arena, projeto3d
from .models import Brinquedos
from .objetos_3d import ler_glb_do_site
from .tests_brinquedao_modelo_5 import _caixa_do_no

OS_DOIS = {
    # id: (nome, medidas altura × largura × profundidade, estimada)
    "brinquedao-modelo-1": ("Brinquedão Modelo 1", [2.6, 7.0, 2.0], False),
    "kid-play": ("Kid Play", [3.0, 9.9, 3.2], True),
}


def glb(chave):
    return f"site/arena/modelos/{chave}.glb"


def caixa(chave, nome):
    """A caixa do nó `nome` no .glb do site (o menor e o maior canto), em metros."""
    return _caixa_do_no(nome, glb(chave))


class ObjetosTests(SimpleTestCase):
    def test_liga_pelo_nome_e_os_arquivos_existem(self):
        for chave, (nome, medidas, estimada) in OS_DOIS.items():
            with self.subTest(chave):
                modelo = arena.modelo_da_maquina(nome)
                self.assertEqual((modelo["id"], bool(modelo.get("estimada"))), (chave, estimada))
                self.assertEqual("estimad" in modelo["medidas_texto"], estimada)
                for _, arquivo in modelo["fotos"]:
                    self.assertTrue(finders.find(modelo["pasta"] + arquivo), arquivo)
                self.assertEqual(list(modelo["medidas"]), medidas)
                self.assertEqual([round(v, 2) for v in ler_glb_do_site(glb(chave))["medidas"]], medidas)
                self.assertLess(Path(finders.find(glb(chave))).stat().st_size, 800 * 1024)
        for outro in ("2", "3", "4", "5"):
            self.assertEqual(arena.modelo_da_maquina(f"Brinquedão Modelo {outro}")["id"], f"brinquedao-modelo-{outro}")
        self.assertIsNone(arena.modelo_da_maquina("Brinquedão Modelo 10"))
        self.assertIsNone(arena.modelo_da_maquina("Kid Playground"))

    def test_a_montagem_do_modelo_1_e_a_da_foto(self):
        # centralizado (x de -3,5 a 3,5; a frente em +z)
        no = lambda nome: caixa("brinquedao-modelo-1", nome)  # noqa: E731
        cama, bolas, tobogã = no("lona-azul"), no("bolinhas-azuis"), no("toboga-laranja")
        self.assertLess(cama[0][0], -2.5)
        self.assertGreater(bolas[0][0], 0.6)  # a piscina: a ponta direita
        self.assertGreater(tobogã[1][0], 3.0)  # o tobogã passa por fora da última coluna...
        self.assertLess(tobogã[1][0], 3.5 + 0.01)  # ...sem sair do tapete
        self.assertGreater(tobogã[0][1], bolas[1][1])  # e solta em cima das bolinhas, sem entrar nelas
        self.assertAlmostEqual(no("tubos-verdes")[1][1], 2.6, delta=0.01)
        self.assertAlmostEqual(no("beira-do-tapete")[0][1], 0, delta=0.01)

    def test_a_montagem_do_kid_play_e_a_da_foto(self):
        no = lambda nome: caixa("kid-play", nome)  # noqa: E731
        rolo, pecas, travessas = no("rolo-vazado"), no("painel-de-pecas"), no("travessas-verdes")
        self.assertAlmostEqual(travessas[1][1], 3.0, delta=0.01)  # o alto da torre
        self.assertGreater(rolo[0][1], 1.7)  # o rolo e o painel: no 2º andar
        self.assertGreater(pecas[0][0], rolo[1][0])
        for cor in ("laranja", "amarelo", "vermelho"):
            baixo, alto = no(f"toboga-{cor}")
            self.assertGreater(baixo[1], 0.1, cor)  # acima dos colchões
            self.assertLess(alto[0], 0, cor)  # do meio para a esquerda, entre a torre e a varanda
            self.assertGreater(baixo[0], -2.55, cor)  # sem encostar na torre


class NaArenaTests(TestCase):
    def setUp(self):
        cache.clear()

    def maquinas(self):
        return self.client.get(reverse("arena")).context["arena_dados"]["maquinas"]

    def test_antes_e_depois_do_cadastro(self):
        dados = {m["nome"]: m for m in self.maquinas()}
        for chave, (nome, medidas, estimada) in OS_DOIS.items():
            self.assertEqual((dados[nome]["modelo_id"], dados[nome]["medidas_modelo"], dados[nome]["medidas_reais"]), (chave, medidas, not estimada))
            Brinquedos.objects.create(nome_brinquedo=nome, descricao="x", avaliacao=5, voltz="")
        cache.clear()
        maquinas = self.maquinas()
        for chave, (nome, medidas, _estimada) in OS_DOIS.items():
            mesmos = [m for m in maquinas if m["nome"] == nome]
            self.assertEqual(len(mesmos), 1)
            self.assertIsInstance(mesmos[0]["id"], int)
            self.assertIn(glb(chave), mesmos[0]["modelo"])
            self.assertEqual(mesmos[0]["medidas_modelo"], medidas)

    def test_sao_modelos_prontos_de_brinquedao_e_a_medida_estimada_vai_marcada(self):
        for nome, _medidas, _estimada in OS_DOIS.values():
            Brinquedos.objects.create(nome_brinquedo=nome, descricao="x", avaliacao=5, voltz="")
        itens = {i["nome"]: i for i in projeto3d.catalogo()["itens"]}
        maior = projeto3d.AREAS["brinquedao"]["max"]
        for nome, medidas, estimada in OS_DOIS.values():
            item = itens[nome]
            self.assertEqual((item["tipo"], item["area"], item["medidas"], item["medidas_reais"]), ("grande", "brinquedao", medidas, not estimada))
            self.assertLessEqual((medidas[1], medidas[2]), tuple(maior))


class PasseioTests(SimpleTestCase):
    def test_tem_caminho_proprio_e_todo_modo_existe(self):
        js = Path(finders.find("site/arena/caminhos.js")).read_text(encoding="utf-8")
        bloco = js[js.index("const MODOS_DO_PASSEIO = {"):]
        modos = set(re.findall(r"^  ([a-z]+): \{", bloco[:bloco.index("\n};")], re.M))
        for chave, precisa in (("brinquedao-modelo-1", {"pular", "subir", "rastejar", "cair"}), ("kid-play", {"subir", "tubo", "escorregar"})):
            inicio = js.index(f'CAMINHOS["{chave}"] = () => [')
            usados = set(re.findall(r'\), "([a-z]+)"', js[inicio:js.index("\n];", inicio)]))
            self.assertTrue(precisa <= usados, chave)
            self.assertEqual(usados - modos, set(), chave)

    def test_o_passeio_nao_encosta_em_nada(self):
        node = shutil.which("node")
        if not node:
            self.skipTest("Sem node para rodar o JavaScript da arena")
        script = Path(__file__).parent / "tests_js" / "passeio.mjs"
        r = subprocess.run([node, str(script), *OS_DOIS], capture_output=True, text=True, timeout=300)
        self.assertEqual(r.returncode, 0, r.stdout + r.stderr)
