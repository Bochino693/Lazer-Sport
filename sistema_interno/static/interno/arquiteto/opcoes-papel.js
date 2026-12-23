/* ======================================================================
   AS OPÇÕES EM PAPEL: as ideias guardadas para o cliente, em A3 deitado,
   para imprimir ou mandar no WhatsApp.

     itensDe(doc, catalogo)            o que tem na planta, com os ids
     resumoDe(doc, catalogo, linha)    o que o cliente lê (vai para o servidor)
     folhasDoDeck({ titulo, projeto, opcoes, logo, catalogo }) -> [Folha]
        a capa, uma folha por opção e, com duas ou mais, a comparação

   `opcoes`: [{ n, nome, resumo, doc, fotos: { chega, alto, fundo } }], cada
   foto { bytes, w, h }. Sem DOM: roda no node (tests_js/arquiteto.mjs).
   ====================================================================== */
import { Folha, larguraDo, quebrar } from "./papel.js";
import { conferir, prepararSala, corpoDe, cantos, itemDe, nomeDe, metros, m2, APOIO } from "./motor.js";
import { BLOCOS } from "./blocos.js";
import { TEMAS } from "./casa.js";
import { LINHAS } from "./repertorio.js";
import { brincadeiras } from "./pensar.js";

const L = 420, A = 297, X0 = 14, X1 = L - 14, PE = 279;
const COR = { preto: "#14110f", tinta: "#1b1b1f", cinza: "#4b4f57", linha: "#d9d5cf", papel: "#f6f2ec", branco: "#ffffff", laranja: "#ffb13d", verde: "#0b7a75" };
/** A cor de cada opção, a mesma na folha dela, na capa e na comparação. */
export const CORES_DAS_OPCOES = ["#e01b22", "#0b7a75", "#d96a00", "#6a3fc9", "#1565b8", "#b8246f"];
const AVISO = "Projeto meramente ilustrativo, sujeito a alterações conforme necessidade de ajuste ou disponibilidade de materiais no mercado.";
const corDa = (o) => CORES_DAS_OPCOES[(o.n - 1) % CORES_DAS_OPCOES.length], maiuscula = (t) => (t ? t[0].toUpperCase() + t.slice(1) : ""), junta = (l) => (l.length > 1 ? l.slice(0, -1).join(", ") + " e " + l.at(-1) : l[0] || "");
const VEZES = ["", "Uma ideia", "Duas ideias", "Três ideias", "Quatro ideias", "Cinco ideias", "Seis ideias"];
export const tituloPadrao = (n) => (n === 1 ? "O seu espaço" : `${VEZES[n] || n + " ideias"} para o seu espaço`);

/* ================================================== o que tem */
const ENFEITE = 2; // m²: área menor que isto é um elemento solto (uma palmeira), não um brinquedo sob medida. O mesmo número em regras.py
const grupoDe = (o, catalogo) => (o.tipo === "area" && o.w * o.d < ENFEITE ? "apoio" : o.tipo === "area" || (o.tipo === "item" && (itemDe(o.ref, catalogo) || {}).tipo === "grande") ? "brinquedo" : o.tipo === "item" ? "maquina" : o.tipo === "apoio" && ["fazdeconta", "pequenos"].includes((APOIO[o.apoio] || {}).grupo) ? "fazdeconta" : "apoio");
const ORDEM = ["brinquedo", "maquina", "fazdeconta", "apoio"];
/** O que tem na planta, do maior para o menor em cada grupo, juntando os iguais: [{ nome, medida, grupo, qtd, ids }]. */
export function itensDe(doc, catalogo) {
  const mapa = new Map();
  for (const o of doc.objetos) {
    if (o.tipo === "peca") continue; // as peças soltas são detalhe de montagem, não coisa que o cliente escolhe
    const nome = nomeDe(o, catalogo), medida = `${metros(o.w)} × ${metros(o.d)} m${o.h ? ` · ${metros(o.h)} m de altura` : ""}`, k = nome + "|" + medida, q = mapa.get(k) || { nome, medida, grupo: grupoDe(o, catalogo), qtd: 0, ids: [], chao: o.w * o.d }; q.qtd++; q.ids.push(o.id); mapa.set(k, q);
  }
  return [...mapa.values()].sort((a, b) => ORDEM.indexOf(a.grupo) - ORDEM.indexOf(b.grupo) || b.chao - a.chao || a.nome.localeCompare(b.nome, "pt-BR"));
}
/** O que o cliente lê da opção. O servidor confere tudo e faz a conta das medidas dele (regras.limpar_resumo_da_opcao). */
export function resumoDe(doc, catalogo, linha = "") {
  const c = (TEMAS[doc.tema] || TEMAS.selva).casa;
  return { linha, brinca: brincadeiras(doc.objetos, catalogo), itens: itensDe(doc, catalogo).map(({ nome, medida, grupo, qtd }) => ({ nome, medida, grupo, qtd })), cores: [c.coluna, ...c.pisos.slice(0, 2), c.toboga], uso: Math.round(conferir(doc, catalogo).numeros.ocupacao) };
}

