"""A GALERIA DE JOGOS (LEIA-ME-V10, seções 155 e 156): a visibilidade com a declaração de
direitos e o APK de jogo HTML5 que vira jogo do site (e o nativo, recusado)."""

import shutil
import stat
import tempfile
import zipfile
from io import BytesIO
from unittest import mock

from django.contrib.auth.models import User
from django.core.files.storage import FileSystemStorage
from django.core.files.uploadedfile import SimpleUploadedFile
from django.test import TestCase, override_settings

from core import jogos_web
from core.models import ArquivoJogoWeb, JogoCadastrado

from .tests_jogos import HOST, PNG

INDEX = b"<!doctype html><html><head><title>Teste</title></head><body><canvas></canvas><script src='jogo.js'></script></body></html>"


def apk(arquivos=None, manifesto=True, links=()):
    saida = BytesIO()
    with zipfile.ZipFile(saida, "w", zipfile.ZIP_DEFLATED) as pacote:
        if manifesto:
            pacote.writestr("AndroidManifest.xml", b"\x03\x00\x08\x00manifesto")
        for nome, dados in (arquivos or {}).items():
            pacote.writestr(nome, dados)
        for nome in links:
            info = zipfile.ZipInfo(nome)
            info.external_attr = (stat.S_IFLNK | 0o777) << 16
            pacote.writestr(info, "/etc/passwd")
    return saida.getvalue()


APK_HTML5 = apk({
    "assets/www/index.html": INDEX,
    "assets/www/jogo.js": b"console.log('jogo');",
    "assets/www/img/heroi.png": PNG,
    "assets/www/leiame.exe": b"MZ nao entra",
    "classes.dex": b"dex",
})
APK_NATIVO = apk({"lib/arm64-v8a/libunity.so": b"\x7fELF", "assets/bin/Data/data.unity3d": b"x"})


@override_settings(ALLOWED_HOSTS=["interno.testserver", "testserver"])
class BaseGaleria(TestCase):
    def setUp(self):
        pasta = tempfile.mkdtemp()
        self.addCleanup(shutil.rmtree, pasta, ignore_errors=True)
        self.disco = FileSystemStorage(location=pasta, base_url="/media/")
        for modelo, campo in ((JogoCadastrado, "capa"), (JogoCadastrado, "poster"), (JogoCadastrado, "arquivo_html"),
                              (JogoCadastrado, "apk"), (JogoCadastrado, "versao_pc"), (ArquivoJogoWeb, "arquivo")):
            trocar = mock.patch.object(modelo._meta.get_field(campo), "storage", self.disco)
            trocar.start()
            self.addCleanup(trocar.stop)
        self.super = User.objects.create_superuser("chefe", "chefe@example.com", "senha-segura")

    def dados(self, **extra):
        base = {
            "action": "salvar", "nome": "Corrida Livre", "slug": "corrida-livre", "cor": "#22d3ee", "ordem": "10",
            "ativo": "on", "proporcao": "paisagem", "endereco": "https://jogos.exemplo.com/corrida/index.html",
            "capa": SimpleUploadedFile("capa.png", PNG, content_type="image/png"),
        }
        base.update(extra)
        return {k: v for k, v in base.items() if v is not None}

    def enviar(self, dados):
        self.client.force_login(self.super)
        return self.client.post("/site/jogos/", dados, HTTP_HOST=HOST, HTTP_X_REQUESTED_WITH="XMLHttpRequest")


class VisibilidadeTests(BaseGaleria):
    def test_sem_escolher_nasce_particular(self):
        resposta = self.enviar(self.dados())
        self.assertEqual(resposta.json()["status"], "sucesso", resposta.content)
        self.assertTrue(JogoCadastrado.objects.get().particular)

    def test_publico_sem_declaracao_fica_particular_sem_bloquear(self):
        resposta = self.enviar(self.dados(particular=""))
        self.assertEqual(resposta.json()["status"], "sucesso")
        self.assertIn("Ficou PARTICULAR", resposta.json()["msg"])
        jogo = JogoCadastrado.objects.get()
        self.assertTrue(jogo.particular)
        self.assertIsNone(jogo.declaracao_direitos_em)

    def test_publico_com_declaracao_grava_quem_e_quando(self):
        self.enviar(self.dados(particular="", declaracao_direitos="on"))
        jogo = JogoCadastrado.objects.get()
        self.assertFalse(jogo.particular)
        self.assertEqual(jogo.declaracao_direitos_por, self.super)
        self.assertIsNotNone(jogo.declaracao_direitos_em)

    def test_o_publico_antigo_continua_publico(self):
        jogo = JogoCadastrado.objects.create(nome="Antigo", slug="antigo", capa="x.png",
                                             endereco="https://jogos.exemplo.com/a/", particular=False)
        resposta = self.enviar(self.dados(id=str(jogo.pk), slug="antigo", nome="Antigo", particular=""))
        jogo.refresh_from_db()
        self.assertFalse(jogo.particular)
        self.assertIn("falta a declaração", resposta.json()["msg"])

    def test_a_tela_mostra_as_duas_opcoes_e_a_declaracao(self):
        self.client.force_login(self.super)
        html = self.client.get("/site/jogos/", HTTP_HOST=HOST).content.decode()
        self.assertIn('id="jogoParticular" name="particular" value="on" checked', html)
        self.assertIn("Público no portal", html)
        self.assertIn("Declaro que a Lazer &amp; Sport tem o direito de distribuir este jogo", html)


