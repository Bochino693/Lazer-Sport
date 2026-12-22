/* ======================================================================
   AS FOLHAS DE ADESIVAGEM do projeto de execução: a lista que vai para a
   gráfica (arte, medida pronta, m² e quantidade) e o papel de cada parede;
   a elevação de cada parede vista de dentro, com a porta, a régua de altura
   e a posição de cada adesivo; o piso; e as faces dos brinquedos.

   O código (A1, A2...) é o da lista da gráfica: quem instala acha a figura
   impressa pelo mesmo número. As figuras são fotos opcionais (`ctx.fotos`,
   feitas por folhas-casa.js no navegador); sem elas sai o contorno. Só cálculo.
   ====================================================================== */
import { C, br, cabem, cadeia, cm, escalaPara, folha, larguraDo, notas, tabela } from "./prancha-base.js";
import { metros, nomeDe, prepararSala } from "./motor.js";
import { adesivagemDe, alturaDe, nomeDaArte, superficieDe } from "./adesivos.js";
import { FACES, contornoDe, medidaDaFace } from "./adesivos-lugar.js";
import { portasDa, roupaDa } from "./adesivos-telas.js";
import { MURAIS } from "./murais.js";
import { TEXTURAS } from "./texturas.js";

const FAIXA = 1.2, SOBRA = 0.02, SANGRIA = 0.05, TONS = ["#ffd9a8", "#c9e4ff", "#e4d3ff", "#ffd3e4", "#cdf0d8", "#fff0a8"], area = (v) => br(v) + " m²";
const daParede = (doc, i) => (((doc.ambiente || {}).paredes || [])[i] || {}).adesivos || [], doPiso = (doc) => ((doc.ambiente || {}).piso || {}).adesivos || [];
/** O papel de cada parede: { i, L, A, nome, m2, faixas }; a parede só pintada fica de fora. */
export function papeisDe(doc, sala = prepararSala(doc.espaco)) {
  return sala.lados.map((l, i) => {
    if (l.tipo !== "parede") return null; const r = roupaDa(doc, i), nome = r.foto ? "Foto do projeto" : r.textura ? `Textura ${(TEXTURAS[r.textura] || {}).nome || r.textura}` : r.mural && MURAIS[r.mural] ? MURAIS[r.mural].nome : ""; if (!nome) return null;
    const vao = portasDa(sala, i).reduce((s, p) => s + p.w * p.h, 0); return { i, L: l.L, A: sala.pe, nome, m2: l.L * sala.pe - vao, faixas: Math.ceil((l.L + 2 * SANGRIA - SOBRA) / (FAIXA - SOBRA)) };
  }).filter(Boolean);
}
/** Há papel ou adesivo para uma folha? */
export const temAdesivagem = (doc, sala, catalogo) => papeisDe(doc, sala).length > 0 || adesivagemDe(doc, catalogo).length > 0;

