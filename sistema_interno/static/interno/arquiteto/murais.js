/* ======================================================================
   OS MURAIS do Arquiteto 3D: os papéis de parede da sala, desenhados em
   canvas nas cores do tema. Tudo desenho próprio.

   MURAL: um pedaço de parede (o módulo) que se repete sem emenda. A parede
   leva um número inteiro de módulos, e o que passa da beira de um lado
   continua do outro: a arte fica nítida de perto sem uma tela gigante.
   As artes: papeis.js (natureza), papeis-festa.js (cidade e festa),
   papeis-formas.js (espaço, luz, esporte e formas) e as daqui; as
   ferramentas de desenho: pincel.js. O chão está em piso.js e o teto em
   teto.js.

   Medidas em metro. As telas ficam guardadas: mexer num brinquedo não
   desenha as paredes de novo.
   ====================================================================== */
import { TEMAS, MURAIS as NOMES } from "./casa.js";
import { PAPEIS } from "./papeis.js";
import { PAPEIS_DE_FESTA } from "./papeis-festa.js";
import { PAPEIS_DE_FORMAS } from "./papeis-formas.js";
import { folego } from "./folego.js";
import { registrar, expulsar } from "./pinturas.js";
import { mistura, claridade, sorte, tintasDe, celular, pincel, espalhar, partes, claro, escuro } from "./pincel.js";

const PI = Math.PI, VOLTA = PI * 2;
export { mistura, claridade, sorte, tintasDe, celular, pincel };

