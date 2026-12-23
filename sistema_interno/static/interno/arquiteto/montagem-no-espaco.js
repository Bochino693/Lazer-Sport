/* ======================================================================
   AS FERRAMENTAS DO MONTADOR DENTRO DO EDITOR DE ESPAÇO.

   O espaço e o objeto são o mesmo Arquiteto: daqui a peça vai para os
   quatro cantos, se alinha e se espaça com a MESMA conta do montador
   (alinhar.js), e o que está na sala abre no montador para ser mexido.

     montagemNoEspaco(E, l)   as seções do painel do escolhido: abrir no
                              montador e "Repetir na base"
     alinharNoEspaco(E, l)    "Alinhar" e "Distribuir", com vários escolhidos
     abrirNoMontador(E, l)    salva e abre; "Devolver ao espaço" põe de volta

   A conta que decide (sem tela, com teste): planoNaBase(doc, l, op).
   ====================================================================== */
import * as A from "./alinhar.js";
import { cabeNaSala, corpoDe, novoId, prepararSala, sobrepoe } from "./motor.js";
import { el, botao, campoMedida, fichas, secao, avisar } from "./ui.js";

const a3 = (v) => Math.round(v * 1000) / 1000, copiar = (o) => JSON.parse(JSON.stringify(o)), MONTAR = "/site/objetos-3d/montar/";
/** Peça solta (poste, base, viga): gira livre. A máquina feita no montador também é uma peça no documento, mas tem frente, como as do site. */
const ePeca = (o) => o.tipo === "peca" && !String((o.peca || {}).tipo).startsWith("mq_");
export const JEITOS = [["cantos", "bi-bounding-box-circles", "Nos 4 cantos"], ["pontas", "bi-arrows-expand-vertical", "Nas 2 pontas"], ["meios", "bi-plus-circle-dotted", "Nos meios"], ["volta", "bi-border-outer", "Em volta"]];
/** O que está escolhido como um corpo só: uma coisa, ou o conjunto inteiro pela caixa dele. */
const corpoDos = (l) => { if (l.length === 1) return l[0]; const c = A.envolve(l); return { id: l[0].id, x: c.cx, y: c.y0, z: c.cz, r: 0, w: c.w, d: c.d, h: c.h }; };
/** A peça em que os cantos valem (a de baixo) ou, sem ela, a sala. */
export function basesDe(doc, l) {
  const ids = new Set(l.map((o) => o.id)), eu = corpoDos(l), q = A.limites(eu), embaixo = l.every((o) => o.tipo === "peca" || o.tipo === "criado") ? A.baseDe(eu, doc.objetos.filter((o) => !ids.has(o.id) && ["peca", "criado"].includes(o.tipo) && A.limites(o).y1 <= q.y1 + 0.01)) : null, s = prepararSala(doc.espaco);
  const c = embaixo && A.limites(embaixo), serve = c && q.cx > c.x0 - 0.3 && q.cx < c.x1 + 0.3 && q.cz > c.z0 - 0.3 && q.cz < c.z1 + 0.3;
  return { peca: serve ? embaixo : null, sala: { id: "", x: (s.x0 + s.x1) / 2, y: 0, z: (s.z0 + s.z1) / 2, r: 0, w: s.x1 - s.x0, d: s.z1 - s.z0, h: 0 } };
}
/** Já tem coisa neste lugar? A máquina não entra em cima de nada; a peça solta cruza com as outras (é montagem), menos com uma igual a ela. */
function ocupado(doc, l, base, eu, p) {
  const ids = new Set(l.map((o) => o.id)), q = corpoDe({ ...eu, ...p }), y = p.y || 0, solta = l.every(ePeca), igual = (o) => l.some((m) => o.tipo === "peca" && o.peca.tipo === m.peca.tipo && Math.abs(o.w - m.w) + Math.abs(o.d - m.d) + Math.abs(o.h - m.h) < 0.02);
  return doc.objetos.some((o) => o !== base && !ids.has(o.id) && !o.livre && (o.y || 0) < y + eu.h - 0.03 && (o.y || 0) + (o.h || 0) > y + 0.03 && (solta ? igual(o) : (o.h || 0) > 0.12) && sobrepoe(q, corpoDe(o), Math.min(0.03, eu.w / 4, eu.d / 4)));
}
/**
 * O que muda ao pôr `l` nos lugares da base: { mover: {id: {x, y, z, r}}, novas: [...], base }. Não mexe no documento.
 *   op: { tipo, onde: "peca" | "sala", recuo, cada }. A própria coisa vai para o lugar mais perto de onde já estava.
 *   O lugar que já tem coisa fica de fora (`ocupados`: quantos), e também o que poria uma cópia em cima da outra (`apertados`).
 */
