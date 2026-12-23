"""O cliente, o estado e a cidade do projeto 3D (LEIA-ME-V10, seção 202).

O que se garante: a busca acha quem já está no cadastro sem acento e pela
cidade, estado, telefone ou documento; quem escolhe liga pelo ID, então dois
clientes de mesmo nome não se confundem; quem não quer cadastro não é ligado
à força; estado que não existe não entra; projeto de antes, sem estado,
continua lendo igual; e a página não carrega mais o nome de todos os clientes.
"""
import importlib
import json
import shutil
import subprocess
from pathlib import Path

from django.contrib.auth.models import Group, User
from django.db import migrations
from django.test import SimpleTestCase
from django.utils.html import escape

from core import cidades
from core.mapa_estados import UFS

from .models import Cliente, EnderecoCliente, ProjetoArquiteto
from .permissoes import PRODUCAO
from .tests_arquiteto import HOST, BaseArquiteto


class BaseCliente(BaseArquiteto):
    def cliente(self, nome, cidade="", estado="", **mais):
        c = Cliente.objects.create(nome_cliente=nome, **mais)
        if cidade:
            EnderecoCliente.objects.create(cliente=c, cidade=cidade, estado=estado)
        return c

    def setUp(self):
        super().setUp()
        self.campinas = self.cliente("Buffet Alegria", "Campinas", "SP", telefone="(19) 90000-0001")
        self.gaucho = self.cliente("Buffet Alegria", "Porto Alegre", "Rio Grande do Sul", telefone="(51) 90000-0002")
        self.joao = self.cliente("João das Águas", "Ribeirão Preto", "SP", telefone="(16) 90000-0003", documento="529.982.247-25")

    def criar(self, **dados):
        r = self.enviar("criar", {"nome": "Praça", "largura": "12", "comprimento": "10", "pe_direito": "4", **dados}, tela="/arquiteto/")
        return r, ProjetoArquiteto.objects.exclude(pk=self.projeto.pk).order_by("-pk").first()

    def guardar(self, **dados):
        r = self.enviar("dados", {"nome": self.projeto.nome, **dados})
        self.projeto.refresh_from_db()
        return r

    def ler(self, url, user=None, **dados):
        self.client.force_login(user or self.chefe)
        return self.client.get(url, dados, HTTP_HOST=HOST, HTTP_X_REQUESTED_WITH="XMLHttpRequest")


class LigarTests(BaseCliente):
    def test_o_id_manda_e_mesmo_nome_nao_confunde(self):
        for quem in (self.campinas, self.gaucho):
            with self.subTest(cidade=quem.pk):
                r, projeto = self.criar(cliente="Buffet Alegria", cliente_id=quem.pk)
                self.assertEqual(r.status_code, 200, r.content[:300])
                self.assertEqual(projeto.cliente_id, quem.pk)

    def test_mesmo_nome_sem_escolher_fica_sem_ligacao(self):
        _, projeto = self.criar(cliente="buffet alegria", cliente_id="")
        self.assertIsNone(projeto.cliente_id)
        self.assertEqual(projeto.cliente_texto, "buffet alegria")

    def test_nome_de_um_so_liga_e_sem_cadastro_nao(self):
        _, projeto = self.criar(cliente="joao das aguas")
        self.assertEqual(projeto.cliente_id, self.joao.pk, "é o que a aba aberta antes da mudança manda")
        _, projeto = self.criar(cliente="João das Águas", cliente_id="", cliente_solto="1")
        self.assertIsNone(projeto.cliente_id, "a pessoa pediu para usar o nome sem cadastro")

    def test_id_que_nao_existe_avisa_e_nao_guarda(self):
        antes = ProjetoArquiteto.objects.count()
        for errado in ("999999", "-1", "1 or 1=1", "²", "9" * 40):
            with self.subTest(errado=errado):
                r, _ = self.criar(cliente="Buffet Alegria", cliente_id=errado)
                self.assertEqual(r.status_code, 400, r.content[:300])
                self.assertEqual(r.json()["campo"], "cliente")
        self.assertEqual(ProjetoArquiteto.objects.count(), antes)

    def test_trocar_e_soltar(self):
        r = self.guardar(cliente="qualquer", cliente_id=self.gaucho.pk, local="Porto Alegre", uf="RS")
        self.assertEqual((self.projeto.cliente_id, self.projeto.cliente_texto), (self.gaucho.pk, "Buffet Alegria"))
        self.assertEqual((r.json()["ligado"]["uf"], r.json()["local"]), ("RS", "Porto Alegre - RS"))
        r = self.guardar(cliente="Buffet Alegria", cliente_id="", cliente_solto="1", local="Porto Alegre", uf="RS")
        self.assertIsNone(self.projeto.cliente_id)
        self.assertIsNone(r.json()["ligado"])

    def test_o_nome_acompanha_o_cadastro(self):
        self.guardar(cliente_id=self.joao.pk)
        Cliente.objects.filter(pk=self.joao.pk).update(nome_cliente="João das Águas Claras")
        self.assertEqual(ProjetoArquiteto.objects.get(pk=self.projeto.pk).cliente_texto, "João das Águas Claras")


