"""python manage.py alimentar_objetos_3d: os projetos que já existem põem os brinquedos deles na coleção (LEIA-ME-V10, seção 200)."""

from django.core.management.base import BaseCommand

from sistema_interno.arquiteto import alimentar


class Command(BaseCommand):
    help = "Guarda na coleção do Montar espaço 3D os brinquedos dos projetos salvos. Pode rodar quantas vezes quiser: a mesma forma não entra duas vezes."

    def handle(self, *args, **opcoes):
        n = alimentar.os_antigos(avisar=self.stdout.write, teimar=True)
        self.stdout.write(self.style.SUCCESS(f"{n} objeto(s) novo(s) na coleção."))
