"""A tela Estatísticas e os assuntos da fábrica (LEIA-ME-V10, seção 195).

O que estes testes protegem (dados SINTÉTICOS):

  * a tela mostra a cada função só o que ela já abre: o assunto que não é dela
    não aparece, e o endereço dele volta para a visão geral;
  * o menu tem "Estatísticas" para quem vê algum número, e só para essas funções;
  * VENDAS bate, canal a canal, com a tela "Métricas de venda" (seção 147): se
    a regra do que é venda mudar lá e não aqui, este teste cai;
  * a produção não conta máquina cancelada, e "em que pé está" não mistura as
    entregues com o que ainda está na fábrica.
"""

import re
from datetime import timedelta
from decimal import Decimal

from django.contrib.auth.models import Group, User
from django.core.cache import cache
from django.test import SimpleTestCase, TestCase
from django.utils import timezone

from core import analises, analises_quadros
from core.analises_tipos import tipo as tipo_por_codigo
from core.analises_tipos import tipos

from . import metricas_vendas as mv
from .menu import capacidades_da_funcao, menu_do_usuario
from .models import OrdemServico, UnidadeMontagem
from .permissoes import CRIACAO, FINANCEIRO, PRODUCAO, VENDAS
from .tests_metricas_vendas import BaseMetricas
from .views_estatisticas import GRUPOS

INTERNO = {"HTTP_HOST": "interno.testserver"}
TELA = "/estatisticas/"


class AssuntosTests(SimpleTestCase):
    def test_todo_assunto_do_motor_esta_na_tela_uma_vez(self):
        da_tela = [linha[0] for _, linhas in GRUPOS for linha in linhas]
        self.assertEqual(sorted(da_tela), sorted(tipos()))

    def test_o_menu_leva_a_tela_so_quem_ve_numeros(self):
        def rotas(funcao):
            return [item.rota for grupo in menu_do_usuario(capacidades_da_funcao(funcao)) for _, itens in grupo.telas for item in itens]

        for funcao in ("producao", "criacao", "vendas", "financeiro", "gestao"):
            self.assertIn("estatisticas", rotas(funcao), funcao)
        self.assertNotIn("estatisticas", rotas("ambulante"))


