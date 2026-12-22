/* ======================================================================
   OS ADESIVOS do Arquiteto 3D: a biblioteca de artes, a cor de cada uma no
   tema, a tela (canvas) de um adesivo e a da parede inteira de frente.

   Um adesivo: { id, arte, x, y, w, giro, espelho, cores, texto, letra,
                 imagem, prop, contorno, livre }
     parede   x = metros a partir da esquerda de quem olha de DENTRO, y = a
              altura do centro (ambiente.paredes[i].adesivos);
     piso     x e z da sala, giro visto de cima (ambiente.piso.adesivos);
     objeto   face, x a partir do meio da face, y a partir do chão do objeto.
   w é a largura em metros; a altura vem da proporção da arte. `arte`:
   "texto" escreve, "imagem" usa a imagem do projeto (`prop` = altura ÷
   largura dela).

   Onde cada um pode ficar: adesivos-lugar.js. No 3D: adesivos-3d.js. Nada
   aqui mexe em DOM ao ser lido: as contas também rodam no Worker.
   ====================================================================== */
import { TEMAS } from "./casa.js";
import { tintasDe, mistura, claridade, telaDoMural } from "./murais.js";
import { VIVOS } from "./adesivos-artes.js";
import { COISAS } from "./adesivos-artes2.js";
import { AVISOS } from "./adesivos-artes3.js";
import { pena, LETRA, TINTA } from "./adesivos-pena.js";
import { TEXTURAS, telaDaTextura } from "./texturas.js";

export const ADESIVOS = { ...VIVOS, ...COISAS, ...AVISOS };
/** As famílias, na ordem da tela: { chave: [nome, ícone] }. */
export const FAMILIAS = {
  bichos: ["Bichos", "bi-emoji-smile"], selva: ["Selva", "bi-tree"], mar: ["Fundo do mar", "bi-water"], espaco: ["Espaço", "bi-rocket-takeoff"], robos: ["Robôs", "bi-robot"], cidade: ["Cidade e veículos", "bi-car-front"],
  doces: ["Doces", "bi-cake2"], circo: ["Circo e festa", "bi-balloon"], esportes: ["Esportes", "bi-trophy"], formas: ["Formas modernas", "bi-palette2"], monstros: ["Monstrinhos", "bi-emoji-wink"], natureza: ["Natureza e nuvens", "bi-cloud-sun"],
  avisos: ["Placas e avisos", "bi-sign-turn-right"], chao: ["Para o chão", "bi-signpost-split"],
};
/** O jeito de escrever um texto. */
export const LETRAS = { cheia: "Cheia", contorno: "Com contorno", bloco: "Em 3D", arco: "Em arco", onda: "Pulando", placa: "Na placa", fita: "Na fita", neon: "Neon", riscada: "Só o traço" };

