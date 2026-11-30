"""A PONTE DO ANDROID NA NUVEM DA LAZER & SPORT (LEIA-ME-V10, seção 162; README.md ao lado).

Dois lados:

* A API (só o SITE chama; "Authorization: Bearer <ANDROID_NUVEM_TOKEN>", e, se
  SITE_IPS estiver preenchido, só desses IPs):
    GET    /saude              -> {"android": "ok", "total": 2, "livres": 1}
    POST   /apps   (apk)       -> instala em todos os Android; {"pacote": "com.exemplo.jogo"}
    POST   /sessoes {pacote, conta, minutos} -> {"id", "whep"}   (409: nenhum Android livre)
    DELETE /sessoes/<id>       -> fecha o jogo e LIMPA o app (pm clear) para o próximo jogador
* A IMAGEM (o navegador chama, com a CHAVE CURTA que o site assinou):
    POST   /jogar/<id>/whep    (SDP de oferta; "Authorization: Bearer <expira>.<assinatura>")
       -> SDP de resposta (WHEP). Vídeo H.264 e som do Android pelo WebRTC; o canal de
          dados "entrada" traz os toques e as teclas, que viram mensagens de controle do scrcpy.

A chave curta: HMAC-SHA256 com o segredo HMAC(token, "lazer-sport:jogar"), sobre
"<id>.<expira>" -- a mesma conta de core/android_nuvem.py no site. Vale 2 minutos para
conectar; depois a conexão segue até a sessão acabar.

ESCRITO PARA o scrcpy-server 3.x (o protocolo do servidor: socket de vídeo, de som e de
controle, nesta ordem). NÃO TESTADO de ponta a ponta nesta máquina (sem Docker, KVM nem
binder): confira com um Android de verdade antes de ligar no painel.
"""

import asyncio
import base64
import fractions
import hashlib
import hmac
import ipaddress
import json
import os
import secrets
import socket
import struct
import subprocess
import tempfile
import threading
import time

import av
import numpy
from aiohttp import web
from aiortc import RTCConfiguration, RTCIceServer, RTCPeerConnection, RTCSessionDescription
from aiortc.mediastreams import AudioStreamTrack, MediaStreamError, VideoStreamTrack

TOKEN = os.environ["ANDROID_NUVEM_TOKEN"]
PUBLICO = os.environ["PUBLICO"].rstrip("/")
SITE_IPS = [ipaddress.ip_network(ip.strip()) for ip in os.environ.get("SITE_IPS", "").split(",") if ip.strip()]
DISPOSITIVOS = [d.strip() for d in os.environ.get("DISPOSITIVOS", "127.0.0.1:5555").split(",") if d.strip()]
SCRCPY_SERVER = os.environ.get("SCRCPY_SERVER", "/opt/scrcpy-server")
SCRCPY_VERSAO = os.environ.get("SCRCPY_VERSAO", "3.1")
SEGREDO = hmac.new(TOKEN.encode(), b"lazer-sport:jogar", hashlib.sha256).digest()

SESSOES = {}          # id -> Sessao
OCUPADOS = {}         # dispositivo -> id


# ------------------------------------------------------------------ utilidades

def adb(dispositivo, *args, timeout=60):
    return subprocess.run(["adb", "-s", dispositivo, *args], capture_output=True, text=True, timeout=timeout)


def conectar_todos():
    for d in DISPOSITIVOS:
        subprocess.run(["adb", "connect", d], capture_output=True, timeout=20)


def chave_vale(sessao_id, chave):
    try:
        expira, assinatura = chave.split(".", 1)
        expira = int(expira)
    except (ValueError, AttributeError):
        return False
    if time.time() > expira:
        return False
    certa = base64.urlsafe_b64encode(hmac.new(SEGREDO, f"{sessao_id}.{expira}".encode(), hashlib.sha256).digest()).decode().rstrip("=")
    return hmac.compare_digest(certa, assinatura)


