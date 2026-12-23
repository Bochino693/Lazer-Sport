/* ======================================================================
   O BRINQUEDÃO DE BLOCOS: uma lógica só para montar o que quiser.

   Só cálculo, sem three.js. O brinquedo é uma malha (módulos de ~1 m) e uma
   lista de blocos: o que vai no térreo (campo de futebol, lojinha, piscina,
   cama elástica, percurso, escorregador), o que vai em cima (ondas, túnel,
   sacos, rolos, mirante, a curva do tobogã) e as torres que pegam os dois
   (subida, torre redonda, torre do tobogã, espiral). Um bloco embaixo não
   prende o de cima: campo embaixo e ondas em cima, lojinhas e túnel...

   A estrutura sai sozinha dos blocos: coluna em cada nó, travessa entre
   nós, piso por módulo, rede em todo lado aberto do alto e a boca livre
   onde há descida. É a mesma saída dos outros brinquedos da casa (peças,
   módulos e regras): o 3D, a montagem e as pranchas leem igual.

   Um bloco: { t, x, z, w, d, ... } em módulos; x da esquerda para a direita
   de quem olha de frente, z do fundo (0) para a frente. A malha pode ter
   vazio: é assim que o circuito faz L, U ou uma linha suspensa, e as
   máquinas ficam embaixo (`ocupacaoDe` diz ao motor o que sobra livre).
   Opções: `n` (2: segundo andar), `vira` (frente, tras, esq, dir), `loja`,
   `arte` (o fechamento da frente), `fundo` (a arte do campo), `esporte`.

   As medidas (módulo de 1,02 × 0,96, piso a 2,19, topo a 3,20, coluna a cada
   dois módulos, ondas de 1,3 a 2,5 × 0,70 m, arco de 66 × 54 cm) são as dos
   projetos da própria fábrica.
   ====================================================================== */
import { TEMAS, ARTES, LOJAS_DA_VILA, NOMES_DAS_LOJAS, ESPORTES } from "./casa.js";
import { sorteio } from "./motor.js";
import { BLOCOS_DO_PARQUE, MODELOS_DO_PARQUE, MEDIDAS_DO_PARQUE, QUER_NO_PARQUE, montarParque } from "./parque.js";
import { comporParque } from "./parque-planta.js";
import { BLOCOS_DO_MUNDO, MODELOS_DO_MUNDO, MEDIDAS_DO_MUNDO, QUER_NO_MUNDO, montarMundo, comporMundo } from "./mundo.js";

const a3 = (v) => Math.round(v * 1000) / 1000, cm = (v) => (Math.round(v * 100) / 100).toFixed(2).replace(".", ",");
export const MEDIDAS = { coluna: 0.09, travessa: 0.08, base: 0.1, modulo: 1.05, menor: 0.82, maior: 1.32, guarda: 1.02 };
/** Camada: 0 térreo, 1 em cima (o 1º ou o 2º andar: `n`), 2 do chão ao topo. `piso`: anda-se nele. `vira`: tem lado. `alto`: pede 2 m livres embaixo. */
export const BLOCOS = {
  campo: { nome: "Campo", camada: 0, w: 4, d: 3, min: [2, 2], icone: "bi-dribbble", cor: "#2f9e44", alto: 1, sub: "gols, grama e estádio no fundo" },
  loja: { nome: "Lojinha", camada: 0, w: 1, d: 1, min: [1, 1], max: [2, 2], icone: "bi-shop-window", cor: "#ec4899", alto: 1, vira: 1, sub: "mercadinho, cozinha, salão..." },
  piscina: { nome: "Piscina de bolinhas", camada: 0, w: 2, d: 2, min: [1, 1], icone: "bi-circle-fill", cor: "#1e8fff" },
  cubos: { nome: "Piscina de cubos", camada: 0, w: 2, d: 2, min: [1, 1], icone: "bi-box-fill", cor: "#7c5cff" },
  cama: { nome: "Cama elástica", camada: 0, w: 2, d: 2, min: [1, 1], icone: "bi-arrow-down-up", cor: "#5b6b7c" },
  percurso: { nome: "Percurso de espuma", camada: 0, w: 2, d: 1, min: [1, 1], icone: "bi-triangle-fill", cor: "#f59e0b" },
  escorregador: { nome: "Escorregador", camada: 0, w: 2, d: 1, min: [1, 1], icone: "bi-graph-down", cor: "#facc15", vira: 1, padrao: "esq", sub: "pode cair dentro da piscina" },
  piso: { nome: "Piso com janela", camada: 1, w: 1, d: 1, min: [1, 1], icone: "bi-square", cor: "#f97316", piso: 1 },
  ondas: { nome: "Ondas", camada: 1, w: 4, d: 1, min: [1, 1], icone: "bi-water", cor: "#0ea5e9", piso: 1, sub: "fitas onduladas no andar de cima" },
  tunel: { nome: "Túnel de tela", camada: 1, w: 2, d: 1, min: [1, 1], icone: "bi-circle", cor: "#eab308", piso: 1 },
  redev: { nome: "Rede em V", camada: 1, w: 2, d: 1, min: [1, 1], icone: "bi-chevron-double-down", cor: "#d9a406", piso: 1 },
  sacos: { nome: "Sacos de empurrar", camada: 1, w: 1, d: 1, min: [1, 1], icone: "bi-grip-vertical", cor: "#ef4444", piso: 1 },
  rolos: { nome: "Saco e rolos", camada: 1, w: 1, d: 1, min: [1, 1], icone: "bi-list", cor: "#ec4899", piso: 1 },
  triangulos: { nome: "Obstáculos de espuma", camada: 1, w: 2, d: 1, min: [1, 1], icone: "bi-triangle", cor: "#38bdf8", piso: 1 },
  almofadas: { nome: "Aperto de espuma", camada: 1, w: 1, d: 1, min: [1, 1], icone: "bi-pause-fill", cor: "#a855f7", piso: 1 },
  varas: { nome: "Varas penduradas", camada: 1, w: 1, d: 1, min: [1, 1], icone: "bi-distribute-horizontal", cor: "#2563eb", piso: 1 },
  toboga: { nome: "Tobogã em espiral", camada: 1, w: 2, d: 2, min: [2, 2], max: [2, 2], icone: "bi-tornado", cor: "#ff7a1a", vira: 1, padrao: "frente", sub: "em volta da quina de um piso" },
  subida: { nome: "Subida", camada: 2, w: 1, d: 1, min: [1, 1], icone: "bi-ladder", cor: "#22c55e", piso: 1, sobe: 1, sub: "meio piso em meio piso" },
  redonda: { nome: "Torre redonda", camada: 2, w: 1, d: 1, min: [1, 1], icone: "bi-record-circle", cor: "#84cc16", piso: 1, sobe: 1, sub: "argolas com rede para escalar" },
  muro: { nome: "Muro de ondas", camada: 2, w: 4, d: 1, min: [2, 1], icone: "bi-tsunami", cor: "#f97316", piso: 1, sobe: 1, sub: "ondas furadas do chão ao topo" },
  torre: { nome: "Torre", camada: 2, w: 1, d: 1, min: [1, 1], icone: "bi-building", cor: "#db2777", piso: 1, sobe: 1, sub: "sobe até o piso mais alto" },
};
Object.assign(BLOCOS, BLOCOS_DO_PARQUE, BLOCOS_DO_MUNDO);
/**
 * As famílias de blocos: o brinquedão (módulo de ~1 m, dois andares), o parque de trampolins (módulo de ~2 m, um
 * piso elevado) e o mundo de bolinhas (módulo de 1 m, formas soltas num mar). `aberta`: o vazio entre os blocos faz
 * parte do brinquedo (corredor ou mar), então a malha não encolhe em volta deles.
 */
export const FAMILIAS = { blocos: { nome: "Brinquedão", V: MEDIDAS }, parque: { nome: "Parque de trampolins", V: MEDIDAS_DO_PARQUE, aberta: 1 }, mundo: { nome: "Mundo de bolinhas", V: MEDIDAS_DO_MUNDO, aberta: 1 } };
export const medidasDe = (area) => (FAMILIAS[area] || FAMILIAS.blocos).V;
export const eDeBlocos = (area) => area in FAMILIAS;
export const eAberta = (area) => !!(FAMILIAS[area] || {}).aberta;
export const blocosDa = (area) => Object.fromEntries(Object.entries(BLOCOS).filter(([, b]) => (b.fam || "blocos") === area));
export const FECHOS = { "": "O do bloco", rede: "Rede", janela: "Janela em X", castelo: "Janela de castelo", marca: "Placa com o nome", furado: "Furado", discos: "Discos", estrelas: "Estrelas", liso: "Liso", aberto: "Aberto" };
export const FUNDOS_DO_CAMPO = ["estadio", "torcida", "nenhum"];
export const BASES = { "": "Sem base", grama: "Grama", madeira: "Madeira", azul: "Azul" };
export const VIRAR = { frente: "Para a frente", tras: "Para o fundo", esq: "Para a esquerda", dir: "Para a direita" };
const GIRO = { dir: 0, tras: 90, esq: 180, frente: 270 }, FRENTE = { frente: 0, dir: 90, tras: 180, esq: 270 }, PASSO = { dir: [1, 0], esq: [-1, 0], frente: [0, 1], tras: [0, -1] }, OPOSTO = { dir: "esq", esq: "dir", frente: "tras", tras: "frente" };
const andarDe = (b) => (BLOCOS[b.t].camada === 1 ? (b.n === 2 ? 2 : 1) : 0);
/** As camadas que o bloco toma: 0 o térreo, 1 e 2 os andares, 3 o vão livre do térreo (o escorregador cai DENTRO da piscina). */
export function camadasDe(b) {
  const B = BLOCOS[b.t]; if (B.camada === 2) return [0, 1, 2, 3];
  if (b.t === "toboga") return b.n === 2 ? [1, 2, 3] : [1, 3];
  if (B.camada === 1) return [andarDe(b)];
  return b.t === "escorregador" ? [3] : b.t === "piscina" || b.t === "cubos" ? [0] : [0, 3];
}
const celulas = (b) => Array.from({ length: b.w * b.d }, (_, q) => [b.x + (q % b.w), b.z + Math.floor(q / b.w)]);
/** O tobogã gira em volta da coluna da quina de UM piso: essa célula os dois dividem. */
const dividem = (a, b) => { const [t, p] = a.t === "toboga" ? [a, b] : [b, a]; return t.t === "toboga" && BLOCOS[p.t].camada === 1 && p.t !== "toboga" && andarDe(t) === andarDe(p) && celulas(t).filter(([i, k]) => i >= p.x && i < p.x + p.w && k >= p.z && k < p.z + p.d).length === 1; };

