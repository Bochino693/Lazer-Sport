"""A tela de objetos 3D do painel (/site/objetos-3d/): só o superadministrador.

O que se garante: a lista mostra cada brinquedo com (ou sem) o seu objeto,
o jogo da máquina e a sugestão do objeto que vem com o site; subir um .glb
lê as cores e as medidas e grava tudo de uma vez (se o banco falhar, o
arquivo não fica órfão); ligar um objeto do site só aceita os que existem;
tirar exige a palavra de confirmação, apaga o enviado e só desliga o do
site, que pode ser religado.
"""
import re
import shutil
import tempfile
from unittest import mock

from django.contrib.auth.models import User
from django.core.files.storage import FileSystemStorage
from django.core.files.uploadedfile import SimpleUploadedFile
from django.test import TestCase, override_settings

from core.models import Brinquedos, ObjetoTresD
from core.tests_objetos_3d import caixa, glb

from .permissoes import atribuir_funcoes

HOST = "interno.testserver"


def html_dos_cartoes(resposta):
    """{chave: o HTML daquele cartão}."""
    partes = re.split(r'(?=<article class="ls-game ls-ac-card)', resposta.content.decode())[1:]
    return {re.search(r'data-chave="([^"]+)"', p).group(1): p.split("</article>")[0] for p in partes}


def glb_colorido():
    dados = caixa([-0.5, 0, -1], [0.5, 2, 1])
    dados["extensions"] = {"KHR_materials_variants": {"variants": [{"name": "Azul"}, {"name": "Rosa"}]}}
    return SimpleUploadedFile("maquina.glb", glb(dados), content_type="model/gltf-binary")


@override_settings(ALLOWED_HOSTS=["interno.testserver", "testserver"])
class BaseTela(TestCase):
    def setUp(self):
        pasta = tempfile.mkdtemp()
        self.addCleanup(shutil.rmtree, pasta, ignore_errors=True)
        self.disco = FileSystemStorage(location=pasta, base_url="/media/")
        trocar = mock.patch.object(ObjetoTresD._meta.get_field("arquivo"), "storage", self.disco)
        trocar.start()
        self.addCleanup(trocar.stop)
        self.super = User.objects.create_superuser("chefe", "chefe@example.com", "senha-segura")
        self.criador = User.objects.create_user("criador", password="senha-segura", is_staff=True)
        atribuir_funcoes(self.criador, ["criacao", "gestao"])
        self.strike = Brinquedos.objects.create(nome_brinquedo="Strike Kids", descricao="boliche", avaliacao=5, voltz="220V")
        self.pembolim = Brinquedos.objects.create(nome_brinquedo="Pembolim", descricao="mesa", avaliacao=4, voltz="110V")

    def enviar(self, dados, user=None):
        self.client.force_login(user or self.super)
        return self.client.post("/site/objetos-3d/", dados, HTTP_HOST=HOST, HTTP_X_REQUESTED_WITH="XMLHttpRequest")

    def abrir(self, user=None):
        self.client.force_login(user or self.super)
        return self.client.get("/site/objetos-3d/", HTTP_HOST=HOST)


class PermissaoTests(BaseTela):
    def test_so_o_superadministrador(self):
        self.assertRedirects(self.client.get("/site/objetos-3d/", HTTP_HOST=HOST), "/login/inner/", fetch_redirect_response=False)
        self.assertEqual(self.abrir(self.criador).status_code, 302)
        self.assertEqual(self.enviar({"action": "salvar", "brinquedo": self.strike.pk}, user=self.criador).status_code, 302)
        self.assertFalse(ObjetoTresD.objects.exists())
        self.client.force_login(self.criador)
        self.assertNotContains(self.client.get("/", HTTP_HOST=HOST), "/site/objetos-3d/")

    def test_lista_mostra_brinquedo_jogo_e_sugestao(self):
        resposta = self.abrir()
        self.assertEqual(resposta.status_code, 200)
        self.assertContains(resposta, "Strike Kids")
        self.assertContains(resposta, "/jogos/strike-kids/")          # a prévia do jogo da máquina
        self.assertContains(resposta, "site/arena/modelos/strike-kids.glb")  # o objeto do site, sugerido
        self.assertContains(resposta, "Pembolim")
        self.assertContains(resposta, 'href="/site/objetos-3d/"')


