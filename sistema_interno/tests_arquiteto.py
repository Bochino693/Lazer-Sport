"""O Arquiteto 3D no servidor (LEIA-ME-V10, seção 191): guardar, o link do cliente e a página Projetos do site.

O que se garante: só quem é da equipe comercial projeta; a aba esquecida não
apaga o trabalho novo; o que sai para o cliente e para o site vai sem notas,
sem o nome interno e sem o cliente; a equipe escolhe o que aparece no site, e
o que está escondido não abre nem com o endereço na mão; e, sem projeto em 3D
visível, a galeria de fotos de antes continua.
"""
import copy
import io
import json
import re
import shutil
import subprocess
import tempfile
from pathlib import Path
from unittest import mock, skipUnless

from django.contrib.auth.models import Group, User
from django.core.cache import cache
from django.core.files.uploadedfile import SimpleUploadedFile
from django.test import TestCase, override_settings
from PIL import Image

from core.models import BrinquedosProjeto, Projetos

from .arquiteto import ia, regras, repertorio
from .models import ElementoGuardado, ImagemArquiteto, ProjetoArquiteto, ProjetoPublicado
from .permissoes import PRODUCAO, VENDAS

HOST = "interno.testserver"


def jpg(cor=(240, 120, 30)):
    saida = io.BytesIO()
    Image.new("RGB", (1500, 1000), cor).save(saida, "JPEG")
    return SimpleUploadedFile("capa.jpg", saida.getvalue(), content_type="image/jpeg")


def documento(**mais):
    return {
        "espaco": {"contorno": [[-6, -4], [6, -4], [6, 4], [-6, 4]], "arestas": ["parede", "parede", "aberto", "parede"], "pe_direito": 4},
        "tema": "moderno",
        "criterios": {"publico": 300},
        "objetos": [{"id": "a1", "tipo": "area", "area": "blocos", "nx": 6, "nz": 2, "x": 0, "z": 0, "w": 6, "d": 2, "h": 2.6, "r": 0, "nota": "cliente pediu desconto", "blocos": []}],
        **mais,
    }


class BaseArquiteto(TestCase):
    def setUp(self):
        cache.clear()
        pasta = tempfile.mkdtemp()
        self.addCleanup(shutil.rmtree, pasta, ignore_errors=True)
        troca = override_settings(ARQUITETO_PRIVADO_DIR=pasta)
        troca.enable()
        self.addCleanup(troca.disable)
        self.chefe = User.objects.create_superuser("chefe", "chefe@example.com", "senha-segura")
        self.projeto = ProjetoArquiteto.objects.create(nome="Obra do Cliente Sigiloso", cliente_nome="Cliente Sigiloso", dados=regras.limpar_documento(documento()))

    def enviar(self, acao, dados=None, *, pk=None, user=None, tela=None):
        self.client.force_login(user or self.chefe)
        url = tela or f"/arquiteto/{pk or self.projeto.pk}/"
        with self.captureOnCommitCallbacks(execute=True):
            return self.client.post(url, {"action": acao, **(dados or {})}, HTTP_HOST=HOST, HTTP_X_REQUESTED_WITH="XMLHttpRequest")

    def publicar(self, **mais):
        return self.enviar("site", {
            "fazer": "publicar", "titulo": "Circuito com piscina", "texto": "Para crianças de 3 a 10 anos.\n\nCom piscina de bolinhas.", "medidas": "12,00 × 8,00 m",
            "itens": json.dumps(["Brinquedão", "Área baby"]), "dados": json.dumps(documento()), "capa": jpg(), **mais,
        })

    def no_site(self, caminho):
        self.client.logout()
        return self.client.get(caminho, HTTP_HOST="testserver")


class GuardarTests(BaseArquiteto):
    def test_guarda_e_recusa_a_aba_esquecida(self):
        r = self.enviar("salvar", {"dados": json.dumps(documento()), "edicao": self.projeto.edicao})
        self.assertEqual(r.status_code, 200, r.content[:300])
        velha = self.enviar("salvar", {"dados": json.dumps(documento(objetos=[])), "edicao": self.projeto.edicao})
        self.assertEqual(velha.status_code, 409)
        self.projeto.refresh_from_db()
        self.assertEqual(len(self.projeto.dados["objetos"]), 1)

    def test_so_a_equipe_comercial_projeta(self):
        fabrica = User.objects.create_user("fabrica", "f@example.com", "senha-segura", is_staff=True)
        fabrica.groups.add(Group.objects.get_or_create(name=PRODUCAO)[0])
        r = self.enviar("site", {"fazer": "publicar"}, user=fabrica)
        self.assertIn(r.status_code, (302, 403))
        self.assertFalse(ProjetoPublicado.objects.exists())
        vendas = User.objects.create_user("vendas", "v@example.com", "senha-segura", is_staff=True)
        vendas.groups.add(Group.objects.get_or_create(name=VENDAS)[0])
        self.client.force_login(vendas)
        self.assertEqual(self.client.get("/arquiteto/", HTTP_HOST=HOST).status_code, 200)

    def test_a_liberacao_de_ficar_em_cima_fica_no_documento(self):
        placa = {"id": "p1", "tipo": "apoio", "apoio": "letreiro", "x": 0, "z": 0, "w": 1, "d": 0.2, "h": 0.5, "r": 0}
        for valor, fica in ((True, True), (False, False), ("sim", False), (1, False), (None, False)):
            with self.subTest(valor=valor):
                limpo = regras.limpar_documento(documento(objetos=[{**placa, "livre": valor}]))["objetos"][0]
                self.assertEqual(limpo.get("livre", False), fica)

    def test_blocos_soltos_sao_conferidos(self):
        doc = documento()
        doc["objetos"][0]["blocos"] = [{"t": "piscina", "x": 0, "z": 0, "w": 2, "d": 2}, {"t": "<script>", "x": 0, "z": 0}, {"t": "nao-existe", "x": 2, "z": 0}]
        guardado = regras.limpar_documento(doc)
        self.assertEqual(len(guardado["objetos"][0]["blocos"]), 1)
        limpo = json.dumps(guardado, ensure_ascii=False)
        self.assertNotIn("script", limpo)
        self.assertNotIn("nao-existe", limpo)


