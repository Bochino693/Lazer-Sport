"""O montador de objetos (/site/objetos-3d/montar/): brinquedão, máquina ou peça por peça (LEIA-ME-V10, seção 209).

O que se garante: só quem cuida de projetos entra; o objeto guarda as peças
conferidas (tipo conhecido, número dentro da faixa, cor válida) e o .glb; o
irmão na coleção da equipe acompanha; tirar do acervo não apaga; a arte de um
projeto ganha uma cópia da casa; os endereços de cada origem abrem no lugar
certo; e as peças que se repetem num arquivo da fábrica aparecem para guardar.
"""
import io
import json
import shutil
import tempfile
from unittest import mock

from django.contrib.auth.models import User
from django.core.files.storage import FileSystemStorage
from django.core.files.uploadedfile import SimpleUploadedFile
from django.test import TestCase, override_settings
from PIL import Image

from core.models import Brinquedos, MontagemTresD
from core.tests_objetos_3d import caixa, glb

from .arquiteto import oficina
from .models import ElementoGuardado, ImagemArquiteto, ProjetoArquiteto
from .permissoes import atribuir_funcoes

HOST, MONTAR = "interno.testserver", "/site/objetos-3d/montar/"


def coluna(x, altura=3.5):
    """A peça como o montador de antes guardava."""
    return {"tipo": "coluna", "p": [x, 0, 0], "r": 0, "d": {"altura": altura, "diametro": 0.12}, "cor": "#2563EB"}


def poste(chave, x, z, altura=3.5, **resto):
    return {"id": chave, "tipo": "peca", "x": x, "y": 0.12, "z": z, "r": 0, "w": 0.12, "d": 0.12, "h": altura, "peca": {"tipo": "of_poste", "d": {"largura": 0.12, "altura": altura, "profundidade": 0.12}, "cor": "#2563EB"}, **resto}


def maquina(chave="m1", **resto):
    return {"id": chave, "tipo": "maquina", "x": 0, "y": 0, "z": 0, "r": 0, "w": 0.7, "d": 0.85, "h": 1.75, "modelo": "simples-fliperama", "cores": {"cor": "#2563eb"}, "faces": {}, **resto}


def png():
    b = io.BytesIO()
    Image.new("RGB", (40, 30), "#22c55e").save(b, "PNG")
    return SimpleUploadedFile("arte.png", b.getvalue(), content_type="image/png")


class BaseMontar(TestCase):
    def setUp(self):
        pasta = tempfile.mkdtemp()
        self.addCleanup(shutil.rmtree, pasta, ignore_errors=True)
        self.disco = FileSystemStorage(location=pasta, base_url="/media/")
        for modelo, campo in ((MontagemTresD, "arquivo"), (ImagemArquiteto, "arquivo"), (ElementoGuardado, "foto")):
            trocar = mock.patch.object(modelo._meta.get_field(campo), "storage", self.disco)
            trocar.start()
            self.addCleanup(trocar.stop)
        self.super = User.objects.create_superuser("chefe", "chefe@example.com", "senha-segura")

    def enviar(self, dados, user=None):
        self.client.force_login(user or self.super)
        return self.client.post(MONTAR, dados, HTTP_HOST=HOST, HTTP_X_REQUESTED_WITH="XMLHttpRequest")

    def abrir(self, busca="", user=None, **cabecalhos):
        self.client.force_login(user or self.super)
        return self.client.get(MONTAR + busca, HTTP_HOST=HOST, **cabecalhos)

    def dados(self, busca=""):
        resposta = self.abrir(busca)
        self.assertEqual(resposta.status_code, 200)
        return resposta.context["dados"]

    def guardar(self, nome="Palco com 4 postes", pecas=None, objetos=None, **resto):
        pecas = pecas if pecas is not None else [{"tipo": "ficha", "v": 2}, poste("a", -1, -1), poste("b", 1, -1)]
        conteudo = {"objetos": objetos if objetos is not None else [p for p in pecas if p.get("tipo") == "peca"]}
        return self.enviar({"action": "salvar", "nome": nome, "medidas": "[3.5, 2, 2]", "pecas": json.dumps(pecas), "conteudo": json.dumps(conteudo), **resto})

    def arte(self, projeto=None):
        imagem = ImagemArquiteto(projeto=projeto, tipo=ImagemArquiteto.Tipo.FOTO, legenda="arte", largura=40, altura=30, leitura={"oficina": True} if projeto is None else {})
        imagem.arquivo.save("arte.png", png(), save=True)
        return imagem


