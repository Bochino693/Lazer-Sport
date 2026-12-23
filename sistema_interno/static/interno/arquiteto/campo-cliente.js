/* ======================================================================
   DE QUEM É O PROJETO E ONDE ELE FICA (LEIA-ME-V10, seção 202): três
   campos que completam sozinhos, em cima da busca do painel (ls-busca.js).

   CLIENTE procura no cadastro, no servidor, enquanto se digita: nome, cidade,
   estado, telefone ou documento. Quem é escolhido fica ligado pelo NÚMERO do
   cadastro, nunca só pelo nome, e o selo embaixo diz isso. Quem ainda não é
   cliente vale pelo nome ("sem cadastro") ou se cadastra ali mesmo.
   ESTADO são os 27, pela sigla ou pelo nome. CIDADE completa com as do estado
   escolhido (ou do país, e aí já preenche o estado) e aceita endereço.

   `dados` vem do servidor (views_arquiteto_cliente.dados_do_campo).
   ====================================================================== */
import { el, icone, criarPedido, avisar } from "./ui.js";

const limpo = (t) => window.LSBusca.semAcento(t);
/** O nome do lugar para comparar: "embu guacu" acha Embu-Guaçu, e "doeste" ou "d oeste" acham d'Oeste (igual a core/cidades.py). */
const chave = (t) => limpo(t).replace(/[^a-z0-9]+/g, " ").trim().replace(/\bd (?=[a-z])/g, "d"), umaCidade = (n, s, valor = n) => ({ valor, rotulo: n, uf: s, apelido: n.replace(/[-'’]/g, " ") });
let sequencia = 0;

/** O que contém o termo; quem começa com ele (ou tem uma palavra que começa) vem antes. */
export function emOrdem(opcoes, termo, limite = 60) {
  const t = chave(termo); if (!t) return opcoes.slice(0, limite);
  const nota = (o) => { const n = chave(o.rotulo); return chave(o.apelido) === t ? 0 : n.startsWith(t) ? 1 : n.includes(" " + t) ? 2 : n.includes(t) ? 3 : 9; };
  return opcoes.map((o) => [nota(o), o]).filter(([n]) => n < 9).sort((a, b) => a[0] - b[0]).slice(0, limite).map(([, o]) => o);
}
/** Um pedaço do documento, o bastante para diferenciar dois cadastros de mesmo nome. */
export function documentoCurto(documento) {
  const n = String(documento || "").replace(/[^0-9a-z]/gi, "").toUpperCase();
  if (n.length === 14) return `CNPJ ${n.slice(0, 2)}.${n.slice(2, 5)}.${n.slice(5, 8)}`;
  return n.length === 11 ? `CPF final ${n.slice(6, 9)}-${n.slice(9)}` : "";
}

export function camposDoCliente({ dados, csrf, valor = {} }) {
  const siglas = new Map(dados.estados), eu = ++sequencia, tarefas = new Map(), listas = new Map();
  const lugar = (cidade, uf) => (cidade ? cidade + (uf ? " - " + uf : "") : siglas.get(uf) || "");
  let ligado = null, nome = "", uf = "", cidade = "", doCadastro = false;

  async function ler(url, op = {}) {
    const r = await fetch(url, { ...op, credentials: "same-origin", headers: { "X-Requested-With": "XMLHttpRequest" } }), j = await r.json().catch(() => null);
    if (!r.ok || !j || j.status !== "sucesso") throw new Error("A busca não respondeu."); return j;
  }
  /** A mesma pergunta não vai duas vezes ao servidor; a que falhou pode ir de novo. */
  const uma = (chave, faz) => { if (!tarefas.has(chave)) tarefas.set(chave, faz().catch((e) => { tarefas.delete(chave); throw e; })); return tarefas.get(chave); };

  /* ------------------------------------------------------- o cliente */
  const linha = (c) => ({ valor: c.valor, rotulo: c.rotulo, detalhe: [c.estabelecimento !== c.rotulo && c.estabelecimento, lugar(c.cidade, c.uf), c.telefone || documentoCurto(c.documento)].filter(Boolean).join(" · ") || "Cadastro sem cidade e sem telefone", cadastro: c });
  const buscaCliente = window.LSBusca.criar({
    placeholder: "Nome, cidade, telefone ou CNPJ", minimoBusca: 2, jaFiltrado: true, completar: true, semOpcoes: "Nenhum cliente no cadastro ainda.",
    carregar: (t) => uma("cliente " + limpo(t), async () => (await ler(`${dados.clientes}?q=${encodeURIComponent(t)}`, { cache: "no-store" })).opcoes.map(linha)),
    criar: { rotulo: "Cadastrar cliente", aoClicar: () => abrirCadastro() },
    livre: { rotulo: (t) => `Usar “${t}” sem cadastro`, aoUsar: (t) => { ligado = null; nome = t; desenhar(); } },
    aoEscolher: (o) => { ligado = o ? o.cadastro : null; nome = o ? o.rotulo : ""; if (ligado) lugarDoCadastro(); desenhar(); },
  });
  const selo = el("div", { class: "aqc-selo", role: "status" }), novo = el("div", { class: "aqc-novo", hidden: true });
  const acao = (texto, faz, classe = "") => el("button", { type: "button", class: "aqc-acao " + classe, text: texto, on: { click: (e) => { e.stopPropagation(); faz(); } } });

  function desenhar() {
    selo.hidden = !nome || !novo.hidden; selo.classList.toggle("aqc-selo--livre", !ligado); if (selo.hidden) return selo.replaceChildren();
    const la = ligado ? lugar(ligado.cidade, ligado.uf) : "", outro = la && limpo(la) !== limpo(lugar(cidade, uf));
    const contato = ligado ? ligado.telefone || documentoCurto(ligado.documento) : "", sub = (ligado ? [la, contato] : ["O projeto fica só com o nome."]).filter(Boolean);
    selo.replaceChildren(icone(ligado ? "bi-person-check-fill" : "bi-person-dash"), el("span", {}, el("strong", { text: ligado ? "Ligado ao cadastro" : "Sem cadastro" }), sub.length ? el("small", {}, sub.map((t) => el("span", { text: t }))) : null), el("span", { class: "aqc-acoes" },
      outro ? acao(`Usar ${la}`, () => { porLugar(ligado.cidade, ligado.uf); doCadastro = true; desenhar(); }) : null,
      ligado ? acao("Trocar", () => { buscaCliente.focar(); buscaCliente.entrada.select(); }) : acao("Cadastrar", abrirCadastro),
      ligado ? acao("Soltar", () => { buscaCliente.definirTexto(nome, true, true); buscaCliente.focar(); }) : null));
  }

  /* ------------------------------------------------------- cadastrar na hora */
  function abrirCadastro() {
    const erro = el("p", { class: "aqc-erro", role: "alert", hidden: true }), campo = (rotulo, extra) => { const c = el("input", { type: "text", autocomplete: "off", ...extra }); return Object.assign(el("label", { class: "aqc-mini" }, el("span", { text: rotulo }), c), { campo: c }); };
    const quem = campo("Nome", { maxlength: "90" }), fone = campo("Telefone com DDD", { inputmode: "tel", maxlength: "24", placeholder: "(11) 99999-9999", "data-mascara": "telefone" }), email = campo("E-mail", { type: "email", maxlength: "150", placeholder: "Se não tiver o telefone" }), zap = el("input", { type: "checkbox" }); zap.checked = true; quem.campo.value = nome;
    let tipo = (dados.tipos.find(([v]) => v === "comercial") || dados.tipos[0])[0];
    const tipos = el("div", { class: "aqc-tipos", role: "group", "aria-label": "Tipo do cliente" }, dados.tipos.map(([v, r]) => el("button", { type: "button", "aria-pressed": String(v === tipo), text: r, on: { click: (e) => { tipo = v; for (const b of tipos.children) b.setAttribute("aria-pressed", String(b === e.currentTarget)); } } })));
    const fechar = () => { novo.hidden = true; novo.replaceChildren(); desenhar(); }, ok = el("button", { type: "button", class: "aqc-ok", on: { click: guardar } }, icone("bi-person-plus"), el("span", { text: "Cadastrar e ligar" }));
    async function guardar() {
      if (ok.disabled) return; ok.disabled = true; erro.hidden = true;
      try {
        const r = await criarPedido(dados.cadastrar, csrf)("save", { nome_cliente: quem.campo.value.trim(), telefone: fone.campo.value.trim(), email: email.campo.value.trim(), canal_telefone: zap.checked ? "whatsapp" : "telefone", tipo });
        tarefas.clear(); novo.hidden = true; novo.replaceChildren(); buscaCliente.adicionarOpcao(linha(r.cliente), true); avisar("sucesso", r.msg || "Cliente cadastrado.");
      } catch (e) { erro.textContent = e.message; erro.hidden = false; ok.disabled = false; }
    }
    novo.replaceChildren(el("strong", { text: "Novo cliente" }), quem, el("div", { class: "aqc-par" }, fone, email), el("label", { class: "aqc-zap" }, zap, el("span", { text: "Este número tem WhatsApp" })), tipos, erro, el("div", { class: "aqc-pe" }, acao("Cancelar", () => { fechar(); buscaCliente.entrada.focus({ preventScroll: true }); }), ok));
    novo.hidden = false; desenhar(); if (window.Painel && window.Painel.aplicarMascaras) window.Painel.aplicarMascaras(novo); (nome ? fone : quem).campo.focus();
    novo.onkeydown = (e) => { if (e.key === "Enter" && e.target.tagName === "INPUT") { e.preventDefault(); guardar(); } };
  }

  /* ------------------------------------------------------- o estado e a cidade */
  const estados = dados.estados.map(([sigla, n]) => ({ valor: sigla, rotulo: n, apelido: sigla, valorDireita: sigla }));
  const buscaEstado = window.LSBusca.criar({ placeholder: "SP ou São Paulo", opcoes: estados, completar: true, jaTenho: (t) => emOrdem(estados, t), aoEscolher: (o) => { const antes = uf; uf = o ? o.valor : ""; doCadastro = false; if (uf) cidadesDe(uf).catch(() => {}); if (antes && uf) conferirCidade(antes); desenhar(); } });
  /** As cidades do estado vêm de uma vez (no máximo 853 nomes) e a lista passa a responder sem ir ao servidor. */
  const cidadesDe = (sigla) => uma("uf " + sigla, async () => { const l = (await ler(`${dados.cidades}?uf=${sigla}`)).cidades.map(([n]) => umaCidade(n, sigla)); listas.set(sigla, l); return l; });
  const buscaCidade = window.LSBusca.criar({
    placeholder: "Ex.: Campinas", jaFiltrado: true, completar: true, semOpcoes: "Digite o nome da cidade.",
    jaTenho: (t) => (uf ? (listas.has(uf) ? emOrdem(listas.get(uf), t) : null) : t.length < 2 ? [] : null),
    carregar: async (t) => { if (uf) return emOrdem(await cidadesDe(uf), t); return uma("cidade " + chave(t), async () => (await ler(`${dados.cidades}?q=${encodeURIComponent(t)}`)).cidades.map(([n, s]) => ({ ...umaCidade(n, s, n + "|" + s), valorDireita: s }))); },
    livre: { rotulo: (t, igual) => (igual ? "" : `Usar “${t}”`), aoUsar: (t) => { cidade = t; doCadastro = false; desenhar(); } },
    aoEscolher: (o) => { cidade = o ? o.rotulo : ""; doCadastro = false; if (o && o.uf !== uf) { uf = o.uf; buscaEstado.definirValor(uf, false); cidadesDe(uf).catch(() => {}); } desenhar(); },
  });
  function porLugar(c, s) { cidade = c || ""; uf = siglas.has(s) ? s : ""; buscaEstado.definirValor(uf, false); buscaCidade.definirTexto(cidade, false); if (uf) cidadesDe(uf).catch(() => {}); }
  /** O lugar do cadastro entra no campo vazio ou no que outro cadastro preencheu; o que a pessoa escreveu fica (a obra pode ser em outra cidade). */
  function lugarDoCadastro() { if ((ligado.cidade || ligado.uf) && (doCadastro || (!cidade && !uf))) { porLugar(ligado.cidade, ligado.uf); doCadastro = true; } }
  /** Trocou o estado: a cidade que só existe no de antes sai do campo. O endereço escrito à mão fica. */
  async function conferirCidade(antes) {
    const c = cidade, agora = uf; if (!c) return;
    try { const [la, ca] = await Promise.all([cidadesDe(antes), cidadesDe(agora)]), tem = (l) => l.some((o) => chave(o.rotulo) === chave(c)); if (cidade === c && uf === agora && tem(la) && !tem(ca)) { cidade = ""; buscaCidade.definirTexto("", false); desenhar(); } } catch { /* sem a lista, a cidade fica como está */ }
  }

  /* ------------------------------------------------------- na tela */
  const bloco = (chave, rotulo, busca, limite) => { const id = `aqc-${eu}-${chave}`; busca.entrada.id = id; busca.entrada.maxLength = limite; return el("div", { class: "aqc-campo aqc-campo--" + chave }, el("label", { class: "aqc-rotulo", for: id, text: rotulo }), busca.elemento); };
  const raiz = el("div", { class: "aqc" }, bloco("cliente", "Cliente", buscaCliente, 140), selo, novo, el("div", { class: "aqc-lugar" }, bloco("estado", "Estado", buscaEstado, 40), bloco("cidade", "Cidade ou endereço", buscaCidade, 200)));
  raiz.addEventListener("keydown", (e) => e.stopPropagation()); // o editor tem atalhos de uma tecla só

  porLugar(valor.cidade, valor.uf);
  if (valor.ligado) { ligado = valor.ligado; nome = ligado.rotulo; buscaCliente.adicionarOpcao(linha(ligado), false); buscaCliente.definirValor(ligado.valor, false); doCadastro = limpo(lugar(cidade, uf)) === limpo(lugar(ligado.cidade, ligado.uf)); }
  else if (valor.cliente) { nome = valor.cliente; buscaCliente.definirTexto(nome, false, true); }
  desenhar();

  const buscas = { cliente: buscaCliente, uf: buscaEstado, local: buscaCidade };
  return {
    raiz,
    /** O que vai para o servidor. Fecha as listas antes: o que ficou digitado também conta. */
    valores() { const t = buscaCliente.texto(); buscaEstado.texto(); const l = buscaCidade.texto(); return { cliente: t, cliente_id: buscaCliente.valor(), cliente_solto: buscaCliente.pediuLivre() ? 1 : 0, uf: buscaEstado.valor(), local: l }; },
    focar(campo) { if (!buscas[campo]) return false; buscas[campo].focar(); return true; },
    destruir() { for (const b of Object.values(buscas)) b.destruir(); },
  };
}
