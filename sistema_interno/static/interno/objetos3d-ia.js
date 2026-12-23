/* ======================================================================
   OS OBJETOS 3D QUE A IA DESENHA, na tela Objetos 3D (LEIA-ME-V10, seção 200).

   Ao abrir a tela no computador, os que faltam saem um por um, com a faixa
   dizendo qual e quantos faltam. Cada cartão novo entra no lugar dele, sem
   recarregar. Aqui também: mostrar no site (um ou vários), refazer, ligar o
   brinquedo de um projeto a um produto e trocar o nome.
   O desenho é de arquiteto/para-cadastro.js; quem guarda é fila_3d.py.
   ====================================================================== */
LSTela.pronto(function () {
  "use strict";
  var faixa = document.getElementById("iaFaixa"), tela = window.LSObjetos3D;
  if (!faixa || !tela || faixa.dataset.ligada) return;
  faixa.dataset.ligada = "1";
  var el = function (id) { return document.getElementById(id); };
  var secoes = [el("feitosPelaIa"), el("dosProjetosDaIa"), el("semObjeto")];
  var dados = faixa.dataset, fila = null, motor = null, escolhidos = new Set(), sozinho = true, naoSairam = [];

  /* ---------------------------------------------------- a faixa */
  function dizer(estado, titulo, texto) { dados.estado = estado; el("iaTitulo").textContent = titulo; if (texto !== undefined) el("iaTexto").textContent = texto; }
  function botoes(criar, pausar) { el("iaCriar").hidden = !criar; el("iaPausar").hidden = !pausar; }
  function barra(feitos, faltam) {
    var caixa = faixa.querySelector(".ls-ia-barra"), total = feitos + (faltam || 0);
    caixa.hidden = !total || faltam === null; caixa.firstElementChild.style.width = (total ? Math.round((feitos / total) * 100) : 0) + "%";
  }
  function plural(n, um, varios) { return n + " " + (n === 1 ? um : varios); }
  function aoAndar(a) {
    if (!faixa.isConnected) return;
    if (a.fase === "comecou") { dizer("fazendo", "Vendo o que falta…"); botoes(false, true); return; }
    if (a.fase === "desenhando") {
      dizer("fazendo", "Desenhando: " + a.tarefa.nome, (a.faltam === 1 ? "É o último." : "Faltam " + a.faltam + ".") + " Pode continuar usando a tela; se sair, ela retoma daqui.");
      botoes(false, sozinho); barra(a.feitos, a.faltam); return;
    }
    if (a.fase === "pronto") { if (a.cartao) { trocar(a.tarefa.tipo + "-" + a.tarefa.id, a.cartao); } barra(a.feitos, a.faltam); return; }
    if (a.fase === "falhou") { naoSairam.push(a.tarefa.nome); return; }
    if (a.fase === "acabou") {
      var presos = a.faltam || 0;
      dizer("pronto", presos ? plural(presos, "objeto ficou para depois", "objetos ficaram para depois") : document.querySelector("[data-sem3d]") ? "A IA já fez todos os que ela desenha" : "Todos os produtos têm o 3D", (a.feitos ? plural(a.feitos, "feito", "feitos") + " agora. " : "") + (naoSairam.length ? "Não saiu agora: " + naoSairam.slice(0, 4).join(", ") + ". Toque para tentar de novo." : presos ? "Outra pessoa do painel já está fazendo." : "Quando um produto novo entrar ou uma medida mudar, a IA faz sozinha."));
      botoes(!!presos, false); barra(0, 0); return;
    }
    if (a.fase === "pausou") { dizer("parado", "Pausado", a.faltam ? plural(a.faltam, "objeto ainda falta.", "objetos ainda faltam.") : ""); botoes(true, false); return; }
    if (a.fase === "parou") { dizer("erro", "Parou aqui", (a.erro && a.erro.message) || "Tente de novo."); botoes(true, false); }
  }
  async function preparar() {
    if (fila) return fila;
    motor = motor || await import(dados.motor);
    if (!motor.serve()) return null;
    fila = motor.filaDaTela({ three: dados.three, maquinas: dados.maquinas, cores: dados.cores, fila: dados.fila, csrf: dados.csrf }, {
      aoAndar: aoAndar, saiu: function () { return !faixa.isConnected; },
      // com uma janela aberta (o visor, um envio), a placa de vídeo é dela
      livre: function () { return !document.querySelector(".modal.show"); }
    });
    return fila;
  }
  var SO_NO_COMPUTADOR = "Os que já estão prontos aparecem aqui. Para fazer os que faltam, abra esta tela num computador.";
  async function comecar() {
    try {
      var f = await preparar();
      if (!f) { dizer("parado", "A IA desenha no computador", SO_NO_COMPUTADOR); botoes(false, false); return; }
      naoSairam = []; f.comecar();
    } catch (erro) { console.error(erro); dizer("erro", "O desenho não abriu", "Confira a internet e toque em Criar os que faltam."); botoes(true, false); }
  }
  el("iaCriar").addEventListener("click", comecar);
  el("iaPausar").addEventListener("click", function () { if (fila) fila.parar(); });

  /* ---------------------------------------------------- os cartões */
  function cartao(alvo) { return document.querySelector('[data-ia="' + alvo + '"]'); }
  function contar() {
    var c = { produto: document.querySelectorAll('#iaProdutos [data-ia]').length, guardado: document.querySelectorAll('#iaGuardados [data-ia]').length, "no-site": document.querySelectorAll("#iaProdutos [data-no-site]").length };
    document.querySelectorAll("[data-ia-conta]").forEach(function (n) { n.textContent = c[n.dataset.iaConta]; });
    el("iaVazio").hidden = c.produto > 0; el("iaEscolher").hidden = !c.produto || escolhendo();
  }
  function trocar(alvo, html) {
    var antigo = cartao(alvo);
    if (!html) { if (antigo) antigo.remove(); contar(); return; }
    var molde = document.createElement("template"); molde.innerHTML = html.trim(); var novo = molde.content.firstElementChild;
    if (antigo) antigo.replaceWith(novo);
    else { novo.classList.add("chegou"); el(alvo.indexOf("produto") === 0 ? "iaProdutos" : "iaGuardados").prepend(novo); }
    var sem = document.querySelector('[data-sem3d="' + alvo + '"]'); if (sem) { sem.remove(); document.querySelectorAll("[data-conta-sem]").forEach(function (n) { n.textContent = Math.max(0, Number(n.textContent) - 1); }); }
    tela.previas(novo); marcar(novo, escolhidos.has(alvo)); contar(); tela.filtrar();
  }
  async function pedir(acao, campos, botao) {
    var f = new FormData(); f.append("action", acao); f.append("csrfmiddlewaretoken", dados.csrf);
    Object.keys(campos).forEach(function (k) { [].concat(campos[k]).forEach(function (v) { f.append(k, v); }); });
    if (botao) botao.disabled = true;
    try {
      var r = await fetch(dados.acoes, { method: "POST", body: f, credentials: "same-origin", headers: { "X-Requested-With": "XMLHttpRequest" } }), j = null;
      try { j = await r.json(); } catch (e) { /* sem JSON: sessão caiu ou erro do servidor */ }
      if (!j) throw new Error("O servidor não respondeu direito. Tente de novo.");
      if (!r.ok || j.status === "erro") throw new Error(j.msg || "Não deu certo.");
      Object.keys(j.cartoes || {}).forEach(function (alvo) { trocar(alvo, j.cartoes[alvo]); });
      Painel.aviso(j.msg, "ok"); return j;
    } catch (erro) { Painel.aviso(erro.message, "erro"); return null; } finally { if (botao) botao.disabled = false; }
  }
  async function refazer(botao) {
    var alvo = botao.dataset.iaFazer, dono = botao.closest("[data-ia]"), estava = botao.innerHTML; botao.disabled = true; botao.textContent = "Fazendo…"; if (dono) dono.classList.add("fazendo");
    try {
      var f = await preparar(); if (!f) throw new Error("Refazer pede um computador: no celular a IA não desenha.");
      var andando = f.estado.rodando; sozinho = andando; await f.fazer(alvo);
      if (!andando) dizer("pronto", "Refeito", "O cartão já mostra o novo."); Painel.aviso("Objeto refeito.", "ok");
    } catch (erro) { Painel.aviso(erro.message || "Não deu certo.", "erro"); if (dono) dono.classList.remove("fazendo"); } finally { sozinho = true; if (botao.isConnected) { botao.disabled = false; botao.innerHTML = estava; } }
  }

  /* ---------------------------------------------------- escolher vários */
  function escolhendo() { return el("feitosPelaIa").classList.contains("escolhendo"); }
  function marcar(c, sim) { var b = c.querySelector("[data-ia-marcar]"); if (!b) return; b.setAttribute("aria-pressed", sim ? "true" : "false"); c.classList.toggle("escolhido", sim); }
  function virar(c, sim) { var alvo = c.dataset.ia; if (sim === undefined) sim = !escolhidos.has(alvo); if (sim) escolhidos.add(alvo); else escolhidos.delete(alvo); marcar(c, sim); el("iaQuantos").textContent = escolhidos.size; document.querySelectorAll("[data-ia-lote]").forEach(function (b) { b.disabled = !escolhidos.size; }); }
  function modo(sim) { el("feitosPelaIa").classList.toggle("escolhendo", sim); el("iaLote").hidden = !sim; el("iaEscolher").hidden = sim; escolhidos.clear(); document.querySelectorAll("#iaProdutos [data-ia]").forEach(function (c) { virar(c, false); }); }
  el("iaEscolher").addEventListener("click", function () { modo(true); });
  el("iaSair").addEventListener("click", function () { modo(false); });
  el("iaTodos").addEventListener("click", function () { /* a forma simples fica de fora: para ir ao site, alguém olha e toca nela */ var visiveis = Array.from(document.querySelectorAll("#iaProdutos [data-ia]:not([hidden]):not([data-simples])")), todos = visiveis.every(function (c) { return escolhidos.has(c.dataset.ia); }); visiveis.forEach(function (c) { virar(c, !todos); }); });
  document.querySelectorAll("[data-ia-lote]").forEach(function (b) {
    b.addEventListener("click", async function () {
      var ids = Array.from(escolhidos, function (a) { return a.split("-")[1]; }); if (!ids.length) return;
      if (await pedir("ia_mostrar", { ids: ids, mostrar: b.dataset.iaLote }, b)) modo(false);
    });
  });

  /* ---------------------------------------------------- ligar a um produto, trocar o nome */
  var aberto = null;
  var semAcento = function (t) { return String(t || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim(); };
  function listar() {
    var termo = semAcento(el("ligarIaBusca").value), lista = el("ligarIaLista"), n = 0; lista.replaceChildren();
    tela.linhas.forEach(function (l) {
      if (l.objeto || l.sugestao || (termo && semAcento(l.nome).indexOf(termo) < 0)) return; n += 1;
      var b = document.createElement("button"), foto = document.createElement("span"), nome = document.createElement("strong"), nota = document.createElement("small"); b.type = "button"; b.className = "ls-ia-produto"; foto.className = "ls-3d-mini-foto";
      if (l.capa) { var img = new Image(); img.loading = "lazy"; img.alt = ""; img.onerror = function () { img.remove(); }; img.src = l.capa; foto.append(img); }
      nome.textContent = l.nome; nota.textContent = l.com_ia ? "Troca o que a IA já fez" : "Sem 3D"; b.append(foto, nome, nota);
      b.addEventListener("click", async function () { if (await pedir("ia_ligar", { guardado: aberto.split("-")[1], brinquedo: l.id }, b)) Painel.fechar("modalLigarIa"); }); lista.append(b);
    });
    el("ligarIaVazio").hidden = n > 0;
  }
  el("ligarIaBusca").addEventListener("input", listar);
  el("formNomeIa").addEventListener("submit", async function (e) { e.preventDefault(); if (await pedir("ia_nome", { guardado: aberto.split("-")[1], nome: el("nomeIa").value }, e.submitter)) Painel.fechar("modalNomeIa"); });

  secoes.forEach(function (secao) {
    if (!secao) return;
    secao.addEventListener("click", function (e) {
      var fazer = e.target.closest("[data-ia-fazer]"); if (fazer) { refazer(fazer); return; }
      var c = e.target.closest("[data-ia]"); if (!c) return;
      if (secao.classList.contains("escolhendo")) { if (!e.target.closest(".ls-3d-acoes, a")) virar(c); return; }
      var b = e.target.closest("button"), d = b ? b.dataset : {}; aberto = c.dataset.ia;
      if ("iaMostrar" in d) pedir("ia_mostrar", { ids: aberto.split("-")[1], mostrar: d.iaMostrar }, b);
      else if ("iaEnviar" in d) tela.enviar(d.iaEnviar);
      else if ("iaNome" in d) { el("nomeIa").value = c.dataset.nome; Painel.abrir("modalNomeIa"); }
      else if ("iaLigar" in d) { el("ligarIaTitulo").textContent = c.dataset.nome; el("ligarIaBusca").value = ""; listar(); Painel.abrir("modalLigarIa"); }
      else if (e.target.closest("[data-ia-ver]") && c.dataset.url) tela.ver({ nome: c.dataset.nome, medidas: c.dataset.medidas, url: c.dataset.url, urlSite: c.dataset.urlSite || "" });
    });
  });

  modo(false); contar();
  // a tela aparece primeiro; o desenho começa quando ela assenta
  setTimeout(function () { if (faixa.isConnected) comecar(); }, 1800);
});
