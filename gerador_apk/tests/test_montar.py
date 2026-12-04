import json
import os
import re
import sys
import unittest
import zipfile
from unittest import mock

from ajuda import CHAVE, GODOT_FALSO, SHA, CasoComPasta, SiteFalso, arquivos_de_jogo, fixture, zip_github
from lsgerador.compilar import digital_da_chave
from lsgerador.ferramentas import Ferramentas
from lsgerador.licenca import hash_serial
from lsgerador.montar import Montador, Pedido, ler_historico, nome_do_arquivo
from lsgerador.util import ErroGerador

VARIANTES = {
    "3.6-android": {"id": "grid-blast", "nome": "GRID BLAST (TV Box)", "repo": "Bochino693/grid-blast",
                    "ref": "main", "pasta": "", "motor": "3.6", "preset": "Android (TV Box)", "plataforma": "android",
                    "presets": "presets_grid_blast_36.cfg"},
    "3.6-windows": {"id": "slam-arena-windows", "nome": "SLAM ARENA (Windows)", "repo": "Bochino693/basquete-vertical",
                    "ref": "main", "pasta": "", "motor": "3.6", "preset": "Windows Desktop", "plataforma": "windows",
                    "presets": "presets_slam_36.cfg"},
    "4.6.1-android": {"id": "gol-flash-arena", "nome": "GOL FLASH ARENA (TV Box)", "repo": "Bochino693/beta7",
                      "ref": "main", "pasta": "", "motor": "4.6.1", "preset": "Android TV Box",
                      "plataforma": "android", "presets": "presets_beta7_461.cfg"},
    "4.6.1-windows": {"id": "hit-music-windows", "nome": "HIT MUSIC (Windows)", "repo": "Bochino693/hit-music-game",
                      "ref": "main", "pasta": "", "motor": "4.6.1", "preset": "Windows Desktop",
                      "plataforma": "windows", "presets": "presets_hit_461.cfg"},
}


