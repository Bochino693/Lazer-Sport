"""Salvar e o Histórico do projeto 3D (LEIA-ME-V10, seção 205).

O que se garante: a forma original é guardada ANTES de a primeira gravação
passar por cima (também a dos projetos de antes desta função) e nunca sai; o
salvar automático não enche o Histórico; a mesma planta não entra duas vezes;
passou do limite, as mais velhas saem primeiro; a gravação recusada não deixa
versão; o Histórico com defeito não perde o que a pessoa salvou; e a opção tem
o Histórico dela.
"""
import json
import os
import shutil
import subprocess
from datetime import timedelta
from pathlib import Path
from unittest import mock

from django.contrib.auth.models import Group, User
from django.test import SimpleTestCase
from django.utils import timezone

from .arquiteto import regras, versoes
from .models import ImagemArquiteto, OpcaoDoProjeto, ProjetoArquiteto, VersaoDoProjeto
from .permissoes import PRODUCAO
from .tests_arquiteto import HOST, BaseArquiteto, documento

Tipo = VersaoDoProjeto.Tipo


def planta(largura):
    """Uma planta diferente para cada número."""
    doc = documento()
    doc["objetos"][0] |= {"w": largura, "nx": 6}
    return doc


class BaseVersoes(BaseArquiteto):
    def setUp(self):
        super().setUp()
        self.tela = f"/arquiteto/{self.projeto.pk}/"

    def salvar(self, doc, versao="", *, tela=None, edicao=None, user=None, status=200):
        if edicao is None:
            alvo = OpcaoDoProjeto.objects.get(pk=int(tela.split("opcao=")[1])) if tela and "opcao=" in tela else ProjetoArquiteto.objects.get(pk=self.projeto.pk)
            edicao = alvo.edicao
        r = self.enviar("salvar", {"dados": json.dumps(doc), "edicao": edicao, **({"versao": versao} if versao else {})}, tela=tela, user=user)
        self.assertEqual(r.status_code, status, r.content[:300])
        return r.json()

    def lista(self, tela=None):
        r = self.enviar("versoes", tela=tela)
        self.assertEqual(r.status_code, 200, r.content[:300])
        return r.json()["versoes"]

    def tipos(self, **filtros):
        return list(VersaoDoProjeto.objects.filter(**filtros).order_by("pk").values_list("tipo", flat=True))

    def ha_dias(self, dias, *ids):
        """Põe as versões (todas, sem ids) no passado."""
        l = VersaoDoProjeto.objects.filter(pk__in=ids) if ids else VersaoDoProjeto.objects.all()
        for v in l:
            VersaoDoProjeto.objects.filter(pk=v.pk).update(quando=v.quando - timedelta(days=dias), dia=v.dia - timedelta(days=dias) if v.dia else None)


