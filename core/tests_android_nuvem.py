"""O ANDROID NA NUVEM (LEIA-ME-V10, seção 162), com o SERVIÇO SIMULADO.

Nenhum Android de verdade aqui: o cliente da API é trocado por um falso, que
conta as sessões e devolve um endereço de imagem de mentira. O que se confere
é o lado do site: a fila, os limites, o tempo, a chave curta (e ela vencida),
a ficha, o fim da sessão, o envio do APK nativo e o painel.
"""

import datetime as dt
import json
import time
from unittest import mock

from django.contrib.auth import get_user_model
from django.core.cache import cache
from django.test import TestCase, override_settings
from django.utils import timezone

from . import android_nuvem, fichas
from .models import ConfigAndroidNuvem, FichaJogo, JogoCadastrado, SessaoAndroid
from .tests_recompensas_jogos import NAVEGADOR

TOKEN = "token-de-teste-com-mais-de-quarenta-caracteres-0123456789"


class ServicoFalso:
    """A API da ponte, de mentira: N Android, e o que foi pedido."""

    def __init__(self, total=1):
        self.total, self.abertas, self.instalados, self.encerradas = total, {}, [], []

    def __call__(self, cfg=None):
        return self

    def saude(self):
        return {"android": "ok", "total": self.total, "livres": self.total - len(self.abertas)}

    def instalar(self, nome, conteudo):
        self.instalados.append((nome, len(conteudo)))
        return "com.exemplo.jogo"

    def abrir(self, pacote, conta, minutos):
        if len(self.abertas) >= self.total:
            raise android_nuvem.ErroAndroid("cheio", "cheio")
        ident = f"s{len(self.abertas) + len(self.encerradas) + 1}"
        self.abertas[ident] = (pacote, conta, minutos)
        return {"id": ident, "whep": f"https://android.exemplo.test/jogar/{ident}/whep"}

    def encerrar(self, remoto):
        self.abertas.pop(remoto, None)
        self.encerradas.append(remoto)


class BaseAndroid(TestCase):
    def setUp(self):
        cache.clear()
        ambiente = mock.patch.dict("os.environ", {"ANDROID_NUVEM_TOKEN": TOKEN})
        ambiente.start()
        self.addCleanup(ambiente.stop)
        self.servico = ServicoFalso(total=1)
        trocar = mock.patch.object(android_nuvem, "cliente", self.servico)
        trocar.start()
        self.addCleanup(trocar.stop)
        ConfigAndroidNuvem.objects.create(pk=1, ligado=True, endereco="https://android.exemplo.test", sessoes_max=1, minutos_max=30)
        android_nuvem.limpar_config()
        self.jogo = JogoCadastrado.objects.create(nome="Corrida Nativa", slug="corrida-nativa", particular=False, android_pacote="com.exemplo.jogo")
        U = get_user_model()
        self.ana = U.objects.create_user("ana", "ana@exemplo.test", "x")
        self.bia = U.objects.create_user("bia", "bia@exemplo.test", "x")
        for u in (self.ana, self.bia):
            u.perfil.telefone = "(11) 91234-5678"
            u.perfil.save(update_fields=["telefone"])

    def tearDown(self):
        cache.clear()

    def pedir(self, usuario):
        self.client.force_login(usuario)
        return self.client.post(f"/jogos/{self.jogo.slug}/android/sessao/", "{}", content_type="application/json", HTTP_USER_AGENT=NAVEGADOR)


