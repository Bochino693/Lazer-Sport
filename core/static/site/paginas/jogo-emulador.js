/* ======================================================================
   O REPRODUTOR DOS JOGOS DE CONSOLE: liga o EmulatorJS do próprio site
   a este jogo e põe por cima a interface do site.

   A configuração vem do servidor (core/views_jogos.config_do_emulador):
   o núcleo do console e TODOS os arquivos do jogo -- o que o emulador
   abre (o .cue, o .m3u, a ROM) e os que vão ao lado na pasta virtual dele
   (as faixas .bin, os outros discos, a BIOS) --, cada um com o nome exato
   que o índice pede e com a lista de partes de onde baixar.

   O CAMINHO DE QUEM JOGA
   1. A abertura "LAZER & SPORT GAMES apresenta" enquanto o jogo baixa (com
      o progresso). Da segunda vez, o jogo sai do aparelho (jogo-guardado.js).
   2. Pronto: o botão Jogar. O toque é o que o navegador exige para o som e,
      no celular, para a tela cheia deitada -- o jogo abre assim.
   3. O emulador liga por baixo da abertura; quando o jogo começa, a abertura
      sai, a barra de cima aparece e some sozinha.

   POR QUE ESTE ARQUIVO BAIXA TUDO, E NÃO O EMULADOR
   1. Arquivo grande fica guardado em PEDAÇOS (o Cloudinary aceita até 10
      MB por arquivo): aqui os pedaços são baixados e juntados, na ordem.
   2. O EmulatorJS 4.2.3 grava os "arquivos externos" que ele mesmo baixa
      num formato que a pasta virtual recusa (fica criado e VAZIO, sem erro).
      Entregando os bytes prontos, ele grava certo.
   ====================================================================== */
