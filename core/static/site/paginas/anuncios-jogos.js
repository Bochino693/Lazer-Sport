/* ======================================================================
   ANÚNCIOS COM RECOMPENSA (core/anuncios_jogos.py, LEIA-ME-V10 seção 153).

   Só quando a pessoa ESCOLHE: os botões [data-rj-anuncio] (a faixa do
   portal, o fim da partida dos jogos da casa, a página do jogo) ficam à
   vista quando há anúncio, com "Assistir e ganhar N pontos". Nada para o
   jogo sem ela pedir.

   O CAMINHO:
     1. Google ligado (seção 153.3): o anúncio premiado do Google (adBreak,
        type "reward"). Sem anúncio do Google agora, ou desligado: 2.
     2. O vídeo de um parceiro, cadastrado no painel: POST comecar devolve o
        vídeo e um token; o vídeo toca na janela do meio, sem avançar; no
        fim, POST terminar com o token. O SERVIDOR confere que o tempo
        mínimo passou desde o começo e paga uma vez só (o token não vale
        de novo).
     3. Sem nada: "Sem anúncio agora".

   Quem não entrou assiste e, no fim, é convidado a entrar ou criar conta.
   Usa a janela, os botões e o quadro do saldo do recompensas-jogos.js.
   ====================================================================== */
