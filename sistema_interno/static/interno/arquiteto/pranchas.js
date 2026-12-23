/* ======================================================================
   AS PRANCHAS do projeto de execução (A3 deitado, na escala, em vetor).

   O padrão é o do exemplo que o dono mandou: cliente e local à esquerda,
   projeto e revisão à direita, o título grande, a escala por extenso, as
   cotas em cadeia (com a largura do perfil no meio da conta), os níveis e
   as notas embaixo, a régua e o número da folha. A perspectiva tem as
   chamadas com seta; cada processo da montagem tem o desenho dele, com o
   que entra naquela hora em cor e o que já estava em cinza.

   Só cálculo: entra o projeto, saem as folhas (papel.js), que viram SVG na
   tela e PDF para imprimir.
   ====================================================================== */
import { C, TONS, br, bolha, cabem, cadeia, chamadas, cm, escalaPara, folha, larguraDo, maior, marcador, nivel, notas, quebrar, regua, seta, tabela } from "./prancha-base.js";
import { Projetor, projetarModelo, claro, escuro } from "./axono.js";
import { prepararSala, corpoDe, cantos, itemDe, nomeDe, metros, lista as listaDo, APOIO, estimativa } from "./motor.js";
import { estruturasDo } from "./estruturas.js";
import { mm, porMarca, nomeDoTubo, recuoDe, NOMES_DOS_CRITERIOS, naoConferido, alturasDe } from "./execucao.js";
import { folhaExplodida, folhaLigacoes, folhaPlantaDoMundo, folhasEsqueleto, folhasFichas, folhasMateriais, folhasMecanismos, folhasNomes } from "./pranchas-mundo.js";
import { folhasAdesivagem, temAdesivagem } from "./pranchas-parede.js";

/* ---------------------------------------------------------------- o espaço inteiro */
const paraASala = (o, x, z) => { const c = Math.cos(((o.r || 0) * Math.PI) / 180), s = Math.sin(((o.r || 0) * Math.PI) / 180); return [o.x + x * c + z * s, o.z - x * s + z * c]; };
/** As peças de uma estrutura levadas para o lugar dela na sala. */
function noLugar(e) {
  const o = e.objeto, g = o.r || 0, v = ([x, y, z]) => { const p = paraASala(o, x, z); return [p[0], y + (o.y || 0), p[1]]; };
  return { barras: e.modelo.barras.map((b) => ({ ...b, id: e.codigo + b.id, a: v(b.a), b: v(b.b) })), pecas: e.modelo.pecas.map((p) => ({ ...p, id: e.codigo + p.id, p: v(p.p), r: (p.r || 0) + g })) };
}
const corDoObjeto = (o, ctx) => o.cor || (o.tipo === "apoio" ? "#cbb79a" : (itemDe(o.ref, ctx.catalogo) || {}).tipo === "grande" ? "#8fb8dc" : "#e8c26a");
function projetorDaSala(ctx, giro, altura, filtro) {
  const pr = new Projetor(giro, altura), sala = ctx.sala;
  if (altura > 5) pr.face(sala.contorno.map(([x, z]) => [x, -0.02, z]), "#e9e6dc", { frente: -50 });
  if (altura > 5) for (const [a, b] of sala.muros) {
    // só as paredes do fundo (as da frente taparam a vista): as que olham para quem vê
    const l = sala.lados.find((s) => Math.abs((a[0] - s.a[0]) * s.n[0] + (a[1] - s.a[1]) * s.n[1]) < 0.01 && Math.abs((b[0] - s.a[0]) * s.n[0] + (b[1] - s.a[1]) * s.n[1]) < 0.01);
    if (!l) continue;
    const frente = l.n[0] * pr.olho[0] + l.n[1] * pr.olho[2] > 0.05, h = frente ? Math.min(sala.pe, 2.4) : 0.12;
    pr.face([[a[0], 0, a[1]], [b[0], 0, b[1]], [b[0], h, b[1]], [a[0], h, a[1]]], frente ? "#f4f2ea" : "#d8d4c6", { frente: frente ? -40 : 0, linha: "#b4ae9c" });
  }
  for (const { o } of sala.obstaculos) pr.volume(o.x, 0, o.z, o.r || 0, o.w, o.d, Math.min(sala.pe, 2.4), "#c9ccd1");
  for (const o of ctx.soltos) if (!filtro || filtro(o)) pr.volume(o.x, o.y || 0, o.z, o.r || 0, o.w, o.d, o.h || 1, corDoObjeto(o, ctx));
  for (const e of ctx.estruturas) { if (filtro && !filtro(e.objeto, e)) continue; const n = noLugar(e); for (const b of n.barras) pr.barra(b); for (const p of n.pecas) pr.peca(p); }
  return pr;
}

/** O desenho no meio da folha: a foto do 3D quando ela veio (`foto`: { bytes, w, h, em }), senão o desenho em linha. Devolve `alvo(p)`: o ponto no papel. */
function ilustrar(f, foto, [x, y, w, h], projetor) {
  if (foto) { const k = Math.min(w / foto.w, h / foto.h), ox = x + (w - foto.w * k) / 2, oy = y + (h - foto.h * k) / 2; f.imagem(ox, oy, foto.w * k, foto.h * k, foto.bytes, foto.w, foto.h); return (p) => { const q = foto.em(p); return { px: ox + q[0] * k, py: oy + q[1] * k }; }; }
  const pr = projetor(), k = pr.encaixe(x, y, w, h); pr.desenhar(f, k.ox, k.oy, k.k); return (p) => { const q = pr.p(p); return { px: k.ox + q[0] * k.k, py: k.oy + q[1] * k.k }; };
}
function folhaPerspectiva(ctx) {
  const f = folha(ctx, ctx.projeto.nome || "Projeto", "Perspectiva do espaço com a identificação de cada parte", { direita: [`${metros(ctx.sala.area)} m²`, `${metros(ctx.sala.x1 - ctx.sala.x0)} × ${metros(ctx.sala.z1 - ctx.sala.z0)} m`, `Pé-direito de ${metros(ctx.sala.pe)} m`] });
  const area = { x: 14, y: 42, w: 392, h: 158, larg: 62 };
  const alvo = ilustrar(f, ctx.fotos.sala, [area.x + area.larg + 12, area.y + 2, area.w - 2 * area.larg - 24, area.h - 4], () => projetorDaSala(ctx, 34, 38)), itens = [];
  for (const e of ctx.estruturas.slice(0, 6)) itens.push({ titulo: `${e.codigo} · ${e.nome}`, linhas: [e.objeto.w ? `${metros(e.objeto.w)} × ${metros(e.objeto.d)} m, ${alturasDe(e.modelo, (v) => metros(v) + " m").join(", ")}.` : `Altura ${metros(e.modelo.caixa.h)} m.`, e.modelo.modulos.length ? [...new Set(e.modelo.modulos.map((x) => x.nome))].slice(0, 4).join(", ") + "." : ""].filter(Boolean), ...alvo([e.objeto.x, e.modelo.caixa.h * 0.55, e.objeto.z]) });
  const maquinas = ctx.soltos.filter((o) => o.tipo === "item"), faz = ctx.soltos.filter((o) => o.tipo === "apoio" && (APOIO[o.apoio] || {}).grupo === "fazdeconta"), centro = (l) => { const m = [l.reduce((s, o) => s + o.x, 0) / l.length, l.reduce((s, o) => s + o.z, 0) / l.length]; return l.reduce((a, o) => (Math.hypot(o.x - m[0], o.z - m[1]) < Math.hypot(a.x - m[0], a.z - m[1]) ? o : a), l[0]); };
  if (maquinas.length) { const o = centro(maquinas); itens.push({ titulo: "Eletrônicos e máquinas", linhas: [`${maquinas.length} ${maquinas.length > 1 ? "máquinas" : "máquina"}, de ${new Set(maquinas.map((m) => m.ref || m.nome)).size} modelos.`, "Lugar de cada uma na planta de locação."], ...alvo([o.x, (o.h || 1) * 0.8, o.z]) }); }
  if (faz.length) { const o = centro(faz); itens.push({ titulo: "Faz de conta", linhas: [faz.map((q) => nomeDe(q, ctx.catalogo)).filter((v, i, a) => a.indexOf(v) === i).slice(0, 4).join(", ") + "."], ...alvo([o.x, o.h * 0.8, o.z]) }); }
  const rec = ctx.soltos.find((o) => o.apoio === "recepcao"); if (rec) itens.push({ titulo: "Recepção", linhas: ["Junto da entrada, com vista para as áreas."], ...alvo([rec.x, rec.h, rec.z]) });
  chamadas(f, area, itens);
  f.linha(14, 206, 406, 206, { cor: C.fio });
  const q = listaDo(ctx.doc, ctx.catalogo), col = [[], [], []]; let n = 0;
  for (const g of [...new Set(q.map((l) => l.grupo))]) { const ls = q.filter((l) => l.grupo === g); col[Math.min(2, Math.floor(n / Math.max(1, (q.length + 4) / 3)))].push([g, ls]); n += ls.length + 1; }
  f.texto(14, 214, "O que entra", { tam: 5, fonte: "t" });
  col.forEach((gr, i) => { let y = 221; for (const [g, ls] of gr) { f.texto(14 + i * 92, y, g, { tam: 2.9, fonte: "b", cor: C.azul }); y += 4.2; for (const l of ls) { if (y > 280) break; let t = `${l.qtd} × ${l.nome}`; while (larguraDo(t, 2.6) > 60) t = t.slice(0, -2) + "…"; f.texto(14 + i * 92, y, t, { tam: 2.6 }); f.texto(14 + i * 92 + 87, y, l.medida.split(" · ")[0], { tam: 2.3, cor: C.cinza, alinha: "d" }); y += 3.9; } y += 1.8; } });
  f.linha(290, 210, 290, 280, { cor: C.fio });
  f.texto(296, 214, "Folhas deste projeto", { tam: 5, fonte: "t" });
  f.indiceEm = [296, 220];
  if (ctx.imagem) { const im = ctx.imagem, w = 96, h = Math.min(30, (w * im.h) / im.w); f.imagemEm = [310, 40, w, h]; }
  return f;
}
function folhaDaImagem(ctx) {
  const f = folha(ctx, "Imagem do projeto", "Imagem gerada do modelo 3D · cores e texturas de referência · os objetos marcados na locação são meramente ilustrativos"), im = ctx.imagem;
  const k = Math.min(392 / im.w, 236 / im.h);
  f.imagem(14 + (392 - im.w * k) / 2, 41, im.w * k, im.h * k, im.bytes, im.w, im.h);
  return f;
}

