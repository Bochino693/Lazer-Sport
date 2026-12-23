/* ======================================================================
   O PISO da sala no Arquiteto 3D: a cor do tema com um desenho por cima,
   que acompanha o projeto: os círculos caem nos vãos livres, a ruazinha
   segue o caminho de quem anda da porta até o fundo, a segunda cor
   contorna os brinquedos.

   Medidas em metro, na planta da sala (x para a direita, z para a frente).
   ====================================================================== */
import { criarChao } from "./passeio.js";
import { claridade, guardar, mistura, pincel, sorte, texturaDe, tintasDe } from "./murais.js";
import { folego } from "./folego.js";

const PI = Math.PI, VOLTA = PI * 2;
export const DESENHOS_DO_PISO = { liso: "Liso", ondas: "Contorno dos brinquedos", circulos: "Círculos", curvas: "Ondas grandes", caminho: "Ruazinha", bolas: "Bolas", terrazzo: "Granilite", xadrez: "Xadrez", hexagonos: "Colmeia" };

/** O que está livre no chão: `vaos` [{ x, z, r }] do maior para o menor e `ruas` [[[x, z], ...]] da porta para o fundo, pelo meio dos corredores. */
export function livreNoChao(doc, catalogo) {
  const ch = criarChao(doc, catalogo || { itens: [], areas: {} }), { nx, nz, g, livre, sala: s } = ch, N = nx * nz, d = new Float32Array(N); for (let n = 0; n < N; n++) d[n] = livre[n] ? 1e6 : 0;
  // a distância de cada ponto livre até a coisa mais perto (duas passadas)
  const de = (n, m, v) => { if (d[m] + v < d[n]) d[n] = d[m] + v; }, R2 = Math.SQRT2; for (let k = 0; k < nz; k++) for (let i = 0; i < nx; i++) { const n = k * nx + i; if (!d[n]) continue; if (!i || !k || i === nx - 1 || k === nz - 1) { d[n] = Math.min(d[n], 1); } if (i) de(n, n - 1, 1); if (k) { de(n, n - nx, 1); if (i) de(n, n - nx - 1, R2); if (i < nx - 1) de(n, n - nx + 1, R2); } }
  for (let k = nz - 1; k >= 0; k--) for (let i = nx - 1; i >= 0; i--) { const n = k * nx + i; if (!d[n]) continue; if (i < nx - 1) de(n, n + 1, 1); if (k < nz - 1) { de(n, n + nx, 1); if (i < nx - 1) de(n, n + nx + 1, R2); if (i) de(n, n + nx - 1, R2); } }
  const vaos = [], ordem = [...Array(N).keys()].filter((n) => d[n] * g > 0.45).sort((a, b) => d[b] - d[a]); for (const n of ordem) { const [x, z] = ch.ponto(n), r = Math.min(1.45, d[n] * g + 0.2); if (vaos.every((q) => Math.hypot(q.x - x, q.z - z) > q.r + r * 0.92)) vaos.push({ x, z, r }); if (vaos.length > 13) break; }
  const porta = s.portas[0], ruas = [], ini = porta ? ch.perto(porta.meio[0] + porta.lado.n[0] * 0.6, porta.meio[1] + porta.lado.n[1] * 0.6) : ch.perto((s.x0 + s.x1) / 2, s.z1 - 0.6);
  if (ini >= 0) {
    // do ponto da porta para todos: andar no meio do corredor custa menos do que raspar nos brinquedos
    const custo = new Float32Array(N).fill(1e9), pai = new Int32Array(N).fill(-1), baldes = [[ini]]; custo[ini] = 0; for (let b = 0; b < baldes.length; b++) for (const n of baldes[b] || []) { if (Math.floor(custo[n]) < b) continue; const i = n % nx, k = (n - i) / nx; for (const [di, dk, v] of [[1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1], [1, 1, R2], [1, -1, R2], [-1, 1, R2], [-1, -1, R2]]) { const ii = i + di, kk = k + dk; if (ii < 0 || kk < 0 || ii >= nx || kk >= nz) continue; const m = kk * nx + ii; if (!livre[m]) continue; const c = custo[n] + v * (1 + 2.6 / Math.max(0.5, d[m] * g * 2.2)); if (c < custo[m] - 1e-4) { custo[m] = c; pai[m] = n; const q = Math.floor(c); (baldes[q] = baldes[q] || []).push(m); } } }
    const usado = new Set(), fins = vaos.map((q) => ch.perto(q.x, q.z)).filter((n) => n >= 0 && pai[n] >= 0).sort((a, b) => custo[b] - custo[a]); for (const f of fins) { const c = []; let n = f; while (n >= 0 && !usado.has(n)) { c.push(n); n = pai[n]; } if (n >= 0) c.push(n); if (c.length * g < (ruas.length ? 2.6 : 1.5)) continue; c.forEach((q) => usado.add(q)); const p = c.reverse().map((q) => ch.ponto(q)); ruas.push(p.map((_, i) => { let x = 0, z = 0, t = 0; const v = Math.min(5, i, p.length - 1 - i); for (let q = i - v; q <= i + v; q++) { x += p[q][0]; z += p[q][1]; t++; } return [x / t, z / t]; })); if (ruas.length > 3) break; }
  }
  return { vaos, ruas, porta };
}

