import hashlib
import hmac
import secrets

from django.db import models
from django.utils import timezone as django_timezone
from django.contrib.auth.models import User
from decimal import Decimal, InvalidOperation, ROUND_HALF_UP
from django.contrib.contenttypes.fields import GenericForeignKey
from django.contrib.contenttypes.models import ContentType
import requests
from core.arquivos_no_banco import MidiaNoBanco
# As buscas de CEP e coordenada saíram junto com o cadastro de cliente:
# quem geocodifica hoje é `sistema_interno.EnderecoCliente.localizar`.


class Prime(models.Model):
    ativo = models.BooleanField(default=True)
    criacao = models.DateTimeField(auto_now_add=True, null=True)
    atualizado = models.DateTimeField(auto_now=True, null=True)

    class Meta:
        abstract = True


class ArquivoNoBanco(models.Model):
    """Um arquivo guardado no nosso banco (LEIA-ME-V10, seção 130): fotos, documentos, notas.

    O nome SEMPRE começa com "banco/" e segue com o caminho de antes (o do
    envio ou o do Cloudinary): o campo de arquivo guarda esse nome, e as
    conferências antigas pelo nome continuam valendo. `publico` diz se sai
    por /midia/banco/ (foto do site); o privado (RH, O.S., nota fiscal) só
    sai pelas views que conferem a permissão. `exata` é falso na cópia de
    reserva que só PARECE a original (a mesma capa, numa versão mais nova do
    repositório): o espelho troca pela original quando o Cloudinary voltar.
    Ver core/arquivos_no_banco.py.
    """

    nome = models.CharField(max_length=255, unique=True)
    conteudo = models.BinaryField()
    tipo = models.CharField(max_length=100, default="application/octet-stream")
    tamanho = models.PositiveIntegerField(default=0)
    sha256 = models.CharField(max_length=64, db_index=True)
    publico = models.BooleanField(default=True)
    origem = models.CharField(max_length=24, blank=True, default="",
                              help_text="envio, cloudinary, copia_local, zip...")
    exata = models.BooleanField(default=True)
    criado_em = models.DateTimeField(auto_now_add=True)

    class Meta:
        verbose_name = "Arquivo no banco"
        verbose_name_plural = "Arquivos no banco"

    def __str__(self):
        return self.nome


class SinalDoSite(models.Model):
    """Um aviso entre os processos do site (LEIA-ME-V10, seção 131).

    O cache das telas mora na memória de cada processo. Quando um deles (a
    restauração das fotos, a importação do ZIP, um comando) troca o que as
    telas mostram, grava aqui uma versão nova; cada processo do site confere
    a versão a cada minuto e, se mudou, recomeça o próprio cache. Ver
    core/sinais.py.
    """

    chave = models.CharField(max_length=40, unique=True)
    versao = models.BigIntegerField(default=0)
    atualizado_em = models.DateTimeField(auto_now=True)

    class Meta:
        verbose_name = "Sinal entre processos"
        verbose_name_plural = "Sinais entre processos"

    def __str__(self):
        return f"{self.chave} = {self.versao}"


class EnderecoEmpresa(Prime):
    nome = models.CharField(max_length=100, default="Fabrica do Pery")

    telefone = models.CharField(
        max_length=20,
        null=True,
        blank=True
    )

    cep = models.CharField(max_length=9)
    rua = models.CharField(max_length=255)
    numero = models.CharField(max_length=20)
    complemento = models.CharField(max_length=255, blank=True, null=True)
    bairro = models.CharField(max_length=100)
    cidade = models.CharField(max_length=100)
    estado = models.CharField(max_length=2)

    latitude = models.DecimalField(
        max_digits=50, decimal_places=30, null=True, blank=True
    )
    longitude = models.DecimalField(
        max_digits=50, decimal_places=30, null=True, blank=True
    )

    def __str__(self):
        return f"{self.nome} - {self.cidade}/{self.estado}"


import re
from django.core.exceptions import ValidationError
from django.core.validators import MaxValueValidator, MinValueValidator, RegexValidator
from django.db import models
from django.contrib.auth.models import User
from django.db.models import UniqueConstraint

from .jogos_emulador import escolhas_de_sistema as _escolhas_de_sistema


def validar_telefone(value):
    padrao = r'^\(\d{2}\)\d{4,5}-\d{4}$'
    if not re.match(padrao, value):
        raise ValidationError(
            "Telefone deve estar no formato (11)91234-5678 ou (11)1234-5678"
        )


class ClientePerfil(models.Model):
    user = models.OneToOneField(
        User,
        on_delete=models.CASCADE,
        related_name="perfil"
    )

    nome_completo = models.CharField(
        max_length=150,
        blank=True,
        null=True
    )

    telefone = models.CharField(
        max_length=15,
        validators=[validar_telefone],
        blank=True,
        null=True
    )

    criado_em = models.DateTimeField(auto_now_add=True)

    def __str__(self):
        if self.user:
            return self.user.username
        return f"Perfil #{self.id}"

    def clean(self):
        """
        Evita duplicidade de perfil para o mesmo usuário/email
        """
        if not self.user:
            return

        if ClientePerfil.objects.filter(
                user__username=self.user.username,
                user__email=self.user.email
        ).exclude(pk=self.pk).exists():
            raise ValidationError(
                "Já existe um perfil com esse usuário e email."
            )

    class Meta:
        verbose_name = "Perfil de Cliente"
        verbose_name_plural = "Perfis de Clientes"


class ImagensSite(Prime):
    imagem = models.ImageField(upload_to='imagens_site', blank=True, null=True)

    def __str__(self):
        return f'Imagem {self.id}'

    class Meta:
        verbose_name = "Imagem do Site"
        verbose_name_plural = "Imagens do Site"


# O CADASTRO DE CLIENTE NÃO MORA MAIS AQUI.
#
# Havia uma classe `Clientes` neste arquivo cuja única razão de existir era
# pôr um alfinete no mapa da página inicial. O painel interno tinha a sua,
# com contato, documento e histórico -- e o mesmo buffet precisava ser
# digitado nos dois lugares, sem nada que obrigasse os dois cadastros a
# concordarem. Na prática, o mapa mostrava o endereço antigo enquanto a
# proposta saía com o novo.
#
# Agora existe um cadastro só, `sistema_interno.Cliente`, e a vitrine o LÊ:
# `publicar_no_mapa` diz se o alfinete aparece e o endereço do
# estabelecimento diz onde. A mudança e o transporte das linhas antigas
# estão na migração `sistema_interno/0020_cliente_unico.py`.


class CategoriasBrinquedos(Prime):
    imagem_categoria = models.ImageField(upload_to='categorias/',
                                         null=True, blank=False,
                                         unique=True, storage=MidiaNoBanco())
    nome_categoria = models.CharField(max_length=150, null=True, blank=True)

    def __str__(self):
        return self.nome_categoria

    class Meta:
        verbose_name = "Categoria de Produto"
        verbose_name_plural = "Categorias de Produtos"


class TagsBrinquedos(Prime):
    nome_tags = models.CharField(max_length=180)

    def __str__(self):
        return self.nome_tags

    class Meta:
        verbose_name = "Tag"
        verbose_name_plural = "Tags"


class Estabelecimentos(Prime):
    nome_estabelecimento = models.CharField(max_length=180)
    imagem_estabelecimento = models.ImageField(upload_to='estabelecimentos/',
                                               null=True,
                                               blank=True,
                                               storage=MidiaNoBanco())

    def __str__(self):
        return self.nome_estabelecimento

    class Meta:
        verbose_name = "Estabelecimentos"
        verbose_name_plural = "Estabelecimentos"


def parse_metro(value):
    """
    Converte entradas como "2,19" ou "2.19" ou 2.19 para Decimal('2.19').
    Retorna None se value for None ou vazio.
    Lança InvalidOperation/ValueError se impossível converter.
    """
    if value is None or (isinstance(value, str) and value.strip() == ""):
        return None

    # Se já for Decimal or float or int — converte diretamente
    if isinstance(value, Decimal):
        return value
    if isinstance(value, (int, float)):
        return Decimal(str(value))

    # string: substituir vírgula por ponto, remover espaços
    if isinstance(value, str):
        normalized = value.strip().replace(",", ".")
        try:
            return Decimal(normalized)
        except InvalidOperation:
            raise InvalidOperation(f"Não foi possível converter '{value}' para Decimal.")

    # tipo não esperado
    raise ValueError("Tipo de valor inesperado para parse_metro")


# Substitua as classes Brinquedos e ImagemBrinquedo em core/models.py

class Brinquedos(Prime):
    nome_brinquedo = models.CharField(max_length=150)
    imagem_brinquedo = models.ImageField(
        upload_to="imagens_brinquedos",
        blank=True,
        null=True,
        storage=MidiaNoBanco(),
    )
    descricao = models.CharField(max_length=999)
    valor_brinquedo = models.DecimalField(
        max_digits=10,
        decimal_places=2,
        null=True,
        blank=True,
    )
    # Até quantas vezes SEM JUROS no cartão (LEIA-ME seções 99 e 185: de 1 a 12).
    # Vazio: o padrão do site (6x). Acima disso, com juros (core/parcelas_texto.py).
    parcelas_sem_juros = models.PositiveSmallIntegerField(
        "Parcelas sem juros no cartão", null=True, blank=True,
        validators=[MinValueValidator(1), MaxValueValidator(12)],
        help_text="Vazio: o padrão do site (6x). Acima disso, com juros.",
    )
    # O 12x SEM ACRÉSCIMO (LEIA-ME seção 185): ligado, o cartão custa o mesmo
    # que o Pix (sem os 12%) -- a Lazer & Sport assume a taxa do cartão.
    cartao_sem_acrescimo = models.BooleanField(
        "Sem acréscimo do cartão", default=False,
        help_text="Ligado: o cartão custa o mesmo que o Pix; a Lazer & Sport assume a taxa do cartão.",
    )

    @property
    def sem_juros_no_cartao(self):
        from .parcelas_texto import sem_juros_do_objeto

        return sem_juros_do_objeto(self)
    avaliacao = models.DecimalField(
        decimal_places=2,
        max_digits=6,
    )
    # O ADESIVO PADRÃO (LEIA-ME 72): todo brinquedo tem um, com as fotos das posições e o 3D
    # (core.models.VarianteAdesivo). O card, a capa, a Arena e o cadastro usam o dele.
    adesivo_padrao = models.ForeignKey(
        "VarianteAdesivo",
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="+",
        verbose_name="Adesivo padrão",
    )
    # A CAPA SEM FUNDO (LEIA-ME 72: "de forma alguma use as fotos de fundo branco"): quando a capa
    # (`imagem_brinquedo`) era uma foto sem fundo e o brinquedo tem uma com fundo, a capa passa a
    # ser a com fundo e a de antes fica guardada aqui (e como recorte para artes, na galeria).
    capa_sem_fundo = models.CharField(
        max_length=255,
        blank=True,
        default="",
        verbose_name="Capa de antes, sem fundo",
        help_text="A capa sem fundo que saiu do site (guardada para as artes; core.conferir_fotos).",
    )

    exibir_na_loja = models.BooleanField(
        default=False,
        help_text=(
            "Marque para este brinquedo aparecer também na Loja. "
            "Peças de reposição, promoções e combos entram na Loja "
            "automaticamente; brinquedos não -- só os marcados aqui."
        ),
    )

    # O AJUSTE DAS CURTIDAS. O número que o site mostra é o de curtidas de
    # verdade (Favorito) MAIS este ajuste, que o superadministrador define
    # na tela Curtidas e desejos do painel -- para dar o empurrão inicial
    # num lançamento ou corrigir um número inflado. Pode ser negativo; o
    # total nunca fica abaixo de zero (core/favoritos.py).
    ajuste_curtidas = models.IntegerField(
        default=0,
        verbose_name="Ajuste de curtidas",
        help_text="Somado às curtidas de verdade no número que o site mostra. Pode ser negativo.",
    )

    # O KIT ELETRÔNICO É UM PRODUTO (LEIA-ME seções 105 e 107). O dono, ao
    # ver o kit numa vitrine à parte: "vc criou outra sub section e nem sei se
    # outro objeto, mas eles devem estar junto com os produtos". O kit é a
    # parte elétrica de uma máquina, sem a máquina, e mora no MESMO objeto das
    # máquinas: as mesmas grades (home, /brinquedos/, loja, categorias,
    # busca), a mesma página, o mesmo carrinho e a mesma tela do painel. O que
    # ele tem a mais: a máquina em que é instalado (a página dela chama para
    # ele) e a lista do que vem dentro (`ComponenteKit`).
    # COM OU SEM MOEDEIRO (LEIA-ME-V10, seção 143). O dono: "os moedeiros nas
    # máquinas, que não são brinquedões, arenas esportivas nem esses
    # brinquedões grandes, têm dois preços com moedeiro ou sem". O preço do
    # cadastro é o SEM moedeiro; o com moedeiro é ele + um acréscimo único
    # (sistema_interno.DadosContrato.acrescimo_moedeiro). Vazio = a regra
    # decide (máquina aceita; brinquedão, kit e peça não --
    # sistema_interno/moedeiro.py); "sim" e "nao" são a palavra da Gestão
    # para ESTA máquina.
    MOEDEIRO_OPCOES = (("", "Pela regra (máquina oferece, brinquedão não)"), ("sim", "Oferece o sistema de ficha"), ("nao", "Não oferece o sistema de ficha"))
    moedeiro = models.CharField(
        "Sistema de ficha", max_length=3, blank=True, default="", choices=MOEDEIRO_OPCOES,
        help_text="Vazio: a regra decide. O preço com sistema de ficha é o do cadastro mais o acréscimo único.",
    )
    eh_kit = models.BooleanField(
        "É um kit eletrônico",
        default=False,
        db_index=True,
        help_text="A parte eletrônica de uma máquina, sem a máquina: o card ganha o selo \"Kit\" e a página, \"O que vem no kit\".",
    )
    maquina = models.ForeignKey(
        "self",
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="kits_eletronicos",
        verbose_name="Máquina do kit",
        help_text="A máquina em que o kit é instalado (a página dela chama para o kit).",
    )
    # O número da peça-kit de antes da migração 0212: /kits/<este>/ e
    # /pecas/<este>/ (links, Google, pedidos antigos) levam para o produto.
    id_kit_antigo = models.PositiveIntegerField(
        "Número do kit antigo",
        null=True,
        blank=True,
        db_index=True,
        editable=False,
        help_text="O número da peça-kit de antes (LEIA-ME 107): o endereço antigo leva para cá.",
    )

    categorias_brinquedos = models.ManyToManyField(
        CategoriasBrinquedos,
        related_name="brinquedos",
    )
    tags = models.ManyToManyField(
        TagsBrinquedos,
        related_name="brinquedos_tags",
    )

    estabelecimentos = models.ManyToManyField(
        Estabelecimentos,
        related_name="brinquedos",
        blank=True,
    )

    voltz = models.CharField(max_length=10)

    altura_m = models.DecimalField(
        max_digits=6,
        decimal_places=2,
        blank=True,
        null=True,
    )
    largura_m = models.DecimalField(
        max_digits=6,
        decimal_places=2,
        blank=True,
        null=True,
    )
    profundidade_m = models.DecimalField(
        max_digits=6,
        decimal_places=2,
        blank=True,
        null=True,
    )

    @property
    def dimensoes_m(self):
        """"Altura 2 m × Largura 3 m × Profundidade 3 m".

        Saía como "Altura 2.00m x Largura 3.00m": ponto decimal, que em
        português se lê como separador de milhar, e sem espaço antes da
        unidade. Isso ia direto para a proposta impressa do cliente. A
        regra de escrita mora em `core/formatos.py`, com a do dinheiro.
        """
        from .formatos import dimensoes

        return dimensoes(self.altura_m, self.largura_m, self.profundidade_m) or None

    @property
    def disponivel_na_loja(self):
        """À venda na loja online: marcado para a Loja e com preço.

        É a mesma regra do catálogo e da página do produto. Só o que está
        à venda mostra preço; o resto é projeto sob orçamento.
        """
        return bool(self.exibir_na_loja and self.valor_brinquedo and self.valor_brinquedo > 0)

    @property
    def metros_cubicos(self):
        if self.altura_m and self.largura_m and self.profundidade_m:
            a = float(self.altura_m)
            l = float(self.largura_m)
            p = float(self.profundidade_m)
            return round(a * l * p, 6)
        return None

    @property
    def volume_formatado(self):
        if self.metros_cubicos is None:
            return None

        from .formatos import medida

        return medida(self.metros_cubicos, "m³")

    @property
    def imagens_ordenadas(self):
        """A galeria pública: as fotos das POSIÇÕES do adesivo padrão (LEIA-ME 72).

        Uma foto por posição (a frente, em 3/4, os lados, o verso, de cima),
        na ordem das posições: `galeria_publica`. A de fundo branco (a de
        estúdio de antes da capa em cena, `papel_na_capa = "original"`) e o
        recorte para artes ficam guardados, fora do site. As fotos dos outros
        adesivos estão em `variantes.adesivos_da_pagina` (a página troca).

        Com a galeria já trazida (`prefetch_related("imagens_brinquedo")`,
        como a página do brinquedo faz), a conta é feita na memória: o
        `.filter()` sobre o related manager montava uma consulta nova e
        jogava o prefetch fora. Mesma regra, mesma ordem.
        """
        return galeria_publica(self.imagens_brinquedo.all(), self.adesivo_padrao_id)

    @property
    def imagem_perfil(self):
        """Imagem PERFIL / FRENTE, usada como capa em todo o sistema."""
        cache = getattr(self, "_prefetched_objects_cache", {})
        fotos_cache = cache.get("imagens_brinquedo")

        if fotos_cache is not None:
            perfil = next(
                (
                    foto
                    for foto in sorted(fotos_cache, key=lambda item: (item.ordem, item.id))
                    if getattr(foto, "tipo", None) == "perfil"
                    and getattr(foto, "imagem", None)
                    and self.e_do_padrao(foto)
                    and getattr(foto, "papel_na_capa", "") not in ImagemBrinquedo.PAPEIS_FORA_DO_SITE
                ),
                None,
            )
        else:
            # a capa é a frente do adesivo PADRÃO (o Alienígenas também tem a dele)
            perfil = (
                self.imagens_brinquedo
                .filter(tipo="perfil")
                .filter(models.Q(variante__isnull=True) | models.Q(variante_id=self.adesivo_padrao_id))
                .exclude(papel_na_capa__in=ImagemBrinquedo.PAPEIS_FORA_DO_SITE)
                .order_by("ordem", "id")
                .first()
            )

        if perfil and perfil.imagem:
            return perfil.imagem

        # Compatibilidade temporária com registros antigos.
        if self.imagem_brinquedo:
            return self.imagem_brinquedo

        if fotos_cache is not None:
            primeira = next(
                (
                    foto
                    for foto in sorted(
                        fotos_cache,
                        key=lambda item: (item.ordem, item.id),
                    )
                    if getattr(foto, "imagem", None)
                    and getattr(foto, "papel_na_capa", "") not in ImagemBrinquedo.PAPEIS_FORA_DO_SITE
                ),
                None,
            )
        else:
            # (nunca a foto sem fundo: o recorte e a de fundo branco ficam fora do site)
            primeira = (self.imagens_brinquedo.exclude(papel_na_capa__in=ImagemBrinquedo.PAPEIS_FORA_DO_SITE)
                        .order_by("ordem", "id").first())

        if primeira and primeira.imagem:
            return primeira.imagem
        return None

    @property
    def imagem_catalogo(self):
        """Capa oficial do brinquedo: PERFIL / FRENTE."""
        return self.imagem_perfil

    def sincronizar_imagem_legada_com_galeria(self):
        """Mantém o campo legado sincronizado com a imagem PERFIL."""
        if not self.pk or not self.imagem_brinquedo:
            return None

        principal = (
            self.imagens_brinquedo
            .filter(tipo="perfil")
            .filter(models.Q(variante__isnull=True) | models.Q(variante_id=self.adesivo_padrao_id))
            .order_by("ordem", "id")
            .first()
        )

        fora = ImagemBrinquedo.PAPEIS_FORA_DO_SITE
        if principal is not None and principal.papel_na_capa in fora:
            # A FRENTE É UMA FOTO SEM FUNDO (o recorte para artes, LEIA-ME 72): ela nunca é
            # trocada por cima (o arquivo dela continua guardado). A capa é ela mesma (o
            # brinquedo ainda não tem foto com fundo) ou uma foto com fundo da galeria (a
            # capa que core.conferir_fotos pôs): nada a fazer. A capa é um arquivo novo (a
            # pessoa mandou outra frente): a sem fundo sai da posição e a nova entra.
            capa = self.imagem_brinquedo.name
            if principal.imagem.name == capa or self.imagens_brinquedo.filter(imagem=capa).exists():
                return principal
            ImagemBrinquedo.objects.filter(pk=principal.pk).update(tipo=None)
            principal = None

        if principal is None:
            # Só adota uma foto antiga que ainda não foi classificada.
            # Sem esse filtro, uma galeria sem PERFIL transformava o
            # verso (ou um lado) do brinquedo na capa do catálogo.
            principal = (
                self.imagens_brinquedo
                .filter(tipo__isnull=True, ordem=1)
                .exclude(papel_na_capa__in=fora)
                .first()
            )

        if principal is None:
            return ImagemBrinquedo.objects.create(
                brinquedo=self,
                imagem=self.imagem_brinquedo.name,
                tipo="perfil",
                ordem=1,
                texto_alternativo=(
                    f"Perfil / frente de {self.nome_brinquedo}"
                ),
            )

        campos = []

        if principal.tipo != "perfil":
            principal.tipo = "perfil"
            campos.append("tipo")

        if principal.ordem != 1:
            principal.ordem = 1
            campos.append("ordem")

        if principal.imagem.name != self.imagem_brinquedo.name:
            principal.imagem = self.imagem_brinquedo.name
            campos.append("imagem")

        if not principal.texto_alternativo:
            principal.texto_alternativo = (
                f"Perfil / frente de {self.nome_brinquedo}"
            )
            campos.append("texto_alternativo")

        if campos:
            campos.append("atualizado")
            principal.save(update_fields=campos)

        return principal

    # ------------------------------------------------------------------
    # O KIT ELETRÔNICO (LEIA-ME seção 107)
    # ------------------------------------------------------------------
    @classmethod
    def kits_da_vitrine(cls):
        """Os kits eletrônicos que o site mostra, com a máquina e os itens já juntos."""
        return (
            cls.objects.filter(ativo=True, eh_kit=True)
            .select_related("maquina")
            .prefetch_related(
                # o item ligado a uma peça avulsa (o Cabo HDMI) já vem com ela
                models.Prefetch("componentes_kit", queryset=ComponenteKit.objects.select_related("peca")),
            )
            .order_by("nome_brinquedo", "id")
        )

    @property
    def resumo_do_kit(self):
        """A lista curta do card: "7 itens: TV Box, Barra com 5 sensores, Câmera…" ("" fora do kit)."""
        if not self.eh_kit:
            return ""
        from .kits import resumo_dos_itens

        return resumo_dos_itens(self.componentes_kit.all())

    def __str__(self):
        return self.nome_brinquedo

    def save(self, *args, **kwargs):
        super().save(*args, **kwargs)
        # todo brinquedo nasce com o adesivo padrão (LEIA-ME 72)
        if not self.adesivo_padrao_id:
            adesivo_padrao_de(self)

    def e_do_padrao(self, foto):
        """A foto é do adesivo padrão? (a sem adesivo, de antes, conta como dele)"""
        return foto.variante_id in (None, self.adesivo_padrao_id)

    class Meta:
        verbose_name = "Brinquedo"
        verbose_name_plural = "Brinquedos"