/* ------------------------------------------------ as cores */
const partes = (h) => { const n = parseInt(h.slice(1), 16); return [n >> 16, (n >> 8) & 255, n & 255]; };
const hsl = (h) => { const [r, g, b] = partes(h).map((v) => v / 255), a = Math.max(r, g, b), i = Math.min(r, g, b), d = a - i, l = (a + i) / 2; return [d ? (60 * (a === r ? (g - b) / d + 6 : a === g ? (b - r) / d + 2 : (r - g) / d + 4)) % 360 : 0, d ? d / (1 - Math.abs(2 * l - 1) || 1) : 0, l]; };
const HEX = /^#[0-9a-f]{6}$/i;
/** As cores de uma arte neste tema: a natural puxa para a tinta parecida do tema, o número é a tinta dele. */
export function coresDaArte(arte, tema, escolhidas = null) {
  const t = tintasDe(tema), usadas = new Set(), lista = (ADESIVOS[arte] || {}).cores || (arte === "texto" ? [0, "claro", "escuro"] : []);
  return lista.map((c, i) => {
    const e = escolhidas && escolhidas[i]; if (e && HEX.test(e)) return e.toLowerCase(); if (typeof c === "number") return t.v[c % t.v.length]; if (c === "claro") return t.claro; if (c === "escuro") return t.escuro;
    const [h, s, l] = hsl(c); if (s < 0.25 || l > 0.86 || l < 0.2) return c; let melhor = null, nota = 1;
    for (const v of t.v) { const [h2, s2, l2] = hsl(v), dh = Math.min(Math.abs(h - h2), 360 - Math.abs(h - h2)), n = dh / 26 + Math.abs(l - l2) / 0.3 + Math.max(0, s - s2) * 0.5; if (dh < 20 && Math.abs(l - l2) < 0.2 && n < nota && !usadas.has(v)) { nota = n; melhor = v; } }
    if (melhor) usadas.add(melhor); return melhor || c;
  });
}
export const nomeDaArte = (a) => (a.arte === "texto" ? `“${a.texto || "texto"}”` : a.arte === "imagem" ? "Imagem do cliente" : (ADESIVOS[a.arte] || { nome: "Adesivo" }).nome);
/** As artes que combinam com o tema, das que mais têm a ver para as de todo lugar; `chao`: só as do piso (ou só as de parede). */
export function adesivosDo(tema, { chao = false } = {}) {
  const nota = (a) => (a.temas === "*" ? 1 : a.temas.split(" ").includes(tema) ? 2 : 0);
  return Object.entries(ADESIVOS).filter(([, a]) => !!a.chao === chao && nota(a) && (chao || a.fam !== "avisos")).sort((a, b) => nota(b[1]) - nota(a[1])).map(([k]) => k);
}

/* ------------------------------------------------ a medida */
// a largura de cada letra em Poppins 800, em relação ao corpo: a caixa do texto sai igual no servidor, no Worker e na tela
const LARGA = { I: 0.34, J: 0.6, M: 0.92, W: 1.08, " ": 0.27, ".": 0.31, ",": 0.31, "!": 0.35, ":": 0.32, "1": 0.45, i: 0.3, l: 0.3, j: 0.31, t: 0.42, f: 0.4, r: 0.45, m: 1, w: 0.9, "-": 0.45, "'": 0.27, "%": 0.92, "@": 1, "&": 0.8 };
export const larguraDoTexto = (s) => [...String(s || " ")].reduce((t, c) => t + (LARGA[c] || (/[A-ZÀ-Ý]/.test(c) ? 0.74 : /\d/.test(c) ? 0.68 : 0.62)), 0);
/** As linhas de um texto: quebra sozinho quando passa de 14 letras, sem partir palavra. */
export function linhasDoTexto(s) { const l = [], max = Math.max(14, Math.ceil(String(s || "").length / 3) + 2); for (const p of String(s || "Texto").trim().split(/\s+/)) { const u = l.at(-1); if (u !== undefined && (u + " " + p).length <= max) l[l.length - 1] = u + " " + p; else l.push(p); } return l.slice(0, 4); }
const FOLGA = { cheia: [0.12, 0.1], contorno: [0.34, 0.3], bloco: [0.36, 0.36], arco: [0.4, 0.5], onda: [0.34, 0.44], placa: [1.1, 0.8], fita: [2.3, 0.62], neon: [0.7, 0.66], riscada: [0.3, 0.26] };
/** A caixa do texto em corpos de letra: { linhas, L, A }. */
export function caixaDoTexto(a) { const j = FOLGA[a.letra] ? a.letra : "contorno", linhas = j === "arco" || j === "onda" || j === "fita" ? [String(a.texto || "Texto").trim()] : linhasDoTexto(a.texto), l = Math.max(...linhas.map(larguraDoTexto)), [fx, fy] = FOLGA[j], sobe = j === "arco" ? Math.min(1.5, l * 0.15) : 0; return { linhas, L: l + fx, A: linhas.length * 1.02 - 0.26 + fy + sobe, sobe, jeito: j }; }
/** Altura ÷ largura de um adesivo. */
export function proporcaoDe(a) { if (a.arte === "texto") { const c = caixaDoTexto(a); return c.A / c.L; } if (a.arte === "imagem") return Math.min(20, Math.max(0.05, Number(a.prop) || 1)); const d = ADESIVOS[a.arte]; return d ? d.h / d.w : 1; }
export const alturaDe = (a) => a.w * proporcaoDe(a);
/** Tem o contorno branco de adesivo? Sem dizer nada, vale o jeito da arte. */
export const temContorno = (a) => (a.contorno === undefined || a.contorno === null ? a.arte !== "texto" && a.arte !== "imagem" && !(ADESIVOS[a.arte] || {}).liso : !!a.contorno);

