"""Nenhum documento sai sem a assinatura do representante (LEIA-ME-V10, seção 174).

O dono: "que vergonha mandar pro cliente e a dele não vir assinada; todo
documento gerado já deve vir com a assinatura dele no lugar." E: "em O.S. e
também orçamentos, gerou, já deve vir assinado, sem nunca errar ou nunca
deixar sem assinatura."

TUDO SINTÉTICO: a assinatura é o rabisco de `apoio_assinatura_teste`.

O que estes testes seguram, caminho por caminho:

  1. GERAR SEM ASSINATURA CADASTRADA = RECUSADO, em todo caminho que gera
     documento para o cliente: o contrato/termo do orçamento ("Gerar" e
     "Gerar de novo" do cartão, `documento_assinatura.gerar`), a O.S. do
     orçamento (o mesmo `gerar`, papel "servico") e a da O.S.
     (`gerar_da_ordem`), o adendo (`gerar_adendo`), o contrato do pedido
     do site (`gerar_do_pedido`, pelo toque em Meus pedidos), o contrato
     do orçamento nascido no toque do cliente (Meus pedidos), o refazer
     automático ao salvar (seção 123) e ao mudar o prazo. A resposta é a
     janela de app (título, frase, botão para Dados do contrato), nada é
     criado e o documento anterior fica como estava.
     E uma varredura do código: só os quatro geradores criam
     DocumentoAssinatura, todos chamam `exigir` antes; nenhuma migração
     nem comando gera documento.
  2. O CLIENTE: "O contrato estará disponível em breve" (e a O.S.), a
     equipe avisada (o celular, uma vez por meia hora, e o histórico); a
     página de assinar do documento que espera diz "Documento em revisão"
     e o envio é recusado sem gravar; o link do painel não sai.
  3. REMOVER: nada novo sai, o que espera fica bloqueado, o já assinado
     continua com a assinatura da empresa; cadastrar de novo libera.
  4. OS AVISOS: a faixa no alto do painel (Gestão, Comercial, Produção; o
     botão só para quem cadastra; na tela Assinaturas para quem a abre), o
     sino e o cartão do documento (com o "papel ficou para trás").
  5. A PROPOSTA ASSINADA: o bloco "Lazer & Sport" no fim (a imagem, o nome,
     a fábrica, a frase) na página do cliente, na impressão e na prévia; a
     proposta já enviada continua abrindo sem assinatura; o ENVIO novo
     (preparar, WhatsApp, e-mail, link, o sino e o lembrete) é barrado.
"""

from __future__ import annotations

import json
import re
from pathlib import Path
from unittest import mock

from django.core.cache import cache
from django.test import SimpleTestCase, TestCase
from django.urls import reverse

from . import assinatura_representante as ar
from . import documento_assinatura as svc
from .apoio_assinatura_teste import cadastrar_assinatura_sintetica, png_sintetico
from .models import AssinaturaRepresentante, AtividadeOrcamento, DocumentoAssinatura, Orcamento
from .tests_documento_assinatura import AJAX, CPF_DO_CLIENTE, BaseDocumento, png_de_assinatura

INTERNO = {"HTTP_HOST": "interno.testserver"}
JSON = {"HTTP_ACCEPT": "application/json"}
IMAGEM = ar.data_url(png_sintetico())
NOTA = ar.NOTA.replace("&", "&amp;")
DADOS = "/orcamentos/dados-do-contrato/"
RAIZ = Path(__file__).resolve().parent.parent


def sem_assinatura():
    """Nunca houve assinatura cadastrada (nem removida)."""
    AssinaturaRepresentante.objects.all().delete()
    ar.esquecer()


class Janela:
    """A conferência da janela de app da falta (o JSON do erro)."""

    def assertJanelaDaFalta(self, resposta, status=409):
        self.assertEqual(resposta.status_code, status, resposta.content[:400])
        corpo = resposta.json()
        self.assertEqual(corpo["status"], "erro")
        self.assertIn("Falta a assinatura do representante", corpo["msg"])
        self.assertIn("Cadastre em Dados do contrato", corpo["msg"])
        self.assertEqual(corpo["titulo"], ar.TITULO_FALTA)
        self.assertEqual(corpo["acao"], {"rotulo": ar.ROTULO_DA_ACAO, "url": DADOS})
        return corpo


