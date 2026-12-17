"""Jogo novo entra sozinho no Gerador (core/gerador_descoberta.py; LEIA-ME-V10, seção 176).

O GitHub é de mentira (GitHubFalso, abaixo): a lista de repositórios do
dono, a árvore de arquivos e os arquivos de cada um. Daqui não sai pedido
nenhum para a rede. Confere:

  * a leitura do project.godot e do export_presets.cfg;
  * quais versões cada jogo ganha (com preset, ou sem -- preset vazio);
  * a procura: o que vira jogo, o que fica de fora, o slug que não muda,
    o que é olhado de novo e o que não é, e que falha do GitHub não derruba
    a lista;
  * a API do Gerador com um jogo que entrou sozinho (jogos, commits, fonte,
    licença, registro do que foi montado);
  * a versão publicada do próprio Gerador (gerador/app/ e o versao_app do
    gerador/eu/).
"""

import importlib
import json
import re
from datetime import timedelta
from unittest import mock

import requests

from django.apps import apps as django_apps
from django.contrib.auth.models import User
from django.core.cache import cache
from django.test import TestCase, override_settings
from django.urls import reverse
from django.utils import timezone
from rest_framework.authtoken.models import Token

from core import gerador_apk, gerador_descoberta
from core.api import gerador_views
from core.models import ApkGerado, JogoDescoberto, LicencaMaquina
from core.tests_gerador_apk import (LINK_TEMPORARIO, RELEASE_DO_APP, SHA, _Resp, anuncio_do_git,
                                    github_com_o_app)

GITHUB = "core.gerador_apk.requests.get"

GODOT3 = (
    "; Engine configuration file.\n\nconfig_version=4\n\n[application]\n\n"
    'config/name="{nome}"\nrun/main_scene="res://Main.tscn"\n\n'
    '[rendering]\n\nquality/driver/driver_name="GLES2"\n'
)
GODOT4 = (
    "config_version=5\n\n[application]\n\n"
    'config/name="{nome}"\nconfig/features=PackedStringArray("{versao}", "{marca}")\n\n'
    '[rendering]\n\nrenderer/rendering_method="{metodo}"\n'
)
PRESETS_WINDOWS_E_LINUX = (
    '[preset.0]\n\nname="Windows"\nplatform="Windows Desktop"\nrunnable=true\n'
    'export_path="exportar/windows/GalaxiaX.exe"\n\n'
    '[preset.0.options]\n\ncustom_template/debug=""\nname="isto não é nome de preset"\n\n'
    '[preset.1]\n\nname="Linux"\nplatform="Linux"\n\n[preset.1.options]\n\n'
)
PRESETS_ANDROID_E_WINDOWS = (
    '[preset.0]\n\nname="Android TV Box"\nplatform="Android"\n\n[preset.0.options]\n\n'
    '[preset.1]\n\nname="Windows Desktop"\nplatform="Windows Desktop"\n\n[preset.1.options]\n\n'
)
#: os presets que os quatro jogos da linha Kids trazem no repositório desde 16/12/2026
PRESETS_DOS_KIDS = (
    '[preset.0]\n\nname="Android (TV Box Mali-450)"\nplatform="Android"\nrunnable=true\n\n'
    '[preset.0.options]\n\npackage/unique_name="br.com.lazersport.jogo"\n\n'
    '[preset.1]\n\nname="Windows Desktop"\nplatform="Windows Desktop"\n\n[preset.1.options]\n\n'
)
KIDS = {  # slug: (nome, repositório)
    "sky-kids": ("Sky Kids", "Bochino693/air-beta"),
    "moto-jet-kids": ("Moto Jet Kids", "Bochino693/moto-beta"),
    "speed-kids": ("Speed Kids", "Bochino693/car-beta"),
    "aqua-kids": ("Aqua Kids", "Bochino693/lancha-beta"),
}


def godot3(nome="Jogo Novo"):
    return GODOT3.format(nome=nome)


def godot4(nome="Jogo Novo", versao="4.6", marca="Forward Plus", metodo="forward_plus"):
    return GODOT4.format(nome=nome, versao=versao, marca=marca, metodo=metodo)


class GitHubFalso:
    """Um GitHub de mentira para a procura de jogos (e para o `git ls-remote` da conferência)."""

    def __init__(self):
        self.repos = {}
        self.chamadas = []
        self.lista = _Resp(200)          # trocar por _Resp(403, ...) ou por um corpo torto para a listagem falhar
        self._proximo_id = 1000

    def repo(self, nome, arquivos=None, pushed="2026-12-15T12:00:00Z", arvore=200, **campos):
        """Cadastra (ou troca) um repositório: {caminho: texto} dos arquivos e o que mais o GitHub diria dele."""
        velho = self.repos.get(nome)
        if velho is None:
            self._proximo_id += 1
        item = {
            "id": velho["item"]["id"] if velho else self._proximo_id,
            "full_name": nome, "owner": {"login": nome.split("/")[0]}, "default_branch": "main",
            "pushed_at": pushed, "archived": False, "fork": False, "disabled": False, "private": False,
        }
        item.update(campos)
        self.repos[nome] = {"item": item, "arquivos": dict(arquivos or {}), "arvore": arvore}
        return item

    def arvores(self):
        """Os repositórios que foram ABERTOS (a consulta da árvore de arquivos), na ordem."""
        return [re.search(r"/repos/([^/]+/[^/]+)/git/trees/", url).group(1)
                for url, _ in self.chamadas if "/git/trees/" in url]

    def listagens(self):
        return [url for url, _ in self.chamadas if "/repos?" in url]

    def __call__(self, url, headers=None, timeout=None, allow_redirects=True):
        self.chamadas.append((url, headers or {}))
        if "/repos?" in url:           # /users/<dono>/repos ou /user/repos
            if self.lista.status_code != 200 or self.lista.text:      # falha, ou uma resposta torta
                return self.lista
            pagina = int(re.search(r"[?&]page=(\d+)", url).group(1))
            com_token = "/user/repos?" in url
            itens = [r["item"] for r in self.repos.values() if com_token or not r["item"]["private"]]
            return _Resp(200, json.dumps(itens[(pagina - 1) * 100: pagina * 100]))
        achou = re.search(r"/repos/([^/]+/[^/]+)/git/trees/", url)
        if achou:
            repo = self.repos.get(achou.group(1))
            if repo is None:
                return _Resp(404)
            if repo["arvore"] != 200:
                return _Resp(repo["arvore"])
            arvore = [{"path": c, "type": "blob"} for c in repo["arquivos"]]
            return _Resp(200, json.dumps({"tree": arvore, "truncated": False}))
        achou = (re.match(r"https://raw\.githubusercontent\.com/([^/]+/[^/]+)/[^/]+/(.+)$", url)
                 or re.search(r"/repos/([^/]+/[^/]+)/contents/(.+)\?ref=", url))
        if achou:
            repo = self.repos.get(achou.group(1))
            texto = (repo or {"arquivos": {}})["arquivos"].get(achou.group(2))
            return _Resp(404) if texto is None else _Resp(200, texto)
        if "/info/refs" in url:        # a conferência dos jogos (commit de cada branch)
            return _Resp(200, content=anuncio_do_git({"HEAD": SHA, "refs/heads/main": SHA}))
        return _Resp(404)


# ---------------------------------------------------------------- ler o projeto