/** Quantos módulos cabem num vão. */
export const modulosEm = (v, area) => { const V = medidasDe(area); return Math.max(1, Math.round((v - V.coluna) / V.modulo)); };
export const vaoDe = (n, area) => { const V = medidasDe(area); return a3(n * V.modulo + V.coluna); };
/** O tamanho de um módulo da área `o`: [largura, fundo]. */
export const moduloDe = (o) => { const c = medidasDe(o.area).coluna; return [(o.w - c) / o.nx, (o.d - c) / o.nz]; };
/** A malha de uma área esticada: os módulos ficam do tamanho certo e entram ou saem no fim. */
export function ajustarMalha(o) {
  const V = medidasDe(o.area), maior = eAberta(o.area) ? V.maior : 1.24, menor = eAberta(o.area) ? V.menor : 0.86;
  const certo = (v, n, usados) => { let q = Math.max(1, n || modulosEm(v, o.area)); while ((v - V.coluna) / q > maior) q++; while (q > Math.max(1, usados) && (v - V.coluna) / q < menor) q--; return q; };
  const l = o.blocos || [], ux = Math.max(1, ...l.map((b) => b.x + b.w)), uz = Math.max(1, ...l.map((b) => b.z + b.d)); o.nx = certo(o.w, o.nx, ux); o.nz = certo(o.d, o.nz, uz); return o;
}
/** Os blocos sozinhos, na família da área. */
export const comporArea = (area, nx, nz, alto, quer, semente) => (area === "parque" ? comporParque(nx, nz, { H: alto, ...(quer || {}) }, semente, sorteio) : area === "mundo" ? comporMundo(nx, nz, quer || {}, sorteio(semente * 13 + 7), (b, l) => cabeBloco(b, l, nx, nz), alto) : comporBlocos(nx, nz, alto, quer, semente));
export const modelosDa = (area) => (area === "parque" ? MODELOS_DO_PARQUE : area === "mundo" ? MODELOS_DO_MUNDO : MODELOS_DE_BLOCOS);
export const querDa = (area) => (area === "parque" ? QUER_NO_PARQUE : area === "mundo" ? QUER_NO_MUNDO : QUER);
/** O mundo de bolinhas a partir da área (o mesmo formato de montarBlocos). */
export function montarOMundo(W, D, H, semente, op = {}) {
  const nx = op.nx || modulosEm(W, "mundo"), nz = op.nz || modulosEm(D, "mundo"), lista = op.blocos ? op.blocos : comporArea("mundo", nx, nz, H, {}, semente);
  return montarMundo(W, D, H, semente, limparBlocos(lista.filter((b) => (BLOCOS[b.t] || {}).fam === "mundo"), nx, nz), nx, nz, op);
}
/** O parque de trampolins a partir da área (o mesmo formato de montarBlocos). */
export function montarOParque(W, D, H, semente, op = {}) {
  const nx = op.nx || modulosEm(W, "parque"), nz = op.nz || modulosEm(D, "parque"), lista = op.blocos ? op.blocos : comporArea("parque", nx, nz, H, { malha: op.estilo === "malha" }, semente);
  return montarParque(W, D, H, semente, limparBlocos(lista.filter((b) => (BLOCOS[b.t] || {}).fam === "parque"), nx, nz), nx, nz, op);
}
/** O bloco cabe ali (na malha e sem pisar noutro da mesma camada)? */
export function cabeBloco(b, lista, nx, nz) {
  if (b.x < 0 || b.z < 0 || b.x + b.w > nx || b.z + b.d > nz) return false;
  return !lista.some((o) => o !== b && b.x < o.x + o.w && b.x + b.w > o.x && b.z < o.z + o.d && b.z + b.d > o.z && camadasDe(o).some((c) => camadasDe(b).includes(c)) && !dividem(o, b));
}
/** Só blocos conhecidos, dentro da malha e sem sobreposição. */
export function limparBlocos(lista, nx, nz) {
  const s = [];
  for (const q of lista || []) {
    if (!BLOCOS[q.t]) continue; const B = BLOCOS[q.t], n = (v, p) => (Number.isFinite(+v) ? Math.round(+v) : p), b = { ...q, x: n(q.x, 0), z: n(q.z, 0), w: Math.max(1, n(q.w, B.w)), d: Math.max(1, n(q.d, B.d)) };
    if (Math.max(b.w, b.d) < Math.max(...B.min) || Math.min(b.w, b.d) < Math.min(...B.min)) continue;
    if (B.max) { b.w = Math.min(b.w, B.max[0]); b.d = Math.min(b.d, B.max[1]); }
    if (cabeBloco(b, s, nx, nz)) s.push(b);
  }
  return s;
}
/** As alturas: { topo, andar (o piso de cima), alto (o 2º andar ou o piso da torre), dois }. */
export function alturasDe(lista, op, H) {
  const G = MEDIDAS.guarda, pedeAlto = lista.some((b) => BLOCOS[b.t].alto), dois = lista.some((b) => andarDe(b) === 2), usual = dois ? (pedeAlto ? 4.2 : 4) : pedeAlto ? 3.2 : 2.6;
  const topo = a3(Math.min(H, Math.max(Math.min(dois ? 3.4 : pedeAlto ? 3.05 : 2.4, H), op.alto || usual))), alto2 = a3(topo - G);
  const andar = a3(dois ? Math.max(0.9, Math.min(op.andar || Math.max(pedeAlto ? 2.05 : 0, alto2 - 1.08), alto2 - 0.95)) : Math.max(0.9, Math.min(op.andar || (pedeAlto || topo > 3 ? Math.min(2.19, topo - G) : topo - 1.09), topo - 0.95)));
  return { topo, andar, alto: dois || topo - andar > 1.65 ? alto2 : andar, dois };
}

const guardados = new Map();
/** O chão que o brinquedo toma e o que passa por baixo dele, sem o giro: { chao: [ret], alto: [{ ...ret, y }], postes: [ret] }. */
export function ocupacaoDe(o, pe) {
  const k = JSON.stringify([o.w, o.d, pe, o.semente, o.blocos, o.nx, o.nz, o.alto, o.andar]); if (guardados.has(k)) return guardados.get(k);
  const e = montarBlocos(o.w, o.d, pe - 0.02, o.semente || 1, { blocos: o.blocos, nx: o.nx, nz: o.nz, alto: o.alto, andar: o.andar, cores: TEMAS.selva.casa }); if (guardados.size > 60) guardados.delete(guardados.keys().next().value);
  guardados.set(k, e.ocupacao); return e.ocupacao;
}

/**
 * De blocos para peças: { pecas, modulos, regras, avisos, niveis, topo, altura, perfil, titulo, nx, nz, ocupacao }.
 * `op`: { cores, blocos, nx, nz, alto, andar, base, texto, sem }.
 */
