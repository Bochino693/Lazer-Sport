"""Os quatro simuladores kids com o nome do jogo e o Quarteto Kids (LEIA-ME-V10, seção 210).

O que se garante: Sky, Speed, Moto Jet e Aqua Kids têm o nome do jogo e
continuam achados pelo nome do cadastro; têm a medida do Top Racer; o Quarteto
é uma máquina só para arrumar e quatro linhas no orçamento, cada uma no preço
do cadastro; e a medida só entra no cadastro onde estava vazio.
"""
import importlib
import shutil
import subprocess
from decimal import Decimal
from pathlib import Path

from django.apps import apps
from django.core.cache import cache
from django.test import SimpleTestCase, TestCase

from core.models import Brinquedos

from .arquiteto import ia, maquinas, orcar, regras

RAIZ = Path(__file__).resolve().parent
TOP_RACER = [1.5, 0.58, 1.37]
QUATRO = {89: ("Simulador de Avião Kids", "Sky Kids"), 87: ("Simulador de Carro Kids", "Speed Kids"), 86: ("Simulador de Moto Kids", "Moto Jet Kids"), 88: ("Simulador de Lancha Kids", "Aqua Kids")}


def criar(pk, nome, valor=Decimal("5990.00"), **mais):
    return Brinquedos.objects.create(pk=pk, nome_brinquedo=nome, valor_brinquedo=valor, avaliacao=5, voltz="220", **mais)


class DesenhoTests(SimpleTestCase):
    def test_o_desenho_dos_quatro_e_do_quarteto(self):
        node = shutil.which("node")
        if not node:
            self.skipTest("sem Node")
        r = subprocess.run([node, str(RAIZ / "tests_js" / "quarteto.mjs")], capture_output=True, text=True, timeout=120)
        self.assertEqual(r.returncode, 0, r.stdout[-3000:] + r.stderr[-1500:])

    def test_o_servidor_le_os_nomes_e_a_medida(self):
        for pk, (cadastro, jogo) in QUATRO.items():
            m = maquinas.modelos()[maquinas.do_produto(pk)]
            self.assertEqual((m["nome"], m["apelidos"], m["medidas"]), (jogo, [cadastro], TOP_RACER))
        self.assertEqual(maquinas.tipo_do_modelo("quarteto-kids"), "simulador")


class Base(TestCase):
    def setUp(self):
        cache.clear()
        self.addCleanup(cache.clear)
        for pk, (cadastro, _jogo) in QUATRO.items():
            criar(pk, cadastro)

    def itens(self):
        cache.clear()
        return {str(i["id"]): i for i in regras.catalogo()["itens"]}


class CatalogoTests(Base):
    def test_cada_um_com_o_nome_do_jogo_e_achado_pelos_dois(self):
        itens = self.itens()
        for pk, (cadastro, jogo) in QUATRO.items():
            item = itens[str(pk)]
            self.assertEqual((item["nome"], item["tambem"], item["medidas"]), (jogo, cadastro, TOP_RACER))

    def test_o_produto_que_mudou_de_nome_mostra_o_nome_novo(self):
        Brinquedos.objects.filter(pk=89).update(nome_brinquedo="Avião do Parque")
        item = self.itens()["89"]
        self.assertEqual(item["nome"], "Avião do Parque")
        self.assertNotIn("tambem", item)

    def test_o_quarteto_e_uma_maquina_do_catalogo(self):
        quarteto = self.itens()["quarteto-kids"]
        self.assertEqual(quarteto["conjunto"], ["89", "87", "86", "88"])
        self.assertEqual(quarteto["medidas"], [1.5, 3.52, 1.37])
        self.assertIn("Sky Kids, Speed Kids, Moto Jet Kids e Aqua Kids", quarteto["nota"])
        self.assertIn("0,58 × 1,37 m", quarteto["nota"])

    def test_sem_um_dos_quatro_nao_ha_quarteto(self):
        Brinquedos.objects.filter(pk=88).delete()
        self.assertNotIn("quarteto-kids", self.itens())

    def test_a_loja_cadastrou_o_quarteto_ele_toma_o_lugar(self):
        criar(300, "Quarteto Kids", Decimal("21000.00"))
        itens = self.itens()
        self.assertNotIn("quarteto-kids", itens)
        self.assertEqual((itens["300"]["casa"], itens["300"]["medidas"]), ("quarteto-kids", [1.5, 3.52, 1.37]))
        self.assertNotIn("conjunto", itens["300"])


    def test_a_ia_so_conhece_as_quatro_soltas(self):
        """O dono pediu os quatro separados: o conjunto fica para os projetos que já o têm (seção 211)."""
        cache.clear()
        linhas = ia._linhas_do_catalogo(regras.catalogo())
        self.assertNotIn("quarteto-kids", linhas)
        for _cadastro, jogo in QUATRO.values():
            self.assertIn(jogo, linhas)


class OrcamentoTests(Base):
    def linhas(self, *refs):
        cache.clear()
        catalogo = regras.catalogo()
        objetos = [{"id": f"m{n}", "tipo": "item", "ref": ref, "x": n * 4, "z": 0, "w": 3.52 if ref == "quarteto-kids" else 0.58, "d": 1.37, "h": 1.5, "r": 0} for n, ref in enumerate(refs)]
        return orcar.linhas({"objetos": objetos}, catalogo, {})

    def test_o_quarteto_sao_quatro_linhas_do_cadastro(self):
        linhas = self.linhas("quarteto-kids")
        self.assertEqual({l["ref"] for l in linhas}, set(QUATRO))
        self.assertEqual({l["qtd"] for l in linhas}, {1})
        self.assertIn("Sky Kids (Simulador de Avião Kids)", [l["nome"] for l in linhas])
        self.assertTrue(all("0,58" in str(l["medida"]) for l in linhas), linhas)

    def test_o_quarteto_mais_um_sky_soma_na_mesma_linha(self):
        linhas = {l["ref"]: l["qtd"] for l in self.linhas("quarteto-kids", "89")}
        self.assertEqual(linhas, {89: 2, 87: 1, 86: 1, 88: 1})

    def test_com_o_produto_quarteto_o_projeto_antigo_vira_uma_linha_dele(self):
        criar(300, "Quarteto Kids", Decimal("21000.00"))
        linhas = self.linhas("quarteto-kids", "300")
        self.assertEqual([(l["ref"], l["qtd"]) for l in linhas], [(300, 2)])


class MedidaNoCadastroTests(Base):
    def rodar(self):
        importlib.import_module("core.migrations.0251_medidas_dos_simuladores_kids").preencher(apps, None)

    def medida(self, pk):
        b = Brinquedos.objects.get(pk=pk)
        return [b.altura_m, b.largura_m, b.profundidade_m]

    def test_preenche_os_quatro_e_pode_rodar_de_novo(self):
        self.rodar()
        self.rodar()
        for pk in QUATRO:
            self.assertEqual(self.medida(pk), [Decimal("1.50"), Decimal("0.58"), Decimal("1.37")])

    def test_nao_mexe_no_que_alguem_escreveu_nem_em_outro_produto(self):
        Brinquedos.objects.filter(pk=89).update(altura_m=Decimal("1.70"))
        Brinquedos.objects.filter(pk=88).update(nome_brinquedo="Cama Elástica Kids")
        self.rodar()
        self.assertEqual(self.medida(89), [Decimal("1.70"), None, None])
        self.assertEqual(self.medida(88), [None, None, None])
        self.assertEqual(self.medida(87)[0], Decimal("1.50"))