class LerProjetoTests(TestCase):
    def test_godot_3(self):
        dados = gerador_descoberta.ler_projeto(godot3("Speed Kids"))
        self.assertEqual(dados, {"nome": "Speed Kids", "motor": "3.6", "renderizador": "gles2", "sem_montagem": ""})

    def test_godot_4_com_acento_no_nome(self):
        dados = gerador_descoberta.ler_projeto(godot4("Galáxia X"))
        self.assertEqual(dados["nome"], "Galáxia X")
        self.assertEqual(dados["motor"], "4.6.1")
        self.assertEqual(dados["renderizador"], "forward_plus")

    def test_godot_4_sem_o_metodo_escrito_usa_a_marca_do_projeto(self):
        texto = 'config_version=5\n[application]\nconfig/name="X"\nconfig/features=PackedStringArray("4.4", "{}")\n'
        self.assertEqual(gerador_descoberta.ler_projeto(texto.format("Mobile"))["renderizador"], "mobile")
        self.assertEqual(gerador_descoberta.ler_projeto(texto.format("GL Compatibility"))["renderizador"],
                         "gl_compatibility")
        self.assertEqual(gerador_descoberta.ler_projeto(texto.format("Forward Plus"))["renderizador"], "forward_plus")

    def test_godot_mais_novo_que_o_do_gerador_nao_monta_e_diz_por_que(self):
        dados = gerador_descoberta.ler_projeto(godot4(versao="4.7"))
        self.assertEqual(dados["motor"], "")
        self.assertIn("Godot 4.7", dados["sem_montagem"])
        futuro = gerador_descoberta.ler_projeto('config_version=6\n[application]\nconfig/name="Y"\n')
        self.assertEqual(futuro["motor"], "")
        self.assertIn("mais novo", futuro["sem_montagem"])

    def test_godot_antigo_e_arquivo_que_nao_e_projeto(self):
        self.assertIn("antigo", gerador_descoberta.ler_projeto("config_version=3\n")["sem_montagem"])
        for lixo in ("", "<html>404</html>", "config_version=abc\n", "\x00\x01"):
            dados = gerador_descoberta.ler_projeto(lixo)
            self.assertEqual(dados["motor"], "", lixo)
            self.assertTrue(dados["sem_montagem"], lixo)

    def test_nome_com_aspas_dentro(self):
        texto = 'config_version=4\n[application]\nconfig/name="O \\"Rei\\" do Gol"\n'
        self.assertEqual(gerador_descoberta.ler_projeto(texto)["nome"], 'O "Rei" do Gol')

    def test_nome_sem_caractere_invisivel(self):
        texto = 'config_version=4\n[application]\nconfig/name="Jogo\u200b \x07Novo"\n'
        self.assertEqual(gerador_descoberta.ler_projeto(texto)["nome"], "Jogo Novo")

    def test_presets_so_as_plataformas_do_gerador_e_sem_as_opcoes(self):
        self.assertEqual(gerador_descoberta.ler_presets(PRESETS_WINDOWS_E_LINUX),
                         [{"nome": "Windows", "plataforma": "windows"}])
        self.assertEqual(gerador_descoberta.ler_presets(PRESETS_ANDROID_E_WINDOWS),
                         [{"nome": "Android TV Box", "plataforma": "android"},
                          {"nome": "Windows Desktop", "plataforma": "windows"}])
        self.assertEqual(gerador_descoberta.ler_presets(""), [])
        self.assertEqual(gerador_descoberta.ler_presets("lixo sem seção\n[preset.x]\nname=\"a\"\n"), [])


class VariantesTests(TestCase):
    def _jogo(self, **campos):
        jogo = {"slug": "jogo-novo", "titulo": "Jogo Novo", "repo": "Bochino693/novo", "ref": "main", "pasta": "",
                "motor": "3.6", "renderizador": "gles2", "presets": []}
        jogo.update(campos)
        return jogo

    def test_godot_3_sem_preset_sai_para_tv_box_e_windows_com_preset_vazio(self):
        variantes = gerador_descoberta.variantes_de(self._jogo())
        self.assertEqual([v["id"] for v in variantes], ["jogo-novo-android", "jogo-novo-windows"])
        self.assertEqual([v["preset"] for v in variantes], ["", ""])
        self.assertEqual([v["plataforma"] for v in variantes], ["android", "windows"])
        self.assertEqual(variantes[0]["nome"], "Jogo Novo — TV Box")
        self.assertEqual(variantes[1]["nome"], "Jogo Novo — Windows (.exe)")
        # o mesmo formato das fichas fixas (o Gerador não distingue)
        self.assertEqual(set(variantes[0]), set(gerador_apk.VARIANTES[0]))

    def test_godot_4_de_computador_so_sai_para_windows(self):
        galaxia = self._jogo(motor="4.6.1", renderizador="forward_plus",
                             presets=[{"nome": "Windows", "plataforma": "windows"}])
        variantes = gerador_descoberta.variantes_de(galaxia)
        self.assertEqual([(v["id"], v["preset"]) for v in variantes], [("jogo-novo-windows", "Windows")])
        sem_preset = gerador_descoberta.variantes_de(self._jogo(motor="4.6.1", renderizador="forward_plus"))
        self.assertEqual([(v["plataforma"], v["preset"]) for v in sem_preset], [("windows", "")])

    def test_godot_4_de_celular_ou_compatibilidade_ganha_tv_box(self):
        for renderizador in ("mobile", "gl_compatibility"):
            variantes = gerador_descoberta.variantes_de(self._jogo(motor="4.6.1", renderizador=renderizador))
            self.assertEqual([v["plataforma"] for v in variantes], ["android", "windows"], renderizador)

    def test_preset_do_jogo_vale_e_a_plataforma_que_falta_o_gerador_cria(self):
        so_windows = self._jogo(presets=[{"nome": "PC da loja", "plataforma": "windows"}])
        self.assertEqual([(v["plataforma"], v["preset"]) for v in gerador_descoberta.variantes_de(so_windows)],
                         [("android", ""), ("windows", "PC da loja")])
        # preset de Android escrito pelo dono do jogo vale mesmo no Godot 4 de computador
        com_android = self._jogo(motor="4.6.1", renderizador="forward_plus",
                                 presets=[{"nome": "TV", "plataforma": "android"}])
        self.assertEqual([(v["plataforma"], v["preset"]) for v in gerador_descoberta.variantes_de(com_android)],
                         [("android", "TV"), ("windows", "")])

    def test_sem_motor_nao_tem_versao_nenhuma(self):
        self.assertEqual(gerador_descoberta.variantes_de(self._jogo(motor="")), [])

    def test_a_cor_e_sempre_a_mesma_para_o_mesmo_jogo(self):
        self.assertEqual(gerador_descoberta.cor_do_slug("galaxia-x"), gerador_descoberta.cor_do_slug("galaxia-x"))
        self.assertIn(gerador_descoberta.cor_do_slug("speed-kids"), gerador_descoberta.PALETA)


# ---------------------------------------------------------------- a procura

@override_settings(GERADOR_GITHUB_DONOS="Bochino693", GERADOR_GITHUB_TOKEN="", GERADOR_GITHUB_IGNORAR="",
                   GERADOR_APP_REPO="Bochino693/app-generator")
class _ComGitHub(TestCase):
    """Base: a procura ligada, o GitHub de mentira no lugar do de verdade e a tabela sem os jogos semeados."""

    semeados = False

    def setUp(self):
        cache.clear()
        if not self.semeados:
            JogoDescoberto.objects.all().delete()
        self.github = GitHubFalso()
        patch = mock.patch(GITHUB, side_effect=self.github)
        patch.start()
        self.addCleanup(patch.stop)
        self.dono = User.objects.create_superuser("dono", "dono@exemplo.invalid", "senha-forte-1")
        self.token = Token.objects.create(user=self.dono)

    def _auth(self):
        return {"HTTP_AUTHORIZATION": f"Token {self.token.key}"}

    def get(self, nome, **params):
        return self.client.get(reverse(f"api:{nome}"), params, **self._auth())

    def post(self, nome, corpo):
        return self.client.post(reverse(f"api:{nome}"), data=corpo, content_type="application/json", **self._auth())

    def jogos_da_api(self, **params):
        return {j["slug"]: j for j in self.get("gerador_jogos", **params).json()["jogos"]}


