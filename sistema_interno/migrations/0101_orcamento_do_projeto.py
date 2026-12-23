"""A ligação do orçamento com o projeto 3D de onde ele saiu (LEIA-ME-V10, seção 204). Só a tabela nova."""

import django.db.models.deletion
from django.conf import settings
from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [
        ("sistema_interno", "0100_miniatura_da_opcao"),
        migrations.swappable_dependency(settings.AUTH_USER_MODEL),
    ]

    operations = [
        migrations.CreateModel(
            name="OrcamentoDoProjeto",
            fields=[
                (
                    "id",
                    models.BigAutoField(
                        auto_created=True,
                        primary_key=True,
                        serialize=False,
                        verbose_name="ID",
                    ),
                ),
                ("ativo", models.BooleanField(default=True)),
                ("criacao", models.DateTimeField(auto_now_add=True, null=True)),
                ("atualizado", models.DateTimeField(auto_now=True, null=True)),
                ("nome", models.CharField(blank=True, max_length=140)),
                ("de_opcao", models.BooleanField(default=False)),
                (
                    "falta_valor",
                    models.BooleanField(
                        default=False, verbose_name="Falta preencher valor"
                    ),
                ),
                (
                    "criado_por",
                    models.ForeignKey(
                        blank=True,
                        null=True,
                        on_delete=django.db.models.deletion.SET_NULL,
                        related_name="+",
                        to=settings.AUTH_USER_MODEL,
                    ),
                ),
                (
                    "opcao",
                    models.ForeignKey(
                        blank=True,
                        null=True,
                        on_delete=django.db.models.deletion.SET_NULL,
                        related_name="orcamentos",
                        to="sistema_interno.opcaodoprojeto",
                    ),
                ),
                (
                    "orcamento",
                    models.OneToOneField(
                        on_delete=django.db.models.deletion.CASCADE,
                        related_name="do_projeto",
                        to="sistema_interno.orcamento",
                    ),
                ),
                (
                    "projeto",
                    models.ForeignKey(
                        blank=True,
                        null=True,
                        on_delete=django.db.models.deletion.SET_NULL,
                        related_name="orcamentos",
                        to="sistema_interno.projetoarquiteto",
                    ),
                ),
            ],
            options={
                "verbose_name": "Orçamento de projeto 3D",
                "verbose_name_plural": "Orçamentos de projetos 3D",
                "ordering": ("-id",),
            },
        ),
    ]
