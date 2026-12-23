"""O OBJETO MONTADO peça por peça: o que se guarda dele e como ele entra nos espaços.

O montador (static/interno/arquiteto/oficina.js) fala a mesma língua do projeto do espaço, então a conferência
de cada peça é a mesma (`regras._objeto`). A mais, aqui:
  * dois tipos só do montador: "arquivo" (um .glb do Laboratório, de um brinquedo ou de um projeto) e "maquina"
    (o gabinete com as cores e as artes da casa);
  * as marcas da montagem: a cópia ligada, a arrumação ("Nos 4 cantos") e o que está escondido.

Guardado em `core.MontagemTresD.pecas` como [ficha, objeto, objeto...]. A montagem de antes (uma lista de peças
com `p` e `d`, sem ficha) continua no banco como estava; quem a lê é o navegador (oficina-pecas.js, `deAntes`).

Cada objeto guardado tem um irmão na coleção da equipe (`ElementoGuardado`, chave "montagem-<id>"): é por ele que
o objeto aparece em Pôr > Coleção de todos os espaços, em peças, com a foto.
"""

from __future__ import annotations

import json
from collections import Counter

from django.core.files.base import ContentFile

from core import arena

from . import maquinas, regras

MAX_PECAS = 3000
#: O teto do JSON do objeto: o brinquedão aberto em peças passa de mil.
MAX_JSON = 3_000_000
DE_ARQUIVO = ("modulo", "objeto", "projeto", "fabrica")
LADOS = ("brinquedos", "maquinas")
CORES_DA_MAQUINA = ("cor", "borda", "led", "porta", "para", "banco", "almofada", "detalhe", "aro", "volante")
_NUMEROS_DO_ARRANJO = {"recuo": (-20, 20), "altura": (-5, 30), "cada": (0.02, 40), "quantos": (1, 400)}


class ObjetoInvalido(ValueError):
    """O que chegou não é um objeto montado; a mensagem vai para a tela."""


def _faces(bruto):
    saida = {}
    for face, v in list(bruto.items())[:16] if isinstance(bruto, dict) else ():
        if not regras._chave(face) or not isinstance(v, dict):
            continue
        if isinstance(v.get("imagem"), int) and not isinstance(v["imagem"], bool) and v["imagem"] > 0:
            saida[face] = {"imagem": v["imagem"]}
        elif regras.texto(v.get("texto"), 30):
            saida[face] = {"texto": regras.texto(v["texto"], 30), "cor": regras._cor(v.get("cor")) or "#ffffff", "fundo": regras._cor(v.get("fundo")) or "#17191e"}
        elif regras._cor(v.get("cor")):
            saida[face] = {"cor": regras._cor(v["cor"])}
    return saida


def referencia(de, ref):
    """O .glb que uma peça usa: o número dele ou, nos que vêm com o site (core.arena.MODELOS_3D), o nome. None se não serve."""
    ref = str(ref or "")
    if de == "fabrica":
        return ref if any(m["id"] == ref for m in arena.MODELOS_3D) else None
    return int(ref) if de in DE_ARQUIVO and ref.isdigit() else None


def _so_daqui(o):
    """O .glb e a máquina da casa."""
    limpo = regras._objeto({**o, "tipo": "peca", "peca": {"tipo": "of_caixa"}})
    if not limpo:
        return None
    limpo.pop("peca")
    limpo["tipo"] = o["tipo"]
    if o["tipo"] == "arquivo":
        ref = referencia(o.get("de"), o.get("ref"))
        if ref is None:
            return None
        limpo.update(de=o["de"], ref=ref)
        escala = regras.numero(o.get("s"), 0.05, 20, 1)
        if escala != 1:
            limpo["s"] = escala
        if regras._cor(o.get("tema")):
            limpo["tema"] = regras._cor(o["tema"])
        return limpo
    if not maquinas.existe(str(o.get("modelo") or "")):
        return None
    limpo["modelo"] = str(o["modelo"])
    cores = o.get("cores") if isinstance(o.get("cores"), dict) else {}
    limpo["cores"] = {k: regras._cor(cores[k]) for k in CORES_DA_MAQUINA if regras._cor(cores.get(k))}
    limpo["faces"] = _faces(o.get("faces"))
    for campo in ("liso", "estimada"):
        if o.get(campo) is True:
            limpo[campo] = True
    if str(o.get("produto") or "").isdigit():
        limpo["produto"] = int(o["produto"])
    return limpo