class ImagemBrinquedo(Prime):
    TIPO_PERFIL = "perfil"
    TIPO_VERSO = "verso"
    TIPO_LADO_DIREITO = "lado_direito"
    TIPO_LADO_ESQUERDO = "lado_esquerdo"
    # as posições a mais que saem do 3D de cada adesivo (LEIA-ME 72)
    TIPO_TRES_QUARTOS = "tres_quartos"
    TIPO_DE_CIMA = "de_cima"

    TIPO_CHOICES = (
        (TIPO_PERFIL, "Perfil / Frente"),
        (TIPO_VERSO, "Verso / Costas"),
        (TIPO_LADO_DIREITO, "Lado direito"),
        (TIPO_LADO_ESQUERDO, "Lado esquerdo"),
        (TIPO_TRES_QUARTOS, "Em 3/4"),
        (TIPO_DE_CIMA, "De cima"),
    )

    # A capa em cena dos produtos do catálogo (core/capas_catalogo.py, o comando
    # `capas_em_cena`): a foto em cena vira a capa ("perfil") e a capa de antes
    # fica na galeria, sem tipo, marcada como a original -- é ela que o
    # `--desfazer` põe de volta. A OUTRA ARTE do mesmo brinquedo (LEIA-ME 72:
    # o Air Game Kids com os Alienígenas, o Basquete Home com os Quadrinhos):
    # as fotos da ficha que foi juntada a ele, na galeria depois das dele.
    # O RECORTE PARA ARTES (LEIA-ME 72): a foto sem fundo (branco ou
    # transparente) fica guardada no adesivo, para as artes, e só aparece no
    # painel (para baixar): nunca na galeria, no card, no giro, no destaque ou
    # nas miniaturas do 3D. A "original" (fundo branco, de estúdio) também não
    # aparece mais no site. Nenhuma das duas é apagada. Fora disso, vazio.
    PAPEL_CENA = "cena"
    PAPEL_ORIGINAL = "original"
    PAPEL_OUTRA_ARTE = "outra_arte"
    PAPEL_RECORTE = "recorte"
    PAPEL_CHOICES = (
        (PAPEL_CENA, "A capa em cena"),
        (PAPEL_ORIGINAL, "A capa de antes da cena"),
        (PAPEL_OUTRA_ARTE, "Outra arte do mesmo brinquedo"),
        (PAPEL_RECORTE, "Recorte para artes (sem fundo: só no painel)"),
    )
    #: Os papéis que ficam fora do site (guardados; o painel mostra para baixar).
    PAPEIS_FORA_DO_SITE = (PAPEL_ORIGINAL, PAPEL_RECORTE)

    brinquedo = models.ForeignKey(
        Brinquedos,
        on_delete=models.CASCADE,
        related_name="imagens_brinquedo",
        verbose_name="Brinquedo",
    )
    imagem = models.ImageField(
        upload_to="imagens_brinquedos/galeria/",
        storage=MidiaNoBanco(),
        verbose_name="Imagem",
    )
    tipo = models.CharField(
        max_length=20,
        choices=TIPO_CHOICES,
        null=True,
        blank=True,
        db_index=True,
        verbose_name="Tipo da imagem",
    )
    ordem = models.PositiveSmallIntegerField(
        default=1,
        verbose_name="Posição na galeria",
        help_text="A ordem visual é definida pelo tipo da imagem.",
        db_index=True,
    )
    texto_alternativo = models.CharField(
        max_length=180,
        blank=True,
        verbose_name="Descrição da imagem",
        help_text="Descreva o que aparece na foto para acessibilidade e busca.",
    )
    # a conferência do fundo (core.conferir_fotos): "" ainda não conferida; "com" ou "sem" fundo
    FUNDO_CHOICES = (("", "Não conferida"), ("com", "Com fundo"), ("sem", "Sem fundo"))
    fundo = models.CharField(
        max_length=3,
        choices=FUNDO_CHOICES,
        blank=True,
        default="",
        verbose_name="Fundo",
        help_text="Conferido sozinho (core.conferir_fotos): a foto sem fundo vira recorte para artes.",
    )
    papel_na_capa = models.CharField(
        max_length=10,
        choices=PAPEL_CHOICES,
        blank=True,
        default="",
        verbose_name="Papel na capa em cena",
        help_text="A capa em cena e a capa de antes dela (capas_em_cena); o recorte para artes (sem fundo, só no painel).",
    )
    # a foto de um ADESIVO do produto (LEIA-ME 72: os Alienígenas do Air Game Kids); vazio, do produto
    variante = models.ForeignKey(
        "VarianteAdesivo",
        on_delete=models.CASCADE,
        null=True,
        blank=True,
        related_name="fotos",
        verbose_name="Adesivo",
        help_text="A foto de um adesivo do produto (a outra arte); vazio, a foto do próprio produto.",
    )

    def __str__(self):
        tipo = self.get_tipo_display() if self.tipo else f"Foto {self.ordem}"
        return f"{self.brinquedo} — {tipo}"

    @property
    def fora_do_site(self):
        """A foto sem fundo (o recorte para artes) e a de fundo branco: guardadas, só no painel."""
        return self.papel_na_capa in self.PAPEIS_FORA_DO_SITE

    def save(self, *args, **kwargs):
        # a foto nova sem adesivo é do adesivo padrão do brinquedo (LEIA-ME 72)
        if not self.variante_id and self.brinquedo_id:
            self.variante = adesivo_padrao_de(self.brinquedo)
        super().save(*args, **kwargs)

    class Meta:
        verbose_name = "Imagem de Brinquedo"
        verbose_name_plural = "Imagens de Brinquedos"
        ordering = ["ordem", "id"]
        indexes = [
            models.Index(
                fields=["brinquedo", "ordem"],
                name="img_brinquedo_ordem_idx",
            )
        ]
        constraints = [
            # uma foto por POSIÇÃO em cada adesivo (o Astronautas e o Alienígenas têm a frente deles)
            models.UniqueConstraint(
                fields=["variante", "tipo"],
                name="uniq_imagem_adesivo_tipo",
                condition=models.Q(tipo__isnull=False),
            )
        ]




def _armazenamento_3d():
    # chamado pelo campo (e não na hora do import): a escolha acompanha o
    # settings de cada ambiente, inclusive o dos testes
    from .objetos_3d import armazenamento

    return armazenamento()


#: A ordem das posições na galeria (a frente primeiro).
ORDEM_DAS_POSICOES = {"perfil": 0, "tres_quartos": 1, "lado_direito": 2, "lado_esquerdo": 3, "verso": 4, "de_cima": 5}
#: Quantas fotos a galeria de um adesivo mostra (uma por posição).
FOTOS_POR_ADESIVO = 6


def galeria_publica(fotos, padrao_id=None, adesivo_id=None):
    """As fotos das POSIÇÕES de um adesivo do brinquedo (LEIA-ME 72), na ordem das posições.

    `adesivo_id`: o adesivo; sem ele, o padrão (`padrao_id`; a foto ainda sem
    adesivo conta como dele). Só as fotos com posição (`tipo`), como antes ("a
    galeria pública tipada"): as outras ficam guardadas, no painel. NUNCA a
    foto sem fundo: a de fundo branco (`papel_na_capa = "original"`, a de
    estúdio de antes da capa em cena) e o recorte para artes (`"recorte"`,
    marcado sozinho por core.conferir_fotos) ficam no banco, mas não
    aparecem -- a não ser que o adesivo não tenha NENHUMA foto com fundo: aí
    a galeria mostra o que tem (o card não fica vazio) e o painel avisa
    "precisa de foto com fundo". Funciona com as fotos já na memória.
    """
    if adesivo_id is None:
        def do_adesivo(foto):
            return getattr(foto, "variante_id", None) in (None, padrao_id)
    else:
        def do_adesivo(foto):
            return getattr(foto, "variante_id", None) == adesivo_id
    do_adesivo_todas = [foto for foto in fotos if do_adesivo(foto) and getattr(foto, "imagem", None)]
    # A FOTO QUE SÓ O CLOUDINARY TINHA (fora do ar, seção 133) sai da galeria enquanto não volta: o
    # adesivo Preto do Boliche Virtual não vira o quadro "Foto em atualização" entre as fotos boas.
    # Conta de texto (core.fotos.foto_disponivel): nenhuma consulta. Se NENHUMA sai, fica o que há.
    from .fotos import foto_disponivel

    no_ar = [foto for foto in do_adesivo_todas if foto_disponivel(foto.imagem)]
    if no_ar:
        do_adesivo_todas = no_ar
    fotos = [
        foto for foto in do_adesivo_todas
        if foto.tipo and getattr(foto, "papel_na_capa", "") not in ImagemBrinquedo.PAPEIS_FORA_DO_SITE
    ]
    if not fotos:
        # NENHUMA FOTO COM FUNDO: mostra o que tem (o card e a página não ficam vazios); o painel
        # avisa "precisa de foto com fundo" (core.conferir_fotos.sem_foto_com_fundo)
        fotos = [foto for foto in do_adesivo_todas
                 if foto.tipo or getattr(foto, "papel_na_capa", "") in ImagemBrinquedo.PAPEIS_FORA_DO_SITE]
    fotos.sort(key=lambda foto: (ORDEM_DAS_POSICOES.get(foto.tipo, 9), foto.ordem, foto.id))
    vistas, saida = set(), []
    for foto in fotos:  # uma por posição (a de antes da 0181 e a do adesivo, a primeira)
        if not foto.tipo or foto.tipo not in vistas:
            vistas.add(foto.tipo)
            saida.append(foto)
    return saida[:FOTOS_POR_ADESIVO]


def adesivo_padrao_de(brinquedo):
    """O adesivo padrão do brinquedo (cria o "Padrão" se ele ainda não tem). Todo brinquedo tem um."""
    if brinquedo.adesivo_padrao_id:
        return brinquedo.adesivo_padrao
    variante = VarianteAdesivo.objects.filter(brinquedo=brinquedo, padrao=True).order_by("ordem", "id").first()
    if variante is None:
        variante = VarianteAdesivo.objects.create(brinquedo=brinquedo, nome="Padrão", slug="padrao", ordem=1, padrao=True)
    Brinquedos.objects.filter(pk=brinquedo.pk).update(adesivo_padrao=variante)
    brinquedo.adesivo_padrao = variante
    return variante


class VarianteAdesivo(Prime):
    """Um ADESIVO do produto: a mesma máquina com outra arte (LEIA-ME, seção 72).

    O cliente: "DEVE MUDAR A ESTRUTURA DOS OBJETOS, DEIXAR SOMENTE UM MAS COM O
    OUTRO ADESIVO E SEU RESPECTIVO OBJETO 3D". O produto é UM objeto (um
    `Brinquedos`); cada adesivo é dele, com:
      * as FOTOS dele: as `ImagemBrinquedo` do produto com `variante` = este;
      * o 3D dele: o .glb enviado (`arquivo_3d`) ou o do site
        (`arquivo_estatico_3d`), com o código, as cores e as medidas. O
        adesivo padrão usa as fotos e o 3D do próprio produto.
    `id_antigo`: o id do produto à parte que este adesivo era (o Air Game Kids
    Alienígenas #54...), que foi juntado ao produto e apagado: o endereço
    antigo redireciona para cá.
    """

    brinquedo = models.ForeignKey(
        Brinquedos,
        on_delete=models.CASCADE,
        related_name="variantes_adesivo",
        verbose_name="Produto",
    )
    nome = models.CharField(max_length=60, verbose_name="Adesivo", help_text="Como aparece na escolha: \"Alienígenas\".")
    slug = models.SlugField(max_length=60, verbose_name="No endereço", help_text="?adesivo=<este> abre a página neste adesivo.")
    ordem = models.PositiveSmallIntegerField(default=1, verbose_name="Ordem")
    padrao = models.BooleanField(default=False, verbose_name="Padrão", help_text="O adesivo que a página abre.")
    arquivo_3d = models.FileField(
        upload_to="objetos_3d/",
        storage=_armazenamento_3d,
        blank=True,
        verbose_name="Arquivo 3D (.glb)",
    )
    arquivo_estatico_3d = models.CharField(
        max_length=200,
        blank=True,
        verbose_name="Objeto 3D do site",
        help_text="Caminho em static (ex.: site/arena/modelos/air-game-kids-alienigenas.glb), sem arquivo enviado.",
    )
    codigo_3d = models.SlugField(max_length=60, blank=True, verbose_name="Código na Arena")
    cores_3d = models.JSONField(default=list, blank=True, verbose_name="Cores do 3D")
    medidas_3d = models.JSONField(default=list, blank=True, verbose_name="Medidas do 3D")
    id_antigo = models.PositiveIntegerField(
        null=True,
        blank=True,
        db_index=True,
        verbose_name="Id antigo",
        help_text="O id do produto à parte que este adesivo era (o endereço antigo redireciona para o produto).",
    )

    class Meta:
        verbose_name = "Adesivo do produto"
        verbose_name_plural = "Adesivos do produto"
        ordering = ["ordem", "id"]
        constraints = [
            models.UniqueConstraint(fields=["brinquedo", "slug"], name="uniq_variante_adesivo_slug"),
        ]

    def __str__(self):
        return f"{self.brinquedo} — adesivo {self.nome}"

    @property
    def url_3d(self):
        """O endereço do .glb deste adesivo (o enviado vence o do site); "" sem nenhum."""
        if self.arquivo_3d:
            try:
                return self.arquivo_3d.url
            except Exception:
                return ""
        if self.arquivo_estatico_3d:
            from sistema_interno.templatetags.interno_extras import estatico

            return estatico(self.arquivo_estatico_3d)
        return ""


class ObjetoTresD(Prime):
    """O OBJETO 3D de um brinquedo: o .glb da máquina, com as cores dele.

    POR QUE UM CADASTRO. Até aqui o 3D da Arena se ligava ao brinquedo
    pelo nome, no código (core/arena.py, MODELOS_3D). Toda máquina vai ter
    o seu: o objeto entra no cadastro do brinquedo e a ligação é do banco
    -- a Arena 3D e a página do brinquedo mostram o objeto e um botão por
    cor. As CORES são as variações de material de dentro do próprio .glb,
    e as MEDIDAS, o tamanho dele -- as duas lidas ao gravar (ver
    core/objetos_3d.py).

    `arquivo` é o .glb enviado pelo painel; `arquivo_estatico`, o caminho
    de um objeto que vem com o site (static/...), para os feitos aqui.
    `codigo` liga o objeto ao que a Arena sabe fazer com ele (animações e
    passeio: `ANIMACOES` e `CAMINHOS` do arena3d.js, `MODELOS_3D`).
    """

    brinquedo = models.OneToOneField(
        Brinquedos,
        on_delete=models.CASCADE,
        related_name="objeto_3d",
        verbose_name="Brinquedo",
    )
    arquivo = models.FileField(
        upload_to="objetos_3d/",
        storage=_armazenamento_3d,
        blank=True,
        verbose_name="Arquivo 3D (.glb)",
    )
    arquivo_estatico = models.CharField(
        max_length=200,
        blank=True,
        verbose_name="Objeto do site",
        help_text="Caminho em static (ex.: site/arena/modelos/strike-kids.glb). Usado quando não há arquivo enviado.",
    )
    codigo = models.SlugField(
        max_length=60,
        blank=True,
        verbose_name="Código na Arena",
        help_text="Liga o objeto às animações e ao passeio da Arena (ex.: espaco-esportivo-modelo-1).",
    )
    cores = models.JSONField(
        default=list,
        blank=True,
        verbose_name="Cores",
        help_text="As cores de dentro do .glb (lidas sozinhas ao gravar o arquivo).",
    )
    medidas = models.JSONField(
        default=list,
        blank=True,
        verbose_name="Medidas do objeto",
        help_text="Altura, largura e profundidade do .glb, em metros (lidas sozinhas ao gravar o arquivo).",
    )
    exibir_na_arena = models.BooleanField(default=True, verbose_name="Mostrar na Arena 3D")
    #: FEITO PELA IA (LEIA-ME-V10, seção 200): o desenho do Montar espaço kids 3D gravado como .glb. Nasce
    #: guardado (`ativo=False`) e só aparece no site quando uma pessoa liga; o de uma pessoa nunca é trocado por ele.
    feito_pela_ia = models.BooleanField("Feito pela IA (ilustrativo)", default=False)
    desenho_ia = models.CharField("Versão do desenho da IA", max_length=80, blank=True, default="")
    #: Reserva curta: quem está desenhando este objeto agora (duas pessoas não fazem o mesmo).
    ia_ate = models.DateTimeField("Sendo desenhado até", null=True, blank=True)

    def __str__(self):
        return f"Objeto 3D — {self.brinquedo}"

    @property
    def guardado(self):
        """Só no painel: a IA desenhou e ninguém mandou mostrar. Para o site é como não ter objeto."""
        return self.feito_pela_ia and not self.ativo

    def de_pessoa(self):
        """O arquivo de agora foi escolhido por uma pessoa: a IA não mexe mais nele."""
        self.feito_pela_ia, self.desenho_ia, self.ia_ate = False, "", None

    #: `desenho_ia` de quem foi tirado por uma pessoa: a IA não desenha de novo sozinha.
    RECUSADO = "nao"

    def recusar_o_da_ia(self):
        """Uma pessoa tirou o objeto da IA: sai o arquivo e fica o recado, para ele não voltar sozinho."""
        guarda, nome = self.arquivo.storage, self.arquivo.name
        if nome:
            transaction.on_commit(lambda: guarda.delete(nome), robust=True)
        self.arquivo = ""
        self.ativo, self.desenho_ia, self.ia_ate, self.cores, self.medidas = False, self.RECUSADO, None, [], []
        self.save()

    def save(self, *args, **kwargs):
        # um .glb posto direto no campo (o admin) é de quem o enviou
        if self.feito_pela_ia and self.arquivo and not getattr(self.arquivo, "_committed", True):
            self.de_pessoa()
        return super().save(*args, **kwargs)

    @property
    def url(self):
        """O endereço do .glb (o enviado vence o do site); "" sem nenhum."""
        if self.arquivo:
            try:
                return self.arquivo.url
            except Exception:
                return ""
        if self.arquivo_estatico:
            from sistema_interno.templatetags.interno_extras import estatico

            return estatico(self.arquivo_estatico)
        return ""

    def clean(self):
        from django.core.exceptions import ValidationError

        from .objetos_3d import ler_glb_do_site, validar_glb

        if not self.arquivo and not self.arquivo_estatico:
            raise ValidationError("Envie o arquivo .glb do objeto 3D.")
        if self.arquivo and not getattr(self.arquivo, "_committed", True):
            lido = validar_glb(self.arquivo)
        elif not self.arquivo:
            lido = ler_glb_do_site(self.arquivo_estatico)
            if not lido["medidas"]:
                raise ValidationError({"arquivo_estatico": "Não há um .glb neste caminho do site."})
        else:
            return
        self.cores = lido["cores"]
        self.medidas = lido["medidas"]

    class Meta:
        verbose_name = "Objeto 3D do brinquedo"
        verbose_name_plural = "Objetos 3D dos brinquedos"


def _armazenamento_jogo():
    # arquivos que não são imagem (o .html do jogo, o .apk): no Cloudinary
    # vão como "raw"; fora da produção, o disco. Ficaram no Cloudinary
    # (seção 130): ver objetos_3d.armazenamento_de_jogo.
    from .objetos_3d import armazenamento_de_jogo

    return armazenamento_de_jogo()