class FormaOriginalTests(BaseVersoes):
    def test_projeto_antigo_guarda_o_que_estava_salvo_antes_de_passar_por_cima(self):
        ProjetoArquiteto.objects.filter(pk=self.projeto.pk).update(edicao=42, atualizado=timezone.now() - timedelta(days=9), atualizado_por=self.chefe)
        antes = ProjetoArquiteto.objects.get().dados
        self.salvar(planta(3))
        original = VersaoDoProjeto.objects.get()
        self.assertEqual((original.tipo, original.dados, original.criado_por), (Tipo.ORIGINAL, antes, self.chefe))
        self.assertTrue(original.resumo["ja_existia"])
        self.assertEqual(original.quando.date(), (timezone.now() - timedelta(days=9)).date(), "a data é a da planta, não a de hoje")
        self.assertEqual(original.dia, timezone.localdate(), "é também como estava quando abriu hoje")
        for largura in (4, 5, 4.5):
            self.salvar(planta(largura))
        self.assertEqual(self.tipos(), [Tipo.ORIGINAL], "o salvar automático não enche o Histórico")
        original.refresh_from_db()
        self.assertEqual(original.dados, antes)

    def test_projeto_novo_a_original_e_a_primeira_planta_com_objetos(self):
        ProjetoArquiteto.objects.filter(pk=self.projeto.pk).update(dados=regras.limpar_documento(documento(objetos=[])))
        self.salvar(documento(objetos=[], tema="mar"))
        self.assertEqual(self.tipos(), [], "a sala vazia não é a forma original")
        self.salvar(planta(5))
        self.salvar(planta(6))
        original = VersaoDoProjeto.objects.get()
        self.assertEqual(original.dados["objetos"][0]["w"], 5)
        self.assertNotIn("ja_existia", original.resumo)
        self.assertIsNone(original.dia, "o projeto que nasceu hoje começou o dia vazio")

    def test_a_copia_nasce_com_a_original_dela(self):
        self.enviar("duplicar", {"id": self.projeto.pk}, tela="/arquiteto/")
        copia = ProjetoArquiteto.objects.exclude(pk=self.projeto.pk).get()
        self.enviar("salvar", {"dados": json.dumps(planta(2.5)), "edicao": copia.edicao}, pk=copia.pk)
        original = VersaoDoProjeto.objects.get()
        self.assertEqual((original.projeto, original.dados), (copia, self.projeto.dados))
        self.assertNotIn("ja_existia", original.resumo)

    def test_abrir_o_historico_antes_de_mexer_ja_mostra_a_original(self):
        l = self.lista()
        self.assertEqual([(v["tipo"], v["atual"]) for v in l], [(Tipo.ORIGINAL, True)])
        self.assertEqual(self.lista(), l, "abrir de novo não cria outra")

    def test_a_original_nunca_sai_e_as_mais_velhas_saem_primeiro(self):
        self.salvar(planta(3))
        self.ha_dias(400)
        with mock.patch.object(versoes, "MAXIMO", 4):
            for largura in (3.5, 4, 4.5, 5, 5.5):
                self.salvar(planta(largura), "manual")
        guardadas = [(v.tipo, v.dados["objetos"][0]["w"]) for v in VersaoDoProjeto.objects.order_by("quando")]
        # a original e a do começo do dia ficam; das salvas à mão, as duas mais novas
        self.assertEqual(guardadas, [(Tipo.ORIGINAL, 6), (Tipo.DIA, 3), (Tipo.MANUAL, 5), (Tipo.MANUAL, 5.5)])


class ComecoDoDiaTests(BaseVersoes):
    def test_cada_dia_guarda_como_estava_antes_da_primeira_mudanca(self):
        self.salvar(planta(3))
        self.ha_dias(1)
        self.salvar(planta(4))
        self.salvar(planta(5))
        dia = VersaoDoProjeto.objects.get(tipo=Tipo.DIA)
        self.assertEqual((dia.dados["objetos"][0]["w"], dia.dia), (3, timezone.localdate()))
        l = self.lista()
        self.assertEqual([(v["tipo"], v["de_hoje"]) for v in l], [(Tipo.DIA, True), (Tipo.ORIGINAL, False)])

    def test_o_dia_que_comeca_numa_versao_guardada_so_marca_ela(self):
        self.salvar(planta(3), "manual")
        self.ha_dias(1)
        self.salvar(planta(4))
        self.assertEqual(self.tipos(), [Tipo.ORIGINAL, Tipo.MANUAL])
        self.assertEqual(VersaoDoProjeto.objects.get(tipo=Tipo.MANUAL).dia, timezone.localdate())

    def test_o_salvar_comum_faz_uma_consulta_so_a_mais(self):
        """O automático roda a cada mexida e o banco está longe: nada de reler o documento."""
        self.salvar(planta(3))
        lidas = []
        with mock.patch.object(versoes.Lugar, "ler", side_effect=lambda **_: lidas.append(1)):
            self.salvar(planta(4))
        self.assertEqual(lidas, [])
        with self.assertNumQueries(1):
            self.assertIsNone(versoes.antes_de_gravar(versoes.Lugar(self.projeto.pk), 3))


