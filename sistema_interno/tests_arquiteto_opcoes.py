"""As opções guardadas para o cliente (LEIA-ME-V10, seção 201).

O que se garante: guardar as 3 não mexe no projeto aberto; ou entram todas ou
nenhuma; mudar uma opção não muda o que o cliente já está vendo; o link leva
só o que é público, some quando é desligado e não entrega foto que não foi
mandada; o "Gostei desta" vale uma marca por visita.
"""
import json
from pathlib import Path

from django.conf import settings
from django.contrib.auth.models import Group, User

from .arquiteto import regras
from .models import FotoDaOpcao, LinkDasOpcoes, OpcaoDoProjeto, ProjetoArquiteto
from .permissoes import PRODUCAO
from .utils import PALAVRA_CONFIRMACAO_EXCLUSAO
from .tests_arquiteto import HOST, BaseArquiteto, documento, jpg

RESUMO = {
    "linha": "moderno", "brinca": ["Subir na torre", "Escorregar"], "uso": 71, "cores": ["#ff0000", "javascript:alert(1)"], "segredo": "nota da equipe",
    "itens": [{"nome": "Brinquedão", "medida": "6,00 × 2,00 m", "grupo": "brinquedo", "qtd": 1}, {"nome": "Air Game", "medida": "", "grupo": "inventado", "qtd": 2}],
}


class BaseOpcoes(BaseArquiteto):
    def ideias(self, quantas=3, **mais):
        dados = {"quantas": quantas}
        for i in range(quantas):
            dados |= {f"nome_{i}": f"Ideia {i + 1}", f"dados_{i}": json.dumps(documento()), f"resumo_{i}": json.dumps(RESUMO), f"foto_{i}": jpg()}
        return {**dados, **mais}

    def guardar(self, quantas=3, **mais):
        r = self.enviar("opcoes_guardar", self.ideias(quantas, **mais))
        self.assertEqual(r.status_code, 200, r.content[:300])
        return r.json()

    def fotografar(self, opcao):
        opcao.refresh_from_db()
        r = self.enviar("opcao_fotos", {"opcao": opcao.pk, "edicao": opcao.edicao, "resumo": json.dumps(RESUMO), **{f"foto_{v}": jpg() for v in ("chega", "alto", "fundo")}})
        self.assertEqual(r.status_code, 200, r.content[:300])
        return r.json()

    def mandar(self, quantas=3):
        self.guardar(quantas)
        r = self.enviar("opcoes_link", {"fazer": "ligar"})
        self.assertEqual(r.status_code, 200, r.content[:300])
        self.link = LinkDasOpcoes.objects.get()
        self.opcoes = list(OpcaoDoProjeto.objects.order_by("ordem"))
        return f"/opcoes/{self.link.codigo}/"

    def arquivos(self):
        return [p for p in Path(settings.ARQUITETO_PRIVADO_DIR).rglob("*") if p.is_file()]