class ColecaoTests(BaseArquiteto):
    """A coleção da equipe: guardar um pedaço do projeto e usar em outro."""

    def conjunto(self, **mais):
        bloco = {"id": "e1", "tipo": "area", "area": "blocos", "nx": 2, "nz": 2, "x": 0, "z": 0, "w": 2.19, "d": 2.19, "h": 2.2, "r": 0, "nota": "cliente pediu desconto", "travado": True, "blocos": [{"t": "piscina", "x": 0, "z": 0, "w": 2, "d": 2}]}
        return {"objetos": [bloco], "w": 2.19, "d": 2.19, "h": 2.2, **mais}

    def guardar(self, nome="Piscina da equipe", **mais):
        return self.enviar("guardar_elemento", {"nome": nome, "conteudo": json.dumps(self.conjunto(**mais))})

    def test_guarda_sem_a_nota_do_cliente_e_devolve_o_conteudo_so_quando_pedem(self):
        r = self.guardar()
        self.assertEqual(r.status_code, 200, r.content[:300])
        guardado = ElementoGuardado.objects.get()
        self.assertEqual((guardado.nome, guardado.quantos, guardado.largura, guardado.criado_por), ("Piscina da equipe", 1, 2.19, self.chefe))
        self.assertNotIn("nota", guardado.objetos[0])
        self.assertNotIn("travado", guardado.objetos[0])
        outro = ProjetoArquiteto.objects.create(nome="Outra obra", dados=regras.limpar_documento(documento()))
        tela = self.client.get(f"/arquiteto/{outro.pk}/", HTTP_HOST=HOST).content.decode()
        self.assertIn("Piscina da equipe", tela, "a coleção serve em todos os projetos")
        r = self.enviar("colecao", {"ids": json.dumps([guardado.pk, "x", 999999])}, pk=outro.pk).json()
        self.assertEqual([i["objetos"][0]["blocos"][0]["t"] for i in r["itens"]], ["piscina"])

    def test_recusa_sem_nome_vazio_e_desconhecido(self):
        self.assertEqual(self.guardar(nome="  ").status_code, 400)
        self.assertEqual(self.guardar(objetos=[]).status_code, 400)
        self.assertEqual(self.guardar(objetos=[{"id": "x", "tipo": "<script>"}]).status_code, 400)
        self.assertFalse(ElementoGuardado.objects.exists())

    def test_muda_o_nome_e_tira_sem_mexer_nos_projetos(self):
        self.guardar()
        guardado = ElementoGuardado.objects.get()
        self.assertEqual(self.enviar("elemento", {"elemento": guardado.pk, "nome": "Piscina grande"}).json()["item"]["nome"], "Piscina grande")
        antes = ProjetoArquiteto.objects.get(pk=self.projeto.pk).dados
        self.assertEqual(self.enviar("elemento", {"elemento": guardado.pk, "tirar": "1"}).status_code, 200)
        self.assertNotIn("Piscina grande", self.client.get(f"/arquiteto/{self.projeto.pk}/", HTTP_HOST=HOST).content.decode())
        self.assertEqual(ProjetoArquiteto.objects.get(pk=self.projeto.pk).dados, antes)
        self.assertEqual(self.enviar("elemento", {"elemento": guardado.pk, "nome": "De volta"}).status_code, 409, "o que saiu da coleção não se mexe mais")

    def test_a_fabrica_nao_guarda(self):
        fabrica = User.objects.create_user("fabrica", "f@example.com", "senha-segura", is_staff=True)
        fabrica.groups.add(Group.objects.get_or_create(name=PRODUCAO)[0])
        r = self.enviar("guardar_elemento", {"nome": "X", "conteudo": json.dumps(self.conjunto())}, user=fabrica)
        self.assertIn(r.status_code, (302, 403))
        self.assertFalse(ElementoGuardado.objects.exists())

    def test_o_grupo_do_conjunto_fica_no_documento(self):
        doc = documento()
        doc["objetos"][0].update(grupo="g1", nomeGrupo="Circuito")
        o = regras.limpar_documento(doc)["objetos"][0]
        self.assertEqual((o["grupo"], o["nomeGrupo"]), ("g1", "Circuito"))
        self.assertEqual(regras.limpar_documento(documento(gerador={"colecao": {"3": 2, "x": 1, "4": 0}}))["gerador"]["colecao"], {"3": 2})


