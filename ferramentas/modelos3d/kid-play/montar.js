// Monta o Kid Play (o brinquedão aceso em LED) em three.js e exporta o .glb.
//
// Não há .3ds da fábrica nem medida no cadastro: a montagem e as proporções
// saem da foto do produto no site, com o módulo de 1 m das outras montagens
// da casa. As medidas são ESTIMADAS (o README conta a conta e o que foi
// completado).
//
// Coordenadas em METROS: x da esquerda para a direita (0 é a primeira coluna
// da torre), y para cima, z para a FRENTE (0 é o fundo).
import { criarObra, PI } from "../brinquedao_comum.js";

const o = criarObra("kid-play"), { material, tela, caixa, almofada, espuma, laje, quadro, rede, cilindro, esfera, torno, fio, tubos, toboga, mover } = o;

/* ---------------------------------------------------------------- as medidas */
const RC = 0.05, RT = 0.042; // a coluna acolchoada branca e a travessa verde
const Z = [0.07, 1.06, 2.06]; // o fundo, o meio e a frente
const TORRE = 2.958, CORPO = 2.6, PONTA = 1.76; // o meio da travessa de cima de cada parte (3 m no alto da torre)
const D1 = 0.94, D2 = 1.7; // o 1º e o 2º andar
const X = { a: 0, b: 2.05, c: 3.4, d: 4.36, e: 5.33, f: 6.3, g: 8.23, h: 9.21 };

/* ---------------------------------------------------------------- as cores e as pinturas */
const trama = tela(64, 64, (g, w, h) => { g.clearRect(0, 0, w, h); g.strokeStyle = "#ffffff"; g.lineWidth = 2.6; g.beginPath(); for (const k of [-1, 0, 1]) { g.moveTo(k * w, 0); g.lineTo((k + 1) * w, h); g.moveTo((k + 1) * w, 0); g.lineTo(k * w, h); } g.stroke(); }, { repete: true });
const grama = tela(256, 256, (g, w, h) => { g.fillStyle = "#14701f"; g.fillRect(0, 0, w, h); for (let i = 0; i < 420; i++) { const f = (k) => { const s = Math.sin(i * k) * 43758.5453; return s - Math.floor(s); }, x = f(12.98) * w, y = f(78.23) * h, r = 8 + 12 * f(3.7), t = f(9.1) * 6.3; g.strokeStyle = i % 3 ? "rgba(60,170,60,.55)" : "rgba(6,58,16,.6)"; g.lineWidth = 2.2; for (const [dx, dy] of [[0, 0], [w, 0], [-w, 0], [0, h], [0, -h]]) { g.beginPath(); g.arc(x + dx, y + dy, r, t, t + 1.7); g.stroke(); } } }, { repete: true, jpg: true });
const vazado = tela(256, 128, (g, w, h) => { g.fillStyle = "#f2451c"; g.fillRect(0, 0, w, h); for (let i = 0; i < 4; i++) for (let j = 0; j < 2; j++) { g.globalCompositeOperation = "destination-out"; g.beginPath(); g.ellipse(32 + i * 64, 32 + j * 64, 17, 19, 0, 0, 2 * PI); g.fill(); g.globalCompositeOperation = "source-over"; } }, { repete: true });
const pecas = tela(256, 224, (g, w, h) => { g.fillStyle = "#1c7fb8"; g.fillRect(0, 0, w, h); const c = ["#ff4fa8", "#ffd51f", "#2fae3f", "#f2451c", "#8a4fd0", "#36b6f0"]; for (let i = 0; i < 26; i++) { const f = (k) => { const s = Math.sin(i * k + 1.3) * 43758.5453; return s - Math.floor(s); }; g.fillStyle = c[i % 6]; g.beginPath(); if (i % 3) g.arc(f(12.98) * w, f(78.23) * h, 14 + 20 * f(5.1), 0, 2 * PI); else g.roundRect(f(12.98) * w - 24, f(78.23) * h - 24, 48, 48, 14); g.fill(); } }, { jpg: true });
const M = {
  coluna: material("colunas-acesas", { color: "#fbfff0", emissive: "#d9ffd0", emissiveIntensity: 0.45, roughness: 0.4 }), tubo: material("travessas-verdes", { color: "#12a05a", roughness: 0.35 }), led: material("led-ciano", { color: "#c8fff2", emissive: "#2ff5c8", emissiveIntensity: 1.7, roughness: 0.3 }), piso: material("pisos-verdes", { color: "#14782a", roughness: 0.6 }),
  grama: material("tapete-de-grama", { map: grama, roughness: 0.95 }), beira: material("beira-do-tapete", { color: "#0b3f14", roughness: 0.95 }), rede: material("rede-preta", { map: trama, color: "#1c211f", alphaTest: 0.3, side: 2, roughness: 0.9 }),
  amarelo: material("amarelo", { color: "#ffe312", roughness: 0.4, side: 2 }), vermelho: material("vermelho", { color: "#f2401c", roughness: 0.45, side: 2 }), laranja: material("laranja", { color: "#ff7a12", roughness: 0.4, side: 2 }), azul: material("azul", { color: "#1450e6", roughness: 0.22, side: 2 }), azulLona: material("lona-azul", { color: "#1d55c0", roughness: 0.6, side: 2 }), verde: material("verde", { color: "#2fc33a", roughness: 0.45 }),
  tobA: material("toboga-laranja", { color: "#ff7a12", roughness: 0.16 }), tobB: material("toboga-amarelo", { color: "#ffd80f", roughness: 0.16 }), tobC: material("toboga-vermelho", { color: "#f2501c", roughness: 0.16 }), rolo: material("rolo-vazado", { map: vazado, alphaTest: 0.5, side: 2, roughness: 0.35 }), pecas: material("painel-de-pecas", { map: pecas, roughness: 0.6 }),
};

