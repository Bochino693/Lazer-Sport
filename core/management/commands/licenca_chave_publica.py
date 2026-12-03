"""Imprime a chave PÚBLICA (PEM) da licença, para embutir nos JOGOS (LEIA-ME-V10, seção 167).

    python manage.py licenca_chave_publica

Os repositórios dos jogos são PÚBLICOS, então o jogo não embute segredo nenhum:
ele confere o carimbo da API (campo "assinatura_rsa") com esta chave PÚBLICA.
A chave PRIVADA fica só no banco e NUNCA é impressa aqui.

Na primeira vez, o par RSA-2048 é criado sozinho (ChaveLicenca.atual()).
"""

from django.core.management.base import BaseCommand

from core.models import ChaveLicenca


class Command(BaseCommand):
    help = "Imprime a chave PÚBLICA (PEM) da licença, para embutir nos jogos. A privada nunca é impressa."

    def handle(self, *args, **opcoes):
        chave = ChaveLicenca.atual()
        self.stdout.write(chave.pub_pem.strip())
