/* ======================================================================
   A PÁGINA DE UM JOGO QUE A EQUIPE SUBIU (JogoCadastrado).

   O jogo só baixa quando a pessoa toca em "Jogar": aí nasce um quadro
   isolado (iframe com sandbox), que roda o jogo sem enxergar o resto do
   site -- não lê os cookies, o conteúdo da página nem o login. A tela
   cheia vale para o quadro inteiro.
   ====================================================================== */
(function () {
  "use strict";
  const palco = document.querySelector("[data-jogo]");
  if (!palco) return;
  const capa = palco.querySelector("[data-jogo-capa]");
  const botao = palco.querySelector("[data-jogo-jogar]");
  const src = palco.dataset.jogoSrc;
  if (!src || !botao) return;

  /* JOGO NA HORA (jogo-guardado.js). Enquanto a pessoa lê a página, o jogo já
     vai sendo guardado no aparelho; ao tocar em Jogar, o quadro abre o que está
     guardado. Jogo grande (disco de PS1) não começa sozinho -- seria gastar o
     plano de dados de quem só passou pela página: ele baixa no toque e fica
     guardado para a próxima vez. */
  const PREPARO_AUTOMATICO = 120 * 1048576;
  const aviso = palco.querySelector("[data-jogo-preparo]");
  const arquivosBruto = document.getElementById("jogoArquivos");
  let preparo = null;
  let quadroDoJogo = null;

  function mb(bytes) {
    return bytes >= 1048576 ? (bytes / 1048576).toFixed(bytes >= 10485760 ? 0 : 1).replace(".", ",") + " MB" : Math.max(1, Math.round(bytes / 1024)) + " KB";
  }
  function avisar(texto) {
    if (!aviso) return;
    aviso.textContent = texto;
    aviso.hidden = !texto;
  }

  /* O emulador e o núcleo do console, adiantados -- só na primeira vez: depois
     disso o próprio emulador guarda o núcleo no aparelho, e baixar de novo a
     cada visita seria gastar dados à toa. A versão do núcleo segue a do
     emulador: sem WebGL 2 ele usa a "legacy". */
  function preCarregarEmulador(info) {
    if (!info || !info.dados) return;
    const marca = "ls-emulador-" + (info.nucleo || "base");
    try { if (localStorage.getItem(marca)) return; } catch (e) { /* sem armazenamento: adianta mesmo assim */ }
    let webgl2 = false;
    try { webgl2 = !!document.createElement("canvas").getContext("webgl2"); } catch (e) { webgl2 = false; }
    const lista = ["loader.js", "emulator.min.js", "emulator.min.css"];
    // o nome do núcleo segue o do emulador: "-thread" (PSP, DOS) e "-legacy" (sem WebGL 2)
    // o mesmo arquivo que o emulador vai pedir: WebGL 2 só no núcleo que abre nele (info.webgl2,
    // do relatório do núcleo); os outros vão na "legacy" mesmo com WebGL 2 (LEIA-ME-V10, seção 189)
    if (info.nucleo) lista.push("cores/" + info.nucleo + (info.threads ? "-thread" : "") + (webgl2 && info.webgl2 ? "" : "-legacy") + "-wasm.data");
    (info.extras || []).forEach(function (extra) { lista.push(extra); });
    lista.forEach(function (arquivo) {
      const link = document.createElement("link");
      link.rel = "prefetch";
      link.href = info.dados + arquivo;
      document.head.appendChild(link);
    });
    botao.addEventListener("click", function () {
      try { localStorage.setItem(marca, "1"); } catch (e) { /* nada */ }
    }, { once: true });
  }

  function prepararJogo() {
    const guardado = window.LSJogoGuardado;
    if (!arquivosBruto || !guardado || !guardado.disponivel) return;
    let preparoDoServidor;
    try { preparoDoServidor = JSON.parse(arquivosBruto.textContent || "{}"); } catch (e) { return; }
    const dados = preparoDoServidor.config || {};
    preCarregarEmulador(preparoDoServidor);
    const semEndereco = dados.arquivos || [];
    const passe = window.LSPasse;
    if (!semEndereco.length || !passe) return;
    const total = semEndereco.reduce(function (t, i) { return t + i.tamanho; }, 0);
    const economia = navigator.connection && navigator.connection.saveData;
    // de onde baixar não vem na página (core/escudo_jogos.py): a lista guardada no aparelho,
    // ou o passe (a prova de trabalho) quando o jogo é pequeno e vai ser preparado agora
    const guardada = passe.lerLista(dados.jogo);
    let itens = null;
    try { itens = guardada ? passe.juntar(semEndereco, guardada) : null; } catch (e) { itens = null; }
    const faltando = itens ? guardado.quantoFalta(itens) : Promise.resolve(total);
    faltando.then(function (falta) {
      if (!falta) { avisar("Já está no aparelho: abre na hora."); return; }
      if (falta > PREPARO_AUTOMATICO || economia) {
        avisar("Na primeira vez baixa " + mb(falta) + "; depois fica guardado e abre na hora.");
        return;
      }
      const controle = typeof AbortController !== "undefined" ? new AbortController() : null;
      preparo = controle;
      avisar("Preparando o jogo…");
      passe.pegar(dados.passe, dados.jogo).then(function (lista) {
        return guardado.preparar(dados.jogo, passe.juntar(semEndereco, lista), function (feito) {
          avisar("Preparando o jogo: " + Math.min(99, Math.floor(feito / total * 100)) + "%");
        }, controle && controle.signal);
      }).then(function (r) {
        preparo = null;
        avisar(r && r.guardado ? "Pronto: abre na hora." : "");
      }, function () { preparo = null; avisar(""); });
    });
  }
  if (arquivosBruto) {
    // depois que a página terminou de abrir, para não disputar a rede com ela
    const comecar = function () { setTimeout(prepararJogo, 400); };
    if (document.readyState === "complete") comecar(); else window.addEventListener("load", comecar, { once: true });
  }

  /* "Jogados recentemente", na biblioteca (/jogos/): o aparelho anota quando cada jogo abriu. */
  function lembrarNaBiblioteca() {
    try {
      const chave = "ls-biblioteca-recentes";
      const lista = JSON.parse(localStorage.getItem(chave) || "{}") || {};
      lista[palco.dataset.jogoSlug] = Date.now();
      const ordem = Object.keys(lista).sort(function (a, b) { return lista[b] - lista[a]; }).slice(0, 30);
      const curta = {};
      ordem.forEach(function (s) { curta[s] = lista[s]; });
      localStorage.setItem(chave, JSON.stringify(curta));
    } catch (e) { /* sem armazenamento: a biblioteca só não mostra */ }
  }

  /* ======================================================================
     UM TOQUE EM JOGAR = O JOGO EM TELA CHEIA (LEIA-ME-V10, seção 187)

     A tela cheia é pedida NO PRÓPRIO TOQUE, antes de perguntar qualquer coisa
     ao site: depois de esperar uma resposta, o navegador já não deixa. Ela vale
     para a página inteira (o palco ocupa a tela por CSS, .jc-palco--cheio), e
     por isso os avisos do site (o presente ganho, o anúncio, a ficha) continuam
     aparecendo por cima do jogo. Sem a API (o Safari do iPhone), o mesmo CSS
     faz a "tela inteira". Esc, o voltar do celular ou "Sair da tela cheia":
     o jogo volta para o lugar dele na página, sem parar.
     ====================================================================== */
  const raiz = document.documentElement;
  const corpo = document.body;
  // DENTRO DO APP (o launcher /jogos/ abre esta página num quadro): a tela cheia é a do app inteiro
  let appPai = null;
  try { if (window.self !== window.top && window.parent.LSApp) appPai = window.parent.LSApp; } catch (e) { appPai = null; }
  const temApi = !!(raiz.requestFullscreen || raiz.webkitRequestFullscreen);
  function apiEmCheia() { return !!(document.fullscreenElement || document.webkitFullscreenElement); }
  function emCheio() { return palco.classList.contains("jc-palco--cheio"); }
  function emPe() { return palco.classList.contains("jc-palco--retrato"); }
  function appEmCheia() { try { return !!(appPai && appPai.emTelaCheia()); } catch (e) { return false; } }

  // em tela cheia no celular, deita (ou levanta) a tela conforme o jogo
  function girarTela() {
    const orientacao = screen.orientation;
    if (!orientacao || !orientacao.lock) return;
    const deitado = palco.classList.contains("jc-palco--paisagem") || palco.classList.contains("jc-palco--largo");
    if (!deitado && !emPe()) return;
    orientacao.lock(deitado ? "landscape" : "portrait").catch(function () {});
  }
  function soltarGiro() {
    try { if (screen.orientation && screen.orientation.unlock) screen.orientation.unlock(); } catch (e) { /* nada */ }
  }
  function pedirApi() {
    if (appPai) { try { appPai.pedirTelaCheia(emPe()); } catch (e) { /* o app segue como está */ } return; }
    if (!temApi || apiEmCheia()) return;
    try {
      const pedido = raiz.requestFullscreen ? raiz.requestFullscreen({ navigationUI: "hide" }) : raiz.webkitRequestFullscreen();
      Promise.resolve(pedido).then(girarTela, function () { /* recusou: fica a tela inteira do CSS */ });
    } catch (e) { /* idem */ }
  }
  /* O RESTO DA PÁGINA DORME ENQUANTO O JOGO COBRE A TELA (LEIA-ME-V10, seção 189). Por baixo
     do palco a página inteira continuava viva: o topo fixo com o desfoque (backdrop-filter), o
     brilho das fotos que ainda não chegaram, os carrosséis trocando foto, as animações sem fim.
     Ninguém via -- o jogo está por cima --, mas o aparelho desenhava tudo a cada quadro, no
     mesmo processo do jogo. Aqui tudo o que fica ATRÁS do palco sai da pintura (visibility) e
     as animações param; o que fica POR CIMA (os presentes, os avisos, o anúncio premiado, as
     janelas) continua. Ao sair da tela cheia, volta tudo como estava. */
  const Z_DO_PALCO = 2600;
  let dormindo = [];
  function ficaPorCima(el) {
    if (el.tagName === "DIALOG" || el.hasAttribute("popover")) return true;
    // as falas para o leitor de tela (role status/alert): escondidas, ele não lê mais os avisos
    if (el.hasAttribute("aria-live") || /^(status|alert)$/.test(el.getAttribute("role") || "")) return true;
    const estilo = getComputedStyle(el);
    return estilo.position === "fixed" && (parseInt(estilo.zIndex, 10) || 0) >= Z_DO_PALCO;
  }
  function dormirResto(ligar) {
    dormindo.forEach(function (el) { el.classList.remove("ls-fora-do-jogo"); });
    dormindo = [];
    raiz.classList.toggle("ls-jogando", !!ligar);
    if (!ligar) return;
    let atual = palco;
    while (atual && atual !== corpo && atual.parentElement) {
      const pai = atual.parentElement;
      Array.prototype.forEach.call(pai.children, function (irmao) {
        if (irmao === atual || /^(SCRIPT|STYLE|LINK|TEMPLATE|NOSCRIPT)$/.test(irmao.tagName)) return;
        if (ficaPorCima(irmao)) return;
        irmao.classList.add("ls-fora-do-jogo");
        dormindo.push(irmao);
      });
      atual = pai;
    }
  }
  let comHistoria = false;
  function entrarCheio() {
    pedirApi();
    if (emCheio()) return;
    palco.classList.add("jc-palco--cheio");
    corpo.classList.add("jc-cheio");
    dormirResto(true);
    // sem a API (iPhone), o gesto de voltar sai da tela inteira em vez de sair da página
    if (!temApi && !appPai) {
      try { history.pushState({ jcCheio: true }, "", location.href); comHistoria = true; } catch (e) { comHistoria = false; }
    }
    desenharMenu();
  }
  function sairCheio(daHistoria) {
    const estava = emCheio();
    palco.classList.remove("jc-palco--cheio");
    corpo.classList.remove("jc-cheio");
    dormirResto(false);
    if (appPai) {
      // no app, o palco só deixa de cobrir a página quando o jogo fecha: aqui sai a tela cheia do app
      if (appEmCheia()) { try { appPai.telaCheia(emPe()); } catch (e) { /* segue */ } }
    } else if (apiEmCheia()) {
      try { (document.exitFullscreen || document.webkitExitFullscreen).call(document); } catch (e) { /* segue */ }
    }
    soltarGiro();
    if (comHistoria && !daHistoria) { comHistoria = false; try { history.back(); } catch (e) { /* segue */ } }
    comHistoria = daHistoria ? false : comHistoria;
    if (estava) {
      desenharMenu();
      // o jogo volta para a página: o palco fica à vista, abaixo do topo fixo do site
      if (!appPai) setTimeout(function () {
        try { palco.scrollIntoView({ block: "start", behavior: "instant" }); } catch (e) { palco.scrollIntoView(true); }
      }, 140);
    }
  }
  let apiLigada = false;
  function aoMudarApi() {
    if (apiEmCheia()) apiLigada = true;
    else if (apiLigada) {
      apiLigada = false;
      // Esc ou o voltar do celular: o jogo volta para a página (continua rodando)
      if (emCheio() && !appPai) sairCheio();
    }
    desenharMenu();
  }
  document.addEventListener("fullscreenchange", aoMudarApi);
  document.addEventListener("webkitfullscreenchange", aoMudarApi);
  if (appPai && appPai.documento) {
    appPai.documento.addEventListener("fullscreenchange", desenharMenu);
    appPai.documento.addEventListener("webkitfullscreenchange", desenharMenu);
    window.addEventListener("pagehide", function () {
      appPai.documento.removeEventListener("fullscreenchange", desenharMenu);
      appPai.documento.removeEventListener("webkitfullscreenchange", desenharMenu);
    });
  }
  window.addEventListener("popstate", function () { if (comHistoria && emCheio()) { comHistoria = false; sairCheio(true); } });

  /* ======================================================================
     O MENU DO JOGO: um botão pequeno no canto, que esmaece sozinho depois de
     uns segundos (e acende de novo ao mexer o mouse ou tocar nele). As opções
     só abrem quando a pessoa pede, num menu curto. Nada abre sozinho.
     ====================================================================== */
  const botaoMais = palco.querySelector("[data-jogo-mais]");
  const menu = palco.querySelector("[data-jogo-menu]");
  const itemCheia = menu && menu.querySelector("[data-jogo-tela-cheia]");
  const itemPresentes = menu && menu.querySelector("[data-jogo-presentes]");
  const botaoComandos = menu && menu.querySelector("[data-jogo-comandos-botao]");
  const painelComandos = palco.querySelector("[data-jogo-comandos-painel]");
  // o fundo do menu: um toque fora dele (também em cima do jogo, que é outro documento) fecha
  const fundoMenu = document.createElement("div");
  fundoMenu.className = "jc-menu-fundo";
  fundoMenu.hidden = true;
  palco.appendChild(fundoMenu);
  let tempoQuieto = null;

  function acordar(tempo) {
    if (!botaoMais || botaoMais.hidden) return;
    botaoMais.classList.remove("is-quieto");
    clearTimeout(tempoQuieto);
    tempoQuieto = setTimeout(aquietar, tempo || 3000);
  }
  function aquietar() {
    if (!botaoMais) return;
    const ocupado = (menu && !menu.hidden) || (painelComandos && !painelComandos.hidden) ||
      botaoMais.matches(":hover") || document.activeElement === botaoMais;
    if (ocupado) { acordar(); return; }
    botaoMais.classList.add("is-quieto");
  }
  // o relógio da recompensa (relogio-jogos.js) fica acima do palco; no menu vai a linha dele
  function textoDoRelogio() {
    const relogio = document.querySelector(".rj-relogio");
    if (!relogio) return null;
    return Array.prototype.map.call(relogio.querySelectorAll(".rj-relogio-linha1, .rj-relogio-linha2"), function (n) {
      return n.textContent.trim();
    }).filter(Boolean).join(" · ");
  }
  function desenharMenu() {
    if (!menu) return;
    const cheia = appPai ? appEmCheia() : emCheio();
    if (itemCheia) {
      itemCheia.querySelector("[data-jogo-tela-cheia-texto]").textContent = cheia ? "Sair da tela cheia" : "Tela cheia";
      itemCheia.querySelector("i").className = cheia ? "fa-solid fa-compress" : "fa-solid fa-expand";
      // no app sem a API (iPhone), o app já ocupa a tela toda
      itemCheia.hidden = !!(appPai && !appPai.podeTelaCheia);
    }
    if (itemPresentes) {
      const texto = textoDoRelogio();
      itemPresentes.hidden = texto === null;
      itemPresentes.querySelector("[data-jogo-presentes-texto]").textContent = texto || "";
    }
  }
  function abrirMenu(abrir) {
    if (!menu || !botaoMais) return;
    menu.hidden = !abrir;
    fundoMenu.hidden = !abrir;
    botaoMais.setAttribute("aria-expanded", abrir ? "true" : "false");
    if (abrir) {
      mostrarComandos(false);
      desenharMenu();
      const primeiro = menu.querySelector("button:not([hidden])");
      if (primeiro) primeiro.focus({ preventScroll: true });
      acordar(60000);
    } else {
      acordar();
    }
  }
  function mostrarComandos(abrir) {
    if (!painelComandos) return;
    painelComandos.hidden = !abrir;
    if (botaoComandos) botaoComandos.setAttribute("aria-expanded", abrir ? "true" : "false");
    if (abrir) { const fechar = painelComandos.querySelector("[data-jogo-comandos-fechar]"); if (fechar) fechar.focus({ preventScroll: true }); }
    else if (quadroDoJogo) { try { quadroDoJogo.focus(); } catch (e) { /* nada */ } }
  }
  if (painelComandos) {
    painelComandos.querySelector("[data-jogo-comandos-fechar]").addEventListener("click", function () { mostrarComandos(false); acordar(); });
  }
  if (botaoMais && menu) {
    botaoMais.addEventListener("click", function () { abrirMenu(menu.hidden); });
    fundoMenu.addEventListener("click", function () { abrirMenu(false); });
    menu.addEventListener("click", function (e) {
      const item = e.target.closest("button");
      if (!item) return;
      abrirMenu(false);
      if (item === itemCheia) {
        if (appPai) Promise.resolve(appPai.telaCheia(emPe())).then(desenharMenu, desenharMenu);
        else if (emCheio()) sairCheio(); else entrarCheio();
      } else if (item === botaoComandos) {
        mostrarComandos(true);
      } else if (item === itemPresentes) {
        // a folha dos presentes abre por cima do jogo (ela fica acima do palco, também em tela cheia)
        const relogio = document.querySelector(".rj-relogio");
        if (relogio) relogio.click();
      } else if (item.hasAttribute("data-jogo-sair")) {
        fecharJogo();
      }
    });
    botaoMais.addEventListener("focus", function () { acordar(8000); });
    palco.addEventListener("mousemove", function () { if (quadroDoJogo) acordar(); }, { passive: true });
    document.addEventListener("keydown", function (e) {
      if (e.key !== "Escape") return;
      if (!menu.hidden) { abrirMenu(false); botaoMais.focus({ preventScroll: true }); }
      else if (painelComandos && !painelComandos.hidden) { mostrarComandos(false); acordar(); }
    });
  }

  /* Sair do jogo: o reprodutor guarda o ponto onde parou ("Continuar de onde parou"),
     o quadro sai, a tela cheia também, e a capa volta com o Jogar. No app, volta à biblioteca. */
  function fecharJogo() {
    abrirMenu(false);
    mostrarComandos(false);
    if (appPai) { try { appPai.fechar(); } catch (e) { /* segue */ } return; }
    sairCheio();
    let quadro = quadroDoJogo;
    quadroDoJogo = null;
    const tirar = function () { if (!quadro) return; quadro.src = "about:blank"; quadro.remove(); quadro = null; };
    let salvar = null;
    try { salvar = quadro && quadro.contentWindow && quadro.contentWindow.LSJogoSalvar; } catch (e) { salvar = null; }
    if (typeof salvar === "function") {
      setTimeout(tirar, 1500);
      try { Promise.resolve(salvar()).then(tirar, tirar); } catch (e) { tirar(); }
    } else {
      tirar();
    }
    palco.classList.remove("jc-palco--jogando");
    if (capa) capa.hidden = false;
    if (botaoMais) { botaoMais.hidden = true; botaoMais.classList.remove("is-quieto"); }
    botao.focus({ preventScroll: true });
  }

  /* A ponte do reprodutor (jogo-emulador.js): o console roda no quadro do palco, e o menu
     dele pede a tela cheia e o "Sair do jogo" a esta página (o mesmo jeito do launcher). */
  window.LSPalcoJogo = {
    pedirTelaCheia: function () { entrarCheio(); return Promise.resolve(); },
    telaCheia: function () {
      if (appPai) return Promise.resolve(appPai.telaCheia(emPe()));
      if (emCheio()) { sairCheio(); return Promise.resolve(false); }
      entrarCheio();
      return Promise.resolve(true);
    },
    emTelaCheia: function () { return appPai ? appEmCheia() : emCheio(); },
    podeTelaCheia: true,
    fechar: fecharJogo,
    documento: document,
  };

  function jogar() {
    // o toque manda: o preparo para, e o quadro continua do que já foi guardado
    if (preparo) { preparo.abort(); preparo = null; }
    lembrarNaBiblioteca();
    // PSP e DOS: o núcleo de várias linhas só roda numa página isolada, que não
    // pode estar num quadro -- o jogo abre na tela inteira (com "Voltar ao jogo")
    if (palco.dataset.jogoTelaPropria === "1") { location.assign(src); return; }
    const quadro = document.createElement("iframe");
    quadroDoJogo = quadro;
    quadro.className = "jc-quadro";
    // o jogo por ficha (seção 161): o endereço com o passe chega depois de usar a ficha (relogio-jogos.js)
    let srcAgora = palco.dataset.jogoSrc || src;
    quadro.title = palco.dataset.jogoTitulo || "Jogo";
    // o quadro roda o jogo, mas fica preso nele: sem acesso ao site.
    // "allow-same-origin" só para jogo de OUTRO endereço (Cloudinary, itch.io...):
    // ele guarda o progresso no próprio domínio. Um arquivo servido pelo
    // domínio do site, com scripts e mesma origem juntos, sairia da caixa.
    let deFora = false;
    let doEmulador = false;
    try {
      const alvo = new URL(srcAgora, location.href);
      deFora = alvo.origin !== location.origin;
      // o quadro do emulador é uma página do próprio site, só com o código
      // do emulador (nenhum .html enviado roda nela): pode ter a mesma
      // origem, para o jogo salvo ficar guardado no navegador
      doEmulador = palco.dataset.jogoEmulador === "1" && !deFora && /^\/jogos\/[a-z0-9-]+\/emulador\/$/.test(alvo.pathname);
    } catch (e) { deFora = false; }
    // o reprodutor já começa sozinho: quem tocou em Jogar aqui não toca de novo lá dentro
    if (doEmulador) srcAgora += (srcAgora.indexOf("?") === -1 ? "?" : "&") + "jogar=1";
    quadro.src = srcAgora;
    // (a tela cheia vem do atributo "allow" abaixo: "allow-fullscreen" não é permissão de sandbox)
    const permissoes = ["allow-scripts", "allow-pointer-lock", "allow-orientation-lock"];
    if (deFora || doEmulador) permissoes.push("allow-same-origin");
    // o convite de cadastro do reprodutor (jogada grátis) abre a página de criar conta, no toque
    if (doEmulador) permissoes.push("allow-top-navigation-by-user-activation");
    quadro.setAttribute("sandbox", permissoes.join(" "));
    quadro.setAttribute("allow", "autoplay; fullscreen; gamepad; accelerometer; gyroscope; clipboard-write");
    quadro.setAttribute("referrerpolicy", "no-referrer");
    quadro.setAttribute("loading", "eager");
    if (capa) capa.hidden = true;
    palco.insertBefore(quadro, palco.firstChild);
    palco.classList.add("jc-palco--jogando");
    // o console traz o menu dele (o do reprodutor, com Imagem, Salvar e o controle da tela)
    if (botaoMais) { botaoMais.hidden = doEmulador; if (!doEmulador) acordar(); }
    // "LAZER & SPORT GAMES apresenta": por cima do quadro, que já está carregando o
    // jogo por baixo -- a espera do carregamento vira abertura. O reprodutor do console
    // tem a abertura dele (com o progresso do download).
    const intro = window.LSIntroJogos;
    if (intro && !doEmulador) {
      intro.mostrar(palco, { titulo: palco.dataset.jogoTitulo || "", cor: palco.dataset.jogoCor || "", chave: "cadastrado:" + src,
        capa: palco.dataset.jogoArte || "" })
        .then(function () { if (quadroDoJogo === quadro) quadro.focus(); acordar(); });
    } else {
      quadro.focus();
    }
  }

  /* A JOGADA GRÁTIS. Sem conta são 2 jogadas no total, somando todos os jogos. O toque em
     Jogar avisa o site (/jogos/abriu/), que conta a partida do "Mais jogados" e diz se ainda
     há jogada grátis. Quem GASTA a jogada é quem começa o jogo de fato: aqui o jogo HTML (e
     ela dura até 5 minutos de jogo -- o site não vê o personagem morrer); o de console gasta
     no Jogar do próprio emulador, que abre depois deste. Sem jogada, vem o convite de
     cadastro. Se o site não responder logo (rede ruim), o jogo abre do mesmo jeito. */
  const abriuUrl = palco.dataset.jogoAbriu;
  const slug = palco.dataset.jogoSlug;
  const doConsole = palco.dataset.jogoEmulador === "1";
  const portao = document.querySelector("[data-jogo-portao]");
  const avisoGratis = document.querySelector("[data-jogo-gratis]");
  const ESPERA_MAXIMA = 2500;

  function csrf() {
    const achado = document.cookie.match(/(?:^|;\s*)csrftoken=([^;]*)/);
    return achado ? decodeURIComponent(achado[1]) : "";
  }
  function perguntar() {
    const livre = { liberado: true };
    if (!abriuUrl || !slug || !window.fetch) return Promise.resolve(livre);
    const pedido = fetch(abriuUrl, {
      method: "POST",
      credentials: "same-origin",
      headers: { "Content-Type": "application/json", "X-CSRFToken": csrf() },
      body: JSON.stringify({ jogo: slug, gastar: !doConsole, origem: doConsole ? "pagina" : "html" }),
    }).then(function (r) { return r.ok ? r.json() : livre; }).catch(function () { return livre; });
    const espera = new Promise(function (pronto) { setTimeout(function () { pronto(livre); }, ESPERA_MAXIMA); });
    return Promise.race([pedido, espera]);
  }

  function fecharPortao() {
    if (!portao || portao.hidden) return;
    portao.hidden = true;
    document.removeEventListener("keydown", teclaDoPortao);
    // no app, sem jogo para mostrar: volta à biblioteca
    if (appPai) { try { appPai.fechar(); } catch (e) { /* segue */ } return; }
    botao.focus();
  }
  function teclaDoPortao(evento) {
    if (evento.key === "Escape") fecharPortao();
  }
  function abrirPortao(titulo) {
    if (!portao) return;
    const cabeca = portao.querySelector("h2");
    if (cabeca) {
      if (!cabeca.dataset.original) cabeca.dataset.original = cabeca.textContent;
      cabeca.textContent = titulo || cabeca.dataset.original;
    }
    portao.hidden = false;
    const primeiro = portao.querySelector("a, button:not([data-jogo-portao-fechar])");
    if (primeiro) primeiro.focus();
    document.addEventListener("keydown", teclaDoPortao);
  }
  if (portao) {
    portao.querySelector("[data-jogo-portao-fechar]").addEventListener("click", fecharPortao);
    portao.addEventListener("click", function (evento) { if (evento.target === portao) fecharPortao(); });
  }
  // o aviso embaixo do jogo: quantas jogadas grátis sobram
  function mostrarAvisoGratis(resposta) {
    if (!avisoGratis || !resposta || !resposta.visitante) return;
    const texto = avisoGratis.querySelector("[data-jogo-gratis-texto]");
    if (texto) {
      const minutos = resposta.segundos ? Math.round(resposta.segundos / 60) : 5;
      texto.textContent = doConsole
        ? "Sem conta, são " + resposta.limite + " jogadas grátis de até " + minutos + " minutos, somando todos os jogos."
        : resposta.restantes === 0
          ? "Esta é a sua última jogada grátis (até " + minutos + " minutos)."
          : "Jogada grátis: até " + minutos + " minutos. Sobra " + resposta.restantes + " de " + resposta.limite + ".";
    }
    avisoGratis.hidden = false;
  }
  // o tempo da jogada grátis do jogo HTML: só anda com a página à vista
  function contarTempo(segundos) {
    let resta = segundos;
    const relogio = setInterval(function () {
      if (!quadroDoJogo || !quadroDoJogo.isConnected) { clearInterval(relogio); return; }
      if (document.hidden) return;
      resta -= 1;
      if (resta > 0) return;
      clearInterval(relogio);
      // acabou: o jogo sai (o quadro leva o jogo junto) e vem o convite
      sairCheio();
      abrirMenu(false);
      quadroDoJogo.remove();
      quadroDoJogo = null;
      if (botaoMais) botaoMais.hidden = true;
      palco.classList.remove("jc-palco--jogando");
      palco.classList.add("jc-palco--acabou");
      abrirPortao("Os seus " + Math.round(segundos / 60) + " minutos grátis acabaram");
    }, 1000);
  }

  let pedindo = false;
  botao.addEventListener("click", function () {
    if (pedindo) return;
    // A TELA CHEIA VEM NESTE TOQUE, antes da pergunta ao site (depois dela o navegador já não deixa).
    // PSP e DOS trocam de página: lá o Jogar do reprodutor é que entra em tela cheia.
    if (palco.dataset.jogoTelaPropria !== "1") entrarCheio();
    pedindo = true;
    botao.setAttribute("aria-busy", "true");
    perguntar().then(function (resposta) {
      pedindo = false;
      botao.removeAttribute("aria-busy");
      if (resposta && resposta.liberado === false) {
        sairCheio();
        abrirPortao("Você já usou as suas " + (resposta.limite || 2) + " jogadas grátis");
        return;
      }
      mostrarAvisoGratis(resposta);
      jogar();
      if (resposta && resposta.segundos && !doConsole) contarTempo(resposta.segundos);
    });
  });

  // ABERTO PELO LAUNCHER (/jogos/, "?app=1&jogar=1"): o toque foi no Jogar da biblioteca, que
  // já pôs o app em tela cheia -- o jogo começa sozinho (a ficha, se o jogo tiver, pergunta antes)
  if (appPai && /[?&]jogar=1(&|$)/.test(location.search)) {
    setTimeout(function () { botao.click(); }, 0);
  }
})();