class ProcuraTests(_ComGitHub):
    def test_jogo_godot_3_sem_preset_entra_com_tv_box_e_windows(self):
        self.github.repo("Bochino693/car-beta", {"project.godot": godot3("Speed Kids"), "Main.tscn": "", "icon.png": ""})
        estado = gerador_descoberta.procurar()
        self.assertTrue(estado["ok"], estado)
        self.assertEqual(estado["novos"], ["Speed Kids"])
        self.assertEqual(estado["olhados"], 1)
        jogo = JogoDescoberto.objects.get()
        self.assertEqual((jogo.repo, jogo.ref, jogo.slug, jogo.titulo), ("Bochino693/car-beta", "main", "speed-kids", "Speed Kids"))
        self.assertEqual((jogo.motor, jogo.renderizador, jogo.pasta, jogo.presets), ("3.6", "gles2", "", []))
        self.assertTrue(jogo.e_jogo)
        self.assertFalse(jogo.oculto)
        self.assertEqual(jogo.cor, gerador_descoberta.cor_do_slug("speed-kids"))
        self.assertIsNotNone(jogo.github_id)
        self.assertEqual([(v["id"], v["preset"]) for v in gerador_apk.todas_as_variantes() if v["jogo"] == "speed-kids"],
                         [("speed-kids-android", ""), ("speed-kids-windows", "")])
        # sem token: os arquivos vêm do endereço público (a API só foi usada para listar e para a árvore)
        self.assertTrue(any(url.startswith("https://raw.githubusercontent.com/Bochino693/car-beta/main/project.godot")
                            for url, _ in self.github.chamadas))
        self.assertFalse(any("/contents/" in url for url, _ in self.github.chamadas))

    def test_jogo_godot_4_usa_os_presets_do_projeto(self):
        self.github.repo("Bochino693/beta900", {"project.godot": godot4("Galáxia X"),
                                                 "export_presets.cfg": PRESETS_WINDOWS_E_LINUX})
        self.github.repo("Bochino693/pista", {"project.godot": godot4("Pista Maluca", marca="Mobile", metodo="mobile"),
                                               "export_presets.cfg": PRESETS_ANDROID_E_WINDOWS})
        gerador_descoberta.procurar()
        galaxia = JogoDescoberto.objects.get(slug="galaxia-x")
        self.assertEqual((galaxia.motor, galaxia.renderizador), ("4.6.1", "forward_plus"))
        self.assertEqual(galaxia.presets, [{"nome": "Windows", "plataforma": "windows"}])
        variantes = {v["id"]: v for v in gerador_apk.todas_as_variantes()}
        self.assertEqual(variantes["galaxia-x-windows"]["preset"], "Windows")
        self.assertNotIn("galaxia-x-android", variantes, "Forward+ é de computador: não inventa versão de TV Box")
        self.assertEqual(variantes["pista-maluca-android"]["preset"], "Android TV Box")
        self.assertEqual(variantes["pista-maluca-windows"]["preset"], "Windows Desktop")
        self.assertEqual(variantes["pista-maluca-windows"]["motor"], "4.6.1")

    def test_godot_novo_demais_entra_mas_avisa_que_nao_monta(self):
        self.github.repo("Bochino693/futuro", {"project.godot": godot4("Do Futuro", versao="4.9")})
        gerador_descoberta.procurar()
        jogo = self.jogos_da_api()["do-futuro"]
        self.assertEqual(jogo["variantes"], [])
        self.assertIn("Godot 4.9", jogo["sem_montagem"])

    def test_repositorio_que_nao_e_jogo_fica_anotado_e_nao_aparece(self):
        self.github.repo("Bochino693/planilhas", {"README.md": "# planilhas", "dados/vendas.csv": ""})
        estado = gerador_descoberta.procurar()
        self.assertEqual(estado["novos"], [])
        linha = JogoDescoberto.objects.get()
        self.assertFalse(linha.e_jogo)
        self.assertIsNone(linha.slug)
        self.assertEqual(gerador_apk.descobertos(incluir_ocultos=True), [])
        self.assertNotIn("planilhas", self.jogos_da_api())

    def test_repositorio_vazio_nao_e_jogo_ate_receber_codigo(self):
        self.github.repo("Bochino693/vazio", arvore=409, pushed="")
        gerador_descoberta.procurar()
        self.assertFalse(JogoDescoberto.objects.get().e_jogo)
        self.github.repo("Bochino693/vazio", {"project.godot": godot3("Agora Sim")}, pushed="2026-12-16T09:00:00Z")
        self.assertEqual(gerador_descoberta.procurar()["novos"], ["Agora Sim"])

    def test_o_que_fica_de_fora_nem_e_aberto(self):
        projeto = {"project.godot": godot3("Não Entra")}
        self.github.repo("Bochino693/arquivado", projeto, archived=True)
        self.github.repo("Bochino693/copia", projeto, fork=True)
        self.github.repo("Bochino693/desligado", projeto, disabled=True)
        self.github.repo("Bochino693/beta-advanced", projeto)           # cópia antiga (IGNORAR_PADRAO)
        self.github.repo("Bochino693/beta700", projeto)                 # já tem ficha fixa (GRID BLAST)
        # ficha GUARDADA (LEIA-ME 180): se o site voltar a enxergar o repositório, ele não vira um
        # segundo "Dragon Bowling" na tela do Gerador
        self.github.repo("Bochino693/boliche-and-raiz", {"project.godot": godot3("Dragon Bowling")})
        self.github.repo("Bochino693/app-generator", projeto)           # o próprio Gerador
        self.github.repo("OutraPessoa/jogo", projeto)                   # não é do dono
        with self.settings(GERADOR_GITHUB_IGNORAR="rascunho, Bochino693/Experimento"):
            self.github.repo("Bochino693/rascunho", projeto)
            self.github.repo("Bochino693/experimento", projeto)
            estado = gerador_descoberta.procurar()
        self.assertTrue(estado["ok"])
        self.assertEqual(self.github.arvores(), [])
        self.assertEqual(JogoDescoberto.objects.count(), 0)

    def test_project_godot_em_subpasta_ate_tres_niveis_e_o_mais_raso_vence(self):
        self.github.repo("Bochino693/fundo", {"a/b/c/project.godot": godot3("Fundo Demais")})
        self.github.repo("Bochino693/grade", {"grid/godot/project.godot": godot3("Grade Nova"),
                                               "grid/godot/export_presets.cfg": PRESETS_ANDROID_E_WINDOWS,
                                               "export_presets.cfg": PRESETS_WINDOWS_E_LINUX})
        self.github.repo("Bochino693/dois", {"exemplos/demo/project.godot": godot3("Demo"),
                                              "jogo/project.godot": godot3("O Principal")})
        gerador_descoberta.procurar()
        self.assertFalse(JogoDescoberto.objects.get(repo="Bochino693/fundo").e_jogo)
        grade = JogoDescoberto.objects.get(repo="Bochino693/grade")
        self.assertEqual(grade.pasta, "grid/godot")
        self.assertEqual([p["nome"] for p in grade.presets], ["Android TV Box", "Windows Desktop"],
                         "os presets são os da pasta do projeto, não os da raiz")
        self.assertEqual(JogoDescoberto.objects.get(repo="Bochino693/dois").titulo, "O Principal")
        variante = gerador_apk.variante_por_id("grade-nova-android")
        self.assertEqual(variante["pasta"], "grid/godot")

    def test_caminho_estranho_na_arvore_nao_vira_pasta_de_jogo(self):
        self.github.repo("Bochino693/torto", {"../fora/project.godot": godot3("Torto"),
                                               "a//project.godot": godot3("Torto"),
                                               "a\\b/project.godot": godot3("Torto")})
        gerador_descoberta.procurar()
        self.assertFalse(JogoDescoberto.objects.get().e_jogo)

    def test_slug_nao_colide_com_os_jogos_da_casa_nem_entre_os_novos(self):
        self.github.repo("Bochino693/sk2", {"project.godot": godot3("Strike Kids")}, pushed="2026-12-15T12:00:03Z")
        self.github.repo("Bochino693/gb2", {"project.godot": godot3("Grid Blast")}, pushed="2026-12-15T12:00:02Z")
        self.github.repo("Bochino693/a", {"project.godot": godot3("Corrida")}, pushed="2026-12-15T12:00:01Z")
        self.github.repo("Bochino693/b", {"project.godot": godot3("Corrida")}, pushed="2026-12-15T12:00:00Z")
        self.github.repo("Bochino693/sem-nome", {"project.godot": "config_version=4\n"}, pushed="2026-12-14T12:00:00Z")
        gerador_descoberta.procurar()
        slugs = dict(JogoDescoberto.objects.values_list("repo", "slug"))
        self.assertEqual(slugs["Bochino693/sk2"], "strike-kids-2")
        self.assertEqual(slugs["Bochino693/gb2"], "grid-blast-2")
        self.assertEqual({slugs["Bochino693/a"], slugs["Bochino693/b"]}, {"corrida", "corrida-2"})
        # sem nome no projeto, vale o do repositório
        sem_nome = JogoDescoberto.objects.get(repo="Bochino693/sem-nome")
        self.assertEqual((sem_nome.slug, sem_nome.titulo), ("sem-nome", "Sem Nome"))
        ids = [v["id"] for v in gerador_apk.todas_as_variantes()]
        self.assertEqual(len(ids), len(set(ids)), "id de versão repetido")
        self.assertTrue(all(len(i) <= 60 for i in ids))

    def test_nome_comprido_cabe_no_id_da_versao(self):
        self.github.repo("Bochino693/longo", {"project.godot": godot3("Super Mega Ultra Aventura " * 6)})
        gerador_descoberta.procurar()
        for variante in gerador_apk.todas_as_variantes():
            self.assertLessEqual(len(variante["id"]), 60, variante["id"])

    def test_sem_envio_novo_nao_abre_o_repositorio_de_novo(self):
        self.github.repo("Bochino693/car-beta", {"project.godot": godot3("Speed Kids")})
        self.github.repo("Bochino693/planilhas", {"README.md": ""})
        gerador_descoberta.procurar()
        self.assertEqual(len(self.github.arvores()), 2)
        estado = gerador_descoberta.procurar()
        self.assertEqual(len(self.github.arvores()), 2, "nada mudou no GitHub: só a listagem é consultada")
        self.assertEqual((estado["olhados"], estado["novos"]), (0, []))
        self.assertEqual(len(self.github.listagens()), 2, "uma consulta por procura")

    def test_envio_novo_atualiza_o_jogo_e_o_slug_nao_muda(self):
        self.github.repo("Bochino693/car-beta", {"project.godot": godot3("Speed Kids")})
        gerador_descoberta.procurar()
        self.github.repo("Bochino693/car-beta", {"project.godot": godot3("Speed Kids 2"),
                                                  "export_presets.cfg": PRESETS_ANDROID_E_WINDOWS},
                         pushed="2026-12-20T08:00:00Z")
        estado = gerador_descoberta.procurar()
        self.assertEqual(estado["novos"], [], "o jogo já estava no Gerador: não é jogo novo")
        jogo = JogoDescoberto.objects.get()
        self.assertEqual(jogo.slug, "speed-kids", "o slug vai na licença das máquinas: nunca muda")
        self.assertEqual(jogo.titulo, "Speed Kids 2", "o nome acompanha o projeto")
        self.assertEqual(gerador_apk.variante_por_id("speed-kids-android")["preset"], "Android TV Box")

    def test_nome_trocado_no_painel_nao_e_desfeito_pela_procura(self):
        self.github.repo("Bochino693/aviao", {"project.godot": godot3("Aviaozinho")})
        gerador_descoberta.procurar()
        jogo = JogoDescoberto.objects.get()
        jogo.titulo = "Aviãozinho"          # o dono trocou o nome no painel
        jogo.save()
        self.github.repo("Bochino693/aviao", {"project.godot": godot3("Aviaozinho")}, pushed="2026-12-21T08:00:00Z")
        gerador_descoberta.procurar()
        jogo.refresh_from_db()
        self.assertEqual((jogo.titulo, jogo.nome_projeto, jogo.slug), ("Aviãozinho", "Aviaozinho", "aviaozinho"))

    def test_repositorio_que_mudou_de_nome_continua_o_mesmo_jogo(self):
        item = self.github.repo("Bochino693/beta900", {"project.godot": godot4("Galáxia X")})
        gerador_descoberta.procurar()
        del self.github.repos["Bochino693/beta900"]
        self.github.repo("Bochino693/galaxia-x", {"project.godot": godot4("Galáxia X")}, id=item["id"])
        estado = gerador_descoberta.procurar()
        self.assertEqual(estado["novos"], [])
        jogo = JogoDescoberto.objects.get()
        self.assertEqual((jogo.repo, jogo.slug), ("Bochino693/galaxia-x", "galaxia-x"))
        self.assertEqual(gerador_apk.variante_por_id("galaxia-x-windows")["repo"], "Bochino693/galaxia-x")

    def test_no_maximo_doze_por_procura_os_de_envio_mais_recente_primeiro(self):
        for n in range(15):
            self.github.repo(f"Bochino693/jogo-{n:02d}", {"project.godot": godot3(f"Jogo {n:02d}")},
                             pushed=f"2026-12-{n + 1:02d}T10:00:00Z")
        estado = gerador_descoberta.procurar()
        self.assertEqual((estado["olhados"], estado["faltam"]), (gerador_descoberta.MAX_INSPECOES, 3))
        self.assertEqual(sorted(self.github.arvores()), [f"Bochino693/jogo-{n:02d}" for n in range(3, 15)])
        estado = gerador_descoberta.procurar()
        self.assertEqual((estado["olhados"], estado["faltam"]), (3, 0))
        self.assertEqual(JogoDescoberto.objects.filter(e_jogo=True).count(), 15)

    def test_listagem_em_paginas(self):
        for n in range(130):
            self.github.repo(f"Bochino693/r{n:03d}", {"README.md": ""}, archived=n != 129,
                             pushed=f"2026-01-01T00:{n // 60:02d}:{n % 60:02d}Z")
        self.github.repos["Bochino693/r129"]["arquivos"] = {"project.godot": godot3("Na Página Dois")}
        self.assertEqual(gerador_descoberta.procurar()["novos"], ["Na Página Dois"])
        self.assertEqual(len(self.github.listagens()), 2)

    def test_falha_ao_abrir_um_repositorio_fica_anotada_e_espera_meia_hora(self):
        self.github.repo("Bochino693/car-beta", {"project.godot": godot3("Speed Kids")})
        self.github.repo("Bochino693/quebrado", {"project.godot": godot3("Quebrado")}, arvore=500)
        estado = gerador_descoberta.procurar()
        self.assertTrue(estado["ok"], "um repositório com problema não derruba a procura")
        self.assertEqual(estado["novos"], ["Speed Kids"])
        self.assertIn("Bochino693/quebrado", estado["erro"])
        quebrado = JogoDescoberto.objects.get(repo="Bochino693/quebrado")
        self.assertIn("HTTP 500", quebrado.erro)
        self.assertFalse(quebrado.e_jogo)
        # logo em seguida não tenta de novo...
        self.github.repos["Bochino693/quebrado"]["arvore"] = 200
        gerador_descoberta.procurar()
        self.assertEqual(self.github.arvores().count("Bochino693/quebrado"), 1)
        # ...meia hora depois, tenta e o jogo entra
        JogoDescoberto.objects.filter(pk=quebrado.pk).update(inspecionado_em=timezone.now() - timedelta(minutes=31))
        self.assertEqual(gerador_descoberta.procurar()["novos"], ["Quebrado"])
        quebrado.refresh_from_db()
        self.assertEqual((quebrado.erro, quebrado.e_jogo), ("", True))

    def test_jogo_que_ja_esta_no_gerador_nao_some_por_resposta_vazia_do_github(self):
        self.github.repo("Bochino693/car-beta", {"project.godot": godot3("Speed Kids")})
        gerador_descoberta.procurar()
        self.github.repo("Bochino693/car-beta", arvore=404, pushed="2026-12-22T08:00:00Z")
        estado = gerador_descoberta.procurar()
        jogo = JogoDescoberto.objects.get()
        self.assertTrue(jogo.e_jogo)
        self.assertIn("não mostrou os arquivos", jogo.erro)
        self.assertIn("speed-kids", self.jogos_da_api())
        self.assertIn("Bochino693/car-beta", estado["erro"])

    def test_jogo_que_perdeu_o_projeto_sai_do_gerador_mas_o_nome_fica_para_as_licencas(self):
        self.github.repo("Bochino693/car-beta", {"project.godot": godot3("Speed Kids")})
        gerador_descoberta.procurar()
        lic = LicencaMaquina.criar_varias(quantidade=1, jogo_slug="speed-kids")[0]
        self.github.repo("Bochino693/car-beta", {"README.md": "virou outra coisa"}, pushed="2026-12-23T08:00:00Z")
        gerador_descoberta.procurar()
        self.assertNotIn("speed-kids", self.jogos_da_api())
        self.assertFalse(gerador_apk.jogo_existe("speed-kids"))
        self.assertEqual(lic.jogo_titulo, "Speed Kids")

    def test_github_fora_do_ar_ou_com_a_cota_estourada_mantem_a_lista(self):
        self.github.repo("Bochino693/car-beta", {"project.godot": godot3("Speed Kids")})
        gerador_descoberta.procurar()
        self.github.lista = _Resp(403, headers={"x-ratelimit-remaining": "0"})
        estado = gerador_descoberta.procurar()
        self.assertFalse(estado["ok"])
        self.assertIn("limitou as consultas", estado["erro"])
        self.assertEqual(gerador_descoberta.estado_da_procura()["erro"], estado["erro"])
        self.assertIn("speed-kids", self.jogos_da_api())
        with mock.patch(GITHUB, side_effect=requests.ConnectionError("caiu")):
            estado = gerador_descoberta.procurar()
            self.assertFalse(estado["ok"])
            self.assertIn("GitHub fora do ar", estado["erro"])
            r = self.get("gerador_jogos", atualizar="1")
        self.assertEqual(r.status_code, 200)
        self.assertIn("speed-kids", {j["slug"] for j in r.json()["jogos"]})

    def test_resposta_torta_do_github_nao_quebra(self):
        self.github.repo("Bochino693/car-beta", {"project.godot": godot3("Speed Kids")})
        for torta in (_Resp(200, "<html>manutenção</html>"), _Resp(200, '{"message": "oi"}'), _Resp(502)):
            self.github.lista = torta
            estado = gerador_descoberta.procurar()
            self.assertFalse(estado["ok"], torta.text)
            self.assertTrue(estado["erro"])
        self.assertEqual(JogoDescoberto.objects.count(), 0)

    @override_settings(GERADOR_GITHUB_TOKEN="tok-secreto")
    def test_com_token_enxerga_os_privados_e_o_token_nao_sai_do_servidor(self):
        self.github.repo("Bochino693/segredo", {"project.godot": godot3("Jogo Privado")}, private=True)
        estado = gerador_descoberta.procurar()
        self.assertEqual(estado["novos"], ["Jogo Privado"])
        urls = [url for url, _ in self.github.chamadas]
        self.assertTrue(any("/users/Bochino693/repos?" in u for u in urls))
        self.assertTrue(any("/user/repos?" in u for u in urls))
        # com token os arquivos vêm pela API (abre repositório privado)
        self.assertTrue(any("/repos/Bochino693/segredo/contents/project.godot?ref=main" in u for u in urls))
        self.assertFalse(any("raw.githubusercontent.com" in u for u in urls))
        for url, cabecalhos in self.github.chamadas:
            self.assertEqual(cabecalhos.get("Authorization"), "Bearer tok-secreto", url)
            self.assertNotIn("tok-secreto", url)
        self.assertNotIn("tok-secreto", json.dumps(self.get("gerador_jogos").json()))
        self.assertNotIn("tok-secreto", json.dumps(list(JogoDescoberto.objects.values()), default=str))

    def test_sem_token_o_privado_nao_aparece(self):
        self.github.repo("Bochino693/segredo", {"project.godot": godot3("Jogo Privado")}, private=True)
        self.assertEqual(gerador_descoberta.procurar()["novos"], [])

    def test_varios_donos(self):
        self.github.repo("Bochino693/a", {"project.godot": godot3("Do Primeiro")})
        self.github.repo("LazerSport/b", {"project.godot": godot3("Do Segundo")})
        with self.settings(GERADOR_GITHUB_DONOS="Bochino693, LazerSport, nome invalido!"):
            self.assertEqual(gerador_descoberta.donos(), ["Bochino693", "LazerSport"])
            estado = gerador_descoberta.procurar()
        self.assertEqual(sorted(estado["novos"]), ["Do Primeiro", "Do Segundo"])

    @override_settings(GERADOR_GITHUB_DONOS="")
    def test_sem_dono_a_procura_fica_desligada(self):
        self.assertIsNone(gerador_descoberta.procurar_se_preciso(forcar=True))
        self.assertFalse(gerador_descoberta.procurar()["ok"])
        self.assertEqual(self.get("gerador_jogos", atualizar="1").status_code, 200)
        self.assertEqual(self.github.chamadas, [])


