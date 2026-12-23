"""O repertório da Arquiteta: os formatos de espaço que ela aprendeu estudando as referências do dono.

Cada formato é DADO PURO: uma composição que se conta numa frase, com as peças que
a fábrica sabe desenhar (blocos do mundo, do brinquedão e do parque), o PERCURSO que a
criança faz de uma para a outra sem se perder (nada fica solto), a cor, o céu, o que
combina de máquina e de apoio, a sala em que funciona e o porquê. Nada de marca,
personagem ou nome de parque: a referência ensina proporção, cor e lugar; o desenho é
nosso.

A mesma lista serve a quem pensa: vai no catálogo da tela (`catalogo.repertorio`,
repertorio.js e pensar.js) e, resumida, nas instruções da inteligência artificial
(ia.py). As três LINHAS são o sorteio: cada rodada traz uma ideia de cada.

O que a equipe ensina com uma imagem nova vira formato também: a leitura da imagem
guarda `formato`, já limpo por `limpar_formato`, e `aprendidos` junta à lista da casa.
"""

from __future__ import annotations

from . import regras

LINHAS = {
    "moderno": "Moderno: formas novas (cúpula, cápsula, nave, tubo, pistas) num mar de bolinhas, com teto de céu",
    "padrao": "Padrão da casa: o brinquedão da fábrica em blocos, vila, linha, torres ou trampolins, bem resolvido",
    "tematico": "Temático: uma história do começo ao fim, com peças que contam a história e as máquinas a favor dela",
}
#: A quem o formato serve: o tipo de pedido (tem brinquedo grande, só máquina, só bebê, trampolim, esporte).
PARA = ("familia", "arcade", "baby", "pulo", "esporte")
#: As famílias de máquina do site (o `desenho` do catálogo) que dão o clima.
MAQUINAS = ("simulador", "hockey", "basquete", "boliche", "pebolim", "fliperama", "pinball", "tiro", "montaria", "carrossel")
#: Onde a fachada pode ir (peles.js).
COM_PELE = ("blocos", "vila", "linha", "brinquedao")

#: O que se repetiu nas referências, seja qual for a cor: vale para todo formato.
COMPOSICAO = (
    "Nada solto: o que é alto se liga ao vizinho lá em cima (ponte, túnel ou encostado) e o caminho sempre tem subida e descida.",
    "Nada parado: cada peça tem nome próprio e uma função que se vê acontecer.",
    "O alto encosta no fundo e o baixo fica na frente: quem entra vê tudo de uma vez.",
    "A peça principal fica na diagonal da entrada, nunca atrás de máquina alta.",
    "As descidas viram para o meio das bolinhas; escada e subida ficam nas beiras.",
    "Recepção, guarda-sapatos e os pequenos perto da porta; o que faz barulho, longe deles.",
    "Pais sentados com vista para tudo; o que gira ou acende fica no meio do piso livre.",
    "Três ou quatro cores, repetidas no piso, na parede e nas bolinhas; pilar vestido vira cenário.",
)


def _f(chave, nome, linha, tema, m2, porque, regras_, **mais):
    return {
        "chave": chave, "nome": nome, "linha": linha, "tema": tema, "ceu": "", "base": "", "m2": list(m2), "lado": 4.0, "pe": 2.6, "pe_max": 0, "para": ["familia"],
        "principal": "", "pesos": {}, "mundo": [], "feitios": {}, "blocos": [], "parque": [], "lojas": [], "soltos": [], "pele": {}, "esporte": "",
        "maquinas": [], "faz": [], "apoio": [], "regras": list(regras_), "porque": porque, "percurso": "", "conta": [], **mais,
    }


