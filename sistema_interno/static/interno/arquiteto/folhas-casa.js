/* ======================================================================
   AS FOLHAS NO FORMATO DA CASA: o que vai para o cliente quando ele pede
   um projeto. Fundo branco, a faixa vermelha e preta embaixo, o logo, o
   site e o aviso; o brinquedo em 3D de verdade no meio, e tudo escrito em
   letra grande e forte.

     folhasDaCasa(E, { alvo, folhas, titulo, sub, medidas }) -> [Folha]
       alvo: "sala" ou o id de um objeto
       folhas: ["frente3d", "lado3d", "elevacao", "planta", "nomes", "lista"]

   O 3D vem do estúdio (estudio.js); as cotas e os nomes são vetor por cima
   (papel.js), então o PDF fica nítido em qualquer tamanho de impressão.
   ====================================================================== */
import { Folha, larguraDo, quebrar } from "./papel.js";
import { criarEstudio } from "./estudio.js";
import { metros, prepararSala, nomeDe, APOIO } from "./motor.js";
import { pecasDaArea } from "./estruturas.js";
import { vidaDoModulo } from "./circuito.js";
import { vidaDaPeca } from "./historia.js";
import { alturasDasPecas } from "./execucao.js";

export const FOLHAS = { frente3d: "Perspectiva", lado3d: "Outro lado", elevacao: "Vista de frente", planta: "Planta com medidas", nomes: "Planta com nomes", lista: "O que tem" };
const COR = { preto: "#14110f", vermelho: "#e01b22", escuro: "#a5131a", tinta: "#1b1b1f", cinza: "#4b4f57", branco: "#ffffff" };
const L = 420, A = 297, AVISO = ["Projeto meramente ilustrativo, sujeito a alterações conforme necessidade de ajuste ou disponibilidade de materiais no mercado.", "Banner e background na imagem são meramente ilustrativos e não estão inclusos."];
const AREA = { x: 12, y: 40, w: 396, h: 188 }, m2 = (v) => metros(v) + " m", jpeg = (t, q = 0.92) => new Promise((ok, nao) => t.toBlob(async (b) => (b ? ok(new Uint8Array(await b.arrayBuffer())) : nao(new Error("a imagem não saiu"))), "image/jpeg", q));

