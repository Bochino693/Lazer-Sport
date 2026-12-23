"""O orçamento que sai de um projeto 3D (LEIA-ME-V10, seção 204).

O que se garante: o rascunho nasce com o preço do cadastro e com nada
inventado; o que não tem preço fica marcado e trava o envio até alguém
preencher; o segundo toque não cria outro; o nome interno do projeto e as
notas da equipe não aparecem para o cliente; e a proposta só mostra o 3D cujo
link está ligado.
"""
import json
import re
from decimal import Decimal
from pathlib import Path
from unittest import mock

from django.contrib.auth.models import Group, User

from core.models import Brinquedos

from .arquiteto import orcar, regras
from .models import AvaliacaoBlocoOrcamento, Cliente, ItemOrcamento, Orcamento, OrcamentoDoProjeto
from .permissoes import PRODUCAO
from .tests_arquiteto import HOST, documento
from .tests_arquiteto_opcoes import BaseOpcoes

TELA = "/orcamentos/"


def parque(**mais):
    return {
        "id": "p1", "tipo": "area", "area": "parque", "nx": 6, "nz": 4, "x": -2, "z": -1, "w": 7.2, "d": 4.8, "h": 3, "r": 0, "nota": "cliente pediu desconto",
        "blocos": [{"t": "camas", "x": 0, "z": 0, "w": 3, "d": 3}, {"t": "basquete", "x": 3, "z": 0, "w": 1, "d": 3}, {"t": "basquete", "x": 4, "z": 0, "w": 1, "d": 3}], **mais,
    }


def maquina(ref, ident, x=0, **mais):
    return {"id": ident, "tipo": "item", "ref": str(ref), "x": x, "z": 3, "w": 1, "d": 2, "h": 1.6, "r": 0, **mais}


class BaseOrcamento(BaseOpcoes):
    def setUp(self):
        super().setUp()
        novo = lambda nome, valor: Brinquedos.objects.create(nome_brinquedo=nome, valor_brinquedo=valor, avaliacao=5, voltz="220")  # noqa: E731
        self.hockey, self.sem = novo("Hockey de Mesa Inventado", Decimal("8900.00")), novo("Máquina Sob Consulta", None)
        self.projeto.cliente = Cliente.objects.create(nome_cliente="Buffet Estrela Inventada", telefone="11955550000")
        self.projeto.dados = regras.limpar_documento(documento(objetos=[
            parque(), maquina(self.hockey.pk, "m1", -4), maquina(self.hockey.pk, "m2", 0, r=90), maquina(self.sem.pk, "m3", 4),
            {"id": "s1", "tipo": "apoio", "apoio": "sofa", "x": 5, "z": 0, "w": 2, "d": 0.8, "h": 0.8, "r": 0},
        ]))
        self.projeto.save()
        itens = [{"id": str(b.pk), "nome": b.nome_brinquedo, "medidas": "", "adesivos": []} for b in (self.hockey, self.sem)]
        catalogo = {**regras.catalogo(), "itens": itens}
        troca = mock.patch.object(regras, "catalogo", lambda *a: catalogo)
        troca.start()
        self.addCleanup(troca.stop)

    def ver(self, **mais):
        r = self.enviar("orcamento", {"fazer": "ver", **mais})
        self.assertEqual(r.status_code, 200, r.content[:300])
        return r.json()

    def gerar(self, linhas=None, **mais):
        linhas = [q["chave"] for q in self.ver(**{k: v for k, v in mais.items() if k == "opcao"})["linhas"] if q["marcada"]] if linhas is None else linhas
        return self.enviar("orcamento", {"fazer": "criar", "linhas": ",".join(linhas), **mais})

    def pelo_painel(self, acao, **dados):
        return self.client.post(TELA, {"action": acao, **dados}, HTTP_HOST=HOST, HTTP_X_REQUESTED_WITH="XMLHttpRequest")