FORMATOS = [
    # ------------------------------------------------------------------ MODERNO: o mundo de bolinhas manda
    _f("cidade_das_luzes", "Cidade das luzes", "moderno", "minicidade", (62, 300), "Uma cidadezinha à noite dentro das bolinhas: a torre do relógio no fundo chama, e a pista larga desce no meio de todo mundo.",
       ("A torre do relógio no fundo, fora do centro.", "A pista larga de um lado e o tubo listrado do outro, os dois virados para o mar.", "Parede vermelha só atrás do alto."), ceu="estrelas", lado=6.0,
       principal="mundo", pesos={"mundo": 58, "eletronicos": 14}, mundo=["cupula", "pistas", "tubo", "trem", "bicho", "doce"], feitios={"trem": "bonde", "cupula": "relogio", "pistas": "reto", "tubo": "listras", "doce": "listras", "portal": "luzes"}, maquinas=["carrossel", "montaria"], faz=["sorveteria"],
       percurso="Entra pelo portal de lâmpadas, passa na casa do relógio, sobe a escada das pistas, atravessa lá em cima até o tubo listrado e cai de novo no mar.", conta=["cupula", "pistas"]),
    _f("tubo_na_noite", "O tubo que atravessa a noite", "moderno", "minicidade", (56, 240), "Um tubo preto e branco em S cruza a sala inteira: dá para ver quem desce de qualquer lugar.",
       ("O tubo é a peça mais comprida e fica na diagonal.", "Colunas listradas repetem o desenho do tubo.", "A cúpula de olhos fica baixa, na frente."), ceu="estrelas", lado=6.0,
       principal="mundo", pesos={"mundo": 60, "eletronicos": 14}, mundo=["tubo", "capsula", "cupula", "doce", "chafariz"], feitios={"tubo": "listras", "capsula": "janelas", "cupula": "bicho", "doce": "listras", "portal": "arcos"}, maquinas=["fliperama", "basquete"],
       percurso="Sobe pela cápsula, atravessa até a boca do tubo, desce em S no escuro e sai no mar, ao lado do chafariz.", conta=["tubo"]),
    _f("estacao_da_nave", "Estação da nave", "moderno", "galaxia", (96, 480), "A nave pousada no fundo, o robô de sentinela e um chafariz de bolinhas no meio: cada canto tem uma missão.",
       ("A nave no fundo, na diagonal da entrada.", "Chafariz e telão no centro do mar, para juntar turma.", "As máquinas de pilotar na parede que olha para a nave."), ceu="estrelas", lado=7.5, pe=2.9,
       principal="mundo", pesos={"mundo": 56, "eletronicos": 18}, mundo=["nave", "robo", "capsula", "pistas", "chafariz", "telao"], feitios={"capsula": "coroa", "portal": "luzes"}, maquinas=["simulador", "tiro"],
       percurso="Sobe por dentro do robô, atravessa a ponte, chega na nave que gira e chove bolinhas, segue até a cápsula e desce nas pistas, direto no mar.", conta=["nave", "robo", "chafariz"]),
    _f("robo_e_vulcao", "Robô gigante e vulcão de faixas", "moderno", "galaxia", (260, 1800), "Dois gigantes, um em cada ponta: passa por baixo do robô, atravessa o mar e escala o vulcão.",
       ("Um gigante no fundo e o outro do lado oposto, com o mar no meio.", "Campo e camas na frente, baixos, para não tapar.", "Mesas dos pais entre os dois."), ceu="estrelas", lado=13.0, pe=3.2,
       para=["familia", "pulo"], principal="mundo", pesos={"mundo": 46, "parque": 24, "eletronicos": 16}, mundo=["vulcao", "robo", "capsula", "pistas", "petala", "chafariz"], feitios={"vulcao": "faixas", "portal": "luzes"}, parque=["camas", "basquete"], maquinas=["simulador", "basquete"], apoio=["mesa", "mesa"],
       percurso="Sobe pelo robô, atravessa até a cápsula, desce nas pistas, cruza o mar e escala o vulcão pelas agarras; a descida dele devolve no começo.", conta=["vulcao", "robo"]),
    _f("arena_turbo", "Arena turbo", "moderno", "turbo", (210, 1600), "Salto de um lado, pista do outro: quem sai da cama elástica cai no mar de bolinhas.",
       ("As camas numa ponta e o mar na outra, com passagem larga no meio.", "As cápsulas altas fazem a diagonal entre os dois.", "Cubos, lojas e mesas, tudo baixo, na frente."), ceu="nuvens", lado=11.0, pe=3.2, para=["familia", "pulo"],
       principal="mundo", pesos={"mundo": 36, "parque": 36, "eletronicos": 12}, mundo=["pistas", "capsula", "chafariz", "bolao"], feitios={"pistas": "ondas", "capsula": "xadrez", "bolao": "pontas"}, parque=["camas", "basquete", "pulo", "ninja"], maquinas=["basquete", "hockey"],
       percurso="Salta nas camas, entra no mar pelo portal, sobe na cápsula, atravessa para as pistas e desce de volta, na direção das camas.", conta=["pistas", "parque"]),
    _f("jardim_macaron", "Jardim macaron", "moderno", "macaron", (46, 220), "Tudo redondo e cor de doce claro: o guarda-sol aceso faz teto para as bolinhas e a foto sai sozinha.",
       ("O guarda-sol gigante por cima do mar, perto do meio.", "A cúpula de um lado, o tubo de bolinhas do outro.", "Colunas doces marcam a borda."), ceu="nuvens", lado=5.8,
       principal="mundo", pesos={"mundo": 58, "eletronicos": 12}, mundo=["tubo", "cupula", "sombra", "doce", "bolao"], feitios={"cupula": "babado", "tubo": "bolinhas", "sombra": "coracao", "doce": "bolinhas", "portal": "arcos"}, maquinas=["carrossel", "montaria"], faz=["sorveteria"],
       percurso="Passa pela casinha, sobe a escada do tubo de bolinhas, desce em S e cai debaixo do guarda-sol aceso.", conta=["sombra"]),
    _f("clareira_dos_ursos", "Clareira dos ursos", "moderno", "macaron", (36, 130), "O portal em forma de urso é a porta das bolinhas: a criança pequena entra sozinha e não quer sair.",
       ("O portal de urso na frente, virado para quem chega.", "Bolões soltos no meio, nada alto na borda.", "Uma cápsula só, no fundo."), ceu="nuvens", lado=5.6, para=["familia", "baby"],
       principal="mundo", pesos={"mundo": 60, "baby": 14, "eletronicos": 10}, mundo=["cupula", "bolao", "chafariz", "sombra", "bicho"], feitios={"portal": "urso", "cupula": "cogumelo", "bolao": "orelhas", "sombra": "nuvem"}, maquinas=["montaria"], faz=["pufes"],
       percurso="Entra pela boca do urso, atravessa as bolinhas rolando os bolões, para no chafariz e se esconde na casa de cogumelo.", conta=["portal"]),
    _f("praca_das_pistas", "Praça das pistas", "moderno", "menta", (50, 260), "Um escorregador largo de várias pistas: os irmãos descem lado a lado e caem juntos nas bolinhas.",
       ("As pistas no fundo, ocupando quase toda a largura do mar.", "Camas em pétala de um lado, telão do outro.", "O carrossel no piso livre, na frente."), ceu="nuvens", lado=6.0,
       para=["familia", "pulo"], principal="mundo", pesos={"mundo": 56, "eletronicos": 14}, mundo=["pistas", "capsula", "petala", "telao", "cordas", "bolao"], feitios={"cordas": "bolinhas", "pistas": "ondas", "capsula": "janelas", "bolao": "pontas", "portal": "arcos"}, maquinas=["carrossel", "basquete"],
       percurso="Sobe pela cápsula, passa para o alto das pistas, desce lado a lado, pula nas camas em pétala e vai acertar o telão.", conta=["pistas"]),
    _f("laboratorio_de_bolinhas", "Laboratório de bolinhas", "moderno", "laboratorio", (60, 320), "Cabine branca no alto e um tubo até as bolinhas: um laboratório limpo onde a experiência é escorregar.",
       ("A cabine e o tubo formam uma linha só, no fundo.", "Branco no que é grande; laranja e amarelo só no que se toca.", "Serve sala comprida: a linha acompanha a parede."), lado=5.8,
       principal="mundo", pesos={"mundo": 58, "eletronicos": 14}, mundo=["tubo", "capsula", "pistas", "giro", "chafariz"], feitios={"capsula": "janelas", "tubo": "liso", "pistas": "reto", "portal": "luzes"}, maquinas=["simulador", "carrossel"],
       percurso="Sobe na cabine branca, atravessa lá em cima, escolhe o tubo ou as pistas e volta pelo túnel de luz.", conta=["capsula", "tubo"]),
    _f("torres_faisca", "Torres faísca", "moderno", "faisca", (70, 420), "Duas torres ligadas lá no alto: atravessar de uma para a outra é o desafio que todo mundo quer.",
       ("As duas torres no fundo, na mesma linha, com a travessia entre elas.", "O tubo desce para o meio do mar.", "Preto em pouca coisa; amarelo no caminho."), ceu="estrelas", lado=6.4, pe=2.9,
       para=["familia", "pulo"], principal="mundo", pesos={"mundo": 58, "eletronicos": 18}, mundo=["nave", "capsula", "tambor", "teia", "bolao"], feitios={"tambor": "listrado", "capsula": "xadrez", "tubo": "liso", "teia": "doces", "bolao": "pontas", "portal": "luzes"}, maquinas=["fliperama", "simulador", "tiro"],
       percurso="Sobe na torre xadrez, atravessa no alto até a segunda torre, que gira e chove bolinhas, chega ao tambor, desce girando pelo tubo e volta andando na teia.", conta=["capsula", "nave"]),
    _f("galeria_pop", "Galeria pop", "moderno", "pop", (80, 420), "Cor chapada, bolinha e zigue-zague: cada peça parece um quadro onde se brinca.",
       ("As pistas de três cores no fundo-esquerda, a torre redonda ao lado.", "O carrossel entre o mar e a entrada.", "Baby e lojinhas de um lado só."), ceu="nuvens", lado=6.6,
       principal="mundo", pesos={"mundo": 48, "baby": 12, "eletronicos": 16}, mundo=["pistas", "capsula", "telao", "sombra", "bolao"], feitios={"pistas": "ondas", "capsula": "coroa", "sombra": "nuvem", "bolao": "pontas", "portal": "arcos"}, maquinas=["carrossel", "fliperama"], faz=["sorveteria", "salao"],
       percurso="Sobe na torre redonda, atravessa para as pistas coloridas, desce, rola o bolão e mira no telão."),
    _f("muro_do_som", "Muro do som", "moderno", "pop", (90, 420), "A fachada parece uma caixa de som gigante e as pistas saem dela: a brincadeira começa no volume máximo.",
       ("A fachada de som na parede do fundo.", "As pistas compridas descem da frente dela.", "Camas e telão do lado, na altura do olho."), ceu="estrelas", lado=7.0, pe=3.05,
       principal="mundo", pesos={"mundo": 40, "blocos": 26, "eletronicos": 16}, mundo=["pistas", "giro", "telao", "petala"], feitios={"pistas": "reto", "portal": "luzes"}, blocos=["toboga", "tunel", "ondas"], pele={"blocos": "som"}, maquinas=["fliperama", "basquete"], faz=["estudio"],
       percurso="Entra pelo túnel aceso, sobe a escada das pistas em frente à fachada, desce no ritmo da luz e vai pular nas pétalas.", conta=["blocos", "pistas"]),
    _f("motor_da_cidade", "O motor da cidade", "moderno", "faisca", (64, 300), "Engrenagens na fachada, arco no meio e o mar na frente: parece uma máquina gigante que faz criança voar.",
       ("A fachada de engrenagens entre duas torres, no fundo.", "O mar com a pista de um lado; a cama elástica do outro.", "Marinho e amarelo mandam; vermelho só no detalhe."), ceu="estrelas", lado=6.2, pe=3.05,
       principal="blocos", pesos={"blocos": 40, "mundo": 26, "eletronicos": 14}, blocos=["toboga", "tunel", "redev", "piscina", "cama"], pele={"blocos": "engrenagens"}, mundo=["pistas", "bolao", "doce"], feitios={"pistas": "reto", "doce": "listras", "portal": "luzes"}, maquinas=["simulador", "basquete"],
       percurso="Sobe por trás das engrenagens, passa pelo túnel e pela rede, desce no tobogã e atravessa para a pista do mar.", conta=["blocos", "mundo"]),
    _f("mar_de_parede_a_parede", "Mar de parede a parede", "moderno", "galaxia", (84, 170), "O fundo inteiro é bolinha: a sala parece maior e os pais veem todo mundo da mesa.",
       ("O mar toma a largura toda do fundo.", "O basquete eletrônico numa parede só, em fila.", "Mesinhas e caixa na frente, com vista livre."), ceu="estrelas", lado=8.0,
       principal="mundo", pesos={"mundo": 62, "eletronicos": 14}, mundo=["tambor", "capsula", "pistas", "telao", "chafariz"], feitios={"tambor": "cristal", "tubo": "liso", "pistas": "reto", "portal": "luzes"}, maquinas=["basquete", "hockey"], apoio=["mesa", "mesa"],
       percurso="Sobe pela cápsula, atravessa o fundo pelo alto, escolhe o tubo transparente ou as pistas e cai no mar, perto do telão."),
    _f("pista_da_boia", "Pista da boia", "moderno", "macaron", (150, 1000), "Desce sentado na boia e para nas bolinhas: a fila é parte da brincadeira.",
       ("A pista encostada na parede mais comprida.", "Bolões e chafariz no fim da descida.", "Carrossel no meio e café com areia na frente."), ceu="nuvens", lado=9.0, pe=3.0,
       principal="mundo", pesos={"mundo": 54, "eletronicos": 14}, mundo=["boia", "capsula", "pistas", "chafariz", "bolao", "areia"], feitios={"boia": "xadrez", "capsula": "xadrez", "bolao": "orelhas", "portal": "luzes"}, maquinas=["carrossel", "basquete"], apoio=["mesa", "mesa"],
       percurso="Pega a boia, sobe, desce sentado, freia nas bolinhas e volta pela cápsula até as pistas.", conta=["boia"]),
    _f("tunel_espiral", "O túnel que gira", "moderno", "macaron", (54, 260), "Uma boca redonda de luz engole e devolve: é a peça que toda criança atravessa dez vezes.",
       ("O túnel no meio do caminho, visto de frente.", "Pistas no fundo; camas com moldura à direita.", "Pilar da sala vestido de coluna doce."), ceu="nuvens", lado=6.0,
       principal="mundo", pesos={"mundo": 56, "eletronicos": 14}, mundo=["pistas", "giro", "capsula", "laser", "cupula", "telao", "doce"], feitios={"laser": "arcoiris", "pistas": "ondas", "cupula": "cogumelo", "doce": "bolinhas", "portal": "arcos"}, maquinas=["carrossel", "montaria"], faz=["mercadinho"],
       percurso="Entra na espiral de luz, sobe na cápsula, atravessa para as pistas, desce no mar, corre atrás dos anéis acesos e começa de novo.", conta=["giro"]),
    # sala pequena: formas soltas, sem o mar inteiro
    _f("cabine_na_lua", "Cabine na lua", "moderno", "galaxia", (14, 56), "Sala pequena pede uma coisa só, bem feita: a cabine redonda no alto vira o ponto de encontro.",
       ("A cabine no fundo, visível da porta.", "Um bolão e uma coluna, sem fechar a passagem."), ceu="estrelas", lado=3.2, pe=2.8,
       principal="", pesos={"eletronicos": 30}, soltos=[["capsula", "coroa"], ["bolao", "pontas"], ["doce", "listras"]], maquinas=["simulador", "tiro"], mundo=["capsula", "tubo", "bolao", "doce"],
       feitios={"capsula": "coroa", "tubo": "liso", "bolao": "pontas", "doce": "listras", "portal": "luzes"}, percurso="Sobe por dentro da cabine, espia a loja pelas janelas e desce de volta, com o bolão esperando embaixo.", conta=["capsula"]),
    _f("casinha_macaron", "Casinha macaron", "moderno", "macaron", (14, 60), "Uma casa redonda com porta do tamanho dela: entra, espia pela janela e chama os amigos.",
       ("A casa no canto do fundo, com a porta virada para a entrada.", "O bicho macio na frente, na altura dos pequenos."), ceu="nuvens", lado=3.2, para=["familia", "baby"],
       principal="", pesos={"eletronicos": 24}, soltos=[["cupula", "babado"], ["carrossel", "xicaras"], ["bicho", ""], ["bolao", "orelhas"]], maquinas=["montaria", "carrossel"], mundo=["cupula", "bicho", "bolao", "sombra"],
       feitios={"cupula": "babado", "bolao": "orelhas", "sombra": "nuvem", "portal": "urso"}, percurso="Entra pela porta redonda, espia pela janela, sai do outro lado e monta no bicho macio.", conta=["cupula"]),
    _f("tubo_compacto", "Tubo de bolso", "moderno", "turbo", (24, 64), "Um tobogã em S inteiro numa sala pequena: sobe por um lado, sai pelo outro.",
       ("O tubo na parede do fundo.", "Tudo o mais fica baixo."), ceu="nuvens", lado=4.2, pe=2.8,
       principal="", pesos={"eletronicos": 24}, soltos=[["tubo", "listras"], ["bolao", "pontas"]], maquinas=["basquete", "hockey"], mundo=["tubo", "bolao"],
       feitios={"tubo": "listras", "bolao": "pontas", "portal": "arcos"}, percurso="Sobe a escada, entra na cabine, desce em S e volta para a fila.", conta=["tubo"]),
    _f("arcade_de_luz", "Arcade de luz", "moderno", "faisca", (18, 900), "Entra-se por um túnel de luzes e as telas aparecem do outro lado: a loja vira passeio.",
       ("O túnel aceso perto da entrada, sem tapar a fila de máquinas.", "Máquinas em família: cada parede com a sua.", "Colunas acesas marcam as ilhas."), ceu="estrelas", lado=3.6, para=["arcade"],
       principal="", pesos={"eletronicos": 82}, soltos=[["giro", ""], ["laser", "laser"], ["doce", "listras"], ["bolao", "pontas"]], maquinas=["fliperama", "simulador"],
       percurso="Atravessa o túnel aceso, escolhe a parede de telas e volta pela ilha do meio.", conta=["giro"]),
    _f("nuvem_dos_bebes", "Nuvem dos bebês", "moderno", "macaron", (14, 160), "Tudo macio, claro e baixo, debaixo de uma nuvem acesa: engatinhar vira passeio.",
       ("A nuvem por cima do meio, os bichos em volta.", "Nada passa da altura dos olhos dos pais."), ceu="nuvens", base="macio", lado=3.4, pe=2.4, para=["baby"],
       principal="baby", pesos={"baby": 62}, soltos=[["bicho", ""], ["cupula", "babado"], ["carrossel", "bichinhos"], ["bolao", "orelhas"], ["sombra", "nuvem"]], faz=["painel_sensorial", "pufes"], apoio=["sofa"],
       percurso="Engatinha da casinha até o bicho, descansa debaixo da nuvem e toca o painel da parede.", conta=["sombra"]),
    _f("cha_da_tarde", "Chá da tarde", "moderno", "menta", (26, 170), "As xícaras rodam devagar em volta do bule e o resto da sala é macio: a primeira volta da vida, com a mãe do lado.",
       ("As xícaras no meio, à vista da porta.", "O macio encostado na parede, longe da passagem."), ceu="nuvens", base="macio", lado=4.2, pe=2.4, para=["baby"],
       principal="baby", pesos={"baby": 54}, soltos=[["carrossel", "xicaras"], ["cupula", "babado"], ["bolao", "orelhas"], ["bicho", ""]], faz=["mesinha", "pufes"], apoio=["sofa"],
       percurso="Entra na casinha, sobe na xícara, dá a volta no bule e desce no macio para descansar.", conta=["carrossel"]),
    _f("ninhos_no_alto", "Ninhos coloridos", "moderno", "pop", (24, 170), "Uma árvore de cadeirinhas em gota, bolas gigantes e cor chapada: cada um acha o seu ninho e se balança.",
       ("A árvore de ninhos no canto, com folga para o balanço.", "As bolas soltas no macio, como brinquedo de encaixar."), ceu="nuvens", base="macio", lado=4.0, pe=2.6, para=["baby"],
       principal="baby", pesos={"baby": 54}, soltos=[["casulos", "gota"], ["bolao", "orelhas"], ["cupula", "bicho"], ["bolao", "pontas"]], faz=["painel_sensorial", "pufes"], apoio=["banco"],
       percurso="Rola a bola pelo macio, espia dentro do bicho redondo e termina balançando no ninho.", conta=["casulos"]),
    _f("campo_e_mar", "Campo e mar", "moderno", "turbo", (130, 1200), "Gol de um lado, bolinha do outro: o time joga e o irmão pequeno mergulha.",
       ("O campo ao comprido, numa ponta.", "O mar com as pistas viradas para o campo.", "Banco dos pais no meio."), ceu="nuvens", lado=8.0, pe=3.0, para=["esporte"],
       principal="mundo", pesos={"campo": 40, "mundo": 30, "eletronicos": 14}, mundo=["pistas", "capsula", "bolao", "chafariz"], feitios={"pistas": "reto", "capsula": "xadrez", "portal": "arcos"}, esporte="futebol", maquinas=["basquete", "hockey", "pebolim"], apoio=["banco"],
       percurso="Joga, sai do campo pelo portal, sobe na cápsula, atravessa para as pistas e desce no mar, de frente para o jogo.", conta=["campo", "mundo"]),

    # ------------------------------------------------------------------ PADRÃO: o que a fábrica faz melhor (as chaves são as dos conceitos da casa em pensar.js)
    _f("suspenso", "O circuito passa por cima", "padrao", "preto", (34, 320), "As crianças atravessam lá no alto e as máquinas ficam embaixo: o mesmo metro quadrado trabalha duas vezes.",
       ("O circuito acompanha duas paredes.", "As máquinas embaixo, viradas para o corredor."), lado=5.0, pe=3.3,
       principal="blocos", pesos={"blocos": 40, "eletronicos": 40}, blocos=["maquinas", "tunel", "redev", "toboga"], maquinas=["fliperama", "simulador"],
       percurso="Sobe numa ponta, atravessa o túnel e a rede em V por cima das máquinas e desce no tobogã, do outro lado."),
    _f("estadio", "Estádio dentro do brinquedo", "padrao", "cidade", (60, 320), "Um campo com gol embaixo e as ondas por cima da torcida: futebol e aventura no mesmo brinquedo.",
       ("O campo na frente do brinquedo, aberto para a sala.", "As ondas em cima, para quem torce passar."), lado=6.0, pe=3.05, para=["familia", "esporte"],
       principal="blocos", pesos={"blocos": 52, "eletronicos": 20}, blocos=["campo", "ondas", "toboga", "tunel"], maquinas=["pebolim", "hockey", "basquete"],
       percurso="Sobe na torre, passa pelas ondas por cima da torcida, desce no tobogã e entra em campo."),
    _f("mergulho", "Do tobogã para as bolinhas", "padrao", "circo", (28, 280), "O percurso termina num tobogã que cai dentro da piscina de bolinhas: a fila anda sozinha.",
       ("A subida numa ponta e o tobogã na outra.", "A piscina na ponta que se vê da entrada."), lado=4.4,
       principal="blocos", pesos={"blocos": 48, "eletronicos": 22}, blocos=["piscina", "toboga", "tunel", "ondas", "redev"], maquinas=["montaria", "basquete"],
       percurso="Sobe de um lado, vence ondas, túnel e rede, e o tobogã devolve dentro da piscina de bolinhas."),
    _f("cidade", "Cidade das crianças", "padrao", "branco", (42, 300), "Uma rua de lojinhas: umas dentro do brinquedo, outras em frente, e quem brinca de comprar vê quem escala.",
       ("As lojinhas do brinquedo viradas para as de fora, com a rua no meio.",), lado=5.0, pe=3.05,
       principal="blocos", pesos={"blocos": 46, "eletronicos": 18}, blocos=["lojas", "ondas", "toboga"], lojas=["mercadinho", "salao", "oficina", "petshop"], faz=["mercadinho", "sorveteria", "petshop", "hospital"], maquinas=["montaria"],
       percurso="Compra no mercadinho, sobe pelas ondas, desce no tobogã e cai de novo na rua."),
    _f("rua_de_lojinhas", "Lojinhas embaixo, aventura em cima", "padrao", "moderno", (26, 220), "Os pequenos ficam no faz de conta do térreo e os maiores no andar de cima: um brinquedo para a família toda.",
       ("Encostado na parede mais comprida.", "O tobogã na ponta que se vê da porta."), lado=4.2, pe=2.9,
       principal="vila", pesos={"vila": 50, "eletronicos": 22}, lojas=["mercadinho", "petshop", "cozinha", "hospital"], maquinas=["montaria", "basquete"],
       percurso="Brinca nas lojas do térreo, sobe a rampa de ondas, atravessa o andar de cima e desce no tubo."),
    _f("linha_na_parede", "Tudo numa parede só", "padrao", "colorido", (26, 200), "Piscina, tobogã, rolos e cama elástica em linha: a sala comprida inteira vira percurso e o meio fica livre.",
       ("Na parede mais comprida, do canto até onde der.", "O corredor largo na frente."), lado=4.0,
       principal="linha", pesos={"linha": 48, "eletronicos": 24}, maquinas=["hockey", "basquete"],
       percurso="Começa na cama elástica, sobe a torre, passa pelos rolos e termina no tobogã, dentro das bolinhas."),
    _f("circuito_em_l", "Circuito que abraça o canto", "padrao", "circo", (64, 320), "O brinquedo vira a esquina da sala: dá a volta no alto e devolve no tobogã, na frente dos pais.",
       ("O canto do fundo dentro do L.", "Mesas ou máquinas no miolo do L."), lado=6.6, pe=3.05,
       principal="blocos", pesos={"blocos": 54, "eletronicos": 20}, blocos=["muro", "toboga", "redev", "tunel", "lojas"], maquinas=["simulador", "fliperama"],
       percurso="Sobe o muro de ondas, dobra a esquina lá em cima, passa pela rede e pelo túnel e desce no tobogã da frente."),
    _f("torres_no_fundo", "Torres no fundo", "padrao", "uva", (64, 700), "As torres altas se veem do corredor do shopping: é a placa da loja.",
       ("As torres na parede do fundo, viradas para a porta.", "Lojinhas de faz de conta aos pés delas."), lado=6.4,
       principal="brinquedao", pesos={"brinquedao": 50, "eletronicos": 24}, faz=["mercadinho", "sorveteria"], maquinas=["fliperama", "basquete"],
       percurso="Sobe de andar em andar, escolhe a torre e desce no escorregador virado para a porta."),
    _f("ilha_dos_pequenos", "Ilha dos pequenos", "padrao", "natural", (44, 420), "Cama elástica, cubos e um canto macio juntos: o adulto senta num lugar e enxerga os três.",
       ("Kids e baby lado a lado, perto da entrada.", "O brinquedo grande no fundo, sem atravessar."), lado=5.6,
       principal="linha", pesos={"linha": 34, "kids": 24, "baby": 18, "eletronicos": 12}, faz=["mercadinho", "cozinha", "mesinha"], apoio=["banco", "sofa"], maquinas=["montaria"],
       percurso="Pula na cama, mergulha nos cubos e engatinha até o canto macio, tudo à vista de um adulto só.", conta=["kids", "baby"]),
    _f("quadra", "Quadra em cima da cama", "padrao", "colorido", (48, 2600), "Cesta e queimada nas camas elásticas: jogo de time, que traz turma e faz torcida.",
       ("As camas no centro do piso elevado.", "A quadra na ponta que se vê da entrada."), lado=6.2, pe=3.2, para=["pulo"],
       principal="parque", pesos={"parque": 70, "eletronicos": 10}, parque=["camas", "basquete", "queimada", "inclinada", "cotonete"], maquinas=["basquete", "hockey"], apoio=["armario"],
       percurso="Aquece nas camas, acerta a cesta, entra na queimada e duela no cotonete."),
    _f("ninja", "A travessia ninja dá a volta", "padrao", "preto", (80, 2600), "Quem pula sobe, se pendura, se equilibra e volta: um circuito que não para, em volta das camas.",
       ("O circuito na borda e as camas no meio.",), lado=6.2, pe=3.2, para=["pulo"],
       principal="parque", pesos={"parque": 70, "eletronicos": 10}, parque=["camas", "ninja", "wipeout", "equilibrio", "escalada"], maquinas=["tiro", "simulador"], apoio=["armario"],
       percurso="Sobe a escalada, atravessa pendurado, desvia do braço que gira, se equilibra e volta para as camas."),
    _f("voo", "Do alto para a espuma", "padrao", "moderno", (90, 2600), "Tirolesa, plataforma e escorregador terminando no fosso de espuma: é o salto que todo mundo filma.",
       ("O fosso no fundo e a plataforma alta atrás dele.",), lado=6.2, pe=3.2, para=["pulo"],
       principal="parque", pesos={"parque": 70, "eletronicos": 10}, parque=["camas", "tirolesa", "pulo", "fosso", "escorrega"], maquinas=["basquete"], apoio=["armario"],
       percurso="Sobe na plataforma, voa na tirolesa, mergulha na espuma e volta pelo escorregador."),
    _f("jogo_e_circuito", "Jogo na frente, circuito atrás", "padrao", "cidade", (90, 900), "O campo com gols na frente e o brinquedo no fundo: quem espera a vez de jogar, escala.",
       ("O campo ao comprido, na frente.", "O brinquedo na parede do fundo."), lado=7.0, pe=3.0, para=["esporte"],
       principal="linha", pesos={"campo": 44, "linha": 24, "eletronicos": 16}, esporte="futebol", maquinas=["pebolim", "hockey", "basquete"], apoio=["banco"],
       percurso="Joga, sai, sobe no circuito do fundo e volta pelo tobogã na hora da próxima partida.", conta=["campo"]),
    _f("vilinha", "Vilinha dos pequenos", "padrao", "natural", (14, 160), "Cozinha, mercadinho e sorveteria na altura deles, abertos para a área macia: engatinham de uma casa para a outra.",
       ("As casinhas em volta do macio, com a frente para ele.",), lado=3.4, pe=2.4, para=["baby"],
       principal="baby", pesos={"baby": 64}, faz=["cozinha", "mercadinho", "sorveteria", "painel_sensorial"], apoio=["sofa", "banco"],
       percurso="Cozinha, faz compra, toma sorvete e volta engatinhando pelo macio."),
    _f("macio_no_meio", "Macio no meio, pais em volta", "padrao", "branco", (14, 170), "O tapete macio é o centro da sala, e todo adulto senta de frente para ele: ninguém precisa levantar para enxergar.",
       ("O macio no meio, com passagem em toda a volta.", "Sofá e banco nas paredes, virados para dentro."), base="macio", lado=3.4, pe=2.4, para=["baby"],
       principal="baby", pesos={"baby": 66}, soltos=[["bolao", "orelhas"], ["bicho", ""]], faz=["pufes", "painel_sensorial"], apoio=["sofa", "banco"],
       percurso="Engatinha pelo macio, abraça o bolão, toca o painel da parede e volta para o colo."),
    _f("primeira_feirinha", "Primeira feirinha", "padrao", "colorido", (18, 170), "Uma banquinha de cada lado do macio: um vende, o outro compra, e a mesinha é a cozinha.",
       ("As banquinhas de frente uma para a outra.", "O macio entre elas."), base="macio", lado=3.6, pe=2.4, para=["baby"],
       principal="baby", pesos={"baby": 58}, faz=["mercadinho", "sorveteria", "mesinha", "petshop"], apoio=["banco"],
       percurso="Compra no mercadinho, atravessa o macio, serve na mesinha e leva o bichinho para o banho."),

    # ------------------------------------------------------------------ TEMÁTICO: uma história do começo ao fim
    _f("ilha_do_vulcao", "A ilha do vulcão", "tematico", "vulcao", (84, 900), "O barco chega na praia, a trilha passa pelas palmeiras e o fim é o topo do vulcão: a aventura tem começo, meio e fim.",
       ("O vulcão no fundo, a praia na frente.", "A teia nas palmeiras liga um ao outro.", "O barco do lado da entrada: é por ele que a história começa."), ceu="nuvens", lado=7.0, pe=2.9,
       principal="mundo", pesos={"mundo": 60, "eletronicos": 12}, mundo=["vulcao", "barco", "areia", "teia", "doce"], feitios={"vulcao": "lava", "teia": "palmeiras", "doce": "palmeira", "portal": "arcos"}, soltos=[["doce", "palmeira"]], maquinas=["montaria", "tiro"], faz=["sorveteria"],
       percurso="Desembarca na praia, sobe nas palmeiras, atravessa a teia por cima do mar, escala o vulcão aceso e desce escorregando até o barco.", conta=["vulcao", "barco", "areia"]),
    _f("porto_do_tesouro", "Porto do tesouro", "tematico", "praia", (52, 300), "O barco está no porto, a areia esconde o tesouro e o convés é escorregador: todo mundo vira marujo.",
       ("O barco na diagonal da entrada.", "A praia de areia na frente, seca, separada das bolinhas.", "Palmeiras marcam a borda."), ceu="nuvens", lado=6.0, pe=2.8,
       principal="mundo", pesos={"mundo": 58, "eletronicos": 12}, mundo=["barco", "areia", "pistas", "doce", "bicho"], feitios={"doce": "palmeira", "pistas": "ondas", "portal": "arcos"}, soltos=[["doce", "palmeira"]], maquinas=["tiro", "montaria"], faz=["sorveteria", "mercadinho"],
       percurso="Sobe a escada do barco, comanda o convés, desce pela popa no mar, corre para a praia e cava o tesouro na areia.", conta=["barco", "areia"]),
    _f("fundo_do_mar", "Fundo do mar", "tematico", "mar", (60, 700), "As bolinhas são a água, o tubo é a correnteza e o brinquedo é o recife: mergulha e sai do outro lado.",
       ("O recife (brinquedo com fachada de mar) na parede do fundo.", "O mar na frente dele, com o tubo entrando.", "Azul em cima, areia embaixo."), ceu="nuvens", lado=6.4,
       principal="mundo", pesos={"mundo": 40, "linha": 26, "eletronicos": 12}, mundo=["tubo", "barco", "giro", "bicho", "chafariz"], feitios={"tubo": "listras", "portal": "arcos"}, pele={"linha": "oceano", "blocos": "oceano", "vila": "oceano"}, maquinas=["montaria", "basquete"], faz=["pufes"],
       percurso="Entra pelo recife, nada nas bolinhas, passa pelo túnel, sobe no navio naufragado e volta pela correnteza do tubo.", conta=["tubo"]),
    _f("missao_lunar", "Missão lunar", "tematico", "espaco", (76, 900), "Treina nos simuladores, embarca na nave, faz chover bolinhas e volta pela cápsula: cada brinquedo é uma etapa da missão.",
       ("Os simuladores perto da entrada: é a base.", "A nave no fundo; o robô guarda o caminho.", "Teto de estrelas e luz só nas peças."), ceu="estrelas", lado=6.8, pe=2.9,
       principal="mundo", pesos={"mundo": 52, "eletronicos": 20}, mundo=["nave", "robo", "capsula", "pistas", "giro", "laser", "chafariz"], feitios={"laser": "estrelado", "capsula": "janelas", "portal": "luzes"}, maquinas=["simulador", "tiro"], faz=["foguete"],
       percurso="Treina no simulador, sobe pelo robô, atravessa a ponte, liga a chuva de bolinhas da nave, passa pelo túnel das estrelas e volta pela cápsula, escorregando.", conta=["nave", "capsula"]),
    _f("grande_circo", "O grande circo", "tematico", "circo", (50, 360), "A lona é a fachada, o picadeiro é o meio da sala e quem se apresenta é a criança.",
       ("A lona no fundo, de frente para a porta.", "O carrossel no picadeiro.", "Bichos macios e bolões como números do circo."), ceu="estrelas", lado=5.6, pe=3.05,
       principal="blocos", pesos={"blocos": 46, "eletronicos": 18}, blocos=["toboga", "piscina", "ondas", "redev"], pele={"blocos": "circo", "vila": "circo", "linha": "circo"}, soltos=[["carrossel", "lona"], ["cupula", "babado"], ["bicho", ""], ["bolao", "pontas"], ["doce", "listras"]], maquinas=["carrossel", "montaria", "boliche"], faz=["sorveteria"],
       percurso="Entra na lona, sobe nas ondas, desce no tobogã para as bolinhas e vai ao picadeiro rolar o bolão.", conta=["blocos"]),
    _f("fazenda_da_abobora", "A fazenda da abóbora gigante", "tematico", "natural", (72, 420), "Uma abóbora do tamanho de uma casa no meio da fazenda: escala por fora, escorrega e vai cuidar dos bichos.",
       ("A abóbora é o centro de tudo.", "Bichos e feirinha em volta, baixos.", "Montarias perto da cerca."), ceu="nuvens", lado=7.0, pe=2.9,
       principal="mundo", pesos={"mundo": 54, "eletronicos": 14}, mundo=["vulcao", "bicho", "cupula", "areia", "sombra"], feitios={"vulcao": "gomos", "cupula": "cogumelo", "sombra": "cogumelo", "portal": "arcos"}, maquinas=["montaria", "carrossel"], faz=["petshop", "mercadinho"],
       percurso="Escala a abóbora pelos gomos, desce escorregando, passa na casinha de cogumelo e vai montar na lagarta.", conta=["vulcao"]),
    _f("reino_do_castelo", "O reino do castelo", "tematico", "uva", (44, 360), "O castelo no fundo, o banquete na cozinha e a travessia no alto: cada um escolhe quem quer ser.",
       ("O castelo encostado no fundo, com o portão virado para a entrada.", "A vila do reino (lojinhas) aos pés dele.", "Uma torre solta do lado oposto."), ceu="nuvens", lado=5.4, pe=3.05,
       principal="blocos", pesos={"blocos": 50, "eletronicos": 14}, blocos=["toboga", "redev", "tunel", "lojas"], pele={"blocos": "castelo", "vila": "castelo", "linha": "castelo", "brinquedao": "castelo"}, soltos=[["capsula", "coroa"], ["bicho", ""]], maquinas=["montaria", "carrossel"], faz=["cozinha", "salao"],
       percurso="Entra pelo portão, sobe as muralhas, atravessa a rede no alto, desce no tobogã e janta na cozinha do reino.", conta=["blocos"]),
    _f("rede_nas_palmeiras", "Rede nas palmeiras", "tematico", "selva", (64, 800), "A trilha é uma rede esticada entre as palmeiras, por cima do rio de bolinhas: ninguém pisa no chão.",
       ("O rio no meio, as palmeiras nas pontas da rede.", "Torres com tubo no fundo.", "Verde na borda, azul no centro."), ceu="nuvens", lado=6.4, pe=2.9,
       principal="mundo", pesos={"mundo": 58, "eletronicos": 12}, mundo=["pistas", "teia", "tubo", "doce", "bicho"], feitios={"pistas": "ondas", "teia": "palmeiras", "tubo": "listras", "doce": "palmeira", "portal": "arcos"}, soltos=[["doce", "palmeira"]], maquinas=["tiro", "montaria"], faz=["pufes"],
       percurso="Sobe a torre, anda na rede entre as palmeiras por cima do rio e escolhe: pistas ou tubo para voltar à água.", conta=["teia"]),
    _f("fabrica_de_doces", "A fábrica de doces", "tematico", "doces", (46, 300), "Entra pela casa de bolo, sobe na teia de bala e sai pelo tubo de confeito, direto no mar cor-de-rosa.",
       ("A casa redonda de um lado, o tubo do outro.", "Doces pendurados por cima das bolinhas.", "A sorveteria na saída."), ceu="nuvens", lado=5.8,
       principal="mundo", pesos={"mundo": 56, "eletronicos": 12}, mundo=["tubo", "cupula", "teia", "carrossel", "doce", "sombra"], feitios={"carrossel": "xicaras", "cupula": "cogumelo", "tubo": "bolinhas", "teia": "doces", "doce": "listras", "sombra": "coracao", "portal": "arcos"}, maquinas=["carrossel", "montaria"], faz=["sorveteria", "cozinha"],
       percurso="Entra na casa de bolo, sobe na teia de bala, passa pelo tubo de confeito, roda na xícara e sai na sorveteria.", conta=["cupula", "teia", "tubo"]),
    _f("castelo_da_rainha", "O castelo da rainha", "tematico", "macaron", (58, 420), "Um castelo redondo no meio das bolinhas: sobe por dentro, acena da janela para os súditos e sai escorregando pelo portão.",
       ("O castelo no fundo, com o arco virado para a entrada.", "O trenzinho e o carrossel são a festa do reino, na frente dele.", "Tudo o mais fica mais baixo que o castelo."), ceu="nuvens", lado=6.4, pe=3.0,
       principal="mundo", pesos={"mundo": 56, "eletronicos": 12}, mundo=["castelo", "carrossel", "trem", "sombra", "doce"], feitios={"castelo": "torreoes", "carrossel": "lona", "trem": "maria", "sombra": "coracao", "doce": "listras", "portal": "arcos"}, maquinas=["carrossel", "montaria"], faz=["cozinha", "salao"], apoio=["banco"],
       percurso="Entra pelo portão, passa por dentro do trenzinho, sobe o castelo, acena da janela, desce escorregando pelo arco e dá uma volta no carrossel.", conta=["castelo"]),
    _f("jardim_dos_cogumelos", "Jardim dos cogumelos", "tematico", "natural", (24, 130), "A criança do tamanho de uma formiga: cogumelo vira teto, lagarta vira banco e a areia é o quintal.",
       ("O cogumelo grande cobre o meio.", "A areia num canto só, longe das bolinhas.", "A lagarta na frente."), ceu="nuvens", lado=4.4, para=["familia", "baby"],
       principal="", pesos={"eletronicos": 14, "baby": 24}, soltos=[["cupula", "cogumelo"], ["bicho", ""], ["areia", ""], ["sombra", "cogumelo"]], maquinas=["montaria"], faz=["pufes", "mesinha"], mundo=["cupula", "areia", "casulos", "carrossel", "bicho", "sombra", "bolao"],
       feitios={"casulos": "casulo", "carrossel": "bichinhos", "cupula": "cogumelo", "sombra": "cogumelo", "portal": "arcos"}, percurso="Passa por baixo do cogumelo, monta na lagarta, se balança nos casulos, dá a volta no carrossel dos bichinhos e termina cavando na areia.", conta=["cupula", "bicho"]),
    _f("cidade_do_faz_de_conta", "A cidade do faz de conta", "tematico", "cidade", (48, 320), "Tem trânsito, mercado, oficina e hospital: a tarde inteira cabe numa rua.",
       ("A rua no meio, lojas dos dois lados.", "Os carros (simuladores) no começo da rua.", "O carrossel na praça."), ceu="nuvens", lado=5.4, pe=2.9,
       principal="vila", pesos={"vila": 44, "eletronicos": 22}, lojas=["mercadinho", "oficina", "hospital", "petshop", "pizzaria"], faz=["mercadinho", "oficina", "hospital", "sorveteria"], maquinas=["simulador", "carrossel", "montaria"],
       percurso="Estaciona o carro, faz a compra, leva o bicho no veterinário, sobe no andar de cima e desce no tubo.", conta=["vila"]),
    _f("oficina_dos_robos", "Oficina dos robôs", "tematico", "turbo", (56, 700), "O robô está em conserto e quem sabe consertar é a criança: passa por dentro dele, testa a pista e liga as luzes.",
       ("O robô é a porta do mar.", "A oficina de verdade (faz de conta) ao lado dele.", "Engrenagens na fachada do fundo."), ceu="", lado=6.0, pe=3.05,
       principal="mundo", pesos={"mundo": 42, "blocos": 24, "eletronicos": 16}, mundo=["robo", "pistas", "capsula", "giro", "telao"], feitios={"pistas": "reto", "portal": "luzes"}, blocos=["toboga", "tunel", "redev"], pele={"blocos": "robo", "linha": "engrenagens", "vila": "engrenagens"}, maquinas=["simulador", "basquete"], faz=["oficina", "foguete"],
       percurso="Passa por baixo do robô, sobe por dentro dele, atravessa até a pista de teste, desce e vai acender o telão.", conta=["robo"]),
    _f("dia_de_final", "Dia de final", "tematico", "cidade", (90, 900), "Aquecimento na cama, jogo no campo e disputa na mesa: a sala inteira é um campeonato.",
       ("O campo no centro, a torcida em volta.", "Pebolim, air game e basquete em fila, na beira do campo."), lado=7.0, pe=3.0, para=["esporte"],
       principal="blocos", pesos={"campo": 42, "blocos": 24, "eletronicos": 20}, blocos=["cama", "ondas", "toboga"], esporte="futebol", maquinas=["pebolim", "hockey", "basquete", "boliche"], apoio=["banco"],
       percurso="Aquece na cama, joga no campo, sobe na arquibancada de ondas e desempata no pebolim.", conta=["campo"]),
    _f("saltos_na_lua", "Saltos na lua", "tematico", "espaco", (100, 2600), "Na lua se pula mais alto: as camas são as crateras e a cápsula é a volta para casa.",
       ("As camas no centro, a cápsula na diagonal da entrada.", "Teto de estrelas, luz roxa no piso."), ceu="estrelas", lado=7.4, pe=3.2, para=["pulo"],
       principal="parque", pesos={"parque": 62, "eletronicos": 14}, parque=["camas", "pulo", "fosso", "ninja", "tirolesa"], soltos=[["capsula", "coroa"], ["robo", ""], ["bolao", "pontas"]], maquinas=["simulador", "tiro"], apoio=["armario"],
       percurso="Salta de cratera em cratera, voa na tirolesa, mergulha na espuma e volta para casa pela cápsula.", conta=["parque", "capsula"]),
    _f("fliperama_na_lua", "Fliperama na lua", "tematico", "espaco", (18, 900), "As máquinas são o painel da nave: cada tela é uma missão e a cápsula é a sala de comando.",
       ("A cápsula no fundo, no alto: é o que se vê da porta.", "Simuladores em par, como cabine.", "Mira e tela na outra parede."), ceu="estrelas", lado=3.8, pe=2.8, para=["arcade"],
       principal="", pesos={"eletronicos": 80}, soltos=[["capsula", "janelas"], ["bolao", "pontas"], ["laser", "estrelado"]], maquinas=["simulador", "tiro", "fliperama"],
       percurso="Pilota no simulador, acerta os alvos, cumpre a missão na tela e sobe na cápsula para ver a base de cima.", conta=["capsula"]),
    _f("parque_da_praca", "Parque da praça", "tematico", "circo", (60, 420), "O parque que chegava na cidade, agora coberto: luzinhas na entrada, carrossel no meio e balanço de casulo na sombra.",
       ("O carrossel no meio do mar, para girar à vista de todos.", "Portal de lâmpadas na diagonal da caixa.", "Pebolim, argola e tiro ao alvo em volta, como barracas."), ceu="estrelas", lado=6.6, pe=2.8,
       principal="mundo", pesos={"mundo": 52, "eletronicos": 24}, mundo=["carrossel", "casulos", "capsula", "pistas", "doce", "bicho"], feitios={"carrossel": "lona", "casulos": "lanterna", "capsula": "coroa", "doce": "listras", "portal": "luzes"},
       maquinas=["carrossel", "tiro", "pebolim"], faz=["sorveteria"], apoio=["banco"], percurso="Passa pelas luzinhas, dá a volta no carrossel, sobe na cápsula, atravessa para as pistas, desce no mar e descansa balançando na lanterna.", conta=["carrossel"]),
    _f("quintal_dos_bichos", "Quintal dos bichos", "tematico", "natural", (14, 170), "Uma lagarta para montar, uma casa de cogumelo e areia para cavar: o quintal da avó, sem sujar o pé.",
       ("Os bichos em volta do macio.", "A areia no canto, com lugar para o adulto sentar do lado."), ceu="nuvens", base="macio", lado=3.4, pe=2.4, para=["baby"],
       principal="baby", pesos={"baby": 56}, soltos=[["cupula", "cogumelo"], ["bicho", ""], ["carrossel", "bichinhos"], ["areia", ""]], faz=["petshop", "mesinha", "pufes"], apoio=["sofa"],
       percurso="Engatinha até a lagarta, entra na casa de cogumelo e sai na areia, onde o adulto está sentado.", conta=["bicho", "areia"]),
    _f("prainha_dos_bebes", "Prainha dos bebês", "tematico", "mar", (16, 170), "O fundo do mar no raso: areia para cavar, um bicho que respira e o macio azul no lugar da água.",
       ("A areia perto da parede, com lugar para o adulto do lado.", "O macio é a água: fica no meio."), ceu="nuvens", base="areia", lado=3.6, pe=2.4, para=["baby"],
       principal="baby", pesos={"baby": 54}, soltos=[["areia", ""], ["bicho", ""], ["bolao", "orelhas"], ["sombra", "coracao"]], faz=["painel_sensorial", "mesinha"], apoio=["sofa"],
       percurso="Atravessa a água macia engatinhando, monta no bicho e chega à praia para fazer castelo.", conta=["areia"]),
    _f("circo_dos_pequenos", "Circo dos pequenos", "tematico", "circo", (28, 170), "O picadeiro é macio e o carrossel é o número principal: o palhaço é o pai.",
       ("O carrossel no picadeiro, à vista da porta.", "A tenda no fundo.", "As bolas de equilibrista soltas no macio."), ceu="estrelas", base="macio", lado=4.2, pe=2.4, para=["baby"],
       principal="baby", pesos={"baby": 52}, soltos=[["carrossel", "lona"], ["bolao", "pontas"], ["cupula", "babado"], ["bicho", ""]], faz=["sorveteria", "pufes"], apoio=["banco"],
       percurso="Compra o sorvete, dá uma volta no carrossel, rola a bola do equilibrista e se esconde na tenda.", conta=["carrossel"]),
    # sala pequena: a história em duas ou três peças
    _f("ilhota", "Ilhota", "tematico", "praia", (16, 60), "Uma palmeira, um barco e um pedaço de praia: não precisa de mais nada para começar a viagem.",
       ("O barco no fundo, a areia na frente dele.",), ceu="nuvens", lado=3.8, pe=2.8,
       principal="", pesos={"eletronicos": 16}, soltos=[["barco", ""], ["doce", "palmeira"], ["areia", ""], ["doce", "palmeira"]], maquinas=["montaria", "tiro"], mundo=["barco", "areia", "doce"],
       feitios={"doce": "palmeira", "portal": "arcos"}, percurso="Sobe no barco, comanda, desce do outro lado e vai cavar na areia, debaixo da palmeira.", conta=["barco", "areia"]),
    _f("base_lunar", "Base lunar de bolso", "tematico", "espaco", (14, 56), "A cápsula pousou no canto e o painel de controle são as máquinas: três, dois, um.",
       ("A cápsula no fundo; as máquinas viradas para ela.",), ceu="estrelas", lado=3.2, pe=2.8,
       principal="", pesos={"eletronicos": 30}, soltos=[["capsula", "janelas"], ["bolao", "pontas"]], maquinas=["simulador", "tiro"], faz=["foguete"], mundo=["capsula", "tubo", "bolao"],
       feitios={"capsula": "janelas", "tubo": "liso", "bolao": "pontas", "portal": "luzes"}, percurso="Pilota no simulador, sobe na cápsula, confere a base pelas janelas e desce para a próxima missão.", conta=["capsula"]),
    _f("tenda_do_circo", "Tendinha do circo", "tematico", "circo", (26, 72), "Lona, listra e tobogã: o circo que cabe numa loja pequena.",
       ("O brinquedo com a lona na parede do fundo.", "A montaria na frente: é a bilheteria."), ceu="estrelas", lado=4.0,
       principal="linha", pesos={"linha": 46, "eletronicos": 22}, pele={"linha": "circo", "vila": "circo", "blocos": "circo"}, soltos=[["bicho", ""], ["bolao", "pontas"]], maquinas=["montaria", "carrossel"],
       percurso="Monta na bilheteria, sobe na lona, passa pelos rolos e desce no tobogã, dentro das bolinhas.", conta=["linha"]),
    # ------------------------------------------------------------------ TETO BAIXO: debaixo de mezanino, tudo acontece na altura da criança
    _f("lagoa_de_luz", "Lagoa de luz", "moderno", "galaxia", (40, 900), "O teto é baixo, então a luz desce até as bolinhas: túnel aceso, ninhos e um chafariz no meio.",
       ("O túnel de luz na entrada do mar, para atravessar logo de cara.", "Nada de torre: o que sobe aqui é a bolinha, no chafariz.", "Céu de estrelas para o teto sumir."), ceu="estrelas", lado=5.6, pe=2.3, pe_max=2.75,
       principal="mundo", pesos={"mundo": 54, "eletronicos": 18}, mundo=["laser", "cupula", "petala", "chafariz", "telao", "casulos"], feitios={"laser": "estrelado", "cupula": "bicho", "casulos": "lanterna", "portal": "luzes"}, maquinas=["fliperama", "basquete"],
       percurso="Entra pelo portal aceso, atravessa o túnel de estrelas, pula de cama em cama até o chafariz e acerta o telão.", conta=["laser", "chafariz"]),
    _f("rua_pintada", "Rua pintada", "padrao", "cidade", (28, 700), "A rua vai no chão e liga tudo: o trenzinho, as lojinhas e a ilha dos pequenos. Com teto baixo, quem anda é a criança.",
       ("A rua pintada passa na frente de cada porta.", "As lojinhas de um lado, a ilha macia do outro.", "Banco dos pais na esquina, com vista para tudo."), lado=4.4, pe=2.4, pe_max=2.75,
       principal="kids", pesos={"kids": 38, "eletronicos": 22}, soltos=[["trem", "bonde"], ["giro", ""], ["bolao", "pontas"]], faz=["mercadinho", "oficina", "petshop"], maquinas=["montaria", "hockey"], apoio=["banco"],
       percurso="Pega o trem na primeira esquina, desce no mercadinho, passa pela oficina e termina escalando a ilha macia.", conta=["trem", "kids"]),
    _f("quintal_molhado", "Quintal depois da chuva", "tematico", "natural", (40, 600), "Choveu e o quintal virou lagoa: a lagarta saiu, a casa de cogumelo abriu a porta e a areia está boa de cavar.",
       ("A casa de cogumelo no fundo e a lagarta no caminho até ela.", "A areia num canto, longe do portal.", "O guarda-sol só onde o teto deixa."), ceu="nuvens", lado=5.6, pe=2.3, pe_max=2.75, para=["familia", "baby"],
       principal="mundo", pesos={"mundo": 54, "baby": 12, "eletronicos": 12}, mundo=["cupula", "areia", "bicho", "casulos", "bolao", "petala"], feitios={"cupula": "cogumelo", "casulos": "gota", "bolao": "orelhas", "portal": "flor"}, maquinas=["montaria"], faz=["pufes"], apoio=["banco"],
       percurso="Passa pelo arco de flores, monta na lagarta, se esconde na casa de cogumelo, balança no ninho e vai cavar na areia.", conta=["cupula", "areia"]),
    _f("esquina_acesa", "Esquina acesa", "moderno", "menta", (14, 66), "Uma casinha redonda, um túnel de luz e a bola gigante: três paradas acesas numa loja de teto baixo.",
       ("A casinha no canto do fundo, com a porta para quem entra.", "O túnel atravessado no meio do caminho.", "As máquinas numa parede só."), ceu="estrelas", lado=3.2, pe=2.3, pe_max=2.75, para=["familia", "baby"],
       principal="", pesos={"eletronicos": 26}, soltos=[["cupula", "babado"], ["laser", "arcoiris"], ["bolao", "orelhas"], ["carrossel", "xicaras"]], maquinas=["fliperama", "montaria"], mundo=["cupula", "laser", "bolao"],
       feitios={"cupula": "babado", "laser": "arcoiris", "bolao": "orelhas", "portal": "luzes"}, percurso="Atravessa o túnel do arco-íris, entra na casinha, espia pela janela e sai empurrando a bola gigante.", conta=["cupula", "laser"]),
    _f("acampamento", "Acampamento de sala", "tematico", "natural", (14, 66), "Barraca, lanternas penduradas e uma lagarta de estimação: acampar na loja, com teto baixo e tudo.",
       ("A casa de cogumelo é a barraca, no canto do fundo.", "Os ninhos de lanterna do lado dela.", "A lagarta na frente, na altura dos pequenos."), ceu="estrelas", lado=3.2, pe=2.3, pe_max=2.75, para=["familia", "baby"],
       principal="", pesos={"eletronicos": 24}, soltos=[["cupula", "cogumelo"], ["casulos", "lanterna"], ["bicho", ""], ["areia", ""]], maquinas=["montaria", "tiro"], faz=["pufes"], mundo=["cupula", "casulos", "bicho"],
       feitios={"cupula": "cogumelo", "casulos": "lanterna", "portal": "flor"}, percurso="Monta na lagarta, balança na lanterna, entra na barraca de cogumelo e conta história no pufe.", conta=["cupula", "casulos"]),
    # ------------------------------------------------------------------ o que as salas chinesas de 36 a 70 m² ensinaram, e três composições grandes
    _f("nuvem_de_redes", "Nuvem de redes", "moderno", "menta", (72, 640), "Uma rede presa por cima das bolinhas faz um andar inteiro no ar: quem está embaixo vê os pés de quem passa.",
       ("A rede no meio, esticada entre as torres.", "As travessias de corda de um lado, a torre redonda do outro.", "Embaixo da rede só bolinha: nada duro."), ceu="nuvens", lado=6.8, pe=2.9,
       principal="mundo", pesos={"mundo": 60, "eletronicos": 12}, mundo=["tambor", "teia", "cordas", "bolao", "doce"], feitios={"tambor": "cristal", "teia": "doces", "cordas": "bolinhas", "bolao": "pontas", "portal": "leque"}, maquinas=["basquete", "simulador"],
       percurso="Vence as cordas de ilha em ilha, sobe na rede, atravessa por cima das bolinhas e desce por dentro da torre redonda.", conta=["teia", "cordas"]),
    _f("duas_torres", "Parque das duas torres", "moderno", "pop", (110, 900), "Duas torres, uma de cada lado, e a passagem no ar entre elas: embaixo rodam o carrossel e o trenzinho, como num parque que chegou à cidade.",
       ("As torres nas pontas do fundo e a passagem acesa no meio.", "As pistas viradas para a frente, dentro das bolinhas.", "Areia e carrossel baixos, na frente."), ceu="nuvens", lado=8.0, pe=2.9,
       principal="mundo", pesos={"mundo": 58, "eletronicos": 14}, mundo=["capsula", "tambor", "areia", "carrossel", "trem", "telao"], feitios={"tambor": "listrado", "capsula": "xadrez", "carrossel": "lona", "trem": "maria", "portal": "monstro"}, maquinas=["carrossel", "basquete"], faz=["sorveteria"], apoio=["mesa"],
       percurso="Sobe na cápsula, atravessa no alto até a torre redonda, desce girando nas bolinhas, dá uma volta no carrossel e cava na areia.", conta=["tambor", "capsula", "carrossel"]),
    _f("pista_digital", "Pista digital", "moderno", "faisca", (150, 2600), "Tudo é placar: as camas acendem, o túnel cronometra e a parede de escalar mostra quem foi mais longe.",
       ("As camas no meio, as provas em volta, como uma pista.", "O túnel de luz é a largada.", "As máquinas de esporte na saída, para a revanche."), ceu="estrelas", lado=9.0, pe=3.2, para=["pulo", "esporte"],
       principal="parque", pesos={"parque": 54, "eletronicos": 20}, parque=["camas", "ninja", "escalada", "wipeout", "basquete", "equilibrio"], soltos=[["laser", "laser"]], maquinas=["basquete", "hockey", "simulador"], apoio=["banco"],
       percurso="Larga pelo túnel de luz, salta as camas, vence a trave e o ninja, escala e fecha na revanche do basquete.", conta=["parque", "laser"]),
    # ------------------------------------------------------------------ PARQUE DE TRAMPOLINS: a malha que não para, do jeito dos parques novos
    _f("arena_de_luz", "Arena de luz negra", "moderno", "luznegra", (44, 2600), "Sala escura e faixa acesa: a malha de camas corre de parede a parede, a cama sobe pela parede do fundo e a espuma recebe o salto.",
       ("As faixas azuis correm o parque inteiro; as rosas cruzam.", "A parede de cama no fundo, com os painéis altos de cor alternada.", "Paredes pretas com zigue-zague, luz negra no teto."), ceu="estrelas", lado=6.2, pe=3.2, para=["pulo"],
       principal="parque", pesos={"parque": 72, "eletronicos": 12}, parque=["camas", "paredao", "fosso", "basquete", "obstaculo"], maquinas=["basquete", "hockey"], apoio=["armario"],
       percurso="Corre pela malha, quica na parede inclinada, atravessa a ponte de espuma e mergulha no fosso.", conta=["parque"]),
    _f("malha_sem_fim", "Malha sem fim", "moderno", "neon", (70, 2600), "Uma cama emendada na outra, sem degrau e sem espera: quem entra numa ponta sai pulando na outra.",
       ("A malha ocupa o centro inteiro, sem corredor no meio.", "Cesta de um lado, queimada do outro, as inclinadas fechando a ponta.", "Uma cor para as faixas compridas e outra para as de atravessar."), ceu="estrelas", lado=7.0, pe=3.2, para=["pulo"],
       principal="parque", pesos={"parque": 72, "eletronicos": 12}, parque=["camas", "basquete", "inclinada", "queimada", "paredao"], maquinas=["basquete", "simulador"], apoio=["armario"],
       percurso="Atravessa a malha, enterra na cesta, entra na queimada e volta pela parede inclinada.", conta=["parque"]),
    _f("travessia_acesa", "Travessia acesa", "moderno", "galaxia", (110, 2600), "O desafio passa por cima da espuma: quem erra cai macio, quem acerta bate o próprio tempo.",
       ("A espuma no meio e os obstáculos por cima dela.", "A parede de escalar no fundo, à vista de quem entra.", "As camas na frente, para aquecer."), ceu="estrelas", lado=8.4, pe=3.2, para=["pulo"],
       principal="parque", pesos={"parque": 74, "eletronicos": 10}, parque=["camas", "fosso", "trapezio", "ninja", "escalada", "equilibrio"], maquinas=["hockey", "basquete"], apoio=["armario"],
       percurso="Aquece nas camas, balança no trapézio, vence o ninja e escala até o topo, sempre com espuma embaixo.", conta=["parque"]),
    _f("mergulho_na_espuma", "Mergulho na espuma", "moderno", "turbo", (80, 2600), "Três jeitos de cair na mesma espuma: da plataforma, do escorregador e do duelo de cotonetes.",
       ("O fosso comprido no fundo, com tudo virado para ele.", "O escorregador é a peça alta: fica na ponta, na diagonal da entrada.", "As camas entre a entrada e a espuma."), ceu="nuvens", lado=7.4, pe=3.2, para=["pulo"],
       principal="parque", pesos={"parque": 74, "eletronicos": 10}, parque=["camas", "fosso", "tobespuma", "pulo", "cotonete"], maquinas=["basquete", "simulador"], apoio=["armario"],
       percurso="Pega impulso na malha, sobe a plataforma, mergulha na espuma, sai pela escadinha e volta para o duelo.", conta=["parque"]),
    _f("erupcao", "Erupção", "tematico", "vulcao", (60, 2600), "O chão é lava e só a cama salva: a parede inclinada é a encosta e a espuma, a cratera.",
       ("A espuma vermelha no fundo, como cratera.", "A escalada ao lado, subindo a encosta.", "Piso escuro com fendas acesas até a entrada."), lado=6.6, pe=3.2, para=["pulo"],
       principal="parque", pesos={"parque": 72, "eletronicos": 12}, parque=["camas", "paredao", "fosso", "escalada", "obstaculo"], maquinas=["tiro", "simulador"], apoio=["armario"],
       percurso="Foge da lava pelas camas, sobe a encosta, escala a parede e pula para dentro da cratera.", conta=["parque"]),
    _f("salto_na_selva", "Salto na selva", "tematico", "selva", (80, 2600), "De cipó em cipó por cima do rio de espuma, com a copa das árvores pintada em volta.",
       ("O rio de espuma cruza o parque.", "Trapézio e travessias por cima dele, como cipós.", "Verde e madeira nas faixas; folhas na parede inteira."), ceu="nuvens", lado=7.4, pe=3.2, para=["pulo"],
       principal="parque", pesos={"parque": 72, "eletronicos": 10}, parque=["camas", "fosso", "trapezio", "equilibrio", "ninja"], maquinas=["montaria", "tiro"], apoio=["armario"],
       percurso="Salta de clareira em clareira, se pendura no cipó, atravessa o tronco e cai no rio de espuma.", conta=["parque"]),
    _f("picadeiro_no_ar", "Picadeiro no ar", "tematico", "circo", (60, 2600), "A turma vira trupe: trapézio, duelo e salto da plataforma, com a plateia dos pais em volta.",
       ("O picadeiro de camas no centro.", "Trapézio e plataforma no fundo, por cima da espuma.", "Listras nas faixas e lona pintada na parede."), lado=6.6, pe=3.2, para=["pulo"],
       principal="parque", pesos={"parque": 72, "eletronicos": 12}, parque=["camas", "fosso", "pulo", "cotonete", "trapezio"], maquinas=["carrossel", "basquete"], apoio=["armario"],
       percurso="Entra no picadeiro, dá o salto da plataforma, voa no trapézio e fecha no duelo de cotonetes.", conta=["parque"]),
    _f("telhado_dos_gatos", "Telhado dos gatos", "tematico", "uva", (36, 120), "À noite os gatos tomam o telhado: olhos acesos na casa redonda, bolas de lã no chão e uma pista para fugir rolando.",
       ("A casa de olhos num canto e a pista no outro, as duas no fundo.", "As bolas de lã soltas no meio."), ceu="estrelas", lado=5.6, pe=2.8,
       principal="mundo", pesos={"mundo": 60, "eletronicos": 14}, mundo=["pistas", "cupula", "bolao", "bicho"], feitios={"pistas": "reto", "cupula": "bicho", "bolao": "orelhas", "portal": "arcos"}, maquinas=["montaria", "fliperama"],
       percurso="Espia pelos olhos do gato, sobe no telhado, desce rolando pela pista e brinca com as bolas de lã.", conta=["pistas", "cupula"]),
    _f("palco_da_musica", "Palco da música", "tematico", "neon", (32, 220), "O brinquedo é a caixa de som e a sala é o show: cada passo é uma nota e o tobogã é a saída do palco.",
       ("A caixa de som na parede do fundo, de frente para a porta.", "O estúdio ao lado do palco.", "O túnel aceso é o corredor dos artistas."), ceu="estrelas", lado=4.4, pe=2.6,
       principal="linha", pesos={"linha": 44, "eletronicos": 24}, pele={"linha": "som", "vila": "som", "blocos": "som"}, soltos=[["laser", "arcoiris"], ["bolao", "pontas"]], faz=["estudio"], maquinas=["fliperama", "pinball"],
       percurso="Atravessa o túnel de luz, grava no estúdio, sobe ao palco, dança nos rolos e sai pelo tobogã.", conta=["linha"]),
]
CHAVES = {f["chave"]: f for f in FORMATOS}

