/* ======================================================================
   O CARTAZ do projeto: a arte pronta para mandar no WhatsApp ou postar
   (em pé 1080 x 1920, quadrado 1080 x 1350), com as imagens do 3D, as
   cores do tema, a logo e a chamada.
   ====================================================================== */
import { TEMAS } from "./casa.js";
import { sorteio } from "./motor.js";

export const FORMATOS = { pe: { nome: "Em pé (story)", w: 1080, h: 1920 }, feed: { nome: "Publicação", w: 1080, h: 1350 }, deitado: { nome: "Deitado (TV)", w: 1920, h: 1080 } };
const abrir = (src) => new Promise((ok, nao) => { const i = new Image(); i.onload = () => ok(i); i.onerror = nao; i.crossOrigin = "anonymous"; i.src = src; });
const rgb = (h) => { const n = parseInt(h.slice(1), 16); return [n >> 16, (n >> 8) & 255, n & 255]; }, mistura = (a, b, t) => { const x = rgb(a), y = rgb(b); return "#" + x.map((v, i) => Math.round(v + (y[i] - v) * t).toString(16).padStart(2, "0")).join(""); };

/**
 * `imagens`: [Blob] (a principal primeiro). `textos`: { titulo, sub, frase, chamada, contato }. Devolve um canvas.
 */
