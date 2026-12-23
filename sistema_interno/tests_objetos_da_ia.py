"""Os objetos 3D que a IA desenha (LEIA-ME-V10, seção 200).

O que se garante: o que a IA faz nasce guardado no painel e só uma pessoa põe
no site; o objeto de uma pessoa nunca é trocado; duas pessoas não desenham o
mesmo; o .glb que chega é conferido (tudo dentro dele, na medida do cadastro);
o Montar espaço segue com o desenho dele; e o brinquedo de um projeto salvo
fica na coleção mesmo que o projeto seja apagado, uma vez só por forma e sem
nada do cliente.
"""
import io
import json
import re
import shutil
import subprocess
import tempfile
from datetime import timedelta
from pathlib import Path
from unittest import mock

from django.contrib.auth.models import Group, User
from django.core.cache import cache
from django.core.files.storage import FileSystemStorage
from django.core.files.uploadedfile import SimpleUploadedFile
from django.core.management import call_command
from django.test import SimpleTestCase, TestCase, override_settings
from django.utils import timezone

from core import arena
from core.models import Brinquedos, ObjetoTresD
from core.objetos_3d import objeto_do_brinquedo, prefetch_do_objeto
from core.tests_objetos_3d import caixa, glb

from .arquiteto import alimentar, fila_3d, regras
from .models import ElementoGuardado, ObjetoCriado, ProjetoArquiteto
from .permissoes import VENDAS
from .tests_arquiteto import HOST, documento, jpg

RAIZ = Path(__file__).resolve().parent.parent


def desenho(largura=0.8, altura=1.8, fundo=0.9, **mais):
    """Um .glb como o navegador monta: em metros, com a base no chão e no meio."""
    return glb({**caixa([-largura / 2, 0, -fundo / 2], [largura / 2, altura, fundo / 2]), **mais})


def enviado(conteudo, nome="objeto.glb"):
    return SimpleUploadedFile(nome, conteudo, content_type="model/gltf-binary")


@override_settings(ALLOWED_HOSTS=[HOST, "testserver", "www.testserver"])
class Base(TestCase):
    def setUp(self):
        cache.clear()
        pasta = tempfile.mkdtemp()
        self.addCleanup(shutil.rmtree, pasta, ignore_errors=True)
        cofre = override_settings(ARQUITETO_PRIVADO_DIR=pasta)
        cofre.enable()
        self.addCleanup(cofre.disable)
        self.disco = FileSystemStorage(location=pasta + "/3d", base_url="/media/")
        trocar = mock.patch.object(ObjetoTresD._meta.get_field("arquivo"), "storage", self.disco)
        trocar.start()
        self.addCleanup(trocar.stop)
        self.chefe = User.objects.create_superuser("chefe", "chefe@example.com", "senha-segura")
        self.vendedor = User.objects.create_user("vendedor", password="senha-segura", is_staff=True)
        self.vendedor.groups.add(Group.objects.get_or_create(name=VENDAS)[0])
        self.multi = Brinquedos.objects.create(nome_brinquedo="Mesa Inventada", descricao="x", avaliacao=5, altura_m="1.80", largura_m="0.80", profundidade_m="0.90")

    def postar(self, caminho, dados, user=None):
        self.client.force_login(user or self.chefe)
        return self.client.post(caminho, dados, HTTP_HOST=HOST, HTTP_X_REQUESTED_WITH="XMLHttpRequest")

    def fila(self, acao, user=None, **dados):
        return self.postar("/arquiteto/objetos-3d/", {"action": acao, **dados}, user)

    def tela(self, acao, user=None, **dados):
        return self.postar("/site/objetos-3d/", {"action": acao, **dados}, user)

    def no_site(self, **mais):
        """O objeto como a página do brinquedo o recebe (com o prefetch dela), ou None."""
        return objeto_do_brinquedo(Brinquedos.objects.prefetch_related(*prefetch_do_objeto()).get(pk=self.multi.pk), **mais)

    def pegar(self, **dados):
        return self.fila("proximo", **dados).json()["tarefa"]

    def fazer(self, conteudo=None, **mais):
        """Pega e guarda o objeto da Mesa Inventada, como o navegador faz."""
        self.pegar(so=f"produto-{self.multi.pk}")
        r = self.fila("guardar", alvo=f"produto-{self.multi.pk}", arquivo=enviado(conteudo or desenho()), **mais)
        self.assertEqual(r.status_code, 200, r.content)
        return ObjetoTresD.objects.get(brinquedo=self.multi)


