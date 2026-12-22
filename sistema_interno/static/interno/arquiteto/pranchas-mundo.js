/* ======================================================================
   AS PRANCHAS DO MUNDO DE BOLINHAS: o que um mundo tem e um brinquedão não.

   Nome e função de cada brinquedo · planta por módulo · ligações do circuito
   alto · perspectiva explodida por camada · a ficha de cada brinquedo
   (explodido, em planta, peças, material, peso e como prende) · o esqueleto
   com as marcas dos tubos · como se faz cada material · mecanismos e elétrica.

   A moldura é a de todas as folhas (prancha-base.js); as outras (vistas,
   corte, fábrica, montagem, memorial) são as de pranchas.js. Só cálculo.
   ====================================================================== */
import { C, TONS, bolha, br, cabem, cadeia, cm, escalaPara, folha, larguraDo, maior, marcador, notas, quebrar, regua, seta, tabela } from "./prancha-base.js";
import { Projetor, claro, escuro } from "./axono.js";
import { AVISO_ESCULTURAL, MATERIAIS, quemCarrega } from "./materiais.js";
import { AVISO_MECANICO, NOME_DA_ACAO } from "./circuito.js";
import { nomeDoTubo, porMarca } from "./execucao.js";

const nomeDo = (m, i) => (m.modulos[i] ? (m.modulos[i].vida ? m.modulos[i].vida.nome : m.modulos[i].nome) : ""), metro = (v) => br(v), hexa = (c) => /^#[0-9a-f]{6}$/i.test(c || "");
/** Um pedaço do modelo, levantado `sobe` metros (a perspectiva explodida é isto, camada por camada). */
const levanta = (m, filtro, sobe = 0) => { const y = ([a, b, c]) => [a, b + sobe, c]; return { barras: m.barras.filter(filtro).map((b) => ({ ...b, a: y(b.a), b: y(b.b) })), pecas: m.pecas.filter(filtro).map((p) => ({ ...p, p: y(p.p) })) }; };
const poeNo = (pr, q) => { for (const b of q.barras) pr.barra(b); for (const p of q.pecas) pr.peca(p); return pr; }, mira = (enc) => (v) => [enc.ox + v[0] * enc.k, enc.oy + v[1] * enc.k], doBloco = (i) => (q) => q.bloco === i;
/** O texto em até `n` linhas, com reticências no fim quando sobra. */
function curto(f, x, y, larg, s, n, o = {}) { const l = quebrar(s, larg, o.tam || 3, o.fonte || "h"), q = l.slice(0, n); if (l.length > n) q[n - 1] = q[n - 1].replace(/[\s,.;]*$/, "") + "…"; const e = o.entre || maior(o.tam || 3) * 1.3; for (const t of q) { f.texto(x, y, t, o); y += e; } return y; }

/* ---------------------------------------------------------------- nome e função */
export function folhasNomes(ctx, e) {
  const m = e.modelo, folhas = [], POR = 8;
  for (let i = 0; i < m.modulos.length; i += POR) {
    const f = folha(ctx, "Nome e função de cada brinquedo", `${e.codigo} · ${e.nome} · o número é o mesmo na planta, nas fichas e na montagem`, { grupo: e.codigo, direita: [`${m.modulos.length} brinquedos`, `Andar de cima a ${metro(Math.max(0, ...m.modulos.map((x) => (x.lv || [0])[0])))} m`] }); folhas.push(f);
    m.modulos.slice(i, i + POR).forEach((x, j) => {
      const n = i + j, cx = 14 + (j % 2) * 199, cy = 42 + Math.floor(j / 2) * 60, v = x.vida, q = levanta(m, doBloco(n)), W = 193;
      f.linha(cx, cy, cx + W, cy, { cor: C.azul, esp: 0.45 });
      if (q.pecas.length || q.barras.length) { const pr = poeNo(new Projetor(28, 22), q), k = pr.encaixe(cx + 1, cy + 3, 62, 53); pr.desenhar(f, k.ox, k.oy, k.k); }
      bolha(f, cx + 71, cy + 6.4, String(n + 1), { r: 3.9, tam: 3.6, fundo: C.azul, cor: C.azul, letra: "#ffffff" });
      let t = 5.4; while (t > 3.4 && larguraDo(v.nome, t, "b") > W - 79) t -= 0.1; f.texto(cx + 78, cy + 8.3, v.nome, { tam: t, fonte: "b" });
      f.texto(cx + 78, cy + 14, `${v.fabrica} · ${metro(x.x1 - x.x0)} × ${metro(x.z1 - x.z0)} m`, { tam: 2.6, cor: C.cinza });
      let y = cy + 21; f.texto(cx + 67, y, "O que acontece", { tam: 2.7, fonte: "b", cor: C.azul }); y = curto(f, cx + 67, y + 5, W - 67, v.faz || "Brinquedo parado, para brincar em volta.", 3, { tam: 3 });
      if (v.como) { f.texto(cx + 67, y + 2.2, "O que a criança faz", { tam: 2.7, fonte: "b", cor: C.azul }); curto(f, cx + 67, y + 7.2, W - 67, v.como, 3, { tam: 3 }); }
    });
  }
  return folhas;
}