class LugarTests(BaseCliente):
    def test_estado_pela_sigla_ou_pelo_nome_e_o_que_nao_existe_volta(self):
        for digitado, uf in (("sp", "SP"), ("São Paulo", "SP"), ("rio grande do sul", "RS"), ("", "")):
            with self.subTest(digitado=digitado):
                self.assertEqual(self.guardar(local="Centro", uf=digitado).status_code, 200)
                self.assertEqual(self.projeto.uf, uf)
        self.guardar(local="Campinas", uf="SP")
        r = self.guardar(local="Campinas", uf="XX")
        self.assertEqual((r.status_code, r.json()["campo"]), (400, "uf"))
        self.assertEqual(self.projeto.uf, "SP", "o que não existe não pode apagar o que estava certo")

    def test_projeto_de_antes_le_igual_e_nao_repete_o_estado(self):
        for local, uf, texto, partes in (
            ("Campinas - SP", "", "Campinas - SP", ("Campinas", "SP")), ("Campinas/SP", "SP", "Campinas/SP", ("Campinas/SP", "SP")),
            ("Campinas", "SP", "Campinas - SP", ("Campinas", "SP")), ("", "SP", "São Paulo", ("", "SP")), ("", "", "", ("", "")),
            ("Av. Exemplo, 100", "", "Av. Exemplo, 100", ("Av. Exemplo, 100", "")),
        ):
            with self.subTest(local=local, uf=uf):
                p = ProjetoArquiteto(nome="x", local=local, uf=uf)
                self.assertEqual((p.local_texto, p.cidade_e_uf), (texto, partes))

    def test_a_aba_de_antes_nao_apaga_o_estado_e_o_nome_inteiro_se_divide(self):
        self.guardar(local="Campinas", uf="SP")
        self.guardar(local="Campinas")
        self.assertEqual(self.projeto.uf, "SP", "a aba aberta antes da mudança não manda o estado")
        self.guardar(local="Gramado - RS", uf="")
        self.assertEqual((self.projeto.local, self.projeto.uf), ("Gramado", "RS"))

    def test_a_copia_leva_o_estado_e_as_telas_mostram(self):
        self.guardar(cliente_id=self.joao.pk, local="Ribeirão Preto", uf="SP")
        self.enviar("duplicar", {"id": self.projeto.pk}, tela="/arquiteto/")
        copia = ProjetoArquiteto.objects.order_by("-pk").first()
        self.assertEqual((copia.uf, copia.cliente_id), ("SP", self.joao.pk))
        for url in ("/arquiteto/", f"/arquiteto/{copia.pk}/"):
            with self.subTest(url=url):
                self.assertIn("Preto - SP", self.client.get(url, HTTP_HOST=HOST).content.decode())

    def test_a_lista_acha_por_estado_cidade_e_cliente(self):
        self.guardar(cliente_id=self.joao.pk, local="Ribeirão Preto", uf="SP")
        outro = ProjetoArquiteto.objects.create(nome="Sala", local="Salvador", uf="BA", dados=self.projeto.dados)
        for q, esperado in (("sp", self.projeto), ("sao paulo", self.projeto), ("ribeirao", self.projeto), ("joao preto", self.projeto), ("bahia", outro), ("RS", None)):
            with self.subTest(q=q):
                self.client.force_login(self.chefe)
                achados = [p.pk for p in self.client.get("/arquiteto/", {"q": q}, HTTP_HOST=HOST).context["projetos"]]
                self.assertEqual(achados, [esperado.pk] if esperado else [])


class BuscaTests(BaseCliente):
    URL = "/orcamentos/clientes/buscar/"

    def achar(self, q):
        r = self.ler(self.URL, q=q)
        self.assertEqual(r.status_code, 200, r.content[:300])
        return {o["valor"] for o in r.json()["opcoes"]}

    def test_sem_acento_por_pedaco_lugar_telefone_e_documento(self):
        joao, sp, rs = str(self.joao.pk), str(self.campinas.pk), str(self.gaucho.pk)
        for q, esperado in (
            ("JOAO", {joao}), ("águas", {joao}), ("aguas joao", {joao}), ("ribeirao preto", {joao}), ("90000-0003", {joao}), ("529.982", {joao}),
            ("alegria", {sp, rs}), ("alegria porto", {rs}), ("rio grande do sul", {rs}), ("buffet campinas", {sp}), ("ninguem", set()), ("alegria ribeirao", set()),
        ):
            with self.subTest(q=q):
                self.assertEqual(self.achar(q), esperado)

    def test_a_opcao_diz_de_onde_e(self):
        r = self.ler(self.URL, q="porto alegre").json()["opcoes"][0]
        self.assertEqual((r["cidade"], r["uf"], r["telefone"]), ("Porto Alegre", "RS", "(51) 90000-0002"))

    def test_so_a_equipe_comercial_le(self):
        fabrica = User.objects.create_user("fabrica", "f@example.com", "senha-segura", is_staff=True)
        fabrica.groups.add(Group.objects.get_or_create(name=PRODUCAO)[0])
        de_fora = User.objects.create_user("cliente", "c@example.com", "senha-segura")
        for url in (self.URL, "/arquiteto/cidades/"):
            for quem in (fabrica, de_fora, None):
                with self.subTest(url=url, quem=quem and quem.username):
                    if quem:
                        r = self.ler(url, quem, q="alegria")
                    else:
                        self.client.logout()
                        r = self.client.get(url, {"q": "alegria"}, HTTP_HOST=HOST)
                    self.assertIn(r.status_code, (302, 401, 403))
                    self.assertNotIn("Alegria", r.content.decode())

    def test_a_pagina_nao_leva_a_lista_de_clientes(self):
        self.cliente('Fulano </script><script>alert(1)</script>')
        self.guardar(cliente_id=Cliente.objects.get(nome_cliente__startswith="Fulano").pk)
        for url in ("/arquiteto/", f"/arquiteto/{self.projeto.pk}/"):
            with self.subTest(url=url):
                tela = self.ler(url).content.decode()
                self.assertNotIn("Buffet Alegria", tela)
                self.assertNotIn("<datalist", tela)
                self.assertNotIn("<script>alert(1)", tela)
        self.assertIn(escape("Fulano <"), self.ler("/arquiteto/").content.decode())


