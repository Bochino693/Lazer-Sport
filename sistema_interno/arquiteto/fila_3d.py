"""A FILA DO 3D DA IA: o que falta virar .glb, quem faz e o que chega (LEIA-ME-V10, seção 200).

O Montar espaço kids 3D desenha cada máquina no navegador. Aqui esse desenho
vira o OBJETO 3D DO CADASTRO (`core.ObjetoTresD`), e o brinquedo de um projeto
salvo ganha o .glb e a foto dele (`ElementoGuardado`, arquiteto/alimentar.py).
Quem desenha é o navegador (arquiteto/para-cadastro.js), em horas ociosas; o
servidor diz o que falta, reserva para uma pessoa só e confere o que chega.

O QUE A IA NUNCA FAZ: trocar o objeto de uma pessoa ou o que vem com o site,
refazer o que alguém tirou, nem mostrar nada no site (nasce `ativo=False`).
"""

from __future__ import annotations

import hashlib
import json
from datetime import timedelta

from django.core.exceptions import ValidationError
from django.db import IntegrityError, transaction
from django.db.models import Q
from django.utils import timezone
from django.utils.text import slugify

from core import fotos_do_espaco
from core.models import Brinquedos, ObjetoTresD
from core.objetos_3d import validar_glb_do_desenho

from . import regras

#: Mudou o jeito de desenhar as máquinas ou de montar o .glb? Suba este número: os da IA se refazem sozinhos.
VERSAO = "1"
#: A mesma `VERSAO` de maquinas3d.js (as imagens dos gabinetes); o teste reprova se só uma mudar.
VERSAO_DAS_IMAGENS = "2"
#: Quem pegou um desenho tem este prazo; depois ele volta para a fila (a pessoa fechou a tela).
PRAZO = timedelta(minutes=3)
#: O objeto que ainda está sendo mexido no projeto espera assentar antes de ganhar o .glb.
ASSENTAR = timedelta(minutes=3)
#: `desenho_ia` de quem recebeu, de uma pessoa, um objeto da coleção: não se troca pelo desenho da máquina.
DA_COLECAO = "colecao-"
#: No fim da assinatura: o produto ainda não tem desenho próprio, e o objeto é a forma do tipo dele com a foto do site.
SIMPLES = "~"


def versao():
    return f"v{VERSAO}.{VERSAO_DAS_IMAGENS}"


def _resumo(*partes):
    return hashlib.sha256(json.dumps(partes, sort_keys=True).encode()).hexdigest()[:16]


def assinatura_do_produto(item, receita=None):
    """O que faz o desenho ser outro: a versão, a medida do cadastro e o feitio (ou a receita ligada ao item)."""
    return f"{versao()}-{_resumo(item['desenho'], item['medidas'], item['adesivos'] and item['adesivos'][0]['slug'], receita)}"


def assinatura_do_guardado(elemento):
    return f"{versao()}-{elemento.impressao[:16]}"


# ======================================================================
# O QUE FALTA
# ======================================================================
def _receitas_ligadas():
    from ..models import ObjetoCriado

    return {o.item: o for o in ObjetoCriado.objects.filter(ativo=True).exclude(item="")}


def produtos():
    """[(id, item, receita, objeto)] dos produtos que a IA desenha: os do catálogo sem 3D de verdade."""
    itens = {int(i["id"]): i for i in regras.catalogo()["itens"] if str(i["id"]).isdigit() and not i["modelo"]}
    objetos = {o.brinquedo_id: o for o in ObjetoTresD.objects.filter(brinquedo_id__in=itens)}
    # o catálogo fica guardado na memória: um produto apagado há pouco ainda pode estar nele
    existem = set(Brinquedos.objects.filter(pk__in=itens).values_list("pk", flat=True))
    ligadas = _receitas_ligadas()
    # quem tem registro de uma pessoa (mesmo desligado) não é da IA
    return [(pk, item, ligadas.get(str(pk)), objetos.get(pk)) for pk, item in itens.items() if pk in existem and not (objetos.get(pk) and not objetos[pk].feito_pela_ia)]


