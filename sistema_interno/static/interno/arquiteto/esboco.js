/* ======================================================================
   O ESBOÇO DO CLIENTE: a planta em quadrados (cada quadrado é um módulo)
   vira o parque de verdade, exatamente em cima do que foi desenhado.

     novoEsboco(nx, nz)        { nx, nz, casas: [chave...], nomes: { "x|z": texto } }
     blocosDoEsboco(esb, op)   { blocos, avisos } na linguagem do parque.js
     esbocoDosBlocos(o)        o caminho de volta: o parque pronto vira quadrados
     reamostrar(esb, modulo)   o desenho feito noutra medida (1 m, 3 m...) na malha do parque
     salaDoEsboco(...)         a sala do tamanho do desenho, com a porta na frente da escada

   Cada casa guarda uma chave da LEGENDA: um bloco do parque ("camas",
   "pulo:baixo"), "-" (passarela), "?" (brinquedo sobre a espuma que a casa
   escolhe) ou "" (chão livre, sem piso elevado). O nome escrito na casa vai
   para a etiqueta da atração.

   Só cálculo e sem tela: roda no node e no Worker.
   ====================================================================== */
import { BLOCOS_DO_PARQUE, NIVEIS_DO_PULO, PROVAS_NINJA } from "./parque.js";

/** A malha do parque, em metros. */
export const MODULO = 2;
export const TAMANHO = { min: 2, max: 20 };
const PASSO = { dir: [1, 0], esq: [-1, 0], frente: [0, 1], tras: [0, -1] }, OPOSTO = { dir: "esq", esq: "dir", frente: "tras", tras: "frente" }, LADOS = ["tras", "esq", "dir", "frente"];

/** O que se pinta: a chave, o nome, a cor do quadrado e em que grupo aparece na paleta. */
export const LEGENDA = [
  { k: "-", nome: "Passarela", cor: "#e2d5b8", grupo: "base", sub: "o corredor do piso elevado" }, { k: "entrada", nome: "Entrada", cor: "#334155", grupo: "base", sub: "a escada para subir" }, { k: "", nome: "Livre", cor: "#ffffff", grupo: "base", sub: "chão da sala, sem piso elevado" },
  { k: "camas", nome: "Camas elásticas", cor: "#22c55e", grupo: "pular" }, { k: "basquete", nome: "Basquete", cor: "#f59e0b", grupo: "pular" }, { k: "inclinada", nome: "Cama inclinada", cor: "#15803d", grupo: "pular" }, { k: "paredao", nome: "Paredão de salto", cor: "#7c3aed", grupo: "pular" }, { k: "queimada", nome: "Queimada", cor: "#a78bfa", grupo: "pular" }, { k: "obstaculo", nome: "Obstáculo no meio das camas", cor: "#84cc16", grupo: "pular" }, { k: "wipeout", nome: "Wipe Out", cor: "#ea580c", grupo: "pular" },
  { k: "fosso", nome: "Piscina de espuma", cor: "#fb7185", grupo: "espuma" }, { k: "rampa", nome: "Pulo com trampolim inclinado", cor: "#dc2626", grupo: "espuma" }, { k: "pulo:alto", nome: "Pulo de altura, alto", cor: "#a16207", grupo: "espuma" }, { k: "pulo:medio", nome: "Pulo de altura, médio", cor: "#ca8a04", grupo: "espuma" }, { k: "pulo:baixo", nome: "Pulo de altura, baixo", cor: "#eab308", grupo: "espuma" }, { k: "escalada", nome: "Parede de escalada", cor: "#64748b", grupo: "espuma" }, { k: "tobespuma", nome: "Escorregador na espuma", cor: "#0284c7", grupo: "espuma" }, { k: "escorrega", nome: "Escorregador com bolinhas", cor: "#38bdf8", grupo: "espuma" }, { k: "?", nome: "Brinquedo na espuma, eu escolho", cor: "#f9a8d4", grupo: "espuma", sub: "um diferente em cada ideia" },
  { k: "ninja", nome: "Ninja", cor: "#9333ea", grupo: "desafio" }, { k: "cotonete", nome: "Luta de cotonete", cor: "#0ea5e9", grupo: "desafio" }, { k: "equilibrio", nome: "Equilíbrio", cor: "#06b6d4", grupo: "desafio" }, { k: "radical", nome: "Barra radical", cor: "#65a30d", grupo: "desafio" }, { k: "tirolesa", nome: "Tirolesa", cor: "#db2777", grupo: "desafio" }, { k: "trapezio", nome: "Trapézio", cor: "#c026d3", grupo: "desafio" },
];
export const GRUPOS = { base: "O piso", pular: "Para pular", espuma: "Na espuma", desafio: "Desafios" };
const DA_LEGENDA = new Map(LEGENDA.map((l) => [l.k, l]));
export const daLegenda = (k) => DA_LEGENDA.get(k) || DA_LEGENDA.get(String(k).split(":")[0]) || DA_LEGENDA.get("");
export const casaServe = (k) => DA_LEGENDA.has(k);

