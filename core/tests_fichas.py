"""AS FICHAS DOS JOGOS E O RELÓGIO DA RECOMPENSA (LEIA-ME-V10, seção 161)."""

import datetime as dt
import json
import shutil
import tempfile
from pathlib import Path

from django.conf import settings
from django.contrib.auth import get_user_model
from django.core.cache import cache
from django.core.management import call_command
from django.test import TestCase, override_settings
from django.urls import reverse
from django.utils import timezone

from . import fichas, jogos_web
from . import recompensas_jogos as regras
from .models import CarteiraPontos, FichaJogo, JogoCadastrado, PasseFicha, PontoGanho
from .tests_recompensas_jogos import NAVEGADOR, Relogio

CASA = "gol-flash-arena"  # um jogo da casa (core/arena.py)


class BaseFichas(TestCase):
    def setUp(self):
        cache.clear()
        self.user = get_user_model().objects.create_user("jogador", "jogador@exemplo.test", "x")
        self.user.perfil.telefone = "(11) 91234-5678"
        self.user.perfil.save(update_fields=["telefone"])
        self.dar(100)
        FichaJogo.objects.create(slug=CASA, custo=30, minutos=15)
        fichas.limpar_config()
        self.relogio = Relogio()
        self.relogio.agora = timezone.now()

    def tearDown(self):
        cache.clear()

    def dar(self, pontos):
        PontoGanho.objects.create(usuario=self.user, origem=PontoGanho.Origem.AJUSTE, chave=f"ajuste:{pontos}:{PontoGanho.objects.count()}", pontos=pontos)
        from . import pontos as servico

        servico._recalcular_carteira(self.user)

    def saldo(self):
        return CarteiraPontos.objects.get(usuario=self.user).saldo

    def pulso(self, segundos, jogo=CASA):
        sit = regras.pulsar(self.user, self.relogio.andar(segundos))
        return fichas.creditar(self.user, jogo, sit["credito"], self.relogio.agora)


class CompraTests(BaseFichas):
    def test_compra_tira_os_pontos_e_da_o_passe(self):
        r = fichas.comprar(self.user, CASA, agora=self.relogio.agora)
        self.assertTrue(r["cobrou"])
        self.assertEqual(r["saldo"], 70)
        self.assertEqual(self.saldo(), 70)
        passe = r["passe"]
        self.assertEqual(passe.segundos_limite, 15 * 60)
        self.assertTrue(PontoGanho.objects.filter(usuario=self.user, origem="ficha", pontos=-30, descricao="Ficha: Gol Flash Arena").exists())

    def test_saldo_insuficiente_nunca_fica_negativo(self):
        FichaJogo.objects.filter(slug=CASA).update(custo=130)
        fichas.limpar_config()
        with self.assertRaises(fichas.ErroFicha) as erro:
            fichas.comprar(self.user, CASA)
        self.assertEqual(erro.exception.codigo, "saldo")
        self.assertEqual(erro.exception.extra["faltam"], 30)
        self.assertEqual(self.saldo(), 100)
        self.assertFalse(PasseFicha.objects.exists())

    def test_duas_abas_nao_cobram_duas_vezes(self):
        primeira = fichas.comprar(self.user, CASA, agora=self.relogio.agora)
        segunda = fichas.comprar(self.user, CASA, agora=self.relogio.andar(2))
        self.assertFalse(segunda["cobrou"])
        self.assertEqual(primeira["passe"].pk, segunda["passe"].pk)
        self.assertEqual(self.saldo(), 70)
        self.assertEqual(PontoGanho.objects.filter(origem="ficha").count(), 1)

    def test_outra_ficha_so_no_fim(self):
        fichas.comprar(self.user, CASA, agora=self.relogio.agora)
        with self.assertRaises(fichas.ErroFicha) as erro:
            fichas.comprar(self.user, CASA, mais=True, agora=self.relogio.andar(5))
        self.assertEqual(erro.exception.codigo, "valendo")
        self.pulso(1)
        for _ in range(13):
            self.pulso(60)
        r = fichas.comprar(self.user, CASA, mais=True, agora=self.relogio.agora)
        self.assertTrue(r["cobrou"])
        self.assertEqual(r["passe"].segundos_limite, 30 * 60)
        self.assertEqual(self.saldo(), 40)

    def test_jogo_gratis_nao_vende_ficha(self):
        with self.assertRaises(fichas.ErroFicha):
            fichas.comprar(self.user, "dragon-bowling")


