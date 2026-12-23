/* ======================================================================
   AS PEÇAS DA TELA do Arquiteto 3D: botões, fichas, campo de medida,
   paleta, janela e a conversa com o servidor. Tudo por elemento (nunca
   por texto com HTML): nome de cliente e de produto entra sempre como
   texto puro.
   ====================================================================== */
import { metros } from "./motor.js";

/** el("div", { class, text, title, on: { click }, dados: { x: 1 }, ... }, ...filhos) */
export function el(tag, op = {}, ...filhos) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(op)) {
    if (v === undefined || v === null || v === false) continue;
    if (k === "class") e.className = v;
    else if (k === "text") e.textContent = v;
    else if (k === "on") for (const [n, f] of Object.entries(v)) e.addEventListener(n, f);
    else if (k === "dados") Object.assign(e.dataset, v);
    else if (k === "estilo") for (const [n, c] of Object.entries(v)) e.style.setProperty(n, c);
    else if (k in e && typeof v !== "string") e[k] = v;
    else e.setAttribute(k, v === true ? "" : v);
  }
  e.append(...filhos.flat(9).filter((f) => f !== null && f !== undefined && f !== false));
  return e;
}
export const icone = (nome) => el("i", { class: "bi " + nome, "aria-hidden": "true" });

export function botao({ icone: ic, texto, titulo, classe = "", aoClicar, ligado, desligado }) {
  return el("button", { type: "button", class: "aq-botao " + classe, title: titulo || null, "aria-label": texto || titulo || null, "aria-pressed": ligado === undefined ? null : String(!!ligado), disabled: !!desligado, on: { click: aoClicar } }, ic ? icone(ic) : null, texto ? el("span", { text: texto }) : null);
}

/** As fichas de escolher (no lugar da lista suspensa). `opcoes`: [{ v, nome, icone, cor, sub }]. */
export function fichas({ opcoes, valor, varias = false, aoMudar, classe = "", rotulo }) {
  const marcadas = new Set(varias ? valor || [] : [valor]), caixa = el("div", { class: "aq-fichas " + classe, role: "group", "aria-label": rotulo || null });
  for (const o of opcoes) {
    const b = el("button", { type: "button", class: "aq-ficha", "aria-pressed": String(marcadas.has(o.v)), title: o.titulo || null }, o.cores ? el("span", { class: "aq-ficha-cores" }, o.cores.map((c) => el("i", { estilo: { background: c } }))) : null, o.icone ? icone(o.icone) : null, el("span", {}, o.nome, o.sub ? el("small", { text: o.sub }) : null));
    b.addEventListener("click", () => {
      if (varias) { if (marcadas.has(o.v)) marcadas.delete(o.v); else marcadas.add(o.v); b.setAttribute("aria-pressed", String(marcadas.has(o.v))); aoMudar([...marcadas], o.v); return; }
      marcadas.clear(); marcadas.add(o.v); for (const x of caixa.children) x.setAttribute("aria-pressed", String(x === b)); aoMudar(o.v);
    });
    caixa.append(b);
  }
  return caixa;
}