def _arranjos(bruto, ids):
    saida = {}
    for chave, a in list(bruto.items())[:400] if isinstance(bruto, dict) else ():
        if not regras._chave(chave) or not isinstance(a, dict) or a.get("base") not in ids or not regras._chave(a.get("tipo")):
            continue
        limpo = {"tipo": a["tipo"], "base": a["base"]}
        for campo in ("modo", "eixo", "vira", "altura"):
            if isinstance(a.get(campo), bool):
                limpo[campo] = a[campo]
            elif regras._chave(a.get(campo)):
                limpo[campo] = a[campo]
        for campo, (de, ate) in _NUMEROS_DO_ARRANJO.items():
            if isinstance(a.get(campo), (int, float)) and not isinstance(a.get(campo), bool):
                limpo[campo] = regras.numero(a[campo], de, ate)
        saida[chave] = limpo
    return saida


def limpar(bruto):
    """[ficha, objetos...] conferidos um por um. Levanta ObjetoInvalido quando não sobra nada."""
    if not isinstance(bruto, list):
        raise ObjetoInvalido("O objeto chegou incompleto. Tente de novo.")
    ficha = bruto[0] if bruto and isinstance(bruto[0], dict) and bruto[0].get("tipo") == "ficha" else {}
    lista, ids = [], set()
    soltas = bruto[1:] if ficha else bruto
    if len(soltas) > MAX_PECAS:
        raise ObjetoInvalido(f"O objeto passa de {MAX_PECAS} peças. Divida em dois.")
    for o in soltas:
        if not isinstance(o, dict):
            continue
        limpo = _so_daqui(o) if o.get("tipo") in ("arquivo", "maquina") else regras._objeto(o)
        if not limpo or limpo["id"] in ids:
            continue
        ids.add(limpo["id"])
        if o.get("oculto") is True:
            limpo["oculto"] = True
        for campo in ("liga", "arr", "lugar"):
            if regras._chave(o.get(campo)):
                limpo[campo] = o[campo]
        lista.append(limpo)
    if not lista:
        raise ObjetoInvalido("O objeto está vazio: ponha pelo menos uma peça.")
    arranjos = _arranjos(ficha.get("arranjos"), ids)
    for o in lista:
        if o.get("arr") not in arranjos:
            o.pop("arr", None)
            o.pop("lugar", None)
    pronto = [{
        "tipo": "ficha", "v": 2, "tema": ficha.get("tema") if ficha.get("tema") in regras.TEMAS else "selva",
        "lado": ficha.get("lado") if ficha.get("lado") in LADOS else "brinquedos", "arranjos": arranjos,
    }, *lista]
    if len(json.dumps(pronto)) > MAX_JSON:
        raise ObjetoInvalido("O objeto ficou grande demais para guardar. Divida em dois.")
    return pronto


def ficha_de(pecas):
    return pecas[0] if pecas and isinstance(pecas[0], dict) and pecas[0].get("tipo") == "ficha" else {}


def quantas(pecas):
    """Quantas peças tem, com ou sem a ficha na frente."""
    return len(pecas or []) - (1 if ficha_de(pecas) else 0)


def lado_de(pecas):
    return ficha_de(pecas).get("lado") or "brinquedos"


# ======================================================================
# AS IMAGENS
# ======================================================================
def _artes_da_peca(o):
    """A máquina feita aqui, no espaço, é uma peça: a arte de cada face vai no número "arte_<face>", dividido por 10 mil (maquina-nossa.js)."""
    d = (o.get("peca") or {}).get("d") if isinstance(o, dict) and isinstance(o.get("peca"), dict) else None
    return {k: round(v * 10000) for k, v in (d or {}).items() if str(k).startswith("arte_") and isinstance(v, (int, float)) and v > 0} if isinstance(d, dict) else {}


def imagens_do_objeto(objetos):
    """Os números das imagens nos adesivos e nas faces das máquinas."""
    usadas = regras.imagens_usadas({"objetos": objetos})
    for o in objetos:
        if isinstance(o, dict):
            usadas.update(f["imagem"] for f in (o.get("faces") or {}).values() if isinstance(f, dict) and isinstance(f.get("imagem"), int))
            usadas.update(_artes_da_peca(o).values())
    return usadas