class JogoCadastrado(Prime):
    """Um jogo da casa que a equipe sobe pelo painel, sem mexer no código.

    POR QUE EXISTE. Os jogos do simulador (Strike Kids, Dragon Bowling...)
    são motores feitos à mão, listados no código (`core/arena.JOGOS`). Para
    pôr um jogo NOVO no site -- um export HTML5 do Godot, por exemplo -- a
    equipe cadastra aqui: o jogo, a foto de capa e os dados. Ele ganha a
    sua página (/jogos/<slug>/) e entra na lista do simulador, sem deploy.

    COMO O JOGO CHEGA. Um jogo de navegador tem muitos arquivos com
    caminhos relativos (index.html, .wasm, .pck...), e o disco do Render é
    apagado a cada deploy -- não dá para servir uma pasta dessas por aqui.
    Então o jogo entra de um destes dois jeitos:

      * `endereco` -- o endereço do jogo já hospedado (o CDN de vocês, o
        itch.io, o GitHub Pages...). É o jeito recomendado para o Godot e
        qualquer build de vários arquivos. O site mostra num quadro
        isolado (iframe com sandbox), que não enxerga o resto da página.
      * `arquivo_html` -- um .html único, que se basta (tudo embutido).
        Vai para o Cloudinary e é mostrado no mesmo quadro isolado.

    O `apk` é opcional, para baixar o jogo da máquina (Android); só aparece
    se `liberar_download` estiver marcado -- por padrão, não, para não
    espalhar o jogo de vocês.
    """

    PAISAGEM = "paisagem"
    RETRATO = "retrato"
    QUADRADO = "quadrado"
    LARGO = "largo"
    CLASSICO = "classico"
    PORTATIL = "portatil"
    PROPORCOES = (
        (PAISAGEM, "Deitado (16:9)"),
        (CLASSICO, "Console clássico (4:3)"),
        (PORTATIL, "Portátil (3:2)"),
        (RETRATO, "Em pé (9:16)"),
        (QUADRADO, "Quadrado (1:1)"),
        (LARGO, "Largura toda"),
    )

    nome = models.CharField(max_length=80, verbose_name="Nome do jogo")
    slug = models.SlugField(
        max_length=80,
        unique=True,
        verbose_name="Endereço (slug)",
        help_text="Vira /jogos/<slug>/. Só letras, números e hífen. Ex.: corrida-maluca.",
    )
    chamada = models.CharField(max_length=120, blank=True, verbose_name="Frase de chamada")
    descricao = models.TextField(blank=True, verbose_name="Descrição")
    comandos = models.CharField(
        max_length=200, blank=True, verbose_name="Como jogar",
        help_text="Uma linha dizendo os controles. Ex.: Arraste para desviar e toque para pular.",
    )
    cor = models.CharField(
        max_length=9, default="#ff3df2", verbose_name="Cor do jogo",
        help_text="A cor de destaque do card (hexadecimal, ex.: #ff3df2).",
        # a cor entra num atributo style da página: só hexadecimal passa
        validators=[RegexValidator(r"^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})$", "Use uma cor hexadecimal, como #ff3df2.")],
    )
    capa = models.ImageField(
        upload_to="jogos/capas/", storage=MidiaNoBanco(),
        verbose_name="Foto de capa", help_text="A imagem do card, de preferência quadrada.",
    )
    # A CAPA ILUSTRADA (seção 166): desenhada por código (core/capas_geradas.py) para quem não tem capa
    # enviada pela equipe -- ou cuja capa sumiu com o Cloudinary. A enviada sempre vence. O nome leva a
    # assinatura do desenho (nome, gênero, console, cor, semente): mudou, a capa é refeita.
    capa_gerada = models.ImageField(
        upload_to="jogos/capas-geradas/", storage=MidiaNoBanco(), blank=True, max_length=200,
        verbose_name="Capa ilustrada (gerada)",
    )
    capa_semente = models.PositiveIntegerField(
        default=0, verbose_name="Variação da capa ilustrada", help_text="O “Gerar outra” do painel troca este número.",
    )
    poster = models.ImageField(
        upload_to="jogos/posters/", storage=MidiaNoBanco(), blank=True,
        verbose_name="Imagem grande (opcional)", help_text="A arte grande da tela do jogo. Sem ela, usa a capa.",
    )
    endereco = models.URLField(
        blank=True, verbose_name="Endereço do jogo (hospedado)",
        help_text="O link do jogo já no ar (Godot HTML5, itch.io...). Recomendado para jogos de vários arquivos.",
    )
    arquivo_html = models.FileField(
        upload_to="jogos/arquivos/", storage=_armazenamento_jogo, blank=True,
        verbose_name="Arquivo do jogo (.html único)",
        help_text="Um .html que se basta (tudo embutido). Para jogos de vários arquivos, use o endereço acima.",
    )
    proporcao = models.CharField(
        max_length=12, choices=PROPORCOES, default=PAISAGEM, verbose_name="Formato da tela",
    )
    apk = models.FileField(
        upload_to="jogos/apks/", storage=_armazenamento_jogo, blank=True,
        verbose_name="APK (opcional)", help_text="O APK para baixar na máquina Android. Guardado, só aparece se liberado abaixo.",
    )
    liberar_download = models.BooleanField(
        default=False, verbose_name="Deixar baixar o APK",
        help_text="Desmarcado, o APK fica guardado mas ninguém baixa pelo site.",
    )
    apk_motor = models.CharField(
        max_length=20, blank=True, verbose_name="APK feito em",
        help_text="Reconhecido no APK enviado (Unity, Godot, HTML5 empacotado...). Ver core/jogos_apk.py.",
    )
    # A VERSÃO PARA COMPUTADOR (Windows). O navegador não roda .exe: este
    # arquivo é a FONTE do jogo -- de onde a equipe (ou quem porta o jogo
    # para o site, como os do simulador) tira as artes, os sons e a lógica
    # para fazer a versão que roda no navegador. Nunca vai para a página
    # pública e não tem download para visitante. Build grande demais para
    # subir (o armazenamento tem limite por arquivo) vai pelo link.
    versao_pc = models.FileField(
        upload_to="jogos/pc/", storage=_armazenamento_jogo, blank=True,
        verbose_name="Versão para computador (Windows)",
        help_text="O .exe ou um .zip com a pasta do jogo (o .exe e os arquivos ao lado). Só a equipe vê.",
    )
    versao_pc_link = models.URLField(
        blank=True, max_length=500, verbose_name="Link da versão para computador",
        help_text="Para build grande: o link do Google Drive, Dropbox ou WeTransfer. Só a equipe vê.",
    )
    motor = models.CharField(
        max_length=20, blank=True, verbose_name="Feito em",
        help_text="O motor do jogo, reconhecido no arquivo enviado (Godot, Unity...).",
    )
    # JOGO DE CONSOLE OU FLIPERAMA, QUE RODA NO SITE POR EMULADOR. Os arquivos
    # (o .cue e os .bin de um disco, a ROM de um cartucho, a BIOS...) moram em
    # `ArquivoEmulador`, um por linha; ver `core/jogos_emulador.py`.
    AUTOMATICO = "auto"
    sistema = models.CharField(
        max_length=12, blank=True, verbose_name="Sistema (emulador)",
        choices=[("", "Não é jogo de console"), (AUTOMATICO, "Reconhecer pelos arquivos")] + _escolhas_de_sistema(),
        help_text="Para jogo de console ou fliperama: os arquivos vão em \"Arquivos do jogo\".",
    )
    emulador_resumo = models.CharField(max_length=200, blank=True, verbose_name="Arquivos do emulador")
    ordem = models.PositiveSmallIntegerField(default=100, verbose_name="Ordem na lista")

    # ---- o portal (/jogos/): onde o jogo aparece e como é encontrado na busca
    CATEGORIAS = (
        ("", "Sem categoria"),
        ("acao", "Ação"),
        ("aventura", "Aventura"),
        ("corrida", "Corrida"),
        ("esporte", "Esporte"),
        ("luta", "Luta"),
        ("plataforma", "Plataforma"),
        ("puzzle", "Quebra-cabeça"),
        ("rpg", "RPG"),
        ("tiro", "Tiro"),
        ("musica", "Música"),
        ("infantil", "Infantil"),
        ("arcade", "Arcade"),
        ("cartas", "Cartas"),
        ("tabuleiro", "Tabuleiro"),
        ("estrategia", "Estratégia"),
        ("outros", "Outros"),
    )
    categoria = models.CharField(max_length=12, choices=CATEGORIAS, blank=True, default="",
                                 verbose_name="Categoria")
    feito_pela_lazer = models.BooleanField(
        default=False, verbose_name="Feito pela Lazer & Sport",
        help_text="Aparece junto dos jogos da casa, na faixa “Feitos pela Lazer & Sport”.",
    )
    destaque = models.BooleanField(
        default=False, verbose_name="Destaque no topo do portal",
        help_text="Entra no carrossel grande do topo de /jogos/.",
    )
    acoes = models.TextField(
        blank=True, default="", verbose_name="O que cada botão faz neste jogo",
        help_text="Uma linha por botão, no formato “botão: ação”. Ex.: “B: Pular”, “Y: Correr e pegar”, "
                  "“Start: Pausar”. Aparece no “Como jogar” e no botão Comandos, no lugar da função geral do console.",
    )
    # PARTICULAR É O PADRÃO DO PAINEL (seção 155): o jogo enviado pela tela nasce só para a equipe; para
    # ir ao portal, quem publica declara que a Lazer & Sport tem o direito de distribuir (quem e quando,
    # abaixo). O padrão do modelo continua False: os cadastros feitos por código decidem explicitamente.
    particular = models.BooleanField(
        default=False, verbose_name="Particular (só a equipe)",
        help_text="Só quem entra com conta de administrador vê e joga: fica fora do portal, da busca e do Google. "
                  "No particular rodam todos os consoles reconhecidos, inclusive os de licença não comercial.",
    )
    # JOGO DE NAVEGADOR DE VÁRIOS ARQUIVOS GUARDADO PELO SITE (seção 156): o HTML5 tirado de um APK ou
    # um jogo livre baixado da fonte oficial. Os arquivos moram em `ArquivoJogoWeb`; ver core/jogos_web.py.
    web_versao = models.CharField(max_length=16, blank=True, default="", verbose_name="Versão do jogo web")
    web_entrada = models.CharField(max_length=200, blank=True, default="index.html", verbose_name="Página de entrada")
    web_origem = models.CharField(max_length=12, blank=True, default="", verbose_name="De onde veio o jogo web")
    web_tamanho = models.BigIntegerField(default=0, verbose_name="Tamanho do jogo web")
    # O CRÉDITO DO JOGO LIVRE (seção 157): quem fez, a licença e de onde veio (o repositório oficial
    # e o commit fixado). Aparece na página do jogo.
    licenca = models.CharField(max_length=60, blank=True, default="", verbose_name="Licença")
    autor = models.CharField(max_length=160, blank=True, default="", verbose_name="Autor")
    fonte_url = models.URLField(blank=True, default="", max_length=300, verbose_name="Fonte oficial")
    fonte_commit = models.CharField(max_length=40, blank=True, default="", verbose_name="Versão da fonte (commit)")
    declaracao_direitos_em = models.DateTimeField(
        null=True, blank=True, verbose_name="Declaração de direitos em",
        help_text="Quando alguém declarou que a Lazer & Sport tem o direito de distribuir este jogo (para publicar).",
    )
    declaracao_direitos_por = models.ForeignKey(
        User, null=True, blank=True, on_delete=models.SET_NULL, related_name="+", verbose_name="Declarado por",
    )

    class Meta:
        verbose_name = "Jogo cadastrado"
        verbose_name_plural = "Jogos cadastrados"
        ordering = ["ordem", "nome"]

    def __str__(self):
        return self.nome

    @property
    def url(self):
        """O endereço da página do jogo no site."""
        from django.urls import reverse

        return reverse("jogo", args=[self.slug])

    # o APK NATIVO que roda no Android na nuvem (seção 162): o nome do pacote instalado no serviço
    android_pacote = models.CharField("Pacote Android (nuvem)", max_length=150, blank=True, default="")

    @property
    def url_para_jogar(self):
        """Onde o jogo mora: o endereço hospedado, o .html enviado ou o emulador; "" se nenhum."""
        if self.endereco:
            return self.endereco
        if self.arquivo_html:
            try:
                return self.arquivo_html.url
            except Exception:
                return ""
        if self.web_versao:
            from .jogos_web import url_publica

            return url_publica(self)
        if self.emulador_pronto:
            from django.urls import reverse

            return reverse("jogo_emulador", args=[self.slug])
        if self.android_pacote:
            from django.urls import reverse

            return reverse("jogo_android", args=[self.slug])
        return ""

    @property
    def web_pronto(self):
        return bool(self.web_versao)

    @property
    def emulador_pronto(self):
        """Jogo de console com o sistema certo e o arquivo que o emulador abre já guardado."""
        from .jogos_emulador import sistemas_para

        if not self.pk or not self.sistema or self.sistema not in sistemas_para(self.particular):
            return False  # "auto" (ainda sem arquivos) e o de licença não comercial (fora do particular) ficam fora
        return any(a.papel == ArquivoEmulador.JOGO for a in self.arquivos_emulador.all())

    @property
    def roda_no_emulador(self):
        """Vai rodar (ou já roda) por emulador -- e não por endereço ou .html."""
        return bool(self.sistema) and not (self.endereco or self.arquivo_html or self.web_versao)

    @property
    def capa_enviada_url(self):
        """A capa ENVIADA pela equipe, ou "" -- sem ela, com a que foi feita por código (a dos jogos livres,
        o antigo "Criar capa") e com a que só o Cloudinary tinha, fora do ar (seção 133)."""
        from .capas_geradas import capa_e_nossa
        from .fotos import foto_disponivel

        try:
            if self.capa and not capa_e_nossa(self.capa.name, self.slug, livre=bool(self.licenca)) and foto_disponivel(self.capa):
                return self.capa.url
        except Exception:
            pass
        return ""

    @property
    def capa_gerada_url(self):
        """A capa ilustrada (core/capas_geradas.py): a guardada, ou o endereço que a desenha na primeira vez."""
        from .capas_geradas import endereco

        try:
            return endereco(self)
        except Exception:
            return ""

    @property
    def tem_capa_enviada(self):
        return bool(self.capa_enviada_url)

    @property
    def capa_url(self):
        """A capa do jogo: a enviada pela equipe sempre vence; sem ela, a ilustrada (seção 166).

        Só sai "" para o jogo ainda sem slug. O launcher ainda sabe montar a capa de reserva
        (partials/cartao_jogo.html), mas ela não aparece mais para jogo cadastrado.
        """
        return self.capa_enviada_url or self.capa_gerada_url

    @property
    def poster_url(self):
        from .fotos import foto_disponivel

        try:
            if self.poster and foto_disponivel(self.poster):
                return self.poster.url
        except Exception:
            pass
        return self.capa_url

    @property
    def so_versao_pc(self):
        """Tem só a versão para computador: ainda não joga no navegador (não aparece no site)."""
        return bool((self.versao_pc or self.versao_pc_link) and not (self.endereco or self.arquivo_html or self.sistema or self.web_versao))

    @property
    def apk_url(self):
        if not (self.liberar_download and self.apk):
            return ""
        try:
            return self.apk.url
        except Exception:
            return ""

    def clean(self):
        from django.core.exceptions import ValidationError

        from . import arena

        if self.slug in arena.JOGOS_POR_SLUG:
            raise ValidationError({"slug": "Este endereço já é de um jogo do simulador. Escolha outro."})
        # /jogos/partida/, /jogos/ranking/, /jogos/presenca/... vêm antes de /jogos/<jogo>/ (core/urls.py):
        # um jogo com um desses nomes nunca abriria
        if self.slug in ("partida", "ranking", "presenca", "abriu", "anuncio", "tempo", "presente", "android"):
            raise ValidationError({"slug": "Este endereço é de uma página do portal de jogos. Escolha outro."})
        if not (self.endereco or self.arquivo_html or self.versao_pc or self.versao_pc_link or self.sistema
                or self.web_versao or self.android_pacote or getattr(self, "_web_pendente", False)):
            raise ValidationError(
                "Informe o endereço do jogo hospedado, envie o arquivo .html, escolha o sistema "
                "(jogo de console, pelo emulador) ou guarde a versão para computador (o arquivo ou o link)."
            )
        if self.versao_pc_link and not self.versao_pc_link.lower().startswith(("https://", "http://")):
            raise ValidationError({"versao_pc_link": "Use um link completo (https://...)."})
        if self.endereco and not self.endereco.lower().startswith("https://"):
            # o site é https: um jogo em http seria bloqueado pelo navegador
            raise ValidationError({"endereco": "Use um endereço https:// (o navegador bloqueia jogo em http dentro do site)."})
        if self.arquivo_html and not getattr(self.arquivo_html, "_committed", True):
            if not self.arquivo_html.name.lower().endswith((".html", ".htm")):
                raise ValidationError({"arquivo_html": "Envie um arquivo .html."})
            if self.arquivo_html.size > 15 * 1024 * 1024:
                raise ValidationError({"arquivo_html": "Use um .html de até 15 MB (ou hospede o jogo e informe o endereço)."})
        if self.apk and not getattr(self.apk, "_committed", True):
            if not self.apk.name.lower().endswith(".apk"):
                raise ValidationError({"apk": "O arquivo de download precisa ser um .apk."})




class ComponenteBrinquedo(models.Model):
    """Um brinquedo que VEM DENTRO de outro: o Gol Flash e o Swish no Espaço Esportivo, a piscina de bolinhas no brinquedão.

    POR QUE EXISTE. Brinquedão e espaço esportivo são conjuntos: o Espaço
    Esportivo Modelo 1 tem dois círculos do Gol Flash e as cestas do Swish,
    que também são vendidos sozinhos, cada um com a sua página, fotos e
    objeto 3D. A composição liga as páginas (o espaço diz o que traz; o Gol
    Flash diz de que espaços faz parte) e a arena. Ver core/composicao.py.
    """

    conjunto = models.ForeignKey(Brinquedos, on_delete=models.CASCADE, related_name="componentes")
    item = models.ForeignKey(Brinquedos, on_delete=models.CASCADE, related_name="faz_parte_de")
    quantidade = models.PositiveSmallIntegerField(default=1)
    ordem = models.PositiveSmallIntegerField(default=0)

    class Meta:
        verbose_name = "Brinquedo que vem junto"
        verbose_name_plural = "Brinquedos que vêm junto"
        ordering = ["ordem", "id"]
        constraints = [
            UniqueConstraint(fields=["conjunto", "item"], name="componente_uma_vez_por_conjunto"),
            models.CheckConstraint(condition=~models.Q(conjunto=models.F("item")), name="componente_nao_e_o_proprio_conjunto"),
        ]

    def __str__(self):
        return f"{self.conjunto} · {self.quantidade}× {self.item}"

def _caminho_do_arquivo_emulador(instance, filename):
    """Uma pasta por envio (o `lote`): o nome do arquivo nunca colide com o de outro envio."""
    return f"jogos/emulador/{instance.jogo.slug}/{instance.lote}/{filename}"


class ArquivoJogoWeb(models.Model):
    """Um arquivo de um jogo de navegador guardado pelo site (seção 156; core/jogos_web.py).

    Uma linha por arquivo da pasta do jogo (index.html, .js, .png, .ogg...), na
    VERSÃO em que entrou: publicar de novo cria outra versão e a antiga sai
    depois. Servido por /jogos/<slug>/web/<chave>/<caminho>.
    """

    jogo = models.ForeignKey(JogoCadastrado, on_delete=models.CASCADE, related_name="arquivos_web")
    versao = models.CharField(max_length=16)
    caminho = models.CharField(max_length=300)
    arquivo = models.FileField(upload_to="jogos/web/", storage=_armazenamento_jogo, max_length=300)
    tamanho = models.BigIntegerField(default=0)

    class Meta:
        verbose_name = "Arquivo de jogo web"
        verbose_name_plural = "Arquivos de jogos web"
        constraints = [UniqueConstraint(fields=["jogo", "versao", "caminho"], name="arquivo_web_unico_na_versao")]

    def __str__(self):
        return f"{self.jogo} · {self.caminho}"


class ArquivoEmulador(models.Model):
    """Um arquivo de um jogo de console: a faixa de um disco, a ROM, a BIOS, o índice.

    `nome` é o nome com que o arquivo entra na pasta virtual do emulador --
    o que o .cue pede, escrito como veio do computador de quem enviou. O
    armazenamento pode guardar com outro nome (o Cloudinary põe letras no
    fim); o emulador recebe pelo `nome`, então tanto faz.

    Onde mora o conteúdo, um de três:
      * `conteudo` -- o índice (.cue, .ccd, .toc, .m3u), texto pequeno, já
        reescrito com os nomes certos; servido pelo próprio site;
      * `arquivo` -- no armazenamento de sempre (o Cloudinary), no limite dele;
      * `chave` -- no armazenamento de jogos grandes (S3/R2), enviado direto
        pelo navegador; ver `core/armazenamento_grande.py`.
    """

    JOGO = "jogo"
    DISCO = "disco"
    FAIXA = "faixa"
    BIOS = "bios"
    PAPEIS = (
        (JOGO, "O arquivo que o emulador abre"),
        (DISCO, "Disco (jogo de vários discos)"),
        (FAIXA, "Faixa do disco"),
        (BIOS, "BIOS"),
    )

    jogo = models.ForeignKey(JogoCadastrado, on_delete=models.CASCADE, related_name="arquivos_emulador")
    nome = models.CharField(max_length=180, verbose_name="Nome no emulador")
    papel = models.CharField(max_length=8, choices=PAPEIS)
    disco = models.PositiveSmallIntegerField(null=True, blank=True)
    tamanho = models.BigIntegerField(default=0)
    lote = models.CharField(max_length=24, verbose_name="Envio")
    arquivo = models.FileField(
        upload_to=_caminho_do_arquivo_emulador, storage=_armazenamento_jogo, blank=True, max_length=400,
    )
    chave = models.CharField(max_length=400, blank=True, verbose_name="Chave no armazenamento de jogos grandes")
    # arquivo grande guardado em pedaços no armazenamento de sempre (o Cloudinary):
    # [{"url", "tamanho", "id"}] na ordem; o quadro do emulador junta na hora de
    # jogar. Ver core/armazenamento_pedacos.py.
    pedacos = models.JSONField(default=list, blank=True, verbose_name="Pedaços")
    conteudo = models.TextField(blank=True, verbose_name="Índice (texto)")
    ordem = models.PositiveSmallIntegerField(default=0)
    criacao = models.DateTimeField(auto_now_add=True)

    class Meta:
        verbose_name = "Arquivo do emulador"
        verbose_name_plural = "Arquivos do emulador"
        ordering = ["ordem", "id"]
        constraints = [UniqueConstraint(fields=["jogo", "nome"], name="arquivo_emulador_nome_unico_no_jogo")]

    def __str__(self):
        return f"{self.jogo} · {self.nome}"

    @property
    def e_indice(self):
        return not self.arquivo and not self.chave and not self.pedacos

    @property
    def url(self):
        """De onde o emulador baixa este arquivo inteiro ("" para o índice, que o site serve, e para o em pedaços)."""
        if self.chave.startswith("livre:"):
            # a ROM livre que mora na pasta do repositório (core/jogos_livres.py, seção 165)
            from django.urls import reverse

            slug, versao, nome = self.chave[len("livre:"):].split("/", 2)
            return reverse("jogo_rom_livre", args=[slug, versao, nome])
        if self.chave:
            from .armazenamento_grande import url_publica

            return url_publica(self.chave)
        if self.arquivo:
            try:
                return self.arquivo.url
            except Exception:
                return ""
        return ""

    def partes(self):
        """[(url, tamanho)] na ordem: um item para o arquivo inteiro, vários para o guardado em pedaços."""
        if self.pedacos:
            return [(p["url"], int(p["tamanho"])) for p in self.pedacos]
        return [(self.url, self.tamanho)] if self.url else []


class ChaveDosApks(models.Model):
    """A chave que assina os APKs que o painel gera (core/jogos_apk_gerar.py).

    Uma só, criada no primeiro APK e usada para sempre: o Android só instala a
    versão nova de um app por cima da antiga se as duas tiverem a mesma
    assinatura. Trocar (ou apagar) esta chave obriga quem já instalou a
    desinstalar antes de pôr o APK novo.
    """

    chave_pem = models.TextField(verbose_name="Chave (PEM)")
    certificado_pem = models.TextField(verbose_name="Certificado (PEM)")
    criada_em = models.DateTimeField(auto_now_add=True)

    class Meta:
        verbose_name = "Chave dos APKs"
        verbose_name_plural = "Chave dos APKs"

    def __str__(self):
        return f"Chave dos APKs ({self.criada_em:%d/%m/%Y})"


class CategoriaPeca(Prime):
    nome_categoria_peca = models.CharField(max_length=90)

    def __str__(self):
        return self.nome_categoria_peca

    class Meta:
        verbose_name = "Categoria de Peça"
        verbose_name_plural = "Categorias de Peças"


class PecasReposicao(Prime):
    """Peça que a casa vende -- e, agora, também a que ela só consome.

    DUAS COISAS DIFERENTES MORAVAM NA MESMA TABELA COM O MESMO DESTINO.

    A vitrine de reposição é uma lista de compra: o cliente vê a peça,
    o preço e a foto. Mas quem monta um orçamento ou uma O.S. precisa
    cobrar coisas que não são vitrine nenhuma -- um retentor específico,
    a bucha que só serve naquele modelo de 2019, a hora de solda. Isso
    era cadastrado aqui do mesmo jeito, com `ativo=True`, e ia direto
    para o site: a loja passou a anunciar peça sem foto, sem descrição
    de verdade e às vezes sem estoque, criada às pressas no meio de uma
    proposta.

    `uso` separa as duas. Item de manutenção existe para ser usado nos
    documentos internos e nunca aparece na vitrine, mesmo ativo. Peça da
    loja continua sendo o que sempre foi -- e as duas servem igualmente
    para uma linha de orçamento ou de O.S.: essa é a versatilidade que
    faltava, e é por isso que a separação é um campo, e não uma tabela
    nova.
    """

    class Uso(models.TextChoices):
        LOJA = "loja", "Peça da loja"
        MANUTENCAO = "manutencao", "Item de manutenção"

    nome = models.CharField(max_length=120)
    uso = models.CharField(
        "Onde esta peça é usada",
        max_length=12,
        choices=Uso.choices,
        default=Uso.LOJA,
        db_index=True,
        help_text=(
            "Item de manutenção serve a orçamentos e O.S. e nunca entra "
            "na vitrine do site, mesmo estando ativo."
        ),
    )
    categoria_peca = models.ManyToManyField(
        CategoriaPeca,
        related_name='pecas',
        blank=True,
        verbose_name="Categorias"
    )
    preco_venda = models.DecimalField(decimal_places=2, max_digits=9, null=True, blank=True)
    preco_fornecedor = models.DecimalField(decimal_places=2, max_digits=9, null=True, blank=True)
    # Até quantas vezes SEM JUROS no cartão (LEIA-ME seções 99 e 185: de 1 a 12).
    # Vazio: o padrão do site (6x). Acima disso, com juros (core/parcelas_texto.py).
    parcelas_sem_juros = models.PositiveSmallIntegerField(
        "Parcelas sem juros no cartão", null=True, blank=True,
        validators=[MinValueValidator(1), MaxValueValidator(12)],
        help_text="Vazio: o padrão do site (6x). Acima disso, com juros.",
    )
    # O 12x SEM ACRÉSCIMO (LEIA-ME seção 185): ligado, o cartão custa o mesmo
    # que o Pix (sem os 12%) -- a Lazer & Sport assume a taxa do cartão.
    cartao_sem_acrescimo = models.BooleanField(
        "Sem acréscimo do cartão", default=False,
        help_text="Ligado: o cartão custa o mesmo que o Pix; a Lazer & Sport assume a taxa do cartão.",
    )

    @property
    def sem_juros_no_cartao(self):
        from .parcelas_texto import sem_juros_do_objeto

        return sem_juros_do_objeto(self)
    descricao_peca = models.CharField(max_length=999)
    # O mesmo ajuste de curtidas dos brinquedos (ver Brinquedos.ajuste_curtidas).
    ajuste_curtidas = models.IntegerField(
        default=0,
        verbose_name="Ajuste de curtidas",
        help_text="Somado às curtidas de verdade no número que o site mostra. Pode ser negativo.",
    )

    # ⭐ novo campo
    ganho_potencial = models.DecimalField(
        decimal_places=2,
        max_digits=9,
        null=True,
        blank=True,
        editable=False
    )

    class Meta:
        verbose_name = "Peça de Reposição"
        verbose_name_plural = "Peças de Reposição"

    def __str__(self):
        return self.nome

    @classmethod
    def da_vitrine(cls):
        """As peças que o site pode mostrar. A regra mora aqui, e só aqui.

        Eram sete consultas espalhadas pelo site repetindo
        `filter(ativo=True)` -- e uma delas, a própria lista de
        reposição, não filtrava nada e mostrava até o que estava
        desativado. Uma regra de vitrine copiada em sete lugares é uma
        regra que ainda não vale em pelo menos um.

        Item de manutenção fica de fora mesmo ativo: ele não foi
        cadastrado para ser vendido a ninguém.
        """
        return cls.objects.filter(ativo=True, uso=cls.Uso.LOJA)

    @property
    def de_manutencao(self):
        return self.uso == self.Uso.MANUTENCAO

    # ⭐ helper profissional (mantido)
    @property
    def imagem_principal(self):
        # Meta.ordering deixa a posição 1 na frente e .all() respeita o cache
        # de prefetch_related, sem criar uma consulta extra para cada peça.
        # A primeira que sai de algum lugar (seção 133): a que só o Cloudinary
        # tinha, fora do ar, não vira a foto do cartão se houver outra.
        from .fotos import foto_disponivel

        imagens = list(self.imagem_peca_reposicao.all())
        return next((img for img in imagens if foto_disponivel(img.imagem)), imagens[0] if imagens else None)

    @property
    def imagens_ordenadas(self):
        """A galeria da peça: só as fotos que saem de algum lugar (todas, se nenhuma sai)."""
        from .fotos import foto_disponivel

        imagens = list(self.imagem_peca_reposicao.all())
        no_ar = [img for img in imagens if foto_disponivel(img.imagem)]
        return no_ar or imagens

    # 🚀 SAVE INTELIGENTE
    def save(self, *args, **kwargs):
        # ✅ se tem fornecedor e NÃO tem venda → calcula venda automática
        if self.preco_fornecedor and not self.preco_venda:
            self.preco_venda = (
                    self.preco_fornecedor * Decimal("1.12")
            ).quantize(Decimal("0.01"))

        # ✅ calcula ganho potencial se ambos existirem
        if self.preco_venda and self.preco_fornecedor:
            self.ganho_potencial = (
                    self.preco_venda - self.preco_fornecedor
            ).quantize(Decimal("0.01"))
        else:
            self.ganho_potencial = None

        super().save(*args, **kwargs)


class ImagemPeca(Prime):
    class PosicaoImagem(models.TextChoices):
        FRENTE = "frente", "Frente"
        LADO_DIREITO = "lado_direito", "Lado direito"
        LADO_ESQUERDO = "lado_esquerdo", "Lado esquerdo"
        TRAS = "tras", "Traseira"
        DETALHE = "detalhe", "Detalhe"
        OUTRO = "outro", "Outro"

    posicao = models.CharField(
        max_length=20,
        choices=PosicaoImagem.choices,
        default=PosicaoImagem.FRENTE,
        verbose_name="Posição da imagem",
        db_index=True,
    )

    ordem = models.PositiveSmallIntegerField(
        default=1,
        verbose_name="Posição na galeria",
        help_text="Use 1 para a foto principal, 2 para a segunda e assim por diante.",
        db_index=True,
    )

    imagem = models.ImageField(
        upload_to="pecas_reposicao/",
        verbose_name="Imagem",
        null=True,
        storage=MidiaNoBanco()
    )

    # O recorte automático (core/recorte_peca.py, LEIA-ME seção 102): a foto de
    # catálogo em fundo branco vira PNG sem fundo em `imagem` e a que a equipe
    # subiu fica aqui, para desfazer (python manage.py pecas_sem_fundo --desfazer).
    imagem_original = models.ImageField(
        upload_to="pecas_reposicao/",
        verbose_name="Foto original (antes do recorte)",
        null=True,
        blank=True,
        storage=MidiaNoBanco(),
    )
    recorte_de = models.CharField(
        max_length=255,
        blank=True,
        default="",
        editable=False,
        help_text="O arquivo de `imagem` já conferido pelo recorte automático (com ou sem recorte).",
    )

    peca_reposicao = models.ForeignKey(
        PecasReposicao,
        on_delete=models.CASCADE,
        related_name="imagem_peca_reposicao",
        verbose_name="Peça"
    )

    class Meta:
        verbose_name = "Imagem de Peça de Reposição"
        verbose_name_plural = "Imagens de Peças de Reposição"
        ordering = ["ordem", "id"]
        indexes = [
            models.Index(
                fields=["peca_reposicao", "ordem"],
                name="img_peca_ordem_idx",
            ),
            models.Index(fields=["peca_reposicao"]),
        ]

    def __str__(self):
        return f" ({self.get_posicao_display()})"

    # 🚨 VALIDAÇÃO: máximo 8 imagens por peça
    def clean(self):
        if self.peca_reposicao_id:
            qs = ImagemPeca.objects.filter(
                peca_reposicao=self.peca_reposicao
            )

            # se estiver editando, exclui a própria instância
            if self.pk:
                qs = qs.exclude(pk=self.pk)

            if qs.count() >= 8:
                raise ValidationError(
                    "Cada peça pode ter no máximo 8 imagens."
                )


