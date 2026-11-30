"""ANÚNCIOS COM RECOMPENSA NA ÁREA DE JOGOS (LEIA-ME-V10, seção 153.2): as regras e as travas."""

import datetime as dt
import json
import os
import tempfile

from django.contrib.auth import get_user_model
from django.core.cache import cache
from django.core.files.uploadedfile import SimpleUploadedFile
from django.test import TestCase, override_settings
from django.urls import reverse
from django.utils import timezone

from . import anuncios_jogos
from . import recompensas_jogos as regras
from .models import CarteiraPontos, ConfigRecompensasJogos, ExibicaoAnuncioJogos, PontoGanho, VideoAnuncioJogos

NAVEGADOR = "Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 Chrome/131.0 Mobile Safari/537.36"
INTERNO = {"HTTP_HOST": "interno.testserver"}


def com_telefone(user):
    user.perfil.telefone = "(11) 91234-5678"
    user.perfil.save(update_fields=["telefone"])
    return user


class BaseAnuncios(TestCase):
    def setUp(self):
        cache.clear()
        User = get_user_model()
        self.user = com_telefone(User.objects.create_user("vendo", "vendo@exemplo.test", "x"))
        self.outro = com_telefone(User.objects.create_user("outro", "outro@exemplo.test", "x"))
        self.video = VideoAnuncioJogos.objects.create(
            titulo="Férias no parque", parceiro="Parque Exemplo", video_link="https://cdn.exemplo.test/ferias.mp4",
            duracao_minima=15, link="https://parque.exemplo.test/",
        )

    def tearDown(self):
        cache.clear()

    def postar(self, nome, corpo=None):
        return self.client.post(reverse(nome), data=json.dumps(corpo or {}), content_type="application/json",
                                HTTP_USER_AGENT=NAVEGADOR)

    def comecar(self):
        return self.postar("jogos_anuncio_comecar", {"fonte": "video"})

    def terminar(self, token):
        return self.postar("jogos_anuncio_terminar", {"token": token})

    def voltar_no_tempo(self, token, segundos):
        """O anúncio começou há `segundos` (em vez de esperar de verdade)."""
        ExibicaoAnuncioJogos.objects.filter(token=token).update(inicio=timezone.now() - dt.timedelta(seconds=segundos))

    def assistir_inteiro(self):
        dados = self.comecar().json()
        self.voltar_no_tempo(dados["token"], 16)
        return self.terminar(dados["token"]).json()


