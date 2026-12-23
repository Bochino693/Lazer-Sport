/* ======================================================================
   O MUNDO DE BOLINHAS, na mesma lógica dos blocos (blocos.js): uma malha de
   módulos de 1 m e uma lista de { t, x, z, w, d, vira, feitio, cor }. Onde
   não há bloco é o mar de bolinhas; em volta corre a borda macia, e a
   entrada é o portal. Um bloco sozinho na sala fica sem mar.

   As formas (casa em cúpula, cápsula, nave, robô, vulcão, tubo em S...) são
   desenho próprio da fábrica, nascidas do repertório que o dono juntou
   (arquiteto/repertorio.py). Tudo que tem andar fica sobre pés e travessas
   de verdade, com a subida dentro: a casca é acabamento e não segura nada.

   Só cálculo: blocos.js junta estes blocos aos outros e o motor roda num
   Worker. As formas de formas.js entram na mesma lista.
   ====================================================================== */
import { FORMAS_A_MAIS, NOMES_DOS_FEITIOS_A_MAIS, MONTAR_FORMA } from "./formas.js";
const a3 = (v) => Math.round(v * 1000) / 1000, m2c = (v) => (Math.round(v * 100) / 100).toFixed(2).replace(".", ","), entre = (v, a, b) => Math.max(a, Math.min(b, v));
export const MEDIDAS_DO_MUNDO = { coluna: 0, modulo: 1, menor: 0.86, maior: 1.2, mar: 0.45, borda: 0.3, pe: 0.09, trave: 0.08, tubo: [0.06, 0.08] };

/**
 * `alta`: tem andar; `desce`: a chegada precisa do mar livre na frente; `heroi`: serve de peça principal; `grande`: toma a cena, um por vista;
 * `vira`: tem lado; `passa`: anda-se por dentro ou por baixo; `fechado`: tapa a vista de quem entra; `encosta`: só na beira, virado para dentro;
 * `solta`: joga bolinha (pede rede na borda); `seco`: o mar abre em volta dele. Lá em cima: `bocas`, os lados em que o andar abre para uma passagem; `casas`, em que módulo do lado
 * (contado do fundo ou da esquerda; negativo, do fim); `escada`: "fixa" fica sempre, "dentro" sai quando o circuito já tem outra; `completo`: sobe e desce sozinho.
 */
export const BLOCOS_DO_MUNDO = {
  portal: { nome: "Portal de arcos", w: 2, d: 1, min: [2, 1], max: [4, 4], icone: "bi-door-open", cor: "#f4b740", vira: 1, padrao: "frente", feitios: ["arcos", "luzes", "urso", "flor", "leque", "monstro", "nota"], passa: 1, sub: "a entrada do mar, com degrau" },
  cupula: { nome: "Casa em cúpula", w: 3, d: 3, min: [2, 2], max: [4, 4], icone: "bi-house-heart", cor: "#a593dc", vira: 1, padrao: "frente", heroi: 1, feitios: ["bicho", "relogio", "babado", "cogumelo"], fechado: 1, sub: "casinha redonda com porta e janelas" },
  capsula: { nome: "Torre cápsula", w: 2, d: 2, min: [2, 2], max: [3, 3], icone: "bi-capsule-pill", cor: "#6d4bd0", alta: 1, heroi: 1, feitios: ["janelas", "xadrez", "coroa"], bocas: ["frente", "dir", "tras", "esq"], casas: "meio", escada: "dentro", sub: "cabine redonda no alto, com subida por dentro" },
  nave: { nome: "Nave", w: 4, d: 4, min: [3, 3], max: [6, 6], icone: "bi-disc", cor: "#8f97a8", alta: 1, heroi: 1, grande: 1, bocas: ["frente", "dir", "tras", "esq"], casas: "meio", escada: "dentro", sub: "disco voador sobre pés, com gaiola no topo" },
  robo: { nome: "Robô", w: 3, d: 2, min: [3, 2], max: [4, 3], icone: "bi-robot", cor: "#f28a1c", alta: 1, vira: 1, padrao: "frente", heroi: 1, bocas: ["dir", "tras", "esq"], casas: { esq: [0], dir: [0], tras: "meio" }, escada: "fixa", sub: "passa por baixo e olha pela barriga" },
  vulcao: { nome: "Vulcão de escalar", w: 5, d: 5, min: [4, 4], max: [8, 8], icone: "bi-triangle", cor: "#f0641a", alta: 1, vira: 1, padrao: "frente", heroi: 1, feitios: ["lava", "faixas", "gomos"], grande: 1, completo: 1, escada: "fixa", sub: "sobe pelas agarras e desce de escorregador" },
  pistas: { nome: "Escorregador de pistas", w: 4, d: 4, min: [3, 4], max: [7, 6], icone: "bi-graph-down", cor: "#f6f1ea", alta: 1, desce: 1, vira: 1, padrao: "frente", heroi: 1, feitios: ["ondas", "reto"], completo: 1, bocas: ["dir", "tras", "esq"], casas: { esq: [0], dir: [0] }, escada: "fixa", sub: "largo, cai no mar de bolinhas" },
  tubo: { nome: "Tobogã em S", w: 3, d: 4, min: [3, 4], max: [4, 5], icone: "bi-tornado", cor: "#16181d", alta: 1, desce: 1, vira: 1, padrao: "frente", heroi: 1, feitios: ["listras", "bolinhas", "liso"], completo: 1, bocas: ["tras", "esq"], casas: { tras: [0], esq: [0] }, escada: "dentro", sub: "tubo em curva, da cabine até as bolinhas" },
  sacada: { nome: "Sacada com arcos", w: 5, d: 2, min: [4, 2], max: [12, 3], icone: "bi-bank", cor: "#e8502a", alta: 1, vira: 1, padrao: "frente", bocas: ["dir", "tras"], casas: { dir: [0], tras: [-1, -2] }, escada: "fixa", sub: "andar de cima, escada e arcos embaixo" },
  ponte: { nome: "Ponte de fitas", w: 3, d: 1, min: [2, 1], max: [6, 6], icone: "bi-bezier2", cor: "#38bdf8", alta: 1, liga: 1, passa: 1, sub: "liga dois blocos altos" },
  teia: { nome: "Teia suspensa", w: 4, d: 4, min: [3, 3], max: [7, 7], icone: "bi-grid-3x3", cor: "#22c55e", alta: 1, livre: 1, feitios: ["palmeiras", "doces"], sub: "rede por cima das bolinhas" },
  chafariz: { nome: "Chafariz de bolinhas", w: 1, d: 1, min: [1, 1], max: [2, 2], icone: "bi-water", cor: "#ec4fa3", solta: 1, sub: "sopra as bolinhas para o alto" },
  telao: { nome: "Telão de acertar", w: 3, d: 1, min: [2, 1], max: [5, 5], icone: "bi-tv", cor: "#2563eb", vira: 1, padrao: "frente", encosta: 1, fechado: 1, solta: 1, sub: "jogo de mirar com as bolinhas" },
  bicho: { nome: "Bicho macio", w: 2, d: 1, min: [2, 1], max: [3, 3], icone: "bi-bug", cor: "#f2a93b", passa: 1, sub: "lagarta de espuma para montar" },
  doce: { nome: "Coluna doce", w: 1, d: 1, min: [1, 1], max: [1, 1], icone: "bi-lamp", cor: "#ffd23f", feitios: ["listras", "bolinhas", "palmeira"], sub: "macia; também veste pilar" },
  sombra: { nome: "Guarda-sol gigante", w: 3, d: 3, min: [2, 2], max: [5, 5], icone: "bi-umbrella", cor: "#f7a8c4", livre: 1, feitios: ["coracao", "nuvem", "cogumelo"], sub: "teto com luz por cima das bolinhas" },
  boia: { nome: "Pista de boia", w: 2, d: 7, min: [2, 6], max: [4, 12], icone: "bi-life-preserver", cor: "#d94fb0", alta: 1, vira: 1, padrao: "frente", heroi: 1, feitios: ["xadrez", "faixas"], completo: 1, escada: "fixa", sub: "desce sentado na boia e freia no fim" },
  barco: { nome: "Barco", w: 3, d: 4, min: [3, 3], max: [4, 6], icone: "bi-tsunami", cor: "#f2b233", alta: 1, vira: 1, padrao: "frente", heroi: 1, completo: 1, escada: "fixa", sub: "escada de um lado, chaminé no meio e descida do outro" },
  giro: { nome: "Túnel em espiral", w: 2, d: 2, min: [2, 1], max: [3, 5], icone: "bi-bullseye", cor: "#0fa3a3", vira: 1, padrao: "frente", passa: 1, fechado: 1, sub: "boca redonda com luzes, atravessa de lado a lado" },
  petala: { nome: "Camas em pétala", w: 4, d: 3, min: [3, 2], max: [6, 5], icone: "bi-flower1", cor: "#8fcfb0", passa: 1, seco: 1, sub: "camas redondas numa plataforma macia" },
  bolao: { nome: "Bolão", w: 1, d: 1, min: [1, 1], max: [2, 2], icone: "bi-circle", cor: "#f2849e", feitios: ["pontas", "orelhas"], passa: 1, sub: "bola gigante para rolar e abraçar" },
  areia: { nome: "Praia de areia", w: 3, d: 3, min: [2, 2], max: [8, 8], icone: "bi-bucket", cor: "#e2c48d", passa: 1, seco: 1, sub: "areia lavável com baldes e castelo" },
};
/** O nome próprio de cada brinquedo, o que acontece nele, o que a criança faz e o que a fábrica põe para isso acontecer. */
const v4 = (nome, faz, como, mecanismo) => ({ nome, faz, como, mecanismo }), VIDA = {
  portal: v4("Portal das Luzinhas", "As lâmpadas correm pelo arco e chamam para dentro.", "Sobe três degraus macios, passa pelo portãozinho e entra nas bolinhas.", "Fita de LED de baixa tensão com controlador de sequência; portão de mola que fecha sozinho; degraus que seguram as bolinhas."),
  cupula: { "": v4("Casa do Bicho Espião", "Os olhos em haste viram devagar, como se o bicho seguisse quem passa.", "Entra pela boca, espia pelas janelas redondas e brinca de casinha.", "Haste com motorredutor pequeno e fim de curso, fora do alcance da mão."), relogio: v4("Torre do Tempo", "Os ponteiros giram e as horas passam correndo.", "Entra pela porta, brinca de casinha e tenta parar o tempo batendo na hora certa.", "Mecanismo de relógio com motor de passo atrás do mostrador."), babado: v4("Casinha de Babado", "A bola do alto acende e apaga, como quem respira.", "Entra, monta a casinha e aparece na janela.", "LED de baixa tensão com variação lenta dentro da bola de fibra."), cogumelo: v4("Casa do Cogumelo", "As bolas claras do chapéu acendem uma por vez.", "Entra pelo pé do cogumelo e se esconde lá dentro.", "LED de baixa tensão atrás de cada bola, com controlador de sequência.") },
  capsula: { "": v4("Cápsula Periscópio", "O periscópio gira sozinho e mostra o mar inteiro.", "Chega pelo alto, olha no periscópio e escolhe para onde seguir.", "Periscópio de acrílico inquebrável sobre rolamento, com motorredutor lento e embreagem que solta se alguém segura."), coroa: v4("Cápsula Coroa", "A coroa de esferas roda em cima da cabine.", "Chega pelo alto, comanda a torre e segue para a próxima ligação.", "Anel sobre roletes com motorredutor, acima do alcance da mão.") },
  nave: v4("Nave Chuva de Bolinhas", "O disco gira devagar e solta as bolinhas em chuva por toda a volta.", "Chega pela ponte, joga bolinhas no funil do meio e vê a chuva cair no mar.", "Mesa giratória sobre roletes com motorredutor (3 a 5 voltas por minuto), soprador e tubo transparente que sobem as bolinhas, catorze bocas de saída no disco e sensor de presença. Motor e soprador a dimensionar."),
  robo: v4("Robô Porteiro", "Mexe a cabeça, pisca os olhos e gira as engrenagens do peito quando alguém chega.", "Sobe por dentro das pernas, comanda da barriga e sai lá em cima para a ponte.", "Pescoço com motorredutor e fim de curso, engrenagens de peito movidas a manivela pela criança e painel de LED de baixa tensão."),
  vulcao: { "": v4("Vulcão Acordado", "A lava desce acesa pela encosta e as bolinhas saltam da boca.", "Escala pelas agarras, puxa a corda da erupção e desce pelo escorregador.", "Soprador no miolo com tubo até a boca, fita de LED de baixa tensão atrás das línguas de lava e comando de corda. Soprador a dimensionar."), gomos: v4("Abóbora Gigante", "Solta bolinhas pelo talo, como sementes.", "Escala pelos gomos, puxa a corda e desce pelo escorregador.", "Soprador no miolo com tubo até o talo. Soprador a dimensionar."), faixas: v4("Montanha de Cores", "Solta bolinhas coloridas pelo topo.", "Escala pelas agarras, puxa a corda e desce pelo escorregador.", "Soprador no miolo com tubo até o topo. Soprador a dimensionar.") },
  pistas: v4("Pista da Largada", "As luzes do arco correm e dão a largada.", "Sobe pela escada ou chega pelo alto, escolhe a pista e aposta corrida até as bolinhas.", "Arco com LED de baixa tensão em sequência e botão de largada."),
  tubo: v4("Tobogã Rodopio", "As bolinhas descem pelo tubo junto com a criança e saem na boca.", "Entra na cabine, senta e desce as duas curvas até o mar.", "Tubo de fibra em gomos aparafusados; boca de alimentação de bolinhas na cabine."),
  sacada: v4("Sacada do Desfile", "As bandeirinhas balançam em cima dos arcos.", "Sobe a escada, atravessa a sacada e segue pelo alto.", "Varal de tecido antichama em cabo com mola."),
  ponte: v4("Ponte das Fitas", "As fitas balançam quando alguém passa.", "Atravessa de uma torre para a outra por dentro das fitas.", "Fitas curtas de tecido antichama, presas em cada arco com velcro que solta ao puxar, sem cordão atravessado; piso de chapa com manta."),
  teia: { "": v4("Teia das Palmeiras", "A rede cede e as folhas balançam com quem anda nela.", "Sobe pela escada de corda e atravessa engatinhando por cima do mar.", "Rede de corda de 12 mm com nós prensados, presa em quatro postes chumbados."), doces: v4("Teia dos Doces", "A rede cede a cada passo, entre quatro colunas de bala.", "Sobe pela escada de corda e atravessa engatinhando por cima do mar.", "Rede de corda de 12 mm com nós prensados, presa em quatro postes chumbados.") },
  chafariz: v4("Chafariz de Bolinhas", "Sobe as bolinhas pelo tubo e solta em volta, como água.", "Põe bolinhas na base, vê subir e fica embaixo da chuva.", "Soprador na base com grade de proteção, tubo de acrílico e prato de fibra. Soprador a dimensionar."),
  telao: v4("Telão da Mira", "Os alvos passeiam pela tela e acendem quando a bolinha acerta.", "Pega bolinhas do mar e joga nos alvos, sozinho ou em dupla.", "Projeção ou painel de LED atrás de policarbonato, com sensor de toque; a parte elétrica fica fora do mar."),
  bicho: v4("Lagarta Dorminhoca", "Respira devagar e mexe as antenas.", "Monta, abraça e escorrega pelos gomos.", "Espuma forrada; bolsa de ar pequena no meio, com bomba silenciosa."),
  doce: { "": v4("Coluna de Bala", "Os gomos do meio rodam quando a criança empurra.", "Gira os gomos, abraça e corre em volta.", "Gomos de espuma sobre buchas de nylon em volta do tubo."), palmeira: v4("Palmeira do Mar", "As folhas balançam de leve.", "Corre em volta e descansa na sombra.", "Folhas de EVA em haste flexível.") },
  sombra: { "": v4("Guarda-sol dos Corações", "Os corações acendem e o teto balança de leve.", "Descansa embaixo e brinca com a luz.", "LED de baixa tensão atrás de acrílico leitoso; mastro chumbado."), nuvem: v4("Nuvem Acesa", "A luz da nuvem cresce e diminui, como quem respira.", "Descansa embaixo e brinca com a luz.", "LED de baixa tensão com variação lenta atrás de tecido."), cogumelo: v4("Cogumelo Gigante", "O chapéu balança de leve.", "Descansa embaixo, longe da correria.", "Chapéu de espuma em mastro chumbado, com mola no topo.") },
  boia: v4("Pista das Boias", "As luzes descem pela pista e mostram o caminho.", "Sobe, senta na boia, desce e freia sozinho no fim.", "Pista de fibra com trecho de freio em manta; semáforo de largada para o monitor."),
  barco: v4("Barco da Travessia", "O leme gira e a chaminé solta fumacinha de espuma.", "Sobe a bordo pela escada, comanda o leme e desce pelo outro lado.", "Leme sobre rolamento com freio; nuvens de espuma em mola."),
  giro: v4("Túnel Rodamoinho", "A espiral gira em volta de quem atravessa.", "Atravessa pela passarela parada enquanto o túnel roda.", "Cilindro sobre roletes com motorredutor lento, passarela fixa no meio e parada de emergência. Motor a dimensionar."),
  petala: v4("Jardim que Pula", "O miolo de cada flor sobe e desce.", "Pula de flor em flor, uma criança por cama.", "Cama elástica embutida em plataforma macia de 40 cm de borda."),
  bolao: v4("Bolão Bambo", "Balança e volta sempre para o lugar.", "Empurra, abraça e sobe em cima.", "Bola de espuma com peso na base."),
  areia: v4("Praia do Moinho", "O moinho roda quando a criança joga areia.", "Enche o balde, joga no moinho e faz castelo.", "Moinho de plástico rígido sobre bucha; areia lavada ou bolinha de cedro."),
};
Object.assign(BLOCOS_DO_MUNDO, FORMAS_A_MAIS);
for (const k of Object.keys(BLOCOS_DO_MUNDO)) Object.assign(BLOCOS_DO_MUNDO[k], { camada: 0, fam: "mundo" }, VIDA[k] ? { vida: VIDA[k] } : {});
/** A vida do bloco: { nome, faz, como, mecanismo }. */
export function vidaDe(b) { const B = b && BLOCOS_DO_MUNDO[b.t], v = B && B.vida; if (!v) return null; return v.nome ? v : v[b.feitio || (B.feitios || [""])[0]] || v[""] || Object.values(v)[0] || null; }
export const NOMES_DOS_FEITIOS = { arcos: "Arcos", luzes: "Com lâmpadas", urso: "Urso", bicho: "Bicho de olhos", relogio: "Torre do relógio", babado: "Telhado de babado", cogumelo: "Cogumelo", janelas: "Janelas", xadrez: "Xadrez", coroa: "Coroa", lava: "Lava", faixas: "Faixas", gomos: "Gomos de abóbora", ondas: "Em ondas", reto: "Reto", listras: "Listras", bolinhas: "Bolinhas", liso: "Liso", palmeiras: "Palmeiras", palmeira: "Palmeira", doces: "Colunas doces", coracao: "Corações", nuvem: "Nuvem", pontas: "De pontinhas", orelhas: "Com orelhas", flor: "Flores", leque: "Leque de penas", monstro: "Boca de monstrinho", nota: "Notas musicais", ...NOMES_DOS_FEITIOS_A_MAIS };
export const MARES = { "": "Mar de bolinhas", areia: "Areia", macio: "Piso macio" };
export const QUER_NO_MUNDO = Object.fromEntries(Object.keys(BLOCOS_DO_MUNDO).filter((k) => k !== "portal" && !BLOCOS_DO_MUNDO[k].liga).map((k) => [k, BLOCOS_DO_MUNDO[k].nome]));

