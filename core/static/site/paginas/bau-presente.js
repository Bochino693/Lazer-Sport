/* ======================================================================
   O BAÚ DO PRESENTE PELO TEMPO DE JOGO (LEIA-ME-V10, seção 159).

   Arte e animação 100% da Lazer & Sport: o baú de brinquedo com a faísca
   da marca (a mesma do ícone dos pontos), desenhado aqui em SVG em camadas
   (corpo, tampa, frestas de luz, rachaduras), em três versões -- Ciano,
   Rubi e Estelar -- uma para cada presente do dia. Nada baixado de fora,
   nada imitando baú, efeito ou som de outro jogo.

   A sequência: o baú CAI no centro (quique e sombra) -> ESPERA (balança, o
   brilho pulsa, "Toque para abrir") -> cada TOQUE treme mais e abre mais
   rachaduras de luz (3 toques) -> ABRE (a tampa voa, raios, confete nas
   cores da marca, um flash suave) -> RECOMPENSA (a ficha de pontos sobe
   girando, o "+20" conta, as moedinhas voam até o saldo) -> "Continuar
   jogando".

   Leve: só transform/opacity (Web Animations), o confete num canvas com
   limite de partículas que para sozinho quando acaba, e este arquivo só é
   baixado quando o presente aparece (recompensas-jogos.js). Com
   "reduzir movimento" o baú abre num toque, direto no prêmio, sem tremida,
   confete nem moedas. O leitor de tela ouve o prêmio e o saldo.

   O som (opcional, desligável, lembrado no aparelho) é gerado na hora pelo
   Web Audio e só começa depois do primeiro toque (regra do iPhone).

   A REGRA NÃO MUDA (seção 153.1): prêmio fixo do marco, sem sorte, uma vez
   por marco; o pedido ao servidor só sai no último toque. Sem conta, o baú
   abre igual, mostra o que espera por ela e convida a entrar.
   ====================================================================== */