class CartoesTests(BaseTela):
    """A tela em cartões: no ar, desligados e sem objeto (com a sugestão do site na frente)."""

    def test_agrupa_no_ar_desligado_e_sem_objeto_com_a_sugestao_na_frente(self):
        boliche = Brinquedos.objects.create(nome_brinquedo="Boliche Kids Duplo", descricao="boliche", avaliacao=5, voltz="220V")
        aquario = Brinquedos.objects.create(nome_brinquedo="Aquário", descricao="peixes", avaliacao=4, voltz="110V")
        self.enviar({"action": "salvar", "brinquedo": self.pembolim.pk, "arquivo": glb_colorido(), "exibir_na_arena": "on"})
        self.enviar({"action": "salvar", "brinquedo": self.strike.pk, "arquivo_estatico": "site/arena/modelos/strike-kids.glb"})
        self.enviar({"action": "delete", "id": self.strike.pk, "confirmacao_exclusao": "confirmar"})

        resposta = self.abrir()
        ids = lambda chave: [linha["id"] for linha in resposta.context[chave]]  # noqa: E731
        self.assertEqual(ids("com_objeto"), [self.pembolim.pk])
        self.assertEqual(ids("desligados"), [self.strike.pk])
        # o que o site já tem pronto vem antes, mesmo fora da ordem alfabética
        self.assertEqual(ids("sem_objeto_sugeridos"), [boliche.pk])
        self.assertEqual(ids("sem_objeto_outros"), [aquario.pk])
        self.assertEqual(resposta.context["total_sem_objeto"], 2)

        # cada brinquedo é UM cartão, no lado dele, e o cartão diz em que situação está
        cartoes = {c["chave"]: c for lado in resposta.context["lados"] for c in lado["cartoes"]}
        self.assertEqual([cartoes[f"produto-{b.pk}"]["origem"] for b in (self.pembolim, self.strike, boliche, aquario)], ["arquivo", "desligado", "sem", "sem"])
        self.assertEqual(len([c for lado in resposta.context["lados"] for c in lado["cartoes"]]), len(cartoes))
        # com as mesmas ações: ver, editar, usar num espaço, outras cores, ligar; no "Mais", as de cada um
        pagina = html_dos_cartoes(resposta)
        for chave, esperados in ((f"produto-{self.pembolim.pk}", ("ver", "arena", "ligar", "trocar", "baixar")), (f"produto-{self.strike.pk}", ("religar", "trocar", "ligar")),
                                 (f"produto-{boliche.pk}", ("fabrica", "trocar", "fotos")), (f"produto-{aquario.pk}", ("trocar", "fotos", "fabrica"))):
            for acao in esperados:
                self.assertIn(f'data-ac="{acao}"', pagina[chave], (chave, acao))
            self.assertIn("&amp;usar=1", pagina[chave])
        self.assertNotIn('data-ac="religar"', pagina[f"produto-{self.pembolim.pk}"])
        self.assertIn('data-ac="fabrica" data-arquivo="site/arena/modelos/strike-kids.glb"', pagina[f"produto-{boliche.pk}"])
        self.assertIn("Ligar o objeto do site (Strike Kids)", pagina[f"produto-{boliche.pk}"])
        self.assertNotIn("Ligar o objeto do site", pagina[f"produto-{aquario.pk}"])
        # o objeto no ar abre pelo endereço do arquivo
        self.assertIn('data-url="%s"' % ObjetoTresD.objects.get(brinquedo=self.pembolim).url, pagina[f"produto-{self.pembolim.pk}"])

    def test_os_dois_lados_com_a_maquina_de_um_e_o_brinquedao_do_outro(self):
        castelo = Brinquedos.objects.create(pk=99001, nome_brinquedo="Brinquedão Castelo", descricao="kids", avaliacao=5, voltz="110V")
        lados = {lado["chave"]: {c["chave"]: c for c in lado["cartoes"]} for lado in self.abrir().context["lados"]}
        self.assertEqual(list(lados), ["brinquedos", "maquinas"])
        self.assertIn(f"produto-{castelo.pk}", lados["brinquedos"])
        self.assertIn(f"produto-{self.pembolim.pk}", lados["maquinas"])
        self.assertFalse(set(lados["brinquedos"]) & set(lados["maquinas"]))

    def test_a_busca_compara_sem_acento_nome_arquivo_cores_e_jogo(self):
        self.enviar({"action": "salvar", "brinquedo": self.pembolim.pk, "arquivo": glb_colorido()})
        Brinquedos.objects.create(nome_brinquedo="Pião Mágico", descricao="gira", avaliacao=4, voltz="110V")
        linhas = {linha["nome"]: linha for linha in self.abrir().context["linhas"]}

        self.assertIn("piao magico", linhas["Pião Mágico"]["busca"])
        pembolim = linhas["Pembolim"]["busca"]
        for termo in ("pembolim", "maquina", "azul", "rosa", "enviado"):
            self.assertIn(termo, pembolim)
        self.assertIn("strike kids", linhas["Strike Kids"]["busca"])  # nome e jogo da máquina
        self.assertEqual(linhas["Strike Kids"]["busca"], linhas["Strike Kids"]["busca"].lower())

    def test_objetos_do_site_trazem_foto_endereco_jogos_e_quem_usa(self):
        self.enviar({"action": "salvar", "brinquedo": self.strike.pk, "arquivo_estatico": "site/arena/modelos/strike-kids.glb"})
        modelos = {m["arquivo"]: m for m in self.abrir().context["modelos_do_site"]}
        strike = modelos["site/arena/modelos/strike-kids.glb"]
        self.assertEqual((strike["usado_por"], strike["usado_ligado"]), ("Strike Kids", True))
        self.assertIn("site/arena/modelos/strike-kids/foto.webp", strike["foto"])
        self.assertIn("site/arena/modelos/strike-kids.glb", strike["url"])
        self.assertEqual([j["slug"] for j in strike["jogos"]], ["strike-kids"])
        self.assertTrue(strike["jogos"][0]["url"].endswith("/jogos/strike-kids/"))
        # o espaço esportivo traz os jogos das telas dele
        espaco = modelos["site/arena/modelos/espaco-esportivo-modelo-1.glb"]
        self.assertEqual([j["slug"] for j in espaco["jogos"]], ["swish-arena", "gol-flash-arena"])
        self.assertEqual((espaco["usado_por"], espaco["usado_ligado"]), ("", False))

        # tirado do brinquedo, o objeto do site continua "dele", mas desligado
        self.enviar({"action": "delete", "id": self.strike.pk, "confirmacao_exclusao": "confirmar"})
        pagina = self.abrir()
        strike = {m["arquivo"]: m for m in pagina.context["modelos_do_site"]}["site/arena/modelos/strike-kids.glb"]
        self.assertEqual((strike["usado_por"], strike["usado_ligado"]), ("Strike Kids", False))
        # e aparece uma vez só: no cartão do Strike Kids, desligado, com o "Religar"
        cartoes = html_dos_cartoes(pagina)
        self.assertNotIn("fabrica-strike-kids", cartoes)
        self.assertIn('data-ac="religar"', cartoes[f"produto-{self.strike.pk}"])
        self.assertIn('data-ac="ligar"', cartoes[f"produto-{self.strike.pk}"])
        # o que ninguém usa tem cartão próprio, com as mesmas ações
        self.assertIn('data-ac="fabrica"', cartoes["fabrica-espaco-esportivo-modelo-1"])
        self.assertIn("?por=fabrica-espaco-esportivo-modelo-1&amp;usar=1", cartoes["fabrica-espaco-esportivo-modelo-1"])


