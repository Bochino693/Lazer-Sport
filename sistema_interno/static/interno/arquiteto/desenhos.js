/* ======================================================================
   OS DESENHOS do Arquiteto 3D: as peças do jeito da casa (roda, ondas,
   rampa de rolos, sacos...), o faz de conta (mercadinho, oficina,
   cozinha...), o apoio, a decoração, o piso em ondas e os murais.

   As peças seguem a convenção do montar3d-pecas.js: base em y = 0, meio em
   x = z = 0, a frente em +z; devolvem uma lista de malhas. As artes dos
   murais e das casinhas são desenhos próprios (formas simples), sem
   personagem nem marca de ninguém.
   ====================================================================== */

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
const clarear = (T, c, f) => "#" + new T.Color(c).lerp(new T.Color(f > 0 ? "#ffffff" : "#000000"), Math.abs(f)).getHexString();
function texturaDe(T, c) { const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 8; return t; }
export function letras(g, texto, x, y, larg, alt, cor, fonte = "900") {
  let t = alt;
  do { g.font = `${fonte} ${t}px Nunito, "Trebuchet MS", system-ui, sans-serif`; if (g.measureText(texto).width <= larg) break; t *= 0.92; } while (t > 6);
  g.fillStyle = cor; g.textAlign = "center"; g.textBaseline = "middle"; g.fillText(texto, x, y);
}
function sorte(semente) { let s = semente >>> 0 || 7; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); }