/** O desenho em planta de tudo, na escala. Devolve { em: (x, z) => [px, py] }. */
function plantaDaSala(f, ctx, x, y, w, h, op = {}) {
  const s = ctx.sala, esc = escalaPara(s.x1 - s.x0 + 0.4, s.z1 - s.z0 + 0.4, w, h), k = 1000 / esc, ox = x + (w - (s.x1 - s.x0) * k) / 2 - s.x0 * k, oy = y + (h - (s.z1 - s.z0) * k) / 2 - s.z0 * k, em = (a, b) => [ox + a * k, oy + b * k];
  f.poli(s.contorno.map((p) => em(...p)), { fechar: true, fundo: "#fbfaf6" });
  for (const e of ctx.estruturas) {
    const o = e.objeto, c = e.modelo.caixa, q = [[c.x0, c.z0], [c.x1, c.z0], [c.x1, c.z1], [c.x0, c.z1]].map((p) => em(...paraASala(o, ...p)));
    f.poli(q, { fechar: true, fundo: "#eaf1f7", cor: C.azul, esp: 0.25 });
    for (const m of e.modelo.modulos) f.poli([[m.x0, m.z0], [m.x1, m.z0], [m.x1, m.z1], [m.x0, m.z1]].map((p) => em(...paraASala(o, ...p))), { fechar: true, cor: "#8fb0cc", esp: 0.12, fundo: "#dbe8f3" });
    for (const b of e.modelo.bases) { const p = em(...paraASala(o, b.x, b.z)); f.ret(p[0] - 0.06 * k, p[1] - 0.06 * k, 0.12 * k, 0.12 * k, { fundo: "#ffffff", cor: C.tinta, esp: 0.12 }); }
  }
  for (const [i, o] of ctx.soltos.entries()) {
    const q = cantos(corpoDe(o)).map((p) => em(...p)), alto = (o.y || 0) > 2;
    f.poli(q, { fechar: true, fundo: alto ? null : o.tipo === "item" ? "#fbf0d2" : "#efe7db", cor: C.tinta, esp: 0.18, traco: alto ? [1, 0.8] : null });
    if (!alto && o.tipo !== "peca") f.linha(...em(...paraASala(o, -o.w / 2, o.d / 2)), ...em(...paraASala(o, o.w / 2, o.d / 2)), { cor: C.marrom, esp: 0.5 });
    if (op.numeros && !alto) { const p = em(o.x, o.z), t = String(ctx.numeroDe.get(o.id) ?? i + 1), r = Math.min(2.6, Math.max(1.5, Math.min(o.w, o.d) * k * 0.42)); bolha(f, p[0], p[1], t, { r, tam: r * 1.05 }); }
  }
  for (const m of s.muros) { const a = em(...m[0]), b = em(...m[1]), l = s.lados.find((q) => Math.abs((m[0][0] - q.a[0]) * q.n[0] + (m[0][1] - q.a[1]) * q.n[1]) < 0.01 && Math.abs((m[1][0] - q.a[0]) * q.n[0] + (m[1][1] - q.a[1]) * q.n[1]) < 0.01), n = l ? l.n : [0, 0], e = Math.max(1, 0.15 * k); f.poli([a, b, [b[0] - n[0] * e, b[1] - n[1] * e], [a[0] - n[0] * e, a[1] - n[1] * e]], { fechar: true, fundo: l && l.tipo === "vidro" ? "#bfe0ee" : "#5b6673", cor: C.tinta, esp: 0.12 }); }
  for (const l of s.lados) if (l.tipo === "aberto") f.linha(...em(...l.a), ...em(...l.b), { cor: C.cinza, esp: 0.2, traco: [2, 1.4] });
  for (const p of s.portas) { const a = em(...p.meio), n = p.lado.n, t = p.tipo === "saida" ? "Saída" : "Entrada"; seta(f, a[0] - n[0] * 9, a[1] - n[1] * 9, a[0] + n[0] * 3, a[1] + n[1] * 3, { cor: C.verde, esp: 0.6, ponta: 2.6 }); f.texto(a[0] - n[0] * 11.5, a[1] - n[1] * 11.5 + 1, `${t} ${cm(p.largura)}`, { tam: 2.6, fonte: "b", cor: C.verde, alinha: "m" }); }
  for (const { o, q } of s.obstaculos) f.poli(cantos(q).map((p) => em(...p)), { fechar: true, fundo: "#8c96a1", cor: C.tinta, esp: 0.15 });
  for (const e of ctx.estruturas) { const p = em(e.objeto.x, e.objeto.z); f.ret(p[0] - 5, p[1] - 3, 10, 6, { fundo: "#ffffff", cor: C.azul, esp: 0.25, raio: 1.5 }); f.texto(p[0], p[1] + 1.2, e.codigo, { tam: 3.4, fonte: "b", alinha: "m", cor: C.azul }); }
  return { em, esc, k };
}
function folhasLocacao(ctx) {
  const s = ctx.sala, folhas = [], f = folha(ctx, "Planta de locação", "", { direita: [`${metros(s.area)} m²`, `Pé-direito ${metros(s.pe)} m`] });
  const { em, esc, k } = plantaDaSala(f, ctx, 34, 60, 226, 196, { numeros: true });
  f.ops.find((o) => o.k === "t" && o.y === 34.8);
  f.texto(19, 35.2, `A3 em escala 1:${esc} · cotas em centímetros · posições medidas a partir da origem (canto de cima, à esquerda)`, { tam: 3.1, cor: C.cinza });
  const unicos = (v) => [...new Set(v.map((n) => Math.round(n * 1000) / 1000))].sort((a, b) => a - b).filter((n, i, a) => !i || n - a[i - 1] > 0.05), xs = unicos(s.contorno.map((p) => p[0])), zs = unicos(s.contorno.map((p) => p[1]));
  const topo = em(0, s.z0)[1], esq = em(s.x0, 0)[0], cortesX = unicos(xs.concat(s.portas.filter((p) => Math.abs(p.lado.u[1]) < 0.01).flatMap((p) => [p.de[0], p.ate[0]])));
  cadeia(f, "x", [xs[0], xs[xs.length - 1]], (v) => em(v, 0)[0], topo - 12, { tam: 3, fonte: "b" }); if (cortesX.length > 2) cadeia(f, "x", cortesX, (v) => em(v, 0)[0], topo - 6.5);
  cadeia(f, "z", [zs[0], zs[zs.length - 1]], (v) => em(0, v)[1], esq - 12, { tam: 3, fonte: "b" }); if (zs.length > 2) cadeia(f, "z", zs, (v) => em(0, v)[1], esq - 6.5);
  const o0 = em(s.x0, s.z0); f.circ(o0[0], o0[1], 1.6, { cor: C.vermelho, esp: 0.4 }); f.texto(o0[0] - 3, o0[1] - 2.5, "0,0", { tam: 2.6, fonte: "b", cor: C.vermelho, alinha: "d" });
  regua(f, 34, 272, esc);
  f.texto(120, 273.5, "O traço marrom é a frente de cada item (o lado de quem usa).", { tam: 2.5, cor: C.cinza }); f.texto(120, 277.2, "Corredor mínimo de 120 cm até cada item.", { tam: 2.5, cor: C.cinza });
  void k;
  const cols = [{ t: "Nº", w: 8, a: "m", b: 1 }, { t: "ITEM", w: 52 }, { t: "L × P × A", w: 30, a: "d" }, { t: "X", w: 15, a: "d" }, { t: "Y", w: 15, a: "d" }, { t: "GIRO", w: 11, a: "d" }];
  const linhas = ctx.estruturas.map((e) => [e.codigo, e.nome, `${cm(e.objeto.w || e.modelo.caixa.x1 - e.modelo.caixa.x0)} × ${cm(e.objeto.d || e.modelo.caixa.z1 - e.modelo.caixa.z0)} × ${cm(e.modelo.caixa.h)}`, cm(e.objeto.x - s.x0), cm(e.objeto.z - s.z0), `${Math.round(e.objeto.r || 0)}°`])
    .concat(ctx.soltos.filter((o) => o.tipo !== "peca").map((o) => [ctx.numeroDe.get(o.id), nomeDe(o, ctx.catalogo) + (ilustrativo(o, ctx) ? " *" : ""), `${cm(o.w)} × ${cm(o.d)} × ${cm(o.h)}`, cm(o.x - s.x0), cm(o.z - s.z0), `${Math.round(o.r || 0)}°`]));
  const daFoto = ctx.soltos.filter((o) => o.tipo === "item" && estimativa(itemDe(o.ref, ctx.catalogo))).map((o) => ctx.numeroDe.get(o.id)), vestidas = ctx.estruturas.filter((e) => e.modelo.alturas.fachada), sobra = +!!vestidas.length + +!!daFoto.length, POR = 45 - sobra, nota = `X e Y: do ponto 0,0 até o meio do item. * Objeto 3D meramente ilustrativo; a medida é a do cadastro.${daFoto.length ? ` Medida estimada, conferir na máquina: ${daFoto.join(", ")}.` : ""}${vestidas.length ? ` A altura é a do ponto mais alto, com a fachada; só a estrutura: ${vestidas.map((e) => `${e.codigo} ${cm(e.modelo.alturas.estrutura)}`).join(", ")}.` : ""}`;
  tabela(f, 275, 44, cols, linhas.slice(0, POR)); f.paragrafo(275, 279 - 4 * sobra, 131, nota, { tam: 2.2, cor: C.cinza });
  folhas.push(f);
  for (let i = POR; i < linhas.length; i += 3 * POR) { const g = folha(ctx, "Tabela de locação (continuação)", nota); [0, 1, 2].forEach((c) => { const l = linhas.slice(i + c * POR, i + (c + 1) * POR); if (l.length) tabela(g, 14 + c * 132, 42, cols, l); }); folhas.push(g); }
  return folhas;
}
const ilustrativo = (o, ctx) => o.tipo === "item" ? !(itemDe(o.ref, ctx.catalogo) || {}).modelo : o.tipo === "criado";

function folhasEletrica(ctx) {
  const itens = ctx.soltos.filter((o) => o.tipo === "item" || o.tipo === "criado" || o.apoio === "totem" || o.apoio === "recepcao");
  if (!itens.length) return [];
  const s = ctx.sala, f = folha(ctx, "Pontos de energia", "", { direita: [`${itens.length} pontos`, "Potência a confirmar na placa de cada máquina"] });
  const { em, esc } = plantaDaSala(f, ctx, 24, 48, 236, 212);
  f.texto(19, 35.2, `A3 em escala 1:${esc} · um ponto atrás de cada máquina`, { tam: 3.1, cor: C.cinza });
  const linhas = [];
  itens.forEach((o, i) => { const p = paraASala(o, 0, -o.d / 2 - 0.05), q = em(...p); f.circ(q[0], q[1], 1.5, { fundo: C.vermelho, cor: "#ffffff", esp: 0.2 }); f.texto(q[0] + 2, q[1] - 1.2, String(i + 1), { tam: 2.2, fonte: "b", cor: C.vermelho }); linhas.push([i + 1, nomeDe(o, ctx.catalogo), cm(p[0] - s.x0), cm(p[1] - s.z0), "", ""]); });
  regua(f, 34, 272, esc);
  tabela(f, 275, 44, [{ t: "PONTO", w: 13, a: "m", b: 1 }, { t: "ATENDE", w: 48 }, { t: "X", w: 15, a: "d" }, { t: "Y", w: 15, a: "d" }, { t: "TENSÃO", w: 18 }, { t: "POTÊNCIA", w: 22 }], linhas.slice(0, 36));
  notas(f, 275, 244, 131, "Antes de executar", ["Tensão e potência ficam em branco para preencher com a placa de cada máquina.", "Circuitos, disjuntores, DR e aterramento são do projeto elétrico do responsável técnico (NBR 5410).", linhas.length > 36 ? `*Os pontos 37 a ${linhas.length} seguem a numeração da planta.` : ""].filter(Boolean), { tam: 2.6 });
  return [f];
}
function folhasElevacoes(ctx) {
  const lados = ctx.sala.lados.filter((l) => l.L > 1.5).sort((a, b) => b.L - a.L).slice(0, 4).sort((a, b) => a.i - b.i), folhas = [];
  for (let i = 0; i < lados.length; i += 2) {
    const par = lados.slice(i, i + 2), f = folha(ctx, "Elevações das paredes", "", { direita: [`Pé-direito ${metros(ctx.sala.pe)} m`] });
    const esc = escalaPara(Math.max(...par.map((l) => l.L)) + 0.5, ctx.sala.pe + 0.3, 372, 88), k = 1000 / esc;
    f.texto(19, 35.2, `A3 em escala 1:${esc} · cotas em centímetros · o que está a até 3,5 m de cada parede`, { tam: 3.1, cor: C.cinza });
    par.forEach((l, j) => {
      // conta a beira do objeto, não o meio: um brinquedo grande encostado na parede também aparece
      const perto = (o) => { const cs = cantos(corpoDe(o)).map(([x, z]) => [(x - l.a[0]) * l.n[0] + (z - l.a[1]) * l.n[1], (x - l.a[0]) * l.u[0] + (z - l.a[1]) * l.u[1]]), d = Math.min(...cs.map((c) => c[0])); return d > -0.6 && d < 3.5 && Math.max(...cs.map((c) => c[1])) > 0 && Math.min(...cs.map((c) => c[1])) < l.L; };
      // de frente para a parede: quem olha está do lado de dentro
      const pr = projetorDaSala(ctx, l.r, 0, perto), meio = [(l.a[0] + l.b[0]) / 2, (l.a[1] + l.b[1]) / 2], c = pr.p([meio[0], 0, meio[1]]), chao = 146 + j * 116, ox = 210 - c[0] * k, oy = chao, W = l.L * k;
      f.ret(210 - W / 2, chao - ctx.sala.pe * k, W, ctx.sala.pe * k, { fundo: "#fbfaf6", cor: C.tinta, esp: 0.35 });
      for (const p of ctx.sala.portas) if (p.lado === l) { const q = pr.p([p.meio[0], 0, p.meio[1]])[0] * k + ox; f.ret(q - (p.largura * k) / 2, chao - Math.min(p.altura || 2.4, ctx.sala.pe) * k, p.largura * k, Math.min(p.altura || 2.4, ctx.sala.pe) * k, { fundo: "#ffffff", cor: C.verde, esp: 0.3 }); }
      f.recortar(210 - W / 2 - 1, chao - ctx.sala.pe * k - 1, W + 2, ctx.sala.pe * k + 2); pr.desenhar(f, ox, oy, k); f.soltar();
      // a porta por cima do desenho: o brinquedo na frente dela não a esconde
      for (const p of ctx.sala.portas) if (p.lado === l) { const q = pr.p([p.meio[0], 0, p.meio[1]])[0] * k + ox, alto = Math.min(p.altura || 2.4, ctx.sala.pe) * k, t = `${p.tipo === "saida" ? "Saída" : "Entrada"} ${cm(p.largura)}`, w = larguraDo(t, 3, "b") + 3; f.ret(q - (p.largura * k) / 2, chao - alto, p.largura * k, alto, { cor: C.verde, esp: 0.45, traco: [1.8, 1.2] }); f.ret(q - w / 2, chao - alto - 6, w, 5, { fundo: "#ffffff", cor: C.verde, esp: 0.2, raio: 1 }); f.texto(q, chao - alto - 2.4, t, { tam: 3, fonte: "b", alinha: "m", cor: C.verde }); }
      f.linha(210 - W / 2 - 4, chao, 210 + W / 2 + 4, chao, { esp: 0.5 });
      f.texto(210 - W / 2, chao - ctx.sala.pe * k - 5, `Parede ${l.i + 1}${l.tipo === "vidro" ? " (vidro)" : l.tipo === "aberto" ? " (aberta)" : ""}`, { tam: 4.3, fonte: "t" });
      cadeia(f, "x", [0, l.L], (v) => 210 - W / 2 + v * k, chao + 7, { tam: 2.8 }); cadeia(f, "z", [0, ctx.sala.pe], (v) => chao - ctx.sala.pe * k + v * k, 210 - W / 2 - 7, { tam: 2.8 });
    });
    folhas.push(f);
  }
  return folhas;
}

