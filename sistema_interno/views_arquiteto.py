"""ARQUITETO 3D: a fábrica projeta o espaço do cliente (LEIA-ME-V10, seção 192).

  /arquiteto/                     os projetos salvos e o "Novo projeto";
  /arquiteto/<id>/                o editor: a sala, os objetos, a Arquiteta (IA), as fotos;
  /arquiteto/arquivo/<id>/        uma imagem do projeto (cofre privado);
  /arquiteto/revisoes/<id>/pdf/   o projeto de execução aprovado;
  /producao/projetos/             os projetos aprovados, para a fábrica;
  /producao/projetos/<id>/        o 3D, os processos animados, as pranchas e o que já foi feito.

O passeio do cliente, por link, está em views_arquiteto_publico.py; as opções
guardadas para ele escolher (e o editor aberto numa delas), em
views_arquiteto_opcoes.py.

QUEM ENTRA. Projetar é da equipe comercial (Vendas, Ambulante, Gestão), como
as outras telas de cliente; a parte da fábrica é da Produção e da Gestão. O
arquivo e o PDF abrem para as duas.

A CONTA MORA NO NAVEGADOR (static/interno/arquiteto/): aqui se guarda, se
confere o que chega (arquiteto/regras.py) e se fala com a IA.
"""

from __future__ import annotations

import json
import logging
from pathlib import Path
from urllib.parse import quote

from django.db import transaction
from django.db.models import Count, F, OuterRef, Q, Subquery
from django.core.files.base import ContentFile
from django.core.paginator import Paginator
from django.http import FileResponse, Http404, JsonResponse
from django.shortcuts import get_object_or_404, render
from django.templatetags.static import static
from django.urls import reverse
from django.utils import timezone
from django.views import View

from core import fotos_do_espaco
from core.models import PedidoProjeto3D
from core.objetos_3d import tabela_pronta

from .arquiteto import alimentar, fila_3d, ia, ia_parque, regras, repertorio
from . import projetos_no_site
from .models import ElementoGuardado, FotoDaOpcao, ImagemArquiteto, LicaoDoGerador, ObjetoCriado, OpcaoDoProjeto, ProcessoFeito, ProjetoArquiteto, ProjetoPublicado, RevisaoProjeto
from .permissoes import AMBULANTE, GESTAO, PRODUCAO, VENDAS
from .utils import ErroDeFormulario, exigir_confirmacao_exclusao
from .views import EstoqueInternoRequiredMixin, GestorInternoRequiredMixin, InternoRequiredMixin, RespostaJSONMixin
from .views_arquiteto_cliente import dados_do_campo, filtro_da_busca, ligado, por_cliente, por_lugar

log = logging.getLogger("sistema_interno.arquiteto")

