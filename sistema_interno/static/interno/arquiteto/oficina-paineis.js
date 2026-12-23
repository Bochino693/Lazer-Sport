/* ======================================================================
   OS PAINÉIS do montador de objeto:
     painelPor         as peças para pôr (ou para trocar a que está escolhida)
     painelOrganizar   nos 4 cantos, alinhar, repetir, espelhar, juntar pontas
     painelPecas       a lista de tudo, em árvore: esconder, travar, dar nome
     painelObjeto      o nome, guardar, baixar, "Pôr num espaço", ligar ao cadastro
   Cada um monta a sua caixa uma vez e devolve a função que roda ao abrir.
   As fotos dos cartões são do próprio 3D (colecao.js, E.fotoDe).
   ====================================================================== */
import * as M from "./motor.js";
import * as A from "./alinhar.js";
import * as P from "./oficina-pecas.js";
import { ELEMENTOS, nomeDoBloco } from "./elementos.js";
import { BLOCOS } from "./blocos.js";
import { JEITOS, arrumarNa, escolherBase, alinhares } from "./oficina-inspetor.js";
import { abrirGaleria, novaMaquina } from "./oficina-maquina.js";
import { abrirBrinquedao, novoBrinquedo } from "./oficina-inicio.js";
import { TEMAS } from "./casa.js";
import { el, icone, botao, fichas, campoMedida, campoTexto, paleta, secao, vazio, avisar } from "./ui.js";