class SalvasAMaoTests(BaseVersoes):
    def test_salvar_a_mao_guarda_quem_quando_e_os_numeros(self):
        vendas = User.objects.create_superuser("bia", "bia@example.com", "senha-segura", first_name="Bia", last_name="Teste")
        self.salvar(planta(4), "manual", user=vendas)
        v = self.lista()[0]
        self.assertEqual((v["tipo"], v["quem"], v["atual"]), (Tipo.MANUAL, "Bia Teste", True))
        self.assertEqual((v["resumo"]["area"], v["resumo"]["areas"], v["resumo"]["maquinas"]), (96, 1, 0))

    def test_a_mesma_planta_nao_entra_duas_vezes(self):
        self.salvar(planta(4), "manual")
        self.salvar(planta(5), "manual")
        velha = VersaoDoProjeto.objects.filter(tipo=Tipo.MANUAL).order_by("quando").first()
        self.salvar(planta(4), "manual")
        self.assertEqual(self.tipos(), [Tipo.ORIGINAL, Tipo.MANUAL, Tipo.MANUAL])
        velha.refresh_from_db()
        self.assertEqual(VersaoDoProjeto.objects.order_by("-quando").first(), velha, "a que foi salva de novo é a mais nova da lista")
        # salvar a original de novo não muda a data nem o nome dela
        original = VersaoDoProjeto.objects.values().get(tipo=Tipo.ORIGINAL)
        self.salvar(documento(), "manual")
        self.assertEqual(VersaoDoProjeto.objects.values().get(tipo=Tipo.ORIGINAL), original)
        self.assertEqual(VersaoDoProjeto.objects.count(), 3)

    def test_a_ordem_das_chaves_nao_faz_outra_planta(self):
        self.assertEqual(versoes.impressao({"a": 1, "b": [2.5]}), versoes.impressao(json.loads('{"b": [2.5], "a": 1}')))
        self.assertEqual(versoes.impressao({"y": 0.0, "w": [-0.0, 6.0]}), versoes.impressao({"y": 0, "w": [0, 6]}), "o banco devolve 0.0 e o navegador manda 0")
        self.assertNotEqual(versoes.impressao({"a": 1}), versoes.impressao({"a": 1.5}))
        self.assertNotEqual(versoes.impressao({"a": 1}), versoes.impressao({"a": True}))

    def test_o_que_a_tela_pede_errado_nao_vira_versao(self):
        self.salvar(planta(4), "original")
        self.salvar(planta(5), "qualquer")
        self.assertEqual(self.tipos(), [Tipo.ORIGINAL])

    def test_a_versao_guarda_o_documento_limpo_e_a_miniatura_sem_as_notas(self):
        doc = planta(4) | {"segredo": "x"}
        doc["objetos"].append({"id": "x1", "tipo": "invasor"})
        self.salvar(doc, "manual")
        v = VersaoDoProjeto.objects.get(tipo=Tipo.MANUAL)
        self.assertEqual(v.dados, ProjetoArquiteto.objects.get().dados)
        self.assertNotIn("segredo", v.dados)
        self.assertEqual(len(v.dados["objetos"]), 1)
        self.assertNotIn("nota", json.dumps(v.planta))
        self.assertEqual(v.planta["objetos"][0]["w"], 4)

    def test_a_miniatura_do_projeto_enorme_vai_sem_os_blocos_de_dentro(self):
        o = {"id": "a", "tipo": "area", "area": "mundo", "x": 0, "z": 0, "w": 9, "d": 9, "h": 3, "nx": 9, "nz": 9, "blocos": [{"t": "torre", "x": 0, "z": 0, "w": 1, "d": 1}] * 240}
        self.assertEqual(len(versoes.planta_de({"objetos": [o]})["objetos"][0]["blocos"]), 240)
        self.assertNotIn("blocos", versoes.planta_de({"objetos": [o] * 4})["objetos"][0])

    def test_o_historico_com_defeito_nao_perde_o_que_a_pessoa_salvou(self):
        with mock.patch.object(versoes, "guardar", side_effect=RuntimeError("quebrou")), self.assertLogs("sistema_interno.arquiteto.versoes", "ERROR"):
            self.salvar(planta(4), "manual")
        self.assertEqual(ProjetoArquiteto.objects.get().dados["objetos"][0]["w"], 4)

    def test_sem_a_tabela_o_salvar_continua(self):
        with mock.patch.object(versoes, "tabela_pronta", return_value=False):
            self.salvar(planta(4), "manual")
            self.assertEqual(self.enviar("versoes").status_code, 400)
        self.assertEqual(VersaoDoProjeto.objects.count(), 0)


