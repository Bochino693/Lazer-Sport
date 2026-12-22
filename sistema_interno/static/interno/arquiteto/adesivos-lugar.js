/* ======================================================================
   ONDE UM ADESIVO PODE FICAR. As contas de espaço das paredes, do piso e das
   faces dos objetos, sem tela e sem 3D: valem no editor, no Worker e no teste.

   Toda superfície é um plano em metros com x para a direita e v para cima, de
   quem olha: na parede e na face, v é a altura; no piso, visto de cima, v é
   -z. O adesivo entra pelo CONTORNO dele girado (o casco da arte, não a
   caixa), mais a beira branca.

   Por padrão ele não entra em porta, vidro, coluna, quina, teto nem noutro
   adesivo (no piso, nem embaixo de brinquedo): encosta e desliza no limite,
   procura o lugar livre mais perto ou diminui até caber. Com `livre: true`
   ("Pode ficar em cima") só não sai da superfície.
   ====================================================================== */
import { prepararSala, corpoDe, cantos, partesDe, nomeDe, novoId, dentroDoContorno, APOIO } from "./motor.js";
import { pecasDaArea } from "./estruturas.js";
import { TEMAS } from "./casa.js";
import { ADESIVOS, BEIRA, caixaDaArte, proporcaoDe, temContorno, nomeDaArte, adesivosDo } from "./adesivos.js";
import { CASCOS } from "./adesivos-cascos.js";
import { sorte as sorteDe } from "./pincel.js";

const RAD = Math.PI / 180, ar = (v) => Math.round(v * 1000) / 1000;
/** Os limites do cadastro (os mesmos do servidor, em arquiteto/regras.py). */
export const LIMITES = { parede: 40, objeto: 24, piso: 40, texto: 40, menor: 0.05, maior: 12 };
/** As folgas, em metros. */
export const FOLGAS = { entre: 0.03, porta: 0.07, quina: 0.03, rodape: 0.12, teto: 0.05, sanca: 0.09, face: 0.015, piso: 0.04 };
export const FACES = { frente: "Frente", tras: "Trás", esq: "Lado esquerdo", dir: "Lado direito", topo: "Em cima" };

/* ------------------------------------------------ as formas */
const cx = new Map();
/** O contorno convexo da arte, em larguras dela, com o y para cima. */
function cascoCru(a) { const k = a.arte === "texto" || a.arte === "imagem" || !CASCOS[a.arte] ? null : a.arte; if (k && cx.has(k)) return cx.get(k); if (k) { const c = CASCOS[k], l = []; for (let i = 4; i < c.length; i += 2) l.push([c[i] / 1000, -c[i + 1] / 1000]); cx.set(k, l); return l; } const h = proporcaoDe(a) / 2; return [[-0.5, h], [0.5, h], [0.5, -h], [-0.5, -h]]; }
/** O contorno do adesivo na superfície: { pts, m (a beira), x0, x1, y0, y1 }. */
export function contornoDe(a, sup) {
  const c = Math.cos((a.giro || 0) * RAD), s = Math.sin((a.giro || 0) * RAD), e = a.espelho ? -1 : 1, X = a.x, V = altoDe(a, sup), pts = cascoCru(a).map(([x, y]) => { const p = x * e * a.w, q = y * a.w; return [X + p * c + q * s, V - p * s + q * c]; });
  return caixaDos(pts, temContorno(a) ? BEIRA * Math.min(1, proporcaoDe(a)) * 0.9 * a.w : 0);
}
function caixaDos(pts, m = 0) { let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity; for (const [x, y] of pts) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; } return { pts, m, x0: x0 - m, x1: x1 + m, y0: y0 - m, y1: y1 + m }; }
const ret = (x0, y0, x1, y1, mais = {}) => ({ ...caixaDos([[x0, y0], [x1, y0], [x1, y1], [x0, y1]]), ...mais });
/** O quanto `a` precisa andar para sair de `b` ({ x, y, d }), ou null se não se tocam. `folga` = o espaço entre os dois. */
export function invade(a, b, folga = 0) {
  if (a.x0 - folga >= b.x1 || b.x0 - folga >= a.x1 || a.y0 - folga >= b.y1 || b.y0 - folga >= a.y1) return null;
  let melhor = null; const perto = a.m + b.m + folga;
  for (const { pts } of [a, b]) for (let i = 0; i < pts.length; i++) {
    const p = pts[i], q = pts[(i + 1) % pts.length], l = Math.hypot(q[0] - p[0], q[1] - p[1]); if (l < 1e-9) continue; const nx = (q[1] - p[1]) / l, ny = (p[0] - q[0]) / l; let a0 = Infinity, a1 = -Infinity, b0 = Infinity, b1 = -Infinity;
    for (const [x, y] of a.pts) { const d = x * nx + y * ny; if (d < a0) a0 = d; if (d > a1) a1 = d; } for (const [x, y] of b.pts) { const d = x * nx + y * ny; if (d < b0) b0 = d; if (d > b1) b1 = d; }
    const vai = b1 - a0 + perto, volta = a1 - b0 + perto; if (vai <= 1e-6 || volta <= 1e-6) return null; const d = Math.min(vai, volta); if (!melhor || d < melhor.d) melhor = { x: vai < volta ? nx * d : -nx * d, y: vai < volta ? ny * d : -ny * d, d };
  }
  return melhor;
}
/** Só se tocam ou não, sem dizer o quanto: a conta rápida de quem procura lugar. `d` = o quanto podem se tocar. */
function toca(a, b, folga, d) {
  if (a.x0 - folga >= b.x1 || b.x0 - folga >= a.x1 || a.y0 - folga >= b.y1 || b.y0 - folga >= a.y1) return false; const perto = a.m + b.m + folga - d, A = a.pts, B = b.pts, nA = A.length, nB = B.length;
  for (let f = 0; f < 2; f++) { const P = f ? B : A, n = P.length; for (let i = 0; i < n; i++) { const p = P[i], q = P[i + 1 === n ? 0 : i + 1], ex = q[1] - p[1], ey = p[0] - q[0], l = Math.sqrt(ex * ex + ey * ey); if (l < 1e-9) continue; const nx = ex / l, ny = ey / l; let a0 = Infinity, a1 = -Infinity, b0 = Infinity, b1 = -Infinity; for (let k = 0; k < nA; k++) { const e = A[k][0] * nx + A[k][1] * ny; if (e < a0) a0 = e; if (e > a1) a1 = e; } for (let k = 0; k < nB; k++) { const e = B[k][0] * nx + B[k][1] * ny; if (e < b0) b0 = e; if (e > b1) b1 = e; } if (b1 - a0 + perto <= 0 || a1 - b0 + perto <= 0) return false; } }
  return true;
}
/** A distância de um ponto até uma forma (0 dentro dela). */
function ate(x, y, f) { let dentro = true, d = Infinity; const n = f.pts.length; let sinal = 0; for (let i = 0; i < n; i++) { const [ax, ay] = f.pts[i], [bx, by] = f.pts[(i + 1) % n], ex = bx - ax, ey = by - ay, l = ex * ex + ey * ey || 1e-9, t = Math.max(0, Math.min(1, ((x - ax) * ex + (y - ay) * ey) / l)); d = Math.min(d, Math.hypot(x - ax - ex * t, y - ay - ey * t)); const c = ex * (y - ay) - ey * (x - ax); if (Math.abs(c) > 1e-9) { if (sinal && Math.sign(c) !== sinal) dentro = false; sinal = sinal || Math.sign(c); } } return dentro ? 0 : Math.max(0, d - f.m); }

