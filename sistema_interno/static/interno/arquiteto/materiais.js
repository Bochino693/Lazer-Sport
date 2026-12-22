/* ======================================================================
   DO QUE CADA PEÇA É FEITA: o material, a espessura, como se corta ou se
   molda, o que conferir, como prende e quanto pesa.

   Serve ao projeto de execução (execucao.js) e às folhas de detalhe. As
   espessuras e as camadas são o ponto de partida da fábrica e saem
   escritas como "a confirmar"; o peso é ESTIMADO pela superfície, para
   saber quantas pessoas ou qual talha a peça pede. Não é carga de cálculo.

   ESCULTURAL é a peça que fica de pé, pendurada ou recebe criança em cima
   com forma própria (cúpula, vulcão, nave, robô, teia...): a conta das
   travessas não a cobre, e o aviso acompanha a peça em toda folha.

   Peça nova sem cadastro cai no material que o nome dela sugere.
   ====================================================================== */
import { FABRICA_DAS_PELES } from "./peles.js";

const PI = Math.PI, h2 = Math.hypot;
export const AVISO_ESCULTURAL = "Estrutura interna e fixação a detalhar e assinar por engenheiro responsável.";

/** kg: por m² de superfície (ou por m³ quando `volume`). `etapa`: o processo da fábrica em que o material entra. */
export const MATERIAIS = {
  fibra: { nome: "Fibra de vidro", esp: "5 mm (5 camadas de manta 450 g/m²) com gel coat", kg: 8.5, etapa: "fibra",
    como: ["Esculpir o modelo em espuma rígida ou usinar em CNC, na medida da folha.", "Tirar o molde em partes que passem na porta do local, com aba de emenda de 5 cm.", "Laminar 5 camadas, com reforço dobrado nas abas, nas bocas e nos pontos de fixação."], conferir: ["Sem bolha, fibra exposta ou canto vivo.", "As partes fecham na montagem de prova com fresta de até 2 mm."] },
  chapa: { nome: "Compensado naval ou PEAD", esp: "18 mm (compensado) ou 15 mm (PEAD)", kg: 12, etapa: "chapa",
    como: ["Recortar na CNC pelo contorno da folha.", "Arredondar todas as quinas com raio de 5 mm ou mais.", "Compensado: selar e pintar com tinta atóxica. PEAD: só lixar a borda."], conferir: ["Contorno igual ao gabarito.", "Nenhuma quina viva nem lasca."] },
  painel: { nome: "Compensado com espuma e capa", esp: "15 mm de painel e 20 mm de espuma", kg: 11.5, etapa: "pisos",
    como: ["Cortar o painel na medida, com o recorte dos pés.", "Colar a espuma e forrar com a capa vinílica, grampeada por baixo."], conferir: ["Folga de 1 cm de cada lado.", "Nenhum grampo do lado de quem brinca."] },
  espuma: { nome: "Espuma D33 com capa vinílica", esp: "bloco cheio e capa de 0,6 mm", kg: 36, volume: 1, etapa: "espuma",
    como: ["Cortar o bloco no fio quente ou na serra de espuma.", "Costurar a capa com zíper embaixo e costura dupla.", "Vestir e fechar com o zíper escondido."], conferir: ["Capa esticada, sem ruga e sem costura aberta.", "Laudo de reação ao fogo da espuma e da capa."] },
  lona: { nome: "Lona vinílica", esp: "0,6 mm", kg: 0.8, etapa: "espuma", como: ["Cortar pelo molde, com 3 cm de sobra para a bainha.", "Soldar ou costurar em dobro e pôr os ilhoses."], conferir: ["Medida com a lona esticada.", "Laudo de reação ao fogo."] },
  rede: { nome: "Rede e corda de poliamida", esp: "malha de 4,5 cm em fio de 2,5 mm", kg: 0.35, etapa: "rede", como: ["Cortar a rede no vão, com 10% de folga.", "Reforçar a borda com corda de 8 mm em toda a volta."], conferir: ["Malha sem abertura que prenda cabeça ou dedo (medida a confirmar com a norma).", "Nós e emendas travados."] },
  corda: { nome: "Corda de poliamida com alma", esp: "corda de 12 mm, malha de 10 cm", kg: 1.6, etapa: "rede", como: ["Trançar a rede na bancada, com nó ou presilha em cada cruzamento.", "Fazer a borda em corda de 16 mm com olhais a cada 50 cm."], conferir: ["Cada cruzamento travado.", "Prova de carga antes de embarcar."] },
  tubo: { nome: "Tubo de aço pintado", esp: "38 mm × 2 mm (corrimão) e 12 mm (barras)", kg: 9, etapa: "metal", como: ["Cortar e curvar pela folha.", "Soldar em gabarito, esmerilhar e pintar a pó."], conferir: ["Vão entre barras de até 9 cm.", "Solda cheia, sem respingo nem ponta."] },
  eletrica: { nome: "Gabinete com parte elétrica", esp: "gabinete de 18 mm e frente de policarbonato de 6 mm", kg: 26, etapa: "eletrica", como: ["Montar o gabinete e a parte elétrica na bancada.", "Ligar com fonte em baixa tensão e disjuntor DR.", "Deixar ligado 24 horas na fábrica."], conferir: ["Nenhum fio, fonte ou emenda ao alcance das crianças.", "Tomada e disjuntor fora do mar de bolinhas."] },
  policarbonato: { nome: "Tubo de policarbonato transparente", esp: "parede de 3 mm", kg: 3.6, etapa: "descidas", como: ["Cortar no comprimento da folha e lixar as pontas até ficarem lisas.", "Colar as luvas de emenda e as abraçadeiras forradas de borracha."], conferir: ["Uma bolinha solta em cima sai embaixo sem parar.", "Nenhuma ponta cortante nem trinca."] },
  bolinhas: { nome: "Bolinhas de polietileno", esp: "7 cm, atóxicas", kg: 22, volume: 1, etapa: "", como: ["Comprar nas cores do projeto, com laudo de atóxica.", "Lavar antes de encher."], conferir: ["Quantidade por cor.", "Nenhuma bolinha rachada."] },
  areia: { nome: "Areia lavada de quartzo", esp: "grão médio, lavada e seca", kg: 1500, volume: 1, etapa: "", como: ["Comprar em sacos, lavada e peneirada, com laudo.", "Forrar o fundo com manta antes de encher."], conferir: ["Peso no piso do imóvel conferido antes de encher.", "Sem pedra nem pó."] },
  cama: { nome: "Quadro de aço, lona de salto e molas", esp: "quadro de tubo e lona de polipropileno", kg: 20, etapa: "metal", como: ["Soldar e pintar o quadro.", "Prender a lona com as molas em cruz e cobrir com a proteção."], conferir: ["Molas cobertas em toda a volta.", "Lona sem rasgo nem costura solta."] },
};
const bola = (D) => (PI / 6) * D ** 3, disco = (D) => (PI / 4) * D * D, cil = (D, A) => PI * D * A, rampa = (d) => h2(d.comprimento, d.altura);
/** Os cavaletes de tubo embaixo da descida comprida: o alto só segura o primeiro trecho (3 m no escorregador e na escada, 1,20 m na pista de boia). */
export const cavaletesDe = (tipo, d) => { const v = { escorregador_largo: 3, escada_colorida: 3, pista_boia: 1.2 }[tipo]; return v ? Math.max(0, Math.ceil((d.comprimento + (d.freio || 0)) / v - 0.01) - 1) : 0; };
/** O caminho do tubo em curva, por alto: desce a altura e anda a planta. */
export const compridoDoTubo = (d) => 1.12 * h2(d.altura, h2(d.profundidade * 1.05, d.largura * 0.75));