class AnuncioComContaTests(BaseAnuncios):
    def setUp(self):
        super().setUp()
        self.client.force_login(self.user)

    def test_comecar_da_o_video_e_um_token(self):
        dados = self.comecar().json()
        self.assertTrue(dados["ok"])
        self.assertEqual(dados["video"]["url"], "https://cdn.exemplo.test/ferias.mp4")
        self.assertEqual(dados["minimo"], 15)
        self.assertEqual(dados["pontos"], 10)
        self.assertTrue(dados["pode_ganhar"])
        self.assertGreaterEqual(len(dados["token"]), 40)

    def test_so_conta_inteiro(self):
        """Chamar terminar sem esperar o vídeo não dá nada: o servidor confere o tempo."""
        dados = self.comecar().json()
        resposta = self.terminar(dados["token"])
        self.assertEqual(resposta.status_code, 409)
        self.assertEqual(resposta.json()["motivo"], "cedo")
        self.assertFalse(PontoGanho.objects.exists())
        self.voltar_no_tempo(dados["token"], 16)
        fim = self.terminar(dados["token"]).json()
        self.assertTrue(fim["ok"])
        self.assertEqual(fim["pontos"], 10)
        self.assertEqual(fim["saldo"], 10)
        linha = PontoGanho.objects.get(usuario=self.user)
        self.assertEqual((linha.origem, linha.descricao), (PontoGanho.Origem.ANUNCIO, "Anúncio assistido"))
        self.assertEqual(CarteiraPontos.objects.get(usuario=self.user).saldo, 10)

    def test_token_nao_reaproveitavel(self):
        dados = self.comecar().json()
        self.voltar_no_tempo(dados["token"], 16)
        self.assertTrue(self.terminar(dados["token"]).json()["ok"])
        de_novo = self.terminar(dados["token"])
        self.assertEqual(de_novo.json()["motivo"], "repetido")
        self.assertEqual(PontoGanho.objects.count(), 1)

    def test_token_de_outra_pessoa_nao_vale(self):
        dados = self.comecar().json()
        self.voltar_no_tempo(dados["token"], 16)
        self.client.force_login(self.outro)
        self.assertEqual(self.terminar(dados["token"]).json()["motivo"], "token")
        self.assertEqual(self.terminar("inventado").json()["motivo"], "token")
        self.assertFalse(PontoGanho.objects.exists())

    def test_token_expira(self):
        dados = self.comecar().json()
        self.voltar_no_tempo(dados["token"], 15 + anuncios_jogos.VALIDADE_DO_TOKEN + 5)
        self.assertEqual(self.terminar(dados["token"]).json()["motivo"], "expirou")

    def test_intervalo_entre_anuncios(self):
        self.assistir_inteiro()
        resposta = self.comecar()
        self.assertEqual(resposta.json()["motivo"], "intervalo")
        ExibicaoAnuncioJogos.objects.update(concluida=timezone.now() - dt.timedelta(minutes=4))
        self.assertTrue(self.comecar().json()["ok"])

    def test_limite_diario(self):
        cfg = regras.config()
        cfg.intervalo_anuncios, cfg.anuncios_por_dia = 0, 2
        cfg.save()
        self.assertEqual(self.assistir_inteiro()["pontos"], 10)
        self.assertEqual(self.assistir_inteiro()["pontos"], 10)
        resposta = self.comecar()
        self.assertEqual(resposta.status_code, 409)
        self.assertEqual(resposta.json()["motivo"], "limite")
        self.assertEqual(CarteiraPontos.objects.get(usuario=self.user).saldo, 20)

    def test_dois_terminos_juntos_nao_passam_do_limite(self):
        cfg = regras.config()
        cfg.intervalo_anuncios, cfg.anuncios_por_dia = 0, 1
        cfg.save()
        a, b = self.comecar().json(), self.comecar().json()  # duas abas começaram antes de alguma terminar
        for d in (a, b):
            self.voltar_no_tempo(d["token"], 16)
        self.assertEqual(self.terminar(a["token"]).json()["pontos"], 10)
        self.assertEqual(self.terminar(b["token"]).json()["pontos"], 0)
        self.assertEqual(CarteiraPontos.objects.get(usuario=self.user).saldo, 10)

    def test_configuracao_desligada(self):
        cfg = regras.config()
        cfg.anuncios_ligados = False
        cfg.save()
        self.assertEqual(self.comecar().json()["motivo"], "desligado")

    def test_sem_video_no_ar(self):
        VideoAnuncioJogos.objects.update(fim=timezone.localdate() - dt.timedelta(days=1))
        self.assertEqual(self.comecar().json()["motivo"], "sem_anuncio")

    def test_rodizio_na_ordem(self):
        VideoAnuncioJogos.objects.create(titulo="Segundo", video_link="https://cdn.exemplo.test/2.mp4", ordem=200)
        cfg = regras.config()
        cfg.intervalo_anuncios = 0
        cfg.save()
        titulos = [self.comecar().json()["video"]["titulo"] for _ in range(3)]
        self.assertEqual(titulos, ["Férias no parque", "Segundo", "Férias no parque"])

    def test_google_desligado_nao_comeca(self):
        self.assertEqual(self.postar("jogos_anuncio_comecar", {"fonte": "google"}).json()["motivo"], "sem_anuncio")


class AnuncioSemContaTests(BaseAnuncios):
    def test_assiste_mas_nao_ganha(self):
        dados = self.comecar().json()
        self.assertTrue(dados["ok"])
        self.assertFalse(dados["pode_ganhar"])
        self.voltar_no_tempo(dados["token"], 16)
        fim = self.terminar(dados["token"]).json()
        self.assertTrue(fim["ok"])
        self.assertEqual(fim["pontos"], 0)
        self.assertFalse(fim["pode_ganhar"])
        self.assertFalse(PontoGanho.objects.exists())
        self.assertIsNotNone(ExibicaoAnuncioJogos.objects.get().concluida)  # conta como vista para o parceiro

    def test_robo_nao_conta(self):
        resposta = self.client.post(reverse("jogos_anuncio_comecar"), data="{}", content_type="application/json")
        self.assertEqual(resposta.status_code, 403)
        self.assertFalse(ExibicaoAnuncioJogos.objects.exists())


class CliqueENumerosTests(BaseAnuncios):
    def test_clique_conta_uma_vez_e_leva_ao_parceiro(self):
        dados = self.comecar().json()
        url = dados["video"]["clique"]
        for _ in range(2):
            resposta = self.client.get(url)
            self.assertEqual(resposta.status_code, 302)
            self.assertEqual(resposta["Location"], "https://parque.exemplo.test/")
        self.assertEqual(anuncios_jogos.numeros()["cliques"], 1)
        self.assertEqual(self.client.get(reverse("jogos_anuncio_clique", args=["inventado"])).status_code, 404)

    def test_numeros_por_dia_e_por_anuncio(self):
        self.client.force_login(self.user)
        self.assistir_inteiro()
        cache.clear()  # o pulso do intervalo não importa aqui
        ExibicaoAnuncioJogos.objects.update(concluida=timezone.now() - dt.timedelta(minutes=10))
        self.comecar()  # começou e não terminou
        n = anuncios_jogos.numeros()
        self.assertEqual((n["exibicoes"], n["vistas"], n["pontos"], n["taxa"]), (2, 1, 10, 50))
        self.assertEqual(n["dias"][0]["exibicoes"], 2)
        self.assertEqual(n["por_anuncio"][0]["titulo"], "Férias no parque")
        self.assertEqual(n["por_anuncio"][0]["parceiro"], "Parque Exemplo")