/* ------------------------------------------------ as superfícies */
/** O v (para cima) do adesivo: na parede e na face é o y; no piso é o -z. */
export const altoDe = (a, sup) => (sup.onde === "piso" ? -(a.z ?? a.y ?? 0) : a.y);
const comV = (a, sup, x, v) => { const n = { ...a, x: ar(x) }; if (sup.onde === "piso") { n.z = ar(-v); delete n.y; } else n.y = ar(v); return n; };
/** Quem olha a parede de dentro vê o começo do lado `l` à esquerda ou à direita? `inverte` = à direita. */
export const inverte = (l) => Math.cos(l.r * RAD) * l.u[0] - Math.sin(l.r * RAD) * l.u[1] < 0;
/** O ponto (x da sala, z da sala) na medida da parede: { x, d } = da esquerda de quem olha e a distância até ela. */
export function naParede(l, X, Z) { const t = (X - l.a[0]) * l.u[0] + (Z - l.a[1]) * l.u[1], d = (X - l.a[0]) * l.n[0] + (Z - l.a[1]) * l.n[1]; return { x: inverte(l) ? l.L - t : t, d }; }
/** O contrário: o ponto da sala a `x` da esquerda da parede e `d` metros para dentro. */
export function daParede(l, x, d = 0) { const t = inverte(l) ? l.L - x : x; return [l.a[0] + l.u[0] * t + l.n[0] * d, l.a[1] + l.u[1] * t + l.n[1] * d]; }