/** O mural de uma parede (m), com a cor dela de fundo. */
export function mural(T, tipo, larg, alt, cor, semente = 3) {
  const esc = Math.min(110, 2000 / Math.max(larg, alt)), [c, g] = tela(larg * esc, alt * esc), W = c.width, H = c.height, r = sorte(semente * 97 + 5);
  const tom = (f) => clarear(T, cor, f), m = esc; // 1 m em px
  g.fillStyle = cor; g.fillRect(0, 0, W, H);
  const bola = (x, y, raio, f, a = 1) => { g.globalAlpha = a; g.fillStyle = f; g.beginPath(); g.arc(x, y, raio, 0, 7); g.fill(); g.globalAlpha = 1; };
  const onda = (base, amp, passo, f, a = 1, fase = 0) => { g.globalAlpha = a; g.fillStyle = f; g.beginPath(); g.moveTo(0, H); for (let x = 0; x <= W; x += 6) g.lineTo(x, base + Math.sin(x / passo + fase) * amp + Math.sin(x / passo / 2.3 + fase * 2) * amp * 0.6); g.lineTo(W, H); g.fill(); g.globalAlpha = 1; };
  if (tipo === "mar") {
    const l = g.createLinearGradient(0, 0, 0, H); l.addColorStop(0, tom(0.28)); l.addColorStop(1, tom(-0.22)); g.fillStyle = l; g.fillRect(0, 0, W, H);
    for (let i = 0; i < Math.ceil(larg / 1.6); i++) { const x = r() * W, b = m * (0.3 + r() * 0.5); g.globalAlpha = 0.1; g.fillStyle = "#ffffff"; g.beginPath(); g.moveTo(x, 0); g.lineTo(x + b, 0); g.lineTo(x + b * 2.2 - m, H * 0.9); g.lineTo(x - m * 1.1, H * 0.9); g.fill(); g.globalAlpha = 1; }
    onda(H * 0.62, m * 0.18, m * 0.9, tom(-0.12), 0.55, 1); onda(H * 0.76, m * 0.14, m * 0.7, tom(-0.28), 0.6, 3);
    for (let i = 0; i < larg * 0.8; i++) { // as algas e os corais
      const x = r() * W, a = m * (0.4 + r() * 0.8), f = ["#2fae7a", "#ff6fae", "#ff9d5c", "#1f8f8a"][Math.floor(r() * 4)];
      g.strokeStyle = f; g.lineWidth = m * 0.09; g.lineCap = "round"; g.beginPath(); g.moveTo(x, H); g.bezierCurveTo(x - m * 0.2, H - a * 0.4, x + m * 0.2, H - a * 0.7, x, H - a); g.stroke();
    }
    for (let i = 0; i < larg * 0.7; i++) { // os peixes
      const x = r() * W, y = H * (0.15 + r() * 0.5), t = m * (0.1 + r() * 0.14), f = ["#ffd23f", "#ff8a5c", "#ffffff", "#b79cf0"][Math.floor(r() * 4)], s = r() < 0.5 ? 1 : -1;
      g.fillStyle = f; g.beginPath(); g.ellipse(x, y, t, t * 0.6, 0, 0, 7); g.fill(); g.beginPath(); g.moveTo(x - s * t * 0.8, y); g.lineTo(x - s * t * 1.6, y - t * 0.5); g.lineTo(x - s * t * 1.6, y + t * 0.5); g.fill(); bola(x + s * t * 0.5, y - t * 0.12, t * 0.12, "#1f2937");
    }
    for (let i = 0; i < larg * 4; i++) bola(r() * W, r() * H * 0.8, m * (0.02 + r() * 0.05), "#ffffff", 0.45);
  } else if (tipo === "selva" || tipo === "colinas") {
    onda(H * 0.5, m * 0.3, m * 1.7, tom(-0.1), 0.6, 1); onda(H * 0.66, m * 0.25, m * 1.2, tipo === "selva" ? "#6fa85a" : tom(-0.18), 0.7, 2); onda(H * 0.82, m * 0.16, m * 0.8, tipo === "selva" ? "#3f7d45" : tom(-0.3), 0.8, 4);
    if (tipo === "selva") {
      for (let i = 0; i < larg * 0.6; i++) { // as folhas grandes
        const x = r() * W, y = H, a = m * (0.7 + r() * 0.9), f = ["#2f7a3c", "#58a04a", "#1f5f3a"][Math.floor(r() * 3)];
        for (let k = -3; k <= 3; k++) { g.save(); g.translate(x, y); g.rotate(k * 0.32 + (r() - 0.5) * 0.1); g.fillStyle = f; g.beginPath(); g.ellipse(0, -a / 2, m * 0.09, a / 2, 0, 0, 7); g.fill(); g.restore(); }
      }
      for (let i = 0; i < larg * 0.7; i++) { const x = r() * W, a = H * (0.12 + r() * 0.22); g.strokeStyle = "#3f7d45"; g.lineWidth = m * 0.035; g.beginPath(); g.moveTo(x, 0); g.quadraticCurveTo(x + m * 0.15, a * 0.5, x, a); g.stroke(); for (let k = 1; k < 5; k++) { g.fillStyle = "#58a04a"; g.beginPath(); g.ellipse(x + (k % 2 ? 1 : -1) * m * 0.07, (a * k) / 5, m * 0.07, m * 0.035, 0.5, 0, 7); g.fill(); } }
    } else {
      bola(W * 0.78, H * 0.24, m * 0.35, "#f1b98a", 0.8);
      for (let i = 0; i < larg * 0.5; i++) { const x = r() * W, y = H * (0.62 + r() * 0.2), a = m * (0.3 + r() * 0.3); g.fillStyle = "#c79b6d"; g.fillRect(x - m * 0.02, y - a * 0.4, m * 0.04, a * 0.4); bola(x, y - a * 0.7, a * 0.38, ["#8fae8b", "#a9c39d", "#d9a78b"][Math.floor(r() * 3)]); }
    }
  } else if (tipo === "espaco") {
    for (let i = 0; i < larg * 26; i++) bola(r() * W, r() * H, m * (0.006 + r() * 0.016), "#ffffff", 0.35 + r() * 0.6);
    for (let i = 0; i < Math.max(2, larg * 0.35); i++) { const x = r() * W, y = H * (0.15 + r() * 0.6), t = m * (0.18 + r() * 0.35), f = ["#22d3ee", "#f472b6", "#facc15", "#fb923c"][Math.floor(r() * 4)]; bola(x, y, t, f); bola(x + t * 0.3, y + t * 0.25, t * 0.72, clarear(T, f, -0.25), 0.35); if (r() < 0.6) { g.strokeStyle = clarear(T, f, 0.4); g.lineWidth = m * 0.03; g.beginPath(); g.ellipse(x, y, t * 1.7, t * 0.4, -0.35, 0, 7); g.stroke(); } }
    onda(H * 0.9, m * 0.1, m * 0.8, tom(0.18), 0.8, 2);
  } else if (tipo === "neon") {
    const f = ["#22d3ee", "#d946ef", "#a3e635", "#facc15"];
    g.lineWidth = m * 0.035; g.shadowBlur = m * 0.16;
    for (let i = 0; i < larg * 1.3; i++) { const x = r() * W, y = r() * H, t = m * (0.14 + r() * 0.3); g.strokeStyle = g.shadowColor = f[i % 4]; g.beginPath(); if (i % 4 === 0) g.arc(x, y, t, 0, 7); else if (i % 4 === 1) { g.moveTo(x, y - t); g.lineTo(x + t, y + t * 0.8); g.lineTo(x - t, y + t * 0.8); g.closePath(); } else if (i % 4 === 2) g.rect(x - t, y - t, t * 2, t * 2); else { for (let k = 0; k < 5; k++) g.lineTo(x + k * t * 0.6, y + (k % 2 ? t * 0.6 : 0)); } g.stroke(); }
    g.shadowBlur = 0; g.fillStyle = f[1]; g.globalAlpha = 0.7; g.fillRect(0, H - m * 0.12, W, m * 0.04); g.globalAlpha = 1;
  } else if (tipo === "doces") {
    onda(H * 0.72, m * 0.18, m * 0.9, tom(-0.12), 0.6, 1);
    for (let i = 0; i < larg * 0.9; i++) { const x = r() * W, y = H * (0.25 + r() * 0.5), t = m * (0.13 + r() * 0.2), f = ["#ff6fae", "#7fdcd0", "#ffd166", "#b79cf0"][Math.floor(r() * 4)]; g.fillStyle = "#ffffff"; g.fillRect(x - m * 0.02, y, m * 0.04, t * 3); bola(x, y, t, f); g.strokeStyle = "#ffffff"; g.lineWidth = t * 0.17; g.beginPath(); for (let a = 0; a < 12; a += 0.3) g.lineTo(x + Math.cos(a) * a * t * 0.075, y + Math.sin(a) * a * t * 0.075); g.stroke(); }
    for (let i = 0; i < larg * 6; i++) { g.save(); g.translate(r() * W, r() * H * 0.95); g.rotate(r() * 3); g.fillStyle = ["#ff6fae", "#7fdcd0", "#ffd166", "#b79cf0"][Math.floor(r() * 4)]; g.fillRect(0, 0, m * 0.09, m * 0.025); g.restore(); }
    g.fillStyle = "#ffffff"; for (let x = 0; x < W + m * 0.3; x += m * 0.34) { g.beginPath(); g.arc(x, 0, m * 0.18, 0, 7); g.fill(); }
  } else if (tipo === "cidade") {
    for (let i = 0; i < larg * 0.35; i++) { const x = r() * W, y = H * (0.1 + r() * 0.2), t = m * (0.14 + r() * 0.14); bola(x, y, t, "#ffffff", 0.9); bola(x + t, y + t * 0.2, t * 0.8, "#ffffff", 0.9); bola(x - t, y + t * 0.25, t * 0.7, "#ffffff", 0.9); }
    for (const [camada, base] of [[0, 0.62], [1, 0.42]]) for (let x = 0; x < W;) { const l = m * (0.45 + r() * 0.55), a = H * (base * (0.55 + r() * 0.45)); g.fillStyle = camada ? ["#ef6b5b", "#f7b733", "#4aa3df", "#6cbf84", "#9b7fd1"][Math.floor(r() * 5)] : tom(-0.18); g.fillRect(x, H - a, l - m * 0.03, a); if (camada) { g.fillStyle = "rgba(255,255,255,.75)"; for (let yy = H - a + m * 0.12; yy < H - m * 0.2; yy += m * 0.24) for (let xx = x + m * 0.08; xx < x + l - m * 0.15; xx += m * 0.2) g.fillRect(xx, yy, m * 0.1, m * 0.12); } x += l; }
  }
  return texturaDe(T, c);
}

