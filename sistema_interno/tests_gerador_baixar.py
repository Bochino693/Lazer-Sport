"""O download do GERADOR pelo painel: a "pasta com senha".

O programa de Windows (Gerador Lazer & Sport) não tem link público: quem
baixa é o superadministrador, logado no painel interno. Estes testes
conferem a porta -- quem passa, quem é barrado ANTES de o site falar com o
GitHub, e que o link que sai é o temporário (o token nunca aparece).

O GitHub é simulado (core.tests_gerador_apk.github_com_o_app).
"""

from unittest import mock

from django.contrib.auth import get_user_model
from django.test import TestCase, override_settings

from core.tests_gerador_apk import LINK_TEMPORARIO, _Resp, github_com_o_app

from .permissoes import atribuir_funcoes

INTERNO = {"HTTP_HOST": "interno.testserver"}
ROTA = "/site/licencas/gerador/"
ROTA_ZIP = "/site/licencas/gerador/zip/"
GITHUB = "core.gerador_apk.requests.get"


@override_settings(
    ALLOWED_HOSTS=["interno.testserver", "testserver"],
    GERADOR_GITHUB_TOKEN="tok-secreto",
    GERADOR_APP_URL="",
)
class BaixarOGeradorTests(TestCase):
    @classmethod
    def setUpTestData(cls):
        User = get_user_model()
        cls.dono = User.objects.create_superuser("dono", "dono@exemplo.test", "senha-forte-1")
        cls.gestora = User.objects.create_user("gestora", "gestora@exemplo.test", "senha-forte-2")
        atribuir_funcoes(cls.gestora, ["gestao"])
        cls.cliente = User.objects.create_user("cliente", "cliente@exemplo.test", "senha-forte-3")

    # ---------------------------------------------------------- quem passa

    def test_superadministrador_recebe_o_link_temporario(self):
        self.client.force_login(self.dono)
        chamadas = []
        with mock.patch(GITHUB, side_effect=github_com_o_app(chamadas)):
            r = self.client.get(ROTA, **INTERNO)
        self.assertEqual(r.status_code, 302)
        self.assertEqual(r["Location"], LINK_TEMPORARIO)
        self.assertEqual(r["Cache-Control"], "no-store")
        self.assertEqual(r["Referrer-Policy"], "no-referrer")
        self.assertTrue(chamadas[1][0].endswith("/releases/assets/101"), "o botão principal entrega o .exe")
        self.assertNotIn("tok-secreto", r["Location"] + r.content.decode())

    def test_zip_tem_a_mesma_porta(self):
        self.client.force_login(self.dono)
        chamadas = []
        with mock.patch(GITHUB, side_effect=github_com_o_app(chamadas)):
            r = self.client.get(ROTA_ZIP, **INTERNO)
        self.assertEqual(r["Location"], LINK_TEMPORARIO)
        self.assertTrue(chamadas[1][0].endswith("/releases/assets/103"))

    # ---------------------------------------------------------- quem é barrado

    def _barrado(self, rota=ROTA, **extra):
        """Pede o download e garante que o site NEM falou com o GitHub."""
        with mock.patch(GITHUB) as github:
            r = self.client.get(rota, **extra)
        github.assert_not_called()
        self.assertNotEqual(r.get("Location", ""), LINK_TEMPORARIO)
        return r

    def test_sem_login_vai_para_o_login_do_painel(self):
        for rota in (ROTA, ROTA_ZIP):
            with self.subTest(rota=rota):
                r = self._barrado(rota, **INTERNO)
                self.assertEqual(r.status_code, 302)
                self.assertEqual(r["Location"], "/login/inner/")

    def test_equipe_que_nao_e_superadministrador_nao_baixa(self):
        self.client.force_login(self.gestora)
        r = self._barrado(**INTERNO)
        self.assertEqual(r.status_code, 302)
        self.assertNotIn("github", r["Location"])

    def test_cliente_do_site_nao_baixa(self):
        self.client.force_login(self.cliente)
        r = self._barrado(**INTERNO)
        self.assertEqual(r["Location"], "/login/inner/")

    def test_fora_do_painel_interno_o_endereco_nao_existe(self):
        # Mesmo o dono: pelo site público (sem o subdomínio interno) essa rota
        # não existe -- endereço desconhecido lá cai na loja, como qualquer outro.
        self.client.force_login(self.dono)
        r = self._barrado()
        self.assertEqual(r.status_code, 302)
        self.assertNotIn("github", r["Location"])
        self.assertNotIn("licencas", r["Location"])

    def test_so_get(self):
        self.client.force_login(self.dono)
        with mock.patch(GITHUB) as github:
            r = self.client.post(ROTA, **INTERNO)
        github.assert_not_called()
        self.assertEqual(r.status_code, 405)

    # ---------------------------------------------------------- quando o GitHub falha

    def test_github_recusando_volta_para_as_licencas_com_o_motivo(self):
        self.client.force_login(self.dono)
        with mock.patch(GITHUB, return_value=_Resp(404)):
            r = self.client.get(ROTA, follow=True, **INTERNO)
        self.assertEqual(r.redirect_chain, [("/site/licencas/", 302)])
        pagina = r.content.decode()
        self.assertIn("Não deu para baixar o Gerador agora", pagina)
        self.assertIn("GERADOR_GITHUB_TOKEN", pagina)
        self.assertNotIn("tok-secreto", pagina)

    # ---------------------------------------------------------- o login devolve para as licenças

    def test_quem_chegou_sem_login_cai_nas_licencas_depois_de_entrar(self):
        self._barrado(**INTERNO)
        r = self.client.post("/login/inner/", {"login": "dono", "password": "senha-forte-1"}, **INTERNO)
        self.assertEqual(r.status_code, 302)
        self.assertEqual(r["Location"], "/site/licencas/")
        # ...e só dessa vez: o próximo login volta ao normal.
        self.client.logout()
        r = self.client.post("/login/inner/", {"login": "dono", "password": "senha-forte-1"}, **INTERNO)
        self.assertNotEqual(r["Location"], "/site/licencas/")

    def test_login_normal_nao_muda(self):
        r = self.client.post("/login/inner/", {"login": "dono", "password": "senha-forte-1"}, **INTERNO)
        self.assertEqual(r.status_code, 302)
        self.assertNotEqual(r["Location"], "/site/licencas/")

    def test_a_marca_nao_leva_quem_nao_e_superadministrador_as_licencas(self):
        self._barrado(**INTERNO)
        r = self.client.post("/login/inner/", {"login": "gestora", "password": "senha-forte-2"}, **INTERNO)
        self.assertEqual(r.status_code, 302)
        self.assertNotEqual(r["Location"], "/site/licencas/")

    # ---------------------------------------------------------- o botão da tela

    def test_botao_da_tela_aponta_para_a_porta_com_login(self):
        self.client.force_login(self.dono)
        pagina = self.client.get("/site/licencas/", **INTERNO).content.decode()
        # É download: a navegação suave do painel (que busca telas por fetch)
        # não pode pegar esses dois links, senão o redirecionamento quebra.
        self.assertIn(f'href="{ROTA}" rel="noopener" data-no-soft-nav="true"', pagina)
        self.assertIn(f'href="{ROTA_ZIP}" rel="noopener" data-no-soft-nav="true"', pagina)
        self.assertIn("Download protegido", pagina)
        self.assertIn("interno/games.css", pagina, "o cabeçalho desta tela usa a folha das telas de jogos")
        self.assertNotIn("releases/latest/download", pagina, "o link público do GitHub não pode voltar para a tela")

    @override_settings(GERADOR_APP_URL="https://exemplo.com/emergencia/Gerador.exe")
    def test_saida_de_emergencia_troca_o_botao(self):
        self.client.force_login(self.dono)
        pagina = self.client.get("/site/licencas/", **INTERNO).content.decode()
        self.assertIn('href="https://exemplo.com/emergencia/Gerador.exe"', pagina)
        self.assertNotIn(f'href="{ROTA_ZIP}"', pagina)
        self.assertNotIn("Download protegido", pagina)