#: O nome próprio e o que acontece em cada peça do mundo de bolinhas, para a IA contar a história pelas funções.
#: É a ficha que mora no desenho (VIDA, mundo.js): os testes conferem que os nomes são os mesmos.
VIDA = {
    "portal": ("Portal das Luzinhas", "as lâmpadas correm pelo arco e chamam para dentro"),
    "cupula": ("Casa do Bicho Espião", "os olhos em haste seguem quem passa; com relogio é a Torre do Tempo, com babado a Casinha de Babado, com cogumelo a Casa do Cogumelo"),
    "capsula": ("Cápsula Periscópio", "o periscópio gira e mostra o mar inteiro; com coroa é a Cápsula Coroa, de esferas que rodam"),
    "nave": ("Nave Chuva de Bolinhas", "o disco gira devagar e solta as bolinhas em chuva por toda a volta"),
    "robo": ("Robô Porteiro", "mexe a cabeça e gira as engrenagens do peito quando alguém chega; sobe-se por dentro das pernas"),
    "vulcao": ("Vulcão Acordado", "a lava desce acesa e as bolinhas saltam da boca quando se puxa a corda; com gomos é a Abóbora Gigante, com faixas a Montanha de Cores"),
    "pistas": ("Pista da Largada", "as luzes do arco dão a largada e os amigos descem lado a lado"),
    "tubo": ("Tobogã Rodopio", "as bolinhas descem pelo tubo junto com a criança"),
    "sacada": ("Sacada do Desfile", "leva de uma torre a outra pelo alto, com bandeirinhas"),
    "ponte": ("Ponte das Fitas", "liga duas torres; as fitas balançam quando alguém passa"),
    "teia": ("Teia das Palmeiras", "a rede cede com quem anda nela, por cima do mar; com doces é a Teia dos Doces"),
    "chafariz": ("Chafariz de Bolinhas", "sobe as bolinhas pelo tubo e solta em volta, como água"),
    "telao": ("Telão da Mira", "os alvos passeiam e acendem quando a bolinha acerta"),
    "bicho": ("Lagarta Dorminhoca", "respira devagar e mexe as antenas; monta-se nela"),
    "doce": ("Coluna de Bala", "os gomos rodam quando a criança empurra; com palmeira é a Palmeira do Mar"),
    "sombra": ("Guarda-sol dos Corações", "os corações acendem em cima de quem descansa; com nuvem é a Nuvem Acesa, com cogumelo o Cogumelo Gigante"),
    "boia": ("Pista das Boias", "sobe, senta na boia, desce e freia no fim"),
    "barco": ("Barco da Travessia", "o leme gira e a chaminé solta espuma; sobe de um lado e desce do outro"),
    "giro": ("Túnel Rodamoinho", "a espiral gira em volta de quem atravessa"),
    "petala": ("Jardim que Pula", "o miolo de cada flor sobe e desce, uma criança por cama"),
    "bolao": ("Bolão Bambo", "balança e volta sempre para o lugar"),
    "areia": ("Praia do Moinho", "o moinho roda quando a criança joga areia"),
    "carrossel": ("Carrossel dos Pocotós", "gira devagar com os cavalinhos subindo e descendo; com xicaras é o Chá Maluco, com bichinhos o Carrossel do Quintal"),
    "tambor": ("Torre Rodamundo", "do alto desce-se girando pelo tubo, junto com as bolinhas; com cristal é a Torre de Cristal, de tubo transparente"),
    "tunelar": ("Túnel das Nuvens", "liga duas torres pelo ar, com luzes correndo pelos aros; com vigias é o Submarino das Alturas"),
    "laser": ("Túnel dos Raios", "riscos de luz se cruzam no escuro; com arcoiris é o Túnel do Arco-íris, com estrelado o Túnel das Estrelas"),
    "castelo": ("Castelo do Escorrega", "sobe-se por dentro e sai escorregando pelo arco, com as bandeiras virando; com bolo é o Castelo de Bolo, com tenda a Tenda da Rainha"),
    "cordas": ("Travessia das Ilhas", "os discos e os cubos pendurados balançam a cada passo, de ilha em ilha"),
    "trem": ("Maria Bolinha", "as rodas giram e a chaminé solta fumacinha de espuma; com bonde é o Bonde da Praça"),
    "casulos": ("Árvore dos Casulos", "os casulos balançam cada um no seu tempo; com lanterna é a Árvore das Lanternas"),
    "castelo": ("Castelo do Escorrega", "sobe por dentro e sai escorregando pelo arco; em bolo é o Castelo de Bolo"),
    "cordas": ("Travessia das Ilhas", "discos, ponte, cubos e rede balançam de ilha em ilha"),
    "trem": ("Maria Bolinha", "as rodas giram e a chaminé solta fumacinha; quem entra atravessa por dentro até a frente"),
}
#: Os que ficam no alto: só entram ligados a outro alto, com subida e descida no mesmo circuito.
NO_ALTO = ("robo", "nave", "capsula", "sacada", "tubo", "pistas", "tambor", "castelo", "ponte", "tunelar")