const silhuetas = new Map();
/** As caixas de um objeto (meio, base, tamanho) no plano dele: o brinquedo grande é visto peça por peça. */
function caixasDo(o, doc) {
  if (o.tipo !== "area") return [[-o.w / 2, -o.d / 2, o.w / 2, o.d / 2, 0, o.h || 2]];
  let e; try { e = pecasDaArea(o, doc.espaco, doc.tema); } catch { return [[-o.w / 2, -o.d / 2, o.w / 2, o.d / 2, 0, o.h || 3]]; } if (silhuetas.has(e)) return silhuetas.get(e);
  const l = e.pecas.map((p) => { const d = p.d || {}, w = d.largura || d.comprimento || d.diametro || 0.1, pr = d.profundidade || (d.comprimento && d.largura ? d.comprimento : 0) || (d.largura ? d.espessura || 0.1 : d.diametro) || 0.1, h = d.altura || d.espessura || d.diametro || 0.1, c = Math.abs(Math.cos((p.r || 0) * RAD)), s = Math.abs(Math.sin((p.r || 0) * RAD)), a = (w * c + pr * s) / 2, b = (w * s + pr * c) / 2; return [p.p[0] - a, p.p[2] - b, p.p[0] + a, p.p[2] + b, p.p[1], p.p[1] + h]; });
  if (silhuetas.size > 60) silhuetas.delete(silhuetas.keys().next().value); silhuetas.set(e, l); return l;
}
/** O que fica na frente da parede `l`: [{ x0, x1, y0, y1, nome, id }], brinquedo encostado a menos de `perto` metros. */
export function silhuetasNa(doc, l, catalogo, perto = 1.1) {
  const saida = []; for (const o of doc.objetos || []) {
    if (!o.w || !o.d) continue; const cs = cantos(corpoDe(o)).map(([x, z]) => naParede(l, x, z)), d0 = Math.min(...cs.map((c) => c.d)), x0 = Math.min(...cs.map((c) => c.x)), x1 = Math.max(...cs.map((c) => c.x)); if (d0 > perto || d0 < -0.4 || x1 < 0.05 || x0 > l.L - 0.05) continue;
    const co = Math.cos((o.r || 0) * RAD), si = Math.sin((o.r || 0) * RAD), fatias = new Map(), passo = 0.25, y = o.y || 0, nome = nomeDe(o, catalogo); let solto = null;
    for (const [a0, b0, a1, b1, h0, h1] of caixasDo(o, doc)) { let u0 = Infinity, u1 = -Infinity, dd = Infinity; for (const [a, b] of [[a0, b0], [a1, b0], [a1, b1], [a0, b1]]) { const p = naParede(l, o.x + a * co + b * si, o.z - a * si + b * co); u0 = Math.min(u0, p.x); u1 = Math.max(u1, p.x); dd = Math.min(dd, p.d); } if (dd > 3.2) continue; if (o.tipo !== "area") { solto = { x0: u0, x1: u1, y0: y + h0, y1: y + h1 }; break; } for (let k = Math.floor(u0 / passo + 0.02); k * passo < u1 - 0.005; k++) fatias.set(k, Math.max(fatias.get(k) || 0, y + h1)); }
    if (solto) { if (solto.y1 > 0.3) saida.push({ ...ret(Math.max(0, solto.x0), Math.max(0, solto.y0), Math.min(l.L, solto.x1), solto.y1), nome, id: o.id }); continue; }
    // as fatias vizinhas da mesma altura viram um retângulo só
    let q = null; for (const k of [...fatias.keys()].sort((a, b) => a - b)) { const h = fatias.get(k); if (q && k === q.k + 1 && Math.abs(q.h - h) < 0.12) { q.k = k; q.x1 = (k + 1) * passo; q.h = Math.max(q.h, h); } else { if (q) saida.push(fecha(q)); q = { k, x0: k * passo, x1: (k + 1) * passo, h }; } } if (q) saida.push(fecha(q));
    function fecha(q2) { return { ...ret(Math.max(0, q2.x0), 0, Math.min(l.L, q2.x1), q2.h), nome, id: o.id }; }
  }
  return saida.filter((q) => q.x1 - q.x0 > 0.02);
}
/** A parede `i`: onde o adesivo pode andar, o que o impede e o que o esconde. null = lado aberto. */
export function superficieDaParede(doc, i, catalogo = null, sala = prepararSala(doc.espaco)) {
  const l = sala.lados[i]; if (!l || l.tipo === "aberto") return null; const amb = doc.ambiente || {}, pe = sala.pe, tema = TEMAS[doc.tema] || TEMAS.selva, f = FOLGAS, bloqueios = [];
  for (const p of sala.portas) if (p.lado === l) { const a = naParede(l, ...p.de).x, b = naParede(l, ...p.ate).x, alto = Math.min(p.altura || 2.4, pe - 0.05); bloqueios.push(ret(Math.min(a, b) - f.porta, -1, Math.max(a, b) + f.porta, alto + f.porta, { nome: p.tipo === "saida" ? "a saída" : "a porta", jeito: "porta" })); }
  if (l.tipo === "vidro") bloqueios.push(ret(-1, -1, l.L + 1, pe + 1, { nome: "o vidro", jeito: "vidro" }));
  for (const { o } of sala.obstaculos || []) { const cs = cantos(corpoDe({ ...o, r: o.r || 0 })).map(([x, z]) => naParede(l, x, z)), d = Math.min(...cs.map((c) => c.d)); if (d > 0.3 || d < -0.6) continue; const x0 = Math.min(...cs.map((c) => c.x)), x1 = Math.max(...cs.map((c) => c.x)); if (x1 > 0 && x0 < l.L) bloqueios.push(ret(x0 - 0.05, -1, x1 + 0.05, o.tipo === "pilar" ? pe + 1 : Math.min(pe, o.h || 1), { nome: o.tipo === "pilar" ? "a coluna" : "o degrau", jeito: "coluna" })); }
  return { onde: "parede", i, L: l.L, A: pe, x0: f.quina, x1: l.L - f.quina, y0: f.rodape + ((amb.rodape ?? !!tema.rodape) ? 0.03 : 0), y1: pe - (amb.sanca !== false && l.tipo !== "vidro" ? f.sanca : f.teto), bloqueios, escondidos: l.tipo === "vidro" ? [] : silhuetasNa(doc, l, catalogo), adesivos: ((amb.paredes || [])[i] || {}).adesivos || [], lado: l, teto: LIMITES.parede };
}
/** O piso, visto de cima. O brinquedo impede; por baixo do circuito suspenso (`partesDe`) pode. */
export function superficieDoPiso(doc, catalogo = null, sala = prepararSala(doc.espaco)) {
  const xs = sala.contorno.map((p) => p[0]), vs = sala.contorno.map((p) => -p[1]), f = FOLGAS.piso, bloqueios = [], forma = (q, mais) => ({ ...caixaDos(cantos(q).map(([x, z]) => [x, -z])), ...mais });
  for (const l of sala.lados) { const q = (t, d) => [l.a[0] + l.u[0] * t - l.n[0] * d, -(l.a[1] + l.u[1] * t - l.n[1] * d)]; bloqueios.push({ ...caixaDos([q(0, -f), q(l.L, -f), q(l.L, 0.8), q(0, 0.8)]), nome: "a parede", jeito: "limite" }); }
  for (const { o } of sala.obstaculos || []) bloqueios.push(forma(corpoDe({ ...o, r: o.r || 0 }), { nome: o.tipo === "pilar" ? "a coluna" : "o degrau", jeito: "coluna" }));
  for (const o of doc.objetos || []) { if (!o.w || !o.d || (o.y || 0) > 0.6 || (o.tipo === "apoio" && (APOIO[o.apoio] || {}).tapete)) continue; const ps = partesDe(o, catalogo, sala.pe); for (const q of ps ? ps.filter((p) => !p.uso && p.y < 0.5).map((p) => p.q) : [corpoDe(o)]) bloqueios.push(forma(q, { nome: nomeDe(o, catalogo), jeito: "objeto", id: o.id })); }
  return { onde: "piso", L: Math.max(...xs) - Math.min(...xs), A: Math.max(...vs) - Math.min(...vs), x0: Math.min(...xs) + f, x1: Math.max(...xs) - f, y0: Math.min(...vs) + f, y1: Math.max(...vs) - f, contorno: sala.contorno.map(([x, z]) => [x, -z]), dentro: (x, v) => dentroDoContorno(x, -v, sala.contorno), bloqueios, escondidos: [], adesivos: ((doc.ambiente || {}).piso || {}).adesivos || [], teto: LIMITES.piso };
}
/** A medida da face de um objeto. */
export const medidaDaFace = (o, face) => (face === "esq" || face === "dir" ? [o.d, o.h || 1] : face === "topo" ? [o.w, o.d] : [o.w, o.h || 1]);
/** A face de um objeto: x a partir do meio, v a partir do chão dele (em cima, a partir da beira da frente). */
export function superficieDaFace(o, face = "frente") { const [L, A] = medidaDaFace(o, face), f = FOLGAS.face; return { onde: "objeto", id: o.id, face, L, A, x0: -L / 2 + f, x1: L / 2 - f, y0: f, y1: A - f, bloqueios: [], escondidos: [], adesivos: (o.adesivos || []).filter((a) => (a.face || "frente") === face), teto: LIMITES.objeto }; }
/** A superfície de um alvo: { parede: i } | { piso: true } | { objeto: id, face }. */
export function superficieDe(doc, alvo, catalogo = null, sala = undefined) { if (!alvo) return null; if (alvo.piso) return superficieDoPiso(doc, catalogo, sala); if (alvo.objeto) { const o = doc.objetos.find((q) => q.id === alvo.objeto); return o ? superficieDaFace(o, alvo.face || "frente") : null; } return superficieDaParede(doc, alvo.parede, catalogo, sala); }