/* ---------------------------------------------------------------- os murais */
/** Cada mural: `modulo` (m, mais ou menos) e `pinta(p, tintas)`; tintas = { cor, v, claro, escuro, r (sorte), noite }. */
const ARTES = {
  arcos: { modulo: 4.6, temas: ["macaron", "doces"], pinta(p, { cor, v, claro: cl, escuro: es }) {
    const { g, L, A } = p, n = 3, m = L / n, porta = Math.min(2.5, A * 0.66), lam = Math.min(0.95, A * 0.26); p.cheio(cor);
    // o papel de parede: listrinhas quase da cor, e o lambri embaixo
    const fino = claridade(cor) > 0.45 ? mistura(cor, "#ffffff", 0.32) : mistura(cor, "#ffffff", 0.07); for (let i = 0; i < n * 8; i++) p.ret((i * m) / 8, 0, m / 16, A, fino);
    p.ret(0, A - lam, L, lam, v[0]); for (let i = 0; i < n * 2; i++) { const x = (i * m) / 2; p.g.strokeStyle = claro(v[0], 0.28); g.lineWidth = 0.022; g.beginPath(); g.roundRect(x + 0.07, A - lam + 0.15, m / 2 - 0.14, lam - 0.42, 0.06); g.stroke(); } p.ret(0, A - lam - 0.035, L, 0.07, cl); p.ret(0, A - 0.17, L, 0.17, es);
    for (let i = 0; i < n * 5; i++) p.ret((i + 0.24) * (m / 5), A - 0.115, (m / 5) * 0.52, 0.055, mistura(es, cl, 0.85), 0.028);
    for (let i = 0; i < n; i++) {
      const x = (i + 0.5) * m, y = A - 0.17, B = [v[3], v[1], v[2]][i % 3], larg = Math.min(1.32, m * 0.84), fundo = [es, escuro(v[3], 0.35), es][i % 3];
      p.arco(x, y, larg, porta, escuro(cor, 0.16)); p.arco(x, y, larg - 0.04, porta - 0.03, cl); p.arco(x, y, larg - 0.27, porta - 0.15, B);
      // as lampadinhas do arco
      const ra = larg / 2 - 0.085, ya = y - porta + larg / 2, luz = (a, b) => { p.bola(a, b, 0.042, mistura(v[4], "#c98a2a", 0.35)); p.bola(a, b, 0.033, "#fff3c9"); }; for (let k = 0; k <= 12; k++) { const a = PI + (k * PI) / 12; luz(x + Math.cos(a) * ra, ya + Math.sin(a) * ra); } for (let q = ya + 0.17; q < y - 0.08; q += 0.17) { luz(x - ra, q); luz(x + ra, q); }
      if (i % 3 === 1) { // a janela com cortina e jardineira
        p.arco(x, y - 0.62, larg - 0.42, porta - 0.92, fundo); p.clarao(x, y - porta * 0.55, larg * 0.5, "#ffd27a", 0.55); g.save(); g.beginPath(); const l2 = larg - 0.42, a2 = porta - 0.92, y2 = y - 0.62; g.moveTo(x - l2 / 2, y2); g.lineTo(x - l2 / 2, y2 - a2 + l2 / 2); g.arc(x, y2 - a2 + l2 / 2, l2 / 2, PI, 0); g.lineTo(x + l2 / 2, y2); g.closePath(); g.clip();
        for (const s of [-1, 1]) { g.fillStyle = cl; g.beginPath(); g.moveTo(x + s * l2 / 2, y2 - a2); g.quadraticCurveTo(x + s * 0.02, y2 - a2 * 0.72, x + s * l2 * 0.36, y2 - a2 * 0.3); g.lineTo(x + s * l2 / 2, y2 - a2 * 0.28); g.fill(); g.strokeStyle = mistura(cl, v[0], 0.4); g.lineWidth = 0.02; for (const q of [0.12, 0.24]) { g.beginPath(); g.moveTo(x + s * l2 * (0.5 - q), y2 - a2); g.quadraticCurveTo(x + s * l2 * 0.2, y2 - a2 * 0.7, x + s * l2 * (0.5 - q * 0.35), y2 - a2 * 0.32); g.stroke(); } } g.restore();
        p.ret(x - larg * 0.4, y - 0.62, larg * 0.8, 0.2, v[4], 0.05); for (let k = 0; k < 5; k++) { const fx = x - larg * 0.3 + k * larg * 0.15; p.bola(fx, y - 0.66, 0.085, mistura(v[2], "#2f8a57", 0.5)); p.bola(fx, y - 0.7, 0.042, [v[3], cl, v[1]][k % 3]); } p.ret(x - larg * 0.33, y - 0.32, larg * 0.66, 0.2, claro(B, 0.22), 0.05);
      } else { // a porta de duas folhas com o vigia
        const li = claro(B, 0.3); for (const s of [-1, 1]) { g.strokeStyle = li; g.lineWidth = 0.022; g.beginPath(); g.roundRect(x + (s < 0 ? -(larg - 0.27) / 2 + 0.07 : 0.05), y - porta * 0.36, (larg - 0.27) / 2 - 0.12, porta * 0.27, 0.05); g.stroke(); p.bola(x + s * 0.075, y - porta * 0.43, 0.032, v[4]); } p.fio([[x, y], [x, ya + 0.3]], escuro(B, 0.3), 0.016);
        p.bola(x, ya + 0.02, larg * 0.27, cl); p.bola(x, ya + 0.02, larg * 0.215, fundo); p.clarao(x, ya + 0.02, larg * 0.21, "#ffdf9a", 0.6); for (const a of [0, PI / 2]) p.fio([[x - Math.cos(a) * larg * 0.22, ya + 0.02 - Math.sin(a) * larg * 0.22], [x + Math.cos(a) * larg * 0.22, ya + 0.02 + Math.sin(a) * larg * 0.22]], cl, 0.035);
      }
      // a arandela entre uma porta e outra
      p.roda(i * m, 0.6, () => { const yy = A - porta * 0.78; p.clarao(0, yy, 0.55, "#ffd99a", 0.5); p.ret(-0.022, yy, 0.044, 0.3, v[4], 0.02); p.bola(0, yy, 0.085, "#fff2cf"); p.aro(0, yy, 0.085, v[4], 0.02); });
    }
    // a testeira: xadrez e babado
    const t = L / Math.round(L / 0.13), q = L / Math.round(L / 0.3); for (let i = 0; i * q < L - 0.01; i++) { g.fillStyle = i % 2 ? v[0] : cl; g.beginPath(); g.rect(i * q, 0.24, q + 0.002, 0.16); g.fill(); g.beginPath(); g.arc((i + 0.5) * q, 0.4, q / 2, 0, PI); g.fill(); } p.xadrez(0, 0, Math.round(L / t), 2, t, es, cl); p.ret(0, 0.255, L, 0.035, v[4]);
  } },

  orbitas: { modulo: 7.5, temas: ["galaxia", "espaco"], pinta(p, { cor, v, claro: cl, r }) {
    const { g, L, A } = p, fundo = claridade(cor) > 0.35 ? escuro(mistura(cor, "#251c66", 0.7), 0.25) : cor; p.descendo(escuro(fundo, 0.45), fundo, mistura(fundo, v[0], 0.38));
    for (const [i, x] of espalhar(L, 4, r).entries()) p.roda(x, 2, () => p.clarao(0, A * (0.25 + 0.5 * r()), 1.7, v[i % 3], 0.2));
    for (let i = 0; i < L * 46; i++) p.bola(r() * L, r() * A, 0.004 + r() * r() * 0.016, "#ffffff", 0.35 + r() * 0.65); for (const x of espalhar(L, Math.round(L * 1.6), r, 0.9)) p.roda(x, 0.2, () => p.estrela(0, A * (0.06 + 0.8 * r()), 0.05 + r() * 0.07, r() < 0.5 ? cl : v[4]));
    // o sistema: um sol de lado, as órbitas em volta e um planeta em cada
    const sx = L * 0.24, sy = A * 0.56; for (const [i, R] of [0.95, 1.4, 1.9, 2.45].entries()) { p.roda(sx, R + 0.4, () => { g.save(); g.translate(0, sy); g.rotate(-0.22); g.scale(1, 0.42); g.strokeStyle = claro(v[(i + 1) % 5], 0.3); g.lineWidth = 0.022; g.globalAlpha = 0.75; g.setLineDash(i % 2 ? [0.12, 0.1] : []); g.beginPath(); g.arc(0, 0, R, 0, VOLTA); g.stroke(); g.setLineDash([]); g.globalAlpha = 1; const a = [0.7, 3.9, 5.5, 2.4][i]; g.translate(Math.cos(a) * R, Math.sin(a) * R); g.scale(1, 1 / 0.42); esfera(0, 0, [0.13, 0.19, 0.15, 0.24][i], v[(i + 1) % 5]); g.restore(); }); }
    function esfera(x, y, t, c, jeito = 0) { g.save(); g.beginPath(); g.arc(x, y, t, 0, VOLTA); g.clip(); p.bola(x, y, t, c); if (jeito === 1) for (let k = -3; k <= 3; k++) { g.fillStyle = k % 2 ? claro(c, 0.32) : escuro(c, 0.14); g.beginPath(); g.ellipse(x, y + k * t * 0.3, t * 1.3, t * 0.13, -0.18, 0, VOLTA); g.fill(); } if (jeito === 2) for (const [a, b, q] of [[-0.35, -0.3, 0.24], [0.4, 0.1, 0.17], [-0.1, 0.45, 0.2], [0.2, -0.55, 0.12], [-0.6, 0.2, 0.11]]) { p.bola(x + a * t, y + b * t, q * t, escuro(c, 0.2)); p.bola(x + a * t + q * t * 0.18, y + b * t + q * t * 0.18, q * t * 0.78, escuro(c, 0.1)); } g.fillStyle = "rgba(8,6,30,.34)"; g.beginPath(); g.arc(x, y, t * 1.05, 0, VOLTA); g.arc(x - t * 0.34, y - t * 0.3, t * 1.08, 0, VOLTA, true); g.fill("evenodd"); g.fillStyle = "rgba(255,255,255,.28)"; g.beginPath(); g.ellipse(x - t * 0.42, y - t * 0.5, t * 0.26, t * 0.13, -0.7, 0, VOLTA); g.fill(); g.restore(); }
    p.roda(sx, 1.4, () => { p.clarao(0, sy, 1.15, v[4], 0.6); esfera(0, sy, 0.5, v[4]); });
    // os planetas grandes: um listrado com anel, um de crateras e a lua minguante
    const x1 = L * 0.62, y1 = A * 0.4, R1 = Math.min(0.72, A * 0.19), anel = (de, ate) => { g.save(); g.translate(0, y1); g.rotate(-0.3); g.scale(1, 0.26); for (const [q, e, c] of [[1.75, 0.13, claro(v[1], 0.45)], [1.5, 0.05, v[4]]]) { g.strokeStyle = c; g.lineWidth = e; g.beginPath(); g.arc(0, 0, R1 * q, de, ate); g.stroke(); } g.restore(); }; p.roda(x1, R1 * 2, () => { anel(PI, VOLTA); esfera(0, y1, R1, v[1], 1); anel(0, PI); });
    p.roda(L * 0.88, 0.9, () => esfera(0, A * 0.72, Math.min(0.5, A * 0.14), v[2], 2)); p.roda(L * 0.42, 0.5, () => { const y = A * 0.17; g.fillStyle = cl; g.beginPath(); g.arc(0, y, 0.26, 0.5, 0.5 + PI * 1.25); g.arc(0.11, y - 0.05, 0.21, 0.5 + PI * 1.2, 0.5, true); g.fill(); });
    // o foguete próprio, com o rastro
    p.roda(L * 0.8, 0.8, () => { g.save(); g.translate(0, A * 0.2); g.rotate(0.85); for (const [i, c] of [v[4], v[3], cl].entries()) { g.fillStyle = c; g.beginPath(); g.ellipse(0, 0.34 + i * 0.02, 0.085 - i * 0.024, 0.24 - i * 0.06, 0, 0, VOLTA); g.fill(); } for (const s of [-1, 1]) p.forma([[s * 0.11, 0.05], [s * 0.24, 0.3], [s * 0.09, 0.24]], v[3]); g.fillStyle = cl; g.beginPath(); g.moveTo(0, -0.36); g.bezierCurveTo(0.19, -0.14, 0.15, 0.14, 0.1, 0.26); g.lineTo(-0.1, 0.26); g.bezierCurveTo(-0.15, 0.14, -0.19, -0.14, 0, -0.36); g.fill(); g.fillStyle = v[1]; g.beginPath(); g.moveTo(0, -0.36); g.quadraticCurveTo(0.1, -0.24, 0.12, -0.14); g.lineTo(-0.12, -0.14); g.quadraticCurveTo(-0.1, -0.24, 0, -0.36); g.fill(); p.bola(0, -0.01, 0.072, v[2]); p.bola(0, -0.01, 0.047, fundo); g.restore(); });
    // o chão da lua, embaixo
    p.ate(p.curva(A - 0.34, 0.09, 2, 1), mistura(fundo, v[0], 0.7)); const c0 = mistura(fundo, v[0], 0.5); p.ate(p.curva(A - 0.16, 0.05, 3, 2), c0); for (const x of espalhar(L, 7, r)) p.roda(x, 0.3, () => { g.fillStyle = mistura(fundo, v[0], 0.32); g.beginPath(); g.ellipse(0, A - 0.08 - r() * 0.05, 0.1 + r() * 0.1, 0.03, 0, 0, VOLTA); g.fill(); });
  } },

  circuito: { modulo: 6.4, temas: ["galaxia", "laboratorio", "espaco"], pinta(p, { cor, v, claro: cl, escuro: es, r }) {
    const { g, L, A } = p, clara = claridade(cor) > 0.62, vao = clara ? mistura(cor, es, 0.3) : escuro(cor, 0.6), chapa = clara ? "#ffffff" : claro(cor, 0.1), chapa2 = clara ? mistura(cor, "#c9ced6", 0.45) : escuro(cor, 0.22), linha = clara ? es : mistura(es, "#000000", 0.35), L1 = clara ? v[3] : v[2], L2 = clara ? v[0] : v[1]; p.cheio(vao);
    const y0 = 0.42, y2 = A - 0.62, meio = y0 + (y2 - y0) * 0.5, cols = [1.15, 0.85, 1.35, 0.8, 1.25, 1].map((x, _, l) => (x * L) / l.reduce((a, b) => a + b, 0));
    /** Uma chapa de quinas cortadas, com o fio de luz em cima e os parafusos. */
    const placa = (x, y, l, a, c, q = 0.12) => { const f = 0.022, pts = [[x + f + q, y + f], [x + l - f, y + f], [x + l - f, y + a - f - q], [x + l - f - q, y + a - f], [x + f, y + a - f], [x + f, y + f + q]]; const d = g.createLinearGradient(0, y, 0, y + a); d.addColorStop(0, claro(c, clara ? 0 : 0.1)); d.addColorStop(1, escuro(c, clara ? 0.05 : 0.12)); p.forma(pts, c); g.fillStyle = d; g.fill(); if (clara) { g.strokeStyle = mistura(cor, es, 0.42); g.lineWidth = 0.012; g.stroke(); } p.fio([[x + f + q, y + f + 0.012], [x + l - f - 0.05, y + f + 0.012]], claro(c, 0.45), 0.012); for (const [a2, b] of [[x + l - 0.08, y + 0.08], [x + 0.08, y + a - 0.08]]) { p.bola(a2, b, 0.018, escuro(c, 0.35)); p.bola(a2 - 0.004, b - 0.004, 0.009, claro(c, 0.3)); } };
    const barra = (x, y, l, a, c, brilho = 1) => { if (brilho) { g.save(); g.shadowColor = c; g.shadowBlur = 0.09 * p.k; p.ret(x, y, l, a, c, Math.min(l, a) / 2); g.restore(); } if (brilho) p.ret(x + l * 0.12, y + a * 0.3, l * 0.76, a * 0.3, claro(c, 0.62), Math.min(l, a) * 0.15); };
    const seta = (x, y, t, c, e = 0.055) => p.fio([[x - t * 0.5, y - t], [x + t * 0.5, y], [x - t * 0.5, y + t]], c, e);
    let x = 0; for (const [i, l] of cols.entries()) {
      const alto = i % 2 === 0; if (alto) { placa(x, y0, l, y2 - y0, i === 2 ? chapa2 : chapa, 0.18); } else { placa(x, y0, l, meio - y0 + (i === 3 ? 0.3 : -0.2), chapa2); placa(x, meio + (i === 3 ? 0.3 : -0.2), l, y2 - meio + (i === 3 ? -0.3 : 0.2), chapa); }
      const cx = x + l / 2, tela = clara ? "#26303c" : "#0c0f22";
      if (i === 0) { // o mostrador redondo com ponteiro de luz
        const R = Math.min(0.36, l * 0.33), y = y0 + 0.36 + R; p.bola(cx, y, R + 0.09, linha); p.bola(cx, y, R + 0.045, clara ? v[0] : L2); p.bola(cx, y, R, tela); for (let k = 0; k < 24; k++) { const a = (k / 24) * VOLTA; if (k < 17) p.fio([[cx + Math.cos(a + 2.2) * R * 0.78, y + Math.sin(a + 2.2) * R * 0.78], [cx + Math.cos(a + 2.2) * R * 0.9, y + Math.sin(a + 2.2) * R * 0.9]], k < 11 ? L1 : v[4], 0.026); } p.aro(cx, y, R * 0.5, mistura(tela, L1, 0.6), 0.02); p.bola(cx, y, R * 0.2, v[4]); p.estrela(cx, y, R * 0.42, L1, 4, 0.18);
        for (let k = 0; k < 4; k++) barra(cx - l * 0.3, y + R + 0.3 + k * 0.13, l * (0.6 - k * 0.11), 0.05, [L1, L2, v[4], v[0]][k], !clara);
      } else if (i === 1) { for (let k = 0; k < 3; k++) seta(cx - 0.17 + k * 0.17, (y0 + meio - 0.2) / 2, 0.15, k === 2 ? L2 : mistura(L2, chapa2, 0.55 - k * 0.25)); for (let k = 0; k < 7; k++) p.ret(cx - l * 0.32, meio + 0.02 + k * 0.105, l * 0.64, 0.05, escuro(chapa, clara ? 0.28 : 0.5), 0.025); } else if (i === 2) { // a tela com o gráfico
        const lw = l * 0.78, la = Math.min(0.72, (y2 - y0) * 0.34), y = y0 + 0.34; p.ret(cx - lw / 2 - 0.05, y - 0.05, lw + 0.1, la + 0.1, linha, 0.1); p.ret(cx - lw / 2, y, lw, la, tela, 0.06); g.save(); g.beginPath(); g.roundRect(cx - lw / 2, y, lw, la, 0.06); g.clip(); g.strokeStyle = mistura(tela, L1, 0.26); g.lineWidth = 0.008; for (let q = 0; q < lw; q += 0.12) p.fio([[cx - lw / 2 + q, y], [cx - lw / 2 + q, y + la]], mistura(tela, L1, 0.24), 0.007); for (let q = 0; q < la; q += 0.12) p.fio([[cx - lw / 2, y + q], [cx + lw / 2, y + q]], mistura(tela, L1, 0.24), 0.007); const pts = []; for (let q = 0; q <= 1.001; q += 0.02) pts.push([cx - lw / 2 + q * lw, y + la * (0.4 + 0.24 * Math.sin(q * 13) * Math.sin(q * 5 + 1))]); g.shadowColor = L2; g.shadowBlur = 0.06 * p.k; p.fio(pts, L2, 0.026); g.shadowBlur = 0; for (let k = 0; k < 9; k++) { const h = la * (0.1 + 0.28 * Math.abs(Math.sin(k * 1.9 + 1))); p.ret(cx - lw * 0.44 + k * lw * 0.1, y + la - h - 0.04, lw * 0.07, h, [L1, v[4], v[0]][k % 3]); } g.restore();
        p.listras(x + 0.12, y2 - 0.5, l - 0.24, 0.2, clara ? v[2] : v[4], linha, 0.12, 0.8); for (let k = 0; k < 3; k++) { p.bola(cx - 0.24 + k * 0.24, y2 - 0.72, 0.065, linha); p.bola(cx - 0.24 + k * 0.24, y2 - 0.72, 0.047, [L1, L2, v[4]][k]); }
      } else if (i === 3) { for (let k = 0; k < 3; k++) barra(cx - 0.2 + k * 0.165, y0 + 0.2, 0.075, meio - y0 - 0.12, [L1, L2, L1][k], !clara); hexas(cx, meio + 0.3 + (y2 - meio - 0.3) / 2, Math.min(0.16, l * 0.17)); } else if (i === 4) { // o vigia grande e o circuito que desce dele
        const R = Math.min(0.4, l * 0.31), y = y0 + 0.34 + R; p.aro(cx, y, R + 0.05, linha, 0.11); for (let k = 0; k < 10; k++) p.bola(cx + Math.cos((k / 10) * VOLTA) * (R + 0.05), y + Math.sin((k / 10) * VOLTA) * (R + 0.05), 0.022, clara ? v[4] : L1); p.bola(cx, y, R, clara ? mistura(L1, "#ffffff", 0.25) : escuro(L1, 0.72)); if (!clara) for (let k = 0; k < 26; k++) { const a = r() * VOLTA, q = r() * R * 0.9; p.bola(cx + Math.cos(a) * q, y + Math.sin(a) * q, 0.005 + r() * 0.01, "#ffffff", 0.9); } g.fillStyle = "rgba(255,255,255,.28)"; g.beginPath(); g.ellipse(cx - R * 0.4, y - R * 0.42, R * 0.34, R * 0.14, -0.75, 0, VOLTA); g.fill();
        for (const [k, d] of [[0, -0.3], [1, -0.1], [2, 0.1], [3, 0.3]]) { const y1 = y + R + 0.2, c = [L1, v[0], L2, v[4]][k], q = y2 - 0.16 - (k % 2) * 0.2; p.fio([[cx + d * 0.5, y1], [cx + d * 0.5, y1 + 0.16], [cx + d * l * 0.95, y1 + 0.34], [cx + d * l * 0.95, q]], c, 0.03); p.bola(cx + d * l * 0.95, q, 0.05, c); p.bola(cx + d * l * 0.95, q, 0.024, chapa); }
      } else { p.listras(x + 0.12, y0 + 0.16, l - 0.24, 0.16, clara ? v[0] : L2, clara ? "#ffffff" : linha, 0.1, 1); g.save(); g.translate(cx, y0 + 0.62); g.rotate(-PI / 2); for (let k = 0; k < 2; k++) seta(-0.08 + k * 0.17, 0, 0.13, k ? L1 : mistura(L1, chapa2, 0.5)); g.restore(); for (let k = 0; k < 6; k++) p.ret(cx - l * 0.3, meio + 0.1 + k * 0.105, l * 0.6, 0.05, escuro(chapa, clara ? 0.28 : 0.5), 0.025); }
      x += l;
    }
    function hexas(x, y, t) { for (const [i, j, c] of [[0, 0, L1], [1, 0, chapa2], [-1, 0, L2], [0.5, 1, v[4]], [-0.5, 1, chapa2], [0.5, -1, chapa2], [-0.5, -1, v[0]]]) p.forma(Array.from({ length: 6 }, (_, k) => [x + i * t * 1.8 + Math.sin((k * PI) / 3) * t * 0.92, y + j * t * 1.56 + Math.cos((k * PI) / 3) * t * 0.92]), c, linha, 0.018); }
    // a testeira em trapézios e o rodapé de máquina, com os dois fios de luz
    p.ret(0, 0, L, y0 - 0.06, linha); const n = Math.round(L / 1.28), m = L / n; for (let i = 0; i < n; i++) { p.forma([[i * m + 0.08, 0.06], [i * m + m * 0.62, 0.06], [i * m + m * 0.54, 0.29], [i * m, 0.29]], [L2, L1, v[0], v[4]][i % 4]); for (let k = 0; k < 3; k++) p.forma([[i * m + m * (0.67 + k * 0.1), 0.06], [i * m + m * (0.72 + k * 0.1), 0.06], [i * m + m * (0.64 + k * 0.1), 0.29], [i * m + m * (0.59 + k * 0.1), 0.29]], clara ? "#ffffff" : mistura(linha, L1, 0.5)); }
    g.save(); if (!clara) { g.shadowColor = L1; g.shadowBlur = 0.12 * p.k; } p.ret(-0.2, y0 - 0.055, L + 0.4, 0.03, L1); if (!clara) g.shadowColor = L2; p.ret(-0.2, y2 + 0.03, L + 0.4, 0.035, clara ? v[0] : L2); g.restore();
    p.ret(0, y2 + 0.09, L, A - y2 - 0.09, linha); for (let i = 0, q = L / 5; i < 5; i++) { placa(i * q, y2 + 0.09, q, A - y2 - 0.2, chapa2, 0.07); for (let k = 0; k < 4; k++) p.ret(i * q + q * 0.56 + k * 0.11, y2 + 0.2, 0.05, 0.2, linha, 0.02); p.ret(i * q + 0.18, y2 + 0.26, q * 0.3, 0.075, [v[0], L1, L2, v[4], L1][i], 0.037); }
  } },

  pop: { modulo: 6.6, temas: ["pop"], pinta(p, { v, claro: cl, escuro: es, cor }) {
    const { g, L, A } = p, X = "#17181d", papel = "#fff8ee", cs = [v[1], v[3], v[4], v[2], v[0], cor], cols = [1.05, 1.55, 0.95, 1.7, 1.35].map((x, _, l) => (x * L) / l.reduce((a, b) => a + b, 0)), corte = [[0.36, 1], [0.6, 1], [0.24, 0.72, 1], [0.44, 1], [0.3, 0.66, 1]]; p.cheio(papel);
    const T = {
      pois(x, y, l, a, c1, c2) { p.ret(x, y, l, a, c1); const t = 0.17; for (let j = 0, q = y + t / 2; q < y + a; q += t * 0.87, j++) for (let i = x + (j % 2) * t * 0.5; i < x + l + t; i += t) p.bola(i, q, t * (0.16 + 0.2 * ((q - y) / a)), c2); },
      raios(x, y, l, a, c1, c2) { p.ret(x, y, l, a, c1); const cx = x + l / 2, cy = y + a * 0.62, n = 11; for (let i = 0; i < n; i++) { const q = (i / n) * VOLTA; p.forma([[cx, cy], [cx + Math.cos(q) * 4, cy + Math.sin(q) * 4], [cx + Math.cos(q + PI / n) * 4, cy + Math.sin(q + PI / n) * 4]], c2); } const R = Math.min(l, a) * 0.3; p.bola(cx, cy, R + 0.05, X); p.bola(cx, cy, R, papel); p.bola(cx, cy, R * 0.72, c1); p.bola(cx, cy, R * 0.4, papel); p.bola(cx, cy, R * 0.18, X); },
      alvo(x, y, l, a, c1, c2) { p.ret(x, y, l, a, c1); const cx = x + l / 2, cy = y + a / 2; for (let R = Math.max(l, a) * 0.8, i = 0; R > 0.05; R -= 0.115, i++) p.bola(cx, cy, R, i % 2 ? c2 : c1); p.bola(cx, cy, 0.09, X); },
      zigue(x, y, l, a, c1, c2) { p.ret(x, y, l, a, c1); for (let q = y - 0.2, i = 0; q < y + a + 0.3; q += 0.24, i++) { const pts = []; for (let k = 0, w = x - 0.1; w < x + l + 0.3; w += 0.17, k++) pts.push([w, q + (k % 2 ? 0.13 : 0)]); p.fio(pts, i % 2 ? c2 : X, 0.075); } },
      onda(x, y, l, a, c1, c2) { p.ret(x, y, l, a, c1); for (let q = x - 0.2, i = 0; q < x + l + 0.3; q += 0.21, i++) { const pts = []; for (let w = y - 0.1; w < y + a + 0.2; w += 0.05) pts.push([q + Math.sin((w - y) * 7) * 0.07, w]); p.fio(pts, i % 2 ? papel : c2, 0.085); } },
      diag(x, y, l, a, c1, c2) { p.listras(x, y, l, a, c1, c2, 0.13, 0.9); },
      raio(x, y, l, a, c1, c2) { p.ret(x, y, l, a, c1); const s = Math.min(l * 0.95, a * 0.72), cx = x + l / 2, cy = y + a / 2, q = [[0.1, -0.62], [-0.34, 0.1], [-0.04, 0.1], [-0.16, 0.62], [0.36, -0.14], [0.05, -0.14], [0.3, -0.62]].map(([i, j]) => [cx + i * s, cy + j * s]); p.estrela(cx, cy, Math.max(l, a) * 0.72, claro(c1, 0.35), 9, 0.62); p.forma(q.map(([i, j]) => [i + 0.05, j + 0.05]), X); p.forma(q, c2, X, 0.035); },
      xadrez(x, y, l, a, c1, c2) { const n = Math.max(3, Math.round(l / 0.2)), t = l / n; g.save(); g.beginPath(); g.rect(x, y, l, a); g.clip(); p.xadrez(x, y, n, Math.ceil(a / t), t, c1, c2); g.restore(); },
      olho(x, y, l, a, c1, c2) { p.ret(x, y, l, a, c1); const cx = x + l / 2, cy = y + a / 2, R = Math.min(l * 0.42, a * 0.4); for (let i = 0; i < 7; i++) { const q = -PI * 0.84 + (i / 6) * PI * 0.68; p.fio([[cx + Math.cos(q) * R * 1.02, cy + Math.sin(q) * R * 0.76], [cx + Math.cos(q) * R * 1.3, cy + Math.sin(q) * R * 1.1]], X, 0.05); } g.fillStyle = papel; g.strokeStyle = X; g.lineWidth = 0.05; g.beginPath(); g.moveTo(cx - R, cy); g.quadraticCurveTo(cx, cy - R * 1.25, cx + R, cy); g.quadraticCurveTo(cx, cy + R * 1.25, cx - R, cy); g.fill(); g.stroke(); p.bola(cx, cy, R * 0.44, c2); p.bola(cx, cy, R * 0.23, X); p.bola(cx + R * 0.13, cy - R * 0.14, R * 0.09, papel); },
    }, ordem = ["pois", "raios", "olho", "zigue", "alvo", "raio", "onda", "diag", "pois", "pois", "raio", "xadrez"], par = [[4, 5], [0, 2], [3, 4], [1, 2], [5, 0], [0, 2], [2, 4], [0, 4], [3, 1], [1, 5], [1, 3], [2, 4]];
    let x = 0, n = 0; for (const [i, l] of cols.entries()) { let y = 0; for (const f of corte[i]) { const a = f * A - y, [c1, c2] = par[n % par.length]; g.save(); g.beginPath(); g.rect(x, y, l, a); g.clip(); T[ordem[n % ordem.length]](x, y, l, a, ordem[n % ordem.length] === "xadrez" ? papel : cs[c1], ordem[n % ordem.length] === "xadrez" ? X : cs[c2]); g.restore(); y = f * A; n++; } x += l; }
    // o traço grosso entre um quadro e outro, como numa revistinha
    x = 0; for (const [i, l] of cols.entries()) { p.roda(x, 0.1, () => p.ret(-0.03, 0, 0.06, A, X)); for (const f of corte[i].slice(0, -1)) p.ret(x, f * A - 0.03, l, 0.06, X); x += l; } p.ret(0, 0, L, 0.05, X); p.listras(0, A - 0.24, L, 0.24, papel, X, L / Math.round(L / 0.24) / 2, 0); p.ret(0, A - 0.27, L, 0.05, X); void es; void cl;
  } },

  ondas: { modulo: 6.8, temas: ["praia", "mar"], pinta(p, { cor, v, claro: cl, r }) {
    const { g, L, A } = p, ceu = claridade(cor) > 0.4 ? cor : claro(cor, 0.4), azul = ["#8fdcea", "#45bfdc", "#1f9ac6", "#1673a8"].map((c) => mistura(c, cor, 0.18)); p.descendo(claro(ceu, 0.62), claro(ceu, 0.2), ceu);
    p.roda(L * 0.74, 1, () => { const y = A * 0.27; for (const [R, o] of [[0.86, 0.22], [0.66, 0.35]]) p.bola(0, y, R, "#fff2c4", o); p.bola(0, y, 0.46, mistura(v[2] || "#ffd23f", "#ffd84d", 0.6)); }); for (const [i, x] of [0.14, 0.48, 0.93].entries()) p.roda(x * L, 1, () => p.nuvem(0, A * [0.16, 0.24, 0.12][i], [0.42, 0.34, 0.36][i], "#ffffff", "rgba(255,255,255,.5)"));
    /** Uma fileira de cristas que enrolam, com a espuma: o desenho de onda daqui. */
    const cristas = (y, t, n, c, fase, borda) => { const m = L / n; p.ret(0, y + t * 0.35, L, A - y, c); for (let i = -1; i <= n; i++) { const x = (i + fase) * m; g.fillStyle = c; g.beginPath(); g.moveTo(x - m * 0.12, y + t * 0.5); g.bezierCurveTo(x + m * 0.2, y + t * 0.35, x + m * 0.3, y - t * 0.55, x + m * 0.66, y - t * 0.5); g.bezierCurveTo(x + m * 0.98, y - t * 0.44, x + m * 1.02, y + t * 0.02, x + m * 0.8, y + t * 0.06); g.bezierCurveTo(x + m * 0.88, y + t * 0.2, x + m * 0.98, y + t * 0.36, x + m * 1.14, y + t * 0.5); g.fill(); g.strokeStyle = borda; g.lineWidth = 0.045; g.beginPath(); g.moveTo(x - m * 0.02, y + t * 0.44); g.bezierCurveTo(x + m * 0.24, y + t * 0.2, x + m * 0.34, y - t * 0.44, x + m * 0.66, y - t * 0.4); g.bezierCurveTo(x + m * 0.9, y - t * 0.36, x + m * 0.92, y - t * 0.02, x + m * 0.76, y - t * 0.02); g.bezierCurveTo(x + m * 0.66, y - t * 0.02, x + m * 0.66, y - t * 0.18, x + m * 0.75, y - t * 0.18); g.stroke(); } };
    cristas(A * 0.5, 0.62, 5, azul[0], 0.3, "rgba(255,255,255,.75)");
    p.roda(L * 0.3, 0.8, () => { const y = A * 0.45; g.save(); g.translate(0, y); g.rotate(-0.08); p.forma([[-0.52, -0.02], [0.52, -0.02], [0.32, 0.26], [-0.32, 0.26]], v[0]); p.forma([[0.02, -0.76], [0.02, -0.08], [0.46, -0.08]], cl); p.forma([[-0.04, -0.62], [-0.04, -0.08], [-0.38, -0.08]], v[1]); p.fio([[0, -0.8], [0, 0]], "#7a5230", 0.035); p.ret(-0.44, 0.06, 0.88, 0.05, cl); g.restore(); });
    cristas(A * 0.64, 0.6, 6, azul[1], 0.75, "rgba(255,255,255,.65)"); cristas(A * 0.8, 0.52, 7, azul[2], 0.2, "rgba(255,255,255,.4)"); p.ate(p.curva(A - 0.34, 0.05, 3, 0.5), azul[3]);
    // os peixes, com listra e barbatana, e as bolhas
    const peixe = (x, y, t, c, c2, s) => p.roda(x, t * 2, () => { g.save(); g.translate(0, y); g.scale(s, 1); g.rotate((r() - 0.5) * 0.3); g.fillStyle = c2; g.beginPath(); g.moveTo(-t * 0.8, 0); g.quadraticCurveTo(-t * 1.5, -t * 0.75, -t * 1.6, -t * 0.5); g.quadraticCurveTo(-t * 1.32, 0, -t * 1.6, t * 0.5); g.quadraticCurveTo(-t * 1.5, t * 0.75, -t * 0.8, 0); g.fill(); g.beginPath(); g.moveTo(-t * 0.4, -t * 0.5); g.quadraticCurveTo(0, -t * 1.05, t * 0.4, -t * 0.5); g.fill(); g.save(); g.beginPath(); g.ellipse(0, 0, t, t * 0.64, 0, 0, VOLTA); g.fillStyle = c; g.fill(); g.clip(); g.fillStyle = c2; for (const q of [-0.45, 0.02]) g.fillRect(q * t, -t, t * 0.2, t * 2); g.fillStyle = "rgba(255,255,255,.22)"; g.beginPath(); g.ellipse(0, -t * 0.42, t * 0.9, t * 0.24, 0, 0, VOLTA); g.fill(); g.restore(); p.bola(t * 0.55, -t * 0.12, t * 0.17, "#ffffff"); p.bola(t * 0.59, -t * 0.12, t * 0.09, "#15202c"); g.strokeStyle = "#15202c"; g.lineWidth = t * 0.05; g.beginPath(); g.arc(t * 0.72, t * 0.12, t * 0.14, 0.3, 1.7); g.stroke(); g.restore(); });
    const cs = [v[0], v[1], v[2], v[3], v[4]]; for (const [i, x] of espalhar(L, 6, r, 0.4).entries()) peixe(x, A * (0.72 + (i % 3) * 0.075), 0.15 + (i % 2) * 0.05, cs[i % 5], i % 2 ? cl : cs[(i + 2) % 5], i % 3 ? 1 : -1); for (const x of espalhar(L, 16, r, 1)) p.roda(x, 0.1, () => { const y = A * (0.62 + r() * 0.3), t = 0.02 + r() * 0.035; p.aro(0, y, t, "#ffffff", 0.012, 0.8); });
    for (const [i, x] of espalhar(L, 9, r, 0.7).entries()) p.roda(x, 0.4, () => { const a = 0.24 + r() * 0.24, c = [v[3], v[1], "#2fae8a", v[0]][i % 4]; for (const q of [-0.09, 0, 0.09]) { g.strokeStyle = c; g.lineWidth = 0.05; g.beginPath(); g.moveTo(q * 0.4, A); g.quadraticCurveTo(q * 1.2 + 0.05, A - a * 0.5, q * 1.9, A - a * (1 - Math.abs(q) * 2)); g.stroke(); } });
  } },

  vulcao: { modulo: 7.2, temas: ["vulcao"], pinta(p, { cor, v, claro: cl, r }) {
    const { g, L, A } = p; p.descendo(claro(cor, 0.05), claro(cor, 0.35), "#ffe9bd"); const verde = [mistura(v[4], "#a9d86a", 0.42), v[4], escuro(v[4], 0.28), escuro(v[4], 0.5)];
    p.roda(L * 0.2, 1.1, () => { const y = A * 0.26; for (const [R, o] of [[0.95, 0.25], [0.74, 0.4]]) p.bola(0, y, R, "#fff0b8", o); p.bola(0, y, 0.54, v[2]); for (let i = 0; i < 16; i++) { const a = (i / 16) * VOLTA; p.fio([[Math.cos(a) * 0.62, y + Math.sin(a) * 0.62], [Math.cos(a) * 0.76, y + Math.sin(a) * 0.76]], v[2], 0.045); } });
    for (const [x, y, t] of [[0.42, 0.13, 0.34], [0.93, 0.18, 0.4]]) p.roda(x * L, 1, () => p.nuvem(0, A * y, t, "#ffffff", "rgba(255,255,255,.45)")); p.ate(p.curva(A * 0.52, 0.16, 2, 0.8), mistura(verde[0], cor, 0.45));
    // o vulcão: o cone em faixas, a boca acesa e a lava que escorre
    const vx = L * 0.63, topo = A * 0.2, pe = A * 0.86; p.roda(vx, 2.4, () => {
      p.clarao(0, topo, 1.25, "#ff9a3c", 0.7); for (const [i, [x, y, t]] of [[-0.12, -0.2, 0.2], [0.2, -0.36, 0.26], [-0.1, -0.55, 0.3]].entries()) p.nuvem(x, topo + y, t, mistura("#ffffff", v[0], 0.12 + i * 0.05));
      const lado = (s, y) => { const t = (y - topo) / (pe - topo); return s * (0.36 + 1.75 * t ** 1.5); }, cone = [], n = 20; for (let i = 0; i <= n; i++) cone.push([lado(-1, topo + ((pe - topo) * i) / n), topo + ((pe - topo) * i) / n]); for (let i = n; i >= 0; i--) cone.push([lado(1, topo + ((pe - topo) * i) / n), topo + ((pe - topo) * i) / n]); const terra = "#8a4a2c"; p.forma(cone, terra); g.save(); g.beginPath(); cone.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.clip(); g.fillStyle = "#6f3820"; g.beginPath(); g.moveTo(0.1, topo - 0.1); g.quadraticCurveTo(0.5, A * 0.6, 0.2, pe); g.lineTo(3, pe); g.lineTo(3, topo - 0.1); g.fill();
      const lava = (x0, x1, l, a, c) => { g.fillStyle = c; g.beginPath(); g.moveTo(x0 - l, topo - 0.05); g.bezierCurveTo(x0 - l, topo + a * 0.4, x1 - l * 1.1, topo + a * 0.5, x1 - l * 0.8, topo + a); g.arc(x1, topo + a, l * 0.8, PI, 0, true); g.bezierCurveTo(x1 + l * 1.1, topo + a * 0.5, x0 + l, topo + a * 0.4, x0 + l, topo - 0.05); g.fill(); }, alt = pe - topo; for (const [c, k] of [[v[0], 1], [v[2], 0.56]]) { lava(-0.2, -0.62, 0.11 * k, alt * (0.42 + 0.03 * k), c); lava(0, -0.12, 0.13 * k, alt * (0.66 + 0.03 * k), c); lava(0.2, 0.5, 0.11 * k, alt * (0.5 + 0.03 * k), c); lava(0.1, 0.24, 0.08 * k, alt * (0.32 + 0.03 * k), c); } g.restore(); g.fillStyle = v[2]; g.beginPath(); g.ellipse(0, topo, 0.37, 0.085, 0, 0, VOLTA); g.fill(); g.fillStyle = "#fff3b0"; g.beginPath(); g.ellipse(0, topo + 0.01, 0.24, 0.045, 0, 0, VOLTA); g.fill();
    });
    p.ate(p.curva(A * 0.68, 0.12, 3, 2), verde[0]); p.ate(p.curva(A * 0.76, 0.09, 4, 0.4), verde[1]);
    // as palmeiras e a folhagem grande da frente
    const palma = (x, a, s) => p.roda(x, 1.1, () => { const y = A * 0.82; g.strokeStyle = "#8a5a34"; g.lineWidth = 0.1; g.beginPath(); g.moveTo(0, y); g.quadraticCurveTo(s * 0.06, y - a * 0.6, s * 0.24, y - a); g.stroke(); for (let k = 0; k < 7; k++) { const q = -PI * 1.06 + (k / 6) * PI * 1.12; g.fillStyle = k % 2 ? verde[1] : verde[2]; g.beginPath(); g.moveTo(s * 0.24, y - a); g.quadraticCurveTo(s * 0.24 + Math.cos(q) * 0.42, y - a + Math.sin(q) * 0.5 - 0.12, s * 0.24 + Math.cos(q) * 0.78, y - a + Math.sin(q) * 0.42 + 0.14); g.quadraticCurveTo(s * 0.24 + Math.cos(q) * 0.36, y - a + Math.sin(q) * 0.24, s * 0.24, y - a); g.fill(); } for (const d of [-0.06, 0.05]) p.bola(s * 0.24 + d, y - a + 0.06, 0.055, "#6b3f1f"); });
    palma(L * 0.06, A * 0.36, 1); palma(L * 0.36, A * 0.3, -1); palma(L * 0.93, A * 0.33, -1); p.ate(p.curva(A - 0.42, 0.07, 3, 1.4), verde[2]);
    const folha = (x, a, q, c, corte) => p.roda(x, a, () => { g.save(); g.translate(0, A + 0.05); g.rotate(q); g.fillStyle = c; g.beginPath(); g.moveTo(0, 0); g.bezierCurveTo(-a * 0.42, -a * 0.25, -a * 0.34, -a * 0.8, 0, -a); g.bezierCurveTo(a * 0.34, -a * 0.8, a * 0.42, -a * 0.25, 0, 0); g.fill(); p.fio([[0, 0], [0, -a * 0.92]], claro(c, 0.25), 0.02); for (let k = 1; k < 5; k++) for (const s of [-1, 1]) p.fio([[0, -a * (0.12 + k * 0.15)], [s * a * 0.24, -a * (0.24 + k * 0.15)]], corte ? verde[3] : claro(c, 0.2), corte ? 0.035 : 0.014); g.restore(); });
    for (const [i, x] of espalhar(L, 9, r, 0.6).entries()) for (const k of [-1, 0, 1]) folha(x, 0.5 + r() * 0.28, k * 0.6 + (r() - 0.5) * 0.2, [verde[3], verde[1], v[1], verde[2]][(i + k + 4) % 4], i % 3 === 0);
    const flor = (x, y, t, c) => p.roda(x, t * 2, () => { for (let k = 0; k < 5; k++) { g.save(); g.translate(0, y); g.rotate((k / 5) * VOLTA); g.fillStyle = c; g.beginPath(); g.ellipse(0, -t * 0.62, t * 0.38, t * 0.56, 0, 0, VOLTA); g.fill(); g.restore(); } p.bola(0, y, t * 0.27, v[2]); }); for (const [i, x] of espalhar(L, 6, r, 0.7).entries()) flor(x, A - 0.24 - r() * 0.2, 0.13 + r() * 0.05, [v[3], v[0], cl][i % 3]);
  } },

  noite: { modulo: 7.4, temas: ["minicidade", "neon"], pinta(p, { cor, v, claro: cl, r }) {
    const { g, L, A } = p, fundo = claridade(cor) > 0.35 ? escuro(mistura(cor, "#232a5c", 0.7), 0.3) : cor; p.descendo(escuro(fundo, 0.45), fundo, mistura(fundo, v[1], 0.4), mistura(fundo, v[2], 0.5));
    for (let i = 0; i < L * 30; i++) p.bola(r() * L, r() * A * 0.6, 0.004 + r() * r() * 0.014, "#ffffff", 0.4 + r() * 0.6); for (const x of espalhar(L, 8, r, 0.9)) p.roda(x, 0.2, () => p.estrela(0, A * (0.05 + 0.4 * r()), 0.05 + r() * 0.05, "#fff1c9"));
    p.roda(L * 0.31, 1.3, () => { const y = A * 0.24; p.clarao(0, y, 1.2, "#ffe6b0", 0.5); p.bola(0, y, 0.44, "#f8e7c3"); for (const [a, b, q] of [[-0.14, -0.12, 0.09], [0.16, 0.06, 0.065], [-0.05, 0.2, 0.075], [0.12, -0.22, 0.04]]) p.bola(a, y + b, q, "#e6cf9f"); });
    /** Um prédio: `jeito` muda o telhado; as janelas acesas são sorteadas. */
    const predio = (x, l, a, c, jeito, frente) => p.roda(x + l / 2, l, () => {
      const y = A - a, e = l / 2; p.ret(-e, y, l, a + 0.02, c); if (jeito === 0) { p.ret(-e * 0.62, y - 0.16, l * 0.62, 0.18, c); p.ret(-0.015, y - 0.52, 0.03, 0.4, c); p.bola(0, y - 0.54, 0.03, "#ff6a5a"); } else if (jeito === 1) { p.forma([[-e, y + 0.01], [0, y - l * 0.52], [e, y + 0.01]], c); if (frente) p.bola(0, y - l * 0.1, l * 0.11, cl); } else if (jeito === 2) { g.fillStyle = c; g.beginPath(); g.arc(0, y + 0.01, e, PI, 0); g.fill(); p.ret(-0.014, y - e - 0.18, 0.028, 0.2, c); } else if (jeito === 3) { for (let i = 0; i < 4; i++) p.ret(-e + (i * l) / 4 + l * 0.03, y - 0.1, l * 0.17, 0.12, c); } else { p.ret(-e * 0.7, y - 0.22, l * 0.7, 0.24, c); p.ret(-e * 0.38, y - 0.4, l * 0.38, 0.2, c); }
      if (frente) { const d = g.createLinearGradient(-e, 0, e, 0); d.addColorStop(0, "rgba(255,255,255,.12)"); d.addColorStop(0.5, "rgba(255,255,255,0)"); d.addColorStop(1, "rgba(0,0,0,.22)"); g.fillStyle = d; g.fillRect(-e, y, l, a); }
      const n = Math.max(2, Math.round(l / 0.24)), q = l / n, jl = q * 0.5, ja = frente ? 0.17 : 0.12, passo = frente ? 0.3 : 0.22; for (let j = 0, yy = y + 0.16; yy < A - (frente ? 0.85 : 0.2); yy += passo, j++) for (let i = 0; i < n; i++) { const ac = r(), cj = ac < 0.55 ? (ac < 0.4 ? "#ffdf97" : claro(v[1], 0.35)) : escuro(c, 0.35); g.fillStyle = cj; g.beginPath(); if (frente) g.roundRect(-e + i * q + (q - jl) / 2, yy, jl, ja, [jl / 2, jl / 2, 0.01, 0.01]); else g.rect(-e + i * q + (q - jl) / 2, yy, jl, ja); g.fill(); }
      if (!frente) return; const toldo = A - 0.68; p.ret(-e, toldo + 0.1, l, 0.6, escuro(c, 0.42)); p.ret(-e * 0.78, toldo + 0.2, l * 0.42, 0.34, "#ffe2a1", 0.03); p.arco(e * 0.44, A, l * 0.24, 0.48, cl); const m = Math.max(4, Math.round(l / 0.13)); for (let i = 0; i < m; i++) { g.fillStyle = i % 2 ? cl : "#17181d"; g.beginPath(); g.rect(-e + (i * l) / m, toldo - 0.06, l / m + 0.002, 0.16); g.fill(); g.beginPath(); g.arc(-e + ((i + 0.5) * l) / m, toldo + 0.1, l / m / 2, 0, PI); g.fill(); }
    });
    const fila = (base, varia, c, frente, larg) => { let x = 0, i = 0; const n = Math.round(L / larg), ls = Array.from({ length: n }, () => 0.75 + r() * 0.5), s = ls.reduce((a, b) => a + b, 0); for (const q of ls) { const l = (q * L) / s; predio(x + (frente ? 0.02 : 0), l - (frente ? 0.04 : 0), A * (base + r() * varia), typeof c === "function" ? c(i) : c, Math.floor(r() * 5), frente); x += l; i++; } };
    fila(0.5, 0.2, mistura(fundo, v[1], 0.2), false, 0.75); fila(0.36, 0.2, escuro(mistura(fundo, v[1], 0.34), 0.15), false, 0.9); const tinta = [v[0], v[3], v[1], v[2], mistura(v[1], "#3a3f77", 0.55), v[4]].map((c) => mistura(c, fundo, 0.16)); fila(0.27, 0.15, (i) => tinta[i % tinta.length], true, 1.05);
    p.ret(0, A - 0.14, L, 0.14, "#17181d"); for (let i = 0, m = L / 12; i < 12; i++) p.ret(i * m + m * 0.2, A - 0.08, m * 0.6, 0.03, cl, 0.015);
  } },

  menta: { modulo: 7.2, temas: ["menta", "natural"], pinta(p, { cor, v, claro: cl, r }) {
    const { g, L, A } = p; p.descendo(claro(cor, 0.7), claro(cor, 0.42), claro(cor, 0.15)); const verde = [mistura(cor, v[2], 0.45), mistura(cor, v[2], 0.85), mistura(v[2], v[0], 0.45), mistura(v[2], v[0], 0.85)];
    p.roda(L * 0.72, 1.2, () => { const y = A * 0.34; for (const [R, c] of [[1.15, claro(cor, 0.62)], [0.92, claro(cor, 0.82)]]) p.bola(0, y, R, c); p.bola(0, y, 0.56, v[1]); p.bola(0, y, 0.44, claro(v[1], 0.35)); }); // o sol em camadas de papel
    p.roda(L * 0.24, 1.6, () => { const y = A * 0.62; for (const [i, c] of [v[3], v[1], cl, v[2], claro(v[0], 0.12)].entries()) p.aro(0, y, 1.28 - i * 0.17, c, 0.172, 1, PI, VOLTA); }); // o arco de papel
    for (const [x, y, t] of [[0.06, 0.2, 0.44], [0.46, 0.14, 0.36], [0.9, 0.17, 0.3], [0.36, 0.42, 0.24]]) p.roda(x * L, 1.2, () => { p.nuvem(0, A * y, t, "#ffffff", mistura(cor, v[2], 0.3)); });
    p.ate(p.curva(A * 0.6, 0.15, 2, 1.1), verde[0], claro(verde[0], 0.45), 0.022); const casa = (x, y, t, c) => p.roda(x, t, () => { p.ret(-t * 0.3, y - t * 0.5, t * 0.6, t * 0.52, cl); p.forma([[-t * 0.42, y - t * 0.48], [0, y - t * 0.95], [t * 0.42, y - t * 0.48]], c); p.arco(0, y, t * 0.18, t * 0.32, v[0]); for (const s of [-1, 1]) p.bola(s * t * 0.18, y - t * 0.36, t * 0.055, v[1]); });
    casa(L * 0.55, A * 0.62, 0.6, v[3]); casa(L * 0.63, A * 0.62, 0.46, v[0]); p.ate(p.curva(A * 0.7, 0.13, 3, 0.2), verde[1], claro(verde[1], 0.4), 0.022);
    const arvore = (x, y, a, c, j) => p.roda(x, a, () => { p.ret(-0.024, y - a * 0.5, 0.048, a * 0.52, "#b98a5c", 0.02); if (j) { g.fillStyle = c; g.beginPath(); g.ellipse(0, y - a * 0.74, a * 0.2, a * 0.42, 0, 0, VOLTA); g.fill(); g.fillStyle = claro(c, 0.2); g.beginPath(); g.ellipse(-a * 0.05, y - a * 0.78, a * 0.09, a * 0.28, 0, 0, VOLTA); g.fill(); } else { p.bola(0, y - a * 0.72, a * 0.32, c); p.bola(-a * 0.08, y - a * 0.79, a * 0.17, claro(c, 0.2)); } p.fio([[0, y - a * 0.4], [0, y - a * 0.72]], "#b98a5c", 0.02); });
    for (const [i, x] of espalhar(L, 8, r, 0.6).entries()) arvore(x, A * 0.72 + 0.08 * (i % 3), 0.6 + r() * 0.4, [v[0], v[3], verde[2], v[1], v[4]][i % 5], i % 2); p.ate(p.curva(A * 0.82, 0.1, 3, 2.4), verde[2], claro(verde[2], 0.35), 0.022); p.ate(p.curva(A - 0.36, 0.07, 4, 0.7), verde[3]);
    for (const x of espalhar(L, 15, r, 0.8)) p.roda(x, 0.2, () => { const y = A - 0.12 - r() * 0.32, t = 0.045 + r() * 0.03; for (let k = 0; k < 5; k++) p.bola(Math.cos((k / 5) * VOLTA) * t, y + Math.sin((k / 5) * VOLTA) * t, t * 0.62, cl); p.bola(0, y, t * 0.55, v[1]); });
  } },

  baloes: { modulo: 6.8, temas: ["macaron", "branco", "colorido"], pinta(p, { cor, v, claro: cl, r }) {
    const { g, L, A } = p, ceu = claridade(cor) > 0.45 ? cor : claro(cor, 0.45); p.descendo(ceu, claro(ceu, 0.3), claro(ceu, 0.7)); for (const x of espalhar(L, 26, r, 1)) p.roda(x, 0.1, () => p.bola(0, r() * A * 0.7, 0.012 + r() * 0.02, "#ffffff", 0.85));
    for (const [x, y, t] of [[0.02, 0.26, 0.5], [0.35, 0.14, 0.38], [0.66, 0.34, 0.42], [0.86, 0.1, 0.3]]) p.roda(x * L, 1.4, () => p.nuvem(0, A * y, t, "#ffffff", mistura(ceu, "#ffffff", 0.45)));
    /** Um balão de passeio: gomos nas cores, a saia e o cesto. */
    const balao = (x, y, t, cs) => p.roda(x, t * 1.3, () => { g.save(); g.translate(0, y); for (const s of [-1, 1]) p.fio([[s * t * 0.36, t * 0.86], [s * t * 0.17, t * 1.38]], "#8a6a4a", 0.014); g.beginPath(); g.moveTo(-t * 0.3, t * 0.94); g.bezierCurveTo(-t * 0.62, t * 0.56, -t, t * 0.42, -t, -t * 0.08); g.arc(0, -t * 0.08, t, PI, 0); g.bezierCurveTo(t, t * 0.42, t * 0.62, t * 0.56, t * 0.3, t * 0.94); g.closePath(); g.save(); g.clip(); for (let k = 3; k >= 0; k--) { g.fillStyle = cs[k % cs.length]; g.beginPath(); g.ellipse(0, 0, t * (0.16 + k * 0.29), t * 1.25, 0, 0, VOLTA); g.fill(); } g.fillStyle = cs[(0 + 1) % cs.length]; g.fillRect(-t, t * 0.02, t * 2, t * 0.2); for (let k = 0; k < 9; k++) p.bola(-t * 0.92 + k * t * 0.23, t * 0.12, t * 0.05, cl); const d = g.createRadialGradient(-t * 0.35, -t * 0.45, t * 0.1, 0, 0, t * 1.35); d.addColorStop(0, "rgba(255,255,255,.38)"); d.addColorStop(0.5, "rgba(255,255,255,0)"); d.addColorStop(1, "rgba(40,20,70,.22)"); g.fillStyle = d; g.fillRect(-t, -t * 1.2, t * 2, t * 2.4); g.restore(); p.ret(-t * 0.31, t * 0.88, t * 0.62, t * 0.1, cs[0], t * 0.04); p.ret(-t * 0.2, t * 1.34, t * 0.4, t * 0.28, "#c08a52", t * 0.06); p.ret(-t * 0.22, t * 1.31, t * 0.44, t * 0.07, "#9a6838", t * 0.03); g.restore(); });
    const e = Math.min(1, A / 3.6); balao(L * 0.2, A * 0.42, 0.66 * e, [v[0], cl, v[1], v[4]]); balao(L * 0.53, A * 0.26, 0.42 * e, [v[2], v[4], v[2], cl]); balao(L * 0.8, A * 0.48, 0.55 * e, [v[1], v[0], v[4], v[2]]);
    // as bandeirinhas em cima e as nuvens de chão
    const n = Math.max(2, Math.round(L / 1.7)), m = L / n, seta = (x) => 0.1 + 0.3 * (1 - ((((x % m) + m) % m) / m * 2 - 1) ** 2); const pts = []; for (let x = -0.1; x <= L + 0.1; x += 0.05) pts.push([x, seta(x)]); p.fio(pts, cl, 0.02); const q = m / 6; for (let i = 0; i < n * 6; i++) { const x = (i + 0.5) * q; p.forma([[x - q * 0.34, seta(x - q * 0.34)], [x + q * 0.34, seta(x + q * 0.34)], [x, seta(x) + 0.24]], v[i % 5]); }
    for (const [c, b, t] of [[claro(ceu, 0.55), 0.62, 0.62], [mistura(claro(ceu, 0.8), v[1], 0.1), 0.36, 0.56], ["#ffffff", 0.1, 0.5]]) { g.fillStyle = c; g.beginPath(); const k = Math.round(L / 0.72); for (let i = 0; i <= k; i++) { const x = (i * L) / k + (b > 0.5 ? 0.3 : 0), y = A - b + 0.08 * Math.sin((i / k) * VOLTA * 3); g.moveTo(x + t, y + t * 0.6); g.arc(x, y + t * 0.6, t * (0.72 + 0.16 * Math.sin((i / k) * VOLTA * 5)), 0, VOLTA); } g.fill(); }
  } },

  faixas: { modulo: 6.4, temas: ["turbo", "moderno"], pinta(p, { cor, v, claro: cl, escuro: es }) {
    const { g, L, A } = p; p.cheio(cor); const y1 = A * 0.36, y2 = A * 0.72;
    // as faixas de velocidade correm na sala inteira e sobem na diagonal
    const faixa = (y, e, c, sobe = 0.62) => { const a = L * 0.36, b = L * 0.5, c1 = L * 0.8, d = L * 0.94; g.strokeStyle = c; g.lineWidth = e; g.lineJoin = "miter"; g.lineCap = "butt"; g.beginPath(); g.moveTo(-0.5, y); g.lineTo(a, y); g.lineTo(b, y - sobe); g.lineTo(c1, y - sobe); g.lineTo(d, y); g.lineTo(L + 0.5, y); g.stroke(); g.lineJoin = g.lineCap = "round"; };
    p.forma([[0, y2 - 0.1], [L * 0.36, y2 - 0.1], [L * 0.5, y2 - 0.72], [L * 0.8, y2 - 0.72], [L * 0.94, y2 - 0.1], [L, y2 - 0.1], [L, A], [0, A]], v[0]); faixa(y2 - 0.1, 0.2, v[2]); faixa(y2 + 0.1, 0.13, cl); faixa(y2 + 0.24, 0.1, v[1]);
    faixa(y1 + 0.1, 0.07, claro(cor, 0.5), 0.5); faixa(y1 + 0.24, 0.045, claro(cor, 0.5), 0.5);
    // os alvos redondos, as setas e o xadrez de chegada
    const alvo = (x, y, R) => p.roda(x, R + 0.2, () => { for (const [q, c] of [[1.12, es], [1, cl], [0.8, v[1]], [0.58, cl], [0.4, v[0]], [0.18, v[2]]]) p.bola(0, y, R * q, c); for (let k = 0; k < 12; k++) p.bola(Math.cos((k / 12) * VOLTA) * R * 0.9, y + Math.sin((k / 12) * VOLTA) * R * 0.9, R * 0.045, v[0]); }); alvo(L * 0.13, A * 0.36, Math.min(0.62, A * 0.17)); alvo(L * 0.665, A * 0.2, Math.min(0.36, A * 0.1));
    for (let k = 0; k < 4; k++) { const x = L * 0.3 + k * 0.26, y = A * 0.33, t = 0.24; p.forma([[x, y - t], [x + 0.13, y - t], [x + 0.13 + t * 0.7, y], [x + 0.13, y + t], [x, y + t], [x + t * 0.7, y]], [v[1], v[2], cl, v[0]][k]); }
    for (let k = 0; k < 3; k++) p.forma([[L * (0.56 + k * 0.075), y2 + 0.14], [L * (0.56 + k * 0.075) + 0.2, y2 + 0.14], [L * (0.56 + k * 0.075) + 0.02, A - 0.42], [L * (0.56 + k * 0.075) - 0.18, A - 0.42]], [v[2], cl, v[1]][k]);
    const pneu = (x, y, R) => p.roda(x, R + 0.1, () => { p.bola(0, y, R, es); for (let k = 0; k < 14; k++) { const a = (k / 14) * VOLTA; p.fio([[Math.cos(a) * R, y + Math.sin(a) * R], [Math.cos(a) * R * 1.1, y + Math.sin(a) * R * 1.1]], es, 0.07); } p.bola(0, y, R * 0.64, cl); p.bola(0, y, R * 0.52, v[2]); for (let k = 0; k < 5; k++) p.bola(Math.cos((k / 5) * VOLTA) * R * 0.34, y + Math.sin((k / 5) * VOLTA) * R * 0.34, R * 0.1, es); p.bola(0, y, R * 0.13, es); }); pneu(L * 0.88, A * 0.32, Math.min(0.42, A * 0.12)); pneu(L * 0.24, A - 0.62, 0.24);
    const t = L / Math.round(L / 0.15); p.xadrez(0, 0, Math.round(L / t), 2, t, es, "#ffffff"); p.ret(0, t * 2, L, 0.06, v[1]); p.listras(0, A - 0.26, L, 0.26, v[2], es, L / Math.round(L / 0.36) / 2, 0.75); p.ret(0, A - 0.3, L, 0.05, cl);
  } },

  faiscas: { modulo: 6.6, temas: ["faisca", "preto"], pinta(p, { cor, v, claro: cl, escuro: es }) {
    const { g, L, A } = p, f2 = claro(cor, 0.12), f3 = escuro(cor, 0.22); p.cheio(cor); p.forma([[0, 0], [L * 0.42, 0], [L * 0.24, A], [0, A]], f3); p.forma([[L * 0.7, 0], [L, 0], [L, A], [L * 0.52, A]], f2);
    p.roda(0, 1.6, () => p.forma([[-0.6, 0], [0.01, 0], [0.01, A], [-0.6, A]], f2)); // a emenda: as duas chapas se encontram na beira
    // os sóis de meia esfera, com os aros
    const sol = (x, y, R, c, c2) => p.roda(x, R * 1.7, () => { for (const [q, e, k] of [[1.58, 0.03, c2], [1.38, 0.05, mistura(c, cor, 0.35)], [1.2, 0.03, cl]]) p.aro(0, y, R * q, k, e); p.bola(0, y, R, c); g.save(); g.beginPath(); g.arc(0, y, R, 0, VOLTA); g.clip(); g.fillStyle = c2; g.beginPath(); g.moveTo(-R, y); g.lineTo(R, y); g.lineTo(R, y + R); g.lineTo(-R, y + R); g.fill(); g.fillStyle = es; for (let k = 0; k < 4; k++) g.fillRect(-R, y + R * (0.16 + k * 0.22), R * 2, R * 0.09); g.restore(); }), E = Math.min(1, A / 3.8); sol(L * 0.17, A * 0.36, 0.62 * E, v[1], v[0]); sol(L * 0.74, A * 0.6, 0.5 * E, v[0], v[2]); sol(L * 0.52, A * 0.16, 0.24 * E, v[2], v[1]);
    // os raios de corte
    const raio = (x, y, s, c, gira = 0) => p.roda(x, s, () => { g.save(); g.translate(0, y); g.rotate(gira); const q = [[0.12, -0.62], [-0.32, 0.1], [-0.03, 0.1], [-0.18, 0.62], [0.36, -0.12], [0.06, -0.12], [0.34, -0.62]].map(([a, b]) => [a * s, b * s]); p.forma(q.map(([a, b]) => [a + 0.06, b + 0.05]), es); p.forma(q, c, es, 0.03); g.restore(); }); raio(L * 0.4, A * 0.52, 1.3 * E, v[1], 0.12); raio(L * 0.92, A * 0.27, 0.85 * E, v[0], -0.1); raio(L * 0.6, A * 0.42, 0.5 * E, cl, 0.3);
    for (const [x, y, n, c] of [[0.28, 0.1, 5, v[1]], [0.8, 0.13, 4, v[2]], [0.04, 0.68, 4, v[0]]]) for (let k = 0; k < n; k++) p.roda(x * L + k * 0.2, 0.3, () => p.forma([[0, A * y], [0.09, A * y], [0.0, A * y + 0.24], [-0.09, A * y + 0.24]], c)); for (const [x, y] of [[0.35, 0.82], [0.63, 0.76]]) for (let i = 0; i < 5; i++) for (let j = 0; j < 3; j++) p.bola(x * L + i * 0.12, A * y + j * 0.12, 0.026, j === 1 ? v[1] : claro(cor, 0.35));
    p.ret(0, 0, L, 0.12, es); p.ret(0, 0.12, L, 0.045, v[1]); p.listras(0, A - 0.3, L, 0.3, v[1], es, L / Math.round(L / 0.42) / 2, 0.8); p.ret(0, A - 0.34, L, 0.05, v[0]);
  } },

  /* ------------------------------------------------ os primeiros temas */
};
ARTES.espaco = ARTES.orbitas;

