// Monta o Brinquedão Modelo 1 (o da floresta tropical) em three.js e exporta o .glb.
//
// Não há .3ds da fábrica: a montagem sai da foto do produto no site e as
// medidas do cadastro (2,60 m de altura × 7,00 m de comprimento × 2,00 m de
// profundidade). O README diz o que a foto mostra e o que foi completado.
//
// Coordenadas em METROS: x da esquerda para a direita (0 é a primeira
// coluna), y para cima, z para a FRENTE (0 é o fundo).
import { criarObra, PI } from "../brinquedao_comum.js";

const o = criarObra("brinquedao-modelo-1"), { material, tela, caixa, almofada, laje, quadro, rede, cilindro, torno, fio, tubos, arco, escada, toboga, bolinhas } = o;

/* ---------------------------------------------------------------- as medidas */
const R = 0.038, TOPO = 2.6, YT = TOPO - R; // o tubo e a travessa de cima
const ZB = 0.064, ZM = 0.87, ZF = 1.66; // as três linhas de colunas: o fundo, o meio (a frente do miolo) e a frente das pontas
const Y0 = 0.17, Y1 = 0.92, Y2 = 1.45; // o piso de baixo do miolo, a prancha amarela e o 2º andar (o meio do tubo)
const YC = 0.5, YP = 0.3; // a beira da cama elástica e a da piscina de bolinhas

