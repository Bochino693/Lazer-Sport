"""O estado do projeto 3D num campo próprio (LEIA-ME-V10, seção 202). Só a coluna: nenhum projeto é mexido."""

from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [
        ("sistema_interno", "0098_opcoes_para_o_cliente"),
    ]

    operations = [
        migrations.AddField(
            model_name="projetoarquiteto",
            name="uf",
            field=models.CharField(blank=True, default="", max_length=2, verbose_name="Estado"),
        ),
    ]
