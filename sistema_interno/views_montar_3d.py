"""MONTAR UM OBJETO em 3D (/site/objetos-3d/montar/): a outra metade do Montar espaço kids 3D.

O espaço se monta em views_arquiteto.py; aqui, uma coisa só: um palco com quatro postes, um brinquedão, uma
máquina com a arte da casa. A tela é a oficina (static/interno/arquiteto/oficina.js), em tela cheia, com os
mesmos desenhos e a mesma língua do projeto do espaço. Por isso um entra no outro:

  * o objeto guardado aparece sozinho em Pôr > Coleção de todos os espaços (arquiteto/oficina.py);
  * "Pôr num espaço" põe direto num projeto;
  * do espaço, `?projeto=<id>&grupo=<grupo>` (ou `&objeto=<id>`) abre aqui o que está lá, e "Devolver ao espaço"
    põe de volta no mesmo lugar. Com `&meu=1`, vira um objeto novo e o do projeto fica como está.

Os endereços:
  ?m=<id>            um objeto guardado (`&copia=1`: começa uma cópia dele)
  ?e=<id>            um item da coleção como ponto de partida
  ?por=objeto-<id>   um .glb do acervo como ponto de partida (também modulo-<id> e projeto-<id>)
  ?produto=<id>      um brinquedo ou uma máquina do site como ponto de partida
  ...&usar=1         já pergunta em que espaço pôr;  ...&cores=1  já abre as cores
  ?tipo=brinquedao   já pergunta a medida e mostra as ideias (ou `maquina`: já mostra os gabinetes)

"Aprender de um arquivo": as peças que se repetem num .3ds/.dae/.obj da fábrica viram peças do Laboratório
(core/conversor_3d.pecas_que_se_repetem).
"""

from __future__ import annotations

import base64
import json
import logging

from django.core.exceptions import ValidationError
from django.db import transaction
from django.shortcuts import get_object_or_404, render
from django.urls import reverse
from django.utils import timezone
from django.utils.text import slugify
from django.views import View

from core import arena, conversor_3d, fotos_do_espaco
from core.models import (
    Brinquedos,
    ModuloTresD,
    MontagemTresD,
    ObjetoTresD,
    ObjetoTresDProjeto,
)
from core.objetos_3d import tabela_pronta, validar_glb

from . import acervo_3d
from .arquiteto import maquinas, oficina, regras
from .models import ElementoGuardado, ImagemArquiteto, ProjetoArquiteto
from .templatetags.interno_extras import estatico
from .utils import ErroDeFormulario
from .views import RespostaJSONMixin, SuperusuarioInternoRequiredMixin
from .views_arquiteto import PESADAS, ProjetoArquitetoView, _colecao, _guardado_json, _imagem_json, _json_do_pedido, _objetos_criados, _refs_criadas
from .views_objetos_3d import TETO_DO_ARQUIVO_3D, _medidas_texto, _titulo_e_texto_do_projeto

log = logging.getLogger("sistema_interno.montar_3d")


def _numero_de(valor):
    """O número de um id que veio do endereço ou do formulário, ou 0."""
    valor = str(valor or "").strip()
    return int(valor) if valor.isdigit() and len(valor) < 12 else 0


def _apagar_arquivo(guarda, nome):
    try:
        guarda.delete(nome)
    except Exception as erro:  # noqa: BLE001 -- sobra no armazenamento é só espaço
        log.warning("montagem: arquivo %s não apagado: %r", nome, erro)


def montagens_do_acervo(limite=400):
    """O que a equipe montou, do mais novo ao mais antigo, com a foto: [{id, nome, pecas, medidas, lado, tipo, foto, url, atualizado}]."""
    if not tabela_pronta(MontagemTresD):
        return []
    lista = list(MontagemTresD.objects.filter(ativo=True)[:limite])
    fotos = {e.chave: reverse("arquiteto_guardado", args=[e.pk, "foto.jpg"]) + f"?v={e.atualizado:%y%m%d%H%M%S}" for e in ElementoGuardado.objects.filter(chave__in=[oficina.chave_da_montagem(m.pk) for m in lista]).exclude(foto="").only("chave", "atualizado")}
    return [{
        "id": m.pk, "nome": m.nome, "pecas": oficina.quantas(m.pecas), "medidas": acervo_3d.medidas_claras(m.medidas), "lado": oficina.lado_de(m.pecas), "tipo": acervo_3d.dos_objetos(m.pecas, m.nome, oficina.lado_de(m.pecas))[1],
        "foto": fotos.get(oficina.chave_da_montagem(m.pk), ""), "url": m.url, "atualizado": m.atualizado,
    } for m in lista]


