"""PRONTO PARA RENDER (LEIA-ME-V10, seção 154): privacidade, situação do AdSense,
anúncios automáticos só na área de jogos e o público infantil."""

import json
import re
from pathlib import Path

from django.conf import settings
from django.contrib.auth import get_user_model
from django.core.cache import cache
from django.test import TestCase
from django.urls import reverse

from . import recompensas_jogos as regras

CODIGO = "ca-pub-1234567890123456"  # inventado, só para o teste
INTERNO = {"HTTP_HOST": "interno.testserver"}


def ligar_google(**campos):
    cfg = regras.config()
    cfg.google_ligado, cfg.google_cliente = True, CODIGO
    for nome, valor in campos.items():
        setattr(cfg, nome, valor)
    cfg.save()
    return cfg


class PoliticaDePrivacidadeTests(TestCase):
    def test_o_que_o_adsense_exige(self):
        html = self.client.get(reverse("privacidade")).content.decode()
        for trecho in (
            "Fornecedores terceiros, incluindo o Google, usam cookies</strong> para veicular anúncios com base em visitas anteriores",
            "cookies de publicidade",
            "https://adssettings.google.com/",
            "https://www.aboutads.info/choices/",
            "https://www.youronlinechoices.com/",
            "https://policies.google.com/technologies/partner-sites",
            "Público infantil",
            "Base legal (LGPD)",
            "Anúncios premiados e presentes",
            "só valem para quem está logado",
        ):
            self.assertIn(trecho, html)
        # a frase antiga, que deixou de ser verdade na área de jogos
        self.assertNotIn("Não usamos cookies de publicidade", html)

    def test_link_no_rodape_de_todas_as_paginas_inclusive_nos_jogos(self):
        privacidade = reverse("privacidade")
        for pagina in (reverse("home"), reverse("jogos"), reverse("privacidade")):
            self.assertContains(self.client.get(pagina), f'href="{privacidade}"')
        # o portal esconde o rodapé grande (modo app): o curto fica
        self.assertContains(self.client.get(reverse("jogos")), 'class="ls-rodape-app"')


class ScriptSoNaAreaDeJogosTests(TestCase):
    def setUp(self):
        cache.clear()
        ligar_google()
        self.user = get_user_model().objects.create_user("cliente", "cliente@exemplo.test", "x")
        self.user.perfil.telefone = "(11) 91234-5678"
        self.user.perfil.save(update_fields=["telefone"])

    def tearDown(self):
        cache.clear()

    def test_area_de_jogos_traz_o_google(self):
        html = self.client.get(reverse("jogos")).content.decode()
        self.assertIn(CODIGO, html)
        self.assertIn("anuncios-jogos.js", html)

    def test_loja_carrinho_pedidos_e_privacidade_nao(self):
        self.client.force_login(self.user)
        for pagina in (reverse("home"), reverse("carrinho"), reverse("meus_pedidos"), reverse("privacidade")):
            resposta = self.client.get(pagina, follow=True)
            html = resposta.content.decode()
            self.assertNotIn("googlesyndication", html, pagina)
            self.assertNotIn(CODIGO, html, pagina)
            self.assertNotIn("anuncios-jogos.js", html, pagina)

    def test_so_as_paginas_de_jogo_ligam_a_area_de_jogos(self):
        """O include do Google mora no bloco da presença dos jogos, e só as views dos jogos o ligam."""
        base = (Path(settings.BASE_DIR) / "core/templates/base.html").read_text(encoding="utf-8")
        bloco = base.split("{% if presenca_jogos %}")[1].split("{% endif %}")[0]
        self.assertIn('{% include "partials/recompensas_jogos.html" %}', bloco)
        self.assertEqual(base.count("partials/recompensas_jogos.html"), 1)
        donos = set()
        for arquivo in (Path(settings.BASE_DIR) / "core").glob("views*.py"):
            if re.search(r'\[?"presenca_jogos"\]?\s*[:=]', arquivo.read_text(encoding="utf-8")):
                donos.add(arquivo.name)
        # o reprodutor do Android na nuvem (seção 162) também é página de jogo
        self.assertEqual(donos, {"views_jogos.py", "views_android_nuvem.py"})
        self.assertNotIn("recompensas_jogos", (Path(settings.BASE_DIR) / "sistema_interno/templates/base_inner.html").read_text(encoding="utf-8"))


