/* ======================================================================
   A FACHADA dos brinquedões na axonometria das pranchas (axono.js): cada
   peça de peles.js com o recorte, o vão e a silhueta dela em faces planas,
   para a folha de montagem mostrar a forma e deixar ver por dentro da janela.

   As medidas são as mesmas de desenhos-peles.js. Só cálculo.
   ====================================================================== */
import { PELES } from "./peles.js";

const PI = Math.PI, RAD = PI / 180, TIPO = /^pele_([a-z]+)_([a-z]+)$/;
const arco = (rx, ry, x, y, a0 = 0, a1 = 180, n = 14) => Array.from({ length: n + 1 }, (_, i) => { const a = (a0 + ((a1 - a0) * i) / n) * RAD; return [x + Math.cos(a) * rx, y + Math.sin(a) * ry]; });
const roda = (r, x, y, n = 20) => arco(r, r, x, y, 0, 360 - 360 / n, n - 1), dentada = (R, n, x, y) => Array.from({ length: n }, (_, i) => [[-0.3, 0.84], [-0.2, 1], [0.2, 1], [0.3, 0.84]].map(([k, q]) => { const a = ((i + k) * 2 * PI) / n; return [x + Math.sin(a) * R * q, y + Math.cos(a) * R * q]; })).flat();
/** O contorno do vão `q` = { x, y, l, a }, da direita de baixo, por cima, até a esquerda de baixo. */
function vao(jeito, q, o = 0) {
  const l = q.l / 2 + o, y0 = q.y - (q.y > 0.03 ? o : 0), y1 = q.y + q.a + o; if (jeito === "redondo" && Math.abs(q.l - q.a) < 0.02) return roda(l, q.x, q.y + q.a / 2);
  if (jeito === "quadro" || jeito === "oito") { const c = l * 0.36; return [[q.x + l, y0], [q.x + l, y1 - c], [q.x + l - c, y1], [q.x - l + c, y1], [q.x - l, y1 - c], [q.x - l, y0]]; }
  const r = Math.min(l, (y1 - y0) * 0.62), alto = jeito === "ogiva" ? 1.25 : 1, ry = Math.min(r * alto, (y1 - y0) * 0.7); return [[q.x + l, y0], ...arco(l, ry, q.x, y1 - ry), [q.x - l, y0]];
}
/** O que passa do alto da estrutura, em cada pele: [contorno, qual cor]. `L` e `A`: a medida; `f`: o feitio. */
const CRISTAS = {
  arcos: (L, A, f) => (f ? [-1, 0, 1].flatMap((k) => [[arco(L * 0.16, (A - 0.06) * (k ? 0.7 : 1), (k * L) / 3, 0.05), k ? 2 : 0], [arco(L * 0.09, (A - 0.06) * (k ? 0.4 : 0.58), (k * L) / 3, 0.05), 3]]) : [[arco(L * 0.49, A - 0.06, 0, 0.05), 0], [arco(L * 0.36, (A - 0.06) * 0.74, 0, 0.05), 3], [arco(L * 0.24, (A - 0.06) * 0.5, 0, 0.05), 1]]),
  engrenagens: (L, A, f) => { if (f) return [0.62, 1, 0.8, 0.5].map((k, i) => { const x = (i - 1.5) * L * 0.23; return [[[x + 0.05, 0.06], [x + 0.05, A * k], [x - 0.05, A * k], [x - 0.05, 0.06]], [1, 2, 3, 1][i]]; }); const R = (A - 0.09) / 2; return [[dentada(R, 12, -L / 2 + R + 0.03, 0.09 + R), 1], [roda(R * 0.5, -L / 2 + R + 0.03, 0.09 + R), 2], [dentada(R * 0.66, 8, -L / 2 + R * 2.55 + 0.03, 0.09 + R), 2]]; },
  som: (L, A) => [0.42, 0.7, 1, 0.78, 0.92, 0.6, 0.36].map((k, i) => { const w = (L - 0.06) / 7, x = -L / 2 + 0.03 + w * (i + 0.5), y = 0.06 + (A - 0.1) * k; return [[[x + w * 0.37, 0.05], [x + w * 0.37, y], [x - w * 0.37, y], [x - w * 0.37, 0.05]], [2, 1, 0][i % 3]]; }),
  bicho: (L, A, f) => (f ? [-1, 1].map((s) => [[[s * L * 0.27 + 0.13, 0.08], [s * L * 0.3 + 0.02, A], [s * L * 0.27 - 0.13, 0.08]], 0]).concat([[arco(L * 0.12, A * 0.42, 0, 0.06), 2]]) : [0.55, 0.82, 1, 0.82, 0.55].map((k, i) => [arco(L * 0.11, (A - 0.07) * k, ((i - 2) * L) / 5, 0.06, 0, 180, 6), i % 2 ? 2 : 1])),
  castelo: (L, A) => [[[[L / 2, 0], [L / 2, A * 0.55], [-L / 2, A * 0.55], [-L / 2, 0]], 0], ...[-1, 0, 1].map((k) => [[[k * L * 0.38 + L * 0.1, A * 0.5], [k * L * 0.38 + L * 0.1, A], [k * L * 0.38 - L * 0.1, A], [k * L * 0.38 - L * 0.1, A * 0.5]], 0])],
  robo: (L, A, f) => (f ? [-0.3, 0, 0.3].map((k) => [[[k * L + 0.07, 0.1], [k * L + 0.03, A * (k ? 0.75 : 1)], [k * L - 0.03, A * (k ? 0.75 : 1)], [k * L - 0.07, 0.1]], k ? 0 : 1]) : [-0.3, 0.3].flatMap((k) => [[[[k * L + 0.02, 0.1], [k * L + 0.02, A - 0.06], [k * L - 0.02, A - 0.06], [k * L - 0.02, 0.1]], 3], [roda(0.05, k * L, A - 0.05, 12), 2]])),
  circo: (L, A, f) => { const r = Math.min(A - 0.08, L * 0.46); return f ? [...Array.from({ length: 9 }, (_, i) => [[[0, 0.07], ...arco(r, r, 0, 0.07, i * 20, i * 20 + 20, 3)], i % 2 ? 3 : 0]), [arco(r * 0.45, r * 0.45, 0, 0.07), 2]] : Array.from({ length: 7 }, (_, i) => { const w = L / 7, y = (A - 0.1) * (0.5 + 0.3 * Math.sin(((i + 0.5) / 7) * PI)); return [[[(i - 2.5) * w, 0.08], ...arco(w / 2, w * 0.42, (i - 3) * w, 0.08 + y - w * 0.4, 0, 180, 5), [(i - 3.5) * w, 0.08]], i % 2 ? 3 : 0]; }); },
  oceano: (L, A) => [0.9, 0.62].flatMap((k, c) => [-1, 0, 1].map((i) => { const w = L / 3, x = (i + (c ? 0.12 : 0)) * w, y = 0.06 + (A - 0.06) * (c ? k : k + 0.1); return [[[Math.min(L / 2, x + w * 0.5), 0.05], [Math.min(L / 2, x + w * 0.42), y * 0.5], [x + w * 0.22, y * 0.62], [x + w * 0.3, y * 0.86], [x + w * 0.05, y], [x - w * 0.25, y * 0.8], [x - w * 0.42, y * 0.4], [Math.max(-L / 2, x - w * 0.5), 0.05]], c ? 0 : 2]; })),
};
/** A silhueta da escultura, de frente. */
const HEROIS = {
  arcos: (L, A) => [[arco(L * 0.47, A - 0.1, 0, 0.07, 0, 180, 20), 0], [arco(L * 0.38, (A - 0.1) * 0.82, 0, 0.07, 0, 180, 20), 3], [arco(L * 0.29, (A - 0.1) * 0.64, 0, 0.07, 0, 180, 20), 1], [arco(L * 0.2, (A - 0.1) * 0.46, 0, 0.07, 0, 180, 20), 2]],
  engrenagens: (L, A) => { const R = Math.min((A - 0.07) / 2, L * 0.3), x = L > R * 3.3 ? -L * 0.18 : 0; return [[dentada(R, 16, x, 0.07 + R), 1], [roda(R * 0.6, x, 0.07 + R), 2], ...(L > R * 3.3 ? [[dentada(R * 0.62, 10, x + R * 1.45, 0.09 + R * 0.62), 2], [roda(R * 0.36, x + R * 1.45, 0.09 + R * 0.62), 1]] : [])]; },
  som: (L, A) => { const x = Math.min(L * 0.44, A), f = [...arco(x, A - 0.12, 0, 0.1, 0, 180, 20), ...arco(x * 0.84, (A - 0.12) * 0.8, 0, 0.1, 180, 0, 20)]; return [[f, 0], ...[-1, 1].map((s) => [[[s * x + 0.09, 0.07], [s * x + 0.09, A * 0.55], [s * x - 0.09, A * 0.55], [s * x - 0.09, 0.07]], 2]), [roda(A * 0.22, 0, A * 0.45), 3]]; },
  bicho: (L, A) => [...[-1, 1].map((s) => [[[s * L * 0.3 + 0.12, A * 0.4], [s * L * 0.38, A * 0.94], [s * L * 0.3 - 0.12, A * 0.4]], 1]), [arco(L * 0.45, A * 0.62, 0, 0.06, 0, 180, 20), 0], ...[-1, 0, 1].flatMap((k) => [[roda(A * 0.13, k * L * 0.21, A * (k ? 0.4 : 0.47), 16), 3], [roda(A * 0.06, k * L * 0.21, A * (k ? 0.4 : 0.47), 12), 4]])],
  castelo: (L, A) => { const r = Math.min(A * 0.42, L * 0.4); return [[[[r * 0.8, 0.06], [r * 0.8, A * 0.58], [-r * 0.8, A * 0.58], [-r * 0.8, 0.06]], 0], [[[r, A * 0.56], [0, A * 0.96], [-r, A * 0.56]], 1], [[[L * 0.49, 0.05], [L * 0.49, A * 0.32], [-L * 0.49, A * 0.32], [-L * 0.49, 0.05]], 0]]; },
  robo: (L, A) => { const w = Math.min(L * 0.36, A * 0.9), y0 = 0.15, y1 = A * 0.8; return [...[-1, 1].map((s) => [[[s * w * 0.62 + 0.015, y1 - 0.02], [s * w * 0.62 + 0.015, A - 0.05], [s * w * 0.62 - 0.015, A - 0.05], [s * w * 0.62 - 0.015, y1 - 0.02]], 3]), [[[w - 0.06, y0], [w, y0 + 0.06], [w, y1 - 0.06], [w - 0.06, y1], [-w + 0.06, y1], [-w, y1 - 0.06], [-w, y0 + 0.06], [-w + 0.06, y0]], 0], [[[w * 0.8, y0 + (y1 - y0) * 0.38], [w * 0.8, y1 - 0.08], [-w * 0.8, y1 - 0.08], [-w * 0.8, y0 + (y1 - y0) * 0.38]], 4], ...[-1, 1].map((s) => [roda((y1 - y0) * 0.15, s * w * 0.42, y0 + (y1 - y0) * 0.62, 14), 3])]; },
  circo: (L, A) => { const n = 9, y = A * 0.3, b = (i) => -L * 0.47 + (L * 0.94 * i) / n; return [...Array.from({ length: n }, (_, i) => [[[b(i), 0.06], [b(i + 1), 0.06], [b(i + 1), y], [b(i), y]], i % 2 ? 0 : 3]), ...Array.from({ length: n }, (_, i) => [[[b(i), y], [b(i + 1), y], [0, A * 0.86]], i % 2 ? 3 : 0]), [[[0, A * 0.84], [0.16, A * 0.92], [0, A]], 1]]; },
  oceano: (L, A) => { const w = Math.min(L * 0.31, A * 0.62); return [...[-1, 1].map((s) => [[[s * w * 0.6, 0.06], [s * L * 0.45, 0.08], [s * L * 0.48, A * 0.4], [s * L * 0.42, A * 0.6], [s * L * 0.34, A * 0.52], [s * L * 0.4, A * 0.36], [s * L * 0.36, 0.2], [s * w * 0.6, 0.22]], 0]), [arco(w, A * 0.94 - A * 0.34, 0, A * 0.34, -28, 208, 22), 0], ...[-1, 1].flatMap((s) => [[roda(w * 0.27, s * w * 0.42, A * 0.5, 16), 3], [roda(w * 0.12, s * w * 0.42, A * 0.5, 12), 4]])]; },
};
/** Desenha a peça da fachada no projetor `pj`; `q` traz as ferramentas de axono.js. Devolve false quando não é daqui. */
export function desenharDaPele(pj, pc, q) {
  const m = TIPO.exec(pc.tipo), P = m && PELES[m[1]]; if (!P) return false;
  const { w, bloco, cilindro, escuro, tinta } = q, d = pc.d, parte = m[2], L = d.largura, A = d.altura, f = Math.round(d.feitio || 0), z = (d.profundidade || 0.1) / 2, cores = [q.cor, q.cor2, q.cor3, tinta("#fff5e4"), tinta("#272c3b")];
  // a peça sai inteira num lote só, na ordem em que se empilha; `y` diz até onde ela passa na frente das colunas
  const lote = (y, zz, ops) => pj._por(pj.fundo(w(0, y, zz)) + 0.13, ops), papel = (l, zz) => l.map(([x, y]) => pj.p(w(x, y, zz))), cheio = ([l, c], zz = z) => ({ pts: papel(l, zz), fechar: true, fundo: cores[c], cor: escuro(cores[c], 0.4), esp: 0.09 }), liso = (l, c) => ({ pts: papel(l, z), fechar: true, fundo: cores[c], cor: null, esp: 0 }), risco = (l, c, esp, fechar = false) => ({ pts: papel(l, z), cor: escuro(cores[c], 0.45), esp, fechar });
  if (parte === "pilar") { const n = Math.max(2, Math.round(A / 0.5)); for (let i = 0; i < n; i++) cilindro(0, 0, (A * i) / n, (A * (i + 1)) / n, L / 2, i % 2 ? q.cor2 : q.cor); return true; } if (parte === "lingua") { pj.tubo(w(0, 0, 0), w(0, A, 0), L * 0.8, tinta("#cfe6f2")); return true; }
  if (parte === "crista") { lote(A, z, [[[[L / 2, 0], [L / 2, 0.09], [-L / 2, 0.09], [-L / 2, 0]], 0], ...CRISTAS[m[1]](L, A, f)].map((x) => cheio(x))); return true; }
  if (parte === "heroi") { bloco(-L / 2, L / 2, -z, z, 0, 0.07, tinta("#4a5268")); lote(A, z, HEROIS[m[1]](L, A).map((x) => cheio(x, z * 0.4))); return true; }
  // o painel: a chapa com os vãos (a emenda do recorte não aparece) e a moldura em volta de cada um
  const porta = parte === "portal", jeito = parte === "dupla" ? P.janelas[0] : porta ? "arco" : P.janelas[f % P.janelas.length], vaos = (d.jx ? [-d.jx, d.jx] : [0]).map((x) => ({ x, y: d.jy || 0, l: d.jl, a: d.ja })), corte = porta ? 0.6 : 0, fora = [[L / 2, corte], [L / 2, A], [-L / 2, A], [-L / 2, corte]], chapa = [...fora], ops = [];
  if (porta) { // as duas pernas da porta ficam atrás do degrau; o resto, na frente das colunas
    const p = Math.min(0.09, (L - d.jl) * 0.3), dentro = vao(jeito, { ...vaos[0], y: 0 }), por = vao(jeito, { ...vaos[0], y: 0 }, p), sobe = (l) => l.map(([x, y]) => [x, Math.max(corte, y)]); chapa.push(...sobe(dentro).reverse()); ops.push(liso(chapa, 0), risco(fora, 0, 0.12), liso([...sobe(por), ...sobe(dentro).reverse()], 1), risco(sobe(dentro), 1, 0.1));
    lote(0.1, z, [-1, 1].flatMap((s) => { const r = (a, b) => [[s * a, 0], [s * b, 0], [s * b, corte], [s * a, corte]]; return [liso(r(d.jl / 2, L / 2), 0), liso(r(d.jl / 2, d.jl / 2 + p), 1), risco([[s * L / 2, 0], [s * L / 2, corte]], 0, 0.12), risco([[s * d.jl / 2, 0], [s * d.jl / 2, corte]], 1, 0.1)]; }));
  } else {
    for (const v of vaos) { const b = vao(jeito, v).reverse(); chapa.push(...b, b[0], [-L / 2, 0]); } ops.push(liso(chapa, 0), risco(fora, 0, 0.12, true));
    for (const v of vaos) { const dentro = vao(jeito, v), por = vao(jeito, v, Math.min(0.09, (L / vaos.length - v.l) * 0.3)); ops.push(liso([...por, por[0], dentro[0], ...dentro.slice(1).reverse(), dentro[0]], 1), risco(por, 1, 0.08, true), risco(dentro, 1, 0.1, true)); }
  }
  lote(A, z, ops); return true;
}
