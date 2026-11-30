"""OS PONTOS NO SITE INTEIRO (LEIA-ME-V10, seção 160).

O saldo é de cada pessoa e várias páginas saem do cache: o número nunca vai
no HTML (só o lugar dele), chega à parte por /conta/pontos/saldo/ (sem
cache, só da sessão), e a página "Meus pontos" mostra o saldo, o extrato, os
presentes e a loja de pontos (o resgate é só no aplicativo).
"""

import re
from pathlib import Path
from unittest import mock

from django.conf import settings
from django.contrib.auth import get_user_model
from django.core.cache import cache
from django.db import connection
from django.test import TestCase, override_settings
from django.test.utils import CaptureQueriesContext
from django.urls import reverse

from . import cliques
from .models import CarteiraPontos, PontoGanho, RecompensaCupom
from .tests_desempenho import CatalogoDeTeste

NAVEGADOR = "Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 Chrome/131.0 Mobile Safari/537.36"
ESTATICO = Path(settings.BASE_DIR) / "core" / "static" / "site"


def conta(nome, saldo=0, equipe=False):
    usuario = get_user_model().objects.create_user(nome, f"{nome}@exemplo.test", "x", is_staff=equipe)
    usuario.perfil.telefone = "(11) 91234-5678"
    usuario.perfil.save(update_fields=["telefone"])
    if saldo:
        PontoGanho.objects.create(usuario=usuario, origem=PontoGanho.Origem.AJUSTE, chave="ajuste:1", pontos=saldo, descricao="Ajuste")
        CarteiraPontos.objects.create(usuario=usuario, saldo=saldo, total_ganho=saldo)
    return usuario


class SaldoAParteTests(TestCase):
    def setUp(self):
        cache.clear()

    def test_sem_conta(self):
        r = self.client.get(reverse("meus_pontos_saldo"))
        self.assertEqual(r.json(), {"logado": False})
        self.assertIn("no-store", r["Cache-Control"])

    def test_com_conta_so_o_proprio_saldo_sem_cache(self):
        ana = conta("ana", 73519)
        conta("bia", 777)
        self.client.force_login(ana)
        r = self.client.get(reverse("meus_pontos_saldo"), HTTP_USER_AGENT=NAVEGADOR)
        self.assertEqual(r.json()["saldo"], 73519)
        self.assertIn("private", r["Cache-Control"])
        self.assertIn("no-store", r["Cache-Control"])

    def test_sem_carteira_e_zero(self):
        self.client.force_login(conta("caio"))
        self.assertEqual(self.client.get(reverse("meus_pontos_saldo")).json()["saldo"], 0)

    def test_uma_consulta_alem_da_sessao_e_da_conta(self):
        self.client.force_login(conta("ana", 50))
        self.client.get(reverse("meus_pontos_saldo"))
        with CaptureQueriesContext(connection) as q:
            self.client.get(reverse("meus_pontos_saldo"))
        carteira = [c for c in q.captured_queries if "carteirapontos" in c["sql"].lower()]
        self.assertEqual(len(carteira), 1)
        self.assertLessEqual(len(q.captured_queries), 4, [c["sql"][:80] for c in q.captured_queries])