/* ---------------------------------------------------------------- as cores e as pinturas */
const folha = (g, x, y, c, l, giro, cor, luz) => { g.save(); g.translate(x, y); g.rotate(giro); g.fillStyle = cor; g.beginPath(); g.moveTo(0, 0); g.quadraticCurveTo(c * 0.45, -l, c, 0); g.quadraticCurveTo(c * 0.45, l * 0.75, 0, 0); g.fill(); if (luz) { g.strokeStyle = luz; g.lineWidth = Math.max(1, l * 0.12); g.beginPath(); g.moveTo(c * 0.04, 0); g.quadraticCurveTo(c * 0.5, -l * 0.16, c * 0.95, 0); g.stroke(); } g.restore(); };
const palma = (g, x, y, c, cor, luz, n = 9) => { for (let i = 0; i < n; i++) { const t = PI + (i / (n - 1)) * PI, k = 0.8 + 0.25 * Math.sin(i * 2.3); g.save(); g.translate(x, y); g.rotate(t); const cx = c * k; g.fillStyle = i % 2 ? cor : luz; g.beginPath(); g.moveTo(0, 0); const s = Math.cos(t) < 0 ? -1 : 1; g.quadraticCurveTo(cx * 0.55, -s * cx * 0.32, cx, s * cx * 0.32); for (let q = 9; q > 0; q--) { const u = q / 10, px = cx * u, py = -s * cx * 0.3 * (4 * u * (1 - u)) * 0.6 + s * cx * 0.3 * u * u; g.lineTo(px - cx * 0.02, py + s * cx * 0.13 * (0.6 + 0.4 * Math.sin(u * PI))); g.lineTo(px - cx * 0.05, py + s * cx * 0.03); } g.closePath(); g.fill(); g.restore(); } };
const tronco = (g, x0, y0, x1, y1, l0, l1, cor, luz) => { const m = (x0 + x1) / 2 + (x1 - x0) * 0.35, my = (y0 + y1) / 2; const c = (dx0, dx1, k) => { g.beginPath(); g.moveTo(x0 + dx0 * l0, y0); g.quadraticCurveTo(m + dx0 * (l0 + l1) * 0.5, my, x1 + dx0 * l1, y1); g.lineTo(x1 + dx1 * l1, y1); g.quadraticCurveTo(m + dx1 * (l0 + l1) * 0.5, my, x0 + dx1 * l0, y0); g.closePath(); g.fillStyle = k; g.fill(); }; c(-0.5, 0.5, cor); c(-0.42, -0.08, luz); g.strokeStyle = "rgba(60,25,5,.35)"; g.lineWidth = 2; for (let i = 1; i < 9; i++) { const f = i / 9, q = (1 - f) * (1 - f), w = 2 * f * (1 - f), e = f * f, x = q * x0 + w * m + e * x1, y = q * y0 + w * my + e * y1, l = (l0 + (l1 - l0) * f) * 0.5; g.beginPath(); g.moveTo(x - l, y + 2); g.quadraticCurveTo(x, y + 6, x + l, y); g.stroke(); } };
const moita = (g, x, y, k, cores) => { for (let i = 0; i < 9; i++) { const t = -PI * 0.93 + (i / 8) * PI * 0.86; folha(g, x + Math.cos(t) * 4 * k, y, (62 + 26 * Math.sin(i * 1.9)) * k, 11 * k, t, cores[i % cores.length], "rgba(235,255,190,.55)"); } };
/** O painel do fundo: a floresta tropical de 6 m, da primeira à última coluna (desenho nosso). */
function floresta(g, W, H) {
  const s = (a, c) => { const q = g.createLinearGradient(...a); c.forEach(([p, k]) => q.addColorStop(p, k)); return q; }, X = (m) => (m / 6) * W, Y = (m) => H - ((m - 0.1) / 2.5) * H;
  g.fillStyle = s([0, 0, 0, H], [[0, "#8fc7b6"], [0.45, "#4f9f8c"], [0.8, "#2f7a63"], [1, "#2b6b4d"]]); g.fillRect(0, 0, W, H);
  for (const [x, y, r, c] of [[3.3, 2.1, 1.2, "255,255,250"], [1.5, 1.5, 0.8, "190,232,214"], [4.7, 1.8, 0.9, "200,236,222"]]) { const q = g.createRadialGradient(X(x), Y(y), 0, X(x), Y(y), X(r)); q.addColorStop(0, `rgba(${c},.75)`); q.addColorStop(1, `rgba(${c},0)`); g.fillStyle = q; g.fillRect(0, 0, W, H); }
  // a mata do fundo, em silhuetas claras
  g.globalAlpha = 0.45; for (let i = 0; i < 34; i++) { const x = ((i * 0.618) % 1) * W, l = 6 + (i % 5) * 5; g.fillStyle = i % 2 ? "#2d7564" : "#3a8a74"; g.fillRect(x, 0, l, H * 0.86); } g.globalAlpha = 0.5; for (let i = 0; i < 15; i++) palma(g, ((i * 0.381 + 0.06) % 1) * W, Y(1.0 + ((i * 7) % 10) * 0.13), 74, "#2f7d66", "#3c8f74", 8); g.globalAlpha = 1;
  // o chão de areia no miolo
  g.fillStyle = s([0, Y(0.62), 0, H], [[0, "#f0b45c"], [0.5, "#f7cf86"], [1, "#e79a3f"]]); g.beginPath(); g.moveTo(X(1.7), H); g.quadraticCurveTo(X(2.0), Y(0.6), X(2.9), Y(0.62)); g.quadraticCurveTo(X(3.9), Y(0.68), X(4.5), Y(0.5)); g.lineTo(X(4.8), H); g.fill(); g.fillStyle = "rgba(190,95,30,.45)"; for (const [x, y, l] of [[2.4, 0.42, 0.5], [3.1, 0.5, 0.4], [3.7, 0.36, 0.5], [2.9, 0.28, 0.7]]) { g.beginPath(); g.ellipse(X(x), Y(y), X(l) / 2, 5, 0, 0, 2 * PI); g.fill(); }
  // os troncos e as palmeiras da frente
  for (const [x0, x1, l] of [[0.18, 0.12, 34], [0.62, 0.55, 40], [1.08, 1.02, 24], [2.0, 2.06, 18], [4.18, 4.1, 26], [5.15, 5.2, 30], [5.86, 5.9, 34]]) tronco(g, X(x0), H, X(x1), 0, l * 1.35, l, "#6b3f22", "#c9762f");
  for (const [x0, x1, y, c] of [[1.38, 1.62, 1.95, 150], [2.62, 2.5, 1.5, 96], [4.62, 4.74, 1.78, 136], [3.62, 3.74, 1.32, 78]]) { tronco(g, X(x0), Y(0.4), X(x1), Y(y), 26, 15, "#9a5424", "#e59a45"); palma(g, X(x1), Y(y), c * (W / 1536), "#8ed32f", "#c5ee4b", 9); }
  // as folhas largas das pontas e as moitas de baixo
  for (const [x, y, c, l, t, k] of [[-0.05, 1.95, 175, 44, -0.35, "#7fcf3a"], [-0.05, 1.5, 150, 40, 0.18, "#5cbf3f"], [-0.05, 1.05, 190, 44, -0.12, "#2ba066"], [6.05, 1.9, 170, 42, PI + 0.4, "#7fcf3a"], [6.05, 1.35, 160, 40, PI - 0.1, "#46b04b"], [4.85, 1.0, 180, 26, -0.5, "#9bd64a"], [5.75, 0.95, 160, 28, PI + 0.55, "#b4e455"]]) folha(g, X(x), Y(y), c, l, t, k, "rgba(240,255,200,.6)");
  for (const [x, k] of [[0.35, 1.25], [0.85, 1.1], [1.25, 1.5], [1.75, 1.35], [2.15, 1.0], [4.1, 1.25], [4.55, 1.35], [5.0, 1.2], [5.45, 1.5], [5.85, 1.2]]) moita(g, X(x), Y(0.5), k, ["#6fc93a", "#a5e044", "#4db24a", "#c3ec55"]); for (const [x, k] of [[2.5, 0.6], [3.35, 0.55], [3.9, 0.7]]) moita(g, X(x), Y(0.42), k, ["#5cbf3f", "#93d844"]);
}
/** O personagem do painel: uma raposinha nossa, com um coco na mão (não é a figura da foto). */
function raposa(g, W) {
  const k = W / 512, el = (x, y, a, b, c, t = 0) => { g.fillStyle = c; g.beginPath(); g.ellipse(x * k, y * k, a * k, b * k, t, 0, 2 * PI); g.fill(); g.stroke(); }, po = (c, ...p) => { g.fillStyle = c; g.beginPath(); p.forEach(([x, y, cx, cy], i) => (i ? (cx === undefined ? g.lineTo(x * k, y * k) : g.quadraticCurveTo(cx * k, cy * k, x * k, y * k)) : g.moveTo(x * k, y * k))); g.closePath(); g.fill(); g.stroke(); };
  g.fillStyle = "#eef3e6"; g.fillRect(0, 0, W, W); g.lineWidth = 0; g.strokeStyle = "rgba(0,0,0,0)"; g.globalAlpha = 0.55; for (const [x, y, c, t] of [[-10, 40, 210, 0.35], [520, 30, 220, PI - 0.4], [-10, 470, 230, -0.45], [525, 480, 230, PI + 0.42], [256, -20, 170, 1.4], [120, -15, 150, 1.0], [400, -15, 150, 2.1]]) folha(g, x * k, y * k, c * k, 40 * k, t, "#bcd9a4", "#dcebc9"); g.globalAlpha = 1;
  g.strokeStyle = "#7a3a1c"; g.lineWidth = 7 * k; g.lineJoin = "round"; const L = "#f28c28", C = "#fff4e2";
  po(L, [345, 420], [470, 300, 470, 430], [430, 420, 505, 380], [330, 452, 400, 470]); po(C, [470, 300], [452, 352, 484, 330], [436, 330, 440, 345]); // o rabo
  el(256, 385, 92, 88, L); el(256, 402, 56, 62, C); el(196, 462, 42, 22, L); el(316, 462, 42, 22, L); // o corpo e os pés
  po(L, [118, 190], [128, 62, 96, 110], [222, 120, 180, 78]); po(L, [394, 190], [384, 62, 416, 110], [290, 120, 332, 78]); g.lineWidth = 0.1; po("#ffd0b8", [142, 158], [142, 96, 128, 120], [190, 124, 168, 100]); po("#ffd0b8", [370, 158], [370, 96, 384, 120], [322, 124, 344, 100]); g.lineWidth = 7 * k;
  po(L, [256, 104], [404, 214, 392, 112], [256, 306, 356, 296], [108, 214, 156, 296], [256, 104, 120, 112]); g.lineWidth = 0.1; po(C, [256, 196], [388, 236, 330, 176], [256, 300, 350, 292], [124, 236, 162, 292], [256, 196, 182, 176]); // a cabeça
  g.fillStyle = "#3a2116"; for (const x of [196, 316]) { g.beginPath(); g.ellipse(x * k, 208 * k, 15 * k, 20 * k, 0, 0, 2 * PI); g.fill(); } g.fillStyle = "#fff"; for (const x of [201, 321]) { g.beginPath(); g.arc(x * k, 201 * k, 6 * k, 0, 2 * PI); g.fill(); } g.fillStyle = "#3a2116"; g.beginPath(); g.ellipse(256 * k, 246 * k, 17 * k, 12 * k, 0, 0, 2 * PI); g.fill(); g.strokeStyle = "#3a2116"; g.lineWidth = 6 * k; g.beginPath(); g.moveTo(222 * k, 264 * k); g.quadraticCurveTo(240 * k, 284 * k, 256 * k, 262 * k); g.quadraticCurveTo(272 * k, 284 * k, 290 * k, 264 * k); g.stroke(); g.fillStyle = "rgba(255,120,100,.45)"; for (const x of [156, 356]) { g.beginPath(); g.ellipse(x * k, 250 * k, 20 * k, 12 * k, 0, 0, 2 * PI); g.fill(); }
  g.strokeStyle = "#4b6b1f"; g.lineWidth = 7 * k; el(256, 400, 62, 56, "#8cc63f"); el(256, 362, 40, 15, "#fdf8e8"); g.strokeStyle = "#e23b4e"; g.lineWidth = 11 * k; g.beginPath(); g.moveTo(262 * k, 362 * k); g.lineTo(282 * k, 300 * k); g.lineTo(312 * k, 292 * k); g.stroke(); g.strokeStyle = "#7a3a1c"; g.lineWidth = 7 * k; el(196, 396, 26, 20, L, 0.5); el(316, 396, 26, 20, L, -0.5); // o coco com o canudo e as patas
}
const madeira = tela(512, 128, (g, w, h) => { g.fillStyle = "#5c3524"; g.fillRect(0, 0, w, h); for (let i = 0; i < 420; i++) { const s = Math.sin(i * 91.7) * 43758.5, f = s - Math.floor(s), q = Math.sin(i * 37.3) * 9631.1, e = q - Math.floor(q); g.fillStyle = `rgba(${i % 3 ? "20,8,4" : "150,90,55"},${0.1 + 0.16 * f})`; g.fillRect(e * w - 60, f * h, 60 + 160 * f, 1 + (i % 3)); } }, { repete: true, jpg: true });
const grama = tela(128, 128, (g, w, h) => { g.fillStyle = "#22912a"; g.fillRect(0, 0, w, h); for (let i = 0; i < 1500; i++) { const s = Math.sin(i * 12.9898) * 43758.5453, f = s - Math.floor(s), q = Math.sin(i * 78.233) * 24634.63, e = q - Math.floor(q); g.fillStyle = ["#1b7a22", "#2ba634", "#38b83f", "#187020"][i % 4]; g.fillRect(f * w, e * h, 1.5, 3); } }, { repete: true, jpg: true });
const furada = tela(128, 128, (g, w, h) => { g.fillStyle = "#e3ea1a"; g.fillRect(0, 0, w, h); g.clearRect(44, 44, 40, 40); }, { repete: true });
const trama = tela(64, 64, (g, w, h) => { g.clearRect(0, 0, w, h); g.strokeStyle = "#ffffff"; g.lineWidth = 3; g.beginPath(); for (const k of [-1, 0, 1]) { g.moveTo(k * w, 0); g.lineTo((k + 1) * w, h); g.moveTo((k + 1) * w, 0); g.lineTo(k * w, h); } g.stroke(); }, { repete: true });
const M = {
  tubo: material("tubos-verdes", { color: "#5d8a3c", roughness: 0.4 }), pe: material("sapatas", { color: "#7f95c4", roughness: 0.4, metalness: 0.3 }), madeira: material("caixa-de-madeira", { map: madeira, roughness: 0.55 }), grama: material("tapete-de-grama", { map: grama, roughness: 0.95 }), beira: material("beira-do-tapete", { color: "#14521a", roughness: 0.95 }),
  laranja: material("laranja", { color: "#ffa010", roughness: 0.5, side: 2 }), amarelo: material("amarelo", { color: "#eef02a", roughness: 0.5, side: 2 }), azul: material("lona-azul", { color: "#1676d6", roughness: 0.6 }), azulClaro: material("azul-claro", { color: "#2f9be8", roughness: 0.45 }), vermelho: material("vermelho", { color: "#e02a2a", roughness: 0.5 }),
  painel: material("painel-floresta", { map: tela(1536, 640, floresta, { jpg: true }), roughness: 0.6 }), costas: material("costas-do-painel", { color: "#3f7f5b", roughness: 0.7 }), mascote: material("painel-do-mascote", { map: tela(512, 512, raposa, { jpg: true }), roughness: 0.5 }), branco: material("branco", { color: "#f2f4ee", roughness: 0.6 }),
  furada: material("chapa-furada", { map: furada, alphaTest: 0.5, side: 2, roughness: 0.5 }), rede: material("rede-de-protecao", { map: trama, color: "#dfe8dc", alphaTest: 0.35, side: 2, roughness: 0.8 }), toboga: material("toboga-laranja", { color: "#ff9110", roughness: 0.16 }), dentro: material("toboga-emenda", { color: "#f07f08", roughness: 0.25 }),
  bolas: [material("bolinhas-laranja", { color: "#ff9c14", roughness: 0.3 }), material("bolinhas-amarelas", { color: "#f2ee2e", roughness: 0.3 }), material("bolinhas-azuis", { color: "#2f9be8", roughness: 0.3 })],
};

