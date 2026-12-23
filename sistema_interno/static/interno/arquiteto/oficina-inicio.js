/* ======================================================================
   POR ONDE COMEÇAR no montador de objeto: do zero, de um brinquedão ou
   espaço pronto (o mesmo gerador do Montar espaço kids 3D), de uma máquina,
   ou de um dos que a equipe já montou. E a folha de atalhos.

     abrirInicio(E, forcar)   a janela de abertura (só quando o objeto está vazio)
     abrirBrinquedao(E)       o tipo, a medida, as cores e as ideias em 3D
     novoBrinquedo(E, k, w, d, pe, semente, quer)   um brinquedo do gerador
     abrirAjuda(E)            os atalhos e os gestos
   ====================================================================== */
import * as M from "./motor.js";
import { modelosDa, usarModelo, querDa, eDeBlocos } from "./blocos.js";
import { TEMAS, ESPORTES } from "./casa.js";
import { abrirGaleria, novaMaquina, virarMinha } from "./oficina-maquina.js";
import { el, icone, botao, fichas, campoMedida, campoTexto, secao, janela, avisar } from "./ui.js";

const limpo = (s) => String(s || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
/** Um brinquedo do gerador na medida pedida (sem medida, a ideal dele). `quer`: { itens, esporte, tema }. */
export function novoBrinquedo(E, k, w = 0, d = 0, pe = 4, semente = 3, quer = {}) {
  const a = E.catalogo.areas[k] || {}, i = a.ideal || [6, 4], max = a.max_principal || a.max || [40, 40], min = a.min || [1, 1], L = Math.min(max[0], Math.max(min[0], w || i[0])), C = Math.min(max[1], Math.max(min[1], d || i[1]));
  if (k === "mundo") return M.novoMundo(L, C, pe, semente, quer); if (k === "parque") return M.novoParque(L, C, pe, semente, { rede: true, ...quer }); if (k === "blocos") return M.novosBlocos(L, C, pe, semente, quer);
  return M.novaArea(k, L, C, { semente, ...(k === "campo" ? { esporte: quer.esporte || "futebol" } : {}) });
}

/* ------------------------------------------------ a abertura */
export async function abrirInicio(E, forcar = false) {
  const d = E.dados; if (!forcar) {
    if (d.espaco || E.doc.objetos.length) return; const p = d.partida || {};
    if (p.produto) { await doProduto(E, p.produto); return; } if (p.arquivo) { const f = E.fonteDe(p.arquivo); if (f) { const t = f.medidas || []; E.porNova({ id: M.novoId(), tipo: "arquivo", de: p.arquivo.de, ref: p.arquivo.ref, nome: f.nome, x: 0, y: 0, z: 0, r: 0, w: t[1] || 1, d: t[2] || 1, h: t[0] || 1 }); E.guardar.batizar(f.nome); return; } } if (p.tipo === "maquina") { maquina(); return; } if (p.tipo === "brinquedao") { abrirBrinquedao(E); return; } if (p.tipo === "zero") { E.abrirPainel("por", { aba: "prontas" }); return; }
  }
  const j = janela(E.raiz, { titulo: forcar ? "Abrir ou começar outro" : "O que vamos montar?", sub: "Tudo entra em peças, na medida, e serve em qualquer espaço.", classe: "of-inicio" }), novo = (f) => async () => { if (forcar && !(await E.guardar.podeSair())) return; j.fechar(); if (forcar) { E.guardar.zerar(); } f(); };
  function maquina() { abrirGaleria(E, { aoEscolher: (k) => { E.porNova(novaMaquina(E, k)); E.guardar.batizar(); } }); }
  const porta = (ic, nome, sobre, f, classe = "") => el("button", { type: "button", class: "of-porta " + classe, on: { click: novo(f) } }, icone(ic), el("strong", { text: nome }), el("small", { text: sobre }));
  j.corpo.append(el("div", { class: "of-portas" }, porta("bi-bricks", "Brinquedão ou espaço", "Diga a medida e receba ideias prontas para mexer", () => abrirBrinquedao(E), "of-porta--brinquedos"), porta("bi-joystick", "Máquina", "Gabinete, medida, cores, luz e a arte de cada face", maquina, "of-porta--maquinas"), porta("bi-box", "Do zero", "Base, postes, vigas, teto: peça por peça", () => E.abrirPainel("por", { aba: "prontas" }))));
  const montados = d.montagens || []; if (montados.length) {
    let busca = ""; const lista = el("div", { class: "of-montados" }), campo = campoTexto({ dica: "Buscar pelo nome" }); campo.campo.setAttribute("aria-label", "Buscar"); campo.campo.addEventListener("input", () => { busca = campo.campo.value; mostra(); });
    const mostra = () => { const l = montados.filter((m) => limpo(m.nome).includes(limpo(busca))).slice(0, 80); lista.replaceChildren(...(l.length ? l.map((m) => el("a", { href: `${d.urls.montar}?m=${m.id}`, dados: { noSoftNav: "true" }, on: { click: async (e) => { e.preventDefault(); if (await E.guardar.podeSair()) E.guardar.ir(`${d.urls.montar}?m=${m.id}`); } } }, E.miniatura(m.foto, m.lado === "maquinas" ? "bi-joystick" : "bi-bricks"), el("span", {}, el("strong", { text: m.nome }), el("small", { text: [m.medidas, `${m.pecas} ${m.pecas === 1 ? "peça" : "peças"}`].filter(Boolean).join(" · ") })))) : [el("p", { class: "aq-vazio", text: "Nenhum com esse nome." })])); }; mostra();
    j.corpo.append(secao("Continuar um dos nossos", montados.length > 8 ? campo : null, lista));
  }
}
/** O brinquedo ou a máquina do site como ponto de partida. */
async function doProduto(E, id) {
  const i = M.itemDe(id, E.catalogo), arq = (E.dados.biblioteca.objetos || []).find((o) => Number(o.id) === Number(id)); if (!i && !arq) { avisar("aviso", "Este brinquedo não está mais no site", ""); return; }
  // só para pôr num espaço: entra o próprio produto do site, com o preço e o nome dele
  if (i && E.dados.usar) { E.porNova(M.novoItem(i.id, E.catalogo)); E.guardar.batizar(i.nome); return; }
  if (i && i.tipo !== "grande") { const [o] = E.porNova(M.novoItem(i.id, E.catalogo)) || [], x = E.objeto(o); if (x) virarMinha(E, x); }
  else if (arq) { const t = arq.medidas || []; E.porNova({ id: M.novoId(), tipo: "arquivo", de: "objeto", ref: Number(arq.id), nome: arq.nome, x: 0, y: 0, z: 0, r: 0, w: t[1] || 1, d: t[2] || 1, h: t[0] || 1 }); }
  else abrirBrinquedao(E, { medida: i.medidas, titulo: i.nome }); E.guardar.batizar(`${(i || arq).nome} (nosso)`.slice(0, 100));
}

/* ------------------------------------------------ o brinquedão e as ideias */
const TIPOS = [["blocos", "Brinquedão"], ["mundo", "Mundo de bolinhas"], ["parque", "Trampolins"], ["baby", "Baby"], ["ninja", "Ninja"], ["campo", "Campo ou quadra"], ["camakids", "Cama elástica"], ["brinquedao", "Torres"], ["vila", "Com lojinhas"], ["linha", "Em linha"], ["kids", "Ilha kids"], ["esportivo", "Esportivo"], ["trampolim", "Trampolim park"]];
export function abrirBrinquedao(E, { titulo = "Qual brinquedão ou espaço?", medida = null } = {}) {
  const g = { tipo: "blocos", tema: E.doc.tema, itens: new Set(), esporte: "futebol", semente: 1 }, areas = E.catalogo.areas, j = janela(E.raiz, { titulo, sub: "Diga a medida: as ideias saem prontas, em 3D. Depois você muda cada parte.", classe: "of-galeria of-ideias" }), pedido = el("div", { class: "of-pedido" }), ideias = el("div", { class: "aq-els" });
  const medidas = () => { const i = areas[g.tipo].ideal; g.w = i[0]; g.d = i[1]; g.pe = Math.max(3.5, areas[g.tipo].pe_direito_minimo || 0); }; medidas(); if (medida && medida.length === 3) { g.w = Math.max(areas.blocos.min[0], medida[1]); g.d = Math.max(areas.blocos.min[1], medida[2]); }
  const lim = (n) => { const a = areas[g.tipo], max = a.max_principal || a.max; return { min: a.min[n], max: max[n] }; };
  function pede() {
    const quer = eDeBlocos(g.tipo) ? querDa(g.tipo) : null; pedido.replaceChildren(...[
      fichas({ classe: "of-tipos", rotulo: "Tipo", valor: g.tipo, opcoes: TIPOS.filter(([k]) => areas[k]).map(([v, nome]) => ({ v, nome, icone: areas[v].icone })), aoMudar: (v) => { g.tipo = v; g.itens.clear(); medidas(); pede(); sugere(); } }),
      el("p", { class: "aq-mini", text: areas[g.tipo].sub }),
      el("div", { class: "aq-grade3" }, campoMedida({ rotulo: "Largura", valor: g.w, passo: 0.5, ...lim(0), aoMudar: (v) => { g.w = v; espera(); } }), campoMedida({ rotulo: "Fundo", valor: g.d, passo: 0.5, ...lim(1), aoMudar: (v) => { g.d = v; espera(); } }), campoMedida({ rotulo: "Altura do lugar", valor: g.pe, passo: 0.1, min: areas[g.tipo].pe_direito_baixo || areas[g.tipo].pe_direito_minimo || 2.2, max: 12, aoMudar: (v) => { g.pe = v; espera(); } })),
      g.tipo === "campo" ? secao("Esporte", fichas({ rotulo: "Esporte", valor: g.esporte, opcoes: Object.entries(ESPORTES).map(([v, x]) => ({ v, nome: x.nome })), aoMudar: (v) => { g.esporte = v; sugere(); } })) : null,
      quer ? secao("Não pode faltar (se quiser escolher)", fichas({ varias: true, rotulo: "Não pode faltar", valor: [...g.itens], opcoes: Object.entries(quer).map(([v, nome]) => ({ v, nome })), aoMudar: (v) => { g.itens = new Set(Array.isArray(v) ? v : [...v]); espera(); } })) : null,
      secao("Cores", fichas({ classe: "of-cores", rotulo: "Cores", valor: g.tema, opcoes: Object.entries(TEMAS).map(([k, x]) => ({ v: k, nome: x.nome, cores: [x.cor, ...((x.casa || {}).pisos || []).slice(0, 2)].filter(Boolean) })), aoMudar: (v) => { g.tema = v; sugere(); } })),
    ].filter(Boolean));
  }
  const espera = () => { clearTimeout(espera.t); espera.t = setTimeout(sugere, 350); };
  function sugere() {
    E.semFilaDeFotos(); const base = g.semente * 100, faz = (i) => novoBrinquedo(E, g.tipo, g.w, g.d, g.pe, base + i * 7 + 1, { itens: [...g.itens], esporte: g.esporte }), quantas = { campo: 2, camakids: 1 }[g.tipo] || 6, primeira = faz(0);
    const unicos = (primeira.blocos ? asMaisDiferentes([primeira, ...Array.from({ length: 20 }, (_, i) => faz(i + 1))], quantas) : [primeira, ...Array.from({ length: quantas - 1 }, (_, i) => faz(i + 1))]).map((o, i) => ({ nome: `Ideia ${i + 1}`, o }));
    const pronto = eDeBlocos(g.tipo) && !g.itens.size ? Object.entries(modelosDa(g.tipo)).filter(([, m]) => m.w <= g.w + 1.2 && m.d <= g.d + 1.2).slice(0, 4).map(([k, m]) => ({ nome: m.nome, o: usarModelo(M.novaArea(g.tipo, m.w, m.d, { semente: 7 }), k) })) : [];
    const cartao = ({ nome, o }) => { const q = el("span", { class: "aq-el-foto" }, icone(areas[g.tipo].icone)); delete o.tema; E.fotoDe(`ideia-${g.tipo}-${JSON.stringify([o.w, o.d, o.alto, o.semente, o.blocos && o.blocos.length, [...g.itens], g.pe, g.esporte, nome])}`, () => [{ ...JSON.parse(JSON.stringify(o)), id: M.novoId() }], g.tema).then((u) => { if (u && q.isConnected) { q.replaceChildren(el("img", { src: u, alt: "" })); q.classList.add("aq-el-foto--pronta"); } }); return el("div", { class: "aq-el" }, el("button", { type: "button", title: "Usar: " + nome, on: { click: () => usa(o) } }, q, el("strong", { text: nome }), el("small", {}, el("span", { text: `${M.metros(o.w)} × ${M.metros(o.d)} m` }), o.blocos ? el("span", { text: `${o.blocos.length} partes` }) : null))); };
    ideias.replaceChildren(...[...unicos, ...pronto].map(cartao));
  }
  function usa(o) { j.fechar(); const vazio = !E.doc.objetos.length; E.doc.tema = g.tema; if (!vazio) E.desenharTudo(true); E.porNova({ ...JSON.parse(JSON.stringify(o)), id: M.novoId() }); if (vazio) E.guardar.batizar(`${(TIPOS.find(([k]) => k === g.tipo) || [, "Brinquedão"])[1]} ${M.metros(o.w)} × ${M.metros(o.d)}`); avisar("sucesso", "Pronto para mexer", eDeBlocos(o.area) ? "Mexer nos blocos troca cada parte; Abrir em peças solta tudo." : "Abrir em peças solta cada parte."); }
  j.corpo.append(el("div", { class: "of-duas" }, pedido, el("div", {}, ideias))); j.pe.append(botao({ icone: "bi-shuffle", texto: "Outras ideias", classe: "aq-botao--ok", aoClicar: () => { g.semente++; sugere(); if (matchMedia("(max-width: 900px)").matches) ideias.scrollIntoView({ block: "start", behavior: "smooth" }); } })); pede(); sugere(); return j;
}

/** As `n` mais diferentes entre si: a primeira, e depois sempre a que tem menos a ver com as já escolhidas (partes que uma tem e a outra não, e onde ficam). Quase iguais não entram. */
export function asMaisDiferentes(lista, n = 6) {
  const partes = lista.map((o) => { const m = new Map(); for (const b of o.blocos || []) { for (const k of [b.t, `${b.t}@${Math.round((b.x || 0) / 2)},${Math.round((b.z || 0) / 2)}`]) m.set(k, (m.get(k) || 0) + (k === b.t ? 1 : 0.4)); } return m; });
  const longe = (a, b) => { let d = 0, t = 0; for (const k of new Set([...a.keys(), ...b.keys()])) { const [u, v] = [a.get(k) || 0, b.get(k) || 0]; d += Math.abs(u - v); t += Math.max(u, v); } return t ? d / t : 0; };
  const fica = lista.length ? [0] : []; while (fica.length < n) { let melhor = -1, quanto = 0.12; lista.forEach((_, i) => { if (fica.includes(i)) return; const d = Math.min(...fica.map((j) => longe(partes[i], partes[j]))); if (d > quanto) { quanto = d; melhor = i; } }); if (melhor < 0) break; fica.push(melhor); }
  return fica.map((i) => lista[i]);
}

/* ------------------------------------------------ a ajuda */
export function abrirAjuda(E) {
  const toque = matchMedia("(pointer: coarse)").matches, j = janela(E.raiz, { titulo: "Como mexer", sub: toque ? "Com os dedos" : "O mouse e os atalhos do teclado", classe: "of-ajuda-folha" }), t = (l) => el("dl", { class: "of-atalhos" }, l.map(([k, o]) => el("div", {}, el("dt", {}, k.split(" + ").map((x) => el("kbd", { text: x }))), el("dd", { text: o }))));
  const gestos = toque ? [["Um toque", "escolhe a peça; no vazio, solta"], ["Segurar e arrastar", "muda de lugar a peça escolhida; as linhas verdes mostram onde ela gruda"], ["Segurar outra peça", "soma ela à escolha"], ["Dois toques", "chega perto da peça; num grupo, pega só ela"], ["Um dedo", "leva a vista"], ["Dois dedos", "aproximam, giram e deitam a vista"]] : [["Clique", "escolhe a peça; no vazio, solta"], ["Arrastar a peça escolhida", "muda de lugar; as linhas verdes mostram onde ela gruda"], ["Alt", "enquanto arrasta, solta o ímã"], ["Ctrl + arrastar", "leva uma cópia"], ["Shift + clique", "soma à escolha"], ["Shift + arrastar no vazio", "escolhe tudo dentro do quadro"], ["Dois cliques", "chega perto; num grupo, pega só a peça"], ["Botão direito", "leva a vista; a roda aproxima"]];
  j.corpo.append(secao(toque ? "No desenho" : "O mouse", t(gestos)), secao("As alças da peça", t([["Bola no chão", "gira, de 15 em 15 graus"], ["Quadradinhos", "esticam cada lado e a altura"], ["Bola no alto", "sobe e desce"]])));
  if (!toque) j.corpo.append(secao("O teclado", t([["Ctrl + Z", "desfaz"], ["Ctrl + Y", "refaz"], ["Ctrl + C", "copia"], ["Ctrl + V", "cola"], ["Ctrl + D", "faz outra igual"], ["Ctrl + G", "junta em grupo"], ["Ctrl + Shift + G", "separa o grupo"], ["Ctrl + A", "escolhe todas"], ["Ctrl + S", "guarda"], ["Delete", "tira"], ["R", "gira 90 graus"], ["Q", "gira 15 graus"], ["Setas", "andam um passo; com Shift, meio metro"], ["Page Up", "sobe um passo"], ["Page Down", "desce um passo"], ["H", "esconde"], ["L", "trava"], ["M", "mede entre dois pontos"], ["I", "liga e desliga o ímã"], ["F", "enquadra"], ["1", "vista 3D"], ["2", "de cima"], ["3", "de frente"], ["4", "de lado"], ["P", "abre Pôr"], ["Esc", "solta a peça ou fecha"]])));
  return j;
}