export function montarBlocos(W, D, H, semente, op = {}) {
  const V = MEDIDAS, C = op.cores || TEMAS.colorido.casa, sem = new Set(op.sem || []), pc = V.coluna, pt = V.travessa, nx = op.nx || modulosEm(W), nz = op.nz || modulosEm(D);
  const lista = limparBlocos((op.blocos ? op.blocos : comporBlocos(nx, nz, op.alto || H, {}, semente)).filter((b) => !(BLOCOS[b.t] || {}).fam), nx, nz), { topo, andar, alto, dois } = alturasDe(lista, op, H);
  const sozinho = lista.length === 1; const mx = (W - pc) / nx, mz = (D - pc) / nz, X = (i) => a3(-W / 2 + pc / 2 + i * mx), Z = (k) => a3(-D / 2 + pc / 2 + k * mz);
  const pecas = [], modulos = [], avisos = [], por = (tipo, p, d, r, cor, extra) => pecas.push({ tipo, p: p.map(a3), r: ((r || 0) % 360 + 360) % 360, d, cor, ...(extra || {}) });
  const claro = (c) => { const n = parseInt(c.slice(1), 16); return ((n >> 16) * 0.3 + ((n >> 8) & 255) * 0.59 + (n & 255) * 0.11) > 150; }, REDE = op.corDaRede || (claro(C.coluna) ? "#eef2f6" : "#1f2937"), TUBOS = C.tubos || [C.toboga, C.espuma[1], C.espuma[2] || C.toboga];
  let vez = Math.floor(semente) % 4; const E = (i) => C.espuma[((i % C.espuma.length) + C.espuma.length) % C.espuma.length], espuma = () => E(vez++), pisoCor = (i) => C.pisos[((i % C.pisos.length) + C.pisos.length) % C.pisos.length];

  /* ------------------------------------------------ quem está em cada módulo */
  const mapa = [0, 1, 2, 3].map(() => new Map()), ch = (i, k) => i + "|" + k, em = (c, i, k) => mapa[c].get(ch(i, k)) || null;
  for (const b of [...lista].sort((a, b) => (a.t === "toboga") - (b.t === "toboga"))) for (const c of camadasDe(b)) for (const [i, k] of celulas(b)) if (!mapa[c].has(ch(i, k))) mapa[c].set(ch(i, k), b);
  const anda = (b) => !!b && !!BLOCOS[b.t].piso, caixa = (b) => ({ xa: X(b.x), xb: X(b.x + b.w), za: Z(b.z), zb: Z(b.z + b.d), xc: (X(b.x) + X(b.x + b.w)) / 2, zc: (Z(b.z) + Z(b.z + b.d)) / 2, L: a3(b.w * mx), P: a3(b.d * mz) });
  const topoBaixo = topo <= 2.8 ? topo : andar; // a gaiola do que é só térreo: até o topo nos brinquedos baixos, até o andar nos altos
  const chaoDe = (b) => (b.n === 2 ? alto : andar), tetoDe = (b) => (dois && andarDe(b) === 1 && celulas(b).some(([i, k]) => { const c = em(2, i, k); return c && c !== b; }) ? alto : topo);

  /* ------------------------------------------------ os nós e as travessas */
  const nos = new Map(), no = (i, k, y, firme = true, base = 0) => { const c = ch(i, k), n = nos.get(c); if (!n) nos.set(c, { i, k, y, firme, base }); else { n.y = Math.max(n.y, y); n.firme = n.firme || firme; n.base = Math.min(n.base, base); } }, trechos = new Map();
  const lado = (i0, k0, i1, k1, y) => { const emX = k0 === k1, c = `${emX ? "x" : "z"}|${emX ? k0 : i0}|${y.toFixed(2)}`, s = trechos.get(c) || trechos.set(c, new Set()).get(c); for (let v = emX ? i0 : k0; v < (emX ? i1 : k1); v++) s.add(v); };
  /** A volta de um bloco: nós a cada `passo` módulos e as travessas nas alturas dadas. */
  function volta(b, passo, ate, ys, firme = true, base = 0) {
    const corta = (n, p) => { const q = Math.max(1, Math.ceil(n / p)), r = []; for (let i = 0; i <= q; i++) r.push(Math.round((n * i) / q)); return [...new Set(r)]; }, xs = corta(b.w, passo[0]), zs = corta(b.d, passo[1]);
    for (const i of xs) for (const k of [0, b.d]) no(b.x + i, b.z + k, ate, firme, base); for (const k of zs) for (const i of [0, b.w]) no(b.x + i, b.z + k, ate, firme, base);
    for (const y of ys) { for (const k of [0, b.d]) lado(b.x, b.z + k, b.x + b.w, b.z + k, y); for (const i of [0, b.w]) lado(b.x + i, b.z, b.x + i, b.z + b.d, y); }
  }
  /** O piso de um bloco, módulo a módulo, com as travessas dele embaixo e em cima. */
  function chao(b, y, teto, cor) {
    for (let i = 0; i <= b.w; i++) for (let k = 0; k <= b.d; k++) no(b.x + i, b.z + k, teto, false, y - pt);
    for (const v of [y, teto]) { for (let i = 0; i <= b.w; i++) lado(b.x + i, b.z, b.x + i, b.z + b.d, v); for (let k = 0; k <= b.d; k++) lado(b.x, b.z + k, b.x + b.w, b.z + k, v); }
    if (cor) for (const [i, k] of celulas(b)) por("plataforma", [X(i + 0.5), y + 0.03, Z(k + 0.5)], { largura: a3(mx - 0.02), profundidade: a3(mz - 0.02), espessura: 0.05 }, 0, cor);
  }

  /* ------------------------------------------------ as bocas: por onde se desce do alto */
  const bocas = new Map(), borda = (n, i, k, d) => n + (d === "frente" ? `x|${i}|${k + 1}` : d === "tras" ? `x|${i}|${k}` : d === "esq" ? `z|${i}|${k}` : `z|${i + 1}|${k}`);
  /** As células do bloco `b` encostadas no lado `d` dele que têm piso do outro lado, no andar `n`. */
  const encosta = (b, d, n = 1) => { const s = [], [dx, dz] = PASSO[d]; for (const [i, k] of celulas(b)) { const i2 = i + dx, k2 = k + dz; if (i2 >= b.x && i2 < b.x + b.w && k2 >= b.z && k2 < b.z + b.d) continue; const v = em(n, i2, k2); if (anda(v) && v !== b) s.push({ i, k, viz: v, vi: i2, vk: k2 }); } return s; };
  const ladoDe = (b, n) => { const quer = b.vira || BLOCOS[b.t].padrao || "frente"; for (const d of [quer, "frente", "esq", "dir", "tras"]) if (encosta(b, OPOSTO[d], n).length) return d; return null; };

  /* ------------------------------------------------ bloco a bloco */
  const comLuz = [];
  for (const b of lista) {
    const B = BLOCOS[b.t], { xa, xb, za, zb, xc, zc, L, P } = caixa(b), noAlto = B.camada === 1, y = noAlto ? chaoDe(b) : 0, T = noAlto ? tetoDe(b) : topo, livre = T - y - pt, frenteLivre = !em(0, b.x, b.z + b.d) && !em(3, b.x, b.z + b.d); let nome = B.nome, h = T;
    const emX = L >= P, comp = emX ? L : P, larg = emX ? P : L, r0 = emX ? 0 : 90, ao = (u, v = 0) => (emX ? [xc + u, zc + v] : [xc + v, zc + u]), passo2 = [Math.max(1, Math.floor(2.3 / mx)), Math.max(1, Math.floor(2.3 / mz))];
    const degrau = (x, l = 0.8, alt = 0.3) => por("degraus_espuma", [x, 0, a3(zb + pc / 2 + (alt > 0.35 ? 0.3 : 0.17))], { largura: a3(Math.min(l, L * 0.8)), altura: alt, degraus: alt > 0.35 ? 2 : 1 }, 90, C.degrau || E(1), { cor2: E(0) });
    switch (b.t) {
      case "campo": {
        h = topoBaixo; const K = ESPORTES[b.esporte] ? b.esporte : "futebol", e = ESPORTES[K]; nome = e.nome; volta(b, passo2, h, [V.base, h]);
        const cl = a3(comp - pc - 0.02), cp = a3(larg - pc - 0.02), pt2 = (u, v) => { const [x, z] = ao(u, v); return [x, 0.02, z]; };
        por("campo", [xc, 0.012, zc], { largura: cl, profundidade: cp, linhas: Object.keys(ESPORTES).indexOf(K) }, r0, e.piso[0], { cor2: e.piso[1] });
        const lg = a3(Math.min(2.4, Math.max(0.9, cp * 0.4))), ag = a3(Math.min(1.7, Math.max(0.75, lg * 0.66), h - 0.5)), g = emX ? 0 : 90; if (e.gol) for (const s of [-1, 1]) por("gol", pt2(s * (cl / 2 - 0.45), 0), { largura: lg, altura: ag }, emX ? (s < 0 ? 90 : 270) : s < 0 ? 0 : 180, "#ffffff");
        if (e.cesta) for (const s of [-1, 1]) por("tabela", pt2(s * (cl / 2 - 0.2), 0), { altura: a3(Math.min(2.4, h - 0.7)) }, emX ? (s < 0 ? 90 : 270) : s < 0 ? 0 : 180, C.travessa); if (e.rede) por("rede_volei", [xc, 0.02, zc], { largura: a3(cp - 0.2), altura: a3(Math.min(1.9, h - 0.2)) }, 90 + g, C.coluna, { cor2: C.travessa });
        const fundo = b.fundo || "estadio"; if (fundo !== "nenhum") por("painel_estadio", [xc, 0.12, a3(za + pc / 2 + 0.03)], { largura: a3(L - pc), altura: a3(h - pt - 0.2), arte: FUNDOS_DO_CAMPO.indexOf(fundo) }, 0, "#0f2c52"); else redeX(b.x, b.x + b.w, b.z, 0.12, h - pt); for (const i of [0, b.w]) redeZ(b.x + i, b.z, b.z + b.d, 0.12, h - pt);
        // a frente com rede e uma entrada de um módulo
        const p = Math.floor(b.w / 2); if (p) redeX(b.x, b.x + p, b.z + b.d, 0.12, h - pt); if (p + 1 < b.w) redeX(b.x + p + 1, b.x + b.w, b.z + b.d, 0.12, h - pt); no(b.x + p, b.z + b.d, h); no(b.x + p + 1, b.z + b.d, h);
        let k0 = 0; while (k0 < b.d && em(1, b.x, b.z + k0)) k0++; if (k0 < b.d) por("teto_rede", [xc, h - 0.05, (Z(b.z + k0) + zb) / 2], { largura: a3(L - pc), profundidade: a3((b.d - k0) * mz - pc) }, 0, REDE); break; }
      case "loja": {
        const d = b.vira || "frente", vx = d === "frente" || d === "tras", l = vx ? L : P, fun = vx ? P : L, dl = a3(Math.min(0.95, fun - 0.06)), rec = Math.max(0, (fun - dl) / 2 - 0.02), al = a3(Math.min(1.96, (em(1, b.x, b.z) ? andar - 0.12 : topo - 0.3))), chave = LOJAS_DA_VILA.includes(b.loja) ? b.loja : LOJAS_DA_VILA[(b.x + Math.floor(semente)) % LOJAS_DA_VILA.length]; nome = NOMES_DAS_LOJAS[chave]; h = al;
        por("loja", [xc + PASSO[d][0] * rec, 0.03, zc + PASSO[d][1] * rec], { largura: a3(Math.min(1.9, l - pc - 0.01)), altura: al, profundidade: dl, loja: LOJAS_DA_VILA.indexOf(chave), inteira: 1 }, FRENTE[d], pisoCor(b.x)); if (d === "frente") comLuz.push(b); break; }
      case "piscina": case "cubos": case "cama": {
        h = topoBaixo; const as = b.t === "cama" ? 0.6 : 0.5, saia = C.saia[0], dentro = b.w > 2 || b.d > 2; volta(b, dentro && andar < topo && em(1, b.x, b.z) ? [1, 1] : passo2, h, [V.base, a3(as + 0.02), h]);
        if (b.t === "cama") por("cama", [xc, 0, zc], { largura: a3(L - pc - 0.02), profundidade: a3(P - pc - 0.02), altura: as }, 0, pisoCor(0)); else por(b.t === "cubos" ? "espuma" : "piscina", [xc, 0, zc], { largura: a3(L - pc - 0.02), profundidade: a3(P - pc - 0.02), altura: as }, 0, saia, b.t === "cubos" ? { cor2: E(1) } : C.bolas ? { cor2: C.bolas[0], cor3: C.bolas[1] } : null);
        por("painel", [xc, 0.02, zb], { largura: a3(L - pc), altura: a3(as - 0.06), espessura: 0.05 }, 0, saia); [xa, xb].forEach((x, i) => { if (!em(0, i ? b.x + b.w : b.x - 1, b.z)) por("painel", [x, 0.02, zc], { largura: a3(P - pc), altura: a3(as - 0.06), espessura: 0.05 }, 90, saia); });
        if (frenteLivre) { // a entrada: o arco de 66 × 54 cm da casa e os dois degraus; o resto da frente é rede
          const pe = b.w > 1 ? (b.entrada === "dir" ? b.x + b.w - 1 : b.x) : b.x, xe = X(pe + 0.5); por("arco_entrada", [xe, as + 0.02, zb], { largura: 0.66, altura: 0.54 }, 0, C.arco || C.coluna); degrau(xe, 0.7, 0.5); redeX(b.x, pe, b.z + b.d, as + 0.05, h - pt); redeX(pe + 1, b.x + b.w, b.z + b.d, as + 0.05, h - pt); no(pe, b.z + b.d, h); no(pe + 1, b.z + b.d, h);
        }
        redeX(b.x, b.x + b.w, b.z, as + 0.05, h - pt); for (const i of [0, b.w]) if (!em(0, i ? b.x + b.w : b.x - 1, b.z)) redeZ(b.x + i, b.z, b.z + b.d, as + 0.05, h - pt); break; }
      case "percurso": {
        h = andar; volta(b, [1, 1], andar, [V.base]); for (const [i, k] of celulas(b)) por("plataforma", [X(i + 0.5), 0.12, Z(k + 0.5)], { largura: a3(mx - 0.02), profundidade: a3(mz - 0.02), espessura: 0.05 }, 0, pisoCor(1));
        for (let i = 0; i < b.w; i++) { const x = X(b.x + i + 0.5); if ((i + Math.floor(semente)) % 3 === 2) for (const s of [-0.26, 0.26]) por("almofada", [x + s, 0.15, zc + (s > 0 ? 0.2 : -0.2) * P], { largura: 0.12, altura: a3(Math.min(1.5, andar - 0.4)), profundidade: a3(P * 0.42) }, 0, espuma()); else por("triangulo", [x, 0.15, zc], { largura: a3(mx * 0.55), altura: 0.36, profundidade: a3(P - pc - 0.04) }, 0, E(2)); }
        redeX(b.x, b.x + b.w, b.z, 0.17, andar - pt); if (frenteLivre) degrau(xa + mx * 0.5, 0.85, 0.2); break; }
      case "escorregador": {
        const d = ladoDe(b, 1) || (sozinho ? b.vira || B.padrao : null); if (!d) { avisos.push(`${B.nome}: encoste a parte alta numa subida ou num bloco com piso em cima.`); break; } const e = encosta(b, OPOSTO[d], 1), vx = d === "dir" || d === "esq", c0 = vx ? L : P, lt = vx ? P : L, naPiscina = em(0, b.x, b.z), solo = naPiscina ? 0.42 : 0.02;
        // de uma subida, sai do meio piso mais perto de 45°; de um piso, do andar
        const daSubida = e.find((c) => c.viz.t === "subida" || c.viz.t === "torre"), ys = daSubida ? degrausDa(daSubida.viz) : [], alt = daSubida && (naPiscina || c0 < andar) ? ys.filter((v) => v > 0.7 && v <= Math.max(0.95, c0 * 0.75)).pop() || ys[1] || andar : sozinho ? a3(Math.min(andar, Math.max(0.6, c0 * 0.58))) : andar; h = alt + 0.9; if (alt > andar - 0.05) e.forEach((c) => bocas.set(borda(1, c.vi, c.vk, d), "livre"));
        if (c0 < alt * 0.95) avisos.push(`${B.nome}: curto para descer de ${cm(alt)} m; estique para ${Math.ceil((alt * 1.15) / (vx ? mx : mz))} módulos.`); const pistas = Math.max(1, Math.round((lt - 0.06) / 0.34)), lp = (lt - 0.08) / pistas, [dx, dz] = PASSO[d];
        por("escorregador_onda", [xc, solo, zc], { comprimento: a3(c0 - 0.06), altura: a3(alt + 0.05 - solo), largura: a3(lt - 0.1), pistas }, GIRO[d], C.escorregador || C.toboga, { cor2: C.escorregador2 || C.escorregador || E(1) });
        if (!naPiscina) por("colchonete", [xc + dx * (c0 / 2 + 0.12), 0, zc + dz * (c0 / 2 + 0.12)], { largura: vx ? 0.75 : a3(lt), profundidade: vx ? a3(lt) : 0.75, espessura: 0.08 }, 0, pisoCor(0)); void lp; break; }
      case "subida": case "torre": case "redonda": {
        const ate = b.t === "torre" || (dois && Object.keys(PASSO).some((d) => encosta(b, d, 2).length)) ? alto : andar, ys = degrausDa(b); volta(b, [1, 1], topo, [...new Set([V.base, andar, topo, ...(ate > andar ? [alto] : [])])]);
        if (b.t === "redonda") { const dia = a3(Math.min(L, P) + 0.12); [V.base, ...ys, ate].forEach((v, i, l) => por("argola", [xc, v, zc], { diametro: dia, cheio: i ? 0.5 : 1, inclina: i && i < l.length - 1 ? (i % 2 ? 9 : -9) : 0 }, (i % 2) * 180, C.coluna, { cor2: E(i) })); por("argola", [xc, topo - 0.03, zc], { diametro: dia, cheio: 0, inclina: 0 }, 0, C.coluna, { cor2: C.coluna }); } else {
          // cada meio piso tem as travessas dele, como na torre dos circuitos da casa
          por("plataforma", [xc, V.base + 0.03, zc], { largura: a3(L - 0.02), profundidade: a3(P - 0.02), espessura: 0.05 }, 0, pisoCor(1)); ys.forEach((v, i) => { por("meio_piso", [xc, v + 0.03, zc], { largura: a3(L - pc), profundidade: a3(P - pc), espessura: 0.05 }, i % 2 ? 180 : 0, pisoCor(i)); if (Math.abs(v - andar) > 0.12) for (const i2 of [0, b.w]) lado(b.x + i2, b.z, b.x + i2, b.z + b.d, v); });
          if (ate > andar) por("meio_piso", [xc, andar + 0.03, zc], { largura: a3(L - 0.02), profundidade: a3(P - 0.02), espessura: 0.05 }, 0, pisoCor(1)); por("meio_piso", [xc, ate + 0.03, zc], { largura: a3(L - 0.02), profundidade: a3(P - 0.02), espessura: 0.05 }, 180, pisoCor(0));
          if (b.t === "torre") por("sacos", [xc, ate + 0.2, zc], { largura: a3(L * 0.5), altura: a3(topo - ate - 0.3), quantidade: 1 }, 0, espuma());
        }
        const baixo = ["tras", "esq", "dir"]; if (!frenteLivre) baixo.push("frente"); for (const d of baixo) for (const [i, k] of celulas(b)) { const v = em(0, i + PASSO[d][0], k + PASSO[d][1]) || em(3, i + PASSO[d][0], k + PASSO[d][1]); if (v === b || (v && (v.t === "percurso" || v.t === "escorregador" || BLOCOS[v.t].camada === 2))) continue; if (v && em(3, i + PASSO[d][0], k + PASSO[d][1])) continue; fecho(1, i, k, d, 0.17, andar - pt, "rede"); } if (frenteLivre) degrau(xc, 0.75, 0.2); break; }
      case "muro": {
        volta(b, passo2, topo, [V.base, topo]); for (const [i, k] of celulas(b)) por("plataforma", [X(i + 0.5), 0.12, Z(k + 0.5)], { largura: a3(mx - 0.02), profundidade: a3(mz - 0.02), espessura: 0.05 }, 0, pisoCor(0));
        const lo = a3(Math.min(0.74, larg - pc - 0.06)), linhas = Math.max(3, Math.round((topo - 1) / 0.48)), fita = (u, c, v, cor, amp, ciclos, sobe) => { const [x, z] = ao(u); por("onda", [x, v, z], { comprimento: a3(c), largura: lo, amplitude: amp, ciclos, ...(sobe ? { sobe: a3(sobe) } : {}) }, r0, cor, { cor2: C.coluna }); }, util = comp - pc - 0.1, cic = Math.max(1, Math.round(util / 1.9));
        fita(0, util, 0.42, E(0), 0.1, cic); fita(0, util, topo - 0.22, E(1), 0.08, cic); let n = Math.floor(semente) % 3; for (let j = 0; j < linhas; j++) { const v = 0.86 + ((topo - 1.5) * j) / Math.max(1, linhas - 1); let u = -util / 2 + (j % 2 ? 0.05 : 0.5); while (u < util / 2 - 0.9) { const c = Math.min([2.05, 1.45, 1.85, 1.3][n % 4], util / 2 - u); if (c < 1) break; fita(u + c / 2, c, v + ((n % 3) - 1) * 0.07, E(n % 4 === 3 ? 1 : n % 3 ? 0 : 2), 0.09, 1, n % 5 === 4 ? 0.24 : 0); u += c + 0.42; n++; } }
        for (const s of [-1, 1]) { const [x, z] = ao(s * (comp / 2 - pc / 2 - 0.06)); for (const [ya, yb, c] of [[0.5, andar * 0.62, 0], [andar * 0.62, andar - 0.06, 3]]) por("tela_furada", [x, ya, z], { largura: a3(larg - pc - 0.04), altura: a3(yb - ya - 0.04) }, r0 + 90, E(c), { cor2: C.coluna }); } if (frenteLivre || !emX) degrau(emX ? xa + 0.6 : xc, 0.8, 0.2); break; }
      case "tunel": {
        chao(b, y, T); const dia = a3(Math.min(0.88, larg - 0.12, livre - 0.06)), [p1, p2] = [ao(-comp / 2), ao(comp / 2)]; por("tunel_tela", [xc, a3(y + 0.05), zc], { comprimento: a3(comp - 0.04), diametro: dia }, r0, E(1));
        for (const [x, z] of [p1, p2]) por("painel_arte", [x, a3(y + 0.02), z], { largura: a3(larg - pc), altura: a3(livre - 0.02), arte: ARTES.indexOf("boca"), furo: a3(dia / 2 - 0.02), alto: a3(dia / 2 + 0.03) }, r0 + 90, C.painel2 || pisoCor(0), { cor2: E(1) }); break; }
      case "redev": chao(b, y, T); por("rede_v", [xc, a3(y + 0.03), zc], { comprimento: a3(comp - pc), largura: a3(larg - pc), altura: a3(livre - 0.06) }, r0, E(1), { cor2: C.coluna }); break;
      case "ondas": {
        chao(b, y, T, pisoCor(2)); const lo = a3(larg - pc - 0.02), partes = Math.max(1, Math.round(comp / 4.4)), lp = comp / partes, fita = (u0, c, v, amp, cor, ciclos, sobe) => { const [x, z] = ao(u0 + c / 2); por("onda", [x, v, z], { comprimento: a3(c), largura: lo, amplitude: amp, ciclos, ...(sobe ? { sobe } : {}) }, r0, cor, { cor2: cor }); }; let n = Math.floor(semente) % C.espuma.length;
        for (let p = 0; p < partes; p++) { const u0 = -comp / 2 + p * lp + 0.06, c = lp - 0.12, cresce = T - y, niveis = Math.max(1, Math.round((cresce - 0.5) / 0.42)), cic = Math.max(1, Math.round(c / 1.5)); fita(u0, c, a3(y + 0.26), 0.06, E(n++), cic, cresce > 1.3 ? (p % 2 ? -0.3 : 0.3) : 0); if (cresce > 1.35) fita(u0, c, a3(T - 0.2), 0.065, E(n++), cic, 0);
          for (let i = 1; i < niveis; i++) { const v = a3(y + 0.26 + ((cresce - 0.46) * i) / niveis), meia = Math.min(1.75, c * 0.44), de = i % 2 ? 0.02 : 0.24; for (const s of c > 3 ? [0, 1] : [i % 2]) fita(u0 + c * (de + s * 0.5) * (c > 3 ? 1 : 0.9), Math.min(meia, c - c * (de + s * 0.5)), v + (s ? 0.05 : 0), 0.07, E(n++), 1, 0); } } break; }
      case "toboga": {
        const n = andarDe(b), diaT = a3(Math.min(0.74, livre - 0.12)), S = celulas(b).filter(([i, k]) => em(n, i, k) !== b && anda(em(n, i, k))); let M = null, alt = chaoDe(b), d = b.vira || "frente", l = 1;
        if (S.length === 1) { // em volta da quina do piso: sai pela beira dele e gira na coluna
          const [i, k] = S[0], ladosLivres = [i === b.x ? "dir" : "esq", k === b.z ? "frente" : "tras"]; d = ladosLivres.includes(b.vira) ? b.vira : ladosLivres.includes("frente") ? "frente" : ladosLivres[0]; const vx = d === "dir" || d === "esq", R = Math.min(0.62, Math.max(0.5, (vx ? mz : mx) / 2 + 0.03)), qx = X(b.x + 1), qz = Z(b.z + 1), [dx, dz] = PASSO[d], perp = vx ? [0, k === b.z ? 1 : -1] : [i === b.x ? 1 : -1, 0], folga = R - (vx ? mz : mx) / 2; void dx; void dz;
          M = { x: qx + perp[0] * folga, z: qz + perp[1] * folga, R, reto: 0.02 }; const lx = Math.round(Math.cos((FRENTE[d] * Math.PI) / 180)), lz = -Math.round(Math.sin((FRENTE[d] * Math.PI) / 180)); l = perp[0] * lx + perp[1] * lz > 0 ? 1 : -1; bocas.set(borda(n, i, k, d), { y: alt, dia: diaT });
        } else {
          d = ladoDe(b, n) || (sozinho ? b.vira || B.padrao : null); if (!d) { avisos.push(`${B.nome}: ponha em volta da quina de um piso ou encoste num bloco com piso.`); break; } const e = encosta(b, OPOSTO[d], n), pref = e.find((c) => c.viz.t === "torre") || e.find((c) => c.viz.t === "piso") || e[0] || { i: b.x, k: b.z, vi: -9, vk: -9, viz: {} }, vx = d === "dir" || d === "esq"; if (pref.viz.t === "torre") alt = alto; const R = a3(Math.min(0.66, Math.max(0.52, Math.min(L, P) / 2 - 0.42))), boc = vx ? [d === "dir" ? xa : xb, Z(pref.k + 0.5)] : [X(pref.i + 0.5), d === "frente" ? za : zb], [dx, dz] = PASSO[d], reto = a3(Math.max(0.05, (vx ? L : P) / 2 - 0.05)), lado1 = vx ? (boc[1] <= zc ? 1 : -1) : boc[0] <= xc ? 1 : -1;
          M = { x: boc[0] + dx * reto + (vx ? 0 : lado1 * R), z: boc[1] + dz * reto + (vx ? lado1 * R : 0), R, reto }; const lx = Math.round(Math.cos((FRENTE[d] * Math.PI) / 180)), lz = -Math.round(Math.sin((FRENTE[d] * Math.PI) / 180)); l = (vx ? lado1 * lz : lado1 * lx) > 0 ? 1 : -1; bocas.set(borda(n, pref.vi, pref.vk, d), { y: alt, dia: diaT });
        }
        const naPiscina = !!em(0, b.x, b.z) || !!em(0, b.x + 1, b.z + 1), solo = naPiscina ? 0.42 : 0.06; h = alt + 0.9; por("espiral", [M.x, 0, M.z], { altura: a3(alt + 0.03), raio: a3(M.R), voltas: Math.max(1, Math.floor((alt - solo) / 0.86)), diametro: diaT, reto: M.reto, solo, espelhado: l > 0 ? 0 : 1 }, FRENTE[d], TUBOS[0], { cor2: TUBOS[1] || TUBOS[0], cor3: TUBOS[2] || TUBOS[0] });
        if (!naPiscina) por("disco", [M.x, 0, M.z], { diametro: a3(Math.min(1.9, Math.min(L, P) * 0.96)), espessura: 0.05 }, 0, C.tapete || E(2)); break; }
      default: { // os pisos altos com brincadeira
        chao(b, y, T, b.cor || pisoCor(b.t === "piso" ? 0 : b.n === 2 ? 1 : (b.x + b.z) % 3 === 2 ? 1 : 0)); const yb = a3(y + 0.055);
        if (b.t === "sacos") por("sacos", [xc, a3(y + 0.14), zc], { largura: a3(L * 0.5), altura: a3(livre - 0.14), quantidade: 1, profundidade: a3(P * 0.46) }, 0, E(1)); else if (b.t === "rolos") { por("sacos", [xc - L * 0.24, a3(y + 0.14), zc], { largura: 0.3, altura: a3(livre - 0.14), quantidade: 1 }, 0, E(2)); for (const v of [0.36, 0.72]) por("rolo", [xc + L * 0.26, a3(y + v), zc], { comprimento: a3(P - pc), diametro: 0.2 }, 90, E(1)); } else if (b.t === "triangulos") for (let i = 0; i < Math.max(1, Math.round(comp / 1.0)); i++) { const [x, z] = ao(-comp / 2 + (comp * (i + 0.5)) / Math.max(1, Math.round(comp))); por("triangulo", [x, yb, z], { largura: 0.46, altura: 0.3, profundidade: a3(larg - pc - 0.04) }, r0, E(i + 1)); if (i % 2) por("triangulo", [ao(-comp / 2 + (comp * i) / Math.max(1, Math.round(comp)))[0], a3(T - pt - 0.02), ao(-comp / 2 + (comp * i) / Math.max(1, Math.round(comp)))[1]], { largura: 0.5, altura: 0.26, profundidade: a3(larg - pc - 0.04), pendurado: 1 }, r0, E(3)); } else if (b.t === "almofadas") for (const [s, z] of [[-0.24, -1], [0.24, 1]]) por("almofada", [xc + s * L, yb, zc + z * P * 0.2], { largura: 0.14, altura: a3(livre - 0.08), profundidade: a3(P * 0.5) }, 0, espuma()); else if (b.t === "varas") { const av = a3(Math.min(0.95, livre - 0.1)); por("varas", [xc, a3(T - pt - av), zc], { largura: a3(L * 0.8), altura: av, quantidade: Math.max(3, Math.round(L / 0.2)) }, 0, claro(C.coluna) ? E(1) : C.coluna); }
      }
    }
    modulos.push({ nome, tipo: b.t, x0: xa, x1: xb, z0: za, z1: zb, lv: noAlto ? b.n || 1 : 0, topo: a3(h) });
  }
  /** Os meios pisos de uma subida, do chão ao piso dela. */
  function degrausDa(b) { const ate = b.t === "torre" || (dois && Object.keys(PASSO).some((d) => encosta(b, d, 2).length)) ? alto : andar, n = Math.max(2, Math.ceil((ate - V.base) / (b.t === "redonda" ? 0.62 : 0.54))), s = []; for (let i = 1; i < n; i++) { const v = a3(V.base + ((ate - V.base) * i) / n); if (Math.abs(v - andar) > 0.2 || ate === andar) s.push(v); } return s; }

  /* ------------------------------------------------ as redes, os painéis e as janelas */
  function redeX(i0, i1, k, ya, yb) { if (yb - ya > 0.2) for (let i = i0; i < i1; i += 2) { const f = Math.min(i1, i + 2); por("rede", [(X(i) + X(f)) / 2, ya, Z(k)], { largura: a3((f - i) * mx - pc), altura: a3(yb - ya) }, 0, REDE, { cor2: C.travessa }); } }
  function redeZ(i, k0, k1, ya, yb) { if (yb - ya > 0.2) for (let k = k0; k < k1; k += 2) { const f = Math.min(k1, k + 2); por("rede", [X(i), ya, (Z(k) + Z(f)) / 2], { largura: a3((f - k) * mz - pc), altura: a3(yb - ya) }, 90, REDE, { cor2: C.travessa }); } }
  function fecho(n, i, k, d, ya, yb, arte, cor, dia) {
    if (arte === "aberto" || yb - ya < 0.25) return; const vx = d === "frente" || d === "tras", x = vx ? X(i + 0.5) : X(d === "dir" ? i + 1 : i), z = vx ? Z(d === "frente" ? k + 1 : k) : Z(k + 0.5), l = a3((vx ? mx : mz) - pc), alt = yb - ya;
    if (arte === "rede") { por("rede", [x, ya, z], { largura: l, altura: a3(alt) }, vx ? 0 : 90, REDE, { cor2: C.travessa }); return; }
    const ap = a3(Math.min(alt, 1.0)), base = cor || (arte === "boca" ? C.painel2 || C.painel || pisoCor(0) : C.painel || pisoCor(i + 1)); if (arte === "janela" || arte === "castelo") por(arte === "janela" ? "janela_x" : "janela_castelo", [x, ya, z], { largura: l, altura: ap }, FRENTE[d], base, { cor2: C.janela || E(1), ...(C.aro ? { cor3: C.aro } : {}) }); else por("painel_arte", [x, ya, z], { largura: l, altura: ap, arte: Math.max(0, ARTES.indexOf(arte)), ...(dia ? { furo: a3(Math.min(dia / 2 + 0.005, l / 2 - 0.03, ap / 2 - 0.02)), alto: a3(Math.min(dia / 2 + 0.02, ap / 2)) } : {}) }, FRENTE[d], base, { cor2: E(1), ...(arte === "marca" ? { texto: op.texto || "LAZER & SPORT" } : {}) });
    if (alt - ap > 0.25) por("rede", [x, a3(ya + ap), z], { largura: l, altura: a3(alt - ap) }, vx ? 0 : 90, REDE, { cor2: C.travessa });
  }
  const janelas = C.castelo ? "castelo" : "janela", padrao = { piso: janelas, torre: janelas, subida: janelas };
  for (const n of dois ? [1, 2] : [1]) for (const [c, b] of mapa[n]) {
    if (!BLOCOS[b.t].piso || b.t === "tunel" || b.t === "redev") continue; const [i, k] = c.split("|").map(Number), ya0 = n === 2 ? alto : andar, naTorre = b.t === "torre" && !dois, yp = ya0; if (n === 2 && BLOCOS[b.t].camada === 2 && !Object.keys(PASSO).some((d) => encosta(b, d, 2).length) && b.t !== "torre") { for (const d of ["tras", "esq", "dir", "frente"]) if (em(2, i + PASSO[d][0], k + PASSO[d][1]) !== b) fecho(n, i, k, d, alto + 0.06, topo - pt, "rede"); continue; }
    const teto = n === 1 && dois && em(2, i, k) ? alto : topo, soFundo = b.t === "muro";
    for (const d of ["tras", "esq", "dir", "frente"]) {
      const [dx, dz] = PASSO[d], v = em(n, i + dx, k + dz), bo = bocas.get(borda(n, i, k, d)), ya = a3(yp + 0.06), yb = a3(teto - pt); if (v === b) continue;
      if (bo) { if (bo === "livre") { if (yb - ya > 1.2) fecho(n, i, k, d, ya + 1.0, yb, "rede"); } else { if (bo.y > yp + 0.1) fecho(n, i, k, d, ya, a3(bo.y - 0.02), "rede"); fecho(n, i, k, d, a3(bo.y + 0.03), yb, "boca", null, bo.dia); } continue; }
      if (anda(v) || soFundo) { if (soFundo && !anda(v) && (d === "tras" || (b.w < b.d && d === "esq"))) fecho(n, i, k, d, 0.2, topo - pt, "rede"); continue; }
      const quer = d === (b.w < b.d && b.d > 1 ? "dir" : "frente") || (d === "frente" && b.t === "piso") ? b.arte : ""; fecho(n, i, k, d, ya, yb, quer || (d !== "tras" && padrao[b.t] && (d === "frente" || b.t === "piso") ? padrao[b.t] : naTorre && d !== "tras" ? janelas : "rede"));
    }
  }
  if (!sem.has("luz")) for (const b of comLuz) if (em(1, b.x, b.z)) { const q = caixa(b); por("fita_led", [q.xc, a3(andar - pt - 0.012), a3(q.zb + pc / 2 + 0.005)], { comprimento: a3(q.L - 0.04) }, 0, "#ffe2b0"); }

  /* ------------------------------------------------ as colunas: o andar de cima só desce ao chão a cada dois módulos, como nos circuitos da casa */
  const vizinho = (n, dx, dz) => nos.get(ch(n.i + dx, n.k + dz)), corrida = (n, dx, dz) => { let a = 0, b = 0; while (vizinho({ i: n.i - dx * a, k: n.k - dz * a }, -dx, -dz)) a++; while (vizinho({ i: n.i + dx * b, k: n.k + dz * b }, dx, dz)) b++; return [a, b]; };
  for (const n of [...nos.values()].sort((a, b) => a.k - b.k || a.i - b.i)) {
    if (n.firme) continue; if (dois || sem.has("vao")) { n.firme = true; continue; } const [xa, xb] = corrida(n, 1, 0), [za, zb] = corrida(n, 0, 1), eixo = xa + xb >= 2 ? [1, 0, xa, xb] : za + zb >= 2 ? [0, 1, za, zb] : null; if (!eixo || !eixo[2] || !eixo[3]) { n.firme = true; continue; }
    let q = 1; while (q <= eixo[2] && !vizinho(n, -eixo[0] * q, -eixo[1] * q).firme) q++; if (q * (eixo[0] ? mx : mz) > (eixo[0] ? mx : mz) * 1.5) n.firme = true;
  }
  if (lista.some((b) => b.t === "campo" && [...nos.values()].some((n) => n.firme && n.i > b.x && n.i < b.x + b.w && n.k > b.z && n.k < b.z + b.d))) avisos.push("Há coluna dentro do campo: ponha o campo uma fileira à frente do andar de cima.");
  for (const n of nos.values()) { const b = n.firme ? 0 : n.base; por("coluna", [X(n.i), a3(b), Z(n.k)], { altura: a3(n.y - b), diametro: pc }, 0, C.coluna); }
  for (const [c, s] of trechos) {
    const [e, fx, ys] = c.split("|"), emX = e === "x", fixo = +fx, y = +ys, m = emX ? mx : mz, us = [...s].sort((a, b) => a - b), corta = (v) => { const n = nos.get(emX ? ch(v, fixo) : ch(fixo, v)); return !!n && n.y >= y - 0.03 && (n.firme || n.base < y - pt - 0.02); };
    let ini = null; us.forEach((u, i) => { if (ini === null) ini = u; const v = u + 1; if (us[i + 1] !== v || corta(v)) { const meio = (ini + v) / 2; por("barra", emX ? [X(meio), a3(y - pt / 2), Z(fixo)] : [X(fixo), a3(y - pt / 2), Z(meio)], { comprimento: a3((v - ini) * m), diametro: pt }, emX ? 0 : 90, C.travessa); ini = null; } });
  }

  /* ------------------------------------------------ o chão tomado, o que passa por baixo e a base */
  const juntar = (tem) => { const s = [], feito = new Set(); for (let k = 0; k < nz; k++) for (let i = 0; i < nx; i++) { if (feito.has(ch(i, k)) || !tem(i, k)) continue; let w = 1; while (i + w < nx && tem(i + w, k) && !feito.has(ch(i + w, k))) w++; let d = 1; while (k + d < nz && Array.from({ length: w }, (_, q) => tem(i + q, k + d) && !feito.has(ch(i + q, k + d))).every(Boolean)) d++; for (let q = 0; q < w; q++) for (let j = 0; j < d; j++) feito.add(ch(i + q, k + j)); s.push({ x0: a3(X(i) - pc / 2), x1: a3(X(i + w) + pc / 2), z0: a3(Z(k) - pc / 2), z1: a3(Z(k + d) + pc / 2) }); } return s; };
  const noChao = (i, k) => !!(em(0, i, k) || em(3, i, k)), ocupacao = { chao: juntar(noChao), alto: juntar((i, k) => !noChao(i, k) && !!(em(1, i, k) || em(2, i, k))).map((q) => ({ ...q, y: a3(andar - pt - 0.04) })), postes: [...nos.values()].filter((n) => n.firme && !noChao(n.i, n.k) && !noChao(n.i - 1, n.k) && !noChao(n.i, n.k - 1) && !noChao(n.i - 1, n.k - 1)).map((n) => ({ x0: X(n.i) - pc / 2, x1: X(n.i) + pc / 2, z0: Z(n.k) - pc / 2, z1: Z(n.k) + pc / 2 })) };
  // as partes se cruzam nas pontas: menos de 1 mm entre uma e outra, para a foto do Blender não sair com mancha preta
  if (op.base && BASES[op.base]) for (const [n, q] of juntar((i, k) => [0, 1, 2, 3].some((c) => em(c, i, k))).entries()) { const f = 0.55; por("base_chao", [(q.x0 + q.x1) / 2, n * 0.0008, (q.z0 + q.z1) / 2 + 0.1], { largura: a3(q.x1 - q.x0 + f * 2), profundidade: a3(q.z1 - q.z0 + f * 2 + 0.2), espessura: 0.016, arte: Object.keys(BASES).indexOf(op.base) }, 0, { grama: "#3b8f3e", madeira: "#d8b98c", azul: "#2f5fb8" }[op.base]); }

  /* ------------------------------------------------ o que falta para funcionar */
  const altos = lista.filter((b) => camadasDe(b).some((c) => c === 1 || c === 2) && b.t !== "toboga"), sobem = altos.filter((b) => BLOCOS[b.t].sobe); if (altos.some((b) => BLOCOS[b.t].camada === 1) && !sobem.length) avisos.push("Falta uma subida: ponha uma Subida, uma Torre redonda ou um Muro de ondas encostado no andar de cima.");
  const visto = new Set(), fila = [...sobem]; while (fila.length) { const b = fila.pop(); if (visto.has(b)) continue; visto.add(b); for (const n of BLOCOS[b.t].camada === 2 ? [1, 2] : [andarDe(b)]) for (const d of Object.keys(PASSO)) for (const e of encosta(b, d, n)) if (!visto.has(e.viz)) fila.push(e.viz); } if (sobem.length) for (const b of altos) if (!visto.has(b)) avisos.push(`${BLOCOS[b.t].nome} está solto em cima: encoste num bloco que leve até ele.`);
  if (altos.length && !lista.some((b) => b.t === "toboga" || b.t === "escorregador")) avisos.push("Não há descida: ponha um tobogã ou um escorregador.");
  if (Math.max(mx, mz) > V.maior || Math.min(mx, mz) < V.menor) avisos.push(`O módulo ficou com ${cm(mx)} × ${cm(mz)} m; o usual é de ${cm(V.menor)} a ${cm(V.maior)} m. Mude o número de módulos.`);
  if (!lista.length) avisos.push("Ponha o primeiro bloco.");
  const conta = new Map(); for (const m of modulos) conta.set(m.nome, (conta.get(m.nome) || 0) + 1);
  return { pecas, modulos: modulos.sort((a, b) => a.lv - b.lv || a.x0 - b.x0 || a.z0 - b.z0), avisos: sozinho ? [] : [...new Set(avisos)], niveis: [0, ...(altos.length ? [andar] : []), ...(alto > andar ? [alto] : [])], topo, andar, perfil: pc, altura: a3(Math.max(0.5, ...(sozinho && !nos.size ? pecas.map((p) => p.p[1] + (p.d.altura || p.d.espessura || 0) + (p.tipo === "espiral" ? p.d.diametro : 0)) : pecas.filter((p) => p.tipo === "coluna").map((p) => p.p[1] + p.d.altura)))), titulo: op.nome || "Brinquedão de blocos", nx, nz, blocos: lista, ocupacao,
    regras: [`Medida de ${cm(W)} × ${cm(D)} m, altura de ${cm(topo)} m${altos.length ? `, andar de cima a ${cm(andar)} m${dois ? ` e o segundo a ${cm(alto)} m` : ""}` : ""}.`, `Tem: ${[...conta].map(([n, q]) => (q > 1 ? `${q} × ${n.toLowerCase()}` : n.toLowerCase())).join(", ")}.`, `Módulos de ${cm(mx)} × ${cm(mz)} m de eixo a eixo.`, altos.length ? "Rede em todo lado aberto do andar de cima." : "", ocupacao.alto.length ? `Vão livre de ${cm(andar - pt)} m embaixo do andar de cima, para as máquinas.` : ""].filter(Boolean) };
}

