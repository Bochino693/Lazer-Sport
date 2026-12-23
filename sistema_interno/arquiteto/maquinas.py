"""As máquinas que o painel sabe desenhar, lidas do próprio desenho (static/interno/arquiteto/maquinas3d.js).

O navegador desenha; o servidor só precisa saber QUAIS existem, para conferir
o que chega, para dizer de que tipo é cada uma (o acervo, acervo_3d.py) e para
a galeria de "Montar uma máquina" (oficina-maquina.js). Nada é copiado à mão:
máquina nova no desenho aparece aqui sozinha.

Dois jeitos de gabinete:
  * o fiel, de `MAQUINAS` (maquinas3d.js), com as faces tiradas da foto do site;
  * o ILUSTRATIVO (`SIMPLES`, "simples-garra"), a forma simples do site
    (core/static/site/projeto3d/maquinas3d.js), para o que ainda não tem
    desenho próprio: vai sempre marcado como ilustrativo e na medida estimada.
"""

from __future__ import annotations

import re
from functools import lru_cache
from pathlib import Path

from django.templatetags.static import static

from core import arena

ARQUIVO = Path(__file__).resolve().parent.parent / "static" / "interno" / "arquiteto" / "maquinas3d.js"
_LINHA = re.compile(r'^\s*"?(?P<slug>[a-z0-9][a-z0-9-]*)"?\s*:\s*\{\s*(?:id:\s*"(?P<id>\d*)"\s*,\s*)?(?:id:\s*"[a-z]+"\s*,\s*)?nome:\s*"(?P<nome>[^"]+)"\s*,\s*familia:\s*"(?P<familia>[a-z_]+)"', re.M)

#: Os tipos de máquina, na ordem em que aparecem: (chave, nome, ícone, famílias do desenho, formas do site).
TIPOS = (
    ("eletronicos", "Eletrônicos", "bi-joystick", ("totem", "totem_kids", "retro", "gabinete", "console", "mesa_pac", "mesa_matrix", "parede", "martelo", "martelo_neon", "tiro", "tiro_duplo", "zumbi", "nervo"), ("fliperama", "tiro", "boxe")),
    ("air_game", "Air game", "bi-disc", ("ar", "ar_prancha"), ("hockey",)),
    ("danca", "Dança", "bi-music-note-beamed", (), ("musica",)),
    ("ursinho", "Ursinho", "bi-gift", (), ("garra",)),
    ("basquete", "Basquete e chute", "bi-dribbble", ("basquete", "basquete_kids", "basquete_street", "show", "boliche"), ("basquete", "futebol", "boliche")),
    ("simulador", "Simuladores", "bi-speedometer2", ("corrida_banco", "corrida_mesa", "kart", "carro", "simulador_kids", "quarteto", "jipe"), ("simulador", "montaria", "touro")),
    ("mesas", "Mesas", "bi-layout-split", ("pebolim", "pinball"), ("pebolim", "pinball")),
    ("giro", "Giro e faz de conta", "bi-arrow-repeat", ("sorvetes", "roda_doce", "tambor", "balde", "xicara", "lojinha"), ("carrossel",)),
)
_DA_FAMILIA = {f: chave for chave, _n, _i, familias, _s in TIPOS for f in familias}
_DO_DESENHO = {d: chave for chave, _n, _i, _f, formas in TIPOS for d in formas}

#: As formas simples que valem como ponto de partida: {chave: (nome, desenho do site)}.
SIMPLES = {
    "simples-fliperama": ("Gabinete simples", "fliperama"), "simples-garra": ("Pega ursinho", "garra"), "simples-musica": ("Máquina de dança", "musica"), "simples-boxe": ("Máquina de soco", "boxe"),
    "simples-futebol": ("Chute a gol", "futebol"), "simples-touro": ("Touro mecânico", "touro"), "simples-montaria": ("Montaria infantil", "montaria"), "simples-carrossel": ("Carrossel", "carrossel"),
}

#: O touro com o colchão em volta: a medida do site é só a do bicho.
_MEDIDA_NOSSA = {"touro": (2.0, 4.0, 4.0)}