class TelaTests(TestCase):
    def setUp(self):
        cache.clear()

    def entrar(self, nome, funcao=None):
        if funcao is None:
            conta = User.objects.create_superuser(nome, f"{nome}@exemplo.com", "x")
        else:
            conta = User.objects.create_user(nome, f"{nome}@exemplo.com", "x")
            conta.groups.add(Group.objects.get_or_create(name=funcao)[0])
        self.client.force_login(conta)

    def codigos(self, **parametros):
        resposta = self.client.get(TELA, parametros, **INTERNO)
        self.assertEqual(resposta.status_code, 200)
        return {a["codigo"] for g in resposta.context["grupos"] for a in g["assuntos"]}

    def test_cada_funcao_ve_so_os_assuntos_dela(self):
        self.entrar("chefe")
        self.assertEqual(self.codigos(), set(tipos()))
        for nome, funcao, tem, nao_tem in (
            ("vendas", VENDAS, {"cliente"}, {"venda", "producao", "usuario", "brinquedo"}),
            ("fabrica", PRODUCAO, {"producao", "estoque"}, {"venda", "cliente", "brinquedo"}),
            ("criacao", CRIACAO, {"brinquedo", "evento"}, {"venda", "cliente", "producao"}),
            ("financeiro", FINANCEIRO, {"venda", "pedido"}, {"estoque", "usuario", "brinquedo"}),
        ):
            with self.subTest(funcao=nome):
                self.entrar(nome, funcao)
                vistos = self.codigos()
                self.assertTrue(tem <= vistos, vistos)
                self.assertFalse(nao_tem & vistos, vistos)

    def test_o_que_a_tela_mostra_o_endereco_responde(self):
        for nome, funcao in (("vendas", VENDAS), ("fabrica", PRODUCAO), ("criacao", CRIACAO), ("financeiro", FINANCEIRO)):
            self.entrar(nome, funcao)
            for codigo in self.codigos():
                with self.subTest(funcao=nome, assunto=codigo):
                    self.assertEqual(self.client.get(f"/analises/{codigo}/", **INTERNO).status_code, 200)
                    pagina = self.client.get(TELA, {"assunto": codigo}, **INTERNO)
                    self.assertContains(pagina, f'data-lsa-tipo="{codigo}"')
                    self.assertNotContains(pagina, "<select")
                    # e a tela de trabalho que o assunto indica abre para a mesma pessoa
                    tela = self.client.get(pagina.context["assunto"]["tela"], follow=True, **INTERNO)
                    self.assertEqual(tela.status_code, 200)
                    self.assertEqual(tela.request["PATH_INFO"], pagina.context["assunto"]["tela"])

    def test_assunto_que_nao_e_dela_ou_nao_existe_volta_para_o_geral(self):
        self.entrar("vendas", VENDAS)
        for assunto in ("venda", "usuario", "nada", "../x"):
            self.assertRedirects(
                self.client.get(TELA, {"assunto": assunto}, **INTERNO), TELA, fetch_redirect_response=False, msg_prefix=assunto,
            )

    def test_quem_tem_um_assunto_so_cai_direto_nele(self):
        self.entrar("vendas", VENDAS)
        pagina = self.client.get(TELA, **INTERNO)
        self.assertContains(pagina, 'data-lsa-tipo="cliente"')
        self.assertNotContains(pagina, "Tudo em paralelo")
        self.entrar("chefe")
        self.assertContains(self.client.get(TELA, **INTERNO), "Tudo em paralelo")

    def test_o_palco_abre_a_tela_na_cor_da_area(self):
        """Seção 196: um h1 só, o palco no topo, e cada assunto na cor da área dele."""
        self.entrar("chefe")
        geral = self.client.get(TELA, **INTERNO)
        html = geral.content.decode()
        self.assertEqual((html.count("<h1"), html.count("data-lsa-palco>")), (1, 1))
        self.assertIn("lsa-palco is-tudo", html)
        # a grade se arruma pelo número de cartões da área, e o primeiro de cada área vai pintado
        numeros = [len(g["assuntos"]) for g in geral.context["grupos"]]
        self.assertEqual([int(n) for n in re.findall(r'data-lsa-n="(\d+)"', html)], numeros)
        self.assertEqual(len(re.findall(r'class="lsa-tudo-item lsa-tom-\w+ lsa-cheio"', html)), len(numeros))
        for codigo, tom in (("venda", "acento"), ("producao", "info"), ("brinquedo", "magenta"), ("jogo", "violet")):
            with self.subTest(assunto=codigo):
                self.assertRegex(html, rf'lsa-tudo-item lsa-tom-{tom}[^>]*\?assunto={codigo}"')
                dele = self.client.get(TELA, {"assunto": codigo}, **INTERNO).content.decode()
                self.assertEqual((dele.count("<h1"), dele.count("data-lsa-palco>")), (1, 1))
                self.assertIn(f'class="lsa is-solta lsa-tom-{tom}" data-lsa-painel', dele)

    def test_nas_telas_de_gestao_o_painel_segue_sem_palco(self):
        self.entrar("chefe")
        html = self.client.get("/site/brinquedos/", **INTERNO).content.decode()
        self.assertIn('class="lsa lsa-tom-magenta" data-lsa-painel', html)
        self.assertIn("data-lsa-recolher", html)
        self.assertNotIn("data-lsa-palco>", html)

    def test_sem_entrar_nao_abre(self):
        self.assertEqual(self.client.get(TELA, **INTERNO).status_code, 302)


