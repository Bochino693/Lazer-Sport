"""As opções para o cliente (LEIA-ME-V10, seção 201): as plantas que a equipe guarda para mostrar lado a lado."""

from __future__ import annotations

import uuid

from django.conf import settings
from django.db import models

from core.models import Prime

from .arquiteto.armazenamento import caminho_do_arquivo, cofre
from .models_arquiteto import ProjetoArquiteto


class OpcaoDoProjeto(Prime):
    """Uma planta inteira guardada para o cliente escolher, com nome e resumo. Não é o projeto: mexer numa não muda o outro.

    `dados` é o documento do editor e `edicao` conta as gravações dele (a
    mesma guarda contra a aba esquecida do projeto). O cliente só vê o que foi
    mandado para o link: `no_link` (nome, posição, resumo) e `dados_no_link`
    (o 3D, sem notas e sem dados de fábrica). A que saiu da lista com o link
    aberto fica com `ativo=False` até a equipe mandar as de agora.
    """

    projeto = models.ForeignKey(ProjetoArquiteto, on_delete=models.CASCADE, related_name="opcoes")
    nome = models.CharField(max_length=60)
    ordem = models.PositiveSmallIntegerField(default=1)
    dados = models.JSONField(default=dict)
    resumo = models.JSONField("O que tem, para o cliente", default=dict, blank=True)
    edicao = models.PositiveIntegerField(default=1)
    #: De que edição são as fotos e o resumo (0: ainda faltam).
    fotos_da_edicao = models.PositiveIntegerField(default=0)
    no_link = models.JSONField("O que o cliente lê no link", default=dict, blank=True)
    dados_no_link = models.JSONField("O 3D que o cliente abre", default=dict, blank=True)
    gostaram = models.PositiveIntegerField("Quantas visitas marcaram “Gostei desta”", default=0)
    gostou_em = models.DateTimeField(null=True, blank=True)
    criado_por = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, blank=True, related_name="+")

    class Meta:
        verbose_name = "Opção para o cliente"
        verbose_name_plural = "Opções para o cliente"
        ordering = ("ordem", "id")

    def __str__(self):
        return self.nome


class FotoDaOpcao(Prime):
    """Uma foto do 3D da opção, de um ângulo. A nova só vai para o link quando a equipe manda as opções de agora."""

    class Vista(models.TextChoices):
        CHEGA = "chega", "De quem chega"
        ALTO = "alto", "Do alto"
        FUNDO = "fundo", "Do outro lado"

    opcao = models.ForeignKey(OpcaoDoProjeto, on_delete=models.CASCADE, related_name="fotos")
    vista = models.CharField(max_length=8, choices=Vista.choices)
    arquivo = models.FileField(upload_to=caminho_do_arquivo, storage=cofre, max_length=100)
    #: A mesma foto pequena, para as miniaturas (o cliente abre no celular).
    mini = models.FileField(upload_to=caminho_do_arquivo, storage=cofre, max_length=100, blank=True)
    largura = models.PositiveIntegerField(default=0)
    altura = models.PositiveIntegerField(default=0)
    no_link = models.BooleanField(default=False)

    class Meta:
        verbose_name = "Foto da opção"
        verbose_name_plural = "Fotos das opções"
        ordering = ("id",)

    def __str__(self):
        return f"{self.get_vista_display()} {self.pk}"


class LinkDasOpcoes(Prime):
    """O endereço que o cliente abre para ver as opções lado a lado. Trocar o código derruba o endereço antigo."""

    projeto = models.OneToOneField(ProjetoArquiteto, on_delete=models.CASCADE, related_name="link_das_opcoes")
    codigo = models.UUIDField(default=uuid.uuid4, unique=True, editable=False)
    ligado = models.BooleanField(default=False)
    titulo = models.CharField("O título que o cliente lê", max_length=90, blank=True)
    mandado_em = models.DateTimeField(null=True, blank=True)
    visitas = models.PositiveIntegerField(default=0)
    visto_em = models.DateTimeField(null=True, blank=True)

    class Meta:
        verbose_name = "Link das opções"
        verbose_name_plural = "Links das opções"

    def __str__(self):
        return self.titulo or str(self.projeto)