/* ------------------------------------------------ caber */
/** O tamanho e a altura travados de uma arte (a régua de altura só vale na medida certa). */
export const travaDe = (a) => { const r = (ADESIVOS[a.arte] || {}).regua; if (!r) return null; const c = caixaDaArte(a.arte); return { w: ar(c.w / r.porMetro), y: ar((r.chao - c.y) / r.porMetro) }; };
/** Deixa o adesivo dentro da superfície: diminui o que é maior que ela e traz para dentro o que saiu. */
export function prender(a, sup) {
  let n = { ...a, w: Math.max(LIMITES.menor, Math.min(LIMITES.maior, a.w)) }; const tr = travaDe(n); if (tr && sup.onde === "parede") { n.w = tr.w; n = comV(n, sup, n.x, tr.y); n.giro = 0; }
  let c = contornoDe(n, sup); const k = Math.min(1, (sup.x1 - sup.x0) / (c.x1 - c.x0), (sup.y1 - sup.y0) / (c.y1 - c.y0)); if (k < 1 || n.w !== ar(n.w)) { n.w = Math.max(LIMITES.menor, Math.floor(n.w * Math.min(1, k * 0.999) * 1000 + 1e-6) / 1000); c = contornoDe(n, sup); }
  const dx = c.x0 < sup.x0 ? sup.x0 - c.x0 : c.x1 > sup.x1 ? sup.x1 - c.x1 : 0, dy = c.y0 < sup.y0 ? sup.y0 - c.y0 : c.y1 > sup.y1 ? sup.y1 - c.y1 : 0; return comV(n, sup, n.x + dx, altoDe(n, sup) + dy);
}
const TOQUE = 0.0015;
/** Os obstáculos de um adesivo nesta superfície, contados uma vez só para uma procura inteira. */
function obstaculosDe(a, sup, { fora = null, visivel = false } = {}) { const l = []; for (const b of sup.bloqueios) if (b.jeito === "limite" ? sup.dentro : !a.livre) l.push([b, 0]); if (a.livre) return l; if (visivel) for (const b of sup.escondidos) l.push([b, 0]); for (const o of sup.adesivos) if (o.id !== a.id && !o.livre && !(fora && fora.has(o.id))) l.push([contornoDe(o, sup), FOLGAS.entre]); return l; }
/** O adesivo fica livre aqui? A mesma regra de `batidas`, na conta rápida. */
function livreEm(a, sup, ob) { const c = contornoDe(a, sup); if (c.x0 < sup.x0 - TOQUE || c.x1 > sup.x1 + TOQUE || c.y0 < sup.y0 - TOQUE || c.y1 > sup.y1 + TOQUE || (sup.dentro && !sup.dentro(a.x, altoDe(a, sup)))) return false; for (let i = 0; i < ob.length; i++) if (toca(c, ob[i][0], ob[i][1], TOQUE)) { if (i > 0) { const q = ob[i]; ob[i] = ob[0]; ob[0] = q; } return false; } return true; }
/** O que está no caminho do adesivo: [{ nome, jeito, sai }]. `fora` = ids que não contam. */
export function batidas(a, sup, { fora = null, visivel = false } = {}) {
  const c = contornoDe(a, sup), l = [], E = TOQUE; if (c.x0 < sup.x0 - E || c.x1 > sup.x1 + E || c.y0 < sup.y0 - E || c.y1 > sup.y1 + E) l.push({ nome: "o limite", jeito: "limite", sai: { x: c.x0 < sup.x0 ? sup.x0 - c.x0 : c.x1 > sup.x1 ? sup.x1 - c.x1 : 0, y: c.y0 < sup.y0 ? sup.y0 - c.y0 : c.y1 > sup.y1 ? sup.y1 - c.y1 : 0, d: 0 } });
  if (sup.dentro) { if (!sup.dentro(a.x, altoDe(a, sup))) l.push({ nome: "o limite", jeito: "limite", sai: { x: 0, y: 0, d: Infinity } }); for (const b of sup.bloqueios) if (b.jeito === "limite") { const s = invade(c, b); if (s && s.d > E) l.push({ nome: b.nome, jeito: "limite", sai: s }); } }
  if (a.livre) return l;
  for (const b of sup.bloqueios) if (b.jeito !== "limite") { const s = invade(c, b); if (s && s.d > E) l.push({ nome: b.nome, jeito: b.jeito, id: b.id, sai: s }); }
  if (visivel) for (const b of sup.escondidos) { const s = invade(c, b); if (s && s.d > E) l.push({ nome: b.nome, jeito: "escondido", sai: s }); }
  for (const o of sup.adesivos) if (o.id !== a.id && !o.livre && !(fora && fora.has(o.id))) { const s = invade(c, contornoDe(o, sup), FOLGAS.entre); if (s && s.d > E) l.push({ nome: nomeDaArte(o), jeito: "adesivo", id: o.id, sai: s }); }
  return l;
}
export const cabe = (a, sup, op) => !batidas(a, sup, op).length;
/** Empurra para fora do que está no caminho, pelo lado mais curto. */
function empurrar(a, sup, op) { let n = prender(a, sup); const tr = travaDe(n); for (let i = 0; i < 14; i++) { const b = batidas(n, sup, op); if (!b.length) return n; const s = b.reduce((m, q) => (q.sai.d > m.sai.d && q.sai.d < Infinity ? q : m), b[0]).sai; if (!(s.d < Infinity)) return null; n = prender(comV(n, sup, n.x + s.x * 1.002 + Math.sign(s.x) * 0.0008, altoDe(n, sup) + (tr ? 0 : s.y * 1.002 + Math.sign(s.y) * 0.0008)), sup); } return cabe(n, sup, op) ? n : null; }
/** O lugar livre mais perto: em anéis em volta e, mais longe, na grade da superfície toda. */
function aoRedor(a, sup, op, raio) {
  const v0 = altoDe(a, sup), tr = travaDe(a), ob = obstaculosDe(a, sup, op), passo = Math.max(0.05, a.w * 0.14), perto = Math.min(raio, Math.max(0.7, a.w * 0.9));
  for (let r = passo; r <= perto; r += passo) { const n = tr ? 2 : Math.max(8, Math.min(40, Math.round((r * 6.3) / passo))); let melhor = null, d = Infinity; for (let i = 0; i < n; i++) { const g = (i / n) * Math.PI * 2, q = prender(comV(a, sup, a.x + Math.cos(g) * r, v0 + Math.sin(g) * r), sup), e = Math.hypot(q.x - a.x, altoDe(q, sup) - v0); if (e < d && livreEm(q, sup, ob)) { d = e; melhor = q; } } if (melhor) return melhor; }
  if (raio <= perto) return null; const p = Math.max(0.14, a.w * 0.2), l = [], nx = Math.min(70, Math.ceil((sup.x1 - sup.x0) / p)), ny = tr ? 0 : Math.min(50, Math.ceil((sup.y1 - sup.y0) / p)); for (let i = 0; i <= nx; i++) for (let j = 0; j <= ny; j++) { const x = sup.x0 + ((sup.x1 - sup.x0) * i) / nx, v = tr ? v0 : sup.y0 + ((sup.y1 - sup.y0) * j) / ny, e = Math.hypot(x - a.x, v - v0); if (e > perto * 0.8 && e <= raio) l.push([e, x, v]); }
  l.sort((q, w) => q[0] - w[0]); for (const [, x, v] of l) { const q = prender(comV(a, sup, x, v), sup); if (livreEm(q, sup, ob)) return q; } return null;
}
/**
 * O adesivo ajustado sozinho ao espaço: encosta e desliza, acha o livre mais perto ou diminui. null = não cabe.
 * `raio`: até onde pode procurar; `encolhe`: pode diminuir; `visivel`: também foge do que fica atrás de brinquedo.
 */
