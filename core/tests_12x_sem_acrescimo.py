"""O 12x sem juros, sem acréscimo do cartão, por objeto (LEIA-ME seção 185).

O pedido do dono, para os simuladores Kids (Moto, Carro, Lancha e Avião, R$
5.990,00, e as promoções deles): "Liberar 12x sem juros" -- como dizem as artes
de lançamento: "em até 12x sem juros no cartão" = 12x de R$ 499,17. O resto do
site não muda: cartão + 12%, em até 10x, sem juros até as vezes do objeto.
"""

import json
import pickle
import re
from decimal import Decimal
from types import SimpleNamespace
from unittest.mock import patch

from django.contrib.auth.models import User
from django.contrib.contenttypes.models import ContentType
from django.core.cache import cache
from django.template import Context, Template
from django.test import RequestFactory, SimpleTestCase, TestCase, override_settings

from . import checkout
from .models import Brinquedos, Carrinho, ItemCarrinho, Pedido, PecasReposicao, Promocoes
from .parcelas_texto import (
    Vezes, condicao_em_6x, ler_sem_acrescimo, ler_sem_juros, normalizar_sem_juros,
    opcoes_de_parcelas, resumo_do_cartao, sem_juros_do_objeto, total_no_cartao,
)
from .tests import carrinho_mock, pedido_mock, usuario_mock

INTERNO = {"HTTP_HOST": "interno.testserver"}
AJAX = {**INTERNO, "HTTP_X_REQUESTED_WITH": "XMLHttpRequest"}
SIMULADOR = Decimal("5990.00")


