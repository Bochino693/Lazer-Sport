"""As estatísticas revistas: o gráfico certo de cada pergunta (LEIA-ME-V10, seção 194).

O pedido do dono: "reveja bem essas estatísticas, faça de tudo que der, analise
os dados, faça um paralelo nas opções para poder medir e visualizar
graficamente, com os melhores gráficos para cada tópico".

O que estes testes protegem (dados SINTÉTICOS):

  * cada assunto responde os quadros dele em todo período, na mesma permissão
    da tela, sem consulta por item;
  * os quadros contam certo: o funil não cresce, a fatia soma 100%, a faixa
    guarda todo mundo, e sem caso nenhum o quadro não aparece;
  * a frase só fala quando a base sustenta (MINIMO);
  * um quadro com defeito não derruba os outros;
  * comparar: de 2 a 4 itens, os mesmos números da ficha de cada um, e quem
    está na frente só quando está sozinho;
  * o balde que a janela pega pela metade vai marcado (abaixo);
  * a semana (ou o mês) que a janela pega pela metade vai marcada `parcial`.
"""

import datetime as dt
from pathlib import Path
from unittest import mock

from django.core.cache import cache
from django.db import connection
from django.test import SimpleTestCase, TestCase
from django.test.utils import CaptureQueriesContext
from django.utils import timezone

from sistema_interno.permissoes import CRIACAO, FINANCEIRO, PRODUCAO, VENDAS

from . import analises, analises_quadros
from .analises_quadros import MINIMO, barras, faixas, funil, leituras, partes
from .analises_tipos import tipo as tipo_por_codigo
from .analises_tipos import tipos
from .models import Brinquedos, InteracaoPorHora, JogadaRegistrada
from .tests_analises import INTERNO, EquipeMixin, local
from .tests_desempenho import CatalogoDeTeste

PERIODOS = ("hoje", "semana", "mes", "trimestre", "semestre", "ano")
FORMAS = {"funil", "partes", "barras", "faixas", "calor", "dispersao", "linhas"}


class FormasTests(SimpleTestCase):
    """A conta de cada forma, sem banco."""

    def test_funil_diz_quanto_passa_e_onde_mais_se_perde(self):
        quadro = funil([("Feitos", 40, ""), ("Enviados", 30, ""), ("Pagos", 6, "")])
        self.assertEqual([(e["valor"], e["passou"], e["do_inicio"]) for e in quadro["itens"]], [(40, None, 100), (30, 75, 75), (6, 20, 15)])
        self.assertIn("“Enviados” e “Pagos”", quadro["leitura"])
        self.assertIn("20 de cada 100", quadro["leitura"])
        self.assertIsNone(funil([("Feitos", 0, ""), ("Pagos", 0, "")]))

    def test_poucos_casos_nao_viram_conclusao(self):
        self.assertEqual(funil([("Feitos", 3, ""), ("Pagos", 0, "")])["leitura"], "")
        poucos = [("SP", 2), ("MG", 1), ("RJ", 1), ("BA", 1)]
        self.assertLess(sum(v for _, v in poucos), MINIMO)
        self.assertEqual(barras(poucos)["leitura"], "")
        self.assertEqual(barras([("SP", 60), ("MG", 20), ("RJ", 15), ("BA", 5)])["leitura"], "SP e MG somam 80%.")
        faixa = ((3, "Até 3"), (None, "Mais de 3"))
        self.assertEqual(faixas([1] * (MINIMO - 1), faixa, "dias", "Metade em até {} dias.")["leitura"], "")
        self.assertEqual(faixas([2] * MINIMO, faixa, "dias", "Metade em até {} dias.")["leitura"], "Metade em até 2 dias.")

    def test_partes_soma_tudo_e_a_cor_e_do_nome(self):
        quadro = partes([("A", 50), ("B", 0), ("C", 50)])
        self.assertEqual(quadro["total"], 100)
        self.assertEqual([i["rotulo"] for i in quadro["itens"]], ["A", "C"])
        # B não apareceu, e nem por isso C herda a cor dele
        self.assertEqual([i["cor"] for i in quadro["itens"]], [0, 2])
        self.assertAlmostEqual(sum(i["parte"] for i in quadro["itens"]), 100, delta=0.2)
        self.assertIsNone(partes([("A", 0)]))

    def test_partes_de_situacao_vestem_a_cor_do_estado(self):
        quadro = partes([("No prazo", 9), ("Atrasada", 1)], estados={"No prazo": "bom", "Atrasada": "ruim"})
        self.assertEqual([i["estado"] for i in quadro["itens"]], ["bom", "ruim"])
        self.assertNotIn("estado", partes([("A", 9), ("B", 1)])["itens"][0])

    def test_faixas_guardam_todo_mundo(self):
        valores = [0, 1, 2, 5, 9, 14, 40, 400]
        quadro = faixas(valores, ((1, "Até 1"), (7, "2 a 7"), (15, "8 a 15"), (None, "Mais de 15")), "dias", "{}")
        self.assertEqual(sum(f["valor"] for f in quadro["itens"]), len(valores))
        self.assertEqual([f["valor"] for f in quadro["itens"]], [2, 2, 2, 2])
        self.assertIsNone(faixas([], ((None, "Tudo"),), "dias", "{}"))


