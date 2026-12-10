"""O adendo e as observações do orçamento no papel (LEIA-ME-V10, seção 172).

O dono: "Devemos no site, quando fazer um orçamento, poder adicionar um
adendo e também a observação ser vista no contrato. No último da Ana
coloquei uma observação que seria o adendo, mas ele ficou somente no
orçamento e não apareceu."

A CAUSA: o retrato do contrato já guardava as observações
(`condicoes.observacoes`), mas a folha do CONTRATO DE COMPRA E VENDA não
as desenhava (o termo antigo e a O.S. desenhavam). E não havia onde
escrever um adendo.

O que estes testes seguram (dados SINTÉTICOS):

  * o campo "Adendo ao contrato" no orçamento: grava pela janela, volta na
    janela, tem a ajuda e o atalho "Usar a observação como adendo";
  * o retrato do contrato e da O.S. do orçamento leva o adendo como a
    cláusula seguinte à última (12ª no contrato de onze), com o texto como
    está, e o contrato leva as observações; o hash cobre os dois;
  * a página de assinar, a via do painel (impressão) e a cópia do cliente
    mostram a seção "Observações" e o "ADENDO — CLÁUSULA ADICIONAL", com o
    texto escapado e as quebras de linha guardadas;
  * o documento gerado ANTES (sem as chaves novas) continua mostrando só o
    que mostrava;
  * salvar o orçamento com o adendo novo refaz o contrato que espera
    assinatura (seção 123), e o cartão avisa quando o documento ficou para
    trás do orçamento (com o "Gerar de novo").
"""

from decimal import Decimal

from django.test import TestCase

from . import contrato
from . import documento_assinatura as svc
from .models import DocumentoAssinatura, ItemOrcamento, Orcamento
from .tests_documento_assinatura import AJAX, INTERNO, BaseDocumento
from .tests_edicao_ate_assinar import Base as BaseEdicao
from .tests_edicao_ate_assinar import item

ADENDO = (
    "O VENDEDOR entregará, junto com o equipamento, um jogo extra de fichas.\n"
    "\n"
    "Parágrafo único: a instalação <b>não</b> está incluída & fica por conta do COMPRADOR."
)


class TextoLivreTests(TestCase):

    def test_texto_livre_guarda_as_linhas_e_tira_o_excesso(self):
        bruto = "  \r\nPrimeira linha   \r\n\r\n\r\n\r\nSegunda\r\n\r\n  "
        self.assertEqual(contrato.texto_livre(bruto), "Primeira linha\n\nSegunda")
        self.assertEqual(contrato.texto_livre(""), "")
        self.assertEqual(contrato.texto_livre(None), "")

    def test_adendo_numerado_depois_da_ultima_clausula(self):
        secoes = [{"clausulas": [{"numero": 1}, {"numero": 2}]}, {"clausulas": [{"numero": 11}]}]
        adendo = contrato.adendo_do_retrato("Texto", secoes)
        self.assertEqual(adendo["numero"], 12)
        self.assertEqual(adendo["rotulo"], "Cláusula 12ª.")
        self.assertEqual(adendo["titulo"], "ADENDO — CLÁUSULA ADICIONAL")
        self.assertIsNone(contrato.adendo_do_retrato("   \n ", secoes))
        self.assertEqual(contrato.adendo_do_retrato("x", secoes, depois_de=14)["numero"], 15)