/* ================================================== peças da folha */
/** O maior tamanho em que o texto cabe em `larg`; no menor, corta com reticências. */
function caber(t, larg, max, min, fonte = "b") { let tam = max; while (tam > min && larguraDo(t, tam, fonte) > larg) tam -= 0.25; let s = t; while (s.length > 2 && larguraDo(s, tam, fonte) > larg) s = s.replace(/[\s,.…]*\S?…?$/, "") + "…"; return { t: s, tam }; }
const escreve = (f, x, y, t, larg, max, min, o = {}) => { const c = caber(t, larg, max, min, o.fonte || "b"); f.texto(x, y, c.t, { fonte: "b", cor: COR.tinta, ...o, tam: c.tam }); return c.tam; };
/** Um parágrafo em até `n` linhas; o que passa vira reticências. Devolve o y depois dele. */
function bloco(f, x, y, larg, t, n, o) { const l = quebrar(t, larg, o.tam, o.fonte || "h"), v = l.slice(0, n); if (l.length > n) v[n - 1] = caber(v[n - 1] + " …", larg, o.tam, o.tam, o.fonte || "h").t.replace(/ ?…$/, "…"); for (const s of v) { f.texto(x, y, s, o); y += o.tam * 1.32; } return y; }
/** Uma lista de nomes em até `n` linhas; o que não couber vira "e mais 4", nunca um nome pela metade. */
function listar(antes, nomes, larg, n, tam) { for (let k = nomes.length; k > 0; k--) { const l = quebrar(antes + (k < nomes.length ? `${nomes.slice(0, k).join(", ")} e mais ${nomes.length - k}` : junta(nomes)) + ".", larg, tam, "h"); if (l.length <= n && l.every((t) => larguraDo(t, tam, "h") <= larg)) return l; } return [caber(antes + nomes[0], larg, tam, tam, "h").t]; }
/** A foto enchendo o quadro, sem esticar. */
function cobrir(f, foto, x, y, w, h) {
  if (!foto) { f.ret(x, y, w, h, { fundo: COR.papel }); f.texto(x + w / 2, y + h / 2, "Sem foto", { tam: 6, fonte: "b", alinha: "m", cor: COR.cinza }); return; }
  const k = Math.max(w / foto.w, h / foto.h), iw = foto.w * k, ih = foto.h * k; f.recortar(x, y, w, h); f.imagem(x + (w - iw) / 2, y + (h - ih) / 2, iw, ih, foto.bytes, foto.w, foto.h); f.soltar();
}
function selo(f, x, y, lado, o) { f.ret(x, y, lado, lado, { raio: lado * 0.24, fundo: corDa(o) }); f.texto(x + lado / 2, y + lado * 0.74, String(o.n), { tam: lado * 0.7, fonte: "b", alinha: "m", cor: COR.branco }); }
function poeLogo(f, logo, x, y, w) { const h = (w * logo.h) / logo.w; f.imagem(x, y, w, h, logo.bytes, logo.w, logo.h, { alfa: logo.alfa, png: logo.png }); return h; }
function rodape(f, i, de) { f.ret(0, PE, L, A - PE, { fundo: COR.preto }); f.texto(X0, PE + 7.8, "www.lazersport.com.br", { tam: 6.4, fonte: "b", cor: COR.branco }); f.texto(X0, PE + 14, AVISO, { tam: 3.9, fonte: "b", cor: "#d8d2ca" }); f.texto(X1, PE + 11, `${i} de ${de}`, { tam: 6.4, fonte: "b", alinha: "d", cor: COR.branco }); return f; }
const salaDe = (r) => `${metros(r.largura)} × ${metros(r.comprimento)} m · ${m2(r.area)} m² · pé-direito ${metros(r.pe)} m`;