/* ---------------------------------------------------------------- a planta */
/** O mundo visto de cima, na escala: a malha, a borda, os brinquedos. Devolve { em, esc, k, topo, esq, baixo, dir }. */
function plantaDoMundo(f, e, [x, y, w, h], op = {}) {
  const m = e.modelo, c = m.caixa, g = m.malha || c, W = c.x1 - c.x0, D = c.z1 - c.z0, esc = escalaPara(W, D, w, h), k = 1000 / esc, ox = x + (w - W * k) / 2 - c.x0 * k, oy = y + (h - D * k) / 2 - c.z0 * k, em = (a, b) => [ox + a * k, oy + b * k], ret = (q, o) => f.ret(ox + q.x0 * k, oy + q.z0 * k, (q.x1 - q.x0) * k, (q.z1 - q.z0) * k, o);
  const temMar = m.pecas.some((p) => p.tipo === "mar_bolinhas"); ret(g, { fundo: op.neutra ? "#f7f8f9" : temMar ? "#e2f0f8" : "#f6efdf", cor: C.cinza, esp: 0.25 });
  for (let i = 1; i < (g.nx || 1); i++) { const v = g.x0 + ((g.x1 - g.x0) * i) / g.nx; f.linha(...em(v, g.z0), ...em(v, g.z1), { cor: "#c3d4df", esp: 0.1 }); }
  for (let i = 1; i < (g.nz || 1); i++) { const v = g.z0 + ((g.z1 - g.z0) * i) / g.nz; f.linha(...em(g.x0, v), ...em(g.x1, v), { cor: "#c3d4df", esp: 0.1 }); }
  const cerca = ["borda", "cerco"]; for (const p of m.pecas.filter((p) => cerca.includes(p.processo)).sort((a, b) => cerca.indexOf(a.processo) - cerca.indexOf(b.processo))) { const cor = hexa(p.cor) ? p.cor : "#94a3b8"; ret(p.pegada, op.neutra ? { fundo: "#e3e7eb", cor: "#a9b7c4", esp: 0.12 } : p.processo === "cerco" ? { fundo: C.marrom, cor: C.marrom, esp: 0.1 } : { fundo: claro(cor, 0.45), cor: escuro(cor, 0.3), esp: 0.14 }); }
  m.modulos.forEach((q, i) => ret(q, { fundo: op.cor ? op.cor(q, i) : TONS[i % TONS.length], cor: "#5b7285", esp: 0.3 }));
  return { em, esc, k, ret, topo: oy + c.z0 * k, esq: ox + c.x0 * k, baixo: oy + c.z1 * k, dir: ox + c.x1 * k };
}
/** As beiras dos blocos e do mundo, sem repetir, para a cadeia de cotas. */
const beiras = (m, a, b) => { const g = m.malha || m.caixa, borda = (m.pecas.find((p) => p.tipo === "borda_macia") || { d: { profundidade: 0 } }).d.profundidade, v = [g[a], g[b], g[a] + borda, g[b] - borda, ...m.modulos.flatMap((q) => [q[a], q[b]])].sort((p, q) => p - q), s = []; for (const n of v) if (!s.length || n - s[s.length - 1] > 0.06) s.push(n); return s; };
export function folhaPlantaDoMundo(ctx, e) {
  const m = e.modelo, f = folha(ctx, "Planta cotada", "", { grupo: e.codigo, direita: [`${metro(m.caixa.x1 - m.caixa.x0)} × ${metro(m.caixa.z1 - m.caixa.z0)} m`, m.malha ? `${m.malha.nx} × ${m.malha.nz} módulos` : ""].filter(Boolean) });
  const P = plantaDoMundo(f, e, [46, 72, 212, 186]), { em, esc, k } = P; f.texto(19, 35.2, `${e.codigo} · ${e.nome} · A3 em escala 1:${esc} · cotas em centímetros, na malha dos módulos`, { tam: 3.2, cor: C.cinza });
  for (const b of m.bases) { const p = em(b.x, b.z), h = 0.045 * k; f.ret(p[0] - h, p[1] - h, 2 * h, 2 * h, { fundo: "#ffffff", cor: C.tinta, esp: 0.25 }); }
  for (const p of m.pecas.filter((p) => ["escorregador_largo", "pista_boia", "rampa_parque"].includes(p.tipo))) { const g = (p.r * Math.PI) / 180, l = (p.d.comprimento || p.d.profundidade) / 2, s = (t) => em(p.p[0] + Math.sin(g) * l * t, p.p[2] + Math.cos(g) * l * t); seta(f, ...s(-0.6), ...s(0.75), { cor: C.marrom, esp: 0.5, ponta: 2.8 }); }
  m.modulos.forEach((q, i) => { const p = em((q.x0 + q.x1) / 2, (q.z0 + q.z1) / 2), r = Math.min(4.6, Math.max(2.9, Math.min(q.x1 - q.x0, q.z1 - q.z0) * k * 0.3)); bolha(f, p[0], p[1], String(i + 1), { r, tam: r * 0.92, fundo: C.azul, cor: "#ffffff", letra: "#ffffff" }); });
  // cadeias: beira a beira e o total; as letras e os números da malha por fora
  const X = beiras(m, "x0", "x1"), Z = beiras(m, "z0", "z1"), px = (v) => em(v, 0)[0], pz = (v) => em(0, v)[1], g = m.malha || m.caixa; cadeia(f, "x", X, px, P.topo - 5, { tam: 2.6 }); cadeia(f, "x", [g.x0, g.x1], px, P.topo - 12.5, { tam: 3.4 }); cadeia(f, "z", Z, pz, P.esq - 5, { tam: 2.6 }); cadeia(f, "z", [g.z0, g.z1], pz, P.esq - 12.5, { tam: 3.4 });
  if (k >= 7) { m.eixosX.forEach((x) => bolha(f, px(x.x), P.topo - 22, x.nome, { r: 2.5, tam: 2.4, letra: C.azul, cor: C.azul })); m.eixosZ.forEach((z) => bolha(f, P.esq - 22, pz(z.z), z.nome, { r: 2.5, tam: 2.4, letra: C.azul, cor: C.azul })); }
  const porta = m.modulos.find((q) => q.tipo === "portal"); if (porta) { const o = [(porta.x0 + porta.x1) / 2, (porta.z0 + porta.z1) / 2], d = [["frente", g.z1 - porta.z1], ["tras", porta.z0 - g.z0], ["dir", g.x1 - porta.x1], ["esq", porta.x0 - g.x0]].sort((a, b) => a[1] - b[1])[0][0], n = { frente: [0, 1], tras: [0, -1], dir: [1, 0], esq: [-1, 0] }[d], b = em(o[0], o[1]), h = ((n[0] ? porta.x1 - porta.x0 : porta.z1 - porta.z0) / 2 + 0.35) * k; seta(f, b[0] + n[0] * (h + 9), b[1] + n[1] * (h + 9), b[0] + n[0] * (h + 1), b[1] + n[1] * (h + 1), { cor: C.verde, esp: 0.8, ponta: 3 }); if (n[1]) f.texto(b[0] + 5, b[1] + n[1] * (h + 7), "ENTRADA", { tam: 3, fonte: "b", cor: C.verde }); }
  regua(f, 46, 271, esc); f.ret(152, 269.6, 2.4, 2.4, { fundo: "#ffffff", cor: C.tinta, esp: 0.3 }); f.texto(156, 272, "pé de tubo", { tam: 2.5 }); seta(f, 176, 271, 185, 271, { cor: C.marrom, esp: 0.5 }); f.texto(187, 272, "descida", { tam: 2.5 }); if (m.pecas.some((p) => p.processo === "cerco")) { f.ret(205, 270, 9, 1.4, { fundo: C.marrom }); f.texto(216, 272, "gradil sobre a borda", { tam: 2.5 }); }
  f.texto(270, 49, "Os brinquedos", { tam: 5, fonte: "t" }); const n = m.modulos.length, y = tabela(f, 270, 53, [{ t: "Nº", w: 9, a: "m", b: 1 }, { t: "NOME", w: 58, b: 1 }, { t: "L × P", w: 27, a: "d" }, { t: "ANDAR", w: 19, a: "d" }, { t: "TOPO", w: 19, a: "d" }], m.modulos.map((x, i) => [i + 1, nomeDo(m, i), `${cm(x.x1 - x.x0)} × ${cm(x.z1 - x.z0)}`, (x.lv || [0])[0] > 0.6 ? cm(x.lv[0]) : "mar", cm(x.topo)]), { alt: n > 24 ? 5 : 6, tam: 2.8 });
  const bordas = m.pecas.filter((p) => p.processo === "borda" && p.tipo === "borda_macia"), grade = m.pecas.filter((p) => p.processo === "cerco"), soma = (l) => l.reduce((s, p) => s + (p.d.largura || p.d.comprimento || 0), 0), mar = m.pecas.find((p) => p.tipo === "mar_bolinhas");
  if (y < 232) notas(f, 270, y + 10, 136, "A volta do mar", [bordas.length ? `Borda macia de ${cm(bordas[0].d.profundidade)} cm de largura e ${cm(bordas[0].d.altura)} cm de altura: ${metro(soma(bordas))} m, com os cantos inteiros.` : "", grade.length ? `Gradil com rede de ${cm(grade[0].d.altura)} cm sobre a borda: ${metro(soma(grade))} m, nos trechos em marrom.` : "", mar ? `Bolinhas até ${cm(mar.d.altura)} cm; a borda e o degrau da entrada ficam acima delas.` : ""].filter(Boolean).slice(0, y > 210 ? 2 : 3), { tam: 2.8 });
  return f;
}

