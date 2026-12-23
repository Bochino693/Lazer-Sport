"""O QUE O PROJETO DEIXA: cada brinquedo de um projeto salvo vira um objeto que fica (LEIA-ME-V10, seção 200).

Apagar o projeto não apaga os brinquedos dele. Ao salvar, a receita (o JSON)
de cada área, loja, móvel e peça criada entra na coleção (`ElementoGuardado`,
`origem="projeto"`), a mesma que o Montar espaço já usa em Pôr. O que é um
produto do cadastro não entra aqui: o 3D dele mora no Objeto 3D do produto
(arquiteto/fila_3d.py).

SEM ENCHER DE RASCUNHO. O editor salva sozinho a cada dois segundos. Então:
  * a mesma forma (blocos, medidas, cores, tema) só existe uma vez, venha de
    que projeto vier; posição, giro, nome e nota não contam;
  * enquanto o objeto está sendo mexido, o item dele ACOMPANHA (`firme=False`):
    muda junto, e some se a pessoa o tirar da sala;
  * ele fica FIRME, e aí não muda nem sai, quando passa meia hora parado ou
    quando o projeto anda (o OK, o passeio, o site, a situação) ou é apagado.
    Mexer num firme começa um item novo.

NADA DO CLIENTE: o nome vem do tipo do brinquedo; o texto do letreiro, a
imagem colada, a nota e o nome que a pessoa digitou ficam no projeto.
"""

from __future__ import annotations

import hashlib
import json
import logging
from datetime import timedelta
from functools import lru_cache

from django.core.cache import cache
from django.db import transaction
from django.utils import timezone

from . import regras

log = logging.getLogger("sistema_interno.arquiteto.alimentar")

#: Parado por este tempo, o objeto está pronto: a próxima mexida nele é outra versão.
MEIA_HORA = timedelta(minutes=30)
#: Um projeto põe no máximo isto de uma vez (o maior tem perto de 60 coisas).
MAXIMO = 120
#: O que é do lugar ou da pessoa, e não da forma do brinquedo.
DO_LUGAR = ("id", "x", "y", "z", "r", "grupo", "nomeGrupo", "travado", "livre", "nome", "nota", "rotulo", "texto")


@lru_cache(maxsize=1)
def _nomes_das_areas():
    return {chave: area.get("nome") or chave for chave, area in regras._areas().items()}


def nome_de(o):
    """Como o painel chama este objeto, só pelo que ele é."""
    if o["tipo"] == "apoio":
        return regras.APOIO.get(o["apoio"], "Móvel")
    blocos = o.get("blocos") or []
    familia = regras.FAMILIAS_DE_BLOCOS.get(o.get("area"), {})
    if len(blocos) == 1 and blocos[0]["t"] in familia:
        if blocos[0].get("loja"):
            return regras.APOIO.get(blocos[0]["loja"], familia[blocos[0]["t"]][0])
        return familia[blocos[0]["t"]][0]
    return _nomes_das_areas().get(o.get("area"), "Brinquedo")


def receita_de(o):
    """O objeto do documento sem o lugar e sem nada do cliente, no centro da própria medida."""
    limpo = {k: v for k, v in o.items() if k not in DO_LUGAR}
    # a arte da lista é do desenho; o texto e a imagem colada são de quem encomendou
    colados = [a for a in o.get("adesivos") or [] if a.get("arte") not in ("texto", "imagem")]
    limpo.pop("adesivos", None)
    if colados:
        limpo["adesivos"] = colados
    return {"id": "o1", "x": 0, "y": 0, "z": 0, "r": 0, **limpo}


def impressao(receita, tema):
    """A impressão digital da forma: dois objetos com a mesma são o mesmo brinquedo."""
    forma = {k: (round(v, 2) if isinstance(v, float) else v) for k, v in receita.items() if k not in DO_LUGAR}
    if forma.get("blocos"):
        forma["blocos"] = sorted(json.dumps(b, sort_keys=True) for b in forma["blocos"])
        forma.pop("semente", None)  # com os blocos dados, a semente só escolhe miudezas
    forma["adesivos"] = [{k: v for k, v in a.items() if k != "id"} for a in forma.get("adesivos") or []]
    return hashlib.sha256(json.dumps([forma, tema], sort_keys=True).encode()).hexdigest()


