/* ======================================================================
   OS DESENHOS do Arquiteto 3D: as peças do jeito da casa (roda, ondas,
   rampa de rolos, sacos...), o faz de conta (mercadinho, oficina,
   cozinha...), o apoio e a decoração. As paredes: murais.js; o chão: piso.js.

   As peças seguem a convenção do montar3d-pecas.js: base em y = 0, meio em
   x = z = 0, a frente em +z; devolvem uma lista de malhas. As artes das
   casinhas são desenhos próprios (formas simples), sem
   personagem nem marca de ninguém.
   ====================================================================== */

import { criarLojas, LOJAS } from "./lojas.js";
import { ESPORTES, linhasDoCampo } from "./casa.js";

/* ---------------------------------------------------------------- as peças novas dos brinquedos */
export const CATALOGO_DA_CASA = {
  roda: { nome: "Roda de ripas", d: { diametro: 1.9, profundidade: 1.07 }, cor: "#ffa500", cor2: "#facc15" },
  ondas: { nome: "Ondas de rede", d: { largura: 2.0, altura: 2.1, profundidade: 0.95, quantidade: 4 }, cor: "#facc15", cor2: "#6f7fe8" },
  rampa_rolos: { nome: "Rampa de rolos", d: { comprimento: 2.15, altura: 0.99, largura: 1.07, rolos: 4 }, cor: "#ffa500", cor2: "#0f7a2f" },
  sacos: { nome: "Sacos de empurrar", d: { largura: 0.8, altura: 0.9, quantidade: 2, profundidade: 0.7 }, cor: "#facc15" },
  rolo: { nome: "Rolo de espuma", d: { comprimento: 0.95, diametro: 0.2 }, cor: "#f97316" },
  triangulo: { nome: "Obstáculo de espuma", d: { largura: 0.55, altura: 0.34, profundidade: 0.95 }, cor: "#f97316" },
  meio_piso: { nome: "Meio piso (subida)", d: { largura: 0.95, profundidade: 0.95, espessura: 0.05 }, cor: "#facc15" },
  janela_x: { nome: "Painel com janela em X", d: { largura: 0.95, altura: 0.87 }, cor: "#1e8fff", cor2: "#facc15" },
  friso: { nome: "Testeira", d: { largura: 1.8, altura: 0.34 }, cor: "#1d8fe0" },
  campo: { nome: "Piso de campo", d: { largura: 12, profundidade: 7, linhas: 0 }, cor: "#2f9e44", cor2: "#38b04f" },
  rede_volei: { nome: "Rede de vôlei", d: { largura: 6, altura: 2.2 }, cor: "#2563eb", cor2: "#facc15" },
};
const CORES_DE_ESPUMA = ["#e9e21b", "#6f7fe8", "#ff2fa3", "#f0862a", "#22c55e"];