(function () {
  "use strict";
  document.documentElement.classList.add("js");
  var bruto = document.getElementById("emuladorConfig");
  if (!bruto) return;
  var config = JSON.parse(bruto.textContent || "{}");
  if (!config.core || !(config.arquivos || []).length) return;

  var corpo = document.body;
  var $ = function (seletor) { return document.querySelector(seletor); };
  var abertura = $("[data-pl-abertura]");
  var status = $("[data-pl-status]");
  var progresso = $("[data-pl-progresso]");
  var pronto = $("[data-pl-pronto]");
  var botaoJogar = $("[data-pl-jogar]");
  var dicaPronto = $("[data-pl-pronto-dica]");
  var caixaErro = $("[data-pl-erro]");
  var barra = $("[data-pl-barra]");
  var botaoCheia = $("[data-pl-tela-cheia]");
  var botaoMenu = $("[data-pl-menu]");
  var painel = $("[data-pl-comandos]");
  var botaoComandos = $("[data-pl-abrir-comandos]");
  var girar = $("[data-pl-girar]");
  var aviso = $("[data-pl-aviso]");

  function consulta(q) { try { return window.matchMedia(q).matches; } catch (e) { return false; } }
  var celular = consulta("(pointer: coarse)");
  // o DS fica em pé (as duas telas, uma em cima da outra); o resto, deitado
  var emPe = config.core === "nds" || config.formato === "retrato";
  var dentroDeQuadro = window.self !== window.top;
  // DENTRO DO APP (o launcher /jogos/ abre o jogo por cima da biblioteca): Voltar volta à
  // biblioteca e a tela cheia é a do app inteiro -- assim ela não fecha entre um e outro
  // NO PALCO DA PÁGINA DO JOGO (jogo-cadastrado.js, seção 187): o mesmo jeito, com LSPalcoJogo
  var app = null;
  try { if (dentroDeQuadro) app = window.parent.LSApp || window.parent.LSPalcoJogo || null; } catch (e) { app = null; }
  // QUEM JÁ TOCOU EM JOGAR (no launcher ou na página do jogo) não toca de novo aqui: o jogo
  // começa sozinho assim que estiver pronto (seção 187)
  var tocouJogar = /[?&]jogar=1(&|$)/.test(location.search);
  var jogando = false;

  corpo.classList.add("is-abrindo");
  var voltar = $("[data-pl-voltar]");
  if (config.apk && voltar) {
    // no aplicativo (APK) não há biblioteca para voltar: o voltar do Android sai do jogo
    voltar.hidden = true;
  } else if (app && voltar) {
    voltar.addEventListener("click", function (e) { e.preventDefault(); app.fechar(); });
  } else if (dentroDeQuadro && voltar) {
    // aberta num quadro de outra página: o Voltar não faz sentido aqui
    voltar.hidden = true;
  }
  if (voltar && !app && !voltar.hidden) {
    // sair pelo Voltar guarda o ponto do jogo antes (o "Continuar de onde parou")
    voltar.addEventListener("click", function (e) {
      if (!jogando) return;
      e.preventDefault();
      var destino = voltar.href;
      salvarAgora().then(function () { location.href = destino; }, function () { location.href = destino; });
    });
  }

  function mb(bytes) {
    return bytes >= 1048576 ? (bytes / 1048576).toFixed(bytes >= 10485760 ? 0 : 1).replace(".", ",") + " MB" : Math.max(1, Math.round(bytes / 1024)) + " KB";
  }
  function mostrar(mensagem, pct) {
    status.textContent = mensagem;
    progresso.hidden = pct === null;
    progresso.classList.toggle("is-sem-numero", pct === undefined);
    if (typeof pct === "number") progresso.firstElementChild.style.width = Math.max(0, Math.min(100, pct)) + "%";
  }
  function falhou(mensagem) {
    abertura.classList.add("is-erro");
    abertura.classList.remove("is-saindo");
    mostrar(mensagem, null);
    pronto.hidden = true;
    caixaErro.hidden = false;
  }
  $("[data-pl-recarregar]").addEventListener("click", function () { location.reload(); });

  var tempoAviso = null;
  function avisar(texto, duracao) {
    if (!aviso) return;
    aviso.textContent = texto;
    aviso.hidden = false;
    clearTimeout(tempoAviso);
    tempoAviso = setTimeout(function () { aviso.hidden = true; }, duracao || 4000);
  }

  /* ---------------------------------------------------------------- baixar o jogo */
  function baixarParte(url, aoProgresso) {
    return new Promise(function (resolve, reject) {
      var xhr = new XMLHttpRequest();
      xhr.open("GET", url);
      xhr.responseType = "arraybuffer";
      xhr.addEventListener("progress", function (e) { aoProgresso(e.loaded); });
      xhr.onload = function () {
        if (xhr.status >= 200 && xhr.status < 300 && xhr.response) resolve(new Uint8Array(xhr.response));
        else reject(new Error("erro " + xhr.status));
      };
      xhr.onerror = function () { reject(new Error("sem conexão com o armazenamento")); };
      xhr.send();
    });
  }
  /* Um arquivo: as partes, na ordem, num bloco só do tamanho certo. */
  function baixarArquivo(item, aoProgresso) {
    var bloco = new Uint8Array(item.tamanho);
    var posicao = 0;
    return item.partes.reduce(function (promessa, url, i) {
      return promessa.then(function () {
        return baixarParte(url, function (agora) { aoProgresso(posicao + agora); }).then(function (dados) {
          if (posicao + dados.length > bloco.length) throw new Error("tamanho diferente do esperado");
          bloco.set(dados, posicao);
          posicao += dados.length;
        }, function (erro) {
          throw new Error(item.nome + (item.partes.length > 1 ? " (pedaço " + (i + 1) + " de " + item.partes.length + ")" : "") + ": " + erro.message);
        });
      });
    }, Promise.resolve()).then(function () {
      if (posicao !== bloco.length) throw new Error(item.nome + ": chegou incompleto");
      return bloco;
    });
  }
  function avisoDeTamanho(total) {
    return total > 300 * 1048576 ? " · jogo grande: no celular pode não abrir" : "";
  }
  function baixarTudo(itens) {
    var total = itens.reduce(function (t, i) { return t + i.tamanho; }, 0);
    var feitos = 0;
    var bytes = {};
    return itens.reduce(function (promessa, item) {
      return promessa.then(function () {
        return baixarArquivo(item, function (agora) {
          mostrar("Baixando o jogo: " + mb(feitos + agora) + " de " + mb(total) + avisoDeTamanho(total), total ? (feitos + agora) / total * 100 : 0);
        }).then(function (dados) {
          feitos += item.tamanho;
          bytes[item.caminho] = dados;
        });
      });
    }, Promise.resolve()).then(function () { return bytes; });
  }
  /* Do aparelho quando o jogo já está guardado (jogo-guardado.js); senão baixa e guarda. */
  function pegar(itens) {
    // no APK o jogo já está no aparelho (dentro do app): nada de guardar de novo
    if (config.apk) return baixarTudo(itens);
    var guardado = window.LSJogoGuardado;
    if (!guardado || !guardado.disponivel) return baixarTudo(itens);
    return guardado.pegarTudo(config.jogo || config.nome, itens, function (feito, total, doAparelho) {
      mostrar((doAparelho ? "Abrindo o jogo guardado no aparelho" : "Baixando o jogo (fica guardado para a próxima)") +
        ": " + mb(feito) + " de " + mb(total) + (doAparelho ? "" : avisoDeTamanho(total)), total ? feito / total * 100 : 0);
    }).then(function (r) { return r.bytes; }, function () { return baixarTudo(itens); });
  }

  /* O emulador e o núcleo, adiantados enquanto o jogo baixa (na primeira vez: depois o
     próprio emulador guarda o núcleo no aparelho). O nome segue o do emulador: "-thread"
     (PSP, DOS) e "-legacy" (sem WebGL 2). */
  var marcaDoNucleo = "ls-emulador-" + (config.nucleo || config.core);
  function adiantarEmulador() {
    var arquivos = [config.dados + "loader.js", config.dados + "emulator.min.js", config.dados + "emulator.min.css",
      config.dados + "localization/pt-BR.json"];
    var jaTem = false;
    try { jaTem = !!localStorage.getItem(marcaDoNucleo); } catch (e) { jaTem = false; }
    if (!jaTem && config.nucleo) {
      var webgl2 = false;
      try { webgl2 = !!document.createElement("canvas").getContext("webgl2"); } catch (e) { webgl2 = false; }
      // WebGL 2 só no núcleo que o emulador abre nele (config.webgl2); senão a "legacy" (seção 188)
      var nome = config.nucleo + (config.threads ? "-thread" : "") + (webgl2 && config.webgl2 ? "" : "-legacy") + "-wasm.data";
      arquivos.push((config.nucleoExterno || config.dados + "cores/") + nome);
    }
    arquivos.forEach(function (url) {
      var link = document.createElement("link");
      link.rel = "prefetch";
      link.href = url;
      if (/^https?:/.test(url) && url.indexOf(location.origin) !== 0) link.crossOrigin = "anonymous";
      document.head.appendChild(link);
    });
  }

  /* ---------------------------------------------------------------- o ritmo do jogo (liso sempre)
     O RetroArch do emulador roda UM quadro do jogo a cada quadro que o navegador
     desenha (requestAnimationFrame). Quando o navegador entrega menos de 60 por segundo
     -- economia de bateria, taxa de atualização "inteligente" do celular (Xiaomi,
     Samsung...), um quadro que atrasou --, o jogo ia junto: a 30 por segundo, rodava na
     METADE da velocidade, lento, com o som arrastando e engasgando. Medido aqui: tela a
     30 Hz -> 30 quadros do jogo por segundo.

     O MARCA-PASSO: conta o tempo de verdade e, quando o jogo ficou para trás, roda
     na hora os quadros que faltam (a tela mostra o último). O jogo fica sempre na
     velocidade dele, e o som -- que sai de cada quadro -- não engasga. Só mexe no laço
     do emulador (a função "MainLoop_runner"); o resto da página segue normal. Quem
     confere se o quadro rodou de fato é o contador do próprio RetroArch: em tela de
     120 Hz ele mesmo pula metade das chamadas, e isso não conta como quadro. */
  /* SÓ QUANDO AJUDA. O quadro recuperado não sai de graça: ele roda o jogo E desenha a
     imagem inteira de novo (os filtros, na placa de vídeo). Na tela a 30 Hz isso sobra -- o
     aparelho está folgado e só a tela é lenta. No aparelho que já não dava conta (a placa de
     vídeo no limite, o PlayStation pesado no processador), o quadro a mais roubava o tempo
     do próximo desenho: medido aqui, o Crash ia de 18 quadros por segundo, lisos, para 15 --
     mostrando só 6 por segundo na tela, aos trancos. "Quase todos os jogos estão lentos" era
     isso. Agora o marca-passo se vigia: recuperou e o jogo continuou abaixo da velocidade,
     ele desliga sozinho (e o Automático desce um degrau: menos pixels, o núcleo pulando o
     desenho, o Leve -- que aliviam de verdade). Desligado, o jogo anda no ritmo dos
     desenhos, sem trancos. Com sinal de tela lenta e aparelho folgado, ele tenta de novo
     (duas vezes por partida, no máximo). */
  var QUADRO_MS = 1000 / 60;
  var MAX_EXTRAS = 2;             // no máximo 3 quadros por desenho (tela a 20 Hz): nunca vira uma bola de neve
  var rafDoNavegador = window.requestAnimationFrame ? window.requestAnimationFrame.bind(window) : null;
  var ritmo = { devido: 0, agora: 0, noDesenho: false, extras: 0, recuperados: 0, trabalho: 0, desenhos: 0, pulos: 0 };
  var marcaPasso = { ligado: true, tentativas: 0, desligadoEm: 0, ruins: 0, ultimoRecuperado: 0, ultimosDesenhos: 0 };
  function quadrosDoJogo() {
    var emu = window.EJS_emulator;
    try { return emu && emu.gameManager ? emu.gameManager.getFrameNum() : -1; } catch (e) { return -1; }
  }
  // a foto da tela ("Continuar de onde parou") sai logo depois de um quadro desenhado:
  // fora dele a imagem do WebGL já foi entregue à tela e a cópia sairia preta
  var pedidoDeFoto = null;
  function rodarQuadro(cb, t) {
    var antes = quadrosDoJogo();
    cb(t);
    if (pedidoDeFoto) { var fotografar = pedidoDeFoto; pedidoDeFoto = null; try { fotografar(); } catch (e) { /* sem foto */ } }
    var depois = quadrosDoJogo();
    // rodou um quadro do jogo (ou não dá para saber): ele conta no relógio
    if (antes < 0 || depois !== antes) ritmo.devido += QUADRO_MS;
  }
  if (rafDoNavegador) {
    window.requestAnimationFrame = function (cb) {
      if (!cb || cb.name !== "MainLoop_runner") return rafDoNavegador(cb);
      // dentro do mesmo desenho, e o jogo ainda atrás do relógio: mais um quadro, já
      if (marcaPasso.ligado && ritmo.noDesenho && ritmo.extras < MAX_EXTRAS && ritmo.agora - ritmo.devido >= 0) {
        ritmo.extras++;
        ritmo.recuperados++;
        rodarQuadro(cb, ritmo.agora);
        return 0;
      }
      return rafDoNavegador(function (t) {
        // primeira vez, voltando de uma pausa longa (aba escondida) ou com o marca-passo
        // desligado: sem correr atrás
        if (!marcaPasso.ligado || !ritmo.devido || t - ritmo.devido > 250 || ritmo.devido - t > 100) ritmo.devido = t;
        // os desenhos contam pela batida da tela (o mesmo t é a mesma batida): o emulador às vezes
        // pede várias chamadas na mesma batida, e contar cada uma dava 200 "desenhos" por segundo
        // numa tela de 60 Hz (seção 188)
        if (t !== ritmo.agora) {
          ritmo.desenhos++;
          // a batida que chegou mais de 25 ms depois da outra: a tela pulou uma vez (numa tela
          // de 50 Hz elas vêm a cada 20 ms, certinhas, e não contam)
          if (ritmo.agora && t - ritmo.agora > 25) ritmo.pulos++;
        }
        ritmo.agora = t;
        ritmo.extras = 0;
        ritmo.noDesenho = true;
        var inicio = performance.now();
        try { rodarQuadro(cb, t); } finally {
          ritmo.noDesenho = false;
          // a média de quanto cada desenho pesa (ms), com os quadros recuperados juntos
          ritmo.trabalho = ritmo.trabalho * 0.9 + (performance.now() - inicio) * 0.1;
        }
      });
    };
  }

  /* ---------------------------------------------------------------- a imagem na tela toda
     O RetroArch do emulador desenha a imagem no formato do console (4:3) e põe faixas
     pretas dos lados. Aqui ele desenha ESTICADA na área toda (aspect_ratio_index 24 =
     "Full" no RetroArch), já na resolução da tela -- nítida, sem ampliar uma imagem
     pequena. O formato original continua a um toque ("Imagem" na barra): aí a área do
     jogo é que encolhe para o formato do console, e o RetroArch acompanha na hora, sem
     reiniciar o jogo. O emulador grava o retroarch.cfg ao ligar o núcleo
     (EJS_GameManager.getRetroArchCfg): a página acrescenta as duas linhas assim que a
     classe chega, antes de o núcleo ligar. */
  // O que o site muda no retroarch.cfg do emulador:
  // - a imagem esticada na área toda ("Full"), que encolhe para o formato do console no botão Imagem;
  // - no celular, mais folga no som (96 ms): aparelho mais fraco atrasa um quadro e o som
  //   estala; com a folga ele continua liso (a diferença não se sente ao jogar).
  // video_smooth: o que for esticado sem filtro sai liso (o padrão do emulador esticava
  // "no grosso": numa tela que não é múltiplo exato, cada pixel saía de um tamanho)
  var AJUSTES_DO_RETROARCH = [["video_aspect_ratio_auto", "false"], ["aspect_ratio_index", "24"], ["video_smooth", "true"]];
  if (celular) AJUSTES_DO_RETROARCH.push(["audio_latency", "96"]);
  function ajustarCfg(cfg) {
    AJUSTES_DO_RETROARCH.forEach(function (par) {
      var linha = par[0] + " = " + (/^\d+$/.test(par[1]) ? par[1] : '"' + par[1] + '"');
      var regra = new RegExp("^" + par[0] + " = .*$", "m");
      cfg = regra.test(cfg) ? cfg.replace(regra, linha) : cfg + linha + "\n";
    });
    return cfg;
  }
  /* SEM CÓPIA NA MEMÓRIA. O emulador copiava cada arquivo do jogo para a pasta dele: um disco
     de PlayStation de 600 MB ocupava 1,2 GB na hora de abrir (e um jogo de dois discos, mais de
     2 GB -- a aba caía). Aqui a pasta fica DONA dos bytes que a página já baixou ("canOwn"
     do Emscripten): o mesmo bloco de memória, uma vez só. */
  function pastaSemCopia(FS) {
    if (!FS || FS.__lsSemCopia || typeof FS.writeFile !== "function") return;
    var gravar = FS.writeFile;
    FS.writeFile = function (caminho, dados, opcoes) {
      if (dados && ArrayBuffer.isView(dados) && dados.byteLength > 1048576 && !(opcoes && opcoes.canOwn)) {
        opcoes = Object.assign({}, opcoes || {}, { canOwn: true });
      }
      return gravar.call(this, caminho, dados, opcoes);
    };
    FS.__lsSemCopia = true;
  }
  function remendarCfg(classe) {
    if (!classe || !classe.prototype || classe.prototype.__lsTelaToda) return;
    var original = classe.prototype.getRetroArchCfg;
    if (typeof original !== "function") return;
    classe.prototype.getRetroArchCfg = function () {
      // o primeiro uso da pasta do emulador passa por aqui: antes do jogo ser gravado nela
      try { pastaSemCopia(this.FS); } catch (e) { /* segue copiando */ }
      return ajustarCfg(String(original.apply(this, arguments) || ""));
    };
    classe.prototype.__lsTelaToda = true;
  }
  (function () {
    var real = window.EJS_GameManager;
    try {
      Object.defineProperty(window, "EJS_GameManager", {
        configurable: true,
        get: function () { return real; },
        set: function (classe) { real = classe; remendarCfg(classe); },
      });
    } catch (e) { /* o EJS_ready ainda tenta */ }
  })();

  var CHAVE_IMAGEM = "ls-imagem-v1";
  var imagemOriginal = emPe; // o DS (duas telas) fica no formato dele
  try { var guardada = localStorage.getItem(CHAVE_IMAGEM); if (guardada && !emPe) imagemOriginal = guardada === "original"; } catch (e) { /* padrão */ }
  function proporcaoDoJogo() {
    var emu = window.EJS_emulator, a = 0;
    try { a = Number(emu && emu.gameManager && emu.gameManager.getVideoDimensions("aspect")); } catch (e) { a = 0; }
    return a > 0.2 && a < 5 ? a : (emPe ? 256 / 384 : 4 / 3);
  }
  function medirImagem() {
    var a = proporcaoDoJogo(), l = innerWidth, h = innerHeight;
    var largura = l / h > a ? Math.round(h * a) : l;
    var altura = l / h > a ? h : Math.round(l / a);
    corpo.style.setProperty("--pl-imagem-l", largura + "px");
    corpo.style.setProperty("--pl-imagem-a", altura + "px");
  }
  function aplicarImagem() {
    corpo.classList.toggle("is-imagem-original", imagemOriginal);
    if (imagemOriginal) medirImagem();
    desenharMenuImagem();
  }

  /* O MENU IMAGEM: o formato (tela toda / original) e os gráficos */
  var menuImagem = $("[data-pl-menu-imagem]");
  var botaoMenuImagem = $("[data-pl-imagem]");
  function desenharMenuImagem() {
    if (!menuImagem) return;
    Array.prototype.forEach.call(menuImagem.querySelectorAll("[data-pl-formato]"), function (b) {
      b.setAttribute("aria-checked", (b.dataset.plFormato === "original") === imagemOriginal ? "true" : "false");
    });
    Array.prototype.forEach.call(menuImagem.querySelectorAll("[data-pl-graficos]"), function (b) {
      b.setAttribute("aria-checked", b.dataset.plGraficos === escolhaGraficos ? "true" : "false");
    });
    var agora = menuImagem.querySelector("[data-pl-graficos-agora]");
    if (agora) {
      var partes = [];
      if (escolhaGraficos === "auto") partes.push(({ padrao: "Nítido", medio: "Nítido", hd: "HD", leve: "Leve" }[nivelAtual] || nivelAtual) + (pulandoQuadros ? ", pulando quadros" : ""));
      // o jogo roda 50 ou 60 quadros por segundo: abaixo disso, o aparelho não está dando conta
      if (qpsAgora !== null) partes.push(qpsAgora + " quadros/s");
      agora.textContent = partes.length ? "agora: " + partes.join(" · ") : "";
    }
  }
  function abrirMenuImagem(abrir) {
    if (!menuImagem) return;
    menuImagem.hidden = !abrir;
    if (botaoMenuImagem) botaoMenuImagem.setAttribute("aria-expanded", abrir ? "true" : "false");
    if (abrir) { desenharMenuImagem(); mostrarBarra(60000); var marcado = menuImagem.querySelector('[aria-checked="true"]'); if (marcado) marcado.focus(); }
    else { mostrarBarra(); devolverFoco(); }
  }
  if (menuImagem && botaoMenuImagem) {
    botaoMenuImagem.addEventListener("click", function (e) { e.stopPropagation(); abrirMenuImagem(menuImagem.hidden); });
    menuImagem.addEventListener("click", function (e) {
      var formato = e.target.closest("[data-pl-formato]");
      var graficos = e.target.closest("[data-pl-graficos]");
      if (formato) {
        imagemOriginal = formato.dataset.plFormato === "original";
        try { localStorage.setItem(CHAVE_IMAGEM, imagemOriginal ? "original" : "tela-toda"); } catch (x) { /* só não guarda */ }
        aplicarImagem();
      } else if (graficos) {
        escolhaGraficos = graficos.dataset.plGraficos;
        try { localStorage.setItem(CHAVE_GRAFICOS, escolhaGraficos); } catch (x) { /* só não guarda */ }
        // escolheu o Automático de novo: ele recomeça do degrau de cima (e reaprende o aparelho)
        if (escolhaGraficos === "auto") { guardarDegrau(0); degrauAnotado = 0; }
        aplicarGraficos(escolhaGraficos === "auto" ? "padrao" : escolhaGraficos);
      }
    });
    document.addEventListener("click", function (e) {
      if (!menuImagem.hidden && !menuImagem.contains(e.target) && e.target !== botaoMenuImagem) abrirMenuImagem(false);
    });
    document.addEventListener("keydown", function (e) { if (e.key === "Escape" && !menuImagem.hidden) abrirMenuImagem(false); });
  }
  window.addEventListener("resize", function () { if (imagemOriginal) medirImagem(); });

  /* ---------------------------------------------------------------- os gráficos
     O RetroArch desenha na resolução da tela inteira -- num celular com tela de 2400
     pixels, com o filtro de imagem, são 2,6 milhões de pixels a cada quadro, só para
     esticar um jogo de 256 x 224. Aqui cada escolha tem um ORÇAMENTO de pixels: o
     emulador desenha até ele e o navegador amplia (liso) o resto. HD fica no limite
     que ainda é nítido; Leve desenha pouco mais que o dobro do jogo -- leve como o
     console, e liso do mesmo jeito.
     Automático (o padrão) começa em HD e, se o aparelho não der conta (o marca-passo
     precisando recuperar quadros e cada quadro pesando), desce sozinho para Leve. */
  var TRES_D = ["psx", "n64", "psp", "segaSaturn", "nds", "3do", "pcfx", "jaguar", "dos"].indexOf(config.core) !== -1;
  var NITIDO = "ls-nitido";
  var filtroHD = (config.opcoes || {}).shader || (TRES_D ? "ls-suave" : NITIDO);
  if (!celular && config.opcoesNoComputador && config.opcoesNoComputador.shader) filtroHD = config.opcoesNoComputador.shader;
  // Nítido e Leve usam o filtro "nítido e liso" (ls-nitido, abaixo): cada pixel do jogo do
  // mesmo tamanho e só a emenda suavizada -- custa quase nada, então o Leve fica bonito também
  var GRAFICOS = {
    // no computador, o HD da arte 2D é o SABR (contornos lisos e nítidos), que faz a conta na
    // tela toda: até 2,4 milhões de pixels (um Full HD) ele é leve até para placa de vídeo simples
    /* O PADRÃO É O DO EMULADOR ORIGINAL: UMA PASSADA SÓ. "Faça uma cópia idêntica de cada
       emulador para os jogos rodarem lisos." Medido no Game Boy Advance e no PlayStation: o
       núcleo roda 742 e 169 quadros por segundo de folga (precisa de 60) -- quem travava era a
       imagem. O HD (o SABR na arte 2D, o bicúbico em duas passadas no 3D) faz dezenas de
       leituras por pixel na tela inteira: com ele o GBA caía de 50 para 18 quadros por
       segundo e o PS1 de 55 para 12. O emulador original desenha a imagem numa passada; o
       ls-nitido também (uma leitura por pixel, os pixels do console todos do mesmo tamanho).
       Agora ele é o padrão de TODO console, no celular e no computador, e o HD fica no menu
       Imagem para quem tem placa de vídeo boa e quer. */
    padrao: { filtro: NITIDO, pixels: celular ? 1.2e6 : 1.8e6 },
    hd: { filtro: filtroHD, pixels: celular ? 1.6e6 : 2.4e6 },
    nitido: { filtro: NITIDO, pixels: celular ? 2.6e6 : 4.2e6 },
    tv: { filtro: "crt-easymode.glslp", pixels: celular ? 1.6e6 : 3.7e6 },
    leve: { filtro: NITIDO, pixels: celular ? 0.42e6 : 0.9e6 },
    // o degrau do meio do Automático (fora do menu): o mesmo filtro, com menos pixels -- sem
    // trocar de filtro no meio do jogo (trocar recompila o filtro: um tranco a cada troca)
    medio: { filtro: NITIDO, pixels: celular ? 0.75e6 : 1.15e6 },
  };
  // NENHUMA LINHA SOME: as aberturas e os vídeos do PlayStation (e as telas de 480 linhas do
  // Saturn e do N64) têm o dobro de linhas do jogo; com a tela desenhada abaixo disso, linhas
  // inteiras eram puladas. A tela nunca fica abaixo desta altura (em pixels do aparelho).
  var ALTURA_MINIMA = TRES_D ? 720 : 480;
  // v2: os filtros mudaram (nada mais sai "no grosso"); todo mundo recomeça no Automático
  // v3: o padrão virou o filtro de uma passada; todo mundo recomeça no Automático
  var CHAVE_GRAFICOS = "ls-graficos-v3";
  var escolhaGraficos = "auto";
  try { escolhaGraficos = localStorage.getItem(CHAVE_GRAFICOS) || "auto"; } catch (e) { escolhaGraficos = "auto"; }
  if (escolhaGraficos !== "auto" && !GRAFICOS[escolhaGraficos]) escolhaGraficos = "auto";
  /* O AUTOMÁTICO LEMBRA DO APARELHO (LEIA-ME-V10, seção 188). Antes, toda partida começava no
     degrau de cima e só descia depois de uns 10 segundos pesados -- no aparelho fraco, todo
     começo de jogo era lento (o jogo andando devagar, o som arrastando) até o Automático achar o
     degrau dele, e na partida seguinte tudo de novo. Agora o degrau em que ele parou fica
     guardado por console, no aparelho: a próxima partida já começa nele (e continua subindo
     sozinha se o aparelho folgar, como antes). Só se guarda o degrau que se FIRMOU (30 s jogando
     nele): um tranco solto não condena o aparelho ao Leve por um mês. */
  var CHAVE_DEGRAU = "ls-graficos-degrau-v1";
  var VALIDADE_DEGRAU = 30 * 24 * 3600 * 1000;
  function lerDegraus() {
    try { return JSON.parse(localStorage.getItem(CHAVE_DEGRAU) || "{}") || {}; } catch (e) { return {}; }
  }
  function degrauGuardado() {
    var d = lerDegraus()[config.core];
    if (!d || !(Date.now() - (Number(d.quando) || 0) < VALIDADE_DEGRAU)) return 0;
    return Math.max(0, Math.min(3, Math.round(Number(d.degrau) || 0)));
  }
  function guardarDegrau(n) {
    try {
      var lista = lerDegraus();
      lista[config.core] = { degrau: n, quando: Date.now() };
      localStorage.setItem(CHAVE_DEGRAU, JSON.stringify(lista));
    } catch (e) { /* sem armazenamento: começa do alto, como antes */ }
  }
  var degrauInicial = escolhaGraficos === "auto" ? degrauGuardado() : 0;
  var degrauAnotado = degrauInicial, degrauDesde = 0;
  var nivelAtual = escolhaGraficos !== "auto" ? escolhaGraficos
    : degrauInicial >= 3 ? "leve" : degrauInicial >= 1 ? "medio" : "padrao";
  var dprReal = window.devicePixelRatio || 1;
  function dprLimitado() {
    var largura = window.innerWidth || 1, altura = window.innerHeight || 1;
    var pelaConta = Math.sqrt(GRAFICOS[nivelAtual].pixels / Math.max(1, largura * altura));
    var pelaAltura = ALTURA_MINIMA / Math.max(1, Math.min(largura, altura));
    return Math.max(0.5, Math.min(dprReal, Math.max(pelaConta, pelaAltura)));
  }
  // o RetroArch mede a tela pelo devicePixelRatio e pelo ResizeObserver: os dois passam pelo orçamento
  try { Object.defineProperty(window, "devicePixelRatio", { configurable: true, get: dprLimitado }); } catch (e) { /* segue na resolução cheia */ }
  if (window.ResizeObserver) {
    var ObservadorDoNavegador = window.ResizeObserver;
    var ObservadorLimitado = function (cb) {
      return new ObservadorDoNavegador(function (entradas, observador) {
        cb(entradas.map(function (e) {
          if (!e.target || !e.target.classList || !e.target.classList.contains("ejs_canvas")) return e;
          // sem o tamanho em pixels do aparelho: o RetroArch usa a medida x devicePixelRatio (limitado)
          return { target: e.target, contentRect: e.contentRect, contentBoxSize: e.contentBoxSize, borderBoxSize: e.borderBoxSize };
        }), observador);
      });
    };
    ObservadorLimitado.prototype = ObservadorDoNavegador.prototype;
    window.ResizeObserver = ObservadorLimitado;
  }
  // o filtro que já está no emulador: trocar o filtro recompila o shader (um
  // tranco de centenas de ms no celular). Padrão, médio e leve usam o mesmo
  // filtro: entre eles só muda o tamanho da imagem, sem recompilar (seção 188)
  var filtroAplicado = null;
  function aplicarGraficos(nivel, avisarTambem) {
    nivelAtual = nivel;
    var emu = window.EJS_emulator;
    var filtro = GRAFICOS[nivel].filtro;
    try {
      if (filtro !== filtroAplicado && emu && emu.changeSettingOption && emu.menuOptionChanged) {
        emu.changeSettingOption("shader", filtro);
        emu.menuOptionChanged("shader", filtro);
        filtroAplicado = filtro;
      }
    } catch (e) { /* o filtro fica o que estava */ }
    // o RetroArch mede de novo (com o orçamento novo)
    window.dispatchEvent(new Event("resize"));
    desenharMenuImagem();
    if (avisarTambem) avisar(avisarTambem, 3500);
  }

  /* O AUTOMÁTICO, EM DEGRAUS (a velocidade sem estragar a imagem): olha o marca-passo a cada
     segundo e, se o aparelho não dá conta por 3 segundos seguidos, desce UM degrau --
       1. HD com menos pixels (o mesmo filtro: a diferença quase não se vê);
       2. o núcleo pula o desenho de um quadro quando atrasa (o jogo continua na velocidade
          certa e a imagem continua HD; é o que salva quando o peso é o processador, como no
          PlayStation, que no navegador roda sem o recompilador);
       3. só então o Leve. */
  var PULAR_QUADROS = {
    psx: ["pcsx_rearmed_frameskip_type", "auto"], snes: ["snes9x_frameskip", "auto"],
    segaMD: ["genesis_plus_gx_frameskip", "auto"], segaCD: ["genesis_plus_gx_frameskip", "auto"],
    gba: ["mgba_frameskip", "auto"], gb: ["gambatte_frameskip", "auto"], nes: ["fceumm_frameskip", "auto"],
    // [opção, ligado, desligado] (sem o terceiro: "disabled")
    psp: ["ppsspp_frameskip", "1", "0"], n64: ["mupen64plus-FrameDuping", "True", "False"],
  }[config.core] || null;
  var pulandoQuadros = false;
  /* E VOLTA A SUBIR. Antes o Automático só descia: um engasgo no começo (a abertura animada e
     o núcleo ligando ao mesmo tempo, o jogo salvo carregando, outra aba pesada) deixava o jogo
     no Leve -- pixelado -- até o fim da partida. Agora: os primeiros 8 s não contam; descer
     pede 4 s seguidos de peso; e, com o aparelho folgado por 20 s seguidos, ele SOBE um degrau
     (Leve -> pulo de quadros desligado -> HD com menos pixels -> HD). Se subir e pesar de novo
     logo em seguida, ele fica no degrau de baixo de vez (sem ficar subindo e descendo). */
  var vigiaDoPeso = { segundosPesados: 0, segundosFolgados: 0, ultimoRecuperado: 0, subiuEm: 0, travado: false };
  var DEGRAUS = ["padrao", "medio", "pulando", "leve"];
  function degrauAtual() { return nivelAtual === "leve" ? 3 : pulandoQuadros ? 2 : nivelAtual === "medio" ? 1 : 0; }
  function irAoDegrau(n, emu) {
    degrauDesde = Date.now();
    // a média dos últimos segundos é do degrau de antes: o degrau novo começa a conta do zero
    // (sem isso, um tranco só fazia descer dois degraus em seguida)
    amostrasQps = []; qpsAgora = null;
    var querPular = n >= 2;
    if (querPular !== pulandoQuadros && PULAR_QUADROS && emu && emu.gameManager && emu.gameManager.setVariable) {
      try { emu.gameManager.setVariable(PULAR_QUADROS[0], querPular ? PULAR_QUADROS[1] : (PULAR_QUADROS[2] || "disabled")); } catch (e) { /* segue */ }
    }
    pulandoQuadros = querPular && !!PULAR_QUADROS;
    var nivel = n >= 3 ? "leve" : n >= 1 ? "medio" : "padrao";
    if (nivel !== nivelAtual) aplicarGraficos(nivel, n >= 3 ? "Gráficos no modo Leve: o jogo roda liso neste aparelho. (Imagem, no alto, troca.)" : "");
    else desenharMenuImagem();
  }
  // o medidor ao vivo (menu Imagem): quantos quadros do JOGO rodaram por segundo, na média
  // dos últimos 3 s (o contador do núcleo anda aos saltos: um segundo sozinho engana) e só
  // com o jogo rodando -- a pausa, a aba escondida e o recomeço zeram a conta
  var qpsAgora = null, amostrasQps = [];
  setInterval(function () {
    var emuAgora = window.EJS_emulator;
    var n = quadrosDoJogo();
    if (!jogando || document.hidden || (emuAgora && emuAgora.paused) || n < 0) { amostrasQps = []; return; }
    var ultima = amostrasQps[amostrasQps.length - 1];
    if (ultima && n < ultima[1]) amostrasQps = [];
    amostrasQps.push([performance.now(), n]);
    if (amostrasQps.length > 4) amostrasQps.shift();
    if (amostrasQps.length < 2) return;
    var a = amostrasQps[0], z = amostrasQps[amostrasQps.length - 1];
    qpsAgora = Math.round((z[1] - a[1]) * 1000 / Math.max(1, z[0] - a[0]));
    vigiarMarcaPasso();
    if (menuImagem && !menuImagem.hidden) desenharMenuImagem();
  }, 1000);
  // a cada segundo, com o jogo rodando: o marca-passo está ajudando?
  function vigiarMarcaPasso() {
    var recuperados = ritmo.recuperados - marcaPasso.ultimoRecuperado;
    var desenhos = ritmo.desenhos - marcaPasso.ultimosDesenhos;
    marcaPasso.ultimoRecuperado = ritmo.recuperados;
    marcaPasso.ultimosDesenhos = ritmo.desenhos;
    if (Date.now() - jogandoDesde < 6000 || qpsAgora === null) { marcaPasso.ruins = 0; return; }
    if (marcaPasso.ligado) {
      // recuperou quadros e mesmo assim o jogo ficou abaixo da velocidade: está atrapalhando
      marcaPasso.ruins = (recuperados >= 3 && qpsAgora < 54) ? marcaPasso.ruins + 1 : 0;
      if (marcaPasso.ruins >= 2) {
        marcaPasso.ligado = false;
        marcaPasso.ruins = 0;
        marcaPasso.desligadoEm = Date.now();
      }
      return;
    }
    // desligado: tela num ritmo fixo e baixo (25 a 35 desenhos) com o desenho leve parece a
    // tela a 30 Hz -- aí vale tentar de novo (no máximo duas vezes, uma a cada 25 s)
    if (marcaPasso.tentativas < 2 && Date.now() - marcaPasso.desligadoEm > 25000
        && desenhos >= 25 && desenhos <= 35 && ritmo.trabalho < 6) {
      marcaPasso.tentativas++;
      marcaPasso.ligado = true;
    }
  }
  setInterval(function () {
    if (!jogando || escolhaGraficos !== "auto" || document.hidden) return;
    var emu = window.EJS_emulator;
    if (emu && emu.paused) return;
    var recuperados = ritmo.recuperados - vigiaDoPeso.ultimoRecuperado;
    vigiaDoPeso.ultimoRecuperado = ritmo.recuperados;
    var desenhos = ritmo.desenhos - (vigiaDoPeso.ultimosDesenhos || 0);
    vigiaDoPeso.ultimosDesenhos = ritmo.desenhos;
    var pulos = ritmo.pulos - (vigiaDoPeso.ultimosPulos || 0);
    vigiaDoPeso.ultimosPulos = ritmo.pulos;
    // os primeiros segundos não contam (abertura, núcleo ligando, jogo salvo carregando)
    if (Date.now() - jogandoDesde < 6000) { vigiaDoPeso.segundosPesados = 0; vigiaDoPeso.segundosFolgados = 0; return; }
    // muitos quadros recuperados E quadro pesado: é o aparelho (não só a tela a 30 Hz)
    // -- ou o jogo rodando abaixo de 45 quadros/s (os consoles rodam a 50 ou 60). Aí o peso
    // pode nem estar no quadro: é a placa de vídeo que não dá conta de pintar a tela grande
    // (o desenho volta rápido, mas o navegador demora a pedir o próximo) -- e é justamente
    // o caso em que menos pixels resolve
    var lento = qpsAgora !== null && qpsAgora < 45;
    var quadroPesado = recuperados >= 8 && ritmo.trabalho >= 11;
    // A TELA AOS SOLAVANCOS (seção 188): a tela pulando batidas sem ritmo -- 4 ou mais pulos
    // (uma batida chegando mais de 25 ms depois da outra) por segundo, misturados com batidas
    // em dia. O jogo pode até andar na velocidade certa (o marca-passo corre atrás), mas a
    // imagem sai aos trancos -- o "agarrando" -- e a média de quadros não acusa (fica acima de
    // 45). É o aparelho que não pinta a imagem grande a tempo: menos pixels resolve. A tela de
    // 30 Hz (toda batida a 33 ms: os pulos são quase todas) e a de 50 Hz (a cada 20 ms, sem
    // pulos) não entram. No celular lento de teste: 26 a 52 batidas por segundo, 8 a 17
    // pulos; um degrau abaixo, 60 batidas e nenhum pulo.
    var telaAosTrancos = desenhos >= 20 && pulos >= 4 && pulos < desenhos * 0.8;
    var pesado = quadroPesado || lento || telaAosTrancos;
    // só "lento" (a média dos últimos 3 s abaixo de 45): pede 4 s seguidos, porque UM tranco
    // de 1 s (o navegador limpando a memória, o save de 3 em 3 min) derruba a média por 3 s
    // e não quer dizer que o aparelho é fraco (seção 188)
    vigiaDoPeso.precisa = quadroPesado ? 3 : 4;
    var folgado = recuperados <= 1 && ritmo.trabalho < 7 && !lento && !telaAosTrancos;
    vigiaDoPeso.segundosPesados = pesado ? vigiaDoPeso.segundosPesados + 1 : Math.max(0, vigiaDoPeso.segundosPesados - 1);
    vigiaDoPeso.segundosFolgados = folgado ? vigiaDoPeso.segundosFolgados + 1 : 0;
    var degrau = degrauAtual();
    if (degrau !== degrauAnotado && Date.now() - Math.max(degrauDesde, jogandoDesde) >= 30000) {
      degrauAnotado = degrau;
      guardarDegrau(degrau);
    }
    if (vigiaDoPeso.segundosPesados >= (vigiaDoPeso.precisa || 3) && degrau < 3) {
      vigiaDoPeso.segundosPesados = 0;
      // subiu há pouco e já pesou: o degrau de baixo é o deste aparelho (fica nele)
      if (vigiaDoPeso.subiuEm && Date.now() - vigiaDoPeso.subiuEm < 30000) vigiaDoPeso.travado = true;
      var proximo = degrau + 1;
      if (proximo === 2 && !PULAR_QUADROS) proximo = 3;
      irAoDegrau(proximo, emu);
      return;
    }
    if (vigiaDoPeso.segundosFolgados >= 20 && degrau > 0 && !vigiaDoPeso.travado) {
      vigiaDoPeso.segundosFolgados = 0;
      vigiaDoPeso.subiuEm = Date.now();
      var acima = degrau - 1;
      if (acima === 2 && !PULAR_QUADROS) acima = 1;
      irAoDegrau(acima, emu);
    }
  }, 1000);

  /* O FILTRO "NÍTIDO E LISO" (ls-nitido). Esticar um jogo de 320 x 240 numa tela de 2400 x 1080
     "no grosso" (vizinho mais próximo) faz cada pixel sair de um tamanho -- o jogo fica
     serrilhado e parece que faltam pixels; esticar liso (bilinear) borra tudo. Este faz os dois
     pela metade certa: cada pixel do jogo vira um bloco do MESMO tamanho (a maior escala
     inteira que cabe) e só a emenda entre um bloco e outro é suavizada. Uma leitura de textura
     por pixel: tão leve quanto não ter filtro nenhum. Abaixo de 1x (tela menor que o jogo)
     ele vira bilinear puro: soma as linhas em vez de pular. */
  var GLSL_NITIDO = [
    "#if defined(VERTEX)",
    "#if __VERSION__ >= 130",
    "#define COMPAT_VARYING out",
    "#define COMPAT_ATTRIBUTE in",
    "#else",
    "#define COMPAT_VARYING varying",
    "#define COMPAT_ATTRIBUTE attribute",
    "#endif",
    "#ifdef GL_ES",
    "#define COMPAT_PRECISION mediump",
    "#else",
    "#define COMPAT_PRECISION",
    "#endif",
    "COMPAT_ATTRIBUTE vec4 VertexCoord;",
    "COMPAT_ATTRIBUTE vec4 TexCoord;",
    "COMPAT_VARYING vec4 TEX0;",
    "uniform mat4 MVPMatrix;",
    "void main() {",
    "  gl_Position = MVPMatrix * VertexCoord;",
    "  TEX0.xy = TexCoord.xy;",
    "}",
    "#elif defined(FRAGMENT)",
    "#ifdef GL_ES",
    "#ifdef GL_FRAGMENT_PRECISION_HIGH",
    "precision highp float;",
    "#else",
    "precision mediump float;",
    "#endif",
    "#define COMPAT_PRECISION mediump",
    "#else",
    "#define COMPAT_PRECISION",
    "#endif",
    "#if __VERSION__ >= 130",
    "#define COMPAT_VARYING in",
    "#define COMPAT_TEXTURE texture",
    "out COMPAT_PRECISION vec4 FragColor;",
    "#else",
    "#define COMPAT_VARYING varying",
    "#define FragColor gl_FragColor",
    "#define COMPAT_TEXTURE texture2D",
    "#endif",
    "uniform COMPAT_PRECISION vec2 OutputSize;",
    "uniform COMPAT_PRECISION vec2 TextureSize;",
    "uniform COMPAT_PRECISION vec2 InputSize;",
    "uniform sampler2D Texture;",
    "COMPAT_VARYING vec4 TEX0;",
    "void main() {",
    "  vec2 texel = TEX0.xy * TextureSize;",
    "  vec2 escala = max(floor(OutputSize / InputSize), vec2(1.0));",
    "  vec2 dentro = fract(texel) - 0.5;",
    "  vec2 faixa = 0.5 - 0.5 / escala;",
    "  vec2 f = (dentro - clamp(dentro, -faixa, faixa)) * escala + 0.5;",
    "  FragColor = vec4(COMPAT_TEXTURE(Texture, (floor(texel) + f) / TextureSize).rgb, 1.0);",
    "}",
    "#endif"
  ].join("\n");
  var FILTROS_DO_SITE = {};
  // a última etapa SEM "scale_type": ela desenha direto na tela (com ele, o RetroArch criava
  // uma tela intermediária do tamanho da tela -- zero, enquanto o emulador liga -- e falhava)
  FILTROS_DO_SITE[NITIDO] = {
    shader: { type: "text", value: "shaders = 1\n\nshader0 = ls-nitido.glsl\nfilter_linear0 = true\n" },
    resources: [{ name: "ls-nitido.glsl", type: "text", value: GLSL_NITIDO }]
  };
  /* O "SUAVE" (o HD do 3D: PlayStation, N64, Saturn, os computadores): duas etapas, as duas
     leves. 1) o bicúbico do emulador no DOBRO do jogo -- no dobro de 320 x 240 são só 300 mil
     pixels, conta pequena (antes ele fazia as 16 leituras por pixel na tela inteira); 2) o
     "nítido e liso" leva esse dobro até a tela, com todos os pixels do mesmo tamanho. O código
     do bicúbico vem do próprio emulador (EJS_SHADERS), lido na hora de aplicar. */
  function emDuasEtapas(primeiro, vezes) {
    var preset = "shaders = 2\n\nshader0 = ls-etapa1.glsl\nfilter_linear0 = false\nscale_type0 = source\nscale0 = " + (vezes || 2) + ".0\n" +
      "shader1 = ls-nitido.glsl\nfilter_linear1 = true\n";
    var filtro = { shader: { type: "text", value: preset } };
    Object.defineProperty(filtro, "resources", {
      enumerable: true,
      get: function () {
        var dele = window.EJS_SHADERS && window.EJS_SHADERS[primeiro];
        var codigo = dele && dele.resources && dele.resources[0];
        var lista = [{ name: "ls-nitido.glsl", type: "text", value: GLSL_NITIDO }];
        if (codigo) lista.unshift({ name: "ls-etapa1.glsl", type: codigo.type, value: codigo.value });
        return lista;
      }
    });
    return filtro;
  }
  FILTROS_DO_SITE["ls-suave"] = emDuasEtapas("bicubic", 2);

  /* ---------------------------------------------------------------- o direcional da tela
     ANALÓGICO (o padrão) ou a CRUZ. O analógico é o polegar arrastando: as 8 direções
     da cruz (as diagonais também), sem procurar a seta -- melhor no celular, em pé ou
     deitado. A cruz continua para quem prefere (jogo de luta, por exemplo): troca no
     "Ajustar o controle" e fica guardada no aparelho. O PSP tem analógico de verdade. */
  var CHAVE_DIRECIONAL = "ls-direcional-v1";
  var direcional = "analogico";
  try { direcional = localStorage.getItem(CHAVE_DIRECIONAL) === "cruz" ? "cruz" : "analogico"; } catch (e) { /* padrão */ }
  function controleDaTela(desenho) {
    if (!desenho) return desenho;
    return desenho.map(function (b) {
      if (b.type === "dpad" && direcional === "analogico") {
        // a "zona" do emulador sem joystickInput aperta as setas da cruz pelo ângulo do polegar
        return { type: "zone", id: b.id, location: b.location, left: b.left, top: b.top,
                 joystickInput: false, inputValues: b.inputValues, color: "#ffffff", acao: b.acao };
      }
      return Object.assign({}, b);
    });
  }
  /* O analógico do emulador (nipplejs) vem pequeno (100 px) e sem zona morta: um toque
     leve no meio já andava. Aqui ele fica maior e o centro não anda. O emulador conta o
     curso cheio em 50 px: no maior, a distância é reescalada (o PSP segue certo). */
  (function prepararAnalogico() {
    var TAMANHO = 128, MORTA = 0.24;
    var lib = window.nipplejs;
    function envolver(n) {
      if (!n || typeof n.create !== "function" || n.__lsAnalogico) return n;
      var criar = n.create;
      n.create = function (op) {
        var zona = criar.call(n, Object.assign({}, op, { size: TAMANHO, restOpacity: 0.95, fadeTime: 90 }));
        var raio = TAMANHO / 2, fins = [], ligar = zona.on;
        zona.on = function (tipo, fn) {
          if (tipo === "end") fins.push(fn);
          if (tipo !== "move") return ligar.call(zona, tipo, fn);
          var solto = true;
          return ligar.call(zona, tipo, function (e, info) {
            if (!info) return fn(e, info);
            if (info.distance < raio * MORTA) {
              if (!solto) { solto = true; fins.forEach(function (f) { f(e, info); }); }
              return;
            }
            solto = false;
            fn(e, Object.assign({}, info, { distance: Math.min(raio, info.distance) * 50 / raio }));
          });
        };
        return zona;
      };
      n.__lsAnalogico = true;
      return n;
    }
    try {
      Object.defineProperty(window, "nipplejs", {
        configurable: true, enumerable: true,
        get: function () { return lib; },
        set: function (v) { lib = envolver(v); },
      });
    } catch (e) { /* segue com o do emulador */ }
  })();

  /* ---------------------------------------------------------------- ligar o emulador */
  function ligarEmulador(jogo, externos) {
    window.EJS_player = "#jogo";
    window.EJS_core = config.core;
    // o jogo vai como bytes; o nome (com a extensão certa) diz ao emulador o que é
    window.EJS_gameUrl = jogo;
    window.EJS_gameName = config.nome;
    window.EJS_externalFiles = externos;
    window.EJS_pathtodata = config.dados;
    window.EJS_language = "pt-BR";
    window.EJS_color = config.cor || "#ff3df2";
    window.EJS_backgroundColor = "#000000";
    // o som começa alto o bastante (o padrão do emulador é a metade)
    window.EJS_volume = 0.85;
    // quem tocou em Jogar não toca de novo
    window.EJS_startOnLoaded = true;
    // o teclado que os Comandos ensinam e o controle de Xbox pela posição dos botões
    if (config.controles) window.EJS_defaultControls = config.controles;
    // o controle na tela do celular com os nomes do console (sem "Fast/Slow" no meio)
    if (config.gamepad) window.EJS_VirtualGamepadSettings = controleDaTela(config.gamepad);
    // PSP e DOS: o núcleo de várias linhas (a página veio isolada pelo servidor)
    if (config.threads) window.EJS_threads = true;
    // O NÚCLEO QUE NÃO MORA NO SITE (Super Nintendo, Mega Drive, fliperama...) vem do
    // pacote oficial do EmulatorJS no npm (jsDelivr), com o "plano B" do CDN dele.
    if (config.nucleoExterno && config.nucleo) {
      var n = config.nucleo, caminhos = {};
      ["-wasm.data", "-legacy-wasm.data", "-thread-wasm.data", "-thread-legacy-wasm.data"].forEach(function (fim) {
        caminhos[n + fim] = config.nucleoExterno + n + fim;
      });
      caminhos[n + ".json"] = config.nucleoExterno + "reports/" + n + ".json";
      window.EJS_paths = caminhos;
    }
    // A QUALIDADE DA IMAGEM: o filtro do console e, no computador, o mais caprichado
    // (SABR na arte 2D) e mais resolução por dentro (N64, PSP); o núcleo certo
    var opcoes = {};
    Object.keys(config.opcoes || {}).forEach(function (k) { opcoes[k] = config.opcoes[k]; });
    if (!celular) Object.keys(config.opcoesNoComputador || {}).forEach(function (k) { opcoes[k] = config.opcoesNoComputador[k]; });
    // tela de toque = controle na tela. O emulador decide pelo "nome" do navegador: o iPad
    // (que se diz Mac) e o tablet no modo computador ficavam sem controle nenhum.
    if (celular) opcoes["virtual-gamepad"] = "enabled";
    opcoes.shader = GRAFICOS[nivelAtual].filtro;
    window.EJS_shaders = FILTROS_DO_SITE;
    // os saves do próprio jogo vão para o aparelho a cada 30 s (o padrão do emulador era 5 min:
    // quem fechava antes perdia o que tinha salvado no jogo)
    opcoes["save-save-interval"] = "30";
    window.EJS_defaultOptions = opcoes;
    // a versão dos ajustes do site: subiu, todo mundo começa com os novos (controle pela
    // posição, filtro novo). O jogo salvo fica em outro lugar e continua.
    window.EJS_gameID = 3;
    // fora da barra do emulador: o que não tem servidor (rede, trapaça), o que confunde
    // (gravar a tela, exportar o arquivo de save, "sair") e a tela cheia dele -- a do
    // site (em cima) leva junto os Comandos e deita o celular
    window.EJS_Buttons = {
      cheat: false, netplay: false, exitEmulation: false, cacheManager: false, screenRecord: false,
      saveSavFiles: false, loadSavFiles: false, fullscreen: false, enterFullscreen: false, exitFullscreen: false,
    };
    // os ajustes técnicos saem do menu: fica o que muda a imagem, o som e a velocidade
    window.EJS_hideSettings = ["ejs_threads", "vsync", "videoRotation", "screenshotSource", "screenshotFormat",
      "screenshotUpscale", "screenRecordFPS", "screenRecordFormat", "screenRecordUpscale", "screenRecordVideoBitrate",
      "screenRecordAudioBitrate", "menubarBehavior", "altKeyboardInput"];
    // O CONTROLE NA TELA DO CELULAR. O emulador só desenha o controle quando o toque foi
    // no botão "Start" DELE; com o jogo começando sozinho (o toque foi no Jogar do site),
    // ele achava que não era celular -- e o controle nunca aparecia. Aqui ele fica sabendo.
    window.EJS_ready = function () {
      if (celular && window.EJS_emulator) window.EJS_emulator.touch = true;
      remendarCfg(window.EJS_GameManager);
    };
    window.EJS_onGameStart = function () {
      // o emulador já copiou tudo para a pasta dele: solta as cópias daqui (memória)
      Object.keys(externos).forEach(function (chave) { delete externos[chave]; });
      window.EJS_gameUrl = null;
      try { localStorage.setItem(marcaDoNucleo, "1"); } catch (e) { /* nada */ }
      consoleLigou();
    };
    vigiarErroDoEmulador();
    var loader = document.createElement("script");
    loader.src = config.dados + "loader.js";
    loader.onerror = function () { falhou("Não deu para abrir o emulador. Confira a internet e tente de novo."); };
    document.body.appendChild(loader);
  }

  /* O emulador escreve o progresso e os erros num texto dele (que fica por baixo da
     abertura): a abertura repete, e o erro aparece com "Tentar de novo". */
  var vigiaDoTexto = null;
  function vigiarErroDoEmulador() {
    var vigia = vigiaDoTexto = new MutationObserver(function () {
      var texto = document.querySelector("#jogo .ejs_loading_text");
      if (!texto || jogando) return;
      if (texto.classList.contains("ejs_error_text")) {
        vigia.disconnect();
        falhou(texto.textContent.replace(/\s+/g, " ").trim() || "O emulador não conseguiu abrir este jogo.");
      } else if (texto.textContent.trim()) {
        mostrar(texto.textContent.trim(), undefined);
      }
    });
    vigia.observe(document.getElementById("jogo"), { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ["class"] });
  }

  /* ---------------------------------------------------------------- tela cheia e celular deitado */
  var raiz = document.documentElement;
  var podeTelaCheia = app ? app.podeTelaCheia : !!(raiz.requestFullscreen || raiz.webkitRequestFullscreen);
  function emTelaCheia() { return app ? app.emTelaCheia() : !!(document.fullscreenElement || document.webkitFullscreenElement); }
  function entrarTelaCheia() {
    if (app) return app.pedirTelaCheia(emPe);
    var pedido = raiz.requestFullscreen ? raiz.requestFullscreen({ navigationUI: "hide" }) : raiz.webkitRequestFullscreen();
    return Promise.resolve(pedido).then(function () {
      if (!celular || !screen.orientation || !screen.orientation.lock) return;
      return screen.orientation.lock(emPe ? "portrait" : "landscape").catch(function () { /* o aparelho não deixa */ });
    });
  }
  function sairTelaCheia() {
    if (app) return app.telaCheia(emPe);
    if (document.exitFullscreen) return document.exitFullscreen();
    if (document.webkitExitFullscreen) return document.webkitExitFullscreen();
  }
  function atualizarBotaoCheia() {
    var cheia = emTelaCheia();
    corpo.classList.toggle("is-tela-cheia", cheia);
    var icone = botaoCheia.querySelector("use");
    if (icone) icone.setAttribute("href", cheia ? "#i-sair-cheia" : "#i-cheia");
    botaoCheia.querySelector("[data-pl-tela-cheia-texto]").textContent = cheia ? "Sair da tela cheia" : "Tela cheia";
  }
  botaoCheia.addEventListener("click", function () {
    if (!podeTelaCheia) {
      // o iPhone não deixa um site ocupar a tela toda; o atalho na tela de início deixa
      avisar("No iPhone: toque em Compartilhar e em “Adicionar à Tela de Início”. Aberto por lá, o jogo ocupa a tela toda.", 7000);
      return;
    }
    if (emTelaCheia()) sairTelaCheia(); else entrarTelaCheia().catch(function () {});
  });
  document.addEventListener("fullscreenchange", atualizarBotaoCheia);
  document.addEventListener("webkitfullscreenchange", atualizarBotaoCheia);
  if (app) {
    app.documento.addEventListener("fullscreenchange", atualizarBotaoCheia);
    app.documento.addEventListener("webkitfullscreenchange", atualizarBotaoCheia);
    window.addEventListener("pagehide", function () {
      app.documento.removeEventListener("fullscreenchange", atualizarBotaoCheia);
      app.documento.removeEventListener("webkitfullscreenchange", atualizarBotaoCheia);
    });
    atualizarBotaoCheia();
  }

  /* Em pé, o jogo continua jogável: o recado de deitar o celular é pequeno, no alto, não tapa
     nada e some sozinho em alguns segundos (seção 187; antes era uma tela inteira com botão). */
  var girarIgnorado = false, girarRelogio = 0;
  function conferirGiro() {
    if (!girar) return;
    var precisa = celular && jogando && !emPe && !girarIgnorado && consulta("(orientation: portrait)");
    if (precisa && girar.hidden) {
      clearTimeout(girarRelogio);
      girarRelogio = setTimeout(function () { girarIgnorado = true; girar.hidden = true; }, 4500);
    }
    girar.hidden = !precisa;
  }
  if (girar) {
    $("[data-pl-girar-ignorar]").addEventListener("click", function () { girarIgnorado = true; clearTimeout(girarRelogio); conferirGiro(); });
    window.addEventListener("resize", conferirGiro);
    window.addEventListener("orientationchange", conferirGiro);
  }

  /* As teclas vão para o quadro do emulador (#jogo) só quando ele está com o foco: depois
     de um clique na interface do site, o foco volta para o jogo -- senão o Enter (Start)
     apertaria de novo o último botão clicado. */
  function devolverFoco() {
    if (!jogando || (painel && !painel.hidden)) return;
    var quadro = document.getElementById("jogo");
    if (quadro) quadro.focus({ preventScroll: true });
  }
  barra.addEventListener("click", function (e) {
    if (e.target.closest("button") && e.detail > 0) setTimeout(devolverFoco, 0); // clique de mouse ou toque
  });

  /* ---------------------------------------------------------------- o menu do jogo (seção 187)
     Por cima do jogo, só o botão pequeno do canto: aceso no começo e ao mexer o mouse (ou ao
     tocar nele), esmaece sozinho depois de uns segundos. As opções -- Tela cheia, Comandos,
     Imagem, Ajustar o controle, Salvar e ajustes e Sair do jogo -- ficam no menu curto, que
     só abre quando a pessoa pede; enquanto ele está aberto, o jogo espera. Os nomes antigos
     (mostrarBarra / esconderBarra) seguem: agora acendem e esmaecem o botão. */
  var botaoMais = $("[data-pl-mais]");
  var fundoOpcoes = $("[data-pl-opcoes-fundo]");
  var tempoBarra = null;
  var opcoesAbertas = false;
  var pausadoPeloMenu = false;
  function esconderBarra() {
    if (!botaoMais) return;
    var ocupado = !jogando || opcoesAbertas || (painel && !painel.hidden) || (menuImagem && !menuImagem.hidden) ||
      botaoMais.matches(":hover") || document.activeElement === botaoMais;
    if (ocupado) { mostrarBarra(); return; }
    botaoMais.classList.add("is-quieto");
  }
  function mostrarBarra(tempo) {
    if (!botaoMais) return;
    botaoMais.classList.remove("is-quieto");
    clearTimeout(tempoBarra);
    tempoBarra = setTimeout(esconderBarra, tempo || 3000);
  }
  function abrirOpcoes(abrir) {
    if (!botaoMais) return;
    opcoesAbertas = !!abrir;
    barra.hidden = !abrir;
    if (fundoOpcoes) fundoOpcoes.hidden = !abrir;
    botaoMais.setAttribute("aria-expanded", abrir ? "true" : "false");
    var emu = window.EJS_emulator;
    // o jogo espera enquanto a pessoa escolhe (e volta de onde parou)
    try {
      if (abrir && jogando && emu && !emu.paused) {
        pausadoPeloMenu = true;
        // a foto ("Continuar de onde parou") sai no quadro seguinte e só então o jogo pausa:
        // o tranco dela cai na hora em que o jogo para mesmo (seção 188)
        var pausarAgora = function () {
          if (opcoesAbertas && pausadoPeloMenu && !emu.paused) { try { emu.pause(); } catch (e) { /* segue */ } }
        };
        if (podeGuardarEstado()) {
          renovarFoto();
          setTimeout(pausarAgora, 60);
        } else {
          pausarAgora();
        }
      }
      if (!abrir && pausadoPeloMenu && emu) { pausadoPeloMenu = false; emu.play(); }
    } catch (e) { pausadoPeloMenu = false; }
    if (abrir) {
      atualizarBotaoCheia(); // a tela inteira do palco (CSS, no iPhone) não avisa quando muda
      if (menuImagem && !menuImagem.hidden) abrirMenuImagem(false);
      var primeiro = barra.querySelector(".pl-barra-acoes > :not([hidden])");
      if (primeiro) primeiro.focus({ preventScroll: true });
      mostrarBarra(60000);
    } else {
      mostrarBarra();
    }
  }
  if (botaoMais) {
    botaoMais.addEventListener("click", function () {
      abrirOpcoes(!opcoesAbertas);
      if (!opcoesAbertas) devolverFoco();
    });
    if (fundoOpcoes) fundoOpcoes.addEventListener("click", function () { abrirOpcoes(false); devolverFoco(); });
    // a escolha fecha o menu ANTES da ação dela (Comandos, Imagem e o controle abrem por cima)
    barra.addEventListener("click", function (e) {
      if (e.target.closest("button, a")) abrirOpcoes(false);
    }, true);
    document.addEventListener("keydown", function (e) {
      if (e.key === "Escape" && opcoesAbertas) { e.stopPropagation(); abrirOpcoes(false); botaoMais.focus({ preventScroll: true }); }
    }, true);
    botaoMais.addEventListener("focus", function () { mostrarBarra(8000); });
    // no computador, o mouse acende o botão; no celular, ele fica esmaecido no canto, a um toque
    if (!celular) document.addEventListener("mousemove", function () { if (jogando) mostrarBarra(); }, { passive: true });
  }

  /* O MENU DO EMULATORJS (a barra de baixo dele: reiniciar, pausar, salvar, carregar, volume,
     ajustes) ficava ABERTO sozinho: ele o abre ao ligar o jogo e só o fecha depois de 3 s se
     o jogo estiver rodando -- e o site deixa o jogo parado até o Jogar, então ficava na tela,
     no celular por cima do Jogar. Agora ele só aparece quando a pessoa pede ("Salvar e
     ajustes"): o CSS o esconde (.pl:not(.is-menu-emulador)) e o mouse não o acende mais. */
  function fecharMenuDoEmulador() {
    var emu = window.EJS_emulator;
    try { if (emu && emu.menu) emu.menu.close(); } catch (e) { /* segue */ }
    corpo.classList.remove("is-menu-emulador");
  }
  var vigiaDoMenu = null;
  function vigiarMenuDoEmulador() {
    var barraDele = document.querySelector("#jogo .ejs_menu_bar");
    if (!barraDele || vigiaDoMenu) return;
    // quando ele se fecha (sozinho ou pelo toque), volta a ficar escondido
    vigiaDoMenu = new MutationObserver(function () {
      if (barraDele.classList.contains("ejs_menu_bar_hidden")) corpo.classList.remove("is-menu-emulador");
    });
    vigiaDoMenu.observe(barraDele, { attributes: true, attributeFilter: ["class"] });
  }
  // um toque fora dele (no jogo) fecha; dentro dele, nas janelas e nos ajustes dele, não
  document.addEventListener("pointerdown", function (e) {
    if (!corpo.classList.contains("is-menu-emulador")) return;
    if (e.target.closest && e.target.closest(".ejs_menu_bar, .ejs_settings_parent, .ejs_popup_container, .ejs_context_menu, [data-pl-mais], [data-pl-barra]")) return;
    fecharMenuDoEmulador();
  }, true);

  /* "Salvar e ajustes": a barra do emulador (salvar e carregar o jogo, som, ajustes) */
  if (botaoMenu) {
    botaoMenu.hidden = true;
    botaoMenu.addEventListener("click", function () {
      var emu = window.EJS_emulator;
      if (!emu || !emu.menu) return;
      vigiarMenuDoEmulador();
      corpo.classList.add("is-menu-emulador");
      emu.menu.open(true); // fica até a pessoa tocar fora dele
    });
  }

  /* ---------------------------------------------------------------- os comandos */
  var abas = painel ? Array.prototype.slice.call(painel.querySelectorAll("[data-pl-aba]")) : [];
  var lista = painel && painel.querySelector("[data-pl-lista]");
  function escolherAba(qual, focar) {
    if (!lista) return;
    abas.forEach(function (aba) {
      var ativa = aba.dataset.plAba === qual;
      aba.setAttribute("aria-selected", ativa ? "true" : "false");
      aba.tabIndex = ativa ? 0 : -1;
      if (ativa) lista.setAttribute("aria-labelledby", aba.id);
      if (ativa && focar) aba.focus();
    });
    lista.className = "pl-lista pl-lista--" + qual;
    Array.prototype.forEach.call(painel.querySelectorAll("[data-pl-dica]"), function (p) { p.hidden = p.dataset.plDica !== qual; });
  }
  abas.forEach(function (aba, i) {
    aba.addEventListener("click", function () { escolherAba(aba.dataset.plAba); });
    aba.addEventListener("keydown", function (e) {
      if (e.key !== "ArrowRight" && e.key !== "ArrowLeft") return;
      e.preventDefault();
      escolherAba(abas[(i + (e.key === "ArrowRight" ? 1 : abas.length - 1)) % abas.length].dataset.plAba, true);
    });
  });
  function controleLigado() {
    try {
      return Array.prototype.some.call(navigator.getGamepads ? navigator.getGamepads() : [], function (g) { return g && g.connected; });
    } catch (e) { return false; }
  }
  escolherAba(controleLigado() ? "controle" : celular ? "celular" : "teclado");

  var pausadoPeloPainel = false;
  function abrirComandos(abrir) {
    if (!painel) return;
    painel.hidden = !abrir;
    botaoComandos.setAttribute("aria-expanded", abrir ? "true" : "false");
    var emu = window.EJS_emulator;
    // o jogo espera enquanto a pessoa lê (e volta de onde parou)
    try {
      if (abrir && jogando && emu && !emu.paused) { emu.pause(); pausadoPeloPainel = true; }
      if (!abrir && pausadoPeloPainel && emu) { emu.play(); pausadoPeloPainel = false; }
    } catch (e) { pausadoPeloPainel = false; }
    if (abrir) {
      mostrarDisco();
      escolherAba(controleLigado() ? "controle" : celular ? "celular" : (lista.className.split("--")[1] || "teclado"));
      painel.querySelector("[data-pl-fechar-comandos]").focus();
      mostrarBarra(60000);
    } else {
      mostrarBarra();
      devolverFoco();
    }
  }
  if (painel && botaoComandos) {
    botaoComandos.addEventListener("click", function () { abrirComandos(painel.hidden); });
    painel.querySelector("[data-pl-fechar-comandos]").addEventListener("click", function () { abrirComandos(false); });
    painel.addEventListener("click", function (e) { if (e.target === painel) abrirComandos(false); });
    document.addEventListener("keydown", function (e) {
      if (e.key === "Escape" && !painel.hidden) { e.stopPropagation(); abrirComandos(false); }
    }, true);
  }

  /* ---------------------------------------------------------------- o controle de Xbox */
  window.addEventListener("gamepadconnected", function (e) {
    var nome = (e.gamepad && e.gamepad.id || "").replace(/\s*\(.*$/, "").trim();
    avisar("Controle conectado" + (nome ? ": " + nome : "") + ". Já pode jogar com ele.", 4500);
    if (painel && !painel.hidden) escolherAba("controle");
    if (!jogando && !pronto.hidden) {
      dicaPronto.textContent = progressoSalvo && botaoContinuar
        ? "No controle: A continua de onde parou, Y começa do início."
        : "Aperte A no controle ou toque em Jogar.";
    }
  });
  /* O ANALÓGICO ESQUERDO TAMBÉM ANDA COMO A CRUZ. Muito jogo só lê a cruz (o Crash do
     PlayStation, os de Super Nintendo, Mega Drive, GBA...): com o controle de Xbox, as
     setas andavam e o analógico não fazia nada -- ele ia só para o "analógico do console",
     que esses jogos não olham. Aqui o analógico aperta a cruz junto, com diagonal e com
     folga (aperta passando da metade, solta abaixo de 35%: sem pisca-pisca), e nunca solta
     uma seta que a cruz de verdade está segurando. O analógico do console continua indo
     para os jogos que o usam. No N64 e no PSP o analógico já é o do próprio console. */
  var CRUZ_PELO_ANALOGICO = ["n64", "psp"].indexOf(config.core) === -1;
  var setasDoAnalogico = {}; // "jogador:seta" -> apertada pelo analógico
  // RetroPad: 4 cima, 5 baixo, 6 esquerda, 7 direita; no controle padrão: 12, 13, 14, 15
  var SETAS = [[4, 12, 1, -1], [5, 13, 1, 1], [6, 14, 0, -1], [7, 15, 0, 1]];
  /* View + Menu (Select + Start) SEGURADOS por 0,7 s: pausa e abre os Comandos (de novo,
     ou o B, fecha e volta ao jogo). Um toque rápido nos dois continua indo para o jogo. */
  var atalhoDesde = 0, atalhoFeito = false, bAntes = false, yAntes = false;
  function atalhoDoControle(pads) {
    var juntos = false, b = false;
    for (var i = 0; i < pads.length; i++) {
      var botoes = pads[i] && pads[i].buttons;
      if (!botoes) continue;
      if (botoes[8] && botoes[8].pressed && botoes[9] && botoes[9].pressed) juntos = true;
      if (botoes[1] && botoes[1].pressed) b = true;
    }
    if (!juntos) { atalhoDesde = 0; atalhoFeito = false; }
    else if (!atalhoDesde) atalhoDesde = Date.now();
    else if (!atalhoFeito && Date.now() - atalhoDesde > 700) { atalhoFeito = true; if (painel) abrirComandos(painel.hidden); }
    if (b && !bAntes && painel && !painel.hidden) abrirComandos(false);
    bAntes = b;
    var y = false;
    for (var k = 0; k < pads.length; k++) { var bt = pads[k] && pads[k].buttons; if (bt && bt[3] && bt[3].pressed) y = true; }
    if (y && !yAntes && painel && !painel.hidden && quantosDiscos() > 1) trocarDisco();
    yAntes = y;
  }
  /* O CONTROLE QUE JÁ ESTAVA LIGADO. O emulador (EmulatorJS 4.2.3) só põe um controle no
     Jogador 1 quando o vê conectar DEPOIS de montar o menu de controles -- e ele procura os
     controles uma primeira vez antes disso, quando ainda ninguém escuta. Quem já chega com o
     controle ligado (no launcher, no celular, no .exe) ficava com o aviso "conectado" e o jogo
     sem receber nenhum botão. Aqui todo controle que o emulador enxerga e não está em nenhum
     jogador entra no primeiro lugar vago (Jogador 1, depois 2...). */
  function ligarControles(emu) {
    var lista = emu.gamepad && emu.gamepad.gamepads;
    if (!lista || !lista.length || !emu.gamepadSelection || !emu.gamepadSelection.length) return;
    var mudou = false;
    for (var i = 0; i < lista.length; i++) {
      var g = lista[i];
      if (!g || g.id === undefined) continue;
      var chave = g.id + "_" + g.index;
      if (emu.gamepadSelection.indexOf(chave) !== -1) continue;
      var vaga = emu.gamepadSelection.indexOf("");
      if (vaga === -1) break;
      emu.gamepadSelection[vaga] = chave;
      mudou = true;
    }
    if (mudou && typeof emu.updateGamepadLabels === "function") {
      try { emu.updateGamepadLabels(); } catch (e) { /* o menu de controles ainda vai se montar */ }
    }
  }
  // a cada 10 ms, como o próprio emulador lê o controle (o quadro desenhado pode demorar)
  function analogicoNaCruz() {
    setTimeout(analogicoNaCruz, 10);
    var emu = window.EJS_emulator;
    if (!emu || !emu.gameManager || !emu.gamepadSelection) return;
    ligarControles(emu);
    if (!jogando) return;
    var pads;
    try { pads = navigator.getGamepads ? navigator.getGamepads() : []; } catch (e) { return; }
    atalhoDoControle(pads);
    if (!CRUZ_PELO_ANALOGICO) return;
    for (var p = 0; p < pads.length; p++) {
      var pad = pads[p];
      if (!pad || !pad.connected || !pad.axes || pad.axes.length < 2) continue;
      var jogador = emu.gamepadSelection.indexOf(pad.id + "_" + pad.index);
      if (jogador < 0 || jogador > 3) continue;
      for (var k = 0; k < SETAS.length; k++) {
        var s = SETAS[k];
        var valor = pad.axes[s[2]] * s[3];
        var chave = jogador + ":" + s[0];
        var cruz = pad.buttons[s[1]] && pad.buttons[s[1]].pressed;
        if (!setasDoAnalogico[chave] && valor > 0.5) {
          setasDoAnalogico[chave] = true;
          if (!cruz) emu.gameManager.simulateInput(jogador, s[0], 1);
        } else if (setasDoAnalogico[chave] && valor < 0.35) {
          setasDoAnalogico[chave] = false;
          if (!cruz) emu.gameManager.simulateInput(jogador, s[0], 0);
        }
      }
    }
  }
  setTimeout(analogicoNaCruz, 500);
  function soltarSetasDoAnalogico() {
    // o controle saiu com o analógico inclinado: nenhuma seta fica presa
    var emu = window.EJS_emulator;
    Object.keys(setasDoAnalogico).forEach(function (chave) {
      if (!setasDoAnalogico[chave]) return;
      setasDoAnalogico[chave] = false;
      var partes = chave.split(":");
      try { if (emu && emu.gameManager) emu.gameManager.simulateInput(Number(partes[0]), Number(partes[1]), 0); } catch (e) { /* já saiu */ }
    });
  }
  /* ESPETOU / TIROU, DE VERDADE. O aviso do navegador de que o controle saiu nem sempre
     chega (cabo puxado, Bluetooth que cai, o jogo dentro do launcher): quem tirava o
     controle no celular ficava sem o controle da tela, e a aba de Comandos continuava a do
     controle. O estado agora é conferido a cada segundo, além dos avisos: saiu o último
     controle, tudo volta ao normal -- o controle da tela reaparece, os Comandos voltam para
     o teclado (ou o celular), a dica do Jogar volta, nenhuma seta fica presa. */
  var haviaControle = controleLigado();
  function dicaDoPronto() {
    if (jogando || pronto.hidden) return;
    dicaPronto.textContent = controleLigado()
      ? (progressoSalvo && botaoContinuar ? "No controle: A continua de onde parou, Y começa do início." : "Aperte A no controle ou toque em Jogar.")
      : celular ? (podeTelaCheia ? "Abre em tela cheia, " + (emPe ? "em pé." : "deitado.") : "Deite o celular para ver maior.")
        : (podeTelaCheia ? "Abre em tela cheia. " : "") + "Ou aperte Enter; um controle de Xbox também vale.";
  }
  function acertarControle() {
    var tem = controleLigado();
    var emu = window.EJS_emulator;
    if (celular && jogando && emu && emu.virtualGamepad) {
      var some = tem ? "none" : "";
      if (emu.virtualGamepad.style.display !== some) emu.virtualGamepad.style.display = some;
    }
    if (tem === haviaControle) return;
    haviaControle = tem;
    dicaDoPronto();
    if (tem) {
      if (painel && !painel.hidden) escolherAba("controle");
      return;
    }
    soltarSetasDoAnalogico();
    atalhoDesde = 0; atalhoFeito = false; bAntes = false; yAntes = false;
    if (painel && !painel.hidden) escolherAba(celular ? "celular" : "teclado");
    avisar("Controle desconectado." + (celular ? " O controle da tela voltou." : " Teclado e mouse valem como antes."), 3500);
  }
  window.addEventListener("gamepadconnected", function () { acertarControle(); });
  window.addEventListener("gamepaddisconnected", function () { setTimeout(acertarControle, 0); });
  setInterval(acertarControle, 1000);

  /* ---------------------------------------------------------------- o controle do seu jeito (HUD)
     Como nos jogos de celular: arrastar cada botão, aumentar um só ou todos, e a
     transparência. Fica guardado no aparelho, por console (o do PlayStation é um,
     o do Super Nintendo é outro). As peças mudam pelas propriedades "translate" e
     "scale" do CSS: o emulador mede o botão a cada toque, então ele continua
     respondendo no lugar novo. */
  var hud = $("[data-pl-hud]");
  var botaoHud = $("[data-pl-hud-abrir]");
  var CHAVE_HUD = "ls-hud-v1-" + config.core;
  var ajuste = { escala: 1, opacidade: 1, pecas: {} };
  try { ajuste = Object.assign(ajuste, JSON.parse(localStorage.getItem(CHAVE_HUD) || "{}")); } catch (e) { /* padrão */ }
  var pecas = [];        // [{el, chave, nome}]
  var escolhida = null;
  var editando = false;

  function acharPecas() {
    var pai = document.querySelector("#jogo .ejs_virtualGamepad_parent");
    if (!pai) return [];
    var vistas = {};
    var lista = [];
    Array.prototype.forEach.call(pai.querySelectorAll("[class*='b_']"), function (el) {
      var classe = Array.prototype.filter.call(el.classList, function (c) { return c.indexOf("b_") === 0; })[0];
      if (!classe) return;
      // o direcional: o que se vê e se toca é a cruz de dentro
      var alvo = el.classList.contains("ejs_virtualGamepad_button") ? el : (el.querySelector(".ejs_dpad_main") || el);
      var chave = classe + (vistas[classe] ? "-" + (vistas[classe] + 1) : "");
      vistas[classe] = (vistas[classe] || 0) + 1;
      var nome = el.classList.contains("ejs_virtualGamepad_button") ? "botão " + (el.getAttribute("data-letra") || el.textContent || "").trim()
        : alvo.classList.contains("ejs_dpad_main") ? "direcional" : "analógico";
      alvo.setAttribute("data-pl-peca", chave);
      lista.push({ el: alvo, chave: chave, nome: nome });
    });
    return lista;
  }
  function aplicarPeca(p) {
    var a = ajuste.pecas[p.chave] || {};
    p.el.style.translate = (a.x || a.y) ? (a.x || 0) + "px " + (a.y || 0) + "px" : "";
    var escala = (a.s || 1) * (ajuste.escala || 1);
    p.el.style.scale = escala === 1 ? "" : String(escala);
  }
  function aplicarHud() {
    if (!pecas.length) pecas = acharPecas();
    pecas.forEach(aplicarPeca);
    var pai = document.querySelector("#jogo .ejs_virtualGamepad_parent");
    if (pai) pai.style.opacity = ajuste.opacidade < 1 ? String(ajuste.opacidade) : "";
  }
  function guardarHud() {
    try { localStorage.setItem(CHAVE_HUD, JSON.stringify(ajuste)); } catch (e) { /* só não guarda */ }
  }

  var faixaTamanho = hud && hud.querySelector("[data-pl-hud-tamanho]");
  var faixaOpacidade = hud && hud.querySelector("[data-pl-hud-opacidade]");
  function mostrarFaixas() {
    var nome = hud.querySelector("[data-pl-hud-tamanho-nome]");
    var valor = escolhida ? ((ajuste.pecas[escolhida.chave] || {}).s || 1) : (ajuste.escala || 1);
    nome.textContent = escolhida ? "Tamanho do " + escolhida.nome : "Tamanho de todos";
    faixaTamanho.value = Math.round(valor * 100);
    hud.querySelector("[data-pl-hud-tamanho-valor]").textContent = Math.round(valor * 100) + "%";
    faixaOpacidade.value = Math.round((ajuste.opacidade || 1) * 100);
    hud.querySelector("[data-pl-hud-opacidade-valor]").textContent = Math.round((ajuste.opacidade || 1) * 100) + "%";
  }
  function escolher(p) {
    pecas.forEach(function (x) { x.el.classList.toggle("is-escolhida", x === p); });
    escolhida = p;
    mostrarFaixas();
  }

  /* arrastar: o toque não chega ao emulador enquanto se edita (o jogo está parado) */
  var arrasto = null;
  function pecaDoToque(alvo) {
    var el = alvo && alvo.closest ? alvo.closest("[data-pl-peca]") : null;
    return el ? pecas.filter(function (p) { return p.el === el; })[0] : null;
  }
  function bloquearToque(e) {
    if (!editando || (hud && hud.contains(e.target))) return;
    e.stopPropagation();
    if (e.cancelable) e.preventDefault();
  }
  ["touchstart", "touchmove", "touchend", "touchcancel"].forEach(function (tipo) {
    document.addEventListener(tipo, bloquearToque, { capture: true, passive: false });
  });
  document.addEventListener("pointerdown", function (e) {
    if (!editando || hud.contains(e.target)) return;
    var p = pecaDoToque(e.target);
    if (!p) { escolher(null); return; }
    var a = ajuste.pecas[p.chave] || {};
    arrasto = { p: p, x0: e.clientX, y0: e.clientY, x: a.x || 0, y: a.y || 0, mexeu: false, id: e.pointerId };
    e.preventDefault();
  }, true);
  document.addEventListener("pointermove", function (e) {
    if (!arrasto || e.pointerId !== arrasto.id) return;
    var dx = e.clientX - arrasto.x0, dy = e.clientY - arrasto.y0;
    if (!arrasto.mexeu && Math.abs(dx) + Math.abs(dy) < 6) return;
    arrasto.mexeu = true;
    var a = ajuste.pecas[arrasto.p.chave] = ajuste.pecas[arrasto.p.chave] || {};
    a.x = Math.round(arrasto.x + dx);
    a.y = Math.round(arrasto.y + dy);
    aplicarPeca(arrasto.p);
    // não deixa sair da tela
    var r = arrasto.p.el.getBoundingClientRect();
    var ajusteX = r.left < 0 ? -r.left : r.right > innerWidth ? innerWidth - r.right : 0;
    var ajusteY = r.top < 0 ? -r.top : r.bottom > innerHeight ? innerHeight - r.bottom : 0;
    if (ajusteX || ajusteY) { a.x += Math.round(ajusteX); a.y += Math.round(ajusteY); aplicarPeca(arrasto.p); }
  }, true);
  document.addEventListener("pointerup", function (e) {
    if (!arrasto || e.pointerId !== arrasto.id) return;
    if (!arrasto.mexeu) escolher(arrasto.p); // um toque sem arrastar escolhe a peça
    arrasto = null;
  }, true);

  /* Cada botão do controle da tela ganha o ícone do que faz (ver o comentário onde é
     chamado). Função à parte: a troca analógico/cruz refaz o controle e rotula de novo. */
  function rotularBotoes() {
    var svgNS = "http://www.w3.org/2000/svg";
    Object.keys(config.legendas || {}).forEach(function (id) {
      var rotulo = config.legendas[id] || {};
      Array.prototype.forEach.call(document.querySelectorAll("#jogo .ejs_virtualGamepad_button.b_" + id), function (el) {
        if (el.classList.contains("pl-com-icone")) return;
        var letra = (el.textContent || "").trim();
        el.setAttribute("data-letra", letra);
        if (rotulo.texto) el.setAttribute("title", letra + ": " + rotulo.texto);
        var redondo = !el.closest(".ejs_virtualGamepad_bottom") && !/\bb_(l|r|l2|r2|z)\b/.test(el.className);
        if (!rotulo.icone || !redondo) {
          if (rotulo.texto && redondo) el.setAttribute("data-acao", rotulo.texto);
          return;
        }
        el.classList.add("pl-com-icone");
        el.textContent = "";
        var icone = document.createElementNS(svgNS, "svg");
        icone.setAttribute("class", "pl-ico-botao");
        icone.setAttribute("aria-hidden", "true");
        var uso = document.createElementNS(svgNS, "use");
        uso.setAttribute("href", "#a-" + rotulo.icone);
        icone.appendChild(uso);
        el.appendChild(icone);
        var selo = document.createElement("span");
        selo.className = "pl-letra";
        selo.textContent = letra;
        el.appendChild(selo);
      });
    });
  }

  function abrirHud() {
    if (!hud || !jogando) return;
    pecas = acharPecas();
    if (!pecas.length) { avisar("Este jogo usa o controle de toque do próprio console."); return; }
    editando = true;
    corpo.classList.add("pl-editando");
    hud.hidden = false;
    var emu = window.EJS_emulator;
    try { if (emu && !emu.paused) { emu.pause(); pausadoPeloPainel = true; } } catch (e) { /* segue */ }
    escolher(null);
  }
  function fecharHud() {
    editando = false;
    arrasto = null;
    corpo.classList.remove("pl-editando");
    hud.hidden = true;
    escolher(null);
    guardarHud();
    var emu = window.EJS_emulator;
    try { if (pausadoPeloPainel && emu) { emu.play(); pausadoPeloPainel = false; } } catch (e) { pausadoPeloPainel = false; }
    // o analógico (nipplejs) mede a área dele de novo
    window.dispatchEvent(new Event("resize"));
    devolverFoco();
    avisar("Controle guardado neste aparelho.", 2500);
  }
  if (hud && botaoHud) {
    botaoHud.addEventListener("click", abrirHud);
    hud.querySelector("[data-pl-hud-pronto]").addEventListener("click", fecharHud);
    // ANALÓGICO ou CRUZ: troca na hora (o controle da tela é refeito, no lugar e no tamanho ajustados)
    var escolhaDirecional = hud.querySelectorAll("[data-pl-direcional]");
    var temDirecional = (config.gamepad || []).some(function (b) { return b.type === "dpad"; });
    var caixaDirecional = hud.querySelector("[data-pl-direcional-caixa]");
    if (caixaDirecional) caixaDirecional.hidden = !temDirecional;
    function marcarDirecional() {
      escolhaDirecional.forEach(function (b) { b.setAttribute("aria-pressed", b.dataset.plDirecional === direcional ? "true" : "false"); });
    }
    marcarDirecional();
    escolhaDirecional.forEach(function (botao) {
      botao.addEventListener("click", function () {
        if (botao.dataset.plDirecional === direcional) return;
        direcional = botao.dataset.plDirecional;
        try { localStorage.setItem(CHAVE_DIRECIONAL, direcional); } catch (e) { /* só não guarda */ }
        marcarDirecional();
        var emu = window.EJS_emulator;
        if (!emu || typeof emu.setVirtualGamepad !== "function" || !emu.virtualGamepad) return;
        var visivel = emu.virtualGamepad.style.display !== "none";
        emu.virtualGamepad.remove();
        emu.config.VirtualGamepadSettings = controleDaTela(config.gamepad);
        emu.setVirtualGamepad();
        if (!visivel) emu.virtualGamepad.style.display = "none";
        rotularBotoes();
        pecas = acharPecas();
        aplicarHud();
        if (editando) pecas.forEach(function (p) { p.el.classList.add("is-editavel"); });
        escolher(null);
      });
    });
    hud.querySelector("[data-pl-hud-restaurar]").addEventListener("click", function () {
      ajuste = { escala: 1, opacidade: 1, pecas: {} };
      aplicarHud();
      escolher(null);
    });
    faixaTamanho.addEventListener("input", function () {
      var v = Number(faixaTamanho.value) / 100;
      if (escolhida) {
        var a = ajuste.pecas[escolhida.chave] = ajuste.pecas[escolhida.chave] || {};
        a.s = v;
      } else {
        ajuste.escala = v;
      }
      aplicarHud();
      mostrarFaixas();
    });
    faixaOpacidade.addEventListener("input", function () {
      ajuste.opacidade = Number(faixaOpacidade.value) / 100;
      aplicarHud();
      mostrarFaixas();
    });
  }

  /* ---------------------------------------------------------------- continuar de onde parou */
  // O ESTADO do jogo (o ponto exato) fica no aparelho (jogo-progresso.js): ao sair -- fechar
  // a aba, trocar de app, Voltar -- e a cada minuto jogando. Na volta, a abertura oferece
  // "Continuar de onde parou". Os saves do PRÓPRIO jogo (o "salvar" do menu do jogo) o
  // emulador guarda sozinho; aqui eles vão para o aparelho a cada 30 s e ao sair.
  var guardaProgresso = window.LSProgresso || null;
  var chaveProgresso = (config.jogo || config.nome) + "|" + config.core;
  var progressoSalvo = null;
  var lendoProgresso = guardaProgresso ? guardaProgresso.ler(chaveProgresso).catch(function () { return null; }) : Promise.resolve(null);
  var estadoParaCarregar = null;
  var jogandoDesde = 0;
  var salvando = null;
  var ultimaFoto = null;
  var caixaContinuar = $("[data-pl-continuar-caixa]");
  var botaoContinuar = $("[data-pl-continuar]");
  var textoJogar = $("[data-pl-jogar-texto]");

  function haQuanto(quando) {
    var minutos = Math.max(0, Math.round((Date.now() - quando) / 60000));
    if (minutos < 1) return "agora há pouco";
    if (minutos < 60) return "há " + minutos + " min";
    var horas = Math.round(minutos / 60);
    if (horas < 24) return "há " + horas + " h";
    var dias = Math.round(horas / 24);
    if (dias === 1) return "ontem";
    if (dias < 30) return "há " + dias + " dias";
    return "em " + new Date(quando).toLocaleDateString("pt-BR");
  }
  function mostrarContinuar(salvo) {
    progressoSalvo = salvo && salvo.estado && salvo.estado.byteLength ? salvo : null;
    if (!caixaContinuar || !progressoSalvo) return;
    caixaContinuar.hidden = false;
    $("[data-pl-continuar-quando]").textContent = "Você parou " + haQuanto(progressoSalvo.quando) + ".";
    var foto = $("[data-pl-continuar-foto]");
    if (progressoSalvo.imagem && foto) { foto.src = progressoSalvo.imagem; foto.hidden = false; }
    ultimaFoto = progressoSalvo.imagem || null;
    if (textoJogar) textoJogar.textContent = "Começar do início";
    botaoJogar.classList.add("pl-jogar--outro");
  }
  function podeGuardarEstado() {
    var emu = window.EJS_emulator;
    if (!guardaProgresso || !jogando || !emu || !emu.gameManager || estadoParaCarregar) return false;
    try { return emu.gameManager.supportsStates(); } catch (e) { return false; }
  }
  /* A foto da tela (pequena) para a abertura mostrar onde a pessoa parou. */
  function tirarFoto() {
    var emu = window.EJS_emulator;
    var tela = document.querySelector("#jogo canvas");
    if (!emu || emu.paused || !tela || !tela.width) return Promise.resolve(null);
    return new Promise(function (ok) {
      var relogio = setTimeout(function () { pedidoDeFoto = null; ok(null); }, 2000);
      pedidoDeFoto = function () {
        clearTimeout(relogio);
        var largura = 320, altura = Math.max(1, Math.round(largura * tela.height / tela.width));
        // SEM TRANCO (seção 188): a cópia do WebGL fica na placa de vídeo (createImageBitmap, já
        // pequena) e o JPEG sai fora do quadro (convertToBlob). O jeito antigo (drawImage num
        // canvas comum + toDataURL) obrigava a esperar a placa de vídeo DENTRO do quadro do
        // jogo: um tranco a cada 30 s (no teste, 1 s parado; num celular, alguns quadros).
        if (window.createImageBitmap && window.OffscreenCanvas && OffscreenCanvas.prototype.convertToBlob) {
          var copiaRapida;
          try {
            copiaRapida = createImageBitmap(tela, { resizeWidth: largura, resizeHeight: altura, resizeQuality: "medium" });
          } catch (e) { ok(null); return; }
          copiaRapida.then(function (bitmap) {
            var fora = new OffscreenCanvas(largura, altura);
            fora.getContext("2d").drawImage(bitmap, 0, 0);
            if (bitmap.close) bitmap.close();
            return fora.convertToBlob({ type: "image/jpeg", quality: 0.72 });
          }).then(function (blob) {
            return new Promise(function (pronto, falha) {
              var leitor = new FileReader();
              leitor.onload = function () { pronto(leitor.result); };
              leitor.onerror = falha;
              leitor.readAsDataURL(blob);
            });
          }).then(ok, function () { ok(null); });
          return;
        }
        var copia = document.createElement("canvas");
        copia.width = largura; copia.height = altura;
        copia.getContext("2d").drawImage(tela, 0, 0, largura, altura);
        try { ok(copia.toDataURL("image/jpeg", 0.72)); } catch (e) { ok(null); }
      };
    });
  }
  /* Guarda o ponto do jogo (com a última foto da tela). */
  function salvarAgora() {
    var emu = window.EJS_emulator;
    try { if (jogando && emu && emu.gameManager) emu.gameManager.saveSaveFiles(); } catch (e) { /* o jogo não tem save */ }
    if (!podeGuardarEstado() || Date.now() - jogandoDesde < 8000) return Promise.resolve(false);
    if (salvando) return salvando;
    var estado;
    try { estado = emu.gameManager.getState(); } catch (e) { return Promise.resolve(false); }
    var chave = chaveProgresso;
    salvando = guardaProgresso.gravar(chave, { estado: estado, imagem: ultimaFoto, titulo: config.titulo || "", jogo: config.jogo || "" })
      .then(function (ok) { salvando = null; return ok; }, function () { salvando = null; return false; });
    return salvando;
  }
  /* A foto de onde a pessoa está fica pronta na memória: a saída não espera por ela. Copiar a
     tela do WebGL faz a placa de vídeo parar o que está fazendo (no teste, 0,6 a 1 s sem quadro;
     num celular, alguns quadros) -- e era a cada 30 s, no meio da partida: o "jogo agarrando"
     de meio em meio minuto. Agora a foto sai só quando o jogo já vai parar de qualquer jeito
     (o menu ⋯ abrindo, que pausa o jogo) e junto do save de 3 em 3 minutos (seção 188). */
  function renovarFoto() {
    if (!podeGuardarEstado() || document.visibilityState !== "visible" || Date.now() - jogandoDesde < 6000) return Promise.resolve(null);
    return tirarFoto().then(function (foto) { if (foto) ultimaFoto = foto; return foto; });
  }
  // para o app (app-jogos.js): fechar o jogo pela biblioteca também guarda o ponto
  window.LSJogoSalvar = function () { return salvarAgora(); };
  document.addEventListener("visibilitychange", function () { if (document.visibilityState === "hidden") salvarAgora(); });
  window.addEventListener("pagehide", function () { salvarAgora(); });
  // e a cada 3 minutos jogando: tirar o estado do console é um tranco (o do N64 e o do PSP têm
  // dezenas de MB); a cada minuto, era um engasgo por minuto. Sair da aba, trocar de app e
  // Voltar continuam guardando na hora.
  setInterval(function () {
    if (document.visibilityState !== "visible") return;
    // a foto e o estado no mesmo instante: um tranco só, e não dois
    renovarFoto().then(function () { salvarAgora(); });
  }, 180000);

  /* ---------------------------------------------------------------- começar */
  var comecando = false;
  var apresentacao = Promise.resolve();
  /* A ORDEM DAS COISAS (para a abertura rodar lisa e o jogo abrir na hora):
     1. o jogo baixa (ou sai do aparelho);
     2. o console LIGA POR TRÁS da abertura -- o núcleo, a compilação, o jogo na memória:
        o que mais pesa no processador acontece aqui, antes do toque;
     3. o jogo começa e fica PARADO (sem gastar nada), e aparece o Jogar;
     4. o toque em Jogar libera o som, toca a apresentação sozinha no processador e, quando
        ela acaba, solta o jogo -- já ligado, sem espera. */
  var consolePronto = null, avisarConsolePronto = null;
  function ligarPorTras(bytes) {
    consolePronto = new Promise(function (ok) { avisarConsolePronto = ok; });
    var principal = config.arquivos.filter(function (a) { return a.principal; })[0];
    var jogo = /\.m3u$/i.test(principal.nome) ? m3uComOInicial(bytes[principal.caminho]) : bytes[principal.caminho];
    delete bytes[principal.caminho];
    mostrar("Ligando o " + (config.sistemaNome || "console") + "…", undefined);
    ligarEmulador(jogo, bytes);
    return consolePronto;
  }
  function consoleLigou() {
    var emu = window.EJS_emulator;
    // parado e calado até o Jogar (a apresentação roda sem dividir o processador)
    try { if (emu) emu.pause(true); } catch (e) { /* segue */ }
    fecharMenuDoEmulador();
    if (avisarConsolePronto) avisarConsolePronto();
  }
  /* O som do emulador nasce "suspenso" (ele ligou sem toque): o toque em Jogar libera. */
  function liberarSom() {
    try {
      var al = window.EJS_emulator && window.EJS_emulator.Module && window.EJS_emulator.Module.AL;
      var ctx = al && al.currentCtx;
      if (ctx && ctx.audioCtx && ctx.audioCtx.state !== "running") ctx.audioCtx.resume();
      (ctx && ctx.sources ? Object.keys(ctx.sources).map(function (k) { return ctx.sources[k]; }) : []).forEach(function (fonte) {
        var c = fonte && fonte.gain && fonte.gain.context;
        if (c && c.state !== "running" && c.resume) c.resume();
      });
    } catch (e) { /* sem som não trava o jogo */ }
  }
  function soltarJogo() {
    var emu = window.EJS_emulator;
    liberarSom();
    try { if (emu) emu.play(true); } catch (e) { /* segue */ }
    fecharMenuDoEmulador();
    comecou();
  }
  function opcoesDaApresentacao() {
    return { titulo: config.titulo || "", cor: config.cor || "", chave: "emu:" + (config.jogo || ""), capa: config.capa || "", console: config.sistemaNome || "" };
  }
  /* A JOGADA GRÁTIS de quem não entrou na conta (config.gratis só vem nesta página do site;
     o APK e o .exe não têm). São 2 jogadas no total, somando todos os jogos; aqui cada Jogar
     gasta uma e ela dura até 5 minutos de jogo de verdade (pausa, Comandos e aba escondida
     não contam). O site não vê o personagem morrer -- a ROM não avisa --, então o tempo é a
     medida. Acabou: o jogo para e vem o convite de cadastro. Sem resposta do site em 2,5 s
     (rede ruim), o jogo abre: o convite nunca trava quem quer jogar. */
  var gratis = config.gratis || null;
  var perguntandoGratis = false, restanteGratis = null, gratisAcabou = false;
  function csrfDaPagina() {
    var achado = document.cookie.match(/(?:^|;\s*)csrftoken=([^;]*)/);
    return achado ? decodeURIComponent(achado[1]) : "";
  }
  function gastarJogadaGratis() {
    var livre = { liberado: true };
    if (!gratis || !gratis.abriu || !window.fetch) return Promise.resolve(livre);
    var pedido = fetch(gratis.abriu, {
      method: "POST", credentials: "same-origin",
      headers: { "Content-Type": "application/json", "X-CSRFToken": csrfDaPagina() },
      body: JSON.stringify({ jogo: config.jogo, gastar: true, origem: "emulador" }),
    }).then(function (r) { return r.ok ? r.json() : livre; }).catch(function () { return livre; });
    return Promise.race([pedido, new Promise(function (ok) { setTimeout(function () { ok(livre); }, 2500); })]);
  }
  var SVG_COROA = '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M3 7l4.5 4L12 4l4.5 7L21 7l-2 12H5L3 7zm2.4 14h13.2v1.6H5.4z"/></svg>';
  function mostrarConviteGratis(acabouOTempo) {
    var minutos = Math.round(((gratis && gratis.segundos) || 300) / 60);
    var caixa = document.createElement("div");
    caixa.className = "pl-gratis";
    caixa.setAttribute("role", "dialog");
    caixa.setAttribute("aria-modal", "true");
    caixa.setAttribute("aria-labelledby", "pl-gratis-titulo");
    caixa.innerHTML = '<div class="pl-gratis-caixa"><span class="pl-gratis-icone">' + SVG_COROA + '</span>' +
      '<h2 id="pl-gratis-titulo"></h2><p></p><div class="pl-gratis-acoes">' +
      '<a class="pl-gratis-criar" target="_top" data-pl-gratis-criar>Criar conta grátis</a>' +
      '<a class="pl-gratis-entrar" target="_top" data-pl-gratis-entrar>Já tenho conta</a></div>' +
      '<small>Com a conta do Google é um toque só.</small></div>';
    caixa.querySelector("h2").textContent = acabouOTempo
      ? "Os seus " + minutos + " minutos grátis acabaram"
      : "Você já usou as suas " + ((gratis && gratis.limite) || 2) + " jogadas grátis";
    caixa.querySelector("p").textContent = "Crie a sua conta grátis (ou entre) para continuar jogando " +
      (config.titulo || "este jogo") + " à vontade, guardar o progresso e entrar no ranking da Lazer & Sport Games.";
    caixa.querySelector("[data-pl-gratis-criar]").href = (gratis && gratis.cadastro) || "/";
    caixa.querySelector("[data-pl-gratis-entrar]").href = (gratis && gratis.entrar) || "/";
    corpo.appendChild(caixa);
    corpo.classList.add("is-convite");
    // em tela cheia o convite some atrás do jogo em alguns aparelhos: sai dela
    try { if (document.fullscreenElement && document.exitFullscreen) document.exitFullscreen(); } catch (e) { /* segue */ }
    caixa.querySelector("[data-pl-gratis-criar]").focus();
  }
  // o relógio da jogada grátis: só anda com o jogo rodando de verdade
  function contarTempoGratis(segundos, ultima) {
    restanteGratis = segundos;
    var avisouUmMinuto = segundos <= 60, jogados = 0;
    setInterval(function () {
      var emu = window.EJS_emulator;
      if (gratisAcabou) { try { if (emu && !emu.paused) emu.pause(); } catch (e) { /* segue */ } return; }
      if (!jogando || document.hidden || !emu || emu.paused) return;
      restanteGratis -= 1;
      // a última: o aviso vem com o jogo já na tela (não no meio da abertura)
      if (ultima && ++jogados === 3) avisar("Esta é a sua última jogada grátis (até " + Math.round(segundos / 60) + " minutos). Com a conta grátis, você joga à vontade.", 7000);
      if (!avisouUmMinuto && restanteGratis <= 60) {
        avisouUmMinuto = true;
        avisar("Falta 1 minuto da sua jogada grátis. Com a conta grátis, você joga à vontade.", 6000);
      }
      if (restanteGratis > 0) return;
      gratisAcabou = true;
      try { emu.pause(); } catch (e) { /* segue */ }
      // os Comandos abertos saem da frente, sem devolver o jogo (fechar o painel retomaria)
      if (painel && !painel.hidden) { pausadoPeloPainel = false; try { abrirComandos(false); } catch (e) { /* segue */ } }
      mostrarConviteGratis(true);
    }, 1000);
  }
  /* Quem tem conta também avisa o site do Jogar (a jogada com data, para o painel: quem jogou,
     quando e o quê). Sem esperar resposta: o jogo nunca espera o site. */
  function avisarJogada() {
    if (!config.registro || !window.fetch) return;
    try {
      fetch(config.registro, {
        method: "POST", credentials: "same-origin", keepalive: true,
        headers: { "Content-Type": "application/json", "X-CSRFToken": csrfDaPagina() },
        body: JSON.stringify({ jogo: config.jogo, origem: "emulador" }),
      }).catch(function () { /* sem rede: segue */ });
    } catch (e) { /* segue */ }
  }
  function jogar(continuar) {
    if (!gratis) { avisarJogada(); jogarDeVez(continuar); return; }
    if (perguntandoGratis || comecando || !consoleEsperando || gratisAcabou) return;
    perguntandoGratis = true;
    // o toque vale agora (o som e a tela cheia pedem o toque, e a resposta chega depois)
    liberarSom();
    // a tela cheia vem no toque (no celular e no computador): depois da resposta, o navegador já não deixa
    if (podeTelaCheia && !emTelaCheia()) entrarTelaCheia().catch(function () { /* segue */ });
    botaoJogar.setAttribute("aria-busy", "true");
    gastarJogadaGratis().then(function (resposta) {
      perguntandoGratis = false;
      botaoJogar.removeAttribute("aria-busy");
      if (resposta && resposta.liberado === false) {
        if (resposta.cadastro) gratis.cadastro = resposta.cadastro + "#register-box";
        if (resposta.entrar) gratis.entrar = resposta.entrar + "#login-box";
        pronto.hidden = true;
        gratisAcabou = true;
        mostrarConviteGratis(false);
        return;
      }
      if (resposta && resposta.segundos) contarTempoGratis(resposta.segundos, resposta.restantes === 0);
      jogarDeVez(continuar);
    });
  }
  function jogarDeVez(continuar) {
    if (comecando || !consoleEsperando) return;
    comecando = true;
    // sem dizer (Enter, o A do controle): continua, se houver de onde
    if (continuar === undefined) continuar = !!progressoSalvo;
    estadoParaCarregar = continuar && progressoSalvo ? progressoSalvo.estado : null;
    pronto.hidden = true;
    liberarSom();
    // o toque abre a tela cheia (deitada no celular), no computador também (seção 187)
    if (podeTelaCheia && !emTelaCheia()) entrarTelaCheia().catch(function () { /* segue */ });
    // "LAZER & SPORT GAMES apresenta", com o processador só para ela; depois, o jogo
    if (window.LSIntroJogos) {
      abertura.classList.add("is-apresentando");
      apresentacao = window.LSIntroJogos.mostrar(abertura, opcoesDaApresentacao())
        .then(function () { abertura.classList.remove("is-apresentando"); });
    }
    apresentacao.then(soltarJogo, soltarJogo);
  }
  botaoJogar.addEventListener("click", function () { jogar(false); });
  if (botaoContinuar) botaoContinuar.addEventListener("click", function () { jogar(true); });
  document.addEventListener("keydown", function (e) {
    if (!jogando && !pronto.hidden && (e.key === "Enter" || e.key === " ")) { e.preventDefault(); jogar(); }
  });
  // o controle também começa: o botão de baixo (A no Xbox) na tela do Jogar
  function olharControle() {
    if (jogando || comecando) return;
    if (!pronto.hidden) {
      try {
        var pads = navigator.getGamepads ? navigator.getGamepads() : [];
        for (var i = 0; i < pads.length; i++) {
          var b = pads[i] && pads[i].buttons;
          if (!b) continue;
          // A (ou Menu): continua de onde parou, se houver; Y: começa do início
          if ((b[0] && b[0].pressed) || (b[9] && b[9].pressed)) { jogar(); return; }
          if (b[3] && b[3].pressed) { jogar(false); return; }
        }
      } catch (e) { /* sem controle */ }
    }
    requestAnimationFrame(olharControle);
  }

  function comecou() {
    jogando = true;
    // o degrau guardado com o pulo de quadros: o núcleo só aceita depois de ligado
    if (escolhaGraficos === "auto" && degrauInicial === 2) irAoDegrau(2, window.EJS_emulator);
    // o recado de deitar o celular só com o jogo na tela (o giro automático tem um instante para agir)
    setTimeout(conferirGiro, 1200);
    if (!discosProntos) {
      avisar("Começou pelo disco 1. O disco 2 baixa enquanto você joga.", 5000);
      setTimeout(baixarDiscosDepois, 3000);
    }
    setTimeout(function () { mostrarDisco(); }, 1500);
    // o jogo começou: para de olhar o texto do emulador (cada toque num botão mexia nele)
    if (vigiaDoTexto) { vigiaDoTexto.disconnect(); vigiaDoTexto = null; }
    var emu = window.EJS_emulator;
    if (celular && emu && emu.virtualGamepad) {
      emu.touch = true;
      // com um controle de verdade ligado no celular, o da tela sai da frente
      emu.virtualGamepad.style.display = controleLigado() ? "none" : "";
    }
    corpo.classList.remove("is-abrindo");
    corpo.classList.add("is-jogando");
    jogandoDesde = Date.now();
    if (estadoParaCarregar) {
      var estado = estadoParaCarregar;
      setTimeout(function () {
        try {
          emu.gameManager.loadState(estado);
          avisar("Continuando de onde você parou.", 3500);
        } catch (e) {
          avisar("Não deu para continuar daquele ponto: o jogo começou do início.", 5000);
        }
        estadoParaCarregar = null;
        jogandoDesde = Date.now();
      }, 120);
    }
    // a abertura sai quando a apresentação termina (ou na hora, se já terminou)
    apresentacao.then(function () {
      abertura.classList.add("is-saindo");
      setTimeout(function () { abertura.hidden = true; }, 500);
    });
    if (botaoMenu) botaoMenu.hidden = false;
    aplicarImagem();
    // o filtro da escolha (o emulador guarda o último que usou: aqui vale o do site)
    aplicarGraficos(nivelAtual);
    var botaoImagem = $("[data-pl-imagem]");
    if (botaoImagem) botaoImagem.hidden = false;
    // o controle da tela do jeito que a pessoa deixou (e o botão para ajustar)
    if (celular && emu && emu.virtualGamepad) {
      aplicarHud();
      if (botaoHud) botaoHud.hidden = !pecas.length;
    }
    mostrarBarra(celular ? 5000 : 3500);
    // cada botão do controle da tela: o ÍCONE do que ele faz no próprio botão (o mesmo em
    // todo jogo: pular, atacar, atirar...), e a letra do console num selinho no canto -- o
    // jogo ainda diz "aperte B". Os de ombro e START/SELECT ficam com o nome.
    rotularBotoes();
    // o menu de ajustes sem as "opções do núcleo" (nomes de variável em inglês)
    Array.prototype.forEach.call(document.querySelectorAll("#jogo .ejs_settings_main_bar"), function (el) {
      if (/núcleo|Backend Core/i.test(el.textContent)) el.style.display = "none";
    });
    devolverFoco();
    // nada de aviso por cima do jogo no começo (seção 187): só quando um controle já está ligado
    if (controleLigado()) avisar("Controle conectado: já pode jogar com ele.", 3500);
  }

  /* ---------------------------------------------------------------- abrir */
  conferirGiro();
  if (config.threads && typeof window.SharedArrayBuffer !== "function") {
    falhou("Este navegador não libera o modo que o " + (config.core === "psp" ? "PSP" : "DOS") +
      " precisa. Abra no Chrome, no Edge, no Firefox ou no Safari atualizados.");
    return;
  }
  mostrar("Abrindo o jogo…", 0);
  adiantarEmulador();
  /* O passe (jogo-passe.js, core/escudo_jogos.py): de onde baixar o jogo não vem na página.
     No APK os arquivos já vêm com o caminho de dentro do app. */
  function comPasse() {
    if (config.apk || !config.passe) return Promise.resolve(config.arquivos);
    if (!window.LSPasse) return Promise.reject(new Error("faltou uma parte da página; recarregue"));
    return window.LSPasse.pegar(config.passe, config.jogo || config.nome, function () { mostrar("Conferindo o acesso ao jogo…", 2); })
      .then(function (lista) { config.arquivos = window.LSPasse.juntar(config.arquivos, lista); return config.arquivos; });
  }
  /* JOGO DE VÁRIOS DISCOS (Valkyrie Profile, Final Fantasy...): cada disco de PlayStation tem
     500 a 700 MB, e o disco 2 só é pedido horas depois. O jogo começa com o disco 1 (metade
     da espera e da memória) e os outros baixam com ele rodando; quando chegam, entram na
     pasta do emulador antes de o jogo pedir. "Trocar de disco" fica nos Comandos (Y no
     controle). Os índices (.cue, .m3u) vão todos já: são pequenos. */
  var discosDepois = [];
  var discosProntos = true;
  var discosNoJogo = (config.arquivos || []).reduce(function (n, a) { return Math.max(n, Number(a.disco) || 0); }, 0);
  // o disco em que o console liga (o plano B do "Trocar de disco" reinicia já no disco pedido)
  var CHAVE_DISCO = "ls-disco-inicial-" + (config.jogo || config.nome);
  var discoInicial = 1;
  // fica guardado no aparelho: quem está no disco 2 volta no disco 2 (o "Continuar" é dele)
  try { discoInicial = Math.min(discosNoJogo, Math.max(1, Number(localStorage.getItem(CHAVE_DISCO)) || 1)); } catch (e) { discoInicial = 1; }
  function ficaParaDepois(item) {
    return discosNoJogo > 1 && Number(item.disco) >= 1 && Number(item.disco) !== discoInicial && item.tamanho > 2 * 1048576;
  }
  function separarDiscos(lista) {
    discosDepois = (lista || []).filter(ficaParaDepois);
    discosProntos = !discosDepois.length;
    return (lista || []).filter(function (item) { return !ficaParaDepois(item); });
  }
  /* A lista dos discos (.m3u) com o disco inicial primeiro: é com ele que o console liga. */
  function m3uComOInicial(bytes) {
    if (discoInicial <= 1 || !bytes) return bytes;
    var linhas = new TextDecoder().decode(bytes).split(/\r?\n/).filter(function (l) { return l.trim(); });
    if (linhas.length < discoInicial) return bytes;
    var primeiro = linhas.splice(discoInicial - 1, 1)[0];
    linhas.unshift(primeiro);
    return new TextEncoder().encode(linhas.join("\n") + "\n");
  }
  var tentativasDosDiscos = 0;
  function baixarDiscosDepois() {
    if (discosProntos || !discosDepois.length) return;
    var total = discosDepois.reduce(function (t, i) { return t + i.tamanho; }, 0);
    var guardado = window.LSJogoGuardado;
    var baixar;
    function andou(feito) { mostrarDisco("baixando: " + Math.round(Math.min(100, feito / Math.max(1, total) * 100)) + "%"); }
    if (!config.apk && guardado && guardado.disponivel) {
      baixar = guardado.pegarTudo(config.jogo || config.nome, discosDepois, function (feito) { andou(feito); })
        .then(function (r) { return r.bytes; });
    } else {
      var bytes = {}, feitos = 0;
      baixar = discosDepois.reduce(function (promessa, item) {
        return promessa.then(function () {
          return baixarArquivo(item, function (agora) { andou(feitos + agora); }).then(function (dados) { feitos += item.tamanho; bytes[item.caminho] = dados; });
        });
      }, Promise.resolve()).then(function () { return bytes; });
    }
    baixar.then(function (bytes) {
      var emu = window.EJS_emulator;
      var FS = emu && emu.gameManager && emu.gameManager.FS;
      if (!FS) throw new Error("o emulador ainda não abriu a pasta");
      pastaSemCopia(FS);
      Object.keys(bytes).forEach(function (caminho) {
        FS.writeFile(caminho, bytes[caminho]);
        delete bytes[caminho];
      });
      discosProntos = true;
      mostrarDisco();
      avisar("Disco " + (Number(discosDepois[0].disco) || 2) + " pronto. Quando o jogo pedir, troque nos Comandos (no controle: segure View + Menu e aperte Y).", 7000);
    }).catch(function () {
      tentativasDosDiscos++;
      mostrarDisco("não baixou agora: tentando de novo…");
      if (tentativasDosDiscos < 6) setTimeout(baixarDiscosDepois, 30000 * tentativasDosDiscos);
    });
  }
  // o bloco "Disco 1 de 2" dos Comandos
  var caixaDisco = $("[data-pl-disco]");
  function quantosDiscos() {
    var emu = window.EJS_emulator;
    try { return emu && emu.gameManager ? emu.gameManager.getDiskCount() : 0; } catch (e) { return 0; }
  }
  // o disco que está no console (0 = o primeiro): o do emulador ou, sem ele, o que ligou
  // a ordem da lista que o console recebeu: o disco inicial primeiro, depois os outros
  function ordemDosDiscos(total) {
    var ordem = [discoInicial - 1];
    for (var i = 0; i < total; i++) if (i !== discoInicial - 1) ordem.push(i);
    return ordem;
  }
  function discoAtual() {
    var atual = -1;
    try { atual = window.EJS_emulator.gameManager.getCurrentDisk(); } catch (e) { atual = -1; }
    var total = quantosDiscos();
    return atual >= 0 && total > 1 ? (ordemDosDiscos(total)[atual] !== undefined ? ordemDosDiscos(total)[atual] : atual) : discoInicial - 1;
  }
  function mostrarDisco(estado) {
    if (!caixaDisco) return;
    var total = Math.max(quantosDiscos(), discosNoJogo);
    caixaDisco.hidden = !(total > 1);
    if (!(total > 1)) return;
    var atual = discoAtual();
    var proximo = (atual + 1) % total;
    caixaDisco.querySelector("[data-pl-disco-atual]").textContent = atual + 1;
    caixaDisco.querySelector("[data-pl-disco-total]").textContent = total;
    caixaDisco.querySelector("[data-pl-disco-proximo]").textContent = proximo + 1;
    var falta = !discosProntos && proximo > 0;
    caixaDisco.querySelector("[data-pl-trocar-disco]").disabled = falta;
    caixaDisco.querySelector("[data-pl-disco-estado]").textContent = estado || (falta ? "o disco " + (proximo + 1) + " ainda está baixando" : "");
  }
  function trocarDisco() {
    var noEmulador = quantosDiscos();
    var total = Math.max(noEmulador, discosNoJogo);
    if (!(total > 1)) return;
    var emu = window.EJS_emulator;
    var atual = discoAtual();
    var proximo = (atual + 1) % total;
    if (noEmulador > 1) {
      if (!discosProntos && proximo !== discoInicial - 1) { avisar("O disco " + (proximo + 1) + " ainda está baixando. Mais um pouquinho.", 4000); return; }
      try {
        emu.gameManager.setCurrentDisk(Math.max(0, ordemDosDiscos(noEmulador).indexOf(proximo)));
        avisar("Disco " + (proximo + 1) + " no console.", 3500);
        try { localStorage.setItem(CHAVE_DISCO, String(proximo + 1)); } catch (e) { /* só não lembra */ }
        mostrarDisco();
        return;
      } catch (e) { /* plano B, abaixo */ }
    }
    // PLANO B (o núcleo não troca o disco sozinho): guarda o cartão de memória e o console
    // reinicia já no disco pedido -- é só carregar o jogo salvo no cartão.
    try { emu.gameManager.saveSaveFiles(); } catch (e) { /* o emulador já guarda a cada 30 s */ }
    try { localStorage.setItem(CHAVE_DISCO, String(proximo + 1)); } catch (e) { /* sem guardar, volta no 1 */ }
    avisar("O console reinicia no disco " + (proximo + 1) + ": carregue o seu jogo salvo do cartão de memória.", 4000);
    setTimeout(function () { location.reload(); }, 1600);
  }
  if (caixaDisco) caixaDisco.querySelector("[data-pl-trocar-disco]").addEventListener("click", trocarDisco);

  var consoleEsperando = false;
  comPasse().then(function (lista) { return pegar(separarDiscos(lista)); }).then(ligarPorTras).then(function () {
    consoleEsperando = true;
    mostrar("Pronto!", 100);
    progresso.hidden = true;
    return lendoProgresso;
  }).then(function (salvo) {
    if (salvo) mostrarContinuar(salvo);
    pronto.hidden = false;
    // a apresentação já se monta escondida agora (o processador está folgado): o toque só dá o play
    if (window.LSIntroJogos && window.LSIntroJogos.preparar) window.LSIntroJogos.preparar(abertura, opcoesDaApresentacao());
    dicaDoPronto();
    (progressoSalvo && botaoContinuar ? botaoContinuar : botaoJogar).focus({ preventScroll: true });
    requestAnimationFrame(olharControle);
    // o toque em Jogar foi no launcher ou na página do jogo: começa já (de onde parou, se houver)
    if (tocouJogar) { tocouJogar = false; jogar(); }
  }, function (erro) {
    if (erro && erro.recusado) falhou(erro.message);
    else if (erro && erro.rede) falhou("Sem internet, e este jogo ainda não estava guardado no aparelho. Conecte e tente de novo.");
    else falhou("Não deu para baixar o jogo — " + erro.message + ".");
  });
})();