# ======================================================================
# PARA A TELA E PARA A INTELIGÊNCIA ARTIFICIAL
# ======================================================================
def para_tela(extras=()):
    """A lista que vai no catálogo: os da casa e os que a equipe ensinou."""
    return [*FORMATOS, *extras]


def cabe(f, m2, lado, pe):
    """O formato funciona numa sala desta área, com este lado menor e esta altura?"""
    return f["m2"][0] <= m2 <= f["m2"][1] and lado >= f["lado"] and f["pe"] <= pe <= (f["pe_max"] or 99)


def _em_linha(f):
    """Um formato numa linha só: cada letra custa, e a IA lê a lista toda a cada conversa."""
    feitio = lambda t, q="": f"{t}({q})" if q else t  # noqa: E731
    pecas = [
        ", ".join(feitio(t, f["feitios"].get(t, "")) for t in f["mundo"]) and "mundo: " + ", ".join(feitio(t, f["feitios"].get(t, "")) for t in f["mundo"]),
        f["blocos"] and "blocos: " + ", ".join(f["blocos"]), f["parque"] and "parque: " + ", ".join(f["parque"]),
        f["soltos"] and "soltos: " + ", ".join(feitio(t, q) for t, q in f["soltos"]), f["pele"] and "fachada " + next(iter(f["pele"].values())),
        f["maquinas"] and "máquinas: " + ", ".join(f["maquinas"]), f["faz"] and "faz de conta: " + ", ".join(f["faz"]),
    ]
    fatias = ", ".join(f"{k} {v}" for k, v in f["pesos"].items())
    return f'{f["chave"]} | {f["nome"]} | tema {f["tema"]}{", céu " + f["ceu"] if f["ceu"] else ""} | {f["m2"][0]:g} a {f["m2"][1]:g} m², lado ≥ {f["lado"]:g} m, pé ≥ {f["pe"]:g} m | {fatias} | {"; ".join(p for p in pecas if p)} | percurso: {f["percurso"]} | {f["porque"]}'


