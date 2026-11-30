"""Configuração isolada para testes locais e para o script PowerShell.

Nunca conecta ao Supabase: o banco existe somente em memória e é descartado
ao final do comando `manage.py test`.
"""

import os

os.environ.setdefault("ENVIRONMENT", "development")
os.environ.setdefault("SUPABASE_DATABASE_URL", "sqlite:///ignorado.sqlite3")

from .settings import *  # noqa: E402,F401,F403


DATABASES = {
    "default": {
        "ENGINE": "django.db.backends.sqlite3",
        "NAME": ":memory:",
    }
}

STORAGES = {
    "default": {
        "BACKEND": "django.core.files.storage.FileSystemStorage",
    },
    "staticfiles": {
        "BACKEND": "django.contrib.staticfiles.storage.StaticFilesStorage",
    },
}
DEFAULT_FILE_STORAGE = STORAGES["default"]["BACKEND"]

PASSWORD_HASHERS = [
    "django.contrib.auth.hashers.MD5PasswordHasher",
]
EMAIL_BACKEND = "core.email_backend.EmailBackend"
EMAIL_TRANSPORT_BACKEND = "django.core.mail.backends.locmem.EmailBackend"

# Os campos de imagem apontam para o Cloudinary direto no modelo, então o
# storage de teste não os alcança: montar a URL exigia cloud_name e o teste
# de galeria quebrava fora do servidor. Credencial falsa resolve -- montar
# URL é cálculo local, nenhuma chamada de rede acontece aqui.
import cloudinary  # noqa: E402

CLOUDINARY_STORAGE = {
    "CLOUD_NAME": "teste-local",
    "API_KEY": "000000000000000",
    "API_SECRET": "teste-local-sem-rede",
}

cloudinary.config(
    cloud_name=CLOUDINARY_STORAGE["CLOUD_NAME"],
    api_key=CLOUDINARY_STORAGE["API_KEY"],
    api_secret=CLOUDINARY_STORAGE["API_SECRET"],
    secure=True,
)


# ============================================================
# O PAINEL INTERNO MORA NUM SUBDOMÍNIO -- INCLUSIVE NOS TESTES
# ============================================================
# `SubdomainURLMiddleware` só resolve as rotas internas quando o host
# começa com "interno.", então todo teste do painel pede a página com
# HTTP_HOST="interno.testserver". O cliente de teste do Django libera
# "testserver" sozinho, mas não o subdomínio: sem esta linha, a resposta
# volta 400 (DisallowedHost) em HTML, e o teste falha dizendo
# "400 != 403" ou "Content-Type não é application/json" -- mensagem que
# não tem nada a ver com o que se está testando.
#
# Ficava resolvido caso a caso, com @override_settings em cada classe.
# Quem escrevia a classe seguinte esquecia, e a falha voltava disfarçada
# de bug de permissão. Aqui vale para a suíte inteira.
#
# A lista de produção continua valendo (os testes do cartão público
# pedem a página por "lazersport.onrender.com"); aqui só se acrescenta
# o que o cliente de teste usa.
for _host_de_teste in ("testserver", "interno.testserver", ".testserver"):
    if _host_de_teste not in ALLOWED_HOSTS:
        ALLOWED_HOSTS.append(_host_de_teste)

# Nada de rede nem de freio por IP ou desafio nos testes que não são deles.
GEOIP_ATIVO = False
TURNSTILE_SITE_KEY = ""
TURNSTILE_SECRET_KEY = ""

# o aquecimento do cache (core/aquecer.py) nunca roda nos testes
AQUECER_CACHE = False
# e o contador de cliques grava na hora (core/cliques.py): o teste confere o número logo depois da visita
CLIQUES_EM_SEGUNDO_PLANO = False
# o "visto por último" das contas fica desligado (core/presenca.py): uma gravação a
# mais mudaria a conta de consultas de toda tela logada. Os testes dele o ligam.
PRESENCA_DE_USUARIOS = os.getenv("PRESENCA_DE_USUARIOS", "0").strip().lower() in ("1", "true", "yes", "on")
# e os números "ao vivo" são montados na hora (core/renovar.py)
RENOVAR_EM_SEGUNDO_PLANO = False
FILA_DE_EMAILS_NO_SITE = False  # nos testes, a fila anda só quando o teste chama (sistema_interno/fila_de_emails.py)
LOCALIZAR_ENDERECOS_NO_SITE = False  # nos testes, a localização dos endereços só roda quando o teste chama (sistema_interno/localizacao.py)
# e sem as pausas do ritmo de envio nem o teto diário do Gmail (os testes que tratam disso os ligam)
CAMPANHA_EMAIL_PAUSA = 0
CAMPANHA_EMAIL_PAUSA_LOTE = 0
CAMPANHA_EMAILS_POR_DIA = 0
RECORTE_PECAS_AUTOMATICO = False  # nos testes, o recorte só roda quando o teste chama (core/recorte_peca.py)
# o freio de senhas erradas (contas/freio.py) conta no cache, que é um só para a
# suíte inteira: desligado, um teste não tranca o login do seguinte. Os testes
# dele (contas/tests_freio.py) o ligam.
LOGIN_FREIO_ATIVO = False
# A remontagem do cache vencido na mesma linha (seção 132): dá para conferir.
CACHE_RENOVA_EM_SEGUNDO_PLANO = False

# Os jogos livres (LEIA-ME-V10, seção 163): a migração de dados os cadastra no ar; no
# banco de teste, não (os testes que contam jogos começam vazios). core/tests_jogos_livres.py
# roda a migração de propósito.
JOGOS_LIVRES_NA_MIGRACAO = False


# As capas ilustradas dos jogos (seção 166): o painel desenha a capa ao salvar. Nos testes, só
# os que conferem isso (core/tests_capas_geradas.py) ligam -- desenhar em cada cadastro de teste
# só deixaria a suíte mais lenta.
CAPAS_ILUSTRADAS_AO_SALVAR = False
