"""As regras das áreas sob medida e o catálogo com as medidas, para quem projeta em 3D.

AS REGRAS MORAM AQUI, e não no JavaScript: o tamanho mínimo, ideal e
máximo de cada área sob medida, a faixa de segurança em volta, o
pé-direito que cada uma pede e o lugar de quem joga na frente de cada
máquina. A página recebe tudo em JSON; os testes leem daqui. São números do
ramo (os catálogos de playground indoor, a NBR 16071 dos playgrounds, a
NBR 9050 das rotas acessíveis) para um RASCUNHO: o projeto final é da
engenharia da fábrica.

Quem usa: o ARQUITETO 3D do painel (sistema_interno/arquiteto.py soma as
áreas novas a estas) e a ficha dos pedidos antigos do "Monte seu espaço"
(Comercial > Pedidos antigos do site). O "Monte seu espaço" do cliente saiu
do site a pedido do dono (LEIA-ME 192): projetar é só da fábrica.
"""

from __future__ import annotations

from . import arena

# ======================================================================
# AS ÁREAS SOB MEDIDA (o projetista do painel desenha o miolo)
# ======================================================================

#: Cada área: o nome, o ícone (Font Awesome do site), o tamanho do miolo em
#: metros (largura × profundidade: mínimo, ideal e máximo), a faixa livre em
#: volta (de queda, de segurança), o pé-direito que pede e onde prefere ficar.
#: `max_principal`: até onde ela cresce quando é o modelo do espaço (o
#: principal) -- uma área baby que é o espaço inteiro vira um parque baby,
#: não um cercadinho de 8 × 6 m no canto de um salão de 300 m².
#: `projetista` é o tipo do gerador (sistema_interno/static/interno/montar3d-gerador.js).
AREAS = {
    "esportivo": {
        "nome": "Espaço esportivo kids",
        "sub": "Quadra com traves e tabelas na altura das crianças, tela de proteção, parede de escalada e camas elásticas.",
        "icone": "fa-futbol",
        "min": (7.0, 5.0), "ideal": (18.0, 10.0), "max": (36.0, 22.0),
        "seguranca": 0.3, "pe_direito_minimo": 3.0,
        "prefere": "canto",
    },
    "brinquedao": {
        "nome": "Brinquedão",
        "sub": "Playground indoor em torres: pisos, redes, tobogã, piscina de bolinhas, rolos e túneis.",
        "icone": "fa-cubes-stacked",
        "min": (4.0, 2.5), "ideal": (6.5, 3.25), "max": (12.0, 6.0), "max_principal": (16.0, 8.0),
        "seguranca": 1.0, "pe_direito_minimo": 2.6,
        "prefere": "canto",
    },
    "baby": {
        "nome": "Área baby",
        "sub": "De 0 a 3 anos, tudo baixo: piso de EVA, cerca, piscina rasa, rampa e escorregador pequeno.",
        "icone": "fa-baby",
        "min": (3.0, 3.0), "ideal": (5.0, 4.0), "max": (8.0, 6.0), "max_principal": (14.0, 10.0),
        "seguranca": 0.4, "pe_direito_minimo": 2.2,
        # perto da entrada: os pais ficam de olho e os pequenos não cruzam o espaço
        "prefere": "perto_da_entrada",
    },
    "trampolim": {
        "nome": "Trampolim park",
        "sub": "Camas elásticas em grade, piscina de espuma e pista de enterrada, com tela em volta.",
        "icone": "fa-arrows-up-down",
        "min": (5.5, 5.5), "ideal": (14.0, 9.0), "max": (30.0, 20.0),
        "seguranca": 0.6, "pe_direito_minimo": 4.0,
        "prefere": "canto",
    },
    "ninja": {
        "nome": "Área ninja",
        "sub": "Circuito de obstáculos em raias sobre piso macio: degraus, trave, rolos, argolas, barra de macaco, corda, parede de escalada e parede curva.",
        "icone": "fa-person-running",
        "min": (7.0, 2.5), "ideal": (16.0, 5.0), "max": (24.0, 8.0), "max_principal": (30.0, 12.0),
        "seguranca": 0.8, "pe_direito_minimo": 3.0,
        "prefere": "canto",
    },
}