class OrdensDaArquitetaTests(TestCase):
    """O que a inteligência artificial manda fazer com os blocos só passa se existir."""

    def setUp(self):
        cache.clear()
        self.situacao = {"objetos": [
            {"id": "o1", "tipo": "area", "chave": "blocos", "blocos": [{"id": "o1#0", "chave": "piso"}, {"id": "o1#1", "chave": "piscina"}]},
            {"id": "o2", "tipo": "area", "chave": "blocos", "blocos": []}, {"id": "o3", "tipo": "area", "chave": "parque", "blocos": [{"id": "o3#0"}]}, {"id": "o4", "tipo": "item", "chave": "8"}]}

    def passa(self, acao, **mais):
        ids, familias, blocos = ia.alvos_da_situacao(self.situacao)
        return ia.limpar_operacoes([{"acao": acao, **mais}], ids, regras.catalogo(), familias, blocos, [7])[0]

    def test_ordens_boas(self):
        for acao, mais in (
            ("elemento", {"tipo": "cama"}), ("elemento", {"tipo": "tirolesa"}), ("bloco", {"alvo": "o1", "tipo": "toboga"}), ("trocar", {"alvo": "o1#0", "tipo": "ondas"}), ("soltar", {"alvo": "o1#1"}),
            ("juntar", {"alvo": "o1", "texto": "o2"}), ("juntar", {"alvo": "o1"}), ("colecao", {"tipo": "7"}), ("remover", {"alvo": "o1#0"}), ("cor", {"alvo": "o1#0", "cor": "#ff0000"}), ("opcao", {"alvo": "o1#0", "tipo": "vira", "texto": "esq"}),
        ):
            self.assertEqual(len(self.passa(acao, **mais)), 1, (acao, mais))

    def test_ordens_que_nao_existem_caem(self):
        for acao, mais in (
            ("elemento", {"tipo": "vao"}), ("elemento", {"tipo": "foguete"}), ("bloco", {"alvo": "o1", "tipo": "ninja"}), ("bloco", {"alvo": "o4", "tipo": "piso"}), ("trocar", {"alvo": "o1", "tipo": "ondas"}), ("trocar", {"alvo": "o1#9", "tipo": "ondas"}),
            ("soltar", {"alvo": "o1"}), ("juntar", {"alvo": "o4"}), ("juntar", {"alvo": "o1", "texto": "o4"}), ("colecao", {"tipo": "8"}), ("travar", {"alvo": "o1#0"}), ("opcao", {"alvo": "o1#0", "tipo": "vira", "texto": "cima"}), ("opcao", {"alvo": "o1#0", "tipo": "porte", "texto": "p"}),
        ):
            self.assertEqual(self.passa(acao, **mais), [], (acao, mais))

    def test_papel_adesivo_e_textura_da_arquiteta(self):
        for acao, mais in (
            ("papel", {"alvo": "paredes", "tipo": "dinos"}), ("papel", {"alvo": "lado2", "tipo": ""}), ("adesivo", {"alvo": "lado12", "tipo": "leao"}), ("adesivo", {"alvo": "piso", "tipo": "amarelinha", "x": 2, "z": 3}),
            ("adesivo", {"alvo": "o4", "tipo": "estrela"}), ("adesivo", {"alvo": "lado1", "tipo": "texto", "texto": "Bem-vindos"}), ("textura", {"alvo": "o1", "tipo": "listras"}), ("textura", {"alvo": "paredes", "tipo": "tijolinho"}),
        ):
            self.assertEqual(len(self.passa(acao, **mais)), 1, (acao, mais))
        for acao, mais in (
            ("papel", {"alvo": "piso", "tipo": "dinos"}), ("papel", {"alvo": "paredes", "tipo": "inventado"}), ("adesivo", {"alvo": "lado0", "tipo": "leao"}), ("adesivo", {"alvo": "paredes", "tipo": "leao"}), ("adesivo", {"alvo": "o9", "tipo": "leao"}),
            ("adesivo", {"alvo": "lado1", "tipo": "inventado"}), ("adesivo", {"alvo": "lado1", "tipo": "texto"}), ("textura", {"alvo": "piso", "tipo": "listras"}), ("textura", {"alvo": "o1", "tipo": "inventada"}), ("remover", {"alvo": "a1"}),
        ):
            self.assertEqual(self.passa(acao, **mais), [], (acao, mais))
        self.assertEqual(len(self.passa("adesivo", alvo="lado1", tipo="texto", texto="x" * 90)[0]["texto"]), 40)
        # o adesivo só se tira se o navegador disse que ele existe
        colados = ia.adesivos_da_situacao({"ambiente": {"adesivos": [{"id": "a1", "arte": "leao"}, "lixo", {"arte": "sem id"}]}})
        self.assertEqual(colados, {"a1"})
        self.assertEqual(ia.adesivos_da_situacao({"ambiente": "lixo"}), set())
        boas, fora = ia.limpar_operacoes([{"acao": "remover", "alvo": "a1"}, {"acao": "mover", "alvo": "a1"}], set(), regras.catalogo(), adesivos=colados)
        self.assertEqual(([o["acao"] for o in boas], fora), (["remover"], 1))

    def test_a_arquiteta_conhece_o_que_veste_a_sala(self):
        texto = ia._instrucoes_da_conversa(regras.catalogo(), [])[0]["text"]
        for pedaco in ("dinos", "amarelinha = Amarelinha", "tijolinho = Tijolinho", "- adesivo: alvo", "- papel: alvo", "- textura: alvo"):
            self.assertIn(pedaco, texto)
        # as famílias que o sorteio usa por tema existem na biblioteca de adesivos, e as artes de chão também
        do_sorteio, artes = (ARQUITETO_JS / "repertorio.js").read_text(encoding="utf-8"), (ARQUITETO_JS / "adesivos.js").read_text(encoding="utf-8")
        familias = set(re.findall(r"(\w+): \[\"", artes.split("export const FAMILIAS = {")[1].split("};")[0]))
        por_tema = do_sorteio.split("const FAMILIAS_DO_TEMA = {")[1].split("};")[0]
        self.assertEqual(set(re.findall(r"(\w+): \[", por_tema)), set(regras.TEMAS))
        por_formato = do_sorteio.split("const FAMILIAS_DO_FORMATO = {")[1].split("};")[0]
        self.assertEqual(set(re.findall(r"(\w+): \[", por_formato)) - {f["chave"] for f in repertorio.FORMATOS}, set())
        self.assertEqual({f for t in (por_tema, por_formato) for f in re.findall(r'"(\w+)"', t)} - familias, set())
        self.assertEqual(set(re.findall(r'"(\w+)"', do_sorteio.split("const NO_CHAO = {")[1].split("};")[0])) - set(regras.ADESIVOS), set())

    def test_os_blocos_do_servidor_sao_os_do_desenho(self):
        pasta = Path(__file__).parent / "static" / "interno" / "arquiteto"
        for arquivo, familia in (("blocos.js", regras.BLOCOS), ("parque.js", regras.BLOCOS_DO_PARQUE)):
            achados = {m[0]: (m[1], int(m[2]), int(m[3])) for m in re.findall(r'^  (\w+): \{ nome: "([^"]+)",(?: camada: \d,)? w: (\d+), d: (\d+)', (pasta / arquivo).read_text(encoding="utf-8"), re.M)}
            self.assertEqual(achados, familia, arquivo)
        # no mundo de bolinhas, o servidor não pode conhecer peça nem medida que o desenho não tem
        desenho = "\n".join((pasta / a).read_text(encoding="utf-8") for a in ("mundo.js", "formas.js"))
        achados = {m[0]: (m[1], int(m[2]), int(m[3])) for m in re.findall(r'^  (\w+): \{ nome: "([^"]+)", w: (\d+), d: (\d+)', desenho, re.M)}
        self.assertEqual(achados, regras.BLOCOS_DO_MUNDO)
        # peça que o servidor não conhece some do projeto ao guardar, e leva embora a ligação que ela fazia
        feitios = {f for lista in re.findall(r"feitios: \[([^\]]*)\]", desenho) for f in re.findall(r'"(\w+)"', lista)}
        self.assertEqual(feitios - set(regras.OPCOES_DO_BLOCO["feitio"]), set())


ARQUITETO_JS = Path(__file__).parent / "static" / "interno" / "arquiteto"