/* ------------------------------------------------ a tela de um adesivo */
const telaNova = (w, h) => { const c = document.createElement("canvas"); c.width = Math.max(2, Math.round(w)); c.height = Math.max(2, Math.round(h)); return c; };
/** Quanto sobra em volta da arte para o contorno, em parte da largura. */
export const BEIRA = 0.05;
/**
 * O adesivo desenhado, com o fundo transparente: a arte ocupa a largura menos a beira dos dois lados.
 * `px` = o maior lado da tela. `op.imagem`: a imagem já carregada (canvas, <img> ou ImageBitmap).
 */
export function telaDoAdesivo(a, tema, px = 512, op = {}) {
  const prop = proporcaoDe(a), t = tintasDe(tema), contorno = temContorno(a), b = BEIRA * Math.min(1, prop), L = 1 + 2 * b, A = prop + 2 * b, k = Math.max(4, px) / Math.max(L, A), c = telaNova(L * k, A * k), g = c.getContext("2d"), meio = () => { g.setTransform(c.width / L, 0, 0, c.height / A, c.width / 2, c.height / 2); if (a.espelho && a.arte !== "texto") g.scale(-1, 1); };
  meio();
  if (a.arte === "texto") escrever(g, a, t, tema);
  else if (a.arte === "imagem") { if (op.imagem) { g.imageSmoothingQuality = "high"; g.drawImage(op.imagem, -0.5, -prop / 2, 1, prop); } else faltando(g, prop); }
  else { const d = ADESIVOS[a.arte]; if (!d) return c; g.scale(1 / d.w, 1 / d.w); d.pinta(pena(g, d.w, d.h, { claro: t.claro, escuro: t.escuro }), coresDaArte(a.arte, tema, a.cores), a); }
  g.setTransform(1, 0, 0, 1, 0, 0); return contorno ? emoldurar(c, b * 0.86 * k) : c;
}
/** O contorno branco, como o corte do vinil: a silhueta engordada, com um fio de sombra que a separa da parede. */
function emoldurar(arte, raio) {
  const sil = telaNova(arte.width, arte.height), s = sil.getContext("2d"), fora = telaNova(arte.width, arte.height), f = fora.getContext("2d"); s.drawImage(arte, 0, 0); s.globalCompositeOperation = "source-in"; s.fillStyle = "#ffffff"; s.fillRect(0, 0, sil.width, sil.height);
  const n = Math.max(16, Math.min(40, Math.round(raio * 3))); for (const q of [raio * 0.55, raio]) for (let i = 0; i < n; i++) f.drawImage(sil, Math.cos((i / n) * Math.PI * 2) * q, Math.sin((i / n) * Math.PI * 2) * q);
  const c = telaNova(arte.width, arte.height), g = c.getContext("2d"); g.save(); g.shadowColor = "rgba(20,12,50,.32)"; g.shadowBlur = raio * 0.3; g.drawImage(fora, 0, 0); g.restore(); g.drawImage(fora, 0, 0); g.drawImage(arte, 0, 0); return c;
}
function faltando(g, prop) { g.fillStyle = "rgba(120,110,140,.25)"; g.fillRect(-0.5, -prop / 2, 1, prop); g.strokeStyle = "rgba(120,110,140,.8)"; g.lineWidth = 0.012; g.setLineDash([0.04, 0.03]); g.strokeRect(-0.49, -prop / 2 + 0.01, 0.98, prop - 0.02); g.setLineDash([]); g.beginPath(); g.moveTo(-0.12, -0.1); g.lineTo(0.12, 0.1); g.moveTo(0.12, -0.1); g.lineTo(-0.12, 0.1); g.stroke(); }
/** Escreve o texto do adesivo numa caixa de largura 1. As três cores: a letra, o contorno e o fundo. */
function escrever(g, a, t, tema) {
  const { linhas, L, sobe, jeito, A } = caixaDoTexto(a), [cor, c2, c3] = coresDaArte("texto", tema, a.cores), k = 1 / L; g.scale(k, k); g.lineJoin = g.lineCap = "round"; g.textAlign = "center"; g.textBaseline = "alphabetic"; g.font = `800 100px ${LETRA}`; const passo = 1.02, y0 = -((linhas.length - 1) * passo) / 2 + 0.36;
  /** Uma linha, ajustada na largura calculada: a caixa não depende da fonte ter carregado. */
  const linha = (s, x, y, f) => { const m = larguraDoTexto(s) / ((g.measureText(s).width || 1) / 100); g.save(); g.translate(x, y); g.scale(m / 100, 1 / 100); f(s); g.restore(); }, todas = (f, dx = 0, dy = 0) => linhas.forEach((s, i) => linha(s, dx, y0 + i * passo + dy, f)), enche = (c) => (s) => { g.fillStyle = c; g.fillText(s, 0, 0); }, risca = (c, e) => (s) => { g.strokeStyle = c; g.lineWidth = e * 100; g.strokeText(s, 0, 0); };
  const brilho = () => { g.save(); g.globalCompositeOperation = "source-atop"; const l = g.createLinearGradient(0, -0.5 - (linhas.length - 1) / 2, 0, 0.5 + (linhas.length - 1) / 2); l.addColorStop(0, "rgba(255,255,255,.26)"); l.addColorStop(0.5, "rgba(255,255,255,0)"); l.addColorStop(1, "rgba(20,8,60,.14)"); g.fillStyle = l; g.fillRect(-L / 2, -A / 2, L, A); g.restore(); };
  if (jeito === "cheia") return todas(enche(cor));
  if (jeito === "riscada") return todas(risca(cor, 0.07));
  if (jeito === "contorno") { todas(risca(c2, 0.26)); todas(enche(cor)); return; }
  if (jeito === "bloco") { const n = 12; for (let i = n; i > 0; i--) todas(risca(mistura(cor, "#160b38", 0.52), 0.12), -0.03 + (i / n) * 0.13, -0.04 + (i / n) * 0.13); todas(risca(c2, 0.12), -0.04, -0.05); todas(enche(cor), -0.04, -0.05); return; }
  if (jeito === "placa" || jeito === "neon") {
    const q = 0.3, caixa = (d) => { g.beginPath(); g.roundRect(-L / 2 + d, -A / 2 + d, L - 2 * d, A - 2 * d, q - d * 0.6); }; if (jeito === "placa") { g.fillStyle = cor; caixa(0); g.fill(); brilho(); g.strokeStyle = c2; g.lineWidth = 0.055; caixa(0.11); g.stroke(); todas(enche(c2)); return; }
    g.fillStyle = mistura(claridade(c3) < 0.4 ? c3 : "#17132b", "#0c0820", 0.35); caixa(0); g.fill(); const base = g.getTransform().a, luz = (c, e, b, f) => { g.save(); g.shadowColor = c; g.shadowBlur = b * base; f(risca(c, e)); g.restore(); }; for (const b of [0.3, 0.14]) luz(cor, 0.07, b, todas); todas(risca(mistura(cor, "#ffffff", 0.75), 0.028)); g.save(); g.shadowColor = c2; g.shadowBlur = 0.16 * base; g.strokeStyle = c2; g.lineWidth = 0.034; caixa(0.13); g.stroke(); g.restore(); return;
  }
  if (jeito === "fita") { const l = L - 1.5, h = A * 0.62, y = -A * 0.12; for (const s of [-1, 1]) { g.fillStyle = mistura(cor, "#160b38", 0.3); g.beginPath(); g.moveTo(s * (l / 2 - 0.28), y - h / 2 + A * 0.2); g.lineTo((s * L) / 2, y - h / 2 + A * 0.2); g.lineTo(s * (L / 2 - 0.32), y + A * 0.2); g.lineTo((s * L) / 2, y + h / 2 + A * 0.2); g.lineTo(s * (l / 2 - 0.28), y + h / 2 + A * 0.2); g.fill(); g.fillStyle = mistura(cor, "#160b38", 0.58); g.beginPath(); g.moveTo(s * (l / 2 - 0.28), y + h / 2); g.lineTo((s * l) / 2, y + h / 2); g.lineTo(s * (l / 2 - 0.28), y + h / 2 + A * 0.2); g.fill(); } g.fillStyle = cor; g.beginPath(); g.roundRect(-l / 2, y - h / 2, l, h, 0.05); g.fill(); g.strokeStyle = mistura(cor, "#ffffff", 0.45); g.lineWidth = 0.03; g.setLineDash([0.1, 0.09]); g.beginPath(); g.moveTo(-l / 2 + 0.1, y - h / 2 + 0.09); g.lineTo(l / 2 - 0.1, y - h / 2 + 0.09); g.moveTo(-l / 2 + 0.1, y + h / 2 - 0.09); g.lineTo(l / 2 - 0.1, y + h / 2 - 0.09); g.stroke(); g.setLineDash([]); const s = Math.min(1, (h - 0.3) / 0.7); g.save(); g.translate(0, y + 0.36 * s); g.scale(s, s); linha(linhas[0], 0, 0, enche(c2)); g.restore(); return; }
  // em arco ou pulando: letra por letra
  const s = linhas[0], letras = [...s], tot = larguraDoTexto(s), raio = jeito === "arco" ? (tot * tot) / (8 * Math.max(0.05, sobe)) + sobe / 2 : 0, cs = jeito === "onda" ? t.v : null, passe = (f) => { let q = -tot / 2; letras.forEach((c, i) => { const w = larguraDoTexto(c), x = q + w / 2; q += w; g.save(); if (raio) { const an = x / raio; g.translate(Math.sin(an) * raio * 0.985, -sobe / 2 + 0.36 + raio - Math.cos(an) * raio); g.rotate(an); } else { g.translate(x, 0.36 + Math.sin(i * 1.9) * 0.1); g.rotate(Math.sin(i * 2.7 + 0.6) * 0.13); } f(c, i); g.restore(); }); };
  passe((c) => linha(c, 0, 0, risca(c2, 0.26))); passe((c, i) => linha(c, 0, 0, enche(cs && !(a.cores && a.cores[0]) ? cs[i % cs.length] : cor)));
}