export const novoEsboco = (nx, nz, k = "-") => ({ nx, nz, casas: Array.from({ length: nx * nz }, () => k), nomes: {} });
/** "C4": a coluna em letra e a fileira em número, como na planilha do cliente. */
export const casaEm = (x, z) => String.fromCharCode(65 + x) + (z + 1);

/** Como o cliente escreve no quadrado: a chave da legenda, ou null quando não dá para saber. */
export function chaveDoNome(texto) {
  const t = String(texto || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/\s+/g, " ").trim(); if (!t) return null; const nivel = /\bbaix/.test(t) ? "baixo" : /\bmedi/.test(t) ? "medio" : "alto";
  for (const [re, k] of [
    [/\b(entrada|espera|recepc|escada|acesso)/, "entrada"], [/\b(passarela|corredor|circulac|passagem|deck)/, "-"], [/\b(a )?defin|escolher|sugest|\?/, "?"], [/\b(livre|vazio|vago)\b/, ""], [/(trampolim|cama|pulo).*inclinad.*(espuma|pulo)|pulo com trampolim|trampolim inclinad/, "rampa"], [/(pulo|salto|plataforma).*(altura|alto|alta|baix|medi|livre)|plataforma|free ?jump/, `pulo:${nivel}`],
    [/escorregador.*bolinh|tobog.*bolinh/, "escorrega"], [/escorregador|tobog|slide/, "tobespuma"], [/escalad|climb|boulder/, "escalada"], [/ninja|argola/, "ninja"], [/wipe|varredor|meltdown/, "wipeout"], [/cotonete|gladiador|duelo/, "cotonete"], [/equilibri|slack|tronco|trave/, "equilibrio"], [/radical|barra|macaco/, "radical"], [/tirolesa|zip/, "tirolesa"], [/trapezio/, "trapezio"], [/obstaculo|ponte de espuma/, "obstaculo"], [/paredao|parede (de salto|inclinad)|wall/, "paredao"], [/cama.*inclinad|inclinad/, "inclinada"],
    [/basquete|enterrad|cesta|dunk/, "basquete"], [/queimada|dodge/, "queimada"], [/espuma|foam|fosso/, "fosso"], [/cama|trampoli|arena|pula/, "camas"],
  ]) if (re.test(t)) return k; return null;
}

/* ---------------------------------------------------------------- dos quadrados para os blocos */
const cabeNaRegra = (t, w, d) => { const B = BLOCOS_DO_PARQUE[t], M = B.max; return Math.max(w, d) >= Math.max(...B.min) && Math.min(w, d) >= Math.min(...B.min) && (!M || (w <= M[0] && d <= M[1])); };
/** Que brinquedo vai na espuma marcada "eu escolho", do que mais combina para o que menos, no tamanho pintado. */
const PARA_ESCOLHER = ["trapezio", "radical", "tirolesa", "equilibrio", "cotonete"];
/**
 * Os blocos do parque para o que foi pintado. `volta`: muda o que vai nas casas "?" (cada ideia escolhe um brinquedo).
 * `avisos`: o que não deu para fazer como está no papel, dito com a casa ("C7").
 */
