# Número curto e único de cada máquina (para escrever DENTRO dela).

from django.db import migrations, models


def _numerar_existentes(apps, schema_editor):
    """Dá um Nº sequencial às máquinas que já existem (ordem de criação)."""
    Licenca = apps.get_model("core", "LicencaMaquina")
    n = 0
    for lic in Licenca.objects.order_by("criacao", "id").iterator():
        n += 1
        lic.numero_maquina = n
        lic.save(update_fields=["numero_maquina"])


def _desfazer(apps, schema_editor):
    """Volta tudo a vazio (o campo some logo depois, então é só higiene)."""
    Licenca = apps.get_model("core", "LicencaMaquina")
    Licenca.objects.update(numero_maquina=None)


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
        migrations.RunPython(_numerar_existentes, _desfazer),
    ]