# ======================================================================
# 1. O CONTRATO E A O.S. DO ORÇAMENTO
# ======================================================================
class GerarDoOrcamentoTests(Janela, BaseDocumento):

    def setUp(self):
        super().setUp()
        sem_assinatura()

    def test_a_mensagem_e_a_do_dono(self):
        self.assertEqual(
            ar.MENSAGEM_FALTA,
            "Falta a assinatura do representante. Cadastre em Dados do contrato antes de gerar documentos.",
        )

    def test_o_servico_recusa_e_nada_nasce(self):
        with self.assertRaises(ar.FaltaAssinatura) as erro:
            self.gerar()
        self.assertEqual(erro.exception.status, 409)
        self.assertEqual(erro.exception.acao["url"], DADOS)
        self.assertFalse(DocumentoAssinatura.objects.exists())

    def test_o_gerar_do_cartao_vira_a_janela_com_o_botao(self):
        self.client.force_login(self.vendedor)
        url = f"/orcamentos/{self.orcamento.pk}/documento/"
        for modelo in ("compra_venda", "servico"):
            with self.subTest(papel=modelo):
                self.assertJanelaDaFalta(self.client.post(url, {"action": "gerar", "modelo": modelo}, **AJAX))
        self.assertFalse(DocumentoAssinatura.objects.exists())
        # com a assinatura cadastrada, o mesmo pedido gera
        cadastrar_assinatura_sintetica()
        resposta = self.client.post(url, {"action": "gerar"}, **AJAX)
        self.assertEqual(resposta.status_code, 200, resposta.content[:300])
        self.assertEqual(DocumentoAssinatura.objects.count(), 1)

    def test_gerar_de_novo_sem_assinatura_deixa_o_anterior_como_estava(self):
        cadastrar_assinatura_sintetica()
        anterior = self.gerar()
        token = self.link(anterior)
        sem_assinatura()
        self.client.force_login(self.vendedor)
        self.assertJanelaDaFalta(self.client.post(
            f"/orcamentos/{self.orcamento.pk}/documento/", {"action": "gerar"}, **AJAX,
        ))
        anterior.refresh_from_db()
        self.assertEqual(anterior.situacao, DocumentoAssinatura.Situacao.AGUARDANDO)
        self.assertEqual(DocumentoAssinatura.objects.count(), 1)
        self.assertEqual(svc.ler_link(token).situacao, "valido")      # o link não morreu

    def test_o_cartao_avisa_e_o_link_nao_sai(self):
        self.client.force_login(self.vendedor)
        html = self.client.get(f"/orcamentos/{self.orcamento.pk}/documento/", **INTERNO).content.decode()
        self.assertIn("data-doc-sem-representante", html)
        self.assertIn("Nenhum documento é gerado sem ela", html)
        self.assertIn('data-sem-representante="1"', html)
        # o documento que já esperava: bloqueado, sem link
        cadastrar_assinatura_sintetica()
        documento = self.gerar()
        sem_assinatura()
        html = self.client.get(f"/orcamentos/{self.orcamento.pk}/documento/", **INTERNO).content.decode()
        self.assertIn("está <b>bloqueado</b>", html)
        self.assertIn("Sem link: falta a assinatura do representante", html)
        corpo = self.assertJanelaDaFalta(self.client.post(
            f"/orcamentos/{self.orcamento.pk}/documento/link/", {"canal": "whatsapp"}, **AJAX,
        ))
        self.assertTrue(corpo["sem_representante"])
        documento.refresh_from_db()
        self.assertEqual(documento.links_gerados, 0)
        # com ela, o cartão não fala da falta
        cadastrar_assinatura_sintetica()
        html = self.client.get(f"/orcamentos/{self.orcamento.pk}/documento/", **INTERNO).content.decode()
        self.assertNotIn("data-doc-sem-representante", html)
        self.assertIn('data-sem-representante="0"', html)

    def test_o_sino_gera_pelo_mesmo_endereco_e_recebe_a_janela(self):
        # o "Gerar o contrato" do sino (avisos-resolver.js) posta no endereço do cartão
        self.client.force_login(self.vendedor)
        url = reverse("documento_assinatura_inner", args=[self.orcamento.pk], urlconf="sistema_interno.urls")
        self.assertJanelaDaFalta(self.client.post(url, {"action": "gerar"}, **AJAX))
        js = (RAIZ / "sistema_interno/static/interno/avisos-resolver.js").read_text(encoding="utf-8")
        self.assertIn("janelaDoErro(falha)", js)
        self.assertIn("falha.corpo = corpo", js)


# ======================================================================
# 2. A PÁGINA DE ASSINAR E O CLIENTE
# ======================================================================
class PaginaDeAssinarTests(BaseDocumento):

    def setUp(self):
        super().setUp()
        cadastrar_assinatura_sintetica()
        self.documento = self.gerar()
        self.token = self.link(self.documento)

    def test_sem_assinatura_o_documento_esta_em_revisao(self):
        sem_assinatura()
        resposta = self.client.get(f"/assinar/{self.token}/")
        self.assertEqual(resposta.status_code, 409)
        html = resposta.content.decode()
        self.assertIn("Documento em revisão", html)
        self.assertIn("peça um novo link ao atendente", html)
        self.assertNotIn("ct-assina-empresa", html)                 # nada do papel aparece
        self.assertNotIn('name="assinatura"', html)
        self.documento.refresh_from_db()
        self.assertIsNone(self.documento.aberto_em)

    def test_o_envio_e_recusado_sem_gravar(self):
        self.assertEqual(self.client.get(f"/assinar/{self.token}/").status_code, 200)   # abriu antes
        sem_assinatura()
        resposta = self.assinar(self.token)
        self.assertEqual(resposta.status_code, 409)
        self.assertEqual(resposta.json()["situacao"], "revisao")
        self.assertIn("Documento em revisão", resposta.json()["msg"])
        self.documento.refresh_from_db()
        self.assertFalse(self.documento.assinado)
        self.assertFalse(bytes(self.documento.assinatura_png or b""))
        # sem JavaScript: a tela de aviso
        resposta = self.client.post(f"/assinar/{self.token}/", self.dados_validos())
        self.assertContains(resposta, "Documento em revisão", status_code=409)
        # cadastrada de novo: o MESMO documento e o mesmo link voltam a valer
        cadastrar_assinatura_sintetica()
        self.assertEqual(self.assinar(self.token).status_code, 200)
        self.documento.refresh_from_db()
        self.assertTrue(self.documento.assinado)

    def test_a_pagina_recarrega_no_estado_de_revisao(self):
        js = (RAIZ / "core/static/site/paginas/assinatura.js").read_text(encoding="utf-8")
        self.assertIn('corpo.situacao === "revisao"', js)