export function ajustar(a, sup, { raio = 1.2, encolhe = true, visivel = false, fora = null } = {}) {
  const op = { visivel, fora }, n = prender(a, sup); if (cabe(n, sup, op)) return n; if (a.livre && !sup.dentro) return n;
  const e = empurrar(n, sup, op); if (e && Math.hypot(e.x - a.x, altoDe(e, sup) - altoDe(a, sup)) <= Math.max(raio, a.w * 0.6)) return e; const r = aoRedor(n, sup, op, raio); if (r) return r; if (!encolhe || travaDe(a)) return null;
  for (let w = n.w * 0.88; w >= Math.max(LIMITES.menor, Math.min(0.14, n.w * 0.5)); w *= 0.88) { const m = { ...n, w: ar(w) }, q = empurrar(m, sup, op); if (q && Math.hypot(q.x - a.x, altoDe(q, sup) - altoDe(a, sup)) <= Math.max(raio, a.w * 0.6)) return q; const s = aoRedor(m, sup, op, raio); if (s) return s; } return null;
}
/** O meio do maior espaço livre e visível, na altura dos olhos quando dá. null = a superfície está cheia. */
/** `apoio(q)` (0 a 1, das faces de um brinquedo): o quanto há chapa lisa atrás do adesivo; ele vai para onde cola de verdade. */
export function melhorLugar(a, sup, { visivel = true, perto = null, r = null, menor = 0.35, olhos = null, apoio = null } = {}) {
  if (sup.adesivos.length >= sup.teto) return null; const op = { visivel }, tr = travaDe(a), alvo = olhos ?? (sup.onde === "parede" ? Math.min(1.75, sup.A * 0.52) : sup.onde === "piso" ? null : sup.A * 0.56), formas = [...sup.bloqueios, ...(visivel ? sup.escondidos : []), ...sup.adesivos.filter((q) => !q.livre).map((q) => contornoDe(q, sup))], ob = obstaculosDe(a, sup, op); let segundo = null, firme = 0.3;
  for (let w = a.w; w >= Math.max(LIMITES.menor, Math.min(a.w * menor, a.w)); w *= 0.84) {
    const base = prender({ ...a, w: ar(w) }, sup), c = contornoDe(comV(base, sup, 0, 0), sup), lx = sup.x1 - sup.x0 - (c.x1 - c.x0), ly = sup.y1 - sup.y0 - (c.y1 - c.y0), nx = Math.max(1, Math.min(44, Math.ceil(lx / 0.16))), ny = tr ? 0 : Math.max(1, Math.min(26, Math.ceil(ly / 0.16))); let melhor = null, nota = -Infinity;
    for (let i = 0; i <= nx; i++) for (let j = 0; j <= ny; j++) { const x = sup.x0 - c.x0 + (lx * i) / nx, v = tr ? altoDe(base, sup) : sup.y0 - c.y0 + (ly * j) / ny, q = comV(base, sup, x, v); if (!livreEm(q, sup, ob)) continue; let d = Math.min(x - sup.x0, sup.x1 - x, (v - sup.y0) * 1.1, (sup.y1 - v) * 1.1, 1.3); for (const f of formas) d = Math.min(d, ate(x, v, f)); let s = d; if (alvo !== null) s -= Math.abs(v - alvo) * 0.55; if (perto) s -= Math.hypot(x - perto[0], v - perto[1]) * 0.7; else s -= (Math.abs(x - (sup.x0 + sup.x1) / 2) / sup.L) * 0.3; if (r) s += r() * 0.16; if (apoio && s + 0.001 > nota - 3) { q.apoio = apoio(q); s += q.apoio * 3; } if (s > nota) { nota = s; melhor = q; } }
    if (melhor && apoio) { const f = melhor.apoio; delete melhor.apoio; if (f < 0.86) { if (f > firme + 0.04) { firme = f; segundo = melhor; } melhor = null; if (w * 0.84 < 0.12) break; } }
    if (melhor) return melhor; if (tr) return null;
  }
  return segundo;
}