POR_PAGINA = 12
MAX_PDF = 40 * 1024 * 1024
MAX_VIDEO = 40 * 1024 * 1024
MAX_CONVERSA = 80
MIMES = {".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".png": "image/png", ".webp": "image/webp", ".pdf": "application/pdf", ".mp4": "video/mp4", ".webm": "video/webm", ".glb": "model/gltf-binary"}
#: As colunas pesadas: a lista nunca as lê.
PESADAS = ("dados", "conversa", "passeio_dados")


def _codigo(revisao):
    return f"R{revisao:02d}"


def _json_do_pedido(request, campo):
    """O JSON de um campo, venha como texto ou como arquivo (o documento grande vem como arquivo: não esbarra no limite do formulário)."""
    arquivo = request.FILES.get(campo)
    try:
        if arquivo is not None:
            if arquivo.size > regras.MAX_JSON * 2:
                raise ErroDeFormulario("O projeto ficou grande demais para guardar.")
            return json.loads(arquivo.read().decode("utf-8"))
        return json.loads(request.POST.get(campo) or "null")
    except (ValueError, UnicodeDecodeError) as erro:
        raise ErroDeFormulario("Os dados do projeto chegaram incompletos. Tente de novo.") from erro


def _documento(request):
    """(o documento limpo, o que veio). O limpo fica em `request.documento_limpo`: o Histórico guarda o mesmo que foi salvo, sem ler de novo."""
    bruto = _json_do_pedido(request, "dados")
    try:
        request.documento_limpo = regras.limpar_documento(bruto)
        return request.documento_limpo, bruto
    except regras.DocumentoInvalido as erro:
        raise ErroDeFormulario(str(erro)) from erro


def _objetos_criados(refs=()):
    """As receitas criadas: {"c12": {...}}. As mais novas e as que o projeto usa."""
    usadas = {int(r[1:]) for r in refs if str(r).startswith("c") and str(r)[1:].isdigit()}
    novas = list(ObjetoCriado.objects.filter(ativo=True).order_by("-id")[:150])
    faltam = usadas - {o.pk for o in novas}
    if faltam:
        novas += list(ObjetoCriado.objects.filter(pk__in=faltam))
    return {f"c{o.pk}": {**(o.receita or {}), "nome": o.nome, "item": o.item, "pedido": o.pedido, "id": o.pk} for o in novas}


def _guardado_json(e, *, inteiro=False):
    """Um item da coleção; o conteúdo só vai quando a tela pede. `projeto`: entrou sozinho, de um projeto salvo."""
    return {"id": e.pk, "nome": e.nome, "w": e.largura, "d": e.fundo, "h": e.altura, "quantos": e.quantos, "projeto": e.origem == ElementoGuardado.Origem.PROJETO, "tema": regras.TEMAS.get(e.tema, ""), **({"objetos": e.objetos} if inteiro else {})}


def _colecao():
    """O que a equipe guardou e os brinquedos que ficaram dos projetos (as lojas, os móveis e os criados já têm aba própria em Pôr)."""
    todos = ElementoGuardado.objects.filter(ativo=True).defer("objetos")
    dos_projetos = todos.filter(origem=ElementoGuardado.Origem.PROJETO, especie="area", firme=True)
    return [*todos.filter(origem=ElementoGuardado.Origem.EQUIPE)[:400], *dos_projetos[:300]]


#: Quantas decisões da equipe o gerador lê: as mais novas valem mais (pensar.js, aprender).
MAX_LICOES = 80


def _licoes():
    """As decisões da equipe, da mais nova para a mais antiga (vazio antes da migração rodar)."""
    if not tabela_pronta(LicaoDoGerador):
        return []
    return list(LicaoDoGerador.objects.filter(ativo=True).values("tipo", "area", "dados")[:MAX_LICOES])


def _refs_criadas(doc):
    return [o.get("receita") for o in (doc or {}).get("objetos", []) if o.get("tipo") == "criado"]


def _imagem_json(i):
    return {
        "id": i.pk, "tipo": i.tipo, "url": reverse("arquiteto_arquivo", args=[i.pk]), "legenda": i.legenda, "largura": i.largura, "altura": i.altura,
        "cantos": i.cantos or {}, "leitura": i.leitura or {}, "no_passeio": i.no_passeio, "geral": i.projeto_id is None,
    }


def imagens_da_sala(projeto_id, doc, rota):
    """{id: endereço} das imagens que o documento usa na parede ou num adesivo, só as deste projeto. `rota(id)` dá o endereço."""
    usadas = regras.imagens_usadas(doc)
    if not usadas or not projeto_id:
        return {}
    return {pk: rota(pk) for pk in ImagemArquiteto.objects.filter(projeto_id=projeto_id, pk__in=usadas).exclude(tipo=ImagemArquiteto.Tipo.VIDEO).values_list("pk", flat=True)}


def _so_imagens_daqui(doc, projeto_id):
    """A parede e o adesivo só mostram imagem do próprio projeto: a de outro, ou a que já foi apagada, sai do documento."""
    usadas = regras.imagens_usadas(doc)
    if usadas:
        regras.tirar_imagens_de_fora(doc, ImagemArquiteto.objects.filter(projeto_id=projeto_id, pk__in=usadas).exclude(tipo=ImagemArquiteto.Tipo.VIDEO).values_list("pk", flat=True))
    return doc


def entregar(arquivo, nome="", *, baixar=False, publico=False):
    """Um arquivo do cofre: nunca guardado em cache de terceiros nem aberto como página (`publico`: a capa do que está no site)."""
    if not arquivo:
        raise Http404("Sem arquivo.")
    extensao = "." + arquivo.name.rsplit(".", 1)[-1].lower()
    try:
        aberto = arquivo.open("rb")
    except (FileNotFoundError, OSError) as erro:
        raise Http404("O arquivo não está no armazenamento.") from erro
    resposta = FileResponse(aberto, content_type=MIMES.get(extensao, "application/octet-stream"))
    resposta["Cache-Control"] = "public, max-age=2592000, immutable" if publico else "private, max-age=3600"
    resposta["X-Content-Type-Options"] = "nosniff"
    if not publico:
        resposta["X-Robots-Tag"] = "noindex, nofollow"
    if nome:
        resposta["Content-Disposition"] = f"{'attachment' if baixar else 'inline'}; filename*=UTF-8''{quote(nome)}"
    return resposta


class _SemTabela:
    """Antes da migração rodar, a tela avisa em vez de cair."""

    def dispatch(self, request, *args, **kwargs):
        if getattr(request, "is_interno", False) and request.user.is_authenticated and not tabela_pronta(ProjetoArquiteto):
            return render(request, "arquiteto_lista.html", {"tabela_ausente": True})
        return super().dispatch(request, *args, **kwargs)


# ======================================================================
# A LISTA
# ======================================================================
class ArquitetoView(RespostaJSONMixin, _SemTabela, GestorInternoRequiredMixin, View):
    rota_padrao = "arquiteto"

    def get(self, request):
        q = " ".join((request.GET.get("q") or "").split())[:80]
        situacao = request.GET.get("situacao") or ""
        projetos = ProjetoArquiteto.objects.select_related("cliente").defer(*PESADAS)
        if q:
            projetos = projetos.filter(filtro_da_busca(q))
        contagem = dict(ProjetoArquiteto.objects.order_by().values_list("situacao").annotate(n=Count("id")))
        no_site = {}
        if tabela_pronta(ProjetoPublicado):
            no_site = dict(ProjetoPublicado.objects.values_list("projeto_id", "visivel"))
        com_salvos = set()
        if tabela_pronta(OpcaoDoProjeto):
            com_salvos = set(OpcaoDoProjeto.objects.filter(ativo=True).order_by().values_list("projeto_id", flat=True).distinct())
        if situacao == "site":
            projetos = projetos.filter(pk__in=no_site)
        elif situacao == "salvos":
            projetos = projetos.filter(pk__in=com_salvos)
        elif situacao in ProjetoArquiteto.Situacao.values:
            projetos = projetos.filter(situacao=situacao)
        else:
            situacao = ""
            projetos = projetos.exclude(situacao=ProjetoArquiteto.Situacao.ARQUIVADO)
        pagina = Paginator(projetos.order_by("-atualizado", "-id"), POR_PAGINA).get_page(request.GET.get("page"))
        salvos = self._salvos([p.pk for p in pagina.object_list if p.pk in com_salvos])
        for p in pagina.object_list:
            p.site = {None: "", True: "sim", False: "nao"}[no_site.get(p.pk)]
            p.salvos = salvos.get(p.pk, [])
        parametros = request.GET.copy()
        parametros.pop("page", None)
        return render(request, "arquiteto_lista.html", {
            "page_obj": pagina, "projetos": pagina.object_list, "q": q, "situacao": situacao, "query_sem_pagina": parametros.urlencode(),
            "situacoes": [(v, r, contagem.get(v, 0)) for v, r in ProjetoArquiteto.Situacao.choices],
            "total": sum(contagem.values()), "no_site": no_site, "total_no_site": len(no_site), "total_com_salvos": len(com_salvos),
            "programas": list(regras.PROGRAMAS.items()), "temas": list(regras.TEMAS.items()),
            "campo_cliente": dados_do_campo(),
            "pedidos_antigos": PedidoProjeto3D.objects.count() if tabela_pronta(PedidoProjeto3D) else 0,
        })

    @staticmethod
    def _salvos(projetos):
        """{projeto: [{nome, mini}]}: os modelos salvos de cada projeto da página, na ordem deles (seção 204)."""
        if not projetos:
            return {}
        fotos = dict(FotoDaOpcao.objects.filter(opcao__projeto_id__in=projetos, opcao__ativo=True, vista=FotoDaOpcao.Vista.CHEGA).order_by("id").values_list("opcao_id", "id"))
        salvos = {}
        for pk, projeto, nome in OpcaoDoProjeto.objects.filter(projeto_id__in=projetos, ativo=True).values_list("pk", "projeto_id", "nome"):
            salvos.setdefault(projeto, []).append({"nome": nome, "mini": f"{reverse('arquiteto_opcao_foto', args=[fotos[pk]])}?mini=1" if pk in fotos else ""})
        return salvos

    def acao_criar(self, request):
        nome = regras.texto(request.POST.get("nome"), 140)
        if not nome:
            raise ErroDeFormulario("Dê um nome ao projeto (ex.: Shopping Norte, piso 2).", campo="nome")
        largura, comprimento, pe = (regras.numero(str(request.POST.get(c) or "").replace(",", "."), 0, 200) for c in ("largura", "comprimento", "pe_direito"))
        if not (2 <= largura <= 100 and 2 <= comprimento <= 100):
            raise ErroDeFormulario("Diga a largura e o comprimento do espaço, em metros (de 2 a 100).", campo="largura")
        projeto = ProjetoArquiteto(nome=nome, criado_por=request.user, atualizado_por=request.user)
        por_lugar(projeto, request.POST)
        por_cliente(projeto, request.POST)
        tema = request.POST.get("tema") if request.POST.get("tema") in regras.TEMAS else "selva"
        programa = request.POST.get("programa") if request.POST.get("programa") in regras.PROGRAMAS else ""
        doc = {
            "espaco": {
                "contorno": [[-largura / 2, -comprimento / 2], [largura / 2, -comprimento / 2], [largura / 2, comprimento / 2], [-largura / 2, comprimento / 2]],
                "arestas": ["parede"] * 4, "pe_direito": pe or 4,
                # a entrada no meio da frente: a pessoa arrasta depois
                "portas": [{"aresta": 2, "t": largura / 2, "largura": min(3, max(1, largura * 0.3)), "tipo": "entrada"}], "obstaculos": [],
            },
            "objetos": [], "tema": tema, "programa": programa,
        }
        projeto.dados = regras.limpar_documento(doc)
        projeto.resumo = regras.resumo_do_documento(projeto.dados)
        pedido = str(request.POST.get("pedido") or "")
        if pedido.isdigit() and tabela_pronta(PedidoProjeto3D):
            projeto.pedido_do_site = PedidoProjeto3D.objects.filter(pk=int(pedido)).first()
        projeto.save()
        destino = reverse("arquiteto_projeto", args=[projeto.pk]) + ("?gerar=1" if programa else "?comecar=1")
        return self.sucesso(request, "Projeto criado.", url=destino, id=projeto.pk)

    def _projeto(self, request):
        return get_object_or_404(ProjetoArquiteto, pk=request.POST.get("id") if str(request.POST.get("id") or "").isdigit() else 0)

    def acao_duplicar(self, request):
        p = self._projeto(request)
        novo = ProjetoArquiteto.objects.create(
            nome=f"{p.nome} (cópia)"[:140], cliente=p.cliente, cliente_nome=p.cliente_nome, local=p.local, uf=p.uf, dados=p.dados, resumo=p.resumo,
            criado_por=request.user, atualizado_por=request.user,
        )
        self._copiar_imagens(p, novo, request.user)
        return self.sucesso(request, "Cópia criada.", url=reverse("arquiteto_projeto", args=[novo.pk]))

    @staticmethod
    def _copiar_imagens(de, para, quem):
        """As imagens que estão nas paredes e nos adesivos vão junto na cópia: cada projeto só mostra as dele."""
        usadas, novas = regras.imagens_usadas(de.dados), {}
        if not usadas:
            return
        for i in ImagemArquiteto.objects.filter(projeto=de, pk__in=usadas).exclude(tipo=ImagemArquiteto.Tipo.VIDEO):
            try:
                with i.arquivo.open("rb") as aberto:
                    conteudo = ContentFile(aberto.read())
            except OSError:
                continue
            copia = ImagemArquiteto(projeto=para, tipo=i.tipo, legenda=i.legenda, largura=i.largura, altura=i.altura, leitura=i.leitura, enviado_por=quem)
            copia.arquivo.save("imagem." + i.arquivo.name.rsplit(".", 1)[-1], conteudo, save=False)
            copia.save()
            novas[i.pk] = copia.pk
        para.dados = regras.tirar_imagens_de_fora(regras.trocar_imagens(para.dados, novas), novas.values())
        para.save(update_fields=["dados"])

    def acao_situacao(self, request):
        p = self._projeto(request)
        nova = request.POST.get("situacao")
        if nova not in ProjetoArquiteto.Situacao.values:
            raise ErroDeFormulario("Escolha uma situação da lista.")
        ProjetoArquiteto.objects.filter(pk=p.pk).update(situacao=nova)
        alimentar.firmes(p.pk)
        return self.sucesso(request, f"Situação: {ProjetoArquiteto.Situacao(nova).label}.", situacao=nova)

    def acao_site(self, request):
        """Mostra ou esconde, no site, um projeto que já foi publicado (o texto e a capa ficam no editor)."""
        mostrar = request.POST.get("mostrar") == "1"
        publicado = get_object_or_404(ProjetoPublicado.objects.only("id", "projeto_id"), projeto=self._projeto(request))
        publicado.visivel = mostrar
        publicado.save(update_fields=["visivel", "atualizado"])
        projetos_no_site.avisar_o_site()
        return self.sucesso(request, "O projeto aparece no site." if mostrar else "O projeto saiu do site.", visivel=mostrar)

    def acao_excluir(self, request):
        exigir_confirmacao_exclusao(request)
        p = self._projeto(request)
        if p.revisoes.exists():
            raise ErroDeFormulario("Este projeto já foi aprovado e a fábrica pode estar usando. Arquive em vez de excluir.")
        # o projeto sai; os brinquedos que ele criou ficam na coleção (LEIA-ME-V10, seção 200)
        alimentar.sem_atrapalhar(p.pk, p.dados or {}, request.user, firmar=True)
        publicado = ProjetoPublicado.objects.filter(projeto=p).first() if tabela_pronta(ProjetoPublicado) else None
        fotos = [a for f in FotoDaOpcao.objects.filter(opcao__projeto=p) for a in (f.arquivo, f.mini)] if tabela_pronta(FotoDaOpcao) else []
        arquivos = [i.arquivo for i in p.imagens.all()] + [p.capa] + ([publicado.capa] if publicado else []) + fotos
        p.delete()
        if publicado:
            projetos_no_site.avisar_o_site()
        transaction.on_commit(lambda: [_apagar(a) for a in arquivos])
        return self.sucesso(request, "Projeto excluído.")


def _apagar(arquivo):
    try:
        if arquivo:
            arquivo.delete(save=False)
    except Exception:  # noqa: BLE001 -- sobra no cofre é só espaço; não pode desfazer o que a pessoa pediu
        log.warning("arquivo do Arquiteto não foi apagado do cofre", exc_info=True)


# ======================================================================
# O EDITOR
# ======================================================================
class ProjetoArquitetoView(RespostaJSONMixin, _SemTabela, GestorInternoRequiredMixin, View):
    rota_padrao = "arquiteto"
    #: A IA demora e não pode segurar uma transação aberta no banco.
    ACOES_SEM_TRANSACAO = ("conversar", "pensar", "criar_objeto", "ler_fotos", "aprender", "ler_pedido", "ler_esboco", "desenhar_parque")

    def dispatch(self, request, *args, **kwargs):
        self.pk = kwargs.get("pk")
        return super().dispatch(request, *args, **kwargs)

    def _projeto(self, *adiar):
        return get_object_or_404(ProjetoArquiteto.objects.select_related("cliente").defer(*adiar), pk=self.pk)

    def _leituras(self, n=40):
        """[(id, leitura)] das imagens de referência deste projeto e das gerais, da mais nova para a mais antiga."""
        return list(ImagemArquiteto.objects.filter(Q(projeto_id=self.pk) | Q(projeto=None), tipo=ImagemArquiteto.Tipo.REFERENCIA).exclude(leitura={}).order_by("-id").values_list("id", "leitura")[:n])

    def get(self, request, pk):
        projeto = self._projeto()
        return render(request, "arquiteto_editor.html", {"projeto": projeto, "dados": self._dados(request, projeto)})

    def _dados(self, request, projeto):
        """O que o editor lê ao abrir. As opções do cliente entram aqui por cima (views_arquiteto_opcoes.py)."""
        imagens = ImagemArquiteto.objects.filter(Q(projeto=projeto) | Q(projeto=None, tipo=ImagemArquiteto.Tipo.REFERENCIA)).order_by("id")
        return {
            "id": projeto.pk, "nome": projeto.nome, "cliente": projeto.cliente_texto, "local": projeto.local_texto, "cidade": projeto.cidade_e_uf[0], "uf": projeto.cidade_e_uf[1], "situacao": projeto.situacao,
            "situacoes": ProjetoArquiteto.Situacao.choices, "edicao": projeto.edicao, "capa_em_dia": bool(projeto.capa) and (projeto.resumo or {}).get("capa_de") == projeto.edicao, "revisao": projeto.revisao, "mudou": projeto.mudou,
            "documento": projeto.dados, "conversa": projeto.conversa, "catalogo": regras.catalogo(repertorio.aprendidos(self._leituras())), "criados": _objetos_criados(_refs_criadas(projeto.dados)),
            "colecao": [_guardado_json(e) for e in _colecao()],
            "imagens": [_imagem_json(i) for i in imagens], "tem_ia": ia.chave_configurada(), "fila_3d": reverse("arquiteto_fila_3d"), "passeio": _passeio_json(projeto),
            "site": _site_json(ProjetoPublicado.objects.filter(projeto=projeto).defer("dados").first() if tabela_pronta(ProjetoPublicado) else None),
            "revisoes": [_revisao_json(r) for r in projeto.revisoes.defer("dados").select_related("aprovado_por")],
            "campo_cliente": dados_do_campo(projeto),
            "pode_producao": request.user.is_superuser or _tem(request.user, PRODUCAO, GESTAO),
            "montador": request.user.is_superuser,  # "Editar este objeto" abre views_montar_3d.py
        }

    # ------------------------------------------------------------ guardar
    def acao_salvar(self, request):
        doc, bruto = _documento(request)
        _so_imagens_daqui(doc, self.pk)
        edicao = int(regras.numero(request.POST.get("edicao"), 0, 2_000_000_000))
        campos = {"dados": doc, "resumo": regras.resumo_do_documento(doc, _json_do_pedido(request, "resumo")), "edicao": F("edicao") + 1, "atualizado_por": request.user, "atualizado": timezone.now()}
        # só grava em cima da edição que a pessoa abriu: a aba esquecida não apaga o trabalho novo
        if not ProjetoArquiteto.objects.filter(pk=self.pk, edicao=edicao).update(**campos):
            get_object_or_404(ProjetoArquiteto.objects.only("pk"), pk=self.pk)
            return self.erro(request, "Este projeto foi mudado em outra janela ou por outra pessoa. Abra de novo para ver a versão nova.", status=409, conflito=True)
        ProjetoArquiteto.objects.filter(pk=self.pk, revisao__gt=0).update(mudou=True)
        alimentar.sem_atrapalhar(self.pk, doc, request.user)
        return self.sucesso(request, "Projeto salvo.", edicao=edicao + 1)

    def acao_capa(self, request):
        """A foto do projeto na lista, tirada pela tela depois da última mudança. A de uma edição que já passou não entra."""
        capa, edicao = request.FILES.get("capa"), int(regras.numero(request.POST.get("edicao"), 0, 2_000_000_000))
        if capa is None:
            raise ErroDeFormulario("A foto não chegou.")
        projeto = get_object_or_404(ProjetoArquiteto.objects.only("pk", "edicao", "resumo"), pk=self.pk)
        if projeto.edicao != edicao:
            return self.erro(request, "O projeto mudou enquanto a foto saía.", status=409)
        if not self._capa(capa):
            raise ErroDeFormulario("A foto chegou estragada.")
        # salvar refaz o resumo sem este número: a foto velha se entrega sozinha (`capa_em_dia`)
        ProjetoArquiteto.objects.filter(pk=self.pk, edicao=edicao).update(resumo={**(projeto.resumo or {}), "capa_de": edicao})
        return self.sucesso(request, "Foto do projeto atualizada.")

    def _capa(self, capa):
        """Troca a foto do projeto e apaga a antiga. False: o arquivo não é uma imagem, e nada mudou."""
        try:
            pronta = fotos_do_espaco.preparar_imagem(capa, "capa.jpg")
        except fotos_do_espaco.ImagemInvalida:
            return False
        projeto = ProjetoArquiteto.objects.only("capa").get(pk=self.pk)
        antiga = projeto.capa.name
        projeto.capa.save("capa.jpg", pronta, save=False)
        ProjetoArquiteto.objects.filter(pk=self.pk).update(capa=projeto.capa.name)
        if antiga:
            guarda = projeto.capa.storage
            transaction.on_commit(lambda: guarda.delete(antiga))
        return True

    def acao_dados(self, request):
        projeto = self._projeto(*PESADAS)
        nome = regras.texto(request.POST.get("nome"), 140)
        if not nome:
            raise ErroDeFormulario("O projeto precisa de um nome.", campo="nome")
        projeto.nome = nome
        por_lugar(projeto, request.POST)
        por_cliente(projeto, request.POST)
        projeto.save(update_fields=["nome", "local", "uf", "cliente", "cliente_nome", "atualizado"])
        return self.sucesso(
            request, "Dados do projeto guardados.", nome=projeto.nome, cliente=projeto.cliente_texto,
            local=projeto.local_texto, cidade=projeto.local, uf=projeto.uf, ligado=ligado(projeto),
        )

    def acao_situacao(self, request):
        nova = request.POST.get("situacao")
        if nova not in ProjetoArquiteto.Situacao.values:
            raise ErroDeFormulario("Escolha uma situação da lista.")
        if nova in ("aprovado", "producao", "pronto") and not self._projeto(*PESADAS).revisao:
            raise ErroDeFormulario("Dê o OK no projeto primeiro: é ele que gera o projeto de execução para a fábrica.")
        ProjetoArquiteto.objects.filter(pk=self.pk).update(situacao=nova)
        alimentar.firmes(self.pk)
        return self.sucesso(request, f"Situação: {ProjetoArquiteto.Situacao(nova).label}.", situacao=nova)

    # ------------------------------------------------------------ o OK: a revisão aprovada
    def acao_aprovar(self, request):
        """Congela o projeto (R01, R02...) com o PDF de execução que o navegador montou deste documento."""
        doc, _bruto = _documento(request)
        if not doc["objetos"]:
            raise ErroDeFormulario("O projeto está vazio: ponha pelo menos um brinquedo antes do OK.")
        resumo = regras.resumo_do_documento(doc, _json_do_pedido(request, "resumo"))
        if resumo["graves"] and request.POST.get("ciente") != "1":
            raise ErroDeFormulario("A conferência ainda tem erro que impede a montagem. Corrija antes do OK.")
        pdf = request.FILES.get("pdf")
        if pdf is None or pdf.size > MAX_PDF or pdf.read(5) != b"%PDF-":
            raise ErroDeFormulario("O PDF do projeto de execução não chegou inteiro. Tente aprovar de novo.")
        pdf.seek(0)
        projeto = get_object_or_404(ProjetoArquiteto.objects.select_for_update().defer("conversa", "passeio_dados"), pk=self.pk)
        ultima = projeto.revisoes.order_by("-numero").values_list("numero", flat=True).first() or 0
        numero = max(ultima, projeto.revisao) + 1
        revisao = RevisaoProjeto(projeto=projeto, numero=numero, dados=doc, resumo=resumo, nota=regras.texto(request.POST.get("nota"), 400), folhas=int(regras.numero(request.POST.get("folhas"), 0, 2000)), aprovado_por=request.user)
        revisao.pdf.save("projeto.pdf", ContentFile(pdf.read()), save=False)
        revisao.save()
        projeto.dados, projeto.resumo, projeto.revisao, projeto.mudou = doc, resumo, numero, False
        projeto.edicao += 1
        projeto.atualizado_por = request.user
        if projeto.situacao in ("rascunho", "cliente", "arquivado"):
            projeto.situacao = ProjetoArquiteto.Situacao.APROVADO
        projeto.save()
        self._aprender_com(doc)
        alimentar.sem_atrapalhar(self.pk, doc, request.user, firmar=True)
        return self.sucesso(request, f"Projeto aprovado: {revisao.codigo}. O projeto de execução já está na Produção.", revisao=_revisao_json(revisao), edicao=projeto.edicao, situacao=projeto.situacao)

    def _aprender_com(self, doc):
        """O OK é a lição mais forte; aprovar de novo troca a lição, para o mesmo projeto não contar duas vezes."""
        licao = regras.licao_do_documento(doc)
        if licao and tabela_pronta(LicaoDoGerador):
            LicaoDoGerador.objects.update_or_create(projeto_id=self.pk, tipo=LicaoDoGerador.Tipo.APROVADO, defaults={"area": round(regras.area_da_sala(doc["espaco"]["contorno"]), 1), "dados": licao, "criado_por": self.request.user})

    # ------------------------------------------------------------ o gerador aprende com a equipe
    def acao_licoes(self, request):
        """O que o gerador precisa para pensar: as decisões da equipe, os temas das imagens de referência e os formatos que elas ensinaram."""
        leituras = self._leituras()
        temas = [(leitura or {}).get("tema") for _pk, leitura in leituras[:12]]
        return self.sucesso(request, "", licoes=_licoes(), referencias=[t for t in temas if t in regras.TEMAS], formatos=repertorio.aprendidos(leituras))

    def acao_licao(self, request):
        """A pessoa escolheu, misturou ou recusou: cada ideia vira uma lição."""
        brutas = _json_do_pedido(request, "licoes")
        projeto = get_object_or_404(ProjetoArquiteto.objects.only("pk"), pk=self.pk)
        novas = []
        for bruta in (brutas if isinstance(brutas, list) else [])[:4]:
            dados = regras.limpar_licao(bruta)
            if dados and bruta.get("tipo") in ("escolhida", "mesclada", "recusada"):
                novas.append(LicaoDoGerador(projeto=projeto, tipo=bruta["tipo"], area=round(regras.numero(bruta.get("area"), 0, 100000), 1), dados=dados, criado_por=request.user))
        if not novas:
            raise ErroDeFormulario("Nada para aprender.")
        if tabela_pronta(LicaoDoGerador):
            LicaoDoGerador.objects.bulk_create(novas)
        return self.sucesso(request, "", guardadas=len(novas))

    # ------------------------------------------------------------ o passeio do cliente
    def acao_passeio(self, request):
        """Liga, atualiza ou desliga o link; `trocar` gera um código novo (o link antigo para de abrir)."""
        import uuid

        projeto = self._projeto("dados", "conversa")
        fazer = request.POST.get("fazer")
        if fazer == "desligar":
            projeto.passeio_ligado = False
        elif fazer in ("ligar", "atualizar", "mandar"):
            doc = _para_o_publico(_documento(request)[0])
            if fazer == "mandar" and projeto.passeio_ligado and projeto.passeio_dados == json.loads(json.dumps(doc)):
                return self.sucesso(request, "", passeio=_passeio_json(projeto), situacao=projeto.situacao)  # o link já mostra isto (seção 204)
            projeto.passeio_dados, projeto.passeio_em, projeto.passeio_ligado = doc, timezone.now(), True
            alimentar.sem_atrapalhar(self.pk, doc, request.user, firmar=True)
            if projeto.situacao == "rascunho":
                projeto.situacao = ProjetoArquiteto.Situacao.CLIENTE
        elif fazer == "trocar":
            projeto.codigo, projeto.visitas, projeto.visto_em = uuid.uuid4(), 0, None
        else:
            raise ErroDeFormulario("Ação inválida.")
        projeto.save(update_fields=["passeio_dados", "passeio_em", "passeio_ligado", "codigo", "visitas", "visto_em", "situacao", "atualizado"])
        recado = {"desligar": "O link do passeio foi desligado.", "trocar": "Link novo criado; o antigo não abre mais."}.get(fazer, "O cliente já pode abrir o passeio pelo link.")
        return self.sucesso(request, recado, passeio=_passeio_json(projeto), situacao=projeto.situacao)

    # ------------------------------------------------------------ a página Projetos do site
    def acao_site(self, request):
        """Publica (ou atualiza) a cópia que o site mostra; `mostrar`, `esconder` e `tirar` só mexem no que já foi publicado."""
        projeto = self._projeto(*PESADAS)
        fazer = request.POST.get("fazer")
        publicado = ProjetoPublicado.objects.filter(projeto=projeto).first() if tabela_pronta(ProjetoPublicado) else None
        if fazer in ("mostrar", "esconder", "tirar"):
            if publicado is None:
                raise ErroDeFormulario("Este projeto ainda não foi para o site.")
            if fazer == "tirar":
                _apagar(publicado.capa)
                publicado.delete()
                publicado = None
            else:
                publicado.visivel = fazer == "mostrar"
                publicado.save(update_fields=["visivel", "atualizado"])
            projetos_no_site.avisar_o_site()
            recado = {"mostrar": "O projeto aparece no site.", "esconder": "O projeto saiu do site. A cópia fica guardada.", "tirar": "O projeto foi tirado do site."}[fazer]
            return self.sucesso(request, recado, site=_site_json(publicado))
        if fazer != "publicar":
            raise ErroDeFormulario("Ação inválida.")
        titulo = regras.texto(request.POST.get("titulo"), 90)
        if not titulo:
            raise ErroDeFormulario("Dê um título para o site (sem o nome do cliente).", campo="titulo")
        doc = _para_o_publico(_documento(request)[0])
        if not doc["objetos"]:
            raise ErroDeFormulario("O projeto está vazio: ponha pelo menos um brinquedo antes de publicar.")
        capa = request.FILES.get("capa")
        if capa is None and not (publicado and publicado.capa):
            raise ErroDeFormulario("A imagem de capa não chegou. Tente de novo.")
        publicado = publicado or ProjetoPublicado(projeto=projeto)
        antiga = None
        if capa is not None:
            try:
                pronta = fotos_do_espaco.preparar_imagem(capa, "capa.jpg")
            except fotos_do_espaco.ImagemInvalida as erro:
                raise ErroDeFormulario("A imagem de capa não abriu. Tente de novo.") from erro
            antiga = publicado.capa.name or None
            publicado.capa.save("capa.jpg", pronta, save=False)
        itens = _json_do_pedido(request, "itens")
        publicado.titulo, publicado.texto = titulo, regras.texto_longo(request.POST.get("texto"), 900)
        publicado.medidas = regras.texto(request.POST.get("medidas"), 80)
        publicado.itens = [t for t in (regras.texto(i, 80) for i in (itens if isinstance(itens, list) else [])[:30]) if t]
        publicado.ordem = int(regras.numero(request.POST.get("ordem"), 1, 999, 50))
        publicado.dados, publicado.visivel, publicado.publicado_em, publicado.publicado_por = doc, True, timezone.now(), request.user
        publicado.save()
        if antiga:
            guarda = publicado.capa.storage
            transaction.on_commit(lambda: guarda.delete(antiga))
        projetos_no_site.avisar_o_site()
        alimentar.sem_atrapalhar(self.pk, doc, request.user, firmar=True)
        return self.sucesso(request, "Publicado: já está na página Projetos do site.", site=_site_json(publicado))

    # ------------------------------------------------------------ as imagens
    def acao_imagem(self, request):
        tipo = request.POST.get("tipo") if request.POST.get("tipo") in ImagemArquiteto.Tipo.values else ImagemArquiteto.Tipo.FOTO
        geral = tipo == ImagemArquiteto.Tipo.REFERENCIA and request.POST.get("geral") == "1"
        arquivos = request.FILES.getlist("arquivos")[:12]
        if not arquivos:
            raise ErroDeFormulario("Escolha pelo menos uma imagem.")
        # a que vai para a parede ou vira adesivo (editor-paredes.js): guarda o fundo transparente e não se mistura com as fotos do lugar
        para_colar = tipo == ImagemArquiteto.Tipo.FOTO and request.POST.get("para") == "adesivo"
        projeto = get_object_or_404(ProjetoArquiteto.objects.only("pk"), pk=self.pk)
        prontas = []
        for arquivo in arquivos:
            largura = altura = 0
            if tipo == ImagemArquiteto.Tipo.VIDEO:
                cabeca = arquivo.read(16)
                arquivo.seek(0)
                extensao = ".mp4" if cabeca[4:8] == b"ftyp" else ".webm" if cabeca[:4] == b"\x1aE\xdf\xa3" else ""
                if not extensao or arquivo.size > MAX_VIDEO:
                    raise ErroDeFormulario("Mande o vídeo em MP4 ou WEBM, de até 40 MB.")
                pronto = ContentFile(arquivo.read(), name="video" + extensao)
            else:
                try:
                    pronto = fotos_do_espaco.preparar_imagem(arquivo, "foto.jpg", transparencia=para_colar)
                except fotos_do_espaco.ImagemInvalida as erro:
                    raise ErroDeFormulario(str(erro)) from erro
                from PIL import Image

                with Image.open(pronto) as aberta:
                    largura, altura = aberta.size
                pronto.seek(0)
            imagem = ImagemArquiteto(projeto=None if geral else projeto, tipo=tipo, legenda=regras.texto(request.POST.get("legenda"), 160), largura=largura, altura=altura, leitura={"adesivo": True} if para_colar else {}, enviado_por=request.user)
            imagem.arquivo.save(pronto.name, pronto, save=False)
            imagem.save()
            prontas.append(imagem)
        n = len(prontas)
        return self.sucesso(request, "Imagem guardada." if n == 1 else f"{n} imagens guardadas.", imagens=[_imagem_json(i) for i in prontas])

    def _imagem(self, request):
        bruto = str(request.POST.get("imagem") or "")
        return get_object_or_404(ImagemArquiteto, Q(projeto_id=self.pk) | Q(projeto=None), pk=int(bruto) if bruto.isdigit() else 0)

    def acao_imagem_dados(self, request):
        i = self._imagem(request)
        if "legenda" in request.POST:
            i.legenda = regras.texto(request.POST.get("legenda"), 160)
        if "no_passeio" in request.POST:
            i.no_passeio = request.POST.get("no_passeio") == "1" and i.projeto_id is not None
        if "cantos" in request.POST:
            i.cantos = fotos_do_espaco.cantos_da_foto(request.POST.get("cantos")) or {}
        i.save()
        return self.sucesso(request, "Imagem atualizada.", imagem=_imagem_json(i))

    def acao_imagem_excluir(self, request):
        i = self._imagem(request)
        arquivo = i.arquivo
        i.delete()
        transaction.on_commit(lambda: _apagar(arquivo))
        return self.sucesso(request, "Imagem removida.")

    # ------------------------------------------------------------ a Arquiteta
    def _exigir_ia(self):
        if not ia.chave_configurada():
            raise ErroDeFormulario("A inteligência artificial ainda não está ligada neste servidor (falta a chave da Anthropic). As sugestões automáticas continuam funcionando.")

    def _falhou(self, request, erro, oque):
        log.warning("Arquiteto: %s não aconteceu (%s)", oque, erro)
        return self.erro(request, f"A Arquiteta não conseguiu {oque} agora: {erro}.", status=503)

    def acao_conversar(self, request):
        fala = regras.texto(request.POST.get("fala"), 1500)
        if not fala:
            raise ErroDeFormulario("Escreva o que você quer no projeto.")
        self._exigir_ia()
        projeto = self._projeto("dados", "passeio_dados")
        situacao = _json_do_pedido(request, "situacao")
        situacao = situacao if isinstance(situacao, dict) else {}
        historico = [h for h in (projeto.conversa or []) if isinstance(h, dict)] + [{"de": "pessoa", "texto": fala}]
        catalogo, leituras = regras.catalogo(), self._leituras()
        colecao = [_guardado_json(e) for e in _colecao() if e.origem == ElementoGuardado.Origem.EQUIPE][:80]
        try:
            resposta, modelo = ia.conversar(situacao, historico, catalogo, [t for t in (ia.texto_do_aprendizado(leitura) for _pk, leitura in leituras[:12]) if t], colecao, repertorio.aprendidos(leituras))
        except ia.IAIndisponivel as erro:
            return self._falhou(request, erro, "responder")
        ids, familias, blocos = ia.alvos_da_situacao(situacao)
        operacoes, fora = ia.limpar_operacoes(resposta.get("operacoes"), ids, catalogo, familias, blocos, [c["id"] for c in colecao], ia.adesivos_da_situacao(situacao))
        if fora:
            log.info("Arquiteto: %s operação(ões) da IA descartadas", fora)
        texto = regras.texto(resposta.get("fala"), 1500)
        perguntas = [{"texto": regras.texto(p.get("texto"), 300), "opcoes": [regras.texto(o, 60) for o in (p.get("opcoes") or [])[:8]], "varias": bool(p.get("varias"))} for p in (resposta.get("perguntas") or [])[:2]]
        historico.append({"de": "arquiteta", "texto": texto, "perguntas": perguntas, "fez": len(operacoes)})
        ProjetoArquiteto.objects.filter(pk=self.pk).update(conversa=historico[-MAX_CONVERSA:])
        return self.sucesso(request, "Pronto.", fala=texto, perguntas=perguntas, operacoes=operacoes, modelo=modelo)

    def acao_pensar(self, request):
        """Os conceitos das ideias do gerador. Vai a medida, o modelo e o que foi recusado; nome de cliente e de projeto, nunca."""
        self._exigir_ia()
        pedido = _json_do_pedido(request, "pedido")
        if not isinstance(pedido, dict) or not isinstance(pedido.get("sala"), dict):
            raise ErroDeFormulario("A medida da sala não chegou.")
        limpo = {k: pedido[k] for k in ("sala", "modelo", "pesos", "brinquedos_principais", "ja_no_projeto", "maquinas_pedidas", "maquinas_proibidas", "tema", "recusadas", "queixas") if k in pedido}
        limpo["o_que_a_pessoa_disse"] = regras.texto(pedido.get("comentario"), 400)
        limpo["linhas"] = [k for k in regras.LINHAS if k in _linhas_pedidas(pedido.get("linhas"))] or list(regras.LINHAS)
        leituras = self._leituras()
        try:
            resposta, modelo = ia.pensar(limpo, regras.catalogo(), _licoes(), [t for t in (ia.texto_do_aprendizado(leitura) for _pk, leitura in leituras[:12]) if t], repertorio.aprendidos(leituras))
        except ia.IAIndisponivel as erro:
            return self._falhou(request, erro, "pensar os conceitos")
        return self.sucesso(request, "Pronto.", modelo=modelo, **resposta)

    def acao_anotar(self, request):
        """Guarda na conversa o que foi respondido sem a IA (a entrevista por regras)."""
        linhas = _json_do_pedido(request, "falas")
        if not isinstance(linhas, list):
            raise ErroDeFormulario("Nada para guardar.")
        limpas = [{"de": "pessoa" if l.get("de") == "pessoa" else "arquiteta", "texto": regras.texto(l.get("texto"), 1500)} for l in linhas[:20] if isinstance(l, dict) and regras.texto(l.get("texto"), 1500)]
        projeto = self._projeto("dados", "passeio_dados")
        ProjetoArquiteto.objects.filter(pk=self.pk).update(conversa=[*(projeto.conversa or []), *limpas][-MAX_CONVERSA:])
        return self.sucesso(request, "Conversa guardada.")

    def acao_criar_objeto(self, request):
        pedido = regras.texto(request.POST.get("pedido"), 600)
        if len(pedido) < 3:
            raise ErroDeFormulario("Descreva o objeto que você quer (ex.: máquina de garra em forma de foguete, azul e laranja).")
        self._exigir_ia()
        medidas = tuple(regras.numero(str(request.POST.get(c) or "").replace(",", "."), 0, 15) for c in ("largura", "altura", "fundo"))
        anterior = None
        base = str(request.POST.get("base") or "")
        if base.isdigit():
            anterior = get_object_or_404(ObjetoCriado, pk=int(base))
        fotos = []
        for bruto in request.POST.getlist("imagens")[:4]:
            if bruto.isdigit():
                imagem = ImagemArquiteto.objects.filter(Q(projeto_id=self.pk) | Q(projeto=None), pk=int(bruto)).exclude(tipo=ImagemArquiteto.Tipo.VIDEO).first()
                if imagem:
                    with imagem.arquivo.open("rb") as aberto:
                        fotos.append(("image/jpeg", aberto.read()))
        try:
            receita, explicacao, _modelo = ia.criar_objeto(pedido, medidas, fotos, anterior.receita if anterior else None)
        except ia.IAIndisponivel as erro:
            return self._falhou(request, erro, "desenhar o objeto")
        if anterior:
            anterior.receita, anterior.pedido = receita, regras.texto(f"{anterior.pedido} | {pedido}", 600)
            anterior.save()
            objeto = anterior
        else:
            objeto = ObjetoCriado.objects.create(nome=receita["nome"], pedido=pedido, receita=receita, criado_por=request.user)
        alimentar.da_receita(objeto, request.user)
        return self.sucesso(request, f"{objeto.nome} criado. O 3D é meramente ilustrativo.", chave=f"c{objeto.pk}", receita=_objetos_criados([f"c{objeto.pk}"])[f"c{objeto.pk}"], explicacao=explicacao)

    def acao_objeto(self, request):
        """Muda o nome, a receita, o item do catálogo que ele desenha, ou tira da biblioteca."""
        bruto = str(request.POST.get("objeto") or "")
        if bruto == "novo":
            receita = regras.limpar_receita(_json_do_pedido(request, "receita"))
            if not receita:
                raise ErroDeFormulario("O objeto não tem nenhuma forma para guardar.")
            objeto = ObjetoCriado(nome=receita["nome"], receita=receita, criado_por=request.user)
        else:
            objeto = get_object_or_404(ObjetoCriado, pk=int(bruto) if bruto.isdigit() else 0)
        if "nome" in request.POST:
            objeto.nome = regras.texto(request.POST.get("nome"), 80) or objeto.nome
        if "item" in request.POST:
            item = regras.texto(request.POST.get("item"), 80)
            if item and item not in {str(i["id"]) for i in regras.catalogo()["itens"]}:
                raise ErroDeFormulario("Este item não está no catálogo.")
            objeto.item = item
            if item:
                ObjetoCriado.objects.filter(item=item).exclude(pk=objeto.pk).update(item="")
        if request.POST.get("tirar") == "1":
            objeto.ativo = False
        objeto.save()
        alimentar.da_receita(objeto, request.user)
        return self.sucesso(request, "Tirado da biblioteca." if not objeto.ativo else "Objeto guardado.", chave=f"c{objeto.pk}", receita=_objetos_criados([f"c{objeto.pk}"])[f"c{objeto.pk}"])

    # ------------------------------------------------------------ a coleção da equipe
    def acao_colecao(self, request):
        """O conteúdo dos guardados que a tela vai usar ou mostrar (os criados por IA que eles usam vão junto)."""
        ids = _json_do_pedido(request, "ids")
        ids = [int(i) for i in ids[:60] if str(i).isdigit()] if isinstance(ids, list) else []
        itens = list(ElementoGuardado.objects.filter(pk__in=ids))
        refs = [r for e in itens for r in _refs_criadas({"objetos": e.objetos})]
        return self.sucesso(request, "", itens=[_guardado_json(e, inteiro=True) for e in itens], criados=_objetos_criados(refs) if refs else {})

    def acao_guardar_elemento(self, request):
        nome = regras.texto(request.POST.get("nome"), 80)
        if not nome:
            raise ErroDeFormulario("Dê um nome para achar depois.", campo="nome")
        try:
            conjunto = regras.limpar_conjunto(_json_do_pedido(request, "conteudo"))
        except regras.DocumentoInvalido as erro:
            raise ErroDeFormulario(str(erro)) from erro
        if not conjunto:
            raise ErroDeFormulario("Escolha pelo menos uma coisa do projeto para guardar.")
        guardado = ElementoGuardado.objects.create(nome=nome, quantos=len(conjunto["objetos"]), criado_por=request.user, **conjunto)
        return self.sucesso(request, f"{guardado.nome} está na coleção.", item=_guardado_json(guardado, inteiro=True))

    def acao_elemento(self, request):
        """Muda o nome de um guardado ou tira da coleção (os projetos que já usam ficam iguais)."""
        bruto = str(request.POST.get("elemento") or "")
        guardado = get_object_or_404(ElementoGuardado.objects.defer("objetos"), pk=int(bruto) if bruto.isdigit() else 0, ativo=True)
        if request.POST.get("tirar") == "1":
            guardado.ativo = False
        else:
            guardado.nome = regras.texto(request.POST.get("nome"), 80) or guardado.nome
        guardado.save(update_fields=["nome", "ativo", "atualizado"])
        return self.sucesso(request, "Tirado da coleção." if not guardado.ativo else "Nome mudado.", item=_guardado_json(guardado))

    def acao_ler_fotos(self, request):
        self._exigir_ia()
        fotos = list(ImagemArquiteto.objects.filter(projeto_id=self.pk, tipo=ImagemArquiteto.Tipo.FOTO).order_by("-id")[:6])
        if not fotos:
            raise ErroDeFormulario("Mande primeiro as fotos do espaço.")
        dados = []
        for f in fotos:
            with f.arquivo.open("rb") as aberto:
                dados.append(("image/jpeg", aberto.read()))
        try:
            leitura, _modelo = ia.ler_fotos(dados, regras.texto(request.POST.get("anotacao"), 500))
        except ia.IAIndisponivel as erro:
            return self._falhou(request, erro, "ler as fotos")
        ImagemArquiteto.objects.filter(pk=fotos[0].pk).update(leitura=leitura)
        return self.sucesso(request, "Fotos lidas. Confira as medidas antes de usar.", leitura=leitura)

    # ------------------------------------------------------------ o pedido do cliente (seção 206)
    def acao_ler_pedido(self, request):
        """A mensagem colada vira escolhas do gerador. O contato sai do texto antes de ele ir (ia_parque.sem_contato)."""
        self._exigir_ia()
        mensagem = str(request.POST.get("texto") or "").replace("\x00", "").strip()[:4000]
        if len(mensagem) < 10:
            raise ErroDeFormulario("Cole a mensagem do cliente primeiro.")
        try:
            lido, modelo = ia_parque.ler_pedido(mensagem)
        except ia.IAIndisponivel as erro:
            return self._falhou(request, erro, "ler o pedido")
        return self.sucesso(request, "Pedido lido. Confira antes de usar.", lido=lido, modelo=modelo)

    def acao_ler_esboco(self, request):
        """A imagem da planta em quadrados vira a grade. A imagem é lida e esquecida: não fica guardada no projeto."""
        self._exigir_ia()
        arquivo = request.FILES.get("arquivo")
        if arquivo is None:
            raise ErroDeFormulario("Escolha a imagem do desenho.")
        try:
            pronta = fotos_do_espaco.preparar_imagem(arquivo, "desenho.jpg")
        except fotos_do_espaco.ImagemInvalida as erro:
            raise ErroDeFormulario(str(erro)) from erro
        try:
            lido, modelo = ia_parque.ler_esboco("image/jpeg", pronta.read(), regras.texto(request.POST.get("anotacao"), 300))
        except ia.IAIndisponivel as erro:
            return self._falhou(request, erro, "ler o desenho")
        return self.sucesso(request, "Desenho lido. Confira os quadrados antes de usar.", modelo=modelo, **lido)

    def acao_desenhar_parque(self, request):
        """Uma planta de parque por linha pedida; com `para_consertar`, as mesmas plantas com os problemas que o navegador achou."""
        self._exigir_ia()
        pedido = _json_do_pedido(request, "pedido")
        if not isinstance(pedido, dict) or not regras.numero(pedido.get("nx"), 0, 20) or not regras.numero(pedido.get("nz"), 0, 20):
            raise ErroDeFormulario("O tamanho do parque não chegou.")
        try:
            plantas, modelo = ia_parque.desenhar_parque(pedido, _licoes())
        except ia.IAIndisponivel as erro:
            return self._falhou(request, erro, "desenhar a planta")
        return self.sucesso(request, "Pronto.", plantas=plantas, modelo=modelo)

    def acao_aprender(self, request):
        self._exigir_ia()
        i = self._imagem(request)
        if i.tipo != ImagemArquiteto.Tipo.REFERENCIA:
            raise ErroDeFormulario("Só as imagens de referência ensinam a Arquiteta.")
        with i.arquivo.open("rb") as aberto:
            dados = aberto.read()
        try:
            leitura, _modelo = ia.aprender("image/jpeg", dados, i.legenda)
        except ia.IAIndisponivel as erro:
            return self._falhou(request, erro, "estudar a imagem")
        ImagemArquiteto.objects.filter(pk=i.pk).update(leitura=leitura)
        i.leitura = leitura
        formato = repertorio.aprendidos([(i.pk, leitura)])
        return self.sucesso(request, f"Aprendi com esta imagem: o formato “{formato[0]['nome']}” entrou nas ideias." if formato else "Aprendi com esta imagem.", imagem=_imagem_json(i), formato=formato[0] if formato else None)


def _linhas_pedidas(valor):
    """As chaves das linhas, venham elas pela chave ("tematico") ou pelo nome da tela ("Temático")."""
    chaves = {**{k: k for k in regras.LINHAS}, "Moderno": "moderno", "Padrão da casa": "padrao", "Temático": "tematico"}
    return {chaves[v] for v in (valor if isinstance(valor, list) else [])[:6] if isinstance(v, str) and v in chaves}


def _tem(user, *funcoes):
    from .permissoes import tem_funcao

    return tem_funcao(user, *funcoes)


def _para_o_publico(doc):
    """A cópia que sai da fábrica (o link do cliente e o site): sem as notas, sem os critérios de cálculo e sem o pedido (a mensagem do cliente)."""
    doc.pop("criterios", None)
    doc.pop("gerador", None)
    for o in doc["objetos"]:
        o.pop("nota", None)
    return doc


def _endereco_do_site():
    from django.conf import settings

    return str(getattr(settings, "SITE_URL", "") or "https://www.lazersport.com.br").rstrip("/")


def _site_json(publicado):
    if publicado is None:
        return {"publicado": False}
    return {
        "publicado": True, "visivel": publicado.visivel, "titulo": publicado.titulo, "texto": publicado.texto, "ordem": publicado.ordem, "visitas": publicado.visitas,
        "url": _endereco_do_site() + projetos_no_site.endereco(publicado), "em": timezone.localtime(publicado.publicado_em).strftime("%d/%m/%Y %H:%M") if publicado.publicado_em else "",
    }


def _passeio_json(projeto):
    site = _endereco_do_site()
    return {
        "ligado": projeto.passeio_ligado, "url": f"{site}/passeio/{projeto.codigo}/", "visitas": projeto.visitas,
        "em": timezone.localtime(projeto.passeio_em).strftime("%d/%m/%Y %H:%M") if projeto.passeio_em else "",
        "visto": timezone.localtime(projeto.visto_em).strftime("%d/%m/%Y %H:%M") if projeto.visto_em else "",
    }


def _revisao_json(r):
    quem = r.aprovado_por
    return {
        "id": r.pk, "codigo": r.codigo, "numero": r.numero, "folhas": r.folhas, "nota": r.nota, "por": (quem.get_full_name() or quem.username) if quem else "",
        "em": timezone.localtime(r.criacao).strftime("%d/%m/%Y %H:%M") if r.criacao else "", "pdf": reverse("arquiteto_pdf", args=[r.pk]), "producao": reverse("projeto_producao", args=[r.pk]),
    }


# ======================================================================
# OS ARQUIVOS DO COFRE
# ======================================================================
class _EquipeDoProjeto(InternoRequiredMixin):
    """Quem projeta e quem fabrica."""

    funcoes_necessarias = (VENDAS, AMBULANTE, GESTAO, PRODUCAO)


class ArquivoArquitetoView(_EquipeDoProjeto, View):
    def get(self, request, pk):
        return entregar(get_object_or_404(ImagemArquiteto, pk=pk).arquivo)


class ObjetoGuardadoView(_EquipeDoProjeto, View):
    """O .glb ou a foto de um brinquedo que ficou de um projeto (a coleção; só no painel)."""

    def get(self, request, pk, parte):
        e = get_object_or_404(ElementoGuardado.objects.only("arquivo", "foto"), pk=pk)
        return entregar(e.arquivo if parte == "objeto.glb" else e.foto if parte == "foto.jpg" else None)


class FilaDoObjeto3DView(RespostaJSONMixin, GestorInternoRequiredMixin, View):
    """O navegador de alguém da equipe pergunta o que falta virar 3D, desenha e devolve (arquiteto/fila_3d.py).

    O produto do cadastro segue a regra da tela Objetos 3D: só o superadministrador. O brinquedo de um projeto é de quem projeta.
    """

    rota_padrao = "arquiteto"

    def acao_proximo(self, request):
        if request.POST.get("comeco") == "1":
            alimentar.os_antigos()
        so = request.POST.get("so") or ""
        if request.POST.get("refazer") == "1":
            tipo, pk = self._alvo(request, so)
            self._serve(lambda: fila_3d.pedir_de_novo(tipo, pk))
        tarefa, faltam = fila_3d.proximo(com_produtos=request.user.is_superuser, preferir=request.POST.getlist("preferir")[:60], pular=set(request.POST.getlist("pular")[:200]), so=so)
        return self.sucesso(request, "", tarefa=tarefa, faltam=faltam)

    def _alvo(self, request, bruto):
        tipo, _, pk = str(bruto).partition("-")
        if tipo not in ("produto", "guardado") or not pk.isdigit():
            raise ErroDeFormulario("Escolha o objeto.")
        if tipo == "produto" and not request.user.is_superuser:
            raise ErroDeFormulario("Só o superadministrador mexe no objeto 3D dos produtos.", status=403)
        return tipo, int(pk)

    @staticmethod
    def _serve(f):
        try:
            return f()
        except fila_3d.NaoServe as erro:
            raise ErroDeFormulario(str(erro), status=409) from erro

    def acao_guardar(self, request):
        tipo, pk = self._alvo(request, request.POST.get("alvo"))
        arquivo = request.FILES.get("arquivo")
        if tipo == "produto":
            objeto = self._serve(lambda: fila_3d.guardar_produto(pk, arquivo, simples=request.POST.get("simples") == "1"))
            log.info("objeto 3D da IA guardado: %s (%s KB)", objeto.brinquedo, arquivo.size // 1024)
            entrou = True
        else:
            entrou = self._serve(lambda: fila_3d.guardar_guardado(pk, arquivo, request.FILES.get("foto"), request.POST.get("impressao") or "")) is not None
        cartao = ""
        if entrou and request.POST.get("cartao") == "1" and request.user.is_superuser:
            from .views_objetos_3d import cartao_da_ia

            cartao = cartao_da_ia(request, tipo, pk)
        return self.sucesso(request, "Objeto 3D guardado." if entrou else "O objeto mudou; faço de novo.", entrou=entrou, cartao=cartao)


class CapaArquitetoView(_EquipeDoProjeto, View):
    def get(self, request, pk):
        return entregar(get_object_or_404(ProjetoArquiteto.objects.only("capa"), pk=pk).capa)


PROGRAMA_DO_WINDOWS = Path(__file__).resolve().parent / "arquiteto" / "programa" / "Arquiteto-3D.exe"


class ProgramaArquitetoView(GestorInternoRequiredMixin, View):
    """O Arquiteto 3D para Windows (ferramentas/arquiteto): a janela própria e a ponte com o Blender do computador. Baixa quem projeta."""

    def get(self, request):
        if not PROGRAMA_DO_WINDOWS.is_file():
            raise Http404("O programa ainda não foi montado (ferramentas/arquiteto/montar.sh).")
        resposta = FileResponse(PROGRAMA_DO_WINDOWS.open("rb"), as_attachment=True, filename=PROGRAMA_DO_WINDOWS.name, content_type="application/vnd.microsoft.portable-executable")
        resposta["Cache-Control"] = "private, no-cache"
        resposta["X-Content-Type-Options"] = "nosniff"
        return resposta


class PdfArquitetoView(_EquipeDoProjeto, View):
    def get(self, request, pk):
        r = get_object_or_404(RevisaoProjeto.objects.select_related("projeto").defer("dados", "projeto__dados", "projeto__conversa", "projeto__passeio_dados"), pk=pk)
        return entregar(r.pdf, f"Projeto de execução {r.projeto.nome} {r.codigo}.pdf", baixar=request.GET.get("baixar") == "1")


# ======================================================================
# A FÁBRICA
# ======================================================================
NAS_MAOS_DA_FABRICA = ("aprovado", "producao", "pronto")


class ProjetosProducaoView(RespostaJSONMixin, _SemTabela, EstoqueInternoRequiredMixin, View):
    """Os projetos aprovados: a última revisão de cada um."""

    rota_padrao = "projetos_producao"

    def get(self, request):
        situacao = request.GET.get("situacao") if request.GET.get("situacao") in NAS_MAOS_DA_FABRICA else ""
        ultima = RevisaoProjeto.objects.filter(projeto=OuterRef("projeto")).order_by("-numero").values("pk")[:1]
        revisoes = (
            RevisaoProjeto.objects.filter(pk=Subquery(ultima), projeto__situacao__in=[situacao] if situacao else NAS_MAOS_DA_FABRICA)
            .select_related("projeto", "projeto__cliente", "aprovado_por")
            .defer("dados", "projeto__dados", "projeto__conversa", "projeto__passeio_dados")
            .annotate(feitos=Count("processos")).order_by("-criacao", "-id")
        )
        contagem = dict(ProjetoArquiteto.objects.filter(situacao__in=NAS_MAOS_DA_FABRICA).order_by().values_list("situacao").annotate(n=Count("id")))
        pagina = Paginator(revisoes, POR_PAGINA).get_page(request.GET.get("page"))
        return render(request, "arquiteto_producao.html", {
            "page_obj": pagina, "revisoes": pagina.object_list, "situacao": situacao, "query_sem_pagina": f"situacao={situacao}" if situacao else "",
            "situacoes": [(v, r, contagem.get(v, 0)) for v, r in ProjetoArquiteto.Situacao.choices if v in NAS_MAOS_DA_FABRICA],
        })


class ProjetoProducaoView(RespostaJSONMixin, _SemTabela, EstoqueInternoRequiredMixin, View):
    """Uma revisão aprovada: o 3D, os processos (com a animação) e o que já foi feito."""

    rota_padrao = "projetos_producao"

    def dispatch(self, request, *args, **kwargs):
        self.pk = kwargs.get("pk")
        return super().dispatch(request, *args, **kwargs)

    def get(self, request, pk):
        r = get_object_or_404(RevisaoProjeto.objects.select_related("projeto", "projeto__cliente", "aprovado_por").defer("projeto__dados", "projeto__conversa", "projeto__passeio_dados"), pk=pk)
        catalogo = regras.catalogo()
        usados = {o.get("ref") for o in r.dados.get("objetos", []) if o.get("tipo") == "item"}
        return render(request, "arquiteto_fabrica.html", {
            "revisao": r, "projeto": r.projeto,
            "dados": {
                "nome": r.projeto.nome, "cliente": r.projeto.cliente_texto, "local": r.projeto.local_texto, "revisao": _revisao_json(r), "ultima": r.projeto.revisao, "situacao": r.projeto.situacao,
                "documento": r.dados, "catalogo": {**catalogo, "repertorio": [], "itens": [i for i in catalogo["itens"] if str(i["id"]) in usados]},
                "criados": _objetos_criados(_refs_criadas(r.dados)), "feitos": [_feito_json(f) for f in r.processos.select_related("feito_por")],
                "imagens_da_sala": imagens_da_sala(r.projeto_id, r.dados, lambda i: reverse("arquiteto_arquivo", args=[i])),
            },
        })

    def acao_marcar(self, request):
        """Marca (ou desmarca) um processo de uma estrutura como feito."""
        r = get_object_or_404(RevisaoProjeto.objects.select_related("projeto").defer("dados", "projeto__dados", "projeto__conversa", "projeto__passeio_dados"), pk=self.pk)
        estrutura, processo = (regras._chave(str(request.POST.get(c) or "")[:8]) for c in ("estrutura", "processo"))
        if not estrutura or not processo:
            raise ErroDeFormulario("Escolha o processo.")
        if request.POST.get("feito") == "1":
            feito, _novo = ProcessoFeito.objects.get_or_create(revisao=r, estrutura=estrutura, processo=processo, defaults={"feito_por": request.user, "observacao": regras.texto(request.POST.get("observacao"), 300)})
            if r.projeto.situacao == "aprovado":
                ProjetoArquiteto.objects.filter(pk=r.projeto_id).update(situacao="producao")
            return self.sucesso(request, "Processo marcado como feito.", feito=_feito_json(feito))
        ProcessoFeito.objects.filter(revisao=r, estrutura=estrutura, processo=processo).delete()
        return self.sucesso(request, "Processo reaberto.", feito=None)

    def acao_concluir(self, request):
        r = get_object_or_404(RevisaoProjeto.objects.only("projeto_id"), pk=self.pk)
        nova = "pronto" if request.POST.get("pronto") == "1" else "producao"
        ProjetoArquiteto.objects.filter(pk=r.projeto_id).update(situacao=nova)
        return self.sucesso(request, "Projeto concluído." if nova == "pronto" else "Projeto de volta à produção.", situacao=nova)


def _feito_json(f):
    quem = f.feito_por
    return {"estrutura": f.estrutura, "processo": f.processo, "por": (quem.get_full_name() or quem.username) if quem else "", "em": timezone.localtime(f.criacao).strftime("%d/%m %H:%M"), "observacao": f.observacao}


# ======================================================================
# O APLICATIVO
# ======================================================================
def manifesto_arquiteto(request):
    """O Arquiteto 3D instalado no computador ou no tablet: janela própria e ícone próprio."""
    return JsonResponse({
        "id": "/arquiteto/", "name": "Montar espaço kids 3D | Lazer & Sport", "short_name": "Espaço kids 3D", "description": "Projetos de áreas kids em 3D, com projeto de execução.",
        "lang": "pt-BR", "start_url": "/arquiteto/", "scope": "/", "display": "standalone", "orientation": "any", "background_color": "#0b1530", "theme_color": "#0b1530",
        "icons": [{"src": static("interno/arquiteto/icone-192.png"), "sizes": "192x192", "type": "image/png", "purpose": "any"}, {"src": static("interno/arquiteto/icone-512.png"), "sizes": "512x512", "type": "image/png", "purpose": "any maskable"}],
        "shortcuts": [{"name": "Novo projeto", "url": "/arquiteto/?novo=1"}, {"name": "Projetos na fábrica", "url": "/producao/projetos/"}],
    }, content_type="application/manifest+json")


__all__ = ["ArquitetoView", "ProjetoArquitetoView", "ArquivoArquitetoView", "CapaArquitetoView", "PdfArquitetoView", "ProgramaArquitetoView", "ProjetosProducaoView", "ProjetoProducaoView", "manifesto_arquiteto", "entregar"]
