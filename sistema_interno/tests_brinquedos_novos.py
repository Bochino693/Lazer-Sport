"""O Balde Giratório e a Xícara desenhados pela foto do produto.

O que se garante: o desenho sai na medida pedida, no chão, sem esticar, com a
porta aberta na frente e uma parte só girando em volta do meio (o resto está
em tests_js/brinquedos.mjs); as famílias dos dois existem dos dois lados (o
desenho e a lista do servidor); e a medida da Xícara, que o cadastro não tem,
sai marcada como estimada, até o cadastro trazer a dela.
"""
import re
import shutil
import subprocess
from pathlib import Path

from django.core.cache import cache
from django.test import SimpleTestCase, TestCase

from core import arena, projeto3d
from core.models import Brinquedos

from .arquiteto import maquinas

RAIZ = Path(__file__).resolve().parent
PASTA = RAIZ / "static/interno/arquiteto"


class DesenhoTests(SimpleTestCase):
    def test_o_desenho_dos_dois(self):
        node = shutil.which("node")
        if not node:
            self.skipTest("Instale o Node para conferir o desenho")
        r = subprocess.run([node, str(RAIZ / "tests_js/brinquedos.mjs")], capture_output=True, text=True, timeout=120)
        self.assertEqual(r.returncode, 0, r.stdout[-3000:] + r.stderr[-1500:])

    def test_as_familias_sao_as_dos_dois_lados(self):
        modelos = maquinas.modelos()
        self.assertEqual((modelos["balde-giratorio"]["nome"], modelos["balde-giratorio"]["familia"]), ("Balde Giratório", "balde"))
        self.assertEqual((modelos["xicara"]["nome"], modelos["xicara"]["familia"]), ("Xícara", "xicara"))
        self.assertEqual({maquinas.tipo_do_modelo("balde-giratorio"), maquinas.tipo_do_modelo("xicara")}, {"giro"})
        novos = (PASTA / "brinquedos-novos.js").read_text(encoding="utf-8")
        for familia in ("balde", "xicara"):
            self.assertRegex(novos, rf"(?m)^  {familia}\(o, m, w, a, d\) \{{")
        self.assertIn("Object.assign(FAMILIAS, giratorios())", (PASTA / "maquinas3d.js").read_text(encoding="utf-8"))

    def test_nome_de_marca_de_fora_nao_entra(self):
        # as fotos do adesivo trazem personagens de outra empresa: no nosso, só doces, céu e a marca da casa
        texto = (PASTA / "brinquedos-novos.js").read_text(encoding="utf-8").lower() + re.search(
            r'"balde-giratorio":.*', (PASTA / "maquinas3d.js").read_text(encoding="utf-8")).group(0).lower()
        for marca in ("pony", "unicorn", "hasbro", "disney", "bubble"):
            self.assertNotIn(marca, texto)


class MedidaEstimadaTests(TestCase):
    def setUp(self):
        cache.clear()

    def item(self, nome, **medidas):
        b = Brinquedos.objects.create(nome_brinquedo=nome, descricao="x", avaliacao=5, voltz="", **medidas)
        return projeto3d.item_do_catalogo(arena.dados_do_brinquedo(b, ""))

    def test_a_xicara_sem_medida_sai_na_da_foto_e_marcada(self):
        item = self.item("Xícara")
        self.assertEqual((item["medidas"], item["medidas_reais"]), ([1.05, 1.6, 1.6], False))

    def test_a_medida_do_cadastro_vence(self):
        item = self.item("Xícara", altura_m="1.20", largura_m="1.80", profundidade_m="1.80")
        self.assertEqual((item["medidas"], item["medidas_reais"]), ([1.2, 1.8, 1.8], True))

    def test_quem_so_tem_xicara_no_nome_fica_como_estava(self):
        self.assertNotEqual(self.item("Xícara Maluca Gigante")["medidas"], [1.05, 1.6, 1.6])
