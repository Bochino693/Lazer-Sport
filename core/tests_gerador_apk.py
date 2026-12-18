"""API do Gerador de APK (core/api/gerador_views.py + core/gerador_apk.py).

Confere quem pode usar (token + permissão), o catálogo dos jogos, gerar e
achar a máquina, o link do código no GitHub (com o GitHub simulado), a
chave, o histórico dos APKs montados e o link temporário do PRÓPRIO Gerador
(a porta com login que usa esse link está em
sistema_interno/tests_gerador_baixar.py).
"""

import json
from unittest import mock

import requests

from django.contrib.auth.models import Permission, User
from django.core.cache import cache
from django.test import TestCase, override_settings
from django.urls import reverse
from rest_framework.authtoken.models import Token

from core import arena, gerador_apk
from core.models import ApkGerado, Estabelecimentos, LicencaMaquina

CHAVE = "AB" * 32

#: Nestes testes o site NÃO sai procurando nada no GitHub por conta própria:
#: sem dono, a procura de jogos novos fica desligada (core/gerador_descoberta)
#: e, sem o repositório do Gerador, o gerador/eu/ não pergunta a versão
#: publicada. Quem testa essas duas coisas liga de volta e simula o GitHub
#: (core/tests_gerador_descoberta.py).
SEM_GITHUB_POR_CONTA = {"GERADOR_GITHUB_DONOS": "", "GERADOR_APP_REPO": ""}


@override_settings(**SEM_GITHUB_POR_CONTA)
class _Base(TestCase):
    def setUp(self):
        cache.clear()      # o site lembra por alguns segundos o commit de cada branch
        self.dono = User.objects.create_superuser("dono", "dono@exemplo.com", "senha-forte-1")
        self.token = Token.objects.create(user=self.dono)

    def _auth(self, token=None):
        return {"HTTP_AUTHORIZATION": f"Token {(token or self.token).key}"}

    def get(self, nome, token=None, **params):
        return self.client.get(reverse(f"api:{nome}"), params, **self._auth(token))

    def post(self, nome, corpo, token=None):
        return self.client.post(reverse(f"api:{nome}"), data=corpo, content_type="application/json",
                                **self._auth(token))


class PermissaoTests(_Base):
    def test_sem_token_recusa(self):
        r = self.client.get(reverse("api:gerador_jogos"))
        self.assertIn(r.status_code, (401, 403))

    def test_funcionario_sem_permissao_recusa(self):
        func = User.objects.create_user("func", "f@exemplo.com", "senha-forte-2")
        r = self.get("gerador_jogos", token=Token.objects.create(user=func))
        self.assertEqual(r.status_code, 403)
        self.assertIn("superadministrador", r.json()["detail"])

    def test_funcionario_com_permissao_tambem_recusa_por_enquanto(self):
        # Por enquanto SÓ superusuário entra; a permissão gerar_apk ainda não basta.
        func = User.objects.create_user("func", "f@exemplo.com", "senha-forte-2")
        func.user_permissions.add(Permission.objects.get(codename="gerar_apk"))
        r = self.get("gerador_eu", token=Token.objects.create(user=func))
        self.assertEqual(r.status_code, 403)
        self.assertIn("superadministrador", r.json()["detail"])

    def test_superusuario_entra(self):
        r = self.get("gerador_eu")
        self.assertEqual(r.status_code, 200)
        self.assertTrue(r.json()["superusuario"])

    def test_inativo_recusa(self):
        self.dono.is_active = False
        self.dono.save()
        self.assertIn(self.get("gerador_eu").status_code, (401, 403))


class CatalogoTests(_Base):
    def test_todo_jogo_da_casa_aparece(self):
        r = self.get("gerador_jogos")
        self.assertEqual(r.status_code, 200)
        slugs = {j["slug"] for j in r.json()["jogos"]}
        self.assertTrue({j["slug"] for j in arena.JOGOS} <= slugs)
        self.assertIn("grid-blast", slugs)

    def test_variantes_validas(self):
        ids = set()
        for v in gerador_apk.VARIANTES:
            self.assertNotIn(v["id"], ids, "id de variante repetido")
            ids.add(v["id"])
            self.assertIn(v["motor"], gerador_apk.MOTORES)
            self.assertIn(v["plataforma"], gerador_apk.PLATAFORMAS)
            self.assertTrue(gerador_apk.jogo_existe(v["jogo"]), v["jogo"])
            self.assertRegex(v["repo"], r"^Bochino693/")
            self.assertTrue(v["preset"])

    def test_hit_music_sai_so_para_windows(self):
        hit = next(j for j in self.get("gerador_jogos").json()["jogos"] if j["slug"] == "hit-music")
        self.assertEqual([v["plataforma"] for v in hit["variantes"]], ["windows"])
        self.assertEqual(hit["sem_montagem"], "")

    def test_android_e_windows(self):
        plataformas = {v["plataforma"] for v in gerador_apk.VARIANTES}
        self.assertEqual(plataformas, set(gerador_apk.PLATAFORMAS))
        strike = next(j for j in self.get("gerador_jogos").json()["jogos"] if j["slug"] == "strike-kids")
        self.assertEqual(sorted(v["plataforma"] for v in strike["variantes"]), ["android", "windows"])

    def test_o_dragon_bowling_sai_do_repositorio_dele(self):
        """LEIA-ME 180: o Dragon Bowling é o DragonBowling1-android7.1 (dito pelo dono)."""
        dragon = next(j for j in self.get("gerador_jogos").json()["jogos"] if j["slug"] == "dragon-bowling")
        self.assertEqual([(v["id"], v["repo"], v["motor"], v["plataforma"]) for v in dragon["variantes"]],
                         [("dragon-bowling-tvbox", "Bochino693/DragonBowling1-android7.1", "3.6", "android")])
        self.assertEqual(dragon["sem_montagem"], "")

    def test_titulo_do_extra_na_licenca(self):
        lic = LicencaMaquina.criar_varias(quantidade=1, jogo_slug="grid-blast")[0]
        self.assertEqual(lic.jogo_titulo, "GRID BLAST")