export function blocosDoEsboco(esb, { volta = 0 } = {}) {
  const { nx, nz } = esb, casas = esb.casas.slice(), nomes = esb.nomes || {}, i = (x, z) => z * nx + x, dentro = (x, z) => x >= 0 && z >= 0 && x < nx && z < nz, em = (x, z) => (dentro(x, z) ? casas[i(x, z)] : undefined), nomeDe = (x, z) => (nomes[`${x}|${z}`] || "").trim(), avisos = [], blocos = [], dono = new Array(nx * nz).fill(null);
  const tipo = (k) => String(k).split(":")[0], daEspuma = (k) => k !== undefined && k !== "?" && k && k !== "-" && !!BLOCOS_DO_PARQUE[tipo(k)] && !!BLOCOS_DO_PARQUE[tipo(k)].fosso;
  const bota = (t, x, z, w, d, mais = {}) => { const b = { t, x, z, w, d, ...mais }, n = []; for (let q = z; q < z + d; q++) for (let p = x; p < x + w; p++) { dono[i(p, q)] = b; const s = nomeDe(p, q); if (s && !n.includes(s)) n.push(s); } if (n.length) b.rotulo = n.slice(0, 2).join(" / ").slice(0, 40); blocos.push(b); return b; };

  // a parede de escalada com a espuma atrás dela é uma atração só: a parede fica no fundo e a espuma é a mesma
  for (let v = 0; v < nz; v++) for (let z = 0; z < nz; z++) for (let x = 0; x < nx; x++) {
    if (em(x, z) !== "escalada" || (x && em(x - 1, z) === "escalada")) continue; let w = 1; while (em(x + w, z) === "escalada") w++; const faixa = (q) => Array.from({ length: w }, (_, p) => em(x + p, q)).every((k) => k === "fosso");
    if (z === 1 && faixa(0)) for (let p = 0; p < w; p++) casas[i(x + p, 0)] = "escalada"; else if (z === nz - 2 && faixa(nz - 1)) for (let p = 0; p < w; p++) casas[i(x + p, nz - 1)] = "escalada";
  }

  /* os pedaços ligados da mesma cor e com o mesmo nome; do nome diferente, a atração é outra */
  const visto = new Set(), grupos = []; for (let z = 0; z < nz; z++) for (let x = 0; x < nx; x++) {
    const k = casas[i(x, z)]; if (visto.has(i(x, z)) || k === "-") continue; const n = nomeDe(x, z), l = [[x, z]], cels = []; visto.add(i(x, z));
    while (l.length) { const [a, b] = l.pop(); cels.push([a, b]); for (const s of LADOS) { const p = a + PASSO[s][0], q = b + PASSO[s][1]; if (!dentro(p, q) || visto.has(i(p, q)) || casas[i(p, q)] !== k || (n && nomeDe(p, q) && nomeDe(p, q) !== n)) continue; visto.add(i(p, q)); l.push([p, q]); } } grupos.push({ k, cels });
  }
  /** O maior retângulo de casas ainda livres do grupo que a regra da atração aceita. */
  const maior = (falta, serve) => { let m = null; for (const c of falta) { const [x, z] = c.split("|").map(Number); let larg = nx; for (let d = 1; falta.has(`${x}|${z + d - 1}`); d++) { let w = 0; while (w < larg && falta.has(`${x + w}|${z + d - 1}`)) w++; larg = w; for (let q = w; q >= 1; q--) if (serve(q, d)) { const a = q * d + Math.min(q, d) * 0.3; if (!m || a > m.a) m = { a, x, z, w: q, d }; break; } } } return m; };
  let provas = volta, sorteio = volta; const escolhidos = new Set(casas.filter((k) => PARA_ESCOLHER.includes(k)));
  for (const g of grupos) {
    let t = tipo(g.k), mais = {}; const falta = new Set(g.cels.map(([x, z]) => `${x}|${z}`)); if (g.k === "") { while (falta.size) { const m = maior(falta, () => true); bota("vao", m.x, m.z, m.w, m.d); for (let z = m.z; z < m.z + m.d; z++) for (let x = m.x; x < m.x + m.w; x++) falta.delete(`${x}|${z}`); } continue; }
    if (t === "pulo") mais = { nivel: g.k.split(":")[1] || "alto" };
    if (g.k === "?") { // cada pedaço marcado ganha um brinquedo que ainda não está na planta
      const xs = g.cels.map((c) => c[0]), zs = g.cels.map((c) => c[1]), w = Math.max(...xs) - Math.min(...xs) + 1, d = Math.max(...zs) - Math.min(...zs) + 1, ops = PARA_ESCOLHER.filter((k) => cabeNaRegra(k, Math.min(w, 3), Math.min(d, 3)) || cabeNaRegra(k, w, d)), novos = ops.filter((k) => !escolhidos.has(k)), l = novos.length ? novos : ops; t = l.length ? l[sorteio++ % l.length] : "fosso"; escolhidos.add(t);
    }
    if (!BLOCOS_DO_PARQUE[t]) continue; const serve = t === "ninja" ? (w, d) => Math.min(w, d) <= 1 ? Math.max(w, d) <= 2 : cabeNaRegra(t, w, d) : t === "pulo" ? (w, d) => w * d === 1 : (w, d) => cabeNaRegra(t, w, d);
    while (falta.size) {
      const m = maior(falta, serve); if (!m) break; if (t === "ninja") mais = { prova: Object.keys(PROVAS_NINJA)[provas++ % 6] }; bota(t, m.x, m.z, m.w, m.d, mais); for (let z = m.z; z < m.z + m.d; z++) for (let x = m.x; x < m.x + m.w; x++) falta.delete(`${x}|${z}`);
    }
    // a casa que sozinha não faz a atração vira o piso dela: espuma ou cama
    if (falta.size) { const B = BLOCOS_DO_PARQUE[t], troca = B.fosso || ["tobespuma", "escorrega"].includes(t) ? "fosso" : "camas", [x, z] = [...falta][0].split("|").map(Number), p = B.min; avisos.push(`${B.nome} pede ${p[0]} × ${p[1]} casas seguidas: ${falta.size > 1 ? `${falta.size} casas a partir de ${casaEm(x, z)} ficaram` : `a casa ${casaEm(x, z)} ficou`} como ${troca === "fosso" ? "piscina de espuma" : "cama elástica"}.`); while (falta.size) { const m = maior(falta, () => true); bota(troca, m.x, m.z, m.w, m.d); for (let q = m.z; q < m.z + m.d; q++) for (let s = m.x; s < m.x + m.w; s++) falta.delete(`${s}|${q}`); } }
  }

  /* para onde cada uma olha: a parede vai para o fundo, o salto vai para a espuma, a descida começa do lado do corredor */
  const vizinhos = (b, s) => { const [sx, sz] = PASSO[s], l = []; for (let q = 0; q < (sx ? b.d : b.w); q++) l.push([sx > 0 ? b.x + b.w : sx < 0 ? b.x - 1 : b.x + q, sz > 0 ? b.z + b.d : sz < 0 ? b.z - 1 : b.z + q]); return l; }, parte = (b, s, f) => { const l = vizinhos(b, s); return l.filter(([x, z]) => f(em(x, z), dentro(x, z) ? dono[i(x, z)] : undefined)).length / l.length; };
  const fora = (k) => k === undefined || k === "", anda = (k) => k === "-" || k === "entrada", pisa = (k) => anda(k) || ["camas", "basquete", "inclinada", "paredao", "queimada", "obstaculo", "wipeout"].includes(k), melhor = (l, f) => l.map((s, n) => [s, f(s) - n * 0.01]).sort((a, b) => b[1] - a[1])[0][0];
  for (const b of blocos) {
    const B = BLOCOS_DO_PARQUE[b.t]; if (!B.vira) continue; if (b.t === "entrada") { b.vira = melhor(["frente", "dir", "esq", "tras"], (s) => parte(b, s, fora) * 3 + parte(b, OPOSTO[s], anda) * 1.5 + parte(b, OPOSTO[s], (k) => pisa(k))); if (!parte(b, b.vira, fora)) avisos.push(`A entrada em ${casaEm(b.x, b.z)} está no meio do parque: a escada precisa de uma beira livre.`); continue; }
    if (b.t === "rampa" || b.t === "pulo") { b.vira = melhor(LADOS, (s) => parte(b, s, daEspuma) * 3 + parte(b, OPOSTO[s], pisa)); if (!parte(b, b.vira, daEspuma)) avisos.push(`${B.nome} em ${casaEm(b.x, b.z)} não tem espuma na frente: pinte a piscina de espuma ao lado.`); continue; }
    if (b.t === "tobespuma" || b.t === "escorrega") { const eixo = b.w >= Math.max(...B.min) && b.w >= b.d ? ["esq", "dir"] : b.d >= Math.max(...B.min) ? ["tras", "frente"] : ["esq", "dir"]; b.vira = melhor(eixo, (s) => parte(b, OPOSTO[s], anda) * 3 + parte(b, s, (k) => fora(k) || daEspuma(k)) - parte(b, s, anda) * 0.5); continue; }
    b.vira = melhor(["tras", "esq", "dir", "frente"], (s) => parte(b, s, (k) => k === undefined) * 3 + parte(b, s, (k) => k === "") * 2 - parte(b, s, anda) * 2 + parte(b, OPOSTO[s], pisa) * 0.6 - (b.t === "escalada" || b.t === "paredao" ? 0 : s === "frente" ? 0.3 : 0));
  }
  if (!blocos.some((b) => b.t === "entrada")) avisos.push("O desenho não tem entrada: pinte uma casa de Entrada na beira do parque.");
  return { blocos, avisos };
}

