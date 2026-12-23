/* ======================================================================
   O HISTÓRICO (LEIA-ME-V10, seção 205): a forma original do projeto, como ele
   estava quando o dia começou e as versões salvas à mão. Voltar troca a planta
   da tela, é um passo do desfazer e guarda antes o que estava nela.

     abrirHistorico(E, S)     S é o do salvar.js

   A lista vem leve (a planta de cima e os números); a planta inteira de uma
   versão só é buscada quando a pessoa confirma.
   ====================================================================== */
import { m2 } from "./motor.js";
import { quando, noTempo, diaDaLista } from "./guarda.js";
import { janelaDeCima, miniatura } from "./salvar.js";
import { el, icone, botao, secao, vazio, avisar } from "./ui.js";

const plural = (n, um, varios) => `${n} ${n === 1 ? um : varios}`;
/** "96 m² · 5 brinquedos · 8 máquinas": as palavras da lista de projetos. */
const numeros = (r) => [r.area ? `${m2(r.area)} m²` : "", r.areas ? plural(r.areas, "brinquedo", "brinquedos") : "", r.maquinas ? plural(r.maquinas, "máquina", "máquinas") : ""].filter(Boolean).map((t) => t.replace(/ /g, "\u00a0")).join(" · ") || "Sala vazia";
const resumoDaTela = (doc, area) => { const t = (k) => doc.objetos.filter((o) => o.tipo === k).length; return { area, areas: t("area"), maquinas: t("item") + t("criado") }; };
const NOMES = { manual: "Salva", antes: "Antes de voltar", outra: "De outra janela" };
/** Na lista de um dia, o nome já leva a hora: é o que distingue uma da outra. */
const nomeDe = (v, fixa) => (v.tipo === "original" ? "Forma original" : fixa ? "Como estava quando abriu hoje" : v.tipo === "dia" ? `Como começou o dia ${quando(v.dia + "T00:00").replace(/ às.*$/, "")}` : `${NOMES[v.tipo]} às ${quando(v.em).replace(/^.* /, "")}`);

/** Depois de voltar: a versão que está na tela, enquanto a pessoa não mexe. */
let naTela = { id: 0, texto: "" };

