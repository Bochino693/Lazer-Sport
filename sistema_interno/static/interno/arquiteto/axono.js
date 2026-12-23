/* ======================================================================
   A AXONOMETRIA em vetor das pranchas do Arquiteto 3D: as peças de uma
   estrutura (o modelo de execucao.js) projetadas no papel, do fundo para a
   frente. O mesmo projetor serve de perspectiva técnica (giro 32, altura
   26), de vista de frente ou de lado (altura 0) e de planta (altura 90),
   sempre em metros: quem chama escolhe a escala.

   Só cálculo, sem three.js: a prancha sai igual em qualquer computador,
   nítida em qualquer ampliação.
   ====================================================================== */
import { ESPORTES, linhasDoCampo } from "./casa.js";
import { desenharDaPele } from "./axono-peles.js";
import { CESTA_NA_TELA, medidasDoTelao } from "./parque.js";
import { MUNDO } from "./materiais.js";
import { desenharDoMundo, volumeDoMundo } from "./axono-mundo.js";

const RAD = Math.PI / 180;
const misturar = (a, b, f) => { const q = (c) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16)), x = q(a), y = q(b); return "#" + x.map((v, i) => Math.round(v + (y[i] - v) * f).toString(16).padStart(2, "0")).join(""); };
export const claro = (c, f) => misturar(c, "#ffffff", f);
export const escuro = (c, f) => misturar(c, "#000000", f);
const hexa = (c) => (/^#[0-9a-f]{6}$/i.test(c || "") ? c : /^#[0-9a-f]{3}$/i.test(c || "") ? "#" + c.slice(1).replace(/./g, "$&$&") : "#94a3b8");

export class Projetor {
  /** `giro`: para que lado se olha (0 = de frente, para o fundo); `altura`: 0 de frente, 90 de cima. */
  constructor(giro = 32, altura = 26) {
    const g = giro * RAD, a = altura * RAD;
    this.dir = [Math.cos(g), 0, -Math.sin(g)]; // o x do papel
    this.cima = [-Math.sin(g) * Math.sin(a), Math.cos(a), -Math.cos(g) * Math.sin(a)];
    this.olho = [Math.sin(g) * Math.cos(a), Math.sin(a), Math.cos(g) * Math.cos(a)]; // aponta para quem olha
    this.itens = [];
    this.x0 = this.y0 = 1e9; this.x1 = this.y1 = -1e9;
  }
  /** O ponto no papel (m, y para baixo). */
  p([x, y, z]) { const u = x * this.dir[0] + y * this.dir[1] + z * this.dir[2], v = -(x * this.cima[0] + y * this.cima[1] + z * this.cima[2]); if (u < this.x0) this.x0 = u; if (u > this.x1) this.x1 = u; if (v < this.y0) this.y0 = v; if (v > this.y1) this.y1 = v; return [u, v]; }
  fundo([x, y, z]) { return x * this.olho[0] + y * this.olho[1] + z * this.olho[2]; }
  _por(prof, ops) { this.itens.push({ prof, ops }); }
  /** A face vira para quem olha? (a normal vem da ordem dos pontos) */
  luz(n) { return 0.5 + 0.5 * (n[1] * 0.75 + n[0] * 0.2 + n[2] * 0.4); }
  face(pts, cor, o = {}) {
    const c = [0, 1, 2].map((i) => pts.reduce((s, p) => s + p[i], 0) / pts.length);
    this._por(this.fundo(c) + (o.frente || 0), [{ pts: pts.map((p) => this.p(p)), fechar: true, fundo: cor, cor: o.linha === null ? null : o.linha || escuro(cor, 0.45), esp: o.esp || 0.1, op: o.op }]);
  }
  linha3(pts, cor, esp, o = {}) { const m = pts[Math.floor(pts.length / 2)]; this._por(this.fundo(m) + (o.frente || 0), [{ pts: pts.map((p) => this.p(p)), cor, esp, redonda: true, traco: o.traco }]); }
  caixa(q, y, h, cor, o = {}) {
    // q: os quatro cantos no chão, em volta
    const N = q.length, sobe = (p, v) => [p[0], y + v, p[1]];
    let area = 0; for (let i = 0; i < N; i++) { const a = q[i], b = q[(i + 1) % N]; area += a[0] * b[1] - b[0] * a[1]; }
    const s = area > 0 ? 1 : -1;
    for (let i = 0; i < N; i++) {
      const a = q[i], b = q[(i + 1) % N], n = [s * (b[1] - a[1]), 0, -s * (b[0] - a[0])], L = Math.hypot(n[0], n[2]) || 1, nn = n.map((v) => v / L);
      if (nn[0] * this.olho[0] + nn[2] * this.olho[2] <= 0.001) continue;
      const partes = Math.max(1, Math.min(12, Math.round(L / 1.1)));
      for (let k = 0; k < partes; k++) { const e = (t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t], u = e(k / partes), v = e((k + 1) / partes); this.face([sobe(u, 0), sobe(v, 0), sobe(v, h), sobe(u, h)], misturar(escuro(cor, 0.22), cor, this.luz(nn)), { ...o, linha: partes > 1 ? null : o.linha }); }
      if (partes > 1 && o.linha !== null) { this.linha3([sobe(a, 0), sobe(b, 0)], o.linha || escuro(cor, 0.45), 0.1); }
    }
    if (this.olho[1] > 0.02) this.face(q.map((p) => sobe(p, h)), claro(cor, 0.12), o);
  }
  tubo(a, b, dia, cor, o = {}) {
    const L = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]), n = Math.max(1, Math.round(L / 0.55)), em = (t) => [0, 1, 2].map((i) => a[i] + (b[i] - a[i]) * t);
    for (let k = 0; k < n; k++) {
      const p = em(k / n), q = em((k + 1) / n), u = this.p(p), v = this.p(q), curto = Math.hypot(u[0] - v[0], u[1] - v[1]) < dia * 0.3;
      const prof = this.fundo(em((k + 0.5) / n)) + dia;
      if (curto) { if (k === n - 1 || k === 0) this._por(prof, [{ circ: u, r: dia / 2, fundo: cor, cor: escuro(cor, 0.5), esp: 0.1 }]); continue; }
      this._por(prof, [{ pts: [u, v], cor: escuro(cor, 0.5), esp: 0, grosso: dia, borda: 0.2 }, { pts: [u, v], cor, esp: 0, grosso: dia }, { pts: [u, v].map(([x, y]) => [x - dia * 0.16 * Math.abs((v[1] - u[1]) / Math.hypot(v[0] - u[0], v[1] - u[1])), y - dia * 0.16 * Math.abs((v[0] - u[0]) / Math.hypot(v[0] - u[0], v[1] - u[1]))]), cor: claro(cor, 0.45), esp: 0, grosso: dia * 0.22 }]);
    }
  }
  /** Um tubo grosso que faz curva (o tobogã): as fatias, com as duas beiras riscadas. */
  tubao(pts, r, cores) {
    const P = pts.map((p) => this.p(p)), N = P.map((_, i) => { const a = P[Math.max(0, i - 1)], b = P[Math.min(P.length - 1, i + 1)], L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1e-6; return [-(b[1] - a[1]) / L, (b[0] - a[0]) / L]; });
    for (let i = 0; i < P.length - 1; i++) {
      const cor = cores[Math.floor((i / (P.length - 1)) * cores.length * 1.999) % cores.length], linha = escuro(cor, 0.5), m = [0, 1, 2].map((k) => (pts[i][k] + pts[i + 1][k]) / 2);
      const e = (j, s) => [P[j][0] + N[j][0] * r * s, P[j][1] + N[j][1] * r * s];
      this._por(this.fundo(m) + r, [i ? { circ: P[i], r, fundo: cor } : null, i < P.length - 2 ? { circ: P[i + 1], r, fundo: cor } : null, { pts: [e(i, 1), e(i + 1, 1), e(i + 1, -1), e(i, -1)], fechar: true, fundo: cor }, { pts: [e(i, 1), e(i + 1, 1)], cor: linha, esp: 0.15 }, { pts: [e(i, -1), e(i + 1, -1)], cor: linha, esp: 0.15 }].filter(Boolean));
    }
    const f = P.length - 1;
    for (const [k, v] of [[0, 1], [f, f - 1]]) {
      const n = [0, 1, 2].map((i) => pts[k][i] - pts[v][i]), L = Math.hypot(...n) || 1, a = [n[2] / L, 0, -n[0] / L], b = [0, 1, 0], roda = (q) => Array.from({ length: 25 }, (_, i) => this.p([0, 1, 2].map((j) => pts[k][j] + (a[j] * Math.cos((i / 12) * Math.PI) + b[j] * Math.sin((i / 12) * Math.PI)) * q))), c = cores[k ? cores.length - 1 : 0];
      if ((n[0] * this.olho[0] + n[1] * this.olho[1] + n[2] * this.olho[2]) / L < 0.02) continue;
      this._por(this.fundo(pts[k]) + r + 0.02, [{ pts: roda(r), fechar: true, fundo: claro(c, 0.1), cor: escuro(c, 0.5), esp: 0.15 }, { pts: roda(r * 0.86), fechar: true, fundo: escuro(c, 0.4) }]);
    }
  }

  /* ------------------------------------------------ as peças do modelo */
  /** Um tubo da estrutura (de execucao.js, `barras`). */
  barra(b, cor) { this.tubo(b.a, b.b, b.dia, hexa(cor || b.cor)); }
  peca(pc, corDe) {
    const d = pc.d, c = Math.cos(pc.r * RAD), s = Math.sin(pc.r * RAD), [px, py, pz] = pc.p;
    const w = (x, y, z) => [px + x * c + z * s, py + y, pz - x * s + z * c], ch = (x, z) => { const q = w(x, 0, z); return [q[0], q[2]]; };
    const cor = hexa(corDe ? corDe(pc.cor) : pc.cor), cor2 = hexa(corDe ? corDe(pc.cor2 || pc.cor) : pc.cor2 || pc.cor);
    const bloco = (x0, x1, z0, z1, y, h, k, o) => this.caixa([ch(x0, z0), ch(x1, z0), ch(x1, z1), ch(x0, z1)], py + y, h, k, o);
    const l = (d.largura ?? d.comprimento ?? d.diametro ?? 0.3) / 2, p = (d.profundidade ?? 0.05) / 2, a = d.altura ?? d.espessura ?? 0.1;
    const malha = (L, A, k, passo = 0.14) => {
      const t = [w(-L, 0, 0), w(L, 0, 0), w(L, A, 0), w(-L, A, 0)], ops = [], nx = Math.max(1, Math.round((2 * L) / passo)), ny = Math.max(1, Math.round(A / passo));
      for (let i = 0; i <= nx; i++) { const x = -L + (2 * L * i) / nx; ops.push({ pts: [this.p(w(x, 0, 0)), this.p(w(x, A, 0))], cor: k, esp: 0.07 }); }
      for (let i = 0; i <= ny; i++) { const y = (A * i) / ny; ops.push({ pts: [this.p(w(-L, y, 0)), this.p(w(L, y, 0))], cor: k, esp: 0.07 }); }
      this._por(this.fundo([0, 1, 2].map((i) => (t[0][i] + t[2][i]) / 2)), ops);
    };
    const cilindro = (x, z, y0, y1, r, k) => {
      const lados = 14, base = [], topo = []; for (let i = 0; i < lados; i++) { const g = (i / lados) * 2 * Math.PI; base.push(w(x + Math.cos(g) * r, y0, z + Math.sin(g) * r)); topo.push(w(x + Math.cos(g) * r, y1, z + Math.sin(g) * r)); }
      const u = this.p(w(x, y0, z)), v = this.p(w(x, y1, z)), prof = this.fundo(w(x, (y0 + y1) / 2, z)) + r, e = escuro(k, 0.45), T = topo.map((q) => this.p(q)), B = base.map((q) => this.p(q));
      this._por(prof, [{ pts: B, fechar: true, fundo: k, cor: e, esp: 0.1 }, { pts: [[u[0] - r, u[1]], [v[0] - r, v[1]], [v[0] + r, v[1]], [u[0] + r, u[1]]], fechar: true, fundo: k }, { pts: [[u[0] - r, u[1]], [v[0] - r, v[1]]], cor: e, esp: 0.1 }, { pts: [[u[0] + r, u[1]], [v[0] + r, v[1]]], cor: e, esp: 0.1 }, { pts: T, fechar: true, fundo: claro(k, 0.25), cor: e, esp: 0.1 }]);
    };
    switch (pc.tipo) {
      case "rede": case "cerca": case "teto_arco": case "tela_furada": malha(l, a, corDe ? "#9aa5b1" : "#5b6673"); break;
      case "meio_piso": this.caixa([ch(-l, -p), ch(l, -p), ch(-l, p)], py, d.espessura || 0.05, cor); break;
      case "piscina": case "espuma": case "piscina_redonda": {
        const e = 0.12, L = d.diametro ? d.diametro / 2 : l, P = d.diametro ? L : p;
        for (const [x0, x1, z0, z1] of [[-L, L, -P, -P + e], [-L, -L + e, -P, P], [L - e, L, -P, P], [-L, L, P - e, P]]) bloco(x0, x1, z0, z1, 0, a, cor, { frente: -0.35 });
        const passo = 0.17, bolas = pc.tipo === "espuma" ? ["#f2f4f7", cor2, "#f6c945"] : ["#7fc8f2", "#a8dd5a", "#f6d74e"]; let k = 0;
        for (let z = -P + e; z < P - e - 0.05; z += passo) for (let x = -L + e + (k++ % 2) * passo * 0.5; x < L - e - 0.05; x += passo) { const q = w(x + passo / 2, a * 0.86, z + passo / 2), b = hexa(corDe ? corDe(bolas[(k + Math.round(x / passo)) % 3 < 0 ? 0 : Math.abs(k + Math.round(x / passo)) % 3]) : bolas[Math.abs(k + Math.round(x / passo)) % 3]); this._por(this.fundo(q) - 0.25, [{ circ: this.p(q), r: passo * 0.48, fundo: b, cor: escuro(b, 0.3), esp: 0.05 }]); }
        break;
      }
      case "cama": bloco(-l, l, -p, p, 0, a, cor, { frente: -0.35 }); this.face([w(-l * 0.72, a + 0.01, -p * 0.72), w(l * 0.72, a + 0.01, -p * 0.72), w(l * 0.72, a + 0.01, p * 0.72), w(-l * 0.72, a + 0.01, p * 0.72)], corDe ? corDe("#3b4652") : "#3b4652", { frente: 0.4 }); break;
      case "degraus_espuma": { const n = Math.max(1, Math.round(d.degraus)); for (let k = 0; k < n; k++) bloco((-n / 2 + k) * 0.3, (-n / 2 + k + 1) * 0.3, -d.largura / 2, d.largura / 2, 0, (d.altura * (k + 1)) / n, cor); break; }
      case "triangulo": { if (d.pendurado) { for (const z of [-p, p]) this.face([w(-l, 0, z), w(l, 0, z), w(0, -a, z)], escuro(cor, 0.08)); for (const s of [-1, 1]) this.face([w(s * l, 0, -p), w(s * l, 0, p), w(0, -a, p), w(0, -a, -p)], cor); break; } const f = [[-l, 0], [l, 0], [0, a]]; for (const z of [-p, p]) this.face(f.map(([x, y]) => w(x, y, z)), escuro(cor, 0.08)); this.face([w(-l, 0, -p), w(-l, 0, p), w(0, a, p), w(0, a, -p)], cor); this.face([w(l, 0, -p), w(l, 0, p), w(0, a, p), w(0, a, -p)], escuro(cor, 0.12)); break; }
      case "rolo": this.tubo(w(-l, d.diametro / 2, 0), w(l, d.diametro / 2, 0), d.diametro, cor); break;
      case "rolos": { const n = Math.max(1, Math.round(d.quantidade || 4)); for (let i = 0; i < n; i++) cilindro(-l + (2 * l * (i + 0.5)) / n, 0, 0, a, Math.min(0.15, (2 * l) / (n * 2.4)), cor); break; }
      case "sacos": { const n = Math.max(1, Math.round(d.quantidade || 1)); for (let i = 0; i < n; i++) cilindro(n === 1 ? 0 : -l + 0.12 + ((2 * l - 0.24) * i) / (n - 1), 0, Math.max(0, a - 0.85), a - 0.1, 0.12, cor); break; }
      case "pendulos": { const n = Math.max(1, Math.round(d.quantidade || 3)); for (let i = 0; i < n; i++) { const q = w(-l + (2 * l * (i + 0.5)) / n, Math.max(0.3, a * 0.45), 0); this.linha3([q, w(-l + (2 * l * (i + 0.5)) / n, a, 0)], "#5b6673", 0.1); this._por(this.fundo(q) + 0.1, [{ circ: this.p(q), r: 0.15, fundo: cor, cor: escuro(cor, 0.4), esp: 0.1 }]); } break; }
      case "roda": {
        const R = d.diametro / 2, aro = (z) => Array.from({ length: 41 }, (_, i) => w(Math.cos((i / 20) * Math.PI) * (R - 0.05), R + Math.sin((i / 20) * Math.PI) * (R - 0.05), z)), A = aro(-p + 0.05), B = aro(p - 0.05);
        for (let i = 0; i < 40; i++) { this.tubo(A[i], A[i + 1], 0.09, cor); this.tubo(B[i], B[i + 1], 0.09, cor); }
        for (const [de, ate] of [[205, 335], [35, 145]]) for (let g = de; g <= ate; g += 9) { const x = Math.cos(g * RAD) * (R - 0.05), y = R + Math.sin(g * RAD) * (R - 0.05); this.linha3([w(x, y, -p + 0.08), w(x, y, 0), w(x, y, p - 0.08)], cor2, 0, {}); this.itens[this.itens.length - 1].ops[0].grosso = 0.1; }
        break;
      }
      case "ondas": { const n = Math.max(2, Math.round(d.quantidade || 4)); for (let i = 0; i < n; i++) { const y0 = (a * (i + 0.35)) / n, L = 2 * l * 0.78, x0 = i % 2 ? l - L : -l, f = (k, z) => { const x = x0 + (L * k) / 12; return w(x, y0 + Math.sin((k / 12) * Math.PI * 2 + i * 1.4) * Math.min(0.13, a / n / 4), z); }; for (let k = 0; k < 12; k++) this.face([f(k, -p), f(k + 1, -p), f(k + 1, p), f(k, p)], i % 2 ? cor2 : cor); } break; }
      case "rampa_rolos": { const L = d.comprimento / 2, W = d.largura / 2 - 0.06, H = d.altura; for (let k = 0; k < 3; k++) { const f = (t, z, m = 0.06) => w(-L + 2 * L * t, H * (1 - t) + m, z), t0 = k / 3, t1 = (k + 1) / 3; this.face([f(t0, -W), f(t1, -W), f(t1, W), f(t0, W)], cor2); } const n = Math.max(1, Math.round(d.rolos || 4)); for (let i = 0; i < n; i++) { const t = (i + 0.6) / (n + 0.2); this.tubo(w(-L + 2 * L * t, H * (1 - t) + 0.15, -W), w(-L + 2 * L * t, H * (1 - t) + 0.15, W), 0.18, corDe ? corDe("#f0a83c") : "#f0a83c"); } break; }
      case "janela_x": case "janela": { this.face([w(-l, 0, 0), w(l, 0, 0), w(l, a, 0), w(-l, a, 0)], cor); const r = Math.min(l * 2, a) * 0.34, v = Array.from({ length: 24 }, (_, i) => w(Math.cos((i / 12) * Math.PI) * r, a / 2 + Math.sin((i / 12) * Math.PI) * r, 0)); this.face(v, "#ffffff", { frente: 0.02, linha: escuro(cor2, 0.1), esp: 0.5 }); if (pc.tipo === "janela_x") for (const g of [1, -1]) this.linha3([w(-r * 0.7, a / 2 - g * r * 0.7, 0), w(0, a / 2, 0), w(r * 0.7, a / 2 + g * r * 0.7, 0)], cor2, 0.4, { frente: 0.03 }); break; }
      case "espiral": { const cs = [cor, cor2]; if (pc.cor3) cs.push(hexa(corDe ? corDe(pc.cor3) : pc.cor3)); this.tubao(caminhoDaEspiral(d).map(([x, y, z]) => w(x, y, z)), d.diametro / 2, cs); break; }
      case "escorregador_onda": { const L = d.comprimento / 2, W = d.largura, n = Math.max(1, Math.round(d.pistas || 2)), H = d.altura, f = (k, z, m) => { const t = k / 10, u = t * t * (3 - 2 * t); return w(-L + 2 * L * t, 0.07 + (H - 0.07) * (1 - (0.35 * t + 0.65 * u)) + m, z); }; for (let i = 0; i < n; i++) { const z0 = -W / 2 + (W * i) / n, z1 = z0 + W / n; for (let k = 0; k < 10; k++) { this.face([f(k, z0, 0), f(k + 1, z0, 0), f(k + 1, z1, 0), f(k, z1, 0)], i % 2 ? cor2 : cor); this.face([f(k, z1, 0), f(k + 1, z1, 0), f(k + 1, z1, 0.1), f(k, z1, 0.1)], escuro(cor, 0.12)); } } break; }
      case "tunel_tela": { const r = d.diametro / 2, n = Math.max(4, Math.round(d.comprimento / 0.25)); for (let i = 0; i <= n; i++) { const X = -l + (2 * l * i) / n; for (let k = 0; k < 12; k++) { const g = (j) => w(X, r + Math.sin((j / 6) * Math.PI) * r, Math.cos((j / 6) * Math.PI) * r); this.linha3([g(k), g(k + 1)], escuro(cor, 0.25), i % n ? 0.16 : 0.5); } } for (let k = 0; k < 10; k++) { const y = r + Math.sin((k / 5) * Math.PI) * r, z = Math.cos((k / 5) * Math.PI) * r; this.linha3([w(-l, y, z), w(l, y, z)], escuro(cor, 0.25), 0.16); } break; }
      case "rede_v": { const L = d.comprimento / 2, W = d.largura / 2, n = Math.max(4, Math.round(d.comprimento / 0.16)); for (const s of [-1, 1]) { for (let i = 0; i <= n; i++) { const X = -L + (2 * L * i) / n; this.linha3([w(X, a, s * W), w(X, 0.04, 0)], escuro(cor, 0.25), 0.16); } for (let k = 0; k <= 5; k++) this.linha3([w(-L, 0.04 + ((a - 0.04) * k) / 5, (s * W * k) / 5), w(L, 0.04 + ((a - 0.04) * k) / 5, (s * W * k) / 5)], escuro(cor, 0.25), k === 5 || !k ? 0.5 : 0.16); } break; }
      case "onda": { const L = d.comprimento, P = d.largura / 2, c1 = Math.max(1, d.ciclos || 1), f = (k, z, n) => { const X = -L / 2 + (L * k) / n; return w(X, Math.sin((k / n) * Math.PI * 2 * c1) * (d.amplitude || 0.09) + (X / L) * (d.sobe || 0), z); }, n = 10 * c1; for (let k = 0; k < n; k++) this.face([f(k, -P, n), f(k + 1, -P, n), f(k + 1, P, n), f(k, P, n)], claro(cor, 0.12)); break; }
      case "argola": case "disco": { const r = d.diametro / 2, y = pc.tipo === "disco" ? d.espessura : 0, n = 24, q = Array.from({ length: n }, (_, i) => w(Math.cos((i / n) * 2 * Math.PI) * r, y, Math.sin((i / n) * 2 * Math.PI) * r)); if (pc.tipo === "disco" || d.cheio) this.face(q, pc.tipo === "disco" ? cor : claro(cor2, 0.3), { frente: pc.tipo === "disco" ? -20 : 0 }); for (let i = 0; i < n; i++) this.tubo(q[i], q[(i + 1) % n], pc.tipo === "disco" ? 0.02 : 0.09, cor); break; }
      case "arco_entrada": { const q = [w(-l, 0, 0)]; for (let i = 0; i <= 10; i++) q.push(w(-Math.cos((i / 10) * Math.PI) * l, a - l + Math.sin((i / 10) * Math.PI) * l, 0)); q.push(w(l, 0, 0)); for (let i = 0; i < q.length - 1; i++) this.tubo(q[i], q[i + 1], 0.07, cor); break; }
      case "varas": { const n = Math.max(2, Math.round(d.quantidade || 4)); for (let i = 0; i < n; i++) this.tubo(w(-l + (2 * l * (i + 0.5)) / n, 0.12, 0), w(-l + (2 * l * (i + 0.5)) / n, a, 0), 0.07, cor); break; }
      case "janela_castelo": { const j = Math.min(l * 2, a) * 0.26, y0 = a * 0.3, q = [w(-j, y0, 0.03), w(j, y0, 0.03)]; for (let i = 0; i <= 10; i++) q.push(w(Math.cos((i / 10) * Math.PI) * j, y0 + j * 0.9 + Math.sin((i / 10) * Math.PI) * j, 0.03)); this.face([w(-l, 0, 0), w(l, 0, 0), w(l, a, 0), w(-l, a, 0)], cor, { frente: 0.05 }); this.face(q, "#dfe6ee", { frente: 0.12 }); this.linha3([...q, q[0]], cor2, 0.7, { frente: 0.16 }); for (const X of [-j / 3, j / 3]) this.linha3([w(X, y0, 0.04), w(X, y0 + j * 1.8, 0.04)], cor2, 0.5, { frente: 0.18 }); break; }
      case "painel_estadio": bloco(-l, l, -0.02, 0.02, 0, a, claro(cor, 0.2), { frente: -0.3 }); break;
      case "colchonete": bloco(-l, l, -p, p, 0, d.espessura, cor, { frente: -10 }); break;
      case "base_chao": bloco(-l, l, -p, p, 0, 0.01, claro(cor, 0.35), { frente: -60 }); break;
      case "toboga": this.tubao(caminhoDoToboga(d).map(([x, y, z]) => w(x, y, z)), 0.38, [cor, pc.cor2 ? cor2 : claro(cor, 0.25)]); break;
      case "escorregador": { const L = d.comprimento / 2, W = d.largura / 2, H = d.altura, n = 8, f = (k, z, m) => { const t = k / n; return w(-L + 2 * L * t, H * (1 - t) ** 1.25 + m, z); }; for (let k = 0; k < n; k++) { this.face([f(k, -W, 0.03), f(k + 1, -W, 0.03), f(k + 1, W, 0.03), f(k, W, 0.03)], cor, { linha: null }); for (const z of [-W, W]) this.face([f(k, z, 0), f(k + 1, z, 0), f(k + 1, z, 0.2), f(k, z, 0.2)], escuro(cor, 0.12), { linha: null }); } for (const z of [-W, W]) for (const m of [0, 0.2]) for (let k = 0; k < n; k++) this.linha3([f(k, z, m), f(k + 1, z, m)], escuro(cor, 0.5), 0.12, { frente: 0.02 }); break; }
      case "tunel": case "tunel_rede": { const r = (d.diametro || 0.7) / 2, n = 6; if (pc.tipo === "tunel") this.tubao(Array.from({ length: n + 1 }, (_, i) => w(-l + (2 * l * i) / n, r, 0)), r, [cor]); else for (let i = 0; i <= n; i++) this.linha3(Array.from({ length: 21 }, (_, k) => w(-l + (2 * l * i) / n, r + Math.sin((k / 10) * Math.PI) * r, Math.cos((k / 10) * Math.PI) * r)), cor, 0.25); break; }
      case "painel": case "friso": bloco(-l, l, -0.015, 0.015, 0, a, cor, { frente: -0.22 }); break;
      case "campo": {
        bloco(-l, l, -p, p, 0, 0.03, cor, { frente: -40 }); const E = Object.keys(ESPORTES)[Math.round(d.linhas || 0)] || "futebol", branco = corDe ? "#ffffff" : ESPORTES[E].linha, risco = (pts) => { for (let i = 0; i < pts.length - 1; i++) this.linha3([pts[i], pts[i + 1]].map(([x, z]) => w(x, 0.04, z)), branco, 0.25, { frente: -35 }); };
        for (const q of linhasDoCampo(E, 2 * l, 2 * p)) if (q.k === "ret") risco([[q.x - q.w / 2, q.z - q.d / 2], [q.x + q.w / 2, q.z - q.d / 2], [q.x + q.w / 2, q.z + q.d / 2], [q.x - q.w / 2, q.z + q.d / 2], [q.x - q.w / 2, q.z - q.d / 2]]); else { const n = Math.max(6, Math.round((q.ate - q.de) / 12)); risco(Array.from({ length: n + 1 }, (_, i) => { const g = ((q.de + ((q.ate - q.de) * i) / n) * Math.PI) / 180; return [q.x + Math.cos(g) * q.r, q.z + Math.sin(g) * q.r]; })); }
        break;
      }
      case "rede_volei": { for (const x of [-l, l]) this.tubo(w(x, 0, 0), w(x, a, 0), 0.14, cor); const y = Math.max(0.5, a - 0.95), n = Math.round((2 * l) / 0.2), k = []; for (let i = 0; i <= n; i++) k.push({ pts: [this.p(w(-l + (2 * l * i) / n, y, 0)), this.p(w(-l + (2 * l * i) / n, a, 0))], cor: "#5b6673", esp: 0.07 }); for (const v of [y, (y + a) / 2, a]) k.push({ pts: [this.p(w(-l, v, 0)), this.p(w(l, v, 0))], cor: v === (y + a) / 2 ? "#5b6673" : cor2, esp: v === (y + a) / 2 ? 0.07 : 0.5 }); this._por(this.fundo(w(0, a, 0)), k); break; }
      case "piso_eva": case "quadra": bloco(-l, l, -p, p, 0, Math.min(a, 0.03), cor, { frente: -30 }); break;
      case "arco": bloco(-l, -l + 0.24, -0.12, 0.12, 0, a, cor); bloco(l - 0.24, l, -0.12, 0.12, 0, a, cor2 === cor ? claro(cor, 0.35) : cor2); { const q = (g, r) => w(Math.cos(g) * r, a - 0.02 + Math.sin(g) * r * 0.55, 0.12); for (let i = 0; i < 12; i++) { const g0 = (i / 12) * Math.PI, g1 = ((i + 1) / 12) * Math.PI; this.face([q(g0, l), q(g1, l), q(g1, l - 0.24), q(g0, l - 0.24)], i % 2 ? cor : claro(cor, 0.35), { frente: 0.1 }); } } break;
      case "escada": { const L = d.largura / 2, n = Math.max(2, Math.round(d.degraus || 5)); for (const x of [-L, L]) this.tubo(w(x, 0, 0), w(x, a, 0), 0.05, cor); for (let i = 1; i <= n; i++) this.tubo(w(-L, (a * i) / (n + 0.5), 0), w(L, (a * i) / (n + 0.5), 0), 0.045, cor); break; }
      case "telhado": { const t = w(0, a, 0), q = [w(-l, 0, -p), w(l, 0, -p), w(l, 0, p), w(-l, 0, p)]; for (let i = 0; i < 4; i++) this.face([q[i], q[(i + 1) % 4], t], i % 2 ? cor : claro(cor, 0.18), { frente: 0.2 }); break; }
      case "casinha": { const h = a * 0.66; bloco(-l, l, -p, p, 0, h, cor); this.face([w(-l * 0.3, 0, p), w(l * 0.3, 0, p), w(l * 0.3, h * 0.75, p), w(-l * 0.3, h * 0.75, p)], escuro(cor2, 0.25), { frente: 0.1 }); const c1 = w(-l * 1.08, h, 0), c2 = [w(-l * 1.08, a, 0), w(l * 1.08, a, 0)]; void c1; this.face([w(-l * 1.08, h, p * 1.1), w(l * 1.08, h, p * 1.1), c2[1], c2[0]], cor2 === cor ? escuro(cor, 0.2) : cor2, { frente: 0.2 }); this.face([w(-l * 1.08, h, -p * 1.1), w(l * 1.08, h, -p * 1.1), c2[1], c2[0]], cor2 === cor ? escuro(cor, 0.3) : escuro(cor2, 0.12), { frente: -0.1 }); this.face([w(l, h, p), w(l, h, -p), w(l, a * 0.98, 0)], cor, { frente: 0.12 }); this.face([w(-l, h, p), w(-l, h, -p), w(-l, a * 0.98, 0)], cor, { frente: 0.12 }); break; }
      case "escalada": case "parede_curva": { bloco(-l, l, -0.06, 0.06, 0, a, cor); if (pc.tipo === "escalada") { const cs = ["#f59e0b", "#22c55e", "#3b82f6", "#ec4899"]; let k = 0; for (let y = 0.35; y < a - 0.1; y += 0.42) for (let x = -l + 0.25 + (k % 2) * 0.2; x < l - 0.1; x += 0.45) { const q = w(x, y, 0.09); this._por(this.fundo(q) + 0.1, [{ circ: this.p(q), r: 0.055, fundo: corDe ? corDe(cs[k % 4]) : cs[k % 4], cor: "#334155", esp: 0.05 }]); k++; } } break; }
      case "macaco": case "argolas": { const L = d.comprimento / 2, W = (d.largura || 0.6) / 2; for (const x of [-L, L]) for (const z of [-W, W]) this.tubo(w(x, 0, z), w(x, a, z), 0.07, cor); for (const z of [-W, W]) this.tubo(w(-L, a, z), w(L, a, z), 0.06, cor); const n = pc.tipo === "macaco" ? 7 : Math.max(2, Math.round(d.quantidade || 4)); for (let i = 1; i < n + 1; i++) { const x = -L + (2 * L * i) / (n + 1); if (pc.tipo === "macaco") this.tubo(w(x, a, -W), w(x, a, W), 0.045, cor2); else { this.tubo(w(x, a, -W), w(x, a, W), 0.05, cor); this.linha3([w(x, a, 0), w(x, a - 0.35, 0)], "#5b6673", 0.12); const q = w(x, a - 0.45, 0); this._por(this.fundo(q), [{ circ: this.p(q), r: 0.1, cor: cor2, esp: 0.35 }]); } } break; }
      case "corda": this.linha3([w(0, 0.3, 0), w(0, a, 0)], "#a07a4a", 0.7); break;
      case "trave": bloco(-d.comprimento / 2, d.comprimento / 2, -0.06, 0.06, a - 0.1, 0.1, cor); for (const x of [-0.8, 0.8]) bloco((x * d.comprimento) / 2 - 0.04, (x * d.comprimento) / 2 + 0.04, -0.15, 0.15, 0, a - 0.1, escuro(cor, 0.2)); break;
      case "gol": { for (const x of [-l, l]) this.tubo(w(x, 0, 0), w(x, a, 0), 0.08, cor); this.tubo(w(-l, a, 0), w(l, a, 0), 0.08, cor); malha(l, a, "#9aa5b1", 0.2); break; }
      case "tabela": case "cesta_parede": { if (pc.tipo === "tabela") this.tubo(w(0, 0, -0.3), w(0, a, -0.3), 0.1, "#64748b"); bloco(-0.45, 0.45, -0.04, 0, a - 0.35, 0.65, "#f8fafc"); const q = Array.from({ length: 17 }, (_, i) => w(Math.cos((i / 8) * Math.PI) * 0.22, a - 0.25, 0.27 + Math.sin((i / 8) * Math.PI) * 0.22)); this.linha3(q, "#f97316", 0.4, { frente: 0.2 }); break; }
      case "blocos_espuma": { const cs = [cor, cor2 === cor ? "#facc15" : cor2, "#22c55e", "#3b82f6"], t = Math.min(l, p) * 0.42; [[-1, -1, 1.6], [1, -1, 1.1], [-1, 1, 0.9], [1, 1, 1.3]].forEach(([x, z, h], i) => { if (i % 3 === 1) cilindro(x * l * 0.5, z * p * 0.5, 0, t * h * 1.4, t * 0.9, corDe ? corDe(cs[i]) : cs[i]); else bloco(x * l * 0.5 - t, x * l * 0.5 + t, z * p * 0.5 - t * 0.8, z * p * 0.5 + t * 0.8, 0, t * h * 1.3, corDe ? corDe(cs[i]) : cs[i]); }); break; }
      case "cama_inclinada": { const b = d.base || 0.6, f = (y) => [w(-l, y[0], p), w(l, y[0], p), w(l, y[1], -p), w(-l, y[1], -p)]; for (const x of [-l, l]) this.tubo(w(x, 0, -p), w(x, a, -p), 0.07, escuro(cor, 0.2)); this.face(f([b, a]), cor); this.face([[-0.76, 0.76], [0.76, 0.76], [0.76, -0.76], [-0.76, -0.76]].map(([x, z]) => w(x * l, b + (a - b) * (0.5 - z / 2) + 0.01, z * p)), corDe ? corDe("#3b4652") : "#3b4652", { frente: 0.1 }); break; }
      case "cama_parque": case "fosso_espuma": case "bolas_parque": {
        const b = Math.min(0.3, l * 0.34, p * 0.34); bloco(-l, l, -p, p, 0, a, cor, { frente: -0.35 }); const q = (x, z, y = a + 0.012) => w(x, y, z), cs = pc.tipo === "cama_parque" ? null : pc.tipo === "fosso_espuma" ? [cor2, pc.cor3 ? hexa(corDe ? corDe(pc.cor3) : pc.cor3) : cor, "#1f86ee", "#b9df1c"] : [cor2, pc.cor3 ? hexa(corDe ? corDe(pc.cor3) : pc.cor3) : cor];
        this.face([q(-l + b, -p + b), q(l - b, -p + b), q(l - b, p - b), q(-l + b, p - b)], cs ? claro(cs[0], 0.35) : "#3a3f47", { frente: -0.2 });
        if (cs) { const t = pc.tipo === "fosso_espuma" ? 0.34 : 0.3, nx = Math.max(1, Math.floor((2 * l - 2 * b) / t)), nz = Math.max(1, Math.floor((2 * p - 2 * b) / t)); for (let k = 0; k < nz; k++) for (let i = 0; i < nx; i++) { const x = -l + b + ((i + 0.5) * (2 * l - 2 * b)) / nx, z = -p + b + ((k + 0.5) * (2 * p - 2 * b)) / nz, m = 0.11, c = Math.cos(i * 2.1 + k) * m, s = Math.sin(i * 2.1 + k) * m; this.face([q(x - c, z - s, a + 0.03), q(x + s, z - c, a + 0.03), q(x + c, z + s, a + 0.03), q(x - s, z + c, a + 0.03)], claro(cs[(i * 3 + k * 5 + ((i * k) % 3)) % cs.length], 0.12), { frente: -0.1 }); } } break; }
      case "parede_cama": { const f = (x, t, m = 0) => w(x, a * t, p - 2 * p * t + m); for (const s of [-l, l]) this.face([w(s, 0, p), w(s, 0, -p), w(s, a, -p)], cor2); this.face([f(-l, 0), f(l, 0), f(l, 1), f(-l, 1)], cor); this.face([f(-l * 0.76, 0.14, 0.02), f(l * 0.76, 0.14, 0.02), f(l * 0.76, 0.87, 0.02), f(-l * 0.76, 0.87, 0.02)], "#35605e", { frente: 0.1 }); break; }
      case "paredao_cama": { const n = Math.max(1, Math.round(d.vaos || 1)), c3 = pc.cor3 ? hexa(corDe ? corDe(pc.cor3) : pc.cor3) : cor, f = (x, t, m = 0) => w(x, a * t, p - 2 * p * t + m), v = (2 * l - 0.52) / n; for (const s of [-l, l]) this.face([w(s, 0, p), w(s, 0, -p), w(s, a, -p)], c3); this.face([f(-l, 0), f(l, 0), f(l, 1), f(-l, 1)], cor); for (let i = 0; i < n; i++) { const x0 = -l + 0.26 + v * i + (i ? 0.18 : 0), x1 = -l + 0.26 + v * (i + 1) - (i < n - 1 ? 0.18 : 0); this.face([f(x0, 0.08, 0.02), f(x1, 0.08, 0.02), f(x1, 0.89, 0.02), f(x0, 0.89, 0.02)], "#3a3f47", { frente: 0.1 }); if (i < n - 1) this.face([f(x1, 0.08, 0.02), f(x1 + 0.36, 0.08, 0.02), f(x1 + 0.36, 0.89, 0.02), f(x1, 0.89, 0.02)], cor2, { frente: 0.1 }); } break; }
      case "ponte_espuma": { const C = d.comprimento / 2, W = d.largura / 2, n = Math.max(1, Math.round(d.vaos || 1)), pe = 0.27; for (let i = 0; i <= n; i++) { const x = i === 0 ? -C + pe / 2 : i === n ? C - pe / 2 : -C + (2 * C * i) / n; bloco(x - pe / 2, x + pe / 2, -W, W, 0, a - 0.17, cor); } bloco(-C, C, -W * 0.78, W * 0.78, a - 0.17, 0.17, cor, { frente: 0.4 }); break; }
      case "painel_macio": bloco(-l, l, -(d.espessura || d.profundidade || 0.08) / 2, (d.espessura || d.profundidade || 0.08) / 2, 0, a, cor, { frente: -0.2 }); break;
      case "capa_poste": bloco(-l, l, -p, p, 0, a, cor, { frente: 0.1 }); break;
      case "trapezio": { const C = d.comprimento / 2, W = d.largura / 2, v = +d.viga || 0, corda = Math.min(a - 0.75, 1.55), x = Math.max(v - corda * 0.72, -C + 0.55), y = a - Math.sqrt(Math.max(0.05, corda * corda - (v - x) * (v - x))); bloco(-C + 0.08, -C + 0.68, -W - 0.17, W + 0.17, -0.08, 0.42, cor2); bloco(-C + 0.08, -C + 0.58, -W - 0.15, W + 0.15, 0.34, 0.2, pc.cor3 ? hexa(corDe ? corDe(pc.cor3) : pc.cor3) : cor2); for (const z of [-W, W]) this.linha3([w(v, a, z), w(x, y, z)], "#8b7a55", 0.25, { frente: 0.4 }); this.tubo(w(x, y, -W - 0.08), w(x, y, W + 0.08), 0.06, cor); break; }
      case "cama_rampa": { for (const s of [-l, l]) this.face([w(s, 0, p), w(s, 0, -p), w(s, a, -p)], escuro(cor, 0.25)); const f = (x, t) => w(x, a * t + 0.02, p - 2 * p * t); this.face([w(-l, 0, -p), w(l, 0, -p), w(l, a, -p), w(-l, a, -p)], escuro(cor, 0.35)); this.face([f(-l, 0), f(l, 0), f(l, 1), f(-l, 1)], cor); this.face([f(-l * 0.8, 0.17), f(l * 0.8, 0.17), f(l * 0.8, 0.84), f(-l * 0.8, 0.84)], "#3a3f47", { frente: 0.1 }); break; }
      case "cesta_parque": {
        const m = medidasDoTelao(d.largura + 0.07, 9), q = (x0, x1, y0, y1, c, op) => this.face([w(x0, y0, 0), w(x1, y0, 0), w(x1, y1, 0), w(x0, y1, 0)], c, op), t = d.largura * CESTA_NA_TELA.tabela * 0.5, r = d.aro / 2, n = 18; for (const s of [-1, 1]) this.linha3([w(s * d.largura * 0.3, -(d.pe || 0.4), -0.08), w(s * d.largura * 0.3, m.cima, -0.08)], "#2b2f36", 0.6);
        q(-l - 0.035, l + 0.035, -m.baixo, m.cima, "#1a1433"); q(-t, t, -m.baixo * 0.55, t * 1.24, "#2c4a86", { frente: 0.05 }); if (d.letreiro) q(-d.letreiro / 2, d.letreiro / 2, m.cima + 0.03, m.cima + 0.03 + d.letreiro / 4, "#ff7a1a", { frente: 0.05 });
        this.linha3(Array.from({ length: n + 1 }, (_, i) => w(Math.cos((i / n) * 2 * Math.PI) * r, 0, r + 0.09 + Math.sin((i / n) * 2 * Math.PI) * r)), cor, 0.6, { frente: 0.25 }); break; }
      case "prova_ninja": { const C = d.comprimento / 2, W = d.largura / 2, n = Math.max(1, Math.round(d.quantidade)), t = Math.round(d.prova || 0), cs = [cor, cor2, pc.cor3 ? hexa(corDe ? corDe(pc.cor3) : pc.cor3) : cor]; if (t === 4) { for (const z of [-W, W]) this.tubo(w(-C, a - 0.32, z), w(C, a - 0.32, z), 0.06, "#2b2f36"); const m = Math.round((2 * C) / 0.32); for (let i = 0; i <= m; i++) this.linha3([w(-C + (2 * C * i) / m, a - 0.32, -W), w(-C + (2 * C * i) / m, a - 0.32, W)], cs[i % 3], 0.5); break; }
        for (let i = 0; i < n; i++) { const x = -C + (2 * C * (i + 0.5)) / n; if (t === 0) for (const z of [-0.17, 0.17]) { this.linha3([w(x, a, z), w(x, a * 0.52, z)], "#8b7a55", 0.18); this.linha3(Array.from({ length: 13 }, (_, k) => w(x + Math.cos((k / 12) * 2 * Math.PI) * 0.095, a * 0.52 - 0.09 + Math.sin((k / 12) * 2 * Math.PI) * 0.095, z)), cs[i % 3], 0.45); } else if (t === 3) this.tubo(w(x, a * 0.12, 0), w(x, a * 0.78, 0), 0.26, cs[i % 3]); else if (t === 2) for (const z of [-0.2, 0.2]) { this.linha3([w(x, a, z), w(x, a * 0.72, z)], "#8b7a55", 0.18); this.tubo(w(x, 0.14, z), w(x, a * 0.72, z), 0.07, cs[i % 3]); } else { this.linha3([w(x, a, 0), w(x, 0.2, 0)], "#8b7a55", 0.4); if (t === 5) this.tubo(w(x, 0.28, 0), w(x, 0.35, 0), 0.38, cs[i % 3]); else for (const f of [0.18, 0.45, 0.72]) this.tubo(w(x, a * f, 0), w(x, a * f + 0.09, 0), 0.1, cs[i % 3]); } } break; }
      case "wipeout": { const R = d.diametro / 2; cilindro(0, 0, 0, 0.2, 0.46, cor2 === cor ? escuro(cor, 0.2) : pc.cor3 ? hexa(pc.cor3) : cor2); cilindro(0, 0, 0.2, 0.75, 0.2, cor); this.tubo(w(0.2, 0.36, 0), w(R, 0.36, 0), 0.19, cor2); this.tubo(w(-0.2, 0.72, 0), w(-R, 0.72, 0), 0.19, cor); break; }
      case "trave_duelo": { const C = d.comprimento / 2; bloco(-C, C, -d.largura / 2, d.largura / 2, a - 0.22, 0.22, cor, { frente: 0.3 }); for (const s of [-1, 1]) { cilindro(s * C * 0.6, 0, a, 0.11, 0.36, cor2); const p0 = w(s * C * 0.6 - s * 0.1, a + 0.12, 0), p1 = w(s * C * 0.6 - s * 0.42, a + 1.02, 0); this.tubo(p0, p1, 0.05, "#e2e8f0"); this.tubo(p1.map((v, i) => v + (p0[i] - v) * 0.12), p1, 0.17, cor); } break; }
      case "tronco": { const C = d.comprimento / 2; this.tubo(w(-C, d.diametro / 2, 0), w(C, d.diametro / 2, 0), d.diametro, cor); break; }
      case "barra_radical": { const C = d.comprimento / 2, W = d.largura / 2, n = Math.max(3, Math.round((2 * C) / 0.33)), k = Math.max(2, Math.round(a / 0.32)); for (const z of [-W, W]) { this.tubo(w(-C, a, z), w(C, a, z), 0.06, cor); for (const x of [-C, C]) this.tubo(w(x, 0, z), w(x, a, z), 0.06, cor); } for (let i = 0; i <= n; i++) this.linha3([w(-C + (2 * C * i) / n, a, -W), w(-C + (2 * C * i) / n, a, W)], cor, 0.35); for (let i = 1; i < k; i++) for (const x of [-C, C]) this.linha3([w(x, (a * i) / k, -W), w(x, (a * i) / k, W)], cor, 0.35); break; }
      case "trilho_tirolesa": { const C = d.comprimento / 2, W = d.largura / 2, x = -C * 0.6; bloco(-C, C, -W, W, a - 0.2, 0.2, cor, { frente: 0.6 }); this.linha3([w(x, a - 0.25, 0), w(x, a - 0.82, -0.2)], "#64748b", 0.3, { frente: 0.4 }); this.linha3([w(x, a - 0.25, 0), w(x, a - 0.82, 0.2)], "#64748b", 0.3, { frente: 0.4 }); this.tubo(w(x, a - 0.82, -0.26), w(x, a - 0.82, 0.26), 0.05, cor2); bloco(-C + 0.12, -C + 0.75, -0.48, 0.48, 0, 0.34, cor2); break; }
      case "degrau_pulo": { const n = Math.max(1, Math.round(d.degraus)), fr = Math.min(0.3, (2 * p * 0.62) / n); for (let i = 0; i < n; i++) bloco(-l, l, -p, p - fr * i, (a * i) / n, a / n, i === n - 1 ? cor : claro(cor, 0.2), { frente: i * 0.05 }); break; }
      case "rampa_parque": { const pl = 0.95, z0 = -p + pl, ds = 2 * p - pl, azul = cor2, n = Math.max(2, Math.round(d.degraus)), ped = Math.min(0.42, (ds * 0.8) / n); bloco(-l, l, -p, z0, 0, a, azul); for (let i = 0; i < n; i++) bloco(0.04, l - 0.09, z0, z0 + ped * (n - i), (a * i) / (n + 1), a / (n + 1), i % 2 ? claro(azul, 0.2) : azul); const f = (x, t, m = 0.02) => w(x, a * (1 - t) ** 1.18 + m, z0 + ds * t); for (let k = 0; k < 8; k++) this.face([f(-l + 0.09, k / 8), f(-0.04, k / 8), f(-0.04, (k + 1) / 8), f(-l + 0.09, (k + 1) / 8)], cor, { linha: null }); for (const x of [-l, l]) this.face([w(x, 0, -p), w(x, a + 0.42, -p), w(x, a + 0.42, z0), w(x, a * 0.6 + 0.3, z0 + ds * 0.45), w(x, 0.22, p), w(x, 0, p)], pc.cor3 ? hexa(corDe ? corDe(pc.cor3) : pc.cor3) : cor2, { frente: Math.abs(this.olho[0]) > 0.05 && Math.sign(x) === Math.sign(this.olho[0]) ? 0.4 : -0.4 }); break; }
      case "escada_parque": { const n = Math.max(2, Math.round(d.degraus)); for (let i = 0; i < n; i++) { const z1 = p - (2 * p * i) / n; bloco(-l, l, z1 - (2 * p) / n, z1, 0, (a * (i + 1)) / n, i % 2 ? claro(cor, 0.12) : cor); } for (const x of [-l + 0.05, l - 0.05]) this.tubo(w(x, a * 0.3 + 0.86, p - 0.05), w(x, a + 0.86, -p + 0.05), 0.05, cor2); break; }
      case "saia_parque": bloco(-l, l, -0.015, 0.015, 0, a, cor, { frente: -0.3 }); bloco(-l, l, -0.02, 0.02, a - 0.165, 0.07, cor2, { frente: -0.28, linha: null }); break;
      case "led": break;
      default: {
        const tinta = (k) => hexa(corDe ? corDe(k) : k), q = { w, cor, cor2, cor3: tinta(pc.cor3 || pc.cor2 || pc.cor), tinta, bloco, cilindro, claro, escuro, misturar };
        if (!desenharDaPele(this, pc, q) && !desenharDoMundo(this, pc, q)) { if (MUNDO[pc.tipo] || (pc.ficha && pc.ficha.novo)) volumeDoMundo(this, pc, q); else bloco(-l, l, -p, p, 0, a, cor); }
      }
    }
  }
  /** Um volume simples (a máquina na planta e nas elevações). */
  volume(x, y, z, r, w, d, h, cor) { const c = Math.cos(r * RAD), s = Math.sin(r * RAD), k = (a, b) => [x + a * c + b * s, z - a * s + b * c]; this.caixa([k(-w / 2, -d / 2), k(w / 2, -d / 2), k(w / 2, d / 2), k(-w / 2, d / 2)], y, h, cor); }

  /** Desenha na folha com o ponto (ox, oy) do papel na origem e `mmPorM` de escala. */
  desenhar(folha, ox, oy, mmPorM) {
    this.itens.sort((a, b) => a.prof - b.prof);
    const q = ([x, y]) => [ox + x * mmPorM, oy + y * mmPorM];
    for (const { ops } of this.itens) for (const o of ops) {
      if (o.circ) { const [x, y] = q(o.circ); folha.circ(x, y, o.r * mmPorM, { fundo: o.fundo, cor: o.cor || null, esp: o.esp || 0.1 }); } else folha.poli(o.pts.map(q), { cor: o.cor || null, esp: o.grosso ? Math.max(0.12, o.grosso * mmPorM + (o.borda || 0)) : o.esp, fundo: o.fundo, fechar: o.fechar, redonda: o.redonda && !o.grosso, traco: o.traco, op: o.op });
    }
  }
  /** A escala e a origem para caber em (x, y, w, h): { ox, oy, k }. */
  encaixe(x, y, w, h, maximo = 1e9) { const L = Math.max(0.1, this.x1 - this.x0), A = Math.max(0.1, this.y1 - this.y0), k = Math.min(w / L, h / A, maximo); return { k, ox: x + (w - L * k) / 2 - this.x0 * k, oy: y + (h - A * k) / 2 - this.y0 * k }; }
}
/** O caminho do tobogã em espiral, igual ao do desenho 3D (desenhos-blocos.js, espiral). */
export function caminhoDaEspiral(d) {
  const r = d.diametro / 2, R = d.raio, s = d.espelhado ? -1 : 1, voltas = Math.max(1, Math.round(d.voltas)), y0 = d.altura + r + 0.02, y1 = (d.solo || 0.05) + r + 0.02, n = 22 * voltas, pts = [[-s * R, y0, -Math.max(0.02, d.reto || 0) - 0.1]];
  for (let i = 0; i <= n; i++) { const t = i / n, g = 2 * Math.PI * voltas * t; pts.push([-s * R * Math.cos(g), y0 + (y1 - y0) * t, R * Math.sin(g)]); }
  pts.push([-s * R, y1 - 0.02, 0.55]); return pts;
}
/** O caminho do tobogã, igual ao do desenho 3D (montar3d-pecas.js, toboga). */
export function caminhoDoToboga(d) {
  const H = d.altura, R = Math.max(0.6, d.raio), voltas = Math.max(0.5, d.voltas || 1.25), fechado = Math.round(d.fechado || 0), lado = Math.round(d.espelhado || 0) ? -1 : 1;
  const topo = H + (fechado ? 0.342 : 0.06), fim = fechado ? 0.43 : 0.28, pts = [[-R - 0.35, topo, lado * R], [-R * 0.45, topo - 0.04, lado * R]], n = Math.max(12, Math.round(voltas * 22)), ini = (lado * Math.PI) / 2;
  for (let i = 0; i <= n; i++) { const t = i / n, g = ini - lado * t * voltas * 2 * Math.PI, q = t < 0.04 ? t : 0.04 + (topo - 0.04 - fim) * ((t - 0.04) / 0.96); pts.push([R * Math.cos(g), topo - Math.min(topo - fim, q), R * Math.sin(g)]); }
  const a = pts[pts.length - 1], b = pts[pts.length - 2], L = Math.hypot(a[0] - b[0], a[2] - b[2]) || 1;
  for (const k of [0.45, 0.9]) pts.push([a[0] + ((a[0] - b[0]) / L) * k, a[1], a[2] + ((a[2] - b[2]) / L) * k]);
  return pts;
}
/** O projetor já com as peças do modelo. `op`: { giro, altura, so: Set de ids, novo: Set de ids (o resto fica cinza) }. */
export function projetarModelo(m, op = {}) {
  const pr = new Projetor(op.giro ?? 32, op.altura ?? 26), cinza = (c) => misturar(claro(hexa(c), 0.78), "#e3e7eb", 0.75);
  for (const b of m.barras) if (!op.so || op.so.has(b.id)) pr.barra(b, op.novo && !op.novo.has(b.id) ? "#e8ebee" : b.cor);
  for (const p of m.pecas) if (!op.so || op.so.has(p.id)) pr.peca(p, op.novo && !op.novo.has(p.id) ? cinza : null);
  return pr;
}