class VariantesGuardadasTests(_Base):
    """Variante guardada (LEIA-ME 180): fora do Gerador, mas o site não esquece o que ela foi."""

    GUARDADAS = ("dragon-bowling-pro-ultra", "dragon-bowling-windows")
    REPO = "Bochino693/boliche-and-raiz"

    def test_as_fichas_guardadas_sao_fichas_inteiras(self):
        self.assertEqual(tuple(v["id"] for v in gerador_apk.VARIANTES_GUARDADAS), self.GUARDADAS)
        em_uso = {v["id"] for v in gerador_apk.VARIANTES}
        for v in gerador_apk.VARIANTES_GUARDADAS:
            self.assertEqual(set(v), set(gerador_apk.VARIANTES[0]), v["id"])    # voltar = mover a ficha de volta
            self.assertNotIn(v["id"], em_uso)                                    # nunca nas duas listas
            self.assertTrue(gerador_apk.jogo_existe(v["jogo"]), v["jogo"])
            self.assertIn(v["motor"], gerador_apk.MOTORES)
            self.assertIn(v["plataforma"], gerador_apk.PLATAFORMAS)

    def test_o_gerador_nao_ve_nem_o_repositorio_guardado(self):
        jogos = self.get("gerador_jogos").json()["jogos"]
        ids = {v["id"] for j in jogos for v in j["variantes"]}
        repos = {v["repo"] for j in jogos for v in j["variantes"]}
        self.assertFalse(ids & set(self.GUARDADAS))
        self.assertNotIn(self.REPO, repos)
        self.assertNotIn(self.REPO, {v["repo"] for v in gerador_apk.todas_as_variantes(incluir_ocultos=True)})

    def test_a_conferencia_nao_pergunta_ao_github_pelo_repositorio_guardado(self):
        """Era daqui o erro: "O GitHub não achou Bochino693/boliche-and-raiz" a cada conferência."""
        chamadas = []
        with mock.patch("core.gerador_apk.requests.get", side_effect=github_falso(chamadas)):
            dados = self.get("gerador_commits").json()
        self.assertEqual(dados["erros"], {})
        self.assertFalse(set(dados["commits"]) & set(self.GUARDADAS))
        self.assertIn("dragon-bowling-tvbox", dados["commits"])
        urls = [str(url).lower() for url in chamadas]
        self.assertTrue([url for url in urls if "dragonbowling1-android7.1" in url])   # o do Dragon Bowling, sim
        self.assertFalse([url for url in urls if "boliche-and-raiz" in url])

    def test_o_gerador_nao_recebe_o_codigo_de_variante_guardada(self):
        chamadas = []
        with mock.patch("core.gerador_apk.requests.get", side_effect=github_falso(chamadas)):
            for ident in self.GUARDADAS:
                r = self.post("gerador_fonte", {"variante": ident})
                self.assertEqual(r.status_code, 400, ident)
                self.assertEqual(r.json()["detail"], "Variante desconhecida.")
        self.assertEqual(chamadas, [])

    def test_o_nome_da_montagem_antiga_continua_conhecido(self):
        for ident in self.GUARDADAS:
            self.assertIsNone(gerador_apk.variante_por_id(ident))
            self.assertEqual(gerador_apk.variante_por_id(ident, incluir_ocultos=True)["repo"], self.REPO)
        self.assertEqual(gerador_apk.variante_por_id("dragon-bowling-windows", incluir_ocultos=True)["nome"],
                         "Dragon Bowling — Windows (.exe)")

    def test_montagem_terminada_na_hora_da_troca_ainda_e_registrada(self):
        """Um Gerador que estava montando a versão quando ela foi guardada não perde o registro."""
        lic = LicencaMaquina.criar_varias(quantidade=1, jogo_slug="dragon-bowling")[0]
        r = self.post("gerador_apks", {"licenca": lic.pk, "variante": "dragon-bowling-pro-ultra", "commit": SHA,
                                       "criptografado": True})
        self.assertEqual(r.status_code, 201, r.content)
        self.assertEqual(ApkGerado.objects.get().variante, "dragon-bowling-pro-ultra")

    def test_a_procura_de_jogo_novo_conhece_o_repositorio_e_os_ids(self):
        self.assertIn(self.REPO.lower(), gerador_apk.repositorios_com_ficha())
        self.assertIn("bochino693/dragonbowling1-android7.1", gerador_apk.repositorios_com_ficha())
        self.assertTrue(set(self.GUARDADAS) <= gerador_apk.ids_com_ficha())
        self.assertIn("dragon-bowling-tvbox", gerador_apk.ids_com_ficha())