/** O logo com a transparência, uma vez só. */
const logos = new Map();
export function carregarLogo(url) {
  if (!logos.has(url)) logos.set(url, new Promise((ok, nao) => { const i = new Image(); i.onload = async () => { const c = document.createElement("canvas"); c.width = i.naturalWidth; c.height = i.naturalHeight; const q = c.getContext("2d", { willReadFrequently: true }); q.drawImage(i, 0, 0); const d = q.getImageData(0, 0, c.width, c.height).data, alfa = new Uint8Array(c.width * c.height); for (let k = 0; k < alfa.length; k++) alfa[k] = d[k * 4 + 3]; const png = c.toDataURL("image/png"); q.globalCompositeOperation = "destination-over"; q.fillStyle = "#ffffff"; q.fillRect(0, 0, c.width, c.height); ok({ bytes: await jpeg(c, 0.95), alfa, png, w: c.width, h: c.height }); }; i.onerror = () => { logos.delete(url); nao(new Error("o logo não abriu")); }; i.src = url; }));
  return logos.get(url);
}
/** A folha em branco da casa: o canto, a faixa, o logo, o site e o aviso. Desenhe entre `fundo` e `frente`. */
function molde(titulo, sub, logo) {
  const f = new Folha({ titulo: titulo + (sub ? " · " + sub : ""), largura: L, altura: A }), lh = (w) => (w * logo.h) / logo.w;
  f.marca = () => f.imagem(118, 78, 184, lh(184), logo.bytes, logo.w, logo.h, { alfa: logo.alfa, png: logo.png, op: 0.05 });
  f.frente = () => {
    f.poli([[322, 0], [L, 0], [L, 15]], { fechar: true, fundo: COR.vermelho });
    f.poli([[0, 283], [L, 229], [L, A], [0, A]], { fechar: true, fundo: COR.preto }); f.poli([[0, 287], [L, 242], [L, A], [0, A]], { fechar: true, fundo: COR.escuro }); f.poli([[96, 281], [L, 252], [L, A], [0, A], [0, 291.5]], { fechar: true, fundo: COR.vermelho });
    f.imagem(336, 218, 76, lh(76), logo.bytes, logo.w, logo.h, { alfa: logo.alfa, png: logo.png });
    const q = "www.lazersport.com.br", w = larguraDo(q, 8.4, "b"); f.ret(166 - w / 2 - 6, 270.6, w + 12, 11.6, { fundo: COR.preto, raio: 5.8 }); f.texto(166, 279.3, q, { tam: 8.4, fonte: "b", alinha: "m", cor: COR.branco });
    AVISO.forEach((t, i) => f.texto(166, 288 + i * 5, t, { tam: 4, fonte: "b", alinha: "m", cor: COR.branco }));
    return f;
  };
  // o nome do projeto, grande, com a medida em vermelho embaixo
  let tam = 15; while (tam > 8 && larguraDo(titulo, tam, "b") > 296) tam -= 0.5; f.ret(14, 13, 3.4, sub ? 23 : 15, { fundo: COR.vermelho }); f.texto(22, 13 + tam * 0.76, titulo, { tam, fonte: "b", cor: COR.tinta }); if (sub) f.texto(22, 35.4, sub, { tam: 8, fonte: "b", cor: COR.vermelho });
  return f;
}
/** Um texto em etiqueta branca, com o contorno (lê-se por cima de qualquer cor). */
function etiqueta(f, x, y, t, o = {}) { const tam = o.tam || 6.4, w = larguraDo(t, tam, "b") + tam * 0.9, h = tam * 1.5; f.ret(x - w / 2, y - h / 2, w, h, { raio: h * 0.28, fundo: o.fundo || COR.branco, cor: o.borda || COR.tinta, esp: o.esp ?? 0.45 }); f.texto(x, y + tam * 0.35, t, { tam, fonte: "b", alinha: "m", cor: o.cor || COR.tinta }); return { w, h }; }
/** Uma cota entre dois pontos do papel. `fora`: para que lado ela sai [x, y] em mm. */
function cota(f, a, b, fora, t, o = {}) {
  if (Math.abs(b[0] - a[0]) < Math.abs(b[1] - a[1])) fora = [Math.sign(fora[0]) * Math.max(Math.abs(fora[0]), larguraDo(t, o.tam || 8.4, "b") / 2 + 4), fora[1]]; // em pé, o número fica todo fora do desenho
  const p = [a[0] + fora[0], a[1] + fora[1]], q = [b[0] + fora[0], b[1] + fora[1]], cor = COR.tinta, dx = q[0] - p[0], dy = q[1] - p[1], c = Math.hypot(dx, dy) || 1, u = [dx / c, dy / c], tam = o.tam || 8.4;
  for (const [i, k] of [[a, p], [b, q]]) f.linha(i[0] + fora[0] * 0.12, i[1] + fora[1] * 0.12, k[0] + fora[0] * 0.18, k[1] + fora[1] * 0.18, { cor, esp: 0.25 });
  f.linha(...p, ...q, { cor, esp: 0.5 }); for (const k of [p, q]) f.linha(k[0] - (u[0] + u[1]) * 1.9, k[1] - (u[1] - u[0]) * 1.9, k[0] + (u[0] + u[1]) * 1.9, k[1] + (u[1] - u[0]) * 1.9, { cor, esp: 0.8 });
  const m = [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2], w = larguraDo(t, tam, "b"), deita = Math.abs(dx) >= Math.abs(dy); if (deita && c < w + 4) { f.texto(m[0], m[1] + (fora[1] < 0 ? -2.4 : tam + 1), t, { tam: Math.max(3.8, Math.min(tam, (tam * (c + 6)) / (w + 4))), fonte: "b", alinha: "m", cor }); return; }
  f.ret(m[0] - w / 2 - 1.6, m[1] - tam * 0.62, w + 3.2, tam * 1.24, { fundo: COR.branco }); f.texto(m[0], m[1] + tam * 0.35, t, { tam, fonte: "b", alinha: "m", cor });
}

