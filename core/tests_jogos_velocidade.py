"""Os jogos rápidos (LEIA-ME-V10, seção 189).

O dono: "eu vejo que os jogos rodam devagar; acelere os jogos e faça rodar
rápido". Medido no site no ar, as causas e o que se garante aqui:

- o GZip do Django comprimia de novo, a cada pedido, o que já vem comprimido
  (o núcleo do emulador, as fotos): sem ganho, com processador do servidor e
  sem o Content-Length (o caso que deu errado: o fceumm-wasm.data saía MAIOR);
- o adiantamento do núcleo baixava a versão WebGL 2 e o emulador pedia a
  "legacy": o NES, o Game Boy e o GBA baixavam o núcleo duas vezes;
- as capas dos "parecidos" vinham inteiras (300 a 550 KB cada) para um quadro
  de 72 px;
- por trás do jogo em tela cheia a página seguia pintando (o desfoque do
  topo, o brilho das fotos, os carrosséis);
- a abertura de quatro segundos voltava a cada visita, antes de o jogo começar;
- o Automático dos gráficos reaprendia o aparelho a cada partida.
"""
import json
from pathlib import Path

from django.conf import settings
from django.http import FileResponse, HttpResponse
from django.test import RequestFactory, SimpleTestCase, TestCase
from django.urls import reverse

from . import tests_jogos_emulador
from .compressao import GZipSeletivoMiddleware, ja_comprimido
from .jogos_emulador import NUCLEOS_WEBGL2, SISTEMAS, nucleo_em_webgl2
from .models import JogoCadastrado

ESTATICOS = Path(settings.BASE_DIR) / "core" / "static"
TEMPLATES = Path(settings.BASE_DIR) / "core" / "templates"


def _ler(caminho):
    return (ESTATICOS / caminho).read_text(encoding="utf-8")


class CompressaoSeletivaTests(SimpleTestCase):
    """O que já vem comprimido passa como está; o resto continua comprimido."""

    def setUp(self):
        self.fabrica = RequestFactory()

    def _passar(self, caminho, resposta):
        pedido = self.fabrica.get(caminho, HTTP_ACCEPT_ENCODING="gzip, br")
        return GZipSeletivoMiddleware(lambda r: resposta)(pedido)

    def test_o_nucleo_do_emulador_sai_sem_comprimir_e_com_o_tamanho(self):
        """O caso que deu errado: o .data (já 7z) era comprimido de novo e perdia o Content-Length."""
        nucleo = ESTATICOS / "vendor" / "emulatorjs" / "data" / "cores" / "fceumm-legacy-wasm.data"
        resposta = FileResponse(nucleo.open("rb"), content_type="application/octet-stream")
        saida = self._passar("/static/vendor/emulatorjs/data/cores/fceumm-legacy-wasm.data", resposta)
        self.assertFalse(saida.has_header("Content-Encoding"))
        self.assertEqual(int(saida["Content-Length"]), nucleo.stat().st_size)
        saida.close()

    def test_foto_fora_do_static_tambem_passa_como_esta(self):
        resposta = HttpResponse(b"\x89PNG" + b"\x00" * 4000, content_type="image/png")
        saida = self._passar("/midia/banco/qualquer.png", resposta)
        self.assertFalse(saida.has_header("Content-Encoding"))

    def test_a_pagina_e_o_svg_continuam_comprimidos(self):
        for tipo in ("text/html; charset=utf-8", "image/svg+xml", "application/json"):
            resposta = HttpResponse(b"<p>jogo</p>" * 400, content_type=tipo)
            saida = self._passar("/jogos/", resposta)
            self.assertEqual(saida.get("Content-Encoding"), "gzip", tipo)

    def test_resposta_parcial_nao_e_comprimida(self):
        resposta = HttpResponse(b"x" * 5000, content_type="text/plain", status=206)
        self.assertFalse(self._passar("/jogos/x/rom/1/a.nes", resposta).has_header("Content-Encoding"))

    def test_os_tipos(self):
        for tipo in ("image/webp", "image/jpeg", "audio/mpeg", "video/mp4", "font/woff2", "application/zip",
                     "application/vnd.android.package-archive"):
            self.assertTrue(ja_comprimido(tipo), tipo)
        for tipo in ("text/html", "text/javascript", "application/json", "image/svg+xml", "application/wasm", ""):
            self.assertFalse(ja_comprimido(tipo), tipo)

    def test_o_site_usa_o_gzip_seletivo(self):
        self.assertIn("core.compressao.GZipSeletivoMiddleware", settings.MIDDLEWARE)
        self.assertNotIn("django.middleware.gzip.GZipMiddleware", settings.MIDDLEWARE)
        # antes do WhiteNoise, como o de antes (a ordem não mudou)
        self.assertLess(settings.MIDDLEWARE.index("core.compressao.GZipSeletivoMiddleware"),
                        settings.MIDDLEWARE.index("whitenoise.middleware.WhiteNoiseMiddleware"))


