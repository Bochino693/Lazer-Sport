/* AS CORES E O TEMA do projeto inteiro: o tema, o piso, o teto e as paredes. */
import { TEMAS, MURAIS } from "./casa.js";
import { ambienteDo } from "./cena.js";
import { telaDoMural, muraisDo } from "./murais.js";
import { DESENHOS_DO_PISO } from "./piso.js";
import { CEUS } from "./teto.js";
import { el, fichas, paleta, secao, botao, icone } from "./ui.js";

export function painelCores(E, caixa) {
  let aberta = null, todos = false; const guardadas = new Map();
  const amb = () => (E.doc.ambiente = E.doc.ambiente || {});
  function mostrar() {
    const a = ambienteDo(E.doc), linha = (k, nome, cor, por, volta) => { const abre = aberta === k; return el("div", { class: "aq-cor-linha" }, el("button", { type: "button", "aria-expanded": String(abre), on: { click: () => { aberta = abre ? null : k; mostrar(); } } }, el("i", { class: "aq-cor", estilo: { background: cor } }), el("span", { text: nome }), icone(abre ? "bi-chevron-up" : "bi-chevron-down")), abre ? paleta({ valor: cor, semCor: volta, aoEscolher: (c) => { por(c); E.mudou({ sala: true }); } }) : null); };
    const piso = (c) => (v) => { const p = (amb().piso = amb().piso || {}); if (v) p[c] = v; else delete p[c]; };
    /** A miniatura de um mural nas cores do projeto, pintada depois que a tela abre. */
    const amostra = (v) => { const cor = a.corDaParede(0), k = [v, cor, E.doc.tema].join("|"), pronta = guardadas.get(k), q = pronta || el("canvas", { width: 280, height: 160, "aria-hidden": "true", estilo: { width: "100%", height: "auto", "border-radius": "9px", background: cor } }); if (!pronta) { if (guardadas.size > 60) guardadas.clear(); guardadas.set(k, q); if (v) (window.requestIdleCallback || setTimeout)(() => q.getContext("2d").drawImage(telaDoMural(v, 4.9, 2.8, cor, E.doc.tema, 3, { maximo: 560 }), 0, 0, 280, 160)); } return q; };
    /** Muda uma coisa em todas as paredes, sem mexer nos adesivos de cada uma. */
    const emTodas = (faz) => { const p = (amb().paredes = E.doc.espaco.contorno.map((_, i) => ({ ...((amb().paredes || [])[i] || {}) }))); p.forEach(faz); };
    const mural = a.muralDa(0) || "", escala = a.papelDa(0).escala || 1, porMural = (v) => { emTodas((q) => { q.mural = v; delete q.cores; delete q.sobe; }); E.mudou({ sala: true }); mostrar(); };
    // primeiro os papéis feitos para este tema (e o que está na parede); o resto abre com um toque
    const doTema = muraisDo(E.doc.tema), outros = Object.keys(MURAIS).filter((k) => k && k !== "espaco" && !doTema.includes(k)), perto = [...new Set(["", ...(mural ? [mural] : []), ...doTema])], cartao = (v) => el("button", { type: "button", class: "aq-tema", "aria-pressed": String(v === mural), on: { click: () => porMural(v) } }, amostra(v), el("strong", { text: MURAIS[v] || v })), grade = (l, rotulo) => el("div", { class: "aq-temas", role: "group", "aria-label": rotulo }, l.map(cartao));
    /** Troca o tema: o piso, o teto e o papel de parede vêm dele; os adesivos que a pessoa colou ficam. */
    const porTema = (k) => { const v = E.doc.ambiente || {}, colados = (v.paredes || []).map((q) => (q && q.adesivos ? { adesivos: q.adesivos } : {})), chao = (v.piso || {}).adesivos; E.doc.tema = k; delete E.doc.ambiente; if (colados.some((q) => q.adesivos)) amb().paredes = colados; if (chao) amb().piso = { adesivos: chao }; E.desenharTudo(); E.mudou({}); mostrar(); };
    caixa.replaceChildren(
      botao({ icone: "bi-stickies", texto: "Paredes e adesivos", titulo: "Papel de parede, textura, adesivos, letreiros e imagens", classe: "aq-botao--ok aq-botao--grande", aoClicar: () => E.abrirParedes() }),
      secao("Tema do projeto", el("div", { class: "aq-temas" }, Object.entries(TEMAS).map(([k, t]) => el("button", { type: "button", class: "aq-tema", "aria-pressed": String(E.doc.tema === k), on: { click: () => porTema(k) } }, el("span", { class: "aq-tema-cores" }, [t.paredes[0], t.piso.cor, t.casa.coluna, ...t.casa.pisos, t.casa.toboga].map((c) => el("i", { estilo: { background: c } }))), el("strong", { text: t.nome })))), el("p", { class: "aq-mini", text: "O tema muda os brinquedos, o piso e as paredes. O que você pintou à mão continua como está." })),
      secao("Piso", linha("piso", "Cor principal", a.piso.cor, piso("cor"), "A do tema"), linha("piso2", "Segunda cor", a.piso.cor2, piso("cor2"), "A do tema"), fichas({ opcoes: Object.entries(DESENHOS_DO_PISO).map(([v, nome]) => ({ v, nome })), valor: a.piso.desenho, rotulo: "Desenho do piso", aoMudar: (v) => { const p = (amb().piso = amb().piso || {}); p.desenho = v; delete p.ondas; E.mudou({ sala: true }); } })),
      secao("Teto", linha("teto", "Cor do teto", a.teto, (c) => { if (c) amb().teto = c; else delete amb().teto; }, "A do tema"), fichas({ opcoes: Object.entries(CEUS).map(([v, nome]) => ({ v, nome })), valor: a.ceu, rotulo: "O céu do teto", aoMudar: (v) => { amb().ceu = v; E.mudou({ sala: true }); mostrar(); } }), el("p", { class: "aq-mini", text: "O céu aparece andando dentro da sala. As peças penduradas só entram onde sobra altura." })),
      secao("Todas as paredes", linha("paredes", "Cor", a.corDaParede(0), (c) => emTodas((q) => { if (c) q.cor = c; else delete q.cor; }), "A do tema"), el("p", { class: "aq-mini", text: "Papéis de parede que combinam com este tema:" }), grade(perto, "Papel de parede do tema"), todos ? grade(outros.filter((k) => !perto.includes(k)), "Os outros papéis de parede") : null, botao({ icone: todos ? "bi-chevron-up" : "bi-images", texto: todos ? "Mostrar só os do tema" : "Ver todos os papéis de parede", aoClicar: () => { todos = !todos; mostrar(); } }), mural ? fichas({ opcoes: [{ v: 0.7, nome: "Menor" }, { v: 1, nome: "Normal" }, { v: 1.4, nome: "Maior" }], valor: escala, rotulo: "Tamanho do desenho", aoMudar: (v) => { emTodas((q) => { if (v === 1) delete q.escala; else q.escala = v; }); E.mudou({ sala: true }); } }) : null, el("p", { class: "aq-mini", text: "Para mudar uma parede só, toque nela no 3D." })),
      secao("Um brinquedo ou uma máquina", el("p", { class: "aq-mini", text: "Toque no objeto e depois em Cores: cada cor dele se troca sozinha." }), E.doc.objetos.some((o) => o.pintura) ? botao({ icone: "bi-arrow-counterclockwise", texto: "Tirar todas as pinturas à mão", aoClicar: () => { const ids = E.doc.objetos.filter((o) => o.pintura).map((o) => o.id); for (const o of E.doc.objetos) delete o.pintura; E.mudou({ ids }); mostrar(); } }) : null));
  }
  mostrar(); E.ao("painel", (k) => { if (k === "cores") mostrar(); });
}