class RemoverTests(Janela, BaseDocumento):

    def setUp(self):
        super().setUp()
        cadastrar_assinatura_sintetica()

    def test_o_assinado_continua_como_esta_e_o_que_espera_fica_bloqueado(self):
        assinado = self.gerar()
        self.assertEqual(self.assinar(self.link(assinado)).status_code, 200)
        assinado.refresh_from_db()
        outro = self.criar_orcamento(cliente=self.cliente_cadastro)
        esperando = self.gerar(outro)
        token = self.link(esperando)
        antes = (assinado.conteudo, assinado.hash_conteudo, assinado.hash_assinado)

        self.assertTrue(ar.remover())
        self.assertFalse(ar.cadastrada())
        self.assertFalse(ar.cadastrada(no_banco=True))
        # o assinado: a cópia do cliente e a via com a assinatura da empresa, e nada mudou nele
        html = self.client.get(f"/assinado/{assinado.codigo_publico}/").content.decode()
        self.assertIn(IMAGEM, html)
        self.assertIn(NOTA, html)
        self.client.force_login(self.vendedor)
        via = self.client.get(f"/orcamentos/{self.orcamento.pk}/documento/via/", **INTERNO).content.decode()
        self.assertIn(IMAGEM, via)
        assinado = DocumentoAssinatura.objects.get(pk=assinado.pk)
        self.assertEqual((assinado.conteudo, assinado.hash_conteudo, assinado.hash_assinado), antes)
        # o que espera: bloqueado; nada novo sai
        self.assertEqual(ar.para_o_documento(esperando), "")
        self.client.logout()
        self.assertContains(self.client.get(f"/assinar/{token}/"), "Documento em revisão", status_code=409)
        with self.assertRaises(ar.FaltaAssinatura):
            self.gerar(self.criar_orcamento(cliente=self.cliente_cadastro))
        # cadastrar outra: o que esperava volta a valer, com a nova; o assinado ganha a nova
        cadastrar_assinatura_sintetica()
        self.assertEqual(self.client.get(f"/assinar/{token}/").status_code, 200)
        self.assertEqual(AssinaturaRepresentante.objects.count(), 1)

    def test_a_folha_de_confirmacao_diz_o_que_acontece(self):
        js = (RAIZ / "sistema_interno/static/interno/dados-contrato.js").read_text(encoding="utf-8")
        self.assertIn("nenhum documento novo será gerado", js)
        self.assertIn("ficam bloqueados", js)
        self.assertIn("Documento em revisão", js)
        self.assertIn("Os já assinados continuam como estão", js)
        self.assertNotIn("voltam a sair sem a assinatura", js)

    def test_remover_pela_tela_e_a_mensagem(self):
        from .permissoes import atribuir_funcoes
        from django.contrib.auth.models import User

        gestora = User.objects.create_user("gestora-remove", password="x")
        atribuir_funcoes(gestora, ("gestao",))
        self.client.force_login(gestora)
        resposta = self.client.post(DADOS, {"action": "assinatura_remover"}, **AJAX)
        self.assertEqual(resposta.status_code, 200)
        self.assertIn("Nenhum documento novo é gerado", resposta.json()["msg"])
        linha = AssinaturaRepresentante.objects.get()
        self.assertIsNotNone(linha.removida_em)
        html = self.client.get(DADOS, **INTERNO).content.decode()
        self.assertIn('data-tem="0"', html)
        self.assertIn("Ainda não há assinatura cadastrada", html)

    def test_a_migracao_e_so_de_esquema(self):
        import importlib

        from django.db import migrations

        modulo = importlib.import_module("sistema_interno.migrations.0092_assinatura_representante_removida")
        self.assertTrue(all(isinstance(o, migrations.AddField) for o in modulo.Migration.operations))


# ======================================================================
# 3. O REFAZER AUTOMÁTICO (seção 123) E O PRAZO
# ======================================================================
from .tests_edicao_ate_assinar import Base as BaseEdicao  # noqa: E402


