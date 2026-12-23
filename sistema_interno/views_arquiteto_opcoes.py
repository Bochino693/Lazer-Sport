"""AS OPÇÕES PARA O CLIENTE: as ideias do gerador guardadas para ele ver lado a lado e escolher (LEIA-ME-V10, seção 201).

No painel (por cima do editor, views_arquiteto.py):
  /arquiteto/<id>/                 as ações opcoes_guardar, opcao, opcao_fotos e opcoes_link;
  /arquiteto/<id>/?opcao=<id>      o mesmo editor, aberto numa opção: guarda nela, o projeto não muda;
  /arquiteto/opcoes/foto/<id>/     uma foto da opção (cofre privado).

Para o cliente, por link:
  /opcoes/<código>/                a página com as opções;
  /opcoes/<código>/<id>/3d/        o 3D de uma delas (JSON: a página abre um de cada vez);
  /opcoes/<código>/foto/<id>/      as fotos, só as que foram mandadas;
  /opcoes/<código>/imagem/<id>/    as imagens coladas na parede de uma opção mandada;
  /opcoes/<código>/gostei/         a marca de "Gostei desta".

UM CONJUNTO POR PROJETO: os modelos salvos, até MAX_OPCOES. Salvar de novo
junta (ou troca, se a pessoa disser). Vão para o link os que ela escolher, até
MAX_NO_LINK (seção 204). O cliente vê o que foi mandado: mexer num modelo,
tirar ou salvar outros só muda o link quando a equipe manda os de agora. O link segue o do passeio: código aleatório, desliga, troca, fora dos
buscadores, sem notas, sem dados de fábrica e sem o nome do cliente.
"""

from __future__ import annotations

import hashlib
import json
import uuid
from io import BytesIO

from django.conf import settings
from django.core.cache import cache
from django.core.files.base import ContentFile
from django.db import transaction
from django.db.models import F
from django.db.models.functions import Greatest
from django.http import Http404, JsonResponse
from django.shortcuts import get_object_or_404, redirect, render
from django.urls import reverse
from django.utils import timezone
from django.views import View

from core import fotos_do_espaco
from core.objetos_3d import tabela_pronta
from core.registro_cadastro import ip_da_requisicao

from . import views_arquiteto as base
from .arquiteto import regras
from .models import FotoDaOpcao, ImagemArquiteto, LinkDasOpcoes, OpcaoDoProjeto, ProjetoArquiteto
from .utils import ErroDeFormulario
from .views import GestorInternoRequiredMixin
from .views_arquiteto_orcamento import OrcamentoNoEditorMixin
from .views_arquiteto_publico import _dados_do_3d

#: Quantos modelos cabem salvos num projeto, e quantos vão para o cliente: mais que isso lado a lado ninguém compara.
MAX_OPCOES, MAX_NO_LINK = 12, 6
#: As marcas de "Gostei" que um mesmo endereço de internet pode mandar em dez minutos.
MAX_GOSTEI, JANELA_GOSTEI = 30, 600
#: As colunas pesadas: a lista nunca as lê.
PESADAS = ("dados", "dados_no_link")
VISTAS = FotoDaOpcao.Vista.values
#: O nome de cada linha do gerador (repertorio.js) na página do cliente.
LINHAS = {"moderno": "Moderno", "padrao": "Padrão da casa", "tematico": "Temático"}
#: Largura (px) de uma foto que o cliente pode abrir na tela cheia. O celular tira com 1280.
FOTO_BOA = 1200
#: O lado maior (px) da miniatura.
MINI = 480


def _quando(data):
    return timezone.localtime(data).strftime("%d/%m/%Y %H:%M") if data else ""


def _recentes(fotos):
    """{vista: a foto mais nova dela} (as fotos vêm em ordem de criação)."""
    return {f.vista: f for f in fotos}


def opcoes_do(projeto_id):
    """As opções guardadas do projeto, leves, com as fotos."""
    if not tabela_pronta(OpcaoDoProjeto):
        return []
    return list(OpcaoDoProjeto.objects.filter(projeto_id=projeto_id, ativo=True).defer(*PESADAS).prefetch_related("fotos"))


