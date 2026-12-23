"""As tabelas do Arquiteto 3D (LEIA-ME-V10, seção 192). O documento do projeto: arquiteto/motor.js."""

from __future__ import annotations

import re
import uuid

from django.conf import settings
from django.db import models

from core.mapa_estados import UFS
from core.models import Prime
from core.utils import separar_cidade_uf

from .arquiteto.armazenamento import caminho_do_arquivo, cofre


class ProjetoArquiteto(Prime):
    """Um espaço projetado: a sala, os objetos, a conversa e em que pé está.

    `dados` é o documento do editor (a sala e os objetos). `edicao` conta as
    gravações: quem abriu uma cópia velha não apaga o trabalho do outro
    (views_arquiteto.acao_salvar). A lista nunca lê `dados` nem `conversa`
    (podem ter centenas de KB): o que ela mostra está em `resumo`.
    """

    class Situacao(models.TextChoices):
        RASCUNHO = "rascunho", "Em estudo"
        CLIENTE = "cliente", "Com o cliente"
        APROVADO = "aprovado", "Aprovado"
        PRODUCAO = "producao", "Em produção"
        PRONTO = "pronto", "Concluído"
        ARQUIVADO = "arquivado", "Arquivado"

    nome = models.CharField(max_length=140)
    cliente = models.ForeignKey(
        "sistema_interno.Cliente", on_delete=models.SET_NULL, null=True, blank=True, related_name="projetos_arquiteto",
    )
    cliente_nome = models.CharField("Cliente", max_length=140, blank=True)
    local = models.CharField("Cidade ou endereço", max_length=200, blank=True)
    #: A sigla do estado; em branco nos projetos de antes deste campo (o `local` deles já pode trazer a sigla).
    uf = models.CharField("Estado", max_length=2, blank=True, default="")
    situacao = models.CharField(max_length=10, choices=Situacao.choices, default=Situacao.RASCUNHO, db_index=True)
    pedido_do_site = models.ForeignKey(
        "core.PedidoProjeto3D", on_delete=models.SET_NULL, null=True, blank=True, related_name="projetos_arquiteto",
        verbose_name="Pedido antigo do site",
    )
    dados = models.JSONField(default=dict, blank=True)
    conversa = models.JSONField(default=list, blank=True)
    resumo = models.JSONField(default=dict, blank=True)
    capa = models.FileField(upload_to=caminho_do_arquivo, storage=cofre, max_length=100, blank=True)
    edicao = models.PositiveIntegerField(default=1)
    #: A última revisão aprovada (0 = nenhuma); `mudou` diz se o projeto foi mexido depois dela.
    revisao = models.PositiveSmallIntegerField(default=0)
    mudou = models.BooleanField(default=False)
    criado_por = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, blank=True, related_name="+")
    atualizado_por = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, blank=True, related_name="+")
    #: O passeio do cliente: o link só abre com `passeio_ligado`; trocar o código derruba o link antigo.
    codigo = models.UUIDField(default=uuid.uuid4, unique=True, editable=False)
    passeio_ligado = models.BooleanField(default=False)
    passeio_dados = models.JSONField("O que o cliente vê", default=dict, blank=True)
    passeio_em = models.DateTimeField(null=True, blank=True)
    visto_em = models.DateTimeField(null=True, blank=True)
    visitas = models.PositiveIntegerField(default=0)

    class Meta:
        verbose_name = "Projeto do Arquiteto 3D"
        verbose_name_plural = "Projetos do Arquiteto 3D"
        ordering = ("-atualizado", "-id")

    def __str__(self):
        return self.nome

    @property
    def cliente_texto(self):
        """O nome de quem está ligado, como está no cadastro hoje; sem ligação, o que foi digitado."""
        return (self.cliente.nome_cliente if self.cliente_id else "") or self.cliente_nome

    @property
    def local_texto(self):
        """A cidade com o estado: Campinas - SP. O projeto antigo, com a sigla já escrita na cidade, sai como está."""
        local = self.local.strip()
        if not self.uf:
            return local
        if not local:
            return UFS.get(self.uf, self.uf)
        if re.search(rf"[-–/,(\s]\s*{re.escape(self.uf)}\s*\)?$", local, re.IGNORECASE):
            return local
        return f"{local} - {self.uf}"

    @property
    def cidade_e_uf(self):
        """O que vai em cada campo ao editar: o projeto antigo, com "Campinas - SP" num campo só, abre separado."""
        if self.uf:
            return self.local, self.uf
        cidade, uf = separar_cidade_uf(self.local)
        return (cidade, uf) if uf in UFS else (self.local, "")