@override_settings(CLIQUES_EM_SEGUNDO_PLANO=True)
class SaldoNuncaNoHtmlTests(CatalogoDeTeste, TestCase):
    def setUp(self):
        self.preparar_catalogo()
        self.povoar(1)
        parar = mock.patch("core.cliques._garantir_linha")
        parar.start()
        self.addCleanup(parar.stop)
        self.addCleanup(cliques.gravar_pendentes)
        from .models import Brinquedos

        self.produto = reverse("brinquedo_detalhe", args=[Brinquedos.objects.first().pk])

    def paginas(self):
        return [reverse("home"), reverse("loja"), self.produto, reverse("categoria_detalhe", args=[self.categoria.pk]),
                reverse("jogos"), reverse("carrinho"), reverse("meus_pedidos"), reverse("perfil")]

    def test_o_lugar_do_saldo_vem_mas_o_numero_nao(self):
        ana = conta("ana", 73519)
        self.client.force_login(ana)
        for url in self.paginas():
            html = self.client.get(url, HTTP_USER_AGENT=NAVEGADOR).content.decode()
            self.assertIn("data-ls-saldo-selo", html, url)
            self.assertIn("ls-pontos.js", html, url)
            self.assertNotIn("73519", html, url)
            self.assertNotIn("73.519", html, url)

    def test_nao_passa_de_uma_pessoa_para_outra_pelo_cache(self):
        ana, bia = conta("ana", 73519), conta("bia", 86247)
        for quem, outro in ((ana, "86247"), (bia, "73519"), (ana, "86247")):
            self.client.force_login(quem)
            for url in (self.produto, reverse("loja"), reverse("jogos")):
                html = self.client.get(url, HTTP_USER_AGENT=NAVEGADOR).content.decode()
                self.assertNotIn(outro, html, url)
            self.client.logout()
        # e quem não entrou não ganha nem o selo nem o script
        for url in (self.produto, reverse("loja"), reverse("jogos")):
            html = self.client.get(url).content.decode()
            self.assertNotIn("data-ls-saldo-selo", html, url)
            self.assertNotIn("ls-pontos.js", html, url)

    def test_a_segunda_visita_anonima_continua_sem_banco(self):
        for url in (self.produto, reverse("loja"), reverse("jogos")):
            self.client.cookies.clear()
            self.client.get(url)
            self.client.cookies.clear()
            with CaptureQueriesContext(connection) as q:
                self.client.get(url)
            self.assertLessEqual(len(q.captured_queries), 1, url)  # o produto conta o clique, de propósito

    def test_a_equipe_nao_tem_selo(self):
        self.client.force_login(conta("gestora", 10, equipe=True))
        html = self.client.get(reverse("loja"), HTTP_USER_AGENT=NAVEGADOR).content.decode()
        self.assertNotIn("data-ls-saldo-selo", html)


class PaginasPublicasDeDocumentoTests(TestCase):
    def test_proposta_e_assinatura_nao_trazem_o_saldo(self):
        pasta = Path(settings.BASE_DIR) / "core" / "templates"
        for nome in ("orcamento_publico.html", "ordem_servico_publica.html", "assinatura_publica.html"):
            texto = (pasta / nome).read_text(encoding="utf-8")
            self.assertNotIn("extends", texto.split("\n", 2)[0] + texto.split("\n", 2)[1], nome)
            self.assertNotIn("ls-pontos", texto, nome)
            self.assertNotIn("data-ls-saldo", texto, nome)