/** A etiqueta com o código, no primeiro canto livre em volta do contorno. */
function etiqueta(f, t, c, postas, dentro) {
  const w = larguraDo(t, 3.1, "b") + 2.4, h = 4.6, mx = (c.x0 + c.x1) / 2, my = (c.y0 + c.y1) / 2, l = [[mx, c.y1 + h / 2 + 0.5], [mx, c.y0 - h / 2 - 0.5], [c.x1 + w / 2 + 0.5, my], [c.x0 - w / 2 - 0.5, my], [c.x1, c.y1], [c.x0, c.y0], [mx, my + h]], bate = ([x, y]) => x - w / 2 < dentro.x0 || x + w / 2 > dentro.x1 || y - h / 2 < dentro.y0 || y + h / 2 > dentro.y1 || postas.some((q) => Math.abs(q[0] - x) < (q[2] + w) / 2 + 0.3 && Math.abs(q[1] - y) < h + 0.3), [x, y] = l.find((p) => !bate(p)) || [mx, my];
  postas.push([x, y, w]); f.ret(x - w / 2, y - h / 2, w, h, { fundo: "#ffffff", cor: C.tinta, esp: 0.25, raio: 1.2 }); f.texto(x, y + 1.1, t, { tam: 3.1, fonte: "b", alinha: "m" });
}
/** Os adesivos de uma superfície no papel: o contorno (sem foto), a cruz no meio e o código. `em(x, v)` -> [mm, mm]. */
function marcar(f, lista, sup, em, codigo, comFoto, dentro, desce = null) {
  const cs = lista.map((a) => { const c = contornoDe(a, sup), p = c.pts.map((q) => em(...q)), xs = p.map((q) => q[0]), ys = p.map((q) => q[1]); return { a, p, x0: Math.min(...xs), x1: Math.max(...xs), y0: Math.min(...ys), y1: Math.max(...ys) }; }), postas = [];
  if (!comFoto) cs.forEach((c, i) => f.poli(c.p, { fechar: true, fundo: TONS[i % TONS.length], cor: C.tinta, esp: 0.2 }));
  if (desce !== null) for (const c of cs) { const m = em(c.a.x, c.a.y); for (const [cor, esp] of [["#ffffff", 0.5], [C.vermelho, 0.2]]) f.linha(m[0], m[1] + 2.4, m[0], desce, { cor, esp, traco: [1.2, 1.2] }); }
  for (const c of cs) { const m = em(c.a.x, sup.onde === "piso" ? -(c.a.z ?? 0) : c.a.y); for (const [k, e] of [["#ffffff", 0.9], ["#b3261e", 0.35]]) { const r = k === "#ffffff" ? 2.3 : 2; f.linha(m[0] - r, m[1], m[0] + r, m[1], { cor: k, esp: e }); f.linha(m[0], m[1] - r, m[0], m[1] + r, { cor: k, esp: e }); } }
  for (const c of cs) etiqueta(f, codigo(c.a), c, postas, dentro);
}
const COLUNAS = [{ t: "CÓD.", w: 14, b: 1 }, { t: "ADESIVO", w: 66 }, { t: "LARG. × ALT.", w: 34, a: "m" }, { t: "DA ESQUERDA", w: 27, a: "d", b: 1 }, { t: "DO PISO", w: 22, a: "d", b: 1 }, { t: "GIRO", w: 15, a: "d" }];
const linhaDo = (a, codigo, x, y) => [codigo(a), nomeDaArte(a), codigo.medida(a), cm(x), cm(y), a.giro ? `${Math.round(a.giro)}°` : "reto"];
/** A tabela em duas colunas; o que não cabe volta para a folha seguinte. */
const FOLGADA = { alt: 7.4, tam: 3.7 }, JUSTA = { alt: 5.6, tam: 3 };
function tabelas(f, y, cols, linhas, larg = 194, colunas = 2, o = JUSTA) { let r = linhas; for (let k = 0; k < colunas && r.length; k++) { const n = Math.max(1, cabem(cols, r, 279 - y, o)); tabela(f, 14 + k * larg, y, cols, r.slice(0, n), o); r = r.slice(n); } return r; }