class AdendoNoRetratoTests(BaseDocumento):

    def setUp(self):
        super().setUp()
        Orcamento.objects.filter(pk=self.orcamento.pk).update(adendo_contrato=ADENDO)
        self.orcamento.refresh_from_db()

    def test_o_contrato_leva_o_adendo_e_as_observacoes_e_o_hash_cobre(self):
        documento = self.gerar()
        conteudo = documento.conteudo
        self.assertEqual(conteudo["tipo"], "contrato")
        self.assertEqual(conteudo["adendo"]["numero"], 12)
        self.assertEqual(conteudo["adendo"]["texto"], ADENDO)
        self.assertEqual(conteudo["observacoes_contrato"], "Produção em 20 dias úteis. Garantia de 1 ano.")
        self.assertEqual(documento.hash_conteudo, svc.hash_do_retrato(conteudo))
        # o adendo é parte do que se assina: outro texto, outro hash
        outro = dict(conteudo, adendo=dict(conteudo["adendo"], texto="Outro texto"))
        self.assertNotEqual(svc.hash_do_retrato(outro), documento.hash_conteudo)

    def test_sem_adendo_a_chave_fica_vazia(self):
        Orcamento.objects.filter(pk=self.orcamento.pk).update(adendo_contrato="", observacoes="")
        self.orcamento.refresh_from_db()
        conteudo = self.gerar().conteudo
        self.assertIsNone(conteudo["adendo"])
        self.assertEqual(conteudo["observacoes_contrato"], "")

    def test_a_pagina_de_assinar_mostra_o_adendo_escapado_com_as_linhas(self):
        documento = self.gerar()
        pagina = self.client.get(f"/assinar/{self.link(documento)}/")
        self.assertEqual(pagina.status_code, 200)
        html = pagina.content.decode()
        self.assertIn("ADENDO — CLÁUSULA ADICIONAL", html)
        self.assertIn("Cláusula 12ª.", html)
        self.assertIn("um jogo extra de fichas.<br><br>Parágrafo único", html)
        # escapado: o <b> do texto não vira negrito, e o & vira &amp;
        self.assertIn("&lt;b&gt;não&lt;/b&gt;", html)
        self.assertIn("&amp; fica por conta", html)
        self.assertNotIn("<b>não</b>", html)
        # as observações numa seção própria, antes do adendo e das assinaturas
        self.assertIn('aria-label="Observações"', html)
        self.assertLess(html.index("Cláusula 11ª."), html.index('aria-label="Observações"'))
        self.assertLess(html.index('aria-label="Observações"'), html.index("Cláusula 12ª."))
        self.assertLess(html.index("Cláusula 12ª."), html.index('aria-label="Assinaturas"'))

    def test_a_via_do_painel_a_impressao_e_a_copia_do_cliente(self):
        documento = self.gerar()
        self.client.force_login(self.vendedor)
        via = self.client.get(f"/orcamentos/{self.orcamento.pk}/documento/via/?imprimir=1", **INTERNO)
        self.assertContains(via, "ADENDO — CLÁUSULA ADICIONAL")
        self.assertContains(via, "Cláusula 12ª.")
        self.assertContains(via, "Produção em 20 dias úteis")
        self.client.logout()
        resposta = self.assinar(self.link(documento))
        self.assertEqual(resposta.status_code, 200, resposta.content)
        documento.refresh_from_db()
        self.assertTrue(documento.assinado)
        self.assertEqual(documento.hash_assinado, documento.hash_conteudo)
        copia = self.client.get(f"/assinado/{documento.codigo_publico}/")
        self.assertContains(copia, "ADENDO — CLÁUSULA ADICIONAL")
        self.assertContains(copia, "Cláusula 12ª.")

    def test_a_ordem_de_servico_do_orcamento_tambem_leva_o_adendo(self):
        documento = svc.gerar(self.orcamento, self.vendedor, modelo="servico")
        conteudo = documento.conteudo
        self.assertEqual(conteudo["tipo"], "servico")
        ultima = contrato.ultima_clausula(conteudo["secoes"])
        self.assertEqual(conteudo["adendo"]["numero"], ultima + 1)
        pagina = self.client.get(f"/assinar/{self.link(documento)}/")
        self.assertContains(pagina, "ADENDO — CLÁUSULA ADICIONAL")
        self.assertContains(pagina, conteudo["adendo"]["rotulo"])

    def test_o_documento_de_antes_continua_mostrando_so_o_que_mostrava(self):
        documento = self.gerar()
        antigo = {k: v for k, v in documento.conteudo.items() if k not in ("adendo", "observacoes_contrato")}
        DocumentoAssinatura.objects.filter(pk=documento.pk).update(
            conteudo=antigo, hash_conteudo=svc.hash_do_retrato(antigo),
        )
        documento.refresh_from_db()
        pagina = self.client.get(f"/assinar/{self.link(documento)}/")
        self.assertEqual(pagina.status_code, 200)
        self.assertNotContains(pagina, "ADENDO — CLÁUSULA ADICIONAL")
        self.assertNotContains(pagina, 'aria-label="Observações"')


class AvisoDoCartaoTests(BaseDocumento):

    def test_o_cartao_avisa_quando_o_documento_ficou_para_tras(self):
        documento = self.gerar()
        self.client.force_login(self.vendedor)
        tela = self.client.get(f"/orcamentos/{self.orcamento.pk}/documento/", **INTERNO)
        self.assertNotContains(tela, "O orçamento mudou depois deste documento")

        # o adendo escrito DEPOIS de gerar (o documento é retrato congelado)
        Orcamento.objects.filter(pk=self.orcamento.pk).update(adendo_contrato="Cláusula combinada depois.")
        tela = self.client.get(f"/orcamentos/{self.orcamento.pk}/documento/", **INTERNO)
        self.assertContains(tela, "O orçamento mudou depois deste documento")
        self.assertContains(tela, "O adendo de agora não está no contrato")
        self.assertContains(tela, 'data-doc-acao="refazer"')

        # "Gerar de novo": o papel novo leva o adendo, o aviso some
        resposta = self.client.post(f"/orcamentos/{self.orcamento.pk}/documento/", {"action": "gerar"}, **AJAX)
        self.assertEqual(resposta.status_code, 200)
        novo = svc.documento_atual(self.orcamento)
        self.assertNotEqual(novo.pk, documento.pk)
        self.assertEqual(novo.conteudo["adendo"]["texto"], "Cláusula combinada depois.")
        self.assertNotIn("O orçamento mudou depois deste documento", resposta.json()["html"])

    def test_o_documento_de_antes_sem_as_observacoes_tambem_avisa(self):
        """O caso da Ana: o contrato saiu antes de o papel levar as observações."""
        documento = self.gerar()
        antigo = {k: v for k, v in documento.conteudo.items() if k not in ("adendo", "observacoes_contrato")}
        DocumentoAssinatura.objects.filter(pk=documento.pk).update(conteudo=antigo)
        documento.refresh_from_db()
        self.orcamento.refresh_from_db()
        self.assertEqual(svc.mudancas_do_orcamento(self.orcamento, documento), ["as observações"])

    def test_o_resumo_mostra_o_adendo_do_papel(self):
        Orcamento.objects.filter(pk=self.orcamento.pk).update(adendo_contrato="Texto do adendo.")
        self.orcamento.refresh_from_db()
        self.gerar()
        self.client.force_login(self.vendedor)
        tela = self.client.get(f"/orcamentos/{self.orcamento.pk}/documento/", **INTERNO)
        self.assertContains(tela, "Adendo (Cláusula 12ª)")
        self.assertContains(tela, "Texto do adendo.")