/* ---------------------------------------------------------------- 1. a estrutura de tubos, com a sapata em cada pé */
const T = tubos(M.tubo, R, 12), coluna = (x, z, y0 = 0.1) => { T([x, y0, z], [x, YT, z]); torno(M.pe, [[0.064, 0.018], [0.064, 0.03], [0.05, 0.042], [0.047, 0.13], [0.04, 0.136]], [x, 0, z], 14); };
for (const x of [0, 2, 4, 6]) coluna(x, ZF); for (const x of [2, 3, 4, 5, 6]) coluna(x, ZM); for (const x of [0, 1, 2, 3, 4, 5, 6]) coluna(x, ZB);
for (const [a, b] of [[0, 2], [4, 6]]) T([a, YT, ZF], [b, YT, ZF]); T([2, YT, ZM], [6, YT, ZM]); T([0, YT, ZB], [6, YT, ZB]); T([0, YT, ZB], [0, YT, ZF]); for (const x of [2, 4, 6]) T([x, YT, ZB], [x, YT, ZF]); for (const x of [3, 5]) T([x, YT, ZB], [x, YT, ZM]);
// o 2º andar do miolo e o piso de baixo
for (const z of [ZM, ZB]) { T([2, Y2, z], [6, Y2, z]); T([2, Y0, z], [4, Y0, z]); } for (const x of [2, 3, 4, 5, 6]) T([x, Y2, ZB], [x, Y2, ZM]); for (const x of [2, 3, 4]) T([x, Y0, ZB], [x, Y0, ZM]);
// a beira da cama elástica (mais alta) e a da piscina de bolinhas
for (const [a, b, y] of [[0, 2, YC], [4, 6, YP]]) { T([a, y, ZF], [b, y, ZF]); T([a, y, ZB], [b, y, ZB]); T([a, y, ZB], [a, y, ZF]); T([b, y, ZB], [b, y, ZF]); }
// a prancha do meio da subida, a travessa em cima da chapa furada e os dois postes dos rolos
T([2, Y1, ZB], [2, Y1, ZM]); T([2, Y1, ZB], [3, Y1, ZB]); T([3, 2.2, ZM], [4, 2.2, ZM]); for (const z of [ZM, ZB]) T([4.5, Y2, z], [4.5, YT, z]); T.fechar();
arco(M.tubo, 1.0, YC, ZF, 0.32, 0.66, R); arco(M.tubo, 4.5, YP, ZF, 0.32, 0.64, R);