class ComponenteKit(models.Model):
    """Um item que VEM NO KIT ELETRÔNICO: a TV Box, a barra com 5 sensores, a câmera...

    POR QUE EXISTE (LEIA-ME seções 105 e 107). O dono descreveu o kit pelo que
    vem dentro: "strike kids, uma tv box, 5 sensores de precisão, a câmera e
    etc [...] no lazer shot, a arma, a tv box". É essa lista que o cliente lê
    antes de comprar ("O que vem no kit", com a foto ou o ícone e a
    quantidade) e que o card resume ("7 itens: TV Box, ..."). Texto livre, e
    não uma peça obrigatória: a placa Zero Delay e o chicote não são vendidos
    sozinhos. Quando o item TAMBÉM é vendido avulso (o Cabo HDMI), `peca` liga
    à peça e a página do kit leva o cliente a ela.

    O KIT É UM PRODUTO (seção 107): `kit` é o `Brinquedos` marcado com
    `eh_kit` -- o mesmo objeto das máquinas, nas mesmas vitrines e na mesma
    tela do painel. (Até a migração 0212 era uma peça marcada.)
    """

    kit = models.ForeignKey(
        Brinquedos,
        on_delete=models.CASCADE,
        related_name="componentes_kit",
        verbose_name="Kit",
    )
    nome = models.CharField("Item", max_length=80)
    detalhe = models.CharField(
        "Detalhe",
        max_length=120,
        blank=True,
        default="",
        help_text="Uma linha a mais na página do kit, ex.: com o jogo Dragon Bowling.",
    )
    quantidade = models.PositiveSmallIntegerField(
        default=1,
        validators=[MinValueValidator(1), MaxValueValidator(99)],
    )
    ordem = models.PositiveSmallIntegerField(default=0, db_index=True)
    peca = models.ForeignKey(
        PecasReposicao,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="em_kits",
        verbose_name="Peça vendida avulsa",
        help_text="Opcional: a peça da vitrine que é este item (o cliente pode abri-la).",
    )

    class Meta:
        verbose_name = "Item do kit eletrônico"
        verbose_name_plural = "Itens do kit eletrônico"
        ordering = ["ordem", "id"]

    def __str__(self):
        return f"{self.kit} · {self.quantidade}× {self.nome}"

    @property
    def icone(self):
        """O ícone do item na página do kit (pelo nome: TV Box, sensor, câmera...)."""
        from .kits import icone_do_componente

        return icone_do_componente(self.nome)


class Combos(Prime):
    descricao = models.CharField(max_length=90)
    imagem_combo = models.ImageField(upload_to='combos/', null=True,
                                     blank=True, storage=MidiaNoBanco())
    brinquedos = models.ManyToManyField(
        Brinquedos,
        related_name='combos'
    )
    valor_combo = models.DecimalField(decimal_places=2, max_digits=10)
    # Até quantas vezes SEM JUROS no cartão (LEIA-ME seções 99 e 185: de 1 a 12).
    # Vazio: o padrão do site (6x). Acima disso, com juros (core/parcelas_texto.py).
    parcelas_sem_juros = models.PositiveSmallIntegerField(
        "Parcelas sem juros no cartão", null=True, blank=True,
        validators=[MinValueValidator(1), MaxValueValidator(12)],
        help_text="Vazio: o padrão do site (6x). Acima disso, com juros.",
    )
    # O 12x SEM ACRÉSCIMO (LEIA-ME seção 185): ligado, o cartão custa o mesmo
    # que o Pix (sem os 12%) -- a Lazer & Sport assume a taxa do cartão.
    cartao_sem_acrescimo = models.BooleanField(
        "Sem acréscimo do cartão", default=False,
        help_text="Ligado: o cartão custa o mesmo que o Pix; a Lazer & Sport assume a taxa do cartão.",
    )

    @property
    def sem_juros_no_cartao(self):
        from .parcelas_texto import sem_juros_do_objeto

        return sem_juros_do_objeto(self)

    @property
    def tem_foto_propria(self):
        from .fotos import foto_disponivel

        return foto_disponivel(self.imagem_combo)

    @property
    def fotos_do_mosaico(self):
        """Sem a foto do combo (a que só o Cloudinary tinha, seção 133): as capas dos brinquedos dele.

        Até quatro, só as que saem de algum lugar, na ordem do nome. Usa os
        brinquedos já trazidos (prefetch); sem eles, uma consulta.
        """
        from .fotos import foto_disponivel

        if self.tem_foto_propria:
            return []
        brinquedos = sorted(self.brinquedos.all(), key=lambda b: (b.nome_brinquedo or "").lower())
        return [b for b in brinquedos if foto_disponivel(b.imagem_brinquedo)][:4]

    def __str__(self):
        return self.descricao

    class Meta:
        verbose_name = "Combo"
        verbose_name_plural = "Combos"


class PromocoesQuerySet(models.QuerySet):
    def vigentes(self, hoje=None):
        """As promoções que o site mostra: ligadas e dentro da validade
        (`valida_ate` vazia ou de hoje em diante; o dia inteiro conta)."""
        from django.utils import timezone

        hoje = hoje or timezone.localdate()
        return self.filter(ativo=True).filter(
            models.Q(valida_ate__isnull=True) | models.Q(valida_ate__gte=hoje)
        )


class Promocoes(Prime):
    descricao = models.CharField(max_length=120)
    # A foto do card (quadrada ou deitada, o produto bem enquadrado): o card
    # da home e da loja, o slide do topo e a miniatura saem dela.
    imagem_promocao = models.ImageField(upload_to='promocoes/', null=True, storage=MidiaNoBanco())
    # A arte inteira da campanha (o cartaz em pé, com o texto): aparece
    # inteira na página da promoção e é a imagem da divulgação.
    arte_promocao = models.ImageField(
        upload_to='promocoes/artes/', null=True, blank=True, storage=MidiaNoBanco(),
        verbose_name="Arte da campanha (cartaz inteiro)",
    )
    # O brinquedo PRINCIPAL: a foto da promoção (quando ela não tem arte
    # própria), o carrinho e a divulgação saem dele.
    brinquedos = models.ForeignKey(Brinquedos, related_name='promocoes', on_delete=models.CASCADE)
    # Os outros brinquedos da MESMA promoção. O preço da promoção vale para o
    # conjunto (o principal mais estes), comparado com a soma dos preços de
    # tabela. Vazio, é a promoção de um brinquedo só, como sempre foi.
    brinquedos_extras = models.ManyToManyField(
        Brinquedos,
        related_name='promocoes_extras',
        blank=True,
        verbose_name="Outros brinquedos da promoção",
    )
    # Vazio: a promoção sem preço (um brinde, "leve 4 pague 3"): o site
    # mostra as condições e "Pedir orçamento" no lugar do carrinho.
    preco_promocao = models.DecimalField(decimal_places=2, max_digits=10, null=True, blank=True)
    # O preço "de" escrito na arte (o kit de R$ 22.990 por R$ 19.990). Vazio,
    # o "de" é a soma dos preços de tabela dos brinquedos.
    preco_de = models.DecimalField(
        decimal_places=2, max_digits=10, null=True, blank=True, verbose_name="Preço de (riscado)",
    )
    # As condições, numa frase cada linha: "Em até 10x sem juros", "À vista
    # no PIX: R$ 4.990,00", "Ganhe um kit de mesinha kids de cortesia".
    condicoes = models.TextField(blank=True, default="", verbose_name="Condições")
    # O último dia da promoção (inclusive). Depois dele ela some do site
    # sozinha; vazia, vale até ser desligada.
    valida_ate = models.DateField(null=True, blank=True, verbose_name="Válida até")
    # Até quantas vezes SEM JUROS no cartão (LEIA-ME seções 99 e 185: de 1 a 12).
    # Vazio: o padrão do site (promoções em 10x). Acima disso, com juros (core/parcelas_texto.py).
    parcelas_sem_juros = models.PositiveSmallIntegerField(
        "Parcelas sem juros no cartão", null=True, blank=True,
        validators=[MinValueValidator(1), MaxValueValidator(12)],
        help_text="Vazio: o padrão do site (promoções em 10x). Acima disso, com juros.",
    )
    # O 12x SEM ACRÉSCIMO (LEIA-ME seção 185): ligado, o cartão custa o mesmo
    # que o Pix (sem os 12%) -- a Lazer & Sport assume a taxa do cartão.
    cartao_sem_acrescimo = models.BooleanField(
        "Sem acréscimo do cartão", default=False,
        help_text="Ligado: o cartão custa o mesmo que o Pix; a Lazer & Sport assume a taxa do cartão.",
    )

    @property
    def sem_juros_no_cartao(self):
        from .parcelas_texto import sem_juros_do_objeto

        return sem_juros_do_objeto(self)

    objects = PromocoesQuerySet.as_manager()

    def __str__(self):
        return self.descricao

    @property
    def vigente(self):
        from django.utils import timezone

        return bool(self.ativo) and (self.valida_ate is None or self.valida_ate >= timezone.localdate())

    @property
    def tem_preco(self):
        return bool(self.preco_promocao)

    @property
    def lista_condicoes(self):
        # O parcelamento sempre na regra do site (o cartão + 12%, sem juros até
        # as vezes desta promoção; core/parcelas_texto.py), mesmo que alguém
        # digite outra coisa no painel.
        from .parcelas_texto import condicao_em_6x

        return [
            condicao_em_6x(linha.strip(" -•\t"), self.preco_promocao, self.sem_juros_no_cartao)
            for linha in (self.condicoes or "").splitlines()
            if linha.strip(" -•\t")
        ]

    @property
    def condicoes_extras(self):
        """As condições que o bloco de preço não diz (brinde, prazo, "leve 4"...):
        o parcelamento e o "à vista no Pix" já estão no preço do card (seção 98)."""
        from .parcelas_texto import e_linha_do_pagamento

        if not self.preco_promocao:
            return self.lista_condicoes
        return [linha for linha in self.lista_condicoes if not e_linha_do_pagamento(linha)]

    @property
    def todos_brinquedos(self):
        """O principal primeiro, depois os outros, sem repetir."""
        lista = [self.brinquedos] if self.brinquedos_id else []
        vistos = {self.brinquedos_id}
        for brinquedo in self.brinquedos_extras.all():
            if brinquedo.pk not in vistos:
                vistos.add(brinquedo.pk)
                lista.append(brinquedo)
        return lista

    @property
    def preco_tabela(self):
        """O preço "de": o escrito na promoção (`preco_de`) ou a soma dos
        preços de tabela do conjunto (None se algum não tem preço)."""
        if self.preco_de:
            return self.preco_de
        precos = [b.valor_brinquedo for b in self.todos_brinquedos]
        if not precos or any(not p for p in precos):
            return None
        return sum(precos)

    @property
    def desconto_percentual(self):
        tabela = self.preco_tabela
        if not tabela or not self.preco_promocao or self.preco_promocao >= tabela:
            return 0
        return int(round((1 - self.preco_promocao / tabela) * 100))

    class Meta:
        verbose_name = "Promoção"
        verbose_name_plural = "Promoções"


class Cupom(Prime):
    codigo = models.CharField(max_length=12)
    desconto_percentual = models.DecimalField(decimal_places=2, max_digits=10)
    brinquedo = models.ForeignKey(Brinquedos, on_delete=models.CASCADE, related_name='cupom', null=True)
    categoria = models.ForeignKey(CategoriasBrinquedos, on_delete=models.CASCADE, related_name='categoria', null=True)
    cliente = models.ManyToManyField(
        ClientePerfil,
        related_name='cupons',
        blank=True,
        help_text="Somente perfis de cliente podem receber cupons exclusivos.",
    )
    quantidade_uso = models.IntegerField(default=1, null=True)
    todos_usuarios = models.BooleanField(
        default=True,
        help_text=(
            "Quando ativo, qualquer cliente pode usar o cupom. "
            "Quando desativado, somente os clientes selecionados podem usar."
        ),
    )
    exibir_na_vitrine = models.BooleanField(
        "Exibir na área de parceiros",
        default=False,
        help_text=(
            "Mostra o código como benefício público no site. "
            "Cupons pessoais nunca aparecem para outros clientes."
        ),
    )
    reutilizavel = models.BooleanField(
        default=False,
        help_text="Permite que o mesmo cliente use este cupom em mais de um pedido.",
    )
    data_expiracao = models.DateTimeField(
        null=True,
        blank=True,
        help_text="Data e horário após os quais o cupom deixa de ser aceito.",
    )

    def __str__(self):
        return self.codigo

    class Meta:
        verbose_name = "Cupom de Desconto"
        verbose_name_plural = "Cupons de Desconto"


class BrinquedosProjeto(Prime):
    nome_brinquedo_projeto = models.CharField(max_length=150)
    descricao = models.CharField(max_length=999)

    def __str__(self):
        return self.nome_brinquedo_projeto

    @property
    def fotos_no_site(self):
        """As fotos do projeto que saem de algum lugar (seção 133), na ordem de sempre.

        A que só o Cloudinary tinha, fora do ar, sai da galeria (e da capa do
        cartão) até voltar. Usa a galeria já trazida (prefetch): conta de texto.
        """
        from .fotos import foto_disponivel

        return [img for img in self.imagens_brinquedo_projeto.all() if foto_disponivel(img.imagem)]

    class Meta:
        verbose_name = "Brinquedo Projetado"
        verbose_name_plural = "Brinquedos Projetados"


class ImagemProjetoBrinquedo(Prime):
    brinquedo = models.ForeignKey(
        BrinquedosProjeto,
        on_delete=models.CASCADE,
        related_name='imagens_brinquedo_projeto'
    )
    imagem = models.ImageField(upload_to='projetos/', storage=MidiaNoBanco())
    legenda = models.CharField(max_length=255, blank=True, null=True)

    def __str__(self):
        return f"Imagem de {self.brinquedo.nome_brinquedo_projeto}"

    class Meta:
        verbose_name = "Imagem do Brinquedo Projetado"
        verbose_name_plural = "Imagens dos Brinquedos Projetados"


class Projetos(models.Model):
    titulo = models.CharField(max_length=200)
    descricao = models.TextField()
    brinquedo_projetado = models.OneToOneField(
        BrinquedosProjeto,
        related_name='projeto',
        on_delete=models.CASCADE,
        null=True
    )

    def __str__(self):
        return self.titulo

    class Meta:
        verbose_name = "Projeto"
        verbose_name_plural = "Projetos"


class ObjetoTresDProjeto(Prime):
    """O OBJETO 3D de um PROJETO (o brinquedão, o espaço esportivo kids sob medida).

    Feito no painel (Objetos 3D > Criar objeto 3D): pelas fotos do próprio
    projeto e as medidas, ou por um arquivo 3D convertido. A ficha do projeto
    no site ganha "Ver em 3D". Mora numa tabela própria (e não numa coluna
    nova de BrinquedosProjeto) para o site não cair se o código chegar antes
    da migração: sem a tabela, as telas seguem sem o 3D (ver
    `core.objetos_3d.tabela_pronta`).

    `produto` é o PARALELO com a loja: o brinquedo do catálogo que é este
    projeto (ou o mais parecido), escolhido pela equipe entre as sugestões
    (core/produtos_parecidos.py). A ficha mostra "Este projeto na loja".
    """

    projeto = models.OneToOneField(
        BrinquedosProjeto,
        on_delete=models.CASCADE,
        related_name="objeto_3d",
        verbose_name="Projeto",
    )
    arquivo = models.FileField(
        upload_to="objetos_3d/projetos/",
        storage=_armazenamento_3d,
        blank=True,
        verbose_name="Arquivo 3D (.glb)",
    )
    medidas = models.JSONField(default=list, blank=True, verbose_name="Medidas do objeto")
    origem = models.CharField(max_length=20, blank=True, verbose_name="Feito a partir de")
    modo = models.CharField(max_length=20, blank=True, verbose_name="Jeito")
    produto = models.ForeignKey(
        Brinquedos,
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name="projetos_parecidos",
        verbose_name="Produto da loja",
    )

    def __str__(self):
        return f"Objeto 3D — {self.projeto}"

    @property
    def url(self):
        try:
            return self.arquivo.url if self.arquivo else ""
        except Exception:  # noqa: BLE001 -- armazenamento fora do ar: a ficha segue sem o 3D
            return ""

    class Meta:
        verbose_name = "Objeto 3D de projeto"
        verbose_name_plural = "Objetos 3D de projetos"


class Eventos(models.Model):
    titulo = models.CharField(max_length=200)
    descricao = models.TextField()
    brinquedos = models.ManyToManyField(
        Brinquedos,
        related_name='eventos_brinquedos'
    )

    def __str__(self):
        return self.titulo

    class Meta:
        verbose_name = "Evento"
        verbose_name_plural = "Eventos"


class ImagemEvento(models.Model):
    evento = models.ForeignKey(  # ✔ CORRETO AGORA
        Eventos,
        on_delete=models.CASCADE,
        related_name='imagens_evento',
        null=True

    )
    imagem = models.ImageField(upload_to='eventos/', storage=MidiaNoBanco())
    legenda = models.CharField(max_length=255, blank=True, null=True)

    def __str__(self):
        return f"Imagem de {self.evento.titulo}"

    class Meta:
        verbose_name = "Imagem do Evento"
        verbose_name_plural = "Imagens dos Eventos"


class BrinquedoSobMedida(models.Model):
    brinquedo_original = models.ForeignKey(Brinquedos, on_delete=models.CASCADE)
    altura = models.DecimalField(max_digits=10, decimal_places=2)
    largura = models.DecimalField(max_digits=10, decimal_places=2)
    profundidade = models.DecimalField(max_digits=10, decimal_places=2)
    valor_calculado = models.DecimalField(max_digits=10, decimal_places=2)

    def __str__(self):
        return self.brinquedo_original.nome_brinquedo

    class Meta:
        verbose_name = "Brinquedo Sob Medida"
        verbose_name_plural = "Brinquedos Sob Medida"


class Carrinho(Prime):
    cliente = models.ForeignKey(
        ClientePerfil,
        on_delete=models.CASCADE,
        related_name='carrinhos',
        null=True
    )

    cupom = models.ForeignKey(
        Cupom,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name='carrinhos'
    )

    TIPO_ENVIO = [
        ('frete', 'Frete'),
        ('retirada', 'Retirada'),
    ]

    tipo_envio = models.CharField(
        max_length=30,
        choices=TIPO_ENVIO,
        default='frete'
    )

    cpf_cnpj = models.CharField(
        max_length=18,
        null=True,
        blank=True
    )

    mp_payment_id = models.CharField(max_length=100, null=True, blank=True)

    @property
    def total_bruto(self):
        total = sum(
            (item.subtotal for item in self.itens.all()),
            Decimal("0.00")
        )
        return total.quantize(Decimal("0.01"))

    @property
    def valor_desconto(self):
        if not self.cupom:
            return Decimal("0.00")

        percentual = self.cupom.desconto_percentual
        desconto = (self.total_bruto * percentual) / Decimal("100")

        return desconto.quantize(Decimal("0.01"))

    @property
    def total_liquido(self):
        return (self.total_bruto - self.valor_desconto).quantize(Decimal("0.01"))

    @property
    def valor_frete(self):
        if self.tipo_envio != "frete":
            return Decimal("0.00")
        try:
            return self.frete.valor or Decimal("0.00")
        except Frete.DoesNotExist:
            return Decimal("0.00")

    @property
    def total_final(self):
        return (self.total_liquido + self.valor_frete).quantize(Decimal("0.01"))

    def __str__(self):
        if self.cliente and self.cliente.user:
            return f"Carrinho de {self.cliente.user.username}"
        return f"Carrinho #{self.id}"


class ItemCarrinho(Prime):
    carrinho = models.ForeignKey(
        Carrinho,
        on_delete=models.CASCADE,
        related_name='itens'
    )

    content_type = models.ForeignKey(ContentType, on_delete=models.CASCADE)
    object_id = models.PositiveIntegerField()

    item = GenericForeignKey('content_type', 'object_id')

    quantidade = models.PositiveIntegerField(default=1)
    # o adesivo escolhido na página do produto (VarianteAdesivo.nome): a equipe sabe qual foi pedido
    adesivo = models.CharField(max_length=60, blank=True, default="", verbose_name="Adesivo")
    # A MÁQUINA SAI COM O SISTEMA DE FICHA (LEIA-ME-V10, seção 150)? Escolhido
    # na página do produto. Só vale para a máquina que oferece a opção: o
    # preço é sempre conferido no servidor (`ficha_vale`), e o mesmo produto
    # com e sem sistema de ficha são duas linhas do carrinho.
    com_ficha = models.BooleanField("Com sistema de ficha", default=False)

    @property
    def ficha_vale(self):
        """A escolha "com sistema de ficha" vale AGORA para este item?

        Só para brinquedo, e só enquanto a máquina oferece a opção (o
        acréscimo definido, a regra ou a palavra da Gestão). Marcado num
        item que não oferece -- um POST feito à mão, ou a Gestão desligou
        depois --, não soma nada e não aparece no nome.
        """
        if not self.com_ficha:
            return False
        guardado = getattr(self, "_ficha_vale", None)
        if guardado is None:
            try:
                from sistema_interno import moedeiro

                item = self.item
                guardado = bool(hasattr(item, "valor_brinquedo") and moedeiro.oferece(item))
            except Exception:  # noqa: BLE001 -- na dúvida, o preço do cadastro
                guardado = False
            self._ficha_vale = guardado
        return guardado

    @property
    def preco_unitario(self):

        if hasattr(self.item, 'valor_brinquedo'):
            if self.ficha_vale and self.item.valor_brinquedo is not None:
                from sistema_interno import moedeiro

                # o preço COM: o do cadastro + o acréscimo único (seção 148)
                return self.item.valor_brinquedo + moedeiro.acrescimo()
            return self.item.valor_brinquedo

        if hasattr(self.item, 'valor_combo'):
            return self.item.valor_combo

        if hasattr(self.item, 'preco_promocao'):
            return self.item.preco_promocao

        if hasattr(self.item, 'preco_venda'):
            return self.item.preco_venda or 0

        return 0

    @property
    def subtotal(self):

        preco = Decimal(self.preco_unitario or 0)

        total = preco * Decimal(self.quantidade)

        return total.quantize(
            Decimal("0.01"),
            rounding=ROUND_HALF_UP
        )

    def __str__(self):
        return f"{self.nome_com_adesivo} (x{self.quantidade})"

    @property
    def nome_com_adesivo(self):
        """O nome do item como vai para o pedido: com o adesivo e o sistema de ficha, quando há."""
        nome = str(self.item) if self.item else "Produto removido"
        if self.adesivo:
            nome = f"{nome} — adesivo {self.adesivo}"
        if self.ficha_vale:
            nome = f"{nome} — com sistema de ficha"
        return nome


from django.db import IntegrityError, transaction


class Frete(Prime):
    carrinho = models.OneToOneField(
        Carrinho,
        on_delete=models.CASCADE,
        related_name='frete',
        null=True
    )

    cep = models.CharField(max_length=9, null=True, blank=True)

    rua = models.CharField(max_length=180, null=True, blank=True)
    bairro = models.CharField(max_length=90, null=True, blank=True)
    cidade = models.CharField(max_length=90, null=True, blank=True)
    estado = models.CharField(max_length=90, null=True, blank=True)
    numero = models.CharField(max_length=20, null=True, blank=True)

    latitude = models.DecimalField(
        max_digits=9, decimal_places=6, null=True, blank=True,
        help_text="Geocodificado automaticamente a partir do CEP quando o frete é calculado."
    )
    longitude = models.DecimalField(
        max_digits=9, decimal_places=6, null=True, blank=True,
        help_text="Geocodificado automaticamente a partir do CEP quando o frete é calculado."
    )

    valor = models.DecimalField(max_digits=10, decimal_places=2, default=0)

    distancia_km = models.DecimalField(
        max_digits=6,
        decimal_places=2,
        null=True,
        blank=True
    )

    tempo_estimado_min = models.PositiveIntegerField(
        null=True,
        blank=True
    )

    def __str__(self):
        return f"Frete carrinho #{self.carrinho.id} - R$ {self.valor}"


#: A situação que o pedido tinha no banco ainda não foi lida (o campo veio
#: adiado num `.only()`/`.defer()`): o `save()` pergunta ao banco, uma vez.
_SITUACAO_DESCONHECIDA = object()


