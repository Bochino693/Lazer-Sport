/* AS CORES E O TEMA do projeto inteiro: o tema, o piso, o teto e as paredes. */
import { TEMAS, MURAIS } from "./casa.js";
import { ambienteDo } from "./cena.js";
import { telaDoMural } from "./murais.js";
import { DESENHOS_DO_PISO } from "./piso.js";
import { CEUS } from "./teto.js";
import { el, fichas, paleta, secao, botao, icone } from "./ui.js";

export function painelCores(E, caixa) {
  let aberta = null; const guardadas = new Map();
  const amb = () => (E.doc.ambiente = E.doc.ambiente || {});
  function mostrar() {
    const a = ambienteDo(E.doc), linha = (k, nome, cor, por, volta) => { const abre = aberta === k; return el("div", { class: "aq-cor-linha" }, el("button", { type: "button", "aria-expanded": String(abre), on: { click: () => { aberta = abre ? null : k; mostrar(); } } }, el("i", { class: "aq-cor", estilo: { background: cor } }), el("span", { text: nome }), icone(abre ? "bi-chevron-up" : "bi-chevron-down")), abre ? paleta({ valor: cor, semCor: volta, aoEscolher: (c) => { por(c); E.mudou({ sala: true }); } }) : null); };
    const piso = (c) => (v) => { const p = (amb().piso = amb().piso || {}); if (v) p[c] = v; else delete p[c]; };
    /** A miniatura de um mural nas cores do projeto, pintada depois que a tela abre. */
    const amostra = (v) => { const cor = a.corDaParede(0), k = [v, cor, E.doc.tema].join("|"), pronta = guardadas.get(k), q = pronta || el("canvas", { width: 280, height: 160, "aria-hidden": "true", estilo: { width: "100%", height: "auto", "border-radius": "9px", background: cor } }); if (!pronta) { if (guardadas.size > 60) guardadas.clear(); guardadas.set(k, q); if (v) (window.requestIdleCallback || setTimeout)(() => q.getContext("2d").drawImage(telaDoMural(v, 4.9, 2.8, cor, E.doc.tema, 3, { maximo: 560 }), 0, 0, 280, 160)); } return q; };
    const mural = a.muralDa(0) || "", porMural = (v) => { const p = (amb().paredes = E.doc.espaco.contorno.map((_, i) => ({ ...((amb().paredes || [])[i] || {}) }))); p.forEach((q) => { q.mural = v; }); E.mudou({ sala: true }); mostrar(); };
    caixa.replaceChildren(
      secao("Tema do projeto", el("div", { class: "aq-temas" }, Object.entries(TEMAS).map(([k, t]) => el("button", { type: "button", class: "aq-tema", "aria-pressed": String(E.doc.tema === k), on: { click: () => { E.doc.tema = k; delete E.doc.ambiente; E.desenharTudo(); E.mudou({}); mostrar(); } } }, el("span", { class: "aq-tema-cores" }, [t.paredes[0], t.piso.cor, t.casa.coluna, ...t.casa.pisos, t.casa.toboga].map((c) => el("i", { estilo: { background: c } }))), el("strong", { text: t.nome })))), el("p", { class: "aq-mini", text: "O tema muda os brinquedos, o piso e as paredes. O que você pintou à mão continua como está." })),
      secao("Piso", linha("piso", "Cor principal", a.piso.cor, piso("cor"), "A do tema"), linha("piso2", "Segunda cor", a.piso.cor2, piso("cor2"), "A do tema"), fichas({ opcoes: Object.entries(DESENHOS_DO_PISO).map(([v, nome]) => ({ v, nome })), valor: a.piso.desenho, rotulo: "Desenho do piso", aoMudar: (v) => { const p = (amb().piso = amb().piso || {}); p.desenho = v; delete p.ondas; E.mudou({ sala: true }); } })),
      secao("Teto", linha("teto", "Cor do teto", a.teto, (c) => { if (c) amb().teto = c; else delete amb().teto; }, "A do tema"), fichas({ opcoes: Object.entries(CEUS).map(([v, nome]) => ({ v, nome })), valor: a.ceu, rotulo: "O céu do teto", aoMudar: (v) => { amb().ceu = v; E.mudou({ sala: true }); mostrar(); } }), el("p", { class: "aq-mini", text: "O céu aparece andando dentro da sala. As peças penduradas só entram onde sobra altura." })),
      secao("Todas as paredes", linha("paredes", "Cor", a.corDaParede(0), (c) => { const p = (amb().paredes = E.doc.espaco.contorno.map((_, i) => ({ ...((amb().paredes || [])[i] || {}) }))); p.forEach((q) => { if (c) q.cor = c; else delete q.cor; }); }, "A do tema"), el("div", { class: "aq-temas", role: "group", "aria-label": "Mural" }, Object.entries(MURAIS).map(([v, nome]) => el("button", { type: "button", class: "aq-tema", "aria-pressed": String(v === mural), on: { click: () => porMural(v) } }, amostra(v), el("strong", { text: nome })))), el("p", { class: "aq-mini", text: "Para mudar uma parede só, toque nela no 3D." })),
      secao("Um brinquedo ou uma máquina", el("p", { class: "aq-mini", text: "Toque no objeto e depois em Cores: cada cor dele se troca sozinha." }), E.doc.objetos.some((o) => o.pintura) ? botao({ icone: "bi-arrow-counterclockwise", texto: "Tirar todas as pinturas à mão", aoClicar: () => { const ids = E.doc.objetos.filter((o) => o.pintura).map((o) => o.id); for (const o of E.doc.objetos) delete o.pintura; E.mudou({ ids }); mostrar(); } }) : null));
  }
  mostrar(); E.ao("painel", (k) => { if (k === "cores") mostrar(); });
}