class LicencaTests(_Base):
    def test_gera_maquina_nova_com_estabelecimento(self):
        r = self.post("gerador_licencas", {"jogo": "super-boxing", "estabelecimento": "Bar do Ze", "apelido": "Entrada"})
        self.assertEqual(r.status_code, 201, r.content)
        dados = r.json()
        self.assertRegex(dados["serial"], r"^[A-Z0-9]{4}(-[A-Z0-9]{4}){3}$")
        self.assertEqual(dados["numero_maquina"], 1)
        self.assertEqual(dados["estabelecimento"], "Bar do Ze")
        self.assertEqual(dados["apelido"], "Entrada")
        self.assertEqual(dados["jogo_titulo"], "Super Boxing")
        # o mesmo nome (outra caixa) reaproveita o estabelecimento
        r2 = self.post("gerador_licencas", {"jogo": "super-boxing", "estabelecimento": "BAR DO ZE"})
        self.assertEqual(r2.json()["numero_maquina"], 2)
        self.assertEqual(Estabelecimentos.objects.count(), 1)

    def test_exige_estabelecimento_e_jogo_valido(self):
        self.assertEqual(self.post("gerador_licencas", {"jogo": "super-boxing"}).status_code, 400)
        self.assertEqual(self.post("gerador_licencas", {"jogo": "nao-existe", "estabelecimento": "X"}).status_code, 400)
        self.assertEqual(LicencaMaquina.objects.count(), 0)

    def test_busca_por_serial_e_numero(self):
        lic = LicencaMaquina.criar_varias(quantidade=1, jogo_slug="lazer-shot")[0]
        r = self.get("gerador_licencas_buscar", q=lic.serial.replace("-", "").lower())
        self.assertEqual(r.status_code, 200)
        self.assertEqual(r.json()["id"], lic.pk)
        r = self.get("gerador_licencas_buscar", q=str(lic.numero_maquina))
        self.assertEqual(r.json()["serial"], lic.serial)
        self.assertEqual(self.get("gerador_licencas_buscar", q="AAAA-AAAA-AAAA-AAAA").status_code, 404)
        self.assertEqual(self.get("gerador_licencas_buscar", q="").status_code, 404)

    def test_cada_maquina_tem_serial_diferente(self):
        # mesma coisa, mesmo jogo: seriais e Nº sempre diferentes
        lics = LicencaMaquina.criar_varias(quantidade=25, jogo_slug="lazer-shot")
        seriais = {l.serial for l in lics}
        numeros = {l.numero_maquina for l in lics}
        self.assertEqual(len(seriais), 25)
        self.assertEqual(len(numeros), 25)
        for s in seriais:
            self.assertRegex(s, r"^[A-Z0-9]{4}(-[A-Z0-9]{4}){3}$")
            self.assertFalse(set(s) & set("O0I1"))  # alfabeto sem o que confunde

    def test_listar_maquinas_para_a_tabela(self):
        est = Estabelecimentos.objects.create(nome_estabelecimento="Buffet Alegria")
        LicencaMaquina.criar_varias(quantidade=3, jogo_slug="lazer-shot", estabelecimento=est)
        LicencaMaquina.criar_varias(quantidade=2, jogo_slug="super-boxing", estabelecimento=est)
        r = self.get("gerador_licencas")
        self.assertEqual(r.status_code, 200)
        corpo = r.json()
        self.assertEqual(corpo["total"], 5)
        self.assertEqual(len(corpo["licencas"]), 5)
        primeira = corpo["licencas"][0]
        for campo in ("serial", "numero_maquina", "jogo", "jogo_titulo", "estabelecimento",
                      "ultimo_apk", "ultimo_apk_criptografado"):
            self.assertIn(campo, primeira)
        # filtra por jogo
        so_shot = self.get("gerador_licencas", jogo="lazer-shot").json()
        self.assertEqual(so_shot["total"], 3)
        self.assertTrue(all(l["jogo"] == "lazer-shot" for l in so_shot["licencas"]))
        # acha pelo nome do estabelecimento
        self.assertEqual(self.get("gerador_licencas", q="alegria").json()["total"], 5)


class ChaveTests(_Base):
    @override_settings(GERADOR_CHAVE_CRIPTO="")
    def test_sem_chave_avisa(self):
        self.assertEqual(self.get("gerador_chave").status_code, 503)
        self.assertFalse(self.get("gerador_eu").json()["chave_configurada"])

    @override_settings(GERADOR_CHAVE_CRIPTO="curta-demais")
    def test_chave_invalida_vale_como_ausente(self):
        self.assertEqual(self.get("gerador_chave").status_code, 503)

    @override_settings(GERADOR_CHAVE_CRIPTO=CHAVE)
    def test_entrega_chave_minuscula_e_digital(self):
        r = self.get("gerador_chave")
        self.assertEqual(r.status_code, 200)
        self.assertEqual(r.json()["chave"], CHAVE.lower())
        self.assertEqual(r["Cache-Control"], "no-store")
        digital = gerador_apk.digital_da_chave(CHAVE)
        self.assertEqual(r.json()["digital"], digital)
        self.assertEqual(len(digital), 16)
        eu = self.get("gerador_eu").json()
        self.assertTrue(eu["chave_configurada"])
        self.assertEqual(eu["digital_chave"], digital)
        self.assertNotIn(CHAVE.lower(), str(eu))


def _app_gerador(modulo):
    """Importa um módulo do app (gerador_apk/lsgerador), que é só biblioteca padrão."""
    import importlib
    import sys
    from pathlib import Path

    pasta = str(Path(__file__).resolve().parent.parent / "gerador_apk")
    if pasta not in sys.path:
        sys.path.insert(0, pasta)
    return importlib.import_module(f"lsgerador.{modulo}")


class SiteEAppCombinamTests(TestCase):
    """O site e o app do Gerador precisam falar a mesma língua."""

    def test_mesma_digital_da_chave(self):
        compilar = _app_gerador("compilar")
        for chave in (CHAVE, CHAVE.upper(), "f" * 64):
            self.assertEqual(compilar.digital_da_chave(chave), gerador_apk.digital_da_chave(chave))

    def test_app_sabe_montar_toda_variante_do_catalogo(self):
        ferramentas = _app_gerador("ferramentas")
        presets = _app_gerador("presets")
        for v in gerador_apk.VARIANTES:
            self.assertIn((v["motor"], v["plataforma"]), ferramentas.NOME_TEMPLATE, v["id"])
            self.assertIn(v["motor"], ferramentas.GODOT, v["id"])
            self.assertIn(v["plataforma"], presets.PLATAFORMA_NO_GODOT, v["id"])


class _Resp:
    def __init__(self, status_code, text="", headers=None, content=None):
        self.status_code = status_code
        self.text = text
        self.headers = headers or {}
        self.content = content if content is not None else text.encode("utf-8")

    def json(self):
        return json.loads(self.text)


SHA = "0123456789abcdef0123456789abcdef01234567"
OUTRO_SHA = "89abcdef0123456789abcdef0123456789abcdef"


def anuncio_do_git(refs: dict) -> bytes:
    """O que o GitHub responde ao `git ls-remote` (formato pkt-line), para os refs dados."""
    def pkt(linha: bytes) -> bytes:
        return f"{len(linha) + 4:04x}".encode() + linha

    corpo = pkt(b"# service=git-upload-pack\n") + b"0000"
    primeira = True
    for nome, sha in refs.items():
        linha = f"{sha} {nome}".encode()
        if primeira:
            linha += b"\0multi_ack thin-pack symref=HEAD:refs/heads/main agent=git/github"
            primeira = False
        corpo += pkt(linha + b"\n")
    return corpo + b"0000"