class VoltarTests(BaseVersoes):
    def test_voltar_devolve_a_planta_e_guarda_a_da_tela(self):
        self.salvar(planta(3))
        original = self.lista()[-1]
        self.salvar(planta(7), "antes")  # o que a tela faz antes de voltar
        r = self.enviar("versao", {"versao": original["id"]})
        self.assertEqual(r.status_code, 200)
        self.assertEqual(r.json()["documento"], self.projeto.dados)
        self.assertEqual(ProjetoArquiteto.objects.get().dados["objetos"][0]["w"], 7, "abrir a versão não mexe no projeto")
        self.salvar(r.json()["documento"])
        l = self.lista()
        self.assertEqual([(v["tipo"], v["atual"]) for v in l], [(Tipo.ANTES, False), (Tipo.ORIGINAL, True)])
        # e dá para desfazer
        desfeito = self.enviar("versao", {"versao": l[0]["id"]}).json()["documento"]
        self.assertEqual(desfeito["objetos"][0]["w"], 7)

    def test_a_imagem_apagada_depois_nao_volta_na_parede(self):
        imagem = ImagemArquiteto.objects.create(projeto=self.projeto, tipo=ImagemArquiteto.Tipo.FOTO, arquivo="arquiteto/x.jpg")
        self.salvar(documento(ambiente={"paredes": [{"foto": imagem.pk}]}), "manual")
        v = VersaoDoProjeto.objects.get(tipo=Tipo.MANUAL)
        self.assertEqual(regras.imagens_usadas(self.enviar("versao", {"versao": v.pk}).json()["documento"]), {imagem.pk})
        imagem.delete()
        self.assertEqual(regras.imagens_usadas(self.enviar("versao", {"versao": v.pk}).json()["documento"]), set())

    def test_a_versao_de_outro_projeto_nao_abre_e_a_fabrica_nao_entra(self):
        self.salvar(planta(3), "manual")
        v = VersaoDoProjeto.objects.first()
        outro = ProjetoArquiteto.objects.create(nome="Outro", dados=regras.limpar_documento(documento()))
        for pedido in (v.pk, "", "abc", "9" * 30):
            r = self.enviar("versao", {"versao": pedido}, pk=outro.pk)
            self.assertIn(r.status_code, (404, 409), pedido)
            self.assertNotIn(b"contorno", r.content)
        fabrica = User.objects.create_user("fabrica", "f@example.com", "senha-segura", is_staff=True)
        fabrica.groups.add(Group.objects.get_or_create(name=PRODUCAO)[0])
        for acao in ("versoes", "versao", "conflito", "copia"):
            self.assertIn(self.enviar(acao, {"versao": v.pk}, user=fabrica).status_code, (302, 403), acao)

    def test_excluir_o_projeto_leva_o_historico(self):
        self.salvar(planta(3), "manual")
        ProjetoArquiteto.objects.get().delete()
        self.assertFalse(VersaoDoProjeto.objects.exists())


class ConflitoTests(BaseVersoes):
    def test_a_gravacao_recusada_nao_deixa_versao(self):
        self.salvar(planta(3))
        antes = self.tipos()
        self.salvar(planta(9), "manual", edicao=1, status=409)
        self.assertEqual(self.tipos(), antes)
        self.assertEqual(ProjetoArquiteto.objects.get().dados["objetos"][0]["w"], 3)

    def test_ficar_com_a_minha_guarda_a_mais_nova_e_so_entao_passa_por_cima(self):
        outra = User.objects.create_superuser("ana", "ana@example.com", "senha-segura", first_name="Ana")
        self.salvar(planta(3), user=outra)
        r = self.enviar("conflito", {"fazer": "ver"}).json()
        self.assertEqual((r["quem"], r["eu"], r["edicao"]), ("Ana", False, 2))
        self.assertEqual(VersaoDoProjeto.objects.filter(tipo=Tipo.OUTRA).count(), 0, "só olhar não guarda nada")
        r = self.enviar("conflito", {"fazer": "ficar_com_a_minha"}).json()
        self.salvar(planta(9), edicao=r["edicao"])
        guardada = VersaoDoProjeto.objects.get(tipo=Tipo.OUTRA)
        self.assertEqual((guardada.dados["objetos"][0]["w"], guardada.criado_por), (3, outra))
        self.assertEqual(ProjetoArquiteto.objects.get().dados["objetos"][0]["w"], 9)

    def test_abrir_a_nova_guarda_a_da_tela_sem_mexer_no_projeto(self):
        self.salvar(planta(3))
        antes = ProjetoArquiteto.objects.values("dados", "edicao").get()
        self.assertEqual(self.enviar("conflito", {"fazer": "abrir_a_nova", "dados": json.dumps(planta(9))}).status_code, 200)
        self.assertEqual(ProjetoArquiteto.objects.values("dados", "edicao").get(), antes)
        self.assertEqual(VersaoDoProjeto.objects.get(tipo=Tipo.OUTRA).dados["objetos"][0]["w"], 9)
        self.assertEqual(self.enviar("conflito", {"fazer": "apagar"}).status_code, 400)

    def test_a_copia_do_aparelho_que_ja_chegou_nao_e_oferecida(self):
        self.salvar(planta(3))
        self.assertEqual(self.enviar("copia", {"dados": json.dumps(planta(3))}).json()["igual"], True)
        r = self.enviar("copia", {"dados": json.dumps(planta(4))}).json()
        self.assertEqual((r["igual"], r["edicao"]), (False, 2))
        self.assertEqual(self.enviar("copia", {"dados": "nada disso"}).status_code, 400)


