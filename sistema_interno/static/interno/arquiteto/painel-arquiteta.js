/* ======================================================================
   A ARQUITETA: a conversa. Com a inteligência artificial ligada, ela
   entende o pedido e mexe no projeto; sem ela, a entrevista por toques
   (para quem é, o que não pode faltar, o clima) monta tudo pelas regras.
   ====================================================================== */
import * as M from "./motor.js";
import { TEMAS } from "./casa.js";
import { aplicar, situacaoDe } from "./operacoes.js";
import { el, icone, botao, fichas, avisar } from "./ui.js";

const IDEIAS = ["Encha o espaço com o que combina", "Ponha uma área baby perto da entrada", "Deixe mais colorido e moderno", "O que falta neste projeto?"];
export function painelArquiteta(E, caixa) {
  const falas = el("div", { class: "aq-falas", role: "log", "aria-live": "polite" }), campo = el("textarea", { rows: 2, maxLength: 1500, placeholder: "Peça do seu jeito: “troca o tobogã por um azul”, “cabe mais uma máquina?”", "aria-label": "Sua mensagem" }), manda = botao({ icone: "bi-send-fill", titulo: "Mandar (Enter)", classe: "aq-botao--ok aq-botao--icone", aoClicar: () => mandar(campo.value) }), pe = el("form", { class: "aq-conversa-pe", on: { submit: (e) => { e.preventDefault(); mandar(campo.value); } } }, campo, manda); let ocupada = false;
  campo.addEventListener("keydown", (e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); mandar(campo.value); } });
  caixa.classList.add("aq-conversa"); caixa.append(falas, ...(E.dados.tem_ia ? [pe] : []));
  const rola = () => requestAnimationFrame(() => { falas.scrollTop = falas.scrollHeight; });
  const fala = (de, texto, ...mais) => { const b = el("div", { class: "aq-fala", dados: { de } }, de === "arquiteta" ? el("i", { class: "bi bi-stars", "aria-hidden": "true" }) : null, el("div", {}, el("p", { text: texto }), ...mais)); falas.append(b); rola(); return b; };
  const respostas = (p, aoResponder) => { let marcadas = []; const f = fichas({ varias: !!p.varias, opcoes: p.opcoes.map((o) => ({ v: o, nome: o })), valor: p.varias ? [] : null, aoMudar: (v) => { if (p.varias) marcadas = v; else { trava(); aoResponder([v]); } } }), ok = p.varias ? botao({ icone: "bi-check2", texto: "Pronto", aoClicar: () => { trava(); aoResponder(marcadas); } }) : null, cx = el("div", { class: "aq-respostas" }, p.pergunta ? el("strong", { text: p.pergunta }) : null, f, ok); const trava = () => cx.querySelectorAll("button").forEach((b) => { b.disabled = true; }); return cx; };

  /** Do que ela fez para a coisa, já escolhida e pronta para mudar. */
  const abrir = (f) => { const o = E.objeto(f.id); if (!o) { avisar("aviso", "Isto já saiu do projeto"); return; } E.escolher(o.id, { focar: !matchMedia("(max-width: 900px)").matches }); if (f.b) { const b = (o.blocos || []).find((q) => q.t === f.b.t && q.x === f.b.x && q.z === f.b.z); if (b) E.tocarBloco(o, b); } };

  /* ------------------------------------------------ com a inteligência artificial */
  async function mandar(texto) {
    texto = String(texto || "").trim(); if (!texto || ocupada) return; if (!E.dados.tem_ia) return; ocupada = true; manda.disabled = true; campo.value = ""; fala("pessoa", texto); const espera = fala("arquiteta", "Pensando no espaço…"); espera.classList.add("aq-fala--espera");
    try {
      const r = await E.pedir("conversar", { fala: texto, situacao: JSON.stringify(situacaoDe(E)) }); espera.remove(); let falhas = [], feito = []; const n = r.operacoes.length;
      const b = fala("arquiteta", r.fala); if (n) { const st = el("small", { class: "aq-fez" }, icone("bi-arrow-repeat"), el("span", { text: "Mexendo no projeto…" })); b.lastChild.append(st); ({ falhas, feito } = await aplicar(E, r.operacoes, { aoCriar: (t) => { st.lastChild.textContent = "Desenhando um objeto novo: " + t.slice(0, 60) + "…"; } })); st.replaceChildren(icone(falhas.length < n ? "bi-check2" : "bi-exclamation-triangle"), el("span", { text: falhas.length < n ? `${n - falhas.length} ${n - falhas.length === 1 ? "mudança feita" : "mudanças feitas"}` : "Nada mudou" }), falhas.length < n ? botao({ texto: "Desfazer", classe: "aq-botao--leve", aoClicar: E.desfazer }) : ""); const ver = feito.filter((f) => f.texto); if (ver.length) b.lastChild.append(el("ul", { class: "aq-feito" }, ver.slice(0, 14).map((f) => el("li", {}, f.id ? el("button", { type: "button", title: "Mostrar e editar", on: { click: () => abrir(f) } }, el("span", { text: f.texto }), icone("bi-pencil")) : el("span", { text: f.texto }))), ver.length > 14 ? el("li", {}, el("span", { text: `e mais ${ver.length - 14}` })) : null)); if (falhas.length) b.lastChild.append(el("small", { class: "aq-alerta", text: "Não deu: " + falhas.slice(0, 3).join("; ") })); }
      for (const p of r.perguntas || []) b.lastChild.append(respostas({ pergunta: p.texto, opcoes: p.opcoes, varias: p.varias }, (v) => v.length && mandar(`${p.texto} ${v.join(", ")}`)));
    } catch (e) { espera.remove(); fala("arquiteta", e.message); } finally { ocupada = false; manda.disabled = false; rola(); }
  }

  /* ------------------------------------------------ a entrevista, sem precisar de inteligência artificial */
  const S = {}, PASSOS = [
    { k: "lugar", p: () => "Onde fica este espaço?", o: ["Shopping", "Buffet infantil", "Loja ou restaurante", "Clube ou condomínio", "Só máquinas"] },
    { k: "idade", p: () => "Quem vai brincar?", o: ["Bebês (até 3)", "De 4 a 8 anos", "De 9 anos em diante", "Todas as idades"] },
    { k: "falta", p: () => "O que não pode faltar?", varias: true, o: ["Tobogã", "Piscina de bolinhas", "Lojinhas e mercadinho", "Máquinas eletrônicas", "Trampolim", "Futebol ou basquete", "Você escolhe"] },
    { k: "clima", p: () => "Qual é o clima?", o: ["Moderno", "Bem colorido", "Natureza", "Mar e praia", "Espaço e neon", "Cores claras", "Você escolhe"] },
  ];
  const TEMA_DO = { Moderno: "moderno", "Bem colorido": "cidade", Natureza: "selva", "Mar e praia": "mar", "Espaço e neon": "neon", "Cores claras": "natural" };
  function modeloDas(r) {
    const s = E.sala(), f = r.falta || [], tem = (t) => f.includes(t), ordem = M.modelosPara(s.area, s.pe);
    if (r.lugar === "Só máquinas") return "eletronicos"; if (r.idade === "Bebês (até 3)") return "baby"; if (tem("Futebol ou basquete") && s.area >= 90) return "esportivo"; if (tem("Trampolim") && s.area >= 110) return "radical"; if (r.lugar === "Buffet infantil") return "buffet"; if (r.lugar === "Shopping" && (tem("Máquinas eletrônicas") || tem("Você escolhe") || !f.length)) return s.area < 70 ? "compacto" : "completo"; if (tem("Lojinhas e mercadinho")) return "kidplay"; if (!tem("Máquinas eletrônicas") && !tem("Você escolhe")) return s.area < 60 ? "compacto" : "brinquedos"; return ordem[0];
  }
  function perguntar(i) {
    const q = PASSOS[i]; if (!q) { concluir(); return; } fala("arquiteta", q.p(), respostas({ opcoes: q.o, varias: q.varias }, (v) => { S[q.k] = q.varias ? v : v[0]; fala("pessoa", v.join(", ") || "Você escolhe"); perguntar(i + 1); }));
  }
  function concluir() {
    const m = modeloDas(S), p = M.PROGRAMAS[m], f = S.falta || [], pesos = { ...p.pesos }; if (f.includes("Piscina de bolinhas") && !pesos.baby) pesos.baby = 18; if (f.includes("Máquinas eletrônicas") && !pesos.eletronicos) pesos.eletronicos = 26; if (f.includes("Trampolim") && !pesos.trampolim && E.sala().area > 80) pesos.trampolim = 24; if (S.idade === "Todas as idades" && !pesos.baby && E.sala().area > 60) pesos.baby = 14;
    E.doc.gerador = { ...(E.doc.gerador || { fora: [] }), modelo: m, pesos, tema: TEMA_DO[S.clima] || "" }; E.mudou({}); E.dados.tem_ia || E.pedir("anotar", { falas: JSON.stringify(PASSOS.flatMap((q) => [{ de: "arquiteta", texto: q.p() }, { de: "pessoa", texto: [S[q.k]].flat().filter(Boolean).join(", ") || "Você escolhe" }])) }).catch(() => null);
    fala("arquiteta", `Entendi. Vou com o modelo ${p.nome}${TEMA_DO[S.clima] ? `, no tema ${TEMAS[TEMA_DO[S.clima]].nome}` : ""}: ${p.sub.toLowerCase()}. Posso montar três ideias para você comparar.`, el("div", { class: "aq-linha" }, botao({ icone: "bi-stars", texto: "Montar 3 ideias", classe: "aq-botao--magico", aoClicar: () => { E.abrirPainel("gerar"); E.gerar(); } }), botao({ icone: "bi-arrow-repeat", texto: "Responder de novo", aoClicar: () => { falas.replaceChildren(); perguntar(0); } })));
  }

  const antigas = E.dados.conversa || []; for (const h of antigas.slice(-24)) fala(h.de === "pessoa" ? "pessoa" : "arquiteta", h.texto);
  if (E.dados.tem_ia) { fala("arquiteta", antigas.length ? "Continuamos? É só pedir." : "Oi! Me conta o que você imagina para este espaço. Eu ponho, tiro, troco a cor e desenho objeto novo.", el("div", { class: "aq-linha" }, IDEIAS.map((t) => botao({ texto: t, aoClicar: () => mandar(t) })), botao({ icone: "bi-chat-square-dots", texto: "Me pergunte", aoClicar: () => perguntar(0) }))); } else { fala("arquiteta", `Vamos montar juntos: são ${PASSOS.length} perguntas rápidas e eu preparo três ideias para a sala de ${M.m2(E.sala().area)} m².`); perguntar(0); }
  E.ao("painel", (k) => { if (k === "arquiteta") rola(); });
}