class ProjetoPublicado(Prime):
    """O projeto na página Projetos do site: uma cópia escolhida pela equipe, com título e texto próprios.

    O nome do projeto costuma ter o cliente dentro; o do site é outro campo.
    `dados` é a cópia do documento na hora de publicar (sem notas e sem os
    dados de fábrica): mexer no projeto depois não muda o site.
    """

    projeto = models.OneToOneField(ProjetoArquiteto, on_delete=models.CASCADE, related_name="publicado")
    visivel = models.BooleanField("Aparece no site", default=True, db_index=True)
    titulo = models.CharField(max_length=90)
    texto = models.TextField(blank=True)
    medidas = models.CharField(max_length=80, blank=True)
    itens = models.JSONField("O que tem", default=list, blank=True)
    ordem = models.PositiveSmallIntegerField("Posição no site", default=50)
    dados = models.JSONField(default=dict, blank=True)
    capa = models.FileField(upload_to=caminho_do_arquivo, storage=cofre, max_length=100, blank=True)
    publicado_em = models.DateTimeField(null=True, blank=True)
    publicado_por = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, blank=True, related_name="+")
    visitas = models.PositiveIntegerField(default=0)

    class Meta:
        verbose_name = "Projeto no site"
        verbose_name_plural = "Projetos no site"
        ordering = ("ordem", "-publicado_em", "-id")

    def __str__(self):
        return self.titulo


class RevisaoProjeto(Prime):
    """O projeto aprovado (R01, R02...): uma cópia que não muda, o PDF de execução e o andamento na fábrica."""

    projeto = models.ForeignKey(ProjetoArquiteto, on_delete=models.CASCADE, related_name="revisoes")
    numero = models.PositiveSmallIntegerField()
    dados = models.JSONField(default=dict)
    resumo = models.JSONField(default=dict, blank=True)
    nota = models.CharField("Observação", max_length=400, blank=True)
    pdf = models.FileField(upload_to=caminho_do_arquivo, storage=cofre, max_length=100, blank=True)
    folhas = models.PositiveSmallIntegerField(default=0)
    aprovado_por = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, blank=True, related_name="+")

    class Meta:
        verbose_name = "Revisão aprovada"
        verbose_name_plural = "Revisões aprovadas"
        ordering = ("-numero",)
        constraints = [models.UniqueConstraint(fields=("projeto", "numero"), name="arquiteto_revisao_unica")]

    def __str__(self):
        return f"{self.projeto} R{self.numero:02d}"

    @property
    def codigo(self):
        return f"R{self.numero:02d}"


class ProcessoFeito(Prime):
    """Um processo de uma estrutura concluído na fábrica: quem marcou e quando."""

    revisao = models.ForeignKey(RevisaoProjeto, on_delete=models.CASCADE, related_name="processos")
    estrutura = models.CharField(max_length=8)
    processo = models.CharField(max_length=8)
    feito_por = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, blank=True, related_name="+")
    observacao = models.CharField(max_length=300, blank=True)

    class Meta:
        verbose_name = "Processo feito"
        verbose_name_plural = "Processos feitos"
        ordering = ("criacao",)
        constraints = [models.UniqueConstraint(fields=("revisao", "estrutura", "processo"), name="arquiteto_processo_unico")]

    def __str__(self):
        return f"{self.revisao} {self.estrutura}/{self.processo}"


class ImagemArquiteto(Prime):
    """Uma imagem do projeto: a foto do lugar, a referência que ensina a Arquiteta ou a imagem realista do Blender."""

    class Tipo(models.TextChoices):
        FOTO = "foto", "Foto do espaço"
        REFERENCIA = "referencia", "Referência"
        IMAGEM = "imagem", "Imagem realista"
        VIDEO = "video", "Vídeo do passeio"

    projeto = models.ForeignKey(ProjetoArquiteto, on_delete=models.CASCADE, null=True, blank=True, related_name="imagens")
    tipo = models.CharField(max_length=10, choices=Tipo.choices, default=Tipo.FOTO, db_index=True)
    arquivo = models.FileField(upload_to=caminho_do_arquivo, storage=cofre, max_length=100)
    legenda = models.CharField(max_length=160, blank=True)
    largura = models.PositiveIntegerField(default=0)
    altura = models.PositiveIntegerField(default=0)
    cantos = models.JSONField("Cantos marcados", default=dict, blank=True)
    #: O que a leitura achou (o estilo, as cores e as ideias da referência; as medidas da foto).
    leitura = models.JSONField(default=dict, blank=True)
    no_passeio = models.BooleanField("O cliente vê no passeio", default=False)
    enviado_por = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, blank=True, related_name="+")

    class Meta:
        verbose_name = "Imagem do Arquiteto 3D"
        verbose_name_plural = "Imagens do Arquiteto 3D"
        ordering = ("criacao", "id")

    def __str__(self):
        return f"{self.get_tipo_display()} {self.pk}"


class ObjetoCriado(Prime):
    """Um objeto 3D novo, em receita (formas com medida e cor), criado na conversa ou à mão.

    `item` liga a receita a um item do catálogo que ainda não tem 3D: ele
    passa a ser desenhado assim em todo projeto, sempre com o aviso de que o
    desenho é ilustrativo.
    """

    nome = models.CharField(max_length=80)
    pedido = models.CharField("O que foi pedido", max_length=600, blank=True)
    receita = models.JSONField(default=dict)
    item = models.CharField("Item do catálogo", max_length=80, blank=True, db_index=True)
    ativo = models.BooleanField(default=True)
    criado_por = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, blank=True, related_name="+")

    class Meta:
        verbose_name = "Objeto 3D criado"
        verbose_name_plural = "Objetos 3D criados"
        ordering = ("nome", "id")

    def __str__(self):
        return self.nome


