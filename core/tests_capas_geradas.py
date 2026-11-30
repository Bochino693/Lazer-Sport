"""As capas ilustradas dos jogos (LEIA-ME-V10, seção 166).

O que se garante: toda cena (um gênero) e todo estilo (a geração do console) desenham uma capa
quadrada, leve e em WebP; a semente varia a capa e o mesmo jogo dá sempre a mesma; a assinatura
muda com o nome, o gênero, o console, a cor e o "Gerar outra"; a capa ENVIADA pela equipe sempre
vence (a que sumiu com o Cloudinary, a dos jogos livres e a do antigo "Criar capa" não); a rota
preguiçosa desenha uma vez, guarda no banco e redireciona; o painel mostra a prévia, salva sem
capa enviada, guarda a variação e volta para a ilustrada ao tirar a enviada.
"""

from io import BytesIO
from unittest import mock

from django.contrib.auth.models import User
from django.core.cache import cache
from django.core.files.uploadedfile import SimpleUploadedFile
from django.test import TestCase, override_settings

from . import capas_geradas
from .models import ArquivoEmulador, ArquivoNoBanco, JogoCadastrado


def _dados(**extra):
    base = {"nome": "Corrida Teste", "slug": "corrida-teste", "categoria": "corrida", "sistema": "", "cor": "#ff3df2",
            "semente": 0, "licenca": "", "plataforma_nome": ""}
    base.update(extra)
    return base


def _imagem(bruto):
    from PIL import Image

    return Image.open(BytesIO(bruto))


def _jogo(**extra):
    base = {"nome": "Turbo Teste", "slug": "turbo-teste", "categoria": "corrida", "sistema": "psx", "cor": "#4f7cff",
            "ativo": True, "particular": False}
    base.update(extra)
    jogo = JogoCadastrado.objects.create(**base)
    ArquivoEmulador.objects.create(jogo=jogo, nome="jogo.bin", papel="jogo", tamanho=1, lote="t", chave="t/jogo.bin")
    return jogo