class TempoDaFichaTests(BaseFichas):
    def test_conta_pelo_tempo_de_jogo_e_pausa_com_a_aba_escondida(self):
        fichas.comprar(self.user, CASA, agora=self.relogio.agora)
        regras.pulsar(self.user, self.relogio.andar(1))
        self.pulso(60)
        self.assertEqual(PasseFicha.objects.get().segundos, 60)
        # 10 minutos com a aba escondida (sem pulso): o próximo pulso não soma nada
        self.relogio.andar(600)
        situacao = self.pulso(60)
        self.assertEqual(PasseFicha.objects.get().segundos, 60)
        self.assertEqual(situacao["restante"], 15 * 60 - 60)

    def test_passe_expirado_fecha_e_nao_abre_mais_nada(self):
        r = fichas.comprar(self.user, CASA, agora=self.relogio.agora)
        token = r["passe"].token
        self.assertTrue(fichas.token_vale(CASA, token))
        regras.pulsar(self.user, self.relogio.andar(1))
        for _ in range(16):
            self.pulso(60)
        passe = PasseFicha.objects.get()
        self.assertEqual(passe.estado, "acabou")
        self.assertFalse(fichas.token_vale(CASA, token))
        self.assertFalse(fichas.conta_tem_passe(self.user, CASA))

    def test_o_relogio_de_parede_e_so_o_teto(self):
        r = fichas.comprar(self.user, CASA, agora=timezone.now() - dt.timedelta(hours=3))
        PasseFicha.objects.filter(pk=r["passe"].pk).update(primeiro_pulso_em=timezone.now() - dt.timedelta(hours=3))
        self.assertIsNone(fichas.passe_ativo(self.user, CASA))
        self.assertEqual(PasseFicha.objects.get().estado, "acabou")

    def test_outra_ficha_logo_depois_de_acabar_continua_o_mesmo_passe(self):
        r = fichas.comprar(self.user, CASA, agora=self.relogio.agora)
        regras.pulsar(self.user, self.relogio.andar(1))
        for _ in range(16):
            self.pulso(60)
        de_novo = fichas.comprar(self.user, CASA, mais=True, agora=self.relogio.andar(30))
        self.assertEqual(de_novo["passe"].token, r["passe"].token)
        self.assertEqual(de_novo["passe"].estado, "ativo")
        self.assertEqual(self.saldo(), 40)


class DevolucaoTests(BaseFichas):
    def test_sem_pulso_em_2_minutos_os_pontos_voltam(self):
        agora = timezone.now() - dt.timedelta(seconds=130)
        fichas.comprar(self.user, CASA, agora=agora)
        self.assertEqual(self.saldo(), 70)
        self.assertEqual(fichas.devolver_pendentes(self.user), 1)
        self.assertEqual(self.saldo(), 100)
        self.assertTrue(PontoGanho.objects.filter(origem="ficha_devolvida", pontos=30, descricao="Ficha devolvida: Gol Flash Arena").exists())
        self.assertEqual(PasseFicha.objects.get().estado, "devolvido")
        # e não devolve duas vezes
        self.assertEqual(fichas.devolver_pendentes(self.user), 0)
        self.assertEqual(self.saldo(), 100)

    def test_com_pulso_nao_devolve(self):
        fichas.comprar(self.user, CASA, agora=self.relogio.agora)
        regras.pulsar(self.user, self.relogio.andar(1))
        self.pulso(60)
        self.assertEqual(fichas.devolver_pendentes(self.user, self.relogio.andar(300)), 0)
        self.assertEqual(self.saldo(), 70)

    def test_pulso_que_chega_tarde_nao_segura_a_ficha(self):
        fichas.comprar(self.user, CASA, agora=self.relogio.agora)
        self.assertIsNone(self.pulso(150))
        self.assertEqual(self.saldo(), 100)

    def test_volta_sozinha_pelo_selo_do_saldo_e_pelo_comando(self):
        fichas.comprar(self.user, CASA, agora=timezone.now() - dt.timedelta(seconds=130))
        self.client.force_login(self.user)
        self.assertEqual(self.client.get(reverse("meus_pontos_saldo")).json()["saldo"], 100)
        fichas.comprar(self.user, CASA, agora=timezone.now() - dt.timedelta(seconds=130))
        call_command("devolver_fichas", stdout=open("/dev/null", "w"))
        self.assertEqual(self.saldo(), 100)