@override_settings(ALLOWED_HOSTS=["interno.testserver", "testserver"])
class MontarTests(BaseMontar):
    def test_so_o_superadministrador_monta(self):
        """O montador mexe no acervo e no que vai para o site: a mesma regra de sempre. O resto da equipe monta espaços."""
        gestor = User.objects.create_user("gestor", password="senha-segura", is_staff=True)
        atribuir_funcoes(gestor, ["gestao"])
        for quem in (User.objects.create_user("comum", password="senha-segura", is_staff=True), gestor):
            self.assertNotEqual(self.abrir(user=quem).status_code, 200)
            self.assertNotEqual(self.enviar({"action": "salvar", "nome": "X", "pecas": json.dumps([poste("a", 0, 0)])}, user=quem).status_code, 200)
        self.assertFalse(MontagemTresD.objects.exists())
        chefe = self.abrir()
        self.assertEqual(chefe.context["voltar"], "/site/objetos-3d/")
        self.assertContains(chefe, "oficina.js")

    def test_guardar_com_o_glb_e_reabrir(self):
        dados = self.guardar().json()
        self.assertEqual(dados["status"], "sucesso", dados)
        montagem = MontagemTresD.objects.get(pk=dados["id"])
        self.assertEqual((montagem.pecas[0]["tipo"], oficina.quantas(montagem.pecas)), ("ficha", 2))
        self.assertEqual(montagem.pecas[1]["peca"]["cor"], "#2563eb")
        self.assertEqual(montagem.medidas, [3.5, 2.0, 2.0])
        arquivo = SimpleUploadedFile("montagem.glb", glb(caixa([-1, 0, -1], [1, 3.5, 1])), content_type="model/gltf-binary")
        resposta = self.enviar({"action": "arquivo", "id": montagem.pk, "arquivo": arquivo, "foto": png()}).json()
        self.assertEqual(resposta["status"], "sucesso", resposta)
        montagem.refresh_from_db()
        self.assertTrue(self.disco.exists(montagem.arquivo.name))
        # reabrir: o mesmo objeto; a cópia é um novo, com o nome dizendo
        self.assertEqual(self.dados(f"?m={montagem.pk}")["montagem"]["pecas"], montagem.pecas)
        copia = self.dados(f"?m={montagem.pk}&copia=1")
        self.assertIsNone(copia["montagem"])
        self.assertEqual(copia["partida"]["nome"], "Palco com 4 postes (outro)")
        # de novo com o mesmo id: não vira outro, e o arquivo velho não fica órfão
        velho = montagem.arquivo.name
        self.assertEqual(self.guardar("Palco maior", id=montagem.pk).json()["id"], montagem.pk)
        with self.captureOnCommitCallbacks(execute=True):
            self.enviar({"action": "arquivo", "id": montagem.pk, "arquivo": SimpleUploadedFile("m.glb", glb(caixa([-2, 0, -1], [2, 3, 1])))})
        montagem.refresh_from_db()
        self.assertEqual((MontagemTresD.objects.count(), montagem.nome, self.disco.exists(velho) and velho != montagem.arquivo.name), (1, "Palco maior", False))

    def test_o_que_se_guarda_aparece_na_colecao_dos_espacos(self):
        dados = self.guardar().json()
        irmao = ElementoGuardado.objects.get(chave=f"montagem-{dados['id']}")
        self.assertEqual((irmao.nome, irmao.ativo, len(irmao.objetos)), ("Palco com 4 postes", True, 2))
        self.assertEqual((dados["item"]["montagem"], oficina.montagem_do_guardado(irmao)), (dados["id"], dados["id"]))
        self.assertIsNone(oficina.montagem_do_guardado(ElementoGuardado(chave="montagem-x")))
        # aberto pela coleção, é o mesmo objeto (guardar de novo não faz outro)
        self.assertEqual(self.dados(f"?e={irmao.pk}")["montagem"]["id"], dados["id"])
        # grande demais para um espaço: fica no acervo, com o recado, e fora da coleção
        muitas = [poste(f"p{i}", i % 20, i // 20) for i in range(oficina.regras.MAX_CONJUNTO + 1)]
        grande = self.guardar("Enorme", muitas).json()
        self.assertIsNone(grande["item"])
        self.assertIn("não entra num espaço de uma vez", grande["recado"])

    def test_sem_nome_ou_sem_pecas_nao_guarda(self):
        self.assertEqual(self.guardar("").status_code, 400)
        self.assertEqual(self.guardar("Vazia", [{"tipo": "ficha", "v": 2}]).status_code, 400)
        self.assertEqual(self.enviar({"action": "salvar", "nome": "Torta", "pecas": "{isto não é json"}).status_code, 400)
        self.assertFalse(MontagemTresD.objects.exists())

    def test_tirar_do_acervo_nao_apaga_e_volta(self):
        pk = self.guardar().json()["id"]
        self.assertEqual(self.enviar({"action": "apagar", "id": pk}).json()["status"], "sucesso")
        self.assertEqual((MontagemTresD.objects.get(pk=pk).ativo, ElementoGuardado.objects.get(chave=f"montagem-{pk}").ativo), (False, False))
        self.assertNotIn(pk, [m["id"] for m in self.dados()["montagens"]])
        self.enviar({"action": "restaurar", "id": pk})
        self.assertEqual((MontagemTresD.objects.get(pk=pk).ativo, ElementoGuardado.objects.get(chave=f"montagem-{pk}").ativo), (True, True))
        self.assertIn(pk, [m["id"] for m in self.dados()["montagens"]])
        self.assertEqual(self.enviar({"action": "apagar", "id": 9999}).status_code, 409)

    def test_a_montagem_de_antes_continua_abrindo(self):
        """Lista de peças com `p` e `d`, sem ficha: fica no banco como estava, e quem a lê é a tela."""
        antiga = MontagemTresD.objects.create(nome="Torre antiga", pecas=[coluna(0), coluna(1.5)])
        self.assertEqual(self.dados(f"?m={antiga.pk}")["montagem"]["pecas"], antiga.pecas)
        self.assertEqual((oficina.quantas(antiga.pecas), oficina.lado_de(antiga.pecas)), (2, "brinquedos"))
        self.assertEqual([m["pecas"] for m in self.dados()["montagens"]], [2])

    def test_os_enderecos_de_cada_origem(self):
        produto = Brinquedos.objects.create(nome_brinquedo="Mesa inventada", descricao="x", avaliacao=5, voltz="220V")
        partida = lambda busca: self.dados(busca)["partida"]  # noqa: E731
        self.assertEqual(partida("?por=fabrica-strike-kids"), {"arquivo": {"de": "fabrica", "ref": "strike-kids"}})
        self.assertEqual(partida("?por=modulo-7"), {"arquivo": {"de": "modulo", "ref": 7}})
        self.assertEqual(partida(f"?produto={produto.pk}"), {"produto": produto.pk})
        for tipo in ("brinquedao", "maquina", "zero"):
            self.assertEqual(partida(f"?tipo={tipo}"), {"tipo": tipo})
        # o que não existe abre o começo, sem quebrar
        for busca in ("?por=fabrica-nao-existe", "?por=../../etc-1", "?tipo=foguete", "?m=9999", "?e=9999", "?produto=abc", "?projeto=9999"):
            self.assertEqual(partida(busca), {}, busca)

    def test_a_arte_enviada_e_da_casa_e_o_que_nao_e_imagem_nao_entra(self):
        [arte] = self.enviar({"action": "imagem", "arquivos": png()}).json()["imagens"]
        imagem = ImagemArquiteto.objects.get(pk=arte["id"])
        self.assertIsNone(imagem.projeto_id)
        self.assertIn(imagem, oficina.imagens_da_casa())
        self.assertEqual(self.enviar({"action": "imagem", "arquivos": SimpleUploadedFile("a.png", b"nada")}).status_code, 400)
        self.assertEqual(self.enviar({"action": "imagem"}).status_code, 400)

    def test_mais_usadas_le_a_montagem_de_antes_e_a_de_agora(self):
        MontagemTresD.objects.create(nome="A", pecas=[coluna(0), coluna(1), coluna(2, 2.0)])
        MontagemTresD.objects.create(nome="B", pecas=[{"tipo": "ficha", "v": 2}, poste("a", 0, 0), poste("b", 1, 0), poste("c", 2, 0)])
        atalhos = {a["tipo"]: a for a in self.dados()["biblioteca"]["mais_usadas"]}
        self.assertEqual((atalhos["coluna"]["d"]["altura"], atalhos["coluna"]["vezes"]), (3.5, 2))
        self.assertEqual(atalhos["of_poste"]["vezes"], 3)
        # usada uma vez só: ainda não é atalho
        self.assertNotIn(2.0, [a["d"]["altura"] for a in atalhos.values()])

    def test_aprender_as_pecas_que_se_repetem_num_3ds(self):
        # 4 colunas iguais (12 triângulos cada) e uma peça diferente
        vertices, faces = [], []
        def caixa_3ds(x0, z0, l, p, a):
            base = len(vertices)
            for dx in (0, l):
                for dy in (0, p):
                    for dz in (0, a):
                        vertices.append((x0 + dx, z0 + dy, dz))
            for f in ((0, 1, 3), (0, 3, 2), (4, 6, 7), (4, 7, 5), (0, 4, 5), (0, 5, 1), (2, 3, 7), (2, 7, 6), (0, 2, 6), (0, 6, 4), (1, 5, 7), (1, 7, 3)):
                faces.append(tuple(base + i for i in f))
        import struct
        def bloco(cid, corpo):
            return struct.pack("<HI", cid, 6 + len(corpo)) + corpo
        objetos = b""
        for i, (x, l, p, a) in enumerate([(0, 120, 120, 3500), (1500, 120, 120, 3500), (3000, 120, 120, 3500), (4500, 120, 120, 3500), (0, 1500, 1500, 60)]):
            vertices.clear(); faces.clear()
            caixa_3ds(x, 0, l, p, a)
            verts = struct.pack("<H", len(vertices)) + b"".join(struct.pack("<3f", *v) for v in vertices)
            fcs = struct.pack("<H", len(faces)) + b"".join(struct.pack("<4H", *f, 0) for f in faces)
            objetos += bloco(0x4000, f"obj{i}\0".encode() + bloco(0x4100, bloco(0x4110, verts) + bloco(0x4120, fcs)))
        dados_3ds = bloco(0x4D4D, bloco(0x3D3D, objetos))
        resposta = self.enviar({"action": "aprender", "arquivo3d": SimpleUploadedFile("fabrica.3ds", dados_3ds)})
        dados = resposta.json()
        self.assertEqual(dados["status"], "sucesso", dados)
        self.assertEqual(len(dados["pecas"]), 1)
        peca = dados["pecas"][0]
        self.assertEqual(peca["vezes"], 4)
        self.assertEqual(peca["categoria"], "torre")
        self.assertTrue(peca["nome"].startswith("Coluna 3,50"))
        self.assertEqual(peca["medidas"][0], 3.5)

    def test_aprender_pede_um_formato_com_pecas_separadas(self):
        resposta = self.enviar({"action": "aprender", "arquivo3d": SimpleUploadedFile("x.stl", b"solid x\nendsolid x\n")})
        self.assertEqual(resposta.status_code, 400)

@override_settings(ALLOWED_HOSTS=["interno.testserver", "testserver"])
class NoEspacoTests(BaseMontar):
    """O objeto e o espaço: um entra no outro."""

    def setUp(self):
        super().setUp()
        self.projeto = ProjetoArquiteto.objects.create(nome="[Exemplo] Salão", dados={"tema": "selva", "espaco": {"pe_direito": 4}, "objetos": []})

    def por(self, *objetos):
        self.projeto.dados["objetos"] = list(objetos)
        self.projeto.save()

    def test_o_grupo_do_espaco_abre_no_montador_e_sabe_de_onde_saiu(self):
        pk = self.guardar().json()["id"]
        self.por(poste("a", 1, 1, grupo=f"mt{pk}-abc", nomeGrupo="Palco com 4 postes"), poste("b", 2, 1, grupo=f"mt{pk}-abc", nomeGrupo="Palco com 4 postes"), poste("c", 4, 4, nome="Outro"))
        espaco = self.dados(f"?projeto={self.projeto.pk}&grupo=mt{pk}-abc")["espaco"]
        self.assertEqual((espaco["ids"], espaco["nome"], espaco["montagem"]["id"]), (["a", "b"], "Palco com 4 postes", pk))
        self.assertEqual(self.abrir(f"?projeto={self.projeto.pk}&grupo=mt{pk}-abc").context["voltar"], f"/arquiteto/{self.projeto.pk}/")
        sozinho = self.dados(f"?projeto={self.projeto.pk}&objeto=c")["espaco"]
        self.assertEqual((sozinho["ids"], sozinho["montagem"]), (["c"], None))
        self.assertIsNone(self.dados(f"?projeto={self.projeto.pk}&objeto=sumiu")["espaco"])

    def test_fazer_o_meu_a_partir_deste_nao_mexe_no_projeto(self):
        arte = self.arte(self.projeto)
        self.por({"id": "m", "tipo": "peca", "x": 1, "y": 0, "z": 1, "r": 90, "w": 0.7, "d": 0.85, "h": 1.75, "nome": "Gabinete", "peca": {"tipo": "mq_simples-fliperama", "d": {"arte_letreiro": arte.pk / 10000}, "cor": "#2563eb"}})
        antes = json.dumps(self.projeto.dados, sort_keys=True)
        dados = self.dados(f"?projeto={self.projeto.pk}&objeto=m&meu=1")
        self.assertIsNone(dados["espaco"])  # sem `espaco`, guardar faz um objeto novo e nunca escreve no projeto
        self.assertEqual((dados["partida"]["nome"], len(dados["partida"]["pecas"])), ("Gabinete (o meu)", 1))
        # a arte da face só existe no projeto: vai junto, senão a máquina abre sem ela
        self.assertIn(arte.pk, [i["id"] for i in dados["imagens"]])
        self.assertNotIn(arte.pk, [i["id"] for i in self.dados()["imagens"]])
        self.projeto.refresh_from_db()
        self.assertEqual(json.dumps(self.projeto.dados, sort_keys=True), antes)

    def test_a_arte_do_projeto_ganha_uma_copia_da_casa_ao_guardar(self):
        arte = self.arte(self.projeto)
        dados = self.guardar("Com arte", [{"tipo": "ficha", "v": 2, "lado": "maquinas"}, maquina(faces={"letreiro": {"imagem": arte.pk}, "painel": {"imagem": 9999}})], objetos=[]).json()
        nova = dados["trocadas"][str(arte.pk)]
        self.assertNotEqual(nova, arte.pk)
        self.assertIsNone(ImagemArquiteto.objects.get(pk=nova).projeto_id)
        self.assertEqual(MontagemTresD.objects.get().pecas[1]["faces"], {"letreiro": {"imagem": nova}})  # a que não existe sai

    def test_levar_a_arte_da_casa_para_o_projeto(self):
        casa, outro = self.arte(), ProjetoArquiteto.objects.create(nome="[Exemplo] Outro", dados={})
        alheia = self.arte(outro)
        trocadas = self.enviar({"action": "levar_imagens", "projeto": self.projeto.pk, "imagens": json.dumps([casa.pk, alheia.pk, "x"])}).json()["trocadas"]
        self.assertEqual(set(trocadas), {str(casa.pk)})  # a de outro projeto nunca sai dele
        self.assertEqual(ImagemArquiteto.objects.get(pk=trocadas[str(casa.pk)]).projeto_id, self.projeto.pk)

    def test_a_lista_e_a_leitura_dos_espacos(self):
        ProjetoArquiteto.objects.create(nome="[Exemplo] Arquivado", dados={}, situacao=ProjetoArquiteto.Situacao.ARQUIVADO)
        self.assertEqual([e["nome"] for e in self.enviar({"action": "espacos"}).json()["espacos"]], ["[Exemplo] Salão"])
        lido = self.enviar({"action": "ler_espaco", "projeto": self.projeto.pk}).json()
        self.assertEqual((lido["documento"], lido["edicao"]), (self.projeto.dados, self.projeto.edicao))
