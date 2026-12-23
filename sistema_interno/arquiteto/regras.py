"""As regras do Arquiteto 3D no servidor: as áreas sob medida, o catálogo e a limpeza do documento.

O documento do projeto chega do navegador: nada dele é gravado sem passar por
`limpar_documento` (só os campos conhecidos, números finitos dentro do
limite, cores #rrggbb, texto curto). O formato está no topo de
sistema_interno/static/interno/arquiteto/motor.js.
"""

from __future__ import annotations

import copy
import json
import math
import re

from core import projeto3d
from core.home_cache import get_cached_catalog_page

#: As áreas do jeito da casa, somadas às do core/projeto3d.py. `uso`: a faixa livre por lado.
AREAS_DA_CASA = {
    "blocos": {
        "nome": "Brinquedão de blocos", "sub": "Você monta: campo, lojinhas, piscina, ondas, túnel, tobogã... em linha, em L, em U ou suspenso.",
        "icone": "bi-bricks", "min": (2.1, 1.0), "ideal": (9.6, 2.2), "max": (30.0, 20.0), "max_principal": (15.0, 3.9),
        "min_elemento": (0.86, 0.86), "seguranca": 0.0, "uso": {"frente": 1.0, "tras": 0.05, "lados": 0.1}, "parede": True, "pe_direito_minimo": 2.5,
    },
    "parque": {
        "nome": "Parque de trampolins", "sub": "Piso elevado com camas, basquete, ninja, escalada, wipe out, tirolesa e piscina de espuma, em módulos de 2 m.",
        "icone": "bi-grid-3x3", "min": (5.1, 5.1), "min_elemento": (1.7, 1.7), "ideal": (14.0, 12.0), "max": (40.0, 40.0),
        "seguranca": 0.0, "uso": {"frente": 1.2, "tras": 0.02, "lados": 0.02}, "pe_direito_minimo": 3.2,
    },
    "mundo": {
        "nome": "Mundo de bolinhas", "sub": "Casas em cúpula, cápsulas, nave, robô, vulcão, barco, tubo em S e pistas num mar de bolinhas, em módulos de 1 m.",
        "icone": "bi-stars", "min": (5.0, 5.0), "min_elemento": (0.86, 0.86), "ideal": (11.0, 8.0), "max": (26.0, 20.0),
        "seguranca": 0.0, "uso": {"frente": 1.2, "tras": 0.02, "lados": 0.05}, "pe_direito_minimo": 2.6,
        "pe_direito_baixo": 2.3,  # só com peças baixas (casinha, túnel, areia, camas): sem torre, a brincadeira cabe debaixo de um mezanino
    },
    "vila": {
        "nome": "Kid Play com lojinhas", "sub": "Lojas de faz de conta no térreo, andar de brincar em cima, subida de ondas e tobogã de tubo.",
        "icone": "bi-shop-window", "min": (4.8, 2.3), "ideal": (8.4, 2.6), "max": (13.0, 4.4),
        "seguranca": 0.0, "uso": {"frente": 1.0, "tras": 0.05, "lados": 0.1}, "parede": True, "pe_direito_minimo": 2.9,
    },
    "linha": {
        "nome": "Brinquedão em linha", "sub": "Encostado na parede: piscina com tobogã, torre, rolos, roda, ondas e cama elástica na ponta.",
        "icone": "bi-align-bottom", "min": (5.4, 2.2), "ideal": (8.6, 2.7), "max": (14.0, 3.2),
        "seguranca": 0.0, "uso": {"frente": 1.0, "tras": 0.05, "lados": 0.15}, "parede": True, "pe_direito_minimo": 2.5,
    },
    "kids": {
        "nome": "Ilha kids", "sub": "Módulos de cama elástica e piscina de cubos, com degrau de espuma em cada um.",
        "icone": "bi-grid-3x2-gap", "min": (3.8, 1.9), "ideal": (3.8, 3.8), "max": (7.6, 3.8),
        "seguranca": 0.8, "pe_direito_minimo": 2.4,
    },
    "camakids": {
        "nome": "Cama elástica kids", "sub": "A cama avulsa, com a armação e a tela em volta.",
        "icone": "bi-square", "min": (1.9, 1.9), "ideal": (2.1, 2.1), "max": (2.6, 2.6),
        "seguranca": 0.8, "pe_direito_minimo": 2.4,
    },
    "campo": {
        "nome": "Campo ou quadra", "sub": "Futebol, futsal, basquete, vôlei, poliesportiva ou areia, com gols, cestas, rede e tela.",
        "icone": "bi-dribbble", "min": (5.0, 3.0), "ideal": (12.0, 7.0), "max": (42.0, 25.0),
        "seguranca": 0.0, "uso": {"frente": 1.0, "tras": 0.05, "lados": 0.05}, "pe_direito_minimo": 3.0,
    },
}
ICONES = {"esportivo": "bi-trophy", "brinquedao": "bi-boxes", "baby": "bi-balloon-heart", "trampolim": "bi-arrow-up-circle", "ninja": "bi-lightning-charge"}

TEMAS = {"moderno": "Moderno preto e laranja", "colorido": "Colorido", "preto": "Preto com neon", "circo": "Preto colorido", "branco": "Branco colorido", "uva": "Roxo e verde", "mar": "Fundo do mar", "selva": "Selva", "praia": "Praia", "espaco": "Espaço", "neon": "Neon arcade", "doces": "Mundo dos doces", "cidade": "Cidade", "natural": "Natural",
         "minicidade": "Mini cidade à noite", "galaxia": "Galáxia futurista", "macaron": "Macaron", "turbo": "Turbo azul e laranja", "menta": "Menta e areia", "vulcao": "Ilha do vulcão", "pop": "Pop art",
         "faisca": "Faísca preto e amarelo", "laboratorio": "Laboratório branco", "luznegra": "Luz negra"}
