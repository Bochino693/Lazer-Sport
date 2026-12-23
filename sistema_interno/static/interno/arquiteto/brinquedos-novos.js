/* ======================================================================
   OS BRINQUEDOS QUE GIRAM do Arquiteto: o Balde Giratório e a Xícara,
   duas famílias que entram na tabela FAMILIAS de maquinas3d.js.

     giratorios() -> { balde, xicara }   (o, m, w, a, d) -> as malhas

   Os dois são a mesma ideia: uma casca redonda com a PORTA cortada na
   frente (+z), o banco dando a volta por dentro e um volante que fica
   parado no meio. A criança puxa o volante e a casca gira com o piso; os
   pés, o eixo e o volante não giram. A volta completa dura exatamente
   INSTANTE segundos, para a foto e a folha saírem com a porta de frente.
   ====================================================================== */
import { INSTANTE } from "./vida.js";

const PI = Math.PI, RPM = 60 / INSTANTE;

/**
 * As peças de uma casca redonda com a porta de lados paralelos, `hp` de meia largura, aberta em +z.
 * `sobra(r)` afasta a borda da porta no raio r: é o que arredonda a quina do banco.
 */
function casca(o, hp, sobra = () => 0) {
  const { T, malha } = o, ini = (r) => Math.asin(Math.min(0.98, (hp + sobra(r)) / r)), ponto = (r, y, t) => [Math.sin(t) * r, y, Math.cos(t) * r];
  const solido = (pos, uv, ind, mat) => { const g = new T.BufferGeometry(); g.setAttribute("position", new T.Float32BufferAttribute(pos, 3)); g.setAttribute("uv", new T.Float32BufferAttribute(uv, 2)); g.setIndex(ind); g.computeVertexNormals(); return malha(g, mat); };
  /** A volta do perfil [[raio, y, v]] de um lado ao outro da porta; `dentro` vira a pintura para quem olha de dentro. */
  function volta(perfil, mat, { n = 72, dentro = false } = {}) {
    const pos = [], uv = [], ind = [], N = n + 1;
    perfil.forEach(([r, y, v = 0], j) => { const a = ini(r); for (let i = 0; i <= n; i++) { const t = a + ((2 * PI - 2 * a) * i) / n, u = t / (2 * PI); pos.push(...ponto(r, y, t)); uv.push(dentro ? 1 - u : u, 1 - v); if (i && j) { const p = (j - 1) * N + i - 1; ind.push(p, p + N, p + 1, p + 1, p + N, p + N + 1); } } });
    return solido(pos, uv, ind, mat);
  }
  /** O batente: a face plana da parede nos dois lados da porta, com o contorno do perfil fechado [[raio, y]]. */
  function batente(perfil, mat, { u0 = 0, v0 = 0, w = 1, h = 1 } = {}) {
    return [-1, 1].map((s) => { const p = perfil.map(([r, y]) => [Math.sqrt(Math.max(0, r * r - hp * hp)), y]), g = new T.ShapeGeometry(new T.Shape(p.map(([z, y]) => new T.Vector2(z, y)))), a = g.attributes.position, u = g.attributes.uv; for (let i = 0; i < a.count; i++) { const z = a.getX(i), y = a.getY(i); u.setXY(i, (z - u0) / w, (y - v0) / h); a.setXYZ(i, s * hp, y, z); } g.computeVertexNormals(); return malha(g, mat); });
  }
  /** A quina arredondada do batente com a saia do banco: a faixa em pé que liga um ao outro, do raio r0 ao r1. */
  function quina(r0, r1, y0, y1, mat, { u0 = 0, v0 = 0, w = 1, h = 1, n = 7 } = {}) {
    return [-1, 1].map((s) => { const pos = [], uv = [], ind = []; for (let i = 0; i <= n; i++) { const r = r0 + (r1 - r0) * (i / n), t = ini(r) * s, q = ponto(r, 0, t); for (const y of [y0, y1]) { pos.push(q[0], y, q[2]); uv.push((q[2] - u0) / w, (y - v0) / h); } if (i) { const k = (i - 1) * 2; ind.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); } } return solido(pos, uv, ind, mat); });
  }
  /** O filete redondo que segue a borda da porta por cima do perfil. */
  const filete = (perfil, r, mat) => [-1, 1].map((s) => o.fio(perfil.map(([q, y]) => ponto(q, y, ini(q) * s)), r, mat, { seg: perfil.length * 3, lados: 7 }));
  return { volta, batente, quina, filete, ini, ponto };
}
/** Uma curva lisa que passa pelos pontos [r, y]. */
const lisa = (T, p, n) => new T.SplineCurve(p.map(([x, y]) => new T.Vector2(x, y))).getPoints(n).map((q) => [q.x, q.y]);
/** O perfil com o v da pintura pela distância andada, de v0 a v1. */
const comV = (p, v0 = 0, v1 = 1) => { const c = [0]; for (let i = 1; i < p.length; i++) c.push(c[i - 1] + Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1])); return p.map(([r, y], i) => [r, y, v0 + ((v1 - v0) * c[i]) / c[c.length - 1]]); };
/** O volante deitado que fica parado: o aro, os três raios descendo para o cubo e a haste até o piso. */
function direcao(o, R, y, y0, mat, { r = R * 0.105, queda = R * 0.16 } = {}) {
  const l = [o.em(o.malha(new o.T.TorusGeometry(R - r, r, 10, 40), mat), 0, y, 0, PI / 2), o.cilindro(R * 0.2, R * 0.2, mat, 0, y - queda - R * 0.1, 0, 20, R * 0.17), o.cilindro(R * 0.135, y - queda - y0, mat, 0, y0, 0, 18), o.cilindro(R * 0.42, 0.012, mat, 0, y0, 0, 24, R * 0.34)];
  for (let i = 0; i < 3; i++) { const t = (i / 3) * 2 * PI + PI / 6, s = Math.sin(t), c = Math.cos(t); l.push(o.cano([s * R * 0.12, y - queda, c * R * 0.12], [s * (R - r), y, c * (R - r)], r * 0.8, mat, 8)); } return l;
}