export const lerMedida = (t) => { const n = parseFloat(String(t).replace(/[^\d,.-]/g, "").replace(",", ".")); return Number.isFinite(n) ? n : NaN; };
/** Um campo de medida em metros, com menos e mais. `aoMudar(valor)` só com número dentro do limite. */
export function campoMedida({ rotulo, valor, min = 0.05, max = 200, passo = 0.1, unidade = "m", casas = 2, aoMudar, travado }) {
  let v = Number(valor) || 0; const formata = (n) => (casas === 2 ? metros(n) : String(Math.round(n)));
  const campo = el("input", { type: "text", inputmode: "decimal", value: formata(v), disabled: !!travado, "aria-label": rotulo + (unidade ? ` (${unidade})` : "") });
  const por = (n, avisa = true) => { n = Math.min(max, Math.max(min, Math.round(n * 1000) / 1000)); campo.value = formata(n); if (Math.abs(n - v) < 1e-6) return; v = n; if (avisa) aoMudar(n); };
  const anda = (s) => el("button", { type: "button", tabindex: "-1", disabled: !!travado, title: s > 0 ? "Aumentar" : "Diminuir", text: s > 0 ? "+" : "−", on: { click: () => por(v + s * passo) } });
  campo.addEventListener("change", () => { const n = lerMedida(campo.value); if (Number.isNaN(n)) campo.value = formata(v); else por(n); });
  campo.addEventListener("focus", () => campo.select());
  campo.addEventListener("keydown", (e) => { e.stopPropagation(); if (e.key === "Enter") campo.blur(); if (e.key === "ArrowUp") { e.preventDefault(); por(v + passo); } if (e.key === "ArrowDown") { e.preventDefault(); por(v - passo); } });
  const caixa = el("label", { class: "aq-medida" + (travado ? " aq-medida--fixa" : "") }, el("span", { text: rotulo }), el("span", { class: "aq-medida-campo" }, travado ? null : anda(-1), campo, el("em", { text: unidade }), travado ? null : anda(1)));
  caixa.por = (n) => { v = n; if (document.activeElement !== campo) campo.value = formata(n); };
  return caixa;
}
export function campoTexto({ rotulo, valor = "", limite = 80, dica = "", aoMudar, linhas = 0, lista }) {
  const campo = el(linhas ? "textarea" : "input", { maxlength: String(limite), placeholder: dica || null, rows: linhas ? String(linhas) : null, type: linhas ? null : "text", list: lista || null, autocomplete: "off" }); campo.value = valor;
  campo.addEventListener("keydown", (e) => e.stopPropagation()); campo.addEventListener("change", () => aoMudar && aoMudar(campo.value.trim()));
  const caixa = el("label", { class: "aq-campo" }, rotulo ? el("span", { text: rotulo }) : null, campo); caixa.campo = campo; return caixa;
}
export function interruptor({ rotulo, sub, valor, aoMudar }) {
  const c = el("input", { type: "checkbox", role: "switch" }); c.checked = !!valor; c.addEventListener("change", () => aoMudar(c.checked));
  return el("label", { class: "aq-chave" }, el("span", {}, rotulo, sub ? el("small", { text: sub }) : null), c, el("i", { "aria-hidden": "true" }));
}