class RefazerAutomaticoTests(BaseEdicao):

    def setUp(self):
        super().setUp()
        cadastrar_assinatura_sintetica()

    def test_salvar_com_mudanca_nao_refaz_e_o_anterior_fica(self):
        orcamento = self.aprovada()
        anterior = svc.gerar(orcamento, self.vendedor)
        token, _ = svc.emitir_link(anterior)
        sem_assinatura()
        resposta = self.salvar(orcamento, self.dois_itens())
        self.assertEqual(resposta.status_code, 200, resposta.content[:300])
        janela = resposta.json()["janela"]
        self.assertEqual(janela["titulo"], "Contrato não refeito")
        self.assertIn("falta a assinatura do representante", janela["texto"])
        self.assertEqual(janela["acao"], {"rotulo": ar.ROTULO_DA_ACAO, "url": DADOS})
        anterior.refresh_from_db()
        self.assertEqual(anterior.situacao, DocumentoAssinatura.Situacao.AGUARDANDO)
        self.assertEqual(DocumentoAssinatura.objects.filter(orcamento=orcamento).count(), 1)
        self.assertEqual(svc.ler_link(token).situacao, "valido")
        # o pedido foi salvo (dois itens) e o histórico diz por que o contrato não mudou
        self.assertEqual(Orcamento.objects.get(pk=orcamento.pk).itens.count(), 2)
        self.assertTrue(AtividadeOrcamento.objects.filter(
            orcamento=orcamento, resumo__contains="contrato não refeito: falta a assinatura do representante",
        ).exists())
        # o cartão avisa que o papel ficou para trás
        self.client.force_login(self.vendedor)
        html = self.client.get(f"/orcamentos/{orcamento.pk}/documento/", **INTERNO).content.decode()
        self.assertIn("O pedido mudou depois deste documento e ele não foi refeito", html)
        # cadastrada, o "Gerar de novo" monta o papel de agora
        cadastrar_assinatura_sintetica()
        novo = svc.gerar(orcamento, self.vendedor)
        self.assertNotEqual(novo.pk, anterior.pk)
        self.assertIn("Basquete Street", json.dumps(novo.conteudo, ensure_ascii=False))

    def test_salvar_sem_mudar_nada_nao_fala_da_falta(self):
        orcamento = self.aprovada()
        svc.gerar(orcamento, self.vendedor)
        sem_assinatura()
        resposta = self.salvar(orcamento, [
            {"descricao": "Air Game Kids", "brinquedo": str(self.agk.pk), "produto": "", "peca": "",
             "quantidade": 1, "valor_unitario": "1500,00"},
        ])
        self.assertEqual(resposta.status_code, 200, resposta.content[:300])
        self.assertIsNone(resposta.json().get("janela"))

    def test_o_prazo_salva_e_o_contrato_nao_e_refeito(self):
        orcamento = self.aprovada()
        anterior = svc.gerar(orcamento, self.vendedor)
        sem_assinatura()
        self.client.force_login(self.vendedor)
        url = reverse("prazo_producao", args=["orcamento", orcamento.pk], urlconf="sistema_interno.urls")
        corpo = self.client.post(url, {"prazo": "30"}, **AJAX).json()
        self.assertEqual(corpo["status"], "sucesso")
        self.assertTrue(corpo["contrato_nao_refeito"])
        self.assertEqual(corpo["acao"]["url"], DADOS)
        self.assertIn("NÃO foi refeito", corpo["msg"])
        self.assertEqual(svc.documento_atual(orcamento).pk, anterior.pk)


# ======================================================================
# 4. A O.S. E O ADENDO
# ======================================================================
from .tests_documento_os import BaseOS  # noqa: E402


class OrdemDeServicoTests(Janela, BaseOS):

    def setUp(self):
        super().setUp()
        sem_assinatura()

    def test_gerar_da_ordem_recusa(self):
        from . import documento_servico

        with self.assertRaises(ar.FaltaAssinatura):
            documento_servico.gerar_da_ordem(self.ordem, self.tecnico)
        self.client.force_login(self.tecnico)
        corpo = self.assertJanelaDaFalta(self.client.post(self.url(), {"action": "gerar"}, **AJAX))
        self.assertEqual(corpo["titulo"], ar.TITULO_FALTA)
        self.assertFalse(DocumentoAssinatura.objects.exists())
        html = self.client.get(self.url(), **INTERNO).content.decode()
        self.assertIn("data-doc-sem-representante", html)

    def test_o_link_da_os_nao_sai(self):
        cadastrar_assinatura_sintetica()
        documento = self.gerar()
        sem_assinatura()
        self.client.force_login(self.tecnico)
        self.assertJanelaDaFalta(self.client.post(self.url(parte="link/"), {"canal": "painel"}, **AJAX))
        documento.refresh_from_db()
        self.assertEqual(documento.links_gerados, 0)