/* ---------------------------------------------------------------- uma estrutura */
const NOTA_DO_TIPO = { camas: "Uma cama por módulo, molas cobertas pela borda.", basquete: "Cama com parede de salto inclinada e cesta.", inclinada: "Paredes de salto nas duas pontas.", queimada: "Camas, paredes nas pontas e rede dos lados.", fosso: "Cubos de espuma de 20 cm até a borda.", rampa: "Corrida curta e trampolim que joga na espuma.", pulo: "Degraus até a plataforma e cama no fim.", escalada: "Agarras em toda a parede, espuma embaixo.", ninja: "Provas presas só na travessa do pórtico.", wipeout: "Motor no centro e dois braços macios.", cotonete: "Trave de espuma e dois cotonetes.", equilibrio: "Tronco redondo sobre a espuma.", radical: "Barra de macaco de ponta a ponta.", escorrega: "Degraus de um lado, descida do outro.", tirolesa: "Trilho alto, carrinho e chegada macia.", paredao: "Camas inclinadas lado a lado, moldura única.", obstaculo: "Pés de espuma em cima das divisas das camas.", tobespuma: "Escada alta com corrimão e descida na espuma.", trapezio: "Barra em duas cordas, presa na travessa do pórtico.", entrada: "Escada com corrimão até o piso elevado.", piscina: "Bolinhas até a beira da borda estofada.", torre: "Pisos com rede em todo lado aberto.", subida: "Meio piso em triângulo, um para cada lado, a cada meio andar.", cama: "Molas cobertas; saia estofada em volta.", rampa: "Rolos de espuma atravessados na descida.", roda: "Piso de ripas em curva, dentro do anel.", ondas: "Redes em onda, uma sobre a outra.", sacos: "Sacos pendurados na travessa de cima.", janela: "Painel com janela virado para a frente.", tunel: "Túnel de rede preso nas duas pontas.", rolos: "Rolos de espuma na altura do corpo.", espuma: "Cubos de espuma até a borda.", cubos: "Cubos de espuma até a borda.", campo: "Grama sintética, gols presos no chão e tela em volta.", loja: "Casinha de faz de conta com balcão e prateleira.", percurso: "Obstáculos de espuma presos no piso.", escorregador: "Pista em onda, com colchonete na saída.", piso: "Placa forrada com janela para fora.", redev: "Rede em V amarrada nas travessas de cima.", triangulos: "Triângulos de espuma pendurados.", almofadas: "Almofadas na vertical, para passar apertado.", varas: "Varas forradas penduradas na travessa.", toboga: "Tubo em espiral em volta do mastro.", redonda: "Discos de rede dentro do anel, um por degrau.", muro: "Redes em onda do chão ao topo." };
function folhaAnotada(ctx, e) {
  const m = e.modelo, c = m.caixa, f = folha(ctx, `${e.nome}`, `${e.codigo} · perspectiva com as partes identificadas`, { grupo: e.codigo, direita: [`${metros(c.x1 - c.x0)} × ${metros(c.z1 - c.z0)} m`, m.alturas.fachada ? `Estrutura ${metros(m.alturas.estrutura)} m · com a fachada ${metros(c.h)} m de altura` : `Altura de ${metros(c.h)} m`, (m.barras.length ? `${m.barras.length} tubos · ` : "") + `${m.pecas.length} peças`] });
  const area = { x: 14, y: 42, w: 392, h: 166, larg: 66 }, muda = m.modulos.length && m.modulos[0].tipo === "cama" ? 32 : 28, alvo = ilustrar(f, ctx.fotos[e.codigo], [area.x + area.larg + 6, area.y + 2, area.w - 2 * area.larg - 12, area.h - 4], () => projetarModelo(m, { giro: muda, altura: 24 })), itens = [], vistos = new Set();
  const chama = m.mundo ? [...m.modulos].sort((a, b) => (b.x1 - b.x0) * (b.z1 - b.z0) * b.topo - (a.x1 - a.x0) * (a.z1 - a.z0) * a.topo) : m.modulos;
  for (const x of chama) { if (vistos.has(x.nome) || itens.length >= (m.mundo ? 8 : 6)) continue; vistos.add(x.nome); if (m.mundo) { itens.push({ titulo: x.vida.nome, linhas: [`${metros(x.x1 - x.x0)} × ${metros(x.z1 - x.z0)} m`, x.vida.faz].filter(Boolean), ...alvo([(x.x0 + x.x1) / 2, x.topo * 0.72, (x.z0 + x.z1) / 2]) }); continue; } itens.push({ titulo: x.nome, linhas: [`${metros(x.x1 - x.x0)} × ${metros(x.z1 - x.z0)} m de eixo a eixo.`, NOTA_DO_TIPO[x.tipo] || ""].filter(Boolean), ...alvo([(x.x0 + x.x1) / 2, ["piscina", "cama", "espuma", "camas", "fosso"].includes(x.tipo) ? Math.min(0.9, x.topo) : x.topo * 0.8, x.z1]) }); }
  for (const [tipo, titulo] of [["toboga", "Tobogã"], ["escorregador", "Escorregador"], ["quadra", "Quadra"], ["escalada", "Escalada"], ["gol", "Gol"], ["tabela", "Tabela"], ["rede_volei", "Rede"], ["parede_curva", "Parede curva"], ["casinha", "Casinha"]]) { const p = m.pecas.find((q) => q.tipo === tipo); if (p && itens.length < 8 && !itens.some((i) => i.titulo.startsWith(titulo))) itens.push({ titulo, linhas: [`${p.marca}: ${p.medida} cm.`], ...alvo([p.p[0], p.p[1] + (p.d.altura || 1) * 0.6, p.p[2]]) }); }
  if (!m.modulos.length) for (const p of porMarca(m.pecas).slice(0, 6 - Math.min(3, itens.length))) { const q = m.pecas.find((x) => x.marca === p.marca); if (!itens.some((i) => i.titulo === p.nome)) itens.push({ titulo: p.nome, linhas: [`${p.qtd} × ${p.medida} cm.`], ...alvo([q.p[0], q.p[1] + (q.d.altura || 0.1) / 2, q.p[2]]) }); }
  chamadas(f, area, itens);
  f.linha(14, 213, 406, 213, { cor: C.fio });
  // as alturas de referência, como no exemplo
  f.texto(14, 221.5, "Alturas de referência", { tam: 5, fonte: "t" });
  const nv = niveisDe(m).filter((v, i, a) => !i || v - a[i - 1] > 0.06), y0 = 277, esc = Math.min(12, 46 / Math.max(1, c.h)); let ultimo = 1e9;
  nv.forEach((v) => { const y = y0 - v * esc; f.linha(18, y, 74, y, { esp: 0.3, cor: C.tinta }); if (ultimo - y > 3.4) { f.texto(76, y + 1, `${nivel(v)}  ${nomeDoNivel(m, v)}`, { tam: 2.6, cor: v === c.h || !v ? C.tinta : C.cinza, fonte: v === c.h || !v ? "b" : "h" }); ultimo = y; } });
  seta(f, 40, y0, 40, y0 - c.h * esc, { cor: C.azul }); f.texto(38, y0 - (c.h * esc) / 2, `${metros(c.h)} m`, { tam: 3.6, fonte: "b", cor: C.azul, gira: -90, alinha: "m" });
  f.linha(140, 218, 140, 279, { cor: C.fio });
  { f.texto(146, 221.5, "Como é", { tam: 5, fonte: "t" }); let y = 228; for (const t of m.regras) { if (y + quebrar(t, 122, 2.9).length * 4.98 > 283) break; y = f.paragrafo(146, y, 122, t, { tam: 2.9, cor: "#1d2732" }) + 0.9; } }
  f.linha(274, 218, 274, 279, { cor: C.fio });
  f.texto(280, 221.5, "Cores", { tam: 5, fonte: "t" });
  coresDo(m).slice(0, 12).forEach((x, i) => { const px = 280 + (i % 2) * 63, y = 226 + Math.floor(i / 2) * 9; f.ret(px, y, 9, 6.6, { fundo: x.cor, cor: C.fio, esp: 0.15, raio: 0.8 }); let t = x.nomes.map((n) => n.replace(" (2ª cor)", "")).filter((n, k, l) => l.indexOf(n) === k).slice(0, 2).join(", "); while (larguraDo(t, 2.3) > 51) t = t.slice(0, -2).trimEnd() + "…"; f.texto(px + 11, y + 2.7, t, { tam: 2.3 }); f.texto(px + 11, y + 6.4, x.cor.toUpperCase(), { tam: 2.2, cor: C.cinza }); });
  return f;
}
/** Os níveis que valem uma linha: no mundo, os pisos em que se anda (as travessas da subida vão na folha da estrutura). */
const niveisDe = (m) => (m.mundo ? [0, ...[...new Set(m.modulos.map((x) => (x.lv || [0])[0]))].filter((v) => v > 0.05).sort((a, b) => a - b), m.caixa.h] : m.alturas.fachada ? [0, ...m.lances.filter((v) => v < m.alturas.estrutura - 0.12), m.alturas.estrutura, ...(m.caixa.h - m.alturas.estrutura > 0.02 ? [m.caixa.h] : [])] : [0, ...m.lances, m.caixa.h]);
const nomeDoNivel = (m, v) => (v === 0 ? "piso pronto" : v === m.alturas.estrutura && m.alturas.fachada ? "topo da estrutura" : v === m.caixa.h ? (m.alturas.fachada ? "topo da fachada" : "topo") : !m.mundo ? "eixo da travessa" : v < 0.7 ? "topo das bolinhas" : "andar de cima");
function coresDo(m) {
  const mapa = new Map(), por = (cor, nome) => { if (!cor) return; const k = cor.toLowerCase(); if (!mapa.has(k)) mapa.set(k, { cor: k, nomes: [] }); if (!mapa.get(k).nomes.includes(nome)) mapa.get(k).nomes.push(nome); };
  for (const b of m.barras) por(b.cor, b.papel === "coluna" || b.papel === "pe" ? "Colunas" : "Travessas");
  for (const p of m.pecas) { if (p.tipo !== "rede") por(p.cor, p.nome); if (p.cor2 && p.tipo !== "rede") por(p.cor2, p.nome + " (2ª cor)"); }
  return [...mapa.values()];
}
/** A planta cotada, no estilo do exemplo. */
function folhaPlanta(ctx, e) {
  const m = e.modelo, c = m.caixa, W = c.x1 - c.x0, D = c.z1 - c.z0, aoLado = W / D < 1.9, esc = aoLado ? escalaPara(W, D, 214, 178) : escalaPara(W, D, 330, 132), k = 1000 / esc, f = folha(ctx, `Planta cotada`, `${e.codigo} · ${e.nome} · A3 em escala 1:${esc} · cotas em centímetros${m.bases.length ? ` · perfis de ${cm((m.barras.find((b) => b.papel === "coluna") || { dia: 0.12 }).dia)} cm, já com a espuma, incluídos nas cadeias` : ""}`, { grupo: e.codigo });
  const ox = (aoLado ? 152 : 216) - ((c.x0 + c.x1) / 2) * k, y1 = aoLado ? 74 + (184 - D * k) / 2 : 69 + (138 - D * k) / 2, oy = y1 - c.z0 * k, em = (x, z) => [ox + x * k, oy + z * k];
  const ret = (x0, z0, x1, z1, o) => f.ret(ox + x0 * k, oy + z0 * k, (x1 - x0) * k, (z1 - z0) * k, o);
  m.modulos.forEach((x, i) => ret(x.x0, x.z0, x.x1, x.z1, { fundo: { piscina: "#d8eaf6", cama: "#e6e0f2", espuma: "#f6e3e6", subida: "#f7edcf" }[x.tipo] || TONS[(i + 1) % TONS.length], cor: "#a9b7c4", esp: 0.15 }));
  if (!m.modulos.length) ret(c.x0, c.z0, c.x1, c.z1, { fundo: "#f4f6f8", cor: "#a9b7c4", esp: 0.15, traco: [1.5, 1] });
  // o que está no chão e as descidas, em planta
  const solto = !m.modulos.length, noChao = [...m.pecas].sort((a, b) => (b.pegada.x1 - b.pegada.x0) * (b.pegada.z1 - b.pegada.z0) - (a.pegada.x1 - a.pegada.x0) * (a.pegada.z1 - a.pegada.z0));
  for (const p of noChao) {
    const q = p.pegada, cor = claro(/^#[0-9a-f]{6}$/i.test(p.cor || "") ? p.cor : "#94a3b8", 0.55);
    if (["cama", "degraus_espuma", "espuma", "piscina_redonda", "quadra", "piso_eva", "escorregador", "tunel", "casinha", "rampa", "colchao", "escalada", "parede_curva", "degraus", "trave", "blocos_espuma"].concat(solto ? ["piscina", "arco", "cerca", "macaco", "argolas", "gol", "tabela", "painel", "cama_inclinada", "corda", "colmeia", "abaco", "rolos", "escada"] : []).includes(p.tipo) && (p.tipo !== "espuma" || solto)) ret(q.x0, q.z0, q.x1, q.z1, { fundo: cor, cor: escuro(cor, 0.5), esp: 0.15 });
    if (p.tipo === "cama") { const a = (q.x1 - q.x0) * 0.14, b = (q.z1 - q.z0) * 0.14; ret(q.x0 + a, q.z0 + b, q.x1 - a, q.z1 - b, { fundo: "#7d8894", cor: "#3b4652", esp: 0.15 }); }
    if (p.tipo === "meio_piso" && p.p[1] > m.lances[m.lances.length - 1] - 1.2) { const s = Math.sin((p.r * Math.PI) / 180), g = Math.cos((p.r * Math.PI) / 180), v = [[-1, -1], [1, -1], [-1, 1]].map(([a, b]) => { const lx = (a * p.d.largura) / 2, lz = (b * p.d.profundidade) / 2; return em(p.p[0] + lx * g + lz * s, p.p[2] - lx * s + lz * g); }); f.poli(v, { fechar: true, cor: C.marrom, esp: 0.18 }); }
    if (p.tipo === "toboga") { const pr = new Projetor(0, 90); pr.peca(p, (h) => claro(h || "#94a3b8", 0.45)); pr.desenhar(f, ox, oy, k); }
  }
  for (const b of m.barras) if (b.papel !== "coluna" && b.papel !== "pe") { const a = em(b.a[0], b.a[2]), z = em(b.b[0], b.b[2]), h = (b.dia * k) / 2, hor = Math.abs(a[0] - z[0]) >= Math.abs(a[1] - z[1]); f.ret(Math.min(a[0], z[0]) - (hor ? 0 : h), Math.min(a[1], z[1]) - (hor ? h : 0), hor ? Math.abs(z[0] - a[0]) : 2 * h, hor ? 2 * h : Math.abs(z[1] - a[1]), { fundo: "#ffffff", cor: "#8c98a4", esp: 0.12 }); }
  if (solto) for (const p of noChao) { const q = p.pegada, a = (q.x1 - q.x0) * k, b = (q.z1 - q.z0) * k; if (Math.min(a, b) < 9 || p.tipo === "piso_eva" || p.tipo === "quadra") continue; const [x, y] = em((q.x0 + q.x1) / 2, (q.z0 + q.z1) / 2); f.texto(x, y - 0.4, `${p.marca} · ${p.nome}`, { tam: Math.min(2.9, (a / larguraDo(`${p.marca} · ${p.nome}`, 1)) * 0.94), fonte: "b", alinha: "m" }); f.texto(x, y + 3, `${cm(q.x1 - q.x0)} × ${cm(q.z1 - q.z0)} · a ${cm(q.x0 - c.x0)} da esquerda e ${cm(q.z0 - c.z0)} do fundo`, { tam: Math.min(2.4, (a / larguraDo(`${cm(q.x1 - q.x0)} × ${cm(q.z1 - q.z0)} · a ${cm(q.x0 - c.x0)} da esquerda e ${cm(q.z0 - c.z0)} do fundo`, 1)) * 0.94), alinha: "m", cor: C.cinza }); }
  const dia = (m.barras.find((b) => b.papel === "coluna") || { dia: 0.12 }).dia;
  for (const b of m.bases) { const p = em(b.x, b.z), h = (dia * k) / 2; f.ret(p[0] - h, p[1] - h, 2 * h, 2 * h, { fundo: "#ffffff", cor: C.tinta, esp: 0.35 }); }
  // onde o nome não cabe (o módulo é pequeno ou há um em cima do outro) entra o número, e a lista embaixo diz qual é
  const cheio = (a) => m.modulos.some((b) => b !== a && Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0) > 0.3 && Math.min(a.z1, b.z1) - Math.max(a.z0, b.z0) > 0.3), numerada = m.modulos.some((x) => (x.x1 - x.x0) * k < 24 || (x.z1 - x.z0) * k < 13 || cheio(x));
  const postos = m.pecas.filter((q) => q.tipo === "degraus_espuma").map((q) => { const [a, b] = em(q.p[0], q.pegada.z1); return [a, b + 3, larguraDo(`Degrau +${cm(q.d.altura)}`, 2.6, "b") / 2]; }), bate = (x, y) => postos.some(([a, b, meia]) => (meia ? Math.abs(a - x) < meia + 3.2 && Math.abs(b - y) < 4.3 : Math.hypot(a - x, b - y) < 5.6)); if (numerada) m.modulos.forEach((x, i) => { const zm = (x.z0 + x.z1) / 2, dg = m.pecas.find((q) => q.tipo === "degraus_espuma" && q.pegada.x0 < (x.x0 + x.x1) / 2 && q.pegada.x1 > (x.x0 + x.x1) / 2 && q.pegada.z0 < x.z1 - 0.1 && q.pegada.z1 > x.z0 + 0.1), p = em((x.x0 + x.x1) / 2, zm); if (dg && dg.pegada.z1 < x.z1) { const livre = em(0, x.z1)[1] - em(0, dg.pegada.z1)[1]; if (livre > 13) p[1] = em(0, x.z1)[1] - 4; else p[0] = em(x.x1, 0)[0] - 3.4; } let d = cheio(x) ? (x.lv ? -3.1 : 3.1) : 0; if (bate(p[0] + d, p[1])) { /* ocupado: o lugar livre mais perto dentro do próprio módulo; sem nenhum, sai de lado */ const [a0, b0] = em(x.x0, x.z0), [a1, b1] = em(x.x1, x.z1); let melhor = null; for (let a = a0 + 3.4; a <= a1 - 3.4 + 1e-6; a += 1) for (let b = b0 + 3.4; b <= b1 - 3.4 + 1e-6; b += 0.5) { const n = Math.hypot(a - p[0] - d, b - p[1]); if (!bate(a, b) && (!melhor || n < melhor.n)) melhor = { n, a, b }; } if (melhor) { p[0] = melhor.a; p[1] = melhor.b; d = 0; } } while (bate(p[0] + d, p[1])) d += x.lv ? -6.2 : 6.2; postos.push([p[0] + d, p[1]]); f.circ(p[0] + d, p[1], 3, { fundo: x.lv ? C.azul : C.marrom, cor: "#ffffff", esp: 0.35 }); f.texto(p[0] + d, p[1] + 1.35, String(i + 1), { tam: 2.9, fonte: "b", alinha: "m", cor: "#ffffff" }); });
  else for (const x of m.modulos) { const p = em((x.x0 + x.x1) / 2, (x.z0 + x.z1) / 2), w = (x.x1 - x.x0) * k; const ls = quebrar(x.nome, w - 3, 3.2, "b"); const L = Math.max(...ls.map((l) => larguraDo(l, 3.2, "b")), larguraDo(`${cm(x.x1 - x.x0)} × ${cm(x.z1 - x.z0)}`, 2.6)) + 2; f.ret(p[0] - L / 2, p[1] - 3.6 * ls.length, L, 3.6 * ls.length + 4.6, { fundo: "#ffffff", op: 0.78, raio: 0.8 }); ls.forEach((l, i) => f.texto(p[0], p[1] - 3.6 * ls.length + 3.2 + i * 3.6, l, { tam: 3.2, fonte: "b", alinha: "m" })); f.texto(p[0], p[1] + 3.2, `${cm(x.x1 - x.x0)} × ${cm(x.z1 - x.z0)}`, { tam: 2.6, alinha: "m", cor: C.cinza }); }
  for (const p of m.pecas) if (p.tipo === "campo") { const pr = new Projetor(0, 90); pr.peca(p, (h) => (h === "#ffffff" ? "#ffffff" : claro(h || "#94a3b8", 0.35))); pr.desenhar(f, ox, oy, k); }
  for (const p of m.pecas) if (p.tipo === "gol" || p.tipo === "rede_volei" || p.tipo === "tabela") { const q = p.pegada; ret(Math.min(q.x0, q.x1 - 0.1), q.z0, Math.max(q.x1, q.x0 + 0.1), q.z1, { fundo: "#ffffff", cor: C.tinta, esp: 0.25 }); }
  for (const p of m.pecas) if (p.tipo === "degraus_espuma") { const q = em(p.p[0], p.pegada.z1); f.texto(q[0], q[1] + 4, `Degrau +${cm(p.d.altura)}`, { tam: 2.6, alinha: "m", fonte: "b", cor: C.marrom }); seta(f, q[0], q[1] + 11, q[0], q[1] + 5.2, { cor: C.verde }); } else if (p.tipo === "escorregador") { const g = (p.r * Math.PI) / 180, l = p.d.comprimento / 2, a = em(p.p[0] - Math.cos(g) * l * 0.7, p.p[2] + Math.sin(g) * l * 0.7), b = em(p.p[0] + Math.cos(g) * l * 0.8, p.p[2] - Math.sin(g) * l * 0.8); seta(f, ...a, ...b, { cor: C.marrom, esp: 0.45 }); }
  // as cadeias: perfil e vão; eixo a eixo; total
  const topo = oy + c.z0 * k, esq = ox + c.x0 * k, px = (v) => ox + v * k, pz = (v) => oy + v * k, comPerfil = (l) => l.flatMap((v) => [v - dia / 2, v + dia / 2]);
  if (m.eixosX.length > 1) {
    const xs = m.eixosX.map((x) => x.x), zs = m.eixosZ.map((z) => z.z);
    cadeia(f, "x", comPerfil(xs), px, topo - 6, { tam: 2.3, perfil: dia }); cadeia(f, "x", xs, px, topo - 12, { tam: 2.7 }); cadeia(f, "x", [xs[0] - dia / 2, xs[xs.length - 1] + dia / 2], px, topo - 18, { tam: 3.2, fonte: "b" });
    cadeia(f, "z", comPerfil(zs), pz, esq - 6, { tam: 2.3, perfil: dia }); cadeia(f, "z", zs, pz, esq - 12, { tam: 2.7 }); cadeia(f, "z", [zs[0] - dia / 2, zs[zs.length - 1] + dia / 2], pz, esq - 18, { tam: 3.2, fonte: "b" });
    m.eixosX.forEach((x) => bolha(f, px(x.x), topo - 27, x.nome, { r: 2.6, tam: 2.7 })); m.eixosZ.forEach((z) => bolha(f, esq - 27, pz(z.z), z.nome, { r: 2.6, tam: 2.7 }));
    if (c.z1 - (zs[zs.length - 1] + dia / 2) > 0.1) cadeia(f, "z", [zs[zs.length - 1] + dia / 2, c.z1], pz, ox + c.x1 * k + 7, { tam: 2.6 });
  } else { cadeia(f, "x", [c.x0, c.x1], px, topo - 8, { tam: 3.2, fonte: "b" }); cadeia(f, "z", [c.z0, c.z1], pz, esq - 8, { tam: 3.2, fonte: "b" }); }
  f.texto(ox + ((c.x0 + c.x1) / 2) * k, Math.min(aoLado ? 268 : 222, oy + c.z1 * k + 13), "FRENTE", { tam: 2.6, fonte: "b", alinha: "m", cor: C.cinza });
  regua(f, 14, aoLado ? 271 : 218, esc);
  const nota = [m.bases.length ? "Cada módulo é um quadro preso às colunas vizinhas; nenhuma peça fica solta do conjunto." : "Marcar cada peça pela distância da esquerda e do fundo.", "Conferir a cota total no local antes do corte. A medida do local vence a do papel.", "Faixa livre em volta: a da planta de locação."], niveis = m.lances.length ? m.lances.map((v, i) => `${nivel(v)} m: ${i === 0 ? "travessas de baixo" : i === m.lances.length - 1 ? "fechamento do topo" : "andar " + i}, no eixo do tubo.`) : ["Tudo no nível do piso."]; if (m.alturas.fachada) niveis.push(`${nivel(m.alturas.estrutura)} m: altura da estrutura.`, `${nivel(m.caixa.h)} m: altura com a fachada.`);
  if (aoLado) {
    f.texto(276, 49, solto ? "Peças" : "Módulos", { tam: 5, fonte: "t" }); let y;
    if (m.modulos.length) { const cols = [{ t: "Nº", w: 10, b: 1 }, { t: "MÓDULO", w: 62, b: 1 }, { t: "L × P", w: 32, a: "d" }, { t: "TOPO", w: 26, a: "d" }], ls = m.modulos.map((x, i) => [i + 1, x.nome, `${cm(x.x1 - x.x0)} × ${cm(x.z1 - x.z0)}`, x.topo ? cm(x.topo) : ""]), op = { alt: 5.6, tam: 3 }, n = cabem(cols, ls, 140, op); y = tabela(f, 276, 53, cols, ls.slice(0, n), op); if (ls.length > n) f.texto(276, y + 4.6, `e mais ${ls.length - n} na folha de peças.`, { tam: 2.8, cor: C.cinza }); }
    else y = tabela(f, 276, 53, [{ t: "QTD", w: 12, a: "d" }, { t: "PEÇA", w: 56, b: 1 }, { t: "MEDIDA", w: 62 }], porMarca(m.pecas).slice(0, 18).map((p) => [p.qtd, p.nome, p.medida]), { alt: 5.6, tam: 3 });
    y = notas(f, 276, y + 14, 130, "Níveis", niveis, { tam: 3 }); if (y < 244) notas(f, 276, y + 8, 130, "Para montar", nota.slice(0, y < 226 ? 3 : 1), { tam: 3 });
    return f;
  }
  f.linha(14, 227, 406, 227, { cor: C.fio });
  const N = m.modulos.length, colunas = N > 14 ? 3 : 2, larga = colunas * 88, xN = 14 + larga + 8, wN = N > 14 ? 406 - xN : (406 - xN - 8) / 2;
  if (numerada) { f.texto(14, 235, "Módulos", { tam: 5, fonte: "t" }); const n = Math.min(N, 7 * colunas), linhas = Math.ceil(n / colunas), passo = Math.min(6, 41 / linhas); m.modulos.slice(0, n).forEach((x, i) => { const cx = 14 + Math.floor(i / linhas) * 88, y = 241.5 + (i % linhas) * passo, med = `${cm(x.x1 - x.x0)} × ${cm(x.z1 - x.z0)}`; let t = x.nome; while (t.length > 4 && larguraDo(t, 3, "b") > 76 - larguraDo(med, 3)) t = t.slice(0, -2).trimEnd() + "…"; f.circ(cx + 2.4, y - 1.1, 2.4, { fundo: x.lv ? C.azul : C.marrom }); f.texto(cx + 2.4, y - 0.05, String(i + 1), { tam: 3, fonte: "b", alinha: "m", cor: "#ffffff" }); f.texto(cx + 6, y, t, { tam: 3, fonte: "b" }); f.texto(cx + 83, y, med, { tam: 3, alinha: "d", cor: C.cinza }); }); }
  else notas(f, 14, 235, larga - 6, solto ? "Peças" : "Módulos", N ? m.modulos.slice(0, 7).map((x) => `${x.nome}: ${cm(x.x1 - x.x0)} × ${cm(x.z1 - x.z0)}, topo a ${cm(x.topo)}.`) : porMarca(m.pecas).slice(0, 7).map((p) => `${p.qtd} × ${p.nome}: ${p.medida}.`), { tam: 2.9 });
  notas(f, xN, 235, wN, "Níveis", niveis, { tam: 2.8 });
  if (N <= 14) notas(f, xN + wN + 8, 235, wN, "Para montar", nota, { tam: 2.8 });
  return f;
}
function folhaVistas(ctx, e) {
  const m = e.modelo, c = m.caixa, W = c.x1 - c.x0, D = c.z1 - c.z0, juntas = escalaPara(W + D, c.h, 300, 170), sep = escalaPara(Math.max(W, D), c.h * 2, 330, 168), emPe = sep <= juntas, esc = Math.min(juntas, sep), k = 1000 / esc;
  const f = folha(ctx, "Vistas e níveis", `${e.codigo} · ${e.nome} · A3 em escala 1:${esc} · cotas em centímetros`, { grupo: e.codigo });
  const vista = (titulo, giro, cx, chao, larg, eixos, chave, sinal) => {
    const pr = projetarModelo(m, { giro, altura: 0 }), meio = giro ? (c.z0 + c.z1) / 2 : (c.x0 + c.x1) / 2, ox = cx - sinal * meio * k, px = (v) => ox + sinal * v * k, py = (v) => chao - v * k;
    pr.desenhar(f, ox, chao, k);
    f.linha(cx - (larg * k) / 2 - 8, chao, cx + (larg * k) / 2 + 8, chao, { esp: 0.5 });
    f.texto(cx, chao - c.h * k - 6, titulo, { tam: 4.6, fonte: "t", alinha: "m" });
    if (eixos.length > 1) { const v = eixos.map((x) => x[chave]).sort((a, b) => sinal * (a - b)); cadeia(f, "x", v.map((x) => sinal * x), (x) => px(sinal * x), chao + 7, { tam: 2.6 }); eixos.forEach((x) => bolha(f, px(x[chave]), chao + 13.5, x.nome, { r: 2.5, tam: 2.6 })); }
    const bx = cx + (larg * k) / 2;
    let u = 1e9; for (const v of niveisDe(m)) { const y = py(v); if (u - y < 3.6) continue; u = y; f.linha(bx + 2, y, bx + 9, y, { cor: C.azul, esp: 0.2 }); f.poli([[bx + 4, y], [bx + 5.6, y - 1.6], [bx + 7.2, y]], { fechar: true, fundo: C.azul }); f.texto(bx + 10, y + 1, nivel(v), { tam: 2.6, cor: C.azul, fonte: "b" }); }
    const n = niveisDe(m).filter((v, i, a) => !i || v - a[i - 1] > 0.02).map((v) => c.h - v).sort((a, b) => a - b); cadeia(f, "z", n, (v) => chao - c.h * k + v * k, cx - (larg * k) / 2 - 8, { tam: 2.3 });
  };
  if (emPe) { const H = c.h * k, vago = Math.max(0, 264 - 38 - 2 * (H + 27)) / 3; vista("Vista de frente", 0, 205, 38 + vago + 11 + H, W, m.eixosX, "x", 1); vista("Vista do lado direito", 90, 205, 38 + vago * 2 + 11 + H * 2 + 27, D, m.eixosZ, "z", -1); } else { const tot = (W + D) * k, g = (392 - tot - 48) / 3, cx1 = 14 + g + 10 + (W * k) / 2, cx2 = cx1 + (W * k) / 2 + g + 30 + (D * k) / 2, chao = Math.min(248, 60 + (190 + c.h * k) / 2); vista("Vista de frente", 0, cx1, chao, W, m.eixosX, "x", 1); vista("Vista do lado direito", 90, cx2, chao, D, m.eixosZ, "z", -1); }
  regua(f, 14, 272, esc);
  return f;
}
function folhasBase(ctx, e) {
  const m = e.modelo; if (!m.bases.length) return null;
  const X = m.eixosX, Z = m.eixosZ, W = X[X.length - 1].x - X[0].x, D = Z[Z.length - 1].z - Z[0].z, folhas = [];
  /** A malha de eixos numa janela da folha; devolve para onde vai cada ponto. */
  const malha = (f, [x, y, w, h], esc) => { const k = 1000 / esc, cx = x + w / 2, cy = y + h / 2, px = (v) => cx + (v - (X[0].x + X[X.length - 1].x) / 2) * k, pz = (v) => cy + (v - (Z[0].z + Z[Z.length - 1].z) / 2) * k; X.forEach((q) => { f.linha(px(q.x), pz(Z[0].z) - 5, px(q.x), pz(Z[Z.length - 1].z) + 3, { cor: C.fio, esp: 0.12, traco: [3, 0.8, 0.6, 0.8] }); bolha(f, px(q.x), pz(Z[0].z) - 7.6, q.nome, { r: 2.6, tam: 2.8, cor: C.azul, letra: C.azul }); }); Z.forEach((q) => { f.linha(px(X[0].x) - 5, pz(q.z), px(X[X.length - 1].x) + 3, pz(q.z), { cor: C.fio, esp: 0.12, traco: [3, 0.8, 0.6, 0.8] }); bolha(f, px(X[0].x) - 7.6, pz(q.z), q.nome, { r: 2.6, tam: 2.8, cor: C.azul, letra: C.azul }); }); return { px, pz, k }; };
  { // 1: onde vai cada coluna
    const ls = m.bases.map((b) => [b.eixo, cm(b.x - X[0].x), cm(b.z - Z[0].z), cm(b.altura)]), cab = [{ t: "EIXO", w: 14, b: 1 }, { t: "X", w: 17, a: "d" }, { t: "Y", w: 17, a: "d" }, { t: "ALTURA", w: 18, a: "d" }], por = 47, nt = Math.min(3, Math.ceil(ls.length / por)), larg = 392 - nt * 69 - 12, esc = escalaPara(W + 0.3, D + 0.3, larg - 34, 188), f = folha(ctx, "Locação das bases", `${e.codigo} · ${e.nome} · A3 em escala 1:${esc} · X e Y: do eixo ${X[0].nome}${Z[0].nome} ao centro de cada coluna, em centímetros`, { grupo: e.codigo, direita: [`${m.bases.length} pontos de coluna`] }), { px, pz } = malha(f, [30, 56, larg - 34, 200], esc);
    for (const b of m.bases) { f.ret(px(b.x) - 1.5, pz(b.z) - 1.5, 3, 3, { fundo: "#ffffff", cor: C.vermelho, esp: 0.4 }); f.linha(px(b.x) - 2.6, pz(b.z), px(b.x) + 2.6, pz(b.z), { cor: C.vermelho, esp: 0.15 }); f.linha(px(b.x), pz(b.z) - 2.6, px(b.x), pz(b.z) + 2.6, { cor: C.vermelho, esp: 0.15 }); }
    const y1 = pz(Z[Z.length - 1].z), x1 = px(X[X.length - 1].x); cadeia(f, "x", X.map((x) => x.x), px, y1 + 9, { tam: 2.9 }); cadeia(f, "x", [X[0].x, X[X.length - 1].x], px, y1 + 16, { tam: 3.4 }); cadeia(f, "z", Z.map((z) => z.z), pz, x1 + 9, { tam: 2.9 }); cadeia(f, "z", [Z[0].z, Z[Z.length - 1].z], pz, x1 + 16, { tam: 3.4 });
    for (let i = 0; i < nt; i++) tabela(f, 406 - (nt - i) * 69 + 3, 44, cab, ls.slice(i * por, (i + 1) * por), { alt: 4.8, tam: 2.8 }); if (ls.length > nt * por) f.texto(406, 281, `e mais ${ls.length - nt * por}: ver na planta`, { tam: 2.8, alinha: "d", cor: C.cinza }); folhas.push(f);
  }
  // 2: as marcas, nível por nível; quantos cabem na folha depende do menor tubo com a marca escrita em cima
  const nv = m.lances.map((v, i) => ({ v, i, T: m.barras.filter((b) => b.lance === i && (b.papel === "travessa" || b.papel === "inclinada")), P: m.barras.filter((b) => b.lance === i && (b.papel === "coluna" || b.papel === "pe")) })).filter((q) => q.T.length), curta = Math.min(...nv.flatMap((q) => q.T.map((b) => b.eixo))), jeitos = [[2, 2], [1, 2], [2, 1], [1, 1]].map(([c, l]) => ({ c, l, esc: escalaPara(W + 0.3, D + 0.3, 392 / c - 26, 236 / l - 26) })), jeito = jeitos.find((j) => (curta * 1000) / j.esc >= 15 && j.c * j.l <= Math.max(1, nv.length)) || [...jeitos].sort((a, b) => a.esc - b.esc || b.c * b.l - a.c * a.l)[0], por = jeito.c * jeito.l;
  for (let n = 0; n < nv.length; n += por) {
    const f = folha(ctx, "Marcas dos tubos", `${e.codigo} · ${e.nome} · A3 em escala 1:${jeito.esc} · C coluna, F pé, T travessa, I inclinada · a medida de cada marca está no plano de corte`, { grupo: e.codigo }); folhas.push(f);
    nv.slice(n, n + por).forEach((q, j) => {
      const w = 392 / jeito.c, h = 236 / jeito.l, x0 = 14 + (j % jeito.c) * w, y0 = 42 + Math.floor(j / jeito.c) * h, { px, pz } = malha(f, [x0 + 16, y0 + 18, w - 26, h - 24], jeito.esc), postos = [...X.map((v) => [px(v.x) - 2.6, pz(Z[0].z) - 10.2, 5.2, 5.2]), ...Z.map((v) => [px(X[0].x) - 10.2, pz(v.z) - 2.6, 5.2, 5.2])];
      f.texto(x0, y0 + 5, `Nível ${nivel(q.v)} m`, { tam: 4.6, fonte: "t" }); const conta = new Map(); for (const b of q.P.concat(q.T)) conta.set(b.marca, (conta.get(b.marca) || 0) + 1); f.texto(x0 + 40, y0 + 5, [...conta].sort((a, b) => a[0].localeCompare(b[0], "pt-BR", { numeric: true })).map(([t, v]) => `${v} × ${t}`).join(" · "), { tam: Math.min(2.8, ((w - 46) / Math.max(1, larguraDo([...conta].map(([t, v]) => `${v} × ${t}`).join(" · "), 1)))), cor: C.cinza });
      const poe = (t, cor, tam, lugares) => { const lw = larguraDo(t, tam, "b") + 1, lh = maior(tam) * 1.02; for (const [mx, my, gira] of lugares) { const [a, b] = gira ? [lh, lw] : [lw, lh], r = [mx - a / 2, my - b / 2, a, b]; if (postos.some((o) => r[0] < o[0] + o[2] && r[0] + r[2] > o[0] && r[1] < o[1] + o[3] && r[1] + r[3] > o[1])) continue; postos.push(r); f.ret(...r, { fundo: "#ffffff" }); const d = maior(tam) * 0.34; if (gira) f.texto(mx + d, my, t, { tam, alinha: "m", fonte: "b", gira: -90, cor }); else f.texto(mx, my + d, t, { tam, alinha: "m", fonte: "b", cor }); return true; } return false; };
      for (const b of q.T) f.linha(px(b.a[0]), pz(b.a[2]), px(b.b[0]), pz(b.b[2]), { cor: b.papel === "inclinada" ? C.marrom : C.azul, esp: 0.9 }); for (const b of q.P) { postos.push([px(b.a[0]) - 1.3, pz(b.a[2]) - 1.3, 2.6, 2.6]); f.circ(px(b.a[0]), pz(b.a[2]), 1.2, { fundo: "#ffffff", cor: C.tinta, esp: 0.35 }); }
      for (const b of [...q.T].sort((p, r) => p.eixo - r.eixo)) { const a = [px(b.a[0]), pz(b.a[2])], z = [px(b.b[0]), pz(b.b[2])], gira = Math.abs(a[0] - z[0]) < Math.abs(a[1] - z[1]), em = (t) => [a[0] + (z[0] - a[0]) * t, a[1] + (z[1] - a[1]) * t, gira]; poe(b.marca, b.papel === "inclinada" ? C.marrom : C.tinta, 2.8, [0.5, 0.36, 0.64, 0.25, 0.75].map(em)); }
      for (const b of q.P) { const x = px(b.a[0]), y = pz(b.a[2]); poe(b.marca, C.vermelho, 2.6, [[4.6, 3.2], [-4.6, 3.2], [4.6, -3.2], [-4.6, -3.2]].map(([a, c]) => [x + a, y + c, false])); }
    });
  }
  return folhas;
}
function folhasCorte(ctx, e) {
  const m = e.modelo, p = m.corte; if (!m.barras.length) return [];
  const cr = m.criterios, folhas = [], por = 26; let f = folha(ctx, "Plano de corte dos tubos", `${e.codigo} · ${e.nome} · tubo ${nomeDoTubo(cr)} (a confirmar) · barras de ${br(cr.barra, 0)} m · medidas em centímetros`, { grupo: e.codigo, direita: [`${p.barras} barras`, `${br(p.metros, 1)} m · ${Math.round(p.aproveitamento * 100)}% aproveitado`] });
  const papel = { coluna: "Coluna", pe: "Pé", travessa: "Travessa", inclinada: "Inclinada" }, L = 236, cores = {}; p.marcas.forEach((x, i) => { cores[x.marca] = { C: ["#c9dcee", "#a9c8e3", "#8bb4d8", "#d8e6f2"], T: ["#f6e2b5", "#f0d08a", "#e8bf68", "#faedcd"], F: ["#d9e8d6"], I: ["#ecc9b4", "#e3b196"] }[x.marca[0]][i % 4] || "#e5e7eb"; });
  const passo = Math.min(14, 226 / Math.max(1, Math.min(por, p.jeitos.length))), hb = Math.min(9.6, passo * 0.7), tb = passo > 11 ? 3.6 : passo > 9.4 ? 3.1 : 2.6, desenhar = (g, jeitos) => { let y = 46; f = g; for (const j of jeitos) { g.texto(26, y + hb / 2 + 1.2, `${j.qtd} ×`, { tam: 3.4, fonte: "b", alinha: "d" }); let x = 29; for (const q of j.pecas) { const w = (q.corte / cr.barra) * L; g.ret(x, y, w, hb, { fundo: cores[q.marca], cor: C.tinta, esp: 0.15 }); const yt = y + hb / 2 + maior(tb) * 0.35, med = cm(q.corte), lm = larguraDo(q.marca, tb, "b"), lt = lm + 1.6 + larguraDo(med, tb); if (lt < w - 1) { g.texto(x + (w - lt) / 2, yt, q.marca, { tam: tb, fonte: "b" }); g.texto(x + (w - lt) / 2 + lm + 1.6, yt, med, { tam: tb }); } else if (lm < w - 0.6) g.texto(x + w / 2, yt, q.marca, { tam: tb, fonte: "b", alinha: "m" }); x += w + (cr.serra / 1000 / cr.barra) * L; } const s = 29 + L - x; if (s > 0.4) { g.ret(x, y, s, hb, { cor: C.fio, esp: 0.12, traco: [1, 0.7] }); if (s > 11) g.texto(x + s / 2, y + hb / 2 + 1.05, `sobra ${cm(j.sobra)}`.slice(s > 20 ? 0 : 6), { tam: 2.6, alinha: "m", cor: C.cinza }); } y += passo; } };
  desenhar(f, p.jeitos.slice(0, por)); folhas.push(f);
  tabela(f, 275, 44, [{ t: "MARCA", w: 14, b: 1 }, { t: "PEÇA", w: 24 }, { t: "EIXO A EIXO", w: 24, a: "d" }, { t: "CORTE (mm)", w: 24, a: "d" }, { t: "QTD", w: 13, a: "d" }, { t: "TOTAL (m)", w: 24, a: "d" }], p.marcas.map((x) => [x.marca, papel[x.papel], cm(x.eixo), mm(x.corte), x.qtd, br(x.corte * x.qtd)]).slice(0, 30));
  const yN = Math.max(206, 58 + p.marcas.length * 5 + 8);
  if (yN < 240) notas(f, 275, yN, 128, "Como ler", [`Corte da travessa = eixo a eixo menos ${recuoDe(cr)} em cada ponta${cr.desconto ? "" : ": a medida exata até a face da coluna"}. Conexão que entra no tubo ou solda com folga muda esse valor: confirmar com um nó de prova.`, "A coluna emenda no eixo da travessa, dentro da conexão.", `Perda da serra: ${br(cr.serra, 0)} mm por corte. O tracejado é a sobra. Medidas de corte em centímetros nas barras; a marca sozinha é peça curta: a medida está na tabela.`, p.maiores.length ? `*${p.maiores.length} ${p.maiores.length > 1 ? "peças passam" : "peça passa"} de ${cr.barra} m: precisa de emenda.` : ""].filter(Boolean), { tam: 2.6 });
  for (let i = por; i < p.jeitos.length; i += por + 0) { const g = folha(ctx, "Plano de corte (continuação)", `${e.codigo} · ${e.nome}`, { grupo: e.codigo }); desenhar(g, p.jeitos.slice(i, i + por)); folhas.push(g); }
  return folhas;
}
function folhasPecas(ctx, e) {
  const m = e.modelo, folhas = [], ls = [], mapa = new Map();
  for (const p of m.pecas) { const k = p.marca + (p.cor || ""); if (!mapa.has(k)) mapa.set(k, { ...p, qtd: 0, mods: new Set(), blocos: new Set(), soma: 0 }); const x = mapa.get(k); x.qtd++; x.soma += p.area; if (p.modulo) x.mods.add(p.modulo); if (p.bloco >= 0) x.blocos.add(p.bloco + 1); }
  for (const p of [...mapa.values()].sort((a, b) => a.marca.localeCompare(b.marca, "pt-BR", { numeric: true }))) ls.push([p.marca, p.nome, p.medida, p.qtd, ...(m.mundo ? [p.ficha.partes, p.ficha.nome.replace("com espuma e capa", "com capa").replace("capa vinílica", "capa"), br(p.ficha.peso, p.ficha.peso < 10 ? 1 : 0)] : [p.soma ? br(p.soma) : ""]), { cor: p.tipo === "rede" ? "#5b6673" : p.cor || "#ffffff" }, p.cor2 && p.tipo !== "rede" ? { cor: p.cor2 } : "", m.mundo ? [...p.blocos].slice(0, 5).join(", ") + (p.blocos.size > 5 ? "…" : "") : [...p.mods].slice(0, 3).join(", ")]);
  const cols = m.mundo ? [{ t: "MARCA", w: 14, b: 1 }, { t: "PEÇA", w: 45, b: 1 }, { t: "MEDIDA (cm)", w: 58 }, { t: "QTD", w: 10, a: "d" }, { t: "PARTES", w: 15, a: "d" }, { t: "MATERIAL", w: 47 }, { t: "kg", w: 11, a: "d" }, { t: "COR", w: 10 }, { t: "2ª", w: 10 }, { t: "Nº", w: 18 }] : [{ t: "MARCA", w: 14, b: 1 }, { t: "PEÇA", w: 44 }, { t: "MEDIDA (cm)", w: 66 }, { t: "QTD", w: 11, a: "d" }, { t: "m²", w: 15, a: "d" }, { t: "COR", w: 12 }, { t: "2ª", w: 12 }, { t: "ONDE", w: 62 }];
  for (let i = 0, POR; i < Math.max(1, ls.length); i += POR) {
    POR = Math.max(1, cabem(cols, ls.slice(i), 236));
    const f = folha(ctx, i ? "Peças e materiais (continuação)" : "Peças e materiais", `${e.codigo} · ${e.nome} · L × P × A, em centímetros · mesma marca, mesma medida${m.mundo ? " · Nº: em que brinquedo entra" : ""}`, { grupo: e.codigo });
    tabela(f, 14, 42, cols, ls.slice(i, i + POR));
    if (!i) { f.texto(262, 47, m.mundo ? "O que comprar (estimativa)" : "Estrutura e consumíveis", { tam: 5, fonte: "t" }); const mt = m.materiais.filter((x) => x.grupo === "Estrutura" || x.grupo.startsWith("Insumos") || (x.grupo === "Acabamento" && x.unidade === "m")).map((x) => [x.nome, x.qtd.toLocaleString("pt-BR"), x.unidade]); let y = mt.length ? tabela(f, 262, 51, [{ t: "MATERIAL", w: 92 }, { t: "QTD", w: 16, a: "d" }, { t: "UN", w: 34 }], mt) : 52; if (y < 215) y = notas(f, 262, y + 12, 142, "Especificação a confirmar", m.mundo ? ["Espessuras, camadas de fibra e espumas são o ponto de partida da fábrica: ver a folha de cada material.", "Capas, espumas, lonas e resinas com laudo de reação ao fogo aceito pelo shopping e pelo Corpo de Bombeiros.", "O peso é estimado pela superfície de cada peça, para saber quantas pessoas a peça pede. Não é carga de cálculo."] : [`Piso: painel de ${m.criterios.piso} mm com espuma e capa. O material do painel e o da capa são os da fábrica.`, "Capas e espumas: usar material com laudo de reação ao fogo aceito pelo shopping e pelo Corpo de Bombeiros.", "Redes: malha e fio conforme a norma de playground.", "Parafusos, conexões e amarras: quantidade fechada depois da escolha da conexão."], { tam: 2.7 }); void y; }
    folhas.push(f);
  }
  return folhas;
}
/** Os processos da fábrica, um cartão para cada um. */
function folhasFabrica(ctx, e) {
  const l = e.modelo.etapas.filter((x) => x.fase === "fabrica"), folhas = [];
  for (let i = 0; i < l.length; i += 6) {
    const f = folha(ctx, "Processos na fábrica", `${e.codigo} · ${e.nome} · da serra ao embarque, na ordem`, { grupo: e.codigo });
    l.slice(i, i + 6).forEach((p, j) => {
      const x = 14 + (j % 3) * 132, y0 = 44 + Math.floor(j / 3) * 118, w = 126;
      f.linha(x, y0, x + w, y0, { cor: C.azul, esp: 0.5 }); f.texto(x, y0 + 7.5, p.codigo, { tam: 6, fonte: "t", cor: C.azul }); f.texto(x + larguraDo(p.codigo, 6, "t") + 3, y0 + 7.2, p.titulo, { tam: 4.4, fonte: "b" });
      const G = Math.max(...l.map((q) => q.fazer.concat(q.conferir).reduce((s, t) => s + quebrar(t, w - 4, 3.3).length, 0))) > 13 ? 2.9 : 3.3; let y = f.paragrafo(x, y0 + 13.4, w, p.texto, { tam: G, cor: C.cinza }) + 2;
      for (const [t, itens] of [["Fazer", p.fazer], ["Conferir antes de passar adiante", p.conferir]]) { f.texto(x, y, t, { tam: G + 0.2, fonte: "b", cor: C.azul }); y = marcador(f, x, y + 5.2, w, itens, { tam: G }) + 1.6; }
      f.texto(x, y, "Ferramentas: ", { tam: G, fonte: "b" }); f.paragrafo(x + larguraDo("Ferramentas: ", G, "b") + 1.4, y, w - larguraDo("Ferramentas: ", G, "b") - 1.4, p.ferramentas.join(", ") + ".", { tam: G });
      f.texto(x, y0 + 110, "Feito por: ____________________    Data: ____/____/______", { tam: 3, cor: C.cinza });
    });
    folhas.push(f);
  }
  return folhas;
}
/** A montagem: dois processos por folha, com o desenho de cada um. */
function folhasMontagem(ctx, e) {
  const m = e.modelo, l = m.etapas.filter((x) => x.fase === "montagem"), folhas = [], feito = new Set();
  let f = null;
  l.forEach((p, i) => {
    if (i % 2 === 0) { f = folha(ctx, "Montagem passo a passo", `${e.codigo} · ${e.nome} · em cor, o que entra neste passo; em cinza, o que já está montado`, { grupo: e.codigo }); folhas.push(f); }
    const y0 = 42 + (i % 2) * 120, novo = new Set(p.barras.concat(p.pecas)); const poe = p.desenho === "energia" ? (m.mecanismos || []).filter((k) => (p.titulo.startsWith("Motor") ? k.motor : k.energia)) : []; for (const k of poe) { const l = m.pecas.filter((q) => q.bloco === k.i && ["fibra", "eletrica", "espuma", "lona"].includes(q.ficha.material)).sort((a, b) => b.ficha.peso - a.ficha.peso)[0]; if (l) novo.add(l.id); } const fim = !novo.size && i > 0;
    f.linha(14, y0, 406, y0, { cor: C.azul, esp: 0.5 });
    f.texto(14, y0 + 9, p.codigo, { tam: 7.5, fonte: "t", cor: C.azul }); f.texto(17 + larguraDo(p.codigo, 7.5, "t"), y0 + 8.6, p.titulo, { tam: 5, fonte: "b" }); { const q = quebrar(p.texto, 182, 3.1); q.slice(0, 2).forEach((t, n) => f.texto(14, y0 + 14.6 + n * 4.3, n && q.length > 2 ? t.replace(/[\s,.;]*$/, "") + "…" : t, { tam: 3.1, cor: C.cinza })); }
    if (p.desenho === "base" && m.bases.length) {
      const X = m.eixosX, Z = m.eixosZ, W = X[X.length - 1].x - X[0].x, D = Z[Z.length - 1].z - Z[0].z, k = Math.min(150 / W, 76 / D), px = (v) => 104 + (v - (X[0].x + X[X.length - 1].x) / 2) * k, pz = (v) => y0 + 66 + (v - (Z[0].z + Z[Z.length - 1].z) / 2) * k;
      f.linha(px(X[0].x), pz(Z[0].z), px(X[X.length - 1].x), pz(Z[Z.length - 1].z), { cor: C.marrom, esp: 0.25, traco: [2, 1] }); f.linha(px(X[0].x), pz(Z[Z.length - 1].z), px(X[X.length - 1].x), pz(Z[0].z), { cor: C.marrom, esp: 0.25, traco: [2, 1] });
      X.forEach((x) => { f.linha(px(x.x), pz(Z[0].z) - 4, px(x.x), pz(Z[Z.length - 1].z) + 4, { cor: C.azul, esp: 0.15 }); bolha(f, px(x.x), pz(Z[0].z) - 7, x.nome, { r: 2.4, tam: 2.5 }); }); Z.forEach((z) => { f.linha(px(X[0].x) - 4, pz(z.z), px(X[X.length - 1].x) + 4, pz(z.z), { cor: C.azul, esp: 0.15 }); bolha(f, px(X[0].x) - 7, pz(z.z), z.nome, { r: 2.4, tam: 2.5 }); });
      for (const b of m.bases) { f.ret(px(b.x) - 1.5, pz(b.z) - 1.5, 3, 3, { fundo: "#ffffff", cor: C.vermelho, esp: 0.4 }); }
      f.texto(104, y0 + 112, `Diagonal de conferência: ${cm(Math.hypot(W, D))} cm nas duas direções`, { tam: 2.8, alinha: "m", fonte: "b", cor: C.marrom });
    } else {
      const so = new Set([...feito, ...novo]); if (fim) for (const x of m.barras.concat(m.pecas)) so.add(x.id);
      const todo = projetarModelo(m, { giro: 28, altura: 26 }), pr = projetarModelo(m, { giro: 28, altura: 26, so, novo: fim ? null : novo }); Object.assign(pr, { x0: todo.x0, x1: todo.x1, y0: todo.y0, y1: todo.y1 });
      const k = pr.encaixe(16, y0 + 18, 176, 98); pr.desenhar(f, k.ox, k.oy, k.k);
    }
    novo.forEach((x) => feito.add(x));
    const lst = poe.length ? poe.map((k) => [k.n, k.nome, k.mecanismo]) : porMarca(m.barras.filter((b) => novo.has(b.id)).concat(m.pecas.filter((q) => novo.has(q.id)))).map((q) => [q.marca, q.nome, q.medida, q.qtd]), x1 = 202, op = { alt: 5.2, tam: 2.6 };
    f.texto(x1, y0 + 8, lst.length ? (poe.length ? "Onde ligar" : "O que separar") : "", { tam: 3.8, fonte: "b", cor: C.azul });
    const cols = poe.length ? [{ t: "Nº", w: 9, b: 1 }, { t: "BRINQUEDO", w: 34, b: 1 }, { t: "O QUE PÕE", w: 56 }] : [{ t: "MARCA", w: 14, b: 1 }, { t: "PEÇA", w: 36 }, { t: "MEDIDA (cm)", w: 39 }, { t: "QTD", w: 10, a: "d" }];
    const x2 = 308, w = 98, G = p.fazer.concat(p.conferir).reduce((s, t) => s + quebrar(t, w - 4, 3.3).length, 0) > 13 ? 3 : 3.3, usa = p.ferramentas.join(", ") + ".", mede = (l, larg) => l.reduce((s, t) => s + quebrar(t, larg, G).length, 0) * maior(G) * 1.3;
    // quando os passos enchem a coluna, as ferramentas vão para baixo da lista de peças, e "Feito por" fica livre
    const cheia = 8 + 2 * 7.8 + mede(p.fazer.concat(p.conferir), w - 4) + (p.fazer.length + p.conferir.length) * 0.7 + 5.4 + mede([usa], w) > 111, n = cabem(cols, lst, cheia ? 84 : 100, op);
    if (lst.length) tabela(f, x1, y0 + 11, cols, lst.slice(0, n), op);
    if (lst.length > n) f.texto(x1, y0 + (cheia ? 98 : 116), `e mais ${lst.length - n} na folha de peças.`, { tam: 2.6, cor: C.cinza });
    let y = y0 + 8;
    for (const [t, itens] of [["Fazer", p.fazer], ["Conferir", p.conferir]]) { f.texto(x2, y, t, { tam: 3.8, fonte: "b", cor: C.azul }); y = marcador(f, x2, y + 5.4, w, itens, { tam: G }) + 2.4; }
    { const [xf, yf] = cheia ? [x1, y0 + 105] : [x2, y]; f.texto(xf, yf, "Ferramentas", { tam: 3.8, fonte: "b", cor: C.azul }); f.paragrafo(xf, yf + 5.4, w, usa, { tam: G }); }
    f.texto(x2, y0 + 115.5, "Feito por: ________________  Data: ___/___/_____", { tam: 3, cor: C.cinza });
  });
  return folhas;
}
function folhaMemorial(ctx, e) {
  const m = e.modelo, c = m.calculo, cr = m.criterios, s = c.secao; if (!c.temEstrutura) return null;
  const f = folha(ctx, "Memorial do pré-dimensionamento", `${e.codigo} · ${e.nome} · travessas e colunas conferidas uma a uma, com os critérios da tabela`, { grupo: e.codigo, direita: [c.reprovadas ? `${c.reprovadas} a reforçar` : "Tubos conferidos", `Maior uso: ${Math.round(c.maiorUso * 100)}% do limite`] });
  f.texto(14, 47, "Critérios adotados (a confirmar)", { tam: 5, fonte: "t" });
  let y = tabela(f, 14, 51, [{ t: "CRITÉRIO", w: 66 }, { t: "VALOR", w: 34, a: "d" }], Object.entries(NOMES_DOS_CRITERIOS).filter(([k]) => !(cr.ret && k === "diametro") && (k !== "dinamico" || (m.cargas || []).concat(m.fachada).some((q) => q.movel))).map(([k, [n, u]]) => [cr.ret && k === "parede" ? `Tubo de ${cr.ret[0]} × ${cr.ret[1]} mm: parede` : n, k === "desconto" ? recuoDe(cr) : `${String(cr[k]).replace(".", ",")} ${u}`]));
  f.texto(14, y + 9, "O tubo", { tam: 5, fonte: "t" });
  y = tabela(f, 14, y + 12, [{ t: "PROPRIEDADE", w: 66 }, { t: "VALOR", w: 34, a: "d" }], [["Área da seção", `${br(s.A / 100)} cm²`], ["Inércia", `${br(s.I / 1e4)} cm4`], ["Módulo elástico W", `${br(s.W / 1e3)} cm³`], ["Módulo plástico Z", `${br(s.Z / 1e3)} cm³`], ["Raio de giração", `${br(s.r / 10)} cm`], ["Peso", `${br(s.peso)} kg/m`]]);
  notas(f, 14, y + 11, 104, "Como foi calculado", ["Combinação última: 1,4 × permanente + 1,5 × uso. Coeficiente do aço: 1,10 (NBR 8800).", "Travessa biapoiada de eixo a eixo; o piso descarrega nas quatro bordas do quadro (a 45°). Vale o pior entre a carga espalhada e uma pessoa no meio do vão.", "Flecha com a carga de serviço, limite de vão/350.", "Coluna com o comprimento de um andar, presa pelas travessas nas duas direções.", ...(m.fachada.length ? [`*Fachada: ${m.fachada.length} peças, cerca de ${Math.round(m.fachada.reduce((t, k) => t + k.kg, 0))} kg, somadas à travessa em que cada uma se prende e às colunas ao lado.${m.fachada.some((k) => k.movel) ? ` A escultura do alto conta como peça que gira, peso × ${br(cr.dinamico, 1)}.` : ""}`] : [])], { tam: 2.6 });
  const ok = (v) => (v ? "ok" : "REFORÇAR");
  f.texto(128, 47, "Travessas mais carregadas", { tam: 5, fonte: "t" });
  const lv = c.vigas.slice(0, 16).map((v) => Object.assign([v.marca, v.onde, cm(v.vao), cm(v.faixa), br(v.Md, 3), br(v.MRd, 3), `${Math.round(v.uso * 100)}%`, br(v.flecha, 1), br(v.limite, 1), `${Math.round((v.flecha / v.limite) * 100)}%`, ok(v.passa)], v.passa ? {} : { cor: C.vermelho, forte: true }));
  y = tabela(f, 128, 51, [{ t: "MARCA", w: 13, b: 1 }, { t: "ONDE (1ª)", w: 21 }, { t: "VÃO cm", w: 15, a: "d" }, { t: "FAIXA cm", w: 17, a: "d" }, { t: "Md kN.m", w: 17, a: "d" }, { t: "MRd kN.m", w: 19, a: "d" }, { t: "USO", w: 12, a: "d" }, { t: "FLECHA mm", w: 20, a: "d" }, { t: "LIMITE", w: 14, a: "d" }, { t: "USO", w: 13, a: "d" }, { t: "", w: 23, a: "d" }], lv);
  f.texto(128, y + 9, "Colunas mais carregadas", { tam: 5, fonte: "t" });
  y = tabela(f, 128, y + 12, [{ t: "EIXO", w: 13, b: 1 }, { t: "LANCE cm", w: 22, a: "d" }, { t: "N kN", w: 20, a: "d" }, { t: "NRd kN", w: 20, a: "d" }, { t: "ESBELTEZ", w: 22, a: "d" }, { t: "USO", w: 16, a: "d" }, { t: "", w: 20, a: "d" }], c.colunas.slice(0, 8).map((k) => Object.assign([k.eixo, cm(k.lance), br(k.N, 1), br(k.NRd, 1), br(k.esbeltez, 0), `${Math.round(k.uso * 100)}%`, ok(k.passa)], k.passa ? {} : { cor: C.vermelho, forte: true })));
  f.texto(128, y + 7, `Maior carga numa base: ${br(c.maiorBase, 1)} kN (${br(c.maiorBase * 102, 0)} kgf, já majorada). O piso do imóvel tem de suportar.`, { tam: 2.8, fonte: "b" });
  if (m.tuboTrocado && !c.reprovadas) { const t = m.tuboTrocado; f.paragrafo(128, y + 12.5, 178, `Tubo desta estrutura: ${nomeDoTubo(cr)}. Com o tubo padrão da fábrica (${t.padrao}), ${t.reforcar > 1 ? `${t.reforcar} barras passariam` : "1 barra passaria"} do limite${t.onde ? ` (a pior em ${t.onde}, com ${Math.round(t.uso * 100)}%)` : ""}. Este é o primeiro tubo comercial em que tudo passa; conexões e espuma são para ele.`, { tam: 2.8, fonte: "b" }); }
  if (c.reprovadas) f.paragrafo(128, y + 12.5, 178, `Os itens em vermelho não passam com o tubo adotado${c.sugestao ? `. O primeiro tubo comercial em que tudo passa é Ø ${br(c.sugestao.diametro, 1)} × ${br(c.sugestao.parede)} mm: trocar só nesses trechos, ou` : ": usar tubo maior,"} reduzir o vão ou pôr um apoio no meio, e conferir de novo.`, { tam: 2.8, fonte: "b", cor: C.vermelho });
  const daFrente = [...m.fachada.reduce((t, k) => { const v = t.get(k.nome) || { nome: k.nome, n: 0, fixa: 0, movel: 0, y: 0 }; v.n++; v.fixa += k.fixa; v.movel += k.movel; v.y = Math.max(v.y, k.y); return t.set(k.nome, v); }, new Map()).values()].map((v) => ({ ...v, nome: v.n > 1 ? `${v.nome} (${v.n})` : v.nome }));
  const pend = (m.cargas || []).concat(daFrente).filter((q) => q.fixa > 0.04 || q.movel > 0.04).sort((a, b) => b.fixa + b.movel - a.fixa - a.movel); if (c.reprovadas || m.tuboTrocado) y += 13; if (pend.length && y < 235) { f.texto(128, y + 18, m.mundo ? "O que cada brinquedo pendura na estrutura (peso estimado)" : "O que a fachada pendura na estrutura (peso estimado)", { tam: 5, fonte: "t" }); const ct = [{ t: m.mundo ? "BRINQUEDO" : "PEÇA", w: 70, b: 1 }, { t: "PARADO kN", w: 26, a: "d" }, { t: "QUE GIRA, × " + br(cr.dinamico || 1.5, 1) + " kN", w: 40, a: "d" }, { t: "ALTURA cm", w: 26, a: "d" }], lt = pend.map((q) => [q.nome, br(q.fixa, 1), q.movel ? br(q.movel, 1) : "", cm(q.y)]); tabela(f, 128, y + 21, ct, lt.slice(0, cabem(ct, lt, 277 - y - 21))); }
  f.ret(316, 42, 90, 236, { fundo: "#fbf6ee", raio: 1.5 });
  y = notas(f, 321, 51, 80, "O que esta conta não cobre", naoConferido(m), { tam: 2.8 });
  y = notas(f, 321, y + 7, 80, "Responsabilidade técnica", ["Este memorial é um pré-dimensionamento para orientar a fábrica. Não substitui o projeto estrutural.", "*Antes de fabricar, um engenheiro habilitado deve conferir, completar e assinar, com a ART registrada no CREA."], { tam: 2.8 });
  f.linha(321, 250, 401, 250, { cor: C.tinta }); f.texto(321, 254, "Engenheiro responsável", { tam: 2.6, cor: C.cinza }); f.texto(321, 264, "CREA: _____________  ART: ______________", { tam: 2.6 }); f.texto(321, 272, "Data: ____/____/______", { tam: 2.6 });
  return f;
}
function folhaEntrega(ctx) {
  const f = folha(ctx, "Conferência, pendências e assinaturas", "Para preencher na obra, antes de liberar para o público");
  f.texto(14, 47, "Lista de segurança", { tam: 5, fonte: "t" });
  const it = ["Todas as conexões apertadas e marcadas.", "Prumo e nível conferidos depois da montagem.", "Nenhum lado aberto acima de 60 cm de altura.", "Nenhum tubo, parafuso, grampo ou ponta aparente.", "Nenhuma abertura onde a cabeça, a mão ou o dedo fiquem presos.", "Nenhuma corda ou alça que possa formar laço.", "Saída de cada escorregador livre e com piso macio.", "Molas e bordas das camas elásticas cobertas.", "Piscina cheia até a borda, sem objeto dentro.", "Faixa livre em volta de cada brinquedo.", "Corredor de 120 cm livre até a saída.", "Placa com idade, altura, quantidade de crianças e regras.", "Extintores, saídas e iluminação de emergência livres.", "Tomadas e cabos fora do alcance das crianças.", "Teste de uso com adulto em cada andar.", "Orientação de limpeza e de manutenção entregue."];
  marcador(f, 14, 55, 118, it, { tam: 3 });
  const pend = ["Medidas do local conferidas com trena, inclusive pé-direito, vigas, dutos, sprinklers e luminárias.", "Tubo, conexão e desconto de corte confirmados com um nó de prova.", "Cálculo revisado e assinado por engenheiro, com ART.", "Material de piso, espuma, capa e rede com laudo, conforme a exigência do shopping.", "Fixação das bases no piso autorizada pelo imóvel.", "Tensão e potência das máquinas preenchidas na folha de energia.", "Aprovação do shopping e do Corpo de Bombeiros, quando exigida."];
  for (const e of ctx.estruturas) if (e.modelo.alturas.fachada) { const h = Math.max(e.modelo.alturas.fachada, e.modelo.alturas.estrutura), sobra = ctx.sala.pe - h; pend.push(`Fachada da ${e.codigo}: a estrutura tem ${metros(e.modelo.alturas.estrutura)} m e, com a fachada, chega a ${metros(h)} m, ${sobra >= 0.005 ? `a ${cm(sobra)} cm do` : "no limite do"} pé-direito de ${metros(ctx.sala.pe)} m. Conferir no local sprinkler, luminária e duto em cima e em volta dela, e a distância livre que o projeto de incêndio exige.`); }
  if (temAdesivagem(ctx.doc, ctx.sala, ctx.catalogo)) pend.push("Papel de parede e adesivos: medida conferida na parede pronta e arte aprovada antes de imprimir.");
  if (ctx.soltos.some((o) => ilustrativo(o, ctx))) pend.push("Itens com * na locação: objeto 3D meramente ilustrativo; conferir a medida com a máquina escolhida.");
  if (ctx.soltos.some((o) => o.tipo === "criado" || (o.tipo === "apoio" && (APOIO[o.apoio] || {}).novo))) pend.push("Itens de ideia nova (fora do catálogo): precisam de projeto próprio antes de fabricar.");
  f.texto(146, 47, "Pendências antes de fabricar", { tam: 5, fonte: "t" }); marcador(f, 146, 55, 122, pend, { tam: 3 });
  f.texto(280, 47, "Assinaturas", { tam: 5, fonte: "t" });
  ["Cliente", "Responsável pelo projeto", "Engenheiro responsável (CREA / ART)", "Encarregado da montagem"].forEach((t, i) => { const y = 72 + i * 30; f.linha(280, y, 406, y); f.texto(280, y + 4.5, t, { tam: 2.8, cor: C.cinza }); f.texto(406, y + 4.5, "Data: ____/____/______", { tam: 2.8, cor: C.cinza, alinha: "d" }); });
  f.texto(280, 200, "Mudanças na obra", { tam: 5, fonte: "t" }); for (let i = 0; i < 9; i++) f.linha(280, 210 + i * 8, 406, 210 + i * 8, { cor: C.fio });
  return f;
}

