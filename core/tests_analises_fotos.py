"""As fotos, os tons e o movimento das Estatísticas (LEIA-ME-V10, seção 196).

O que estes testes protegem (dados SINTÉTICOS):

  * a foto do pódio vem na MESMA consulta do nome: mais itens no ranking não
    são mais idas ao banco, e a do ranking de Pedidos (quatro tipos) é uma só;
  * item sem foto, ou com a foto que não sai de lugar nenhum agora, vira None: a
    tela põe o ícone, nunca o quadro quebrado;
  * a cor é da ÁREA do assunto, a métrica principal veste a mesma, e verde e
    vermelho continuam reservados para "bom" e "ruim";
  * a tinta escura se lê em cima de cada degradê, e o mapa de calor clareia (ou
    escurece) sempre no mesmo sentido, nos três temas;
  * nada de filtro nem de desfoque nos gráficos: o celular simples desenha igual.
"""

import datetime as dt
import re
from pathlib import Path
from unittest import mock

from django.core.cache import cache
from django.db import connection
from django.test import SimpleTestCase, TestCase
from django.test.utils import CaptureQueriesContext
from django.utils import timezone

from . import analises
from .analises_fotos import endereco, expressao, fotos_de
from .analises_tipos import TOM_DO_ASSUNTO, tipos
from .analises_tipos import tipo as tipo_por_codigo
from .models import Brinquedos, Combos, InteracaoPorHora, PecasReposicao, Promocoes
from .templatetags.analises import tom_do_assunto
from .tests_desempenho import CatalogoDeTeste

RAIZ = Path(__file__).resolve().parents[1]
PAGINAS = RAIZ / "core" / "static" / "site" / "paginas"
PAINEL = RAIZ / "sistema_interno" / "static" / "interno" / "interno_modern.css"


class FotosTests(CatalogoDeTeste, TestCase):
    def setUp(self):
        cache.clear()
        self.preparar_catalogo()
        self.povoar(2)
        self.sem_foto = Brinquedos.objects.create(nome_brinquedo="Sem foto nenhuma", descricao="x", valor_brinquedo=100, avaliacao=5)

    def test_a_foto_certa_de_cada_tipo(self):
        for codigo in ("brinquedo", "peca", "combo", "promocao", "evento"):
            with self.subTest(tipo=codigo):
                tipo = tipo_por_codigo(codigo)
                ids = list(tipo.modelo.objects.values_list("pk", flat=True))
                nomes = tipo.nomes(ids)
                self.assertEqual(set(nomes), set(ids))
                com_foto = [n for n in nomes.values() if n["foto"]]
                self.assertGreaterEqual(len(com_foto), 2)
                self.assertEqual(len({n["foto"] for n in com_foto}), len(com_foto), "cada item com a foto dele")

    def test_sem_capa_vale_a_primeira_da_galeria_e_sem_nada_e_none(self):
        primeiro = Brinquedos.objects.order_by("pk").first()
        Brinquedos.objects.filter(pk=primeiro.pk).update(imagem_brinquedo="")
        nomes = tipo_por_codigo("brinquedo").nomes([primeiro.pk, self.sem_foto.pk])
        self.assertIn("galeria", nomes[primeiro.pk]["foto"])
        self.assertIsNone(nomes[self.sem_foto.pk]["foto"])
        self.assertIsNone(endereco("brinquedo", ""))
        self.assertIsNone(endereco("brinquedo", None))

    def test_a_foto_fora_do_ar_conta_como_sem_foto(self):
        self.assertTrue(endereco("brinquedo", "brinquedos/b0.jpg"))
        with mock.patch("core.fotos.foto_disponivel", return_value=False):
            self.assertIsNone(endereco("brinquedo", "brinquedos/b0.jpg"))

    def test_quatro_tipos_numa_consulta_so(self):
        pares = [("brinquedo", b.pk) for b in Brinquedos.objects.all()] + [("combo", c.pk) for c in Combos.objects.all()]
        pares += [("promocao", p.pk) for p in Promocoes.objects.all()] + [("peca", p.pk) for p in PecasReposicao.objects.all()]
        with self.assertNumQueries(1):
            fotos = fotos_de(pares + [(None, 3), ("jogo", "x")])
        self.assertEqual(len(fotos), 8)
        self.assertNotIn(("brinquedo", self.sem_foto.pk), fotos)
        with self.assertNumQueries(0):
            self.assertEqual(fotos_de([]), {})

    def test_tipo_sem_foto_e_erro_de_quem_programa(self):
        with self.assertRaises(ValueError):
            expressao("cupom")

    def test_mais_itens_no_ranking_nao_sao_mais_consultas(self):
        def visitar(brinquedo, quantas):
            InteracaoPorHora.objects.create(
                hora=(timezone.now() - dt.timedelta(hours=3)).replace(minute=0, second=0, microsecond=0),
                evento=InteracaoPorHora.Evento.VISITA, alvo="brinquedo", objeto_id=brinquedo.pk, quantidade=quantas,
            )

        def calcular():
            cache.clear()
            with CaptureQueriesContext(connection) as feitas:
                dados = analises.calcular(tipo_por_codigo("brinquedo"), analises.janela("mes"), usar_cache=False)
            return dados, len([q for q in feitas.captured_queries if "SAVEPOINT" not in q["sql"]])

        visitar(self.sem_foto, 50)
        visitar(Brinquedos.objects.order_by("pk").first(), 20)
        dados, com_dois = calcular()
        ranking = next(m for m in dados["metricas"] if m["codigo"] == "visitas")["ranking"]
        self.assertEqual([(i["nome"], bool(i.get("foto"))) for i in ranking], [("Sem foto nenhuma", False), ("Fliperama Retrô 0", True)])
        self.assertEqual(dados["tom"], "magenta")
        self.povoar(6, inicio=2)
        for brinquedo in Brinquedos.objects.order_by("-pk")[:6]:
            visitar(brinquedo, 9)
        dados, com_oito = calcular()
        self.assertEqual(len(next(m for m in dados["metricas"] if m["codigo"] == "visitas")["ranking"]), 8)
        self.assertEqual(com_oito, com_dois)


