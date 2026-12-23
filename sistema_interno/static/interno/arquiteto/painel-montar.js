/* ======================================================================
   MONTAR, no menu da esquerda: a porta do montador. Com um brinquedo só no
   projeto, ela abre direto nele; com mais de um, a pessoa escolhe qual; sem
   nenhum, começa um novo (LEIA-ME-V10, seção 211).
   ====================================================================== */
import { eDeBlocos, modelosDa } from "./blocos.js";
import { metros } from "./motor.js";
import { miniatura } from "./montador.js";
import { brinquedoNovo } from "./painel-adicionar.js";
import { el, icone, secao } from "./ui.js";

const NOVOS = [["parque", "Parque de trampolins", "camas, basquete, ninja, espuma", "bi-grid-3x3"], ["blocos", "Brinquedão", "campo, lojinhas, ondas, tobogã", "bi-bricks"], ["mundo", "Mundo de bolinhas", "cúpulas, tubos, pistas e bolinhas", "bi-stars"]];
/** Os brinquedos do projeto que se montam peça a peça. */
export const brinquedosDe = (E) => E.doc.objetos.filter((o) => o.tipo === "area" && eDeBlocos(o.area));

export function painelMontar(E, caixa) {
  const foto = (chave, objetos, ic, espera) => { const q = el("span", { class: "aq-el-foto" }, espera || icone(ic)); E.fotoDe(chave, objetos).then((u) => { if (u) { q.replaceChildren(el("img", { src: u, alt: "", draggable: "false" })); q.classList.add("aq-el-foto--pronta"); } }).catch(() => null); return q; };
  const cartao = (f, nome, sub, aoClicar) => el("button", { type: "button", class: "aq-cabe-item", on: { click: aoClicar } }, f, el("span", {}, el("strong", { text: nome }), el("small", { text: sub })), icone("bi-chevron-right"));
  function mostrar() {
    const l = brinquedosDe(E); caixa.replaceChildren(...(l.length ? [secao("Os deste projeto", el("div", { class: "aq-cabe-lista" }, l.map((o) => cartao(foto("montar-" + JSON.stringify([o.blocos, o.w, o.d, o.alto, o.tema, o.estilo]), () => [{ ...JSON.parse(JSON.stringify(o)), x: 0, z: 0, r: 0 }], "bi-bricks", o.nx ? miniatura(o) : null), E.nome(o), `${metros(o.w)} × ${metros(o.d)} m`, () => E.montar(o.id)))))] : []),
      secao(l.length ? "Começar outro" : "Começar um", el("div", { class: "aq-cabe-lista" }, NOVOS.filter(([k]) => E.catalogo.areas[k]).map(([k, nome, sub, ic]) => { const [c, m] = Object.entries(modelosDa(k))[0] || []; return cartao(m ? foto(`montar-novo-${k}-${c}`, () => [{ ...brinquedoNovo(E, k), x: 0, z: 0 }], ic, miniatura(m)) : el("span", { class: "aq-el-foto" }, icone(ic)), nome, sub, () => { const o = E.por(brinquedoNovo(E, k)); if (o) E.montar(o.id); }); }))));
  }
  mostrar(); E.ao("painel", (k) => { if (k === "montar") mostrar(); else E.semFilaDeFotos(); }); E.ao("mudou", () => { if (E.painel === "montar") mostrar(); });
}