(function () {
  "use strict";
  var R = window.LSRecompensas;
  if (!R || !R.janela) return;
  var U = R.util;
  var el = U.el, numero = U.numero;

  var REDUZIDO = !!(window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches) ||
    typeof document.documentElement.animate !== "function";
  var TOQUES = REDUZIDO ? 1 : 3;
  var VERSOES = [
    { classe: "bau--ciano", nome: "Baú Ciano" },
    { classe: "bau--rubi", nome: "Baú Rubi" },
    { classe: "bau--estelar", nome: "Baú Estelar" }
  ];
  var CORES = ["#ff4757", "#2f8bff", "#3fd0ff", "#ffd23f", "#2ee59d", "#ffffff"];

  /* ---------------------------------------------------------------- a arte (SVG em camadas) */
  /* A ficha de pontos da Lazer & Sport: borda dentada de ficha, aro e a faísca de 4 pontas. */
  var FICHA_CAMINHO =
    "M366.0 42.7A240 240 0 0 1 469.3 146.0L445.2 156.0A214 214 0 0 1 460.5 192.9L484.6 183.0A240 240 0 0 1 484.6 329.0" +
    "L460.5 319.1A214 214 0 0 1 445.2 356.0L469.3 366.0A240 240 0 0 1 366.0 469.3L356.0 445.2A214 214 0 0 1 319.1 460.5" +
    "L329.0 484.6A240 240 0 0 1 183.0 484.6L192.9 460.5A214 214 0 0 1 156.0 445.2L146.0 469.3A240 240 0 0 1 42.7 366.0" +
    "L66.8 356.0A214 214 0 0 1 51.5 319.1L27.4 329.0A240 240 0 0 1 27.4 183.0L51.5 192.9A214 214 0 0 1 66.8 156.0" +
    "L42.7 146.0A240 240 0 0 1 146.0 42.7L156.0 66.8A214 214 0 0 1 192.9 51.5L183.0 27.4A240 240 0 0 1 329.0 27.4" +
    "L319.1 51.5A214 214 0 0 1 356.0 66.8L366.0 42.7Z";
  var FAISCA = "M256 132c12 74 50 112 124 124-74 12-112 50-124 124-12-74-50-112-124-124 74-12 112-50 124-124Z";
  function fichaColorida(id) {
    return '<svg class="bau-ficha-svg" viewBox="0 0 512 512" aria-hidden="true" focusable="false">' +
      '<defs><linearGradient id="' + id + 'o" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff1a8"/><stop offset=".55" stop-color="#ffd23f"/><stop offset="1" stop-color="#e59a00"/></linearGradient>' +
      '<linearGradient id="' + id + 'i" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffb300"/><stop offset="1" stop-color="#ffe27a"/></linearGradient></defs>' +
      '<ellipse cx="262" cy="272" rx="236" ry="236" fill="#000" opacity=".28"/>' +
      '<path d="' + FICHA_CAMINHO + '" fill="url(#' + id + 'o)" stroke="#8a5200" stroke-width="12" stroke-linejoin="round"/>' +
      '<circle cx="256" cy="256" r="186" fill="none" stroke="#b36b00" stroke-width="16" opacity=".55"/>' +
      '<circle cx="256" cy="256" r="172" fill="url(#' + id + 'i)"/>' +
      '<path d="' + FAISCA + '" fill="#fff" stroke="#b36b00" stroke-width="10" stroke-linejoin="round"/>' +
      '<path d="M120 170a150 150 0 0 1 90-74" fill="none" stroke="#fff" stroke-width="16" stroke-linecap="round" opacity=".55"/>' +
      "</svg>";
  }

  function arteDoBau() {
    return '<svg class="bau-svg" viewBox="0 0 240 220" aria-hidden="true" focusable="false">' +
      "<defs>" +
        '<linearGradient id="bauCorpo" x1="0" y1="0" x2="0" y2="1"><stop offset="0" class="bau-c-a"/><stop offset="1" class="bau-c-b"/></linearGradient>' +
        '<linearGradient id="bauTampa" x1="0" y1="0" x2="0" y2="1"><stop offset="0" class="bau-c-claro"/><stop offset="1" class="bau-c-a"/></linearGradient>' +
        '<linearGradient id="bauFrisos" x1="0" y1="0" x2="0" y2="1"><stop offset="0" class="bau-c-friso"/><stop offset="1" class="bau-c-friso2"/></linearGradient>' +
        '<clipPath id="bauRecorteTampa"><path d="M34 106V80C34 52 72 34 120 34s86 18 86 46v26Z"/></clipPath>' +
      "</defs>" +
      /* o corpo */
      '<g class="bau-corpo">' +
        '<rect x="38" y="100" width="164" height="94" rx="20" fill="url(#bauCorpo)"/>' +
        '<rect x="38" y="100" width="164" height="94" rx="20" fill="none" class="bau-contorno"/>' +
        '<rect x="68" y="100" width="20" height="94" rx="5" fill="url(#bauFrisos)"/>' +
        '<rect x="152" y="100" width="20" height="94" rx="5" fill="url(#bauFrisos)"/>' +
        '<rect x="30" y="180" width="180" height="20" rx="10" fill="url(#bauFrisos)"/>' +
        '<circle cx="78" cy="168" r="3.4" class="bau-rebite"/><circle cx="162" cy="168" r="3.4" class="bau-rebite"/>' +
        '<circle cx="78" cy="122" r="3.4" class="bau-rebite"/><circle cx="162" cy="122" r="3.4" class="bau-rebite"/>' +
        '<path d="M50 116c0-6 4-10 10-10h4v60h-4c-6 0-10-4-10-10Z" fill="#fff" opacity=".18"/>' +
        /* a fechadura: o losango com a faísca da marca */
        '<g class="bau-fecho"><rect x="104" y="114" width="32" height="32" rx="9" transform="rotate(45 120 130)" fill="url(#bauFrisos)" class="bau-fecho-base"/>' +
        '<path d="M120 116c2 9 5 12 14 14-9 2-12 5-14 14-2-9-5-12-14-14 9-2 12-5 14-14Z" class="bau-joia"/></g>' +
      "</g>" +
      /* a fresta de luz entre a tampa e o corpo (acende a cada toque) */
      '<rect class="bau-fresta" x="40" y="98" width="160" height="6" rx="3"/>' +
      /* as rachaduras de luz, em três estágios */
      '<g class="bau-rachas bau-rachas-1"><path d="M58 150l10-8-4-10 9-6"/><path d="M190 134l-9 6 4 9-8 7"/></g>' +
      '<g class="bau-rachas bau-rachas-2"><path d="M96 190l6-14-7-9 8-12"/><path d="M146 104l-5 12 8 8-4 12 7 8"/><path d="M54 86l12 6 2 10"/></g>' +
      '<g class="bau-rachas bau-rachas-3"><path d="M120 150v14l-8 8 4 12"/><path d="M186 82l-12 8 2 10-8 6"/><path d="M44 172l14-4 6 8 12-2"/><path d="M98 58l6 12-6 8 8 12"/></g>' +
      /* a tampa (a dobradiça é a borda de trás) */
      '<g class="bau-tampa">' +
        '<path d="M34 106V80C34 52 72 34 120 34s86 18 86 46v26Z" fill="url(#bauTampa)"/>' +
        '<g clip-path="url(#bauRecorteTampa)"><rect x="68" y="20" width="20" height="90" fill="url(#bauFrisos)"/><rect x="152" y="20" width="20" height="90" fill="url(#bauFrisos)"/></g>' +
        '<path d="M34 106V80C34 52 72 34 120 34s86 18 86 46v26Z" fill="none" class="bau-contorno"/>' +
        '<rect x="28" y="92" width="184" height="18" rx="9" fill="url(#bauFrisos)"/>' +
        '<path d="M56 60c10-12 30-18 46-18" class="bau-reflexo"/>' +
        '<g class="bau-estrelas"><path d="M120 46l3 8 8 3-8 3-3 8-3-8-8-3 8-3Z"/><path d="M188 70l2 5 5 2-5 2-2 5-2-5-5-2 5-2Z"/><path d="M52 74l2 5 5 2-5 2-2 5-2-5-5-2 5-2Z"/></g>' +
      "</g>" +
    "</svg>";
  }

  function raios() {
    var s = '<svg viewBox="-100 -100 200 200" aria-hidden="true" focusable="false"><defs><radialGradient id="bauRaio"><stop offset=".15" class="bau-raio-centro"/><stop offset="1" class="bau-raio-fim"/></radialGradient></defs><g fill="url(#bauRaio)">';
    for (var i = 0; i < 14; i++) {
      var a = (i / 14) * Math.PI * 2, b = a + Math.PI / 28;
      s += '<path d="M0 0L' + (Math.cos(a) * 100).toFixed(1) + " " + (Math.sin(a) * 100).toFixed(1) + "L" + (Math.cos(b) * 100).toFixed(1) + " " + (Math.sin(b) * 100).toFixed(1) + 'Z"/>';
    }
    return s + "</g></svg>";
  }

  var SOM_LIGADO = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9h4l5-4v14l-5-4H4z"/><path d="M16.5 8.5a5 5 0 0 1 0 7M19 6a8.5 8.5 0 0 1 0 12"/></svg>';
  var SOM_DESLIGADO = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9h4l5-4v14l-5-4H4z"/><path d="M17 9l5 6M22 9l-5 6"/></svg>';

  /* ---------------------------------------------------------------- o som (Web Audio, gerado na hora) */
  var Som = {
    ctx: null,
    ligado: (function () { try { return localStorage.getItem("ls-bau-som") !== "0"; } catch (e) { return true; } })(),
    /* só depois de um toque: o iPhone não deixa tocar antes */
    acordar: function () {
      if (!this.ligado || this.ctx === false) return;
      try {
        if (!this.ctx) {
          var Ctx = window.AudioContext || window.webkitAudioContext;
          if (!Ctx) { this.ctx = false; return; }
          this.ctx = new Ctx();
          this.mestre = this.ctx.createGain();
          this.mestre.gain.value = 0.22;
          this.mestre.connect(this.ctx.destination);
        }
        if (this.ctx.state === "suspended") this.ctx.resume();
      } catch (e) { this.ctx = false; }
    },
    trocar: function () {
      this.ligado = !this.ligado;
      try { localStorage.setItem("ls-bau-som", this.ligado ? "1" : "0"); } catch (e) { /* aba anônima */ }
      if (this.ligado) this.acordar();
      return this.ligado;
    },
    pode: function () { return this.ligado && this.ctx && this.ctx.state === "running"; },
    tom: function (tipo, f1, f2, inicio, dur, vol) {
      var c = this.ctx, t = c.currentTime + (inicio || 0);
      var o = c.createOscillator(), g = c.createGain();
      o.type = tipo;
      o.frequency.setValueAtTime(f1, t);
      if (f2) o.frequency.exponentialRampToValueAtTime(f2, t + dur);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(vol || 0.5, t + 0.01);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      o.connect(g); g.connect(this.mestre);
      o.start(t); o.stop(t + dur + 0.02);
    },
    ruido: function (inicio, dur, freq, vol, freqFim) {
      var c = this.ctx, t = c.currentTime + (inicio || 0);
      var n = Math.max(1, Math.floor(c.sampleRate * dur));
      var buf = c.createBuffer(1, n, c.sampleRate), d = buf.getChannelData(0);
      for (var i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n);
      var s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
      s.buffer = buf; f.type = "bandpass"; f.Q.value = 1.2;
      f.frequency.setValueAtTime(freq, t);
      if (freqFim) f.frequency.exponentialRampToValueAtTime(freqFim, t + dur);
      g.gain.value = vol || 0.4;
      s.connect(f); f.connect(g); g.connect(this.mestre);
      s.start(t);
    },
    tocar: function (nome, n) {
      if (!this.pode()) return;
      try {
        if (nome === "toque") {
          var base = 170 + (n || 0) * 40;
          this.tom("sine", base, base * 0.5, 0, 0.16, 0.7);
          this.ruido(0, 0.06, 1800 + (n || 0) * 700, 0.35);
        } else if (nome === "abrir") {
          this.ruido(0, 0.45, 300, 0.5, 3200);
          [523.25, 659.25, 783.99, 1046.5].forEach(function (f, i) { Som.tom("triangle", f, 0, 0.08 + i * 0.07, 0.35, 0.35); });
        } else if (nome === "conta") {
          this.tom("triangle", 1200 + (n || 0) * 25, 0, 0, 0.05, 0.12);
        } else if (nome === "moeda") {
          this.tom("square", 1318.5, 0, 0, 0.05, 0.08);
          this.tom("square", 1760, 0, 0.05, 0.09, 0.08);
        }
      } catch (e) { /* som é enfeite: nunca atrapalha */ }
    }
  };

  /* ---------------------------------------------------------------- o confete (canvas com limite) */
  function Confete(fundo) {
    var cv = el("canvas", "bau-confete");
    cv.setAttribute("aria-hidden", "true");
    fundo.appendChild(cv);
    var ctx = cv.getContext("2d");
    var dpr = Math.min(2, window.devicePixelRatio || 1);
    var lista = [], rodando = false, ultimo = 0, LIMITE = 160;
    function medir() {
      cv.width = Math.round(innerWidth * dpr);
      cv.height = Math.round(innerHeight * dpr);
    }
    medir();
    window.addEventListener("resize", medir);
    function quadro(t) {
      var dt = Math.min(0.05, ultimo ? (t - ultimo) / 1000 : 0.016);
      ultimo = t;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, innerWidth, innerHeight);
      for (var i = lista.length - 1; i >= 0; i--) {
        var p = lista[i];
        p.vida -= dt;
        if (p.vida <= 0 || p.y > innerHeight + 30) { lista.splice(i, 1); continue; }
        p.vx *= (1 - p.arrasto * dt); p.vy = p.vy * (1 - p.arrasto * dt) + p.g * dt;
        p.x += p.vx * dt; p.y += p.vy * dt; p.giro += p.vg * dt;
        ctx.globalAlpha = Math.min(1, p.vida / 0.4);
        ctx.fillStyle = p.cor;
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.giro);
        if (p.forma === 0) ctx.fillRect(-p.t, -p.t * 0.45, p.t * 2, p.t * 0.9);
        else if (p.forma === 1) { ctx.beginPath(); ctx.arc(0, 0, p.t * 0.6, 0, 6.283); ctx.fill(); }
        else { /* a faísca da marca */
          var s = p.t;
          ctx.beginPath(); ctx.moveTo(0, -s); ctx.quadraticCurveTo(0, 0, s, 0); ctx.quadraticCurveTo(0, 0, 0, s);
          ctx.quadraticCurveTo(0, 0, -s, 0); ctx.quadraticCurveTo(0, 0, 0, -s); ctx.fill();
        }
        ctx.restore();
      }
      ctx.globalAlpha = 1;
      if (lista.length) requestAnimationFrame(quadro);
      else { rodando = false; ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, cv.width, cv.height); }
    }
    return {
      soltar: function (x, y, qtd, forca, cores, faiscas) {
        if (REDUZIDO) return;
        qtd = Math.min(qtd, LIMITE - lista.length);
        for (var i = 0; i < qtd; i++) {
          var ang = -Math.PI / 2 + (Math.random() - 0.5) * Math.PI * (forca > 600 ? 1.25 : 2);
          var v = forca * (0.45 + Math.random() * 0.6);
          lista.push({
            x: x + (Math.random() - 0.5) * 40, y: y, vx: Math.cos(ang) * v, vy: Math.sin(ang) * v,
            g: forca > 600 ? 900 : 500, arrasto: forca > 600 ? 1.4 : 3, giro: Math.random() * 6, vg: (Math.random() - 0.5) * 14,
            t: 3 + Math.random() * 4, forma: faiscas && Math.random() < 0.35 ? 2 : (Math.random() < 0.6 ? 0 : 1),
            cor: cores[(Math.random() * cores.length) | 0], vida: forca > 600 ? 2.2 + Math.random() * 1.2 : 0.6 + Math.random() * 0.4
          });
        }
        if (!rodando && lista.length) { rodando = true; ultimo = 0; requestAnimationFrame(quadro); }
      },
      parar: function () { lista.length = 0; window.removeEventListener("resize", medir); }
    };
  }

  /* ---------------------------------------------------------------- utilidades da animação */
  function animar(no, quadros, opcoes) {
    if (REDUZIDO || !no || !no.animate) return { finished: Promise.resolve(), cancel: function () {} };
    var a = no.animate(quadros, opcoes);
    if (!a.finished) a.finished = new Promise(function (ok) { a.onfinish = ok; });
    return a;
  }
  function esperar(ms) { return new Promise(function (ok) { setTimeout(ok, REDUZIDO ? 0 : ms); }); }
  function contar(no, de, ate, ms, prefixo, aoPassar) {
    return new Promise(function (ok) {
      if (REDUZIDO || ate === de) { no.textContent = (prefixo || "") + numero(ate); ok(); return; }
      var t0 = performance.now(), ultimoN = de;
      (function passo(t) {
        var k = Math.min(1, (t - t0) / ms), e = 1 - Math.pow(1 - k, 3);
        var n = Math.round(de + (ate - de) * e);
        if (n !== ultimoN) { ultimoN = n; no.textContent = (prefixo || "") + numero(n); if (aoPassar) aoPassar(n); }
        if (k < 1) requestAnimationFrame(passo); else ok();
      })(t0);
    });
  }
  function centro(no) { var r = no.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2, r: r }; }

  /* ---------------------------------------------------------------- o baú na tela */
  function mostrar(pronto, total) {
    var versao = VERSOES[(Math.max(1, pronto.numero) - 1) % VERSOES.length];
    var p = R.janela({
      tipo: "presente",
      classe: "rj-cartao--bau",
      classeFundo: "rj-fundo--bau " + versao.classe,
      kicker: versao.nome + " · presente " + pronto.numero + " de " + total,
      titulo: "Você ganhou um baú!",
      sub: R.util.duracao(pronto.minutos) + " de jogo hoje.",
      aoFechar: function () { vivo = false; confete.parar(); }
    });
    var vivo = true;
    var fundo = p.fundo, cartao = p.cartao;
    var confete = Confete(fundo);
    /* o contorno do foco só para quem usa o teclado */
    fundo.addEventListener("keydown", function (e) { if (e.key === "Tab" || e.key === "Enter" || e.key === " ") fundo.classList.add("bau-teclado"); });

    /* o som: o botão no canto de cima, à esquerda */
    var botaoSom = el("button", "rj-fechar bau-som");
    botaoSom.type = "button";
    function pintarSom() {
      botaoSom.innerHTML = Som.ligado ? SOM_LIGADO : SOM_DESLIGADO;
      botaoSom.setAttribute("aria-label", Som.ligado ? "Desligar o som" : "Ligar o som");
      botaoSom.setAttribute("aria-pressed", Som.ligado ? "true" : "false");
    }
    pintarSom();
    botaoSom.addEventListener("click", function () { Som.trocar(); pintarSom(); });
    cartao.appendChild(botaoSom);

    var aoVivo = el("p", "bau-leitor");
    aoVivo.setAttribute("aria-live", "polite");
    aoVivo.setAttribute("role", "status");
    cartao.appendChild(aoVivo);
    function falar(texto) { aoVivo.textContent = ""; setTimeout(function () { aoVivo.textContent = texto; }, 60); }

    /* a cena: aura, raios, o baú (queda > tremida > svg), a sombra e a ficha do prêmio */
    var cena = el("div", "bau-cena");
    var aura = el("div", "bau-aura");
    var raiosNo = el("div", "bau-raios");
    raiosNo.innerHTML = raios();
    var sombra = el("div", "bau-sombra");
    var queda = el("div", "bau-queda");
    var botao = el("button", "bau-botao");
    botao.type = "button";
    botao.setAttribute("aria-label", TOQUES > 1 ? "Abrir o baú: toque " + TOQUES + " vezes" : "Abrir o baú");
    var treme = el("div", "bau-treme");
    treme.innerHTML = arteDoBau();
    botao.appendChild(treme);
    queda.appendChild(botao);
    var ficha = el("div", "bau-ficha");
    ficha.innerHTML = fichaColorida("bauFicha");
    ficha.hidden = true;
    var flash = el("div", "bau-flash");
    cena.appendChild(aura); cena.appendChild(raiosNo); cena.appendChild(sombra); cena.appendChild(queda); cena.appendChild(ficha);
    cartao.appendChild(cena);
    fundo.appendChild(flash);

    var dica = el("div", "bau-dica");
    var dicaTexto = el("span", "bau-dica-texto", TOQUES > 1 ? "Toque para abrir" : "Toque no baú para abrir");
    var pontinhos = el("span", "bau-pontinhos");
    pontinhos.setAttribute("aria-hidden", "true");
    for (var i = 0; i < TOQUES; i++) pontinhos.appendChild(el("i"));
    dica.appendChild(dicaTexto);
    if (TOQUES > 1) dica.appendChild(pontinhos);
    var pe = el("div", "bau-pe");
    pe.appendChild(dica);
    cartao.appendChild(pe);

    var resultado = el("div", "rj-resultado bau-resultado");
    resultado.hidden = true;
    pe.appendChild(resultado);

    var svg = treme.querySelector(".bau-svg");
    var tampa = svg.querySelector(".bau-tampa");
    var fresta = svg.querySelector(".bau-fresta");
    var rachas = svg.querySelectorAll(".bau-rachas");

    /* 1) A ENTRADA: cai no centro, quica, a sombra cresce */
    var entrou;
    if (REDUZIDO) entrou = Promise.resolve();
    else {
      entrou = animar(queda, [
        { transform: "translateY(-120vh) scale(.9)", offset: 0 },
        { transform: "translateY(0) scale(1.12, .82)", offset: 0.5, easing: "ease-out" },
        { transform: "translateY(-16%) scale(.96, 1.06)", offset: 0.68, easing: "ease-in" },
        { transform: "translateY(0) scale(1.06, .92)", offset: 0.84, easing: "ease-out" },
        { transform: "translateY(0) scale(1)", offset: 1 }
      ], { duration: 950, easing: "cubic-bezier(.55,0,1,.45)", fill: "backwards" }).finished;
      animar(sombra, [
        { transform: "scale(.2)", opacity: 0, offset: 0 },
        { transform: "scale(1.1)", opacity: 1, offset: 0.5 },
        { transform: "scale(.8)", opacity: 0.7, offset: 0.68 },
        { transform: "scale(1)", opacity: 1, offset: 1 }
      ], { duration: 950, fill: "backwards" });
      [p.titulo, p.sub, cartao.querySelector(".rj-kicker"), dica].forEach(function (n, k) {
        if (n) animar(n, [{ opacity: 0, transform: "translateY(10px)" }, { opacity: 1, transform: "none" }], { duration: 320, delay: 380 + k * 70, fill: "backwards", easing: "ease-out" });
      });
    }
    /* 2) A ESPERA: balança e o brilho pulsa (CSS, só enquanto espera) */
    entrou.then(function () { if (vivo) cena.classList.add("bau-esperando"); });
    falar("Você ganhou um baú de presente pelo tempo de jogo. " + (TOQUES > 1 ? "Toque nele " + TOQUES + " vezes para abrir." : "Toque nele para abrir."));
    /* o foco vai ao baú (teclado e leitor de tela); no toque, não acende o contorno à toa */
    var TOQUE = !!(window.matchMedia && window.matchMedia("(pointer: coarse)").matches);
    function focar(n) { if (!n) return; try { n.focus({ preventScroll: true, focusVisible: !TOQUE }); } catch (e) { /* ok */ } }
    setTimeout(function () { focar(TOQUE ? cartao.querySelector(".rj-fechar") : botao); if (TOQUE && document.activeElement) document.activeElement.blur(); }, REDUZIDO ? 30 : 900);

    /* 3) OS TOQUES: mais tremida e mais luz a cada um */
    var toques = 0, abrindo = false;
    botao.addEventListener("click", function () {
      if (abrindo || !vivo) return;
      Som.acordar();
      toques++;
      Array.prototype.forEach.call(pontinhos.children, function (n, k) { n.classList.toggle("feito", k < toques); });
      if (toques < TOQUES) {
        var forca = toques; /* 1, 2 */
        cena.classList.add("bau-toque-" + toques);
        Som.tocar("toque", toques);
        animar(treme, [
          { transform: "none" },
          { transform: "translateX(" + (-4 * forca) + "px) rotate(" + (-4 * forca) + "deg) scale(1.04)" },
          { transform: "translateX(" + (4 * forca) + "px) rotate(" + (4 * forca) + "deg) scale(1.04)" },
          { transform: "translateX(" + (-3 * forca) + "px) rotate(" + (-2 * forca) + "deg)" },
          { transform: "none" }
        ], { duration: 260 + forca * 60, easing: "ease-out" });
        rachas[toques - 1].classList.add("aceso");
        var c = centro(svg);
        confete.soltar(c.x, c.r.top + c.r.height * 0.45, 8 + toques * 8, 260 + toques * 80, ["#fff6c8", getCor(), "#ffd23f"], true);
        var faltam = TOQUES - toques;
        dicaTexto.textContent = faltam === 1 ? "Mais um toque!" : "Mais " + faltam + " toques!";
        falar(dicaTexto.textContent);
        return;
      }
      abrindo = true;
      abrirDeVez();
    });

    function getCor() { return getComputedStyle(fundo).getPropertyValue("--bau-luz").trim() || "#3fd0ff"; }

    /* 4) A ABERTURA */
    function abrirDeVez() {
      cena.classList.remove("bau-esperando");
      rachas[rachas.length - 1].classList.add("aceso");
      botao.setAttribute("aria-busy", "true");
      var pedido = R.config.logado ? U.postar(R.config.urls.abrir) : Promise.resolve({ status: 0, dados: { visitante: true } });
      var carga = animar(treme, [
        { transform: "none" }, { transform: "translateX(-7px) rotate(-7deg) scale(1.08,.94)" },
        { transform: "translateX(7px) rotate(7deg) scale(1.1,.92)" }, { transform: "translateX(-6px) rotate(-5deg) scale(1.12,.9)" },
        { transform: "translateX(5px) rotate(4deg) scale(1.14,.88)" }, { transform: "scale(.96,1.08)" }
      ], { duration: 520, easing: "ease-in" }).finished;
      Som.tocar("toque", 3);
      carga.then(function () {
        if (!vivo) return;
        cena.classList.add("bau-aberto");
        Som.tocar("abrir");
        animar(tampa, [
          { transform: "none", opacity: 1 },
          { transform: "translate(-30px,-150px) rotate(-38deg)", opacity: 1, offset: 0.6 },
          { transform: "translate(-60px,-210px) rotate(-70deg)", opacity: 0 }
        ], { duration: 760, easing: "cubic-bezier(.2,.7,.3,1)", fill: "forwards" });
        animar(treme, [{ transform: "scale(1.16,.84)" }, { transform: "scale(.94,1.06)" }, { transform: "none" }], { duration: 420, easing: "ease-out" });
        animar(flash, [{ opacity: 0 }, { opacity: 0.75, offset: 0.25 }, { opacity: 0 }], { duration: 520, easing: "ease-out" });
        animar(raiosNo, [{ opacity: 0, transform: "scale(.2)" }, { opacity: 1, transform: "scale(1)" }], { duration: 520, easing: "cubic-bezier(.2,.9,.3,1.2)", fill: "forwards" });
        fresta.style.opacity = "1";
        var c = centro(svg);
        confete.soltar(c.x, c.r.top + c.r.height * 0.42, 130, 820, CORES.concat([getCor()]), pronto.numero % 3 === 0);
        if (REDUZIDO) { tampa.style.transform = "translate(-30px,-60px) rotate(-30deg)"; tampa.style.opacity = "0"; raiosNo.style.opacity = "1"; }
      });
      Promise.all([pedido, carga.then(function () { return esperar(380); })]).then(function (tudo) {
        if (!vivo) return;
        var r = tudo[0], d = r.dados || {};
        if (d.visitante) { recompensa({ premio: { tipo: "pontos", pontos: pronto.pontos }, visitante: true }); return; }
        if (d.situacao) R.situacaoNova(d.situacao);
        if (!d.ok) {
          if (r.status === 403 && d.entrar) { R.convite(pronto); return; }
          R.fechar();
          U.avisar("alerta", "Presente", d.erro || "Não deu para abrir agora. Tente de novo em instantes.");
          return;
        }
        recompensa(d);
      }).catch(function () {
        if (!vivo) return;
        R.fechar();
        U.avisar("erro", "Sem conexão", "Não deu para abrir o presente agora. Confira a internet e toque de novo no presente.");
        R.situacaoNova(R.situacao);
      });
    }

    /* 5) A RECOMPENSA */
    function recompensa(d) {
      var premio = d.premio || {};
      var ehCupom = premio.tipo === "cupom";
      var pontos = Number(premio.pontos || 0);
      p.titulo.textContent = d.visitante ? "Olha o que tem no baú!" : "Baú aberto!";
      p.sub.textContent = "";
      p.sub.hidden = true;
      dica.hidden = true;
      botao.disabled = true;
      botao.removeAttribute("aria-busy");
      botao.setAttribute("aria-label", "Baú aberto");
      cena.classList.add("bau-revelado");
      if (ehCupom) ficha.classList.add("bau-ficha--cupom");
      ficha.hidden = false;
      /* a ficha sobe girando de dentro do baú */
      animar(ficha, [
        { transform: "translateY(70px) scale(.2) rotateY(0deg)", opacity: 0 },
        { transform: "translateY(-14px) scale(1.15) rotateY(540deg)", opacity: 1, offset: 0.7 },
        { transform: "translateY(0) scale(1) rotateY(720deg)", opacity: 1 }
      ], { duration: 900, easing: "cubic-bezier(.2,.8,.3,1)", fill: "backwards" });
      animar(queda, [{ transform: "none" }, { transform: "scale(.8)" }], { duration: 600, easing: "ease-out", fill: "forwards" });
      animar(sombra, [{ transform: "none" }, { transform: "scale(.8)" }], { duration: 600, easing: "ease-out", fill: "forwards" });
      if (REDUZIDO) { queda.style.transform = "scale(.8)"; sombra.style.transform = "scale(.8)"; }

      resultado.hidden = false;
      var linha = null, saldoNo = null, quadro = null;
      if (ehCupom) {
        var cupom = el("div", "rj-premio rj-premio--cupom");
        cupom.appendChild(el("span", "rj-premio-rotulo", "Cupom de " + premio.desconto + " de desconto"));
        var codigo = el("button", "rj-cupom", premio.cupom);
        codigo.type = "button";
        codigo.title = "Copiar o código";
        codigo.addEventListener("click", function () {
          try { navigator.clipboard.writeText(premio.cupom).then(function () { U.avisar("sucesso", "Código copiado", "Use no carrinho do site até " + premio.validade + "."); }); } catch (e) { /* sem área de transferência */ }
        });
        cupom.appendChild(codigo);
        cupom.appendChild(el("span", "rj-premio-nota", "Vale no carrinho do site até " + premio.validade + "."));
        resultado.appendChild(cupom);
      } else {
        linha = el("p", "rj-premio bau-mais");
        var b = el("b", "", "+0");
        linha.appendChild(b);
        linha.appendChild(el("small", "", pontos === 1 ? " ponto" : " pontos"));
        resultado.appendChild(linha);
      }
      if (d.visitante) {
        resultado.appendChild(el("p", "rj-proximo bau-convite-texto", "Esses pontos estão esperando por você. Entre ou crie sua conta grátis para guardar este e os próximos presentes."));
      } else {
        quadro = R.quadroDoSaldo(Math.max(0, Number(d.saldo || 0) - pontos));
        saldoNo = quadro.querySelector(".rj-saldo-numero");
        resultado.appendChild(quadro);
      }
      var prox = d.visitante ? "" : R.textoDoProximo(d.situacao);
      var proxNo = prox ? el("p", "rj-proximo", prox) : null;
      if (proxNo) resultado.appendChild(proxNo);
      var acoes = d.visitante
        ? R.botoes([{ rotulo: "Criar conta grátis", forte: true, url: R.config.urls.criar }, { rotulo: "Já tenho conta", url: R.config.urls.entrar }])
        : (d.situacao && d.situacao.pronto
          ? R.botoes([{ rotulo: "Abrir o próximo", forte: true, aoClicar: function () { R.mostrarPresente(d.situacao.pronto, d.situacao.total); } }, { rotulo: "Depois", aoClicar: R.fechar }])
          : R.botoes([{ rotulo: "Continuar jogando", forte: true, aoClicar: R.fechar }]));
      resultado.appendChild(acoes);
      var tardios = [quadro, proxNo, acoes].filter(Boolean);
      tardios.forEach(function (n) { n.style.opacity = REDUZIDO ? "" : "0"; });
      if (linha) animar(linha, [{ opacity: 0, transform: "scale(.6)" }, { opacity: 1, transform: "scale(1.08)", offset: 0.7 }, { opacity: 1, transform: "none" }], { duration: 420, delay: 500, easing: "ease-out", fill: "backwards" });

      var anuncio = d.visitante
        ? "No baú: " + numero(pontos) + " pontos. Entre ou crie sua conta para guardar."
        : (ehCupom ? "Você ganhou um cupom de " + premio.desconto + " de desconto: " + premio.cupom + "." : "Você ganhou " + numero(pontos) + " pontos.") +
          " Sua pontuação agora: " + numero(d.saldo) + " pontos.";
      falar(anuncio);
      if (!d.visitante) {
        document.dispatchEvent(new CustomEvent("ls-pontos", { detail: { saldo: d.saldo, ganhou: pontos, origem: "presente" } }));
        R.atualizarBotao();
      }

      function mostrarTardios() {
        tardios.forEach(function (n, k) {
          n.style.opacity = "";
          animar(n, [{ opacity: 0, transform: "translateY(12px)" }, { opacity: 1, transform: "none" }], { duration: 300, delay: k * 90, easing: "ease-out", fill: "backwards" });
        });
        setTimeout(function () { if (!TOQUE) focar(acoes.querySelector(".rj-botao--forte")); }, REDUZIDO ? 0 : 320);
      }

      if (!linha) { esperar(700).then(mostrarTardios); return; }
      var tick = 0;
      esperar(520).then(function () {
        return contar(linha.querySelector("b"), 0, pontos, 700, "+", function () { if (++tick % 2) Som.tocar("conta", tick); });
      }).then(function () {
        if (!vivo) return;
        if (d.visitante || !quadro) { mostrarTardios(); return; }
        /* 6) as moedinhas voam até o saldo */
        quadro.style.opacity = "";
        animar(quadro, [{ opacity: 0, transform: "translateY(12px)" }, { opacity: 1, transform: "none" }], { duration: 260, easing: "ease-out" });
        return esperar(240).then(function () { return voarMoedas(quadro, saldoNo, Math.max(0, Number(d.saldo) - pontos), Number(d.saldo)); }).then(function () {
          tardios = tardios.filter(function (n) { return n !== quadro; });
          mostrarTardios();
        });
      });
    }

    function voarMoedas(quadro, saldoNo, de, ate) {
      if (REDUZIDO) { saldoNo.textContent = numero(ate); return Promise.resolve(); }
      var origem = centro(ficha), alvo = centro(saldoNo);
      var N = 7, chegaram = 0, passo = (ate - de) / N;
      var camada = el("div", "bau-moedas");
      camada.setAttribute("aria-hidden", "true");
      fundo.appendChild(camada);
      var feitos = [];
      for (var k = 0; k < N; k++) {
        (function (k) {
          var m = el("span", "bau-moeda");
          m.innerHTML = fichaColorida("bauMoeda" + k);
          m.style.left = (origem.x - 14) + "px";
          m.style.top = (origem.y - 14) + "px";
          camada.appendChild(m);
          var dx = alvo.x - origem.x, dy = alvo.y - origem.y, lado = (k % 2 ? 1 : -1) * (30 + k * 9);
          var a = m.animate([
            { transform: "translate(0,0) scale(.4)", opacity: 0 },
            { transform: "translate(" + (dx * 0.35 + lado) + "px," + (dy * 0.2 - 50) + "px) scale(1.1)", opacity: 1, offset: 0.4 },
            { transform: "translate(" + dx + "px," + dy + "px) scale(.6)", opacity: 1 }
          ], { duration: 620, delay: k * 85, easing: "cubic-bezier(.45,0,.55,1)", fill: "both" });
          feitos.push(new Promise(function (ok) {
            a.onfinish = function () {
              m.remove();
              chegaram++;
              saldoNo.textContent = numero(chegaram === N ? ate : Math.round(de + passo * chegaram));
              Som.tocar("moeda");
              quadro.animate([{ transform: "scale(1)" }, { transform: "scale(1.06)" }, { transform: "scale(1)" }], { duration: 160 });
              ok();
            };
          }));
        })(k);
      }
      return Promise.all(feitos).then(function () {
        camada.remove();
        animar(saldoNo, [{ transform: "scale(1)" }, { transform: "scale(1.18)" }, { transform: "scale(1)" }], { duration: 300, easing: "ease-out" });
      });
    }
    return p;
  }

  window.LSBau = { mostrar: mostrar, reduzido: REDUZIDO, toques: TOQUES, ficha: fichaColorida };
  document.dispatchEvent(new CustomEvent("ls-bau-pronto"));
})();