class AdendoTests(Janela, BaseDocumento):

    def test_o_adendo_do_assinado_nao_sai(self):
        from . import documento_adendo

        cadastrar_assinatura_sintetica()
        original = self.gerar()
        self.assertEqual(self.assinar(self.link(original)).status_code, 200)
        original.refresh_from_db()
        sem_assinatura()
        with self.assertRaises(ar.FaltaAssinatura):
            documento_adendo.gerar_adendo(original, "Cláusula sintética a mais.", self.vendedor)
        self.client.force_login(self.vendedor)
        corpo = self.assertJanelaDaFalta(self.client.post(
            f"/documentos/{original.pk}/adendo/", {"texto": "Cláusula sintética a mais."}, **AJAX,
        ))
        self.assertEqual(corpo["campo"], "")
        self.assertFalse(DocumentoAssinatura.objects.filter(adendo_de=original).exists())


# ======================================================================
# 5. MEUS PEDIDOS: O CONTRATO DO ORÇAMENTO, A O.S. E O PEDIDO DO SITE
# ======================================================================
from core.tests_codigo_do_orcamento import ASSINAR, Base as BaseCodigo  # noqa: E402


class MeusPedidosOrcamentoTests(BaseCodigo):

    def setUp(self):
        super().setUp()
        sem_assinatura()
        from django.utils import timezone

        self.aprovado = self.ligar(self.orcamento(status=Orcamento.Status.APROVADO, respondido_em=timezone.now()))

    def test_o_contrato_estara_disponivel_em_breve_e_a_equipe_e_avisada(self):
        with mock.patch("sistema_interno.notificacoes.avisar_cliente_esperando_o_contrato") as avisar:
            resposta = self.client.post(ASSINAR, {"codigo": self.aprovado.codigo})
            self.assertFalse(resposta["Location"].startswith("/assinar/"))
            self.assertIn("Estamos preparando o documento", " ".join(self.recados(resposta)))
            self.assertEqual(avisar.call_count, 1)
            self.assertEqual(avisar.call_args.args[0], f"Orçamento #{self.aprovado.pk}")
            # tocar de novo não repete o aviso da equipe (meia hora)
            self.client.post(ASSINAR, {"codigo": self.aprovado.codigo})
            self.assertEqual(avisar.call_count, 1)
        self.assertFalse(DocumentoAssinatura.objects.filter(orcamento=self.aprovado).exists())
        self.assertTrue(AtividadeOrcamento.objects.filter(
            orcamento=self.aprovado, resumo__contains="disponível em breve",
        ).exists())
        # o título da folha é a frase do dono
        from django.contrib.messages import get_messages

        resposta = self.client.post(ASSINAR, {"codigo": self.aprovado.codigo})
        marcas = " ".join(m.extra_tags for m in get_messages(resposta.wsgi_request))
        self.assertIn(f"titulo:{ar.EM_BREVE_CONTRATO}", marcas)
        self.assertEqual(ar.EM_BREVE_CONTRATO, "O contrato estará disponível em breve")

    def test_o_documento_que_ja_esperava_tambem_nao_abre(self):
        cadastrar_assinatura_sintetica()
        documento = svc.gerar(self.aprovado, self.equipe)
        sem_assinatura()
        resposta = self.client.post(ASSINAR, {"codigo": self.aprovado.codigo})
        self.assertFalse(resposta["Location"].startswith("/assinar/"))
        documento.refresh_from_db()
        self.assertEqual(documento.links_gerados, 0)
        # cadastrada, o mesmo toque leva a assinar
        cadastrar_assinatura_sintetica()
        resposta = self.client.post(ASSINAR, {"codigo": self.aprovado.codigo})
        self.assertTrue(resposta["Location"].startswith("/assinar/"))

    def test_o_aviso_da_equipe_vai_para_a_gestao_e_quem_cuida(self):
        from django.contrib.auth.models import User

        from . import notificacoes
        from .permissoes import atribuir_funcoes

        gestora = User.objects.create_user("gestora-aviso", password="x")
        atribuir_funcoes(gestora, ("gestao",))
        with mock.patch.object(notificacoes, "_entregar", return_value=1) as entregar:
            notificacoes.avisar_cliente_esperando_o_contrato(
                "Pedido do site #7", chave="pedido:7", pedido=True,
            )
        pessoas, dados = entregar.call_args.args
        self.assertIn(gestora, pessoas)
        self.assertEqual(dados["titulo"], "Pedido do site #7: o cliente quer assinar")
        self.assertIn("Falta a assinatura do representante", dados["corpo"])
        self.assertNotIn("Buffet", json.dumps(dados))                 # nada do cliente na tela de bloqueio


class MeusPedidosOrdemDeServicoTests(BaseCodigo):

    def test_a_os_estara_disponivel_em_breve(self):
        from django.utils import timezone

        from . import central_do_cliente

        cadastrar_assinatura_sintetica()
        aprovado = self.ligar(self.orcamento(status=Orcamento.Status.APROVADO, respondido_em=timezone.now()))
        documento = svc.gerar(aprovado, self.equipe)
        sem_assinatura()
        with mock.patch.object(central_do_cliente, "documento_da_ordem_para_assinar", return_value=documento):
            resposta = self.client.post("/meus-pedidos/orcamento/ordem-de-servico/assinar/", {"codigo": aprovado.codigo})
        self.assertFalse(resposta["Location"].startswith("/assinar/"))
        from django.contrib.messages import get_messages

        marcas = " ".join(m.extra_tags for m in get_messages(resposta.wsgi_request))
        self.assertIn(f"titulo:{ar.EM_BREVE_OS}", marcas)
        documento.refresh_from_db()
        self.assertEqual(documento.links_gerados, 0)