/* ---------------------------------------------------------------- montar sozinho */
export const QUER = { campo: "Campo de futebol", lojas: "Lojinhas", muro: "Muro de ondas", ondas: "Ondas em cima", toboga: "Tobogã", escorregador: "Escorregador", piscina: "Piscina de bolinhas", cama: "Cama elástica", tunel: "Túnel de tela", redev: "Rede em V", maquinas: "Espaço para máquinas embaixo" };
/**
 * Os blocos para uma malha de nx × nz com o que a pessoa quer: `quer` = { itens: [chaves de QUER], lojas: [chaves] }.
 * Sem pedido, escolhe pelo tamanho e pela altura. A mesma semente dá o mesmo brinquedo. Vazio quando não cabe nada.
 */
export function comporBlocos(nx, nz, alto = 3.2, quer = {}, semente = 1) { return comDescida(comporSo(nx, nz, alto, quer, semente), nx, nz, alto, naoVai(quer).has("escorregador")); }
/** O que a pessoa disse que não quer (`quer.evita`), pelo nome do bloco: a lojinha chama "lojas" no pedido. */
const naoVai = (quer) => new Set((quer.evita || []).flatMap((k) => (k === "lojas" ? ["lojas", "loja"] : [k])));
/** Quem sobe tem de descer: sem tobogã nem escorregador, abre lugar para um; se nem assim couber, o brinquedo fica só no térreo. */
function comDescida(s, nx, nz, alto, semEscorregador = false) {
  const doAlto = (b) => camadasDe(b).some((c) => c === 1 || c === 2), certo = (l) => !montarBlocos(vaoDe(nx), vaoDe(nz), alto + 0.05, 1, { blocos: l, nx, nz, alto }).avisos.length; if (!s.some(doAlto) || (s.some((b) => b.t === "toboga" || b.t === "escorregador") && certo(s))) return s;
  const tenta = (l) => { if (semEscorregador) return null; const alem = l.filter(doAlto), ops = []; for (const n of [2, 3]) for (let z = 0; z < nz; z++) for (let x = 0; x < nx; x++) ops.push([x, z, n, 1, "esq"], [x, z, n, 1, "dir"], [x, z, 1, n, "frente"]); for (const [x, z, w, d, vira] of ops) { const b = { t: "escorregador", x, z, w, d, vira }; if (!cabeBloco(b, l, nx, nz) || alem.some((o) => x < o.x + o.w && x + w > o.x && z < o.z + o.d && z + d > o.z)) continue; const r = [...l, b]; if (certo(r)) return r; } return null; };
  /** Sem as células que `fora` marca: o bloco comprido encolhe, o que não encolhe sai. */
  const abre = (fora) => s.flatMap((b) => { const c = celulas(b).filter(([i, k]) => !fora(i, k)); if (c.length === b.w * b.d) return [b]; const xs = c.map((q) => q[0]), zs = c.map((q) => q[1]); if (!c.length || b.t === "toboga" || b.t === "loja") return []; const n = { ...b, x: Math.min(...xs), z: Math.min(...zs) }; n.w = Math.max(...xs) - n.x + 1; n.d = Math.max(...zs) - n.z + 1; const B = BLOCOS[b.t]; return n.w * n.d === c.length && Math.max(n.w, n.d) >= Math.max(...B.min) && Math.min(n.w, n.d) >= Math.min(...B.min) ? [n] : []; });
  const sobe = s.find((b) => BLOCOS[b.t].sobe) || s[0], longe = sobe.x + sobe.w / 2 > nx / 2 ? (n) => (i) => i < n : (n) => (i) => i >= nx - n; let r = tenta(s); for (const n of [2, 3]) if (!r && nx > n) r = tenta(abre(longe(n))); for (const n of [2, 3]) if (!r && nz > n) r = tenta(abre((i, k) => k >= nz - n)); if (r) return r;
  const chao = s.filter((b) => BLOCOS[b.t].camada === 0 && b.t !== "escorregador"); return chao.length ? chao : [{ t: nx >= 2 && nz >= 2 ? "piscina" : "percurso", x: 0, z: 0, w: nx, d: nz }];
}
function comporSo(nx, nz, alto = 3.2, quer = {}, semente = 1) {
  const rnd = sorteio(semente * 7 + 3), pede = quer.itens && quer.itens.length ? new Set(quer.itens) : null, nao = naoVai(quer), q = (k, senao) => !nao.has(k) && (pede ? pede.has(k) : senao), s = [], por = (t, x, z, w, d, e) => { if (nao.has(t)) return false; const n = { t, x, z, w, d, ...e }; if (cabeBloco(n, s, nx, nz)) { s.push(n); return true; } return false; };
  const temAlto = alto >= 3.05, lojas = quer.lojas && quer.lojas.length ? quer.lojas : ["salao", "cozinha", "mercadinho", "oficina", "petshop", "hospital"], pequenos = ["triangulos", "sacos", "rolos", "almofadas", "varas"].sort(() => rnd() - 0.5); let nP = 0;
  /** As brincadeiras de cima entre dois pontos de uma linha: `ao(u, comprimento, tipo, extra)` põe. */
  const recheio = (de, ate, ao) => { let u = de; const longos = [["tunel", q("tunel", true)], ["redev", q("redev", true)], ["ondas", q("ondas", false)]].filter((l) => l[1]).map((l) => l[0]).sort(() => rnd() - 0.5); let n = 0; while (u < ate) { const r = ate - u, L = longos[n % Math.max(1, longos.length)]; if (L && r >= 2 && (n < longos.length || r > 4)) { const c = L === "ondas" ? Math.min(4, r) : 2; ao(u, c, L); u += c; n++; if (u < ate) { ao(u, 1, r > 5 && rnd() < 0.6 ? "piso" : pequenos[nP++ % 5]); u++; } } else { ao(u, 1, pequenos[nP++ % 5]); u++; } } };
  /* dois andares: a piscina grande embaixo, os dois pisos em cima e a subida na ponta */
  if (alto >= 3.9 && nx >= 4 && nx <= 7 && nz >= 2 && nz <= 4 && !(pede && (pede.has("campo") || pede.has("lojas") || pede.has("muro")))) {
    const w = nx - 1, zs = nz - 1; por("subida", w, zs, 1, 1); por("piscina", 0, 0, w, nz, { entrada: "dir" }); if (nz >= 2) por("toboga", 0, 0, 2, 2, { vira: "tras" });
    for (const n of [1, 2]) { if (n === 1) { for (let k = 1; k <= zs; k++) por("piso", 0, k, 1, 1, { n }); for (let i = 1; i < w; i++) por(i % 2 ? "almofadas" : "triangulos", i, zs, 1, 1, { n }); } else for (let k = 0; k < nz; k++) for (let i = 0; i < w; i++) por(k === zs && (i === 0 || i === w - 1) ? "piso" : ["sacos", "triangulos", "rolos"][(i + k) % 3], i, k, 1, 1, { n }); }
    por("escorregador", Math.max(0, w - 2), zs, Math.min(2, w), 1, { vira: "esq" }); return rnd() < 0.5 && !quer.semEspelho ? espelhar(s, nx) : s;
  }
  const emL = nz >= 5 && nx >= 5, campo = temAlto && nx >= 7 && nz >= 3 && nz < 7 && q("campo", nz < 5 && nx >= 10), muro = temAlto && q("muro", emL || (nx >= 9 && nz >= 2 && !campo && rnd() < 0.4)), temTobo = q("toboga", true) && nz >= 2 && nx >= 3, cama = q("cama", !temAlto && nx >= 9) && nx >= 7 && nz >= 2, esc = q("escorregador", !temAlto && nx >= 7) && nz >= 2;
  let fim = nx; if (cama) { por("cama", nx - 2, 0, 2, Math.min(2, nz)); fim -= 2; }
  por("subida", fim - 1, 0, 1, 1); let ini = 0; const naPiscina = q("piscina", !temAlto || (!emL && !campo && rnd() < 0.5));
  if (emL) { // o circuito em L: o braço vem pela esquerda até a frente
    const fz = temTobo ? nz - 2 : nz - 1; if (muro && fz >= 3) por("muro", 0, 0, 1, fz); else recheio(0, fz, (u, c, t) => por(t, 0, u, 1, c)); if (temTobo) { por("piso", 0, fz, 1, 1); por("toboga", 0, fz, 2, 2, { vira: "frente" }); if (naPiscina) por("piscina", 0, fz, 2, 2); } ini = 1;
  } else if (temTobo) { por("piso", 1, 0, 1, 1); por("toboga", 0, 0, 2, 2, { vira: "frente" }); if (naPiscina) por("piscina", 0, 0, 2, 2); ini = 2; }
  let ate = fim - 1; if (muro && !emL && ate - ini >= 4) { const w = Math.min(5, Math.floor((ate - ini) * 0.55)); por("muro", ate - w, 0, w, 1); ate -= w; }
  const cw = campo ? Math.max(3, Math.min(4, Math.round(nx * 0.3))) : 0; if (campo) por("campo", ate - cw, 1, cw, Math.min(3, nz - 1), { fundo: rnd() < 0.6 ? "estadio" : "torcida" });
  if (esc && !campo) { por("escorregador", fim - 3, 1, 2, 1, { vira: "esq" }); por("piso", fim - 1, 1, 1, 1); }
  if (ate - ini > 3) { const m = ini + Math.round((ate - ini) / 2); recheio(ini, m, (u, c, t) => por(t, u, 0, c, 1)); por("piso", m, 0, 1, 1, temAlto ? { arte: "marca" } : {}); recheio(m + 1, ate, (u, c, t) => por(t, u, 0, c, 1)); } else recheio(ini, ate, (u, c, t) => por(t, u, 0, c, 1));
  const livres = []; for (let i = ini; i < ate - cw; i++) livres.push(i); if (temAlto && q("lojas", !quer.maquinas && nx >= 8 && rnd() < 0.75)) { const n = Math.min(quer.lojas && quer.lojas.length ? quer.lojas.length : 4, Math.max(1, Math.floor(livres.length / (livres.length > 5 ? 1.6 : 1)))), passo = livres.length / n; for (let j = 0; j < n; j++) por("loja", livres[Math.floor(j * passo + passo / 2 - 0.01)], 0, 1, 1, { loja: lojas[j % lojas.length] }); } else if (!temAlto) { if (livres.length) por("percurso", ini, 0, ate - ini, 1); }
  return rnd() < 0.5 && !quer.semEspelho ? espelhar(s, nx) : s;
}
export const espelhar = (l, nx) => l.map((b) => ({ ...b, x: nx - b.x - b.w, ...(b.vira === "esq" ? { vira: "dir" } : b.vira === "dir" ? { vira: "esq" } : {}), ...(b.t === "piscina" || b.t === "cubos" ? { entrada: b.entrada === "dir" ? "esq" : "dir" } : {}) }));