def github_falso(chamadas=None, refs=None, git=200, api_commit=None, zip_status=302):
    """Um requests.get de mentira que faz o papel do GitHub (git, API e zip)."""
    refs = {"HEAD": SHA, "refs/heads/main": SHA} if refs is None else refs

    def falso_get(url, headers=None, timeout=None, allow_redirects=True):
        if chamadas is not None:
            chamadas.append((url, headers or {}, allow_redirects))
        if "/info/refs" in url:
            return _Resp(git, content=anuncio_do_git(refs) if git == 200 else b"")
        if "/commits/" in url:
            return api_commit or _Resp(200, SHA + "\n")
        return _Resp(zip_status, headers={
            "Location": f"https://codeload.github.com/Bochino693/beta700/legacy.zip/{SHA}?token=TEMP"})
    return falso_get


class LerRefsTests(TestCase):
    """core.gerador_apk._ler_refs: o anúncio do git, como o GitHub manda."""

    def test_le_as_branches_e_ignora_as_capacidades(self):
        refs = gerador_apk._ler_refs(anuncio_do_git({
            "HEAD": SHA, "refs/heads/main": SHA, "refs/heads/claude/teste": OUTRO_SHA,
            "refs/tags/v1": OUTRO_SHA, "refs/tags/v1^{}": SHA}))
        self.assertEqual(refs["refs/heads/main"], SHA)
        self.assertEqual(refs["refs/heads/claude/teste"], OUTRO_SHA)
        self.assertEqual(refs["refs/tags/v1^{}"], SHA)
        self.assertEqual(refs["HEAD"], SHA)

    def test_resposta_de_verdade_do_github(self):
        # copiada de https://github.com/<dono>/<repo>.git/info/refs?service=git-upload-pack
        corpo = (b'001e# service=git-upload-pack\n00000159e8738e16dd7b4387b26d7fd28ecb5d94fe1574e4 HEAD\x00mult'
                 b'i_ack thin-pack side-band side-band-64k ofs-delta shallow deepen-since deepen-not deepen'
                 b'-relative no-progress include-tag multi_ack_detailed allow-tip-sha1-in-want allow-reacha'
                 b'ble-sha1-in-want no-done symref=HEAD:refs/heads/main filter object-format=sha1 agent=git'
                 b'/github-1f03c1f1bb0b-Linux\n003de8738e16dd7b4387b26d7fd28ecb5d94fe1574e4 refs/heads/main\n'
                 b'0000')
        self.assertEqual(gerador_apk._ler_refs(corpo),
                         {"HEAD": "e8738e16dd7b4387b26d7fd28ecb5d94fe1574e4",
                          "refs/heads/main": "e8738e16dd7b4387b26d7fd28ecb5d94fe1574e4"})

    def test_lixo_nao_quebra(self):
        for corpo in (b"", b"0000", b"zzzz", b"0003", b"<html>nao e git</html>", b"00ff curto", b"\x00\x01\x02\x03"):
            self.assertEqual(gerador_apk._ler_refs(corpo), {}, corpo)