class NucleoCertoTests(TestCase):
    """O núcleo adiantado é o mesmo que o emulador pede (WebGL 2 ou "legacy")."""

    def test_a_lista_bate_com_os_relatorios_dos_nucleos(self):
        relatorios = ESTATICOS / "vendor" / "emulatorjs" / "data" / "cores" / "reports"
        pelos_relatorios = {"ppsspp"}  # o PSP só roda em WebGL 2 (requiresWebGL2 do emulador)
        for arquivo in relatorios.glob("*.json"):
            dados = json.loads(arquivo.read_text(encoding="utf-8"))
            if (dados.get("options") or {}).get("defaultWebGL2"):
                pelos_relatorios.add(arquivo.stem)
        self.assertEqual(set(NUCLEOS_WEBGL2), pelos_relatorios)

    def test_2d_vai_na_legacy_e_3d_no_webgl2(self):
        for codigo in ("nes", "gb", "gba", "pce", "atari2600"):
            self.assertFalse(nucleo_em_webgl2(SISTEMAS[codigo].nucleo), codigo)
        for codigo in ("psx", "n64", "nds", "psp"):
            self.assertTrue(nucleo_em_webgl2(SISTEMAS[codigo].nucleo), codigo)

    def test_a_pagina_e_o_reprodutor_levam_a_versao_do_nucleo(self):
        tests_jogos_emulador.EmuladorNoSiteTests.setUp(self)  # o jogo de PS1 dos testes do emulador
        config = tests_jogos_emulador.EmuladorNoSiteTests.config(self, self.client.get(reverse("jogo_emulador", args=["disco-teste"])))
        self.assertIs(config["webgl2"], True)
        JogoCadastrado.objects.filter(pk=self.jogo.pk).update(sistema="nes")
        html = self.client.get(reverse("jogo", args=["disco-teste"])).content.decode()
        inicio = html.index('<script id="jogoArquivos" type="application/json">') + len('<script id="jogoArquivos" type="application/json">')
        preparo = json.loads(html[inicio: html.index("</script>", inicio)])
        self.assertEqual((preparo["nucleo"], preparo["webgl2"]), ("fceumm", False))

    def test_os_dois_adiantamentos_seguem_o_emulador(self):
        self.assertIn('(webgl2 && info.webgl2 ? "" : "-legacy")', _ler("site/paginas/jogo-cadastrado.js"))
        self.assertIn('(webgl2 && config.webgl2 ? "" : "-legacy")', _ler("site/paginas/jogo-emulador.js"))