class RegraDoDozeSemAcrescimoTests(SimpleTestCase):
    def test_12x_sem_acrescimo_e_o_preco_do_pix_em_12_parcelas(self):
        r = resumo_do_cartao(SIMULADOR, Vezes(12, sem_acrescimo=True))
        self.assertEqual(r["cartao"], Decimal("5990.00"))
        self.assertTrue(r["sem_acrescimo"])
        self.assertEqual((r["vezes"], r["parcela"]), (12, Decimal("499.17")))
        self.assertEqual(r["vezes_com_juros"], 0)  # nada com juros: vai até 12x sem
        opcoes = opcoes_de_parcelas([(SIMULADOR, Vezes(12, True))])
        self.assertEqual([o["parcelas"] for o in opcoes], list(range(1, 13)))
        self.assertTrue(all(o["sem_juros"] and o["total"] == SIMULADOR for o in opcoes))

    def test_a_regra_tambem_pode_vir_dita(self):
        self.assertEqual(resumo_do_cartao(SIMULADOR, 12, sem_acrescimo=True)["cartao"], SIMULADOR)
        self.assertEqual(total_no_cartao([(SIMULADOR, 12, True)], 12), SIMULADOR)

    def test_12x_com_acrescimo_continua_com_os_12_por_cento(self):
        r = resumo_do_cartao(SIMULADOR, 12)
        self.assertEqual((r["cartao"], r["vezes"], r["parcela"]), (Decimal("6708.80"), 12, Decimal("559.07")))

    def test_o_padrao_nao_mudou(self):
        """Sem o painel mexer: + 12%, sem juros até 6x (brinquedo) ou 10x (promoção), no máximo 10x."""
        r = resumo_do_cartao(SIMULADOR, 6)
        self.assertEqual((r["cartao"], r["vezes"], r["vezes_com_juros"]), (Decimal("6708.80"), 6, 10))
        self.assertFalse(r["sem_acrescimo"])
        r = resumo_do_cartao(SIMULADOR, 10)
        self.assertEqual((r["cartao"], r["vezes"], r["parcela"]), (Decimal("6708.80"), 10, Decimal("670.88")))
        self.assertEqual(len(opcoes_de_parcelas([(SIMULADOR, 10)])), 10)
        # o objeto sem o campo novo (um pedido antigo, um SimpleNamespace) é o de sempre
        objeto = SimpleNamespace(_meta=SimpleNamespace(model_name="brinquedos"), parcelas_sem_juros=None)
        self.assertEqual(sem_juros_do_objeto(objeto), 6)
        self.assertFalse(sem_juros_do_objeto(objeto).sem_acrescimo)

    def test_limites(self):
        self.assertEqual(ler_sem_juros("12"), 12)
        self.assertEqual(ler_sem_juros("11x"), 11)
        for ruim in ("13", "0", "-1", "doze"):
            with self.assertRaises(ValueError):
                ler_sem_juros(ruim)
        self.assertEqual(normalizar_sem_juros(30), 12)
        self.assertTrue(ler_sem_acrescimo("on"))
        self.assertTrue(ler_sem_acrescimo("1"))
        self.assertFalse(ler_sem_acrescimo(None))
        self.assertFalse(ler_sem_acrescimo(""))

    def test_as_vezes_guardam_a_regra_no_cache(self):
        """A página do produto vai para o cache: a regra tem de voltar com as vezes."""
        vezes = pickle.loads(pickle.dumps(Vezes(12, True)))
        self.assertEqual(vezes, 12)
        self.assertTrue(vezes.sem_acrescimo)
        self.assertEqual(f"{vezes}x", "12x")

    def test_pedido_misto_cada_parte_com_a_sua_regra(self):
        """Um simulador (12x sem acréscimo) + uma peça de R$ 1.000 (6x, + 12%)."""
        partes = [(SIMULADOR, Vezes(12, True)), (Decimal("1000.00"), 6)]
        opcoes = {o["parcelas"]: o for o in opcoes_de_parcelas(partes)}
        # o pedido vai até 12x (o maior permitido entre as partes)
        self.assertEqual(max(opcoes), 12)
        # à vista: o simulador pelo Pix + a peça com os 12%
        self.assertEqual(opcoes[1]["total"], Decimal("7110.00"))
        self.assertTrue(opcoes[6]["sem_juros"])
        self.assertEqual(opcoes[6]["total"], Decimal("7110.00"))
        # de 7x em diante, só a parte da peça paga juros (Price sobre R$ 1.120)
        self.assertFalse(opcoes[7]["sem_juros"])
        self.assertEqual(opcoes[7]["total"], SIMULADOR + total_no_cartao([(Decimal("1000.00"), 6)], 7))
        self.assertEqual(opcoes[12]["total"], SIMULADOR + total_no_cartao([(Decimal("1000.00"), 6)], 12))
        self.assertEqual(checkout.sem_juros_ate(list(opcoes.values())), 6)

    def test_pedido_misto_com_uma_promocao_de_10x(self):
        """A promoção (10x, + 12%) passa a pagar juros só em 11x e 12x."""
        partes = [(SIMULADOR, Vezes(12, True)), (Decimal("1000.00"), 10)]
        opcoes = {o["parcelas"]: o for o in opcoes_de_parcelas(partes)}
        self.assertTrue(opcoes[10]["sem_juros"])
        self.assertEqual(opcoes[10]["total"], Decimal("7110.00"))
        self.assertFalse(opcoes[11]["sem_juros"])
        self.assertGreater(opcoes[12]["total"], opcoes[11]["total"])

    def test_condicoes_da_promocao_dizem_12x(self):
        self.assertEqual(
            condicao_em_6x("Em até 12x sem juros no cartão", SIMULADOR, Vezes(12, True)),
            "Em até 12x de R$ 499,17 sem juros no cartão",
        )
        # a mesma frase numa promoção comum continua virando a regra de sempre
        self.assertEqual(
            condicao_em_6x("Em até 12x sem juros no cartão", SIMULADOR),
            "Em até 10x de R$ 670,88 sem juros no cartão",
        )


class BlocoDePrecoSemAcrescimoTests(SimpleTestCase):
    def render(self, trecho, **ctx):
        html = Template("{% load precos %}" + trecho).render(Context(ctx))
        return re.sub(r"\s+", " ", re.sub(r"<[^>]+>", " ", html)).strip()

    def test_card_do_simulador(self):
        texto = self.render("{% preco_pix_cartao v sem_juros=s %}", v=SIMULADOR, s=Vezes(12, True))
        self.assertIn("R$ 5.990,00", texto)
        self.assertIn("ou em até 12x de R$ 499,17 sem juros no cartão", texto)
        self.assertIn("Mesmo preço no Pix e no cartão", texto)
        self.assertNotIn("6.708,80", texto)
        self.assertNotIn("670,88", texto)
        self.assertNotIn("com juros", texto)
        self.assertNotIn("%", texto)  # nenhum desconto de mentira

    def test_promocao_com_o_de(self):
        texto = self.render(
            "{% preco_pix_cartao v de=d sem_juros=s %}", v=SIMULADOR, d=Decimal("6990"), s=Vezes(12, True),
        )
        self.assertIn("R$ 6.990,00", texto)  # o "de", riscado
        self.assertIn("ou em até 12x de R$ 499,17 sem juros no cartão", texto)
        self.assertNotIn("Mesmo preço", texto)

    def test_sem_acrescimo_dito_na_tag(self):
        texto = self.render("{% preco_pix_cartao v sem_juros=12 sem_acrescimo=True %}", v=SIMULADOR)
        self.assertIn("ou em até 12x de R$ 499,17 sem juros no cartão", texto)

    def test_o_card_comum_continua_igual(self):
        texto = self.render("{% preco_pix_cartao v %}", v=SIMULADOR)
        self.assertIn("R$ 6.708,80 no cartão", texto)
        self.assertIn("em até 6x de R$ 1.118,13 sem juros", texto)
        self.assertNotIn("Mesmo preço", texto)


