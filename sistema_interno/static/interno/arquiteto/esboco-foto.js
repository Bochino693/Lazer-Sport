/* ======================================================================
   A FOTO DO ESBOÇO, sem inteligência artificial: acha a grade pelos riscos
   que se repetem e a cor de cada quadrado. O que a cor quer dizer é um
   palpite que a pessoa confere na tela; o nome escrito na casa só a
   inteligência artificial (ia.ler_esboco) ou a pessoa põem.

     acharGrade(img)            { x0, z0, x1, z1, nx, nz, certeza } em pixels, ou null
     lerCores(img, grade)       { cores: [{ rgb, casas, chave }], mapa: [cor de cada casa] }

   `img`: { data (RGBA), w, h }, o que sai de um canvas. Só conta: roda no node.
   ====================================================================== */
import { LEGENDA, TAMANHO, novoEsboco } from "./esboco.js";

/** Quanto cada coluna (ou fileira) de pixels parece um risco que corre a imagem: a diferença para o vizinho, contada só até 60. */
function riscos({ data, w, h }, deitado) {
  const L = deitado ? h : w, C = deitado ? w : h, s = new Float64Array(L); for (let a = 1; a < L; a++) { let t = 0; for (let b = 0; b < C; b += 2) { const p = (deitado ? a * w + b : b * w + a) * 4, q = p - (deitado ? w : 1) * 4, v = Math.abs(data[p] - data[q]) + Math.abs(data[p + 1] - data[q + 1]) + Math.abs(data[p + 2] - data[q + 2]); if (v > 14) t += Math.min(60, v); } s[a] = t / (C / 2); }
  // só o que passa do chiado em volta conta: na foto de papel todo pixel é um pouco diferente do vizinho
  const limpo = new Float64Array(L); for (let a = 0; a < L; a++) { const j = Array.from(s.subarray(Math.max(0, a - 7), a + 8)).sort((x, y) => x - y); limpo[a] = Math.max(0, s[a] - j[j.length >> 1]); } return limpo;
}
/** As sequências de riscos com o mesmo passo, das que mais pesam para as que menos: [{ l: [pixels], passo, forca, fraco }]. */
function escadas(s, minimo) {
  const L = s.length, picos = []; for (let a = 2; a < L - 2; a++) if (s[a] >= s[a - 1] && s[a] > s[a + 1] && s[a] >= s[a - 2] && s[a] >= s[a + 2] && s[a] > 1.2) picos.push(a); const forte = picos.sort((a, b) => s[b] - s[a]).slice(0, 90).sort((a, b) => a - b), perto = (x) => { let m = -1; for (const p of forte) if (Math.abs(p - x) <= 3 && (m < 0 || Math.abs(p - x) < Math.abs(m - x))) m = p; return m; }, f = (p) => Math.max(s[p], s[p - 1], s[p + 1]), saida = [];
  for (let i = 0; i < forte.length; i++) for (let j = i + 1; j < forte.length; j++) {
    const passo0 = forte[j] - forte[i]; if (passo0 < minimo) continue; if (passo0 * 2 > L) break; let passo = passo0; const l = [forte[i], forte[j]]; for (;;) { const p = perto(l.at(-1) + passo); if (p < 0) break; l.push(p); passo = (p - l[0]) / (l.length - 1); } const meio = l.map(f).sort((a, b) => a - b)[l.length >> 1];
    // o risco da ponta que é bem mais fraco que os outros não é da grade: é um texto ou uma caixa que caiu no mesmo passo
    while (l.length > 3 && f(l[0]) < meio * 0.5) l.shift(); while (l.length > 3 && f(l.at(-1)) < meio * 0.5) l.pop(); const n = l.length - 1; if (n < TAMANHO.min || n > 40) continue;
    const v = l.map(f), media = v.reduce((a, b) => a + b, 0) / v.length, fraco = Math.min(...v); saida.push({ l, passo: (l.at(-1) - l[0]) / n, fraco, forca: (media * 0.5 + fraco) * Math.sqrt(n) * ((l.at(-1) - l[0]) / L) });
  }
  const unicas = []; for (const e of saida.sort((a, b) => b.forca - a.forca)) { if (!unicas.some((q) => Math.abs(q.passo - e.passo) < 1.5 && Math.abs(q.l[0] - e.l[0]) < 4)) unicas.push(e); if (unicas.length > 24) break; } return unicas;
}
export function acharGrade(img) {
  const minimo = Math.max(9, Math.min(img.w, img.h) / 45), xs = escadas(riscos(img, false), minimo), zs = escadas(riscos(img, true), minimo); let m = null;
  // o quadrado do módulo é quadrado: a dupla de passos parecidos ganha da que só pesa mais
  for (const a of xs) for (const b of zs) { const r = Math.abs(Math.log(a.passo / b.passo)), f = Math.sqrt(a.forca * b.forca) * Math.exp(-r * 7); if (!m || f > m.f) m = { f, a, b, r }; } if (!m) return null;
  // a fileira de fora em que os riscos do outro lado não aparecem (os botões em cima da planta) sai
  const X = m.a.l.slice(), Z = m.b.l.slice(), { data, w } = img, cruza = (l, de, ate, deitado) => l.slice(1, -1).reduce((s, p) => { let t = 0, n = 0; for (let q = Math.round(de + (ate - de) * 0.08); q < ate - (ate - de) * 0.08; q += 1) { let v = 0; for (const e of [-1, 0, 1]) { const u = (deitado ? (p + e) * w + q : q * w + p + e) * 4, k = u - (deitado ? w : 1) * 4; v = Math.max(v, Math.abs(data[u] - data[k]) + Math.abs(data[u + 1] - data[k + 1]) + Math.abs(data[u + 2] - data[k + 2])); } if (v > 10) t++; n++; } return s + t / Math.max(1, n); }, 0) / Math.max(1, l.length - 2);
  for (const [l, o, deitado] of [[Z, X, false], [X, Z, true]]) { const v = l.slice(1).map((p, i) => cruza(o, l[i], p, deitado)), meio = v.slice().sort((a, b) => a - b)[v.length >> 1]; if (meio < 0.3) continue; while (l.length > 3 && v[0] < meio * 0.45) { l.shift(); v.shift(); } while (l.length > 3 && v.at(-1) < meio * 0.45) { l.pop(); v.pop(); } }
  const certeza = Math.max(0, Math.min(1, Math.min(1, Math.min(m.a.fraco, m.b.fraco) / 5) * (1 - Math.min(1, m.r * 2)) * Math.min(1, ((X.length - 1) * (Z.length - 1)) / 9))); return { x0: X[0], x1: X.at(-1), z0: Z[0], z1: Z.at(-1), nx: X.length - 1, nz: Z.length - 1, certeza: Math.round(certeza * 100) / 100 };
}

