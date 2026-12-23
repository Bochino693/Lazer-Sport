"""A medida estimada das máquinas com desenho próprio (LEIA-ME-V10)."""

from django.test import SimpleTestCase

from .arquiteto import maquinas


class MedidaEstimadaTests(SimpleTestCase):
    SIMULADORES = ("simulador-aviao", "simulador-carro", "simulador-lancha", "simulador-moto")

    def item(self, **troca):
        return {"id": "89", "nome": "Simulador de Avião Kids", "medidas": [1.6, 1.0, 1.9], "medidas_reais": False, "modelo": "", **troca}

    def test_os_simuladores_dos_pequenos_tem_a_medida_deles(self):
        for slug in self.SIMULADORES:
            self.assertEqual(maquinas.modelos()[slug]["medidas"], [1.5, 0.58, 1.37], slug)
        self.assertEqual(maquinas.modelos()["jipe"]["medidas"], [2.2, 1.7, 2.8])
        self.assertEqual(maquinas.modelos()["sonic-dash"]["medidas"], [])

    def test_a_estimada_so_vale_enquanto_o_cadastro_nao_tem_a_medida(self):
        entrou = maquinas.com_medida(self.item())
        self.assertEqual(entrou["medidas"], [1.5, 0.58, 1.37])
        self.assertFalse(entrou["medidas_reais"])
        real = self.item(medidas=[1.5, 0.7, 1.3], medidas_reais=True)
        self.assertEqual(maquinas.com_medida(real)["medidas"], [1.5, 0.7, 1.3])

    def test_outro_produto_com_o_mesmo_numero_fica_como_esta(self):
        outro = self.item(nome="Cama elástica")
        self.assertEqual(maquinas.com_medida(outro)["medidas"], [1.6, 1.0, 1.9])
        com_modelo = self.item(modelo="/static/x.glb")
        self.assertEqual(maquinas.com_medida(com_modelo), com_modelo)

    def test_na_galeria_a_medida_vai_marcada_como_estimada(self):
        g = {m["modelo"]: m for m in maquinas.galeria([maquinas.com_medida(self.item())])}
        self.assertEqual((g["simulador-aviao"]["medidas"], g["simulador-aviao"]["estimada"]), ([1.5, 0.58, 1.37], True))
        self.assertEqual((g["simulador-moto"]["medidas"], g["simulador-moto"]["estimada"]), ([1.5, 0.58, 1.37], True))
