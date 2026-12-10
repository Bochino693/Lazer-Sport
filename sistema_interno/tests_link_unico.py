"""Um link só por documento: o tempo não recomeça (LEIA-ME-V10, seção 172).

O dono: "em PCs diferentes, ao acessar o documento de assinatura, ele
reinicia; somente um usuário deve iniciar; ao atualizar recomeça o tempo,
mas não sempre."

A CAUSA: o cartão do painel pedia um link NOVO toda vez que abria
(`pedirLink()` no carregamento, e o servidor emitia um token novo de 24
horas a cada pedido). Cada PC e cada atualização da página geravam outro
link, com o relógio do zero. "Não sempre": com o cliente já com o contrato
aberto, o cartão não pedia.

O que estes testes seguram (dados SINTÉTICOS, o relógio adiantado com
`mock.patch` no `time.time`, como nos testes do link de 24 horas):

  * dois PCs (dois navegadores logados como equipe) abrindo o cartão
    recebem o MESMO link e o MESMO prazo; um só link é contado e anotado;
  * atualizar (pedir de novo, horas depois) não muda nada;
  * quando o vigente vence, sai o próximo -- um só, para os dois PCs;
  * "Gerar novo link" (novo=1) troca o link, o antigo deixa de valer (na
    abertura e no envio, sem gravar), o diário conta e o cartão dos outros
    PCs é avisado; o documento gerado de novo também troca;
  * os links que já tinham saído antes desta mudança continuam valendo;
  * a O.S. tem o mesmo link único;
  * a página do cliente mostra o prazo do LINK, o mesmo em qualquer
    aparelho, e a conversa do WhatsApp diz até quando ele vale;
  * Meus pedidos (o próprio cliente) recebe o mesmo link da equipe.
"""

from unittest import mock

from django.test import Client

from . import documento_assinatura as svc
from .models import DocumentoAssinatura
from .tests_documento_assinatura import AJAX, INTERNO, BaseDocumento
from .tests_documento_os import BaseOS
from .views_documento_assinatura import marca_do_diario

AGORA = 1_800_000_000
DIA = 24 * 60 * 60


def no_relogio(segundos):
    """O relógio do servidor em `AGORA + segundos` (o do link e o nosso)."""
    return mock.patch("django.core.signing.time.time", return_value=AGORA + segundos)


def token_de(corpo):
    return corpo["link"].rstrip("/").rsplit("/", 1)[1]