/* ------------------------------------------------ o documento */
/** A lista de adesivos de um alvo (cria se for para pôr). */
export function listaDe(doc, alvo, criar = false) {
  if (alvo.objeto) { const o = doc.objetos.find((q) => q.id === alvo.objeto); if (!o) return []; if (criar && !o.adesivos) o.adesivos = []; return o.adesivos || []; } if (criar) doc.ambiente = doc.ambiente || {}; const am = doc.ambiente || {}; if (alvo.piso) { if (criar) { am.piso = am.piso || {}; am.piso.adesivos = am.piso.adesivos || []; } return (am.piso || {}).adesivos || []; }
  if (criar) { am.paredes = am.paredes || []; while (am.paredes.length <= alvo.parede) am.paredes.push({}); const p = am.paredes[alvo.parede] || (am.paredes[alvo.parede] = {}); p.adesivos = p.adesivos || []; return p.adesivos; } return ((am.paredes || [])[alvo.parede] || {}).adesivos || [];
}
/** Todos os adesivos do projeto: [{ alvo, a, lista }]. */
/** Troca o tema do projeto: as paredes, o piso e o teto passam a ser os dele, e os adesivos que a pessoa pôs ficam. */
export function trocarTema(doc, tema) {
  const v = doc.ambiente || {}, colados = (v.paredes || []).map((q) => (q && q.adesivos ? { adesivos: q.adesivos } : {})), chao = (v.piso || {}).adesivos; doc.tema = tema; delete doc.ambiente;
  if (colados.some((q) => q.adesivos)) (doc.ambiente = {}).paredes = colados; if (chao) (doc.ambiente = doc.ambiente || {}).piso = { adesivos: chao };
}
export function todosOs(doc) { const l = [], am = doc.ambiente || {}; (am.paredes || []).forEach((p, i) => ((p && p.adesivos) || []).forEach((a) => l.push({ alvo: { parede: i }, a, lista: p.adesivos }))); ((am.piso || {}).adesivos || []).forEach((a) => l.push({ alvo: { piso: true }, a, lista: am.piso.adesivos })); for (const o of doc.objetos || []) (o.adesivos || []).forEach((a) => l.push({ alvo: { objeto: o.id, face: a.face || "frente" }, a, lista: o.adesivos })); return l; }
export const temAdesivos = (doc) => { const am = doc.ambiente || {}; return !!((am.paredes || []).some((p) => p && p.adesivos && p.adesivos.length) || ((am.piso || {}).adesivos || []).length || (doc.objetos || []).some((o) => o.adesivos && o.adesivos.length)); };
/** As imagens (ids) que o projeto usa nas paredes e nos adesivos. */
export function imagensUsadas(doc) { const s = new Set(); for (const p of (doc.ambiente || {}).paredes || []) if (p && p.foto) s.add(Number(p.foto)); for (const { a } of todosOs(doc)) if (a.arte === "imagem" && a.imagem) s.add(Number(a.imagem)); return [...s]; }
/** Põe um adesivo no melhor lugar do alvo, já validado. Devolve o adesivo posto, ou null se não coube. */
export function porAdesivo(doc, alvo, dados, catalogo = null, op = {}) {
  const sup = superficieDe(doc, alvo, catalogo); if (!sup || sup.adesivos.length >= sup.teto) return null; const d = ADESIVOS[dados.arte], a = { giro: 0, ...dados, id: "a" + novoId().slice(1) }; // sem medida dita: a boa da arte, um pouco maior na parede alta (a placa de aviso fica do tamanho dela)
  if (!a.w) a.w = d ? d.m * (sup.onde === "parede" && d.fam !== "avisos" ? Math.max(0.85, Math.min(1.35, sup.A / 3)) : 1) : dados.arte === "texto" ? Math.min(2.6, 0.48 / proporcaoDe(a)) : 1; a.w = Math.min(a.w, sup.L * 0.7, (sup.A * 0.75) / proporcaoDe(a)); if (alvo.objeto) a.face = alvo.face || "frente"; if (a.x === undefined) a.x = 0; if (sup.onde === "piso") { if (a.z === undefined) a.z = 0; } else if (a.y === undefined) a.y = 0;
  const n = dados.x !== undefined ? ajustar(a, sup, op) : melhorLugar(a, sup, op) || (op.visivel === undefined ? melhorLugar(a, sup, { ...op, visivel: false }) : null); if (!n) return null; n.w = ar(n.w); listaDe(doc, alvo, true).push(n); return n;
}
/**
 * Confere todos os adesivos depois de uma mudança (parede menor, porta que andou, brinquedo novo no piso) e
 * reacomoda o que ficou fora do lugar. Mexe no `doc`; devolve o que mudou: [{ nome, alvo, id, fez }].
 */