class MontarTresDView(RespostaJSONMixin, SuperusuarioInternoRequiredMixin, View):
    rota_padrao = "montar_3d_inner"
    template_name = "montar_3d_inner.html"
    #: Ler o arquivo da fábrica demora e não grava nada.
    ACOES_SEM_TRANSACAO = ("aprender",)

    # a coleção da equipe é a mesma do editor de espaço
    acao_colecao = ProjetoArquitetoView.acao_colecao
    acao_guardar_elemento = ProjetoArquitetoView.acao_guardar_elemento
    acao_elemento = ProjetoArquitetoView.acao_elemento

    def get(self, request):
        if not tabela_pronta(MontagemTresD):
            return render(request, self.template_name, {"tabela_ausente": True})
        espaco = self._do_espaco(request)
        de_projeto = espaco and espaco["id"]
        montagem, partida = (None, {}) if espaco else self._partida(request)
        if espaco and request.GET.get("meu"):  # "Fazer o meu a partir deste": um objeto novo, e o do projeto fica como está
            partida = {"nome": f"{espaco['nome'] or 'Objeto'} (o meu)"[:120], "tema": espaco["tema"], "do_espaco": True, "pecas": espaco["objetos"]}
            espaco = None
        objetos = espaco["objetos"] if espaco else (montagem or partida).get("pecas") or []
        imagens = oficina.imagens_da_casa().order_by("-id")[:300]
        if de_projeto:
            imagens = [*imagens, *ImagemArquiteto.objects.filter(projeto_id=de_projeto, pk__in=oficina.imagens_do_objeto(objetos))]
        de = request.META.get("HTTP_REFERER") or ""
        no_acervo = request.user.is_superuser and reverse("arquiteto") not in de
        voltar, texto = (espaco["url"], "Voltar ao espaço") if espaco else (reverse("objetos_3d_inner"), "Voltar ao acervo") if no_acervo else (reverse("arquiteto") + "?ver=objetos", "Voltar aos projetos")
        return render(request, self.template_name, {
            "atual": montagem, "voltar": voltar, "voltar_texto": texto,
            "dados": {
                "urls": {"montar": reverse("montar_3d_inner"), "objetos": reverse("objetos_3d_inner"), "arquiteto": reverse("arquiteto")},
                "pode_site": request.user.is_superuser,
                "catalogo": regras.catalogo(), "criados": _objetos_criados(_refs_criadas({"objetos": [o for o in objetos if isinstance(o, dict)]})),
                "colecao": [{**_guardado_json(e), "montagem": oficina.montagem_do_guardado(e)} for e in _colecao()],
                "imagens": [{**_imagem_json(i), "geral": False} for i in imagens],
                "biblioteca": self._biblioteca(), "maquinas": maquinas.galeria(regras.catalogo()["itens"]), "tipos_de_maquina": maquinas.tipos(),
                "montagem": montagem, "partida": partida, "espaco": espaco, "usar": request.GET.get("usar") == "1", "cores": request.GET.get("cores") == "1",
                "montagens": [{k: v for k, v in m.items() if k not in ("url", "atualizado")} for m in montagens_do_acervo()],
                "brinquedos": self._brinquedos(), "categorias": ModuloTresD.Categoria.choices,
            },
        })

    # ------------------------------------------------------------ o que a tela lê ao abrir
    @staticmethod
    def _biblioteca():
        """Os .glb que já existem, prontos para pôr, e as medidas que a equipe mais usa."""
        um = lambda pk, nome, o: {"id": pk, "nome": nome, "url": o.url, "medidas": list(o.medidas or [])}  # noqa: E731
        projetos = []
        if tabela_pronta(ObjetoTresDProjeto):
            for o in ObjetoTresDProjeto.objects.select_related("projeto").order_by("-id"):
                if o.url:
                    projetos.append(um(o.projeto_id, _titulo_e_texto_do_projeto(o.projeto)[0], o))
        return {
            "modulos": [{**um(m.pk, m.nome, m), "categoria": m.categoria} for m in (ModuloTresD.objects.filter(ativo=True) if tabela_pronta(ModuloTresD) else []) if m.url],
            "objetos": [um(o.brinquedo_id, o.brinquedo.nome_brinquedo, o) for o in ObjetoTresD.objects.filter(ativo=True, brinquedo__ativo=True).select_related("brinquedo") if o.url],
            "projetos": projetos,
            "fabrica": [{"id": m["id"], "nome": m["titulo"], "url": estatico(m["arquivo"]), "medidas": list(m["medidas"])} for m in arena.MODELOS_3D],
            "mais_usadas": oficina.mais_usadas(MontagemTresD.objects.filter(ativo=True).values_list("pecas", flat=True)[:300]),
        }

    @staticmethod
    def _brinquedos():
        com_3d = {o.brinquedo_id for o in ObjetoTresD.objects.filter(ativo=True).only("brinquedo_id", "arquivo", "arquivo_estatico") if o.url}
        capas = {str(i["id"]): i.get("capa") or "" for i in regras.catalogo()["itens"]}
        return [{"id": pk, "nome": nome, "tem_3d": pk in com_3d, "capa": capas.get(str(pk), "")} for pk, nome in Brinquedos.objects.filter(ativo=True).order_by("nome_brinquedo").values_list("pk", "nome_brinquedo")]

    def _partida(self, request):
        """(o objeto guardado que se abre, o ponto de partida de um novo)."""
        q, pk = request.GET, _numero_de(request.GET.get("m"))
        if pk:
            m = MontagemTresD.objects.filter(pk=pk).first()
            if m and q.get("copia"):
                return None, {"nome": f"{m.nome} (outro)"[:120], "pecas": m.pecas or []}
            if m:
                return {"id": m.pk, "nome": m.nome, "pecas": m.pecas or []}, {}
        if _numero_de(q.get("e")):
            e = ElementoGuardado.objects.filter(pk=_numero_de(q.get("e"))).first()
            montagem = e and oficina.montagem_do_guardado(e)
            if montagem and (m := MontagemTresD.objects.filter(pk=montagem, ativo=True).first()):
                return {"id": m.pk, "nome": m.nome, "pecas": m.pecas or []}, {}
            if e:
                return None, {"nome": e.nome, "pecas": [{"tipo": "ficha", "v": 2, "tema": e.tema or "selva", "arranjos": {}}, *e.objetos]}
        de, _, numero = str(q.get("por") or "").partition("-")
        if oficina.referencia(de, numero):
            return None, {"arquivo": {"de": de, "ref": oficina.referencia(de, numero)}}
        if _numero_de(q.get("produto")):
            return None, {"produto": _numero_de(q.get("produto"))}
        return None, {"tipo": q.get("tipo")} if q.get("tipo") in ("brinquedao", "maquina", "zero") else {}

    @staticmethod
    def _do_espaco(request):
        """O que está escolhido num projeto do Montar espaço e veio para ser mexido aqui."""
        pk, grupo, um = _numero_de(request.GET.get("projeto")), request.GET.get("grupo") or "", request.GET.get("objeto") or ""
        if not pk or not (grupo or um):
            return None
        projeto = get_object_or_404(ProjetoArquiteto.objects.only("nome", "dados", "edicao"), pk=pk)
        doc = projeto.dados or {}
        objetos = [o for o in doc.get("objetos") or [] if (o.get("grupo") == grupo if grupo else o.get("id") == um)]
        if not objetos:
            return None
        nome = objetos[0].get("nomeGrupo") if grupo else objetos[0].get("nome") or objetos[0].get("rotulo")
        # o objeto do acervo de onde este saiu: a marca no grupo; sem ela, o de mesmo nome
        marca, montagem = grupo.partition("-")[0], None
        if grupo.startswith("mt") and marca[2:].isdigit():
            montagem = MontagemTresD.objects.filter(pk=int(marca[2:]), ativo=True).first()
        if montagem is None and nome:
            montagem = MontagemTresD.objects.filter(nome=nome, ativo=True).first()
        return {
            "id": projeto.pk, "projeto": projeto.nome, "url": reverse("arquiteto_projeto", args=[projeto.pk]), "edicao": projeto.edicao, "tema": doc.get("tema") or "selva",
            "pe": (doc.get("espaco") or {}).get("pe_direito") or 4, "grupo": grupo, "nome": nome or "", "ids": [o["id"] for o in objetos], "objetos": objetos, "livre": any(o.get("livre") for o in objetos),
            "montagem": {"id": montagem.pk, "nome": montagem.nome, "pecas": montagem.pecas if oficina.quantas(montagem.pecas) >= len(objetos) else []} if montagem else None,
        }

    # ------------------------------------------------------------ guardar
    @staticmethod
    def _montagem(request, **filtro):
        return get_object_or_404(MontagemTresD, pk=_numero_de(request.POST.get("id")), **filtro)

    def acao_salvar(self, request):
        """As peças e o nome. O .glb e a foto vêm depois, em `arquivo`: guardar não espera o desenho."""
        nome = regras.texto(request.POST.get("nome"), 120)
        if not nome:
            raise ErroDeFormulario("Dê um nome ao objeto (ex.: Palco com 4 postes).", campo="nome")
        try:
            pecas = oficina.limpar(_json_do_pedido(request, "pecas"))
        except oficina.ObjetoInvalido as erro:
            raise ErroDeFormulario(str(erro)) from erro
        montagem = self._montagem(request) if request.POST.get("id") else MontagemTresD(feito_por=request.user.username)
        conteudo = _json_do_pedido(request, "conteudo")
        novas, trocadas = self._imagens_para_a_casa(pecas[1:], request.user)
        if isinstance(conteudo, dict) and isinstance(conteudo.get("objetos"), list):
            oficina.trocar_imagens([o for o in conteudo["objetos"] if isinstance(o, dict)], trocadas, self._da_casa(pecas[1:]))
        montagem.nome, montagem.pecas, montagem.ativo = nome, pecas, True
        medidas = _json_do_pedido(request, "medidas")
        if isinstance(medidas, list) and len(medidas) == 3:
            montagem.medidas = [round(regras.numero(v, 0, 200), 2) for v in medidas]
        montagem.save()
        item, recado = oficina.por_na_colecao(montagem, conteudo, request.user)
        log.info("objeto montado %s (%d peças) gravado por %s", nome, len(pecas) - 1, request.user.username)
        return self.sucesso(
            request, f"{nome}: guardado.", id=montagem.pk, url=montagem.url, recado=recado, medidas_texto=acervo_3d.medidas_claras(montagem.medidas),
            item={**_guardado_json(item), "montagem": montagem.pk} if item.ativo else None, trocadas=trocadas, imagens=[{**_imagem_json(i), "geral": False} for i in novas],
        )

    @staticmethod
    def _da_casa(objetos):
        return set(oficina.imagens_da_casa().filter(pk__in=oficina.imagens_do_objeto(objetos)).values_list("pk", flat=True))

    def _imagens_para_a_casa(self, objetos, quem):
        """A arte que veio de um projeto ganha uma cópia da casa; o objeto passa a usar a cópia. (as novas, {velha: nova})."""
        usadas = oficina.imagens_do_objeto(objetos)
        faltam = usadas - self._da_casa(objetos)
        novas = oficina.copiar_imagens(ImagemArquiteto.objects.filter(pk__in=faltam).exclude(tipo=ImagemArquiteto.Tipo.VIDEO), None, quem) if faltam else {}
        oficina.trocar_imagens(objetos, novas, (usadas - faltam) | set(novas.values()))
        return list(ImagemArquiteto.objects.filter(pk__in=novas.values())), novas

    def acao_arquivo(self, request):
        """O .glb e a foto do objeto que acabou de ser guardado."""
        montagem = self._montagem(request)
        arquivo = request.FILES.get("arquivo")
        if arquivo is None:
            raise ErroDeFormulario("O arquivo 3D não chegou.")
        try:
            lido = validar_glb(arquivo)
        except ValidationError as erro:
            raise ErroDeFormulario(" ".join(erro.messages)) from erro
        arquivo.seek(0)
        guarda, antigo = montagem.arquivo.storage, montagem.arquivo.name
        montagem.arquivo.save(f"montagem-{slugify(montagem.nome) or 'nova'}.glb", arquivo, save=False)
        novo = montagem.arquivo.name
        try:
            montagem.medidas = lido["medidas"] or montagem.medidas
            montagem.save(update_fields=["arquivo", "medidas", "atualizado"])
            foto = self._foto(montagem, request.FILES.get("foto"), lido["medidas"])
        except Exception:
            _apagar_arquivo(guarda, novo)
            raise
        if antigo and antigo != novo:
            transaction.on_commit(lambda: _apagar_arquivo(guarda, antigo))
        return self.sucesso(request, "Arquivo 3D guardado.", url=montagem.url, foto=foto)

    @staticmethod
    def _foto(montagem, foto, medidas):
        """A miniatura mora no irmão da coleção: é a mesma nos cartões do acervo e dos espaços."""
        e = ElementoGuardado.objects.defer("objetos").filter(chave=oficina.chave_da_montagem(montagem.pk)).first()
        if e is None or foto is None:
            return ""
        try:
            pronta = fotos_do_espaco.preparar_imagem(foto, "foto.jpg")
        except fotos_do_espaco.ImagemInvalida:
            return ""
        guarda, antiga, agora = e.foto.storage, e.foto.name, timezone.now()
        e.foto.save("foto.jpg", pronta, save=False)
        ElementoGuardado.objects.filter(pk=e.pk).update(foto=e.foto.name, medidas=medidas, atualizado=agora)
        if antiga:
            transaction.on_commit(lambda: _apagar_arquivo(guarda, antiga))
        return reverse("arquiteto_guardado", args=[e.pk, "foto.jpg"]) + f"?v={agora:%y%m%d%H%M%S}"

    def acao_ler(self, request):
        montagem = self._montagem(request)
        return self.sucesso(request, "", pecas=montagem.pecas or [], nome=montagem.nome)

    def _mostrar(self, request, sim):
        montagem = self._montagem(request)
        MontagemTresD.objects.filter(pk=montagem.pk).update(ativo=sim)
        ElementoGuardado.objects.filter(chave=oficina.chave_da_montagem(montagem.pk)).update(ativo=sim and oficina.quantas(montagem.pecas) <= regras.MAX_CONJUNTO)
        log.info("objeto montado %s %s por %s", montagem.nome, "voltou" if sim else "saiu do acervo", request.user.username)
        return montagem

    def acao_apagar(self, request):
        """Sai do acervo e da coleção. Nada some: `restaurar` traz de volta, e os espaços que já usam continuam iguais."""
        montagem = self._mostrar(request, False)
        return self.sucesso(request, f"{montagem.nome}: saiu do acervo.", id=montagem.pk)

    def acao_restaurar(self, request):
        montagem = self._mostrar(request, True)
        return self.sucesso(request, f"{montagem.nome}: voltou para o acervo.", id=montagem.pk)

    # ------------------------------------------------------------ as artes
    def acao_imagem(self, request):
        prontas = []
        for arquivo in request.FILES.getlist("arquivos")[:12]:
            try:
                pronto = fotos_do_espaco.preparar_imagem(arquivo, "arte.jpg", transparencia=True)
            except fotos_do_espaco.ImagemInvalida as erro:
                raise ErroDeFormulario(str(erro)) from erro
            from PIL import Image

            with Image.open(pronto) as aberta:
                largura, altura = aberta.size
            pronto.seek(0)
            imagem = ImagemArquiteto(projeto=None, tipo=ImagemArquiteto.Tipo.FOTO, legenda=regras.texto(request.POST.get("legenda") or arquivo.name.rsplit(".", 1)[0], 160), largura=largura, altura=altura, leitura={"adesivo": True, "oficina": True}, enviado_por=request.user)
            imagem.arquivo.save(pronto.name, pronto, save=False)
            imagem.save()
            prontas.append(imagem)
        if not prontas:
            raise ErroDeFormulario("Escolha pelo menos uma imagem.")
        return self.sucesso(request, "Arte guardada.", imagens=[{**_imagem_json(i), "geral": False} for i in prontas])

    # ------------------------------------------------------------ os espaços
    def acao_espacos(self, request):
        """Os projetos do Montar espaço, do mexido há menos tempo ao mais antigo."""
        lista = []
        for p in ProjetoArquiteto.objects.exclude(situacao=ProjetoArquiteto.Situacao.ARQUIVADO).select_related("cliente").defer(*PESADAS).order_by("-atualizado", "-id")[:300]:
            r = p.resumo or {}
            medida = f"{regras.numero(r.get('largura'), 0, 500):g} × {regras.numero(r.get('comprimento'), 0, 500):g} m".replace(".", ",") if r.get("largura") else ""
            lista.append({"id": p.pk, "nome": p.nome, "cliente": p.cliente_texto, "situacao": p.get_situacao_display(), "medidas": medida, "url": reverse("arquiteto_projeto", args=[p.pk]), "capa": reverse("arquiteto_capa", args=[p.pk]) if p.capa else ""})
        return self.sucesso(request, "", espacos=lista)

    def acao_ler_espaco(self, request):
        projeto = get_object_or_404(ProjetoArquiteto.objects.only("nome", "dados", "resumo", "edicao"), pk=_numero_de(request.POST.get("projeto")))
        return self.sucesso(request, "", documento=projeto.dados, resumo=projeto.resumo or {}, edicao=projeto.edicao, nome=projeto.nome)

    def acao_levar_imagens(self, request):
        """Cada projeto só mostra as imagens dele: as artes da casa ganham uma cópia lá. {velha: nova}."""
        projeto = get_object_or_404(ProjetoArquiteto.objects.only("pk"), pk=_numero_de(request.POST.get("projeto")))
        ids = _json_do_pedido(request, "imagens")
        ids = [i for i in ids[:60] if isinstance(i, int)] if isinstance(ids, list) else []
        do_projeto = set(ImagemArquiteto.objects.filter(projeto=projeto, pk__in=ids).values_list("pk", flat=True))
        novas = oficina.copiar_imagens(oficina.imagens_da_casa().filter(pk__in=ids), projeto, request.user)
        return self.sucesso(request, "", trocadas={**{i: i for i in do_projeto}, **novas})

    # ------------------------------------------------------------ aprender
    def acao_aprender(self, request):
        """As peças que se repetem num arquivo 3D da fábrica (para guardar no laboratório)."""
        arquivo = request.FILES.get("arquivo3d")
        if not arquivo:
            raise ErroDeFormulario("Escolha o arquivo 3D (.3ds, .dae, .kmz ou .obj).")
        if arquivo.size > TETO_DO_ARQUIVO_3D:
            raise ErroDeFormulario(f"O arquivo passa de {TETO_DO_ARQUIVO_3D // (1024 * 1024)} MB.")
        try:
            pecas = conversor_3d.pecas_que_se_repetem(
                arquivo.name, arquivo.read(),
                eixo=request.POST.get("eixo") or "auto", unidade=request.POST.get("unidade") or "auto",
            )
        except conversor_3d.ErroDeConversao as exc:
            raise ErroDeFormulario(str(exc)) from exc
        if not pecas:
            return self.sucesso(request, "Nenhuma peça se repete 3 vezes ou mais neste arquivo.", pecas=[])
        return self.sucesso(
            request,
            f"{len(pecas)} peça{'s' if len(pecas) > 1 else ''} que se repete{'m' if len(pecas) > 1 else ''} no arquivo.",
            pecas=[{**{k: v for k, v in p.items() if k != "glb"}, "glb": base64.b64encode(p["glb"]).decode("ascii"),
                    "medidas_texto": _medidas_texto(p["medidas"])} for p in pecas],
        )