class RepertorioTests(TestCase):
    """O repertório de formatos: tudo que ele cita existe no desenho e nas listas do servidor."""

    def test_cada_formato_so_cita_o_que_existe(self):
        areas = regras._areas()
        self.assertEqual(len(repertorio.CHAVES), len(repertorio.FORMATOS))
        self.assertEqual(len({f["nome"] for f in repertorio.FORMATOS}), len(repertorio.FORMATOS))
        for f in repertorio.FORMATOS:
            with self.subTest(f["chave"]):
                self.assertIn(f["linha"], regras.LINHAS)
                self.assertIn(f["tema"], regras.TEMAS)
                self.assertIn(f["ceu"], ("", *regras.CEUS))
                self.assertIn(f["base"], regras.BASES["mundo"])
                self.assertLess(f["m2"][0], f["m2"][1])
                self.assertTrue(f["porque"] and f["regras"] and f["percurso"].endswith("."))
                self.assertTrue(set(f["para"]) <= set(repertorio.PARA))
                self.assertTrue(set(f["pesos"]) <= {*areas, "eletronicos"})
                self.assertTrue(f["principal"] == "" or f["principal"] in f["pesos"])
                self.assertTrue(set(f["mundo"]) <= set(regras.PEDIDOS_DO_MUNDO))
                self.assertTrue(set(f["blocos"]) <= set(regras.PEDIDOS_DOS_BLOCOS))
                self.assertTrue(set(f["parque"]) <= set(regras.PEDIDOS_DO_PARQUE))
                self.assertTrue(set(f["lojas"]) <= set(regras.LOJAS))
                self.assertTrue(set(f["pele"].values()) <= set(regras.PELES))
                self.assertTrue(set(f["pele"]) <= set(repertorio.COM_PELE))
                self.assertTrue(set(f["maquinas"]) <= set(repertorio.MAQUINAS))
                self.assertTrue({*f["faz"], *f["apoio"]} <= set(regras.APOIO))
                self.assertTrue(f["esporte"] == "" or f["esporte"] in regras.ESPORTES)
                self.assertTrue(set(f["conta"]) <= {*f["mundo"], *f["pesos"], *(t for t, _ in f["soltos"]), "portal"})
                for t, q in [*f["feitios"].items(), *map(tuple, f["soltos"])]:
                    self.assertIn(t, regras.BLOCOS_DO_MUNDO)
                    self.assertTrue(q == "" or q in self._feitios()[t], (t, q))

    def _feitios(self):
        desenho = "\n".join((ARQUITETO_JS / a).read_text(encoding="utf-8") for a in ("mundo.js", "formas.js"))
        achados = {m[0]: re.findall(r'"(\w*)"', m[1]) for m in re.findall(r"^  (\w+): \{ nome: .*?feitios: \[([^\]]*)\]", desenho, re.M)}
        return {t: achados.get(t, []) for t in regras.BLOCOS_DO_MUNDO}

    def test_o_que_fica_no_alto_sempre_sobe_e_desce(self):
        """Nada solto: quem põe robô, nave, cápsula ou sacada põe também por onde descer."""
        for f in repertorio.FORMATOS:
            if set(f["mundo"]) & {"robo", "nave", "capsula", "sacada"}:
                self.assertTrue(set(f["mundo"]) & {"pistas", "tubo", "tambor", "castelo"}, f["chave"])

    def test_tem_formato_para_cada_linha_em_qualquer_sala(self):
        for m2, lado, pe in ((20, 4, 3), (48, 6, 3), (108, 9, 4), (140, 10, 4), (280, 14, 4), (600, 20, 5), (30, 5, 2.4), (80, 8, 2.4), (300, 15, 2.5)):
            for linha in regras.LINHAS:
                self.assertTrue([f for f in repertorio.FORMATOS if f["linha"] == linha and repertorio.cabe(f, m2, lado, pe)], (m2, linha))

    def test_os_nomes_das_pecas_sao_os_do_desenho(self):
        texto = "\n".join((ARQUITETO_JS / a).read_text(encoding="utf-8") for a in ("mundo.js", "formas.js"))
        self.assertEqual(set(repertorio.VIDA), set(regras.BLOCOS_DO_MUNDO))
        for chave, (nome, faz) in repertorio.VIDA.items():
            self.assertIn(f'"{nome}"', texto, chave)
            for proprio in re.findall(r"(?:é a|é o|babado a|cogumelo a|cogumelo o|faixas a|bichinhos o|estrelado o) ([A-ZÁ][\w-]+(?: (?:d[aeo]s?|que)? ?[A-ZÁ][\w-]+)*)", faz):
                self.assertIn(f'"{proprio}"', texto, chave)

    def test_as_linhas_da_tela_sao_as_do_servidor(self):
        from .views_arquiteto import _linhas_pedidas

        nomes = dict(re.findall(r'^  (\w+): \{ nome: "([^"]+)", sub:', (ARQUITETO_JS / "repertorio.js").read_text(encoding="utf-8"), re.M))
        self.assertEqual(set(nomes), set(regras.LINHAS))
        self.assertEqual(_linhas_pedidas(list(nomes.values())), set(regras.LINHAS))
        self.assertEqual(_linhas_pedidas(["tematico", "outra", 3, None]), {"tematico"})
        self.assertEqual(_linhas_pedidas("moderno"), set())

    def test_o_texto_da_ia_leva_nome_funcao_e_caminho(self):
        texto = ia.pensar.__globals__["repertorio"].texto_para_ia() + repertorio.pecas_para_ia()
        for trecho in ("Nave Chuva de Bolinhas", "solta as bolinhas em chuva", "percurso: Sobe", "missao_lunar"):
            self.assertIn(trecho, texto)

    def test_formato_ensinado_so_com_o_que_a_casa_conhece(self):
        bom = {"nome": "Doca das boias", "linha": "moderno", "tema": "praia", "ceu": "nuvens", "pesos": {"mundo": 50, "submarino": 30}, "mundo": ["boia", "capsula:xadrez", "foguete", "chafariz:roxo", {"bloco": "bicho"}],
               "blocos": ["toboga", "elevador"], "pele": "oceano", "maquinas": ["simulador", "cofre"], "faz": ["mercadinho", "cassino"], "m2": [90, 40], "regras": ["O mar no meio."], "porque": "Todo mundo desce.", "percurso": "Sobe e desce."}
        f = repertorio.limpar_formato(bom, "ref9")
        self.assertEqual((f["chave"], f["mundo"], f["feitios"], f["blocos"], f["maquinas"], f["faz"]), ("ref9", ["boia", "capsula", "chafariz", "bicho"], {"capsula": "xadrez"}, ["toboga"], ["simulador"], ["mercadinho"]))
        self.assertEqual(set(f["pesos"]), {"mundo", "blocos"})
        self.assertEqual(f["pele"], {"blocos": "oceano"})
        self.assertLess(f["m2"][0], f["m2"][1])
        for ruim in (None, "texto", {}, {**bom, "linha": "futurista"}, {**bom, "tema": "marca"}, {**bom, "nome": ""}, {**bom, "pesos": {"submarino": 30}, "mundo": ["foguete"], "blocos": []}):
            self.assertIsNone(repertorio.limpar_formato(ruim, "ref9"), ruim)


