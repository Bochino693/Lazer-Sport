"""Toda tela do painel abre -- e nenhuma abre com erro.

É o teste mais chato de escrever e o que mais paga. Um `import` que some,
um campo renomeado, uma propriedade que virou consulta: nada disso aparece
na tela que se estava mexendo, e sim numa outra, semanas depois, quando
alguém do escritório clica no menu e leva um 500.

A varredura sai da própria lista de rotas (`sistema_interno.urls`). Isso
importa: rota nova entra no teste sozinha, sem ninguém lembrar de
adicioná-la aqui. Uma tela que não pode ser aberta por GET declara-se
abaixo, com o motivo escrito.
"""

import re
from datetime import timedelta
from decimal import Decimal

from django.contrib.auth.models import User
from django.test import TestCase, override_settings
from django.utils import timezone

from . import urls as rotas_internas
from .models import (
    Cliente,
    ItemOrcamento,
    Orcamento,
    OrdemProducao,
    OrdemServico,
    ProdutoInterno,
)


# Rotas que existem para receber POST ou parâmetro, e não para serem
# abertas. Cada uma diz por quê -- a lista não é lugar de esconder tela
# quebrada.
SO_POST = {
    "lembrar_cliente": "atalho da fila de urgências; envia lembrete",
    "categoria_new": "cria categoria a partir do modal",
    "tag_new": "cria tag a partir do modal",
    "banner_delete": "exclusão, nunca por link",
    "campanha_criar": "cria campanha",
    "campanha_whatsapp": "registra o disparo de WhatsApp",
    "atualizar_etapa_producao": "avança etapa da ordem",
    "logout_inner": "encerra a sessão",
    "documento_assinatura_link": "gera um link de 24 horas e conta no documento",
    "assinatura_os_link": "o link de 24 horas da ordem de serviço (tests_documento_os.py)",
    # o adendo de um documento assinado (seção 172, tests_adendo_assinado.py)
    "adendo_gerar": "gera o adendo de um documento assinado",
    "adendo_link": "o link de 24 horas do adendo",
    "prazo_producao": "grava o prazo de produção (tests_funil_vendas.py)",
    "andamento_pedido": "muda a situação do pedido e acerta a venda",
    "envio_pedido": "grava a transportadora e o rastreio (core/tests_fases_do_pedido.py)",
    # RH (rh/tests_*.py exercitam cada uma de verdade)
    "rh_documento_enviar": "guarda um documento do colaborador",
    "rh_documento_remover": "remove um documento, nunca por link",
    "rh_ponto_marcar": "bate o ponto",
    "rh_ajuste_pedir": "pede um ajuste de ponto",
    "rh_ajuste_decidir": "aprova ou recusa um ajuste",
    "rh_tarefa_situacao": "muda a situação de uma tarefa",
    "rh_tarefa_editar": "salva ou exclui uma tarefa",
    "rh_termo_todos": "envia o termo para todos assinarem",
    # o cartão de ponto do relógio (rh/tests_importacao_ponto.py)
    "rh_cartao_enviar": "recebe o PDF do cartão de ponto",
    "rh_cartao_importar": "lança no ponto as marcações de um cartão",
    "rh_cartao_importar_todos": "lança no ponto os cartões prontos de um arquivo",
    "rh_cartao_cadastrar": "cria a ficha com os dados do cartão e importa",
    "rh_cartao_descartar": "descarta um arquivo ainda não importado",
    # os objetos 3D que a IA desenha (seção 200, tests_objetos_da_ia.py)
    "arquiteto_fila_3d": "entrega e guarda o próximo objeto 3D que a IA desenha",
}
EXIGEM_PARAMETRO = {
    "campanha_ofertas": "precisa do cliente escolhido",
    "campanha_preparar": "precisa da oferta escolhida",
    "consultar_cep_inner": "precisa do CEP",
    "analises_comparar_json": "precisa dos itens a comparar (core/tests_quadros.py compara de verdade)",
}
# Rotas que abrem um registro que precisa existir: com um id inventado, 404.
SO_DE_UM_REGISTRO = {
    # o adendo precisa existir (tests_adendo_assinado.py abre um de verdade)
    "adendo_inner": "a tela de um adendo",
    "adendo_estado": "o estado de um adendo",
    "adendo_via": "a via de um adendo",
    "campanha_detalhe": "token inventado",
    "jogo_gerar_apk": "gera o APK de um jogo cadastrado (core/tests_jogos_apk_gerar.py testa com um de verdade)",
    "jogo_gerar_exe": "gera o .exe de um jogo cadastrado (core/tests_jogos_exe_gerar.py testa com um de verdade)",
    "pedido_projeto_3d": "a ficha de um pedido antigo do site (core/tests_projeto3d.py abre um de verdade)",
    # o Arquiteto 3D: o projeto, a imagem e a revisão precisam existir (tests_arquiteto.py abre de verdade)
    "arquiteto_projeto": "um projeto do Arquiteto 3D",
    "arquiteto_capa": "a capa de um projeto",
    "arquiteto_arquivo": "uma imagem de um projeto",
    "arquiteto_pdf": "o PDF de uma revisão aprovada",
    "arquiteto_opcao_foto": "a foto de uma opção guardada para o cliente (tests_arquiteto_opcoes.py abre de verdade)",
    "arquiteto_guardado": "o .glb ou a miniatura de um objeto que ficou de um projeto (tests_objetos_da_ia.py abre de verdade)",
    "projeto_producao": "uma revisão aprovada",
    # as fichas e as análises sob demanda: o tipo e o id precisam existir
    # (core/tests_analises.py abre cada tipo de verdade)
    "detalhe_json": "a ficha de um objeto cadastrado",
    "detalhe_atividade_json": "a atividade de um objeto cadastrado",
    # as etiquetas por máquina: o tipo (pedido, orçamento, venda) e o número
    # precisam existir (tests_funil_vendas.py imprime de verdade)
    "etiquetas_maquinas": "um pedido, orçamento ou venda cadastrado",
    "etiquetas_maquinas_imprimir": "um pedido, orçamento ou venda cadastrado",
    # a nota fiscal de entrada e o arquivo dela (tests_nota_entrada.py abre de verdade)
    "nota_entrada": "uma nota fiscal de entrada lida",
    "nota_entrada_arquivo": "o arquivo de uma nota guardada",
    # a folha de um aviso: a chave precisa ser de um aviso com conserto
    # (tests_resolver_avisos.py abre cada uma de verdade)
    "resolver_aviso": "a chave de um aviso que tem folha",
    # RH: a ficha, o documento, o comprovante, o espelho e o termo de um
    # colaborador que precisa existir (rh/tests_*.py abrem de verdade); o
    # link do termo é um token de 10 minutos.
    "rh_ficha": "a ficha de um colaborador cadastrado",
    "rh_colaborador_editar": "a ficha de um colaborador cadastrado",
    "rh_ficha_imprimir": "a ficha de um colaborador cadastrado",
    "rh_documento_arquivo": "um documento guardado",
    "rh_comprovante": "uma marcação de ponto",
    "rh_espelho": "o espelho de um colaborador cadastrado",
    "rh_espelho_imprimir": "o espelho de um colaborador cadastrado",
    "rh_termo": "o termo de um colaborador cadastrado",
    "rh_termo_via": "um termo gerado",
    "rh_termo_publico": "token de 10 minutos inventado",
    "rh_cartao_arquivo": "o PDF original de um cartão de ponto recebido",
    "midia_no_banco": "um arquivo guardado no banco (seção 130)",
    "assinatura_pedido_via": "o contrato de um pedido do site (tests_documento_pedido.py abre um de verdade)",
}