function folhasDaParede(ctx, i, codigo) {
  const { sala, doc } = ctx, l = sala.lados[i], lista = [...daParede(doc, i)].sort((a, b) => a.x - b.x), foto = ctx.fotos["parede" + i], papel = papeisDe(doc, sala).find((p) => p.i === i), sup = superficieDe(doc, { parede: i }, ctx.catalogo, sala), esc = escalaPara(l.L, sala.pe, 361, 108), k = 1000 / esc, W = l.L * k, H = sala.pe * k, x0 = 216 - W / 2, chao = 52 + H, em = (x, v) => [x0 + x * k, chao - v * k];
  const f = folha(ctx, `Adesivagem · Parede ${i + 1}`, `A3 em escala 1:${esc} · cotas em centímetros · vista de dentro da sala · a cruz vermelha é o meio do adesivo`, { direita: [`${metros(l.L)} × ${metros(sala.pe)} m`, papel ? `Papel: ${papel.nome}` : "Parede pintada", lista.length ? `${lista.length} ${lista.length === 1 ? "adesivo" : "adesivos"}` : "Sem adesivos"] });
  if (foto) f.imagem(x0, chao - H, W, H, foto.bytes, foto.w, foto.h); else f.ret(x0, chao - H, W, H, { fundo: "#fbfaf6" });
  const portas = portasDa(sala, i); for (const p of portas) { const a = em(p.x, p.h); f.ret(a[0], a[1], p.w * k, p.h * k, { fundo: foto ? null : "#ffffff", cor: C.verde, esp: 0.5 }); const t = `${p.tipo === "saida" ? "Saída" : "Entrada"} ${cm(p.w)} × ${cm(p.h)}`, w = larguraDo(t, 3, "b") + 3; f.ret(a[0] + (p.w * k) / 2 - w / 2, chao - 7.4, w, 5, { fundo: "#ffffff", cor: C.verde, esp: 0.2, raio: 1 }); f.texto(a[0] + (p.w * k) / 2, chao - 3.9, t, { tam: 3, fonte: "b", alinha: "m", cor: C.verde }); }
  // o que vai ficar na frente: a silhueta tracejada de cada brinquedo encostado
  const frente = new Map(); for (const q of sup ? sup.escondidos : []) { if (!frente.has(q.id)) frente.set(q.id, []); frente.get(q.id).push(q); }
  for (const qs of frente.values()) { qs.sort((a, b) => a.x0 - b.x0); const pts = [em(qs[0].x0, 0)]; for (const q of qs) pts.push(em(q.x0, Math.min(sala.pe, q.y1)), em(q.x1, Math.min(sala.pe, q.y1))); pts.push(em(qs.at(-1).x1, 0)); for (const [cor, esp] of foto ? [["#ffffff", 0.8], [C.tinta, 0.35]] : [[C.cinza, 0.3]]) f.poli(pts, { cor, esp, traco: [1.8, 1.4] }); }
  f.ret(x0, chao - H, W, H, { cor: C.tinta, esp: 0.4 }); f.linha(x0 - 5, chao, x0 + W + 5, chao, { esp: 0.7 });
  for (let v = 1; v < sala.pe - 0.15; v++) for (const s of [0, 1]) { const [x, y] = em(s * l.L, v); f.linha(x, y, x + (s ? 3 : -3), y, { esp: 0.3 }); f.texto(x + (s ? 4 : -4), y + 1.1, `${v} m`, { tam: 3, alinha: s ? "e" : "d", cor: C.cinza }); }
  if (lista.length) marcar(f, lista, sup || { onde: "parede" }, em, codigo, !!foto, { x0: x0 + 0.5, x1: x0 + W - 0.5, y0: chao - H + 0.5, y1: chao - 0.5 }, chao);
  let y = chao + 8; const X = (v) => x0 + v * k, meios = lista.map((a) => a.x).reduce((l, v) => ((v - (l.at(-1) ?? -9)) * k > 5.5 ? [...l, v] : l), []);
  // a corrente dos meios: dela saem as linhas que sobem até cada adesivo
  if (meios.length) { for (const a of lista) f.linha(em(a.x, 0)[0], chao, em(a.x, 0)[0], y, { cor: C.vermelho, esp: 0.15 }); cadeia(f, "x", [0, ...meios, l.L], X, y, { tam: 3, cor: C.vermelho }); y += 7.5; }
  if (portas.length) { cadeia(f, "x", [0, ...portas.flatMap((p) => [p.x, p.x + p.w]), l.L].sort((a, b) => a - b).filter((v, n, t) => !n || v - t[n - 1] > 0.02), X, y, { tam: 3 }); y += 7.5; } cadeia(f, "x", [0, l.L], X, y, { tam: 3 }); cadeia(f, "z", [0, sala.pe], (v) => chao - H + v * k, x0 - 15, { tam: 3 });
  y += 8; if (frente.size) { f.linha(14, y, 24, y, { cor: C.tinta, esp: 0.35, traco: [1.8, 1.4] }); f.texto(27, y + 1.1, `Fica na frente desta parede: ${[...new Set([...frente.values()].map((q) => q[0].nome))].join(", ")}.`, { tam: 3, cor: C.cinza }); y += 5; }
  const saida = [f], linhas = lista.map((a) => linhaDo(a, codigo, a.x, a.y)); if (!lista.length) { notas(f, 14, y + 6, 180, "Papel desta parede", papelEmTexto(papel)); return saida; }
  const sobra = 279 - y - 10, uma = linhas.length * JUSTA.alt * 1.1 <= sobra; let resto = tabelas(f, y + 1, COLUNAS, linhas, 194, uma ? 1 : 2, linhas.length * FOLGADA.alt * 1.05 <= sobra * (uma ? 1 : 2) - (uma ? 0 : 12) ? FOLGADA : JUSTA); if (uma && !resto.length) notas(f, 214, y + 6, 188, "Como marcar", ["1. Nível a laser na altura “do piso”; trena a partir do canto esquerdo.", "2. Um risco leve de lápis em cruz: é o meio do adesivo.", "3. Papel primeiro, inteiro e seco. O adesivo entra um dia depois.", "4. Aplicar do meio para as beiras, com espátula de feltro.", ...(papel ? [`*${papel.nome}: ${papel.faixas} faixas de ${cm(FAIXA)} cm, ${area(papel.m2)}.`] : [])], { tam: 3.4 });
  while (resto.length) { const g = folha(ctx, `Adesivagem · Parede ${i + 1} (continuação)`, "Posição de cada adesivo · cotas em centímetros, até o meio do adesivo"); resto = tabelas(g, 44, COLUNAS, resto); saida.push(g); }
  return saida;
}
const papelEmTexto = (p) => (p ? [`*${p.nome}`, `${metros(p.L)} × ${metros(p.A)} m, ${area(p.m2)} sem as portas.`, `${p.faixas} faixas de ${cm(FAIXA)} cm de largura, com ${cm(SOBRA)} cm de sobreposição e ${cm(SANGRIA)} cm de sobra em cada beira (confirmar com a gráfica).`] : ["Só pintura."]);

