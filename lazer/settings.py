from pathlib import Path
import os

import cloudinary
import dj_database_url
from dotenv import load_dotenv
from whitenoise.compress import Compressor


# ============================================================
# BASE / AMBIENTE
# ============================================================
BASE_DIR = Path(__file__).resolve().parent.parent

# Carrega o .env em desenvolvimento local. Em producao (Render/Vercel) as
# variaveis vem da plataforma e este arquivo nao existe -- load_dotenv
# simplesmente nao faz nada, sem erro.
# override=False: variavel ja definida no ambiente real tem prioridade
# sobre o .env, entao o deploy nunca e sobrescrito por um arquivo local.
load_dotenv(BASE_DIR / ".env", override=False)

IS_RENDER = os.getenv("RENDER", "").strip().lower() == "true"
IS_VERCEL = os.getenv("VERCEL", "").strip() == "1"

ENVIRONMENT = os.getenv(
    "ENVIRONMENT",
    "production" if IS_RENDER or IS_VERCEL else "development",
).strip().lower()

DEBUG = os.getenv(
    "DEBUG",
    "false" if ENVIRONMENT == "production" else "true",
).strip().lower() in ("1", "true", "yes", "on")

SECRET_KEY = os.getenv("SECRET_KEY", "").strip()
if not SECRET_KEY:
    if DEBUG:
        SECRET_KEY = "django-insecure-apenas-para-desenvolvimento-local"
    else:
        raise RuntimeError("SECRET_KEY não configurada no ambiente de produção.")

# ============================================================
# LICENÇA DAS MÁQUINAS DE ARCADE (LEIA-ME-V10, seção 167)
# ============================================================
# LICENCA_SEGREDO: a chave do HMAC que assina a resposta de validação
# (core/models.segredo_licenca). Como o SECRET_KEY, é obrigatório em
# produção -- só que a cobrança é na hora de assinar, não aqui: deixar
# vazio NÃO derruba a subida do site; quem roda sem ela só é a API de
# licença (erro claro em vez de assinar com chave fraca). Em DEBUG cai
# num valor derivado do SECRET_KEY.
# LICENCA_APP_TOKEN: se preenchido, a API de validação exige o cabeçalho
# X-App-Token igual a ele (evita sondagem de serial). Vazio: sem exigência.
LICENCA_SEGREDO = os.getenv("LICENCA_SEGREDO", "").strip()
LICENCA_APP_TOKEN = os.getenv("LICENCA_APP_TOKEN", "").strip()

# GERADOR (APK e EXE; programa de Windows, pasta gerador_apk/ -- core/gerador_apk.py)
# GERADOR_CHAVE_CRIPTO: chave AES-256 (64 hex) que criptografa os scripts
#   dos jogos. A MESMA para todos os jogos; o Gerador compila os templates
#   do Godot com ela. NUNCA no código: só no Render (serviço web →
#   Environment).
# GERADOR_GITHUB_TOKEN: token do GitHub (só leitura) dos repositórios dos
#   jogos, para eles poderem ser PRIVADOS. Fica só no servidor. É com ele
#   também que o site busca o próprio Gerador (abaixo): precisa de leitura
#   no repositório do Gerador quando esse repositório for privado.
# O DOWNLOAD DO GERADOR É PELO SITE, COM LOGIN (sistema_interno/
#   views_licencas.GeradorBaixarInnerView): o painel interno confere que é
#   o superadministrador, pega com o token um link TEMPORÁRIO do arquivo
#   na release do GitHub e manda o navegador para ele. Ninguém precisa de
#   link público, e o repositório do Gerador pode ser privado.
# GERADOR_APP_REPO / GERADOR_APP_TAG: em qual repositório e em qual
#   release o GitHub publica o .exe (o build.yml do app-generator).
# GERADOR_MOTORES_TAG: a release do MESMO repositório onde ficam os
#   "motores prontos" do Godot, que o Gerador baixa para não compilar o
#   Godot no PC (core/gerador_apk.link_do_motor; LEIA-ME 188).
# GERADOR_APP_URL: SAÍDA DE EMERGÊNCIA. Vazio (o normal) = o download
#   protegido acima. Preenchido = o botão do painel e o aviso de versão
#   nova do Gerador apontam direto para esse endereço (sem login).
GERADOR_CHAVE_CRIPTO = os.getenv("GERADOR_CHAVE_CRIPTO", "").strip()
GERADOR_GITHUB_TOKEN = os.getenv("GERADOR_GITHUB_TOKEN", "").strip()
GERADOR_APP_REPO = os.getenv("GERADOR_APP_REPO", "Bochino693/app-generator").strip()
GERADOR_APP_TAG = os.getenv("GERADOR_APP_TAG", "app").strip()
GERADOR_MOTORES_TAG = os.getenv("GERADOR_MOTORES_TAG", "motores").strip()
GERADOR_APP_URL = os.getenv("GERADOR_APP_URL", "").strip()
# JOGO NOVO ENTRA SOZINHO NO GERADOR (core/gerador_descoberta.py):
# GERADOR_GITHUB_DONOS: de quem são os repositórios que o site olha no
#   GitHub atrás de jogo novo (um project.godot perto da raiz). Vários,
#   separados por vírgula. VAZIO desliga a procura (só o catálogo fixo).
# GERADOR_GITHUB_IGNORAR: repositórios que têm projeto Godot mas NÃO são
#   jogo do Gerador (nome ou dono/nome, separados por vírgula). Soma à
#   lista que já vem no código (gerador_descoberta.IGNORAR_PADRAO).
GERADOR_GITHUB_DONOS = os.getenv("GERADOR_GITHUB_DONOS", "Bochino693").strip()
GERADOR_GITHUB_IGNORAR = os.getenv("GERADOR_GITHUB_IGNORAR", "").strip()


# ============================================================
# HOSTS / CSRF
# ============================================================
ALLOWED_HOSTS = [
    "lazerandsport.onrender.com",
    "lazersport.com.br",
    "www.lazersport.com.br",
    "interno.lazersport.com.br",
    # Domínio .com: o painel interno atende em interno.lazersport.com.
    "lazersport.com",
    "www.lazersport.com",
    "interno.lazersport.com",
    ".vercel.app",
    ".onrender.com",
    "localhost",
    # Em desenvolvimento, http://interno.localhost:8000 cai no
    # SubdomainURLMiddleware e abre o painel interno sem precisar de
    # DNS nem de arquivo hosts -- navegador resolve *.localhost sozinho.
    ".localhost",
    "127.0.0.1",
    "0.0.0.0",
]

CSRF_TRUSTED_ORIGINS = [
    "https://lazerandsport.onrender.com",
    "https://lazersport.com.br",
    "https://www.lazersport.com.br",
    "https://interno.lazersport.com.br",
    "https://lazersport.com",
    "https://www.lazersport.com",
    "https://interno.lazersport.com",
    "http://interno.localhost:8000",
]
# Sem "https://*.vercel.app" nem "https://*.onrender.com": o curinga confiava
# em QUALQUER site hospedado lá. Entra só o endereço deste serviço, que a
# própria hospedagem informa (Render: RENDER_EXTERNAL_HOSTNAME; Vercel:
# VERCEL_URL e afins, logo abaixo). Outro endereço: DJANGO_CSRF_TRUSTED_ORIGINS.
for _nome_host in ("RENDER_EXTERNAL_HOSTNAME", "VERCEL_BRANCH_URL", "VERCEL_PROJECT_PRODUCTION_URL"):
    _host_da_hospedagem = os.getenv(_nome_host, "").strip().rstrip("/")
    if _host_da_hospedagem:
        _origem_da_hospedagem = f"https://{_host_da_hospedagem.split('://')[-1]}"
        if _origem_da_hospedagem not in CSRF_TRUSTED_ORIGINS:
            CSRF_TRUSTED_ORIGINS.append(_origem_da_hospedagem)

VERCEL_URL = os.getenv("VERCEL_URL", "").strip()
if VERCEL_URL:
    if VERCEL_URL not in ALLOWED_HOSTS:
        ALLOWED_HOSTS.append(VERCEL_URL)
    vercel_origin = f"https://{VERCEL_URL}"
    if vercel_origin not in CSRF_TRUSTED_ORIGINS:
        CSRF_TRUSTED_ORIGINS.append(vercel_origin)

extra_hosts = os.getenv("DJANGO_ALLOWED_HOSTS", "")
for host in extra_hosts.split(","):
    host = host.strip()
    if host and host not in ALLOWED_HOSTS:
        ALLOWED_HOSTS.append(host)

extra_origins = os.getenv("DJANGO_CSRF_TRUSTED_ORIGINS", "")
for origin in extra_origins.split(","):
    origin = origin.strip().rstrip("/")
    if origin and origin not in CSRF_TRUSTED_ORIGINS:
        CSRF_TRUSTED_ORIGINS.append(origin)