#: A medida estimada pela foto, na linha da máquina: [altura, largura, fundo].
_ESTIMADA = re.compile(r"\bmedidas:\s*\[([\d.,\s]+)\]")
#: A altura da mesa, na máquina que tem arcos por cima dela e cujo cadastro só traz a da mesa.
_MESA = re.compile(r"\bmedidas:\s*\[[\d.,\s]+\]\s*,\s*mesa:\s*([\d.]+)")
#: Os nomes do cadastro para a máquina que aqui tem o nome do jogo dela, e as máquinas que uma máquina junta (o Quarteto Kids).
_APELIDOS = re.compile(r"\bapelidos:\s*\[([^\]]*)\]")
_JOGOS = re.compile(r"\bjogos:\s*\[([^\]]*)\]")
_VAO = re.compile(r"\bvao:\s*([\d.]+)")


def _estimada(linha):
    achou = _ESTIMADA.search(linha)
    valores = [float(v) for v in achou[1].split(",")] if achou else []
    return valores if len(valores) == 3 else []


def _nomes(padrao, linha):
    achou = padrao.search(linha)
    return re.findall(r'"([^"]+)"', achou[1]) if achou else []


@lru_cache(maxsize=1)
def modelos():
    """{slug: {"slug", "id", "nome", "familia", "medidas", "mesa", "apelidos", "jogos", "vao"}} na ordem do arquivo.

    `medidas` é a estimada pela foto, ou []; `mesa`, a altura da mesa dentro dela, ou 0.
    """
    saida, texto = {}, ARQUIVO.read_text(encoding="utf-8")
    for m in _LINHA.finditer(texto):
        linha = texto[m.start():].lstrip().split("\n", 1)[0]
        mesa, vao = _MESA.search(linha), _VAO.search(linha)
        saida[m["slug"]] = {
            "slug": m["slug"], "id": int(m["id"]) if (m["id"] or "").isdigit() else None, "nome": m["nome"], "familia": m["familia"],
            "medidas": _estimada(linha), "mesa": float(mesa[1]) if mesa else 0.0,
            "apelidos": _nomes(_APELIDOS, linha), "jogos": _nomes(_JOGOS, linha), "vao": float(vao[1]) if vao else 0.0,
        }
    return saida


def com_medida(item):
    """O item do catálogo com a medida estimada do desenho dele, enquanto o cadastro não tem a de verdade.

    Sem isto a máquina entra com a medida típica da forma do site: um simulador
    dos pequenos ficava do tamanho de um de adulto. Continua `medidas_reais: False`
    e ganha `estimada: "medida"`. A mesa de ar cujo cadastro só traz a altura da
    mesa ganha a dos arcos, com `estimada: "altura"`. Quem mostra a medida escreve isso.
    """
    if item.get("modelo") or len(item.get("medidas") or []) != 3:
        return item
    pk = str(item.get("id") or "")
    m = modelos().get(do_produto(int(pk))) if pk.isdigit() else None
    palavras = {p for p in str(item.get("nome") or "").lower().split() if len(p) > 2}
    if not m or not m["medidas"] or not palavras & set(" ".join([m["nome"], *m["apelidos"]]).lower().split()):
        return item
    if not item.get("medidas_reais"):
        return {**item, "medidas": list(m["medidas"]), "estimada": "medida"}
    if m["mesa"] and abs(item["medidas"][0] - m["mesa"]) < 0.06:
        return {**item, "medidas": [m["medidas"][0], *item["medidas"][1:]], "estimada": "altura", "altura_mesa": item["medidas"][0]}
    return item


def com_nome(item):
    """O item com o nome do JOGO, quando a máquina tem um (o Simulador de Avião Kids é o Sky Kids). O do cadastro vai em `tambem`, e a busca acha pelos dois."""
    pk = str(item.get("id") or "")
    m = modelos().get(do_produto(int(pk))) if pk.isdigit() else None
    if not m or item.get("modelo") or arena._normalizar(item.get("nome")) not in {arena._normalizar(n) for n in m["apelidos"]}:
        return item
    return {**item, "nome": m["nome"], "tambem": item["nome"]}


def _lugar_na_lista(item):
    return item["tipo"] != "maquina", arena._normalizar(item["nome"])