class DesenhoTests(TestCase):
    def test_toda_cena_desenha_uma_capa_quadrada_leve_em_webp(self):
        for cena in capas_geradas.CENAS:
            with self.subTest(cena=cena):
                categoria = cena if cena != "paisagem" else ""
                bruto = capas_geradas.capa(_dados(categoria=categoria, slug=f"jogo-{cena}"))
                imagem = _imagem(bruto)
                self.assertEqual((imagem.size, imagem.format), ((640, 640), "WEBP"))
                self.assertLess(len(bruto), 80 * 1024)

    def test_toda_variante_de_cena_desenha(self):
        # as variantes que o motivo do jogo livre escolhe (e a semente, nos outros)
        for categoria, variantes in (("puzzle", capas_geradas._PUZZLES), ("arcade", ("synthwave", "tijolos", "bolhas", "cobra")),
                                     ("acao", ("ceu", "lagoa", "meteoro"))):
            for variante in variantes:
                with self.subTest(categoria=categoria, variante=variante):
                    bruto = capas_geradas.capa(_dados(categoria=categoria, variante=variante))
                    self.assertEqual(_imagem(bruto).size, (640, 640))
        self.assertEqual(capas_geradas.variante_do_livre("jogo-2048"), "pecas")
        self.assertEqual(capas_geradas.variante_do_livre("nao-e-livre"), "")

    def test_todo_estilo_de_console_desenha(self):
        # um console de cada geração: 8 bits, os portáteis de uma cor, 16 bits, 3D, fliperama, liso e HTML5
        for sistema in ("nes", "gb", "vb", "snes", "psx", "arcade", "psp", ""):
            with self.subTest(sistema=sistema):
                bruto = capas_geradas.capa(_dados(sistema=sistema, categoria="plataforma"))
                self.assertEqual(_imagem(bruto).size, (640, 640))
                self.assertLess(len(bruto), 80 * 1024)
        self.assertEqual(capas_geradas.estilo_de("gb"), "gb")
        self.assertEqual(capas_geradas.estilo_de("n64"), "3d")
        self.assertEqual(capas_geradas.estilo_de("segaMD"), "16bits")
        self.assertEqual(capas_geradas.estilo_de(""), "html")

    def test_o_mesmo_jogo_da_a_mesma_capa_e_a_semente_e_o_slug_variam(self):
        primeira = capas_geradas.desenhar(_dados()).tobytes()
        self.assertEqual(primeira, capas_geradas.desenhar(_dados()).tobytes())
        self.assertNotEqual(primeira, capas_geradas.desenhar(_dados(semente=1)).tobytes())
        self.assertNotEqual(primeira, capas_geradas.desenhar(_dados(slug="outra-corrida")).tobytes())

    def test_sem_genero_o_tema_vem_da_plataforma(self):
        self.assertEqual(capas_geradas.tema_da_cena(_dados(categoria="", sistema="psx")), "paisagem")
        self.assertEqual(capas_geradas.tema_da_cena(_dados(categoria="", sistema="arcade")), "arcade")
        self.assertEqual(capas_geradas.tema_da_cena(_dados(categoria="outros", sistema="")), "paisagem")

    def test_a_assinatura_muda_com_o_que_muda_a_capa(self):
        base = capas_geradas.assinatura(_dados())
        for campo, valor in (("nome", "Outro"), ("categoria", "rpg"), ("sistema", "nes"), ("cor", "#123456"),
                             ("semente", 3), ("licenca", "MIT")):
            with self.subTest(campo=campo):
                self.assertNotEqual(base, capas_geradas.assinatura(_dados(**{campo: valor})))
        self.assertEqual(base, capas_geradas.assinatura(_dados(plataforma_nome="PlayStation")))

    def test_o_titulo_quebra_equilibrado(self):
        from PIL import Image, ImageDraw

        d = ImageDraw.Draw(Image.new("L", (8, 8)))
        f = capas_geradas.fonte("titan_one.ttf", 100)
        linhas = capas_geradas._quebrar(d, "Herói de 8 Bits", f, 552)
        self.assertEqual(linhas, ["Herói de", "8 Bits"])

    def test_a_capa_pequena_do_cartao(self):
        self.assertEqual(capas_geradas.pequena("/midia/capa-gerada/x/abcd1234.webp"), "/midia/capa-gerada/x/abcd1234.w320.webp")
        self.assertEqual(capas_geradas.pequena("/midia/capa-gerada/x/abcd1234.w320.webp"), "/midia/capa-gerada/x/abcd1234.w320.webp")
        self.assertEqual(capas_geradas.pequena("/midia/banco/jogos/capas/a.webp"), "/midia/banco/jogos/capas/a.webp.w320.webp")
        self.assertEqual(capas_geradas.pequena("/static/site/arena/capas/x.webp"), "/static/site/arena/capas/x.webp")
        self.assertEqual(capas_geradas.pequena(""), "")


class QualCapaVaiTests(TestCase):
    def test_a_capa_enviada_vence(self):
        jogo = JogoCadastrado(nome="Jogo", slug="jogo", capa="banco/jogos/capas/foto-da-equipe_abc123.webp")
        self.assertIn("/midia/banco/jogos/capas/foto-da-equipe_abc123.webp", jogo.capa_url)
        self.assertTrue(jogo.tem_capa_enviada)

    def test_sem_capa_enviada_a_ilustrada(self):
        jogo = JogoCadastrado(nome="Jogo", slug="jogo", capa="")
        self.assertEqual(jogo.capa_enviada_url, "")
        self.assertEqual(jogo.capa_url, f"/midia/capa-gerada/jogo/{capas_geradas.assinatura(capas_geradas.dados_do_jogo(jogo))}.webp")

    def test_as_capas_feitas_por_codigo_dao_lugar_a_ilustrada(self):
        # a dos jogos livres (seção 163) e a do antigo "Criar capa" do painel (o tema do console e o nome)
        for nome in ("banco/jogos/capas/livre-jogo-abc12345_x1y2z3.webp", "banco/jogos/capas/capa-gerada_k3j2h1.png"):
            with self.subTest(nome=nome):
                jogo = JogoCadastrado(nome="Jogo", slug="jogo", capa=nome)
                self.assertEqual(jogo.capa_enviada_url, "")
                self.assertTrue(jogo.capa_url.startswith("/midia/capa-gerada/jogo/"))
        # "<slug>.webp" só é nossa no jogo livre (a importação antiga); num jogo da equipe é a capa dela
        self.assertTrue(JogoCadastrado(nome="J", slug="jogo", capa="banco/jogos/capas/jogo.webp").tem_capa_enviada)
        self.assertFalse(JogoCadastrado(nome="J", slug="jogo", licenca="MIT", capa="banco/jogos/capas/jogo.webp").tem_capa_enviada)


