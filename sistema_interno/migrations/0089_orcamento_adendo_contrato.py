"""O adendo ao contrato no orçamento (LEIA-ME-V10, seção 172). Só esquema."""

from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [
        ("sistema_interno", "0088_assinatura_do_representante"),
    ]

    operations = [
        migrations.AddField(
            model_name="orcamento",
            name="adendo_contrato",
            field=models.TextField(
                blank=True,
                help_text="Entra no contrato como cláusula adicional, antes das assinaturas.",
                verbose_name="Adendo ao contrato",
            ),
        ),
    ]
