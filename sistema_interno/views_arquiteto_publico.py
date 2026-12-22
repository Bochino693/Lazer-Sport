"""O PASSEIO DO CLIENTE: o projeto em 3D, por link, no celular (LEIA-ME-V10, seção 191).

  /passeio/<código>/              o 3D com as medidas, para girar, andar por dentro e fazer o tour;
  /passeio/<código>/imagem/<id>/  as imagens que a equipe escolheu mostrar.

O cliente só vê o que a equipe publicou no link (`passeio_dados`, uma cópia
sem as notas e sem os dados de fábrica): mexer no projeto depois não muda o
que ele vê até alguém atualizar. O código é aleatório; desligado, a página
diz que o link não vale mais. Nada aqui entra em buscador.
"""

from __future__ import annotations

from django.conf import settings
from django.db.models import F
from django.http import Http404
from django.shortcuts import render
from django.urls import reverse
from django.utils import timezone
from django.views import View

from core.objetos_3d import tabela_pronta

from .arquiteto import regras
from .models import ImagemArquiteto, ProjetoArquiteto
from .views_arquiteto import _objetos_criados, _refs_criadas, entregar


def _projeto(codigo):
    if not tabela_pronta(ProjetoArquiteto):
        return None
    return ProjetoArquiteto.objects.filter(codigo=codigo, passeio_ligado=True).defer("dados", "conversa").first()


class PasseioView(View):
    def get(self, request, codigo):
        projeto = _projeto(codigo)
        if projeto is None or not (projeto.passeio_dados or {}).get("espaco"):
            resposta = render(request, "arquiteto_passeio.html", {"fechado": True, "whatsapp": settings.EMPRESA_WHATSAPP}, status=404)
        else:
            doc = projeto.passeio_dados
            usados = {o.get("ref") for o in doc.get("objetos", []) if o.get("tipo") == "item"}
            catalogo = regras.catalogo()
            chave = f"passeio-{projeto.pk}"
            # a visita da própria equipe não conta, nem a mesma pessoa abrindo de novo
            if not request.user.is_staff and not request.session.get(chave):
                request.session[chave] = True
                ProjetoArquiteto.objects.filter(pk=projeto.pk).update(visitas=F("visitas") + 1, visto_em=timezone.now())
            imagens = projeto.imagens.filter(no_passeio=True).order_by("id")
            criados = _objetos_criados(_refs_criadas(doc))
            usadas = set(_refs_criadas(doc))
            resposta = render(request, "arquiteto_passeio.html", {
                "projeto": projeto, "whatsapp": settings.EMPRESA_WHATSAPP,
                "dados": {
                    "nome": projeto.nome, "documento": doc,
                    "catalogo": {"areas": catalogo["areas"], "componentes": catalogo["componentes"], "fixos": catalogo["fixos"], "itens": [i for i in catalogo["itens"] if str(i["id"]) in usados]},
                    "criados": {k: {c: v for c, v in r.items() if c != "pedido"} for k, r in criados.items() if k in usadas or str(r.get("item") or "") in usados},
                    "imagens": [{"id": i.pk, "tipo": i.tipo, "legenda": i.legenda, "url": reverse("passeio_imagem", args=[projeto.codigo, i.pk])} for i in imagens],
                },
            })
        resposta["X-Robots-Tag"] = "noindex, nofollow"
        resposta["Cache-Control"] = "private, no-store"
        resposta["Referrer-Policy"] = "same-origin"
        return resposta


class PasseioImagemView(View):
    def get(self, request, codigo, pk):
        projeto = _projeto(codigo)
        imagem = ImagemArquiteto.objects.filter(pk=pk, projeto=projeto, no_passeio=True).first() if projeto else None
        if imagem is None:
            raise Http404("Imagem não disponível.")
        return entregar(imagem.arquivo)