@override_settings(ALLOWED_HOSTS=["interno.testserver", "testserver"])
class PainelELojaTests(TestCase):
    """Pelo PAINEL (o POST da tela interna), conferindo a LOJA pública."""

    def setUp(self):
        cache.clear()
        self.equipe = User.objects.create_superuser("equipe", "equipe@exemplo.com", "x")
        self.brinquedo = Brinquedos.objects.create(
            nome_brinquedo="Moto Kids", descricao="Simulador de moto",
            imagem_brinquedo="brinquedos/moto.jpg", avaliacao=Decimal("5"),
            valor_brinquedo=SIMULADOR, exibir_na_loja=True,
        )

    def tearDown(self):
        cache.clear()

    def painel(self, rota, dados, **cabecalhos):
        self.client.force_login(self.equipe)
        resposta = self.client.post(rota, dados, **(cabecalhos or INTERNO))
        self.client.logout()
        return resposta

    def card_na_loja(self, nome):
        html = self.client.get("/loja/").content.decode()
        for card in html.split('<article class="loja-card"')[1:]:
            if nome in card:
                bloco = card.split('class="ls-preco', 1)[1].split("</div>", 1)[0]
                return re.sub(r"\s+", " ", re.sub(r"<[^>]+>", " ", bloco)).strip()
        self.fail(f"{nome} não apareceu na loja")

    def salvar_brinquedo(self, **extra):
        dados = {
            "action": "save", "id": self.brinquedo.pk, "nome_brinquedo": "Moto Kids",
            "descricao": "Simulador de moto", "valor_brinquedo": "5990", "exibir_na_loja": "on",
            "voltz": "220V", "parcelas_sem_juros": "12", "cartao_sem_acrescimo": "1",
        }
        dados.update(extra)
        return self.painel("/site/brinquedos/", {k: v for k, v in dados.items() if v is not None}, **AJAX)

    def test_brinquedo_em_12x_sem_acrescimo_pelo_painel(self):
        self.assertIn("6.708,80", self.card_na_loja("Moto Kids"))
        self.assertLess(self.salvar_brinquedo().status_code, 400)
        self.brinquedo.refresh_from_db()
        self.assertEqual(self.brinquedo.parcelas_sem_juros, 12)
        self.assertTrue(self.brinquedo.cartao_sem_acrescimo)
        texto = self.card_na_loja("Moto Kids")
        self.assertIn("R$ 5.990,00", texto)
        self.assertIn("ou em até 12x de R$ 499,17 sem juros no cartão", texto)
        self.assertNotIn("6.708,80", texto)
        # a página do produto também
        pagina = self.client.get(f"/brinquedo/{self.brinquedo.pk}/").content.decode()
        pagina = re.sub(r"\s+", " ", re.sub(r"<[^>]+>", " ", pagina))
        self.assertIn("ou em até 12x de R$ 499,17 sem juros no cartão", pagina)

    def test_13x_e_recusado_e_nada_muda(self):
        resposta = self.salvar_brinquedo(parcelas_sem_juros="13")
        self.assertGreaterEqual(resposta.status_code, 400)
        self.assertIn("1 a 12", resposta.content.decode())
        self.brinquedo.refresh_from_db()
        self.assertIsNone(self.brinquedo.parcelas_sem_juros)
        self.assertFalse(self.brinquedo.cartao_sem_acrescimo)

    def test_desligar_a_chave_volta_os_12_por_cento(self):
        self.salvar_brinquedo()
        self.salvar_brinquedo(cartao_sem_acrescimo=None)  # a caixa desmarcada não vai no POST
        self.brinquedo.refresh_from_db()
        self.assertEqual(self.brinquedo.parcelas_sem_juros, 12)
        self.assertFalse(self.brinquedo.cartao_sem_acrescimo)
        texto = self.card_na_loja("Moto Kids")
        self.assertIn("R$ 6.708,80", texto)
        self.assertIn("em até 12x de R$ 559,07 sem juros", texto)

    def test_promocao_em_12x_sem_acrescimo(self):
        self.painel("/site/promocoes/", {
            "acao": "criar", "descricao": "Lançamento Moto Kids", "brinquedos": [str(self.brinquedo.pk)],
            "preco_promocao": "5.990,00", "ativo": "on", "parcelas_sem_juros": "12",
            "cartao_sem_acrescimo": "on", "condicoes": "Em até 12x sem juros no cartão\nFrete por conta do cliente",
        })
        promo = Promocoes.objects.get()
        self.assertEqual((promo.parcelas_sem_juros, promo.cartao_sem_acrescimo), (12, True))
        self.assertEqual(promo.lista_condicoes, ["Em até 12x de R$ 499,17 sem juros no cartão",
                                                 "Frete por conta do cliente"])
        self.assertIn("ou em até 12x de R$ 499,17 sem juros no cartão", self.card_na_loja("Lançamento Moto Kids"))
        pagina = self.client.get(f"/promocao/{promo.pk}").content.decode()
        self.assertNotIn("670,88", pagina)
        self.assertIn("499,17", pagina)

    def test_promocao_com_13x_nao_salva(self):
        self.painel("/site/promocoes/", {
            "acao": "criar", "descricao": "Errada", "brinquedos": [str(self.brinquedo.pk)],
            "preco_promocao": "5.990,00", "ativo": "on", "parcelas_sem_juros": "13",
        })
        self.assertFalse(Promocoes.objects.exists())

    def test_peca_com_a_chave(self):
        from .models import CategoriaPeca
        categoria = CategoriaPeca.objects.create(nome_categoria_peca="Simuladores")
        self.painel("/site/pecas/", {
            "action": "save", "resposta": "json", "nome": "Guidão do simulador",
            "descricao_peca": "Guidão", "preco_venda": "120,00", "categorias": [categoria.pk],
            "ativo": "1", "parcelas_sem_juros": "12", "cartao_sem_acrescimo": "on",
        })
        peca = PecasReposicao.objects.get(nome="Guidão do simulador")
        self.assertEqual((peca.parcelas_sem_juros, peca.cartao_sem_acrescimo), (12, True))
        self.assertIn("ou em até 12x de R$ 10,00 sem juros no cartão", self.card_na_loja("Guidão do simulador"))

    def test_o_formulario_tem_a_chave_e_os_12x(self):
        self.client.force_login(self.equipe)
        for rota in ("/site/brinquedos/", "/site/promocoes/", "/site/pecas/", "/site/combos/"):
            html = self.client.get(rota, **INTERNO).content.decode()
            self.assertIn('name="cartao_sem_acrescimo"', html, rota)
            self.assertIn('value="12"', html, rota)
            self.assertIn("assume a taxa do cartão", html, rota)


