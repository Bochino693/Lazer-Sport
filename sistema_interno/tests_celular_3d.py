"""O 3D no celular (LEIA-ME-V10, seção 197): o toque, o peso por aparelho, a
entrada peça a peça, o mapinha e a lista de módulos que a página adianta."""
import re
import shutil
import subprocess
from pathlib import Path

from django.contrib.staticfiles import finders
from django.template import Context, Template
from django.test import SimpleTestCase, override_settings

from .templatetags import interno_extras

RAIZ = Path(__file__).resolve().parent
PASTA = RAIZ / "static" / "interno" / "arquiteto"


class CelularEmNodeTests(SimpleTestCase):
    def rodar(self, parte):
        node = shutil.which("node")
        if not node:
            self.skipTest("Instale o Node para conferir o 3D do celular")
        r = subprocess.run([node, str(RAIZ / "tests_js" / "celular.mjs"), parte], capture_output=True, text=True, timeout=120)
        self.assertEqual(r.returncode, 0, r.stdout[-3000:] + r.stderr[-1500:])

    def test_cada_aparelho_abre_no_peso_dele(self):
        self.rodar("classe")

    def test_menos_lados_sem_mudar_a_medida(self):
        self.rodar("curvas")

    def test_as_malhas_lisas_viram_uma_so(self):
        self.rodar("fundir")

    def test_os_gestos_do_dedo(self):
        self.rodar("dedos")

    def test_as_areas_grandes_entram_primeiro(self):
        self.rodar("entrar")

    def test_o_toque_no_mapinha_acha_a_coisa(self):
        self.rodar("mapa")

    def test_por_tras_nenhuma_maquina_e_um_vulto_preto(self):
        self.rodar("costas")

    def test_andar_nao_comeca_de_cara_com_um_movel(self):
        self.rodar("comeco")


class ModulosAdiantadosTests(SimpleTestCase):
    def setUp(self):
        interno_extras._ADIANTADOS.clear()
        self.addCleanup(interno_extras._ADIANTADOS.clear)

    def _lista(self, entrada):
        html = Template("{% load interno_extras %}{% adiantar_modulos '" + entrada + "' %}").render(Context())
        return re.findall(r'<link rel="modulepreload" href="([^"]+)">', html)

    def test_adianta_tudo_o_que_as_telas_importam_uma_vez_cada(self):
        for entrada in ("arquiteto", "cliente", "fabrica"):
            with self.subTest(tela=entrada):
                lista = self._lista(f"interno/arquiteto/{entrada}.js")
                self.assertGreater(len(lista), 20)
                self.assertEqual(len(lista), len(set(lista)), "um módulo entrou duas vezes: o celular baixaria os dois")
                nomes = {e.split("?")[0].split("/static/")[-1] for e in lista}
                self.assertIn("interno/arquiteto/palco.js", nomes)
                for nome in nomes:
                    self.assertTrue(finders.find(nome), f"{nome} não existe")

    @override_settings(DEBUG=False)
    def test_em_producao_vai_o_endereco_com_a_versao_que_o_import_pede(self):
        import tempfile
        with tempfile.TemporaryDirectory() as raiz:
            pasta = Path(raiz) / "x"
            pasta.mkdir()
            (pasta / "a.js").write_text('import { b } from "./b.js?v=77"; import "../y/c.js?v=77";', encoding="utf-8")
            (pasta / "b.js").write_text('import { c } from "../y/c.js?v=77"; export const b = 1;', encoding="utf-8")
            (Path(raiz) / "y").mkdir()
            (Path(raiz) / "y" / "c.js").write_text("export const c = 1;", encoding="utf-8")
            with override_settings(STATIC_ROOT=raiz):
                lista = self._lista("x/a.js")
        self.assertEqual(len(lista), 3, lista)
        self.assertEqual(sum(e.endswith("x/b.js?v=77") for e in lista), 1)
        self.assertEqual(sum(e.endswith("y/c.js?v=77") for e in lista), 1)


class CuidadosDoCelularTests(SimpleTestCase):
    """O que já derrubou o 3D ou confundiu a mão não pode voltar."""

    def ler(self, nome):
        return (PASTA / nome).read_text(encoding="utf-8")

    def test_o_gerador_de_pecas_nao_e_baixado_duas_vezes(self):
        for pagina in ("arquiteto_editor", "arquiteto_fabrica", "arquiteto_passeio"):
            self.assertNotIn("data-gerador", (RAIZ / "templates" / f"{pagina}.html").read_text(encoding="utf-8"))
        self.assertRegex(self.ler("palco.js"), r'from "\.\./montar3d-gerador\.js"')

    def test_o_palco_se_recupera_quando_o_video_cai(self):
        palco = self.ler("palco.js")
        for sinal in ("webglcontextlost", "webglcontextrestored", "anotarQueda", "pagehide"):
            self.assertIn(sinal, palco)

    def test_a_foto_e_a_sala_inteira_de_qualquer_tela(self):
        """Guardar com a Planta aberta punha na capa um pedaço do chão; a pé, a lente larga encolhia a sala."""
        foto = self.ler("palco.js").split("async function foto(", 1)[-1][:1600]
        self.assertIn('modo = outroModo || (outra ? "volta" : modo)', foto)
        self.assertIn("camera.fov = lente()", foto)

    def test_o_relogio_do_toque_e_o_do_dedo(self):
        self.assertNotIn("agora = performance.now(); if (veio", self.ler("dedos.js"))
