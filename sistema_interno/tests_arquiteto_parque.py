"""O pedido do cliente e o parque de trampolins no servidor (LEIA-ME-V10, seção 206).

O que se garante: o contato de quem escreveu nunca sai daqui; o que a
inteligência artificial devolve só passa pelas chaves da casa; a planta que
precisa de conserto volta para ela com o motivo; a mensagem do cliente fica com
a equipe e não vai no link público; e as listas do servidor são as da tela.

Os pedidos e as plantas daqui foram inventados para o teste.
"""
import json
import shutil
import subprocess
from unittest import mock, skipUnless

from django.test import SimpleTestCase

from .arquiteto import ia, ia_parque, regras
from .models import ProjetoArquiteto
from .tests_arquiteto import ARQUITETO_JS, BaseArquiteto, documento, jpg
from .views_arquiteto import _para_o_publico
from .views_arquiteto_publico import _dados_do_3d

MENSAGEM = """Olá, meu nome é Fulana de Teste e queremos trampolins e piscina de espuma.
A sala tem 14 x 11 m. Fale comigo em fulana@example.com ou (11) 91234-5678.
Site: https://example.com/loja, CNPJ 12.345.678/0001-90, CEP 01234-567, perfil @fulana.teste
Atenciosamente,
Fulana de Teste
Diretora da Loja Inventada"""

#: 4 x 3 casas: espuma no fundo, camas no meio e a entrada na frente.
CASAS = ["fosso", "fosso", "fosso", "fosso", "basquete", "camas", "camas", "camas", "-", "-", "-", "entrada"]


def esboco(casas=CASAS, **mais):
    return {"nx": 4, "nz": 3, "casas": list(casas), "nomes": {}, **mais}


def em_linhas(casas, nx=4):
    return [list(casas[i:i + nx]) for i in range(0, len(casas), nx)]


class SemContatoTests(SimpleTestCase):
    def test_o_pedido_fica_e_quem_escreveu_sai(self):
        limpo = ia_parque.sem_contato(MENSAGEM)
        for fica in ("trampolins", "piscina de espuma", "14 x 11 m"):
            self.assertIn(fica, limpo)
        for sai in ("Fulana", "example.com", "91234", "12.345.678", "01234-567", "@fulana", "Diretora", "Loja Inventada"):
            self.assertNotIn(sai, limpo)

    def test_so_o_nome_sai_da_frase(self):
        for escrito, fica in (
            ("Sou a Maria Inventada da Silva, quero uma sala baby.", "[nome], quero uma sala baby."), ("me chamo beltrano e quero 2 air games", "[nome] e quero 2 air games"),
            ("Aqui é o Beltrano de Teste e Souza. Preciso de um parque.", "[nome]. Preciso de um parque."), ("Sou o gerente da Loja Inventada e temos 90 m².", "[nome] e temos 90 m²."),
        ):
            with self.subTest(escrito=escrito):
                self.assertEqual(ia_parque.sem_contato(escrito), fica)

    def test_medida_nao_e_telefone(self):
        for t in ("Sala de 12,5 x 9 m, 210 m², teto de 4,20 m.", "Até 1.200 m2 em 2030.", "Entre 80 e 100 crianças por hora."):
            with self.subTest(t=t):
                self.assertEqual(ia_parque.sem_contato(t), t)