def pecas_para_ia():
    """As peças do mundo com medida, feitios, nome próprio e função: o que a IA usa para inventar e para contar."""
    linhas = []
    for k, (nome, w, d) in regras.BLOCOS_DO_MUNDO.items():
        proprio, faz = VIDA.get(k, (nome, ""))
        linhas.append(f"{k} = {nome} ({w:g} x {d:g} m){', no alto' if k in NO_ALTO else ''}: {proprio}" + (f", {faz}" if faz else "") + ".")
    return "\n".join(linhas)


def texto_para_ia(extras=()):
    """O repertório nas instruções: por linha, com as regras de composição na frente."""
    partes = ["COMPOSIÇÃO QUE FUNCIONA\n" + "\n".join(f"- {r}" for r in COMPOSICAO)]
    for k, nome in LINHAS.items():
        partes.append(f"FORMATOS, linha {k} ({nome})\n" + "\n".join(_em_linha(f) for f in para_tela(extras) if f["linha"] == k))
    return "\n\n".join(partes)


def nomes_para_ia(extras=()):
    """Só o nome, a linha e o caminho que a criança faz: o bastante para a conversa."""
    return "\n".join(f'{f["chave"]} | {f["linha"]} | {f["nome"]} | tema {f["tema"]} | {f["percurso"] or f["porque"]}' for f in para_tela(extras))


