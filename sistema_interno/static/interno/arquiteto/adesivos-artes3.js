/* ======================================================================
   AS ARTES DOS ADESIVOS, terceira parte: as formas modernas, a natureza e as
   nuvens, as placas e avisos, e as do chão, que são brincadeira. O formato de
   cada arte está no topo de adesivos-artes.js.
   ====================================================================== */
import { E, R, P, S, M, C, N, TINTA, sobre } from "./adesivos-pena.js";

const PI = Math.PI;
/** A chapa das placas: a cor, o filete claro por dentro e os quatro parafusos. */
const chapa = (p, l, a, q, cor, fio = sobre(cor)) => { p.v(R(-l / 2, -a / 2, l, a, q), cor, { esc: 0.24 }); p.t(R(-l / 2 + 4.4, -a / 2 + 4.4, l - 8.8, a - 8.8, Math.max(1, q - 4)), fio, 2); };
/** Uma seta para a direita, com o meio em (0, 0). */
const seta = (l, a, h = 0.5) => P([[-l / 2, -a * h * 0.5], [l * 0.06, -a * h * 0.5], [l * 0.06, -a / 2], [l / 2, 0], [l * 0.06, a / 2], [l * 0.06, a * h * 0.5], [-l / 2, a * h * 0.5]], a * 0.08);
/** A sola de um pé descalço, com os dedos. */
const pe = (p, x, y, r, e, cor) => p.em(x, y, r, e, () => { p.v(M([[-7, -10], [0, -15], [9, -11], [8, 2], [6, 14], [0, 18], [-6, 13], [-5, 2]]), cor, { s: 0.5 }); for (const [a, b, q] of [[-7.6, -18, 3.7], [-1.4, -21.6, 3], [4, -21.4, 2.7], [8.6, -18.8, 2.4], [12, -14.8, 2.1]]) p.f(E(a, b, q, q * 1.15), cor); });