/* ---------------------------------------------------------------- 2. os pisos, as caixas de madeira e o tapete */
const e = 0.03, PISO = 0.03; laje(M.laranja, [[2, ZB], [3, ZB], [3, ZM], [2, ZM]], Y0 + 0.008, PISO); laje(M.amarelo, [[3.001, ZB], [4, ZB], [4, ZM], [3.001, ZM]], Y0 + 0.008, PISO);
laje(M.amarelo, [[2, ZB], [3, ZB], [2, ZM]], Y1 + 0.01, PISO); laje(M.laranja, [[3, ZB], [3, ZM], [2, ZM]], Y2 + 0.008, PISO); laje(M.amarelo, [[3.001, ZB], [4, ZB], [4, ZM], [3.001, ZM]], Y2 + 0.008, PISO); laje(M.laranja, [[4.001, ZB], [6, ZB], [6, ZM], [4.001, ZM]], Y2 + 0.008, PISO);
const tabua = (a, b, y0, y1, uv) => quadro(M.madeira, [a[0], y0, a[1]], [b[0], y0, b[1]], [b[0], y1, b[1]], [a[0], y1, a[1]], [0, 0, uv, (y1 - y0) * 1.6]);
for (const [a, b, y] of [[0, 2, YC], [4, 6, YP]]) { const L = R * 0.7, y0 = 0.035; tabua([a, ZF + L * 0.2], [b, ZF + L * 0.2], y0, y, 2); tabua([b + L * 0.2, ZF], [b + L * 0.2, ZB], y0, y, 1.6); tabua([a - L * 0.2, ZB], [a - L * 0.2, ZF], y0, y, 1.6); tabua([b, ZB - L * 0.2], [a, ZB - L * 0.2], y0, y, 2); }
// a cama elástica: a lona azul e a almofada laranja em volta
const yl = YC + 0.012, lona = [0.36, 1.64, 0.28, ZF - 0.2]; laje(M.azul, [[lona[0] - 0.02, lona[2] - 0.02], [lona[1] + 0.02, lona[2] - 0.02], [lona[1] + 0.02, lona[3] + 0.02], [lona[0] - 0.02, lona[3] + 0.02]], yl - 0.01, 0.012); laje(M.laranja, [[0.03, ZB + 0.03], [1.97, ZB + 0.03], [1.97, ZF - 0.03], [0.03, ZF - 0.03]], yl - 0.012, 0.03, [[[lona[0], lona[2]], [lona[1], lona[2]], [lona[1], lona[3]], [lona[0], lona[3]]]]);
// a piscina: o fundo e as bolinhas de três cores
laje(M.azul, [[4.03, ZB + 0.03], [5.97, ZB + 0.03], [5.97, ZF - 0.03], [4.03, ZF - 0.03]], YP - 0.09, 0.02); bolinhas(M.bolas, 4.05, 5.95, ZB + 0.05, ZF - 0.05, YP + 0.03, 0.058);
escada(M.laranja, 0.68, 1.32, ZF + R + 0.004, 0.46, 0.146); escada(M.amarelo, 4.27, 4.73, ZF + R + 0.004, 0.27, 0.146);
// o tapete de grama ondulado, com a beira escura
const onda = [[-0.17, 1.5], [-0.12, 1.72], [0.12, 1.9], [0.55, 1.99], [1.1, 2.0], [1.7, 1.94], [2.4, 1.85], [3.0, 1.82], [3.55, 1.86], [4.1, 1.95], [4.55, 2.0], [5.0, 1.98], [5.5, 1.87], [6.0, 1.76], [6.5, 1.72], [6.76, 1.66], [6.83, 1.5], [6.8, 1.1], [6.74, 0.5], [6.6, 0.1], [6.3, 0], [3.2, 0], [0.1, 0], [-0.1, 0.12], [-0.165, 0.5]];
// (Chaikin: as curvas ficam por dentro dos pontos; no fim o contorno volta à medida cheia, 7,00 × 2,00 m)
let liso = onda; for (let k = 0; k < 3; k++) liso = liso.flatMap((p, i) => { const q = liso[(i + 1) % liso.length]; return [[0.75 * p[0] + 0.25 * q[0], 0.75 * p[1] + 0.25 * q[1]], [0.25 * p[0] + 0.75 * q[0], 0.25 * p[1] + 0.75 * q[1]]]; });
{ const m = [0, 1].map((k) => [Math.min(...liso.map((p) => p[k])), Math.max(...liso.map((p) => p[k]))]), alvo = [[-0.17, 6.83], [0, 2]]; liso = liso.map((p) => p.map((v, k) => alvo[k][0] + ((v - m[k][0]) / (m[k][1] - m[k][0])) * (alvo[k][1] - alvo[k][0]))); }
laje(M.beira, liso, 0, 0.014); { const g = laje(M.grama, liso.map(([x, z]) => [3.33 + (x - 3.33) * 0.9985, 1 + (z - 1) * 0.996]), 0.0142, 0.004), p = g.attributes.position, u = g.attributes.uv; for (let i = 0; i < p.count; i++) u.setXY(i, p.getX(i) * 2.2, p.getZ(i) * 2.2); }