class ProdutoTests(Base):
    def test_nasce_guardado_e_so_uma_pessoa_poe_no_site(self):
        objeto = self.fazer()
        self.assertTrue(objeto.feito_pela_ia)
        self.assertFalse(objeto.ativo)
        self.assertFalse(objeto.exibir_na_arena)
        self.assertEqual(objeto.medidas, [1.8, 0.8, 0.9])
        self.assertIsNone(self.no_site())
        self.assertIsNone(self.no_site(so_ativo=False))  # para a Arena é como se não houvesse registro: o desenho de sempre continua
        self.assertNotIn("data-visor3d", self.client.get(f"/brinquedo/{self.multi.pk}/", HTTP_HOST="testserver").content.decode())
        self.assertContains(self.client.get("/site/objetos-3d/", HTTP_HOST=HOST), "Só no painel")
        r = self.tela("ia_mostrar", ids=[self.multi.pk], mostrar="1")
        self.assertIn("Tirar do site", r.json()["cartoes"][f"produto-{self.multi.pk}"])
        self.assertIsNotNone(self.no_site())
        self.assertContains(self.client.get(f"/brinquedo/{self.multi.pk}/", HTTP_HOST="testserver"), "3D ilustrativo")
        self.tela("ia_mostrar", ids=[self.multi.pk], mostrar="0")
        self.assertIsNone(self.no_site())

    def test_o_objeto_de_uma_pessoa_nunca_e_trocado(self):
        ObjetoTresD.objects.create(brinquedo=self.multi, arquivo_estatico=arena.MODELOS_3D[0]["arquivo"], ativo=False)  # até desligado: foi uma pessoa que desligou
        self.assertIsNone(self.pegar(so=f"produto-{self.multi.pk}"))
        self.assertEqual(self.fila("guardar", alvo=f"produto-{self.multi.pk}", arquivo=enviado(desenho())).status_code, 409)
        self.assertEqual(self.fila("proximo", so=f"produto-{self.multi.pk}", refazer="1").status_code, 409)
        objeto = ObjetoTresD.objects.get()
        self.assertFalse(objeto.feito_pela_ia)
        self.assertFalse(objeto.arquivo)

    def test_a_pessoa_que_envia_enquanto_a_ia_desenha_vence(self):
        self.pegar(so=f"produto-{self.multi.pk}")
        r = self.tela("salvar", brinquedo=self.multi.pk, fonte="arquivo", arquivo=enviado(desenho(altura=1.7), "da-fabrica.glb"), exibir_na_arena="on")
        self.assertEqual(r.status_code, 200, r.content)
        self.assertEqual(self.fila("guardar", alvo=f"produto-{self.multi.pk}", arquivo=enviado(desenho())).status_code, 409)
        objeto = ObjetoTresD.objects.get()
        self.assertEqual((objeto.feito_pela_ia, objeto.ativo, objeto.medidas[0]), (False, True, 1.7))

    def test_duas_pessoas_nao_desenham_o_mesmo(self):
        so = f"produto-{self.multi.pk}"
        self.assertIsNotNone(self.pegar(so=so))
        self.assertIsNone(self.pegar(so=so))
        # quem pegou fechou a tela: passado o prazo, volta para a fila
        ObjetoTresD.objects.update(ia_ate=timezone.now() - timedelta(seconds=1))
        self.assertIsNotNone(self.pegar(so=so))

    def test_produto_apagado_sai_da_fila_mesmo_com_o_catalogo_na_memoria(self):
        """Sem isto a reserva apontava para um produto que não existe, e o pedido inteiro caía com erro 500."""
        from .arquiteto import fila_3d, regras

        guardado = regras.catalogo()
        self.assertIn(self.multi.pk, [p[0] for p in fila_3d.produtos()])
        Brinquedos.objects.filter(pk=self.multi.pk).delete()
        with mock.patch.object(regras, "catalogo", return_value=guardado):
            self.assertNotIn(self.multi.pk, [p[0] for p in fila_3d.produtos()])
            self.assertIsNone(self.pegar(so=f"produto-{self.multi.pk}"))

    def test_refaz_quando_a_medida_ou_a_versao_muda_e_continua_no_site(self):
        self.fazer()
        self.tela("ia_mostrar", ids=[self.multi.pk], mostrar="1")
        self.assertEqual(fila_3d.produtos_que_faltam(), [])
        with mock.patch.object(fila_3d, "VERSAO", "outra"):
            self.assertEqual(len(fila_3d.produtos_que_faltam()), 1)
        Brinquedos.objects.filter(pk=self.multi.pk).update(altura_m="2.00")
        cache.clear()
        antigo = ObjetoTresD.objects.get().arquivo.name
        with self.captureOnCommitCallbacks(execute=True):
            objeto = self.fazer(desenho(altura=2.0))
        self.assertTrue(objeto.ativo)
        self.assertEqual(objeto.medidas[0], 2.0)
        self.assertNotEqual(objeto.arquivo.name, antigo)
        self.assertFalse(self.disco.exists(antigo))

    def test_o_que_a_pessoa_tira_nao_volta_sozinho(self):
        nome = self.fazer().arquivo.name
        with self.captureOnCommitCallbacks(execute=True):
            r = self.tela("delete", id=self.multi.pk, confirmacao_exclusao="confirmar")
        self.assertEqual(r.status_code, 200, r.content)
        self.assertFalse(self.disco.exists(nome))
        self.assertEqual(fila_3d.produtos_que_faltam(), [])
        self.assertContains(self.client.get("/site/objetos-3d/", HTTP_HOST=HOST), "Pedir outro")
        self.assertIsNotNone(self.pegar(so=f"produto-{self.multi.pk}", refazer="1"))

    def test_o_montar_espaco_segue_com_o_desenho_dele(self):
        antes = next(i for i in regras.catalogo()["itens"] if i["id"] == str(self.multi.pk))
        self.fazer()
        self.tela("ia_mostrar", ids=[self.multi.pk], mostrar="1")
        ObjetoTresD.objects.update(exibir_na_arena=True)  # nem com a Arena ligada
        cache.clear()
        depois = next(i for i in regras.catalogo()["itens"] if i["id"] == str(self.multi.pk))
        self.assertEqual(antes, depois)
        self.assertEqual(depois["modelo"], "")
        # e um .glb de verdade continua valendo
        ObjetoTresD.objects.get().delete()
        self.tela("salvar", brinquedo=self.multi.pk, fonte="arquivo", arquivo=enviado(desenho(altura=1.7)), exibir_na_arena="on")
        cache.clear()
        self.assertTrue(next(i for i in regras.catalogo()["itens"] if i["id"] == str(self.multi.pk))["modelo"])

    def test_a_forma_simples_e_dita_como_e(self):
        self.fazer(simples="1")
        self.assertContains(self.client.get("/site/objetos-3d/", HTTP_HOST=HOST), "Forma simples, com a foto do site")
        self.assertEqual(fila_3d.produtos_que_faltam(), [])

    def test_quem_projeta_nao_mexe_no_3d_dos_produtos(self):
        self.assertIsNone(self.fila("proximo", self.vendedor).json()["tarefa"])
        self.assertEqual(self.fila("proximo", self.vendedor, so=f"produto-{self.multi.pk}", refazer="1").status_code, 403)
        self.assertEqual(self.fila("guardar", self.vendedor, alvo=f"produto-{self.multi.pk}", arquivo=enviado(desenho())).status_code, 403)
        self.assertEqual(self.tela("ia_mostrar", self.vendedor, ids=[self.multi.pk], mostrar="1").status_code, 302)
        self.client.logout()
        self.assertEqual(self.client.post("/arquiteto/objetos-3d/", {"action": "proximo"}, HTTP_HOST=HOST).status_code, 302)
        self.assertFalse(ObjetoTresD.objects.exists())


