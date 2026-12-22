/* ======================================================================
   O PAPEL do Arquiteto 3D: a folha em milímetros e o PDF.

   Uma `Folha` guarda desenhos simples (linha, polígono, círculo, texto,
   imagem), em mm, com o (0,0) no canto de cima. A mesma folha vira:
     * SVG, para a prévia na tela (svgDe);
     * PDF de verdade, em vetor e na escala (pdfDe): imprimiu em A3 "tamanho
       real", 1:25 é 1:25. O escritor é nosso (nenhuma biblioteca): fontes
       padrão do PDF (Helvetica e Times), JPEG embutido, páginas comprimidas
       quando o navegador sabe comprimir.
   Roda igual no navegador e no node (os testes: tests_js/arquiteto.mjs).
   ====================================================================== */

const L = (t) => t.split(",").map(Number);
const DIG = (n) => Array(10).fill(n).join(",");
/* as larguras das fontes padrão (AFM da Adobe), do espaço ao "~" */
const LARGURAS = {
  h: L(`278,278,355,556,556,889,667,191,333,333,389,584,278,333,278,278,${DIG(556)},278,278,584,584,584,556,1015,667,667,722,722,667,611,778,722,278,500,667,556,833,722,778,667,778,722,667,611,722,667,944,667,667,611,278,278,278,469,556,333,556,556,500,556,556,278,556,556,222,222,500,222,833,556,556,556,556,333,500,278,556,500,722,500,500,500,334,260,334,584`),
  b: L(`278,333,474,556,556,889,722,238,333,333,389,584,278,333,278,278,${DIG(556)},333,333,584,584,584,611,975,722,722,722,722,667,611,778,722,278,556,722,611,833,722,778,667,778,722,667,611,722,667,944,667,667,611,333,278,333,584,556,333,556,611,556,611,556,333,611,611,278,278,556,278,889,611,611,611,611,389,556,333,611,556,778,556,556,500,389,280,389,584`),
  t: L(`250,333,408,500,500,833,778,180,333,333,500,564,250,333,250,278,${DIG(500)},278,278,564,564,564,444,921,722,667,667,722,611,556,722,722,333,389,722,611,889,722,722,556,722,667,556,611,722,722,944,722,722,611,333,278,333,469,500,333,444,500,444,500,444,333,500,500,278,278,500,278,778,500,500,500,500,333,389,278,500,500,722,500,500,444,480,200,480,541`),
};
const EXTRAS = { "·": 278, "×": 584, "²": 333, "³": 333, "°": 400, "–": 556, "—": 1000, "Ø": 778, "ø": 611, "±": 584, "•": 350, "º": 365, "ª": 370, "“": 333, "”": 333, "’": 222, "…": 1000, "§": 556 };
const FONTES = { h: ["Helvetica", 'Helvetica, Arial, "Liberation Sans", sans-serif', 400], b: ["Helvetica-Bold", 'Helvetica, Arial, "Liberation Sans", sans-serif', 700], t: ["Times-Roman", '"Times New Roman", Times, "Liberation Serif", serif', 400] };
const TROCAS = { "→": "->", "≥": ">=", "≤": "<=", "−": "-", "√": "raiz", "λ": "lambda", "χ": "chi", "≈": "~", " ": " ", "‑": "-", "✓": "ok" };
/** O texto só com o que as fontes padrão têm. */
export const limpar = (s) => String(s ?? "").replace(/[→≥≤−√λχ≈ ‑✓]/g, (c) => TROCAS[c]).replace(/[^\x20-\x7e\xa1-\xff–—•“”‘’…]/g, "");
/** A largura de um texto (mm) no tamanho `tam` (mm). */
export function larguraDo(texto, tam, fonte = "h") {
  const tab = LARGURAS[fonte];
  let s = 0;
  for (const c of limpar(texto)) {
    const k = c.charCodeAt(0);
    s += k >= 32 && k <= 126 ? tab[k - 32] : EXTRAS[c] ?? tab[(c.normalize("NFD").charCodeAt(0) || 97) - 32] ?? 556;
  }
  return (s * tam) / 1000;
}
/** Quebra o texto em linhas de até `larg` mm. */
export function quebrar(texto, larg, tam, fonte = "h") {
  const linhas = [];
  for (const paragrafo of limpar(texto).split("\n")) {
    let l = "";
    for (const p of paragrafo.split(/\s+/)) { const t = l ? l + " " + p : p; if (l && larguraDo(t, tam, fonte) > larg) { linhas.push(l); l = p; } else l = t; }
    linhas.push(l);
  }
  return linhas;
}

