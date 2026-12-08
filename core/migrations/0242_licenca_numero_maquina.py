# Número curto e único de cada máquina (para escrever DENTRO dela).
#
# Só esquema. A numeração das máquinas que já existiam (o RunPython que
# morava aqui) foi para a 0244: a regra da casa é nunca misturar esquema e
# RunPython na mesma migração (LEIA-ME-V10, seção 169). Onde esta migração
# já rodou com a numeração junto (o banco de produção), a 0244 só numera as
# que ficaram SEM número -- não renumera nada.

from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [
        ("core", "0241_licenca_jogo_oficial"),
    ]

    operations = [
        migrations.AddField(
            model_name="licencamaquina",
            name="numero_maquina",
            field=models.PositiveIntegerField(
                blank=True,
                db_index=True,
                help_text="Número curto e único de cada máquina, para escrever DENTRO dela e achar exatamente qual é (não só pelo estabelecimento). É dado automático ao gerar o serial.",
                null=True,
                unique=True,
                verbose_name="Nº da máquina",
            ),
        ),
    ]