class ArquivoQueChegaTests(Base):
    def recusa(self, conteudo):
        self.pegar(so=f"produto-{self.multi.pk}")
        r = self.fila("guardar", alvo=f"produto-{self.multi.pk}", arquivo=enviado(conteudo))
        ObjetoTresD.objects.update(ia_ate=None)
        self.assertEqual(r.status_code, 409, r.content)
        self.assertFalse(ObjetoTresD.objects.exclude(arquivo="").exists())
        return r.json()["msg"]

    def test_so_entra_glb_inteiro_e_sem_nada_de_fora(self):
        self.recusa(b"nao sou um objeto")
        self.recusa(desenho()[:-8])
        self.recusa(desenho(images=[{"uri": "https://exemplo.invalid/foto.jpg"}]))
        self.recusa(desenho(buffers=[{"byteLength": 4, "uri": "https://exemplo.invalid/a.bin"}]))
        self.recusa(desenho(extensionsUsed=["EXT_desconhecida"]))
        with mock.patch("core.objetos_3d.TAMANHO_MAXIMO", 100):
            self.recusa(desenho())
        self.fazer(desenho(extensionsUsed=["KHR_mesh_quantization"]))

    def test_so_entra_na_medida_do_cadastro(self):
        self.assertIn("medida", self.recusa(desenho(altura=18)))
        self.assertIn("medida", self.recusa(desenho(largura=0.2)))

    def test_o_nome_do_arquivo_e_do_servidor(self):
        self.pegar(so=f"produto-{self.multi.pk}")
        self.fila("guardar", alvo=f"produto-{self.multi.pk}", arquivo=enviado(desenho(), "../../etc/passwd.glb"))
        self.assertRegex(ObjetoTresD.objects.get().arquivo.name, rf"^objetos_3d/ia-mesa-inventada-{self.multi.pk}-\w+\.glb$")