const longe = (a, b) => { const m = (a[0] + b[0]) / 2, [r, g, z] = [a[0] - b[0], a[1] - b[1], a[2] - b[2]]; return Math.sqrt((2 + m / 256) * r * r + 4 * g * g + (2 + (255 - m) / 256) * z * z); };
/** A cor que mais aparece em cima e embaixo do quadrado: o nome escrito costuma ir de lado a lado, no meio. */
function corDaCasa({ data, w, h }, x0, z0, x1, z1) {
  const conta = new Map(), lx = x1 - x0, lz = z1 - z0; for (let i = 0; i < 26; i++) for (let k = 0; k < 26; k++) { const u = (i + 0.5) / 26, v = ((k % 13) + 0.5) / 26 * 0.28 + 0.045, y = k < 13 ? v : 1 - v; if (u < 0.07 || u > 0.93) continue; const x = Math.min(w - 1, Math.max(0, Math.round(x0 + u * lx))), z = Math.min(h - 1, Math.max(0, Math.round(z0 + y * lz))), p = (z * w + x) * 4, c = [data[p], data[p + 1], data[p + 2]], q = c.map((n) => n >> 4).join(), g = conta.get(q) || { n: 0, s: [0, 0, 0] }; g.n++; for (let j = 0; j < 3; j++) g.s[j] += c[j]; conta.set(q, g); }
  // tons vizinhos somam: a foto de papel nunca tem uma cor só
  const l = [...conta.values()].map((g) => ({ n: g.n, c: g.s.map((v) => v / g.n) })); let m = l[0], nota = -1; for (const a of l) { const t = l.reduce((s, b) => s + (longe(a.c, b.c) < 40 ? b.n : 0), 0); if (t > nota) { nota = t; m = a; } } return m.c;
}
/** O que cada cor costuma querer dizer numa planta de parque. */
function palpite([r, g, b]) {
  const max = Math.max(r, g, b), min = Math.min(r, g, b), claro = (max + min) / 510, viva = max - min, tom = viva < 1 ? 0 : max === r ? ((g - b) / viva + 6) % 6 : max === g ? (b - r) / viva + 2 : (r - g) / viva + 4, grau = tom * 60;
  if (max < 70) return "entrada"; if (min > 243) return ""; if (viva < 34) return claro > 0.6 ? "-" : "escalada"; if (grau < 14 || grau >= 340) return "fosso"; if (grau < 32) return claro > 0.62 ? "fosso" : "basquete"; if (grau < 52) return viva < 60 ? "-" : "basquete"; if (grau < 72) return "-"; if (grau < 165) return "camas"; if (grau < 255) return "fosso"; if (grau < 320) return "ninja"; return "fosso";
}
export function lerCores(img, { x0, z0, x1, z1, nx, nz }) {
  const lx = (x1 - x0) / nx, lz = (z1 - z0) / nz, casas = []; for (let z = 0; z < nz; z++) for (let x = 0; x < nx; x++) casas.push(corDaCasa(img, x0 + x * lx, z0 + z * lz, x0 + (x + 1) * lx, z0 + (z + 1) * lz));
  const grupos = []; casas.forEach((c, i) => { let g = null, d = 46; for (const q of grupos) { const n = longe(c, q.rgb); if (n < d) { d = n; g = q; } } if (!g) grupos.push((g = { rgb: c.slice(), l: [] })); g.l.push(i); g.rgb = g.rgb.map((v, j) => v + (c[j] - v) / g.l.length); });
  grupos.sort((a, b) => b.l.length - a.l.length); const mapa = new Array(casas.length).fill(0); grupos.forEach((g, n) => { for (const i of g.l) mapa[i] = n; }); return { cores: grupos.map((g) => ({ rgb: g.rgb.map(Math.round), casas: g.l.length, chave: palpite(g.rgb) })), mapa };
}
/** O esboço com o que cada cor quer dizer (`chaves`: a chave da legenda de cada cor, na ordem de `cores`). */
export function esbocoDasCores(lido, chaves, nx, nz) { const e = novoEsboco(nx, nz), vale = new Set(LEGENDA.map((l) => l.k)); lido.mapa.forEach((c, i) => { const k = chaves[c]; e.casas[i] = vale.has(k) ? k : "-"; }); return e; }