class QuandoProcuraTests(_ComGitHub):
    """A procura acontece quando o Gerador pede a lista de jogos -- e não a cada pedido."""

    def test_pedir_a_lista_procura_e_o_jogo_novo_ja_vem_nela(self):
        self.github.repo("Bochino693/moto-beta", {"project.godot": godot3("Moto Jet Kids")})
        jogos = self.jogos_da_api()
        self.assertIn("moto-jet-kids", jogos)
        novo = jogos["moto-jet-kids"]
        self.assertTrue(novo["automatico"])
        self.assertEqual(novo["titulo"], "Moto Jet Kids")
        self.assertEqual(novo["maquina"], gerador_descoberta.MAQUINA)
        self.assertEqual(novo["sem_montagem"], "")
        self.assertRegex(novo["cor"], r"^#[0-9a-f]{6}$")
        self.assertEqual([v["id"] for v in novo["variantes"]], ["moto-jet-kids-android", "moto-jet-kids-windows"])
        # o mesmo formato dos jogos da casa
        fixo = jogos["strike-kids"]
        self.assertFalse(fixo["automatico"])
        self.assertEqual(set(novo), set(fixo))
        self.assertEqual(set(novo["variantes"][0]), set(fixo["variantes"][0]))

    def test_dentro_do_intervalo_nao_procura_de_novo(self):
        self.jogos_da_api()
        self.assertEqual(len(self.github.listagens()), 1)
        self.github.repo("Bochino693/moto-beta", {"project.godot": godot3("Moto Jet Kids")})
        self.assertNotIn("moto-jet-kids", self.jogos_da_api())
        self.assertEqual(len(self.github.listagens()), 1, "a segunda lista saiu sem consultar o GitHub")

    def test_atualizar_procura_na_hora_mas_nao_duas_vezes_seguidas(self):
        self.jogos_da_api()
        self.github.repo("Bochino693/moto-beta", {"project.godot": godot3("Moto Jet Kids")})
        self.assertIn("moto-jet-kids", self.jogos_da_api(atualizar="1"))
        self.assertEqual(len(self.github.listagens()), 2)
        self.jogos_da_api(atualizar="1")
        self.assertEqual(len(self.github.listagens()), 2, "meio minuto de folga entre duas procuras pedidas")

    def test_depois_de_uma_falha_tenta_de_novo_mais_cedo(self):
        self.github.lista = _Resp(502)
        self.assertFalse(gerador_descoberta.procurar_se_preciso()["ok"])
        self.assertIsNone(gerador_descoberta.procurar_se_preciso(), "dentro da espera, não procura de novo")
        self.assertLess(gerador_descoberta.INTERVALO_APOS_FALHA_S, gerador_descoberta.INTERVALO_S)
        # a espera depois da falha é a CURTA: zerada, a procura seguinte já acontece
        cache.delete(gerador_descoberta._CHAVE_VEZ)
        with mock.patch.object(gerador_descoberta, "INTERVALO_APOS_FALHA_S", 0):
            self.assertFalse(gerador_descoberta.procurar_se_preciso()["ok"])
            self.assertIsNotNone(gerador_descoberta.procurar_se_preciso())
        # e depois de uma procura que deu certo vale a de dez minutos
        self.github.lista = _Resp(200)
        cache.delete(gerador_descoberta._CHAVE_VEZ)
        with mock.patch.object(gerador_descoberta, "INTERVALO_APOS_FALHA_S", 0):
            self.assertTrue(gerador_descoberta.procurar_se_preciso()["ok"])
            self.assertIsNone(gerador_descoberta.procurar_se_preciso())

    def test_erro_inesperado_na_procura_nao_derruba_a_lista(self):
        with mock.patch.object(gerador_descoberta, "procurar", side_effect=RuntimeError("bug")):
            r = self.get("gerador_jogos")
        self.assertEqual(r.status_code, 200)
        self.assertIn("strike-kids", {j["slug"] for j in r.json()["jogos"]})


