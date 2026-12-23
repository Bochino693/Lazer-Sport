"""A foto pequena de cada opção guardada para o cliente (LEIA-ME-V10, seção 201). Só a coluna: nada é mexido."""

import sistema_interno.arquiteto.armazenamento
from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [
        ("sistema_interno", "0099_estado_do_projeto_3d"),
    ]

    operations = [
        migrations.AddField(
            model_name="fotodaopcao",
            name="mini",
            field=models.FileField(
                blank=True,
                storage=sistema_interno.arquiteto.armazenamento.ArmazenamentoDoArquiteto(),
                upload_to=sistema_interno.arquiteto.armazenamento.caminho_do_arquivo,
            ),
        ),
    ]
