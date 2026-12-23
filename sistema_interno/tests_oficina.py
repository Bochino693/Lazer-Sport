"""O montador de objetos por dentro (LEIA-ME-V10, seção 209): as contas em Node, a limpeza do objeto e o acervo.

Cada parte de tests_js/oficina.mjs é um teste: "Nos 4 cantos" no milímetro, em
toda a volta, alinhar e distribuir, o ímã, o documento, o objeto dentro do
espaço, a frente da máquina, as ferramentas ligadas no editor do espaço e a
volta da queda do vídeo. Todas têm caso que falha (a conta de antes reprova).
"""
import json
import shutil
import subprocess
from pathlib import Path

from django.contrib.auth.models import User
from django.template import Context, Template
from django.test import RequestFactory, SimpleTestCase, TestCase, override_settings

from core import arena
from core.models import MontagemTresD

from . import acervo_3d
from .arquiteto import maquinas, oficina
from .tests_montar_3d import maquina, poste

RAIZ = Path(__file__).resolve().parent


class ContasEmNodeTests(SimpleTestCase):
    def rodar(self, parte):
        node = shutil.which("node")
        if not node:
            self.skipTest("Instale o Node para conferir as contas do montador")
        r = subprocess.run([node, str(RAIZ / "tests_js" / "oficina.mjs"), parte], capture_output=True, text=True, timeout=240)
        self.assertEqual(r.returncode, 0, r.stdout[-3000:] + r.stderr[-1500:])
        self.assertIn("0 erradas", r.stdout)

    def test_nos_4_cantos_fica_igual_no_milimetro(self):
        self.rodar("cantos")

    def test_em_toda_a_volta_nas_pontas_e_nos_meios(self):
        self.rodar("volta")

    def test_alinhar_distribuir_repetir_e_espelhar(self):
        self.rodar("alinhar")

    def test_o_ima_encosta_na_borda_certa(self):
        self.rodar("ima")

    def test_o_documento_vai_e_volta_igual(self):
        self.rodar("documento")

    def test_o_objeto_entra_no_espaco(self):
        self.rodar("espaco")

    def test_a_maquina_nunca_fica_de_frente_para_a_parede(self):
        self.rodar("lugar")

    def test_as_ferramentas_dentro_do_editor_do_espaco(self):
        self.rodar("noespaco")

    def test_a_queda_do_video_nao_deixa_a_maquina_preta(self):
        self.rodar("queda")

    def test_uma_parte_que_nao_existe_reprova(self):
        with self.assertRaises(AssertionError):
            self.rodar("nao-existe")


class LimparTests(SimpleTestCase):
    def test_so_entra_o_que_o_montador_conhece(self):
        limpo = oficina.limpar([
            {"tipo": "ficha", "v": 2, "tema": "foguete", "lado": "maquinas", "arranjos": {"a1": {"tipo": "cantos", "base": "b", "recuo": 999, "quantos": 4, "veneno": 1}, "a2": {"tipo": "cantos", "base": "sumiu"}}},
            poste("b", 0, 0), poste("p", 1, 1, arr="a1", lugar="0", liga="l1", oculto=True), poste("q", 1, 1, arr="a2", lugar="0"), poste("b", 3, 3),
            maquina(cores={"cor": "#2563EB", "led": "url(x)", "outra": "#ffffff"}, faces={"letreiro": {"imagem": 7}, "frente": {"imagem": True}, "lado": {"cor": "javascript:alert(1)"}, "painel": {"texto": "OLÁ"}}, liso="sim", estimada=True),
            maquina("m2", modelo="nao-existe"), {"tipo": "foguete", "id": "z"}, "texto solto",
            {"id": "g1", "tipo": "arquivo", "de": "fabrica", "ref": "strike-kids", "x": 0, "y": 0, "z": 9999, "w": 1, "d": 1, "h": 1, "s": 50, "tema": "#22C55E"},
            {"id": "g2", "tipo": "arquivo", "de": "fabrica", "ref": "../../segredo", "w": 1, "d": 1, "h": 1}, {"id": "g3", "tipo": "arquivo", "de": "modulo", "ref": "abc", "w": 1, "d": 1, "h": 1},
        ])
        ficha, por = limpo[0], {o["id"]: o for o in limpo[1:]}
        self.assertEqual(set(por), {"b", "p", "q", "m1", "g1"})
        self.assertEqual((ficha["tema"], ficha["lado"]), ("selva", "maquinas"))
        self.assertEqual(ficha["arranjos"], {"a1": {"tipo": "cantos", "base": "b", "recuo": 20, "quantos": 4}})
        self.assertEqual((por["p"]["arr"], por["p"]["lugar"], por["p"]["liga"], por["p"]["oculto"]), ("a1", "0", "l1", True))
        self.assertNotIn("arr", por["q"])  # a base sumiu: a peça fica, solta
        self.assertEqual(por["m1"]["cores"], {"cor": "#2563eb"})
        self.assertEqual(por["m1"]["faces"], {"letreiro": {"imagem": 7}, "painel": {"texto": "OLÁ", "cor": "#ffffff", "fundo": "#17191e"}})
        self.assertEqual((por["m1"].get("liso"), por["m1"]["estimada"]), (None, True))
        self.assertEqual((por["g1"]["ref"], por["g1"]["s"], por["g1"]["tema"], por["g1"]["z"]), ("strike-kids", 20, "#22c55e", 250))

    def test_limpar_de_novo_nao_muda_nada(self):
        uma = oficina.limpar([{"tipo": "ficha"}, poste("a", 1, 1), maquina()])
        self.assertEqual(oficina.limpar(json.loads(json.dumps(uma))), uma)

    def test_vazio_torto_ou_grande_demais_nao_passa(self):
        for ruim in ([], None, {"objetos": []}, [{"tipo": "ficha"}], [{"tipo": "foguete", "id": "z"}], [poste(f"p{i}", 0, 0) for i in range(oficina.MAX_PECAS + 1)]):
            with self.assertRaises(oficina.ObjetoInvalido):
                oficina.limpar(ruim)

    def test_a_referencia_do_arquivo(self):
        self.assertEqual([oficina.referencia("fabrica", m["id"]) for m in arena.MODELOS_3D], [m["id"] for m in arena.MODELOS_3D])
        self.assertEqual((oficina.referencia("modulo", "7"), oficina.referencia("fabrica", "7"), oficina.referencia("outro", "7"), oficina.referencia("projeto", ""), oficina.referencia(None, None)), (7, None, None, None, None))

    def test_a_arte_da_face_na_maquina_que_ja_esta_no_espaco(self):
        """No espaço a máquina é uma peça e a arte é um número dividido por 10 mil: sem ler isso, ela voltava ao montador sem a arte."""
        no_espaco = {"id": "m", "tipo": "peca", "peca": {"tipo": "mq_simples-fliperama", "d": {"largura": 0.7, "arte_letreiro": 0.0012, "arte_frente": 3.2768, "lisa_lado": 5}}}
        solta = maquina(faces={"painel": {"imagem": 8}, "frente": {"cor": "#ffffff"}})
        self.assertEqual(oficina.imagens_do_objeto([no_espaco, solta, "torto", {"tipo": "peca", "peca": None}]), {12, 32768, 8})
        oficina.trocar_imagens([no_espaco, solta], {12: 40}, {40, 8})
        self.assertEqual(no_espaco["peca"]["d"], {"largura": 0.7, "arte_letreiro": 0.004, "lisa_lado": 5})  # trocou a 12 e tirou a que não é da casa
        self.assertEqual(solta["faces"], {"painel": {"imagem": 8}, "frente": {"cor": "#ffffff"}})