class SemeadosTests(_ComGitHub):
    """Os cinco jogos que as migrações 0246 e 0247 já deixam no Gerador."""

    semeados = True

    def test_os_cinco_estao_no_gerador_com_as_versoes_certas(self):
        jogos = self.jogos_da_api()
        esperado = {"galaxia-x": ("Galáxia X", "Bochino693/beta900", "4.6.1", [("galaxia-x-windows", "Windows")])}
        for slug, (titulo, repo) in KIDS.items():
            # o preset é o DO JOGO (é nele que está o nome de pacote do Android), não um criado pelo Gerador
            esperado[slug] = (titulo, repo, "3.6", [(f"{slug}-android", "Android (TV Box Mali-450)"),
                                                    (f"{slug}-windows", "Windows Desktop")])
        for slug, (titulo, repo, motor, versoes) in esperado.items():
            jogo = jogos[slug]
            self.assertEqual(jogo["titulo"], titulo)
            self.assertTrue(jogo["automatico"])
            self.assertEqual([(v["id"], v["preset"]) for v in jogo["variantes"]], versoes, slug)
            for v in jogo["variantes"]:
                self.assertEqual((v["repo"], v["ref"], v["pasta"], v["motor"]), (repo, "main", "", motor))
                self.assertIn(v["motor"], gerador_apk.MOTORES)
                self.assertIn(v["plataforma"], gerador_apk.PLATAFORMAS)

    def test_a_primeira_procura_confirma_os_semeados_sem_duplicar(self):
        self.github.repo("Bochino693/beta900", {"project.godot": godot4("Galáxia X"),
                                                 "export_presets.cfg": PRESETS_WINDOWS_E_LINUX})
        for titulo, repo in KIDS.values():
            self.github.repo(repo, {"project.godot": godot3(titulo), "export_presets.cfg": PRESETS_DOS_KIDS})
        antes = {j["slug"]: j for j in gerador_apk.jogos_do_gerador() if j["automatico"]}
        estado = gerador_descoberta.procurar()
        self.assertEqual((estado["olhados"], estado["novos"]), (5, []))
        self.assertEqual(JogoDescoberto.objects.count(), 5)
        depois = {j["slug"]: j for j in gerador_apk.jogos_do_gerador() if j["automatico"]}
        self.assertEqual(depois, antes, "o que as migrações semearam é o que o GitHub confirma")

    def test_jogo_semeado_que_mudou_de_nome_no_github_troca_o_nome_e_guarda_o_slug(self):
        # os três lançamentos já trocaram de nome uma vez antes de sair: se trocarem de novo, o Gerador acompanha
        self.github.repo("Bochino693/car-beta", {"project.godot": godot3("Speed Kids Turbo")})
        gerador_descoberta.procurar()
        jogo = JogoDescoberto.objects.get(repo="Bochino693/car-beta")
        self.assertEqual((jogo.slug, jogo.titulo), ("speed-kids", "Speed Kids Turbo"))
        self.assertEqual(self.jogos_da_api()["speed-kids"]["variantes"][0]["nome"], "Speed Kids Turbo — TV Box")

    def test_github_fora_do_ar_na_primeira_procura_nao_tira_os_semeados(self):
        self.github.lista = _Resp(503)
        self.assertTrue({"galaxia-x", *KIDS} <= set(self.jogos_da_api()))