class FonteTests(_Base):
    @override_settings(GERADOR_GITHUB_TOKEN="tok-secreto")
    def test_link_temporario_sem_vazar_token(self):
        chamadas = []
        with mock.patch("core.gerador_apk.requests.get", side_effect=github_falso(chamadas)):
            r = self.post("gerador_fonte", {"variante": "grid-blast"})
        self.assertEqual(r.status_code, 200, r.content)
        dados = r.json()
        self.assertEqual(dados["sha"], SHA)
        self.assertEqual(dados["pasta"], "grid_blast/godot")
        self.assertTrue(dados["url"].startswith("https://codeload.github.com/"))
        self.assertNotIn("tok-secreto", r.content.decode())
        # 1ª consulta: o commit, pelo protocolo do git (não gasta a cota da API); 2ª: o link do zip
        self.assertEqual(len(chamadas), 2)
        self.assertIn("github.com/Bochino693/beta700.git/info/refs?service=git-upload-pack", chamadas[0][0])
        self.assertTrue(chamadas[0][1]["Authorization"].startswith("Basic "))
        self.assertIn(f"/zipball/{SHA}", chamadas[1][0])
        self.assertEqual(chamadas[1][1]["Authorization"], "Bearer tok-secreto")
        self.assertFalse(chamadas[1][2], "não pode seguir o redirecionamento (o link é o que interessa)")

    def test_sem_token_repositorio_publico_nao_gasta_a_api(self):
        chamadas = []
        with mock.patch("core.gerador_apk.requests.get", side_effect=github_falso(chamadas)):
            r = self.post("gerador_fonte", {"variante": "grid-blast"})
        self.assertEqual(r.status_code, 200, r.content)
        self.assertEqual(r.json()["url"], f"https://codeload.github.com/Bochino693/beta700/zip/{SHA}")
        self.assertEqual(len(chamadas), 1)
        self.assertNotIn("api.github.com", chamadas[0][0])
        self.assertNotIn("Authorization", chamadas[0][1])

    def test_git_indisponivel_cai_para_a_api(self):
        chamadas = []
        with mock.patch("core.gerador_apk.requests.get", side_effect=github_falso(chamadas, git=503)):
            r = self.post("gerador_fonte", {"variante": "grid-blast"})
        self.assertEqual(r.status_code, 200, r.content)
        self.assertEqual(r.json()["sha"], SHA)
        self.assertIn("api.github.com/repos/Bochino693/beta700/commits/main", chamadas[1][0])

    def test_git_fora_do_ar_por_excecao_cai_para_a_api(self):
        def falso_get(url, headers=None, timeout=None, allow_redirects=True):
            if "/info/refs" in url:
                raise requests.ConnectionError("caiu")
            return _Resp(200, SHA + "\n")

        with mock.patch("core.gerador_apk.requests.get", side_effect=falso_get):
            self.assertEqual(gerador_apk.commit_atual("Bochino693/beta700", "main"), SHA)

    def test_branch_que_nao_existe(self):
        with mock.patch("core.gerador_apk.requests.get",
                        side_effect=github_falso(refs={"HEAD": SHA, "refs/heads/outra": SHA})):
            r = self.post("gerador_fonte", {"variante": "grid-blast"})
        self.assertEqual(r.status_code, 502)
        self.assertIn("não tem a branch main", r.json()["detail"])

    def test_repo_privado_sem_token_explica(self):
        with mock.patch("core.gerador_apk.requests.get", return_value=_Resp(404)):
            r = self.post("gerador_fonte", {"variante": "hit-music-windows"})
        self.assertEqual(r.status_code, 502)
        self.assertIn("GERADOR_GITHUB_TOKEN", r.json()["detail"])
        self.assertIn("Bochino693/hit-music-game", r.json()["detail"])

    def test_cota_da_api_estourada_explica(self):
        limite = _Resp(403, headers={"x-ratelimit-remaining": "0"})
        with mock.patch("core.gerador_apk.requests.get", side_effect=github_falso(git=503, api_commit=limite)):
            r = self.post("gerador_fonte", {"variante": "grid-blast"})
        self.assertEqual(r.status_code, 502)
        self.assertIn("limitou as consultas", r.json()["detail"])

    def test_commit_e_lembrado_por_alguns_segundos(self):
        chamadas = []
        with mock.patch("core.gerador_apk.requests.get", side_effect=github_falso(chamadas)):
            self.assertEqual(gerador_apk.commit_atual("Bochino693/beta700", "main"), SHA)
            self.assertEqual(gerador_apk.commit_atual("Bochino693/beta700", "main"), SHA)
            self.assertEqual(gerador_apk.commit_atual("bochino693/BETA700", "main"), SHA)
        self.assertEqual(len(chamadas), 1)

    def test_erro_nao_e_lembrado(self):
        with mock.patch("core.gerador_apk.requests.get", return_value=_Resp(404)):
            with self.assertRaises(gerador_apk.ErroFonte):
                gerador_apk.commit_atual("Bochino693/beta700", "main")
        with mock.patch("core.gerador_apk.requests.get", side_effect=github_falso()):
            self.assertEqual(gerador_apk.commit_atual("Bochino693/beta700", "main"), SHA)

    def test_repositorio_ou_branch_invalidos(self):
        for repo, ref in (("sem-barra", "main"), ("a/b/c", "main"), ("a/b", ""), ("a/b", "../x"), ("a/b", "x y"),
                          ("a/b?x=1", "main"), ("", "main")):
            with self.assertRaises(gerador_apk.ErroFonte, msg=(repo, ref)):
                gerador_apk.commit_atual(repo, ref)

    def test_ref_que_ja_e_um_commit_nao_consulta_nada(self):
        with mock.patch("core.gerador_apk.requests.get", side_effect=AssertionError("não era para consultar")):
            self.assertEqual(gerador_apk.commit_atual("Bochino693/beta700", SHA), SHA)

    def test_variante_desconhecida(self):
        self.assertEqual(self.post("gerador_fonte", {"variante": "nada"}).status_code, 400)


class CommitsTests(_Base):
    """GET /api/v1/gerador/commits/: a conferência dos jogos numa pergunta só."""

    def test_todas_as_versoes_e_cada_repositorio_consultado_uma_vez(self):
        chamadas = []
        with mock.patch("core.gerador_apk.requests.get", side_effect=github_falso(chamadas)):
            r = self.get("gerador_commits")
        self.assertEqual(r.status_code, 200, r.content)
        dados = r.json()
        # as fichas fixas e os jogos que entraram sozinhos pelo GitHub (os semeados nas migrações 0246 e 0247)
        todas = gerador_apk.todas_as_variantes()
        self.assertTrue({v["id"] for v in gerador_apk.VARIANTES} < {v["id"] for v in todas})
        self.assertEqual(set(dados["commits"]), {v["id"] for v in todas})
        self.assertEqual(set(dados["commits"].values()), {SHA})
        self.assertEqual(dados["erros"], {})
        repos = {v["repo"] for v in todas}
        self.assertEqual(len(chamadas), len(repos))
        self.assertTrue(all("/info/refs" in url for url, _, _ in chamadas))
        self.assertEqual(r["Cache-Control"], "no-store")

    def test_um_repositorio_com_problema_nao_derruba_os_outros(self):
        def falso_get(url, headers=None, timeout=None, allow_redirects=True):
            if "beta700" in url:
                return _Resp(404)
            return github_falso()(url, headers, timeout, allow_redirects)

        with mock.patch("core.gerador_apk.requests.get", side_effect=falso_get):
            dados = self.get("gerador_commits").json()
        self.assertEqual(list(dados["erros"]), ["grid-blast"])
        self.assertIn("O GitHub não achou Bochino693/beta700", dados["erros"]["grid-blast"])
        self.assertEqual(len(dados["commits"]), len(gerador_apk.todas_as_variantes()) - 1)

    def test_github_fora_do_ar_responde_com_os_motivos(self):
        with mock.patch("core.gerador_apk.requests.get", side_effect=requests.ConnectionError("caiu")):
            r = self.get("gerador_commits")
        self.assertEqual(r.status_code, 200)
        dados = r.json()
        self.assertEqual(dados["commits"], {})
        self.assertEqual(set(dados["erros"]), {v["id"] for v in gerador_apk.todas_as_variantes()})
        self.assertIn("GitHub fora do ar", dados["erros"]["grid-blast"])

    def test_so_o_superusuario(self):
        func = User.objects.create_user("func", "f@exemplo.com", "senha-forte-2")
        self.assertEqual(self.get("gerador_commits", token=Token.objects.create(user=func)).status_code, 403)
        self.assertIn(self.client.get(reverse("api:gerador_commits")).status_code, (401, 403))