class DosProjetosTests(Base):
    def setUp(self):
        super().setUp()
        self.projeto = ProjetoArquiteto.objects.create(nome="Obra do Cliente Sigiloso", cliente_nome="Cliente Sigiloso", dados=regras.limpar_documento(documento(objetos=[])))

    def salvar(self, objetos, **mais):
        self.projeto.refresh_from_db()
        r = self.postar(f"/arquiteto/{self.projeto.pk}/", {"action": "salvar", "edicao": self.projeto.edicao, "dados": json.dumps(documento(objetos=objetos, **mais))})
        self.assertEqual(r.status_code, 200, r.content)
        return list(ElementoGuardado.objects.order_by("pk"))

    def piscina(self, **mais):
        return {"id": "a1", "tipo": "area", "area": "blocos", "nx": 6, "nz": 2, "x": 0, "z": 0, "w": 6, "d": 2, "h": 2.6, "r": 0, "nota": "Cliente Sigiloso pediu desconto", "nome": "Piscina do Cliente Sigiloso", "blocos": [{"t": "piscina", "x": 0, "z": 0, "w": 2, "d": 2, "vira": "frente"}], **mais}

    def loja(self, **mais):
        return {"id": "l1", "tipo": "apoio", "apoio": "sorveteria", "x": 3, "z": 0, "w": 1.2, "d": 0.7, "h": 1.9, "r": 90, "texto": "Sorvetes do Sigiloso", **mais}

    def test_o_objeto_fica_mesmo_que_o_projeto_seja_apagado(self):
        self.assertEqual(len(self.salvar([self.piscina(), self.loja()])), 2)
        r = self.postar("/arquiteto/", {"action": "excluir", "id": self.projeto.pk, "projeto": self.projeto.pk, "confirmacao_exclusao": "confirmar"})
        self.assertEqual(r.status_code, 200, r.content)
        self.assertFalse(ProjetoArquiteto.objects.exists())
        ficou = list(ElementoGuardado.objects.order_by("pk"))
        self.assertEqual([(e.projeto_id, e.firme, e.ativo) for e in ficou], [(None, True, True)] * 2)
        self.assertContains(self.client.get("/site/objetos-3d/", HTTP_HOST=HOST), "O projeto foi apagado; o objeto ficou")

    def test_nada_do_cliente_vai_junto(self):
        guardados = self.salvar([self.piscina(), self.loja()])
        tudo = json.dumps([[e.nome, e.objetos] for e in guardados], ensure_ascii=False)
        self.assertNotRegex(tudo, "(?i)sigiloso|desconto")
        self.assertEqual([(e.objetos[0]["x"], e.objetos[0]["z"], e.objetos[0]["r"]) for e in guardados], [(0, 0, 0)] * 2)

    def test_a_mesma_forma_nao_entra_duas_vezes(self):
        self.salvar([self.piscina()])
        # outro lugar, outro giro, outro nome, a mesma forma repetida e em outro projeto: é o mesmo brinquedo
        self.assertEqual(len(self.salvar([self.piscina(x=2, r=90, nota="outra"), self.piscina(id="a2", x=-3)])), 1)
        outro = ProjetoArquiteto.objects.create(nome="Outra obra", dados=regras.limpar_documento(documento(objetos=[self.piscina()])))
        call_command("alimentar_objetos_3d", stdout=io.StringIO())
        self.assertEqual(ElementoGuardado.objects.count(), 1)
        self.assertFalse(ElementoGuardado.objects.filter(projeto=outro).exists())
        # outra cor (o tema) ou outra medida: é outro
        alimentar.do_projeto(outro.pk, regras.limpar_documento(documento(objetos=[self.piscina()], tema="candy")))
        self.assertEqual(ElementoGuardado.objects.count(), 2)

    def test_o_rascunho_acompanha_em_vez_de_virar_dez(self):
        for n in range(3, 9):
            guardados = self.salvar([self.piscina(w=n, nx=n)])
        self.assertEqual([(e.largura, e.firme) for e in guardados], [(8, False)])
        self.assertEqual(self.salvar([]), [])  # tirou da sala antes de decidir: não era um brinquedo

    def test_depois_de_firme_mexer_comeca_outro(self):
        self.salvar([self.piscina()])
        self.postar(f"/arquiteto/{self.projeto.pk}/", {"action": "situacao", "situacao": ProjetoArquiteto.Situacao.CLIENTE})
        self.assertEqual([(e.largura, e.firme) for e in self.salvar([self.piscina(w=8, nx=8)])], [(6, True), (8, False)])
        self.assertEqual([e.largura for e in self.salvar([])], [6])

    def test_meia_hora_parado_tambem_firma(self):
        self.salvar([self.piscina()])
        ElementoGuardado.objects.update(atualizado=timezone.now() - timedelta(minutes=31))
        self.assertEqual([e.largura for e in self.salvar([self.piscina(w=8, nx=8)])], [6, 8])

    def test_o_que_a_pessoa_tirou_da_lista_nao_volta(self):
        e = self.salvar([self.piscina()])[0]
        r = self.tela("delete", id=f"guardado-{e.pk}", confirmacao_exclusao="confirmar")
        self.assertEqual(r.status_code, 200, r.content)
        self.assertEqual([x.ativo for x in self.salvar([self.piscina(id="a9")])], [False])

    def test_falhar_aqui_nao_perde_o_projeto(self):
        with mock.patch.object(alimentar, "impressao", side_effect=RuntimeError("quebrou")), self.assertLogs("sistema_interno.arquiteto.alimentar", "ERROR"):
            self.salvar([self.piscina()])
        self.projeto.refresh_from_db()
        self.assertEqual(len(self.projeto.dados["objetos"]), 1)

    def test_o_glb_e_a_foto_ficam_no_cofre_do_painel(self):
        e = self.salvar([self.piscina()])[0]
        self.assertIsNone(self.pegar(so=f"guardado-{e.pk}"))  # ainda sendo mexido
        alimentar.firmes(self.projeto.pk)
        # o vendedor também faz: é dele o projeto
        tarefa = self.fila("proximo", self.vendedor, so=f"guardado-{e.pk}").json()["tarefa"]
        self.assertEqual((tarefa["tema"], tarefa["objetos"][0]["tipo"], tarefa["impressao"]), ("moderno", "area", e.impressao))
        r = self.fila("guardar", self.vendedor, alvo=f"guardado-{e.pk}", arquivo=enviado(desenho(6, 2.4, 2)), foto=jpg(), impressao=e.impressao)
        self.assertTrue(r.json()["entrou"], r.content)
        e.refresh_from_db()
        self.assertEqual(e.medidas, [2.4, 6.0, 2.0])
        self.assertEqual(fila_3d.guardados_que_faltam(), [])
        url = f"/arquiteto/guardados/{e.pk}/"
        r = self.client.get(url + "objeto.glb", HTTP_HOST=HOST)
        self.assertEqual((r.status_code, r["Content-Type"], r["X-Robots-Tag"]), (200, "model/gltf-binary", "noindex, nofollow"))
        self.assertEqual(self.client.get(url + "foto.jpg", HTTP_HOST=HOST).status_code, 200)
        self.assertEqual(self.client.get(url + "outra-coisa", HTTP_HOST=HOST).status_code, 404)
        self.client.logout()
        self.assertEqual(self.client.get(url + "objeto.glb", HTTP_HOST=HOST).status_code, 302)

    def test_mudou_enquanto_se_desenhava_volta_para_a_fila(self):
        e = self.salvar([self.piscina()])[0]
        r = self.fila("guardar", alvo=f"guardado-{e.pk}", arquivo=enviado(desenho(6, 2.4, 2)), impressao="outra")
        self.assertFalse(r.json()["entrou"])
        e.refresh_from_db()
        self.assertFalse(e.arquivo)

    def test_ligar_a_um_produto_e_ordem_de_uma_pessoa(self):
        e = self.salvar([self.piscina()])[0]
        self.assertEqual(self.tela("ia_ligar", guardado=e.pk, brinquedo=self.multi.pk).status_code, 409)  # o 3D ainda não ficou pronto
        self.fila("guardar", alvo=f"guardado-{e.pk}", arquivo=enviado(desenho(6, 2.4, 2)), impressao=e.impressao)
        r = self.tela("ia_ligar", guardado=e.pk, brinquedo=self.multi.pk)
        self.assertEqual(r.status_code, 200, r.content)
        objeto = ObjetoTresD.objects.get(brinquedo=self.multi)
        self.assertEqual((objeto.feito_pela_ia, objeto.ativo, objeto.medidas), (True, False, [2.4, 6.0, 2.0]))
        self.assertEqual(fila_3d.produtos_que_faltam(), [])  # o desenho da máquina não passa por cima
        # o de uma pessoa, nunca
        ObjetoTresD.objects.update(feito_pela_ia=False)
        self.assertEqual(self.tela("ia_ligar", guardado=e.pk, brinquedo=self.multi.pk).status_code, 409)

    def test_na_colecao_do_editor_os_da_equipe_vem_primeiro(self):
        self.salvar([self.piscina(), self.loja()])
        alimentar.firmes(self.projeto.pk)
        ElementoGuardado.objects.create(nome="Da equipe", objetos=[], quantos=1)
        dados = self.client.get(f"/arquiteto/{self.projeto.pk}/", HTTP_HOST=HOST).context["dados"]
        self.assertEqual([(c["nome"] == "Da equipe", c["projeto"]) for c in dados["colecao"]], [(True, False), (False, True)])  # a loja já tem lugar em Pôr
        self.assertEqual(dados["fila_3d"], "/arquiteto/objetos-3d/")

    def test_o_objeto_criado_na_conversa_tambem_fica(self):
        receita = {"nome": "Foguete", "w": 1, "h": 2, "d": 1, "frente": 1, "partes": [{"f": "caixa", "p": [0, 0, 0], "t": [1, 2, 1, 0], "cor": "#ff0000"}]}
        criado = ObjetoCriado.objects.create(nome="Foguete", receita=receita)
        call_command("alimentar_objetos_3d", stdout=io.StringIO())
        call_command("alimentar_objetos_3d", stdout=io.StringIO())
        e = ElementoGuardado.objects.get()
        self.assertEqual((e.nome, e.especie, e.chave, e.firme), ("Foguete", "criado", f"c{criado.pk}", True))
        self.assertEqual(self.pegar(so=f"guardado-{e.pk}")["criados"][f"c{criado.pk}"]["partes"][0]["cor"], "#ff0000")
        # ligado a um item do cadastro, quem ganha o 3D é o produto
        ObjetoCriado.objects.update(item=str(self.multi.pk))
        alimentar.da_receita(ObjetoCriado.objects.get())
        self.assertFalse(ElementoGuardado.objects.get().ativo)
        self.assertEqual(self.pegar(so=f"produto-{self.multi.pk}")["objetos"][0]["tipo"], "criado")


class DesenhoTests(SimpleTestCase):
    def test_a_versao_das_imagens_e_a_do_desenho(self):
        """Trocou as imagens dos gabinetes? Os objetos da IA precisam se refazer: as duas versões andam juntas."""
        fonte = (RAIZ / "sistema_interno/static/interno/arquiteto/maquinas3d.js").read_text(encoding="utf-8")
        self.assertEqual(re.search(r'VERSAO = "([^"]+)"', fonte).group(1), fila_3d.VERSAO_DAS_IMAGENS)

    def test_a_fila_no_navegador(self):
        node = shutil.which("node")
        if not node:
            self.skipTest("sem Node")
        r = subprocess.run([node, str(RAIZ / "sistema_interno/tests_js/para_cadastro.mjs")], capture_output=True, text=True, timeout=120)
        self.assertEqual(r.returncode, 0, r.stdout[-3000:] + r.stderr[-3000:])