class OQueEntraTests(BaseOrcamento):
    def test_junta_os_iguais_e_so_sugere_o_que_se_vende(self):
        linhas = {q["nome"]: q for q in self.ver()["linhas"]}
        self.assertEqual((linhas["Hockey de Mesa Inventado"]["qtd"], linhas["Hockey de Mesa Inventado"]["valor"]), (2, "R$ 8.900,00"))
        self.assertEqual(linhas["Máquina Sob Consulta"]["valor"], "")
        estrutura = next(q for q in linhas.values() if q["grupo"] == "medida")
        self.assertEqual((estrutura["dentro"], estrutura["valor"], estrutura["medida"]), (["Camas elásticas", "2 × Basquete"], "", "7,20 × 4,80 m, 3,00 m de altura"))
        self.assertEqual([q["nome"] for q in linhas.values() if not q["marcada"]], ["Sofá dos pais"])

    def test_descricao_cabe_na_linha_e_nao_corta_nome(self):
        blocos = [{"t": "camas", "x": i, "z": 0, "w": 1 + i % 3, "d": 1 + i // 3} for i in range(12)]
        linhas = orcar.linhas(regras.limpar_documento(documento(objetos=[parque(nx=20, nz=12, blocos=blocos, w=18, d=10)])), regras.catalogo())
        texto = orcar.descricao(linhas[0])
        self.assertLessEqual(len(texto), ItemOrcamento._meta.get_field("descricao").max_length)
        self.assertRegex(texto, r"sob medida, 18,00 × 10,00 m.*Camas elásticas|sob medida, 18,00 × 10,00 m")
        grande = {**linhas[0], "dentro": [{"nome": f"Atração comprida número {i}", "qtd": 1, "medida": ""} for i in range(20)]}
        self.assertRegex(orcar.descricao(grande), r"número \d+ e mais \d+$")

    def test_o_apoio_de_faz_de_conta_e_o_mesmo_dos_dois_lados(self):
        motor = Path(__file__).with_name("static").joinpath("interno/arquiteto/motor.js").read_text(encoding="utf-8")
        tabela = motor[motor.index("export const APOIO"):]
        tabela = tabela[: tabela.index("\n};")]
        grupos = dict(re.findall(r"^\s*(\w+): \{[^\n]*?grupo: \"(\w+)\"", tabela, re.M))
        self.assertGreater(len(grupos), 10)
        do_motor = {k for k, g in grupos.items() if g in ("fazdeconta", "pequenos")}
        self.assertEqual(do_motor - orcar.FAZ_DE_CONTA, set())
        self.assertEqual(orcar.FAZ_DE_CONTA & {k for k, g in grupos.items() if g not in ("fazdeconta", "pequenos")}, set())


class CriarTests(BaseOrcamento):
    def test_rascunho_com_o_preco_do_cadastro_e_nada_inventado(self):
        r = self.gerar()
        self.assertEqual(r.status_code, 200, r.content[:300])
        o = Orcamento.objects.get()
        self.assertEqual((o.status, o.cliente, o.whatsapp_cliente, o.responsavel), (Orcamento.Status.RASCUNHO, self.projeto.cliente, "", self.chefe))
        # prazo, frete e pagamento: ninguém digitou, ninguém inventou
        self.assertEqual((o.prazo_producao_dias, o.frete, o.forma_pagamento), (None, 0, ""))
        itens = {i.descricao: i for i in o.itens.all()}
        hockey = itens["Hockey de Mesa Inventado"]
        self.assertEqual((hockey.quantidade, hockey.valor_unitario, hockey.brinquedo), (2, Decimal("8900.00"), self.hockey))
        self.assertEqual((itens["Máquina Sob Consulta"].valor_unitario, itens["Máquina Sob Consulta"].brinquedo), (0, self.sem))
        self.assertTrue(any("sob medida, 7,20 × 4,80 m" in d and "2 × Basquete" in d for d in itens), list(itens))
        self.assertEqual(AvaliacaoBlocoOrcamento.objects.filter(orcamento=o, status="pendente").count(), 2)
        v = OrcamentoDoProjeto.objects.get()
        self.assertEqual((v.projeto, v.opcao, v.falta_valor, v.nome), (self.projeto, None, True, self.projeto.nome))
        self.assertEqual((r.json()["faltam"], r.json()["url"]), (2, f"/orcamentos/?q={o.pk}&editar={o.pk}"))

    def test_nome_interno_e_nota_da_equipe_nao_vao_para_a_proposta(self):
        self.gerar()
        o = Orcamento.objects.get()
        tudo = o.observacoes + " ".join(o.itens.values_list("descricao", flat=True))
        self.assertIn("Conforme o projeto 3D.", tudo)
        self.assertIn("• 2 × Basquete (1,20 × 3,60 m)", tudo)
        for segredo in ("Sigiloso", "desconto"):
            self.assertNotIn(segredo, tudo)

    def test_o_segundo_toque_nao_cria_outro(self):
        self.gerar()
        r = self.gerar()
        self.assertEqual((r.status_code, r.json()["repetido"], len(r.json()["deste"])), (409, True, 1))
        self.assertEqual(Orcamento.objects.count(), 1)
        self.assertEqual(self.gerar(outro="1").status_code, 200)
        self.assertEqual(Orcamento.objects.count(), 2)

    def test_a_linha_que_o_projeto_nao_tem_mais_nao_entra(self):
        chaves = [q["chave"] for q in self.ver()["linhas"]]
        self.projeto.dados = regras.limpar_documento(documento(objetos=[parque()]))
        self.projeto.save()
        r = self.gerar(chaves)
        self.assertEqual((r.status_code, r.json()["conflito"]), (409, True))
        self.assertEqual(self.gerar([]).status_code, 400)
        self.assertFalse(Orcamento.objects.exists())

    def test_so_quem_cria_orcamento(self):
        colega = User.objects.create_user("colega", password="x", is_staff=True)
        colega.groups.add(Group.objects.get_or_create(name=PRODUCAO)[0])
        r = self.enviar("orcamento", {"fazer": "criar", "linhas": "x"}, user=colega)
        self.assertIn(r.status_code, (302, 403))
        self.assertFalse(Orcamento.objects.exists())

    def test_da_opcao_que_o_cliente_gostou(self):
        self.mandar(2)
        opcao = self.opcoes[1]
        r = self.gerar(opcao=opcao.pk)
        self.assertEqual(r.status_code, 200, r.content[:300])
        o = Orcamento.objects.get()
        self.assertIn("“Ideia 2”", o.observacoes)
        # o orçamento de uma opção não impede o da outra, nem o do projeto
        self.assertEqual(len(self.ver(opcao=self.opcoes[0].pk)["deste"]), 0)
        self.assertEqual(len(self.ver(opcao=opcao.pk)["deste"]), 1)
        self.assertEqual(len(self.ver()["deste"]), 0)
        v = OrcamentoDoProjeto.objects.get()
        opcao.delete()
        v.refresh_from_db()
        self.assertEqual((v.opcao_id, v.de_opcao, v.nome), (None, True, "Ideia 2"))

    def test_apagar_o_projeto_nao_apaga_a_proposta(self):
        self.gerar()
        self.projeto.delete()
        self.assertIsNone(OrcamentoDoProjeto.objects.get().projeto_id)
        self.assertTrue(Orcamento.objects.exists())


class FaltaValorTests(BaseOrcamento):
    def setUp(self):
        super().setUp()
        self.gerar()
        self.o = Orcamento.objects.get()

    def test_a_janela_abre_com_o_valor_vazio_e_a_lista_avisa(self):
        html = self.client.get(TELA, HTTP_HOST=HOST).content.decode()
        self.assertIn("Falta o valor de 2 itens", html)
        self.assertRegex(html, r'"projeto_3d": \{[^}]*"faltam": 2')
        self.assertIn('"valor_unitario": ""', html)
        self.assertIn('"valor_unitario": "8900,00"', html)

    def test_sem_valor_nao_envia_nao_negocia_e_nao_aprova(self):
        for acao, dados in (("enviar", {}), ("status", {"status": "aprovado"}), ("status", {"status": "em_negociacao"})):
            with self.subTest(acao=acao, **dados):
                r = self.pelo_painel(acao, id=self.o.pk, **dados)
                self.assertEqual((r.status_code, r.json()["titulo"]), (400, "Falta preencher o valor"))
                self.o.refresh_from_db()
                self.assertEqual(self.o.status, Orcamento.Status.RASCUNHO)
        # recusar o rascunho sempre pode
        self.assertEqual(self.pelo_painel("status", id=self.o.pk, status="recusado", motivo="desistiu").status_code, 200)

    def salvar(self, valor):
        itens = [{"descricao": i.descricao, "brinquedo": i.brinquedo_id or "", "quantidade": i.quantidade, "valor_unitario": valor} for i in self.o.itens.all()]
        return self.pelo_painel("save", id=self.o.pk, cliente=self.projeto.cliente.pk, nome_cliente="", itens=json.dumps(itens), validade="", observacoes="ok")

    def test_salvar_com_os_valores_libera(self):
        r = self.salvar("")
        self.assertEqual(r.status_code, 400, "salvou sem valor")
        self.assertTrue(OrcamentoDoProjeto.objects.get().falta_valor)
        r = self.salvar("1.500,00")
        self.assertEqual(r.status_code, 200, r.content[:300])
        self.assertFalse(OrcamentoDoProjeto.objects.get().falta_valor)
        self.o.refresh_from_db()
        self.assertEqual(self.o.status, Orcamento.Status.AGUARDANDO_RESPOSTA)
        self.assertNotIn("Falta o valor", self.client.get(TELA, HTTP_HOST=HOST).content.decode())

    def test_cortesia_escrita_pela_equipe_vale(self):
        """Zero digitado é decisão de quem vende; campo vazio é esquecimento."""
        self.assertEqual(self.salvar("0,00").status_code, 200)
        self.assertFalse(OrcamentoDoProjeto.objects.get().falta_valor)

    def test_a_versao_nova_herda_o_projeto(self):
        self.salvar("10,00")
        r = self.pelo_painel("refazer", id=self.o.pk)
        self.assertEqual(r.status_code, 200, r.content[:300])
        nova = Orcamento.objects.exclude(pk=self.o.pk).get()
        self.assertEqual(nova.do_projeto.projeto_id, self.projeto.pk)
        self.assertEqual([o["id"] for o in self.ver()["deste"]], [nova.pk])


class OClienteVeOEspacoTests(BaseOrcamento):
    def endereco(self):
        from . import orcamento_do_projeto as svc

        o = Orcamento.objects.get()
        return svc.para_o_cliente(o)

    def test_so_o_link_ligado_aparece(self):
        self.gerar()
        self.assertEqual(self.endereco(), "")
        self.assertEqual(self.enviar("passeio", {"fazer": "ligar", "dados": json.dumps(documento())}).status_code, 200)
        self.assertRegex(self.endereco(), r"^https?://[^/]+/passeio/[0-9a-f-]+/$")
        self.enviar("passeio", {"fazer": "desligar"})
        self.assertEqual(self.endereco(), "")

    def test_da_opcao_vai_o_link_das_opcoes_so_se_foi_mandada(self):
        self.guardar(1)
        from .models import OpcaoDoProjeto

        opcao = OpcaoDoProjeto.objects.get()
        self.gerar(opcao=opcao.pk)
        self.assertEqual(self.endereco(), "")
        self.enviar("opcoes_link", {"fazer": "ligar"})
        self.assertIn(f"#ver-opcao-{opcao.pk}", self.endereco())
        self.enviar("opcoes_link", {"fazer": "desligar"})
        self.assertEqual(self.endereco(), "")
