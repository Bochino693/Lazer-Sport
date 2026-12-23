/* ======================================================================
   AS SUPERFÍCIES DE FRENTE, EM ESCALA: a parede com o papel, a foto ou a
   textura, os adesivos e as portas; e os adesivos soltos num quadro qualquer.
   O editor desenha por cima delas; as folhas e a gráfica usam direto.
   ====================================================================== */
import { TEMAS } from "./casa.js";
import { prepararSala } from "./motor.js";
import { MURAIS, telaDoMural, deslocar } from "./murais.js";
import { TEXTURAS, coresDaTextura, ladrilhar } from "./texturas.js";
import { tintasDe } from "./pincel.js";
import { folego } from "./folego.js";
import { telaDoAdesivo, proporcaoDe, coresDaArte, temContorno, BEIRA } from "./adesivos.js";
import { naParede } from "./adesivos-lugar.js";

const RAD = Math.PI / 180, papeis = new Map(), figuras = new Map();
const guarda = (m, k, faz, max) => { let v = m.get(k); if (v) { m.delete(k); m.set(k, v); return v; } v = faz(); m.set(k, v); while (m.size > max) m.delete(m.keys().next().value); return v; };
/** O que a parede `i` veste, já com o que vem do tema: { cor, mural, textura, foto, escala, sobe, cores }. */
export function roupaDa(doc, i) { const t = TEMAS[doc.tema] || TEMAS.selva, p = ((doc.ambiente || {}).paredes || [])[i] || {}, mural = p.mural !== undefined ? p.mural : i < 2 || t.volta ? t.mural : ""; return { cor: p.cor || t.paredes[mural ? 0 : i % t.paredes.length], mural, textura: TEXTURAS[p.textura] ? p.textura : "", foto: p.foto || 0, escala: p.escala || 1, sobe: p.sobe || 0, cores: p.cores }; }
/** O papel, a textura ou a foto num quadro de L × A m, a `k` px por metro. */
export function pintarRoupa(g, r, L, A, k, tema, { foto = null } = {}) {
  g.fillStyle = r.cor; g.fillRect(0, 0, L * k, A * k); if (r.foto && foto) { const e = Math.max((L * k) / foto.width, (A * k) / foto.height), w = foto.width * e, h = foto.height * e; g.drawImage(foto, (L * k - w) / 2, (A * k - h) / 2, w, h); return; }
  if (r.textura) { ladrilhar(g, L * k, A * k, r.textura, coresDaTextura(r.textura, r.cor, r.cores, tintasDe(tema).v), k, r.escala); return; } const m = MURAIS[r.mural]; if (!m || !m.pinta) return;
  // as mesmas contas de `mural`: o módulo entra um número inteiro de vezes
  const n = Math.max(1, Math.round(L / (m.modulo * r.escala))), l = Math.max(1, Math.round((L / n) * 10) / 10), h = Math.max(1, Math.round(A * 10) / 10), max = folego.leve ? 1024 : 1536, t = guarda(papeis, [r.mural, l, h, n, r.cor, tema, r.escala, r.sobe, (r.cores || []).join(), max].join("|"), () => { const c = telaDoMural(r.mural, l / r.escala, h / r.escala, r.cor, tema, 3, { cores: r.cores, maximo: max }), s = Math.min(A * 0.6, Math.max(-A * 0.6, r.sobe)); return s ? deslocar(c, s / h) : c; }, 10);
  g.imageSmoothingQuality = "high"; for (let i = 0; i < n; i++) g.drawImage(t, Math.round((i * L * k) / n), 0, Math.ceil((L * k) / n) + 1, A * k);
}
/** A figura pronta de um adesivo, guardada: a mesma enquanto o tamanho na tela não passa do que foi pintado. */
export function figuraDo(a, tema, px, foto = null) { const p = Math.min(1024, [64, 128, 256, 512, 1024].find((q) => q >= px) || 1024), k = [a.arte, a.arte === "texto" ? `${a.texto}|${a.letra}` : "", coresDaArte(a.arte, tema, a.cores).join(), a.imagem || "", foto ? 1 : 0, a.prop || "", temContorno(a) ? 1 : 0, a.espelho ? 1 : 0, tema, p].join("~"); return guarda(figuras, k, () => telaDoAdesivo(a, tema, p, { imagem: foto }), 160); }
/** Desenha um adesivo no quadro: (x, v) em metros, `X` e `Y` levam para o pixel. */
export function pintarAdesivo(g, a, x, y, k, tema, foto = null) { const p = proporcaoDe(a), b = 2 * BEIRA * Math.min(1, p), w = a.w * (1 + b) * k, h = a.w * (p + b) * k; g.save(); g.translate(x, y); g.rotate((a.giro || 0) * RAD); g.drawImage(figuraDo(a, tema, Math.max(w, h) * (typeof devicePixelRatio === "number" ? Math.min(2, devicePixelRatio) : 1), foto), -w / 2, -h / 2, w, h); g.restore(); }
/** A porta de frente: o vão, o batente e o piso que se vê por ela. */
export function pintarPorta(g, x, w, h, A, k, saida) { const y = (A - h) * k, b = 0.08 * k, X = x * k, W = w * k, H = h * k; g.save(); const c = g.createLinearGradient(0, y, 0, A * k); c.addColorStop(0, "#5a5470"); c.addColorStop(1, "#83799a"); g.fillStyle = c; g.fillRect(X, y, W, H); g.fillStyle = "rgba(255,255,255,.13)"; g.beginPath(); g.moveTo(X, A * k); g.lineTo(X + W, A * k); g.lineTo(X + W * 0.74, A * k - H * 0.16); g.lineTo(X + W * 0.26, A * k - H * 0.16); g.fill(); g.fillStyle = saida ? "#16a34a" : "#1f2937"; g.fillRect(X - b / 2, y - b / 2, b, H + b / 2); g.fillRect(X + W - b / 2, y - b / 2, b, H + b / 2); g.fillRect(X - b / 2, y - b / 2, W + b, b); g.restore(); }
/** As portas da parede `i`: [{ x (a partir da esquerda), w, h, tipo }]. */
export const portasDa = (sala, i) => sala.portas.filter((p) => p.lado === sala.lados[i]).map((p) => { const a = naParede(sala.lados[i], ...p.de).x, b = naParede(sala.lados[i], ...p.ate).x; return { x: Math.min(a, b), w: Math.abs(b - a), h: Math.min(p.altura || 2.4, sala.pe - 0.05), tipo: p.tipo }; });
/**
 * A parede `i` de frente, como quem olha de dentro, com `px` de largura: o papel, os adesivos e as portas.
 * `op`: { foto(id) -> imagem carregada, adesivos: false tira os adesivos, portas: false tira as portas }.
 */