# ============================================================
# CLOUDINARY
# ============================================================
CLOUDINARY_STORAGE = {
    "CLOUD_NAME": (os.getenv("CLOUDINARY_CLOUD_NAME") or os.getenv("CLOUD_NAME") or "").strip(),
    "API_KEY": (os.getenv("CLOUDINARY_API_KEY") or os.getenv("CLOUD_API_KEY") or "").strip(),
    "API_SECRET": (os.getenv("CLOUDINARY_API_SECRET") or os.getenv("CLOUD_API_SECRET") or "").strip(),
    # Sem isso, a lib usa MEDIA_URL ("/media/") como prefixo automático ao
    # montar a URL de leitura -- mas os public_id reais no Cloudinary NAO
    # tem esse prefixo, o que gerava 404 em toda imagem. Ver storage.py
    # (_prepend_prefix) e app_settings.py (PREFIX = ...MEDIA_URL) da lib
    # django-cloudinary-storage.
    "PREFIX": "",
}

if all(CLOUDINARY_STORAGE.values()):
    cloudinary.config(
        cloud_name=CLOUDINARY_STORAGE["CLOUD_NAME"],
        api_key=CLOUDINARY_STORAGE["API_KEY"],
        api_secret=CLOUDINARY_STORAGE["API_SECRET"],
        secure=True,
    )


# ============================================================
# APLICAÇÕES
# ============================================================
INSTALLED_APPS = [
    "django.contrib.admin",
    "django.contrib.auth",
    "django.contrib.contenttypes",
    "django.contrib.sessions",
    "django.contrib.messages",
    "django.contrib.staticfiles",
    # Depois de staticfiles: o collectstatic nativo do Django/WhiteNoise prevalece
    # sobre o comando legado incluído pelo django-cloudinary-storage 0.3.0.
    "cloudinary_storage",
    "cloudinary",
    "django.contrib.humanize",
    "django.contrib.sites",
    "django.contrib.sitemaps",

    # Aplicações internas
    "core",
    "sistema_interno",
    "cloud_jogos",
    # As regras de conta (e-mail único, freio do login, senha forte, o
    # registro de segurança): contas/__init__.py.
    "contas",
    # Recursos humanos: colaboradores, documentos (armazenamento privado),
    # ponto, tarefas e o termo de exclusividade. Ver rh/ e LEIA-ME-V10.
    "rh",

    # Terceiros
    "rest_framework",
    "rest_framework.authtoken",
    "django_filters",
    "mercadopago",
    "widget_tweaks",
    "allauth",
    "allauth.account",
    "allauth.socialaccount",
    "allauth.socialaccount.providers.google",
    "allauth.socialaccount.providers.apple",
]

SITE_ID = 1


# ============================================================
# MIDDLEWARE
# ============================================================
MIDDLEWARE = [
    "core.middleware.RequestTimingMiddleware",
    "core.middleware.BandwidthEconomyMiddleware",
    "django.middleware.security.SecurityMiddleware",
    # /midia/banco/ (as fotos e arquivos públicos guardados no banco, seção
    # 130): atendido aqui, antes do GZip, da sessão e do login -- uma foto
    # não custa a consulta da sessão nem a do usuário.
    "core.arquivos_no_banco.MidiaNoBancoMiddleware",
    # Liga, na primeira visita de cada processo, a linha de fundo que lê os
    # avisos dos outros processos (fotos trocadas: o cache recomeça, seção 131).
    "core.sinais.SinaisMiddleware",
    # O GZip do Django, menos para o static e para o que já vem comprimido
    # (núcleos do emulador, fotos, sons, fontes): esses passavam por ele e
    # eram comprimidos de novo a cada pedido, sem economizar nada e sem o
    # Content-Length (core/compressao.py, LEIA-ME-V10 seção 189).
    "core.compressao.GZipSeletivoMiddleware",
    # Robôs de IA, programas de cópia e quem caiu na armadilha ficam fora dos
    # jogos (antes do WhiteNoise: os arquivos dos jogos da casa passam por ele).
    "core.escudo_jogos.EscudoDosJogosMiddleware",
    "whitenoise.middleware.WhiteNoiseMiddleware",
    "django.contrib.sessions.middleware.SessionMiddleware",
    "django.middleware.common.CommonMiddleware",
    "core.middleware.SubdomainURLMiddleware",
    # Guarda a requisição em curso para o registro de cadastro (o
    # post_save do User não a recebe): ver core/registro_cadastro.py.
    "core.registro_cadastro.RequisicaoAtualMiddleware",
    "core.middleware.InternalResponseRecoveryMiddleware",
    "django.middleware.csrf.CsrfViewMiddleware",
    "django.contrib.auth.middleware.AuthenticationMiddleware",
    # "Visto por último" de cada conta, no máximo uma gravação por minuto
    # (core/presenca.py). Depois do Authentication: é ele que diz quem é.
    "core.presenca.PresencaMiddleware",
    "allauth.account.middleware.AccountMiddleware",
    "core.middleware.TelefoneObrigatorioMiddleware",
    "django.contrib.messages.middleware.MessageMiddleware",
    # Depois do MessageMiddleware de propósito: o recado de "isto é do
    # cliente" é entregue por `messages`, e antes dele a mensagem não
    # teria onde ser guardada.
    "core.middleware.LojaSomenteDeClienteMiddleware",
    "django.middleware.clickjacking.XFrameOptionsMiddleware",
    # Foto do Cloudinary que não chega não fica quebrada: entra a cópia local
    # ou o quadro "Foto em atualização" (core/fotos_reserva.py, seção 128).
    "core.middleware.FotoReservaMiddleware",
]

ROOT_URLCONF = "lazer.urls"

TEMPLATES = [
    {
        "BACKEND": "django.template.backends.django.DjangoTemplates",
        "DIRS": [BASE_DIR / "templates"],
        "APP_DIRS": True,
        "OPTIONS": {
            "context_processors": [
                "django.template.context_processors.request",
                "django.contrib.auth.context_processors.auth",
                "django.contrib.messages.context_processors.messages",
                "core.context_processors.categorias_globais",
                "core.context_processors.estabelecimentos_globais",
                "core.context_processors.eventos_globais",
                "core.context_processors.manutencao_notificacao",
                "core.context_processors.carrinho_context",
                "core.context_processors.pedidos_ativos_context",
                "core.context_processors.admin_alertas_context",
                "sistema_interno.context_processors.fab_counts",
                "core.context_processors.clientes_rodape",
                "core.context_processors.app_android",
                "core.context_processors.seo_context",
                "core.context_processors.confirmacao_pagamento",
                "core.context_processors.favoritos_context",
                "core.context_processors.equipe_context",
            ],
        },
    },
]

WSGI_APPLICATION = "lazer.wsgi.application"


# ============================================================
# BANCO ÚNICO: SUPABASE
# ============================================================
# Render, Vercel e execução local usam exatamente a mesma variável e o mesmo banco.
# Não existe fallback para Render ou SQLite: isso impede gravar dados no banco errado.
SUPABASE_DATABASE_URL = os.getenv("SUPABASE_DATABASE_URL", "").strip()

if not SUPABASE_DATABASE_URL:
    raise RuntimeError(
        "SUPABASE_DATABASE_URL não configurada. "
        "No Render, cadastre a URI do Session Pooler do Supabase (porta 5432). "
        "Em desenvolvimento, crie um arquivo .env na raiz do projeto "
        "(ao lado do manage.py) com SUPABASE_DATABASE_URL=postgresql://..."
    )

# REAPROVEITAR A CONEXÃO É A ECONOMIA MAIS BARATA QUE EXISTE AQUI.
#
# Sem isso, CADA requisição abre uma conexão nova com o Supabase: DNS,
# TCP e handshake TLS antes da primeira consulta. Numa tela do painel que
# faz vinte consultas, isso não é um detalhe -- é a diferença entre a
# tela abrir em um segundo e abrir em três.
#
# O padrão dependia de a variável `RENDER` valer exatamente "true".
# Qualquer outra hospedagem, ou o mesmo Render sem essa variável, caía em
# zero e pagava o handshake em toda requisição -- em silêncio, porque o
# sintoma é só "o sistema está lento". Agora quem decide é o ambiente:
# produção reaproveita, desenvolvimento não (para o `runserver` não
# segurar conexão entre reinícios).
#
# QUANTO TEMPO. Eram 60 segundos -- contados da ABERTURA, não do último uso:
# a cada minuto de painel em uso, cada thread do gunicorn jogava fora uma
# conexão boa e abria outra, e abrir conexão com o Supabase em outra região
# custa ~1,2 s (TCP + TLS + autenticação, medido em 11/2026). Dez minutos
# (LEIA-ME-V10, seção 120). Conexão que morreu nesse meio-tempo é pega pela
# conferência abaixo (conn_health_checks + lazer/banco_postgres), que
# continua valendo -- o prazo longo não deixa conexão morta ser usada.
_CONN_MAX_AGE_PADRAO = "600" if (IS_RENDER or ENVIRONMENT == "production") else "0"
try:
    DB_CONN_MAX_AGE = max(0, int(os.getenv("DB_CONN_MAX_AGE", _CONN_MAX_AGE_PADRAO)))
except ValueError:
    DB_CONN_MAX_AGE = int(_CONN_MAX_AGE_PADRAO)

DATABASES = {
    "default": dj_database_url.parse(
        SUPABASE_DATABASE_URL,
        conn_max_age=DB_CONN_MAX_AGE,
        conn_health_checks=DB_CONN_MAX_AGE > 0,
        ssl_require=SUPABASE_DATABASE_URL.startswith(("postgres://", "postgresql://")),
    )
}