class AdendoNaJanelaTests(BaseEdicao):

    def test_o_campo_esta_na_janela_com_a_ajuda_e_o_atalho(self):
        self.client.force_login(self.vendedor)
        tela = self.client.get("/orcamentos/", **INTERNO)
        self.assertContains(tela, 'name="adendo_contrato"')
        self.assertContains(tela, "Adendo ao contrato")
        self.assertContains(tela, "Entra no contrato como cláusula adicional, antes das assinaturas.")
        self.assertContains(tela, "Usar a observação como adendo")

    def test_salvar_grava_o_adendo_e_refaz_o_contrato_que_espera(self):
        orcamento = self.aprovada()
        antes = svc.gerar(orcamento, self.vendedor)
        self.assertIsNone(antes.conteudo["adendo"])
        resposta = self.salvar(
            orcamento,
            [item("Air Game Kids", 1, "1500,00", brinquedo=str(self.agk.pk))],
            adendo_contrato="Linha um\r\nLinha dois",
        )
        self.assertEqual(resposta.status_code, 200, resposta.content)
        self.assertTrue(resposta.json()["contrato_refeito"])
        orcamento.refresh_from_db()
        self.assertEqual(orcamento.adendo_contrato, "Linha um\nLinha dois")
        antes.refresh_from_db()
        self.assertEqual(antes.situacao, DocumentoAssinatura.Situacao.SUBSTITUIDO)
        novo = svc.documento_atual(orcamento)
        self.assertEqual(novo.conteudo["adendo"]["texto"], "Linha um\nLinha dois")
        self.assertEqual(novo.conteudo["adendo"]["numero"], 12)

    def test_a_janela_recebe_o_adendo_e_a_janela_antiga_nao_apaga(self):
        orcamento = self.aprovada(adendo_contrato="Já escrito.")
        resposta = self.salvar(orcamento, [item("Air Game Kids", 1, "1500,00", brinquedo=str(self.agk.pk))])
        self.assertEqual(resposta.status_code, 200, resposta.content)
        orcamento.refresh_from_db()
        # o POST sem o campo (uma janela antiga aberta) não apaga o adendo
        self.assertEqual(orcamento.adendo_contrato, "Já escrito.")
        from .views_gestao import OrcamentosInnerView

        self.assertEqual(OrcamentosInnerView.serializar(orcamento)["adendo_contrato"], "Já escrito.")

    def test_adendo_comprido_demais_e_recusado_no_campo(self):
        orcamento = self.aprovada()
        resposta = self.salvar(
            orcamento, [item("Air Game Kids", 1, "1500,00", brinquedo=str(self.agk.pk))],
            adendo_contrato="x" * (contrato.TAMANHO_MAXIMO_DO_ADENDO + 1),
        )
        self.assertGreaterEqual(resposta.status_code, 400)
        corpo = resposta.json()
        self.assertEqual(corpo.get("campo"), "adendo_contrato")
        orcamento.refresh_from_db()
        self.assertEqual(orcamento.adendo_contrato, "")

    def test_refazer_a_proposta_leva_o_adendo(self):
        orcamento = self.aprovada(adendo_contrato="Vai junto.")
        ItemOrcamento.objects.filter(orcamento=orcamento).update(valor_unitario=Decimal("1500.00"))
        self.client.force_login(self.vendedor)
        resposta = self.client.post(
            "/orcamentos/", {"action": "refazer", "id": orcamento.pk, "motivo": "Cliente pediu"}, **AJAX,
        )
        self.assertEqual(resposta.status_code, 200, resposta.content)
        nova = Orcamento.objects.get(orcamento_anterior=orcamento)
        self.assertEqual(nova.adendo_contrato, "Vai junto.")