MURAIS = {
    "": "Lisa", "mar": "Fundo do mar", "ondas": "Ondas e peixes", "selva": "Selva", "vulcao": "Ilha do vulcão", "espaco": "Espaço",
    "orbitas": "Planetas e órbitas", "circuito": "Painéis de nave", "neon": "Neon", "doces": "Doces", "arcos": "Arcos e portas", "cidade": "Cidade",
    "noite": "Cidade à noite", "colinas": "Colinas", "menta": "Colinas e nuvens", "baloes": "Balões e nuvens", "pop": "Pop art",
    "faixas": "Faixas de velocidade", "faiscas": "Raios e círculos", "zigue": "Zigue-zague de luz negra", "raios": "Raios e saltadores", "praia": "Praia de férias", "farol": "Farol e barquinhos",
    "recife": "Recife de corais", "montanhas": "Montanhas e pinheiros", "bosque": "Bosque encantado", "folhas": "Folhagem tropical",
    "cachoeira": "Cachoeira na mata", "dinos": "Vale dos dinossauros", "pipas": "Pipas e cata-ventos", "castelo": "Castelo nas nuvens",
    "confeitaria": "Serra de sorvete", "vila": "Rua das lojinhas", "rua": "Rua iluminada", "parque": "Parque de diversões", "circo": "Lona do circo",
    "base": "Base espacial", "tunel": "Túnel de luz", "retro": "Estrada retrô", "estadio": "Estádio lotado", "grafite": "Muro de grafite",
    "fabrica": "Fábrica de bolinhas", "quadrinhos": "Quadrinhos", "tinta": "Ateliê de tinta", "bolhas": "Chuva de bolinhas",
    "volumes": "Formas em relevo", "supergrafico": "Faixas gigantes", "cubos": "Cubos em 3D",
}
#: Os adesivos (adesivos-artes*.js) e as texturas (texturas.js): a mesma lista do desenho, conferida no teste.
ADESIVOS = {
    "leao": "Leão", "elefante": "Elefante", "girafa": "Girafa", "panda": "Panda com bambu", "coelho": "Coelho", "raposa": "Raposa", "gato": "Gatinho dorminhoco",
    "cachorro": "Cachorrinho", "urso": "Urso com balão", "coruja": "Coruja", "porquinho": "Porquinho", "pinguim": "Pinguim de cachecol", "dino": "Dinossauro bravinho",
    "dinozao": "Dinossauro pescoçudo", "borboleta": "Borboleta", "joaninha": "Joaninha", "abelha": "Abelhinha", "macaco": "Macaco no cipó", "tucano": "Tucano",
    "folhagem": "Folhas da selva", "palmeira": "Palmeira", "cobra": "Cobrinha", "sapo": "Sapo na vitória-régia", "tigre": "Tigre", "polvo": "Polvo", "baleia": "Baleia",
    "peixe": "Peixe listrado", "tubarao": "Tubarão amigo", "tartaruga": "Tartaruga marinha", "cavalomarinho": "Cavalo-marinho", "estreladomar": "Estrela-do-mar",
    "aguaviva": "Água-viva", "caranguejo": "Caranguejo", "submarino": "Submarino", "coral": "Corais e algas", "bolhas": "Bolhas", "peludo": "Monstrinho peludo",
    "ciclope": "Monstrinho de um olho", "compridao": "Monstrinho comprido", "fantasminha": "Fantasminha", "gosminha": "Gosminha", "chifrudo": "Monstrinho de asas",
    "foguete": "Foguete", "planeta": "Planeta de anel", "lua": "Lua sonequinha", "astronauta": "Astronauta", "disco": "Disco voador", "cometa": "Cometa",
    "satelite": "Satélite", "sistema": "Sistema solar", "robo": "Robô acenando", "robolata": "Robô de lata", "roboave": "Robô voador", "engrenagens": "Engrenagens",
    "carro": "Carrinho", "corrida": "Carro de corrida", "onibus": "Ônibus escolar", "caminhao": "Caminhão betoneira", "trem": "Trenzinho", "aviao": "Aviãozinho",
    "helicoptero": "Helicóptero", "balaoar": "Balão de passeio", "predios": "Bairro colorido", "semaforo": "Semáforo", "barco": "Barquinho", "sorvete": "Sorvete de casquinha",
    "picole": "Picolé", "cupcake": "Cupcake", "rosquinha": "Rosquinha", "pirulito": "Pirulito", "bala": "Bala", "bolo": "Bolo de festa", "algodao": "Algodão-doce",
    "tenda": "Tenda de circo", "baloes": "Balões de festa", "bandeirinhas": "Bandeirinhas", "pipoca": "Pipoca", "rodagigante": "Roda-gigante",
    "carrossel": "Cavalinho de carrossel", "cartola": "Cartola mágica", "bolafut": "Bola de futebol", "bolabas": "Bola de basquete", "trofeu": "Troféu", "medalha": "Medalha",
    "tenis": "Tênis voador", "pulando": "Criança pulando", "skate": "Skate radical", "alvo": "Alvo com flecha", "arcos": "Arcos", "onda": "Onda de cores",
    "respingo": "Respingo de tinta", "bolhaforma": "Formas soltas", "estouro": "Estouro", "uau": "Estouro UAU!", "confetes": "Chuva de confete", "triangulos": "Triângulos",
    "coracao": "Coração", "estrela": "Estrela feliz", "velocidade": "Linhas de velocidade", "raio": "Raio", "espiral": "Arco-íris moderno", "nuvem": "Nuvem",
    "nuvens": "Três nuvens", "chuva": "Nuvem com gotas", "sol": "Sol", "arcoiris": "Arco-íris", "arvore": "Árvore com balanço", "flor": "Flor sorridente",
    "floresdecampo": "Canteiro", "montanhas": "Montanhas", "cacto": "Cacto com flor", "cogumelo": "Casinha de cogumelo", "galho": "Galho com passarinho",
    "entrada": "Placa Entrada", "saida": "Placa Saída", "tiresapato": "Tire o sapato", "ate140": "Até 1,40 m", "regua": "Régua de altura", "fraldario": "Fraldário",
    "banheiro": "Banheiro", "semcomida": "Não coma aqui", "someia": "Só com meia", "caixa": "Placa Caixa", "bebes": "Área do bebê", "bemvindos": "Bem-vindos!",
    "setaparede": "Seta", "setadupla": "Seta que faz curva", "degrau": "Cuidado, degrau", "escorrega": "Suba por aqui", "amarelinha": "Amarelinha", "pegadas": "Pegadas",
    "patas": "Pegadas de dinossauro", "trilha": "Trilha de bolinhas", "setachao": "Seta de chão", "setacurva": "Seta curva de chão", "alvochao": "Alvo do pulo",
    "pista": "Pista reta", "pistacurva": "Pista em curva", "largada": "Largada xadrez", "espera": "Círculo de espera", "pedras": "Pule nas pedras",
    "caracol": "Caracol de pular", "ondachao": "Poça d'água",
}
TEXTURAS = {
    "listras": "Listras", "listrastres": "Listras coloridas", "pois": "Bolinhas", "xadrez": "Xadrez", "losango": "Losangos de circo", "ziguezague": "Zigue-zague",
    "ondas": "Ondas", "escama": "Escama de peixe", "colmeia": "Colmeia", "terrazzo": "Granilite", "camuflado": "Camuflado", "madeiraclara": "Madeira clara",
    "madeiraescura": "Madeira escura", "tijolinho": "Tijolinho", "azulejo": "Azulejo", "pedra": "Pedra", "concreto": "Cimento queimado", "grama": "Grama sintética",
    "glitter": "Glitter", "holografico": "Holográfico", "nuvem": "Nuvens", "confete": "Confete", "estrelas": "Estrelas", "circuito": "Circuito", "onca": "Onça",
    "zebra": "Zebra", "girafa": "Girafa", "tecido": "Tecido", "moeda": "Borracha moeda", "carbono": "Fibra de carbono", "lousa": "Tinta lousa",
}
LETRAS_DO_ADESIVO = ("cheia", "contorno", "bloco", "arco", "onda", "placa", "fita", "neon", "riscada")
FACES_DO_OBJETO = ("frente", "tras", "esq", "dir", "topo")
#: Quantos adesivos cabem em cada lugar (os mesmos de adesivos-lugar.js, `LIMITES`).
MAX_ADESIVOS = {"parede": 40, "objeto": 24, "piso": 40}
#: O desenho do chão (`ambiente.piso.desenho`, piso.js).
DESENHOS_DO_PISO = ("liso", "ondas", "circulos", "curvas", "caminho", "bolas", "terrazzo", "xadrez", "hexagonos")
ESPORTES = {"futebol": "Campo de futebol", "futsal": "Quadra de futsal", "basquete": "Quadra de basquete", "volei": "Quadra de vôlei", "poli": "Quadra poliesportiva", "areia": "Quadra de areia"}
PROGRAMAS = {
    "sobmedida": "Brinquedão sob medida: campo, lojinhas, ondas, túnel e tobogã juntos, montado em blocos",
    "circuito": "Circuito suspenso: o brinquedo anda por cima e as máquinas ficam embaixo",
    "kidplay": "Kid Play: lojinhas embaixo, brincadeira em cima e tobogã, com algumas máquinas", "compacto": "Compacto: um brinquedo e poucas máquinas, para loja pequena",
    "buffet": "Buffet infantil: brinquedo, baby, máquinas e mesas para os pais",
    "completo": "Tudo junto: brinquedão, kids, baby, faz de conta e eletrônicos", "brinquedos": "Kids e baby, sem máquinas",
    "parque": "Parque de trampolins: camas, basquete, ninja, escalada, tirolesa e piscina de espuma, no piso elevado",
    "mundo": "Mundo de bolinhas: casas em cúpula, nave, vulcão, tubos e pistas num mar de bolinhas (linha moderna)",
    "torres": "Brinquedão grande em torres, com eletrônicos", "eletronicos": "Só eletrônicos", "baby": "Baby, de 0 a 3 anos",
    "radical": "Radical: trampolim, ninja e eletrônicos", "esportivo": "Esportivo: campo com gols, brinquedão e eletrônicos",
}
APOIO = {
    "mercadinho": "Mercadinho", "oficina": "Oficina de engenharia", "cozinha": "Cozinha infantil", "salao": "Salão de beleza", "petshop": "Pet shop",
    "hospital": "Hospitalzinho", "sorveteria": "Sorveteria", "estudio": "Estúdio de música", "foguete": "Estação espacial", "mesinha": "Mesinha com banquinhos",
    "painel_sensorial": "Painel sensorial de parede", "pufes": "Cantinho de leitura", "recepcao": "Recepção / caixa", "totem": "Totem de recarga",
    "sapateira": "Guarda-sapatos", "armario": "Guarda-volumes", "banco": "Banco dos pais", "mesa": "Mesa com 4 cadeiras", "sofa": "Sofá dos pais",
    "jipe": "Simulador de jipe (ilustrativo, medida a confirmar)",
    "vaso": "Vaso com planta", "letreiro": "Letreiro", "balao": "Balão pendurado",
}
LOJAS = ("mercadinho", "petshop", "cozinha", "hospital", "oficina", "sorveteria", "salao", "pizzaria", "estudio", "foguete")
CRITERIOS = {"diametro": (20, 120), "parede": (1, 8), "fy": (150, 500), "barra": (3, 12), "serra": (0, 10), "desconto": (0, 120), "carga": (0.5, 10), "peso": (0, 5), "ponto": (0, 10), "piso": (6, 40)}