/* ---------------------------------------------------------------- 1. as colunas brancas acesas e as travessas verdes com a fita de LED */
const coluna = (x, iz, alto) => { cilindro(M.coluna, [x, 0.03, Z[iz]], [x, alto + 0.02, Z[iz]], RC, { lados: 12 }); torno(M.tubo, [[0.07, 0.018], [0.07, 0.03], [RC, 0.05]], [x, 0, Z[iz]], 12); };
for (const x of [X.a, X.b]) for (const i of [0, 1, 2]) coluna(x, i, TORRE); for (const i of [0, 1]) for (const x of [X.c, X.d, X.e, X.f]) coluna(x, i, CORPO); for (const x of [X.c, X.d]) coluna(x, 2, CORPO); coluna(X.f, 2, PONTA); for (const x of [X.g, X.h]) for (const i of [0, 1, 2]) coluna(x, i, PONTA);
const T = tubos(M.tubo, RT, 10);
/** A travessa verde; `led` = a direção [x, y, z] do lado de fora, onde a fita acesa fica colada. */
const viga = (a, b, led) => { T(a, b); if (led) { const k = RT + 0.006, n = Math.hypot(...led), d = led.map((v) => (v / n) * k); cilindro(M.led, a.map((v, i) => v + d[i]), b.map((v, i) => v + d[i]), 0.016, { lados: 6 }); } };
const quadroDeCima = (x0, x1, i0, i1, y) => { const F = [0, 0.4, 1], A = [0, 0.4, -1]; viga([x0, y, Z[i1]], [x1, y, Z[i1]], F); viga([x0, y, Z[i0]], [x1, y, Z[i0]], A); };
// a torre: em cima, no 2º andar e no pé do fundo
quadroDeCima(X.a, X.b, 0, 2, TORRE); viga([X.a, TORRE, Z[0]], [X.a, TORRE, Z[2]], [-1, 0.4, 0]); viga([X.b, TORRE, Z[0]], [X.b, TORRE, Z[2]], [1, 0.4, 0]); quadroDeCima(X.a, X.b, 0, 2, D2); viga([X.a, D2, Z[0]], [X.a, D2, Z[2]], [-1, 0.4, 0]); viga([X.b, D2, Z[0]], [X.b, D2, Z[2]]); viga([X.a, 0.07, Z[0]], [X.b, 0.07, Z[0]]); viga([X.a, 0.07, Z[0]], [X.a, 0.07, Z[2]]);
// o corpo de dois andares, com a varanda do tobogã avançada
for (const y of [CORPO, D2]) { quadroDeCima(X.b, X.c, 0, 1, y); viga([X.c, y, Z[0]], [X.f, y, Z[0]], [0, 0.4, -1]); viga([X.d, y, Z[1]], [X.f, y, Z[1]], [0, 0.4, 1]); viga([X.c, y, Z[1]], [X.d, y, Z[1]]); viga([X.c, y, Z[2]], [X.d, y, Z[2]], [0, 0.4, 1]); viga([X.c, y, Z[1]], [X.c, y, Z[2]], [-1, 0.4, 0]); viga([X.d, y, Z[1]], [X.d, y, Z[2]], [1, 0.4, 0]); for (const x of [X.c, X.d, X.e, X.f]) viga([x, y, Z[0]], [x, y, Z[1]]); }
viga([X.c, D1, Z[1]], [X.f, D1, Z[1]], [0, 0.4, 1]); viga([X.c, D1, Z[0]], [X.f, D1, Z[0]], [0, 0.4, -1]); for (const x of [X.c, X.d, X.e, X.f]) viga([x, D1, Z[0]], [x, D1, Z[1]]); viga([X.b, 0.07, Z[0]], [X.h, 0.07, Z[0]]); viga([X.e, 0.07, Z[1]], [X.f, 0.07, Z[1]]);
// a ponta das rampas: o quadro de cima, o piso de 0,90 m e as travessas inclinadas
viga([X.f, PONTA, Z[2]], [X.h, PONTA, Z[2]], [0, 0.4, 1]); viga([X.f, PONTA, Z[1]], [X.f, PONTA, Z[2]], [-1, 0.4, 0]); viga([X.g, PONTA, Z[0]], [X.h, PONTA, Z[0]], [0, 0.4, -1]); viga([X.g, PONTA, Z[1]], [X.h, PONTA, Z[1]], [0, 1, 0.3]); viga([X.g, PONTA, Z[0]], [X.g, PONTA, Z[2]], [0, 1, 0]); viga([X.h, PONTA, Z[0]], [X.h, PONTA, Z[2]], [1, 0.4, 0]);
for (const i of [0, 1]) viga([X.f, CORPO, Z[i]], [X.g, PONTA, Z[i]], [0.3, 0.8, i ? 0.7 : -0.7]); viga([X.g, D1, Z[2]], [X.h, D1, Z[2]], [0, 0.4, 1]); viga([X.g, D1, Z[0]], [X.h, D1, Z[0]], [0, 0.4, -1]); viga([X.g, D1, Z[0]], [X.g, D1, Z[2]]); viga([X.h, D1, Z[0]], [X.h, D1, Z[2]], [1, 0.4, 0]); viga([X.h, 0.07, Z[0]], [X.h, 0.07, Z[2]]);
for (const i of [1, 2]) viga([X.f, 0.05, Z[i]], [X.g, D1, Z[i]], i === 2 ? [0, 0.4, 1] : null); for (const i of [0, 1]) viga([X.g, D1, Z[i]], [X.f, D2, Z[i]], i ? [0, 0.4, 1] : null); T.fechar();