class CadastroTests(BaseTela):
    def test_sobe_o_glb_le_cores_e_medidas_e_fica_no_ar(self):
        resposta = self.enviar({"action": "salvar", "brinquedo": self.pembolim.pk, "arquivo": glb_colorido(), "exibir_na_arena": "on"})
        self.assertEqual(resposta.status_code, 200, resposta.content)
        self.assertIn("Azul, Rosa", resposta.json()["msg"])
        objeto = ObjetoTresD.objects.get(brinquedo=self.pembolim)
        self.assertEqual(objeto.cores, ["Azul", "Rosa"])
        self.assertEqual(objeto.medidas, [2.0, 1.0, 2.0])
        self.assertTrue(objeto.ativo and objeto.exibir_na_arena)
        self.assertTrue(self.disco.exists(objeto.arquivo.name))

        pagina = self.abrir()
        self.assertContains(pagina, "Azul")
        self.assertContains(pagina, "Ver em 3D")
        # a página pública do brinquedo mostra o botão do 3D
        publica = self.client.get(f"/brinquedo/{self.pembolim.pk}/", HTTP_HOST="testserver")
        self.assertContains(publica, "data-visor3d")

    def test_arquivo_que_nao_e_glb_e_recusado(self):
        resposta = self.enviar({"action": "salvar", "brinquedo": self.pembolim.pk, "arquivo": SimpleUploadedFile("m.txt", b"nada", content_type="text/plain")})
        self.assertEqual(resposta.status_code, 400)
        self.assertFalse(ObjetoTresD.objects.exists())

    def test_liga_um_objeto_do_site_e_recusa_caminho_inventado(self):
        resposta = self.enviar({"action": "salvar", "brinquedo": self.strike.pk, "arquivo_estatico": "site/arena/modelos/strike-kids.glb"})
        self.assertEqual(resposta.status_code, 200, resposta.content)
        objeto = ObjetoTresD.objects.get(brinquedo=self.strike)
        self.assertEqual(objeto.arquivo_estatico, "site/arena/modelos/strike-kids.glb")
        self.assertEqual(objeto.codigo, "strike-kids")
        self.assertEqual(objeto.medidas, [2.07, 0.74, 1.91])

        resposta = self.enviar({"action": "salvar", "brinquedo": self.pembolim.pk, "arquivo_estatico": "site/arena/modelos/../../x.glb"})
        self.assertEqual(resposta.status_code, 400)
        self.assertFalse(ObjetoTresD.objects.filter(brinquedo=self.pembolim).exists())

    def test_os_dois_ao_mesmo_tempo_ou_nenhum_e_erro(self):
        resposta = self.enviar({"action": "salvar", "brinquedo": self.pembolim.pk, "arquivo": glb_colorido(), "arquivo_estatico": "site/arena/modelos/strike-kids.glb"})
        self.assertEqual(resposta.status_code, 400)
        resposta = self.enviar({"action": "salvar", "brinquedo": self.pembolim.pk})
        self.assertEqual(resposta.status_code, 400)

    def test_se_o_banco_falhar_o_arquivo_nao_fica_orfao(self):
        with mock.patch.object(ObjetoTresD, "save", side_effect=RuntimeError("banco caiu")):
            with self.assertRaises(RuntimeError):
                self.enviar({"action": "salvar", "brinquedo": self.pembolim.pk, "arquivo": glb_colorido()})
        self.assertFalse(ObjetoTresD.objects.exists())
        self.assertEqual(self.disco.listdir("")[1] if self.disco.exists("") else [], [])
        pasta = self.disco.exists("objetos_3d") and self.disco.listdir("objetos_3d")[1]
        self.assertFalse(pasta)

    def test_trocar_apaga_o_arquivo_antigo(self):
        self.enviar({"action": "salvar", "brinquedo": self.pembolim.pk, "arquivo": glb_colorido()})
        antigo = ObjetoTresD.objects.get(brinquedo=self.pembolim).arquivo.name
        self.enviar({"action": "salvar", "brinquedo": self.pembolim.pk, "arquivo": glb_colorido()})
        objeto = ObjetoTresD.objects.get(brinquedo=self.pembolim)
        self.assertNotEqual(objeto.arquivo.name, antigo)
        self.assertFalse(self.disco.exists(antigo))
        self.assertTrue(self.disco.exists(objeto.arquivo.name))

    def test_arena_liga_e_desliga(self):
        self.enviar({"action": "salvar", "brinquedo": self.pembolim.pk, "arquivo": glb_colorido(), "exibir_na_arena": "on"})
        self.enviar({"action": "alternar_arena", "brinquedo": self.pembolim.pk})
        self.assertFalse(ObjetoTresD.objects.get(brinquedo=self.pembolim).exibir_na_arena)
        self.enviar({"action": "alternar_arena", "brinquedo": self.pembolim.pk})
        self.assertTrue(ObjetoTresD.objects.get(brinquedo=self.pembolim).exibir_na_arena)

    def test_tirar_exige_a_palavra_apaga_o_enviado_e_so_desliga_o_do_site(self):
        self.enviar({"action": "salvar", "brinquedo": self.pembolim.pk, "arquivo": glb_colorido()})
        nome = ObjetoTresD.objects.get(brinquedo=self.pembolim).arquivo.name
        resposta = self.enviar({"action": "delete", "id": self.pembolim.pk, "confirmacao_exclusao": "nao"})
        self.assertEqual(resposta.status_code, 400)
        self.assertTrue(ObjetoTresD.objects.filter(brinquedo=self.pembolim).exists())
        resposta = self.enviar({"action": "delete", "id": self.pembolim.pk, "confirmacao_exclusao": "CONFIRMAR"})
        self.assertEqual(resposta.json()["status"], "sucesso")
        self.assertFalse(ObjetoTresD.objects.filter(brinquedo=self.pembolim).exists())
        self.assertFalse(self.disco.exists(nome))

        self.enviar({"action": "salvar", "brinquedo": self.strike.pk, "arquivo_estatico": "site/arena/modelos/strike-kids.glb"})
        self.enviar({"action": "delete", "id": self.strike.pk, "confirmacao_exclusao": "confirmar"})
        objeto = ObjetoTresD.objects.get(brinquedo=self.strike)
        self.assertFalse(objeto.ativo)
        self.assertContains(self.abrir(), "Religar")
        self.enviar({"action": "religar", "brinquedo": self.strike.pk})
        self.assertTrue(ObjetoTresD.objects.get(brinquedo=self.strike).ativo)