class EnderecosDaFichaTests(BaseFichas):
    def setUp(self):
        super().setUp()
        self.client.force_login(self.user)
        self.url = reverse("jogo_ficha", args=[CASA])

    def test_sem_conta(self):
        self.client.logout()
        r = self.client.post(self.url, "{}", content_type="application/json", HTTP_USER_AGENT=NAVEGADOR)
        self.assertEqual(r.status_code, 403)
        self.assertEqual(self.client.get(self.url).json()["custo"], 30)

    def test_usar_e_saldo_insuficiente(self):
        r = self.client.post(self.url, "{}", content_type="application/json", HTTP_USER_AGENT=NAVEGADOR)
        self.assertEqual(r.status_code, 200, r.content)
        d = r.json()
        self.assertEqual(d["saldo"], 70)
        self.assertEqual(d["passe"]["restante"], 900)
        self.assertIn("no-store", r["Cache-Control"])
        FichaJogo.objects.filter(slug=CASA).update(custo=500)
        fichas.limpar_config()
        PasseFicha.objects.update(estado="acabou")
        r = self.client.post(self.url, "{}", content_type="application/json", HTTP_USER_AGENT=NAVEGADOR)
        self.assertEqual(r.status_code, 402)
        self.assertEqual(r.json()["faltam"], 430)
        self.assertTrue(r.json()["jeitos"])

    def test_o_pulso_da_pagina_do_jogo_anda_a_ficha(self):
        self.client.post(self.url, "{}", content_type="application/json", HTTP_USER_AGENT=NAVEGADOR)
        r = self.client.post(reverse("jogos_tempo"), json.dumps({"jogo": CASA}), content_type="application/json", HTTP_USER_AGENT=NAVEGADOR)
        self.assertEqual(r.status_code, 200)
        self.assertEqual(r.json()["ficha"]["estado"], "ativo")
        self.assertIsNotNone(PasseFicha.objects.get().primeiro_pulso_em)

    def test_recorde_do_jogo_da_casa_so_com_o_passe(self):
        partida = json.dumps({"jogo": CASA, "pontos": 10})
        r = self.client.post(reverse("jogos_partida"), partida, content_type="application/json", HTTP_USER_AGENT=NAVEGADOR)
        self.assertEqual(r.status_code, 402)
        fichas.comprar(self.user, CASA)
        r = self.client.post(reverse("jogos_partida"), partida, content_type="application/json", HTTP_USER_AGENT=NAVEGADOR)
        self.assertNotEqual(r.status_code, 402)


class ArquivosDoJogoWebTests(BaseFichas):
    def setUp(self):
        super().setUp()
        self.pasta = tempfile.mkdtemp()
        self.addCleanup(shutil.rmtree, self.pasta, True)
        ajuste = override_settings(MEDIA_ROOT=self.pasta)
        ajuste.enable()
        self.addCleanup(ajuste.disable)
        self.jogo = JogoCadastrado.objects.create(nome="Teste Web", slug="teste-web", particular=False)
        jogos_web.publicar(self.jogo, [("index.html", b"<!doctype html><title>t</title><p>ok</p>")], origem="teste")
        self.jogo.refresh_from_db()
        FichaJogo.objects.create(slug="teste-web", custo=30, minutos=15)
        fichas.limpar_config()

    def test_arquivo_sem_passe_recusado_e_com_passe_servido(self):
        publico = jogos_web.url_publica(self.jogo)
        self.assertEqual(self.client.get(publico).status_code, 404)
        sem_passe = jogos_web.url_assinada(self.jogo.slug, self.jogo.web_versao)
        self.assertEqual(self.client.get(sem_passe).status_code, 404)
        r = fichas.comprar(self.user, "teste-web")
        com_passe = jogos_web.url_assinada(self.jogo.slug, self.jogo.web_versao, passe=r["passe"].token)
        self.assertEqual(self.client.get(com_passe).status_code, 200)
        # o passe acabou: o mesmo endereço deixa de abrir
        PasseFicha.objects.update(estado="acabou")
        cache.clear()
        self.assertEqual(self.client.get(com_passe).status_code, 404)

    def test_jogo_gratis_continua_pelo_endereco_publico(self):
        FichaJogo.objects.all().delete()
        fichas.limpar_config()
        self.assertEqual(self.client.get(jogos_web.url_publica(self.jogo)).status_code, 200)

    def test_a_compra_devolve_o_endereco_com_o_passe(self):
        self.client.force_login(self.user)
        d = self.client.post(reverse("jogo_ficha", args=["teste-web"]), "{}", content_type="application/json", HTTP_USER_AGENT=NAVEGADOR).json()
        self.assertIn("/jogos/teste-web/web/", d["src"])
        self.assertEqual(self.client.get(d["src"]).status_code, 200)