def _opcao_json(o):
    fotos = _recentes(o.fotos.all())
    return {
        "id": o.pk, "nome": o.nome, "ordem": o.ordem, "edicao": o.edicao, "resumo": o.resumo or {}, "gostaram": o.gostaram, "gostou_em": _quando(o.gostou_em),
        "fotos": {v: reverse("arquiteto_opcao_foto", args=[f.pk]) for v, f in fotos.items()},
        "mini": f"{reverse('arquiteto_opcao_foto', args=[fotos['chega'].pk])}?mini=1" if "chega" in fotos else "",
        # a opção mudou depois das fotos, alguma ainda não saiu ou veio pequena da janela das ideias: a tela tira de novo
        "faltam": [v for v in VISTAS if v not in fotos or o.fotos_da_edicao != o.edicao or fotos[v].largura < FOTO_BOA],
        "mandada": bool(o.no_link) and o.no_link.get("edicao") == o.edicao and o.no_link.get("nome") == o.nome,
        "no_link": bool(o.no_link), "editar": f"{reverse('arquiteto_projeto', args=[o.projeto_id])}?opcao={o.pk}",
    }


def _link_json(projeto_id, opcoes):
    link = LinkDasOpcoes.objects.filter(projeto_id=projeto_id).first() if tabela_pronta(LinkDasOpcoes) else None
    if link is None:
        return {"ligado": False, "titulo": "", "visitas": 0, "mudou": False}
    saiu = OpcaoDoProjeto.objects.filter(projeto_id=projeto_id, ativo=False).exists()
    return {
        "ligado": link.ligado, "titulo": link.titulo, "url": f"{base._endereco_do_site()}/opcoes/{link.codigo}/",
        "visitas": link.visitas, "em": _quando(link.mandado_em), "visto": _quando(link.visto_em),
        # o modelo salvo que não foi escolhido para o link não conta como mudança
        "mudou": link.ligado and (saiu or not all(o["mandada"] for o in opcoes if o["no_link"])),
    }


def situacao_das_opcoes(projeto_id):
    """O que a tela mostra depois de cada ação: a lista e o link."""
    opcoes = [_opcao_json(o) for o in opcoes_do(projeto_id)]
    return {"opcoes": opcoes, "link_das_opcoes": _link_json(projeto_id, opcoes), "max_opcoes": MAX_OPCOES, "max_no_link": MAX_NO_LINK}


def _apagar_fotos(fotos):
    """Tira as fotos do banco e, quando a gravação valer, do cofre."""
    fotos = list(fotos)
    arquivos = [a for f in fotos for a in (f.arquivo, f.mini)]
    FotoDaOpcao.objects.filter(pk__in=[f.pk for f in fotos]).delete()
    transaction.on_commit(lambda: [base._apagar(a) for a in arquivos])


def _planta(doc):
    """O documento em texto, sem os códigos sorteados: a mesma ideia gerada de novo dá a mesma planta."""
    nomes = {}

    def sem_codigo(v):
        if isinstance(v, dict):
            return {k: nomes.setdefault(x, len(nomes)) if k in ("id", "grupo") and isinstance(x, str) else sem_codigo(x) for k, x in v.items()}
        return [sem_codigo(x) for x in v] if isinstance(v, list) else v

    return json.dumps(sem_codigo(doc), sort_keys=True)


def _tirar(opcoes, link_ligado):
    """Tira da lista. Com o link aberto, a que o cliente já vê espera a equipe mandar as de agora."""
    for o in opcoes:
        if link_ligado and o.no_link:
            OpcaoDoProjeto.objects.filter(pk=o.pk).update(ativo=False)
        else:
            _apagar_fotos(o.fotos.all())
            o.delete()


def _guardar_foto(opcao, vista, arquivo):
    try:
        pronta = fotos_do_espaco.preparar_imagem(arquivo, f"{vista}.jpg")
    except fotos_do_espaco.ImagemInvalida as erro:
        raise ErroDeFormulario("Uma das fotos da opção não abriu. Tente de novo.") from erro
    from PIL import Image

    pequena = BytesIO()
    with Image.open(pronta) as aberta:
        largura, altura = aberta.size
        mini = aberta.convert("RGB")
        mini.thumbnail((MINI, MINI))
        mini.save(pequena, "JPEG", quality=80, optimize=True, progressive=True)
    pronta.seek(0)
    # a que ainda não foi para o link sai; a do link fica até a equipe mandar as de agora
    _apagar_fotos(opcao.fotos.filter(vista=vista, no_link=False))
    foto = FotoDaOpcao(opcao=opcao, vista=vista, largura=largura, altura=altura)
    foto.arquivo.save(f"{vista}.jpg", pronta, save=False)
    foto.mini.save(f"{vista}-mini.jpg", ContentFile(pequena.getvalue()), save=False)
    foto.save()