#: Os PORTES das áreas que mudam com o tamanho (os mesmos números do gerador,
#: sistema_interno/static/interno/montar3d-gerador.js, PORTES): o mínimo e o
#: ideal do miolo e o que entra. A página mostra só os que cabem no espaço.
#: Um porte cabe numa área quando o retângulo mínimo dele entra nela OU
#: quando ela tem a `area` (m²) e o lado menor (`lado`) que ele pede: um
#: trampolim park de 13,5 × 5,5 m (74 m²) é médio, mesmo sem os 7 m de fundo
#: do retângulo mínimo -- o que entra dentro, quem decide é a geometria (o
#: gerador põe cada coisa só onde ela cabe de verdade).
PORTES = {
    "trampolim": (
        {"chave": "compacto", "nome": "Compacto", "min": (5.5, 5.5), "ideal": (7.5, 6.0), "area": 30, "lado": 5.5,
         "componentes": ("camas", "espuma", "enterrada", "swish")},
        {"chave": "medio", "nome": "Médio", "min": (9.0, 7.0), "ideal": (13.0, 9.0), "area": 50, "lado": 5.0,
         "componentes": ("camas", "espuma", "enterrada", "swish", "queimada")},
        {"chave": "grande", "nome": "Grande", "min": (14.0, 10.0), "ideal": (20.0, 13.0), "area": 120, "lado": 8.0,
         "componentes": ("camas", "espuma", "enterrada", "swish", "escalada", "queimada")},
    ),
    "esportivo": (
        {"chave": "compacto", "nome": "Compacto", "min": (7.0, 5.0), "ideal": (14.0, 8.0), "area": 35, "lado": 5.0,
         "componentes": ("quadra", "escalada")},
        {"chave": "medio", "nome": "Médio", "min": (16.0, 10.0), "ideal": (22.0, 13.0), "area": 140, "lado": 9.0,
         "componentes": ("quadra", "trampolim_park", "swish", "escalada")},
        {"chave": "grande", "nome": "Grande", "min": (26.0, 16.0), "ideal": (36.0, 22.0), "area": 380, "lado": 14.0,
         "componentes": ("quadra_futebol", "quadra_basquete", "trampolim_park", "swish", "escalada", "circuito_kids")},
    ),
    "baby": (
        {"chave": "compacto", "nome": "Compacta", "min": (3.0, 3.0), "ideal": (4.0, 3.5), "area": 9, "lado": 3.0,
         "componentes": ("piscina", "escorregador", "blocos")},
        {"chave": "medio", "nome": "Média", "min": (5.0, 4.0), "ideal": (6.0, 4.5), "area": 18, "lado": 3.6,
         "componentes": ("piscina", "escorregador", "blocos", "tunel", "paineis", "casinha")},
        {"chave": "grande", "nome": "Grande", "min": (7.0, 5.0), "ideal": (8.0, 6.0), "area": 32, "lado": 4.4,
         "componentes": ("piscina", "escorregador", "blocos", "tunel", "paineis", "casinha", "pendulos", "rampa", "torrinha")},
    ),
    "ninja": (
        {"chave": "compacto", "nome": "Compacta", "min": (7.0, 2.5), "ideal": (9.0, 3.0), "area": 17, "lado": 2.5,
         "componentes": ("degraus", "trave", "rolos", "argolas")},
        {"chave": "medio", "nome": "Média", "min": (12.0, 4.5), "ideal": (16.0, 5.5), "area": 50, "lado": 4.2,
         "componentes": ("degraus", "trave", "rolos", "argolas", "macaco", "corda", "parede_curva")},
        {"chave": "grande", "nome": "Grande", "min": (18.0, 7.0), "ideal": (24.0, 9.0), "area": 120, "lado": 6.5,
         "componentes": ("degraus", "trave", "rolos", "argolas", "macaco", "corda", "parede_curva", "escalada")},
    ),
}