# Compatível com os poolers do Supabase e evita estado de cursor entre conexões.
# As opções abaixo são exclusivas do PostgreSQL. Mantê-las condicionais também
# permite rodar a suíte local com um banco SQLite descartável, sem mudar o banco
# usado em produção.
if DATABASES["default"]["ENGINE"] == "django.db.backends.postgresql":
    # O mesmo backend do Django, com a conferência da conexão reaproveitada
    # (o `SELECT 1` do conn_health_checks) dispensada quando a conexão foi
    # usada há menos de DB_CONEXAO_RECENTE_S segundos e o socket dela está
    # quieto -- nada chegou do servidor, nem o aviso de que a fechou. Uma
    # viagem a menos (~170 ms) em cada requisição de um clique. Ver
    # lazer/banco_postgres/base.py e LEIA-ME-V10, seção 120. 0 = conferir sempre.
    DATABASES["default"]["ENGINE"] = "lazer.banco_postgres"
    try:
        DB_STATEMENT_TIMEOUT_MS = max(
            3000,
            int(os.getenv("DB_STATEMENT_TIMEOUT_MS", "12000")),
        )
    except ValueError:
        DB_STATEMENT_TIMEOUT_MS = 12000

    DATABASES["default"]["DISABLE_SERVER_SIDE_CURSORS"] = True
    DATABASES["default"].setdefault("OPTIONS", {}).update({
        # Falha rápido e deixa outro worker atender quando o pool remoto não
        # aceita conexão, em vez de prender todas as threads até o proxy dar 502.
        "connect_timeout": 5,
        "keepalives": 1,
        "keepalives_idle": 30,
        "keepalives_interval": 10,
        "keepalives_count": 3,
        # Uma consulta travada termina antes do timeout do Gunicorn. Assim
        # sobra um worker para entregar a tela de recuperação em vez de o
        # proxy encerrar a conexão como 502 sem explicação.
        "options": (
            f"-c statement_timeout={DB_STATEMENT_TIMEOUT_MS} "
            "-c idle_in_transaction_session_timeout=15000"
        ),
    })

# Segundos depois do último uso em que a conexão quieta dispensa o SELECT 1
# (lazer/banco_postgres). Curto de propósito: o pooler encerra conexão
# PARADA há minutos, e a parada há mais que isso confere como sempre.
try:
    DB_CONEXAO_RECENTE_S = max(0.0, float(os.getenv("DB_CONEXAO_RECENTE_S", "30")))
except ValueError:
    DB_CONEXAO_RECENTE_S = 30.0


# ============================================================
# AUTENTICAÇÃO
# ============================================================
AUTHENTICATION_BACKENDS = [
    # O PRIMEIRO, de propósito: ele não autentica ninguém, só barra a conta
    # (ou o IP) pausada pelo freio de senhas erradas -- em qualquer porta
    # que chame authenticate(). Ver contas/freio.py.
    "contas.backends.FreioDeLoginBackend",
    "django.contrib.auth.backends.ModelBackend",
    "allauth.account.auth_backends.AuthenticationBackend",
]

# As regras de e-mail do allauth (cadastro, Google, Apple, "Meus e-mails")
# moram no app `contas`: contas/adapters.py e contas/forms.py.
ACCOUNT_ADAPTER = "contas.adapters.AccountAdapter"
SOCIALACCOUNT_ADAPTER = "contas.adapters.SocialAccountAdapter"
ACCOUNT_FORMS = {"add_email": "contas.forms.AdicionarEmailForm"}

# Sintaxe do allauth 65 (substitui ACCOUNT_EMAIL_REQUIRED,
# ACCOUNT_USERNAME_REQUIRED e ACCOUNT_AUTHENTICATION_METHOD).
ACCOUNT_LOGIN_METHODS = {"username", "email"}
ACCOUNT_SIGNUP_FIELDS = ["email*", "username*", "password1*", "password2*"]
# "optional": quem cria conta recebe o e-mail para confirmar o endereço,
# mas entra e compra sem esperar por isso. "mandatory" trancaria quem já
# tem conta (ninguém confirmou e-mail até hoje) e o aplicativo. Os dois
# caminhos próprios de cadastro (/registrar/ e a API) mandam o mesmo
# e-mail (ver core/views_conta.py e core/api/auth_views.py).
ACCOUNT_EMAIL_VERIFICATION = "optional"
ACCOUNT_EMAIL_CONFIRMATION_EXPIRE_DAYS = 7
ACCOUNT_EMAIL_CONFIRMATION_AUTHENTICATED_REDIRECT_URL = "/"
ACCOUNT_EMAIL_CONFIRMATION_ANONYMOUS_REDIRECT_URL = "/login/"
ACCOUNT_EMAIL_SUBJECT_PREFIX = "[Lazer & Sport] "
ACCOUNT_LOGOUT_ON_GET = True
ACCOUNT_UNIQUE_EMAIL = True

# O coração do "poupar o usuário de digitar": com AUTO_SIGNUP ligado, o
# allauth cria a conta direto com o que o Google/Apple mandou, sem passar
# pela tela de signup intermediária.
SOCIALACCOUNT_AUTO_SIGNUP = True
SOCIALACCOUNT_EMAIL_VERIFICATION = "none"
SOCIALACCOUNT_STORE_TOKENS = False
SOCIALACCOUNT_LOGIN_ON_GET = False  # exige POST no botão -- ver observação

LOGIN_REDIRECT_URL = "/"
LOGOUT_REDIRECT_URL = "/"

# ---------- Provedores ----------
# As credenciais vêm de variável de ambiente, não do admin. Assim o
# deploy na Vercel/Render não depende de cadastrar SocialApp no banco.
# IMPORTANTE: se você configurar aqui, NÃO crie também um SocialApp em
# /system/ -- o allauth levanta MultipleObjectsReturned se achar os dois.
SOCIALACCOUNT_PROVIDERS = {}

_GOOGLE_ID = os.getenv("GOOGLE_CLIENT_ID", "").strip()
_GOOGLE_SECRET = os.getenv("GOOGLE_CLIENT_SECRET", "").strip()

if _GOOGLE_ID and _GOOGLE_SECRET:
    SOCIALACCOUNT_PROVIDERS["google"] = {
        "APPS": [{
            "client_id": _GOOGLE_ID,
            "secret": _GOOGLE_SECRET,
            "key": "",
        }],
        "SCOPE": ["profile", "email"],
        "AUTH_PARAMS": {"access_type": "online"},
        "OAUTH_PKCE_ENABLED": True,
        "EMAIL_AUTHENTICATION": True,
    }

_APPLE_CLIENT_ID = os.getenv("APPLE_CLIENT_ID", "").strip()   # Services ID
_APPLE_KEY_ID = os.getenv("APPLE_KEY_ID", "").strip()         # Key ID
_APPLE_TEAM_ID = os.getenv("APPLE_TEAM_ID", "").strip()       # Team ID
_APPLE_PRIVATE_KEY = os.getenv("APPLE_PRIVATE_KEY", "").strip()

if _APPLE_CLIENT_ID and _APPLE_KEY_ID and _APPLE_TEAM_ID and _APPLE_PRIVATE_KEY:
    SOCIALACCOUNT_PROVIDERS["apple"] = {
        "APPS": [{
            "client_id": _APPLE_CLIENT_ID,
            "secret": _APPLE_KEY_ID,
            "key": _APPLE_TEAM_ID,
            "settings": {
                # A .p8 é multilinha. Em painel de env var, cole com \n
                # literal; esta linha desfaz o escape.
                "certificate_key": _APPLE_PRIVATE_KEY.replace("\\n", "\n"),
            },
        }],
        "EMAIL_AUTHENTICATION": True,
    }

# Valem para conta nova e para TROCA de senha (cadastro do site e do app,
# painel, /system/, allauth). Quem já tem conta continua entrando com a
# senha de hoje. Ver contas/senhas.py.
AUTH_PASSWORD_VALIDATORS = [
    {"NAME": "django.contrib.auth.password_validation.UserAttributeSimilarityValidator"},
    {
        "NAME": "django.contrib.auth.password_validation.MinimumLengthValidator",
        "OPTIONS": {"min_length": 10},
    },
    {"NAME": "django.contrib.auth.password_validation.CommonPasswordValidator"},
    {"NAME": "django.contrib.auth.password_validation.NumericPasswordValidator"},
    {"NAME": "contas.senhas.SenhaPrevisivelValidator"},
    {"NAME": "contas.senhas.VariedadeValidator"},
]

# O FREIO DO LOGIN (contas/freio.py): senhas erradas demais numa conta, ou
# num IP, pausam o acesso por um tempo -- no site, no painel, no /system/,
# no aplicativo e no /accounts/ do allauth. Cada pausa vira uma ocorrência
# na tela "Segurança das contas" do painel.
LOGIN_FREIO_ATIVO = os.getenv("LOGIN_FREIO_ATIVO", "1").strip().lower() in ("1", "true", "yes", "on", "sim")
LOGIN_FREIO_POR_CONTA = int(os.getenv("LOGIN_FREIO_POR_CONTA", "5") or 5)
LOGIN_FREIO_POR_IP = int(os.getenv("LOGIN_FREIO_POR_IP", "20") or 20)
LOGIN_FREIO_JANELA_MIN = int(os.getenv("LOGIN_FREIO_JANELA_MIN", "15") or 15)
LOGIN_FREIO_BLOQUEIO_MIN = int(os.getenv("LOGIN_FREIO_BLOQUEIO_MIN", "15") or 15)