MAX_OBJETOS = 900
MAX_JSON = 1_800_000
CORES = projeto3d.CORES


def _areas():
    """As áreas do Arquiteto na ordem em que a tela mostra: as do jeito da casa primeiro."""
    todas = {}
    base = {k: copy.deepcopy(v) for k, v in projeto3d.AREAS.items()}
    for chave in ("mundo", "blocos", "parque", "vila", "linha", "brinquedao", "kids", "camakids", "baby", "campo", "esportivo", "trampolim", "ninja"):
        area = copy.deepcopy(AREAS_DA_CASA.get(chave) or base.get(chave))
        if not area:
            continue
        area["icone"] = ICONES.get(chave, area.get("icone") or "bi-bounding-box")
        if chave == "brinquedao":
            area["nome"] = "Brinquedão em torres"
        for campo in ("min", "min_elemento", "ideal", "max", "max_principal"):
            if campo in area:
                area[campo] = [float(v) for v in area[campo]]
        todas[chave] = area
    return todas


def _montar_catalogo():
    from . import maquinas

    dados = projeto3d.catalogo()
    portes = {k: v.get("portes") or [] for k, v in dados["areas"].items()}
    areas = _areas()
    for chave, area in areas.items():
        area["portes"] = portes.get(chave, [])
    return {"areas": areas, "componentes": dados.get("componentes") or {}, "fixos": dados.get("fixos") or [], "itens": [maquinas.com_nome(maquinas.com_medida(i)) for i in dados["itens"]]}


def catalogo(ensinados=()):
    """O catálogo do Arquiteto: as áreas e os produtos do site com a medida (guardado até alguém mexer no catálogo).

    O repertório e as máquinas que juntam outras entram fora do que fica guardado: mudam com o programa e com o que a equipe ensina (`ensinados`).
    """
    from . import maquinas, repertorio

    guardado = get_cached_catalog_page("arquiteto", ("nomes-dos-jogos",), _montar_catalogo)
    return {**guardado, "itens": maquinas.com_os_conjuntos(guardado["itens"]), "repertorio": repertorio.para_tela(ensinados)}


# ======================================================================
# A LIMPEZA DO DOCUMENTO
# ======================================================================
class DocumentoInvalido(ValueError):
    """O documento não serve; a mensagem vai para a tela."""


COR = re.compile(r"^#[0-9a-fA-F]{6}$")
CHAVE = re.compile(r"^[A-Za-z0-9_\-]{1,60}$")


def numero(valor, minimo, maximo, padrao=0.0):
    try:
        n = float(valor)
    except (TypeError, ValueError):
        return padrao
    if not math.isfinite(n):
        return padrao
    return round(min(maximo, max(minimo, n)), 4)


def texto(valor, limite):
    return re.sub(r"\s+", " ", str(valor or "")).strip()[:limite] if isinstance(valor, (str, int, float)) else ""


def texto_longo(valor, limite):
    """Um texto de várias linhas: guarda os parágrafos e tira o resto do espaço sobrando."""
    linhas = [re.sub(r"[^\S\n]+", " ", linha).strip() for linha in str(valor or "").replace("\r", "").split("\n")] if isinstance(valor, str) else []
    return re.sub(r"\n{3,}", "\n\n", "\n".join(linhas)).strip()[:limite]


def _cor(valor):
    return valor.lower() if isinstance(valor, str) and COR.match(valor) else ""


def _chave(valor):
    return valor if isinstance(valor, str) and CHAVE.match(valor) else ""


def _cores(d, campos, saida):
    for c in campos:
        if _cor(d.get(c)):
            saida[c] = _cor(d[c])


def _dimensoes(d):
    saida = {}
    for k, v in list((d or {}).items())[:24] if isinstance(d, dict) else ():
        if _chave(k) and isinstance(v, (int, float)) and not isinstance(v, bool) and math.isfinite(v):
            saida[k] = round(min(400.0, max(-60.0, float(v))), 4)
    return saida


def _espaco(bruto):
    if not isinstance(bruto, dict):
        raise DocumentoInvalido("O projeto veio sem a sala.")
    pontos = []
    for p in (bruto.get("contorno") or [])[:60]:
        if isinstance(p, (list, tuple)) and len(p) == 2:
            pontos.append([numero(p[0], -200, 200), numero(p[1], -200, 200)])
    if len(pontos) < 3:
        raise DocumentoInvalido("A sala precisa de pelo menos três cantos.")
    lados = [a if a in ("parede", "vidro", "aberto") else "parede" for a in (bruto.get("arestas") or [])[: len(pontos)] if isinstance(a, str)]
    lados += ["parede"] * (len(pontos) - len(lados))
    portas, obstaculos = [], []
    for p in (bruto.get("portas") or [])[:30]:
        if isinstance(p, dict):
            porta = {"aresta": int(numero(p.get("aresta"), 0, len(pontos) - 1)), "t": numero(p.get("t"), 0, 400), "largura": numero(p.get("largura"), 0.5, 40, 2), "tipo": "saida" if p.get("tipo") == "saida" else "entrada"}
            if p.get("altura"):
                porta["altura"] = numero(p["altura"], 1.5, 12, 2.4)
            portas.append(porta)
    for o in (bruto.get("obstaculos") or [])[:80]:
        if isinstance(o, dict):
            linha = {"id": _chave(o.get("id")) or f"b{len(obstaculos)}", "tipo": "pilar" if o.get("tipo") == "pilar" else "bloqueio", "x": numero(o.get("x"), -200, 200), "z": numero(o.get("z"), -200, 200),
                     "w": numero(o.get("w"), 0.05, 60, 0.4), "d": numero(o.get("d"), 0.05, 60, 0.4), "r": numero(o.get("r"), -720, 720)}
            if o.get("h"):
                linha["h"] = numero(o["h"], 0.05, 30, 1)
            _cores(o, ("cor",), linha)
            obstaculos.append(linha)
    return {"contorno": pontos, "arestas": lados, "pe_direito": numero(bruto.get("pe_direito"), 2, 30, 4), "portas": portas, "obstaculos": obstaculos}


