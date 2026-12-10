"""O link que não se renova ao voltar (LEIA-ME-V10, seção 173).

O dono: "a atomicidade do gerador. Toda vez que eu retorno, ele está
gerando um novo link. Uma vez gerado, após 24 horas tem que gerar outro."

A CAUSA (reproduzida no navegador, dados SINTÉTICOS): o cartão já devolvia
o link vigente (seção 172), mas SALVAR o orçamento pela janela -- sem
mudar nada -- refazia o contrato que esperava assinatura (seção 123). A
janela devolve campos escritos de outro jeito sem que nada tenha mudado
(o navegador manda as quebras de linha das Observações como "\\r\\n", e o
banco podia ter "\\n"; "10.5" volta "10.50"), a comparação de
`edicao_orcamento.assinatura_do_contrato` via diferença, e o documento
novo vinha com outro link (o "Link nº 1" de outro token). Voltar ao
orçamento e salvar = link novo.

O que estes testes seguram:

  * salvar pela janela SEM MUDAR NADA (com as quebras de linha "\\r\\n",
    espaço no fim, o WhatsApp e o e-mail escritos de outro jeito, os
    valores com outra casa decimal), uma ou várias vezes, NÃO refaz o
    documento e o link continua o mesmo (mesmo token, mesmo número, nada
    contado);
  * mudar o que vai no papel (a quantidade, o adendo) refaz, como sempre;
  * `mesmo_papel`: o papel montado de novo no instante do documento é
    igual ao guardado -- mesmo com a fila da fábrica tendo andado (o prazo
    da Cláusula 3ª sem prazo digitado) e com pagamento registrado depois
    (que o papel do contrato não mostra); a O.S. do orçamento também;
  * TODOS os caminhos que pedem o link devolvem o mesmo: o cartão (dois
    PCs, atualizar, voltar), o sino ("Mandar o link no WhatsApp", canal
    whatsapp), o cliente em Meus pedidos (e voltando a tocar), o adendo;
    depois das 24 horas sai UM novo, o mesmo para todos; só o "Gerar novo
    link" (novo=1) troca antes.
"""

from decimal import Decimal
from types import SimpleNamespace
from unittest import mock

from django.contrib.auth.models import User
from django.test import Client
from django.utils import timezone

from . import documento_assinatura as svc
from . import edicao_orcamento
from .models import DocumentoAssinatura
from .tests_documento_assinatura import AJAX, BaseDocumento
from .tests_edicao_ate_assinar import Base, item

AGORA = 1_800_000_000
DIA = 24 * 60 * 60


def no_relogio(segundos):
    """O relógio do servidor em `AGORA + segundos` (o do link e o nosso)."""
    return mock.patch("django.core.signing.time.time", return_value=AGORA + segundos)


def token_de(link):
    return link.rstrip("/").rsplit("/", 1)[1]


