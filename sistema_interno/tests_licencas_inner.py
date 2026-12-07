"""A tela "Licenças das máquinas" e o admin delas, revisados (LEIA-ME-V10, seção 169)."""
import importlib
from unittest import mock

from django.apps import apps as django_apps
from django.contrib.auth.models import User
from django.db import IntegrityError
from django.test import TestCase

from core.models import ApkGerado, Estabelecimentos, LicencaMaquina

INTERNO = {"HTTP_HOST": "interno.localhost"}


class TelaLicencasTests(TestCase):
    def setUp(self):
        self.dono = User.objects.create_superuser("dono", "d@exemplo.invalid", "x")
        self.client.force_login(self.dono)

    def _abrir(self, **params):
        return self.client.get("/site/licencas/", params, **INTERNO)

    def test_so_o_superusuario_abre(self):
        funcionario = User.objects.create_user("func", "f@exemplo.invalid", "x", is_staff=True)
        self.client.force_login(funcionario)
        self.assertNotEqual(self._abrir().status_code, 200)

    def test_numeros_de_cima_sao_os_de_verdade(self):
        estab = Estabelecimentos.objects.create(nome_estabelecimento="Bar Sintético")
        criadas = LicencaMaquina.criar_varias(quantidade=3, jogo_slug="lazer-shot", estabelecimento=estab)
        ApkGerado.objects.create(licenca=criadas[0], variante="lazer-shot", criptografado=True)
        r = self._abrir()
        self.assertEqual(r.status_code, 200)
        self.assertEqual(r.context["total"], 3)
        self.assertEqual(r.context["com_apk"], 1)
        self.assertEqual(r.context["sem_apk"], 2)
        self.assertEqual(r.context["estab_atendidos"], 1)
        self.assertEqual(r.context["proximo_numero"], 4)
        # nada de "máquinas ativadas": gerar o serial não ativa máquina nenhuma
        self.assertNotContains(r, "Máquinas ativadas")
        self.assertNotContains(r, "Com máquina ativada")
        self.assertContains(r, "O jogo roda 100% offline.")
        self.assertContains(r, "APK montado em")
        self.assertContains(r, "Ainda não montado pelo Gerador")

    def test_pagina_de_24_busca_pelo_numero_e_filtro_de_apk(self):
        criadas = LicencaMaquina.criar_varias(quantidade=30, jogo_slug="slam-arena")
        r = self._abrir()
        self.assertEqual(len(r.context["licencas"]), 24)
        self.assertTrue(r.context["pagina"].has_next())
        self.assertEqual(len(self._abrir(pagina=2).context["licencas"]), 6)
        alvo = criadas[6]  # Nº 0007
        for texto in ("7", "0007", "Nº 7", "n0007", "#7"):
            achadas = self._abrir(q=texto).context["licencas"]
            self.assertEqual([x.pk for x in achadas], [alvo.pk], texto)
        self.assertEqual([x.pk for x in self._abrir(q=alvo.serial[:9]).context["licencas"]], [alvo.pk])
        ApkGerado.objects.create(licenca=alvo, variante="slam-arena")
        self.assertEqual([x.pk for x in self._abrir(apk="com").context["licencas"]], [alvo.pk])
        self.assertEqual(self._abrir(apk="sem").context["pagina"].paginator.count, 29)

    def test_cada_maquina_tem_o_link_da_ficha(self):
        lic = LicencaMaquina.criar_varias(quantidade=1, jogo_slug="hit-music")[0]
        self.assertContains(self._abrir(), f"/system/core/licencamaquina/{lic.pk}/change/")

    def test_gerar_pelo_painel(self):
        r = self.client.post("/site/licencas/", {
            "acao": "gerar", "jogo": "dragon-bowling", "quantidade": "2",
            "estabelecimento_nome": "Shopping Sintético", "apelido": "Boliche",
        }, **INTERNO)
        self.assertEqual(r.status_code, 302)
        lics = list(LicencaMaquina.objects.order_by("numero_maquina"))
        self.assertEqual([x.numero_maquina for x in lics], [1, 2])
        self.assertEqual([x.apelido for x in lics], ["Boliche #1", "Boliche #2"])

    def test_tela_carrega_o_estilo_dos_jogos_e_o_script_proprio(self):
        r = self._abrir()
        self.assertContains(r, "interno/games.css")  # sem ela o topo saía sem estilo
        self.assertContains(r, "interno/licencas.js")
        self.assertNotContains(r, "<select")
        self.assertNotContains(r, "alert(")