# ============================================================
# INTERNACIONALIZAÇÃO
# ============================================================
LANGUAGE_CODE = "pt-br"
TIME_ZONE = "America/Sao_Paulo"
USE_I18N = True
USE_TZ = True


# ============================================================
# ENDEREÇO PÚBLICO DO SITE
# ============================================================
# O e-mail de confirmação é montado fora de um request (thread do webhook),
# então não existe `request.build_absolute_uri` para gerar os links. Sem
# esta base, o e-mail sairia com links relativos, que não clicam.
SITE_URL = os.getenv("SITE_URL", "https://www.lazersport.com.br").strip()
# O servidor pede as telas principais sozinho quando o cache esvazia (core/aquecer.py):
# ligado em produção; nos testes e no computador, desligado.
AQUECER_CACHE = os.getenv("AQUECER_CACHE", "1" if (IS_RENDER or ENVIRONMENT == "production") else "0").strip().lower() in ("1", "true", "yes", "on")
AQUECER_HOST = os.getenv("AQUECER_HOST", "www.lazersport.com.br").strip()
# O contador de cliques das páginas de produto, categoria, combo e promoção é
# gravado por uma linha de fundo, e não no meio da requisição (core/cliques.py):
# com o banco pela rede, o UPDATE custava duas viagens em toda visita. Ligado em
# produção; nos testes e no computador, o UPDATE acontece na hora, como antes.
CLIQUES_EM_SEGUNDO_PLANO = os.getenv(
    "CLIQUES_EM_SEGUNDO_PLANO", "1" if (IS_RENDER or ENVIRONMENT == "production") else "0",
).strip().lower() in ("1", "true", "yes", "on")
# O "visto por último" de cada conta (core/presenca.py): uma gravação por
# minuto por conta, pela mesma linha de fundo dos cliques. Os testes o
# desligam (settings_test) para a conta de consultas das outras telas não mudar.
PRESENCA_DE_USUARIOS = os.getenv("PRESENCA_DE_USUARIOS", "1").strip().lower() in ("1", "true", "yes", "on")
# Os números "ao vivo" (ranking dos jogos, partidas e anúncios do portal, painel
# da home) vencem em um ou dois minutos; vencidos, o de antes continua servindo
# enquanto o novo é montado por trás (core/renovar.py), em vez de o visitante
# daquele minuto esperar as consultas. Ligado em produção; nos testes, na hora.
RENOVAR_EM_SEGUNDO_PLANO = os.getenv(
    "RENOVAR_EM_SEGUNDO_PLANO", "1" if (IS_RENDER or ENVIRONMENT == "production") else "0",
).strip().lower() in ("1", "true", "yes", "on")

# ============================================================
# CONTATO DA EMPRESA
# ============================================================
# UM LUGAR SÓ, e é o mesmo contato que o site inteiro mostra.
#
# A proposta saía com o telefone pessoal de quem montou o sistema. Isso
# não é detalhe de configuração: um documento comercial com o número
# errado manda o cliente ligar para a pessoa errada, e quem responder não
# vai saber de qual proposta se trata. O padrão aqui é o número que está
# no rodapé, no botão de WhatsApp e em cada página do site.
#
# Tudo é sobrescrevível por variável de ambiente, que é como se muda um
# contato sem mexer em código.
EMPRESA_TELEFONE = os.getenv("EMPRESA_TELEFONE", "(11) 96056-3135").strip()
EMPRESA_WHATSAPP = os.getenv("EMPRESA_WHATSAPP", "5511960563135").strip()
EMPRESA_EMAIL = os.getenv("EMPRESA_EMAIL", "contato@lazersport.com").strip()
EMPRESA_INSTAGRAM = os.getenv(
    "EMPRESA_INSTAGRAM", "@lazersportbrinquedos",
).strip()

# BUSCADORES. O código que o Google Search Console (e o Bing Webmaster)
# dá para provar que o site é seu -- só o valor do content="...", sem a
# tag. Vazio, nenhuma tag sai. Ver LEIA-ME-V10.txt, seção 18.
GOOGLE_SITE_VERIFICATION = os.getenv("GOOGLE_SITE_VERIFICATION", "").strip()
BING_SITE_VERIFICATION = os.getenv("BING_SITE_VERIFICATION", "").strip()
# IndexNow (Bing e outros): uma chave inventada por vocês. Ver core/indexnow.py.
INDEXNOW_KEY = os.getenv("INDEXNOW_KEY", "").strip()

# Identidade exibida na proposta comercial. Nasce do contato da empresa
# acima; as variáveis ORCAMENTO_* continuam existindo para quem já as
# tinha configuradas na hospedagem.
ORCAMENTO_TELEFONE = os.getenv("ORCAMENTO_TELEFONE", EMPRESA_TELEFONE).strip()
ORCAMENTO_EMAIL = os.getenv("ORCAMENTO_EMAIL", EMPRESA_EMAIL).strip()
ORCAMENTO_INSTAGRAM = os.getenv("ORCAMENTO_INSTAGRAM", EMPRESA_INSTAGRAM).strip()
ORCAMENTO_WHATSAPP = os.getenv("ORCAMENTO_WHATSAPP", EMPRESA_WHATSAPP).strip()

# Pix exibido nas propostas aprovadas e nas ordens de serviço. A chave é
# pública por natureza (é entregue ao pagador), mas continua sobrescrevível
# no Render sem precisar publicar uma alteração de código.
PIX_CHAVE = os.getenv("PIX_CHAVE", "54.486.908/0001-86").strip()
PIX_RECEBEDOR = os.getenv(
    "PIX_RECEBEDOR", "LAZER SPORT BRINQUEDOS",
).strip()
PIX_CIDADE = os.getenv("PIX_CIDADE", "SAO PAULO").strip()


# ============================================================
# IMPORTAÇÃO DE ORÇAMENTO DO WORD (IA)
# ============================================================
# A chave da IA NÃO mora aqui: o SDK da Anthropic lê ANTHROPIC_API_KEY do
# ambiente (Render > Environment), e sem ela a importação continua
# funcionando só com a leitura das tabelas do documento. Ver LEIA-ME-V10,
# seção 65, e sistema_interno/importacao_word/.
#
# O modelo é configuração, e não código, para poder trocar de modelo sem
# publicar nada. O prazo é por tentativa: o SDK ainda tenta mais duas
# vezes em erro de rede, limite de uso ou erro 5xx.
ORCAMENTO_IA_MODELO = os.getenv("ORCAMENTO_IA_MODELO", "claude-opus-5-5").strip()
ORCAMENTO_IA_TIMEOUT = int(os.getenv("ORCAMENTO_IA_TIMEOUT", "90") or 90)


# ============================================================
# NOTIFICAÇÃO NO CELULAR (Web Push)
# ============================================================
# Sem estas duas variáveis o painel simplesmente não oferece o aviso: a
# tela esconde o botão em vez de mostrar um que não faz nada. Para gerar
# um par novo, uma vez só:
#
#     python -c "import django,os; os.environ.setdefault('DJANGO_SETTINGS_MODULE','lazer.settings'); \
#                django.setup(); from sistema_interno.push import gerar_par; print(gerar_par())"
#
# A PRIVADA fica só na hospedagem, nunca no repositório: quem a tem pode
# mandar notificação em nome da empresa para todo aparelho inscrito.
PUSH_VAPID_PRIVADA = os.getenv("PUSH_VAPID_PRIVADA", "").strip()
PUSH_VAPID_PUBLICA = os.getenv("PUSH_VAPID_PUBLICA", "").strip()
# Endereço de contato que acompanha cada envio. É por ele que um serviço
# de push fala conosco sobre volume ou abuso antes de simplesmente cortar.
PUSH_CONTATO = os.getenv("PUSH_CONTATO", "").strip()


# ============================================================
# APLICATIVO ANDROID
# ============================================================
# O rodapé do site reserva uma caixa para o app. Enquanto nenhuma URL estiver
# configurada, a caixa aparece no estado "em produção" com a lista de espera —
# ou seja, o espaço já existe no layout e não precisa de deploy de template
# quando o app for publicado: basta preencher a variável de ambiente.
APP_ANDROID_PLAY_URL = os.getenv("APP_ANDROID_PLAY_URL", "").strip()
APP_ANDROID_APK_URL = os.getenv("APP_ANDROID_APK_URL", "").strip()
APP_ANDROID_VERSAO = os.getenv("APP_ANDROID_VERSAO", "").strip()


# ============================================================
# STATIC / MEDIA
# ============================================================
STATIC_URL = "/static/"
STATIC_ROOT = BASE_DIR / "staticfiles"

STATICFILES_DIRS = []
if (BASE_DIR / "static").exists():
    STATICFILES_DIRS.append(BASE_DIR / "static")

MEDIA_URL = "/media/"
MEDIA_ROOT = BASE_DIR / "media"

# STORAGES é a configuração atual compatível com Django 5.2.
# CompressedStaticFilesStorage evita erro de manifesto quando templates antigos
# apontam para algum arquivo estático que ainda não foi coletado.
#
# Antes, se faltasse qualquer variável do Cloudinary em produção, o Django
# caía em silêncio pro FileSystemStorage -- que não persiste nada na Vercel
# (sem disco) e não gerava nenhum erro, só imagem quebrada sem explicação.
# Agora isso quebra o deploy com uma mensagem clara dizendo o que falta.
_cloudinary_faltando = [
    nome for nome, valor in CLOUDINARY_STORAGE.items()
    if nome != "PREFIX" and not valor
]

