/* ======================================================================
   O RELÓGIO DA RECOMPENSA E AS FICHAS DOS JOGOS (LEIA-ME-V10, seção 161).

   O RELÓGIO ([data-rj-relogio]: na faixa do portal e acima do jogo, nunca
   por cima dele nem dos controles): o saldo, "Próximo presente em 12:30" com
   o anel de progresso e "2 de 3 presentes hoje" / "completos — volta amanhã".
   O número é o do SERVIDOR (o mesmo tempo dos pulsos, seção 153.1): entre
   um pulso e outro ele anda na tela, e o pulso seguinte corrige. Aba
   escondida ou pessoa parada: "pausado" (o servidor também não conta).
   Sem conta: "Entre para juntar tempo e ganhar presentes". Tocar abre a
   folha com os marcos do dia, o que cada um dá, os anúncios e a ficha.

   AS FICHAS (core/fichas.py): no jogo que custa pontos, o Jogar pergunta
   antes -- sem conta, o convite; com saldo, "Usar 30 pontos para jogar 15
   minutos? Saldo depois: 70"; sem saldo, "Faltam 20 pontos" e os jeitos de
   ganhar. Durante o jogo o relógio mostra o tempo da ficha; a 2 minutos do
   fim, "Usar outra ficha?"; acabou, o jogo para atrás da folha "Ficha
   acabou". O servidor é quem manda: o tempo da ficha é o dos pulsos, e os
   arquivos do jogo só saem com o passe.
   ====================================================================== */
