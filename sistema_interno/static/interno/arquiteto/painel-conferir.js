/* A CONFERÊNCIA: o que está errado (e "Arrumar tudo"), os números, a lista do que tem e os arquivos para baixar. */
import * as M from "./motor.js";
import { el, icone, botao, secao, avisar, baixar, nomeDeArquivo } from "./ui.js";
import { doSolto } from "./montador.js";

export function painelConferir(E, caixa) {
  let arrumando = false, feito = null;
  /** Cada coisa que bate ou fica sem passagem anda o mínimo até um lugar livre; o travado fica onde está. */
  async function arrumar() {
    if (arrumando) return; const antes = JSON.stringify(E.doc), velhos = new Map(E.doc.objetos.map((o) => [o.id, { x: o.x, z: o.z, r: o.r || 0 }])); arrumando = true; feito = null; mostrar();
    try {
      const r = await E.pensando("arrumar", { doc: E.doc }); if (JSON.stringify(E.doc) !== antes) { avisar("aviso", "O projeto mudou enquanto eu arrumava", "Toque de novo em Arrumar tudo."); return; }
      if (r.mexeu.length) { E.doc = r.doc; E.mudou({ ids: r.mexeu, confiar: true }); E.avisa("escolha"); }
      const andou = r.mexeu.map((id) => { const o = E.objeto(id), v = velhos.get(id), dist = Math.hypot(o.x - v.x, o.z - v.z), virou = Math.round(((((o.r || 0) - v.r) % 360) + 540) % 360 - 180); return { id, nome: E.nome(o), como: [dist > 0.01 ? `andou ${M.metros(dist)} m` : "", virou ? `virou ${Math.abs(virou)}°` : ""].filter(Boolean).join(" e ") || "ajustado" }; });
      const presos = [...new Set(r.restam.flatMap((p) => p.ids || []))].map(E.objeto).filter((o) => o && o.travado).map((o) => E.nome(o)); feito = { doc: JSON.stringify(E.doc), andou, restam: r.restam.length, presos };
    } catch (e) { if (!e.parado) { console.warn("não arrumou", e); avisar("erro", "Não consegui arrumar agora", "Tente de novo."); } } finally { arrumando = false; mostrar(); }
  }
  /** O que o "Arrumar tudo" fez, enquanto ninguém mexe depois dele. */
  function arrumado() {
    if (!feito || feito.doc !== JSON.stringify(E.doc)) { feito = null; return null; } const n = feito.andou.length, sobra = feito.restam ? `${feito.restam === 1 ? "Falta 1 ponto" : `Faltam ${feito.restam} pontos`} que mudar de lugar não resolve: ${feito.presos.length ? `destrave ${feito.presos.slice(0, 2).join(" e ")}, ` : ""}diminua uma medida ou tire alguma coisa.` : "";
    return el("section", { class: "aq-secao aq-arrumado" }, el("h4", { text: n ? `Arrumei ${n} ${n === 1 ? "coisa" : "coisas"}` : "Não achei lugar melhor" }), n ? el("ul", { class: "aq-lista" }, feito.andou.map((a) => el("li", {}, el("button", { type: "button", title: "Mostrar na sala", on: { click: () => E.escolher(a.id) } }, icone("bi-arrows-move"), el("span", {}, a.nome, el("small", { text: a.como })))))) : null, sobra ? el("p", { class: "aq-mini", text: sobra }) : null, n ? botao({ icone: "bi-arrow-counterclockwise", texto: "Desfazer", titulo: "Volta tudo para onde estava", aoClicar: () => { feito = null; E.desfazer(); } }) : null);
  }
  function mostrar() {
    if (E.painel !== "conferir") return; const c = E.conf || E.conferir(), n = c.numeros, erros = c.problemas.filter((p) => p.nivel === "erro"), avisos = c.problemas.filter((p) => p.nivel !== "erro"), num = (v, r) => el("div", { class: "aq-numero" }, el("strong", { text: v }), el("small", { text: r })), grupos = new Map(); for (const i of M.lista(E.doc, E.catalogo)) { if (!grupos.has(i.grupo)) grupos.set(i.grupo, []); grupos.get(i.grupo).push(i); }
    // nada solto: o bloco alto do mundo que ninguém alcança ou de onde ninguém desce aparece aqui também, com o conserto
    const soltos = E.doc.objetos.filter((o) => o.area === "mundo" && (o.blocos || []).length > 1).map((o) => ({ o, s: doSolto(E, o, () => { E.mudou({ ids: [o.id] }); E.avisa("escolha"); }) })).filter((q) => q.s), atento = avisos.length + soltos.length;
    const problema = (p) => el("li", {}, el("button", { type: "button", dados: { nivel: p.nivel }, on: { click: () => p.ids && p.ids.length && E.escolher(p.ids[0], { focar: true }) } }, icone(p.nivel === "erro" ? "bi-exclamation-octagon-fill" : "bi-exclamation-triangle"), el("span", { text: p.texto })));
    caixa.replaceChildren(
      el("div", { class: "aq-nota-grande", dados: { nivel: erros.length ? "erro" : atento ? "aviso" : "ok" } }, el("strong", { text: String(c.nota) }), el("div", {}, el("b", { text: erros.length ? `${erros.length} ${erros.length === 1 ? "erro para corrigir" : "erros para corrigir"}` : atento ? "Pode montar, com atenção" : "Tudo certo" }), el("small", { text: "de 0 a 100: passagem, porta, altura, faixa de segurança e uso do espaço" }))),
      erros.length || atento ? el("div", {}, erros.length || avisos.length ? el("ul", { class: "aq-lista aq-problemas" }, [...erros, ...avisos].map(problema)) : null, soltos.map(({ o, s }) => el("div", { class: "aq-solto" }, el("ul", { class: "aq-lista aq-problemas" }, problema({ nivel: "aviso", texto: s.texto, ids: [o.id] })), s.conserto))) : el("p", { class: "aq-nota" }, icone("bi-check2-circle"), el("span", { text: "As passagens, a porta, a altura e as faixas de segurança conferem." })),
      (c.liberados || []).length ? el("ul", { class: "aq-lista aq-problemas" }, c.liberados.map((p) => el("li", {}, el("button", { type: "button", dados: { nivel: "livre" }, title: "Mostrar na sala", on: { click: () => E.escolher(p.ids[0], { focar: true }) } }, icone("bi-layers"), el("span", { text: p.texto }))))) : "",
      arrumado() || "", c.problemas.some((p) => (p.ids || []).some((id) => { const o = E.objeto(id); return o && !o.travado; })) && !feito ? botao({ icone: arrumando ? "bi-arrow-repeat" : "bi-magic", texto: arrumando ? "Arrumando…" : "Arrumar tudo", titulo: "Muda de lugar, o mínimo possível, o que está batendo ou sem passagem", classe: "aq-botao--ok aq-botao--cheio", desligado: arrumando, aoClicar: arrumar }) : "",
      secao("Números", el("div", { class: "aq-numeros" }, num(M.m2(E.sala().area), "m² de sala"), num(`${Math.round(n.ocupacao || 0)}%`, "ocupado"), num(String(n.maquinas || 0), "máquinas"))),
      ...[...grupos].map(([g, l]) => secao(g, el("ul", { class: "aq-lista aq-lista--qtd" }, l.map((i) => el("li", {}, el("b", { text: i.qtd + "×" }), el("span", {}, i.nome, el("small", { text: i.medida + (i.novo ? " · ideia nova" : "") }))))))),
      secao("Baixar", el("div", { class: "aq-linha" }, botao({ icone: "bi-filetype-csv", texto: "Lista (planilha)", aoClicar: () => { const q = (s) => `"${String(s).replace(/"/g, '""')}"`; baixar(new Blob(["\ufeff" + [["Grupo", "Item", "Quantidade", "Medida"], ...M.lista(E.doc, E.catalogo).map((i) => [i.grupo, i.nome, i.qtd, i.medida])].map((l) => l.map(q).join(";")).join("\r\n")], { type: "text/csv" }), `lista-${nomeDeArquivo(E.dados.nome)}.csv`); } }), botao({ icone: "bi-rulers", texto: "Planta (AutoCAD)", titulo: "Arquivo .dxf em metros", aoClicar: () => baixar(new Blob([M.dxf(E.doc, E.catalogo)], { type: "application/dxf" }), `planta-${nomeDeArquivo(E.dados.nome)}.dxf`) }))),
      el("p", { class: "aq-mini", text: "A conferência ajuda a projetar, e não substitui o responsável técnico: o projeto final é assinado por engenheiro (ART)." }));
  }
  E.ao("conferiu", mostrar); E.ao("painel", (k) => { if (k === "conferir") mostrar(); }); setTimeout(mostrar);
}