class Pedido(Prime):
    STATUS_CHOICES = (
        ('aguardando_pagamento', 'Aguardando pagamento'),
        ('pago', 'Pago'),
        ('em_preparacao', 'Em preparação'),
        ('saiu_entrega', 'Saiu para entrega'),
        ('finalizado', 'Finalizado'),
        ('cancelado', 'Cancelado'),
    )

    TIPO_ENVIO = Carrinho.TIPO_ENVIO

    carrinho_origem = models.ForeignKey(
        Carrinho,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name='pedidos_gerados'
    )

    impresso = models.BooleanField(default=False, null=True, blank=True)

    # ------------------------------------------------------------------
    # O FUNIL: PEDIDO PAGO É VENDA (LEIA-ME-V10, seção 89)
    # ------------------------------------------------------------------
    # "Pedidos vêm do site, orçamento a gente faz aqui manual, os dois devem
    # virar vendas após a finalização." A venda é uma tabela só (`Venda`,
    # abaixo), a mesma de onde o Financeiro tira a receita -- pelo MÊS DA
    # VENDA. O orçamento vira venda quando o pagamento chega a 100%; o
    # pedido do site é pago por inteiro no checkout, então o equivalente
    # dele é o pagamento aprovado. Daí a regra:
    #
    #     o pedido TEM venda  <=>  a situação é uma destas.
    #
    # Pago, em preparação, saiu para entrega e finalizado: uma venda, uma
    # só (o um-para-um da `Venda.pedido` garante). Aguardando pagamento e
    # cancelado: nenhuma -- se a venda existia (um pedido pago cancelado
    # depois, o estorno), ela SAI, como sai a do orçamento que deixa de
    # estar 100% pago. É dado derivado do pagamento, não um registro à parte.
    #
    # Quem acerta é `acertar_venda`: o painel (o andamento do pedido), o
    # `finalizar` e o sinal do pagamento aprovado (core/signals.py) -- o
    # checkout não é tocado, e o pagamento nunca falha por causa da venda.
    SITUACOES_PAGAS = ("pago", "em_preparacao", "saiu_entrega", "finalizado")

    #: O caminho do pedido depois de pago, na ordem em que a fábrica anda.
    #: Na retirada, "saiu_entrega" é o "Pronto para retirada" (seção 106):
    #: a máquina pronta, esperando o cliente na fábrica.
    ANDAMENTO = ("pago", "em_preparacao", "saiu_entrega", "finalizado")

    # ---------------- as fases, com data (LEIA-ME-V10, seção 106) ----------------
    # "Em todos os pedidos devemos ter esse faseamento, para o cliente
    # conseguir ver tudo certinho até a entrega." A linha do tempo de Meus
    # pedidos precisa do DIA de cada fase ("Pago em 12/11", "Saiu em 18/11"),
    # e o pedido só guardava a situação de agora. Cada data é gravada
    # sozinha pelo `save()` quando a situação muda -- venha a mudança do
    # webhook do Mercado Pago, da conferência do pagamento, do painel ou do
    # admin --, sem ninguém precisar lembrar.
    DATA_DA_SITUACAO = {
        "pago": "pago_em",
        "em_preparacao": "preparacao_em",
        "saiu_entrega": "enviado_em",
        "finalizado": "entregue_em",
        "cancelado": "cancelado_em",
    }

    pago_em = models.DateTimeField("Pago em", null=True, blank=True)
    preparacao_em = models.DateTimeField("Em preparação desde", null=True, blank=True)
    enviado_em = models.DateTimeField(
        "Saiu para entrega (ou pronto para retirada) em", null=True, blank=True,
    )
    entregue_em = models.DateTimeField("Entregue (ou retirado) em", null=True, blank=True)
    cancelado_em = models.DateTimeField("Cancelado em", null=True, blank=True)

    # O ENVIO: quem leva e como o cliente acompanha. O nome da
    # transportadora é TEXTO, e não uma chave para `Transportadora`: o
    # `core` não depende do `sistema_interno`, e o pedido entregue continua
    # dizendo quem levou mesmo que a transportadora saia da lista depois.
    transportadora_envio = models.CharField(
        "Transportadora", max_length=120, blank=True, default="",
        help_text="Quem leva o pedido (ou “Entrega própria”).",
    )
    codigo_rastreio = models.CharField("Código de rastreio", max_length=60, blank=True, default="")
    link_rastreio = models.URLField("Link de rastreio", max_length=500, blank=True, default="")

    @classmethod
    def from_db(cls, db, field_names, values):
        """Guarda a situação lida do banco: é com ela que o `save()` compara.

        Sem isto, saber se a situação mudou custaria uma consulta a cada
        gravação -- e o pedido é gravado à toa o tempo todo (impresso,
        prazo, e-mail enviado).
        """
        instancia = super().from_db(db, field_names, values)
        instancia._situacao_gravada = instancia.__dict__.get("status", _SITUACAO_DESCONHECIDA)
        return instancia

    def refresh_from_db(self, using=None, fields=None, from_queryset=None):
        super().refresh_from_db(using=using, fields=fields, from_queryset=from_queryset)
        if fields is None or "status" in fields:
            self._situacao_gravada = self.__dict__.get("status", _SITUACAO_DESCONHECIDA)

    def _datas_da_mudanca(self, anterior, agora=None):
        """Acerta as datas das fases para a situação de agora. Devolve os campos mexidos.

        * a fase em que o pedido ENTRA ganha a data de agora (se ainda não
          tinha: voltar a "pago" por correção não muda o dia do pagamento);
        * as fases de antes que ficaram sem data -- o pedido que pulou de
          "pago" direto para "saiu para entrega" -- ganham a mesma data: o
          cliente nunca vê uma fase "feita" sem dia;
        * as fases DEPOIS da de agora perdem a data (a volta de correção:
          o "saiu para entrega" por engano não fica como se tivesse saído);
        * sair do "cancelado" (só pelo admin) apaga a data do cancelamento.
          Cancelar não apaga nada: a linha do tempo para onde parou.
        """
        agora = agora or django_timezone.now()
        mexidos = []

        def gravar(campo, valor):
            if getattr(self, campo) != valor:
                setattr(self, campo, valor)
                mexidos.append(campo)

        if self.status == "cancelado":
            if self.cancelado_em is None:
                gravar("cancelado_em", agora)
            return mexidos

        if anterior == "cancelado":
            gravar("cancelado_em", None)

        posicao = self.ANDAMENTO.index(self.status) if self.status in self.ANDAMENTO else -1
        for indice, passo in enumerate(self.ANDAMENTO):
            campo = self.DATA_DA_SITUACAO[passo]
            if indice <= posicao:
                if getattr(self, campo) is None:
                    gravar(campo, agora)
            else:
                gravar(campo, None)
        return mexidos

    @property
    def retirada(self):
        return self.tipo_envio == "retirada"

    @property
    def situacao_texto(self):
        """A situação como a equipe e o cliente leem: na retirada, o "saiu
        para entrega" é "Pronto para retirada"."""
        if self.status == "saiu_entrega" and self.retirada:
            return "Pronto para retirada"
        return self.get_status_display()

    #: As formas do checkout traduzidas para as da venda (que não separa
    #: crédito de débito: as duas são "cartão").
    FORMA_DA_VENDA = {"pix": "pix", "credito": "cartao", "debito": "cartao", "boleto": "boleto"}

    # ---------------- o tempo de produção ----------------
    # "O tempo de produção a gente deve poder informar em cada pedido ou
    # orçamento." Em DIAS ÚTEIS (core/producao.py), e a previsão sai
    # sozinha a partir do começo: o dia em que o pagamento foi aprovado.
    prazo_producao_dias = models.PositiveSmallIntegerField(
        "Prazo de produção (dias úteis)",
        null=True,
        blank=True,
        help_text="Quantos dias úteis a fábrica leva para deixar o pedido pronto.",
    )
    producao_inicio = models.DateField(
        "Começo da contagem da produção",
        null=True,
        blank=True,
        help_text="O dia do pagamento aprovado. Preenchido sozinho.",
    )

    @property
    def pago(self):
        return self.status in self.SITUACOES_PAGAS

    @property
    def inicio_da_producao(self):
        """De quando os dias úteis contam: o pagamento aprovado.

        O campo é gravado quando o pedido vira venda; o pedido pago de antes
        desta versão (sem o campo) conta do dia em que foi feito -- a
        reserva nasce no início do pagamento, minutos antes da aprovação.
        """
        if self.producao_inicio:
            return self.producao_inicio
        if self.pago and self.criacao:
            return django_timezone.localtime(self.criacao).date()
        return None

    @property
    def previsao_producao(self):
        from .producao import somar_dias_uteis

        return somar_dias_uteis(self.inicio_da_producao, self.prazo_producao_dias)

    @property
    def texto_producao(self):
        """"Produção: 15 dias úteis — previsão 04/12" (Meus pedidos, painel)."""
        from .producao import texto_da_producao

        return texto_da_producao(self.prazo_producao_dias, self.previsao_producao)

    @property
    def documento_da_venda(self):
        """O CPF/CNPJ que a venda leva, sem pontuação (cabe nas 16 da venda).

        O pedido não guarda documento; o carrinho de origem guarda o que o
        cliente digitou no checkout. É o melhor que existe -- e fica vazio
        quando não há.
        """
        carrinho = self.carrinho_origem if self.carrinho_origem_id else None
        texto = (getattr(carrinho, "cpf_cnpj", "") or "")
        return "".join(letra for letra in texto if letra.isalnum()).upper()[:14]

    def acertar_venda(self):
        """Cria (uma só) ou tira a venda conforme a situação de AGORA.

        Lê a situação do banco, com a linha do pedido travada: o webhook e a
        consulta do pagamento chegam juntos, e duas abas do painel também --
        nenhuma das duas cria a segunda venda (e o um-para-um da venda é a
        última trava). Devolve ("criada" | "desfeita" | "", id da venda).
        """
        with transaction.atomic():
            # Sem `select_related` aqui: no PostgreSQL o FOR UPDATE não
            # aceita o lado nulo de um JOIN (o carrinho de origem é nulo).
            atual = type(self).objects.select_for_update().get(pk=self.pk)
            venda = Venda.objects.filter(pedido_id=atual.pk).first()

            if atual.status in self.SITUACOES_PAGAS:
                if atual.producao_inicio is None:
                    # `update`, e não `save`: o sinal do pedido escuta o
                    # `save`, e isto não é mudança de situação.
                    hoje = django_timezone.localdate()
                    type(self).objects.filter(pk=atual.pk).update(producao_inicio=hoje)
                    self.producao_inicio = hoje
                if venda is not None:
                    return "", venda.pk
                try:
                    with transaction.atomic():
                        venda = Venda.objects.create(
                            pedido=atual,
                            valor_pago=atual.total_cobrado,
                            forma_pagamento=self.FORMA_DA_VENDA.get(atual.forma_pagamento or ""),
                            confirmado=True,
                            cpf=atual.documento_da_venda or None,
                        )
                except IntegrityError:
                    # A outra ponta chegou primeiro: a venda dela vale.
                    return "", Venda.objects.get(pedido_id=atual.pk).pk
                return "criada", venda.pk

            if venda is not None:
                venda_id = venda.pk
                venda.delete()
                return "desfeita", venda_id
            return "", None

    @classmethod
    def acertar_venda_do_pedido(cls, pedido_id):
        """O mesmo acerto pelo número (o sinal guarda só o número)."""
        pedido = cls.objects.filter(pk=pedido_id).first()
        if pedido is None:
            return "", None
        return pedido.acertar_venda()

    def proximas_situacoes(self):
        """Para onde o painel pode levar o pedido a partir de agora.

        Aguardando pagamento: nada -- quem paga é o cliente, pelo checkout.
        Cancelado: nada, é o fim. Pago em diante: qualquer passo do
        andamento (para a frente ou de volta, a correção existe) e o
        cancelamento. Na retirada, o "saiu para entrega" é o "Pronto para
        retirada" (seção 106): a fase com dia que o cliente acompanha.
        """
        if self.status not in self.SITUACOES_PAGAS:
            return []
        return [passo for passo in self.ANDAMENTO if passo != self.status] + ["cancelado"]

    def mudar_situacao(self, nova, envio=None):
        """Leva o pedido a `nova` (o andamento do painel) e acerta a venda.

        Devolve ("criada" | "desfeita" | "", id da venda). Levanta
        ValueError com a frase da tela quando o passo não existe a partir
        da situação de agora. `envio` ({transportadora_envio, codigo_rastreio,
        link_rastreio}, já conferido por `core.fases_pedido.ler_envio`) é
        gravado JUNTO com a situação: o cliente nunca vê "Saiu para entrega"
        sem saber por qual transportadora (seção 106).
        """
        rotulos = dict(self.STATUS_CHOICES)
        if nova not in rotulos:
            raise ValueError("Situação desconhecida para o pedido.")
        envio = dict(envio or {})
        with transaction.atomic():
            atual = type(self).objects.select_for_update().get(pk=self.pk)
            for campo, valor in envio.items():
                setattr(atual, campo, valor)
                setattr(self, campo, valor)
            if nova == atual.status:
                if envio:
                    atual.save(update_fields=[*envio, "atualizado"])
                return atual.acertar_venda()
            if nova not in atual.proximas_situacoes():
                if atual.status == "aguardando_pagamento":
                    raise ValueError(
                        "Este pedido ainda espera o pagamento do cliente. "
                        "Ele anda sozinho quando o pagamento for aprovado."
                    )
                raise ValueError(
                    f"O pedido está “{atual.get_status_display()}” e não pode "
                    f"ir para “{rotulos[nova]}”."
                )
            atual.status = nova
            # as datas das fases entram sozinhas no `save()` (seção 106)
            atual.save(update_fields=["status", *envio, "atualizado"])
            self.status = nova
            for campo in self.DATA_DA_SITUACAO.values():
                setattr(self, campo, getattr(atual, campo))
            self._situacao_gravada = nova
            return atual.acertar_venda()

    def finalizar(self, forma_pagamento=None):
        """Finaliza o pedido pago e devolve a venda dele (uma só).

        A venda normalmente já existe -- nasce no pagamento aprovado -- e
        aqui só é garantida. `forma_pagamento` fica pela compatibilidade:
        a forma da venda sai do próprio pedido.
        """
        self.mudar_situacao("finalizado")
        return Venda.objects.filter(pedido_id=self.pk).first()

    FORMA_PAGAMENTO_CHOICES = (
        ('pix', 'PIX'),
        ('credito', 'Cartão de Crédito'),
        ('debito', 'Cartão de Débito'),
        ('boleto', 'Boleto'),
    )

    cliente = models.ForeignKey(
        ClientePerfil,
        on_delete=models.SET_NULL,
        related_name='pedidos',
        null=True, blank=True
    )

    status = models.CharField(
        max_length=30,
        choices=STATUS_CHOICES,
        default='aguardando_pagamento'
    )

    # Modo de envio NO MOMENTO em que o pedido foi criado. Precisa ser
    # gravado aqui (e não só lido de carrinho_origem.tipo_envio) porque
    # o Carrinho é reaproveitado pelo cliente entre compras -- se ele
    # mudar de "retirada" para "frete" (ou vice-versa) num pedido novo,
    # os pedidos antigos não podem mudar de tipo junto.
    tipo_envio = models.CharField(
        max_length=30,
        choices=TIPO_ENVIO,
        default='frete'
    )

    rua = models.CharField(max_length=180, null=True, blank=True)
    numero = models.CharField(max_length=20, null=True, blank=True)
    bairro = models.CharField(max_length=90, null=True, blank=True)
    cidade = models.CharField(max_length=90, null=True, blank=True)
    estado = models.CharField(max_length=2, null=True, blank=True)
    cep = models.CharField(max_length=9, null=True, blank=True)

    # Coordenadas do endereço de entrega e métricas de frete, também
    # congeladas no momento da criação do pedido -- pela mesma razão
    # acima: o Frete pertence ao Carrinho reaproveitável, então sem
    # esse snapshot um pedido antigo passaria a "herdar" a distância e
    # o tempo estimado da encomenda mais recente do cliente.
    latitude = models.DecimalField(max_digits=9, decimal_places=6, null=True, blank=True)
    longitude = models.DecimalField(max_digits=9, decimal_places=6, null=True, blank=True)
    distancia_km = models.DecimalField(max_digits=6, decimal_places=2, null=True, blank=True)
    tempo_estimado_min = models.PositiveIntegerField(null=True, blank=True)

    valor_frete = models.DecimalField(max_digits=10, decimal_places=2, null=True, default=0)
    # 🔒 snapshot financeiro
    total_bruto = models.DecimalField(max_digits=10, decimal_places=2, null=True, blank=True)
    valor_desconto = models.DecimalField(max_digits=10, decimal_places=2, default=0, null=True, blank=True)
    total_liquido = models.DecimalField(max_digits=10, decimal_places=2, null=True, blank=True)
    total_final = models.DecimalField(max_digits=10, decimal_places=2, default=0, null=True)

    forma_pagamento = models.CharField(
        max_length=20,
        choices=FORMA_PAGAMENTO_CHOICES,
        null=True,
        blank=True
    )

    mp_payment_id = models.CharField(
        max_length=100,
        null=True,
        blank=True,
        db_index=True
    )
    mp_status = models.CharField(max_length=50, null=True, blank=True)

    # Como o cliente pagou: no cartão de crédito, em quantas parcelas (sem
    # juros, até 10x: checkout.parcelas_maximas) e de quanto cada uma.
    parcelas = models.PositiveSmallIntegerField("Parcelas", default=1)
    valor_parcela = models.DecimalField(
        "Valor de cada parcela", max_digits=10, decimal_places=2,
        null=True, blank=True,
    )
    # O que o cliente pagou de fato (LEIA-ME seção 98): no Pix, o total; no
    # cartão de crédito, o total + 12% (checkout.valor_no_cartao). O total_final
    # continua sendo o preço (o Pix): é ele que a reserva assina e que o save()
    # recalcula. Vazio = ainda não pago.
    valor_cobrado = models.DecimalField(
        "Valor cobrado", max_digits=10, decimal_places=2, null=True, blank=True,
    )

    # O boleto aberto do pedido (LEIA-ME seção 100): o PDF, a linha digitável e
    # o vencimento, para a página de pagamento, Meus pedidos e o e-mail. Ficam
    # depois de pago (é o comprovante); `boleto_aberto` só vale enquanto o pedido espera.
    boleto_url = models.URLField("Boleto (PDF)", max_length=500, blank=True, default="")
    boleto_linha = models.CharField("Linha digitável do boleto", max_length=80, blank=True, default="")
    boleto_vencimento = models.DateTimeField("Vencimento do boleto", null=True, blank=True)

    cupom_codigo = models.CharField(max_length=20, blank=True, null=True)
    cupom_percentual = models.DecimalField(max_digits=10, decimal_places=2, null=True, blank=True)

    @property
    def boleto_aberto(self):
        """O boleto ainda pode ser pago: o pedido espera e o boleto existe."""
        return self.status == "aguardando_pagamento" and bool(self.boleto_url)

    @property
    def pago_sem_juros(self):
        """As vezes pagas no cartão couberam nas sem juros de todos os itens (seção 99)."""
        vezes = self.parcelas or 1
        return all(vezes <= item.sem_juros_no_cartao for item in self.itens.all())

    @property
    def total_cobrado(self):
        """O que o cliente pagou (o cartão com os 12%), ou o total do pedido."""
        return self.valor_cobrado if self.valor_cobrado is not None else self.total_final

    # O pagamento pode ser confirmado pelo webhook com o cliente já fora do
    # site. Estes dois campos guardam o que ainda falta entregar a ele:
    # o aviso na tela e o e-mail. Ambos são marcados só depois de dar certo,
    # então uma falha de rede ou de SMTP apenas adia a entrega — nunca a
    # perde, e nunca duplica.
    confirmacao_notificada = models.BooleanField(
        "Confirmação já exibida ao cliente",
        default=False,
        db_index=True,
    )
    email_confirmacao_enviado = models.BooleanField(
        "E-mail de confirmação enviado",
        default=False,
    )

    # Assinatura do carrinho no instante em que o pedido foi reservado.
    # É ela que amarra a cobrança do Mercado Pago a este pedido: o carrinho
    # é esvaziado na reserva, então a conferência de divergência não pode
    # mais depender de reler os itens do carrinho.
    mp_fingerprint = models.CharField(
        "Assinatura da cobrança",
        max_length=64,
        blank=True,
        default="",
    )

    @property
    def aguardando_pagamento(self):
        return self.status == "aguardando_pagamento"

    @transaction.atomic
    def devolver_ao_carrinho(self):
        """Desfaz a reserva: os itens voltam para o carrinho de origem.

        Chamado quando a cobrança é recusada, cancelada ou expira. Sem isto,
        um Pix abandonado deixaria o cliente sem carrinho e sem pedido pago —
        que é justamente o susto que reservar cedo poderia causar.
        """
        if self.status not in ("aguardando_pagamento", "cancelado"):
            raise ValueError(
                "Só um pedido ainda não pago pode voltar para o carrinho."
            )

        carrinho = self.carrinho_origem
        if carrinho is None:
            raise ValueError("Este pedido não tem carrinho de origem.")

        for item in self.itens.all():
            if not item.content_type_id or not item.object_id:
                # Produto excluído do catálogo depois da reserva: não há o
                # que devolver, e recriar a linha deixaria o carrinho com um
                # item fantasma sem preço.
                continue

            # o adesivo e o sistema de ficha escolhidos voltam com o item (o
            # pedido os guarda no nome: "— adesivo X — com sistema de ficha")
            nome = item.nome_item or ""
            com_ficha = nome.endswith(" — com sistema de ficha")
            if com_ficha:
                nome = nome[: -len(" — com sistema de ficha")]
            adesivo = nome.rsplit(" — adesivo ", 1)[1] if " — adesivo " in nome else ""
            linha, criado = ItemCarrinho.objects.get_or_create(
                carrinho=carrinho,
                content_type_id=item.content_type_id,
                object_id=item.object_id,
                adesivo=adesivo,
                com_ficha=com_ficha,
                defaults={"quantidade": item.quantidade},
            )
            if not criado:
                linha.quantidade += item.quantidade
                linha.save(update_fields=["quantidade"])

        self.status = "cancelado"
        self.mp_payment_id = None
        self.save(update_fields=["status", "mp_payment_id", "atualizado"])

        # A cobrança morreu junto com a reserva.
        Carrinho.objects.filter(pk=carrinho.pk).update(mp_payment_id=None)
        return carrinho

    observacoes = models.TextField(blank=True)

    def save(self, *args, **kwargs):

        if self.total_liquido is None:
            self.total_liquido = Decimal("0.00")

        if self.valor_frete is None:
            self.valor_frete = Decimal("0.00")

        # total final = liquido + frete
        self.total_final = (
                Decimal(self.total_liquido or 0) +
                Decimal(self.valor_frete or 0)
        )

        # AS DATAS DAS FASES (seção 106): só quando a situação vai junto na
        # gravação e mudou de verdade. O `save(update_fields=[...])` de quem
        # muda a situação (o checkout, o painel, a devolução ao carrinho)
        # leva as datas na mesma gravação, sem ninguém precisar listá-las.
        update_fields = kwargs.get("update_fields")
        if update_fields is None or "status" in update_fields:
            mexidos = self._acertar_datas_das_fases()
            if mexidos and update_fields is not None:
                kwargs["update_fields"] = list(dict.fromkeys([*update_fields, *mexidos]))

        super().save(*args, **kwargs)

        if (update_fields is None or "status" in update_fields) and "status" in self.__dict__:
            self._situacao_gravada = self.status

    def _acertar_datas_das_fases(self):
        """Compara com a situação que estava no banco e grava as datas.

        A situação anterior vem do `from_db` (zero consulta). Só o pedido
        lido sem a situação (`.only()`) e que teve a situação trocada
        pergunta ao banco -- uma vez.
        """
        if "status" not in self.__dict__:
            return []  # adiada e não tocada: não mudou
        if self._state.adding:
            anterior = None
        else:
            anterior = getattr(self, "_situacao_gravada", _SITUACAO_DESCONHECIDA)
            if anterior is _SITUACAO_DESCONHECIDA:
                anterior = (
                    type(self)._base_manager.filter(pk=self.pk)
                    .values_list("status", flat=True).first()
                )
        if anterior == self.status:
            return []
        return self._datas_da_mudanca(anterior)

    @classmethod
    def criar_do_carrinho(cls, carrinho):

        frete = None
        if carrinho.tipo_envio == "frete":
            try:
                frete = carrinho.frete
            except Frete.DoesNotExist:
                frete = None

        valor_frete = (
            carrinho.valor_frete
            if frete
            else Decimal("0.00")
        )

        pedido = cls.objects.create(
            carrinho_origem=carrinho,
            cliente=carrinho.cliente,

            tipo_envio=carrinho.tipo_envio,

            total_bruto=carrinho.total_bruto,
            valor_desconto=carrinho.valor_desconto,
            total_liquido=carrinho.total_liquido,
            valor_frete=valor_frete,
            total_final=carrinho.total_final,

            cep=frete.cep if frete else None,
            rua=frete.rua if frete else None,
            numero=frete.numero if frete else None,
            bairro=frete.bairro if frete else None,
            cidade=frete.cidade if frete else None,
            estado=frete.estado if frete else None,
            latitude=frete.latitude if frete else None,
            longitude=frete.longitude if frete else None,
            distancia_km=frete.distancia_km if frete else None,
            tempo_estimado_min=frete.tempo_estimado_min if frete else None,

            cupom_codigo=carrinho.cupom.codigo if carrinho.cupom else None,
            cupom_percentual=carrinho.cupom.desconto_percentual if carrinho.cupom else None,
        )

        return pedido

    def __str__(self):
        if self.cliente and self.cliente.user:
            return f"Pedido #{self.id} - {self.cliente.user.username}"
        return f"Pedido #{self.id}"


class ItemPedido(Prime):
    pedido = models.ForeignKey(
        Pedido,
        on_delete=models.CASCADE,
        related_name='itens'
    )

    # referência apenas histórica
    content_type = models.ForeignKey(ContentType, on_delete=models.SET_NULL, null=True)
    object_id = models.PositiveIntegerField(null=True)
    item_original = GenericForeignKey('content_type', 'object_id')

    nome_item = models.CharField(max_length=255)
    tipo_item = models.CharField(
        max_length=30,
        choices=(
            ('brinquedo', 'Brinquedo'),
            ('combo', 'Combo'),
            ('promocao', 'Promoção'),
            ('pecas', 'Peças'),
        )
    )

    preco_unitario = models.DecimalField(max_digits=10, decimal_places=2)
    quantidade = models.PositiveIntegerField()
    subtotal = models.DecimalField(max_digits=10, decimal_places=2)
    # As vezes sem juros do objeto no momento do pedido (LEIA-ME seção 99): o
    # cartão cobra os juros deste item só acima delas. Vazio (pedidos antigos):
    # o padrão do tipo (promoção 10x, o resto 6x).
    parcelas_sem_juros = models.PositiveSmallIntegerField("Parcelas sem juros", null=True, blank=True)
    # O cartão deste item saiu sem os 12% (o objeto "sem acréscimo" na hora do
    # pedido; LEIA-ME seção 185). Pedidos antigos: falso (a regra de sempre).
    cartao_sem_acrescimo = models.BooleanField("Sem acréscimo do cartão", default=False)

    @property
    def sem_juros_no_cartao(self):
        from .parcelas_texto import normalizar_sem_juros, padrao_do_tipo

        return normalizar_sem_juros(
            self.parcelas_sem_juros, padrao_do_tipo(self.tipo_item), sem_acrescimo=self.cartao_sem_acrescimo,
        )

    def __str__(self):
        return f"{self.nome_item} (x{self.quantidade})"