/**
 * O cadastro das peças do mundo: [letra da marca, nome de fábrica, material, processo da montagem, medida(d), opções].
 * `medida(d)` é a superfície em m² (ou o volume em m³). Processos da montagem: borda, casca, descidas, ligacao, guarda, cerco, soltos, eletrica, encher.
 */
export const MUNDO = {
  mar_bolinhas: ["B", "Mar de bolinhas", "bolinhas", "encher", (d) => d.largura * d.profundidade * d.altura, { prende: "Solto, dentro da borda." }],
  borda_macia: ["E", "Borda macia", "espuma", "borda", (d) => d.largura * d.profundidade * d.altura, { partes: (d) => Math.ceil(d.largura / 2), prende: "Sapata de compensado de 15 mm por dentro, presa ao piso com fita ou bucha, e velcro entre os trechos.", dentro: "caixa de compensado de 15 mm" }],
  canto_macio: ["E", "Canto da borda", "espuma", "borda", (d) => d.largura * d.profundidade * d.altura, { prende: "Encaixado entre os dois trechos da borda, com velcro e sapata presa ao piso.", dentro: "caixa de compensado de 15 mm" }],
  gradil: ["A", "Gradil da borda", "tubo", "cerco", (d) => d.largura * d.altura, { esc: 1, partes: (d) => Math.ceil(d.largura / 1.7), prende: "Montantes de tubo a cada 1,70 m no máximo, com sapata de aço aparafusada na caixa da borda e no piso.", dentro: "quadro de tubo de 38 mm com rede de poliamida, malha de 4,5 cm" }],
  entrada_mar: ["D", "Entrada com degraus e portãozinho", "painel", "borda", (d) => d.largura * (d.profundidade + 2 * d.altura) + 2 * d.profundidade * d.altura, { esc: 1, partes: 2, prende: "Base antiderrapante presa ao piso e encostada nas duas pontas da borda; portão com mola que fecha sozinho.", dentro: "três degraus de compensado com espuma e folha do portão em PEAD de 18 mm" }],
  degrau_mar: ["E", "Degrau da entrada", "espuma", "borda", (d) => d.largura * d.profundidade * d.altura * 0.75, { prende: "Base antiderrapante e velcro na borda." }],
  chao_areia: ["B", "Praia de areia", "areia", "encher", (d) => d.largura * d.profundidade * d.altura * 0.85, { prende: "Solta, dentro da borda." }],
  caixa_areia: ["E", "Caixa da praia de areia", "espuma", "borda", (d) => 2 * (d.largura + d.profundidade) * 0.25 * d.altura, { prende: "Borda presa ao piso; fundo forrado com manta.", dentro: "areia lavada até 25 cm" }],
  portal_arcos: ["M", "Portal de arcos", "chapa", "casca", (d) => d.largura * d.altura * 1.15, { esc: 1, partes: 4, prende: "Sapata de aço em cada pé, aparafusada no piso, e quadro de tubo por dentro do arco.", dentro: "quadro de tubo e chapa curva de 6 mm" }],
  arco_boca: ["M", "Arco da boca do escorregador", "chapa", "casca", (d) => d.largura * d.altura * 0.6, { prende: "Parafusado nos pés e na travessa do andar." }],
  arco_fachada: ["M", "Arco da fachada", "chapa", "casca", (d) => d.largura * d.altura * 0.7, { prende: "Parafusado nos pés e na travessa do andar." }],
  casa_cupula: ["G", "Casa em cúpula", "fibra", "casca", (d) => 0.9 * PI * d.largura * d.altura, { esc: 1, partes: 4, prende: "Aba no piso com sapatas a cada 60 cm; os gomos se aparafusam por dentro.", dentro: "costelas de tubo de 25 mm" }],
  cabine_redonda: ["G", "Cabine redonda", "fibra", "casca", (d) => cil(d.diametro, d.altura) * 0.75 + disco(d.diametro), { esc: 1, partes: 3, prende: "Aba aparafusada no quadro de travessas do andar.", dentro: "anel de tubo em cima e embaixo; janelas de policarbonato de 4 mm" }],
  disco_voador: ["G", "Nave", "fibra", "casca", (d) => disco(d.diametro) * 2.4, { esc: 1, partes: 6, prende: "Seis braços de tubo presos nos pés da mesa; as fatias se aparafusam por dentro.", dentro: "seis braços de tubo e gaiola de tubo curvo" }],
  nave_chuva: ["G", "Nave giratória", "fibra", "casca", (d) => disco(d.diametro) * 2.4 + cil(d.galeria * 2, Math.max(0.5, d.altura - d.piso)), { esc: 1, partes: 8, prende: "O anel fixo da galeria se aparafusa nas travessas do andar; o disco que gira roda sobre roletes nesse anel, com a tampa por fora.", dentro: "anel de tubo calandrado, roletes, disco em oito fatias de fibra, tubo transparente e funil" }],
  passagem: ["U", "Passagem com soleira", "espuma", "ligacao", (d) => (2 * d.altura + 2 * d.largura) * d.comprimento * 0.05, { esc: 1, prende: "Soleira de chapa de aço de 3 mm sobre as duas travessas, coberta de espuma; moldura aparafusada na casca, dos dois lados.", dentro: "soleira de aço, moldura de compensado de 15 mm e manga de lona" }],
  luva_macia: ["O", "Luva macia do pé", "espuma", "guarda", (d) => (disco(d.diametro) - 0.0048) * d.altura, { prende: "Vestida no tubo e fechada com zíper escondido atrás." }],
  toca_redonda: ["N", "Toca redonda", "lona", "casca", (d) => cil(d.diametro, d.altura) * 0.8, { esc: 1, prende: "Anel de tubo preso nas travessas em cima e anel no piso, por baixo das bolinhas.", dentro: "dois anéis de tubo e portas em arco com a borda de espuma" }],
  varal: ["N", "Varal de bandeirinhas", "lona", "guarda", (d) => d.comprimento * 0.3, { prende: "Cabo de aço fino com mola, preso em dois mastros fora do alcance da mão." }],
  robo: ["G", "Robô", "fibra", "casca", (d) => 1.7 * (d.largura * 0.7 + d.profundidade) * d.altura, { esc: 1, partes: 6, prende: "Pernas vestidas nos pés da mesa e corpo aparafusado nas travessas do andar.", dentro: "quadro de tubo no corpo e na cabeça" }],
  vulcao: ["G", "Vulcão de escalar", "fibra", "casca", (d) => 1.05 * PI * ((d.diametro + d.topo) / 2) * h2((d.diametro - d.topo) / 2, d.altura), { esc: 1, partes: 8, prende: "Gomos parafusados entre si, no piso e no anel do topo.", dentro: "costelas de tubo sob cada gomo, agarras com porca de garra a cada 45 cm" }],
  barco: ["G", "Barco", "fibra", "casca", (d) => 1.3 * d.altura * (d.profundidade + d.largura * 0.6), { esc: 1, partes: 5, prende: "Costado aparafusado nos pés e nas travessas do convés.", dentro: "cavernas de compensado de 18 mm" }],
  cabine_tubo: ["G", "Cabine do tobogã", "fibra", "casca", (d) => 2 * (d.largura + d.profundidade) * d.altura * 0.75 + d.largura * d.profundidade, { partes: 2, prende: "Aba aparafusada no quadro de travessas do andar." }],
  saia_redonda: ["N", "Saia redonda", "lona", "casca", (d) => cil(d.diametro, d.altura) * 0.75, { prende: "Anel de tubo em cima e ilhoses no piso." }],
  tunel_giro: ["M", "Túnel em espiral", "chapa", "casca", (d) => 2 * (d.largura * d.altura - disco(d.diametro)) + cil(d.diametro, d.profundidade), { esc: 1, prende: "As duas bocas presas ao piso; o tubo encaixa entre elas.", dentro: "tubo de fibra de 5 mm" }],
  tubo_curvo: ["S", "Tobogã em S", "fibra", "descidas", (d) => cil(d.diametro, compridoDoTubo(d)), { esc: 1, partes: 6, prende: "Boca aparafusada na cabine e pés de tubo em cada emenda.", dentro: "flanges de 5 cm com parafuso para fora" }],
  escorregador_largo: ["S", "Escorregador de pistas", "fibra", "descidas", (d) => d.largura * rampa(d) * 1.35, { esc: 1, partes: 3, prende: "Aba do alto aparafusada na travessa da frente; pé apoiado no piso.", dentro: "longarinas de tubo sob cada divisa de pista" }],
  pista_boia: ["S", "Pista de boia", "fibra", "descidas", (d) => d.largura * (rampa(d) + d.freio) * 1.25, { esc: 1, partes: 5, prende: "Aba do alto na travessa da frente e cavaletes de tubo a cada 1,20 m.", dentro: "longarinas e cavaletes de tubo; freio em tapete áspero" }],
  escada_colorida: ["D", "Escada colorida", "painel", "guarda", (d) => d.largura * (d.comprimento + d.altura) + d.comprimento * d.altura, { esc: 1, prende: "Longarinas de tubo aparafusadas na travessa do andar e no piso.", dentro: "duas longarinas de tubo 60 × 80" }],
  escada_corda: ["R", "Escada de corda", "corda", "guarda", (d) => d.largura * d.altura, { prende: "Olhal no alto e no piso, esticada." }],
  balaustrada: ["A", "Guarda-corpo", "tubo", "guarda", (d) => d.largura * d.altura, { prende: "Sapata aparafusada na travessa, a cada 1,20 m no máximo.", esc: 1 }],
  rede_redonda: ["R", "Rede redonda da subida", "rede", "guarda", (d) => cil(d.diametro, d.altura) * 0.8, { prende: "Amarrada em dois anéis de tubo, em cima e no piso." }],
  rede_suspensa: ["R", "Teia suspensa", "corda", "guarda", (d) => d.largura * d.profundidade, { esc: 1, prende: "Cabos com esticador nas quatro colunas; olhal com trava.", dentro: "cabo de aço de 8 mm encapado na borda" }],
  tunel_fitas: ["U", "Túnel de fitas", "lona", "casca", (d) => 2.6 * d.altura * d.comprimento, { prende: "Arcos de tubo aparafusados nas travessas da ponte; fitas no arco, com velcro que solta ao puxar.", dentro: "arcos de tubo de 32 mm a cada 42 cm e tela de proteção por fora" }],
  telao: ["X", "Telão de acertar", "eletrica", "eletrica", (d) => d.largura * d.altura, { esc: 1, prende: "Gabinete preso ao piso e à parede ou a dois montantes de aço.", dentro: "tela ou projetor, sensor de toque e fonte" }],
  chafariz: ["X", "Chafariz de bolinhas", "eletrica", "eletrica", (d) => cil(d.diametro * 0.6, 1.1) * 0.6, { prende: "Base com lastro e parafuso no piso; soprador do lado de fora do mar.", dentro: "soprador e tubo de acrílico" }],
  coluna_doce: ["O", "Coluna doce", "espuma", "soltos", (d) => disco(d.diametro) * d.altura * 0.75, { esc: 1, prende: "Tubo de aço por dentro, com sapata aparafusada no piso.", dentro: "tubo de aço central" }],
  palmeira: ["O", "Palmeira", "espuma", "soltos", (d) => disco(d.diametro) * d.altura + 0.12, { esc: 1, prende: "Tubo de aço por dentro, com sapata aparafusada no piso.", dentro: "tubo de aço central; folhas de lona com alma de fibra" }],
  guarda_sol: ["W", "Guarda-sol gigante", "lona", "soltos", (d) => disco(d.largura) * 1.4, { esc: 1, prende: "Mastro com sapata aparafusada no piso, ou pendurado na laje.", dentro: "mastro e braços de tubo; luz em baixa tensão" }],
  lagarta: ["O", "Bicho macio de montar", "espuma", "soltos", (d) => (PI / 4) * d.altura * d.largura * d.comprimento * 0.8, { prende: "Velcro na base, por baixo das bolinhas." }],
  bolao: ["O", "Bolão de rolar", "espuma", "soltos", (d) => bola(d.diametro), { prende: "Solto." }],
  carrossel: ["W", "Carrossel", "fibra", "soltos", (d) => disco(d.diametro) * 2.6 + d.lugares * 0.9, { esc: 1, partes: 6, prende: "Base nivelada e chumbada no piso, com o motor embaixo.", dentro: "eixo, rolamento, motorredutor e inversor com parada suave (projeto mecânico próprio)" }],
  cabine_tambor: ["G", "Cabine da torre tambor", "fibra", "casca", (d) => cil(d.diametro, d.altura) * 0.8 + disco(d.diametro) * 1.2, { esc: 1, partes: 4, prende: "Aba aparafusada no quadro de travessas do andar.", dentro: "anel de tubo em cima e embaixo" }],
  colunas_curvas: ["G", "Colunas curvas da torre", "fibra", "casca", (d) => Math.round(d.quantidade) * cil(0.21, d.altura * 1.05), { partes: 4, prende: "Vestem os pés: sapata aparafusada no piso e parafuso na travessa.", dentro: "meia-cana dupla de fibra com fita de LED" }],
  tubo_helice: ["S", "Tobogã helicoidal", "fibra", "descidas", (d) => cil(d.diametro, h2(d.altura, 2 * PI * d.raio * d.voltas + h2(d.xe - d.xc, d.ze - d.zc)) * 1.1), { esc: 1, partes: 10, prende: "Boca aparafusada na cabine, mastro central com três braços e pé na saída.", dentro: "gomos com flange de 5 cm e mastro de aço" }],
  tunel_aros: ["U", "Túnel no ar", "rede", "casca", (d) => cil(d.diametro, d.comprimento) * 1.4, { esc: 1, prende: "Aros aparafusados nas duas travessas da ponte e nas duas torres.", dentro: "aros de tubo de 32 mm a cada 42 cm e piso de espuma" }],
  tunel_luz: ["X", "Túnel de luz", "eletrica", "eletrica", (d) => 2 * d.profundidade * d.altura + 2 * d.largura * d.altura - 2 * disco(d.diametro), { esc: 1, partes: 4, prende: "Caixa presa ao piso; luz de emergência com bateria.", dentro: "fita de LED de 24 V atrás de acrílico e quadro de tubo" }],
  arvore_casulos: ["W", "Árvore de casulos", "fibra", "soltos", (d) => cil(0.75, 1) + d.casulos * 2.4, { esc: 1, partes: 5, prende: "Base chumbada no piso; cada casulo com dois pontos de fixação e giro travado.", dentro: "tronco e galhos de tubo de aço, um por casulo" }],
  castelo_redondo: ["G", "Castelo redondo", "fibra", "casca", (d) => cil(d.diametro, d.altura) * 0.85, { esc: 1, partes: 8, prende: "Gomos aparafusados entre si e no quadro de travessas do andar.", dentro: "anel de tubo no piso, no andar e no topo; janelas de policarbonato" }],
  percurso_cordas: ["R", "Percurso de cordas", "rede", "soltos", (d) => (d.largura + d.profundidade) * 2.2, { esc: 1, partes: 8, soma: (d) => 4 * Math.PI * 0.43 ** 2 * d.piso * 36 + (4 * Math.hypot(d.largura / 2 - 0.5, d.profundidade / 2 - 0.5, d.bico - d.altura) + d.bico) * 3.2, prende: "Cada peça pendurada na travessa de cima por abraçadeira e destorcedor.", dentro: "cordas de 16 mm, quatro ilhas de espuma, mastro e braços de tubo e grampos escondidos" }],
  trenzinho: ["W", "Trenzinho", "fibra", "soltos", (d) => d.comprimento * (d.largura * 2 + d.altura * 2), { esc: 1, partes: 4, prende: "Base chumbada no piso, com as rodas protegidas.", dentro: "chassi de tubo de aço, piso de espuma e motorredutor das rodas" }],
  camas_petala: ["L", "Camas em pétala", "cama", "soltos", (d) => d.largura * d.profundidade, { esc: 1, prende: "Quadro nivelado no piso, com pés reguláveis.", dentro: "uma cama redonda por pétala e plataforma de espuma" }],
};

