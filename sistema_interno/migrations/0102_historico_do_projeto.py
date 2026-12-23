"""O Histórico do projeto 3D (LEIA-ME-V10, seção 205). Só a tabela nova: a original dos projetos antigos nasce quando eles forem salvos."""

import django.db.models.deletion
from django.conf import settings
from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [
        ("sistema_interno", "0101_orcamento_do_projeto"),
        migrations.swappable_dependency(settings.AUTH_USER_MODEL),
    ]

    operations = [
        migrations.CreateModel(
            name="VersaoDoProjeto",
            fields=[
                ("id", models.BigAutoField(auto_created=True, primary_key=True, serialize=False, verbose_name="ID")),
                ("ativo", models.BooleanField(default=True)),
                ("criacao", models.DateTimeField(auto_now_add=True, null=True)),
                ("atualizado", models.DateTimeField(auto_now=True, null=True)),
                (
                    "tipo",
                    models.CharField(
                        choices=[("original", "Forma original"), ("dia", "Como o dia começou"), ("manual", "Salva à mão"), ("antes", "Antes de voltar"), ("outra", "De outra janela")],
                        max_length=8,
                    ),
                ),
                ("dados", models.JSONField(default=dict)),
                ("planta", models.JSONField(blank=True, default=dict, verbose_name="O desenho de cima")),
                ("resumo", models.JSONField(blank=True, default=dict)),
                ("impressao", models.CharField(max_length=64)),
                ("quando", models.DateTimeField()),
                ("dia", models.DateField(blank=True, null=True)),
                ("criado_por", models.ForeignKey(blank=True, null=True, on_delete=django.db.models.deletion.SET_NULL, related_name="+", to=settings.AUTH_USER_MODEL)),
                ("opcao", models.ForeignKey(blank=True, null=True, on_delete=django.db.models.deletion.CASCADE, related_name="versoes", to="sistema_interno.opcaodoprojeto")),
                ("projeto", models.ForeignKey(on_delete=django.db.models.deletion.CASCADE, related_name="versoes", to="sistema_interno.projetoarquiteto")),
            ],
            options={
                "verbose_name": "Versão do projeto 3D",
                "verbose_name_plural": "Versões dos projetos 3D",
                "ordering": ("-quando", "-id"),
            },
        ),
    ]
