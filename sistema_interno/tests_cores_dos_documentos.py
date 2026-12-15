"""As cores legíveis das folhas (LEIA-ME-V10, seção 175).

O dono: "acho as letras cinzas um pouco opacas nos documentos; use cores
melhores para combinar e ser bem legível, com o azul forte vindo de fora."

Seguram: a paleta mora em variáveis no topo da folha (assinatura.css e
orcamento_publico.css), o azul é o mesmo dos títulos e linhas (#071d68),
toda tinta de texto passa o AA (4,5:1) sobre o papel branco, o cinza claro
de antes (#7c8ca5, 3,4:1) não volta, os rótulos em caixa-alta usam o azul
e a impressão não tem cinza que some no papel.
"""

import re
from pathlib import Path

from django.test import SimpleTestCase

RAIZ = Path(__file__).resolve().parent.parent
FOLHA = RAIZ / "core/static/site/paginas/assinatura.css"
PROPOSTA = RAIZ / "core/static/site/paginas/orcamento_publico.css"
RODAPE = RAIZ / "sistema_interno/templates/documento_assinatura/impressao.html"
AZUL = "#071d68"


def contraste(cor, fundo="#ffffff"):
    def luminancia(hexa):
        hexa = hexa.lstrip("#")
        canais = [int(hexa[i:i + 2], 16) / 255 for i in (0, 2, 4)]
        lin = [c / 12.92 if c <= 0.03928 else ((c + 0.055) / 1.055) ** 2.4 for c in canais]
        return 0.2126 * lin[0] + 0.7152 * lin[1] + 0.0722 * lin[2]

    a, b = luminancia(cor), luminancia(fundo)
    return (max(a, b) + 0.05) / (min(a, b) + 0.05)


def variaveis(texto):
    raiz = texto.split(":root{", 1)[1].split("\n}", 1)[0]
    return {nome: valor.lower() for nome, valor in re.findall(r"--([\w-]+):(#[0-9a-fA-F]{6})", raiz)}


class PaletaDasFolhasTests(SimpleTestCase):

    def test_a_tinta_passa_o_aa_e_o_azul_e_o_da_marca(self):
        for arquivo in (FOLHA, PROPOSTA):
            with self.subTest(arquivo=arquivo.name):
                cores = variaveis(arquivo.read_text(encoding="utf-8"))
                self.assertEqual(cores["marca"], AZUL)
                for nome in ("tinta", "tinta-2", "tinta-3", "marca"):
                    self.assertGreaterEqual(contraste(cores[nome]), 4.5, nome)
                self.assertGreaterEqual(contraste(cores["tinta-3"]), 7, "as notas ficam bem legíveis")
        cores = variaveis(FOLHA.read_text(encoding="utf-8"))
        self.assertGreaterEqual(contraste(cores["verde-papel"], cores["verde-fundo"]), 4.5)
        self.assertGreaterEqual(contraste(cores["ambar-tinta"], cores["ambar-fundo"]), 4.5)

    def test_o_cinza_palido_nao_volta_e_os_rotulos_sao_azuis(self):
        folha = FOLHA.read_text(encoding="utf-8")
        for palido in ("#7c8ca5", "#93a2c4", "#555", "#64748b"):
            self.assertNotIn(palido, folha.lower())
            self.assertNotIn(palido, PROPOSTA.read_text(encoding="utf-8").lower())
        self.assertNotIn("#64748b", RODAPE.read_text(encoding="utf-8"))
        # o contrato aponta para a paleta do topo (nada de hex espalhado)
        self.assertIn("--ct-azul:var(--marca)", folha)
        for regra in (".folha-kicker{", ".folha dt{", ".ct-auditoria h2{", ".ct-os-item-nome small{"):
            corpo = folha.split(regra, 1)[1].split("}", 1)[0]
            self.assertIn("color:var(--rotulo)", corpo, regra)
        # a impressão usa as mesmas variáveis (nada de cinza fixo)
        impressao = folha.split("@media print{", 1)[1]
        self.assertNotRegex(impressao.split("/* ---", 1)[0], r"color:#(?!fff)")
