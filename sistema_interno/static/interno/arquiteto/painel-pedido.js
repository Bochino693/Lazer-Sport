/* ======================================================================
   O QUE O CLIENTE MANDOU, na tela do gerador: a mensagem colada vira pedido
   (pedido.js) e a planta em quadrados vira o parque (painel-esboco.js).

     blocoDoPedido(E, g, { aoUsar, gerar })   o começo do painel do gerador
     abrirPedido(E, g, op)                    a janela de colar e conferir
     abrirResposta(E, g)                      o que já dá para responder

   A pessoa confere antes: cada coisa entendida aparece em ficha e sai com um
   toque. Preço, prazo e garantia só ficam anotados para a equipe responder.
   ====================================================================== */
import * as M from "./motor.js";
import { pecasDaArea } from "./estruturas.js";
import { COMERCIAL, aplicarPedido, lerPedido, responder, salaPara } from "./pedido.js";
import { MODULO, daLegenda } from "./esboco.js";
import { pedidoNaPlanta } from "./nichos.js";
import { abrirEsboco } from "./painel-esboco.js";
import { el, icone, botao, campoMedida, campoTexto, fichas, janela, avisar, confirmar } from "./ui.js";

const br = (v) => String(Math.round(v * 100) / 100).replace(".", ","), plural = (n, um, varios) => `${n} ${n === 1 ? um : varios}`;
/** Troca tudo o que o gerador tinha pelo pedido novo, sem trocar o objeto (o painel e a janela olham para o mesmo). */
export const trocarGerador = (g, novo) => { for (const k of Object.keys(g)) delete g[k]; Object.assign(g, novo); };
/** Troca a sala do projeto. O que já está montado fica no lugar; quem decide apagar é a pessoa. */
export function trocarSala(E, espaco) { E.doc.espaco = { ...E.doc.espaco, ...espaco }; E.desenharTudo(); E.mudou({}); E.palco.mostrarTudo(E.sala()); }
/** A planta do cliente manda nas ideias enquanto o parque de trampolins faz parte do pedido. */
export const plantaVale = (g) => { const p = M.PROGRAMAS[g.modelo] || {}, w = (g.pesos || {}).parque; return !!g.esboco && w !== 0 && (w > 0 || (p.principal || []).includes("parque") || ((p.pesos || {}).parque || 0) > 0); };
export const temCoisas = (E) => E.doc.objetos.length > 0;

/** A planta em quadrados, pequena: um retrato dela em SVG. */
export function retratoDoEsboco(e, classe = "aq-esb-retrato") {
  const ns = "http://www.w3.org/2000/svg", s = document.createElementNS(ns, "svg"); s.setAttribute("viewBox", `0 0 ${e.nx} ${e.nz}`); s.setAttribute("class", classe); s.setAttribute("role", "img"); s.setAttribute("aria-label", `Planta de ${e.nx} por ${e.nz} casas`);
  e.casas.forEach((k, i) => { const r = document.createElementNS(ns, "rect"); r.setAttribute("x", (i % e.nx) + 0.03); r.setAttribute("y", Math.floor(i / e.nx) + 0.03); r.setAttribute("width", 0.94); r.setAttribute("height", 0.94); r.setAttribute("rx", 0.1); r.style.fill = daLegenda(k).cor; s.append(r); }); return s;
}