class LaboratorioTests(BaseTela):
    """A biblioteca de peças para montar brinquedões (ModuloTresD)."""

    def setUp(self):
        super().setUp()
        from core.models import ModuloTresD

        trocar = mock.patch.object(ModuloTresD._meta.get_field("arquivo"), "storage", self.disco)
        trocar.start()
        self.addCleanup(trocar.stop)

    def test_guarda_uma_peca_com_cores_e_medidas_e_mostra_na_tela(self):
        from core.models import ModuloTresD

        resposta = self.enviar({"action": "modulo_salvar", "nome": "Torre 2 andares", "categoria": "torre", "descricao": "Aço e tela", "arquivo": glb_colorido()})
        self.assertEqual(resposta.status_code, 200, resposta.content)
        self.assertIn("Torre 2 andares", resposta.json()["msg"])
        peca = ModuloTresD.objects.get()
        self.assertEqual((peca.categoria, peca.cores, peca.medidas), ("torre", ["Azul", "Rosa"], [2.0, 1.0, 2.0]))
        self.assertTrue(self.disco.exists(peca.arquivo.name))
        pagina = self.abrir()
        self.assertContains(pagina, "Torre 2 andares")
        self.assertContains(pagina, "Laboratório")
        self.assertIn("?por=modulo-%d" % peca.pk, html_dos_cartoes(pagina)["modulo-%d" % peca.pk])

    def test_recusa_sem_nome_categoria_errada_ou_arquivo_ruim(self):
        from core.models import ModuloTresD

        self.assertEqual(self.enviar({"action": "modulo_salvar", "nome": "", "categoria": "torre", "arquivo": glb_colorido()}).status_code, 400)
        self.assertEqual(self.enviar({"action": "modulo_salvar", "nome": "X", "categoria": "nave", "arquivo": glb_colorido()}).status_code, 400)
        self.assertEqual(self.enviar({"action": "modulo_salvar", "nome": "X", "categoria": "torre", "arquivo": SimpleUploadedFile("x.txt", b"nada")}).status_code, 400)
        self.assertEqual(self.enviar({"action": "modulo_salvar", "nome": "X", "categoria": "torre"}).status_code, 400)
        self.assertFalse(ModuloTresD.objects.exists())

    def test_apagar_exige_a_palavra_e_tira_o_arquivo(self):
        from core.models import ModuloTresD

        self.enviar({"action": "modulo_salvar", "nome": "Rede", "categoria": "rede", "arquivo": glb_colorido()})
        peca = ModuloTresD.objects.get()
        nome = peca.arquivo.name
        self.assertEqual(self.enviar({"action": "delete", "id": f"modulo-{peca.pk}", "confirmacao_exclusao": "nao"}).status_code, 400)
        self.assertTrue(ModuloTresD.objects.filter(pk=peca.pk).exists())
        resposta = self.enviar({"action": "delete", "id": f"modulo-{peca.pk}", "confirmacao_exclusao": "confirmar"})
        self.assertEqual(resposta.json()["status"], "sucesso")
        self.assertFalse(ModuloTresD.objects.exists())
        self.assertFalse(self.disco.exists(nome))

    def test_so_o_superadministrador(self):
        from core.models import ModuloTresD

        self.assertEqual(self.enviar({"action": "modulo_salvar", "nome": "X", "categoria": "torre", "arquivo": glb_colorido()}, user=self.criador).status_code, 302)
        self.assertFalse(ModuloTresD.objects.exists())