/* ---------------------------------------------------------------- 2. os pisos, as rampas com as pegas e o tapete */
const andar = (x0, x1, i0, i1, y, furos) => laje(M.piso, [[x0, Z[i0]], [x1, Z[i0]], [x1, Z[i1]], [x0, Z[i1]]], y + 0.012, 0.032, furos);
andar(X.a, X.b, 0, 2, D2); andar(X.b, X.c, 0, 1, D2); andar(X.c, X.d, 0, 2, D2); andar(X.d + 0.001, X.e, 0, 1, D2); // no 3º vão, a passagem para o andar de baixo
const vao = [[5.62, 0.14], [6.2, 0.14], [6.2, 0.7], [5.62, 0.7]]; andar(X.e + 0.001, X.f, 0, 1, D2, [vao]); andar(X.c, X.f, 0, 1, D1); andar(X.g, X.h, 0, 2, D1);
almofada(M.amarelo, 5.64, 6.18, D1 + 0.046, D1 + 0.42, 0.16, 0.68, 0.03); almofada(M.amarelo, X.e + 0.07, X.f - 0.07, 0.02, 0.17, Z[0] + 0.08, Z[1] - 0.06, 0.03);
/** A rampa de (x0, y0) a (x1, y1) entre duas linhas de colunas, com as pegas de espuma atravessadas. */
function rampa(x0, y0, x1, y1, i, cores) {
  const e = 0.03, L = Math.hypot(x1 - x0, y1 - y0), t = Math.atan2(y1 - y0, x1 - x0), z0 = Z[i], z1 = Z[i + 1], up = 0.035, n = [-Math.sin(t) * up, Math.cos(t) * up], c = (x, y, z) => [x + n[0], y + n[1], z];
  quadro(M.piso, c(x0, y0, z1), c(x1, y1, z1), c(x1, y1, z0), c(x0, y0, z0)); quadro(M.piso, c(x0, y0 - e, z0), c(x1, y1 - e, z0), c(x1, y1 - e, z1), c(x0, y0 - e, z1)); quadro(M.piso, c(x0, y0 - e, z1), c(x1, y1 - e, z1), c(x1, y1, z1), c(x0, y0, z1)); quadro(M.piso, c(x1, y1 - e, z0), c(x0, y0 - e, z0), c(x0, y0, z0), c(x1, y1, z0));
  cores.forEach((m, k) => { const f = (k + 0.75) / (cores.length + 0.5), g = espuma(m, 0.17, 0.09, 0.66, null, 0.035); g.rotateY(0.16); g.rotateZ(t); g.translate(x0 + (x1 - x0) * f + n[0], y0 + (y1 - y0) * f + n[1] - 0.002, (z0 + z1) / 2); }); void L;
}
rampa(X.f + 0.05, 0.03, X.g, D1 + 0.005, 1, [M.amarelo, M.vermelho, M.azul, M.amarelo]); rampa(X.f, D2 + 0.005, X.g, D1 + 0.005, 0, [M.vermelho, M.amarelo, M.verde, M.azul]);
// o tapete de grama de cantos redondos
const [tx0, tx1, tz1, rq] = [-0.35, 9.55, 3.2, 0.45], tapete = [[tx1 - rq, rq, -90], [tx1 - rq, tz1 - rq, 0], [tx0 + rq, tz1 - rq, 90], [tx0 + rq, rq, 180]].flatMap(([x, z, a]) => Array.from({ length: 9 }, (_, i) => { const t = ((a + (i / 8) * 90) * PI) / 180; return [x + Math.cos(t) * rq, z + Math.sin(t) * rq]; }));
laje(M.beira, tapete, 0, 0.014); { const p0 = tapete.map(([x, z]) => [4.6 + (x - 4.6) * 0.9988, 1.6 + (z - 1.6) * 0.996]), g = laje(M.grama, p0, 0.0142, 0.004), p = g.attributes.position, u = g.attributes.uv; for (let i = 0; i < p.count; i++) u.setXY(i, p.getX(i) * 0.9, p.getZ(i) * 0.9); }