class AnunciosAutomaticosTests(TestCase):
    def setUp(self):
        cache.clear()

    def tearDown(self):
        cache.clear()

    def config_da_pagina(self):
        html = self.client.get(reverse("jogos")).content.decode()
        if 'id="ls-recompensas-jogos"' not in html:
            return html, None
        return html, json.loads(html.split('id="ls-recompensas-jogos" type="application/json">')[1].split("</script>")[0])

    def test_padrao_ligado(self):
        self.assertTrue(regras.config().google_automaticos)

    def test_so_o_script_quando_nada_mais_esta_ligado(self):
        ligar_google(anuncios_ligados=False, presentes_ligados=False)
        html, dados = self.config_da_pagina()
        self.assertTrue(dados["google"]["automaticos"])
        self.assertIsNone(dados["anuncio"])
        self.assertIn("anuncios-jogos.js", html)

    def test_desligados_e_sem_premiado_nada_carrega(self):
        ligar_google(anuncios_ligados=False, presentes_ligados=False, google_automaticos=False)
        self.assertIsNone(self.config_da_pagina()[1])

    def test_so_valem_com_o_google_ligado(self):
        ligar_google(google_ligado=False, anuncios_ligados=False, presentes_ligados=False)
        self.assertIsNone(self.config_da_pagina()[1])

    def test_publico_infantil_com_o_sinal_atual(self):
        js = (Path(settings.BASE_DIR) / "core/static/site/paginas/anuncios-jogos.js").read_text(encoding="utf-8")
        self.assertIn('"data-tag-for-age-treatment", "1"', js)
        self.assertIn('"data-tag-for-child-directed-treatment", "1"', js)


class SituacaoDoAdsenseTests(TestCase):
    @classmethod
    def setUpTestData(cls):
        from sistema_interno.permissoes import atribuir_funcoes

        cls.gestao = get_user_model().objects.create_user("ads-gestao", "ads-gestao@exemplo.test", "x")
        atribuir_funcoes(cls.gestao, ["gestao"])

    def setUp(self):
        cache.clear()
        self.client.force_login(self.gestao)

    def tela(self):
        return self.client.get("/site/recompensas-jogos/", **INTERNO).content.decode()

    def test_modo_de_teste_ligado_aparece_em_destaque(self):
        ligar_google(google_teste=True)
        html = self.tela()
        self.assertIn("Modo de teste ligado: os anúncios do Google não rendem.", html)
        self.assertIn("Modo de teste LIGADO", html)

    def test_tudo_certo(self):
        ligar_google(google_teste=False)
        html = self.tela()
        self.assertNotIn("Modo de teste ligado: os anúncios do Google não rendem.", html)
        for titulo in ("Código de editor válido", "Google ligado", "Modo de teste desligado", "/ads.txt com a linha certa",
                       "Script do Google só na área de jogos", "Público infantil marcado",
                       "Política de privacidade com os anúncios"):
            self.assertIn(titulo, html)
        self.assertIn("google.com, pub-1234567890123456, DIRECT, f08c47fec0942fa0", html)
        # a mesma linha do endereço /ads.txt
        self.assertEqual(self.client.get("/ads.txt").content.decode(), regras.linha_ads_txt())

    def test_sem_codigo(self):
        html = self.tela()
        self.assertIn("Sem código de editor", html)
        self.assertIn("/ads.txt sem a linha do Google", html)

    def test_salvar_os_automaticos(self):
        ligar_google()
        self.client.post("/site/recompensas-jogos/", {"action": "salvar_google", "google_cliente": CODIGO,
                                                       "google_ligado": "1", "google_infantil": "1"},
                         HTTP_X_REQUESTED_WITH="XMLHttpRequest", **INTERNO)
        self.assertFalse(regras.config().google_automaticos)