/* ---------------------------------------------------------------- as ligações lá em cima */
export function folhaLigacoes(ctx, e) {
  const m = e.modelo, L = m.ligacoes || [], R = m.circuito || []; if (!L.length) return null; const alto = new Set(L.flatMap((l) => [l.de, l.para, l.por].filter((v) => v !== null))), Y = Math.max(...L.map((l) => l.cota)), passagem = (q) => q.tipo === "ponte" || q.tipo.startsWith("tunel");
  const f = folha(ctx, "Ligações do circuito alto", "", { grupo: e.codigo, direita: [`${L.length} ${L.length > 1 ? "ligações" : "ligação"}`, `Piso a ${metro(Y)} m`] }), P = plantaDoMundo(f, e, [16, 46, 236, 134], { neutra: true, cor: (q, i) => (alto.has(i) ? (passagem(q) ? "#ffe3a3" : "#cfe2f3") : "#f1f3f5") }), { em, esc, k } = P;
  f.texto(19, 35.2, `${e.codigo} · ${e.nome} · o andar de cima em planta, A3 em escala 1:${esc} · em azul, o que se liga; em amarelo, as pontes; em verde, as bocas`, { tam: 3.2, cor: C.cinza });
  // o caminho: de meio em meio, passando pelas bocas
  const meio = (i) => [(m.modulos[i].x0 + m.modulos[i].x1) / 2, (m.modulos[i].z0 + m.modulos[i].z1) / 2], boca = (a, b) => { for (const l of L) { if (l.por === null && ((l.de === a && l.para === b) || (l.de === b && l.para === a))) return [l.bocas[0].x, l.bocas[0].z]; const [t, o] = l.por === a ? [b, a] : l.por === b ? [a, b] : [null, null]; if (o !== null) for (const q of l.bocas) if (q.em === t) return [q.x, q.z]; } return null; };
  for (let i = 0; i < R.length - 1; i++) { const a = meio(R[i]), b = meio(R[i + 1]), q = boca(R[i], R[i + 1]), pts = [a, ...(q ? [q] : []), b].map((v) => em(...v)); f.poli(pts, { cor: "#ffffff", esp: 2 }); f.poli(pts, { cor: C.vermelho, esp: 0.9 }); }
  for (const l of L) for (const q of l.bocas) { const p = em(q.x, q.z), h = 0.39 * k, v = q.lado === "dir" || q.lado === "esq"; f.ret(p[0] - (v ? 0.8 : h), p[1] - (v ? h : 0.8), v ? 1.6 : 2 * h, v ? 2 * h : 1.6, { fundo: C.verde, cor: "#ffffff", esp: 0.15 }); }
  R.forEach((i, n) => { const p = em(...meio(i)); bolha(f, p[0], p[1], String(n + 1), { r: 3.6, tam: 3.3, fundo: C.vermelho, cor: "#ffffff", letra: "#ffffff" }); });
  m.modulos.forEach((q, i) => { if (!R.includes(i)) { const p = em(...meio(i)); f.texto(p[0], p[1] + 1.2, nomeDo(m, i).split(" ")[0], { tam: 2.6, alinha: "m", cor: "#6d7986" }); } });
  // o percurso, na ordem
  f.texto(262, 49, "O caminho da criança", { tam: 5, fonte: "t" }); let y = 57; const B = (i) => m.modulos[i], cabe = 124 / Math.max(1, R.length);
  R.forEach((i, n) => { if (y > 178) return; const v = B(i).vida, ultimo = n === R.length - 1; bolha(f, 266, y + 0.6, String(n + 1), { r: 3.3, tam: 3, fundo: C.vermelho, cor: C.vermelho, letra: "#ffffff" }); f.texto(272, y + 1.8, v.nome, { tam: 3.4, fonte: "b" }); f.texto(406, y + 1.8, !n ? "sobe aqui" : ultimo ? "desce aqui" : passagem(B(i)) ? "atravessa" : "passa", { tam: 2.8, fonte: "b", alinha: "d", cor: !n || ultimo ? C.verde : C.cinza }); const fim = curto(f, 272, y + 6.6, 132, v.como || v.faz, cabe > 19 ? 2 : 1, { tam: 2.7, cor: C.cinza }); y = Math.max(fim + 1.6, y + Math.min(cabe, 15)); });
  f.linha(14, 188, 406, 188, { cor: C.fio });
  // o detalhe da boca, em corte e de frente
  const cx = 78, cy = 250, s = 40, h = 1.28 * s, vao = 0.78 * s; f.texto(14, 197, "A soleira, em corte", { tam: 5, fonte: "t" });
  for (const [x0, w, t] of [[cx - 52, 50, "piso de um"], [cx + 2, 50, "piso do outro"]]) { f.ret(x0, cy, w, 2.6, { fundo: "#cfe2f3", cor: C.tinta, esp: 0.2 }); f.ret(x0, cy - 1.5, w, 1.5, { fundo: "#f6e3e6", cor: C.tinta, esp: 0.15 }); f.texto(x0 + (t === "piso de um" ? 14 : 36), cy + 7.4, t, { tam: 2.7, alinha: "m" }); }
  for (const x of [cx - 6.5, cx + 2.5]) f.ret(x, cy + 2.6, 4, 5.4, { fundo: "#8d98a5", cor: C.tinta, esp: 0.2 }); f.ret(cx - 11, cy - 2.5, 22, 1, { fundo: C.tinta }); f.poli([[cx - 13.5, cy - 1.5], [cx - 11, cy - 5], [cx + 11, cy - 5], [cx + 13.5, cy - 1.5]], { fechar: true, fundo: "#7fc6a4", cor: C.tinta, esp: 0.2 });
  const ch = (x, y, t, a, b, abaixo) => { seta(f, x, y, a, b, { cor: C.azul, esp: 0.25, ponta: 1.8 }); f.texto(x, abaixo ? y + 4 : y - 1.4, t, { tam: 2.7, fonte: "b", cor: C.azul, alinha: "m" }); }; ch(cx - 30, cy - 21, "soleira macia de espuma", cx - 6, cy - 4.4); ch(cx + 32, cy - 21, "chapa de aço de 3 mm", cx + 9, cy - 2.2); ch(cx, cy + 17, "travessas dos dois andares, 60 × 80 mm", cx - 4, cy + 8.2, true); f.texto(cx, cy - 34, "frestas menores que 8 mm · pisos no mesmo nível (± 5 mm)", { tam: 2.7, alinha: "m", cor: C.cinza });
  const bx = 200, by = 270; f.texto(150, 197, "A boca, de frente", { tam: 5, fonte: "t" }); f.ret(bx - 28, by - h - 9, 56, h + 9, { fundo: "#cfe2f3", cor: C.tinta, esp: 0.25 }); const arco = (r, a) => [[-r, 0], [-r, -a + r], ...Array.from({ length: 13 }, (_, i) => [-r * Math.cos((i / 12) * Math.PI), -a + r - r * Math.sin((i / 12) * Math.PI)]), [r, 0]].map(([u, v]) => [bx + u, by + v]); f.poli(arco(vao / 2 + 2.4, h + 2.4), { fechar: true, fundo: "#7fc6a4", cor: C.tinta, esp: 0.2 }); f.poli(arco(vao / 2, h), { fechar: true, fundo: "#ffffff", cor: C.tinta, esp: 0.25 });
  const pv = m.pecas.find((p) => p.tipo === "passagem"), lv = pv ? pv.d.largura : 0.78, av = pv ? pv.d.altura : 1.28; cadeia(f, "x", [0, lv], (v) => bx - vao / 2 + (v / lv) * vao, by - 6, { tam: 3 }); cadeia(f, "z", [0, av], (v) => by - h + (v / av) * h, bx - 32, { tam: 3 }); f.texto(bx, by - h * 0.55, "sem coluna", { tam: 2.8, alinha: "m", cor: C.cinza }); f.texto(bx, by - h * 0.55 + 4.2, "no meio", { tam: 2.8, alinha: "m", cor: C.cinza });
  tabela(f, 252, 193, [{ t: "DE", w: 45, b: 1 }, { t: "PARA", w: 45, b: 1 }, { t: "POR", w: 40 }, { t: "COTA", w: 24, a: "d" }], L.slice(0, 9).map((l) => [nomeDo(m, l.de), nomeDo(m, l.para), l.por === null ? "encostados" : nomeDo(m, l.por), `+${metro(l.cota)} m`]), { tam: 2.6 });
  return f;
}

