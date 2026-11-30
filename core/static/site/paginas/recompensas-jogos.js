/* ======================================================================
   PRESENTES PELO TEMPO DE JOGO (core/recompensas_jogos.py, LEIA-ME-V10 seção 153).

   O tempo é contado NO SERVIDOR: daqui só sai um pulso a cada `intervalo`
   segundos, e só com a aba à vista e a pessoa mexendo (toque, tecla, mouse,
   controle -- inclusive dentro do quadro do jogo, quando ele é do próprio
   site). O servidor soma o relógio desde o pulso anterior da conta, com
   teto: pulsar mais rápido não adianta nada.

   Quando um marco chega (30 min, 2 h, 4 h de jogo no dia), o pulso volta
   com `pronto` e aparece o PRESENTE: um pop-up no meio da tela, com a caixa
   animada. Tocar abre (POST /jogos/presente/abrir/) e mostra o prêmio e a
   pontuação de agora. Fechado sem abrir, ele fica num botão no canto até a
   pessoa abrir. Nada de sorte: o prêmio de cada presente é fixo.

   SEM CONTA: o tempo é contado só neste aparelho e o presente aparece do
   mesmo jeito -- ao tocar, o convite para entrar ou criar a conta (sem
   conta não se ganha).

   Os avisos (erro, cópia do cupom) saem pelo LSAviso; nada de alert().
   ====================================================================== */