const LADO = { frente: 0, dir: 90, tras: 180, esq: 270 }, PASSO = { dir: [1, 0], esq: [-1, 0], frente: [0, 1], tras: [0, -1] }, dados = (t) => BLOCOS_DO_MUNDO[t];
export const viraDoMundo = (b) => (PASSO[b.vira] ? b.vira : dados(b.t).padrao || "frente");
/** As cores do mar e das formas, do tema ou das de sempre. */
export const coresDoMundo = (C) => ({ mar: C.mar || (C.bolas ? [...C.bolas, "#ffffff", C.pisos[0]] : [C.pisos[0], C.espuma[0], C.espuma[1], "#ffffff"]), forma: C.forma || [C.pisos[0], C.pisos[1], C.espuma[0], C.espuma[2] || C.pisos[2], C.toboga], claro: C.claro || "#f6f1ea", escuro: C.escuro || "#1b1e26" });
/** A altura do andar de cima com `H` de pé-direito: quem está em cima precisa de 1,20 m livres. */
export const andarDoMundo = (H, pedido) => a3(entre(pedido || (H >= 3.5 ? 2.1 : H - 1.35), 0.9, Math.max(0.9, H - 1.2)));

const ocupanteDe = (lista) => (i, k) => lista.find((b) => i >= b.x && i < b.x + b.w && k >= b.z && k < b.z + b.d), passa = (b) => !b || !!dados(b.t).livre || !!dados(b.t).passa;
/** Os blocos a que não se chega, andando pelo mar a partir dos portais. */
function semCaminho(lista, nx, nz) {
  const portais = lista.filter((b) => b.t === "portal"), ocupado = ocupanteDe(lista), vi = new Set(), fila = []; if (!portais.length) return [];
  for (const b of portais) for (let i = b.x; i < b.x + b.w; i++) for (let k = b.z; k < b.z + b.d; k++) fila.push([i, k]);
  while (fila.length) { const [i, k] = fila.pop(), c = i + "|" + k; if (vi.has(c) || i < 0 || k < 0 || i >= nx || k >= nz) continue; vi.add(c); if (passa(ocupado(i, k))) fila.push([i + 1, k], [i - 1, k], [i, k + 1], [i, k - 1]); }
  return lista.filter((b) => { for (let i = b.x; i < b.x + b.w; i++) for (let k = b.z; k < b.z + b.d; k++) if (vi.has(i + "|" + k)) return false; return true; });
}

/* ---------------------------------------------------------------- as ligações lá em cima */
const RUMOS = { 0: "frente", 90: "dir", 180: "tras", 270: "esq" }, VAO = 0.78, giroDo = (b) => (dados(b.t).vira ? LADO[viraDoMundo(b)] : 0);
/** O andar de `b` abre para o rumo `g` (graus na planta: 0 frente, 90 direita) na casa `i` daquele lado (contada do fundo ou da esquerda da planta)? */
export function abreEm(b, g, i) {
  const B = dados(b.t); if (!B || !B.bocas || B.livre || B.liga) return false; const v = giroDo(b), lado = RUMOS[(g - v + 360) % 360]; if (!B.bocas.includes(lado)) return false;
  const n = g % 180 ? b.d : b.w, c = !B.casas || typeof B.casas === "string" ? B.casas : B.casas[lado]; if (i < 0 || i >= n) return false; if (!c) return true; if (c === "meio") return Math.abs(i - (n - 1) / 2) <= 0.5;
  // a casa contada como o bloco conta (do fundo ou da esquerda dele), depois do giro
  const k = casaLocal(v, g, i, n); return c.some((q) => (q < 0 ? n + q : q) === k);
}
/** A casa `i` da planta, no lado `g`, contada no bloco girado de `v`. */
function casaLocal(v, g, i, n) { const [x, z] = g % 180 ? [0, 1] : [1, 0], r = (v * Math.PI) / 180, lx = Math.round(x * Math.cos(r) - z * Math.sin(r)), lz = Math.round(x * Math.sin(r) + z * Math.cos(r)); return lx + lz > 0 ? i : n - 1 - i; }
/** Quem liga em quem: [{ de, para, por, rumo, casa, casaPara }] (`por`: a ponte, ou null quando os dois se encostam). */
export function ligacoesDoMundo(lista) {
  const oc = ocupanteDe(lista.filter((b) => !dados(b.t).livre)), l = [], num = (b) => lista.indexOf(b), alto = (b) => b && dados(b.t).bocas, ja = new Set();
  for (const [por, p] of lista.entries()) if (dados(p.t).liga) { const emX = p.w >= p.d, a = emX ? oc(p.x - 1, p.z) : oc(p.x, p.z - 1), b = emX ? oc(p.x + p.w, p.z) : oc(p.x, p.z + p.d), g = emX ? 90 : 0; if (!alto(a) || !alto(b) || a === b) continue; const i = emX ? p.z - a.z : p.x - a.x, j = emX ? p.z - b.z : p.x - b.x; if (abreEm(a, g, i) && abreEm(b, g + 180, j)) { l.push({ de: num(a), para: num(b), por, rumo: g, casa: i, casaPara: j }); ja.add(num(a) + "|" + num(b)); } }
  for (const [de, a] of lista.entries()) if (alto(a)) for (const g of [90, 0]) {
    const n = g ? a.d : a.w, vez = new Map(); for (let i = 0; i < n; i++) { const b = g ? oc(a.x + a.w, a.z + i) : oc(a.x + i, a.z + a.d); if (!alto(b)) continue; const j = g ? a.z + i - b.z : a.x + i - b.x; if (!abreEm(a, g, i) || !abreEm(b, g + 180, j)) continue; const f = Math.abs(i - (n - 1) / 2) + Math.abs(j - ((g ? b.d : b.w) - 1) / 2), o = vez.get(b); if (!o || f < o.f) vez.set(b, { f, i, j }); }
    for (const [b, o] of vez) if (!ja.has(de + "|" + num(b)) && !ja.has(num(b) + "|" + de)) { l.push({ de, para: num(b), por: null, rumo: g, casa: o.i, casaPara: o.j }); ja.add(de + "|" + num(b)); }
  }
  return l;
}
/** Os circuitos altos: a lista de grupos de blocos ligados entre si, cada um com { membros, sobe, desce, inteiro }. */
export function circuitosDoMundo(lista, lig = ligacoesDoMundo(lista)) {
  const pai = lista.map((_, i) => i), de = (i) => (pai[i] === i ? i : (pai[i] = de(pai[i]))); for (const l of lig) { pai[de(l.de)] = de(l.para); if (l.por !== null) pai[de(l.por)] = de(l.para); }
  const g = new Map(); lista.forEach((b, i) => { const B = dados(b.t); if (B.alta && !B.livre) g.set(de(i), [...(g.get(de(i)) || []), i]); });
  return [...g.values()].map((m) => { const q = m.map((i) => dados(lista[i].t)), sobe = q.some((B) => B.escada), desce = q.some((B) => B.desce || B.completo); return { membros: m, sobe, desce, inteiro: q.some((B) => B.completo) || (sobe && desce) }; });
}