class TestMontar(CasoComPasta):
    def preparar(self, chave_variante, com_trava=True, modo="ok", digital=None, sem_template=False):
        v = dict(VARIANTES[chave_variante])
        self.v = v
        self.presets_original = fixture(v.pop("presets"))
        arquivos = arquivos_de_jogo(motor=v["motor"], com_trava=com_trava)
        arquivos["export_presets.cfg"] = self.presets_original
        self.licenca_original = arquivos.get("licenca_local.gd")
        self.site = SiteFalso(zip_github(self.tmp / "fonte.zip", arquivos), jogo="grid-blast")
        self.fer = Ferramentas(self.pastas, self.conf, log=self.log)
        if not sem_template:
            tpl = self.fer.template_compilado(v["motor"], v["plataforma"])
            tpl.parent.mkdir(parents=True, exist_ok=True)
            tpl.write_bytes(b"template de mentira")
            (tpl.parent / f"{v['plataforma']}.digital").write_text(
                digital if digital is not None else digital_da_chave(CHAVE), encoding="utf-8")
        self.espiao = self.tmp / "espiao.jsonl"
        ambiente = mock.patch.dict(os.environ, {"GODOT_FALSO_MODO": modo, "GODOT_FALSO_ESPIAO": str(self.espiao)})
        ambiente.start()
        self.addCleanup(ambiente.stop)
        self.montador = Montador(self.site, self.fer, self.pastas, self.conf, log=self.log,
                                 godot_cmd=[sys.executable, str(GODOT_FALSO)])

    def pedido(self, **kw):
        base = dict(variante=self.v, jogo="grid-blast", nova=True, estabelecimento="Bar do Ze", apelido="Pista 1")
        base.update(kw)
        return Pedido(**base)

    def vistos(self):
        if not self.espiao.exists():
            return []
        return [json.loads(l) for l in self.espiao.read_text(encoding="utf-8").splitlines()]

    def projeto(self):
        return self.pastas.obras / (re.sub(r"[^a-z0-9_-]+", "-", self.v["repo"].lower()) + f"-{SHA[:12]}")

    def conferir_projeto_limpo(self):
        proj = self.projeto()
        self.assertEqual((proj / "export_presets.cfg").read_text(encoding="utf-8"), self.presets_original)
        if self.licenca_original is not None:
            self.assertEqual((proj / "licenca_local.gd").read_text(encoding="utf-8"), self.licenca_original)
        self.assertFalse((proj / ".godot" / "export_credentials.cfg").exists())
        for raiz, _, arquivos in os.walk(proj):
            for nome in arquivos:
                with open(os.path.join(raiz, nome), "rb") as f:
                    dados = f.read()
                self.assertNotIn(CHAVE.encode(), dados, f"a chave ficou em {nome}")

    # ------------------------------------------------------------ os 4 tipos
    def _montar_e_conferir(self, chave_variante, extensao):
        self.preparar(chave_variante)
        res = self.montador.montar(self.pedido())
        v = self.v
        self.assertEqual(res.arquivo.name, nome_do_arquivo(v, 7))
        self.assertTrue(res.arquivo.name.endswith(f"-N0007{extensao}"))
        self.assertTrue(res.arquivo.exists())
        self.assertTrue(res.criptografado)
        self.assertEqual(res.serial, "ABCD-EFGH-JKLM-NPQR")
        self.assertEqual(res.commit, SHA)
        self.assertEqual(list(res.arquivo.parent.glob("*.montando*")), [])

        exportou = [x for x in self.vistos() if x["tipo"] == "exportar"]
        self.assertEqual(len(exportou), 1)
        visto = exportou[0]
        # durante a exportação: licença preenchida com o hash do serial (nunca o serial)
        h = re.search(r'hash_serial\(\) -> String: return "([0-9a-f]{64})"', visto["licenca"]).group(1)
        sal = re.search(r'salt\(\) -> String: return "([0-9a-f]{32})"', visto["licenca"]).group(1)
        self.assertEqual(h, hash_serial("ABCD-EFGH-JKLM-NPQR", sal))
        self.assertNotIn("ABCDEFGHJKLMNPQR", visto["licenca"])
        tpl = self.fer.template_compilado(v["motor"], v["plataforma"]).as_posix()
        self.assertIn(f'custom_template/release="{tpl}"', visto["presets"])
        if v["motor"] == "3.6":
            self.assertTrue(visto["no_window"])
            self.assertIn("script_export_mode=2", visto["presets"])
            self.assertIn(f'script_encryption_key="{CHAVE}"', visto["presets"])
            self.assertEqual(visto["chave_env"], "")
        else:
            self.assertTrue(visto["headless"])
            self.assertNotIn(CHAVE, visto["presets"])  # Godot 4: só por variável de ambiente
            self.assertEqual(visto["chave_env"], CHAVE)
            self.assertIn("encrypt_pck=true", visto["presets"])
            if v["plataforma"] == "android":
                self.assertEqual(visto["keystore_env"], str(self.fer.keystore))

        # depois: tudo como estava, chave em lugar nenhum
        self.conferir_projeto_limpo()
        # o arquivo final não tem o hash aberto
        dados = res.arquivo.read_bytes()
        self.assertNotIn(h.encode(), dados)
        if extensao == ".apk":
            with zipfile.ZipFile(res.arquivo) as z:
                self.assertTrue(any("licenca_local" in n for n in z.namelist()))

        # registrou no site e no histórico local
        self.assertEqual(self.site.criadas, [("grid-blast", "Bar do Ze", "Pista 1")])
        self.assertEqual(len(self.site.registrados), 1)
        reg = self.site.registrados[0]
        self.assertEqual(reg["licenca"], 42)
        self.assertEqual(reg["variante"], v["id"])
        self.assertEqual(reg["commit"], SHA)
        self.assertTrue(reg["criptografado"])
        self.assertEqual(reg["digital_chave"], digital_da_chave(CHAVE))
        self.assertEqual(reg["tamanho"], res.arquivo.stat().st_size)
        self.assertNotIn(CHAVE, json.dumps(reg))
        hist = ler_historico(self.pastas)
        self.assertEqual(len(hist), 1)
        self.assertEqual(hist[0]["numero"], "0007")
        self.assertEqual(hist[0]["plataforma"], "APK" if extensao == ".apk" else "EXE")
        self.assertEqual(hist[0]["criptografado"], "sim")
        return res

    def test_godot3_apk(self):
        self._montar_e_conferir("3.6-android", ".apk")
        # pasta recém-extraída no Godot 3: importa antes de exportar
        self.assertEqual([x["tipo"] for x in self.vistos()], ["importar", "exportar"])

    def test_godot3_exe(self):
        self._montar_e_conferir("3.6-windows", ".exe")

    def test_godot4_apk(self):
        self._montar_e_conferir("4.6.1-android", ".apk")
        self.assertEqual([x["tipo"] for x in self.vistos()], ["exportar"])  # Godot 4 não tem passo separado

    def test_godot4_exe(self):
        self._montar_e_conferir("4.6.1-windows", ".exe")

    # ------------------------------------------------------------ montar de novo / máquina existente
    def test_maquina_que_ja_existe_reaproveita_o_codigo(self):
        self.preparar("3.6-android")
        self.montador.montar(self.pedido())
        res = self.montador.montar(self.pedido(nova=False, busca="0007"))
        self.assertEqual(len(self.site.criadas), 1)  # não criou outro serial
        self.assertEqual(self.site.buscas, ["0007"])
        self.assertEqual(res.arquivo.name, "GRID-BLAST-N0007.apk")
        self.assertEqual(len(ler_historico(self.pastas)), 2)
        self.assertTrue(any("já extraído" in l for l in self.logs))
        # a 2ª montagem tem sal novo: o hash muda, o serial não
        exportou = [x["licenca"] for x in self.vistos() if x["tipo"] == "exportar"]
        self.assertNotEqual(exportou[0], exportou[1])

    def test_serial_de_outro_jogo_e_recusado(self):
        self.preparar("3.6-android")
        self.site.jogo = "slam-arena"
        with self.assertRaisesRegex(ErroGerador, "SLAM-ARENA"):
            self.montador.montar(self.pedido(nova=False, busca="0007"))

    # ------------------------------------------------------------ o que NÃO pode acontecer
    def test_falha_do_godot_desfaz_tudo_e_ensina_a_tentar_de_novo(self):
        self.preparar("4.6.1-windows", modo="falha")
        with self.assertRaises(ErroGerador) as ctx:
            self.montador.montar(self.pedido())
        msg = str(ctx.exception)
        self.assertIn("não conseguiu montar", msg)
        self.assertIn("JÁ FOI CRIADO", msg)
        self.assertIn("Máquina que já existe", msg)
        self.conferir_projeto_limpo()
        self.assertEqual(self.site.registrados, [])
        self.assertEqual(ler_historico(self.pastas), [])

    def test_criptografia_que_nao_funcionou_reprova_o_arquivo(self):
        self.preparar("3.6-android", modo="vaza")
        with self.assertRaisesRegex(ErroGerador, "NÃO passou na conferência"):
            self.montador.montar(self.pedido())
        saida = self.tmp / "saida"
        self.assertTrue((saida / "GRID-BLAST-N0007.REPROVADO.apk").exists())
        self.assertFalse((saida / "GRID-BLAST-N0007.apk").exists())
        self.assertEqual(self.site.registrados, [])
        self.conferir_projeto_limpo()

    def test_jogo_sem_trava_de_licenca_nao_monta(self):
        self.preparar("3.6-android", com_trava=False)
        with self.assertRaisesRegex(ErroGerador, "NÃO tem a trava"):
            self.montador.montar(self.pedido())
        self.assertEqual(self.vistos(), [])  # nem chamou o Godot

    def test_chave_do_site_mudou_para_antes_de_criar_serial(self):
        self.preparar("4.6.1-android", digital="0000000000000000")
        with self.assertRaisesRegex(ErroGerador, "OUTRA chave"):
            self.montador.montar(self.pedido())
        self.assertEqual(self.site.criadas, [])  # não gastou um serial à toa

    def test_chave_ruim_do_site_para_antes_de_criar_serial(self):
        self.preparar("3.6-android")
        self.site._chave = "curta"
        with self.assertRaisesRegex(ErroGerador, "GERADOR_CHAVE_CRIPTO"):
            self.montador.montar(self.pedido())
        self.assertEqual(self.site.criadas, [])

    def test_sem_template_compilado_para_antes_de_criar_serial(self):
        self.preparar("3.6-windows", sem_template=True)
        with self.assertRaisesRegex(ErroGerador, "Compilar a criptografia"):
            self.montador.montar(self.pedido())
        self.assertEqual(self.site.criadas, [])

    def test_estabelecimento_obrigatorio_para_maquina_nova(self):
        self.preparar("3.6-android")
        with self.assertRaisesRegex(ErroGerador, "estabelecimento"):
            self.montador.montar(self.pedido(estabelecimento="  "))
        self.assertEqual(self.site.criadas, [])

    def test_site_fora_do_ar_no_registro_so_avisa(self):
        self.preparar("4.6.1-windows")
        self.site.falhar_registro = True
        res = self.montador.montar(self.pedido())
        self.assertTrue(res.arquivo.exists())
        self.assertTrue(any("histórico do site" in a for a in res.avisos))
        self.assertEqual(len(ler_historico(self.pastas)), 1)

    def test_nome_do_arquivo(self):
        self.assertEqual(nome_do_arquivo({"id": "dragon-bowling-tvbox", "plataforma": "android"}, 3),
                         "DRAGON-BOWLING-TVBOX-N0003.apk")
        self.assertEqual(nome_do_arquivo({"id": "hit-music-windows", "plataforma": "windows"}, 1234),
                         "HIT-MUSIC-WINDOWS-N1234.exe")
        self.assertEqual(nome_do_arquivo({"id": "x", "plataforma": "windows"}, None), "X-SEM-NUMERO.exe")


if __name__ == "__main__":
    unittest.main()
