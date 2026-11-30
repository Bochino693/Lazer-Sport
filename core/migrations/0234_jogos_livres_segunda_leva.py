"""A segunda leva de jogos livres entra sozinha no portal (LEIA-ME-V10, seção 164). Só DADOS.

Os mesmos passos da 0232 (core.jogos_livres.garantir): cada jogo de
jogos_livres/<slug>/ cadastrado e publicado, com capa, descrição, controles,
crédito e licença. Idempotente; o que a equipe mudou fica.
"""

from django.db import migrations


def cadastrar(apps, schema_editor):
    from django.conf import settings

    from core import jogos_livres

    if not getattr(settings, "JOGOS_LIVRES_NA_MIGRACAO", True):
        return  # a suíte de testes cadastra os jogos só onde testa (core/tests_jogos_livres.py)
    jogos_livres.garantir(apps.get_model("core", "JogoCadastrado"), slugs=jogos_livres.SEGUNDA_LEVA, criar=True)


class Migration(migrations.Migration):
    dependencies = [("core", "0233_generos_de_cartas_tabuleiro_arcade")]

    operations = [migrations.RunPython(cadastrar, migrations.RunPython.noop)]
