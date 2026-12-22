/* A CONFERÊNCIA: o que está errado, os números, a lista do que tem e os arquivos para baixar. */
import * as M from "./motor.js";
import { el, icone, botao, secao, baixar, nomeDeArquivo } from "./ui.js";

export function painelConferir(E, caixa) {
  function mostrar() {
    if (E.painel !== "conferir") return; const c = E.conf || E.conferir(), n = c.numeros, erros = c.problemas.filter((p) => p.nivel === "erro"), avisos = c.problemas.filter((p) => p.nivel !== "erro"), num = (v, r) => el("div", { class: "aq-numero" }, el("strong", { text: v }), el("small", { text: r })), grupos = new Map(); for (const i of M.lista(E.doc, E.catalogo)) { if (!grupos.has(i.grupo)) grupos.set(i.grupo, []); grupos.get(i.grupo).push(i); }
    const problema = (p) => el("li", {}, el("button", { type: "button", dados: { nivel: p.nivel }, on: { click: () => p.ids && p.ids.length && E.escolher(p.ids[0], { focar: true }) } }, icone(p.nivel === "erro" ? "bi-exclamation-octagon-fill" : "bi-exclamation-triangle"), el("span", { text: p.texto })));
    caixa.replaceChildren(
      el("div", { class: "aq-nota-grande", dados: { nivel: erros.length ? "erro" : avisos.length ? "aviso" : "ok" } }, el("strong", { text: String(c.nota) }), el("div", {}, el("b", { text: erros.length ? `${erros.length} ${erros.length === 1 ? "erro para corrigir" : "erros para corrigir"}` : avisos.length ? "Pode montar, com atenção" : "Tudo certo" }), el("small", { text: "de 0 a 100: passagem, porta, altura, faixa de segurança e uso do espaço" }))),
      erros.length || avisos.length ? el("ul", { class: "aq-lista aq-problemas" }, [...erros, ...avisos].map(problema)) : el("p", { class: "aq-nota" }, icone("bi-check2-circle"), el("span", { text: "As passagens, a porta, a altura e as faixas de segurança conferem." })),
      secao("Números", el("div", { class: "aq-numeros" }, num(M.m2(E.sala().area), "m² de sala"), num(`${Math.round(n.ocupacao || 0)}%`, "ocupado"), num(String(n.maquinas || 0), "máquinas"))),
      ...[...grupos].map(([g, l]) => secao(g, el("ul", { class: "aq-lista aq-lista--qtd" }, l.map((i) => el("li", {}, el("b", { text: i.qtd + "×" }), el("span", {}, i.nome, el("small", { text: i.medida + (i.novo ? " · ideia nova" : "") }))))))),
      secao("Baixar", el("div", { class: "aq-linha" }, botao({ icone: "bi-filetype-csv", texto: "Lista (planilha)", aoClicar: () => { const q = (s) => `"${String(s).replace(/"/g, '""')}"`; baixar(new Blob(["\ufeff" + [["Grupo", "Item", "Quantidade", "Medida"], ...M.lista(E.doc, E.catalogo).map((i) => [i.grupo, i.nome, i.qtd, i.medida])].map((l) => l.map(q).join(";")).join("\r\n")], { type: "text/csv" }), `lista-${nomeDeArquivo(E.dados.nome)}.csv`); } }), botao({ icone: "bi-rulers", texto: "Planta (AutoCAD)", titulo: "Arquivo .dxf em metros", aoClicar: () => baixar(new Blob([M.dxf(E.doc, E.catalogo)], { type: "application/dxf" }), `planta-${nomeDeArquivo(E.dados.nome)}.dxf`) }))),
      el("p", { class: "aq-mini", text: "A conferência ajuda a projetar, e não substitui o responsável técnico: o projeto final é assinado por engenheiro (ART)." }));
  }
  E.ao("conferiu", mostrar); E.ao("painel", (k) => { if (k === "conferir") mostrar(); }); setTimeout(mostrar);
}