#: O nome de cada coisa que vai dentro das áreas (as opções que o cliente liga e desliga).
COMPONENTES = {
    "camas": "Camas elásticas", "espuma": "Piscina de espuma", "enterrada": "Enterradas (a rampa com a cesta)",
    "swish": "Swish Arena na cesta (o telão)",
    "escalada": "Parede de escalada", "queimada": "Quadra de queimada",
    "quadra": "Quadra multiuso", "quadra_futebol": "Quadra de futebol", "quadra_basquete": "Quadra de basquete",
    "trampolim_park": "Trampolim park", "circuito_kids": "Circuito kids",
    "piscina": "Piscina rasa", "escorregador": "Plataforma com escorregador", "blocos": "Blocos de espuma",
    "tunel": "Túnel", "paineis": "Painéis ábaco", "casinha": "Casinha", "pendulos": "Bolas penduradas",
    "rampa": "Rampa e degraus", "torrinha": "Torrinha com escorregador",
    "degraus": "Degraus ninja", "trave": "Trave de equilíbrio", "rolos": "Rolos", "argolas": "Argolas",
    "macaco": "Barra de macaco", "corda": "Corda de subir", "parede_curva": "Parede curva",
}
#: O que não sai (sem isto a área não é ela).
COMPONENTES_FIXOS = {"camas", "quadra", "piscina", "degraus"}

#: O principal pode ser "só máquinas" (um espaço de fliperamas, sem área no meio).
SO_MAQUINAS = "maquinas"

#: Os estilos do projetista (os mesmos do painel).
ESTILOS = ("colorido", "neon", "selva")

#: As cores raiz do projetista (as do painel).
CORES = (
    "#2563eb", "#0ea5e9", "#14b8a6", "#22c55e", "#84cc16", "#facc15", "#f97316", "#ef4444",
    "#ec4899", "#a855f7", "#7c3aed", "#1e3a8a",
)

#: Que área cada brinquedo grande do catálogo é (o modelo pronto daquela área).
#: Um trampolim só (a Cama Elástica, o Trampolim de Enterrada) NÃO é um trampolim
#: park: entra como brinquedo grande, e o park é o sob medida (com os portes).
AREA_DO_DESENHO = {"playground": "brinquedao"}

# ======================================================================
# O LUGAR DE CADA MÁQUINA
# ======================================================================

#: O lugar de quem joga (em metros), por desenho (core/arena.py): `frente`,
#: `tras`, `lados` ou `todos` (a faixa em volta), e se a máquina fica de
#: costas para a PAREDE (as de gabinete) ou solta no meio (as mesas, o
#: carrossel). A frente da máquina é o lado de quem joga.
USO_POR_DESENHO = {
    "fliperama": {"frente": 0.9, "parede": True},
    "pinball": {"frente": 0.8, "parede": True},
    "garra": {"frente": 0.8, "parede": True},
    "musica": {"frente": 1.2, "parede": True},
    "simulador": {"frente": 0.7, "parede": True},
    "tiro": {"frente": 1.2, "parede": True},
    "boxe": {"frente": 1.5, "lados": 0.4, "parede": True},
    "basquete": {"frente": 1.0, "parede": True},
    "boliche": {"frente": 1.0, "parede": True},
    "futebol": {"frente": 1.5, "parede": True},
    # o colchão de queda na frente da parede
    "escalada": {"frente": 2.0, "parede": True},
    "montaria": {"frente": 0.6, "lados": 0.2, "parede": True},
    # as mesas: no hockey joga-se nas pontas; no pebolim, nos lados compridos
    "hockey": {"frente": 0.9, "tras": 0.9, "lados": 0.3, "parede": False},
    "pebolim": {"lados": 0.8, "frente": 0.3, "tras": 0.3, "parede": False},
    "carrossel": {"todos": 1.0, "parede": False},
    "touro": {"todos": 1.2, "parede": False},
    "cama_elastica": {"todos": 1.0, "parede": False},
    "playground": {"todos": 1.0, "parede": False},
}

#: Os desenhos que são BRINQUEDO GRANDE (a lista dos grandes, à parte das máquinas).
DESENHOS_GRANDES = {"playground", "cama_elastica"}

def _uso(desenho):
    """O lugar de quem joga desta máquina, como o arrumador lê."""
    regra = dict(USO_POR_DESENHO.get(desenho) or USO_POR_DESENHO[arena.PADRAO])
    parede = bool(regra.pop("parede", True))
    return regra, parede