class Venda(Prime):
    pedido = models.OneToOneField(
        Pedido,
        on_delete=models.PROTECT,
        related_name='venda',
        null=True
    )

    valor_pago = models.DecimalField(max_digits=10, decimal_places=2, null=True)
    forma_pagamento = models.CharField(max_length=30,
                                       choices=(
                                           ('pix', 'PIX'),
                                           ('cartao', 'Cartão'),
                                           ('boleto', 'Boleto'),
                                           ('dinheiro', 'Dinheiro'),
                                           ('whatsapp', 'WhatsApp'),
                                       ),
                                       null=True

                                       )

    confirmado = models.BooleanField(default=False)
    cpf = models.CharField(max_length=16, null=True)

    # DUAS ORIGENS. A venda nasce do pedido do site (`pedido`) ou do
    # orçamento do painel pago 100% (`orcamento`, a ponta que mora no
    # `sistema_interno.Orcamento.venda` -- o `core` não depende dele).
    @property
    def orcamento_de_origem(self):
        """O orçamento que gerou esta venda, ou None (venda do site)."""
        if self.pedido_id:
            return None
        # Sem orçamento, o acesso reverso levanta DoesNotExist (que também
        # é AttributeError): o `getattr` com padrão resolve os dois casos.
        return getattr(self, "orcamento", None)

    @property
    def origem(self):
        """"orcamento" ou "site" -- a etiqueta da tela de Vendas."""
        return "orcamento" if self.orcamento_de_origem is not None else "site"

    @property
    def origem_objeto(self):
        """O pedido ou o orçamento de onde a venda veio (ou None)."""
        if self.pedido_id:
            return self.pedido
        return self.orcamento_de_origem

    # O TEMPO DE PRODUÇÃO VIAJA COM A VENDA, MAS NÃO É COPIADO.
    #
    # Quem informa o prazo é a equipe, no pedido ou no orçamento; a venda
    # lê de lá. Uma cópia aqui seria um segundo número para o mesmo prazo,
    # e na primeira correção os dois divergiriam.
    @property
    def prazo_producao_dias(self):
        origem = self.origem_objeto
        return getattr(origem, "prazo_producao_dias", None)

    @property
    def previsao_producao(self):
        origem = self.origem_objeto
        return getattr(origem, "previsao_producao", None)

    @property
    def texto_producao(self):
        origem = self.origem_objeto
        return getattr(origem, "texto_producao", "") or ""

    def __str__(self):
        # Venda de orçamento não tem pedido: `self.pedido.id` estourava
        # AttributeError em qualquer lugar que imprimisse a venda (admin,
        # rastro de exclusão, log).
        if self.pedido_id:
            return f"Venda do Pedido #{self.pedido_id}"
        orcamento = self.orcamento_de_origem
        if orcamento is not None:
            return f"Venda do orçamento nº {orcamento.numero_documento}"
        return f"Venda #{self.pk}"


class Manutencao(models.Model):
    STATUS_CHOICES = [
        ('P', 'Pendente'),
        ('A', 'Em andamento'),
        ('C', 'Concluída'),
        ('X', 'Cancelada'),
    ]

    brinquedo = models.ForeignKey(
        Brinquedos,
        on_delete=models.SET_NULL,
        related_name='brinquedo_manutencoes',
        null=True,
        blank=True
    )
    brinquedo_nao_listado = models.BooleanField(
        default=False,
        help_text="Marque quando o equipamento não estiver no catálogo."
    )
    brinquedo_descricao_livre = models.CharField(
        max_length=180,
        blank=True,
        default="",
        help_text=(
            "Identificação manual para equipamentos não catalogados, "
            "não registrados ou antigos."
        )
    )
    descricao = models.TextField(max_length=999)

    usuario = models.ForeignKey(
        ClientePerfil,
        on_delete=models.CASCADE,
        related_name='manutencoes'
    )

    telefone_contato = models.CharField(
        max_length=20,
        help_text="Telefone para contato",
        null=True
    )

    cep = models.CharField(
        max_length=9,
        help_text="Formato: 00000-000",
        null=True
    )
    endereco = models.CharField(max_length=255, null=True)
    numero = models.CharField(max_length=20, null=True)
    complemento = models.CharField(
        max_length=100,
        blank=True,
        null=True
    )
    bairro = models.CharField(max_length=100, null=True, blank=True)
    cidade = models.CharField(max_length=100, null=True, blank=True)
    estado = models.CharField(max_length=2, null=True, blank=True)

    status = models.CharField(
        max_length=1,
        choices=STATUS_CHOICES,
        default='P'
    )
    criado_em = models.DateTimeField(auto_now_add=True)
    atualizada_em = models.DateTimeField(auto_now=True, null=True)

    @property
    def nome_equipamento(self):
        if self.brinquedo_id:
            return str(self.brinquedo)

        descricao_livre = (self.brinquedo_descricao_livre or "").strip()
        if descricao_livre:
            return descricao_livre

        return "Equipamento antigo ou não catalogado"

    def __str__(self):
        return f"{self.nome_equipamento} - {self.get_status_display()}"


class ManutencaoImagem(models.Model):
    manutencao = models.ForeignKey(
        Manutencao,
        on_delete=models.CASCADE,
        related_name='imagens'
    )
    imagem = models.ImageField(upload_to='manutencoes/')


class ListaDesejos(Prime):
    brinquedos = models.ManyToManyField(Brinquedos, related_name='lista_desejos')

    def __str__(self):
        return self.brinquedos.nome_brinquedo

    class Meta:
        verbose_name = "Lista de Desejo"
        verbose_name_plural = "Lista de Desejos"


class BrinquedoClick(Prime):
    brinquedo_clicado = models.ForeignKey(Brinquedos, on_delete=models.SET_NULL, related_name='clicks_brinquedo',
                                          null=True)
    quantidade_click = models.IntegerField(default=1)

    def __str__(self):
        return self.brinquedo_clicado.nome_brinquedo

    class Meta:
        verbose_name = "Brinquedo Clicado"
        verbose_name_plural = "Brinquedos Clicados"


class ComboClick(Prime):
    combo_clicado = models.ForeignKey(
        Combos,
        on_delete=models.SET_NULL,
        related_name='clicks_combo',
        null=True,
        blank=True
    )

    # Snapshot dos dados (permanece mesmo se apagar)
    descricao_combo = models.CharField(max_length=90, null=True)
    valor_combo = models.DecimalField(max_digits=10, decimal_places=2, null=True)

    quantidade_click = models.IntegerField(default=1)

    def __str__(self):
        return self.descricao_combo

    class Meta:
        verbose_name = "Combo Clicado"
        verbose_name_plural = "Combos Clicados"


class PromocaoClick(Prime):
    promocao = models.ForeignKey(
        Promocoes,
        on_delete=models.SET_NULL,
        related_name='clicks_promocao',
        null=True,
        blank=True
    )

    # SNAPSHOT (permanece após exclusão)
    descricao_promocao = models.CharField(max_length=120, null=True)
    preco_promocao = models.DecimalField(max_digits=10, decimal_places=2, null=True)

    quantidade_click = models.IntegerField(default=1)

    def __str__(self):
        return self.descricao_promocao

    class Meta:
        verbose_name = "Promoção Clicada"
        verbose_name_plural = "Promoções Clicadas"


class CategoriaClick(Prime):
    categoria = models.ForeignKey(
        CategoriasBrinquedos,
        on_delete=models.SET_NULL,
        related_name='clicks_categoria',
        null=True,
        blank=True
    )

    # SNAPSHOT
    nome_categoria = models.CharField(max_length=150, null=True)

    quantidade_click = models.IntegerField(default=1)

    def __str__(self):
        return self.nome_categoria

    class Meta:
        verbose_name = "Categoria Clicada"
        verbose_name_plural = "Categorias Clicadas"


class Favorito(Prime):
    """Curtida e lista de desejos de brinquedos e peças de reposição.

    Não exige login. Sem conta o registro pertence ao dispositivo (uma
    chave gravada em cookie no site, ou enviada pelo cabeçalho
    ``X-Dispositivo`` no aplicativo): vale uma curtida por dispositivo.
    Ao entrar na conta o que estava no dispositivo migra para o usuário e
    passa a valer uma por conta, mesmo que a pessoa troque de aparelho.
    """

    class Tipo(models.TextChoices):
        CURTIDA = "curtida", "Curtida"
        DESEJO = "desejo", "Lista de desejos"

    class Origem(models.TextChoices):
        APP = "app", "Aplicativo"
        SITE = "site", "Site"

    tipo = models.CharField(
        max_length=10,
        choices=Tipo.choices,
        db_index=True,
        verbose_name="Tipo",
    )

    brinquedo = models.ForeignKey(
        Brinquedos,
        on_delete=models.CASCADE,
        related_name="favoritos",
        null=True,
        blank=True,
    )
    peca = models.ForeignKey(
        PecasReposicao,
        on_delete=models.CASCADE,
        related_name="favoritos",
        null=True,
        blank=True,
        verbose_name="Peça de reposição",
    )

    usuario = models.ForeignKey(
        User,
        on_delete=models.CASCADE,
        related_name="favoritos",
        null=True,
        blank=True,
    )
    dispositivo = models.CharField(
        max_length=64,
        db_index=True,
        blank=True,
        help_text="Chave anônima do aparelho que registrou a interação.",
    )
    origem = models.CharField(
        max_length=6,
        choices=Origem.choices,
        default=Origem.SITE,
        db_index=True,
    )

    class Meta:
        verbose_name = "Curtida / desejo"
        verbose_name_plural = "Curtidas e desejos"
        ordering = ("-criacao", "-id")
        constraints = [
            # Um produto por registro: ou brinquedo, ou peça.
            models.CheckConstraint(
                condition=(
                    models.Q(brinquedo__isnull=False, peca__isnull=True)
                    | models.Q(brinquedo__isnull=True, peca__isnull=False)
                ),
                name="favorito_um_produto_apenas",
            ),
            # Logado: uma por conta, não importa o aparelho.
            models.UniqueConstraint(
                fields=["tipo", "brinquedo", "usuario"],
                condition=models.Q(
                    usuario__isnull=False,
                    brinquedo__isnull=False,
                ),
                name="favorito_brinquedo_por_conta",
            ),
            models.UniqueConstraint(
                fields=["tipo", "peca", "usuario"],
                condition=models.Q(usuario__isnull=False, peca__isnull=False),
                name="favorito_peca_por_conta",
            ),
            # Visitante: uma por aparelho.
            models.UniqueConstraint(
                fields=["tipo", "brinquedo", "dispositivo"],
                condition=models.Q(
                    usuario__isnull=True,
                    brinquedo__isnull=False,
                ),
                name="favorito_brinquedo_por_dispositivo",
            ),
            models.UniqueConstraint(
                fields=["tipo", "peca", "dispositivo"],
                condition=models.Q(usuario__isnull=True, peca__isnull=False),
                name="favorito_peca_por_dispositivo",
            ),
        ]

    def __str__(self):
        return f"{self.get_tipo_display()} — {self.nome_produto}"

    @property
    def produto(self):
        return self.brinquedo or self.peca

    @property
    def nome_produto(self) -> str:
        if self.brinquedo_id and self.brinquedo:
            return self.brinquedo.nome_brinquedo
        if self.peca_id and self.peca:
            return self.peca.nome
        return "Produto removido"


# ======================================================================
# PONTOS, METAS E LOJA DE CUPONS
#
# A ideia em uma frase: o cliente marca o que gosta no aplicativo, isso
# vira ponto, e ponto vira cupom de desconto na loja do site.
#
# POR QUE UM LIVRO-CAIXA, E NÃO UM CONTADOR. Guardar só o saldo esconde
# de onde ele veio -- e um saldo que ninguém consegue explicar é um saldo
# que ninguém confia, nem o cliente nem o atendimento. Cada linha de
# PontoGanho é um fato ("curtiu o brinquedo 12", "chegou a 5 itens na
# lista", "resgatou o cupom X"), e o saldo é a soma delas. Desfazer a
# curtida apaga a linha correspondente: sem isso, curtir e descurtir em
# sequência viraria uma fábrica de pontos.
# ======================================================================

class PontoGanho(Prime):
    """Uma linha do extrato de pontos do cliente."""

    class Origem(models.TextChoices):
        CURTIDA = "curtida", "Curtida no aplicativo"
        META_DESEJO = "meta_desejo", "Meta da lista de desejos"
        META_CURTIDA = "meta_curtida", "Meta de curtidas"
        RESGATE = "resgate", "Resgate de cupom"
        AJUSTE = "ajuste", "Ajuste manual"
        # os jogos (LEIA-ME-V10, seção 153): fatos definitivos, como o resgate
        PRESENTE_JOGO = "presente_jogo", "Presente do tempo de jogo"
        ANUNCIO = "anuncio", "Anúncio assistido"
        # as fichas dos jogos (seção 161): o gasto para jogar e a devolução automática
        FICHA = "ficha", "Ficha de jogo"
        FICHA_DEVOLVIDA = "ficha_devolvida", "Ficha devolvida"

    #: Origens recalculadas a partir dos favoritos. As demais são
    #: definitivas -- resgate não se refaz sozinho.
    ORIGENS_AUTOMATICAS = (
        Origem.CURTIDA,
        Origem.META_DESEJO,
        Origem.META_CURTIDA,
    )

    usuario = models.ForeignKey(
        User,
        on_delete=models.CASCADE,
        related_name="pontos",
    )
    origem = models.CharField(
        max_length=15,
        choices=Origem.choices,
        db_index=True,
    )
    # Identifica o FATO que gerou os pontos: "favorito:12", "desejo:5",
    # "resgate:31". É o que impede pagar duas vezes pela mesma coisa.
    chave = models.CharField(max_length=60)
    pontos = models.IntegerField(
        help_text="Negativo quando o cliente gasta.",
    )
    descricao = models.CharField(max_length=140, blank=True)

    class Meta:
        verbose_name = "Ponto do cliente"
        verbose_name_plural = "Pontos dos clientes"
        ordering = ("-criacao", "-id")
        constraints = [
            models.UniqueConstraint(
                fields=["usuario", "origem", "chave"],
                name="ponto_um_por_fato",
            ),
        ]

    def __str__(self):
        return f"{self.usuario} · {self.pontos:+d} ({self.get_origem_display()})"


class CarteiraPontos(Prime):
    """Saldo do cliente, mantido junto do extrato.

    Existe para duas coisas que a soma não resolve bem: mostrar o saldo
    sem varrer o extrato a cada tela, e travar a linha no resgate
    (`select_for_update`), para dois toques no mesmo botão não gastarem o
    mesmo ponto duas vezes.
    """

    usuario = models.OneToOneField(
        User,
        on_delete=models.CASCADE,
        related_name="carteira_pontos",
    )
    # Inteiro com sinal de propósito: se o cliente gastar e depois desfazer
    # curtidas, o saldo pode ficar negativo. Preferimos registrar isso a
    # fingir que não aconteceu -- e o resgate já exige saldo suficiente.
    saldo = models.IntegerField(default=0)
    total_ganho = models.PositiveIntegerField(default=0)

    class Meta:
        verbose_name = "Carteira de pontos"
        verbose_name_plural = "Carteiras de pontos"

    def __str__(self):
        return f"{self.usuario} · {self.saldo} pontos"


class RecompensaCupom(Prime):
    """O que o cliente pode trocar por pontos, na loja do aplicativo."""

    nome = models.CharField(max_length=90)
    descricao = models.CharField(max_length=180, blank=True)
    custo_pontos = models.PositiveIntegerField(
        help_text="Quantos pontos o cliente gasta para resgatar.",
    )
    desconto_percentual = models.DecimalField(
        max_digits=5,
        decimal_places=2,
        help_text="Desconto do cupom gerado, em porcentagem.",
    )
    validade_dias = models.PositiveIntegerField(
        default=30,
        help_text="Dias de validade do cupom depois do resgate.",
    )
    # None = sem limite. O limite é por recompensa, não por cliente.
    estoque = models.PositiveIntegerField(
        null=True,
        blank=True,
        help_text="Quantos ainda podem ser resgatados. Vazio = ilimitado.",
    )
    ordem = models.PositiveSmallIntegerField(
        default=1,
        help_text="Posição na vitrine do aplicativo.",
    )
    exibir_na_vitrine_site = models.BooleanField(
        "Mostrar prévia no site",
        default=True,
        help_text=(
            "Exibe a recompensa na área de parceiros, com aviso de que "
            "o resgate por pontos acontece somente no aplicativo."
        ),
    )

    @property
    def disponivel(self) -> bool:
        return bool(self.ativo) and (self.estoque is None or self.estoque > 0)

    class Meta:
        verbose_name = "Recompensa da loja de pontos"
        verbose_name_plural = "Recompensas da loja de pontos"
        ordering = ("ordem", "custo_pontos", "id")

    def __str__(self):
        return f"{self.nome} ({self.custo_pontos} pts)"


class ResgateCupom(Prime):
    """O cupom que o cliente comprou com pontos.

    O cupom gerado é um `Cupom` de verdade, exclusivo daquele cliente:
    assim ele passa pela mesma validação do carrinho que qualquer outro,
    e o checkout não precisa saber que pontos existem.
    """

    usuario = models.ForeignKey(
        User,
        on_delete=models.CASCADE,
        related_name="resgates",
    )
    recompensa = models.ForeignKey(
        RecompensaCupom,
        on_delete=models.PROTECT,
        related_name="resgates",
    )
    cupom = models.OneToOneField(
        Cupom,
        on_delete=models.CASCADE,
        related_name="resgate",
    )
    pontos_gastos = models.PositiveIntegerField()
    expira_em = models.DateTimeField()

    class Meta:
        verbose_name = "Resgate de cupom"
        verbose_name_plural = "Resgates de cupons"
        ordering = ("-criacao", "-id")

    def __str__(self):
        return f"{self.usuario} · {self.cupom.codigo}"


class PartidasDoJogo(models.Model):
    """Quantas vezes cada jogo foi aberto (o "Mais jogados" do portal).

    Uma linha por jogo, pelo slug -- vale para os jogos da casa (core/arena.py)
    e para os cadastrados. Conta o toque em Jogar, no máximo uma vez a cada
    30 minutos por visitante e jogo (core/views_jogos.AbriuJogoView).
    """

    slug = models.SlugField(max_length=80, unique=True)
    partidas = models.PositiveIntegerField(default=0)
    atualizado = models.DateTimeField(auto_now=True)

    class Meta:
        verbose_name = "Partidas de um jogo"
        verbose_name_plural = "Partidas dos jogos"

    def __str__(self):
        return f"{self.slug}: {self.partidas}"


class JogadaRegistrada(models.Model):
    """Cada Jogar de verdade, com data: a base das contas por período do painel.

    `PartidasDoJogo` guarda só o total de cada jogo (o "Mais jogados" do
    portal, no máximo uma vez a cada 30 min por visitante). Aqui fica CADA
    jogada -- quando, qual jogo, de quem (a conta, se tinha) e por onde (a
    página do jogo, o emulador, o app do portal, os jogos da casa) --, para o
    painel contar hoje, a semana, o mês... e saber quem jogou com conta,
    inclusive nos jogos de console, que não têm pontuação nem ranking.

    A mesma pessoa no mesmo jogo dentro de `core.jogadas.REPETIDA_SEGUNDOS`
    é a mesma jogada (o Jogar da página e o do emulador logo em seguida; o
    recarregar da página). A equipe (staff) conta, marcada em `equipe`, para
    o painel poder mostrar com ou sem ela.
    """

    jogo = models.SlugField(max_length=80)
    usuario = models.ForeignKey(
        User, null=True, blank=True, on_delete=models.SET_NULL, related_name="jogadas_registradas",
    )
    equipe = models.BooleanField(default=False)
    # quem não tem conta: um número tirado da sessão (não diz quem é; serve para contar pessoas)
    visitante = models.CharField(max_length=16, blank=True, default="")
    origem = models.CharField(max_length=12, blank=True, default="")
    quando = models.DateTimeField(default=django_timezone.now)

    class Meta:
        verbose_name = "Jogada registrada"
        verbose_name_plural = "Jogadas registradas"
        ordering = ("-quando",)
        indexes = [
            models.Index(fields=("jogo", "-quando"), name="jogada_jogo_quando"),
            models.Index(fields=("-quando",), name="jogada_quando"),
            models.Index(fields=("usuario", "-quando"), name="jogada_usuario_quando"),
        ]

    def __str__(self):
        return f"{self.jogo} · {self.quando:%d/%m %H:%M}"


class AnuncioJogos(Prime):
    """Um anúncio que a equipe põe no portal de jogos (/jogos/).

    Três lugares: a faixa larga do topo, entre as seções do portal e na
    página de cada jogo. O clique passa pelo site (/jogos/anuncio/<id>/) e é
    contado -- é o número que se mostra a quem anuncia.
    """

    TOPO = "topo"
    MEIO = "meio"
    JOGO = "jogo"
    LOCAIS = (
        (TOPO, "Faixa larga no topo do portal"),
        (MEIO, "Entre as seções do portal"),
        (JOGO, "Na página de cada jogo"),
    )
    titulo = models.CharField(max_length=80, verbose_name="Título")
    texto = models.CharField(max_length=160, blank=True, verbose_name="Texto curto")
    imagem = models.ImageField(upload_to="anuncios_jogos/", verbose_name="Imagem",
                               help_text="Topo: 1600×400. Entre seções: 1200×300. Página do jogo: 600×600.")
    link = models.URLField(blank=True, verbose_name="Para onde o clique leva")
    botao = models.CharField(max_length=30, default="Saiba mais", verbose_name="Texto do botão")
    local = models.CharField(max_length=8, choices=LOCAIS, default=MEIO, verbose_name="Onde aparece")
    ordem = models.PositiveSmallIntegerField(default=100, verbose_name="Ordem")
    inicio = models.DateField(null=True, blank=True, verbose_name="Começa em")
    fim = models.DateField(null=True, blank=True, verbose_name="Termina em")
    cliques = models.PositiveIntegerField(default=0, editable=False)

    class Meta:
        verbose_name = "Anúncio do portal de jogos"
        verbose_name_plural = "Anúncios do portal de jogos"
        ordering = ["local", "ordem", "-id"]

    def __str__(self):
        return f"{self.titulo} ({self.get_local_display()})"

    @property
    def imagem_url(self):
        try:
            return self.imagem.url if self.imagem else ""
        except Exception:
            return ""


# ======================================================================
# PRESENTES PELO TEMPO DE JOGO E ANÚNCIOS COM RECOMPENSA (LEIA-ME-V10, seção 153)
#
# A regra mora em core/recompensas_jogos.py. Aqui, só o que vai para o banco:
# a configuração (uma linha só, editada no painel), o tempo de jogo de cada
# conta em cada dia (somado pelo servidor, pulso a pulso) e cada presente
# aberto. Nada é sorteio: o presente de cada marco tem prêmio fixo.
# ======================================================================

class ConfigRecompensasJogos(models.Model):
    """A configuração dos presentes e dos anúncios dos jogos (uma linha só, pk=1).

    Editada no painel (Gestão > Anúncios e presentes dos jogos). Lida a cada
    pulso, por isso fica no cache (core/recompensas_jogos.config) e o cache
    é limpo ao salvar.
    """

    presentes_ligados = models.BooleanField("Presentes ligados", default=True)
    #: Minutos de jogo no dia em que cada presente fica pronto, separados por vírgula.
    presentes_marcos = models.CharField("Marcos (minutos)", max_length=60, default="30,120,240")
    #: Pontos de cada presente, na mesma ordem dos marcos.
    presentes_pontos = models.CharField("Pontos de cada presente", max_length=60, default="20,30,50")
    presentes_por_dia = models.PositiveSmallIntegerField("Presentes por dia", default=3)
    #: Qual presente (1, 2, 3...) dá o cupom no lugar dos pontos. 0 = nenhum.
    presente_cupom_numero = models.PositiveSmallIntegerField("Presente que dá cupom", default=0)
    presente_recompensa = models.ForeignKey(
        "RecompensaCupom", null=True, blank=True, on_delete=models.SET_NULL, related_name="+",
        verbose_name="Cupom do presente",
        help_text="Uma recompensa da loja de pontos. Sem estoque ou desativada, o presente dá os pontos dele.",
    )
    # ---- os anúncios com recompensa (seção 153.2)
    anuncios_ligados = models.BooleanField("Anúncios com recompensa ligados", default=True)
    pontos_por_anuncio = models.PositiveSmallIntegerField("Pontos por anúncio visto até o fim", default=10)
    anuncios_por_dia = models.PositiveSmallIntegerField("Anúncios com pontos por dia", default=5)
    #: Minutos entre um anúncio com pontos e o próximo, da mesma conta.
    intervalo_anuncios = models.PositiveSmallIntegerField("Intervalo entre anúncios (min)", default=3)
    # ---- o Google: anúncios premiados para jogos na web (Ad Placement API; seção 153.3)
    google_ligado = models.BooleanField("Anúncios do Google ligados", default=False)
    #: O código de editor do AdSense ("ca-pub-" e 16 dígitos). Não é segredo (vai na página), mas
    #: mora aqui e não no código: o dono põe quando a conta for aprovada.
    google_cliente = models.CharField("Código de editor (ca-pub-…)", max_length=30, blank=True, default="")
    #: Marca os pedidos de anúncio como direcionados a crianças (o portal tem jogos Kids).
    google_infantil = models.BooleanField("Tratar como conteúdo para crianças", default=True)
    #: data-adbreak-test="on": o Google mostra anúncios simulados (para conferir antes de valer).
    google_teste = models.BooleanField("Modo de teste do Google", default=False)
    #: Os anúncios automáticos (Auto ads) do AdSense na área de jogos: o mesmo script do Google,
    #: carregado em toda página de jogo mesmo sem anúncio premiado (seção 154). O Auto ads em si
    #: se liga no AdSense; o script nunca vai para a loja, o carrinho, o checkout nem o painel.
    google_automaticos = models.BooleanField("Anúncios automáticos do Google no portal de jogos", default=True)
    atualizado = models.DateTimeField(auto_now=True)
    atualizado_por = models.ForeignKey(User, null=True, blank=True, on_delete=models.SET_NULL, related_name="+")

    class Meta:
        verbose_name = "Configuração dos presentes e anúncios dos jogos"
        verbose_name_plural = "Configuração dos presentes e anúncios dos jogos"

    def __str__(self):
        return "Presentes e anúncios dos jogos"

    def save(self, *args, **kwargs):
        self.pk = 1
        super().save(*args, **kwargs)
        from django.core.cache import cache

        cache.delete("ls:config-recompensas-jogos")