class PaginaLeveTests(SimpleTestCase):
    """As capas pequenas, a página que dorme atrás do jogo, o brilho e a abertura."""

    def test_as_capas_dos_parecidos_vem_reduzidas(self):
        from .templatetags.fotos import foto

        self.assertEqual(foto("/midia/banco/jogos/capas/Mario_4q67tq.jpg", 240), "/midia/banco/jogos/capas/Mario_4q67tq.jpg.w240.webp")
        self.assertIn("outro.capa|foto:240", (TEMPLATES / "jogo_cadastrado.html").read_text(encoding="utf-8"))
        self.assertIn("jogo.capa|foto:240", (TEMPLATES / "jogos.html").read_text(encoding="utf-8"))

    def test_a_pagina_dorme_atras_do_jogo(self):
        css = _ler("site/ls-base-fim.css")
        self.assertIn(".ls-fora-do-jogo *", css)
        self.assertIn("animation-play-state: paused !important", css)
        cadastrado = _ler("site/paginas/jogo-cadastrado.js")
        entrar = cadastrado[cadastrado.index("function entrarCheio()"):]
        self.assertIn("dormirResto(true)", entrar[: entrar.index("\n  }")])
        sair = cadastrado[cadastrado.index("function sairCheio("):]
        self.assertIn("dormirResto(false)", sair[: sair.index("\n  }")])
        # o que fica por cima do jogo (presentes, avisos, janelas) não dorme
        self.assertIn('el.tagName === "DIALOG" || el.hasAttribute("popover")', cadastrado)
        casa = _ler("site/arena/console.js")
        self.assertIn("this.dormirResto(true)", casa)
        self.assertIn("this.dormirResto(false)", casa)
        # os carrosséis de fotos não trocam (nem baixam a próxima) atrás do jogo
        self.assertIn('classList.contains("ls-jogando")', _ler("site/ls-giro.js"))

    def test_o_brilho_so_anda_na_tela_e_para(self):
        css = _ler("site/ls-reveal.css")
        self.assertIn("animation-iteration-count: 6", css)
        self.assertIn("html.ls-skeleton-vigiado .ls-img-skeleton:not(.is-na-tela)", css)
        js = _ler("site/ls-reveal.js")
        self.assertIn("vigiaDoBrilho.observe(img)", js)
        self.assertIn("vigiaDoBrilho.unobserve(img)", js)

    def test_a_abertura_uma_vez_a_cada_12_horas(self):
        js = _ler("site/paginas/intro-jogos.js")
        self.assertIn("var VALIDADE_VISTA = 12 * 3600 * 1000;", js)
        mostrar = js[js.index("function mostrar("):]
        self.assertLess(mostrar.index("vistaHaPouco(chave)"), mostrar.index("new Promise"))

    def test_o_automatico_lembra_do_aparelho(self):
        js = _ler("site/paginas/jogo-emulador.js")
        self.assertIn('var CHAVE_DEGRAU = "ls-graficos-degrau-v1";', js)
        self.assertIn("guardarDegrau(degrau);", js)
        self.assertIn('degrauInicial >= 3 ? "leve"', js)

    def test_descer_um_degrau_nao_recompila_o_filtro(self):
        # o caso que travava: o Automático descia de "padrão" para "médio" (o mesmo filtro)
        # e o shader era recompilado assim mesmo, um tranco no meio da partida
        js = _ler("site/paginas/jogo-emulador.js")
        aplicar = js[js.index("function aplicarGraficos("):]
        aplicar = aplicar[: aplicar.index("\n  }")]
        self.assertIn("filtro !== filtroAplicado", aplicar)
        self.assertLess(aplicar.index("filtro !== filtroAplicado"), aplicar.index('changeSettingOption("shader"'))
        self.assertIn("filtroAplicado = filtro;", aplicar)
        # o redimensionamento (o orçamento de pixels novo) continua em toda troca
        self.assertIn('dispatchEvent(new Event("resize"))', aplicar)

    def test_o_automatico_so_guarda_o_degrau_firme(self):
        # o caso que deu errado no teste: um tranco solto de 1 s descia dois degraus e o Leve
        # ficava guardado por um mês
        js = _ler("site/paginas/jogo-emulador.js")
        degrau = js[js.index("function irAoDegrau("):]
        degrau = degrau[: degrau.index("\n  }")]
        self.assertNotIn("guardarDegrau(", degrau)
        self.assertIn("amostrasQps = []; qpsAgora = null;", degrau)
        self.assertIn("Date.now() - Math.max(degrauDesde, jogandoDesde) >= 30000", js)
        self.assertIn("vigiaDoPeso.precisa = quadroPesado ? 3 : 4;", js)

    def test_a_foto_nao_agarra_o_jogo(self):
        # a foto do "Continuar de onde parou" copiava a tela do WebGL a cada 30 s, no meio da
        # partida (no teste, 0,6 a 1 s sem quadro a cada vez)
        js = _ler("site/paginas/jogo-emulador.js")
        self.assertNotIn("setInterval(renovarFoto", js)
        self.assertNotIn("setTimeout(renovarFoto", js)
        foto = js[js.index("function tirarFoto("):]
        foto = foto[: foto.index("\n  }")]
        self.assertIn("createImageBitmap(tela", foto)
        self.assertIn("convertToBlob", foto)
        self.assertLess(foto.index("createImageBitmap"), foto.index("toDataURL"))
        # a foto sai com o menu abrindo (o jogo pausa logo depois) e junto do save de 3 min
        menu = js[js.index("function abrirOpcoes("):]
        menu = menu[: menu.index("\n  }")]
        self.assertLess(menu.index("renovarFoto()"), menu.index("setTimeout(pausarAgora"))
        self.assertIn("renovarFoto().then(function () { salvarAgora(); });", js)

    def test_o_automatico_ve_a_tela_aos_solavancos(self):
        # o caso que deu errado: o celular lento pintava 26 a 52 batidas por segundo, aos pulos,
        # o marca-passo segurava a média acima de 45 e o Automático nunca descia um degrau
        js = _ler("site/paginas/jogo-emulador.js")
        self.assertIn("var telaAosTrancos = desenhos >= 20 && pulos >= 4 && pulos < desenhos * 0.8;", js)
        self.assertIn("var pesado = quadroPesado || lento || telaAosTrancos;", js)
        self.assertIn("!lento && !telaAosTrancos;", js)
        # as batidas contam pelo t do navegador (várias chamadas na mesma batida eram 200 "desenhos")
        desenho = js[js.index("return rafDoNavegador(function (t) {"):]
        desenho = desenho[: desenho.index("ritmo.agora = t;")]
        self.assertIn("if (t !== ritmo.agora) {", desenho)
        self.assertIn("t - ritmo.agora > 25) ritmo.pulos++", desenho)

    def test_as_falas_do_leitor_de_tela_nao_dormem(self):
        for caminho in ("site/paginas/jogo-cadastrado.js", "site/arena/console.js"):
            self.assertIn('el.hasAttribute("aria-live")', _ler(caminho), caminho)

    def test_sem_alert_nem_confirm(self):
        for caminho in ("site/paginas/jogo-cadastrado.js", "site/paginas/jogo-emulador.js", "site/paginas/intro-jogos.js",
                        "site/arena/console.js", "site/ls-reveal.js"):
            js = _ler(caminho)
            self.assertNotIn("alert(", js, caminho)
            self.assertNotIn("confirm(", js.replace("LSAviso.confirmar(", ""), caminho)
