"""Tudo o que o painel desenha por cima tem a cor do tema (LEIA-ME, seção 199).

O dono abriu o menu de três pontos de um projeto e viu um retângulo branco
do Bootstrap no meio do painel roxo: "tem vários dropdowns, entre outros
elementos que se perdem nesse estilo mãe". O Bootstrap não conhece os
nossos temas; cada peça dele que ninguém vestiu nasce branca, com texto
cinza, e só se descobre abrindo.

A roupa mora num lugar só (`interno_modern.css`, seção 199). Estes testes
reprovam:

  1. peça do Bootstrap sem cor de tema, ou com cor escrita à mão;
  2. cor fixa numa folha do painel -- inclusive as de jogos, objetos 3D e
     montagem, que eram azuis e marrons em qualquer tema;
  3. apagar com `opacity` o que ainda se lê, e exemplo de campo no cinza do
     navegador;
  4. foco que não aparece, ou que aparece duas vezes;
  5. menu que no celular não vira a folha de baixo.

Cada regra tem o seu caso que falha: a regra que aprova tudo não vigia nada.
"""

import re
from pathlib import Path

from django.test import SimpleTestCase

from .tests_temas import FOLHA, RAIZ, TEMAS, sem_comentarios, tokens_do_tema

ESTATICOS = RAIZ / "static" / "interno"
GESTAO = RAIZ.parent / "core" / "static" / "site" / "paginas"

#: O que o Bootstrap pinta sozinho em cada peça: o fundo, o texto, a borda.
PECAS = {
    ".dropdown-menu": ("bg", "color", "border-color", "link-color", "link-hover-color", "link-hover-bg",
                       "link-active-color", "link-active-bg", "link-disabled-color", "divider-bg", "header-color"),
    ".modal": ("bg", "color", "border-color", "header-border-color", "footer-border-color", "footer-bg"),
    ".modal-backdrop": ("backdrop-bg",),
    ".offcanvas": ("bg", "color", "border-color"),
    ".popover": ("bg", "border-color", "header-bg", "header-color", "body-color"),
    ".tooltip": ("bg", "color"),
    ".toast": ("bg", "color", "border-color", "header-bg", "header-color"),
    ".pagination": ("bg", "color", "border-color", "hover-bg", "hover-color", "active-bg", "active-color",
                    "disabled-bg", "disabled-color"),
    ".progress": ("bg", "bar-bg", "bar-color"),
    ".list-group": ("bg", "color", "border-color", "active-bg", "active-color", "disabled-bg", "disabled-color"),
    ".accordion": ("bg", "color", "border-color", "btn-bg", "btn-color", "active-bg", "active-color"),
}
#: O nome que o Bootstrap dá às variáveis de cada peça.
PREFIXO = {".modal-backdrop": "", ".dropdown-menu": "dropdown-"}

#: Folhas do painel em que nenhuma cor é escrita à mão.
FOLHAS_DO_TEMA = (
    "gestao_integrada.css", "campanhas.css", "games.css", "assinaturas.css", "avaliacao-setores.css",
    "avisos-janela.css", "avisos-resolver.css", "dados-contrato.css", "importacao-word.css",
    "lista-montagem.css", "metricas_vendas.css", "notas-entrada.css", "os-automatizador.css",
    "recompensas-jogos.css", "restaurar-fotos.css", "transportadoras.css", "arquiteto/lista.css",
    "arquiteto/oficina.css", "arquiteto/espaco-ou-objeto.css",
)


#: As folhas do painel e das telas de gestão que dizem como algo desliga ou acende.
def folhas_vigiadas():
    nomes = [ESTATICOS / n for n in FOLHAS_DO_TEMA + ("interno_modern.css", "objetos3d.css")]
    nomes += [ESTATICOS / "arquiteto" / n for n in ("arquiteto.css", "campo-cliente.css", "opcoes.css")]
    return nomes + sorted(GESTAO.glob("gestao-*_adm.css")) + [GESTAO / "gestao-analises.css"]


def regras(css):
    """(seletor, corpo) de cada regra, sem entrar em conta de @media."""
    for m in re.finditer(r"([^{}]+)\{([^{}]*)\}", sem_comentarios(css)):
        yield re.sub(r"\s+", " ", m.group(1)).strip(), m.group(2)


def variaveis_da_peca(css, peca):
    achadas = {}
    for seletor, corpo in regras(css):
        if peca in [parte.strip() for parte in seletor.split(",")]:
            achadas.update(re.findall(r"(--bs-[a-z-]+)\s*:\s*([^;]+)", corpo))
    return achadas


