"""O telão do Swish Arena, a cesta do parque de trampolins (LEIA-ME-V10, seção 207).

Em Node, sem tela (tests_js/telas.mjs): toda cesta do parque tem o telão, com
o aro de ferro no lugar em que o jogo desenha o dele; as máquinas de basquete
do catálogo continuam cada uma do seu jeito; a partida anda com o relógio de
vida.js; e as imagens, que saem de ferramentas/tela_do_swish/filmar.js, cabem
na placa de vídeo e pesam pouco.
"""
import shutil
import subprocess
from pathlib import Path

from django.test import SimpleTestCase

RAIZ = Path(__file__).resolve().parent


class TelaDoSwishTests(SimpleTestCase):
    def rodar(self, parte):
        node = shutil.which("node")
        if not node:
            self.skipTest("sem Node")
        r = subprocess.run([node, str(RAIZ / "tests_js" / "telas.mjs"), parte], capture_output=True, text=True, timeout=120)
        self.assertEqual(r.returncode, 0, r.stdout[-3000:] + r.stderr[-3000:])

    def test_toda_cesta_do_parque_e_o_swish_arena(self):
        self.rodar("cestas")

    def test_a_partida_anda_com_o_relogio(self):
        """Dois instantes dão quadros diferentes, o mesmo instante dá o mesmo, e quem pediu menos movimento vê a imagem parada."""
        self.rodar("filme")

    def test_do_desenho_ao_relogio(self):
        self.rodar("caminho")

    def test_as_imagens_cabem_e_pesam_pouco(self):
        self.rodar("arquivos")