# OS ARQUIVOS MORAM NO NOSSO BANCO (LEIA-ME-V10, seção 130). Em 23/11/2026
# o Cloudinary desativou a conta e todo envio voltava 500. Em produção, o
# armazenamento padrão guarda no PostgreSQL (core.arquivos_no_banco.
# MidiaNoBanco); o Cloudinary ficou só para LER os nomes antigos (e para o
# espelho copiá-los para cá quando a conta voltar). Por isso a falta das
# variáveis dele não derruba mais a publicação: só os nomes antigos ficam
# sem endereço.
if ENVIRONMENT == "production" and _cloudinary_faltando:
    import logging as _logging

    _logging.getLogger("lazer.midia").warning(
        "Cloudinary sem configuração (%s): os arquivos antigos de lá ficam sem endereço; "
        "os novos vão para o banco.", ", ".join(_cloudinary_faltando),
    )

STORAGES = {
    "default": {
        "BACKEND": (
            "core.arquivos_no_banco.MidiaNoBanco"
            if ENVIRONMENT == "production"
            else "django.core.files.storage.FileSystemStorage"
        )
    },
    "staticfiles": {
        # O JS da casa (os jogos do simulador, sobretudo) sai do
        # collectstatic minificado e sem mapa de fonte; o porquê e o que
        # isso protege (e não protege) estão em core/estaticos.py. Por
        # baixo é o storage do WhiteNoise: o .gz/.br continua igual.
        "BACKEND": "core.estaticos.EstaticosProtegidosStorage",
    },
}

# Compatibilidade com django-cloudinary-storage 0.3.0.
# O pacote ainda consulta estas configurações legadas durante collectstatic,
# mesmo no Django 5.2. Os arquivos estáticos continuam sendo servidos pelo
# WhiteNoise; apenas os uploads de mídia usam o Cloudinary em produção.
STATICFILES_STORAGE = "whitenoise.storage.CompressedStaticFilesStorage"
DEFAULT_FILE_STORAGE = STORAGES["default"]["BACKEND"]

# ------------------------------------------------------------
# OS ARQUIVOS NO BANCO (core/arquivos_no_banco.py, seção 130)
# ------------------------------------------------------------
# O endereço das fotos guardadas no banco. Em produção é absoluto (o do
# site), para o e-mail e o cartaz levarem a foto; no computador, relativo.
MIDIA_BANCO_URL_BASE = os.getenv(
    "MIDIA_BANCO_URL_BASE", SITE_URL if ENVIRONMENT == "production" else "",
).strip().rstrip("/")
# A cópia das fotos no disco da instância (o cache que poupa o banco).
MIDIA_CACHE_DIR = os.getenv("MIDIA_CACHE_DIR", "").strip()
try:
    MIDIA_CACHE_MAX_MB = max(16, int(os.getenv("MIDIA_CACHE_MAX_MB", "1024")))
except ValueError:
    MIDIA_CACHE_MAX_MB = 1024
# O espelho: copia para o banco o que ainda está só no Cloudinary (e as
# cópias do repositório), sozinho, no Render. Desligável por MIDIA_ESPELHO=0.
MIDIA_ESPELHO_AUTOMATICO = os.getenv(
    "MIDIA_ESPELHO", "1" if IS_RENDER else "0",
).strip().lower() in ("1", "true", "yes", "on")
try:
    MIDIA_ESPELHO_LIMITE_MB = max(1, int(os.getenv("MIDIA_ESPELHO_LIMITE_MB", "25")))
except ValueError:
    MIDIA_ESPELHO_LIMITE_MB = 25
# Os documentos privados (RH, O.S., notas): "banco" (o padrão em produção),
# "local" (o padrão no computador) ou "cloudinary" (o de antes). Ver rh/armazenamento.py.
RH_ARMAZENAMENTO = os.getenv("RH_ARMAZENAMENTO", "").strip().lower()
# A tela vencida no cache sai na hora e se remonta numa linha de fundo
# (core/home_cache.py, seção 132). Nos testes, na mesma linha.
CACHE_RENOVA_EM_SEGUNDO_PLANO = True
# O Cloudinary fora do ar (seção 132): "auto" segue o que o espelho viu; "1"
# força o site a não pedir foto nenhuma a ele; "0" força pedir.
MIDIA_CLOUDINARY_FORA = os.getenv("MIDIA_CLOUDINARY_FORA", "auto").strip().lower() or "auto"
# Os avisos entre os processos do site (core/sinais.py, seção 131): de quanto
# em quanto tempo cada processo confere se outro trocou as fotos. 0 desliga
# (o padrão fora do Render: no computador e nos testes há um processo só).
try:
    SINAIS_INTERVALO_S = max(0, int(os.getenv("SINAIS_INTERVALO_S", "60" if IS_RENDER else "0")))
except ValueError:
    SINAIS_INTERVALO_S = 60 if IS_RENDER else 0
# Enquanto o Cloudinary responde "desativado", o espelho espera isto entre as tentativas.
try:
    MIDIA_ESPELHO_ESPERA_MIN = max(5, int(os.getenv("MIDIA_ESPELHO_ESPERA_MIN", "30")))
except ValueError:
    MIDIA_ESPELHO_ESPERA_MIN = 30

WHITENOISE_AUTOREFRESH = DEBUG
WHITENOISE_USE_FINDERS = DEBUG

# O APK do app fica em static/app/. Um pacote Android já é um zip: comprimir
# no collectstatic gastaria minutos de deploy e o dobro de disco para não
# economizar quase nada. A lista padrão do WhiteNoise cobre "zip", mas não
# a extensão ".apk"/".aab".
WHITENOISE_SKIP_COMPRESS_EXTENSIONS = (
    *Compressor.SKIP_COMPRESS_EXTENSIONS,
    "apk",
    "aab",
    # os núcleos do emulador (.data) já são 7z: comprimir de novo só atrasa o deploy
    "data",
)
try:
    # Imagens, logotipos e ícones do site mudam pouco. Um dia fazia cada
    # navegador baixá-los novamente durante o mês; 30 dias mantém a troca
    # eventual segura e corta as repetições que aparecem como HTTP Responses
    # no Render. CSS/JS versionados continuam `immutable` por um ano.
    WHITENOISE_MAX_AGE = max(3600, int(os.getenv("STATIC_CACHE_MAX_AGE", "2592000")))
except ValueError:
    WHITENOISE_MAX_AGE = 2592000


# ------------------------------------------------------------------
# O QUE O NAVEGADOR NÃO PRECISA PERGUNTAR DE NOVO
# ------------------------------------------------------------------
# Todo CSS e JS do painel sai por `{% estatico %}`, que põe na URL um
# `?v=` calculado a partir do CONTEÚDO do arquivo (ver
# `sistema_interno/templatetags/interno_extras.py`). Mudou o arquivo,
# muda a URL: são endereços diferentes, e o navegador busca o novo
# sozinho.
#
# Com um dia de validade, porém, o navegador ainda perguntava "mudou?"
# uma vez por dia para CADA arquivo -- e no painel são sete, somando mais
# de 600 KB. Numa rede de celular são sete idas e voltas antes de a tela
# começar a desenhar, justamente na primeira abertura do dia, que é
# quando a pessoa mais sente a demora.
#
# `immutable` encerra a pergunta: o conteúdo daquele endereço não muda
# nunca, porque um conteúdo diferente tem outro endereço.
#
# A lista é fechada de propósito. Só entram os arquivos que os modelos
# SEMPRE pedem com `?v=`. Ícone, logotipo e imagem continuam com a
# validade normal: se um deles for trocado no lugar, a troca aparece.
_ESTATICOS_VERSIONADOS = (
    "interno/",   # CSS e JS do painel (interno_modern, painel, ls-*)
    "site/",      # CSS e JS do site (ls-page-loader e afins)
)
_EXTENSOES_VERSIONADAS = (".css", ".js", ".woff", ".woff2")


def _estatico_imutavel(path, url):
    """Verdadeiro para os arquivos que só são pedidos com `?v=` na URL."""
    if not url.endswith(_EXTENSOES_VERSIONADAS):
        return False
    caminho = url.split("/static/", 1)[-1]
    return caminho.startswith(_ESTATICOS_VERSIONADOS) or "/vendor/" in caminho


if os.getenv("STATIC_IMMUTABLE", "1").strip().lower() in ("1", "true", "yes", "on"):
    WHITENOISE_IMMUTABLE_FILE_TEST = _estatico_imutavel


