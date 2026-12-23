"""As máquinas de maquinas-novas.js (Transformers, Batman Hammer e o Air Game
de prancha acrílica): o desenho, em Node, e a medida estimada, no servidor."""
import shutil
import subprocess
from pathlib import Path

from django.test import SimpleTestCase

from .arquiteto import maquinas, orcar

RAIZ = Path(__file__).resolve().parent


def _item(pk, nome, medidas, reais, **mais):
    return {"id": str(pk), "nome": nome, "desenho": "fliperama", "medidas": medidas, "medidas_reais": reais, "modelo": "", "adesivos": [], "capa": "", **mais}


class DesenhoEmNodeTests(SimpleTestCase):
    def rodar(self, parte):
        node = shutil.which("node")
        if not node:
            self.skipTest("Instale o Node para conferir o desenho das máquinas")
        r = subprocess.run([node, str(RAIZ / "tests_js" / "maquinas_novas.mjs"), parte], capture_output=True, text=True, timeout=120)
        self.assertEqual(r.returncode, 0, r.stdout[-3000:] + r.stderr[-1500:])

    def test_abre_na_medida_com_todas_as_faces(self):
        self.rodar("abre")

    def test_tem_frente_tela_e_costas(self):
        self.rodar("lados")

    def test_tem_vida_e_peso_de_vizinha(self):
        self.rodar("vida")

    def test_a_mesa_de_ar_fica_na_altura_do_cadastro(self):
        self.rodar("mesa")

    def test_a_medida_estimada_sai_escrita(self):
        self.rodar("estimada")


class MedidaEstimadaTests(SimpleTestCase):
    def test_o_servidor_acha_as_tres_e_o_tipo_de_cada_uma(self):
        for pk, slug, tipo in ((85, "transformers", "eletronicos"), (83, "batman-hammer", "eletronicos"), (80, "air-game-prancha", "air_game")):
            self.assertEqual(maquinas.do_produto(pk), slug)
            self.assertEqual(maquinas.tipo_do_modelo(slug), tipo)
        self.assertEqual(maquinas.modelos()["transformers"]["medidas"], [2.05, 1.1, 1.15])
        self.assertEqual(maquinas.modelos()["air-game-prancha"]["mesa"], 0.9)
        self.assertEqual(maquinas.modelos()["batman-hammer"]["medidas"], [])

    def test_toda_familia_do_desenho_tem_tipo(self):
        sem = {m["familia"] for m in maquinas.modelos().values()} - set(maquinas._DA_FAMILIA)
        self.assertEqual(sem, set())

    def test_sem_medida_no_cadastro_vale_a_da_foto_e_vai_como_estimada(self):
        item = maquinas.com_medida(_item(85, "Simulador de Tiro Transformers", [2.0, 1.1, 1.5], False))
        self.assertEqual((item["medidas"], item["estimada"], item["medidas_reais"]), ([2.05, 1.1, 1.15], "medida", False))

    def test_quando_o_cadastro_ganha_a_medida_ela_manda(self):
        entra = _item(85, "Simulador de Tiro Transformers", [1.98, 1.05, 1.2], True)
        self.assertIs(maquinas.com_medida(entra), entra)

    def test_a_mesa_de_ar_ganha_so_a_altura_dos_arcos(self):
        item = maquinas.com_medida(_item(80, "AIR GAME PRANCHA  ACRILICO", [0.9, 1.2, 2.2], True))
        self.assertEqual((item["medidas"], item["estimada"], item["altura_mesa"]), ([1.9, 1.2, 2.2], "altura", 0.9))
        # o cadastro passou a trazer a altura toda: não há mais o que estimar
        cheio = _item(80, "AIR GAME PRANCHA  ACRILICO", [1.86, 1.2, 2.2], True)
        self.assertIs(maquinas.com_medida(cheio), cheio)

    def test_nao_mexe_em_quem_tem_medida_ou_objeto_3d_proprio(self):
        for item in (_item(83, "Batman Hammer", [1.47, 0.57, 0.6], True), _item(85, "Transformers", [2.0, 1.0, 1.0], False, modelo="/media/x.glb"), _item("modelo-9", "Outra coisa", [1, 1, 1], False), _item(9999, "Nova", [1, 1, 1], False)):
            self.assertIs(maquinas.com_medida(item), item)

    def test_a_galeria_marca_a_estimada(self):
        itens = [maquinas.com_medida(_item(85, "Simulador de Tiro Transformers", [2.0, 1.1, 1.5], False)), _item(83, "Batman Hammer", [1.47, 0.57, 0.6], True), maquinas.com_medida(_item(80, "Air Game", [0.9, 1.2, 2.2], True))]
        g = {m["modelo"]: m for m in maquinas.galeria(itens)}
        self.assertEqual([g[s]["estimada"] for s in ("transformers", "batman-hammer", "air-game-prancha")], [True, False, True])
        self.assertEqual(g["air-game-prancha"]["medidas"], [1.9, 1.2, 2.2])
        # fora do cadastro, a medida é a da linha do desenho
        self.assertEqual({m["modelo"]: m for m in maquinas.galeria([])}["transformers"]["medidas"], [2.05, 1.1, 1.15])

    def test_a_proposta_escreve_que_e_estimada(self):
        itens = {"85": maquinas.com_medida(_item(85, "Simulador de Tiro Transformers", [2.0, 1.1, 1.5], False)), "83": _item(83, "Batman Hammer", [1.47, 0.57, 0.6], True)}
        linha = lambda ref: orcar._linha({"tipo": "item", "ref": ref, "w": 1.1, "d": 1.15, "h": 2.05}, {}, itens, {})
        self.assertTrue(linha("85")["medida"].endswith("(medida estimada)"))
        self.assertNotIn("estimada", linha("83")["medida"])