from .tests_documento_pedido import BasePedido  # noqa: E402


class PedidoDoSiteTests(BasePedido):

    def setUp(self):
        super().setUp()
        sem_assinatura()

    def test_o_gerador_recusa(self):
        from . import documento_pedido

        with self.assertRaises(ar.FaltaAssinatura):
            documento_pedido.gerar_do_pedido(self.pedido_maquina, CPF_DO_CLIENTE)
        self.assertFalse(DocumentoAssinatura.objects.filter(pedido=self.pedido_maquina).exists())

    def test_o_botao_diz_em_breve_e_avisa_a_equipe(self):
        from django.contrib.messages import get_messages

        with mock.patch("sistema_interno.notificacoes.avisar_cliente_esperando_o_contrato") as avisar:
            resposta = self.pedir(self.pedido_maquina)
        self.assertEqual(resposta.status_code, 302)
        self.assertFalse(resposta["Location"].startswith("/assinar/"))
        marcas = " ".join(m.extra_tags for m in get_messages(resposta.wsgi_request))
        self.assertIn(f"titulo:{ar.EM_BREVE_CONTRATO}", marcas)
        self.assertEqual(avisar.call_args.args[0], f"Pedido do site #{self.pedido_maquina.pk}")
        self.assertTrue(avisar.call_args.kwargs["pedido"])
        self.assertFalse(DocumentoAssinatura.objects.filter(pedido=self.pedido_maquina).exists())

    def test_o_que_esperava_com_o_mesmo_cpf_tambem_nao_abre(self):
        cadastrar_assinatura_sintetica()
        self.assertTrue(self.pedir(self.pedido_maquina)["Location"].startswith("/assinar/"))
        documento = DocumentoAssinatura.objects.get(pedido=self.pedido_maquina)
        links = documento.links_gerados
        sem_assinatura()
        resposta = self.pedir(self.pedido_maquina)
        self.assertFalse(resposta["Location"].startswith("/assinar/"))
        documento.refresh_from_db()
        self.assertEqual(documento.links_gerados, links)
        self.assertEqual(documento.situacao, DocumentoAssinatura.Situacao.AGUARDANDO)


# ======================================================================
# 6. OS AVISOS DO PAINEL
# ======================================================================
class AvisosDoPainelTests(TestCase):

    def setUp(self):
        from django.contrib.auth.models import User

        from .permissoes import atribuir_funcoes

        cache.clear()
        sem_assinatura()
        self.pessoas = {}
        for funcao in ("gestao", "vendas", "producao", "financeiro", "ambulante"):
            usuario = User.objects.create_user(f"aviso-{funcao}", password="x")
            atribuir_funcoes(usuario, (funcao,))
            self.pessoas[funcao] = usuario

    def tela(self, funcao, rota="/orcamentos/"):
        self.client.force_login(self.pessoas[funcao])
        resposta = self.client.get(rota, **INTERNO)
        self.assertEqual(resposta.status_code, 200, (funcao, rota))
        return resposta.content.decode()

    def test_a_faixa_no_alto_do_painel(self):
        html = self.tela("gestao")
        self.assertIn("data-faixa-representante", html)
        self.assertIn("Falta a assinatura do representante", html)
        self.assertIn(f'href="{DADOS}"', html.split("data-faixa-representante", 1)[1].split("</section>", 1)[0])
        for funcao in ("vendas", "ambulante"):
            with self.subTest(funcao=funcao):
                faixa = self.tela(funcao).split("data-faixa-representante", 1)[1].split("</section>", 1)[0]
                self.assertIn("Peça à Gestão para cadastrar", faixa)
                self.assertNotIn(DADOS, faixa)
        self.assertIn("data-faixa-representante", self.tela("producao", "/estoque/"))
        # o Financeiro não é avisado em toda tela, só na tela Assinaturas
        self.assertNotIn("data-faixa-representante", self.tela("financeiro", "/financeiro/"))
        self.assertIn("data-faixa-representante", self.tela("financeiro", "/assinaturas/"))
        # cadastrada: some de todo lugar
        cadastrar_assinatura_sintetica()
        self.assertNotIn("data-faixa-representante", self.tela("gestao"))
        self.assertNotIn("data-faixa-representante", self.tela("financeiro", "/assinaturas/"))

    def test_a_faixa_nao_se_repete_na_tela_de_dados_do_contrato(self):
        self.assertNotIn("data-faixa-representante", self.tela("gestao", DADOS))

    def test_o_sino(self):
        from .avisos import coletar

        for funcao in ("gestao", "vendas", "producao"):
            with self.subTest(funcao=funcao):
                aviso = next(a for a in coletar(self.pessoas[funcao]) if a.chave == "assinatura_representante")
                self.assertEqual(aviso.nivel, "critico")
                self.assertEqual(aviso.titulo, "Falta a assinatura do representante")
        gestao = next(a for a in coletar(self.pessoas["gestao"]) if a.chave == "assinatura_representante")
        self.assertEqual(gestao.url, DADOS)
        self.assertEqual(gestao.acao, "Cadastrar")
        cadastrar_assinatura_sintetica()
        self.assertFalse(any(a.chave == "assinatura_representante" for a in coletar(self.pessoas["gestao"])))

    def test_o_css_da_faixa_so_usa_variaveis_do_tema(self):
        css = (RAIZ / "sistema_interno/static/interno/interno_modern.css").read_text(encoding="utf-8")
        secao = css.split("FALTA A ASSINATURA DO REPRESENTANTE (LEIA-ME-V10, seção 174)", 1)[1]
        self.assertIsNone(re.search(r"#[0-9a-fA-F]{3,8}\b", secao))


