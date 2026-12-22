/* AS CORES E O TEMA do projeto inteiro: o tema, o piso, o teto e as paredes. */
import { TEMAS, MURAIS } from "./casa.js";
import { ambienteDo } from "./cena.js";
import { el, fichas, paleta, secao, botao, icone } from "./ui.js";

export function painelCores(E, caixa) {
  let aberta = null;
  const amb = () => (E.doc.ambiente = E.doc.ambiente || {});
  function mostrar() {
    const a = ambienteDo(E.doc), linha = (k, nome, cor, por, volta) => { const abre = aberta === k; return el("div", { class: "aq-cor-linha" }, el("button", { type: "button", "aria-expanded": String(abre), on: { click: () => { aberta = abre ? null : k; mostrar(); } } }, el("i", { class: "aq-cor", estilo: { background: cor } }), el("span", { text: nome }), icone(abre ? "bi-chevron-up" : "bi-chevron-down")), abre ? paleta({ valor: cor, semCor: volta, aoEscolher: (c) => { por(c); E.mudou({ sala: true }); } }) : null); };
    const piso = (c) => (v) => { const p = (amb().piso = amb().piso || {}); if (v) p[c] = v; else delete p[c]; };
    caixa.replaceChildren(
      secao("Tema do projeto", el("div", { class: "aq-temas" }, Object.entries(TEMAS).map(([k, t]) => el("button", { type: "button", class: "aq-tema", "aria-pressed": String(E.doc.tema === k), on: { click: () => { E.doc.tema = k; delete E.doc.ambiente; E.desenharTudo(); E.mudou({}); mostrar(); } } }, el("span", { class: "aq-tema-cores" }, [t.paredes[0], t.piso.cor, t.casa.coluna, ...t.casa.pisos, t.casa.toboga].map((c) => el("i", { estilo: { background: c } }))), el("strong", { text: t.nome })))), el("p", { class: "aq-mini", text: "O tema muda os brinquedos, o piso e as paredes. O que você pintou à mão continua como está." })),
      secao("Piso", linha("piso", "Cor principal", a.piso.cor, piso("cor"), "A do tema"), linha("piso2", "Segunda cor", a.piso.cor2, piso("cor2"), "A do tema"), fichas({ opcoes: [{ v: true, nome: "Com ondas" }, { v: false, nome: "Liso" }], valor: a.piso.ondas, aoMudar: (v) => { (amb().piso = amb().piso || {}).ondas = v; E.mudou({ sala: true }); } })),
      secao("Teto", linha("teto", "Cor do teto", a.teto, (c) => { if (c) amb().teto = c; else delete amb().teto; }, "A do tema")),
      secao("Todas as paredes", linha("paredes", "Cor", a.corDaParede(0), (c) => { const p = (amb().paredes = E.doc.espaco.contorno.map((_, i) => ({ ...((amb().paredes || [])[i] || {}) }))); p.forEach((q) => { if (c) q.cor = c; else delete q.cor; }); }, "A do tema"), fichas({ opcoes: Object.entries(MURAIS).map(([v, nome]) => ({ v, nome })), valor: a.muralDa(0) || "", rotulo: "Mural", aoMudar: (v) => { const p = (amb().paredes = E.doc.espaco.contorno.map((_, i) => ({ ...((amb().paredes || [])[i] || {}) }))); p.forEach((q, i) => { q.mural = i < 2 ? v : q.mural || ""; }); E.mudou({ sala: true }); } }), el("p", { class: "aq-mini", text: "Para mudar uma parede só, toque nela no 3D." })),
      secao("Um brinquedo ou uma máquina", el("p", { class: "aq-mini", text: "Toque no objeto e depois em Cores: cada cor dele se troca sozinha." }), E.doc.objetos.some((o) => o.pintura) ? botao({ icone: "bi-arrow-counterclockwise", texto: "Tirar todas as pinturas à mão", aoClicar: () => { const ids = E.doc.objetos.filter((o) => o.pintura).map((o) => o.id); for (const o of E.doc.objetos) delete o.pintura; E.mudou({ ids }); mostrar(); } }) : null));
  }
  mostrar(); E.ao("painel", (k) => { if (k === "cores") mostrar(); });
}