export class Folha {
  constructor({ titulo = "", largura = 420, altura = 297, fundo = "#ffffff" } = {}) { Object.assign(this, { titulo, largura, altura, fundo }); this.ops = []; }
  linha(x1, y1, x2, y2, o = {}) { this.ops.push({ k: "p", pts: [[x1, y1], [x2, y2]], cor: "#1b2a3a", esp: 0.2, ...o }); return this; }
  poli(pts, o = {}) { if (pts.length > 1) this.ops.push({ k: "p", pts, esp: 0.2, ...o }); return this; }
  ret(x, y, w, h, o = {}) { return o.raio ? (this.ops.push({ k: "r", x, y, w, h, esp: 0.2, ...o }), this) : this.poli([[x, y], [x + w, y], [x + w, y + h], [x, y + h]], { fechar: true, ...o }); }
  circ(x, y, r, o = {}) { this.ops.push({ k: "c", x, y, r, ry: o.ry ?? r, esp: 0.2, ...o }); return this; }
  texto(x, y, s, o = {}) { const t = limpar(s); if (t) this.ops.push({ k: "t", x, y, s: t, tam: 3, fonte: "h", cor: "#1b2a3a", alinha: "e", gira: 0, ...o }); return this; }
  /** Um parágrafo; devolve o y depois dele. */
  paragrafo(x, y, larg, s, o = {}) { const tam = o.tam || 3, e = o.entre || tam * 1.36; for (const l of quebrar(s, larg, tam, o.fonte || "h")) { this.texto(x, y, l, o); y += e; } return y; }
  /** `bytes`: um JPEG (Uint8Array), com o tamanho dele em pixels. Com transparência: `alfa` (um byte por ponto, vai no PDF) e `png` (o endereço, vai na tela). `op`: 0 a 1. */
  imagem(x, y, w, h, bytes, pw, ph, o = {}) { this.ops.push({ k: "i", x, y, w, h, bytes, pw, ph, ...o }); return this; }
  recortar(x, y, w, h) { this.ops.push({ k: "(", x, y, w, h }); return this; }
  soltar() { this.ops.push({ k: ")" }); return this; }
}