class ParcialTests(SimpleTestCase):
    """O balde que a janela pega pela metade."""

    def test_a_semana_que_ainda_corre_vai_marcada(self):
        # quarta, 23/12/2026: a semana começou na segunda e não acabou
        jan = analises.janela("trimestre", agora=local(2026, 12, 23, 9))
        rotulos = analises.rotulos_da_janela(jan)
        self.assertTrue(rotulos[-1]["parcial"])
        self.assertTrue(rotulos[0]["parcial"])      # 25/09 é sexta: a primeira semana também veio pela metade
        self.assertFalse(any(r["parcial"] for r in rotulos[1:-1]))

    def test_periodo_que_fecha_certinho_nao_marca_nada(self):
        jan = analises.janela("dias", agora=local(2026, 12, 23, 9), de="2026-11-01", ate="2026-11-30")
        self.assertFalse(any(r["parcial"] for r in analises.rotulos_da_janela(jan)))

    def test_o_que_nao_chegou_e_futuro_e_nao_incompleto(self):
        rotulos = analises.rotulos_da_janela(analises.janela("hoje", agora=local(2026, 12, 23, 9, 30)))
        self.assertEqual([i for i, r in enumerate(rotulos) if r["parcial"]], [9])
        self.assertTrue(all(r["futuro"] and not r["parcial"] for r in rotulos[10:]))