#: A release do Gerador como o GitHub a devolve (só o que interessa).
RELEASE_DO_APP = json.dumps({
    "tag_name": "app",
    "assets": [
        {"id": 101, "name": "GeradorLazerSport.exe", "size": 16686429,
         "updated_at": "2026-12-04T17:45:40Z", "digest": "sha256:" + "ab" * 32},
        {"id": 102, "name": "GeradorLazerSport.exe.sha256", "size": 89},
        {"id": 103, "name": "GeradorLazerSport.zip", "size": 16419517,
         "updated_at": "2026-12-04T17:45:40Z"},
    ],
})
LINK_TEMPORARIO = "https://release-assets.githubusercontent.com/github-production-release-asset/1/abc?sig=TEMP"


def github_com_o_app(chamadas=None, release=RELEASE_DO_APP):
    """Um requests.get de mentira: a release do Gerador e o link temporário do anexo."""
    def falso_get(url, headers=None, timeout=None, allow_redirects=True):
        if chamadas is not None:
            chamadas.append((url, headers or {}, allow_redirects))
        if "/releases/tags/" in url:
            return _Resp(200, release)
        return _Resp(302, headers={"Location": LINK_TEMPORARIO})
    return falso_get


class LinkDoAppTests(TestCase):
    """core.gerador_apk.link_do_app: o link temporário do próprio Gerador."""

    @override_settings(GERADOR_GITHUB_TOKEN="tok-secreto")
    def test_exe_vem_da_release_com_o_token_do_servidor(self):
        chamadas = []
        with mock.patch("core.gerador_apk.requests.get", side_effect=github_com_o_app(chamadas)):
            link = gerador_apk.link_do_app("exe")
        self.assertEqual(link["url"], LINK_TEMPORARIO)
        self.assertEqual(link["nome"], "GeradorLazerSport.exe")
        self.assertEqual(link["tamanho"], 16686429)
        self.assertEqual(link["sha256"], "ab" * 32)
        self.assertNotIn("tok-secreto", json.dumps(link))
        self.assertEqual(chamadas[0][0], "https://api.github.com/repos/Bochino693/app-generator/releases/tags/app")
        self.assertEqual(chamadas[1][0], "https://api.github.com/repos/Bochino693/app-generator/releases/assets/101")
        for _url, cabecalhos, _segue in chamadas:
            self.assertEqual(cabecalhos["Authorization"], "Bearer tok-secreto")
        self.assertEqual(chamadas[1][1]["Accept"], "application/octet-stream")
        self.assertFalse(chamadas[1][2], "não pode seguir o redirecionamento (o link é o que interessa)")

    def test_zip_e_outro_anexo(self):
        chamadas = []
        with mock.patch("core.gerador_apk.requests.get", side_effect=github_com_o_app(chamadas)):
            link = gerador_apk.link_do_app("zip")
        self.assertEqual(link["nome"], "GeradorLazerSport.zip")
        self.assertTrue(chamadas[1][0].endswith("/releases/assets/103"))
        self.assertEqual(link["sha256"], "", "sem digest o campo vem vazio, não quebra")

    @override_settings(GERADOR_APP_REPO="Outro/repo-do-gerador", GERADOR_APP_TAG="estavel")
    def test_repositorio_e_release_vem_da_configuracao(self):
        chamadas = []
        with mock.patch("core.gerador_apk.requests.get", side_effect=github_com_o_app(chamadas)):
            gerador_apk.link_do_app()
        self.assertEqual(chamadas[0][0], "https://api.github.com/repos/Outro/repo-do-gerador/releases/tags/estavel")

    def test_arquivo_desconhecido_nem_chama_o_github(self):
        with mock.patch("core.gerador_apk.requests.get") as get:
            with self.assertRaises(gerador_apk.ErroFonte):
                gerador_apk.link_do_app("../../etc/passwd")
        get.assert_not_called()

    @override_settings(GERADOR_APP_REPO="repo sem barra")
    def test_configuracao_torta_nem_chama_o_github(self):
        with mock.patch("core.gerador_apk.requests.get") as get:
            with self.assertRaises(gerador_apk.ErroFonte):
                gerador_apk.link_do_app()
        get.assert_not_called()

    def test_repositorio_privado_sem_acesso_explica_o_token(self):
        with mock.patch("core.gerador_apk.requests.get", return_value=_Resp(404)):
            with self.assertRaises(gerador_apk.ErroFonte) as erro:
                gerador_apk.link_do_app()
        self.assertIn("GERADOR_GITHUB_TOKEN", str(erro.exception))

    def test_token_recusado(self):
        with mock.patch("core.gerador_apk.requests.get", return_value=_Resp(401)):
            with self.assertRaises(gerador_apk.ErroFonte) as erro:
                gerador_apk.link_do_app()
        self.assertIn("GERADOR_GITHUB_TOKEN", str(erro.exception))

    def test_release_sem_o_arquivo(self):
        so_o_zip = json.dumps({"assets": [{"id": 103, "name": "GeradorLazerSport.zip"}]})
        with mock.patch("core.gerador_apk.requests.get", side_effect=github_com_o_app(release=so_o_zip)):
            with self.assertRaises(gerador_apk.ErroFonte) as erro:
                gerador_apk.link_do_app("exe")
        self.assertIn("GeradorLazerSport.exe", str(erro.exception))

    def test_resposta_que_nao_e_json(self):
        with mock.patch("core.gerador_apk.requests.get", return_value=_Resp(200, "<html>manutenção</html>")):
            with self.assertRaises(gerador_apk.ErroFonte):
                gerador_apk.link_do_app()

    def test_github_fora_do_ar(self):
        with mock.patch("core.gerador_apk.requests.get", side_effect=requests.ConnectionError("caiu")):
            with self.assertRaises(gerador_apk.ErroFonte) as erro:
                gerador_apk.link_do_app()
        self.assertIn("GitHub", str(erro.exception))

    def test_so_aceita_link_https(self):
        def falso_get(url, headers=None, timeout=None, allow_redirects=True):
            if "/releases/tags/" in url:
                return _Resp(200, RELEASE_DO_APP)
            return _Resp(302, headers={"Location": "http://sem-cadeado.exemplo/gerador.exe"})

        with mock.patch("core.gerador_apk.requests.get", side_effect=falso_get):
            with self.assertRaises(gerador_apk.ErroFonte):
                gerador_apk.link_do_app()