def _pronto(objeto, assinatura):
    if objeto is None:
        return False
    if objeto.desenho_ia == ObjetoTresD.RECUSADO:
        return True
    return bool(objeto.arquivo) and (objeto.desenho_ia.rstrip(SIMPLES) == assinatura or objeto.desenho_ia.startswith(DA_COLECAO))


def produtos_que_faltam():
    faltam = []
    for pk, item, criado, objeto in produtos():
        if not _pronto(objeto, assinatura_do_produto(item, criado.receita if criado else None)):
            faltam.append((pk, item, criado, objeto))
    return faltam


def guardados_que_faltam():
    from ..models import ElementoGuardado

    do_banco = ElementoGuardado.objects.filter(origem=ElementoGuardado.Origem.PROJETO, ativo=True).filter(Q(firme=True) | Q(atualizado__lt=timezone.now() - ASSENTAR))
    return [e for e in do_banco.defer("objetos").order_by("id") if not e.arquivo or e.desenho_ia != assinatura_do_guardado(e)]


# ======================================================================
# PEGAR UM
# ======================================================================
def _reservar_produto(pk, objeto):
    """A reserva é uma linha do banco: dois navegadores não desenham o mesmo produto."""
    agora = timezone.now()
    if objeto is None:
        try:
            with transaction.atomic():
                # bulk_create: não dispara a limpeza do cache do site, que não muda com isto
                ObjetoTresD.objects.bulk_create([ObjetoTresD(brinquedo_id=pk, feito_pela_ia=True, ativo=False, exibir_na_arena=False, ia_ate=agora + PRAZO)])
            return True
        except IntegrityError:
            return False
    livre = ObjetoTresD.objects.filter(pk=objeto.pk, feito_pela_ia=True).filter(Q(ia_ate=None) | Q(ia_ate__lt=agora))
    return bool(livre.update(ia_ate=agora + PRAZO))


def _tarefa_do_produto(pk, item, criado):
    a, largura, fundo = item["medidas"]
    tarefa = {"tipo": "produto", "id": pk, "nome": item["nome"], "medidas": item["medidas"], "item": item, "criados": {}}
    lugar = {"id": "o1", "x": 0, "y": 0, "z": 0, "r": 0, "w": largura, "d": fundo, "h": a}
    if criado:
        chave = f"c{criado.pk}"
        tarefa["criados"] = {chave: criado.receita}
        tarefa["objetos"] = [{**lugar, "tipo": "criado", "receita": chave, "frente": 1}]
    else:
        tarefa["objetos"] = [{**lugar, "tipo": "item", "ref": str(pk)}]
    return tarefa


def _tarefa_do_guardado(e):
    from ..models import ElementoGuardado, ObjetoCriado

    objetos = ElementoGuardado.objects.values_list("objetos", flat=True).get(pk=e.pk)
    refs = [int(str(o.get("receita"))[1:]) for o in objetos if o.get("tipo") == "criado" and str(o.get("receita"))[1:].isdigit()]
    return {
        "tipo": "guardado", "id": e.pk, "nome": e.nome, "medidas": [e.altura, e.largura, e.fundo], "tema": e.tema or "selva", "objetos": objetos, "impressao": e.impressao,
        "criados": {f"c{c.pk}": c.receita for c in ObjetoCriado.objects.filter(pk__in=refs)},
    }


def proximo(*, com_produtos, preferir=(), pular=(), so=""):
    """A próxima coisa a desenhar, já reservada: (tarefa ou None, quantas faltam ao todo)."""
    faltam_p = produtos_que_faltam() if com_produtos else []
    faltam_g = guardados_que_faltam()
    total = len(faltam_p) + len(faltam_g)
    preferir = {int(p) for p in preferir if str(p).isdigit()}
    fila = [("produto", f[0], f) for f in faltam_p if f[0] in preferir] + [("guardado", e.pk, e) for e in faltam_g] + [("produto", f[0], f) for f in faltam_p if f[0] not in preferir]
    if com_produtos and not preferir:  # na tela dos objetos, os produtos vão na frente
        fila.sort(key=lambda q: q[0] != "produto")
    for tipo, pk, dado in fila:
        chave = f"{tipo}-{pk}"
        if chave in pular or (so and chave != so):
            continue
        if tipo == "produto":
            _pk, item, criado, objeto = dado
            if _reservar_produto(pk, objeto):
                return _tarefa_do_produto(pk, item, criado), total
        else:
            agora = timezone.now()
            if type(dado).objects.filter(pk=pk).filter(Q(ia_ate=None) | Q(ia_ate__lt=agora)).update(ia_ate=agora + PRAZO):
                return _tarefa_do_guardado(dado), total
    return None, total


