"""O QUE TEM NO PROJETO 3D, EM LINHAS DE ORÇAMENTO (LEIA-ME-V10, seção 204). Só cálculo: não lê o banco e não grava.

    linhas(doc, catalogo, criados) -> [{chave, grupo, nome, medida, dentro, sobre, qtd, ref, adesivo, marcada}]
    descricao(linha)               -> o texto da linha da proposta (cabe em 180 letras)
    observacoes(nome, doc, linhas) -> a lista completa do que vai dentro de cada estrutura

Os grupos: `medida` (as estruturas que a fábrica faz para a sala), `maquina`
(o que está no catálogo), `faz` (lojinhas e cantinhos) e `apoio` (móveis,
decoração e elementos soltos: entram só se a pessoa marcar). Preço e prazo
não são assunto daqui: quem os sabe é o cadastro e a pessoa.
"""

from __future__ import annotations

import hashlib

from . import regras

GRUPOS = ("medida", "maquina", "faz", "apoio")
#: Área menor que isto (m²) é um elemento solto, não uma estrutura. O mesmo número da página do cliente (opcoes-papel.js).
ENFEITE = 2
#: Do apoio, o que é brinquedo de faz de conta ou canto dos pequenos (motor.js, APOIO). O resto é móvel e decoração.
FAZ_DE_CONTA = {*regras.LOJAS, "mesinha", "painel_sensorial", "pufes"}
#: Estes blocos são passagem, não coisa que se vende.
SEM_NOME = {"vao", "entrada"}
MAX_LINHAS, MAX_DESCRICAO = 60, 180


def metros(v):
    return f"{float(v):.2f}".replace(".", ",")


def medida(o):
    texto = f"{metros(o['w'])} × {metros(o['d'])} m"
    return f"{texto}, {metros(o['h'])} m de altura" if o.get("h") else texto


def _juntar(pares):
    """[(nome, medida)] -> [{nome, medida, qtd}], os iguais juntos, na ordem em que aparecem."""
    vistos = {}
    for nome, tamanho in pares:
        item = vistos.setdefault((nome, tamanho), {"nome": nome, "medida": tamanho, "qtd": 0})
        item["qtd"] += 1
    return list(vistos.values())


def _dos_blocos(o):
    conhecidos = regras.FAMILIAS_DE_BLOCOS.get(o["area"], {})
    if not o.get("blocos") or not o.get("nx") or not o.get("nz"):
        return []
    mx, mz = o["w"] / o["nx"], o["d"] / o["nz"]
    pares = []
    for b in sorted(o["blocos"], key=lambda b: -b["w"] * b["d"]):
        if b["t"] in SEM_NOME or b["t"] not in conhecidos:
            continue
        nome = conhecidos[b["t"]][0]
        if b.get("loja"):
            nome = f"{nome}: {regras.APOIO.get(b['loja'], b['loja'])}"
        elif b.get("esporte"):
            nome = regras.ESPORTES.get(b["esporte"], nome)
        pares.append((nome, f"{metros(b['w'] * mx)} × {metros(b['d'] * mz)} m"))
    return _juntar(pares)


def _da_area(o, catalogo):
    """O que vai dentro de uma área: os blocos dela, as partes do porte, as lojas ou o esporte."""
    blocos = _dos_blocos(o)
    if blocos:
        return blocos
    area = (catalogo.get("areas") or {}).get(o["area"]) or {}
    porte = next((p for p in area.get("portes") or [] if p["chave"] == o.get("porte")), None)
    nomes = [catalogo.get("componentes", {}).get(c, c) for c in (porte or {}).get("componentes", ()) if c not in (o.get("sem") or ())]
    nomes += [regras.APOIO.get(loja, loja) for loja in o.get("lojas") or ()]
    if o.get("esporte"):
        nomes.append(regras.ESPORTES.get(o["esporte"], o["esporte"]))
    return _juntar((nome, "") for nome in nomes)


def _nome_do_item(item):
    """O nome da máquina: a que leva o nome do jogo dela diz também o do cadastro, que é o que a loja e a fábrica usam."""
    nome, tambem = item.get("nome") or "", "" if item.get("conjunto") else item.get("tambem") or ""
    return f"{nome} ({tambem})" if tambem else nome


def _do_conjunto(o, itens):
    """O conjunto de máquinas (o Quarteto Kids) abre uma linha para cada uma, com o produto do cadastro; [] se não for um."""
    partes = [itens.get(ref) for ref in (itens.get(o.get("ref")) or {}).get("conjunto") or ()] if o["tipo"] == "item" else []
    if not partes or not all(partes):
        return []
    return [
        _linha({"tipo": "item", "ref": str(p["id"]), "w": p["medidas"][1], "d": p["medidas"][2], "h": p["medidas"][0]}, {}, itens, {}) for p in partes
    ]