class MaquinasTests(SimpleTestCase):
    def test_a_galeria_diz_quando_a_medida_e_estimada(self):
        sem = maquinas.galeria([])
        self.assertTrue(sem)
        self.assertTrue(all(m["estimada"] and len(m["medidas"]) == 3 and min(m["medidas"]) > 0 for m in sem))
        slug, m = next((s, m) for s, m in maquinas.modelos().items() if m["id"])
        item = {"id": str(m["id"]), "nome": m["nome"], "medidas": [1.9, 0.8, 1.1], "medidas_reais": True, "capa": "/x.jpg"}
        achada = next(x for x in maquinas.galeria([item]) if x["modelo"] == slug)
        self.assertEqual((achada["estimada"], achada["medidas"], achada["produto"]), (False, [1.9, 0.8, 1.1], m["id"]))
        self.assertTrue(next(x for x in maquinas.galeria([{**item, "medidas_reais": False}]) if x["modelo"] == slug)["estimada"])
        self.assertTrue(maquinas.existe(slug))
        self.assertFalse(maquinas.existe("nao-existe"))


@override_settings(ROOT_URLCONF="sistema_interno.urls")
class AcervoTests(TestCase):
    def test_o_lado_e_o_tipo_pelo_nome(self):
        for nome, esperado in (("Brinquedão Selva", "brinquedos"), ("Piscina de bolinhas", "brinquedos"), ("Espaço Esportivo Modelo 1", "brinquedos"), ("Air Game Home", "maquinas"), ("Strike Kids", "maquinas"), ("Fliperama", "maquinas")):
            self.assertEqual(acervo_3d.classificar(nome)[0], esperado, nome)

    def test_a_porta_espaco_ou_objeto_na_lista(self):
        for i in range(3):
            MontagemTresD.objects.create(nome=f"Palco {i} <b>", pecas=[{"tipo": "ficha", "v": 2}, poste("a", 0, 0)], medidas=[3.5, 2, 2], ativo=i != 2)

        def html(busca="", chefe=True):
            pedido = RequestFactory().get("/arquiteto/" + busca)
            pedido.user = User(username="x", is_superuser=chefe)
            return Template("{% load oficina_extras %}{% espaco_ou_objeto %}").render(Context({"request": pedido}))

        fechada, aberta = html(), html("?ver=objetos")
        self.assertIn('id="eooObjetos" hidden', fechada)
        self.assertNotIn('id="eooObjetos" hidden', aberta)
        for tipo in ("brinquedao", "maquina", "zero"):
            self.assertIn(f"/montar/?tipo={tipo}", aberta)
        self.assertEqual(aberta.count("<article>"), 2)  # o que saiu do acervo não volta por aqui
        self.assertNotIn("<b>\"", aberta)
        self.assertIn("&lt;b&gt;", aberta)
        self.assertIn("?ver=montados", fechada)
        # o montador só abre para o superadministrador: o resto da equipe não vê porta que não abre
        self.assertEqual(html("?ver=objetos", chefe=False).strip(), "")
