# Dá o Nº curto às máquinas que estão SEM número (LEIA-ME-V10, seção 169).
#
# Saiu da 0242 (que agora é só esquema): a regra da casa é nunca misturar
# mudança de esquema e RunPython na mesma migração. Ao contrário da versão
# antiga, esta NÃO renumera: só preenche as que estão vazias, continuando
# depois do maior Nº que já existe. No banco de produção, onde a 0242 antiga
# já numerou tudo, ela não muda nada -- o Nº escrito dentro de cada máquina
# continua valendo.

from django.db import migrations
from django.db.models import Max


def _numerar_sem_numero(apps, schema_editor):
    Licenca = apps.get_model("core", "LicencaMaquina")
    proximo = (Licenca.objects.aggregate(m=Max("numero_maquina"))["m"] or 0) + 1
    for lic in Licenca.objects.filter(numero_maquina__isnull=True).order_by("criacao", "id").iterator():
        lic.numero_maquina = proximo
        lic.save(update_fields=["numero_maquina"])
        proximo += 1


class Migration(migrations.Migration):

    dependencies = [
        ("core", "0243_gerador_apk"),
    ]

    operations = [
        migrations.RunPython(_numerar_sem_numero, migrations.RunPython.noop),
    ]