/* ---------------------------------------------------------------- SVG */
const n2 = (v) => (Math.round(v * 1000) / 1000).toString();
const esc = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const b64 = (bytes) => { let s = ""; for (let i = 0; i < bytes.length; i += 8192) s += String.fromCharCode(...bytes.subarray(i, i + 8192)); return btoa(s); };
export function svgDe(f) {
  let rec = 0;
  const id = "f" + Math.random().toString(36).slice(2, 8), out = [`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${f.largura} ${f.altura}" role="img" aria-label="${esc(limpar(f.titulo))}"><rect width="${f.largura}" height="${f.altura}" fill="${f.fundo}"/>`];
  const est = (o) => `fill="${o.fundo || "none"}"${o.op != null ? ` opacity="${o.op}"` : ""}` + (o.cor ? ` stroke="${o.cor}" stroke-width="${n2(o.esp)}"${o.redonda ? ' stroke-linecap="round" stroke-linejoin="round"' : ' stroke-linejoin="round"'}${o.traco ? ` stroke-dasharray="${o.traco.join(" ")}"` : ""}` : "");
  for (const o of f.ops) {
    if (o.k === "p") out.push(`<path d="M${o.pts.map((p) => n2(p[0]) + " " + n2(p[1])).join("L")}${o.fechar ? "Z" : ""}" ${est(o)}/>`);
    else if (o.k === "r") out.push(`<rect x="${n2(o.x)}" y="${n2(o.y)}" width="${n2(o.w)}" height="${n2(o.h)}" rx="${o.raio}" ${est(o)}/>`);
    else if (o.k === "c") out.push(`<ellipse cx="${n2(o.x)}" cy="${n2(o.y)}" rx="${n2(o.r)}" ry="${n2(o.ry)}" ${est(o)}/>`);
    else if (o.k === "t") out.push(`<text x="${n2(o.x)}" y="${n2(o.y)}" font-family='${FONTES[o.fonte][1]}' font-weight="${FONTES[o.fonte][2]}" font-size="${n2(o.tam)}" fill="${o.cor}" text-anchor="${{ e: "start", m: "middle", d: "end" }[o.alinha]}"${o.gira ? ` transform="rotate(${n2(o.gira)} ${n2(o.x)} ${n2(o.y)})"` : ""}>${esc(o.s)}</text>`);
    else if (o.k === "i") out.push(`<image x="${n2(o.x)}" y="${n2(o.y)}" width="${n2(o.w)}" height="${n2(o.h)}" preserveAspectRatio="none"${o.op != null ? ` opacity="${o.op}"` : ""} href="${o.png || `data:image/jpeg;base64,${b64(o.bytes)}`}"/>`);
    else if (o.k === "(") out.push(`<clipPath id="${id}${++rec}"><rect x="${n2(o.x)}" y="${n2(o.y)}" width="${n2(o.w)}" height="${n2(o.h)}"/></clipPath><g clip-path="url(#${id}${rec})">`);
    else out.push("</g>");
  }
  return out.join("") + "</svg>";
}