/* ---------------------------------------------------------------- 3. os painéis e as telas */
const floresta3 = (x0, x1, y0, y1) => { const z = ZB + 0.012, u = (x) => x / 6, v = (y) => (y - 0.1) / 2.5; quadro(M.painel, [x0, y0, z], [x1, y0, z], [x1, y1, z], [x0, y1, z], [u(x0), v(y0), u(x1), v(y1)]); quadro(M.costas, [x1, y0, z - 0.012], [x0, y0, z - 0.012], [x0, y1, z - 0.012], [x1, y1, z - 0.012]); };
floresta3(0, 2, YC, YT); floresta3(2, 4, Y0, YT); floresta3(4, 6, YP, YT);
const painel = (nome, x0, x1, y0, y1, uv) => { const z = ZM + 0.012; quadro(nome, [x0, y0, z], [x1, y0, z], [x1, y1, z], [x0, y1, z], uv); };
painel(M.mascote, 2.03, 2.97, Y2 + 0.03, YT - 0.03); quadro(M.branco, [2.97, Y2 + 0.03, ZM], [2.03, Y2 + 0.03, ZM], [2.03, YT - 0.03, ZM], [2.97, YT - 0.03, ZM]); painel(M.furada, 3.03, 3.97, Y2 + 0.03, 2.17, [0, 0, 14, 10.2]);
// o painel laranja com a boca do tobogã
{ const n = 28, bx = 5.5, by = 1.93, r = 0.315, l = []; for (let i = 0; i < n; i++) { const t = (i / n) * 2 * PI; l.push([bx + Math.cos(t) * r, by + Math.sin(t) * r]); } const g = laje(M.laranja, [[5.03, Y2 + 0.03], [5.97, Y2 + 0.03], [5.97, YT - 0.03], [5.03, YT - 0.03]], 0, 0.018, [l]); g.rotateX(PI / 2); const p = g.attributes.position; for (let i = 0; i < p.count; i++) p.setXYZ(i, p.getX(i), -p.getY(i), p.getZ(i)); /* ver abaixo */ g.computeVertexNormals(); for (let i = 0; i < p.count; i++) p.setZ(i, p.getZ(i) + ZM - 0.009); }
// as telas de proteção: nos lados da cama elástica e no que o 2º andar tem de aberto
rede(M.rede, [0, YC, ZB], [0, YC, ZF], [0, YT, ZF], [0, YT, ZB]); rede(M.rede, [2, YC, ZM], [2, YC, ZF], [2, YT, ZF], [2, YT, ZM]); rede(M.rede, [2, Y2, ZB], [2, Y2, ZM], [2, YT, ZM], [2, YT, ZB]); rede(M.rede, [3, 2.2, ZM], [4, 2.2, ZM], [4, YT, ZM], [3, YT, ZM]); rede(M.rede, [4, Y2, ZM], [5, Y2, ZM], [5, YT, ZM], [4, YT, ZM]); rede(M.rede, [6, Y2, ZB], [6, Y2, ZM], [6, YT, ZM], [6, YT, ZB]);