def pecas_sem_tema(css, donos):
    """As peças do Bootstrap que nasceriam com a cor dele, e não a do painel."""
    faltas = []
    for peca, papeis in PECAS.items():
        achadas = variaveis_da_peca(css, peca)
        prefixo = PREFIXO.get(peca, peca[1:] + "-")
        for papel in papeis:
            nome = f"--bs-{prefixo}{papel}"
            valor = achadas.get(nome)
            if valor is None:
                faltas.append(f"{peca} sem {nome}")
            elif not set(re.findall(r"var\((--[a-z0-9-]+)", valor)) & donos:
                faltas.append(f"{peca}: {nome} é {valor}, e não uma cor do tema")
    return faltas


def cores_a_mao(css):
    limpo = sem_comentarios(css)
    return re.findall(r"#[0-9a-fA-F]{3,8}\b(?![^{}]*\{)", limpo) + re.findall(r"rgba?\(\s*255\s*,\s*255\s*,\s*255[^)]*\)", limpo)


# Fora da conta: a base pinta o primeiro quadro antes de a folha chegar; entrar, sair,
# erro e acesso negado abrem sem o tema do painel; a das estatísticas é de outra frente.
TELAS_SOLTAS = {"base_inner.html", "login_inner.html", "logout_inner.html", "erro_temporario_inner.html",
                "acesso_negado.html", "estatisticas_gerais.html"}

DESLIGADO = re.compile(r":disabled|\.disabled\b|\[disabled|aria-disabled=")


def desligados_por_opacidade(css):
    return [seletor for seletor, corpo in regras(css)
            if DESLIGADO.search(seletor) and re.search(r"(?<![-\w])opacity\s*:\s*0?\.\d", corpo)]


class ComponentesDoTemaTests(SimpleTestCase):

    @classmethod
    def setUpClass(cls):
        super().setUpClass()
        cls.css = FOLHA.read_text(encoding="utf-8")
        cls.limpo = sem_comentarios(cls.css)
        cls.donos = set.intersection(*(set(tokens_do_tema(cls.limpo, t)) for t in TEMAS))

    def test_toda_peca_do_bootstrap_tem_cor_de_tema(self):
        self.assertEqual(pecas_sem_tema(self.css, self.donos), [])

    def test_a_regra_reprova_peca_sem_roupa_e_cor_fixa(self):
        """O menu como estava: só o recuo, e a cor por conta do Bootstrap."""
        antiga = ".dropdown-menu{--bs-dropdown-padding-x:7px;--bs-dropdown-color:#212529}"
        faltas = pecas_sem_tema(antiga, self.donos)
        self.assertIn(".dropdown-menu sem --bs-dropdown-bg", faltas)
        self.assertTrue([f for f in faltas if "--bs-dropdown-color é #212529" in f])
        self.assertIn(".modal sem --bs-modal-bg", faltas)
        # cor "do tema" que não existe nos três temas também não vale
        self.assertTrue(pecas_sem_tema(".tooltip{--bs-tooltip-bg:var(--so-na-lua)}", self.donos))

    def test_as_cores_gerais_do_bootstrap_apontam_para_o_tema(self):
        """`.text-muted`, `.bg-light`, links, tabela, borda: uma ponte só."""
        ponte = dict(re.findall(r"(--bs-[a-z-]+)\s*:\s*([^;]+);", self.limpo))
        for nome in ("body-color", "body-bg", "secondary-color", "secondary-bg", "tertiary-color", "border-color",
                     "link-color", "primary", "success", "info", "warning", "danger", "light", "dark",
                     "success-text-emphasis", "warning-text-emphasis", "danger-text-emphasis"):
            with self.subTest(nome=nome):
                self.assertRegex(ponte.get(f"--bs-{nome}", ""), r"^var\(--[a-z0-9-]+\)$")

    def test_menu_feito_a_mao_usa_a_mesma_superficie(self):
        flutuantes = next(corpo for seletor, corpo in regras(self.css)
                          if seletor.startswith(".ls-tema-painel,") and "sombra-flutua" in corpo
                          and all(menu in seletor for menu in (
                              ".ls-avisos-painel", ".ls-equipe-painel", ".ls-atalho-painel", ".ls-busca-painel",
                              ".ls-action-fab-menu")))
        self.assertIn("background:var(--flutua)", flutuantes)
        self.assertIn("border-color:var(--line-forte)", flutuantes)

    def test_a_roupa_do_select_nao_mostra_o_que_a_tela_escondeu(self):
        """`display` com peso de id num estilo geral ressuscita campo escondido."""
        pesados = [seletor for seletor, corpo in regras(self.css)
                   if re.match(r"\.ls-body select", seletor) and "::" not in seletor and "option" not in seletor
                   and re.search(r"(?<![-\w])display\s*:", corpo)]
        self.assertEqual(pesados, [])
        self.assertIn(":where(.ls-body) select:where(:not([multiple],[size],[hidden])){display:inline-flex}", self.limpo)
        self.assertIn(":is(option,optgroup)[hidden]{display:none!important}", self.limpo)

    def test_nenhuma_folha_do_painel_escreve_cor_a_mao(self):
        for nome in FOLHAS_DO_TEMA:
            with self.subTest(folha=nome):
                self.assertEqual(cores_a_mao((ESTATICOS / nome).read_text(encoding="utf-8")), [])
        self.assertEqual(len(cores_a_mao(".a{color:#123;background:rgba(255, 255, 255,.1)}#abc{color:red}")), 2)

    def test_o_estilo_dentro_da_tela_tambem_usa_o_tema(self):
        """Quatro quadros marrons na ordem de produção moravam num <style> do template,
        onde a conferência das folhas não chegava."""
        vistas = 0
        for pasta in (RAIZ / "templates", RAIZ.parent / "core" / "templates" / "gestao"):
            for tela in pasta.glob("*.html"):
                if tela.name in TELAS_SOLTAS:
                    continue
                estilo = sem_comentarios("".join(re.findall(r"<style.*?</style>", tela.read_text(encoding="utf-8"), re.S)))
                vistas += bool(estilo)
                with self.subTest(tela=tela.name):
                    self.assertEqual(cores_a_mao(estilo), [])
                    self.assertNotRegex(estilo, r"backdrop-filter\s*:\s*(?!none)")
        self.assertGreater(vistas, 5)

    def test_nada_atras_de_janela_vira_nevoa(self):
        """O véu escurece; borrar o que está atrás era metade do "estilo cobrindo tudo"."""
        for folha in folhas_vigiadas():
            with self.subTest(folha=folha.name):
                self.assertNotRegex(sem_comentarios(folha.read_text(encoding="utf-8")), r"backdrop-filter\s*:\s*(?!none)")