class FilaELimitesTests(BaseAndroid):
    def test_a_vaga_e_a_fila_e_a_vez_da_proxima(self):
        a = self.pedir(self.ana).json()
        self.assertEqual(a["estado"], "ativa")
        self.assertTrue(a["whep"].startswith("https://android.exemplo.test/jogar/s1/"))
        self.assertTrue(android_nuvem.chave_vale("s1", a["chave"]))
        b = self.pedir(self.bia).json()
        self.assertEqual((b["estado"], b["posicao"]), ("fila", 1))
        # a Ana sai: o app é limpo no serviço e a vaga vai para a Bia
        self.client.force_login(self.ana)
        self.client.post(f"/jogos/android/sessao/{a['token']}/encerrar/", HTTP_USER_AGENT=NAVEGADOR)
        self.assertIn("s1", self.servico.encerradas)
        self.client.force_login(self.bia)
        b = self.client.get(f"/jogos/android/sessao/{b['token']}/").json()
        self.assertEqual(b["estado"], "ativa")

    def test_uma_sessao_por_conta_e_o_mesmo_pedido_devolve_a_mesma(self):
        primeira = self.pedir(self.ana).json()
        segunda = self.pedir(self.ana).json()
        self.assertEqual(primeira["token"], segunda["token"])
        self.assertEqual(SessaoAndroid.objects.filter(usuario=self.ana).count(), 1)

    def test_o_tempo_maximo_encerra_e_libera(self):
        self.pedir(self.ana)
        b = self.pedir(self.bia).json()
        SessaoAndroid.objects.filter(usuario=self.ana).update(expira=timezone.now() - dt.timedelta(seconds=1))
        android_nuvem.arrumar()
        self.assertEqual(SessaoAndroid.objects.get(usuario=self.ana).motivo, "tempo")
        self.assertEqual(SessaoAndroid.objects.get(token=b["token"]).estado, "ativa")

    def test_quem_some_sai_da_fila(self):
        self.pedir(self.ana)
        self.pedir(self.bia)
        SessaoAndroid.objects.filter(usuario=self.bia).update(visto=timezone.now() - dt.timedelta(seconds=60), criada=timezone.now() - dt.timedelta(seconds=60))
        android_nuvem.arrumar()
        self.assertEqual(SessaoAndroid.objects.get(usuario=self.bia).estado, "encerrada")

    def test_sem_conta_desligado_e_sessao_de_outra_pessoa(self):
        r = self.client.post(f"/jogos/{self.jogo.slug}/android/sessao/", "{}", content_type="application/json", HTTP_USER_AGENT=NAVEGADOR)
        self.assertEqual(r.status_code, 403)
        a = self.pedir(self.ana).json()
        self.client.force_login(self.bia)
        self.assertEqual(self.client.get(f"/jogos/android/sessao/{a['token']}/").status_code, 404)
        ConfigAndroidNuvem.objects.filter(pk=1).update(ligado=False)
        android_nuvem.limpar_config()
        self.assertEqual(self.pedir(self.bia).status_code, 503)

    def test_jogo_por_ficha_so_com_o_passe(self):
        FichaJogo.objects.create(slug=self.jogo.slug, custo=10, minutos=15)
        fichas.limpar_config()
        r = self.pedir(self.ana)
        self.assertEqual((r.status_code, r.json()["codigo"]), (402, "ficha"))


class ChaveCurtaTests(BaseAndroid):
    def test_a_chave_vale_pouco_e_so_para_a_sessao(self):
        agora = time.time()
        chave = android_nuvem.chave_de_jogar("s9", agora)
        self.assertTrue(android_nuvem.chave_vale("s9", chave, agora + 60))
        self.assertFalse(android_nuvem.chave_vale("s9", chave, agora + 121))   # expirada
        self.assertFalse(android_nuvem.chave_vale("s8", chave, agora))         # outra sessão
        self.assertFalse(android_nuvem.chave_vale("s9", chave[:-2] + "xx", agora))  # adulterada
        self.assertFalse(android_nuvem.chave_vale("s9", "lixo", agora))

    def test_o_token_nunca_vai_para_a_pagina_nem_para_o_banco(self):
        self.client.force_login(self.ana)
        pagina = self.client.get(f"/jogos/{self.jogo.slug}/android/").content.decode()
        self.assertNotIn(TOKEN, pagina)
        self.assertIn("data-android", pagina)
        self.assertIn("data-rj-relogio", pagina)
        resposta = self.pedir(self.ana).content.decode()
        self.assertNotIn(TOKEN, resposta)
        self.assertFalse(any(TOKEN in str(v) for v in ConfigAndroidNuvem.objects.values().first().values()))