export function desenhosDaCasa(T, h) {
  const { material, malha, caixa, tubo } = h;
  /** Uma chapa que segue uma curva no plano xy (a ripa, a onda), com furos de ripa entre elas. */
  const cilindroZ = (r, c, mat) => { const g = new T.CylinderGeometry(r, r, c, 18); g.rotateX(Math.PI / 2); return malha(g, mat); };
  return {
    // o piso do campo ou da quadra: a grama em faixas (ou o piso esportivo em duas cores) com as linhas do esporte
    campo(d, cor, extra) {
      const nomes = Object.keys(ESPORTES), E = nomes[Math.round(d.linhas || 0)] || "futebol", L = d.largura, P = d.profundidade, k = Math.min(2048 / Math.max(L, P), 110), c = document.createElement("canvas"); c.width = Math.max(16, Math.round(L * k)); c.height = Math.max(16, Math.round(P * k));
      const g = c.getContext("2d"), cor2 = (extra && extra.cor2) || ESPORTES[E].piso[1], X = (x) => (x + L / 2) * k, Z = (z) => (z + P / 2) * k; g.fillStyle = cor; g.fillRect(0, 0, c.width, c.height);
      if (E === "futebol") { const n = Math.max(6, Math.round(L / 1.2)); g.fillStyle = cor2; for (let i = 0; i < n; i += 2) g.fillRect((i * c.width) / n, 0, c.width / n + 1, c.height); } else if (E === "areia") { const r = h.aleatorio ? h.aleatorio(7) : Math.random; for (let i = 0; i < 5000; i++) { g.fillStyle = i % 2 ? "rgba(255,255,255,.18)" : "rgba(120,90,40,.12)"; g.fillRect(r() * c.width, r() * c.height, 3, 3); } } else { g.fillStyle = cor2; const m = 0.05 * Math.min(L, P); g.fillRect(m * k, m * k, c.width - 2 * m * k, c.height - 2 * m * k); g.fillStyle = cor; g.fillRect(X(-L * 0.33), Z(-P * 0.36), L * 0.66 * k, P * 0.72 * k); }
      if (E === "futebol") { const r = h.aleatorio ? h.aleatorio(11) : Math.random; for (let i = 0; i < 9000; i++) { g.fillStyle = i % 2 ? "rgba(255,255,255,.05)" : "rgba(0,40,0,.09)"; g.fillRect(r() * c.width, r() * c.height, 2, 4); } }
      g.strokeStyle = ESPORTES[E].linha; g.lineWidth = Math.max(2, 0.06 * k);
      for (const q of linhasDoCampo(E, L, P)) { g.beginPath(); if (q.k === "ret") g.rect(X(q.x - q.w / 2), Z(q.z - q.d / 2), q.w * k, q.d * k); else g.arc(X(q.x), Z(q.z), q.r * k, (q.de * Math.PI) / 180, (q.ate * Math.PI) / 180); g.stroke(); }
      const t = texturaDe(T, c); t.anisotropy = 8;
      const lado = material(cor, { roughness: 0.9 }), topo = new T.MeshStandardMaterial({ map: t, roughness: 0.92 }), m = malha(caixa(L, 0.03, P), [lado, lado, topo, lado, lado, lado]); m.position.y = 0.015; m.castShadow = false; return [m];
    },
    rede_volei(d, cor, extra) {
      const g = [], L = d.largura, A = d.altura, y = Math.max(0.5, A - 0.95), poste = material(cor, { roughness: 0.8 }), fita = material((extra && extra.cor2) || "#facc15");
      for (const x of [-L / 2, L / 2]) { const p = malha(new T.CylinderGeometry(0.09, 0.09, A, 16), poste); p.position.set(x, A / 2, 0); g.push(p); }
      if (h.redeMat) { const m = malha(new T.PlaneGeometry(L, A - y - 0.05), h.redeMat(L, A - y, "#1f2937")); m.position.set(0, (A + y) / 2 - 0.05, 0); g.push(m); }
      for (const v of [A - 0.06, y]) { const f = malha(caixa(L, 0.07, 0.015), fita); f.position.set(0, v, 0); g.push(f); }
      return g;
    },
    roda(d, cor, extra) {
      const R = d.diametro / 2, P = d.profundidade, g = [], t = 0.05, aro = material(cor, { metalness: 0.15, roughness: 0.4 }), ripa = material((extra && extra.cor2) || "#facc15");
      for (const z of [-P / 2 + t, P / 2 - t]) { const a = malha(new T.TorusGeometry(R - t, t, 12, 56), aro); a.position.set(0, R, z); g.push(a); }
      // as ripas: o piso (embaixo) e o teto (em cima), abertas dos lados para entrar e sair
      for (const [de, ate] of [[205, 335], [35, 145]]) {
        const n = Math.max(6, Math.round(((ate - de) * Math.PI / 180) * R / 0.17));
        for (let i = 0; i <= n; i++) {
          const a = (de + ((ate - de) * i) / n) * Math.PI / 180;
          const m = malha(caixa(0.12, 0.035, P - 2 * t), ripa);
          m.position.set(Math.cos(a) * (R - t), R + Math.sin(a) * (R - t), 0);
          m.rotation.z = a - Math.PI / 2;
          g.push(m);
        }
      }
      return g;
    },
    ondas(d, cor, extra) {
      const g = [], n = Math.max(2, Math.round(d.quantidade || 4)), L = d.largura, cores = [cor, (extra && extra.cor2) || "#6f7fe8", ...CORES_DE_ESPUMA.slice(2, 4)];
      for (let i = 0; i < n; i++) {
        // cada onda deixa um vão num lado: sobe-se por ele
        const y0 = (d.altura * (i + 0.35)) / n, comp = L * (n > 1 ? 0.78 : 1), x0 = i % 2 ? L / 2 - comp : -L / 2, pts = [];
        const amp = Math.min(0.13, d.altura / n / 4);
        for (let k = 0; k <= 26; k++) { const x = x0 + (comp * k) / 26; pts.push([x, y0 + Math.sin((k / 26) * Math.PI * 2 + i * 1.4) * amp]); }
        const m = material(cores[i % cores.length], { roughness: 0.6 });
        for (let k = 0; k < 26; k += 1) {
          const [xa, ya] = pts[k], [xb, yb] = pts[k + 1], c = Math.hypot(xb - xa, yb - ya);
          const t = malha(caixa(c * 0.72, 0.03, d.profundidade - 0.1), m);
          t.position.set((xa + xb) / 2, (ya + yb) / 2, 0); t.rotation.z = Math.atan2(yb - ya, xb - xa); g.push(t);
        }
        for (const z of [-1, 1]) {
          const c = new T.CatmullRomCurve3(pts.map(([x, y]) => new T.Vector3(x, y, z * (d.profundidade / 2 - 0.04))));
          g.push(malha(new T.TubeGeometry(c, 40, 0.028, 8), m));
        }
      }
      return g;
    },
    rampa_rolos(d, cor, extra) {
      const L = d.comprimento, H = d.altura, W = d.largura, a = -Math.atan2(H, L), c = Math.hypot(L, H), g = [];
      const travessa = material(cor, { metalness: 0.15, roughness: 0.4 });
      for (const z of [-W / 2, W / 2]) g.push(tubo(0.05, c, [-L / 2, H + 0.05, z], [L / 2, 0.05, z], travessa));
      const piso = malha(caixa(c - 0.1, 0.05, W - 0.1), material((extra && extra.cor2) || "#0f7a2f"));
      piso.position.set(0, H / 2 + 0.05, 0); piso.rotation.z = a; g.push(piso);
      const n = Math.max(1, Math.round(d.rolos || 4));
      for (let i = 0; i < n; i++) {
        const t = (i + 0.6) / (n + 0.2), r = cilindroZ(0.1, W - 0.12, material(CORES_DE_ESPUMA[[3, 0, 3, 1][i % 4]], { roughness: 0.6 }));
        r.position.set(-L / 2 + L * t, H - H * t + 0.13, 0); g.push(r);
      }
      return g;
    },
    sacos(d, cor) {
      const g = [], n = Math.max(1, Math.round(d.quantidade || 2)), P = d.profundidade || 0, A = d.altura, m = material(cor, { roughness: 0.55 }), corda = material("#1f2937");
      const fileiras = P > 0.4 ? [-P / 2, P / 2] : [0];
      for (const z of fileiras) {
        if (n > 1 || P) g.push(tubo(0.03, d.largura + 0.1, [-d.largura / 2 - 0.05, A, z], [d.largura / 2 + 0.05, A, z], material("#9ca3af", { metalness: 0.35 })));
        for (let i = 0; i < n; i++) {
          const x = n === 1 ? 0 : -d.largura / 2 + 0.12 + ((d.largura - 0.24) * i) / (n - 1);
          const alt = Math.min(0.72, A * 0.78), corpo = malha(new T.CylinderGeometry(0.11, 0.12, alt, 18), m), bico = malha(new T.ConeGeometry(0.11, 0.1, 18), m);
          corpo.position.set(x, A - 0.17 - alt / 2, z); bico.position.set(x, A - 0.12, z);
          g.push(corpo, bico, tubo(0.01, 0.1, [x, A - 0.08, z], [x, A, z], corda));
        }
      }
      return g;
    },
    rolo(d, cor) { const c = new T.CylinderGeometry(d.diametro / 2, d.diametro / 2, d.comprimento, 20); c.rotateZ(Math.PI / 2); return [malha(c, material(cor, { roughness: 0.6 }))]; },
    triangulo(d, cor) {
      const s = new T.Shape([[-d.largura / 2, 0], [d.largura / 2, 0], [0, d.altura]].map(([x, y]) => new T.Vector2(x, y)));
      const g = new T.ExtrudeGeometry(s, { depth: d.profundidade, bevelEnabled: false }); g.translate(0, 0, -d.profundidade / 2);
      return [malha(g, material(cor, { roughness: 0.7 }))];
    },
    meio_piso(d, cor) {
      const L = d.largura / 2, P = d.profundidade / 2;
      const s = new T.Shape([[-L, -P], [L, -P], [-L, P]].map(([x, z]) => new T.Vector2(x, -z)));
      const g = new T.ExtrudeGeometry(s, { depth: d.espessura, bevelEnabled: false }); g.rotateX(-Math.PI / 2);
      return [malha(g, material(cor))];
    },
    janela_x(d, cor, extra) {
      const L = d.largura, A = d.altura, r = Math.min(L, A) * 0.36, forma = new T.Shape([[-L / 2, 0], [L / 2, 0], [L / 2, A], [-L / 2, A]].map(([x, y]) => new T.Vector2(x, y)));
      const furo = new T.Path(); furo.absarc(0, A / 2, r, 0, Math.PI * 2, true); forma.holes.push(furo);
      const g = new T.ExtrudeGeometry(forma, { depth: 0.03, bevelEnabled: false, curveSegments: 30 }); g.translate(0, 0, -0.015);
      const m = material((extra && extra.cor2) || "#facc15"), aro = malha(new T.TorusGeometry(r, 0.035, 10, 40), m), saida = [malha(g, material(cor)), aro];
      aro.position.y = A / 2;
      for (const a of [Math.PI / 4, -Math.PI / 4]) { const b = malha(caixa(r * 2, 0.06, 0.04), m); b.position.y = A / 2; b.rotation.z = a; saida.push(b); }
      return saida;
    },
    friso(d, cor) { const m = malha(caixa(d.largura, d.altura, 0.02), material(cor)); m.position.y = d.altura / 2; return [m]; },
  };
}

