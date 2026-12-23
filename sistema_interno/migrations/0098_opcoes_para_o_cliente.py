import django.db.models.deletion
import sistema_interno.arquiteto.armazenamento
import uuid
from django.conf import settings
from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [
        ('auth', '__first__'),
        ('sistema_interno', '0097_objetos_dos_projetos'),
    ]

    operations = [
        migrations.CreateModel(
            name='LinkDasOpcoes',
            fields=[
                ('id', models.BigAutoField(auto_created=True, primary_key=True, serialize=False, verbose_name='ID')),
                ('ativo', models.BooleanField(default=True)),
                ('criacao', models.DateTimeField(auto_now_add=True, null=True)),
                ('atualizado', models.DateTimeField(auto_now=True, null=True)),
                ('codigo', models.UUIDField(default=uuid.uuid4, editable=False, unique=True)),
                ('ligado', models.BooleanField(default=False)),
                ('titulo', models.CharField(blank=True, max_length=90, verbose_name='O título que o cliente lê')),
                ('mandado_em', models.DateTimeField(blank=True, null=True)),
                ('visitas', models.PositiveIntegerField(default=0)),
                ('visto_em', models.DateTimeField(blank=True, null=True)),
                ('projeto', models.OneToOneField(on_delete=django.db.models.deletion.CASCADE, related_name='link_das_opcoes', to='sistema_interno.projetoarquiteto')),
            ],
            options={
                'verbose_name': 'Link das opções',
                'verbose_name_plural': 'Links das opções',
            },
        ),
        migrations.CreateModel(
            name='OpcaoDoProjeto',
            fields=[
                ('id', models.BigAutoField(auto_created=True, primary_key=True, serialize=False, verbose_name='ID')),
                ('ativo', models.BooleanField(default=True)),
                ('criacao', models.DateTimeField(auto_now_add=True, null=True)),
                ('atualizado', models.DateTimeField(auto_now=True, null=True)),
                ('nome', models.CharField(max_length=60)),
                ('ordem', models.PositiveSmallIntegerField(default=1)),
                ('dados', models.JSONField(default=dict)),
                ('resumo', models.JSONField(blank=True, default=dict, verbose_name='O que tem, para o cliente')),
                ('edicao', models.PositiveIntegerField(default=1)),
                ('fotos_da_edicao', models.PositiveIntegerField(default=0)),
                ('no_link', models.JSONField(blank=True, default=dict, verbose_name='O que o cliente lê no link')),
                ('dados_no_link', models.JSONField(blank=True, default=dict, verbose_name='O 3D que o cliente abre')),
                ('gostaram', models.PositiveIntegerField(default=0, verbose_name='Quantas visitas marcaram “Gostei desta”')),
                ('gostou_em', models.DateTimeField(blank=True, null=True)),
                ('criado_por', models.ForeignKey(blank=True, null=True, on_delete=django.db.models.deletion.SET_NULL, related_name='+', to=settings.AUTH_USER_MODEL)),
                ('projeto', models.ForeignKey(on_delete=django.db.models.deletion.CASCADE, related_name='opcoes', to='sistema_interno.projetoarquiteto')),
            ],
            options={
                'verbose_name': 'Opção para o cliente',
                'verbose_name_plural': 'Opções para o cliente',
                'ordering': ('ordem', 'id'),
            },
        ),
        migrations.CreateModel(
            name='FotoDaOpcao',
            fields=[
                ('id', models.BigAutoField(auto_created=True, primary_key=True, serialize=False, verbose_name='ID')),
                ('ativo', models.BooleanField(default=True)),
                ('criacao', models.DateTimeField(auto_now_add=True, null=True)),
                ('atualizado', models.DateTimeField(auto_now=True, null=True)),
                ('vista', models.CharField(choices=[('chega', 'De quem chega'), ('alto', 'Do alto'), ('fundo', 'Do outro lado')], max_length=8)),
                ('arquivo', models.FileField(storage=sistema_interno.arquiteto.armazenamento.ArmazenamentoDoArquiteto(), upload_to=sistema_interno.arquiteto.armazenamento.caminho_do_arquivo)),
                ('largura', models.PositiveIntegerField(default=0)),
                ('altura', models.PositiveIntegerField(default=0)),
                ('no_link', models.BooleanField(default=False)),
                ('opcao', models.ForeignKey(on_delete=django.db.models.deletion.CASCADE, related_name='fotos', to='sistema_interno.opcaodoprojeto')),
            ],
            options={
                'verbose_name': 'Foto da opção',
                'verbose_name_plural': 'Fotos das opções',
                'ordering': ('id',),
            },
        ),
    ]