def com_os_conjuntos(itens):
    """Os itens do catálogo mais as máquinas que juntam outras do cadastro: o Quarteto Kids, os quatro simuladores kids lado a lado.

    O conjunto só existe com todas as máquinas dele no site. O id é o nome do
    desenho ("quarteto-kids") e `conjunto` são os produtos: o orçamento abre um
    item para cada um, no preço do cadastro. Quando a loja cadastrar um produto
    com o mesmo nome, ele toma o lugar (`casa` é o id antigo, para os projetos
    já salvos continuarem achando a máquina).
    """
    saida, por_id = list(itens), {str(i["id"]): i for i in itens}
    for slug, m in modelos().items():
        if not m["jogos"]:
            continue
        igual = next((n for n, i in enumerate(saida) if arena._normalizar(i["nome"]) == arena._normalizar(m["nome"])), None)
        if igual is not None:
            do_site = saida[igual]
            # sem a medida no cadastro, vale a do conjunto (e não a genérica do tipo)
            saida[igual] = {**do_site, "casa": slug, **({} if do_site["medidas_reais"] or do_site.get("modelo") else {"medidas": list(m["medidas"]), "medidas_reais": True, "estimada": ""})}
            continue
        partes = [por_id.get(str(modelos()[j]["id"])) for j in m["jogos"]]
        if not all(partes):
            continue
        um = modelos()[m["jogos"][0]]["medidas"]
        nomes = [p["nome"] for p in partes]
        saida.append({
            **partes[0], "id": slug, "nome": m["nome"], "medidas": list(m["medidas"]), "medidas_reais": True, "estimada": "", "modelo": "", "adesivos": [], "jogo": "",
            "capa": static(f"interno/arquiteto/maquinas/{slug}/capa.webp"), "conjunto": [str(p["id"]) for p in partes], "tambem": ", ".join(nomes),
            "nota": f"São {len(partes)} máquinas lado a lado: {', '.join(nomes[:-1])} e {nomes[-1]}. Cada uma tem {_metros(um[1])} × {_metros(um[2])} m, com {_metros(m['vao'])} m de passagem entre elas.",
        })
    return sorted(saida, key=_lugar_na_lista)


def _metros(v):
    return f"{v:.2f}".replace(".", ",")


def existe(modelo):
    return modelo in SIMPLES or modelo in modelos()


def do_produto(pk):
    """O slug da máquina que é este produto do cadastro, ou ""."""
    return next((s for s, m in modelos().items() if m["id"] == pk), "")


def tipo_do_modelo(modelo):
    if modelo in SIMPLES:
        return _DO_DESENHO.get(SIMPLES[modelo][1], "eletronicos")
    return _DA_FAMILIA.get((modelos().get(modelo) or {}).get("familia"), "eletronicos")


def tipo_do_item(item):
    """O tipo de uma máquina do cadastro (o item de core/projeto3d.py): pelo gabinete, ou pela forma do site."""
    pk = str(item.get("id") or "")
    slug = do_produto(int(pk)) if pk.isdigit() else ""
    return tipo_do_modelo(slug) if slug else _DO_DESENHO.get(item.get("desenho"), "eletronicos")


def tipos():
    """[{v, nome, icone}] para as fichas da tela."""
    return [{"v": chave, "nome": nome, "icone": icone} for chave, nome, icone, _f, _s in TIPOS]


def galeria(itens):
    """Os modelos de onde uma máquina pode partir. `itens`: os do catálogo, com a medida e a capa do cadastro.

    A medida é a do cadastro quando o produto está no site; senão é a típica do
    desenho e vai marcada como estimada.
    """
    por_id = {str(i["id"]): i for i in itens}
    saida = []
    for m in modelos().values():
        item = por_id.get(str(m["id"]) if m["id"] else m["slug"])
        real = bool(item and len(item.get("medidas") or []) == 3 and item.get("medidas_reais", True) and not item.get("estimada"))
        medidas = (item or {}).get("medidas") or (m["medidas"] or list(arena.MEDIDAS_PADRAO[arena.modelo_3d(m["nome"])]))
        saida.append({"modelo": m["slug"], "nome": m["nome"], "tipo": tipo_do_modelo(m["slug"]), "medidas": [round(float(v), 3) for v in medidas], "estimada": not real, "capa": (item or {}).get("capa") or "", "produto": m["id"] if item else None, "tambem": " ".join([*m["apelidos"], *(modelos()[j]["nome"] for j in m["jogos"])])})
    for chave, (nome, desenho) in SIMPLES.items():
        saida.append({"modelo": chave, "nome": nome, "tipo": _DO_DESENHO[desenho], "medidas": [float(v) for v in _MEDIDA_NOSSA.get(desenho) or arena.MEDIDAS_PADRAO[desenho]], "estimada": True, "capa": "", "produto": None, "desenho": desenho})
    ordem = [t[0] for t in TIPOS]
    # os em branco primeiro: máquina nova começa por eles
    return sorted(saida, key=lambda m: (ordem.index(m["tipo"]), "desenho" not in m))