(function () {
  "use strict";
  var R = window.LSRecompensas;
  if (!R || !R.config || !(R.config.anuncio || R.config.google)) return;
  var C = R.config, U = R.util, el = U.el, numero = U.numero;
  var ocupado = false;

  /* ---------------------------------------------------------------- o Google (seção 153.3)
     O caminho oficial dos anúncios em jogos na web: AdSense "H5 Games Ads",
     Ad Placement API (adBreak com type "reward"). O script só é carregado
     com o Google ligado no painel, na área de jogos, DEPOIS de a página
     abrir (não atrasa o jogo). Marcado para crianças quando o painel manda
     (data-tag-for-child-directed-treatment="1"). Sem anúncio do Google na
     hora (o Google diz no adBreakDone, ou o script nem chegou), o caminho
     segue para o vídeo do parceiro. Os pontos só no adViewed. */
  var G = C.google;
  if (G && G.cliente) {
    var carregou = false, falhou = false;
    window.adsbygoogle = window.adsbygoogle || [];
    var adBreak = window.adBreak = window.adBreak || function (o) { window.adsbygoogle.push(o); };
    var adConfig = window.adConfig = window.adConfig || function (o) { window.adsbygoogle.push(o); };
    var carregar = function () {
      var s = document.createElement("script");
      s.async = true;
      s.src = G.script + "?client=" + encodeURIComponent(G.cliente);
      s.crossOrigin = "anonymous";
      s.setAttribute("data-ad-client", G.cliente);
      if (G.infantil) {
        // público infantil: o sinal atual do AdSense (TFAT, "1" = criança) e o antigo (TFCD), que a
        // página de jogos do AdSense ainda cita; com os dois, o Google aplica o mais restritivo
        s.setAttribute("data-tag-for-age-treatment", "1");
        s.setAttribute("data-tag-for-child-directed-treatment", "1");
      }
      if (G.teste) s.setAttribute("data-adbreak-test", "on");
      s.onload = function () { carregou = true; };
      s.onerror = function () { falhou = true; };
      document.head.appendChild(s);
      adConfig({ preloadAdBreaks: "on", sound: "on" });
    };
    var depoisDeAbrir = function () {
      if (window.requestIdleCallback) window.requestIdleCallback(carregar, { timeout: 4000 }); else setTimeout(carregar, 1500);
    };
    if (document.readyState === "complete") depoisDeAbrir(); else window.addEventListener("load", depoisDeAbrir, { once: true });

    R.google = {
      pronto: function () { return !falhou; },
      /* Promessa: true se o Google cuidou (mostrou, ou a pessoa fechou), false para cair no vídeo. */
      mostrar: function () {
        return new Promise(function (resolver) {
          var resolvido = false, chamou = false, token = "";
          var fim = function (valor) { if (!resolvido) { resolvido = true; resolver(valor); } };
          // o script não chegou (bloqueado, sem rede): o vídeo do parceiro
          var espera = setTimeout(function () { if (!chamou) fim(false); }, carregou ? 4000 : 2500);
          adBreak({
            type: "reward",
            name: "recompensa-jogos",
            beforeAd: function () { document.dispatchEvent(new CustomEvent("ls-anuncio", { detail: { tocando: true } })); },
            afterAd: function () { document.dispatchEvent(new CustomEvent("ls-anuncio", { detail: { tocando: false } })); },
            beforeReward: function (showAdFn) {
              chamou = true;
              clearTimeout(espera);
              R.comecarAnuncio("google").then(function (d) {
                if (!d) { fim(true); return; }  // limite ou intervalo: o recado já saiu
                token = d.token;
                showAdFn();
              }).catch(function () { fim(false); });
            },
            adDismissed: function () {
              U.avisar("info", "Anúncio fechado", "Você saiu antes do fim: desta vez sem pontos.");
              fim(true);
            },
            adViewed: function () {
              R.terminarAnuncio(token).then(function (d) {
                var p = R.janela({ tipo: "anuncio", classe: "rj-cartao--video", kicker: "Anúncio", titulo: "", sub: "" });
                if (d.ok) R.resultadoDoAnuncio(p, d);
                else { p.titulo.textContent = "Anúncio"; p.sub.textContent = d.erro || "Não deu para contar agora."; p.cartao.appendChild(R.botoes([{ rotulo: "Fechar", forte: true, aoClicar: R.fechar }])); }
              }).catch(function () {
                U.avisar("erro", "Sem conexão", "Não deu para contar o anúncio. Confira a internet.");
              }).then(function () { fim(true); });
            },
            adBreakDone: function (info) {
              clearTimeout(espera);
              // sem anúncio do Google agora (notReady, frequencyCapped, other...): o vídeo do parceiro
              if (!chamou) fim(false);
              R.google.ultimo = info && info.breakStatus;
            }
          });
        });
      }
    };
  }

  // só o script do Google (os anúncios automáticos): sem botão de anúncio premiado
  if (!C.anuncio) return;

  /* ---------------------------------------------------------------- os botões */
  function rotulo() { return "Assistir e ganhar " + numero(C.anuncio.pontos) + " pontos"; }
  function ligarBotoes() {
    Array.prototype.forEach.call(document.querySelectorAll("[data-rj-anuncio]"), function (b) {
      var texto = b.querySelector("[data-rj-anuncio-texto]");
      if (texto) texto.textContent = rotulo();
      b.hidden = false;
      if (b.__rjLigado) return;
      b.__rjLigado = true;
      b.addEventListener("click", function (e) { e.preventDefault(); assistir(); });
    });
  }
  ligarBotoes();
  R.assistir = function () { assistir(); };

  function assistir() {
    if (ocupado) return;
    ocupado = true;
    var google = R.google && R.google.pronto && R.google.pronto();
    var caminho = google
      ? R.google.mostrar().then(function (mostrou) {
          if (mostrou) return;
          if (C.anuncio.video) return video();
          U.avisar("info", "Sem anúncio agora", "Volte daqui a pouco!");
        })
      : video();
    Promise.resolve(caminho).catch(function () {
      U.avisar("erro", "Sem conexão", "Não deu para carregar o anúncio agora. Confira a internet e tente de novo.");
    }).then(function () { ocupado = false; });
  }

  /* ---------------------------------------------------------------- o fim, igual para os dois caminhos */
  function resultado(p, d) {
    var caixa = el("div", "rj-resultado");
    p.titulo.textContent = d.pontos ? "Pontos garantidos!" : "Obrigado por assistir!";
    p.sub.textContent = "";
    if (d.pontos) {
      var linha = el("p", "rj-premio");
      /* o ícone dos pontos da casa (seção 160), quando o selo do saldo está na página */
      if (window.LSPontos && window.LSPontos.icone) { var ico = el("span", "rj-premio-ico"); ico.innerHTML = window.LSPontos.icone(); linha.appendChild(ico); }
      linha.appendChild(el("b", "", "+" + numero(d.pontos)));
      linha.appendChild(el("small", "", " pontos"));
      caixa.appendChild(linha);
      caixa.appendChild(R.quadroDoSaldo(d.saldo));
      var sit = d.situacao || {};
      if (sit.restantes != null) {
        caixa.appendChild(el("p", "rj-proximo", sit.restantes
          ? "Você ainda pode assistir " + sit.restantes + " anúncio" + (sit.restantes > 1 ? "s" : "") + " com pontos hoje."
          : "Esses foram os anúncios com pontos de hoje. Amanhã tem mais!"));
      }
      document.dispatchEvent(new CustomEvent("ls-pontos", { detail: { saldo: d.saldo } }));
      p.cartao.appendChild(caixa);
      p.cartao.appendChild(R.botoes([{ rotulo: "Continuar jogando", forte: true, aoClicar: R.fechar }]));
    } else if (!d.pode_ganhar) {
      p.sub.textContent = "Entre ou crie sua conta grátis e cada anúncio visto até o fim vale " + numero(C.anuncio.pontos) + " pontos na sua carteira.";
      p.cartao.appendChild(R.botoes([
        { rotulo: "Criar conta grátis", forte: true, url: C.urls.criar },
        { rotulo: "Já tenho conta", url: C.urls.entrar }
      ]));
    } else {
      p.sub.textContent = d.motivo || "Desta vez sem pontos.";
      if (d.saldo != null) caixa.appendChild(R.quadroDoSaldo(d.saldo));
      p.cartao.appendChild(caixa);
      p.cartao.appendChild(R.botoes([{ rotulo: "Continuar jogando", forte: true, aoClicar: R.fechar }]));
    }
    try { p.cartao.querySelector(".rj-acoes .rj-botao--forte").focus({ preventScroll: true }); } catch (e) { /* ok */ }
  }
  R.resultadoDoAnuncio = resultado;

  function terminar(token, tentativa) {
    return U.postar(C.urls.terminar, { token: token }).then(function (r) {
      var d = r.dados;
      if (!d.ok && d.motivo === "cedo" && !tentativa) {
        return new Promise(function (pronto) { setTimeout(pronto, Math.min(10, d.faltam || 1) * 1000); })
          .then(function () { return terminar(token, 1); });
      }
      return d;
    });
  }
  R.terminarAnuncio = terminar;

  function comecar(fonte) {
    return U.postar(C.urls.comecar, { fonte: fonte }).then(function (r) {
      var d = r.dados;
      if (!d.ok) {
        var nivel = d.motivo === "sem_anuncio" ? "info" : "alerta";
        U.avisar(nivel, d.motivo === "sem_anuncio" ? "Sem anúncio agora" : "Anúncio com pontos", d.erro || "Sem anúncio agora.");
        return null;
      }
      return d;
    });
  }
  R.comecarAnuncio = comecar;

  /* ---------------------------------------------------------------- o vídeo do parceiro */
  function video() {
    return comecar("video").then(function (d) {
      if (!d || !d.video) return;
      tocar(d);
    });
  }

  function tocar(d) {
    var terminou = false, saiu = false;
    var v = document.createElement("video");
    var p = R.janela({
      tipo: "video",
      classe: "rj-cartao--video",
      kicker: "Anúncio" + (d.video.parceiro ? " · " + d.video.parceiro : ""),
      titulo: d.video.titulo,
      sub: d.pode_ganhar
        ? "Assista até o fim e ganhe " + numero(d.pontos) + " pontos."
        : "Assista até o fim. Com a conta aberta, vale " + numero(d.pontos) + " pontos.",
      aoFechar: function () {
        saiu = true;
        try { v.pause(); v.removeAttribute("src"); v.load(); } catch (e) { /* já foi */ }
        if (!terminou) U.avisar("info", "Anúncio fechado", "Você saiu antes do fim: desta vez sem pontos.");
      }
    });
    var quadro = el("div", "rj-video");
    v.src = d.video.url;
    v.setAttribute("playsinline", "");
    v.playsInline = true;
    v.preload = "auto";
    v.controls = false;
    v.disablePictureInPicture = true;
    v.setAttribute("controlslist", "nodownload noplaybackrate noremoteplayback");
    v.setAttribute("aria-label", "Vídeo do anúncio: " + d.video.titulo);
    quadro.appendChild(v);
    var som = el("button", "rj-video-som");
    som.type = "button";
    function pintarSom() {
      som.setAttribute("aria-label", v.muted ? "Ligar o som" : "Desligar o som");
      som.innerHTML = v.muted
        ? '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4z"/><path d="m16 9.5 5 5M21 9.5l-5 5"/></svg>'
        : '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4z"/><path d="M15.5 9a4.5 4.5 0 0 1 0 6M18 6.5a8 8 0 0 1 0 11"/></svg>';
    }
    som.addEventListener("click", function () { v.muted = !v.muted; pintarSom(); });
    quadro.appendChild(som);
    var tocarDeNovo = el("button", "rj-video-tocar", "Tocar o anúncio");
    tocarDeNovo.type = "button";
    tocarDeNovo.hidden = true;
    tocarDeNovo.addEventListener("click", function () { tocarDeNovo.hidden = true; v.play().catch(function () { tocarDeNovo.hidden = false; }); });
    quadro.appendChild(tocarDeNovo);
    p.cartao.appendChild(quadro);
    var barra = el("div", "rj-video-barra");
    var cheio = el("span", "");
    barra.appendChild(cheio);
    barra.setAttribute("role", "progressbar");
    barra.setAttribute("aria-label", "Quanto falta do anúncio");
    barra.setAttribute("aria-valuemin", "0");
    barra.setAttribute("aria-valuemax", "100");
    p.cartao.appendChild(barra);
    var falta = el("p", "rj-video-falta", "Carregando o anúncio…");
    falta.setAttribute("aria-live", "polite");
    p.cartao.appendChild(falta);
    if (d.video.clique) {
      var acoes = el("div", "rj-acoes rj-acoes--video");
      var conhecer = el("a", "rj-botao", d.video.botao || "Conhecer");
      conhecer.href = d.video.clique;
      conhecer.target = "_blank";
      conhecer.rel = "noopener sponsored";
      acoes.appendChild(conhecer);
      p.cartao.appendChild(acoes);
    }

    var comecou = Date.now();
    var maisLonge = 0;
    v.addEventListener("timeupdate", function () {
      if (v.currentTime > maisLonge && v.currentTime - maisLonge < 2) maisLonge = v.currentTime;
      var total = Math.max(v.duration || 0, d.minimo);
      var feito = Math.min(100, Math.round(100 * maisLonge / (total || 1)));
      cheio.style.width = feito + "%";
      barra.setAttribute("aria-valuenow", String(feito));
      var restam = Math.max(0, Math.ceil((v.duration || d.minimo) - v.currentTime), Math.ceil(d.minimo - (Date.now() - comecou) / 1000));
      falta.textContent = restam > 0 ? "Faltam " + restam + " s" : "Só um instante…";
    });
    /* sem avançar: o vídeo volta para onde a pessoa já tinha visto */
    v.addEventListener("seeking", function () { if (v.currentTime > maisLonge + 1) v.currentTime = maisLonge; });
    v.addEventListener("error", function () {
      if (saiu) return;
      falta.textContent = "Não deu para carregar o anúncio.";
      U.avisar("erro", "Anúncio", "Não deu para carregar o vídeo agora. Tente de novo daqui a pouco.");
    });
    v.addEventListener("ended", function () {
      if (saiu || terminou) return;
      terminou = true;
      falta.textContent = "Conferindo…";
      var espera = Math.max(0, d.minimo * 1000 - (Date.now() - comecou));
      new Promise(function (pronto) { setTimeout(pronto, espera); }).then(function () {
        return terminar(d.token);
      }).then(function (fim) {
        if (saiu) return;
        quadro.remove(); barra.remove(); falta.remove();
        var extra = p.cartao.querySelector(".rj-acoes--video");
        if (fim.ok) {
          resultado(p, fim);
          if (extra) p.cartao.appendChild(extra);
        } else {
          p.titulo.textContent = "Anúncio";
          p.sub.textContent = fim.erro || "Não deu para contar agora.";
          p.cartao.appendChild(R.botoes([{ rotulo: "Fechar", forte: true, aoClicar: R.fechar }]));
        }
      }).catch(function () {
        U.avisar("erro", "Sem conexão", "Não deu para contar o anúncio. Confira a internet.");
      });
    });
    pintarSom();
    v.play().catch(function () {
      // o navegador barrou o som: tenta sem som (o botão liga de novo); se nem assim, o "Tocar"
      v.muted = true;
      pintarSom();
      v.play().catch(function () { tocarDeNovo.hidden = false; });
    });
  }
})();