const a4 = A.fino, limpo = (s) => String(s || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase(), med = (w, d, h) => `${M.metros(w)} × ${M.metros(d)}${h ? ` · alt. ${M.metros(h)}` : ""} m`;

/* ====================================================================== PÔR */
const ABAS = [["prontas", "Mais usadas"], ["formas", "Formas"], ["estrutura", "Estrutura"], ["brincar", "Brincadeiras"], ["esporte", "Esporte"], ["brinquedos", "Brinquedos"], ["elementos", "Elementos"], ["moveis", "Móveis"], ["maquinas", "Máquinas"], ["guardados", "Guardados"], ["acervo", "Do acervo"]];
export function painelPor(E, caixa) {
  let aba = "prontas", busca = "", arrastou = 0; const recado = el("div", { class: "aq-nota of-trocando", hidden: true }), lista = el("div", { class: "aq-cartoes of-por" }), campo = campoTexto({ dica: "Buscar em tudo" }), abas = fichas({ classe: "aq-abas", rotulo: "O que pôr", valor: aba, opcoes: ABAS.map(([v, nome]) => ({ v, nome })), aoMudar: (v) => { aba = v; busca = campo.campo.value = ""; E.semFilaDeFotos(); mostrar(); } });
  campo.campo.setAttribute("aria-label", "Buscar"); campo.campo.addEventListener("input", () => { busca = campo.campo.value.trim(); mostrar(); }); caixa.append(recado, abas, campo, lista);
  /** Põe, ou troca a que a pessoa pediu para trocar: a nova fica no mesmo canto da arrumação. */
  const poe = async (fazer) => {
    let l; try { l = [await fazer()].flat().filter(Boolean); } catch (e) { avisar("erro", "Não deu para pôr", e.message); return; } if (!l.length) return; const velho = E.trocando && E.objeto(E.trocando);
    if (velho && l.length === 1) { const n = P.trocarNoLugar(E.doc, velho, l[0]); E.trocando = null; E.desenharTudo(); E.andou([n.id], { solta: false }); E.escolher(n.id, { solta: true }); E.abrirPainel(null); avisar("sucesso", `${E.nome(n)}: no lugar da outra`, "As demais continuam como estavam.", { rotulo: "Desfazer", aoClicar: E.desfazer }); return; }
    E.trocando = null; if (l.length === 1) E.porNova(l[0]); else E.porConjunto(l); if (E.celular.matches) E.abrirPainel(null);
  };
  const olho = new IntersectionObserver((l) => { for (const x of l) if (x.isIntersecting) { olho.unobserve(x.target); if (x.target.__foto) x.target.__foto(); } }, { rootMargin: "140px" });
  function cartao({ chave, nome, sub, ic = "bi-box", cor, fazer, foto, selo }) {
    const q = el("span", { class: "aq-el-foto", estilo: { "--cor": cor || "" } }, icone(ic)), b = el("button", { type: "button", title: "Pôr: " + nome, on: { click: () => { if (performance.now() - arrastou > 250) poe(fazer); }, pointerdown: (e) => { let pronto = null; if (E.trocando) return; Promise.resolve(fazer()).then((v) => { pronto = v; }).catch(() => {}); E.arrastarNovo(e, () => pronto, (saiu) => { if (saiu) arrastou = performance.now(); }); }, dragstart: (e) => e.preventDefault() } }, q, el("strong", { text: nome }), el("small", {}, ...String(sub || "").split(" · ").filter(Boolean).map((t) => el("span", { text: t }))), selo ? el("em", { text: selo }) : null), c = el("div", { class: "aq-el" }, b);
    const pinta = (u) => { if (u && q.isConnected) { q.replaceChildren(el("img", { src: u, alt: "", draggable: "false" })); q.classList.add("aq-el-foto--pronta"); } }; c.__foto = foto ? () => pinta(foto) : () => Promise.resolve(fazer()).then((l) => l && E.fotoDe("of-" + chave, () => [l].flat())).then(pinta).catch(() => {}); olho.observe(c); return c;
  }
  const grade = (l) => el("div", { class: "aq-els" }, l), sub = (t) => el("h4", { class: "aq-subtitulo", text: t }), acha = (n) => !busca || limpo(n).includes(limpo(busca));
  const daPeca = (k, extra = {}) => { const p = P.PRONTAS[k] || P.PECAS[k], d = p.d; return cartao({ chave: k + JSON.stringify(extra.d || ""), nome: extra.nome || p.nome, sub: (extra.sub || [d.largura || d.comprimento || d.diametro, d.profundidade].filter(Boolean).map((v) => M.metros(v)).join(" × ") + (d.altura ? ` · alt. ${M.metros(d.altura)}` : "") + " m"), ic: p.icone, cor: p.cor, fazer: () => { const o = P.novaPeca(k); if (extra.d) Object.assign(o.peca.d, extra.d); return o; } }); };
  const grupos = {
    prontas() {
      const usadas = (E.dados.biblioteca.mais_usadas || []).filter((u) => P.PECAS[u.tipo] && acha(P.PECAS[u.tipo].nome)), c = [grade(Object.keys(P.PRONTAS).filter((k) => acha(P.PRONTAS[k].nome)).map((k) => daPeca(k)))];
      if (usadas.length) c.push(sub("As que vocês mais usam"), grade(usadas.map((u) => { const v = u.d.altura || u.d.comprimento || u.d.largura; return daPeca(u.tipo, { d: u.d, nome: P.PECAS[u.tipo].nome + (v ? ` ${M.metros(v)} m` : ""), sub: `${u.vezes} vezes` }); }))); return c;
    },
    ...Object.fromEntries(["formas", "estrutura", "brincar", "esporte"].map((g) => [g, () => [grade(Object.entries(P.PECAS).filter(([, p]) => p.grupo === g && acha(p.nome)).map(([k]) => daPeca(k)))]])),
    brinquedos() { return [busca ? null : el("button", { type: "button", class: "of-chamada", on: { click: () => abrirBrinquedao(E) } }, icone("bi-stars"), el("span", {}, el("strong", { text: "Escolher pela medida e receber ideias" }), el("small", { text: "Brinquedão, mundo de bolinhas, trampolins, baby, ninja, campo…" })), icone("bi-chevron-right")), grade(Object.entries(E.catalogo.areas).filter(([, a]) => acha(a.nome)).map(([k, a]) => cartao({ chave: "area-" + k, nome: a.nome, sub: `a partir de ${med(a.min[0], a.min[1])}`, ic: a.icone, fazer: () => novoBrinquedo(E, k) })))].filter(Boolean); },
    elementos() { const l = [["Mundo de bolinhas", ELEMENTOS.mundo], ["Brinquedão", ELEMENTOS.blocos], ["Parque de trampolins", ELEMENTOS.parque]]; return l.flatMap(([t, ks]) => { const q = ks.filter((k) => acha(nomeDoBloco({ t: k }) + " " + BLOCOS[k].nome)); return q.length ? [sub(t), grade(q.map((k) => cartao({ chave: "el-" + k, nome: nomeDoBloco({ t: k }), sub: BLOCOS[k].sub || "", ic: BLOCOS[k].icone, cor: BLOCOS[k].cor, fazer: () => E.elemento(k) })))] : []; }); },
    moveis() { return Object.entries(M.GRUPOS_DO_APOIO).flatMap(([g, nome]) => { const l = Object.entries(M.APOIO).filter(([, a]) => a.grupo === g && acha(a.nome)); return l.length ? [sub(nome), grade(l.map(([k, a]) => cartao({ chave: "apoio-" + k, nome: a.nome, sub: med(a.w, a.d, a.h), ic: "bi-shop", fazer: () => M.novoApoio(k) })))] : []; }); },
    maquinas() {
      const poeModelo = (k) => poe(() => novaMaquina(E, k)), itens = E.catalogo.itens.filter((i) => i.tipo !== "grande" && !i.conjunto && acha(i.nome));
      return [busca ? null : el("button", { type: "button", class: "of-chamada", on: { click: () => abrirGaleria(E, { aoEscolher: poeModelo }) } }, icone("bi-joystick"), el("span", {}, el("strong", { text: "Montar uma máquina nossa" }), el("small", { text: "Gabinete, medida, cores, luz e a arte de cada face" })), icone("bi-chevron-right")), sub("Do cadastro, como estão no site"), grade(itens.map((i) => cartao({ chave: "item-" + i.id, nome: i.nome, sub: med(i.medidas[1], i.medidas[2], i.medidas[0]), ic: "bi-joystick", foto: i.capa, fazer: () => M.novoItem(i.id, E.catalogo) })))].filter(Boolean);
    },
    guardados() { const l = [...E.colecao.values()].filter((g) => acha(g.nome) && !(E.dados.montagem && g.montagem === E.dados.montagem.id)).sort((a, b) => b.id - a.id); return l.length ? [el("p", { class: "aq-mini", text: "O que a equipe guardou, aqui e nos espaços. Entra em peças, para mexer." }), grade(l.slice(0, 200).map((g) => cartao({ chave: "col-" + g.id, nome: g.nome, sub: med(g.w, g.d, g.h) + (g.quantos > 1 ? ` · ${g.quantos} peças` : ""), ic: "bi-bookmark-heart", fazer: async () => { const [q] = await E.daColecao([g.id]); return q ? E.clonar(q.objetos) : null; } })))] : [vazio("bi-bookmark-heart", busca ? "Nada guardado com esse nome." : "Nada guardado ainda. Escolha qualquer peça e toque em Guardar a peça.")]; },
    acervo() {
      const b = E.dados.biblioteca, um = (de, x) => { const t = x.medidas || []; return cartao({ chave: `arq-${de}-${x.id}`, nome: x.nome, sub: t.length === 3 ? med(t[1], t[2], t[0]) : "", ic: "bi-file-earmark-binary", fazer: () => ({ id: M.novoId(), tipo: "arquivo", de, ref: x.id, nome: x.nome, x: 0, y: 0, z: 0, r: 0, w: t[1] || 1, d: t[2] || 1, h: t[0] || 1 }) }); }, c = [];
      for (const [t, k, de] of [["Peças do laboratório", "modulos", "modulo"], ["Objetos dos brinquedos", "objetos", "objeto"], ["Dos projetos", "projetos", "projeto"], ["Da fábrica", "fabrica", "fabrica"]]) { const l = (b[k] || []).filter((x) => acha(x.nome)); if (l.length) c.push(sub(t), grade(l.slice(0, 120).map((x) => um(de, x)))); }
      if (!busca && E.dados.pode_site) c.unshift(botao({ icone: "bi-mortarboard", texto: "Aprender de um arquivo da fábrica", titulo: "As peças que se repetem num .3ds, .dae ou .obj viram peças daqui", classe: "aq-botao--leve", aoClicar: () => import("./oficina-aprender.js").then((m) => m.abrirAprender(E, () => mostrar())) })); return c.some((x) => x.classList.contains("aq-els")) ? c : [...c, vazio("bi-box-seam", busca ? "Nada com esse nome." : "O acervo ainda não tem arquivos 3D.")];
    },
  };
  function mostrar() { olho.disconnect(); if (!busca) { lista.replaceChildren(...grupos[aba]()); lista.scrollTop = 0; return; } const c = ABAS.flatMap(([k, nome]) => { const q = grupos[k](); return q.some((x) => x.classList.contains("aq-els") && x.children.length) ? [sub(nome), ...q.filter((x) => x.classList.contains("aq-els") && x.children.length)] : []; }); lista.replaceChildren(...(c.length ? c : [vazio("bi-search", "Nada com esse nome. Tente uma palavra só.")])); }
  E.ao("colecao", () => { if (E.painel === "por") mostrar(); }); mostrar();
  return (x = {}) => {
    if (!x.trocar) E.trocando = null; const o = E.trocando && E.objeto(E.trocando); recado.hidden = !o; if (o) recado.replaceChildren(icone("bi-shuffle"), el("span", { text: `Escolha o que entra no lugar de ${E.nome(o)}.` }), botao({ texto: "Cancelar", classe: "aq-botao--leve", aoClicar: () => { E.trocando = null; E.abrirPainel(null); } })); if (x.aba && x.aba !== aba) { [...abas.children].forEach((b, i) => { if (ABAS[i][0] === x.aba) b.click(); }); }
  };
}
/* ====================================================================== ARRUMAR */
export function painelOrganizar(E, caixa) {
  const linha = { n: 4, vao: 0, para: "direita" }, gradeOp = { nx: 3, nz: 2, vaoX: 0.5, vaoZ: 0.5 }, roda = { n: 6, raio: 2, graus: 360 };
  const num = (rotulo, valor, aoMudar, x = {}) => campoMedida({ rotulo, valor, aoMudar, min: 0, max: 40, ...x }), conta = (r, v, f, min = 2, max = 60) => num(r, v, f, { unidade: "", casas: 0, passo: 1, min, max });
  /** Repete o que está escolhido (uma peça ou um conjunto) nos lugares que `f(corpo)` devolve. */
  function repete(f, oQue) {
    const l = E.escolhidos(); if (!l.length) return; const t = A.envolve(l.map(E.corpo)), um = l.length === 1, corpo = um ? E.corpo(l[0]) : { id: "", x: t.cx, y: 0, z: t.cz, r: 0, caixa: { x0: -t.w / 2, x1: t.w / 2, y0: t.y0, y1: t.y1, z0: -t.d / 2, z1: t.d / 2 } }, lugares = f(corpo, t); if (l.length * lugares.length + E.doc.objetos.length > 2900) { avisar("aviso", "Peças demais", "Diminua a quantidade."); return; } const novas = [];
    if (!lugares.length) return; for (const p of lugares) { const n = um ? [Object.assign(P.copiaLigada(l[0]), p)] : E.clonar(l); if (!um) for (const o of n) { const q = A.girarEmVolta({ ...o, x: o.x, z: o.z }, [t.cx, t.cz], p.r || 0); Object.assign(o, { x: a4(q.x + p.x - t.cx), z: a4(q.z + p.z - t.cz), y: a4((o.y || 0) + p.y), r: q.r }); } novas.push(...n); }
    const ids = E.por(novas, { escolher: false }); E.escolher([...l.map((o) => o.id), ...ids], { solta: true }); E.enquadrar(420); avisar("sucesso", `${lugares.length + 1} ${oQue}`, um ? "As cópias são ligadas: mudar uma muda todas." : "", { rotulo: "Desfazer", aoClicar: E.desfazer });
  }
  const outra = (texto, faz) => () => { const ids = [...E.sel]; E.pedirToque({ texto, icone: "bi-hand-index-thumb", aoTocar: ([b]) => { if (!b || ids.includes(b.id)) return; faz(ids, A.limites(E.corpo(b)), b); } }); };
  /** Leva o conjunto escolhido por um passo só, contado pela caixa de todos. */
  const levar = (ids, f) => { const c = A.envolve(ids.map((id) => E.corpo(E.objeto(id)))), q = f({ id: "", x: 0, y: 0, z: 0, r: 0, caixa: c }), m = {}; for (const id of ids) { const o = E.objeto(id); m[id] = { x: a4(o.x + (q.x || 0)), y: a4(Math.max(0, (o.y || 0) + (q.y || 0))), z: a4(o.z + (q.z || 0)) }; } E.mover(m); E.escolher(ids, { solta: true }); };
  const tile = (ic, nome, f, desligado) => el("button", { type: "button", disabled: !!desligado, on: { click: f } }, icone(ic), el("span", { text: nome }));
  function vigaEntre([a, b]) { const e = A.entrePontos(a, b); if (e.comprimento < 0.05) { avisar("aviso", "Os pontos são o mesmo", "Toque em dois lugares diferentes."); return; } const o = P.novaPeca("viga"); Object.assign(o.peca.d, { comprimento: e.comprimento, sobe: e.sobe }); Object.assign(o, { x: e.x, z: e.z, y: 0, r: e.r }); const [id] = E.por(o, { escolher: false }), v = E.objeto(id), q = A.limites(E.corpo(v)); v.y = a4(Math.max(0, e.y - (q.y0 + q.y1) / 2)); E.andou([id]); E.escolher(id); avisar("sucesso", `Viga de ${M.metros(e.comprimento)} m`, "De um ponto ao outro.", { rotulo: "Desfazer", aoClicar: E.desfazer }); }
  /** Barras ligando as peças em pé escolhidas, uma na outra, em volta. */
  function barraEmVolta() {
    const l = E.escolhidos(), c = l.map((o) => ({ o, q: A.limites(E.corpo(o)) })), mx = c.reduce((s, p) => s + p.q.cx, 0) / c.length, mz = c.reduce((s, p) => s + p.q.cz, 0) / c.length, roda2 = c.sort((a, b) => Math.atan2(a.q.cz - mz, a.q.cx - mx) - Math.atan2(b.q.cz - mz, b.q.cx - mx)), topo = Math.min(...c.map((p) => p.q.y1)), novas = [], grossa = Math.min(0.1, ...c.map((p) => Math.min(p.q.w, p.q.d)));
    const pares = roda2.length === 2 ? [[0, 1]] : roda2.map((_, i) => [i, (i + 1) % roda2.length]); for (const [i, j] of pares) { const a = roda2[i].q, b = roda2[j].q, e = A.entrePontos([a.cx, 0, a.cz], [b.cx, 0, b.cz]), o = P.novaPeca("viga"); Object.assign(o.peca.d, { comprimento: e.comprimento, diametro: grossa, sobe: 0 }); Object.assign(o, { x: e.x, z: e.z, r: e.r, y: a4(topo - grossa) }); novas.push(o); }
    const ids = E.por(novas, { escolher: false }); E.escolher(ids, { solta: true }); avisar("sucesso", `${novas.length} ${novas.length > 1 ? "barras" : "barra"} no alto`, "Ligam uma peça à outra, na altura do topo.", { rotulo: "Desfazer", aoClicar: E.desfazer });
  }
  function mostrar() {
    const l = E.escolhidos().filter((o) => !o.travado), um = l.length === 1 ? l[0] : null, c = [];
    if (!l.length) { caixa.replaceChildren(vazio("bi-hand-index-thumb", "Escolha uma peça no desenho: aqui ela vai para os 4 cantos, se repete, se alinha e se espelha."), secao("Juntar pontas", el("div", { class: "of-jeitos" }, tile("bi-slash-lg", "Viga entre 2 pontos", viga)))); return; }
    if (um) c.push(secao("Repetir na base", el("p", { class: "aq-mini", text: `${E.nome(um)} vai para cada lugar da peça de baixo, encostada certinho.` }), el("div", { class: "of-jeitos" }, JEITOS.map(([t, ic, n]) => tile(ic, n, () => arrumarNa(E, t)))), botao({ icone: "bi-hand-index-thumb", texto: "Tocar na base", titulo: "Escolher em qual peça os cantos valem", classe: "aq-botao--leve", aoClicar: () => escolherBase(E, "cantos") })));
    if (l.length > 1) c.push(...alinhares(E));
    c.push(secao("Repetir em linha", el("div", { class: "aq-grade2" }, conta("Quantas", linha.n, (v) => { linha.n = v; }), num("Espaço entre", linha.vao, (v) => { linha.vao = v; }, { passo: 0.05 })), fichas({ classe: "aq-fichas--nivel", rotulo: "Para onde", valor: linha.para, opcoes: [{ v: "direita", nome: "Direita" }, { v: "esquerda", nome: "Esquerda" }, { v: "frente", nome: "Frente" }, { v: "fundo", nome: "Fundo" }, { v: "cima", nome: "Para cima" }], aoMudar: (v) => { linha.para = v; } }), botao({ icone: "bi-three-dots", texto: "Repetir", classe: "aq-botao--ok", aoClicar: () => repete((q) => A.emLinha(q, { n: linha.n, vao: linha.vao, eixo: { direita: "x", esquerda: "x", frente: "z", fundo: "z", cima: "y" }[linha.para], volta: ["esquerda", "fundo"].includes(linha.para) }), "em linha") })));
    c.push(secao("Repetir em grade", el("div", { class: "aq-grade2" }, conta("De lado", gradeOp.nx, (v) => { gradeOp.nx = v; }, 1), conta("De fundo", gradeOp.nz, (v) => { gradeOp.nz = v; }, 1), num("Espaço ao lado", gradeOp.vaoX, (v) => { gradeOp.vaoX = v; }, { passo: 0.05 }), num("Espaço ao fundo", gradeOp.vaoZ, (v) => { gradeOp.vaoZ = v; }, { passo: 0.05 })), botao({ icone: "bi-grid-3x3-gap", texto: "Repetir", aoClicar: () => repete((q) => A.emGrade(q, gradeOp), "em grade") })));
    const base = E.base(l.map((o) => o.id)), cb = base && A.limites(E.corpo(base)), t = A.envolve(l.map(E.corpo));
    c.push(secao("Repetir em roda", el("div", { class: "aq-grade2" }, conta("Quantas", roda.n, (v) => { roda.n = v; }), num("Volta", roda.graus, (v) => { roda.graus = v; }, { unidade: "°", casas: 0, min: 30, max: 360, passo: 15 })), el("div", { class: "aq-linha" }, base ? botao({ icone: "bi-bullseye", texto: "Em volta da base", titulo: `Em volta do meio de ${E.nome(base)}`, desligado: Math.hypot(t.cx - cb.cx, t.cz - cb.cz) < 0.05, aoClicar: () => repete((q) => A.emRoda(q, { n: roda.n, centro: [cb.cx, cb.cz], graus: roda.graus }), "em roda") }) : null, botao({ icone: "bi-hand-index-thumb", texto: "Tocar no centro", aoClicar: () => { const ids = [...E.sel]; E.pedirToque({ texto: "Toque no centro da roda.", ponto: true, vazio: true, aoTocar: ([p]) => { E.escolher(ids, { solta: true }); repete((q) => A.emRoda(q, { n: roda.n, centro: [p.p[0], p.p[2]], graus: roda.graus }), "em roda"); } }); } }))));
    const cx = cb ? cb.cx : t.x1, cz = cb ? cb.cz : t.z1, espelho = (eixo, copia) => () => { const em = eixo === "x" ? cx : cz, q = E.escolhidos(), n = copia ? E.clonar(q) : q, m = {}; n.forEach((o, i) => { const p = A.espelhar(E.corpo(q[i]), eixo, em); if (copia) Object.assign(o, p); else m[o.id] = p; if (o.peca && o.peca.d.espelhado !== undefined) o.peca.d.espelhado = o.peca.d.espelhado ? 0 : 1; }); if (copia) E.por(n); else { E.mover(m); E.desenharTudo(); } };
    c.push(secao("Espelhar", el("p", { class: "aq-mini", text: cb ? `Pelo meio de ${E.nome(base)}.` : "Pela borda da peça." }), el("div", { class: "of-jeitos" }, tile("bi-symmetry-vertical", "Cópia do outro lado", espelho("x", true)), tile("bi-symmetry-horizontal", "Cópia ao fundo", espelho("z", true)), tile("bi-arrow-left-right", "Virar de lado", espelho("x", false)), tile("bi-arrow-down-up", "Virar de fundo", espelho("z", false)))));
    c.push(secao("Encostar noutra peça", el("p", { class: "aq-mini", text: "Escolha o jeito e toque na outra peça." }), el("div", { class: "of-jeitos" }, tile("bi-layer-forward", "Em cima", outra("Toque na peça que fica embaixo.", (ids, b) => levar(ids, (q) => { const n = A.emCimaDe(q, { id: "b", caixa: b, x: 0, y: 0, z: 0, r: 0 }); return { y: n.y }; }))), tile("bi-bullseye", "Em cima, no meio", outra("Toque na peça que fica embaixo.", (ids, b) => levar(ids, (q) => A.emCimaDe(q, { id: "b", caixa: b, x: 0, y: 0, z: 0, r: 0 }, { centra: true })))),
      ...[["bi-align-start", "À direita", "direita"], ["bi-align-end", "À esquerda", "esquerda"], ["bi-align-top", "Na frente", "frente"], ["bi-align-bottom", "Ao fundo", "fundo"]].map(([ic, n, lado]) => tile(ic, n, outra("Toque na peça em que ela encosta.", (ids, b) => levar(ids, (q) => A.encostar(q, { id: "b", caixa: b, x: 0, y: 0, z: 0, r: 0 }, lado))))))));
    c.push(secao("Juntar pontas", el("div", { class: "of-jeitos" }, tile("bi-slash-lg", "Viga entre 2 pontos", viga), tile("bi-bounding-box", "Barra em volta", barraEmVolta, l.length < 2)), l.length < 2 ? el("p", { class: "aq-mini", text: "Barra em volta: escolha antes os postes (botão Escolher todas)." }) : null));
    c.push(secao("Girar em volta de um ponto", el("div", { class: "aq-linha" }, [15, 45, 90].map((g) => botao({ texto: `${g}°`, aoClicar: () => { const ids = [...E.sel]; E.pedirToque({ texto: `Toque no ponto do giro: ${g}°.`, ponto: true, vazio: true, aoTocar: ([p]) => { const m = {}; for (const id of ids) m[id] = A.girarEmVolta(E.objeto(id), [p.p[0], p.p[2]], g); E.mover(m); E.escolher(ids, { solta: true }); } }); } })))));
    caixa.replaceChildren(...c);
  }
  function viga() { E.pedirToque({ texto: "Toque no primeiro ponto.", depois: "Agora no segundo ponto.", quantos: 2, ponto: true, icone: "bi-slash-lg", aoTocar: ([a, b]) => vigaEntre([a.p, b.p]) }); }
  E.ao("escolha", () => { if (E.painel === "organizar") mostrar(); }); return mostrar;
}

/* ====================================================================== PEÇAS */
export function painelPecas(E, caixa) {
  let busca = ""; const abertos = new Set(), campo = campoTexto({ dica: "Buscar uma peça" }), lista = el("ul", { class: "of-arvore" }), conta = el("p", { class: "aq-mini" }); campo.campo.setAttribute("aria-label", "Buscar uma peça"); campo.campo.addEventListener("input", () => { busca = campo.campo.value; mostrar(); }); caixa.append(campo, conta, lista);
  const olhos = (ids) => { const l = ids.map(E.objeto), esc = l.every((o) => o.oculto), trav = l.every((o) => o.travado); return [botao({ icone: esc ? "bi-eye-slash" : "bi-eye", titulo: esc ? "Mostrar" : "Esconder", classe: "aq-botao--icone", ligado: esc, aoClicar: () => { E.marcarNaPeca(ids, "oculto", !esc); mostrar(); } }), botao({ icone: trav ? "bi-lock-fill" : "bi-unlock", titulo: trav ? "Destravar" : "Travar", classe: "aq-botao--icone", ligado: trav, aoClicar: () => { E.marcarNaPeca(ids, "travado", !trav); mostrar(); } })]; };
  function um(o) { return el("li", { class: o.oculto ? "of-oculta" : "" }, el("button", { type: "button", "aria-pressed": String(E.sel.has(o.id)), on: { click: (e) => E.escolher(o.id, { solta: true, soma: e.shiftKey || e.ctrlKey || e.metaKey || E.varias }), dblclick: () => E.enquadrar(480, [o.id]) } }, el("span", { class: "of-cor", estilo: { background: (o.peca || {}).cor || (o.cores || {}).cor || "" } }), el("span", {}, el("b", { text: E.nome(o) }), el("small", { text: med(o.w, o.d, o.h) })), o.liga ? icone("bi-link-45deg") : null), ...olhos([o.id])); }
  function mostrar() {
    const l = E.doc.objetos, g = new Map(), c = [], serve = (o) => !busca || limpo(E.nome(o) + " " + (o.nomeGrupo || "")).includes(limpo(busca)), ocultas = l.filter((o) => o.oculto).length; for (const o of l) if (o.grupo) g.set(o.grupo, [...(g.get(o.grupo) || []), o]); const feito = new Set();
    for (const o of l) { if (!serve(o)) continue; if (!o.grupo || g.get(o.grupo).length < 2) { c.push(um(o)); continue; } if (feito.has(o.grupo)) continue; feito.add(o.grupo); const q = g.get(o.grupo), ab = abertos.has(o.grupo) || !!busca, ids = q.map((x) => x.id); c.push(el("li", { class: "of-grupo" }, el("button", { type: "button", class: "of-abre", "aria-expanded": String(ab), title: ab ? "Fechar o grupo" : "Ver as peças do grupo", on: { click: () => { if (ab) abertos.delete(o.grupo); else abertos.add(o.grupo); mostrar(); } } }, icone(ab ? "bi-chevron-down" : "bi-chevron-right")), el("button", { type: "button", "aria-pressed": String(ids.every((id) => E.sel.has(id))), on: { click: () => E.escolher(ids, { solta: true }), dblclick: () => E.enquadrar(480, ids) } }, icone("bi-collection"), el("span", {}, el("b", { text: o.nomeGrupo || "Grupo" }), el("small", { text: `${q.length} peças` }))), ...olhos(ids))); if (ab) c.push(el("li", { class: "of-dentro" }, el("ul", { class: "of-arvore" }, q.filter(serve).slice(0, 300).map(um)))); if (c.length > 400) break; }
    conta.replaceChildren(el("span", { text: `${l.length} ${l.length === 1 ? "peça" : "peças"}${ocultas ? `, ${ocultas} ${ocultas > 1 ? "escondidas" : "escondida"}` : ""}` }), ocultas ? botao({ texto: "Mostrar todas", classe: "aq-botao--leve", aoClicar: () => { E.marcarNaPeca(l.filter((o) => o.oculto).map((o) => o.id), "oculto", false); mostrar(); } }) : ""); lista.replaceChildren(...(c.length ? c : [el("li", {}, vazio("bi-box", l.length ? "Nenhuma peça com esse nome." : "Nenhuma peça ainda. Comece por Pôr."))]));
  }
  for (const n of ["mudou", "escolha"]) E.ao(n, () => { if (E.painel === "pecas") mostrar(); }); return mostrar;
}

/* ====================================================================== OBJETO */
export function painelObjeto(E, caixa) {
  let corAberta = "", tempoDaCor = 0; const G = () => E.guardar;
  function mostrar() {
    const m = E.dados.montagem, t = E.total(), n = E.doc.objetos.length, areas = E.doc.objetos.filter((o) => o.tipo === "area"), lado = E.lado();
    /** Uma cor trocada em todas as peças de uma vez: o jeito rápido de fazer o mesmo objeto em outras cores. */
    const coresDele = () => {
      const l = P.coresDoObjeto(E.doc).slice(0, 24); if (!l.length) return null; const abaixo = el("div"), linhaDas = el("div", { class: "aq-amostras" });
      const abre = (cor, pecas, b) => {
        corAberta = cor; for (const q of linhaDas.children) q.setAttribute("aria-pressed", String(q === b));
        abaixo.replaceChildren(paleta({ valor: cor, rotulo: `A cor nova, em ${pecas} ${pecas === 1 ? "peça" : "peças"}`, aoEscolher: (c) => { if (!P.trocarCor(E.doc, corAberta, c).length) return; corAberta = c.toLowerCase(); b.firstChild.style.background = c; E.desenharTudo(); clearTimeout(tempoDaCor); tempoDaCor = setTimeout(E.fechar, 500); } }));
      };
      for (const { cor, pecas } of l) { const b = el("button", { type: "button", class: "of-amostra", "aria-pressed": "false", title: `${pecas} ${pecas === 1 ? "peça usa" : "peças usam"} esta cor`, on: { click: () => abre(cor, pecas, b) } }, el("span", { estilo: { background: cor } }), el("small", { text: String(pecas) })); linhaDas.append(b); if (cor === corAberta) abre(cor, pecas, b); }
      const s = secao("As cores do objeto", el("p", { class: "aq-mini", text: "Toque numa cor para trocá-la em todas as peças, de uma vez." }), linhaDas, abaixo); s.classList.add("of-cores-todas"); return s;
    };
    const linha = (ic, texto, sobre, f, desligado) => el("button", { type: "button", class: "of-acao", disabled: !!desligado, on: { click: f } }, icone(ic), el("span", {}, el("strong", { text: texto }), el("small", { text: sobre })));
    caixa.replaceChildren(...[
      el("p", { class: "of-resumo" }, el("strong", { text: n ? med(t.w, t.d, t.h) : "Vazio" }), el("span", { text: n ? `${n} ${n === 1 ? "peça" : "peças"}` : "Comece por Pôr" })),
      secao("Onde ele fica no acervo", fichas({ classe: "aq-fichas--nivel", rotulo: "Lado do acervo", valor: lado, opcoes: [{ v: "brinquedos", nome: "Brinquedões", icone: "bi-bricks" }, { v: "maquinas", nome: "Máquinas", icone: "bi-joystick" }], aoMudar: (v) => { E.doc.lado = v; E.fechar(); } })),
      areas.length || E.doc.objetos.some((o) => o.tipo === "apoio") ? secao("Cores do tema", fichas({ rotulo: "Tema", valor: E.doc.tema, opcoes: Object.entries(TEMAS).map(([k, x]) => ({ v: k, nome: x.nome, cores: [x.cor, ...((x.casa || {}).pisos || []).slice(0, 2)].filter(Boolean) })), aoMudar: (v) => { E.doc.tema = v; E.desenharTudo(true); E.fechar(); } })) : null,
      coresDele(),
      secao("Usar", linha("bi-building-add", "Pôr num espaço", "Entra em peças num projeto do Montar espaço kids 3D", () => G().porNumEspaco(), !n), E.dados.pode_site ? linha("bi-link-45deg", "Ligar a um brinquedo do site", "Vira o objeto 3D do produto", () => G().ligarAoBrinquedo(), !n) : null, linha("bi-download", "Baixar o arquivo 3D (.glb)", "Para o Blender, a gráfica ou outro programa", () => G().baixarGlb(), !n), linha("bi-camera", "Baixar uma foto", "Do jeito que está na tela", () => G().baixarFoto(), !n)),
      secao("Este objeto", linha("bi-files", "Salvar como outro", "Guarda uma cópia e segue nela", () => G().comoOutro(), !n), linha("bi-arrow-counterclockwise", "Voltar à forma guardada", m ? "Desfaz tudo o que mudou desde que abriu" : "Ainda não foi guardado", () => G().voltar(), !m || !E.mexido()), linha("bi-folder2-open", "Abrir outro", "Os objetos que vocês já montaram", () => import("./oficina-inicio.js").then((q) => q.abrirInicio(E, true))), m ? linha("bi-trash3", "Tirar do acervo", "Dá para desfazer logo em seguida", () => G().apagar()) : null),
      el("p", { class: "aq-nota" }, icone("bi-info-circle"), el("span", { text: "Rascunho para conversar com o cliente: o projeto final segue a ABNT NBR 16071 e a engenharia da fábrica." })),
    ].filter(Boolean));
  }
  for (const n of ["mudou", "guardou"]) E.ao(n, () => { if (E.painel === "objeto") mostrar(); }); return mostrar;
}
