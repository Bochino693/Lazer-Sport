/* ======================================================================
   O SALDO DE PONTOS NO SITE INTEIRO (LEIA-ME-V10, seção 160).

   Só vem para quem está logado (base.html). O número NUNCA está no HTML:
   a página pode sair do cache e o saldo é de cada pessoa. Daqui sai um
   pedido leve, sem cache, a /conta/pontos/saldo/ (só a sessão de quem está
   logado responde), e o número vai para todo [data-ls-saldo] da página: o
   selo do topo, o do portal de jogos, o atalho do Menu do celular, a linha
   do menu da conta (e os relógios dos jogos, que perguntam a LSPontos).

   Ganhou ou gastou (o presente, o anúncio, a ficha): quem ganhou manda o
   evento "ls-pontos" ({saldo, ganhou}) e o número conta até o novo, com um
   brilho leve -- em todas as abas abertas (BroadcastChannel). Com "reduzir
   movimento", troca direto.

   LSPontos.icone(classe) devolve o ícone dos pontos (o mesmo desenho de
   partials/icone_pontos.html; há teste que confere).
   ====================================================================== */
(function () {
  "use strict";
  var script = document.currentScript;
  var URL_SALDO = (script && script.getAttribute("data-url")) || "/conta/pontos/saldo/";
  var GLIFO = "M366.0 42.7A240 240 0 0 1 469.3 146.0L445.2 156.0A214 214 0 0 1 460.5 192.9L484.6 183.0A240 240 0 0 1 484.6 329.0L460.5 319.1A214 214 0 0 1 445.2 356.0L469.3 366.0A240 240 0 0 1 366.0 469.3L356.0 445.2A214 214 0 0 1 319.1 460.5L329.0 484.6A240 240 0 0 1 183.0 484.6L192.9 460.5A214 214 0 0 1 156.0 445.2L146.0 469.3A240 240 0 0 1 42.7 366.0L66.8 356.0A214 214 0 0 1 51.5 319.1L27.4 329.0A240 240 0 0 1 27.4 183.0L51.5 192.9A214 214 0 0 1 66.8 156.0L42.7 146.0A240 240 0 0 1 146.0 42.7L156.0 66.8A214 214 0 0 1 192.9 51.5L183.0 27.4A240 240 0 0 1 329.0 27.4L319.1 51.5A214 214 0 0 1 356.0 66.8L366.0 42.7ZM56 256a200 200 0 1 0 400 0a200 200 0 1 0-400 0ZM78 256a178 178 0 1 0 356 0a178 178 0 1 0-356 0ZM256 132c12 74 50 112 124 124-74 12-112 50-124 124-12-74-50-112-124-124 74-12 112-50 124-124Z";
  var REDUZIDO = !!(window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches);

  function icone(classe) {
    return '<svg class="ls-ico-pontos' + (classe ? " " + classe : "") + '" viewBox="0 0 512 512" width="1em" height="1em" aria-hidden="true" focusable="false">' +
      '<path fill="currentColor" fill-rule="evenodd" d="' + GLIFO + '"/></svg>';
  }
  function inteiro(n) { return Number(n || 0).toLocaleString("pt-BR"); }
  /* o selo pequeno: 9.999 cabe; daí para cima, "12 mil" */
  function curto(n) {
    n = Number(n || 0);
    if (Math.abs(n) < 10000) return inteiro(n);
    if (Math.abs(n) < 1000000) return (Math.floor(n / 100) / 10).toLocaleString("pt-BR", { maximumFractionDigits: n >= 100000 ? 0 : 1 }) + " mil";
    return (Math.floor(n / 100000) / 10).toLocaleString("pt-BR", { maximumFractionDigits: 1 }) + " mi";
  }

  var api = window.LSPontos = window.LSPontos || {};
  api.icone = icone;
  api.saldo = null;
  api.estado = "carregando";

  function pintar(valor) {
    Array.prototype.forEach.call(document.querySelectorAll("[data-ls-saldo]"), function (n) {
      n.textContent = n.hasAttribute("data-curto") ? curto(valor) : inteiro(valor);
    });
  }
  function rotular() {
    Array.prototype.forEach.call(document.querySelectorAll("[data-ls-saldo-selo]"), function (selo) {
      selo.classList.remove("is-carregando", "is-erro");
      if (api.estado === "erro") selo.classList.add("is-erro");
      selo.hidden = api.estado === "sem-conta";
      if (selo.hasAttribute("aria-label")) {
        selo.setAttribute("aria-label", api.estado === "pronto" ? "Meus pontos: " + inteiro(api.saldo) + (api.saldo === 1 ? " ponto" : " pontos") : "Meus pontos");
      }
    });
  }

  var animando = 0;
  function mudar(novo, opcoes) {
    novo = Number(novo);
    if (!isFinite(novo)) return;
    var velho = api.saldo;
    api.saldo = novo;
    api.estado = "pronto";
    rotular();
    document.dispatchEvent(new CustomEvent("ls-saldo", { detail: { saldo: novo, antes: velho } }));
    if (velho == null || REDUZIDO || velho === novo || (opcoes && opcoes.direto)) { cancelAnimationFrame(animando); pintar(novo); return; }
    if (novo > velho) brilhar();
    var t0 = performance.now(), ms = Math.min(1200, 400 + Math.abs(novo - velho) * 8);
    cancelAnimationFrame(animando);
    (function passo(t) {
      var k = Math.min(1, (t - t0) / ms), e = 1 - Math.pow(1 - k, 3);
      pintar(Math.round(velho + (novo - velho) * e));
      if (k < 1) animando = requestAnimationFrame(passo);
    })(t0);
  }
  function brilhar() {
    Array.prototype.forEach.call(document.querySelectorAll("[data-ls-saldo-selo]"), function (selo) {
      selo.classList.remove("is-ganhou");
      void selo.offsetWidth;
      selo.classList.add("is-ganhou");
      setTimeout(function () { selo.classList.remove("is-ganhou"); }, 1500);
    });
  }
  api.mudar = mudar;

  var ultimo = 0, pedindo = null;
  function buscar() {
    if (pedindo) return pedindo;
    ultimo = Date.now();
    pedindo = fetch(URL_SALDO, { credentials: "same-origin", cache: "no-store", headers: { "X-Requested-With": "XMLHttpRequest" } })
      .then(function (r) { return r.ok ? r.json() : Promise.reject(r.status); })
      .then(function (d) {
        if (!d || !d.logado) { api.estado = "sem-conta"; rotular(); return; }
        mudar(d.saldo, { direto: api.saldo == null });
      })
      .catch(function () {
        if (api.saldo == null) { api.estado = "erro"; rotular(); pintar(0); Array.prototype.forEach.call(document.querySelectorAll("[data-ls-saldo]"), function (n) { n.textContent = "–"; }); }
      })
      .then(function () { pedindo = null; });
    return pedindo;
  }
  api.atualizar = buscar;

  /* quem ganhou avisa: o presente, o anúncio, a ficha (e a outra aba) */
  var canal = null;
  try { canal = new BroadcastChannel("ls-pontos"); } catch (e) { /* navegador antigo */ }
  document.addEventListener("ls-pontos", function (e) {
    var d = e.detail || {};
    if (d.saldo == null) { buscar(); return; }
    mudar(d.saldo);
    if (canal && !d.deOutraAba) { try { canal.postMessage({ saldo: d.saldo }); } catch (er) { /* ok */ } }
  });
  if (canal) canal.onmessage = function (m) { if (m.data && m.data.saldo != null) mudar(m.data.saldo); };
  document.addEventListener("visibilitychange", function () { if (!document.hidden && Date.now() - ultimo > 60000) buscar(); });
  window.addEventListener("pageshow", function (e) { if (e.persisted) buscar(); });

  /* a página "Meus pontos" já traz o número (ela não sai do cache): não pede de novo */
  var inicial = document.querySelector("[data-ls-saldo-inicial]");
  if (inicial) mudar(Number(inicial.getAttribute("data-ls-saldo-inicial")), { direto: true });
  else buscar();
})();