export const AVISOS = {
  /* ------------------------------------------------ formas modernas */
  arcos: { nome: "Arcos", fam: "formas", w: 140, h: 78, m: 1.8, cores: [0, 1, 4, 2], temas: "*", liso: true, pinta(p, cs) {
    [[62, cs[0]], [47, cs[1]], [32, cs[2]], [17, cs[3]]].forEach(([r, cor]) => { p.t(`M${-r} 35V32A${r} ${r} 0 0 1 ${r} 32V35`, cor, 11); });
  } },
  onda: { nome: "Onda de cores", fam: "formas", w: 240, h: 70, m: 3.2, cores: [1, 0, 4, 2], temas: "*", liso: true, pinta(p, cs) {
    cs.forEach((cor, i) => { const y = -20 + i * 13, d = 9 - i * 1.6; p.v(`M-119 ${y}C-80 ${y - 24 + d} -48 ${y + 26 - d} 0 ${y + 4}C44 ${y - 18 + d} 80 ${y + 24 - d} 119 ${y - 4}V${y + 14}C80 ${y + 40 - d} 44 ${y - 2 + d} 0 ${y + 19}C-48 ${y + 41 - d} -80 ${y - 9 + d} -119 ${y + 15}Z`, cor, { s: 0.3, l: 0.5, esc: 0.18 }); });
  } },
  respingo: { nome: "Respingo de tinta", fam: "formas", w: 112, h: 104, m: 0.9, cores: [0, "#ffffff"], temas: "*", liso: true, pinta(p, [a, b]) {
    const pts = []; const pontas = [44, 25, 37, 22, 48, 26, 34, 23, 45, 24, 39, 21, 47, 26, 35, 22]; pontas.forEach((r, i) => { const q = (i / pontas.length) * PI * 2; if (i % 2) pts.push([Math.cos(q) * r, Math.sin(q) * r * 0.94]); else for (const s of [-0.13, 0, 0.13]) pts.push([Math.cos(q + s) * (r + (s ? 0 : 3)), Math.sin(q + s) * (r + (s ? 0 : 3)) * 0.94]); }); p.v(M(pts), a, { s: 0.8 }); for (const [x, y, q] of [[-49, -28, 4.6], [50, 34, 5], [-40, 42, 3.6], [38, -42, 4], [6, -49, 2.6], [51, -12, 2.8]]) p.v(E(x, y, q), a, { s: 0.5 }); p.b(-15, -14, 9, 4, -40, 0.6); p.f(E(-3, -21, 2.2), b, 0.6);
  } },
  bolhaforma: { nome: "Formas soltas", fam: "formas", w: 150, h: 96, m: 1.8, cores: [0, 1, 4, 2, 3], temas: "*", liso: true, pinta(p, [a, b, c, d, e]) {
    p.f(M([[-66, -8], [-52, -38], [-22, -34], [-14, -6], [-30, 20], [-58, 16]]), a); p.f(M([[-12, 6], [14, -8], [36, 4], [32, 32], [6, 44], [-16, 30]]), b); p.f(M([[22, -40], [48, -44], [68, -26], [58, -4], [36, -6], [24, -20]]), c); for (let i = 0; i < 5; i++) for (let j = 0; j < 4; j++) p.f(E(-54 + i * 7, 26 + j * 6, 1.6), d); p.t("M-20 -20C-6 -44 4 -4 18 -28C26 -40 30 -16 40 -26", TINTA, 2.6); p.t(E(52, 24, 12), e, 5); p.f("M-4 -40A10 10 0 0 1 16 -40Z", d); p.t("M10 12q4 -6 8 0t8 0M10 20q4 -6 8 0t8 0", "#ffffff", 2.4); for (const [x, y] of [[-46, -12], [-38, -20], [-30, -10], [-40, -2]]) p.f(E(x, y, 1.8), "#ffffff");
  } },
  estouro: { nome: "Estouro", fam: "formas", w: 128, h: 104, m: 1.1, cores: [4, 1, "#ffffff"], temas: "*", pinta(p, [a, b, c]) {
    const est = (rx, n, k, g) => P(Array.from({ length: n * 2 }, (_, i) => { const q = (i * PI) / n + g, t = i % 2 ? k : 1 + (i % 4 ? 0 : 0.1); return [Math.cos(q) * rx * t, Math.sin(q) * rx * 0.8 * t]; }), 2.4); p.v(est(57, 13, 0.72, 0), b); p.v(est(46, 13, 0.76, 0.1), a, { s: 0.6 }); p.v(est(33, 13, 0.8, 0.2), c, { s: 0.4, esc: 0.16 }); p.c(est(33, 13, 0.8, 0.2), () => { for (let y = -30; y < 32; y += 6) for (let x = -34; x < 36; x += 6) { const r = 0.4 + Math.max(0, (x + y + 18) / 44) * 1.6; p.f(E(x + (Math.round(y / 6) % 2) * 3, y, r), a, 0.6); } });
  } },
  uau: { nome: "Estouro UAU!", fam: "formas", w: 136, h: 108, m: 1.2, cores: [4, 1, "#ffffff", 2], temas: "*", pinta(p, [a, b, c, d]) {
    const est = (rx, n, k, g) => P(Array.from({ length: n * 2 }, (_, i) => { const q = (i * PI) / n + g, t = i % 2 ? k : 1 + (i % 4 ? 0 : 0.1); return [Math.cos(q) * rx * t, Math.sin(q) * rx * 0.78 * t]; }), 2.4); p.v(est(61, 12, 0.74, 0.08), d); p.v(est(52, 12, 0.76, 0), a, { s: 0.6 }); p.c(est(52, 12, 0.76, 0), () => { for (let y = -44; y < 46; y += 6) for (let x = -54; x < 56; x += 6) p.f(E(x + (Math.round(y / 6) % 2) * 3, y, 0.3 + Math.max(0, (y + 26) / 60) * 1.9), "#ffffff", 0.42); }); p.em(0, 13, -8, 1, () => { p.tx("UAU!", 2.4, 2.6, 38, p.tom(b, -0.45), { l: 84, traco: p.tom(b, -0.45), e: 0.13 }); p.tx("UAU!", 0, 0, 38, b, { l: 84, traco: c, e: 0.1 }); });
  } },
  confetes: { nome: "Chuva de confete", fam: "formas", w: 140, h: 110, m: 1.6, cores: [0, 1, 4, 2, 3], temas: "*", liso: true, pinta(p, cs) {
    let s = 7; const r = () => ((s = (s * 16807) % 2147483647) / 2147483647); for (let i = 0; i < 46; i++) { const x = -64 + ((i % 9) + 0.15 + r() * 0.7) * 14.2, y = -49 + (Math.floor(i / 9) + 0.12 + r() * 0.76) * 18, cor = cs[i % 5], k = (i * 7) % 6; p.em(x, y, r() * 180, 0.8 + r() * 0.7, () => { if (k === 0) p.f(E(0, 0, 3), cor); else if (k === 1) p.f(R(-4, -1.4, 8, 2.8, 1.4), cor); else if (k === 2) p.f(P([[-3.6, 3], [3.6, 3], [0, -3.6]], 0.8), cor); else if (k === 3) p.t("M-6 0q2 -4 4 0t4 0t4 0", cor, 1.9); else if (k === 4) p.f(S(0, 0, 4.4, 5, 0.46, 0, 0.6), cor); else p.t(E(0, 0, 2.7), cor, 1.7); }); }
  } },
  triangulos: { nome: "Triângulos", fam: "formas", w: 140, h: 122, m: 1.4, cores: [0, 1, 4, 2, 3], temas: "*", liso: true, pinta(p, cs) {
    const t = 23, h = t * 1.732; const lista = [[-1, 1, 0], [0, 1, 1], [1, 1, 2], [2, 1, 3], [-2, 1, 4], [-1, 0, 2], [0, 0, 3], [1, 0, 0], [0, -1, 4], [1, -1, 1]]; for (const [i, j, k] of lista) { const cima = (i + j) % 2 === 0, x = i * t, y = j * h; const d = P(cima ? [[x - t + 2, y + h / 2 - 1.2], [x + t - 2, y + h / 2 - 1.2], [x, y - h / 2 + 2.4]] : [[x - t + 2, y - h / 2 + 1.2], [x + t - 2, y - h / 2 + 1.2], [x, y + h / 2 - 2.4]], 2.6); p.v(d, cs[k], { s: 0.5, esc: 0.18 }); if (k === 3) p.c(d, () => { for (let q = -20; q < 24; q += 5) p.t(`M${x - 30} ${y + q}H${x + 30}`, "#ffffff", 1.5); }); if (k === 4) p.c(d, () => { for (let a = -24; a < 26; a += 7) for (let b = -20; b < 22; b += 7) p.f(E(x + a, y + b, 1.5), "#ffffff"); }); }
  } },
  coracao: { nome: "Coração", fam: "formas", w: 96, h: 90, m: 0.5, cores: [1, "#ffffff"], temas: "*", pinta(p, [a]) {
    p.v(C(0, 1, 42), a); p.t("M-31 -10C-31 -24 -25 -30 -17 -32", "#ffffff", 5); p.f(E(-30, 0, 2.6), "#ffffff");
  } },
  estrela: { nome: "Estrela feliz", fam: "formas", w: 100, h: 96, m: 0.5, cores: [4, "#ffffff"], temas: "*", pinta(p, [a]) {
    p.v(S(0, 4, 48, 5, 0.54, 0, 11), a); p.o(-9, 2, 4.8); p.o(9, 2, 4.8); p.bo(0, 9, 14, "aberta"); p.bl(18, 10, 4.6); p.b(-13, -20, 7, 2.6, -62, 0.7);
  } },
  velocidade: { nome: "Linhas de velocidade", fam: "formas", w: 220, h: 64, m: 2.8, cores: [0, 1, 4], temas: "*", liso: true, pinta(p, [a, b, c]) {
    const faixa = (y, x0, x1, e, cor) => p.f(`M${x0} ${y}L${x1 - 14} ${y - e / 2}Q${x1} ${y - e / 2} ${x1 - 6} ${y + e / 2 - 1}L${x1 - 22} ${y + e / 2}Z`, cor); faixa(-24, -60, 84, 8, b); faixa(-11, -108, 106, 13, a); faixa(4, -84, 70, 9, c); faixa(15, -30, 98, 8, a); faixa(26, -96, 50, 7, b); p.f(R(94, -26, 12, 5, 2.4), c); p.f(R(80, 3, 9, 5, 2.4), b); p.f(R(60, 24, 14, 4.4, 2.2), a);
  } },
  raio: { nome: "Raio", fam: "formas", w: 72, h: 104, m: 0.5, cores: [4, 1], temas: "*", pinta(p, [a, b]) {
    const d = P([[8, -48], [-30, 6], [-6, 6], [-14, 48], [30, -12], [6, -12], [18, -48]], 3.4); p.em(4, 4, 0, 1, () => p.f(d, b)); p.v(d, a); p.t("M4 -38L-14 -11", "#ffffff", 3.6);
  } },
  espiral: { nome: "Arco-íris moderno", fam: "formas", w: 110, h: 110, m: 1.1, cores: [2, 0, 1, 4, 3], temas: "*", liso: true, pinta(p, cs) {
    [54, 43.4, 32.8, 22.2, 11.6].forEach((r, i) => p.f(E(0, 0, r), cs[i])); p.c(E(0, 0, 54), () => { p.f("M0 0H60V60H0Z", cs[1]); [43.4, 32.8, 22.2, 11.6].forEach((r, i) => p.f(`M0 0H${r}A${r} ${r} 0 0 1 0 ${r}Z`, cs[(i + 2) % 5])); p.f("M0 0H-60V-60H0Z", cs[3]); [43.4, 32.8, 22.2, 11.6].forEach((r, i) => p.f(`M0 0H${-r}A${r} ${r} 0 0 1 0 ${-r}Z`, cs[(i + 4) % 5])); });
  } },

  /* ------------------------------------------------ natureza e nuvens */
  nuvem: { nome: "Nuvem", fam: "natureza", w: 126, h: 76, m: 1, cores: ["#ffffff", 2], temas: "*", pinta(p, [a, b]) {
    p.v(N(0, 32, 120), a, { esc: 0.16 }); p.t("M-34 6A13 13 0 0 1 -20 -8M2 -18A17 17 0 0 1 20 -10", p.tom(b, 0.5), 3); p.o(-13, 11, 4.4); p.o(13, 11, 4.4); p.bo(0, 16, 12, "riso", TINTA, 2.2); p.bl(23, 17, 5);
  } },
  nuvens: { nome: "Três nuvens", fam: "natureza", w: 190, h: 96, m: 2.2, cores: ["#ffffff", 2], temas: "*", liso: true, pinta(p, [a, b]) {
    p.v(N(46, 14, 92), p.tom(b, 0.62), { esc: 0.14 }); p.v(N(-34, 36, 116), a, { esc: 0.14 }); p.v(N(62, 42, 58), a, { esc: 0.14 }); p.t("M-66 14A14 14 0 0 1 -52 0M-28 -12A18 18 0 0 1 -10 -6", p.tom(b, 0.6), 2.6);
  } },
  chuva: { nome: "Nuvem com gotas", fam: "natureza", w: 110, h: 112, m: 0.9, cores: ["#ffffff", 2, 1, 4], temas: "natural macaron branco menta doces colorido pop minicidade uva mar", pinta(p, [a, b, c, d]) {
    const fio = [[-32, 24, b], [-11, 38, c], [11, 26, d], [32, 40, b]]; for (const [x, y] of fio) p.t(`M${x} -6V${y - 8}`, p.tom(b, 0.3), 1.5); p.v(N(0, 0, 104), a, { esc: 0.16 }); p.o(-12, -18, 4); p.o(12, -18, 4); p.bo(0, -13, 11, "riso", TINTA, 2); p.bl(21, -12, 4.4); for (const [x, y, cor] of fio) p.v(`M${x} ${y - 11}C${x + 3} ${y - 4} ${x + 8} ${y} ${x + 8} ${y + 5}A8 8 0 0 1 ${x - 8} ${y + 5}C${x - 8} ${y} ${x - 3} ${y - 4} ${x} ${y - 11}Z`, cor, { s: 0.6 });
  } },
  sol: { nome: "Sol", fam: "natureza", w: 112, h: 112, m: 0.8, cores: ["#ffc62e", "#ff9a3c"], temas: "*", pinta(p, [a, b]) {
    for (let i = 0; i < 12; i++) p.em(0, 0, i * 30, 1, () => p.v(i % 2 ? P([[-7, -36], [7, -36], [0, -50]], 3.4) : P([[-8.6, -35], [8.6, -35], [0, -55]], 3.4), i % 2 ? a : b, { s: 0.6 })); p.v(E(0, 0, 36), a); p.o(-12, -4, 5); p.o(12, -4, 5); p.bo(0, 5, 20, "aberta"); p.bl(23, 6, 6, "#ff5a3c", 0.45); p.b(-18, -22, 8, 3.6, -42, 0.65);
  } },
  arcoiris: { nome: "Arco-íris", fam: "natureza", w: 150, h: 92, m: 1.6, cores: ["#ff6f7f", "#ffb13d", "#ffe14d", "#6fcf8a", "#58b4ef"], temas: "*", pinta(p, cs) {
    cs.forEach((cor, i) => { const r = 58 - i * 8.4; p.t(`M${-r} 26A${r} ${r} 0 0 1 ${r} 26`, cor, 9); }); p.t("M-61 26A61 61 0 0 1 -20 -31.6", "#ffffff", 1.6); p.v(N(-44, 42, 58), "#ffffff", { esc: 0.16 }); p.v(N(44, 42, 58), "#ffffff", { esc: 0.16 }); p.par((s) => { p.em(-44 * s, 0, 0, 1, () => { p.o(-5, 32, 2.6); p.o(6, 32, 2.6); p.bo(0.4, 35, 6, "riso", TINTA, 1.5); }); });
  } },
  arvore: { nome: "Árvore com balanço", fam: "natureza", w: 124, h: 140, m: 1.7, cores: ["#6cc070", "#8a5a34", "#a4dc7c", 1], temas: "natural selva menta macaron cidade minicidade colorido branco", pinta(p, [a, b, c, d]) {
    p.t("M30 -6V44M46 -8V44", p.tom(b, 0.2), 1.8); p.v(R(26, 43, 24, 5, 2), d); p.v("M-14 68C-8 46 -10 24 -14 6L-2 10L10 -6L14 -2L8 14C6 34 8 52 16 68Z", b); p.m("M4 6C18 -2 32 -8 48 -12", b, 6.4); p.f(E(-1, 36, 4, 6), p.tom(b, -0.35)); p.v(M([[-54, -14], [-52, -44], [-26, -62], [6, -68], [36, -58], [56, -36], [52, -10], [26, 0], [0, 6], [-30, 4]]), a); for (const [x, y, q] of [[-32, -34, 13], [4, -48, 15], [32, -30, 12], [-6, -18, 11]]) p.t(`M${x - q} ${y}A${q} ${q} 0 0 1 ${x + q * 0.4} ${y - q * 0.9}`, c, 4); for (const [x, y] of [[-40, -12], [20, -14], [40, -44], [-14, -50], [-18, -4]]) { p.v(E(x, y, 4.4), d, { s: 0.5 }); p.t(`M${x} ${y - 4}q1 -3 3 -4`, p.tom(b, 0), 1.3); } p.f("M-46 70Q0 60 46 70Z", c);
  } },
  flor: { nome: "Flor sorridente", fam: "natureza", w: 88, h: 128, m: 0.6, cores: [1, "#ffd34d", "#5fbf62"], temas: "natural selva menta macaron doces colorido branco pop praia uva", pinta(p, [a, b, c]) {
    p.m("M0 0C4 24 -4 40 0 62", c, 6); p.v("M1 38C14 18 32 20 36 28C30 42 14 46 1 42Z", c); p.v("M-1 50C-14 32 -30 34 -34 42C-28 54 -12 56 -1 54Z", c); p.t("M4 38Q18 32 30 29M-4 50Q-16 46 -28 43", p.tom(c, 0.4), 1.6); for (let i = 0; i < 8; i++) p.em(0, -20, i * 45, 1, () => p.v(E(0, -26, 11.6, 16), a, { s: 0.7 })); p.v(E(0, -20, 19), b); p.o(-6.4, -22, 3.4); p.o(6.4, -22, 3.4); p.bo(0, -16, 11, "riso", TINTA, 2); p.bl(12, -15, 3.4, "#ff6a3c");
  } },
  floresdecampo: { nome: "Canteiro", fam: "natureza", w: 190, h: 92, m: 2.2, cores: [1, 4, 0, "#5fbf62"], temas: "natural selva menta macaron doces colorido branco pop praia uva cidade minicidade", pinta(p, [a, b, c, d]) {
    const fl = (x, h, cor, n, t) => { p.m(`M${x} 44C${x + 4} ${44 - h * 0.4} ${x - 3} ${44 - h * 0.6} ${x} ${44 - h}`, p.tom(d, -0.1), 3); p.v(`M${x} ${44 - h * 0.3}q10 -12 18 -8q-4 12 -18 12Z`, d, { s: 0.6 }); for (let i = 0; i < n; i++) p.em(x, 44 - h, (i * 360) / n, 1, () => p.v(E(0, -t, t * 0.56, t * 0.86), cor, { s: 0.5 })); p.v(E(x, 44 - h, t * 0.66), "#ffd34d", { s: 0.4 }); }, tul = (x, h, cor) => { p.m(`M${x} 44V${44 - h}`, p.tom(d, -0.1), 3); p.v(`M${x} 44C${x - 14} 34 ${x - 14} 20 ${x - 11} 14C${x - 4} 22 ${x} 32 ${x} 44Z`, d, { s: 0.5 }); p.v(`M${x - 11} ${34 - h}L${x - 5} ${42 - h}L${x} ${30 - h}L${x + 5} ${42 - h}L${x + 11} ${34 - h}C${x + 14} ${54 - h} ${x + 6} ${58 - h} ${x} ${58 - h}C${x - 6} ${58 - h} ${x - 14} ${54 - h} ${x - 11} ${34 - h}Z`, cor, { s: 0.6 }); }; fl(-78, 46, a, 7, 10); tul(-52, 44, b); fl(-26, 62, c, 8, 12); fl(2, 38, b, 6, 9.4); tul(28, 58, a); fl(54, 46, c, 7, 10.4); fl(80, 58, b, 8, 10); let g2 = "M-95 46"; for (let i = 0; i < 38; i++) g2 += `L${-92.5 + i * 5} ${34 - ((i * 5) % 3) * 3.4}L${-90 + i * 5} 43`; p.v(P([[-94, 40], [94, 40], [94, 46], [-94, 46]], 2), d, { s: 0.3 }); p.v(g2 + "L95 46Z", d, { s: 0.3 });
  } },
  montanhas: { nome: "Montanhas", fam: "natureza", w: 180, h: 104, m: 2.4, cores: [2, 0, "#ffffff", 4], temas: "natural macaron menta branco vulcao espaco uva cidade moderno galaxia", pinta(p, [a, b, c, d]) {
    p.v(E(38, -28, 15), d); const mt = (x, h, l, cor) => { const topo = [x, 48 - h], f = P([[x - l / 2, 48], topo, [x + l / 2, 48]], 7); p.v(f, cor, { esc: 0.24 }); p.c(f, () => p.v(P([[x - l * 0.2, 48 - h * 0.62], [x - l * 0.08, 48 - h * 0.7], [x, 48 - h * 0.56], [x + l * 0.09, 48 - h * 0.7], [x + l * 0.2, 48 - h * 0.62], [x + 6, 40 - h], [x - 6, 40 - h]], 1.4), c, { s: 0.4, esc: 0.14 })); }; mt(56, 62, 92, p.tom(a, 0.35)); mt(-44, 76, 100, a); mt(10, 88, 104, b); p.v("M-88 48C-60 36 -30 40 0 44C30 36 60 38 88 48V50H-88Z", "#7cc47a"); for (const [x, t] of [[-64, 1], [-54, 0.76], [66, 0.9], [76, 0.7], [34, 0.7]]) p.em(x, 46, 0, t, () => { p.f(R(-1.4, -4, 2.8, 6, 1), "#8a5a34"); p.v(P([[-7, -3], [0, -14], [7, -3]], 1.4), "#3f9a68", { s: 0.5 }); p.v(P([[-5.4, -10], [0, -20], [5.4, -10]], 1.4), "#3f9a68", { s: 0.5 }); });
  } },
  cacto: { nome: "Cacto com flor", fam: "natureza", w: 78, h: 118, m: 0.6, cores: ["#58b77d", 1, "#e08a55"], temas: "natural macaron menta praia vulcao colorido pop branco", pinta(p, [a, b, c]) {
    p.m("M-12 6C-30 8 -28 -4 -28 -12", a, 12); p.m("M12 -4C30 -2 28 -14 28 -22", a, 12); p.v(R(-17, -44, 34, 76, 17), a); for (const x of [-7, 7]) p.t(`M${x} -38V-26M${x} -2V26`, p.tom(a, -0.22), 1.8); p.o(-7, -16, 3.8); p.o(7, -16, 3.8); p.bo(0, -10, 10, "riso", TINTA, 2); p.bl(12, -9, 3.6); for (let i = 0; i < 6; i++) p.em(3, -46, i * 60, 1, () => p.v(E(0, -6.4, 4, 6), b, { s: 0.4 })); p.f(E(3, -46, 3.4), "#ffd34d"); p.v(P([[-22, 32], [22, 32], [17, 57], [-17, 57]], 3), c); p.v(R(-25, 27, 50, 9, 3), p.tom(c, 0.1)); p.t("M-14 45l5 -4l5 4l5 -4l5 4l5 -4l4 4", "#ffffff", 1.8);
  } },
  cogumelo: { nome: "Casinha de cogumelo", fam: "natureza", w: 104, h: 112, m: 0.8, cores: ["#ee5a52", "#fff3e0", "#9a6a45"], temas: "natural selva menta macaron doces colorido uva", pinta(p, [a, b, c]) {
    p.v("M-22 2C-20 20 -28 34 -30 52H30C28 34 20 20 22 2Z", b); p.v("M-9 52V34A9 9.6 0 0 1 9 34V52Z", c); p.f(E(5, 42, 1.4), "#ffe08a"); p.t("M0 25V52", p.tom(c, -0.25), 1.2); p.f(E(-15, 22, 4.6), p.tom(c, 0)); p.f(E(-15, 22, 3.2), "#ffe9a0"); p.f(E(16, 26, 4.6), p.tom(c, 0)); p.f(E(16, 26, 3.2), "#ffe9a0"); p.v("M-48 2C-50 -30 -24 -54 0 -54C24 -54 50 -30 48 2C40 12 -40 12 -48 2Z", a); p.f("M-44 5C-20 0 20 0 44 5C24 12 -24 12 -44 5Z", p.tom(b, -0.1)); for (const [x, y, q, r] of [[-22, -28, 9, -20], [8, -38, 8, 10], [30, -16, 7.4, 30], [-2, -14, 7, 0], [-36, -8, 5, -30]]) p.f(E(x, y, q, q * 0.84, r), "#ffffff"); p.v("M-34 54C-32 46 -26 46 -24 50C-20 44 -14 48 -13 54Z", "#6cc070"); p.v("M36 54C34 46 27 46 25 50C20 45 15 48 14 54Z", "#6cc070");
  } },
  galho: { nome: "Galho com passarinho", fam: "natureza", w: 160, h: 96, m: 1.5, cores: ["#8a5a34", "#7cc47a", 2, 4, 1], temas: "natural macaron menta branco selva doces uva", pinta(p, [a, b, c, d, e]) {
    p.m("M-78 34C-40 20 0 32 30 18C48 10 62 8 76 -4", a, 6.4); p.m("M-20 27C-10 12 2 6 6 -6", a, 4); p.m("M40 14C48 24 56 28 66 28", a, 4); for (const [x, y, r, t] of [[-66, 28, -60, 1], [-52, 28, 150, 0.9], [-36, 24, -30, 1], [6, -10, 0, 1.1], [-1, 6, -80, 0.8], [54, 8, -10, 1], [66, 28, 100, 1], [54, 26, 170, 0.8], [76, -6, 50, 1.1], [22, 24, 170, 1]]) p.em(x, y, r, t, () => { p.v("M0 0C-9 -7 -8 -17 0 -23C8 -17 9 -7 0 0Z", b, { s: 0.7 }); p.t("M0 -2V-17", p.tom(b, 0.4), 1.1); }); for (const [x, y] of [[-20, 24], [38, 16], [-60, 24]]) { for (let i = 0; i < 5; i++) p.em(x, y, i * 72, 1, () => p.f(E(0, -3.8, 2.7, 3.6), e)); p.f(E(x, y, 1.8), "#ffd34d"); }
    p.em(-38, 2, 0, 1, () => { p.v("M-16 6L-36 14L-32 4L-16 -4Z", p.tom(c, -0.15)); p.v("M-20 2C-20 -14 -8 -24 6 -24C18 -24 22 -14 20 -4C18 10 8 18 -4 18C-14 18 -20 12 -20 2Z", c); p.f("M8 -2C18 -2 16 12 4 16C-2 17 -4 10 0 4C2 0 4 -2 8 -2Z", "#fff6e8", 0.9); p.v("M-14 -2C-4 -6 4 0 2 10C-6 12 -14 8 -14 -2Z", p.tom(c, -0.12)); p.v(P([[19, -13], [30, -9], [19, -5]], 1.6), d); p.o(11, -12, 3.6); p.f(E(9, -4, 3, 2), "#ff6f91", 0.5); p.t("M2 -24Q0 -30 -5 -30M5 -24Q5 -31 1 -33", c, 2.4); });
  } },

  /* ------------------------------------------------ placas e avisos */
  entrada: { nome: "Placa Entrada", fam: "avisos", w: 150, h: 56, m: 0.9, cores: ["#2fae6b", "#ffffff"], temas: "*", liso: true, pinta(p, [a, b]) {
    chapa(p, 148, 54, 14, a); p.tx("ENTRADA", -13, 8.8, 25, b, { l: 98 }); p.em(54, 0, 0, 1, () => { p.f(E(0, 0, 14.4), b); p.f(seta(19, 17, 0.42), a); });
  } },
  saida: { nome: "Placa Saída", fam: "avisos", w: 150, h: 56, m: 0.9, cores: ["#e2473f", "#ffffff"], temas: "*", liso: true, pinta(p, [a, b]) {
    chapa(p, 148, 54, 14, a); p.tx("SAÍDA", -13, 8.8, 25, b, { l: 98 }); p.em(54, 0, 0, 1, () => { p.f(E(0, 0, 14.4), b); p.f(seta(19, 17, 0.42), a); });
  } },
  tiresapato: { nome: "Tire o sapato", fam: "avisos", w: 108, h: 128, m: 0.6, cores: [1, "#ffffff", 4], temas: "*", liso: true, pinta(p, [a, b, c]) {
    chapa(p, 106, 126, 16, a); p.v(R(-42, -52, 84, 62, 11), b, { s: 0.5, esc: 0.14 }); p.em(-12, -13, -14, 0.98, () => { p.v("M-20 12C-23 0 -22 -14 -17 -24C-11 -20 -5 -19 1 -24L5 -28C11 -15 19 -9 27 -6C34 -3 35 4 34 10Z", c); p.v("M-22 10H35C36 16 33 19 28 19H-17C-21 19 -23 15 -22 10Z", "#ffffff", { s: 0.6 }); for (const [x, y] of [[4, -18], [9, -12], [15, -7]]) p.t(`M${x - 4} ${y + 4}L${x + 4} ${y - 2}`, "#ffffff", 2.6); p.t("M-21 14.6H34", p.tom(c, -0.2), 1.6); }); p.em(28, -27, 0, 1, () => { p.t("M0 14V-6", a, 5.4); p.t("M-8 1L0 -8L8 1", a, 5.4); }); p.tx("TIRE O", 0, 31, 18, sobre(a), { l: 78 }); p.tx("SAPATO", 0, 50, 19, sobre(a), { l: 82 });
  } },
  ate140: { nome: "Até 1,40 m", fam: "avisos", w: 108, h: 128, m: 0.6, cores: ["#2f7fd6", "#ffffff", 4, 1], temas: "*", liso: true, pinta(p, [a, b, c, d]) {
    chapa(p, 106, 126, 16, a); p.v(R(-42, -52, 84, 68, 11), b, { s: 0.5, esc: 0.14 }); p.t("M-30 -44H22", d, 3.4); for (let i = 0; i < 9; i++) p.t(`M34 ${-44 + i * 6.6}h${i % 2 ? -5 : -9}`, p.tom(a, 0.1), 2); p.t("M34 -46V11", p.tom(a, 0.1), 2.4); p.em(-6, 0, 0, 1, () => { p.m("M-6 -6L-8 9M6 -6L8 9", d, 7); p.m("M-9 -20L-17 -10M9 -20L17 -10", c, 6); p.v(R(-10, -24, 20, 21, 7), c); p.v(E(0, -31, 10.4), "#eab385"); p.v("M-11 -32C-12 -44 12 -44 11 -32C4 -36 -4 -36 -11 -32Z", "#4a2a3f"); p.f(E(-3.6, -30, 1.4), TINTA); p.f(E(3.6, -30, 1.4), TINTA); p.bo(0, -27, 6, "riso", TINTA, 1.4); }); p.tx("ATÉ", 0, 32, 14, sobre(a)); p.tx("1,40 m", 0, 52, 22, sobre(a), { l: 84 });
  } },
  regua: { nome: "Régua de altura", fam: "avisos", w: 62, h: 212, m: 0.5, cores: ["#ffc94d", 1, "#d9822b", "#ffffff"], temas: "*", regua: { porMetro: 120, chao: 138 }, pinta(p, [a, b, c, d]) {
    // 12 unidades são 10 cm e o chão fica em y = 138: a altura do adesivo é travada para a régua medir certo
    p.v(R(-16, -68, 32, 162, 9), a); for (let i = 0; i <= 11; i++) { const y = 90 - i * 12, cm = 40 + i * 10, g2 = i % 2 === 0; p.t(`M-15 ${y}h${g2 ? 9 : 6}`, p.tom(c, -0.3), g2 ? 2.2 : 1.6); if (g2) p.tx(cm >= 100 ? `${Math.floor(cm / 100)},${String(cm % 100).padStart(2, "0")}` : String(cm), 4.8, y + 3.2, 9.2, p.tom(c, -0.5), { l: 19 }); } for (const [x, y, q] of [[12, 78, 3], [-11, 54, 2.6], [12, 6, 3], [-11, -18, 2.6], [11, -36, 2.6]]) p.f(E(x, y, q), c, 0.3);
    p.em(0, -80, 0, 0.92, () => { p.par(() => { p.m("M7 -20L9 -29", a, 4.6); p.v(E(9.4, -30, 4), c); p.v("M13 -13Q27 -22 30 -12Q25 -4 14 -7Z", a); }); p.v(M([[-19, -14], [0, -24], [19, -14], [19, 4], [13, 20], [0, 26], [-13, 20], [-19, 4]]), a); p.v(E(0, 13, 15, 10), "#fff3dc", { s: 0.6 }); p.par(() => p.f(E(5, 9, 1.6, 2.3, 20), "#8a4f22")); p.bo(0, 15, 12, "riso", "#8a4f22", 2); p.o(-9.6, -4, 4.2); p.o(9.6, -4, 4.2); p.bl(14, 3, 3.6); }); p.v("M-17 -56Q0 -48 17 -56V-49Q0 -41 -17 -49Z", b, { s: 0.4 }); p.v("M4 -47L14 -49L15 -34L6 -33Z", b, { s: 0.4 }); void d;
  } },
  fraldario: { nome: "Fraldário", fam: "avisos", w: 108, h: 128, m: 0.6, cores: ["#5aa9e0", "#ffffff", "#ffb3c8"], temas: "*", liso: true, pinta(p, [a, b, c]) {
    chapa(p, 106, 126, 16, a); p.v(R(-42, -52, 84, 72, 11), b, { s: 0.5, esc: 0.14 }); p.par((s) => { p.m("M10 -8L24 -16", "#eab385", 7); p.m("M8 8C16 8 20 4 20 -1", "#eab385", 7.4); void s; }); p.v(E(0, -4, 14, 13), "#eab385"); p.v("M-15 0C-8 -4 8 -4 15 0C15 12 8 15 0 15C-8 15 -15 12 -15 0Z", c); p.f(E(-8, 2, 2), "#ffffff"); p.f(E(8, 2, 2), "#ffffff"); p.v(E(0, -28, 17, 15.6), "#eab385"); p.par(() => p.v(E(17, -27, 3.4), "#eab385", { s: 0.4 })); p.t("M-2 -43C0 -49 7 -47 4 -42", "#8a5a34", 2.6); p.o(-6.6, -28, 2.8); p.o(6.6, -28, 2.8); p.bo(0, -23, 8, "aberta"); p.bl(11, -23, 3); p.tx("FRALDÁRIO", 0, 45, 18, sobre(a), { l: 86 });
  } },
  banheiro: { nome: "Banheiro", fam: "avisos", w: 108, h: 128, m: 0.6, cores: ["#6a5acd", "#ffffff", "#ff8fb0", "#5cc4ea"], temas: "*", liso: true, pinta(p, [a, b, c, d]) {
    chapa(p, 106, 126, 16, a); p.v(R(-42, -52, 84, 72, 11), b, { s: 0.5, esc: 0.14 }); p.t("M0 -44V12", p.tom(a, 0.5), 2.4); p.em(-21, 0, 0, 1, () => { p.m("M-4 0V12M4 0V12", "#eab385", 5); p.v("M-6 -20H6L13 2H-13Z", c); p.m("M-8 -17L-13 -7M8 -17L13 -7", "#eab385", 4.4); p.v(E(0, -29, 8.6), "#eab385"); p.v("M-9.4 -26C-13 -42 13 -42 9.4 -26C7 -34 -5 -34 -9.4 -26Z", "#6b3a2e"); p.f(E(-3, -28, 1.2), TINTA); p.f(E(3, -28, 1.2), TINTA); p.bo(0, -25.4, 5, "riso", TINTA, 1.2); }); p.em(21, 0, 0, 1, () => { p.m("M-4 0V12M4 0V12", p.tom(d, -0.4), 6); p.v(R(-9, -20, 18, 22, 6), d); p.m("M-9 -16L-14 -5M9 -16L14 -5", "#c98a5a", 4.4); p.v(E(0, -29, 8.6), "#c98a5a"); p.v("M-9 -30C-10 -40 10 -40 9 -30C4 -34 -4 -34 -9 -30Z", "#2b2140"); p.f(E(-3, -28, 1.2), TINTA); p.f(E(3, -28, 1.2), TINTA); p.bo(0, -25.4, 5, "riso", TINTA, 1.2); }); p.tx("BANHEIRO", 0, 45, 18, sobre(a), { l: 86 });
  } },
  semcomida: { nome: "Não coma aqui", fam: "avisos", w: 108, h: 128, m: 0.6, cores: ["#e2473f", "#ffffff", "#ffb347"], temas: "*", liso: true, pinta(p, [a, b, c]) {
    chapa(p, 106, 126, 16, a); p.v(R(-42, -52, 84, 72, 11), b, { s: 0.5, esc: 0.14 }); p.em(-9, -14, 0, 0.92, () => { p.v("M-20 -8C-20 -24 20 -24 20 -8Z", c); for (const [x, y] of [[-9, -14], [0, -17], [9, -13]]) p.f(E(x, y, 1.7, 1.2), "#fff3d0"); p.v("M-22 -7Q-11 1 0 -5T22 -7L20 0H-20Z", "#7cc47a"); p.v(R(-21, -1, 42, 7, 3), "#8a4f32"); p.v("M-20 7H20C20 15 16 17 12 17H-12C-16 17 -20 15 -20 7Z", c); }); p.em(23, -15, 6, 0.8, () => { p.v(P([[-10, -14], [10, -14], [7, 20], [-7, 20]], 2), "#5cc4ea"); p.v(R(-12, -18, 24, 6, 2.6), "#ffffff", { s: 0.4 }); p.t("M2 -18L6 -30L12 -31", "#ff6f91", 3); }); p.t(E(0, -16, 31), a, 6); p.t("M-22 6L22 -38", a, 6); p.tx("NÃO COMA", 0, 38, 15, sobre(a), { l: 84 }); p.tx("AQUI DENTRO", 0, 53, 12.4, sobre(a), { l: 84 });
  } },
  someia: { nome: "Só com meia", fam: "avisos", w: 108, h: 128, m: 0.6, cores: ["#2fae8f", "#ffffff", 1, 4], temas: "*", liso: true, pinta(p, [a, b, c, d]) {
    chapa(p, 106, 126, 16, a); p.v(R(-42, -52, 84, 72, 11), b, { s: 0.5, esc: 0.14 }); const meia = (x, y, r, c1, c2) => p.em(x, y, r, 1, () => { const f = "M-9 -26H9V-2C9 4 14 6 20 10C27 15 25 26 14 26C4 26 -9 18 -9 6Z"; p.v(f, c1); p.c(f, () => { p.f(R(-12, -26, 26, 8, 0), c2); p.f(E(20, 20, 9), c2); p.f(R(-12, -12, 26, 4, 0), c2); p.f(R(-12, -4, 26, 4, 0), c2); }); for (let i = 0; i < 4; i++) p.f(E(i * 5 - 1, 21 + (i > 1 ? 1.6 : 0), 1), "#ffffff", 0.9); }); meia(-20, -16, -6, c, d); meia(12, -13, 5, d, c); p.tx("SÓ COM MEIA", 0, 45, 17, sobre(a), { l: 86 });
  } },
  caixa: { nome: "Placa Caixa", fam: "avisos", w: 150, h: 56, m: 0.9, cores: ["#ffb82e", "#3a2a14"], temas: "*", liso: true, pinta(p, [a, b]) {
    chapa(p, 148, 54, 14, a, b); p.tx("CAIXA", 14, 9, 26, b, { l: 88 }); p.em(-46, 1, -10, 1, () => { p.v(R(-15, -9, 30, 19, 3), "#ffffff", { s: 0.6 }); p.f(R(-15, -5, 30, 4.4, 0), b); p.f(R(-11, 3, 9, 3, 1), a); p.f(E(9, 5, 2.4), "#ff7d5c"); });
  } },
  bebes: { nome: "Área do bebê", fam: "avisos", w: 132, h: 112, m: 0.9, cores: ["#ffb3c8", "#ffffff", "#8fd4f0", "#ffd86b"], temas: "*", pinta(p, [a, b, c, d]) {
    p.v(N(0, 24, 122), b, { esc: 0.14 }); p.v(E(0, -20, 21, 19), "#eab385"); p.par(() => p.v(E(21, -19, 4), "#eab385", { s: 0.4 })); p.t("M-3 -38C-2 -47 8 -45 5 -38", "#8a5a34", 3); p.o(-8, -21, 3.4); p.o(8, -21, 3.4); p.f(E(0, -11, 7.4, 5.4), a); p.t(E(0, -10, 3.6), p.tom(a, -0.25), 1.8); p.bl(14, -14, 4); p.v("M-26 10C-22 -4 22 -4 26 10V24H-26Z", c); p.f(S(0, 12, 6, 5, 0.46), b, 0.9); p.v("M-56 26Q0 14 56 26L52 38L56 50Q0 38 -56 50L-52 38Z", a); p.tx("ÁREA DO BEBÊ", 0, 38.6, 13, "#a3315c", { l: 90 }); for (const [x, y, q] of [[-44, -22, 5], [46, -28, 4.4], [36, -44, 3]]) p.f(S(x, y, q, 5, 0.46, 8, 0.6), d);
  } },
  bemvindos: { nome: "Bem-vindos!", fam: "avisos", w: 190, h: 96, m: 1.8, cores: [1, 4, "#ffffff", 0, 2], temas: "*", pinta(p, [a, b, c, d, e]) {
    for (const [x, y, r, cor] of [[-76, -20, 12, b], [-64, -34, 10, d], [76, -22, 12, e], [62, -34, 10, b]]) { p.t(`M${x} ${y + r}Q${x * 0.92} 6 ${x * 0.8} 14`, "#8b83a3", 1.3); p.v(E(x, y, r * 0.9, r), cor); p.b(x - r * 0.32, y - r * 0.4, r * 0.2, r * 0.12, -40, 0.7); } p.v("M-84 8L-94 26L-80 24L-70 38L-62 14Z", p.tom(a, -0.3)); p.v("M84 8L94 26L80 24L70 38L62 14Z", p.tom(a, -0.3)); p.v("M-74 -8C-40 -34 40 -34 74 -8L70 26C38 2 -38 2 -70 26Z", a); p.tx("BEM-VINDOS!", 0, -3.6, 21, c, { l: 118, curva: 18 }); for (const [x, y, q] of [[-24, 26, 6], [0, 20, 9], [24, 26, 6]]) p.v(S(x, y, q, 5, 0.5, 0, 1), b, { s: 0.5 }); for (const [x, y] of [[-40, 36], [40, 36], [-46, -38], [46, -40], [0, -40]]) p.f(E(x, y, 2), d);
  } },
  setaparede: { nome: "Seta", fam: "avisos", w: 130, h: 72, m: 0.9, cores: [1, "#ffffff"], temas: "*", pinta(p, [a, b]) {
    p.v(seta(124, 66, 0.52), a); p.c(seta(124, 66, 0.52), () => { for (const x of [-46, -28, -10]) p.t(`M${x} -11L${x + 10} 0L${x} 11`, b, 5); }); p.t("M20 -18L42 0L20 18", b, 0.1);
  } },
  setadupla: { nome: "Seta que faz curva", fam: "avisos", w: 100, h: 96, m: 0.7, cores: [4, 1], temas: "*", pinta(p, [a, b]) {
    const d = "M-36 42V6C-36 -20 -18 -32 6 -32H10V-46L44 -20L10 6V-8H6C-6 -8 -12 -4 -12 8V42Z"; p.v(d, a); p.t("M-24 34V6C-24 -12 -12 -20 6 -20H18", b, 3.4, [1, 8]);
  } },
  degrau: { nome: "Cuidado, degrau", fam: "avisos", w: 124, h: 112, m: 0.6, cores: ["#ffc62e", "#2f2440"], temas: "*", liso: true, pinta(p, [a, b]) {
    const t = (k) => P([[0, -54 * k + 4 * (1 - k)], [58 * k, 50 * k + 4 * (1 - k)], [-58 * k, 50 * k + 4 * (1 - k)]], 9 * k); p.v(t(1), a); p.t(t(0.88), b, 3.4); p.f("M-26 30V22H-10V12H6V2H22V30Z", b); p.t("M-12 -4L2 -16M2 -16L-7 -16M2 -16L1 -7", b, 4); p.tx("CUIDADO: DEGRAU", 0, 40, 9, b, { l: 78 });
  } },
  escorrega: { nome: "Suba por aqui", fam: "avisos", w: 108, h: 128, m: 0.6, cores: [0, "#ffffff", 1, 4], temas: "*", liso: true, pinta(p, [a, b, c, d]) {
    chapa(p, 106, 126, 16, a); p.v(R(-42, -52, 84, 72, 11), b, { s: 0.5, esc: 0.14 }); p.m("M-26 14V-24M-10 14V-24", p.tom(c, -0.15), 4); for (const y of [-14, -4, 6]) p.m(`M-26 ${y}H-10`, p.tom(c, -0.15), 3.4); p.m("M-4 -22C10 -20 10 8 34 9", d, 9); p.v(R(-30, -28, 28, 6, 2), c); p.em(-17, -24, 0, 1, () => { p.v(R(-6, -14, 12, 13, 5), a); p.v(E(0, -19, 6), "#eab385"); p.v("M-6.4 -20C-7 -28 7 -28 6.4 -20C2 -23 -2 -23 -6.4 -20Z", "#4a2a3f"); }); p.t("M-36 8V-10M-40 -6L-36 -11L-32 -6", c, 3); p.tx("SUBA POR", 0, 37, 15, sobre(a), { l: 84 }); p.tx("AQUI", 0, 54, 16, sobre(a), { l: 84 });
  } },

  /* ------------------------------------------------ para o chão */
  amarelinha: { nome: "Amarelinha", fam: "chao", w: 100, h: 262, m: 1.0, cores: [1, 4, 0, 2, 3], temas: "*", chao: true, liso: true, pinta(p, cs) {
    const q = 34, casa = (x, y, n, i) => { p.f(R(x - q / 2 + 0.8, y - q / 2 + 0.8, q - 1.6, q - 1.6, 5), cs[i % 5]); p.t(R(x - q / 2 + 3, y - q / 2 + 3, q - 6, q - 6, 3.4), sobre(cs[i % 5]), 1.6); p.tx(String(n), x, y + 8, 22, sobre(cs[i % 5])); }, y0 = 112; casa(0, y0, 1, 0); casa(0, y0 - q, 2, 1); casa(0, y0 - 2 * q, 3, 2); casa(-q / 2, y0 - 3 * q, 4, 3); casa(q / 2, y0 - 3 * q, 5, 4); casa(0, y0 - 4 * q, 6, 0); casa(-q / 2, y0 - 5 * q, 7, 1); casa(q / 2, y0 - 5 * q, 8, 2); const y = y0 - 5.5 * q; p.f(`M-40 ${y - 1}A40 40 0 0 1 40 ${y - 1}Z`, cs[3]); p.t(`M-35 ${y - 4}A35.4 35.4 0 0 1 35 ${y - 4}Z`, "#ffffff", 1.6); p.tx("CÉU", 0, y - 9, 16, "#ffffff");
  } },
  pegadas: { nome: "Pegadas", fam: "chao", w: 210, h: 66, m: 1.8, cores: [1, 4], temas: "*", chao: true, liso: true, pinta(p, [a, b]) {
    for (let i = 0; i < 6; i++) pe(p, -88 + i * 35, i % 2 ? 16 : -14, 90 + (i % 2 ? 6 : -6), 0.92, i % 2 ? b : a);
  } },
  patas: { nome: "Pegadas de dinossauro", fam: "chao", w: 220, h: 84, m: 2.2, cores: [0, 2], temas: "selva vulcao natural colorido menta uva", chao: true, liso: true, pinta(p, [a, b]) {
    for (let i = 0; i < 5; i++) p.em(-88 + i * 44, i % 2 ? 19 : -19, 90 + (i % 2 ? 8 : -8), 0.9, () => { const cor = i % 2 ? b : a; p.v(M([[-11, 4], [-6, 14], [6, 14], [11, 4], [7, -5], [-7, -5]]), cor, { s: 0.5 }); for (const [x, y, r] of [[-11, -8, -28], [0, -13, 0], [11, -8, 28]]) p.em(x, y, r, 1, () => { p.v(E(0, 0, 4.8, 9), cor, { s: 0.5 }); p.f(P([[-2.6, -8], [2.6, -8], [0, -15]], 0.8), p.tom(cor, -0.35)); }); });
  } },
  trilha: { nome: "Trilha de bolinhas", fam: "chao", w: 230, h: 82, m: 3, cores: [0, 1, 4, 2, 3], temas: "*", chao: true, liso: true, pinta(p, cs) {
    for (let i = 0; i < 9; i++) { const x = -102 + i * 25.5, y = Math.sin(i * 0.98) * 26; p.f(E(x, y, 12), cs[i % 5]); p.t(E(x, y, 8.8), "#ffffff", 1.5); p.f(E(x, y, 3), "#ffffff"); }
  } },
  setachao: { nome: "Seta de chão", fam: "chao", w: 130, h: 66, m: 0.9, cores: [1, "#ffffff"], temas: "*", chao: true, liso: true, pinta(p, [a, b]) {
    p.f(seta(128, 62, 0.52), a); p.t(seta(114, 50, 0.46), b, 2.6);
  } },
  setacurva: { nome: "Seta curva de chão", fam: "chao", w: 104, h: 104, m: 1, cores: [4, "#ffffff"], temas: "*", chao: true, liso: true, pinta(p, [a, b]) {
    p.f("M-44 50V14C-44 -20 -24 -34 6 -34H12V-50L50 -21L12 8V-8H6C-10 -8 -18 -2 -18 14V50Z", a); p.t("M-31 42V14C-31 -12 -16 -21 6 -21H26", b, 3, [7, 7]);
  } },
  alvochao: { nome: "Alvo do pulo", fam: "chao", w: 104, h: 104, m: 1.2, cores: [1, "#ffffff", 0, 4], temas: "*", chao: true, liso: true, pinta(p, [a, b, c, d]) {
    p.f(E(0, 0, 51), a); p.f(E(0, 0, 40), b); p.f(E(0, 0, 30), c); p.f(E(0, 0, 19), b); p.par((s) => pe(p, 6.4 * s * s, 1, 8, 0.5, d)); p.tx("PULE!", 0, -31.6, 8, b); p.tx("PULE!", 0, 37.6, 8, b); for (let i = 0; i < 16; i++) if (i % 4 !== 1 || i % 8 === 1) { const q = (i / 16) * PI * 2; if (Math.abs(Math.sin(q)) < 0.9) p.f(E(Math.cos(q) * 45.4, Math.sin(q) * 45.4, 2), b); }
  } },
  pista: { nome: "Pista reta", fam: "chao", w: 210, h: 66, m: 2, cores: ["#4b4a63", "#ffd34d", "#ffffff"], temas: "*", chao: true, liso: true, pinta(p, [a, b, c]) {
    p.f(R(-105, -32, 210, 64, 0), a); p.f(R(-105, -30, 210, 3.4, 0), c); p.f(R(-105, 26.6, 210, 3.4, 0), c); for (let x = -98; x < 100; x += 30) p.f(R(x, -2.2, 17, 4.4, 1), b);
  } },
  pistacurva: { nome: "Pista em curva", fam: "chao", w: 104, h: 104, m: 1, cores: ["#4b4a63", "#ffd34d", "#ffffff"], temas: "*", chao: true, liso: true, pinta(p, [a, b, c]) {
    // casa com a pista reta: a mesma largura de rua (64 de 210) quando as duas têm m = largura no mesmo passo
    p.f("M-52 -46A98 98 0 0 1 46 52H-18A34 34 0 0 0 -52 18Z", a); p.t("M-52 -42.4A94.4 94.4 0 0 1 42.4 52M-52 14.4A37.6 37.6 0 0 1 -14.4 52", c, 3.4); p.t("M-52 -14A66 66 0 0 1 14 52", b, 4.2, [15, 12]);
  } },
  largada: { nome: "Largada xadrez", fam: "chao", w: 180, h: 62, m: 1.8, cores: ["#ffffff", "#2b2640", 1], temas: "*", chao: true, liso: true, pinta(p, [a, b, c]) {
    p.f(R(-90, -30, 180, 60, 4), a); const q = 12; for (let i = 0; i < 15; i++) for (const y of [-30, -18]) if ((i + (y === -18 ? 1 : 0)) % 2 === 0) p.f(R(-90 + i * q, y, q, q, 0), b); for (let i = 0; i < 15; i++) if (i % 2) p.f(R(-90 + i * q, 18, q, 12, 0), b); p.f(R(-90, -6, 180, 24, 0), c); p.tx("LARGADA", 0, 12.6, 18, a, { l: 160 });
  } },
  espera: { nome: "Círculo de espera", fam: "chao", w: 104, h: 104, m: 0.6, cores: [2, "#ffffff", 4], temas: "*", chao: true, liso: true, pinta(p, [a, b, c]) {
    p.f(E(0, 0, 51), a); p.t(E(0, 0, 45), b, 2.6); p.par((s) => p.em(0, 0, 0, 1, () => { void s; p.f(M([[4, -20], [11, -24], [18, -18], [17, -4], [15, 4], [7, 4], [5, -6]]), b); p.f(M([[7, 8], [14.6, 8], [15, 15], [11, 19], [7, 15]]), b); })); p.tx("ESPERE", 0, -29, 10.4, sobre(a), { l: 50 }); p.tx("AQUI", 0, 37.4, 10.4, sobre(a), { l: 40 });
  } },
  pedras: { nome: "Pule nas pedras", fam: "chao", w: 230, h: 86, m: 2.8, cores: [2, 0, 4, 1, 3], temas: "*", chao: true, liso: true, pinta(p, cs) {
    [[-92, 12, 19, 0], [-50, -16, 21, 1], [-6, 14, 20, 2], [40, -14, 22, 3], [90, 10, 21, 4]].forEach(([x, y, r, i]) => { const d = M(Array.from({ length: 7 }, (_, k) => { const q = (k / 7) * PI * 2 + i, t = r * (1.08 + ((k * 5 + i * 3) % 4) * 0.05); return [x + Math.cos(q) * t, y + Math.sin(q) * t * 0.92]; })); p.v(d, cs[i], { s: 0.9 }); p.tx(String(i + 1), x, y + 8, 22, "#ffffff"); });
  } },
  caracol: { nome: "Caracol de pular", fam: "chao", w: 112, h: 112, m: 2.2, cores: [0, 4, 1, 2, 3], temas: "*", chao: true, liso: true, pinta(p, cs) {
    // a espiral de casas, de fora para dentro: cada volta entra uma largura de casa
    const L = 14.6, r = (t) => 55 - (L * t) / (2 * PI), fim = PI * 4.3; let t = 0, n = 0; while (t < fim - 0.3) { let t1 = Math.min(fim, t + 16.4 / (r(t) - L / 2)); if (fim - t1 < 0.42) t1 = fim; const pt = []; for (let k = 0; k <= 10; k++) { const q = t + ((t1 - t) * k) / 10; pt.push([Math.cos(q) * r(q), Math.sin(q) * r(q)]); } for (let k = 10; k >= 0; k--) { const q = t + ((t1 - t) * k) / 10; pt.push([Math.cos(q) * (r(q) - L), Math.sin(q) * (r(q) - L)]); } p.f(P(pt), cs[n % 5]); p.t(P(pt), "#ffffff", 1.5); const m = (t + t1) / 2, rm = r(m) - L / 2; n++; p.tx(String(n), Math.cos(m) * rm, Math.sin(m) * rm + 3.2, 8.8, sobre(cs[(n - 1) % 5])); t = t1; } p.f(E(0, 0, 10), cs[2]); p.t(E(0, 0, 9.2), "#ffffff", 1.5); p.f(S(0, 0.6, 6.4, 5, 0.48, 0, 1), sobre(cs[2]));
  } },
  ondachao: { nome: "Poça d'água", fam: "chao", w: 150, h: 92, m: 1.6, cores: ["#6fcbee", "#ffffff"], temas: "mar praia natural menta macaron selva colorido", chao: true, liso: true, pinta(p, [a, b]) {
    p.f(M([[-70, -4], [-52, -32], [-18, -28], [4, -44], [40, -34], [70, -20], [70, 12], [44, 20], [24, 42], [-14, 34], [-44, 40], [-68, 20]]), a); p.f(M([[-54, -2], [-40, -20], [-14, -18], [6, -30], [36, -22], [54, -10], [52, 6], [34, 10], [16, 28], [-12, 22], [-36, 26], [-52, 14]]), p.tom(a, 0.35)); for (const [x, y, l] of [[-28, -4, 14], [10, -14, 18], [20, 8, 14], [-14, 12, 12]]) p.t(`M${x} ${y}q${l / 4} -4 ${l / 2} 0t${l / 2} 0`, b, 2.4);
  } },
};
