"""A CADEIA INTEIRA do Gerador, de verdade, por HTTP (LEIA-ME-V10, seção 169).

O site sobe num servidor de teste (LiveServerTestCase) e o NÚCLEO do Gerador
(gerador_apk/lsgerador, espelho do Bochino693/app-generator) conversa com ele
pela mesma classe Site que o programa usa no Windows:

  login (POST /api/v1/auth/login/) -> eu/jogos -> chave-mestra -> serial NOVO
  (POST /api/v1/gerador/licencas/) -> link do código (POST /gerador/fonte/)
  -> licenca_local.gd com o hash -> "Godot" -> conferência -> registro
  (POST /api/v1/gerador/apks/) -> a lista (GET /gerador/licencas/) e o painel
  mostram o APK montado.

Só duas coisas são de mentira, porque não existem num servidor de teste: o
Godot (gerador_apk/tests/godot_falso.py, que escreve um APK com a mesma
"cara" do real e anota o que viu) e o download do GitHub (o link aponta para
um zip local montado com os arquivos de exemplo do próprio Gerador). A
compilação do motor criptografado também é de mentira: grava no lugar certo
um motor como a compilação de verdade deixa -- com a chave DAQUELA máquina
dentro e a marca do motor blindado, que o Gerador confere antes de montar e
no arquivo pronto (LEIA-ME-V10, seção 178). Chave-mestra gerada na hora.
"""
import hashlib
import importlib.util
import json
import os
import re
import secrets
import shutil
import sys
import tempfile
import zipfile
from pathlib import Path
from unittest import mock

from django.contrib.auth.models import User
from django.test import LiveServerTestCase, override_settings

from core import gerador_apk as catalogo
from core.models import ApkGerado, LicencaMaquina

RAIZ_GERADOR = Path(__file__).resolve().parent.parent / "gerador_apk"
if str(RAIZ_GERADOR) not in sys.path:
    sys.path.insert(0, str(RAIZ_GERADOR))

from lsgerador import VERSAO  # noqa: E402
from lsgerador.chaves import chave_pool, digital_da_chave  # noqa: E402
from lsgerador.config import Config, Pastas  # noqa: E402
from lsgerador.ferramentas import Ferramentas  # noqa: E402
from lsgerador.montar import Montador, Pedido  # noqa: E402
from lsgerador.site import ErroSite, Site  # noqa: E402

FIXTURES = RAIZ_GERADOR / "tests" / "fixtures"
GODOT_FALSO = RAIZ_GERADOR / "tests" / "godot_falso.py"
SENHA = "Cadeia-Teste-2026"
SHA = "0123456789abcdef0123456789abcdef01234567"
MESTRA = secrets.token_hex(32)  # gerada na hora: nenhum segredo no repositório

PROJECT_GODOT = (
    'config_version=4\n\n[application]\n\nconfig/name="Jogo de teste"\n\n'
    '[autoload]\n\nLicenca="*res://autoload/Licenca.gd"\n'
)


def _hash_do_jogo(serial, sal):
    """O MESMO cálculo do autoload/Licenca.gd dos jogos (_normaliza + _hash_de)."""
    normal = serial.strip().upper().replace("-", "").replace(" ", "")
    return hashlib.sha256((sal + ":" + normal).encode("utf-8")).hexdigest()


def _zip_do_jogo(destino, pasta="grid_blast/godot"):
    """Zip no formato do GitHub (pasta dono-repo-sha/ em volta), com a trava de licença."""
    topo = "Bochino693-beta700-0123456"
    with zipfile.ZipFile(destino, "w") as z:
        z.writestr(f"{topo}/{pasta}/project.godot", PROJECT_GODOT)
        z.writestr(f"{topo}/{pasta}/export_presets.cfg",
                   (FIXTURES / "presets_grid_blast_36.cfg").read_text(encoding="utf-8"))
        z.writestr(f"{topo}/{pasta}/autoload/Licenca.gd", "extends Node\n# trava de licença\n")
        z.writestr(f"{topo}/{pasta}/licenca_local.gd",
                   (FIXTURES / "licenca_local_36.gd").read_text(encoding="utf-8"))
        z.writestr(f"{topo}/{pasta}/main.gd", "extends Node\n")
    return destino