/** O piso: a cor, a segunda cor em ONDAS em volta do que se passa, e a textura do material. */
export function desenharPiso(T, { contorno, piso, manchas }) {
  const xs = contorno.map((p) => p[0]), zs = contorno.map((p) => p[1]), x0 = Math.min(...xs), z0 = Math.min(...zs), L = Math.max(...xs) - x0, C = Math.max(...zs) - z0;
  const esc = Math.min(70, 2048 / Math.max(L, C)), [c, g] = tela(L * esc, C * esc), r = sorte(11), px = (x) => (x - x0) * esc, pz = (z) => (z - z0) * esc;
  g.fillStyle = piso.cor; g.fillRect(0, 0, c.width, c.height);
  if (piso.ondas) {
    g.fillStyle = piso.cor2;
    for (const m of manchas) {
      // o contorno arredondado do objeto, com uma onda larga: o desenho de piso da casa
      const pts = [], f = m.folga, n = 40, fase = (m.x + m.z) * 1.7;
      for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI * 2, ca = Math.cos(a), sa = Math.sin(a), e = 0.42;
        const ux = Math.sign(ca) * Math.abs(ca) ** e * (m.w / 2 + f), uz = Math.sign(sa) * Math.abs(sa) ** e * (m.d / 2 + f), o = 1 + 0.06 * Math.sin(a * 3 + fase) + 0.035 * Math.sin(a * 5 + fase * 2);
        const s = Math.sin((m.r * Math.PI) / 180), k = Math.cos((m.r * Math.PI) / 180), lx = ux * o, lz = uz * o;
        pts.push([px(m.x + lx * k + lz * s), pz(m.z - lx * s + lz * k)]);
      }
      g.beginPath(); pts.forEach((p, i) => { const q = pts[(i + 1) % n], mx = (p[0] + q[0]) / 2, my = (p[1] + q[1]) / 2; if (i) g.quadraticCurveTo(p[0], p[1], mx, my); else g.moveTo(mx, my); });
      const p = pts[0], q = pts[1]; g.quadraticCurveTo(p[0], p[1], (p[0] + q[0]) / 2, (p[1] + q[1]) / 2); g.fill();
    }
  }
  if (piso.tipo === "porcelanato") { g.strokeStyle = "rgba(0,0,0,.13)"; g.lineWidth = 1; for (let x = 0; x < L; x += 0.8) { g.beginPath(); g.moveTo(x * esc, 0); g.lineTo(x * esc, c.height); g.stroke(); } for (let z = 0; z < C; z += 0.8) { g.beginPath(); g.moveTo(0, z * esc); g.lineTo(c.width, z * esc); g.stroke(); } } else if (piso.tipo === "madeira") { for (let z = 0, i = 0; z < C; z += 0.18, i++) { g.fillStyle = `rgba(60,30,0,${0.03 + r() * 0.1})`; g.fillRect(0, z * esc, c.width, 0.18 * esc); g.fillStyle = "rgba(40,20,0,.22)"; g.fillRect(0, z * esc, c.width, 1); for (let x = (i % 3) * 0.5; x < L; x += 1.5) g.fillRect(x * esc, z * esc, 1, 0.18 * esc); } } else for (let i = 0; i < 5000; i++) { g.fillStyle = r() < 0.5 ? "rgba(255,255,255,.07)" : "rgba(0,0,0,.07)"; g.fillRect(r() * c.width, r() * c.height, 2, 2); }
  return { textura: texturaDe(T, c), x0, z0, L, C };
}

