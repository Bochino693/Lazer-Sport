"""Devolve as fichas de jogo sem nenhum pulso nos 2 primeiros minutos (LEIA-ME-V10, seção 161).

A devolução já acontece sozinha no próximo contato da conta com o site (o selo
do saldo, o pulso, "Meus pontos", outra compra); este comando é para o
agendador do Render, se o dono quiser a devolução mesmo de quem não voltou:

    python manage.py devolver_fichas
"""

import datetime as dt

from django.contrib.auth import get_user_model
from django.core.management.base import BaseCommand
from django.utils import timezone

from core import fichas
from core.models import PasseFicha


class Command(BaseCommand):
    help = "Devolve os pontos das fichas que não receberam nenhum pulso nos 2 primeiros minutos."

    def handle(self, *args, **opcoes):
        limite = timezone.now() - dt.timedelta(seconds=fichas.DEVOLVER_SEM_PULSO)
        contas = (PasseFicha.objects.filter(estado=PasseFicha.Estado.ATIVO, primeiro_pulso_em__isnull=True, comprado_em__lt=limite)
                  .values_list("usuario_id", flat=True).distinct())
        total = 0
        for usuario in get_user_model().objects.filter(pk__in=list(contas)):
            total += fichas.devolver_pendentes(usuario)
        self.stdout.write(f"{total} ficha(s) devolvida(s).")