# ======================================================================
# O EDITOR, COM AS OPÇÕES
# ======================================================================
class EditorDoArquitetoView(OrcamentoNoEditorMixin, base.ProjetoArquitetoView):
    """O editor do projeto; com ?opcao=<id>, o mesmo editor aberto numa opção guardada."""

    #: O que é só do projeto: numa opção, a pessoa usa a opção como projeto primeiro.
    SO_NO_PROJETO = ("aprovar", "capa", "passeio", "site", "situacao", "dados")

    def _da_opcao(self):
        """O id da opção em que o editor está aberto, ou None."""
        pedido = str(self.request.GET.get("opcao") or "")
        return int(pedido) if pedido.isdigit() and len(pedido) < 10 else None

    def _opcao(self, pk, *adiar):
        return get_object_or_404(OpcaoDoProjeto.objects.defer(*adiar), pk=pk, projeto_id=self.pk, ativo=True)

    def despachar_acao(self, request):
        if self._da_opcao() and request.POST.get("action") in self.SO_NO_PROJETO:
            raise ErroDeFormulario("Isto é uma opção para o cliente. Toque em “Usar como projeto” primeiro, ou volte ao projeto.")
        return super().despachar_acao(request)

    def get(self, request, pk):
        if self._da_opcao() and not (tabela_pronta(OpcaoDoProjeto) and OpcaoDoProjeto.objects.filter(pk=self._da_opcao(), projeto_id=pk, ativo=True).exists()):
            return redirect("arquiteto_projeto", pk=pk)
        return super().get(request, pk)

    def _dados(self, request, projeto):
        opcao = self._opcao(self._da_opcao(), "dados_no_link") if self._da_opcao() else None
        if opcao:
            projeto.dados, projeto.edicao, projeto.revisao, projeto.mudou = opcao.dados, opcao.edicao, 0, False  # só na memória: o projeto não muda
        return {**super()._dados(request, projeto), **situacao_das_opcoes(projeto.pk), "opcao": opcao.pk if opcao else None, "projeto_url": reverse("arquiteto_projeto", args=[projeto.pk])}

    # ------------------------------------------------------------ guardar
    def acao_salvar(self, request):
        """Na opção, guarda nela: o projeto, a capa e a revisão ficam como estão."""
        if not self._da_opcao():
            return super().acao_salvar(request)
        opcao = self._opcao(self._da_opcao(), *PESADAS)
        doc = base._so_imagens_daqui(base._documento(request)[0], self.pk)
        edicao = int(regras.numero(request.POST.get("edicao"), 0, 2_000_000_000))
        resumo = regras.limpar_resumo_da_opcao(opcao.resumo, doc)
        if not OpcaoDoProjeto.objects.filter(pk=opcao.pk, edicao=edicao).update(dados=doc, resumo=resumo, edicao=F("edicao") + 1, atualizado=timezone.now()):
            return self.erro(request, "Esta opção foi mudada em outra janela ou por outra pessoa. Abra de novo para ver a versão nova.", status=409, conflito=True)
        return self.sucesso(request, "Opção guardada.", edicao=edicao + 1)

    def _link_ligado(self):
        return LinkDasOpcoes.objects.filter(projeto_id=self.pk, ligado=True).exists()

    def _resposta(self, request, recado, **mais):
        return self.sucesso(request, recado, **situacao_das_opcoes(self.pk), **mais)

    def acao_opcoes_guardar(self, request):
        """Guarda de uma vez as ideias marcadas; `trocar`: as que estavam guardadas saem. Ou entram todas, ou nenhuma.

        A mesma planta com o mesmo nome não entra duas vezes: `novas` traz o modelo que já estava salvo."""
        quantas = int(regras.numero(request.POST.get("quantas"), 0, 99))
        if not quantas:
            raise ErroDeFormulario("Marque pelo menos um modelo para salvar.")
        projeto = get_object_or_404(ProjetoArquiteto.objects.select_for_update().only("pk"), pk=self.pk)
        atuais = list(OpcaoDoProjeto.objects.filter(projeto=projeto, ativo=True).defer(*PESADAS))
        trocar = request.POST.get("trocar") == "1"
        pedidas = []
        for i in range(quantas):
            try:
                doc = regras.limpar_documento(base._json_do_pedido(request, f"dados_{i}"))
            except regras.DocumentoInvalido as erro:
                raise ErroDeFormulario(str(erro)) from erro
            if not doc["objetos"]:
                raise ErroDeFormulario("Um dos modelos chegou vazio. Tente salvar de novo.")
            pedidas.append((i, regras.texto(request.POST.get(f"nome_{i}"), 60), base._so_imagens_daqui(doc, self.pk)))
        iguais = {} if trocar else self._ja_salvas(atuais, pedidas)
        ja = 0 if trocar else len(atuais)
        if ja + quantas - len(iguais) > MAX_OPCOES:
            raise ErroDeFormulario(f"Cabem até {MAX_OPCOES} modelos salvos por projeto{f' e {ja} já estão salvos' if ja else ''}. Desmarque algum ou troque os salvos.")
        if trocar:
            _tirar(atuais, self._link_ligado())
        ordem = max((o.ordem for o in atuais), default=0) if not trocar else 0
        novas = []
        for i, nome, doc in pedidas:
            if i in iguais:
                novas.append(iguais[i])
                continue
            ordem += 1
            opcao = OpcaoDoProjeto.objects.create(
                projeto=projeto, nome=nome or f"Opção {ordem}", ordem=ordem, dados=doc,
                resumo=regras.limpar_resumo_da_opcao(base._json_do_pedido(request, f"resumo_{i}"), doc), fotos_da_edicao=1, criado_por=request.user,
            )
            foto = request.FILES.get(f"foto_{i}")
            if foto is not None:
                _guardar_foto(opcao, FotoDaOpcao.Vista.CHEGA, foto)
            novas.append(opcao.pk)
        return self._resposta(request, "Modelo salvo" if quantas == 1 else f"{quantas} modelos salvos", novas=novas)

    @staticmethod
    def _ja_salvas(atuais, pedidas):
        """{índice da pedida: pk}: as que já estão salvas, com o mesmo nome e a mesma planta. Só lê a planta de quem tem o nome igual."""
        nomes = {nome for _, nome, _ in pedidas if nome}
        candidatas = [o.pk for o in atuais if o.nome in nomes]
        if not candidatas:
            return {}
        salvas = {(nome, _planta(dados)): pk for pk, nome, dados in OpcaoDoProjeto.objects.filter(pk__in=candidatas).order_by("-ordem", "-pk").values_list("pk", "nome", "dados")}
        return {i: salvas[(nome, _planta(doc))] for i, nome, doc in pedidas if (nome, _planta(doc)) in salvas}

    def acao_opcoes(self, request):
        """Como estão a lista e o link agora (o cliente pode ter marcado uma)."""
        return self._resposta(request, "")

    def acao_opcao(self, request):
        """Uma opção: abrir a planta dela, mudar o nome, tirar."""
        bruto, fazer = str(request.POST.get("opcao") or ""), request.POST.get("fazer")
        opcao = self._opcao(int(bruto) if bruto.isdigit() else 0, "dados_no_link", *(() if fazer == "abrir" else ("dados",)))
        if fazer == "abrir":
            return self.sucesso(request, "", documento=opcao.dados, criados=base._objetos_criados(base._refs_criadas(opcao.dados)), edicao=opcao.edicao)
        if fazer == "nome":
            nome = regras.texto(request.POST.get("nome"), 60)
            if not nome:
                raise ErroDeFormulario("A opção precisa de um nome: é ele que o cliente lê.", campo="nome")
            opcao.nome = nome
            opcao.save(update_fields=["nome", "atualizado"])
            return self._resposta(request, "Nome mudado.")
        if fazer == "tirar":
            ligado = self._link_ligado()
            espera = ligado and bool(opcao.no_link)
            _tirar([opcao], ligado)
            return self._resposta(request, "Opção tirada daqui. O cliente ainda vê até você mandar as de agora." if espera else "Opção tirada.")
        raise ErroDeFormulario("Ação inválida.")

    def acao_opcao_fotos(self, request):
        """As fotos e o resumo de uma edição da opção, tirados pela tela. Os da edição que já passou não entram."""
        bruto = str(request.POST.get("opcao") or "")
        opcao = self._opcao(int(bruto) if bruto.isdigit() else 0, "dados_no_link")
        if int(regras.numero(request.POST.get("edicao"), 0, 2_000_000_000)) != opcao.edicao:
            return self.erro(request, "A opção mudou enquanto as fotos saíam. Tire de novo.", status=409, conflito=True)
        for vista in VISTAS:
            arquivo = request.FILES.get(f"foto_{vista}")
            if arquivo is not None:
                _guardar_foto(opcao, vista, arquivo)
        if "resumo" in request.POST or "resumo" in request.FILES:
            opcao.resumo = regras.limpar_resumo_da_opcao(base._json_do_pedido(request, "resumo"), opcao.dados)
        if set(VISTAS) <= set(opcao.fotos.values_list("vista", flat=True)):
            opcao.fotos_da_edicao = opcao.edicao
        opcao.save(update_fields=["resumo", "fotos_da_edicao", "atualizado"])
        return self._resposta(request, "Fotos guardadas.")

    # ------------------------------------------------------------ o link
    def acao_opcoes_link(self, request):
        """Liga, manda os de agora (`quais`: só estes; sem dizer, todos), desliga ou troca o endereço."""
        fazer = request.POST.get("fazer")
        link, _novo = LinkDasOpcoes.objects.get_or_create(projeto_id=get_object_or_404(ProjetoArquiteto.objects.only("pk"), pk=self.pk).pk)
        if fazer == "desligar":
            link.ligado = False
            link.save(update_fields=["ligado", "atualizado"])
            # sem link aberto ninguém mais espera: as que tinham saído da lista somem de vez
            _tirar(OpcaoDoProjeto.objects.filter(projeto_id=self.pk, ativo=False).defer(*PESADAS), False)
            return self._resposta(request, "O link das opções foi desligado.")
        if fazer == "trocar":
            link.codigo, link.visitas, link.visto_em = uuid.uuid4(), 0, None
            link.save(update_fields=["codigo", "visitas", "visto_em", "atualizado"])
            return self._resposta(request, "Link novo criado; o antigo não abre mais.")
        if fazer not in ("ligar", "atualizar"):
            raise ErroDeFormulario("Ação inválida.")
        opcoes = list(OpcaoDoProjeto.objects.filter(projeto_id=self.pk, ativo=True).defer("dados_no_link").prefetch_related("fotos"))
        if not opcoes:
            raise ErroDeFormulario("Salve pelo menos um modelo antes de criar o link.")
        quais = {int(q) for q in (request.POST.get("quais") or "").split(",") if q.isdigit() and len(q) < 10}
        ficam_fora = [o.pk for o in opcoes if quais and o.pk not in quais]
        opcoes = [o for o in opcoes if o.pk not in ficam_fora]
        if quais and len(opcoes) != len(quais):
            return self.erro(request, "Um dos modelos escolhidos não está mais aqui. Confira e mande de novo.", status=409, conflito=True, **situacao_das_opcoes(self.pk))
        if len(opcoes) > MAX_NO_LINK:
            raise ErroDeFormulario(f"Escolha até {MAX_NO_LINK} modelos para mandar: mais que isso o cliente não compara.")
        if any(not o.fotos.all() for o in opcoes):
            raise ErroDeFormulario("Uma das opções ainda está sem foto. Espere as fotos saírem e tente de novo.")
        for o in opcoes:
            o.no_link, o.dados_no_link = {"nome": o.nome, "ordem": o.ordem, "edicao": o.edicao, "resumo": o.resumo}, base._para_o_publico(o.dados)
            o.save(update_fields=["no_link", "dados_no_link", "atualizado"])
            novas = _recentes(o.fotos.all())
            _apagar_fotos(f for f in o.fotos.all() if novas[f.vista].pk != f.pk)
            FotoDaOpcao.objects.filter(pk__in=[f.pk for f in novas.values()]).update(no_link=True)
        if ficam_fora:
            OpcaoDoProjeto.objects.filter(pk__in=ficam_fora).exclude(no_link={}).update(no_link={}, dados_no_link={})
            FotoDaOpcao.objects.filter(opcao_id__in=ficam_fora, no_link=True).update(no_link=False)
        _tirar(OpcaoDoProjeto.objects.filter(projeto_id=self.pk, ativo=False).defer(*PESADAS), False)
        if "titulo" in request.POST:
            link.titulo = regras.texto(request.POST.get("titulo"), 90)
        link.ligado, link.mandado_em = True, timezone.now()
        link.save(update_fields=["ligado", "mandado_em", "titulo", "atualizado"])
        ProjetoArquiteto.objects.filter(pk=self.pk, situacao="rascunho").update(situacao=ProjetoArquiteto.Situacao.CLIENTE)
        situacao = ProjetoArquiteto.objects.values_list("situacao", flat=True).get(pk=self.pk)
        return self._resposta(request, "O cliente já pode abrir as opções pelo link.", situacao=situacao)


