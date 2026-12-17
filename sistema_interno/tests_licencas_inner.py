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

    def test_cada_maquina_tem_o_link_da_ficha_no_proprio_painel(self):
        lic = LicencaMaquina.criar_varias(quantidade=1, jogo_slug="hit-music")[0]
        r = self._abrir()
        self.assertContains(r, f'href="/site/licencas/{lic.pk}/"')
        # nada desta tela leva ao admin do Django (LEIA-ME-V10, seção 171)
        self.assertNotContains(r, "/system/")
        self.assertNotContains(r, "Fichas completas")
        self.assertNotIn("lista_admin", r.context)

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


class FichaDaMaquinaTests(TestCase):
    """A ficha de cada máquina é uma tela do painel, não o admin do Django (seção 171)."""

    def setUp(self):
        self.dono = User.objects.create_superuser("dono", "d@exemplo.invalid", "x")
        self.client.force_login(self.dono)
        self.estab = Estabelecimentos.objects.create(nome_estabelecimento="Bar Sintético")
        self.lics = LicencaMaquina.criar_varias(quantidade=2, jogo_slug="lazer-shot", estabelecimento=self.estab)
        self.lic = self.lics[0]  # Nº 0001 (a Nº 0002 é a de número mais alto)
        self.rota = f"/site/licencas/{self.lic.pk}/"

    def _abrir(self, lic=None, **extra):
        return self.client.get(f"/site/licencas/{(lic or self.lic).pk}/", **{**INTERNO, **extra})

    def _enviar(self, dados, lic=None, **extra):
        return self.client.post(f"/site/licencas/{(lic or self.lic).pk}/", dados, **{**INTERNO, **extra})

    # ------------------------------------------------------------ quem abre

    def test_so_o_superusuario_abre_e_so_no_painel(self):
        self.assertEqual(self._abrir().status_code, 200)
        # o mesmo caminho no site público não é a ficha
        self.assertNotEqual(self.client.get(self.rota).status_code, 200)
        funcionario = User.objects.create_user("func", "f@exemplo.invalid", "x", is_staff=True)
        self.client.force_login(funcionario)
        self.assertNotEqual(self._abrir().status_code, 200)
        self.assertEqual(self._enviar({"acao": "salvar", "apelido": "invasão"}).status_code, 302)
        self.assertEqual(LicencaMaquina.objects.get(pk=self.lic.pk).apelido, "")
        self.client.logout()
        r = self._abrir()
        self.assertEqual(r.status_code, 302)
        self.assertIn("/login/inner/", r["Location"])

    def test_ficha_que_nao_existe_volta_para_a_lista_com_o_recado(self):
        r = self.client.get("/site/licencas/999999/", follow=True, **INTERNO)
        self.assertEqual(r.redirect_chain, [("/site/licencas/", 302)])
        self.assertContains(r, "Essa máquina não está mais no catálogo.")

    # ------------------------------------------------------------ o que mostra

    def test_mostra_a_maquina_e_nada_leva_ao_admin(self):
        r = self._abrir()
        self.assertContains(r, self.lic.serial)
        self.assertContains(r, "Nº 0001")
        self.assertContains(r, "Lazer Shot")
        self.assertContains(r, 'value="Bar Sintético"')
        self.assertContains(r, "Ainda não montado pelo Gerador")
        self.assertContains(r, "Nenhuma montagem registrada para esta máquina ainda.")
        # o que fazer com o Nº: é com ele que o Gerador acha a máquina
        self.assertContains(r, "escolha “Máquina que já existe” e digite o Nº 0001")
        self.assertContains(r, 'href="/site/licencas/#maquinas"')  # o caminho de volta
        self.assertContains(r, "js-copiar")
        self.assertContains(r, "interno/games.css")
        self.assertContains(r, "interno/licencas.js")
        self.assertNotContains(r, "/system/")
        self.assertNotContains(r, "<select")
        # os botões do admin que não ligam nem desligam máquina offline ficaram de fora
        pagina = r.content.decode()
        for campo in ('name="liberado"', 'name="liberado_ate"', 'name="ativo"', 'name="numero_maquina"', 'name="serial"'):
            self.assertNotIn(campo, pagina)
        self.assertNotContains(r, "Do uso antigo")

    def test_historico_do_gerador_com_apk_e_exe(self):
        ApkGerado.objects.create(
            licenca=self.lic, variante="dragon-bowling-tvbox", criptografado=True, commit="a1b2c3d4e5f6",
            sha256_apk="f" * 64, tamanho=52 * 1024 * 1024, usuario=self.dono, computador="PC-DA-OFICINA",
            versao_app="2.0.1",
        )
        ApkGerado.objects.create(licenca=self.lic, variante="jogo-qualquer-windows", criptografado=False)
        r = self._abrir()
        self.assertEqual(r.context["n_montagens"], 2)
        self.assertEqual([m.e_exe for m in r.context["montagens"]], [True, False])  # a mais nova primeiro
        self.assertContains(r, "Dragon Bowling — TV Box Android 7 (Mali-450)")
        self.assertContains(r, "PC-DA-OFICINA")
        self.assertContains(r, "2.0.1")
        self.assertContains(r, "52,0 MB")
        self.assertContains(r, "a1b2c3d")
        self.assertNotContains(r, "a1b2c3d4e5f6")  # o commit aparece curto
        self.assertContains(r, "f" * 64)
        self.assertContains(r, "Sem criptografia")
        self.assertContains(r, "2 montagens")
        self.assertNotContains(r, "Ainda não montado pelo Gerador")
        self.assertNotContains(r, "Nenhuma montagem registrada")

    def test_historico_guarda_o_nome_da_versao_que_saiu_do_gerador(self):
        """LEIA-ME 180: as versões do Dragon Bowling guardadas continuam com nome (e APK/EXE certo) na ficha."""
        ApkGerado.objects.create(licenca=self.lic, variante="dragon-bowling-pro-ultra", criptografado=True)
        ApkGerado.objects.create(licenca=self.lic, variante="dragon-bowling-windows", criptografado=True)
        r = self._abrir()
        self.assertEqual([m.e_exe for m in r.context["montagens"]], [True, False])  # a mais nova primeiro
        self.assertContains(r, "Dragon Bowling — Pro Ultra 4K (Android 10)")
        self.assertContains(r, "Dragon Bowling — Windows (.exe)")

    def test_dados_do_uso_antigo_aparecem_so_para_leitura(self):
        LicencaMaquina.objects.filter(pk=self.lic.pk).update(device="aparelho-sintetico-123", ultimo_ip="203.0.113.7")
        r = self._abrir()
        self.assertContains(r, "Do uso antigo")
        self.assertContains(r, "aparelho-sintetico-123")
        self.assertNotIn('name="device"', r.content.decode())

    # ------------------------------------------------------------ salvar

    def test_salvar_corrige_estabelecimento_apelido_e_observacao(self):
        r = self._enviar({
            "acao": "salvar", "estabelecimento_nome": "  bar sintético ",  # o mesmo, noutra caixa
            "apelido": "Fliperama da entrada", "observacao": "Trocou de TV Box.\nFica no fundo.",
        })
        self.assertEqual((r.status_code, r["Location"]), (302, self.rota))
        lic = LicencaMaquina.objects.get(pk=self.lic.pk)
        self.assertEqual(lic.estabelecimento_id, self.estab.pk)  # reaproveitou, não duplicou
        self.assertEqual(Estabelecimentos.objects.count(), 1)
        self.assertEqual(lic.apelido, "Fliperama da entrada")
        self.assertIn("Fica no fundo.", lic.observacao)
        # o que identifica a máquina não muda nem com POST feito à mão
        self._enviar({"acao": "salvar", "serial": "AAAA-AAAA-AAAA-AAAA", "numero_maquina": "99", "jogo_slug": "slam-arena"})
        lic.refresh_from_db()
        self.assertEqual((lic.serial, lic.numero_maquina, lic.jogo_slug), (self.lic.serial, 1, "lazer-shot"))

    def test_salvar_com_nome_novo_cadastra_e_vazio_tira_o_estabelecimento(self):
        self._enviar({"acao": "salvar", "estabelecimento_nome": "Shopping Sintético"})
        lic = LicencaMaquina.objects.select_related("estabelecimento").get(pk=self.lic.pk)
        self.assertEqual(lic.estabelecimento.nome_estabelecimento, "Shopping Sintético")
        r = self.client.post(self.rota, {"acao": "salvar", "estabelecimento_nome": ""}, follow=True, **INTERNO)
        self.assertContains(r, "Ficha da máquina Nº 0001 salva.")
        self.assertContains(r, "sem estabelecimento")
        self.assertIsNone(LicencaMaquina.objects.get(pk=self.lic.pk).estabelecimento_id)

    def test_salvar_aparece_no_gerador(self):
        """O Gerador acha a máquina pelo Nº e recebe o que a ficha corrigiu."""
        self._enviar({"acao": "salvar", "estabelecimento_nome": "Shopping Sintético", "apelido": "Tiro ao alvo"})
        from rest_framework.authtoken.models import Token

        token = Token.objects.create(user=self.dono)
        r = self.client.get("/api/v1/gerador/licencas/buscar/", {"q": "1"}, HTTP_AUTHORIZATION=f"Token {token.key}")
        self.assertEqual(r.status_code, 200, r.content)
        self.assertEqual((r.json()["estabelecimento"], r.json()["apelido"]), ("Shopping Sintético", "Tiro ao alvo"))

    # ------------------------------------------------------------ excluir

    def test_excluir_pede_a_confirmacao_no_servidor(self):
        r = self.client.post(self.rota, {"acao": "excluir"}, follow=True, **INTERNO)
        self.assertEqual(r.redirect_chain, [(self.rota, 302)])
        self.assertContains(r, "para autorizar a exclusão")
        self.assertTrue(LicencaMaquina.objects.filter(pk=self.lic.pk).exists())
        # a tela manda a palavra pela janela de confirmação do painel
        pagina = self._abrir().content.decode()
        self.assertIn('name="confirmacao_exclusao" value="CONFIRMAR"', pagina)
        self.assertIn("data-ls-confirmar=", pagina)
        self.assertIn("data-ls-perigo", pagina)

    def test_excluir_tira_do_catalogo_com_o_historico(self):
        ApkGerado.objects.create(licenca=self.lic, variante="lazer-shot", criptografado=True)
        self.assertContains(self._abrir(), "apaga o registro de 1 montagem do Gerador")
        r = self.client.post(self.rota, {"acao": "excluir", "confirmacao_exclusao": "confirmar"}, follow=True, **INTERNO)
        self.assertEqual(r.redirect_chain, [("/site/licencas/", 302)])
        self.assertContains(r, f"Máquina Nº 0001 ({self.lic.serial}) saiu do catálogo, com 1 registro de montagem.")
        self.assertFalse(LicencaMaquina.objects.filter(pk=self.lic.pk).exists())
        self.assertEqual(ApkGerado.objects.count(), 0)
        self.assertTrue(LicencaMaquina.objects.filter(pk=self.lics[1].pk).exists())  # só a pedida
        self.assertTrue(Estabelecimentos.objects.filter(pk=self.estab.pk).exists())

    def test_o_aviso_de_excluir_diz_a_verdade_sobre_o_numero(self):
        """Só a de Nº mais alto devolve o número para o próximo serial."""
        aviso = "o próximo serial gerado recebe o Nº 0002 de novo"
        self.assertNotContains(self._abrir(), "de novo.")
        self.assertContains(self._abrir(self.lics[1]), aviso)
        self.assertContains(self._abrir(), "Não desliga a máquina na rua: o jogo roda offline.")
        self._enviar({"acao": "excluir", "confirmacao_exclusao": "CONFIRMAR"}, lic=self.lics[1])
        nova = LicencaMaquina.criar_varias(quantidade=1, jogo_slug="lazer-shot")[0]
        self.assertEqual(nova.numero_maquina, 2)

    def test_acao_desconhecida_nao_muda_nada(self):
        r = self._enviar({"acao": "liberar", "liberado": "on"})
        self.assertEqual((r.status_code, r["Location"]), (302, self.rota))
        self.assertFalse(LicencaMaquina.objects.get(pk=self.lic.pk).liberado)


class NadaDasLicencasLevaAoAdminTests(TestCase):
    """As telas das licenças não podem voltar a apontar para o admin do Django."""

    def test_templates_e_view_sem_link_para_o_admin(self):
        from pathlib import Path

        pasta = Path(__file__).resolve().parent
        for arquivo in ("templates/licencas_inner.html", "templates/licenca_ficha_inner.html"):
            texto = (pasta / arquivo).read_text(encoding="utf-8")
            self.assertNotIn("/system/", texto, arquivo)
            self.assertNotIn("admin:", texto, arquivo)
        view = (pasta / "views_licencas.py").read_text(encoding="utf-8")
        self.assertNotIn('reverse("admin:', view)

    def test_o_menu_fica_aceso_na_ficha(self):
        from sistema_interno import menu

        itens = [item for grupo in menu.BLOCOS.values() for item in grupo]
        (licencas,) = [item for item in itens if item.rota == "licencas_inner"]
        self.assertIn("licenca_ficha_inner", licencas.rotas_ativas)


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