const gavetas = new Map(), gaveta = (n) => { if (!gavetas.has(n)) gavetas.set(n, new Map()); return gavetas.get(n); };
/** Guarda as últimas pinturas de cada `lugar` (o papel, o piso, o teto): trocar o piso não expulsa o papel. A que sai da lista continua inteira enquanto a sala a usa (pinturas.js). */
export function guardar(k, faz, maximo = 26, lugar = "geral") { const l = gaveta(lugar), t = registrar(l.get(k) || faz()); l.delete(k); l.set(k, t); while (l.size > maximo) { const [a, b] = l.entries().next().value; l.delete(a); expulsar(b); } return t; }
/** O navegador apagou as pinturas: joga fora todas, e quem pedir pinta de novo. */
export function esquecerMurais() { gavetas.clear(); grao = null; }
export const texturaDe = (T, c, repete) => { const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = folego.anisotropia; if (repete) { t.wrapS = T.RepeatWrapping; t.repeat.set(repete, 1); } return t; };
/** O módulo pintado de um mural, em canvas: `larg` e `alt` em metros. */
const TODAS = { ...ARTES, ...PAPEIS, ...PAPEIS_DE_FESTA, ...PAPEIS_DE_FORMAS };
/** O grão do papel e a luz do teto caindo na parede: tiram a cara de desenho de computador. */
let grao = null;
function acabar({ g, L, A, c }) {
  if (!grao) { grao = document.createElement("canvas"); grao.width = grao.height = 192; const q = grao.getContext("2d"), d = q.createImageData(192, 192), r = sorte(91); for (let i = 0; i < d.data.length; i += 4) { const v = r() < 0.5 ? 0 : 255; d.data[i] = d.data[i + 1] = d.data[i + 2] = v; d.data[i + 3] = r() * 15; } q.putImageData(d, 0, 0); }
  const l = g.createLinearGradient(0, 0, 0, A); l.addColorStop(0, "rgba(255,255,255,.1)"); l.addColorStop(0.3, "rgba(255,255,255,0)"); l.addColorStop(0.82, "rgba(12,8,40,0)"); l.addColorStop(1, "rgba(12,8,40,.16)"); g.fillStyle = l; g.fillRect(0, 0, L, A); g.save(); g.setTransform(1, 0, 0, 1, 0, 0); g.fillStyle = g.createPattern(grao, "repeat"); g.fillRect(0, 0, c.width, c.height); g.restore();
}
/** Um módulo do papel de parede: `op` = { cores (no lugar das tintas do tema), maximo (px) }. */
export function telaDoMural(tipo, larg, alt, cor, tema, semente = 3, { cores = null, maximo = folego.mural } = {}) {
  const r = sorte(semente * 97 + 5), p = pincel(larg, alt, maximo, r), t = tintasDe(tema); TODAS[tipo].pinta(p, { ...t, v: cores && cores.length ? Array.from({ length: 5 }, (_, i) => cores[i % cores.length]) : t.v, cor, r }); acabar(p); return p.c;
}
/**
 * A pintura de uma parede de `larg` x `alt` m, com a cor dela de fundo: o módulo se repete um número inteiro
 * de vezes, começa e termina na mesma fase em todas as paredes, e o horizonte fica na mesma altura.
 * `op`: { escala (0,5 a 2), sobe (m; o que descobre vira barrado ou testeira lisa), cores, leve (serve a que já foi pintada, de outro comprimento) }.
 */