function folhasDaGrafica(ctx, itens, codigos) {
  const { doc, sala } = ctx, papeis = papeisDe(doc, sala), figuras = itens.map((q) => ctx.fotos["arte" + codigos.get(q)]), comFigura = figuras.some(Boolean), alt = comFigura ? (itens.length > 19 ? 10.4 : 11.5) : itens.length < 28 ? 8 : 6.4, letra = itens.length < 28 || comFigura ? 3.5 : 3.1, total = (l) => l.reduce((s, q) => s + q.m2, 0), saida = [], nova = (n) => { const f = folha(ctx, `Adesivagem · lista para a gráfica${n ? " (continuação)" : ""}`, "Medida pronta, já com o contorno branco · cotas em centímetros · o código é o mesmo das elevações", { direita: [`${itens.reduce((s, q) => s + q.quantidade, 0)} adesivos · ${area(total(itens))}`, papeis.length ? `${papeis.length} ${papeis.length === 1 ? "parede" : "paredes"} de papel · ${area(total(papeis))}` : "Paredes só pintadas"] }); saida.push(f); return f; };
  const cols = [{ t: "CÓD.", w: 14, b: 1 }, ...(comFigura ? [{ t: "", w: 18 }] : []), { t: "ARTE", w: 56, b: 1 }, { t: "LARG. × ALT.", w: 34, a: "m" }, { t: "M² CADA", w: 20, a: "d" }, { t: "QTD.", w: 14, a: "d", b: 1 }, { t: "M²", w: 17, a: "d", b: 1 }, { t: "ONDE", w: comFigura ? 81 : 99 }], linha = (q) => [codigos.get(q), ...(comFigura ? [""] : []), q.nome, `${cm(q.w)} × ${cm(q.h)}`, br(q.w * q.h), q.quantidade, br(q.m2), q.onde.join(", ") + (q.piso ? " (vinil de piso)" : "")];
  let f = nova(0), k = 0; if (!itens.length) f.texto(14, 50, "Nenhum adesivo neste projeto.", { tam: 3.4, cor: C.cinza });
  while (k < itens.length) { if (k) f = nova(1); const ls = itens.slice(k).map(linha), n = Math.max(1, cabem(cols, ls, 236, { alt, tam: letra })); tabela(f, 14, 44, cols, ls.slice(0, n), { alt, tam: letra });
    for (let i = 0; i < n; i++) { const g = figuras[k + i]; if (!g) continue; const e = Math.min(15 / g.w, (alt - 1.4) / g.h); f.imagem(14 + 14 + 9 - (g.w * e) / 2, 44 + alt + 0.6 + i * alt + alt / 2 - (g.h * e) / 2, g.w * e, g.h * e, g.bytes, g.w, g.h); } k += n; }
  // à direita, na primeira folha: o papel e os materiais
  const g = saida[0]; let y = 50; g.texto(278, y, "Papel de parede", { tam: 5, fonte: "t" }); y += 3; if (papeis.length) y = tabela(g, 278, y, [{ t: "PAREDE", w: 17, b: 1 }, { t: "ARTE", w: 46 }, { t: "L × A (m)", w: 28, a: "m" }, { t: "M²", w: 17, a: "d", b: 1 }, { t: "FAIXAS", w: 20, a: "d" }], papeis.map((p) => [p.i + 1, p.nome, `${metros(p.L)} × ${metros(p.A)}`, br(p.m2), p.faixas]), { alt: 6, tam: 3 }); else { g.texto(278, y + 6, "Todas as paredes são só pintura.", { tam: 3.2, cor: C.cinza }); y += 8; }
  y = notas(g, 278, y + 11, 128, "Para a gráfica", [`Papel em faixas de ${cm(FAIXA)} cm, com ${cm(SOBRA)} cm de sobreposição e ${cm(SANGRIA)} cm de sobra em cada beira. A largura final é a da máquina da gráfica.`, "Adesivo de parede: vinil fosco com laminado lavável, recortado no contorno branco.", "Adesivo de piso: vinil próprio para piso, com laminado antiderrapante e laudo.", "Arte no tamanho final, 100 a 150 pontos por polegada.", "Material com laudo de fogo, conforme a exigência do imóvel."], { tam: 3.1 });
  notas(g, 278, y + 7, 128, "Antes de colar", ["Medir a parede pronta: a medida do local manda.", "Pintura curada, limpa e sem pó. Testar um pedaço por 24 horas.", "Não cobrir tomada, quadro, extintor, placa de saída nem luz de emergência."], { tam: 3.1 });
  return saida;
}
function folhaDoPiso(ctx, codigo, plantaDaSala) {
  const l = doPiso(ctx.doc); if (!l.length) return []; const { sala } = ctx, f = folha(ctx, "Adesivagem · Piso", "", { direita: [`${l.length} ${l.length === 1 ? "adesivo" : "adesivos"} de piso`] }), foto = null, { em, esc, k } = plantaDaSala(f, ctx, 26, 50, 246, 204), sup = superficieDe(ctx.doc, { piso: true }, ctx.catalogo, sala), a = em(sala.x0, sala.z0), b = em(sala.x1, sala.z1);
  f.texto(19, 35.2, `A3 em escala 1:${esc} · cotas em centímetros · visto de cima, com a frente embaixo · até o meio do adesivo`, { tam: 3.2, cor: C.cinza }); marcar(f, l, sup, (x, v) => em(x, -v), codigo, !!foto, { x0: a[0], x1: b[0], y0: a[1], y1: b[1] });
  cadeia(f, "x", [sala.x0, sala.x1], (v) => em(v, 0)[0], b[1] + 21, { tam: 3 }); cadeia(f, "z", [sala.z0, sala.z1], (v) => em(0, v)[1], a[0] - 13, { tam: 3 });
  const cols = [{ t: "CÓD.", w: 13, b: 1 }, { t: "ADESIVO", w: 35 }, { t: "LARG. × ALT.", w: 29, a: "m" }, { t: "DA ESQ.", w: 18, a: "d", b: 1 }, { t: "DO FUNDO", w: 21, a: "d", b: 1 }, { t: "GIRO", w: 14, a: "d" }], linhas = [...l].sort((p, q) => p.x - q.x).map((p) => linhaDo(p, codigo, p.x - sala.x0, (p.z ?? 0) - sala.z0)), n = Math.max(1, cabem(cols, linhas, 170, { alt: 6, tam: 3 })), y = tabela(f, 277, 46, cols, linhas.slice(0, n), { alt: 6, tam: 3 });
  notas(f, 277, y + 10, 129, "No piso", ["Só vinil próprio para piso, com laminado antiderrapante.", "Beiras seladas; trocar assim que levantar a ponta.", "Nunca na saída de emergência nem em cima da junta do piso."]); const saida = [f]; let r = linhas.slice(n); while (r.length) { const g = folha(ctx, "Adesivagem · Piso (continuação)", "Cotas em centímetros, até o meio do adesivo"); r = tabelas(g, 44, cols, r); saida.push(g); } return saida;
}
function folhasDosObjetos(ctx, codigo) {
  const faces = ctx.doc.objetos.flatMap((o) => Object.keys(FACES).map((face) => ({ o, face, l: (o.adesivos || []).filter((a) => (a.face || "frente") === face) })).filter((q) => q.l.length)), saida = []; let f = null, Y = 999;
  for (const { o, face, l } of faces) {
    // a face larga (a borda de um mar) usa a folha inteira; a alta (uma máquina) divide com a tabela
    const [L, A] = medidaDaFace(o, face), larga = L / A > 3.4, k = Math.min((larga ? 360 : 150) / L, 78 / A), w = L * k, h = A * k, cols = [{ t: "CÓD.", w: 14, b: 1 }, { t: "ADESIVO", w: 62 }, { t: "LARG. × ALT.", w: 34, a: "m" }, { t: "DA ESQUERDA", w: 27, a: "d", b: 1 }, { t: face === "topo" ? "DA BEIRA" : "DA BASE", w: 22, a: "d", b: 1 }, { t: "GIRO", w: 15, a: "d" }], ls = [...l].sort((a, b) => a.x - b.x).map((a) => linhaDo(a, codigo, a.x + L / 2, a.y)), quer = larga ? h + 30 + (ls.length + 1) * JUSTA.alt * 1.06 : Math.max(h + 26, 16 + (ls.length + 1) * JUSTA.alt * 1.06);
    if (!f || (Y + quer > 279 && Y > 60)) { f = folha(ctx, `Adesivagem · Brinquedos e máquinas${saida.length ? " (continuação)" : ""}`, "Cada face de frente, com a posição do meio do adesivo · cotas em centímetros"); saida.push(f); Y = 48; }
    const x0 = larga ? 30 + (366 - w) / 2 : 34 + (150 - w) / 2, chao = Y + 7 + h, sup = superficieDe(ctx.doc, { objeto: o.id, face }, ctx.catalogo, ctx.sala), foto = ctx.fotos[`face|${o.id}|${face}`], em = (x, v) => [x0 + w / 2 + x * k, chao - v * k];
    f.texto(14, Y, `${nomeDe(o, ctx.catalogo)} · ${FACES[face]}`, { tam: 5, fonte: "t" }); if (foto) f.imagem(x0, chao - h, w, h, foto.bytes, foto.w, foto.h); f.ret(x0, chao - h, w, h, { fundo: foto ? null : "#f3f1ea", cor: C.tinta, esp: 0.35 });
    marcar(f, l, sup, em, codigo, !!foto, { x0: x0 - 9, x1: x0 + w + 9, y0: chao - h, y1: chao + 6 }); cadeia(f, "x", [0, L], (v) => x0 + v * k, chao + 10, { tam: 3 }); cadeia(f, "z", [0, A], (v) => chao - h + v * k, x0 - 7, { tam: 3 });
    const y = larga ? tabelas2(f, 14, chao + 14, cols, ls) : tabelas2(f, 212, Y + 5, cols, ls); Y = Math.max(y, chao + 12) + 13;
  }
  return saida;
}
const tabelas2 = (f, x, y, cols, ls) => tabela(f, x, y, cols, ls.slice(0, Math.max(1, cabem(cols, ls, 279 - y, JUSTA))), JUSTA);
/** Todas as folhas de adesivagem. `plantaDaSala` vem de pranchas.js. */
export function folhasAdesivagem(ctx, { plantaDaSala }) {
  const { doc, sala } = ctx; if (!temAdesivagem(doc, sala, ctx.catalogo)) return []; const { itens, codigos, codigo } = codigosDe(doc, ctx.catalogo), papel = new Set(papeisDe(doc, sala).map((p) => p.i));
  return [...folhasDaGrafica(ctx, itens, codigos), ...sala.lados.flatMap((l, i) => (l.tipo !== "aberto" && (daParede(doc, i).length || papel.has(i)) ? folhasDaParede(ctx, i, codigo) : [])), ...folhaDoPiso(ctx, codigo, plantaDaSala), ...folhasDosObjetos(ctx, codigo)];
}
/** A lista da gráfica com os códigos: { itens, codigos: Map(item -> "A1"), codigo(adesivo) }. */
export function codigosDe(doc, catalogo) { const itens = adesivagemDe(doc, catalogo).filter((q) => q.arte !== "foto"), codigos = new Map(itens.map((q, i) => [q, "A" + (i + 1)])), deId = new Map(itens.flatMap((q) => q.ids.map((id) => [id, codigos.get(q)]))); const codigo = (a) => deId.get(a.id) || "?", item = new Map(itens.flatMap((q) => q.ids.map((id) => [id, q]))); codigo.medida = (a) => { const q = item.get(a.id); return q ? `${cm(q.w)} × ${cm(q.h)}` : `${cm(a.w)} × ${cm(alturaDe(a))}`; }; return { itens, codigos, codigo }; }
