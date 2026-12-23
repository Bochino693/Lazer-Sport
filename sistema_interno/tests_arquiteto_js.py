"""O motor do Arquiteto 3D conferido em Node, sem tela (LEIA-ME-V10, seção 192).

Cada parte de tests_js/arquiteto.mjs é um teste: as ideias sem nada em cima de
nada, mexer sem estragar, as ligações do mundo de bolinhas, os elementos que
desmontam e montam, os nomes e funções, o movimento e os adesivos. O catálogo
é o do servidor, com máquinas inventadas aqui (nada do banco de verdade).
"""
import json
import shutil
import subprocess
import tempfile
from pathlib import Path

from django.test import SimpleTestCase

from .arquiteto import regras, repertorio

RAIZ = Path(__file__).resolve().parent
#: (nome, desenho, largura, altura, fundo); no catálogo a medida sai na ordem do site: altura, largura, fundo.
MAQUINAS = (
    ("Mesa de disco", "hockey", 0.9, 0.8, 1.83), ("Mesa de disco dupla", "hockey", 1.3, 0.9, 2.3), ("Basquete", "basquete", 1.0, 2.4, 2.2),
    ("Basquete pequeno", "basquete", 0.8, 1.9, 1.6), ("Fliperama", "fliperama", 0.7, 1.7, 0.85), ("Fliperama duplo", "fliperama", 1.0, 1.8, 0.9),
    ("Corrida", "corrida", 0.9, 1.9, 1.7), ("Moto", "corrida", 0.8, 1.6, 1.9), ("Garra", "garra", 0.9, 1.95, 0.9), ("Garra pequena", "garra", 0.7, 1.7, 0.7),
    ("Tiro", "fliperama", 1.1, 2.1, 1.5), ("Dança", "fliperama", 1.6, 2.1, 1.8), ("Pinball", "fliperama", 0.75, 1.8, 1.4), ("Boxe", "fliperama", 0.8, 2.1, 1.2),
)


def catalogo_de_teste():
    """O catálogo do Arquiteto sem ler o banco: as áreas de verdade e máquinas de mentira."""
    itens = [{"id": str(i), "nome": nome, "desenho": desenho, "tipo": "maquina", "area": "", "medidas": [h, w, d], "medidas_reais": True, "modelo": "", "adesivos": [], "capa": "", "categorias": ["Eletrônicos"], "jogo": "", "uso": {"frente": 0.9, "lados": 0.1}, "parede": desenho != "hockey"} for i, (nome, desenho, w, h, d) in enumerate(MAQUINAS, 1)]
    areas = regras._areas()
    for area in areas.values():
        area.setdefault("portes", [])
    return {"areas": areas, "componentes": {}, "fixos": [], "itens": itens, "repertorio": repertorio.para_tela()}


class ArquitetoEmNodeTests(SimpleTestCase):
    @classmethod
    def setUpClass(cls):
        super().setUpClass()
        cls.node = shutil.which("node")
        cls.pasta = tempfile.TemporaryDirectory()
        cls.addClassCleanup(cls.pasta.cleanup)
        cls.arquivo = Path(cls.pasta.name) / "catalogo.json"
        cls.arquivo.write_text(json.dumps(catalogo_de_teste()), encoding="utf-8")

    def rodar(self, parte, arquivo="arquiteto.mjs"):
        if not self.node:
            self.skipTest("Instale o Node para conferir o motor do Arquiteto")
        r = subprocess.run([self.node, str(RAIZ / "tests_js" / arquivo), parte, str(self.arquivo)], capture_output=True, text=True, timeout=240)
        self.assertEqual(r.returncode, 0, r.stdout[-3000:] + r.stderr[-1500:])

    def test_as_tres_ideias_nao_poem_nada_em_cima_de_nada(self):
        self.rodar("ideias")

    def test_teto_baixo_tambem_tem_brinquedo(self):
        self.rodar("tetobaixo")

    def test_a_categoria_pedida_vale_nas_tres_linhas(self):
        """O moderno vinha com mundo de bolinhas para quem pediu trampolim."""
        self.rodar("nichos")

    def test_o_parque_traz_tudo_que_foi_pedido(self):
        self.rodar("parque")

    def test_a_mensagem_do_cliente_vira_pedido(self):
        self.rodar("pedido")

    def test_a_planta_em_quadrados_vira_o_parque(self):
        self.rodar("esboco")

    def test_a_planta_da_inteligencia_artificial_so_entra_se_passar(self):
        self.rodar("desenhista")

    def test_a_sala_completa_tem_brinquedo_e_eletronicos(self):
        self.rodar("completo")

    def test_a_camera_da_foto_nunca_fica_dentro_de_uma_maquina(self):
        self.rodar("fotos")

    def test_mexer_nunca_estraga_a_sala(self):
        self.rodar("mexer")

    def test_nada_fica_na_frente_da_entrada_de_um_brinquedo(self):
        """O guarda-sapatos saiu na frente do arco da área baby. A entrada é lida do desenho, e a régua do teste não é a do programa."""
        self.rodar("entradas")

    def test_o_que_fica_no_alto_tem_subida_e_descida(self):
        self.rodar("ligacoes")

    def test_elementos_desmontam_e_montam_igual(self):
        self.rodar("elementos")

    def test_toda_peca_tem_nome_funcao_e_mecanismo(self):
        self.rodar("nomes")

    def test_o_tubo_e_o_corte_sao_exatos(self):
        """O padrão da fábrica é Ø 48,3 × 3,00; onde ele não basta sai o primeiro tubo que passa, e a travessa vai até a face da coluna."""
        self.rodar("tubo")

    def test_o_movimento_e_uma_conta_do_tempo(self):
        self.rodar("vida")

    def test_adesivo_nao_sai_da_parede_nem_cobre_outro(self):
        self.rodar("adesivos")

    def test_o_deck_das_opcoes_cabe_na_folha(self):
        """A capa, uma folha por opção e a comparação: nada fora da folha nem em cima de outro texto (seção 201)."""
        self.rodar("deck")

    def test_arrastar_uma_atracao_nunca_estraga_o_parque(self):
        """Toda atração, de todo parque, para todo lugar: nada some, nada se atravessa, e o basquete se vira para a parede nova (seção 211)."""
        for parte in ("arrastar", "costas", "tamanho"):
            with self.subTest(parte):
                self.rodar(parte, "mexer.mjs")

    def test_a_escada_da_entrada_nunca_some(self):
        """Uma cama posta em cima da escada apagava a escada, e não havia como pôr outra (seção 211)."""
        self.rodar("escada", "mexer.mjs")

    def test_no_brinquedao_soltar_em_cima_troca_as_partes(self):
        self.rodar("outros", "mexer.mjs")

    def test_quem_pede_trampolim_recebe_so_trampolim_com_basquete(self):
        """Três ideias por sala, sem brinquedo de outro tipo no meio, com basquete, atrações diversas e a sala aproveitada (seção 211)."""
        self.rodar("ideias", "trampolim.mjs")

    def test_o_que_o_cliente_nao_quer_no_parque_nao_entra(self):
        self.rodar("recusa", "trampolim.mjs")

    def test_o_tema_pedido_vale_tambem_no_nome_e_na_historia(self):
        self.rodar("tema", "trampolim.mjs")