# ------------------------------------------------------------------
# ECONOMIA DE DADOS
# ------------------------------------------------------------------
# UM INTERRUPTOR, PORQUE A CONTA É MENSAL E O USO NÃO É.
#
# A hospedagem cobra por banda no mês. Perto do teto, o que precisa sair
# primeiro é o que NINGUÉM PEDIU -- e o painel gasta em duas coisas
# assim:
#
#   * a antecipação de tela (o `prefetch`), que baixa a tela inteira
#     porque o mouse parou em cima de um link. Quando acerta, o clique é
#     instantâneo; quando erra, foram 100 KB no lixo;
#   * a sondagem dos avisos, que pergunta ao servidor de tempos em tempos
#     se algo mudou, mesmo com ninguém tocando na máquina.
#
# Ligado, o painel desiste dos dois palpites: antecipação desligada e
# sondagem mais espaçada. Nada deixa de funcionar -- o clique passa a
# esperar a rede, e o aviso chega um pouco depois.
#
# Fica ligado por padrão porque é o estado seguro: quem tem banda
# sobrando desliga com ECONOMIA_DE_DADOS=0 e ganha a antecipação de
# volta. O contrário -- descobrir no fim do mês que passou do limite --
# não tem como desfazer.
ECONOMIA_DE_DADOS = os.getenv(
    "ECONOMIA_DE_DADOS", "1"
).strip().lower() in ("1", "true", "yes", "on")


# ============================================================
# DJANGO REST FRAMEWORK
# ============================================================
REST_FRAMEWORK = {
    # A ordem importa: TokenAuthentication PRIMEIRO. Sem ela declarada,
    # o DRF usa Session+Basic e ignora o header "Authorization: Token".
    "DEFAULT_AUTHENTICATION_CLASSES": [
        "rest_framework.authentication.TokenAuthentication",
        "rest_framework.authentication.SessionAuthentication",
    ],
    "DEFAULT_PERMISSION_CLASSES": [
        "rest_framework.permissions.AllowAny",
    ],
    "DEFAULT_FILTER_BACKENDS": [
        "django_filters.rest_framework.DjangoFilterBackend",
    ],
    # Em produção o app é o único cliente: a API navegável em HTML só
    # serve pra gastar CPU e vazar formulário. Fica só JSON.
    "DEFAULT_RENDERER_CLASSES": (
        ["rest_framework.renderers.JSONRenderer"]
        if not DEBUG
        else [
            "rest_framework.renderers.JSONRenderer",
            "rest_framework.renderers.BrowsableAPIRenderer",
        ]
    ),
    "UNAUTHENTICATED_USER": None,
}

# Deep link que devolve o token pro app depois do login social.
APP_DEEP_LINK = os.getenv("APP_DEEP_LINK", "lazersport://auth").strip()

# ============================================================
# SEGURANÇA / COOKIES / PROXY HTTPS
# ============================================================
SESSION_COOKIE_SECURE = ENVIRONMENT == "production"
CSRF_COOKIE_SECURE = ENVIRONMENT == "production"
SECURE_PROXY_SSL_HEADER = ("HTTP_X_FORWARDED_PROTO", "https")

# Os cabeçalhos de segurança, escritos por extenso (LEIA-ME-V10, "Contas e
# segurança"). A maioria já era o padrão do Django; aqui ficam à vista, para
# ninguém desligar sem perceber.
#
# * O cookie da sessão não é lido por JavaScript (o do CSRF continua
#   legível: o fetch do painel e do carrinho o manda no cabeçalho).
SESSION_COOKIE_HTTPONLY = True
SESSION_COOKIE_SAMESITE = "Lax"
CSRF_COOKIE_SAMESITE = "Lax"
# * O navegador não "adivinha" o tipo de um arquivo (um upload com cara de
#   HTML não vira página), e o endereço completo não vaza para outro site.
SECURE_CONTENT_TYPE_NOSNIFF = True
SECURE_REFERRER_POLICY = "same-origin"
# * Ninguém põe o site num quadro (clickjacking). As páginas dos jogos, que
#   o próprio site abre em quadro, liberam só a mesma origem
#   (`xframe_options_sameorigin` em core/views_jogos.py); os arquivos dos
#   jogos vêm pelo WhiteNoise, antes deste cabeçalho.
X_FRAME_OPTIONS = "DENY"
# * HSTS moderado: 30 dias, só no ar, SEM subdomínios e SEM preload -- o
#   navegador passa a ir direto ao https, e um engano de certificado ainda
#   tem volta em um mês. Subir o prazo (ou ligar subdomínios) é decisão
#   de quem garante o https de todos os subdomínios: SECURE_HSTS_SECONDS e
#   SECURE_HSTS_INCLUDE_SUBDOMAINS no ambiente.
SECURE_HSTS_SECONDS = (
    int(os.getenv("SECURE_HSTS_SECONDS", "2592000") or 0)
    if ENVIRONMENT == "production" else 0
)
SECURE_HSTS_INCLUDE_SUBDOMAINS = os.getenv("SECURE_HSTS_INCLUDE_SUBDOMAINS", "").strip().lower() in ("1", "true", "yes", "on")
SECURE_HSTS_PRELOAD = False
# Recusa de CSRF em JSON para o fetch (core/views_seguranca.py).
CSRF_FAILURE_VIEW = "core.views_seguranca.falha_csrf"

# Opcional. Configure COOKIE_DOMAIN=.lazersport.com.br somente quando estiver
# usando o domínio próprio. Não configure durante testes em *.vercel.app.
COOKIE_DOMAIN = os.getenv("COOKIE_DOMAIN", "").strip()
if COOKIE_DOMAIN:
    SESSION_COOKIE_DOMAIN = COOKIE_DOMAIN
    CSRF_COOKIE_DOMAIN = COOKIE_DOMAIN


# ============================================================
# MERCADO PAGO / DEMAIS CONFIGURAÇÕES
# ============================================================
def _credencial_mp(nome, remover_bearer=False):
    """Lê uma credencial sem conservar adornos copiados para o painel.

    No Render o valor deve ser apenas a chave. Ainda assim, é comum colar
    ``"APP_USR-..."`` (com aspas) ou ``Bearer APP_USR-...``. O SDK já monta
    o cabeçalho Authorization, então conservar esses adornos produz uma
    credencial inválida mesmo com a variável aparentemente preenchida.
    """
    valor = os.getenv(nome, "").strip()

    if len(valor) >= 2 and valor[0] == valor[-1] and valor[0] in {'"', "'"}:
        valor = valor[1:-1].strip()

    if remover_bearer and valor.lower().startswith("bearer "):
        valor = valor[7:].strip()

    return valor


MP_ACCESS_TOKEN = _credencial_mp("MP_ACCESS_TOKEN", remover_bearer=True)
MP_PUBLIC_KEY = _credencial_mp("MP_PUBLIC_KEY")

# Os juros do cartão acima das vezes sem juros de cada objeto (LEIA-ME seção 99,
# core/parcelas_texto.py), em % ao mês, tabela Price. Quem cobra é o site: no
# Mercado Pago o parcelamento fica todo "sem juros" (o vendedor assume) até 10x.
# Para mudar sem mexer no código: a variável JUROS_CARTAO_AO_MES no Render.
JUROS_CARTAO_AO_MES = os.getenv("JUROS_CARTAO_AO_MES", "2.99")

# ============================================================
# E-MAIL (SMTP) -- usado pra avisar o cliente quando o status de
# uma manutenção muda. Sem essas variáveis configuradas no ambiente
# (Vercel/Render), o envio falha silenciosamente -- a tela mostra um
# aviso "não foi possível avisar o cliente", mas o status é
# atualizado normalmente mesmo assim.
#
# Exemplo pra Gmail: EMAIL_HOST_USER é o e-mail completo
# (algo@gmail.com) e EMAIL_HOST_PASSWORD é uma "senha de app" gerada
# em myaccount.google.com/apppasswords -- NÃO é a senha normal da
# conta, e só existe depois de ativar a verificação em duas etapas.
# Qualquer outro provedor SMTP (Brevo, Mailgun, Resend, Zoho, etc.)
# funciona trocando EMAIL_HOST/EMAIL_PORT e as credenciais.
# ============================================================
EMAIL_BACKEND = "core.email_backend.EmailBackend"
EMAIL_TRANSPORT_BACKEND = "django.core.mail.backends.smtp.EmailBackend"
EMAIL_HOST = os.getenv("EMAIL_HOST", "smtp.gmail.com").strip()
EMAIL_PORT = int(os.getenv("EMAIL_PORT", "587").strip() or "587")
EMAIL_USE_TLS = os.getenv("EMAIL_USE_TLS", "true").strip().lower() == "true"
EMAIL_USE_SSL = os.getenv("EMAIL_USE_SSL", "false").strip().lower() == "true"
EMAIL_HOST_USER = os.getenv("EMAIL_HOST_USER", "").strip()
EMAIL_HOST_PASSWORD = os.getenv("EMAIL_HOST_PASSWORD", "").strip()

# A fila de e-mails das campanhas anda dentro do site (sistema_interno/
# fila_de_emails.py, LEIA-ME 101): o Render não roda o `worker:` do Procfile.
FILA_DE_EMAILS_NO_SITE = os.getenv("FILA_DE_EMAILS_NO_SITE", "true").strip().lower() != "false"
FILA_DE_EMAILS_INTERVALO = int(os.getenv("FILA_DE_EMAILS_INTERVALO", "60").strip() or "60")

# Todo endereço de cliente ganha o ponto no mapa sozinho, numa fila por trás
# (sistema_interno/localizacao.py, LEIA-ME-V10 seção 121).
LOCALIZAR_ENDERECOS_NO_SITE = os.getenv("LOCALIZAR_ENDERECOS_NO_SITE", "true").strip().lower() != "false"