class MigracaoDoAquaKidsTests(TestCase):
    """A 0247 (Aqua Kids + os presets dos Kids): só acrescenta, e não desfaz o que a procura já conferiu."""

    PRESETS = [{"nome": "Android (TV Box Mali-450)", "plataforma": "android"},
               {"nome": "Windows Desktop", "plataforma": "windows"}]

    def rodar(self):
        modulo = importlib.import_module("core.migrations.0247_aqua_kids_e_presets_dos_kids")
        modulo._semear(django_apps, None)

    def test_o_banco_de_teste_ja_nasce_com_o_aqua_kids_e_os_presets(self):
        aqua = JogoDescoberto.objects.get(slug="aqua-kids")
        self.assertEqual((aqua.repo, aqua.titulo, aqua.motor, aqua.ref, aqua.e_jogo, aqua.pushed_at),
                         ("Bochino693/lancha-beta", "Aqua Kids", "3.6", "main", True, ""))
        for slug in KIDS:
            self.assertEqual(JogoDescoberto.objects.get(slug=slug).presets, self.PRESETS, slug)
        self.assertEqual(JogoDescoberto.objects.get(slug="galaxia-x").presets,
                         [{"nome": "Windows", "plataforma": "windows"}])

    def test_rodar_de_novo_nao_duplica_nem_muda_nada(self):
        antes = list(JogoDescoberto.objects.order_by("pk").values())
        self.rodar()
        self.assertEqual(list(JogoDescoberto.objects.order_by("pk").values()), antes)

    def test_banco_que_so_tinha_a_0246_ganha_o_jogo_e_os_presets(self):
        JogoDescoberto.objects.filter(slug="aqua-kids").delete()
        JogoDescoberto.objects.filter(slug__in=KIDS).update(presets=[])
        self.rodar()
        for slug, (titulo, repo) in KIDS.items():
            jogo = JogoDescoberto.objects.get(slug=slug)
            self.assertEqual((jogo.titulo, jogo.repo, jogo.presets), (titulo, repo, self.PRESETS))

    def test_jogo_que_a_procura_ja_conferiu_fica_como_esta(self):
        # a procura olhou o repositório e NÃO achou preset: quem manda é o que está no GitHub
        JogoDescoberto.objects.filter(slug="speed-kids").update(presets=[], pushed_at="2026-12-16T14:35:00Z")
        self.rodar()
        self.assertEqual(JogoDescoberto.objects.get(slug="speed-kids").presets, [])

    def test_presets_que_alguem_ja_gravou_nao_sao_trocados(self):
        outros = [{"nome": "TV Box", "plataforma": "android"}]
        JogoDescoberto.objects.filter(slug="sky-kids").update(presets=outros)
        self.rodar()
        self.assertEqual(JogoDescoberto.objects.get(slug="sky-kids").presets, outros)

    def test_nao_cria_se_o_repositorio_ou_o_slug_ja_existem(self):
        JogoDescoberto.objects.filter(slug="aqua-kids").update(slug="aqua-kids-2", titulo="Outro Nome")
        self.rodar()                      # o repositório já está na tabela (com outro slug)
        self.assertEqual(JogoDescoberto.objects.filter(repo="Bochino693/lancha-beta").count(), 1)
        self.assertFalse(JogoDescoberto.objects.filter(slug="aqua-kids").exists())
        JogoDescoberto.objects.filter(slug="aqua-kids-2").update(slug="aqua-kids", repo="Bochino693/outro")
        self.rodar()                      # o slug já é de outro repositório
        self.assertFalse(JogoDescoberto.objects.filter(repo="Bochino693/lancha-beta").exists())


# ---------------------------------------------------------------- a API com um jogo que entrou sozinho

