"""O link do termo de exclusividade: um só, o mesmo até vencer (LEIA-ME-V10, seção 173).

A tela do termo (RH > colaborador > Termo) pedia um link NOVO a cada
abertura -- e de novo a cada vez que o relógio chegava perto do fim --:
voltar à tela, atualizar ou abrir em outro PC trocava o link e recomeçava
as 24 horas, e todos os links velhos continuavam valendo. Agora é como o
contrato do cliente (seção 172): o link vigente volta igual; depois das 24
horas sai UM novo; o "Link novo" (com a confirmação) troca antes e derruba
o anterior. Dados SINTÉTICOS; o relógio adiantado com `mock.patch`.
"""

from pathlib import Path
from unittest import mock

from django.test import Client, TestCase

from . import termo as svc
from .apoio_testes import INTERNO, criar_colaborador, criar_conta

AGORA = 1_800_000_000
DIA = 24 * 60 * 60
RAIZ = Path(__file__).resolve().parent


def no_relogio(segundos):
    return mock.patch("django.core.signing.time.time", return_value=AGORA + segundos)


class LinkUnicoDoTermoTests(TestCase):
    @classmethod
    def setUpTestData(cls):
        cls.gestora = criar_conta("gestora-link-termo", "gestao")
        cls.outra = criar_conta("gestora-outro-pc", "gestao")
        cls.c = criar_colaborador(1)

    def setUp(self):
        self.pc1, self.pc2 = Client(), Client()
        self.pc1.force_login(self.gestora)
        self.pc2.force_login(self.outra)
        self.url = f"/rh/colaboradores/{self.c.pk}/termo/"
        self.pc1.post(self.url, {"action": "gerar"}, **INTERNO)
        self.termo = svc.termo_atual(self.c)

    def pedir(self, pc, **dados):
        corpo = pc.post(self.url, {"action": "link", **dados}, **INTERNO).json()
        self.assertEqual(corpo["status"], "sucesso", corpo)
        return corpo

    def caminho(self, corpo):
        return corpo["link"].split("testserver", 1)[1]

    def test_voltar_atualizar_e_outro_pc_recebem_o_mesmo_link(self):
        with no_relogio(0):
            um = self.pedir(self.pc1)
        with no_relogio(60):
            voltou = self.pedir(self.pc1)          # voltou à tela / atualizou
        with no_relogio(3600):
            outro_pc = self.pedir(self.pc2)
        with no_relogio(DIA - 5):
            quase = self.pedir(self.pc1)           # antes, perto do fim já trocava
        for corpo in (voltou, outro_pc, quase):
            self.assertEqual(corpo["link"], um["link"])
            self.assertEqual(corpo["expira_em"], (AGORA + DIA) * 1000)
            self.assertEqual(corpo["numero"], 1)
            self.assertFalse(corpo["novo"])
        self.assertTrue(um["novo"])
        self.assertIn("expira_texto", um)
        self.termo.refresh_from_db()
        self.assertEqual(self.termo.links_gerados, 1)

    def test_vencido_sai_um_so_para_todos(self):
        with no_relogio(0):
            um = self.pedir(self.pc1)
        with no_relogio(DIA + 2):
            dois = self.pedir(self.pc2)
            tres = self.pedir(self.pc1)
        self.assertNotEqual(dois["link"], um["link"])
        self.assertEqual(tres["link"], dois["link"])
        self.assertEqual((dois["numero"], tres["numero"]), (2, 2))
        self.assertTrue(dois["novo"])
        self.assertFalse(tres["novo"])

    def test_link_novo_troca_e_o_anterior_deixa_de_valer(self):
        with no_relogio(0):
            um = self.pedir(self.pc1)
        with no_relogio(120):
            novo = self.pedir(self.pc2, novo="1")
            de_novo = self.pedir(self.pc1)
            self.assertNotEqual(novo["link"], um["link"])
            self.assertEqual(de_novo["link"], novo["link"])
            self.assertEqual(novo["numero"], 2)
            self.assertEqual(svc.ler_link(self.caminho(um).rstrip("/").rsplit("/", 1)[1]).motivo, "link")
            anonimo = Client()
            pagina = anonimo.get(self.caminho(um), **INTERNO)
            self.assertEqual(pagina.status_code, 410)
            self.assertContains(pagina, "Este link foi trocado", status_code=410)
            envio = anonimo.post(self.caminho(um), {"nome": "X Y"}, HTTP_ACCEPT="application/json", **INTERNO)
            self.assertEqual(envio.status_code, 410)
            self.assertIn("gerou um link novo", envio.json()["msg"])
            self.assertEqual(anonimo.get(self.caminho(novo), **INTERNO).status_code, 200)
        self.termo.refresh_from_db()
        self.assertEqual(self.termo.situacao, "enviado")

    def test_a_tela_nao_troca_o_link_sozinha_e_pergunta_antes_do_link_novo(self):
        js = (RAIZ / "static" / "rh" / "rh.js").read_text(encoding="utf-8")
        self.assertNotIn("resta <= 5) pedir()", js)
        self.assertIn("resta === 0", js)
        self.assertIn('dados.set("novo", "1")', js)
        self.assertIn("Gerar um link novo?", js)
        self.assertNotIn('addEventListener("click", pedir)', js)