class VendasIguaisTests(BaseMetricas):
    """O mesmo dinheiro nas duas telas."""

    def setUp(self):
        super().setUp()
        cache.clear()

    def numeros(self):
        dados = analises.calcular(tipo_por_codigo("venda"), analises.janela("trimestre"), usar_cache=False)
        return {m["codigo"]: Decimal(str(m["total"] or 0)) for m in dados["metricas"]}

    def test_canal_a_canal(self):
        pago = self.orcamento_pago("8000.00")
        self.orcamento_pago("4000.00", pagar="1000.00")                       # pagou só uma parte: não é venda
        self.ordem_paga("300.00")
        self.ordem_paga("250.00", orcamento=pago)                             # já está na venda do orçamento
        self.ordem_paga("900.00", pagar="100.00")
        cancelada = self.ordem_paga("700.00")
        OrdemServico.objects.filter(pk=cancelada.pk).update(status=OrdemServico.Status.CANCELADA)
        type(self.pedido_peca).objects.filter(pk=self.pedido_peca.pk).update(status="cancelado")

        oficial = mv.apurar("90")
        canais = {c.chave: c for c in oficial["canais"]}
        daqui = self.numeros()
        self.assertEqual(daqui["valor_site"], canais["site"].valor)
        self.assertEqual(daqui["valor_orcamento"], canais["orcamento"].valor)
        self.assertEqual(daqui["valor_servicos"], canais["servicos"].valor)
        self.assertEqual(daqui["valor"], oficial["valor"])
        self.assertEqual(daqui["vendas"], oficial["quantidade"])
        self.assertEqual(daqui["valor"], Decimal("13300.00"))                 # 5000 + 8000 + 300: nada em dobro

    def test_o_quadro_dos_canais_soma_o_mesmo(self):
        self.orcamento_pago("8000.00")
        self.ordem_paga("300.00")
        quadros = analises_quadros.montar(tipo_por_codigo("venda"), analises.janela("trimestre"), usar_cache=False)
        self.assertFalse(quadros["incompleto"])
        canais = next(q for q in quadros["quadros"] if q["codigo"] == "canais")
        self.assertEqual(Decimal(str(canais["total"])), mv.apurar("90")["valor"])


class ProducaoTests(BaseMetricas):
    def test_cancelada_fica_de_fora_e_entregue_nao_esconde_a_fila(self):
        cache.clear()
        unidade = UnidadeMontagem.objects.order_by("pk").first()
        self.assertIsNotNone(unidade, "o pedido pago com máquina põe a máquina na lista de montagem")
        Situacao = UnidadeMontagem.Situacao
        UnidadeMontagem.objects.all().update(situacao=Situacao.ENTREGUE)
        agora = timezone.now()
        for numero, situacao in enumerate((Situacao.FILA, Situacao.FILA, Situacao.PRODUCAO, Situacao.CANCELADA), start=10):
            UnidadeMontagem.objects.create(
                producao=unidade.producao, nome="Máquina Inventada", numero=numero, situacao=situacao,
                chegada=agora - timedelta(days=2), previsao_ate=(agora - timedelta(days=1)).date(),
            )
        tipo = tipo_por_codigo("producao")
        dados = analises.calcular(tipo, analises.janela("semana"), usar_cache=False)
        self.assertGreaterEqual(next(m["total"] for m in dados["metricas"] if m["codigo"] == "chegaram"), 3)
        quadros = {q["codigo"]: q for q in analises_quadros.montar(tipo, analises.janela("semana"), usar_cache=False)["quadros"]}
        self.assertEqual([(i["rotulo"], i["valor"]) for i in quadros["situacao"]["itens"]], [("Na fila", 2), ("Em produção", 1)])
        fila = next(q for q in quadros.values() if q["titulo"] == "A fila está em dia?")
        self.assertEqual([(i["rotulo"], i["valor"], i["estado"]) for i in fila["itens"]], [("Passou da previsão", 3, "ruim")])
