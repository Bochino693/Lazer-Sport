"""Salvar os 3 modelos, achar depois e mandar para o cliente (LEIA-ME-V10, seção 204).

O que se garante: a mesma ideia não fica salva duas vezes; o link leva só os
modelos escolhidos, e o que ficou de fora fecha na hora; mandar de novo sem
mudança não mexe no que o cliente vê; a lista de projetos mostra os salvos sem
uma consulta por projeto; a mensagem do WhatsApp sai com o nome, o que ele vai
ver e o link, e nada do que é do cliente vai para o servidor.
"""
import json
import re
import shutil
import subprocess
from pathlib import Path

from django.db import connection
from django.test import SimpleTestCase
from django.test.utils import CaptureQueriesContext

from .models import LinkDasOpcoes, OpcaoDoProjeto, ProjetoArquiteto
from .tests_arquiteto import HOST, documento
from .tests_arquiteto_opcoes import RESUMO, BaseOpcoes

RAIZ = Path(__file__).resolve().parent
TELA = RAIZ / "static" / "interno" / "arquiteto"


def gerada_de_novo(doc, sufixo):
    """A mesma planta com outros códigos: é o que sai quando a pessoa gera a mesma sala outra vez."""
    return {**doc, "objetos": [{**o, "id": f"{o['id']}{sufixo}"} for o in doc["objetos"]]}


class SalvarOsModelosTests(BaseOpcoes):
    def test_um_toque_salva_as_tres_sem_nome_nem_cliente(self):
        ProjetoArquiteto.objects.update(cliente_nome="")
        r = self.guardar()
        self.assertEqual((r["msg"], len(r["novas"]), len(r["opcoes"])), ("3 modelos salvos", 3, 3))
        self.assertEqual(self.guardar(1, nome_0="Outra")["msg"], "Modelo salvo")

    def test_a_mesma_ideia_nao_entra_duas_vezes(self):
        primeiras = self.guardar()["novas"]
        self.assertEqual(self.guardar()["novas"], primeiras)
        de_novo = {f"dados_{i}": json.dumps(gerada_de_novo(documento(), "x9")) for i in range(3)}
        self.assertEqual(self.guardar(**de_novo)["novas"], primeiras, "a mesma planta com outros códigos virou modelo repetido")
        self.assertEqual(OpcaoDoProjeto.objects.count(), 3)

    def test_mudou_a_planta_ou_o_nome_e_outro_modelo(self):
        self.guardar()
        mudada = documento()
        mudada["objetos"][0]["x"] += 1
        r = self.guardar(2, dados_0=json.dumps(mudada), nome_1="Com outro nome")
        self.assertEqual(len(r["opcoes"]), 5)

    def test_com_doze_salvos_a_repetida_ainda_passa(self):
        self.guardar(12)
        self.assertEqual(self.enviar("opcoes_guardar", self.ideias(3)).status_code, 200)
        self.assertEqual(self.enviar("opcoes_guardar", self.ideias(1, nome_0="A que não cabe")).status_code, 400)
        self.assertEqual(OpcaoDoProjeto.objects.count(), 12)

    def test_a_lista_de_projetos_mostra_os_salvos_e_leva_ate_eles(self):
        outro = ProjetoArquiteto.objects.create(nome="Sala sem modelos", dados=self.projeto.dados)
        self.guardar()
        pagina = self.client.get("/arquiteto/", HTTP_HOST=HOST).content.decode()
        self.assertIn(f'href="/arquiteto/{self.projeto.pk}/?salvos=1"', pagina)
        self.assertIn("3 modelos salvos", pagina)
        self.assertEqual(len(re.findall(r'<img src="/arquiteto/opcoes/foto/\d+/\?mini=1"', pagina)), 3)
        self.assertNotIn(f"/arquiteto/{outro.pk}/?salvos=1", pagina)
        so_eles = self.client.get("/arquiteto/?situacao=salvos", HTTP_HOST=HOST).content.decode()
        self.assertIn(self.projeto.nome, so_eles)
        self.assertNotIn(outro.nome, so_eles)

    def test_a_lista_nao_pergunta_ao_banco_por_projeto(self):
        self.guardar()

        def consultas():
            with CaptureQueriesContext(connection, ) as c:
                self.client.get("/arquiteto/", HTTP_HOST=HOST)
            return len(c)
        consultas()
        antes = consultas()
        for i in range(4):
            p = ProjetoArquiteto.objects.create(nome=f"Sala {i}", dados=self.projeto.dados)
            for k in range(3):
                OpcaoDoProjeto.objects.create(projeto=p, nome=f"Ideia {k}", ordem=k, dados=p.dados, resumo={})
        self.assertEqual(consultas(), antes)


