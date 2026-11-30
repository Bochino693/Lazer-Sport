"""Baixa e publica os jogos livres da curadoria (core/jogos_livres.py; LEIA-ME-V10, seção 157).

    python manage.py importar_jogos_livres            # todos
    python manage.py importar_jogos_livres hextris    # só um
    python manage.py importar_jogos_livres --de /pasta/com/os/clones   # sem rede (as pastas já baixadas)

Idempotente: o jogo que já está na versão (o commit) fixada não é baixado de novo.
Cada repositório é baixado do endereço OFICIAL do autor, no commit fixado, numa
pasta temporária própria; nada dele é executado (só lido e copiado). A licença é
conferida no arquivo do próprio repositório antes de publicar.
"""

from __future__ import annotations

import os
import subprocess
import tempfile
from pathlib import Path

from django.core.management.base import BaseCommand, CommandError


class Command(BaseCommand):
    help = "Baixa das fontes oficiais e publica os jogos livres da curadoria (seção 157)."

    def add_arguments(self, parser):
        parser.add_argument("slugs", nargs="*")
        parser.add_argument("--de", default="", help="Uma pasta com os repositórios já baixados (um por pasta, com o nome do repositório).")
        parser.add_argument("--forcar", action="store_true", help="Publica de novo mesmo na mesma versão.")

    def handle(self, *args, **opcoes):
        from core import jogos_livres

        escolhidos = [j for j in jogos_livres.CATALOGO if not opcoes["slugs"] or j["slug"] in opcoes["slugs"]]
        if not escolhidos:
            raise CommandError("Nenhum jogo com esse nome na curadoria.")
        feitos = 0
        for jogo in escolhidos:
            try:
                situacao = self.importar(jogo, opcoes["de"], opcoes["forcar"])
            except CommandError as erro:
                self.stderr.write(f"{jogo['slug']}: {erro}")
                continue
            feitos += 1
            self.stdout.write(f"{jogo['slug']}: {situacao}")
        self.stdout.write(f"Pronto: {feitos} de {len(escolhidos)} jogo(s).")

    def importar(self, dados, pasta_pronta, forcar):
        from core import jogos_livres
        from core.models import JogoCadastrado

        atual = JogoCadastrado.objects.filter(slug=dados["slug"]).first()
        if atual and atual.fonte_commit == dados["commit"] and atual.web_versao and not forcar:
            return "já está na versão fixada"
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
                raise CommandError("a licença do repositório não confere com a da curadoria: NÃO publicado")
            arquivos = _ler(raiz)
        return jogos_livres.publicar(dados, arquivos)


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


def _ler(raiz: Path):
    """Os arquivos de jogo de navegador da pasta (os mesmos tipos e tetos dos APKs; sem .git)."""
    from core import jogos_web

    arquivos, total = [], 0
    for caminho in sorted(raiz.rglob("*")):
        relativo = caminho.relative_to(raiz).as_posix()
        if relativo.startswith(".git") or "/." in "/" + relativo or not caminho.is_file() or caminho.is_symlink():
            continue
        if caminho.suffix.lower() not in jogos_web.TIPOS:
            continue
        tamanho = caminho.stat().st_size
        if tamanho > jogos_web.ARQUIVO_MAXIMO:
            continue
        total += tamanho
        if total > jogos_web.TOTAL_MAXIMO or len(arquivos) >= jogos_web.ARQUIVOS_MAXIMO:
            raise CommandError("o jogo passa do tamanho que o site guarda")
        arquivos.append((relativo, caminho.read_bytes()))
    return arquivos