/* ---------------------------------------------------------------- a perspectiva explodida */
const NO_CHAO = ["borda", "base", "encher"], CASCAS = ["casca", "descidas", "ligacao"];
const CAMADAS = [
  ["Borda, entrada e bolinhas", (q) => NO_CHAO.includes(q.processo), "A borda entra primeiro. As bolinhas são a última coisa da obra."],
  ["Estrutura e pisos", (q) => !!q.papel || q.processo === "pisos", "Pés, travessas e pisos: é isto que segura as pessoas."],
  ["Formas de fibra, chapa e lona", (q) => CASCAS.includes(q.processo), "Vestem a estrutura e fecham as passagens."],
  ["Guarda-corpos, gradil, brinquedos soltos e luz", (q) => !q.papel && q.processo !== "pisos" && !NO_CHAO.includes(q.processo) && !CASCAS.includes(q.processo), "Fecham os lados altos e dão vida ao mar."],
];
export function folhaExplodida(ctx, e) {
  const m = e.modelo, c = m.caixa, g = (28 * Math.PI) / 180, a = (26 * Math.PI) / 180, f = folha(ctx, "Perspectiva explodida", `${e.codigo} · ${e.nome} · as camadas, de baixo para cima`, { grupo: e.codigo, direita: [`${m.barras.length} tubos · ${m.pecas.length} peças`, `Estrutura: cerca de ${m.peso.estrutura} kg`, `Peças: cerca de ${m.peso.pecas} kg`] });
  const lista = CAMADAS.map((k) => ({ k, q: levanta(m, k[1]) })).filter((x) => x.q.pecas.length || x.q.barras.length), fundo = ((c.x1 - c.x0) * Math.sin(g) + (c.z1 - c.z0) * Math.cos(g)) * Math.sin(a), passo = (fundo * 0.92 + c.h * 0.5) / Math.cos(a);
  const pr = new Projetor(28, 26), pos = lista.map((x, i) => { poeNo(pr, levanta(x.q, () => true, i * passo)); return i * passo; });
  for (const [x, z] of [[c.x0, c.z0], [c.x1, c.z0], [c.x1, c.z1], [c.x0, c.z1]]) for (let i = 0; i < pos.length - 1; i++) pr.linha3([[x, pos[i], z], [x, pos[i + 1], z]], "#8b97a3", 0.2, { traco: [1.6, 1.2], frente: -60 });
  const enc = pr.encaixe(100, 44, 214, 234), em = mira(enc); pr.desenhar(f, enc.ox, enc.oy, enc.k);
  lista.forEach((x, i) => {
    const esq = i % 2 === 0, p = em(pr.p([esq ? c.x0 : c.x1, pos[i] + 0.3, esq ? c.z1 : c.z0])), W = 82, x0 = esq ? 14 : 324, y0 = Math.max(56, Math.min(236, p[1] - 14)), ids = new Set(x.q.pecas.concat(x.q.barras).map((q) => q.id)), et = m.etapas.filter((t) => t.fase === "montagem" && t.pecas.concat(t.barras).some((id) => ids.has(id))).map((t) => t.codigo);
    f.texto(x0, y0, String(i + 1), { tam: 10, fonte: "t", cor: C.azul }); let y = y0 + 1; for (const t of quebrar(x.k[0], W - 10, 3.9, "b")) { f.texto(x0 + 9, y - 3, t, { tam: 3.9, fonte: "b" }); y += 5.2; } y = f.paragrafo(x0, y + 1, W, x.k[2], { tam: 2.9, cor: C.cinza }) + 1;
    const juntos = new Map(); for (const q of x.q.pecas) juntos.set(q.nome, (juntos.get(q.nome) || 0) + 1); for (const t of [...(x.q.barras.length ? [`${x.q.barras.length} × tubo ${nomeDoTubo(m.criterios)}`] : []), ...[...juntos].map(([n, q]) => `${q} × ${n}`).slice(0, 6)]) y = curto(f, x0, y, W, t, 1, { tam: 2.8 }); if (et.length) f.texto(x0, y + 1.6, `Montagem: ${et.length > 4 ? `${et[0]} a ${et[et.length - 1]}` : et.join(", ")}`, { tam: 2.8, fonte: "b", cor: C.marrom });
    seta(f, esq ? x0 + W - 2 : x0 - 1, y0 - 2, p[0], p[1], { cor: C.azul, esp: 0.3 });
  });
  return f;
}