class PortalETelaTests(BaseFichas):
    def test_selo_da_ficha_na_capa_e_relogio_na_pagina(self):
        portal = self.client.get(reverse("jogos")).content.decode()
        self.assertIn("bj-marca--ficha", portal)
        self.assertIn('"fichas": {"gol-flash-arena": [30, 15]}', portal)
        pagina = self.client.get(reverse("jogo", args=[CASA])).content.decode()
        self.assertIn("data-rj-relogio", pagina)
        self.assertIn("relogio-jogos.js", pagina)
        self.assertIn('"ficha": {"custo": 30, "minutos": 15', pagina)

    def test_os_scripts_sem_alert_e_com_reduzir_movimento(self):
        pasta = Path(settings.BASE_DIR) / "core" / "static" / "site" / "paginas"
        js = (pasta / "relogio-jogos.js").read_text(encoding="utf-8")
        self.assertNotRegex(js, r"\balert\(|\bconfirm\(")
        self.assertIn("pausado", js)
        self.assertIn("Saldo depois: ", js)
        self.assertIn("Ficha acabou", js)
        self.assertIn("prefers-reduced-motion", (pasta / "relogio-jogos.css").read_text(encoding="utf-8"))


class PainelDasFichasTests(TestCase):
    def setUp(self):
        cache.clear()
        from sistema_interno.permissoes import atribuir_funcoes

        self.gestora = get_user_model().objects.create_user("rj-gestao", "g@exemplo.test", "x")
        atribuir_funcoes(self.gestora, ["gestao"])

    def test_salvar_o_preco_e_limpar_o_cache(self):
        self.assertIsNone(fichas.da(CASA))
        self.client.force_login(self.gestora)
        r = self.client.post("/site/recompensas-jogos/", {
            "action": "salvar_fichas", "ficha_slug": [CASA, "dragon-bowling"],
            f"custo_{CASA}": "25", f"minutos_{CASA}": "10", "custo_dragon-bowling": "0", "minutos_dragon-bowling": "15",
        }, HTTP_HOST="interno.testserver", HTTP_X_REQUESTED_WITH="XMLHttpRequest", HTTP_ACCEPT="application/json")
        self.assertEqual(r.json()["status"], "sucesso", r.content[:300])
        self.assertEqual(fichas.da(CASA), (25, 10))
        self.assertFalse(FichaJogo.objects.filter(slug="dragon-bowling").exists())
        tela = self.client.get("/site/recompensas-jogos/", HTTP_HOST="interno.testserver").content.decode()
        self.assertIn("Jogos por ficha", tela)
        self.assertNotIn("<select", tela)

    def test_custo_negativo_recusado(self):
        self.client.force_login(self.gestora)
        r = self.client.post("/site/recompensas-jogos/", {"action": "salvar_fichas", "ficha_slug": [CASA], f"custo_{CASA}": "-5",
                                                         f"minutos_{CASA}": "15"},
                             HTTP_HOST="interno.testserver", HTTP_X_REQUESTED_WITH="XMLHttpRequest", HTTP_ACCEPT="application/json")
        self.assertEqual(r.status_code, 400)
        self.assertEqual(r.json()["campo"], f"custo_{CASA}")
