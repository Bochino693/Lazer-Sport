"""O BAÚ ANIMADO DO PRESENTE (LEIA-ME-V10, seção 159).

A arte e a animação são da casa (bau-presente.js e .css). O que se confere
aqui: o baú só é baixado quando o presente aparece (não está no HTML), vem
só com os presentes ligados, não fala com ninguém de fora, respeita o
"reduzir movimento", anuncia o prêmio ao leitor de tela e não mexe na regra
do prêmio (o pedido ao servidor continua o mesmo, uma vez por marco).
"""

import json
import re
from pathlib import Path

from django.conf import settings
from django.core.cache import cache
from django.test import TestCase
from django.urls import reverse

from . import recompensas_jogos as regras

PASTA = Path(settings.BASE_DIR) / "core" / "static" / "site" / "paginas"


def _config(resposta):
    texto = resposta.content.decode()
    return json.loads(texto.split('id="ls-recompensas-jogos" type="application/json">')[1].split("</script>")[0])


class BauNaPaginaTests(TestCase):
    def setUp(self):
        cache.clear()

    def tearDown(self):
        cache.clear()

    def test_o_bau_vem_so_na_configuracao_e_nao_no_html(self):
        resposta = self.client.get(reverse("jogos"))
        dados = _config(resposta)
        self.assertIn("bau-presente.js", dados["bau"]["js"])
        self.assertIn("bau-presente.css", dados["bau"]["css"])
        self.assertIn("?v=", dados["bau"]["js"])
        # o HTML não carrega o baú: o recompensas-jogos.js baixa quando o presente aparece
        html = resposta.content.decode().replace(dados["bau"]["js"].replace("/", "\\/"), "")
        self.assertNotIn('<script src="/static/site/paginas/bau-presente.js', html)
        self.assertNotIn('<link rel="stylesheet" href="/static/site/paginas/bau-presente.css', html)

    def test_presentes_desligados_sem_bau(self):
        cfg = regras.config()
        cfg.presentes_ligados = False
        cfg.anuncios_ligados = True
        cfg.save()
        resposta = self.client.get(reverse("jogos"))
        if 'id="ls-recompensas-jogos"' in resposta.content.decode():
            self.assertIsNone(_config(resposta)["bau"])

    def test_a_pagina_nao_ganha_consulta_por_causa_do_bau(self):
        self.client.get(reverse("jogos"))
        with self.assertNumQueries(0):
            from core.templatetags.recompensas_jogos import recompensas_jogos
            from django.test import RequestFactory
            from django.contrib.auth.models import AnonymousUser
            pedido = RequestFactory().get("/jogos/")
            pedido.user = AnonymousUser()
            self.assertTrue(recompensas_jogos({"request": pedido})["bau"])


class BauArquivosTests(TestCase):
    js = (PASTA / "bau-presente.js").read_text(encoding="utf-8")
    css = (PASTA / "bau-presente.css").read_text(encoding="utf-8")
    base = (PASTA / "recompensas-jogos.js").read_text(encoding="utf-8")

    def test_nada_de_fora_nem_alert(self):
        for texto in (self.js, self.css):
            self.assertNotRegex(texto, r"https?://")
            self.assertNotRegex(texto, r"\balert\(|\bconfirm\(")
            self.assertNotRegex(texto, r"url\(['\"]?(?!#)")  # nenhuma imagem baixada: tudo é SVG e canvas daqui

    def test_tres_versoes_uma_por_presente(self):
        for nome in ("bau--ciano", "bau--rubi", "bau--estelar"):
            self.assertIn(nome, self.js)
        for nome in ("bau--rubi", "bau--estelar"):
            self.assertIn(".rj-fundo--bau." + nome, self.css)

    def test_so_transform_e_opacity_se_movem(self):
        # os quadros-chave do CSS só mexem em transform e opacity
        for bloco in re.findall(r"@keyframes [\w-]+ \{(.*?)\}\s*\}", self.css + "\n}", flags=re.S):
            for prop in re.findall(r"([a-z-]+)\s*:", bloco):
                self.assertIn(prop, ("transform", "opacity"), bloco)
        # e as animações do JavaScript (Web Animations) também
        quadros = re.findall(r"(?:animar\(\w+|\.animate\()\s*,?\s*\[(.*?)\],", self.js, flags=re.S)
        self.assertGreater(len(quadros), 10)
        for bloco in quadros:
            for prop in re.findall(r"(\w+):", bloco):
                self.assertIn(prop, ("transform", "opacity", "offset", "easing"), bloco)

    def test_confete_com_limite_e_reduzir_movimento(self):
        self.assertRegex(self.js, r"LIMITE = \d+")
        self.assertIn("prefers-reduced-motion: reduce", self.js)
        self.assertIn("prefers-reduced-motion: reduce", self.css)
        self.assertIn('TOQUES = REDUZIDO ? 1 : 3', self.js)

    def test_leitor_de_tela_e_som_so_depois_do_toque(self):
        self.assertIn('setAttribute("aria-live", "polite")', self.js)
        self.assertIn("Sua pontuação agora", self.js)
        # o áudio só nasce dentro do toque (Som.acordar no clique), e pode ser desligado
        self.assertIn("Som.acordar();", self.js)
        self.assertNotRegex(self.js.split("var Som = {")[0], r"AudioContext")
        self.assertIn('"ls-bau-som"', self.js)

    def test_a_regra_nao_muda_um_pedido_so_no_ultimo_toque(self):
        # o baú chama o mesmo endereço de abrir, uma vez, e só depois do último toque
        self.assertEqual(self.js.count("R.config.urls.abrir"), 1)
        self.assertIn("abrirDeVez()", self.js)
        self.assertNotRegex(self.js, r"Math\.random\(\)[^;]*pontos")

    def test_o_bau_e_baixado_sob_demanda_com_volta_ao_antigo(self):
        self.assertIn("function carregarBau()", self.base)
        self.assertIn("mostrarPresente.semBau = true", self.base)

    def test_alvos_de_44px(self):
        self.assertIn(".rj-cartao--bau .rj-fechar { width: 44px; height: 44px;", self.css)