class LimpezaTests(SimpleTestCase):
    def test_o_gerador_guarda_o_pedido_e_a_planta(self):
        g = regras.limpar_gerador({"modelo": "parque", "evita": ["tirolesa", "x y", 3], "pedido": {"texto": " Quero trampolins. ", "saber": ["frete", "senha", "preco"], "m2": "210", "pe": 4.5}, "esboco": esboco(nomes={"0|1": "Cestas", "9|9": "fora", "a|b": "x"})})
        self.assertEqual(g["evita"], ["tirolesa"])
        self.assertEqual(g["pedido"], {"texto": "Quero trampolins.", "saber": ["preco", "frete"], "m2": 210.0, "pe": 4.5})
        self.assertEqual((g["esboco"]["casas"], g["esboco"]["nomes"]), (CASAS, {"0|1": "Cestas"}))

    def test_o_que_nao_e_planta_nao_entra(self):
        self.assertEqual(regras.limpar_esboco(esboco(["<script>", *CASAS[1:]]))["casas"][0], "-")
        for ruim in (None, [], esboco(CASAS[:-1]), {**esboco(), "nx": 1}, {**esboco(), "nx": 21}, {**esboco(), "nx": True}, {**esboco(), "nx": "4"}, {**esboco(), "casas": "camas"}):
            with self.subTest(ruim=str(ruim)[:50]):
                self.assertIsNone(regras.limpar_esboco(ruim))
        for ruim in (None, "texto", {}, {"texto": "  "}, {"texto": 5}):
            self.assertNotIn("pedido", regras.limpar_gerador({"pedido": ruim}))

    def test_a_licao_leva_a_planta_sem_o_nome_do_cliente(self):
        blocos = [{"t": "fosso", "x": 0, "z": 0, "w": 4, "d": 1, "rotulo": "Espaço da Fulana"}, {"t": "camas", "x": 0, "z": 1, "w": 4, "d": 1}, {"t": "entrada", "x": 3, "z": 2, "w": 1, "d": 1}]
        p = regras.limpar_parques([{"nx": 4, "nz": 3, "blocos": blocos}, {"nx": 4, "nz": 3, "blocos": blocos[:1]}, "x"])
        self.assertEqual([(q["nx"], q["nz"], len(q["blocos"])) for q in p], [(4, 3, 3)])
        self.assertNotIn("Fulana", json.dumps(p, ensure_ascii=False))


class LinkPublicoTests(SimpleTestCase):
    def test_a_mensagem_do_cliente_nao_vai_no_link(self):
        doc = regras.limpar_documento(documento(gerador={"modelo": "parque", "pedido": {"texto": "Meu orçamento é sigiloso"}, "esboco": esboco()}))
        self.assertIn("sigiloso", json.dumps(doc, ensure_ascii=False))
        self.assertNotIn("sigiloso", json.dumps(_para_o_publico(json.loads(json.dumps(doc))), ensure_ascii=False))
        # e a cópia publicada antes desta regra também sai sem ela
        with mock.patch("sistema_interno.views_arquiteto_publico._objetos_criados", return_value={}), mock.patch.object(regras, "catalogo", return_value={"areas": {}, "componentes": {}, "fixos": [], "itens": []}):
            self.assertNotIn("sigiloso", json.dumps(_dados_do_3d("Parque", doc), ensure_ascii=False))


class ListasIguaisTests(SimpleTestCase):
    @skipUnless(shutil.which("node"), "sem o Node nesta máquina")
    def test_o_servidor_e_a_tela_falam_das_mesmas_casas(self):
        roteiro = """
            const p = process.argv[1] + "/", t = (f) => import(p + f), E = await t("esboco.js"), P = await t("parque.js"), Q = await t("pedido.js");
            console.log(JSON.stringify({ legenda: E.LEGENDA.map((l) => l.k), lado: E.TAMANHO, saber: Object.keys(Q.COMERCIAL), min: Object.fromEntries(Object.entries(P.BLOCOS_DO_PARQUE).map(([k, b]) => [k, b.min])) }));
        """
        r = subprocess.run(["node", "--input-type=module", "-e", roteiro, str(ARQUITETO_JS)], capture_output=True, text=True, timeout=60)
        self.assertEqual(r.returncode, 0, r.stderr[-1500:])
        tela = json.loads(r.stdout)
        self.assertEqual(set(tela["legenda"]), set(regras.LEGENDA_DO_ESBOCO))
        self.assertEqual(sorted(tela["saber"]), sorted(regras.SABER))
        self.assertEqual(tuple(tela["lado"].values()) if isinstance(tela["lado"], dict) else tuple(tela["lado"]), regras.LADO_DO_ESBOCO)
        # tudo o que se pinta, a Arquiteta sabe desenhar, com o mesmo tamanho mínimo
        self.assertEqual(set(ia_parque.ATRACOES), set(regras.LEGENDA_DO_ESBOCO) - {"-", "entrada", "", "?"})
        for k, (menor, _maior, _texto) in ia_parque.ATRACOES.items():
            with self.subTest(k=k):
                self.assertEqual(sorted(menor), sorted(tela["min"][k.split(":")[0]]))