def _entregar_foto(request, foto):
    return base.entregar(foto.mini if request.GET.get("mini") and foto.mini else foto.arquivo)


class OpcaoFotoArquitetoView(GestorInternoRequiredMixin, View):
    """Uma foto da opção, para quem apresenta ao cliente (?mini=1: a pequena)."""

    def get(self, request, pk):
        return _entregar_foto(request, get_object_or_404(FotoDaOpcao, pk=pk))


# ======================================================================
# A PÁGINA DO CLIENTE
# ======================================================================
def _link(codigo):
    if not tabela_pronta(LinkDasOpcoes):
        return None
    return LinkDasOpcoes.objects.filter(codigo=codigo, ligado=True).first()


def _mandadas(link):
    """O que o cliente vê, na ordem que foi mandada (a que saiu da lista também, até a equipe mandar as de agora)."""
    return OpcaoDoProjeto.objects.filter(projeto_id=link.projeto_id).exclude(no_link={})


def _privada(resposta):
    resposta["X-Robots-Tag"] = "noindex, nofollow"
    resposta["Cache-Control"] = "private, no-store"
    resposta["Referrer-Policy"] = "same-origin"
    return resposta


def _chave_da_visita(link):
    return f"opcoes-{link.pk}"


class OpcoesView(View):
    def get(self, request, codigo):
        link = _link(codigo)
        guardadas = list(_mandadas(link).defer(*PESADAS).prefetch_related("fotos")) if link else []
        if not guardadas:
            return _privada(render(request, "arquiteto_passeio.html", {"fechado": True, "whatsapp": settings.EMPRESA_WHATSAPP}, status=404))
        visita = request.session.get(_chave_da_visita(link))
        if not isinstance(visita, dict):
            visita = {}
            # a visita da própria equipe não conta, nem a mesma pessoa abrindo de novo
            if not request.user.is_staff:
                request.session[_chave_da_visita(link)] = {"gostei": 0}
                LinkDasOpcoes.objects.filter(pk=link.pk).update(visitas=F("visitas") + 1, visto_em=timezone.now())
        opcoes = []
        for n, o in enumerate(sorted(guardadas, key=lambda o: (o.no_link.get("ordem", 0), o.pk)), 1):
            fotos = {f.vista: f for f in o.fotos.all() if f.no_link}
            resumo, nome = o.no_link.get("resumo") or {}, o.no_link.get("nome") or o.nome
            principais = [i for i in resumo.get("itens", []) if i.get("grupo") == "brinquedo"]
            opcoes.append({
                "id": o.pk, "n": n, "nome": nome, "resumo": resumo, "gostei": visita.get("gostei") == o.pk,
                "fotos": [{"vista": v, "nome": FotoDaOpcao.Vista(v).label, "url": reverse("opcoes_foto", args=[link.codigo, fotos[v].pk]), "largura": fotos[v].largura, "altura": fotos[v].altura} for v in VISTAS if v in fotos],
                "principais": principais, "mais": principais[5:] + [i for i in resumo.get("itens", []) if i.get("grupo") != "brinquedo"], "linha": LINHAS.get(resumo.get("linha"), ""),
                "recado": f"Olá! Vi as opções do meu espaço e gostei da {n}: {nome}.", "url_3d": reverse("opcoes_3d", args=[link.codigo, o.pk]),
            })
        n = len(opcoes)
        return _privada(render(request, "arquiteto_opcoes.html", {
            "tem_maquinas": any(o["resumo"].get("maquinas") for o in opcoes), "tem_brinquedos": any(o["resumo"].get("brinquedos") for o in opcoes),
            "titulo": link.titulo or ("O seu espaço" if n == 1 else f"{ {2: 'Duas', 3: 'Três', 4: 'Quatro', 5: 'Cinco', 6: 'Seis'}.get(n, n)} ideias para o seu espaço"),
            "opcoes": opcoes, "sala": opcoes[0]["resumo"], "whatsapp": settings.EMPRESA_WHATSAPP, "gostei_url": reverse("opcoes_gostei", args=[link.codigo]),
        }))