# ======================================================================
# O QUE A EQUIPE ENSINA: UMA IMAGEM VIRA FORMATO
# ======================================================================
def _so(valor, validos, n):
    return [k for k in dict.fromkeys(x for x in (valor if isinstance(valor, list) else [])[:40] if isinstance(x, str)) if k in validos][:n]


def feitio_de(bloco, feitio):
    """O feitio, só quando existe na lista da casa."""
    return feitio if bloco in regras.BLOCOS_DO_MUNDO and feitio in regras.OPCOES_DO_BLOCO["feitio"] else ""


def _par(x):
    """[bloco, feitio] de "vulcao:lava", ["vulcao", "lava"] ou {"bloco": ..., "feitio": ...}."""
    if isinstance(x, dict):
        x = [x.get("bloco"), x.get("feitio")]
    elif isinstance(x, str):
        x = x.replace("(", ":").replace(")", "").split(":")
    if not isinstance(x, (list, tuple)) or not x or not isinstance(x[0], str):
        return None
    t = x[0].strip()
    q = x[1].strip() if len(x) > 1 and isinstance(x[1], str) else ""
    return [t, feitio_de(t, q)] if t in regras.BLOCOS_DO_MUNDO and t in regras.PEDIDOS_DO_MUNDO else None


def limpar_formato(bruto, chave=""):
    """Um formato vindo de fora (a leitura de uma imagem), só com o que a casa conhece. None quando não sobra composição."""
    if not isinstance(bruto, dict) or bruto.get("linha") not in LINHAS or bruto.get("tema") not in regras.TEMAS:
        return None
    nome, porque = regras.texto(bruto.get("nome"), 60), regras.texto(bruto.get("porque"), 260)
    pares = [p for p in map(_par, (bruto.get("mundo") if isinstance(bruto.get("mundo"), list) else [])[:12]) if p]
    blocos, parque = _so(bruto.get("blocos"), regras.PEDIDOS_DOS_BLOCOS, 6), _so(bruto.get("parque"), regras.PEDIDOS_DO_PARQUE, 6)
    pesos = {}
    for k, v in (bruto.get("pesos") if isinstance(bruto.get("pesos"), dict) else {}).items():
        if (k == "eletronicos" or k in AREAS) and regras.numero(v, 0, 100) >= 5:
            pesos[k] = int(regras.numero(v, 5, 80))
    # a peça que foi vista precisa da área dela, senão não aparece
    for lista, area in ((pares, "mundo"), (blocos, "blocos"), (parque, "parque")):
        if lista and area not in pesos:
            pesos[area] = 40 if not any(k != "eletronicos" for k in pesos) else 24
    grandes = [k for k in pesos if k != "eletronicos"]
    if not nome or not grandes:
        return None
    principal = max(grandes, key=pesos.get)
    minimo = {k: AREAS[k] for k in grandes}
    lado = max(min(a["min"]) for a in minimo.values()) + 0.9
    m2 = bruto.get("m2") if isinstance(bruto.get("m2"), (list, tuple)) and len(bruto["m2"]) == 2 else (0, 0)
    menor = max(regras.numero(m2[0], 0, 3000), round(sum(a["min"][0] * a["min"][1] for a in minimo.values()) * 1.5))
    maior = max(regras.numero(m2[1], 0, 3000), menor * 3)
    pele = bruto.get("pele") if bruto.get("pele") in regras.PELES else ""
    return _f(
        chave or "ensinado", nome, bruto["linha"], bruto["tema"], (menor, maior), porque or "Um jeito que a equipe trouxe de uma referência.",
        [t for t in (regras.texto(r, 160) for r in (bruto.get("regras") if isinstance(bruto.get("regras"), list) else [])[:4]) if t],
        ceu=bruto.get("ceu") if bruto.get("ceu") in regras.CEUS else "", lado=round(lado, 1), pe=max(a.get("pe_direito_minimo") or 2.4 for a in minimo.values()),
        percurso=regras.texto(bruto.get("percurso"), 260),
        para=["pulo"] if principal in ("parque", "trampolim", "ninja") else ["esporte"] if principal in ("campo", "esportivo") else ["baby"] if grandes == ["baby"] else ["familia"],
        principal=principal, pesos=pesos, mundo=list(dict.fromkeys(t for t, _ in pares))[:6], feitios={t: q for t, q in pares if q}, blocos=blocos, parque=parque,
        pele={k: pele for k in grandes if k in COM_PELE} if pele else {}, maquinas=_so(bruto.get("maquinas"), MAQUINAS, 4), faz=_so(bruto.get("faz"), regras.APOIO, 4), ensinado=True,
    )


def aprendidos(leituras):
    """Os formatos que vieram das imagens de referência: `leituras` = [(id da imagem, leitura guardada)], da mais nova para a mais antiga."""
    saida = []
    for pk, leitura in leituras:
        f = limpar_formato((leitura or {}).get("formato"), f"ref{int(pk)}")
        if f and f["nome"] not in {x["nome"] for x in saida}:
            saida.append(f)
    return saida[:24]


AREAS = regras._areas()