# ======================================================================
# 7. A PROPOSTA ASSINADA E O ENVIO
# ======================================================================
class PropostaTests(BaseDocumento):

    def setUp(self):
        super().setUp()
        cadastrar_assinatura_sintetica()
        from django.utils import timezone

        self.proposta = self.criar_orcamento(
            pago=False, status=Orcamento.Status.RASCUNHO, cliente=self.cliente_cadastro,
            email_cliente="cliente@exemplo.test",
            validade=timezone.localdate() + timezone.timedelta(days=5),
        )

    def enviar(self, canal, **extra):
        self.client.force_login(self.vendedor)
        return self.client.post("/orcamentos/", {"action": "enviar", "id": self.proposta.pk, "canal": canal, **extra}, **AJAX)

    def test_o_bloco_da_lazer_e_sport_no_fim_da_proposta(self):
        from .models import DadosContrato

        self.assertEqual(self.enviar("preparar").status_code, 200)
        self.proposta.refresh_from_db()
        html = self.client.get(self.proposta.caminho_publico).content.decode()
        dados = DadosContrato.atual()
        bloco = html.split('class="assina-proposta', 1)[1].split("</section>", 1)[0]
        self.assertIn(IMAGEM, bloco)
        self.assertIn(dados.representante_nome, bloco)
        self.assertIn(dados.nome_fantasia.replace("&", "&amp;"), bloco)
        self.assertIn(NOTA, bloco)
        self.assertIn(f'alt="Assinatura de {dados.representante_nome}"', bloco)
        # no fim do documento: depois das condições e antes da decisão do cliente
        self.assertLess(html.index("Dados bancários da empresa"), html.index('class="assina-proposta'))
        self.assertLess(html.index('class="assina-proposta'), html.index('class="decisao'))
        # a prévia do painel também
        previa = self.client.get(f"/orcamentos/{self.proposta.pk}/previa/", **INTERNO).content.decode()
        self.assertIn(IMAGEM, previa)
        self.assertNotIn("previa-falta", previa)
        # a impressão: o bloco não é escondido e não se parte
        css = (RAIZ / "core/static/site/paginas/orcamento_publico.css").read_text(encoding="utf-8")
        impressao = css.split("A PROPOSTA ASSINADA PELA LAZER & SPORT", 1)[1]
        self.assertIn("break-inside:avoid", impressao)
        self.assertNotIn(".assina-proposta{display:none", css.replace(" ", ""))

    def test_a_proposta_ja_enviada_continua_abrindo_sem_assinatura(self):
        self.assertEqual(self.enviar("preparar").status_code, 200)
        self.proposta.refresh_from_db()
        sem_assinatura()
        resposta = self.client.get(self.proposta.caminho_publico)
        self.assertEqual(resposta.status_code, 200)
        html = resposta.content.decode()
        self.assertNotIn('class="assina-proposta', html)
        self.assertNotIn(ar.data_url(png_sintetico()), html)
        self.assertIn("Aprovar proposta", html)                      # o cliente continua respondendo
        previa = self.client.get(f"/orcamentos/{self.proposta.pk}/previa/", **INTERNO).content.decode()
        self.assertIn("previa-falta", previa)
        self.assertIn("esta proposta não pode ser enviada", previa)

    def test_o_envio_novo_e_barrado_em_todo_canal(self):
        sem_assinatura()
        for canal, extra in (
            ("preparar", {}), ("link", {}), ("whatsapp", {"whatsapp": "(11) 97777-6655"}),
            ("email", {"email": "cliente@exemplo.test"}),
        ):
            with self.subTest(canal=canal):
                resposta = self.enviar(canal, **extra)
                self.assertEqual(resposta.status_code, 409, resposta.content[:300])
                corpo = resposta.json()
                self.assertEqual(corpo["titulo"], ar.TITULO_FALTA)
                self.assertIn("Cadastre em Dados do contrato", corpo["msg"])
                self.assertEqual(corpo["acao"]["url"], DADOS)
        self.proposta.refresh_from_db()
        self.assertEqual(self.proposta.status, Orcamento.Status.RASCUNHO)
        self.assertIsNone(self.proposta.enviado_em)
        self.assertFalse(self.proposta.envios.exists())
        # cadastrada: sai
        cadastrar_assinatura_sintetica()
        self.assertEqual(self.enviar("link").status_code, 200)

    def test_a_tela_nao_abre_a_janela_de_envio_sem_assinatura(self):
        sem_assinatura()
        self.client.force_login(self.vendedor)
        html = self.client.get("/orcamentos/", **INTERNO).content.decode()
        self.assertIn("var semRepresentante = true;", html)
        self.assertIn("if (semRepresentante) { janelaSemRepresentante(); return; }", html)
        cadastrar_assinatura_sintetica()
        html = self.client.get("/orcamentos/", **INTERNO).content.decode()
        self.assertIn("var semRepresentante = false;", html)

    def test_o_lembrete_de_validade_espera_a_assinatura(self):
        from . import notificacoes_cliente

        sem_assinatura()
        with mock.patch.object(notificacoes_cliente, "smtp_configurado", return_value=True):
            self.assertFalse(notificacoes_cliente.lembrar_validade(self.proposta))
        self.assertFalse(self.proposta.envios.exists())


