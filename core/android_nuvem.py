"""O ANDROID NA NUVEM: APK nativo jogado no navegador, até no iPhone (LEIA-ME-V10, seção 162).

APK nativo não roda no navegador. Ele roda num Android de verdade (redroid:
Android em contêiner) numa MÁQUINA À PARTE (ferramentas/android-nuvem/), e a
tela vai para o navegador por WebRTC (WHEP), que o Safari do iPhone toca; os
toques, as teclas e o controle voltam por um canal de dados.

QUEM FALA COM QUEM
  * Só o SITE fala com a API do serviço (endereço no painel, token na variável
    de ambiente ANDROID_NUVEM_TOKEN -- nunca no banco nem no repositório; o
    firewall da máquina só deixa o servidor do site chegar na API).
  * O NAVEGADOR só fala com a "ponte" de imagem do serviço com uma CHAVE CURTA
    assinada pelo site (HMAC, 2 minutos para conectar) e presa à sessão daquela
    conta: sem o site autorizar, não há imagem nem controle.

A SESSÃO (presa à conta)
  * Pedir: fila se as vagas (`sessoes_max`) estão ocupadas ("você é o 3º");
    vaga livre: o site pede ao serviço para abrir o jogo e devolve a imagem.
  * Tempo máximo por sessão (`minutos_max`); a página pergunta a cada poucos
    segundos -- quem fecha a página sai da fila / encerra (o app é limpo para
    o próximo jogador). Uma sessão por conta.
  * Os presentes e as fichas valem: a página do jogo pulsa como as outras, e
    o jogo por ficha só abre sessão com o passe valendo (core/fichas.py).
"""

from __future__ import annotations

import base64
import datetime as dt
import hashlib
import hmac
import os
import secrets
import time

from django.conf import settings
from django.core.cache import cache
from django.db import transaction
from django.utils import timezone

CACHE_CONFIG = "ls:android:config"
#: A chave curta que o navegador leva à ponte: vale para conectar por este tempo.
VALIDADE_DA_CHAVE = 120
#: Quem não pergunta há este tempo saiu (fecha a página, cai a internet).
SUMIU_DA_FILA = 45
SUMIU_DO_JOGO = 90
TIMEOUT = (3, 25)


class ErroAndroid(Exception):
    def __init__(self, texto, codigo="erro"):
        super().__init__(texto)
        self.texto = texto
        self.codigo = codigo


# ------------------------------------------------------------------ a configuração

def config():
    from .models import ConfigAndroidNuvem

    cfg = cache.get(CACHE_CONFIG)
    if cfg is None:
        cfg = ConfigAndroidNuvem.objects.filter(pk=1).first() or ConfigAndroidNuvem(pk=1)
        cache.set(CACHE_CONFIG, cfg, 60)
    return cfg


def limpar_config():
    cache.delete(CACHE_CONFIG)


def token_da_api() -> str:
    return (os.environ.get("ANDROID_NUVEM_TOKEN") or getattr(settings, "ANDROID_NUVEM_TOKEN", "") or "").strip()


def ativo(cfg=None) -> bool:
    cfg = cfg or config()
    return bool(cfg.ligado and cfg.endereco and token_da_api())


# ------------------------------------------------------------------ a chave curta do navegador

def _segredo() -> bytes:
    """A chave de assinar: derivada do token da API (a ponte faz a mesma conta)."""
    return hmac.new(token_da_api().encode(), b"lazer-sport:jogar", hashlib.sha256).digest()


def chave_de_jogar(remoto: str, agora: float | None = None, validade: int = VALIDADE_DA_CHAVE) -> str:
    """"<expira>.<assinatura>": a ponte confere com o mesmo segredo, a sessão e o relógio."""
    expira = int((agora or time.time()) + validade)
    assinatura = hmac.new(_segredo(), f"{remoto}.{expira}".encode(), hashlib.sha256).digest()
    return f"{expira}.{base64.urlsafe_b64encode(assinatura).decode().rstrip('=')}"