/** Os lados do bloco por onde se chega ou se sai do último degrau da escada de dentro, e o giro dela que atende a todos (null: não dá). */
const ladosDe = (b, vaos) => [...new Set([...vaos.map((v) => RUMOS[(v.rumo - giroDo(b) + 360) % 360]), ...(b.t === "tubo" || b.t === "tambor" ? ["frente"] : [])])];
const giroPara = (lados) => [[0, ["dir", "frente"]], [90, ["dir", "tras"]], [180, ["esq", "tras"]], [270, ["esq", "frente"]]].find(([, l]) => lados.every((q) => l.includes(q)))?.[0] ?? null;

/** De blocos para peças, no formato de montarBlocos. `lista` já vem limpa (blocos.js). `op`: { cores, alto, andar, base }. */
export function montarMundo(W, D, H, semente, lista, nx, nz, op = {}) {
  const V = MEDIDAS_DO_MUNDO, C = op.cores || {}, K = coresDoMundo(C), F = K.forma, so = lista.length === 1, fora = so ? 0 : V.borda, mx = (W - 2 * fora) / nx, mz = (D - 2 * fora) / nz, X = (i) => a3(-W / 2 + fora + i * mx), Z = (k) => a3(-D / 2 + fora + k * mz), teto = a3(Math.min(H, op.alto || 9)), base = so ? "nada" : op.base || "mar";
  const pecas = [], modulos = [], avisos = [], regras = [], M = base === "mar" ? V.mar : 0; let bloco = null, topo = 0;
  // lá em cima: quem liga em quem, que escada de dentro sobra e a cota única do circuito (o escorregador de pistas manda, para não ficar em pé demais)
  const lig = so ? [] : ligacoesDoMundo(lista), circuitos = so ? [] : circuitosDoMundo(lista, lig), vaosDe = lista.map((_, n) => lig.flatMap((l) => (l.de === n ? [{ rumo: l.rumo, casa: l.casa, com: l.para }] : l.para === n ? [{ rumo: (l.rumo + 180) % 360, casa: l.casaPara, com: l.de }] : []))), fundoDo = (b) => (giroDo(b) % 180 ? b.w * mx : b.d * mz);
  const Y = a3(Math.max(0.9, Math.min(andarDoMundo(teto, op.andar), ...lista.map((b, n) => (b.t === "pistas" && vaosDe[n].length ? (fundoDo(b) - 1.35) * 0.82 : 9)))));
  const semEscada = new Set(); for (const c of circuitos) { const e = c.membros.filter((i) => dados(lista[i].t).escada), dentro = e.filter((i) => dados(lista[i].t).escada === "dentro"); if (e.length < 2) continue; const fica = e.some((i) => dados(lista[i].t).escada === "fixa") ? -1 : dentro.find((i) => giroPara(ladosDe(lista[i], vaosDe[i])) !== null) ?? dentro[0]; for (const i of dentro) if (i !== fica) semEscada.add(i); }
  /** Uma peça na posição do bloco: (x, y, z) com a frente do bloco em +z. */
  const por = (tipo, x, y, z, d, r = 0, cor, extra) => { const g = bloco ? bloco.g : 0, s = Math.sin((g * Math.PI) / 180), c = Math.cos((g * Math.PI) / 180), cx = bloco ? bloco.cx : 0, cz = bloco ? bloco.cz : 0; pecas.push({ tipo, p: [a3(cx + x * c + z * s), a3(y), a3(cz - x * s + z * c)], r: (((r + g) % 360) + 360) % 360, d: Object.fromEntries(Object.entries(d).map(([k, v]) => [k, typeof v === "number" ? a3(v) : v])), cor, ...(extra || {}) }); };
  const PE = K.escuro, TR = K.escuro;
  /** A mesa que segura o andar: pés e travessas de tubo 60 × 80 (até 2,20 m de vão) e uma chapa por quadro. Com `boca`, o vão da subida fica aberto, com pés e travessas em volta dele. */
  let mesas = []; const cortes = (a, b) => { const n = Math.max(1, Math.ceil((b - a) / 2.2 - 0.01)); return Array.from({ length: n + 1 }, (_, i) => a3(a + ((b - a) * i) / n)); }, linhas = (l) => [...new Set(l.map(a3))].sort((p, q) => p - q).flatMap((v, i, t) => (i ? cortes(t[i - 1], v).slice(1) : [v]));
  const erguer = (q, boca) => {
    const de = pecas.length, t = V.trave, naZ = new Map(), zs = linhas(boca ? [q.z0, boca.z0, boca.z1, q.z1] : [q.z0, q.z1]), junta = (z, xs) => naZ.set(z, new Set([...(naZ.get(z) || []), ...xs]));
    for (let k = 0; k < zs.length - 1; k++) {
      const a = zs[k], b = zs[k + 1], dela = boca && a >= boca.z0 - 0.01 && b <= boca.z1 + 0.01, xs = linhas(dela ? [q.x0, boca.x0, boca.x1, q.x1] : [q.x0, q.x1]); junta(a, xs); junta(b, xs);
      for (const x of xs) por("barra", x, q.y - 0.05 - t, (a + b) / 2, { comprimento: b - a, diametro: t, lados: V.tubo }, 90, TR);
      if (q.chapa) for (let i = 0; i < xs.length - 1; i++) if (!dela || (xs[i] + xs[i + 1]) / 2 < boca.x0 || (xs[i] + xs[i + 1]) / 2 > boca.x1) por("plataforma", (xs[i] + xs[i + 1]) / 2, q.y - 0.05, (a + b) / 2, { largura: xs[i + 1] - xs[i], profundidade: b - a, espessura: 0.05 }, 0, q.cor);
    }
    for (const [z, l] of naZ) { const xs = [...l].sort((p, r) => p - r); for (const x of xs) por("coluna", x, 0, z, { altura: (q.altos || q.y) - (q.altos ? 0 : 0.05), diametro: V.pe, lados: V.tubo }, 0, PE); for (let i = 0; i < xs.length - 1; i++) por("barra", (xs[i] + xs[i + 1]) / 2, q.y - 0.05 - t, z, { comprimento: xs[i + 1] - xs[i], diametro: t, lados: V.tubo }, 0, TR); if (q.luva) xs.forEach((x, i) => por("luva_macia", x, 0, z, { diametro: 0.2, altura: Math.min(q.y - 0.24, 1.9) }, 0, F[(i + naZ.size + Math.round(Math.abs(z))) % F.length], { cor2: K.claro })); }
    q.pecas = pecas.slice(de);
  };
  const mesa = (x0, z0, x1, z1, y, { chapa = true, altos = 0, cor = F[1], luva = true } = {}) => { const q = { x0: a3(x0), z0: a3(z0), x1: a3(x1), z1: a3(z1), y, chapa, altos, cor, luva }; erguer(q); mesas.push(q); };
  /** A subida por dentro, de meio piso em meio piso (degrau de até 52 cm), num quadrado de lado `l`: entra pela frente (ou pelo lado, com `giro`), cada meio piso apoia em duas travessas e a mesa de cima abre a boca. */
  const subir = (x, z, l, y, giro = 0) => {
    const m = (l + V.pe) / 2, q = mesas.find((o) => Math.abs(o.y - y) < 0.05 && x > o.x0 && x < o.x1 && z > o.z0 && z < o.z1), junto = (v, a, b) => (Math.abs(v - a) < 0.25 ? a : Math.abs(v - b) < 0.25 ? b : a3(v)), f = q ? { x0: junto(x - m, q.x0, q.x1), x1: junto(x + m, q.x0, q.x1), z0: junto(z - m, q.z0, q.z1), z1: junto(z + m, q.z0, q.z1) } : { x0: x - m, x1: x + m, z0: z - m, z1: z + m };
    if (q) { const saem = new Set(q.pecas); for (let i = pecas.length - 1; i >= 0; i--) if (saem.has(pecas[i])) pecas.splice(i, 1); erguer(q, f); } else { const o = { ...f, y, chapa: false, altos: 0 }; erguer(o); mesas.push(o); }
    const L = f.x1 - f.x0, P = f.z1 - f.z0, cx = (f.x0 + f.x1) / 2, cz = (f.z0 + f.z1) / 2, n = 2 * Math.max(1, Math.ceil(y / 1.05 - 0.01)), t = V.trave;
    for (let i = 1; i <= n; i++) {
      const v = (y * i) / n - 0.05, r = (giro + (i % 2 ? 0 : 180)) % 360, fundo = r === 0 || r === 270, esq = r === 0 || r === 90, e = i < n ? V.pe : 0, vira = r % 180 === 90; por("meio_piso", cx, v, cz, { largura: (vira ? P : L) - e, profundidade: (vira ? L : P) - e, espessura: 0.05 }, r, F[i % 3]);
      if (i < n) { por("barra", cx, v - t, fundo ? f.z0 : f.z1, { comprimento: L, diametro: t, lados: V.tubo }, 0, TR); por("barra", esq ? f.x0 : f.x1, v - t, cz, { comprimento: P, diametro: t, lados: V.tubo }, 90, TR); }
    }
  };
  const guarda = (x, y, z, l, r, cor) => por("balaustrada", x, y, z, { largura: l, altura: 0.95 }, r, cor || F[2], { cor2: K.claro });
  /** O guarda-corpo em volta de um andar retangular, nos lados pedidos, com a abertura de cada passagem. */
  const cercar = (x0, z0, x1, z1, y, lados, cor, vaos) => { for (const l of lados) { const deX = l === "frente" || l === "tras", c = l === "frente" ? z1 : l === "tras" ? z0 : l === "esq" ? x0 : x1; let i = deX ? x0 : z0; const fim = deX ? x1 : z1, trecho = (a, b) => { if (b - a > 0.14) guarda(deX ? (a + b) / 2 : c, y, deX ? c : (a + b) / 2, b - a, deX ? 0 : 90, cor); }; for (const v of vaos.filter((v) => v.lado === l).sort((p, q) => p.o - q.o)) { trecho(i, v.o - VAO / 2 - 0.1); i = v.o + VAO / 2 + 0.1; } trecho(i, fim); } };
  /** A passagem de uma ligação: do limite do bloco até `ate` (medido do meio dele), no piso do andar. `manga`: quanto dela é coberta. */
  const passar = (v, ate, cor, manga = 9) => { const c = Math.max(0.1, v.borda - ate), m = v.borda - c / 2, s = v.a === 90 ? 1 : v.a === 270 ? -1 : 0, k = v.a === 0 ? 1 : v.a === 180 ? -1 : 0; por("passagem", s ? s * m : v.o, Y, s ? v.o : k * m, { comprimento: c, largura: VAO, altura: Math.min(1.28, teto - Y - 0.04), manga: Math.min(c, manga) }, v.a, cor, { cor2: K.claro, cor3: F[2] }); };
  const angulo = (v, r) => { const q = Math.sqrt(Math.max(0.01, r * r - v.o * v.o)); return a3((Math.atan2(v.lado === "dir" ? q : v.lado === "esq" ? -q : v.o, v.lado === "frente" ? q : v.lado === "tras" ? -q : v.o) * 180) / Math.PI); }, dentroDe = (v, r) => Math.sqrt(Math.max(0.01, r * r - v.o * v.o)), portas = (vaos, r) => Object.fromEntries([0, 1, 2, 3].map((i) => ["porta" + i, vaos[i] ? angulo(vaos[i], r) : -999]));

  const portais = lista.filter((b) => b.t === "portal"), naBeira = (b) => { const v = viraDoMundo(b); return v === "frente" ? b.z + b.d === nz : v === "tras" ? b.z === 0 : v === "dir" ? b.x + b.w === nx : b.x === 0; };
  // a cor forte de cada bloco: a que já é dele (b.tom, guardado no projeto) ou a que os vizinhos (a até 2 m) não têm e que menos apareceu
  const tom = []; for (const [n, b] of lista.entries()) { if (Number.isInteger(b.tom)) { tom.push(b.tom % F.length); continue; } const nota = F.map((c, k) => lista.slice(0, n).reduce((v, o, i) => v + (F[tom[i]] === c ? 0.4 : 0) + ((o.cor || F[tom[i]]) === c && o.x < b.x + b.w + 2 && b.x < o.x + o.w + 2 && o.z < b.z + b.d + 2 && b.z < o.z + o.d + 2 ? 3 : 0), ((k - n) % F.length + F.length) % F.length * 0.01)); tom.push(nota.indexOf(Math.min(...nota))); }
  for (const [n, b] of lista.entries()) {
    const B = dados(b.t), v = viraDoMundo(b), g = B.vira ? LADO[v] : 0, x0 = X(b.x), x1 = X(b.x + b.w), z0 = Z(b.z), z1 = Z(b.z + b.d), deLado = g % 180 === 90, L = deLado ? z1 - z0 : x1 - x0, P = deLado ? x1 - x0 : z1 - z0, menor = Math.min(L, P), cor = b.cor || F[tom[n]], f = (B.feitios || []).includes(b.feitio) ? b.feitio : (B.feitios || [""])[0], c2 = F[(tom[n] + 1) % F.length], c3 = F[(tom[n] + 2) % F.length];
    bloco = { g, cx: (x0 + x1) / 2, cz: (z0 + z1) / 2 }; topo = 0; mesas = [];
    const vaos = vaosDe[n].map((q) => { const a = (q.rumo - g + 360) % 360, wx = q.rumo % 180 ? 0 : X(b.x + q.casa + 0.5) - bloco.cx, wz = q.rumo % 180 ? Z(b.z + q.casa + 0.5) - bloco.cz : 0, sn = Math.round(Math.sin((g * Math.PI) / 180)), cs = Math.round(Math.cos((g * Math.PI) / 180)), deX = a % 180 === 0; return { a, lado: RUMOS[a], o: a3(deX ? wx * cs - wz * sn : wx * sn + wz * cs), borda: deX ? P / 2 : L / 2, com: q.com }; }), livreDeEscada = semEscada.has(n), ladosV = vaos.map((q) => q.lado);
    if (b.t === "portal") {
      const h = entre(teto - 0.15, 2.1, 1.5 + L * 0.42); topo = h; const beira = !so && naBeira(b), e = fora; por("portal_arcos", 0, 0, beira ? P / 2 + e - 0.2 : 0, { largura: L, altura: h, profundidade: beira ? 0.38 : Math.min(0.55, P * 0.5), feitio: B.feitios.indexOf(f) }, 0, cor, { cor2: K.claro, cor3: c2, texto: F.join(" ") });
      if (M && beira) { por("entrada_mar", 0, 0, e / 2, { largura: L - 0.04, altura: M + 0.13, profundidade: P + e, perna: f === "urso" ? 0.17 : 0.45 }, 0, c2, { cor2: K.claro, cor3: c3, texto: F.join(" ") }); regras.push("Entrada com três degraus macios e portãozinho de mola: a bolinha não sai e criança pequena não sai sozinha."); } else if (M) por("degrau_mar", 0, 0, P / 2 - 0.3, { largura: L * 0.62, altura: M, profundidade: 0.6 }, 0, c2, { cor2: K.claro });
    } else if (b.t === "cupula") {
      const alto = entre(teto - 0.1, 1.7, f === "relogio" ? 1.9 + menor * 0.75 : f === "cogumelo" ? 1.5 + menor * 0.5 : 0.95 + menor * 0.62); topo = alto; por("casa_cupula", 0, 0, 0, { largura: menor - 0.12, altura: alto, porta: Math.min(1.25, menor * 0.42), mar: M, feitio: ["bicho", "relogio", "babado", "cogumelo"].indexOf(f) }, 0, cor, { cor2: c2, cor3: K.claro });
    } else if (b.t === "capsula") {
      const R = menor / 2 - 0.06, q = R * 0.7, cab = Math.min(1.45, teto - Y - 0.02 - (f === "xadrez" ? 0.3 : 0.44)), lado = q * 2, l = Math.min(1.25, lado - V.pe), giro = giroPara(ladosV) ?? 0, [sx, sz] = { 0: [-1, 1], 90: [-1, -1], 180: [1, -1], 270: [1, 1] }[giro], k = q - (l + V.pe) / 2; mesa(-q, -q, q, q, Y, { cor: c2 }); if (!livreDeEscada) subir(sx * k, sz * k, l, Y, giro);
      por("cabine_redonda", 0, Y - 0.1, 0, { diametro: R * 2, altura: cab + 0.1, janelas: menor > 2.5 ? 6 : 5, feitio: B.feitios.indexOf(f), poco: livreDeEscada ? 0 : l / 2 + V.pe / 2, pocox: sx * k, pocoz: sz * k, ...portas(vaos, R) }, 0, cor, { cor2: c3, cor3: K.claro, texto: K.mar.join(" ") }); topo = Y + cab + (f === "xadrez" ? 0.3 : 0.44);
      if (livreDeEscada) por("toca_redonda", 0, 0, 0, { diametro: R * 1.96, altura: Y - 0.12, mar: M }, 0, c3, { cor2: K.claro, cor3: c2, texto: K.mar.join(" ") }); else por("saia_redonda", 0, 0, 0, { diametro: R * 1.96, altura: Y - 0.13, abertura: 95 }, giro === 0 || giro === 90 ? (giro ? 180 : 0) : giro === 180 ? 180 : 0, c3, { cor2: K.claro });
      for (const v of vaos) passar(v, dentroDe(v, R) - 0.12, c2);
    } else if (b.t === "nave") {
      const R = menor / 2 - 0.06, rg = Math.max(0.86, R * 0.54), q = rg * 0.7, h = Math.min(1.85, teto - Y - 0.02); mesa(-q, -q, q, q, Y, { cor: c2 }); const l = Math.min(1.25, q * 2 - V.pe), k = q - (l + V.pe) / 2; if (!livreDeEscada) subir(-k, k, l, Y, giroPara(ladosV) ?? 0);
      por("nave_chuva", 0, 0, 0, { diametro: R * 2, galeria: rg, altura: Y + h, piso: Y, mar: M, tubox: livreDeEscada ? 0 : q - 0.1, tuboz: livreDeEscada ? 0 : -q + 0.1, tubor: livreDeEscada ? 0.13 : 0.085, poco: livreDeEscada ? 0 : l / 2 + V.pe / 2, pocox: -k, pocoz: k, ...portas(vaos, rg) }, 0, cor, { cor2: c2, cor3: c3, texto: K.mar.join(" ") }); topo = Y + h; for (const v of vaos) passar(v, dentroDe(v, rg) - 0.12, c2);
      regras.push(`Nave: só o disco de fora gira, devagar e abaixo do piso; a galeria a ${m2c(Y)} m fica parada e fechada em volta, e a passarela passa por cima do disco.`);
    } else if (b.t === "robo") {
      const l = Math.min(L - 0.1, 3), q = l * 0.3, zf = Math.min(P / 2 - 0.12, 0.75), h = Math.min(teto - 0.03, Y + 1.95), pr = Math.min(P - 0.1, 1.8), dz = a3(0.02 - (P - pr) / 2), em = (q2) => vaos.find((v) => v.lado === q2), oz = (v) => (v ? Math.max(dz - pr * 0.45 + 0.4, Math.min(dz + pr * 0.45 - 0.4, v.o)) : 0); for (const v of vaos) if (v.a % 180) v.o = a3(oz(v)); mesa(-q, dz - zf, q, dz + zf, Y, { cor: c2, luva: false }); subir(0, dz - zf + 0.45, 0.85, Y);
      por("robo", 0, 0, dz, { largura: l, altura: h, profundidade: pr, piso: Y, vaoesq: em("esq") ? 1 : 0, vaodir: em("dir") ? 1 : 0, vaotras: em("tras") ? 1 : 0, oesq: em("esq") ? a3(em("esq").o - dz) : 0, odir: em("dir") ? a3(em("dir").o - dz) : 0, otras: em("tras") ? em("tras").o : 0 }, 0, cor, { cor2: c2, cor3: K.claro }); topo = h; for (const v of vaos) passar(v, v.a % 180 ? q - 0.02 : zf - dz - 0.02, c2, v.borda - (v.a % 180 ? l * 0.35 : pr * 0.45 - dz) - 0.02);
    } else if (b.t === "vulcao") {
      const R = menor / 2 - 0.04, h = a3(entre(Math.min(teto - 1.15, R * 0.98), 0.9, 2.9)), r = Math.max(0.55, R * 0.24), q = r * 0.72; mesa(-q, -q, q, q, h, { cor: c2, luva: false }); por("vulcao", 0, 0, 0, { mar: M, diametro: R * 2, altura: h, topo: r * 2, feitio: ["lava", "faixas", "gomos"].indexOf(f) }, 0, cor, { cor2: c2, cor3: c3, texto: K.mar.join(" ") }); topo = h + 1.1;
      regras.push(`Vulcão com topo a ${m2c(h)} m: agarras a cada 45 cm, duas cordas com nó e guarda-corpo de 1 m em cima.`);
    } else if (b.t === "pistas") {
      const esc = L >= 2.3 ? Math.min(0.95, L * 0.3) : 0, zp = -P / 2 + 1.05, Ls = L - esc - 0.1, xs = esc / 2, comp = P / 2 - 0.25 - zp, hs = vaos.length ? Y : Math.min(Y, comp * 0.78); mesa(-L / 2 + 0.05, -P / 2 + 0.05, L / 2 - 0.05, zp, hs, { cor: c2 });
      por("escorregador_largo", xs, 0, (zp + P / 2 - 0.25) / 2, { largura: Ls, altura: hs, comprimento: comp, pistas: Math.max(2, Math.round(Ls / 0.75)), fim: M, onda: f === "ondas" ? 1 : 0 }, 0, cor, { cor2: c3, cor3: C.toboga && f === "ondas" ? c2 : K.claro });
      if (esc) por("escada_colorida", -L / 2 + 0.05 + esc / 2, 0, (zp + Math.min(P / 2 - 0.1, zp + hs * 1.05)) / 2, { largura: esc - 0.08, altura: hs, comprimento: Math.min(P / 2 - 0.1 - zp, hs * 1.05) }, 0, F[0], { cor2: F[2], cor3: K.claro });
      cercar(-L / 2 + 0.05, -P / 2 + 0.05, L / 2 - 0.05, zp, hs, ["tras", "esq", "dir"], c3, vaos); for (const v of vaos) passar(v, v.borda - 0.12, c2);
      if (teto - hs > 1.5) por("arco_boca", xs, hs, zp, { largura: Ls, altura: Math.min(2, teto - hs - 0.05), profundidade: 0.3 }, 0, c3, { cor2: K.claro }); topo = hs + Math.min(2, teto - hs - 0.05);
      regras.push(`Escorregador de ${Math.max(2, Math.round(Ls / 0.75))} pistas, ${m2c(hs)} m de altura: um por pista, sentado, com 1,50 m de chegada livre.`);
    } else if (b.t === "tubo") {
      const q = vaos.length ? 0.55 : 0.6, y = vaos.length ? Y : a3(Math.min(teto - 1.12, P * 0.72, 3.2)), xc = -L / 2 + q + (vaos.length ? 0.02 : 0.08), zc = -P / 2 + q + (vaos.length ? 0.02 : 0.08), oe = vaos.find((v) => v.lado === "esq"), ot = vaos.find((v) => v.lado === "tras"); mesa(xc - q + 0.06, zc - q + 0.06, xc + q - 0.06, zc + q - 0.06, y, { cor: c2 }); if (!livreDeEscada) subir(xc, zc, q * 2 - 0.24, y, giroPara(ladosDe(b, vaosDe[n])) ?? 0); por("cabine_tubo", xc, y, zc, { largura: q * 2, altura: Math.min(1.5, teto - y - 0.03), profundidade: q * 2, vaoesq: oe ? 1 : 0, vaotras: ot ? 1 : 0, oesq: oe ? oe.o - zc : 0, otras: ot ? ot.o - xc : 0 }, 0, c3, { cor2: K.claro }); for (const v of vaos) passar(v, v.borda - 0.12, c2);
      por("tubo_curvo", 0, 0, 0, { largura: L, profundidade: P, altura: y, diametro: 0.78, xc, zc: zc + q, fim: M, feitio: ["listras", "bolinhas", "liso"].indexOf(f) }, 0, b.cor || (f === "liso" ? cor : "#16181d"), { cor2: K.claro, cor3: c2 }); topo = y + Math.min(1.5, teto - y - 0.03);
      regras.push(`Tobogã em S com ${m2c(y)} m de altura e tubo de 78 cm; a boca de saída fica a ${m2c(M || 0.2)} m do chão.`);
    } else if (b.t === "sacada") {
      const esc = Math.min(2.1, Y * 1.02), xe = -L / 2 + esc, y = Y; mesa(xe, -P / 2 + 0.06, L / 2 - 0.06, P / 2 - 0.2, y, { cor: c2 });
      por("escada_colorida", (-L / 2 + xe) / 2 + 0.02, 0, 0, { largura: P - 0.3, altura: y, comprimento: esc - 0.06 }, 270, F[0], { cor2: F[2], cor3: K.claro });
      const l = L / 2 - 0.06 - xe, arcos = Math.max(1, Math.round(l / 1.7)); for (let i = 0; i < arcos; i++) por("arco_fachada", xe + (l * (i + 0.5)) / arcos, 0, P / 2 - 0.12, { largura: l / arcos - 0.02, altura: y - 0.06, profundidade: 0.16 }, 0, i % 2 ? c3 : cor, { cor2: K.claro });
      cercar(xe, -P / 2 + 0.06, L / 2 - 0.06, P / 2 - 0.2, y, ["frente", "dir", "tras"], F[2], vaos); for (const v of vaos) passar(v, v.borda - 0.12, c2); por("varal", xe + l / 2, y + 0.95, P / 2 - 0.2, { comprimento: l, altura: Math.min(1.1, teto - y - 1) }, 0, cor, { cor2: c2, cor3: K.claro, texto: F.join(" ") }); topo = y + 0.95 + Math.min(1.1, teto - y - 1);
      regras.push(`Sacada a ${m2c(y)} m com guarda-corpo de 95 cm e vão entre barras de até 9 cm.`);
    } else if (b.t === "ponte") {
      const emX = b.w >= b.d, l = emX ? L : P; bloco.g = emX ? 0 : 90; mesa(-l / 2 + 0.015, -0.46, l / 2 - 0.015, 0.46, Y, { cor: c2 }); por("tunel_fitas", 0, Y, 0, { comprimento: l, largura: 0.92, altura: Math.min(1.35, teto - Y - 0.02) }, 0, cor, { cor2: c3, cor3: K.claro }); topo = Y + Math.min(1.35, teto - Y - 0.02);
    } else if (b.t === "teia") {
      const h = entre(teto - 0.1, 2, 3.4), y = Math.min(1.55, teto - 1.2), palma = f === "palmeiras"; for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) por(palma ? "palmeira" : "coluna_doce", sx * (L / 2 - 0.22), 0, sz * (P / 2 - 0.22), { altura: h, diametro: palma ? 0.22 : 0.3, feitio: sx * sz > 0 ? 0 : 1 }, sx * 40 + sz * 25, palma ? "#7a4a26" : F[(n + (sx > 0 ? 1 : 0)) % F.length], { cor2: palma ? "#1f9d4b" : K.claro });
      por("rede_suspensa", 0, y, 0, { largura: L - 0.5, profundidade: P - 0.5, flecha: Math.min(0.42, menor * 0.09) }, 0, cor, { cor2: c2 }); por("escada_corda", L / 2 - 0.9, 0, P / 2 - 0.24, { largura: 0.6, altura: y }, 0, c2); topo = h; regras.push(`Teia a ${m2c(y)} m sobre as bolinhas, malha de 10 cm em corda de 12 mm, para até ${Math.max(2, Math.floor((L * P) / 4))} crianças.`);
    } else if (b.t === "chafariz") { const h = Math.min(teto - 0.1, 2.5); topo = h; por("chafariz", 0, 0, 0, { diametro: menor * 0.88, altura: h, mar: M }, 0, cor, { cor2: c2, cor3: K.mar[0], texto: K.mar.join(" ") });
    } else if (b.t === "telao") { const h = Math.min(teto - 0.1, 2.35); topo = h; por("telao", 0, 0, -P / 2 + 0.33, { largura: L - 0.1, altura: h, profundidade: 0.44 }, 0, cor, { cor2: c2, cor3: K.claro, texto: F.join(" ") }); regras.push("Telão com sensor de toque atrás de placa de policarbonato; a parte elétrica fica fora do mar.");
    } else if (b.t === "bicho") { const emX = b.w >= b.d, l = (emX ? L : P) - 0.15, h = 0.75; topo = h + M; por("lagarta", 0, M * 0.6, 0, { comprimento: l, altura: h, largura: Math.min(0.7, menor * 0.72) }, emX ? 0 : 90, cor, { cor2: K.claro, cor3: c2 });
    } else if (b.t === "doce") { const h = Math.min(teto - 0.05, 3.1); topo = h; por(f === "palmeira" ? "palmeira" : "coluna_doce", 0, 0, 0, { altura: h, diametro: f === "palmeira" ? 0.24 : 0.36, feitio: f === "bolinhas" ? 1 : 0 }, 0, f === "palmeira" ? b.cor || "#7a4a26" : cor, { cor2: f === "palmeira" ? "#1f9d4b" : K.claro });
    } else if (b.t === "sombra") { const h = Math.min(teto - 0.05, 2.9); topo = h; por("guarda_sol", 0, 0, 0, { largura: menor - 0.1, altura: h, feitio: ["coracao", "nuvem", "cogumelo"].indexOf(f) }, 0, cor, { cor2: c2, cor3: K.claro });
    } else if (b.t === "boia") {
      const freio = Math.min(1.8, P * 0.24), zp = -P / 2 + 1.25, comp = P / 2 - freio - zp, h = a3(Math.min(teto - 1.35, comp * 0.34, 2.6)), esc = L >= 2.8 ? 0.9 : 0, lp = L - esc - 0.1, xp = esc / 2; mesa(-L / 2 + 0.05, -P / 2 + 0.05, L / 2 - 0.05, zp, h, { cor: c2 });
      por("pista_boia", xp, 0, (zp + P / 2) / 2, { largura: lp, altura: h, comprimento: comp, freio, fim: M, feitio: f === "faixas" ? 1 : 0 }, 0, cor, { cor2: K.claro, cor3: K.escuro }); if (esc) por("escada_colorida", -L / 2 + 0.05 + esc / 2, 0, zp + h * 0.55, { largura: esc - 0.08, altura: h, comprimento: h * 1.1 }, 0, F[0], { cor2: F[2], cor3: K.claro }); else subir(-L / 2 + 0.65, -P / 2 + 0.65, 1.11, h, 270);
      for (const [x, z, l, r] of [[0, -P / 2 + 0.05, L - 0.1, 0], [-L / 2 + 0.05, -P / 2 + 0.65, 1.15, 90], [L / 2 - 0.05, -P / 2 + 0.65, 1.15, 90]]) guarda(x, h, z, l, r, c3); topo = h + 1; regras.push(`Pista de boia com ${m2c(comp)} m de descida e ${m2c(freio)} m de freio: uma boia por vez em cada raia, com monitor em cima.`);
    } else if (b.t === "barco") {
      const zp = -P / 2 + 0.95, h = a3(Math.min(1.5, teto - 1.3, (P / 2 - zp) * 0.62)), cx = L / 2 - 0.05; mesa(-cx, -P / 2 + 0.05, cx, zp, h, { cor: c2 }); const comp = Math.min(P / 2 - 0.15 - zp, h * 1.7), lm = (cx * 2) / 3; por("barco", 0, 0, 0, { largura: cx * 2, profundidade: P - 0.1, altura: Math.min(teto - 0.05, h + 1.5), piso: h, frente: zp }, 0, cor, { cor2: c2, cor3: K.claro });
      por("escada_colorida", -lm, 0, zp + comp / 2, { largura: lm - 0.1, altura: h, comprimento: comp }, 0, F[0], { cor2: F[2], cor3: c3 }); por("escorregador_largo", lm, 0, zp + comp / 2, { largura: lm - 0.1, altura: h, comprimento: comp, pistas: 1, fim: 0.12, onda: 0 }, 0, c3, { cor2: c2, cor3: K.claro }); topo = Math.min(teto - 0.05, h + 1.5);
    } else if (b.t === "giro") { const q = Math.min(L - 0.1, teto - 0.15, 2.3); topo = q + 0.1; por("tunel_giro", 0, 0, 0, { largura: L - 0.06, altura: q + 0.1, profundidade: P - 0.1, diametro: Math.min(q * 0.78, q - (M || 0.06) - 0.15), pe: M || 0.06 }, 0, cor, { cor2: c2, cor3: K.claro });
    } else if (b.t === "petala") { const n2 = Math.max(1, Math.round(L / 1.9)); topo = Math.max(0.45, M + 0.1); por("camas_petala", 0, 0, 0, { largura: L - 0.05, profundidade: P - 0.05, altura: topo, camas: n2 * Math.max(1, Math.round(P / 2.2)), linhas: Math.max(1, Math.round(P / 2.2)) }, 0, cor, { cor2: K.claro, cor3: c2 }); regras.push("Camas redondas embutidas: uma criança por cama, borda macia de 40 cm e nada por cima até 2,50 m.");
    } else if (b.t === "bolao") { const q = Math.min(1.05, menor * 0.9); topo = q + M * 0.5; por("bolao", 0, M * 0.45, 0, { diametro: q, feitio: f === "orelhas" ? 1 : 0 }, (b.x * 67 + b.z * 31) % 360, cor, { cor2: K.claro });
    } else if (b.t === "areia") { topo = 0.8; por("caixa_areia", 0, 0, 0, { largura: L, profundidade: P, altura: Math.max(0.36, M + 0.06) }, 0, b.cor || "#e2c48d", { cor2: c2, cor3: c3 });
    } else if (MONTAR_FORMA[b.t]) topo = MONTAR_FORMA[b.t]({ b, bloco, L, P, menor, M, Y, teto, f, cor, c2, c3, K, F, C, V, por, mesa, subir, guarda, regras, avisos, m2c, a3, entre, vaos, passar, cercar, dentroDe, portas, giroPara, ladosV, livreDeEscada, bolas: K.mar.join(" ") });
    modulos.push({ nome: B.nome + (b.feitio && f && b.t !== "portal" ? `: ${NOMES_DOS_FEITIOS[f].toLowerCase()}` : ""), tipo: b.t, x0: a3(x0), x1: a3(x1), z0: a3(z0), z1: a3(z1), lv: [B.alta && !B.livre ? Y : M], topo: a3(topo) });
  }
  bloco = null;

  /* o mar, a borda macia fechada em toda a volta (com os quatro cantos) e a rede em cima dela onde alguém cai ou a bolinha pula */
  if (!so) {
    const e = V.borda, A = (M || 0.22) + 0.13, bocas = portais.filter(naBeira).map((b) => { const v = viraDoMundo(b), emX = v === "frente" || v === "tras"; return { v, a: emX ? X(b.x) + 0.02 : Z(b.z) + 0.02, b: emX ? X(b.x + b.w) - 0.02 : Z(b.z + b.d) - 0.02, furo: [X(b.x) - (v === "esq" ? e : 0) + (v === "esq" ? 0 : 0.02), Z(b.z) - (v === "tras" ? e : 0) + (v === "tras" ? 0 : 0.02), X(b.x + b.w) + (v === "dir" ? e : 0) - (v === "dir" ? 0 : 0.02), Z(b.z + b.d) + (v === "frente" ? e : 0) - (v === "frente" ? 0 : 0.02)] }; });
    // os vãos do mar (a escadinha da entrada, a areia e as camas ficam no seco) vão no fim da lista de cores: "#a #b;x0,z0,x1,z1"
    const secos = [...bocas.map((q) => q.furo), ...lista.filter((b) => dados(b.t).seco).map((b) => [X(b.x) + 0.06, Z(b.z) + 0.06, X(b.x + b.w) - 0.06, Z(b.z + b.d) - 0.06])];
    if (M) por("mar_bolinhas", 0, 0, 0, { largura: W - e, profundidade: D - e, altura: M }, 0, K.mar[0], { cor2: K.mar[1], cor3: K.mar[2], texto: K.mar.join(" ") + secos.map((q) => ";" + q.map(a3).join(",")).join("") }); else if (base === "areia") por("chao_areia", 0, 0, 0, { largura: W - e, profundidade: D - e, altura: 0.22 }, 0, "#e2c48d"); else por("base_chao", 0, 0, 0, { largura: W, profundidade: D, altura: 0.04 }, 0, F[1]);
    for (const [sx, sz, r] of [[1, 1, 0], [1, -1, 90], [-1, -1, 180], [-1, 1, 270]]) por("canto_macio", sx * (W / 2 - e / 2), 0, sz * (D / 2 - e / 2), { largura: e, profundidade: e, altura: A }, r, F[2], { cor2: K.claro, cor3: F[0] });
    const pede = (b) => { const B = dados(b.t); return !B.livre && !B.liga && b.t !== "portal" && (B.alta || B.solta); };
    for (const [v, emX, c, l, n] of [["frente", 1, D / 2 - e / 2, W - 2 * e, nx], ["tras", 1, -D / 2 + e / 2, W - 2 * e, nx], ["esq", 0, -W / 2 + e / 2, D - 2 * e, nz], ["dir", 0, W / 2 - e / 2, D - 2 * e, nz]]) {
      const daqui = bocas.filter((q) => q.v === v).sort((p, q) => p.a - q.a), r = emX ? 0 : 90; let i = -l / 2; const trecho = (a, b) => { if (b - a > 0.1) por("borda_macia", emX ? (a + b) / 2 : c, 0, emX ? c : (a + b) / 2, { largura: b - a, altura: A, profundidade: e }, r, F[0], { cor2: F[2], cor3: K.claro }); };
      for (const q of daqui) { trecho(i, q.a); i = q.b; } trecho(i, l / 2);
      // a rede: no fundo todo; nos outros lados, onde um brinquedo alto ou de bolinha chega a 1 m da beira
      const casa = (k) => v === "tras" || lista.some((b) => { if (!pede(b)) return false; const [i0, i1, longe] = emX ? [b.x, b.x + b.w, v === "frente" ? nz - b.z - b.d : b.z] : [b.z, b.z + b.d, v === "dir" ? nx - b.x - b.w : b.x]; return longe <= (v === "frente" ? 0 : 1) && k >= i0 - 0.5 && k < i1 + 0.5; }), livre = (k) => !daqui.some((q) => (emX ? X(k + 0.5) : Z(k + 0.5)) > q.a && (emX ? X(k + 0.5) : Z(k + 0.5)) < q.b);
      for (let k = 0; k < n; k++) if (casa(k) && livre(k)) { let f = k; while (f + 1 < n && casa(f + 1) && livre(f + 1)) f++; const a = k === 0 ? -l / 2 : emX ? X(k) : Z(k), b = f === n - 1 ? l / 2 : emX ? X(f + 1) : Z(f + 1); por("gradil", emX ? (a + b) / 2 : c, A - 0.02, emX ? c : (a + b) / 2, { largura: b - a, altura: Math.min(1.35, teto - A - 0.1) }, r, F[1], { cor2: K.claro, cor3: F[2] }); k = f; }
    }
  }

  /* ------------------------------------------------ o que falta para funcionar */
  const ocupado = ocupanteDe(lista);
  if (!so && !portais.some(naBeira)) avisos.push(portais.length ? "O portal precisa ficar numa beira, virado para fora." : "Falta a entrada: ponha o portal numa beira do mar.");
  for (const b of lista) {
    const B = dados(b.t); if (so) break; const [dx, dz] = PASSO[viraDoMundo(b)], n = dx ? b.d : b.w;
    if (B.desce) { let ruim = 0, fora = false; for (let q = 0; q < n; q++) { const i = dx > 0 ? b.x + b.w : dx < 0 ? b.x - 1 : b.x + q, k = dz > 0 ? b.z + b.d : dz < 0 ? b.z - 1 : b.z + q; if (i < 0 || k < 0 || i >= nx || k >= nz) fora = true; else if (!passa(ocupado(i, k))) ruim++; } if (fora) avisos.push(`${B.nome}: a chegada precisa de 1 m de mar na frente.`); else if (ruim) avisos.push(`${B.nome}: tem coisa na chegada; deixe o mar livre na frente.`); }
    if (B.liga && !lig.some((l) => l.por === lista.indexOf(b))) avisos.push(`${B.nome} termina no ar: precisa encostar em dois blocos altos, um em cada ponta.`);
  }
  // o circuito alto: quem não sobe e desce sozinho precisa chegar a uma descida por cima
  for (const c of circuitos) if (!c.inteiro) for (const i of c.membros) if (!dados(lista[i].t).liga) avisos.push(vaosDe[i].length ? `${dados(lista[i].t).nome}: o circuito lá em cima não chega a uma descida.` : `${dados(lista[i].t).nome} ficou sem ligação lá em cima.`);
  // do portal se chega a todo bloco andando pelo mar?
  const longe = so ? [] : semCaminho(lista, nx, nz), porCima = new Set(circuitos.filter((c) => c.inteiro && c.membros.some((i) => !longe.includes(lista[i]))).flatMap((c) => c.membros.map((i) => lista[i]))); for (const b of longe) if (!porCima.has(b)) avisos.push(`${dados(b.t).nome} ficou sem caminho pelo mar.`);
  for (const b of lista) if (dados(b.t).alta && !dados(b.t).livre && !["vulcao", "boia"].includes(b.t) && teto < 2.5) avisos.push(`${dados(b.t).nome} pede 2,50 m de pé-direito; aqui há ${m2c(teto)} m.`);
  const altura = a3(Math.max(0.5, ...modulos.map((m) => m.topo))), livre = nx * nz - lista.reduce((s, b) => s + (dados(b.t).livre ? 0 : b.w * b.d), 0);
  const fixas = so ? [] : [M ? `Mar de bolinhas de ${m2c(M)} m de fundo, com ${m2c(livre * mx * mz)} m² livres e borda macia de ${m2c(M + 0.13)} m fechada em toda a volta.` : "Borda macia em volta.", ...(M ? ["Troca e lavagem das bolinhas: prever a máquina de lavar ou a retirada por setor."] : [])], alta = lista.some((b) => dados(b.t).alta);
  return { pecas, modulos: modulos.length > 0 ? modulos : [], regras: [...fixas, ...(alta ? [`Andar de cima a ${m2c(Y)} m, sobre pés e travessas de aço; a casca (fibra, MDF curvo ou espuma) é só acabamento.`, "Tudo que se alcança com a mão é macio ou de quina redonda."] : []), ...new Set(regras), "Conferir com a NBR 16071 (playgrounds) e com o Corpo de Bombeiros."], avisos: [...new Set(avisos)], niveis: alta ? [Y] : [M], topo: altura, andar: Y, altura, perfil: V.pe, tubo: { ret: [60, 80], paredes: [3, 3.75, 4.75, 6.35] }, ligacoes: lig.map((l) => ({ de: l.de, para: l.para, por: l.por, lado: RUMOS[l.rumo], casa: l.casa, cota: Y })), titulo: so ? modulos[0].nome : "Mundo de bolinhas", nx, nz, blocos: lista, tons: tom, livre, ocupacao: { chao: [{ x0: -W / 2, x1: W / 2, z0: -D / 2, z1: D / 2 }], alto: [], postes: [] } };
}