/* ----------------------------------------------------------------------
   COMO JOGAR: "No computador" (tecla por tecla) e "No celular" (onde fica
   cada botão no controle da tela). Abre na aba do aparelho de quem está
   vendo; sem JavaScript, as duas listas aparecem uma embaixo da outra.
   ---------------------------------------------------------------------- */
(function () {
  "use strict";
  const caixa = document.querySelector("[data-controles]");
  const abas = caixa && caixa.querySelector("[data-controles-abas]");
  if (!abas) return;
  const botoes = Array.prototype.slice.call(abas.querySelectorAll("[data-aba]"));
  const paineis = Array.prototype.slice.call(caixa.querySelectorAll("[data-painel]"));

  function escolher(qual, focar) {
    botoes.forEach(function (b) {
      const ativo = b.dataset.aba === qual;
      b.setAttribute("aria-selected", ativo ? "true" : "false");
      b.tabIndex = ativo ? 0 : -1;
      if (ativo && focar) b.focus();
    });
    paineis.forEach(function (p) { p.hidden = p.dataset.painel !== qual; });
  }

  botoes.forEach(function (b, i) {
    b.addEventListener("click", function () { escolher(b.dataset.aba); });
    b.addEventListener("keydown", function (evento) {
      if (evento.key !== "ArrowRight" && evento.key !== "ArrowLeft") return;
      evento.preventDefault();
      const proximo = botoes[(i + (evento.key === "ArrowRight" ? 1 : botoes.length - 1)) % botoes.length];
      escolher(proximo.dataset.aba, true);
    });
  });

  let toque = false;
  try { toque = window.matchMedia("(pointer: coarse)").matches; } catch (e) { toque = false; }
  abas.hidden = false;
  caixa.classList.add("jc-controles--abas");
  // um controle já ligado (e acordado com um toque num botão) abre direto a aba dele
  let controle = false;
  try { controle = Array.prototype.some.call(navigator.getGamepads ? navigator.getGamepads() : [], function (g) { return g && g.connected; }); } catch (e) { controle = false; }
  escolher(controle ? "controle" : toque ? "celular" : "pc");
  window.addEventListener("gamepadconnected", function () { escolher("controle"); });
})();