# ======================================================================
# 1. SALVAR O ORÇAMENTO SEM MUDAR NADA NÃO REFAZ O DOCUMENTO
# ======================================================================
class SalvarSemMudarTests(Base):

    def setUp(self):
        super().setUp()
        # As Observações gravadas com "\n" (como a equipe via sistema grava)
        self.orcamento = self.aprovada(observacoes="Garantia de 6 meses.\nEntrega com montagem.")
        self.documento = svc.gerar(self.orcamento, self.vendedor)
        self.client.force_login(self.vendedor)
        self.url_link = f"/orcamentos/{self.orcamento.pk}/documento/link/"

    def link(self, cliente=None, **dados):
        resposta = (cliente or self.client).post(self.url_link, dados, **AJAX)
        self.assertEqual(resposta.status_code, 200, resposta.content)
        return resposta.json()

    def itens_de_agora(self):
        return [item("Air Game Kids", 1, "1500,00", brinquedo=str(self.agk.pk))]

    def salvar_como_a_janela(self, **campos):
        """O POST da janela, com os campos como o NAVEGADOR os devolve."""
        dados = {
            # o navegador manda as quebras de linha da caixa de texto como \r\n
            "observacoes": "Garantia de 6 meses.\r\nEntrega com montagem.  ",
            "whatsapp_cliente": " (11) 97777-6655 ",
            "forma_pagamento": "Pix ",
        }
        dados.update(campos)
        resposta = self.salvar(self.orcamento, self.itens_de_agora(), **dados)
        self.assertEqual(resposta.status_code, 200, resposta.content)
        return resposta.json()

    def test_salvar_sem_mudar_nada_nao_refaz_e_o_link_fica(self):
        with no_relogio(0):
            antes = self.link()
        self.assertTrue(antes["novo"])
        with no_relogio(600):
            corpo = self.salvar_como_a_janela()
            depois = self.link()
        self.assertFalse(corpo.get("contrato_refeito"))
        self.assertIsNone(corpo.get("janela"))
        atual = svc.documento_atual(self.orcamento)
        self.assertEqual(atual.pk, self.documento.pk)
        self.assertEqual(atual.situacao, DocumentoAssinatura.Situacao.AGUARDANDO)
        self.assertEqual(depois["link"], antes["link"])
        self.assertEqual(depois["expira_em"], antes["expira_em"])
        self.assertEqual(depois["numero"], 1)
        self.assertFalse(depois["novo"])
        self.assertEqual(DocumentoAssinatura.objects.filter(orcamento=self.orcamento).count(), 1)
        # e o link antigo continua abrindo para o cliente
        with no_relogio(700):
            self.assertEqual(svc.ler_link(token_de(antes["link"])).situacao, "valido")

    def test_salvar_sem_mudar_varias_vezes_seguidas(self):
        with no_relogio(0):
            primeiro = self.link()
        for vez in range(1, 4):
            with self.subTest(vez=vez), no_relogio(vez * 60):
                self.salvar_como_a_janela()
                self.assertEqual(self.link()["link"], primeiro["link"])
        self.documento.refresh_from_db()
        self.assertEqual(self.documento.links_gerados, 1)
        self.assertEqual(DocumentoAssinatura.objects.filter(orcamento=self.orcamento).count(), 1)

    def test_mudar_o_que_vai_no_papel_refaz_como_sempre(self):
        with no_relogio(0):
            antes = self.link()
            resposta = self.salvar(
                self.orcamento, [item("Air Game Kids", 2, "1500,00", brinquedo=str(self.agk.pk))],
            )
        self.assertTrue(resposta.json()["contrato_refeito"])
        novo = svc.documento_atual(self.orcamento)
        self.assertNotEqual(novo.pk, self.documento.pk)
        self.assertEqual(svc.ler_link(token_de(antes["link"])).situacao, "substituido")
        # o adendo também é papel
        with no_relogio(60):
            outra = self.salvar_como_a_janela(adendo_contrato="Cláusula combinada por telefone.")
        self.assertTrue(outra["contrato_refeito"])

    def test_a_comparacao_esta_na_forma_do_papel(self):
        itens = list(self.orcamento.itens.all())
        guardado = edicao_orcamento.assinatura_do_contrato(self.orcamento, itens)
        self.orcamento.observacoes = "Garantia de 6 meses.\r\nEntrega com montagem.   \r\n"
        self.orcamento.whatsapp_cliente = "11977776655"
        self.orcamento.email_cliente = ""
        self.orcamento.forma_envio = " Retirada na fábrica "
        self.orcamento.frete = Decimal("0")
        itens[0].valor_unitario = Decimal("1500")
        self.assertEqual(edicao_orcamento.assinatura_do_contrato(self.orcamento, itens), guardado)
        self.orcamento.observacoes = "Garantia de 12 meses."
        self.assertNotEqual(edicao_orcamento.assinatura_do_contrato(self.orcamento, itens), guardado)

    def test_mesmo_papel_mesmo_com_a_fila_da_fabrica_andando(self):
        from . import contrato, montagem

        # sem prazo digitado: a Cláusula 3ª lê a fila da fábrica
        type(self.orcamento).objects.filter(pk=self.orcamento.pk).update(prazo_producao_dias=None)
        self.orcamento.refresh_from_db()
        self.documento = svc.gerar(self.orcamento, self.vendedor)
        self.assertTrue(self.documento.conteudo["prazo"]["padrao"])
        dias_no_papel = self.documento.conteudo["prazo"]["dias"]
        self.assertTrue(svc.mesmo_papel(self.orcamento, self.documento))
        # outro pedido entrou na fila: o prazo de hoje seria outro
        fila = SimpleNamespace(dias_min=dias_no_papel + 20, dias_max=dias_no_papel + 30)
        with mock.patch.object(montagem, "prazo_de_entrega", return_value=fila):
            self.assertEqual(contrato.prazo_de_entrega_do_orcamento(self.orcamento), dias_no_papel + 30)
            self.assertTrue(svc.mesmo_papel(self.orcamento, self.documento))
        # o pagamento registrado depois não está no papel do contrato
        self.orcamento.registrar_pagamento(self.orcamento.total)
        self.assertTrue(svc.mesmo_papel(self.orcamento, self.documento))
        # o que está no papel conta
        self.orcamento.forma_pagamento = "Boleto em 3 vezes"
        self.assertFalse(svc.mesmo_papel(self.orcamento, self.documento))

    def test_mesmo_papel_na_ordem_de_servico_do_orcamento(self):
        orcamento = self.aprovada(observacoes="Trocar a placa.\nTestar no local.")
        documento = svc.gerar(orcamento, self.vendedor, modelo="servico")
        self.assertTrue(svc.e_servico(documento.conteudo))
        orcamento.observacoes = "Trocar a placa.\r\nTestar no local. "
        self.assertTrue(svc.mesmo_papel(orcamento, documento))
        orcamento.observacoes = "Trocar a placa e o cabo."
        self.assertFalse(svc.mesmo_papel(orcamento, documento))

    def test_o_termo_antigo_e_o_sem_data_nunca_sao_iguais(self):
        self.assertFalse(svc.mesmo_papel(self.orcamento, None))
        sem_data = DocumentoAssinatura(conteudo={"tipo": "contrato"})
        self.assertFalse(svc.mesmo_papel(self.orcamento, sem_data))


