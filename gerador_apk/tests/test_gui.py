"""Abre e fecha a tela (só onde há Tkinter e tela: no Windows do GitHub Actions roda)."""
import os
import tempfile
import unittest
from unittest import mock

import ajuda  # noqa: F401

try:
    import tkinter
except ImportError:  # Python sem Tkinter
    tkinter = None


@unittest.skipIf(tkinter is None, "Python sem Tkinter")
class TestTela(unittest.TestCase):
    def test_abre_e_fecha(self):
        with tempfile.TemporaryDirectory() as tmp, mock.patch.dict(os.environ, {"LSGERADOR_RAIZ": tmp}):
            from lsgerador import gui
            try:
                app = gui.App()
            except tkinter.TclError as exc:  # sem tela (servidor Linux)
                self.skipTest(f"sem tela: {exc}")
            try:
                app.update()
                self.assertIn("Gerador", app.title())
                self.assertEqual(len(app.abas.tabs()), 3)
                # sem login: lista de jogos vazia, nada quebra
                app._preencher_jogos()
                app.jogos = [{"slug": "grid-blast", "titulo": "GRID BLAST", "variantes": [
                    {"id": "grid-blast", "nome": "GRID BLAST (TV Box)", "motor": "3.6", "plataforma": "android",
                     "repo": "Bochino693/grid-blast", "ref": "main", "aparelho": "TV Box"},
                    {"id": "grid-blast-windows", "nome": "GRID BLAST (Windows)", "motor": "4.6.1",
                     "plataforma": "windows", "repo": "Bochino693/grid-blast", "ref": "main", "aparelho": "PC"},
                ]}]
                app._preencher_jogos()
                self.assertEqual(app.btn_gerar.cget("text"), "GERAR APK")
                app.cb_variante.current(1)
                app._ao_escolher_variante()
                self.assertEqual(app.btn_gerar.cget("text"), "GERAR EXE")
                app.modo.set("existe")
                app._ao_mudar_modo()
                app.update()
            finally:
                app.destroy()


if __name__ == "__main__":
    unittest.main()
