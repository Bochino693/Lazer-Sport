/* ======================================================================
   O PINCEL do Arquiteto 3D: a caixa de tintas dos papéis de parede e do
   piso. Um canvas medido em metros, as cores do tema e as ferramentas que
   dão volume: degradê, sombra de recorte, esfera e cilindro.

   `roda` desenha de novo, do outro lado, o que passa da beira: é o que faz
   um módulo emendar com o seguinte.
   ====================================================================== */
import { TEMAS } from "./casa.js";
import { coresDoMundo } from "./mundo.js";

const PI = Math.PI, VOLTA = PI * 2;
export const partes = (h) => { const n = parseInt(h.slice(1), 16); return [n >> 16, (n >> 8) & 255, n & 255]; };
export const mistura = (a, b, t) => { const x = partes(a), y = partes(b); return "#" + x.map((v, i) => Math.round(v + (y[i] - v) * t).toString(16).padStart(2, "0")).join(""); };
export const claro = (c, f) => mistura(c, "#ffffff", f), escuro = (c, f) => mistura(c, "#0a0a14", f);
/** A claridade de uma cor, de 0 (preto) a 1 (branco). */
export const claridade = (c) => { const [r, v, b] = partes(c); return (0.299 * r + 0.587 * v + 0.114 * b) / 255; };
/** O sorteio de sempre, que também sabe voltar atrás (`estado`): a cópia da beira tem que sair igual. */
export function sorte(semente) { let s = semente >>> 0 || 7; const r = () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); r.estado = (v) => { if (v !== undefined) s = v; return s; }; return r; }
/** As tintas de um tema: `v` são as vivas (das formas), mais o claro e o escuro dele. */
export function tintasDe(tema) {
  const t = TEMAS[tema] || TEMAS.selva, k = t.casa, c = coresDoMundo(k), viva = (x) => { const q = partes(x); return Math.max(...q) - Math.min(...q) > 70; }; let v = k.forma; if (!v) { v = [...new Set([...k.pisos, ...k.espuma, k.toboga, k.roda, t.cor])].filter(viva); for (let i = 0; v.length < 5; i++) v.push(v[i]); }
  return { v, claro: c.claro, escuro: c.escuro, cor: t.cor };
}
export const celular = () => typeof matchMedia !== "undefined" && matchMedia("(max-width: 800px)").matches;