/* ---------------------------------------------------------------- o faz de conta, o apoio e a decoração */
const CASINHAS = {
  mercadinho: { titulo: "MERCADINHO", corpo: "#e79bc4", topo: "#facc15", toldo: "#ef4444", placa: "#ef4444", letra: "#ffffff", fundo: "#f6c77e" },
  oficina: { titulo: "OFICINA", corpo: "#e79bc4", topo: "#1e8fd0", toldo: "#facc15", placa: "#ffffff", letra: "#1e3a6e", fundo: "#1d4f8f" },
  cozinha: { titulo: "COZINHA", corpo: "#e79bc4", topo: "#f5b942", toldo: "#ef4444", placa: "#ffffff", letra: "#1e3a6e", fundo: "#fbe3b8" },
  salao: { titulo: "SALÃO", corpo: "#b79cf0", topo: "#ff8cc0", toldo: "#ff5fa2", placa: "#ffffff", letra: "#c0256f", fundo: "#ffe3f0" },
  petshop: { titulo: "PET SHOP", corpo: "#7fdcd0", topo: "#22a08f", toldo: "#f59e0b", placa: "#22a08f", letra: "#ffffff", fundo: "#e3f7f2" },
  hospital: { titulo: "HOSPITALZINHO", corpo: "#9cd3f0", topo: "#3b9fd8", toldo: "#ef4444", placa: "#ffffff", letra: "#d02c3c", fundo: "#eef8fd" },
  sorveteria: { titulo: "SORVETERIA", corpo: "#ffb3d1", topo: "#7fdcd0", toldo: "#ff6fae", placa: "#ff6fae", letra: "#ffffff", fundo: "#fff3dc" },
  estudio: { titulo: "ESTÚDIO", corpo: "#6d5bd0", topo: "#3b2f8f", toldo: "#22d3ee", placa: "#facc15", letra: "#2a1f6e", fundo: "#2a2270" },
  foguete: { titulo: "ESTAÇÃO ESPACIAL", corpo: "#5661a8", topo: "#8b5cf6", toldo: "#f59e0b", placa: "#22d3ee", letra: "#12224f", fundo: "#171b45" },
};
/** O miolo de cada casinha (prateleiras, ferramentas...), num canvas. */
function vitrine(T, tipo, k, larg, alt) {
  const e = 420, [c, g] = tela(larg * e, alt * e), W = c.width, H = c.height, r = sorte(tipo.length * 31 + 3);
  g.fillStyle = k.fundo; g.fillRect(0, 0, W, H);
  const cx = (x, y, w, h, f, raio = 0) => { g.fillStyle = f; g.beginPath(); g.roundRect(x * W, y * H, w * W, h * H, raio * W); g.fill(); };
  const bola = (x, y, t, f) => { g.fillStyle = f; g.beginPath(); g.arc(x * W, y * H, t * W, 0, 7); g.fill(); };
  const V = ["#ef4444", "#22a045", "#facc15", "#f97316", "#2563eb", "#b46fd8"];
  const prateleira = (y, f = "#c98a45") => { cx(0.04, y, 0.92, 0.022, f); };
  const gavetas = (y, cores) => { for (let i = 0; i < 6; i++) { const x = 0.05 + (i % 3) * 0.305, yy = y + Math.floor(i / 3) * 0.13; cx(x, yy, 0.285, 0.115, cores[i % cores.length], 0.012); cx(x + 0.09, yy + 0.045, 0.1, 0.018, "#5b6470", 0.008); } };
  if (tipo === "mercadinho") {
    for (let n = 0; n < 3; n++) { const y = 0.2 + n * 0.17; for (let i = 0; i < 9; i++) { cx(0.07 + i * 0.098, y - 0.1, 0.07, 0.1, V[(i + n * 2) % 6], 0.012); cx(0.08 + i * 0.098, y - 0.07, 0.05, 0.03, "#ffffff", 0.006); } prateleira(y); }
    for (let n = 0; n < 2; n++) for (let i = 0; i < 2; i++) { cx(0.05 + i * 0.31, 0.64 + n * 0.17, 0.29, 0.13, "#d9812a", 0.01); for (let q = 0; q < 6; q++) bola(0.09 + i * 0.31 + q * 0.043, 0.635 + n * 0.17, 0.026, V[(i + n * 2) % 4]); }
    g.strokeStyle = "#e5e7eb"; g.lineWidth = W * 0.012; g.strokeRect(W * 0.7, H * 0.68, W * 0.22, H * 0.15); g.beginPath(); for (let i = 1; i < 4; i++) { g.moveTo(W * (0.7 + i * 0.055), H * 0.68); g.lineTo(W * (0.7 + i * 0.055), H * 0.83); } g.moveTo(W * 0.92, H * 0.68); g.lineTo(W * 0.96, H * 0.63); g.stroke(); bola(0.74, 0.9, 0.025, "#374151"); bola(0.89, 0.9, 0.025, "#374151");
  } else if (tipo === "oficina") {
    for (let i = 0; i < 7; i++) { const x = 0.24 + i * 0.075; cx(x, 0.08, 0.022, 0.16, i % 2 ? "#cbd5e1" : "#facc15", 0.01); cx(x - 0.012, 0.07, 0.046, 0.03, "#94a3b8", 0.01); cx(x, 0.31, 0.022, 0.13, i % 2 ? "#facc15" : "#f97316", 0.01); cx(x + 0.004, 0.42, 0.013, 0.09, "#cbd5e1"); }
    bola(0.13, 0.15, 0.085, "#facc15"); cx(0.03, 0.17, 0.2, 0.025, "#eab308", 0.01); bola(0.87, 0.16, 0.08, "#cbd5e1"); bola(0.87, 0.16, 0.03, k.fundo); bola(0.87, 0.4, 0.07, "#facc15"); bola(0.87, 0.4, 0.025, k.fundo);
    cx(0.7, 0.55, 0.24, 0.09, "#ef4444", 0.015); cx(0.77, 0.52, 0.1, 0.03, "#7f1d1d", 0.01); cx(0, 0.64, 1, 0.03, "#eef2f7"); gavetas(0.69, ["#1e7fd0", "#f97316", "#1e7fd0", "#f97316", "#cbd5e1", "#f97316"]);
  } else if (tipo === "cozinha") {
    prateleira(0.3); cx(0.07, 0.13, 0.36, 0.16, "#e5e7eb", 0.02); cx(0.1, 0.155, 0.22, 0.11, "#1f2937", 0.01); for (let i = 0; i < 5; i++) cx(0.5 + i * 0.09, 0.17, 0.06, 0.13, V[i], 0.02);
    for (let i = 0; i < 5; i++) { cx(0.5 + i * 0.08, 0.36, 0.012, 0.13, "#8b5e34"); bola(0.506 + i * 0.08, 0.5, 0.02, "#8b5e34"); } bola(0.2, 0.47, 0.07, "#58a04a"); cx(0.15, 0.5, 0.1, 0.07, "#ef4444", 0.01);
    cx(0, 0.58, 1, 0.03, "#ffffff"); for (let i = 0; i < 4; i++) bola(0.12 + (i % 2) * 0.16, 0.565 + 0, 0.05, "#374151"); cx(0.05, 0.64, 0.42, 0.3, "#f3f4f6", 0.02); cx(0.09, 0.7, 0.34, 0.17, "#1f2937", 0.02); for (let i = 0; i < 4; i++) bola(0.11 + i * 0.1, 0.67, 0.016, "#ef4444"); cx(0.52, 0.64, 0.43, 0.14, "#7fdcd0", 0.02); cx(0.52, 0.8, 0.43, 0.14, "#ffd166", 0.02);
  } else if (tipo === "salao") {
    for (const x of [0.27, 0.73]) { bola(x, 0.27, 0.2, "#ff8cc0"); bola(x, 0.27, 0.17, "#dff3fb"); for (let i = 0; i < 10; i++) bola(x + Math.cos(i * 0.63) * 0.185, 0.27 + Math.sin(i * 0.63) * 0.185 * (W / H), 0.014, "#fff6c9"); }
    cx(0, 0.56, 1, 0.03, "#ffffff"); for (let i = 0; i < 9; i++) cx(0.08 + i * 0.1, 0.47, 0.045, 0.09, V[i % 6], 0.015); gavetas(0.64, ["#ffb3d1", "#ffffff", "#b79cf0"]);
  } else if (tipo === "petshop") {
    prateleira(0.3, "#22a08f"); prateleira(0.55, "#22a08f"); for (let i = 0; i < 5; i++) { const x = 0.14 + i * 0.18, f = ["#c98a45", "#8b6f5c", "#e5c49a", "#6b7280", "#d9812a"][i]; bola(x, 0.235, 0.06, f); bola(x - 0.045, 0.19, 0.026, f); bola(x + 0.045, 0.19, 0.026, f); bola(x - 0.02, 0.23, 0.009, "#111827"); bola(x + 0.02, 0.23, 0.009, "#111827"); bola(x, 0.25, 0.012, "#111827"); cx(0.08 + i * 0.18, 0.42, 0.12, 0.13, V[i], 0.02); }
    cx(0.06, 0.64, 0.88, 0.3, "#ffffff", 0.02); for (let i = 0; i < 3; i++) { bola(0.2 + i * 0.3, 0.82, 0.05, "#f59e0b"); for (let q = -1; q <= 1; q++) bola(0.2 + i * 0.3 + q * 0.05, 0.75 - (q ? 0 : 0.015), 0.022, "#f59e0b"); }
  } else if (tipo === "hospital") {
    cx(0.42, 0.06, 0.16, 0.3, "#ef4444", 0.01); cx(0.3, 0.16, 0.4, 0.1, "#ef4444", 0.01); prateleira(0.46, "#3b9fd8"); for (let i = 0; i < 8; i++) { cx(0.08 + i * 0.11, 0.37, 0.06, 0.09, ["#ffffff", "#7fdcd0", "#ffd166"][i % 3], 0.02); }
    cx(0.08, 0.6, 0.84, 0.13, "#7fdcd0", 0.03); cx(0.08, 0.57, 0.2, 0.06, "#ffffff", 0.03); gavetas(0.75, ["#ffffff", "#9cd3f0"]);
  } else if (tipo === "sorveteria") {
    for (let i = 0; i < 5; i++) { const x = 0.13 + i * 0.185; g.fillStyle = "#d99a55"; g.beginPath(); g.moveTo((x - 0.05) * W, 0.24 * H); g.lineTo((x + 0.05) * W, 0.24 * H); g.lineTo(x * W, 0.44 * H); g.fill(); bola(x, 0.2, 0.065, ["#ff8cc0", "#8a5a3c", "#7fdcd0", "#fff6d6", "#b79cf0"][i]); bola(x, 0.12, 0.018, "#ef4444"); }
    cx(0, 0.54, 1, 0.03, "#ffffff"); cx(0.05, 0.6, 0.9, 0.18, "#dff3fb", 0.02); for (let i = 0; i < 6; i++) cx(0.08 + i * 0.145, 0.64, 0.12, 0.12, ["#ff8cc0", "#8a5a3c", "#7fdcd0", "#fff6d6", "#b79cf0", "#ffd166"][i], 0.02); for (let i = 0; i < 8; i++) cx(0.05 + i * 0.1125, 0.82, 0.1125, 0.13, i % 2 ? "#ffffff" : "#ff8cc0");
  } else if (tipo === "estudio") {
    for (const x of [0.2, 0.8]) { bola(x, 0.2, 0.13, "#111827"); bola(x, 0.2, 0.08, "#22d3ee"); bola(x, 0.2, 0.03, "#111827"); } for (let i = 0; i < 9; i++) cx(0.36 + i * 0.033, 0.3 - 0.05 - (i % 4) * 0.045, 0.022, 0.05 + (i % 4) * 0.045, V[i % 6]);
    cx(0.06, 0.48, 0.88, 0.17, "#ffffff", 0.01); for (let i = 1; i < 14; i++) { cx(0.06 + i * 0.0629, 0.48, 0.004, 0.17, "#6b7280"); if (![2, 6, 9, 13].includes(i)) cx(0.045 + i * 0.0629, 0.48, 0.03, 0.1, "#111827"); } for (let i = 0; i < 8; i++) bola(0.13 + (i % 4) * 0.25, 0.76 + Math.floor(i / 4) * 0.12, 0.045, V[i % 6]);
  } else {
    for (let i = 0; i < 60; i++) bola(r(), r() * 0.5, 0.004 + r() * 0.006, "#ffffff"); bola(0.75, 0.16, 0.1, "#f472b6"); bola(0.24, 0.24, 0.13, "#22d3ee"); cx(0, 0.52, 1, 0.42, "#8b93c9"); for (let i = 0; i < 18; i++) bola(0.12 + (i % 6) * 0.152, 0.6 + Math.floor(i / 6) * 0.08, 0.026, V[(i * 5) % 6]); cx(0.1, 0.83, 0.8, 0.08, "#111827", 0.01); for (let x = 0.12; x < 0.86; x += 0.02) cx(x, 0.87 - Math.abs(Math.sin(x * 21)) * 0.03, 0.012, 0.012, "#a3e635");
  }
  return texturaDe(T, c);
}