/** As cores da casa: as que a fábrica usa na espuma, na lona e no ferro. */
export const CORES_DA_CASA = ["#17191e", "#f4f1ea", "#8b8a8c", "#d9c3a8", "#f1dcc3", "#f28c1e", "#ffb13d", "#facc15", "#e9e21b", "#a3e635", "#22c55e", "#0f7a2f", "#14b8a6", "#22d3ee", "#0ea5e9", "#1d8fe0", "#2563eb", "#1e3a8a", "#7c3aed", "#b79cf0", "#d946ef", "#ff2fa3", "#ff8cc0", "#ef4444", "#7a1f27", "#92400e"];
export function paleta({ valor, aoEscolher, semCor, rotulo = "Cor" }) {
  const caixa = el("div", { class: "aq-paleta", role: "group", "aria-label": rotulo });
  const marcar = (c) => { for (const b of caixa.querySelectorAll("button")) b.setAttribute("aria-pressed", String(b.dataset.cor === c)); };
  const por = (c) => { marcar(c); aoEscolher(c); };
  if (semCor) caixa.append(el("button", { type: "button", class: "aq-cor aq-cor--nenhuma", title: semCor, dados: { cor: "" }, on: { click: () => por("") } }, icone("bi-arrow-counterclockwise")));
  for (const c of CORES_DA_CASA) caixa.append(el("button", { type: "button", class: "aq-cor", title: c, dados: { cor: c }, estilo: { background: c }, on: { click: () => por(c) } }));
  const livre = el("input", { type: "color", value: /^#[0-9a-f]{6}$/i.test(valor || "") ? valor : "#f28c1e", "aria-label": "Escolher outra cor" }); livre.addEventListener("input", () => por(livre.value));
  caixa.append(el("label", { class: "aq-cor aq-cor--livre", title: "Outra cor" }, icone("bi-eyedropper"), livre)); marcar((valor || "").toLowerCase()); return caixa;
}
export const secao = (titulo, ...filhos) => el("section", { class: "aq-secao" }, titulo ? el("h4", { text: titulo }) : null, ...filhos);
export const vazio = (ic, texto) => el("p", { class: "aq-vazio" }, icone(ic), el("span", { text: texto }));

/** Uma janela por cima do editor. Devolve { caixa, corpo, pe, fechar }. */
export function janela(raiz, { titulo, sub, classe = "", aoFechar }) {
  const antes = document.activeElement, corpo = el("div", { class: "aq-janela-corpo" }), pe = el("footer", { class: "aq-janela-pe" }), fundo = el("div", { class: "aq-janela-fundo" });
  const fechar = () => { fundo.remove(); document.removeEventListener("keydown", tecla, true); if (aoFechar) aoFechar(); if (antes && antes.focus) antes.focus(); }, tecla = (e) => { if (e.key === "Escape" && !document.querySelector(".ls-aviso-janela, .modal.show, .ls-busca.aberta")) { e.stopPropagation(); fechar(); } };
  const caixa = el("div", { class: "aq-janela " + classe, role: "dialog", "aria-modal": "true", "aria-label": titulo, tabindex: "-1" }, el("header", {}, el("div", {}, el("h3", { text: titulo }), sub ? el("p", { text: sub }) : null), botao({ icone: "bi-x-lg", titulo: "Fechar", classe: "aq-botao--icone", aoClicar: fechar })), corpo, pe);
  fundo.append(caixa); fundo.addEventListener("pointerdown", (e) => { if (e.target === fundo) fechar(); }); document.addEventListener("keydown", tecla, true); raiz.append(fundo); caixa.focus(); return { caixa, corpo, pe, fechar };
}

/** `acao`: { rotulo, aoClicar }, um botão no próprio aviso. */
// um aviso com botão por vez: o "Desfazer" de antes desfaria o passo de agora
/** Um recado por vez: o novo toma o lugar do anterior (no celular, três empilhados cobriam o 3D). O erro espera ser lido. */
let ultimo = null;
export const avisar = (nivel, titulo, texto = "", acao = null) => { if (!window.LSAviso) return; if (ultimo) ultimo.fechar(); const t = window.LSAviso.toast({ nivel, titulo, texto, ...(acao ? { acao } : {}) }); ultimo = nivel !== "erro" && t && t.fechar ? t : null; return t; };
export const confirmar = (op) => (window.LSAviso && window.LSAviso.confirmar ? window.LSAviso.confirmar(op) : Promise.resolve(true));

/** Fala com o servidor. `dados`: texto, número, Blob ou lista. Erro vira Error com `.dados`. */
export function criarPedido(url, csrf) {
  return async (acao, dados = {}, op = {}) => {
    const f = new FormData(); f.append("action", acao); f.append("csrfmiddlewaretoken", csrf);
    for (const [k, v] of Object.entries(dados)) for (const x of Array.isArray(v) ? v : [v]) { if (x === undefined || x === null) continue; if (x instanceof Blob) f.append(k, x, x.name || k); else f.append(k, String(x)); }
    let r, j;
    try { r = await fetch(op.url || url, { method: "POST", body: f, credentials: "same-origin", headers: { "X-Requested-With": "XMLHttpRequest", "X-CSRFToken": csrf } }); } catch (e) { throw Object.assign(new Error("Sem conexão com o servidor. Confira a internet e tente de novo."), { rede: true, causa: e }); }
    try { j = await r.json(); } catch { throw Object.assign(new Error(r.status === 403 ? "Sua sessão terminou. Entre de novo no painel." : "O servidor não respondeu direito. Tente de novo."), { status: r.status }); }
    if (!r.ok || j.status === "erro") throw Object.assign(new Error(j.msg || "Não deu certo."), { status: r.status, dados: j });
    return j;
  };
}
/** Baixa um arquivo feito aqui. */
export function baixar(blob, nome) { const u = URL.createObjectURL(blob), a = el("a", { href: u, download: nome }); document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 20000); }
export const nomeDeArquivo = (s) => String(s || "projeto").normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^\w-]+/g, "-").replace(/^-+|-+$/g, "").toLowerCase().slice(0, 60) || "projeto";