# Os blocos do brinquedão de blocos (blocos.js, `BLOCOS`): chave -> (nome, largura e fundo em módulos de 1,05 m).
# Só entram os que o desenho conhece; os nomes são conferidos com o desenho por um teste.
BLOCOS = {
    "campo": ("Campo", 4, 3), "loja": ("Lojinha", 1, 1), "piscina": ("Piscina de bolinhas", 2, 2), "cubos": ("Piscina de cubos", 2, 2), "cama": ("Cama elástica", 2, 2),
    "percurso": ("Percurso de espuma", 2, 1), "escorregador": ("Escorregador", 2, 1), "piso": ("Piso com janela", 1, 1), "ondas": ("Ondas", 4, 1),
    "tunel": ("Túnel de tela", 2, 1), "redev": ("Rede em V", 2, 1), "sacos": ("Sacos de empurrar", 1, 1), "rolos": ("Saco e rolos", 1, 1),
    "triangulos": ("Obstáculos de espuma", 2, 1), "almofadas": ("Aperto de espuma", 1, 1), "varas": ("Varas penduradas", 1, 1), "toboga": ("Tobogã em espiral", 2, 2),
    "subida": ("Subida", 1, 1), "redonda": ("Torre redonda", 1, 1), "muro": ("Muro de ondas", 4, 1), "torre": ("Torre", 1, 1),
}
#: Os blocos do parque de trampolins (parque.js, `BLOCOS_DO_PARQUE`): módulos de 2 m.
BLOCOS_DO_PARQUE = {
    "camas": ("Camas elásticas", 3, 3), "basquete": ("Basquete", 1, 3), "inclinada": ("Cama inclinada", 3, 1), "queimada": ("Queimada", 4, 3),
    "fosso": ("Piscina de espuma", 3, 1), "rampa": ("Pulo com trampolim inclinado", 3, 1), "pulo": ("Pulo da plataforma", 1, 1), "escalada": ("Escalada", 3, 2),
    "ninja": ("Ninja", 1, 2), "wipeout": ("Wipe Out", 2, 2), "cotonete": ("Luta de cotonete", 2, 1), "equilibrio": ("Equilíbrio", 2, 1), "radical": ("Radical", 2, 1),
    "escorrega": ("Escorregador com bolinhas", 3, 1), "tirolesa": ("Tirolesa", 3, 1), "paredao": ("Paredão de salto", 3, 1),
    "obstaculo": ("Ponte de espuma", 1, 1), "tobespuma": ("Escorregador na espuma", 3, 1), "trapezio": ("Trapézio na espuma", 2, 1), "entrada": ("Escada de entrada", 1, 1), "vao": ("Vão livre", 1, 1),
}
#: Os blocos do mundo de bolinhas (mundo.js, `BLOCOS_DO_MUNDO`): módulos de 1 m.
BLOCOS_DO_MUNDO = {
    "portal": ("Portal de arcos", 2, 1), "cupula": ("Casa em cúpula", 3, 3), "capsula": ("Torre cápsula", 2, 2), "nave": ("Nave", 4, 4), "robo": ("Robô", 3, 2),
    "vulcao": ("Vulcão de escalar", 5, 5), "pistas": ("Escorregador de pistas", 4, 4), "tubo": ("Tobogã em S", 3, 4), "sacada": ("Sacada com arcos", 5, 2),
    "ponte": ("Ponte de fitas", 3, 1), "teia": ("Teia suspensa", 4, 4), "chafariz": ("Chafariz de bolinhas", 1, 1), "telao": ("Telão de acertar", 3, 1),
    "bicho": ("Bicho macio", 2, 1), "doce": ("Coluna doce", 1, 1), "sombra": ("Guarda-sol gigante", 3, 3), "boia": ("Pista de boia", 2, 7), "barco": ("Barco", 3, 4),
    "giro": ("Túnel em espiral", 2, 2), "petala": ("Camas em pétala", 4, 3), "bolao": ("Bolão", 1, 1), "areia": ("Praia de areia", 3, 3),
    # as formas a mais (formas.js, `FORMAS_A_MAIS`)
    "carrossel": ("Carrossel", 3, 3), "tambor": ("Torre tambor", 4, 4), "tunelar": ("Túnel no ar", 3, 1), "laser": ("Túnel de luz", 2, 2), "casulos": ("Árvore de casulos", 3, 3),
    "castelo": ("Castelo redondo", 4, 5), "cordas": ("Percurso de cordas", 4, 4), "trem": ("Trenzinho", 4, 1),
}
FAMILIAS_DE_BLOCOS = {"blocos": BLOCOS, "parque": BLOCOS_DO_PARQUE, "mundo": BLOCOS_DO_MUNDO}
OPCOES_DO_BLOCO = {
    "vira": ("frente", "tras", "esq", "dir"), "entrada": ("esq", "dir"), "fundo": ("estadio", "torcida", "nenhum"),
    "arte": ("rede", "janela", "castelo", "marca", "furado", "discos", "estrelas", "liso", "aberto"),
    "prova": ("argolas", "cordas", "varas", "sacos", "barras", "discos"), "nivel": ("alto", "medio", "baixo"),
    "feitio": ("arcos", "luzes", "urso", "bicho", "relogio", "babado", "cogumelo", "janelas", "xadrez", "coroa", "lava", "faixas", "gomos", "ondas", "reto", "listras", "bolinhas", "liso",
               "palmeiras", "palmeira", "doces", "coracao", "nuvem", "pontas", "orelhas",
               "lona", "xicaras", "bichinhos", "cores", "listrado", "cristal", "aros", "malha", "vigias", "laser", "arcoiris", "estrelado", "casulo", "gota", "lanterna", "flor", "leque", "monstro", "nota",
               "torreoes", "bolo", "tenda", "balas", "maria", "bonde"),
}
#: As fachadas dos brinquedões (peles.js, `PELES`) e o céu do teto (`ambiente.ceu`, cena.js).
PELES = ("arcos", "engrenagens", "som", "bicho", "castelo", "robo", "circo", "oceano")
CEUS = ("estrelas", "nuvens")
BASES = {"blocos": ("", "grama", "madeira", "azul"), "parque": ("", "rede", "painel"), "mundo": ("", "areia", "macio")}
MAX_BLOCOS = 240


def _blocos(lista, nx, nz, conhecidos=BLOCOS):
    """Os blocos dentro da malha de nx × nz módulos (a sobreposição quem confere é o desenho)."""
    saida = []
    for b in lista[:MAX_BLOCOS] if isinstance(lista, list) else ():
        if not isinstance(b, dict) or b.get("t") not in conhecidos:
            continue
        x, z = int(numero(b.get("x"), 0, 999)), int(numero(b.get("z"), 0, 999))
        if x >= nx or z >= nz:
            continue
        q = {"t": b["t"], "x": x, "z": z, "w": int(numero(b.get("w"), 1, nx - x, 1)), "d": int(numero(b.get("d"), 1, nz - z, 1))}
        if b.get("n") == 2:
            q["n"] = 2
        for c, valores in OPCOES_DO_BLOCO.items():
            if b.get(c) in valores:
                q[c] = b[c]
        if b.get("loja") in LOJAS:
            q["loja"] = b["loja"]
        if texto(b.get("rotulo"), 40):  # o nome que veio do esboço do cliente
            q["rotulo"] = texto(b["rotulo"], 40)
        if b.get("esporte") in ESPORTES:
            q["esporte"] = b["esporte"]
        _cores(b, ("cor",), q)
        if _ligado(b.get("tom")) and 0 <= b["tom"] <= 11:  # a cor da paleta do tema que já é deste bloco do mundo
            q["tom"] = int(b["tom"])
        saida.append(q)
    return saida


def _ligado(valor):
    return isinstance(valor, (int, float)) and not isinstance(valor, bool)