@web.middleware
async def so_o_site(request, handler):
    """A API só para o site: o token, e (se configurado) os IPs de saída dele."""
    if request.path.startswith("/jogar/"):
        return await handler(request)
    if SITE_IPS:
        ip = ipaddress.ip_address(request.headers.get("X-Forwarded-For", request.remote or "0.0.0.0").split(",")[0].strip())
        if not any(ip in rede for rede in SITE_IPS):
            return web.json_response({"erro": "fora"}, status=403)
    enviado = request.headers.get("Authorization", "").removeprefix("Bearer ").strip()
    if not hmac.compare_digest(enviado, TOKEN):
        return web.json_response({"erro": "token"}, status=401)
    return await handler(request)


# ------------------------------------------------------------------ o scrcpy: imagem, som e controle

class Espelho:
    """O scrcpy-server rodando no Android: lê o vídeo e o som e escreve o controle."""

    def __init__(self, dispositivo):
        self.dispositivo = dispositivo
        self.scid = "%08x" % secrets.randbits(31)
        self.porta = 27200 + secrets.randbelow(2000)
        self.processo = None
        self.socks = []
        self.largura, self.altura = 1280, 720
        self.quadros = asyncio.Queue(maxsize=4)
        self.audio = asyncio.Queue(maxsize=50)
        self.laco = asyncio.get_event_loop()
        self.vivo = True

    def comecar(self):
        adb(self.dispositivo, "push", SCRCPY_SERVER, "/data/local/tmp/scrcpy-server.jar")
        adb(self.dispositivo, "forward", f"tcp:{self.porta}", f"localabstract:scrcpy_{self.scid}")
        self.processo = subprocess.Popen([
            "adb", "-s", self.dispositivo, "shell", "CLASSPATH=/data/local/tmp/scrcpy-server.jar", "app_process", "/",
            "com.genymobile.scrcpy.Server", SCRCPY_VERSAO, f"scid={self.scid}", "tunnel_forward=true", "log_level=warn",
            "video_codec=h264", "audio_codec=raw", "control=true", "max_fps=30", "video_bit_rate=4000000",
            "send_device_meta=false", "send_dummy_byte=true",
        ], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
        for i in range(3):  # vídeo, som, controle -- nesta ordem
            for _ in range(50):
                try:
                    s = socket.create_connection(("127.0.0.1", self.porta), timeout=5)
                    if i == 0:
                        s.recv(1)  # o byte de "estou pronto" do servidor
                    break
                except OSError:
                    time.sleep(0.1)
            else:
                raise RuntimeError("o scrcpy-server não abriu")
            self.socks.append(s)
        threading.Thread(target=self._ler_video, daemon=True).start()
        threading.Thread(target=self._ler_audio, daemon=True).start()

    @staticmethod
    def _ler_exato(s, n):
        dados = b""
        while len(dados) < n:
            parte = s.recv(n - len(dados))
            if not parte:
                raise EOFError
            dados += parte
        return dados

    def _por(self, fila, item):
        def colocar():
            if fila.full():
                try:
                    fila.get_nowait()  # atrasado: joga fora o mais velho (o jogo é ao vivo)
                except asyncio.QueueEmpty:
                    pass
            fila.put_nowait(item)
        self.laco.call_soon_threadsafe(colocar)

    def _ler_video(self):
        s = self.socks[0]
        try:
            self._ler_exato(s, 12)  # codec, largura, altura
            decodificador = av.CodecContext.create("h264", "r")
            while self.vivo:
                cabeca = self._ler_exato(s, 12)
                _pts, tamanho = struct.unpack(">QI", cabeca)
                pacote = av.Packet(self._ler_exato(s, tamanho))
                for quadro in decodificador.decode(pacote):
                    self.largura, self.altura = quadro.width, quadro.height
                    self._por(self.quadros, quadro)
        except (EOFError, OSError, av.AVError):
            self.vivo = False

    def _ler_audio(self):
        s = self.socks[1]
        try:
            self._ler_exato(s, 4)  # o codec ("raw": PCM 16 bits, 48 kHz, estéreo)
            while self.vivo:
                _pts, tamanho = struct.unpack(">QI", self._ler_exato(s, 12))
                pcm = numpy.frombuffer(self._ler_exato(s, tamanho), dtype=numpy.int16).reshape(1, -1)
                quadro = av.AudioFrame.from_ndarray(pcm, format="s16", layout="stereo")
                quadro.sample_rate = 48000
                self._por(self.audio, quadro)
        except (EOFError, OSError, ValueError):
            pass

    # o controle (mensagens do scrcpy): tecla = tipo 0; toque = tipo 2
    def tecla(self, acao, codigo):
        self._enviar(struct.pack(">BBiii", 0, 0 if acao == "baixo" else 1, int(codigo), 0, 0))

    def toque(self, acao, ponteiro, x, y):
        a = {"baixo": 0, "cima": 1, "move": 2}.get(acao, 2)
        px, py = int(max(0.0, min(1.0, x)) * self.largura), int(max(0.0, min(1.0, y)) * self.altura)
        pressao = 0 if a == 1 else 0xFFFF
        self._enviar(struct.pack(">BBqiiHHHii", 2, a, int(ponteiro) & 0x7FFFFFFF, px, py, self.largura, self.altura, pressao, 0, 0))

    def _enviar(self, dados):
        try:
            self.socks[2].sendall(dados)
        except (OSError, IndexError):
            pass

    def parar(self):
        self.vivo = False
        for s in self.socks:
            try:
                s.close()
            except OSError:
                pass
        if self.processo:
            self.processo.kill()
        adb(self.dispositivo, "forward", "--remove", f"tcp:{self.porta}")


class Video(VideoStreamTrack):
    def __init__(self, espelho):
        super().__init__()
        self.espelho = espelho

    async def recv(self):
        if not self.espelho.vivo:
            raise MediaStreamError
        quadro = await self.espelho.quadros.get()
        quadro.pts, quadro.time_base = await self.next_timestamp()
        return quadro


class Som(AudioStreamTrack):
    def __init__(self, espelho):
        super().__init__()
        self.espelho = espelho
        self.pts = 0

    async def recv(self):
        if not self.espelho.vivo:
            raise MediaStreamError
        quadro = await self.espelho.audio.get()
        quadro.pts, quadro.time_base = self.pts, fractions.Fraction(1, 48000)
        self.pts += quadro.samples
        return quadro


class Sessao:
    def __init__(self, sessao_id, dispositivo, pacote, minutos):
        self.id, self.dispositivo, self.pacote = sessao_id, dispositivo, pacote
        self.fim = time.time() + minutos * 60
        self.espelho = None
        self.conexoes = set()


# ------------------------------------------------------------------ a API

async def saude(request):
    livres = [d for d in DISPOSITIVOS if d not in OCUPADOS]
    return web.json_response({"android": "ok", "total": len(DISPOSITIVOS), "livres": len(livres), "sessoes": len(SESSOES)})


async def instalar(request):
    dados = await request.post()
    apk = dados.get("apk")
    if apk is None:
        return web.json_response({"erro": "sem apk"}, status=400)
    with tempfile.NamedTemporaryFile(suffix=".apk", delete=False) as f:
        f.write(apk.file.read())
        caminho = f.name
    try:
        saida = subprocess.run(["aapt", "dump", "badging", caminho], capture_output=True, text=True, timeout=60).stdout
        pacote = next((linha.split("name='")[1].split("'")[0] for linha in saida.splitlines() if linha.startswith("package:")), "")
        if not pacote:
            return web.json_response({"erro": "não é um APK"}, status=400)
        for d in DISPOSITIVOS:
            r = await asyncio.to_thread(adb, d, "install", "-r", "-g", caminho, timeout=300)
            if "Success" not in (r.stdout + r.stderr):
                return web.json_response({"erro": f"instalação falhou em {d}"}, status=502)
        return web.json_response({"pacote": pacote})
    finally:
        os.unlink(caminho)


async def abrir(request):
    corpo = await request.json()
    pacote, minutos = str(corpo.get("pacote") or ""), int(corpo.get("minutos") or 30)
    livre = next((d for d in DISPOSITIVOS if d not in OCUPADOS), None)
    if livre is None:
        return web.json_response({"erro": "cheio"}, status=409)
    sessao_id = secrets.token_hex(12)
    OCUPADOS[livre] = sessao_id
    sessao = SESSOES[sessao_id] = Sessao(sessao_id, livre, pacote, minutos)
    await asyncio.to_thread(adb, livre, "shell", "monkey", "-p", pacote, "-c", "android.intent.category.LAUNCHER", "1")
    asyncio.get_event_loop().call_later(minutos * 60 + 30, lambda: asyncio.ensure_future(fechar(sessao_id)))
    return web.json_response({"id": sessao_id, "whep": f"{PUBLICO}/jogar/{sessao_id}/whep", "dispositivo": DISPOSITIVOS.index(livre)})


async def fechar(sessao_id):
    sessao = SESSOES.pop(sessao_id, None)
    if sessao is None:
        return
    for pc in list(sessao.conexoes):
        await pc.close()
    if sessao.espelho:
        sessao.espelho.parar()
    # o próximo jogador começa do zero: o app é fechado e limpo
    await asyncio.to_thread(adb, sessao.dispositivo, "shell", "am", "force-stop", sessao.pacote)
    await asyncio.to_thread(adb, sessao.dispositivo, "shell", "pm", "clear", sessao.pacote)
    OCUPADOS.pop(sessao.dispositivo, None)


async def encerrar(request):
    await fechar(request.match_info["id"])
    return web.json_response({"ok": True})


# ------------------------------------------------------------------ a imagem (WHEP)

async def whep(request):
    sessao = SESSOES.get(request.match_info["id"])
    chave = request.headers.get("Authorization", "").removeprefix("Bearer ").strip()
    if sessao is None or not chave_vale(sessao.id, chave):
        return web.Response(status=403, text="sem autorização do site")
    if time.time() > sessao.fim:
        return web.Response(status=410, text="sessão encerrada")
    if sessao.espelho is None or not sessao.espelho.vivo:
        sessao.espelho = Espelho(sessao.dispositivo)
        await asyncio.to_thread(sessao.espelho.comecar)
    servidores = [RTCIceServer(urls=os.environ.get("STUN", "stun:stun.l.google.com:19302"))]
    turn = os.environ.get("TURN", "")
    if turn.startswith("turn:") and "@" in turn:
        credencial, host = turn[5:].split("@", 1)
        usuario, senha = credencial.split(":", 1)
        servidores.append(RTCIceServer(urls=f"turn:{host}", username=usuario, credential=senha))
    pc = RTCPeerConnection(RTCConfiguration(iceServers=servidores))
    sessao.conexoes.add(pc)
    espelho = sessao.espelho

    @pc.on("datachannel")
    def canal(c):
        @c.on("message")
        def entrada(texto):
            try:
                m = json.loads(texto)
            except ValueError:
                return
            if m.get("t") == "toque":
                espelho.toque(m.get("a"), m.get("id", 0), float(m.get("x", 0)), float(m.get("y", 0)))
            elif m.get("t") == "tecla":
                espelho.tecla(m.get("a"), m.get("k", 0))

    @pc.on("connectionstatechange")
    async def mudou():
        if pc.connectionState in ("failed", "closed"):
            sessao.conexoes.discard(pc)

    await pc.setRemoteDescription(RTCSessionDescription(sdp=await request.text(), type="offer"))
    for transceptor in pc.getTransceivers():
        if transceptor.kind == "video":
            pc.addTrack(Video(espelho))
        elif transceptor.kind == "audio":
            pc.addTrack(Som(espelho))
    await pc.setLocalDescription(await pc.createAnswer())
    return web.Response(status=201, text=pc.localDescription.sdp, content_type="application/sdp",
                        headers={"Location": f"/jogar/{sessao.id}/whep", "Access-Control-Allow-Origin": "*"})


async def whep_opcoes(request):
    return web.Response(headers={"Access-Control-Allow-Origin": "*", "Access-Control-Allow-Methods": "POST, OPTIONS",
                                 "Access-Control-Allow-Headers": "Authorization, Content-Type"})


def montar():
    app = web.Application(middlewares=[so_o_site], client_max_size=600 * 1024 * 1024)
    app.add_routes([
        web.get("/saude", saude), web.post("/apps", instalar), web.post("/sessoes", abrir), web.delete("/sessoes/{id}", encerrar),
        web.post("/jogar/{id}/whep", whep), web.options("/jogar/{id}/whep", whep_opcoes),
    ])
    return app


if __name__ == "__main__":
    conectar_todos()
    web.run_app(montar(), host="127.0.0.1", port=int(os.environ.get("PORTA", "8080")))