def _numero_do_ambiente(nome, padrao, tipo=int, minimo=0):
    try:
        return max(minimo, tipo(os.getenv(nome, str(padrao)).strip() or padrao))
    except (TypeError, ValueError):
        return padrao


# O RITMO DO ENVIO DAS CAMPANHAS (LEIA-ME seção 108, sistema_interno/campanhas.py).
# Rajada é o que o provedor recusa ("421 try again later", "454 too many login
# attempts"): o envio sai em lotes pequenos, uma conexão SMTP por lote, com
# pausa entre um e-mail e outro e entre um lote e outro.
CAMPANHA_EMAIL_LOTE = _numero_do_ambiente("CAMPANHA_EMAIL_LOTE", 10, minimo=1)
CAMPANHA_EMAIL_PAUSA = _numero_do_ambiente("CAMPANHA_EMAIL_PAUSA", 2.0, float)  # s entre e-mails
CAMPANHA_EMAIL_PAUSA_LOTE = _numero_do_ambiente("CAMPANHA_EMAIL_PAUSA_LOTE", 20.0, float)  # s entre lotes
# Um e-mail com erro só dele (recusa temporária do endereço, erro ao montar)
# tenta de novo com espera crescente até este número de vezes.
CAMPANHA_EMAIL_TENTATIVAS = _numero_do_ambiente("CAMPANHA_EMAIL_TENTATIVAS", 5, minimo=1)
# Teto de e-mails de CAMPANHA por dia (0 = sem teto). O Gmail bloqueia a conta
# por até 24 h passando de ~500 por dia -- e aí nem a confirmação de pedido
# sai. Com o Gmail o padrão é 400, para sobrar folga aos e-mails do dia a dia.
CAMPANHA_EMAILS_POR_DIA = _numero_do_ambiente(
    "CAMPANHA_EMAILS_POR_DIA",
    400 if "gmail" in EMAIL_HOST.lower() or "googlemail" in EMAIL_HOST.lower() else 0,
)

# A foto de peça em fundo branco perde o fundo ao subir pelo painel (LEIA-ME
# seção 102; core/recorte_peca.py). Ligado no Render, onde as fotos estão no
# Cloudinary; RECORTE_PECAS_AUTOMATICO=false desliga.
RECORTE_PECAS_AUTOMATICO = os.getenv(
    "RECORTE_PECAS_AUTOMATICO", "true" if IS_RENDER else "false"
).strip().lower() in {"1", "true", "sim", "yes", "on"}
DEFAULT_FROM_EMAIL = os.getenv(
    "DEFAULT_FROM_EMAIL",
    EMAIL_HOST_USER or "nao-responda@lazersport.com.br",
).strip()

# Nome que aparece na caixa de entrada do cliente, antes do endereço.
# Sem isso, o cliente vê só "lazersport2020@gmail.com" e a proposta parece
# spam. Se DEFAULT_FROM_EMAIL já vier no formato "Nome <e-mail>", o valor
# do ambiente vence e nada é montado por cima.
EMAIL_REMETENTE_NOME = os.getenv(
    "EMAIL_REMETENTE_NOME",
    "Lazer & Sport Brinquedos",
).strip()

if EMAIL_REMETENTE_NOME and "<" not in DEFAULT_FROM_EMAIL:
    DEFAULT_FROM_EMAIL = f"{EMAIL_REMETENTE_NOME} <{DEFAULT_FROM_EMAIL}>"

# Para onde vai a resposta do cliente. Muitos provedores exigem que o
# remetente seja a própria conta autenticada no SMTP -- então o jeito
# certo de receber respostas no seu e-mail é este campo, não o "de".
# Vazio, a resposta do cliente caía na conta técnica do SMTP e ninguém
# via. O contato da empresa é o destino natural, e continua trocável por
# variável de ambiente.
EMAIL_RESPOSTA = os.getenv(
    "EMAIL_RESPOSTA",
    os.getenv("EMAIL_CONTATO", "") or EMPRESA_EMAIL,
).strip()
# Timeout curto: numa função serverless, é melhor a notificação falhar
# rápido (e cair no aviso "não foi possível avisar") do que travar a
# resposta inteira esperando um SMTP fora do ar.
EMAIL_TIMEOUT = int(os.getenv("EMAIL_TIMEOUT", "10").strip() or "10")

DEFAULT_AUTO_FIELD = "django.db.models.BigAutoField"


# ============================================================
# LOGS DE ERRO NO RENDER E NA VERCEL
# ============================================================
# Garante que a exceção real de um HTTP 500 apareça nos logs da hospedagem.
LOGGING = {
    "version": 1,
    "disable_existing_loggers": False,
    "formatters": {
        "verbose": {
            "format": "{levelname} {asctime} {name} {message}",
            "style": "{",
        },
    },
    "handlers": {
        "console": {
            "class": "logging.StreamHandler",
            "formatter": "verbose",
        },
    },
    "loggers": {
        "django.request": {
            "handlers": ["console"],
            "level": "ERROR",
            "propagate": False,
        },
        "django.db.backends": {
            "handlers": ["console"],
            "level": "ERROR",
            "propagate": False,
        },
        "lazer.performance": {
            "handlers": ["console"],
            "level": "INFO",
            "propagate": False,
        },
        "lazer.bandwidth": {
            "handlers": ["console"],
            "level": "WARNING",
            "propagate": False,
        },
        # as fotos e arquivos no banco (seção 130): no Render, o log diz o que
        # a restauração e o espelho trouxeram e o que ainda falta
        "lazer.midia": {
            "handlers": ["console"],
            "level": "INFO" if IS_RENDER else "WARNING",
            "propagate": False,
        },
    },
}

# MEMÓRIA DO PROCESSO, E ISSO IMPORTA. O `LocMemCache` vive dentro do
# worker do gunicorn: cada worker tem o seu, e o que um invalida o outro
# não vê. Hoje é `WEB_WORKERS=1`, então tudo o que depende de invalidação
# na hora -- a vitrine da home, as telas do catálogo (core/home_cache.py,
# versão do catálogo apagada pelos signals), o sino do painel -- funciona.
# Com `WEB_WORKERS=2` ou mais, a edição feita pelo worker A invalida só o
# cache de A; B segue com a cópia velha até o TTL (até 30 min no catálogo).
# Antes de subir os workers, troque este backend por um compartilhado
# (Redis: `django.core.cache.backends.redis.RedisCache`, `LOCATION` com a
# URL do serviço) -- ver docs/TESTE_DE_CARGA.md, "Depois do cache".
#
# QUANTAS CHAVES. O padrão do Django é 300, e quando enche ele joga fora um
# terço de uma vez (as menos usadas). Com a Arena, a Loja, os combos, as
# promoções, os eventos e os projetos também no cache (LEIA-ME-V10, seção
# 63), mais uma chave por ficha de brinquedo e por página de categoria, e
# as do sino do painel, 300 enchia rápido -- e cada limpeza devolvia telas
# populares ao banco. Medido: uma tela do catálogo ocupa de 2 a 30 KB no
# cache (a Arena ~80 KB, a home ~550 KB): mil chaves cabem em ~10-20 MB.
# A busca livre e a faixa de preço continuam fora do cache (core/views.py,
# BrinquedosView): entradas sem limite esgotariam qualquer teto.
try:
    CACHE_MAX_ENTRIES = max(300, int(os.getenv("CACHE_MAX_ENTRIES", "1000")))
except ValueError:
    CACHE_MAX_ENTRIES = 1000

CACHES = {
    "default": {
        "BACKEND": "django.core.cache.backends.locmem.LocMemCache",
        "LOCATION": "lazersport",
        "OPTIONS": {"MAX_ENTRIES": CACHE_MAX_ENTRIES},
    }
}

# A central de avisos custa vários COUNT no banco remoto, e o menu do
# painel a consulta em TODA tela. Quarenta e cinco segundos cobrem uma
# sequência inteira de trabalho -- Clientes, Orçamentos, O.S., Produção --
# pagando a conta uma vez só.
#
# ESTE PRAZO NÃO DECIDE MAIS A FRESCURA DO SINO, e essa é a diferença que
# importa. Ele decidia, e o resultado era o aviso de um colega demorando
# até quarenta e cinco segundos para aparecer -- no worker de cada pessoa,
# um por um, porque o cache é memória de processo. Hoje quem decide se o
# guardado ainda vale é o pulso: um resumo lido do BANCO, que muda para
# todo mundo no instante em que qualquer um grava qualquer coisa (ver
# `sistema_interno/pulso.py`). Este número virou só o teto de quanto tempo
# uma fotografia parada pode ocupar memória.
try:
    INTERNO_AVISOS_CACHE_TTL = max(
        5,
        int(os.getenv("INTERNO_AVISOS_CACHE_TTL", "45")),
    )
except ValueError:
    INTERNO_AVISOS_CACHE_TTL = 45

# Quantos segundos o pulso do sino vale antes de ser lido do banco de
# novo. É o atraso máximo entre uma pessoa gravar e o número mudar na tela
# das OUTRAS -- quem gravou vê na hora, pelo sinal de gravação.
#
# Existe para o caso real de cinco painéis abertos sondarem quase no mesmo
# instante: eles custam uma consulta, e não cinco. Um segundo é o piso, e é
# o que está valendo: o resumo é UMA viagem ao banco com nove somas
# indexadas, e segurar isso por mais tempo só atrasa o aviso. Subir este
# número é trocar aviso rápido por uma consulta curta a menos, e esse já
# foi um mau negócio uma vez.
try:
    INTERNO_PULSO_SEGUNDOS = max(
        1,
        int(os.getenv("INTERNO_PULSO_SEGUNDOS", "1")),
    )
