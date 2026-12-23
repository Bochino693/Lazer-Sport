"""O ACERVO 3D: a lista única da tela Objetos 3D (LEIA-ME-V10, seção 209).

Antes eram oito listas na mesma tela, e o mesmo brinquedo podia estar em três. Aqui cada coisa vira UM cartão, do
mesmo formato, e a tela só separa em dois lados: BRINQUEDÕES E ESPAÇOS e MÁQUINAS. O cartão diz de onde veio:

  origem "montagem"   o que a equipe montou, peça por peça (core.MontagemTresD)
         "arquivo"    o .glb de um brinquedo do cadastro, posto por uma pessoa (enviado, ou um da fábrica ligado a ele)
         "desligado"  o mesmo, tirado do brinquedo (volta com "Religar")
         "ia"         o que a IA desenhou para um brinquedo do cadastro
         "guardado"   o brinquedo que ficou de um projeto do Montar espaço kids 3D
         "projeto"    o 3D de um projeto da vitrine (feito das fotos ou de um arquivo)
         "fabrica"    um objeto da fábrica que ainda não é de nenhum brinquedo
         "peca"       uma peça do laboratório
         "sem"        um brinquedo do cadastro que ainda não tem objeto 3D

As ações são as mesmas para todos (Ver em 3D, Editar, Usar num espaço, Outras cores, Ligar a um brinquedo, Baixar);
as próprias de cada origem (Mostrar no site, Pôr na Arena, Trocar o arquivo...) ficam no "Mais" do cartão.
"""

from __future__ import annotations

import re
import unicodedata

from django.urls import reverse

from core import arena, projeto3d

from .arquiteto import maquinas

BRINQUEDOS, MAQUINAS = "brinquedos", "maquinas"
#: (chave, nome, ícone, o tipo que o montador recebe, o botão)
LADOS = (
    (BRINQUEDOS, "Brinquedões e espaços", "bi-bricks", "brinquedao", "Montar brinquedão"),
    (MAQUINAS, "Máquinas", "bi-joystick", "maquina", "Montar máquina"),
)
TIPOS_DOS_BRINQUEDOS = (
    ("brinquedao", "Brinquedões", "bi-boxes"), ("bolinhas", "Mundo de bolinhas", "bi-droplet-half"), ("trampolim", "Trampolins e camas", "bi-arrow-up-circle"),
    ("baby", "Baby", "bi-balloon-heart"), ("ninja", "Ninja e escalada", "bi-lightning-charge"), ("campo", "Campos e quadras", "bi-trophy"),
    ("moveis", "Lojinhas e móveis", "bi-shop"), ("pecas", "Peças", "bi-puzzle"),
)
#: O que o nome diz, na ordem: a primeira palavra que bate vale.
_PELO_NOME = tuple((tipo, re.compile(padrao)) for tipo, padrao in (
    ("ninja", r"\bninja|escalad|parkour"), ("baby", r"\bbaby|\bbebe|primeira infancia"), ("bolinhas", r"bolinhas?\b"),
    ("trampolim", r"trampolim|cama elastica|\bjump|pula pula"), ("campo", r"espaco esportivo|\bquadra|\bcampo|esportivo"),
    ("moveis", r"\blojinha|mesa de festa|\bpuff|\bbanco\b|guarda sapato|\bbalcao"), ("brinquedao", r"brinquedao|playground|circuito|escorregador|toboga|labirinto|area kids|espaco kids|castelo|torre\b"),
))
#: O brinquedo do gerador (motor.js) -> o tipo do acervo.
_DA_AREA = {"mundo": "bolinhas", "parque": "trampolim", "trampolim": "trampolim", "camakids": "trampolim", "baby": "baby", "ninja": "ninja", "campo": "campo", "esportivo": "campo", "vila": "moveis"}
#: Máquina sem gabinete desenhado e que gira: o nome diz.
_DE_GIRAR = re.compile(r"\bxicara|\bbalde gira|\bcarrossel|roda gigante|mini roda")