class AdesivosTests(BaseArquiteto):
    """Os adesivos, as texturas e as imagens coladas na sala: só entra o que o desenho conhece, e a imagem é sempre deste projeto."""

    def limpar(self, **ambiente):
        return regras.limpar_documento(documento(ambiente=ambiente))["ambiente"]

    def imagem(self, projeto=None, **mais):
        return ImagemArquiteto.objects.create(projeto=projeto or self.projeto, arquivo=jpg(), largura=1500, altura=1000, **mais)

    def guardar(self, doc):
        return self.enviar("salvar", {"dados": json.dumps(doc), "edicao": ProjetoArquiteto.objects.get(pk=self.projeto.pk).edicao}, pk=self.projeto.pk)

    def test_o_cadastro_do_servidor_e_o_do_desenho(self):
        for arquivos, cadastro in ((("adesivos-artes.js", "adesivos-artes2.js", "adesivos-artes3.js"), regras.ADESIVOS), (("texturas.js",), regras.TEXTURAS)):
            do_desenho = {k: v for a in arquivos for k, v in re.findall(r'^  (\w+): \{ nome: "([^"]+)"', (ARQUITETO_JS / a).read_text(encoding="utf-8"), re.M)}
            self.assertEqual(cadastro, do_desenho)
        self.assertGreaterEqual(len(regras.ADESIVOS), 90)
        self.assertGreaterEqual(len(regras.TEXTURAS), 24)
        lugar, biblioteca = (ARQUITETO_JS / "adesivos-lugar.js").read_text(encoding="utf-8"), (ARQUITETO_JS / "adesivos.js").read_text(encoding="utf-8")
        for onde, quantos in regras.MAX_ADESIVOS.items():
            self.assertRegex(lugar, rf"LIMITES = \{{[^}}]*\b{onde}: {quantos}\b")
        self.assertEqual(tuple(re.findall(r"(\w+): \"", lugar.split("export const FACES = {")[1].split("}")[0])), regras.FACES_DO_OBJETO)
        self.assertEqual(tuple(re.findall(r"(\w+): \"", biblioteca.split("export const LETRAS = {")[1].split("}")[0])), regras.LETRAS_DO_ADESIVO)

    def test_o_adesivo_certo_fica_e_o_errado_sai(self):
        bom = {"id": "a1", "arte": "leao", "x": 2, "y": 1.5, "w": 0.9, "giro": 370, "espelho": True, "livre": True, "contorno": False, "cores": ["#FF0000", "vermelho", "#00ff00"], "script": "x"}
        parede = self.limpar(paredes=[{"textura": "tijolinho", "foto": 7, "adesivos": [
            bom, {**bom}, {**bom, "id": "a2", "arte": "personagem_famoso"}, {**bom, "id": "<b>"}, {**bom, "id": "a3", "w": 900, "x": "nan", "y": -5, "livre": "sim", "cores": ["azul"], "contorno": 1},
            {"id": "t1", "arte": "texto", "texto": "a" * 90, "letra": "arco", "x": 1, "y": 1, "w": 1}, {"id": "t2", "arte": "texto", "texto": "  ", "x": 1, "y": 1, "w": 1}, {"id": "t3", "arte": "texto", "texto": "Oi", "letra": "gotica", "x": 1, "y": 1, "w": 1},
            {"id": "i1", "arte": "imagem", "imagem": 7, "prop": 0.5, "x": 1, "y": 1, "w": 1}, {"id": "i2", "arte": "imagem", "imagem": "7; drop", "x": 1, "y": 1, "w": 1}, {"id": "i3", "arte": "imagem", "imagem": True, "x": 1, "y": 1, "w": 1}, "lixo", None,
        ]}])["paredes"][0]
        self.assertEqual((parede["textura"], parede["foto"]), ("tijolinho", 7))
        a = {x["id"]: x for x in parede["adesivos"]}
        self.assertEqual(list(a), ["a1", "a3", "t1", "t3", "i1"])
        self.assertEqual(a["a1"], {"id": "a1", "arte": "leao", "x": 2, "y": 1.5, "w": 0.9, "giro": 10, "cores": ["#ff0000", "", "#00ff00"], "espelho": True, "livre": True, "contorno": False})
        self.assertEqual({k: a["a3"].get(k) for k in ("w", "y", "livre", "cores", "contorno")}, {"w": 12, "y": 0, "livre": None, "cores": None, "contorno": None})
        self.assertEqual((len(a["t1"]["texto"]), a["t1"]["letra"], "letra" in a["t3"]), (40, "arco", False))
        self.assertEqual((a["i1"]["imagem"], a["i1"]["prop"]), (7, 0.5))
        errada = self.limpar(paredes=[{"cor": "#112233", "textura": "couro_de_marca", "foto": True, "adesivos": {"0": bom}}])["paredes"][0]
        self.assertEqual(errada, {"cor": "#112233"})
        # o limpo passa de novo pela peneira sem mudar nada
        doc = regras.limpar_documento(documento(ambiente={"paredes": [parede]}))
        self.assertEqual(regras.limpar_documento(copy.deepcopy(doc)), doc)

    def test_os_limites_de_cada_lugar(self):
        muitos = [{"id": f"a{i}", "arte": "nuvem", "x": 1, "y": 1, "z": -2, "w": 0.3} for i in range(90)]
        amb = self.limpar(paredes=[{"adesivos": muitos}], piso={"adesivos": muitos})
        self.assertEqual(len(amb["paredes"][0]["adesivos"]), 40)
        self.assertEqual(len(amb["piso"]["adesivos"]), 40)
        # no piso o lugar é (x, z); o y de quem ainda manda assim vale como z
        self.assertEqual((amb["piso"]["adesivos"][0]["z"], "y" in amb["piso"]["adesivos"][0]), (-2, False))
        self.assertEqual(self.limpar(piso={"adesivos": [{"id": "a", "arte": "nuvem", "x": 1, "y": 3, "w": 1}]})["piso"]["adesivos"][0]["z"], 3)
        o = regras.limpar_documento(documento(objetos=[{**documento()["objetos"][0], "adesivos": [{**a, "face": "dir" if i else "embaixo"} for i, a in enumerate(muitos)], "texturas": {"#AABBCC": "glitter", "vermelho": "glitter", "#000000": "inventada"}}]))["objetos"][0]
        self.assertEqual((len(o["adesivos"]), o["adesivos"][0]["face"], o["adesivos"][1]["face"], o["texturas"]), (24, "frente", "dir", {"#aabbcc": "glitter"}))

    def test_a_imagem_colada_e_so_deste_projeto(self):
        outro = ProjetoArquiteto.objects.create(nome="Outro", dados=regras.limpar_documento(documento()))
        minha, alheia, realista = self.imagem(), self.imagem(outro), self.imagem(no_passeio=False)
        cola = lambda i, pk: {"id": i, "arte": "imagem", "imagem": pk, "prop": 0.6, "x": 1, "y": 1, "w": 1}  # noqa: E731
        doc = documento(ambiente={"paredes": [{"foto": alheia.pk, "adesivos": [cola("a", minha.pk), cola("b", alheia.pk), cola("c", 999999)]}]})
        self.assertEqual(self.guardar(doc).status_code, 200)
        guardado = ProjetoArquiteto.objects.get(pk=self.projeto.pk).dados
        self.assertEqual(regras.imagens_usadas(guardado), {minha.pk})
        self.assertNotIn("foto", guardado["ambiente"]["paredes"][0])
        # a cópia do projeto leva as imagens coladas, como imagens dela
        self.assertEqual(self.enviar("duplicar", {"id": self.projeto.pk}, tela="/arquiteto/").status_code, 200)
        copia = ProjetoArquiteto.objects.order_by("-pk").first()
        [nova] = regras.imagens_usadas(copia.dados)
        self.assertNotEqual(nova, minha.pk)
        self.assertEqual(ImagemArquiteto.objects.get(pk=nova).projeto_id, copia.pk)
        # o cliente vê a imagem colada mesmo sem "O cliente vê"; as outras do projeto, e as de outro projeto, não
        ProjetoArquiteto.objects.filter(pk=self.projeto.pk).update(passeio_dados=guardado, passeio_ligado=True)
        codigo = ProjetoArquiteto.objects.get(pk=self.projeto.pk).codigo
        pagina = self.no_site(f"/passeio/{codigo}/")
        self.assertEqual(pagina.context["dados"]["imagens_da_sala"], {minha.pk: f"/passeio/{codigo}/imagem/{minha.pk}/"})
        self.assertEqual(pagina.context["dados"]["imagens"], [])
        self.assertEqual(self.no_site(f"/passeio/{codigo}/imagem/{minha.pk}/").status_code, 200)
        for fora in (alheia.pk, realista.pk, 999999):
            self.assertEqual(self.no_site(f"/passeio/{codigo}/imagem/{fora}/").status_code, 404)
        # imagem apagada não quebra a página nem o próximo guardar
        minha.delete()
        self.assertEqual(self.no_site(f"/passeio/{codigo}/").context["dados"]["imagens_da_sala"], {})
        self.assertEqual(self.guardar(guardado).status_code, 200)
        self.assertEqual(regras.imagens_usadas(ProjetoArquiteto.objects.get(pk=self.projeto.pk).dados), set())

    def test_o_logotipo_recortado_guarda_o_fundo_transparente(self):
        saida = io.BytesIO()
        Image.new("RGBA", (300, 200), (255, 0, 0, 0)).save(saida, "PNG")
        png = lambda: SimpleUploadedFile("logo.png", saida.getvalue(), content_type="image/png")  # noqa: E731
        r = self.enviar("imagem", {"tipo": "foto", "para": "adesivo", "arquivos": png()}, pk=self.projeto.pk).json()
        i = ImagemArquiteto.objects.get(pk=r["imagens"][0]["id"])
        with Image.open(i.arquivo) as aberta:
            self.assertEqual((aberta.format, aberta.mode, i.leitura), ("PNG", "RGBA", {"adesivo": True}))
        r = self.enviar("imagem", {"tipo": "foto", "arquivos": png()}, pk=self.projeto.pk).json()
        with Image.open(ImagemArquiteto.objects.get(pk=r["imagens"][0]["id"]).arquivo) as aberta:
            self.assertEqual(aberta.format, "JPEG")
        ruim = SimpleUploadedFile("logo.png", b"<svg onload=alert(1)>", content_type="image/png")
        self.assertEqual(self.enviar("imagem", {"tipo": "foto", "para": "adesivo", "arquivos": ruim}, pk=self.projeto.pk).status_code, 400)

    @skipUnless(shutil.which("node"), "sem o Node nesta máquina")
    def test_quinhentos_movimentos_sem_nada_em_cima_de_nada(self):
        r = subprocess.run(["node", str(Path(__file__).parent / "tests_js" / "adesivos.mjs"), str(ARQUITETO_JS)], capture_output=True, text=True, timeout=300)
        self.assertEqual(r.returncode, 0, (r.stdout + r.stderr)[-3000:])