class RotaPreguicosaTests(TestCase):
    def setUp(self):
        cache.clear()
        self.jogo = _jogo()

    def _url(self, jogo=None, fim=".webp"):
        jogo = jogo or self.jogo
        return f"/midia/capa-gerada/{jogo.slug}/{capas_geradas.assinatura(capas_geradas.dados_do_jogo(jogo))}{fim}"

    def test_desenha_uma_vez_guarda_no_banco_e_redireciona(self):
        resposta = self.client.get(self._url())
        self.assertEqual(resposta.status_code, 302)
        self.jogo.refresh_from_db()
        self.assertTrue(self.jogo.capa_gerada.name.startswith("banco/jogos/capas-geradas/turbo-teste-"))
        self.assertIn(self.jogo.capa_gerada.name, resposta["Location"])
        foto = self.client.get(resposta["Location"])
        self.assertEqual((foto.status_code, foto["Content-Type"]), (200, "image/webp"))
        # a segunda vez só redireciona (nada de desenhar de novo)
        with mock.patch.object(capas_geradas, "capa", side_effect=AssertionError("desenhou de novo")):
            self.assertEqual(self.client.get(self._url()).status_code, 302)
        # e o cartão já aponta para a guardada, sem passar pela rota
        self.assertIn("/midia/banco/jogos/capas-geradas/", self.jogo.capa_url)

    def test_a_do_cartao_em_320(self):
        resposta = self.client.get(self._url(fim=".w320.webp"))
        self.assertEqual(resposta.status_code, 302)
        self.assertTrue(resposta["Location"].endswith(".webp.w320.webp"))
        foto = self.client.get(resposta["Location"])
        self.assertEqual(_imagem(b"".join(foto.streaming_content) if foto.streaming else foto.content).size, (320, 320))
        self.assertEqual(self.client.get(self._url(fim=".w333.webp")).status_code, 404)

    def test_mudou_o_nome_a_capa_e_refeita_e_a_velha_sai(self):
        capas_geradas.garantir(self.jogo)
        velha = self.jogo.capa_gerada.name
        url_velha = self._url()
        JogoCadastrado.objects.filter(pk=self.jogo.pk).update(nome="Turbo Teste 2")
        self.jogo.refresh_from_db()
        self.assertTrue(self.jogo.capa_url.startswith("/midia/capa-gerada/"))  # ainda não desenhada
        # o endereço velho (do catálogo guardado) leva ao novo
        resposta = self.client.get(url_velha)
        self.assertEqual((resposta.status_code, resposta["Location"]), (302, self._url()))
        self.assertTrue(capas_geradas.garantir(self.jogo))
        self.assertNotEqual(self.jogo.capa_gerada.name, velha)
        self.assertFalse(ArquivoNoBanco.objects.filter(nome=velha).exists())
        self.assertFalse(capas_geradas.garantir(self.jogo))  # em dia: nada a fazer

    def test_jogo_particular_e_endereco_estranho_nao_abrem(self):
        particular = _jogo(slug="so-equipe", particular=True)
        self.assertEqual(self.client.get(self._url(particular)).status_code, 404)
        staff = User.objects.create_user("equipe", password="x", is_staff=True)
        self.client.force_login(staff)
        self.assertEqual(self.client.get(self._url(particular)).status_code, 302)
        self.assertEqual(self.client.get("/midia/capa-gerada/turbo-teste/naoehex1.webp").status_code, 404)
        self.assertEqual(self.client.get("/midia/capa-gerada/nao-existe/abcd1234.webp").status_code, 404)

    def test_fila_cheia_vira_503_curto(self):
        with mock.patch.object(capas_geradas, "garantir", side_effect=capas_geradas.SemVez()):
            resposta = self.client.get(self._url())
        self.assertEqual((resposta.status_code, resposta["Retry-After"]), (503, "2"))

    def test_preparar_todas_desenha_as_que_faltam(self):
        outro = _jogo(slug="outro-jogo", nome="Outro Jogo", categoria="")
        self.assertEqual(capas_geradas.preparar_todas(), 2)
        self.assertEqual(capas_geradas.preparar_todas(), 0)
        outro.refresh_from_db()
        self.assertTrue(outro.capa_gerada)

    def test_o_portal_mostra_a_ilustrada_com_a_versao_do_cartao(self):
        resposta = self.client.get("/jogos/?estante=psx")
        cartao = next(c for c in resposta.context["todos"] if c["slug"] == "turbo-teste")
        self.assertEqual(cartao["capa"], self._url())
        self.assertEqual(cartao["capa_p"], self._url(fim=".w320.webp"))
        self.assertContains(resposta, self._url(fim=".w320.webp"))