class OQueSeLeTests(SimpleTestCase):

    @classmethod
    def setUpClass(cls):
        super().setUpClass()
        cls.css = sem_comentarios(FOLHA.read_text(encoding="utf-8"))

    def test_o_exemplo_do_campo_tem_cor_em_todo_campo(self):
        """Só o `.form-control` tinha: 69 dos 107 exemplos saíam no cinza do navegador."""
        self.assertRegex(self.css, r"(?m)^::placeholder\{color:var\(--muted\);opacity:1[;}]")

    def test_desligado_nao_e_apagado(self):
        """`opacity:.45` leva junto a letra, que então ninguém lê."""
        for folha in folhas_vigiadas():
            with self.subTest(folha=folha.name):
                self.assertEqual(desligados_por_opacidade(folha.read_text(encoding="utf-8")), [])
        self.assertEqual(desligados_por_opacidade(".x:disabled{opacity:.45}.y:disabled{opacity:1}.z{opacity:.5}"), [".x:disabled"])

    def test_o_item_desligado_diz_por_que(self):
        self.assertIn("content:attr(data-porque)", self.css)
        jogos = (RAIZ / "templates" / "jogos_inner.html").read_text(encoding="utf-8")
        self.assertIn('data-porque="Ligue o jogo para abrir a página"', jogos)

    def test_reserva_calada_nao_esconde_token_que_nao_existe(self):
        """`var(--ls-texto-2, rgba(…))`: o token nunca existiu, e a reserva
        pintava a paginação com 3,5:1 no tema claro sem ninguém perceber."""
        definidos = set(re.findall(r"(--[a-z0-9-]+)\s*:", self.css))
        reservas = set(re.findall(r"var\(\s*(--ls-[a-z0-9-]+)\s*,", self.css))
        # medida que o JavaScript escreve na hora (altura da tela, teclado)
        script = "".join(f.read_text(encoding="utf-8") for f in sorted(ESTATICOS.glob("*.js")))
        orfas = sorted(r for r in reservas - definidos if r not in script)
        self.assertEqual(orfas, [])