def _adesivos(bruto, onde):
    """Os adesivos de uma parede, do piso ou de um objeto: arte da lista, números no limite, texto curto e imagem pelo número."""
    limpos, ids = [], set()
    for a in bruto[: MAX_ADESIVOS[onde] * 2] if isinstance(bruto, list) else ():
        if len(limpos) >= MAX_ADESIVOS[onde]:
            break
        if not isinstance(a, dict) or not _chave(a.get("id")) or a["id"] in ids:
            continue
        arte = a.get("arte")
        s = {"id": a["id"], "arte": arte, "x": numero(a.get("x"), -250, 250)}
        if arte == "texto":
            s["texto"] = texto(a.get("texto"), 40)
            if not s["texto"]:
                continue
            if a.get("letra") in LETRAS_DO_ADESIVO:
                s["letra"] = a["letra"]
        elif arte == "imagem":
            if isinstance(a.get("imagem"), bool) or not isinstance(a.get("imagem"), int) or not 0 < a["imagem"] < 2**53:
                continue
            s["imagem"] = a["imagem"]
            s["prop"] = numero(a.get("prop"), 0.05, 20, 1)
        elif not isinstance(arte, str) or arte not in ADESIVOS:
            continue
        # no piso é o z da sala; na parede e no objeto, a altura do meio
        if onde == "piso":
            s["z"] = numero(a["z"] if _ligado(a.get("z")) else a.get("y"), -250, 250)
        else:
            s["y"] = numero(a.get("y"), 0, 30)
        s["w"] = numero(a.get("w"), 0.05, 12, 0.5)
        if _ligado(a.get("giro")):
            giro = numero(a["giro"], -3600, 3600) % 360
            s["giro"] = round(giro - 360 if giro > 180 else giro, 2)
        if onde == "objeto":
            s["face"] = a["face"] if a.get("face") in FACES_DO_OBJETO else "frente"
        # uma cor vazia no meio da lista quer dizer "a do tema": a posição não pode andar
        if isinstance(a.get("cores"), list):
            cores = [(_cor(c) or "") for c in a["cores"][:5]]
            if any(cores):
                s["cores"] = cores
        for k in ("espelho", "livre"):
            if a.get(k) is True:
                s[k] = True
        if isinstance(a.get("contorno"), bool):
            s["contorno"] = a["contorno"]
        ids.add(s["id"])
        limpos.append(s)
    return limpos


def _artes_da_peca(o):
    """{chave: número da imagem} das artes nas faces da máquina feita no montador (o número vai dividido por 10 mil, em `peca.d["arte_<face>"]`)."""
    d = (o.get("peca") or {}).get("d") if isinstance(o, dict) and isinstance(o.get("peca"), dict) else None
    return {k: round(v * 10000) for k, v in d.items() if str(k).startswith("arte_") and isinstance(v, (int, float)) and v > 0} if isinstance(d, dict) else {}


def imagens_usadas(doc):
    """Os números das imagens que estão na parede ou num adesivo do projeto."""
    doc = doc if isinstance(doc, dict) else {}
    amb = doc.get("ambiente") if isinstance(doc.get("ambiente"), dict) else {}
    paredes = [p for p in amb.get("paredes") or [] if isinstance(p, dict)]
    piso = amb.get("piso") if isinstance(amb.get("piso"), dict) else {}
    usadas = {p.get("foto") for p in paredes}
    for lista in [p.get("adesivos") for p in paredes] + [piso.get("adesivos")] + [o.get("adesivos") for o in doc.get("objetos") or [] if isinstance(o, dict)]:
        usadas.update(a.get("imagem") for a in lista or [] if isinstance(a, dict))
    for o in doc.get("objetos") or []:
        usadas.update(_artes_da_peca(o).values())
    return {i for i in usadas if isinstance(i, int) and not isinstance(i, bool)}


def trocar_imagens(doc, por):
    """Uma cópia do documento com os números das imagens trocados (`por`: {velho: novo}); quem não está nele fica como está."""
    doc = copy.deepcopy(doc)
    amb = doc.get("ambiente") or {}
    for p in [*(amb.get("paredes") or []), amb.get("piso") or {}, *(doc.get("objetos") or [])]:
        if p.get("foto") in por:
            p["foto"] = por[p["foto"]]
        for a in p.get("adesivos") or []:
            if a.get("imagem") in por:
                a["imagem"] = por[a["imagem"]]
        for chave, numero in _artes_da_peca(p).items():
            p["peca"]["d"][chave] = por.get(numero, numero) / 10000
    return doc


def tirar_imagens_de_fora(doc, permitidas):
    """Imagem que não é deste projeto (ou já foi apagada) sai da parede e dos adesivos. Mexe no documento."""
    fora = imagens_usadas(doc) - set(permitidas)
    if not fora:
        return doc
    amb = doc.get("ambiente") or {}
    for p in [*(amb.get("paredes") or []), amb.get("piso") or {}, *(doc.get("objetos") or [])]:
        if p.get("foto") in fora:
            del p["foto"]
        if p.get("adesivos"):
            p["adesivos"] = [a for a in p["adesivos"] if a.get("imagem") not in fora]
        for chave, numero in _artes_da_peca(p).items():
            if numero in fora:
                del p["peca"]["d"][chave]
    return doc


def _objeto(o):
    if not isinstance(o, dict) or o.get("tipo") not in ("area", "item", "apoio", "peca", "criado"):
        return None
    s = {"id": _chave(o.get("id")), "tipo": o["tipo"], "x": numero(o.get("x"), -250, 250), "y": numero(o.get("y"), 0, 30), "z": numero(o.get("z"), -250, 250), "r": numero(o.get("r"), -3600, 3600) % 360,
         "w": numero(o.get("w"), 0.02, 80, 1), "d": numero(o.get("d"), 0.02, 80, 1), "h": numero(o.get("h"), 0, 30)}
    if not s["id"]:
        return None
    if o["tipo"] == "area":
        s["area"] = _chave(o.get("area"))
        s["semente"] = int(numero(o.get("semente"), 1, 2_000_000_000, 1))
        for c in ("porte", "tema", "estilo", "esporte"):
            if _chave(o.get(c)):
                s[c] = o[c]
        if isinstance(o.get("sem"), list):
            s["sem"] = [c for c in o["sem"][:30] if _chave(c)]
        if isinstance(o.get("tela"), (bool, int, float)):
            s["tela"] = o["tela"] if isinstance(o["tela"], bool) else numero(o["tela"], 0, 20)
        if isinstance(o.get("lojas"), list):
            s["lojas"] = [c for c in o["lojas"][:12] if c in LOJAS]
        if texto(o.get("texto"), 24):
            s["texto"] = texto(o["texto"], 24)
        if o.get("lado") in (1, -1):
            s["lado"] = o["lado"]
        if o.get("pele") in PELES:
            s["pele"] = o["pele"]
        _cores(o, ("piso", "piso2"), s)
        if s["area"] in BASES:
            s["nx"], s["nz"] = int(numero(o.get("nx"), 1, 40, 8)), int(numero(o.get("nz"), 1, 40, 2))
            s["blocos"] = _blocos(o.get("blocos"), s["nx"], s["nz"], FAMILIAS_DE_BLOCOS.get(s["area"], BLOCOS))
            for c, a, b in (("alto", 1.8, 8), ("andar", 0.4, 6)):
                if isinstance(o.get(c), (int, float)) and not isinstance(o.get(c), bool):
                    s[c] = numero(o[c], a, b)
            if o.get("base") in BASES[s["area"]]:
                s["base"] = o["base"]
            if s["area"] == "parque" and isinstance(o.get("pede"), list):  # o que o cliente pediu: refazer em outra medida não esquece
                s["pede"] = list(dict.fromkeys(c for c in o["pede"][:20] if c in PEDIDOS_DO_PARQUE))
        if not s["area"]:
            return None
    elif o["tipo"] == "item":
        s["ref"] = str(o.get("ref") or "")[:80]
        if not s["ref"]:
            return None
        _cores(o, ("corTema",), s)
        if _chave(o.get("adesivo")):
            s["adesivo"] = o["adesivo"]
    elif o["tipo"] == "apoio":
        s["apoio"] = _chave(o.get("apoio"))
        if not s["apoio"]:
            return None
        if texto(o.get("texto"), 40):
            s["texto"] = texto(o["texto"], 40)
    elif o["tipo"] == "criado":
        s["receita"] = _chave(o.get("receita"))
        if not s["receita"]:
            return None
        s["frente"] = numero(o.get("frente"), 0, 6, 1)
    else:
        p = o.get("peca") or {}
        if not _chave(p.get("tipo")):
            return None
        s["peca"] = {"tipo": p["tipo"], "d": _dimensoes(p.get("d"))}
        _cores(p, ("cor", "cor2", "cor3"), s["peca"])
        if texto(p.get("texto"), 24):
            s["peca"]["texto"] = texto(p["texto"], 24)
        if texto(o.get("rotulo"), 60):
            s["rotulo"] = texto(o["rotulo"], 60)
    for c in ("grupo", "nomeGrupo"):
        if texto(o.get(c), 80):
            s[c] = texto(o[c], 80)
    _cores(o, ("cor",), s)
    if o.get("travado") is True:
        s["travado"] = True
    if o.get("livre") is True:  # a pessoa deixou esta coisa ficar em cima de outra
        s["livre"] = True
    if texto(o.get("nome"), 80):
        s["nome"] = texto(o["nome"], 80)
    if texto(o.get("nota"), 300):
        s["nota"] = texto(o["nota"], 300)
    if isinstance(o.get("pintura"), dict):
        pintura = {k.lower(): v.lower() for k, v in list(o["pintura"].items())[:60] if _cor(k) and _cor(v)}
        if pintura:
            s["pintura"] = pintura
    if isinstance(o.get("texturas"), dict):
        texturas = {k.lower(): v for k, v in list(o["texturas"].items())[:60] if _cor(k) and isinstance(v, str) and v in TEXTURAS}
        if texturas:
            s["texturas"] = texturas
    adesivos = _adesivos(o.get("adesivos"), "objeto")
    if adesivos:
        s["adesivos"] = adesivos
    return s