/* ---------------------------------------------------------------- o caminho de volta e a medida */
/** O parque montado vira quadrados, para mudar pintando. */
export function esbocoDosBlocos(o) {
  const e = novoEsboco(o.nx, o.nz); for (const b of o.blocos || []) for (let z = b.z; z < Math.min(o.nz, b.z + b.d); z++) for (let x = b.x; x < Math.min(o.nx, b.x + b.w); x++) { e.casas[z * o.nx + x] = b.t === "vao" ? "" : b.t === "pulo" ? `pulo:${NIVEIS_DO_PULO[b.nivel] ? b.nivel : "alto"}` : b.t; if (b.rotulo) e.nomes[`${x}|${z}`] = b.rotulo; } return e;
}
/** O desenho em que cada quadrado vale `modulo` metros, passado para a malha de 2 m do parque: cada casa nova leva o que mais aparece embaixo dela. */
export function reamostrar(esb, modulo) {
  if (!(modulo > 0) || Math.abs(modulo - MODULO) < 0.31) return esb; const k = modulo / MODULO, lim = (v) => Math.max(TAMANHO.min, Math.min(TAMANHO.max, Math.round(v * k))), nx = lim(esb.nx), nz = lim(esb.nz), n = novoEsboco(nx, nz);
  for (let z = 0; z < nz; z++) for (let x = 0; x < nx; x++) { const conta = new Map(), x0 = (x * esb.nx) / nx, x1 = ((x + 1) * esb.nx) / nx, z0 = (z * esb.nz) / nz, z1 = ((z + 1) * esb.nz) / nz; for (let q = Math.floor(z0); q < z1 - 1e-6; q++) for (let p = Math.floor(x0); p < x1 - 1e-6; p++) { const a = (Math.min(x1, p + 1) - Math.max(x0, p)) * (Math.min(z1, q + 1) - Math.max(z0, q)), c = esb.casas[q * esb.nx + p], v = conta.get(c) || { a: 0, nome: "" }; v.a += a; v.nome = v.nome || (esb.nomes || {})[`${p}|${q}`] || ""; conta.set(c, v); } const m = [...conta].sort((a, b) => b[1].a - a[1].a || (a[0] === "-") - (b[0] === "-"))[0]; n.casas[z * nx + x] = m[0]; if (m[1].nome) n.nomes[`${x}|${z}`] = m[1].nome; }
  return n;
}
/** Muda o número de casas sem perder o que está pintado (o que passa da beira sai). */
export function redimensionar(esb, nx, nz) { const n = novoEsboco(nx, nz); for (let z = 0; z < Math.min(nz, esb.nz); z++) for (let x = 0; x < Math.min(nx, esb.nx); x++) { n.casas[z * nx + x] = esb.casas[z * esb.nx + x]; const t = (esb.nomes || {})[`${x}|${z}`]; if (t) n.nomes[`${x}|${z}`] = t; } return n; }
/** Só o que se conhece: tamanho no limite, chaves da legenda, nomes curtos. `null` quando não é um esboço. */
export function limparEsboco(e) {
  if (!e || !Number.isInteger(e.nx) || !Number.isInteger(e.nz) || e.nx < TAMANHO.min || e.nz < TAMANHO.min || e.nx > TAMANHO.max || e.nz > TAMANHO.max || !Array.isArray(e.casas) || e.casas.length !== e.nx * e.nz) return null; const n = novoEsboco(e.nx, e.nz);
  e.casas.forEach((k, i) => { n.casas[i] = casaServe(k) ? k : k === "pulo" ? "pulo:alto" : "-"; }); for (const [c, t] of Object.entries(e.nomes || {})) { const [x, z] = c.split("|").map(Number); if (x >= 0 && z >= 0 && x < e.nx && z < e.nz && String(t || "").trim()) n.nomes[`${x}|${z}`] = String(t).trim().slice(0, 40); } return n;
}

