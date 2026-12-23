"""O Histórico do projeto 3D (LEIA-ME-V10, seção 205): a forma original e as versões que dá para trazer de volta."""

from __future__ import annotations

from django.conf import settings
from django.db import models

from core.models import Prime

from .models_arquiteto import ProjetoArquiteto
from .models_arquiteto_opcoes import OpcaoDoProjeto


class VersaoDoProjeto(Prime):
    """Uma cópia inteira da planta, do projeto ou de uma opção dele. Quem guarda, junta as iguais e tira as velhas é arquiteto/versoes.py.

    `dados` é o documento já limpo (regras.limpar_documento) e só é lido para
    voltar; a lista usa `planta` (o desenho de cima, pequeno) e `resumo`.
    `impressao` é a impressão digital do documento: a cópia igual não entra
    duas vezes. `dia` marca a versão que era a do projeto quando aquele dia
    começou ("como estava quando abriu hoje").
    """

    class Tipo(models.TextChoices):
        ORIGINAL = "original", "Forma original"
        DIA = "dia", "Como o dia começou"
        MANUAL = "manual", "Salva à mão"
        ANTES = "antes", "Antes de voltar"
        OUTRA = "outra", "De outra janela"

    projeto = models.ForeignKey(ProjetoArquiteto, on_delete=models.CASCADE, related_name="versoes")
    #: Em branco: a versão é do projeto. Com opção, é dela, e sai junto com ela.
    opcao = models.ForeignKey(OpcaoDoProjeto, on_delete=models.CASCADE, null=True, blank=True, related_name="versoes")
    tipo = models.CharField(max_length=8, choices=Tipo.choices)
    dados = models.JSONField(default=dict)
    planta = models.JSONField("O desenho de cima", default=dict, blank=True)
    resumo = models.JSONField(default=dict, blank=True)
    impressao = models.CharField(max_length=64)
    #: De quando é esta planta: a hora em que foi salva, que na original de um projeto antigo é anterior a esta linha.
    quando = models.DateTimeField()
    dia = models.DateField(null=True, blank=True)
    criado_por = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, blank=True, related_name="+")

    class Meta:
        verbose_name = "Versão do projeto 3D"
        verbose_name_plural = "Versões dos projetos 3D"
        ordering = ("-quando", "-id")

    def __str__(self):
        return f"{self.get_tipo_display()} ({self.pk})"