/* ================================================== o começo do painel */
export function blocoDoPedido(E, g, op) {
  const p = g.pedido, e = g.esboco, tirar = async (c, titulo, texto) => { if (!(await confirmar({ titulo, texto, confirmar: "Tirar", perigo: true }))) return; delete g[c]; op.aoUsar(); };
  const porta = (ic, nome, sub, aoClicar) => el("button", { type: "button", class: "aq-ped-porta", on: { click: aoClicar } }, icone(ic), el("span", {}, el("strong", { text: nome }), el("small", { text: sub }))), pedir = () => abrirPedido(E, g, op), desenhar = () => abrirEsboco(E, g, { ...op, trocarSala, plantaVale });
  return el("section", { class: "aq-secao aq-ped" }, el("h4", { text: "O cliente mandou alguma coisa?" }),
    p ? el("article", { class: "aq-ped-tem" }, icone("bi-chat-left-text-fill"), el("div", {}, el("strong", { text: "Pedido do cliente" }), el("small", { text: [p.m2 && `${br(p.m2)} m²`, p.pe && `${br(p.pe)} m de altura`, (p.saber || []).length && plural(p.saber.length, "pergunta dele", "perguntas dele")].filter(Boolean).join(" · ") || "lido e em uso" })),
      el("div", { class: "aq-linha" }, botao({ texto: "Abrir", icone: "bi-pencil", aoClicar: pedir }), temCoisas(E) ? botao({ texto: "Resposta", icone: "bi-reply", titulo: "O que este projeto já responde ao cliente", aoClicar: () => abrirResposta(E, g) }) : null, botao({ icone: "bi-trash3", titulo: "Tirar o pedido", classe: "aq-botao--icone aq-botao--perigo", aoClicar: () => tirar("pedido", "Tirar o pedido do cliente?", "A mensagem sai deste projeto. As escolhas que vieram dela continuam aqui.") })))
      : porta("bi-chat-left-text", "Colar a mensagem", "E-mail ou WhatsApp: eu leio a medida, a altura e o que ele quer", pedir),
    e ? el("article", { class: "aq-ped-tem" }, retratoDoEsboco(e), el("div", {}, el("strong", { text: "Planta do cliente" }), el("small", { text: `${e.nx} × ${e.nz} casas: ${br(e.nx * MODULO)} × ${br(e.nz * MODULO)} m. ${plantaVale(g) ? "As 3 ideias seguem esta planta." : "Guardada: volta a valer quando o parque de trampolins entrar no pedido."}` })),
      el("div", { class: "aq-linha" }, botao({ texto: "Mudar", icone: "bi-pencil", aoClicar: desenhar }), botao({ icone: "bi-trash3", titulo: "Tirar a planta do cliente", classe: "aq-botao--icone aq-botao--perigo", aoClicar: () => tirar("esboco", "Tirar a planta do cliente?", "As próximas ideias voltam a ser livres. O que já está montado fica como está.") })))
      : porta("bi-grid-3x3-gap", "Planta em quadrados", "O desenho do cliente em módulos: envie a foto ou pinte aqui", desenhar));
}

/* ================================================== a mensagem */
/** Junta o que a inteligência artificial leu com o que já tinha sido lido aqui: o que está escrito com número fica com a leitura daqui. */
export function juntarLeitura(lido, ia) {
  const n = JSON.parse(JSON.stringify(lido)), nega = new Set([...lido.nao.map((x) => x.k), ...(ia.nao || [])]); for (const c of ["parque", "mundo", "blocos"]) n.quer[c] = [...new Set([...lido.quer[c], ...(ia[c] || [])])].filter((k) => !nega.has(k));
  n.areas = [...new Set([...lido.areas, ...(ia.areas || [])])].filter((k) => !nega.has(k)); if (!n.m2 && ia.m2) n.m2 = ia.m2; if (!n.medidas && ia.largura >= 2 && ia.comprimento >= 2) n.medidas = [ia.largura, ia.comprimento]; if (!n.pe && ia.pe >= 1.8) n.pe = ia.pe; if (ia.modelo) n.modelo = lido.quer.parque.length ? "parque" : ia.modelo; n.comercial = [...new Set([...lido.comercial, ...(ia.saber || [])])]; n.perguntar = ia.perguntar || []; n.resumo = ia.resumo || "";
  if (n.medidas || n.m2) n.duvidas = n.duvidas.filter((d) => d !== "O tamanho do espaço"); if (n.medidas) n.duvidas = n.duvidas.filter((d) => !d.startsWith("A largura")); if (n.pe) n.duvidas = n.duvidas.filter((d) => d !== "O pé-direito livre"); if (n.modelo) n.duvidas = n.duvidas.filter((d) => !d.startsWith("Que tipo")); return n;
}