class MandarParaOClienteTests(BaseOpcoes):
    def ligar(self, *opcoes, fazer="ligar"):
        return self.enviar("opcoes_link", {"fazer": fazer, "quais": ",".join(str(o) for o in opcoes)})

    def pagina(self):
        self.client.logout()
        return self.client.get(f"/opcoes/{LinkDasOpcoes.objects.get().codigo}/", HTTP_HOST="testserver")

    def test_vao_so_os_escolhidos_e_o_de_fora_fecha(self):
        um, dois, tres = self.guardar()["novas"]
        self.assertEqual(self.ligar(um, dois, tres).status_code, 200)
        link = LinkDasOpcoes.objects.get()
        self.assertEqual(self.client.get(f"/opcoes/{link.codigo}/{tres}/3d/", HTTP_HOST="testserver").status_code, 200)
        r = self.ligar(um, dois, fazer="atualizar").json()
        self.assertEqual([o["no_link"] for o in r["opcoes"]], [True, True, False])
        self.assertFalse(r["link_das_opcoes"]["mudou"], "quem ficou de fora de propósito não é mudança por mandar")
        pagina = self.pagina().content.decode()
        self.assertIn("Ideia 1", pagina)
        self.assertNotIn("Ideia 3", pagina)
        self.assertEqual(self.client.get(f"/opcoes/{link.codigo}/{tres}/3d/", HTTP_HOST="testserver").status_code, 404)
        self.assertEqual(self.client.get(f"/opcoes/{link.codigo}/{um}/3d/", HTTP_HOST="testserver").status_code, 200)

    def test_o_que_sumiu_avisa_e_nao_mexe_no_link(self):
        um, dois, tres = self.guardar()["novas"]
        self.ligar(um)
        r = self.ligar(um, 999999, fazer="atualizar")
        self.assertEqual((r.status_code, r.json()["conflito"]), (409, True))
        self.assertEqual([o["no_link"] for o in r.json()["opcoes"]], [True, False, False])

    def test_mais_de_seis_nao_vao(self):
        novas = self.guardar(7)["novas"]
        self.assertEqual(self.ligar(*novas).status_code, 400)
        self.assertEqual(self.ligar(*novas[:6]).status_code, 200)

    def test_mandar_o_projeto_de_novo_sem_mudanca_nao_mexe_em_nada(self):
        dados = {"fazer": "mandar", "dados": json.dumps(documento())}
        r = self.enviar("passeio", dados)
        self.assertEqual((r.status_code, r.json()["situacao"]), (200, "cliente"), r.content[:200])
        antes = ProjetoArquiteto.objects.values("passeio_em", "codigo", "atualizado").get()
        self.assertEqual(self.enviar("passeio", dados).json()["passeio"], r.json()["passeio"])
        self.assertEqual(ProjetoArquiteto.objects.values("passeio_em", "codigo", "atualizado").get(), antes)
        mudado = documento()
        mudado["objetos"][0]["x"] += 1
        self.enviar("passeio", {**dados, "dados": json.dumps(mudado)})
        depois = ProjetoArquiteto.objects.values("passeio_em", "codigo").get()
        self.assertGreater(depois["passeio_em"], antes["passeio_em"])
        self.assertEqual(depois["codigo"], antes["codigo"], "o link que o cliente já tem continua valendo")

    def test_a_pagina_do_cliente_nao_diz_quem_e_nem_o_que_e_da_equipe(self):
        self.ligar(*self.guardar()["novas"])
        pagina = self.pagina()
        self.assertEqual(pagina.status_code, 200)
        for interno in ("Cliente Sigiloso", "Obra do Cliente", RESUMO["segredo"]):
            self.assertNotIn(interno, pagina.content.decode())


class AMensagemEmNodeTests(SimpleTestCase):
    def test_o_numero_e_a_mensagem_do_whatsapp(self):
        node = shutil.which("node")
        if not node:
            self.skipTest("Instale o Node para conferir a mensagem do WhatsApp")
        r = subprocess.run([node, str(RAIZ / "tests_js" / "mandar.mjs")], capture_output=True, text=True, timeout=120)
        self.assertEqual(r.returncode, 0, r.stdout[-2000:] + r.stderr[-1500:])

    def test_o_telefone_e_a_mensagem_nao_saem_da_janela(self):
        """O que a pessoa digita fica na tela: nem o servidor nem o console recebem."""
        fonte = (TELA / "mandar.js").read_text(encoding="utf-8")
        for pedido in re.findall(r"(?:pedir\(E, |E\.pedir\()[^;]*;", fonte):
            self.assertNotRegex(pedido, r"telefone|mensagem|nomeDoCliente")
        for recado in re.findall(r"console\.\w+\([^;]*;", fonte):
            self.assertNotRegex(recado, r"telefone|mensagem|nomeDoCliente")

    def test_salvar_e_mandar_estao_na_tela_das_ideias(self):
        fonte = (TELA / "ideias.js").read_text(encoding="utf-8")
        rodape = fonte[fonte.index("function rodape("):]
        rodape = rodape[:rodape.index("\n  }\n")]
        for peca in ("salvarTodas()", "Mandar para o cliente"):
            self.assertIn(peca, rodape)
        self.assertGreaterEqual(fonte.count("salvarEsta(i)"), 2, "o botão de salvar uma sumiu do cartão ou da tela de perto")
        self.assertRegex(fonte, r"const gerar = async \(\) => \{ if \(!\(await salvarAntes\(\)\)\) return;")