class OpcaoEm3DView(View):
    """O 3D de uma opção: a página pede quando o cliente toca nela."""

    def get(self, request, codigo, pk):
        link = _link(codigo)
        opcao = _mandadas(link).filter(pk=pk).defer("dados").first() if link else None
        if opcao is None:
            return _privada(JsonResponse({"msg": "Este link não vale mais."}, status=404))
        nome = opcao.no_link.get("nome") or opcao.nome
        return _privada(JsonResponse({**_dados_do_3d(nome, opcao.dados_no_link), "imagens_da_sala": base.imagens_da_sala(opcao.projeto_id, opcao.dados_no_link, lambda i: reverse("opcoes_imagem", args=[link.codigo, i]))}))


class OpcaoFotoView(View):
    def get(self, request, codigo, pk):
        link = _link(codigo)
        foto = FotoDaOpcao.objects.filter(pk=pk, no_link=True, opcao__projeto_id=link.projeto_id).first() if link else None
        if foto is None:
            raise Http404("Foto não disponível.")
        return _entregar_foto(request, foto)


class OpcoesImagemView(View):
    """A imagem que aparece na parede ou num adesivo de uma opção mandada."""

    def get(self, request, codigo, pk):
        link = _link(codigo)
        imagem = ImagemArquiteto.objects.filter(pk=pk, projeto_id=link.projeto_id).first() if link else None
        if imagem is None or not any(pk in regras.imagens_usadas(doc) for doc in _mandadas(link).values_list("dados_no_link", flat=True)):
            raise Http404("Imagem não disponível.")
        return base.entregar(imagem.arquivo)