# ======================================================================
# 8. A VARREDURA: TODO CAMINHO QUE CRIA DOCUMENTO PASSA PELA EXIGÊNCIA
# ======================================================================
class TodoCaminhoTests(SimpleTestCase):
    """O que impede um caminho novo de gerar documento sem a assinatura."""

    GERADORES = {
        "sistema_interno/documento_assinatura.py": "def gerar(",
        "sistema_interno/documento_servico.py": "def gerar_da_ordem(",
        "sistema_interno/documento_adendo.py": "def gerar_adendo(",
        "sistema_interno/documento_pedido.py": "def gerar_do_pedido(",
    }

    def fontes(self):
        for caminho in sorted(RAIZ.glob("*/**/*.py")):
            relativo = caminho.relative_to(RAIZ).as_posix()
            if "/tests" in relativo or relativo.split("/")[-1].startswith("tests") or "venv" in relativo:
                continue
            if relativo.startswith(("gerador_apk/", "node_modules/")):
                continue
            yield relativo, caminho.read_text(encoding="utf-8", errors="replace")

    def test_so_os_quatro_geradores_criam_documento_e_todos_exigem_antes(self):
        achados = set()
        for relativo, texto in self.fontes():
            if re.search(r"DocumentoAssinatura(\.objects)?\.(create|bulk_create)\(|DocumentoAssinatura\(\s*\w+=", texto):
                achados.add(relativo)
        self.assertEqual(achados, set(self.GERADORES))
        for relativo, inicio in self.GERADORES.items():
            with self.subTest(gerador=relativo):
                texto = (RAIZ / relativo).read_text(encoding="utf-8")
                corpo = texto.split(inicio, 1)[1]
                corpo = corpo.split("\ndef ", 1)[0]
                self.assertIn("exigir(travar=True)", corpo)
                self.assertLess(corpo.index("exigir(travar=True)"), corpo.index("DocumentoAssinatura.objects.create("))

    def test_nenhuma_migracao_nem_comando_gera_documento(self):
        padrao = re.compile(r"gerar_da_ordem|gerar_adendo|gerar_do_pedido|documento_assinatura\.gerar|svc\.gerar\(|DocumentoAssinatura[^\n]*create")
        for relativo, texto in self.fontes():
            if "/migrations/" in relativo or "/management/commands/" in relativo:
                with self.subTest(arquivo=relativo):
                    self.assertIsNone(padrao.search(texto))

    def test_os_que_chamam_os_geradores_sao_os_conhecidos(self):
        """Cada chamada fora dos geradores está aqui, coberta por um teste acima."""
        conhecidos = {
            "core/views_codigo_orcamento.py",            # Meus pedidos: contrato do orçamento e do pedido
            "sistema_interno/edicao_orcamento.py",       # o refazer ao salvar (seção 123)
            "sistema_interno/views_documento_assinatura.py",  # Gerar / Gerar de novo do cartão (e o sino)
            "sistema_interno/views_assinatura_os.py",    # a O.S.
            "sistema_interno/views_adendo.py",           # o adendo
            "sistema_interno/views_funil.py",            # o prazo (seção 123)
        }
        chamada = re.compile(
            r"(svc_doc|svc|documento_assinatura)\.gerar\(|gerar_da_ordem\(|gerar_adendo\(|gerar_do_pedido\("
        )
        achados = set()
        for relativo, texto in self.fontes():
            # o RH tem o PRÓPRIO `termo.gerar` (o termo de exclusividade do
            # colaborador, assinado só por ele): não é documento do cliente
            if relativo in self.GERADORES or relativo.startswith("rh/"):
                continue
            if chamada.search(texto.replace("def gerar_", "")):
                achados.add(relativo)
        self.assertEqual(achados, conhecidos)