class CriarLicencasTests(TestCase):
    def test_numero_repetido_tenta_de_novo_em_vez_de_dar_erro(self):
        original = LicencaMaquina.objects.bulk_create
        chamadas = []

        def bulk_create(novos, *a, **k):
            chamadas.append(len(novos))
            if len(chamadas) == 1:  # outra geração gravou o mesmo Nº um instante antes
                raise IntegrityError("UNIQUE constraint failed: numero_maquina")
            return original(novos, *a, **k)

        with mock.patch.object(LicencaMaquina.objects, "bulk_create", side_effect=bulk_create):
            criadas = LicencaMaquina.criar_varias(quantidade=2, jogo_slug="lazer-shot")
        self.assertEqual(len(chamadas), 2)
        self.assertEqual(len(criadas), 2)
        self.assertEqual(LicencaMaquina.objects.count(), 2)

    def test_criada_uma_a_uma_ganha_serial_e_numero(self):
        LicencaMaquina.criar_varias(quantidade=2, jogo_slug="lazer-shot")
        a = LicencaMaquina.objects.create(jogo_slug="super-boxing")
        b = LicencaMaquina.objects.create(jogo_slug="super-boxing")
        self.assertRegex(a.serial, r"^[A-Z2-9]{4}(-[A-Z2-9]{4}){3}$")
        self.assertNotEqual(a.serial, b.serial)
        self.assertEqual((a.numero_maquina, b.numero_maquina), (3, 4))

    def test_admin_adicionar_cria_com_serial(self):
        dono = User.objects.create_superuser("dono", "d@exemplo.invalid", "x")
        self.client.force_login(dono)
        r = self.client.post("/system/core/licencamaquina/add/", {
            "jogo_slug": "grid-blast", "apelido": "Pelo admin", "ativo": "on",
            "apks-TOTAL_FORMS": "0", "apks-INITIAL_FORMS": "0",
            "apks-MIN_NUM_FORMS": "0", "apks-MAX_NUM_FORMS": "1000",
        })
        self.assertEqual(r.status_code, 302, getattr(r, "context", None) and r.context.get("errors"))
        lic = LicencaMaquina.objects.get(apelido="Pelo admin")
        self.assertTrue(lic.serial)
        self.assertEqual(lic.numero_maquina, 1)

    def test_admin_diz_que_liberar_nao_trava_maquina_offline(self):
        dono = User.objects.create_superuser("dono", "d@exemplo.invalid", "x")
        self.client.force_login(dono)
        lic = LicencaMaquina.criar_varias(quantidade=1, jogo_slug="grid-blast")[0]
        ApkGerado.objects.create(licenca=lic, variante="grid-blast", criptografado=True)
        lista = self.client.get("/system/core/licencamaquina/")
        self.assertContains(lista, "criptografado")
        self.assertContains(lista, "licenca_maquina.css")
        ficha = self.client.get(f"/system/core/licencamaquina/{lic.pk}/change/")
        self.assertContains(ficha, "rodam 100% OFFLINE")
        self.assertContains(ficha, "não trava a máquina na rua")
        self.assertNotContains(ficha, "Desmarcado, a máquina NÃO roda o jogo")


class MigracaoNumeracaoTests(TestCase):
    """A 0244 só numera as que estão sem Nº: nunca renumera (o Nº está escrito na máquina)."""

    def test_so_preenche_as_vazias_depois_do_maior(self):
        mig = importlib.import_module("core.migrations.0244_numerar_maquinas_sem_numero")
        LicencaMaquina.criar_varias(quantidade=2, jogo_slug="lazer-shot")  # Nº 1 e 2
        LicencaMaquina.objects.filter(numero_maquina=1).update(numero_maquina=7)
        vazia = LicencaMaquina.criar_varias(quantidade=1, jogo_slug="lazer-shot")[0]
        LicencaMaquina.objects.filter(pk=vazia.pk).update(numero_maquina=None)
        mig._numerar_sem_numero(django_apps, None)
        self.assertEqual(sorted(LicencaMaquina.objects.values_list("numero_maquina", flat=True)), [2, 7, 8])
        mig._numerar_sem_numero(django_apps, None)  # de novo: nada muda
        self.assertEqual(sorted(LicencaMaquina.objects.values_list("numero_maquina", flat=True)), [2, 7, 8])
