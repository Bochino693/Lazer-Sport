"""A foto da categoria Fliperama vira a arte das quatro cabines do showroom (LEIA-ME-V10, seção 182).

A arte sai da foto do dono (as cabines Sonic, Corrida dos Minions, Spider-Man e
Pink Panther lado a lado, no showroom), com a faixa azul da marca, o título
"Cabines Kids" e a placa do logo. Vai pelo mesmo caminho da 0196/0202: só a
foto cujo arquivo mudou sobe (o nome leva a assinatura) e o cache é limpo.

SÓ DADOS e SÓ NO RENDER. Rodar de novo não sobe nada.
"""

from django.db import migrations


def subir(apps, schema_editor):
    from core import categorias_capas

    categorias_capas.subir_fotos_e_limpar_o_cache(apps, schema_editor)


class Migration(migrations.Migration):
    dependencies = [
        ("core", "0247_aqua_kids_e_presets_dos_kids"),
    ]

    operations = [
        migrations.RunPython(subir, migrations.RunPython.noop),
    ]