class UmFocoSoTests(SimpleTestCase):
    """O campo em foco acende uma vez: na moldura, ou nele mesmo."""

    def test_o_contorno_geral_sai_do_campo(self):
        css = sem_comentarios(FOLHA.read_text(encoding="utf-8"))
        campo = r':is\(textarea,select,input:not\([^)]*\)\):focus-visible'
        self.assertRegex(css, r"\.ls-body " + campo + r"\{outline:0!important\}")
        molduras = re.search(r"\.ls-body :is\(([^)]*)\) input:is\(:focus,:focus-visible\)\{outline:0!important;box-shadow:none!important\}", css)
        self.assertIsNotNone(molduras)
        for moldura in (".ls-busca-campo", ".aql-busca", ".aql-numero"):
            self.assertIn(moldura, molduras.group(1))

    def test_na_gestao_o_foco_pesa_mais_que_o_campo_parado(self):
        """A regra do campo parado tinha três `:not()` a mais e ganhava: na
        gestão inteira, clicar na busca não mudava nada na tela."""
        css = sem_comentarios((ESTATICOS / "gestao_integrada.css").read_text(encoding="utf-8"))
        parado = '.gestao-integrada .ls-content input:not([type="checkbox"]):not([type="radio"]):not([type="file"])'
        corpos = [corpo for seletor, corpo in regras(css) if parado + ":focus" in seletor]
        self.assertTrue(corpos)
        self.assertIn("border-color:var(--acento-texto)!important", corpos[0])
        self.assertIn("box-shadow:0 0 0 3px", corpos[0])


#: Janelas que descem 100% para fechar, e o invólucro que some com `hidden`.
SOMEM_COM_HIDDEN = {
    ".ls-doc-folha-caixa": ".ls-doc-folha[hidden]",
    ".ls-osdoc-cartao": ".ls-osdoc[hidden]",
    ".ls-fq-folha-caixa": ".ls-fq-folha[hidden]",
    ".ls-imp-decisao-cartao": ".ls-imp-body [hidden]",
}
#: Barras presas à tela o tempo todo, por cima do que rola.
BARRAS_PRESAS = (".ls-sidebar", ".ls-topbar", ".ls-abas", ".modal-footer", ".client-modal-footer",
                 ".modal-dialog-scrollable .modal-footer", ".ls-imp-progresso")


def pintam_mesmo_fechados(css):
    """O que fecha saindo da tela, mas deixa a sombra em cima do conteúdo."""
    fora, sombra, somem = set(), set(), set()
    for seletor, corpo in regras(css):
        partes = [p.strip() for p in seletor.split(",")]
        if re.search(r"transform\s*:\s*translate(?:X|Y)?\(\s*-?1\d\d(?:\.\d+)?%", corpo):
            fora.update(partes)
        if re.search(r"box-shadow\s*:\s*(?!none|inset)", corpo):
            sombra.update(partes)
        if re.search(r"display\s*:\s*none", corpo):
            somem.update(partes)
    return sorted(p for p in fora & sombra if SOMEM_COM_HIDDEN.get(p) not in somem)


def barras_com_sombra(css):
    return sorted({p.strip() for seletor, corpo in regras(css) for p in seletor.split(",")
                   if p.strip() in BARRAS_PRESAS and re.search(r"box-shadow\s*:\s*(?!none|inset)", corpo)})


class NadaPintaSobreOConteudoTests(SimpleTestCase):
    """A sombra do menu lateral escurecia 80 px de TODA tela, com ele fechado.

    No celular o menu fechado fica a 6 px da borda, do lado de fora, e a
    sombra de 60 px entrava na tela; no computador, caía na primeira coluna
    de cartões. A barra do topo fazia o mesmo com os 32 px de baixo dela.
    Preso ou fechado: separa pela linha. Sombra é de quem está ABERTO por cima.
    """

    def folhas(self):
        return [(f.name, f.read_text(encoding="utf-8")) for f in folhas_vigiadas()
                + [ESTATICOS / "documento-assinatura.css"]]

    def test_fechado_nao_deixa_sombra_na_tela(self):
        for nome, css in self.folhas():
            with self.subTest(folha=nome):
                self.assertEqual(pintam_mesmo_fechados(css), [])

    def test_barra_presa_separa_pela_linha(self):
        for nome, css in self.folhas():
            with self.subTest(folha=nome):
                self.assertEqual(barras_com_sombra(css), [])

    def test_a_regra_reprova_o_menu_como_era(self):
        antigo = (".ls-sidebar{border-right:1px solid red;box-shadow:20px 0 60px rgba(var(--sombra-rgb),.25)}"
                  "@media(max-width:960px){.ls-sidebar{transform:translateX(-102%)}.ls-sidebar.open{transform:none}}")
        self.assertEqual(pintam_mesmo_fechados(antigo), [".ls-sidebar"])
        self.assertEqual(barras_com_sombra(antigo), [".ls-sidebar"])
        # folha que desce 100% sem `hidden` no invólucro também pinta
        self.assertTrue(pintam_mesmo_fechados(".ls-osdoc-cartao{transform:translateY(100%);box-shadow:0 -9px 30px red}"))

    def test_aberto_por_cima_continua_com_sombra(self):
        css = dict(regras(FOLHA.read_text(encoding="utf-8")))
        for aberto in (".ls-sidebar.open", ".ls-sidebar.expandida"):
            self.assertIn("box-shadow:var(--sombra-flutua)", css[aberto])