export function mural(T, tipo, larg, alt, cor, semente = 3, tema = "selva", { escala = 1, sobe = 0, cores = null, leve = false } = {}) {
  const a = TODAS[tipo]; if (!a) return guardar(`lisa|${cor}`, () => { const c = document.createElement("canvas"); c.width = c.height = 4; const g = c.getContext("2d"); g.fillStyle = cor; g.fillRect(0, 0, 4, 4); return texturaDe(T, c); });
  // de 10 em 10 cm: arrastar a parede não pinta tudo de novo a cada passo
  const e = Math.min(2, Math.max(0.5, Number(escala) || 1)), s = Math.min(alt * 0.6, Math.max(-alt * 0.6, Number(sobe) || 0)), n = Math.max(1, Math.round(larg / (a.modulo * e))), l = Math.max(1, Math.round((larg / n) * 10) / 10), h = Math.max(1, Math.round(alt * 10) / 10);
  // arrastando, serve a que já foi pintada noutro comprimento, mas com a MESMA cara: a parede nunca pega as tintas nem o tamanho do papel de outra
  const cara = ["mural", tipo, h, n, cor, tema, semente % 4, e, s.toFixed(2), (cores || []).join()].join("|") + "|", papeis = gaveta("papel"); if (leve) { const k = [...papeis.keys()].reverse().find((q) => q.startsWith(cara)); if (k) return papeis.get(k); }
  return guardar(cara + l, () => { const t = telaDoMural(tipo, l / e, h / e, cor, tema, semente % 4, { cores }); return texturaDe(T, s ? deslocar(t, s / h) : t, n); }, 16, "papel");
}
/** O papel subido ou descido na parede: a faixa que aparece leva a cor da beira dele e um filete. */
export function deslocar(t, f) {
  const c = document.createElement("canvas"); c.width = t.width; c.height = t.height; const g = c.getContext("2d"), d = Math.round(f * t.height), m = document.createElement("canvas"); m.width = m.height = 1; m.getContext("2d").drawImage(t, 0, f > 0 ? t.height * 0.93 : 0, t.width, t.height * 0.07, 0, 0, 1, 1); const [r, v, b] = m.getContext("2d").getImageData(0, 0, 1, 1).data;
  g.drawImage(t, 0, -d); g.fillStyle = `rgb(${r},${v},${b})`; const y = d > 0 ? t.height - d : 0, a = Math.abs(d), e = Math.max(3, t.height * 0.008); g.fillRect(0, y, t.width, a); g.fillStyle = "rgba(255,255,255,.75)"; g.fillRect(0, d > 0 ? y : a - e, t.width, e); g.fillStyle = "rgba(10,8,30,.16)"; g.fillRect(0, d > 0 ? y + e : a, t.width, e * 1.4); return c;
}
/** A biblioteca: { chave: { nome, temas, modulo, pinta } }. */
export const MURAIS = Object.fromEntries(Object.entries(TODAS).map(([k, a]) => [k, { nome: NOMES[k] || k, temas: a.temas || [], modulo: a.modulo, pinta: a.pinta }]));
/** Os papéis de parede de um tema: o dele primeiro, depois os outros que combinam. */
export const muraisDo = (tema) => { const m = (TEMAS[tema] || {}).mural; return [...new Set([...(m ? [m] : []), ...Object.keys(MURAIS).filter((k) => MURAIS[k].temas.includes(tema))])]; };
