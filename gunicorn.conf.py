"""Configuração do gunicorn — um lugar só, ajustável por variável.

POR QUE ISTO SAIU DO `Procfile`.

A linha do Procfile tinha onze parâmetros escritos à mão. Mudar qualquer
um exigia publicar código, e não havia onde explicar por que cada número
é aquele. Pior: dois deles eram causa direta de lentidão e de 502
intermitente no painel, e ninguém tinha como saber disso lendo a linha.

O QUE MUDOU E POR QUÊ

1. `max_requests` desligado por padrão. Era 600: a cada 600 requisições o
   ÚNICO worker era derrubado e refeito. Enquanto o Django subia de novo
   -- alguns segundos, com allauth, cloudinary e o resto --, as
   requisições em fila esperavam por esse tempo inteiro, e as que
   estouravam o prazo do proxy voltavam como 502 sem explicação nenhuma.
   Reciclar worker existe para conter vazamento de memória; com gthread e
   este aplicativo não há vazamento medido que justifique pagar esse
   preço várias vezes por dia. Quem quiser de volta: `WEB_MAX_REQUESTS`.

2. Mais threads (4 -> 8). O trabalho deste painel é esperar o Supabase
   responder, não calcular: enquanto uma thread espera o banco, a outra
   atende. Quatro threads com quatro pessoas na fábrica e o banco lento
   já enfileirava a quinta requisição atrás de um `SELECT` de 12
   segundos. Threads custam pilha, não cópia da aplicação -- é o
   parâmetro certo para subir numa instância pequena.

3. `backlog` maior. É a fila de conexões aceitas antes de o worker
   pegá-las. Durante a partida a frio ela é o que segura a requisição em
   vez de deixá-la ser recusada.

TUDO CONTINUA AJUSTÁVEL sem publicar código: WEB_WORKERS, WEB_THREADS,
WEB_TIMEOUT, WEB_MAX_REQUESTS. Se um dia a instância tiver memória
sobrando, WEB_WORKERS=2 passa a ser a melhora mais barata: com dois
processos, a queda de um deixa de ser a queda do site.

ATENÇÃO AO SUBIR `WEB_WORKERS`: o cache do painel é `LocMemCache`, que
vive dentro do processo. Com dois workers, cada um tem o seu, e os
contadores das bolinhas podem divergir por até `INTERNO_AVISOS_CACHE_TTL`
segundos entre uma tela e outra. Para mais de um worker sem esse efeito,
configure um cache compartilhado (Redis) antes.
"""

import os


def _inteiro(nome, padrao, minimo=0):
    try:
        return max(minimo, int(os.getenv(nome, str(padrao))))
    except (TypeError, ValueError):
        return padrao


bind = f"0.0.0.0:{os.getenv('PORT', '8000')}"

worker_class = "gthread"
workers = _inteiro("WEB_WORKERS", 1, minimo=1)
threads = _inteiro("WEB_THREADS", 8, minimo=2)

# Uma partida a frio com o Supabase pode passar de trinta segundos. O
# limite existe para matar requisição travada, não para matar requisição
# lenta -- por isso ele é folgado, e o `statement_timeout` de 12s do
# Django é quem corta consulta emperrada antes.
timeout = _inteiro("WEB_TIMEOUT", 90, minimo=30)
graceful_timeout = _inteiro("WEB_GRACEFUL_TIMEOUT", 30, minimo=5)
keepalive = _inteiro("WEB_KEEPALIVE", 5, minimo=0)

# 0 = desligado. Ver a explicação no topo deste arquivo.
max_requests = _inteiro("WEB_MAX_REQUESTS", 0)
max_requests_jitter = _inteiro("WEB_MAX_REQUESTS_JITTER", 0)

backlog = _inteiro("WEB_BACKLOG", 2048, minimo=64)

# /dev/shm evita que o heartbeat do worker vá parar num disco lento e o
# arbiter conclua, erradamente, que o worker morreu.
worker_tmp_dir = "/dev/shm" if os.path.isdir("/dev/shm") else None

capture_output = True
accesslog = "-"
errorlog = "-"
loglevel = os.getenv("WEB_LOG_LEVEL", "info")

# O tempo real de cada requisição no log de acesso: sem ele, "está
# lento" é uma impressão, e não um número que dá para comparar entre
# ontem e hoje.
access_log_format = (
    '%(h)s "%(r)s" %(s)s %(b)s %(M)sms "%(a)s"'
)