/** Cada desenho: (p, c) => {}; c = { cor, cor2, v, claro, escuro, r, x0, z0, L, C, livre, contorno(cor, folga) }. */
const DESENHO = {
  liso() {}, ondas(p, c) { c.contorno(c.cor2, 0); },
  circulos(p, c) {
    const { g } = p, base = [c.cor2, ...c.v]; c.contorno(c.cor2, 0);
    for (const [i, q] of c.livre.vaos.entries()) { const a = c.manso(base[(i + 1) % base.length]), b = c.manso(base[(i + 3) % base.length]), R = q.r; for (const [t, k] of i % 2 ? [[1, a], [0.86, c.cor], [0.72, a], [0.6, c.claro], [0.36, b]] : [[1, a], [0.92, c.cor], [0.84, b], [0.52, c.cor], [0.42, a], [0.16, c.claro]]) p.bola(q.x, q.z, R * t, k); const n = Math.max(8, Math.round(R * 14)); if (i % 2 === 0) for (let k = 0; k < n; k++) p.bola(q.x + Math.cos((k / n) * VOLTA) * R * 0.68, q.z + Math.sin((k / n) * VOLTA) * R * 0.68, R * 0.045, c.claro); else for (let k = 0; k < 4; k++) p.aro(q.x, q.z, R * 0.79, c.claro, R * 0.05, 1, (k * PI) / 2 + 0.25, (k * PI) / 2 + 1.1); } void g;
  },
  curvas(p, c) {
    const { g } = p, { L, C, x0, z0 } = c, dir = L >= C, comp = dir ? L : C, larg = dir ? C : L, y = (t, base, amp, f) => larg * base + amp * Math.sin((t / comp) * VOLTA * Math.max(1, comp / 11) + f) + amp * 0.4 * Math.sin((t / comp) * VOLTA * Math.max(1.6, comp / 6) + f * 1.7), A = Math.min(1.1, larg * 0.13);
    const faixa = (b0, b1, f0, f1, cor, fio) => { const a = [], b = []; for (let t = -0.2; t <= comp + 0.2; t += 0.1) { a.push([t, y(t, b0, A, f0)]); b.push([t, y(t, b1, A, f1)]); } const em = ([t, q]) => (dir ? [x0 + t, z0 + q] : [x0 + q, z0 + t]); p.forma([...a, ...b.reverse()].map(em), cor); if (fio) for (const l of [a, b]) p.fio(l.map(em), fio, 0.045); };
    faixa(0.62, 1.4, 0.4, 0.4, c.cor2); faixa(0.5, 0.62, 0.15, 0.4, c.manso(c.v[0], 0.3)); faixa(0.44, 0.475, 0.05, 0.1, c.claro); faixa(-0.4, 0.14, 2.2, 2.4, c.manso(c.v[1], 0.42)); faixa(0.17, 0.2, 2.5, 2.55, c.claro); void g;
    for (const [i, q] of c.livre.vaos.slice(0, 5).entries()) { if (q.r < 0.75) continue; const a = c.manso(c.v[(i + 2) % c.v.length], 0.12), R = Math.min(1, q.r) * 0.72; p.bola(q.x, q.z, R, c.claro); p.bola(q.x, q.z, R * 0.86, a); p.bola(q.x, q.z, R * 0.6, c.claro); p.bola(q.x, q.z, R * 0.44, a); }
  },
  caminho(p, c) {
    const { g } = p, pista = mistura(c.escuro, "#4a4f5c", 0.3), l = 1.16; c.contorno(c.cor2, 0); const traca = (r, cor, e, traco = []) => { g.strokeStyle = cor; g.lineWidth = e; g.setLineDash(traco); g.beginPath(); r.forEach(([x, z], i) => { if (!i) g.moveTo(x, z); else { const q = r[i - 1]; g.quadraticCurveTo(q[0], q[1], (q[0] + x) / 2, (q[1] + z) / 2); } }); if (r.length) g.lineTo(...r[r.length - 1]); g.stroke(); g.setLineDash([]); };
    const { ruas, porta } = c.livre, fins = ruas.map((r) => r[r.length - 1]), vinda = porta && ruas[0] ? [porta.meio[0] - porta.lado.n[0] * 0.3, porta.meio[1] - porta.lado.n[1] * 0.3] : null, todas = ruas.map((r, i) => (!i && vinda ? [vinda, ...r] : r)), bola = (q, R) => Math.min(R, 0.98);
    for (const [cor, a] of [[mistura(c.cor, "#ffffff", 0.35), 0.3], [c.claro, 0.15], [pista, 0]]) { for (const r of todas) traca(r, cor, l + a); for (const q of fins) p.bola(q[0], q[1], bola(q, 1) + a / 2, cor); } for (const r of todas) traca(r, c.claro, 0.075, [0.34, 0.26]);
    for (const [i, q] of fins.entries()) { const R = bola(q, 1); p.bola(q[0], q[1], R - 0.12, pista); p.aro(q[0], q[1], R - 0.17, c.claro, 0.05); p.bola(q[0], q[1], R * 0.52, c.manso(c.v[i % c.v.length], 0.06)); p.bola(q[0], q[1], R * 0.4, c.claro); p.bola(q[0], q[1], R * 0.28, c.manso(c.v[(i + 1) % c.v.length], 0.06)); }
    // a faixa de pedestre na porta
    if (porta) { const { n, u } = porta.lado, m = porta.meio, k = Math.max(3, Math.round(l / 0.24)); g.save(); g.fillStyle = pista; for (const [a, b, e] of [[l / 2 + 0.02, 1.15, pista]]) { g.beginPath(); for (const [q, w] of [[-a, 0.5], [a, 0.5], [a, b], [-a, b]]) g.lineTo(m[0] + u[0] * q + n[0] * w, m[1] + u[1] * q + n[1] * w); g.fillStyle = e; g.fill(); } g.fillStyle = c.claro; for (let i = 0; i < k; i++) { const q = -l / 2 + ((i + 0.22) * l) / k, t = (l / k) * 0.56; g.beginPath(); for (const [a, b] of [[q, 0.56], [q + t, 0.56], [q + t, 1.1], [q, 1.1]]) g.lineTo(m[0] + u[0] * a + n[0] * b, m[1] + u[1] * a + n[1] * b); g.fill(); } g.restore(); }
  },
  bolas(p, c) { // as grandes primeiro, as miúdas preenchem o que sobra
    const postos = (n, k) => (n < k.L * k.C * 0.1 ? 0.42 + k.r() * 0.34 : n < k.L * k.C * 0.45 ? 0.19 + k.r() * 0.16 : 0.06 + k.r() * 0.09);
    c.contorno(c.cor2, 0); const postas = [], quer = Math.min(420, Math.round(c.L * c.C * 1.9)); for (let i = 0; i < quer * 6 && postas.length < quer; i++) { const R = postos(postas.length, c), x = c.x0 + c.r() * c.L, z = c.z0 + c.r() * c.C; if (postas.some((q) => Math.hypot(q[0] - x, q[1] - z) < q[2] + R + 0.14)) continue; postas.push([x, z, R]); const cor = c.manso(c.v[postas.length % c.v.length], 0.22); if (R > 0.38) { p.bola(x, z, R, cor); p.bola(x, z, R * 0.76, c.claro); p.bola(x, z, R * 0.56, cor); } else if (postas.length % 3 === 0) p.aro(x, z, R * 0.84, c.claro, R * 0.3); else p.bola(x, z, R, cor); }
  },
  terrazzo(p, c) {
    const { g } = p, n = Math.min(26000, Math.round(c.L * c.C * 62)), tons = [c.escuro, ...c.v.map((x) => c.manso(x, 0.08)), c.escuro, mistura(c.cor, c.escuro, 0.35)]; for (let i = 0; i < n; i++) { const x = c.x0 + c.r() * c.L, z = c.z0 + c.r() * c.C, t = 0.012 + c.r() ** 2 * 0.05, a0 = c.r() * VOLTA, q = 4 + Math.floor(c.r() * 3); g.fillStyle = tons[i % tons.length]; g.beginPath(); for (let k = 0; k < q; k++) { const a = a0 + (k / q) * VOLTA, s = t * (0.65 + 0.35 * ((i * (k + 3)) % 5) / 4); g.lineTo(x + Math.cos(a) * s, z + Math.sin(a) * s); } g.fill(); } c.contorno(c.cor2, 0);
  },
  xadrez(p, c) {
    const t = 0.8, n = Math.ceil(c.L / t) + 1, m = Math.ceil(c.C / t) + 1; for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) { const x = c.x0 + i * t, z = c.z0 + j * t; if ((i + j) % 2) p.ret(x, z, t, t, c.cor2); } for (let i = 0; i <= n; i++) for (let j = 0; j <= m; j++) { const x = c.x0 + i * t, z = c.z0 + j * t, s = 0.11; p.forma([[x, z - s], [x + s, z], [x, z + s], [x - s, z]], c.manso(c.v[(i + j * 2) % c.v.length], 0.1), c.claro, 0.018); }
  },
  hexagonos(p, c) {
    const t = 0.52, dx = t * Math.sqrt(3), dz = t * 1.5, vivos = [c.cor2, c.manso(c.v[0], 0.12), c.claro, c.manso(c.v[3 % c.v.length], 0.12)], vao = mistura(c.cor, claridade(c.cor) > 0.5 ? "#000000" : "#ffffff", 0.16); for (let j = -1, z = c.z0; z < c.z0 + c.C + t; z += dz, j++) for (let x = c.x0 + (j % 2 ? dx / 2 : 0); x < c.x0 + c.L + dx; x += dx) { const s = c.r(), perto = c.livre.vaos.some((q) => Math.hypot(q.x - x, q.z - z) < q.r * 1.05), cor = perto && s < 0.62 ? vivos[Math.floor(c.r() * vivos.length)] : s < 0.05 ? c.cor2 : c.cor; p.forma(Array.from({ length: 6 }, (_, k) => [x + Math.sin((k * PI) / 3) * t * 0.985, z + Math.cos((k * PI) / 3) * t * 0.985]), cor, vao, 0.014); } c.contorno(c.cor2, -0.28, 0.07);
  },
};