class GuardarAsTresTests(BaseOpcoes):
    def test_guarda_as_tres_e_o_projeto_fica_igual(self):
        antes = ProjetoArquiteto.objects.values().get()
        r = self.guardar()
        self.assertEqual([o["nome"] for o in r["opcoes"]], ["Ideia 1", "Ideia 2", "Ideia 3"])
        self.assertEqual(ProjetoArquiteto.objects.values().get(), antes)
        resumo = r["opcoes"][0]["resumo"]
        # a conta das medidas é do servidor, e o que não se conhece não entra
        self.assertEqual((resumo["largura"], resumo["comprimento"], resumo["area"], resumo["brinquedos"], resumo["brincar"]), (12, 8, 96, 1, 12))
        self.assertEqual(resumo["cores"], ["#ff0000"])
        self.assertEqual(resumo["itens"][1]["grupo"], "apoio")
        self.assertNotIn("segredo", resumo)
        self.assertEqual(r["opcoes"][0]["faltam"], ["alto", "fundo"])

    def test_um_elemento_solto_nao_conta_como_brinquedo(self):
        doc = documento()
        doc["objetos"].append({**doc["objetos"][0], "id": "palmeira", "x": 5, "z": 3, "w": 1, "d": 1, "nx": 1, "nz": 1})
        self.guardar(1, dados_0=json.dumps(doc))
        resumo = OpcaoDoProjeto.objects.get().resumo
        self.assertEqual((resumo["brinquedos"], resumo["brincar"]), (1, 12))

    def test_ou_entram_todas_ou_nenhuma(self):
        self.guardar()
        antes = set(OpcaoDoProjeto.objects.values_list("pk", flat=True))
        for ruim in ("isto não é um projeto", json.dumps(documento(objetos=[])), json.dumps({"espaco": {}})):
            with self.subTest(ruim=ruim[:20]):
                r = self.enviar("opcoes_guardar", self.ideias(3, trocar="1", dados_2=ruim))
                self.assertEqual(r.status_code, 400, r.content[:200])
                self.assertEqual(set(OpcaoDoProjeto.objects.values_list("pk", flat=True)), antes)

    def test_cabem_doze_e_trocar_tira_as_antigas(self):
        nomes = lambda parte: {f"nome_{i}": f"{parte} {i}" for i in range(12)}
        self.guardar(6, **nomes("Manhã"))
        self.guardar(6, **nomes("Tarde"))
        self.assertEqual(self.enviar("opcoes_guardar", self.ideias(1)).status_code, 400)
        self.assertEqual(self.enviar("opcoes_guardar", self.ideias(13, trocar="1")).status_code, 400)
        self.assertEqual(self.enviar("opcoes_guardar", {"quantas": 0}).status_code, 400)
        self.assertEqual(OpcaoDoProjeto.objects.count(), 12)
        self.assertEqual(len(self.guardar(2, trocar="1")["opcoes"]), 2)
        self.assertEqual((OpcaoDoProjeto.objects.count(), FotoDaOpcao.objects.count()), (2, 2))
        self.assertEqual(len(self.arquivos()), 4, "as fotos das que saíram ficaram no cofre")

    def test_so_a_equipe_comercial_guarda_e_ve_as_fotos(self):
        self.guardar(1)
        foto = f"/arquiteto/opcoes/foto/{FotoDaOpcao.objects.get().pk}/"
        self.assertEqual(self.client.get(foto, HTTP_HOST=HOST).status_code, 200)
        fabrica = User.objects.create_user("fabrica", "f@example.com", "senha-segura", is_staff=True)
        fabrica.groups.add(Group.objects.get_or_create(name=PRODUCAO)[0])
        self.assertIn(self.enviar("opcoes_guardar", self.ideias(1), user=fabrica).status_code, (302, 403))
        self.assertIn(self.client.get(foto, HTTP_HOST=HOST).status_code, (302, 403))
        self.assertEqual(OpcaoDoProjeto.objects.count(), 1)
        self.client.logout()
        self.assertEqual(self.client.get(foto, HTTP_HOST=HOST).status_code, 302)

    def test_a_opcao_de_outro_projeto_nao_abre_por_este(self):
        self.guardar(1)
        outro = ProjetoArquiteto.objects.create(nome="Outro", dados=regras.limpar_documento(documento()))
        opcao = OpcaoDoProjeto.objects.get()
        for fazer in ("abrir", "nome", "tirar"):
            r = self.enviar("opcao", {"opcao": opcao.pk, "fazer": fazer, "nome": "x"}, pk=outro.pk)
            self.assertIn(r.status_code, (404, 409), fazer)
            self.assertNotIn(b"contorno", r.content)
        opcao.refresh_from_db()
        self.assertEqual(opcao.nome, "Ideia 1")
        self.assertEqual(self.client.get(f"/arquiteto/{outro.pk}/?opcao={opcao.pk}", HTTP_HOST=HOST).status_code, 302)

    def test_apagar_o_projeto_leva_as_fotos(self):
        self.guardar(2)
        self.assertEqual(len(self.arquivos()), 4)
        self.assertEqual(self.enviar("excluir", {"id": self.projeto.pk, "confirmacao_exclusao": PALAVRA_CONFIRMACAO_EXCLUSAO}, tela="/arquiteto/").status_code, 200)
        self.assertFalse(OpcaoDoProjeto.objects.exists())
        self.assertEqual(self.arquivos(), [])