/* ---------------------------------------------------------------- tudo */
/**
 * As folhas do projeto. `dados`: { projeto: {nome, cliente, local, revisao, data, aprovado}, doc, catalogo, imagem: {bytes, w, h} }.
 * `so`: "geral", "E1", "E2"... ou nada (tudo). Cada folha leva `meta` ({ grupo, titulo }) e `numero`.
 */
export function pranchas({ projeto, doc, catalogo, imagem, estruturas, fotos, logo }, so) {
  const est = estruturas || estruturasDo(doc, catalogo), dentro = new Set(est.flatMap((e) => e.ids)), soltos = doc.objetos.filter((o) => !dentro.has(o.id)), numeroDe = new Map();
  soltos.filter((o) => o.tipo !== "peca").forEach((o, i) => numeroDe.set(o.id, i + 1));
  const ctx = { projeto, doc, catalogo, imagem, fotos: fotos || {}, logo, estruturas: est, soltos, numeroDe, sala: prepararSala(doc.espaco) }, folhas = [];
  const por = (...l) => l.flat().filter(Boolean).forEach((f) => folhas.push(f));
  if (!so || so === "geral") { por(folhaPerspectiva(ctx)); if (imagem) por(folhaDaImagem(ctx)); por(folhasLocacao(ctx), folhasEletrica(ctx), folhasElevacoes(ctx), folhasAdesivagem(ctx, { plantaDaSala })); }
  for (const e of est) if (!so || so === e.codigo) {
    if (e.modelo.mundo) por(folhaAnotada(ctx, e), folhasNomes(ctx, e), folhaPlantaDoMundo(ctx, e), folhaLigacoes(ctx, e), folhaVistas(ctx, e), folhaExplodida(ctx, e), folhasFichas(ctx, e), folhasEsqueleto(ctx, e), folhasCorte(ctx, e), folhasPecas(ctx, e), folhasMateriais(ctx, e), folhasFabrica(ctx, e), folhasMontagem(ctx, e), folhasMecanismos(ctx, e), folhaMemorial(ctx, e));
    else por(folhaAnotada(ctx, e), folhaPlanta(ctx, e), folhaVistas(ctx, e), folhasBase(ctx, e), folhasCorte(ctx, e), folhasPecas(ctx, e), folhasFabrica(ctx, e), folhasMontagem(ctx, e), folhaMemorial(ctx, e));
  }
  if (!so || so === "geral") por(folhaEntrega(ctx));
  folhas.forEach((f, i) => { f.numero = i + 1; f.texto(406, 291, String(i + 1).padStart(2, "0"), { tam: 6.5, fonte: "t", alinha: "d", cor: C.azul }); });
  const capa = folhas.find((f) => f.indiceEm);
  if (capa) {
    // o índice junta as folhas repetidas ("Montagem passo a passo, 12 a 18")
    const ls = []; for (const f of folhas) { const u = ls[ls.length - 1], t = `${f.meta.grupo === "Geral" ? "" : f.meta.grupo + " · "}${f.meta.titulo}`.replace(" (continuação)", ""); if (u && u.t === t) u.ate = f.numero; else ls.push({ t, de: f.numero, ate: f.numero }); }
    const [x, y0] = capa.indiceEm, alt = Math.min(4, 58 / Math.ceil(ls.length / 2)), met = Math.ceil(ls.length / 2);
    ls.forEach((l, i) => { const cx = x + (i >= met ? 56 : 0), y = y0 + (i % met) * alt; let t = l.t; while (larguraDo(t, 2.3) > 43) t = t.slice(0, -2) + "…"; capa.texto(cx, y, String(l.de).padStart(2, "0") + (l.ate > l.de ? `-${String(l.ate).padStart(2, "0")}` : ""), { tam: 2.3, fonte: "b", cor: C.azul }); capa.texto(cx + 9, y, t, { tam: 2.3 }); });
  }
  return folhas;
}