export async function abrirHistorico(E, S) {
  const j = janelaDeCima(E, { titulo: "Histórico", sub: S.oQue === "modelo" ? "As versões deste modelo. Voltar guarda antes o que está na tela." : "A forma original e as versões salvas. Voltar guarda antes o que está na tela.", classe: "aq-janela--historico" });
  const lugar = el("div", { class: "aq-hs-lugar" }, el("div", { class: "aq-hs-espera", role: "status" }, el("span", { class: "aq-gira" }), "Buscando as versões…")), bAgora = botao({ icone: "bi-floppy", texto: "Salvar uma versão agora", classe: "aq-botao--ok", aoClicar: async () => { bAgora.disabled = true; await S.salvar(); if (j.caixa.isConnected) await buscar(); bAgora.disabled = false; } });
  j.corpo.append(lugar); j.pe.append(bAgora); await buscar();

  async function buscar() {
    // o que ainda não foi salvo vai antes, para a lista saber qual versão é a da tela
    if (S.guarda.pendente()) await S.guarda.guardar({ rapido: true });
    try { const r = await E.pedir("versoes"); if (j.caixa.isConnected) mostrar(r); } catch (erro) { if (j.caixa.isConnected) lugar.replaceChildren(...doAparelho(), vazio(erro.rede ? "bi-wifi-off" : "bi-exclamation-triangle", erro.message), botao({ icone: "bi-arrow-repeat", texto: "Tentar de novo", aoClicar: buscar })); }
  }
  /** As alterações que ficaram neste aparelho e a pessoa deixou para decidir depois. */
  function doAparelho() {
    const c = S.deixada; if (!c) return []; const tira = botao({ icone: "bi-trash3", titulo: "Descartar o que ficou no aparelho", classe: "aq-botao--icone aq-botao--perigo", aoClicar: () => { S.descartar(); caixa.remove(); } });
    const caixa = el("div", { class: "aq-hs-aparelho" }, icone("bi-phone"), el("span", {}, el("strong", { text: "Alterações que não foram salvas" }), el("small", { text: `Ficaram neste aparelho ${noTempo(c.em)}` })), botao({ texto: "Ver e recuperar", aoClicar: () => { j.fechar(); S.oferecer(); } }), tira); return [caixa];
  }
  function mostrar({ versoes, cabem }) {
    const texto = S.guarda.pendente() ? "" : JSON.stringify(E.doc), daTela = (v) => (naTela.id === v.id && naTela.texto === texto) || (v.atual && !!texto && !(naTela.id && naTela.texto === texto));
    const fixas = [versoes.find((v) => v.tipo === "original"), versoes.find((v) => v.de_hoje && v.tipo !== "original")].filter(Boolean), resto = versoes.filter((v) => !fixas.includes(v)), dias = new Map();
    for (const v of resto) { const d = diaDaLista(v.em); if (!dias.has(d)) dias.set(d, []); dias.get(d).push(v); }
    lugar.replaceChildren(...doAparelho(),
      fixas.length ? el("ul", { class: "aq-hs-lista aq-hs-lista--fixas" }, fixas.map((v) => cartao(v, daTela(v), true))) : vazio("bi-clock-history", "A forma original aparece aqui assim que o projeto tiver o primeiro brinquedo."),
      ...(resto.length ? [...dias].map(([d, l]) => secao(d, el("ul", { class: "aq-hs-lista" }, l.map((v) => cartao(v, daTela(v), false))))) : fixas.length ? [el("p", { class: "aq-mini", text: "Toque em Salvar para deixar uma versão aqui. O salvamento automático guarda o projeto, mas não cria versão." })] : []),
      versoes.length >= cabem - 5 ? el("p", { class: "aq-mini", text: `Cabem ${cabem} versões: as mais velhas saem primeiro, a forma original nunca.` }) : "");
  }
  function cartao(v, aqui, fixa) {
    const titulo = nomeDe(v, fixa), original = v.tipo === "original", quem = [fixa || v.tipo === "dia" ? quando(v.em).replace(/^(\d\d:)/, "hoje às $1") : "", v.quem].filter(Boolean).join(" · ");
    return el("li", { class: "aq-hs", dados: { tipo: v.tipo, tela: aqui ? "1" : "" } }, miniatura(E, v.planta), el("div", { class: "aq-hs-texto" },
      el("strong", { text: titulo }), quem ? el("span", { text: quem.replace(/^./, (c) => c.toUpperCase()) }) : null, el("span", { text: numeros(v.resumo) }),
      original && v.de_hoje ? el("small", { text: "Também era assim quando abriu hoje." }) : null, original && v.resumo.ja_existia ? el("small", { text: "A mais antiga que temos: o projeto já existia quando o Histórico começou." }) : null),
    aqui ? el("span", { class: "aq-hs-aqui" }, icone("bi-eye-fill"), "Na tela agora") : botao({ icone: "bi-arrow-counterclockwise", texto: original ? "Voltar à forma original" : "Voltar para esta", classe: original ? "aq-botao--ok" : "", aoClicar: () => confirmar(v, original ? "à forma original" : "para esta versão", titulo) }));
  }
  function confirmar(v, para, titulo) {
    const recado = el("p", { class: "aq-sv-recado", role: "status", hidden: true }), k = janelaDeCima(E, { titulo: `Voltar ${para}?`, classe: "aq-janela--sair aq-janela--duas" }), lado = (t, doc, r) => el("div", {}, miniatura(E, doc, t), el("p", {}, numeros(r).split(" · ").map((n) => el("span", { text: n }))));
    const fica = botao({ texto: "Cancelar", aoClicar: k.fechar }), vai = botao({ icone: "bi-arrow-counterclockwise", texto: `Voltar ${para}`, classe: "aq-botao--ok", aoClicar: async () => {
      vai.disabled = fica.disabled = true; try { await voltar(v, titulo); k.fechar(); j.fechar(); } catch (erro) { vai.disabled = fica.disabled = false; recado.hidden = false; recado.replaceChildren(icone(erro.rede ? "bi-wifi-off" : "bi-exclamation-triangle-fill"), el("span", { text: erro.message })); }
    } });
    k.corpo.append(el("div", { class: "aq-sv-duas" }, lado("Na tela agora", E.doc, resumoDaTela(E.doc, E.sala().area)), el("i", { class: "bi bi-arrow-right aq-sv-seta", "aria-hidden": "true" }), lado(titulo, v.planta, v.resumo)), el("p", { class: "aq-sv-frase", text: "O que está na tela fica guardado no Histórico antes, e dá para desfazer." }), recado); k.pe.append(fica, vai); vai.focus();
  }
  /** Primeiro a planta que vem e a que sai, guardadas; só então a troca. */
  async function voltar(v, titulo) {
    const r = await E.pedir("versao", { versao: v.id }); for (const [k, x] of Object.entries(r.criados || {})) if (!E.receitas.has(k)) E.receitas.set(k, x);
    if (E.doc.objetos.length && !(await S.guarda.guardar({ versao: "antes", rapido: true }))) { const e = S.guarda.estado(); throw Object.assign(new Error(e.k === "semrede" ? "Sem internet: não deu para guardar o que está na tela, e nada mudou. Tente quando ela voltar." : e.recado || "Não deu para guardar o que está na tela, e nada mudou."), { rede: e.k === "semrede" }); }
    E.trocarDoc(r.documento); naTela = { id: v.id, texto: JSON.stringify(E.doc) }; S.capaNova(); S.guarda.guardar();
    avisar("sucesso", v.tipo === "original" ? "Voltou à forma original" : `Voltou para: ${titulo.replace(/^./, (c) => c.toLowerCase())}`, "O que estava na tela ficou no Histórico.", { rotulo: "Desfazer", aoClicar: () => E.desfazer() });
  }
}