(function () {
  "use strict";
  var R = window.LSRecompensas;
  if (!R || !R.config) return;
  var C = R.config, U = R.util, el = U.el, numero = U.numero;
  var REDUZIDO = !!(window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches);
  var marcos = (C.presentes && C.presentes.marcos) || [];
  var FICHA = C.ficha;

  function icone(classe) { return window.LSPontos && window.LSPontos.icone ? window.LSPontos.icone(classe) : ""; }
  function relogio(s) {
    s = Math.max(0, Math.round(s));
    var h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), ss = s % 60;
    var dois = function (n) { return (n < 10 ? "0" : "") + n; };
    return h ? h + ":" + dois(m) + ":" + dois(ss) : dois(m) + ":" + dois(ss);
  }

  var E = { sit: null, passe: null, src: null, saldo: null, avisado: false, fim: false, pedido: null };

  /* ---------------------------------------------------------------- o relógio na tela */
  /* sem presentes e sem ficha neste jogo, não há relógio a mostrar */
  var lugares = (marcos.length || FICHA) ? Array.prototype.slice.call(document.querySelectorAll("[data-rj-relogio]")) : [];
  var widgets = lugares.map(function (lugar) {
    var b = el("button", "rj-relogio");
    b.type = "button";
    b.innerHTML =
      '<span class="rj-relogio-anel" aria-hidden="true"><svg viewBox="0 0 44 44"><circle class="rj-anel-fundo" cx="22" cy="22" r="19"/>' +
      '<circle class="rj-anel-valor" cx="22" cy="22" r="19" pathLength="100" stroke-dasharray="0 100"/></svg><span class="rj-relogio-ico"></span></span>' +
      '<span class="rj-relogio-texto"><b class="rj-relogio-linha1"></b><small class="rj-relogio-linha2"></small></span>' +
      '<span class="rj-relogio-saldo" hidden></span><span class="rj-relogio-mais" hidden></span>';
    b.querySelector(".rj-relogio-ico").innerHTML = '<svg viewBox="0 0 512 512" aria-hidden="true"><path fill="currentColor" d="M56 232v-56c0-66 90-112 200-112s200 46 200 112v56Zm24 40h352v136c0 26-20 44-44 44H124c-24 0-44-18-44-44Z"/></svg>';
    b.addEventListener("click", abrirFolha);
    lugar.appendChild(b);
    lugar.hidden = false;
    var faixa = lugar.closest(".rj-faixa");
    if (faixa) faixa.classList.add("rj-faixa--relogio");
    return {
      botao: b, anel: b.querySelector(".rj-anel-valor"), l1: b.querySelector(".rj-relogio-linha1"), l2: b.querySelector(".rj-relogio-linha2"),
      saldo: b.querySelector(".rj-relogio-saldo"), mais: b.querySelector(".rj-relogio-mais")
    };
  });
  var falaRelogio = el("p", "rj-so-leitor");
  falaRelogio.setAttribute("aria-live", "polite");
  document.body.appendChild(falaRelogio);

  function marcoInfo() {
    var s = E.sit;
    if (!s || !marcos.length) return null;
    var abertos = s.abertos || 0, total = s.total || marcos.length;
    if (s.pronto) return { pct: 100, l1: "Presente pronto! Toque para abrir", abertos: abertos, total: total, pronto: true };
    if (s.proximo) {
      var i = s.proximo.numero - 1, antes = i > 0 ? marcos[i - 1].minutos * 60 : 0, alvo = marcos[i].minutos * 60;
      var pct = Math.max(0, Math.min(100, (alvo - s.proximo.faltam - antes) * 100 / Math.max(1, alvo - antes)));
      return { pct: pct, l1: "Próximo presente em " + relogio(s.proximo.faltam), abertos: abertos, total: total };
    }
    return { pct: 100, l1: "Presentes completos", abertos: total, total: total, completo: true };
  }

  function pintar() {
    var parado = !R.ativo();
    var info = marcoInfo();
    var p = E.passe && E.passe.estado === "ativo" ? E.passe : null;
    widgets.forEach(function (w) {
      var l1 = "", l2 = "", pct = 0, classe = "";
      if (!C.logado) {
        l1 = marcos.length ? "Entre para juntar tempo" : "Entre para jogar com fichas";
        l2 = marcos.length ? "e ganhar presentes jogando" : "e ganhar pontos";
        classe = "rj-relogio--visitante";
      } else if (p) {
        pct = p.limite ? p.restante * 100 / p.limite : 0;
        l1 = "Ficha: " + relogio(p.restante);
        l2 = parado ? "pausado — a ficha não gasta" : (info && !info.completo ? info.l1 : "tempo de jogo da ficha");
        classe = "rj-relogio--ficha" + (p.restante <= (p.aviso || 120) ? " rj-relogio--fim" : "");
      } else if (info) {
        pct = info.pct;
        l1 = info.l1;
        l2 = parado && !info.completo && !info.pronto ? "pausado" : (info.completo ? "completos — volta amanhã" : info.abertos + " de " + info.total + " presentes hoje");
        classe = info.pronto ? "rj-relogio--pronto" : "";
      } else if (FICHA) {
        l1 = "Ficha: " + FICHA.custo + " pontos";
        l2 = FICHA.minutos + " min de jogo por ficha";
      } else {
        /* antes do primeiro pulso: os marcos do dia (o número chega no pulso) */
        l1 = "Ganhe presentes jogando";
        l2 = marcos.map(function (m) { return U.duracao(m.minutos); }).join(" · ") + " de jogo";
      }
      w.botao.className = "rj-relogio " + classe + (parado ? " rj-relogio--parado" : "");
      w.l1.textContent = l1;
      w.l2.textContent = l2;
      w.anel.setAttribute("stroke-dasharray", Math.round(pct) + " 100");
      w.botao.setAttribute("aria-label", l1 + ". " + l2 + ". Toque para ver os presentes de hoje.");
      var saldo = window.LSPontos && window.LSPontos.saldo;
      if (C.logado && saldo != null) { w.saldo.hidden = false; w.saldo.innerHTML = icone() + " " + numero(saldo); } else w.saldo.hidden = true;
      var pedeMais = p && p.restante <= (p.aviso || 120) && p.restante > 0;
      w.mais.hidden = !pedeMais;
      if (pedeMais && !w.mais.firstChild) {
        var m = el("span", "rj-relogio-mais-botao", "Usar outra ficha");
        w.mais.appendChild(m);
      }
    });
  }

  /* entre os pulsos, o relógio anda sozinho (só com a pessoa jogando); o pulso corrige */
  setInterval(function () {
    if (!R.ativo()) { pintar(); return; }
    var s = E.sit;
    if (s && s.proximo && C.logado) {
      s.proximo.faltam = Math.max(0, s.proximo.faltam - 1);
      s.segundos = (s.segundos || 0) + 1;
    }
    var p = E.passe;
    if (p && p.estado === "ativo") {
      p.restante = Math.max(0, p.restante - 1);
      if (p.restante <= (p.aviso || 120) && !E.avisado && p.restante > 0) {
        E.avisado = true;
        falaRelogio.textContent = "Faltam 2 minutos da sua ficha. Use outra ficha para continuar.";
      }
      if (p.restante <= 0) acabou();
    }
    pintar();
  }, 1000);

  document.addEventListener("ls-presentes", function (e) {
    var d = e.detail || {};
    E.sit = d;
    if (d.ficha !== undefined && FICHA) {
      E.passe = d.ficha;
      if (d.ficha && d.ficha.estado === "acabou") acabou();
    }
    pintar();
  });
  document.addEventListener("ls-saldo", function (e) { E.saldo = e.detail.saldo; pintar(); });
  document.addEventListener("visibilitychange", pintar);

  /* ---------------------------------------------------------------- a folha dos presentes */
  function abrirFolha() {
    if (E.passe && E.passe.estado === "ativo" && E.passe.restante <= (E.passe.aviso || 120)) { pedirFicha(true); return; }
    var s = E.sit || {};
    var p = R.janela({
      tipo: "folha", classe: "rj-cartao--folha", classeFundo: "rj-fundo--folha",
      kicker: "Tempo de jogo de hoje",
      titulo: C.logado ? "Seus presentes de hoje" : "Presentes pelo tempo de jogo",
      sub: C.logado ? (s.segundos != null ? U.duracao(Math.floor((s.segundos || 0) / 60)) + " de jogo hoje" : "") : "Com a conta, o tempo de jogo vira presentes de pontos."
    });
    if (marcos.length) {
      var lista = el("ol", "rj-marcos");
      marcos.forEach(function (m, i) {
        var estado = !C.logado ? "depois" : (i < (s.abertos || 0) ? "aberto" : (s.pronto && s.pronto.numero === i + 1 ? "pronto" : (s.proximo && s.proximo.numero === i + 1 ? "proximo" : "depois")));
        var li = el("li", "rj-marco rj-marco--" + estado);
        li.appendChild(el("span", "rj-marco-bola", estado === "aberto" ? "✓" : String(i + 1)));
        var t = el("span", "rj-marco-texto");
        t.appendChild(el("b", "", U.duracao(m.minutos) + " de jogo"));
        t.appendChild(el("small", "", estado === "aberto" ? "Aberto" : estado === "pronto" ? "Pronto para abrir" : estado === "proximo" && s.proximo ? "Faltam " + relogio(s.proximo.faltam) : (i + 1) + "º presente do dia"));
        li.appendChild(t);
        var pts = el("span", "rj-marco-pontos");
        pts.innerHTML = icone() + " " + (m.cupom ? "cupom" : numero(m.pontos));
        li.appendChild(pts);
        lista.appendChild(li);
      });
      p.cartao.appendChild(lista);
    }
    if (FICHA) {
      var f = el("p", "rj-folha-ficha");
      var ativo = E.passe && E.passe.estado === "ativo";
      f.innerHTML = icone() + " ";
      f.appendChild(document.createTextNode(ativo ? "Sua ficha: " + relogio(E.passe.restante) + " de jogo" : "Este jogo usa ficha: " + FICHA.custo + " pontos para " + FICHA.minutos + " minutos de jogo"));
      p.cartao.appendChild(f);
    }
    var acoes = [];
    if (C.anuncio && R.assistir) acoes.push({ rotulo: "Assistir e ganhar " + numero(C.anuncio.pontos) + " pontos", forte: true, aoClicar: function () { R.fechar(); R.assistir(); } });
    if (s.pronto && C.logado) acoes.unshift({ rotulo: "Abrir o presente", forte: true, aoClicar: function () { R.mostrarPresente(s.pronto, s.total); } });
    if (!C.logado) {
      acoes = [{ rotulo: "Criar conta grátis", forte: true, url: C.urls.criar }, { rotulo: "Já tenho conta", url: C.urls.entrar }];
    } else {
      acoes.push({ rotulo: "Meus pontos", url: C.urls.pontos });
    }
    p.cartao.appendChild(R.botoes(acoes));
    if (C.anuncio && C.logado) p.cartao.appendChild(el("p", "rj-folha-nota", "Anúncios: " + numero(C.anuncio.pontos) + " pontos cada, vistos até o fim."));
  }

  /* ---------------------------------------------------------------- as fichas */
  if (!FICHA) { pintar(); return; }
  var palco = document.querySelector("[data-jogo]") || document.querySelector("[data-console-quadro]");

  function carregar() {
    return fetch(FICHA.url, { credentials: "same-origin", cache: "no-store" }).then(function (r) { return r.json(); }).then(function (d) {
      E.passe = d.passe || null;
      E.src = d.src || null;
      if (d.saldo != null) E.saldo = d.saldo;
      if (d.saldo != null && window.LSPontos && window.LSPontos.mudar && window.LSPontos.saldo !== d.saldo) window.LSPontos.mudar(d.saldo, { direto: true });
      if (E.src && palco && palco.dataset) palco.dataset.jogoSrc = E.src;
      pintar();
      return d;
    }).catch(function () { return {}; });
  }
  var pronto = C.logado ? carregar() : Promise.resolve({});

  function folhaFicha(titulo, texto, acoes, extra) {
    var p = R.janela({ tipo: "ficha", classe: "rj-cartao--folha rj-cartao--ficha", classeFundo: "rj-fundo--folha", kicker: "Jogo por ficha", titulo: titulo, sub: texto });
    var selo = el("div", "rj-ficha-selo");
    selo.innerHTML = icone("rj-ficha-ico") + '<b>' + numero(FICHA.custo) + '</b><small>pontos · ' + FICHA.minutos + ' min</small>';
    p.cartao.insertBefore(selo, p.titulo);
    if (extra) p.cartao.appendChild(extra);
    p.cartao.appendChild(R.botoes(acoes));
    return p;
  }

  /* "Usar N pontos?" -> o servidor cobra (carteira travada) e devolve o passe */
  function pedirFicha(mais) {
    if (E.pedido) return E.pedido;
    E.pedido = new Promise(function (ok, nao) {
      if (!C.logado) {
        folhaFicha("Entre para jogar", "Este jogo usa ficha de pontos. Com a conta, você junta pontos jogando os jogos grátis, abrindo presentes e vendo anúncios.",
          [{ rotulo: "Criar conta grátis", forte: true, url: C.urls.criar }, { rotulo: "Já tenho conta", url: C.urls.entrar }]);
        nao(new Error("sem conta"));
        return;
      }
      pronto.then(function () {
        var saldo = window.LSPontos && window.LSPontos.saldo != null ? window.LSPontos.saldo : (E.saldo || 0);
        if (saldo < FICHA.custo) { semSaldo(FICHA.custo - saldo, null); nao(new Error("saldo")); return; }
        var p = folhaFicha(mais ? "Usar outra ficha?" : "Usar " + numero(FICHA.custo) + " pontos para jogar " + FICHA.minutos + " minutos?",
          "Saldo depois: " + numero(saldo - FICHA.custo) + " pontos. O tempo só conta enquanto você joga, com a página à vista. Se o jogo não abrir em 2 minutos, os pontos voltam sozinhos.",
          [{ rotulo: "Usar ficha", forte: true, aoClicar: usar }, { rotulo: "Agora não", aoClicar: function () { R.fechar(); } }]);
        p.aoFechar = function () { if (!usando) nao(new Error("desistiu")); };
        var usando = false;
        function usar() {
          usando = true;
          var b = p.cartao.querySelector(".rj-botao--forte");
          if (b) { b.disabled = true; b.textContent = "Usando a ficha…"; }
          U.postar(FICHA.url, { mais: !!mais }).then(function (r) {
            var d = r.dados || {};
            if (r.status === 402) { R.fechar(); semSaldo(d.faltam || FICHA.custo, d.jeitos); nao(new Error("saldo")); return; }
            if (!d.ok) { R.fechar(); U.avisar("alerta", "Ficha", d.erro || "Não deu para usar a ficha agora."); nao(new Error("erro")); return; }
            E.passe = d.passe; E.src = d.src || E.src; E.avisado = false;
            if (E.src && palco && palco.dataset) palco.dataset.jogoSrc = E.src;
            document.dispatchEvent(new CustomEvent("ls-pontos", { detail: { saldo: d.saldo, ganhou: d.cobrou ? -FICHA.custo : 0, origem: "ficha" } }));
            if (R.pulsarJa) R.pulsarJa();
            R.fechar();
            U.avisar("sucesso", d.cobrou ? "Ficha usada" : "Sua ficha já está valendo", relogio(d.passe.restante) + " de jogo. Bom jogo!");
            retomar();
            pintar();
            ok(d);
          }).catch(function () { R.fechar(); U.avisar("erro", "Sem conexão", "Não deu para usar a ficha. Confira a internet."); nao(new Error("rede")); });
        }
      });
    }).then(function (d) { E.pedido = null; return d; }, function (e) { E.pedido = null; throw e; });
    return E.pedido;
  }
  function semSaldo(faltam, jeitos) {
    var lista = el("ul", "rj-jeitos");
    (jeitos || [{ texto: "Presentes pelo tempo de jogo nos jogos grátis" }, { texto: "Anúncios vistos até o fim" }]).forEach(function (j) { lista.appendChild(el("li", "", j.texto)); });
    var acoes = [];
    if (C.anuncio && R.assistir) acoes.push({ rotulo: "Assistir e ganhar " + numero(C.anuncio.pontos) + " pontos", forte: true, aoClicar: function () { R.fechar(); R.assistir(); } });
    acoes.push({ rotulo: "Jogos grátis", url: "/jogos/" });
    acoes.push({ rotulo: "Meus pontos", url: C.urls.pontos });
    folhaFicha("Faltam " + numero(faltam) + " ponto" + (faltam === 1 ? "" : "s"), "Junte pontos e volte para jogar. Jeitos de ganhar:", acoes, lista);
  }

  /* o Jogar do jogo por ficha pergunta antes (o jogo cadastrado e o console da casa) */
  var liberado = false;
  document.addEventListener("click", function (e) {
    var b = e.target.closest && e.target.closest("[data-jogo-jogar], [data-console-acao='jogar']");
    if (!b || liberado) return;
    if (E.passe && E.passe.estado === "ativo" && E.passe.restante > 0) return;
    e.preventDefault();
    e.stopImmediatePropagation();
    pedirFicha(false).then(function () { liberado = true; b.click(); liberado = false; }).catch(function () { /* a folha já disse */ });
  }, true);

  /* acabou: o jogo para atrás da folha */
  var cobertura = null;
  function acabou() {
    if (E.fim) return;
    E.fim = true;
    if (E.passe) E.passe.estado = "acabou";
    if (!palco) return;
    if (document.fullscreenElement && document.exitFullscreen) document.exitFullscreen().catch(function () {});
    var quadro = palco.querySelector("iframe, canvas");
    if (quadro) { quadro.setAttribute("inert", ""); quadro.style.visibility = "hidden"; }
    cobertura = el("div", "rj-ficha-fim");
    cobertura.setAttribute("role", "dialog");
    cobertura.setAttribute("aria-modal", "true");
    cobertura.innerHTML = '<div class="rj-ficha-fim-cartao"><span class="rj-ficha-fim-ico">' + icone() + '</span><h2>Ficha acabou</h2><p>Use outra ficha para continuar de onde parou.</p></div>';
    var cartao = cobertura.firstChild;
    cartao.appendChild(R.botoes([
      { rotulo: "Usar outra ficha · " + numero(FICHA.custo) + " pontos", forte: true, aoClicar: function () { pedirFicha(true).catch(function () {}); } },
      { rotulo: "Sair do jogo", url: "/jogos/" }
    ]));
    palco.appendChild(cobertura);
    try { palco.scrollIntoView({ block: "center", behavior: REDUZIDO ? "auto" : "smooth" }); } catch (er) { /* ok */ }
    falaRelogio.textContent = "A ficha acabou. O jogo está pausado.";
    try { cartao.querySelector(".rj-botao--forte").focus({ preventScroll: true }); } catch (er) { /* ok */ }
  }
  function retomar() {
    E.fim = false;
    if (cobertura) { cobertura.remove(); cobertura = null; }
    var quadro = palco && palco.querySelector("iframe, canvas");
    if (quadro) { quadro.removeAttribute("inert"); quadro.style.visibility = ""; try { quadro.focus(); } catch (e) { /* ok */ } }
  }
  if (REDUZIDO) document.documentElement.classList.add("rj-reduzido");
  pintar();
  window.LSFichas = { pedir: pedirFicha, estado: E, acabou: acabou };
})();