export function planoNaBase(doc, l, { tipo = "cantos", onde = "peca", recuo = null, cada = 1 } = {}) {
  const b = basesDe(doc, l), base = onde === "peca" && b.peca ? b.peca : b.sala, naSala = base === b.sala, eu = corpoDos(l), deFrente = naSala && l.length === 1 && !ePeca(l[0]);
  // na sala, a máquina e o móvel viram com a parede: as costas nela, nunca de frente (no canto há dois jeitos; vale o mais parecido com o de agora)
  let quem = eu; if (deFrente) { const [X, Z] = [base.x - base.w / 2, base.z - base.d / 2], de = tipo === "pontas" && base.w >= base.d ? 90 : 0; quem = { ...eu, x: tipo === "meios" ? base.x : X, z: tipo === "pontas" && de ? base.z : Z, r: de }; }
  const pede = (r) => A.lugares({ ...quem, r }, base, { tipo, cada, recuo: recuo === null ? (deFrente ? 0.1 : 0) : recuo, altura: naSala ? eu.y || 0 : "cima", vira: deFrente }), aqui = (v) => v.reduce((m, p) => (Math.hypot(p.x - eu.x, p.z - eu.z) < Math.hypot(m.x - eu.x, m.z - eu.z) - 1e-9 ? p : m)), torto = (v) => Math.abs((((aqui(v).r - (eu.r || 0)) % 360) + 540) % 360 - 180);
  let lugares = pede(quem.r || 0); if (deFrente && tipo === "cantos") { const outro = pede(90); if (torto(outro) < torto(lugares)) lugares = outro; }
  // a sala em L não tem um dos quatro cantos da medida dela: o que cairia do lado de fora não entra
  if (naSala) { const s = prepararSala(doc.espaco), dentro = lugares.filter((p) => cabeNaSala(corpoDe({ ...eu, ...p }), s)); if (dentro.length) lugares = dentro; }
  const livres = lugares.filter((p) => !ocupado(doc, l, naSala ? null : base, eu, p)), ocupados = lugares.length - livres.length, longe = (p) => Math.hypot(p.x - eu.x, p.z - eu.z), base1 = naSala ? null : base;
  if (!livres.length) return { mover: {}, novas: [], base: base1, lugares: [], ocupados, apertados: 0 };
  // a própria coisa fica com o lugar mais perto; depois dela, só entra o que cabe sem uma cópia ficar em cima da outra
  const eleito = livres.reduce((m, p) => (longe(p) < longe(m) - 1e-9 ? p : m)), folga = Math.min(0.03, eu.w / 4, eu.d / 4), postos = [corpoDe({ ...eu, ...eleito })], cabem = new Set([eleito]);
  for (const p of livres) { if (p === eleito) continue; const q = corpoDe({ ...eu, ...p }); if (postos.some((k) => sobrepoe(q, k, folga))) continue; postos.push(q); cabem.add(p); }
  lugares = livres.filter((p) => cabem.has(p)); const perto = lugares.indexOf(eleito), apertados = livres.length - lugares.length;
  const leva = (o, p) => { if (l.length === 1) return { x: a3(p.x), y: a3(p.y), z: a3(p.z), r: a3(p.r) }; const [u, v] = A.noQuadro(eu, o.x, o.z), [x, z] = A.noMundo(p, u, v); return { x: a3(x), y: a3((o.y || 0) - (eu.y || 0) + p.y), z: a3(z), r: a3((((o.r || 0) + p.r) % 360 + 360) % 360) }; };
  const mover = {}, novas = []; for (const o of l) mover[o.id] = leva(o, lugares[perto]);
  lugares.forEach((p, i) => { if (i === perto) return; const g = l.length > 1 ? novoId() : ""; for (const o of l) { const n = { ...copiar(o), id: novoId(), ...leva(o, p) }; delete n.travado; delete n.livre; if (g) n.grupo = g; else { delete n.grupo; delete n.nomeGrupo; } novas.push(n); } });
  return { mover, novas, base: base1, lugares, ocupados, apertados };
}
/** Põe em todos os lugares, num passo só do desfazer. Peças em cima de uma peça ficam num conjunto com ela: andam juntas e abrem juntas no montador. */
export function porNaBase(E, l, op) {
  if (l.some((o) => o.travado)) { avisar("aviso", "Está travado", "Destrave para arrumar."); return null; }
  const p = planoNaBase(E.doc, l, op), quem = E.nome(l[0]), tinha = p.ocupados === 1 ? "Um lugar já estava ocupado e ficou como está." : p.ocupados ? `${p.ocupados} lugares já estavam ocupados e ficaram como estão.` : "", justo = p.apertados ? `Só ${p.lugares.length === 1 ? "cabe" : "cabem"} ${p.lugares.length} sem uma ficar em cima da outra.` : "";
  const mexe = l.some((o) => { const m = p.mover[o.id]; return m && (Math.hypot(m.x - o.x, m.y - (o.y || 0), m.z - o.z) > 0.005 || Math.abs(m.r - (o.r || 0)) > 0.1); });
  if (!p.novas.length && !mexe) { avisar("aviso", p.apertados && !p.ocupados ? "Não cabe mais de um" : "Esses lugares já estão ocupados", "Ficou tudo como estava: nada entra em cima de nada."); return null; }
  for (const o of l) Object.assign(o, p.mover[o.id]);
  if (p.base && l.length === 1 && p.base.tipo === "peca") { const g = p.base.grupo || novoId(), nome = p.base.nomeGrupo || E.nome(p.base); for (const o of [p.base, ...l, ...p.novas]) { o.grupo = g; o.nomeGrupo = nome; } }
  E.doc.objetos.push(...p.novas); const ids = [...l, ...p.novas].map((o) => o.id); E.mudou({ ids: p.base ? [...ids, p.base.id] : ids }); const vivos = ids.filter((i) => E.objeto(i)); E.escolher(vivos.filter((i) => l.some((o) => o.id === i)), { solta: true }); E.avisa("escolha");
  avisar("sucesso", p.novas.length ? `${p.lugares.length} em ${p.base ? E.nome(p.base) : "volta da sala"}` : `${quem} no lugar livre`, [!p.novas.length ? "" : l.length > 1 || !p.base ? `${quem}: cada um no seu lugar.` : "Todas na mesma medida, encostadas certinho.", justo, tinha].filter(Boolean).join(" "), { rotulo: "Desfazer", aoClicar: () => E.desfazer() }); return p;
}

