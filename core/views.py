from django.db.models import Subquery, OuterRef
from django.utils.decorators import method_decorator
from django.views.decorators.cache import never_cache as _sem_cache
from django.views.generic import View
from django.contrib.auth.models import User

from django.contrib.auth import authenticate, login
from decimal import Decimal, InvalidOperation, ROUND_HALF_UP
import logging

from .forms import (
    UserForm,
    PerfilForm,
)

from django.contrib.auth.mixins import LoginRequiredMixin

from .models import Brinquedos, ImagemBrinquedo, CategoriasBrinquedos, Projetos, Eventos, ClientePerfil, Combos, Cupom, Promocoes, \
    TagsBrinquedos, ImagensSite, BrinquedosProjeto, Estabelecimentos, Manutencao, ManutencaoImagem, \
    BrinquedoClick, ComboClick, PromocaoClick, CategoriaClick, PecasReposicao, CategoriaPeca, \
    ImagemProjetoBrinquedo, ImagemEvento, EnderecoEmpresa
# O cadastro de cliente mora no sistema interno -- é lá que ele nasce, e a
# vitrine só lê. Havia um segundo cadastro aqui, só para o mapa; ver a
# migração sistema_interno/0020.
from sistema_interno.models import Cliente, EnderecoCliente
from sistema_interno import clientes as clientes_svc
from sistema_interno import projetos_no_site
# Apelidado de propósito: este módulo define, mais abaixo, uma classe
# `ErroDeFormulario` sua. Sem o apelido, a de baixo sobrescreve a
# importada no escopo do módulo, e o `except` do cadastro de cliente
# passa a esperar uma exceção que nunca é levantada -- a validação
# vira erro 500 em vez de mensagem na tela.
from sistema_interno.utils import ErroDeFormulario as ErroDeCadastroCliente
from django.templatetags.static import static

# Ciclo carrinho -> pedido reservado -> pedido pago.
from . import checkout
from . import conferencia_pagamento
from . import arena, mapa_estados, painel_publico
from . import kits as kits_eletronicos
from . import objetos_3d
from .objetos_3d import objeto_do_brinquedo, prefetch_do_3d_dos_projetos, prefetch_do_objeto
from .utils import LAT_EMPRESA, LON_EMPRESA, origem_da_empresa
from .home_cache import (
    admin_catalog_etag,
    aplicar_cache_condicional,
    dados_da_pagina,
    get_cached_catalog_metadata,
    get_cached_catalog_page,
    get_cached_home_context,
    home_cache_timeout,
    pagina_de_cache,
)

import mimetypes
from pathlib import Path
from django.http import (
    FileResponse,
    Http404,
    HttpResponse,
    HttpResponseNotModified,
    JsonResponse,
)
from django.conf import settings
from django.utils.http import http_date
from random import shuffle


def media_serve(request, path):
    media_root = Path(settings.MEDIA_ROOT).resolve()
    file_path = (media_root / path).resolve()

    if (
        file_path == media_root
        or media_root not in file_path.parents
        or not file_path.is_file()
    ):
        raise Http404("Arquivo não encontrado")

    stat = file_path.stat()
    etag = f'"{stat.st_mtime_ns:x}-{stat.st_size:x}"'
    cache_control = "public, max-age=86400, stale-while-revalidate=604800"

    if request.headers.get("If-None-Match") == etag:
        response = HttpResponse(status=304)
    else:
        content_type, encoding = mimetypes.guess_type(str(file_path))
        response = FileResponse(
            file_path.open("rb"),
            content_type=content_type or "application/octet-stream",
        )
        if encoding:
            response["Content-Encoding"] = encoding

    response["Cache-Control"] = cache_control
    response["ETag"] = etag
    response["Last-Modified"] = http_date(stat.st_mtime)
    return response


from django.http import HttpResponseNotFound, HttpResponseServerError
from django.template.loader import render_to_string


def erro_404(request, exception):
    try:
        html = render_to_string("404.html", request=request)
        return HttpResponseNotFound(html)
    except Exception:
        return HttpResponseNotFound(
            "<h1>Página não encontrada (404)</h1>"
            "<p>O conteúdo que você procura não existe ou foi movido.</p>"
        )


def erro_500(request):
    try:
        html = render_to_string("500.html", request=request)
        return HttpResponseServerError(html)
    except Exception:
        return HttpResponseServerError(
            "<h1>Erro interno (500)</h1>"
            "<p>Algo deu errado no nosso servidor. Já estamos verificando.</p>"
        )


def healthz(request):
    """Health check barato para o Render, sem consultas ao banco ou APIs.

    NÃO CONSULTA O BANCO DE PROPÓSITO. Este é o endereço que a hospedagem
    usa para decidir se a instância está viva: se ele dependesse do
    Supabase, uma oscilação do banco derrubaria o processo web inteiro --
    e um processo derrubado não volta mais rápido por isso.
    """
    return HttpResponse("ok", content_type="text/plain")


def pronto(request):
    """Acorda a instância E a conexão com o banco. É o que o painel chama.

    POR QUE NÃO SERVE O `healthz`. Ele responde sem tocar no banco, então
    acorda o processo web e mais nada. Só que o primeiro clique de quem
    volta ao painel vai consultar o banco, e é aí que mora a outra
    metade da espera: abrir conexão nova com o Supabase custa segundos.
    Acordar só o processo trocaria uma espera longa por uma espera média.

    Aqui a ida ao banco é um `SELECT 1` -- não lê tabela, não abre
    transação, não depende de migração aplicada. O bastante para a
    conexão existir e estar quente quando o clique de verdade chegar.

    Aberto sem login de propósito: ele é chamado justamente quando a
    sessão pode ter caído, e nada do que ele responde depende de quem
    perguntou.
    """
    from django.db import connection

    try:
        with connection.cursor() as cursor:
            cursor.execute("SELECT 1")
            cursor.fetchone()
        banco = True
    except Exception:
        # O processo está de pé mesmo que o banco não esteja, e essa
        # distinção é o que o painel usa para explicar a espera.
        banco = False

    return JsonResponse({"ok": True, "banco": banco})


def modelo_3d_da_vitrine(brinquedo):
    """O endereço do .glb que a vitrine do quadro inicial pode mostrar; "" sem.

    A MESMA regra da página do brinquedo (`BrinquedoInfoView._montar`): o
    objeto do cadastro vence; tirado no painel (desativado ou sem arquivo),
    não aparece -- nem pelo nome. Sem cadastro, vale o objeto que o site fez
    para esta máquina (`arena.modelo_da_maquina`, pelo nome).

    Nunca consulta o banco: espera o `objeto_3d` trazido com
    `prefetch_do_objeto()` (ver `objetos_3d.objeto_do_brinquedo`). É só um
    endereço -- igual para todo visitante, então cabe no cache da home.
    """
    registro = objeto_do_brinquedo(brinquedo, so_ativo=False)
    if registro is not None:
        return registro.url if (registro.ativo and registro.url) else ""
    modelo = arena.modelo_da_maquina(brinquedo.nome_brinquedo)
    if not modelo:
        return ""
    from sistema_interno.templatetags.interno_extras import estatico

    return estatico(modelo["arquivo"])


def vitrine_do_quadro(brinquedos, quantidade=8):
    """Os brinquedos que giram no quadro inicial: os mais curtidos com foto.

    Usa o campo `imagem_brinquedo` (que o cadastro mantém igual à foto de
    frente) e não `imagem_catalogo`: aqui a lista não traz a galeria, e
    perguntar a capa a cada brinquedo seria uma consulta por item na
    página mais visitada do site.

    `modelo_3d` é o .glb da máquina ("" se ela não tem): com ele, a vitrine
    troca a foto pelo objeto girando enquanto o brinquedo está na vez
    (site/paginas/home-vitrine3d.js). Nada do 3D é baixado antes disso.
    """
    from . import variantes as variantes_de_adesivo
    from .formatos import dinheiro

    # o kit eletrônico (LEIA-ME 107) fica na grade, não no quadro das máquinas em 3D
    com_foto = [b for b in brinquedos if b.imagem_brinquedo and not getattr(b, "eh_kit", False)]
    com_foto.sort(key=lambda b: (-getattr(b, "total_curtidas", 0), -(b.avaliacao or 0), b.nome_brinquedo))
    # os adesivos (LEIA-ME 72): o controle "Adesivo: A · B" da vitrine troca o 3D (uma consulta para todos)
    com_adesivos = variantes_de_adesivo.produtos_com_adesivos()
    vitrine = []
    for b in com_foto[:quantidade]:
        try:
            capa = arena.reduzir_imagem(b.imagem_brinquedo.url, 900)
        except Exception:
            continue
        categorias = [c.nome_categoria for c in b.categorias_brinquedos.all() if c.nome_categoria]
        vitrine.append({
            "nome": b.nome_brinquedo,
            "url": reverse("brinquedo_detalhe", args=[b.pk]) + "#bread",
            "capa": capa,
            "miniatura": arena.reduzir_imagem(b.imagem_brinquedo.url, 160),
            "categoria": categorias[0] if categorias else "Brinquedo",
            # Preço só de quem está à venda na loja; o resto é orçamento.
            "preco": f"R$ {dinheiro(b.valor_brinquedo)}" if b.disponivel_na_loja else "",
            "valor": b.valor_brinquedo if b.disponivel_na_loja else None,
            "sem_juros": b.sem_juros_no_cartao,
            "avaliacao": float(b.avaliacao or 0),
            "medidas": b.dimensoes_m or "",
            "modelo_3d": modelo_3d_da_vitrine(b),
            "adesivos3d": [
                {"nome": m["nome"], "slug": m["slug"], "url": m["url"]}
                for m in variantes_de_adesivo.modelos_3d(b)
            ] if b.pk in com_adesivos else [],
        })
    return vitrine


def slides_das_promocoes(promocoes, quantidade=6):
    """As promoções ativas como slides do quadro inicial.

    Mesmo formato dos slides de brinquedo (vitrine_do_quadro), com o tipo
    "promocao", o selo do desconto e o preço "de" (a soma de tabela do
    conjunto). A foto é a arte da promoção ou, sem ela, a do brinquedo
    principal. Promoção sem foto nenhuma fica de fora: o slide é a foto.
    """
    from .formatos import dinheiro

    slides = []
    for promocao in promocoes:
        if len(slides) >= quantidade:
            break
        brinquedos = promocao.todos_brinquedos
        foto = promocao.imagem_promocao or (brinquedos[0].imagem_brinquedo if brinquedos else None)
        if not foto:
            continue
        try:
            url_foto = foto.url
            capa = arena.reduzir_imagem(url_foto, 900)
        except Exception:
            continue
        tabela = promocao.preco_tabela
        pct = promocao.desconto_percentual
        nomes = [b.nome_brinquedo for b in brinquedos]
        condicoes = promocao.lista_condicoes
        slides.append({
            "tipo": "promocao",
            "nome": promocao.descricao,
            "url": reverse("promocao", args=[promocao.pk]) + "#promocao-pagina",
            "capa": capa,
            "miniatura": arena.reduzir_imagem(url_foto, 160),
            "categoria": "Promoção" + (f" · {len(nomes)} brinquedos" if len(nomes) > 1 else ""),
            "selo": f"-{pct}%" if pct else "Oferta",
            "preco": f"R$ {dinheiro(promocao.preco_promocao)}" if promocao.preco_promocao else "",
            "preco_de": f"R$ {dinheiro(tabela)}" if tabela and pct else "",
            "valor": promocao.preco_promocao or None,
            "valor_de": tabela if tabela and pct else None,
            "sem_juros": promocao.sem_juros_no_cartao,
            # a promoção sem preço (brinde, leve 4 pague 3): a condição no lugar
            "condicao": (promocao.condicoes_extras or [""])[0],
            "brinquedos": " + ".join(nomes),
            "avaliacao": 0,
            "medidas": "",
            "modelo_3d": "",
        })
    return slides


def intercalar_vitrine(brinquedos, promocoes):
    """Brinquedo, promoção, brinquedo, promoção... e o que sobrar no fim."""
    resultado = []
    for i in range(max(len(brinquedos), len(promocoes))):
        if i < len(brinquedos):
            resultado.append(brinquedos[i])
        if i < len(promocoes):
            resultado.append(promocoes[i])
    return resultado


class HomeView(View):
    def head(self, request):
        # O Render verifica a raiz com HEAD. Não monte toda a vitrine nem
        # consulte o banco para uma resposta cujo corpo será descartado.
        return HttpResponse(status=200)

    def get(self, request):
        context = get_cached_home_context(self._build_public_context)
        context["home_cache_ttl"] = home_cache_timeout()

        return render(
            request,
            "home.html",
            context,
        )

    def _build_public_context(self):
        """Monta apenas a vitrine pública, segura para compartilhar em cache."""
        imagens_site = list(ImagensSite.objects.order_by("-id")[:5])

        # Todos os brinquedos ativos. A paginação de 9 por página já é
        # feita no JS do template (inicializarProdutosClientSide), então
        # aqui manda a lista completa -- se cortar em [:9] aqui, sobra
        # só uma página inteira pro JS paginar.
        brinquedos_todos = list(
            Brinquedos.objects
            .filter(ativo=True)
            .only(
                "id",
                "nome_brinquedo",
                "imagem_brinquedo",
                "adesivo_padrao",  # a capa é a frente do adesivo padrão (LEIA-ME 72)
                "descricao",
                "avaliacao",
                "valor_brinquedo",
                # as vezes sem juros do card (LEIA-ME seção 99) e o "sem acréscimo
                # do cartão" (seção 185): fora do `only`, uma consulta por brinquedo
                "parcelas_sem_juros",
                "cartao_sem_acrescimo",
                "voltz",
                "altura_m",
                "largura_m",
                "profundidade_m",
                "exibir_na_loja",
                # O ajuste do painel entra no número de curtidas de cada card
                # (`contagem_curtidas`). Fora do `only`, cada brinquedo
                # buscava o campo sozinho: 61 consultas a mais para montar a
                # home, uma por brinquedo (LEIA-ME-V10, seção 63).
                "ajuste_curtidas",
                # o kit eletrônico é um produto, nesta mesma grade (LEIA-ME
                # seção 107): o selo "Kit" e a linha "7 itens: ..." do card
                "eh_kit",
            )
            .prefetch_related(
                "categorias_brinquedos",
                "tags",
                "estabelecimentos",
                # o objeto 3D da vitrine do quadro inicial: uma consulta
                # só (e só ao montar o cache), nenhuma por brinquedo
                *prefetch_do_objeto(),
            )
            .order_by("nome_brinquedo")
        )

        # Curtidas por brinquedo, para o coração do card já abrir com o
        # número. Vem do cache da home junto do resto: curtida não precisa
        # ser tempo real, e uma consulta a mais por card na página mais
        # visitada do site sairia caro.
        totais_curtidas = servico_favoritos.contagem_curtidas(brinquedos_todos)
        for brinquedo in brinquedos_todos:
            brinquedo.total_curtidas = totais_curtidas.get(brinquedo.pk, 0)
        # os itens dos kits da grade, numa consulta só (nenhuma sem kit)
        kits_eletronicos.preparar_cards(brinquedos_todos)

        categorias_brinquedos = list(
            CategoriasBrinquedos.objects
            .filter(ativo=True)
            .annotate(
                total_produtos=Count(
                    "brinquedos",
                    distinct=True,
                )
            )
            # categoria sem brinquedo não vira chip nem cartão na home:
            # levaria a uma página vazia
            .filter(total_produtos__gt=0)
            .order_by(
                "-total_produtos",
                "nome_categoria",
                "id",
            )
        )

        # Só o que está ativo no painel, como na loja (`LojaView`): o combo
        # ou a promoção desligada saía na home mesmo assim -- e, com tudo
        # desligado, a seção vinha cheia do que não estava mais à venda.
        combos = list(
            Combos.objects
            .filter(ativo=True)
            .prefetch_related("brinquedos")
        )

        promocoes = list(
            Promocoes.objects
            .vigentes()
            .select_related("brinquedos")
            .prefetch_related("brinquedos_extras")
            .order_by("-id")
        )

        eventos = list(
            Eventos.objects
            .prefetch_related(
                "imagens_evento",
                "brinquedos",
            )
            .order_by("-id")
        )

        # Com projeto em 3D escolhido pela equipe, a seção é deles; sem nenhum, a galeria de fotos.
        projetos_3d = projetos_no_site.cartoes(6)
        projetos = [] if projetos_3d else list(
            Projetos.objects
            .select_related("brinquedo_projetado")
            .prefetch_related(
                "brinquedo_projetado__imagens_brinquedo_projeto",
                *prefetch_do_3d_dos_projetos(),
            )
            .order_by("-id")
        )

        for combo in combos:
            total_original = sum(
                (
                        brinquedo.valor_brinquedo
                        or Decimal("0")
                )
                for brinquedo in combo.brinquedos.all()
            )

            valor_combo = (
                    combo.valor_combo
                    or Decimal("0")
            )

            economia = total_original - valor_combo

            porcentagem = (
                economia / total_original * 100
                if total_original > 0
                else 0
            )

            combo.total_original = total_original
            combo.economia = economia
            combo.porcentagem = porcentagem

        categorias_peca = list(CategoriaPeca.objects.all())

        # Todas as peças ativas. Mesma lógica do brinquedos_todos: a
        # paginação de 9 por página já é feita no JS
        # (inicializarPecasClientSide), então manda a lista completa.
        pecas_todas = list(
            PecasReposicao.da_vitrine()
            .prefetch_related(
                "imagem_peca_reposicao",
                "categoria_peca",
            )
            .order_by("nome")
        )

        # O filtro das peças só oferece a categoria que tem peça na vitrine:
        # o botão de uma categoria vazia abria uma grade em branco. (Sai das
        # peças já trazidas, sem consulta a mais.)
        ids_com_peca = {c.pk for peca in pecas_todas for c in peca.categoria_peca.all()}
        categorias_peca = [c for c in categorias_peca if c.pk in ids_com_peca]

        # Alfinetes da seção "Clientes". Saem do cadastro do painel: o
        # endereço que aparece aqui é o MESMO que vai na proposta e na
        # ordem de entrega, e não uma cópia que envelhece sozinha.
        enderecos_no_mapa = (
            EnderecoCliente.objects
            .filter(
                cliente__ativo=True,
                cliente_id__in=clientes_svc.com_publicacao_mapa().filter(
                    Q(publicar_no_mapa=True) | Q(_proposta_mapa=True)
                ).values("pk"),
                pk=Subquery(EnderecoCliente.objects.filter(cliente_id=OuterRef("cliente_id")).order_by("id").values("pk")[:1]),
                latitude__isnull=False,
                longitude__isnull=False,
            )
            .select_related("cliente")
            .only(
                "cidade", "estado", "pais", "latitude", "longitude",
                "cliente__nome_cliente", "cliente__nome_estabelecimento", "cliente__site_cliente",
                "cliente__documento",
            )
        )

        # O ALFINETE É NOSSO, E POR ISSO A MARCA É A NOSSA.
        #
        # Cada pino saía com a logo do cliente, e o mapa virava um mosaico
        # de marcas de terceiros: quem batia o olho lia "estes são os
        # logos de várias empresas", quando a frase é outra -- "a Lazer &
        # Sport atende aqui, aqui e aqui". Um único símbolo repetido é o
        # que faz o mapa contar essa história; o nome do cliente continua
        # no cartão que abre no toque.
        #
        # A versão de 96 px (9 KB) basta: no alfinete a logo ocupa um furo
        # de 21 px, e no cartão, 58 px. A logoofi.png (159 KB) era baixada
        # só para ser reduzida na tela.
        logo_da_casa = static("images/logo-96.png")

        # Em que estado (ou país) cada alfinete está, pela coordenada dele: é
        # isso que pinta o mapa e lista os clientes no cartão de cada estado.
        regioes_dos_alfinetes = {
            e.pk: mapa_estados.regiao_do_ponto(e.latitude, e.longitude, e.estado, e.pais)
            for e in enderecos_no_mapa
        }

        clientes_mapa = [
            {
                "tipo": "cliente",
                # só nome de casa (o estabelecimento); nome de pessoa nunca vai ao
                # site -- no lugar dele, a cidade (ver Cliente.nome_no_site)
                "nome": e.cliente.nome_no_site or (f"Cliente em {e.cidade}" if e.cidade else "Cliente Lazer & Sport"),
                "logo": logo_da_casa,
                "cidade": e.cidade or "",
                "estado": e.estado or "",
                "pais": e.pais or "Brasil",
                "lat": float(e.latitude),
                "lng": float(e.longitude),
                "site": e.cliente.site_cliente or "",
                # onde o alfinete está: o estado (sigla) ou, fora do Brasil, o
                # país (sigla ISO) -- é por aqui que o cartão acha os clientes
                "uf": regioes_dos_alfinetes[e.pk][1] if regioes_dos_alfinetes[e.pk][0] == "estado" else "",
                "pais_id": regioes_dos_alfinetes[e.pk][1] if regioes_dos_alfinetes[e.pk][0] == "pais" else "",
            }
            for e in enderecos_no_mapa
        ]

        # Os estados coloridos pelo nível de pedidos de brinquedos (só a
        # faixa vai para a página, nunca o número: ver core/mapa_estados.py).
        # Um erro aqui nunca derruba a home: o mapa fica sem as cores.
        try:
            estados_mapa = mapa_estados.dados_do_mapa(
                [(e.cliente_id, *regioes_dos_alfinetes[e.pk]) for e in enderecos_no_mapa]
            )
        except Exception:  # noqa: BLE001
            logging.getLogger(__name__).exception("Mapa: não deu para contar os pedidos por estado")
            estados_mapa = {"niveis": {}, "paises": {}, "nomes": mapa_estados.UFS, "faixas": []}

        # Pino especial da fábrica. EnderecoEmpresa continua editável pelo
        # admin. Se não houver cadastro, a home usa as coordenadas fixas já
        # validadas; geocodificação externa nunca deve bloquear a vitrine.
        endereco_fabrica = (
            EnderecoEmpresa.objects
            .filter(ativo=True, latitude__isnull=False, longitude__isnull=False)
            .first()
        )

        fabrica_endereco_texto = "Rua São Roque de Minas, 104 — Jardim Peri"
        fabrica_cidade = "São Paulo"
        fabrica_estado = "SP"

        if endereco_fabrica:
            fabrica_lat = float(endereco_fabrica.latitude)
            fabrica_lng = float(endereco_fabrica.longitude)
            fabrica_cidade = endereco_fabrica.cidade or fabrica_cidade
            fabrica_estado = endereco_fabrica.estado or fabrica_estado
            fabrica_endereco_texto = (
                f"{endereco_fabrica.rua}, {endereco_fabrica.numero}"
                f" — {endereco_fabrica.bairro or ''}"
            ).strip(" —")
        else:
            # Mesma função que o frete usa: mapa e cálculo partem sempre do
            # mesmo ponto, aconteça o que acontecer com o cadastro.
            fabrica_lat, fabrica_lng = origem_da_empresa()

        fabrica_mapa = {
            "tipo": "fabrica",
            "nome": "Lazer & Sport Brinquedos",
            "cidade": fabrica_cidade,
            "estado": fabrica_estado,
            "pais": "Brasil",
            "lat": fabrica_lat,
            "lng": fabrica_lng,
            "site": "",
            "logo": logo_da_casa,
            "endereco": fabrica_endereco_texto,
        }

        # pontos_mapa = tudo que vai pro mapa (fábrica + clientes).
        # clientes_mapa continua existindo separado pra lista de SEO,
        # que é só sobre clientes mesmo.
        pontos_mapa = [fabrica_mapa] + clientes_mapa

        # Lista única de cidades atendidas -- usada tanto no schema.org
        # (areaServed) quanto na lista de chips visível, pra reforçar
        # "Lazer & Sport" associado a cada cidade (bom pra SEO local e
        # serve de referência pronta pra replicar nas áreas de
        # atendimento do Google Business Profile).
        cidades_atendidas = sorted({
            c["cidade"] for c in clientes_mapa if c["cidade"]
        })

        # O quadro inicial gira os brinquedos em destaque e, entre eles, as
        # promoções ativas: brinquedo, promoção, brinquedo, promoção...
        vitrine_quadro = intercalar_vitrine(
            vitrine_do_quadro(brinquedos_todos),
            slides_das_promocoes(promocoes),
        )

        context = {
            "categorias_brinquedos": categorias_brinquedos,
            "brinquedos_todos": brinquedos_todos,
            "brinquedos_count": len(brinquedos_todos),
            "eventos": eventos,
            "categorias_peca": categorias_peca,
            "pecas_todas": pecas_todas,
            "pecas_count": len(pecas_todas),
            "projetos": projetos,
            "projetos_3d": projetos_3d,
            "combos": combos,
            "promocoes": promocoes,
            "estabelecimentos": list(Estabelecimentos.objects.all()),
            "imagens_site": imagens_site,
            "clientes_mapa": clientes_mapa,
            "pontos_mapa": pontos_mapa,
            "estados_mapa": estados_mapa,
            "cidades_atendidas": cidades_atendidas,
            # O quadro inicial: a vitrine que gira e o painel ao vivo.
            "vitrine_quadro": vitrine_quadro,
            # Só com algum objeto 3D na vitrine a página leva o script do 3D.
            "vitrine_tem_3d": any(item["modelo_3d"] for item in vitrine_quadro),
            "painel": painel_publico.numeros(),
            "jogos_arena": arena.JOGOS,
        }

        return context


from django.template.loader import render_to_string

from .models import Favorito, PecasReposicao


# ------------------------------------------------------------------
# AS TELAS PÚBLICAS DO CATÁLOGO E O CACHE DELAS
#
# O que é igual para todo visitante (produtos, fotos, totais, textos) sai
# de `get_cached_catalog_page` (core/home_cache.py), construído uma vez
# por versão do catálogo -- a versão muda no instante em que a equipe
# edita qualquer coisa do cadastro (core/signals.py). O que é de QUEM
# está olhando (curtiu, guardou na lista) é resolvido aqui, a cada
# requisição; e para quem nunca marcou nada (sem conta e sem o cookie do
# aparelho) não custa consulta nenhuma. Medido em docs/TESTE_DE_CARGA.md.
# ------------------------------------------------------------------

def _visitante_identificado(request):
    """Quem pode ter marcado algo: conta logada ou aparelho já conhecido.

    O visitante novo não tem nada marcado: devolver vazio sem consultar o
    banco é a resposta certa, e ainda evita criar a chave do aparelho (e
    o cookie) só para descobrir isso -- a chave nasce na primeira marcação.
    """
    usuario = getattr(request, "user", None)
    if usuario is not None and usuario.is_authenticated:
        return True
    return bool(
        request.COOKIES.get(servico_favoritos.COOKIE_DISPOSITIVO)
        or request.META.get(servico_favoritos.CABECALHO_DISPOSITIVO)
    )


def _marcas_do_visitante(request, campo):
    """Curtidas e desejos deste visitante em UMA consulta (nenhuma para o visitante novo).

    `campo` é "brinquedo" ou "peca". Devolve ``{"curtida": {ids}, "desejo": {ids}}``.
    """
    marcas = {"curtida": set(), "desejo": set()}
    if not _visitante_identificado(request):
        return marcas
    linhas = servico_favoritos.meus_favoritos(request).values_list("tipo", f"{campo}_id")
    for tipo, produto_id in linhas:
        if produto_id and tipo in marcas:
            marcas[tipo].add(produto_id)
    return marcas


def _estado_do_visitante(request, produto, curtidas):
    """O dicionário `favorito` da ficha: as marcas do visitante + o total em cache.

    Mesmo formato de `favoritos.estado_do_produto`, com duas diferenças:
    o total de curtidas vem dos dados públicos da tela (é prova social,
    não precisa ser tempo real -- a home faz igual) e a consulta das
    marcações só acontece para quem pode ter alguma.
    """
    campo = "brinquedo" if isinstance(produto, Brinquedos) else "peca"
    meus = set()
    if _visitante_identificado(request):
        meus = set(
            servico_favoritos.meus_favoritos(request)
            .filter(**{campo: produto})
            .values_list("tipo", flat=True)
        )
    return {
        "produto": campo,
        "produto_id": produto.pk,
        "curtido": Favorito.Tipo.CURTIDA in meus,
        "desejado": Favorito.Tipo.DESEJO in meus,
        "curtidas": curtidas,
    }


def _registrar_clique(modelo, filtro, **dados_da_primeira):
    """Soma um clique com um UPDATE só; a linha nasce na primeira visita.

    Era `get_or_create` + `update`: duas idas ao banco em toda abertura de
    produto e de categoria. O contador continua por visita e fora do cache
    -- é exatamente o que deve mudar a cada abertura. Em produção o UPDATE
    sai da requisição e vai para a linha de fundo de core/cliques.py: a
    página em cache não espera o banco por causa dele.
    """
    from . import cliques

    cliques.registrar(modelo, filtro, **dados_da_primeira)


class ReposicaoView(View):

    @staticmethod
    def _montar():
        """A vitrine de peças como todo visitante a vê (vai para o cache)."""
        categorias_peca = list(CategoriaPeca.objects.all())
        # A LISTA DA VITRINE NÃO MOSTRAVA SÓ O QUE ESTÁ NA VITRINE.
        #
        # Era `.all()`: peça desativada aparecia para o visitante junto
        # com as vendáveis, e a criada às pressas dentro de um orçamento
        # entrava aqui no mesmo instante. Agora a regra é a de
        # `da_vitrine` -- ativa, e da loja.
        pecas = list(
            PecasReposicao.da_vitrine()
            .prefetch_related("imagem_peca_reposicao", "categoria_peca")
            .order_by("nome")
        )
        return {
            "categorias_peca": categorias_peca,
            "pecas": pecas,
            # O total de curtidas de cada peça, em uma consulta para a lista.
            "curtidas": servico_favoritos.contagem_curtidas(pecas),
        }

    def get(self, request):
        dados = get_cached_catalog_page("pecas", (), self._montar)
        pecas = dados["pecas"]
        totais = dados["curtidas"]

        # O que ESTE visitante marcou: uma consulta, e nenhuma para quem
        # nunca marcou nada.
        marcas = _marcas_do_visitante(request, "peca")

        ctx = {
            'categorias_peca': dados["categorias_peca"],
            'pecas': pecas,
            'cartoes_pecas': [
                {
                    'obj': peca,
                    'curtido': peca.pk in marcas["curtida"],
                    'desejado': peca.pk in marcas["desejo"],
                    'curtidas': totais.get(peca.pk, 0),
                }
                for peca in pecas
            ],
        }

        resposta = render(request, 'reposicao.html', ctx)
        return servico_favoritos.aplicar_cookie(request, resposta)


class ReposicaoDetalheView(View):

    @staticmethod
    def _montar(pk):
        """A ficha da peça como todo visitante a vê (vai para o cache)."""
        # Item de manutenção não tem página de produto: ele não foi
        # cadastrado para ser vendido, e a página anunciaria um preço de
        # custo interno como se fosse oferta ao público.
        peca = get_object_or_404(
            PecasReposicao.da_vitrine().prefetch_related(
                "imagem_peca_reposicao",
                "categoria_peca",
            ),
            pk=pk,
        )
        from .fotos import foto_disponivel

        return {
            'peca': peca,
            # só as fotos que saem de algum lugar (seção 133): sem nenhuma, a página mostra o cartão desenhado
            'imagens_peca': [foto for foto in peca.imagens_ordenadas if foto_disponivel(foto.imagem)],
            'categorias_peca': list(peca.categoria_peca.all()),
            'curtidas': servico_favoritos.contagem_curtidas([peca]).get(peca.pk, 0),
        }

    def get(self, request, pk):
        try:
            dados = get_cached_catalog_page("peca", (pk,), lambda: self._montar(pk))
        except Http404:
            # o kit eletrônico era uma peça (LEIA-ME 105) e virou produto (seção
            # 107): o endereço da peça-kit (links, pedidos antigos) leva a ele
            from .views_kits import produto_do_kit_antigo

            produto = produto_do_kit_antigo(pk)
            if produto is None:
                raise
            return redirect("brinquedo_detalhe", id=produto.pk, permanent=True)
        peca = dados["peca"]

        # A peça nunca teve contador de clique; a visita vai só para o
        # gráfico do painel, pela linha de fundo (core/interacoes.py).
        from . import cliques
        from .interacoes import VISITA, inicio_da_hora, somar

        cliques.depois(somar, VISITA, "peca", peca.pk, 1, inicio_da_hora())

        resposta = render(request, 'reposicao_info.html', {
            'peca': peca,
            'imagens_peca': dados["imagens_peca"],
            'categorias_peca': dados["categorias_peca"],
            'favorito': _estado_do_visitante(request, peca, dados["curtidas"]),
        })
        return servico_favoritos.aplicar_cookie(request, resposta)


from django.views import View


class ManutencaoView(View):
    template_name = 'manutencao.html'

    # A Vercel rejeita o request inteiro antes de chegar ao Django quando o
    # multipart ultrapassa 4,5 MB. Mantemos margem para campos e cabeçalhos.
    LIMITE_IMAGENS = 5
    TAMANHO_MAXIMO_IMAGEM = 3 * 1024 * 1024
    TAMANHO_MAXIMO_TOTAL = 3_800_000
    TIPOS_IMAGEM_PERMITIDOS = {
        'image/jpeg': '.jpg',
        'image/png': '.png',
        'image/webp': '.webp',
    }

    def get_usuario(self, request):
        if not request.user.is_authenticated:
            return None
        perfil, _ = ClientePerfil.objects.get_or_create(user=request.user)
        return perfil

    def get_contexto(self, request, form=None, tab_ativa=None):
        usuario = self.get_usuario(request)
        tab_ativa = tab_ativa or request.GET.get('tab', 'nova')

        if not usuario:
            return {
                'form': None,
                'manutencoes': [],
                'brinquedos': [],
                'tab_ativa': tab_ativa,
                'mostrar_modal_sucesso': False,
            }

        return {
            'form': form if form is not None else ManutencaoForm(),
            'manutencoes': (
                Manutencao.objects
                .filter(usuario=usuario)
                .select_related('brinquedo')
                .order_by('-criado_em')
            ),
            'brinquedos': Brinquedos.objects.all().order_by('nome_brinquedo'),
            'tab_ativa': tab_ativa,
            'mostrar_modal_sucesso': (
                    request.GET.get('sucesso') == '1'
            ),
        }

    def get(self, request):
        return render(
            request,
            self.template_name,
            self.get_contexto(request),
        )

    def validar_imagens(self, imagens):
        if len(imagens) > self.LIMITE_IMAGENS:
            return (
                f"Você pode enviar no máximo "
                f"{self.LIMITE_IMAGENS} imagens."
            )

        tamanho_total = sum(
            int(getattr(imagem, 'size', 0) or 0)
            for imagem in imagens
        )

        if tamanho_total > self.TAMANHO_MAXIMO_TOTAL:
            return (
                "O conjunto das fotos ficou muito pesado. "
                "Remova uma foto ou selecione imagens menores."
            )

        for imagem in imagens:
            content_type = (
                    getattr(imagem, 'content_type', '') or ''
            ).lower()

            if content_type not in self.TIPOS_IMAGEM_PERMITIDOS:
                return (
                    "Envie somente imagens JPG, PNG ou WEBP."
                )

            if not imagem.size:
                return "Uma das imagens enviadas está vazia."

            if imagem.size > self.TAMANHO_MAXIMO_IMAGEM:
                return (
                    "Cada imagem deve ter no máximo 3 MB "
                    "antes da otimização."
                )

        return None

    def salvar_imagem(self, manutencao, arquivo):
        """Salva o arquivo com nome único e devolve storage + nome."""
        content_type = (
                getattr(arquivo, 'content_type', '') or ''
        ).lower()
        extensao = self.TIPOS_IMAGEM_PERMITIDOS[content_type]

        registro = ManutencaoImagem(manutencao=manutencao)
        campo = registro._meta.get_field('imagem')
        storage = campo.storage

        nome_gerado = campo.generate_filename(
            registro,
            f"{uuid.uuid4().hex}{extensao}",
        )
        nome_salvo = storage.save(
            nome_gerado,
            arquivo,
            max_length=campo.max_length,
        )

        try:
            registro.imagem.name = nome_salvo
            registro.imagem._committed = True
            registro.save(force_insert=True)
        except Exception:
            # O arquivo não pertence ao banco se a linha não foi criada.
            try:
                storage.delete(nome_salvo)
            except Exception:
                logging.getLogger(__name__).exception(
                    "Falha ao remover imagem órfã de manutenção: %s",
                    nome_salvo,
                )
            raise

        return storage, nome_salvo

    def post(self, request):
        usuario = self.get_usuario(request)

        if not usuario:
            return redirect('login')

        form = ManutencaoForm(request.POST, request.FILES)

        if not form.is_valid():
            messages.error(
                request,
                "Confira os campos destacados antes de enviar.",
            )
            return self.render_form(request, form)

        imagens = request.FILES.getlist('imagens')
        erro_imagens = self.validar_imagens(imagens)

        if erro_imagens:
            messages.error(request, erro_imagens)
            return self.render_form(request, form)

        arquivos_gravados = []

        try:
            # Tudo no banco é confirmado junto ou totalmente desfeito.
            with transaction.atomic():
                manutencao = form.save(commit=False)
                manutencao.usuario = usuario
                manutencao.save()

                for imagem in imagens:
                    arquivos_gravados.append(
                        self.salvar_imagem(manutencao, imagem)
                    )

        except Exception:
            # FileField pode usar armazenamento externo, que não participa da
            # transação SQL. Removemos os arquivos já enviados manualmente.
            for storage, nome in reversed(arquivos_gravados):
                try:
                    storage.delete(nome)
                except Exception:
                    logging.getLogger(__name__).exception(
                        "Falha ao limpar imagem após rollback: %s",
                        nome,
                    )

            logging.getLogger(__name__).exception(
                "Falha atômica ao criar solicitação de manutenção."
            )
            messages.error(
                request,
                "Não foi possível registrar a manutenção. "
                "Nenhum dado foi gravado. Tente novamente.",
            )
            return self.render_form(request, form)

        messages.success(
            request,
            "Manutenção solicitada com sucesso!",
        )
        return redirect(
            f"{request.path}?tab=lista&sucesso=1"
        )

    def render_form(self, request, form):
        contexto = self.get_contexto(
            request,
            form=form,
            tab_ativa='nova',
        )
        contexto['mostrar_modal_sucesso'] = False
        return render(request, self.template_name, contexto)


from django.views.decorators.http import require_POST
from django.shortcuts import redirect, get_object_or_404
from django.contrib import messages


@require_POST
def cancelar_manutencao(request):
    usuario = request.user.perfil

    manutencao = get_object_or_404(
        Manutencao,
        id=request.POST.get("manutencao_id"),
        usuario=usuario
    )

    if manutencao.status in ['P', 'A']:
        manutencao.status = 'X'
        manutencao.save()
        messages.success(request, "Manutenção cancelada com sucesso.")
    else:
        messages.error(request, "Esta manutenção não pode ser cancelada.")

    return redirect('/manutencoes?tab=lista')


class ClientePerfilView(LoginRequiredMixin, View):
    template_name = "profile.html"
    # A tela de entrar do site, e não a do allauth sem estilo.
    login_url = "login"

    def get_perfil(self, user):
        """Garante que o usuário tenha um perfil"""
        perfil, created = ClientePerfil.objects.get_or_create(user=user)
        return perfil

    def get(self, request):
        perfil = self.get_perfil(request.user)
        user_form = UserForm(instance=request.user)
        perfil_form = PerfilForm(instance=perfil)
        return render(request, self.template_name, {
            'user_form': user_form,
            'perfil_form': perfil_form
        })

    def post(self, request):
        perfil = self.get_perfil(request.user)
        user_form = UserForm(request.POST, instance=request.user)
        perfil_form = PerfilForm(request.POST, instance=perfil)

        if user_form.is_valid() and perfil_form.is_valid():
            from contas.emails import sincronizar_enderecos

            with transaction.atomic():
                user_form.save()
                perfil_form.save()
                if "email" in user_form.changed_data:
                    # O endereço novo vira o principal do allauth (não
                    # confirmado); os não confirmados do e-mail antigo saem.
                    sincronizar_enderecos(request.user)
            if "email" in user_form.changed_data and request.user.email:
                from .views_conta import enviar_confirmacao_de_email

                enviar_confirmacao_de_email(request, request.user)
            messages.success(request, "Perfil atualizado com sucesso!")
            return redirect('perfil')

        messages.error(request, "Por favor, corrija os erros abaixo.")
        return render(request, self.template_name, {
            'user_form': user_form,
            'perfil_form': perfil_form
        })


class BrinquedoInfoView(View):

    @staticmethod
    def _montar(id):
        """A ficha do brinquedo como todo visitante a vê (vai para o cache).

        Fica de fora só o que depende da requisição: o endereço absoluto
        (host), o contador de cliques e o que o visitante marcou.
        """
        from unicodedata import normalize

        # O objeto 3D vem no mesmo SELECT do brinquedo (é um para um): uma
        # consulta a menos na montagem da ficha.
        brinquedo = get_object_or_404(
            Brinquedos.objects.select_related(*prefetch_do_objeto()).prefetch_related(
                "categorias_brinquedos",
                "tags",
                "imagens_brinquedo",
            ),
            id=id,
            ativo=True,
        )
        # o objeto 3D (o .glb): o visor da página, além das fotos. O do
        # cadastro vence; sem cadastro, o que o site fez para esta máquina
        # (ligado pelo nome, como na Arena). Tirado no painel, não aparece.
        registro_3d = objeto_do_brinquedo(brinquedo, so_ativo=False)
        if registro_3d is not None:
            objeto_3d = registro_3d if (registro_3d.ativo and registro_3d.url) else None
        elif brinquedo.eh_kit:
            # o kit eletrônico não é a máquina: o 3D dela (ligado pelo nome --
            # "Kit Strike Kids" tem "Strike Kids" dentro) não é dele (LEIA-ME 107)
            objeto_3d = None
        else:
            from sistema_interno.templatetags.interno_extras import estatico

            modelo_3d = arena.modelo_da_maquina(brinquedo.nome_brinquedo)
            objeto_3d = {"url": estatico(modelo_3d["arquivo"])} if modelo_3d else None

        valor = brinquedo.valor_brinquedo
        disponivel_loja = bool(
            brinquedo.exibir_na_loja
            and valor is not None
            and valor > 0
        )

        preco_formatado = ""
        preco_schema = ""
        if disponivel_loja:
            valor_decimal = Decimal(valor).quantize(
                Decimal("0.01"),
                rounding=ROUND_HALF_UP,
            )
            preco_formatado = (
                f"R$ {valor_decimal:,.2f}"
                .replace(",", "X")
                .replace(".", ",")
                .replace("X", ".")
            )
            preco_schema = f"{valor_decimal:.2f}"

        def formatar_medida(valor_medida):
            if valor_medida is None:
                return ""
            return (
                f"{Decimal(valor_medida):.2f}"
                .replace(".", ",")
            )

        # o kit eletrônico (LEIA-ME 107): a máquina a que ele se destina
        maquina_kit = None
        if brinquedo.eh_kit and brinquedo.maquina_id:
            maquina_kit = Brinquedos.objects.filter(pk=brinquedo.maquina_id, ativo=True).first()

        mensagem = [
            "Olá! Gostaria de solicitar um orçamento.",
            "",
            f"{'Kit eletrônico' if brinquedo.eh_kit else 'Brinquedo'}: {brinquedo.nome_brinquedo}",
        ]
        if maquina_kit is not None:
            mensagem.append(f"Para a máquina: {maquina_kit.nome_brinquedo}")
        if brinquedo.voltz:
            mensagem.append(f"Voltagem: {brinquedo.voltz}")

        medidas = [
            ("Altura", brinquedo.altura_m),
            ("Largura", brinquedo.largura_m),
            ("Profundidade", brinquedo.profundidade_m),
        ]
        medidas_validas = [
            f"{rotulo}: {formatar_medida(medida)} m"
            for rotulo, medida in medidas
            if medida is not None
        ]
        if medidas_validas:
            mensagem.extend(["", "Medidas:", *medidas_validas])

        categorias = list(brinquedo.categorias_brinquedos.all())

        def normalizar_texto(texto):
            return "".join(
                caractere
                for caractere in normalize("NFD", texto.lower())
                if ord(caractere) < 128
            )

        permite_sob_medida = any(
            "brinquedao" in normalizar_texto(categoria.nome_categoria)
            or "trampolim" in normalizar_texto(categoria.nome_categoria)
            for categoria in categorias
        )

        imagens_brinquedo = list(brinquedo.imagens_ordenadas)
        imagem_catalogo = brinquedo.imagem_catalogo
        componentes, faz_parte_de = _composicao_do_brinquedo(brinquedo)
        # os adesivos (a mesma máquina com outra arte, LEIA-ME 72): um objeto só, com os 3D de
        # cada adesivo no mesmo visor -- o controle "Adesivo: A · B" troca o .glb ali mesmo
        from . import variantes as variantes_de_adesivo

        modelos_3d = variantes_de_adesivo.modelos_3d(brinquedo)
        if objeto_3d is None and modelos_3d:
            objeto_3d = {"url": modelos_3d[0]["url"]}
        adesivos3d = [{"nome": m["nome"], "slug": m["slug"], "url": m["url"]} for m in modelos_3d]
        # cada adesivo com as fotos das posições e o 3D dele (a página troca os dois juntos)
        adesivos_pagina = (
            variantes_de_adesivo.adesivos_da_pagina(brinquedo)
            if brinquedo.variantes_adesivo.filter(padrao=False, ativo=True).exists() else []
        )
        # "Já tem a máquina? Kit eletrônico completo" (LEIA-ME seções 105 e
        # 107): o kit desta máquina -- um produto também --, para quem só tem
        # a máquina e quer a parte elétrica. Preço só do que está à venda.
        kits_da_maquina = [] if brinquedo.eh_kit else [
            {
                "nome": kit.nome_brinquedo,
                "url": reverse("brinquedo_detalhe", args=[kit.pk]),
                "resumo": kit.resumo_do_kit,
                "preco": kit.valor_brinquedo if kit.disponivel_na_loja else None,
                "sem_juros": kit.sem_juros_no_cartao,
            }
            for kit in Brinquedos.kits_da_vitrine().filter(maquina=brinquedo)
        ]
        # a página do KIT: o que vem nele (com a foto ou o ícone de cada item) e a máquina
        itens_do_kit = kits_eletronicos.itens_da_pagina(brinquedo) if brinquedo.eh_kit else []
        categoria_kits = kits_eletronicos.categoria_dos_kits() if brinquedo.eh_kit else None

        return {
            "contexto": {
                "brinquedo": brinquedo,
                "componentes": componentes,
                "faz_parte_de": faz_parte_de,
                "categorias_produto": categorias,
                "disponivel_loja": disponivel_loja,
                "preco_formatado": preco_formatado,
                "preco_valor": valor if disponivel_loja else None,
                # a máquina ACEITA o sistema de ficha (a regra e a palavra da
                # Gestão; seção 150)? Vai no cache da página, com o resto do
                # catálogo; o valor do acréscimo é lido fora dele.
                "ficha_aceita": BrinquedoInfoView._aceita_ficha(brinquedo) if disponivel_loja else False,
                "preco_sem_juros": brinquedo.sem_juros_no_cartao,
                "preco_schema": preco_schema,
                "imagens_brinquedo": imagens_brinquedo,
                "permite_sob_medida": permite_sob_medida,
                "objeto_3d": objeto_3d,
                "adesivos3d": adesivos3d,
                "adesivos_pagina": adesivos_pagina,
                "kits_da_maquina": kits_da_maquina,
                "itens_do_kit": itens_do_kit,
                "maquina_kit": maquina_kit,
                "categoria_kits": categoria_kits,
            },
            # As linhas da mensagem do WhatsApp, sem a última (o endereço
            # da página, que depende do host da requisição).
            "mensagem": mensagem,
            "imagem_catalogo_url": imagem_catalogo.url if imagem_catalogo else "",
            "curtidas": servico_favoritos.contagem_curtidas([brinquedo]).get(brinquedo.pk, 0),
        }

    @staticmethod
    def _aceita_ficha(brinquedo):
        try:
            from sistema_interno import moedeiro

            return bool(moedeiro.aceita(brinquedo))
        except Exception:  # noqa: BLE001 -- na dúvida, a página não oferece
            return False

    def get(self, request, id):
        from urllib.parse import quote

        from . import variantes as variantes_de_adesivo

        try:
            dados = get_cached_catalog_page("brinquedo", (id,), lambda: self._montar(id))
        except Http404:
            # a ficha da outra arte, juntada a outro produto (LEIA-ME 72): o endereço antigo
            # (links, favoritos, orçamentos, pedidos) vai, para sempre, para o produto
            destino = variantes_de_adesivo.redirecionamento(id)
            if destino is None:
                raise
            return redirect(reverse("brinquedo_detalhe", args=[destino]), permanent=True)
        brinquedo = dados["contexto"]["brinquedo"]
        mensagem = list(dados["mensagem"])
        extra = {}
        # O ADESIVO ESCOLHIDO (?adesivo=<slug>; sem ele, o padrão): as fotos das posições e o 3D dele.
        # A troca na página é ali mesmo (brinquedo_info.html: a galeria e o 3D juntos, com a
        # transição da foto); o endereço com o adesivo é o que se compartilha.
        adesivos_pagina = dados["contexto"].get("adesivos_pagina") or []
        if adesivos_pagina:
            pedido = request.GET.get("adesivo", "")
            escolhido = next((a for a in adesivos_pagina if pedido and a["slug"] == pedido), adesivos_pagina[0])
            extra["adesivo"] = escolhido
            if not escolhido["padrao"]:
                extra["imagens_brinquedo"] = escolhido["fotos"] or dados["contexto"]["imagens_brinquedo"]
                if escolhido["url_3d"]:
                    extra["objeto_3d"] = {"url": escolhido["url_3d"]}
            endereco = request.build_absolute_uri(request.path)
            troca = []
            for item in adesivos_pagina:
                texto = list(mensagem)
                texto.insert(3, f"Adesivo: {item['nome']}")
                pagina = f"{endereco}?adesivo={item['slug']}"
                troca.append({
                    **item["troca"],
                    "whatsapp": "https://wa.me/5511960563135?text="
                                f"{quote(chr(10).join([*texto, '', f'Página do produto: {pagina}']))}",
                })
            extra["adesivos_troca"] = troca
            mensagem.insert(3, f"Adesivo: {escolhido['nome']}")

        # COM OU SEM SISTEMA DE FICHA (LEIA-ME-V10, seção 150): os dois preços,
        # calculados aqui (fora do cache da página: o acréscimo e a palavra
        # da Gestão mudam sem o catálogo saber). A página só troca o que mostra.
        preco_sem = dados["contexto"].get("preco_valor")
        if preco_sem is not None and dados["contexto"].get("ficha_aceita"):
            try:
                from sistema_interno import moedeiro

                acrescimo_ficha = moedeiro.acrescimo()      # um minuto no cache
            except Exception:  # noqa: BLE001 -- sem a opção, a página vende como sempre
                acrescimo_ficha = 0
            if acrescimo_ficha and acrescimo_ficha > 0:
                extra["ficha"] = {
                    "acrescimo": acrescimo_ficha,
                    "preco_com": preco_sem + acrescimo_ficha,
                    "explicacao": moedeiro.EXPLICACAO,
                    "escolhida": request.GET.get("ficha") == "com",
                }

        # O contador de cliques é por visita: um UPDATE, fora do cache.
        _registrar_clique(BrinquedoClick, {"brinquedo_clicado_id": brinquedo.pk})

        # O endereço absoluto depende do host da requisição.
        produto_url = request.build_absolute_uri()
        whatsapp_url = (
            "https://wa.me/5511960563135?text="
            f"{quote(chr(10).join([*mensagem, '', f'Página do produto: {produto_url}']))}"
        )
        imagem_url = ""
        if dados["imagem_catalogo_url"]:
            imagem_url = request.build_absolute_uri(dados["imagem_catalogo_url"])

        context = {
            **dados["contexto"],
            **extra,
            "produto_url": produto_url,
            "imagem_url": imagem_url,
            "whatsapp_url": whatsapp_url,
            # Curtida e lista de desejos: valem sem login, presos ao
            # aparelho enquanto o visitante não entra na conta.
            "favorito": _estado_do_visitante(request, brinquedo, dados["curtidas"]),
        }

        resposta = render(request, "brinquedo_info.html", context)
        return servico_favoritos.aplicar_cookie(request, resposta)


class CategoriasInfoView(View):

    # ------------------------------------------------------------------
    # A VITRINE DE CADA CATEGORIA.
    #
    # No cadastro a categoria é só um nome e uma foto. O texto do topo da
    # página e os três argumentos de venda saem daqui, escolhidos por uma
    # palavra do nome ("brinquedão", "esportiv"...). É deduzido, e não um
    # campo novo, pelo mesmo motivo da arena (core/arena.py): migração
    # neste projeto é aplicada à mão, e uma categoria sem texto cai no
    # padrão em vez de quebrar a página. A PRIMEIRA regra que casar vence.
    # Os ícones são do recorte do Font Awesome do site (tests_assets).
    # ------------------------------------------------------------------
    VITRINES = (
        # as áreas que nasceram na migração 0147 (core/categorias_capas.py)
        (("ninja",), {
            "icone": "fa-person-running",
            "descricao": (
                "Circuitos de obstáculos para a criançada correr, pular e "
                "escalar: degraus, rolos, argolas, redes e camas elásticas, "
                "sobre piso macio e com proteção em volta."
            ),
            "beneficios": (
                ("fa-person-running", "Circuito de obstáculos",
                 "Desafios em sequência, do mais fácil ao mais difícil."),
                ("fa-shield-halved", "Piso macio e redes",
                 "Colchões, acolchoados e redes de proteção em todo o percurso."),
                ("fa-compass-drafting", "Projeto sob medida",
                 "Montado para a medida e o pé-direito do seu espaço."),
            ),
            "zap": "Olá! Quero um orçamento de área ninja para o meu espaço.",
        }),
        (("baby", "bebe"), {
            "icone": "fa-baby",
            "descricao": (
                "Espaços para os pequenos de 0 a 3 anos, com tudo baixo e "
                "macio: piso de EVA, piscina rasa de bolinhas, escorregador, "
                "blocos de espuma e cerca baixa."
            ),
            "beneficios": (
                ("fa-baby", "De 0 a 3 anos",
                 "Alturas, peças e cores pensadas para os bebês."),
                ("fa-shield-halved", "Tudo macio",
                 "Espuma, EVA e cantos arredondados em todo o espaço."),
                ("fa-ruler-combined", "Compacto",
                 "Cabe perto da entrada, onde os pais ficam de olho."),
            ),
            "zap": "Olá! Quero um orçamento de área baby para o meu espaço.",
        }),
        (("trampolim", "trampolins", "cama elastica"), {
            "icone": "fa-arrows-up-down",
            "descricao": (
                "Trampolins e camas elásticas para parques, buffets e espaços "
                "esportivos: camas em grade, piscina de espuma e pista de "
                "enterrada, com tela de proteção em volta."
            ),
            "beneficios": (
                ("fa-arrows-up-down", "Pulo de verdade",
                 "Lonas e molas para uso profissional e contínuo."),
                ("fa-shield-halved", "Proteção em volta",
                 "Estofados, tela e piscina de espuma para cair macio."),
                ("fa-compass-drafting", "Projeto sob medida",
                 "Do trampolim de enterrada ao parque inteiro."),
            ),
            "zap": "Olá! Quero um orçamento de trampolim para o meu espaço.",
        }),
        (("brinquedao", "brinquedoes"), {
            "icone": "fa-layer-group",
            "descricao": (
                "Estruturas gigantes de vários andares, com escorregadores, "
                "piscina de bolinhas e redes de proteção, projetadas sob "
                "medida para buffets, shoppings e áreas kids."
            ),
            "beneficios": (
                ("fa-layer-group", "Vários andares",
                 "Estruturas de 2 a 4 níveis, que aproveitam a altura do espaço."),
                ("fa-shield-halved", "Redes de proteção",
                 "Cercamento em rede e acolchoado em toda a estrutura."),
                ("fa-compass-drafting", "Projeto sob medida",
                 "Desenhado para o seu espaço, nas cores da sua marca."),
            ),
            "zap": "Olá! Quero um orçamento de brinquedão para o meu espaço.",
        }),
        (("esportiv",), {
            "icone": "fa-futbol",
            "descricao": (
                "Mini quadras e arenas infantis com traves, tabelas de "
                "basquete e cercado, para a criançada jogar com segurança "
                "em buffets, condomínios e escolas."
            ),
            "beneficios": (
                ("fa-futbol", "Mini quadras",
                 "Quadras em miniatura, com piso e demarcação."),
                ("fa-trophy", "Traves e tabelas",
                 "Gol, tabela de basquete e cesta no tamanho das crianças."),
                ("fa-shield-halved", "Cercado",
                 "Fechamento em rede: a bola não sai e ninguém se machuca."),
            ),
            "zap": "Olá! Quero um orçamento de espaço esportivo kids.",
        }),
        (("kid play", "kidplay"), {
            "icone": "fa-shapes",
            "descricao": (
                "Playgrounds compactos para os pequenos, com escorregador, "
                "túneis e piscina de bolinhas, pensados para espaços menores."
            ),
            "beneficios": (
                ("fa-ruler-combined", "Compactos",
                 "Cabem em cantos de buffet, loja ou condomínio."),
                ("fa-shield-halved", "Seguros",
                 "Redes, acolchoados e cantos arredondados."),
                ("fa-wand-magic-sparkles", "Temáticos",
                 "Castelo, selva, oceano: o tema que o seu espaço pedir."),
            ),
            "zap": "Olá! Quero um orçamento de kid play para o meu espaço.",
        }),
        # os kits eletrônicos (LEIA-ME 107): antes de "eletronic", que também casaria
        (("kits eletronicos", "kit eletronico"), {
            "icone": "fa-microchip",
            "descricao": (
                "A parte eletrônica completa de cada máquina, sem a máquina: "
                "TV Box com o jogo, sensores, câmera, placa, cabos e fonte. "
                "Para montar a sua, trocar a eletrônica ou recuperar a máquina "
                "que parou."
            ),
            "beneficios": (
                ("fa-plug-circle-check", "Pronto para instalar",
                 "Tudo o que a máquina precisa para ligar e jogar."),
                ("fa-list-check", "Itens da fábrica",
                 "Os mesmos componentes das máquinas que saem daqui."),
                ("fa-screwdriver-wrench", "Assistência própria",
                 "Ajuda para instalar e peças de reposição da fábrica."),
            ),
            "zap": "Olá! Quero um orçamento de kit eletrônico para a minha máquina.",
            # a chamada do fim da página: o kit não vai "no seu espaço", vai na máquina
            "cta_titulo": "Já tem a máquina e quer a eletrônica dela?",
            "cta_texto": (
                "Diga qual é a sua máquina (ou mande uma foto dela). A fábrica responde "
                "pelo WhatsApp com o kit certo, o prazo e o orçamento, sem compromisso."
            ),
        }),
        (("eletronic", "fliperama"), {
            "icone": "fa-gamepad",
            "descricao": (
                "Máquinas eletrônicas e fliperamas de fábrica: ligou, "
                "funcionou. Com assistência técnica própria e peças de "
                "reposição."
            ),
            "beneficios": (
                ("fa-plug-circle-check", "Ligou, funcionou",
                 "Chega pronta para operar, em 110 V ou 220 V."),
                ("fa-coins", "Ficha ou cartão",
                 "Operação por ficha, moeda ou sistema de cartão."),
                ("fa-screwdriver-wrench", "Assistência própria",
                 "Manutenção e peças de reposição da própria fábrica."),
            ),
            "zap": "Olá! Quero um orçamento de máquina eletrônica.",
        }),
    )

    VITRINE_PADRAO = {
        "icone": "fa-layer-group",
        "descricao": (
            "Uma seleção de equipamentos Lazer & Sport, fabricados aqui e "
            "entregues prontos para operar. Abra cada produto para ver "
            "fotos, medidas e disponibilidade."
        ),
        "beneficios": (
            ("fa-industry", "Fabricação própria",
             "Projetado e produzido na nossa fábrica, em São Paulo."),
            ("fa-screwdriver-wrench", "Assistência técnica",
             "Manutenção e peças de reposição de quem fabrica."),
            ("fa-compass-drafting", "Projeto sob medida",
             "Adaptado ao seu espaço e às cores da sua marca."),
        ),
        "zap": None,  # usa o nome da categoria
    }

    #: As ordens que a página oferece: (chave, rótulo, ícone). O que não
    #: estiver aqui vira "az" -- a URL é digitável.
    ORDENS = (
        ("az", "A → Z", "fa-arrow-down-a-z"),
        ("za", "Z → A", "fa-arrow-down-z-a"),
        ("melhor-avaliados", "Melhor avaliados", "fa-star"),
        ("custo-beneficio", "Custo-benefício", "fa-scale-balanced"),
        ("novidades", "Novidades", "fa-clock-rotate-left"),
    )

    def vitrine_da_categoria(self, categoria):
        """O texto e os argumentos de venda desta categoria (ver VITRINES)."""
        import unicodedata

        nome = unicodedata.normalize("NFKD", categoria.nome_categoria or "")
        nome = "".join(c for c in nome if not unicodedata.combining(c)).lower()

        vitrine = dict(self.VITRINE_PADRAO)
        for palavras, dados in self.VITRINES:
            if any(palavra in nome for palavra in palavras):
                vitrine = dict(dados)
                break

        if not vitrine["zap"]:
            vitrine["zap"] = (
                f"Olá! Vim pela categoria {categoria.nome_categoria} do site "
                "da Lazer & Sport e quero um orçamento."
            )
        return vitrine

    #: Os dois valores do filtro de disponibilidade que a página oferece;
    #: qualquer outra coisa digitada na URL mostra tudo.
    DISPONIBILIDADES = ("loja", "consulta")

    def _montar(self, pk, ordenar, disponibilidade, pagina):
        """A página da categoria como todo visitante a vê (vai para o cache).

        `ordenar`, `disponibilidade` e `pagina` já passaram pela lista
        branca de `get`: aqui só se monta.
        """
        categoria = get_object_or_404(
            CategoriasBrinquedos,
            id=pk,
            ativo=True,
        )

        ativos = categoria.brinquedos.filter(ativo=True)
        # À VENDA é o que está na loja COM PREÇO (`Brinquedos.disponivel_na_loja`,
        # a regra do card e da página): o kit eletrônico vai à loja sem preço,
        # "sob consulta", até o dono pôr o valor (LEIA-ME 107).
        na_loja = Q(exibir_na_loja=True, valor_brinquedo__gt=0)

        # Os números do topo e das fichas de filtro são da categoria
        # INTEIRA, e não da página: "À venda (3)" continua dizendo três
        # mesmo com o filtro de orçamento ligado. Os dois numa consulta só
        # (eram dois COUNT, e o paginador fazia um terceiro igual a um deles).
        totais = ativos.aggregate(
            total=Count("id"),
            loja=Count("id", filter=na_loja),
        )
        total_categoria = totais["total"] or 0
        total_loja = totais["loja"] or 0

        if disponibilidade == "loja":
            ativos = ativos.filter(na_loja)
            total_da_lista = total_loja
        elif disponibilidade == "consulta":
            ativos = ativos.exclude(na_loja)
            total_da_lista = total_categoria - total_loja
        else:
            total_da_lista = total_categoria

        # Sem prefetch de categorias, tags e galeria: o cartão desta página
        # só usa os campos do próprio brinquedo (nome, foto de capa, nota,
        # loja). Eram três consultas a mais na montagem, e três listas a
        # mais guardadas no cache de cada página.
        brinquedos = ativos

        # O nome desempata sempre: sem ele, duas notas iguais trocariam de
        # lugar entre uma página e a outra.
        if ordenar == "az":
            brinquedos = brinquedos.order_by("nome_brinquedo")
        elif ordenar == "za":
            brinquedos = brinquedos.order_by("-nome_brinquedo")
        elif ordenar == "melhor-avaliados":
            brinquedos = brinquedos.order_by("-avaliacao", "nome_brinquedo")
        elif ordenar == "custo-beneficio":
            brinquedos = brinquedos.order_by("-avaliacao", "valor_brinquedo", "nome_brinquedo")
        elif ordenar == "novidades":
            brinquedos = brinquedos.order_by("-criacao", "-id")

        paginator = Paginator(brinquedos, 12)
        # o total da lista já saiu do agregado acima: o paginador não conta de novo
        paginator.count = total_da_lista
        page_obj = paginator.get_page(pagina)

        # O coração do card abre com o número certo; o que ESTE visitante
        # guardou é marcado pelo JS, com uma chamada só para a página.
        page_obj.object_list = list(page_obj.object_list)
        totais = servico_favoritos.contagem_curtidas(page_obj.object_list)
        for item in page_obj.object_list:
            item.total_curtidas = totais.get(item.pk, 0)
        # o kit eletrônico (LEIA-ME 107): a linha "7 itens: ..." do card
        kits_eletronicos.preparar_cards(page_obj.object_list)

        return {
            "categoria": categoria,
            "pagina": dados_da_pagina(page_obj),
            "vitrine": self.vitrine_da_categoria(categoria),
            "total_categoria": total_categoria,
            "total_loja": total_loja,
            # Página que não é número ou está fora do intervalo cai na
            # primeira ou na última: serve, mas não ganha uma vaga no cache
            # para cada número que um robô inventar.
            "_descartavel": str(page_obj.number) != pagina,
        }

    def get(self, request, pk):
        # Filtro de disponibilidade, ordem e página: só o que a página
        # oferece entra na chave do cache; o resto vira o padrão.
        disponibilidade = request.GET.get("disp", "")
        if disponibilidade not in self.DISPONIBILIDADES:
            disponibilidade = ""

        ordenar = request.GET.get("ordenar", "az")
        if ordenar not in {chave for chave, _, _ in self.ORDENS}:
            ordenar = "az"

        pagina = (request.GET.get("page") or "1").strip()[:12]

        dados = get_cached_catalog_page(
            "categoria",
            (pk, ordenar, disponibilidade, pagina),
            lambda: self._montar(pk, ordenar, disponibilidade, pagina),
        )
        categoria = dados["categoria"]

        # REGISTRA CLICK: por visita, fora do cache, um UPDATE só.
        _registrar_clique(
            CategoriaClick,
            {"categoria_id": categoria.pk},
            nome_categoria=categoria.nome_categoria,
        )

        page_obj = pagina_de_cache(dados["pagina"])

        # O que a paginação precisa repetir para não perder a ordem e o
        # filtro escolhidos. Os dois valores já passaram pela lista
        # branca acima, então entram na URL como estão.
        consulta = f"ordenar={ordenar}"
        if disponibilidade:
            consulta += f"&disp={disponibilidade}"

        total_categoria = dados["total_categoria"]
        total_loja = dados["total_loja"]
        ctx = {
            "categoria": categoria,
            "page_obj": page_obj,
            "ordenar": ordenar,
            "ordens": self.ORDENS,
            "disponibilidade": disponibilidade,
            "consulta": consulta,
            "vitrine": dados["vitrine"],
            "total_categoria": total_categoria,
            "total_loja": total_loja,
            "total_consulta": total_categoria - total_loja,
        }

        resposta = render(request, "categorias_info.html", ctx)
        return servico_favoritos.aplicar_cookie(request, resposta)


from django.core.paginator import Paginator
from django.db.models import F, FloatField, ExpressionWrapper, Prefetch
from django.db.models import (
    F,
    Q,
    Count,
    Case,
    When,
    Value,
    FloatField,
    DecimalField,
    ExpressionWrapper,
    Min,
    Max,
)
from django.db.models.functions import Cast, TruncDate, Coalesce

from django.views.generic import ListView
from .models import Estabelecimentos, RecompensaCupom


class EstabelecimentosListView(ListView):
    model = Estabelecimentos
    template_name = "estabelecimentos_info.html"
    context_object_name = "estabelecimentos"

    def get_queryset(self):
        # O número de brinquedos de cada parceiro vem junto, num COUNT só.
        # O cartão pedia `est.brinquedos.count` duas vezes (o número e o
        # plural): duas consultas por parceiro em toda visita.
        return super().get_queryset().annotate(total_brinquedos=Count("brinquedos"))

    def get_context_data(self, **kwargs):
        context = super().get_context_data(**kwargs)

        # brinquedos para o carrossel (limite para não pesar)
        context["brinquedos_carrossel"] = (
            Brinquedos.objects
            .filter(ativo=True)  # a ficha desativada (um adesivo, LEIA-ME 72) não volta por aqui
            .exclude(imagem_brinquedo="")
            [:8]
        )

        agora = timezone.now()
        context["cupons_publicos"] = (
            Cupom.objects
            .filter(
                ativo=True,
                todos_usuarios=True,
                exibir_na_vitrine=True,
            )
            .filter(Q(data_expiracao__isnull=True) | Q(data_expiracao__gt=agora))
            .filter(Q(quantidade_uso__isnull=True) | Q(quantidade_uso__gt=0))
            .select_related("brinquedo", "categoria")
            .order_by("-desconto_percentual", "codigo")[:6]
        )
        context["recompensas_app"] = (
            RecompensaCupom.objects
            .filter(ativo=True, exibir_na_vitrine_site=True)
            .order_by("ordem", "custo_pontos")[:6]
        )

        perfil = getattr(self.request.user, "perfil", None)
        context["cupons_do_cliente"] = (
            perfil.cupons
            .filter(ativo=True)
            .filter(Q(data_expiracao__isnull=True) | Q(data_expiracao__gt=agora))
            .order_by("data_expiracao", "codigo")
            if perfil is not None else Cupom.objects.none()
        )

        return context


class BrinquedosView(View):
    @staticmethod
    def _formatar_decimal_br(valor):
        """Formata Decimal no padrão 1.234,56, sem depender do locale do SO.

        A regra mora em `core/formatos.py`. Aqui só o caso do vazio, que
        é diferente: numa faixa de preço, "" some da tela e "0,00" afirma
        que existe um brinquedo de graça.
        """
        if valor is None:
            return ""
        from .formatos import dinheiro

        return dinheiro(valor)

    @staticmethod
    def _decimal_html(valor):
        """Valor decimal estável para atributos numéricos do HTML."""
        if valor is None:
            return "0.00"
        return f"{Decimal(valor).quantize(Decimal('0.01')):.2f}"

    @staticmethod
    def _build_catalog_metadata():
        catalogo_ativo = Brinquedos.objects.filter(ativo=True)
        loja_valida = Q(
            exibir_na_loja=True,
            valor_brinquedo__isnull=False,
            valor_brinquedo__gt=0,
        )

        categorias = list(
            CategoriasBrinquedos.objects
            .filter(ativo=True)
            .values("id", "nome_categoria")
            .annotate(
                total_brinquedos=Count(
                    "brinquedos",
                    filter=Q(brinquedos__ativo=True),
                    distinct=True,
                )
            )
            .filter(total_brinquedos__gt=0)
            .order_by("nome_categoria")
        )
        voltagens = list(
            catalogo_ativo
            .exclude(voltz__isnull=True)
            .exclude(voltz="")
            .values_list("voltz", flat=True)
            .distinct()
            .order_by("voltz")
        )
        totais = catalogo_ativo.aggregate(
            total_catalogo=Count("id"),
            total_loja=Count("id", filter=loja_valida),
            menor_preco_loja=Min("valor_brinquedo", filter=loja_valida),
            maior_preco_loja=Max("valor_brinquedo", filter=loja_valida),
        )

        return {
            "categorias": categorias,
            "voltagens": voltagens,
            "total_categorias": len(categorias),
            **totais,
        }

    def get(self, request):
        busca = request.GET.get("q", "").strip()[:120]
        categoria = request.GET.get("categoria", "").strip()
        voltagem = request.GET.get("voltagem", "").strip()[:20]
        disponibilidade = request.GET.get("disponibilidade", "todos").strip()
        ordenar = request.GET.get("ordenar", "novidades").strip()
        preco_min_input = request.GET.get("preco_min", "").strip()[:24]
        preco_max_input = request.GET.get("preco_max", "").strip()[:24]

        def converter_preco_filtro(valor):
            if not valor:
                return None

            texto = valor.replace("R$", "").replace(" ", "")
            if "," in texto:
                texto = texto.replace(".", "").replace(",", ".")

            try:
                numero = Decimal(texto)
                if (
                        not numero.is_finite()
                        or numero < 0
                        or numero > Decimal("99999999.99")
                ):
                    return None
            except (InvalidOperation, ValueError, TypeError):
                return None

            return numero

        preco_min = converter_preco_filtro(preco_min_input)
        preco_max = converter_preco_filtro(preco_max_input)

        if preco_min is None:
            preco_min_input = ""
        else:
            preco_min_input = self._formatar_decimal_br(preco_min)
        if preco_max is None:
            preco_max_input = ""
        else:
            preco_max_input = self._formatar_decimal_br(preco_max)

        if preco_min is not None and preco_max is not None and preco_min > preco_max:
            preco_min, preco_max = preco_max, preco_min
            preco_min_input = self._formatar_decimal_br(preco_min)
            preco_max_input = self._formatar_decimal_br(preco_max)

        ordens_validas = {
            "novidades",
            "az",
            "za",
            "melhor-avaliados",
            "menor-preco",
            "maior-preco",
            "custo-beneficio",
        }
        if ordenar not in ordens_validas:
            ordenar = "novidades"

        disponibilidades_validas = {"todos", "loja", "orcamento"}
        if disponibilidade not in disponibilidades_validas:
            disponibilidade = "todos"

        if not categoria.isdigit():
            categoria = ""

        ordens_por_valor = {"menor-preco", "maior-preco", "custo-beneficio"}
        filtro_por_valor = (
                preco_min is not None
                or preco_max is not None
                or ordenar in ordens_por_valor
        )

        # Preço e custo-benefício só existem para produtos realmente vendáveis.
        # Se o usuário usa qualquer filtro monetário, a disponibilidade de loja
        # é aplicada automaticamente e refletida de volta na interface.
        if filtro_por_valor:
            disponibilidade = "loja"

        metadata = get_cached_catalog_metadata(self._build_catalog_metadata)
        categorias = metadata["categorias"]
        voltagens = metadata["voltagens"]

        pagina = (request.GET.get("page") or "1").strip()[:12]
        filtros = {
            "busca": busca,
            "categoria": categoria,
            "voltagem": voltagem,
            "disponibilidade": disponibilidade,
            "ordenar": ordenar,
            "preco_min": preco_min,
            "preco_max": preco_max,
            "filtro_por_valor": filtro_por_valor,
            "pagina": pagina,
        }

        # A busca livre, a faixa de preço e um valor de categoria ou
        # voltagem que não existe são entradas sem limite: cada valor novo
        # ocuparia uma vaga do cache (o LocMemCache guarda 300 chaves e
        # descarta um terço quando enche -- a home junto). Essas
        # combinações continuam sendo montadas na hora; todas as outras
        # (categoria e voltagem conhecidas, disponibilidade, ordem, página)
        # saem do cache, iguais para todo visitante.
        valor_livre = (
            busca
            or preco_min is not None
            or preco_max is not None
            or (categoria and categoria not in {str(c["id"]) for c in categorias})
            or (voltagem and voltagem.lower() not in {str(v).lower() for v in voltagens})
        )
        if valor_livre:
            dados = self._montar_pagina(**filtros)
        else:
            dados = get_cached_catalog_page(
                "brinquedos",
                (categoria, voltagem, disponibilidade, ordenar, pagina),
                lambda: self._montar_pagina(**filtros),
            )
        page_obj = pagina_de_cache(dados["pagina"])
        total_encontrados = dados["pagina"]["total"]

        # O que ESTE visitante marcou: uma consulta, e nenhuma para quem
        # nunca marcou nada (sem conta e sem o cookie do aparelho).
        marcas = _marcas_do_visitante(request, "brinquedo")
        marcados_curtida = marcas["curtida"]
        marcados_desejo = marcas["desejo"]

        query_params = request.GET.copy()
        query_params.pop("page", None)

        menor_preco_loja = metadata.get("menor_preco_loja")
        maior_preco_loja = metadata.get("maior_preco_loja")
        faixa_preco_disponivel = (
            menor_preco_loja is not None and maior_preco_loja is not None
        )
        preco_min_range = preco_min if preco_min is not None else menor_preco_loja
        preco_max_range = preco_max if preco_max is not None else maior_preco_loja

        context = {
            "brinquedos": page_obj,
            "page_obj": page_obj,
            "ordenar": ordenar,
            "busca": busca,
            "categorias": categorias,
            "categoria_ativa": categoria,
            "voltagens": voltagens,
            "voltagem_ativa": voltagem,
            "disponibilidade": disponibilidade,
            "preco_min": preco_min_input,
            "preco_max": preco_max_input,
            "faixa_preco_disponivel": faixa_preco_disponivel,
            "menor_preco_loja": self._decimal_html(menor_preco_loja),
            "maior_preco_loja": self._decimal_html(maior_preco_loja),
            "menor_preco_loja_br": self._formatar_decimal_br(menor_preco_loja),
            "maior_preco_loja_br": self._formatar_decimal_br(maior_preco_loja),
            "preco_min_range": self._decimal_html(preco_min_range),
            "preco_max_range": self._decimal_html(preco_max_range),
            "preco_min_range_br": self._formatar_decimal_br(preco_min_range),
            "preco_max_range_br": self._formatar_decimal_br(preco_max_range),
            "filtro_valor_ativo": filtro_por_valor,
            "total_encontrados": total_encontrados,
            "total_catalogo": metadata["total_catalogo"],
            "total_loja": metadata["total_loja"],
            "total_categorias": metadata["total_categorias"],
            "querystring": query_params.urlencode(),
            "fav_curtidos": marcados_curtida,
            "fav_desejados": marcados_desejo,
        }

        resposta = render(request, "brinquedos.html", context)
        return servico_favoritos.aplicar_cookie(request, resposta)

    @staticmethod
    def _montar_pagina(busca, categoria, voltagem, disponibilidade, ordenar,
                       preco_min, preco_max, filtro_por_valor, pagina):
        """Uma página da lista, como todo visitante a vê (vai para o cache).

        Os parâmetros já passaram pela lista branca de `get`.
        """
        # Só as categorias: o cartão mostra até três delas. As tags não
        # aparecem no cartão, e o prefetch delas era uma consulta a mais
        # em cada página montada.
        brinquedos_list = (
            Brinquedos.objects.filter(ativo=True)
            .prefetch_related("categorias_brinquedos")
        )

        if busca:
            brinquedos_list = brinquedos_list.filter(
                Q(nome_brinquedo__icontains=busca)
                | Q(descricao__icontains=busca)
                | Q(categorias_brinquedos__nome_categoria__icontains=busca)
            ).distinct()

        if categoria:
            brinquedos_list = brinquedos_list.filter(
                categorias_brinquedos__id=int(categoria)
            ).distinct()

        if voltagem:
            brinquedos_list = brinquedos_list.filter(voltz__iexact=voltagem)

        if filtro_por_valor:
            brinquedos_list = brinquedos_list.filter(
                exibir_na_loja=True,
                valor_brinquedo__isnull=False,
                valor_brinquedo__gt=0,
            )
        elif disponibilidade == "loja":
            brinquedos_list = brinquedos_list.filter(
                exibir_na_loja=True,
                valor_brinquedo__isnull=False,
                valor_brinquedo__gt=0,
            )
        elif disponibilidade == "orcamento":
            brinquedos_list = brinquedos_list.filter(
                Q(exibir_na_loja=False)
                | Q(valor_brinquedo__isnull=True)
                | Q(valor_brinquedo__lte=0)
            )

        if preco_min is not None:
            brinquedos_list = brinquedos_list.filter(
                valor_brinquedo__gte=preco_min
            )

        if preco_max is not None:
            brinquedos_list = brinquedos_list.filter(
                valor_brinquedo__lte=preco_max
            )

        if ordenar == "az":
            brinquedos_list = brinquedos_list.order_by("nome_brinquedo", "id")
        elif ordenar == "za":
            brinquedos_list = brinquedos_list.order_by("-nome_brinquedo", "-id")
        elif ordenar == "melhor-avaliados":
            brinquedos_list = brinquedos_list.order_by(
                "-avaliacao",
                "nome_brinquedo",
            )
        elif ordenar == "menor-preco":
            brinquedos_list = brinquedos_list.order_by(
                "valor_brinquedo",
                "nome_brinquedo",
            )
        elif ordenar == "maior-preco":
            brinquedos_list = brinquedos_list.order_by(
                "-valor_brinquedo",
                "nome_brinquedo",
            )
        elif ordenar == "custo-beneficio":
            score_valido = ExpressionWrapper(
                Cast(F("avaliacao"), FloatField())
                / Cast(F("valor_brinquedo"), FloatField()),
                output_field=FloatField(),
            )
            brinquedos_list = brinquedos_list.annotate(
                score=Case(
                    When(
                        exibir_na_loja=True,
                        valor_brinquedo__gt=0,
                        then=score_valido,
                    ),
                    default=Value(-1.0),
                    output_field=FloatField(),
                )
            ).order_by("-score", "nome_brinquedo")
        else:
            brinquedos_list = brinquedos_list.order_by("-criacao", "-id")

        paginator = Paginator(brinquedos_list, 12)
        # `Paginator.count` já executa e memoriza o COUNT. Havia outro
        # `.count()` imediatamente antes, duplicando a viagem ao Supabase
        # em cada abertura do catálogo.
        page_obj = paginator.get_page(pagina)

        # A lista vira list() para o total de curtidas colado em cada item
        # sobreviver: o queryset da página seria consultado de novo no
        # template e os atributos se perderiam pelo caminho.
        page_obj.object_list = list(page_obj.object_list)
        totais_curtidas = servico_favoritos.contagem_curtidas(
            page_obj.object_list,
        )
        for item in page_obj.object_list:
            item.total_curtidas = totais_curtidas.get(item.pk, 0)
        # o kit eletrônico (LEIA-ME 107): a linha "7 itens: ..." do card
        kits_eletronicos.preparar_cards(page_obj.object_list)

        return {
            "pagina": dados_da_pagina(page_obj),
            # Página que não é número ou está fora do intervalo cai na
            # primeira ou na última: serve, mas não ganha uma vaga no cache
            # para cada número que um robô inventar.
            "_descartavel": str(page_obj.number) != pagina,
        }


class LojaView(View):
    """
    Loja: reúne num catálogo só tudo que já está pronto pra vender --
    todas as peças de reposição, todas as promoções e todos os combos
    entram automaticamente. Brinquedos "normais" NÃO entram por padrão
    (Brinquedos.exibir_na_loja é False por padrão) -- só aparecem aqui
    os que foram marcados explicitamente no admin.

    OS CARTÕES SAEM DO CACHE DO CATÁLOGO. Eram treze consultas por visita
    (os produtos, as fotos, os brinquedos de cada combo, as curtidas -- e
    os brinquedos e as peças lidos DE NOVO só para contar as curtidas); com
    o Supabase pela rede, ~2,8 s no ar (LEIA-ME-V10, seção 63). Agora a
    lista é montada uma vez por versão do catálogo, e só o que é do
    visitante -- o que ele guardou na lista de desejos -- é resolvido aqui:
    numa consulta para quem pode ter guardado algo, e em nenhuma para o
    visitante novo (que também deixa de ganhar o cookie do aparelho só por
    abrir a loja: a chave nasce na primeira marcação, como no resto do site).
    """
    template_name = 'loja.html'

    #: Os tipos de cartão que têm curtida e lista de desejos (combo e
    #: promoção são arranjos de venda, não produtos que alguém guarda).
    TIPOS_COM_FAVORITO = ('brinquedo', 'peca')

    @staticmethod
    def _montar():
        """Os cartões da loja como todo visitante os vê (vai para o cache)."""
        from .fotos import foto_disponivel, url_da_imagem

        itens = []

        # As máquinas vêm na frente; depois combos, promoções e peças. O kit
        # eletrônico é um produto (LEIA-ME seção 107): vem com as máquinas,
        # no mesmo cartão, com o selo "Kit eletrônico" e a lista curta.
        brinquedos_na_loja = kits_eletronicos.preparar_cards(list(
            Brinquedos.objects
            .filter(ativo=True, exibir_na_loja=True)
            .select_related('maquina')
        ))
        for brinquedo in brinquedos_na_loja:
            item = {
                'id': brinquedo.id,
                'tipo': 'brinquedo',
                'tipo_label': 'Kit eletrônico' if brinquedo.eh_kit else 'Brinquedo',
                'titulo': brinquedo.nome_brinquedo,
                'imagem': url_da_imagem(brinquedo.imagem_brinquedo) or None,
                # só o que está à venda tem preço (o kit sem preço é "sob consulta")
                'preco': brinquedo.valor_brinquedo if brinquedo.disponivel_na_loja else None,
                'sem_juros': brinquedo.sem_juros_no_cartao,
                'url': reverse('brinquedo_detalhe', args=[brinquedo.id]),
            }
            if brinquedo.eh_kit:
                item['kit'] = True
                item['resumo'] = brinquedo.resumo_do_kit
                item['maquina'] = brinquedo.maquina.nome_brinquedo if brinquedo.maquina_id else ''
            itens.append(item)

        # O cartão do combo não lista os brinquedos dele: sem prefetch. Só o
        # combo cuja foto ainda não voltou (a que só o Cloudinary tinha, seção
        # 133) busca os brinquedos -- numa consulta, para todos -- e mostra o
        # mosaico das capas deles no lugar da foto.
        combos = list(Combos.objects.filter(ativo=True))
        sem_foto = [combo for combo in combos if not combo.tem_foto_propria]
        if sem_foto:
            from django.db.models import Prefetch, prefetch_related_objects

            prefetch_related_objects(sem_foto, Prefetch(
                'brinquedos', queryset=Brinquedos.objects.only('id', 'nome_brinquedo', 'imagem_brinquedo')))
        for combo in combos:
            mosaico = [url_da_imagem(b.imagem_brinquedo) for b in combo.fotos_do_mosaico] if combo in sem_foto else []
            itens.append({
                'id': combo.id,
                'tipo': 'combo',
                'tipo_label': 'Combo',
                'titulo': combo.descricao,
                'imagem': None if combo in sem_foto else (url_da_imagem(combo.imagem_combo) or None),
                'mosaico': [url for url in mosaico if url],
                'preco': combo.valor_combo,
                'sem_juros': combo.sem_juros_no_cartao,
                'url': reverse('combo', args=[combo.id]),
            })

        promocoes = (
            Promocoes.objects
            .vigentes()
            .select_related('brinquedos')
            .prefetch_related('brinquedos_extras')
        )
        for promo in promocoes:
            itens.append({
                'id': promo.id,
                'tipo': 'promocao',
                'tipo_label': 'Promoção',
                'titulo': promo.descricao,
                'imagem': (
                    url_da_imagem(promo.imagem_promocao)
                    or (url_da_imagem(promo.brinquedos.imagem_brinquedo) if promo.brinquedos else None)
                    or None
                ),
                'preco': promo.preco_promocao,
                'sem_juros': promo.sem_juros_no_cartao,
                # com vários brinquedos, o "de" é a soma do conjunto
                'preco_original': promo.preco_tabela,
                'condicao': (promo.condicoes_extras or [""])[0],
                'url': reverse('promocao', args=[promo.id]),
            })

        pecas = list(
            PecasReposicao.da_vitrine()
            .prefetch_related('imagem_peca_reposicao')
        )
        for peca in pecas:
            imagem_obj = peca.imagem_principal
            itens.append({
                'id': peca.id,
                'tipo': 'peca',
                'tipo_label': 'Peça de Reposição',
                'titulo': peca.nome,
                # a foto que não sai de lugar nenhum (seção 133) vira o cartão desenhado, não o quadro
                'imagem': (url_da_imagem(imagem_obj.imagem) or None) if imagem_obj and foto_disponivel(imagem_obj.imagem) else None,
                'preco': peca.preco_venda,
                'sem_juros': peca.sem_juros_no_cartao,
                'url': reverse('reposicao_detalhe', args=[peca.id]),
            })

        # As curtidas dos cards, uma consulta por tipo, sobre os objetos
        # que já vieram -- antes cada tipo era lido de novo só para isso.
        totais = {
            'brinquedo': servico_favoritos.contagem_curtidas(brinquedos_na_loja),
            'peca': servico_favoritos.contagem_curtidas(pecas),
        }
        for item in itens:
            if item['tipo'] in totais:
                item['fav_produto'] = item['tipo']
                item['fav_curtidas'] = totais[item['tipo']].get(item['id'], 0)

        contagem_por_tipo = {
            'peca': sum(1 for i in itens if i['tipo'] == 'peca'),
            'promocao': sum(1 for i in itens if i['tipo'] == 'promocao'),
            'combo': sum(1 for i in itens if i['tipo'] == 'combo'),
            'brinquedo': sum(1 for i in itens if i['tipo'] == 'brinquedo'),
        }
        return {'itens': itens, 'contagem_por_tipo': contagem_por_tipo}

    @staticmethod
    def _desejados(request):
        """O que este visitante guardou: {'brinquedo': {ids}, 'peca': {ids}}, numa consulta só.

        Visitante novo (sem conta e sem o cookie do aparelho) não guardou
        nada: nenhuma consulta, e nenhuma chave de aparelho criada.
        """
        desejados = {'brinquedo': set(), 'peca': set()}
        if not _visitante_identificado(request):
            return desejados
        return servico_favoritos.ids_marcados(request, 'desejo')

    def get(self, request):
        dados = get_cached_catalog_page("loja", (), self._montar)
        desejados = self._desejados(request)

        itens = []
        for item in dados['itens']:
            item = dict(item)
            if item['tipo'] in self.TIPOS_COM_FAVORITO:
                item['fav_desejado'] = item['id'] in desejados[item['tipo']]
            itens.append(item)

        context = {
            'itens_loja': itens,
            'total_itens': len(itens),
            'contagem_por_tipo': dados['contagem_por_tipo'],
        }

        resposta = render(request, self.template_name, context)
        return servico_favoritos.aplicar_cookie(request, resposta)


class ComboInfoView(View):
    """A página do combo: igual para todo visitante, então sai do cache do catálogo.

    Eram cinco consultas por visita -- o combo, os brinquedos dele duas
    vezes (a conta da economia e a lista da página) e o contador de
    cliques em duas (`get_or_create` + `update`). Agora o combo vem com os
    brinquedos e as contas prontas, uma vez por versão do catálogo, e o
    clique é um UPDATE só, fora da requisição (core/cliques.py).
    """

    @staticmethod
    def _montar(pk):
        combo = get_object_or_404(Combos.objects.prefetch_related("brinquedos"), id=pk)

        # ===== CÁLCULOS =====
        total_original = sum(
            Decimal(b.valor_brinquedo) for b in combo.brinquedos.all()
        )

        valor_combo = Decimal(combo.valor_combo)
        economia = total_original - valor_combo
        porcentagem = (economia / total_original * Decimal(100)) if total_original else Decimal(0)

        combo.total_original = total_original
        combo.economia = economia
        combo.porcentagem = porcentagem
        return {"combo": combo}

    def get(self, request, pk):
        combo = get_cached_catalog_page("combo", (pk,), lambda: self._montar(pk))["combo"]

        # REGISTRA O CLICK (por visita, fora do cache)
        _registrar_clique(
            ComboClick,
            {"combo_clicado_id": combo.pk},
            descricao_combo=combo.descricao,
            valor_combo=combo.valor_combo,
        )

        return render(request, 'combo_info.html', {'combo': combo})


class PromocaoInfoView(View):
    """A página da promoção, do cache do catálogo (a promoção já com o brinquedo dela)."""

    @staticmethod
    def _montar(pk):
        return {"promocao": get_object_or_404(
            Promocoes.objects.select_related("brinquedos").prefetch_related("brinquedos_extras"), pk=pk,
        )}

    def get(self, request, pk):
        promocao = get_cached_catalog_page("promocao", (pk,), lambda: self._montar(pk))["promocao"]

        # REGISTRA O CLICK (por visita, fora do cache)
        _registrar_clique(
            PromocaoClick,
            {"promocao_id": promocao.pk},
            descricao_promocao=promocao.descricao,
            preco_promocao=promocao.preco_promocao,
        )

        from .paginas_tema import link_whatsapp

        nomes = " + ".join(b.nome_brinquedo for b in promocao.todos_brinquedos)
        return render(request, 'promocao_info.html', {
            'promocao': promocao,
            'whatsapp_url': link_whatsapp(
                f"Olá! Quero a promoção \"{promocao.descricao}\" ({nomes}). "
                f"{request.build_absolute_uri(reverse('promocao', args=[promocao.pk]))}"
            ),
        })


class EstabelecimentoInfoView(View):
    def get(self, request, pk):
        estabelecimento = get_object_or_404(Estabelecimentos, pk=pk)

        # A–Z É O PADRÃO, e não "a ordem que o banco devolver".
        #
        # A tela sempre MOSTROU o chip A–Z aceso, mas quem ordenava era o
        # JavaScript, depois da página pronta. Sem ele -- ou antes de ele
        # rodar -- a lista vinha na ordem de inserção com o chip dizendo
        # que estava em ordem alfabética. Agora o servidor entrega o que
        # o chip promete, e o JavaScript só antecipa a troca seguinte.
        ORDENS = {
            "az": ("nome_brinquedo",),
            "za": ("-nome_brinquedo",),
            "avaliacao": ("-avaliacao", "nome_brinquedo"),
            "custo": ("valor_brinquedo", "nome_brinquedo"),
        }

        order = request.GET.get("order", "")
        if order not in ORDENS:
            order = "az"

        brinquedos = estabelecimento.brinquedos.all().order_by(*ORDENS[order])

        return render(request, "estabelecimento_info.html", {
            "estabelecimento": estabelecimento,
            "brinquedos": brinquedos,
            "order": order
        })


class SobreView(View):

    def get(self, request):
        context = {
            'brinquedos': Brinquedos.objects.all()
        }
        return render(request, 'home_inner.html', context)


class EventosView(View):
    """UMA CONSULTA POR CONJUNTO, E NÃO DUAS POR EVENTO.

    A tela mostra, de cada evento, as fotos e os brinquedos usados. Sem
    `prefetch_related` isso era uma ida ao banco para as fotos e outra
    para os brinquedos EM CADA evento -- com trinta eventos publicados,
    sessenta e uma consultas para desenhar uma página. Não dava erro:
    só ficava mais lenta a cada evento cadastrado, que é o jeito mais
    silencioso de uma tela apodrecer.
    """

    def get(self, request):
        # Igual para todo visitante: sai do cache do catálogo (a versão muda
        # quando um evento, uma foto dele ou os brinquedos dele mudam).
        dados = get_cached_catalog_page("eventos", (), lambda: {
            "eventos": list(Eventos.objects.prefetch_related("imagens_evento", "brinquedos")),
        })
        return render(request, "eventos.html", {"eventos": dados["eventos"]})


class ProjetosView(View):
    """Mesma história: a galeria de cada projeto vem junto, de uma vez."""

    def get(self, request):
        # Do cache do catálogo, como os eventos (projeto, fotos e 3D estão nos signals).
        # Com projeto em 3D escolhido pela equipe, a página é deles; sem nenhum, a galeria de fotos.
        def montar():
            em_3d = projetos_no_site.cartoes()
            return {"projetos_3d": em_3d, "projetos": [] if em_3d else list(
                Projetos.objects.select_related(
                    "brinquedo_projetado",
                ).prefetch_related(
                    "brinquedo_projetado__imagens_brinquedo_projeto",
                    *prefetch_do_3d_dos_projetos(),
                )
            )}

        dados = get_cached_catalog_page("projetos", (), montar)
        return render(request, "projetos.html", {"projetos": dados["projetos"], "projetos_3d": dados["projetos_3d"]})


from django.views.generic import ListView, CreateView, UpdateView, DeleteView
from django.urls import reverse_lazy
from .models import Combos

from django.core.cache import cache
import time


# A TELA DE LOGIN DO /adm NÃO EXISTE MAIS.
#
# Havia aqui uma `AdminLoginView`, com contagem de tentativas e bloqueio
# por IP, para a porta do painel /adm. Essa porta foi fechada quando a
# gestão do site passou a morar dentro do aplicativo: a rota `adm/login/`
# hoje só redireciona para o login do painel interno, a view não estava
# ligada a URL nenhuma, e o template que ela pedia (`admin_login.html`)
# nem resolvia -- ele mora em `gestao/`. Chamá-la daria
# TemplateDoesNotExist.
#
# Quem cuida de tentativa e bloqueio agora é o login do painel interno.


class AcessoNegadoView(View):
    def get(self, request):
        # O template mora em gestao/: apontar para a raiz derrubava a
        # página de bloqueio com TemplateDoesNotExist -- quem tentava
        # abrir uma tela restrita levava erro 500 no lugar do aviso.
        return render(request, 'gestao/acesso_negado.html', {
            'bloqueio': True
        })


from . import favoritos as servico_favoritos


class AdminOnlyMixin(View):
    # Views antigas do /adm continuam sendo a implementação dos CRUDs do
    # catálogo. No subdomínio interno, quem decide o acesso é a função
    # atribuída à conta; no site público mantemos a proteção histórica de
    # superusuário até todas as URLs /adm virarem redirecionamentos.
    funcoes_necessarias = ()
    superusuario_necessario = False

    def dispatch(self, request, *args, **kwargs):
        if getattr(request, "is_interno", False):
            from sistema_interno.permissoes import (
                CRIACAO,
                faz_parte_da_equipe,
                tem_funcao,
            )

            # Estas views também atendem o conjunto de URLs interno. Ali
            # não existe a antiga tela pública ``acesso_negado``: visitante
            # e conta de cliente voltam ao login do aplicativo, enquanto um
            # integrante autenticado sem esta função volta ao seu painel.
            if not request.user.is_authenticated:
                return redirect("login_inner")
            if not faz_parte_da_equipe(request.user):
                return redirect("login_inner")
            if self.superusuario_necessario and not request.user.is_superuser:
                return redirect("home_inner")

            funcoes = self.funcoes_necessarias or (CRIACAO,)
            if tem_funcao(request.user, *funcoes):
                return super().dispatch(request, *args, **kwargs)
            return redirect("home_inner")

        if not request.user.is_authenticated:
            return redirect('acesso_negado')

        if not (request.user.is_superuser and request.user.is_staff):
            return redirect('acesso_negado')

        return super().dispatch(request, *args, **kwargs)


class ClienteAdminView(AdminOnlyMixin, View):
    """Quem da carteira de clientes aparece no mapa da página inicial.

    NÃO É UM SEGUNDO CADASTRO. Já foi: havia uma tabela de clientes só
    para o mapa, e o mesmo buffet precisava ser digitado aqui e na aba
    Clientes, sem nada que obrigasse as duas fichas a concordarem. Esta
    tela agora abre o MESMO cadastro da aba Clientes, com as perguntas que
    só interessam à vitrine -- logo, Instagram, e se o alfinete aparece.

    Por isso ela grava pelos mesmos serviços que a aba Clientes
    (`sistema_interno.clientes`): quem cadastra por aqui está sujeito às
    mesmas regras de nome repetido, contato obrigatório e endereço.
    """

    template_name = "gestao/clientes_adm.html"

    def get(self, request):
        clientes = list(
            clientes_svc.com_publicacao_mapa()
            .prefetch_related(
                Prefetch("enderecos", queryset=EnderecoCliente.objects.order_by("id"))
            )
            .order_by("-criacao", "-id")
        )

        fichas = [
            {
                "obj": cliente,
                "endereco": cliente.endereco_principal,
                "no_mapa": cliente.no_mapa,
            }
            for cliente in clientes
        ]

        # Dados do modal via json_script -- mais seguro que interpolar no
        # HTML, e é o mesmo formato que a aba Clientes usa.
        from sistema_interno.views_clientes import ClientesInnerView
        dados = [ClientesInnerView.serializar(cliente) for cliente in clientes]

        return render(request, self.template_name, {
            "fichas": fichas,
            "tipos": Cliente.Tipo.choices,
            "clientes_dados": dados,
            "total_clientes": len(clientes),
            "total_ativos": sum(1 for c in clientes if c.ativo),
            "total_no_mapa": sum(1 for f in fichas if f["no_mapa"]),
            "total_localizados": sum(
                1 for f in fichas if f["endereco"] and f["endereco"].tem_local
            ),
        })

    def post(self, request):
        from django.db import IntegrityError
        acao = request.POST.get("action", "save")
        try:
            if acao == "delete":
                resposta = self._excluir(request)
            elif acao == "recalcular":
                resposta = self._recalcular(request)
            elif acao == "save":
                resposta = self._salvar(request)
            else:
                return JsonResponse({"status": "erro", "msg": "Ação inválida."}, status=400)
        except IntegrityError:
            if request.headers.get("X-Requested-With") == "XMLHttpRequest":
                return JsonResponse({"status": "erro", "msg": "E-mail, CNPJ ou endereço já cadastrado. Confira o registro existente."}, status=409)
            messages.error(request, "E-mail, CNPJ ou endereço já cadastrado.")
            return redirect("clientes_admin")
        if request.headers.get("X-Requested-With") == "XMLHttpRequest":
            recados = list(messages.get_messages(request))
            erros = [str(m) for m in recados if m.level >= messages.ERROR]
            return JsonResponse({"status": "erro" if erros else "sucesso",
                                 "msg": " ".join(erros or [str(m) for m in recados])},
                                status=400 if erros else 200)
        return resposta

    # ------------------------------------------------------------------
    def _salvar(self, request):
        cliente_id = (request.POST.get("id") or "").strip()
        cliente = get_object_or_404(Cliente, pk=cliente_id) if cliente_id else None

        try:
            with transaction.atomic():
                salvo = clientes_svc.salvar_cliente(request, cliente)
                endereco = clientes_svc.salvar_endereco(request, salvo)
        except ErroDeCadastroCliente as erro:
            messages.error(request, str(erro))
            return redirect("clientes_admin")

        # A busca de coordenada é uma consulta a serviço de fora. Fica FORA
        # da gravação: se o Nominatim estiver lento, o cadastro que a pessoa
        # acabou de digitar já está salvo, e só o alfinete fica pendente.
        if salvo.publicar_no_mapa and not salvo.no_mapa:
            messages.warning(
                request,
                f"“{salvo.nome_cliente}” foi salvo. O ponto no mapa está sendo "
                "procurado pelo endereço e aparece em instantes; se não "
                "aparecer, confira o CEP e a cidade."
            )
        else:
            messages.success(request, f"“{salvo.nome_cliente}” salvo.")

        return redirect("clientes_admin")

    def _recalcular(self, request):
        cliente = get_object_or_404(Cliente, pk=request.POST.get("id"))
        endereco = cliente.endereco_principal

        if not endereco:
            messages.error(
                request,
                f"“{cliente.nome_cliente}” ainda não tem endereço para localizar."
            )
            return redirect("clientes_admin")

        anterior = (endereco.latitude, endereco.longitude, endereco.precisao)
        endereco.latitude = endereco.longitude = None
        endereco.precisao = ""
        localizado = endereco.localizar()
        if localizado:
            endereco.save(update_fields=["latitude", "longitude", "precisao"])
        else:
            endereco.latitude, endereco.longitude, endereco.precisao = anterior

        if localizado:
            messages.success(
                request,
                f"“{cliente.nome_cliente}”: localização refeita -- "
                f"{endereco.latitude}, {endereco.longitude}."
            )
        else:
            messages.warning(
                request,
                f"“{cliente.nome_cliente}”: não foi possível localizar "
                "automaticamente. Confira o CEP e a cidade."
            )
        return redirect("clientes_admin")

    def _excluir(self, request):
        cliente = get_object_or_404(Cliente, pk=request.POST.get("id"))
        nome = cliente.nome_cliente or "Cliente"

        if request.POST.get("confirmacao_exclusao", "").strip() != f"CONFIRMAR EXCLUSÃO {nome}":
            messages.error(
                request,
                "Exclusão cancelada: o texto de confirmação não corresponde "
                "ao nome do cliente."
            )
            return redirect("clientes_admin")

        # O cadastro é o mesmo do painel: apagar levaria junto o histórico
        # de propostas. Tirar do mapa é o que quase sempre se quer aqui.
        if cliente.orcamentos.exists():
            messages.error(
                request,
                f"“{nome}” tem orçamento no histórico e não pode ser excluído. "
                "Para sumir do site, desmarque “Exibir no mapa”."
            )
            return redirect("clientes_admin")

        cliente.delete()
        messages.success(request, f"Cliente “{nome}” excluído.")
        return redirect("clientes_admin")


from django.db import transaction
from django.db.models import Q
from django.db.models.deletion import ProtectedError
from django.shortcuts import get_object_or_404, redirect, render
from django.views import View

from .models import Brinquedos, Promocoes


class PromocaoAdminView(AdminOnlyMixin, View):
    """
    Única view da administração de promoções.

    GET:
        Exibe, pesquisa e filtra as promoções.

    POST:
        Cria, edita ou exclui conforme o campo "acao" enviado pelo
        formulário da própria página.
    """

    template_name = "gestao/promocoes_adm.html"

    def get_queryset(self):
        queryset = (
            Promocoes.objects
            .select_related("brinquedos")
            .prefetch_related("brinquedos_extras")
            .order_by("-id")
        )

        busca = self.request.GET.get("q", "").strip()
        status = self.request.GET.get("status", "todos").strip().lower()

        if busca:
            queryset = queryset.filter(
                Q(descricao__icontains=busca)
                | Q(brinquedos__nome_brinquedo__icontains=busca)
                | Q(brinquedos_extras__nome_brinquedo__icontains=busca)
            ).distinct()

        if status == "ativas":
            queryset = queryset.filter(ativo=True)
        elif status == "inativas":
            queryset = queryset.filter(ativo=False)

        return queryset

    @staticmethod
    def _brinquedos_para_escolher():
        """O catálogo que a tela mostra em grade para escolher o brinquedo.

        Era um <select> com dezenas de nomes em ordem alfabética: achar o
        brinquedo certo pedia rolar a lista inteira, sem foto e sem preço.
        Agora vai cada um com a foto de capa, o preço de tabela (para a tela
        calcular o desconto) e as categorias (para filtrar por elas).
        """
        brinquedos = (
            Brinquedos.objects
            .prefetch_related("imagens_brinquedo", "categorias_brinquedos")
            .order_by("nome_brinquedo")
        )
        com_promocao = set(
            Promocoes.objects.vigentes().values_list("brinquedos_id", flat=True)
        )
        lista = []
        for brinquedo in brinquedos:
            try:
                foto = brinquedo.imagem_perfil
                foto_url = foto.url if foto else ""
            except Exception:  # noqa: BLE001 -- arquivo sumido não derruba a tela
                foto_url = ""
            lista.append({
                "id": brinquedo.pk,
                "nome": brinquedo.nome_brinquedo or "",
                "preco": f"{brinquedo.valor_brinquedo:.2f}" if brinquedo.valor_brinquedo else "",
                "foto": foto_url,
                "categorias": [
                    c.nome_categoria for c in brinquedo.categorias_brinquedos.all() if c.nome_categoria
                ],
                "em_promocao": brinquedo.pk in com_promocao,
            })
        return lista

    def get(self, request, *args, **kwargs):
        todas = Promocoes.objects.all()
        pagina = Paginator(self.get_queryset(), 24).get_page(request.GET.get("page"))
        query = request.GET.copy()
        query.pop("page", None)
        brinquedos = self._brinquedos_para_escolher()
        categorias = sorted(
            {c for b in brinquedos for c in b["categorias"]},
            key=lambda nome: nome.casefold(),
        )

        context = {
            "promocoes": pagina.object_list,
            "pagina": pagina,
            "query_sem_pagina": query.urlencode(),
            "brinquedos_escolha": brinquedos,
            "categorias_escolha": categorias,
            "busca": request.GET.get("q", "").strip(),
            "status_atual": request.GET.get("status", "todos"),
            "total_promocoes": todas.count(),
            "total_ativas": todas.filter(ativo=True).count(),
            "total_inativas": todas.filter(ativo=False).count(),
        }
        return render(request, self.template_name, context)

    @staticmethod
    def _converter_preco(valor):
        """
        Aceita 10990.00, 10990,00 e 10.990,00.
        O retorno é Decimal, adequado para DecimalField.
        """
        valor = (valor or "").strip().replace("R$", "").replace(" ", "")

        if not valor:
            raise InvalidOperation

        if "," in valor:
            valor = valor.replace(".", "").replace(",", ".")
        elif __import__("re").fullmatch(r"\d{1,3}(\.\d{3})+", valor):
            # "22.990" é vinte e dois mil novecentos e noventa, não 22,99
            valor = valor.replace(".", "")
        elif valor.count(".") > 1:
            partes = valor.split(".")
            valor = "".join(partes[:-1]) + "." + partes[-1]

        preco = Decimal(valor)
        if preco < 0:
            raise InvalidOperation

        return preco.quantize(Decimal("0.01"))

    def post(self, request, *args, **kwargs):
        acao = request.POST.get("acao", "").strip().lower()

        if acao == "excluir":
            return self._excluir(request)

        if acao == "alternar":
            return self._alternar(request)

        if acao not in {"criar", "editar"}:
            messages.error(request, "Ação inválida.")
            return redirect("promocoes_admin")

        return self._salvar(request, acao)

    @transaction.atomic
    def _salvar(self, request, acao):
        promocao_id = request.POST.get("promocao_id")
        descricao = request.POST.get("descricao", "").strip()
        # Um ou mais brinquedos, na ordem em que foram escolhidos: o primeiro
        # é o principal (a foto, o carrinho e a divulgação saem dele).
        brinquedo_ids = []
        for valor in request.POST.getlist("brinquedos"):
            valor = (valor or "").strip()
            if valor.isdigit() and valor not in brinquedo_ids:
                brinquedo_ids.append(valor)
        imagem = request.FILES.get("imagem_promocao")
        ativo = request.POST.get("ativo") == "on"

        if acao == "editar":
            promocao = get_object_or_404(Promocoes, pk=promocao_id)
        else:
            promocao = Promocoes()

        if not descricao:
            messages.error(request, "Informe o título da promoção.")
            return redirect("promocoes_admin")

        if not brinquedo_ids:
            messages.error(request, "Escolha pelo menos um brinquedo para a promoção.")
            return redirect("promocoes_admin")

        escolhidos = Brinquedos.objects.in_bulk(brinquedo_ids)
        if len(escolhidos) != len(brinquedo_ids):
            messages.error(request, "Um dos brinquedos escolhidos não existe mais. Escolha de novo.")
            return redirect("promocoes_admin")
        brinquedo = escolhidos[int(brinquedo_ids[0])]
        extras = [escolhidos[int(i)] for i in brinquedo_ids[1:]]

        # Sem preço: a promoção de brinde ou de condição ("leve 4 pague 3"),
        # que vai para o site com as condições e "Pedir orçamento".
        sem_preco = request.POST.get("sem_preco") == "on"
        condicoes = "\n".join(
            linha.strip() for linha in (request.POST.get("condicoes") or "").splitlines() if linha.strip()
        )[:1500]
        if sem_preco:
            preco = None
            if not condicoes:
                messages.error(request, "Sem preço, escreva a condição da promoção (por exemplo: ganhe um kit de mesinha).")
                return redirect("promocoes_admin")
        else:
            try:
                preco = self._converter_preco(
                    request.POST.get("preco_promocao")
                )
            except (InvalidOperation, TypeError, ValueError):
                messages.error(
                    request,
                    "Informe um preço válido, por exemplo: 10.990,00.",
                )
                return redirect("promocoes_admin")

        preco_de = None
        if (request.POST.get("preco_de") or "").strip():
            try:
                preco_de = self._converter_preco(request.POST.get("preco_de"))
            except (InvalidOperation, TypeError, ValueError):
                messages.error(request, "O preço \"de\" não está certo. Exemplo: 22.990,00.")
                return redirect("promocoes_admin")

        valida_ate = None
        if (request.POST.get("valida_ate") or "").strip():
            try:
                from datetime import date as _Data

                valida_ate = _Data.fromisoformat(request.POST["valida_ate"].strip())
            except ValueError:
                messages.error(request, "A data de validade não está certa.")
                return redirect("promocoes_admin")

        # as vezes sem juros desta promoção (seção 99; até 12x, seção 185): vazio,
        # o padrão (10x); e a chave "Sem acréscimo do cartão"
        from .parcelas_texto import ler_sem_acrescimo, ler_sem_juros

        try:
            sem_juros = ler_sem_juros(request.POST.get("parcelas_sem_juros"))
        except ValueError as erro:
            messages.error(request, str(erro))
            return redirect("promocoes_admin")

        promocao.descricao = descricao
        promocao.preco_promocao = preco
        promocao.preco_de = preco_de
        promocao.parcelas_sem_juros = sem_juros
        promocao.cartao_sem_acrescimo = ler_sem_acrescimo(request.POST.get("cartao_sem_acrescimo"))
        promocao.condicoes = condicoes
        promocao.valida_ate = valida_ate
        promocao.brinquedos = brinquedo
        promocao.ativo = ativo

        arte = request.FILES.get("arte_promocao")
        if arte:
            promocao.arte_promocao = arte
        elif acao == "editar" and request.POST.get("remover_arte") == "on" and promocao.arte_promocao:
            promocao.arte_promocao.delete(save=False)
            promocao.arte_promocao = ""

        if imagem:
            promocao.imagem_promocao = imagem
        elif (
                acao == "editar"
                and request.POST.get("remover_imagem") == "on"
                and promocao.imagem_promocao
        ):
            promocao.imagem_promocao.delete(save=False)
            promocao.imagem_promocao = ""

        promocao.save()
        promocao.brinquedos_extras.set(extras)

        if acao == "criar":
            messages.success(request, "Promoção criada com sucesso.")
        else:
            messages.success(request, "Promoção atualizada com sucesso.")

        return redirect("promocoes_admin")

    def _alternar(self, request):
        """Liga/desliga a promoção no próprio cartão, sem abrir o editor."""
        promocao = get_object_or_404(Promocoes, pk=request.POST.get("promocao_id"))
        promocao.ativo = not promocao.ativo
        promocao.save()
        if request.headers.get("x-requested-with") == "XMLHttpRequest":
            return JsonResponse({"ok": True, "ativo": promocao.ativo})
        messages.success(
            request,
            "Promoção ativada: já aparece no site." if promocao.ativo
            else "Promoção desativada: saiu do site.",
        )
        return redirect("promocoes_admin")

    @transaction.atomic
    def _excluir(self, request):
        promocao_id = request.POST.get("promocao_id")
        promocao = get_object_or_404(Promocoes, pk=promocao_id)

        if request.POST.get("confirmacao", "").strip().upper() != "EXCLUIR":
            messages.error(request, "Digite EXCLUIR para confirmar.")
            return redirect("promocoes_admin")

        try:
            promocao.delete()
        except ProtectedError:
            messages.error(
                request,
                "Esta promoção possui registros vinculados e não pode "
                "ser excluída.",
            )
        else:
            messages.success(request, "Promoção excluída com sucesso.")

        return redirect("promocoes_admin")


class CupomAdminView(AdminOnlyMixin, View):
    template_name = "gestao/cupons_adm.html"

    def get(self, request):
        busca = request.GET.get("q", "").strip()
        cupons = (
            Cupom.objects
            .select_related("brinquedo", "categoria")
            .prefetch_related("cliente__user")
            .order_by("-ativo", "codigo")
        )
        if busca:
            cupons = cupons.filter(codigo__icontains=busca)
        pagina = Paginator(cupons, 24).get_page(request.GET.get("page"))
        query = request.GET.copy()
        query.pop("page", None)

        # Os três números do topo. A tela sempre os desenhou; a view nunca
        # os mandou, e o resultado eram três caixas de resumo vazias --
        # exatamente a informação que a pessoa vem buscar ao abrir a tela.
        # A contagem é do cadastro inteiro, e não do filtro: "quantos
        # cupons existem" não muda porque alguém digitou uma busca.
        total_cupons = Cupom.objects.count()
        total_ativos = Cupom.objects.filter(ativo=True).count()

        return render(request, self.template_name, {
            "cupons": pagina.object_list,
            "pagina": pagina,
            "query_sem_pagina": query.urlencode(),
            "busca": busca,
            "total_cupons": total_cupons,
            "total_ativos": total_ativos,
            "total_inativos": total_cupons - total_ativos,
            "brinquedos": Brinquedos.objects.filter(ativo=True).order_by("nome_brinquedo"),
            "categorias": CategoriasBrinquedos.objects.filter(ativo=True).order_by("nome_categoria"),
            "clientes": ClientePerfil.objects.select_related("user").order_by("user__username"),
        })

    @transaction.atomic
    def post(self, request):
        acao = request.POST.get("acao", "salvar")
        cupom_id = request.POST.get("cupom_id")

        if acao == "excluir":
            cupom = get_object_or_404(Cupom, pk=cupom_id)
            cupom.delete()
            messages.success(request, "Cupom excluído com sucesso.")
            return redirect("cupons_admin")

        cupom = get_object_or_404(Cupom, pk=cupom_id) if cupom_id else Cupom()
        codigo = request.POST.get("codigo", "").strip().upper()
        try:
            desconto = Decimal(request.POST.get("desconto_percentual", ""))
            quantidade = int(request.POST.get("quantidade_uso", "1"))
        except (InvalidOperation, TypeError, ValueError):
            messages.error(request, "Informe desconto e quantidade válidos.")
            return redirect("cupons_admin")

        if not codigo or len(codigo) > 12:
            messages.error(request, "O código deve ter entre 1 e 12 caracteres.")
            return redirect("cupons_admin")
        if not Decimal("0") < desconto <= Decimal("100"):
            messages.error(request, "O desconto deve ser maior que 0 e no máximo 100%.")
            return redirect("cupons_admin")
        if quantidade < 1:
            messages.error(request, "A quantidade de usos deve ser pelo menos 1.")
            return redirect("cupons_admin")
        if Cupom.objects.filter(codigo__iexact=codigo).exclude(pk=cupom.pk).exists():
            messages.error(request, "Já existe um cupom com esse código.")
            return redirect("cupons_admin")

        cupom.codigo = codigo
        cupom.desconto_percentual = desconto
        cupom.quantidade_uso = quantidade
        cupom.ativo = request.POST.get("ativo") == "on"
        cupom.exibir_na_vitrine = request.POST.get("exibir_na_vitrine") == "on"
        clientes_ids = request.POST.getlist("clientes")
        # Cupom pessoal nunca vira promoção pública por engano.
        if clientes_ids:
            cupom.todos_usuarios = False
            cupom.exibir_na_vitrine = False
        else:
            cupom.todos_usuarios = True
        cupom.brinquedo_id = request.POST.get("brinquedo") or None
        cupom.categoria_id = request.POST.get("categoria") or None
        cupom.save()
        cupom.cliente.set(clientes_ids)
        messages.success(request, "Cupom atualizado." if cupom_id else "Cupom criado com sucesso.")
        return redirect("cupons_admin")


from django.db import transaction
from django.db.models import Count, Q
from django.db.models.deletion import ProtectedError
from django.http import JsonResponse
from django.shortcuts import get_object_or_404, render
from django.views import View

from .models import BrinquedosProjeto, ImagemProjetoBrinquedo, Projetos


class ProjetoAdminView(AdminOnlyMixin, View):
    """
    Única view administrativa dos projetos.

    GET:
        Exibe e pesquisa os projetos.

    POST:
        Cria, edita ou exclui conforme o campo "acao".
    """

    template_name = "gestao/projetos_adm.html"
    maximo_imagens = 5
    tamanho_maximo_imagem = 8 * 1024 * 1024
    tipos_imagem_permitidos = {
        "image/jpeg",
        "image/png",
        "image/webp",
    }

    def get_queryset(self):
        queryset = (
            Projetos.objects
            .select_related("brinquedo_projetado")
            .annotate(
                total_imagens=Count(
                    "brinquedo_projetado__imagens_brinquedo_projeto",
                    distinct=True,
                )
            )
            .prefetch_related(
                "brinquedo_projetado__imagens_brinquedo_projeto"
            )
            .order_by("-id")
        )

        busca = self.request.GET.get("q", "").strip()
        if busca:
            queryset = queryset.filter(
                Q(titulo__icontains=busca)
                | Q(descricao__icontains=busca)
                | Q(
                    brinquedo_projetado__nome_brinquedo_projeto__icontains=busca
                )
            ).distinct()

        return queryset

    def get(self, request, *args, **kwargs):
        projetos = list(self.get_queryset())
        todos = Projetos.objects.all()

        projetos_com_imagem = (
            todos
            .filter(
                brinquedo_projetado__imagens_brinquedo_projeto__isnull=False
            )
            .distinct()
            .count()
        )

        projetos_json = []
        for projeto in projetos:
            brinquedo = projeto.brinquedo_projetado
            imagens = (
                list(brinquedo.imagens_brinquedo_projeto.all())
                if brinquedo
                else []
            )

            projetos_json.append({
                "id": projeto.id,
                "titulo": projeto.titulo or "",
                "descricao": projeto.descricao or "",
                "nome_brinquedo": (
                    brinquedo.nome_brinquedo_projeto or ""
                    if brinquedo
                    else ""
                ),
                "descricao_brinquedo": (
                    brinquedo.descricao or ""
                    if brinquedo
                    else ""
                ),
                "imagens": [
                    {
                        "id": imagem.id,
                        "url": imagem.imagem.url,
                    }
                    for imagem in imagens
                    if imagem.imagem
                ],
            })

        context = {
            "projetos": projetos,
            "projetos_json": projetos_json,
            "busca": request.GET.get("q", "").strip(),
            "total_projetos": todos.count(),
            "total_com_imagem": projetos_com_imagem,
            "total_imagens": ImagemProjetoBrinquedo.objects.count(),
            "maximo_imagens": self.maximo_imagens,
        }
        return render(request, self.template_name, context)

    def post(self, request, *args, **kwargs):
        acao = request.POST.get("acao", "").strip().lower()

        if acao == "excluir":
            return self._excluir(request)

        if acao not in {"criar", "editar"}:
            return self._erro("Ação inválida.")

        return self._salvar(request, acao)

    @staticmethod
    def _erro(mensagem, status=400):
        return JsonResponse(
            {"success": False, "error": mensagem},
            status=status,
        )

    def _validar_imagens(self, imagens):
        for imagem in imagens:
            if imagem.size > self.tamanho_maximo_imagem:
                return (
                    f'A imagem "{imagem.name}" excede o limite de 8 MB.'
                )

            if imagem.content_type not in self.tipos_imagem_permitidos:
                return (
                    f'O arquivo "{imagem.name}" não é uma imagem '
                    "JPG, PNG ou WEBP válida."
                )

        return None

    @transaction.atomic
    def _salvar(self, request, acao):
        projeto_id = request.POST.get("projeto_id")
        titulo = request.POST.get("titulo", "").strip()
        descricao = request.POST.get("descricao", "").strip()
        nome_brinquedo = request.POST.get("nome_brinquedo", "").strip()
        descricao_brinquedo = request.POST.get(
            "descricao_brinquedo",
            "",
        ).strip()
        novas_imagens = request.FILES.getlist("imagens")

        if not titulo:
            return self._erro("Informe o título do projeto.")

        if not descricao:
            return self._erro("Informe a descrição do projeto.")

        if not nome_brinquedo:
            return self._erro("Informe o nome do brinquedo projetado.")

        erro_imagem = self._validar_imagens(novas_imagens)
        if erro_imagem:
            return self._erro(erro_imagem)

        if acao == "editar":
            projeto = get_object_or_404(
                Projetos.objects.select_related("brinquedo_projetado"),
                pk=projeto_id,
            )
            brinquedo = projeto.brinquedo_projetado
        else:
            projeto = Projetos()
            brinquedo = None

        ids_remover = request.POST.getlist("remover_imagens")
        try:
            ids_remover = list({
                int(item)
                for item in ids_remover
            })
        except (TypeError, ValueError):
            return self._erro("A lista de imagens removidas é inválida.")

        imagens_existentes = (
            brinquedo.imagens_brinquedo_projeto.all()
            if brinquedo
            else ImagemProjetoBrinquedo.objects.none()
        )
        total_removido = (
            imagens_existentes.filter(pk__in=ids_remover).count()
            if brinquedo
            else 0
        )
        total_final = (
                imagens_existentes.count()
                - total_removido
                + len(novas_imagens)
        )

        if total_final > self.maximo_imagens:
            return self._erro(
                f"Cada projeto pode possuir no máximo "
                f"{self.maximo_imagens} imagens."
            )

        if brinquedo is None:
            brinquedo = BrinquedosProjeto.objects.create(
                nome_brinquedo_projeto=nome_brinquedo,
                descricao=descricao_brinquedo,
            )
            projeto.brinquedo_projetado = brinquedo

        brinquedo.nome_brinquedo_projeto = nome_brinquedo
        brinquedo.descricao = descricao_brinquedo
        brinquedo.save()

        projeto.titulo = titulo
        projeto.descricao = descricao
        projeto.brinquedo_projetado = brinquedo
        projeto.save()

        if ids_remover:
            imagens_existentes.filter(pk__in=ids_remover).delete()

        for imagem in novas_imagens:
            ImagemProjetoBrinquedo.objects.create(
                brinquedo=brinquedo,
                imagem=imagem,
            )

        return JsonResponse({
            "success": True,
            "message": (
                "Projeto criado com sucesso."
                if acao == "criar"
                else "Projeto atualizado com sucesso."
            ),
        })

    @transaction.atomic
    def _excluir(self, request):
        projeto_id = request.POST.get("projeto_id")
        projeto = get_object_or_404(
            Projetos.objects.select_related("brinquedo_projetado"),
            pk=projeto_id,
        )

        if request.POST.get("confirmacao", "").strip().upper() != "EXCLUIR":
            return self._erro("Digite EXCLUIR para confirmar.")

        brinquedo = projeto.brinquedo_projetado

        try:
            projeto.delete()

            if (
                    brinquedo
                    and not Projetos.objects.filter(
                brinquedo_projetado=brinquedo
            ).exists()
            ):
                brinquedo.delete()
        except ProtectedError:
            return self._erro(
                "Este projeto possui registros vinculados e não pode "
                "ser excluído."
            )

        return JsonResponse({
            "success": True,
            "message": "Projeto excluído com sucesso.",
        })


class EventoAdminView(AdminOnlyMixin, View):
    template_name = "gestao/eventos_adm.html"

    def get(self, request):
        # Use prefetch_related para otimizar a busca das imagens também
        eventos = Eventos.objects.prefetch_related('brinquedos', 'imagens_evento').order_by('-id')
        return render(request, self.template_name, {
            "eventos": eventos,
            "brinquedos": Brinquedos.objects.filter(ativo=True).order_by('nome_brinquedo')
        })

    @transaction.atomic
    def post(self, request):
        action = request.POST.get("action")

        if action == "delete":
            evento = get_object_or_404(Eventos, pk=request.POST.get("id"))
            evento.delete()
            return JsonResponse({"success": True})

        if action != "save":
            return JsonResponse({"success": False, "error": "Acao invalida."}, status=400)

        titulo = request.POST.get("titulo", "").strip()
        descricao = request.POST.get("descricao", "").strip()
        if not titulo or not descricao:
            return JsonResponse({
                "success": False, "error": "Preencha o titulo e a descricao."
            }, status=400)

        evento_id = request.POST.get("id")
        evento = get_object_or_404(Eventos, pk=evento_id) if evento_id else Eventos()
        evento.titulo = titulo
        evento.descricao = descricao
        evento.save()
        evento.brinquedos.set(request.POST.getlist("brinquedos"))

        ids_remover = request.POST.getlist("remover_imagens")
        if ids_remover:
            ImagemEvento.objects.filter(id__in=ids_remover, evento=evento).delete()

        imagens = request.FILES.getlist("imagens")
        if evento.imagens_evento.count() + len(imagens) > 5:
            transaction.set_rollback(True)
            return JsonResponse({
                "success": False, "error": "Cada evento pode ter no maximo 5 imagens."
            }, status=400)
        for imagem in imagens:
            ImagemEvento.objects.create(evento=evento, imagem=imagem)

        return JsonResponse({"success": True})


class PedidoAdminView(AdminOnlyMixin, View):
    template_name = "gestao/pedidos_adm.html"

    def get(self, request):
        impresso = (request.GET.get("impresso") or "").strip()
        pagamento = (request.GET.get("pagamento") or "").strip()
        status = (request.GET.get("status") or "").strip()

        pedidos = (
            Pedido.objects
            .select_related("cliente", "cliente__user")
            .prefetch_related("itens")
        )

        if impresso == "true":
            pedidos = pedidos.filter(impresso=True)
        elif impresso == "false":
            pedidos = pedidos.filter(impresso=False)

        if pagamento:
            pedidos = pedidos.filter(forma_pagamento=pagamento)

        if status:
            pedidos = pedidos.filter(status=status)

        pedidos = pedidos.order_by("-id")

        todos = Pedido.objects.all()

        context = {
            "pedidos": pedidos,
            "impresso_atual": impresso,
            "pagamento_atual": pagamento,
            "status_atual": status,
            "total_pedidos": todos.count(),
            "total_aguardando": todos.filter(
                status="aguardando_pagamento"
            ).count(),
            "total_pagos": todos.filter(status="pago").count(),
            "total_nao_impressos": todos.filter(impresso=False).count(),
        }

        return render(request, self.template_name, context)



class ErroDeFormulario(Exception):
    """Falha previsível de validação: vira mensagem pro usuário, não 500."""


class BrinquedoAdmin(AdminOnlyMixin, View):

    TIPOS_IMAGEM = (
        ("perfil", "Perfil / Frente", 1),
        ("verso", "Verso / Costas", 2),
        ("lado_direito", "Lado direito", 3),
        ("lado_esquerdo", "Lado esquerdo", 4),
    )
    MAX_IMAGENS = 3
    MAX_TAMANHO_IMAGEM = 15 * 1024 * 1024

    def get(self, request):
        etag = admin_catalog_etag(request, "brinquedos")
        if request.headers.get("If-None-Match") == etag:
            return aplicar_cache_condicional(HttpResponseNotModified(), etag)

        from urllib.parse import urlencode

        from sistema_interno.utils import endereco_do_site

        # OS FILTROS DA TELA (chips: categoria, na loja / fora, com capa /
        # sem capa). Valor desconhecido vale como "todos": a categoria vai
        # direto para um filtro de número, e "?categoria=abc" derrubava a
        # tela com ValueError (500) em vez de só mostrar tudo.
        categoria = request.GET.get("categoria", "todas")
        if not str(categoria).isdigit():
            categoria = "todas"
        loja = request.GET.get("loja", "todos")
        if loja not in ("sim", "nao"):
            loja = "todos"
        # (`filtro_capa`, e não `capa`: `capa` é a foto de cada brinquedo
        # no laço de baixo, e o nome repetido trocava o filtro pela foto.)
        filtro_capa = request.GET.get("capa", "todas")
        if filtro_capa not in ("com", "sem"):
            filtro_capa = "todas"
        # o kit eletrônico é um produto desta mesma tela (LEIA-ME 107): o chip "Kits"
        filtro_tipo = request.GET.get("tipo", "todos")
        if filtro_tipo not in ("maquinas", "kits"):
            filtro_tipo = "todos"
        busca = request.GET.get("q", "").strip()

        # "Com capa" é a mesma conta do número do topo: o arquivo da capa
        # (imagem_brinquedo) preenchido.
        sem_capa = Q(imagem_brinquedo__isnull=True) | Q(imagem_brinquedo="")

        brinquedos = (
            Brinquedos.objects
            .prefetch_related(
                "categorias_brinquedos",
                "tags",
                "imagens_brinquedo",
                # os adesivos (LEIA-ME 72): o mesmo brinquedo com outra arte, com as fotos e o 3D de cada um
                "variantes_adesivo",
                # o que vem no kit eletrônico (LEIA-ME 107), na ordem
                "componentes_kit",
                *prefetch_do_objeto(),
            )
            .select_related("maquina")
            .order_by("nome_brinquedo", "id")
        )

        if categoria != "todas":
            brinquedos = brinquedos.filter(
                categorias_brinquedos__id=categoria
            ).distinct()

        if loja == "sim":
            brinquedos = brinquedos.filter(exibir_na_loja=True)
        elif loja == "nao":
            brinquedos = brinquedos.filter(exibir_na_loja=False)

        if filtro_capa == "com":
            brinquedos = brinquedos.exclude(sem_capa)
        elif filtro_capa == "sem":
            brinquedos = brinquedos.filter(sem_capa)

        if filtro_tipo == "kits":
            brinquedos = brinquedos.filter(eh_kit=True)
        elif filtro_tipo == "maquinas":
            brinquedos = brinquedos.filter(eh_kit=False)

        if busca:
            # O cartão mostra o número (#12): buscar por ele também acha.
            filtro_busca = Q(nome_brinquedo__icontains=busca)
            numero = busca.lstrip("#").strip()
            if numero.isdigit():
                filtro_busca |= Q(pk=int(numero))
            brinquedos = brinquedos.filter(filtro_busca)

        paginator = Paginator(brinquedos, 24)
        page = request.GET.get("page")
        brinquedos_page = paginator.get_page(page)

        categorias = list(
            CategoriasBrinquedos.objects
            .annotate(total_brinquedos=Count("brinquedos", distinct=True))
            .order_by("nome_categoria", "id")
        )
        tags = TagsBrinquedos.objects.order_by("nome_tags", "id")

        estado = {"q": busca, "categoria": categoria, "loja": loja, "capa": filtro_capa, "tipo": filtro_tipo}
        padroes = {"", "todas", "todos"}

        def endereco(**trocas):
            """O endereço desta tela com um filtro trocado (e a página 1)."""
            pares = [
                (chave, valor)
                for chave, valor in {**estado, **trocas}.items()
                if valor not in padroes
            ]
            return request.path + ("?" + urlencode(pares) if pares else "")

        def formatar_decimal_br(valor, casas=2, milhares=False):
            if valor is None:
                return ""
            numero = Decimal(valor).quantize(
                Decimal("1." + ("0" * casas)),
                rounding=ROUND_HALF_UP,
            )
            texto = (
                f"{numero:,.{casas}f}"
                if milhares else
                f"{numero:.{casas}f}"
            )
            return (
                texto
                .replace(",", "X")
                .replace(".", ",")
                .replace("X", ".")
            )

        from . import conferir_fotos

        brinquedos_dados = []
        for brinquedo in brinquedos_page:
            capa = brinquedo.imagem_catalogo
            fotos = [
                {
                    "id": foto.id,
                    "tipo": foto.tipo,
                    "tipo_label": foto.get_tipo_display(),
                    "url": foto.imagem.url,
                }
                for foto in brinquedo.imagens_brinquedo.all()
                if foto.tipo and foto.imagem and brinquedo.e_do_padrao(foto)
            ][:3]
            objeto_3d = self._dados_do_objeto_3d(brinquedo)
            adesivos = self._dados_dos_adesivos(brinquedo)
            brinquedo.painel_adesivos = sum(1 for a in adesivos if a["no_site"])
            # sem nenhuma foto com fundo, o site mostra a que tem: o painel avisa (LEIA-ME 72)
            brinquedo.painel_sem_fundo = conferir_fotos.sem_foto_com_fundo(
                [f for f in brinquedo.imagens_brinquedo.all() if f.imagem], brinquedo.adesivo_padrao_id
            ) and any(f.imagem for f in brinquedo.imagens_brinquedo.all())

            # O cartão da lista mostra quantas vistas o brinquedo tem e se
            # tem objeto 3D (a capa antiga, sem tipo, conta como PERFIL,
            # como no formulário).
            vistas = {foto["tipo"] for foto in fotos}
            if capa:
                vistas.add("perfil")
            brinquedo.painel_fotos = len(vistas)
            brinquedo.painel_3d = bool(objeto_3d)

            brinquedos_dados.append({
                "id": brinquedo.id,
                "adesivos": adesivos,
                "nome_brinquedo": brinquedo.nome_brinquedo or "",
                "descricao": brinquedo.descricao or "",
                "parcelas_sem_juros": brinquedo.parcelas_sem_juros or "",
                "cartao_sem_acrescimo": bool(brinquedo.cartao_sem_acrescimo),
                "valor_brinquedo": (
                    formatar_decimal_br(
                        brinquedo.valor_brinquedo,
                        casas=2,
                        milhares=True,
                    )
                    if brinquedo.valor_brinquedo is not None else ""
                ),
                "avaliacao": (
                    formatar_decimal_br(brinquedo.avaliacao, casas=1)
                    if brinquedo.avaliacao is not None else ""
                ),
                "voltz": brinquedo.voltz or "",
                # o sistema de ficha desta máquina (seção 148): "" = pela regra
                "moedeiro": brinquedo.moedeiro or "",
                "altura_m": (
                    formatar_decimal_br(brinquedo.altura_m, casas=2)
                    if brinquedo.altura_m is not None else ""
                ),
                "largura_m": (
                    formatar_decimal_br(brinquedo.largura_m, casas=2)
                    if brinquedo.largura_m is not None else ""
                ),
                "profundidade_m": (
                    formatar_decimal_br(
                        brinquedo.profundidade_m,
                        casas=2,
                    )
                    if brinquedo.profundidade_m is not None else ""
                ),
                "exibir_na_loja": brinquedo.exibir_na_loja,
                # "Aparece no site" (LEIA-ME seção 182)
                "ativo": brinquedo.ativo,
                "imagem_url": capa.url if capa else "",
                "imagens": fotos,
                "objeto_3d": objeto_3d,
                # Pelo .all(), que usa o prefetch: o values_list fazia duas
                # consultas por brinquedo da página.
                "categorias_ids": [
                    cat.id for cat in brinquedo.categorias_brinquedos.all()
                ],
                "tags_ids": [tag.id for tag in brinquedo.tags.all()],
                # o kit eletrônico (LEIA-ME 107): a máquina e o que vem nele
                "eh_kit": brinquedo.eh_kit,
                "maquina_id": brinquedo.maquina_id or "",
                "componentes": [
                    {
                        "nome": item.nome,
                        "detalhe": item.detalhe,
                        "quantidade": item.quantidade,
                        "peca": item.peca_id or "",
                    }
                    for item in brinquedo.componentes_kit.all()
                ],
            })

        numeros = Brinquedos.objects.aggregate(
            total=Count("id"),
            loja=Count("id", filter=Q(exibir_na_loja=True)),
            sem_capa=Count("id", filter=sem_capa),
            kits=Count("id", filter=Q(eh_kit=True)),
        )
        total = numeros["total"]
        total_com_imagem = total - numeros["sem_capa"]

        def opcoes(chave, lista):
            return [
                {
                    "rotulo": rotulo,
                    "total": quantos,
                    "url": endereco(**{chave: valor}),
                    "ativo": estado[chave] == valor,
                }
                for valor, rotulo, quantos in lista
            ]

        pares_sem_pagina = [
            (chave, valor) for chave, valor in estado.items()
            if valor not in padroes
        ]

        context = {
            "brinquedos": brinquedos_page,
            "categorias": categorias,
            "tags": tags,
            "categoria_ativa": categoria,
            "loja_ativa": loja,
            "capa_ativa": filtro_capa,
            "busca": busca,
            "page_obj": brinquedos_page,
            "brinquedos_dados": brinquedos_dados,
            # o acréscimo do sistema de ficha, para a ajuda do campo (seção 148)
            "acrescimo_ficha": self._acrescimo_ficha(),
            "total_brinquedos": total,
            "total_loja": numeros["loja"],
            "total_com_imagem": total_com_imagem,
            "total_categorias": len(categorias),
            "filtros_loja": opcoes("loja", [
                ("todos", "Todos", total),
                ("sim", "Na loja", numeros["loja"]),
                ("nao", "Fora da loja", total - numeros["loja"]),
            ]),
            "filtros_capa": opcoes("capa", [
                ("todas", "Todas", total),
                ("com", "Com capa", total_com_imagem),
                ("sem", "Sem capa", numeros["sem_capa"]),
            ]),
            "filtros_tipo": opcoes("tipo", [
                ("todos", "Todos", total),
                ("maquinas", "Máquinas", total - numeros["kits"]),
                ("kits", "Kits eletrônicos", numeros["kits"]),
            ]),
            "tipo_ativo": filtro_tipo,
            "total_kits": numeros["kits"],
            # o editor do kit: a máquina (chips de rádio com busca, nunca
            # <select>) e a peça avulsa que um item pode ser (o Cabo HDMI). A
            # máquina fora do site que já é de um kit continua na lista: abrir
            # e salvar o kit não pode soltá-lo dela.
            "maquinas_kit": list(
                Brinquedos.objects.filter(eh_kit=False)
                .filter(Q(ativo=True) | Q(kits_eletronicos__isnull=False))
                .distinct()
                .order_by("nome_brinquedo", "id")
                .values("id", "nome_brinquedo", "ativo")
            ),
            "pecas_avulsas": list(
                PecasReposicao.objects.filter(uso=PecasReposicao.Uso.LOJA)
                .order_by("nome", "id")
                .values("id", "nome", "ativo")
            ),
            "filtros_categoria": opcoes("categoria", [
                ("todas", "Todas", total),
                *[
                    (str(cat.id), cat.nome_categoria or "Sem nome", cat.total_brinquedos)
                    for cat in categorias
                ],
            ]),
            "ha_filtro": bool(busca) or any(
                estado[chave] not in padroes
                for chave in ("categoria", "loja", "capa", "tipo")
            ),
            "limpar_filtros_url": request.path,
            "query_sem_pagina": urlencode(pares_sem_pagina),
            # "Ver no site": a página pública mora no site, e não aqui.
            "site_publico": endereco_do_site(request).rstrip("/"),
        }

        response = render(
            request,
            "gestao/brinquedos_adm.html",
            context,
        )
        return aplicar_cache_condicional(response, etag)

    @staticmethod
    def _dados_do_objeto_3d(brinquedo):
        """O objeto 3D do brinquedo para o modal (nome do arquivo e cores), ou None."""
        objeto = objeto_do_brinquedo(brinquedo)
        if objeto is None:
            return None
        nome = (objeto.arquivo.name if objeto.arquivo else objeto.arquivo_estatico).rsplit("/", 1)[-1]
        return {
            "arquivo": nome,
            "url": objeto.url,
            "cores": list(objeto.cores or []),
            "medidas": list(objeto.medidas or []),
        }

    # ------------------------------------------------------------------
    # Respostas do formulário
    #
    # O modal envia por fetch e espera JSON: assim um erro de validação
    # volta pro próprio modal, com tudo o que o usuário digitou ainda na
    # tela. Um POST comum (JavaScript desligado) continua no fluxo antigo
    # de messages + redirect.
    # ------------------------------------------------------------------
    @staticmethod
    def _pede_json(request):
        return (
            request.headers.get("X-Requested-With") == "XMLHttpRequest"
            or request.POST.get("resposta") == "json"
        )

    def _responder_erro(self, request, mensagem, status=400):
        # O @transaction.atomic só desfaz sozinho quando a exceção sobe.
        # Como aqui a falha vira resposta, o rollback é explícito.
        transaction.set_rollback(True)

        if self._pede_json(request):
            return JsonResponse(
                {"status": "erro", "msg": mensagem},
                status=status,
            )

        messages.error(request, mensagem)
        return redirect("brinquedos_admin")

    def _responder_sucesso(self, request, mensagem, brinquedo_id=None):
        messages.success(request, mensagem)

        if self._pede_json(request):
            return JsonResponse({
                "status": "sucesso",
                "msg": mensagem,
                "id": brinquedo_id,
            })

        return redirect("brinquedos_admin")

    #: As posições de cada adesivo no cadastro (as mesmas da galeria: `ImagemBrinquedo.tipo`).
    POSICOES = (("perfil", "Frente"), ("tres_quartos", "Em 3/4"), ("lado_direito", "Lado direito"),
                ("lado_esquerdo", "Lado esquerdo"), ("verso", "Verso"), ("de_cima", "De cima"))

    @classmethod
    def _dados_dos_adesivos(cls, brinquedo):
        """Os adesivos do brinquedo para o cadastro (LEIA-ME 72): cada um com as posições e o 3D.

        O primeiro é o padrão (as fotos e o 3D que o card, a capa e a Arena
        usam). As fotos sem fundo (o recorte para artes e a de fundo branco)
        vêm à parte, em `recortes`: guardadas no adesivo, para baixar.
        """
        # (os adesivos fora do site também vêm, com `no_site` falso: o painel os mostra para voltar)
        variantes = sorted(brinquedo.variantes_adesivo.all(), key=lambda v: (not v.padrao, v.ordem, v.id))
        todas = sorted((f for f in brinquedo.imagens_brinquedo.all() if f.imagem), key=lambda f: (f.ordem, f.id))
        fotos = [f for f in todas if not f.fora_do_site]
        saida = []
        for variante in variantes:
            dele = [f for f in fotos if f.variante_id == variante.id
                    or (variante.padrao and f.variante_id is None)]
            posicoes = []
            for tipo, rotulo in cls.POSICOES:
                foto = next((f for f in dele if f.tipo == tipo), None)
                posicoes.append({"tipo": tipo, "rotulo": rotulo, "url": foto.imagem.url if foto else ""})
            arquivo_3d = (variante.arquivo_3d.name if variante.arquivo_3d else variante.arquivo_estatico_3d or "").split("/")[-1]
            if not arquivo_3d and variante.padrao:
                registro = objeto_do_brinquedo(brinquedo, so_ativo=True)
                if registro is not None:
                    arquivo_3d = (registro.arquivo.name if registro.arquivo else registro.arquivo_estatico or "").split("/")[-1]
            saida.append({
                "id": variante.id,
                "nome": variante.nome,
                "padrao": variante.padrao,
                "no_site": bool(variante.ativo),
                "arquivo_3d": arquivo_3d,
                "posicoes": posicoes,
                "outras": [{"id": f.id, "url": f.imagem.url} for f in dele if not f.tipo][:6],
                # nenhuma foto com fundo nas posições: o site mostra a que tem; o painel avisa
                "precisa_foto_com_fundo": not any(f.tipo for f in dele),
                # o recorte para artes (sem fundo): só aqui, para baixar; nunca no site
                "recortes": [
                    {"id": f.id, "url": f.imagem.url, "arquivo": (f.imagem.name or "").split("/")[-1]}
                    for f in todas
                    if f.fora_do_site and (f.variante_id == variante.id or (variante.padrao and f.variante_id is None))
                ],
                # (as fotos todas do adesivo: a lista dos cartões e os testes)
                "fotos": [{"id": f.id, "url": f.imagem.url} for f in dele],
            })
        return saida

    def _ler_glb(self, arquivo):
        from django.core.exceptions import ValidationError

        from .objetos_3d import validar_glb

        try:
            return validar_glb(arquivo)
        except ValidationError as exc:
            raise ErroDeFormulario(f"Adesivo, objeto 3D: {' '.join(exc.messages)}") from exc

    def _gravar_3d_do_adesivo(self, variante, arquivo, lido):
        """O .glb do adesivo; o do padrão é também o 3D do brinquedo (a Arena e as outras telas)."""
        if variante.arquivo_3d:
            variante.arquivo_3d.delete(save=False)
        variante.arquivo_3d.save(arquivo.name, arquivo, save=False)
        variante.arquivo_estatico_3d = ""
        variante.cores_3d, variante.medidas_3d = lido["cores"], lido["medidas"]
        variante.save()
        if variante.padrao and objetos_3d.tabela_pronta():
            from .models import ObjetoTresD

            objeto = ObjetoTresD.objects.filter(brinquedo=variante.brinquedo).first() or ObjetoTresD(brinquedo=variante.brinquedo)
            objeto.arquivo = variante.arquivo_3d.name
            objeto.arquivo_estatico = ""
            objeto.de_pessoa()
            objeto.cores, objeto.medidas, objeto.ativo = lido["cores"], lido["medidas"], True
            objeto.save()

    def _conferir_foto(self, brinquedo, variante, tipo, arquivo):
        """A foto nova de uma posição: sem fundo vira recorte para artes; quase igual a outra do adesivo, não entra.

        Devolve "recorte" (a foto fica guardada como recorte, fora do site) ou ""
        (segue para a posição). As duas regras do cliente (LEIA-ME 72):
        nada de foto sem fundo no site, nada de duas fotos quase iguais no
        mesmo adesivo (core.conferir_fotos).
        """
        from . import conferir_fotos

        try:
            if conferir_fotos.sem_fundo(arquivo):
                return "recorte"
            nova = conferir_fotos.assinatura(arquivo)
        except Exception:  # não é uma imagem que o Pillow abre: o campo de imagem confere
            return ""
        outras = ImagemBrinquedo.objects.filter(brinquedo=brinquedo, variante=variante).exclude(tipo=None).exclude(tipo=tipo)
        for outra in outras:
            try:
                with outra.imagem.open("rb") as aberta:
                    parecida = conferir_fotos.parecidas(nova, conferir_fotos.assinatura(aberta))
            except Exception:  # a foto guardada não abriu (o armazenamento fora do ar): não trava o envio
                continue
            if parecida:
                rotulo = dict(self.POSICOES).get(outra.tipo, outra.tipo)
                raise ErroDeFormulario(
                    f"Adesivo {variante.nome}: esta foto é quase igual à da posição {rotulo} (o mesmo ângulo). "
                    "Mande uma foto de outra posição.")
        return ""

    def _gravar_recorte(self, brinquedo, variante, arquivo):
        """A foto sem fundo: fica guardada no adesivo como recorte para artes (só no painel)."""
        ordem = max(ImagemBrinquedo.objects.filter(brinquedo=brinquedo).values_list("ordem", flat=True), default=0) + 1
        foto = ImagemBrinquedo(brinquedo=brinquedo, variante=variante, tipo=None, ordem=ordem,
                               papel_na_capa=ImagemBrinquedo.PAPEL_RECORTE, fundo="sem",
                               texto_alternativo=f"{brinquedo.nome_brinquedo} ({variante.nome}): recorte para artes"[:180])
        foto.imagem.save(arquivo.name, arquivo, save=True)
        return foto

    def _gravar_posicao(self, brinquedo, variante, tipo, arquivo):
        """A foto de uma posição do adesivo (troca a que havia). A sem fundo vira recorte para artes."""
        if arquivo.size > self.MAX_TAMANHO_IMAGEM:
            raise ErroDeFormulario(f"Adesivo: a foto {arquivo.name} passa de 15 MB.")
        if self._conferir_foto(brinquedo, variante, tipo, arquivo) == "recorte":
            self._gravar_recorte(brinquedo, variante, arquivo)
            return "recorte"
        ordem = {t: i for i, (t, _r) in enumerate(self.POSICOES, start=1)}[tipo]
        foto = ImagemBrinquedo.objects.filter(brinquedo=brinquedo, variante=variante, tipo=tipo).first()
        if foto is None and variante.padrao:
            foto = ImagemBrinquedo.objects.filter(brinquedo=brinquedo, variante__isnull=True, tipo=tipo).first()
        if foto is not None and foto.fora_do_site:
            # a sem fundo que estava na posição sai dela e fica guardada (o recorte para artes)
            ImagemBrinquedo.objects.filter(pk=foto.pk).update(tipo=None)
            foto = None
        if foto is None:
            foto = ImagemBrinquedo(brinquedo=brinquedo, variante=variante, tipo=tipo, ordem=ordem)
        foto.variante = variante
        foto.fundo = "com"
        foto.texto_alternativo = f"{brinquedo.nome_brinquedo} ({variante.nome}): {dict(self.POSICOES)[tipo].lower()}"[:180]
        foto.imagem.save(arquivo.name, arquivo, save=True)
        if variante.padrao and tipo == "perfil":
            # a frente do padrão é a capa do brinquedo
            Brinquedos.objects.filter(pk=brinquedo.pk).update(imagem_brinquedo=foto.imagem.name)
        return ""

    def _adesivo_incluir(self, request):
        """Um adesivo novo no brinquedo: o nome, o .glb dele e as fotos das posições (o mesmo objeto, outra arte)."""
        from django.utils.text import slugify

        from .models import VarianteAdesivo, adesivo_padrao_de

        brinquedo = get_object_or_404(Brinquedos, pk=request.POST.get("id"))
        nome = (request.POST.get("adesivo_nome") or "").strip()[:60]
        if not nome:
            raise ErroDeFormulario("Adesivo: diga o nome (ex.: Alienígenas).")
        slug = slugify(nome)[:60] or "adesivo"
        if VarianteAdesivo.objects.filter(brinquedo=brinquedo, slug=slug).exists():
            raise ErroDeFormulario(f"Adesivo: o {brinquedo.nome_brinquedo} já tem o adesivo {nome}.")
        arquivo = request.FILES.get("adesivo_3d")
        lido = self._ler_glb(arquivo) if arquivo else None
        # o padrão (todo brinquedo tem um): o nome da arte atual, se a pessoa disse
        padrao = adesivo_padrao_de(brinquedo)
        nome_padrao = (request.POST.get("adesivo_padrao_nome") or "").strip()[:60]
        if nome_padrao and padrao.nome != nome_padrao:
            padrao.nome = nome_padrao
            padrao.slug = slugify(nome_padrao)[:60] or padrao.slug
            padrao.save(update_fields=["nome", "slug", "atualizado"])
        ordem = max(VarianteAdesivo.objects.filter(brinquedo=brinquedo).values_list("ordem", flat=True), default=1) + 1
        variante = VarianteAdesivo.objects.create(brinquedo=brinquedo, nome=nome, slug=slug, ordem=ordem, padrao=False)
        if arquivo:
            self._gravar_3d_do_adesivo(variante, arquivo, lido)
        recortes = 0
        for tipo, _rotulo in self.POSICOES:
            foto = request.FILES.get(f"adesivo_{tipo}")
            if foto and self._gravar_posicao(brinquedo, variante, tipo, foto) == "recorte":
                recortes += 1
        # as fotos sem posição (mandadas juntas): a primeira posição livre de cada uma; sem fundo, o recorte
        livres = [t for t, _r in self.POSICOES]
        for foto in request.FILES.getlist("adesivo_fotos"):
            if foto.size > self.MAX_TAMANHO_IMAGEM:
                raise ErroDeFormulario(f"Adesivo: a foto {foto.name} passa de 15 MB.")
            tomadas = set(ImagemBrinquedo.objects.filter(variante=variante).exclude(tipo=None).values_list("tipo", flat=True))
            tipo = next((t for t in livres if t not in tomadas), None)
            if tipo is None:
                raise ErroDeFormulario(f"Adesivo {nome}: as {len(self.POSICOES)} posições já têm foto.")
            if self._gravar_posicao(brinquedo, variante, tipo, foto) == "recorte":
                recortes += 1
        mensagem = f"Adesivo {nome} incluído no {brinquedo.nome_brinquedo}."
        if recortes:
            mensagem += f" {recortes} foto(s) sem fundo ficaram guardadas como recorte para artes (fora do site)."
        frente = request.FILES.get("adesivo_perfil")
        if frente:
            # a frente é a capa do adesivo no card: quadrada (LEIA-ME 80) e num ambiente, nunca num
            # fundo liso (LEIA-ME 118); fora disso, só o aviso
            from . import capas_quadradas, fundo_liso

            for aviso in (capas_quadradas.aviso_de_formato(frente), fundo_liso.aviso_de_fundo(frente)):
                if aviso:
                    mensagem += f" {aviso}"
        return self._responder_adesivos(request, brinquedo, mensagem)

    def _adesivo_posicao(self, request):
        """Inclui ou troca a foto de uma posição (ou o 3D) de um adesivo."""
        from .models import VarianteAdesivo

        variante = get_object_or_404(VarianteAdesivo, pk=request.POST.get("adesivo_id"), brinquedo_id=request.POST.get("id"))
        brinquedo = variante.brinquedo
        arquivo_3d = request.FILES.get("adesivo_3d")
        if arquivo_3d:
            self._gravar_3d_do_adesivo(variante, arquivo_3d, self._ler_glb(arquivo_3d))
            return self._responder_adesivos(request, brinquedo, f"O 3D do adesivo {variante.nome} foi trocado.")
        tipo = request.POST.get("tipo", "")
        arquivo = request.FILES.get("foto")
        if tipo not in dict(self.POSICOES) or not arquivo:
            raise ErroDeFormulario("Adesivo: escolha a posição e a foto.")
        aviso_do_formato = ""
        if tipo == "perfil":
            # a frente é a capa do adesivo no card: quadrada (LEIA-ME 80) e num ambiente, nunca num
            # fundo liso (LEIA-ME 118); fora disso, só o aviso
            from . import capas_quadradas, fundo_liso

            aviso_do_formato = " ".join(a for a in (capas_quadradas.aviso_de_formato(arquivo),
                                                     fundo_liso.aviso_de_fundo(arquivo)) if a)
        if self._gravar_posicao(brinquedo, variante, tipo, arquivo) == "recorte":
            return self._responder_adesivos(
                request, brinquedo,
                f"A foto não tem fundo: ficou guardada no adesivo {variante.nome} como recorte para artes (fora do "
                f"site). Para a posição {dict(self.POSICOES)[tipo]}, mande uma foto com cenário.")
        mensagem = f"{dict(self.POSICOES)[tipo]} do adesivo {variante.nome}: foto gravada."
        return self._responder_adesivos(request, brinquedo, mensagem + (f" {aviso_do_formato}" if aviso_do_formato else ""))

    def _adesivo_tirar(self, request):
        """Tira um adesivo (as fotos dele saem junto). O padrão não sai: todo brinquedo tem um."""
        from .models import VarianteAdesivo

        variante = get_object_or_404(VarianteAdesivo, pk=request.POST.get("adesivo_id"), brinquedo_id=request.POST.get("id"))
        if variante.padrao:
            raise ErroDeFormulario("O adesivo padrão não sai: troque as fotos e o 3D dele.")
        brinquedo, nome = variante.brinquedo, variante.nome
        variante.delete()
        return self._responder_adesivos(request, brinquedo, f"Adesivo {nome} tirado do {brinquedo.nome_brinquedo}.")

    def _adesivo_no_site(self, request):
        """Tira o adesivo do site ou o põe de volta, sem apagar nada (LEIA-ME-V10, seção 183).

        O dono: o adesivo com fotos que não são da máquina sai do site (a página, a galeria, os cards
        que giram, o controle de adesivo das áreas 3D, o carrinho) e fica no painel, com as fotos e o
        3D, até chegar a foto certa. É o `ativo` do adesivo, que o site já respeita em todo lugar.
        O padrão não sai: é a capa e o card do brinquedo.
        """
        from .models import VarianteAdesivo

        variante = get_object_or_404(VarianteAdesivo, pk=request.POST.get("adesivo_id"), brinquedo_id=request.POST.get("id"))
        no_site = request.POST.get("no_site") in ("1", "on", "true")
        if variante.padrao and not no_site:
            raise ErroDeFormulario("O adesivo padrão não sai do site: é a capa e o card do brinquedo. Troque as fotos dele.")
        if variante.ativo != no_site:
            variante.ativo = no_site
            variante.save(update_fields=["ativo", "atualizado"])
        if no_site:
            mensagem = f"Adesivo {variante.nome} de volta ao site."
        else:
            mensagem = (f"Adesivo {variante.nome} fora do site: as fotos e o 3D ficam guardados aqui no painel "
                        "até você pôr de volta.")
        return self._responder_adesivos(request, variante.brinquedo, mensagem)

    def _responder_adesivos(self, request, brinquedo, mensagem):
        brinquedo = Brinquedos.objects.prefetch_related("variantes_adesivo", "imagens_brinquedo").get(pk=brinquedo.pk)
        adesivos = self._dados_dos_adesivos(brinquedo)
        if self._pede_json(request):
            return JsonResponse({"status": "sucesso", "msg": mensagem, "id": brinquedo.pk, "adesivos": adesivos})
        messages.success(request, mensagem)
        return redirect("brinquedos_admin")

    @transaction.atomic
    def post(self, request):
        try:
            action = request.POST.get("action", "save")

            if action == "delete":
                return self._excluir(request)

            if action == "adesivo_incluir":
                return self._adesivo_incluir(request)

            if action == "adesivo_tirar":
                return self._adesivo_tirar(request)

            if action == "adesivo_posicao":
                return self._adesivo_posicao(request)

            if action == "adesivo_no_site":
                return self._adesivo_no_site(request)

            if action != "save":
                raise ErroDeFormulario("Ação inválida.")

            return self._salvar(request)

        except ErroDeFormulario as exc:
            return self._responder_erro(request, str(exc))

        except (ArithmeticError, InvalidOperation, ValueError) as exc:
            return self._responder_erro(request, str(exc))

        except Exception as exc:
            logging.getLogger(__name__).exception(
                "Erro ao salvar brinquedo no painel administrativo"
            )
            return self._responder_erro(
                request,
                (
                    "Não foi possível salvar o brinquedo. "
                    f"Erro: {type(exc).__name__}."
                ),
                status=500,
            )

    # ------------------------------------------------------------------
    # O KIT ELETRÔNICO (LEIA-ME seção 107)
    #
    # O kit é um produto desta tela: a chave "É um kit eletrônico" abre o
    # editor -- a máquina em chips de rádio com busca e as linhas do que vem
    # no kit (nome, detalhe, quantidade, a peça avulsa), que vão juntas no
    # campo `componentes_json`, na ordem da tela.
    # ------------------------------------------------------------------
    MAX_COMPONENTES_KIT = 40

    @staticmethod
    def _maquina_do_kit(request, brinquedo):
        """A máquina escolhida nos chips (vazio: kit sem máquina). Nunca outro kit, nem ele mesmo."""
        valor = (request.POST.get("maquina") or "").strip()
        if not valor:
            return None
        if not valor.isdigit():
            raise ErroDeFormulario("Máquina do kit inválida.")
        maquina = Brinquedos.objects.filter(pk=int(valor), eh_kit=False).first()
        if maquina is None or (brinquedo.pk and maquina.pk == brinquedo.pk):
            raise ErroDeFormulario("A máquina escolhida para o kit não existe mais. Escolha outra.")
        return maquina

    def _ler_componentes(self, request):
        """Os itens do kit que vieram do editor, já conferidos; None se o editor não mandou nada.

        Quem não manda o campo (a chave desligada, um formulário antigo) não
        apaga os itens que o kit já tem: ficam guardados.
        """
        import json

        if "componentes_json" not in request.POST:
            return None
        incompleta = "A lista do que vem no kit chegou incompleta. Tente de novo."
        try:
            linhas = json.loads(request.POST.get("componentes_json") or "[]")
        except (TypeError, ValueError):
            raise ErroDeFormulario(incompleta)
        if not isinstance(linhas, list):
            raise ErroDeFormulario(incompleta)

        itens = []
        for posicao, linha in enumerate(linhas, start=1):
            if not isinstance(linha, dict):
                raise ErroDeFormulario(incompleta)
            nome = str(linha.get("nome") or "").strip()
            detalhe = str(linha.get("detalhe") or "").strip()
            if not nome:
                # linha em branco (adicionada e não preenchida) não vira item
                if not detalhe:
                    continue
                raise ErroDeFormulario(f"Item {posicao} do kit: escreva o nome do item.")
            if len(nome) > 80:
                raise ErroDeFormulario(f"Item {posicao} do kit: o nome passa de 80 caracteres.")
            if len(detalhe) > 120:
                raise ErroDeFormulario(f"Item {posicao} do kit: o detalhe passa de 120 caracteres.")
            try:
                quantidade = int(str(linha.get("quantidade") or "1").strip())
            except ValueError:
                raise ErroDeFormulario(f"Item {posicao} do kit: quantidade inválida.")
            if not 1 <= quantidade <= 99:
                raise ErroDeFormulario(f"Item {posicao} do kit: a quantidade vai de 1 a 99.")
            peca_id = str(linha.get("peca") or "").strip()
            avulsa = None
            if peca_id:
                if not peca_id.isdigit():
                    raise ErroDeFormulario(f"Item {posicao} do kit: peça avulsa inválida.")
                avulsa = PecasReposicao.objects.filter(pk=int(peca_id)).first()
                if avulsa is None:
                    raise ErroDeFormulario(
                        f"Item {posicao} do kit: a peça avulsa escolhida não existe mais. Escolha outra.")
            itens.append({"nome": nome, "detalhe": detalhe, "quantidade": quantidade, "peca": avulsa})

        if len(itens) > self.MAX_COMPONENTES_KIT:
            raise ErroDeFormulario(f"O kit pode ter no máximo {self.MAX_COMPONENTES_KIT} itens.")
        if request.POST.get("eh_kit") in ("1", "true", "on") and not itens:
            raise ErroDeFormulario("Diga o que vem no kit: inclua pelo menos um item.")
        return itens

    @staticmethod
    def _gravar_componentes(brinquedo, itens):
        """Troca a lista do kit pela da tela: a ordem é a das linhas."""
        from .models import ComponenteKit

        brinquedo.componentes_kit.all().delete()
        ComponenteKit.objects.bulk_create([
            ComponenteKit(
                kit=brinquedo,
                nome=item["nome"],
                detalhe=item["detalhe"],
                quantidade=item["quantidade"],
                ordem=ordem,
                peca=item["peca"],
            )
            for ordem, item in enumerate(itens, start=1)
        ])

    def _excluir(self, request):
        brinquedo = get_object_or_404(
            Brinquedos,
            pk=request.POST.get("id"),
        )
        nome = brinquedo.nome_brinquedo or "Brinquedo"
        frase_esperada = f"CONFIRMAR EXCLUSÃO {nome}"
        frase_informada = request.POST.get(
            "confirmacao_exclusao",
            "",
        ).strip()

        if frase_informada != frase_esperada:
            raise ErroDeFormulario(
                "Exclusão cancelada: o texto de confirmação não "
                "corresponde ao nome do brinquedo."
            )

        brinquedo.delete()
        return self._responder_sucesso(
            request,
            f"Brinquedo '{nome}' excluído com sucesso.",
        )

    @staticmethod
    def _parse_decimal(valor, nome_campo, limite=None, milhar=False):
        """Número em português ("1.234,56", "4,7", "1234.5").

        `milhar=True` (o preço): "18.000" sem vírgula é dezoito mil, como
        se escreve no Brasil e como o campo de reais inteiros deixa passar
        quando a pessoa digita o ponto do milhar e aperta Enter sem sair do
        campo. Lido como 18.000 em inglês, virava R$ 18,00 sem ninguém
        perceber. É a mesma regra de `sistema_interno.utils.decimal_br`.
        Nas medidas e na avaliação o ponto continua sendo a vírgula ("1.25"
        é um metro e vinte e cinco).
        """
        import re

        if valor is None or not str(valor).strip():
            return None

        normalizado = (
            str(valor)
            .strip()
            .replace("R$", "")
            .replace("m", "")
            .replace(" ", "")
        )

        if "," in normalizado:
            normalizado = (
                normalizado
                .replace(".", "")
                .replace(",", ".")
            )
        elif normalizado.count(".") > 1 or (
            milhar and re.fullmatch(r"[1-9]\d{0,2}\.\d{3}", normalizado)
        ):
            normalizado = normalizado.replace(".", "")

        try:
            numero = Decimal(normalizado)
        except (InvalidOperation, ValueError):
            raise ErroDeFormulario(
                f"{nome_campo}: informe um número válido."
            )

        if numero < 0:
            raise ErroDeFormulario(
                f"{nome_campo}: o valor não pode ser negativo."
            )

        if limite is not None and numero > limite:
            raise ErroDeFormulario(
                f"{nome_campo}: o máximo permitido é "
                f"{str(limite).replace('.', ',')}."
            )

        return numero.quantize(
            Decimal("0.01"),
            rounding=ROUND_HALF_UP,
        )

    def _ler_objeto_3d(self, request):
        """O .glb enviado (já conferido, com as cores e as medidas dele) e se é para tirar o atual."""
        from django.core.exceptions import ValidationError

        from .objetos_3d import validar_glb

        arquivo = request.FILES.get("objeto_3d")
        remover = request.POST.get("remover_objeto_3d") == "on" and not arquivo
        lido = {"cores": [], "medidas": []}
        if (arquivo or remover) and not objetos_3d.tabela_pronta():
            if remover:
                return None, lido, False
            raise ErroDeFormulario(
                "Objeto 3D: o banco ainda não tem a tabela dos objetos 3D. "
                "Rode `python manage.py migrate` e envie de novo."
            )
        if arquivo:
            try:
                lido = validar_glb(arquivo)
            except ValidationError as exc:
                raise ErroDeFormulario(f"Objeto 3D: {' '.join(exc.messages)}") from exc
        return arquivo, lido, remover

    def _gravar_objeto_3d(self, brinquedo, arquivo, lido, remover):
        """O objeto 3D do brinquedo: troca o arquivo (as cores vêm junto) ou tira."""
        from .models import ObjetoTresD

        if not arquivo and not remover:
            return
        atual = ObjetoTresD.objects.filter(brinquedo=brinquedo).first()
        if remover and atual and atual.feito_pela_ia:
            atual.recusar_o_da_ia()
            return
        if remover and atual:
            if atual.arquivo:
                atual.arquivo.delete(save=False)
            if atual.arquivo_estatico:
                # o objeto que veio com o site não se apaga: só sai do brinquedo
                atual.ativo = False
                atual.save(update_fields=["ativo", "atualizado"])
            else:
                atual.delete()
            return
        if not arquivo:
            return
        objeto = atual or ObjetoTresD(brinquedo=brinquedo)
        if objeto.arquivo:
            objeto.arquivo.delete(save=False)
        objeto.arquivo.save(arquivo.name, arquivo, save=False)
        objeto.de_pessoa()
        objeto.cores = lido["cores"]
        objeto.medidas = lido["medidas"]
        objeto.ativo = True
        objeto.save()

    def _ler_imagens(self, request, brinquedo):
        """Lê os quatro slots e decide quais tipos o brinquedo vai ter."""
        arquivos = {
            tipo: request.FILES.get(f"imagem_{tipo}")
            for tipo, _rotulo, _ordem in self.TIPOS_IMAGEM
        }
        remover = {
            tipo
            for tipo, _rotulo, _ordem in self.TIPOS_IMAGEM
            # Um slot com arquivo novo está sendo trocado, não removido:
            # o "remover" pendurado de um clique anterior é ignorado.
            if request.POST.get(f"remover_imagem_{tipo}") == "on"
            and not arquivos.get(tipo)
        }

        existentes = set()
        if brinquedo.pk:
            existentes = {
                foto.tipo
                for foto in brinquedo.imagens_brinquedo.all()
                if foto.tipo
            }
            if "perfil" not in existentes and brinquedo.imagem_brinquedo:
                existentes.add("perfil")

        tipos_finais = existentes - remover
        tipos_finais.update(
            tipo for tipo, arquivo in arquivos.items() if arquivo
        )

        for arquivo in arquivos.values():
            if not arquivo:
                continue
            if arquivo.size > self.MAX_TAMANHO_IMAGEM:
                raise ErroDeFormulario(
                    f"A imagem '{arquivo.name}' ultrapassa 15 MB."
                )
            if not (arquivo.content_type or "").startswith("image/"):
                raise ErroDeFormulario(
                    f"O arquivo '{arquivo.name}' não é uma imagem válida."
                )

        if "perfil" not in tipos_finais:
            raise ErroDeFormulario(
                "A imagem PERFIL / FRENTE é obrigatória. "
                "Ela será usada como capa."
            )

        if len(tipos_finais) > self.MAX_IMAGENS:
            raise ErroDeFormulario(
                "Cada brinquedo aceita no máximo 3 imagens: "
                "PERFIL e até duas vistas complementares."
            )

        return arquivos, remover, tipos_finais

    @staticmethod
    def _fotos_sem_fundo(arquivos):
        """As posições cuja foto enviada não tem fundo (core.conferir_fotos.sem_fundo)."""
        from . import conferir_fotos

        brancas = set()
        for tipo, arquivo in arquivos.items():
            if not arquivo:
                continue
            try:
                if conferir_fotos.sem_fundo(arquivo):
                    brancas.add(tipo)
            except Exception:  # o Pillow não abriu: o campo de imagem confere depois
                continue
        return brancas

    def _marcar_fundo(self, brinquedo, arquivos, brancas):
        """As fotos enviadas, conferidas: a sem fundo vira recorte para artes (fica, fora do site).

        A capa sem fundo dá lugar à primeira foto com fundo do padrão
        (core.conferir_fotos.ajustar_capa). Devolve o aviso para a pessoa ("" sem).
        """
        from . import conferir_fotos
        from .models import adesivo_padrao_de

        padrao = adesivo_padrao_de(brinquedo)
        do_padrao = brinquedo.imagens_brinquedo.filter(Q(variante__isnull=True) | Q(variante=padrao))
        for tipo, arquivo in arquivos.items():
            if not arquivo:
                continue
            foto = do_padrao.filter(tipo=tipo).order_by("ordem", "id").first()
            if foto is None:
                continue
            if tipo in brancas:
                ImagemBrinquedo.objects.filter(pk=foto.pk).update(papel_na_capa=ImagemBrinquedo.PAPEL_RECORTE, fundo="sem")
            else:
                papel = "" if foto.papel_na_capa == ImagemBrinquedo.PAPEL_RECORTE else foto.papel_na_capa
                ImagemBrinquedo.objects.filter(pk=foto.pk).update(papel_na_capa=papel, fundo="com")
        brinquedo.refresh_from_db()
        conferir_fotos.ajustar_capa(brinquedo, Brinquedos, ImagemBrinquedo, avisar=lambda *_a: None)
        if not brancas:
            return ""
        fotos = list(brinquedo.imagens_brinquedo.all())
        aviso = (f" {len(brancas)} foto(s) sem fundo ficaram guardadas como recorte para artes (fora do site,"
                 " dos cards e dos carrosséis).")
        if conferir_fotos.sem_foto_com_fundo(fotos, brinquedo.adesivo_padrao_id):
            aviso += " Este brinquedo precisa de uma foto com fundo: até lá, o site mostra a que tem."
        return aviso

    def _gravar_imagens(self, brinquedo, arquivos, remover, tipos_finais):
        # as posições daqui são as do ADESIVO PADRÃO (LEIA-ME 72); as dos outros, na seção Adesivos
        from .models import adesivo_padrao_de

        padrao = adesivo_padrao_de(brinquedo)
        do_padrao = brinquedo.imagens_brinquedo.filter(Q(variante__isnull=True) | Q(variante=padrao))
        for tipo in remover:
            do_padrao.filter(tipo=tipo).delete()

        # Mantém o campo legado imagem_brinquedo e a linha PERFIL da
        # galeria apontando pro mesmo arquivo.
        brinquedo.sincronizar_imagem_legada_com_galeria()

        ordem_por_tipo = {
            tipo: ordem
            for tipo, _rotulo, ordem in self.TIPOS_IMAGEM
        }

        for tipo, rotulo, ordem in self.TIPOS_IMAGEM:
            arquivo = arquivos.get(tipo)
            if not arquivo or tipo == "perfil":
                continue

            ImagemBrinquedo.objects.update_or_create(
                brinquedo=brinquedo,
                variante=padrao,
                tipo=tipo,
                defaults={
                    "imagem": arquivo,
                    "ordem": ordem,
                    "texto_alternativo": (
                        f"{rotulo} de {brinquedo.nome_brinquedo}"
                    ),
                },
            )

        for foto in do_padrao.filter(
            tipo__in=tipos_finais
        ):
            ordem_correta = ordem_por_tipo.get(foto.tipo, foto.ordem)
            if foto.ordem != ordem_correta:
                foto.ordem = ordem_correta
                foto.save(update_fields=["ordem", "atualizado"])

    @staticmethod
    def _acrescimo_ficha():
        """O acréscimo do sistema de ficha em reais ("999,00"), ou "" sem ele."""
        try:
            from sistema_interno import moedeiro

            valor = moedeiro.acrescimo()
        except Exception:  # noqa: BLE001 -- a ajuda do campo não derruba o cadastro
            return ""
        if valor <= 0:
            return ""
        return f"{valor:,.2f}".replace(",", "#").replace(".", ",").replace("#", ".")

    def _salvar(self, request):
        brinquedo_id = request.POST.get("id")
        brinquedo = (
            get_object_or_404(Brinquedos, pk=brinquedo_id)
            if brinquedo_id else Brinquedos()
        )

        nome = request.POST.get("nome_brinquedo", "").strip()
        descricao = request.POST.get("descricao", "").strip()

        if not nome or not descricao:
            raise ErroDeFormulario(
                "Preencha o nome e a descrição do brinquedo."
            )

        arquivos, remover, tipos_finais = self._ler_imagens(
            request,
            brinquedo,
        )
        objeto_3d = self._ler_objeto_3d(request)

        preco = self._parse_decimal(
            request.POST.get("valor_brinquedo"),
            "Valor",
            Decimal("99999999.99"),
            milhar=True,
        )
        avaliacao = self._parse_decimal(
            request.POST.get("avaliacao"),
            "Avaliação",
            Decimal("5"),
        )
        altura = self._parse_decimal(
            request.POST.get("altura_m"),
            "Altura",
            Decimal("9999.99"),
        )
        largura = self._parse_decimal(
            request.POST.get("largura_m"),
            "Largura",
            Decimal("9999.99"),
        )
        profundidade = self._parse_decimal(
            request.POST.get("profundidade_m"),
            "Profundidade",
            Decimal("9999.99"),
        )

        # A VOLTAGEM CABE EM 10 LETRAS (o campo do banco). "Não se aplica",
        # que a lista oferecia, tem 13: no Postgres o salvar caía com
        # DataError ("Erro: DataError" no topo do formulário). Brinquedo
        # sem voltagem é justamente o que não usa energia -- a ficha do site
        # esconde a linha --, então "Não se aplica" grava vazio.
        voltz = (request.POST.get("voltz") or "").strip()
        if voltz.casefold() in {"não se aplica", "nao se aplica"}:
            voltz = ""
        limite_voltz = Brinquedos._meta.get_field("voltz").max_length
        if len(voltz) > limite_voltz:
            raise ErroDeFormulario(
                f"Voltagem: use no máximo {limite_voltz} caracteres."
            )

        # as vezes sem juros deste brinquedo (seção 99; até 12x, seção 185): vazio,
        # o padrão (6x); e a chave "Sem acréscimo do cartão"
        from .parcelas_texto import ler_sem_acrescimo, ler_sem_juros

        try:
            sem_juros = ler_sem_juros(request.POST.get("parcelas_sem_juros"))
        except ValueError as erro:
            raise ErroDeFormulario(str(erro))

        brinquedo.nome_brinquedo = nome
        brinquedo.descricao = descricao
        brinquedo.valor_brinquedo = preco
        brinquedo.parcelas_sem_juros = sem_juros
        brinquedo.cartao_sem_acrescimo = ler_sem_acrescimo(request.POST.get("cartao_sem_acrescimo"))
        brinquedo.avaliacao = avaliacao if avaliacao is not None else Decimal("0")
        brinquedo.voltz = voltz
        # O SISTEMA DE FICHA POR MÁQUINA (seção 148): "sim", "nao" ou vazio
        # (a regra decide). Qualquer outra coisa é recusada.
        ficha = (request.POST.get("moedeiro") or "").strip().lower()
        if ficha not in ("", "sim", "nao"):
            raise ErroDeFormulario("Sistema de ficha: escolha “Pela regra”, “Oferece” ou “Não oferece”.")
        brinquedo.moedeiro = ficha
        brinquedo.altura_m = altura
        brinquedo.largura_m = largura
        brinquedo.profundidade_m = profundidade
        brinquedo.exibir_na_loja = (
            request.POST.get("exibir_na_loja") == "on"
        )
        # "APARECE NO SITE" (LEIA-ME seção 182): o brinquedo cadastrado de dentro
        # do orçamento nasce com ativo=False (fora do site) e não havia onde
        # ligá-lo. Só muda quando o formulário manda a chave (o campo escondido
        # `ativo_enviado`): quem posta sem ela (uma tela antiga em cache) não
        # tira nada do ar sem querer.
        if request.POST.get("ativo_enviado"):
            brinquedo.ativo = request.POST.get("ativo") == "on"

        # O KIT ELETRÔNICO (LEIA-ME 107): a marca e a máquina; os itens vêm
        # depois do save (o produto novo ainda não tem id)
        brinquedo.eh_kit = request.POST.get("eh_kit") in ("1", "true", "on")
        brinquedo.maquina = self._maquina_do_kit(request, brinquedo) if brinquedo.eh_kit else None
        componentes = self._ler_componentes(request)

        # a foto sem fundo (branca ou transparente) vira recorte para artes sozinha (LEIA-ME 72)
        brancas = self._fotos_sem_fundo(arquivos)

        perfil_novo = arquivos.get("perfil")
        # a capa do card é quadrada (LEIA-ME 80) e mostra o brinquedo num ambiente, nunca num fundo
        # liso (LEIA-ME 118): a que foge só ganha o aviso (grava assim mesmo)
        aviso_do_formato = ""
        if perfil_novo:
            from . import capas_quadradas, fundo_liso

            aviso_do_formato = " ".join(a for a in (capas_quadradas.aviso_de_formato(perfil_novo),
                                                     fundo_liso.aviso_de_fundo(perfil_novo)) if a)
        if perfil_novo:
            brinquedo.imagem_brinquedo = perfil_novo
            brinquedo.capa_sem_fundo = ""  # a capa nova: a conferência começa de novo

        criando = not brinquedo.pk
        brinquedo.save()

        self._gravar_imagens(brinquedo, arquivos, remover, tipos_finais)
        aviso_do_fundo = self._marcar_fundo(brinquedo, arquivos, brancas)
        self._gravar_objeto_3d(brinquedo, *objeto_3d)

        brinquedo.categorias_brinquedos.set(
            request.POST.getlist("categorias_brinquedos")
        )
        brinquedo.tags.set(request.POST.getlist("tags"))
        if componentes is not None:
            self._gravar_componentes(brinquedo, componentes)

        return self._responder_sucesso(
            request,
            (
                f"Brinquedo '{brinquedo.nome_brinquedo}' cadastrado "
                "com sucesso."
                if criando else
                f"Brinquedo '{brinquedo.nome_brinquedo}' atualizado "
                "com sucesso."
            ) + aviso_do_fundo + (f" {aviso_do_formato}" if aviso_do_formato else ""),
            brinquedo_id=brinquedo.pk,
        )


from django.http import JsonResponse
from django.db import IntegrityError


class NovaCategoria(AdminOnlyMixin, View):

    def post(self, request):
        try:
            nome = request.POST.get("nome_categoria")
            img = request.FILES.get("imagem_categoria")

            if not nome or not img:
                return JsonResponse({"status": "erro", "msg": "Preencha todos os campos."})

            try:
                nova = CategoriasBrinquedos.objects.create(
                    nome_categoria=nome,
                    imagem_categoria=img
                )
            except IntegrityError:
                # Captura o erro de UNIQUE
                return JsonResponse({
                    "status": "erro",
                    "msg": f"Já existe uma categoria com o nome '{nome}'"
                })

            return JsonResponse({
                "status": "sucesso",
                "msg": "Categoria adicionada!",
                "id": nova.id,
                "nome": nova.nome_categoria
            })

        except Exception as e:
            return JsonResponse({"status": "erro", "msg": f"Erro inesperado: {str(e)}"})


class NovaTag(AdminOnlyMixin, View):
    def post(self, request):
        nome = request.POST.get("nome_tag", "").strip()
        if not nome:
            return JsonResponse({
                "status": "erro",
                "msg": "Informe o nome da tag."
            }, status=400)

        nova = TagsBrinquedos.objects.create(nome_tags=nome)
        return JsonResponse({
            "status": "sucesso",
            "msg": "Tag criada com sucesso.",
            "id": nova.id,
            "nome": nova.nome_tags,
        })


from django.utils.timesince import timesince
from django.utils import timezone

from .forms import ImagensSiteForm

MAX_BANNERS = 5


class BannerAdminView(AdminOnlyMixin, View):
    template_name = "gestao/banner_adm.html"

    def get(self, request):
        imagens_site = ImagensSite.objects.all()
        total = imagens_site.count()
        limite_restante = max(0, MAX_BANNERS - total)

        for banner in imagens_site:
            if banner.atualizado and banner.atualizado != banner.criacao:
                dias = timesince(banner.atualizado, timezone.now())
                banner.status_atualizacao = f'Atualizado há {dias}'
            else:
                banner.status_atualizacao = 'Nunca foi alterado'

        form = ImagensSiteForm()

        return render(request, self.template_name, {
            'imagens_site': imagens_site,
            'form': form,
            'limite_restante': limite_restante,
            'max_banners': MAX_BANNERS,
        })

    def post(self, request):
        # =============================
        # ATUALIZAÇÃO DE BANNER
        # =============================
        update_id = request.POST.get('update_id')
        imagem_update = request.FILES.get('imagem')

        if update_id and imagem_update:
            banner = get_object_or_404(ImagensSite, pk=update_id)
            banner.imagem = imagem_update
            banner.atualizado = timezone.now()
            banner.save()

            messages.success(request, 'Banner atualizado com sucesso.')
            return redirect('banner_adm')

        # =============================
        # UPLOAD DE NOVOS BANNERS
        # =============================
        imagens = request.FILES.getlist('imagens')

        if not imagens:
            messages.warning(request, 'Nenhuma imagem selecionada.')
            return redirect('banner_adm')

        total_atual = ImagensSite.objects.count()
        restante = MAX_BANNERS - total_atual

        if restante <= 0:
            messages.error(
                request,
                f'Limite máximo de {MAX_BANNERS} banners atingido.'
            )
            return redirect('banner_adm')

        if len(imagens) > restante:
            messages.error(
                request,
                f'Você só pode adicionar mais {restante} banner(s).'
            )
            return redirect('banner_adm')

        for imagem in imagens:
            ImagensSite.objects.create(imagem=imagem)

        messages.success(request, 'Banner(s) adicionados com sucesso.')
        return redirect('banner_adm')


class BannerDeleteView(AdminOnlyMixin, View):

    def post(self, request, pk):
        banner = get_object_or_404(ImagensSite, pk=pk)
        banner.delete()
        messages.success(request, 'Banner removido com sucesso.')
        return redirect('banner_adm')


from collections import defaultdict
from datetime import timedelta
from decimal import Decimal

from django.db.models import Sum
from django.db.models.functions import TruncDate
from django.shortcuts import render
from django.urls import reverse
from django.utils import timezone
from django.views import View


class DashboardAdminView(AdminOnlyMixin, View):
    template_name = "gestao/dashboard.html"

    def get(self, request):
        filtro = request.GET.get("filtro", "geral")
        agora = timezone.now()

        if filtro == "7dias":
            data_inicio = agora - timedelta(days=7)
        elif filtro == "30dias":
            data_inicio = agora - timedelta(days=30)
        elif filtro == "ano":
            data_inicio = agora.replace(
                month=1,
                day=1,
                hour=0,
                minute=0,
                second=0,
                microsecond=0,
            )
        else:
            filtro = "geral"
            data_inicio = None

        clientes_qs = ClientePerfil.objects.select_related("user").filter(
            user__is_staff=False,
            user__is_superuser=False,
        )

        if data_inicio:
            clientes_qs = clientes_qs.filter(
                criado_em__gte=data_inicio
            )

        total_clientes = clientes_qs.count()

        pedidos_qs = Pedido.objects.all()

        if data_inicio:
            pedidos_qs = pedidos_qs.filter(
                criacao__gte=data_inicio
            )

        total_pedidos = pedidos_qs.count()

        pedidos_finalizados_qs = pedidos_qs.filter(
            status="finalizado"
        )

        pedidos_finalizados = pedidos_finalizados_qs.count()

        taxa_conversao = (
            pedidos_finalizados / total_pedidos * 100
            if total_pedidos
            else 0
        )

        vendas_total = (
                pedidos_finalizados_qs.aggregate(
                    total=Sum("total_liquido")
                ).get("total")
                or Decimal("0.00")
        )

        vendas_total_formatado = (
            f"R$ {vendas_total:,.2f}"
            .replace(",", "X")
            .replace(".", ",")
            .replace("X", ".")
        )

        labels = []
        vendas_data = []

        vendas_agrupadas = (
            pedidos_finalizados_qs
            .exclude(criacao__isnull=True)
            .annotate(data=TruncDate("criacao"))
            .values("data")
            .annotate(total=Sum("total_liquido"))
            .order_by("data")
        )

        if filtro in ("geral", "ano"):
            vendas_por_mes = defaultdict(Decimal)

            for item in vendas_agrupadas:
                if not item["data"]:
                    continue

                mes = item["data"].strftime("%m/%Y")
                total = item["total"] or Decimal("0.00")
                vendas_por_mes[mes] += total

            labels = list(vendas_por_mes.keys())
            vendas_data = [
                float(valor)
                for valor in vendas_por_mes.values()
            ]

        else:
            for item in vendas_agrupadas:
                if not item["data"]:
                    continue

                labels.append(
                    item["data"].strftime("%d/%m")
                )

                vendas_data.append(
                    float(item["total"] or Decimal("0.00"))
                )

        # ------------------------------------------------------------
        # ESTATÍSTICAS DE ACESSOS
        # Agora fazem parte do dashboard e respeitam o mesmo filtro.
        # ------------------------------------------------------------
        brinquedos_clicks = BrinquedoClick.objects.all()
        combos_clicks = ComboClick.objects.all()
        promocoes_clicks = PromocaoClick.objects.all()
        categorias_clicks = CategoriaClick.objects.all()

        if data_inicio:
            brinquedos_clicks = brinquedos_clicks.filter(criacao__gte=data_inicio)
            combos_clicks = combos_clicks.filter(criacao__gte=data_inicio)
            promocoes_clicks = promocoes_clicks.filter(criacao__gte=data_inicio)
            categorias_clicks = categorias_clicks.filter(criacao__gte=data_inicio)

        top_brinquedos = (
            brinquedos_clicks
            .values("brinquedo_clicado__nome_brinquedo")
            .annotate(total=Sum("quantidade_click"))
            .order_by("-total")[:20]
        )
        top_combos = (
            combos_clicks
            .values("descricao_combo")
            .annotate(total=Sum("quantidade_click"))
            .order_by("-total")[:20]
        )
        top_promocoes = (
            promocoes_clicks
            .values("descricao_promocao")
            .annotate(total=Sum("quantidade_click"))
            .order_by("-total")[:20]
        )
        top_categorias = (
            categorias_clicks
            .values("nome_categoria")
            .annotate(total=Sum("quantidade_click"))
            .order_by("-total")[:20]
        )

        total_brinquedo_clicks = (
                brinquedos_clicks.aggregate(total=Sum("quantidade_click"))["total"]
                or 0
        )
        total_combo_clicks = (
                combos_clicks.aggregate(total=Sum("quantidade_click"))["total"]
                or 0
        )
        total_promocao_clicks = (
                promocoes_clicks.aggregate(total=Sum("quantidade_click"))["total"]
                or 0
        )
        total_categoria_clicks = (
                categorias_clicks.aggregate(total=Sum("quantidade_click"))["total"]
                or 0
        )
        total_geral = (
                total_brinquedo_clicks
                + total_combo_clicks
                + total_promocao_clicks
                + total_categoria_clicks
        )

        crescimento_por_dia = defaultdict(int)
        for queryset in (
                brinquedos_clicks,
                combos_clicks,
                promocoes_clicks,
                categorias_clicks,
        ):
            dados_diarios = (
                queryset
                .exclude(criacao__isnull=True)
                .annotate(dia=TruncDate("criacao"))
                .values("dia")
                .annotate(total=Sum("quantidade_click"))
                .order_by("dia")
            )
            for item in dados_diarios:
                if item["dia"]:
                    crescimento_por_dia[item["dia"]] += item["total"] or 0

        crescimento_diario = [
            {"dia": dia, "total": total}
            for dia, total in sorted(
                crescimento_por_dia.items(),
                key=lambda item: item[0],
                reverse=True,
            )[:15]
        ]

        context = {
            "filtro": filtro,
            "total_clientes": total_clientes,
            "total_pedidos": total_pedidos,
            "pedidos_finalizados": pedidos_finalizados,
            "taxa_conversao": f"{taxa_conversao:.1f}%",
            "vendas_total": vendas_total_formatado,
            "chart_labels": labels,
            "chart_data": vendas_data,
            "top_brinquedos": top_brinquedos,
            "top_combos": top_combos,
            "top_promocoes": top_promocoes,
            "top_categorias": top_categorias,
            "total_brinquedo_clicks": total_brinquedo_clicks,
            "total_combo_clicks": total_combo_clicks,
            "total_promocao_clicks": total_promocao_clicks,
            "total_categoria_clicks": total_categoria_clicks,
            "total_geral": total_geral,
            "crescimento_diario": crescimento_diario,
        }

        return render(
            request,
            self.template_name,
            context,
        )


from django.http import HttpResponseForbidden
from django.db.models.functions import TruncDate


class EstatisticasGeraisView(AdminOnlyMixin, View):
    def get(self, request):
        filtro = request.GET.get("filtro", "geral")
        return redirect(f"{reverse('dashboards')}?filtro={filtro}#estatisticas-acessos")


class ManutencaoAdminView(AdminOnlyMixin, View):
    """
    Central de atendimento das solicitações de manutenção.

    A tela:
    - pesquisa por protocolo, cliente, equipamento, contato, cidade e problema;
    - filtra por status e período;
    - valida o formato do telefone antes de montar links de ligação/WhatsApp;
    - usa o telefone informado na solicitação e, como reserva, o telefone do perfil;
    - permite atualizar o status pela própria tela;
    - evita N+1 com select_related/prefetch_related.
    """

    template_name = "gestao/manutencao_adm.html"
    ITENS_POR_PAGINA = 12
    STATUS_VALIDOS = dict(Manutencao.STATUS_CHOICES)

    # Texto usado no e-mail de aviso enviado ao cliente quando o status muda.
    STATUS_MENSAGEM_CLIENTE = {
        "P": "sua solicitação voltou para a fila de pendentes",
        "A": "nossa equipe técnica já está com o atendimento em andamento",
        "C": "seu atendimento foi concluído",
        "X": "sua solicitação foi cancelada",
    }

    @staticmethod
    def _nome_cliente(manutencao):
        perfil = manutencao.usuario
        user = perfil.user

        candidatos = [
            perfil.nome_completo,
            user.get_full_name(),
            user.username,
        ]
        return next(
            (str(valor).strip() for valor in candidatos if valor and str(valor).strip()),
            f"Cliente #{perfil.pk}",
        )

    @staticmethod
    def _iniciais(nome):
        partes = [parte for parte in (nome or "").split() if parte]
        if not partes:
            return "CL"
        if len(partes) == 1:
            return partes[0][:2].upper()
        return f"{partes[0][0]}{partes[-1][0]}".upper()

    @staticmethod
    def _normalizar_telefone(valor):
        """
        Aceita telefone nacional com DDD ou telefone com código do Brasil.

        Isto valida o FORMATO necessário para links tel: e wa.me. Não existe
        verificação pública confiável, sem API oficial, para confirmar se o
        número realmente possui uma conta ativa no WhatsApp.
        """
        import re

        original = (valor or "").strip()
        digitos = re.sub(r"\D", "", original)

        if digitos.startswith("00"):
            digitos = digitos[2:]

        if digitos.startswith("55") and len(digitos) in (12, 13):
            nacional = digitos[2:]
        elif len(digitos) in (10, 11):
            nacional = digitos
            digitos = f"55{digitos}"
        else:
            return {
                "original": original,
                "valido": False,
                "internacional": "",
                "formatado": original or "Não informado",
                "motivo": "Informe DDD + número, com 10 ou 11 dígitos.",
            }

        ddd = nacional[:2]
        numero = nacional[2:]

        # Impede DDD iniciado em zero e números locais incompletos.
        if not ddd.isdigit() or ddd.startswith("0") or len(numero) not in (8, 9):
            return {
                "original": original,
                "valido": False,
                "internacional": "",
                "formatado": original or "Não informado",
                "motivo": "DDD ou quantidade de dígitos inválida.",
            }

        if len(numero) == 9:
            formatado = f"({ddd}) {numero[:5]}-{numero[5:]}"
        else:
            formatado = f"({ddd}) {numero[:4]}-{numero[4:]}"

        return {
            "original": original,
            "valido": True,
            "internacional": digitos,
            "formatado": formatado,
            "motivo": "Formato válido para ligação e abertura do WhatsApp.",
        }

    @staticmethod
    def _email_valido(email):
        from django.core.exceptions import ValidationError
        from django.core.validators import validate_email

        email = (email or "").strip()
        if not email:
            return False

        try:
            validate_email(email)
        except ValidationError:
            return False
        return True

    @staticmethod
    def _endereco_completo(manutencao):
        linha_principal = ", ".join(
            parte for parte in [
                (manutencao.endereco or "").strip(),
                (manutencao.numero or "").strip(),
            ]
            if parte
        )

        if manutencao.complemento:
            linha_principal = ", ".join(
                parte for parte in [
                    linha_principal,
                    manutencao.complemento.strip(),
                ]
                if parte
            )

        linha_local = " - ".join(
            parte for parte in [
                (manutencao.bairro or "").strip(),
                "/".join(
                    parte for parte in [
                        (manutencao.cidade or "").strip(),
                        (manutencao.estado or "").strip(),
                    ]
                    if parte
                ),
            ]
            if parte
        )

        endereco = ", ".join(
            parte for parte in [linha_principal, linha_local] if parte
        )

        if manutencao.cep:
            endereco = f"{endereco} • CEP {manutencao.cep}" if endereco else f"CEP {manutencao.cep}"

        return endereco or "Endereço não informado"

    def _preparar_manutencao(self, manutencao):
        from django.utils import timezone
        from urllib.parse import quote, urlencode

        manutencao.cliente_nome = self._nome_cliente(manutencao)
        manutencao.cliente_iniciais = self._iniciais(manutencao.cliente_nome)
        manutencao.cliente_username = manutencao.usuario.user.username
        manutencao.cliente_email = (manutencao.usuario.user.email or "").strip()
        manutencao.email_valido = self._email_valido(manutencao.cliente_email)

        telefone_solicitacao = (manutencao.telefone_contato or "").strip()
        telefone_perfil = (manutencao.usuario.telefone or "").strip()
        telefone_escolhido = telefone_solicitacao or telefone_perfil

        telefone = self._normalizar_telefone(telefone_escolhido)
        manutencao.telefone_exibicao = telefone["formatado"]
        manutencao.telefone_valido = telefone["valido"]
        manutencao.telefone_motivo = telefone["motivo"]
        manutencao.telefone_origem = (
            "Informado nesta solicitação"
            if telefone_solicitacao
            else "Telefone salvo no perfil"
            if telefone_perfil
            else "Não informado"
        )

        equipamento = manutencao.nome_equipamento
        protocolo = f"MAN-{manutencao.pk:05d}"

        mensagem_whatsapp = (
            f"Olá, {manutencao.cliente_nome}. "
            f"Aqui é da Lazer & Sport Brinquedos. "
            f"Estamos entrando em contato sobre a solicitação {protocolo}, "
            f"referente ao equipamento {equipamento}."
        )

        if telefone["valido"]:
            manutencao.telefone_url = f"tel:+{telefone['internacional']}"
            manutencao.whatsapp_url = (
                f"https://wa.me/{telefone['internacional']}"
                f"?text={quote(mensagem_whatsapp)}"
            )
        else:
            manutencao.telefone_url = ""
            manutencao.whatsapp_url = ""

        if manutencao.email_valido:
            assunto = f"Lazer & Sport | Manutenção {protocolo}"
            corpo = (
                f"Olá, {manutencao.cliente_nome}.\n\n"
                f"Estamos entrando em contato sobre a solicitação {protocolo}, "
                f"referente ao equipamento {equipamento}.\n\n"
                "Atenciosamente,\nLazer & Sport Brinquedos"
            )
            manutencao.email_url = (
                f"mailto:{manutencao.cliente_email}?"
                f"{urlencode({'subject': assunto, 'body': corpo})}"
            )
        else:
            manutencao.email_url = ""

        manutencao.endereco_completo = self._endereco_completo(manutencao)
        manutencao.mapa_url = (
            "https://www.google.com/maps/search/?api=1&query="
            f"{quote(manutencao.endereco_completo)}"
            if manutencao.endereco_completo != "Endereço não informado"
            else ""
        )

        agora = timezone.now()
        idade = agora - manutencao.criado_em
        horas = max(0, int(idade.total_seconds() // 3600))
        dias = horas // 24

        if horas < 1:
            manutencao.tempo_aberto = "Aberta há poucos minutos"
        elif horas < 24:
            manutencao.tempo_aberto = f"Aberta há {horas}h"
        elif dias == 1:
            manutencao.tempo_aberto = "Aberta há 1 dia"
        else:
            manutencao.tempo_aberto = f"Aberta há {dias} dias"

        manutencao.precisa_atencao = (
                manutencao.status in {"P", "A"} and horas >= 72
        )
        manutencao.atencao_moderada = (
                manutencao.status in {"P", "A"} and 24 <= horas < 72
        )

        if manutencao.precisa_atencao:
            manutencao.prioridade_texto = "Atenção: mais de 3 dias"
        elif manutencao.atencao_moderada:
            manutencao.prioridade_texto = "Aguardando há mais de 24h"
        else:
            manutencao.prioridade_texto = ""

        manutencao.protocolo = protocolo
        manutencao.imagens_cache = list(manutencao.imagens.all())
        manutencao.total_imagens = len(manutencao.imagens_cache)

        return manutencao

    def _queryset_filtrado(self, request):
        from datetime import timedelta
        from django.db.models import Case, IntegerField, Q, Value, When
        from django.utils import timezone

        qs = (
            Manutencao.objects
            .select_related("brinquedo", "usuario__user")
            .prefetch_related("imagens")
        )

        busca = (request.GET.get("q") or "").strip()
        status = (request.GET.get("status") or "").strip().upper()
        periodo = (request.GET.get("periodo") or "").strip()
        ordem = (request.GET.get("ordem") or "recentes").strip()

        if busca:
            filtro = (
                    Q(usuario__nome_completo__icontains=busca)
                    | Q(usuario__user__username__icontains=busca)
                    | Q(usuario__user__first_name__icontains=busca)
                    | Q(usuario__user__last_name__icontains=busca)
                    | Q(usuario__user__email__icontains=busca)
                    | Q(usuario__telefone__icontains=busca)
                    | Q(telefone_contato__icontains=busca)
                    | Q(brinquedo__nome_brinquedo__icontains=busca)
                    | Q(brinquedo_descricao_livre__icontains=busca)
                    | Q(descricao__icontains=busca)
                    | Q(cidade__icontains=busca)
                    | Q(estado__icontains=busca)
                    | Q(cep__icontains=busca)
            )
            busca_protocolo = busca.upper().replace("MAN-", "").lstrip("0")
            if busca_protocolo.isdigit():
                filtro |= Q(pk=int(busca_protocolo))
            qs = qs.filter(filtro)

        if status in self.STATUS_VALIDOS:
            qs = qs.filter(status=status)
        else:
            status = ""

        periodos = {
            "hoje": timedelta(days=1),
            "7d": timedelta(days=7),
            "30d": timedelta(days=30),
            "90d": timedelta(days=90),
        }
        if periodo in periodos:
            qs = qs.filter(criado_em__gte=timezone.now() - periodos[periodo])
        else:
            periodo = ""

        if ordem == "antigas":
            qs = qs.order_by("criado_em")
        elif ordem == "atualizadas":
            qs = qs.order_by("-atualizada_em", "-criado_em")
        elif ordem == "prioridade":
            qs = (
                qs.annotate(
                    _ordem_status=Case(
                        When(status="P", then=Value(0)),
                        When(status="A", then=Value(1)),
                        When(status="C", then=Value(2)),
                        default=Value(3),
                        output_field=IntegerField(),
                    )
                )
                .order_by("_ordem_status", "criado_em")
            )
        else:
            ordem = "recentes"
            qs = qs.order_by("-criado_em")

        filtros = {
            "q": busca,
            "status": status,
            "periodo": periodo,
            "ordem": ordem,
        }
        return qs, filtros

    def get(self, request):
        from datetime import timedelta
        from django.core.paginator import Paginator
        from django.db.models import Count, Q
        from django.utils import timezone

        base = Manutencao.objects.all()
        limite_atencao = timezone.now() - timedelta(days=3)

        metricas = base.aggregate(
            total=Count("id"),
            pendentes=Count("id", filter=Q(status="P")),
            andamento=Count("id", filter=Q(status="A")),
            concluidas=Count("id", filter=Q(status="C")),
            canceladas=Count("id", filter=Q(status="X")),
            atencao=Count(
                "id",
                filter=Q(
                    status__in=["P", "A"],
                    criado_em__lte=limite_atencao,
                ),
            ),
        )

        qs, filtros = self._queryset_filtrado(request)
        paginator = Paginator(qs, self.ITENS_POR_PAGINA)
        page_obj = paginator.get_page(request.GET.get("page"))

        manutencoes_preparadas = [
            self._preparar_manutencao(item)
            for item in page_obj.object_list
        ]
        page_obj.object_list = manutencoes_preparadas

        query_sem_pagina = request.GET.copy()
        query_sem_pagina.pop("page", None)

        contexto = {
            "manutencoes": page_obj,
            "page_obj": page_obj,
            "metricas": metricas,
            "filtros": filtros,
            "status_choices": Manutencao.STATUS_CHOICES,
            "querystring_sem_pagina": query_sem_pagina.urlencode(),
            "total_filtrado": paginator.count,
        }
        return render(request, self.template_name, contexto)

    def _notificar_mudanca_status(self, manutencao, novo_status):
        """
        Avisa o cliente por e-mail que o status do atendimento mudou.

        Nunca deve derrubar a requisição que atualizou o status -- qualquer
        problema de envio só é registrado no log e devolvido pro chamador
        decidir se avisa o administrador. Retorna:
        - True: e-mail enviado.
        - False: havia e-mail válido, mas o envio falhou (SMTP fora do
          ar, credencial ausente/errada, etc.) -- vale avisar o admin.
        - None: cliente não tem e-mail válido cadastrado -- não é uma
          falha, só não tinha pra quem mandar.
        """
        from django.core.mail import EmailMessage

        from .email_utils import remetente, responder_para

        email = (manutencao.usuario.user.email or "").strip()
        if not email or not self._email_valido(email):
            return None

        try:
            protocolo = f"MAN-{manutencao.pk:05d}"
            rotulo_status = self.STATUS_VALIDOS.get(novo_status, novo_status)
            explicacao = self.STATUS_MENSAGEM_CLIENTE.get(
                novo_status, f"o status mudou para {rotulo_status}",
            )
            nome_cliente = self._nome_cliente(manutencao)

            assunto = f"Lazer & Sport | Atualização da manutenção {protocolo}"
            corpo = (
                f"Olá, {nome_cliente}.\n\n"
                f"Sua solicitação de manutenção {protocolo} "
                f"({manutencao.nome_equipamento}) foi atualizada: {explicacao}.\n\n"
                f"Novo status: {rotulo_status}\n\n"
                "Se tiver dúvidas, é só responder este e-mail ou chamar a "
                "gente no WhatsApp.\n\n"
                "Atenciosamente,\nEquipe técnica Lazer & Sport Brinquedos"
            )

            # O corpo promete "é só responder este e-mail": sem Reply-To
            # a resposta caía na conta do SMTP e ninguém lia.
            mensagem = EmailMessage(
                subject=assunto,
                body=corpo,
                from_email=remetente(),
                to=[email],
                reply_to=responder_para(),
            )
            enviados = mensagem.send(fail_silently=False)
            # send devolve quantas mensagens foram entregues ao backend --
            # 0 também conta como falha, mesmo sem exceção.
            return bool(enviados)
        except Exception:
            logging.getLogger(__name__).exception(
                "Falha ao enviar e-mail de atualização de status "
                "(manutenção %s, novo status %s)",
                getattr(manutencao, "pk", None), novo_status,
            )
            return False

    def post(self, request):
        """
        Atualiza o status de uma manutenção a partir das ações rápidas do
        card ou do seletor dentro do modal.

        Qualquer falha inesperada (id inválido, corrida entre duas
        atualizações simultâneas, etc.) é capturada e vira uma mensagem
        amigável -- nunca deve estourar como erro 500 pro administrador.
        """
        from django.db import transaction
        from django.utils.http import url_has_allowed_host_and_scheme

        def montar_proxima_url(manutencao_id=None):
            destino = request.POST.get("next") or request.path

            if not url_has_allowed_host_and_scheme(
                    destino,
                    allowed_hosts={request.get_host()},
                    require_https=request.is_secure(),
            ):
                destino = request.path

            if manutencao_id:
                separador = "&" if "?" in destino else "?"
                destino = f"{destino}{separador}foco={manutencao_id}"

            return destino

        manutencao_id_bruto = request.POST.get("manutencao_id")
        novo_status = (request.POST.get("status") or "").strip().upper()

        try:
            manutencao_id = int(manutencao_id_bruto)
        except (TypeError, ValueError):
            messages.error(request, "Solicitação de manutenção inválida.")
            return redirect(montar_proxima_url())

        if novo_status not in self.STATUS_VALIDOS:
            messages.error(request, "Selecione um status válido.")
            return redirect(montar_proxima_url(manutencao_id))

        try:
            cliente_para_notificar = None

            with transaction.atomic():
                # IMPORTANTE: o Postgres proíbe "FOR UPDATE" no lado anulável
                # de um LEFT OUTER JOIN. Pra não depender de saber de cor
                # quais FKs são opcionais (e não ser pego de surpresa de
                # novo se o schema mudar), o lock aqui NÃO usa nenhum
                # select_related -- trava só a linha da Manutencao, sem
                # join nenhum. Os dados de usuario/user/brinquedo usados
                # logo abaixo (nome_equipamento, notificação por e-mail)
                # são buscados em consultas lazy separadas, já fora do
                # risco de outer join -- 1 ou 2 queries extras pequenas,
                # sem custo real numa ação de clique único.
                manutencao = (
                    Manutencao.objects
                    .select_for_update()
                    .get(pk=manutencao_id)
                )

                status_anterior = manutencao.status
                if status_anterior == novo_status:
                    messages.info(
                        request,
                        f"{manutencao.nome_equipamento} já está com esse status.",
                    )
                else:
                    manutencao.status = novo_status
                    manutencao.save(
                        update_fields=["status", "atualizada_em"]
                    )
                    messages.success(
                        request,
                        (
                            f"Manutenção MAN-{manutencao.pk:05d} atualizada: "
                            f"{self.STATUS_VALIDOS[status_anterior]} → "
                            f"{self.STATUS_VALIDOS[novo_status]}."
                        ),
                    )
                    # Guardamos a instância pra avisar o cliente só depois
                    # do commit -- o e-mail é I/O externo e não deve
                    # segurar o lock da linha nem desfazer a atualização
                    # se o envio falhar.
                    cliente_para_notificar = manutencao

            if cliente_para_notificar is not None:
                enviado = self._notificar_mudanca_status(
                    cliente_para_notificar, novo_status,
                )
                if enviado is False:
                    messages.warning(
                        request,
                        "Status atualizado, mas não foi possível avisar o "
                        "cliente por e-mail agora. Confira as configurações "
                        "de e-mail do servidor.",
                    )

        except Manutencao.DoesNotExist:
            messages.error(request, "A manutenção informada não foi encontrada.")

        except Exception:
            # Rede instável, corrida com outra aba, etc. -- nunca deixa
            # vazar como erro 500; o administrador só tenta de novo.
            logging.getLogger(__name__).exception(
                "Falha ao atualizar status da manutenção %s", manutencao_id,
            )
            messages.error(
                request,
                "Não foi possível atualizar o status agora. Tente novamente "
                "em instantes.",
            )

        return redirect(montar_proxima_url(manutencao_id))


class UserAdminView(AdminOnlyMixin, View):
    template_name = "gestao/users_adm.html"
    #: "faça a paginação a cada 18 usuários por página"
    POR_PAGINA = 24

    def get(self, request):
        from . import presenca

        busca = request.GET.get("q", "").strip()
        tipo = request.GET.get("tipo", "todos")
        # O contador tocado na faixa "Agora" (Online, Ativos hoje, Em 7 dias...):
        # a MESMA regra dos números do topo, aplicada no banco -- a lista é
        # paginada, então o filtro não pode ser feito só na página que veio.
        filtro_presenca = request.GET.get("presenca", "")
        if filtro_presenca not in presenca.GRUPOS:
            filtro_presenca = ""
        # `presenca`: o selo "Online agora / Visto há 2 h" de cada linha sai
        # do mesmo SELECT (core/presenca.py), sem uma consulta por conta. E
        # `_tem_funcao` (a conta tem função de equipe no painel?) vai anotado
        # na mesma consulta: a linha diz Admin, Equipe ou Cliente pela MESMA
        # regra da faixa "Agora" e da ficha -- antes a lista olhava só o
        # `is_staff`, e quem era da equipe por função saía como "Cliente".
        from .presenca import tem_funcao_de_equipe

        usuarios = (
            User.objects.select_related("perfil", "presenca")
            # a foto do Google de quem entrou com ele (core.presenca.foto_da_conta)
            .prefetch_related("socialaccount_set")
            .annotate(_tem_funcao=tem_funcao_de_equipe())
            .order_by("-date_joined", "-pk")
        )
        if busca:
            usuarios = usuarios.filter(
                Q(username__icontains=busca)
                | Q(email__icontains=busca)
                | Q(first_name__icontains=busca)
                | Q(last_name__icontains=busca)
                | Q(perfil__nome_completo__icontains=busca)
            )
        if tipo == "admins":
            usuarios = usuarios.filter(is_staff=True)
        elif tipo == "clientes":
            usuarios = usuarios.filter(is_staff=False)
        elif tipo == "inativos":
            usuarios = usuarios.filter(is_active=False)
        if filtro_presenca:
            usuarios = usuarios.filter(presenca.filtro_do_grupo(filtro_presenca))

        # 18 por página. `get_page` não levanta: página que não existe (o
        # link antigo, a lista que encolheu) cai na última; texto no lugar do
        # número, na primeira. Os filtros viajam em todo link do paginador.
        pagina = Paginator(usuarios, self.POR_PAGINA).get_page(request.GET.get("page"))
        query = request.GET.copy()
        query.pop("page", None)
        query_sem_presenca = query.copy()
        query_sem_presenca.pop("presenca", None)
        achadas = pagina.paginator.count
        frases = presenca.FRASE_DO_GRUPO.get(filtro_presenca)

        # Os quatro números do topo. A tela sempre os desenhou; a view
        # nunca os mandou, e o resumo aparecia com as quatro caixas vazias.
        # A contagem é do cadastro inteiro, e não do filtro: "quantos
        # administradores existem" não muda porque alguém digitou uma busca.
        contagem = User.objects.aggregate(
            total=Count("id"),
            admins=Count("id", filter=Q(is_staff=True)),
            inativos=Count("id", filter=Q(is_active=False)),
        )

        # A escolha da oferta viaja junto da tela. O modal abre completo e
        # instantâneo, mesmo depois de navegação suave; não há um segundo GET
        # para descobrir combos, promoções ou cupons enquanto o cliente espera.
        agora = timezone.now()
        ofertas_contas = {
            "promocao": [
                {"id": item.pk, "rotulo": item.descricao}
                for item in Promocoes.objects.vigentes()
                .order_by("descricao")[:100]
            ],
            "combo": [
                {"id": item.pk, "rotulo": item.descricao}
                for item in Combos.objects.filter(ativo=True)
                .order_by("descricao")[:100]
            ],
            "cupom": [
                {
                    "id": item.pk,
                    "rotulo": (
                        f"{item.codigo} — {item.desconto_percentual:.0f}%"
                        + (" · público" if item.todos_usuarios else " · exclusivo")
                    ),
                }
                for item in Cupom.objects.filter(ativo=True)
                .filter(
                    Q(data_expiracao__isnull=True)
                    | Q(data_expiracao__gt=agora)
                )
                .order_by("codigo")[:100]
            ],
        }

        return render(request, self.template_name, {
            "usuarios": pagina.object_list,
            "pagina": pagina,
            "paginas": list(pagina.paginator.get_elided_page_range(pagina.number, on_each_side=1, on_ends=1)),
            "query_sem_pagina": query.urlencode(),
            "query_sem_presenca": query_sem_presenca.urlencode(),
            "filtro_presenca": filtro_presenca,
            "filtro_presenca_frase": (frases[0] if achadas == 1 else frases[1]) if frases else "",
            "busca": busca,
            "tipo": tipo,
            "total_usuarios": contagem["total"],
            "total_admins": contagem["admins"],
            "total_clientes": contagem["total"] - contagem["admins"],
            "total_inativos": contagem["inativos"],
            "ofertas_contas": ofertas_contas,
        })

    @transaction.atomic
    def post(self, request):
        acao = request.POST.get("acao", "salvar")
        usuario_id = request.POST.get("usuario_id")
        usuario = get_object_or_404(User, pk=usuario_id) if usuario_id else None

        if acao == "oferta":
            if not usuario or usuario.is_staff or not usuario.is_active:
                return JsonResponse({
                    "status": "erro",
                    "msg": "A oferta só pode ser enviada para uma conta de cliente ativa.",
                }, status=400)

            from sistema_interno.campanhas import (
                ErroCampanha,
                criar_campanha_para_conta,
            )

            try:
                campanha = criar_campanha_para_conta(
                    tipo=(request.POST.get("tipo") or "").strip(),
                    objeto_id=(request.POST.get("objeto") or "").strip(),
                    email=request.POST.get("email") == "1",
                    whatsapp=request.POST.get("whatsapp") == "1",
                    usuario=request.user,
                    conta_id=usuario.pk,
                )
            except ErroCampanha as erro:
                return JsonResponse({
                    "status": "erro", "msg": str(erro),
                }, status=400)

            # o e-mail sai agora, sem prender o clique (sistema_interno/fila_de_emails.py)
            from sistema_interno.fila_de_emails import disparar_agora

            transaction.on_commit(disparar_agora)
            return JsonResponse({
                "status": "sucesso",
                "msg": "Oferta preparada para " + " e ".join([
                    texto for ativo, texto in (
                        (campanha.canal_email, "envio por e-mail"),
                        (campanha.canal_whatsapp, "confirmação no WhatsApp"),
                    ) if ativo
                ]) + ".",
                "detalhe": reverse(
                    "campanha_detalhe", args=[campanha.token]
                ),
                "total": campanha.total_destinatarios,
            }, status=201)

        if acao in {"alternar", "excluir"}:
            if not usuario or usuario.is_superuser or usuario == request.user:
                messages.error(request, "Esse usuário é protegido e não pode ser alterado.")
                return redirect("clients")
            if acao == "alternar":
                novo_status = (request.POST.get("novo_status") or "").strip()
                if novo_status not in {"0", "1"}:
                    messages.error(request, "Escolha o novo status da conta.")
                    return redirect("clients")
                vai_ativar = novo_status == "1"
                confirmacao = (request.POST.get("confirmacao") or "").strip().upper()
                esperada = "ATIVAR" if vai_ativar else "INATIVAR"
                if confirmacao != esperada:
                    messages.error(
                        request,
                        f"Confirme a ação pelo botão {esperada} da janela.",
                    )
                    return redirect("clients")

                # Estado desejado, não inversão: repetir o mesmo POST por
                # engano nunca reativa uma conta que seria inativada.
                usuario.is_active = vai_ativar
                usuario.save(update_fields=["is_active"])
                messages.success(
                    request,
                    "Conta reativada com sucesso."
                    if vai_ativar else
                    "Conta inativada. O login foi bloqueado e o histórico preservado.",
                )
            else:
                confirmacao = (
                    request.POST.get("confirmacao_exclusao") or ""
                ).strip().upper()
                if confirmacao != "EXCLUIR":
                    messages.error(
                        request,
                        "Digite EXCLUIR na janela para confirmar a remoção.",
                    )
                    return redirect("clients")
                usuario.delete()
                messages.success(request, "Usuário excluído com sucesso.")
            return redirect("clients")

        username = request.POST.get("username", "").strip()
        nome = request.POST.get("nome_completo", "").strip()
        telefone = request.POST.get("telefone", "").strip()
        senha = request.POST.get("password", "")
        is_staff = request.POST.get("is_staff") == "on"

        if not username:
            messages.error(request, "Informe o nome de usuário.")
            return redirect("clients")
        if User.objects.filter(username__iexact=username).exclude(pk=getattr(usuario, "pk", None)).exists():
            messages.error(request, "Esse nome de usuário já está em uso.")
            return redirect("clients")
        # O e-mail pela regra das contas (contas/emails.py): normalizado e
        # livre em TODAS as contas -- principal e endereços do allauth, sem
        # diferença de maiúsculas ou variante. Quem grava é a equipe.
        from contas.emails import EmailIndisponivel, mensagem_de, validar_email_de_conta
        try:
            email = validar_email_de_conta(
                request.POST.get("email", ""), usuario=usuario, pela_equipe=True,
            )
        except EmailIndisponivel as exc:
            messages.error(
                request,
                "Esse e-mail já está em uso em outra conta." if exc.code == "em_uso" else mensagem_de(exc),
            )
            return redirect("clients")
        if not usuario and not senha:
            messages.error(request, "Informe uma senha para o novo usuário.")
            return redirect("clients")
        if senha:
            from contas.senhas import validar_senha

            futura = usuario or User(username=username, email=email)
            erros_senha = validar_senha(senha, futura)
            if erros_senha:
                messages.error(request, "Senha fraca: " + " ".join(erros_senha))
                return redirect("clients")
        if usuario and usuario.is_superuser and not is_staff:
            messages.error(request, "Não é possível remover a permissão do superusuário.")
            return redirect("clients")

        if not usuario:
            usuario = User(username=username)
        usuario.username = username
        usuario.email = email
        usuario.is_staff = is_staff or usuario.is_superuser
        usuario.is_active = request.POST.get("is_active") == "on"
        if senha:
            usuario.set_password(senha)
        usuario.save()
        from contas.emails import sincronizar_enderecos

        sincronizar_enderecos(usuario)
        perfil, _ = ClientePerfil.objects.get_or_create(user=usuario)
        perfil.nome_completo = nome or None
        perfil.telefone = telefone or None
        try:
            perfil.full_clean()
        except Exception as exc:
            transaction.set_rollback(True)
            messages.error(request, "Não foi possível salvar o perfil: " + "; ".join(getattr(exc, "messages", [str(exc)])))
            return redirect("clients")
        perfil.save()
        messages.success(request, "Usuário atualizado." if usuario_id else "Usuário criado com sucesso.")
        return redirect("clients")


from django.views.generic import TemplateView
from django.db.models import Sum, Count
from django.utils.timezone import now
from datetime import datetime

from .models import Venda


class RelatorioVendasView(LoginRequiredMixin, TemplateView):
    template_name = "gestao/relatoriov_adm.html"

    def get_context_data(self, **kwargs):
        context = super().get_context_data(**kwargs)

        vendas = Venda.objects.filter(confirmado=True)

        data_inicio = self.request.GET.get('data_inicio')
        data_fim = self.request.GET.get('data_fim')
        forma_pagamento = self.request.GET.get('forma_pagamento')

        if data_inicio:
            vendas = vendas.filter(criacao__date__gte=data_inicio)

        if data_fim:
            vendas = vendas.filter(criacao__date__lte=data_fim)

        if forma_pagamento:
            vendas = vendas.filter(forma_pagamento=forma_pagamento)

        context['total_vendas'] = vendas.count()
        context['total_valor'] = vendas.aggregate(
            total=Sum('valor_pago')
        )['total'] or 0

        # `orcamento`: a venda do orçamento pago 100% (a ponta mora no
        # sistema_interno.Orcamento.venda) -- o relatório mostra o número dele.
        context['vendas'] = vendas.select_related('pedido', 'orcamento').order_by('-criacao')

        context['formas_pagamento'] = [
            ('pix', 'PIX'),
            ('cartao', 'Cartão'),
            ('boleto', 'Boleto'),
            ('dinheiro', 'Dinheiro'),
            ('whatsapp', 'WhatsApp'),
        ]

        context['filtros'] = {
            'data_inicio': data_inicio or '',
            'data_fim': data_fim or '',
            'forma_pagamento': forma_pagamento or '',
        }

        return context


from .forms import ManutencaoForm
from .models import Manutencao

from django.contrib.auth.decorators import login_required
from .models import ItemCarrinho, Carrinho

# Cupons só podem ser usados quando o carrinho contém pelo menos um
# brinquedo avulso ou uma peça de reposição. Combos e promoções, sozinhos,
# não liberam o campo nem a aplicação do desconto.
CUPOM_MODELOS_PERMITIDOS = frozenset({
    "brinquedos",
    "pecasreposicao",
})


def _carrinho_permite_cupom(carrinho):
    return carrinho.itens.filter(
        content_type__model__in=CUPOM_MODELOS_PERMITIDOS
    ).exists()


def _invalidar_pagamento_pendente(carrinho):
    """
    Um QR Code/token de pagamento representa uma composição e um valor
    específicos. Qualquer mudança comercial no carrinho invalida a cobrança
    anterior para impedir que ela seja reutilizada com outro total.
    """
    if carrinho.mp_payment_id:
        carrinho.mp_payment_id = None
        carrinho.save(update_fields=["mp_payment_id"])


def _remover_cupom_se_nao_permitido(carrinho):
    if carrinho.cupom_id and not _carrinho_permite_cupom(carrinho):
        carrinho.cupom = None
        carrinho.mp_payment_id = None
        carrinho.save(update_fields=["cupom", "mp_payment_id"])
        return True
    return False


#: Os tipos que a URL do carrinho aceita (`/carrinho/adicionar/<tipo>/<id>/`).
TIPOS_DO_CARRINHO = ('brinquedo', 'combo', 'promocao', 'peca')

#: O nome do tipo na folha de quantidade (ls-carrinho-rapido.js).
ROTULOS_DO_CARRINHO = {
    'brinquedo': 'Brinquedo',
    'combo': 'Combo',
    'promocao': 'Promoção',
    'peca': 'Peça de reposição',
}


def _item_vendavel(tipo, object_id):
    """O produto que pode ir para o carrinho -- ou 404.

    A REGRA MORA AQUI, E SÓ AQUI. O "adicionar" e a prévia da folha de
    quantidade (`previa_do_carrinho`) fazem a mesma pergunta; com a regra
    copiada nos dois, um dia a prévia mostraria o preço de algo que o
    carrinho recusa (ou o contrário).

    O botão só aparece para o que está à venda, mas a pergunta precisa
    existir no servidor: uma requisição feita à mão não pode pôr no
    carrinho um item só de orçamento.

      * brinquedo: ativo, marcado para a loja e com preço;
      * promoção: no ar, dentro da validade e com preço (a de brinde ou
        condição é "Pedir orçamento", não vai para o carrinho);
      * combo: ativo (o desligado sumiu da vitrine);
      * peça: a da vitrine (`PecasReposicao.da_vitrine`) e com preço. Item
        de manutenção nunca: o preço dele é custo interno, e a prévia o
        mostraria como oferta. Peça sem preço é "sob consulta" -- no
        carrinho ela entrava valendo R$ 0,00.

    Tipo desconhecido devolve None (quem chama responde 400).
    """
    if tipo == 'brinquedo':
        return get_object_or_404(
            Brinquedos,
            id=object_id,
            ativo=True,
            exibir_na_loja=True,
            valor_brinquedo__isnull=False,
            valor_brinquedo__gt=0,
        )
    if tipo == 'promocao':
        return get_object_or_404(
            Promocoes.objects.vigentes().select_related('brinquedos'),
            id=object_id,
            preco_promocao__isnull=False,
            preco_promocao__gt=0,
        )
    if tipo == 'combo':
        return get_object_or_404(Combos, id=object_id, ativo=True)
    if tipo == 'peca':
        return get_object_or_404(
            PecasReposicao.da_vitrine().prefetch_related('imagem_peca_reposicao'),
            id=object_id,
            preco_venda__isnull=False,
            preco_venda__gt=0,
        )
    return None


def _foto_do_item(tipo, objeto):
    """A foto do card do produto (a mesma URL e a mesma largura da Loja).

    Mesma URL do card: na maioria das vezes o navegador já a tem, e a
    folha abre com a foto na hora.
    """
    from .fotos import reduzir_imagem, url_da_imagem

    if tipo == 'brinquedo':
        imagem = objeto.imagem_brinquedo
    elif tipo == 'combo':
        imagem = objeto.imagem_combo
    elif tipo == 'promocao':
        imagem = objeto.imagem_promocao or (
            objeto.brinquedos.imagem_brinquedo if objeto.brinquedos_id else None
        )
    else:
        principal = objeto.imagem_principal
        imagem = principal.imagem if principal else None
    return reduzir_imagem(url_da_imagem(imagem), 720) if imagem else ""


def _previa_do_item(tipo, objeto):
    """Nome, foto e preço unitário do produto, como o carrinho cobraria.

    O preço sai de `ItemCarrinho.preco_unitario` -- a mesma conta do
    carrinho, do pedido e do pagamento (a promoção vale o preço dela; o
    adesivo não muda o preço) --, num item que não é gravado.
    """
    from .formatos import dinheiro

    preco = Decimal(ItemCarrinho(item=objeto).preco_unitario or 0).quantize(Decimal('0.01'))
    return {
        'tipo': tipo,
        'id': objeto.pk,
        # o kit eletrônico vai ao carrinho como o produto que ele é (LEIA-ME
        # 107), mas a folha diz o que ele é
        'rotulo': 'Kit eletrônico' if getattr(objeto, 'eh_kit', False) else ROTULOS_DO_CARRINHO[tipo],
        'nome': str(objeto),
        'foto': _foto_do_item(tipo, objeto),
        'preco_unitario': f'{preco:.2f}',
        'preco_unitario_formatado': dinheiro(preco, prefixo='R$'),
    }


from django.views.decorators.cache import never_cache
from django.views.decorators.http import require_GET


@require_GET
@never_cache
def previa_do_carrinho(request, tipo, object_id):
    """O que a folha de quantidade mostra antes de pôr no carrinho.

    Só o que a vitrine já mostra a qualquer visitante (nome, foto e
    preço), mais se a pessoa entrou na conta: sem conta, a folha já abre
    pedindo para entrar, em vez de deixar escolher a quantidade e só
    então recusar. A conta da equipe nem chega aqui (o endereço é de
    compra: `LojaSomenteDeClienteMiddleware`).
    """
    if tipo not in TIPOS_DO_CARRINHO:
        return JsonResponse({'sucesso': False, 'erro': 'Tipo inválido'}, status=400)
    try:
        objeto = _item_vendavel(tipo, object_id)
    except Http404:
        return JsonResponse(
            {'sucesso': False, 'erro': 'Este item não está à venda no momento.'},
            status=404,
        )
    return JsonResponse({
        'sucesso': True,
        'logado': request.user.is_authenticated,
        'item': _previa_do_item(tipo, objeto),
    })


@require_POST
def adicionar_ao_carrinho(request, tipo, object_id):
    try:
        return _adicionar_ao_carrinho(request, tipo, object_id)
    except Http404:
        return JsonResponse(
            {'sucesso': False, 'erro': 'Este item não está à venda no momento.'},
            status=404,
        )
    except Exception as erro:
        logging.getLogger(__name__).exception("Carrinho: erro ao adicionar %s %s", tipo, object_id)
        return JsonResponse(
            {
                'sucesso': False,
                'erro': (
                    'Não conseguimos adicionar agora. Tente de novo em instantes '
                    'ou fale com a gente no WhatsApp (11) 96056-3135. '
                    f'(código {type(erro).__name__})'
                ),
            },
            status=500,
        )


def _adicionar_ao_carrinho(request, tipo, object_id):
    if not request.user.is_authenticated:
        return JsonResponse({'erro': 'Você precisa fazer login'}, status=403)

    if not hasattr(request.user, 'perfil'):
        return JsonResponse({'erro': 'Usuário inválido'}, status=403)

    # ⭐ quantidade vinda do input
    try:
        quantidade = int(request.POST.get('quantidade', 1))
        if quantidade < 1:
            quantidade = 1
    except (ValueError, TypeError):
        quantidade = 1

    cliente = request.user.perfil
    carrinho = checkout.carrinho_do_cliente(cliente)

    if tipo not in TIPOS_DO_CARRINHO:
        return JsonResponse({'erro': 'Tipo inválido'}, status=400)

    objeto = _item_vendavel(tipo, object_id)
    content_type = ContentType.objects.get_for_model(objeto)

    # o adesivo escolhido na página (só um dos adesivos do produto vale): a equipe sabe qual foi
    # pedido, e o mesmo produto com outro adesivo é outra linha do carrinho
    adesivo = ""
    if tipo == 'brinquedo':
        pedido = (request.POST.get('adesivo') or "").strip()
        if pedido:
            adesivo = objeto.variantes_adesivo.filter(ativo=True, nome=pedido).values_list("nome", flat=True).first() or ""

    # COM OU SEM SISTEMA DE FICHA (LEIA-ME-V10, seção 150): só a máquina que
    # oferece a opção. Pedido para quem não oferece (um POST feito à mão), a
    # linha entra SEM -- o servidor nunca soma um acréscimo que a página não
    # podia ter oferecido.
    com_ficha = False
    if tipo == 'brinquedo' and (request.POST.get('ficha') or "").strip().lower() in ("1", "com", "sim", "true", "on"):
        from sistema_interno import moedeiro

        com_ficha = moedeiro.oferece(objeto)

    item, created = ItemCarrinho.objects.get_or_create(
        carrinho=carrinho,
        content_type=content_type,
        object_id=objeto.id,
        adesivo=adesivo,
        com_ficha=com_ficha,
        defaults={'quantidade': quantidade}
    )

    if not created:
        item.quantidade += quantidade
        item.save(update_fields=["quantidade"])

    # o "quando" da ida ao carrinho, para os gráficos do painel (core/interacoes.py)
    # Daqui para baixo é acessório: o item JÁ ESTÁ no carrinho. Nada aqui
    # pode virar "Não foi possível adicionar" para quem está comprando.
    try:
        from .interacoes import ida_ao_carrinho

        ida_ao_carrinho(tipo, objeto.id, quantidade)
    except Exception:
        logging.getLogger(__name__).exception("Carrinho: falha ao registrar a ida ao carrinho (%s %s)", tipo, objeto.id)

    _invalidar_pagamento_pendente(carrinho)

    # O "pronto" da folha (ls-carrinho-rapido.js): quantos itens e quanto
    # dá o carrinho agora -- o mesmo "Produtos" da tela do carrinho
    # (com o cupom, sem o frete). Os itens vêm numa leva só.
    from .formatos import dinheiro

    carrinho = (
        Carrinho.objects.select_related('cupom')
        .prefetch_related('itens__item')
        .get(pk=carrinho.pk)
    )
    total_itens = sum(linha.quantidade for linha in carrinho.itens.all())
    total_carrinho = carrinho.total_liquido

    try:
        previa = _previa_do_item(tipo, objeto)
    except Exception:
        logging.getLogger(__name__).exception("Carrinho: falha ao montar a prévia (%s %s)", tipo, objeto.id)
        previa = {'tipo': tipo, 'id': objeto.pk, 'nome': str(objeto)}
    if adesivo:
        previa['adesivo'] = adesivo
    if com_ficha:
        # o "pronto" da folha diz a escolha e o preço COM (o que foi gravado)
        previa['com_ficha'] = True
        previa['preco_unitario'] = f'{item.preco_unitario:.2f}'
        previa['preco_unitario_formatado'] = dinheiro(item.preco_unitario, prefixo='R$')

    return JsonResponse({
        'sucesso': True,
        'total_itens': total_itens,
        'quantidade': quantidade,
        'total_carrinho': f'{total_carrinho:.2f}',
        'total_carrinho_formatado': dinheiro(total_carrinho, prefixo='R$'),
        'item': previa,
    })


from django.views.decorators.http import require_POST


def _resumo_carrinho(carrinho):
    """O carrinho como a tela precisa dele, para atualizar sem recarregar.

    Cada ação do carrinho (quantidade, remover, limpar, cupom) devolve isto:
    a tela troca os números no lugar, sem buscar a página de novo.
    """
    carrinho = (
        Carrinho.objects.select_related("cupom").get(pk=carrinho.pk)
    )
    itens = list(carrinho.itens.select_related("content_type"))
    cupom = carrinho.cupom
    dinheiro = lambda valor: f"{(valor or Decimal('0')):.2f}"
    return {
        "vazio": not itens,
        "total_itens": sum(item.quantidade for item in itens),
        "produtos": len(itens),
        "itens": {
            str(item.id): {
                "quantidade": item.quantidade,
                "preco_unitario": dinheiro(item.preco_unitario),
                "subtotal": dinheiro(item.subtotal),
            }
            for item in itens
        },
        "total_bruto": dinheiro(carrinho.total_bruto),
        "valor_desconto": dinheiro(carrinho.valor_desconto),
        "total_liquido": dinheiro(carrinho.total_liquido),
        "cupom": (
            {"codigo": cupom.codigo, "percentual": f"{cupom.desconto_percentual:g}"}
            if cupom else None
        ),
        "cupom_permitido": _carrinho_permite_cupom(carrinho),
    }


@login_required
@require_POST
def remover_item_carrinho(request):
    item_id = request.POST.get('item_id')

    try:
        item = ItemCarrinho.objects.get(
            id=item_id,
            carrinho__cliente=request.user.perfil
        )
        carrinho = item.carrinho
        item.delete()
        _remover_cupom_se_nao_permitido(carrinho)
        _invalidar_pagamento_pendente(carrinho)
        return JsonResponse({'status': 'success', 'carrinho': _resumo_carrinho(carrinho)})
    except ItemCarrinho.DoesNotExist:
        return JsonResponse({'status': 'error', 'message': 'Item não encontrado'}, status=404)


@login_required
@require_POST
def limpar_carrinho(request):
    carrinho = checkout.carrinho_do_cliente(request.user.perfil)
    carrinho.itens.all().delete()
    carrinho.cupom = None
    carrinho.mp_payment_id = None
    carrinho.save(update_fields=["cupom", "mp_payment_id"])

    return JsonResponse({'status': 'success', 'carrinho': _resumo_carrinho(carrinho)})


#: Rótulo e página de cada tipo de produto que entra no carrinho (o
#: `model` do ContentType).
TIPOS_NO_CARRINHO = {
    "brinquedos": ("Brinquedo", "brinquedo_detalhe"),
    "combos": ("Combo", "combo"),
    "promocoes": ("Promoção", "promocao"),
    "pecasreposicao": ("Peça de reposição", "reposicao_detalhe"),
}


def _itens_do_carrinho_com_foto(carrinho):
    """Os itens do carrinho com a miniatura, o tipo e a página de cada produto.

    A FOTO SAI DO MESMO LUGAR DO CARTÃO DA LOJA (LojaView._montar): a
    imagem do brinquedo, a do combo, a da promoção (ou a do brinquedo
    dela) e a primeira foto da peça. E sai sem uma consulta por linha:
    o `item` de cada linha é genérico (GenericForeignKey), e abrir um por
    um custava uma consulta por produto -- mais as fotos da peça e o
    brinquedo da promoção. Aqui são UMA consulta por tipo de produto,
    com o brinquedo da promoção e as fotos da peça já juntos.

    Os produtos vêm pelo `_base_manager`, como o GenericForeignKey faz
    sozinho: um gerenciador que filtrasse (só os ativos, por exemplo)
    deixaria a linha sem produto aqui e com produto no pagamento.
    """
    from django.contrib.contenttypes.prefetch import GenericPrefetch
    from django.db.models import Prefetch, prefetch_related_objects

    # No cache do próprio carrinho: os totais dele (`total_bruto`,
    # `total_liquido`...) somam `carrinho.itens.all()`, e passam a fazer a
    # conta na memória -- antes, cada total lido na tela relia os itens e
    # abria o produto de cada linha outra vez.
    prefetch_related_objects([carrinho], Prefetch(
        'itens',
        queryset=(
            ItemCarrinho.objects
            .select_related('content_type')
            .prefetch_related(GenericPrefetch('item', _produtos_com_foto()))
        ),
    ))
    itens = list(carrinho.itens.all())

    for linha in itens:
        _anotar_foto_e_pagina(linha, linha.item)

    return itens


def _produtos_com_foto():
    """Os tipos que entram no carrinho, cada um com o que a foto precisa."""
    return [
        Brinquedos._base_manager.all(),
        Combos._base_manager.all(),
        Promocoes._base_manager.select_related('brinquedos'),
        PecasReposicao._base_manager.prefetch_related('imagem_peca_reposicao'),
    ]


def _anotar_foto_e_pagina(linha, produto):
    """Põe na linha (do carrinho ou do pedido) a miniatura, o tipo e a página.

    A foto sai do mesmo lugar do cartão da loja: a imagem do brinquedo, a
    do combo, a da promoção (ou a do brinquedo dela) e a primeira foto da
    peça. Produto que saiu do catálogo fica sem foto e sem link.
    """
    modelo = linha.content_type.model if linha.content_type_id else ""
    rotulo, rota = TIPOS_NO_CARRINHO.get(modelo, ("Produto", None))
    # o kit eletrônico é um produto (LEIA-ME seção 107): a página é a dele, o rótulo diz o que é
    if isinstance(produto, Brinquedos) and produto.eh_kit:
        rotulo = "Kit eletrônico"
    linha.tipo_rotulo = rotulo
    linha.url_produto = reverse(rota, args=[linha.object_id]) if (rota and produto) else ""

    miniatura = None
    if isinstance(produto, Brinquedos):
        miniatura = produto.imagem_brinquedo
    elif isinstance(produto, Combos):
        miniatura = produto.imagem_combo
    elif isinstance(produto, Promocoes):
        miniatura = produto.imagem_promocao or (
            produto.brinquedos.imagem_brinquedo if produto.brinquedos_id else None
        )
    elif isinstance(produto, PecasReposicao):
        foto_principal = produto.imagem_principal
        miniatura = foto_principal.imagem if foto_principal else None
    # o campo vai para o template, que o reduz com `|foto` (Cloudinary)
    linha.miniatura = miniatura or ""


def _pedidos_com_foto(pedidos):
    """Os pedidos do cliente com a foto de cada item (Meus pedidos).

    É a terceira etapa da compra e mostra os mesmos produtos do carrinho,
    então mostra a mesma foto. O item do pedido guarda só a referência
    histórica do produto (`item_original`); abrir um por um custaria uma
    consulta por linha. Aqui são as mesmas consultas do carrinho: uma por
    tipo de produto, com 1 pedido ou com 50.
    """
    from django.contrib.contenttypes.prefetch import GenericPrefetch
    from django.db.models import Prefetch

    pedidos = list(pedidos.prefetch_related(Prefetch(
        'itens',
        queryset=(
            ItemPedido.objects
            .select_related('content_type')
            .prefetch_related(GenericPrefetch('item_original', _produtos_com_foto()))
            .order_by('id')
        ),
    )))
    for pedido in pedidos:
        for linha in pedido.itens.all():
            _anotar_foto_e_pagina(linha, linha.item_original)
    return pedidos


@method_decorator(_sem_cache, name="dispatch")
class CarrinhoView(LoginRequiredMixin, View):
    # A tela de entrar do site, e não a do allauth sem estilo.
    login_url = "login"

    def get(self, request):

        if not hasattr(request.user, 'perfil'):
            return redirect('home')

        cliente = request.user.perfil

        carrinho = checkout.carrinho_do_cliente(cliente)

        # Voltou depois de pagar? Confere as reservas deste carrinho no
        # Mercado Pago (rede de segurança do webhook). Carrinho vazio porque
        # a compra foi paga leva direto para Meus pedidos, como em qualquer
        # loja; com itens novos no carrinho, só avisa. Vem ANTES de montar
        # os itens: um Pix vencido devolve os itens ao carrinho aqui.
        pagos_agora = conferencia_pagamento.conferir_reservas_do_cliente(
            cliente, carrinho=carrinho,
        )
        itens = _itens_do_carrinho_com_foto(carrinho)
        carrinho_vazio = not itens
        pago = pagos_agora[0] if pagos_agora else (
            conferencia_pagamento.pago_recente_do_carrinho(carrinho, request)
            if carrinho_vazio else None
        )
        if pago:
            messages.success(
                request,
                f"Pagamento confirmado! O pedido #{pago.id} já está em Meus pedidos.",
            )
            if carrinho_vazio:
                return redirect(reverse("meus_pedidos") + "#pedidos")
        pagamento_em_andamento = conferencia_pagamento.reserva_em_andamento(carrinho)

        # Envio pelo site desligado: o carrinho é sempre retirada na fábrica.
        if carrinho.tipo_envio != "retirada":
            carrinho.tipo_envio = "retirada"
            carrinho.save(update_fields=["tipo_envio"])

        cupom_permitido = _carrinho_permite_cupom(carrinho)

        # Evita manter um desconto antigo caso o cliente tenha removido o
        # último produto elegível e deixado somente combos/promoções.
        if not cupom_permitido and carrinho.cupom_id:
            carrinho.cupom = None
            carrinho.mp_payment_id = None
            carrinho.save(update_fields=["cupom", "mp_payment_id"])

        context = {
            'carrinho': carrinho,
            'itens': itens,
            'cupom_permitido': cupom_permitido,
            'valor_frete': carrinho.valor_frete,
            'total_final': carrinho.total_final,
            'pagamento_em_andamento': pagamento_em_andamento,
        }
        # O cartão do carrinho (seções 99 e 185), pela mesma conta do pagamento
        # (os itens já estão na memória: nenhuma consulta a mais). O acréscimo
        # é o do carrinho inteiro -- 12%, nada (só itens "sem acréscimo") ou o
        # meio-termo de um carrinho misto --, para a tela refazer a conta
        # quando o cupom muda o total; até quantas vezes sem juros e o máximo.
        opcoes = checkout.opcoes_do_carrinho(carrinho)
        total = checkout.valor_monetario(carrinho.total_final) or Decimal("0.00")
        acrescimo = (opcoes[0]["total"] / total - 1) if opcoes and total > 0 else checkout.ACRESCIMO_CARTAO
        context.update({
            'acrescimo_cartao': f"{max(Decimal('0'), acrescimo):.6f}",
            'sem_juros_carrinho': checkout.sem_juros_ate(opcoes) if opcoes else checkout.SEM_JUROS_PADRAO,
            'maximo_carrinho': opcoes[-1]["parcelas"] if opcoes else checkout.PARCELAS_NO_MAXIMO,
        })

        return render(request, 'carrinho.html', context)


from django.views.decorators.csrf import csrf_exempt
import json
from .models import Carrinho, Frete
from .utils import calcular_frete_por_cep


@csrf_exempt
def calcular_frete(request):
    # Envio pelo site desligado (retirada na fábrica; frete por conta do
    # cliente). O endereço continua existindo para quem chamar, mas não há
    # mais cálculo nem cobrança de frete.
    return JsonResponse(
        {
            "status": "erro",
            "message": "O envio pelo site está desativado: a compra é retirada na fábrica e o frete é por conta do cliente.",
        },
        status=410,
    )


def _calcular_frete_antigo(request):
    if request.method != "POST":
        return JsonResponse({"status": "erro"})

    try:
        data = json.loads(request.body)
    except:
        return JsonResponse({"status": "erro"})

    cep = data.get("cep")
    rua = data.get("rua")
    bairro = data.get("bairro")
    cidade = data.get("cidade")
    estado = data.get("estado")
    numero = data.get("numero")

    if not cep:
        return JsonResponse({"status": "erro"})

    try:
        carrinho = checkout.carrinho_do_cliente(request.user.perfil)
    except Carrinho.DoesNotExist:
        return JsonResponse({"status": "erro"})

    # calcula frete
    valor_frete, distancia = calcular_frete_por_cep(cep, numero)

    valor_frete = Decimal(str(valor_frete))
    distancia = Decimal(str(distancia))

    # cria ou pega o frete do carrinho
    frete, _ = Frete.objects.get_or_create(carrinho=carrinho)

    # salva endereço
    frete.cep = cep
    frete.rua = rua
    frete.bairro = bairro
    frete.cidade = cidade
    frete.estado = estado
    frete.numero = numero

    # salva valores do frete
    frete.valor = valor_frete
    frete.distancia_km = distancia

    frete.save()
    # Calcular o frete é escolher a entrega: sem isto, quem tinha marcado
    # retirada antes e depois digitou o CEP pagava sem o frete.
    if carrinho.tipo_envio != "frete":
        carrinho.tipo_envio = "frete"
        carrinho.save(update_fields=["tipo_envio"])
    _invalidar_pagamento_pendente(carrinho)

    return JsonResponse({
        "status": "ok",
        "frete": float(valor_frete),
        "distancia": float(distancia),
        "total_final": float(carrinho.total_final)
    })


from django.views.decorators.http import require_POST


@require_POST
@login_required
def alterar_quantidade_item(request):
    try:
        data = json.loads(request.body)
    except json.JSONDecodeError:
        return JsonResponse(
            {"status": "error", "message": "Dados inválidos."},
            status=400,
        )

    item_id = data.get("item_id")
    try:
        delta = int(data.get("delta", 0))
    except (TypeError, ValueError):
        return JsonResponse(
            {"status": "error", "message": "Quantidade inválida."},
            status=400,
        )

    item = get_object_or_404(
        ItemCarrinho,
        id=item_id,
        carrinho__cliente=request.user.perfil,
    )
    carrinho = item.carrinho

    nova_qtd = item.quantidade + delta

    if nova_qtd <= 0:
        item.delete()
        _remover_cupom_se_nao_permitido(carrinho)
    else:
        item.quantidade = nova_qtd
        item.save(update_fields=["quantidade"])

    _invalidar_pagamento_pendente(carrinho)

    return JsonResponse({"status": "ok", "carrinho": _resumo_carrinho(carrinho)})


from django.views.decorators.http import require_POST
from django.contrib.auth.decorators import login_required


@login_required
@require_POST
def aplicar_cupom(request):
    try:
        data = json.loads(request.body)
    except json.JSONDecodeError:
        return JsonResponse({
            'status': 'error',
            'title': 'Erro',
            'message': 'Dados inválidos enviados'
        }, status=400)

    codigo = data.get('codigo', '').strip()

    if not codigo:
        return JsonResponse({
            'status': 'warning',
            'title': 'Cupom vazio',
            'message': 'Digite um código de cupom'
        })

    if not hasattr(request.user, 'perfil'):
        return JsonResponse({
            'status': 'error',
            'title': 'Erro',
            'message': 'Perfil do cliente não encontrado'
        }, status=400)

    carrinho = checkout.carrinho_do_cliente(request.user.perfil)

    if not carrinho:
        return JsonResponse({
            'status': 'error',
            'title': 'Carrinho vazio',
            'message': 'Crie um carrinho antes de aplicar o cupom'
        })

    if not carrinho.itens.exists():
        if carrinho.cupom_id:
            carrinho.cupom = None
            carrinho.save(update_fields=['cupom'])
        return JsonResponse({
            'status': 'warning',
            'title': 'Carrinho vazio',
            'message': 'Adicione um produto antes de usar um cupom.'
        })

    if not _carrinho_permite_cupom(carrinho):
        if carrinho.cupom_id:
            carrinho.cupom = None
            carrinho.save(update_fields=['cupom'])
        return JsonResponse({
            'status': 'warning',
            'title': 'Cupom não disponível',
            'message': (
                'Combos e promoções já possuem preço especial. '
                'Adicione um brinquedo ou uma peça de reposição '
                'para liberar o uso de cupom.'
            )
        }, status=400)

    try:
        cupom = Cupom.objects.get(codigo__iexact=codigo)
    except Cupom.DoesNotExist:
        return JsonResponse({
            'status': 'error',
            'title': 'Cupom inválido',
            'message': 'Este cupom não existe ou é inválido'
        })

    if not cupom.ativo or (cupom.quantidade_uso is not None and cupom.quantidade_uso < 1):
        return JsonResponse({
            'status': 'warning',
            'title': 'Cupom indisponível',
            'message': 'Este cupom está inativo ou esgotado.'
        })

    clientes_permitidos = cupom.cliente.all()
    if not cupom.todos_usuarios and not clientes_permitidos.filter(pk=request.user.perfil.pk).exists():
        return JsonResponse({
            'status': 'warning',
            'title': 'Cupom exclusivo',
            'message': 'Este cupom não está disponível para a sua conta.'
        })

    itens_brinquedo = [
        item.item for item in carrinho.itens.all()
        if isinstance(item.item, Brinquedos)
    ]
    if cupom.brinquedo_id and not any(item.pk == cupom.brinquedo_id for item in itens_brinquedo):
        return JsonResponse({
            'status': 'warning',
            'title': 'Produto não elegível',
            'message': 'Adicione o produto vinculado a este cupom ao carrinho.'
        })
    if cupom.categoria_id and not any(
        item.categorias_brinquedos.filter(pk=cupom.categoria_id).exists()
        for item in itens_brinquedo
    ):
        return JsonResponse({
            'status': 'warning',
            'title': 'Categoria não elegível',
            'message': 'Este cupom não se aplica aos produtos do carrinho.'
        })

    # 🔮 FUTURA REGRA: cupom primeira compra
    if codigo.lower() == 'newuser10':
        ja_comprou = Pedido.objects.filter(cliente=request.user.perfil).exists()
        if ja_comprou:
            return JsonResponse({
                'status': 'warning',
                'title': 'Cupom indisponível',
                'message': 'Este cupom é válido apenas na primeira compra'
            })

    carrinho.cupom = cupom
    carrinho.mp_payment_id = None
    carrinho.save(update_fields=['cupom', 'mp_payment_id'])

    return JsonResponse({
        'status': 'success',
        'title': 'Cupom aplicado',
        'message': f'Você economizou {cupom.desconto_percentual:g}% com o cupom {cupom.codigo}',
        'carrinho': _resumo_carrinho(carrinho),
    })


def salvar_cpf_carrinho(request):
    if request.method != "POST":
        return JsonResponse({"status": "erro"})

    try:
        data = json.loads(request.body)
        cpf = data.get("cpf")
    except:
        return JsonResponse({"status": "erro"})

    carrinho = checkout.carrinho_do_cliente(request.user.perfil)

    if not carrinho:
        return JsonResponse({"status": "erro"})

    carrinho.cpf_cnpj = cpf
    carrinho.save(update_fields=["cpf_cnpj"])

    return JsonResponse({"status": "ok"})


@method_decorator(_sem_cache, name="dispatch")
class PaymentView(LoginRequiredMixin, View):
    """Tela de checkout.

    Ela atende dois estados: carrinho ainda cheio (vai reservar ao gerar a
    cobrança) e reserva já aberta (carrinho vazio, pedido aguardando
    pagamento). O segundo é o que acontece quando o cliente fecha a aba com
    o Pix na tela e volta depois — antes disso, voltar para cá com o carrinho
    vazio jogava a pessoa para /carrinho sem explicação.
    """

    def get(self, request, carrinho_id):
        carrinho = get_object_or_404(
            Carrinho.objects.select_related("cliente__user", "frete"),
            id=carrinho_id,
            cliente__user=request.user,
        )

        try:
            pedido_id = int(request.GET.get("pedido_id") or 0) or None
        except (TypeError, ValueError):
            pedido_id = None
        destino_pedidos = reverse("meus_pedidos") + "#pedidos"

        # Com pedido_id na URL (gravado pelo JavaScript ao criar a cobrança),
        # retoma exatamente aquela reserva. Sem ele, ainda é permitido achar
        # a única reserva aberta para suportar links antigos do checkout.
        if pedido_id:
            reserva = (
                Pedido.objects
                .filter(
                    pk=pedido_id,
                    carrinho_origem=carrinho,
                    cliente__user=request.user,
                    status="aguardando_pagamento",
                )
                .first()
            )
        else:
            reserva = checkout.pedido_reservado_do_carrinho(carrinho)

        # Reserva com cobrança aberta: confere no provedor antes de desenhar
        # a tela. O webhook pode ter falhado, e o cliente não pode ficar
        # olhando um QR de algo já pago.
        if reserva and reserva.mp_payment_id and settings.MP_ACCESS_TOKEN:
            try:
                sdk = mercadopago.SDK(settings.MP_ACCESS_TOKEN)
                payment = sdk.payment().get(reserva.mp_payment_id).get("response") or {}
                status_pagamento = payment.get("status")

                if status_pagamento == "approved":
                    checkout.confirmar_pagamento(reserva, payment)
                    messages.success(
                        request,
                        f"Pagamento confirmado! O pedido #{reserva.id} já está em Meus pedidos.",
                    )
                    return redirect(destino_pedidos)

                if status_pagamento in checkout.STATUS_MORTOS:
                    checkout.expirar_reserva(
                        reserva,
                        f"checkout reaberto: {status_pagamento}",
                    )
                    reserva = None
            except checkout.PagamentoDivergente:
                payment_logger.critical(
                    "Pagamento divergente ao reabrir checkout pedido=%s",
                    reserva.id,
                )
            except Exception:
                payment_logger.exception(
                    "Falha ao retomar o pagamento do pedido %s",
                    reserva.id if reserva else None,
                )

        # Sem uma reserva aberta, só podemos considerar pago o pedido que a
        # própria aba está acompanhando. O carrinho é reutilizado entre
        # compras; buscar o "último pago" dele confunde uma compra antiga com
        # a tentativa atual e encerra o checkout antes de o cliente pagar.
        if not reserva and not carrinho.itens.exists():
            pedido_acompanhado = None
            if pedido_id:
                pedido_acompanhado = (
                    Pedido.objects
                    .filter(
                        pk=pedido_id,
                        carrinho_origem=carrinho,
                        status="pago",
                        cliente__user=request.user,
                    )
                    .first()
                )
            # Voltou para a tela de pagamento de uma compra que já foi paga
            # (pelo webhook, com a pessoa fora da tela): vai para os pedidos,
            # e não para um carrinho vazio sem explicação.
            pedido_acompanhado = (
                pedido_acompanhado
                or conferencia_pagamento.pago_recente_do_carrinho(carrinho, request)
            )
            if pedido_acompanhado:
                messages.success(
                    request,
                    f"Pagamento confirmado! O pedido #{pedido_acompanhado.id} já está em Meus pedidos.",
                )
                return redirect(destino_pedidos)
            return redirect("carrinho")

        # ==========================
        # 🔹 CRIAR OU ATUALIZAR FRETE
        # ==========================
        # Envio pelo site desligado: retirada na fábrica (o mesmo que a
        # reserva faz), para o total da tela bater com o do Pix/cartão.
        if carrinho.tipo_envio != "retirada" and not reserva:
            carrinho.tipo_envio = "retirada"
            carrinho.save(update_fields=["tipo_envio"])

        if carrinho.tipo_envio == "frete":
            frete, _ = Frete.objects.get_or_create(
                carrinho=carrinho,
                defaults={
                    "valor": Decimal("0.00"),
                    "cep": "",
                    "rua": "",
                    "bairro": "",
                    "cidade": "",
                    "estado": "",
                    "numero": "",
                },
            )
        else:
            frete = None

        # Com a reserva aberta os números vêm do pedido, que é o compromisso
        # real; o carrinho já está vazio e seus totais são zero.
        if reserva:
            itens = reserva.itens.all()
            total_bruto = reserva.total_bruto
            valor_desconto = reserva.valor_desconto
            total_liquido = reserva.total_liquido
            valor_frete = reserva.valor_frete or Decimal("0.00")
            total_final = reserva.total_final
        else:
            itens = carrinho.itens.select_related("content_type").all()
            total_bruto = carrinho.total_bruto
            valor_desconto = carrinho.valor_desconto
            total_liquido = carrinho.total_liquido
            valor_frete = frete.valor if frete else Decimal("0.00")
            total_final = carrinho.total_final

        # Abaixo do mínimo da conta o formulário de cartão fica vazio (não há
        # bandeira que aceite o valor); a tela avisa e oferece o Pix.
        cartao_minimo = conferencia_pagamento.minimo_do_cartao()

        context = {
            "carrinho": carrinho,
            "pedido_reservado": reserva,
            "itens": itens,
            "carrinho_vazio": not itens,
            "total_bruto": total_bruto,
            "valor_desconto": valor_desconto,
            "frete": valor_frete,
            "total_liquido": total_liquido,
            "total_final": total_final,
            "total_itens": len(itens) if isinstance(itens, list) else itens.count(),
            "somente_pix": not request.user.is_authenticated,
            "mp_public_key": settings.MP_PUBLIC_KEY,
            "acrescimo_cartao_pct": int(checkout.ACRESCIMO_CARTAO * 100),
            "cartao_minimo": cartao_minimo,
        }
        # Pix: o preço; cartão de crédito: + 12% (ou o preço, no item "sem
        # acréscimo"), sem juros até as vezes de cada item e com juros acima
        # (seções 98, 99 e 185): o cartão à vista é a 1x das opções
        opcoes = checkout.opcoes_do_pedido(reserva) if reserva else checkout.opcoes_do_carrinho(carrinho)
        total_cartao = opcoes[0]["total"] if opcoes else checkout.valor_no_cartao(total_final)
        context.update({
            "total_cartao": total_cartao,
            # o pedido todo "sem acréscimo": o cartão custa o mesmo que o Pix
            "cartao_igual_pix": bool(opcoes) and total_cartao == checkout.valor_monetario(total_final),
            "cartao_liberado": cartao_minimo is None or total_cartao >= cartao_minimo,
        })
        sem_juros = checkout.sem_juros_ate(opcoes)
        livre = checkout.opcao_escolhida(opcoes, sem_juros) or {"parcela": context["total_cartao"]}
        context.update({
            "opcoes_cartao": opcoes,
            "opcoes_cartao_json": [
                {"n": o["parcelas"], "total": f"{o['total']:.2f}", "parcela": f"{o['parcela']:.2f}",
                 "semJuros": o["sem_juros"]}
                for o in opcoes
            ],
            "sem_juros_ate": sem_juros,
            "valor_parcela_sem_juros": livre["parcela"],
            "max_parcelas": opcoes[-1]["parcelas"] if opcoes else 1,
            "com_juros": bool(opcoes) and not opcoes[-1]["sem_juros"],
            "juros_ao_mes_pct": (checkout._parcelas.juros_ao_mes() * 100).quantize(Decimal("0.01")),
        })
        # o boleto (seção 100): o aberto da reserva, ou o formulário preenchido
        # com o que já se sabe do cliente
        from . import boleto as regras_boleto

        if reserva and reserva.boleto_aberto:
            context["boleto_aberto"] = {
                "url": reserva.boleto_url,
                "linha": reserva.boleto_linha,
                "vencimento": (
                    timezone.localtime(reserva.boleto_vencimento).strftime("%d/%m/%Y")
                    if reserva.boleto_vencimento else ""
                ),
            }
        context["boleto_prefill"] = regras_boleto.preencher(request, carrinho)

        return render(request, "payment.html", context)


from decimal import Decimal
import uuid
from django.views.decorators.http import require_GET
from django.views.decorators.cache import never_cache

payment_logger = logging.getLogger("core.payment")


def _valor_monetario(valor):
    """Converte e fixa qualquer valor financeiro em duas casas decimais."""
    try:
        return Decimal(str(valor)).quantize(
            Decimal("0.01"),
            rounding=ROUND_HALF_UP,
        )
    except (InvalidOperation, TypeError, ValueError):
        return None


# _assinatura_carrinho e _pagamento_confere_com_carrinho foram para
# core/checkout.py, junto do resto do ciclo carrinho -> pedido.


def _carrinho_pagamento_do_usuario(request, carrinho_id):
    """Retorna somente um carrinho pertencente ao usuário autenticado."""
    return (
        Carrinho.objects
        .select_related("cliente__user", "frete")
        .prefetch_related("itens")
        .filter(id=carrinho_id, cliente__user=request.user)
        .first()
    )


def _mp_request_options(chave):
    options = mercadopago.config.RequestOptions()
    options.custom_headers = {"x-idempotency-key": str(chave)}
    return options


def _cancelar_pagamento_pendente_mp(sdk, payment_id):
    """
    Cancela uma cobrança ainda pendente antes de abrir outro meio de
    pagamento para o mesmo carrinho.
    """
    consulta = sdk.payment().get(str(payment_id))
    payment = consulta.get("response") or {}
    status = payment.get("status")

    if status == "approved":
        return "approved", payment

    if status not in {"pending", "in_process", "authorized"}:
        return status or "unknown", payment

    chave = uuid.uuid5(
        uuid.NAMESPACE_URL,
        f"lazersport:cancel:{payment_id}",
    )
    resposta = sdk.payment().update(
        str(payment_id),
        {"status": "cancelled"},
        _mp_request_options(chave),
    )
    payment_cancelado = resposta.get("response") or {}
    return payment_cancelado.get("status") or "unknown", payment_cancelado


def _mp_error_message(payment):
    causa = (payment.get("cause") or [{}])[0]
    return (
            causa.get("description")
            or causa.get("code")
            or payment.get("message")
            or payment.get("error")
            or "Mercado Pago recusou a solicitação."
    )


# O que o cliente lê quando o cartão não passa. O Mercado Pago devolve só um
# código (status_detail); sem tradução, a tela dizia "Pagamento recusado." e
# a pessoa não sabia se era o código de segurança, o limite ou o banco.
MOTIVOS_RECUSA_CARTAO = {
    "cc_rejected_bad_filled_card_number": "Confira o número do cartão.",
    "cc_rejected_bad_filled_date": "Confira a data de validade do cartão.",
    "cc_rejected_bad_filled_security_code": "Confira o código de segurança (CVV) do cartão.",
    "cc_rejected_bad_filled_other": "Confira os dados do cartão.",
    "cc_rejected_insufficient_amount": "O cartão não tem limite ou saldo suficiente.",
    "cc_rejected_call_for_authorize": "O banco pediu para você autorizar a compra. Ligue para o banco e tente de novo.",
    "cc_rejected_card_disabled": "O cartão está bloqueado ou inativo. Fale com o banco ou use outro cartão.",
    "cc_rejected_duplicated_payment": "Este pagamento já foi feito. Confira em Meus pedidos antes de tentar de novo.",
    "cc_rejected_high_risk": "O pagamento foi recusado pela análise de segurança. Tente o Pix ou outro cartão.",
    "cc_rejected_max_attempts": "Você atingiu o limite de tentativas. Use outro cartão ou o Pix.",
    "cc_rejected_invalid_installments": "Este cartão não aceita esse número de parcelas.",
    "cc_rejected_blacklist": "Não foi possível pagar com este cartão. Use outro cartão ou o Pix.",
    "cc_rejected_card_type_not_allowed": "Este tipo de cartão não é aceito aqui. Use outro cartão ou o Pix.",
    "cc_rejected_3ds_challenge": "A verificação do banco não foi concluída. Tente de novo.",
    "cc_rejected_3ds_mandatory": "Este cartão exige a verificação do banco. Tente de novo.",
    "cc_rejected_other_reason": "O banco recusou o pagamento. Use outro cartão ou o Pix.",
    "cc_amount_rate_limit_exceeded": "O cartão passou do limite de valor permitido. Use outro cartão ou o Pix.",
    "rejected_insufficient_data": "Faltaram dados do pagador. Confira CPF e e-mail.",
    "rejected_by_bank": "O banco recusou o pagamento. Use outro cartão ou o Pix.",
    "rejected_by_regulations": "O pagamento foi recusado por regras do banco. Use outro cartão ou o Pix.",
}


def _motivo_recusa_cartao(status_detail):
    return MOTIVOS_RECUSA_CARTAO.get(
        str(status_detail or ""),
        "O pagamento não foi aprovado. Confira os dados ou use outro cartão ou o Pix.",
    )


def _desafio_3ds(payment):
    """Dados para o banco pedir a confirmação do cliente (3DS), se pediu.

    Débito e parte dos créditos passam pela confirmação do banco: o
    Mercado Pago responde `pending` / `pending_challenge` e manda em
    `three_ds_info` o endereço da tela do banco e o pedido de desafio
    (creq). Quem desenha essa tela é o Status Screen Brick, no navegador.
    """
    if payment.get("status_detail") != "pending_challenge":
        return None
    info = payment.get("three_ds_info") or {}
    endereco = info.get("external_resource_url")
    creq = info.get("creq")
    if not endereco or not creq:
        return None
    return {"external_resource_url": endereco, "creq": creq}


def _mp_auth_error(status_code, payment):
    """Identifica rejeição da credencial sem depender de uma única tradução."""
    mensagem = " ".join(str(valor or "") for valor in (
        payment.get("error"),
        payment.get("message"),
        payment.get("status"),
    )).lower()
    return status_code in {401, 403} or any(termo in mensagem for termo in (
        "authorization",
        "access token",
        "unauthorized",
        "forbidden",
        "invalid token",
    ))


def _qrcode_base64(payload):
    """Desenha o PNG do QR a partir do payload copia-e-cola do Pix.

    O Mercado Pago normalmente devolve `qr_code_base64` pronto, mas nem
    sempre: em alguns retornos vem só o payload EMV em `qr_code`. Quando
    isso acontecia, o checkout morria em "O Mercado Pago não retornou um
    QR Code válido" mesmo com uma cobrança perfeitamente válida na mão.
    O código copia-e-cola é a fonte da verdade — o desenho é só uma
    representação dele, e podemos produzi-la aqui.
    """
    if not payload:
        return None

    try:
        import base64
        import io

        import qrcode
        from qrcode.constants import ERROR_CORRECT_M

        qr = qrcode.QRCode(
            version=None,
            # O payload do Pix é longo; M equilibra tolerância a falha e
            # densidade, mantendo o código legível na tela e impresso.
            error_correction=ERROR_CORRECT_M,
            box_size=8,
            border=2,
        )
        qr.add_data(payload)
        qr.make(fit=True)

        buffer = io.BytesIO()
        qr.make_image(fill_color="black", back_color="white").save(
            buffer,
            format="PNG",
        )
        return base64.b64encode(buffer.getvalue()).decode("ascii")
    except Exception:
        payment_logger.exception(
            "Falha ao desenhar o QR Code do Pix localmente."
        )
        return None


def _dados_pix(payment):
    transaction_data = (
        payment.get("point_of_interaction", {})
        .get("transaction_data", {})
    )

    copia_cola = transaction_data.get("qr_code")
    imagem = transaction_data.get("qr_code_base64")

    # Só desenha quando o provedor não mandou a imagem: refazer o desenho
    # de um QR que já veio pronto seria trabalho jogado fora.
    if not imagem and copia_cola:
        imagem = _qrcode_base64(copia_cola)
        if imagem:
            payment_logger.info(
                "QR Code do Pix desenhado localmente para o payment %s.",
                payment.get("id"),
            )

    return {
        "qr_code": imagem,
        "pix_copia_cola": copia_cola,
        "ticket_url": transaction_data.get("ticket_url"),
    }


# _forma_pagamento_mp, PagamentoDivergenteError e
# _finalizar_pagamento_aprovado foram substituidos por
# checkout.forma_pagamento_mp, checkout.PagamentoDivergente e
# checkout.confirmar_pagamento: o pedido nao nasce mais na aprovacao,
# ele ja existe desde a reserva e so muda de status.


def _url_meus_pedidos():
    return reverse("meus_pedidos") + "#pedidos"


# Quanto tempo um pagamento aprovado ainda rende aviso na tela.
JANELA_AVISO_PAGAMENTO_HORAS = 48


@login_required
@require_GET
@never_cache
def gerar_pix(request):
    """Reserva o pedido e devolve o Pix dele.

    A ordem importa: o carrinho vira pedido ANTES de a cobrança existir. Se o
    Mercado Pago falhar em seguida, a reserva é desfeita e os itens voltam
    para o carrinho — o cliente nunca fica sem carrinho e sem pedido.
    """
    carrinho = _carrinho_pagamento_do_usuario(
        request,
        request.GET.get("carrinho_id"),
    )

    if not carrinho:
        return JsonResponse(
            {"erro": "Carrinho inválido ou sem permissão."},
            status=404,
        )

    if not settings.MP_ACCESS_TOKEN:
        payment_logger.error("MP_ACCESS_TOKEN não configurado")
        return JsonResponse(
            {"erro": "Pagamento indisponível. Credencial não configurada."},
            status=503,
        )

    payer_email = (request.user.email or "").strip()
    if not payer_email:
        return JsonResponse(
            {"erro": "Cadastre um e-mail válido no seu perfil para pagar."},
            status=400,
        )

    sdk = mercadopago.SDK(settings.MP_ACCESS_TOKEN)

    # ------------------------------------------------------------------
    # 1. Já existe reserva aberta? Reaproveita a cobrança dela.
    # ------------------------------------------------------------------
    reserva = checkout.pedido_reservado_do_carrinho(carrinho)

    if reserva and reserva.mp_payment_id and not carrinho.itens.exists():
        resposta = _reaproveitar_cobranca(sdk, reserva)
        if resposta is not None:
            return resposta

    # A cobrança aberta não era um Pix (um boleto, seção 100): o cliente
    # trocou de forma de pagamento. Ela é cancelada antes -- duas cobranças
    # vivas para o mesmo pedido, uma delas acabaria paga e recusada.
    anterior = ""
    if reserva and reserva.mp_payment_id:
        anterior = str(reserva.mp_payment_id)
        resposta = _encerrar_cobranca_anterior(sdk, reserva)
        if resposta is not None:
            return resposta

    # ------------------------------------------------------------------
    # 2. Reserva o pedido a partir do carrinho.
    # ------------------------------------------------------------------
    try:
        pedido, _ = checkout.reservar_pedido(carrinho, usuario=request.user)
    except checkout.ReservaInvalida as exc:
        return JsonResponse({"erro": str(exc)}, status=400)
    except Exception:
        payment_logger.exception(
            "Falha ao reservar pedido do carrinho %s",
            carrinho.id,
        )
        return JsonResponse(
            {"erro": "Não foi possível iniciar o pagamento."},
            status=500,
        )

    total_final = _valor_monetario(pedido.total_final)

    payment_data = {
        "transaction_amount": float(total_final),
        "description": f"Lazer & Sport - Pedido #{pedido.id}",
        "payment_method_id": "pix",
        "external_reference": checkout.referencia_do_pedido(pedido),
        "notification_url": request.build_absolute_uri(reverse("webhook_mp")),
        "payer": {"email": payer_email},
        "metadata": {
            "cart_fingerprint": pedido.mp_fingerprint,
            "cart_total": f"{total_final:.2f}",
            "pedido_id": pedido.id,
        },
    }

    # A chave de idempotência inclui a reserva: uma nova reserva sempre gera
    # uma cobrança nova, e recarregar a página não gera duas.
    idempotency_key = uuid.uuid5(
        uuid.NAMESPACE_URL,
        f"lazersport:pix:pedido:{pedido.id}:{pedido.mp_fingerprint}"
        + (f":depois:{anterior}" if anterior else ""),
    )

    try:
        response = sdk.payment().create(
            payment_data,
            _mp_request_options(idempotency_key),
        )
    except Exception:
        payment_logger.exception(
            "Erro de comunicação ao criar Pix do pedido %s",
            pedido.id,
        )
        checkout.expirar_reserva(pedido, "falha de comunicação com o provedor")
        return JsonResponse(
            {"erro": "Não foi possível comunicar com o Mercado Pago."},
            status=502,
        )

    payment = response.get("response") or {}
    status_code = int(response.get("status") or 500)
    pix = _dados_pix(payment)

    recusado = (
        status_code not in {200, 201}
        or not payment.get("id")
        or not pix["pix_copia_cola"]
    )

    if recusado:
        payment_logger.error(
            "Mercado Pago recusou Pix pedido=%s http=%s resposta=%r",
            pedido.id,
            status_code,
            payment,
        )
        checkout.expirar_reserva(pedido, "cobrança recusada pelo provedor")

        if _mp_auth_error(status_code, payment):
            return JsonResponse(
                {
                    "erro": "Pagamento temporariamente indisponível.",
                    "detalhe": (
                        "A credencial do Mercado Pago não foi autorizada. "
                        "Verifique MP_ACCESS_TOKEN no ambiente de produção."
                    ),
                },
                status=503,
            )

        return JsonResponse(
            {
                "erro": "Não foi possível gerar o Pix.",
                "detalhe": _mp_error_message(payment),
            },
            status=400 if status_code < 500 else 502,
        )

    valor_retornado = _valor_monetario(payment.get("transaction_amount"))
    if valor_retornado != total_final:
        payment_logger.critical(
            "Pix com divergência de valor: pedido=%s esperado=%s retornado=%s",
            pedido.id,
            total_final,
            valor_retornado,
        )
        checkout.expirar_reserva(pedido, "divergência de valor na cobrança")
        return JsonResponse(
            {
                "erro": "Cobrança bloqueada por divergência de valor.",
                "detalhe": (
                    f"O pedido vale R$ {total_final:.2f}, mas o Mercado Pago "
                    f"retornou R$ {(valor_retornado or Decimal('0.00')):.2f}."
                ),
            },
            status=409,
        )

    pedido.mp_payment_id = str(payment["id"])
    pedido.mp_status = payment.get("status") or "pending"
    pedido.save(update_fields=["mp_payment_id", "mp_status", "atualizado"])

    Carrinho.objects.filter(pk=carrinho.pk).update(
        mp_payment_id=pedido.mp_payment_id,
    )

    return JsonResponse({
        **pix,
        "payment_id": payment["id"],
        "pedido_id": pedido.id,
        "status": payment.get("status"),
        "valor": f"{total_final:.2f}",
    })


def _encerrar_cobranca_anterior(sdk, reserva):
    """Cancela a cobrança pendente da reserva antes de abrir outra forma.

    Devolve None quando o caminho está livre, ou a resposta para o cliente:
    a cobrança já foi paga (confirma e manda para Meus pedidos) ou não pôde
    ser cancelada com segurança.
    """
    try:
        status_anterior, payment_anterior = _cancelar_pagamento_pendente_mp(sdk, reserva.mp_payment_id)
    except Exception:
        payment_logger.exception("Falha ao encerrar a cobrança anterior do pedido %s", reserva.id)
        return JsonResponse(
            {"erro": "Não foi possível encerrar o pagamento anterior. Tente de novo em instantes."},
            status=502,
        )

    if status_anterior == "approved":
        try:
            confirmado, _ = checkout.confirmar_pagamento(reserva, payment_anterior)
        except checkout.PagamentoDivergente as exc:
            return JsonResponse({"erro": "Pagamento aprovado com divergência.", "detalhe": str(exc)}, status=409)
        return JsonResponse({"pago": True, "pedido_id": confirmado.id, "redirect_url": _url_meus_pedidos()})

    if status_anterior not in checkout.STATUS_MORTOS:
        return JsonResponse(
            {"erro": "Já existe um pagamento em andamento. Não foi possível cancelá-lo com segurança."},
            status=409,
        )

    reserva.mp_payment_id = None
    reserva.save(update_fields=["mp_payment_id", "atualizado"])
    return None


def _resposta_do_boleto(pedido):
    return {
        "boleto": True,
        "url": pedido.boleto_url,
        "linha": pedido.boleto_linha,
        "vencimento": (
            timezone.localtime(pedido.boleto_vencimento).strftime("%d/%m/%Y")
            if pedido.boleto_vencimento else ""
        ),
        "pedido_id": pedido.id,
        "valor": f"{_valor_monetario(pedido.total_final):.2f}",
    }


@require_POST
def gerar_boleto(request):
    """Reserva o pedido e devolve o boleto dele (LEIA-ME seção 100).

    O boleto sai pelo preço do Pix (o total do pedido), à vista, vencendo em
    3 dias. Como no Pix: a reserva vem antes da cobrança e é desfeita se o
    Mercado Pago recusar; a cobrança aberta de outra forma é cancelada antes;
    abrir de novo devolve o MESMO boleto enquanto ele vale.
    """
    from . import boleto as regras_boleto

    if not request.user.is_authenticated:
        return JsonResponse({"erro": "Entre na sua conta para gerar o boleto."}, status=401)

    try:
        dados = json.loads(request.body.decode("utf-8") or "{}")
    except (ValueError, UnicodeDecodeError):
        return JsonResponse({"erro": "Dados inválidos."}, status=400)

    carrinho = _carrinho_pagamento_do_usuario(request, dados.get("carrinho_id"))
    if not carrinho:
        return JsonResponse({"erro": "Carrinho inválido ou sem permissão."}, status=404)

    if not settings.MP_ACCESS_TOKEN:
        payment_logger.error("MP_ACCESS_TOKEN não configurado")
        return JsonResponse({"erro": "Pagamento indisponível. Credencial não configurada."}, status=503)

    payer_email = (request.user.email or "").strip()
    if not payer_email:
        return JsonResponse({"erro": "Cadastre um e-mail válido no seu perfil para gerar o boleto."}, status=400)

    try:
        limpos = regras_boleto.validar(dados)
    except regras_boleto.DadosInvalidos as exc:
        return JsonResponse({"erro": str(exc), "campo": True}, status=400)

    sdk = mercadopago.SDK(settings.MP_ACCESS_TOKEN)
    reserva = checkout.pedido_reservado_do_carrinho(carrinho)

    # o mesmo boleto, enquanto ele vale
    if reserva and reserva.boleto_aberto and reserva.mp_payment_id and not carrinho.itens.exists():
        return JsonResponse(_resposta_do_boleto(reserva))

    anterior = ""
    if reserva and reserva.mp_payment_id:
        anterior = str(reserva.mp_payment_id)
        resposta = _encerrar_cobranca_anterior(sdk, reserva)
        if resposta is not None:
            return resposta

    try:
        pedido, _ = checkout.reservar_pedido(carrinho, usuario=request.user)
    except checkout.ReservaInvalida as exc:
        return JsonResponse({"erro": str(exc)}, status=400)
    except Exception:
        payment_logger.exception("Falha ao reservar pedido do carrinho %s (boleto)", carrinho.id)
        return JsonResponse({"erro": "Não foi possível iniciar o pagamento."}, status=500)

    total_final = _valor_monetario(pedido.total_final)
    vence = regras_boleto.vencimento()
    payment_data = {
        "transaction_amount": float(total_final),
        "description": f"Lazer & Sport - Pedido #{pedido.id}",
        "payment_method_id": regras_boleto.METODO,
        "date_of_expiration": regras_boleto.vencimento_mp(vence),
        "external_reference": checkout.referencia_do_pedido(pedido),
        "notification_url": request.build_absolute_uri(reverse("webhook_mp")),
        "payer": regras_boleto.pagador(payer_email, limpos),
        "metadata": {
            "cart_fingerprint": pedido.mp_fingerprint,
            "cart_total": f"{total_final:.2f}",
            "pedido_id": pedido.id,
        },
    }
    idempotency_key = uuid.uuid5(
        uuid.NAMESPACE_URL,
        f"lazersport:boleto:pedido:{pedido.id}:{pedido.mp_fingerprint}:{limpos['documento']}"
        + (f":depois:{anterior}" if anterior else ""),
    )

    try:
        response = sdk.payment().create(payment_data, _mp_request_options(idempotency_key))
    except Exception:
        payment_logger.exception("Erro de comunicação ao criar o boleto do pedido %s", pedido.id)
        checkout.expirar_reserva(pedido, "falha de comunicação com o provedor (boleto)")
        return JsonResponse({"erro": "Não foi possível comunicar com o Mercado Pago."}, status=502)

    payment = response.get("response") or {}
    status_code = int(response.get("status") or 500)
    info = regras_boleto.dados_da_resposta(payment)

    if status_code not in {200, 201} or not payment.get("id") or not info["url"]:
        payment_logger.error(
            "Mercado Pago recusou o boleto pedido=%s http=%s resposta=%r", pedido.id, status_code, payment,
        )
        checkout.expirar_reserva(pedido, "boleto recusado pelo provedor")
        if _mp_auth_error(status_code, payment):
            return JsonResponse({"erro": "Pagamento temporariamente indisponível."}, status=503)
        return JsonResponse(
            {"erro": "Não foi possível gerar o boleto.", "detalhe": _mp_error_message(payment)},
            status=400 if status_code < 500 else 502,
        )

    valor_retornado = _valor_monetario(payment.get("transaction_amount"))
    if valor_retornado != total_final:
        payment_logger.critical(
            "Boleto com divergência de valor: pedido=%s esperado=%s retornado=%s",
            pedido.id, total_final, valor_retornado,
        )
        checkout.expirar_reserva(pedido, "divergência de valor no boleto")
        return JsonResponse({"erro": "Cobrança bloqueada por divergência de valor."}, status=409)

    pedido.mp_payment_id = str(payment["id"])
    pedido.mp_status = payment.get("status") or "pending"
    pedido.boleto_url = info["url"][:500]
    pedido.boleto_linha = info["linha"][:80]
    pedido.boleto_vencimento = info["vencimento"] or vence
    pedido.save(update_fields=[
        "mp_payment_id", "mp_status", "boleto_url", "boleto_linha", "boleto_vencimento", "atualizado",
    ])
    Carrinho.objects.filter(pk=carrinho.pk).update(mp_payment_id=pedido.mp_payment_id, cpf_cnpj=limpos["documento"])

    from .notificacoes import enviar_boleto

    transaction.on_commit(lambda: enviar_boleto(pedido))
    return JsonResponse(_resposta_do_boleto(pedido))


def _reaproveitar_cobranca(sdk, pedido):
    """Devolve a cobrança já aberta do pedido, quando ela ainda serve.

    Três desfechos: já foi paga (confirma e manda para Meus Pedidos), ainda
    está viva (devolve o mesmo QR) ou morreu (devolve None para o chamador
    criar outra). Sem isto, atualizar a página de pagamento abriria uma
    cobrança nova a cada F5.
    """
    try:
        consulta = sdk.payment().get(str(pedido.mp_payment_id))
        payment = consulta.get("response") or {}
    except Exception:
        payment_logger.exception(
            "Falha ao consultar a cobrança do pedido %s",
            pedido.id,
        )
        return None

    status_pagamento = payment.get("status")

    if status_pagamento == "approved":
        try:
            confirmado, _ = checkout.confirmar_pagamento(pedido, payment)
        except checkout.PagamentoDivergente as exc:
            payment_logger.critical(
                "Cobrança aprovada divergente pedido=%s: %s",
                pedido.id,
                exc,
            )
            return JsonResponse(
                {"erro": "Pagamento aprovado com divergência.", "detalhe": str(exc)},
                status=409,
            )
        return JsonResponse({
            "pago": True,
            "pedido_id": confirmado.id,
            "redirect_url": _url_meus_pedidos(),
        })

    if status_pagamento in checkout.STATUS_MORTOS:
        checkout.expirar_reserva(pedido, f"cobrança {status_pagamento}")
        return None

    pix = _dados_pix(payment)
    if status_pagamento in checkout.STATUS_VIVOS and pix["pix_copia_cola"]:
        return JsonResponse({
            **pix,
            "payment_id": payment.get("id"),
            "pedido_id": pedido.id,
            "status": status_pagamento,
            "valor": f"{_valor_monetario(pedido.total_final):.2f}",
        })

    return None


from django.db import transaction
from django.views.decorators.http import require_GET
import json
import hmac
import hashlib
import os
import mercadopago

from django.conf import settings
from django.views.decorators.csrf import csrf_exempt
from django.db import transaction

from .models import Carrinho, Pedido, ItemPedido


@csrf_exempt
def webhook_mercadopago(request):
    if request.method != "POST":
        return HttpResponse(status=200)

    try:
        data = json.loads(request.body.decode("utf-8"))
    except Exception:
        return HttpResponse(status=200)

    if data.get("type") != "payment":
        return HttpResponse(status=200)

    payment_id = data.get("data", {}).get("id")
    if not payment_id:
        return HttpResponse(status=200)

    sdk = mercadopago.SDK(settings.MP_ACCESS_TOKEN)

    try:
        payment = sdk.payment().get(payment_id)["response"]
    except Exception:
        payment_logger.exception(
            "Webhook: falha ao consultar o pagamento %s",
            payment_id,
        )
        # 200 assim mesmo: repetir a notificação não conserta uma falha de
        # consulta, e devolver erro faria o Mercado Pago reenviar em laço.
        return HttpResponse(status=200)

    pedido = checkout.pedido_da_cobranca(payment)
    if not pedido:
        payment_logger.warning(
            "Webhook sem pedido correspondente: payment=%s referencia=%r",
            payment_id,
            payment.get("external_reference"),
        )
        return HttpResponse(status=200)

    status_pagamento = payment.get("status")

    # A cobrança morreu: os itens voltam para o carrinho em vez de o cliente
    # ficar com um pedido travado em "aguardando pagamento" para sempre.
    if status_pagamento in checkout.STATUS_MORTOS:
        checkout.expirar_reserva(pedido, f"webhook: {status_pagamento}")
        return HttpResponse(status=200)

    if status_pagamento != "approved":
        return HttpResponse(status=200)

    try:
        checkout.confirmar_pagamento(pedido, payment)
    except checkout.PagamentoDivergente as exc:
        payment_logger.critical(
            "Webhook ignorado por divergência: pedido=%s payment=%s "
            "valor_mp=%s valor_pedido=%s motivo=%s",
            pedido.id,
            payment_id,
            payment.get("transaction_amount"),
            pedido.total_final,
            exc,
        )
    except Exception:
        payment_logger.exception(
            "Webhook: falha ao confirmar o pedido %s",
            pedido.id,
        )

    return HttpResponse(status=200)


from django.http import JsonResponse
from django.db import transaction
import mercadopago


@login_required
@require_GET
@never_cache
def verificar_pagamento(request):
    """Consulta exclusivamente a cobrança do pedido informado pela aba.

    O carrinho não identifica uma compra: ele é reutilizado pelo cliente.
    Por isso ``pedido_id`` é obrigatório para o polling e todo acesso também
    é limitado ao carrinho e ao usuário autenticado.
    """
    carrinho_id = request.GET.get("carrinho_id")
    if not carrinho_id:
        return JsonResponse({
            "pago": False,
            "consulta_ok": False,
            "status": "invalid_request",
            "mensagem": "Carrinho não informado.",
        }, status=400)

    carrinho = _carrinho_pagamento_do_usuario(request, carrinho_id)
    if not carrinho:
        return JsonResponse({
            "pago": False,
            "consulta_ok": False,
            "status": "not_found",
            "mensagem": "Carrinho não encontrado.",
        }, status=404)

    pedido_id_bruto = request.GET.get("pedido_id")
    if not pedido_id_bruto:
        return JsonResponse({
            "pago": False,
            "consulta_ok": True,
            "status": "waiting_payment",
            "mensagem": "Aguardando a criação da cobrança.",
        })

    try:
        pedido_id = int(pedido_id_bruto)
        if pedido_id <= 0:
            raise ValueError
    except (TypeError, ValueError):
        return JsonResponse({
            "pago": False,
            "consulta_ok": False,
            "status": "invalid_request",
            "mensagem": "Pedido inválido.",
        }, status=400)

    reserva = (
        Pedido.objects
        .filter(
            pk=pedido_id,
            carrinho_origem=carrinho,
            cliente__user=request.user,
        )
        .first()
    )
    if not reserva:
        return JsonResponse({
            "pago": False,
            "consulta_ok": False,
            "status": "not_found",
            "mensagem": "Pedido não encontrado.",
        }, status=404)

    # O webhook pode ter confirmado exatamente este pedido antes do polling.
    if reserva.status == "pago":
        return JsonResponse({
            "pago": True,
            "consulta_ok": True,
            "status": "approved",
            "pedido_id": reserva.id,
            "redirect_url": _url_meus_pedidos(),
        })

    if reserva.status != "aguardando_pagamento":
        return JsonResponse({
            "pago": False,
            "consulta_ok": True,
            "status": reserva.status,
            "pedido_id": reserva.id,
            "mensagem": "Este pedido não está aguardando pagamento.",
        })

    if not reserva.mp_payment_id:
        return JsonResponse({
            "pago": False,
            "consulta_ok": True,
            "status": "waiting_payment",
            "mensagem": "Aguardando a criação da cobrança.",
        })

    try:
        if not settings.MP_ACCESS_TOKEN:
            raise RuntimeError("MP_ACCESS_TOKEN não configurado.")

        sdk = mercadopago.SDK(settings.MP_ACCESS_TOKEN)
        payment = sdk.payment().get(reserva.mp_payment_id).get("response") or {}
    except Exception:
        payment_logger.exception(
            "Falha ao consultar status pedido=%s payment=%s",
            reserva.id,
            reserva.mp_payment_id,
        )
        return JsonResponse({
            "pago": False,
            "consulta_ok": False,
            "status": "temporarily_unavailable",
            "mensagem": (
                "Não foi possível consultar o pagamento agora. "
                "A verificação continuará automaticamente."
            ),
        })

    status_pagamento = payment.get("status")

    if status_pagamento in checkout.STATUS_MORTOS:
        checkout.expirar_reserva(reserva, f"polling: {status_pagamento}")
        return JsonResponse({
            "pago": False,
            "consulta_ok": True,
            "status": status_pagamento,
            "carrinho_restaurado": True,
            "mensagem": (
                "A cobrança foi encerrada sem pagamento. Seus itens "
                "voltaram para o carrinho."
            ),
        })

    if status_pagamento != "approved":
        return JsonResponse({
            "pago": False,
            "consulta_ok": True,
            "status": status_pagamento or "unknown",
            "status_detail": payment.get("status_detail"),
            "mensagem": (
                "Pagamento recebido e em processamento."
                if status_pagamento in {"in_process", "authorized"}
                else "Aguardando o pagamento do Pix."
                if status_pagamento == "pending"
                else "Consultando o status do pagamento."
            ),
        })

    try:
        pedido, _ = checkout.confirmar_pagamento(reserva, payment)
    except checkout.PagamentoDivergente as exc:
        payment_logger.critical(
            "Pagamento aprovado com dados divergentes: pedido=%s payment=%s "
            "valor_mp=%s valor_pedido=%s",
            reserva.id,
            reserva.mp_payment_id,
            payment.get("transaction_amount"),
            reserva.total_final,
        )
        return JsonResponse({
            "pago": False,
            "consulta_ok": True,
            "status": "payment_mismatch",
            "erro": str(exc),
        }, status=409)
    except Exception:
        # Indisponibilidade transitória do banco não pode matar o polling nem
        # prender o cliente numa tela de erro: o pagamento segue aprovado no
        # provedor e a próxima consulta tenta confirmar de novo.
        payment_logger.exception(
            "Falha transitória ao confirmar pedido=%s payment=%s",
            reserva.id,
            reserva.mp_payment_id,
        )
        return JsonResponse({
            "pago": False,
            "consulta_ok": False,
            "status": "finalization_retry",
            "mensagem": (
                "Pagamento identificado. Estamos concluindo seu pedido "
                "e tentaremos novamente automaticamente."
            ),
        })

    return JsonResponse({
        "pago": True,
        "consulta_ok": True,
        "status": "approved",
        "pedido_id": pedido.id,
        "redirect_url": _url_meus_pedidos(),
    })


@login_required
@require_GET
@never_cache
def confirmacoes_pendentes(request):
    """Pedidos aprovados que o cliente ainda não viu confirmados na tela.

    É o que fecha o buraco de quando o pagamento é confirmado pelo webhook
    com o site fechado: o aviso não depende da aba do checkout continuar
    aberta, fica guardado no pedido e é entregue na próxima visita.
    """
    from datetime import timedelta

    from django.db.models import Sum

    from .models import ItemCarrinho

    perfil = getattr(request.user, "perfil", None)
    if not perfil:
        return JsonResponse({"confirmacoes": [], "itens_carrinho": 0})

    # Janela curta, além da marca de "já avisado". A marca sozinha não basta:
    # um pedido que por qualquer motivo não tenha sido baixado não pode
    # ressurgir semanas depois anunciando "pagamento aprovado!". Passado o
    # prazo, o e-mail e a página Meus Pedidos são o registro — não o balão.
    limite = timezone.now() - timedelta(hours=JANELA_AVISO_PAGAMENTO_HORAS)

    pedidos = (
        Pedido.objects
        .filter(
            cliente=perfil,
            confirmacao_notificada=False,
            mp_status="approved",
            criacao__gte=limite,
        )
        .exclude(status="cancelado")
        .order_by("-id")[:3]
    )

    # O selo do carrinho é corrigido com o número real, não zerado às cegas.
    # Zerar sempre fazia o selo sumir e voltar na página seguinte quando havia
    # itens novos no carrinho — parecia que a compra tinha desfeito o carrinho.
    itens_carrinho = (
        ItemCarrinho.objects
        .filter(carrinho__cliente=perfil)
        .aggregate(total=Sum("quantidade"))["total"]
        or 0
    )

    return JsonResponse({
        "itens_carrinho": itens_carrinho,
        "confirmacoes": [
            {
                "pedido_id": pedido.id,
                "total": f"{_valor_monetario(pedido.total_final) or Decimal('0.00'):.2f}",
                "itens": pedido.itens.count(),
                "redirect_url": _url_meus_pedidos(),
            }
            for pedido in pedidos
        ],
    })


@login_required
@require_POST
def devolver_pedido_ao_carrinho(request):
    """Cancela uma reserva e devolve os itens ao carrinho do cliente.

    É a saída para quem desistiu do pagamento: sem ela, o pedido reservado
    ficaria parado em "aguardando pagamento" e os itens presos nele.
    """
    perfil = getattr(request.user, "perfil", None)
    if not perfil:
        return JsonResponse({"ok": False, "msg": "Perfil não encontrado."}, status=404)

    try:
        dados = json.loads(request.body.decode("utf-8") or "{}")
    except (TypeError, ValueError):
        dados = {}

    pedido = (
        Pedido.objects
        .filter(
            pk=dados.get("pedido_id"),
            cliente=perfil,
            status="aguardando_pagamento",
        )
        .first()
    )

    if not pedido:
        return JsonResponse(
            {"ok": False, "msg": "Pedido não encontrado ou já processado."},
            status=404,
        )

    # A cobrança aberta precisa morrer junto: deixá-la viva permitiria pagar
    # um pedido que acabou de ser cancelado.
    if pedido.mp_payment_id and settings.MP_ACCESS_TOKEN:
        try:
            sdk = mercadopago.SDK(settings.MP_ACCESS_TOKEN)
            status_anterior, payment = _cancelar_pagamento_pendente_mp(
                sdk,
                pedido.mp_payment_id,
            )

            if status_anterior == "approved":
                # Pagou enquanto clicava em cancelar: vale o pagamento.
                confirmado, _ = checkout.confirmar_pagamento(pedido, payment)
                return JsonResponse({
                    "ok": False,
                    "pago": True,
                    "msg": "Este pedido acabou de ser pago.",
                    "redirect_url": _url_meus_pedidos(),
                    "pedido_id": confirmado.id,
                })
        except Exception:
            payment_logger.exception(
                "Falha ao cancelar a cobrança do pedido %s",
                pedido.id,
            )
            return JsonResponse(
                {
                    "ok": False,
                    "msg": (
                        "Não foi possível encerrar a cobrança agora. "
                        "Tente novamente em alguns instantes."
                    ),
                },
                status=502,
            )

    try:
        carrinho = pedido.devolver_ao_carrinho()
    except ValueError as exc:
        return JsonResponse({"ok": False, "msg": str(exc)}, status=400)

    return JsonResponse({
        "ok": True,
        "msg": "Itens devolvidos ao carrinho.",
        "redirect_url": reverse("carrinho") + "#carrinho",
        "itens_carrinho": sum(i.quantidade for i in carrinho.itens.all()),
    })


@login_required
@require_POST
def marcar_confirmacao_vista(request):
    """Baixa o aviso depois que o cliente realmente o viu na tela."""
    perfil = getattr(request.user, "perfil", None)
    if not perfil:
        return JsonResponse({"ok": False}, status=404)

    try:
        dados = json.loads(request.body.decode("utf-8") or "{}")
    except (TypeError, ValueError):
        dados = {}

    pedido_id = dados.get("pedido_id")
    if not pedido_id:
        return JsonResponse({"ok": False}, status=400)

    # O filtro por cliente impede que um id de outra pessoa seja baixado.
    atualizados = Pedido.objects.filter(
        pk=pedido_id,
        cliente=perfil,
        confirmacao_notificada=False,
    ).update(confirmacao_notificada=True)

    return JsonResponse({"ok": bool(atualizados)})


@login_required
@require_POST
def processar_cartao(request):
    """Processa o token gerado pelo MercadoPago.js/Payment Brick.

    Segue o mesmo desenho do Pix: o carrinho vira pedido antes de a cobrança
    existir, e a reserva é desfeita se a cobrança não sair.
    """
    try:
        dados = json.loads(request.body.decode("utf-8"))
    except (TypeError, ValueError, json.JSONDecodeError):
        return JsonResponse(
            {"sucesso": False, "mensagem": "Dados de pagamento inválidos."},
            status=400,
        )

    carrinho = _carrinho_pagamento_do_usuario(
        request,
        dados.get("carrinho_id"),
    )
    if not carrinho:
        return JsonResponse(
            {"sucesso": False, "mensagem": "Carrinho inválido."},
            status=404,
        )

    if not settings.MP_ACCESS_TOKEN:
        return JsonResponse(
            {"sucesso": False, "mensagem": "Credencial de pagamento ausente."},
            status=503,
        )

    sdk = mercadopago.SDK(settings.MP_ACCESS_TOKEN)

    # Nunca mantém duas cobranças vivas para o mesmo pedido. Se existe uma
    # reserva com Pix pendente, ela é encerrada antes de abrir o cartão.
    reserva = checkout.pedido_reservado_do_carrinho(carrinho)

    if reserva and reserva.mp_payment_id:
        try:
            status_anterior, payment_anterior = _cancelar_pagamento_pendente_mp(
                sdk,
                reserva.mp_payment_id,
            )

            if status_anterior == "approved":
                pedido, _ = checkout.confirmar_pagamento(
                    reserva,
                    payment_anterior,
                )
                return JsonResponse({
                    "sucesso": True,
                    "aprovado": True,
                    "pedido_id": pedido.id,
                    "redirect_url": _url_meus_pedidos(),
                    "mensagem": "Pagamento já aprovado.",
                })

            if status_anterior not in checkout.STATUS_MORTOS:
                return JsonResponse(
                    {
                        "sucesso": False,
                        "mensagem": (
                            "Já existe um pagamento em andamento. "
                            "Não foi possível cancelá-lo com segurança."
                        ),
                    },
                    status=409,
                )

            # A cobrança anterior morreu: a reserva continua válida e vai
            # receber a cobrança de cartão. Só o vínculo com o Pix cai.
            reserva.mp_payment_id = None
            reserva.save(update_fields=["mp_payment_id", "atualizado"])
        except checkout.PagamentoDivergente as exc:
            return JsonResponse(
                {"sucesso": False, "mensagem": str(exc)},
                status=409,
            )
        except Exception:
            payment_logger.exception(
                "Falha ao encerrar cobrança anterior do pedido %s",
                reserva.id,
            )
            return JsonResponse(
                {
                    "sucesso": False,
                    "mensagem": (
                        "Não foi possível encerrar o pagamento anterior. "
                        "Tente novamente em alguns instantes."
                    ),
                },
                status=502,
            )

    # ---------------------------------------------------------------- dados
    token = dados.get("token")
    payment_method_id = dados.get("payment_method_id")
    payer = dados.get("payer") or {}
    payer_email = (payer.get("email") or request.user.email or "").strip()

    try:
        parcelas = int(dados.get("installments") or 1)
    except (TypeError, ValueError):
        parcelas = 0

    if not token or not payment_method_id or not payer_email:
        return JsonResponse(
            {
                "sucesso": False,
                "mensagem": "Preencha e valide todos os dados do cartão.",
            },
            status=400,
        )

    # A loja recebe por Pix e cartão de CRÉDITO. O formulário só oferece
    # crédito; isto barra um débito mandado à mão.
    if (
        dados.get("payment_type_id") == "debit_card"
        or str(payment_method_id).lower().startswith("deb")
    ):
        return JsonResponse(
            {
                "sucesso": False,
                "mensagem": "Aceitamos Pix ou cartão de crédito. Use o crédito ou pague com Pix.",
            },
            status=400,
        )

    # ------------------------------------------------------------- reserva
    if not reserva:
        try:
            reserva, _ = checkout.reservar_pedido(carrinho, usuario=request.user)
        except checkout.ReservaInvalida as exc:
            return JsonResponse(
                {"sucesso": False, "mensagem": str(exc)},
                status=400,
            )
        except Exception:
            payment_logger.exception(
                "Falha ao reservar pedido do carrinho %s (cartão)",
                carrinho.id,
            )
            return JsonResponse(
                {"sucesso": False, "mensagem": "Não foi possível iniciar o pagamento."},
                status=500,
            )

    total_final = _valor_monetario(reserva.total_final)
    # no cartão de crédito: o total + 12%, sem juros até as vezes de cada item e
    # com juros acima (seções 98 e 99): o total depende das parcelas escolhidas
    opcoes = checkout.opcoes_do_pedido(reserva)
    escolhida = checkout.opcao_escolhida(opcoes, parcelas)
    if escolhida is None:
        max_parcelas = opcoes[-1]["parcelas"] if opcoes else 1
        return JsonResponse(
            {
                "sucesso": False,
                "mensagem": (
                    f"Este pedido pode ser pago em até {max_parcelas}x no cartão."
                    if max_parcelas > 1
                    else "Este pedido é pago à vista no cartão."
                ),
            },
            status=400,
        )
    total_cartao = escolhida["total"]

    identification = payer.get("identification") or {}

    payment_data = {
        "transaction_amount": float(total_cartao),
        "token": token,
        "description": f"Lazer & Sport - Pedido #{reserva.id}",
        "installments": parcelas,
        "payment_method_id": payment_method_id,
        "external_reference": checkout.referencia_do_pedido(reserva),
        "notification_url": request.build_absolute_uri(reverse("webhook_mp")),
        "payer": {
            "email": payer_email,
            "identification": {
                "type": identification.get("type") or "CPF",
                "number": identification.get("number") or "",
            },
        },
        "metadata": {
            "cart_fingerprint": reserva.mp_fingerprint,
            "cart_total": f"{total_final:.2f}",
            "pedido_id": reserva.id,
        },
    }
    if dados.get("issuer_id"):
        payment_data["issuer_id"] = dados["issuer_id"]

    # 3DS 2.0: o banco decide se precisa confirmar (débito quase sempre
    # pede). Sem isto, o cartão que exige a confirmação é recusado direto.
    payment_data["three_d_secure_mode"] = "optional"

    # O token entra na chave: reenviar o mesmo cartão não cobra duas vezes,
    # e trocar de cartão gera uma cobrança nova.
    token_fingerprint = hashlib.sha256(token.encode("utf-8")).hexdigest()
    idempotency_key = uuid.uuid5(
        uuid.NAMESPACE_URL,
        (
            f"lazersport:card:pedido:{reserva.id}:{reserva.mp_fingerprint}:"
            f"{total_final}:{parcelas}x:{token_fingerprint}"
        ),
    )

    try:
        response = sdk.payment().create(
            payment_data,
            _mp_request_options(idempotency_key),
        )
    except Exception:
        payment_logger.exception(
            "Erro de comunicação ao pagar o pedido %s com cartão",
            reserva.id,
        )
        checkout.expirar_reserva(reserva, "falha de comunicação (cartão)")
        return JsonResponse(
            {
                "sucesso": False,
                "mensagem": "Não foi possível comunicar com o Mercado Pago.",
            },
            status=502,
        )

    payment = response.get("response") or {}
    status_code = int(response.get("status") or 500)
    payment_id = payment.get("id")

    if status_code not in {200, 201} or not payment_id:
        payment_logger.error(
            "Mercado Pago recusou cartão pedido=%s http=%s resposta=%r",
            reserva.id,
            status_code,
            payment,
        )
        # Cartão recusado não é fim de linha: o cliente costuma tentar outro.
        # A reserva fica de pé para ele tentar de novo sem remontar o carrinho.
        return JsonResponse(
            {"sucesso": False, "mensagem": _mp_error_message(payment)},
            status=400 if status_code < 500 else 502,
        )

    valor_retornado = _valor_monetario(payment.get("transaction_amount"))
    if valor_retornado != total_cartao:
        payment_logger.critical(
            "Cartão com divergência de valor: pedido=%s esperado=%s retornado=%s",
            reserva.id,
            total_cartao,
            valor_retornado,
        )
        return JsonResponse(
            {
                "sucesso": False,
                "mensagem": (
                    "Pagamento bloqueado porque o valor retornado não "
                    "corresponde ao pedido."
                ),
            },
            status=409,
        )

    reserva.mp_payment_id = str(payment_id)
    reserva.mp_status = payment.get("status") or "pending"
    reserva.save(update_fields=["mp_payment_id", "mp_status", "atualizado"])

    Carrinho.objects.filter(pk=carrinho.pk).update(mp_payment_id=str(payment_id))

    status_pagamento = payment.get("status")
    aprovado = status_pagamento == "approved"
    pendente = status_pagamento in {"pending", "in_process", "authorized"}
    pedido = None

    if aprovado:
        try:
            pedido, _ = checkout.confirmar_pagamento(reserva, payment)
        except checkout.PagamentoDivergente as exc:
            payment_logger.critical(
                "Cartão aprovado divergente pedido=%s payment=%s",
                reserva.id,
                payment_id,
            )
            return JsonResponse(
                {"sucesso": False, "aprovado": False, "mensagem": str(exc)},
                status=409,
            )
    elif not pendente:
        # Recusado de vez: devolve os itens para o carrinho, senão o cliente
        # fica sem carrinho e com um pedido que nunca vai ser pago.
        checkout.expirar_reserva(reserva, f"cartão {status_pagamento}")

    desafio = _desafio_3ds(payment) if pendente else None
    if aprovado:
        mensagem = "Pagamento aprovado."
    elif desafio:
        mensagem = "Confirme a compra na tela do seu banco."
    elif pendente:
        mensagem = "Pagamento em análise. Avisaremos assim que for aprovado."
    else:
        mensagem = _motivo_recusa_cartao(payment.get("status_detail"))

    return JsonResponse(
        {
            "sucesso": aprovado or pendente,
            "aprovado": aprovado,
            "pendente": pendente,
            "payment_id": payment_id,
            "pedido_id": pedido.id if pedido else reserva.id,
            "status": status_pagamento,
            "status_detail": payment.get("status_detail"),
            "desafio_3ds": desafio,
            "carrinho_restaurado": not (aprovado or pendente),
            "redirect_url": _url_meus_pedidos() if aprovado else None,
            "mensagem": mensagem,
        },
        status=200 if aprovado or pendente else 402,
    )


@login_required
@require_POST
def criar_pedido_pix(request):
    return JsonResponse({
        "success": False,
        "error": (
            "Rota antiga desativada. Use o checkout seguro do Mercado Pago."
        ),
    }, status=410)


def criar_pedido_do_carrinho(carrinho):
    with transaction.atomic():
        pedido = Pedido.objects.create(
            cliente=carrinho.cliente,
            total_bruto=carrinho.total_bruto,
            valor_desconto=carrinho.valor_desconto,
            total_liquido=carrinho.total_liquido,
            cupom_codigo=carrinho.cupom.codigo if carrinho.cupom else None,
            cupom_percentual=carrinho.cupom.desconto_percentual if carrinho.cupom else None,
        )

        for item in carrinho.itens.all():
            ItemPedido.objects.create(
                pedido=pedido,
                content_type=item.content_type,
                object_id=item.object_id,
                nome_item=str(item.item),
                tipo_item=item.content_type.model,
                preco_unitario=item.preco_unitario,
                quantidade=item.quantidade,
                subtotal=item.subtotal
            )

        # opcional: limpar carrinho
        carrinho.itens.all().delete()
        carrinho.cupom = None
        carrinho.save()

        return pedido


@login_required
@require_POST
def confirmar_cartao(request, carrinho_id):
    return JsonResponse({
        "success": False,
        "error": (
            "Rota antiga desativada. O cartão deve ser confirmado pelo "
            "Mercado Pago."
        ),
    }, status=410)


from django.contrib.contenttypes.models import ContentType
from django.db import transaction

from django.views import View
from django.contrib.auth.mixins import LoginRequiredMixin


# -23.453403648643707, -46.66151816239609  -23.472997309863196, -46.63041992925325
class MeusPedidosView(LoginRequiredMixin, View):
    login_url = 'login'

    def get(self, request):
        perfil = getattr(request.user, 'perfil', None)

        if not perfil:
            messages.error(request, "Perfil não encontrado.")
            return redirect('home')

        # Pagou fora da tela? Acerta as reservas abertas antes de listar
        # (rede de segurança do webhook do Mercado Pago).
        for pago in conferencia_pagamento.conferir_reservas_do_cliente(perfil):
            messages.success(request, f"Pagamento do pedido #{pago.id} confirmado!")
        conferencia_pagamento.marcar_pedidos_vistos(request)

        # com a foto de cada item, como no carrinho (sem consulta por linha)
        pedidos = _pedidos_com_foto(
            Pedido.objects
            .filter(cliente=perfil)
            # a produção de cada pedido (a fila e as etapas, seção 112) vem
            # junto: nenhuma consulta a mais por pedido
            .select_related('carrinho_origem__frete', 'producao')
            .prefetch_related('producao__unidades')
            .order_by('-criacao')
        )

        # AS FASES DE CADA PEDIDO (LEIA-ME-V10, seção 106). O dono: "em
        # todos os pedidos devemos ter esse faseamento, para o cliente
        # conseguir ver tudo certinho até a entrega." Saem dos campos do
        # próprio pedido -- nenhuma consulta a mais por pedido.
        from .fases_pedido import acompanhamento_do_pedido

        from sistema_interno.montagem import producao_vista_do_pedido

        for pedido in pedidos:
            pedido.andamento = acompanhamento_do_pedido(pedido)
            # A FILA E AS ETAPAS DA FÁBRICA (LEIA-ME-V10, seção 112): a nota
            # da Produção diz a posição na fila ou a etapa de agora, e as
            # etapas aparecem embaixo da linha do tempo.
            pedido.producao_vista = producao_vista_do_pedido(pedido)

        # O CONTRATO DE CADA PEDIDO (LEIA-ME-V10, seção 145): o que pede
        # contrato, o que já foi assinado e o passo de assinar -- uma
        # consulta para todos os pedidos da tela.
        from sistema_interno import documento_pedido

        documento_pedido.anotar_nos_pedidos(pedidos)

        # o quadro do lado: quantos pedidos em cada momento da compra
        resumo = {'aguardando': 0, 'andamento': 0, 'finalizados': 0}
        for pedido in pedidos:
            if pedido.status == 'aguardando_pagamento':
                resumo['aguardando'] += 1
            elif pedido.status in ('pago', 'em_preparacao', 'saiu_entrega'):
                resumo['andamento'] += 1
            elif pedido.status == 'finalizado':
                resumo['finalizados'] += 1

        # OS ORÇAMENTOS DO TELEFONE (LEIA-ME-V10, seção 104). O dono: "o
        # cliente fez o orçamento conosco pelo telefone, aí faz o cadastro
        # (...) através do código, fazendo assim o acompanhamento e mudança
        # de fases pela internet sem necessidade de contato". Só os da conta
        # de quem está logado, só a versão mais nova de cada negociação, e
        # numa conta fixa de consultas (ver `orcamentos_da_conta`).
        from core.email_utils import dados_bancarios_empresa
        from sistema_interno import codigo_orcamento as svc_codigo

        from .views_codigo_orcamento import (
            CHAVE_DO_DIGITADO,
            ICONES_DAS_FASES,
            conversa_com_a_equipe,
        )

        orcamentos = [
            svc_codigo.acompanhamento(orcamento)
            for orcamento in svc_codigo.orcamentos_da_conta(request.user)
        ]
        for cartao in orcamentos:
            cartao.whatsapp = conversa_com_a_equipe(
                f"Olá! Tenho uma dúvida sobre o orçamento {cartao.orcamento.codigo}."
            )
            for fase in cartao.fases:
                fase.icone = ICONES_DAS_FASES.get(fase.chave, "fa-circle-info")
        # MEUS PEDIDOS, CENTRALIZADO (LEIA-ME-V10, seção 146): a O.S. de cada
        # orçamento, a foto dos itens e, no alto, o que falta o cliente fazer.
        from sistema_interno import central_do_cliente

        central_do_cliente.anotar_orcamentos(orcamentos)
        o_que_falta = central_do_cliente.o_que_falta(pedidos, orcamentos)
        # o código que voltou de um erro (para corrigir uma letra), ou o do
        # link da proposta ("?codigo=LS-..."), já no campo
        codigo_digitado = (
            request.session.pop(CHAVE_DO_DIGITADO, "")
            or svc_codigo.normalizar(request.GET.get('codigo'))
        )

        return render(request, 'meus_pedidos.html', {
            'pedidos': pedidos,
            'resumo_pedidos': resumo,
            'orcamentos': orcamentos,
            'o_que_falta': o_que_falta,
            'orcamentos_em_andamento': sum(
                1 for cartao in orcamentos
                if cartao.situacao not in ('recusado', 'expirado', 'substituido', 'concluido')
            ),
            'codigo_digitado': codigo_digitado,
            'dados_bancarios': dados_bancarios_empresa() if any(c.mostra_pix for c in orcamentos) else None,
        })


from django.shortcuts import redirect
from django.urls import reverse


def redirecionar_loja(request, *args, **kwargs):
    return redirect(reverse('brinquedos') + '#grid-cards')


# OS ENDEREÇOS DO SITE ANTIGO (WordPress) MUDARAM DE VEZ: redirecionamento
# PERMANENTE (301). Com o 302, o Google guardava o endereço velho como o
# certo e não passava para o novo a relevância que o velho tinha juntado --
# anos de links apontando para /categoria-produto/... ficavam pelo
# caminho. O curinga do fim (qualquer endereço desconhecido) continua
# temporário: aquele não é uma mudança de endereço, é um palpite.
def redirecionar_endereco_antigo(request, *args, **kwargs):
    return redirect(reverse('brinquedos') + '#grid-cards', permanent=True)


def redirecionar_lancamentos(request):
    return redirect(reverse('brinquedos') + '#grid-cards', permanent=True)


def redirecionar_showroom(request):
    return redirect(reverse('eventos') + '#todos-eventos', permanent=True)


def redirecionar_contato(request):
    return redirect(reverse('home') + '#contato', permanent=True)


def redirecionar_categoria_brinquedos(request):
    return redirect(reverse('brinquedo_detalhe', args=[12]), permanent=True)


def redirecionar_categoria_aventura(request):
    return redirect(reverse('categoria_detalhe', args=[12]), permanent=True)


# views.py
from django.http import JsonResponse
from django.shortcuts import get_object_or_404
import json


@login_required
@require_POST
def atualizar_tipo_envio(request, carrinho_id):
    carrinho = get_object_or_404(
        Carrinho,
        id=carrinho_id,
        cliente__user=request.user,
    )

    try:
        data = json.loads(request.body)
    except json.JSONDecodeError:
        return JsonResponse(
            {"status": "erro", "message": "Dados inválidos."},
            status=400,
        )

    tipo = data.get("tipo_envio")
    if tipo == "frete":
        return JsonResponse(
            {
                "status": "erro",
                "message": "O envio pelo site está desativado: a compra é retirada na fábrica e o frete é por conta do cliente.",
            },
            status=400,
        )
    if tipo not in dict(Carrinho.TIPO_ENVIO):
        return JsonResponse(
            {"status": "erro", "message": "Tipo inválido."},
            status=400,
        )

    carrinho.tipo_envio = tipo
    carrinho.mp_payment_id = None
    carrinho.save(update_fields=["tipo_envio", "mp_payment_id"])

    # Se for retirada, remove frete existente.
    if tipo == "retirada":
        Frete.objects.filter(carrinho=carrinho).delete()

    return JsonResponse({
        "status": "ok",
        "total_final": float(carrinho.total_final),
    })


class PedidosParaImpressaoAPI(View):
    def get(self, request):
        pedidos = (
            Pedido.objects
            .filter(impresso=False)
            .select_related("cliente__user", "carrinho_origem__cliente__user", "carrinho_origem__frete")
            .prefetch_related("itens")
            .order_by("criacao")
        )

        data = []

        for pedido in pedidos:
            # Endereço
            endereco_data = None
            if pedido.carrinho_origem:
                frete_obj = getattr(pedido.carrinho_origem, "frete", None)
                if frete_obj:
                    endereco_data = {
                        "rua": getattr(frete_obj, "rua", ""),
                        "numero": getattr(frete_obj, "numero", ""),
                        "bairro": getattr(frete_obj, "bairro", ""),
                        "cidade": getattr(frete_obj, "cidade", ""),
                        "cep": getattr(frete_obj, "cep", "")
                    }

            # Itens
            itens = []
            for item in pedido.itens.all():
                try:
                    nome_item = getattr(item, "item", None)
                    if nome_item:
                        nome_item = str(nome_item)
                    else:
                        nome_item = getattr(item, "nome_item", "Item desconhecido")
                except:
                    nome_item = "Item desconhecido"

                itens.append({
                    "nome": getattr(item, "nome_item", "Item desconhecido"),
                    "quantidade": getattr(item, "quantidade", 0),
                    "preco": float(getattr(item, "preco_unitario", 0) or 0),
                })

            # Cliente: tenta pegar do pedido, senão do carrinho, senão N/A
            cliente = pedido.cliente
            if not cliente and pedido.carrinho_origem:
                cliente = getattr(pedido.carrinho_origem, "cliente", None)

            nome_cliente = getattr(cliente, "nome_completo", None) or (
                getattr(getattr(cliente, "user", None), "username", "N/A")
            )

            telefone_cliente = getattr(cliente, "telefone", "N/A")
            subtotal = getattr(pedido, "total_bruto", 0) or 0
            total_liquido = getattr(pedido, 'total_liquido')
            frete = pedido.valor_frete or (
                pedido.carrinho_origem.valor_frete if pedido.carrinho_origem else 0
            )
            total = getattr(pedido, "total_final", 0) or 0

            data.append({
                "id": pedido.id,
                "cliente": nome_cliente,
                "telefone": telefone_cliente,

                "subtotal": float(subtotal),
                "total_liquido": float(total_liquido),
                "frete_valor": float(frete),
                "total": float(total),

                "tipo_envio": getattr(getattr(pedido, "carrinho_origem", None), "tipo_envio", "frete"),
                "forma_pagamento": pedido.get_forma_pagamento_display() if pedido.forma_pagamento else "N/A",

                "endereco": endereco_data,
                "itens": itens
            })

        return JsonResponse({"pedidos": data})


from django.views.decorators.csrf import csrf_exempt


@method_decorator(csrf_exempt, name='dispatch')
class MarcarPedidoImpressoAPI(View):

    def post(self, request, pedido_id):

        try:

            pedido = Pedido.objects.get(id=pedido_id)

            pedido.impresso = True
            pedido.save(update_fields=["impresso"])

            return JsonResponse({"ok": True})

        except Pedido.DoesNotExist:
            return JsonResponse({"erro": "Pedido não encontrado"}, status=404)


# No Django (Produção)
from django.http import JsonResponse
from django.contrib.auth import authenticate
from django.views.decorators.csrf import csrf_exempt


@csrf_exempt  # Isento para permitir o POST do seu Flask local
def verify_auth_api(request):
    u = request.POST.get('username')
    p = request.POST.get('password')
    key = request.POST.get('app_key')

    # Proteção simples para garantir que só o seu Flask chame esta rota
    if key != 'SUA_CHAVE_DE_SEGURANCA_ENTRE_APPS':
        return JsonResponse({'valid': False}, status=403)

    user = authenticate(username=u, password=p)
    if user:
        return JsonResponse({
            'valid': True,
            'is_staff': user.is_staff,
            'is_superuser': user.is_superuser
        })
    return JsonResponse({'valid': False}, status=401)


def robots_txt(request):
    """robots.txt do site principal -- antes não existia rota nenhuma
    pra esse caminho, e o Googlebot recebia 500 ao tentar acessá-lo.

    Os jogos: o reprodutor, o passe e a armadilha dos robôs ficam fora para
    todos (core/escudo_jogos.py); os robôs de IA não entram em nada dos jogos
    -- a loja continua aberta para eles (e para os buscadores, tudo como era).
    """
    from .escudo_jogos import ARMADILHA, ROBOS_DE_IA_NO_ROBOTS

    proibidos = [
        "/adm/", "/carrinho/", "/perfil/", "/meus-pedidos/", "/pagamento/", "/processar_cartao/", "/api/",
        "/login/", "/registrar/", "/acesso-negado/",
        "/*?filter_cat=", "/*&filter_cat=", "/*?shop_view=", "/*&shop_view=", "/*?column=", "/*&column=",
        ARMADILHA, "/jogos/*/emulador/", "/jogos/*/passe/",
    ]
    linhas = ["User-agent: *", "Allow: /"]
    linhas += ["Disallow: " + caminho for caminho in proibidos]
    linhas += ["Crawl-delay: 10", "", "# Os jogos da Lazer & Sport não são para treinar nem alimentar IA."]
    linhas += ["User-agent: " + robo for robo in ROBOS_DE_IA_NO_ROBOTS]
    linhas += ["Disallow: " + caminho for caminho in proibidos]
    linhas += ["Disallow: /jogos/", "Disallow: /static/site/arena/jogos/", "",
               "Sitemap: https://www.lazersport.com.br/sitemap.xml"]
    return HttpResponse("\n".join(linhas), content_type="text/plain")


from decimal import Decimal

from django.contrib import messages
from django.db import transaction
from django.shortcuts import get_object_or_404, redirect, render
from django.views import View

from .models import Brinquedos, Combos

from decimal import Decimal, InvalidOperation

from django.contrib import messages
from django.db import transaction
from django.db.models import Q
from django.db.models.deletion import ProtectedError
from django.shortcuts import get_object_or_404, redirect, render
from django.views import View

from .models import Brinquedos, Combos


class ComboAdminView(AdminOnlyMixin, View):
    """
    Única view da administração de combos.

    GET:
        Lista, pesquisa e filtra os combos.

    POST:
        Cria, edita ou exclui conforme o campo "acao" enviado pelo
        formulário da própria página.
    """

    template_name = "gestao/combos_adm.html"

    def get_queryset(self):
        queryset = (
            Combos.objects
            .prefetch_related("brinquedos")
            .order_by("-id")
        )

        busca = self.request.GET.get("q", "").strip()
        status = self.request.GET.get("status", "todos").strip().lower()

        if busca:
            queryset = queryset.filter(
                Q(descricao__icontains=busca)
                | Q(brinquedos__nome_brinquedo__icontains=busca)
            ).distinct()

        if status == "ativos":
            queryset = queryset.filter(ativo=True)
        elif status == "inativos":
            queryset = queryset.filter(ativo=False)

        return queryset

    def get(self, request, *args, **kwargs):
        todos = Combos.objects.all()
        pagina = Paginator(self.get_queryset(), 24).get_page(request.GET.get("page"))
        query = request.GET.copy()
        query.pop("page", None)

        context = {
            "combos": pagina.object_list,
            "pagina": pagina,
            "query_sem_pagina": query.urlencode(),
            "brinquedos": (
                Brinquedos.objects
                .filter(ativo=True)
                .order_by("nome_brinquedo")
            ),
            "busca": request.GET.get("q", "").strip(),
            "status_atual": request.GET.get("status", "todos"),
            "total_combos": todos.count(),
            "total_ativos": todos.filter(ativo=True).count(),
            "total_inativos": todos.filter(ativo=False).count(),
        }
        return render(request, self.template_name, context)

    @staticmethod
    def _converter_valor(valor):
        """
        Aceita 10990.00, 10990,00 e 10.990,00.
        """
        valor = (valor or "").strip().replace("R$", "").replace(" ", "")

        if not valor:
            raise InvalidOperation

        if "," in valor:
            valor = valor.replace(".", "").replace(",", ".")
        elif __import__("re").fullmatch(r"\d{1,3}(\.\d{3})+", valor):
            # "22.990" é vinte e dois mil novecentos e noventa, não 22,99
            valor = valor.replace(".", "")
        elif valor.count(".") > 1:
            partes = valor.split(".")
            valor = "".join(partes[:-1]) + "." + partes[-1]

        valor_decimal = Decimal(valor)
        if valor_decimal <= 0:
            raise InvalidOperation

        return valor_decimal.quantize(Decimal("0.01"))

    def post(self, request, *args, **kwargs):
        acao = request.POST.get("acao", "").strip().lower()

        if acao == "excluir":
            return self._excluir(request)

        if acao not in {"criar", "editar"}:
            messages.error(request, "Ação inválida.")
            return redirect("combos_admin")

        return self._salvar(request, acao)

    @transaction.atomic
    def _salvar(self, request, acao):
        combo_id = request.POST.get("combo_id")
        descricao = request.POST.get("descricao", "").strip()
        try:
            brinquedos_ids = list(
                dict.fromkeys(
                    int(item)
                    for item in request.POST.getlist("brinquedos")
                )
            )
        except (TypeError, ValueError):
            brinquedos_ids = []
        imagem = request.FILES.get("imagem_combo")
        ativo = request.POST.get("ativo") == "on"

        if acao == "editar":
            combo = get_object_or_404(Combos, pk=combo_id)
        else:
            combo = Combos()

        if not descricao:
            messages.error(request, "Informe a descrição do combo.")
            return redirect("combos_admin")

        if not brinquedos_ids:
            messages.error(
                request,
                "Selecione pelo menos um brinquedo para o combo.",
            )
            return redirect("combos_admin")

        brinquedos = Brinquedos.objects.filter(pk__in=brinquedos_ids)
        if brinquedos.count() != len(brinquedos_ids):
            messages.error(
                request,
                "Um dos brinquedos selecionados não foi encontrado.",
            )
            return redirect("combos_admin")

        try:
            valor_combo = self._converter_valor(
                request.POST.get("valor_combo")
            )
        except (InvalidOperation, TypeError, ValueError):
            messages.error(
                request,
                "Informe um valor válido, por exemplo: 10.990,00.",
            )
            return redirect("combos_admin")

        # as vezes sem juros deste combo (seção 99; até 12x, seção 185): vazio,
        # o padrão (6x); e a chave "Sem acréscimo do cartão"
        from .parcelas_texto import ler_sem_acrescimo, ler_sem_juros

        try:
            sem_juros = ler_sem_juros(request.POST.get("parcelas_sem_juros"))
        except ValueError as erro:
            messages.error(request, str(erro))
            return redirect("combos_admin")

        combo.descricao = descricao
        combo.valor_combo = valor_combo
        combo.ativo = ativo
        combo.parcelas_sem_juros = sem_juros
        combo.cartao_sem_acrescimo = ler_sem_acrescimo(request.POST.get("cartao_sem_acrescimo"))

        if imagem:
            combo.imagem_combo = imagem
        elif (
                acao == "editar"
                and request.POST.get("remover_imagem") == "on"
                and combo.imagem_combo
        ):
            combo.imagem_combo.delete(save=False)
            combo.imagem_combo = ""

        combo.save()
        combo.brinquedos.set(brinquedos)

        if acao == "criar":
            messages.success(request, "Combo criado com sucesso.")
        else:
            messages.success(request, "Combo atualizado com sucesso.")

        return redirect("combos_admin")

    @transaction.atomic
    def _excluir(self, request):
        combo_id = request.POST.get("combo_id")
        combo = get_object_or_404(Combos, pk=combo_id)

        if request.POST.get("confirmacao", "").strip().upper() != "EXCLUIR":
            messages.error(request, "Digite EXCLUIR para confirmar.")
            return redirect("combos_admin")

        try:
            combo.delete()
        except ProtectedError:
            messages.error(
                request,
                "Este combo possui registros vinculados e não pode "
                "ser excluído.",
            )
        else:
            messages.success(request, "Combo excluído com sucesso.")

        return redirect("combos_admin")


import unicodedata
from difflib import SequenceMatcher

from django.shortcuts import render
from django.urls import reverse
from django.views import View


def normalizar_texto_busca(valor):
    valor = str(valor or "").strip().lower()
    valor = unicodedata.normalize("NFKD", valor)
    valor = "".join(
        caractere
        for caractere in valor
        if not unicodedata.combining(caractere)
    )
    return " ".join(valor.split())


def calcular_similaridade(termo, *campos):
    termo = normalizar_texto_busca(termo)
    melhor_resultado = 0.0

    for campo in campos:
        texto = normalizar_texto_busca(campo)
        if not texto:
            continue

        if termo in texto or texto in termo:
            melhor_resultado = max(melhor_resultado, 1.0)
            continue

        melhor_resultado = max(
            melhor_resultado,
            SequenceMatcher(None, termo, texto).ratio(),
        )

        for palavra in texto.split():
            melhor_resultado = max(
                melhor_resultado,
                SequenceMatcher(None, termo, palavra).ratio(),
            )

    return melhor_resultado


class SearchView(View):
    template_name = "search.html"
    similaridade_minima = 0.60
    limite_resultados = 60

    def get(self, request):
        termo = request.GET.get("q", "").strip()[:100]
        resultados = []

        def adicionar_resultado(tipo, titulo, descricao, url, imagem=None, *campos):
            similaridade = calcular_similaridade(
                termo,
                titulo,
                descricao,
                *campos,
            )

            if similaridade < self.similaridade_minima:
                return

            resultados.append({
                "tipo": tipo,
                "titulo": titulo,
                "descricao": descricao,
                "url": url,
                "imagem": imagem,
                "similaridade": round(similaridade * 100),
            })

        if len(normalizar_texto_busca(termo)) >= 2:
            brinquedos = (
                Brinquedos.objects
                .filter(ativo=True)
                .select_related("maquina")
                .prefetch_related("categorias_brinquedos", "tags", "componentes_kit")
            )

            for brinquedo in brinquedos:
                # o kit eletrônico (um produto, LEIA-ME 107) é achado também
                # pela máquina e pelos itens ("tv box", "sensores")
                extras = []
                if brinquedo.eh_kit:
                    extras = ["kit eletronico", "kit"]
                    if brinquedo.maquina_id:
                        extras.append(brinquedo.maquina.nome_brinquedo)
                    extras.extend(item.nome for item in brinquedo.componentes_kit.all())
                adicionar_resultado(
                    "Kit eletrônico" if brinquedo.eh_kit else "Brinquedo",
                    brinquedo.nome_brinquedo,
                    brinquedo.descricao,
                    reverse("brinquedo_detalhe", args=[brinquedo.id]),
                    brinquedo.imagem_brinquedo,
                    *(categoria.nome_categoria for categoria in brinquedo.categorias_brinquedos.all()),
                    *(tag.nome_tags for tag in brinquedo.tags.all()),
                    *extras,
                )

            pecas = (
                PecasReposicao.da_vitrine()
                .prefetch_related("categoria_peca", "imagem_peca_reposicao")
            )

            for peca in pecas:
                imagem_principal = peca.imagem_principal
                adicionar_resultado(
                    "Peça de reposição",
                    peca.nome,
                    peca.descricao_peca,
                    reverse("reposicao_detalhe", args=[peca.id]),
                    imagem_principal.imagem if imagem_principal else None,
                    *(categoria.nome_categoria_peca for categoria in peca.categoria_peca.all()),
                )

            combos = Combos.objects.filter(ativo=True).prefetch_related("brinquedos")
            for combo in combos:
                adicionar_resultado(
                    "Combo",
                    combo.descricao,
                    "Combo especial de brinquedos Lazer & Sport.",
                    reverse("combo", args=[combo.id]),
                    combo.imagem_combo,
                    *(brinquedo.nome_brinquedo for brinquedo in combo.brinquedos.all()),
                )

            promocoes = (
                Promocoes.objects.vigentes()
                .select_related("brinquedos").prefetch_related("brinquedos_extras")
            )
            for promocao in promocoes:
                adicionar_resultado(
                    "Promoção",
                    promocao.descricao,
                    " · ".join(b.nome_brinquedo for b in promocao.todos_brinquedos),
                    reverse("promocao", args=[promocao.id]),
                    promocao.imagem_promocao,
                    promocao.brinquedos.descricao,
                )

            projetos = (
                Projetos.objects
                .select_related("brinquedo_projetado")
                .prefetch_related("brinquedo_projetado__imagens_brinquedo_projeto")
            )
            for projeto in projetos:
                brinquedo = projeto.brinquedo_projetado
                imagem = brinquedo.imagens_brinquedo_projeto.first() if brinquedo else None
                adicionar_resultado(
                    "Projeto",
                    projeto.titulo,
                    projeto.descricao,
                    reverse("projetos") + "#todos-projetos",
                    imagem.imagem if imagem else None,
                    brinquedo.nome_brinquedo_projeto if brinquedo else "",
                    brinquedo.descricao if brinquedo else "",
                )

            eventos = Eventos.objects.prefetch_related("imagens_evento", "brinquedos")
            for evento in eventos:
                imagem = evento.imagens_evento.first()
                adicionar_resultado(
                    "Evento",
                    evento.titulo,
                    evento.descricao,
                    reverse("eventos") + "#todos-eventos",
                    imagem.imagem if imagem else None,
                    *(brinquedo.nome_brinquedo for brinquedo in evento.brinquedos.all()),
                )

            for categoria in CategoriasBrinquedos.objects.filter(ativo=True):
                adicionar_resultado(
                    "Categoria",
                    categoria.nome_categoria,
                    "Categoria de brinquedos Lazer & Sport.",
                    reverse("categoria_detalhe", args=[categoria.id]),
                    categoria.imagem_categoria,
                )

            for estabelecimento in Estabelecimentos.objects.filter(ativo=True):
                adicionar_resultado(
                    "Estabelecimento",
                    estabelecimento.nome_estabelecimento,
                    "Brinquedos recomendados para este tipo de estabelecimento.",
                    reverse("estabelecimento_brinquedo", args=[estabelecimento.id]),
                    estabelecimento.imagem_estabelecimento,
                )

            resultados.sort(
                key=lambda resultado: (
                    -resultado["similaridade"],
                    resultado["titulo"].lower(),
                )
            )
            resultados = resultados[:self.limite_resultados]

        return render(request, self.template_name, {
            "termo": termo,
            "resultados": resultados,
            "total_resultados": len(resultados),
            "busca_realizada": bool(termo),
        })



def _composicao_do_brinquedo(brinquedo):
    """O que vem dentro do brinquedo (o espaço, o brinquedão) e de que conjuntos ele faz parte.

    Volta listas de dicionários prontos para o cache da página: nome, foto,
    endereço e a quantidade. Antes da migração, as duas listas saem vazias.
    """
    from django.urls import reverse

    from .fotos import reduzir_imagem
    from .models import ComponenteBrinquedo
    from .objetos_3d import tabela_pronta

    if not tabela_pronta(ComponenteBrinquedo):
        return [], []

    def ficha(outro, quantidade=1):
        try:
            foto = reduzir_imagem(outro.imagem_brinquedo.url, 320) if outro.imagem_brinquedo else ""
        except Exception:
            foto = ""
        return {"nome": outro.nome_brinquedo, "foto": foto, "quantidade": quantidade,
                "url": reverse("brinquedo_detalhe", args=[outro.pk])}

    # As duas direções numa consulta só (eram duas): o que vem dentro deste
    # brinquedo e os conjuntos de que ele faz parte. A separação e as duas
    # ordens -- a do cadastro e a do nome do conjunto -- saem aqui mesmo.
    ligacoes = list(
        ComponenteBrinquedo.objects
        .filter(Q(conjunto=brinquedo, item__ativo=True) | Q(item=brinquedo, conjunto__ativo=True))
        .select_related("item", "conjunto")
    )
    dentro = sorted((c for c in ligacoes if c.conjunto_id == brinquedo.pk), key=lambda c: (c.ordem, c.id))
    # sem caixa e sem acento, como a ordem do banco ("Área" junto de "Arena", e não depois do "Z")
    fora = sorted(
        (c for c in ligacoes if c.item_id == brinquedo.pk),
        key=lambda c: (arena._normalizar(c.conjunto.nome_brinquedo), c.conjunto.nome_brinquedo),
    )
    return [ficha(c.item, c.quantidade) for c in dentro], [ficha(c.conjunto) for c in fora]