class TempoDeJogoDia(models.Model):
    """Quanto tempo a conta passou na área de jogos num dia (contado pelo servidor).

    Cada pulso da página (a aba à vista, com a pessoa mexendo) soma o tempo
    desde o pulso anterior DESTA conta, com teto: muitos pulsos não aceleram
    nada, duas abas não contam em dobro e um intervalo longo (aba escondida,
    parada) não conta. Ver core/recompensas_jogos.pulsar.
    """

    usuario = models.ForeignKey(User, on_delete=models.CASCADE, related_name="tempos_de_jogo")
    dia = models.DateField()
    segundos = models.PositiveIntegerField(default=0)
    ultimo_pulso = models.DateTimeField(null=True, blank=True)
    pulsos = models.PositiveIntegerField(default=0)
    #: Quantos presentes do dia já foram abertos (o próximo é o de número presentes + 1).
    presentes = models.PositiveSmallIntegerField(default=0)

    class Meta:
        verbose_name = "Tempo de jogo no dia"
        verbose_name_plural = "Tempo de jogo por dia"
        constraints = [models.UniqueConstraint(fields=("usuario", "dia"), name="tempo_jogo_um_por_dia")]
        indexes = [models.Index(fields=("dia",), name="tempo_jogo_dia")]

    def __str__(self):
        return f"{self.usuario} · {self.dia:%d/%m} · {self.segundos // 60} min"


class PresenteTempoJogo(models.Model):
    """Um presente aberto: qual (o número do marco no dia), quando e o que deu."""

    usuario = models.ForeignKey(User, on_delete=models.CASCADE, related_name="presentes_de_jogo")
    dia = models.DateField()
    numero = models.PositiveSmallIntegerField()
    marco_minutos = models.PositiveSmallIntegerField()
    pontos = models.IntegerField(default=0)
    resgate = models.ForeignKey("ResgateCupom", null=True, blank=True, on_delete=models.SET_NULL, related_name="+")
    aberto_em = models.DateTimeField(default=django_timezone.now)

    class Meta:
        verbose_name = "Presente do tempo de jogo"
        verbose_name_plural = "Presentes do tempo de jogo"
        ordering = ("-aberto_em",)
        constraints = [
            models.UniqueConstraint(fields=("usuario", "dia", "numero"), name="presente_jogo_um_por_marco"),
        ]
        indexes = [models.Index(fields=("dia",), name="presente_jogo_dia")]

    def __str__(self):
        return f"{self.usuario} · {self.dia:%d/%m} · presente {self.numero}"


class VideoAnuncioJogos(Prime):
    """Um vídeo de parceiro para o anúncio com recompensa da área de jogos (seção 153.2).

    A equipe cadastra no painel (Anúncios e presentes dos jogos): o arquivo
    (até 15 MB, MP4 ou WebM) ou o link de um vídeo hospedado fora, quanto
    tempo é preciso assistir para contar, para onde o clique leva e o
    período. Quem assiste até o fim, com a conta aberta, ganha os pontos da
    configuração. A área de jogos tem jogos Kids: o vídeo pode ser visto por
    crianças.
    """

    titulo = models.CharField("Título", max_length=80)
    parceiro = models.CharField("Parceiro (quem anuncia)", max_length=80, blank=True)
    video = models.FileField("Arquivo do vídeo", upload_to="anuncios_jogos/videos/", blank=True, max_length=200)
    video_link = models.URLField("Link do vídeo (MP4/WebM)", blank=True, max_length=500)
    duracao_minima = models.PositiveSmallIntegerField(
        "Segundos para contar como visto", default=15,
        help_text="Use a duração do vídeo (ou um pouco menos): o servidor só dá os pontos depois deste tempo.",
    )
    link = models.URLField("Para onde o clique leva", blank=True, max_length=500)
    botao = models.CharField("Texto do botão", max_length=30, default="Conhecer")
    inicio = models.DateField("Começa em", null=True, blank=True)
    fim = models.DateField("Termina em", null=True, blank=True)
    ordem = models.PositiveSmallIntegerField("Ordem", default=100)

    class Meta:
        verbose_name = "Vídeo de anúncio dos jogos"
        verbose_name_plural = "Vídeos de anúncio dos jogos"
        ordering = ("ordem", "-id")

    def __str__(self):
        return self.titulo

    def save(self, *args, **kwargs):
        super().save(*args, **kwargs)
        from core.anuncios_jogos import esquecer_no_ar

        esquecer_no_ar()

    @property
    def endereco(self):
        if self.video:
            try:
                return self.video.url
            except Exception:  # noqa: BLE001 -- armazenamento fora do ar
                return self.video_link
        return self.video_link

    def no_ar(self, dia) -> bool:
        return bool(self.ativo and self.endereco and (self.inicio is None or self.inicio <= dia)
                    and (self.fim is None or self.fim >= dia))


class ExibicaoAnuncioJogos(models.Model):
    """Cada vez que um anúncio com recompensa começou: o token, quem, quando e se foi até o fim.

    O token é de uma exibição só: terminar confere que passou o tempo mínimo
    desde o começo (no servidor) e marca `concluida` -- o mesmo token não
    vale de novo. É também a base dos números do painel: exibições, vistas
    até o fim, cliques e pontos, por dia e por anúncio.
    """

    VIDEO = "video"
    GOOGLE = "google"
    FONTES = ((VIDEO, "Vídeo de parceiro"), (GOOGLE, "Google"))

    token = models.CharField(max_length=64, unique=True)
    usuario = models.ForeignKey(User, null=True, blank=True, on_delete=models.SET_NULL, related_name="anuncios_vistos")
    #: quem não tem conta: um número tirado da sessão (não diz quem é)
    visitante = models.CharField(max_length=16, blank=True, default="")
    video = models.ForeignKey(VideoAnuncioJogos, null=True, blank=True, on_delete=models.SET_NULL, related_name="exibicoes")
    fonte = models.CharField(max_length=8, choices=FONTES, default=VIDEO)
    inicio = models.DateTimeField(default=django_timezone.now)
    minimo = models.PositiveSmallIntegerField(default=15)
    concluida = models.DateTimeField(null=True, blank=True)
    pontos = models.IntegerField(default=0)
    clicou = models.BooleanField(default=False)

    class Meta:
        verbose_name = "Exibição de anúncio dos jogos"
        verbose_name_plural = "Exibições de anúncio dos jogos"
        ordering = ("-inicio",)
        indexes = [
            models.Index(fields=("-inicio",), name="exib_anuncio_inicio"),
            models.Index(fields=("usuario", "-concluida"), name="exib_anuncio_usuario"),
        ]

    def __str__(self):
        return f"{self.get_fonte_display()} · {self.inicio:%d/%m %H:%M}"


class ConfigAndroidNuvem(models.Model):
    """O SERVIÇO ANDROID NA NUVEM (LEIA-ME-V10, seção 162): o endereço da API e os limites.

    O token da API NUNCA fica aqui: é a variável de ambiente ANDROID_NUVEM_TOKEN
    (no Render), como as outras chaves do site.
    """

    ligado = models.BooleanField(default=False)
    endereco = models.URLField("Endereço da API do serviço", blank=True, default="")
    sessoes_max = models.PositiveSmallIntegerField("Sessões ao mesmo tempo", default=2)
    minutos_max = models.PositiveSmallIntegerField("Minutos por sessão", default=30)
    atualizado = models.DateTimeField(auto_now=True)

    class Meta:
        verbose_name = "Serviço Android"
        verbose_name_plural = "Serviço Android"


class SessaoAndroid(models.Model):
    """Uma sessão de jogo no Android na nuvem: na fila, jogando ou encerrada. Presa à conta."""

    class Estado(models.TextChoices):
        FILA = "fila", "Na fila"
        ATIVA = "ativa", "Jogando"
        ENCERRADA = "encerrada", "Encerrada"

    usuario = models.ForeignKey(User, on_delete=models.CASCADE, related_name="sessoes_android")
    jogo = models.ForeignKey("JogoCadastrado", on_delete=models.CASCADE, related_name="sessoes_android")
    estado = models.CharField(max_length=10, choices=Estado.choices, default=Estado.FILA, db_index=True)
    token = models.CharField(max_length=48, unique=True)
    remoto = models.CharField(max_length=80, blank=True, default="", help_text="O número da sessão no serviço.")
    whep = models.URLField(max_length=300, blank=True, default="", help_text="Onde o navegador pega a imagem (WebRTC/WHEP), com a chave do site.")
    criada = models.DateTimeField(auto_now_add=True)
    visto = models.DateTimeField(null=True, blank=True, help_text="A última vez que a página perguntou (quem sumiu sai da fila).")
    ativada = models.DateTimeField(null=True, blank=True)
    expira = models.DateTimeField(null=True, blank=True)
    encerrada = models.DateTimeField(null=True, blank=True)
    motivo = models.CharField(max_length=40, blank=True, default="")

    class Meta:
        verbose_name = "Sessão Android"
        verbose_name_plural = "Sessões Android"
        ordering = ("criada", "id")


class FichaJogo(models.Model):
    """Quanto custa jogar um jogo, em pontos (LEIA-ME-V10, seção 161). Sem linha ou 0: grátis.

    Vale para qualquer jogo do portal -- os da casa (que moram no código) e os
    cadastrados --, por isso a chave é o endereço (slug), e não o cadastro.
    """

    slug = models.SlugField(max_length=80, unique=True)
    custo = models.PositiveIntegerField("Custo para jogar (pontos)", default=0)
    minutos = models.PositiveSmallIntegerField("Minutos por ficha", default=15)
    atualizado = models.DateTimeField(auto_now=True)

    class Meta:
        verbose_name = "Ficha de jogo"
        verbose_name_plural = "Fichas dos jogos"

    def __str__(self):
        return f"{self.slug}: {self.custo} pontos / {self.minutos} min"


class PasseFicha(models.Model):
    """Uma ficha usada: o passe para jogar por `segundos_limite` de TEMPO DE JOGO (os pulsos).

    O tempo só anda com a página do jogo à vista e a pessoa jogando (o mesmo
    pulso dos presentes, seção 153.1); o relógio de parede só serve de teto
    (`fim_relogio`), para o passe não ficar guardado para sempre.
    """

    class Estado(models.TextChoices):
        ATIVO = "ativo", "Valendo"
        ACABOU = "acabou", "Acabou"
        DEVOLVIDO = "devolvido", "Devolvido"

    usuario = models.ForeignKey(User, on_delete=models.CASCADE, related_name="passes_ficha")
    slug = models.SlugField(max_length=80, db_index=True)
    nome = models.CharField(max_length=120, blank=True)
    token = models.CharField(max_length=48, unique=True)
    custo = models.PositiveIntegerField(help_text="Pontos pagos, somando as fichas a mais.")
    compras = models.PositiveSmallIntegerField(default=1)
    segundos_limite = models.PositiveIntegerField()
    segundos = models.PositiveIntegerField(default=0)
    estado = models.CharField(max_length=10, choices=Estado.choices, default=Estado.ATIVO, db_index=True)
    comprado_em = models.DateTimeField()
    primeiro_pulso_em = models.DateTimeField(null=True, blank=True)
    ultimo_pulso_em = models.DateTimeField(null=True, blank=True)
    fim_relogio = models.DateTimeField()

    class Meta:
        verbose_name = "Ficha usada"
        verbose_name_plural = "Fichas usadas"
        indexes = [models.Index(fields=["usuario", "slug", "estado"], name="passe_ficha_conta_jogo")]

    def __str__(self):
        return f"{self.usuario} · {self.slug} · {self.estado}"


class RecordeJogo(models.Model):
    """O melhor resultado de cada cadastrado em cada jogo do simulador.

    Uma linha por pessoa e jogo (o slug de `core/arena.py`): o ranking de
    um jogo é esta tabela ordenada por pontos; o ranking geral soma o
    desempenho de cada um em todos os jogos (ver `core/ranking.py`).
    `partidas` conta quantas vezes a pessoa jogou aquele jogo.
    """

    usuario = models.ForeignKey(
        User,
        on_delete=models.CASCADE,
        related_name="recordes_jogos",
    )
    jogo = models.CharField(max_length=40, db_index=True)
    pontos = models.PositiveIntegerField(default=0)
    partidas = models.PositiveIntegerField(default=0)
    criado_em = models.DateTimeField(auto_now_add=True)
    atualizado_em = models.DateTimeField(auto_now=True)

    class Meta:
        verbose_name = "Recorde de jogo"
        verbose_name_plural = "Recordes de jogos"
        constraints = [
            models.UniqueConstraint(fields=("usuario", "jogo"), name="recorde_jogo_unico_por_pessoa"),
        ]
        indexes = [models.Index(fields=("jogo", "-pontos"), name="recorde_jogo_ranking")]

    def __str__(self):
        return f"{self.usuario} · {self.jogo} · {self.pontos}"


class RegistroCadastro(models.Model):
    """De onde veio cada conta: IP, região aproximada, navegador, caminho e hora.

    Gravado pelo `post_save` do User (core/signals.py -> core/registro_cadastro.py)
    para os três caminhos que criam conta (site, aplicativo, Google/Apple)
    e para quem é criado pelo painel. Só leitura no admin: é prova, não
    cadastro. A região vem do IP, depois, e é só cidade/estado/país -- nunca
    localização precisa. Serve ao freio de contas falsas (cadastros por IP
    numa janela) e à investigação quando algo parece errado.
    """

    class Origem(models.TextChoices):
        SITE = "site", "Site (formulário)"
        APP = "app", "Aplicativo"
        GOOGLE = "google", "Google"
        APPLE = "apple", "Apple"
        PAINEL = "painel", "Painel interno"
        OUTRO = "outro", "Outro"

    usuario = models.ForeignKey(
        User, on_delete=models.SET_NULL, null=True, blank=True,
        related_name="registros_de_cadastro", verbose_name="Usuário",
    )
    username = models.CharField(max_length=150, blank=True, verbose_name="Usuário (na hora)")
    email = models.CharField(max_length=254, blank=True, db_index=True, verbose_name="E-mail (na hora)")
    ip = models.GenericIPAddressField(null=True, blank=True, db_index=True, verbose_name="IP")
    cabecalhos_ip = models.TextField(blank=True, verbose_name="Cabeçalhos de IP (crus)")
    cidade = models.CharField(max_length=100, blank=True)
    estado = models.CharField(max_length=100, blank=True)
    pais = models.CharField(max_length=100, blank=True, verbose_name="País")
    navegador = models.CharField(max_length=512, blank=True, verbose_name="Navegador (user-agent)")
    origem = models.CharField(max_length=10, choices=Origem.choices, default=Origem.OUTRO, db_index=True)
    regiao_conferida = models.BooleanField(default=False, verbose_name="Região consultada")
    criacao = models.DateTimeField(auto_now_add=True, db_index=True, verbose_name="Quando")

    class Meta:
        verbose_name = "Registro de cadastro"
        verbose_name_plural = "Registros de cadastro"
        ordering = ("-criacao", "-id")
        indexes = [models.Index(fields=("ip", "criacao"), name="registro_cadastro_ip_quando")]

    def __str__(self):
        return f"{self.username or self.email or '?'} · {self.ip or 'sem IP'} · {self.criacao:%d/%m/%Y %H:%M}"

    @property
    def regiao(self):
        return ", ".join(parte for parte in (self.cidade, self.estado, self.pais) if parte)


class ModuloTresD(Prime):
    """Uma peça 3D (.glb) da biblioteca para MONTAR brinquedões: torre, escorregador, rede...

    POR QUE EXISTE. Os brinquedões são montados de módulos que se repetem
    -- a torre, a plataforma, o escorregador, a rede de escalada, o túnel,
    a piscina de bolinhas. Aqui fica a biblioteca dessas peças em 3D,
    enviada pelo painel aos poucos (Objetos 3D > Laboratório). É o
    primeiro passo do montador de brinquedões: com as peças guardadas e
    medidas, o próximo passo é encaixá-las numa montagem e ver o
    brinquedão inteiro. As cores e as medidas são lidas de dentro do .glb
    ao gravar, como no objeto 3D do brinquedo (core/objetos_3d.py).
    """

    class Categoria(models.TextChoices):
        TORRE = "torre", "Torre / plataforma"
        ESCORREGADOR = "escorregador", "Escorregador / tobogã"
        REDE = "rede", "Rede / escalada"
        TUNEL = "tunel", "Túnel / passagem"
        PISCINA = "piscina", "Piscina de bolinhas"
        ESCADA = "escada", "Escada / rampa"
        CERCADO = "cercado", "Cercado / proteção"
        DECORACAO = "decoracao", "Decoração / tema"
        OUTRO = "outro", "Outro"

    nome = models.CharField(max_length=80, verbose_name="Nome da peça")
    categoria = models.CharField(max_length=16, choices=Categoria.choices, default=Categoria.OUTRO, db_index=True)
    descricao = models.TextField(blank=True, verbose_name="Descrição")
    arquivo = models.FileField(upload_to="objetos_3d/modulos/", storage=_armazenamento_3d, verbose_name="Arquivo 3D (.glb)")
    cores = models.JSONField(default=list, blank=True, verbose_name="Cores")
    medidas = models.JSONField(default=list, blank=True, verbose_name="Medidas (altura, largura, profundidade)")
    ordem = models.PositiveSmallIntegerField(default=100)

    class Meta:
        verbose_name = "Módulo 3D (montagem)"
        verbose_name_plural = "Módulos 3D (montagem)"
        ordering = ["categoria", "ordem", "nome"]

    def __str__(self):
        return f"{self.get_categoria_display()} — {self.nome}"

    @property
    def url(self):
        try:
            return self.arquivo.url if self.arquivo else ""
        except Exception:
            return ""


class MontagemTresD(Prime):
    """Uma MONTAGEM: um brinquedão ou espaço montado peça por peça no painel, como num CAD.

    O laboratório (Objetos 3D > Montar) põe as peças numa planta com grade:
    as que se desenham sozinhas na medida pedida (coluna, barra, plataforma,
    painel, rede, escorregador, escada, túnel, cama elástica, piscina de
    bolinhas, cerca, telhado), as peças guardadas (ModuloTresD) e os objetos
    3D que já existem (dos brinquedos e dos projetos). `pecas` guarda cada
    uma -- o tipo, a referência, a posição, o giro, as medidas e a cor -- e
    `arquivo`, o .glb da montagem inteira, exportado do próprio desenho.

    A biblioteca APRENDE: as medidas mais usadas nas montagens viram atalhos
    ("Coluna 3,50 m, usada 24 vezes"), e as peças que se repetem num arquivo
    3D da fábrica (.3ds, .dae, .obj) podem ser guardadas como peças novas
    (core/conversor_3d.pecas_que_se_repetem).
    """

    nome = models.CharField(max_length=120, verbose_name="Nome da montagem")
    descricao = models.TextField(blank=True, verbose_name="Descrição")
    pecas = models.JSONField(default=list, blank=True, verbose_name="Peças")
    medidas = models.JSONField(default=list, blank=True, verbose_name="Medidas (altura, largura, profundidade)")
    arquivo = models.FileField(upload_to="objetos_3d/montagens/", storage=_armazenamento_3d, blank=True,
                               verbose_name="Arquivo 3D (.glb)")
    projeto = models.ForeignKey(BrinquedosProjeto, null=True, blank=True, on_delete=models.SET_NULL,
                                related_name="montagens", verbose_name="Projeto")
    feito_por = models.CharField(max_length=150, blank=True)

    class Meta:
        verbose_name = "Montagem 3D"
        verbose_name_plural = "Montagens 3D"
        ordering = ["-atualizado", "-id"]

    def __str__(self):
        return self.nome

    @property
    def url(self):
        try:
            return self.arquivo.url if self.arquivo else ""
        except Exception:  # noqa: BLE001
            return ""


class PedidoProjeto3D(Prime):
    """Um pedido do "Monte seu projeto" do site: o espaço que o cliente montou em 3D.

    O cliente informa o tamanho do lugar, escolhe o modelo do espaço, as
    áreas e as máquinas; o arrumador (core/static/site/projeto3d/) põe tudo
    na planta e diz o que coube. `escolhas` guarda a escolha conferida
    com a semente: o painel refaz o MESMO 3D
    a partir dela. `resumo` guarda o que coube e o que ficou de fora, como
    o cliente viu, para a lista e para a conversa. Não guarda IP nem
    localização: só o contato que o próprio cliente digitou.
    """

    STATUS = (
        ("novo", "Novo"),
        ("conversa", "Em conversa"),
        ("orcado", "Orçado"),
        ("fechado", "Fechado"),
        ("arquivado", "Arquivado"),
    )

    nome = models.CharField(max_length=120, verbose_name="Nome")
    whatsapp = models.CharField(max_length=20, verbose_name="WhatsApp")
    email = models.EmailField(blank=True, verbose_name="E-mail")
    cidade = models.CharField(max_length=80, blank=True, verbose_name="Cidade")
    mensagem = models.TextField(blank=True, verbose_name="Mensagem")
    usuario = models.ForeignKey(
        User, null=True, blank=True, on_delete=models.SET_NULL,
        related_name="pedidos_projeto_3d", verbose_name="Conta do site",
    )
    largura = models.DecimalField(max_digits=6, decimal_places=2, verbose_name="Largura (m)")
    comprimento = models.DecimalField(max_digits=6, decimal_places=2, verbose_name="Comprimento (m)")
    pe_direito = models.DecimalField(max_digits=5, decimal_places=2, null=True, blank=True, verbose_name="Pé-direito (m)")
    principal = models.CharField(max_length=150, blank=True, verbose_name="Modelo do espaço")
    estilo = models.CharField(max_length=20, blank=True, verbose_name="Estilo")
    cor = models.CharField(max_length=9, blank=True, verbose_name="Cor-tema")
    semente = models.PositiveIntegerField(default=1, verbose_name="Arrumação")
    escolhas = models.JSONField(default=dict, blank=True, verbose_name="Escolha")
    resumo = models.JSONField(default=dict, blank=True, verbose_name="O que coube")
    status = models.CharField(max_length=12, choices=STATUS, default="novo", verbose_name="Situação")
    anotacao = models.TextField(blank=True, verbose_name="Anotação da equipe")

    class Meta:
        verbose_name = "Pedido de projeto 3D"
        verbose_name_plural = "Pedidos de projeto 3D"
        ordering = ["-criacao", "-id"]

    def __str__(self):
        return f"Projeto 3D de {self.nome} — {self.medidas_texto}"

    @property
    def medidas_texto(self):
        def m(v):
            return f"{v:.2f}".replace(".", ",").replace(",00", "")

        texto = f"{m(self.largura)} × {m(self.comprimento)} m"
        return texto + (f", pé-direito {m(self.pe_direito)} m" if self.pe_direito else "")

    @property
    def area(self):
        return self.largura * self.comprimento


class FotoDoEspaco(Prime):
    """Uma foto do espaço que o cliente mandou com o pedido do projeto 3D -- ou o projeto montado nela.

    No "Monte seu espaço" o cliente sobe fotos do lugar e marca os quatro
    cantos do chão; a página calcula de onde a foto foi tirada e desenha o
    projeto por cima, na perspectiva dela (`montagem`). As fotos e a
    montagem vão junto do pedido, para a equipe ver o espaço de verdade.
    `cantos`: o que o cliente marcou, para refazer a montagem --
    {"pontos": [[x, y] x4] (fração da foto, na ordem fundo esq., fundo dir.,
    frente dir., frente esq.), "giro": 0-3 (qual parede do projeto ficou no
    fundo da foto), "frente": a frente do espaço aparece na foto ou não}.
    """

    TIPOS = (("foto", "Foto do espaço"), ("montagem", "O projeto na foto"))

    pedido = models.ForeignKey(PedidoProjeto3D, on_delete=models.CASCADE, related_name="fotos", verbose_name="Pedido")
    # o armazenamento padrão: o Cloudinary em produção, o disco no resto
    imagem = models.ImageField(upload_to="projetos_3d/", verbose_name="Imagem")
    tipo = models.CharField(max_length=12, choices=TIPOS, default="foto", verbose_name="Tipo")
    cantos = models.JSONField(default=dict, blank=True, verbose_name="Cantos do chão marcados")

    class Meta:
        verbose_name = "Foto do espaço"
        verbose_name_plural = "Fotos do espaço"
        ordering = ["tipo", "id"]

    def __str__(self):
        return f"{self.get_tipo_display()} — pedido nº {self.pedido_id}"

    @property
    def url(self):
        try:
            return self.imagem.url if self.imagem else ""
        except Exception:  # noqa: BLE001
            return ""


# ======================================================================
# ANÁLISES DO PAINEL: o que acontece com cada produto, hora a hora, e
# quando cada conta foi vista por último.
#
# POR QUE TABELAS NOVAS. Os contadores de clique (BrinquedoClick e os
# irmãos) guardam UM número por produto, somado desde sempre: dizem
# quantas visitas houve, mas não quando. Sem o "quando" não existe gráfico
# de semana, de mês ou de ano. A conta antiga continua como está (a vitrine
# e o ranking a usam); estas linhas só acrescentam a hora.
#
# Ver core/interacoes.py, core/presenca.py e core/analises.py.
# ======================================================================