# ======================================================================
# RECEBER
# ======================================================================
class NaoServe(ValueError):
    """O que chegou não entra; a mensagem vai para a tela."""


def _conferir(arquivo, medidas):
    if arquivo is None:
        raise NaoServe("O objeto não chegou.")
    try:
        lido = validar_glb_do_desenho(arquivo)
    except ValidationError as erro:
        raise NaoServe(" ".join(erro.messages)) from erro
    # o desenho pode ter um letreiro que passa um pouco; o dobro ou a metade é outra coisa
    for veio, era in zip(lido["medidas"], medidas):
        if era and era > 0.05 and not 0.5 <= veio / era <= 1.8:
            raise NaoServe("O objeto chegou fora da medida do cadastro.")
    return lido


def _trocar_arquivo(objeto, campo, nome, conteudo):
    """Põe o arquivo novo; o antigo só sai depois que o banco gravou, e o novo sai se ele não gravar."""
    guarda, antigo = getattr(objeto, campo).storage, getattr(objeto, campo).name
    getattr(objeto, campo).save(nome, conteudo, save=False)
    novo = getattr(objeto, campo).name
    if antigo and antigo != novo:
        transaction.on_commit(lambda: _apagar(guarda, antigo))
    return lambda: _apagar(guarda, novo)


def _apagar(guarda, nome):
    try:
        guarda.delete(nome)
    except Exception:  # noqa: BLE001 -- sobra no armazenamento é só espaço
        import logging

        logging.getLogger("sistema_interno.arquiteto.fila_3d").warning("arquivo 3D %s não foi apagado", nome, exc_info=True)


def guardar_produto(pk, arquivo, simples=False):
    """O .glb de um produto. Nunca por cima do objeto de uma pessoa, nem do que ela tirou enquanto se desenhava."""
    achado = next((p for p in produtos() if p[0] == pk), None)
    if achado is None:
        raise NaoServe("Este produto já tem o objeto 3D de uma pessoa.")
    _pk, item, criado, _objeto = achado
    lido = _conferir(arquivo, item["medidas"])
    desfazer = None
    try:
        with transaction.atomic():
            objeto = ObjetoTresD.objects.select_for_update().filter(brinquedo_id=pk).first()
            if objeto is None or not objeto.feito_pela_ia or objeto.desenho_ia == ObjetoTresD.RECUSADO:
                raise NaoServe("Este produto já tem o objeto 3D de uma pessoa.")
            assinatura = assinatura_do_produto(item, criado.receita if criado else None)
            desfazer = _trocar_arquivo(objeto, "arquivo", f"ia-{slugify(item['nome'])[:40] or 'objeto'}-{pk}-{assinatura[-6:]}.glb", arquivo)
            campos = {"arquivo": objeto.arquivo.name, "arquivo_estatico": "", "codigo": "", "cores": lido["cores"], "medidas": lido["medidas"], "desenho_ia": assinatura + (SIMPLES if simples else ""), "ia_ate": None, "atualizado": timezone.now()}
            if objeto.ativo:  # já está no site: o cache dele precisa saber
                for campo, valor in campos.items():
                    setattr(objeto, campo, valor)
                objeto.save()
            else:
                ObjetoTresD.objects.filter(pk=objeto.pk).update(**campos)
    except Exception:
        if desfazer:
            desfazer()
        raise
    return ObjetoTresD.objects.get(brinquedo_id=pk)


