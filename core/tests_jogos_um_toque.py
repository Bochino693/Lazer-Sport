"""Um toque em Jogar já é a tela cheia, e as opções ficam num botão discreto (LEIA-ME-V10, seção 187).

O dono reclamou que o jogo "de primeira não entra na tela cheia, sempre abre as
opções do jogo" e pediu algo "mais reservado e conciso". O que se garante aqui:

- o console comum (NES, SNES, PS1...) roda no palco da própria página do jogo: o
  toque em Jogar não troca de página (o gesto se perdia e era preciso um segundo
  Jogar); só PSP e DOS, que precisam da página isolada, saem para ela;
- as opções ficam num botão de três pontinhos, fechado, com um menu curto
  (Tela cheia, Comandos, Presentes, Sair do jogo) -- nada abre sozinho;
- o reprodutor do emulador tem o mesmo botão, e o menu do EmulatorJS fica
  escondido até a pessoa pedir "Salvar e ajustes";
- o aviso de deitar o celular é um recado pequeno, não uma tela por cima do jogo;
- os ícones novos existem no Font Awesome do site.
"""
from pathlib import Path

from django.conf import settings
from django.test import TestCase
from django.urls import reverse

from .models import JogoCadastrado
from . import tests_jogos_emulador
from .tests_jogos_cadastrados import BaseJogos  # só a base (sem testes): importar a classe dos testes rodaria tudo de novo

ESTATICOS = Path(settings.BASE_DIR) / "core" / "static"


def _ler(caminho):
    return (ESTATICOS / caminho).read_text(encoding="utf-8")


class ConsoleNoPalcoTests(TestCase):
    """O console comum abre no palco da página; PSP e DOS, na página isolada."""

    def setUp(self):
        tests_jogos_emulador.EmuladorNoSiteTests.setUp(self)  # o mesmo jogo de PS1 dos testes do emulador

    def test_o_console_comum_nao_troca_de_pagina_ao_jogar(self):
        html = self.client.get(reverse("jogo", args=["disco-teste"])).content.decode()
        self.assertIn('data-jogo-emulador="1"', html)
        self.assertNotIn("data-jogo-tela-propria", html)  # o caso que deu errado: todo console saía da página
        # o menu discreto: fechado até o toque
        self.assertIn("data-jogo-mais hidden", html)
        self.assertIn('data-jogo-menu role="menu" aria-label="Opções do jogo" hidden', html)

    def test_psp_continua_na_pagina_isolada(self):
        JogoCadastrado.objects.filter(pk=self.jogo.pk).update(sistema="psp")
        self.assertContains(self.client.get(reverse("jogo", args=["disco-teste"])), 'data-jogo-tela-propria="1"')

    def test_o_reprodutor_tem_o_botao_discreto_e_o_menu_fechado(self):
        html = self.client.get(reverse("jogo_emulador", args=["disco-teste"])).content.decode()
        self.assertIn('class="pl-mais" data-pl-mais', html)
        self.assertIn('aria-controls="pl-opcoes"', html)
        self.assertIn('id="pl-opcoes" data-pl-barra', html)
        menu = html[html.index('id="pl-opcoes"'):]
        self.assertIn("hidden", menu[: menu.index(">")])  # o menu nasce fechado
        for item in ("data-pl-tela-cheia", "data-pl-menu", "data-pl-voltar", "Sair do jogo", "Salvar e ajustes"):
            self.assertIn(item, html)
        # o recado de deitar o celular: curto, sem a tela inteira com botão
        self.assertIn("Deite o celular", html)
        self.assertNotIn("Jogar em pé assim mesmo", html)
        self.assertNotIn("{#", html)


class JogoHtmlUmToqueTests(BaseJogos):
    """O jogo HTML5 cadastrado: o Jogar entra em tela cheia e o menu é curto."""

    def test_o_menu_do_jogo_e_curto_e_fechado(self):
        self.salvo()
        html = self.client.get(reverse("jogo", args=["corrida-maluca"])).content.decode()
        self.assertIn('aria-label="Opções do jogo"', html)
        menu = html[html.index('data-jogo-menu role="menu"'):]
        menu = menu[: menu.index("</div>")]
        for item in ("data-jogo-tela-cheia", "data-jogo-comandos-botao", "data-jogo-presentes hidden", "data-jogo-sair"):
            self.assertIn(item, menu)
        self.assertEqual(menu.count('role="menuitem"'), 4)
        # os botões soltos por cima do jogo saíram
        self.assertNotIn('class="jc-tela-cheia"', html)
        self.assertNotIn('class="jc-comandos-botao"', html)
        self.assertNotIn("{#", html)

    def test_o_indice_da_biblioteca_diz_quem_e_cadastrado(self):
        """O app /jogos/ manda o jogo cadastrado já jogando (?jogar=1); os da casa, não."""
        self.salvo()
        indice = self.client.get(reverse("jogos")).context["indice_busca"]
        self.assertTrue(next(j for j in indice if j["slug"] == "corrida-maluca")["cadastrado"])
        self.assertFalse(next(j for j in indice if j["slug"] == "super-boxing")["cadastrado"])


class ScriptsDoUmToqueTests(TestCase):
    """O que só o navegador executa: as peças que o conserto usa continuam lá."""

    def test_a_pagina_do_jogo_pede_a_tela_cheia_no_proprio_toque(self):
        js = _ler("site/paginas/jogo-cadastrado.js")
        self.assertIn("function entrarCheio()", js)
        self.assertIn("requestFullscreen", js)
        self.assertIn("jogar=1", js)            # o reprodutor começa sozinho, sem segundo Jogar
        self.assertIn("window.LSPalcoJogo", js)  # a ponte para o reprodutor no palco
        self.assertIn("popstate", js)            # o voltar do celular sai da tela cheia

    def test_o_reprodutor_fecha_o_menu_do_emulador_e_comeca_sozinho(self):
        js = _ler("site/paginas/jogo-emulador.js")
        self.assertIn("function fecharMenuDoEmulador()", js)
        self.assertIn("is-menu-emulador", js)
        self.assertIn("window.parent.LSPalcoJogo", js)
        self.assertNotIn("Em Comandos, lá em cima", js)  # o aviso do começo saiu
        css = _ler("site/paginas/jogo-emulador.css")
        self.assertIn(".pl:not(.is-menu-emulador) .ejs_menu_bar", css)

    def test_o_app_e_a_maquina_da_casa_tambem(self):
        self.assertIn("jogar=1", _ler("site/paginas/app-jogos.js"))
        console = _ler("site/arena/console.js")
        self.assertIn("console-gabinete--cheio", console)
        self.assertIn("this.telaCheia(true)", console)
        self.assertIn("console-gabinete--cheio", _ler("site/paginas/jogos.css"))

    def test_sem_alert_nem_confirm(self):
        for caminho in ("site/paginas/jogo-cadastrado.js", "site/paginas/jogo-emulador.js",
                        "site/paginas/app-jogos.js", "site/arena/console.js"):
            js = _ler(caminho)
            self.assertNotIn("alert(", js, caminho)
            self.assertNotIn("confirm(", js.replace("LSAviso.confirmar(", ""), caminho)

    def test_os_icones_do_menu_existem_no_site(self):
        icones = set(_ler("vendor/fontawesome-site/icones.txt").split())
        for icone in ("fa-ellipsis", "fa-expand", "fa-compress", "fa-gamepad", "fa-star", "fa-arrow-right-from-bracket"):
            self.assertIn(icone, icones)