/** O alvo num canto só dele: os grupos 3D (sem giro, no meio), a caixa e os módulos com nome. */
async function prepararAlvo(E, alvo) {
  await E.palco.firme(); await E.cena.adesivos.prontos(9000);
  const T = E.libs.T;
  if (alvo === "sala") {
    const s = prepararSala(E.doc.espaco), sala = E.cena.desenharSala(E.doc), objs = E.doc.objetos.map((o) => E.cena.desenharObjeto(o, E.doc, E.catalogo)), grupos = [sala, ...objs]; await Promise.race([Promise.all([...grupos.map((g) => g.userData.espera).filter(Boolean), E.cena.adesivos.prontos(9000)]), new Promise((r) => setTimeout(r, 9000))]);
    return { sala: s, cortar: { x0: s.x0 - 0.06, x1: s.x1 + 0.06, z0: s.z0 - 0.06, z1: s.z1 + 0.06 }, grupos, caixa: new T.Box3(new T.Vector3(s.x0, 0, s.z0), new T.Vector3(s.x1, s.pe, s.z1)), corpo: { x0: s.x0, x1: s.x1, z0: s.z0, z1: s.z1, h: s.pe }, modulos: [], titulo: E.dados.nome, sub: `${metros(s.x1 - s.x0)} × ${metros(s.z1 - s.z0)} m · pé-direito ${m2(s.pe)}` };
  }
  const o = E.objeto(alvo), reto = { ...o, x: 0, z: 0, y: 0, r: 0 }, g = E.cena.desenharObjeto(reto, E.doc, E.catalogo); if (g.userData.espera) await Promise.race([g.userData.espera, new Promise((r) => setTimeout(r, 9000))]);
  const est = o.tipo === "area" ? pecasDaArea(reto, E.doc.espaco, E.doc.tema) : { modulos: [] }, h = o.tipo === "area" ? est.altura : o.h, hs = alturasDasPecas(est.pecas || [], h);
  return { o, est, grupos: [g], caixa: null, corpo: { x0: -o.w / 2, x1: o.w / 2, z0: -o.d / 2, z1: o.d / 2, h, tubo: hs.fachada && h - hs.estrutura > 0.05 ? hs.estrutura : 0 }, modulos: comNome(o, est), titulo: nomeDe(o, E.catalogo), sub: `${metros(o.w)} × ${metros(o.d)} m · ${escreveAltura(hs, h)}` };
}
/** Uma foto só do alvo (as pranchas): { bytes, w, h, em(ponto) -> [x, y] em px }. */
export async function fotografarAlvo(E, alvo, op) {
  const a = await prepararAlvo(E, alvo), volta = semFioNaFrente(a.grupos, op), r = criarEstudio(E.palco).fotografar(a.grupos, { caixa: a.caixa, cortar: a.cortar, vivo: a.sala ? 1.18 : 1.02, ...op }), bytes = await jpeg(r.tela, 0.9); volta(); a.grupos.forEach((g) => E.cena.soltar(g)); E.palco.pedir(true); return { bytes, w: r.w, h: r.h, em: r.em };
}
/**
 * As figuras das folhas de adesivagem (pranchas-parede.js): cada parede de frente, a arte de cada item da lista e as
 * faces dos objetos. `enderecoDa(id)` = a imagem do projeto. Chaves: "parede0", "arteA1", "face|id|frente".
 */
