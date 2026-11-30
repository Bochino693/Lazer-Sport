/* ======================================================================
   O REPRODUTOR DO ANDROID NA NUVEM (LEIA-ME-V10, seção 162).

   1. Jogar -> POST .../android/sessao/ (o site confere a conta, a ficha e as
      vagas). Sem vaga: "Você é o 3º na fila", perguntando a cada 4 s.
   2. Vaga: a imagem por WebRTC (WHEP: o navegador manda a oferta SDP à ponte
      do serviço com a CHAVE CURTA que o site assinou; sem ela, a ponte
      recusa). Vídeo e som chegam; o canal de dados "entrada" leva:
        toque  {t:"toque", a:"baixo|move|cima", id, x, y}  (x, y de 0 a 1; vários dedos)
        tecla  {t:"tecla", a:"baixo|cima", k:<KEYCODE do Android>}
      O mouse vira toque; o teclado e o controle (Gamepad API) viram teclas.
   3. O som só depois de um toque (regra do iPhone): o botão de som acende.
   4. Tela cheia pela API, e no iPhone (que não tem a API para página) a
      "tela inteira" por CSS. A página pergunta a cada 20 s (quem some sai) e
      avisa a saída ao fechar (sendBeacon).
   ====================================================================== */
(function () {
  "use strict";
  var raiz = document.querySelector("[data-android]");
  if (!raiz) return;
  var tela = raiz.querySelector("[data-android-tela]");
  var video = raiz.querySelector("[data-android-video]");
  var capa = raiz.querySelector("[data-android-capa]");
  var estado = raiz.querySelector("[data-android-estado]");
  var jogar = raiz.querySelector("[data-android-jogar]");
  var botaoSom = raiz.querySelector("[data-android-som]");
  var botaoCheia = raiz.querySelector("[data-android-cheia]");
  var botaoSair = raiz.querySelector("[data-android-sair]");
  var S = { token: null, pc: null, canal: null, timer: 0, conectado: false };

  function csrf() { var m = document.cookie.match(/(?:^|;\s*)csrftoken=([^;]+)/); return m ? decodeURIComponent(m[1]) : ""; }
  function pedirJSON(url, metodo) {
    return fetch(url, { method: metodo || "GET", credentials: "same-origin", cache: "no-store",
      headers: { "Content-Type": "application/json", "X-CSRFToken": csrf(), "X-Requested-With": "XMLHttpRequest" }, body: metodo === "POST" ? "{}" : undefined })
      .then(function (r) { return r.json().catch(function () { return {}; }).then(function (d) { d.__status = r.status; return d; }); });
  }
  function dizer(texto) { if (estado) estado.textContent = texto; }
  function avisar(nivel, titulo, texto) { if (window.LSAviso) window.LSAviso.toast({ nivel: nivel, titulo: titulo, texto: texto }); }

  /* ---------------------------------------------------------------- a sessão e a fila */
  function comecar() {
    if (raiz.dataset.logado !== "1") { location.assign(raiz.dataset.entrar); return; }
    jogar.disabled = true;
    dizer("Pedindo um Android…");
    pedirJSON(raiz.dataset.pedir, "POST").then(tratar).catch(function () { jogar.disabled = false; dizer("Sem conexão. Toque de novo."); });
  }
  function tratar(d) {
    if (!d.ok) {
      jogar.disabled = false;
      dizer(d.erro || "Não deu para abrir agora.");
      if (d.codigo === "ficha" && window.LSFichas) window.LSFichas.pedir(false).then(comecar).catch(function () {});
      return;
    }
    S.token = d.token;
    botaoSair.hidden = false;
    clearTimeout(S.timer);
    if (d.estado === "fila") {
      dizer(d.posicao === 1 ? "Você é o próximo. Já já começa…" : "Você é o " + d.posicao + "º na fila. Fique nesta página.");
      S.timer = setTimeout(atualizar, 4000);
    } else if (d.estado === "ativa") {
      if (!S.conectado) conectar(d.whep, d.chave);
      S.timer = setTimeout(atualizar, 20000);
    } else {
      fim(d.motivo === "tempo" ? "O tempo da sessão acabou." : "A sessão terminou.");
    }
  }
  function atualizar() {
    if (!S.token) return;
    pedirJSON("/jogos/android/sessao/" + S.token + "/").then(tratar).catch(function () { S.timer = setTimeout(atualizar, 6000); });
  }
  function sair() {
    if (!S.token) return;
    var url = "/jogos/android/sessao/" + S.token + "/encerrar/";
    S.token = null;
    pedirJSON(url, "POST").finally(function () { fim("Você saiu do jogo."); });
  }
  function fim(texto) {
    clearTimeout(S.timer);
    S.conectado = false;
    if (S.pc) { try { S.pc.close(); } catch (e) { /* ok */ } S.pc = null; }
    video.srcObject = null;
    capa.hidden = false;
    jogar.disabled = false;
    botaoSair.hidden = true;
    botaoSom.hidden = true;
    dizer(texto);
  }
  window.addEventListener("pagehide", function () {
    if (S.token && navigator.sendBeacon) {
      var dados = new FormData();
      dados.append("csrfmiddlewaretoken", csrf());
      navigator.sendBeacon("/jogos/android/sessao/" + S.token + "/encerrar/", dados);
    }
  });

  /* ---------------------------------------------------------------- a imagem (WHEP) */
  function conectar(whep, chave) {
    S.conectado = true;
    dizer("Conectando ao Android…");
    var pc = S.pc = new RTCPeerConnection({ bundlePolicy: "max-bundle" });
    pc.addTransceiver("video", { direction: "recvonly" });
    pc.addTransceiver("audio", { direction: "recvonly" });
    S.canal = pc.createDataChannel("entrada", { ordered: true });
    var fluxo = new MediaStream();
    pc.ontrack = function (e) { fluxo.addTrack(e.track); video.srcObject = fluxo; };
    pc.onconnectionstatechange = function () {
      if (pc.connectionState === "connected") { capa.hidden = true; botaoSom.hidden = false; dizer(""); video.focus(); }
      if (pc.connectionState === "failed") fim("A imagem caiu. Toque em Jogar para voltar.");
    };
    pc.createOffer().then(function (oferta) { return pc.setLocalDescription(oferta); }).then(function () {
      return fetch(whep, { method: "POST", headers: { "Content-Type": "application/sdp", "Authorization": "Bearer " + chave }, body: pc.localDescription.sdp });
    }).then(function (r) {
      if (!r.ok) throw new Error("ponte " + r.status);
      return r.text();
    }).then(function (sdp) { return pc.setRemoteDescription({ type: "answer", sdp: sdp }); }).catch(function () {
      fim("Não deu para ligar a imagem do Android. Toque em Jogar para tentar de novo.");
    });
  }
  function mandar(msg) { if (S.canal && S.canal.readyState === "open") S.canal.send(JSON.stringify(msg)); }
  window.LSAndroid = { mandar: mandar, estado: S };

  /* ---------------------------------------------------------------- a entrada: toque, mouse, teclado, controle */
  function ponto(e) {
    var r = video.getBoundingClientRect();
    var vw = video.videoWidth || r.width, vh = video.videoHeight || r.height;
    var escala = Math.min(r.width / vw, r.height / vh), w = vw * escala, h = vh * escala;
    var x = (e.clientX - r.left - (r.width - w) / 2) / w, y = (e.clientY - r.top - (r.height - h) / 2) / h;
    return { x: Math.max(0, Math.min(1, x)), y: Math.max(0, Math.min(1, y)) };
  }
  var apertados = {};
  function toque(a) {
    return function (e) {
      if (!S.conectado) return;
      e.preventDefault();
      if (a === "baixo") { apertados[e.pointerId] = true; try { video.setPointerCapture(e.pointerId); } catch (er) { /* ok */ } }
      if (a === "move" && !apertados[e.pointerId]) return;
      if (a === "cima") delete apertados[e.pointerId];
      var p = ponto(e);
      mandar({ t: "toque", a: a, id: e.pointerId, x: +p.x.toFixed(4), y: +p.y.toFixed(4) });
    };
  }
  video.style.touchAction = "none";
  video.addEventListener("pointerdown", toque("baixo"));
  video.addEventListener("pointermove", toque("move"));
  video.addEventListener("pointerup", toque("cima"));
  video.addEventListener("pointercancel", toque("cima"));
  video.addEventListener("contextmenu", function (e) { e.preventDefault(); });

  /* o teclado do PC -> as teclas do Android (KeyEvent.KEYCODE_*) */
  var TECLAS = { ArrowUp: 19, ArrowDown: 20, ArrowLeft: 21, ArrowRight: 22, Enter: 66, Escape: 111, Backspace: 67, " ": 62, Tab: 61,
    z: 96, x: 97, a: 99, s: 100, q: 102, w: 103, Shift: 59 };
  function teclado(a) {
    return function (e) {
      if (!S.conectado) return;
      var k = TECLAS[e.key] || TECLAS[e.key.toLowerCase()];
      if (!k && /^[a-z0-9]$/i.test(e.key)) k = /\d/.test(e.key) ? 7 + Number(e.key) : 29 + e.key.toLowerCase().charCodeAt(0) - 97;
      if (!k) return;
      e.preventDefault();
      if (a === "baixo" && e.repeat) return;
      mandar({ t: "tecla", a: a, k: k });
    };
  }
  document.addEventListener("keydown", teclado("baixo"));
  document.addEventListener("keyup", teclado("cima"));

  /* o controle (Xbox no mapeamento "standard") -> os botões de controle do Android */
  var BOTOES = { 0: 96, 1: 97, 2: 99, 3: 100, 4: 102, 5: 103, 6: 104, 7: 105, 8: 109, 9: 108, 10: 106, 11: 107, 12: 19, 13: 20, 14: 21, 15: 22, 16: 110 };
  var antes = {};
  function lerControle() {
    var lista = navigator.getGamepads ? navigator.getGamepads() : [];
    for (var i = 0; i < lista.length; i++) {
      var c = lista[i];
      if (!c) continue;
      var eixos = c.axes || [];
      var direcoes = { 21: eixos[0] < -0.5, 22: eixos[0] > 0.5, 19: eixos[1] < -0.5, 20: eixos[1] > 0.5 };
      c.buttons.forEach(function (b, n) {
        var k = BOTOES[n];
        if (k == null) return;
        var agora = !!b.pressed;
        var chave = i + ":" + k;
        if (agora !== !!antes[chave]) { antes[chave] = agora; mandar({ t: "tecla", a: agora ? "baixo" : "cima", k: k }); }
      });
      [19, 20, 21, 22].forEach(function (k) {
        var chave = i + ":eixo" + k;
        if (direcoes[k] !== !!antes[chave]) { antes[chave] = direcoes[k]; mandar({ t: "tecla", a: direcoes[k] ? "baixo" : "cima", k: k }); }
      });
    }
    requestAnimationFrame(lerControle);
  }
  window.addEventListener("gamepadconnected", function () { avisar("sucesso", "Controle conectado", "Os botões vão direto para o Android."); });
  requestAnimationFrame(lerControle);
  window.LSAndroid.mapa = { teclas: TECLAS, botoes: BOTOES };

  /* ---------------------------------------------------------------- o som, a tela cheia e os botões */
  botaoSom.addEventListener("click", function () {
    video.muted = !video.muted;
    video.play().catch(function () { /* ok */ });
    botaoSom.setAttribute("aria-pressed", video.muted ? "false" : "true");
    botaoSom.setAttribute("aria-label", video.muted ? "Ligar o som" : "Desligar o som");
    botaoSom.innerHTML = '<i class="fa-solid ' + (video.muted ? "fa-volume-xmark" : "fa-volume-high") + '" aria-hidden="true"></i>';
  });
  botaoCheia.addEventListener("click", function () {
    if (raiz.requestFullscreen && !document.fullscreenElement) {
      raiz.requestFullscreen().then(function () {
        try { screen.orientation.lock("landscape").catch(function () {}); } catch (e) { /* ok */ }
      }).catch(function () { raiz.classList.toggle("ja--inteira"); });
    } else if (document.fullscreenElement) {
      document.exitFullscreen().catch(function () {});
    } else {
      raiz.classList.toggle("ja--inteira");  /* o iPhone: tela inteira por CSS */
    }
  });
  botaoSair.addEventListener("click", sair);
  if (jogar) jogar.addEventListener("click", comecar);
})();