/* ---------------------------------------------------------------- PDF */
const PT = 72 / 25.4, WIN = { "–": 0x96, "—": 0x97, "•": 0x95, "“": 0x93, "”": 0x94, "‘": 0x91, "’": 0x92, "…": 0x85 };
const n3 = (v) => { const s = (Math.round(v * 1000) / 1000).toString(); return s.includes("e") ? "0" : s; };
const rgb = (c) => { const h = c.length === 4 ? c.slice(1).replace(/./g, "$&$&") : c.slice(1); return [0, 2, 4].map((i) => n3(parseInt(h.slice(i, i + 2), 16) / 255)).join(" "); };
const cadeia = (s) => "(" + [...s].map((c) => { const k = WIN[c] ?? c.charCodeAt(0); return k === 40 || k === 41 || k === 92 ? "\\" + String.fromCharCode(k) : k < 127 ? String.fromCharCode(k) : "\\" + k.toString(8).padStart(3, "0"); }).join("") + ")";
const latin = (s) => { const u = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) u[i] = s.charCodeAt(i) & 255; return u; };
async function comprimir(u) {
  if (typeof CompressionStream === "undefined") return null;
  const r = new Blob([u]).stream().pipeThrough(new CompressionStream("deflate"));
  return new Uint8Array(await new Response(r).arrayBuffer());
}
/** Uma elipse em quatro curvas de Bézier. */
function elipse(x, y, rx, ry) {
  const k = 0.5523, a = (px, py) => `${n3(px)} ${n3(py)}`;
  return `${a(x + rx, y)} m ${a(x + rx, y + k * ry)} ${a(x + k * rx, y + ry)} ${a(x, y + ry)} c ${a(x - k * rx, y + ry)} ${a(x - rx, y + k * ry)} ${a(x - rx, y)} c ${a(x - rx, y - k * ry)} ${a(x - k * rx, y - ry)} ${a(x, y - ry)} c ${a(x + k * rx, y - ry)} ${a(x + rx, y - k * ry)} ${a(x + rx, y)} c h`;
}
function conteudo(f, imagens, opacidades) {
  const c = [], Y = (v) => f.altura - v;
  let ult = "";
  // tudo em mm: a matriz da página leva para pontos
  c.push(`${n3(PT)} 0 0 ${n3(PT)} 0 0 cm 1 j`);
  if (f.fundo && f.fundo !== "#ffffff") c.push(`${rgb(f.fundo)} rg 0 0 ${f.largura} ${f.altura} re f`);
  const pintar = (o) => (o.fundo && o.cor ? (o.fechar || o.k !== "p" ? "b" : "B") : o.fundo ? "f" : o.fechar || o.k !== "p" ? "s" : "S");
  for (const o of f.ops) {
    if (o.k === "(") { c.push(`q ${n3(o.x)} ${n3(Y(o.y + o.h))} ${n3(o.w)} ${n3(o.h)} re W n`); ult = ""; continue; }
    if (o.k === ")") { c.push("Q"); ult = ""; continue; }
    if (o.k === "i") { imagens.push(o); if (o.op != null) opacidades.add(o.op); c.push(`q ${o.op != null ? `/G${Math.round(o.op * 100)} gs ` : ""}${n3(o.w)} 0 0 ${n3(o.h)} ${n3(o.x)} ${n3(Y(o.y + o.h))} cm /I${imagens.length} Do Q`); continue; }
    if (o.k === "t") {
      const w = larguraDo(o.s, o.tam, o.fonte), dx = o.alinha === "m" ? -w / 2 : o.alinha === "d" ? -w : 0, a = (-(o.gira || 0) * Math.PI) / 180, co = Math.cos(a), si = Math.sin(a);
      c.push(`BT ${rgb(o.cor)} rg /${o.fonte.toUpperCase()} ${n3(o.tam)} Tf ${n3(co)} ${n3(si)} ${n3(-si)} ${n3(co)} ${n3(o.x + dx * co)} ${n3(Y(o.y) + dx * si)} Tm ${cadeia(o.s)} Tj ET`); ult = ""; continue;
    }
    if (!o.cor && !o.fundo) continue;
    if (o.op != null) { opacidades.add(o.op); c.push(`q /G${Math.round(o.op * 100)} gs`); ult = ""; }
    const est = (o.fundo ? `${rgb(o.fundo)} rg ` : "") + (o.cor ? `${rgb(o.cor)} RG ${n3(o.esp)} w ${o.redonda ? 1 : 0} J [${o.traco ? o.traco.map(n3).join(" ") : ""}] 0 d ` : "");
    if (est !== ult) { c.push(est); ult = est; }
    if (o.k === "p") c.push(o.pts.map((p, i) => `${n3(p[0])} ${n3(Y(p[1]))} ${i ? "l" : "m"}`).join(" ") + " " + pintar(o));
    else if (o.k === "c") c.push(elipse(o.x, Y(o.y), o.r, o.ry) + " " + pintar(o));
    else { const r = Math.min(o.raio, o.w / 2, o.h / 2), k = r * 0.4477, x0 = o.x, x1 = o.x + o.w, y1 = Y(o.y), y0 = Y(o.y + o.h), a = (...v) => v.map(n3).join(" "); c.push(`${a(x0 + r, y0)} m ${a(x1 - r, y0)} l ${a(x1 - k, y0, x1, y0 + k, x1, y0 + r)} c ${a(x1, y1 - r)} l ${a(x1, y1 - k, x1 - k, y1, x1 - r, y1)} c ${a(x0 + r, y1)} l ${a(x0 + k, y1, x0, y1 - k, x0, y1 - r)} c ${a(x0, y0 + r)} l ${a(x0, y0 + k, x0 + k, y0, x0 + r, y0)} c h ${pintar(o)}`); }
    if (o.op != null) { c.push("Q"); ult = ""; }
  }
  return c.join("\n");
}
/** O PDF das folhas (Uint8Array). `info`: { titulo, autor, assunto, data (Date) }. `aoAndar(0..1)`. */
export async function pdfDe(folhas, info = {}, aoAndar) {
  const partes = [], pos = [];
  let tam = 0;
  const por = (u) => { const b = typeof u === "string" ? latin(u) : u; partes.push(b); tam += b.length; };
  const abrir = (n) => { pos[n] = tam; por(`${n} 0 obj\n`); };
  por("%PDF-1.4\n%\xe2\xe3\xcf\xd3\n");
  let prox = 7; // 1 catálogo, 2 páginas, 3 a 5 fontes, 6 dados
  const paginas = [];
  for (let i = 0; i < folhas.length; i++) {
    const f = folhas[i], imagens = [], opacidades = new Set(), texto = latin(conteudo(f, imagens, opacidades)), menor = await comprimir(texto), corpo = menor || texto;
    const nC = prox++, nP = prox++, nI = imagens.map(() => prox++), nA = imagens.map((im) => (im.alfa ? prox++ : 0));
    abrir(nC); por(`<< /Length ${corpo.length}${menor ? " /Filter /FlateDecode" : ""} >>\nstream\n`); por(corpo); por("\nendstream\nendobj\n");
    for (let k = 0; k < imagens.length; k++) if (nA[k]) { const im = imagens[k], z = await comprimir(im.alfa), u = z || im.alfa; abrir(nA[k]); por(`<< /Type /XObject /Subtype /Image /Width ${im.pw} /Height ${im.ph} /ColorSpace /DeviceGray /BitsPerComponent 8${z ? " /Filter /FlateDecode" : ""} /Length ${u.length} >>\nstream\n`); por(u); por("\nendstream\nendobj\n"); }
    imagens.forEach((im, k) => { abrir(nI[k]); por(`<< /Type /XObject /Subtype /Image /Width ${im.pw} /Height ${im.ph} /ColorSpace /DeviceRGB /BitsPerComponent 8${nA[k] ? ` /SMask ${nA[k]} 0 R` : ""} /Filter /DCTDecode /Length ${im.bytes.length} >>\nstream\n`); por(im.bytes); por("\nendstream\nendobj\n"); });
    abrir(nP);
    por(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${n3(f.largura * PT)} ${n3(f.altura * PT)}] /Contents ${nC} 0 R /Resources << /Font << /H 3 0 R /B 4 0 R /T 5 0 R >>${nI.length ? ` /XObject << ${nI.map((n, k) => `/I${k + 1} ${n} 0 R`).join(" ")} >>` : ""}${opacidades.size ? ` /ExtGState << ${[...opacidades].map((o) => `/G${Math.round(o * 100)} << /ca ${o} /CA ${o} >>`).join(" ")} >>` : ""} >> >>\nendobj\n`);
    paginas.push(nP);
    if (aoAndar) aoAndar((i + 1) / folhas.length);
  }
  abrir(1); por("<< /Type /Catalog /Pages 2 0 R /ViewerPreferences << /PrintScaling /None >> >>\nendobj\n");
  abrir(2); por(`<< /Type /Pages /Count ${paginas.length} /Kids [${paginas.map((n) => n + " 0 R").join(" ")}] >>\nendobj\n`);
  ["h", "b", "t"].forEach((k, i) => { abrir(3 + i); por(`<< /Type /Font /Subtype /Type1 /BaseFont /${FONTES[k][0]} /Encoding /WinAnsiEncoding >>\nendobj\n`); });
  const d = info.data || new Date(), z = (v) => String(v).padStart(2, "0");
  abrir(6); por(`<< /Title ${cadeia(limpar(info.titulo || ""))} /Author ${cadeia(limpar(info.autor || "Lazer & Sport"))} /Subject ${cadeia(limpar(info.assunto || ""))} /Producer (Arquiteto 3D) /CreationDate (D:${d.getFullYear()}${z(d.getMonth() + 1)}${z(d.getDate())}${z(d.getHours())}${z(d.getMinutes())}${z(d.getSeconds())}) >>\nendobj\n`);
  const xref = tam;
  por(`xref\n0 ${prox}\n0000000000 65535 f \n` + Array.from({ length: prox - 1 }, (_, i) => String(pos[i + 1]).padStart(10, "0") + " 00000 n \n").join("") + `trailer\n<< /Size ${prox} /Root 1 0 R /Info 6 0 R >>\nstartxref\n${xref}\n%%EOF\n`);
  const tudo = new Uint8Array(tam);
  let p = 0;
  for (const b of partes) { tudo.set(b, p); p += b.length; }
  return tudo;
}