export async function telasDaAdesivagem(doc, catalogo, enderecoDa = () => "") {
  const [A, S, L, P] = await Promise.all(["./adesivos.js", "./adesivos-telas.js", "./adesivos-lugar.js", "./pranchas-parede.js"].map((m) => import(m))), sala = prepararSala(doc.espaco), saida = {}, figuras = new Map(); if (!P.temAdesivagem(doc, sala, catalogo)) return saida;
  await Promise.all(A.imagensUsadas(doc).map((id) => new Promise((ok) => { const u = enderecoDa(id); if (!u) return ok(); const i = new Image(); i.crossOrigin = "anonymous"; i.onload = () => { figuras.set(id, i); ok(); }; i.onerror = () => ok(); i.src = u; setTimeout(ok, 8000); })));
  const foto = (id) => figuras.get(Number(id)) || null, guarda = async (k, t) => { const c = document.createElement("canvas"); c.width = t.width; c.height = t.height; const g = c.getContext("2d"); g.fillStyle = "#ffffff"; g.fillRect(0, 0, c.width, c.height); g.drawImage(t, 0, 0); saida[k] = { bytes: await jpeg(c, 0.88), w: c.width, h: c.height }; await new Promise((r) => setTimeout(r, 5)); }, papel = new Set(P.papeisDe(doc, sala).map((p) => p.i));
  for (const [i, l] of sala.lados.entries()) if (l.tipo !== "aberto" && (papel.has(i) || ((((doc.ambiente || {}).paredes || [])[i] || {}).adesivos || []).length)) await guarda("parede" + i, S.telaDaParede(doc, i, Math.min(2400, Math.max(1200, l.L * 160)), { foto }));
  const todos = new Map([...((doc.ambiente || {}).paredes || []).flatMap((p) => (p && p.adesivos) || []), ...(((doc.ambiente || {}).piso || {}).adesivos || []), ...doc.objetos.flatMap((o) => o.adesivos || [])].map((a) => [a.id, a])), { itens, codigos } = P.codigosDe(doc, catalogo);
  for (const q of itens) { const a = todos.get(q.ids[0]); if (a) await guarda("arte" + codigos.get(q), A.telaDoAdesivo(a, doc.tema, 220, { imagem: a.imagem ? foto(a.imagem) : null })); }
  for (const o of doc.objetos) for (const face of new Set((o.adesivos || []).map((a) => a.face || "frente"))) { const [w, h] = L.medidaDaFace(o, face), k = 700 / Math.max(w, h), c = document.createElement("canvas"); c.width = Math.max(2, Math.round(w * k)); c.height = Math.max(2, Math.round(h * k)); const g = c.getContext("2d"); g.fillStyle = "#f3f1ea"; g.fillRect(0, 0, c.width, c.height); for (const a of o.adesivos) if ((a.face || "frente") === face) S.pintarAdesivo(g, a, (a.x + w / 2) * k, (h - a.y) * k, k, doc.tema, a.imagem ? foto(a.imagem) : null); await guarda(`face|${o.id}|${face}`, c); }
  return saida;
}
/** A foto do alvo, posta na folha; devolve `em([x, y, z])` no papel e a escala (mm por metro). */
async function foto(f, est, alvo, op, area = AREA) {
  const px = 6.2, w = Math.round(area.w * px), h = Math.round(area.h * px), volta = semFioNaFrente(alvo.grupos, op), r = est.fotografar(alvo.grupos, { w, h, caixa: alvo.caixa, cortar: alvo.cortar, vivo: alvo.sala ? 1.18 : 1.02, ...op }); volta(); f.imagem(area.x, area.y, area.w, area.h, await jpeg(r.tela), w, h); f.marca(); const k = area.w / w;
  return { caixa: r.caixa, em: (p) => { const q = r.em(p); return [area.x + q[0] * k, area.y + q[1] * k]; }, k: r.porMetro * k };
}
/** Os cortes da cota de cima da planta: onde muda o que há no térreo (no máximo sete trechos). */
function cortes(alvo) {
  const c = alvo.corpo, por = (l) => { const v = [c.x0, c.x1]; for (const m of l) for (const x of [m.x0, m.x1]) if (!v.some((q) => Math.abs(q - x) < 0.55)) v.push(x); return v.sort((a, b) => a - b); }, grandes = alvo.modulos.filter((m) => m.lv === 0 && ["campo", "piscina", "cubos", "espuma", "cama"].includes(m.tipo));
  const v = por(grandes); return v.length <= 8 ? v : [c.x0, c.x1];
}
/** A altura por extenso: com pele por fora saem as duas, a da estrutura e a do ponto mais alto da fachada. */
const escreveAltura = (hs, h) => (hs.fachada && h - hs.estrutura > 0.05 ? `altura da estrutura ${m2(hs.estrutura)}, com a fachada ${m2(h)}` : `altura ${m2(h)}`);
/** O nome próprio e a função de cada parte do mundo e do parque ("Robô Porteiro"); nos outros, o nome do módulo. */
const comNome = (o, est) => (est.modulos || []).map((m, i) => { const v = o.area === "mundo" ? vidaDoModulo(est, i) : o.area === "parque" && vidaDaPeca({ t: m.tipo }); return v && v.nome ? { ...m, nome: v.nome, faz: v.faz || "" } : m; });
/** Na perspectiva da sala, a parede da frente é vista de fora: o fio do alto dela riscaria o brinquedo, então sai da foto. */
function semFioNaFrente(grupos, { vista = "persp", giro = 28 }) { const some = []; if (vista === "persp") for (const g of grupos) g.traverse((m) => { const q = m.isMesh && m.userData.fachada; if (q && m.visible && m.position.y > 1 && q.n[0] * Math.sin((giro * Math.PI) / 180) + q.n[1] * Math.cos((giro * Math.PI) / 180) < 0) { m.visible = false; some.push(m); } }); return () => some.forEach((m) => { m.visible = true; }); }
/** O contorno da sala em traço forte: num tema claro o piso some no papel branco. */
const contornoDaSala = (f, a, em) => a.sala && f.poli(a.sala.contorno.map(([x, z]) => em([x, 0, z])), { fechar: true, cor: COR.cinza, esp: 0.9 });
const unidos = (l) => { const m = new Map(); for (const q of l) { const v = m.get(q.nome) || { nome: q.nome, qtd: 0, tipo: q.tipo, lv: q.lv }; v.qtd++; m.set(q.nome, v); } return [...m.values()]; };

/** Os nomes para fora do desenho, cada um com a linha até o lugar dele: `itens` = [{ nome, x, y }] (papel), numa fileira só ou em duas. */
function nomesPorFora(f, itens, y, sentido, x0, x1) {
  if (!itens.length) return; let tam = 7.4, linhas = 1; const med = () => itens.map((i) => larguraDo(i.nome, tam, "b") + tam * 1.35), cabe = () => med().reduce((a, b) => a + b, 0) <= (x1 - x0) * linhas * 0.94; while (!cabe()) { if (linhas < 3) linhas++; else if (tam > 4.6) tam -= 0.2; else break; }
  itens.sort((a, b) => a.x - b.x); const ws = med(), filas = Array.from({ length: linhas }, () => []); itens.forEach((it, i) => filas[i % linhas].push({ ...it, w: ws[i] }));
  const passo = tam * 1.5 + 3; const postas = filas.map((fila, k) => { let x = x0; for (const it of fila) { it.cx = Math.max(x + it.w / 2, it.x); x = it.cx + it.w / 2 + 1.6; } let lim = x1; for (const it of [...fila].reverse()) { it.cx = Math.min(it.cx, lim - it.w / 2); lim = it.cx - it.w / 2 - 1.6; } return fila.map((it) => ({ ...it, cy: y + sentido * k * passo })); }).flat();
  for (const it of postas) { f.linha(it.cx, it.cy, it.x, it.y, { cor: COR.vermelho, esp: 0.6 }); f.circ(it.x, it.y, 1.5, { fundo: COR.vermelho, cor: COR.branco, esp: 0.4 }); } for (const it of postas) etiqueta(f, it.cx, it.cy, it.nome, { tam });
}