class LinkUnicoDoContratoTests(BaseDocumento):

    def setUp(self):
        super().setUp()
        self.documento = self.gerar()
        self.gestora = self.usuario("gestora-link", "gestao")
        self.pc1, self.pc2 = Client(), Client()
        self.pc1.force_login(self.vendedor)
        self.pc2.force_login(self.gestora)
        self.url = f"/orcamentos/{self.orcamento.pk}/documento/link/"

    def pedir(self, pc, **dados):
        resposta = pc.post(self.url, dados, **AJAX)
        self.assertEqual(resposta.status_code, 200, resposta.content)
        return resposta.json()

    def test_dois_pcs_recebem_o_mesmo_link_e_o_mesmo_prazo(self):
        with no_relogio(0):
            primeiro = self.pedir(self.pc1)
        with no_relogio(90):
            segundo = self.pedir(self.pc2)
        self.assertTrue(primeiro["novo"])
        self.assertFalse(segundo["novo"])
        self.assertEqual(primeiro["link"], segundo["link"])
        self.assertEqual(primeiro["expira_em"], (AGORA + DIA) * 1000)
        self.assertEqual(segundo["expira_em"], primeiro["expira_em"])
        self.assertEqual(primeiro["expira_texto"], segundo["expira_texto"])
        self.assertEqual(segundo["numero"], 1)
        self.documento.refresh_from_db()
        self.assertEqual(self.documento.links_gerados, 1)
        self.assertEqual(self.documento.link_carimbo, AGORA)
        # o diário de bordo tem UM link, e não um por abertura
        links = [e for e in self.documento.diario if e.get("tipo") == "link"]
        self.assertEqual(len(links), 1)
        self.assertEqual(links[0]["numero"], 1)
        self.assertNotIn("ate", links[0])

    def test_atualizar_a_pagina_nao_recomeca_o_tempo(self):
        with no_relogio(0):
            antes = self.pedir(self.pc1)
        for depois in (5, 3600, 12 * 3600, DIA - 1, DIA):
            with self.subTest(segundos=depois), no_relogio(depois):
                # a tela inteira de novo (o "atualizar") e o pedido do cartão
                tela = self.pc1.get(f"/orcamentos/{self.orcamento.pk}/documento/", **INTERNO)
                self.assertEqual(tela.status_code, 200)
                self.assertNotIn(token_de(antes), tela.content.decode())
                agora = self.pedir(self.pc1)
                self.assertEqual(agora["link"], antes["link"])
                self.assertEqual(agora["expira_em"], antes["expira_em"])
                self.assertFalse(agora["novo"])
        self.documento.refresh_from_db()
        self.assertEqual(self.documento.links_gerados, 1)

    def test_vencido_sai_o_proximo_um_so_para_os_dois_pcs(self):
        with no_relogio(0):
            velho = self.pedir(self.pc1)
        with no_relogio(DIA + 1):
            novo_pc2 = self.pedir(self.pc2)
            novo_pc1 = self.pedir(self.pc1)
            self.assertEqual(svc.ler_link(token_de(velho)).situacao, "expirado")
            self.assertEqual(svc.ler_link(token_de(novo_pc1)).situacao, "valido")
        self.assertTrue(novo_pc2["novo"])
        self.assertFalse(novo_pc1["novo"])
        self.assertNotEqual(novo_pc2["link"], velho["link"])
        self.assertEqual(novo_pc1["link"], novo_pc2["link"])
        self.assertEqual(novo_pc1["expira_em"], (AGORA + DIA + 1 + DIA) * 1000)
        self.documento.refresh_from_db()
        self.assertEqual(self.documento.links_gerados, 2)

    def test_gerar_novo_link_troca_e_o_antigo_deixa_de_valer(self):
        with no_relogio(0):
            velho = self.pedir(self.pc1)
            marca_antes = marca_do_diario(DocumentoAssinatura.objects.get(pk=self.documento.pk))
            trocado = self.pedir(self.pc1, novo="1")
        self.assertTrue(trocado["novo"])
        self.assertNotEqual(trocado["link"], velho["link"])
        self.assertEqual(trocado["numero"], 2)
        with no_relogio(60):
            # o outro PC recebe o novo
            self.assertEqual(self.pedir(self.pc2)["link"], trocado["link"])
            leitura = svc.ler_link(token_de(velho))
            self.assertEqual((leitura.situacao, leitura.motivo), ("substituido", "link"))
            self.assertEqual(svc.ler_link(token_de(trocado)).situacao, "valido")
            pagina = self.client.get(f"/assinar/{token_de(velho)}/")
            envio = self.assinar(token_de(velho))
        self.assertEqual(pagina.status_code, 410)
        self.assertContains(pagina, "Este link foi trocado", status_code=410)
        self.assertContains(pagina, "A equipe gerou um link novo", status_code=410)
        self.assertNotContains(pagina, "Cama elástica", status_code=410)
        self.assertEqual(envio.status_code, 410)
        self.assertIn("trocado por um link novo", envio.json()["msg"])
        self.documento.refresh_from_db()
        self.assertFalse(self.documento.assinado)
        # o diário conta a troca, e a marca muda (o cartão dos outros PCs se refaz)
        linhas = [linha["texto"] for linha in svc.linhas_do_diario(self.documento)]
        self.assertTrue(any("o anterior deixou de valer" in linha and "vendedor" in linha for linha in linhas), linhas)
        self.assertNotEqual(marca_do_diario(self.documento), marca_antes)
        # e o novo assina
        with no_relogio(120):
            resposta = self.assinar(token_de(trocado))
        self.assertEqual(resposta.status_code, 200, resposta.content)

    def test_documento_gerado_de_novo_troca_o_link(self):
        with no_relogio(0):
            velho = self.pedir(self.pc1)
        with no_relogio(30):
            outro = self.gerar()
            novo = self.pedir(self.pc2)
            self.assertEqual(svc.ler_link(token_de(velho)).situacao, "substituido")
        self.assertNotEqual(outro.pk, self.documento.pk)
        self.assertNotEqual(novo["link"], velho["link"])
        self.assertEqual(novo["documento"], outro.pk)
        self.assertEqual(novo["expira_em"], (AGORA + 30 + DIA) * 1000)

    def test_os_links_que_ja_tinham_saido_continuam_valendo(self):
        """Antes desta mudança cada abertura emitia um link; o cliente pode
        estar com qualquer um deles. Nenhum cai por causa do link vigente."""
        with no_relogio(0):
            antigo_1 = self.link(self.documento)
        with no_relogio(600):
            antigo_2 = self.link(self.documento)
        with no_relogio(900):
            vigente = self.pedir(self.pc1)
            self.assertEqual(token_de(vigente), antigo_2)
            self.assertEqual(svc.ler_link(antigo_1).situacao, "valido")
            self.assertEqual(svc.ler_link(antigo_2).situacao, "valido")

    def test_o_whatsapp_manda_o_link_vigente_e_diz_ate_quando(self):
        with no_relogio(0):
            balcao = self.pedir(self.pc1)
        with no_relogio(7200):
            whatsapp = self.pedir(self.pc2, canal="whatsapp")
        self.assertEqual(whatsapp["link"], balcao["link"])
        self.assertIn("*24 horas* desde que foi gerado: até *", whatsapp["mensagem"])
        self.assertIn(f"*{balcao['expira_texto']}*", whatsapp["mensagem"])

    def test_a_pagina_do_cliente_mostra_o_prazo_do_link_em_qualquer_aparelho(self):
        with no_relogio(0):
            token = token_de(self.pedir(self.pc1))
            esperado = svc.texto_do_vencimento(AGORA + DIA).replace(" às ", "")
        dia, hora = esperado[:5], esperado[5:]
        with no_relogio(3 * 3600):
            celular = Client().get(f"/assinar/{token}/")
        with no_relogio(DIA - 600):
            # outro aparelho perto do fim: a folga silenciosa do aparelho
            # (30 min) não muda o que o cliente lê
            computador = Client().get(f"/assinar/{token}/")
        for pagina in (celular, computador):
            self.assertEqual(pagina.status_code, 200)
            self.assertContains(pagina, f"até {dia} às {hora}.")

    def test_meus_pedidos_recebe_o_mesmo_link_da_equipe(self):
        with no_relogio(0):
            vigente = svc.link_vigente(self.documento)
            de_novo = svc.link_vigente(self.documento, canal="cliente")
        self.assertEqual(de_novo.token, vigente.token)
        self.assertFalse(de_novo.novo)


class LinkUnicoDaOrdemDeServicoTests(BaseOS):

    def test_dois_pcs_recebem_o_mesmo_link_da_os(self):
        documento = self.gerar()
        gestora = self.usuario("gestora-os", "gestao")
        pc1, pc2 = Client(), Client()
        pc1.force_login(self.tecnico)
        pc2.force_login(gestora)
        with no_relogio(0):
            um = pc1.post(self.url(parte="link/"), **AJAX).json()
        with no_relogio(3600):
            dois = pc2.post(self.url(parte="link/"), **AJAX).json()
            troca = pc2.post(self.url(parte="link/"), {"novo": "1"}, **AJAX).json()
        self.assertEqual(um["link"], dois["link"])
        self.assertEqual(um["expira_em"], dois["expira_em"])
        self.assertNotEqual(troca["link"], um["link"])
        self.assertIn("desde que foi gerado", dois["mensagem"])
        documento.refresh_from_db()
        self.assertEqual(documento.links_gerados, 2)