export async function montarCartaz({ formato = "pe", tema = "moderno", imagens, textos, logo, semente = 3 }) {
  const { w, h } = FORMATOS[formato], c = document.createElement("canvas"); c.width = w; c.height = h; const g = c.getContext("2d"), t = TEMAS[tema] || TEMAS.moderno, cores = [...new Set([...t.casa.pisos, t.casa.toboga, ...t.casa.espuma])].filter((k) => { const [r, v, b] = rgb(k); return Math.max(r, v, b) - Math.min(r, v, b) > 60; }), rnd = sorteio(semente), pega = (i) => cores[i % cores.length] || "#ff9238";
  await Promise.all(["800 90px Poppins", "700 40px Poppins", "600 30px Poppins", "500 26px Poppins"].map((f) => document.fonts.load(f).catch(() => null)));
  const fotos = await Promise.all(imagens.map(async (b) => { const u = URL.createObjectURL(b); try { return await abrir(u); } finally { setTimeout(() => URL.revokeObjectURL(u), 3000); } })), marca = logo ? await abrir(logo).catch(() => null) : null;
  // o fundo: claro, com ondas das cores do tema em cima e embaixo
  const claro = mistura("#ffffff", pega(1), 0.07), fundo = g.createLinearGradient(0, 0, 0, h); fundo.addColorStop(0, "#ffffff"); fundo.addColorStop(1, claro); g.fillStyle = fundo; g.fillRect(0, 0, w, h);
  const onda = (y, amp, cor, baixo, fase) => { g.fillStyle = cor; g.beginPath(); g.moveTo(0, baixo ? h : 0); for (let x = 0; x <= w; x += 12) g.lineTo(x, y + Math.sin((x / w) * Math.PI * 2 + fase) * amp + Math.sin((x / w) * Math.PI * 5 + fase * 2) * amp * 0.25); g.lineTo(w, baixo ? h : 0); g.closePath(); g.fill(); };
  const deit = w > h, u = Math.min(w, h) / 1080, escuro = mistura(pega(0), "#0b1a3a", 0.62);
  onda(h * (deit ? 0.1 : 0.062), 20 * u, pega(2), false, 0.6); onda(h * (deit ? 0.075 : 0.046), 20 * u, pega(1), false, 1.7); onda(h * (deit ? 0.05 : 0.03), 18 * u, pega(0), false, 2.9);
  // confete
  for (let i = 0; i < 46; i++) { const x = rnd() * w, y = h * 0.07 + rnd() * h * 0.82, r = (5 + rnd() * 12) * u; g.save(); g.translate(x, y); g.rotate(rnd() * 6); g.globalAlpha = 0.5; g.fillStyle = pega(i); if (i % 3 === 0) { g.beginPath(); g.arc(0, 0, r * 0.7, 0, 7); g.fill(); } else if (i % 3 === 1) { g.beginPath(); g.roundRect(-r, -r * 0.35, r * 2, r * 0.7, r * 0.35); g.fill(); } else { g.lineWidth = r * 0.4; g.strokeStyle = pega(i); g.beginPath(); g.arc(0, 0, r * 0.8, 0.3, 3.4); g.stroke(); } g.restore(); }
  const texto = (s, x, y, fonte, cor, larg, alinha = "center") => { let tam = +fonte.match(/(\d+)px/)[1]; g.textAlign = alinha; g.fillStyle = cor; do { g.font = fonte.replace(/\d+px/, tam + "px"); tam -= 2; } while (g.measureText(s).width > larg && tam > 14); g.fillText(s, x, y); return tam; };
  const linhas = (s, fonte, larg, max = 3) => { g.font = fonte; const l = []; let a = ""; for (const p of String(s || "").split(/\s+/)) { if (g.measureText(a + " " + p).width > larg && a) { l.push(a); a = p; } else a = a ? a + " " + p : p; } if (a) l.push(a); return l.slice(0, max); };
  const quadro = (im, x, y, lw, lh, giro, cor) => { if (!im) return; g.save(); g.translate(x + lw / 2, y + lh / 2); g.rotate(giro); g.shadowColor = "rgba(20,24,40,.35)"; g.shadowBlur = 46 * u; g.shadowOffsetY = 18 * u; const b = 12 * u, R = 40 * u; g.fillStyle = cor; g.beginPath(); g.roundRect(-lw / 2 - b, -lh / 2 - b, lw + b * 2, lh + b * 2, R + b); g.fill(); g.shadowColor = "transparent"; g.fillStyle = "#fff"; g.beginPath(); g.roundRect(-lw / 2 - b * 0.45, -lh / 2 - b * 0.45, lw + b * 0.9, lh + b * 0.9, R + b * 0.45); g.fill(); g.beginPath(); g.roundRect(-lw / 2, -lh / 2, lw, lh, R); g.clip(); const k = Math.max(lw / im.width, lh / im.height); g.drawImage(im, (-im.width * k) / 2, (-im.height * k) / 2, im.width * k, im.height * k); g.restore(); };
  const titulo = (x, y, larg, alinha) => {
    let tam = 132 * u; const s = textos.titulo.toUpperCase(); g.font = `800 ${tam}px Poppins, sans-serif`; while (g.measureText(s).width > larg && tam > 40) { tam -= 2; g.font = `800 ${tam}px Poppins, sans-serif`; } const tot = g.measureText(s).width; let cx = alinha === "left" ? x : x - tot / 2; g.textAlign = "left"; g.lineJoin = "round";
    // cada letra numa cor do tema, com o contorno branco e a sombra
    const pos = []; let i = 0; for (const l of s) { pos.push([l, cx, pega(i)]); if (l !== " ") i++; cx += g.measureText(l).width; } g.save(); g.shadowColor = "rgba(20,24,40,.28)"; g.shadowBlur = 14 * u; g.shadowOffsetY = 7 * u; g.strokeStyle = "#fff"; g.lineWidth = tam * 0.17; for (const [l, px] of pos) g.strokeText(l, px, y); g.restore(); for (const [l, px, k] of pos) { g.fillStyle = k; g.fillText(l, px, y); } return tam;
  };
  const faixa = (x, y, lw, lh) => { const gr = g.createLinearGradient(x, 0, x + lw, 0); gr.addColorStop(0, "#e8590c"); gr.addColorStop(1, "#ff9238"); g.save(); g.shadowColor = "rgba(232,89,12,.45)"; g.shadowBlur = 30 * u; g.shadowOffsetY = 10 * u; g.fillStyle = gr; g.beginPath(); g.roundRect(x, y, lw, lh, lh / 2); g.fill(); g.restore(); texto(textos.chamada, x + lw / 2, y + lh * 0.66, `700 ${Math.round(lh * 0.44)}px Poppins, sans-serif`, "#ffffff", lw * 0.88); };
  const logoEm = (x, y, l) => { if (!marca) return 0; const a = (l * marca.height) / marca.width; g.drawImage(marca, x, y, l, a); return a; };
  if (deit) {
    quadro(fotos[0], w * 0.4, h * 0.15, w * 0.56, h * 0.6, 0.012, pega(0)); if (fotos[1]) quadro(fotos[1], w * 0.35, h * 0.6, w * 0.27, h * 0.29, -0.045, pega(2));
    const x = w * 0.05, L = w * 0.31; logoEm(x, h * 0.13, L * 0.42); titulo(x, h * 0.46, L, "left"); let y = h * 0.53; for (const l of linhas(textos.sub, "600 36px Poppins, sans-serif", L)) { texto(l, x, y, "600 36px Poppins, sans-serif", escuro, L, "left"); y += 48; } y += 14; for (const l of linhas(textos.frase, "500 27px Poppins, sans-serif", L * 0.92, 4)) { texto(l, x, y, "500 27px Poppins, sans-serif", mistura(escuro, "#ffffff", 0.25), L, "left"); y += 38; } faixa(x, h * 0.8, L * 0.9, 76); if (textos.contato) texto(textos.contato, x, h * 0.925, "600 28px Poppins, sans-serif", escuro, L, "left");
  } else {
    const alto = formato === "pe", topo = alto ? 128 : 92, a = logoEm(w / 2 - 105, topo, 210); let y = topo + a + (alto ? 142 : 116); const tam = titulo(w / 2, y, w * 0.86); y += tam * 0.18 + 34; for (const l of linhas(textos.sub, "600 38px Poppins, sans-serif", w * 0.8, 2)) { texto(l, w / 2, y + 12, "600 38px Poppins, sans-serif", escuro, w * 0.86); y += 50; }
    const fim = h - (alto ? 420 : 300), livre = fim - y - 60, y0 = y + 36; if (alto && fotos[1]) { const a1 = livre * 0.56; quadro(fotos[0], 60, y0, w - 120, a1, -0.012, pega(0)); quadro(fotos[1], 170, y0 + a1 + 44, w - 230, livre - a1 - 34, 0.022, pega(2)); } else quadro(fotos[0], 60, y0, w - 120, livre, -0.01, pega(0));
    onda(h - (alto ? 250 : 172), 20, pega(1), true, 0.4); onda(h - (alto ? 218 : 146), 20, escuro, true, 1.5);
    let yf = fim + (alto ? 60 : 36); for (const l of linhas(textos.frase, "500 30px Poppins, sans-serif", w * 0.82, 2)) { texto(l, w / 2, yf, "500 30px Poppins, sans-serif", escuro, w * 0.86); yf += 42; }
    faixa(w / 2 - 330, h - (alto ? 206 : 140), 660, alto ? 92 : 74); if (textos.contato) texto(textos.contato, w / 2, h - (alto ? 58 : 26), `600 ${alto ? 34 : 26}px Poppins, sans-serif`, "#ffffff", w * 0.86);
  }
  return c;
}