# ======================================================================
# 2. TODOS OS CAMINHOS QUE PEDEM O LINK DEVOLVEM O MESMO
# ======================================================================
class TodosOsCaminhosTests(BaseDocumento):

    def setUp(self):
        super().setUp()
        self.documento = self.gerar()
        self.url = f"/orcamentos/{self.orcamento.pk}/documento/link/"
        self.pc1, self.pc2 = Client(), Client()
        self.pc1.force_login(self.vendedor)
        self.pc2.force_login(self.usuario("gestora-caminhos", "gestao"))
        # o cliente, com a conta do site ligada ao orçamento (Meus pedidos)
        self.conta = User.objects.create_user("cliente-caminhos", password="senha-segura")
        perfil = self.conta.perfil
        perfil.telefone = "11999990000"
        perfil.save()
        from .codigo_orcamento import vincular

        self.assertEqual(vincular(self.orcamento.codigo, self.conta).situacao, "vinculado")
        self.celular = Client()
        self.celular.force_login(self.conta)

    def pelo_cartao(self, pc, **dados):
        corpo = pc.post(self.url, dados, **AJAX).json()
        self.assertEqual(corpo["status"], "sucesso", corpo)
        return token_de(corpo["link"]), corpo["numero"]

    def pelo_sino(self):
        # a folha do sino ("Mandar o link no WhatsApp") posta no mesmo endereço
        return self.pelo_cartao(self.pc2, canal="whatsapp")

    def por_meus_pedidos(self):
        resposta = self.celular.post("/meus-pedidos/orcamento/assinar/", {"codigo": self.orcamento.codigo})
        self.assertEqual(resposta.status_code, 302, resposta.content[:300])
        return token_de(resposta["Location"])

    def test_cartao_sino_e_meus_pedidos_o_mesmo_link_ate_vencer(self):
        with no_relogio(0):
            token, numero = self.pelo_cartao(self.pc1)
        self.assertEqual(numero, 1)
        vistos = []
        with no_relogio(60):
            vistos.append(("outro PC", self.pelo_cartao(self.pc2)[0]))
        with no_relogio(120):
            vistos.append(("atualizar / voltar ao cartão", self.pelo_cartao(self.pc1)[0]))
        with no_relogio(180):
            vistos.append(("sino", self.pelo_sino()[0]))
        with no_relogio(240):
            vistos.append(("Meus pedidos", self.por_meus_pedidos()))
        with no_relogio(300):
            vistos.append(("Meus pedidos de novo (voltou)", self.por_meus_pedidos()))
        with no_relogio(DIA - 1):
            vistos.append(("quase 24 horas depois", self.pelo_cartao(self.pc2)[0]))
        for caminho, visto in vistos:
            with self.subTest(caminho=caminho):
                self.assertEqual(visto, token)
        self.documento.refresh_from_db()
        self.assertEqual(self.documento.links_gerados, 1)

        # venceu: o PRÓXIMO pedido (seja de onde for) emite UM; os outros recebem o mesmo
        with no_relogio(DIA + 5):
            novo = self.por_meus_pedidos()
            pc1, numero1 = self.pelo_cartao(self.pc1)
            pc2, _ = self.pelo_cartao(self.pc2)
            sino, _ = self.pelo_sino()
        self.assertNotEqual(novo, token)
        self.assertEqual({novo, pc1, pc2, sino}, {novo})
        self.assertEqual(numero1, 2)

        # só o "Gerar novo link" troca antes de vencer
        with no_relogio(DIA + 60):
            trocado, numero = self.pelo_cartao(self.pc2, novo="1")
            self.assertNotEqual(trocado, novo)
            self.assertEqual(numero, 3)
            self.assertEqual(svc.ler_link(novo).situacao, "substituido")
            self.assertEqual(self.por_meus_pedidos(), trocado)
            self.assertEqual(self.pelo_cartao(self.pc1)[0], trocado)

    def test_link_vigente_dentro_da_trava_devolve_o_mesmo(self):
        """Duas abas pedindo "ao mesmo tempo": a segunda espera a trava da
        linha e lê o carimbo que a primeira gravou -- recebe o MESMO."""
        with no_relogio(DIA * 3):
            um = svc.link_vigente(self.documento)
            dois = svc.link_vigente(DocumentoAssinatura.objects.get(pk=self.documento.pk))
        self.assertTrue(um.novo)
        self.assertFalse(dois.novo)
        self.assertEqual(um.token, dois.token)
        self.assertEqual(um.expira_em, dois.expira_em)