/** O que está na sala abre no montador. `meu`: um objeto novo, a partir deste; sem isso, o próprio, que volta para o lugar dele. */
export async function abrirNoMontador(E, l, meu = false) {
  const grupo = l[0].grupo && l.length > 1 && l.every((o) => o.grupo === l[0].grupo) ? l[0].grupo : "", projeto = (E.dados.projeto || {}).id || (location.pathname.match(/\/(\d+)\/?$/) || [])[1];
  if (!projeto) { avisar("aviso", "Abra o projeto primeiro"); return; }
  if (!(await E.guardar())) { avisar("aviso", "Ainda não salvou", "Salve o projeto e toque de novo: o montador lê o que está salvo."); return; }
  const q = new URLSearchParams({ projeto, ...(grupo ? { grupo } : { objeto: l[0].id }), ...(meu ? { meu: "1" } : {}) }); E.sair(`${E.enderecoDoMontador || MONTAR}?${q}`);
}

let recuo = null, cada = 1, onde = "peca";
export function montagemNoEspaco(E, l) {
  const conjunto = l.length > 1 && l[0].grupo && l.every((o) => o.grupo === l[0].grupo); if (!l.length || (l.length > 1 && !conjunto)) return [];
  const pecas = l.every((o) => ["peca", "criado"].includes(o.tipo)), area = l.length === 1 && l[0].tipo === "area", s = [], travado = l.some((o) => o.travado);
  // o montador é do superadministrador (views_montar_3d.py): quem não abre nem vê o botão
  if (E.dados.montador) s.push(secao("No montador", el("div", { class: "aq-linha" }, pecas ? botao({ icone: "bi-bounding-box", texto: l.length > 1 || !l[0].grupo ? "Editar este objeto" : "Editar esta peça", titulo: "Abre no montador; depois volta para este lugar", classe: "aq-botao--ok", desligado: travado, aoClicar: () => abrirNoMontador(E, l) }) : null, botao({ icone: "bi-box-arrow-up-right", texto: "Fazer o meu a partir deste", titulo: "Um objeto novo no acervo; este fica como está", aoClicar: () => abrirNoMontador(E, l, true) }))));
  if (area || l.length > 60) return s;
  const b = basesDe(E.doc, l), nele = b.peca ? onde : "sala", pode = (E.doc.objetos.length + l.length * 3) <= 860;
  s.push(secao("Repetir", b.peca ? fichas({ classe: "aq-fichas--nivel", rotulo: "Onde", valor: nele, opcoes: [{ v: "peca", nome: `Em ${E.nome(b.peca)}` }, { v: "sala", nome: "Na sala" }], aoMudar: (v) => { onde = v; E.avisa("escolha"); } }) : el("p", { class: "aq-mini", text: "Nos cantos e nas paredes da sala." }),
    el("div", { class: "aq-linha" }, JEITOS.map(([t, ic, n]) => botao({ icone: ic, texto: n, desligado: travado || !pode, aoClicar: () => porNaBase(E, l, { tipo: t, onde: nele, recuo, cada }) }))),
    el("div", { class: "aq-grade2" }, campoMedida({ rotulo: "Recuo", valor: recuo === null ? (nele === "sala" && l.length === 1 && !ePeca(l[0]) ? 0.1 : 0) : recuo, min: -5, max: 10, passo: 0.05, aoMudar: (v) => { recuo = v; } }), campoMedida({ rotulo: "A cada", valor: cada, min: 0.2, max: 20, passo: 0.1, aoMudar: (v) => { cada = v; } }))));
  return s;
}