class PaginaComAnuncioTests(BaseAnuncios):
    def test_o_botao_so_com_video_no_ar(self):
        self.assertContains(self.client.get(reverse("jogos")), "anuncios-jogos.js")
        VideoAnuncioJogos.objects.update(ativo=False)
        anuncios_jogos.esquecer_no_ar()
        self.assertNotContains(self.client.get(reverse("jogos")), "anuncios-jogos.js")

    def test_tudo_desligado_nada_carrega(self):
        cfg = regras.config()
        cfg.anuncios_ligados = cfg.presentes_ligados = False
        cfg.save()
        self.assertNotContains(self.client.get(reverse("jogos")), "recompensas-jogos")


class PainelDosAnunciosTests(TestCase):
    @classmethod
    def setUpTestData(cls):
        from sistema_interno.permissoes import atribuir_funcoes

        cls.gestao = get_user_model().objects.create_user("rja-gestao", "rja-gestao@exemplo.test", "x")
        atribuir_funcoes(cls.gestao, ["gestao"])

    def setUp(self):
        cache.clear()
        self.client.force_login(self.gestao)

    def postar(self, dados):
        return self.client.post("/site/recompensas-jogos/", dados, HTTP_X_REQUESTED_WITH="XMLHttpRequest",
                                HTTP_ACCEPT="application/json", **INTERNO)

    def video(self, **extra):
        dados = {"action": "salvar_video", "titulo": "Promo", "parceiro": "Loja", "duracao_minima": "12",
                 "video_link": "https://cdn.exemplo.test/promo.mp4", "botao": "Ver", "ativo": "1", "ordem": "10"}
        dados.update(extra)
        return self.postar(dados)

    def test_salvar_os_anuncios(self):
        resposta = self.postar({"action": "salvar_anuncios", "anuncios_ligados": "1", "pontos_por_anuncio": "15",
                                "anuncios_por_dia": "4", "intervalo_anuncios": "5"})
        self.assertEqual(resposta.json()["status"], "sucesso", resposta.content)
        cfg = ConfigRecompensasJogos.objects.get(pk=1)
        self.assertEqual((cfg.pontos_por_anuncio, cfg.anuncios_por_dia, cfg.intervalo_anuncios), (15, 4, 5))

    def test_cadastrar_video_por_link_e_desativar(self):
        self.assertEqual(self.video().json()["status"], "sucesso")
        video = VideoAnuncioJogos.objects.get()
        self.assertEqual((video.titulo, video.duracao_minima, video.endereco), ("Promo", 12, "https://cdn.exemplo.test/promo.mp4"))
        tela = self.client.get("/site/recompensas-jogos/", **INTERNO)
        self.assertContains(tela, "o vídeo pode ser visto por crianças")
        self.assertContains(tela, "No ar")
        self.assertNotContains(tela, "<select")
        self.postar({"action": "alternar_video", "id": video.pk})
        video.refresh_from_db()
        self.assertFalse(video.ativo)

    def test_video_sem_arquivo_nem_link(self):
        resposta = self.video(video_link="")
        self.assertEqual(resposta.status_code, 400)
        self.assertEqual(resposta.json()["campo"], "video")

    def test_arquivo_que_nao_e_video_e_recusado(self):
        falso = SimpleUploadedFile("promo.mp4", b"<html>nao sou video</html>", content_type="video/mp4")
        resposta = self.video(video_link="", video=falso)
        self.assertEqual(resposta.status_code, 400)
        self.assertFalse(VideoAnuncioJogos.objects.exists())

    def test_envio_de_mp4(self):
        with tempfile.TemporaryDirectory() as pasta, override_settings(MEDIA_ROOT=pasta):
            mp4 = SimpleUploadedFile("Meu Vídeo.mp4", b"\x00\x00\x00\x18ftypmp42" + b"\x00" * 64, content_type="video/mp4")
            self.assertEqual(self.video(video_link="", video=mp4).json()["status"], "sucesso")
            video = VideoAnuncioJogos.objects.get()
            self.assertTrue(video.video.name.startswith("anuncios_jogos/videos/anuncio"))
            self.assertTrue(os.path.exists(video.video.path))