/* ---------------------------------------------------------------- a ficha de cada brinquedo */
const ORDEM = ["borda", "pisos", "casca", "descidas", "ligacao", "guarda", "soltos", "eletrica"];
export function folhasFichas(ctx, e) {
  const m = e.modelo, folhas = [], feitos = new Map();
  m.modulos.forEach((x, i) => {
    const P = m.pecas.filter(doBloco(i)), T = m.barras.filter(doBloco(i)); if (!P.length && !T.length) return; const chave = x.vida.nome + "|" + [cm(x.x1 - x.x0), cm(x.z1 - x.z0)].sort() + "|" + P.map((p) => p.marca).sort(); if (feitos.has(chave)) feitos.get(chave).push(i); else feitos.set(chave, [i]);
  });
  for (const iguais of feitos.values()) {
    const i = iguais[0], x = m.modulos[i], v = x.vida, P = m.pecas.filter(doBloco(i)), T = m.barras.filter(doBloco(i)), kg = P.reduce((s, p) => s + p.ficha.peso, 0), esc = P.some((p) => p.ficha.escultural), mec = (m.mecanismos || []).find((k) => k.i === i);
    const f = folha(ctx, v.nome, `${e.codigo} · brinquedo ${iguais.map((k) => k + 1).join(" e ")} · ${v.fabrica} · cotas em centímetros`, { grupo: e.codigo, direita: [`${metro(x.x1 - x.x0)} × ${metro(x.z1 - x.z0)} m`, `Topo a ${metro(x.topo)} m`, iguais.length > 1 ? `${iguais.length} iguais` : `Peças: cerca de ${Math.round(kg)} kg`] }); f.meta.titulo = "Ficha de cada brinquedo"; folhas.push(f);
    // explodido: a estrutura no chão e cada processo um degrau acima
    const niveis = [{ barras: T, pecas: [] }, ...ORDEM.map((k) => ({ barras: [], pecas: P.filter((p) => p.processo === k) }))].filter((q) => q.barras.length || q.pecas.length), alto = (q) => Math.max(0.1, ...q.barras.map((b) => Math.max(b.a[1], b.b[1])), ...q.pecas.map((p) => p.p[1] + (p.d.altura || p.d.diametro || 0.1))), baixo = (q) => Math.min(9, ...q.barras.map((b) => Math.min(b.a[1], b.b[1])), ...q.pecas.map((p) => p.p[1])), planta = Math.max(x.x1 - x.x0, x.z1 - x.z0) * 0.42;
    const pr = new Projetor(28, 24), marcas = []; let chao = 0; for (const q of niveis) { const k = levanta(q, () => true, chao - baixo(q)); poeNo(pr, k); for (const p of k.pecas) marcas.push([p, [p.p[0], p.p[1] + (p.d.altura || p.d.diametro || 0.05) * (/^(portal|arco|passagem|tunel_[af])/.test(p.tipo) ? 0.97 : 0.55), p.p[2]]]); if (k.barras.length) marcas.push([{ marca: "tubos" }, k.barras[0].b]); chao += alto(q) - baixo(q) + planta; }
    f.texto(14, 47, "Explodido", { tam: 5, fonte: "t" }); const A = [36, 50, 112, 142], enc = pr.encaixe(...A), em = mira(enc); pr.desenhar(f, enc.ox, enc.oy, enc.k);
    const vistos = new Set(), al = marcas.filter(([p]) => !vistos.has(p.marca) && vistos.add(p.marca)).map(([p, o]) => ({ p, a: em(pr.p(o)) })).sort((a, b) => a.a[1] - b.a[1]), lados = [[], []]; al.forEach((q) => { const d = q.a[0] > A[0] + A[2] / 2 ? 1 : 0; lados[lados[d].length > lados[1 - d].length + 2 ? 1 - d : d].push(q); });
    lados.forEach((l, d) => { const passo = Math.min(9, 142 / Math.max(1, l.length)); let y = 48; l.forEach((q, n) => { y = Math.max(y + (n ? passo : 0), Math.min(q.a[1], 192 - (l.length - n) * passo)); const bx = d ? 156 : 24; f.linha(bx + (d ? -6.4 : 6.4), y, q.a[0], q.a[1], { cor: C.azul, esp: 0.18 }); f.circ(q.a[0], q.a[1], 0.6, { fundo: C.azul }); f.ret(bx - 6.4, y - 2.6, 12.8, 5.2, { fundo: "#ffffff", cor: C.azul, esp: 0.3, raio: 1.6 }); f.texto(bx, y + 1.15, q.p.marca, { tam: 2.8, fonte: "b", alinha: "m", cor: C.azul }); }); });
    // montado e em planta, com a medida
    f.texto(172, 47, "Montado", { tam: 5, fonte: "t" }); const mo = poeNo(new Projetor(28, 22), { barras: T, pecas: P }), k2 = mo.encaixe(174, 50, 104, 66); mo.desenhar(f, k2.ox, k2.oy, k2.k);
    f.texto(172, 124, "Em planta", { tam: 5, fonte: "t" }); const W = x.x1 - x.x0, D = x.z1 - x.z0, es = escalaPara(W, D, 82, 50), k = 1000 / es, ox = 190 + (84 - W * k) / 2 - x.x0 * k, oy = 138 + (52 - D * k) / 2 - x.z0 * k; f.texto(206, 124, `escala 1:${es}`, { tam: 2.6, cor: C.cinza }); f.ret(ox + x.x0 * k, oy + x.z0 * k, W * k, D * k, { fundo: "#f4f6f8", cor: C.cinza, esp: 0.2, traco: [1.4, 1] });
    const cima = poeNo(new Projetor(0, 90), { barras: [], pecas: P.map((p) => ({ ...p, cor: hexa(p.cor) ? claro(p.cor, 0.35) : p.cor })) }); cima.desenhar(f, ox, oy, k); for (const b of m.bases.filter((b) => b.x > x.x0 - 0.02 && b.x < x.x1 + 0.02 && b.z > x.z0 - 0.02 && b.z < x.z1 + 0.02)) { const h = Math.max(0.9, 0.045 * k); f.ret(ox + b.x * k - h, oy + b.z * k - h, 2 * h, 2 * h, { fundo: "#ffffff", cor: C.vermelho, esp: 0.35 }); }
    cadeia(f, "x", [0, W], (q) => ox + (x.x0 + q) * k, oy + x.z0 * k - 3, { tam: 3 }); cadeia(f, "z", [0, D], (q) => oy + (x.z0 + q) * k, ox + x.x0 * k - 3, { tam: 3 });
    // o que é, em palavras
    let y = 47; const tx = 290, tw = 116; for (const [t, s, n] of [["O que acontece", v.faz, 3], ["O que a criança faz", v.como, 4], ["O mecanismo", v.mecanismo, 7]]) if (s) { f.texto(tx, y, t, { tam: 3.8, fonte: "b", cor: C.azul }); y = curto(f, tx, y + 5.4, tw, s, n, { tam: 3.1 }) + 3; }
    const carga = (m.cargas || []).find((q) => q.bloco === i), fim = [mec && mec.motor ? AVISO_MECANICO : "", esc ? AVISO_ESCULTURAL : "", carga && carga.movel ? `No cálculo, ${carga.gira.toLowerCase()} entrou como carga móvel de ${br(carga.movel, 1)} kN.` : ""].filter(Boolean), alturaDoFim = fim.length ? fim.reduce((s, t) => s + quebrar(t, tw - 8, 2.9, "b").length * 4.9 + 1.4, 0) + 4 : 0, limite = 193 - alturaDoFim;
    if (mec && mec.motor && y < limite - 18) { f.texto(tx, y, "Proteção de quem brinca", { tam: 3.8, fonte: "b", cor: C.azul }); y += 5.4; for (const t of mec.protecao) { if (y + quebrar(t, tw - 4, 2.8).length * 4.8 > limite) break; y = marcador(f, tx, y, tw, [t], { tam: 2.8 }); } y += 1; }
    if (fim.length) { f.ret(tx, limite, tw, alturaDoFim, { fundo: "#fbf0dc", raio: 1.5 }); let q = limite + 5.6; for (const t of fim) q = f.paragrafo(tx + 4, q, tw - 8, t, { tam: 2.9, fonte: "b", cor: C.marrom, entre: 4.38 }) + 1.4; }
    // as peças
    const L = new Map(); for (const p of P) { const q = L.get(p.marca) || { p, n: 0 }; q.n++; L.set(p.marca, q); } const ls = [...L.values()].sort((a, b) => b.p.ficha.peso - a.p.ficha.peso).map(({ p, n }) => [p.marca, p.nome, p.medida, n, `${p.ficha.nome}, ${p.ficha.esp}`, br(p.ficha.peso, p.ficha.peso < 10 ? 1 : 0), p.ficha.prende]); if (T.length) ls.unshift([porMarca(T).map((q) => q.marca).slice(0, 3).join(" ") + (porMarca(T).length > 3 ? "…" : ""), "Tubos da estrutura", `${nomeDoTubo(m.criterios)}, ${br(T.reduce((s, b) => s + b.corte, 0), 1)} m`, T.length, "Aço soldado e pintado a pó", br((T.reduce((s, b) => s + b.corte, 0) * m.calculo.secao.peso) / T.length, 1), "Sapata no piso; medidas na folha da estrutura e no plano de corte."]);
    const cols = [{ t: "MARCA", w: 18, b: 1 }, { t: "PEÇA", w: 48, b: 1 }, { t: "MEDIDA (cm)", w: 63 }, { t: "QTD", w: 11, a: "d" }, { t: "MATERIAL (a confirmar)", w: 108 }, { t: "kg CADA", w: 18, a: "d" }, { t: "COMO PRENDE", w: 126 }], op = ls.length > 9 ? { alt: 5, tam: 2.7 } : { alt: 6.2, tam: 3.1 }, vao = cabem(cols, ls, 84, op), menor = vao < ls.length ? { alt: 5, tam: 2.7 } : op, n = cabem(cols, ls, 84, menor); tabela(f, 14, 198, cols, ls.slice(0, n), menor);
    if (ls.length > n) f.texto(406, 196, `e mais ${ls.length - n} na folha de peças`, { tam: 2.6, alinha: "d", cor: C.cinza });
  }
  return folhas;
}