def _passou_do_limite(request):
    """A mesma internet marcando sem parar: a conta fica no cache, sem guardar o endereço de ninguém."""
    ip = ip_da_requisicao(request)[0] or "sem-ip"
    chave = "opcoes-gostei:" + hashlib.sha256(f"{settings.SECRET_KEY}{ip}".encode()).hexdigest()[:24]
    if cache.add(chave, 1, JANELA_GOSTEI):
        return False
    try:
        return cache.incr(chave) > MAX_GOSTEI
    except ValueError:
        return False


class GosteiView(View):
    """A marca do cliente, sem login: uma por visita. Marcar outra muda a marca de lugar; tocar na mesma tira."""

    def post(self, request, codigo):
        link = _link(codigo)
        pedido = str(request.POST.get("opcao") or "")
        opcao = _mandadas(link).filter(pk=int(pedido)).defer(*PESADAS).first() if link and pedido.isdigit() and len(pedido) < 10 else None
        if opcao is None:
            return _privada(JsonResponse({"msg": "Este link não vale mais."}, status=404))
        if request.user.is_staff:
            return _privada(JsonResponse({"gostei": opcao.pk, "equipe": True}))
        if _passou_do_limite(request):
            return _privada(JsonResponse({"msg": "Muitas marcas seguidas. Espere alguns minutos."}, status=429))
        visita = request.session.get(_chave_da_visita(link))
        antes = visita.get("gostei", 0) if isinstance(visita, dict) else 0
        agora = 0 if antes == opcao.pk else opcao.pk
        if antes:
            _mandadas(link).filter(pk=antes).update(gostaram=Greatest(F("gostaram"), 1) - 1)
        if agora:
            _mandadas(link).filter(pk=agora).update(gostaram=F("gostaram") + 1, gostou_em=timezone.now())
        request.session[_chave_da_visita(link)] = {"gostei": agora}
        return _privada(JsonResponse({"gostei": agora}))


__all__ = ["EditorDoArquitetoView", "GosteiView", "OpcaoEm3DView", "OpcaoFotoArquitetoView", "OpcaoFotoView", "OpcoesImagemView", "OpcoesView"]