class ApiComJogoDescobertoTests(_ComGitHub):
    semeados = True

    def test_commits_inclui_os_jogos_novos(self):
        dados = self.get("gerador_commits").json()
        self.assertEqual(dados["erros"], {})
        self.assertEqual(dados["commits"]["galaxia-x-windows"], SHA)
        self.assertEqual(dados["commits"]["speed-kids-android"], SHA)
        self.assertEqual(dados["commits"]["strike-kids"], SHA)
        consultados = [url for url, _ in self.github.chamadas if "/info/refs" in url]
        self.assertTrue(any("Bochino693/car-beta.git" in u for u in consultados))
        self.assertEqual(len(consultados), len({v["repo"] for v in gerador_apk.todas_as_variantes()}))

    def test_fonte_de_um_jogo_novo(self):
        r = self.post("gerador_fonte", {"variante": "galaxia-x-windows"})
        self.assertEqual(r.status_code, 200, r.content)
        self.assertEqual(r.json(), {"repo": "Bochino693/beta900", "ref": "main", "sha": SHA, "pasta": "",
                                    "url": f"https://codeload.github.com/Bochino693/beta900/zip/{SHA}"})
        self.assertEqual(self.post("gerador_fonte", {"variante": "galaxia-x-android"}).status_code, 400)

    def test_serial_e_registro_do_que_foi_montado(self):
        r = self.post("gerador_licencas", {"jogo": "sky-kids", "estabelecimento": "Buffet Sintético"})
        self.assertEqual(r.status_code, 201, r.content)
        dados = r.json()
        self.assertEqual((dados["jogo"], dados["jogo_titulo"]), ("sky-kids", "Sky Kids"))
        r = self.post("gerador_apks", {"licenca": dados["id"], "variante": "sky-kids-android",
                                       "commit": SHA, "criptografado": True, "versao_app": "2.1.0"})
        self.assertEqual(r.status_code, 201, r.content)
        self.assertEqual(ApkGerado.objects.get().variante, "sky-kids-android")
        linha = self.get("gerador_licencas", jogo="sky-kids").json()["licencas"][0]
        self.assertEqual((linha["jogo_titulo"], linha["ultima_variante"]), ("Sky Kids", "sky-kids-android"))
        achada = self.get("gerador_licencas_buscar", q=str(dados["numero_maquina"])).json()
        self.assertEqual(achada["jogo_titulo"], "Sky Kids")

    def test_jogo_oculto_sai_do_gerador_mas_o_que_ja_existe_continua(self):
        lic = LicencaMaquina.criar_varias(quantidade=1, jogo_slug="speed-kids")[0]
        jogo = JogoDescoberto.objects.get(slug="speed-kids")
        jogo.oculto = True
        jogo.save()
        self.assertNotIn("speed-kids", self.jogos_da_api())
        self.assertNotIn("speed-kids-android", self.get("gerador_commits").json()["commits"])
        self.assertEqual(self.post("gerador_fonte", {"variante": "speed-kids-android"}).status_code, 400)
        self.assertEqual(self.post("gerador_licencas", {"jogo": "speed-kids", "estabelecimento": "X"}).status_code, 400)
        # a máquina que já tinha serial continua com o nome certo, e o que foi montado ainda se registra
        self.assertEqual(lic.jogo_titulo, "Speed Kids")
        r = self.post("gerador_apks", {"licenca": lic.pk, "variante": "speed-kids-android"})
        self.assertEqual(r.status_code, 201, r.content)
        jogo.oculto = False
        jogo.save()
        self.assertIn("speed-kids", self.jogos_da_api())

    def test_jogo_que_ganhou_ficha_fixa_deixa_de_contar_como_descoberto(self):
        # o dia em que o Galáxia X for escrito em VARIANTES, a linha descoberta não duplica o jogo
        fixa = dict(gerador_apk.VARIANTES[0], id="galaxia-x-pc", jogo="strike-kids", repo="Bochino693/beta900")
        with mock.patch.object(gerador_apk, "VARIANTES", gerador_apk.VARIANTES + [fixa]):
            cache.clear()
            self.assertNotIn("galaxia-x", {j["slug"] for j in gerador_apk.descobertos(incluir_ocultos=True)})
            self.assertIsNone(gerador_apk.variante_por_id("galaxia-x-windows"))

    def test_lista_lembrada_e_esquecida_quando_algo_muda(self):
        gerador_apk.descobertos()       # a primeira vez de todas confere se a tabela existe
        gerador_descoberta.esquecer_lista()
        with self.assertNumQueries(1):
            gerador_apk.descobertos()
            gerador_apk.titulo_do_jogo("galaxia-x")
            gerador_apk.variante_por_id("galaxia-x-windows")
            gerador_apk.jogo_existe("speed-kids")
        JogoDescoberto.objects.get(slug="galaxia-x").delete()
        self.assertFalse(gerador_apk.jogo_existe("galaxia-x"))

    def test_variante_por_id_das_fixas_nao_consulta_o_banco(self):
        with self.assertNumQueries(0):
            self.assertEqual(gerador_apk.variante_por_id("grid-blast")["repo"], "Bochino693/beta700")
            self.assertIsNone(gerador_apk.variante_por_id(""))
            self.assertEqual(gerador_apk.titulo_do_jogo("strike-kids"), "Strike Kids")
            self.assertTrue(gerador_apk.jogo_existe("grid-blast"))


# ---------------------------------------------------------------- a versão do próprio Gerador

def release_com_titulo(titulo):
    dados = json.loads(RELEASE_DO_APP)
    dados["name"] = titulo
    return json.dumps(dados)