HOST = "interno.testserver"


@override_settings(ALLOWED_HOSTS=["interno.testserver", "testserver"], CAPAS_ILUSTRADAS_AO_SALVAR=True)
class PainelTests(TestCase):
    def setUp(self):
        cache.clear()
        self.super = User.objects.create_superuser("chefe", "chefe@example.com", "senha-segura")
        self.client.force_login(self.super)

    def post(self, dados):
        return self.client.post("/site/jogos/", dados, HTTP_HOST=HOST, HTTP_X_REQUESTED_WITH="XMLHttpRequest")

    def dados(self, **extra):
        base = {"action": "salvar", "nome": "Corrida Maluca", "slug": "corrida-maluca", "cor": "#22d3ee", "ordem": "10",
                "ativo": "on", "proporcao": "paisagem", "endereco": "https://jogos.exemplo.com/corrida/index.html",
                "categoria": "corrida", "particular": "", "declaracao_direitos": "on"}
        base.update(extra)
        return base

    def test_a_previa_desenha_sem_guardar(self):
        antes = ArquivoNoBanco.objects.count()
        resposta = self.post({"action": "capa_previa", "nome": "Lenda Nova", "categoria": "rpg", "sistema": "n64",
                              "cor": "#ff0000", "capa_semente": "2"})
        self.assertEqual(resposta.status_code, 200)
        imagem = resposta.json()["imagem"]
        self.assertTrue(imagem.startswith("data:image/webp;base64,"))
        self.assertEqual(ArquivoNoBanco.objects.count(), antes)
        # categoria e console fora da lista não quebram: viram "sem gênero" e HTML5
        self.assertEqual(self.post({"action": "capa_previa", "nome": "X", "categoria": "<b>", "sistema": "zzz"}).status_code, 200)

    def test_salvar_sem_capa_enviada_desenha_a_ilustrada_e_guarda_a_variacao(self):
        resposta = self.post(self.dados(capa_semente="4"))
        self.assertEqual(resposta.status_code, 200, resposta.content)
        jogo = JogoCadastrado.objects.get(slug="corrida-maluca")
        self.assertEqual(jogo.capa_semente, 4)
        self.assertFalse(jogo.capa)
        self.assertTrue(jogo.capa_gerada.name.startswith("banco/jogos/capas-geradas/corrida-maluca-"))
        self.assertIn(jogo.capa_gerada.name, resposta.json()["jogo"]["capa"])
        self.assertEqual(resposta.json()["jogo"]["capa_enviada"], "")
        # "Gerar outra": outra variação, outra capa
        velha = jogo.capa_gerada.name
        self.post(self.dados(id=jogo.pk, capa_semente="5"))
        jogo.refresh_from_db()
        self.assertNotEqual(jogo.capa_gerada.name, velha)

    def test_a_enviada_vence_e_tirar_volta_para_a_ilustrada(self):
        from PIL import Image

        saida = BytesIO()
        Image.new("RGB", (64, 64), (200, 30, 30)).save(saida, format="PNG")
        self.post(self.dados(capa=SimpleUploadedFile("arte-propria.png", saida.getvalue(), content_type="image/png")))
        jogo = JogoCadastrado.objects.get(slug="corrida-maluca")
        self.assertTrue(jogo.tem_capa_enviada)
        self.assertEqual(jogo.capa_url, jogo.capa_enviada_url)
        resposta = self.post(self.dados(id=jogo.pk, **{"capa-clear": "on"}))
        self.assertEqual(resposta.status_code, 200, resposta.content)
        jogo.refresh_from_db()
        self.assertFalse(jogo.capa)
        self.assertIn("capas-geradas", jogo.capa_url)

    def test_a_tela_avisa_sobre_o_direito_de_usar_a_imagem(self):
        resposta = self.client.get("/site/jogos/", HTTP_HOST=HOST)
        self.assertContains(resposta, "Use só imagem que você tem direito de usar (arte própria ou licenciada). "
                                      "Capa oficial de jogo comercial é protegida.")
        self.assertContains(resposta, "Gerar outra")
        self.assertContains(resposta, "Enviar capa")
        self.assertNotContains(resposta, "Escolha a foto de capa (passo 2)")