class EditarAOpcaoTests(BaseOpcoes):
    def setUp(self):
        super().setUp()
        self.guardar(1)
        self.opcao = OpcaoDoProjeto.objects.get()
        self.tela = f"/arquiteto/{self.projeto.pk}/?opcao={self.opcao.pk}"

    def test_guarda_na_opcao_e_nao_no_projeto(self):
        antes = ProjetoArquiteto.objects.values().get()
        r = self.enviar("salvar", {"dados": json.dumps(documento(tema="mar")), "edicao": 1}, tela=self.tela)
        self.assertEqual((r.status_code, r.json()["edicao"]), (200, 2))
        self.opcao.refresh_from_db()
        self.assertEqual((self.opcao.dados["tema"], self.opcao.edicao), ("mar", 2))
        self.assertEqual(ProjetoArquiteto.objects.values().get(), antes)
        # a aba esquecida não apaga o trabalho novo, e a foto da planta velha não entra
        self.assertEqual(self.enviar("salvar", {"dados": json.dumps(documento()), "edicao": 1}, tela=self.tela).status_code, 409)
        self.assertEqual(self.enviar("opcao_fotos", {"opcao": self.opcao.pk, "edicao": 1, "foto_alto": jpg()}).status_code, 409)
        self.assertEqual(self.fotografar(self.opcao)["opcoes"][0]["faltam"], [])

    def test_o_que_e_so_do_projeto_nao_sai_de_uma_opcao(self):
        for acao in ("aprovar", "passeio", "site", "situacao", "dados"):
            with self.subTest(acao=acao):
                r = self.enviar(acao, {"dados": json.dumps(documento()), "fazer": "ligar", "situacao": "aprovado", "nome": "x"}, tela=self.tela)
                self.assertEqual(r.status_code, 400, r.content[:200])
        self.assertContains(self.client.get(self.tela, HTTP_HOST=HOST), '"opcao": %d' % self.opcao.pk)


class LinkDasOpcoesTests(BaseOpcoes):
    def test_a_pagina_mostra_as_tres_e_nada_de_dentro(self):
        url = self.mandar()
        r = self.no_site(url)
        self.assertEqual(r.status_code, 200)
        for texto in ("Ideia 1", "Ideia 2", "Ideia 3", "Três ideias para o seu espaço", "12,00", "Projeto ilustrativo"):
            self.assertContains(r, texto)
        tudo = r.content.decode() + self.no_site(f"{url}{self.opcoes[0].pk}/3d/").content.decode()
        for segredo in ("Sigiloso", "desconto", "criterios", "nota da equipe", "chefe"):
            self.assertNotIn(segredo, tudo)
        self.assertIn("documento", tudo)
        for caminho in (url, f"{url}{self.opcoes[0].pk}/3d/", f"{url}foto/{FotoDaOpcao.objects.first().pk}/"):
            self.assertIn("noindex", self.no_site(caminho)["X-Robots-Tag"], caminho)
        self.assertIn("no-store", r["Cache-Control"])

    def test_o_que_muda_depois_so_vai_quando_a_equipe_manda(self):
        url = self.mandar()
        primeira = self.opcoes[0]
        self.enviar("opcao", {"opcao": primeira.pk, "fazer": "nome", "nome": "Nome novo"})
        self.enviar("opcao", {"opcao": self.opcoes[2].pk, "fazer": "tirar"})
        r = self.fotografar(primeira)
        self.assertTrue(r["link_das_opcoes"]["mudou"])
        nova = FotoDaOpcao.objects.filter(opcao=primeira, no_link=False).first()
        pagina = self.no_site(url)
        self.assertContains(pagina, "Ideia 1")
        self.assertContains(pagina, "Ideia 3")
        self.assertNotContains(pagina, "Nome novo")
        self.assertEqual(self.no_site(f"{url}foto/{nova.pk}/").status_code, 404, "a foto que não foi mandada abriu")
        r = self.enviar("opcoes_link", {"fazer": "atualizar"}).json()
        self.assertFalse(r["link_das_opcoes"]["mudou"])
        pagina = self.no_site(url)
        self.assertContains(pagina, "Nome novo")
        self.assertNotContains(pagina, "Ideia 3")
        self.assertEqual(OpcaoDoProjeto.objects.count(), 2)
        self.assertEqual(self.no_site(f"{url}foto/{nova.pk}/?mini=1").status_code, 200)

    def test_o_link_desligado_ou_trocado_nao_abre(self):
        url = self.mandar()
        foto = f"{url}foto/{FotoDaOpcao.objects.first().pk}/"
        self.enviar("opcoes_link", {"fazer": "trocar"})
        novo = f"/opcoes/{LinkDasOpcoes.objects.get().codigo}/"
        self.assertEqual((self.no_site(url).status_code, self.no_site(foto).status_code, self.no_site(novo).status_code), (404, 404, 200))
        self.enviar("opcoes_link", {"fazer": "desligar"})
        for caminho in ("", f"{self.opcoes[0].pk}/3d/", f"foto/{FotoDaOpcao.objects.first().pk}/"):
            self.assertEqual(self.no_site(novo + caminho).status_code, 404)
        self.assertEqual(self.client.post(f"{novo}gostei/", {"opcao": self.opcoes[0].pk}, HTTP_HOST="testserver").status_code, 404)

    def test_sem_opcao_ou_sem_foto_nao_ha_link(self):
        self.assertEqual(self.enviar("opcoes_link", {"fazer": "ligar"}).status_code, 400)
        self.guardar(1)
        FotoDaOpcao.objects.all().delete()
        self.assertEqual(self.enviar("opcoes_link", {"fazer": "ligar"}).status_code, 400)
        self.assertFalse(LinkDasOpcoes.objects.filter(ligado=True).exists())

    def test_a_visita_conta_uma_vez_e_a_da_equipe_nao(self):
        url = self.mandar()
        self.client.get(url, HTTP_HOST="testserver")  # ainda com a equipe dentro
        self.assertEqual(LinkDasOpcoes.objects.get().visitas, 0)
        self.no_site(url)
        self.client.get(url, HTTP_HOST="testserver")
        self.assertEqual(LinkDasOpcoes.objects.get().visitas, 1)