/**
 * O chão pintado: { textura, x0, z0, L, C } (a textura cobre a caixa da sala). `piso`: { cor, cor2, desenho, tipo };
 * `manchas`: os brinquedos que ganham contorno [{ x, z, w, d, r, folga }]; `livre`: () => o que livreNoChao devolve.
 */
export function desenharPiso(T, { contorno, piso, manchas, tema, livre }) {
  const xs = contorno.map((q) => q[0]), zs = contorno.map((q) => q[1]), x0 = Math.min(...xs), z0 = Math.min(...zs), L = Math.max(...xs) - x0, C = Math.max(...zs) - z0, vaos = ["circulos", "curvas", "caminho", "hexagonos"].includes(piso.desenho) ? livre() : { vaos: [], ruas: [] }, f3 = (q) => q.map((v) => Math.round(v * 100) / 100);
  const k = JSON.stringify(["piso", f3([x0, z0, L, C]), piso, tema, piso.desenho === "liso" ? 0 : manchas.map((m) => f3([m.x, m.z, m.w, m.d, m.r])), vaos.vaos.map((q) => f3([q.x, q.z, q.r])), vaos.ruas.length]);
  return { textura: guardar(k, () => texturaDe(T, pintar()), 4, "piso"), x0, z0, L, C };
  function pintar() {
    const r = sorte(11), p = pincel(L, C, folego.piso, r, 150), { g } = p, t = tintasDe(tema); g.translate(-x0, -z0); g.fillStyle = piso.cor; g.fillRect(x0, z0, L, C);
    /** O contorno redondo de cada brinquedo com uma onda larga: o desenho de piso da casa. `fio` > 0: só a linha. */
    const contornar = (cor, mais, fio = 0) => { for (const m of manchas) { const pts = [], f = m.folga + mais, n = 56, fase = (m.x + m.z) * 1.7, s = Math.sin((m.r * PI) / 180), q = Math.cos((m.r * PI) / 180); for (let i = 0; i < n; i++) { const a = (i / n) * VOLTA, ca = Math.cos(a), sa = Math.sin(a), e = 0.42, o = 1 + 0.06 * Math.sin(a * 3 + fase) + 0.035 * Math.sin(a * 5 + fase * 2), ux = Math.sign(ca) * Math.abs(ca) ** e * (m.w / 2 + f) * o, uz = Math.sign(sa) * Math.abs(sa) ** e * (m.d / 2 + f) * o; pts.push([m.x + ux * q + uz * s, m.z - ux * s + uz * q]); } g.beginPath(); pts.forEach((a, i) => { const b = pts[(i + 1) % n], w = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]; if (i) g.quadraticCurveTo(a[0], a[1], w[0], w[1]); else g.moveTo(w[0], w[1]); }); const a = pts[0], b = pts[1]; g.quadraticCurveTo(a[0], a[1], (a[0] + b[0]) / 2, (a[1] + b[1]) / 2); if (fio) { g.strokeStyle = cor; g.lineWidth = fio; g.stroke(); } else { g.fillStyle = cor; g.fill(); } } };
    DESENHO[piso.desenho in DESENHO ? piso.desenho : "liso"](p, { ...t, cor: piso.cor, cor2: piso.cor2, r, x0, z0, L, C, livre: vaos, contorno: contornar, manso: (c, f = 0.16) => mistura(c, piso.cor, f) });
    // o material por cima: a junta do porcelanato, a régua da madeira ou o grão do vinílico
    if (piso.tipo === "porcelanato") { g.fillStyle = "rgba(0,0,0,.13)"; for (let x = 0; x < L; x += 0.8) g.fillRect(x0 + x, z0, 0.008, C); for (let z = 0; z < C; z += 0.8) g.fillRect(x0, z0 + z, L, 0.008); } else if (piso.tipo === "madeira") for (let z = 0, i = 0; z < C; z += 0.18, i++) { g.fillStyle = `rgba(60,30,0,${0.03 + r() * 0.1})`; g.fillRect(x0, z0 + z, L, 0.18); g.fillStyle = "rgba(40,20,0,.22)"; g.fillRect(x0, z0 + z, L, 0.01); for (let x = (i % 3) * 0.5; x < L; x += 1.5) g.fillRect(x0 + x, z0 + z, 0.01, 0.18); } else for (let i = 0; i < 6000; i++) { g.fillStyle = r() < 0.5 ? "rgba(255,255,255,.06)" : "rgba(0,0,0,.05)"; g.fillRect(x0 + r() * L, z0 + r() * C, 0.02, 0.02); }
    return p.c;
  }
}
