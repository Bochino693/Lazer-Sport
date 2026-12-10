"""O ADENDO de um documento JÁ ASSINADO (LEIA-ME-V10, seção 172).

O dono: "Passe meu adendo já para o documento neste da Ana". Um documento
assinado não se altera. O caminho é "Gerar adendo" no cartão dele: um
documento novo, curto, só com a cláusula adicional, que referencia o
original e é assinado pelo mesmo fluxo.

O que estes testes seguram (dados SINTÉTICOS):

  * gerar pelo cartão do assinado: o adendo nasce esperando assinatura,
    sem origem própria (aponta para o original), com a referência (número,
    código, emissão, quem assinou e quando, SHA-256) e a cláusula numerada
    depois da última; o original não muda (retrato, hash, assinatura);
  * recusas: texto vazio, original ainda não assinado, adendo de adendo;
  * a tela do adendo: o cartão com o link único (o mesmo em dois pedidos),
    sem "Gerar de novo"; a página de assinar com o papel do adendo; o CPF
    conferido com o do original; assinado, a cópia do cliente, a via do
    painel com a assinatura do representante e o histórico do orçamento;
  * o segundo adendo continua a numeração; gerar outro antes de o primeiro
    ser assinado substitui o que esperava (e o link dele morre);
  * a tela Assinaturas mostra o adendo no objeto do original (chip, busca
    pelo número, cliente);
  * quem pode: o Comercial gera; o Financeiro só lê a via; o Ambulante só
    nos dele;
  * o cartão do assinado lembra o "Adendo ao contrato" do orçamento que
    não está no papel, e o "Gerar adendo" já vem com ele;
  * a ordem de serviço assinada também recebe adendo (CONTRATADA e
    CONTRATANTE).
"""

from django.test import Client

from . import documento_adendo
from . import documento_assinatura as svc
from .models import AtividadeOrcamento, DocumentoAssinatura, Orcamento
from .tests_documento_assinatura import AJAX, INTERNO, OUTRO_CPF, BaseDocumento
from .tests_documento_os import BaseOS

TEXTO = "O VENDEDOR entregará, junto com o equipamento, um jogo extra de fichas.\nSem custo adicional."


def token_de(corpo):
    return corpo["link"].rstrip("/").rsplit("/", 1)[1]


class BaseAdendo(BaseDocumento):

    def setUp(self):
        super().setUp()
        self.original = self.gerar()
        resposta = self.assinar(self.link(self.original))
        self.assertEqual(resposta.status_code, 200, resposta.content)
        self.original.refresh_from_db()
        self.assertTrue(self.original.assinado)
        self.client.force_login(self.vendedor)

    def gerar_adendo(self, texto=TEXTO, client=None, original=None):
        return (client or self.client).post(
            f"/documentos/{(original or self.original).pk}/adendo/", {"texto": texto}, **AJAX,
        )

    def adendo_gerado(self, texto=TEXTO):
        resposta = self.gerar_adendo(texto)
        self.assertEqual(resposta.status_code, 200, resposta.content)
        return DocumentoAssinatura.objects.get(pk=resposta.json()["documento"])

    def link_do_adendo(self, adendo):
        corpo = self.client.post(f"/adendos/{adendo.pk}/link/", **AJAX).json()
        return token_de(corpo)