def chave_vale(remoto: str, chave: str, agora: float | None = None) -> bool:
    """O que a ponte faz (o espelho fica aqui para os testes e para a documentação)."""
    try:
        expira, assinatura = chave.split(".", 1)
        expira = int(expira)
    except (ValueError, AttributeError):
        return False
    if (agora or time.time()) > expira:
        return False
    certa = base64.urlsafe_b64encode(hmac.new(_segredo(), f"{remoto}.{expira}".encode(), hashlib.sha256).digest()).decode().rstrip("=")
    return hmac.compare_digest(certa, assinatura)


# ------------------------------------------------------------------ a API do serviço (só o site chama)

class Cliente:
    """A API pequena da máquina Android (ferramentas/android-nuvem/ponte/app.py)."""

    def __init__(self, cfg=None):
        cfg = cfg or config()
        self.base = (cfg.endereco or "").rstrip("/")

    def _pedir(self, metodo, caminho, **kw):
        import requests

        try:
            r = requests.request(metodo, self.base + caminho, headers={"Authorization": f"Bearer {token_da_api()}"},
                                 timeout=TIMEOUT, **kw)
        except requests.RequestException as erro:
            raise ErroAndroid("O serviço Android não respondeu. Tente de novo em instantes.", "fora") from erro
        if r.status_code == 401:
            raise ErroAndroid("O serviço Android recusou o token (confira ANDROID_NUVEM_TOKEN).", "token")
        if r.status_code == 409:
            raise ErroAndroid("O serviço Android está cheio agora.", "cheio")
        if r.status_code >= 400:
            raise ErroAndroid(f"O serviço Android respondeu {r.status_code}.", "erro")
        return r.json() if r.content else {}

    def saude(self) -> dict:
        return self._pedir("GET", "/saude")

    def instalar(self, nome: str, conteudo: bytes) -> str:
        d = self._pedir("POST", "/apps", files={"apk": (nome or "jogo.apk", conteudo, "application/vnd.android.package-archive")})
        pacote = str(d.get("pacote") or "")
        if not pacote:
            raise ErroAndroid("O serviço não disse o pacote do APK instalado.", "erro")
        return pacote

    def abrir(self, pacote: str, conta: str, minutos: int) -> dict:
        return self._pedir("POST", "/sessoes", json={"pacote": pacote, "conta": conta, "minutos": minutos})

    def encerrar(self, remoto: str) -> None:
        self._pedir("DELETE", f"/sessoes/{remoto}")


def cliente(cfg=None) -> Cliente:
    return Cliente(cfg)


# ------------------------------------------------------------------ as sessões

def _conta(usuario) -> str:
    """O nome da conta que vai ao serviço: um número sem dado pessoal (o serviço não precisa saber quem é)."""
    return hmac.new(_segredo(), f"conta:{usuario.pk}".encode(), hashlib.sha256).hexdigest()[:16]


def _encerrar(sessao, motivo, agora):
    from .models import SessaoAndroid

    remoto = sessao.remoto
    sessao.estado = SessaoAndroid.Estado.ENCERRADA
    sessao.encerrada = agora
    sessao.motivo = motivo[:40]
    sessao.save(update_fields=["estado", "encerrada", "motivo"])
    if remoto:
        try:
            cliente().encerrar(remoto)  # o serviço fecha o jogo e limpa o app para o próximo jogador
        except ErroAndroid:
            pass