export function abrirPedido(E, g, { aoUsar, gerar }) {
  let texto = (g.pedido || {}).texto || "", lido = lerPedido(texto), sala = null, escolha = "", lendo = false; const tirados = new Set(), s0 = E.sala(), agora = { w: s0.x1 - s0.x0, d: s0.z1 - s0.z0, pe: s0.pe };
  const j = janela(E.raiz, { titulo: "O pedido do cliente", sub: "Cole a mensagem inteira. Eu mostro o que entendi e você confere.", classe: "aq-janela--larga aq-janela--pedido" });
  const campo = campoTexto({ rotulo: "A mensagem", valor: texto, limite: 4000, linhas: 10, dica: "Ex.: Queremos um parque com trampolins, basquete e piscina de espuma em cerca de 120 m², com 4 m de altura livre." }), entendi = el("div", { class: "aq-ped-entendi", "aria-live": "polite" });
  const deIA = E.dados.tem_ia ? el("div", { class: "aq-ped-ia" }) : null; j.corpo.append(el("div", { class: "aq-ped-duas" }, el("div", {}, campo, deIA), entendi));
  const proposta = () => { const [w, d] = lido.medidas || (lido.m2 ? salaPara(lido.m2) : [agora.w, agora.d]); return { w, d, pe: lido.pe || agora.pe }; }, mudaSala = () => !!(lido.medidas || lido.m2 || lido.pe);
  const chip = (nome, aoTirar, classe = "") => el("span", { class: "aq-gr-tag " + classe }, el("span", { text: nome }), aoTirar ? el("button", { type: "button", title: "Tirar da lista", "aria-label": `Tirar ${nome}`, on: { click: () => { aoTirar(); pintar(); } } }, icone("bi-x-lg")) : null);
  function pintar() {
    const q = M.PROGRAMAS[lido.modelo], quer = lido.achados.filter((a) => a.tipo === "quer" && !tirados.has(a.nome)), nao = lido.nao, maqs = lido.maquinas, rot = (t, ...f) => el("section", {}, el("h5", { text: t }), ...f), vazio = !texto.trim();
    if (vazio) { entendi.replaceChildren(el("p", { class: "aq-vazio" }, icone("bi-clipboard-plus"), el("span", { text: "O que eu entender aparece aqui." }))); j.pe.replaceChildren(botao({ texto: "Usar este pedido", desligado: true })); return; }
    const ops = [{ v: "agora", nome: `A de agora: ${br(agora.w)} × ${br(agora.d)} m` }, { v: "nova", nome: lido.medidas || lido.m2 ? "A que ele pediu" : "Só mudar a altura" }]; if (!escolha) escolha = mudaSala() && !temCoisas(E) ? "nova" : "agora"; if (!sala) sala = proposta();
    const falta = [...lido.duvidas, ...(lido.perguntar || [])];
    entendi.replaceChildren(...[lido.resumo ? el("p", { class: "aq-ped-resumo", text: lido.resumo }) : null,
      rot("É um projeto de", q ? el("p", { class: "aq-ped-modelo" }, icone(q.icone), el("strong", { text: q.nome })) : el("p", { class: "aq-mini", text: "O texto não diz. Escolha o modelo no painel." })),
      quer.length || maqs.length ? rot("Ele quer", el("div", { class: "aq-gr-tags" }, ...quer.map((a) => chip(a.nome, () => tirar(a.nome))), ...maqs.map((m) => chip(m.trecho, () => { lido.maquinas = lido.maquinas.filter((x) => x !== m); })), ...extras(quer))) : null,
      nao.length ? rot("Ele não quer", el("div", { class: "aq-gr-tags" }, ...nao.map((n) => chip(n.nome, () => { lido.nao = lido.nao.filter((x) => x !== n); }, "aq-gr-tag--nao")))) : null,
      mudaSala() ? rot("A sala do projeto", fichas({ rotulo: "Qual sala usar", opcoes: ops, valor: escolha, aoMudar: (v) => { escolha = v; pintar(); } }), escolha === "nova" ? el("div", { class: "aq-grade3" }, campoMedida({ rotulo: "Largura", valor: sala.w, min: 2, max: 200, passo: 0.5, aoMudar: (v) => { sala.w = v; } }), campoMedida({ rotulo: "Fundo", valor: sala.d, min: 2, max: 200, passo: 0.5, aoMudar: (v) => { sala.d = v; } }), campoMedida({ rotulo: "Altura livre", valor: sala.pe, min: 1.8, max: 25, aoMudar: (v) => { sala.pe = v; } })) : null, escolha === "nova" && lido.m2 && !lido.medidas ? el("p", { class: "aq-mini", text: `Ele só disse ${br(lido.m2)} m². Esta sala é uma proposta: troque quando ele mandar a largura e o comprimento.` }) : null, escolha === "nova" && temCoisas(E) ? el("p", { class: "aq-alerta", text: "Este projeto já tem coisas montadas. Elas ficam onde estão e podem passar da parede." }) : null) : null,
      lido.comercial.length ? rot("Ele quer saber (a equipe responde)", el("div", { class: "aq-ped-saber" }, lido.comercial.filter((k) => COMERCIAL[k]).map((k) => el("span", { text: COMERCIAL[k][0] })))) : null, falta.length ? rot("Falta perguntar", el("ul", { class: "aq-ped-falta" }, [...new Set(falta)].map((t) => el("li", { text: t })))) : null].filter(Boolean));
    const nada = !lido.modelo && !mudaSala() && !lido.maquinas.length && !lido.areas.length; j.pe.replaceChildren(nada ? el("span", { class: "aq-mini", text: "Ainda não achei medida nem brinquedo nesse texto." }) : el("span"), botao({ texto: "Usar este pedido", classe: "aq-botao--ok", desligado: nada, aoClicar: () => usar(false) }), botao({ texto: "Usar e gerar 3 ideias", icone: "bi-stars", classe: "aq-botao--magico", desligado: nada, aoClicar: () => usar(true) }));
  }
  /** O que só a inteligência artificial achou, ou o que o parque pede junto (as camas). */
  function extras(quer) { const ditos = new Set(quer.map((a) => a.nome)), l = []; for (const c of ["parque", "mundo", "blocos"]) for (const k of lido.quer[c]) { const nome = pedidoNaPlanta({ opcoes: { [c]: { itens: [k] } } }, []).faltou[0]; if (nome && !ditos.has(nome) && !tirados.has(nome)) l.push(chip(nome, () => { lido.quer[c] = lido.quer[c].filter((x) => x !== k); })); } return l; }
  function tirar(nome) { tirados.add(nome); for (const c of ["parque", "mundo", "blocos"]) lido.quer[c] = lido.quer[c].filter((k) => pedidoNaPlanta({ opcoes: { [c]: { itens: [k] } } }, []).faltou[0] !== nome); const areas = { Campo: "campo", "Área baby": "baby", "Área kids": "kids", "Máquinas eletrônicas": "eletronicos", Brinquedão: "brinquedao", "Mar de bolinhas": "mundo" }; if (areas[nome]) lido.areas = lido.areas.filter((k) => k !== areas[nome]); }
  const ler = () => { texto = campo.campo.value; lido = lerPedido(texto); tirados.clear(); sala = null; escolha = ""; pintar(); pintarIA(); }; let espera = 0; campo.campo.addEventListener("input", () => { clearTimeout(espera); espera = setTimeout(ler, 220); });
  function pintarIA() { if (!deIA) return; deIA.replaceChildren(botao({ icone: lendo ? "bi-hourglass-split" : "bi-stars", texto: lendo ? "Lendo…" : "Ler melhor com a inteligência artificial", desligado: lendo || texto.trim().length < 10, aoClicar: comIA }), el("p", { class: "aq-mini", text: "O texto vai para a inteligência artificial sem e-mail, telefone, documento, link e assinatura." })); }
  async function comIA() { const eu = texto; lendo = true; pintarIA(); try { const r = await E.pedir("ler_pedido", { texto: eu }); if (eu !== texto || !j.caixa.isConnected) return; lido = juntarLeitura(lerPedido(eu), r.lido); tirados.clear(); sala = null; escolha = ""; pintar(); } catch (e) { avisar("aviso", "Fico com a minha leitura", e.message); } finally { lendo = false; if (j.caixa.isConnected) pintarIA(); } }
  function usar(ideias) {
    trocarGerador(g, aplicarPedido(lido, g, { itens: E.catalogo.itens.filter((i) => !i.conjunto), texto })); if (escolha === "nova") { const soAltura = !lido.medidas && !lido.m2 && sala.w === agora.w && sala.d === agora.d; trocarSala(E, soAltura ? { pe_direito: sala.pe } : M.salaRetangular(sala.w, sala.d, sala.pe)); if (!soAltura) delete g.esboco; } j.fechar(); aoUsar(); if (ideias) gerar(); else avisar("sucesso", "Pedido em uso", "Confira as escolhas no painel e gere as ideias.");
  }
  pintar(); pintarIA(); campo.campo.focus();
}