#: Um guardado é um pedaço de projeto, não um projeto inteiro.
MAX_CONJUNTO = 400


def limpar_conjunto(bruto):
    """O que vai para a coleção: só objetos conhecidos, sem as notas, com a medida total. None quando não sobra nada."""
    bruto = bruto if isinstance(bruto, dict) else {}
    lista, ids = [], set()
    for o in bruto.get("objetos", [])[:MAX_CONJUNTO] if isinstance(bruto.get("objetos"), list) else ():
        limpo = _objeto(o)
        if limpo and limpo["id"] not in ids:
            ids.add(limpo["id"])
            limpo.pop("nota", None)
            limpo.pop("travado", None)
            lista.append(limpo)
    if not lista:
        return None
    if len(json.dumps(lista)) > MAX_JSON // 6:
        raise DocumentoInvalido("Ficou grande demais para a coleção. Guarde em partes menores.")
    return {"objetos": lista, "largura": numero(bruto.get("w"), 0.02, 80, lista[0]["w"]), "fundo": numero(bruto.get("d"), 0.02, 80, lista[0]["d"]), "altura": numero(bruto.get("h"), 0, 30, lista[0]["h"])}


#: As linhas do sorteio (LINHAS, repertorio.js).
LINHAS = ("moderno", "padrao", "tematico")


def limpar_gerador(g):
    """As escolhas do gerador, para a próxima vez abrir igual: o modelo, os pesos, as máquinas que podem entrar e as quantidades pedidas."""
    ids = lambda v, n: [str(c)[:80] for c in v[:n] if isinstance(c, (str, int))] if isinstance(v, list) else []  # noqa: E731
    s = {"modelo": g.get("modelo") if g.get("modelo") in PROGRAMAS else "completo", "fora": ids(g.get("fora"), 400), "tema": g.get("tema") if g.get("tema") in TEMAS else ""}
    if isinstance(g.get("pesos"), dict):
        s["pesos"] = {k: numero(v, 0, 100) for k, v in list(g["pesos"].items())[:20] if _chave(k)}
    if isinstance(g.get("qtd"), dict):
        s["qtd"] = {str(k)[:80]: int(numero(v, 0, 30)) for k, v in list(g["qtd"].items())[:200] if numero(v, 0, 30) >= 1}
    if isinstance(g.get("colecao"), dict):
        s["colecao"] = {str(k): int(numero(v, 0, 12)) for k, v in list(g["colecao"].items())[:40] if str(k).isdigit() and numero(v, 0, 12) >= 1}
    for c in ("faz", "apoio"):
        if isinstance(g.get(c), list):
            s[c] = [k for k in g[c][:20] if k in APOIO]
    if isinstance(g.get("lojas"), list):
        s["lojas"] = [k for k in g["lojas"][:12] if k in LOJAS]
    for c in ("blocos", "parque", "mundo"):
        if isinstance(g.get(c), list):
            s[c] = [k for k in g[c][:20] if _chave(k)]
    if isinstance(g.get("evita"), list) and g["evita"]:
        s["evita"] = [k for k in g["evita"][:30] if _chave(k)]
    if isinstance(g.get("linhas"), list) and any(k in LINHAS for k in g["linhas"]):
        s["linhas"] = [k for k in LINHAS if k in g["linhas"]]
    if texto(g.get("obs"), 400):
        s["obs"] = texto(g["obs"], 400)
    if texto(g.get("texto"), 24):
        s["texto"] = texto(g["texto"], 24)
    pedido, esboco = limpar_pedido_do_cliente(g.get("pedido")), limpar_esboco(g.get("esboco"))
    if pedido:
        s["pedido"] = pedido
    if esboco:
        s["esboco"] = esboco
    return s


#: O que o cliente quer saber além do desenho (COMERCIAL, pedido.js): quem responde é a equipe, nunca a máquina.
SABER = ("preco", "frete", "montagem", "garantia", "manutencao", "pecas", "prazo", "pagamento", "normas", "altura")


def limpar_pedido_do_cliente(p):
    """A mensagem do cliente que virou pedido. Fica no projeto da equipe e nunca vai para o link público (`_para_o_publico`)."""
    if not isinstance(p, dict) or not isinstance(p.get("texto"), str) or not p["texto"].strip():
        return None
    s = {"texto": p["texto"].replace("\x00", "").strip()[:4000], "saber": [k for k in SABER if k in (p.get("saber") if isinstance(p.get("saber"), list) else ())]}
    if numero(p.get("m2"), 0, 20000):
        s["m2"] = round(numero(p["m2"], 0, 20000), 1)
    if numero(p.get("pe"), 0, 30):
        s["pe"] = round(numero(p["pe"], 0, 30), 2)
    return s


#: O que se pinta num quadrado do esboço (LEGENDA, esboco.js). "" é o chão livre, "-" a passarela e "?" o brinquedo que a casa escolhe.
LEGENDA_DO_ESBOCO = ("-", "entrada", "", "camas", "basquete", "inclinada", "paredao", "queimada", "obstaculo", "wipeout", "fosso", "rampa", "pulo:alto", "pulo:medio", "pulo:baixo", "escalada", "tobespuma", "escorrega", "?", "ninja", "cotonete", "equilibrio", "radical", "tirolesa", "trapezio")
#: Quantas casas a planta em quadrados pode ter de cada lado (TAMANHO, esboco.js).
LADO_DO_ESBOCO = (2, 20)


def limpar_esboco(e):
    """A planta em quadrados do cliente: o tamanho no limite, as chaves da legenda e nomes curtos. None quando não é uma."""
    if not isinstance(e, dict) or not isinstance(e.get("casas"), list):
        return None
    lado = lambda v: v if isinstance(v, int) and not isinstance(v, bool) and LADO_DO_ESBOCO[0] <= v <= LADO_DO_ESBOCO[1] else 0  # noqa: E731
    nx, nz = lado(e.get("nx")), lado(e.get("nz"))
    if not nx or not nz or len(e["casas"]) != nx * nz:
        return None
    nomes = {}
    for casa, nome in list((e.get("nomes") if isinstance(e.get("nomes"), dict) else {}).items())[:400]:
        x, _, z = str(casa).partition("|")
        if x.isdigit() and z.isdigit() and int(x) < nx and int(z) < nz and texto(nome, 40):
            nomes[f"{int(x)}|{int(z)}"] = texto(nome, 40)
    return {"nx": nx, "nz": nz, "casas": [c if isinstance(c, str) and c in LEGENDA_DO_ESBOCO else "-" for c in e["casas"]], "nomes": nomes}