export function revisarAdesivos(doc, catalogo = null) {
  if (!temAdesivos(doc)) return []; const sala = prepararSala(doc.espaco), saida = [], vistos = new Map(), orfaos = [];
  for (const { alvo, a, lista } of todosOs(doc)) {
    const k = alvo.piso ? "piso" : alvo.objeto ? alvo.objeto + "|" + alvo.face : "p" + alvo.parede; if (!vistos.has(k)) { const s = superficieDe(doc, alvo, catalogo, alvo.objeto ? undefined : sala); if (s) s.adesivos = []; vistos.set(k, s); } const sup = vistos.get(k), i = lista.indexOf(a);
    if (!sup) { lista.splice(i, 1); if (alvo.parede !== undefined) orfaos.push(a); saida.push({ nome: nomeDaArte(a), alvo, id: a.id, fez: "saiu" }); continue; }
    if (cabe(a, sup)) { sup.adesivos.push(a); continue; } const n = ajustar(a, sup, { raio: Math.max(sup.L, sup.A) }); if (!n) { lista.splice(i, 1); if (alvo.parede !== undefined) orfaos.push(a); saida.push({ nome: nomeDaArte(a), alvo, id: a.id, fez: "saiu" }); continue; }
    const fez = n.w < a.w - 0.005 ? "diminuiu" : "andou"; lista[i] = n; sup.adesivos.push(n); if (Math.hypot(n.x - a.x, altoDe(n, sup) - altoDe(a, sup)) > 0.004 || fez === "diminuiu") saida.push({ nome: nomeDaArte(a), alvo, id: a.id, fez });
  }
  // o que perdeu a parede tenta outra
  for (const a of orfaos) for (let i = 0; i < sala.lados.length; i++) { const s = superficieDaParede(doc, i, catalogo, sala); if (!s || s.bloqueios.some((b) => b.jeito === "vidro")) continue; const n = melhorLugar(a, s); if (!n) continue; listaDe(doc, { parede: i }, true).push(n); const m = saida.find((q) => q.id === a.id); if (m) { m.fez = "mudou de parede"; m.alvo = { parede: i }; } break; }
  return saida;
}
/** O recado do que mudou, para avisar a pessoa. */
export function recadoDaRevisao(l) { if (!l.length) return ""; const conta = {}; for (const q of l) (conta[q.fez] = conta[q.fez] || []).push(q.nome); const frase = { andou: ["andou para caber", "andaram para caber"], diminuiu: ["diminuiu para caber", "diminuíram para caber"], "mudou de parede": ["mudou de parede", "mudaram de parede"], saiu: ["saiu: não cabia mais", "saíram: não cabiam mais"] }; return Object.entries(conta).map(([k, n]) => (n.length === 1 ? `${n[0]} ${frase[k][0]}` : `${n.length} adesivos ${frase[k][1]}`)).join("; ") + "."; }

/* ------------------------------------------------ decorar sozinho */
/** As paredes que valem a pena, da que mais aparece para a que menos: [{ i, sup, area }]. */
export function paredesBoas(doc, catalogo = null) {
  const sala = prepararSala(doc.espaco); return sala.lados.map((l, i) => { if (l.tipo !== "parede") return null; const s = superficieDaParede(doc, i, catalogo, sala); let livre = 0; for (let x = 0.15; x < s.L; x += 0.3) for (let y = 0.4; y < s.y1; y += 0.3) if (![...s.bloqueios, ...s.escondidos].some((b) => x > b.x0 && x < b.x1 && y > b.y0 && y < b.y1)) livre += 0.09; return { i, sup: s, area: livre }; }).filter((q) => q && q.area > 1.2).sort((a, b) => b.area - a.area);
}
/**
 * Põe `quantos` adesivos do tema nas paredes, sem cobrir porta nem sumir atrás de brinquedo alto: um grande em
 * cada parede boa e os pequenos em volta. `sorte`: a semente; `artes` e `doChao`: a escolha, no lugar de tudo que o tema
 * tem. `ids` dos postos na volta.
 */
