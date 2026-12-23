"""O orçamento que nasceu de um projeto 3D (LEIA-ME-V10, seção 204): de qual projeto, de qual opção e se ainda falta preço."""

from __future__ import annotations

from django.conf import settings
from django.db import models

from core.models import Prime

from .models_arquiteto import ProjetoArquiteto
from .models_arquiteto_opcoes import OpcaoDoProjeto


class OrcamentoDoProjeto(Prime):
    """A ligação, numa tabela só dela: o orçamento não ganha coluna e continua igual ao que nasce na tela de orçamentos.

    Apagar o projeto não apaga a proposta (`projeto` fica vazio). A versão nova
    de uma proposta herda a ligação (orcamento_do_projeto.herdar).
    """

    projeto = models.ForeignKey(ProjetoArquiteto, on_delete=models.SET_NULL, null=True, blank=True, related_name="orcamentos")
    opcao = models.ForeignKey(OpcaoDoProjeto, on_delete=models.SET_NULL, null=True, blank=True, related_name="orcamentos")
    #: O nome do que foi orçado, como estava no dia: a opção pode mudar de nome ou sair.
    nome = models.CharField(max_length=140, blank=True)
    #: De uma opção guardada, e não do projeto aberto (continua valendo depois que a opção sai).
    de_opcao = models.BooleanField(default=False)
    orcamento = models.OneToOneField("sistema_interno.Orcamento", on_delete=models.CASCADE, related_name="do_projeto")
    #: Nasceu com linha sem preço no cadastro ou sob medida: o 0,00 dela é "falta preencher", não é de graça.
    falta_valor = models.BooleanField("Falta preencher valor", default=False)
    criado_por = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, blank=True, related_name="+")

    class Meta:
        verbose_name = "Orçamento de projeto 3D"
        verbose_name_plural = "Orçamentos de projetos 3D"
        ordering = ("-id",)

    def __str__(self):
        return f"Orçamento {self.orcamento_id} · {self.nome}"