SITUACOES = (
    ("todos", "Todos", "bi-grid"), ("montados", "Montados por vocês", "bi-tools"), ("site", "No site", "bi-globe2"), ("ia", "Feitos pela IA", "bi-magic"), ("projetos", "Dos projetos", "bi-easel2"),
    ("fabrica", "Da fábrica", "bi-box-seam"), ("lab", "Laboratório", "bi-puzzle"), ("desligados", "Desligados", "bi-power"), ("sem", "Sem objeto 3D", "bi-dash-circle"),
)
#: As âncoras das oito listas de antes -> a ficha que a tela liga (o link guardado continua abrindo o lugar certo).
ANCORAS = {"laboratorio": "lab", "feitosPelaIa": "ia", "dosProjetosDaIa": "projetos", "projetos3d": "projetos", "semObjeto": "sem", "doSite": "fabrica", "comObjeto": "site", "desligados3d": "desligados"}


def limpo(*partes):
    """Tudo junto, minúsculo e sem acento: o que a busca da tela compara."""
    texto = unicodedata.normalize("NFD", " ".join(str(p) for p in partes if p))
    return " ".join("".join(c for c in texto if not unicodedata.combining(c)).lower().split())


def medidas_claras(medidas):
    """[altura, largura, profundidade] -> "0,80 × 0,90 m · altura 1,80 m": a pessoa não precisa saber a ordem."""
    try:
        altura, largura, profundidade = (float(v) for v in medidas or [])
    except (TypeError, ValueError):
        return ""
    return f"{largura:.2f} × {profundidade:.2f} m · altura {altura:.2f} m".replace(".", ",")


def tipo_pelo_nome(nome):
    texto = limpo(nome)
    return next((tipo for tipo, padrao in _PELO_NOME if padrao.search(texto)), "")


def tipo_da_maquina(nome, pk=None, desenho=""):
    if not (pk and maquinas.do_produto(pk)) and _DE_GIRAR.search(limpo(nome)):
        return "giro"
    return maquinas.tipo_do_item({"id": pk or "", "desenho": desenho})


def classificar(nome, *, pk=None, categorias=(), grupo=""):
    """(lado, tipo) de um brinquedo do cadastro, de um objeto da fábrica ou de um projeto, pelo que se sabe dele."""
    if pk and maquinas.do_produto(pk):
        return MAQUINAS, tipo_da_maquina(nome, pk)
    desenho, pelo_nome = arena.modelo_3d(nome, categorias), tipo_pelo_nome(nome)
    if desenho in projeto3d.DESENHOS_GRANDES or grupo in ("brinquedoes", "esportivos") or (pelo_nome and desenho == arena.PADRAO):
        return BRINQUEDOS, pelo_nome or ("campo" if grupo == "esportivos" else "trampolim" if desenho == "cama_elastica" else "brinquedao")
    return MAQUINAS, tipo_da_maquina(nome, pk, desenho)


def dos_objetos(objetos, nome="", lado=""):
    """(lado, tipo) do que está em peças: os objetos de um guardado ou de uma montagem. `lado`: o que a pessoa escolheu."""
    objetos = [o for o in objetos or [] if isinstance(o, dict)]
    peca = lambda o: str((o.get("peca") or {}).get("tipo", ""))  # noqa: E731
    maquina = next((o for o in objetos if o.get("tipo") in ("maquina", "item") or peca(o).startswith("mq_")), None)
    area = next((o.get("area") for o in objetos if o.get("tipo") == "area"), "")
    if lado == MAQUINAS or (not lado and maquina and not area):
        if not maquina:
            return MAQUINAS, tipo_da_maquina(nome, desenho=arena.modelo_3d(nome))
        ref = str(maquina.get("ref") or maquina.get("produto") or "")
        return MAQUINAS, tipo_da_maquina(nome, int(ref)) if ref.isdigit() else maquinas.tipo_do_modelo(maquina.get("modelo") or peca(maquina)[3:])
    if area:
        return BRINQUEDOS, _DA_AREA.get(area, "brinquedao")
    if objetos and all(o.get("tipo") == "apoio" for o in objetos):
        return BRINQUEDOS, "moveis"
    return BRINQUEDOS, tipo_pelo_nome(nome) or ("pecas" if len(objetos) == 1 and objetos[0].get("tipo") != "area" else "brinquedao")