export function giratorios() { return {
  /** O balde: o corpo de fibra que afunila para o prato, a borda larga, o banco que dá a volta, a alça com o botão de cada lado e o prato redondo. */
  balde(o, m, w, a, d) {
    const arco = m.adesivo === "arco-iris", T = o.T, R = Math.min(w, d) / 2, k = R / 0.75, arte = (n, b) => o.arte(m, n, b), C = arco
      ? { yp: 0.135, R1: 0.675, Ri: 0.565, Rb: 0.625, dentro: "#3a74b8", assento: "#4c86c6", saia: "#3f7cc0", beira: "#2fbf3a", vol: "#f3f3c9", tampa: "#e8389c", aro: "#c9278b", braco: "#6a3fb0", rv: 0.172 }
      : { yp: 0.185, R1: 0.7, Ri: 0.62, Rb: 0.62, dentro: "#62b9e4", assento: "#68bfe8", saia: "#4aa3d4", beira: "#5fb7e3", vol: "#f7f8fa", tampa: "#5db4e2", aro: "#f6f7f9", braco: "#b9b4ae", rv: 0.2 };
    const yp = C.yp, H = a - yp, R1 = C.R1 * k, Ri = C.Ri * k, Rb = C.Rb * k, hp = 0.2 * k, rn = 0.35 * k, rf = 0.055 * k, ya = yp + H * 0.49, sobra = (r) => (r >= rn + rf ? 0 : rf * (1 - Math.sqrt(Math.max(0, 1 - (1 - (Math.max(r, rn) - rn) / rf) ** 2)))), S = casca(o, hp, sobra), br = o.fibra(arco ? "#f7f7f7" : "#faf7f4"), mD = o.fibra(C.dentro), mA = o.fibra(C.assento), B = [];
    // por fora: a parede afunilada (com a aba saliente no Arco-íris) e a borda larga de cima, com as quinas roliças
    const q = 0.016 * k, yb = yp + H * 0.785, Re = Rb + (R1 - 0.02 * k - Rb) * 0.785;
    if (arco) B.push(S.volta(comV([[Re, yb], [Rb + (Re - Rb) * 0.5, (yb + yp) / 2], [Rb, yp]]), arte("corpo")), S.volta([[Re, yb], [R1 - 0.004 * k, yb - 0.004 * k], [R1, yb + 0.004 * k]], o.fibra("#8189d6")), S.volta([[Ri + q, a, 0.02], [R1 - q, a, 0.46], [R1 - q * 0.3, a - q * 0.3, 0.49], [R1, a - q, 0.51], [R1, yb + 0.004 * k, 0.99]], arte("aba")));
    else B.push(S.volta(comV([[R1, a - q], [R1 - (R1 - Rb) * 0.5, (a + yp) / 2], [Rb, yp]]), arte("corpo")), S.volta([[Ri + q, a, 0.05], [R1 - q, a, 0.8], [R1 - q * 0.3, a - q * 0.3, 0.9], [R1, a - q, 0.97]], arte("aba")));
    // por dentro: o encosto, o assento com a beira roliça e a saia até o piso
    const enc = lisa(T, [[Ri, a - q], [Ri - 0.012 * k, a - H * 0.17], [Ri - 0.045 * k, a - H * 0.33], [Ri - 0.1 * k, ya + H * 0.045], [Ri - 0.17 * k, ya - 0.004]], 18), ass = [[Ri - 0.17 * k, ya - 0.004], [rn + rf + 0.05 * k, ya - 0.006], [rn + rf, ya - 0.004], ...[0.75, 0.52, 0.32, 0.16, 0.05, 0].map((f) => [rn + rf * f, ya - 0.004 - 0.03 * k * (1 - Math.sqrt(1 - (1 - f) ** 2))])];
    B.push(S.volta([[Ri + q, a], [Ri + q * 0.3, a - q * 0.3], ...enc.slice(0, 1)], mD), S.volta(comV(enc), arco ? arte("dentro") : mD, { dentro: true }), S.volta(ass, mA), S.volta([ass[ass.length - 1], [rn, yp]], o.fibra(C.saia)));
    // os dois batentes da porta e o filete azul que arremata o banco
    const mB = arco ? o.fibra("#4c84c8") : arte("batente"), J = { u0: 0.26 * k, v0: yp, w: 0.45 * k, h: 0.9 }, dentroJ = [...enc, ...ass.slice(1, 3)], fora = arco ? [[Rb, yp], [Re, yb], [R1, yb], [R1, a - q], [R1 - q, a], [Ri + q, a]] : [[Rb, yp], [R1, a - q], [R1 - q, a], [Ri + q, a]];
    B.push(S.batente([[rn + rf, yp], ...fora, ...dentroJ], mB, J), S.quina(rn, rn + rf, yp, ya - 0.006, mB, J), S.filete([[Ri + q, a - 0.004], ...enc, ...ass.slice(1)], 0.009 * k, mA));
    // o prato: a pintura por cima e a beira redonda em volta
    const ep = 0.05 * k, pr = o.malha(new T.CircleGeometry(R - 0.012 * k, 72), arte("prato")); pr.rotation.x = -PI / 2; pr.position.y = yp; B.push(pr, o.K.rev([[R - 0.3 * k, yp - ep], [R - 0.012 * k, yp - ep], [R - 0.003 * k, yp - ep * 0.82], [R, yp - ep * 0.5], [R - 0.003 * k, yp - ep * 0.14], [R - 0.012 * k, yp + 0.001]], o.fibra(C.beira), { seg: 72 }), o.cilindro(R - 0.29 * k, 0.012, o.escuro, 0, yp - ep, 0, 40));
    // a alça de cada lado: o tubo colado na casca, que desce para a frente, e o botão grande na ponta
    for (const g0 of [118, -62]) { const yh = yp + H * (arco ? 0.86 : 0.7), re = (y) => (arco && y > yb ? R1 : Rb + (R1 - (arco ? 0.02 * k : 0) - Rb) * ((y - yp) / H)), p = (g, y, f) => S.ponto(re(y) + f * k, y, ((g0 + g) * PI) / 180), rb = (arco ? 0.082 : 0.098) * k, dir = arco ? 1 : -1, n = S.ponto(1, 0, (g0 * PI) / 180);
      B.push(o.fio([p(0, yh, 0.03), p(dir * 9, yh - 0.02, 0.036), p(dir * 19, yh - 0.055, 0.032), p(dir * 29, yh - 0.095, 0.022), p(dir * 34, yh - 0.112, -0.012)], 0.02 * k, o.fibra(C.braco), { seg: 22, lados: 9 }));
      const bt = [o.cilindro(rb * 0.86, 0.05 * k, o.fibra(C.aro), 0, -0.02 * k, 0, 30), o.malha(new T.LatheGeometry([[0.0001, 0.03], [rb * 0.7, 0.03], [rb * 0.98, 0.034], [rb, 0.044], [rb, 0.062], [rb * 0.95, 0.07]].map(([x, y]) => new T.Vector2(x, y * k)), 30), o.fibra(C.aro)), o.malha(new T.LatheGeometry([[rb * 0.93, 0.066], [rb * 0.94, 0.092], [rb * 0.86, 0.106], [rb * 0.6, 0.114], [0.0001, 0.117]].map(([x, y]) => new T.Vector2(x, y * k)), 30), o.fibra(C.tampa))];
      if (arco) { const e = Array.from({ length: 10 }, (_, i) => new T.Vector2(Math.sin((i * PI) / 5) * rb * (i % 2 ? 0.24 : 0.55), Math.cos((i * PI) / 5) * rb * (i % 2 ? 0.24 : 0.55))), g = new T.ShapeGeometry(new T.Shape(e)), P = g.attributes.position; for (let i = 0; i < P.count; i++) { const f = Math.hypot(P.getX(i), P.getY(i)) / rb; P.setZ(i, (0.1185 - 0.006 * f * f) * k); } g.rotateX(-PI / 2); g.computeVertexNormals(); bt.push(o.malha(g, br)); }
      const G = o.grupo(bt), c = S.ponto(re(yh) - 0.004 * k, yh, (g0 * PI) / 180); G.position.set(...c); G.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), new T.Vector3(...n)); B.push(G); }
    // o que não gira: os pés, o cubo do eixo e o volante
    const h0 = yp - ep, F = []; F.push(o.cilindro(0.14 * k, h0 - 0.03, o.aco, 0, 0.03, 0, 24), direcao(o, C.rv * k, yp + H * 0.93, yp, o.fibra(C.vol)));
    for (let i = 0; i < (arco ? 6 : 4); i++) { const t = ((i + 0.5) / (arco ? 6 : 4)) * 2 * PI, x = Math.sin(t), z = Math.cos(t), rp = (arco ? 0.63 : 0.56) * k; F.push(o.cano([x * 0.1 * k, h0 - 0.022, z * 0.1 * k], [x * rp, h0 - 0.022, z * rp], 0.02, o.aco, 6)); if (arco) F.push(o.rodizio(h0 - 0.02, x * rp, z * rp, t)); else F.push(o.cilindro(0.052, 0.03, o.borracha, x * rp, 0, z * rp, 20, 0.04), o.cilindro(0.045, 0.006, o.aco, x * rp, 0.03, z * rp, 20), o.cilindro(0.009, h0 - 0.05, o.cromo, x * rp, 0.036, z * rp, 8)); }
    return [F, o.vivo({ t: "gira", eixo: "y", rpm: RPM }, B)];
  },
  /** A xícara: a louça branca com a calda escorrendo da borda, a porta cortada, o banco por dentro, a mesa que é o volante e o pires com o degrau da entrada. */
  xicara(o, m, w, a, d) {
    const T = o.T, k = Math.min(w, d) / 1.6, yw = 0.15, H = a - yw, hp = 0.22 * k, rn = 0.37 * k, rf = 0.05 * k, ya = yw + H * 0.5, Y = (f) => yw + H * f, sobra = (r) => (r >= rn + rf ? 0 : rf * (1 - Math.sqrt(Math.max(0, 1 - (1 - (Math.max(r, rn) - rn) / rf) ** 2)))), S = casca(o, hp, sobra), br = o.material("#f7f6f5", { roughness: 0.2, side: T.DoubleSide }), vm = o.material("#cc0810", { roughness: 0.16, side: T.DoubleSide }), vi = o.material("#b8060d", { roughness: 0.3, side: T.DoubleSide }), B = [];
    // a louça: a parede que fecha para baixo, com os doces do adesivo
    const fora = lisa(T, [[0.688, 0.985], [0.684, 0.8], [0.672, 0.62], [0.642, 0.457], [0.586, 0.245], [0.515, 0.106], [0.42, 0.02], [0.38, 0]].map(([r, f]) => [r * k, Y(f)]), 26), R = (y) => { let i = fora.findIndex((q) => q[1] <= y); if (i < 1) return fora[i < 0 ? fora.length - 1 : 0][0]; const p = fora[i - 1], q = fora[i]; return p[0] + ((q[0] - p[0]) * (p[1] - y)) / (p[1] - q[1]); };
    B.push(S.volta(comV(fora), o.arte(m, "corpo")));
    // a calda: desce da borda em gotas de tamanhos diferentes, com o relevo e a ponta arredondada
    const gotas = [[22, 0.61, 9], [40, 0.625, 8.5], [53, 0.55, 9.5], [74, 0.565, 9.5], [91, 0.55, 9.5], [106, 0.635, 6.5], [118, 0.69, 6], [130, 0.62, 8], [147, 0.57, 9.5], [165, 0.535, 10], [180, 0.65, 6.5], [195, 0.545, 9.5], [213, 0.58, 9.5], [229, 0.66, 7], [244, 0.53, 9.5], [262, 0.575, 9.5], [278, 0.67, 7], [293, 0.545, 9.5], [311, 0.605, 9], [326, 0.65, 7], [339, 0.56, 9]];
    // `ate`: até onde a calda desce no ângulo t e o quanto ela está cheia ali (o meio da gota é mais gordo que o vão)
    const ate = (t) => { let y = 0.8, c = 0; for (const [g0, f, l] of gotas) { const q = Math.abs(t - g0) / l, v = q < 0.985 ? f + 0.2 * (1 - Math.sqrt(1 - q * q)) : 1; if (v < y) { y = v; c = 1 - q * q; } } return [y, Math.sqrt(Math.max(0, c))]; };
    const pos = [], uv = [], ind = [], n = 216, xs = [[0.632, 0.965], [0.64, 0.985], [0.655, 0.998], [0.672, 1], [0.69, 0.992], [0.701, 0.975], [0.707, 0.95]], fs = [0.12, 0.3, 0.5, 0.68, 0.82, 0.92, 0.975, 1], N = xs.length + fs.length;
    for (let i = 0; i <= n; i++) { xs.forEach(([r, f], j) => { const q = r * k, t0 = S.ini(q), t = t0 + ((2 * PI - 2 * t0) * i) / n; pos.push(...S.ponto(q, Y(f), t)); uv.push(i / n, j / N); }); fs.forEach((f, j) => { let t = 0, y = 0, q = 0; for (let v = 0; v < 2; v++) { const r = v ? R(y) : 0.68 * k, t0 = S.ini(r); t = t0 + ((2 * PI - 2 * t0) * i) / n; const [e, c] = ate((t * 180) / PI); y = Y(0.95 + (e - 0.95) * f); q = R(y) + k * (0.001 + (0.02 + (c - 0.55) * 0.022 * f ** 3) * Math.pow(1 - f ** 6, 0.5)); } pos.push(...S.ponto(q, y, t)); uv.push(i / n, (xs.length + j) / N); }); if (i) for (let j = 0; j < N - 1; j++) { const p = (i - 1) * N + j; ind.push(p, p + 1, p + N, p + 1, p + N + 1, p + N); } }
    const g = new T.BufferGeometry(); g.setAttribute("position", new T.Float32BufferAttribute(pos, 3)); g.setAttribute("uv", new T.Float32BufferAttribute(uv, 2)); g.setIndex(ind); g.computeVertexNormals(); B.push(o.malha(g, vm));
    // por dentro: o encosto, o assento com a beira roliça e a saia até o piso, tudo vermelho
    const enc = lisa(T, [[0.632 * k, Y(0.965)], [0.632 * k, Y(0.8)], [0.6 * k, Y(0.66)], [0.545 * k, Y(0.545)], [0.48 * k, ya + 0.002]], 16), ass = [[0.48 * k, ya + 0.002], [rn + rf, ya], ...[0.75, 0.52, 0.32, 0.16, 0.05, 0].map((f) => [rn + rf * f, ya - 0.035 * k * (1 - Math.sqrt(1 - (1 - f) ** 2))])];
    B.push(S.volta([...enc, ...ass.slice(1)], vi), S.volta([ass[ass.length - 1], [rn, Y(0.02) + 0.004]], vi));
    // os batentes vermelhos, com a quina roliça por dentro e a louça branca aparecendo na beirada
    const topo = [[0.632, 0.965], [0.64, 0.985], [0.655, 0.998], [0.672, 1], [0.69, 0.992]].map(([r, f]) => [r * k, Y(f)]), miolo = fora.filter((q) => q[1] > Y(0.02) && q[1] < Y(0.98)).map(([r, y]) => [r - 0.012 * k, y]).reverse(), pe = miolo[0][0] > rn + rf ? [[rn + rf, miolo[0][1]]] : [[rn + rf, miolo.find((q) => q[0] > rn + rf)[1]]], lado = miolo.filter((q) => q[0] > rn + rf);
    B.push(S.batente([...pe, ...lado, ...topo.slice().reverse(), ...enc.slice(1), ...ass.slice(1, 2)], vm), S.quina(rn, rn + rf, pe[0][1], ya - 0.004, vm), S.filete([...topo.slice().reverse(), ...enc.slice(1), ...ass.slice(1)], 0.011 * k, vm), S.filete(fora.filter((q) => q[0] > hp * 1.15 && q[1] < Y(0.72)), 0.013 * k, br), S.filete([...fora.filter((q) => q[1] >= Y(0.72)).map(([r, y]) => [r + 0.006 * k, y]).reverse()], 0.02 * k, vm));
    // o pires: o miolo branco com os doces, a aba vermelha levantada e o degrau recortado na frente da porta
    const piso = o.malha(new T.CircleGeometry(0.612 * k, 64), o.arte(m, "pires")), hd = 0.3 * k, D = casca(o, hd), aba = [[0.6, 0.002], [0.625, 0.006], [0.7, 0.026], [0.765, 0.05], [0.788, 0.052], [0.8, 0.04], [0.796, 0.02], [0.77, 0.004], [0.68, -0.022], [0.6, -0.034]].map(([r, y]) => [r * k, yw + y]); piso.rotation.x = -PI / 2; piso.position.y = yw + 0.003; B.push(piso, D.volta(aba, vm), D.batente(aba, vm), o.cilindro(0.61 * k, 0.03, vm, 0, yw - 0.034, 0, 48));
    const arco = (r, s) => Array.from({ length: 13 }, (_, i) => { const t = Math.asin(hd / r) * (1 - i / 6) * s; return new T.Vector2(Math.sin(t) * r, -Math.cos(t) * r); }), dg = new T.ExtrudeGeometry(new T.Shape([...arco(0.785 * k, -1), ...arco(0.612 * k, 1)]), { depth: 0.066, bevelEnabled: true, bevelSize: 0.011, bevelThickness: 0.011, bevelSegments: 3, curveSegments: 4 }); dg.rotateX(-PI / 2); dg.translate(0, yw - 0.074, 0); B.push(o.malha(dg, vm));
    // o que não gira: a mesa redonda do meio (é nela que se puxa), o cubo do eixo e os suportes pretos
    const F = [o.K.rev([[0.2, 0], [0.165, 0.03], [0.155, 0.3], [0.165, 0.84], [0.19, 0.885], [0.2, 0.905], [0.2, 0.925], [0.19, 0.938], [0.176, 0.94], [0.165, 0.93], [0.16, 0.918]].map(([r, f]) => [r * k, yw + 0.004 + (H - 0.004) * f]), vm, { seg: 36 }), o.cilindro(0.162 * k, 0.006, br, 0, Y(0.918) - 0.004, 0, 32), o.cilindro(0.15 * k, yw - 0.06, o.preto, 0, 0.026, 0, 24)];
    for (let i = 0; i < 4; i++) { const t = ((i + 0.5) * PI) / 2, x = Math.sin(t), z = Math.cos(t), r = 0.55 * k; F.push(o.cano([x * 0.12 * k, 0.075, z * 0.12 * k], [x * r, 0.075, z * r], 0.024, o.preto, 6), o.cilindro(0.026, 0.05, o.preto, x * r, 0.03, z * r, 12), o.cilindro(0.05, 0.03, o.borracha, x * r, 0, z * r, 18, 0.04)); }
    return [F, o.vivo({ t: "gira", eixo: "y", rpm: RPM }, B)];
  },
}; }