/* ---------------------------------------------------------------- compor sozinho */
/** O que cada bloco alto faz no circuito: quem abre a fila (sobe), quem vai no meio e quem fecha (desce). */
const PAPEL = { robo: 0, sacada: 0, nave: 2, capsula: 3, pistas: 5, tubo: 5, tambor: 5 };
/** Onde cada bloco baixo gosta de ficar, em frações da sala, com o herói à esquerda. */
const LUGAR = { cupula: [0.1, 0.72], teia: [0.5, 0.55], chafariz: [0.5, 0.62], bicho: [0.45, 0.8], doce: [0.5, 0.45], sombra: [0.3, 0.7], telao: [0, 0.62], areia: [0.12, 0.88], petala: [0.2, 0.78], bolao: [0.6, 0.74], giro: [0.96, 0.6], carrossel: [0.42, 0.66], laser: [0.98, 0.55], casulos: [0.62, 0.6], cordas: [0.3, 0.75], trem: [0.4, 0.9], vulcao: [0.2, 0.15], boia: [0, 0.2], barco: [0.12, 0.3], nave: [0.4, 0.2], castelo: [0.2, 0.12] };
/**
 * Os blocos sozinhos, pensados como cena. Primeiro o circuito alto (sobe, atravessa, desce), encostado no fundo e dobrando
 * a quina quando a sala pede; depois o baixo e o que dá vida, na frente. Da entrada se vê a peça principal: nada alto e
 * fechado fica no caminho do olhar. Pelo menos 38% é mar livre. `quer`: { itens, feitios: { bloco: feitio }, costas: false }.
 */