_TIPOS = {BRINQUEDOS: TIPOS_DOS_BRINQUEDOS, MAQUINAS: tuple((t["v"], t["nome"], t["icone"]) for t in maquinas.tipos())}
_NOMES = {lado: {t: (n, i) for t, n, i in tipos} for lado, tipos in _TIPOS.items()}


def fato(icone, texto, titulo="", url="", tom=""):
    return {"icone": icone, "texto": texto, "titulo": titulo, "url": url, "tom": tom}


def cartao(chave, origem, lado_e_tipo, nome, *, montar="", busca=(), **resto):
    """Um cartão, com as mesmas chaves para todos. `montar`: o que vai no endereço do montador, sem o "?"."""
    (lado, tipo), base = lado_e_tipo, reverse("montar_3d_inner")
    tipo_nome, tipo_icone = _NOMES[lado].get(tipo, ("", "bi-box"))
    c = {
        "chave": chave, "id": chave.rpartition("-")[2], "origem": origem, "lado": lado, "tipo": tipo, "tipo_nome": tipo_nome, "tipo_icone": tipo_icone, "nome": nome,
        "url": "", "foto": "", "capa": "", "medidas": "", "situacoes": [], "selo": "", "selo_icone": "", "estado": "", "estado_tom": "", "fatos": [], "cores": [], "jogos": [], "url_site": "",
        "editar": f"{base}?{montar}" if montar else "", "usar": f"{base}?{montar}&usar=1" if montar else "",
        "outras_cores": f"{base}?{montar}{'&copia=1' if montar.startswith('m=') else ''}&cores=1" if montar else "",
        **resto,
    }
    c["busca"] = limpo(nome, tipo_nome, c["selo"], c["estado"], c["medidas"], *busca, *(j["titulo"] for j in c["jogos"]), *c["cores"], *(f["texto"] for f in c["fatos"]))
    return c


#: A ordem na tela: primeiro o que é de vocês, no fim o que ainda não tem 3D.
_ORDEM = {"montagem": 0, "arquivo": 1, "ia": 2, "guardado": 3, "projeto": 4, "fabrica": 5, "peca": 6, "desligado": 7, "sem": 8}


def em_lados(cartoes):
    """Os dois lados da tela, com os tipos que têm alguma coisa e as contagens."""
    saida = []
    # a montagem e o guardado chegam do mais novo para o mais antigo, e ficam assim; o resto, pelo nome
    ordem = lambda c: (_ORDEM[c["origem"]], not c.get("sugestao"), "" if c["origem"] in ("montagem", "guardado") else limpo(c["nome"]))  # noqa: E731
    for chave, nome, icone, montar, botao in LADOS:
        lista, contas = sorted((c for c in cartoes if c["lado"] == chave), key=ordem), {}
        for c in lista:
            contas[c["tipo"]] = contas.get(c["tipo"], 0) + 1
        sem = sum(1 for c in lista if c["origem"] == "sem")
        saida.append({
            "chave": chave, "nome": nome, "icone": icone, "cartoes": lista, "com": len(lista) - sem, "sem": sem, "botao": botao,
            "url_montar": f"{reverse('montar_3d_inner')}?tipo={montar}", "tipos": [{"chave": t, "nome": n, "icone": i, "quantos": contas[t]} for t, n, i in _TIPOS[chave] if contas.get(t)],
        })
    return saida


def situacoes(cartoes):
    """As fichas de cima, com a conta de cada uma; a que não tem nada não aparece."""
    contas = {"todos": len(cartoes)}
    for c in cartoes:
        for s in c["situacoes"]:
            contas[s] = contas.get(s, 0) + 1
    return [{"chave": s, "nome": n, "icone": i, "quantos": contas.get(s, 0)} for s, n, i in SITUACOES if s in ("todos", "sem", "ia") or contas.get(s)]