#: A release dos motores prontos como o GitHub a devolve (só o que interessa).
MOTOR_APK = "motor-3.6-android-0123456789ab.apk"
MOTOR_EXE = "motor-4.6.1-windows-ba9876543210.exe"
RELEASE_DOS_MOTORES = json.dumps({
    "tag_name": "motores",
    "assets": [
        {"id": 201, "name": MOTOR_APK, "size": 61234567, "digest": "sha256:" + "cd" * 32},
        {"id": 202, "name": MOTOR_EXE, "size": 71234567},
    ],
})


class LinkDoMotorTests(TestCase):
    """core.gerador_apk.link_do_motor: o link temporário de um motor pronto do Godot."""

    @override_settings(GERADOR_GITHUB_TOKEN="tok-secreto")
    def test_vem_da_release_dos_motores_com_o_token_do_servidor(self):
        chamadas = []
        with mock.patch("core.gerador_apk.requests.get",
                        side_effect=github_com_o_app(chamadas, RELEASE_DOS_MOTORES)):
            link = gerador_apk.link_do_motor(MOTOR_APK)
        self.assertEqual(link, {"arquivo": MOTOR_APK, "url": LINK_TEMPORARIO, "tamanho": 61234567,
                                "sha256": "cd" * 32})
        self.assertEqual(chamadas[0][0],
                         "https://api.github.com/repos/Bochino693/app-generator/releases/tags/motores")
        self.assertEqual(chamadas[1][0], "https://api.github.com/repos/Bochino693/app-generator/releases/assets/201")
        for _url, cabecalhos, _segue in chamadas:
            self.assertEqual(cabecalhos["Authorization"], "Bearer tok-secreto")
        self.assertEqual(chamadas[1][1]["Accept"], "application/octet-stream")
        self.assertFalse(chamadas[1][2], "não pode seguir o redirecionamento (o link é o que interessa)")

    def test_o_outro_motor_e_outro_anexo_e_sem_digest_o_sha_vem_vazio(self):
        chamadas = []
        with mock.patch("core.gerador_apk.requests.get",
                        side_effect=github_com_o_app(chamadas, RELEASE_DOS_MOTORES)):
            link = gerador_apk.link_do_motor(MOTOR_EXE)
        self.assertTrue(chamadas[1][0].endswith("/releases/assets/202"))
        self.assertEqual(link["sha256"], "")

    @override_settings(GERADOR_APP_REPO="Outro/repo-do-gerador", GERADOR_MOTORES_TAG="motores-2")
    def test_repositorio_e_release_vem_da_configuracao(self):
        chamadas = []
        with mock.patch("core.gerador_apk.requests.get",
                        side_effect=github_com_o_app(chamadas, RELEASE_DOS_MOTORES)):
            gerador_apk.link_do_motor(MOTOR_APK)
        self.assertEqual(chamadas[0][0], "https://api.github.com/repos/Outro/repo-do-gerador/releases/tags/motores-2")

    def test_a_release_do_programa_nao_muda_de_lugar(self):
        # (os motores moram em OUTRA release: o download do Gerador continua na "app")
        chamadas = []
        with mock.patch("core.gerador_apk.requests.get", side_effect=github_com_o_app(chamadas)):
            gerador_apk.link_do_app("exe")
        self.assertTrue(chamadas[0][0].endswith("/releases/tags/app"))

    def test_nome_que_nao_e_de_motor_nem_chama_o_github(self):
        ruins = ["", "GeradorLazerSport.exe", "../motor-3.6-android-0123456789ab.apk", "motor-3.6-android-XYZ.apk",
                 "motor-3.6-linux-0123456789ab.apk", "motor-3.6-android-0123456789ab.apk/../x",
                 "motor-3.6-android-0123456789ab.zip", "motor-3.6-android-0123456789abc.apk", None]
        with mock.patch("core.gerador_apk.requests.get") as get:
            for nome in ruins:
                self.assertFalse(gerador_apk.nome_de_motor_valido(nome), nome)
                with self.assertRaises(gerador_apk.MotorNaoPublicado):
                    gerador_apk.link_do_motor(nome)
        get.assert_not_called()
        for nome in (MOTOR_APK, MOTOR_EXE, "motor-4.6-android-aaaaaaaaaaaa.apk"):
            self.assertTrue(gerador_apk.nome_de_motor_valido(nome), nome)

    def test_motor_que_nao_esta_na_release(self):
        with mock.patch("core.gerador_apk.requests.get", side_effect=github_com_o_app(release=RELEASE_DOS_MOTORES)):
            with self.assertRaises(gerador_apk.MotorNaoPublicado) as erro:
                gerador_apk.link_do_motor("motor-3.6-windows-aaaaaaaaaaaa.exe")
        self.assertIn("motor-3.6-windows-aaaaaaaaaaaa.exe", str(erro.exception))

    def test_release_dos_motores_ainda_nao_existe(self):
        with mock.patch("core.gerador_apk.requests.get", return_value=_Resp(404)):
            with self.assertRaises(gerador_apk.MotorNaoPublicado) as erro:
                gerador_apk.link_do_motor(MOTOR_APK)
        self.assertIn("motores prontos", str(erro.exception))

    def test_github_com_problema_nao_e_motor_nao_publicado(self):
        # (com o GitHub fora o Gerador não pode concluir "não existe": é outro erro)
        for resposta in (dict(return_value=_Resp(401)), dict(return_value=_Resp(500)),
                         dict(return_value=_Resp(200, "<html>manutenção</html>")),
                         dict(side_effect=requests.ConnectionError("caiu"))):
            with mock.patch("core.gerador_apk.requests.get", **resposta):
                with self.assertRaises(gerador_apk.ErroFonte) as erro:
                    gerador_apk.link_do_motor(MOTOR_APK)
            self.assertNotIsInstance(erro.exception, gerador_apk.MotorNaoPublicado)

    def test_so_aceita_link_https(self):
        def falso_get(url, headers=None, timeout=None, allow_redirects=True):
            if "/releases/tags/" in url:
                return _Resp(200, RELEASE_DOS_MOTORES)
            return _Resp(302, headers={"Location": "http://sem-cadeado.exemplo/motor.apk"})

        with mock.patch("core.gerador_apk.requests.get", side_effect=falso_get):
            with self.assertRaises(gerador_apk.ErroFonte):
                gerador_apk.link_do_motor(MOTOR_APK)