/* ------------------------------------------------ a parede de frente */
/** A pintura da parede `i` (a cor, o papel, a textura ou a foto), sem os adesivos. `op`: { amb (ambienteDo), pe, L, px, foto }. */
export function fundoDaParede(doc, i, { amb, pe, L, px = 1400, foto = null }) {
  const k = Math.min(px / L, 1200 / pe), c = telaNova(L * k, pe * k), g = c.getContext("2d"), p = amb.paredes[i] || {}, cor = amb.corDaParede(i); g.fillStyle = cor; g.fillRect(0, 0, c.width, c.height);
  if (foto) { const e = Math.max(c.width / foto.width, c.height / foto.height); g.drawImage(foto, (c.width - foto.width * e) / 2, (c.height - foto.height * e) / 2, foto.width * e, foto.height * e); return c; }
  if (p.textura && TEXTURAS[p.textura]) { const t = telaDaTextura(p.textura, [cor, ...(p.cores || []).slice(1)], 256), m = TEXTURAS[p.textura].m * (p.escala || 1) * k, n = telaNova(m, m); n.getContext("2d").drawImage(t, 0, 0, n.width, n.height); g.fillStyle = g.createPattern(n, "repeat"); g.translate(0, c.height); g.fillRect(0, -c.height, c.width, c.height); return c; }
  return { c, k, cor, tipo: amb.muralDa(i), p, telaDoMural };
}
export { TEMAS, TINTA };