def item_do_catalogo(dados):
    """Uma máquina ou brinquedo grande do catálogo (o dicionário da arena) para o arrumador.

    A medida é a do .glb quando há objeto 3D (é o que se desenha); sem ele,
    a do cadastro ou a do desenho (core/arena.py, medidas_para_3d).
    """
    if dados.get("modelo_da_ia"):
        # o .glb feito do desenho do Montar espaço: vale o desenho, na medida do cadastro
        dados = {**dados, "modelo": "", "medidas_modelo": []}
    medidas = dados.get("medidas_modelo") or []
    if len(medidas) != 3:
        medidas = dados.get("medidas") or []
    medidas = [round(float(v), 3) for v in medidas] if len(medidas) == 3 else list(arena.MEDIDAS_PADRAO[arena.PADRAO])
    desenho = dados.get("desenho") or arena.PADRAO
    if str(dados["id"]).startswith("modelo-"):
        # o objeto do site fora do catálogo vem como "playground": o nome diz o que é
        desenho = arena.modelo_3d(dados["nome"], dados.get("categorias") or ())
    grande = desenho in DESENHOS_GRANDES or dados.get("grupo") in ("brinquedoes", "esportivos") or bool(dados.get("reino"))
    if grande:
        # o brinquedo grande fica solto, com a faixa de segurança (de queda) em volta
        uso, parede = {"todos": 1.0}, False
    else:
        uso, parede = _uso(desenho)
    return {
        "id": str(dados["id"]),
        "nome": dados["nome"],
        "desenho": desenho,
        "tipo": "grande" if grande else "maquina",
        # o modelo pronto de qual área (o Brinquedão Ninja é um brinquedão; o Espaço Esportivo, um esportivo)
        "area": (
            "esportivo" if dados.get("reino") or dados.get("grupo") == "esportivos"
            else AREA_DO_DESENHO.get(desenho, "brinquedao" if grande and desenho != "cama_elastica" else "")
        ),
        "medidas": medidas,
        "medidas_reais": (bool(dados.get("medidas_reais")) or len(dados.get("medidas_modelo") or []) == 3) and not dados.get("medida_estimada"),
        # a medida tirada da foto, sem a da fábrica: quem mostra escreve "estimada"
        **({"estimada": "medida"} if dados.get("medida_estimada") else {}),
        "modelo": dados.get("modelo") or "",
        # os adesivos (LEIA-ME 72): o mesmo produto com outra arte; o escolhido vai no pedido
        "adesivos": [
            {"nome": m["nome"], "slug": m.get("slug", ""), "url": m["url"]} for m in dados.get("adesivos3d") or []
        ] if len(dados.get("adesivos3d") or []) > 1 else [],
        "capa": dados.get("capa") or "",
        "categorias": list(dados.get("categorias") or []),
        "jogo": dados.get("jogo") or "",
        "uso": uso,
        "parede": parede,
    }


def catalogo(dados=None):
    """O que a página e o painel mandam para o arrumador: as áreas e os itens do catálogo.

    Os itens são as máquinas e os brinquedos ativos (com as medidas e o 3D
    da arena) e os objetos 3D do site que ainda não estão no catálogo.

    `dados` são os brinquedos da Arena já montados (`arena.dados_do_brinquedo`
    + `modelos_fora_do_catalogo`): a Arena passa os dela, e o catálogo não
    lê os mesmos brinquedos do banco uma segunda vez na mesma página.
    """
    if dados is None:
        from .views_arena import brinquedos_da_arena

        dados = [arena.dados_do_brinquedo(b, "") for b in brinquedos_da_arena()]
        dados += arena.modelos_fora_do_catalogo(dados)
    itens = sorted((item_do_catalogo(d) for d in dados), key=lambda i: (i["tipo"] != "maquina", arena._normalizar(i["nome"])))
    return {
        "areas": {
            chave: {
                **a, "min": list(a["min"]), "ideal": list(a["ideal"]), "max": list(a["max"]),
                "max_principal": list(a.get("max_principal") or a["max"]),
                "portes": [
                    {**p, "min": list(p["min"]), "ideal": list(p["ideal"]), "componentes": list(p["componentes"])}
                    for p in PORTES.get(chave, ())
                ],
            }
            for chave, a in AREAS.items()
        },
        "componentes": COMPONENTES,
        "fixos": sorted(COMPONENTES_FIXOS),
        "itens": itens,
        "estilos": list(ESTILOS),
        "cores": list(CORES),
    }