CODIGO = "ca-pub-1234567890123456"  # inventado, só para o teste


class GoogleTests(BaseAnuncios):
    def ligar(self, **campos):
        cfg = regras.config()
        cfg.google_ligado, cfg.google_cliente = True, CODIGO
        for nome, valor in campos.items():
            setattr(cfg, nome, valor)
        cfg.save()

    def config_da_pagina(self):
        html = self.client.get(reverse("jogos")).content.decode()
        bruto = html.split('id="ls-recompensas-jogos" type="application/json">')[1].split("</script>")[0]
        return html, json.loads(bruto)

    def test_desligado_o_script_do_google_nao_vem(self):
        html, dados = self.config_da_pagina()
        self.assertIsNone(dados["google"])
        self.assertNotIn("googlesyndication", html)

    def test_sem_codigo_valido_nao_liga(self):
        self.ligar(google_cliente="ca-pub-123")
        self.assertFalse(regras.google_ativo())
        self.assertIsNone(self.config_da_pagina()[1]["google"])

    def test_ligado_com_o_publico_infantil_marcado(self):
        self.ligar()
        html, dados = self.config_da_pagina()
        self.assertEqual(dados["google"]["cliente"], CODIGO)
        self.assertTrue(dados["google"]["infantil"])
        self.assertFalse(dados["google"]["teste"])
        self.assertEqual(dados["google"]["script"], "https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js")
        # o script não vai direto no HTML: o anuncios-jogos.js carrega depois de a página abrir
        self.assertNotIn('src="https://pagead2', html)
        self.assertIn("anuncios-jogos.js", html)

    def test_ligado_sem_video_ainda_mostra_o_botao(self):
        VideoAnuncioJogos.objects.all().delete()
        anuncios_jogos.esquecer_no_ar()
        self.ligar()
        dados = self.config_da_pagina()[1]
        self.assertFalse(dados["anuncio"]["video"])

    def test_pontos_so_no_visto_e_nao_na_hora(self):
        self.ligar()
        self.client.force_login(self.user)
        dados = self.postar("jogos_anuncio_comecar", {"fonte": "google"}).json()
        self.assertTrue(dados["ok"])
        self.assertEqual((dados["fonte"], dados["minimo"]), ("google", regras.GOOGLE_MINIMO))
        self.assertNotIn("video", dados)
        self.assertEqual(self.terminar(dados["token"]).json()["motivo"], "cedo")
        self.voltar_no_tempo(dados["token"], regras.GOOGLE_MINIMO + 1)
        fim = self.terminar(dados["token"]).json()
        self.assertEqual(fim["pontos"], 10)
        self.assertEqual(anuncios_jogos.numeros()["por_anuncio"][0]["titulo"], "Google")

    def test_ads_txt(self):
        self.assertEqual(self.client.get("/ads.txt").status_code, 404)
        self.ligar(google_ligado=False)
        resposta = self.client.get("/ads.txt")
        self.assertEqual(resposta.status_code, 200)
        self.assertEqual(resposta.content.decode(), "google.com, pub-1234567890123456, DIRECT, f08c47fec0942fa0\n")


class PainelDoGoogleTests(PainelDosAnunciosTests):
    def google(self, **campos):
        dados = {"action": "salvar_google", "google_cliente": CODIGO, "google_ligado": "1", "google_infantil": "1"}
        dados.update(campos)
        return self.postar(dados)

    def test_salvar_e_ligar(self):
        resposta = self.google(google_cliente=" pub-1234567890123456 ", google_teste="1")
        self.assertEqual(resposta.json()["status"], "sucesso", resposta.content)
        cfg = ConfigRecompensasJogos.objects.get(pk=1)
        self.assertEqual((cfg.google_cliente, cfg.google_ligado, cfg.google_infantil, cfg.google_teste),
                         (CODIGO, True, True, True))
        self.assertContains(self.client.get("/site/recompensas-jogos/", **INTERNO), "Ligado · modo de teste")

    def test_codigo_errado_e_recusado(self):
        resposta = self.google(google_cliente="ca-pub-12")
        self.assertEqual(resposta.status_code, 400)
        self.assertEqual(resposta.json()["campo"], "google_cliente")

    def test_ligar_sem_codigo_e_recusado(self):
        self.assertEqual(self.google(google_cliente="").status_code, 400)
        self.assertEqual(self.google(google_cliente="", google_ligado="").json()["status"], "sucesso")

    def test_publico_infantil_pode_ser_desmarcado(self):
        self.google(google_infantil="")
        self.assertFalse(ConfigRecompensasJogos.objects.get(pk=1).google_infantil)
