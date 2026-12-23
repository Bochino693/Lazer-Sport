"""A decoração do 3D nunca some (LEIA-ME-V10, seção 208): o papel, o adesivo, a
foto e o piso continuam na sala quando o vídeo do aparelho cai, quando a
internet pisca, quando a sala ganha um canto e em qualquer aparelho."""
import shutil
import subprocess
from pathlib import Path

from django.test import SimpleTestCase

RAIZ = Path(__file__).resolve().parent


class DecoracaoEmNodeTests(SimpleTestCase):
    def rodar(self, parte):
        node = shutil.which("node")
        if not node:
            self.skipTest("Instale o Node para conferir a decoração do 3D")
        r = subprocess.run([node, str(RAIZ / "tests_js" / "decoracao.mjs"), parte], capture_output=True, text=True, timeout=120)
        self.assertEqual(r.returncode, 0, r.stdout[-3000:] + r.stderr[-1500:])

    def test_arrastar_nao_enche_a_memoria_de_video(self):
        """Era o que derrubava o 3D do celular: cada arrasto deixava um piso na placa."""
        self.rodar("placa")

    def test_a_imagem_que_falhou_e_pedida_de_novo(self):
        self.rodar("imagem")

    def test_os_mesmos_enfeites_em_todo_aparelho(self):
        self.rodar("aparelho")

    def test_a_parede_arrastada_fica_com_o_papel_dela(self):
        self.rodar("arrasto")

    def test_depois_de_uma_queda_tudo_e_pintado_de_novo(self):
        """O navegador apaga as pinturas quando a placa cai: as paredes voltavam pretas e os adesivos sumiam."""
        self.rodar("queda")

    def test_mexer_nos_cantos_leva_a_decoracao_junto(self):
        self.rodar("cantos")