export function comporMundo(nx, nz, quer, rnd, cabe, H = 4) {
  const Q = quer || {}, pede = [...new Set((Q.itens || []).filter((t) => dados(t) && !dados(t).liga && t !== "portal"))], area = nx * nz, teto = area * 0.62, conta = (l) => l.reduce((v, b) => v + (dados(b.t).livre ? 0 : b.w * b.d), 0), escolher = (l) => l[Math.floor(rnd() * l.length)], misturar = (l) => l.map((v) => [rnd(), v]).sort((a, b) => a[0] - b[0]).map((v) => v[1]);
  const serve = (t) => { const B = dados(t); return B && !(quer.evita || []).includes(t) && !(t === "carrossel" && H < 2.3) && !(B.alta && H < (t === "vulcao" || t === "boia" ? 2.4 : t === "teia" ? 2.6 : 2.7)) && Math.max(...B.min) <= Math.max(nx, nz) - 1 && Math.min(...B.min) <= Math.min(nx, nz) - 1; };
  const feitio = (t) => { const l = dados(t).feitios; return l ? { feitio: (Q.feitios || {})[t] || escolher(l) } : {}; };
  const bate = (a, b) => a.x < b.x + b.w && a.x + a.w > b.x && a.z < b.z + b.d && a.z + a.d > b.z, frenteDe = (b, n = 2) => { const [dx, dz] = PASSO[viraDoMundo(b)]; return { x: dx > 0 ? b.x + b.w : dx < 0 ? b.x - n : b.x, z: dz > 0 ? b.z + b.d : dz < 0 ? b.z - n : b.z, w: dx ? n : b.w, d: dz ? n : b.d }; };
  const solido = (b) => !dados(b.t).livre && b.t !== "bicho" && !dados(b.t).liga, pisa = (b) => b.t !== "bicho" && !dados(b.t).liga, dentroDaSala = (f) => f.x >= 0 && f.z >= 0 && f.x + f.w <= nx && f.z + f.d <= nz;
  /** O bloco `b` cabe na cena `s` sem tapar chegada, porta de entrada nem a vista do herói? */
  const testa = (b, s, vista) => { const B = dados(b.t); if (!cabe(b, s)) return false; if (B.desce) { const f = frenteDe(b); if (!dentroDaSala(f) || s.some((o) => pisa(o) && bate(f, o))) return false; } if (pisa(b) && s.some((o) => dados(o.t).desce && bate(frenteDe(o), b))) return false; if (solido(b) && s.some((o) => (o.t === "portal" && bate(frenteDe({ ...o, vira: "tras" }), b)))) return false; if (B.encosta && !encostado(b)) return false; return !(vista && tapaVista(b, vista)); };
  const encostado = (b) => ({ dir: b.x === 0, esq: b.x + b.w === nx, frente: b.z === 0 })[viraDoMundo(b)] || false;
  /** O olhar de quem entra: a linha do portal até o meio da peça principal não cruza nada alto e fechado. */
  const tapaVista = (b, { portal, heroi }) => { const B = dados(b.t); if (b === heroi || B.liga || !(B.fechado || (B.alta && !B.livre))) return false; const p = [portal.x + portal.w / 2, portal.z], h = [heroi.x + heroi.w / 2, heroi.z + heroi.d / 2]; for (let i = 0; i <= 24; i++) { const t = i / 24, x = p[0] + (h[0] - p[0]) * t, z = p[1] + (h[1] - p[1]) * t; if (x > heroi.x && x < heroi.x + heroi.w && z > heroi.z && z < heroi.z + heroi.d) break; if (x > b.x - 0.3 && x < b.x + b.w + 0.3 && z > b.z - 0.3 && z < b.z + b.d + 0.3) return true; } return false; };

  /* ---------------- o circuito alto: uma fila de blocos que se ligam pelo andar */
  const tamanhos = (t) => { const g = area >= 120, m = area >= 80; return ({ nave: g ? [[5, 5], [4, 4]] : [[4, 4]], capsula: m ? [[3, 3], [2, 2]] : [[2, 2]], robo: [[3, 2]], sacada: g ? [[6, 2], [5, 2]] : [[5, 2], [4, 2]], pistas: g ? [[5, 5], [4, 5], [4, 4]] : m ? [[4, 5], [4, 4], [3, 4]] : [[3, 4]], tubo: g ? [[4, 4], [3, 4]] : [[3, 4]], tambor: g ? [[5, 5], [4, 4]] : [[4, 4]] })[t] || [[dados(t).w, dados(t).d]]; };
  const girado = (t, [w, d], v) => (v === "esq" || v === "dir" ? { t, w: d, d: w, vira: v } : { t, w, d, ...(dados(t).vira ? { vira: v } : {}) });
  /** A fila `seq` posta na sala: [blocos] ou null. `esq`: começa pela esquerda. */
  function cadeia(seq, esq) {
    let passos = 0; const fim = (l) => l, custo = (b) => b.z * 0.9 + (esq ? b.x : nx - b.x - b.w) * 0.05;
    const ligar = (s, i) => {
      if (i === seq.length) return fim(s); if (++passos > 420) return null; const a = s[s.length - 1], t = seq[i], op = [], alvo = Math.max(...s.map((q) => q.z + q.d));
      for (const tm of tamanhos(t)) for (const v of dados(t).vira ? ["frente", ...(i ? [esq ? "esq" : "dir"] : [])] : ["frente"]) {
        const n = girado(t, tm, v); if (n.w > nx || n.d > nz) continue;
        for (const g of esq ? [90, 0, 180] : [270, 0, 180]) for (let ia = 0; ia < (g % 180 ? a.d : a.w); ia++) if (abreEm(a, g, ia)) for (let ib = 0; ib < (g % 180 ? n.d : n.w); ib++) if (abreEm(n, (g + 180) % 360, ib)) for (const vao of [0, 2, 3]) {
          const b = { ...n }; if (g === 90) { b.x = a.x + a.w + vao; b.z = a.z + ia - ib; } else if (g === 270) { b.x = a.x - vao - n.w; b.z = a.z + ia - ib; } else if (g === 0) { b.z = a.z + a.d + vao; b.x = a.x + ia - ib; } else { b.z = a.z - vao - n.d; b.x = a.x + ia - ib; }
          if (!dentroDaSala(b)) continue; const p = vao ? { t: rnd() < 0.5 && FORMAS_A_MAIS.tunelar ? "tunelar" : "ponte", x: g === 90 ? a.x + a.w : g === 270 ? b.x + b.w : a.x + ia, z: g === 0 ? a.z + a.d : g === 180 ? b.z + b.d : a.z + ia, w: g % 180 ? vao : 1, d: g % 180 ? 1 : vao } : null;
          op.push({ b, p, n: custo(b) + (g % 180 ? 0 : 0.8) + (vao ? 0 : 0.9) + (vao === 3 ? 0.5 : 0) - tm[0] * tm[1] * 0.03 + rnd() * 1.4 + (v === "frente" ? 0 : 0.6) + Math.max(0, b.z + b.d - alvo) * 0.1 });
        }
      }
      for (const { b, p } of op.sort((p, q) => p.n - q.n).slice(0, 14)) { const novo = p ? [p] : []; if (!testa(b, s) || (p && !cabe(p, [...s, b]))) continue; const r = ligar([...s, ...novo, b], i + 1); if (r) return r; } return null;
    };
    for (const tm of tamanhos(seq[0])) { const op = []; for (const v of dados(seq[0]).vira && nz < 7 ? ["frente", esq ? "dir" : "esq"] : ["frente"]) { const n = girado(seq[0], tm, v); for (let z = 0; z + n.d <= nz - 2; z++) for (let x = 0; x + n.w <= nx; x++) if ((esq ? x : nx - x - n.w) <= 2) op.push({ b: { ...n, x, z }, n: (esq ? x : nx - x - n.w) * 0.4 + rnd() * (nz > 8 ? nz * 0.5 : 2) }); } for (const { b } of op.sort((p, q) => p.n - q.n).slice(0, 12)) { if (!testa(b, [])) continue; const r = ligar([b], 1); if (r && conta(r) <= teto * 0.92) return r; } } return null;
  }
  const altos = pede.filter((t) => t in PAPEL && serve(t)), sos = pede.filter((t) => dados(t).completo && !(t in PAPEL) && serve(t)), desc = ["pistas", "tubo", "tambor"].filter((t) => serve(t));
  /** As filas a tentar, da mais desejada à mais simples. */
  function filas() {
    const f = [], fecha = (l) => (l.some((t) => dados(t).completo) ? l : [...l, escolher(desc.length ? desc : ["pistas"])]), ordem = (l) => [...new Set(l)].sort((a, b) => PAPEL[a] - PAPEL[b]);
    if (altos.length) { f.push(fecha(ordem(altos))); if (altos.length > 1) f.push(fecha(ordem(altos)), fecha(ordem(altos.slice(0, 2)))); f.push(fecha([altos[0]])); if (dados(altos[0]).completo) f.push([altos[0]]); return f; }
    if (sos.length && area < 110) return [];
    const L = area >= 118 ? [["robo", "nave", "capsula", "pistas"], ["robo", "nave", "pistas"], ["sacada", "nave", "tubo"], ["robo", "nave", "tambor"], ["capsula", "nave", "pistas"], ["robo", "capsula", "tambor"], ["sacada", "capsula", "tambor"], ["nave", "capsula", "tubo"]] : area >= 74 ? [["robo", "nave", "tubo"], ["nave", "pistas"], ["robo", "capsula", "pistas"], ["capsula", "tambor"], ["nave", "tubo"], ["sacada", "tubo"], ["robo", "tambor"], ["sacada", "pistas"], ["robo", "capsula", "tubo"]] : area >= 44 ? [["robo", "pistas"], ["capsula", "pistas"], ["capsula", "tubo"], ["robo", "tubo"], ["tambor"], ["pistas"], ["tubo"]] : [["pistas"], ["tubo"], ["capsula", "tubo"]];
    return [...misturar(L.filter((l) => l.every(serve))).slice(0, 5), ...misturar([["pistas"], ["tubo"], ["tambor"]].filter((l) => serve(l[0])))];
  }
  let s = [], heroi = null; const esq = rnd() < 0.5, lx = (v) => (esq ? v : 1 - v), dentro = esq ? "dir" : "esq", fora = esq ? "esq" : "dir", soUm = !altos.length && !sos.length && rnd() < 0.24;
  if (!soUm) for (const f of filas()) { const r = cadeia(f, esq) || cadeia(f, !esq); if (r) { s = r; break; } }
  const peso = (b) => b.w * b.d * (dados(b.t).grande ? 1.6 : 1); if (s.length) heroi = [...s].filter((b) => !dados(b.t).liga).sort((a, b) => peso(b) - peso(a))[0];

  /* ---------------- a entrada: na frente, do lado oposto ao da peça principal, com o herói à vista */
  let portal = null; const porPortal = () => {
    const l = []; for (const w of [Math.min(nx, nx > 7 ? 3 : 2), 2]) for (let x = 0; x + w <= nx; x++) { const b = { t: "portal", x, z: nz - 1, w, d: 1, vira: "frente" }; if (!testa(b, s) || s.some((o) => solido(o) && bate(frenteDe({ ...b, vira: "tras" }), o)) || s.some((o) => dados(o.t).desce && bate(frenteDe(o, 1), b))) continue; const h = heroi ? heroi.x + heroi.w / 2 : nx * lx(0.3), longe = Math.abs(x + w / 2 - h) / nx, tapa = heroi ? s.filter((o) => tapaVista(o, { portal: b, heroi })).length : 0; l.push({ b, n: tapa * 2 - longe + (w < 3 && nx > 7 ? 0.5 : 0) + (longe > 0.6 ? 0.2 : 0) + rnd() * 0.08 }); }
    const m = l.sort((p, q) => p.n - q.n)[0]; if (m) { portal = { ...m.b, ...feitio("portal") }; s = [portal, ...s]; } return !!m;
  };
  if (!porPortal()) { s = []; heroi = null; porPortal(); } for (const b of s) if (b !== portal && dados(b.t).feitios) Object.assign(b, feitio(b.t));

  /* ---------------- o que vai em volta */
  /** Põe `t` o mais perto possível do ponto (px, pz), em frações da sala, tentando os giros pedidos. */
  const por = (t, px, pz, { giros = ["frente"], k = 1, longe = 0 } = {}) => {
    if (!serve(t)) return null; const B = dados(t), Mx = B.max || [9, 9], e = Math.sqrt(area / 90) * k, tam = (v, a, b, lim) => entre(Math.round(v * (B.w * B.d <= 2 ? 1 : entre(e, 0.75, 1.4))), a, Math.min(b, lim)), w0 = tam(B.w, B.min[0], Mx[0], nx - (B.w > 2 ? 1 : 0)), d0 = tam(B.d, B.min[1], Mx[1], nz - (B.d > 2 ? 1 : 0)), usado = conta(s), tentados = new Set();
    for (const [w1, d1] of [[w0, d0], [Math.max(B.min[0], w0 - 1), Math.max(B.min[1], d0 - 1)], B.min]) {
      if (tentados.has(w1 + "|" + d1) || usado + (B.livre ? 0 : w1 * d1) > teto) continue; tentados.add(w1 + "|" + d1); const cs = [];
      for (const v of B.vira ? giros : [undefined]) { const [w, d] = v === "esq" || v === "dir" ? [d1, w1] : [w1, d1]; for (let z = 0; z <= nz - d; z++) for (let x = 0; x <= nx - w; x++) { const b = { t, x, z, w, d, ...(v ? { vira: v } : {}) }; let n = Math.hypot((x + w / 2) / nx - px, ((z + d / 2) / nz - pz) * 0.9) + rnd() * 0.05; if (longe) for (const o of s) if (!dados(o.t).liga) { const g = Math.max(o.x - (x + w), x - (o.x + o.w), o.z - (z + d), z - (o.z + o.d)); if (g < longe) n += 0.3; } cs.push({ n, b }); } }
      let provas = 0; for (const { b } of cs.sort((p, q) => p.n - q.n)) { if (!testa(b, s, portal && heroi ? { portal, heroi } : null)) continue; if (++provas > 20) break; const l = [...s, b], mal = semCaminho(l, nx, nz); if (mal.length && mal.some((o) => !circuitosDoMundo(l).some((c) => c.membros.includes(l.indexOf(o)) && c.membros.some((i) => !mal.includes(l[i]))))) continue; if (B.alta && !B.livre && !circuitosDoMundo(l).every((c) => c.inteiro)) continue; Object.assign(b, feitio(t)); s.push(b); return b; }
    }
    return null;
  };
  const giros = (t) => (t === "telao" ? [dentro, "frente", fora] : ["frente", dentro]), tenta = (t, k) => { const [a, b] = LUGAR[t] || [0.5, 0.6]; return por(t, lx(a), b, { giros: giros(t), k, longe: dados(t).livre || t === "doce" || t === "telao" ? 0 : 1 }); };
  // em teto baixo, a peça principal é a maior das pedidas: o vulcão não entra por conta própria no lugar da história do formato
  const baixas = H < 2.7 && !sos.length ? pede.filter((t) => serve(t) && dados(t).w * dados(t).d >= 4).sort((a, b) => dados(b).w * dados(b).d - dados(a).w * dados(a).d) : [];
  if (!heroi) { const h = sos[0] || baixas[0] || escolher(["vulcao", "barco", "boia", "castelo", "castelo"].filter(serve)); if (h) heroi = por(h, lx(0.24), 0.1, { giros: ["frente"], k: 1.1 }); if (!heroi && serve("cupula")) heroi = por("cupula", lx(0.25), 0.1); }
  for (const t of pede) if (!s.some((b) => b.t === t)) tenta(t);
  const maximo = pede.length > 3 ? 0 : Math.max(2, Math.round(area / 15)), grupos = [["chafariz", "carrossel", "casulos", "trem", "cordas"], ["telao", "laser", "giro"], ["cupula", "teia", "petala", "areia", "sombra", "cordas"], ["bicho", "bolao", "doce"]].map((g) => misturar(g.filter((t) => dados(t) && serve(t)))); let postos = 0;
  for (let volta = 0; volta < 4 && postos < maximo; volta++) for (const g of misturar(grupos.map((_, i) => i))) { if (postos >= maximo) break; const t = grupos[g].shift(); if (t && !s.some((b) => b.t === t) && tenta(t)) postos++; }
  return s;
}