@override_settings(MP_ACCESS_TOKEN="APP_USR-teste", ALLOWED_HOSTS=["testserver"])
class CarrinhoEPedidoTests(TestCase):
    def setUp(self):
        cache.clear()
        self.user = User.objects.create_user("cliente12x", "cliente12x@exemplo.com", "Senha#12345")
        perfil = self.user.perfil
        perfil.telefone = "(11)91234-5678"
        perfil.save(update_fields=["telefone"])
        self.carrinho = Carrinho.objects.create(cliente=perfil, cpf_cnpj="191.191.191-00")
        self.simulador = Brinquedos.objects.create(
            nome_brinquedo="Avião Kids", descricao="x", avaliacao=Decimal("5"), valor_brinquedo=SIMULADOR,
            exibir_na_loja=True, parcelas_sem_juros=12, cartao_sem_acrescimo=True,
        )
        ItemCarrinho.objects.create(
            carrinho=self.carrinho, content_type=ContentType.objects.get_for_model(Brinquedos),
            object_id=self.simulador.pk, quantidade=1,
        )
        self.client.force_login(self.user)

    def tearDown(self):
        cache.clear()

    def test_o_carrinho_manda_a_regra_para_a_tela(self):
        resposta = self.client.get("/carrinho/")
        self.assertEqual(resposta.status_code, 200)
        self.assertEqual(Decimal(resposta.context["acrescimo_cartao"]), Decimal("0"))
        self.assertEqual(resposta.context["sem_juros_carrinho"], 12)
        self.assertEqual(resposta.context["maximo_carrinho"], 12)

    def test_o_pedido_guarda_a_regra_e_vai_ate_12x_pelo_preco_do_pix(self):
        pedido, _ = checkout.reservar_pedido(self.carrinho, usuario=self.user)
        linha = pedido.itens.get()
        self.assertEqual((linha.parcelas_sem_juros, linha.cartao_sem_acrescimo), (12, True))
        opcoes = checkout.opcoes_do_pedido(pedido)
        self.assertEqual(opcoes[-1]["parcelas"], 12)
        self.assertEqual(opcoes[-1]["total"], SIMULADOR)
        self.assertTrue(opcoes[-1]["sem_juros"])
        pagamento = {
            "id": "778", "status": "approved", "payment_type_id": "credit_card", "installments": 12,
            "transaction_amount": 5990.00, "external_reference": checkout.referencia_do_pedido(pedido),
            "metadata": {"cart_fingerprint": pedido.mp_fingerprint},
        }
        self.assertTrue(checkout.pagamento_confere_com_pedido(pagamento, pedido))
        pagamento["transaction_amount"] = 6708.80  # o cartão de antes (+ 12%) não confere
        self.assertFalse(checkout.pagamento_confere_com_pedido(pagamento, pedido))
        # mudar o produto depois não muda o pedido já reservado
        Brinquedos.objects.filter(pk=self.simulador.pk).update(cartao_sem_acrescimo=False)
        self.assertTrue(Pedido.objects.get(pk=pedido.pk).itens.get().sem_juros_no_cartao.sem_acrescimo)

    def test_a_tela_de_pagamento_oferece_ate_12x(self):
        resposta = self.client.get(f"/pagamento/{self.carrinho.pk}/")
        self.assertEqual(resposta.status_code, 200)
        self.assertEqual(resposta.context["total_cartao"], SIMULADOR)
        self.assertTrue(resposta.context["cartao_igual_pix"])
        self.assertEqual(resposta.context["sem_juros_ate"], 12)
        self.assertEqual(resposta.context["max_parcelas"], 12)
        self.assertEqual(resposta.context["valor_parcela_sem_juros"], Decimal("499.17"))