export function criarApoio(T, h) {
  const { material, malha, caixa, tubo } = h;
  const cache = new Map();
  const guardar = (k, f) => { if (!cache.has(k)) cache.set(k, f()); return cache.get(k); };
  const bloco = (g, l, a, p, m, x = 0, y = 0, z = 0) => { const b = malha(caixa(l, a, p), typeof m === "string" ? material(m) : m); b.position.set(x, y + a / 2, z); g.push(b); return b; };
  function placa(texto, larg, alt, fundo, letra, borda = "#ffffff") {
    return guardar(`placa|${texto}|${larg.toFixed(2)}|${alt.toFixed(2)}|${fundo}|${letra}`, () => { const [c, g] = tela(larg * 420, alt * 420), W = c.width, H = c.height; g.fillStyle = borda; g.beginPath(); g.roundRect(0, 0, W, H, H * 0.45); g.fill(); g.fillStyle = fundo; g.beginPath(); g.roundRect(H * 0.07, H * 0.07, W - H * 0.14, H * 0.86, H * 0.4); g.fill(); letras(g, texto, W / 2, H * 0.54, W * 0.86, H * 0.52, letra); return new T.MeshStandardMaterial({ map: texturaDe(T, c), roughness: 0.6, transparent: true, alphaTest: 0.4, name: "placa" }); });
  }
  function casinha(tipo, w, a, d, o) {
    const k = { ...CASINHAS[tipo], ...(o.cor ? { corpo: o.cor } : {}) }, g = [], e = 0.05, at = a * 0.16, corpo = a - at;
    for (const x of [-w / 2 + e / 2, w / 2 - e / 2]) bloco(g, e, corpo, d, k.corpo, x);
    bloco(g, w, corpo, e, k.corpo, 0, 0, -d / 2 + e / 2); bloco(g, w - 2 * e, 0.05, d - e, k.topo, 0, 0, 0);
    const vit = guardar(`vit|${tipo}|${w}|${a}`, () => new T.MeshStandardMaterial({ map: vitrine(T, tipo, k, w - 2 * e, corpo - 0.2), roughness: 0.7, name: "vitrine" }));
    const f = malha(new T.PlaneGeometry(w - 2 * e, corpo - 0.2), vit); f.position.set(0, 0.05 + (corpo - 0.2) / 2, d / 2 - 0.16); g.push(f);
    bloco(g, w - 2 * e, 0.04, 0.16, k.topo, 0, (corpo - 0.2) * 0.38, d / 2 - 0.09);
    // o topo arredondado
    const s = new T.Shape(); s.moveTo(-w / 2, 0); s.lineTo(w / 2, 0); s.lineTo(w / 2, at * 0.35); s.bezierCurveTo(w / 2, at, w * 0.36, at, w * 0.28, at); s.lineTo(-w * 0.28, at); s.bezierCurveTo(-w * 0.36, at, -w / 2, at, -w / 2, at * 0.35); s.closePath();
    const t = new T.ExtrudeGeometry(s, { depth: d, bevelEnabled: false, curveSegments: 14 }); t.translate(0, corpo, -d / 2); g.push(malha(t, material(k.topo)));
    // o toldo listrado e a placa
    const n = 8, l = w / n; for (let i = 0; i < n; i++) { const p = bloco(g, l, 0.015, 0.24, i % 2 ? "#ffffff" : k.toldo, -w / 2 + l * (i + 0.5), corpo - 0.1, d / 2 + 0.06); p.rotation.x = 0.7; }
    const pl = malha(new T.PlaneGeometry(w * 0.84, at * 0.86), placa(o.texto || k.titulo, w * 0.84, at * 0.86, k.placa, k.letra)); pl.position.set(0, corpo + at * 0.42, d / 2 + 0.03); pl.castShadow = false; g.push(pl);
    return g;
  }
  const madeira = "#c99a66", D = {
    recepcao(w, a, d, o) { const g = [], c = o.cor || "#1e6fb5"; bloco(g, w, a - 0.05, d * 0.35, c, 0, 0, d * 0.32); bloco(g, w * 1.03, 0.05, d * 0.5, "#f1ece2", 0, a - 0.05, d * 0.3); for (const x of [-1, 1]) bloco(g, 0.08, a * 0.8, d * 0.9, c, x * (w / 2 - 0.04)); bloco(g, w - 0.16, 0.04, d * 0.55, "#f1ece2", 0, a * 0.65, -d * 0.12); bloco(g, 0.4, 0.28, 0.03, "#111827", -w * 0.2, a * 0.7, -d * 0.1); const p = malha(new T.PlaneGeometry(w * 0.7, a * 0.3), placa(o.texto || "RECEPÇÃO", w * 0.7, a * 0.3, c, "#ffffff")); p.position.set(0, a * 0.55, d * 0.5 + 0.005); g.push(p); return g; },
    totem(w, a, d, o) { const g = [], c = o.cor || "#7c3aed"; bloco(g, w, 0.06, d, "#1f2937"); bloco(g, w * 0.85, a - 0.06, d * 0.55, c, 0, 0.06); bloco(g, w * 0.68, a * 0.34, 0.02, material("#9fe8ff", { emissive: "#3fd0ff", emissiveIntensity: 0.5 }), 0, a * 0.52, d * 0.285); bloco(g, w * 0.3, 0.08, 0.04, "#facc15", 0, a * 0.4, d * 0.29); return g; },
    sapateira(w, a, d, o) { const g = [], c = o.cor || madeira, n = 4, m = 4; for (let i = 0; i <= n; i++) bloco(g, w, 0.025, d, c, 0, (i * (a - 0.025)) / n); for (let i = 0; i <= m; i++) bloco(g, 0.025, a, d, c, -w / 2 + 0.0125 + (i * (w - 0.025)) / m); bloco(g, w, a, 0.015, c, 0, 0, -d / 2 + 0.01); const f = ["#ef4444", "#2563eb", "#facc15", "#22c55e", "#ec4899"]; for (let i = 0; i < 11; i++) bloco(g, 0.16, 0.08, d * 0.6, f[i % 5], -w / 2 + ((i % m) + 0.5) * (w / m), 0.025 + (Math.floor(i / m) * (a - 0.025)) / n); return g; },
    armario(w, a, d, o) { const g = []; bloco(g, w, a, d - 0.03, "#e5e7eb", 0, 0, -0.015); const f = o.cor ? [o.cor] : ["#2563eb", "#facc15", "#22c55e", "#f97316"]; for (let i = 0; i < 16; i++) { const x = -w / 2 + ((i % 4) + 0.5) * (w / 4), y = (Math.floor(i / 4) * a) / 4; bloco(g, w / 4 - 0.02, a / 4 - 0.02, 0.02, f[i % f.length], x, y + 0.01, d / 2 - 0.01); bloco(g, 0.02, 0.06, 0.02, "#374151", x + w / 10, y + a / 8, d / 2 + 0.01); } return g; },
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
  return (tipo, w, a, d, o = {}) => (CASINHAS[tipo] ? casinha(tipo, w, a, d, o) : D[tipo] ? D[tipo](w, a, d, o) : [bloco([], w, a, d, o.cor || "#9ca3af")]);
}
