/* ======================================================================
   O ACERVO 3D, a tela Objetos 3D (LEIA-ME-V10, seção 209).

   Uma lista só, em dois lados: BRINQUEDÕES E ESPAÇOS e MÁQUINAS. Os cartões vêm
   prontos do servidor (acervo_3d.py) e têm as mesmas ações dos dois lados; aqui
   ficam a busca, as fichas, o "Mais", as janelas (enviar, guardar peça, o que
   vem junto, ligar a um brinquedo) e as escolhas que trocam os <select>.
   Um toque num cartão passa por `agir`, venha ele do cartão ou do "Mais".

     LSAcervo3D.trocar(chave, html)     põe, troca ou tira um cartão, no lado dele
     LSAcervo3D.filtrar()               confere de novo o que aparece
     LSAcervo3D.pedir(acao, campos, botao, url)   POST com aviso; devolve a resposta ou null
     LSAcervo3D.escolher(id, valor)     muda uma escolha por código (sem disparar "change")
     LSAcervo3D.acoes[nome] = (cartao, botao) => ...   ação de outro arquivo (objetos3d-ia.js)
   ====================================================================== */
LSTela.pronto(function () {
  "use strict";
  var acervo = document.getElementById("acervo"), barra = document.getElementById("barra3d");
  if (!acervo || acervo.dataset.ligado) return;
  acervo.dataset.ligado = "1";
  var el = function (id) { return document.getElementById(id); }, todos = function (q, de) { return Array.prototype.slice.call((de || document).querySelectorAll(q)); };
  var ler = function (id) { return JSON.parse((el(id) || { textContent: "null" }).textContent || "null"); };
  var linhas = ler("objetosDados") || [], ancoras = ler("ancorasDoAcervo") || {}, celular = matchMedia("(max-width: 900px)"), api = window.LSAcervo3D = { linhas: linhas, acoes: {} };
  var limpo = function (t) { return String(t || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/\s+/g, " ").trim(); };
  var achar = function (id) { return linhas.find(function (l) { return Number(l.id) === Number(id); }); };
  var criar = function (nome, classe, texto) { var n = document.createElement(nome); if (classe) n.className = classe; if (texto !== undefined) n.textContent = texto; if (nome === "button") n.type = "button"; return n; };

  /* ---------------------------------------------------- as escolhas (no lugar do <select>) */
  function escolher(id, valor) {
    var campo = el(id), caixa = campo.closest("[data-escolha]"), achado = null; campo.value = valor === undefined || valor === null ? "" : String(valor);
    todos("[data-valor]", caixa).forEach(function (b) { var sim = b.dataset.valor === campo.value; b.setAttribute("aria-pressed", String(sim)); if (sim) achado = b; });
    var mostra = el(id + "Valor"); if (mostra) { mostra.textContent = achado ? achado.firstElementChild.textContent : caixa.dataset.vazio; caixa.classList.toggle("tem", !!campo.value); }
  }
  api.escolher = escolher;
  todos("[data-escolha]").forEach(function (caixa) {
    var id = caixa.dataset.escolha, corpo = caixa.querySelector(".ls-ac-lista-corpo"), abre = caixa.querySelector(".ls-ac-lista-valor"), busca = corpo && corpo.querySelector("input");
    function abrir(sim) { if (!corpo) return; corpo.hidden = !sim; abre.setAttribute("aria-expanded", String(sim)); if (!sim) return; busca.value = ""; peneirar(); if (!celular.matches) busca.focus(); var m = corpo.querySelector('[aria-pressed="true"]'); if (m) m.scrollIntoView({ block: "nearest" }); }
    function peneirar() { var termo = limpo(busca.value), n = 0; todos("[data-valor]", corpo).forEach(function (b) { b.hidden = !!termo && limpo(b.dataset.busca || b.textContent).indexOf(termo) < 0; if (!b.hidden) n += 1; }); corpo.lastElementChild.hidden = n > 0; }
    if (corpo) { abre.addEventListener("click", function () { abrir(corpo.hidden); }); busca.addEventListener("input", peneirar); caixa.addEventListener("keydown", function (e) { if (e.key === "Escape" && !corpo.hidden) { e.stopPropagation(); abrir(false); abre.focus(); } if (e.key === "Enter" && e.target === busca) { e.preventDefault(); var um = todos("[data-valor]:not([hidden])", corpo)[0]; if (um) um.click(); } }); }
    caixa.addEventListener("click", function (e) { var b = e.target.closest("[data-valor]"); if (!b) return; escolher(id, b.dataset.valor); if (corpo) { abrir(false); abre.focus(); } el(id).dispatchEvent(new Event("change", { bubbles: true })); });
  });

  /* ---------------------------------------------------- o que mostrar: a busca, a situação, o tipo e o lado
     A escolha fica na aba do navegador por meia hora: depois de gravar, a lista volta do servidor e a tela continua onde se estava. */
  var CHAVE = "ls-acervo3d", lados = todos(".ls-ac-lado"), campo = el("busca3d"), fichas = todos("[data-situacao]", barra), estado = { sit: "todos", termo: "", so: "", lado: lados[0].dataset.lado, tipos: {}, quantos: {} };
  try { var salvo = JSON.parse(sessionStorage.getItem(CHAVE) || "null"); if (salvo && Date.now() - salvo.quando < 1800000) Object.assign(estado, salvo, { quantos: {} }); } catch (erro) { /* armazenamento bloqueado: começa do "Todos" */ }
  function doEndereco() {
    var q = new URLSearchParams(location.search), h = location.hash.slice(1), s = q.get("ver") || ancoras[h], l = q.get("lado") || (h.indexOf("lado-") === 0 ? h.slice(5) : "");
    if (s || l || q.get("busca")) { estado.sit = s || "todos"; estado.termo = q.get("busca") || ""; estado.tipos = {}; if (l) { estado.lado = l; } }
  }
  doEndereco();
  var existe = function (lista, k, d) { return lista.some(function (n) { return n.dataset[k] === estado[d]; }); };
  if (!existe(fichas, "situacao", "sit")) estado.sit = "todos"; if (!existe(lados, "lado", "lado")) estado.lado = lados[0].dataset.lado; if (estado.so && !existe(lados, "lado", "so")) estado.so = "";
  campo.value = estado.termo;
  function filtrar() {
    var termo = limpo(estado.termo), um = celular.matches ? estado.lado : estado.so, contas = {}; acervo.classList.toggle("um-lado", !!um); acervo.classList.toggle("buscando", !!termo);
    fichas.forEach(function (b) { b.setAttribute("aria-pressed", String(b.dataset.situacao === estado.sit)); });
    lados.forEach(function (lado) {
      var chave = lado.dataset.lado, tipo = estado.tipos[chave] || "", passo = estado.so === chave && !celular.matches ? 24 : 12, teto = estado.quantos[chave] || passo, n = 0, porTipo = {}, com = 0, sem = 0;
      todos(".ls-ac-card", lado).forEach(function (c) {
        var d = c.dataset, sits = (d.sit || "").split(" "), cabe = (estado.sit === "todos" || sits.indexOf(estado.sit) >= 0) && (!termo || (d.busca3d || "").indexOf(termo) >= 0);
        sits.concat("todos").forEach(function (s) { if (s) contas[s] = (contas[s] || 0) + 1; }); if (d.origem === "sem") sem += 1; else com += 1;
        if (cabe) porTipo[d.tipo] = (porTipo[d.tipo] || 0) + 1; cabe = cabe && (!tipo || d.tipo === tipo); if (cabe) n += 1; c.hidden = !cabe || n > teto;
      });
      var total = Object.keys(porTipo).reduce(function (s, k) { return s + porTipo[k]; }, 0); lado.hidden = !!um && um !== chave;
      lado.querySelector("[data-com3d]").textContent = com; lado.querySelector("[data-sem3d]").textContent = sem; todos("[data-conta-lado='" + chave + "']").forEach(function (b) { b.textContent = total; });
      todos("[data-de-tipo]", lado).forEach(function (b) { var t = b.dataset.deTipo, q = porTipo[t] || 0; b.setAttribute("aria-pressed", String(t === tipo)); if (t) { b.hidden = !q && t !== tipo; b.lastElementChild.textContent = q; } });
      var so = lado.querySelector("[data-so-lado]"), aberto = estado.so === chave; so.setAttribute("aria-pressed", String(aberto)); so.title = aberto ? "Ver os dois lados" : "Ver só este lado"; so.setAttribute("aria-label", so.title); so.firstElementChild.className = "bi bi-arrows-angle-" + (aberto ? "contract" : "expand");
      var mais = lado.querySelector("[data-ver-mais]"); mais.hidden = n <= teto; mais.textContent = "Ver mais " + Math.min(passo, n - teto) + " de " + (n - teto);
      var vazio = lado.querySelector("[data-vazio]"); vazio.hidden = n > 0; vazio.querySelector("span").textContent = termo ? "Nada com “" + estado.termo.trim() + "” deste lado." : "Nada aqui com esta escolha."; vazio.querySelector("button").hidden = estado.sit === "todos" && !tipo;
    });
    fichas.forEach(function (b) { b.lastElementChild.textContent = contas[b.dataset.situacao] || 0; });
    todos("[data-ir-lado]").forEach(function (b) { b.setAttribute("aria-pressed", String(b.dataset.irLado === estado.lado)); });
    try { sessionStorage.setItem(CHAVE, JSON.stringify({ sit: estado.sit, termo: estado.termo, so: estado.so, lado: estado.lado, tipos: estado.tipos, quando: Date.now() })); } catch (erro) { /* só não lembra */ }
  }
  api.filtrar = filtrar; api.mostrar = function (sit) { estado.sit = sit; estado.quantos = {}; filtrar(); };
  fichas.forEach(function (b) { b.addEventListener("click", function () { api.mostrar(b.dataset.situacao); }); });
  campo.addEventListener("input", function () { estado.termo = campo.value; estado.quantos = {}; filtrar(); }); campo.addEventListener("search", function () { estado.termo = campo.value; filtrar(); });
  todos("[data-ir-lado]").forEach(function (b) { b.addEventListener("click", function () { estado.lado = b.dataset.irLado; filtrar(); }); });
  lados.forEach(function (lado) {
    var chave = lado.dataset.lado; lado.querySelector(".ls-ac-tipos").addEventListener("click", function (e) { var b = e.target.closest("[data-de-tipo]"); if (b) { estado.tipos[chave] = b.dataset.deTipo; estado.quantos[chave] = 0; filtrar(); } });
    lado.querySelector("[data-vazio] button").addEventListener("click", function () { estado.sit = "todos"; estado.tipos[chave] = ""; filtrar(); });
    lado.querySelector("[data-so-lado]").addEventListener("click", function () { estado.so = estado.so === chave ? "" : chave; estado.lado = chave; estado.quantos = {}; filtrar(); });
    lado.querySelector("[data-ver-mais]").addEventListener("click", function () { var passo = estado.so === chave && !celular.matches ? 24 : 12; estado.quantos[chave] = (estado.quantos[chave] || passo) + passo; filtrar(); });
  });
  celular.addEventListener("change", function () { if (acervo.isConnected) filtrar(); }); window.addEventListener("hashchange", function () { if (acervo.isConnected && ancoras[location.hash.slice(1)]) { doEndereco(); filtrar(); } });

  /* ---------------------------------------------------- pedir e trocar cartões */
  api.pedir = async function (acao, campos, botao, url) {
    var f = new FormData(); f.append("action", acao); f.append("csrfmiddlewaretoken", acervo.dataset.csrf);
    Object.keys(campos).forEach(function (k) { [].concat(campos[k]).forEach(function (v) { if (v instanceof Blob) f.append(k, v, "objeto.glb"); else f.append(k, v); }); });
    if (botao) botao.disabled = true;
    try {
      var r = await fetch(url || acervo.dataset.acoes, { method: "POST", body: f, credentials: "same-origin", headers: { "X-Requested-With": "XMLHttpRequest" } }), j = null;
      try { j = await r.json(); } catch (e) { /* sem JSON: a sessão caiu ou o servidor errou */ }
      if (!j) throw new Error("O servidor não respondeu direito. Tente de novo.");
      if (!r.ok || j.status === "erro") throw new Error(j.msg || "Não deu certo.");
      Object.keys(j.cartoes || {}).forEach(function (chave) { api.trocar(chave, j.cartoes[chave]); });
      if (campos.quieto === undefined) Painel.aviso(j.msg, "ok"); return j;
    } catch (erro) { Painel.aviso(erro.message, "erro"); return null; } finally { if (botao) botao.disabled = false; }
  };
  api.cartao = function (chave) { return acervo.querySelector('[data-chave="' + chave + '"]'); };
  api.trocar = function (chave, html) {
    var antigo = api.cartao(chave), novo = null;
    if (html) {
      var molde = document.createElement("template"); molde.innerHTML = html.trim(); novo = molde.content.firstElementChild; var grade = acervo.querySelector('[data-grade="' + novo.dataset.lado + '"]');
      if (antigo && antigo.parentNode === grade && antigo.dataset.origem === novo.dataset.origem) antigo.replaceWith(novo); else { if (antigo) antigo.remove(); novo.classList.add("chegou"); grade.prepend(novo); }
      window.LSObjetos3D.previas(novo);
    } else if (antigo) antigo.remove();
    if (api.aoTrocar) api.aoTrocar(chave, novo); filtrar(); return novo;
  };

  /* ---------------------------------------------------- o "Mais": um menu só; no celular, folha de baixo */
  var menu = el("acMenu"), doMenu = null, botaoDoMenu = null, alturaDaTela = 0;
  function abrirMenu(cartao, botao) {
    menu.replaceChildren(criar("strong", "", cartao.dataset.nome), cartao.querySelector("template[data-ac-menu]").content.cloneNode(true)); todos("button, a", menu).forEach(function (b) { b.setAttribute("role", "menuitem"); });
    doMenu = cartao; botaoDoMenu = botao; botao.setAttribute("aria-expanded", "true"); menu.showPopover(); menu.scrollTop = 0; alturaDaTela = scrollY; if (celular.matches) { menu.style.left = menu.style.top = ""; return; }
    var r = botao.getBoundingClientRect(), w = menu.offsetWidth, a = menu.offsetHeight, y = r.bottom + 6; if (y + a > innerHeight - 8) y = Math.max(8, r.top - a - 6);
    menu.style.left = Math.max(8, Math.min(innerWidth - w - 8, r.right - w)) + "px"; menu.style.top = y + "px"; var um = menu.querySelector("[role=menuitem]"); if (um) um.focus({ preventScroll: true });
  }
  menu.addEventListener("toggle", function (e) { if (e.newState === "closed" && botaoDoMenu) botaoDoMenu.setAttribute("aria-expanded", "false"); });
  menu.addEventListener("keydown", function (e) { if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return; e.preventDefault(); var l = todos("[role=menuitem]", menu), i = l.indexOf(document.activeElement); l[(i + (e.key === "ArrowDown" ? 1 : -1) + l.length) % l.length].focus(); });
  menu.addEventListener("click", function (e) { var b = e.target.closest("button, a"); if (!b) return; var c = doMenu; menu.hidePopover(); if (b.dataset.ac && c) agir(b.dataset.ac, c, b); });
  addEventListener("scroll", function () { /* a rolagem que ainda vinha andando não conta */ if (!celular.matches && Math.abs(scrollY - alturaDaTela) > 80 && menu.matches(":popover-open")) menu.hidePopover(); }, { passive: true });

  /* ---------------------------------------------------- as ações de um cartão */
  function agir(acao, c, botao) {
    var d = c.dataset, id = d.id, link = function (q) { var a = c.querySelector(q); return a ? a.href : ""; };
    if (acao === "ver" && d.url) window.LSObjetos3D.ver({ nome: d.nome, url: d.url, medidas: d.medidas, urlSite: d.urlSite, jogo: d.jogo, jogoUrl: d.jogoUrl, editar: link(".ls-ac-acoes a.btn-outline-primary"), usar: link(".ls-ac-acoes a.ls-ac-larga") });
    else if (acao === "mais") abrirMenu(c, botao);
    else if (acao === "trocar") abrirEnvio(id, "");
    else if (acao === "fabrica") abrirEnvio(d.origem === "sem" ? id : "", botao.dataset.arquivo, true);
    else if (acao === "fotos") api.criar(d.origem === "projeto" ? { projeto: id } : { brinquedo: id });
    else if (acao === "arena") { Painel.valor("arenaId", id); el("formArena").requestSubmit(); }
    else if (acao === "religar") { Painel.valor("religarId", id); el("formReligar").requestSubmit(); }
    else if (acao === "conjunto") { if (achar(id)) abrirConjunto(achar(id)); }
    else if (acao === "ligar") abrirLigar(c);
    else if (acao === "tirar") tirar(c);
    else if (api.acoes[acao]) api.acoes[acao](c, botao);
  }
  acervo.addEventListener("click", function (e) {
    var c = e.target.closest(".ls-ac-card"); if (!c || (api.escolhendo && api.escolhendo(c, e))) return;
    var b = e.target.closest("[data-ac]"); if (b && !e.target.closest("a")) agir(b.dataset.ac, c, b);
  });
  /** A montagem sai da lista na hora e volta com "Desfazer". */
  async function tirar(c) {
    var url = acervo.dataset.montar, pai = c.parentNode, depois = c.nextElementSibling, j = await api.pedir("apagar", { id: c.dataset.id, quieto: 1 }, null, url); if (!j) return; c.remove(); filtrar();
    Painel.aviso({ toast: true, nivel: "ok", titulo: "Saiu do acervo", texto: c.dataset.nome + ". Os espaços que já usam continuam iguais.", acao: { rotulo: "Desfazer", chave: "voltar" }, acoes: { voltar: async function () { if (await api.pedir("restaurar", { id: c.dataset.id }, null, url)) { pai.insertBefore(c, depois && depois.isConnected ? depois : null); filtrar(); } } } });
  }

  /* ---------------------------------------------------- ligar a um brinquedo: a mesma janela para tudo o que tem .glb */
  var ligando = null;
  function abrirLigar(c) {
    ligando = c; var projeto = c.dataset.origem === "guardado"; el("ligarTitulo").textContent = c.dataset.nome; el("ligarBusca").value = ""; el("ligarCerteza").hidden = true;
    el("ligarNota").textContent = projeto ? "Vira o 3D do brinquedo que você tocar, guardado no painel até alguém mostrar no site. Os que têm o 3D de uma pessoa não aparecem." : "Vira o 3D do brinquedo que você tocar e aparece na página dele. Este objeto continua no acervo."; listarParaLigar(); Painel.abrir("modalLigar");
  }
  function listarParaLigar() {
    var termo = limpo(el("ligarBusca").value), projeto = ligando.dataset.origem === "guardado", n = 0, lista = el("ligarLista"); lista.hidden = false; lista.replaceChildren();
    linhas.forEach(function (l) {
      if ((projeto && (l.objeto || l.sugestao)) || (termo && limpo(l.nome).indexOf(termo) < 0) || ligando.dataset.chave === "produto-" + l.id) return; n += 1;
      var b = criar("button", "ls-ia-produto"), foto = criar("span", "ls-3d-mini-foto"), tem = l.objeto || (api.cartao("produto-" + l.id) || { dataset: {} }).dataset.origem === "ia";
      if (l.capa) { var img = new Image(); img.loading = "lazy"; img.alt = ""; img.onerror = function () { img.remove(); }; img.src = l.capa; foto.append(img); }
      b.append(foto, criar("strong", "", l.nome), criar("small", "", l.objeto ? "Já tem 3D: troca" : tem ? "Troca o que a IA fez" : "Sem 3D")); b.addEventListener("click", function () { if (l.objeto) perguntar(l); else ligar(l, b); }); lista.append(b);
    });
    el("ligarVazio").hidden = n > 0;
  }
  function perguntar(l) {
    el("ligarLista").hidden = true; el("ligarCerteza").hidden = false; el("ligarCertezaTexto").textContent = l.nome + " já tem um 3D posto por vocês. Trocar por “" + ligando.dataset.nome + "”? O arquivo de agora sai da página dele."; el("ligarSim").onclick = function () { ligar(l, el("ligarSim")); }; el("ligarSim").focus();
  }
  async function ligar(l, botao) {
    if (ligando.dataset.origem === "guardado") { if (await api.pedir("ia_ligar", { guardado: ligando.dataset.id, brinquedo: l.id }, botao)) Painel.fechar("modalLigar"); return; }
    botao.disabled = true;
    try {
      var r = await fetch(ligando.dataset.url, { credentials: "same-origin" }); if (!r.ok) throw new Error("O arquivo deste objeto não abriu.");
      if (await api.pedir("gerado_salvar", { arquivo: await r.blob(), brinquedos: l.id, origem: "montagem", modo: "montagem", exibir_na_arena: "on" })) { Painel.fechar("modalLigar"); setTimeout(function () { location.reload(); }, 900); }
    } catch (erro) { Painel.aviso(erro.message, "erro"); } finally { botao.disabled = false; }
  }
  el("ligarBusca").addEventListener("input", function () { el("ligarCerteza").hidden = true; listarParaLigar(); }); el("ligarNao").addEventListener("click", function () { el("ligarCerteza").hidden = true; el("ligarLista").hidden = false; });

  /* ---------------------------------------------------- a janela de envio */
  var form = el("formObjeto");
  function fonte(valor) {
    el("fonteArquivo").checked = valor === "arquivo"; el("fonteSite").checked = valor === "site"; el("caixaArquivo").classList.toggle("d-none", valor !== "arquivo"); el("caixaSite").classList.toggle("d-none", valor !== "site");
    el("objetoArquivo").required = valor === "arquivo"; if (valor !== "site") escolher("objetoEstatico", "");
  }
  function abrirEnvio(brinquedoId, arquivoDoSite, doSite) {
    form.reset(); Painel.erro("objetoErro", ""); escolher("objetoBrinquedo", brinquedoId || ""); fonte(arquivoDoSite || doSite ? "site" : "arquivo"); escolher("objetoEstatico", arquivoDoSite || "");
    var linha = brinquedoId ? achar(brinquedoId) : null; Painel.valor("objetoCodigo", linha && linha.objeto ? linha.objeto.codigo : ""); el("objetoArena").checked = linha && linha.objeto ? linha.objeto.exibir_na_arena : true;
    el("objetoTitulo").textContent = linha ? (linha.objeto ? "Trocar o objeto 3D de " : "Objeto 3D de ") + linha.nome : "Enviar objeto 3D"; Painel.abrir("modalObjeto");
  }
  todos('[name="fonte"]').forEach(function (r) { r.addEventListener("change", function () { fonte(this.value); }); }); el("novoObjeto").addEventListener("click", function () { abrirEnvio("", ""); });
  Painel.ligar({
    form: "formObjeto", erro: "objetoErro", rotuloCarregando: "Conferindo e gravando…",
    antes: function (f) {
      var usaArquivo = el("fonteArquivo").checked; if (!el("objetoBrinquedo").value) return "Escolha o brinquedo."; if (usaArquivo && !el("objetoArquivo").files.length) return "Escolha o arquivo .glb."; if (!usaArquivo && !el("objetoEstatico").value) return "Escolha o objeto do site.";
      if (!usaArquivo) f.querySelector("#objetoArquivo").value = ""; return null;
    }
  });
  Painel.ligar({ form: "formArena" }); Painel.ligar({ form: "formReligar" }); Painel.ligarExclusao();
  if (el("novoModulo")) {
    el("novoModulo").addEventListener("click", function () { el("formModulo").reset(); escolher("moduloCategoria", el("moduloCategoria").parentNode.querySelector("[data-valor]").dataset.valor); Painel.erro("moduloErro", ""); Painel.abrir("modalModulo"); });
    Painel.ligar({ form: "formModulo", erro: "moduloErro", rotuloCarregando: "Conferindo e guardando…" });
  }

  /* ---------------------------------------------------- o que vem junto (core/composicao.py) */
  var conjunto = { linha: null, itens: [] };
  function pintarConjunto() {
    var lista = el("conjuntoLista"); lista.replaceChildren();
    conjunto.itens.forEach(function (item, i) {
      var l = achar(item.id) || {}, li = criar("li", "ls-3d-componente"), foto = criar("span", "ls-3d-componente-foto"), nome = criar("span", "ls-3d-componente-nome", item.nome || l.nome || ""), qtd = criar("input", "form-control form-control-sm"), tira = criar("button", "btn btn-sm btn-outline-danger");
      if (l.capa) { var img = new Image(); img.src = l.capa; img.alt = ""; foto.append(img); } else foto.innerHTML = '<i class="bi bi-image"></i>';
      Object.assign(qtd, { type: "number", min: "1", max: "99", value: item.quantidade }); qtd.setAttribute("aria-label", "Quantidade de " + nome.textContent); qtd.addEventListener("input", function () { item.quantidade = Math.max(1, Math.min(99, parseInt(qtd.value, 10) || 1)); });
      tira.innerHTML = '<i class="bi bi-x-lg"></i>'; tira.setAttribute("aria-label", "Tirar " + nome.textContent); tira.addEventListener("click", function () { conjunto.itens.splice(i, 1); pintarConjunto(); }); li.append(foto, nome, qtd, tira); lista.append(li);
    });
    if (!conjunto.itens.length) lista.append(criar("li", "text-muted small", "Nenhum brinquedo ligado ainda. Use as sugestões ou busque no catálogo.")); el("conjuntoContagem").textContent = conjunto.itens.length ? "(" + conjunto.itens.length + ")" : "";
    var dentro = conjunto.itens.map(function (i) { return Number(i.id); }), sugestoes = (conjunto.linha.sugestoes_conjunto || []).filter(function (s) { return dentro.indexOf(Number(s.id)) < 0; }), por = function (s) { conjunto.itens.push({ id: s.id, nome: s.nome, quantidade: s.quantidade }); }; el("conjuntoSugestoes").replaceChildren();
    sugestoes.forEach(function (s) { var li = criar("li", "ls-3d-sugestao"), t = criar("span"), b = criar("button", "btn btn-sm btn-outline-success", "Ligar"); t.append(criar("strong", "", (s.quantidade > 1 ? s.quantidade + "× " : "") + s.nome), " ", criar("small", "", s.motivo)); b.addEventListener("click", function () { por(s); pintarConjunto(); }); li.append(t, b); el("conjuntoSugestoes").append(li); });
    el("conjuntoSugestoesCaixa").classList.toggle("d-none", !sugestoes.length); el("conjuntoLigarTodas").onclick = function () { sugestoes.forEach(por); pintarConjunto(); };
  }
  function abrirConjunto(linha) {
    Painel.erro("conjuntoErro", ""); conjunto.linha = linha; conjunto.itens = (linha.componentes || []).map(function (c) { return { id: c.id, nome: c.nome, quantidade: c.quantidade }; });
    Painel.valor("conjuntoId", linha.id); el("conjuntoTitulo").textContent = "O que vem junto · " + linha.nome; el("conjuntoBusca").value = ""; pintarConjunto(); Painel.abrir("modalConjunto");
  }
  function adicionarDaBusca() {
    var texto = limpo(el("conjuntoBusca").value), achado = texto && (linhas.find(function (l) { return limpo(l.nome) === texto; }) || linhas.find(function (l) { return limpo(l.nome).indexOf(texto) >= 0; }));
    var erro = !achado ? "Não achei esse brinquedo no catálogo." : Number(achado.id) === Number(conjunto.linha.id) ? "Um conjunto não vem dentro dele mesmo." : conjunto.itens.some(function (i) { return Number(i.id) === Number(achado.id); }) ? "“" + achado.nome + "” já está na lista." : ""; Painel.erro("conjuntoErro", erro);
    if (!erro) { conjunto.itens.push({ id: achado.id, nome: achado.nome, quantidade: 1 }); el("conjuntoBusca").value = ""; pintarConjunto(); }
  }
  el("conjuntoAdicionar").addEventListener("click", adicionarDaBusca); el("conjuntoBusca").addEventListener("keydown", function (e) { if (e.key === "Enter") { e.preventDefault(); adicionarDaBusca(); } });
  Painel.ligar({ form: "formConjunto", erro: "conjuntoErro", rotuloCarregando: "Salvando o conjunto…", antes: function () { Painel.valor("conjuntoItens", JSON.stringify(conjunto.itens.map(function (i) { return { id: i.id, quantidade: i.quantidade }; }))); return null; } });

  filtrar();
});