class PensarComIATests(BaseArquiteto):
    """A IA de mentira: o que volta com chave que não existe não chega à tela, e o cliente nunca vai junto."""

    def responde(self, dados):
        self.mandei = []

        def falso(blocos, conteudo, esquema):
            self.mandei.append((blocos, conteudo))
            return esquema.model_validate(dados), "modelo-de-teste"

        troca = [mock.patch.object(ia.porta, "_pedir", falso), mock.patch.object(ia, "chave_configurada", lambda: True)]
        for t in troca:
            t.start()
            self.addCleanup(t.stop)

    def conceito(self, **mais):
        return {"linha": "moderno", "formato": "", "nome": "Ideia", "porque": "Porque sim.", "fatias": [{"area": "mundo", "peso": 50}], "ocupacao": 60, "lado": "fundo", "tema": "galaxia", "faz": [], "maquinas": [], "blocos": [], "parque": [],
                "mundo": [], "pele": "", "ceu": "", **mais}

    def pensar(self, conceitos, **pedido):
        self.responde({"leitura": "Sala boa.", "conceitos": conceitos})
        r = self.enviar("pensar", {"pedido": json.dumps({"sala": {"area": 140}, **pedido})})
        return r, r.json()

    def test_conceito_leva_linha_formato_e_pecas(self):
        r, d = self.pensar([
            self.conceito(nome="Missão", linha="tematico", formato="missao_lunar", mundo=["robo", "nave:coroa_falsa", "pistas:ondas", "elevador"], pele="robo", ceu="estrelas"),
            self.conceito(nome="Só o formato", linha="padrao", formato="suspenso", fatias=[]),
            self.conceito(nome="Formato que não existe", formato="nao_existe", pele="dragao", ceu="chuva"),
        ])
        self.assertEqual(r.status_code, 200)
        a, b, c = d["conceitos"]
        self.assertEqual((a["linha"], a["formato"], a["mundo"], a["feitios"], a["pele"], a["ceu"]), ("tematico", "missao_lunar", ["robo", "nave", "pistas"], {"pistas": "ondas"}, "robo", "estrelas"))
        self.assertEqual((b["formato"], b["pesos"]), ("suspenso", {}))
        self.assertEqual((c["linha"], c["formato"], c["pele"], c["ceu"]), ("moderno", "", "", ""))

    def test_conceito_sem_nada_que_exista_cai(self):
        r, d = self.pensar([self.conceito(formato="nao_existe", fatias=[{"area": "submarino", "peso": 50}], mundo=["elevador"])])
        self.assertEqual(r.status_code, 503)
        self.assertNotIn("conceitos", d)

    def test_so_as_linhas_pedidas(self):
        _r, d = self.pensar([self.conceito(nome="Um"), self.conceito(nome="Dois", linha="padrao", fatias=[{"area": "blocos", "peso": 50}])], linhas=["Padrão da casa"])
        self.assertEqual([c["nome"] for c in d["conceitos"]], ["Dois"])
        self.assertIn("padrao", self.mandei[0][1])

    def test_linha_que_nao_existe_vale_a_do_formato(self):
        saida = ia.limpar_conceitos([{**self.conceito(), "linha": "futurista", "formato": "porto_do_tesouro"}, {**self.conceito(), "linha": None}, "texto", None, {"nome": "Vazio"}], regras.catalogo())
        self.assertEqual([c["linha"] for c in saida], ["tematico", "moderno"])

    def test_o_nome_do_cliente_nunca_vai(self):
        self.pensar([self.conceito()], cliente="Cliente Sigiloso", nome="Obra do Cliente Sigiloso")
        self.assertNotIn("Sigiloso", json.dumps(self.mandei, ensure_ascii=False))

    def test_imagem_de_referencia_vira_formato_das_ideias(self):
        self.responde({
            "tema": "praia", "estilo": "Porto colorido", "cores": ["#ffcc00"], "areas": ["mar"], "ideias": ["Boias penduradas"], "evitar": "Personagem Fulanildo no painel",
            "formato": {"nome": "Baía do Fulanildo", "linha": "tematico", "tema": "praia", "ceu": "nuvens", "pesos": [{"area": "mundo", "peso": 60}], "mundo": ["barco", "areia", "canhao"], "blocos": [], "parque": [], "pele": "oceano", "maquinas": ["simulador"], "faz": [],
                        "metros": [80, 400], "percurso": "Sobe no barco e desce na praia.", "composicao": ["O barco no fundo.", "O Fulanildo na porta."], "porque": "Todo mundo vira marujo."},
        })
        self.enviar("imagem", {"tipo": "referencia", "arquivos": jpg()})
        imagem = ImagemArquiteto.objects.latest("id")
        r = self.enviar("aprender", {"imagem": imagem.pk})
        self.assertEqual(r.status_code, 200)
        formato = r.json()["formato"]
        self.assertEqual((formato["chave"], formato["nome"], formato["mundo"], formato["regras"]), (f"ref{imagem.pk}", "Porto colorido", ["barco", "areia"], ["O barco no fundo."]))
        self.assertNotIn("Fulanildo", json.dumps(formato, ensure_ascii=False))
        # e aparece no catálogo da tela, nas lições e no que a IA recebe da próxima vez
        pagina = self.client.get(f"/arquiteto/{self.projeto.pk}/", HTTP_HOST=HOST)
        self.assertIn(f"ref{imagem.pk}", {f["chave"] for f in pagina.context["dados"]["catalogo"]["repertorio"]})
        self.assertEqual([f["chave"] for f in self.enviar("licoes").json()["formatos"]], [f"ref{imagem.pk}"])
        _r, d = self.pensar([self.conceito(linha="tematico", formato=f"ref{imagem.pk}", fatias=[])])
        self.assertEqual(d["conceitos"][0]["formato"], f"ref{imagem.pk}")
        self.assertIn("Porto colorido", json.dumps(self.mandei[0][0], ensure_ascii=False))

    def test_licao_guarda_a_linha_e_o_formato(self):
        base = {"areas": {"mundo": 40}, "itens": {}, "tema": "galaxia"}
        self.assertEqual({k: regras.limpar_licao({**base, "linha": "moderno", "formato": "estacao_da_nave"})[k] for k in ("linha", "formato")}, {"linha": "moderno", "formato": "estacao_da_nave"})
        self.assertNotIn("linha", regras.limpar_licao({**base, "linha": "futurista", "formato": "<b>"}))
        self.assertEqual(regras.limpar_licao({**base, "formato": "<b>"})["formato"], "")

    def test_gostar_so_das_cores_tambem_ensina(self):
        self.assertEqual(regras.limpar_licao({"areas": {}, "itens": {}, "tema": "galaxia"})["tema"], "galaxia")
        self.assertIsNone(regras.limpar_licao({"areas": {}, "itens": {}, "tema": "nao_existe"}))
        self.assertEqual(self.enviar("licao", {"licoes": json.dumps([{"tipo": "mesclada", "area": 80, "tema": "galaxia"}])}).json()["guardadas"], 1)
        self.assertIsNone(regras.licao_do_documento(regras.limpar_documento(documento(objetos=[]))))

    def test_o_pedido_guarda_as_linhas_e_a_observacao(self):
        limpo = regras.limpar_documento(documento(gerador={"linhas": ["tematico", "futurista", "moderno"], "obs": " mais espaço para os pais  "}))["gerador"]
        self.assertEqual((limpo["linhas"], limpo["obs"]), (["moderno", "tematico"], "mais espaço para os pais"))
        self.assertNotIn("linhas", regras.limpar_documento(documento(gerador={"linhas": []}))["gerador"])

    def test_os_murais_os_pisos_e_os_ceus_do_servidor_sao_os_da_tela(self):
        pasta = Path(__file__).parent / "static" / "interno" / "arquiteto"
        for arquivo, nome, aceitos in (("casa.js", "MURAIS", regras.MURAIS), ("piso.js", "DESENHOS_DO_PISO", regras.DESENHOS_DO_PISO), ("teto.js", "CEUS", ("liso", *regras.CEUS))):
            linha = re.search(rf"^export const {nome} = \{{(.*)\}};$", (pasta / arquivo).read_text(encoding="utf-8"), re.M)[1]
            self.assertEqual({a or b for a, b in re.findall(r'(?:"(\w*)"|(\w+)): "', linha)}, set(aceitos), nome)
        # o nome de cada papel de parede é o mesmo na tela e no que a inteligência lê
        linha = re.search(r"^export const MURAIS = \{(.*)\};$", (pasta / "casa.js").read_text(encoding="utf-8"), re.M)[1]
        self.assertEqual({a or b: n for a, b, n in re.findall(r'(?:"(\w*)"|(\w+)): "([^"]*)"', linha)}, regras.MURAIS)
        # cada tema usa um mural, um piso e um céu que existem
        temas = (pasta / "casa.js").read_text(encoding="utf-8")
        self.assertLessEqual(set(re.findall(r' mural: "(\w*)"', temas)), set(regras.MURAIS))
        self.assertLessEqual(set(re.findall(r' desenho: "(\w+)"', temas)), set(regras.DESENHOS_DO_PISO))
        self.assertLessEqual(set(re.findall(r' ceu: "(\w+)"', temas)), set(regras.CEUS))
        # todo papel de parede tem desenho, e todo tema tem pelo menos três para escolher
        artes = {}
        for arquivo in ("murais.js", "papeis.js", "papeis-festa.js", "papeis-formas.js"):
            for chave, lista in re.findall(r"^  (\w+): \{ modulo: [\d.]+, temas: \[(.*?)\]", (pasta / arquivo).read_text(encoding="utf-8"), re.M):
                self.assertNotIn(chave, artes)
                artes[chave] = set(re.findall(r'"(\w+)"', lista))
        self.assertEqual(set(artes) | {"", "espaco"}, set(regras.MURAIS))
        for tema in regras.TEMAS:
            self.assertGreaterEqual(sum(tema in v for v in artes.values()), 3, tema)

    def test_o_ambiente_da_sala_e_conferido(self):
        doc = documento()
        doc["ambiente"] = {"paredes": [{"cor": "#aabbcc", "mural": "arcos"}, {"mural": "<b>"}, 7], "piso": {"cor": "#112233", "desenho": "caminho", "ondas": True, "tipo": "madeira"}, "ceu": "liso", "rodape": True, "sanca": False}
        a = regras.limpar_documento(doc)["ambiente"]
        self.assertEqual(a["paredes"], [{"cor": "#aabbcc", "mural": "arcos"}, {}, {}])
        self.assertEqual(a["piso"], {"cor": "#112233", "desenho": "caminho", "ondas": True, "tipo": "madeira"})
        self.assertEqual((a["ceu"], a["rodape"], a["sanca"]), ("liso", True, False))
        doc["ambiente"] = {"paredes": [{"mural": "castelo", "escala": 9, "sobe": -0.4, "cores": ["#aabbcc", "red", 3, "#112233"]}, {"escala": "2", "sobe": float("nan"), "cores": "#aabbcc"}, {"escala": True, "cores": ["azul"], "mural": ["mar"]}]}
        paredes = regras.limpar_documento(doc)["ambiente"]["paredes"]
        self.assertEqual(paredes[0], {"mural": "castelo", "escala": 2, "sobe": -0.4, "cores": ["#aabbcc", "#112233"]})
        self.assertEqual((paredes[1].get("sobe", 0), "escala" in paredes[1], "cores" in paredes[1], paredes[2]), (0, False, False, {}))
        doc["ambiente"] = {"piso": {"desenho": ["caminho"]}, "ceu": "chuva", "rodape": "sim"}
        self.assertEqual(regras.limpar_documento(doc)["ambiente"], {"piso": {}})