class HistoricoDaOpcaoTests(BaseVersoes):
    def setUp(self):
        super().setUp()
        self.opcao = OpcaoDoProjeto.objects.create(projeto=self.projeto, nome="Ideia 1", dados=regras.limpar_documento(planta(2)), criado_por=self.chefe)
        self.na_opcao = f"{self.tela}?opcao={self.opcao.pk}"

    def test_a_opcao_tem_o_historico_dela(self):
        self.salvar(planta(5), "manual", tela=self.na_opcao)
        self.assertEqual(self.tipos(opcao=self.opcao), [Tipo.ORIGINAL, Tipo.MANUAL])
        self.assertEqual(self.tipos(opcao=None), [], "o projeto não ganhou versão da opção")
        self.assertEqual([v["resumo"]["area"] for v in self.lista(self.na_opcao)], [96, 96])
        original = VersaoDoProjeto.objects.get(tipo=Tipo.ORIGINAL)
        self.assertEqual((original.dados["objetos"][0]["w"], original.criado_por), (2, self.chefe))
        # a do projeto não abre pela opção, nem a da opção pelo projeto
        self.assertIn(self.enviar("versao", {"versao": original.pk}).status_code, (404, 409))
        self.assertEqual(self.enviar("versao", {"versao": original.pk}, tela=self.na_opcao).status_code, 200)
        self.assertEqual([v["tipo"] for v in self.lista()], [Tipo.ORIGINAL])

    def test_tirar_a_opcao_leva_o_historico_dela(self):
        self.salvar(planta(5), "manual", tela=self.na_opcao)
        self.lista()
        self.enviar("opcao", {"opcao": self.opcao.pk, "fazer": "tirar"})
        self.assertEqual(self.tipos(), [Tipo.ORIGINAL], "ficou só o do projeto")

    def test_o_conflito_na_opcao(self):
        self.salvar(planta(5), tela=self.na_opcao)
        self.salvar(planta(6), tela=self.na_opcao, edicao=1, status=409)
        r = self.enviar("conflito", {"fazer": "ficar_com_a_minha"}, tela=self.na_opcao).json()
        self.assertEqual((r["edicao"], r["quem"]), (2, ""))
        self.salvar(planta(6), tela=self.na_opcao, edicao=2)
        self.assertEqual(self.tipos(opcao=self.opcao), [Tipo.ORIGINAL, Tipo.OUTRA])


class EditorDizQuandoFoiSalvoTests(BaseVersoes):
    def test_a_tela_recebe_a_hora_do_que_esta_salvo(self):
        self.client.force_login(self.chefe)
        dados = self.client.get(self.tela, HTTP_HOST=HOST).context["dados"]
        self.assertTrue(dados["salvo_em"].startswith(timezone.localtime(self.projeto.atualizado).isoformat(timespec="seconds")[:16]))
        self.assertTrue(dados["tem_historico"])


class SalvarEmNodeTests(SimpleTestCase):
    """A guarda do que não foi salvo (guarda.js), em Node e sem tela."""

    def rodar(self, parte):
        node = shutil.which("node")
        if not node:
            self.skipTest("Instale o Node para conferir o salvar do projeto 3D")
        r = subprocess.run([node, str(Path(__file__).resolve().parent / "tests_js" / "salvar.mjs"), parte], capture_output=True, text=True, timeout=60, env={**os.environ, "TZ": "America/Sao_Paulo"})
        self.assertEqual(r.returncode, 0, r.stdout[-3000:] + r.stderr[-1500:])

    def test_os_tres_estados(self):
        self.rodar("estados")

    def test_salva_sozinho_e_junta_as_mexidas(self):
        self.rodar("sozinho")

    def test_sem_internet_fica_a_copia_no_aparelho(self):
        self.rodar("semrede")

    def test_a_gravacao_sem_resposta_que_chegou_nao_vira_conflito(self):
        self.rodar("eco")

    def test_duas_janelas_no_mesmo_projeto(self):
        self.rodar("conflito")

    def test_sair_com_e_sem_salvar(self):
        self.rodar("sair")

    def test_as_palavras_das_horas(self):
        self.rodar("horas")