/* ---------------------------------------------------------------- o que ainda não tem cadastro */
const ACENTOS = { arvore: "árvore", aviao: "avião", balao: "balão", bolao: "bolão", cupula: "cúpula", dragao: "dragão", helice: "hélice", leao: "leão", luminaria: "luminária", onibus: "ônibus", passaro: "pássaro", petala: "pétala", robo: "robô", telao: "telão", tubarao: "tubarão", tunel: "túnel", vulcao: "vulcão", colmeia: "colmeia", ceu: "céu", sofa: "sofá", cafe: "café", macico: "maciço", po: "pó", polvo: "polvo", cha: "chá", chao: "chão", trem: "trem", vagao: "vagão", gaviao: "gavião", violao: "violão", tambor: "tambor", arcoiris: "arco-íris", agua: "água", algodao: "algodão", limao: "limão", melao: "melão", mamao: "mamão", foguetao: "foguetão", girafa: "girafa", espacial: "espacial", macio: "macio", "oculos": "óculos" };
const nomeDoTipo = (t) => { const s = t.split("_").map((p) => ACENTOS[p] || p).join(" "); return s.charAt(0).toUpperCase() + s.slice(1); };
const cx = (d) => { const l = d.largura ?? d.comprimento ?? d.diametro ?? 0.5, p = d.profundidade ?? (d.comprimento && d.largura ? d.comprimento : d.diametro) ?? 0.2, a = d.altura ?? d.espessura ?? 0.3; return [l, p, a]; };
const PISTAS = [ // a palavra no nome do tipo diz o material
  [/rede|teia|corda|trama/, "R", "corda", "guarda", ([l, p, a]) => l * Math.max(p, a), 1],
  [/telao|painel_led|luz|led|neon|lampada|projetor|tela_/, "X", "eletrica", "eletrica", ([l, , a]) => l * a, 1],
  [/escorrega|tobog|tubo|rampa|descida|pista/, "S", "fibra", "descidas", ([l, p, a]) => 1.3 * l * h2(p, a), 1],
  [/escada|degrau/, "D", "painel", "guarda", ([l, p, a]) => l * (p + a) + p * a, 1],
  [/gradil|portao/, "A", "tubo", "cerco", ([l, , a]) => l * a, 1], [/passagem|soleira|boca_alta/, "U", "espuma", "ligacao", ([l, p, a]) => (2 * a + 2 * l) * p * 0.05, 1],
  [/guarda|grade|corrimao|gaiola/, "A", "tubo", "guarda", ([l, , a]) => l * a, 1],
  [/almofada|espuma|macio|borda|puff|bola|bichinho|bloco/, "O", "espuma", "soltos", ([l, p, a]) => l * p * a * 0.7, 0],
  [/placa|painel|arco|fachada|porta|letreiro|cerca|moldura|janela|chapa|recorte/, "M", "chapa", "casca", ([l, , a]) => l * a, 0],
  [/lona|toldo|cortina|bandeira|faixa|tecido|vela/, "N", "lona", "casca", ([l, p, a]) => l * Math.max(p, a), 0],
];
const pequena = ([l, p, a]) => Math.max(l, p, a) < 1.05;
/** O cadastro de um tipo do mundo, conhecido ou não: { letra, nome, material, processo, medida, op }. */
export function cadastroDe(tipo, d) {
  const c = MUNDO[tipo] || FABRICA_DAS_PELES[tipo]; if (c) return { letra: c[0], nome: c[1], material: c[2], processo: c[3], medida: c[4](d), op: c[5] || {}, novo: false };
  const q = cx(d), p = PISTAS.find(([r]) => r.test(tipo));
  if (p) return { letra: p[1], nome: nomeDoTipo(tipo), material: p[2], processo: p[3], medida: p[4](q), op: { esc: p[5] || q[2] > 1.2 ? 1 : 0, prende: "Fixação a definir na folha de detalhe." }, novo: true };
  // o resto é forma: grande vai em fibra com estrutura por dentro, pequena é espuma
  const [l, w, a] = q; return pequena(q) ? { letra: "O", nome: nomeDoTipo(tipo), material: "espuma", processo: "soltos", medida: l * w * a * 0.6, op: { prende: "Velcro na base ou sapata escondida." }, novo: true } : { letra: "G", nome: nomeDoTipo(tipo), material: "fibra", processo: "casca", medida: 1.5 * (l + w) * a, op: { esc: 1, partes: Math.max(2, Math.ceil(Math.max(l, w) / 1.2)), prende: "Fixação a definir na folha de detalhe.", dentro: "estrutura interna de tubo" }, novo: true };
}