/* ---------------------------------------------------------------- o esqueleto e as marcas dos tubos */
export function folhasEsqueleto(ctx, e) {
  const m = e.modelo, com = m.modulos.map((x, i) => ({ x, i, T: m.barras.filter(doBloco(i)) })).filter((q) => q.T.length), folhas = [], POR = 4;
  for (let n = 0; n < com.length; n += POR) {
    const f = folha(ctx, "Estrutura e marcas dos tubos", `${e.codigo} · ${e.nome} · C pé, T travessa · tubo ${nomeDoTubo(m.criterios)} (a confirmar) · cotas em centímetros`, { grupo: e.codigo }), l = com.slice(n, n + POR), w = l.length === 1 ? 392 : 193, h = l.length <= 2 ? 236 : 116; folhas.push(f);
    l.forEach(({ i, T }, j) => {
      const x0 = 14 + (j % 2) * 199, y0 = 42 + Math.floor(j / 2) * 120, pr = poeNo(new Projetor(32, 26), { barras: T.map((b) => ({ ...b, cor: b.papel === "travessa" ? "#5b7da3" : "#3b4652" })), pecas: [] }); f.linha(x0, y0, x0 + w, y0, { cor: C.azul, esp: 0.45 }); f.texto(x0, y0 + 8, `${i + 1} · ${nomeDo(m, i)}`, { tam: 4.4, fonte: "b" });
      const tw = 74, enc = pr.encaixe(x0 + 6, y0 + 16, w - tw - 16, h - 24), em = mira(enc); pr.desenhar(f, enc.ox, enc.oy, enc.k); const postos = [], poe = (px, py, t, cor) => { const lw = larguraDo(t, 2.4, "b") + 1.6; let q = null; for (const [dx, dy] of [[0, 0], [0, -4], [0, 4], [6, 0], [-6, 0], [6, -4], [-6, -4], [6, 4], [-6, 4], [0, -8], [0, 8]]) { const r = [px + dx - lw / 2, py + dy - 2.2, lw, 3.9]; if (!postos.some((o) => r[0] < o[0] + o[2] && r[0] + r[2] > o[0] && r[1] < o[1] + o[3] && r[1] + r[3] > o[1])) { q = r; break; } } if (!q) return; postos.push(q); f.ret(...q, { fundo: "#ffffff", cor, esp: 0.15, raio: 0.7 }); f.texto(q[0] + lw / 2, q[1] + 3, t, { tam: 2.4, fonte: "b", alinha: "m", cor }); };
      for (const b of T.filter((b) => b.papel !== "travessa")) { const p = em(pr.p(b.a)); poe(p[0], p[1] + 3.4, b.no, C.vermelho); } for (const b of T.filter((b) => b.papel === "travessa").sort((p, q) => q.eixo - p.eixo)) { const p = em(pr.p([0, 1, 2].map((k) => (b.a[k] + b.b[k]) / 2))); poe(...p, b.marca, C.azul); }
      const pes = m.bases.filter((b) => b.eixo.startsWith(`${i + 1}.`)), X0 = (m.malha || m.caixa).x0, Z0 = (m.malha || m.caixa).z0, tx = x0 + w - tw, y = tabela(f, tx, y0 + 12, [{ t: "TUBO", w: 16, b: 1 }, { t: "PEÇA", w: 24 }, { t: "CORTE", w: 20, a: "d" }, { t: "QTD", w: 14, a: "d" }], porMarca(T).map((q) => [q.marca, q.nome, q.medida.replace("corte ", ""), q.qtd]), { alt: 4.6, tam: 2.5 });
      const cabe = Math.floor((y0 + h - y - 12) / 4.6); if (cabe > 1) tabela(f, tx, y + 4, [{ t: "PÉ", w: 16, b: 1 }, { t: "X", w: 20, a: "d" }, { t: "Y", w: 20, a: "d" }, { t: "ALT.", w: 18, a: "d" }], pes.slice(0, cabe).map((b) => [b.eixo, cm(b.x - X0), cm(b.z - Z0), cm(b.altura)]), { alt: 4.6, tam: 2.5 });
    });
    f.texto(14, 281.5, `X e Y dos pés: do canto ${m.eixosX[0].nome}${m.eixosZ[0].nome} da malha (atrás, à esquerda) até o centro do pé. Sapata de 150 × 150 × 8 mm em cada um.`, { tam: 2.6, cor: C.cinza });
  }
  return folhas;
}

