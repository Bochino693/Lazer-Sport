"""PRESENTES PELO TEMPO DE JOGO (LEIA-ME-V10, seção 153): as regras e as travas."""

import datetime as dt
import json
from decimal import Decimal
from unittest import mock

from django.contrib.auth import get_user_model
from django.core.cache import cache
from django.db import connection
from django.test import TestCase
from django.test.utils import CaptureQueriesContext
from django.urls import reverse
from django.utils import timezone

from . import recompensas_jogos as regras
from .models import (
    CarteiraPontos,
    ConfigRecompensasJogos,
    PontoGanho,
    PresenteTempoJogo,
    RecompensaCupom,
    TempoDeJogoDia,
)

INTERNO = {"HTTP_HOST": "interno.testserver"}
#: Sem navegador, a batida é de robô (presenca_jogos.e_robo) e não conta.
NAVEGADOR = "Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 Chrome/131.0 Mobile Safari/537.36"


class Relogio:
    """Um relógio na mão do teste: cada pulso acontece quando o teste manda."""

    def __init__(self):
        self.agora = timezone.make_aware(dt.datetime(2026, 11, 30, 10, 0, 0))

    def andar(self, segundos):
        self.agora += dt.timedelta(seconds=segundos)
        return self.agora


class BaseRecompensas(TestCase):
    def setUp(self):
        cache.clear()
        self.user = get_user_model().objects.create_user("jogador", "jogador@exemplo.test", "x")
        # o site cobra o telefone de quem está logado antes de qualquer página (TelefoneObrigatorioMiddleware)
        self.user.perfil.telefone = "(11) 91234-5678"
        self.user.perfil.save(update_fields=["telefone"])
        self.relogio = Relogio()

    def tearDown(self):
        cache.clear()

    def jogar(self, minutos, passo=60):
        """Pulsa a cada `passo` segundos durante `minutos` (o primeiro pulso só marca a hora)."""
        sit = regras.pulsar(self.user, self.relogio.agora)
        for _ in range(int(minutos * 60 // passo)):
            sit = regras.pulsar(self.user, self.relogio.andar(passo))
        return sit

    def linha(self):
        return TempoDeJogoDia.objects.get(usuario=self.user, dia=timezone.localdate(self.relogio.agora))


class TempoDeJogoTests(BaseRecompensas):
    def test_soma_o_tempo_real_entre_pulsos(self):
        self.jogar(10)
        self.assertEqual(self.linha().segundos, 600)

    def test_pulsos_acelerados_nao_aceleram(self):
        """Mil pulsos em 60 s somam 60 s: conta o relógio, não o pulso."""
        regras.pulsar(self.user, self.relogio.agora)
        for _ in range(1000):
            regras.pulsar(self.user, self.relogio.andar(0.06))
        self.assertLessEqual(self.linha().segundos, 61)

    def test_teto_por_pulso(self):
        regras.pulsar(self.user, self.relogio.agora)
        regras.pulsar(self.user, self.relogio.andar(95))  # dentro da janela: soma só o teto
        self.assertEqual(self.linha().segundos, regras.TETO_POR_PULSO)

    def test_aba_escondida_ou_parada_nao_conta(self):
        """Pulso que volta depois de um intervalo longo não soma nada."""
        self.jogar(5)
        regras.pulsar(self.user, self.relogio.andar(40 * 60))
        self.assertEqual(self.linha().segundos, 300)

    def test_duas_abas_nao_contam_em_dobro(self):
        regras.pulsar(self.user, self.relogio.agora)
        for _ in range(20):  # duas abas, cada uma a cada 60 s, alternadas: um pulso a cada 30 s
            regras.pulsar(self.user, self.relogio.andar(30))
        self.assertEqual(self.linha().segundos, 600)

    def test_o_dia_vira_e_comeca_do_zero(self):
        self.relogio.agora = timezone.make_aware(dt.datetime(2026, 11, 30, 23, 58, 0))
        self.jogar(4)
        ontem = TempoDeJogoDia.objects.get(usuario=self.user, dia=dt.date(2026, 11, 30))
        hoje = TempoDeJogoDia.objects.get(usuario=self.user, dia=dt.date(2026, 12, 1))
        self.assertEqual(ontem.segundos + hoje.segundos + 60, 240)  # o pulso da virada não soma
        self.assertEqual(hoje.presentes, 0)


class PresentesTests(BaseRecompensas):
    def abrir(self):
        return regras.abrir(self.user, self.relogio.agora)

    def test_marcos_padrao_30min_2h_4h_e_3_por_dia(self):
        self.assertEqual(regras.marcos(), [(30, 20), (120, 30), (240, 50)])

    def test_presente_so_no_marco(self):
        sit = self.jogar(29)
        self.assertIsNone(sit["pronto"])
        self.assertEqual(sit["proximo"]["minutos"], 30)
        with self.assertRaises(regras.ErroPresente):
            self.abrir()
        sit = self.jogar(1)
        self.assertEqual(sit["pronto"]["numero"], 1)

    def test_abrir_da_os_pontos_fixos_e_o_saldo(self):
        self.jogar(31)
        dados = self.abrir()
        self.assertEqual(dados["premio"], {"tipo": "pontos", "pontos": 20})
        self.assertEqual(dados["saldo"], 20)
        self.assertEqual(CarteiraPontos.objects.get(usuario=self.user).saldo, 20)
        linha = PontoGanho.objects.get(usuario=self.user)
        self.assertEqual(linha.origem, PontoGanho.Origem.PRESENTE_JOGO)
        self.assertEqual(linha.descricao, "Presente do tempo de jogo")
        self.assertEqual(linha.get_origem_display(), "Presente do tempo de jogo")

    def test_uma_vez_por_marco(self):
        self.jogar(31)
        self.abrir()
        with self.assertRaises(regras.ErroPresente):
            self.abrir()
        self.assertEqual(PresenteTempoJogo.objects.count(), 1)
        self.assertEqual(CarteiraPontos.objects.get(usuario=self.user).saldo, 20)

    def test_a_trava_do_banco_segura_a_segunda_aba(self):
        """Mesmo que a linha do dia diga que falta abrir, o mesmo presente não grava duas vezes."""
        self.jogar(31)
        self.abrir()
        TempoDeJogoDia.objects.filter(usuario=self.user).update(presentes=0)  # a outra aba, com o dado velho
        with self.assertRaises(regras.ErroPresente):
            self.abrir()
        self.assertEqual(PontoGanho.objects.filter(usuario=self.user).count(), 1)

    def test_limite_de_3_por_dia(self):
        self.jogar(5 * 60, passo=75)
        for _ in range(3):
            self.abrir()
        with self.assertRaises(regras.ErroPresente) as erro:
            self.abrir()
        self.assertIn("todos os presentes de hoje", str(erro.exception))
        self.assertEqual(CarteiraPontos.objects.get(usuario=self.user).saldo, 100)

    def test_sem_sorte_o_premio_e_sempre_o_mesmo(self):
        for _ in range(3):
            PresenteTempoJogo.objects.all().delete()
            PontoGanho.objects.all().delete()
            TempoDeJogoDia.objects.all().delete()
            self.jogar(121, passo=75)
            self.assertEqual(self.abrir()["premio"]["pontos"], 20)
            self.assertEqual(self.abrir()["premio"]["pontos"], 30)

    def test_configuracao_desligada(self):
        cfg = regras.config()
        cfg.presentes_ligados = False
        cfg.save()
        sit = self.jogar(31)
        self.assertIsNone(sit["pronto"])
        self.assertFalse(sit["ligado"])
        with self.assertRaises(regras.ErroPresente):
            self.abrir()

    def test_marcos_e_limite_configuraveis(self):
        cfg = regras.config()
        cfg.presentes_marcos, cfg.presentes_pontos, cfg.presentes_por_dia = "10,20,30,40", "5,6,7,8", 2
        cfg.save()
        self.assertEqual(regras.marcos(), [(10, 5), (20, 6)])

    def test_cupom_no_lugar_dos_pontos(self):
        recompensa = RecompensaCupom.objects.create(nome="10% na loja", custo_pontos=200,
                                                    desconto_percentual=Decimal("10"), estoque=1)
        cfg = regras.config()
        cfg.presente_cupom_numero, cfg.presente_recompensa = 1, recompensa
        cfg.save()
        self.jogar(31)
        dados = self.abrir()
        self.assertEqual(dados["premio"]["tipo"], "cupom")
        self.assertEqual(dados["premio"]["desconto"], "10%")
        self.assertEqual(dados["saldo"], 0)  # o cupom não custa pontos
        recompensa.refresh_from_db()
        self.assertEqual(recompensa.estoque, 0)
        self.assertEqual(PresenteTempoJogo.objects.get().resgate.pontos_gastos, 0)
        # sem estoque: o mesmo presente, amanhã, dá os pontos dele
        self.relogio.andar(24 * 3600)
        self.jogar(31)
        self.assertEqual(self.abrir()["premio"], {"tipo": "pontos", "pontos": 20})


class EnderecosDosPresentesTests(BaseRecompensas):
    def postar(self, nome):
        return self.client.post(reverse(nome), data="{}", content_type="application/json", HTTP_USER_AGENT=NAVEGADOR)

    def test_so_logado(self):
        self.assertEqual(self.postar("jogos_tempo").status_code, 403)
        resposta = self.postar("jogos_presente_abrir")
        self.assertEqual(resposta.status_code, 403)
        self.assertTrue(resposta.json()["entrar"])
        self.assertFalse(TempoDeJogoDia.objects.exists())

    def test_pulso_e_abrir_pela_pagina(self):
        self.client.force_login(self.user)
        with mock.patch.object(regras.timezone, "now", return_value=self.relogio.agora):
            primeiro = self.postar("jogos_tempo").json()
        self.assertTrue(primeiro["ok"])
        self.assertEqual(primeiro["intervalo"], regras.INTERVALO)
        # o pulso em cima do pulso nem vai ao banco
        self.assertEqual(self.postar("jogos_tempo").status_code, 429)
        TempoDeJogoDia.objects.filter(usuario=self.user).update(segundos=31 * 60)
        with mock.patch.object(regras.timezone, "now", return_value=self.relogio.agora):
            dados = self.postar("jogos_presente_abrir").json()
        self.assertTrue(dados["ok"], dados)
        self.assertEqual(dados["saldo"], 20)
        with mock.patch.object(regras.timezone, "now", return_value=self.relogio.agora):
            de_novo = self.postar("jogos_presente_abrir")
        self.assertEqual(de_novo.status_code, 409)

    def test_o_pulso_custa_poucas_consultas(self):
        self.client.force_login(self.user)
        regras.config()  # a configuração mora no cache
        regras.pulsar(self.user)
        cache.delete(f"ls:pulso-jogo:{self.user.pk}")
        with CaptureQueriesContext(connection) as consultas:
            self.postar("jogos_tempo")
        do_pulso = [c["sql"] for c in consultas.captured_queries if "tempodejogodia" in c["sql"].lower()]
        self.assertLessEqual(len(do_pulso), 2, do_pulso)

    def test_de_outro_site(self):
        self.client.force_login(self.user)
        resposta = self.client.post(reverse("jogos_tempo"), data="{}", content_type="application/json",
                                    HTTP_ORIGIN="https://golpe.example", HTTP_USER_AGENT=NAVEGADOR)
        self.assertEqual(resposta.status_code, 403)


class PaginaDosJogosTests(BaseRecompensas):
    def test_portal_traz_o_script_so_quando_ligado(self):
        resposta = self.client.get(reverse("jogos"))
        self.assertContains(resposta, 'id="ls-recompensas-jogos"')
        self.assertContains(resposta, "recompensas-jogos.js")
        dados = json.loads(resposta.content.decode().split('id="ls-recompensas-jogos" type="application/json">')[1].split("</script>")[0])
        self.assertFalse(dados["logado"])
        self.assertEqual([m["minutos"] for m in dados["presentes"]["marcos"]], [30, 120, 240])
        cfg = regras.config()
        cfg.presentes_ligados = False
        cfg.save()
        self.assertNotContains(self.client.get(reverse("jogos")), "recompensas-jogos.js")

    def test_fora_da_area_de_jogos_nao_aparece(self):
        self.assertNotContains(self.client.get(reverse("home")), "recompensas-jogos.js")


class PainelDosPresentesTests(TestCase):
    @classmethod
    def setUpTestData(cls):
        from sistema_interno.permissoes import atribuir_funcoes

        User = get_user_model()
        cls.gestao = User.objects.create_user("rj-gestao", "rj-gestao@exemplo.test", "x")
        atribuir_funcoes(cls.gestao, ["gestao"])
        cls.vendas = User.objects.create_user("rj-vendas", "rj-vendas@exemplo.test", "x")
        atribuir_funcoes(cls.vendas, ["vendas"])

    def setUp(self):
        cache.clear()

    def salvar(self, **campos):
        dados = {"action": "salvar_presentes", "presentes_ligados": "1", "marco_1": "30", "pontos_1": "20",
                 "marco_2": "120", "pontos_2": "30", "marco_3": "240", "pontos_3": "50",
                 "presentes_por_dia": "3", "presente_cupom_numero": "0"}
        dados.update(campos)
        return self.client.post("/site/recompensas-jogos/", dados, HTTP_X_REQUESTED_WITH="XMLHttpRequest",
                                HTTP_ACCEPT="application/json", **INTERNO)

    def test_a_gestao_abre_e_salva(self):
        self.client.force_login(self.gestao)
        tela = self.client.get("/site/recompensas-jogos/", **INTERNO)
        self.assertContains(tela, "Presentes pelo tempo de jogo")
        self.assertNotContains(tela, "<select")
        resposta = self.salvar(marco_1="15", pontos_1="10", presentes_por_dia="2")
        self.assertEqual(resposta.json()["status"], "sucesso", resposta.content)
        cfg = ConfigRecompensasJogos.objects.get(pk=1)
        self.assertEqual((cfg.presentes_marcos, cfg.presentes_pontos, cfg.presentes_por_dia), ("15,120,240", "10,30,50", 2))
        self.assertEqual(regras.marcos(), [(15, 10), (120, 30)])  # o cache foi limpo

    def test_marcos_fora_de_ordem_sao_recusados(self):
        self.client.force_login(self.gestao)
        resposta = self.salvar(marco_2="20")
        self.assertEqual(resposta.status_code, 400)
        self.assertEqual(resposta.json()["campo"], "marco_2")

    def test_quem_nao_e_gestao_nao_entra(self):
        self.client.force_login(self.vendas)
        self.assertEqual(self.client.get("/site/recompensas-jogos/", **INTERNO).status_code, 302)
        self.salvar(presentes_ligados="")
        self.assertFalse(ConfigRecompensasJogos.objects.filter(presentes_ligados=False).exists())