/* ---------------------------------------------------------------- as peças de sempre (brinquedão, casa e parque) */
/** Pela letra da marca: [material, superfície ou volume, como prende]. */
const caixaDe = (d) => { const [l, p, a] = cx(d); return l * p * a; }, frenteDe = (d) => { const [l, p, a] = cx(d); return l * Math.max(a, d.altura ? 0 : p); }, plantaDe = (d) => { const [l, p] = cx(d); return l * p; };
const DE_SEMPRE = {
  P: ["painel", plantaDe, "Apoiado no quadro de travessas e aparafusado por baixo."], R: ["rede", frenteDe, "Amarrada em toda a volta, a cada 15 a 20 cm."], J: ["painel", frenteDe, "Aparafusado nos dois lados, em abraçadeira."], N: ["chapa", frenteDe, "Aparafusado na travessa, com arruela larga."],
  H: ["lona", (d) => plantaDe(d) * 1.4, "Encaixado no quadro do topo."], S: ["fibra", (d) => { const [l, p, a] = cx(d); return 1.3 * (d.largura && d.comprimento ? d.largura : Math.min(l, p, 1)) * h2(d.comprimento || p, a) * (d.diametro ? 2.4 : 1); }, "Boca aparafusada no andar e pé apoiado no piso."], U: ["rede", (d) => 2.4 * plantaDe(d), "Preso nos quadros das duas pontas."],
  B: ["espuma", (d) => { const [l, p, a] = cx(d); return 2 * (l + p) * 0.12 * a; }, "Borda presa ao piso; o recheio entra por último."], L: ["cama", plantaDe, "Quadro apoiado nos pés e preso às travessas."], D: ["espuma", (d) => caixaDe(d) * 0.6, "Base antiderrapante, presa ao piso."], V: ["espuma", (d) => plantaDe(d) * Math.min(0.1, d.espessura || d.altura || 0.04), "Colado ou com velcro no piso."],
  O: ["espuma", (d) => caixaDe(d) * 0.6, "Preso na travessa com cinta, nunca na rede."], Q: ["tubo", (d) => frenteDe(d) * 0.7, "Sapata aparafusada no piso ou na travessa."], W: ["tubo", (d) => frenteDe(d), "Preso só em travessa, com abraçadeira e porca travante."], X: ["eletrica", (d) => 0.02 * (d.largura || d.comprimento || 1), "Em perfil de alumínio, com fonte em baixa tensão."], Y: ["chapa", (d) => 2.2 * frenteDe(d), "Presa ao piso e entre os painéis."], K: ["painel", (d) => plantaDe(d) * 1.2, "Aparafusada nas duas inclinadas."],
};
/** Todo peso tem um teto honesto: arredonda para 1 kg até 50 e para 5 kg daí em diante. */
const redondo = (v) => (v < 1 ? Math.max(0.2, Math.round(v * 10) / 10) : v < 50 ? Math.round(v) : Math.round(v / 5) * 5);
/** A ficha de uma peça do modelo: { material, nome, esp, como, conferir, prende, dentro, peso (com `op.soma`: o que é de outro material), superficie, volume, partes, escultural, novo }. */
export function fichaDaPeca({ tipo, d, marca, mundo }) {
  let mat, med, op;
  if (mundo) { const c = cadastroDe(tipo, d); mat = c.material; med = c.medida; op = { ...c.op, novo: c.novo }; } else { const s = DE_SEMPRE[(marca || "Z")[0]] || DE_SEMPRE.O; mat = s[0]; med = s[1](d); op = { prende: s[2] }; }
  const M = MATERIAIS[mat], cav = mundo ? cavaletesDe(tipo, d) : 0, dentro = op.esc ? 1.35 : 1; // o quadro por dentro pesa cerca de um terço da casca
  return { material: mat, nome: M.nome, esp: M.esp, como: M.como, conferir: M.conferir, prende: (op.prende || "") + (cav && tipo !== "pista_boia" ? ` ${cav === 1 ? "Um cavalete de tubo" : `${cav} cavaletes de tubo`} no meio do vão.` : ""), cavaletes: cav, dentro: op.dentro || "", peso: redondo(med * M.kg * dentro + (op.soma ? op.soma(d) : 0)), superficie: M.volume ? 0 : med, volume: M.volume ? med : 0, partes: Math.max(1, typeof op.partes === "function" ? op.partes(d) : op.partes || 1), escultural: !!op.esc, novo: !!op.novo };
}
/** Quantas bolinhas de 7 cm enchem o mar (umas 3.200 por m³). */
export const bolinhasDe = (d) => Math.round((d.largura * d.profundidade * d.altura * 3200) / 100) * 100;
/** Quem carrega: duas pessoas até 50 kg, quatro até 100 kg, talha daí para cima. */
export const quemCarrega = (kg) => (kg <= 25 ? "1 pessoa" : kg <= 50 ? "2 pessoas" : kg <= 100 ? "4 pessoas" : "talha ou guincho");