/* ---------------------------------------------------------------- como se faz cada material */
export function folhasMateriais(ctx, e) {
  const m = e.modelo, usa = Object.keys(MATERIAIS).map((k) => ({ M: MATERIAIS[k], P: m.pecas.filter((p) => p.ficha.material === k) })).filter((q) => q.P.length), folhas = [], POR = 6;
  for (let n = 0; n < usa.length; n += POR) {
    const f = folha(ctx, "Como se faz cada material", `${e.codigo} · ${e.nome} · espessuras e camadas de partida, a confirmar pela fábrica e pelo engenheiro`, { grupo: e.codigo }); folhas.push(f);
    const G = 3.2; usa.slice(n, n + POR).forEach(({ M, P }, j) => {
      const x = 14 + (j % 3) * 133, y0 = 43 + Math.floor(j / 3) * 120, w = 126, kg = P.reduce((s, p) => s + p.ficha.peso, 0), maiorP = Math.max(...P.map((p) => p.ficha.peso / p.ficha.partes)), sup = P.reduce((s, p) => s + p.ficha.superficie, 0), vol = P.reduce((s, p) => s + p.ficha.volume, 0);
      f.linha(x, y0, x + w, y0, { cor: C.azul, esp: 0.5 }); let y = y0 + 7.4; for (const t of quebrar(M.nome, w, 4.4, "b")) { f.texto(x, y, t, { tam: 4.4, fonte: "b" }); y += 6; } y = f.paragrafo(x, y, w, M.esp.charAt(0).toUpperCase() + M.esp.slice(1) + ".", { tam: G, cor: C.cinza }) + 0.6;
      y = f.paragrafo(x, y, w, `${sup ? `${br(sup, 1)} m²` : `${br(vol, 2)} m³`} · cerca de ${Math.round(kg)} kg${M.etapa ? ` · maior parte: ${Math.max(1, Math.round(maiorP))} kg, ${quemCarrega(maiorP)}` : ""}`, { tam: G, fonte: "b", cor: C.marrom }) + 0.8;
      const juntas = new Map(); for (const q of porMarca(P)) { const v = juntas.get(q.nome) || []; v.push(q.qtd > 1 ? `${q.marca} (${q.qtd})` : q.marca); juntas.set(q.nome, v); } y = curto(f, x, y, w, [...juntas].map(([k, v]) => `${k}: ${v.join(", ")}`).join(" · "), 4, { tam: 3 }) + 1.6;
      for (const [t, it] of [["Fazer", M.como], ["Conferir", M.conferir]]) { f.texto(x, y, t, { tam: G + 0.2, fonte: "b", cor: C.azul }); y = marcador(f, x, y + 5.2, w, it, { tam: G }) + 1.2; }
    });
  }
  return folhas;
}