/* ================================================== a planta com as medidas */
const REDONDOS = new Set(["nave", "capsula", "cupula", "vulcao", "carrossel", "tambor", "chafariz", "bolao", "sombra", "petala", "doce", "casulos", "teia", "redonda", "toboga"]);
/** A planta no quadro, com a largura e o comprimento da sala escritos fora dela e o número de cada brinquedo em cima dele. */
function planta(f, doc, catalogo, itens, q, cor) {
  const s = prepararSala(doc.espaco), larg = s.x1 - s.x0, comp = s.z1 - s.z0, cota = 11, k = Math.min((q.w - cota) / larg, (q.h - cota) / comp), ox = q.x + cota + (q.w - cota - larg * k) / 2, oy = q.y + cota + (q.h - cota - comp * k) / 2, P = ([x, z]) => [ox + (x - s.x0) * k, oy + (z - s.z0) * k], tema = TEMAS[doc.tema] || TEMAS.selva;
  f.poli(s.contorno.map(P), { fechar: true, fundo: "#fbf5ec" });
  for (const [i, o] of doc.objetos.entries()) {
    if (o.tipo === "peca" && o.h < 0.1) continue; const pts = cantos(corpoDe(o)).map(P);
    f.poli(pts, { fechar: true, esp: 0.3, ...(o.tipo === "area" ? { fundo: o.cor || tema.casa.pisos[i % 3], cor: COR.tinta } : o.tipo === "item" ? { fundo: "#bfe3df", cor: COR.verde } : { fundo: "#e9e4dc", cor: "#a49c92" }) });
    if (!(o.blocos && o.blocos.length && o.nx && o.nz)) continue; const a = ((o.r || 0) * Math.PI) / 180, c = Math.cos(a), sn = Math.sin(a), mx = o.w / o.nx, mz = o.d / o.nz, em = (x, z) => P([o.x + x * c + z * sn, o.z - x * sn + z * c]);
    for (const b of o.blocos) { if (!BLOCOS[b.t] || b.t === "vao") continue; const w = b.w * mx, d = b.d * mz, x = -o.w / 2 + b.x * mx, z = -o.d / 2 + b.z * mz, fundo = /^#[0-9a-f]{6}$/i.test(b.cor || "") ? b.cor : BLOCOS[b.t].cor, e = 0.06; if (REDONDOS.has(b.t)) f.circ(...em(x + w / 2, z + d / 2), Math.min(w, d) * 0.46 * k, { fundo, cor: COR.branco, esp: 0.25 }); else f.poli([[x + e, z + e], [x + w - e, z + e], [x + w - e, z + d - e], [x + e, z + d - e]].map((p) => em(...p)), { fechar: true, fundo, cor: COR.branco, esp: 0.25 }); }
  }
  for (const [a, b] of s.muros) f.linha(...P(a), ...P(b), { cor: COR.tinta, esp: 1.3 });
  for (const { q: p } of s.obstaculos) f.poli(cantos(p).map(P), { fechar: true, fundo: COR.cinza });
  for (const p of s.portas) f.linha(...P(p.de), ...P(p.ate), { cor: COR.laranja, esp: 2 });
  // o número de cada brinquedo, o mesmo da lista
  const brinquedos = itens.filter((i) => i.grupo === "brinquedo"); for (const [i, it] of brinquedos.entries()) for (const id of it.ids) { const o = doc.objetos.find((x) => x.id === id), [x, y] = P([o.x, o.z]), r = Math.max(2.4, Math.min(4.2, Math.min(o.w, o.d) * k * 0.4)); f.circ(x, y, r, { fundo: cor, cor: COR.branco, esp: 0.5 }); f.texto(x, y + r * 0.42, String(i + 1), { tam: r * 1.2, fonte: "b", alinha: "m", cor: COR.branco }); }
  // as medidas da sala
  const a = P([s.x0, s.z0]), b = P([s.x1, s.z1]), risco = (x1, y1, x2, y2) => { f.linha(x1, y1, x2, y2, { cor: COR.tinta, esp: 0.45 }); for (const [x, y] of [[x1, y1], [x2, y2]]) f.linha(x - 1.3, y + 1.3, x + 1.3, y - 1.3, { cor: COR.tinta, esp: 0.7 }); }, tl = metros(larg) + " m", tc = metros(comp) + " m", vao = 4, wl = larguraDo(tl, 6, "b") + 3, wc = larguraDo(tc, 6, "b") + 3;
  risco(a[0], a[1] - vao, b[0], a[1] - vao); f.ret((a[0] + b[0] - wl) / 2, a[1] - vao - 3.4, wl, 6.8, { fundo: COR.branco }); f.texto((a[0] + b[0]) / 2, a[1] - vao + 2.1, tl, { tam: 6, fonte: "b", alinha: "m", cor: COR.tinta });
  risco(a[0] - vao, a[1], a[0] - vao, b[1]); f.ret(a[0] - vao - 3.4, (a[1] + b[1] - wc) / 2, 6.8, wc, { fundo: COR.branco }); f.texto(a[0] - vao + 2.1, (a[1] + b[1]) / 2, tc, { tam: 6, fonte: "b", alinha: "m", cor: COR.tinta, gira: -90 });
}

/* ================================================== as folhas */
/** Onde cada foto entra na capa, enchendo a largura toda. */
function mosaico(n, h) {
  const v = 2; if (n === 1) return [[0, 0, L, h]]; if (n === 2) return [0, 1].map((i) => [i * ((L + v) / 2), 0, (L - v) / 2, h]);
  if (n === 3) { const w = (h * 3) / 2, x = w + v, m = (h - v) / 2; return [[0, 0, w, h], [x, 0, L - x, m], [x, m + v, L - x, m]]; }
  const cols = Math.ceil(n / 2), w = (L - v * (cols - 1)) / cols, m = (h - v) / 2, baixo = n - cols, wb = (L - v * (baixo - 1)) / baixo; return Array.from({ length: n }, (_, i) => (i < cols ? [i * (w + v), 0, w, m] : [(i - cols) * (wb + v), m + v, wb, m]));
}
function capa({ titulo, projeto, opcoes, logo }, de) {
  const f = new Folha({ titulo, largura: L, altura: A }), h = 187; mosaico(opcoes.length, h).forEach((q, i) => { cobrir(f, opcoes[i].fotos.chega, ...q); if (opcoes.length > 1) selo(f, q[0] + 7, q[1] + 7, i || opcoes.length !== 3 ? 17 : 24, opcoes[i]); });
  f.ret(0, h, L, A - h, { fundo: COR.preto }); opcoes.forEach((o, i) => f.ret((L / opcoes.length) * i, h, L / opcoes.length, 3, { fundo: corDa(o) }));
  // o título em até duas linhas parecidas, no maior tamanho que couber; a medida logo abaixo
  const larg = 262, p = titulo.split(/\s+/), quebras = p.map((_, i) => [p.slice(0, i).join(" "), p.slice(i).join(" ")].filter(Boolean)), maior = (l) => Math.max(...l.map((t) => larguraDo(t, 1, "b"))), l = quebras.reduce((a, b) => (maior(b) < maior(a) ? b : a)), so = larguraDo(titulo, 26, "b") <= larg ? [titulo] : l, tam = Math.min(so.length > 1 ? 27 : 34, larg / maior(so)), alto = tam * (0.76 + (so.length - 1) * 1.08), bloco = alto + 19 + (projeto ? 9 : 0);
  let y = h + 3 + (92 - bloco) / 2 + tam * 0.76; for (const t of so) { f.texto(X0, y, t, { tam, fonte: "b", cor: COR.branco }); y += tam * 1.08; } y += 17 - tam * 1.08;
  escreve(f, X0, y, salaDe(opcoes[0].resumo), larg, 9, 5, { cor: COR.laranja }); if (projeto) escreve(f, X0, y + 10, projeto, larg, 6.6, 4.4, { cor: "#d8d2ca" });
  const w = 92, lh = (w * logo.h) / logo.w; f.ret(X1 - w - 16, h + 14, w + 16, lh + 10, { raio: 7, fundo: COR.branco }); poeLogo(f, logo, X1 - w - 8, h + 19, w); f.texto(X1 - (w + 16) / 2, h + 14 + lh + 21, "www.lazersport.com.br", { tam: 7.4, fonte: "b", alinha: "m", cor: COR.branco });
  f.texto(X0, A - 5.5, AVISO, { tam: 3.9, fonte: "b", cor: "#bdb6ad" }); void de; return f;
}
function folhaDaOpcao(o, { logo, catalogo }, i, de) {
  const f = new Folha({ titulo: `Opção ${o.n}: ${o.nome}`, largura: L, altura: A }), r = o.resumo, cor = corDa(o), itens = itensDe(o.doc, catalogo), W = 222, H = W / 1.5, w2 = (W - 3) / 2, rx = X0 + W + 12, rw = X1 - rx;
  selo(f, X0, 12, 30, o); escreve(f, 51, 28.5, o.nome, 288, 21, 11); escreve(f, 51, 40, [(LINHAS[r.linha] || {}).nome, r.tema, salaDe(r)].filter(Boolean).join(" · "), 288, 7.6, 5, { cor }); poeLogo(f, logo, X1 - 50, 9, 50);
  cobrir(f, o.fotos.chega, X0, 50, W, H); cobrir(f, o.fotos.alto, X0, 53 + H, w2, w2 / 1.5); cobrir(f, o.fotos.fundo, X0 + w2 + 3, 53 + H, w2, w2 / 1.5); // todas 3:2, inteiras
  // os números, grandes
  // os números; o que é zero não vira quadro
  const quadros = [r.brinquedos && [m2(r.brincar) + " m²", "de brinquedos"], r.brinquedos && [String(r.brinquedos), r.brinquedos === 1 ? "brinquedo sob medida" : "brinquedos sob medida"], r.maquinas && [String(r.maquinas), r.maquinas === 1 ? "máquina" : "máquinas"], !(r.brinquedos && r.maquinas) && [r.uso + "%", "do espaço em uso"]].filter(Boolean), cx = (rw - 3 * (quadros.length - 1)) / quadros.length; quadros.forEach(([n, t], q) => { const x = rx + q * (cx + 3); f.ret(x, 50, cx, 22, { raio: 4, fundo: COR.papel }); escreve(f, x + cx / 2, 62, n, cx - 5, 11, 6, { alinha: "m", cor }); escreve(f, x + cx / 2, 68.6, t, cx - 4, 4.4, 3.4, { alinha: "m", cor: COR.cinza }); });
  // o que tem e o que dá para brincar vêm de baixo para cima: a planta fica com o que sobrar
  const brinquedos = itens.filter((q) => q.grupo === "brinquedo"), nomes = (g) => itens.filter((q) => q.grupo === g).map((q) => (q.qtd > 1 ? `${q.qtd} × ${q.nome}` : q.nome)), mostra = brinquedos.slice(0, brinquedos.length > 6 ? 5 : 6), resto = brinquedos.length - mostra.length, textos = [[r.maquinas === 1 ? "Máquina: " : `${r.maquinas} máquinas: `, nomes("maquina")], ["Faz de conta: ", nomes("fazdeconta")], ["Também: ", nomes("apoio")]].filter(([, l]) => l.length), brinca = (r.brinca || []).length ? listar("", r.brinca.map((t, k) => (k ? t : maiuscula(t))), rw, 2, 5) : [];
  const alinhadas = textos.map(([t, l], q) => listar(t, l, rw, q ? 1 : 3, 5)), altura = 13 + mostra.length * 9.4 + (resto ? 7 : 0) + alinhadas.reduce((s, l) => s + l.length * 6.6 + 1.8, 0) + (brinca.length ? 12 + brinca.length * 6.6 : 0), yl = 275 - altura;
  planta(f, o.doc, catalogo, itens, { x: rx, y: 77, w: rw, h: Math.max(56, yl - 81) }, cor);
  let y = yl + 7; f.texto(rx, y, "O que tem", { tam: 8, fonte: "b", cor: COR.tinta }); y += 10;
  mostra.forEach((q, k) => { f.circ(rx + 3.2, y - 1.8, 3.2, { fundo: cor }); f.texto(rx + 3.2, y - 0.3, String(k + 1), { tam: 4.4, fonte: "b", alinha: "m", cor: COR.branco }); const md = q.medida.replace(/ · (.+) de altura/, " · altura $1"), wm = larguraDo(md, 4.7, "b"); escreve(f, rx + 9, y, q.qtd > 1 ? `${q.qtd} × ${q.nome}` : q.nome, rw - wm - 12, 6.2, 4.4); f.texto(X1, y, md, { tam: 4.7, fonte: "b", alinha: "d", cor: COR.cinza }); f.linha(rx, y + 2.9, X1, y + 2.9, { cor: COR.linha, esp: 0.25 }); y += 9.4; });
  if (resto) { f.texto(rx + 9, y - 1, `e mais ${resto}`, { tam: 4.9, fonte: "b", cor: COR.cinza }); y += 7; }
  const linhas = (l) => { for (const t of l) { f.texto(rx, y, t, { tam: 5, fonte: "h", cor: COR.tinta }); y += 6.6; } }; for (const l of alinhadas) { linhas(l); y += 1.8; }
  if (brinca.length) { y += 4; f.texto(rx, y, "Dá para", { tam: 7, fonte: "b", cor }); y += 7.4; linhas(brinca); }
  return rodape(f, i, de);
}
function comparar({ opcoes, logo }, i, de) {
  const n = opcoes.length, f = new Folha({ titulo: `Compare as ${n} opções`, largura: L, altura: A }), x0 = 68, vao = n > 4 ? 5 : 9, w = (X1 - x0 - vao * (n - 1)) / n, fh = Math.min(w / 1.5, 74), px = (q) => x0 + q * (w + vao), peq = n > 4 ? 0.74 : n > 3 ? 0.86 : 1;
  f.ret(X0, 13, 3.6, 20, { fundo: COR.tinta }); f.texto(22, 29, n === 2 ? "Compare as duas" : `Compare as ${n} opções`, { tam: 21, fonte: "b", cor: COR.tinta }); poeLogo(f, logo, X1 - 50, 6, 50);
  opcoes.forEach((o, q) => { cobrir(f, o.fotos.chega, px(q), 43, w, fh); selo(f, px(q) + 4, 47, 15 * peq, o); escreve(f, px(q), 43 + fh + 10, o.nome, w, 9.4, 5.2, { cor: corDa(o) }); });
  let y = 43 + fh + 16; const linhas = [ // sem brinquedo ou sem máquina em nenhuma, a linha não sai
    opcoes.some((o) => o.resumo.brinquedos) && ["Brinquedos", 21, (o, x, yy) => { if (!o.resumo.brinquedos) return f.texto(x, yy + 11.6, "–", { tam: 9, fonte: "b", cor: COR.cinza }); const t = escreve(f, x, yy + 11.6, m2(o.resumo.brincar) + " m²", w * 0.6, 12 * peq, 6); escreve(f, x + larguraDo(m2(o.resumo.brincar) + " m²", t, "b") + 3, yy + 11.6, o.resumo.brinquedos === 1 ? "1 brinquedo" : `${o.resumo.brinquedos} brinquedos`, w * 0.36, 6.4 * peq, 4, { cor: COR.cinza }); }],
    opcoes.some((o) => o.resumo.maquinas) && ["Máquinas", 21, (o, x, yy) => escreve(f, x, yy + 11.6, String(o.resumo.maquinas || "–"), w, 12 * peq, 6)],
    ["Espaço em uso", 21, (o, x, yy) => { const t = `${o.resumo.uso}%`, wt = 24 * peq, b = w - wt - 2; escreve(f, x, yy + 11.6, t, wt, 9 * peq, 5); f.ret(x + wt, yy + 6.6, b, 5.4, { raio: 2.7, fundo: "#e8e2d9" }); f.ret(x + wt, yy + 6.6, Math.max(5.4, (b * Math.min(100, o.resumo.uso)) / 100), 5.4, { raio: 2.7, fundo: corDa(o) }); }],
    ["Estilo e cores", 24, (o, x, yy) => { escreve(f, x, yy + 8.4, [(LINHAS[o.resumo.linha] || {}).nome, o.resumo.tema].filter(Boolean).join(" · "), w, 6 * peq, 3.8); (o.resumo.cores || []).forEach((c, k) => f.ret(x + k * 9 * peq, yy + 11.4, 8 * peq, 6.4, { raio: 2, fundo: c, cor: "#c9c2b8", esp: 0.25 })); }],
    ["Dá para", PE - 6 - (y + 87), (o, x, yy, h) => bloco(f, x, yy + 7.6, w, maiuscula(junta(o.resumo.brinca || [])) + ".", Math.max(1, Math.floor((h - 4) / (5.3 * peq * 1.32))), { tam: 5.3 * peq, fonte: "h", cor: COR.tinta })],
  ].filter(Boolean);
  for (const [nome, h, faz] of linhas) { f.linha(X0, y, X1, y, { cor: COR.linha, esp: 0.35 }); f.texto(X0, y + 9, nome, { tam: 6, fonte: "b", cor: COR.cinza }); opcoes.forEach((o, q) => faz(o, px(q), y, h)); y += h; }
  return rodape(f, i, de);
}

export function folhasDoDeck(d) {
  if (!d.opcoes.length) throw new Error("não há opção guardada para pôr no papel");
  const op = { ...d, titulo: d.titulo || tituloPadrao(d.opcoes.length) }, de = 1 + d.opcoes.length + (d.opcoes.length > 1 ? 1 : 0); return [capa(op, de), ...d.opcoes.map((o, i) => folhaDaOpcao(o, op, i + 2, de)), ...(d.opcoes.length > 1 ? [comparar(op, de, de)] : [])];
}
