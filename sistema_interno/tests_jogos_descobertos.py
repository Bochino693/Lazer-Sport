"""O bloco "Jogos que entraram sozinhos pelo GitHub" da tela das licenças (LEIA-ME-V10, seção 176).

O site descobre jogo novo no GitHub (core/gerador_descoberta.py); aqui o
dono vê os que entraram, oculta ou mostra um deles no Gerador, troca o nome
que aparece e manda procurar agora. Tudo dentro do painel, com o GitHub de
mentira de core/tests_gerador_descoberta.py (nada sai para a rede). Os
cinco jogos semeados pelas migrações 0246 e 0247 já estão no banco de teste.
"""
from unittest import mock

from django.contrib.auth.models import User
from django.core.cache import cache
from django.test import TestCase, override_settings

from core import gerador_apk, gerador_descoberta
from core.models import ApkGerado, JogoDescoberto, LicencaMaquina
from core.tests_gerador_apk import _Resp
from core.tests_gerador_descoberta import GITHUB, GitHubFalso, godot3

INTERNO = {"HTTP_HOST": "interno.localhost"}
ROTA = "/site/licencas/"


@override_settings(GERADOR_GITHUB_DONOS="Bochino693", GERADOR_GITHUB_TOKEN="", GERADOR_GITHUB_IGNORAR="",
                   GERADOR_APP_REPO="")