@override_settings(MP_ACCESS_TOKEN="TEST-ACCESS-TOKEN", ALLOWED_HOSTS=["testserver"])
class MercadoPagoDozeVezesTests(SimpleTestCase):
    """O que vai para o Mercado Pago: 12 parcelas e o total certo (R$ 5.990,00)."""

    def setUp(self):
        self.factory = RequestFactory()

    def _post(self, parcelas):
        from .views import processar_cartao
        request = self.factory.post(
            "/processar_cartao/",
            data=json.dumps({
                "carrinho_id": 7, "token": "card-token", "payment_method_id": "visa", "installments": parcelas,
                "payer": {"email": "comprador@example.com", "identification": {"type": "CPF", "number": "19119119100"}},
            }),
            content_type="application/json",
        )
        request.user = usuario_mock()
        return processar_cartao(request)

    @patch("core.views.mercadopago.SDK")
    @patch("core.views.checkout.confirmar_pagamento")
    @patch("core.views.Carrinho.objects.filter")
    @patch("core.views.checkout.pedido_reservado_do_carrinho")
    @patch("core.views._carrinho_pagamento_do_usuario")
    def test_12x_de_499_17_com_o_total_do_pix(self, buscar_carrinho, buscar_reserva, _filtrar, confirmar, sdk):
        pedido = pedido_mock("5990.00", sem_juros=Vezes(12, True))
        buscar_carrinho.return_value = carrinho_mock("5990.00")
        buscar_reserva.return_value = pedido
        confirmar.return_value = (pedido, True)
        sdk.return_value.payment.return_value.create.return_value = {
            "status": 201,
            "response": {"id": 1, "status": "approved", "status_detail": "accredited", "transaction_amount": 5990.0},
        }
        resposta = self._post(12)
        self.assertEqual(resposta.status_code, 200, resposta.content)
        enviado = sdk.return_value.payment.return_value.create.call_args[0][0]
        self.assertEqual(enviado["transaction_amount"], 5990.00)
        self.assertEqual(enviado["installments"], 12)

    @patch("core.views.checkout.pedido_reservado_do_carrinho")
    @patch("core.views._carrinho_pagamento_do_usuario")
    def test_13x_e_o_produto_comum_em_12x_sao_recusados(self, buscar_carrinho, buscar_reserva):
        buscar_carrinho.return_value = carrinho_mock("5990.00")
        buscar_reserva.return_value = pedido_mock("5990.00", sem_juros=Vezes(12, True))
        resposta = self._post(13)
        self.assertEqual(resposta.status_code, 400)
        self.assertIn("até 12x", json.loads(resposta.content)["mensagem"])
        # o brinquedo comum (6x) continua parando em 10x
        buscar_reserva.return_value = pedido_mock("5990.00", sem_juros=6)
        resposta = self._post(12)
        self.assertEqual(resposta.status_code, 400)
        self.assertIn("até 10x", json.loads(resposta.content)["mensagem"])
