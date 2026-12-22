"""O programa do Arquiteto 3D para Windows e o pacote do Blender (LEIA-ME-V10, seção 191).

O que se garante: só a equipe comercial baixa o programa; sem o arquivo a tela
diz que não existe em vez de quebrar; o roteiro que o programa leva dentro
dele é o mesmo que está no site (mudou o roteiro, remonte com
ferramentas/arquiteto/montar.sh); o Blender que ele traz é o oficial, preso pela
soma; e o atalho .bat sai com fim de linha de
Windows, senão o prompt não entende os desvios.
"""
import re
import tempfile
from pathlib import Path
from unittest import mock

from django.contrib.auth.models import Group, User

from . import views_arquiteto
from .permissoes import PRODUCAO, VENDAS
from .tests_arquiteto import HOST, BaseArquiteto

RAIZ = Path(__file__).resolve().parent
GO = RAIZ.parent / "ferramentas" / "arquiteto"
BLENDER = RAIZ / "static" / "interno" / "arquiteto" / "blender"
CAMINHO = "/arquiteto/programa/"


class ProgramaDoWindowsTests(BaseArquiteto):
    def pedir(self, user):
        self.client.force_login(user)
        return self.client.get(CAMINHO, HTTP_HOST=HOST)

    def test_a_equipe_comercial_baixa_o_programa(self):
        vendedor = User.objects.create_user("vendedor", password="senha-segura")
        vendedor.groups.add(Group.objects.get_or_create(name=VENDAS)[0])
        r = self.pedir(vendedor)
        self.assertEqual(r.status_code, 200)
        self.assertIn('filename="Arquiteto-3D.exe"', r["Content-Disposition"])
        self.assertEqual(r["X-Content-Type-Options"], "nosniff")
        self.assertEqual(b"".join(r.streaming_content)[:2], b"MZ")

    def test_quem_nao_projeta_nao_baixa(self):
        fabrica = User.objects.create_user("fabrica", password="senha-segura")
        fabrica.groups.add(Group.objects.get_or_create(name=PRODUCAO)[0])
        self.assertNotEqual(self.pedir(fabrica).status_code, 200)
        self.client.logout()
        self.assertEqual(self.client.get(CAMINHO, HTTP_HOST=HOST).status_code, 302)

    def test_sem_o_arquivo_diz_que_nao_existe(self):
        with tempfile.TemporaryDirectory() as pasta, mock.patch.object(views_arquiteto, "PROGRAMA_DO_WINDOWS", Path(pasta) / "nada.exe"):
            self.assertEqual(self.pedir(self.chefe).status_code, 404)

    def test_o_roteiro_de_dentro_do_programa_e_o_do_site(self):
        roteiro = (BLENDER / "montar_no_blender.py").read_bytes()
        self.assertIn(roteiro, views_arquiteto.PROGRAMA_DO_WINDOWS.read_bytes(), "o roteiro do Blender mudou: rode ferramentas/arquiteto/montar.sh")

    def test_o_blender_que_vem_junto_e_preso_pela_soma_oficial(self):
        junto = (GO / "junto.go").read_text(encoding="utf-8")
        soma = re.search(r'somaDoJunto\s*= "([^"]*)"', junto).group(1)
        self.assertRegex(soma, r"^[0-9a-f]{64}$", "sem a soma o programa não traz o Blender")
        self.assertRegex(junto, r'fontesDoJunto = \[\]string\{"https://download\.blender\.org/')
        self.assertIn(soma.encode(), views_arquiteto.PROGRAMA_DO_WINDOWS.read_bytes(), "rode ferramentas/arquiteto/montar.sh")

    def test_a_tela_sabe_a_versao_do_programa_que_entrega(self):
        versao = re.search(r'\tversao\s*= "([\d.]+)"', (GO / "main.go").read_text(encoding="utf-8")).group(1)
        self.assertIn(f'VERSAO_DO_PROGRAMA = "{versao}"', (BLENDER.parent / "programa.js").read_text(encoding="utf-8"))

    def test_o_atalho_do_windows_tem_fim_de_linha_do_windows(self):
        texto = (BLENDER / "abrir-no-windows.bat").read_bytes()
        self.assertEqual(texto.count(b"\n"), texto.count(b"\r\n"))
        texto.decode("ascii")