def do_projeto(pk, doc, quem=None, *, firmar=False):
    """Põe na coleção o que este projeto tem de novo. Devolve quantos entraram."""
    from ..models import ElementoGuardado

    do_banco = ElementoGuardado.objects.filter(origem=ElementoGuardado.Origem.PROJETO)
    tema = doc.get("tema") or "selva"
    formas = {}
    for o in (doc.get("objetos") or [])[: regras.MAX_OBJETOS]:
        if o.get("tipo") in ("area", "apoio") and len(formas) < MAXIMO:
            receita = receita_de(o)
            formas[o["id"]] = (impressao(receita, tema), receita)
    do_banco.filter(projeto_id=pk, firme=False, atualizado__lt=timezone.now() - MEIA_HORA).update(firme=True)
    abertos = {e.chave: e for e in do_banco.filter(projeto_id=pk, firme=False).defer("objetos")}
    # até os que alguém tirou da lista contam: a mesma forma não volta sozinha
    tem = set(ElementoGuardado.objects.filter(impressao__in=[i for i, _r in formas.values()]).values_list("impressao", flat=True))
    novos, sairam = 0, []
    for chave, (marca, receita) in formas.items():
        aberto = abertos.pop(chave, None)
        if aberto and aberto.impressao == marca:
            continue
        if marca in tem:  # virou uma forma que já existe: o rascunho dele não serve mais
            if aberto:
                sairam.append(aberto)
            continue
        tem.add(marca)
        item = aberto or ElementoGuardado(origem=ElementoGuardado.Origem.PROJETO, projeto_id=pk, chave=chave, criado_por=quem, firme=False)
        novos += aberto is None
        item.nome, item.objetos, item.quantos, item.impressao, item.especie, item.tema = nome_de(receita), [receita], 1, marca, receita["tipo"], tema
        item.largura, item.fundo, item.altura = receita["w"], receita["d"], receita["h"]
        item.save()
    sairam += abertos.values()  # estava sendo montado e a pessoa tirou da sala
    if sairam:
        apagar(sairam)
    if firmar:
        firmes(pk)
    return novos


def firmes(pk):
    """O projeto andou: o que ele deixou até aqui não muda mais."""
    from ..models import ElementoGuardado

    ElementoGuardado.objects.filter(origem=ElementoGuardado.Origem.PROJETO, projeto_id=pk, firme=False).update(firme=True)


def apagar(itens):
    """Rascunhos que não valeram: saem com o .glb e a foto."""
    from ..models import ElementoGuardado

    arquivos = [a for e in itens for a in (e.arquivo, e.foto) if a]
    ElementoGuardado.objects.filter(pk__in=[e.pk for e in itens]).delete()
    transaction.on_commit(lambda: soltar_arquivos(arquivos))


def soltar_arquivos(arquivos):
    for arquivo in arquivos:
        try:
            arquivo.delete(save=False)
        except Exception:  # noqa: BLE001 -- sobra no cofre é só espaço
            log.warning("arquivo do objeto guardado não foi apagado", exc_info=True)


def sem_atrapalhar(pk, doc, quem=None, *, firmar=False):
    """O mesmo `do_projeto`, para dentro de outra ação: se falhar, a pessoa não perde o que estava gravando."""
    try:
        with transaction.atomic():
            return do_projeto(pk, doc, quem, firmar=firmar)
    except Exception:  # noqa: BLE001
        log.exception("os objetos do projeto %s não entraram na coleção", pk)
        return 0


def da_receita(criado, quem=None):
    """O objeto criado na conversa entra na mesma lista; se falhar, a criação dele segue."""
    try:
        with transaction.atomic():
            return _da_receita(criado, quem)
    except Exception:  # noqa: BLE001
        log.exception("o objeto criado %s não entrou na coleção", criado.pk)
        return None


def _da_receita(criado, quem):
    """Um por receita (ObjetoCriado): ela mudou, ele muda junto."""
    from ..models import ElementoGuardado

    r, chave = criado.receita or {}, f"c{criado.pk}"
    item = ElementoGuardado.objects.filter(origem=ElementoGuardado.Origem.PROJETO, especie="criado", chave=chave).first()
    # ligado a um produto, quem ganha o 3D é o produto
    vale = criado.ativo and not str(criado.item or "").isdigit() and bool(r.get("partes"))
    if not vale:
        if item and item.ativo:
            ElementoGuardado.objects.filter(pk=item.pk).update(ativo=False)
        return None
    objeto = {"id": "o1", "tipo": "criado", "receita": chave, "x": 0, "y": 0, "z": 0, "r": 0, "w": r.get("w", 1), "d": r.get("d", 1), "h": r.get("h", 1), "frente": r.get("frente", 1)}
    marca = hashlib.sha256(json.dumps([chave, r.get("partes"), objeto["w"], objeto["d"], objeto["h"]], sort_keys=True).encode()).hexdigest()
    novo = item is None
    item = item or ElementoGuardado(origem=ElementoGuardado.Origem.PROJETO, especie="criado", chave=chave, criado_por=quem)
    if novo or item.impressao != marca or item.nome != criado.nome:
        item.nome, item.objetos, item.impressao, item.firme = criado.nome, [objeto], marca, True
        item.largura, item.fundo, item.altura = objeto["w"], objeto["d"], objeto["h"]
        item.save()
    return item


def os_antigos(avisar=None, *, teimar=False):
    """Os projetos e as receitas de antes também alimentam. Uma vez a cada seis horas por servidor, ou pelo comando."""
    from ..models import ObjetoCriado, ProjetoArquiteto

    if not teimar and not cache.add("arquiteto:alimentar:antigos", 1, 6 * 3600):
        return 0
    n, parado = 0, timezone.now() - MEIA_HORA
    for p in ProjetoArquiteto.objects.only("pk", "dados", "atualizado", "criado_por").order_by("pk").iterator(chunk_size=20):
        entrou = sem_atrapalhar(p.pk, p.dados or {}, p.criado_por, firmar=p.atualizado < parado)
        n += entrou
        if avisar and entrou:
            avisar(f"projeto {p.pk}: {entrou} objeto(s)")
    for criado in ObjetoCriado.objects.filter(ativo=True).iterator():
        da_receita(criado, criado.criado_por)
    return n