class AdendoTambemTests(BaseDocumento):

    def test_o_adendo_tem_o_mesmo_link_ate_vencer(self):
        from . import documento_adendo

        documento = self.gerar()
        self.assertEqual(self.assinar(self.link(documento)).status_code, 200)
        documento.refresh_from_db()
        adendo = documento_adendo.gerar_adendo(documento, "Cláusula de teste sintética.", self.vendedor)
        self.client.force_login(self.vendedor)
        url = f"/adendos/{adendo.pk}/link/"
        with no_relogio(0):
            um = self.client.post(url, **AJAX).json()
        with no_relogio(3600):
            dois = self.client.post(url, **AJAX).json()
        with no_relogio(DIA + 1):
            tres = self.client.post(url, **AJAX).json()
        self.assertEqual(um["link"], dois["link"])
        self.assertNotEqual(tres["link"], um["link"])
        self.assertEqual((um["numero"], dois["numero"], tres["numero"]), (1, 1, 2))


# o relógio de verdade também: sem `mock`, dois pedidos seguidos são o mesmo link
class SemRelogioFalsoTests(BaseDocumento):

    def test_dois_pedidos_seguidos_sem_mock(self):
        documento = self.gerar()
        um = svc.link_vigente(documento, canal="painel")
        dois = svc.link_vigente(documento, canal="cliente")
        self.assertEqual(um.token, dois.token)
        self.assertGreater(um.expira_em, int(timezone.now().timestamp()) + DIA - 60)
        self.assertLessEqual(um.expira_em - int(timezone.now().timestamp()), DIA)