class TonsTests(SimpleTestCase):
    def test_todo_assunto_tem_a_cor_da_area_e_a_principal_veste_ela(self):
        self.assertEqual(set(TOM_DO_ASSUNTO), set(tipos()))
        for codigo, tipo in tipos().items():
            with self.subTest(assunto=codigo):
                self.assertIn(tipo.tom, analises.TONS)
                self.assertEqual(tom_do_assunto(codigo), tipo.tom)
                tons = analises.tons_das_metricas(tipo)
                self.assertEqual(tons[tipo.principal], tipo.tom)
                # vizinhas nunca repetem a cor (são cinco, em roda)
                em_ordem = list(tons.values())
                self.assertTrue(all(a != b for a, b in zip(em_ordem, em_ordem[1:])))

    def test_verde_e_vermelho_sao_so_do_estado(self):
        self.assertFalse({"green", "red", "yellow"} & set(analises.TONS))

    def test_assunto_que_ninguem_conhece_nao_quebra_a_tela(self):
        self.assertIn(tom_do_assunto("nada"), analises.TONS)


def _claridade(cor):
    partes = [int(cor.lstrip("#")[i:i + 2], 16) / 255 for i in (0, 2, 4)] if isinstance(cor, str) else [c / 255 for c in cor]
    r, g, b = [c / 12.92 if c <= .04045 else ((c + .055) / 1.055) ** 2.4 for c in partes]
    return .2126 * r + .7152 * g + .0722 * b


def _contraste(a, b):
    a, b = sorted((_claridade(a), _claridade(b)), reverse=True)
    return (a + .05) / (b + .05)


class CoresTests(SimpleTestCase):
    @classmethod
    def setUpClass(cls):
        super().setUpClass()
        cls.painel = PAINEL.read_text(encoding="utf-8")
        cls.css = (PAGINAS / "gestao-analises.css").read_text(encoding="utf-8")
        cls.js = (PAGINAS / "gestao-analises.js").read_text(encoding="utf-8")

    def test_a_tinta_se_le_no_degrade_inteiro(self):
        for tom in analises.TONS:
            tinta = tuple(int(n) for n in re.search(rf"--festa-{tom}-tinta-rgb:([\d,]+)", self.painel).group(1).split(","))
            self.assertIn(f".lsa-tom-{tom}{{", self.css)
            for passo in (1, 2, 3):
                cor = re.search(rf"--festa-{tom}-{passo}:(#\w{{6}})", self.painel).group(1)
                with self.subTest(tom=tom, passo=passo):
                    self.assertGreaterEqual(_contraste(cor, tinta), 5.5)
            # subiu e caiu, escritos em cima da tinta
            for estado in ("bom", "ruim"):
                self.assertGreaterEqual(_contraste(re.search(rf"--festa-{estado}:(#\w{{6}})", self.painel).group(1), tinta), 7)

    def test_o_calor_anda_num_sentido_so_nos_tres_temas(self):
        rampas = list(zip(*[re.findall(rf"--calor-{n}:(#\w{{6}})", self.painel) for n in range(1, 6)]))
        self.assertEqual(len(rampas), 3)
        for rampa in rampas:
            claridades = [_claridade(cor) for cor in rampa]
            with self.subTest(rampa=rampa):
                self.assertIn(claridades, (sorted(claridades), sorted(claridades, reverse=True)))
                # dois passos vizinhos se distinguem
                self.assertTrue(all(_contraste(a, b) > 1.35 for a, b in zip(rampa, rampa[1:])))

    def test_o_desenho_e_leve_e_o_movimento_e_opcional(self):
        # (o desfoque atrás da ficha aberta é do modal, não dos gráficos)
        folha = self.css.replace(re.search(r"\.lsa-ficha::backdrop\{[^}]*\}", self.css).group(0), "")
        for pesado in ("feGaussianBlur", "drop-shadow(", "backdrop-filter", "filter:blur"):
            self.assertFalse(pesado in folha + self.js, pesado)
        # só transform, opacidade e o traço se movem: nada que refaça a página a cada quadro
        for quadro in re.findall(r"@keyframes (lsa-[\w-]+)\{((?:[^{}]*\{[^{}]*\})+)\}", self.css):
            usadas = set(re.findall(r"([\w-]+):", re.sub(r"\([^)]*\)", "", quadro[1])))
            with self.subTest(animacao=quadro[0]):
                self.assertLessEqual(usadas, {"opacity", "transform", "stroke-dashoffset", "stroke-dasharray", "background-position", "box-shadow"})
        self.assertRegex(self.css, r"@media \(prefers-reduced-motion:reduce\)\{\s*\.lsa \*,\.lsa-ficha \*,\.lsa,\.lsa-ficha\{animation:none!important\}")
        self.assertIn("prefers-reduced-motion:reduce", self.js)