/* ---------------------------------------------------------------- as artes em canvas */
function tela(w, h) { const c = document.createElement("canvas"); c.width = Math.max(8, Math.round(w)); c.height = Math.max(8, Math.round(h)); return [c, c.getContext("2d")]; }
function texturaDe(T, c) { const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 8; return t; }
export function letras(g, texto, x, y, larg, alt, cor, fonte = "900") {
  let t = alt;
  do { g.font = `${fonte} ${t}px Nunito, "Trebuchet MS", system-ui, sans-serif`; if (g.measureText(texto).width <= larg) break; t *= 0.92; } while (t > 6);
  g.fillStyle = cor; g.textAlign = "center"; g.textBaseline = "middle"; g.fillText(texto, x, y);
}

/* ---------------------------------------------------------------- o faz de conta, o apoio e a decoração */
export function criarApoio(T, h) {
  const { material, malha, caixa, tubo } = h;
  const cache = new Map();
  const guardar = (k, f) => { if (!cache.has(k)) cache.set(k, f()); return cache.get(k); };
  const bloco = (g, l, a, p, m, x = 0, y = 0, z = 0) => { const b = malha(caixa(l, a, p), typeof m === "string" ? material(m) : m); b.position.set(x, y + a / 2, z); g.push(b); return b; };
  function placa(texto, larg, alt, fundo, letra, borda = "#ffffff") {
    return guardar(`placa|${texto}|${larg.toFixed(2)}|${alt.toFixed(2)}|${fundo}|${letra}`, () => { const [c, g] = tela(larg * 420, alt * 420), W = c.width, H = c.height; g.fillStyle = borda; g.beginPath(); g.roundRect(0, 0, W, H, H * 0.45); g.fill(); g.fillStyle = fundo; g.beginPath(); g.roundRect(H * 0.07, H * 0.07, W - H * 0.14, H * 0.86, H * 0.4); g.fill(); letras(g, texto, W / 2, H * 0.54, W * 0.86, H * 0.52, letra); return new T.MeshStandardMaterial({ map: texturaDe(T, c), roughness: 0.6, transparent: true, alphaTest: 0.4, name: "placa" }); });
  }
  const lojas = criarLojas(T, h), casinha = (tipo, w, a, d, o) => lojas.loja(tipo, w, a, d, { texto: o.texto, cor: o.cor });
  const madeira = "#c99a66", D = {
    recepcao(w, a, d, o) { const g = [], c = o.cor || "#1e6fb5"; bloco(g, w, a - 0.05, d * 0.35, c, 0, 0, d * 0.32); bloco(g, w * 1.03, 0.05, d * 0.5, "#f1ece2", 0, a - 0.05, d * 0.3); for (const x of [-1, 1]) bloco(g, 0.08, a * 0.8, d * 0.9, c, x * (w / 2 - 0.04)); bloco(g, w - 0.16, 0.04, d * 0.55, "#f1ece2", 0, a * 0.65, -d * 0.12); bloco(g, 0.4, 0.28, 0.03, "#111827", -w * 0.2, a * 0.7, -d * 0.1); const p = malha(new T.PlaneGeometry(w * 0.7, a * 0.3), placa(o.texto || "RECEPÇÃO", w * 0.7, a * 0.3, c, "#ffffff")); p.position.set(0, a * 0.55, d * 0.5 + 0.005); g.push(p); return g; },
    totem(w, a, d, o) { const g = [], c = o.cor || "#7c3aed"; bloco(g, w, 0.06, d, "#1f2937"); bloco(g, w * 0.85, a - 0.06, d * 0.55, c, 0, 0.06); bloco(g, w * 0.68, a * 0.34, 0.02, material("#9fe8ff", { emissive: "#3fd0ff", emissiveIntensity: 0.5 }), 0, a * 0.52, d * 0.285); bloco(g, w * 0.3, 0.08, 0.04, "#facc15", 0, a * 0.4, d * 0.29); return g; },
    sapateira(w, a, d, o) { const g = [], c = o.cor || madeira, n = 4, m = 4; for (let i = 0; i <= n; i++) bloco(g, w, 0.025, d, c, 0, (i * (a - 0.025)) / n); for (let i = 0; i <= m; i++) bloco(g, 0.025, a, d, c, -w / 2 + 0.0125 + (i * (w - 0.025)) / m); bloco(g, w, a, 0.015, c, 0, 0, -d / 2 + 0.01); const f = ["#ef4444", "#2563eb", "#facc15", "#22c55e", "#ec4899"]; for (let i = 0; i < 11; i++) bloco(g, 0.16, 0.08, d * 0.6, f[i % 5], -w / 2 + ((i % m) + 0.5) * (w / m), 0.025 + (Math.floor(i / m) * (a - 0.025)) / n); return g; },
    armario(w, a, d, o) { const g = []; bloco(g, w, a, d - 0.045, "#e5e7eb", 0, 0, -0.0075); const f = o.cor ? [o.cor] : ["#2563eb", "#facc15", "#22c55e", "#f97316"]; for (let i = 0; i < 4; i++) bloco(g, w / 4 - 0.02, a - 0.04, 0.015, f[(3 - i) % f.length], -w / 2 + (i + 0.5) * (w / 4), 0.02, -d / 2 + 0.0075); /* as costas: é o que se vê de quem entra */ for (let i = 0; i < 16; i++) { const x = -w / 2 + ((i % 4) + 0.5) * (w / 4), y = (Math.floor(i / 4) * a) / 4; bloco(g, w / 4 - 0.02, a / 4 - 0.02, 0.02, f[i % f.length], x, y + 0.01, d / 2 - 0.01); bloco(g, 0.02, 0.06, 0.02, "#374151", x + w / 10, y + a / 8, d / 2 + 0.01); } return g; },
    banco(w, a, d, o) { const g = []; bloco(g, w, 0.09, d, o.cor || "#f97316", 0, a - 0.09); for (const x of [-1, 1]) bloco(g, 0.08, a - 0.09, d * 0.8, madeira, x * (w / 2 - 0.14)); return g; },
    sofa(w, a, d, o) { const g = [], c = material(o.cor || "#3b9fd8", { roughness: 0.85 }); bloco(g, w, a * 0.5, d, c); bloco(g, w, a, d * 0.25, c, 0, 0, -d * 0.375); for (const x of [-1, 1]) { bloco(g, 0.16, a * 0.72, d, c, x * (w / 2 - 0.08)); bloco(g, w / 2 - 0.2, 0.1, d * 0.68, "#f1ece2", x * (w / 4 - 0.05), a * 0.5, d * 0.1); } return g; },
    mesa(w, a, d, o) { const g = [], r = Math.min(w, d) * 0.3, t = malha(new T.CylinderGeometry(r, r, 0.04, 32), material(o.cor || "#f1ece2")); t.position.y = a - 0.02; g.push(t, tubo(0.04, a, [0, 0, 0], [0, a, 0], material("#6b7280"))); for (let i = 0; i < 4; i++) { const x = Math.cos((i * Math.PI) / 2) * w * 0.38, z = Math.sin((i * Math.PI) / 2) * d * 0.38; bloco(g, 0.38, 0.05, 0.38, ["#ef4444", "#facc15", "#22c55e", "#2563eb"][i], x, 0.43, z); for (const [q, s] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) g.push(tubo(0.014, 0.43, [x + q * 0.15, 0, z + s * 0.15], [x + q * 0.15, 0.43, z + s * 0.15], material("#6b7280"))); } return g; },
    mesinha(w, a, d, o) { const g = [], t = malha(new T.CylinderGeometry(w * 0.3, w * 0.3, 0.05, 30), material(o.cor || "#ffd166")); t.position.y = a - 0.025; g.push(t); const p = malha(new T.CylinderGeometry(0.09, 0.14, a - 0.05, 18), material("#f97316")); p.position.y = (a - 0.05) / 2; g.push(p); for (let i = 0; i < 4; i++) { const an = (i * Math.PI) / 2 + 0.78, b = malha(new T.CylinderGeometry(0.14, 0.14, 0.3, 20), material(["#22c55e", "#ef4444", "#2563eb", "#ec4899"][i])); b.position.set(Math.cos(an) * w * 0.4, 0.15, Math.sin(an) * d * 0.4); g.push(b); } return g; },
    painel_sensorial(w, a, d, o) { const g = [], y = 0.3; bloco(g, w, a - y, 0.04, o.cor || madeira, 0, y, -d / 2 + 0.02); const V = ["#ef4444", "#facc15", "#22c55e", "#2563eb", "#ec4899", "#f97316"]; for (let i = 0; i < 6; i++) { const x = -w / 2 + ((i % 3) + 0.5) * (w / 3), yy = y + (a - y) * (i < 3 ? 0.72 : 0.28), m = i % 3 === 0 ? malha(new T.TorusGeometry(0.13, 0.035, 10, 28), material(V[i])) : i % 3 === 1 ? malha(new T.CylinderGeometry(0.15, 0.15, 0.05, 8).rotateX(Math.PI / 2), material(V[i])) : malha(caixa(0.26, 0.26, 0.05), material(V[i])); m.position.set(x, yy, 0); g.push(m); const b = malha(new T.SphereGeometry(0.045, 14, 10), material(V[(i + 2) % 6])); b.position.set(x, yy, 0.05); g.push(b); } return g; },
    pufes(w, a, d, o) { const g = []; bloco(g, w * 0.6, a, 0.26, o.cor || madeira, 0, 0, -d / 2 + 0.13); for (let i = 0; i < 3; i++) for (let q = 0; q < 9; q++) bloco(g, 0.035, 0.2, 0.02, ["#ef4444", "#2563eb", "#facc15", "#22c55e", "#b46fd8"][(i + q) % 5], -w * 0.25 + q * w * 0.0625, 0.1 + i * a * 0.31, -d / 2 + 0.265); for (const [x, z, c] of [[-0.32, 0.18, "#f97316"], [0.05, 0.3, "#7fdcd0"], [0.36, 0.14, "#ec4899"]]) { const p = malha(new T.SphereGeometry(0.27, 20, 14), material(c, { roughness: 0.9 })); p.scale.y = 0.62; p.position.set(x * w, 0.165, z * d); g.push(p); } return g; },
    vaso(w, a, d, o) { const g = [], v = malha(new T.CylinderGeometry(w * 0.36, w * 0.25, a * 0.28, 20), material(o.cor || "#b3203a")); v.position.y = a * 0.14; g.push(v); for (let i = 0; i < 16; i++) { const f = malha(new T.ConeGeometry(0.045, a * (0.4 + (i % 4) * 0.1), 5), material(["#2f7a3c", "#3f9a4a", "#1f5f3a"][i % 3])); f.geometry.translate(0, a * 0.24, 0); f.position.y = a * 0.27; f.rotation.set(Math.cos(i * 2.4) * (0.1 + (i % 5) * 0.12), 0, Math.sin(i * 2.4) * (0.1 + (i % 5) * 0.12)); g.push(f); } return g; },
    letreiro(w, a, d, o) { const g = [], c = o.cor || "#1e6fb5", p = malha(new T.PlaneGeometry(w, a), placa(o.texto || "ESPAÇO KIDS", w, a, c, "#ffffff")); p.position.set(0, a / 2, d / 2 + 0.005); g.push(p); bloco(g, w * 0.96, a * 0.9, d, c, 0, a * 0.05); return g; },
    balao(w, a, d, o) { const g = [], r = w / 2; const m = material(o.cor || "#1e9be8", { side: T.DoubleSide, roughness: 0.6 }); for (let i = 0; i < 6; i++) { const f = malha(new T.CircleGeometry(r, 26), m); f.rotation.y = (i * Math.PI) / 6; f.position.y = r; g.push(f); } g.push(tubo(0.006, 1, [0, a, 0], [0, a + 1, 0], material("#e5e7eb"))); return g; },
  };
  return (tipo, w, a, d, o = {}) => (LOJAS[tipo] ? casinha(tipo, w, a, d, o) : D[tipo] ? D[tipo](w, a, d, o) : [bloco([], w, a, d, o.cor || "#9ca3af")]);
}
