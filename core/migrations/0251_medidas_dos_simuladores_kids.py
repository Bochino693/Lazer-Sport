"""A medida dos quatro simuladores kids: a mesma do Top Racer, 1,50 (altura) × 0,58 (largura) × 1,37 m (comprimento).

Quem deu a medida foi a fábrica. Só preenche o que está vazio: o que alguém
já tiver escrito no cadastro continua como está. O nome é conferido junto com
o número, para nunca medir outro produto.
"""

from decimal import Decimal

from django.db import migrations

MEDIDA = {"altura_m": Decimal("1.50"), "largura_m": Decimal("0.58"), "profundidade_m": Decimal("1.37")}
#: O produto e as palavras que o nome dele tem de ter (uma delas), em minúsculas.
SIMULADORES = {86: ("moto",), 87: ("carro", "speed"), 88: ("lancha", "aqua"), 89: ("avião", "aviao", "sky")}


def preencher(apps, schema_editor):
    Brinquedos = apps.get_model("core", "Brinquedos")
    for pk, palavras in SIMULADORES.items():
        brinquedo = Brinquedos.objects.filter(pk=pk).first()
        nome = (brinquedo.nome_brinquedo or "").lower() if brinquedo else ""
        if "kids" not in nome or not any(p in nome for p in palavras):
            continue
        if any(getattr(brinquedo, campo) for campo in MEDIDA):
            continue
        Brinquedos.objects.filter(pk=pk).update(**MEDIDA)


class Migration(migrations.Migration):

    dependencies = [("core", "0250_objeto_3d_feito_pela_ia")]

    operations = [migrations.RunPython(preencher, migrations.RunPython.noop)]