except ValueError:
    INTERNO_PULSO_SEGUNDOS = 1

INTERNO_BASE_URL = os.getenv(
    "INTERNO_BASE_URL",
    "https://interno.lazersport.com.br",
).strip().rstrip("/")


# ============================================================
# A INSTÂNCIA NÃO DORME
# ============================================================
# A hospedagem suspende o processo depois de alguns minutos sem
# requisição, e voltar custa de vinte a sessenta segundos. Não é
# lentidão do código: a mesma tela que abre em meio segundo com a
# instância de pé leva quase um minuto com ela voltando do sono -- e,
# quando a espera passa do prazo do proxy, vira 502.
#
# Uma batida periódica no próprio endereço público é tráfego de entrada,
# e é isso que a hospedagem conta para decidir se o processo está em uso.
# O mesmo ciclo mantém a conexão do Supabase quente, o que vale mesmo
# numa instância que não dorme: o pooler encerra conexão ociosa, e a tela
# seguinte pagaria o aperto de mão TLS inteiro.
#
# Ligado em produção; desligável por `SEMPRE_PRONTO=0`. Ver
# `core/sempre_pronto.py` e `docs/RENDER_502.md`.
SEMPRE_PRONTO = os.getenv(
    "SEMPRE_PRONTO",
    "1" if ENVIRONMENT == "production" else "0",
).strip().lower() in ("1", "true", "yes", "on")

# Quatro minutos. A suspensão costuma acontecer com quinze de silêncio;
# o intervalo cabe com folga mesmo se uma batida falhar.
try:
    SEMPRE_PRONTO_INTERVALO = max(
        60, int(os.getenv("SEMPRE_PRONTO_INTERVALO", "240")),
    )
except ValueError:
    SEMPRE_PRONTO_INTERVALO = 240

# Endereço que a batida usa. Vazio: cai em INTERNO_BASE_URL e depois em
# SITE_URL. Só precisa ser preenchido quando o painel atende num domínio
# diferente do que a hospedagem publica.
SEMPRE_PRONTO_URL = os.getenv("SEMPRE_PRONTO_URL", "").strip()

# A Home usa somente dados públicos nesse cache. Carrinho, usuário e mensagens
# continuam fora dele. Como saves no catálogo invalidam a chave na hora, um TTL
# maior reduz consultas e tráfego no Supabase sem atrasar atualizações do admin.
try:
    HOME_CACHE_TTL = max(60, int(os.getenv("HOME_CACHE_TTL", "1800")))
except ValueError:
    HOME_CACHE_TTL = 1800

# O mesmo prazo vale para os filtros do catálogo E para os dados de cada
# tela pública do catálogo (/brinquedos/ e seus filtros, /categoria/<id>/,
# /brinquedo/<id>/, peças e /jogos/): ver core/home_cache.py. É só a rede
# de segurança -- qualquer edição no cadastro invalida na hora, pela
# versão do catálogo. Com `WEB_WORKERS>1` sem Redis, é o atraso máximo
# com que o outro worker vê a edição.
try:
    CATALOG_CACHE_TTL = max(60, int(os.getenv("CATALOG_CACHE_TTL", "1800")))
except ValueError:
    CATALOG_CACHE_TTL = 1800


# ============================================================
# REGISTRO DE CADASTRO E FREIO DE CONTAS FALSAS
# (core/registro_cadastro.py, core/captcha.py)
# ============================================================
def _ligado(nome, padrao):
    valor = os.getenv(nome, "").strip().lower()
    if not valor:
        return padrao
    return valor in ("1", "true", "sim", "on")


# A região aproximada (cidade/estado/país) é consultada pelo IP, depois do
# cadastro, numa thread. Só em produção por padrão: no computador e nos
# testes não há por que bater num serviço externo.
GEOIP_ATIVO = _ligado("GEOIP_ATIVO", ENVIRONMENT == "production")
# {ip} é trocado pelo endereço. O padrão responde JSON com city/region/
# country_name; ip-api.com (http://ip-api.com/json/{ip}) também é entendido.
GEOIP_URL = os.getenv("GEOIP_URL", "https://ipapi.co/{ip}/json/").strip()
GEOIP_TIMEOUT = 3
# Força o cabeçalho que traz o IP real atrás do proxy (ex.: HTTP_CF_CONNECTING_IP
# com o Cloudflare na frente). Vazio: CF-Connecting-IP, True-Client-IP,
# X-Real-IP, X-Forwarded-For (o primeiro) e REMOTE_ADDR, nessa ordem.
IP_REAL_CABECALHO = os.getenv("IP_REAL_CABECALHO", "").strip()

# Quantas contas o mesmo IP pode criar na janela (site, aplicativo e
# Google/Apple). 0 desliga o freio.
CADASTRO_LIMITE_POR_IP = int(os.getenv("CADASTRO_LIMITE_POR_IP", "5"))
CADASTRO_JANELA_HORAS = int(os.getenv("CADASTRO_JANELA_HORAS", "24"))
# Menos que isso entre abrir o formulário e enviar é robô (segundos).
CADASTRO_TEMPO_MINIMO = int(os.getenv("CADASTRO_TEMPO_MINIMO", "4"))

# O desafio do cadastro manual: com as duas chaves do Cloudflare Turnstile
# (dash.cloudflare.com > Turnstile, grátis), o site usa o Turnstile; sem
# elas, uma pergunta simples feita aqui mesmo. Ver core/captcha.py.
TURNSTILE_SITE_KEY = os.getenv("TURNSTILE_SITE_KEY", "").strip()
TURNSTILE_SECRET_KEY = os.getenv("TURNSTILE_SECRET_KEY", "").strip()

# Teto do APK e da versão para computador (Windows) dos jogos cadastrados
# pelo painel, em MB. O armazenamento também tem o seu (o Cloudinary, conforme
# o plano): build maior vai pelo link (sistema_interno/views_jogos.py).
JOGOS_ARQUIVO_MAX_MB = int(os.getenv("JOGOS_ARQUIVO_MAX_MB", "200"))

# JOGOS DE CONSOLE PELO EMULADOR (core/jogos_emulador.py).
# Teto de cada arquivo no armazenamento de sempre (o Cloudinary). No plano
# gratuito ele aceita 10 MB por arquivo que não é imagem: com o valor certo
# aqui, o painel avisa ANTES de enviar, em vez de o envio cair no fim.
# Vazio = usa JOGOS_ARQUIVO_MAX_MB.
JOGOS_ARMAZENAMENTO_LIMITE_MB = os.getenv("JOGOS_ARMAZENAMENTO_LIMITE_MB", "").strip()
# O armazenamento de jogos grandes (discos de PS1...): um balde compatível com
# S3 (Cloudflare R2, Backblaze B2, AWS). O navegador envia direto para ele.
# Ver core/armazenamento_grande.py e o LEIA-ME.
JOGOS_S3_ENDPOINT = os.getenv("JOGOS_S3_ENDPOINT", "").strip()
JOGOS_S3_BUCKET = os.getenv("JOGOS_S3_BUCKET", "").strip()
JOGOS_S3_ACCESS_KEY = os.getenv("JOGOS_S3_ACCESS_KEY", "").strip()
JOGOS_S3_SECRET_KEY = os.getenv("JOGOS_S3_SECRET_KEY", "").strip()
JOGOS_S3_URL_PUBLICA = os.getenv("JOGOS_S3_URL_PUBLICA", "").strip()
JOGOS_S3_REGIAO = os.getenv("JOGOS_S3_REGIAO", "auto").strip() or "auto"
JOGOS_S3_MAX_MB = int(os.getenv("JOGOS_S3_MAX_MB", "2000"))
# Sistemas cujo núcleo do emulador tem licença NÃO comercial (snes, segaMD,
# segaMS, segaGG, segaCD, arcade): só liste aqui com a permissão escrita dos
# autores do núcleo. Ex.: "snes,segaMD".
JOGOS_EMULADORES_NAO_COMERCIAIS = os.getenv("JOGOS_EMULADORES_NAO_COMERCIAIS", "").strip()
# Arquivo grande de jogo em PEDAÇOS no Cloudinary de sempre (core/armazenamento_pedacos.py):
# o navegador corta cada .bin em pedaços e manda direto para o Cloudinary. O
# gratuito aceita até 10 MB por arquivo que não é imagem: 9 MB por pedaço.
JOGOS_PEDACO_MB = os.getenv("JOGOS_PEDACO_MB", "9").strip() or "9"
JOGOS_PEDACOS_MAX_MB = os.getenv("JOGOS_PEDACOS_MAX_MB", "1000").strip() or "1000"
# "" = automático (Cloudinary quando ele é o armazenamento; senão, o próprio site)
JOGOS_PEDACOS_DESTINO = os.getenv("JOGOS_PEDACOS_DESTINO", "").strip()
JOGOS_CLOUDINARY_API = os.getenv("JOGOS_CLOUDINARY_API", "https://api.cloudinary.com").strip()
