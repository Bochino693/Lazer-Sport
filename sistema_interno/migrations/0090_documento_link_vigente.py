"""Um link só por documento de assinatura (LEIA-ME-V10, seção 172). Só esquema."""

from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [
        ("sistema_interno", "0089_orcamento_adendo_contrato"),
    ]

    operations = [
        migrations.AddField(
            model_name="documentoassinatura",
            name="link_carimbo",
            field=models.PositiveBigIntegerField(
                blank=True, null=True, verbose_name="carimbo do link vigente",
            ),
        ),
        migrations.AddField(
            model_name="documentoassinatura",
            name="links_validos_desde",
            field=models.PositiveBigIntegerField(
                blank=True, null=True, verbose_name="links valem a partir do carimbo",
            ),
        ),
    ]