class ElementoGuardado(Prime):
    """A coleção da equipe: um elemento, um brinquedo ou um conjunto guardado para usar em qualquer projeto.

    `objetos` são objetos do documento (arquiteto/motor.js) em volta do centro
    do conjunto, já conferidos por regras.limpar_conjunto. Usar um guardado
    copia: mudar ou tirar da coleção não mexe em projeto nenhum. A lista da
    tela nunca lê `objetos`: eles vêm quando o cartão aparece.

    DOS PROJETOS (`origem="projeto"`, LEIA-ME-V10, seção 200): cada brinquedo,
    loja e peça criada de um projeto salvo entra aqui sozinho e FICA, mesmo
    que o projeto seja apagado (arquiteto/alimentar.py). `impressao` é a forma
    dele (blocos, medidas, cores): a mesma forma não entra duas vezes. Enquanto
    o projeto está sendo mexido o item acompanha (`firme=False`); depois é fixo.
    O .glb e a foto chegam em seguida, feitos no navegador (arquiteto/fila_3d.py).
    """

    class Origem(models.TextChoices):
        EQUIPE = "equipe", "Guardado pela equipe"
        PROJETO = "projeto", "De um projeto salvo"

    nome = models.CharField(max_length=80)
    objetos = models.JSONField(default=list)
    quantos = models.PositiveSmallIntegerField(default=1)
    largura = models.FloatField(default=0)
    fundo = models.FloatField(default=0)
    altura = models.FloatField(default=0)
    criado_por = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, blank=True, related_name="+")
    origem = models.CharField(max_length=8, choices=Origem.choices, default=Origem.EQUIPE, db_index=True)
    #: O tipo no documento: "area" (brinquedo), "apoio" (loja ou móvel), "criado" (receita da conversa).
    especie = models.CharField(max_length=10, blank=True, default="")
    tema = models.CharField(max_length=40, blank=True, default="")
    impressao = models.CharField("A forma", max_length=64, blank=True, default="", db_index=True)
    #: De onde veio: apagar o projeto não apaga o objeto. `chave` é o id dele no documento (ou "c12", a receita).
    projeto = models.ForeignKey(ProjetoArquiteto, on_delete=models.SET_NULL, null=True, blank=True, related_name="objetos_guardados")
    chave = models.CharField(max_length=60, blank=True, default="")
    firme = models.BooleanField("Forma fechada", default=True)
    #: O produto a que uma pessoa ligou este objeto (o .glb vai para o Objeto 3D dele).
    produto = models.ForeignKey("core.Brinquedos", on_delete=models.SET_NULL, null=True, blank=True, related_name="objetos_guardados")
    arquivo = models.FileField("Arquivo 3D (.glb)", upload_to=caminho_do_arquivo, storage=cofre, max_length=100, blank=True)
    foto = models.FileField("Miniatura", upload_to=caminho_do_arquivo, storage=cofre, max_length=100, blank=True)
    medidas = models.JSONField("Medidas do .glb", default=list, blank=True)
    desenho_ia = models.CharField("Versão do desenho", max_length=80, blank=True, default="")
    ia_ate = models.DateTimeField("Sendo desenhado até", null=True, blank=True)

    class Meta:
        verbose_name = "Elemento guardado"
        verbose_name_plural = "Coleção de elementos"
        ordering = ("-id",)

    def __str__(self):
        return self.nome


class LicaoDoGerador(Prime):
    """O que a equipe ensinou ao gerador: a ideia que ela aprovou, escolheu, misturou ou recusou.

    `dados` é o resumo do que havia nela (regras.limpar_licao): m² de cada área,
    as máquinas, o tema, o conceito e, na recusa, o que não ficou bom. Não leva
    nome de cliente nem o projeto: apagar o projeto não apaga o aprendizado.
    """

    class Tipo(models.TextChoices):
        APROVADO = "aprovado", "Projeto aprovado"
        ESCOLHIDA = "escolhida", "Ideia escolhida"
        MESCLADA = "mesclada", "Ideia feita da mistura"
        RECUSADA = "recusada", "Ideia recusada"

    projeto = models.ForeignKey(ProjetoArquiteto, on_delete=models.SET_NULL, null=True, blank=True, related_name="licoes")
    tipo = models.CharField(max_length=12, choices=Tipo.choices)
    area = models.FloatField("m² da sala", default=0)
    dados = models.JSONField(default=dict)
    criado_por = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, blank=True, related_name="+")

    class Meta:
        verbose_name = "Lição do gerador"
        verbose_name_plural = "Lições do gerador"
        ordering = ("-id",)

    def __str__(self):
        return f"{self.get_tipo_display()} ({self.area:.0f} m²)"