/** Mundos prontos para mudar, com desenho da casa: em todos, o que é alto se liga pelo alto e tem por onde descer. */
export const MODELOS_DO_MUNDO = {
  minicidade: { nome: "Mini cidade noturna", sub: "12 × 9 m, dois escorregadores ligados por cima da torre do relógio", w: 12, d: 9, nx: 12, nz: 9, tema: "minicidade", blocos: [
    { t: "portal", x: 8, z: 8, w: 3, d: 1, vira: "frente", feitio: "luzes" }, { t: "pistas", x: 0, z: 0, w: 4, d: 4, vira: "frente", feitio: "reto" }, { t: "ponte", x: 4, z: 0, w: 4, d: 1 }, { t: "tubo", x: 8, z: 0, w: 4, d: 4, vira: "frente", feitio: "listras" }, { t: "cupula", x: 4, z: 1, w: 4, d: 4, vira: "frente", feitio: "relogio" }, { t: "cupula", x: 0, z: 6, w: 3, d: 3, vira: "frente", feitio: "bicho" }, { t: "bicho", x: 5, z: 6, w: 2, d: 1 }, { t: "doce", x: 11, z: 6, w: 1, d: 1, feitio: "listras" }] },
  estacao: { nome: "Estação dos robôs", sub: "14 × 10 m, robô, nave, cápsula e pistas ligados no alto", w: 14, d: 10, nx: 14, nz: 10, tema: "galaxia", blocos: [
    { t: "portal", x: 6, z: 9, w: 3, d: 1, vira: "frente", feitio: "luzes" }, { t: "robo", x: 1, z: 7, w: 3, d: 2, vira: "frente" }, { t: "ponte", x: 2, z: 5, w: 1, d: 2 }, { t: "nave", x: 0, z: 0, w: 5, d: 5 }, { t: "tunelar", x: 5, z: 2, w: 2, d: 1, feitio: "aros" }, { t: "capsula", x: 7, z: 1, w: 3, d: 3, feitio: "coroa" }, { t: "pistas", x: 10, z: 2, w: 4, d: 5, vira: "frente", feitio: "ondas" }, { t: "chafariz", x: 7, z: 5, w: 2, d: 2 }, { t: "telao", x: 0, z: 5, w: 1, d: 2, vira: "dir" }, { t: "bicho", x: 4, z: 7, w: 2, d: 1 }] },
  praca: { nome: "Praça das pistas", sub: "10 × 7 m, pistas, ponte e cápsula, com telão e camas em pétala", w: 10, d: 7, nx: 10, nz: 7, tema: "menta", blocos: [
    { t: "portal", x: 7, z: 6, w: 2, d: 1, vira: "frente", feitio: "arcos" }, { t: "pistas", x: 0, z: 0, w: 5, d: 4, vira: "frente", feitio: "ondas" }, { t: "ponte", x: 5, z: 0, w: 3, d: 1 }, { t: "capsula", x: 8, z: 0, w: 2, d: 2, feitio: "janelas" }, { t: "petala", x: 5, z: 2, w: 3, d: 2 }, { t: "telao", x: 9, z: 2, w: 1, d: 3, vira: "esq" }, { t: "bolao", x: 5, z: 5, w: 1, d: 1, feitio: "pontas" }, { t: "bolao", x: 4, z: 6, w: 1, d: 1, feitio: "orelhas" }] },
  vulcao: { nome: "Ilha do vulcão", sub: "11 × 9 m, vulcão que espirra bolinhas e teia nas palmeiras", w: 11, d: 9, nx: 11, nz: 9, tema: "vulcao", blocos: [
    { t: "portal", x: 7, z: 8, w: 3, d: 1, vira: "frente", feitio: "arcos" }, { t: "vulcao", x: 0, z: 0, w: 5, d: 5, vira: "frente", feitio: "lava" }, { t: "teia", x: 6, z: 3, w: 4, d: 4, feitio: "palmeiras" }, { t: "tubo", x: 7, z: 0, w: 4, d: 3, vira: "esq", feitio: "listras" }, { t: "areia", x: 0, z: 6, w: 4, d: 3 }, { t: "bicho", x: 4, z: 7, w: 2, d: 1 }] },
  confeitaria: { nome: "Confeitaria das nuvens", sub: "9 × 8 m, cápsula e tobogã ligados, xícaras que rodam e lanternas", w: 9, d: 8, nx: 9, nz: 8, tema: "macaron", blocos: [
    { t: "portal", x: 5, z: 7, w: 3, d: 1, vira: "frente", feitio: "flor" }, { t: "capsula", x: 0, z: 0, w: 2, d: 2, feitio: "coroa" }, { t: "tunelar", x: 2, z: 0, w: 2, d: 1, feitio: "aros" }, { t: "tubo", x: 4, z: 0, w: 3, d: 4, vira: "frente", feitio: "bolinhas" }, { t: "carrossel", x: 0, z: 4, w: 3, d: 3, feitio: "xicaras" }, { t: "casulos", x: 7, z: 0, w: 2, d: 2, feitio: "lanterna" }, { t: "doce", x: 8, z: 3, w: 1, d: 1, feitio: "listras" }, { t: "bolao", x: 3, z: 3, w: 1, d: 1, feitio: "orelhas" }] },
  quintal: { nome: "Quintal dos bichos", sub: "11 × 9 m, torre tambor, carrossel de bichinhos e camas em pétala", w: 11, d: 9, nx: 11, nz: 9, tema: "pop", blocos: [
    { t: "portal", x: 2, z: 8, w: 3, d: 1, vira: "frente", feitio: "monstro" }, { t: "capsula", x: 0, z: 0, w: 3, d: 3, feitio: "xadrez" }, { t: "ponte", x: 3, z: 1, w: 3, d: 1 }, { t: "tambor", x: 6, z: 0, w: 4, d: 4, vira: "frente", feitio: "cores" }, { t: "petala", x: 0, z: 4, w: 3, d: 2 }, { t: "carrossel", x: 6, z: 6, w: 3, d: 3, feitio: "bichinhos" }, { t: "chafariz", x: 4, z: 4, w: 1, d: 1 }, { t: "bicho", x: 9, z: 7, w: 2, d: 1 }] },
  turbo: { nome: "Autódromo turbo", sub: "16 × 10 m, sacada, nave e tobogã ligados, telão e túneis de luz", w: 16, d: 10, nx: 16, nz: 10, tema: "turbo", blocos: [
    { t: "portal", x: 11, z: 9, w: 3, d: 1, vira: "frente", feitio: "nota" }, { t: "sacada", x: 0, z: 6, w: 6, d: 2, vira: "frente" }, { t: "ponte", x: 4, z: 4, w: 1, d: 2 }, { t: "nave", x: 2, z: 0, w: 4, d: 4 }, { t: "tunelar", x: 6, z: 1, w: 2, d: 1, feitio: "vigias" }, { t: "tubo", x: 8, z: 1, w: 4, d: 4, vira: "frente", feitio: "listras" }, { t: "laser", x: 13, z: 4, w: 3, d: 3, vira: "frente", feitio: "arcoiris" }, { t: "telao", x: 0, z: 2, w: 1, d: 4, vira: "dir" }, { t: "giro", x: 13, z: 0, w: 3, d: 3, vira: "frente" }, { t: "chafariz", x: 6, z: 7, w: 2, d: 2 }] },
  fabrica: { nome: "Fábrica de raios", sub: "13 × 10 m, robô e torre rodamundo ligados, telão e túnel dos raios", w: 13, d: 10, nx: 13, nz: 10, tema: "faisca", blocos: [
    { t: "portal", x: 4, z: 9, w: 3, d: 1, vira: "frente", feitio: "luzes" }, { t: "robo", x: 1, z: 2, w: 3, d: 2, vira: "frente" }, { t: "tunelar", x: 4, z: 2, w: 2, d: 1, feitio: "malha" }, { t: "tambor", x: 6, z: 1, w: 5, d: 5, vira: "frente", feitio: "listrado" }, { t: "telao", x: 0, z: 5, w: 1, d: 4, vira: "dir" }, { t: "laser", x: 11, z: 6, w: 2, d: 2, vira: "esq", feitio: "laser" }, { t: "casulos", x: 7, z: 8, w: 2, d: 2, feitio: "gota" }, { t: "bolao", x: 2, z: 6, w: 1, d: 1, feitio: "pontas" }, { t: "chafariz", x: 3, z: 5, w: 1, d: 1 }] },
  laboratorio: { nome: "Laboratório maluco", sub: "12 × 9 m, cápsula e pistas ligadas, fonte de bolinhas e casulos", w: 12, d: 9, nx: 12, nz: 9, tema: "laboratorio", blocos: [
    { t: "portal", x: 2, z: 8, w: 3, d: 1, vira: "frente", feitio: "leque" }, { t: "capsula", x: 0, z: 0, w: 3, d: 3, feitio: "coroa" }, { t: "tunelar", x: 3, z: 1, w: 2, d: 1, feitio: "aros" }, { t: "pistas", x: 5, z: 1, w: 4, d: 4, vira: "frente", feitio: "ondas" }, { t: "laser", x: 10, z: 2, w: 2, d: 2, vira: "esq", feitio: "estrelado" }, { t: "telao", x: 0, z: 4, w: 1, d: 3, vira: "dir" }, { t: "chafariz", x: 2, z: 4, w: 2, d: 2 }, { t: "casulos", x: 9, z: 6, w: 3, d: 3, feitio: "casulo" }] },
  mundao: { nome: "Mundo inteiro", sub: "20 × 14 m, o circuito alto completo, carrossel, teia e praia de areia", w: 20, d: 14, nx: 20, nz: 14, tema: "galaxia", blocos: [
    { t: "portal", x: 9, z: 13, w: 3, d: 1, vira: "frente", feitio: "luzes" }, { t: "robo", x: 1, z: 8, w: 3, d: 2, vira: "frente" }, { t: "ponte", x: 2, z: 5, w: 1, d: 3 }, { t: "nave", x: 0, z: 0, w: 5, d: 5 }, { t: "tunelar", x: 5, z: 2, w: 3, d: 1, feitio: "vigias" }, { t: "capsula", x: 8, z: 1, w: 3, d: 3, feitio: "janelas" }, { t: "tunelar", x: 11, z: 2, w: 2, d: 1, feitio: "aros" }, { t: "pistas", x: 13, z: 2, w: 5, d: 5, vira: "frente", feitio: "ondas" }, { t: "carrossel", x: 6, z: 6, w: 4, d: 4, feitio: "lona" }, { t: "telao", x: 19, z: 2, w: 1, d: 4, vira: "esq" }, { t: "teia", x: 15, z: 9, w: 5, d: 5, feitio: "palmeiras" }, { t: "chafariz", x: 11, z: 6, w: 2, d: 2 }, { t: "casulos", x: 4, z: 10, w: 3, d: 3, feitio: "gota" }, { t: "areia", x: 0, z: 11, w: 3, d: 3 }, { t: "sombra", x: 12, z: 9, w: 3, d: 3, feitio: "coracao" }, { t: "bicho", x: 12, z: 12, w: 2, d: 1 }] },
  esquina: { nome: "Esquina das bolinhas", sub: "6 × 5 m, um escorregador de pistas para sala pequena", w: 6, d: 5, nx: 6, nz: 5, tema: "macaron", blocos: [
    { t: "portal", x: 4, z: 4, w: 2, d: 1, vira: "frente", feitio: "nota" }, { t: "pistas", x: 0, z: 0, w: 4, d: 3, vira: "dir", feitio: "ondas" }, { t: "bicho", x: 0, z: 4, w: 2, d: 1 }, { t: "bolao", x: 2, z: 3, w: 1, d: 1, feitio: "orelhas" }] },
};