/* ---------------------------------------------------------------- mecanismos e elétrica */
export function folhasMecanismos(ctx, e) {
  const m = e.modelo, l = m.mecanismos || [], E = m.energia; if (!l.length || !E) return [];
  const f = folha(ctx, "Mecanismos e elétrica", "", { grupo: e.codigo, direita: [`${l.filter((k) => k.motor).length} com motor ou soprador`, `${E.pontos.length} pontos de energia`] }), { em, esc } = plantaDoMundo(f, e, [24, 50, 176, 134], { neutra: true, cor: (q, i) => { const k = l.find((o) => o.i === i); return !k ? "#f1f3f5" : k.motor ? "#ffd9c2" : k.energia ? "#fff1c4" : "#dfeadd"; } });
  f.texto(19, 35.2, `${e.codigo} · ${e.nome} · A3 em escala 1:${esc} · laranja: motor ou soprador; amarelo: só luz; verde: mexe na mão ou na mola`, { tam: 3.2, cor: C.cinza });
  for (const p of E.pontos) f.poli(p.rota.map((v) => em(...v)), { cor: C.vermelho, esp: 0.45, traco: [2, 1] });
  for (const p of E.pontos) { const q = em(...p.ponto); f.circ(q[0], q[1], 1.5, { fundo: C.vermelho, cor: "#ffffff", esp: 0.2 }); if (p.motor) { const r = em(p.x, p.z); f.circ(r[0] + 6.2, r[1], 2.1, { fundo: "#ffffff", cor: C.vermelho, esp: 0.5 }); f.texto(r[0] + 6.2, r[1] + 1.05, "M", { tam: 2.3, fonte: "b", alinha: "m", cor: C.vermelho }); } }
  m.modulos.forEach((q, i) => { const p = em((q.x0 + q.x1) / 2, (q.z0 + q.z1) / 2); bolha(f, p[0], p[1], String(i + 1), { r: 3.1, tam: 2.9, fundo: C.azul, cor: "#ffffff", letra: "#ffffff" }); });
  const q = em(E.quadro.x, E.quadro.z); f.ret(q[0] - 3.4, q[1] - 2.6, 6.8, 5.2, { fundo: C.tinta, cor: "#ffffff", esp: 0.2, raio: 0.6 }); f.texto(q[0], q[1] + 1.1, "QC", { tam: 2.6, fonte: "b", alinha: "m", cor: "#ffffff" }); f.circ(q[0], q[1] + 6, 2.3, { fundo: "#e01b22", cor: "#ffd23f", esp: 0.9 });
  [["quadro de comando com DR, fora do mar, ao lado da entrada", () => { f.ret(23, 193, 8, 5, { fundo: C.tinta, raio: 0.6 }); f.texto(27, 196.6, "QC", { tam: 2.6, fonte: "b", alinha: "m", cor: "#ffffff" }); }], ["botão de parada: desliga tudo o que se mexe, ao alcance do monitor", () => f.circ(27, 201.6, 2.2, { fundo: "#e01b22", cor: "#ffd23f", esp: 0.8 })], ["eletroduto por fora da borda; entra sob o piso, em linha reta", () => f.linha(23, 207.6, 31, 207.6, { cor: C.vermelho, esp: 0.45, traco: [2, 1] })], ["ponto de energia, com caixa que só abre com ferramenta", () => f.circ(27, 213.6, 1.5, { fundo: C.vermelho })]].forEach(([t, d], i) => { d(); f.texto(35, 196.7 + i * 6, t, { tam: 2.8 }); });
  // o que se mexe em cada um: a primeira coluna nesta folha, o resto na continuação
  const folhas = [f]; let g = f, X = 208, y = 53, W = 198; f.texto(208, 49, "O que se mexe", { tam: 5, fonte: "t" });
  for (const k of l) {
    const larg = W - 34, h = quebrar(k.mecanismo, larg, 2.7).length * 4.65 + 11; if (y + h > 280) { if (g !== f && X < 100) { X = 214; y = 46; } else { g = folha(ctx, "Mecanismos e elétrica (continuação)", `${e.codigo} · ${e.nome}`, { grupo: e.codigo }); folhas.push(g); X = 14; y = 46; W = 192; } }
    const pt = E.pontos.find((p) => p.i === k.i), cor = k.motor ? C.marrom : k.energia ? C.azul : C.verde; bolha(g, X + 3.4, y + 3.2, String(k.n), { r: 3.2, tam: 2.9, fundo: cor, cor, letra: "#ffffff" }); g.texto(X + 9, y + 4.6, k.nome, { tam: 3.5, fonte: "b" }); g.texto(X + W, y + 4.6, k.acoes.map((a) => NOME_DA_ACAO[a].toLowerCase()).join(" · ").replace("gira com motor · sopra", "gira e sopra"), { tam: 2.6, fonte: "b", alinha: "d", cor }); const fim = g.paragrafo(X + 9, y + 10, larg, k.mecanismo, { tam: 2.7, cor: "#1d2732", entre: 4.15 }); if (pt) g.texto(X + W, y + 10, `cabo: ${Math.ceil(pt.metros + pt.y)} m`, { tam: 2.7, alinha: "d", cor: C.cinza }); y = fim + 1; g.linha(X, y - 2.6, X + W, y - 2.6, { cor: "#dde2e7", esp: 0.1 });
  }
  const prot = [...new Set(l.filter((k) => k.motor).flatMap((k) => k.protecao).concat(l.flatMap((k) => k.protecao)))]; f.ret(14, 220, 188, 60, { fundo: "#fbf6ee", raio: 1.5 }); f.texto(18, 228, "Proteção das partes que se mexem", { tam: 4, fonte: "b" }); let py = 234.4; for (const t of prot) { if (py + quebrar(t, 176, 2.7).length * 4.65 + 0.7 > 272) break; py = marcador(f, 18, py, 180, [t], { tam: 2.7 }); } f.texto(18, 277, AVISO_MECANICO, { tam: 3.1, fonte: "b", cor: C.vermelho });
  return folhas;
}