const RECEITAS = {
  async frente3d(f, est, a, op) { return perspectiva(f, est, a, op, a.sala ? 26 : 27); },
  async lado3d(f, est, a, op) { return perspectiva(f, est, a, op, a.sala ? -30 : -30); },
  async elevacao(f, est, a, op) {
    const area = { x: 44, y: 46, w: 336, h: 160 }, c = a.corpo, r = await foto(f, est, a, { vista: "frente", chao: false, folga: 1.02 }, area), p = (x, y) => r.em([x, y, c.z1]); if (!op.medidas) return;
    cota(f, p(c.x0, 0), p(c.x1, 0), [0, 13], m2(c.x1 - c.x0)); cota(f, p(c.x0, 0), p(c.x0, c.h), [-14, 0], m2(c.h)); const an = a.est && a.est.andar; if (an && c.h - an > 0.6 && !c.tubo) cota(f, p(c.x1, 0), p(c.x1, an), [12, 0], m2(an), { tam: 7 });
    // com fachada, a altura da estrutura vai do outro lado, com o nome de cada uma embaixo do desenho
    if (c.tubo) { cota(f, p(c.x1, 0), p(c.x1, c.tubo), [12, 0], m2(c.tubo), { tam: 7 }); f.texto(14, 232, `Estrutura ${m2(c.tubo)} · com a fachada ${m2(c.h)}`, { tam: 9, fonte: "b", cor: COR.vermelho }); }
  },
  async planta(f, est, a, op) {
    const area = { x: 58, y: 62, w: 304, h: 134 }, c = a.corpo, r = await foto(f, est, a, { vista: "topo", chao: false, folga: 1.02 }, area), p = (x, z) => r.em([x, 0, z]), v = a.sala ? [c.x0, c.x1] : cortes(a), b = r.caixa, fora = { cima: p(0, c.z0)[1] - p(0, b.min.z)[1], baixo: p(0, b.max.z)[1] - p(0, c.z1)[1], esq: p(c.x0, 0)[0] - p(b.min.x, 0)[0], dir: p(b.max.x, 0)[0] - p(c.x1, 0)[0] };
    if (v.length > 2) for (let i = 0; i < v.length - 1; i++) cota(f, p(v[i], c.z0), p(v[i + 1], c.z0), [0, -fora.cima - 8], m2(v[i + 1] - v[i]), { tam: 7.6 });
    cota(f, p(c.x0, c.z1), p(c.x1, c.z1), [0, fora.baixo + 9], m2(c.x1 - c.x0), { tam: 9.4 }); cota(f, p(c.x0, c.z0), p(c.x0, c.z1), [-fora.esq - 12, 0], m2(c.z1 - c.z0), { tam: 9.4 });
    const fr = Math.max(...a.modulos.filter((m) => m.tipo === "campo").map((m) => m.z1 - m.z0), 0); if (fr && fr < c.z1 - c.z0 - 0.4) { const m = a.modulos.find((q) => q.tipo === "campo"); cota(f, p(c.x1, m.z0), p(c.x1, m.z1), [fora.dir + 12, 0], m2(fr), { tam: 7.6 }); }
    contornoDaSala(f, a, r.em); f.texto(14, 232, a.sala ? `Pé-direito ${m2(c.h)}` : c.tubo ? `Estrutura ${m2(c.tubo)} · com a fachada ${m2(c.h)}` : `Altura ${m2(c.h)}`, { tam: c.tubo ? 9 : 14, fonte: "b", cor: COR.vermelho }); const y = p(0, c.z1)[1] + fora.baixo + 24; if (y < 222) f.texto(p((c.x0 + c.x1) / 2, 0)[0], y, "FRENTE", { tam: 6.4, fonte: "b", alinha: "m", cor: COR.cinza });
  },
  async nomes(f, est, a, op, E) {
    if (a.sala) return nomesDaSala(f, est, a, E); if (a.modulos.some((m) => m.faz)) return nomesEFuncoes(f, est, a);
    const area = { x: 40, y: 92, w: 340, h: 76 }, r = await foto(f, est, a, { vista: "topo", chao: false, folga: 1.02 }, area), vistos = new Map(), itens = []; for (const m of a.modulos) { const k = m.nome + (m.lv ? 1 : 0), n = (vistos.get(k) || 0) + 1; vistos.set(k, n); if (n > 1 && a.modulos.length > 9) continue; const [x, y] = r.em([(m.x0 + m.x1) / 2, 0, (m.z0 + m.z1) / 2]); itens.push({ nome: m.nome, x, y, alto: m.lv > 0 }); }
    const cima = itens.filter((i) => i.alto), baixo = itens.filter((i) => !i.alto); f.texto(14, 48.5, cima.length && baixo.length ? "EM CIMA" : "", { tam: 7, fonte: "b", cor: COR.vermelho }); nomesPorFora(f, cima, 76, -1, 14, 406); nomesPorFora(f, baixo, 184, 1, 14, 326); if (cima.length && baixo.length) f.texto(14, 176, "NO TÉRREO", { tam: 7, fonte: "b", cor: COR.vermelho });
  },
  async lista(f, est, a, op, E) {
    const linhas = a.sala ? comPartes(E, doProjeto(E)) : unidos(a.modulos).map((m) => (m.qtd > 1 ? `${m.nome} (${m.qtd})` : m.nome)), duas = linhas.length > 11, larg = duas ? 196 : 126, area = { x: 16 + larg, y: 44, w: 392 - larg, h: 176 }; await foto(f, est, a, { vista: "persp", giro: 24, inclinacao: 18 }, area);
    f.ret(14, 46, larg - 8, 13, { raio: 6.5, fundo: COR.vermelho }); f.texto(14 + (larg - 8) / 2, 55.4, a.sala ? "O QUE TEM NO ESPAÇO" : "O QUE TEM", { tam: 7.6, fonte: "b", alinha: "m", cor: COR.branco });
    const n = duas ? Math.ceil(Math.min(linhas.length, 26) / 2) : Math.min(linhas.length, 13), passo = Math.min(13, 150 / Math.max(1, n)), tam = Math.min(8, passo * 0.62), col = duas ? (larg - 8) / 2 : larg - 8; linhas.slice(0, duas ? 26 : 13).forEach((t, i) => { const x = 14 + Math.floor(i / n) * col, y = 71 + (i % n) * passo; let k = tam; while (k > 3.4 && larguraDo(t, k, "b") > col - 10) k -= 0.2; f.circ(x + 2.4, y - k * 0.34, 1.9, { fundo: COR.vermelho }); f.texto(x + 7.4, y, t, { tam: k, fonte: "b", cor: COR.tinta }); });
    if (linhas.length > 26) f.texto(14, 226, `e mais ${linhas.length - 26}`, { tam: 5, fonte: "b", cor: COR.cinza });
  },
};
async function perspectiva(f, est, a, op, giro) {
  const c = a.corpo, r = await foto(f, est, a, { vista: "persp", giro, inclinacao: a.sala ? 38 : 20, folga: op.medidas ? 1.07 : 1.02 }, AREA);
  // a beira do piso do lado aberto, que num tema claro se perde no branco
  if (a.sala) for (const l of a.sala.lados) if (l.n[0] * Math.sin((giro * Math.PI) / 180) + l.n[1] * Math.cos((giro * Math.PI) / 180) < 0) f.linha(...r.em([l.a[0], 0, l.a[1]]), ...r.em([l.b[0], 0, l.b[1]]), { cor: COR.cinza, esp: 0.6 });
  if (!op.medidas) return;
  // a largura e o fundo pelo chão, na frente do brinquedo; a altura na quina de fora
  const lado = giro > 0 ? c.x1 : c.x0, outro = giro > 0 ? c.x0 : c.x1, vai = (p, q, fora) => { const a1 = r.em(p), b1 = r.em(q), k = Math.hypot(b1[0] - a1[0], b1[1] - a1[1]) || 1; let n = [-(b1[1] - a1[1]) / k, (b1[0] - a1[0]) / k]; if (n[0] * fora[0] + n[1] * fora[1] < 0) n = [-n[0], -n[1]]; return [a1, b1, n]; };
  const linha = (p, q, fora, t, d) => { const [a1, b1, n] = vai(p, q, fora), s = [a1[0] + n[0] * d, a1[1] + n[1] * d], e = [b1[0] + n[0] * d, b1[1] + n[1] * d]; for (const [i, k] of [[a1, s], [b1, e]]) f.linha(i[0] + (k[0] - i[0]) * 0.25, i[1] + (k[1] - i[1]) * 0.25, k[0], k[1], { cor: COR.cinza, esp: 0.25 }); f.linha(...s, ...e, { cor: COR.tinta, esp: 0.6 }); for (const k of [s, e]) f.circ(k[0], k[1], 1.1, { fundo: COR.tinta }); etiqueta(f, (s[0] + e[0]) / 2, (s[1] + e[1]) / 2, t, { tam: 9 }); };
  const z1 = c.z1, frente = Math.max(z1, ...(a.sala ? [] : [z1])); linha([c.x0, 0, frente], [c.x1, 0, frente], [0, 1], m2(c.x1 - c.x0), 9); linha([lado, 0, c.z0], [lado, 0, z1], [giro > 0 ? 1 : -1, 1], m2(c.z1 - c.z0), 9); if (!a.sala) linha([outro, 0, z1], [outro, c.h, z1], [giro > 0 ? -1 : 1, 0], m2(c.h), 9); else linha([outro, 0, c.z0], [outro, c.h, c.z0], [giro > 0 ? -1 : 1, 0], m2(c.h), 9);
}
/** O que há no projeto inteiro: as áreas primeiro, depois as máquinas com a quantidade. */
function doProjeto(E) { const m = new Map(), ordem = { area: 0, item: 1, criado: 2, apoio: 3 }; for (const o of [...E.doc.objetos].sort((a, b) => (ordem[a.tipo] ?? 9) - (ordem[b.tipo] ?? 9))) { if (o.tipo === "peca" && !o.grupo) continue; const n = o.tipo === "peca" ? o.nomeGrupo || "Conjunto" : nomeDe(o, E.catalogo), k = o.tipo === "peca" ? "g" + o.grupo : n; if (o.tipo === "peca" && m.has(k)) continue; const v = m.get(k) || { n, q: 0 }; v.q++; m.set(k, v); } return [...m.values()].map((v) => (v.q > 1 ? `${v.n} (${v.q})` : v.n)); }
/** Com poucos brinquedos na sala, a lista abre o que há dentro de cada um. */
function comPartes(E, l) { if (l.length > 4) return l; const s = []; for (const n of l) { s.push(n); const o = E.doc.objetos.find((q) => q.tipo === "area" && (n === nomeDe(q, E.catalogo) || n.startsWith(nomeDe(q, E.catalogo) + " ("))); if (o) for (const m of unidos(comNome(o, pecasDaArea({ ...o, x: 0, z: 0, y: 0, r: 0 }, E.doc.espaco, E.doc.tema)))) if (m.nome !== "Entrada") s.push(m.qtd > 1 ? `${m.nome} (${m.qtd})` : m.nome); } return s; }
/** O mundo e o parque vistos de cima: um número em cada parte e, ao lado, o nome próprio e o que acontece nela. */
async function nomesEFuncoes(f, est, a) {
  const area = { x: 14, y: 46, w: 238, h: 172 }, r = await foto(f, est, a, { vista: "topo", chao: false, folga: 1.02 }, area), num = new Map(), l = [], onde = []; for (const m of a.modulos) { if (!num.has(m.nome)) { num.set(m.nome, num.size + 1); l.push({ n: m.nome, faz: m.faz, q: 0 }); } l[num.get(m.nome) - 1].q++; onde.push([...r.em([(m.x0 + m.x1) / 2, 0, (m.z0 + m.z1) / 2]), String(num.get(m.nome))]); }
  for (const [x, y, t] of onde) { f.circ(x, y, 4.8, { fundo: COR.vermelho, cor: COR.branco, esp: 0.8 }); f.texto(x, y + 2.3, t, { tam: 6.4, fonte: "b", alinha: "m", cor: COR.branco }); }
  const n = Math.min(l.length, 20), passo = Math.min(19, 170 / n), tam = Math.min(7, passo * 0.44), grande = Math.min(4.6, Math.max(3.7, passo * 0.27)), cabem = Math.max(1, Math.floor((passo - tam - 1.2) / (grande * 1.22)));
  l.slice(0, n).forEach((q, i) => { const y = 50 + i * passo, t = q.q > 1 ? `${q.n} (${q.q})` : q.n; f.circ(264, y - tam * 0.34, tam * 0.7, { fundo: COR.vermelho }); f.texto(264, y + tam * 0.01, String(i + 1), { tam: tam * 0.84, fonte: "b", alinha: "m", cor: COR.branco }); f.texto(272, y, t, { tam, fonte: "b", cor: COR.tinta }); let sub = grande; if (cabem < 2) while (sub > 3.6 && larguraDo(q.faz, sub, "h") > 137) sub -= 0.1; const ls = quebrar(q.faz, 138, sub, "h"), v = ls.slice(0, cabem); if (ls.length > cabem) v[cabem - 1] = v[cabem - 1].replace(/[\s,.;]*$/, "") + "…"; v.forEach((s, k) => f.texto(272, y + sub * (1.3 + k * 1.22), s, { tam: sub, cor: COR.cinza })); });
}
/** A planta da sala: o nome por cima das áreas e um número em cada máquina, com a lista ao lado. */
async function nomesDaSala(f, est, a, E) {
  const area = { x: 14, y: 46, w: 262, h: 172 }, r = await foto(f, est, a, { vista: "topo", chao: false, folga: 1.02 }, area), num = new Map(), lista = []; contornoDaSala(f, a, r.em);
  for (const o of E.doc.objetos) { if (o.tipo === "peca" || (o.tipo === "apoio" && (APOIO[o.apoio] || {}).alto)) continue; const n = nomeDe(o, E.catalogo); if (!num.has(n)) { num.set(n, num.size + 1); lista.push({ n, q: 0, area: o.tipo === "area" }); } lista[num.get(n) - 1].q++; const [x, y] = r.em([o.x, 0, o.z]), t = String(num.get(n)); f.circ(x, y, 4.4, { fundo: o.tipo === "area" ? COR.vermelho : COR.tinta, cor: COR.branco, esp: 0.7 }); f.texto(x, y + 2.1, t, { tam: 6, fonte: "b", alinha: "m", cor: COR.branco }); }
  const n = Math.min(lista.length, 24), passo = Math.min(11, 168 / Math.max(1, n)), tam = Math.min(6.2, passo * 0.62); lista.slice(0, 24).forEach((l, i) => { const y = 52 + i * passo, t = l.q > 1 ? `${l.n} (${l.q})` : l.n; let k = tam; while (k > 3.4 && larguraDo(t, k, "b") > 112) k -= 0.2; f.circ(287, y - tam * 0.34, tam * 0.66, { fundo: l.area ? COR.vermelho : COR.tinta }); f.texto(287, y, String(i + 1), { tam: tam * 0.8, fonte: "b", alinha: "m", cor: COR.branco }); f.texto(294, y, t, { tam: k, fonte: "b", cor: COR.tinta }); });
  // com poucos itens na sala, sobra lugar para dizer o que há dentro de cada um
  if (n <= 4) { const partes = comPartes(E, doProjeto(E)).filter((t) => !lista.some((l) => t === l.n || t.startsWith(l.n + " ("))).slice(0, 14); let y = 52 + n * passo + 3; for (const t of partes) { let k = 5.4; while (k > 3.8 && larguraDo(t, k, "h") > 112) k -= 0.2; f.circ(296, y - 1.9, 0.9, { fundo: COR.vermelho }); f.texto(300, y, t, { tam: k, cor: COR.tinta }); y += 9.4; } }
}