def guardar_guardado(pk, arquivo, foto, impressao):
    """O .glb e a foto do brinquedo de um projeto. None quando ele mudou enquanto se desenhava (volta para a fila)."""
    from ..models import ElementoGuardado

    e = ElementoGuardado.objects.defer("objetos").filter(pk=pk, origem=ElementoGuardado.Origem.PROJETO, ativo=True).first()
    if e is None:
        raise NaoServe("Este objeto saiu da lista.")
    if e.impressao != impressao:
        ElementoGuardado.objects.filter(pk=pk).update(ia_ate=None)
        return None
    # a medida de um brinquedo é a do desenho pronto (o toldo da loja e a escada passam do módulo do documento)
    lido = _conferir(arquivo, [])
    try:
        pronta = fotos_do_espaco.preparar_imagem(foto, "foto.jpg") if foto is not None else None
    except fotos_do_espaco.ImagemInvalida:
        pronta = None
    desfazer = []
    try:
        with transaction.atomic():
            desfazer.append(_trocar_arquivo(e, "arquivo", "objeto.glb", arquivo))
            if pronta is not None:
                desfazer.append(_trocar_arquivo(e, "foto", "foto.jpg", pronta))
            # update: `atualizado` é de quando a FORMA mudou (é ele que diz se o objeto está parado)
            ElementoGuardado.objects.filter(pk=pk).update(arquivo=e.arquivo.name, foto=e.foto.name, medidas=lido["medidas"], altura=lido["medidas"][0], desenho_ia=assinatura_do_guardado(e), ia_ate=None)
    except Exception:
        for f in desfazer:
            f()
        raise
    return ElementoGuardado.objects.defer("objetos").get(pk=pk)


# ======================================================================
# O QUE A PESSOA MANDA
# ======================================================================
def pedir_de_novo(tipo, pk):
    """"Refazer este": volta para a fila, mesmo o que tinha sido tirado. O de uma pessoa não."""
    from ..models import ElementoGuardado

    if tipo == "guardado":
        ElementoGuardado.objects.filter(pk=pk, origem=ElementoGuardado.Origem.PROJETO).update(ativo=True, desenho_ia="", ia_ate=None)
        return
    objeto = ObjetoTresD.objects.filter(brinquedo_id=pk).first()
    if objeto and not objeto.feito_pela_ia:
        raise NaoServe("Este objeto 3D foi enviado por uma pessoa: a IA não troca. Tire o objeto antes, se quiser o da IA.")
    if objeto:
        ObjetoTresD.objects.filter(pk=objeto.pk).update(desenho_ia="", ia_ate=None)


def ligar_ao_produto(elemento, brinquedo):
    """O brinquedo de um projeto vira o Objeto 3D de um produto, por ordem de uma pessoa. Nasce guardado, como os outros."""
    if not elemento.arquivo:
        raise NaoServe("O 3D deste objeto ainda não ficou pronto.")
    objeto = ObjetoTresD.objects.filter(brinquedo=brinquedo).first() or ObjetoTresD(brinquedo=brinquedo, feito_pela_ia=True, ativo=False, exibir_na_arena=False)
    if not objeto.feito_pela_ia:
        raise NaoServe(f"{brinquedo.nome_brinquedo} já tem um objeto 3D enviado por uma pessoa.")
    with elemento.arquivo.open("rb") as aberto:
        from django.core.files.base import ContentFile

        conteudo = ContentFile(aberto.read())
    desfazer = _trocar_arquivo(objeto, "arquivo", f"ia-{slugify(elemento.nome)[:40] or 'objeto'}-{brinquedo.pk}.glb", conteudo)
    try:
        objeto.arquivo_estatico, objeto.codigo, objeto.cores, objeto.medidas = "", "", [], list(elemento.medidas or [])
        objeto.desenho_ia, objeto.ia_ate, objeto.ativo = f"{DA_COLECAO}{elemento.pk}", None, False
        objeto.save()
    except Exception:
        desfazer()
        raise
    type(elemento).objects.filter(pk=elemento.pk).update(produto=brinquedo)
    return objeto