class MenusNoCelularTests(SimpleTestCase):
    """Todo menu de três pontos vira a mesma folha de baixo."""

    def test_o_menu_do_bootstrap_vira_folha_no_estilo_comum(self):
        css = sem_comentarios(FOLHA.read_text(encoding="utf-8"))
        corpo = re.search(r"\.dropdown-menu\.show\{([^}]*)\}", css[css.rindex("@media (max-width:760px){\n  .dropdown-menu.show{"):]).group(1)
        for trecho in ("position:fixed!important", "inset:auto 0 0 0!important", "transform:none!important",
                       "env(safe-area-inset-bottom", "var(--veu-folha)"):
            self.assertIn(trecho, corpo)
        self.assertRegex(css, r"\.dropdown-item,\.ls-menu-item\{\s*min-height:44px")

    def test_a_folha_sobe_acima_de_tudo_e_segura_o_toque(self):
        js = (ESTATICOS / "ls-menus.js").read_text(encoding="utf-8")
        for trecho in ('"shown.bs.dropdown"', '"hide.bs.dropdown"', "showPopover", "hidePopover", "(max-width:760px)"):
            self.assertIn(trecho, js)
        base = (RAIZ / "templates" / "base_inner.html").read_text(encoding="utf-8")
        self.assertEqual(base.count("interno/ls-menus.js"), 1)

    def test_no_computador_o_menu_de_acoes_abre_inteiro(self):
        """O teto fixo de 440px escondia o "Excluir" com meia tela sobrando."""
        corpo = re.search(r"(?m)^\.ls-action-fab-menu\{([^}]*)\}", sem_comentarios(FOLHA.read_text(encoding="utf-8"))).group(1)
        self.assertIn("max-height:calc(var(--ls-vh) - 20px)", corpo)
        painel = (ESTATICOS / "painel.js").read_text(encoding="utf-8")
        self.assertIn("ancora.left - caixa.width - 8", painel, "sem lugar embaixo nem em cima, abre ao lado do botão")

    def test_todo_menu_de_acoes_se_veste_de_folha(self):
        """O comportamento é provado no DOM (tests_js/cartao_acoes.cjs)."""
        listas = (ESTATICOS / "ls-listas.js").read_text(encoding="utf-8")
        self.assertIn("vestirAcoes(escopo);", listas)
        painel = (ESTATICOS / "painel.js").read_text(encoding="utf-8")
        self.assertIn("global.LSVisao.vestirAcoes(escopo)", painel)


class NomeDoIconeTests(SimpleTestCase):
    """O "do portal" fantasma, meio apagado, em cima de "Nome do projeto".

    Era o balão com o nome do ícone do menu fechado ("Jogos do portal"):
    abria no instante em que o ponteiro passava e sumia desbotando, por cima
    do formulário. Agora é sólido do primeiro ao último instante, só abre
    com o ponteiro parado, e não repete nome que já está escrito.
    """

    def test_o_balao_e_solido_e_nao_desbota(self):
        css = sem_comentarios(FOLHA.read_text(encoding="utf-8"))
        corpos = "".join(corpo for seletor, corpo in regras(css) if ".ls-dica-trilho" in seletor)
        self.assertIn("background:var(--flutua)", corpos)
        self.assertNotIn("transition", corpos)
        self.assertNotRegex(corpos, r"(?<![-\w])opacity\s*:\s*0")

    def test_o_balao_espera_e_nao_repete(self):
        js = (ESTATICOS / "ls-trilho.js").read_text(encoding="utf-8")
        demora = int(re.search(r"var DEMORA = (\d+)", js).group(1))
        self.assertGreaterEqual(demora, 250)
        self.assertIn("clearTimeout(espera)", js)