def _linha(o, catalogo, itens, criados):
    """A linha de um objeto do projeto, ou None (a peça solta sem nome é detalhe de montagem)."""
    base = {"nome": "", "medida": medida(o), "dentro": [], "sobre": "", "ref": None, "adesivo": "", "grupo": "medida"}
    if o["tipo"] == "area":
        area = (catalogo.get("areas") or {}).get(o["area"]) or {}
        if o["w"] * o["d"] < ENFEITE:
            blocos = _dos_blocos(o)
            return {**base, "grupo": "apoio", "nome": o.get("nome") or (blocos[0]["nome"] if blocos else area.get("nome") or "Elemento solto")}
        dentro = _da_area(o, catalogo)
        return {**base, "nome": o.get("nome") or area.get("nome") or "Estrutura", "dentro": dentro, "sobre": "" if dentro else area.get("sub") or ""}
    if o["tipo"] == "apoio":
        nome = regras.APOIO.get(o["apoio"], "Apoio")
        return {**base, "grupo": "faz" if o["apoio"] in FAZ_DE_CONTA else "apoio", "nome": o.get("nome") or nome}
    if o["tipo"] == "criado":
        receita = criados.get(o["receita"]) or {}
        if str(receita.get("item") or "").isdigit():
            return {**base, "grupo": "maquina", "nome": receita.get("nome") or "Máquina", "ref": int(receita["item"])}
        return {**base, "nome": o.get("nome") or receita.get("nome") or "Objeto novo", "sobre": "Desenho ilustrativo: a medida e o projeto ainda serão confirmados."}
    if o["tipo"] == "item":
        item = itens.get(o["ref"]) or {}
        adesivo = next((a["nome"] for a in item.get("adesivos") or () if a.get("slug") == o.get("adesivo")), "") if o.get("adesivo") else ""
        estimada = item.get("estimada") or ("medida" if item.get("medidas_reais") is False and not item.get("modelo") else "")
        return {**base, "grupo": "maquina", "medida": f"{base['medida']} ({estimada} estimada)" if estimada else base["medida"], "nome": _nome_do_item(item) or "Máquina do projeto", "ref": int(item.get("id") or o["ref"]) if str(item.get("id") or o["ref"]).isdigit() else None, "adesivo": adesivo}
    if o["tipo"] == "peca" and o.get("grupo"):
        return {**base, "grupo": "apoio", "nome": o.get("nomeGrupo") or "Conjunto de peças", "medida": "", "conjunto": o["grupo"]}
    return None


def linhas(doc, catalogo, criados=None):
    """Tudo o que está no projeto, juntando os iguais: as estruturas, as máquinas, o faz de conta e o apoio, do maior para o menor."""
    itens = {str(i["id"]): i for i in catalogo.get("itens") or ()}
    itens.update({i["casa"]: i for i in itens.values() if i.get("casa")})
    juntas, conjuntos = {}, set()
    for o in doc.get("objetos") or ():
        abertas = _do_conjunto(o, itens) or [_linha(o, catalogo, itens, criados or {})]
        for linha in abertas:
            if linha is None:
                continue
            conjunto = linha.pop("conjunto", None)
            if conjunto:
                if conjunto in conjuntos:
                    continue
                conjuntos.add(conjunto)
            # a máquina do catálogo é a mesma, girada ou não: quem a identifica é o cadastro
            quem = (linha["grupo"], linha["ref"], linha["adesivo"]) if linha["ref"] else (linha["grupo"], linha["nome"], linha["medida"], linha["adesivo"], repr(linha["dentro"]))
            chave = hashlib.sha1(repr(quem).encode()).hexdigest()[:12]
            atual = juntas.setdefault(chave, {**linha, "chave": chave, "qtd": 0, "chao": o["w"] * o["d"] / len(abertas)})
            atual["qtd"] += 1
    prontas = sorted(juntas.values(), key=lambda q: (GRUPOS.index(q["grupo"]), -q["chao"], q["nome"]))
    for q in prontas:
        q.pop("chao")
        q["marcada"] = q["grupo"] != "apoio"
    return prontas


def _vezes(item):
    return f"{item['qtd']} × {item['nome']}" if item["qtd"] > 1 else item["nome"]


def descricao(linha):
    """A linha da proposta: o nome, a medida e o que couber do que vai dentro, sempre com nome inteiro."""
    if linha["grupo"] == "maquina" and linha["ref"]:
        return (f"{linha['nome']} (adesivo {linha['adesivo']})" if linha["adesivo"] else linha["nome"])[:MAX_DESCRICAO]
    nome = linha["nome"]
    if linha["grupo"] == "medida" and "sob medida" not in nome.lower():
        nome += " sob medida"
    comeco = ", ".join(p for p in (nome, linha["medida"]) if p)
    dentro = [_vezes(i) for i in linha["dentro"]]
    for n in range(len(dentro), 0, -1):
        texto = f"{comeco}: {', '.join(dentro[:n])}" + (f" e mais {len(dentro) - n}" if n < len(dentro) else "")
        if len(texto) <= MAX_DESCRICAO:
            return texto
    return comeco[:MAX_DESCRICAO]


def observacoes(nome, doc, escolhidas):
    """O que o cliente lê embaixo dos itens: a sala e a lista inteira do que vai em cada estrutura sob medida.

    `nome` é o da opção (o cliente já o viu no link). O do projeto é interno e vem vazio.
    """
    contorno = doc["espaco"]["contorno"]
    xs, zs = [p[0] for p in contorno], [p[1] for p in contorno]
    texto = [
        f"Conforme o projeto 3D “{nome}”." if nome else "Conforme o projeto 3D.",
        f"Espaço de {metros(max(xs) - min(xs))} × {metros(max(zs) - min(zs))} m, pé-direito de {metros(doc['espaco']['pe_direito'])} m.",
    ]
    for q in escolhidas:
        if not (q["dentro"] or q["sobre"]):
            continue
        titulo = f"{q['qtd']} × {q['nome']}" if q["qtd"] > 1 else q["nome"]
        texto += ["", f"{titulo}, {q['medida']}:"]
        texto += [f"• {_vezes(i)} ({i['medida']})" if i["medida"] else f"• {_vezes(i)}" for i in q["dentro"]] or [f"• {q['sobre']}"]
    return "\n".join(texto)
