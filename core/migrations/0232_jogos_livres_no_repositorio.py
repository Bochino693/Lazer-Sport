"""Os 7 jogos livres entram sozinhos no portal (LEIA-ME-V10, seção 163). Só DADOS.

Os arquivos moram em jogos_livres/<slug>/ do repositório (vão junto com o código);
esta migração cadastra cada jogo publicado, com capa, descrição, controles,
crédito e licença (core.jogos_livres.garantir). Idempotente: rodar de novo não
duplica nada, e o jogo que a equipe já mudou no painel fica como está. A capa que
não puder ser guardada agora é feita na próxima subida do servidor.
"""

from django.db import migrations


def cadastrar(apps, schema_editor):
    from django.conf import settings

    from core import jogos_livres

    if not getattr(settings, "JOGOS_LIVRES_NA_MIGRACAO", True):
        return  # a suíte de testes cadastra os jogos só onde testa (core/tests_jogos_livres.py)

    jogos_livres.garantir(apps.get_model("core", "JogoCadastrado"), slugs=jogos_livres.PRIMEIRA_LEVA, criar=True)


class Migration(migrations.Migration):
    dependencies = [("core", "0231_android_na_nuvem")]

    operations = [migrations.RunPython(cadastrar, migrations.RunPython.noop)]