class GerarAdendoTests(BaseAdendo):

    def test_o_cartao_do_assinado_oferece_o_adendo(self):
        tela = self.client.get(f"/orcamentos/{self.orcamento.pk}/documento/", **INTERNO)
        self.assertContains(tela, 'data-doc-acao="adendo"')
        self.assertContains(tela, "Gerar adendo")
        self.assertContains(tela, f'data-url="/documentos/{self.original.pk}/adendo/"')
        self.assertContains(tela, 'id="docAdendoFolha"')

    def test_gerar_cria_o_documento_novo_e_o_original_nao_muda(self):
        antes = (dict(self.original.conteudo), self.original.hash_conteudo, self.original.hash_assinado)
        resposta = self.gerar_adendo()
        self.assertEqual(resposta.status_code, 200, resposta.content)
        corpo = resposta.json()
        adendo = DocumentoAssinatura.objects.get(pk=corpo["documento"])
        self.assertEqual(corpo["url"], f"/adendos/{adendo.pk}/")
        self.assertEqual(adendo.adendo_de, self.original)
        self.assertIsNone(adendo.orcamento_id)
        self.assertIsNone(adendo.ordem_servico_id)
        self.assertTrue(adendo.aguardando)
        conteudo = adendo.conteudo
        self.assertEqual(conteudo["tipo"], "adendo")
        self.assertEqual(conteudo["numero"], f"{self.orcamento.numero_documento}-A1")
        self.assertEqual(conteudo["adendo"]["numero"], 12)
        self.assertEqual(conteudo["adendo"]["texto"], TEXTO)
        self.assertEqual(conteudo["original"]["hash"], self.original.hash_conteudo)
        self.assertEqual(conteudo["original"]["assinante"], "Maria Alegria da Silva")
        self.assertEqual(conteudo["original"]["numero"], self.orcamento.numero_documento)
        self.assertIn(self.original.hash_conteudo, conteudo["abertura"])
        self.assertEqual(adendo.hash_conteudo, svc.hash_do_retrato(conteudo))
        self.original.refresh_from_db()
        self.assertEqual(
            (self.original.conteudo, self.original.hash_conteudo, self.original.hash_assinado), antes,
        )
        # o contrato continua sendo o documento do orçamento
        self.assertEqual(svc.documento_atual(self.orcamento), self.original)
        self.assertTrue(AtividadeOrcamento.objects.filter(
            orcamento=self.orcamento, resumo__startswith="Adendo ao contrato gerado (Cláusula 12ª)",
        ).exists())

    def test_recusas(self):
        resposta = self.gerar_adendo("   \n ")
        self.assertEqual(resposta.status_code, 409)
        self.assertEqual(resposta.json()["campo"], "texto")
        # o original que ainda espera assinatura: o adendo vai no orçamento
        outro = self.criar_orcamento(cliente=self.cliente_cadastro)
        esperando = svc.gerar(outro, self.vendedor)
        resposta = self.gerar_adendo(original=esperando)
        self.assertEqual(resposta.status_code, 409)
        self.assertIn("Gerar de novo", resposta.json()["msg"])
        # adendo de adendo
        adendo = self.adendo_gerado()
        resposta = self.gerar_adendo(original=adendo)
        self.assertEqual(resposta.status_code, 409)
        self.assertEqual(DocumentoAssinatura.objects.filter(adendo_de__isnull=False).count(), 1)


