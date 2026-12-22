/* ======================================================================
   A PENA dos adesivos: as ferramentas de desenho das artes (adesivos-artes*.js).
   Cada arte é desenhada numa caixa de W x H, com o (0, 0) no meio e o y
   para baixo. As formas são caminhos de SVG em texto, e `v` já dá o volume
   de sempre: a sombra de um lado, a luz do outro e um degradê leve. É isso
   que deixa a coleção inteira com a mesma mão.

   A tela só é criada quando alguém pede um desenho: o módulo pode ser lido
   no Worker.
   ====================================================================== */
import { mistura, claridade } from "./pincel.js";

const PI = Math.PI, VOLTA = PI * 2, f1 = (v) => Math.round(v * 100) / 100;
export const TINTA = "#2b2140";
/** A fonte dos letreiros (a mesma do site). Sem ela ainda carregada, vai a do sistema e a textura é refeita depois. */
export const LETRA = "Poppins, Nunito, 'Trebuchet MS', system-ui, sans-serif";

/** A cor da letra que se lê por cima de `c`. */
export const sobre = (c) => (claridade(c) > 0.68 ? TINTA : "#ffffff");

/* ------------------------------------------------ os caminhos (texto de SVG) */
/** Uma elipse, girada `r` graus. */
export const E = (x, y, a, b = a, r = 0) => { const c = Math.cos((r * PI) / 180) * a, s = Math.sin((r * PI) / 180) * a; return `M${f1(x - c)} ${f1(y - s)}A${a} ${b} ${r} 1 0 ${f1(x + c)} ${f1(y + s)}A${a} ${b} ${r} 1 0 ${f1(x - c)} ${f1(y - s)}Z`; };
/** Um retângulo de canto redondo, com o canto de cima à esquerda em (x, y). */
export const R = (x, y, l, a, q = 0) => { q = Math.min(q, l / 2, a / 2); return `M${x + q} ${y}h${l - 2 * q}a${q} ${q} 0 0 1 ${q} ${q}v${a - 2 * q}a${q} ${q} 0 0 1 ${-q} ${q}h${-(l - 2 * q)}a${q} ${q} 0 0 1 ${-q} ${-q}v${-(a - 2 * q)}a${q} ${q} 0 0 1 ${q} ${-q}Z`; };
/** Um polígono de cantos arredondados por `q`. */
export function P(pts, q = 0) {
  if (!q) return "M" + pts.map((a) => `${f1(a[0])} ${f1(a[1])}`).join("L") + "Z";
  const n = pts.length, s = []; for (let i = 0; i < n; i++) { const a = pts[(i + n - 1) % n], b = pts[i], c = pts[(i + 1) % n], d1 = Math.hypot(a[0] - b[0], a[1] - b[1]) || 1, d2 = Math.hypot(c[0] - b[0], c[1] - b[1]) || 1, k1 = Math.min(q, d1 / 2) / d1, k2 = Math.min(q, d2 / 2) / d2; s.push(`${i ? "L" : "M"}${f1(b[0] + (a[0] - b[0]) * k1)} ${f1(b[1] + (a[1] - b[1]) * k1)}Q${f1(b[0])} ${f1(b[1])} ${f1(b[0] + (c[0] - b[0]) * k2)} ${f1(b[1] + (c[1] - b[1]) * k2)}`); }
  return s.join("") + "Z";
}
/** Uma estrela de `n` pontas. */
export const S = (x, y, r, n = 5, k = 0.45, giro = 0, q = 0) => P(Array.from({ length: n * 2 }, (_, i) => { const a = (i * PI) / n - PI / 2 + (giro * PI) / 180, t = i % 2 ? r * k : r; return [x + Math.cos(a) * t, y + Math.sin(a) * t]; }), q);
/** Uma forma lisa que passa perto dos pontos (fechada). */
export const M = (pts) => { const n = pts.length, m = (i) => [(pts[i % n][0] + pts[(i + 1) % n][0]) / 2, (pts[i % n][1] + pts[(i + 1) % n][1]) / 2], a = m(n - 1); return `M${f1(a[0])} ${f1(a[1])}` + pts.map((q, i) => { const b = m(i); return `Q${f1(q[0])} ${f1(q[1])} ${f1(b[0])} ${f1(b[1])}`; }).join("") + "Z"; };
/** Um contorno de gomos (juba, nuvem de flor, babado): `n` gomos numa roda de raio `r`, num risco só. */
export const G = (x, y, r, n, gomo, giro = 0, achata = 1) => { const m = PI / n, d = r * Math.cos(m) + Math.sqrt(Math.max(0.01, gomo * gomo - (r * Math.sin(m)) ** 2)), grande = r > d * Math.cos(m) ? 1 : 0, em = (i) => { const a = ((i + 0.5) / n) * VOLTA + (giro * PI) / 180; return `${f1(x + Math.cos(a) * d)} ${f1(y + Math.sin(a) * d * achata)}`; }; let s = `M${em(-1)}`; for (let i = 0; i < n; i++) s += `A${gomo} ${f1(gomo * achata)} 0 ${grande} 1 ${em(i)}`; return s + "Z"; };
/** Um coração. */
export const C = (x, y, t) => `M${x} ${f1(y + t * 0.9)}C${f1(x - t * 0.35)} ${f1(y + t * 0.55)} ${f1(x - t)} ${f1(y + t * 0.2)} ${f1(x - t)} ${f1(y - t * 0.32)}C${f1(x - t)} ${f1(y - t * 0.8)} ${f1(x - t * 0.62)} ${f1(y - t)} ${f1(x - t * 0.42)} ${f1(y - t)}C${f1(x - t * 0.18)} ${f1(y - t)} ${x} ${f1(y - t * 0.8)} ${x} ${f1(y - t * 0.55)}C${x} ${f1(y - t * 0.8)} ${f1(x + t * 0.18)} ${f1(y - t)} ${f1(x + t * 0.42)} ${f1(y - t)}C${f1(x + t * 0.62)} ${f1(y - t)} ${f1(x + t)} ${f1(y - t * 0.8)} ${f1(x + t)} ${f1(y - t * 0.32)}C${f1(x + t)} ${f1(y + t * 0.2)} ${f1(x + t * 0.35)} ${f1(y + t * 0.55)} ${x} ${f1(y + t * 0.9)}Z`;
/** Uma nuvem de base reta, com `l` de largura e o meio da base em (x, y). */
export const N = (x, y, l) => { const k = l / 100; return `M${f1(x - 38 * k)} ${y}A${f1(17 * k)} ${f1(17 * k)} 0 0 1 ${f1(x - 37 * k)} ${f1(y - 34 * k)}A${f1(20 * k)} ${f1(20 * k)} 0 0 1 ${f1(x - 6 * k)} ${f1(y - 50 * k)}A${f1(25 * k)} ${f1(25 * k)} 0 0 1 ${f1(x + 30 * k)} ${f1(y - 37 * k)}A${f1(18.6 * k)} ${f1(18.6 * k)} 0 0 1 ${f1(x + 31.5 * k)} ${y}Z`; };