/** A medida e a lista do que tem, em texto (a ficha do projeto no site). */
export function resumoDo(E, alvo) {
  if (alvo === "sala") { const s = prepararSala(E.doc.espaco); return { medidas: `${metros(s.x1 - s.x0)} × ${metros(s.z1 - s.z0)}\u00a0m, pé-direito ${m2(s.pe).replace(" ", "\u00a0")}`, itens: doProjeto(E).slice(0, 30) }; }
  const o = E.objeto(alvo), e = pecasDaArea({ ...o, x: 0, z: 0, y: 0, r: 0 }, E.doc.espaco, E.doc.tema); return { medidas: `${metros(o.w)} × ${metros(o.d)}\u00a0m, ${escreveAltura(alturasDasPecas(e.pecas, e.altura), e.altura).replace(/ m/g, "\u00a0m")}`, itens: unidos(comNome(o, e)).map((m) => (m.qtd > 1 ? `${m.nome} (${m.qtd})` : m.nome)).slice(0, 30) };
}
/** O que dá para mostrar: a sala inteira e cada brinquedo. */
export function alvosDe(E) { return [...(E.doc.objetos.length ? [{ v: "sala", nome: "O espaço inteiro" }] : []), ...E.doc.objetos.filter((o) => o.tipo === "area").sort((a, b) => b.w * b.d - a.w * a.d).map((o) => ({ v: o.id, nome: nomeDe(o, E.catalogo) }))]; }
export async function folhasDaCasa(E, { alvo, folhas = Object.keys(FOLHAS), titulo = "", sub = "", medidas = true, aoPronta = () => {}, parou = () => false } = {}) {
  const logo = await carregarLogo(E.raiz.dataset.logoGrande || E.raiz.dataset.logo), a = await prepararAlvo(E, alvo), est = criarEstudio(E.palco), saida = [];
  try {
    for (const k of folhas) { if (parou()) break; if (k === "nomes" && !a.sala && !a.modulos.length) continue; const f = molde(titulo || a.titulo, sub || a.sub, logo); f.chave = k; await RECEITAS[k](f, est, a, { medidas }, E); f.frente(); saida.push(f); aoPronta(f); await new Promise((r) => setTimeout(r, 15)); }
  } finally { a.grupos.forEach((g) => { if (g.parent) g.parent.remove(g); E.cena.soltar(g); }); E.palco.pedir(true); }
  return saida;
}