/**
 * A sala do desenho: [{ contorno, portas }] do tamanho dele (mais `folga` metros de frente, quando a sala é maior), com a porta em cima
 * da escada do parque. Devolve { espaco, x, z }: onde fica o centro do parque.
 */
export function salaDoEsboco(esb, blocos, salaRetangular, { pe = 4, frente = 0 } = {}) {
  const W = esb.nx * MODULO, D = esb.nz * MODULO, e = blocos.find((b) => b.t === "entrada"), lado = (e && e.vira) || "frente", emX = lado === "dir" || lado === "esq", w = W + (emX ? frente : 0), d = D + (emX ? 0 : frente), espaco = salaRetangular(w, d, pe), s = { dir: [-1, 0], esq: [1, 0], frente: [0, -1], tras: [0, 1] }[lado], x = (s[0] * (w - W)) / 2, z = (s[1] * (d - D)) / 2;
  if (e) { // as paredes: 0 é o fundo, 1 a direita, 2 a frente, 3 a esquerda, sempre medidas no sentido do contorno
    const meio = [x - W / 2 + (e.x + e.w / 2) * MODULO, z - D / 2 + (e.z + e.d / 2) * MODULO], [aresta, t, L] = { tras: [0, meio[0] + w / 2, w], dir: [1, meio[1] + d / 2, d], frente: [2, w / 2 - meio[0], w], esq: [3, d / 2 - meio[1], d] }[lado], vao = Math.min(frente ? Math.max(1.8, L * 0.12) : (emX ? e.d : e.w) * MODULO - 0.3, 3); espaco.portas = [{ aresta, t: Math.max(vao / 2, Math.min(L - vao / 2, t)), largura: Math.round(vao * 100) / 100, tipo: "entrada" }];
  } return { espaco, x: Math.round(x * 1000) / 1000, z: Math.round(z * 1000) / 1000 };
}