class PedidoComIATests(BaseArquiteto):
    """A IA de mentira: o que sai daqui, o que volta e o que chega à tela."""

    def responde(self, *respostas):
        self.mandei, fila = [], list(respostas)

        def falso(blocos, conteudo, esquema):
            self.mandei.append(json.dumps([blocos, conteudo], ensure_ascii=False, default=str))
            dados = fila.pop(0)
            if isinstance(dados, Exception):
                raise dados
            return esquema.model_validate(dados), "modelo-de-teste"

        for t in (mock.patch.object(ia.porta, "_pedir", falso), mock.patch.object(ia, "chave_configurada", lambda: True)):
            t.start()
            self.addCleanup(t.stop)

    def lido(self, **mais):
        return {"resumo": "Quer um parque.", "modelo": "parque", "largura": 14, "comprimento": 11, "area_m2": 0, "pe_direito": 0, "parque": ["camas", "fosso", "disco_voador"], "mundo": [], "blocos": [], "areas": ["submarino"], "nao_quer": ["tirolesa", "dragao"], "saber": ["preco"], "perguntar": ["Tem pilar?", "", "a", "b", "c"], **mais}

    def test_ler_o_pedido(self):
        self.responde(self.lido())
        r = self.enviar("ler_pedido", {"texto": MENSAGEM})
        self.assertEqual(r.status_code, 200, r.content[:300])
        d = r.json()["lido"]
        self.assertEqual((d["modelo"], d["largura"], d["parque"], d["areas"], d["nao"], d["saber"]), ("parque", 14, ["camas", "fosso"], [], ["tirolesa"], ["preco"]))
        self.assertEqual(d["perguntar"], ["Tem pilar?", "a", "b"])
        for sai in ("Fulana", "example.com", "91234", "Cliente Sigiloso"):
            self.assertNotIn(sai, self.mandei[0])

    def test_sem_mensagem_ou_sem_chave_nao_chama(self):
        self.responde(self.lido())
        self.assertEqual(self.enviar("ler_pedido", {"texto": "  oi "}).status_code, 400)
        with mock.patch.object(ia, "chave_configurada", lambda: False):
            self.assertGreaterEqual(self.enviar("ler_pedido", {"texto": MENSAGEM}).status_code, 400)
        self.assertEqual(self.mandei, [])

    def test_ler_a_planta_da_foto(self):
        casas = em_linhas(["Fosso", "fosso", "fosso", "pulo", "basquete", "camas", "inventado", "livre", "-", "-", "-"])  # a última linha veio curta
        self.responde({"achou": True, "colunas": 4, "linhas": 3, "modulo": 2, "casas": casas, "nomes": [{"coluna": 1, "linha": 2, "nome": "Cestas"}, {"coluna": 40, "linha": 1, "nome": "fora"}], "duvidas": ["O que é a casa C2?"]})
        r = self.enviar("ler_esboco", {"arquivo": jpg()})
        self.assertEqual(r.status_code, 200, r.content[:300])
        d = r.json()
        self.assertEqual(d["esboco"]["casas"], ["fosso", "fosso", "fosso", "pulo:alto", "basquete", "camas", "-", "", "-", "-", "-", "-"])
        self.assertEqual((d["esboco"]["nomes"], d["modulo"], d["duvidas"]), ({"0|1": "Cestas"}, 2, ["O que é a casa C2?"]))
        # a imagem é lida e esquecida
        self.assertFalse(self.projeto.imagens.exists())

    def test_foto_que_nao_e_planta(self):
        self.responde({"achou": False, "colunas": 0, "linhas": 0, "modulo": 0, "casas": [], "nomes": [], "duvidas": []})
        self.assertEqual(self.enviar("ler_esboco", {"arquivo": jpg()}).status_code, 503)
        self.assertEqual(self.enviar("ler_esboco").status_code, 400)
        self.assertEqual(len(self.mandei), 1)

    def desenhar(self, **pedido):
        return self.enviar("desenhar_parque", {"pedido": json.dumps({"nx": 4, "nz": 3, "pe": 4.5, "linhas": ["moderno", "tematico"], "tem_que_ter": ["camas", "fosso", "disco_voador"], "nao_quer": ["tirolesa"], **pedido})})

    def test_desenhar_e_mandar_de_volta_para_conserto(self):
        boa, torta = em_linhas(CASAS), em_linhas(CASAS[:8])
        self.responde({"plantas": [{"linha": "moderno", "ideia": "Sobe e cai na espuma.", "casas": boa}, {"linha": "moderno", "ideia": "repetida", "casas": boa}, {"linha": "tematico", "ideia": "fora da grade", "casas": torta}]}, {"plantas": [{"linha": "moderno", "ideia": "Consertada.", "casas": boa}]})
        r = self.desenhar(disse="Falar com a Fulana no (11) 91234-5678: quero a espuma no fundo")
        self.assertEqual(r.status_code, 200, r.content[:300])
        plantas = r.json()["plantas"]
        self.assertEqual([(p["linha"], p["esboco"]["casas"]) for p in plantas], [("moderno", CASAS)])
        self.assertIn("espuma no fundo", self.mandei[0])
        for sai in ("91234", "disco_voador", "Cliente Sigiloso"):
            self.assertNotIn(sai, self.mandei[0])
        # a volta leva a planta, o motivo e só a linha que precisa
        r = self.desenhar(para_consertar=[{"linha": "moderno", "esboco": esboco(), "problemas": ["Falta a luta de cotonete."]}, {"linha": "inventada", "esboco": esboco(), "problemas": []}, "texto"])
        self.assertEqual(r.status_code, 200, r.content[:300])
        self.assertIn("Falta a luta de cotonete.", self.mandei[1])
        self.assertIn("para cada linha: moderno.", self.mandei[1])

    def test_nada_na_grade_pedida_e_falha_e_nao_planta(self):
        self.responde({"plantas": [{"linha": "moderno", "ideia": "x", "casas": em_linhas(CASAS[:4])}]})
        self.assertEqual(self.desenhar().status_code, 503)
        self.assertEqual(self.desenhar(nx=0).status_code, 400)

    def test_a_planta_aprovada_ensina_a_proxima(self):
        blocos = [{"t": "fosso", "x": 0, "z": 0, "w": 4, "d": 1}, {"t": "camas", "x": 0, "z": 1, "w": 4, "d": 1, "rotulo": "Da Fulana"}, {"t": "entrada", "x": 3, "z": 2, "w": 1, "d": 1}]
        licao = {"tipo": "aprovado", "area": 90, "dados": {"parques": regras.limpar_parques([{"nx": 4, "nz": 3, "blocos": blocos}])}}
        self.responde({"plantas": [{"linha": "moderno", "ideia": "x", "casas": em_linhas(CASAS)}]}, {"plantas": [{"linha": "moderno", "ideia": "x", "casas": em_linhas(CASAS)}]})
        for tipo, vai in (("aprovado", True), ("recusada", False)):
            with self.subTest(tipo=tipo), mock.patch("sistema_interno.views_arquiteto._licoes", return_value=[{**licao, "tipo": tipo}]):
                self.assertEqual(self.desenhar().status_code, 200)
                self.assertEqual("O QUE A EQUIPE JÁ APROVOU\\n" in self.mandei[-1], vai)
                self.assertNotIn("Fulana", self.mandei[-1])

    def test_a_escolha_volta_quando_o_projeto_abre(self):
        g = {"modelo": "parque", "evita": ["tirolesa"], "pedido": {"texto": "Quero trampolins."}, "esboco": esboco()}
        r = self.enviar("salvar", {"dados": json.dumps(documento(gerador=g)), "edicao": self.projeto.edicao})
        self.assertEqual(r.status_code, 200, r.content[:300])
        guardado = ProjetoArquiteto.objects.get(pk=self.projeto.pk).dados["gerador"]
        self.assertEqual((guardado["evita"], guardado["esboco"]["casas"]), (["tirolesa"], CASAS))
