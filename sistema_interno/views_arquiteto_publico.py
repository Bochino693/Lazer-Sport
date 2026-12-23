"""O PASSEIO DO CLIENTE e os PROJETOS EM 3D DO SITE (LEIA-ME-V10, seção 192).

  /passeio/<código>/              o 3D com as medidas, para girar, andar por dentro e fazer o tour;
  /passeio/<código>/imagem/<id>/  as imagens que a equipe escolheu mostrar e as que estão coladas na sala;
  /projetos/<id>/<título>/        o mesmo 3D, público, dos projetos que a equipe pôs no site;
  /projetos/<id>/capa-<v>.jpg     a imagem de capa deles.

O cliente só vê o que a equipe publicou no link (`passeio_dados`, uma cópia
sem as notas e sem os dados de fábrica): mexer no projeto depois não muda o
que ele vê até alguém atualizar. O código é aleatório; desligado, a página
diz que o link não vale mais. O passeio não entra em buscador; o projeto do
site entra, e mostra só o que foi escrito para o público.
"""

from __future__ import annotations

from django.conf import settings
from django.db.models import F
from django.http import Http404
from django.shortcuts import get_object_or_404, redirect, render
from django.urls import reverse
from django.utils import timezone
from django.views import View

from core.objetos_3d import tabela_pronta

from .arquiteto import regras
from . import projetos_no_site
from .models import ImagemArquiteto, ProjetoArquiteto, ProjetoPublicado
from .views_arquiteto import _objetos_criados, _refs_criadas, entregar, imagens_da_sala


def _projeto(codigo):
    if not tabela_pronta(ProjetoArquiteto):
        return None
    return ProjetoArquiteto.objects.filter(codigo=codigo, passeio_ligado=True).defer("dados", "conversa").first()


def _dados_do_3d(nome, doc):
    """O que o 3D da página pública precisa: o documento, só as máquinas usadas nele e os objetos criados."""
    doc = {c: v for c, v in doc.items() if c != "gerador"}  # o pedido e as notas da equipe não saem, nem das cópias antigas
    usados = {o.get("ref") for o in doc.get("objetos", []) if o.get("tipo") == "item"}
    catalogo, refs = regras.catalogo(), set(_refs_criadas(doc))
    criados = _objetos_criados(refs)
    return {
        "nome": nome, "documento": doc, "imagens": [],
        "catalogo": {"areas": catalogo["areas"], "componentes": catalogo["componentes"], "fixos": catalogo["fixos"], "itens": [i for i in catalogo["itens"] if str(i["id"]) in usados]},
        "criados": {k: {c: v for c, v in r.items() if c != "pedido"} for k, r in criados.items() if k in refs or str(r.get("item") or "") in usados},
    }


class PasseioView(View):
    def get(self, request, codigo):
        projeto = _projeto(codigo)
        if projeto is None or not (projeto.passeio_dados or {}).get("espaco"):
            resposta = render(request, "arquiteto_passeio.html", {"fechado": True, "whatsapp": settings.EMPRESA_WHATSAPP}, status=404)
        else:
            chave = f"passeio-{projeto.pk}"
            # a visita da própria equipe não conta, nem a mesma pessoa abrindo de novo
            if not request.user.is_staff and not request.session.get(chave):
                request.session[chave] = True
                ProjetoArquiteto.objects.filter(pk=projeto.pk).update(visitas=F("visitas") + 1, visto_em=timezone.now())
            imagens = projeto.imagens.filter(no_passeio=True).order_by("id")
            resposta = render(request, "arquiteto_passeio.html", {
                "titulo": projeto.nome, "whatsapp": settings.EMPRESA_WHATSAPP,
                "dados": {**_dados_do_3d(projeto.nome, projeto.passeio_dados), "imagens": [{"id": i.pk, "tipo": i.tipo, "legenda": i.legenda, "url": reverse("passeio_imagem", args=[projeto.codigo, i.pk])} for i in imagens],
                    "imagens_da_sala": imagens_da_sala(projeto.pk, projeto.passeio_dados, lambda i: reverse("passeio_imagem", args=[projeto.codigo, i]))},
            })
        resposta["X-Robots-Tag"] = "noindex, nofollow"
        resposta["Cache-Control"] = "private, no-store"
        resposta["Referrer-Policy"] = "same-origin"
        return resposta


class PasseioImagemView(View):
    def get(self, request, codigo, pk):
        projeto = _projeto(codigo)
        imagem = ImagemArquiteto.objects.filter(pk=pk, projeto=projeto).first() if projeto else None
        # a escolhida para o cliente, ou a que já aparece na parede e nos adesivos do 3D que foi publicado para ele
        if imagem is None or not (imagem.no_passeio or pk in regras.imagens_usadas(projeto.passeio_dados)):
            raise Http404("Imagem não disponível.")
        return entregar(imagem.arquivo)


# ======================================================================
# OS PROJETOS EM 3D DO SITE
# ======================================================================
def _publicado(pk):
    if not tabela_pronta(ProjetoPublicado):
        raise Http404("Projeto não disponível.")
    return get_object_or_404(projetos_no_site.visiveis(), pk=pk)


class Projeto3DView(View):
    def get(self, request, pk, slug):
        publicado = _publicado(pk)
        certo = projetos_no_site.endereco(publicado)
        if request.path != certo:
            return redirect(certo, permanent=True)
        chave = f"projeto-3d-{pk}"
        if not request.user.is_staff and not request.session.get(chave):
            request.session[chave] = True
            ProjetoPublicado.objects.filter(pk=pk).update(visitas=F("visitas") + 1)
        resposta = render(request, "arquiteto_passeio.html", {
            "titulo": publicado.titulo, "site": publicado, "endereco": certo, "capa": projetos_no_site.endereco_da_capa(publicado),
            "pedido": f"Olá! Vi no site o projeto “{publicado.titulo}” e quero um parecido.",
            "whatsapp": settings.EMPRESA_WHATSAPP, "dados": _dados_do_3d(publicado.titulo, publicado.dados),
        })
        resposta["Cache-Control"] = "private, max-age=0, must-revalidate"
        return resposta


class Projeto3DCapaView(View):
    def get(self, request, pk, versao):
        return entregar(_publicado(pk).capa, publico=True)