/* ---------------------------------------------------------------- 3. as redes pretas em volta do que é alto */
const red = (x0, z0, x1, z1, y0, y1, y0b = y0, y1b = y1) => rede(M.rede, [x0, y0, z0], [x1, y0b, z1], [x1, y1b, z1], [x0, y1, z0], 0.13);
red(X.a, Z[0], X.a, Z[2], 0.07, TORRE); red(X.a, Z[0], X.b, Z[0], 0.07, TORRE); red(X.b, Z[1], X.b, Z[2], D2, TORRE); red(X.b, Z[0], X.b, Z[1], CORPO, TORRE); red(X.a, Z[2], X.b, Z[2], D2, TORRE); red(X.b, Z[0], X.f, Z[0], 0.07, CORPO); red(X.b, Z[1], X.c, Z[1], D2, CORPO); red(X.c, Z[1], X.c, Z[2], D2, CORPO);
{ const r = Z[1] - 0.026, f = Z[2] - 0.026; red(X.d, r, X.f, r, D2, CORPO); red(X.d - 0.026, Z[1], X.d - 0.026, Z[2], D2, CORPO); red(X.e, r, X.f, r, D1, D2); red(X.g, f, X.h, f, D1, PONTA); } // por trás das rodas amarelas
red(X.f, Z[0], X.g, Z[0], 0.07, CORPO, 0.07, PONTA); red(X.f, Z[1], X.g, Z[1], D2, CORPO, D1, PONTA); red(X.g, Z[0], X.h, Z[0], 0.07, PONTA); red(X.h, Z[0], X.h, Z[2], 0.07, PONTA); red(X.f + 0.05, Z[2], X.g, Z[2], 0.09, 0.95, D1, PONTA); red(X.f + 0.05, Z[2], X.g, Z[2], 0.022, 0.03, 0.022, D1); // a da rampa da frente vem fina, e fecha também embaixo dela