/* ---------------------------------------------------------------- 4. o que tem para brincar */
// o saco azul em cone, pendurado pela fita, no módulo amarelo de baixo
torno(M.azulClaro, [[0, 0], [0.12, 0], [0.135, 0.02], [0.13, 0.06], [0.05, 0.78], [0.036, 0.81], [0, 0.815]], [3.48, 0.56, 0.45], 22); cilindro(M.vermelho, [3.48, 1.36, 0.45], [3.48, Y2 - R * 0.5, 0.45], 0.012, { lados: 8 }); torno(M.vermelho, [[0, 0.05], [0.03, 0.04], [0.045, 0]], [3.48, 1.36, 0.45], 12); caixa(M.laranja, 3.325, 3.337, 0.72, Y2, 0.42, 0.48);
// os rolos de espuma entre os postes, na passagem do 2º andar
for (const [y, m] of [[2.28, M.azulClaro], [1.8, M.amarelo]]) { cilindro(m, [4.5, y, ZB + 0.07], [4.5, y, ZM - 0.07], 0.075, { lados: 18 }); cilindro(M.tubo, [4.5, y, ZB], [4.5, y, ZM], 0.014, { lados: 6 }); }
// o tobogã em espiral: sai do painel, abre para a direita, dá a volta por fora da coluna e solta nas bolinhas
const cx = 5.97, cz = 0.95, cam = [[5.5, 1.93, ZM - 0.012]]; for (let i = 0; i <= 14; i++) { const t = (i / 14) * 1.5 * PI, s = Math.sin(t); cam.push([cx - Math.cos(t) * 0.47, 1.915 - 1.06 * (i / 14) ** 1.08, cz + s * (s > 0 ? 0.325 : 0.47)]); } cam.push([5.7, 0.78, 0.49], [5.42, 0.71, 0.52]);
toboga(cam, 0.32, [M.toboga, M.toboga, M.toboga], { seg: 66, lados: 22, anel: M.dentro });

/* ---------------------------------------------------------------- o fim */
const raiz = o.terminar(); void raiz; void almofada; void fio;
window.vistasDeConferencia = { frente: [[-0.1, 1.62, 4.75], [-0.1, 1.28, 0], 60], esq34: [[-5.6, 3.0, 5.6], [0, 1.1, 0], 44], dir34: [[5.8, 3.0, 5.4], [0.1, 1.1, 0], 44], costas: [[2.5, 3.2, -7.5], [0, 1.1, 0], 44], cima: [[0, 9.5, 0.01], [0, 0, 0], 44], toboga: [[4.6, 2.2, 3.4], [2.6, 1.1, 0], 44], miolo: [[-0.6, 1.6, 3.2], [-0.2, 1.2, 0], 50] };
window.fotosDoCadastro = { frente: [[-0.4, 2.0, 8.6], [0, 1.15, 0], 44], lado_esquerdo: [[-6.6, 2.7, 5.6], [0, 1.1, 0], 44], lado_direito: [[6.6, 2.7, 5.6], [0.1, 1.1, 0], 44] };