@override_settings(ALLOWED_HOSTS=["interno.testserver", "testserver"])
class PainelEEnvioTests(TestCase):
    def setUp(self):
        cache.clear()
        ambiente = mock.patch.dict("os.environ", {"ANDROID_NUVEM_TOKEN": TOKEN})
        ambiente.start()
        self.addCleanup(ambiente.stop)
        from sistema_interno.permissoes import atribuir_funcoes

        self.gestora = get_user_model().objects.create_user("rj-gestao", "g@exemplo.test", "x")
        atribuir_funcoes(self.gestora, ["gestao"])
        self.servico = ServicoFalso()
        trocar = mock.patch.object(android_nuvem, "cliente", self.servico)
        trocar.start()
        self.addCleanup(trocar.stop)

    def salvar(self, **campos):
        dados = {"action": "salvar_android", "android_ligado": "1", "android_endereco": "https://android.exemplo.test",
                 "android_sessoes": "2", "android_minutos": "30"}
        dados.update(campos)
        self.client.force_login(self.gestora)
        return self.client.post("/site/recompensas-jogos/", dados, HTTP_HOST="interno.testserver",
                                HTTP_X_REQUESTED_WITH="XMLHttpRequest", HTTP_ACCEPT="application/json")

    def test_salvar_e_testar(self):
        self.assertEqual(self.salvar().json()["status"], "sucesso")
        cfg = ConfigAndroidNuvem.objects.get(pk=1)
        self.assertEqual((cfg.ligado, cfg.sessoes_max, cfg.minutos_max), (True, 2, 30))
        r = self.client.post("/site/recompensas-jogos/", {"action": "testar_android"}, HTTP_HOST="interno.testserver",
                             HTTP_X_REQUESTED_WITH="XMLHttpRequest", HTTP_ACCEPT="application/json")
        self.assertIn("Android livre", r.json()["msg"])
        tela = self.client.get("/site/recompensas-jogos/", HTTP_HOST="interno.testserver").content.decode()
        self.assertIn("Serviço Android", tela)
        self.assertIn("configurado", tela)
        self.assertNotIn(TOKEN, tela)

    def test_endereco_sem_https_recusado(self):
        r = self.salvar(android_endereco="http://android.exemplo.test")
        self.assertEqual((r.status_code, r.json()["campo"]), (400, "android_endereco"))

    def test_ligar_sem_token_recusado(self):
        with mock.patch.dict("os.environ", {"ANDROID_NUVEM_TOKEN": ""}):
            r = self.salvar()
        self.assertEqual(r.status_code, 400)
        self.assertIn("ANDROID_NUVEM_TOKEN", r.json()["msg"])


class EnvioDoApkNativoTests(TestCase):
    """O APK nativo: com o serviço ligado, vai para o Android na nuvem; desligado, a recusa de antes."""

    def test_com_o_servico_ligado_o_apk_nativo_e_instalado(self):
        from sistema_interno import tests_galeria_jogos as galeria

        caso = galeria.ApkHtml5Tests("test_apk_nativo_recusado_e_nao_guardado")
        caso.client = self.client
        caso.setUp()
        try:
            servico = ServicoFalso()
            with mock.patch.dict("os.environ", {"ANDROID_NUVEM_TOKEN": TOKEN}), mock.patch.object(android_nuvem, "cliente", servico):
                ConfigAndroidNuvem.objects.update_or_create(pk=1, defaults={"ligado": True, "endereco": "https://android.exemplo.test"})
                android_nuvem.limpar_config()
                r = caso.enviar_apk(galeria.APK_NATIVO)
            self.assertEqual(r.json()["status"], "sucesso", r.content.decode())
            jogo = JogoCadastrado.objects.get()
            self.assertEqual((jogo.android_pacote, jogo.apk_motor), ("com.exemplo.jogo", "android"))
            self.assertEqual(servico.instalados[0][0], "jogo.apk")
            self.assertEqual(jogo.url_para_jogar, f"/jogos/{jogo.slug}/android/")
        finally:
            caso.doCleanups()
            cache.clear()