class AssinarAdendoTests(BaseAdendo):

    def test_a_tela_o_link_unico_a_pagina_e_a_assinatura(self):
        adendo = self.adendo_gerado()
        tela = self.client.get(f"/adendos/{adendo.pk}/", **INTERNO)
        self.assertEqual(tela.status_code, 200)
        self.assertContains(tela, "Aguardando assinatura")
        self.assertContains(tela, "Voltar ao documento original")
        self.assertNotContains(tela, 'data-doc-acao="refazer"')
        um = self.client.post(f"/adendos/{adendo.pk}/link/", **AJAX).json()
        dois = Client()
        dois.force_login(self.vendedor)
        outro = dois.post(f"/adendos/{adendo.pk}/link/", **AJAX).json()
        self.assertEqual(um["link"], outro["link"])
        self.assertIn("*adendo*", um["mensagem"])

        publico = Client()
        pagina = publico.get(f"/assinar/{token_de(um)}/")
        self.assertEqual(pagina.status_code, 200)
        self.assertContains(pagina, "ADENDO AO CONTRATO")
        self.assertContains(pagina, "Documento original")
        self.assertContains(pagina, self.original.hash_conteudo)
        self.assertContains(pagina, "Cláusula 12ª.")
        self.assertContains(pagina, "jogo extra de fichas.<br>Sem custo adicional.")
        self.assertContains(pagina, "Li e concordo com este adendo")
        self.assertContains(pagina, "Permanecem inalteradas e em pleno vigor")

        resposta = self.assinar(token_de(um), client=publico)
        self.assertEqual(resposta.status_code, 200, resposta.content)
        adendo.refresh_from_db()
        self.assertTrue(adendo.assinado)
        self.assertEqual(adendo.hash_assinado, adendo.hash_conteudo)
        self.original.refresh_from_db()
        self.assertTrue(self.original.assinado)
        self.assertTrue(AtividadeOrcamento.objects.filter(
            orcamento=self.orcamento, tipo=AtividadeOrcamento.Tipo.ASSINATURA,
            resumo__startswith="Adendo ao contrato (Cláusula 12ª) assinado",
        ).exists())
        copia = publico.get(f"/assinado/{adendo.codigo_publico}/")
        self.assertContains(copia, "ADENDO AO CONTRATO")
        self.assertContains(copia, "Registro da assinatura eletrônica")
        via = self.client.get(f"/adendos/{adendo.pk}/via/?imprimir=1", **INTERNO)
        self.assertContains(via, "Cláusula 12ª.")
        self.assertContains(via, "SHA-256 do adendo")
        # o cartão do original lista o adendo assinado
        tela = self.client.get(f"/orcamentos/{self.orcamento.pk}/documento/", **INTERNO)
        self.assertContains(tela, f"Adendo {adendo.conteudo['numero']}")
        self.assertContains(tela, "Assinado")

    def test_o_cpf_tem_de_ser_o_do_original(self):
        adendo = self.adendo_gerado()
        resposta = self.assinar(self.link_do_adendo(adendo), client=Client(), documento=OUTRO_CPF)
        self.assertEqual(resposta.status_code, 400)
        self.assertEqual(resposta.json()["campo"], "documento")
        adendo.refresh_from_db()
        self.assertFalse(adendo.assinado)

    def test_o_segundo_adendo_continua_a_numeracao(self):
        primeiro = self.adendo_gerado()
        self.assinar(self.link_do_adendo(primeiro), client=Client())
        segundo = self.adendo_gerado("Mais uma cláusula.")
        self.assertEqual(segundo.conteudo["adendo"]["numero"], 13)
        self.assertEqual(segundo.conteudo["numero"], f"{self.orcamento.numero_documento}-A2")

    def test_outro_adendo_antes_da_assinatura_substitui_o_que_esperava(self):
        primeiro = self.adendo_gerado()
        token = self.link_do_adendo(primeiro)
        segundo = self.adendo_gerado("Texto corrigido.")
        primeiro.refresh_from_db()
        self.assertEqual(primeiro.situacao, DocumentoAssinatura.Situacao.SUBSTITUIDO)
        self.assertEqual(svc.ler_link(token).situacao, "substituido")
        self.assertEqual(segundo.conteudo["adendo"]["numero"], 12)
        self.assertEqual(segundo.conteudo["numero"], f"{self.orcamento.numero_documento}-A1")
        tela = self.client.get(f"/adendos/{primeiro.pk}/", **INTERNO)
        self.assertContains(tela, "Substituído por um adendo mais novo")
        self.assertEqual(self.client.post(f"/adendos/{primeiro.pk}/link/", **AJAX).status_code, 409)