class PasseioTests(BaseArquiteto):
    def test_blocos_do_parque_sao_conferidos(self):
        doc = documento()
        doc["objetos"] = [{"id": "p1", "tipo": "area", "area": "parque", "nx": 4, "nz": 3, "x": 0, "z": 0, "w": 8, "d": 6, "h": 3, "r": 0, "base": "rede", "andar": 0.6, "blocos": [
            {"t": "camas", "x": 0, "z": 0, "w": 2, "d": 2, "cor": "#ff0000"}, {"t": "ninja", "x": 2, "z": 0, "w": 1, "d": 2, "prova": "cordas"},
            {"t": "ninja", "x": 3, "z": 0, "w": 1, "d": 1, "prova": "<script>"}, {"t": "campo", "x": 0, "z": 2, "w": 1, "d": 1}, {"t": "camas", "x": 9, "z": 0, "w": 1, "d": 1}]}]
        area = regras.limpar_documento(doc)["objetos"][0]
        self.assertEqual([b["t"] for b in area["blocos"]], ["camas", "ninja", "ninja"], "bloco do brinquedão ou fora da malha não entra no parque")
        self.assertEqual([area["blocos"][1].get("prova"), area["blocos"][2].get("prova")], ["cordas", None])
        self.assertEqual((area["base"], area["andar"]), ("rede", 0.6))
        doc["objetos"][0]["base"] = "grama"
        self.assertNotIn("base", regras.limpar_documento(doc)["objetos"][0], "a base do brinquedão não serve no parque")
        self.assertIn("parque", regras.catalogo()["areas"])

    def test_o_link_do_cliente_vai_sem_notas_e_desligado_nao_abre(self):
        self.enviar("passeio", {"fazer": "ligar", "dados": json.dumps(documento())})
        self.projeto.refresh_from_db()
        endereco = f"/passeio/{self.projeto.codigo}/"
        pagina = self.no_site(endereco)
        self.assertEqual(pagina.status_code, 200)
        self.assertNotContains(pagina, "desconto")
        self.assertContains(pagina, "noindex")
        self.enviar("passeio", {"fazer": "desligar"})
        self.assertNotContains(self.no_site(endereco), "aqDados", status_code=404)