/* ---------------------------------------------------------------- o pincel: um canvas medido em metros */
export function pincel(L, A, maximo, r, kMax = 260) {
  const k = Math.min(kMax, maximo / L, maximo / A), c = document.createElement("canvas"); c.width = Math.max(8, Math.round(L * k)); c.height = Math.max(8, Math.round(A * k));
  const g = c.getContext("2d"); g.scale(c.width / L, c.height / A); g.lineJoin = g.lineCap = "round";
  const caminho = (pts, fecha) => { g.beginPath(); pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); if (fecha) g.closePath(); };
  const p = {
    c, g, L, A, k,
    /** Desenha de novo o que passa da beira, do outro lado: é o que faz o módulo emendar. */
    roda(x, meia, f) { const e = r.estado(); for (const d of [-L, 0, L]) if (x + d + meia > 0 && x + d - meia < L) { r.estado(e); g.save(); g.translate(x + d, 0); f(g); g.restore(); } },
    cheio(cor) { g.fillStyle = cor; g.fillRect(0, 0, L, A); },
    descendo(...cores) { const l = g.createLinearGradient(0, 0, 0, A); cores.forEach((c2, i) => l.addColorStop(i / (cores.length - 1), c2)); g.fillStyle = l; g.fillRect(0, 0, L, A); },
    ret(x, y, l, a, cor, r = 0) { g.fillStyle = cor; if (!r) g.fillRect(x, y, l, a); else { g.beginPath(); g.roundRect(x, y, l, a, r); g.fill(); } },
    bola(x, y, r, cor, op = 1) { g.globalAlpha = op; g.fillStyle = cor; g.beginPath(); g.arc(x, y, r, 0, VOLTA); g.fill(); g.globalAlpha = 1; },
    aro(x, y, r, cor, e, op = 1, de = 0, ate = VOLTA) { g.globalAlpha = op; g.strokeStyle = cor; g.lineWidth = e; g.beginPath(); g.arc(x, y, r, de, ate); g.stroke(); g.globalAlpha = 1; },
    forma(pts, cor, traco = null, e = 0.02) { caminho(pts, true); g.fillStyle = cor; g.fill(); if (traco) { g.strokeStyle = traco; g.lineWidth = e; g.stroke(); } },
    fio(pts, cor, e, fecha = false) { caminho(pts, fecha); g.strokeStyle = cor; g.lineWidth = e; g.stroke(); },
    /** Uma faixa de cor de baixo até a curva y(x): colinas, ondas. A curva tem que fechar em L. */
    ate(y, cor, traco = null, e = 0.02) { g.beginPath(); g.moveTo(-0.1, A + 0.1); for (let x = -0.1; x <= L + 0.1; x += 0.05) g.lineTo(x, y(x)); g.lineTo(L + 0.1, A + 0.1); g.closePath(); g.fillStyle = cor; g.fill(); if (traco) { g.beginPath(); for (let x = -0.1; x <= L + 0.1; x += 0.05) g[x < 0 ? "moveTo" : "lineTo"](x, y(x)); g.strokeStyle = traco; g.lineWidth = e; g.stroke(); } },
    /** Curva que fecha no módulo: soma de senos com voltas inteiras. */
    curva: (base, amp, n, fase) => (x) => base + amp * (Math.sin((x / L) * VOLTA * n + fase) + 0.45 * Math.sin((x / L) * VOLTA * (n + 1) + fase * 2.3)),
    arco(x, y, l, a, cor) { g.fillStyle = cor; g.beginPath(); g.moveTo(x - l / 2, y); g.lineTo(x - l / 2, y - a + l / 2); g.arc(x, y - a + l / 2, l / 2, PI, 0); g.lineTo(x + l / 2, y); g.closePath(); g.fill(); },
    listras(x, y, l, a, c1, c2, passo, incl = 0) { g.save(); g.beginPath(); g.rect(x, y, l, a); g.clip(); g.fillStyle = c1; g.fillRect(x, y, l, a); g.fillStyle = c2; const d = a * incl; for (let q = x - Math.abs(d) - passo * 2; q < x + l + Math.abs(d); q += passo * 2) { g.beginPath(); g.moveTo(q, y + a); g.lineTo(q + passo, y + a); g.lineTo(q + passo + d, y); g.lineTo(q + d, y); g.fill(); } g.restore(); },
    xadrez(x, y, n, m, t, c1, c2) { for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) { g.fillStyle = (i + j) % 2 ? c1 : c2; g.fillRect(x + i * t, y + j * t, t + 0.002, t + 0.002); } },
    /** Brilho macio de luz. */
    clarao(x, y, r, cor, op) { const q = g.createRadialGradient(x, y, 0, x, y, r), [a, b, c3] = partes(cor); q.addColorStop(0, `rgba(${a},${b},${c3},${op})`); q.addColorStop(1, `rgba(${a},${b},${c3},0)`); g.fillStyle = q; g.fillRect(x - r, y - r, r * 2, r * 2); },
    estrela(x, y, r, cor, pontas = 4, dentro = 0.32) { const q = []; for (let i = 0; i < pontas * 2; i++) { const a = (i * PI) / pontas - PI / 2, s = i % 2 ? r * dentro : r; q.push([x + Math.cos(a) * s, y + Math.sin(a) * s]); } p.forma(q, cor); },
    nuvem(x, y, t, cor, sombra = null) { const b = [[-0.95, 0.02, 0.3], [-0.5, -0.2, 0.42], [0.08, -0.36, 0.52], [0.6, -0.14, 0.4], [1, 0.03, 0.28]]; for (const [c4, dy] of sombra ? [[sombra, 0.09], [cor, 0]] : [[cor, 0]]) { g.fillStyle = c4; g.beginPath(); for (const [i, j, r] of b) { g.moveTo(x + (i + r) * t, y + (j + dy) * t); g.arc(x + i * t, y + (j + dy) * t, r * t, 0, VOLTA); } g.roundRect(x - 1.2 * t, y + (dy - 0.06) * t, 2.45 * t, 0.36 * t, 0.18 * t); g.fill(); } },
  };
  // o volume: degradê de cima a baixo, de lado e redondo; a sombra de recorte; a esfera e o cilindro
  const paradas = (l, cs) => { cs.forEach((q, i) => l.addColorStop(i / (cs.length - 1), q)); return l; };
  Object.assign(p, {
    dg: (y0, y1, ...cs) => paradas(g.createLinearGradient(0, y0, 0, y1), cs), dx: (x0, x1, ...cs) => paradas(g.createLinearGradient(x0, 0, x1, 0), cs), raio: (x, y, q, ...cs) => paradas(g.createRadialGradient(x, y, 0, x, y, q), cs),
    /** O que `f` pintar projeta uma sombra macia no que está atrás. */
    sombra(f, { b = 0.16, x = 0, y = 0.05, op = 0.38, cor = "12,10,36" } = {}) { g.save(); g.shadowColor = `rgba(${cor},${op})`; g.shadowBlur = b * k; g.shadowOffsetX = x * k; g.shadowOffsetY = y * k; f(g); g.restore(); },
    esfera(x, y, q, cor, brilho = 1) { const l = g.createRadialGradient(x - q * 0.35, y - q * 0.42, q * 0.04, x, y, q * 1.04); l.addColorStop(0, claro(cor, 0.5)); l.addColorStop(0.45, cor); l.addColorStop(1, escuro(cor, 0.34)); p.bola(x, y, q, l); if (brilho) { g.save(); g.translate(x - q * 0.36, y - q * 0.45); g.rotate(-0.7); g.fillStyle = `rgba(255,255,255,${0.55 * brilho})`; g.beginPath(); g.ellipse(0, 0, q * 0.24, q * 0.12, 0, 0, VOLTA); g.fill(); g.restore(); } },
    /** Um retângulo com volume de cilindro (deitado: `d` = 1). */
    tubo(x, y, l, a, cor, d = 0, q = 0) { const cs = [escuro(cor, 0.3), claro(cor, 0.12), claro(cor, 0.42), cor, escuro(cor, 0.42)]; p.ret(x, y, l, a, d ? p.dg(y, y + a, ...cs) : p.dx(x, x + l, ...cs), q); },
    /** Uma camada até o chão, da curva y(x) para baixo, com a sombra dela no que está atrás. */
    camada(y, topo, c0, c1, op = 0.3, b = 0.2) { p.sombra(() => p.ate(y, p.dg(topo, A, c0, c1)), { y: -0.03, b, op }); },
    /** Uma forma lisa que passa pelos pontos (fechada). */
    macia(pts, cor) { const n = pts.length; g.beginPath(); for (let i = 0; i <= n; i++) { const a = pts[i % n], b = pts[(i + 1) % n], m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]; if (i) g.quadraticCurveTo(a[0], a[1], m[0], m[1]); else g.moveTo(m[0], m[1]); } g.closePath(); g.fillStyle = cor; g.fill(); },
    curvo(pts, cor, e) { g.beginPath(); pts.forEach((a, i) => { if (!i) return g.moveTo(...a); const b = pts[i + 1]; if (b) g.quadraticCurveTo(a[0], a[1], (a[0] + b[0]) / 2, (a[1] + b[1]) / 2); else g.lineTo(...a); }); g.strokeStyle = cor; g.lineWidth = e; g.stroke(); },
    gira(x, y, a, f, e = 1) { g.save(); g.translate(x, y); g.rotate(a); g.scale(e, Math.abs(e)); f(g); g.restore(); },
  });
  return p;
}
/** `n` lugares espalhados no comprimento do módulo, sem um em cima do outro. */
export const espalhar = (L, n, r, solto = 0.5) => Array.from({ length: n }, (_, i) => ((i + 0.5 + (r() - 0.5) * solto) * L) / n);