class GosteiTests(BaseOpcoes):
    def setUp(self):
        super().setUp()
        self.url = self.mandar()
        self.client.logout()

    def gostei(self, opcao, cliente=None, **mais):
        return (cliente or self.client).post(f"{self.url}gostei/", {"opcao": opcao if isinstance(opcao, (int, str)) else opcao.pk}, HTTP_HOST="testserver", **mais)

    def contas(self):
        return list(OpcaoDoProjeto.objects.order_by("ordem").values_list("gostaram", flat=True))

    def test_uma_marca_por_visita_que_muda_de_lugar(self):
        a, b, _c = self.opcoes
        self.assertEqual(self.gostei(a).json()["gostei"], a.pk)
        self.assertEqual(self.contas(), [1, 0, 0])
        self.gostei(b)
        self.assertEqual(self.contas(), [0, 1, 0])
        self.gostei(b)
        self.assertEqual(self.contas(), [0, 0, 0])
        self.gostei(b)
        self.gostei(a, self.client_class())  # outra pessoa
        self.assertEqual(self.contas(), [1, 1, 0])
        self.assertContains(self.client.get(self.url, HTTP_HOST="testserver"), 'op-gostei" aria-pressed="true"', count=1)
        self.assertEqual([o["gostaram"] for o in self.enviar("opcoes").json()["opcoes"]], [1, 1, 0])

    def test_a_marca_da_equipe_nao_conta(self):
        self.client.force_login(self.chefe)
        self.assertTrue(self.gostei(self.opcoes[0]).json()["equipe"])
        self.assertEqual(self.contas(), [0, 0, 0])

    def test_marcar_sem_parar_para(self):
        respostas = {self.gostei(self.opcoes[i % 2], self.client_class()).status_code for i in range(31)}
        self.assertEqual(respostas, {200, 429})
        self.assertEqual(sum(self.contas()), 30)

    def test_pedido_torto_e_sem_o_token_do_formulario(self):
        for torto in ("", "abc", "-1", "999999", "9" * 40):
            self.assertEqual(self.gostei(torto).status_code, 404, torto)
        rigido = self.client_class(enforce_csrf_checks=True)
        self.assertEqual(self.gostei(self.opcoes[0], rigido).status_code, 403)
        self.assertEqual(self.contas(), [0, 0, 0])