class ApkHtml5Tests(BaseGaleria):
    def enviar_apk(self, conteudo, **extra):
        return self.enviar(self.dados(endereco=None, apk=SimpleUploadedFile("jogo.apk", conteudo),
                                      particular="", declaracao_direitos="on", **extra))

    def test_o_html5_de_dentro_vira_o_jogo_do_site(self):
        resposta = self.enviar_apk(APK_HTML5)
        self.assertEqual(resposta.json()["status"], "sucesso", resposta.content)
        jogo = JogoCadastrado.objects.get()
        self.assertTrue(jogo.web_versao)
        self.assertEqual((jogo.web_origem, jogo.apk_motor), ("apk", "html5"))
        self.assertFalse(jogo.apk)  # sem o download liberado, o APK não fica guardado
        caminhos = set(ArquivoJogoWeb.objects.values_list("caminho", flat=True))
        self.assertEqual(caminhos, {"index.html", "jogo.js", "img/heroi.png"})  # o .exe ficou de fora
        # a página pública abre e o arquivo sai do site, isolado
        url = jogo.url_para_jogar
        self.assertTrue(url.startswith("/jogos/corrida-livre/web/"))
        self.client.logout()
        index = self.client.get(url)
        self.assertEqual(index.status_code, 200)
        self.assertIn("sandbox allow-scripts", index["Content-Security-Policy"])
        self.assertNotIn("allow-same-origin", index["Content-Security-Policy"])
        corpo = b"".join(index.streaming_content)
        self.assertIn(b"armazenamento na mem", corpo)  # o calço do localStorage
        js = self.client.get(url.replace("index.html", "jogo.js"))
        self.assertEqual(js["Content-Type"], "text/javascript; charset=utf-8")
        self.assertEqual(js["Access-Control-Allow-Origin"], "*")
        # o cordova.js que vem do Android: o substituto que só avisa o deviceready
        self.assertIn(b"deviceready", self.client.get(url.replace("index.html", "cordova.js")).content)
        self.assertContains(self.client.get("/jogos/corrida-livre/"), "Corrida Livre")

    def test_apk_nativo_recusado_e_nao_guardado(self):
        resposta = self.enviar_apk(APK_NATIVO)
        self.assertEqual(resposta.status_code, 400)
        self.assertEqual(resposta.json()["msg"], jogos_web.MENSAGEM_NATIVO)
        self.assertFalse(JogoCadastrado.objects.exists())
        self.assertEqual(list(self.disco.listdir("")[1]), [])

    def test_zip_que_nao_e_apk(self):
        resposta = self.enviar_apk(apk({"assets/www/index.html": INDEX}, manifesto=False))
        self.assertEqual(resposta.status_code, 400)

    def test_caminho_que_sai_da_pasta(self):
        resposta = self.enviar_apk(apk({"assets/www/index.html": INDEX, "assets/www/../../../etc/x.js": b"x"}))
        self.assertEqual(resposta.status_code, 400)
        self.assertIn("caminho", resposta.json()["msg"])

    def test_link_simbolico(self):
        resposta = self.enviar_apk(apk({"assets/www/index.html": INDEX}, links=["assets/www/senhas.js"]))
        self.assertEqual(resposta.status_code, 400)
        self.assertIn("link simbólico", resposta.json()["msg"])

    def test_bomba_de_zip(self):
        resposta = self.enviar_apk(apk({"assets/www/index.html": INDEX, "assets/www/gigante.js": b"0" * (3 * 1024 * 1024)}))
        self.assertEqual(resposta.status_code, 400)
        self.assertIn("bomba", resposta.json()["msg"])

    def test_limites_de_tamanho_e_quantidade(self):
        with mock.patch.object(jogos_web, "ARQUIVOS_MAXIMO", 2):
            self.assertEqual(self.enviar_apk(APK_HTML5).status_code, 400)
        with mock.patch.object(jogos_web, "TOTAL_MAXIMO", 100):
            self.assertEqual(self.enviar_apk(APK_HTML5).status_code, 400)

    def test_particular_so_com_a_chave_assinada(self):
        self.enviar(self.dados(endereco=None, apk=SimpleUploadedFile("jogo.apk", APK_HTML5)))
        jogo = JogoCadastrado.objects.get()
        self.assertTrue(jogo.particular)
        publico = f"/jogos/{jogo.slug}/web/{jogo.web_versao}/index.html"
        self.assertEqual(self.client.get(publico).status_code, 404)
        assinada = jogos_web.url_assinada(jogo.slug, jogo.web_versao)
        self.assertEqual(self.client.get(assinada).status_code, 200)
        self.assertEqual(self.client.get(assinada.replace(jogo.slug, "outro", 1)).status_code, 404)
        # a página do jogo (só a equipe) leva a chave assinada
        self.client.force_login(self.super)
        self.assertContains(self.client.get(f"/jogos/{jogo.slug}/"), f"/jogos/{jogo.slug}/web/")

    def test_mandar_de_novo_troca_a_versao(self):
        self.enviar_apk(APK_HTML5)
        jogo = JogoCadastrado.objects.get()
        antiga = jogo.web_versao
        with self.captureOnCommitCallbacks(execute=True):
            self.enviar(self.dados(id=str(jogo.pk), endereco=None, apk=SimpleUploadedFile("jogo.apk", APK_HTML5),
                                   particular="", declaracao_direitos="on"))
        jogo.refresh_from_db()
        self.assertNotEqual(jogo.web_versao, antiga)
        self.assertEqual(set(ArquivoJogoWeb.objects.values_list("versao", flat=True)), {jogo.web_versao})