class QuadrosTests(EquipeMixin, CatalogoDeTeste, TestCase):
    def setUp(self):
        cache.clear()
        self.preparar_catalogo()
        self.povoar(4)
        self.chefe = self.conta("chefe", super_=True)

    def visitas(self, brinquedo, quantas, quando=None):
        InteracaoPorHora.objects.create(
            hora=(quando or timezone.now() - dt.timedelta(hours=2)).replace(minute=0, second=0, microsecond=0),
            evento=InteracaoPorHora.Evento.VISITA, alvo="brinquedo", objeto_id=brinquedo.pk, quantidade=quantas,
        )

    def test_cada_assunto_responde_em_cada_periodo(self):
        self.client.force_login(self.chefe)
        for codigo in tipos():
            for periodo in PERIODOS:
                with self.subTest(tipo=codigo, periodo=periodo):
                    resposta = self.client.get(f"/analises/{codigo}/quadros/", {"periodo": periodo}, **INTERNO)
                    self.assertEqual(resposta.status_code, 200, resposta.content[:200])
                    dados = resposta.json()
                    self.assertFalse(dados["incompleto"])
                    for quadro in dados["quadros"]:
                        self.assertIn(quadro["forma"], FORMAS)
                        self.assertTrue(quadro["titulo"])

    def test_a_permissao_e_a_da_tela(self):
        casos = [
            ("criacao", CRIACAO, {"brinquedo": 200, "venda": 403, "cliente": 403, "producao": 403}),
            ("vendas", VENDAS, {"cliente": 200, "venda": 403, "brinquedo": 403}),
            ("financeiro", FINANCEIRO, {"venda": 200, "pedido": 200, "estoque": 403, "usuario": 403}),
            ("producao", PRODUCAO, {"producao": 200, "estoque": 200, "venda": 403}),
        ]
        for nome, funcao, esperados in casos:
            self.client.force_login(self.conta(nome, funcao))
            for tipo, codigo in esperados.items():
                for rota in ("quadros/", "") if codigo == 200 else ("quadros/", "", "comparar/", "itens/"):
                    with self.subTest(quem=nome, tipo=tipo, rota=rota):
                        self.assertEqual(self.client.get(f"/analises/{tipo}/{rota}", **INTERNO).status_code, codigo)

    def test_um_quadro_com_defeito_nao_derruba_os_outros(self):
        inteiro = analises_quadros.montar(tipo_por_codigo("brinquedo"), analises.janela("mes"), usar_cache=False)
        with mock.patch.object(analises_quadros, "_calor_das_visitas", side_effect=RuntimeError("x")), self.assertLogs(level="ERROR"):
            ferido = analises_quadros.montar(tipo_por_codigo("brinquedo"), analises.janela("mes"), usar_cache=False)
        self.assertTrue(ferido["incompleto"])
        self.assertFalse(inteiro["incompleto"])
        nomes = {q["codigo"] for q in inteiro["quadros"]}
        self.assertTrue({q["codigo"] for q in ferido["quadros"]} <= nomes)

    def test_nao_ha_consulta_por_item(self):
        jan = analises.janela("mes")
        tipo = tipo_por_codigo("brinquedo")

        def consultas():
            with CaptureQueriesContext(connection) as feitas:
                analises_quadros.montar(tipo, jan, usar_cache=False)
            return len([q for q in feitas.captured_queries if "SAVEPOINT" not in q["sql"]])

        for brinquedo in Brinquedos.objects.order_by("pk")[:2]:
            self.visitas(brinquedo, 5)
        consultas()  # a primeira ainda procura desde quando há visitas guardadas (fica no cache)
        com_poucos = consultas()
        novos = [Brinquedos.objects.create(nome_brinquedo=f"Brinquedo inventado {i}", descricao="x", valor_brinquedo=100, avaliacao=5) for i in range(12)]
        for brinquedo in novos:
            self.visitas(brinquedo, 7)
        self.assertEqual(consultas(), com_poucos)

    def test_o_mapa_de_calor_poe_a_visita_na_hora_certa(self):
        brinquedo = Brinquedos.objects.order_by("pk").first()
        InteracaoPorHora.objects.all().delete()
        agora = local(2026, 12, 23, 18)
        self.visitas(brinquedo, 30, local(2026, 12, 21, 15))      # segunda, 15h
        quadro = analises_quadros._calor_das_visitas(analises_quadros._Conta(analises.janela("semana", agora=agora)), "brinquedo")
        self.assertEqual(quadro["forma"], "calor")
        cheias = [(d, h) for d, linha in enumerate(quadro["matriz"]) for h, valor in enumerate(linha) if valor]
        self.assertEqual(cheias, [(0, 15)])

    def test_quantas_vezes_cada_pessoa_joga(self):
        JogadaRegistrada.objects.all().delete()
        ana = self.conta("ana")
        for visitante, usuario, equipe, quantas in (("a1", None, False, 1), ("b2", None, False, 5), ("c3", ana, False, 1), ("", ana, False, 1), ("", None, False, 9), ("", self.chefe, True, 30)):
            for _ in range(quantas):
                JogadaRegistrada.objects.create(jogo="inventado", visitante=visitante, usuario=usuario, equipe=equipe)
        quadros = {q["codigo"]: q for q in analises_quadros.montar(tipo_por_codigo("jogo"), analises.janela("mes"), usar_cache=False)["quadros"]}
        # uma jogou uma vez; ana, duas (com e sem o aparelho); a outra, cinco. Equipe e sem dono ficam de fora
        self.assertEqual([(f["rotulo"], f["valor"]) for f in quadros["vezes"]["itens"]], [("Uma vez", 1), ("2 a 3", 1), ("4 a 7", 1)])

    def test_a_leitura_traz_o_numero_e_o_sentido(self):
        brinquedo = Brinquedos.objects.order_by("pk").first()
        InteracaoPorHora.objects.all().delete()
        agora = local(2026, 12, 23, 18)
        for dia in range(17, 24):
            self.visitas(brinquedo, 20, local(2026, 12, dia, 10))
        # a coleta começou antes: sem isto o período anterior não estaria inteiro e a frase não compararia
        self.visitas(brinquedo, 1, local(2026, 12, 1, 10))
        for dia in range(10, 17):
            self.visitas(brinquedo, 10, local(2026, 12, dia, 10))
        dados = analises.calcular(tipo_por_codigo("brinquedo"), analises.janela("semana", agora=agora), usar_cache=False)
        frases = " ".join(f["texto"] for f in leituras(dados))
        visitas = next(m for m in dados["metricas"] if m["codigo"] == "visitas")
        self.assertEqual((visitas["total"], visitas["anterior"]), (140, 70))
        self.assertIn("Visitas: 140, 100% a mais", frases)