/** Os modelos da casa já montados: { nome, sub, w, d, alto, nx, nz, tema, base, blocos }. */
export const MODELOS_DE_BLOCOS = {
  linha: { nome: "Linha com cama e túnel", sub: "11 × 2 m, altura 2,60", w: 11, d: 2, alto: 2.6, nx: 11, nz: 2, tema: "colorido", base: "grama", blocos: [
    { t: "cama", x: 0, z: 0, w: 2, d: 2 }, { t: "piscina", x: 2, z: 0, w: 2, d: 2 }, { t: "piso", x: 3, z: 0, w: 1, d: 1 }, { t: "toboga", x: 2, z: 0, w: 2, d: 2, vira: "frente" }, { t: "tunel", x: 4, z: 0, w: 2, d: 1 }, { t: "percurso", x: 4, z: 0, w: 6, d: 1 }, { t: "piso", x: 6, z: 0, w: 1, d: 1 }, { t: "varas", x: 7, z: 0, w: 1, d: 1 }, { t: "rolos", x: 8, z: 0, w: 1, d: 1 }, { t: "almofadas", x: 9, z: 0, w: 1, d: 1 }, { t: "subida", x: 10, z: 0, w: 1, d: 1 }, { t: "piso", x: 10, z: 1, w: 1, d: 1 }, { t: "escorregador", x: 8, z: 1, w: 2, d: 1, vira: "esq" }] },
  cenarios: { nome: "4 cenários e campo", sub: "16,5 × 3,8 m, altura 3,90", w: 16.5, d: 3.8, alto: 3.9, nx: 15, nz: 4, tema: "branco", base: "grama", blocos: [
    { t: "torre", x: 0, z: 0, w: 1, d: 1 }, { t: "torre", x: 0, z: 1, w: 1, d: 1 }, { t: "toboga", x: 0, z: 2, w: 2, d: 2, vira: "frente" }, { t: "redonda", x: 1, z: 0, w: 1, d: 1 }, { t: "ondas", x: 2, z: 0, w: 4, d: 1 }, { t: "ondas", x: 6, z: 0, w: 4, d: 1 }, { t: "ondas", x: 10, z: 0, w: 4, d: 1 }, { t: "piso", x: 14, z: 0, w: 1, d: 1 },
    { t: "loja", x: 2, z: 0, w: 2, d: 1, loja: "salao" }, { t: "loja", x: 4, z: 0, w: 2, d: 1, loja: "cozinha" }, { t: "loja", x: 6, z: 0, w: 2, d: 1, loja: "mercadinho" }, { t: "loja", x: 8, z: 0, w: 2, d: 1, loja: "oficina" }, { t: "campo", x: 11, z: 1, w: 4, d: 3, fundo: "estadio" }] },
  circuitol: { nome: "Circuito em L com ondas", sub: "12 × 7,4 m, altura 3,20", w: 12, d: 7.4, alto: 3.2, nx: 12, nz: 7, tema: "circo", base: "madeira", blocos: [
    { t: "muro", x: 0, z: 0, w: 1, d: 5 }, { t: "piso", x: 0, z: 5, w: 1, d: 1 }, { t: "toboga", x: 0, z: 5, w: 2, d: 2, vira: "frente" }, { t: "sacos", x: 1, z: 0, w: 1, d: 1 }, { t: "triangulos", x: 2, z: 0, w: 2, d: 1 }, { t: "sacos", x: 4, z: 0, w: 1, d: 1 }, { t: "piso", x: 5, z: 0, w: 1, d: 1, arte: "marca" }, { t: "redev", x: 6, z: 0, w: 2, d: 1 }, { t: "sacos", x: 8, z: 0, w: 1, d: 1 }, { t: "triangulos", x: 9, z: 0, w: 2, d: 1 }, { t: "subida", x: 11, z: 0, w: 1, d: 1 },
    { t: "loja", x: 2, z: 0, w: 1, d: 1, loja: "salao" }, { t: "loja", x: 4, z: 0, w: 1, d: 1, loja: "cozinha" }, { t: "loja", x: 6, z: 0, w: 1, d: 1, loja: "mercadinho" }, { t: "loja", x: 9, z: 0, w: 1, d: 1, loja: "oficina" }] },
  circuitou: { nome: "Circuito em U, máquinas embaixo", sub: "7,5 × 8,5 m, altura 3,50", w: 7.5, d: 8.5, alto: 3.5, nx: 7, nz: 8, tema: "preto", base: "", blocos: [
    { t: "piso", x: 0, z: 0, w: 1, d: 1 }, { t: "rolos", x: 0, z: 1, w: 1, d: 1 }, { t: "redev", x: 0, z: 2, w: 1, d: 2 }, { t: "piso", x: 0, z: 4, w: 1, d: 1 }, { t: "tunel", x: 0, z: 5, w: 1, d: 2 }, { t: "subida", x: 0, z: 7, w: 1, d: 1 }, { t: "rolos", x: 1, z: 7, w: 1, d: 1 }, { t: "redev", x: 2, z: 7, w: 1, d: 1 }, { t: "piso", x: 3, z: 7, w: 1, d: 1 }, { t: "tunel", x: 4, z: 7, w: 2, d: 1 }, { t: "piso", x: 6, z: 7, w: 1, d: 1 }, { t: "rolos", x: 6, z: 6, w: 1, d: 1 }, { t: "piso", x: 6, z: 5, w: 1, d: 1 }, { t: "toboga", x: 5, z: 4, w: 2, d: 2, vira: "tras" }] },
  circuito: { nome: "Circuito reto com piscina", sub: "9,6 × 2 m, altura 3,50", w: 9.6, d: 2, alto: 3.5, nx: 9, nz: 2, tema: "preto", base: "", blocos: [
    { t: "piscina", x: 0, z: 0, w: 2, d: 2 }, { t: "piso", x: 1, z: 0, w: 1, d: 1, arte: "liso" }, { t: "toboga", x: 0, z: 0, w: 2, d: 2, vira: "frente" }, { t: "rolos", x: 2, z: 0, w: 1, d: 1 }, { t: "redev", x: 3, z: 0, w: 2, d: 1 }, { t: "piso", x: 5, z: 0, w: 1, d: 1 }, { t: "tunel", x: 6, z: 0, w: 2, d: 1 }, { t: "subida", x: 8, z: 0, w: 1, d: 1 }] },
  doisandares: { nome: "Dois andares com piscina", sub: "4,7 × 2,2 m, altura 4,00", w: 4.7, d: 2.2, alto: 4, nx: 4, nz: 2, tema: "uva", base: "", blocos: [
    { t: "piscina", x: 0, z: 0, w: 3, d: 2, entrada: "dir" }, { t: "subida", x: 3, z: 1, w: 1, d: 1 }, { t: "escorregador", x: 1, z: 1, w: 2, d: 1, vira: "esq" }, { t: "piso", x: 0, z: 1, w: 1, d: 1 }, { t: "almofadas", x: 1, z: 1, w: 1, d: 1 }, { t: "almofadas", x: 2, z: 1, w: 1, d: 1 },
    { t: "piso", x: 0, z: 1, w: 1, d: 1, n: 2 }, { t: "triangulos", x: 1, z: 1, w: 1, d: 1, n: 2 }, { t: "piso", x: 2, z: 1, w: 1, d: 1, n: 2 }, { t: "piso", x: 0, z: 0, w: 1, d: 1, n: 2 }, { t: "sacos", x: 1, z: 0, w: 1, d: 1, n: 2 }, { t: "sacos", x: 2, z: 0, w: 1, d: 1, n: 2 }] },
  estadio: { nome: "Campo com ondas por cima", sub: "8,5 × 4,3 m, altura 3,60", w: 8.5, d: 4.3, alto: 3.6, nx: 8, nz: 4, tema: "cidade", base: "grama", blocos: [
    { t: "campo", x: 3, z: 1, w: 5, d: 3, fundo: "torcida" }, { t: "ondas", x: 3, z: 0, w: 4, d: 1 }, { t: "piso", x: 7, z: 0, w: 1, d: 1 }, { t: "redonda", x: 2, z: 0, w: 1, d: 1 }, { t: "piso", x: 1, z: 0, w: 1, d: 1 }, { t: "toboga", x: 0, z: 0, w: 2, d: 2, vira: "frente" }] },
};
/** Põe um modelo pronto dentro da área `o`. */
export function usarModelo(o, k) { const m = JSON.parse(JSON.stringify(modelosDa(o.area)[k])); Object.assign(o, { w: m.w, d: m.d, alto: m.alto, nx: m.nx, nz: m.nz, blocos: m.blocos, tema: m.tema }); delete o.andar; delete o.pintura; if (m.base) o.base = m.base; else delete o.base; return o; }