export function porAdesivos(doc, { tema = doc.tema, quantos = 6, sorte = 1, catalogo = null, piso = false, artes = adesivosDo(tema), doChao = adesivosDo(tema, { chao: true }) } = {}) {
  const r = sorteDe(sorte * 7919 + 13), nota = (k) => (ADESIVOS[k].temas === "*" ? 0.35 : 1) + r() * 0.55, ordem = artes.map((k) => [k, nota(k)]).sort((a, b) => b[1] - a[1]).map((q) => q[0]), grandes = ordem.filter((k) => ADESIVOS[k].m >= 0.75), pequenos = ordem.filter((k) => ADESIVOS[k].m < 0.75 || ["nuvem", "sol", "estrela", "coracao"].includes(k)), postos = [], conta = new Map(), nestas = new Map(), falhou = new Map(); let alturas = 0;
  /* a arte que ainda não apareceu vem antes; nenhuma aparece três vezes na sala nem duas na mesma parede */ const pega = (l, i) => { let k = null, m = Infinity; for (const [n, q] of [...l, ...ordem.filter((x) => !l.includes(x))].entries()) { const v = conta.get(q) || 0; if (v > 1 || nestas.get(i + q)) continue; const s = v * 1000 + (falhou.get(q) || 0) * 40 + n; if (s < m) { m = s; k = q; } } return k; }, paredes = paredesBoas(doc, catalogo).filter((q) => q.sup.L > 1); if (!paredes.length) return [];
  for (let n = 0, seguidas = 0; postos.length < quantos && seguidas < 14; n++) { const p = paredes[n % paredes.length], volta = Math.floor(n / paredes.length), heroi = volta === 0 || (volta % 3 === 2 && p.area > 14), k = pega(heroi ? grandes : pequenos, p.i); if (!k) { if (++seguidas > paredes.length) break; continue; } const d = ADESIVOS[k], alto = p.sup.A, w = d.m * (heroi ? 1.15 + Math.min(0.55, p.area / 60) : 0.9 + r() * 0.3) * Math.min(1.15, alto / 3.4 + 0.12), olhos = heroi ? Math.min(1.7, alto * 0.48) : Math.min(alto - 0.7, [2.35, 1.15, 1.75][alturas++ % 3]), a = porAdesivo(doc, { parede: p.i }, { arte: k, w: ar(Math.min(w, alto * 0.62 / (d.h / d.w))), giro: heroi || d.w > d.h * 1.6 ? 0 : Math.round((r() - 0.5) * 16) }, catalogo, { visivel: true, r, olhos, menor: 0.55 }); if (a) { postos.push(a.id); conta.set(k, (conta.get(k) || 0) + 1); nestas.set(p.i + k, 1); seguidas = 0; } else { falhou.set(k, (falhou.get(k) || 0) + 1); seguidas++; } }
  // no piso de desenho forte (círculos, colmeia, xadrez) o adesivo sumiria
  const desenho = ((doc.ambiente || {}).piso || {}).desenho || ((TEMAS[tema] || {}).piso || {}).desenho; if (piso && !["circulos", "hexagonos", "xadrez"].includes(desenho)) for (const k of doChao.slice().sort(() => r() - 0.5).slice(0, 2)) { const a = porAdesivo(doc, { piso: true }, { arte: k, giro: r() < 0.5 ? 0 : 90 }, catalogo, { menor: 0.7 }); if (a) postos.push(a.id); }
  return postos;
}

/* ------------------------------------------------ para a gráfica */
/** A lista de adesivagem: [{ onde, arte, nome, w, h, m2, quantidade, ids }], iguais juntos. */
export function adesivagemDe(doc, catalogo = null) {
  const sala = prepararSala(doc.espaco), l = new Map(), poe = (k, q) => { const e = l.get(k); if (e) { e.quantidade++; e.m2 = ar(e.m2 + q.m2); if (!e.onde.includes(q.onde[0])) e.onde.push(q.onde[0]); e.ids.push(...q.ids); } else l.set(k, q); };
  ((doc.ambiente || {}).paredes || []).forEach((p, i) => { const s = sala.lados[i]; if (!p || !s || !p.foto) return; poe("foto" + i, { onde: ["Parede " + (i + 1)], arte: "foto", nome: "Foto na parede inteira", w: ar(s.L), h: ar(sala.pe), m2: ar(s.L * sala.pe), quantidade: 1, ids: [], imagem: p.foto }); });
  for (const { alvo, a } of todosOs(doc)) { const m = temContorno(a) ? BEIRA * Math.min(1, proporcaoDe(a)) * 2 * a.w : 0, w = ar(a.w + m), h = ar(a.w * proporcaoDe(a) + m), o = alvo.objeto && doc.objetos.find((q) => q.id === alvo.objeto), onde = alvo.piso ? "Piso" : o ? `${nomeDe(o, catalogo)} (${FACES[alvo.face].toLowerCase()})` : "Parede " + (alvo.parede + 1), k = [a.arte, a.texto, a.letra, a.imagem, (a.cores || []).join(), w, h, alvo.piso ? 1 : 0, a.espelho ? 1 : 0].join("|"); poe(k, { onde: [onde], arte: a.arte, nome: nomeDaArte(a), w, h, m2: ar(w * h), quantidade: 1, ids: [a.id], piso: !!alvo.piso, ...(a.imagem ? { imagem: a.imagem } : {}) }); }
  return [...l.values()].sort((a, b) => b.m2 - a.m2);
}