@override_settings(GERADOR_APP_REPO="Bochino693/app-generator")   # (a _Base tira o repositório do Gerador)
class MotorAPITests(_Base):
    """GET /api/v1/gerador/motor/: o que o Gerador pede antes de baixar um motor pronto."""

    @override_settings(GERADOR_GITHUB_TOKEN="tok-secreto")
    def test_entrega_o_link_temporario_sem_o_token(self):
        with mock.patch("core.gerador_apk.requests.get", side_effect=github_com_o_app(release=RELEASE_DOS_MOTORES)):
            r = self.get("gerador_motor", arquivo=MOTOR_APK)
        self.assertEqual(r.status_code, 200, r.content)
        self.assertEqual(r.json(), {"arquivo": MOTOR_APK, "url": LINK_TEMPORARIO, "tamanho": 61234567,
                                    "sha256": "cd" * 32})
        self.assertEqual(r["Cache-Control"], "no-store")
        self.assertNotIn("tok-secreto", r.content.decode())

    def test_sem_nome_ou_com_nome_torto_e_400_sem_chamar_o_github(self):
        with mock.patch("core.gerador_apk.requests.get") as get:
            self.assertEqual(self.get("gerador_motor").status_code, 400)
            self.assertEqual(self.get("gerador_motor", arquivo="GeradorLazerSport.exe").status_code, 400)
            self.assertEqual(self.get("gerador_motor", arquivo="../../etc/passwd").status_code, 400)
        get.assert_not_called()

    def test_motor_nao_publicado_e_404(self):
        with mock.patch("core.gerador_apk.requests.get", side_effect=github_com_o_app(release=RELEASE_DOS_MOTORES)):
            r = self.get("gerador_motor", arquivo="motor-3.6-windows-aaaaaaaaaaaa.exe")
        self.assertEqual(r.status_code, 404)
        self.assertIn("não está publicado", r.json()["detail"])
        with mock.patch("core.gerador_apk.requests.get", return_value=_Resp(404)):
            self.assertEqual(self.get("gerador_motor", arquivo=MOTOR_APK).status_code, 404)

    def test_github_com_problema_e_502(self):
        with mock.patch("core.gerador_apk.requests.get", side_effect=requests.ConnectionError("caiu")):
            r = self.get("gerador_motor", arquivo=MOTOR_APK)
        self.assertEqual(r.status_code, 502)
        self.assertIn("GitHub", r.json()["detail"])

    def test_so_o_superusuario(self):
        func = User.objects.create_user("func", "f@exemplo.invalid", "senha-forte-2")
        with mock.patch("core.gerador_apk.requests.get", side_effect=AssertionError("nem era para chamar o GitHub")):
            r = self.get("gerador_motor", token=Token.objects.create(user=func), arquivo=MOTOR_APK)
            self.assertEqual(r.status_code, 403)
            self.assertIn(self.client.get(reverse("api:gerador_motor"), {"arquivo": MOTOR_APK}).status_code, (401, 403))


class LinkQueOGeradorRecebeTests(_Base):
    """O "link_app" de /gerador/eu/: é o download com login do painel, não link público."""

    def test_aponta_para_o_download_protegido_do_painel(self):
        link = self.get("gerador_eu").json()["link_app"]
        self.assertEqual(link, "https://interno.lazersport.com.br/site/licencas/gerador/")
        self.assertNotIn("github", link)

    def test_acompanha_o_dominio_por_onde_o_gerador_chegou(self):
        with self.settings(ALLOWED_HOSTS=["www.lazersport.com"]):
            r = self.client.get(reverse("api:gerador_eu"), HTTP_HOST="www.lazersport.com", **self._auth())
        self.assertEqual(r.json()["link_app"], "https://interno.lazersport.com/site/licencas/gerador/")

    @override_settings(GERADOR_APP_URL="https://exemplo.com/emergencia/Gerador.exe")
    def test_saida_de_emergencia_pela_variavel(self):
        self.assertEqual(self.get("gerador_eu").json()["link_app"], "https://exemplo.com/emergencia/Gerador.exe")


class HistoricoTests(_Base):
    def test_registra_apk(self):
        lic = LicencaMaquina.criar_varias(quantidade=1, jogo_slug="grid-blast")[0]
        r = self.post("gerador_apks", {
            "licenca": lic.pk, "variante": "grid-blast", "commit": SHA, "criptografado": True,
            "digital_chave": "a" * 16, "sha256_apk": "b" * 64, "tamanho": 12345,
            "computador": "PC-OFICINA", "versao_app": "1.0.0",
        })
        self.assertEqual(r.status_code, 201, r.content)
        apk = ApkGerado.objects.get()
        self.assertEqual(apk.licenca, lic)
        self.assertTrue(apk.criptografado)
        self.assertEqual(apk.usuario, self.dono)
        self.assertEqual(apk.tamanho, 12345)

    def test_recusa_licenca_ou_variante_errada(self):
        lic = LicencaMaquina.criar_varias(quantidade=1, jogo_slug="grid-blast")[0]
        self.assertEqual(self.post("gerador_apks", {"licenca": 999999, "variante": "grid-blast"}).status_code, 400)
        self.assertEqual(self.post("gerador_apks", {"licenca": lic.pk, "variante": "x"}).status_code, 400)
        self.assertEqual(ApkGerado.objects.count(), 0)
