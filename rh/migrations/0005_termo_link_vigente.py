"""Um link só por termo de exclusividade (LEIA-ME-V10, seção 173). Só esquema."""

from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [
        ("rh", "0004_cartao_de_ponto_do_relogio"),
    ]

    operations = [
        migrations.AddField(
            model_name="termoexclusividade",
            name="link_carimbo",
            field=models.PositiveBigIntegerField(
                blank=True, null=True, verbose_name="carimbo do link vigente",
            ),
        ),
        migrations.AddField(
            model_name="termoexclusividade",
            name="links_validos_desde",
            field=models.PositiveBigIntegerField(
                blank=True, null=True, verbose_name="links valem a partir do carimbo",
            ),
        ),
    ]
