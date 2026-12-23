/* ======================================================================
   GERAR O ORÇAMENTO (LEIA-ME-V10, seção 204): o projeto aberto, ou um
   modelo salvo, vira um rascunho na tela de orçamentos.

     abrirOrcamento(E, modelo)   a janela: o que entra, com o preço do
                                 cadastro; o que não tem preço vai marcado
                                 para a pessoa preencher

   Quem monta as linhas e grava é o servidor, a partir do que está guardado
   (orcamento_do_projeto.py). Aqui a pessoa só diz quais ficam.
   ====================================================================== */
import { janelaPorCima, projetoUrl } from "./opcoes.js";
import { el, icone, botao, avisar } from "./ui.js";

const plural = (n, um, varios) => `${n} ${n === 1 ? um : varios}`;
const GRUPOS = { medida: ["Sob medida", "bi-bricks"], maquina: ["Máquinas", "bi-joystick"], faz: ["Faz de conta", "bi-shop-window"], apoio: ["Móveis e decoração", "bi-lamp"] };

export async function abrirOrcamento(E, modelo = null) {
  const id = modelo ? modelo.id : E.dados.opcao || "", nome = modelo ? modelo.nome : E.dados.nome, j = janelaPorCima(E, { titulo: "Gerar orçamento", sub: nome, classe: "aq-janela--orcar" }), estado = el("p", { class: "aq-mini", role: "status" }), pedir = (dados) => E.pedir("orcamento", { ...dados, ...(id ? { opcao: id } : {}) }, { url: projetoUrl(E) }); let r = null, ficam = new Set(), fazendo = false;
  const criar = botao({ icone: "bi-receipt", texto: "Criar o rascunho", classe: "aq-botao--ok aq-botao--grande", aoClicar: () => gravar() });
  const espera = (t) => { j.corpo.replaceChildren(el("div", { class: "aq-or-espera" }, el("i", { class: "aq-gira" }), el("p", { text: t }))); j.pe.replaceChildren(); };
  async function ver() {
    espera("Conferindo o que tem no projeto…");
    try { if (!modelo && !(await E.guardar())) throw new Error("O que está aberto ainda não foi guardado. Confira a internet e tente de novo."); r = await pedir({ fazer: "ver" }); E.dados.orcamentos = r.orcamentos; } catch (e) { j.corpo.replaceChildren(el("p", { class: "aq-nota", text: e.message })); j.pe.replaceChildren(botao({ icone: "bi-arrow-repeat", texto: "Tentar de novo", aoClicar: ver })); return; }
    if (!j.corpo.isConnected) return; ficam = new Set(r.linhas.filter((q) => q.marcada).map((q) => q.chave)); if (r.deste.length) mostrarJaTem(); else mostrarLinhas();
  }
  /** Já existe: o caminho natural é abrir o que está lá. */
  function mostrarJaTem() {
    j.corpo.replaceChildren(el("p", { class: "aq-or-fala", text: r.deste.length === 1 ? `Já existe um orçamento deste ${id ? "modelo" : "projeto"}.` : `Já existem ${r.deste.length} orçamentos deste ${id ? "modelo" : "projeto"}.` }), el("ul", { class: "aq-or-prontos" }, r.deste.map((o) => el("li", {}, el("div", {}, el("strong", { text: `Orçamento ${o.id}` }), el("small", { text: [o.situacao, o.total, o.em].filter(Boolean).join(" · ") }), o.faltam ? el("small", { class: "aq-or-falta" }, icone("bi-pencil-square"), `Falta o valor de ${plural(o.faltam, "item", "itens")}`) : null), o.url ? el("a", { class: "aq-botao aq-botao--ok", href: o.url }, icone("bi-box-arrow-up-right"), el("span", { text: "Abrir" })) : null))));
    j.pe.replaceChildren(estado, botao({ icone: "bi-plus-lg", texto: "Fazer outro", aoClicar: mostrarLinhas })); estado.textContent = "";
  }
  function mostrarLinhas() {
    const grupos = Object.entries(GRUPOS).map(([k, [titulo, ic]]) => { const l = r.linhas.filter((q) => q.grupo === k); return l.length ? el("section", { class: "aq-or-grupo" }, el("h4", {}, icone(ic), titulo), el("div", {}, l.map(linha))) : null; }).filter(Boolean);
    j.corpo.replaceChildren(el("p", { class: "aq-or-fala" }, icone(r.cliente ? "bi-person-check" : "bi-person-dash"), el("span", { text: r.cliente ? `Para ${r.cliente}.` : "O projeto está sem cliente: dá para pôr depois, no orçamento." })), ...grupos); j.pe.replaceChildren(estado, criar); contar();
  }
  function linha(q) {
    const b = el("button", { type: "button", class: "aq-or-linha", role: "checkbox", "aria-checked": String(ficam.has(q.chave)), on: { click: () => { if (fazendo) return; if (ficam.has(q.chave)) ficam.delete(q.chave); else ficam.add(q.chave); b.setAttribute("aria-checked", String(ficam.has(q.chave))); contar(); } } },
      el("span", { class: "aq-or-marca" }, icone("bi-check-lg")), el("span", { class: "aq-or-que" }, el("strong", { text: `${q.qtd > 1 ? `${q.qtd} × ` : ""}${q.nome}` }), el("small", { text: [q.medida, q.adesivo && `adesivo ${q.adesivo}`].filter(Boolean).join(" · ") }), q.dentro.length ? el("small", { class: "aq-or-dentro", text: q.dentro.join(", ") }) : null), q.valor ? el("span", { class: "aq-or-valor", text: q.valor }, q.qtd > 1 ? el("small", { text: "cada" }) : null) : el("span", { class: "aq-or-valor aq-or-falta", text: "Preencher depois" })); return b;
  }
  function contar() {
    const l = r.linhas.filter((q) => ficam.has(q.chave)), faltam = l.filter((q) => !q.valor).length; criar.disabled = fazendo || !l.length; criar.querySelector("span").textContent = fazendo ? "Criando…" : "Criar o rascunho";
    estado.textContent = !l.length ? "Marque pelo menos um item." : `${plural(l.length, "item", "itens")}${faltam ? `. ${faltam === 1 ? "Um vai" : `${faltam} vão`} sem valor: você preenche no orçamento.` : ", todos com o preço do cadastro."}`;
  }
  async function gravar() {
    fazendo = true; contar();
    try { const x = await pedir({ fazer: "criar", linhas: [...ficam].join(","), ...(r.deste.length ? { outro: "1" } : {}) }); E.dados.orcamentos = x.orcamentos; espera("Abrindo o orçamento…"); location.href = x.url; } catch (e) {
      fazendo = false; if (e.dados && e.dados.repetido) { r = { ...r, deste: e.dados.deste, orcamentos: e.dados.orcamentos }; mostrarJaTem(); return; } if (e.dados && e.dados.conflito) { avisar("aviso", "O projeto mudou", "Conferi de novo: veja o que entra agora."); ver(); return; } contar(); avisar("erro", "O orçamento não saiu", e.message);
    }
  }
  ver();
}