# ----------------------------------------------------------------------
# AS MIGRAÇÕES QUE FALTAREM, APLICADAS AO SUBIR
#
# O código novo chegava ao ar antes de o banco ter as tabelas e os dados
# dele: a Arena 3D dava erro 500 até alguém rodar o `migrate` à mão (a
# tabela dos objetos 3D não existia), e o Strike Kids, cadastrado por uma
# migração, não aparecia no catálogo. Agora o servidor aplica, ao subir e
# antes de abrir a porta, as migrações que faltarem. Se alguma falhar, o
# site sobe assim mesmo (as telas aguentam o banco sem a tabela nova) e o
# motivo fica no log do deploy.
#
# Liga sozinho no Render (variável RENDER=true); AUTO_MIGRATE=0 desliga,
# AUTO_MIGRATE=1 liga em qualquer lugar. Roda no processo principal, uma
# vez por instância, e fecha as conexões antes de os workers nascerem.
# ----------------------------------------------------------------------
def _migrar_ao_subir():
    escolha = os.getenv("AUTO_MIGRATE", "").strip().lower()
    if escolha in ("0", "false", "nao", "não", "off"):
        return False
    if escolha not in ("1", "true", "sim", "on") and os.getenv("RENDER", "").strip().lower() != "true":
        return False
    return True


def _garantir_cadastros(server):
    """Os brinquedos que o site cadastra sozinho (o Strike Kids), conferidos a cada subida.

    A migração roda uma vez só: se a subida das fotos falhou naquela hora,
    o brinquedo ficava sem cadastro para sempre. Aqui a conferência se
    repete a cada deploy até dar certo (e, depois, só confere).
    """
    try:
        from core.cadastro_modelos import garantir_strike_kids
        from core.models import Brinquedos, CategoriasBrinquedos, ImagemBrinquedo, ObjetoTresD

        garantir_strike_kids(Brinquedos, CategoriasBrinquedos, ImagemBrinquedo, ObjetoTresD, avisar=server.log.info)
    except Exception as erro:
        server.log.error(f"O Strike Kids não foi cadastrado ao subir: {erro!r}")
    # Os jogos livres (LEIA-ME-V10, seção 163): os arquivos vêm no repositório e a migração
    # cadastra; aqui, a cada subida, a versão de cada um acompanha a pasta (a capa é a ilustrada,
    # desenhada pelo post_worker_init). Não cadastra de novo o que a equipe apagou.
    try:
        from core import jogos_livres
        from core.models import JogoCadastrado

        jogos_livres.garantir(JogoCadastrado, avisar=server.log.info)
    except Exception as erro:
        server.log.error(f"Os jogos livres não foram conferidos ao subir: {erro!r}")


def on_starting(server):
    if not _migrar_ao_subir():
        return
    try:
        os.environ.setdefault("DJANGO_SETTINGS_MODULE", "lazer.settings")
        import django

        django.setup()
        from django.core.management import call_command
        from django.db import connections

        try:
            server.log.info("Aplicando as migrações que faltarem...")
            call_command("migrate", interactive=False, verbosity=1)
            server.log.info("Migrações em dia.")
            _garantir_cadastros(server)
        finally:
            # nada de conexão aberta herdada pelos workers
            connections.close_all()
    except Exception as erro:  # o site sobe mesmo assim
        server.log.error(f"As migrações não foram aplicadas ao subir: {erro!r}")


def post_worker_init(worker):
    """Logo depois de o worker subir, ele mesmo aquece as telas principais (core/aquecer.py):
    o primeiro visitante depois de um deploy já encontra o cache cheio."""
    try:
        from core.aquecer import agendar

        agendar(atraso=2.0, motivo="servidor subiu")
    except Exception as erro:  # o site sobe mesmo assim
        worker.log.warning(f"Aquecimento do cache não agendado: {erro!r}")
    # As capas ilustradas que faltam (LEIA-ME-V10, seção 166): o primeiro worker desenha, uma de cada
    # vez e em segundo plano, as dos jogos novos (ou de desenho novo) -- o primeiro visitante do portal
    # já as encontra guardadas. A que ainda faltar é desenhada quando o cartão a pedir.
    if getattr(worker, "age", 1) == 1:
        try:
            import threading

            def _capas():
                import time

                from django.db import connection

                time.sleep(20)
                try:
                    from core.capas_geradas import preparar_todas

                    preparar_todas(prazo=900, avisar=worker.log.info)
                except Exception as erro:  # noqa: BLE001
                    worker.log.warning(f"Capas ilustradas não preparadas: {erro!r}")
                finally:
                    connection.close()

            threading.Thread(target=_capas, name="capas-ilustradas", daemon=True).start()
        except Exception as erro:  # o site sobe mesmo assim
            worker.log.warning(f"Capas ilustradas não agendadas: {erro!r}")
    # A fila de e-mails das campanhas anda aqui dentro: o Render não roda o
    # `worker:` do Procfile (sistema_interno/fila_de_emails.py, LEIA-ME 101).
    try:
        from sistema_interno.fila_de_emails import ligar

        ligar()
    except Exception as erro:  # o site sobe mesmo assim
        worker.log.warning(f"Fila de e-mails das campanhas não ligada: {erro!r}")