@override_settings(ALLOWED_HOSTS=["interno.testserver", "testserver"])
class TodasAsTelasAbremTests(TestCase):

    @classmethod
    def setUpTestData(cls):
        cls.chefe = User.objects.create_superuser(
            username="chefe-varredura", password="x", email="c@example.com",
        )
        cls.cliente_cadastrado = Cliente.objects.create(
            nome_cliente="Buffet Alegria", telefone="(11) 97777-6655",
        )
        cls.orcamento = Orcamento.objects.create(
            nome_cliente="Buffet Alegria", email_cliente="c@example.com",
            cliente=cls.cliente_cadastrado,
            validade=timezone.localdate() + timedelta(days=5),
            responsavel=cls.chefe,
        )
        ItemOrcamento.objects.create(
            orcamento=cls.orcamento, descricao="Cama elástica",
            quantidade=1, valor_unitario=Decimal("500.00"),
        )
        cls.ordem = OrdemServico.objects.create(
            nome_cliente="Buffet Alegria", cliente=cls.cliente_cadastrado,
            equipamento="Tobogã",
        )
        cls.producao = OrdemProducao.objects.create(
            produto=ProdutoInterno.objects.create(nome="Cama elástica 3m"),
            quantidade=1,
        )

    def setUp(self):
        self.client.force_login(self.chefe)

    def valor_do_parametro(self, nome_rota, parametro):
        if parametro == "tipo" and nome_rota.startswith("analises_"):
            return "brinquedo"
        if parametro == "pk":
            return {
                "orcamento_previa_inner": self.orcamento.pk,
                "documento_assinatura_inner": self.orcamento.pk,
                "documento_assinatura_estado": self.orcamento.pk,
                "documento_assinatura_via": self.orcamento.pk,
                "ordem_servico_previa_inner": self.ordem.pk,
                "dossie_cliente": self.cliente_cadastrado.pk,
                "producao_ordem_detalhe": self.producao.pk,
                "atualizar_etapa_producao": self.producao.pk,
            }.get(nome_rota, 1)
        if parametro.endswith("token"):
            return "00000000-0000-0000-0000-000000000000"
        return 1

    def caminho(self, rota):
        padrao = str(rota.pattern)
        return "/" + re.sub(
            r"<(?:\w+:)?(\w+)>",
            lambda achado: str(self.valor_do_parametro(rota.name, achado.group(1))),
            padrao,
        )

    def test_nenhuma_rota_do_painel_responde_com_erro(self):
        problemas = []

        for rota in rotas_internas.urlpatterns:
            nome = rota.name
            if nome in SO_POST:
                continue

            caminho = self.caminho(rota)
            try:
                resposta = self.client.get(caminho, HTTP_HOST="interno.testserver")
                codigo = resposta.status_code
            except Exception as erro:  # noqa: BLE001
                problemas.append(
                    "%s (%s): explodiu -- %s: %s"
                    % (nome, caminho, type(erro).__name__, erro)
                )
                continue

            # 400 é resposta correta de quem foi aberto sem o parâmetro que
            # a tela sempre manda; 404, de um token inventado.
            esperados = {200, 302}
            if nome in EXIGEM_PARAMETRO:
                esperados.add(400)
            if nome in SO_DE_UM_REGISTRO:
                esperados.add(404)

            if codigo not in esperados:
                problemas.append("%s (%s): HTTP %s" % (nome, caminho, codigo))

        self.assertEqual(
            problemas, [],
            "Estas telas do painel não abrem:\n  " + "\n  ".join(problemas),
        )

    def test_as_rotas_de_post_recusam_o_GET_em_vez_de_explodir(self):
        """405 é a resposta certa; 500 seria a errada."""
        for rota in rotas_internas.urlpatterns:
            if rota.name not in SO_POST:
                continue
            with self.subTest(rota=rota.name, motivo=SO_POST[rota.name]):
                resposta = self.client.get(
                    self.caminho(rota), HTTP_HOST="interno.testserver",
                )
                self.assertIn(resposta.status_code, (302, 400, 403, 404, 405))