/* ================================================== a resposta */
/** O que o projeto de agora responde ao pedido: { sim, falta, texto } (pedido.js), com a peça mais alta medida no desenho. */
export function respostaDoProjeto(E, g) {
  const s = E.sala(); let alto = 0, cama = 0; for (const o of E.doc.objetos) { if (o.tipo === "area") { const p = pecasDaArea(o, E.doc.espaco, E.doc.tema); alto = Math.max(alto, (o.y || 0) + (p.altura || 0)); if (o.area === "parque") cama = Math.max(cama, p.andar || 0); } else if (o.tipo === "item") { const i = E.catalogo.itens.find((x) => String(x.id) === String(o.ref)); if (i) alto = Math.max(alto, (o.y || 0) + Number(i.medidas[0])); } }
  const n = pedidoNaPlanta({ opcoes: { parque: { itens: g.parque || [] }, mundo: { itens: g.mundo || [] }, blocos: { itens: g.blocos || [] } } }, E.doc.objetos); return responder(g.pedido || {}, { m2: Math.round(s.area * 10) / 10, pe: s.pe, alto, cama, entrou: n.entrou, faltou: n.faltou });
}
export function abrirResposta(E, g) {
  const r = respostaDoProjeto(E, g), j = janela(E.raiz, { titulo: "Resposta para o cliente", sub: "Só o que o projeto já responde. Preço, prazo e garantia são da equipe.", classe: "aq-janela--pedido" }), campo = campoTexto({ rotulo: "Pode mudar antes de copiar", valor: r.texto, limite: 2000, linhas: 11 });
  j.corpo.append(campo, el("p", { class: "aq-mini", text: "Antes de afirmar que o equipamento serve para a altura, confira com o engenheiro (ISO 23659, no caso de parque de trampolins)." }));
  j.pe.append(botao({ texto: "Copiar", icone: "bi-clipboard", classe: "aq-botao--ok", aoClicar: async () => { try { await navigator.clipboard.writeText(campo.campo.value); avisar("sucesso", "Copiado", "É só colar na conversa com o cliente."); j.fechar(); } catch { campo.campo.select(); avisar("aviso", "Copie pelo teclado", "O navegador não deixou copiar sozinho: o texto já está marcado."); } } }));
}