/* ------------------------------------------------ a pena */
/** `g`: o 2d já com o (0, 0) no meio e uma unidade = uma unidade da caixa. `op`: { claro, escuro, texto }. */
export function pena(g, W, H, op = {}) {
  const caminho = (d) => (typeof d === "string" ? new Path2D(d) : d), passo = Math.min(W, H) * 0.042, longe = Math.max(W, H) * 3;
  g.lineJoin = g.lineCap = "round";
  const p = {
    g, W, H, claro: op.claro || "#fff8ee", escuro: op.escuro || TINTA, tom: (c, t) => (t < 0 ? mistura(c, "#241344", -t) : mistura(c, "#ffffff", t)),
    /** Cor chapada. */
    f(d, cor, op2 = 1) { g.globalAlpha = op2; g.fillStyle = cor; g.fill(caminho(d)); g.globalAlpha = 1; return p; },
    /** Com volume: `s` = o tamanho da sombra (0 tira), `l` = a luz. */
    v(d, cor, { s = 1, l = 1, esc = 0.3, op: o2 = 1 } = {}) {
      const q = caminho(d); g.save(); g.globalAlpha = o2; g.fillStyle = cor; g.fill(q); g.clip(q);
      const fora = (dx, dy) => { const z = new Path2D(); z.rect(-longe, -longe, longe * 2, longe * 2); z.addPath(q, new DOMMatrix([1, 0, 0, 1, dx, dy])); return z; };
      if (s) { g.globalAlpha = esc * o2; g.fillStyle = mistura(cor, "#241344", 0.62); g.fill(fora(-passo * s, -passo * 1.15 * s), "evenodd"); }
      if (l) { g.globalAlpha = 0.34 * l * o2; g.fillStyle = "#ffffff"; g.fill(fora(passo * 0.5 * Math.max(0.6, s), passo * 0.62 * Math.max(0.6, s)), "evenodd"); }
      g.restore(); return p;
    },
    /** Um risco de ponta redonda. */
    t(d, cor, e = 3, tracejado = null) { g.strokeStyle = cor; g.lineWidth = e; if (tracejado) g.setLineDash(tracejado); g.stroke(caminho(d)); if (tracejado) g.setLineDash([]); return p; },
    /** Um risco grosso com volume (pernas, braços, tentáculos). */
    m(d, cor, e) { const q = caminho(d), risco = (c, l) => { g.strokeStyle = c; g.lineWidth = l; g.stroke(q); }; risco(cor, e); g.save(); g.globalAlpha = 0.24; g.translate(e * 0.16, e * 0.14); risco(mistura(cor, "#241344", 0.62), e * 0.62); g.restore(); risco(cor, e * 0.52); g.save(); g.globalAlpha = 0.3; g.translate(-e * 0.17, -e * 0.17); risco("#ffffff", e * 0.16); g.restore(); return p; },
    /** O que `f2` pintar fica preso dentro de `d`. */
    c(d, f2) { g.save(); g.clip(caminho(d)); f2(); g.restore(); return p; },
    /** Desenha e repete espelhado no x. */
    par(f2) { for (const s of [1, -1]) { g.save(); g.scale(s, 1); f2(s); g.restore(); } return p; },
    /** Desenha noutro lugar: girado (graus) e em escala. */
    em(x, y, r, e, f2) { g.save(); g.translate(x, y); if (r) g.rotate((r * PI) / 180); if (e !== 1) g.scale(e, Math.abs(e)); f2(); g.restore(); return p; },
    /** O lustre: um risquinho de luz. */
    b(x, y, a, b = a * 0.5, r = -35, o2 = 0.75) { return p.f(E(x, y, a, b, r), "#ffffff", o2); },
    /** Olho redondo e brilhante. */
    o(x, y, r = 5, { olha = [0, 0], cor = TINTA } = {}) { p.f(E(x, y, r * 0.92, r * 1.08), cor); p.f(E(x + r * 0.12, y + r * 0.42, r * 0.56, r * 0.5), mistura(cor, "#a48bff", 0.4), 0.8); p.f(E(x - r * 0.3 + olha[0], y - r * 0.4 + olha[1], r * 0.38), "#ffffff"); return p.f(E(x + r * 0.34 + olha[0], y + r * 0.34 + olha[1], r * 0.17), "#ffffff"); },
    /** Olhão de desenho, com o branco e a cor. */
    O(x, y, r, cor, olha = [0, 0]) { p.v(E(x, y, r), "#ffffff", { s: 0.6, esc: 0.22 }); p.f(E(x + olha[0], y + olha[1], r * 0.56), cor); p.f(E(x + olha[0], y + olha[1], r * 0.36), TINTA); p.f(E(x + olha[0] - r * 0.2, y + olha[1] - r * 0.22, r * 0.17), "#ffffff"); return p.f(E(x + olha[0] + r * 0.2, y + olha[1] + r * 0.2, r * 0.08), "#ffffff"); },
    /** A boca: "riso", "aberta", "gato" ou "o"; `l` = largura. */
    bo(x, y, l, jeito = "riso", cor = TINTA, e = 2) {
      if (jeito === "riso") return p.t(`M${x - l / 2} ${y}Q${x} ${y + l * 0.55} ${x + l / 2} ${y}`, cor, e);
      if (jeito === "gato") return p.t(`M${x - l / 2} ${y}Q${x - l / 4} ${y + l * 0.42} ${x} ${y}Q${x + l / 4} ${y + l * 0.42} ${x + l / 2} ${y}`, cor, e);
      if (jeito === "o") { p.f(E(x, y, l * 0.42, l * 0.52), "#7a1f3d"); return p.f(E(x, y + l * 0.24, l * 0.28, l * 0.2), "#ff7d8e"); }
      const d = `M${x - l / 2} ${y}Q${x} ${y + l * 0.14} ${x + l / 2} ${y}Q${x + l * 0.46} ${y + l * 0.66} ${x} ${y + l * 0.68}Q${x - l * 0.46} ${y + l * 0.66} ${x - l / 2} ${y}Z`; p.f(d, "#7a1f3d"); return p.c(d, () => { p.f(E(x + l * 0.04, y + l * 0.66, l * 0.3, l * 0.24), "#ff7d8e"); p.f(R(x - l * 0.34, y - l * 0.08, l * 0.68, l * 0.2, l * 0.06), "#ffffff"); });
    },
    /** As bochechas coradas, em (±x, y). */
    bl(x, y, r = 5, cor = "#ff6f91", o2 = 0.42, meio = 0) { p.f(E(meio - x, y, r, r * 0.68), cor, o2); return p.f(E(meio + x, y, r, r * 0.68), cor, o2); },
    /** Letra forte, encaixada em `l` de largura. `curva` = o quanto o meio sobe; `traco` = o contorno. */
    tx(s, x, y, tam, cor, { l = 999, peso = 800, traco = "", e = 0.16, curva = 0, alinha = "center" } = {}) {
      g.textAlign = alinha; g.textBaseline = "alphabetic"; g.font = `${peso} ${tam}px ${LETRA}`; let w = g.measureText(s).width; if (w > l) { tam *= l / w; g.font = `${peso} ${tam}px ${LETRA}`; w = l; }
      const poe = (t, a, b) => { if (traco) { g.strokeStyle = traco; g.lineWidth = tam * e * 2; g.lineJoin = "round"; g.strokeText(t, a, b); } }, enche = (t, a, b) => { g.fillStyle = cor; g.fillText(t, a, b); };
      if (!curva) { poe(s, x, y); enche(s, x, y); return p; }
      const raio = (w * w) / (8 * curva) + curva / 2, partes = [...s], larg = partes.map((c) => g.measureText(c).width), tot = larg.reduce((a, b) => a + b, 0); g.textAlign = "center";
      for (const f2 of [poe, enche]) { let q = -tot / 2; partes.forEach((c, i) => { const a = (q + larg[i] / 2) / raio; q += larg[i]; g.save(); g.translate(x + Math.sin(a) * raio, y + raio - Math.cos(a) * raio); g.rotate(a); f2(c, 0, 0); g.restore(); }); }
      return p;
    },
    dg(y0, y1, ...cs) { const l = g.createLinearGradient(0, y0, 0, y1); cs.forEach((c, i) => l.addColorStop(i / (cs.length - 1), c)); return l; },
    dx(x0, x1, ...cs) { const l = g.createLinearGradient(x0, 0, x1, 0); cs.forEach((c, i) => l.addColorStop(i / (cs.length - 1), c)); return l; },
    raio(x, y, r, ...cs) { const l = g.createRadialGradient(x, y, 0, x, y, r); cs.forEach((c, i) => l.addColorStop(i / (cs.length - 1), c)); return l; },
  };
  return p;
}
