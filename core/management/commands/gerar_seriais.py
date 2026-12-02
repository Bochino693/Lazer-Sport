"""Gera N seriais de licença para um jogo e imprime cada um (LEIA-ME-V10, seção 167).

    python manage.py gerar_seriais <jogo-slug> <quantidade> [--estabelecimento <id>] [--liberar]

Exemplo:

    python manage.py gerar_seriais corrida-maluca 10
    python manage.py gerar_seriais corrida-maluca 5 --estabelecimento 3 --liberar

Os seriais nascem BLOQUEADOS (liberado=False) por padrão: o dono libera cada
um depois, no admin. Use --liberar para já criar liberado.
"""

from django.core.management.base import BaseCommand, CommandError

from core.models import Estabelecimentos, JogoCadastrado, LicencaMaquina


class Command(BaseCommand):
    help = "Gera N seriais de licença de máquina para um jogo e imprime cada um."

    def add_arguments(self, parser):
        parser.add_argument("jogo_slug", help="O slug do jogo (JogoCadastrado.slug).")
        parser.add_argument("quantidade", type=int, help="Quantos seriais criar (1 ou mais).")
        parser.add_argument(
            "--estabelecimento", type=int, default=None,
            help="Id de um Estabelecimento para amarrar as licenças (opcional).",
        )
        parser.add_argument(
            "--liberar", action="store_true",
            help="Cria as licenças já liberadas (por padrão nascem bloqueadas).",
        )

    def handle(self, *args, **opcoes):
        quantidade = opcoes["quantidade"]
        if quantidade < 1:
            raise CommandError("A quantidade tem de ser 1 ou mais.")

        jogo = JogoCadastrado.objects.filter(slug=opcoes["jogo_slug"]).first()
        if jogo is None:
            raise CommandError(f"Jogo '{opcoes['jogo_slug']}' não encontrado (confira o slug).")

        estabelecimento = None
        if opcoes["estabelecimento"] is not None:
            estabelecimento = Estabelecimentos.objects.filter(pk=opcoes["estabelecimento"]).first()
            if estabelecimento is None:
                raise CommandError(f"Estabelecimento de id {opcoes['estabelecimento']} não encontrado.")

        criadas = LicencaMaquina.criar_varias(
            jogo, quantidade, estabelecimento=estabelecimento, liberado=opcoes["liberar"],
        )

        estado = "liberada(s)" if opcoes["liberar"] else "bloqueada(s)"
        onde = f" em {estabelecimento}" if estabelecimento else ""
        self.stdout.write(self.style.SUCCESS(
            f"{len(criadas)} licença(s) {estado} para \"{jogo.nome}\"{onde}:"
        ))
        for licenca in criadas:
            self.stdout.write(f"  {licenca.serial}")
