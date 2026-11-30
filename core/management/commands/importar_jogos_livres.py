"""Copia os jogos livres das fontes oficiais para a pasta do repositório (core/jogos_livres.py; LEIA-ME-V10, seção 163).

    python manage.py importar_jogos_livres            # todos
    python manage.py importar_jogos_livres hextris    # só um
    python manage.py importar_jogos_livres --de /pasta/com/os/clones   # sem rede (as pastas já baixadas)
    python manage.py importar_jogos_livres --so-banco  # não baixa: só confere o banco local com a pasta

Roda no computador de quem programa, NÃO no Render: grava `jogos_livres/<slug>/`
e o `jogos_livres/manifesto.json`, que vão para o repositório num commit. No ar,
os jogos entram sozinhos (a migração de dados e a subida do servidor).

Cada repositório é baixado do endereço OFICIAL do autor, só no commit fixado,
numa pasta temporária própria; nada dele é executado (só lido e copiado). A
licença é conferida no arquivo do próprio repositório antes de copiar. No fim,
o banco local recebe os jogos (cadastra o que falta, atualiza a versão e a capa).
"""

from __future__ import annotations

import os
import subprocess
import tempfile
from pathlib import Path

from django.core.management.base import BaseCommand, CommandError


class Command(BaseCommand):
    help = "Copia os jogos livres das fontes oficiais para a pasta do repositório e confere o banco (seção 163)."

    def add_arguments(self, parser):
        parser.add_argument("slugs", nargs="*")
        parser.add_argument("--de", default="", help="Uma pasta com os repositórios já baixados (um por pasta, com o nome do repositório).")
        parser.add_argument("--pasta", default="", help="Onde gravar os jogos (o padrão é jogos_livres/ do repositório).")
        parser.add_argument("--so-banco", action="store_true", help="Não copia nada: só confere o banco com a pasta.")

    def handle(self, *args, **opcoes):
        from core import jogos_livres
        from core.models import JogoCadastrado

        pasta = Path(opcoes["pasta"]) if opcoes["pasta"] else jogos_livres.PASTA
        escolhidos = [j for j in jogos_livres.CATALOGO if not opcoes["slugs"] or j["slug"] in opcoes["slugs"]]
        if not escolhidos:
            raise CommandError("Nenhum jogo com esse nome na curadoria.")
        if not opcoes["so_banco"]:
            feitos = 0
            for jogo in escolhidos:
                try:
                    quantos, tamanho = self.copiar(jogo, opcoes["de"], pasta)
                except (CommandError, ValueError) as erro:
                    self.stderr.write(f"{jogo['slug']}: {erro}")
                    continue
                feitos += 1
                self.stdout.write(f"{jogo['slug']}: {quantos} arquivos, {tamanho // 1024} KB")
            jogos_livres.atualizar_manifesto(pasta)
            self.stdout.write(f"Pasta: {feitos} de {len(escolhidos)} jogo(s) em {pasta}.")
        for linha in jogos_livres.garantir(JogoCadastrado, slugs=[j["slug"] for j in escolhidos], criar=True, pasta=pasta):
            self.stdout.write(f"Banco: {linha}")

    def copiar(self, dados, pasta_pronta, pasta):
        from core import jogos_livres

        with tempfile.TemporaryDirectory(prefix="jogo-livre-") as temporaria:
            nome_repo = dados["repo"].rstrip("/").rsplit("/", 1)[-1]
            if pasta_pronta:
                raiz = Path(pasta_pronta) / nome_repo
                if not raiz.is_dir():
                    raise CommandError(f"não achei {raiz}")
                commit = _git(["rev-parse", "HEAD"], raiz).strip()
                if commit != dados["commit"]:
                    raise CommandError(f"a pasta está no commit {commit[:12]}, a curadoria fixa {dados['commit'][:12]}")
            else:
                raiz = Path(temporaria) / nome_repo
                _baixar(dados["repo"], dados["commit"], raiz)
            licenca = raiz / dados["arquivo_licenca"]
            if not licenca.is_file() or dados["marca_licenca"] not in licenca.read_text(encoding="utf-8", errors="replace"):
                raise CommandError("a licença do repositório não confere com a da curadoria: NÃO copiado")
            return jogos_livres.escrever_na_pasta(dados, raiz, pasta)


def _git(argumentos, pasta):
    resultado = subprocess.run(["git", *argumentos], cwd=pasta, capture_output=True, text=True, timeout=300,
                               env={**os.environ, "GIT_TERMINAL_PROMPT": "0"})
    if resultado.returncode:
        raise CommandError(f"git {argumentos[0]} falhou: {resultado.stderr.strip()[:200]}")
    return resultado.stdout


def _baixar(repo, commit, destino):
    """Só o commit fixado, sem histórico (git init + fetch do commit + checkout)."""
    destino.mkdir(parents=True)
    _git(["init", "-q"], destino)
    _git(["remote", "add", "origin", repo], destino)
    _git(["fetch", "-q", "--depth", "1", "origin", commit], destino)
    _git(["checkout", "-q", "FETCH_HEAD"], destino)