export function telaDaParede(doc, i, px = 1600, { foto = () => null, adesivos = true, portas = true } = {}) {
  const sala = prepararSala(doc.espaco), l = sala.lados[i], c = document.createElement("canvas"); if (!l) return c; const k = px / l.L, A = sala.pe; c.width = Math.round(px); c.height = Math.max(1, Math.round(A * k)); const g = c.getContext("2d");
  if (l.tipo === "vidro") { const d = g.createLinearGradient(0, 0, c.width, c.height); d.addColorStop(0, "#d7eef6"); d.addColorStop(0.5, "#bcdfec"); d.addColorStop(1, "#d3ecf5"); g.fillStyle = d; g.fillRect(0, 0, c.width, c.height); } else if (l.tipo === "parede") { const r = roupaDa(doc, i); pintarRoupa(g, r, l.L, A, k, doc.tema, { foto: r.foto ? foto(r.foto) : null }); }
  if (portas) for (const p of portasDa(sala, i)) pintarPorta(g, p.x, p.w, p.h, A, k, p.tipo === "saida"); if (adesivos) for (const a of (((doc.ambiente || {}).paredes || [])[i] || {}).adesivos || []) pintarAdesivo(g, a, a.x * k, (A - a.y) * k, k, doc.tema, a.imagem ? foto(a.imagem) : null); return c;
}