@override_settings(GERADOR_GITHUB_DONOS="", GERADOR_GITHUB_TOKEN="tok-secreto", GERADOR_APP_REPO="Bochino693/app-generator")
class VersaoDoAppTests(TestCase):
    """GET /api/v1/gerador/app/ e o "versao_app" do gerador/eu/: por onde o Gerador se atualiza sozinho."""

    def setUp(self):
        cache.clear()
        self.dono = User.objects.create_superuser("dono", "dono@exemplo.invalid", "senha-forte-1")
        self.token = Token.objects.create(user=self.dono)

    def get(self, nome, token=None, **params):
        return self.client.get(reverse(f"api:{nome}"), params or None,
                               HTTP_AUTHORIZATION=f"Token {(token or self.token).key}")

    def passou_meio_minuto(self):
        """Como se a última consulta ao GitHub já tivesse mais de VERSAO_NA_HORA_MIN_S."""
        cache.delete(gerador_apk._CHAVE_VERSAO_RECENTE)

    def test_versao_sai_do_titulo_da_release(self):
        for titulo, versao in (("Gerador Lazer & Sport 2.1.0", "2.1.0"), ("Gerador Lazer & Sport v10.20.3 (estável)", "10.20.3"),
                               ("Gerador Lazer & Sport", ""), ("versão 2.1", ""), ("1.2.3.4", ""), (None, "")):
            self.assertEqual(gerador_apk.versao_da_release({"name": titulo}), versao, titulo)
        self.assertEqual(gerador_apk.versao_da_release("não é dicionário"), "")

    def test_app_entrega_versao_tamanho_sha256_e_link_temporario(self):
        chamadas = []
        with mock.patch(GITHUB, side_effect=github_com_o_app(chamadas, release_com_titulo("Gerador Lazer & Sport 2.1.0"))):
            r = self.get("gerador_app")
        self.assertEqual(r.status_code, 200, r.content)
        self.assertEqual(r.json(), {
            "versao": "2.1.0", "arquivo": "GeradorLazerSport.exe", "tamanho": 16686429,
            "sha256": "ab" * 32, "url": LINK_TEMPORARIO, "publicado_em": "2026-12-04T17:45:40Z",
        })
        self.assertEqual(r["Cache-Control"], "no-store")
        self.assertNotIn("tok-secreto", r.content.decode())
        self.assertTrue(chamadas[1][0].endswith("/releases/assets/101"), "é o .exe que o Gerador baixa")

    def test_release_sem_versao_no_titulo_responde_versao_vazia(self):
        with mock.patch(GITHUB, side_effect=github_com_o_app()):
            dados = self.get("gerador_app").json()
        self.assertEqual(dados["versao"], "")
        self.assertEqual(dados["url"], LINK_TEMPORARIO)

    def test_digest_torto_vira_sha256_vazio(self):
        release = json.loads(release_com_titulo("Gerador Lazer & Sport 2.1.0"))
        release["assets"][0]["digest"] = "sha256:curto"
        with mock.patch(GITHUB, side_effect=github_com_o_app(release=json.dumps(release))):
            self.assertEqual(self.get("gerador_app").json()["sha256"], "")

    def test_github_com_problema_responde_502_com_o_motivo(self):
        with mock.patch(GITHUB, return_value=_Resp(404)):
            r = self.get("gerador_app")
        self.assertEqual(r.status_code, 502)
        self.assertIn("GERADOR_GITHUB_TOKEN", r.json()["detail"])
        with mock.patch(GITHUB, return_value=_Resp(403, headers={"x-ratelimit-remaining": "0"})):
            self.assertIn("limitou as consultas", self.get("gerador_app").json()["detail"])
        with mock.patch(GITHUB, side_effect=requests.ConnectionError("caiu")):
            self.assertEqual(self.get("gerador_app").status_code, 502)

    def test_so_o_superusuario(self):
        func = User.objects.create_user("func", "f@exemplo.invalid", "senha-forte-2")
        with mock.patch(GITHUB, side_effect=AssertionError("nem era para chamar o GitHub")):
            self.assertEqual(self.get("gerador_app", token=Token.objects.create(user=func)).status_code, 403)
            self.assertIn(self.client.get(reverse("api:gerador_app")).status_code, (401, 403))

    def test_eu_traz_a_versao_publicada_e_lembra_por_dois_minutos(self):
        chamadas = []
        with mock.patch(GITHUB, side_effect=github_com_o_app(chamadas, release_com_titulo("Gerador Lazer & Sport 2.1.0"))):
            primeira = self.get("gerador_eu").json()
            segunda = self.get("gerador_eu").json()
        self.assertEqual(primeira["versao_app"], "2.1.0")
        self.assertEqual(segunda["versao_app"], "2.1.0")
        self.assertEqual(len(chamadas), 1, "uma consulta só (a release); o link do arquivo não é pedido aqui")
        self.assertIn("/releases/tags/app", chamadas[0][0])
        self.assertEqual(primeira["versao_minima_app"], gerador_views.VERSAO_MINIMA_APP)
        # a 2.1.1 é a do motor blindado (LEIA-ME 178): a 2.1.0 não é mais aceita
        self.assertEqual(gerador_views.VERSAO_MINIMA_APP, "2.1.1")
        # eram dez minutos; o Gerador até a 2.1.2 não sabe pedir "na hora" e dependia só disto
        self.assertEqual(gerador_apk.LEMBRAR_VERSAO_S, 2 * 60)

    def test_conferir_agora_pergunta_de_novo_ao_github(self):
        """O defeito de 17/12: a 2.1.2 saiu e o "Conferir agora" ouviu a 2.1.1 que o site lembrava."""
        chamadas = []
        with mock.patch(GITHUB, side_effect=github_com_o_app(chamadas, release_com_titulo("Gerador Lazer & Sport 2.1.1"))):
            self.assertEqual(self.get("gerador_eu").json()["versao_app"], "2.1.1")
        self.passou_meio_minuto()
        with mock.patch(GITHUB, side_effect=github_com_o_app(chamadas, release_com_titulo("Gerador Lazer & Sport 2.1.2"))):
            # sem pedir "na hora" (o login, o vigia, o Gerador antigo), vale o que o site lembra
            self.assertEqual(self.get("gerador_eu").json()["versao_app"], "2.1.1")
            self.assertEqual(len(chamadas), 1)
            # o botão "Conferir agora"
            r = self.get("gerador_eu", atualizar="1")
            self.assertEqual(r.status_code, 200, r.content)
            self.assertEqual(r.json()["versao_app"], "2.1.2")
            self.assertEqual(len(chamadas), 2)
            self.assertIn("/releases/tags/app", chamadas[1][0])
            # e a resposta nova fica lembrada para todo mundo
            self.assertEqual(self.get("gerador_eu").json()["versao_app"], "2.1.2")
        self.assertEqual(len(chamadas), 2)

    def test_conferir_agora_em_seguida_nao_gasta_outra_consulta(self):
        chamadas = []
        with mock.patch(GITHUB, side_effect=github_com_o_app(chamadas, release_com_titulo("Gerador Lazer & Sport 2.1.2"))):
            for _ in range(5):                                   # consultou agora mesmo: ainda é "agora"
                self.assertEqual(self.get("gerador_eu", atualizar="1").json()["versao_app"], "2.1.2")
            self.assertEqual(len(chamadas), 1)
            self.passou_meio_minuto()
            self.assertEqual(self.get("gerador_eu", atualizar="1").json()["versao_app"], "2.1.2")
            self.assertEqual(len(chamadas), 2)
            for _ in range(5):
                self.get("gerador_eu", atualizar="1")
        self.assertEqual(len(chamadas), 2, "clicar sem parar não gasta a cota de consultas do servidor")

    def test_conferir_agora_com_o_github_fora_nao_derruba_e_nao_inventa(self):
        with mock.patch(GITHUB, side_effect=github_com_o_app(release=release_com_titulo("Gerador Lazer & Sport 2.1.2"))):
            self.assertEqual(self.get("gerador_eu").json()["versao_app"], "2.1.2")
        self.passou_meio_minuto()
        chamadas = []

        def fora_do_ar(url, **_):
            chamadas.append(url)
            raise requests.ConnectionError("caiu")

        with mock.patch(GITHUB, side_effect=fora_do_ar):
            r = self.get("gerador_eu", atualizar="1")
            self.assertEqual(r.status_code, 200)
            # não deu para conferir AGORA: não repete a versão antiga como se fosse a de agora
            self.assertEqual(r.json()["versao_app"], "")
            self.get("gerador_eu", atualizar="1")
        self.assertEqual(len(chamadas), 1, "a falha também é lembrada: o botão não fica martelando o GitHub")

    def test_so_o_valor_1_pede_na_hora(self):
        with mock.patch(GITHUB, side_effect=github_com_o_app(release=release_com_titulo("Gerador Lazer & Sport 2.1.1"))):
            self.get("gerador_eu")
        self.passou_meio_minuto()
        with mock.patch(GITHUB, side_effect=AssertionError("não era para perguntar de novo")):
            for valor in ("0", "", "sim", "true"):
                self.assertEqual(self.get("gerador_eu", atualizar=valor).json()["versao_app"], "2.1.1", valor)

    def test_pedir_o_app_tambem_conta_como_consulta_de_agora(self):
        chamadas = []
        with mock.patch(GITHUB, side_effect=github_com_o_app(chamadas, release_com_titulo("Gerador Lazer & Sport 2.1.2"))):
            self.assertEqual(self.get("gerador_app").json()["versao"], "2.1.2")
            antes = len(chamadas)
            self.assertEqual(self.get("gerador_eu", atualizar="1").json()["versao_app"], "2.1.2")
        self.assertEqual(len(chamadas), antes)

    def test_eu_nao_depende_do_github(self):
        chamadas = []

        def fora_do_ar(url, **_):
            chamadas.append(url)
            raise requests.ConnectionError("caiu")

        with mock.patch(GITHUB, side_effect=fora_do_ar):
            r = self.get("gerador_eu")
            self.assertEqual(r.status_code, 200)
            self.assertEqual(r.json()["versao_app"], "")
            self.assertEqual(self.get("gerador_eu").json()["versao_app"], "")
        self.assertEqual(len(chamadas), 1, "a falha também é lembrada por um tempo: o login não fica lento")
        self.assertTrue(r.json()["superusuario"])

    def test_pedir_o_app_atualiza_a_versao_lembrada(self):
        with mock.patch(GITHUB, side_effect=github_com_o_app()):
            self.assertEqual(self.get("gerador_eu").json()["versao_app"], "")
        with mock.patch(GITHUB, side_effect=github_com_o_app(release=release_com_titulo("Gerador Lazer & Sport 2.2.0"))):
            self.assertEqual(self.get("gerador_app").json()["versao"], "2.2.0")
        with mock.patch(GITHUB, side_effect=AssertionError("a versão já está lembrada")):
            self.assertEqual(self.get("gerador_eu").json()["versao_app"], "2.2.0")

    @override_settings(GERADOR_APP_REPO="")
    def test_sem_repositorio_configurado_a_versao_fica_vazia_sem_chamar_o_github(self):
        with mock.patch(GITHUB, side_effect=AssertionError("não era para chamar")):
            self.assertEqual(self.get("gerador_eu").json()["versao_app"], "")
            self.assertEqual(self.get("gerador_app").status_code, 502)
