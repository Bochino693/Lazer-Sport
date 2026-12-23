"""Os aplicativos em destaque, o nome embaixo de cada ícone e a ficha centrada (LEIA-ME-V10, seção 194).

O pedido do dono: "separe o que é app com destaque melhor, quando fechado no
tablet e celular deixe o que é cada um (...) no celular a 5ª opção do meio
poderia ser o gerador de espaço kids (...) nos cards, o id não está
centralizado". O desenho foi medido no navegador; aqui fica travado o que o
sustenta (dados SINTÉTICOS).
"""

import re
from pathlib import Path

from django.contrib.auth.models import Group, User
from django.test import SimpleTestCase, TestCase

from sistema_interno import menu
from sistema_interno.menu import apps_do_usuario, capacidades_da_funcao, menu_do_usuario

RAIZ = Path(__file__).resolve().parent
INTERNO = {"HTTP_HOST": "interno.testserver"}
MARCO = "OS APLICATIVOS EM DESTAQUE, O NOME EMBAIXO DE CADA ÍCONE E A FICHA"


def _secao():
    css = (RAIZ / "static" / "interno" / "interno_modern.css").read_text(encoding="utf-8")
    return re.sub(r"/\*.*?\*/", "", css[css.index(MARCO):], flags=re.S)


class AplicativosDoMenuTests(SimpleTestCase):
    def rotas(self, funcao):
        return [item.rota for item in apps_do_usuario(capacidades_da_funcao(funcao))]

    def test_cada_funcao_ve_so_os_aplicativos_que_abre(self):
        self.assertEqual(self.rotas("vendas")[0], "arquiteto")
        self.assertEqual(self.rotas("gestao")[0], "arquiteto")
        self.assertEqual(self.rotas("ambulante")[0], "arquiteto")
        # quem fabrica não projeta: o destaque é o projeto aprovado
        self.assertEqual(self.rotas("producao")[0], "projetos_producao")
        for funcao in ("producao", "criacao", "financeiro"):
            self.assertNotIn("arquiteto", self.rotas(funcao), funcao)
        for funcao in ("producao", "criacao", "vendas", "ambulante", "financeiro", "gestao"):
            self.assertNotIn("jogos_inner", self.rotas(funcao), funcao)

    def test_o_quadro_tem_todos_os_aplicativos_do_mapa_e_so_eles(self):
        do_mapa = {item.rota for bloco in menu.BLOCOS.values() for item in bloco if item.app}
        self.assertEqual(do_mapa, set(menu.APPS))
        for bloco in menu.BLOCOS.values():
            for item in bloco:
                if item.app:
                    self.assertTrue(item.frase, item.titulo)

    def test_o_aplicativo_nao_se_repete_na_lista_de_telas(self):
        for funcao in ("producao", "vendas", "gestao", "criacao"):
            for grupo in menu_do_usuario(capacidades_da_funcao(funcao)):
                self.assertFalse([i.titulo for _, itens in grupo.telas for i in itens if i.app])
                self.assertFalse([nome for nome, itens in grupo.telas if not itens], "bloco vazio")

    def test_todo_icone_tem_um_nome_curto_que_cabe_embaixo_dele(self):
        for bloco in menu.BLOCOS.values():
            for item in bloco:
                # duas linhas de até 13 letras: é o que a lateral de 92px comporta
                self.assertLessEqual(max(map(len, item.nome_curto.split())), 13, item.titulo)
                self.assertLessEqual(len(item.nome_curto), 22, item.titulo)

    def test_o_nome_e_montar_espaco_kids_3d(self):
        (item,) = [i for bloco in menu.BLOCOS.values() for i in bloco if i.rota == "arquiteto"]
        self.assertEqual(item.titulo, "Montar espaço kids 3D")
        for arquivo in ("arquiteto_lista", "arquiteto_editor", "arquiteto_producao", "pedidos_projeto3d_inner"):
            texto = (RAIZ / "templates" / f"{arquivo}.html").read_text(encoding="utf-8")
            texto = re.sub(r"\{% comment %\}.*?\{% endcomment %\}|\{#.*?#\}", "", texto, flags=re.S)
            self.assertNotIn("Arquiteto 3D", texto, arquivo)


class AbaDoMeioTests(TestCase):
    def barra(self, *funcoes, superusuario=False):
        nome = "aba-" + ("-".join(funcoes) or "dono")
        pessoa = (User.objects.create_superuser if superusuario else User.objects.create_user)(nome, f"{nome}@exemplo.invalid", "senha-de-teste")
        for funcao in funcoes:
            pessoa.groups.add(Group.objects.get_or_create(name=funcao)[0])
        self.client.force_login(pessoa)
        html = self.client.get("/minha-conta/", **INTERNO).content.decode()
        barra = html[html.index('<nav class="ls-abas"'):]
        return re.findall(r"</i>\s*<span>([^<]+)</span>", barra[:barra.index("</nav>")])

    def test_quem_projeta_tem_cinco_abas_e_o_espaco_kids_no_meio(self):
        abas = self.barra(superusuario=True)
        self.assertEqual(len(abas), 5)
        self.assertEqual(abas[2], "Espaço kids")
        self.assertEqual((abas[0], abas[-1]), ("Início", "Menu"))

    def test_sem_mouse_a_aba_do_meio_continua_acesa_e_o_selo_nao_cobre_o_icone(self):
        css = _secao()
        self.assertIn(".ls-abas .ls-aba--meio:not(.ativa):hover{color:var(--acento-texto)}", css)
        self.assertRegex(css, r"\.ls-aba-selo\{[^}]*right:auto;left:calc\(50% \+ \d+px\)\}")


class FichaCentradaTests(SimpleTestCase):
    def test_rotulo_e_valor_no_mesmo_eixo(self):
        css = _secao()
        self.assertIn('.ls-visao-alvo[data-visao="cards"] .ls-visao-tabela tbody td{text-align:center!important}', css)
        self.assertRegex(css, r"@media \(max-width:1199px\)\{\s*\.ls-content \.ls-commercial-table tbody td\{text-align:center!important")
        # o código da proposta é uma caixa: não segue o text-align
        self.assertRegex(css, r"\.ls-orc-codigo[^{]*\{margin-inline:auto\}")

    def test_o_botao_com_nome_nao_se_espreme_no_canto(self):
        self.assertRegex(_secao(), r'td\[data-rotulo="Ações"\]:has\(>\.btn\)\{\s*position:static!important;grid-column:1/-1')

    def test_so_variaveis_do_tema(self):
        css = _secao()
        self.assertEqual(re.findall(r"#[0-9a-fA-F]{3,8}\b", css), [])
        self.assertNotIn("rgb(", css.replace("rgba(var(", ""))