class InteracaoPorHora(models.Model):
    """Quantas visitas (ou idas ao carrinho) um produto teve numa hora.

    Uma linha por produto, por hora e por origem -- e não uma por visita:
    a página do brinquedo é a mais aberta do site, e uma linha por visita
    viraria um INSERT a cada clique. Somada por hora, a tabela cresce no
    ritmo do catálogo (dezenas de linhas por hora), e "Hoje, hora a hora"
    continua possível.
    """

    class Evento(models.TextChoices):
        VISITA = "visita", "Visita à página"
        CARRINHO = "carrinho", "Ida ao carrinho"

    class Alvo(models.TextChoices):
        BRINQUEDO = "brinquedo", "Brinquedo"
        COMBO = "combo", "Combo"
        PROMOCAO = "promocao", "Promoção"
        CATEGORIA = "categoria", "Categoria"
        PECA = "peca", "Peça de reposição"

    class Origem(models.TextChoices):
        SITE = "site", "Site"
        APP = "app", "Aplicativo"
        # Só o comando `semear_analises` grava esta: é o que deixa apagar
        # os dados de exemplo sem tocar em nenhuma visita de verdade.
        EXEMPLO = "exemplo", "Dados de exemplo"

    evento = models.CharField(max_length=10, choices=Evento.choices)
    alvo = models.CharField(max_length=12, choices=Alvo.choices)
    objeto_id = models.PositiveIntegerField()
    hora = models.DateTimeField(help_text="Início da hora (fuso do site).")
    origem = models.CharField(max_length=8, choices=Origem.choices, default=Origem.SITE)
    quantidade = models.PositiveIntegerField(default=0)

    class Meta:
        verbose_name = "Interação por hora"
        verbose_name_plural = "Interações por hora"
        constraints = [
            models.UniqueConstraint(
                fields=["evento", "alvo", "objeto_id", "hora", "origem"],
                name="interacao_por_hora_unica",
            ),
        ]
        indexes = [
            models.Index(fields=["evento", "alvo", "hora"], name="interacao_hora_periodo"),
        ]

    def __str__(self):
        return f"{self.get_evento_display()} · {self.alvo} {self.objeto_id} · {self.hora:%d/%m %H}h · {self.quantidade}"


class PresencaUsuario(models.Model):
    """A última vez que a conta deu sinal de vida (qualquer página, site ou painel).

    `last_login` só muda quando a pessoa digita a senha: quem fica logado
    por semanas aparece como "entrou há 20 dias" estando online agora.
    Esta linha é atualizada pelo `core.presenca.PresencaMiddleware`, no
    máximo uma vez por minuto por conta.
    """

    class Onde(models.TextChoices):
        SITE = "site", "Site"
        PAINEL = "painel", "Painel interno"
        APP = "app", "Aplicativo"

    usuario = models.OneToOneField(
        User, on_delete=models.CASCADE, primary_key=True, related_name="presenca",
    )
    visto_em = models.DateTimeField(db_index=True)
    onde = models.CharField(max_length=8, choices=Onde.choices, default=Onde.SITE)

    class Meta:
        verbose_name = "Presença da conta"
        verbose_name_plural = "Presença das contas"

    def __str__(self):
        return f"{self.usuario_id} visto em {self.visto_em:%d/%m/%Y %H:%M}"


class AcessoDiario(models.Model):
    """Um dia em que a conta usou o site ou o painel (do primeiro ao último sinal).

    É o que permite contar "ativos" por dia, semana e mês -- a presença
    acima só guarda o último sinal, e um gráfico precisa do histórico.
    """

    usuario = models.ForeignKey(User, on_delete=models.CASCADE, related_name="acessos_diarios")
    dia = models.DateField()
    primeiro = models.DateTimeField()
    ultimo = models.DateTimeField()

    class Meta:
        verbose_name = "Acesso diário"
        verbose_name_plural = "Acessos diários"
        ordering = ("-dia",)
        constraints = [
            models.UniqueConstraint(fields=["usuario", "dia"], name="acesso_diario_unico"),
        ]
        indexes = [models.Index(fields=["dia"], name="acesso_diario_dia")]

    def __str__(self):
        return f"{self.usuario_id} em {self.dia:%d/%m/%Y}"


# ============================================================
# LICENÇA DAS MÁQUINAS DE ARCADE (LEIA-ME-V10, seção 167)
# ============================================================
# Cada máquina de fliperama que a casa vende ou aluga roda UM jogo do
# catálogo (JogoCadastrado). Para o jogo só funcionar em máquina que o
# dono liberou, ele vem com um SERIAL impresso; na primeira vez que liga,
# o jogo manda o serial e a "impressão digital" do aparelho (device) para
# a API de validação (core/api/licenca_views.py). O dono controla tudo
# pelo admin: libera, bloqueia, põe prazo. A resposta vem ASSINADA (HMAC)
# para o jogo confiar no que guardou (cache offline) e perceber servidor
# falso.
#
# O SEGREDO do HMAC vem do ambiente (LICENCA_SEGREDO, como o SECRET_KEY),
# NUNCA do código. Em produção ele é obrigatório; em desenvolvimento cai
# num valor derivado do SECRET_KEY só para a máquina local e os testes
# rodarem (ver segredo_licenca).

# Alfabeto do serial: sem 0/O, 1/I para não confundir na hora de ler/digitar.
ALFABETO_SERIAL = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"


def segredo_licenca():
    """O segredo do HMAC das licenças, vindo do ambiente (LICENCA_SEGREDO).

    Mesmo cuidado do SECRET_KEY (lazer/settings.py): em produção é
    OBRIGATÓRIO -- sem ele, nada é assinado (erro claro em vez de assinar
    com chave fraca). Em desenvolvimento (DEBUG), cai num valor derivado do
    SECRET_KEY, só para a máquina local e os testes funcionarem.
    """
    from django.conf import settings

    segredo = (getattr(settings, "LICENCA_SEGREDO", "") or "").strip()
    if segredo:
        return segredo
    if settings.DEBUG:
        return "licenca-dev-" + (settings.SECRET_KEY or "sem-chave")
    raise RuntimeError("LICENCA_SEGREDO não configurada no ambiente de produção.")


class ChaveLicenca(models.Model):
    """O par de chaves RSA que assina o carimbo da licença (assinatura assimétrica).

    Os repositórios dos JOGOS são PÚBLICOS: o jogo não pode embutir segredo.
    Por isso o carimbo da API vem também com uma assinatura RSA que o jogo
    confere com a CHAVE PÚBLICA (pub_pem) -- essa pode ser exposta/embutida.
    A chave PRIVADA (priv_pem) fica SÓ no banco: nunca em repositório, página,
    log ou resposta de API. É criada uma vez (singleton) e usada sempre;
    trocá-la invalida os carimbos que os jogos já guardaram.

    (O HMAC de LicencaMaquina.assinar continua: serve internamente. O que o
    jogo público não tem como verificar é o HMAC -- daí a assinatura RSA.)
    """

    priv_pem = models.TextField("Chave privada (PEM)")
    pub_pem = models.TextField("Chave pública (PEM)")
    criada_em = models.DateTimeField(auto_now_add=True)

    class Meta:
        verbose_name = "Chave de licença"
        verbose_name_plural = "Chave de licença"

    def __str__(self):
        return f"Chave de licença ({self.criada_em:%d/%m/%Y})"

    @classmethod
    def atual(cls):
        """A chave guardada; gera o par RSA-2048 na primeira vez (lazy).

        Devolve sempre a de menor pk: mesmo que duas corram por acaso numa
        corrida, as assinaturas ficam estáveis. (Padrão do ChaveDosApks.)
        """
        chave = cls.objects.order_by("pk").first()
        if chave is not None:
            return chave
        from cryptography.hazmat.primitives import serialization
        from cryptography.hazmat.primitives.asymmetric import rsa

        par = rsa.generate_private_key(public_exponent=65537, key_size=2048)
        priv_pem = par.private_bytes(
            serialization.Encoding.PEM,
            serialization.PrivateFormat.PKCS8,
            serialization.NoEncryption(),
        ).decode()
        pub_pem = par.public_key().public_bytes(
            serialization.Encoding.PEM,
            serialization.PublicFormat.SubjectPublicKeyInfo,
        ).decode()
        return cls.objects.create(priv_pem=priv_pem, pub_pem=pub_pem)

    def assinar(self, payload):
        """Assinatura RSA-SHA256 (PKCS1v15) do texto, em base64 (str).

        Só quem tem a chave PRIVADA produz; o jogo confere com a pública. É o
        que deixa o jogo confiar no carimbo sem embutir segredo nenhum.
        """
        import base64

        from cryptography.hazmat.primitives import hashes, serialization
        from cryptography.hazmat.primitives.asymmetric import padding

        mensagem = payload if isinstance(payload, bytes) else str(payload).encode("utf-8")
        privada = serialization.load_pem_private_key(self.priv_pem.encode(), password=None)
        assinatura = privada.sign(mensagem, padding.PKCS1v15(), hashes.SHA256())
        return base64.b64encode(assinatura).decode("ascii")


class LicencaMaquina(Prime):
    """A licença de UMA máquina de arcade para rodar UM jogo do catálogo.

    O dono gera os seriais (pelo admin ou pelo comando `gerar_seriais`),
    imprime na máquina e a entrega. A máquina liga, valida o serial na API
    e fica amarrada ao aparelho da primeira ativação (`device`): o mesmo
    serial não roda em dois aparelhos. O dono liga/desliga em `liberado` e
    pode pôr um prazo em `liberado_ate` (vazio = sem prazo).
    """

    serial = models.CharField(
        "Serial", max_length=19, unique=True, db_index=True, editable=False,
        help_text="O número impresso na máquina, no formato XXXX-XXXX-XXXX-XXXX. Gerado pelo sistema.",
    )
    jogo = models.ForeignKey(
        JogoCadastrado, on_delete=models.PROTECT, related_name="licencas",
        null=True, blank=True,
        verbose_name="Jogo do portal (legado)",
        help_text="Uso antigo (jogo cadastrado no portal). Os jogos OFICIAIS "
                  "da Lazer & Sport usam o campo 'Jogo oficial' abaixo.",
    )
    jogo_slug = models.SlugField(
        "Jogo oficial (Lazer & Sport)", max_length=60, blank=True,
        help_text="Slug do jogo oficial da casa (core/arena.JOGOS), "
                  "ex.: dragon-bowling, super-boxing, lazer-shot.",
    )
    estabelecimento = models.ForeignKey(
        Estabelecimentos, null=True, blank=True, on_delete=models.SET_NULL,
        related_name="licencas", verbose_name="Estabelecimento",
        help_text="Onde a máquina está (opcional, só para o seu controle).",
    )
    apelido = models.CharField(
        "Apelido da máquina", max_length=80, blank=True,
        help_text="Um nome seu para achar fácil. Ex.: Fliperama da entrada.",
    )
    numero_maquina = models.PositiveIntegerField(
        "Nº da máquina", unique=True, null=True, blank=True, db_index=True,
        help_text="Número curto e único de cada máquina, para escrever DENTRO "
                  "dela e achar exatamente qual é (não só pelo estabelecimento). "
                  "É dado automático ao gerar o serial.",
    )
    liberado = models.BooleanField(
        "Liberado", default=False,
        help_text="Desmarcado, a máquina NÃO roda o jogo. É a sua chave de liberação.",
    )
    liberado_ate = models.DateTimeField(
        "Liberado até", null=True, blank=True,
        help_text="Vazio: liberado sem prazo. Com data, a licença vence nesse dia e hora.",
    )
    device = models.CharField(
        "Aparelho (device)", max_length=200, blank=True,
        help_text="A impressão digital do aparelho, amarrada na primeira ativação. "
                  "Apague para soltar a licença e deixar ativar em outra máquina.",
    )
    ativada_em = models.DateTimeField("Ativada em", null=True, blank=True)
    ultimo_contato = models.DateTimeField("Último contato", null=True, blank=True)
    ultimo_ip = models.GenericIPAddressField(
        "Último IP", null=True, blank=True,
        help_text="O IP da última validação/pulso que deu certo.",
    )
    observacao = models.TextField("Observação", blank=True)
    # O APK JÁ MONTADO com o serial DESTA máquina (o que saiu do
    # preparar_licenca.ps1 -Serial <serial> + GERAR_APK). Guardar aqui
    # amarra a cópia do jogo à máquina: você sabe qual APK é de qual
    # máquina e pode baixar de novo para reinstalar. Vai para o mesmo
    # armazenamento dos outros arquivos de jogo (Cloudinary em produção).
    apk = models.FileField(
        "APK desta máquina (com o serial)", upload_to="licencas/apks/",
        storage=_armazenamento_jogo, blank=True, max_length=300,
        help_text="O APK montado no PC com o serial DESTA máquina. Assim o site sabe "
                  "qual cópia é de qual máquina e você baixa de novo quando precisar reinstalar.",
    )
    apk_enviado_em = models.DateTimeField("APK enviado em", null=True, blank=True)

    class Meta:
        verbose_name = "Licença de máquina"
        verbose_name_plural = "Licenças de máquinas"
        ordering = ["-criacao"]
        # Quem pode usar o Gerador de APK (programa de Windows): o
        # superadministrador sempre; um funcionário, se o dono der esta
        # permissão no admin (Usuários → Permissões).
        permissions = [
            ("gerar_apk", "Pode usar o Gerador de APK (gera serial e monta o APK)"),
        ]

    def __str__(self):
        return f"{self.serial} — {self.apelido or self.jogo_titulo}"

    def save(self, *args, **kwargs):
        # Criada uma a uma (o "Adicionar" do admin): o serial é do sistema e
        # nunca se digita (editable=False) -- sem isto ela nascia com serial
        # VAZIO e sem Nº, e a segunda dava erro de serial repetido. As que
        # nascem em lote (criar_varias) já vêm com os dois.
        if not self.serial:
            self.serial = self.gerar_serial()
        if self._state.adding and self.numero_maquina is None:
            from django.db.models import Max

            maior = type(self).objects.aggregate(m=Max("numero_maquina"))["m"] or 0
            self.numero_maquina = maior + 1
        super().save(*args, **kwargs)

    @property
    def slug_do_jogo(self):
        """O slug do jogo desta licença — o oficial (arena) de preferência,
        senão o do portal (legado). É o que a API offline devolve ao jogo."""
        if self.jogo_slug:
            return self.jogo_slug
        if self.jogo_id:
            return self.jogo.slug
        return ""

    @property
    def jogo_titulo(self):
        """Nome legível do jogo — do arena oficial quando o slug é conhecido,
        senão o do portal (legado)."""
        if self.jogo_slug:
            from core.gerador_apk import titulo_do_jogo
            return titulo_do_jogo(self.jogo_slug)
        if self.jogo_id:
            return self.jogo.nome
        return "—"

    @property
    def apk_url(self):
        """O endereço do APK desta máquina (vazio se ainda não enviaram)."""
        if not self.apk:
            return ""
        try:
            return self.apk.url
        except Exception:
            return ""

    def clean(self):
        super().clean()
        if self.apk and not getattr(self.apk, "_committed", True):
            if not self.apk.name.lower().endswith(".apk"):
                from django.core.exceptions import ValidationError
                raise ValidationError({"apk": "O arquivo precisa ser um .apk."})

    # ---- geração de seriais ----
    @staticmethod
    def _sortear_serial():
        """Sorteia um serial no formato XXXX-XXXX-XXXX-XXXX (sem conferir no banco)."""
        return "-".join(
            "".join(secrets.choice(ALFABETO_SERIAL) for _ in range(4)) for _ in range(4)
        )

    @classmethod
    def gerar_serial(cls):
        """Um serial único, conferido no banco.

        Para criar VÁRIOS de uma vez, prefira `criar_varias`: ela confere o
        banco uma vez só (o banco está longe, cada consulta custa ~170 ms).
        """
        for _ in range(50):
            serial = cls._sortear_serial()
            if not cls.objects.filter(serial=serial).exists():
                return serial
        raise RuntimeError("Não foi possível gerar um serial único; tente de novo.")

    @classmethod
    def criar_varias(cls, jogo=None, quantidade=0, estabelecimento=None,
                     liberado=False, jogo_slug=""):
        """Cria N licenças com seriais únicos e devolve a lista criada.

        Aceita o jogo OFICIAL da casa por `jogo_slug` (core/arena.JOGOS) ou,
        para o uso antigo, um `jogo` do portal (JogoCadastrado). Uma consulta
        para carregar os seriais que já existem e uma para gravar
        (bulk_create); o resto é sorteio em memória.
        """
        from django.db import IntegrityError, connection, transaction

        quantidade = int(quantidade)
        if quantidade < 1:
            return []
        jogo_slug = (jogo_slug or "").strip()
        # Duas gerações ao mesmo tempo (o painel e o Gerador, por exemplo)
        # podem sortear o MESMO Nº de máquina: o banco recusa (unique) e a
        # gente relê e tenta de novo, em vez de devolver erro 500.
        for tentativa in range(3):
            # Uma consulta só carrega os seriais que já existem E o maior Nº de
            # máquina (para continuar a numeração sem uma consulta a mais).
            pares = list(cls.objects.values_list("serial", "numero_maquina"))
            existentes = {serial for serial, _ in pares}
            proximo_numero = max((n for _, n in pares if n is not None), default=0) + 1
            vistos = set()
            novos = []
            while len(novos) < quantidade:
                serial = cls._sortear_serial()
                if serial in existentes or serial in vistos:
                    continue
                vistos.add(serial)
                novos.append(cls(
                    serial=serial, jogo=jogo, jogo_slug=jogo_slug,
                    numero_maquina=proximo_numero + len(novos),
                    estabelecimento=estabelecimento, liberado=liberado,
                ))
            try:
                if connection.in_atomic_block:
                    # dentro de uma transação de quem chamou: o savepoint deixa
                    # tentar de novo sem estragar a transação de fora
                    with transaction.atomic():
                        cls.objects.bulk_create(novos)
                else:
                    # sem transação aberta (o normal numa requisição): um INSERT
                    # só, sem ida e volta a mais ao banco (que está longe)
                    cls.objects.bulk_create(novos)
                return novos
            except IntegrityError:
                if tentativa == 2:
                    raise
        return []

    # ---- validação ----
    def esta_valida(self):
        """A licença pode rodar agora? (ativa, liberada e dentro do prazo)."""
        if not self.ativo or not self.liberado:
            return False
        if self.liberado_ate and self.liberado_ate < django_timezone.now():
            return False
        return True

    def validar_para(self, device):
        """Amarra a licença ao aparelho na 1ª vez; recusa aparelho diferente.

        Devolve (ok: bool, motivo: str). No sucesso, grava `device` (na 1ª
        vez), `ativada_em` (na 1ª vez) e `ultimo_contato` sempre. Supõe que
        `esta_valida()` já foi conferido por quem chama (a API confere).
        """
        device = (device or "").strip()
        if not device:
            return False, "sem_device"
        agora = django_timezone.now()
        if self.device:
            if self.device != device:
                return False, "outro_aparelho"
            self.ultimo_contato = agora
            self.save(update_fields=["ultimo_contato", "atualizado"])
            return True, "ok"
        # primeira ativação: amarra o aparelho
        self.device = device
        self.ativada_em = agora
        self.ultimo_contato = agora
        self.save(update_fields=["device", "ativada_em", "ultimo_contato", "atualizado"])
        return True, "ok"

    def assinar(self, payload):
        """Assinatura HMAC-SHA256 (hex) do texto, com o segredo do ambiente.

        É o que deixa o jogo confiar no que guardou offline e perceber um
        servidor falso: só quem tem o LICENCA_SEGREDO consegue reproduzir.
        """
        segredo = segredo_licenca().encode("utf-8")
        mensagem = payload if isinstance(payload, bytes) else str(payload).encode("utf-8")
        return hmac.new(segredo, mensagem, hashlib.sha256).hexdigest()


class ContatoLicenca(models.Model):
    """Um registro de cada chamada de validação (o histórico que o dono vê).

    Guarda até as tentativas com serial que não existe (licenca em branco),
    para o dono enxergar sondagem de serial.
    """

    licenca = models.ForeignKey(
        LicencaMaquina, null=True, blank=True, on_delete=models.SET_NULL,
        related_name="contatos", verbose_name="Licença",
    )
    serial_tentado = models.CharField("Serial tentado", max_length=32, blank=True)
    device = models.CharField("Aparelho", max_length=200, blank=True)
    ip = models.GenericIPAddressField("IP", null=True, blank=True)
    resultado = models.CharField("Resultado", max_length=32)
    quando = models.DateTimeField("Quando", auto_now_add=True, db_index=True)

    class Meta:
        verbose_name = "Contato de licença"
        verbose_name_plural = "Contatos de licença"
        ordering = ["-quando"]

    def __str__(self):
        alvo = self.serial_tentado or (self.licenca and self.licenca.serial) or "—"
        return f"{alvo} · {self.resultado} · {self.quando:%d/%m/%Y %H:%M}"


class ApkGerado(models.Model):
    """Cada APK que o Gerador de APK montou: qual máquina, quem, quando, como.

    O APK em si NÃO sobe para o site (é grande e leva o jogo inteiro):
    fica só o registro, com o commit do código e a impressão do arquivo
    (SHA-256), para saber exatamente o que foi instalado em cada máquina.
    """

    licenca = models.ForeignKey(
        LicencaMaquina, on_delete=models.CASCADE, related_name="apks", verbose_name="Licença (máquina)",
    )
    variante = models.CharField("Variante", max_length=60, help_text="Qual montagem do jogo (core/gerador_apk.VARIANTES).")
    commit = models.CharField("Commit do código", max_length=40, blank=True)
    criptografado = models.BooleanField("Criptografado", default=False)
    digital_chave = models.CharField("Digital da chave", max_length=16, blank=True)
    sha256_apk = models.CharField("SHA-256 do APK", max_length=64, blank=True)
    tamanho = models.PositiveBigIntegerField("Tamanho (bytes)", null=True, blank=True)
    usuario = models.ForeignKey(
        User, on_delete=models.SET_NULL, null=True, blank=True, related_name="apks_gerados", verbose_name="Quem gerou",
    )
    computador = models.CharField("Computador", max_length=120, blank=True)
    versao_app = models.CharField("Versão do Gerador", max_length=20, blank=True)
    criado = models.DateTimeField("Gerado em", auto_now_add=True, db_index=True)

    class Meta:
        verbose_name = "APK gerado"
        verbose_name_plural = "APKs gerados"
        ordering = ["-criado"]

    def __str__(self):
        return f"{self.licenca.serial} · {self.variante} · {self.criado:%d/%m/%Y %H:%M}"


class JogoDescoberto(models.Model):
    """Um repositório do GitHub que o site OLHOU para ver se é jogo do Gerador.

    É assim que jogo novo entra sozinho no Gerador (core/gerador_descoberta):
    o site lista os repositórios do dono no GitHub e, em cada um que ainda
    não conhece (ou que recebeu código novo), procura o `project.godot`.
    Achou: vira jogo do Gerador (`e_jogo`), com o motor e os presets lidos
    do próprio projeto. Não achou: fica anotado aqui mesmo, só para não ser
    olhado de novo a cada procura.

    O `slug` é dado uma vez e NÃO muda mais: é ele que vai na licença de
    cada máquina (LicencaMaquina.jogo_slug) e no histórico do Gerador.
    """

    repo = models.CharField("Repositório", max_length=140, unique=True, help_text="dono/nome no GitHub.")
    github_id = models.BigIntegerField(
        "Id no GitHub", null=True, blank=True, db_index=True,
        help_text="O número do repositório no GitHub: é por ele que o site reconhece um repositório que mudou de nome.",
    )
    ref = models.CharField("Branch", max_length=100, default="main")
    e_jogo = models.BooleanField(
        "É jogo", default=False,
        help_text="O repositório tem um projeto Godot (project.godot) perto da raiz.",
    )
    slug = models.SlugField(
        "Slug do jogo", max_length=60, unique=True, null=True, blank=True,
        help_text="Dado uma vez e nunca mais muda (vai na licença de cada máquina).",
    )
    titulo = models.CharField("Nome no Gerador", max_length=120, blank=True)
    nome_projeto = models.CharField(
        "Nome no projeto", max_length=120, blank=True,
        help_text="O config/name do project.godot na última vez que o site olhou.",
    )
    pasta = models.CharField("Pasta do projeto", max_length=200, blank=True)
    motor = models.CharField("Motor", max_length=10, blank=True, help_text="3.6 ou 4.6.1; vazio = o Gerador não monta.")
    renderizador = models.CharField("Renderizador", max_length=30, blank=True)
    presets = models.JSONField(
        "Presets", default=list, blank=True,
        help_text='Os presets do export_presets.cfg que o Gerador usa: [{"nome": ..., "plataforma": ...}].',
    )
    sem_montagem = models.CharField(
        "Por que não monta", max_length=200, blank=True,
        help_text="Preenchido quando é jogo mas o Gerador não tem como montar (aparece no Gerador).",
    )
    cor = models.CharField("Cor", max_length=9, blank=True)
    oculto = models.BooleanField("Oculto", default=False, help_text="Marcado, o jogo não aparece no Gerador.")
    pushed_at = models.CharField(
        "Último envio visto", max_length=40, blank=True,
        help_text="O pushed_at do GitHub quando o site olhou; mudou, o site olha de novo.",
    )
    erro = models.CharField("Erro da última olhada", max_length=300, blank=True)
    inspecionado_em = models.DateTimeField("Olhado em", null=True, blank=True)
    criado = models.DateTimeField("Descoberto em", auto_now_add=True)

    class Meta:
        verbose_name = "Jogo descoberto no GitHub"
        verbose_name_plural = "Jogos descobertos no GitHub"
        ordering = ["titulo", "repo"]

    def __str__(self):
        return f"{self.titulo or self.repo} ({self.repo})"

    def save(self, *args, **kwargs):
        super().save(*args, **kwargs)
        from core.gerador_descoberta import esquecer_lista

        esquecer_lista()

    def delete(self, *args, **kwargs):
        resultado = super().delete(*args, **kwargs)
        from core.gerador_descoberta import esquecer_lista

        esquecer_lista()
        return resultado