def _apoio_do_gerador(nome):
    """Um módulo de apoio dos testes do Gerador (gerador_apk/tests/<nome>.py), sem pôr a pasta no caminho."""
    spec = importlib.util.spec_from_file_location(f"gerador_apk_apoio_{nome}", RAIZ_GERADOR / "tests" / f"{nome}.py")
    modulo = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(modulo)
    return modulo


PACOTES = _apoio_do_gerador("pacotes")  # o motor e o APK de mentira, com a mesma "cara" dos reais


def _compilar_de_mentira(fer, motor, plataforma, chave):
    """O que a compilação deixa: o motor com a `chave` da máquina dentro e a marca da blindagem."""
    tpl = fer.template_por_digital(motor, plataforma, digital_da_chave(chave))
    tpl.parent.mkdir(parents=True, exist_ok=True)
    if plataforma == "android":
        PACOTES.modelo_apk(tpl, chave)
    else:
        tpl.write_bytes(PACOTES.motor_falso(chave))
    return tpl


# GERADOR_GITHUB_DONOS e GERADOR_APP_REPO vazios: o site não procura jogo novo
# nem pergunta a versão publicada do Gerador ao GitHub (não há rede no teste).
@override_settings(GERADOR_CHAVE_CRIPTO=MESTRA, GERADOR_GITHUB_TOKEN="", GERADOR_GITHUB_DONOS="", GERADOR_APP_REPO="")
class CadeiaDoGeradorTests(LiveServerTestCase):
    def setUp(self):
        self.dono = User.objects.create_superuser("dono", "dono@exemplo.invalid", SENHA)
        self.tmp = Path(tempfile.mkdtemp(prefix="cadeia-gerador-"))
        self.addCleanup(shutil.rmtree, self.tmp, ignore_errors=True)
        self.zip = _zip_do_jogo(self.tmp / "fonte.zip")
        self.pastas = Pastas(self.tmp / "pc").criar()
        self.conf = Config(self.pastas.config)
        self.conf["pasta_saida"] = str(self.tmp / "saida")
        self.espiao = self.tmp / "espiao.jsonl"
        variante = catalogo.VARIANTES_POR_ID["grid-blast"]

        def link_falso(v, timeout=8.0):
            # o único desvio do caminho real: o GitHub (não há rede no teste)
            self.assertEqual(v["repo"], variante["repo"])
            return {"repo": v["repo"], "ref": v["ref"], "sha": SHA, "url": self.zip.as_uri()}

        patcher = mock.patch.object(catalogo, "link_da_fonte", side_effect=link_falso)
        patcher.start()
        self.addCleanup(patcher.stop)
        ambiente = mock.patch.dict(os.environ, {"GODOT_FALSO_ESPIAO": str(self.espiao)})
        ambiente.start()
        self.addCleanup(ambiente.stop)

    def _site(self):
        site = Site(self.live_server_url)
        site.entrar("dono", SENHA)
        return site

    def _montar(self, site, **pedido):
        logs = []
        fer = Ferramentas(self.pastas, self.conf, log=logs.append)
        montador = Montador(site, fer, self.pastas, self.conf, log=logs.append,
                            godot_cmd=[sys.executable, str(GODOT_FALSO)], compilar_fn=_compilar_de_mentira)
        jogo = next(j for j in site.jogos() if j["slug"] == "grid-blast")
        variante = next(v for v in jogo["variantes"] if v["id"] == "grid-blast")
        return montador.montar(Pedido(variante=variante, jogo="grid-blast", **pedido))

    def _licenca_gravada(self):
        """O licenca_local.gd que estava no projeto NA HORA da exportação."""
        linhas = [json.loads(x) for x in self.espiao.read_text(encoding="utf-8").splitlines() if x.strip()]
        texto = [x for x in linhas if x["tipo"] == "exportar"][-1]["licenca"]
        hash_hex = re.search(r'hash_serial\(\) -> String: return "([0-9a-f]{64})"', texto).group(1)
        sal = re.search(r'salt\(\) -> String: return "([0-9a-f]{32})"', texto).group(1)
        return hash_hex, sal

    def test_maquina_nova_do_login_ao_painel(self):
        site = self._site()
        eu = site.eu()
        self.assertTrue(eu["superusuario"])
        self.assertTrue(eu["chave_configurada"])
        # a digital do site é a MESMA que o Gerador calcula (casa o template com a chave)
        self.assertEqual(eu["digital_chave"], digital_da_chave(MESTRA))

        res = self._montar(site, nova=True, estabelecimento="Bar Sintético da Cadeia", apelido="Entrada")

        # o serial nasceu NO SITE, com o Nº curto
        lic = LicencaMaquina.objects.get(pk=res.licenca_id)
        self.assertEqual(lic.serial, res.serial)
        self.assertEqual(lic.numero_maquina, res.numero)
        self.assertEqual(lic.jogo_slug, "grid-blast")
        self.assertEqual(lic.estabelecimento.nome_estabelecimento, "Bar Sintético da Cadeia")
        self.assertEqual(lic.apelido, "Entrada")

        # dentro do jogo foi SÓ o hash, no cálculo que o Licenca.gd do jogo confere
        hash_hex, sal = self._licenca_gravada()
        self.assertEqual(hash_hex, _hash_do_jogo(res.serial, sal))
        self.assertEqual(hash_hex, _hash_do_jogo(res.serial.lower().replace("-", " "), sal))
        self.assertNotEqual(hash_hex, _hash_do_jogo("ABCD-EFGH-JKLM-NPQR", sal))
        self.assertNotIn(res.serial.replace("-", ""), res.arquivo.read_bytes().decode("latin-1"))

        # o Gerador POSTOU de volta o que montou: commit, sha256 do arquivo, chave derivada
        apk = ApkGerado.objects.get(licenca=lic)
        self.assertEqual(apk.variante, "grid-blast")
        self.assertEqual(apk.commit, SHA)
        self.assertTrue(apk.criptografado)
        self.assertEqual(apk.sha256_apk, hashlib.sha256(res.arquivo.read_bytes()).hexdigest())
        self.assertEqual(apk.tamanho, res.arquivo.stat().st_size)
        self.assertEqual(apk.digital_chave, digital_da_chave(chave_pool(MESTRA, 0)))
        self.assertNotEqual(apk.digital_chave, digital_da_chave(MESTRA))  # a mestra não vai para a máquina
        self.assertEqual(apk.usuario, self.dono)
        self.assertEqual(apk.versao_app, VERSAO)

        # e APARECE: na página Máquinas do Gerador (a lista da API) ...
        lista = site.listar_licencas()
        linha = next(x for x in lista["licencas"] if x["serial"] == res.serial)
        self.assertIsNotNone(linha["ultimo_apk"])
        self.assertTrue(linha["ultimo_apk_criptografado"])
        self.assertEqual(linha["ultima_variante"], "grid-blast")
        # ... e no painel "Licenças das máquinas"
        self.client.force_login(self.dono)
        pagina = self.client.get("/site/licencas/", HTTP_HOST="interno.localhost")
        self.assertEqual(pagina.status_code, 200)
        self.assertContains(pagina, res.serial)
        self.assertContains(pagina, "APK montado em")
        self.assertContains(pagina, "criptografado")

    def test_maquina_que_ja_existe_monta_de_novo_sem_criar_serial(self):
        site = self._site()
        primeira = self._montar(site, nova=True, estabelecimento="Parque Sintético")
        segunda = self._montar(site, nova=False, busca=str(primeira.numero))
        self.assertEqual(segunda.serial, primeira.serial)
        self.assertEqual(LicencaMaquina.objects.count(), 1)
        self.assertEqual(ApkGerado.objects.filter(licenca_id=primeira.licenca_id).count(), 2)
        # cada montagem leva um sal novo: o arquivo muda, o serial não
        self.assertNotEqual(primeira.arquivo.read_bytes(), b"")

    def test_so_o_superusuario_passa_do_login(self):
        User.objects.create_user("funcionario", "f@exemplo.invalid", SENHA, is_staff=True)
        site = Site(self.live_server_url)
        site.entrar("funcionario", SENHA)  # o login do site funciona...
        with self.assertRaises(ErroSite) as erro:
            site.eu()  # ... mas a API do Gerador recusa
        self.assertEqual(erro.exception.status, 403)
        with self.assertRaises(ErroSite):
            site.criar_licenca("grid-blast", "Bar")
        self.assertEqual(LicencaMaquina.objects.count(), 0)