def arrumar(agora=None):
    """Fecha o que venceu ou sumiu e dá as vagas livres para a fila, na ordem."""
    from .models import ConfigAndroidNuvem, SessaoAndroid

    agora = agora or timezone.now()
    cfg = config()
    with transaction.atomic():
        ConfigAndroidNuvem.objects.select_for_update().filter(pk=1).first()  # um de cada vez
        abertas = list(SessaoAndroid.objects.select_for_update().filter(estado__in=["fila", "ativa"]).select_related("jogo"))
        for s in abertas:
            if s.estado == "ativa" and s.expira and agora >= s.expira:
                _encerrar(s, "tempo", agora)
            elif s.estado == "ativa" and (s.visto or s.ativada) and agora - (s.visto or s.ativada) > dt.timedelta(seconds=SUMIU_DO_JOGO):
                _encerrar(s, "saiu", agora)
            elif s.estado == "fila" and agora - (s.visto or s.criada) > dt.timedelta(seconds=SUMIU_DA_FILA):
                _encerrar(s, "saiu da fila", agora)
        ativas = sum(1 for s in abertas if s.estado == "ativa")
        for s in [s for s in abertas if s.estado == "fila"]:
            if ativas >= max(0, cfg.sessoes_max):
                break
            try:
                d = cliente(cfg).abrir(s.jogo.android_pacote, _conta(s.usuario), cfg.minutos_max)
            except ErroAndroid as erro:
                if erro.codigo == "cheio":
                    break
                s.motivo = erro.codigo
                s.save(update_fields=["motivo"])
                break
            s.estado = SessaoAndroid.Estado.ATIVA
            s.remoto = str(d.get("id") or "")[:80]
            s.whep = str(d.get("whep") or "")[:300]
            s.ativada = agora
            s.visto = agora
            s.expira = agora + dt.timedelta(minutes=cfg.minutos_max)
            s.motivo = ""
            s.save(update_fields=["estado", "remoto", "whep", "ativada", "visto", "expira", "motivo"])
            ativas += 1


def pedir(usuario, jogo, agora=None):
    """A conta quer jogar: a sessão dela (a mesma, se já pediu este jogo), na fila ou já jogando."""
    from . import fichas
    from .models import SessaoAndroid

    if not getattr(usuario, "is_authenticated", False):
        raise ErroAndroid("Entre na sua conta para jogar no Android na nuvem.", "entrar")
    if not ativo():
        raise ErroAndroid("O Android na nuvem está desligado agora.", "desligado")
    if not jogo.android_pacote:
        raise ErroAndroid("Este jogo não está no Android na nuvem.", "jogo")
    if fichas.da(jogo.slug) and not fichas.conta_tem_passe(usuario, jogo.slug):
        raise ErroAndroid("Use uma ficha para jogar este jogo.", "ficha")
    agora = agora or timezone.now()
    with transaction.atomic():
        abertas = list(SessaoAndroid.objects.select_for_update().filter(usuario=usuario, estado__in=["fila", "ativa"]))
        mesma = next((s for s in abertas if s.jogo_id == jogo.pk), None)
        for s in abertas:
            if s is not mesma:
                _encerrar(s, "outro jogo", agora)  # uma sessão por conta
        if mesma is None:
            mesma = SessaoAndroid.objects.create(usuario=usuario, jogo=jogo, token=secrets.token_urlsafe(32), visto=agora)
    arrumar(agora)
    mesma.refresh_from_db()
    return mesma


def situacao(sessao, agora=None, tocar=True) -> dict:
    from .models import SessaoAndroid

    agora = agora or timezone.now()
    if tocar and sessao.estado in ("fila", "ativa"):
        SessaoAndroid.objects.filter(pk=sessao.pk).update(visto=agora)
        arrumar(agora)
        sessao.refresh_from_db()
    dados = {"ok": True, "estado": sessao.estado, "token": sessao.token, "motivo": sessao.motivo}
    if sessao.estado == "fila":
        dados["posicao"] = SessaoAndroid.objects.filter(estado="fila", criada__lte=sessao.criada, pk__lte=sessao.pk).count()
    elif sessao.estado == "ativa":
        dados["restante"] = max(0, int((sessao.expira - agora).total_seconds())) if sessao.expira else 0
        dados["whep"] = sessao.whep
        dados["chave"] = chave_de_jogar(sessao.remoto)
    return dados


def encerrar(sessao, motivo="saiu", agora=None):
    if sessao.estado != "encerrada":
        _encerrar(sessao, motivo, agora or timezone.now())
    arrumar(agora)