class CompararTests(EquipeMixin, CatalogoDeTeste, TestCase):
    def setUp(self):
        cache.clear()
        self.preparar_catalogo()
        self.povoar(6)
        self.client.force_login(self.conta("chefe", super_=True))
        self.ids = list(Brinquedos.objects.order_by("pk").values_list("pk", flat=True)[:5])
        InteracaoPorHora.objects.all().delete()
        for pk, quantas in zip(self.ids, (10, 30, 30, 5, 1)):
            InteracaoPorHora.objects.create(
                hora=(timezone.now() - dt.timedelta(days=1)).replace(minute=0, second=0, microsecond=0),
                evento=InteracaoPorHora.Evento.VISITA, alvo="brinquedo", objeto_id=pk, quantidade=quantas,
            )

    def pedir(self, ids, tipo="brinquedo", **extra):
        return self.client.get(f"/analises/{tipo}/comparar/", {"periodo": "mes", "ids": ",".join(map(str, ids)), **extra}, **INTERNO)

    def visitas(self, dados):
        return next(m for m in dados["metricas"] if m["codigo"] == "visitas")

    def test_os_numeros_sao_os_da_ficha_de_cada_um(self):
        dados = self.pedir(self.ids[:2]).json()
        self.assertEqual([i["id"] for i in dados["itens"]], self.ids[:2])
        for item in self.visitas(dados)["itens"]:
            ficha = self.client.get("/analises/brinquedo/", {"periodo": "mes", "id": item["id"]}, **INTERNO).json()
            self.assertEqual(self.visitas(ficha)["total"], item["total"])
            self.assertEqual(self.visitas(ficha)["serie"], item["serie"])

    def test_quem_esta_na_frente_so_quando_esta_sozinho(self):
        self.assertEqual(self.visitas(self.pedir([self.ids[0], self.ids[1]]).json())["melhor"], self.ids[1])
        self.assertIsNone(self.visitas(self.pedir([self.ids[1], self.ids[2]]).json())["melhor"])

    def test_de_dois_a_quatro_e_so_o_que_existe(self):
        self.assertEqual(self.pedir(self.ids[:4]).status_code, 200)
        self.assertEqual(self.pedir(self.ids[:1]).status_code, 400)
        self.assertEqual(self.pedir(self.ids).status_code, 400)
        self.assertEqual(self.pedir([self.ids[0], self.ids[0]]).status_code, 400)
        self.assertEqual(self.pedir([self.ids[0], "abc"]).status_code, 400)
        self.assertEqual(self.pedir([self.ids[0], 999999]).status_code, 404)
        self.assertEqual(self.pedir(self.ids[:2], tipo="venda").status_code, 400)
        self.assertEqual(self.pedir(self.ids[:2], periodo="x").status_code, 400)

    def test_a_busca_acha_por_pedaco_do_nome(self):
        Brinquedos.objects.filter(pk=self.ids[3]).update(nome_brinquedo="Pista Inventada Azul")
        achados = self.client.get("/analises/brinquedo/itens/", {"q": "azul pista"}, **INTERNO).json()
        self.assertEqual(achados["itens"], [{"id": self.ids[3], "nome": "Pista Inventada Azul"}])
        self.assertEqual(self.client.get("/analises/estoque/itens/", **INTERNO).status_code, 400)


class TelaTests(SimpleTestCase):
    """O que o desenho não pode perder."""

    @classmethod
    def setUpClass(cls):
        super().setUpClass()
        pasta = Path(__file__).resolve().parent / "static" / "site" / "paginas"
        cls.js = (pasta / "gestao-analises.js").read_text(encoding="utf-8")
        cls.css = (pasta / "gestao-analises.css").read_text(encoding="utf-8")

    def test_cada_forma_do_servidor_tem_desenho(self):
        bloco = self.js[self.js.index("var FORMAS = {"):]
        for forma in FORMAS:
            self.assertRegex(bloco, rf"\b{forma}: ", forma)

    def test_o_incompleto_sai_tracejado_e_com_nome(self):
        self.assertIn(".lsa-svg-serie.is-parcial{stroke-dasharray", self.css)
        self.assertIn("ainda incompleto", self.js)

    def test_as_cores_de_serie_existem_nos_tres_temas(self):
        painel = (Path(__file__).resolve().parents[1] / "sistema_interno" / "static" / "interno" / "interno_modern.css").read_text(encoding="utf-8")
        for numero in range(1, 6):
            self.assertEqual(painel.count(f"--serie-{numero}:"), 3, numero)