def limpar_parques(lista):
    """As plantas de parque de uma lição: só a malha e os blocos, sem o nome que veio do cliente."""
    saida = []
    for p in lista[:2] if isinstance(lista, list) else ():
        if not isinstance(p, dict):
            continue
        nx, nz = int(numero(p.get("nx"), 0, 40)), int(numero(p.get("nz"), 0, 40))
        blocos = [{k: v for k, v in b.items() if k != "rotulo" and k != "cor"} for b in _blocos(p.get("blocos"), nx, nz, BLOCOS_DO_PARQUE)] if nx >= 2 and nz >= 2 else []
        if len(blocos) >= 3:
            saida.append({"nx": nx, "nz": nz, "blocos": blocos})
    return saida


#: O que se pode pedir dentro do brinquedão de blocos (QUER, blocos.js) e do parque (QUER_NO_PARQUE, parque.js).
PEDIDOS_DOS_BLOCOS = ("campo", "lojas", "muro", "ondas", "toboga", "escorregador", "piscina", "cama", "tunel", "redev", "maquinas")
PEDIDOS_DO_PARQUE = ("camas", "basquete", "inclinada", "queimada", "fosso", "rampa", "pulo", "escalada", "ninja", "wipeout", "cotonete", "equilibrio", "radical", "escorrega", "tirolesa", "paredao", "obstaculo", "tobespuma", "trapezio")
PEDIDOS_DO_MUNDO = tuple(k for k in BLOCOS_DO_MUNDO if k not in ("portal", "ponte", "tunelar"))
#: O que a pessoa diz quando nenhuma ideia ficou boa (QUEIXAS, pensar.js).
QUEIXAS = {
    "apertado": "Muito apertado", "vazio": "Sobrou espaço vazio", "maior": "Quero o brinquedo maior", "menor": "O brinquedo está grande demais", "mais_maquinas": "Quero mais máquinas", "menos_maquinas": "Máquinas demais",
    "pequenos": "Faltou para os pequenos", "lugar": "As coisas no lugar errado", "outras": "Quero outros brinquedos", "cores": "Não gostei das cores",
}


def area_da_sala(contorno):
    n = len(contorno)
    return abs(sum(contorno[i][0] * contorno[(i + 1) % n][1] - contorno[(i + 1) % n][0] * contorno[i][1] for i in range(n))) / 2


def limpar_licao(bruto):
    """O resumo de uma ideia para o gerador aprender com ela. None quando não há nada nela que ensine."""
    if not isinstance(bruto, dict):
        return None
    dic = lambda v, n: list(v.items())[:n] if isinstance(v, dict) else []  # noqa: E731
    s = {
        "areas": {k: round(numero(v, 0, 5000), 1) for k, v in dic(bruto.get("areas"), 20) if k in AREAS_DA_CASA or _chave(k)},
        "itens": {str(k)[:80]: int(numero(v, 0, 60)) for k, v in dic(bruto.get("itens"), 80) if numero(v, 0, 60) >= 1},
        "apoio": [k for k in (bruto.get("apoio") if isinstance(bruto.get("apoio"), list) else [])[:40] if isinstance(k, str) and k in APOIO],
        "ocupacao": round(numero(bruto.get("ocupacao"), 0, 100), 1),
        "tema": bruto.get("tema") if bruto.get("tema") in TEMAS else "",
        "conceito": texto(bruto.get("conceito"), 60), "principal": _chave(bruto.get("principal")) or "",
        "formato": _chave(bruto.get("formato")) or "",
        "motivos": [k for k in (bruto.get("motivos") if isinstance(bruto.get("motivos"), list) else [])[:12] if isinstance(k, str) and k in QUEIXAS],
    }
    if bruto.get("linha") in LINHAS:
        s["linha"] = bruto["linha"]
    parques = limpar_parques(bruto.get("parques"))
    if parques:  # onde a equipe gosta de cada atração do parque de trampolins
        s["parques"] = parques
    # "gostei das cores" e "gostei do faz de conta" também ensinam, mesmo sem brinquedo nenhum junto
    return s if s["areas"] or s["itens"] or s["apoio"] or s["tema"] else None


def licao_do_documento(doc):
    """A lição do projeto aprovado: o que havia nele, tirado do próprio documento."""
    areas, itens, apoio, chao = {}, {}, [], 0.0
    for o in doc["objetos"]:
        if o["tipo"] == "area":
            areas[o["area"]] = areas.get(o["area"], 0) + o["w"] * o["d"]
        elif o["tipo"] == "item":
            itens[str(o["ref"])] = itens.get(str(o["ref"]), 0) + 1
        elif o["tipo"] == "apoio":
            apoio.append(o["apoio"])
        if o["tipo"] != "peca" and not o.get("y"):
            chao += o["w"] * o["d"]
    if not areas and not itens:
        return None
    # só o chão das coisas: a faixa de uso entra na conta da tela, que é uns 15% maior
    return limpar_licao({"areas": areas, "itens": itens, "apoio": apoio, "ocupacao": min(80, chao / max(1, area_da_sala(doc["espaco"]["contorno"])) * 115), "tema": doc["tema"], "conceito": "", "principal": max(areas, key=areas.get) if areas else "",
                          "parques": [{"nx": o.get("nx"), "nz": o.get("nz"), "blocos": o.get("blocos")} for o in doc["objetos"] if o["tipo"] == "area" and o["area"] == "parque"]})


#: Os grupos do que tem numa opção guardada para o cliente, na ordem da página dele.
GRUPOS_DA_OPCAO = ("brinquedo", "maquina", "fazdeconta", "apoio")


def limpar_resumo_da_opcao(bruto, doc):
    """O que o cliente lê de uma opção (LEIA-ME-V10, 201). O nome das coisas vem da tela; a conta das medidas é daqui, do documento já conferido."""
    bruto = bruto if isinstance(bruto, dict) else {}
    itens = []
    for i in (bruto.get("itens") if isinstance(bruto.get("itens"), list) else [])[:40]:
        nome = texto(i.get("nome"), 80) if isinstance(i, dict) else ""
        if nome:
            itens.append({"qtd": max(1, int(numero(i.get("qtd"), 1, 200, 1))), "nome": nome, "medida": texto(i.get("medida"), 60), "grupo": i.get("grupo") if i.get("grupo") in GRUPOS_DA_OPCAO else "apoio"})
    contorno, objetos = doc["espaco"]["contorno"], doc["objetos"]
    # menor que 2 m² é um elemento solto (uma palmeira), não um brinquedo sob medida (o mesmo número em opcoes-papel.js)
    areas = [o for o in objetos if o["tipo"] == "area" and o["w"] * o["d"] >= 2]
    xs, zs = [p[0] for p in contorno], [p[1] for p in contorno]
    return {
        "linha": bruto.get("linha") if bruto.get("linha") in LINHAS else "",
        "brinca": [t for t in (texto(b, 40) for b in (bruto.get("brinca") if isinstance(bruto.get("brinca"), list) else [])[:16]) if t],
        "itens": itens, "cores": [c for c in (_cor(c) for c in (bruto.get("cores") if isinstance(bruto.get("cores"), list) else [])[:5]) if c],
        "uso": int(numero(bruto.get("uso"), 0, 100)), "tema": TEMAS[doc["tema"]],
        "largura": round(max(xs) - min(xs), 2), "comprimento": round(max(zs) - min(zs), 2), "area": round(area_da_sala(contorno), 1), "pe": doc["espaco"]["pe_direito"],
        "brinquedos": len(areas), "maquinas": sum(o["tipo"] == "item" for o in objetos),
        "brincar": round(sum(o["w"] * o["d"] for o in areas), 1),
    }