const LADOS = [["bi-align-start", "Pela esquerda", "esquerda"], ["bi-align-center", "Pelo meio", "meio"], ["bi-align-end", "Pela direita", "direita"], ["bi-align-top", "Pelo fundo", "fundo"], ["bi-align-middle", "Pelo meio, de frente para o fundo", "centro"], ["bi-align-bottom", "Pela frente", "frente"]];
export function alinharNoEspaco(E, l) {
  const vai = (mover) => { for (const o of l) if (!o.travado && mover[o.id]) for (const [k, v] of Object.entries(mover[o.id])) o[k] = a3(v); E.mudou({ ids: l.map((o) => o.id), posicao: true }); E.avisa("escolha"); };
  const distribui = (eixo) => () => { const { mover, vao } = A.distribuir(l, eixo); vai(mover); if (vao < 0) avisar("aviso", "Não sobra espaço entre elas", "Afaste a primeira da última e toque de novo."); };
  return [secao("Alinhar", el("div", { class: "aq-linha" }, LADOS.map(([ic, titulo, como]) => botao({ icone: ic, titulo, classe: "aq-botao--icone", aoClicar: () => vai(A.alinhar(l, como)) })))),
    secao("Distribuir", el("div", { class: "aq-linha" }, botao({ icone: "bi-distribute-horizontal", texto: "Espaço igual de lado", desligado: l.length < 3, aoClicar: distribui("x") }), botao({ icone: "bi-distribute-vertical", texto: "Espaço igual ao fundo", desligado: l.length < 3, aoClicar: distribui("z") })))];
}