/* ---------------------------------------------------------------- 4. o que tem para brincar */
/** A roda amarela em X, presa na grade: o aro chato, o X e as seis pontas. `lado`: em pé de frente (0) ou de lado (90 graus). */
function roda(x, y, z, r, lado) { const g = [], pos = (q) => { if (lado) q.rotateY(PI / 2); q.translate(x, y, z); }; const n = 28, fora = [], dentro = []; for (let i = 0; i < n; i++) { const t = (i / n) * 2 * PI; fora.push([Math.cos(t) * r, Math.sin(t) * r]); dentro.push([Math.cos(t) * r * 0.79, Math.sin(t) * r * 0.79]); } const emPe = (l, furos) => { const q = laje(M.amarelo, l.map(([a, b]) => [a, b]), -0.017, 0.034, furos); q.rotateX(PI / 2); return q; }; g.push(emPe(fora, [dentro])); for (const t of [PI / 4, -PI / 4]) { const c = Math.cos(t), s = Math.sin(t), h = r * 0.095, L = r * 0.82; g.push(emPe([[-L, -h], [L, -h], [L, h], [-L, h]].map(([a, b]) => [a * c - b * s, a * s + b * c]))); } for (let i = 0; i < 6; i++) { const t = (i / 6) * 2 * PI + PI / 6, c = Math.cos(t), s = Math.sin(t), h = 0.018; g.push(emPe([[r * 0.97, -h], [r + 0.045, -h], [r + 0.045, h], [r * 0.97, h]].map(([a, b]) => [a * c - b * s, a * s + b * c]))); } g.forEach(pos); }
roda(X.d, D2 + 0.44, (Z[1] + Z[2]) / 2, 0.35, 1); roda((X.e + X.f) / 2, D2 + 0.44, Z[1], 0.35, 0); roda((X.e + X.f) / 2, D1 + 0.42, Z[1], 0.32, 0); roda((X.e + X.f) / 2, 0.5, Z[0], 0.3, 0); roda((X.g + X.h) / 2, D1 + 0.43, Z[2], 0.34, 0);
// a bola grande amarela, pendurada na torre
esfera(M.amarelo, [1.25, D2 + 0.46, 1.32], 0.36, 28, 18); cilindro(M.tubo, [1.25, D2 + 0.8, 1.32], [1.25, TORRE, 1.32], 0.012, { lados: 6 }); T([1.25, TORRE, Z[0]], [1.25, TORRE, Z[2]]);
// a passagem da torre: o bloco vermelho vazado com o tampo azul
almofada(M.vermelho, 2.45, 2.95, D2 + 0.046, D2 + 0.4, 0.14, 0.62, 0.03); almofada(M.azulLona, 2.43, 2.97, D2 + 0.402, D2 + 0.47, 0.12, 0.64, 0.02);
// o rolo vermelho vazado, no 2º andar: dá para passar por dentro
{ const y = D2 + 0.44, z = 0.55, x0 = X.d + 0.12, x1 = X.e - 0.12, r = 0.36, g = cilindro(M.rolo, [x0, y, z], [x1, y, z], r, { lados: 28, aberto: true }), u = g.attributes.uv; for (let i = 0; i < u.count; i++) u.setXY(i, u.getX(i) * 4, u.getY(i) * 2); for (const x of [x0, x1]) fio(M.piso, Array.from({ length: 16 }, (_, i) => { const t = (i / 16) * 2 * PI; return [x, y + Math.cos(t) * r, z + Math.sin(t) * r]; }), 0.03, { seg: 32, lados: 6, fecha: true }); for (const x of [x0 + 0.1, x1 - 0.1]) caixa(M.piso, x - 0.03, x + 0.03, D2 + 0.03, y - r + 0.012, z - 0.16, z + 0.16); }
// os painéis do fundo: as peças coloridas em cima, a lona azul com a corda no andar do meio
quadro(M.pecas, [X.e + 0.06, D2 + 0.06, Z[0] + 0.03], [X.f - 0.06, D2 + 0.06, Z[0] + 0.03], [X.f - 0.06, CORPO - 0.06, Z[0] + 0.03], [X.e + 0.06, CORPO - 0.06, Z[0] + 0.03]); caixa(M.azulLona, X.c + 0.06, X.f - 0.06, D1 + 0.05, D2 - 0.28, Z[0] + 0.055, Z[0] + 0.075); cilindro(M.vermelho, [X.c, D1 + 0.36, Z[0] + 0.095], [X.f, D1 + 0.36, Z[0] + 0.095], 0.012, { lados: 6 }); cilindro(M.amarelo, [X.c, D2 - 0.18, Z[0] + 0.02], [X.f, D2 - 0.18, Z[0] + 0.02], 0.02, { lados: 8 });
// o boneco vermelho de empurrar e os blocos, na ponta
torno(M.vermelho, [[0, 0], [0.13, 0.01], [0.16, 0.08], [0.15, 0.2], [0.1, 0.3], [0.075, 0.34], [0.11, 0.4], [0.12, 0.47], [0.09, 0.54], [0, 0.57]], [8.86, D1 + 0.05, 0.42], 18); almofada(M.amarelo, 8.34, 8.66, D1 + 0.046, D1 + 0.18, 0.2, 0.7, 0.03); almofada(M.laranja, 8.36, 8.64, D1 + 0.182, D1 + 0.3, 0.26, 0.64, 0.03);
// o painel laranja e o tobogã: uma volta inteira em gomos laranja, amarelo e vermelho, até o colchão
{ const bx = 3.88, by = 2.13, r = 0.325, l = Array.from({ length: 28 }, (_, i) => { const t = (i / 28) * 2 * PI; return [bx + Math.cos(t) * r, by + Math.sin(t) * r]; }), g = laje(M.laranja, [[X.c + 0.04, D2 + 0.03], [X.d - 0.04, D2 + 0.03], [X.d - 0.04, CORPO - 0.03], [X.c + 0.04, CORPO - 0.03]], -0.009, 0.018, [l]), p = g.attributes.position; for (let i = 0; i < p.count; i++) p.setXYZ(i, p.getX(i), p.getZ(i), Z[2] - p.getY(i)); g.computeVertexNormals(); const ix = p.array; for (let i = 0; i < ix.length; i += 9) for (let k = 0; k < 3; k++) { const v = ix[i + 3 + k]; ix[i + 3 + k] = ix[i + 6 + k]; ix[i + 6 + k] = v; } g.computeVertexNormals(); }
const cam = [[3.88, 2.13, Z[2] - 0.012]]; for (let i = 0; i <= 18; i++) { const t = (i / 18) * 2 * PI; cam.push([3.21 + Math.cos(t) * 0.67, 2.11 - 1.52 * (i / 18), 2.17 + Math.sin(t) * 0.5]); } cam.push([3.88, 0.5, 2.36]);
toboga(cam, 0.33, [M.tobA, M.tobA, M.tobB, M.tobB, M.tobC, M.tobB, M.tobB], { seg: 77, lados: 22 });
almofada(M.vermelho, 3.3, 4.28, 0.018, 0.12, 2.3, 3.06, 0.02); almofada(M.amarelo, 4.36, 5.36, 0.018, 0.12, 2.5, 3.12, 0.02);
// o escorregador duplo azul, ondulado, saindo do andar do meio
{ const P = [[Z[1] + 0.03, D1 + 0.05], [1.2, 0.965], [1.36, 0.85], [1.6, 0.6], [1.86, 0.42], [2.12, 0.27], [2.36, 0.17], [2.56, 0.145], [2.72, 0.14]], seg = 26, c = []; const C = (t) => { const n = P.length - 1, i = Math.min(n - 1, Math.floor(t * n)), f = t * n - i, q = (k) => P[Math.max(0, Math.min(n, k))], a = q(i - 1), b = q(i), d = q(i + 1), e = q(i + 2); return [0, 1].map((k) => 0.5 * (2 * b[k] + (d[k] - a[k]) * f + (2 * a[k] - 5 * b[k] + 4 * d[k] - e[k]) * f * f + (3 * b[k] - a[k] - 3 * d[k] + e[k]) * f ** 3)); }; for (let i = 0; i <= seg; i++) c.push(C(i / seg));
  const x0 = 4.47, x1 = 5.23, xm = (x0 + x1) / 2; for (const [a, b] of [[x0, xm], [xm, x1]]) for (let i = 0; i < seg; i++) { const [z, y] = c[i], [w, v] = c[i + 1]; quadro(M.azul, [a, v, w], [b, v, w], [b, y, z], [a, y, z]); quadro(M.azul, [a, y - 0.03, z], [b, y - 0.03, z], [b, v - 0.03, w], [a, v - 0.03, w]); }
  for (const x of [x0, xm, x1]) { const h = x === xm ? 0.075 : 0.115, l = 0.022; for (let i = 0; i < seg; i++) { const [z, y] = c[i], [w, v] = c[i + 1]; for (const s of [-1, 1]) { const q = [[x + s * l, y - 0.035, z], [x + s * l, v - 0.035, w], [x + s * l, v + h, w], [x + s * l, y + h, z]]; quadro(M.azul, ...(s > 0 ? q.slice().reverse() : q)); } } fio(M.azul, c.map(([z, y]) => [x, y + h, z]), l * 1.15, { seg: 34, lados: 7 }); for (const [z, y] of [c[0], c[seg]]) caixa(M.azul, x - l, x + l, y - 0.035, y + h, z - 0.004, z + 0.004); } caixa(M.azul, x0, x1, c[seg][1] - 0.03, c[seg][1], c[seg][0] - 0.004, c[seg][0] + 0.004); }

/* ---------------------------------------------------------------- o fim */
void mover; void rede; o.terminar();
window.vistasDeConferencia = { foto: [[5.78, 3.89, 10.25], [0.47, 1.24, -0.18], 29.9], frente: [[0, 2.1, 12.5], [0, 1.3, 0], 40], esq34: [[-8.5, 4.2, 7.0], [0, 1.1, 0], 38], dir34: [[8.5, 4.2, 7.0], [0, 1.1, 0], 38], costas: [[3.5, 4.0, -9.5], [0, 1.1, 0], 40], cima: [[0, 15, 0.01], [0, 0, 0], 40], toboga: [[-2.8, 1.9, 5.0], [-0.9, 1.1, 0.4], 38], rampas: [[1.2, 2.4, 5.4], [2.9, 0.9, 0], 40] };
window.fotosDoCadastro = { frente: [[0.2, 2.5, 11.5], [0, 1.3, 0], 40], lado_esquerdo: [[-7.6, 3.8, 8.2], [0, 1.1, 0], 38], lado_direito: [[7.6, 3.8, 8.2], [0, 1.1, 0], 38] };
