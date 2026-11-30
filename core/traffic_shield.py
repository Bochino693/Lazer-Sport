"""Proteção WSGI de custo constante contra saturação da instância.

Roda antes do Django: probes de WordPress/PHP e filtros legados não abrem
sessão, conexão com PostgreSQL, templates nem context processors. Também
limita a concorrência pública, reservando threads para o painel interno e
para o health check.
"""

from __future__ import annotations

import os
import re
import threading
import time
from collections import defaultdict, deque


_PROBE_RE = re.compile(
    r"(?:\.php(?:/|$)|/(?:wp-admin|wp-content|wp-includes|cgi-bin)(?:/|$)|"
    r"/(?:\.env|\.git|vendor/phpunit|xmlrpc\.php)(?:/|$))",
    re.IGNORECASE,
)
_BOT_MARKERS = (
    "bot", "crawler", "spider", "meta-externalagent", "facebookexternalhit",
    "bytespider", "semrush", "ahrefs", "mj12bot",
)
_PUBLIC_EXPENSIVE = ("/brinquedos/", "/loja/", "/produto-tag/")

# O que o WhiteNoise (ou o `media_serve`) responde em ~1 ms, sem banco,
# sem sessão e sem template, não ocupa vaga pública. Um navegador pede de
# 10 a 20 estáticos por página; no teste de carga (docs/TESTE_DE_CARGA.md)
# 13 % dos cortes do escudo eram em CSS, e cada CSS cortado é uma página
# que abre sem estilo. As sondas (`_PROBE_RE`) continuam barradas antes.
# /midia/banco/ (as fotos guardadas no banco, seção 130) também: a foto que já
# está no disco sai em ~1 ms, e a leitura do banco e a redução da foto têm a
# própria fila curta (core/arquivos_no_banco.py, seção 132). Antes, cada foto
# da home disputava as 4 vagas públicas com as páginas: com 70 fotos, a página
# seguinte esperava ou voltava 503, e a foto cortada não aparecia.
_LIGHT_PREFIXES = ("/static/", "/media/", "/midia/")
# Os arquivos de um jogo web guardado pelo site (seção 156): o jogo pede dezenas
# de .js/.png de uma vez; disputando as vagas públicas, metade voltava 503 e o
# jogo não abria ("Grid is not defined" no 2048, medido no Chromium).
_JOGO_WEB_RE = re.compile(r"^/jogos/[a-z0-9-]+/(?:web|rom)/")  # e a ROM livre (seção 165)
_LIGHT_PATHS = frozenset({
    "/favicon.ico", "/robots.txt", "/manifest.webmanifest", "/sw.js",
})


def _integer(name: str, default: int, minimum: int) -> int:
    try:
        return max(minimum, int(os.getenv(name, str(default))))
    except (TypeError, ValueError):
        return default


class TrafficShieldWSGI:
    """Rejeita lixo e impede tráfego público de tomar a instância inteira."""

    def __init__(self, application):
        self.application = application
        # Com WEB_THREADS=8, quatro requisições públicas podem consultar o
        # catálogo; as demais threads continuam disponíveis ao painel.
        self.public_slots = threading.BoundedSemaphore(
            _integer("PUBLIC_CONCURRENCY", 4, 1)
        )
        self.bot_limit = _integer("BOT_REQUESTS_PER_MINUTE", 24, 4)
        self._bot_hits = defaultdict(deque)
        self._bot_lock = threading.Lock()

    def __call__(self, environ, start_response):
        path = (environ.get("PATH_INFO") or "/")[:2048]
        query = (environ.get("QUERY_STRING") or "")[:8192]

        if _PROBE_RE.search(path):
            return self._plain(start_response, "404 Not Found", b"not found")

        # filter_cat pertence ao WordPress antigo. Redirecionar fazia o bot
        # seguir para /brinquedos/ e pagar a página pesada; 410 encerra a
        # cadeia e ensina o crawler a retirar a URL do índice.
        # Busca direta, limitada aos 8 KiB já cortados acima. Não usamos
        # parse_qs: uma query criada para conter milhares de campos não deve
        # gastar CPU nem conseguir levantar ValueError no próprio escudo.
        if re.search(r"(?:^|&)filter_cat(?:=|&|$)", query, re.IGNORECASE):
            return self._plain(
                start_response,
                "410 Gone",
                b"legacy filter removed",
                (("X-Robots-Tag", "noindex, nofollow"),),
            )

        host = (environ.get("HTTP_HOST") or "").split(":", 1)[0].lower()
        internal = host.startswith("interno.")
        user_agent = (environ.get("HTTP_USER_AGENT") or "").lower()

        if (not internal and path.startswith(_PUBLIC_EXPENSIVE)
                and any(marker in user_agent for marker in _BOT_MARKERS)
                and not self._bot_allowed(environ, user_agent)):
            return self._plain(
                start_response,
                "429 Too Many Requests",
                b"rate limited",
                (("Retry-After", "60"), ("X-Robots-Tag", "noindex")),
            )

        # O painel não disputa esta reserva com o catálogo público, e os
        # estáticos passam direto: a vaga existe para quem espera o banco.
        needs_slot = not internal and not self._is_light(path)
        if needs_slot and not self.public_slots.acquire(blocking=False):
            return self._plain(
                start_response,
                "503 Service Unavailable",
                b"busy, retry shortly",
                (("Retry-After", "2"),),
            )
        try:
            return self.application(environ, start_response)
        finally:
            if needs_slot:
                self.public_slots.release()

    @staticmethod
    def _is_light(path: str) -> bool:
        """Arquivo estático ou de manifesto: resposta de custo constante."""
        return path.startswith(_LIGHT_PREFIXES) or path in _LIGHT_PATHS or bool(_JOGO_WEB_RE.match(path))

    def _bot_allowed(self, environ, user_agent: str) -> bool:
        forwarded = (environ.get("HTTP_X_FORWARDED_FOR") or "").split(",", 1)[0].strip()
        address = forwarded or environ.get("REMOTE_ADDR") or "unknown"
        family = next((m for m in _BOT_MARKERS if m in user_agent), "bot")
        key = (address[:64], family)
        now = time.monotonic()
        cutoff = now - 60.0
        with self._bot_lock:
            hits = self._bot_hits[key]
            while hits and hits[0] < cutoff:
                hits.popleft()
            if len(hits) >= self.bot_limit:
                return False
            hits.append(now)
            # Impede IPs forjados de fazerem o próprio limitador crescer
            # sem limite. Perder histórico é seguro: no pior caso o bot
            # recebe uma janela nova.
            if len(self._bot_hits) > 2048:
                self._bot_hits.clear()
            return True

    @staticmethod
    def _plain(start_response, status, body, extra=()):
        headers = [
            ("Content-Type", "text/plain; charset=utf-8"),
            ("Content-Length", str(len(body))),
            ("Cache-Control", "no-store"),
        ]
        headers.extend(extra)
        start_response(status, headers)
        return [body]