class CidadesTests(BaseCliente):
    def test_do_estado_e_do_pais(self):
        do_estado = self.ler("/arquiteto/cidades/", uf="são paulo").json()["cidades"]
        self.assertIn(["Ribeirão Preto", "SP"], do_estado)
        self.assertEqual({uf for _, uf in do_estado}, {"SP"})
        do_pais = self.ler("/arquiteto/cidades/", q="salvad").json()["cidades"]
        self.assertEqual(do_pais[0], ["Salvador", "BA"])
        for q, cidade in (("mogi mirim", "Mogi Mirim"), ("embu guacu", "Embu-Guaçu"), ("barbara doeste", "Santa Bárbara d'Oeste"), ("barbara d oeste", "Santa Bárbara d'Oeste"), ("barbara d'oeste", "Santa Bárbara d'Oeste")):
            with self.subTest(q=q):
                self.assertIn([cidade, "SP"], self.ler("/arquiteto/cidades/", q=q).json()["cidades"])
        self.assertLessEqual(len(self.ler("/arquiteto/cidades/", q="sa").json()["cidades"]), 20)
        for dados in ({"q": "s"}, {}, {"uf": "XX"}):
            self.assertEqual(self.ler("/arquiteto/cidades/", **dados).json()["cidades"], [])


class ArquivoDasCidadesTests(SimpleTestCase):
    def test_sao_os_mesmos_municipios_do_mapa(self):
        """Cada nome com acento bate, um por um, com o município do mapa de clientes; três o mapa escreve de outro jeito."""
        outro = {"januario cicco boa saude": "januario cicco", "augusto severo campo grande": "campo grande", "sant ana do livramento": "santana do livramento"}
        pasta = Path(cidades.__file__).parent / "dados"
        mapa = json.loads((pasta / "municipios_br.json").read_text(encoding="utf-8"))["municipios"]
        nomes = json.loads((pasta / "municipios_nomes.json").read_text(encoding="utf-8"))["municipios"]
        self.assertEqual(set(nomes), set(UFS))
        for uf in UFS:
            with self.subTest(uf=uf):
                self.assertEqual({cidades.chave(n) for n in nomes[uf]}, {outro.get(cidades.chave(n), cidades.chave(n)) for n in mapa[uf]})
                self.assertEqual(len(nomes[uf]), len(mapa[uf]))

    def test_a_migracao_so_mexe_no_formato(self):
        """Mudança de tabela e de dados nunca na mesma migração."""
        operacoes = importlib.import_module("sistema_interno.migrations.0099_estado_do_projeto_3d").Migration.operations
        self.assertTrue(operacoes)
        self.assertTrue(all(isinstance(o, migrations.AddField) for o in operacoes))


class CampoNoDomTests(SimpleTestCase):
    """O campo em si, no DOM: tests_js/campo_cliente.mjs, uma parte por teste."""

    @classmethod
    def setUpClass(cls):
        super().setUpClass()
        cls.node = shutil.which("node")
        cls.pronto = bool(cls.node) and not subprocess.run([cls.node, "-e", "require('jsdom')"], capture_output=True).returncode

    def rodar(self, parte):
        if not self.pronto:
            self.skipTest("jsdom não está disponível em NODE_PATH")
        r = subprocess.run([self.node, str(Path(__file__).parent / "tests_js" / "campo_cliente.mjs"), parte], capture_output=True, text=True, timeout=60)
        self.assertEqual(r.returncode, 0, r.stdout + r.stderr)

    def test_o_cliente(self):
        self.rodar("cliente")

    def test_o_estado_e_a_cidade(self):
        self.rodar("lugar")

    def test_so_com_o_teclado(self):
        self.rodar("teclado")

    def test_quem_ja_usava_a_busca_continua_igual(self):
        self.rodar("deantes")