class AdendoNasAssinaturasEPermissoesTests(BaseAdendo):

    def test_aparece_na_tela_assinaturas_no_objeto_do_original(self):
        adendo = self.adendo_gerado()
        tela = self.client.get("/assinaturas/", **INTERNO)
        self.assertContains(tela, f"Adendo ao contrato {adendo.conteudo['numero']}")
        self.assertContains(tela, f"/adendos/{adendo.pk}/via/")
        busca = self.client.get(f"/assinaturas/?q={self.orcamento.pk}", **INTERNO)
        self.assertContains(busca, f"/adendos/{adendo.pk}/via/")
        do_cliente = self.client.get(f"/assinaturas/?cliente={self.cliente_cadastro.pk}", **INTERNO)
        self.assertContains(do_cliente, f"/adendos/{adendo.pk}/via/")

    def test_quem_pode(self):
        adendo = self.adendo_gerado()
        financeiro = self.usuario("financeira-adendo", "financeiro")
        cliente = Client()
        cliente.force_login(financeiro)
        self.assertEqual(self.gerar_adendo(client=cliente).status_code, 403)
        self.assertEqual(cliente.get(f"/adendos/{adendo.pk}/", **INTERNO).status_code, 403)
        self.assertEqual(cliente.get(f"/adendos/{adendo.pk}/via/", **INTERNO).status_code, 200)
        ambulante = self.usuario("ambulante-adendo", "ambulante")
        outro = Client()
        outro.force_login(ambulante)
        self.assertEqual(self.gerar_adendo(client=outro).status_code, 403)
        self.assertEqual(outro.get(f"/adendos/{adendo.pk}/via/", **INTERNO).status_code, 403)

    def test_o_cartao_lembra_o_adendo_do_orcamento_que_nao_esta_no_papel(self):
        Orcamento.objects.filter(pk=self.orcamento.pk).update(adendo_contrato="Cláusula da Ana sintética.")
        tela = self.client.get(f"/orcamentos/{self.orcamento.pk}/documento/", **INTERNO)
        self.assertContains(tela, "que não está neste documento assinado")
        self.assertContains(tela, 'data-sugestao="Cláusula da Ana sintética."')
        self.adendo_gerado("Cláusula da Ana sintética.")
        adendo = DocumentoAssinatura.objects.get(adendo_de=self.original)
        self.assinar(self.link_do_adendo(adendo), client=Client())
        tela = self.client.get(f"/orcamentos/{self.orcamento.pk}/documento/", **INTERNO)
        self.assertNotContains(tela, "que não está neste documento assinado")


class AdendoDaOrdemDeServicoTests(BaseOS):

    def test_a_os_assinada_recebe_adendo(self):
        from .tests_documento_assinatura import png_de_assinatura

        original = self.gerar()
        token, _ = svc.emitir_link(original)
        resposta = Client().post(
            f"/assinar/{token}/",
            {"nome": "Maria Exemplo da Silva", "documento": "529.982.247-25", "concordo": "1",
             "assinatura": png_de_assinatura()},
            HTTP_ACCEPT="application/json",
        )
        self.assertEqual(resposta.status_code, 200, resposta.content)
        self.client.force_login(self.tecnico)
        tela = self.client.get(self.url(), **INTERNO)
        self.assertContains(tela, 'data-doc-acao="adendo"')
        resposta = self.client.post(f"/documentos/{original.pk}/adendo/", {"texto": "Revisão extra em 30 dias."}, **AJAX)
        self.assertEqual(resposta.status_code, 200, resposta.content)
        adendo = DocumentoAssinatura.objects.get(pk=resposta.json()["documento"])
        self.assertEqual(adendo.conteudo["partes"], {"empresa": "CONTRATADA", "cliente": "CONTRATANTE"})
        self.assertEqual(adendo.conteudo["titulo"], "ADENDO À ORDEM DE SERVIÇO")
        self.assertTrue(documento_adendo.e_adendo(adendo.conteudo))
        via = self.client.get(f"/adendos/{adendo.pk}/via/", **INTERNO)
        self.assertContains(via, "ADENDO À ORDEM DE SERVIÇO")
        self.assertContains(via, "CONTRATANTE")