def trocar_imagens(objetos, por, permitidas):
    """Os números trocados por `por`; a imagem que não é da casa sai. Mexe na lista."""
    for o in objetos:
        if o.get("adesivos"):
            for a in o["adesivos"]:
                if a.get("imagem") in por:
                    a["imagem"] = por[a["imagem"]]
            o["adesivos"] = [a for a in o["adesivos"] if not a.get("imagem") or a["imagem"] in permitidas]
        for face, f in list((o.get("faces") or {}).items()):
            if f.get("imagem"):
                f["imagem"] = por.get(f["imagem"], f["imagem"])
                if f["imagem"] not in permitidas:
                    del o["faces"][face]
        for chave, numero in _artes_da_peca(o).items():
            numero = por.get(numero, numero)
            if numero in permitidas:
                o["peca"]["d"][chave] = numero / 10000
            else:
                del o["peca"]["d"][chave]
    return objetos


def copiar_imagens(imagens, projeto, quem):
    """Copia cada imagem para `projeto` (None: a casa). {velha: nova}."""
    from ..models import ImagemArquiteto

    novas = {}
    for i in imagens:
        try:
            with i.arquivo.open("rb") as aberto:
                conteudo = ContentFile(aberto.read())
        except OSError:
            continue
        copia = ImagemArquiteto(
            projeto=projeto, tipo=ImagemArquiteto.Tipo.FOTO, legenda=i.legenda, largura=i.largura, altura=i.altura,
            leitura={"adesivo": True, **({} if projeto else {"oficina": True})}, enviado_por=quem,
        )
        copia.arquivo.save("imagem." + i.arquivo.name.rsplit(".", 1)[-1], conteudo, save=False)
        copia.save()
        novas[i.pk] = copia.pk
    return novas


def imagens_da_casa():
    """As artes enviadas pelo montador de objeto: servem em qualquer objeto."""
    from ..models import ImagemArquiteto

    return ImagemArquiteto.objects.filter(projeto=None, leitura__oficina=True)


# ======================================================================
# A COLEÇÃO E O QUE ELA ENSINA
# ======================================================================
def chave_da_montagem(pk):
    return f"montagem-{pk}"


def montagem_do_guardado(elemento):
    """O id do objeto montado que este item da coleção acompanha, ou None."""
    resto = (elemento.chave or "").removeprefix("montagem-")
    return int(resto) if elemento.chave != resto and resto.isdigit() else None


def por_na_colecao(montagem, conteudo, quem):
    """O irmão na coleção, com as peças de agora. (item, recado): grande demais, ele fica guardado e fora da lista."""
    from ..models import ElementoGuardado

    e = ElementoGuardado.objects.filter(chave=chave_da_montagem(montagem.pk), origem=ElementoGuardado.Origem.EQUIPE).first() or ElementoGuardado(chave=chave_da_montagem(montagem.pk), criado_por=quem)
    e.nome, recado = montagem.nome[:80], ""
    objetos = conteudo.get("objetos") if isinstance(conteudo, dict) else None
    conjunto = None
    if isinstance(objetos, list) and len(objetos) > regras.MAX_CONJUNTO:
        recado = f"Tem mais de {regras.MAX_CONJUNTO} peças: fica no acervo, mas não entra num espaço de uma vez."
    else:
        try:
            conjunto = regras.limpar_conjunto(conteudo)
        except regras.DocumentoInvalido:
            recado = "É grande demais para entrar num espaço de uma vez: fica no acervo."
    e.ativo = conjunto is not None
    if conjunto:
        e.objetos, e.quantos, e.largura, e.fundo, e.altura = conjunto["objetos"], len(conjunto["objetos"]), conjunto["largura"], conjunto["fundo"], conjunto["altura"]
    e.tema = ficha_de(montagem.pecas).get("tema", "")
    e.save()
    return e, recado


def mais_usadas(montagens, quantas_=10):
    """As peças desenhadas que mais se repetem, com a medida usada: [{tipo, d, vezes}]. Lê a montagem de agora e a de antes."""
    contagem = Counter()
    for pecas in montagens:
        for p in pecas or []:
            if not isinstance(p, dict):
                continue
            peca = p.get("peca") if p.get("tipo") == "peca" else p if isinstance(p.get("d"), dict) else None
            if not isinstance(peca, dict) or not isinstance(peca.get("d"), dict) or not peca["d"] or str(peca.get("tipo")).startswith("mq_"):
                continue
            medidas = {k: round(float(v), 2) for k, v in peca["d"].items() if isinstance(v, (int, float)) and not isinstance(v, bool)}
            contagem[(str(peca["tipo"]), tuple(sorted(medidas.items())))] += 1
    return [{"tipo": tipo, "d": dict(medidas), "vezes": vezes} for (tipo, medidas), vezes in contagem.most_common(quantas_) if vezes >= 2]
