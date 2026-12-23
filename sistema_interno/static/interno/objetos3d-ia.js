/* ======================================================================
   OS OBJETOS 3D QUE A IA DESENHA, na tela Objetos 3D (LEIA-ME-V10, seção 200).

   Ao abrir a tela no computador, os que faltam saem um por um, com a faixa
   dizendo qual e quantos faltam. Cada cartão novo entra no lugar dele, sem
   recarregar. Aqui também: mostrar no site (um ou vários), refazer e trocar o
   nome. Os cartões, o "Mais" e o "Ligar a um brinquedo" são de objetos3d.js.
   O desenho é de arquiteto/para-cadastro.js; quem guarda é fila_3d.py.
   ====================================================================== */
LSTela.pronto(function () {
  "use strict";
  var faixa = document.getElementById("iaFaixa"), tela = window.LSAcervo3D;
  if (!faixa || !tela || faixa.dataset.ligada) return;
  faixa.dataset.ligada = "1";
  var el = function (id) { return document.getElementById(id); };
  var acervo = el("acervo"), feitos = function () { return Array.from(acervo.querySelectorAll('.ls-ac-card[data-origem="ia"]')); };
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
    if (a.fase === "pronto") { if (a.cartao) { tela.trocar(a.tarefa.tipo + "-" + a.tarefa.id, a.cartao); } barra(a.feitos, a.faltam); return; }
    if (a.fase === "falhou") { naoSairam.push(a.tarefa.nome); return; }
    if (a.fase === "acabou") {
      var presos = a.faltam || 0;
      dizer("pronto", presos ? plural(presos, "objeto ficou para depois", "objetos ficaram para depois") : acervo.querySelector('.ls-ac-card[data-origem="sem"]') ? "A IA já fez todos os que ela desenha" : "Todos os produtos têm o 3D", (a.feitos ? plural(a.feitos, "feito", "feitos") + " agora. " : "") + (naoSairam.length ? "Não saiu agora: " + naoSairam.slice(0, 4).join(", ") + ". Toque para tentar de novo." : presos ? "Outra pessoa do painel já está fazendo." : "Quando um produto novo entrar ou uma medida mudar, a IA faz sozinha."));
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
  function contar() { el("iaEscolher").hidden = !feitos().length || escolhendo; }
  tela.aoTrocar = function (chave, novo) { if (!novo || novo.dataset.origem !== "ia") escolhidos.delete(chave); else marcar(novo, escolhidos.has(chave)); el("iaQuantos").textContent = escolhidos.size; contar(); };
  async function refazer(c) {
    c.classList.add("fazendo");
    try {
      var f = await preparar(); if (!f) throw new Error("Refazer pede um computador: no celular a IA não desenha.");
      var andando = f.estado.rodando; sozinho = andando; Painel.aviso("Desenhando " + c.dataset.nome + "…", "ok"); await f.fazer(c.dataset.chave);
      if (!andando) dizer("pronto", "Refeito", "O cartão já mostra o novo."); Painel.aviso("Objeto refeito.", "ok");
    } catch (erro) { Painel.aviso(erro.message || "Não deu certo.", "erro"); c.classList.remove("fazendo"); } finally { sozinho = true; }
  }
  tela.acoes.refazer = refazer;
  tela.acoes.site = function (c, b) { tela.pedir("ia_mostrar", { ids: c.dataset.id, mostrar: b.dataset.mostrar }); };

  /* ---------------------------------------------------- escolher vários para o site */
  var escolhendo = false;
  function marcar(c, sim) { var b = c.querySelector("[data-ia-marcar]"); if (!b) return; b.setAttribute("aria-pressed", String(sim)); c.classList.toggle("escolhido", sim); }
  function virar(c, sim) { var k = c.dataset.chave; if (sim === undefined) sim = !escolhidos.has(k); if (sim) escolhidos.add(k); else escolhidos.delete(k); marcar(c, sim); el("iaQuantos").textContent = escolhidos.size; document.querySelectorAll("[data-ia-lote]").forEach(function (b) { b.disabled = !escolhidos.size; }); }
  function modo(sim) { escolhendo = sim; acervo.classList.toggle("escolhendo", sim); el("iaLote").hidden = !sim; escolhidos.clear(); feitos().forEach(function (c) { virar(c, false); }); contar(); if (sim) tela.mostrar("ia"); }
  /** No modo de escolher, um toque no cartão marca; os botões dele continuam sendo botões. */
  tela.escolhendo = function (c, e) { if (!escolhendo || c.dataset.origem !== "ia") return false; if (!e.target.closest(".ls-ac-acoes, a")) { virar(c); return true; } return false; };
  el("iaEscolher").addEventListener("click", function () { modo(true); });
  el("iaSair").addEventListener("click", function () { modo(false); });
  el("iaTodos").addEventListener("click", function () { /* a forma simples fica de fora: para ir ao site, alguém olha e toca nela */ var l = feitos().filter(function (c) { return !c.hidden && !c.dataset.simples; }), todos = l.every(function (c) { return escolhidos.has(c.dataset.chave); }); l.forEach(function (c) { virar(c, !todos); }); });
  document.querySelectorAll("[data-ia-lote]").forEach(function (b) {
    b.addEventListener("click", async function () {
      var ids = Array.from(escolhidos, function (a) { return a.split("-")[1]; }); if (!ids.length) return;
      if (await tela.pedir("ia_mostrar", { ids: ids, mostrar: b.dataset.iaLote }, b)) modo(false);
    });
  });

  /* ---------------------------------------------------- o nome do que veio de um projeto */
  var aberto = null;
  tela.acoes.nome = function (c) { aberto = c; el("nomeIa").value = c.dataset.nome; Painel.abrir("modalNomeIa"); };
  el("formNomeIa").addEventListener("submit", async function (e) { e.preventDefault(); if (await tela.pedir("ia_nome", { guardado: aberto.dataset.id, nome: el("nomeIa").value }, e.submitter)) Painel.fechar("modalNomeIa"); });

  modo(false);
  // a tela aparece primeiro; o desenho começa quando ela assenta
  setTimeout(function () { if (faixa.isConnected) comecar(); }, 1800);
});
