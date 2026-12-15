"""A assinatura do representante removida continua nos já assinados (LEIA-ME-V10, seção 174). Só esquema."""

from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [
        ("sistema_interno", "0091_adendo_de_documento_assinado"),
    ]

    operations = [
        migrations.AddField(
            model_name="assinaturarepresentante",
            name="removida_em",
            field=models.DateTimeField(blank=True, editable=False, null=True),
        ),
    ]