(function () {
  "use strict";
  var noDados = document.getElementById("ls-recompensas-jogos");
  if (!noDados || !window.fetch || !window.JSON) return;
  var C;
  try { C = JSON.parse(noDados.textContent); } catch (e) { return; }
  if (!C) return;

  var api = window.LSRecompensas = window.LSRecompensas || {};
  var INTERVALO = Math.max(30, Number(C.intervalo) || 60) * 1000;
  /* Sem toque, tecla nem mouse há tanto tempo: a pessoa parou (não conta). */
  var PARADO = 3 * 60 * 1000;
  /* Com o foco dentro de um quadro de jogo de outro endereço (onde não dá
     para ouvir as teclas), vale um pouco mais: o jogo está nas mãos dela. */
  var PARADO_NO_QUADRO = 8 * 60 * 1000;

  /* ---------------------------------------------------------------- utilidades */
  function el(tag, classe, texto) {
    var n = document.createElement(tag);
    if (classe) n.className = classe;
    if (texto != null) n.textContent = texto;
    return n;
  }
  function numero(n) { return Number(n || 0).toLocaleString("pt-BR"); }
  function duracao(minutos) {
    if (minutos < 60) return minutos + " min";
    var h = Math.floor(minutos / 60), m = minutos % 60;
    return h + " h" + (m ? " " + m + " min" : "");
  }
  function csrf() {
    if (window.LSCsrf && window.LSCsrf.token) return window.LSCsrf.token();
    var m = document.cookie.match(/(?:^|;\s*)csrftoken=([^;]+)/);
    return m ? decodeURIComponent(m[1]) : "";
  }
  function postar(url, corpo) {
    return fetch(url, {
      method: "POST", credentials: "same-origin", cache: "no-store",
      headers: { "Content-Type": "application/json", "X-CSRFToken": csrf(), "X-Requested-With": "XMLHttpRequest" },
      body: JSON.stringify(corpo || {})
    }).then(function (r) {
      return r.json().catch(function () { return null; }).then(function (j) { return { status: r.status, dados: j || {} }; });
    });
  }
  function avisar(nivel, titulo, texto) {
    if (window.LSAviso && window.LSAviso.toast) window.LSAviso.toast({ nivel: nivel, titulo: titulo, texto: texto });
  }
  function guardar(chave, valor) { try { localStorage.setItem(chave, JSON.stringify(valor)); } catch (e) { /* aba anônima */ } }
  function ler(chave) { try { return JSON.parse(localStorage.getItem(chave) || "null"); } catch (e) { return null; } }
  function hojeAqui() { var d = new Date(); return d.getFullYear() + "-" + (d.getMonth() + 1) + "-" + d.getDate(); }
  api.util = { el: el, numero: numero, postar: postar, avisar: avisar, duracao: duracao };

  /* ---------------------------------------------------------------- a pessoa está mexendo? */
  var ultimaAcao = Date.now();
  var ultimoMovimento = 0;
  function mexeu() { ultimaAcao = Date.now(); }
  function moveu() { var a = Date.now(); if (a - ultimoMovimento > 2000) { ultimoMovimento = a; mexeu(); } }
  function ouvir(alvo) {
    ["pointerdown", "keydown", "touchstart", "wheel"].forEach(function (tipo) {
      alvo.addEventListener(tipo, mexeu, { passive: true, capture: true });
    });
    alvo.addEventListener("mousemove", moveu, { passive: true, capture: true });
  }
  ouvir(window);
  /* os quadros do próprio site (o emulador, os jogos da casa): as teclas lá dentro também contam */
  function ligarQuadros() {
    Array.prototype.forEach.call(document.querySelectorAll("iframe"), function (q) {
      if (!q.__lsRecompensas) {
        q.__lsRecompensas = true;
        q.addEventListener("load", function () { q.__lsRecompensasJanela = null; ligarQuadros(); });
      }
      try {
        var janela = q.contentWindow;
        if (janela && q.__lsRecompensasJanela !== janela && janela.document) {
          q.__lsRecompensasJanela = janela;
          ouvir(janela);
        }
      } catch (e) { /* quadro de outro endereço: vale o foco nele */ }
    });
  }
  function controleMexeu() {
    try {
      var lista = navigator.getGamepads ? navigator.getGamepads() : [];
      for (var i = 0; i < lista.length; i++) {
        var c = lista[i];
        if (c && c.timestamp && c.timestamp !== (controleMexeu.ultimos || {})[i]) {
          controleMexeu.ultimos = controleMexeu.ultimos || {};
          if (controleMexeu.ultimos[i] !== undefined) mexeu();
          controleMexeu.ultimos[i] = c.timestamp;
        }
      }
    } catch (e) { /* sem controle */ }
  }
  setInterval(function () { controleMexeu(); ligarQuadros(); }, 5000);
  function ativo() {
    if (document.hidden) return false;
    var parado = Date.now() - ultimaAcao;
    if (parado < PARADO) return true;
    var foco = document.activeElement;
    return Boolean(foco && foco.tagName === "IFRAME" && document.hasFocus() && parado < PARADO_NO_QUADRO);
  }
  api.ativo = ativo;

  /* ---------------------------------------------------------------- o pop-up do presente */
  var SVG_PRESENTE =
    '<svg viewBox="0 0 160 160" aria-hidden="true" focusable="false">' +
      '<defs><linearGradient id="rjCaixa" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ff5a6e"/><stop offset="1" stop-color="#c81d3a"/></linearGradient>' +
      '<linearGradient id="rjTampa" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ff7a8a"/><stop offset="1" stop-color="#e02848"/></linearGradient></defs>' +
      '<ellipse class="rj-sombra" cx="80" cy="146" rx="52" ry="7"/>' +
      '<g class="rj-caixa-corpo"><rect x="30" y="72" width="100" height="70" rx="8" fill="url(#rjCaixa)"/>' +
        '<rect x="72" y="72" width="16" height="70" fill="#ffd23f"/><rect x="30" y="72" width="100" height="10" fill="rgba(0,0,0,.18)"/></g>' +
      '<g class="rj-caixa-tampa"><rect x="22" y="52" width="116" height="24" rx="7" fill="url(#rjTampa)"/>' +
        '<rect x="72" y="52" width="16" height="24" fill="#ffd23f"/>' +
        '<path d="M80 52c-6-14-30-22-34-10-3 9 16 12 34 10Z" fill="#ffd23f"/><path d="M80 52c6-14 30-22 34-10 3 9-16 12-34 10Z" fill="#ffe27a"/>' +
        '<circle cx="80" cy="50" r="6" fill="#f5b800"/></g>' +
    "</svg>";

  var popup = null;

  function fecharPopup() {
    if (!popup) return;
    var p = popup;
    popup = null;
    p.fundo.classList.add("rj-saindo");
    document.removeEventListener("keydown", p.tecla, true);
    if (p.aoFechar) { try { p.aoFechar(); } catch (e) { /* segue fechando */ } }
    setTimeout(function () { p.fundo.remove(); }, 220);
    if (p.voltar && p.voltar.focus) { try { p.voltar.focus({ preventScroll: true }); } catch (e) { /* sem foco */ } }
    atualizarBotao();
  }

  /* A janela do meio da tela, com o foco preso nela e o Esc fechando. */
  function janela(opcoes) {
    fecharPopup();
    var fundo = el("div", "rj-fundo" + (opcoes.classeFundo ? " " + opcoes.classeFundo : ""));
    fundo.setAttribute("role", "dialog");
    fundo.setAttribute("aria-modal", "true");
    fundo.setAttribute("aria-labelledby", "rjTitulo");
    var cartao = el("div", "rj-cartao" + (opcoes.classe ? " " + opcoes.classe : ""));
    var fechar = el("button", "rj-fechar");
    fechar.type = "button";
    fechar.setAttribute("aria-label", "Fechar");
    fechar.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg>';
    fechar.addEventListener("click", fecharPopup);
    cartao.appendChild(fechar);
    if (opcoes.kicker) cartao.appendChild(el("p", "rj-kicker", opcoes.kicker));
    var titulo = el("h2", "rj-titulo", opcoes.titulo);
    titulo.id = "rjTitulo";
    cartao.appendChild(titulo);
    var sub = el("p", "rj-sub", opcoes.sub || "");
    cartao.appendChild(sub);
    fundo.appendChild(cartao);
    fundo.addEventListener("click", function (e) { if (e.target === fundo && !opcoes.travado) fecharPopup(); });
    var tecla = function (e) {
      if (e.key === "Escape") { e.preventDefault(); fecharPopup(); return; }
      if (e.key !== "Tab") return;
      var focaveis = Array.prototype.filter.call(cartao.querySelectorAll("button, a[href], video"), function (n) { return !n.disabled && n.offsetParent !== null; });
      if (!focaveis.length) return;
      var primeiro = focaveis[0], ultimo = focaveis[focaveis.length - 1];
      if (e.shiftKey && document.activeElement === primeiro) { e.preventDefault(); ultimo.focus(); }
      else if (!e.shiftKey && document.activeElement === ultimo) { e.preventDefault(); primeiro.focus(); }
    };
    document.addEventListener("keydown", tecla, true);
    document.body.appendChild(fundo);
    popup = { fundo: fundo, cartao: cartao, titulo: titulo, sub: sub, tecla: tecla, voltar: document.activeElement, tipo: opcoes.tipo, aoFechar: opcoes.aoFechar };
    return popup;
  }
  api.janela = janela;
  api.fechar = fecharPopup;
  api.aberta = function () { return popup; };

  function botoes(lista) {
    var caixa = el("div", "rj-acoes");
    lista.forEach(function (b) {
      var n = el(b.url ? "a" : "button", "rj-botao" + (b.forte ? " rj-botao--forte" : ""), b.rotulo);
      if (b.url) n.href = b.url; else { n.type = "button"; n.addEventListener("click", b.aoClicar); }
      caixa.appendChild(n);
    });
    return caixa;
  }
  api.botoes = botoes;

  /* o quadro da pontuação de agora: o número grande, bem no meio */
  function quadroDoSaldo(saldo) {
    var q = el("div", "rj-saldo");
    var rotulo = el("span", "rj-saldo-rotulo", "Sua pontuação agora");
    if (window.LSPontos && window.LSPontos.icone) rotulo.insertAdjacentHTML("afterbegin", window.LSPontos.icone("rj-saldo-ico") + " ");
    q.appendChild(rotulo);
    var n = el("strong", "rj-saldo-numero", numero(saldo));
    q.appendChild(n);
    q.appendChild(el("span", "rj-saldo-unidade", Number(saldo) === 1 ? "ponto" : "pontos"));
    return q;
  }
  api.quadroDoSaldo = quadroDoSaldo;

  function textoDoProximo(sit) {
    if (!sit) return "";
    if (sit.pronto) return "Tem mais um presente pronto para você!";
    if (sit.proximo) return "Próximo presente com " + duracao(sit.proximo.minutos) + " de jogo hoje.";
    if (sit.total) return "Você abriu os " + sit.total + " presentes de hoje. Amanhã tem mais!";
    return "";
  }

  var estado = { situacao: null, abrindo: false, dispensado: {} };

  /* O BAÚ ANIMADO (bau-presente.js e .css, seção 159): baixado só quando o
     primeiro presente aparece. Se não carregar (rede, navegador antigo), o
     presente de sempre, logo abaixo, faz o mesmo trabalho. */
  var bauCarregando = null;
  function carregarBau() {
    if (window.LSBau) return Promise.resolve(window.LSBau);
    if (!C.bau || !C.bau.js) return Promise.reject(new Error("sem baú"));
    if (bauCarregando) return bauCarregando;
    bauCarregando = new Promise(function (ok, falhou) {
      var css = document.createElement("link");
      css.rel = "stylesheet";
      css.href = C.bau.css;
      var cssPronto = new Promise(function (fim) { css.onload = fim; css.onerror = fim; });
      document.head.appendChild(css);
      var js = document.createElement("script");
      js.src = C.bau.js;
      js.async = true;
      js.onload = function () { cssPronto.then(function () { if (window.LSBau) ok(window.LSBau); else falhou(new Error("baú vazio")); }); };
      js.onerror = function () { bauCarregando = null; falhou(new Error("baú não carregou")); };
      document.head.appendChild(js);
      setTimeout(function () { falhou(new Error("baú demorou")); }, 8000);
    });
    return bauCarregando;
  }

  function mostrarPresente(pronto, total) {
    if (!pronto) return;
    if (C.bau && !mostrarPresente.semBau) {
      carregarBau().then(function (B) { B.mostrar(pronto, total); }).catch(function () {
        mostrarPresente.semBau = true;
        mostrarPresente(pronto, total);
      });
      return;
    }
    var p = janela({
      tipo: "presente",
      classe: "rj-cartao--presente",
      kicker: "Presente " + pronto.numero + " de " + total + " · tempo de jogo",
      titulo: "Você ganhou um presente!",
      sub: duracao(pronto.minutos) + " de jogo hoje. Toque na caixa para abrir.",
      travado: false
    });
    var caixa = el("button", "rj-caixa");
    caixa.type = "button";
    caixa.setAttribute("aria-label", "Abrir o presente");
    caixa.innerHTML = SVG_PRESENTE + '<span class="rj-brilho" aria-hidden="true"></span>';
    p.cartao.appendChild(caixa);
    var resultado = el("div", "rj-resultado");
    resultado.hidden = true;
    p.cartao.appendChild(resultado);
    var acoes = botoes([{ rotulo: "Abrir o presente", forte: true, aoClicar: function () { caixa.click(); } }]);
    p.cartao.appendChild(acoes);
    caixa.addEventListener("click", function () {
      if (estado.abrindo || caixa.classList.contains("rj-caixa--aberta")) return;
      if (!C.logado) { convite(pronto); return; }
      abrir(p, caixa, resultado, acoes);
    });
    setTimeout(function () { try { acoes.querySelector("button").focus({ preventScroll: true }); } catch (e) { /* ok */ } }, 60);
  }

  function abrir(p, caixa, resultado, acoes) {
    estado.abrindo = true;
    caixa.classList.add("rj-caixa--abrindo");
    acoes.querySelector("button").disabled = true;
    var animacao = new Promise(function (pronto) { setTimeout(pronto, 650); });
    Promise.all([postar(C.urls.abrir), animacao]).then(function (tudo) {
      var r = tudo[0], d = r.dados;
      estado.abrindo = false;
      if (d.situacao) estado.situacao = d.situacao;
      if (!d.ok) {
        caixa.classList.remove("rj-caixa--abrindo");
        acoes.querySelector("button").disabled = false;
        if (r.status === 403 && d.entrar) { convite(); return; }
        fecharPopup();
        avisar("alerta", "Presente", d.erro || "Não deu para abrir agora. Tente de novo em instantes.");
        return;
      }
      caixa.classList.remove("rj-caixa--abrindo");
      caixa.classList.add("rj-caixa--aberta");
      caixa.setAttribute("aria-label", "Presente aberto");
      p.titulo.textContent = "Presente aberto!";
      p.sub.textContent = "";
      p.sub.hidden = true;
      resultado.hidden = false;
      var premio = d.premio || {};
      if (premio.tipo === "cupom") {
        var cupom = el("div", "rj-premio rj-premio--cupom");
        cupom.appendChild(el("span", "rj-premio-rotulo", "Cupom de " + premio.desconto + " de desconto"));
        var codigo = el("button", "rj-cupom", premio.cupom);
        codigo.type = "button";
        codigo.title = "Copiar o código";
        codigo.addEventListener("click", function () {
          try { navigator.clipboard.writeText(premio.cupom).then(function () { avisar("sucesso", "Código copiado", "Use no carrinho do site até " + premio.validade + "."); }); } catch (e) { /* sem área de transferência */ }
        });
        cupom.appendChild(codigo);
        cupom.appendChild(el("span", "rj-premio-nota", "Vale no carrinho do site até " + premio.validade + "."));
        resultado.appendChild(cupom);
      } else {
        var linha = el("p", "rj-premio");
        linha.appendChild(el("b", "", "+" + numero(premio.pontos)));
        linha.appendChild(el("small", "", " pontos"));
        resultado.appendChild(linha);
      }
      resultado.appendChild(quadroDoSaldo(d.saldo));
      var prox = textoDoProximo(d.situacao);
      if (prox) resultado.appendChild(el("p", "rj-proximo", prox));
      acoes.remove();
      var mais = d.situacao && d.situacao.pronto;
      p.cartao.appendChild(botoes(mais
        ? [{ rotulo: "Abrir o próximo", forte: true, aoClicar: function () { mostrarPresente(d.situacao.pronto, d.situacao.total); } },
           { rotulo: "Depois", aoClicar: fecharPopup }]
        : [{ rotulo: "Continuar jogando", forte: true, aoClicar: fecharPopup }]));
      try { p.cartao.querySelector(".rj-acoes .rj-botao--forte").focus({ preventScroll: true }); } catch (e) { /* ok */ }
      document.dispatchEvent(new CustomEvent("ls-pontos", { detail: { saldo: d.saldo } }));
      atualizarBotao();
    }).catch(function () {
      estado.abrindo = false;
      caixa.classList.remove("rj-caixa--abrindo");
      acoes.querySelector("button").disabled = false;
      avisar("erro", "Sem conexão", "Não deu para abrir o presente agora. Confira a internet e toque de novo.");
    });
  }

  /* sem conta: o presente espera a conta */
  function convite(pronto) {
    var p = janela({
      tipo: "convite",
      classe: "rj-cartao--presente",
      kicker: "Presente do tempo de jogo",
      titulo: "Seu presente está esperando",
      sub: "Entre ou crie sua conta grátis para abrir o presente e guardar os pontos" +
        (pronto && pronto.pontos ? " (" + numero(pronto.pontos) + " pontos)" : "") + ". Sem conta, o prêmio não fica guardado."
    });
    var caixa = el("div", "rj-caixa rj-caixa--parada");
    caixa.innerHTML = SVG_PRESENTE;
    p.cartao.appendChild(caixa);
    p.cartao.appendChild(botoes([
      { rotulo: "Criar conta grátis", forte: true, url: C.urls.criar },
      { rotulo: "Já tenho conta", url: C.urls.entrar }
    ]));
  }
  api.convite = convite;

  /* ---------------------------------------------------------------- o botão do canto */
  var botao = null;
  function atualizarBotao() {
    var sit = estado.situacao;
    var pronto = sit && sit.pronto;
    if (!pronto || (popup && popup.tipo === "presente")) {
      if (botao) botao.hidden = true;
      return;
    }
    if (!botao) {
      botao = el("button", "rj-flutuante");
      botao.type = "button";
      botao.innerHTML = SVG_PRESENTE + '<span class="rj-flutuante-texto">Presente!</span>';
      botao.addEventListener("click", function () {
        var s = estado.situacao;
        if (s && s.pronto) mostrarPresente(s.pronto, s.total);
      });
      document.body.appendChild(botao);
    }
    botao.setAttribute("aria-label", "Abrir o presente do tempo de jogo");
    botao.hidden = false;
  }

  function chegou(sit) {
    estado.situacao = sit;
    api.situacao = sit;
    document.dispatchEvent(new CustomEvent("ls-presentes", { detail: sit }));
    if (!sit || !sit.pronto) { atualizarBotao(); return; }
    var chave = hojeAqui() + ":" + sit.pronto.numero;
    // a primeira vez que este presente fica pronto nesta aba: o pop-up; depois, o botão do canto
    if (!estado.dispensado[chave] && !popup) {
      estado.dispensado[chave] = true;
      mostrarPresente(sit.pronto, sit.total);
    } else {
      atualizarBotao();
    }
  }

  /* ---------------------------------------------------------------- com conta: o pulso */
  var relogio = 0;
  function agendar(ms) {
    clearTimeout(relogio);
    relogio = setTimeout(pulsar, ms == null ? INTERVALO : ms);
  }
  var ultimoPulso = 0;
  function pulsar() {
    if (!ativo()) { agendar(); return; }
    // o servidor ignora pulso em cima de pulso (menos de 20 s): nem manda
    if (Date.now() - ultimoPulso < 25000) { agendar(25000 - (Date.now() - ultimoPulso)); return; }
    ultimoPulso = Date.now();
    postar(C.urls.tempo, C.jogo ? { jogo: C.jogo } : {}).then(function (r) {
      var d = r.dados;
      if (d.intervalo) INTERVALO = Math.max(30, Math.min(300, Number(d.intervalo) || 60)) * 1000;
      if (r.status === 200 && d.ok) chegou(d);
      agendar(r.status === 403 ? 10 * 60 * 1000 : null);
    }).catch(function () { agendar(); });
  }

  /* ---------------------------------------------------------------- sem conta: o tempo no aparelho */
  var CHAVE_LOCAL = "ls-presentes-visitante";
  var marcos = (C.presentes && C.presentes.marcos) || [];
  function contarAqui() {
    var guardado = ler(CHAVE_LOCAL) || {};
    if (guardado.dia !== hojeAqui()) guardado = { dia: hojeAqui(), segundos: 0 };
    if (ativo()) guardado.segundos = (guardado.segundos || 0) + 15;
    guardar(CHAVE_LOCAL, guardado);
    var feitos = 0;
    var pronto = null, proximo = null;
    for (var i = 0; i < marcos.length; i++) {
      if (guardado.segundos >= marcos[i].minutos * 60) { feitos = i + 1; pronto = { numero: i + 1, minutos: marcos[i].minutos, pontos: marcos[i].pontos }; }
      else { proximo = { numero: i + 1, minutos: marcos[i].minutos, pontos: marcos[i].pontos, faltam: marcos[i].minutos * 60 - guardado.segundos }; break; }
    }
    var visto = guardado.visto || 0;
    var sit = { ligado: true, segundos: guardado.segundos, abertos: 0, total: marcos.length, pronto: null, proximo: proximo, marcos: marcos.map(function (m) { return m.minutos; }), visitante: true };
    // o visitante vê cada presente uma vez (o convite); depois, o botão do canto leva ao convite
    if (pronto && feitos > visto) {
      guardado.visto = feitos;
      guardar(CHAVE_LOCAL, guardado);
      estado.situacao = sit;
      document.dispatchEvent(new CustomEvent("ls-presentes", { detail: sit }));
      if (!popup) mostrarPresente(pronto, marcos.length);
      return;
    }
    estado.situacao = sit;
    api.situacao = sit;
    document.dispatchEvent(new CustomEvent("ls-presentes", { detail: sit }));
  }

  /* a faixa "Ganhe pontos" do portal: aparece quando algo está ligado e diz quando vem o próximo presente */
  Array.prototype.forEach.call(document.querySelectorAll("[data-rj-faixa]"), function (f) { f.hidden = false; });
  function textoDaFaixa(sit) {
    if (!marcos.length) return C.anuncio ? "Assista a um anúncio curto e ganhe " + numero(C.anuncio.pontos) + " pontos." : "";
    if (!sit) return "Presentes com " + marcos.map(function (m) { return duracao(m.minutos); }).join(", ") + " de jogo por dia.";
    if (sit.pronto) return "Seu presente está pronto! Toque no presente para abrir.";
    if (sit.proximo) {
      var faltam = Math.max(1, Math.ceil(sit.proximo.faltam / 60));
      return "Próximo presente em " + duracao(faltam) + " de jogo" + (sit.visitante ? " (entre para guardar o prêmio)." : ".");
    }
    if (sit.total) return "Você abriu os presentes de hoje. Amanhã tem mais!";
    return "";
  }
  function pintarFaixa(sit) {
    var texto = textoDaFaixa(sit);
    Array.prototype.forEach.call(document.querySelectorAll("[data-rj-presente-texto]"), function (n) { if (texto) n.textContent = texto; });
  }
  document.addEventListener("ls-presentes", function (e) { pintarFaixa(e.detail); });
  pintarFaixa(null);

  /* pulsar logo (a ficha acabou de ser usada: o primeiro pulso segura os pontos, seção 161) */
  api.pulsarJa = function () { if (C.logado) agendar(Math.max(1500, 25000 - (Date.now() - ultimoPulso))); };
  if (marcos.length || C.ficha) {
    if (C.logado) {
      agendar(2500);
      document.addEventListener("visibilitychange", function () { if (!document.hidden) { mexeu(); agendar(1500); } });
    } else if (marcos.length) {
      setInterval(contarAqui, 15000);
      contarAqui();
    }
  }
  api.config = C;
  api.mostrarPresente = mostrarPresente;
  api.convite = convite;
  api.textoDoProximo = textoDoProximo;
  api.atualizarBotao = atualizarBotao;
  /* o baú avisa a situação nova depois de abrir (o botão do canto e a faixa acompanham) */
  api.situacaoNova = function (sit) {
    if (!sit) return;
    estado.situacao = sit;
    api.situacao = sit;
    document.dispatchEvent(new CustomEvent("ls-presentes", { detail: sit }));
    atualizarBotao();
  };
  document.dispatchEvent(new CustomEvent("ls-recompensas-pronto"));
})();
