"""As ROMs livres de NES e Game Boy entram sozinhas no portal (LEIA-ME-V10, seção 165). Só DADOS.

Os mesmos passos da 0232 (core.jogos_livres.garantir): cada ROM de
jogos_livres/<slug>/ (compilada do código-fonte oficial, com o código-fonte ao
lado) cadastrada como jogo de console publicado, com o arquivo do emulador
apontando para a pasta. Idempotente; o que a equipe mudou fica.
"""

from django.db import migrations


def cadastrar(apps, schema_editor):
    from django.conf import settings

    from core import jogos_livres

    if not getattr(settings, "JOGOS_LIVRES_NA_MIGRACAO", True):
        return  # a suíte de testes cadastra os jogos só onde testa (core/tests_jogos_livres.py)
    jogos_livres.garantir(apps.get_model("core", "JogoCadastrado"), slugs=jogos_livres.TERCEIRA_LEVA, criar=True)


class Migration(migrations.Migration):
    dependencies = [("core", "0234_jogos_livres_segunda_leva")]

    operations = [migrations.RunPython(cadastrar, migrations.RunPython.noop)]