class ProjetoNoSiteTests(BaseArquiteto):
    def setUp(self):
        super().setUp()
        projetado = BrinquedosProjeto.objects.create(nome_brinquedo_projeto="Playground antigo", descricao="x")
        Projetos.objects.create(titulo="Projeto da galeria antiga", descricao="x", brinquedo_projetado=projetado)

    def test_sem_projeto_em_3d_a_galeria_de_fotos_continua(self):
        self.assertContains(self.no_site("/projetos/"), "Projeto da galeria antiga")

    def test_publicar_mostra_na_lista_na_home_e_no_mapa_do_site(self):
        self.no_site("/projetos/")  # deixa a página velha no cache: publicar tem de trocar
        r = self.publicar()
        self.assertEqual(r.status_code, 200, r.content[:300])
        publicado = ProjetoPublicado.objects.get()
        endereco = f"/projetos/{publicado.pk}/circuito-com-piscina/"
        self.assertTrue(r.json()["site"]["url"].endswith(endereco))
        lista = self.no_site("/projetos/")
        self.assertContains(lista, endereco)
        self.assertNotContains(lista, "Projeto da galeria antiga")
        self.assertContains(self.no_site("/"), endereco)
        self.assertContains(self.no_site("/sitemap.xml"), endereco)

    def test_a_pagina_publica_nao_conta_o_cliente_nem_as_notas(self):
        self.publicar()
        publicado = ProjetoPublicado.objects.get()
        pagina = self.no_site(f"/projetos/{publicado.pk}/circuito-com-piscina/")
        self.assertContains(pagina, "Para crianças de 3 a 10 anos.")
        self.assertContains(pagina, "index, follow")
        for segredo in ("Sigiloso", "desconto", "publico\": 300", str(self.projeto.codigo)):
            self.assertNotContains(pagina, segredo)
        capa = self.no_site(f"/projetos/{publicado.pk}/capa-1.jpg")
        self.assertEqual(capa["Content-Type"], "image/jpeg")
        self.assertIn("public", capa["Cache-Control"])

    def test_o_titulo_velho_leva_ao_endereco_certo(self):
        self.publicar()
        pk = ProjetoPublicado.objects.get().pk
        self.assertRedirects(self.no_site(f"/projetos/{pk}/outro-nome/"), f"/projetos/{pk}/circuito-com-piscina/", status_code=301, fetch_redirect_response=False)

    def test_escondido_some_de_tudo_e_volta(self):
        self.publicar()
        publicado = ProjetoPublicado.objects.get()
        endereco, capa = f"/projetos/{publicado.pk}/circuito-com-piscina/", f"/projetos/{publicado.pk}/capa-1.jpg"
        r = self.enviar("site", {"id": self.projeto.pk, "mostrar": "0"}, tela="/arquiteto/")
        self.assertFalse(r.json()["visivel"])
        self.assertEqual(self.no_site(endereco).status_code, 404)
        self.assertEqual(self.no_site(capa).status_code, 404)
        self.assertContains(self.no_site("/projetos/"), "Projeto da galeria antiga")
        self.assertNotContains(self.no_site("/sitemap.xml"), endereco)
        self.enviar("site", {"fazer": "mostrar"})
        self.assertEqual(self.no_site(endereco).status_code, 200)

    def test_mexer_no_projeto_nao_muda_o_site_ate_atualizar(self):
        self.publicar()
        self.enviar("salvar", {"dados": json.dumps(documento(objetos=[])), "edicao": self.projeto.edicao})
        self.assertEqual(len(ProjetoPublicado.objects.get().dados["objetos"]), 1)

    def test_recusa_sem_titulo_sem_capa_e_vazio(self):
        for falta in ({"titulo": " "}, {"capa": ""}, {"dados": json.dumps(documento(objetos=[]))}, {"capa": SimpleUploadedFile("capa.jpg", b"nada")}):
            with self.subTest(falta=list(falta)):
                self.assertEqual(self.publicar(**falta).status_code, 400)
        self.assertFalse(ProjetoPublicado.objects.exists())

    def test_tirar_apaga_a_copia_e_a_capa(self):
        self.publicar()
        capa = ProjetoPublicado.objects.get().capa
        self.assertTrue(capa.storage.exists(capa.name))
        self.enviar("site", {"fazer": "tirar"})
        self.assertFalse(ProjetoPublicado.objects.exists())
        self.assertFalse(capa.storage.exists(capa.name))
        self.assertTrue(ProjetoArquiteto.objects.filter(pk=self.projeto.pk).exists())