def limpar_documento(bruto):
    """O documento só com o que se conhece, dentro dos limites. Levanta DocumentoInvalido."""
    if not isinstance(bruto, dict):
        raise DocumentoInvalido("O projeto veio em formato inválido.")
    objetos, ids = [], set()
    for o in (bruto.get("objetos") or [])[:MAX_OBJETOS] if isinstance(bruto.get("objetos"), list) else ():
        limpo = _objeto(o)
        if limpo and limpo["id"] not in ids:
            ids.add(limpo["id"])
            objetos.append(limpo)
    doc = {"espaco": _espaco(bruto.get("espaco")), "objetos": objetos, "tema": bruto.get("tema") if bruto.get("tema") in TEMAS else "selva"}
    if bruto.get("programa") in PROGRAMAS:
        doc["programa"] = bruto["programa"]
    amb = bruto.get("ambiente")
    if isinstance(amb, dict):
        a = {}
        if isinstance(amb.get("paredes"), list):
            a["paredes"] = []
            for p in amb["paredes"][:60]:
                q = {}
                if isinstance(p, dict):
                    _cores(p, ("cor",), q)
                    if isinstance(p.get("mural"), str) and p["mural"] in MURAIS:
                        q["mural"] = p["mural"]
                    # o tamanho do desenho, quanto ele sobe na parede (m) e as tintas no lugar das do tema
                    for k, menor, maior in (("escala", 0.5, 2), ("sobe", -2, 2)):
                        if isinstance(p.get(k), (int, float)) and not isinstance(p[k], bool):
                            q[k] = numero(p[k], menor, maior, 1 if k == "escala" else 0)
                    tintas = [_cor(c) for c in p["cores"][:5] if _cor(c)] if isinstance(p.get("cores"), list) else []
                    if tintas:
                        q["cores"] = tintas
                    if isinstance(p.get("textura"), str) and p["textura"] in TEXTURAS:
                        q["textura"] = p["textura"]
                    if isinstance(p.get("foto"), int) and not isinstance(p["foto"], bool) and 0 < p["foto"] < 2**53:
                        q["foto"] = p["foto"]
                    adesivos = _adesivos(p.get("adesivos"), "parede")
                    if adesivos:
                        q["adesivos"] = adesivos
                a["paredes"].append(q)
        if isinstance(amb.get("piso"), dict):
            q = {}
            _cores(amb["piso"], ("cor", "cor2"), q)
            if isinstance(amb["piso"].get("ondas"), bool):
                q["ondas"] = amb["piso"]["ondas"]
            if amb["piso"].get("desenho") in DESENHOS_DO_PISO:
                q["desenho"] = amb["piso"]["desenho"]
            if amb["piso"].get("tipo") in ("vinilico", "porcelanato", "madeira", "borracha"):
                q["tipo"] = amb["piso"]["tipo"]
            adesivos = _adesivos(amb["piso"].get("adesivos"), "piso")
            if adesivos:
                q["adesivos"] = adesivos
            a["piso"] = q
        if amb.get("sanca") is False:
            a["sanca"] = False
        if isinstance(amb.get("rodape"), bool):
            a["rodape"] = amb["rodape"]
        _cores(amb, ("teto",), a)
        if amb.get("ceu") in (*CEUS, "liso"):  # "liso" desliga o céu que vem com o tema
            a["ceu"] = amb["ceu"]
        doc["ambiente"] = a
    ger = bruto.get("gerador")
    if isinstance(ger, dict):
        doc["gerador"] = limpar_gerador(ger)
    crit = bruto.get("criterios")
    if isinstance(crit, dict):
        doc["criterios"] = {k: numero(crit[k], *CRITERIOS[k], CRITERIOS[k][0]) for k in CRITERIOS if isinstance(crit.get(k), (int, float))}
    if len(json.dumps(doc)) > MAX_JSON:
        raise DocumentoInvalido("O projeto ficou grande demais para guardar. Junte peças soltas ou divida em dois projetos.")
    return doc


def resumo_do_documento(doc, bruto=None):
    """O que a lista mostra sem abrir o documento: a medida, a área, as quantidades e a nota da conferência."""
    contorno = doc["espaco"]["contorno"]
    xs, zs = [p[0] for p in contorno], [p[1] for p in contorno]
    area = area_da_sala(contorno)
    tipos = [o["tipo"] for o in doc["objetos"]]
    bruto = bruto if isinstance(bruto, dict) else {}
    return {
        "largura": round(max(xs) - min(xs), 2), "comprimento": round(max(zs) - min(zs), 2), "area": round(area, 1), "pe": doc["espaco"]["pe_direito"],
        "areas": tipos.count("area"), "maquinas": tipos.count("item") + tipos.count("criado"), "apoio": tipos.count("apoio"), "tema": TEMAS[doc["tema"]],
        "nota": int(numero(bruto.get("nota"), 0, 100)), "graves": int(numero(bruto.get("graves"), 0, 999)), "avisos": int(numero(bruto.get("avisos"), 0, 999)),
    }


# ======================================================================
# A RECEITA DE UM OBJETO NOVO (o formato: receitas.js)
# ======================================================================
FORMAS = ("caixa", "cilindro", "esfera", "cone", "anel", "capsula", "cunha", "tubo", "letreiro", "disco", "tela")
ACABAMENTOS = ("fosco", "brilho", "metal", "luz", "vidro", "espuma")
MAX_PARTES = 160


def _tres(v, a, b):
    v = v if isinstance(v, (list, tuple)) else ()
    return [numero(v[i] if i < len(v) else 0, a, b) for i in range(3)]


def limpar_receita(bruto):
    """A receita só com as formas conhecidas (a mesma conta do conferirReceita, no navegador). None se não sobrar nada."""
    if not isinstance(bruto, dict) or not isinstance(bruto.get("partes"), list):
        return None
    partes = []
    for q in bruto["partes"][:MAX_PARTES]:
        if not isinstance(q, dict) or q.get("f") not in FORMAS:
            continue
        p = {"f": q["f"], "p": _tres(q.get("p"), -15, 15), "t": [numero(v, 0, 360, 0.1) for v in (q.get("t") or [])[:4]] if isinstance(q.get("t"), (list, tuple)) else [], "cor": _cor(q.get("cor")) or "#94a3b8"}
        r = _tres(q.get("r"), -360, 360)
        if any(r):
            p["r"] = r
        if q.get("acab") in ACABAMENTOS:
            p["acab"] = q["acab"]
        if texto(q.get("nome"), 60):
            p["nome"] = texto(q["nome"], 60)
        if q["f"] == "letreiro":
            p["texto"] = texto(q.get("texto"), 24)
        if q["f"] == "tubo":
            p["pontos"] = [_tres(v, -15, 15) for v in (q.get("pontos") or [])[:24] if isinstance(v, (list, tuple))]
            if len(p["pontos"]) < 2:
                continue
        rep = q.get("rep")
        if isinstance(rep, dict) and numero(rep.get("n"), 0, 24) > 1:
            n = int(numero(rep["n"], 2, 24, 2))
            if rep.get("giro") in ("x", "y", "z"):
                p["rep"] = {"n": n, "giro": rep["giro"]}
                if isinstance(rep.get("em"), (list, tuple)):
                    p["rep"]["em"] = _tres(rep["em"], -15, 15)
            elif isinstance(rep.get("passo"), (list, tuple)):
                p["rep"] = {"n": n, "passo": _tres(rep["passo"], -5, 5)}
        partes.append(p)
    if not partes:
        return None
    return {"nome": texto(bruto.get("nome"), 80) or "Objeto", "w": numero(bruto.get("w"), 0.1, 15, 1), "h": numero(bruto.get("h"), 0.05, 12, 1), "d": numero(bruto.get("d"), 0.1, 15, 1),
            "frente": numero(bruto.get("frente"), 0, 6, 1), "partes": partes}