class JogosQueEntraramSozinhosTests(TestCase):
    def setUp(self):
        cache.clear()
        self.github = GitHubFalso()
        patch = mock.patch(GITHUB, side_effect=self.github)
        patch.start()
        self.addCleanup(patch.stop)
        self.dono = User.objects.create_superuser("dono", "d@exemplo.invalid", "x")
        self.client.force_login(self.dono)

    def _abrir(self):
        return self.client.get(ROTA, **INTERNO)

    def _enviar(self, **dados):
        return self.client.post(ROTA, dados, follow=True, **INTERNO)

    def _novo(self, r, slug):
        return next(j for j in r.context["descobertos"] if j["slug"] == slug)

    # ------------------------------------------------------------ o que mostra

    def test_bloco_mostra_os_jogos_com_o_estado_de_cada_um(self):
        # um dos jogos como chegava antes: sem export_presets.cfg no repositório
        JogoDescoberto.objects.filter(slug="speed-kids").update(presets=[])
        r = self._abrir()
        self.assertEqual(r.status_code, 200)
        self.assertContains(r, 'id="jogos-novos"')
        self.assertContains(r, "Jogos que entraram sozinhos pelo GitHub")
        self.assertEqual({j["slug"] for j in r.context["descobertos"]},
                         {"galaxia-x", "sky-kids", "moto-jet-kids", "speed-kids", "aqua-kids"})
        aqua = self._novo(r, "aqua-kids")
        self.assertEqual((aqua["titulo"], aqua["repo"], aqua["plataformas"]),
                         ("Aqua Kids", "Bochino693/lancha-beta", ["TV Box (APK)", "Windows (EXE)"]))
        self.assertFalse(aqua["sem_preset"])     # traz o preset dele: o aviso de "chegou sem preset" não aparece
        galaxia = self._novo(r, "galaxia-x")
        self.assertEqual((galaxia["titulo"], galaxia["repo"], galaxia["motor"]), ("Galáxia X", "Bochino693/beta900", "Godot 4.6"))
        self.assertEqual(galaxia["plataformas"], ["Windows (EXE)"])
        self.assertEqual((galaxia["estado"], galaxia["estado_classe"]), ("No Gerador", "ok"))
        self.assertFalse(galaxia["sem_preset"])
        turbo = self._novo(r, "speed-kids")
        self.assertEqual(turbo["plataformas"], ["TV Box (APK)", "Windows (EXE)"])
        self.assertTrue(turbo["sem_preset"])
        self.assertContains(r, "No Gerador · Godot 3.6 · TV Box (APK) e Windows (EXE)")
        self.assertContains(r, "No Gerador · Godot 4.6 · Windows (EXE)")
        self.assertContains(r, "o Gerador cria o preset e coloca a trava de licença")
        self.assertContains(r, "Bochino693/air-beta")
        self.assertContains(r, "Procurar agora")
        # tudo aqui é do painel: nada leva ao admin do Django
        self.assertNotContains(r, "/system/")

    def test_os_jogos_novos_tambem_geram_serial_pelo_painel(self):
        r = self._abrir()
        slugs = [j["slug"] for j in r.context["jogos"]]
        self.assertTrue({"strike-kids", "grid-blast", "galaxia-x", "speed-kids"} <= set(slugs))
        self.assertEqual(len(slugs), len(set(slugs)))
        r = self._enviar(acao="gerar", jogo="galaxia-x", quantidade="1", estabelecimento_nome="Buffet Sintético")
        lic = LicencaMaquina.objects.get()
        self.assertEqual((lic.jogo_slug, lic.jogo_titulo), ("galaxia-x", "Galáxia X"))
        self.assertContains(r, "serial de “Galáxia X”")
        self.assertEqual(self._novo(r, "galaxia-x")["n_licencas"], 1)
        self.assertContains(r, "1 serial gerado")
        # jogo que não existe continua recusado
        r = self._enviar(acao="gerar", jogo="jogo-inventado", quantidade="1")
        self.assertContains(r, "Escolha um jogo oficial da Lazer &amp; Sport.")
        self.assertEqual(LicencaMaquina.objects.count(), 1)

    def test_ficha_da_maquina_de_um_jogo_novo(self):
        lic = LicencaMaquina.criar_varias(quantidade=1, jogo_slug="sky-kids")[0]
        ApkGerado.objects.create(licenca=lic, variante="sky-kids-android", criptografado=True)
        ApkGerado.objects.create(licenca=lic, variante="sky-kids-windows", criptografado=True)
        r = self.client.get(f"/site/licencas/{lic.pk}/", **INTERNO)
        self.assertEqual(r.status_code, 200)
        self.assertContains(r, "Sky Kids — TV Box")
        self.assertContains(r, "Sky Kids — Windows (.exe)")
        self.assertEqual([m.e_exe for m in r.context["montagens"]], [True, False])
        self.assertEqual(r.context["jogo_cor"], gerador_descoberta.cor_do_slug("sky-kids"))
        lista = self._abrir()
        maquina = next(x for x in lista.context["licencas"] if x.pk == lic.pk)
        self.assertEqual(maquina.variante_nome, "Sky Kids — Windows (.exe)")
        self.assertTrue(maquina.ultimo_e_exe)

    # ------------------------------------------------------------ ocultar, mostrar, renomear

    def test_ocultar_tira_do_gerador_e_mostrar_devolve(self):
        lic = LicencaMaquina.criar_varias(quantidade=1, jogo_slug="speed-kids")[0]
        r = self._enviar(acao="ocultar", slug="speed-kids")
        self.assertEqual(r.redirect_chain, [("/site/licencas/#jogos-novos", 302)])
        self.assertTrue(JogoDescoberto.objects.get(slug="speed-kids").oculto)
        self.assertContains(r, "“Speed Kids” não aparece mais no Gerador.")
        turbo = self._novo(r, "speed-kids")
        self.assertEqual((turbo["estado"], turbo["estado_classe"]), ("Oculto: não aparece no Gerador", "espera"))
        self.assertContains(r, "Mostrar no Gerador")
        self.assertNotIn("speed-kids", [j["slug"] for j in r.context["jogos"]], "não gera mais serial")
        self.assertNotIn("speed-kids", [j["slug"] for j in gerador_apk.jogos_do_gerador()])
        self.assertFalse(gerador_apk.jogo_existe("speed-kids"))
        # a máquina que já tinha serial continua na lista, com o nome certo
        self.assertEqual(next(x for x in r.context["licencas"] if x.pk == lic.pk).jogo_titulo, "Speed Kids")
        r = self._enviar(acao="gerar", jogo="speed-kids", quantidade="1")
        self.assertEqual(LicencaMaquina.objects.count(), 1)

        r = self._enviar(acao="mostrar", slug="speed-kids")
        self.assertFalse(JogoDescoberto.objects.get(slug="speed-kids").oculto)
        self.assertContains(r, "“Speed Kids” voltou a aparecer no Gerador.")
        self.assertIn("speed-kids", [j["slug"] for j in gerador_apk.jogos_do_gerador()])

    def test_renomear_vale_no_gerador_nas_licencas_e_a_procura_nao_desfaz(self):
        lic = LicencaMaquina.criar_varias(quantidade=1, jogo_slug="moto-jet-kids")[0]
        r = self._enviar(acao="renomear", slug="moto-jet-kids", titulo="  Moto Jet   Kids Turbo ")
        self.assertContains(r, "“Moto Jet Kids” agora aparece como “Moto Jet Kids Turbo”")
        jogo = JogoDescoberto.objects.get(slug="moto-jet-kids")
        self.assertEqual((jogo.titulo, jogo.slug), ("Moto Jet Kids Turbo", "moto-jet-kids"))
        self.assertEqual(lic.jogo_titulo, "Moto Jet Kids Turbo")
        no_gerador = next(j for j in gerador_apk.jogos_do_gerador() if j["slug"] == "moto-jet-kids")
        self.assertEqual(no_gerador["variantes"][0]["nome"], "Moto Jet Kids Turbo — TV Box")
        self.assertEqual(no_gerador["variantes"][0]["id"], "moto-jet-kids-android", "o id não muda com o nome")
        # nome vazio não passa
        r = self._enviar(acao="renomear", slug="moto-jet-kids", titulo="   ")
        self.assertContains(r, "Escreva o nome do jogo.")
        self.assertEqual(JogoDescoberto.objects.get(slug="moto-jet-kids").titulo, "Moto Jet Kids Turbo")
        # o GitHub recebe código novo: a procura atualiza o jogo, mas o nome dado aqui fica
        self.github.repo("Bochino693/moto-beta", {"project.godot": godot3("Moto Jet Kids")})
        gerador_descoberta.procurar()
        jogo.refresh_from_db()
        self.assertEqual((jogo.titulo, jogo.nome_projeto), ("Moto Jet Kids Turbo", "Moto Jet Kids"))

    def test_jogo_que_nao_esta_na_lista_so_avisa(self):
        for acao in ("ocultar", "mostrar", "renomear"):
            r = self._enviar(acao=acao, slug="nao-existe", titulo="X")
            self.assertContains(r, "Esse jogo não está mais na lista dos que entraram pelo GitHub.")
        self.assertEqual(JogoDescoberto.objects.filter(oculto=True).count(), 0)

    def test_so_o_superusuario_mexe(self):
        funcionario = User.objects.create_user("func", "f@exemplo.invalid", "x", is_staff=True)
        self.client.force_login(funcionario)
        for dados in ({"acao": "ocultar", "slug": "galaxia-x"}, {"acao": "renomear", "slug": "galaxia-x", "titulo": "Invasão"},
                      {"acao": "procurar"}):
            self.client.post(ROTA, dados, **INTERNO)
        jogo = JogoDescoberto.objects.get(slug="galaxia-x")
        self.assertEqual((jogo.oculto, jogo.titulo), (False, "Galáxia X"))
        self.assertEqual(self.github.chamadas, [], "nem chegou a procurar")

    # ------------------------------------------------------------ procurar agora

    def test_procurar_agora_traz_o_jogo_novo(self):
        r = self._abrir()
        self.assertContains(r, "O site procura sozinho, de dez em dez minutos")
        self.github.repo("Bochino693/pista", {"project.godot": godot3("Pista Maluca")})
        r = self._enviar(acao="procurar")
        self.assertEqual(r.redirect_chain, [("/site/licencas/#jogos-novos", 302)])
        self.assertContains(r, "Jogo novo no Gerador: Pista Maluca.")
        self.assertContains(r, "Última procura agora há pouco: entrou Pista Maluca.")
        self.assertEqual(self._novo(r, "pista-maluca")["estado"], "No Gerador")
        self.assertIn("pista-maluca", [j["slug"] for j in r.context["jogos"]])
        # de novo em seguida: o site não martela o GitHub
        consultas = len(self.github.chamadas)
        r = self._enviar(acao="procurar")
        self.assertContains(r, "O site acabou de procurar.")
        self.assertEqual(len(self.github.chamadas), consultas)

    def test_procurar_agora_sem_novidade(self):
        r = self._enviar(acao="procurar")
        self.assertContains(r, "Procurei no GitHub: nenhum jogo novo.")
        self.assertContains(r, "Última procura agora há pouco: nenhum jogo novo.")

    def test_procurar_agora_com_o_github_fora_diz_o_motivo_e_nao_perde_nada(self):
        self.github.lista = _Resp(403, headers={"x-ratelimit-remaining": "0"})
        r = self._enviar(acao="procurar")
        self.assertContains(r, "Não deu para procurar no GitHub agora.")
        self.assertContains(r, "limitou as consultas")
        self.assertContains(r, "A última procura (agora há pouco) não deu certo.")
        self.assertEqual(len(r.context["descobertos"]), 5)

    def test_repositorio_com_problema_aparece_no_aviso(self):
        self.github.repo("Bochino693/quebrado", {"project.godot": godot3("Quebrado")}, arvore=500)
        r = self._enviar(acao="procurar")
        self.assertContains(r, "Procurei no GitHub: nenhum jogo novo.")
        self.assertIn("Bochino693/quebrado", r.context["procura"]["erro"])
        self.assertContains(r, "HTTP 500")

    @override_settings(GERADOR_GITHUB_DONOS="")
    def test_procura_desligada_some_o_botao_e_avisa(self):
        r = self._abrir()
        self.assertContains(r, "A procura está desligada neste servidor.")
        self.assertNotContains(r, "Procurar agora")
        r = self._enviar(acao="procurar")
        self.assertContains(r, "A procura de jogos novos está desligada neste servidor")
        self.assertEqual(self.github.chamadas, [])

    def test_sem_nenhum_jogo_descoberto_a_tela_explica(self):
        JogoDescoberto.objects.all().delete()
        r = self._abrir()
        self.assertEqual(r.context["descobertos"], [])
        self.assertContains(r, "Nenhum jogo entrou sozinho ainda.")

    def test_jogo_que_o_gerador_nao_monta_diz_por_que(self):
        JogoDescoberto.objects.filter(slug="galaxia-x").update(motor="", sem_montagem="O jogo foi salvo no Godot 4.9, mais novo que o 4.6.1 que o Gerador usa.")
        gerador_descoberta.esquecer_lista()
        r = self._abrir()
        galaxia = self._novo(r, "galaxia-x")
        self.assertEqual((galaxia["estado"], galaxia["estado_classe"]), ("O Gerador não monta", "alerta"))
        self.assertContains(r, "O jogo foi salvo no Godot 4.9")
