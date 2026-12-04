"""API do Gerador de APK (core/api/gerador_views.py + core/gerador_apk.py).

Confere quem pode usar (token + permissão), o catálogo dos jogos, gerar e
achar a máquina, o link do código no GitHub (com o GitHub simulado), a
chave e o histórico dos APKs montados.
"""

from unittest import mock

from django.contrib.auth.models import Permission, User
from django.test import TestCase, override_settings
from django.urls import reverse
from rest_framework.authtoken.models import Token

from core import arena, gerador_apk
from core.models import ApkGerado, Estabelecimentos, LicencaMaquina

CHAVE = "AB" * 32


class _Base(TestCase):
    def setUp(self):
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
        dragon = next(j for j in self.get("gerador_jogos").json()["jogos"] if j["slug"] == "dragon-bowling")
        self.assertEqual(sorted(v["plataforma"] for v in dragon["variantes"]), ["android", "android", "windows"])

    def test_titulo_do_extra_na_licenca(self):
        lic = LicencaMaquina.criar_varias(quantidade=1, jogo_slug="grid-blast")[0]
        self.assertEqual(lic.jogo_titulo, "GRID BLAST")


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
    def __init__(self, status_code, text="", headers=None):
        self.status_code = status_code
        self.text = text
        self.headers = headers or {}


SHA = "0123456789abcdef0123456789abcdef01234567"


class FonteTests(_Base):
    @override_settings(GERADOR_GITHUB_TOKEN="tok-secreto")
    def test_link_temporario_sem_vazar_token(self):
        chamadas = []

        def falso_get(url, headers=None, timeout=None, allow_redirects=True):
            chamadas.append((url, headers, allow_redirects))
            if "/commits/" in url:
                return _Resp(200, SHA + "\n")
            return _Resp(302, headers={"Location": f"https://codeload.github.com/Bochino693/beta700/legacy.zip/{SHA}?token=TEMP"})

        with mock.patch("core.gerador_apk.requests.get", side_effect=falso_get):
            r = self.post("gerador_fonte", {"variante": "grid-blast"})
        self.assertEqual(r.status_code, 200, r.content)
        dados = r.json()
        self.assertEqual(dados["sha"], SHA)
        self.assertEqual(dados["pasta"], "grid_blast/godot")
        self.assertTrue(dados["url"].startswith("https://codeload.github.com/"))
        self.assertNotIn("tok-secreto", r.content.decode())
        self.assertEqual(chamadas[0][1]["Authorization"], "Bearer tok-secreto")
        self.assertFalse(chamadas[1][2], "não pode seguir o redirecionamento (o link é o que interessa)")

    def test_repo_privado_sem_token_explica(self):
        with mock.patch("core.gerador_apk.requests.get", return_value=_Resp(404)):
            r = self.post("gerador_fonte", {"variante": "dragon-bowling-pro-ultra"})
        self.assertEqual(r.status_code, 502)
        self.assertIn("GERADOR_GITHUB_TOKEN", r.json()["detail"])

    def test_variante_desconhecida(self):
        self.assertEqual(self.post("gerador_fonte", {"variante": "nada"}).status_code, 400)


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