class MeusPontosTests(TestCase):
    def setUp(self):
        cache.clear()
        RecompensaCupom.objects.create(nome="Cupom 10%", custo_pontos=400, desconto_percentual=10, ordem=1)

    def test_sem_conta_o_convite_e_como_ganhar(self):
        r = self.client.get(reverse("meus_pontos"))
        self.assertContains(r, "Entre para juntar pontos")
        self.assertContains(r, "Como ganhar")
        self.assertContains(r, "Cupom 10%")
        self.assertNotContains(r, "data-ls-saldo-inicial")
        self.assertIn("no-store", r["Cache-Control"])

    def test_com_conta_saldo_extrato_presentes_e_loja(self):
        ana = conta("ana", 150)
        PontoGanho.objects.create(usuario=ana, origem=PontoGanho.Origem.PRESENTE_JOGO, chave="presente:x:1", pontos=20, descricao="Presente do tempo de jogo")
        PontoGanho.objects.create(usuario=ana, origem=PontoGanho.Origem.ANUNCIO, chave="anuncio:1", pontos=10, descricao="Anúncio assistido")
        PontoGanho.objects.create(usuario=ana, origem=PontoGanho.Origem.RESGATE, chave="resgate:1", pontos=-30, descricao="Resgate: Cupom 5%")
        CarteiraPontos.objects.filter(usuario=ana).update(saldo=150)
        self.client.force_login(ana)
        r = self.client.get(reverse("meus_pontos"), HTTP_USER_AGENT=NAVEGADOR)
        html = r.content.decode()
        self.assertIn('data-ls-saldo-inicial="150"', html)
        for texto in ("Presente do tempo de jogo", "Anúncio assistido", "Resgate: Cupom 5%", "+20", "+10", "-30",
                      "Faltam 250 pontos", "feita no aplicativo", "Próximo presente em 30 min de jogo", "Hoje"):
            self.assertIn(texto, html, texto)
        self.assertIn("private", r["Cache-Control"])
        self.assertNotIn("<select", html)

    def test_poucas_consultas(self):
        self.client.force_login(conta("ana", 150))
        self.client.get(reverse("meus_pontos"))
        with CaptureQueriesContext(connection) as q:
            self.client.get(reverse("meus_pontos"), HTTP_USER_AGENT=NAVEGADOR)
        self.assertLessEqual(len(q.captured_queries), 16, [c["sql"][:90] for c in q.captured_queries])


class IconeDosPontosTests(TestCase):
    def test_o_mesmo_desenho_no_modelo_e_no_script(self):
        modelo = (Path(settings.BASE_DIR) / "core" / "templates" / "partials" / "icone_pontos.html").read_text(encoding="utf-8")
        script = (ESTATICO / "ls-pontos.js").read_text(encoding="utf-8")
        caminho = re.search(r' d="([^"]+)"', modelo).group(1)
        self.assertIn(f'var GLIFO = "{caminho}"', script)
        self.assertIn('fill="currentColor"', modelo)

    def test_sem_emoji_e_sem_alert(self):
        for nome in ("ls-pontos.js", "ls-pontos.css", "paginas/meus-pontos.css"):
            texto = (ESTATICO / nome).read_text(encoding="utf-8")
            self.assertNotRegex(texto, r"\balert\(|\bconfirm\(")
            self.assertIsNone(re.search(r"[\U0001F300-\U0001FAFF]", texto), nome)

    def test_selo_respeita_reduzir_movimento_e_44px(self):
        css = (ESTATICO / "ls-pontos.css").read_text(encoding="utf-8")
        self.assertIn("prefers-reduced-motion: reduce", css)
        self.assertIn("height: 44px", css)


class TopoDoCelularTests(TestCase):
    """O selo não pode empurrar o WhatsApp para fora da tela (medido com ferramentas/medicoes/topo-celular.js).

    A medição de verdade precisa de navegador (o script acima, que falha se algum
    botão passa da borda em 360-430 px); aqui fica a guarda das regras que fazem
    caber: sem elas, o Chromium mediu o WhatsApp saindo 12-18 px pela direita.
    """

    def test_as_regras_que_fazem_caber_continuam_la(self):
        css = (ESTATICO / "ls-pontos.css").read_text(encoding="utf-8")
        bloco_480 = css.split("@media (max-width: 480px)")[1].split("}\n}")[0]
        for regra in (".ls-marca-lema { display: none; }", ".ls-topo-acoes { gap: 5px; }", ".ls-marca-nome { width: min-content;",
                      ".ls-topo-linha { gap: 6px; }"):
            self.assertIn(regra, bloco_480)
        bloco_380 = css.split("@media (max-width: 380px)")[1].split("}\n}")[0]
        self.assertIn(".ls-marca-logo { height: 38px;", bloco_380)
        self.assertIn("width: 40px; height: 40px;", bloco_380)
        ferramenta = Path(settings.BASE_DIR) / "ferramentas" / "medicoes" / "topo-celular.js"
        self.assertIn("[360, 375, 390, 414, 430]", ferramenta.read_text(encoding="utf-8"))
