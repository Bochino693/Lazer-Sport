/* Navegação suave e cache curto do painel interno.
 *
 * O HTML recente fica somente no sessionStorage: acelera voltar entre telas
 * no mesmo turno sem deixar dados de um usuário disponíveis após fechar a aba.
 */
(function (window, document) {
  "use strict";
  // Módulos Django têm ciclos de scripts próprios: entre páginas, o browser
  // monta o documento inteiro. AJAX fica restrito aos filtros da mesma tela.
  var documentoNormal = document.documentElement.dataset.lsNavigation === "document";
  var caminhoDocumento = window.location.pathname;
  function exigeDocumento(url) {
    return /^\/(abrir-site|accounts|login|logout|system)(\/|$)/.test(url.pathname)
      || (documentoNormal && url.pathname !== caminhoDocumento);
  }

  var PREFIXO = "ls:nav:v2:";
  var INDICE = PREFIXO + "index";
  var LIMITE = 7;
  var TTL_TELA = 90000;
  var TTL_FILTRO = 30000;
  var emVoo = new Map();
  var geracaoCache = 0;
  var navegacao = 0;
  var navegacaoPendente = false;
  var prefetchTimer = null;
  var prefetchsExecutados = 0;
  var LIMITE_PREFETCH = 3;
  /* UMA SONDAGEM CURTA, DEPOIS UMA ESPERA LONGA -- E SÓ.

     Eram quatro tentativas de doze segundos: até 52 segundos por tela,
     quase todos em silêncio. Pior que o tempo era o formato. Repetir
     tentativas curtas contra uma instância que está ACORDANDO é o pior
     dos mundos: cada `abort` joga fora o pedido que já estava na fila do
     servidor e recomeça do zero, e a instância que ia responder no
     segundo 40 nunca chega a responder.

     Duas tentativas, com propósitos diferentes:

       1ª, 8 segundos -- a sondagem. Cobre lentidão normal de rede. Se
          falhar, o servidor não está só lento: está fora ou subindo.
       2ª, 50 segundos -- a espera. É a faixa em que uma instância
          suspensa volta. UM pedido, aberto, que é atendido no instante
          em que o processo sobe.

     O teto passou de 52 para 58 segundos, mas o que importa é que agora
     ele TERMINA com a tela carregada em vez de terminar em desistência.
     E a tarja diz o que está acontecendo desde o primeiro segundo. */
  var TIMEOUT_REDE = 8000;
  var TIMEOUT_REDE_DESPERTAR = 50000;
  var MAX_TENTATIVAS_REDE = 2;
  var ATRASOS_REDE = [0, 400];

  function urlSegura(valor) {
    try {
      var url = new URL(valor, window.location.href);
      return url.origin === window.location.origin ? url : null;
    } catch (erro) {
      return null;
    }
  }

  /* Duas respostas possíveis para o mesmo endereço -- a tela inteira e
     só o pedaço da lista -- precisam de duas gavetas. Guardadas na
     mesma, um clique no menu serviria o pedaço no lugar da tela. */
  function chave(url, pedaco) {
    return PREFIXO + (pedaco ? "parte:" : "") + url.href;
  }

  function lerIndice() {
    try {
      var bruto = window.sessionStorage.getItem(INDICE);
      var itens = bruto ? JSON.parse(bruto) : [];
      return Array.isArray(itens) ? itens : [];
    } catch (erro) {
      return [];
    }
  }

  function gravarIndice(itens) {
    try {
      window.sessionStorage.setItem(INDICE, JSON.stringify(itens.slice(0, LIMITE)));
    } catch (erro) {}
  }

  function removerChave(item) {
    try { window.sessionStorage.removeItem(item); } catch (erro) {}
  }

  function guardar(url, html, pedaco) {
    if (!html || html.length > 850000) return;
    var item = chave(url, pedaco);
    try {
      window.sessionStorage.setItem(item, JSON.stringify({
        em: Date.now(),
        html: html
      }));
      var indice = lerIndice().filter(function (existente) {
        return existente !== item;
      });
      indice.unshift(item);
      indice.slice(LIMITE).forEach(removerChave);
      gravarIndice(indice);
    } catch (erro) {
      lerIndice().slice(3).forEach(removerChave);
    }
  }

  function ttl(url) {
    return url.pathname === window.location.pathname && url.search
      ? TTL_FILTRO
      : TTL_TELA;
  }

  function recuperar(url, pedaco) {
    try {
      var bruto = window.sessionStorage.getItem(chave(url, pedaco));
      var salvo = bruto ? JSON.parse(bruto) : null;
      if (!salvo || !salvo.html || Date.now() - salvo.em > ttl(url)) {
        removerChave(chave(url, pedaco));
        return null;
      }
      return salvo.html;
    } catch (erro) {
      return null;
    }
  }

  function limpar() {
    geracaoCache += 1;
    emVoo.clear();
    lerIndice().forEach(removerChave);
    removerChave(INDICE);
  }

  function esperar(ms) {
    return new Promise(function (resolver) { window.setTimeout(resolver, ms); });
  }

  function podeTentarNovamente(status) {
    return status === 408 || status === 429
      || status === 502 || status === 503 || status === 504;
  }

  function atrasoDaTentativa(tentativa, resposta) {
    var cabecalho = resposta && resposta.headers
      ? Number(resposta.headers.get("retry-after"))
      : 0;
    if (cabecalho > 0 && cabecalho <= 10) return cabecalho * 1000;
    return ATRASOS_REDE[Math.min(tentativa + 1, ATRASOS_REDE.length - 1)];
  }

  /* BUSCA DE FUNDO NÃO FALA COM A TELA.

     Este era o defeito: a antecipação (o `prefetch` que dispara quando o
     dedo encosta num link) usava o MESMO caminho da navegação de
     verdade. Se ela demorasse -- e ela demora, porque é justamente a
     tela que ainda não está em lugar nenhum --, a segunda tentativa
     chamava `escalarLoader` e a tarja "Servidor acordando…" nascia por
     cima de uma tela que já estava carregada e funcionando.

     Pior: como ninguém navegou, ninguém chamava `esconderLoader`. A
     tarja ficava lá, contando segundos, para sempre. Foi o que a fábrica
     viu marcando 351 segundos sobre uma tela pronta.

     Agora quem pede de fundo pede em silêncio. A tarja pertence à
     navegação que a pessoa realmente iniciou. */
  function requisitar(url, tentativa, silencioso, pedaco, versao) {
    if (!silencioso && versao !== navegacao) {
      var cancelado = new Error("Navegação substituída por outro clique.");
      cancelado.lsCancelada = true;
      return Promise.reject(cancelado);
    }
    var geracaoDoPedido = geracaoCache;
    var controlador = "AbortController" in window ? new AbortController() : null;
    /* A primeira é sondagem; da segunda em diante é espera de despertar. */
    var prazo = tentativa === 0 ? TIMEOUT_REDE : TIMEOUT_REDE_DESPERTAR;
    var timer = controlador ? window.setTimeout(function () { controlador.abort(); }, prazo) : null;
    if (tentativa > 0 && !silencioso && versao === navegacao && navegacaoPendente) escalarLoader(tentativa);

    var cabecalhos = { "X-Requested-With": "LS-Soft-Navigation" };
    /* Ver `sistema_interno/fragmento.py`: com este cabeçalho o servidor
       devolve os quatro trechos que o filtro troca, e não a tela inteira. */
    if (pedaco) cabecalhos["X-LS-Fragmento"] = "lista";

    return window.fetch(url.href, {
      method: "GET",
      credentials: "same-origin",
      headers: cabecalhos,
      cache: "default",
      signal: controlador ? controlador.signal : undefined
    }).then(function (resposta) {
      if (
        tentativa < MAX_TENTATIVAS_REDE - 1
        && podeTentarNovamente(resposta.status)
      ) {
        return esperar(atrasoDaTentativa(tentativa, resposta)).then(function () {
          return requisitar(url, tentativa + 1, silencioso, pedaco, versao);
        });
      }

      var tipo = resposta.headers.get("content-type") || "";
      if (!resposta.ok || tipo.indexOf("text/html") === -1) {
        var erro = new Error("Resposta incompatível com navegação suave.");
        erro.status = resposta.status;
        throw erro;
      }

      var finalUrl = urlSegura(resposta.url);
      if (!finalUrl) throw new Error("A navegação saiu do painel.");

      /* A resposta acabou de atravessar Django e banco. O próximo POST
         não precisa esperar outro GET em /pronto/ para provar a mesma
         conexão. */
      if (window.Painel && window.Painel.rede) {
        window.Painel.rede.marcarSucesso();
      }

      var controleCache = (resposta.headers.get("cache-control") || "").toLowerCase();
      var cachePermitido = controleCache.indexOf("no-store") === -1
        && resposta.headers.get("x-ls-no-store") !== "1";
      /* O servidor confirma o que mandou. Sem esta conferência, uma
         resposta de login (que ignora o cabeçalho e devolve a página
         inteira) seria tratada como pedaço, não acharia trecho nenhum
         para trocar, e a tela ficaria parada sem dizer por quê. */
      var veioPedaco = resposta.headers.get("X-LS-Fragmento") === "lista";

      return resposta.text().then(function (html) {
        if (geracaoDoPedido === geracaoCache && cachePermitido && finalUrl.pathname.indexOf("/login/inner/") === -1) {
          guardar(finalUrl, html, veioPedaco);
          if (
            finalUrl.href !== url.href
            && finalUrl.searchParams.get("recuperado") !== "pagina"
          ) guardar(url, html, veioPedaco);
        }
        return { html: html, url: finalUrl, pedaco: veioPedaco };
      });
    }).catch(function (erro) {
      if (erro.lsCancelada) throw erro;
      if (
        tentativa < MAX_TENTATIVAS_REDE - 1
        && !erro.lsTentativaFinal
        && (!erro.status || podeTentarNovamente(erro.status))
      ) {
        return esperar(atrasoDaTentativa(tentativa)).then(function () {
          return requisitar(url, tentativa + 1, silencioso, pedaco, versao);
        });
      }
      erro.lsTentativaFinal = true;
      erro.lsTransitorio = !erro.status || podeTentarNovamente(erro.status);
      throw erro;
    }).finally(function () {
      if (timer) window.clearTimeout(timer);
    });
  }

  function buscar(url, silencioso, pedaco) {
    var id = (silencioso ? "fundo:" : "nav:" + navegacao + ":") + (pedaco ? "parte:" : "") + url.href;
    if (emVoo.has(id)) return emVoo.get(id);

    var pedido = requisitar(url, 0, silencioso, pedaco, navegacao).finally(function () {
      if (emVoo.get(id) === pedido) emVoo.delete(id);
    });

    emVoo.set(id, pedido);
    return pedido;
  }

  /* ======================================================================
     A BARRA DE CARREGAMENTO SÓ APARECE SE HOUVER ESPERA DE VERDADE.

     Ela aparecia a cada clique. Como a troca de tela normalmente termina
     em pouco mais de cem milissegundos, o que se via era um risco
     atravessando o topo e sumindo -- e é isso que dá a sensação de
     "carregando" numa troca que, para o usuário, deveria ser só a tela
     nova aparecendo.

     Diferente de uma navegação de verdade, aqui NADA se perde enquanto a
     espera dura: a tela anterior continua inteira e clicável. Uma barra
     que informa o que ninguém está esperando é ruído.

     Então ela é agendada, não mostrada. Se a tela nova chegar antes do
     prazo -- que é o caso comum, e sempre o caso quando a página já está
     no cache da aba --, o agendamento é cancelado e ninguém vê nada. Se
     demorar, aí sim a barra entra, porque aí sim há uma espera.
     ====================================================================== */
  var ESPERA_ATE_AVISAR = 400;
  var loaderAgendado = null;
  var loaderMensagem = "";

  /* Passado este prazo a troca deixou de ser instantânea e virou espera.
     Aí não basta a barra fina de 3px no topo: no celular ela some no
     recorte da tela, e quem está olhando conclui que o toque não pegou.
     A tarja diz, em palavras, o que está acontecendo. */
  var ESPERA_ATE_EXPLICAR = 1400;
  var explicarAgendado = null;

  function mostrarLoader(mensagem) {
    cancelarLoader();
    navegacaoPendente = true;
    loaderMensagem = mensagem || "Carregando…";
    loaderAgendado = window.setTimeout(function () {
      loaderAgendado = null;
      if (window.LSLoader && window.LSLoader.show) {
        window.LSLoader.show(loaderMensagem);
      }
    }, ESPERA_ATE_AVISAR);

    explicarAgendado = window.setTimeout(function () {
      explicarAgendado = null;
      if (window.Painel && window.Painel.ocupado) {
        window.Painel.ocupado(loaderMensagem);
      }
    }, ESPERA_ATE_EXPLICAR);
  }

  /* A partir da segunda tentativa a espera tem nome: não é lentidão da
     tela, é o servidor voltando. Dizer isso evita o toque repetido, que
     só põe mais uma requisição na fila de um servidor que já está lento. */
  function escalarLoader(tentativa) {
    /* A primeira sondagem falhou: isso não é rede lenta, é servidor
       subindo. Dizer quanto isso costuma levar é o que impede o toque
       repetido -- que cancela o pedido em curso e recomeça a conta. */
    loaderMensagem = tentativa >= 2
      ? "A resposta está demorando…"
      : "Aguardando resposta da conexão…";
    if (window.LSLoader && window.LSLoader.show) window.LSLoader.show(loaderMensagem);
    if (window.Painel && window.Painel.ocupado) window.Painel.ocupado(loaderMensagem);
  }

  function cancelarLoader() {
    if (loaderAgendado) {
      window.clearTimeout(loaderAgendado);
      loaderAgendado = null;
    }
    if (explicarAgendado) {
      window.clearTimeout(explicarAgendado);
      explicarAgendado = null;
    }
  }

  function esconderLoader() {
    navegacaoPendente = false;
    cancelarLoader();
    if (window.LSLoader && window.LSLoader.hide) window.LSLoader.hide();
    /* A tarja explicativa sai junto: ela existe por causa da espera, e a
       espera acabou. */
    if (window.Painel && window.Painel.pronto) window.Painel.pronto();
  }

  var recuperacaoTimer = null;

  function esconderRecuperacao() {
    if (recuperacaoTimer) window.clearTimeout(recuperacaoTimer);
    recuperacaoTimer = null;
    var aviso = document.getElementById("lsNavRecovery");
    if (aviso) aviso.remove();
  }

  function mostrarRecuperacao(url, modoHistorico) {
    esconderLoader();
    esconderRecuperacao();

    var aviso = document.createElement("div");
    aviso.id = "lsNavRecovery";
    aviso.className = "ls-nav-recovery";
    aviso.setAttribute("role", "status");
    aviso.innerHTML =
      '<span class="ls-nav-recovery-icon"><i class="bi bi-exclamation-circle"></i></span>' +
      '<span class="ls-nav-recovery-copy"><strong>Não foi possível abrir a tela</strong>' +
      '<small>A tentativa terminou. A tela atual foi preservada; você pode tentar novamente.</small></span>' +
      '<button type="button" class="btn btn-sm btn-warning">Tentar novamente</button>';
    document.body.appendChild(aviso);

    aviso.querySelector("button").addEventListener("click", function () {
      navegar(url, modoHistorico || "push");
    });

    // As duas tentativas de rede já terminaram. Só um novo clique reinicia;
    // agendar navegar aqui reiniciava o contador e criava um loop infinito.
  }

  function fecharMenuMovel() {
    if (typeof window.LSFecharMenuTablet === "function") {
      window.LSFecharMenuTablet();
      return;
    }
    var sidebar = document.getElementById("sidebarMenu");
    var overlay = document.getElementById("sidebarOverlay");
    var toggle = document.getElementById("menuToggle");
    if (sidebar) sidebar.classList.remove("open");
    if (overlay) overlay.classList.remove("open");
    if (toggle) toggle.setAttribute("aria-expanded", "false");
    document.body.classList.remove("menu-open");
  }

  /* ======================================================================
     A TROCA DE TELA

     ANTES ERA `document.write`, E ERA A ORIGEM DOS DOIS DEFEITOS QUE MAIS
     APARECIAM NO TABLET.

     `document.open()` + `document.write()` joga fora o documento inteiro e
     manda o navegador analisar tudo de novo -- inclusive o `<head>`. As
     folhas de estilo voltam para a fila de download e a fonte dos ícones
     junto. Existe, então, uma janela de tempo em que o HTML novo já está
     na tela e o CSS ainda não chegou:

       * o logotipo aparece no tamanho original do arquivo, ocupando a
         tela ("a imagem gigante");
       * `<i class="bi bi-send">` cai na fonte do sistema, e o ponto de
         código da Bootstrap Icons (\f6c0, área de uso privado) vira o que
         quer que o aparelho tenha ali -- em vários Android, um emoji
         antigo. É o coelho no botão de enviar.

     Nada disso era aleatório: era sempre a mesma janela, e ela abre por
     mais tempo quanto pior estiver a rede -- que é a condição normal do
     galpão.

     AGORA SE TROCA SÓ O QUE MUDA. O cabeçalho, o menu e a barra de cima
     continuam os mesmos nós, com os mesmos ouvintes e o mesmo CSS já
     aplicado; troca-se o conteúdo da tela, o título, a classe do corpo e
     os destaques do menu. O CSS da tela nova é carregado ANTES da troca,
     nunca depois: se ele não chegar, a tela velha continua inteira e o
     aviso de conexão aparece. Não existe mais o instante sem estilo.
     ====================================================================== */
  var FOLHA_BASE = "lsFolhaBase";
  var CAIXA_SCRIPTS = "lsTelaScripts";
  var TEMPO_FOLHA = 6000;

  function nucleo(doc) {
    return doc.querySelector(".ls-content");
  }

  function esperarFolha(link) {
    return new Promise(function (resolver) {
      var pronto = false;
      function terminar() {
        if (pronto) return;
        pronto = true;
        resolver();
      }
      link.addEventListener("load", terminar);
      /* Erro também resolve: uma folha a menos deixa a tela feia, e
         travar a navegação por causa dela deixaria a tela ausente. */
      link.addEventListener("error", terminar);
      window.setTimeout(terminar, TEMPO_FOLHA);
    });
  }

  /* As folhas da tela nova entram no MESMO ponto do `<head>` em que o
     servidor as escreveu: antes da folha do painel, que precisa continuar
     tendo a última palavra. Anexar no fim inverteria a cascata e a tela
     abriria com a cor errada. */
  function garantirFolhas(novoDoc) {
    var ancora = document.getElementById(FOLHA_BASE);
    var cabeca = document.head;
    var espera = [];

    /* O QUE A TELA NOVA PEDE, E SÓ ISSO.

       As folhas do painel (as do `base_inner`) ficam para sempre: são as
       mesmas em toda tela. As de TELA vêm marcadas com `data-ls-tela`, e
       essas entram e saem junto com a tela que as pediu.

       Sem a saída, a folha do catálogo do site entrava na primeira tela
       de /site/ e continuava valendo em cima da lista de orçamentos e da
       produção pelo resto da sessão -- a tela certa, com as regras de
       outra. É uma das caras de "o CSS bugou quando troquei de tela".

       A comparação é entre endereços JÁ RESOLVIDOS, e isso importa: no
       HTML o atributo é relativo ("/static/..."), enquanto a propriedade
       `.href` devolve o absoluto. Comparar um com o outro nunca casa --
       e a cada troca o painel reanexava as MESMAS folhas, dobrando a
       lista do `<head>`. */
    var pedidas = {};
    novoDoc.head.querySelectorAll('link[rel="stylesheet"]').forEach(function (folha) {
      if (folha.href) pedidas[folha.href] = true;
    });

    cabeca.querySelectorAll('link[rel="stylesheet"][data-ls-tela]').forEach(function (folha) {
      if (!pedidas[folha.href]) folha.remove();
    });

    var jaTem = {};
    cabeca.querySelectorAll('link[rel="stylesheet"]').forEach(function (folha) {
      if (folha.href) jaTem[folha.href] = true;
    });

    novoDoc.head.querySelectorAll('link[rel="stylesheet"]').forEach(function (folha) {
      var href = folha.href;
      if (!href || jaTem[href]) return;
      jaTem[href] = true;

      var copia = document.createElement("link");
      copia.rel = "stylesheet";
      copia.href = href;
      copia.setAttribute("data-ls-tela", "1");
      espera.push(esperarFolha(copia));
      cabeca.insertBefore(copia, ancora || null);
    });

    /* O `<style>` de tela (o bloco extra_css) é sempre da tela que está
       saindo: some com ela e volta escrito pela que chega. */
    cabeca.querySelectorAll("style[data-ls-tela]").forEach(function (velho) {
      velho.remove();
    });
    novoDoc.head.querySelectorAll("style:not([data-ls-base])").forEach(function (estilo) {
      var copia = document.createElement("style");
      copia.textContent = estilo.textContent;
      copia.setAttribute("data-ls-tela", "1");
      cabeca.insertBefore(copia, ancora || null);
    });

    return espera.length ? Promise.all(espera) : Promise.resolve();
  }

  /* O menu é o mesmo nó do início ao fim da sessão -- é o que evita o
     piscar da lateral a cada clique. O que muda é qual item está aceso e
     quantos itens cada bolinha conta; isso vem copiado da tela nova, que
     o servidor acabou de desenhar com os números de agora. */
  function sincronizarMenu(novoDoc) {
    [".ls-app", ".ls-nav-item", ".ls-aba"].forEach(function (seletor) {
      var atuais = document.querySelectorAll(seletor);
      var novos = novoDoc.querySelectorAll(seletor);
      if (atuais.length !== novos.length) return;  /* Permissão mudou: deixa como está. */
      atuais.forEach(function (item, indice) {
        item.className = novos[indice].className;
        var marca = novos[indice].getAttribute("aria-current");
        if (marca) item.setAttribute("aria-current", marca);
        else item.removeAttribute("aria-current");
      });
    });

    document.querySelectorAll("[data-selo]").forEach(function (selo) {
      var origem = novoDoc.querySelector(
        '[data-selo="' + selo.getAttribute("data-selo") + '"]'
      );
      if (!origem) return;
      selo.textContent = origem.textContent;
      selo.hidden = origem.hidden;
    });
  }

  /* Script trocado por innerHTML não roda: o navegador ignora `<script>`
     inserido como texto. Cada um é recriado como elemento novo para que o
     navegador o execute -- é isto que faz a tela que chega ganhar o seu
     JavaScript, papel que antes era do `document.write`. */
  function trocarScripts(novoDoc) {
    var caixa = document.getElementById(CAIXA_SCRIPTS);
    var nova = novoDoc.getElementById(CAIXA_SCRIPTS);
    if (!caixa) return;

    caixa.textContent = "";
    if (!nova) return;

    nova.querySelectorAll("script").forEach(function (original) {
      var copia = document.createElement("script");
      for (var i = 0; i < original.attributes.length; i += 1) {
        var atributo = original.attributes[i];
        copia.setAttribute(atributo.name, atributo.value);
      }
      copia.textContent = original.textContent;
      caixa.appendChild(copia);
    });

    /* Os dados de tela viajam em <script type="application/json">, que
       não executa nada: entram junto porque o script da tela os lê pelo
       id logo em seguida. */
  }

  function aplicarTela(novoDoc, url, modoHistorico, versao) {
    /* Uma troca antiga nunca pode ganhar de um clique mais novo. A folha
       pode ter demorado a carregar ou a View Transition pode ter adiado o
       callback; em ambos os casos, só a navegação mais recente escreve. */
    if (versao !== navegacao) return false;
    var destino = nucleo(novoDoc);
    var atual = nucleo(document);
    if (!destino || !atual) return false;

    if (window.Painel && window.Painel.prepararNavegacao) {
      window.Painel.prepararNavegacao();
    }

    if (modoHistorico === "push") {
      window.history.pushState({ lsSoftNavigation: true }, "", url.href);
    } else if (modoHistorico === "replace") {
      window.history.replaceState({ lsSoftNavigation: true }, "", url.href);
    }

    document.title = novoDoc.title || document.title;

    /* A classe do corpo é o que diz ao CSS qual tela está aberta
       (ls-orcamentos-body, ls-os-body...). Sem copiar, a tela nova abria
       com as regras de largura da tela anterior -- tabela espremida,
       botão fora do lugar. `modal-open` fica de fora: quem cuida dela é
       `prepararNavegacao`, que acabou de rodar. */
    var classeAberta = document.body.classList.contains("modal-open");
    document.body.className = novoDoc.body.className;
    if (classeAberta) document.body.classList.add("modal-open");

    var titulo = document.querySelector(".ls-topbar-copy strong");
    var tituloNovo = novoDoc.querySelector(".ls-topbar-copy strong");
    if (titulo && tituloNovo) titulo.textContent = tituloNovo.textContent;

    atual.replaceWith(document.importNode(destino, true));
    sincronizarMenu(novoDoc);
    fecharMenuMovel();

    /* A ORDEM AQUI COPIA A DE UMA ABERTURA NORMAL: primeiro o painel
       monta a tela (máscara, textarea, ações de tabela), depois roda o
       script da tela. Numa página carregada do zero é isso que acontece,
       porque `painel.js` vem antes do bloco de scripts no corpo. Trocar
       a ordem aqui faria a mesma tela se comportar de um jeito ao abrir
       direto e de outro ao chegar pelo menu -- a pior espécie de defeito,
       porque não se reproduz quando se vai procurar. */
    if (window.Painel && window.Painel.montarTela) {
      window.Painel.montarTela(document);
    }
    trocarScripts(novoDoc);
    document.dispatchEvent(new CustomEvent("ls:tela"));

    /* Tela nova começa do começo. Sem isto, quem estava no rodapé de uma
       lista longa abria a próxima tela no meio dela. */
    window.scrollTo(0, 0);

    /* Quem navega pelo teclado ou por leitor de tela precisa saber que a
       página mudou: sem mover o foco, o leitor continua anunciando a tela
       anterior e o Tab volta do começo do menu. */
    var conteudo = nucleo(document);
    if (conteudo) {
      conteudo.setAttribute("tabindex", "-1");
      conteudo.focus({ preventScroll: true });
    }

    esconderLoader();
    esconderRecuperacao();
    return true;
  }

  function trocarDocumento(html, url, modoHistorico, versao) {
    if (versao !== navegacao) return;
    var novoDoc;
    try {
      novoDoc = new DOMParser().parseFromString(html, "text/html");
    } catch (erro) {
      novoDoc = null;
    }

    /* Fora do contrato do painel -- login, sessão encerrada, tela de
       recuperação -- a navegação de verdade é a resposta certa: essas
       páginas têm cabeçalho próprio e não cabem dentro desta. */
    if (!novoDoc || !nucleo(novoDoc) || !nucleo(document)) {
      window.location.assign(url.href);
      return;
    }

    /* O CSS ANTES DO HTML. Enquanto a folha da tela nova não chegou, o
       que está na tela é a tela ANTERIOR, inteira e estilizada -- e não
       um esqueleto sem estilo. */
    return garantirFolhas(novoDoc).then(function () {
      if (versao !== navegacao) return;
      // Resolver somente depois de montar o DOM. ViewTransition adiava a
      // montagem e deixava quem chamou acreditar que a troca já terminou.
      if (!aplicarTela(novoDoc, url, modoHistorico, versao)) {
        window.location.assign(url.href);
      }
    }).catch(function () {
      if (versao === navegacao) window.location.assign(url.href);
    });
  }

  /* ======================================================================
     TROCAR SÓ A LISTA

     UM CLIQUE NUM CARTÃO DE FILTRO NÃO É UMA TELA NOVA.

     Era tratado como se fosse. "Aguardando peça" baixava 380 KB,
     "Todas" baixava outros 380 KB, e o navegador montava um documento
     inteiro no `DOMParser` para depois substituir todo o `.ls-content`
     -- com os modais, os scripts da tela e a lista de 300 clientes que
     alimenta o autocompletar. Nada disso muda quando o filtro muda.

     Medido, na tela de Ordens de Serviço com 600 registros: dos 380 KB,
     207 eram trecho idêntico ao que já estava na tela.

     Agora o servidor devolve quatro trechos -- os cartões, a faixa de
     dinheiro, o painel da lista e o JSON das linhas -- e cada um
     substitui o seu pelo nome em `data-ls-parte`. O resto do documento
     nem toma conhecimento: os modais continuam montados, o script da
     tela continua rodando, os ouvintes continuam pendurados.

     REGRA DE OURO: OU TROCA TUDO, OU NÃO TROCA NADA. Se qualquer trecho
     que veio não tiver correspondente aqui, esta função desiste e
     devolve `false` -- e quem chamou refaz o pedido pela tela inteira.
     Meia troca deixaria a tabela de um filtro sob os cartões de outro,
     que é pior do que a espera que estamos tentando evitar.
     ====================================================================== */
  var ATRIBUTO_PARTE = "data-ls-parte";

  function temPartes(doc) {
    return !!(doc || document).querySelector("[" + ATRIBUTO_PARTE + "]");
  }

  /* Mesmo caminho, outra consulta: é filtro, página ou busca da MESMA
     tela. Caminho diferente é tela diferente, e aí não há trecho para
     aproveitar -- vai inteira. */
  function ehTrocaDeLista(alvo) {
    return alvo.pathname === window.location.pathname && temPartes(document)
      && !alvo.searchParams.has("editar") && !alvo.searchParams.has("novo");
  }

  function trocarPartes(html, url, modoHistorico, versao, opcoes) {
    if (versao !== navegacao) return false;

    var novoDoc;
    try {
      novoDoc = new DOMParser().parseFromString(html, "text/html");
    } catch (erro) {
      return false;
    }

    var chegando = novoDoc.querySelectorAll("[" + ATRIBUTO_PARTE + "]");
    if (!chegando.length) return false;

    var pares = [];
    for (var i = 0; i < chegando.length; i += 1) {
      var nome = chegando[i].getAttribute(ATRIBUTO_PARTE);
      if (opcoes && opcoes.somenteNumeros && nome !== "cartoes" && nome !== "dinheiro") continue;
      var aqui = document.querySelector(
        "[" + ATRIBUTO_PARTE + '="' + nome + '"]'
      );
      if (!aqui) return false;
      pares.push([aqui, chegando[i]]);
    }

    if (modoHistorico === "push") {
      window.history.pushState({ lsSoftNavigation: true }, "", url.href);
    } else if (modoHistorico === "replace") {
      window.history.replaceState({ lsSoftNavigation: true }, "", url.href);
    }

    // Os menus flutuantes pertencem às linhas que vão sair.
    pares.forEach(function (par) {
      par[0].querySelectorAll(".ls-action-fab").forEach(function (grupo) {
        if (grupo._lsFechar) grupo._lsFechar(false);
        if (grupo._lsMenu) grupo._lsMenu.remove();
      });
    });
    pares.forEach(function (par) {
      var novo = document.importNode(par[1], true);
      par[0].replaceWith(novo);
      /* Montagem SÓ do que chegou. `montarTela(document)` percorreria os
         modais de novo -- e eles já foram montados quando a tela abriu.
         Passar duas vezes pelo mesmo campo é máscara em dobro. */
      if (window.Painel && window.Painel.montarTela) {
        window.Painel.montarTela(novo);
      }
    });

    /* A lista mudou debaixo de quem estava lendo a anterior. Voltar ao
       topo é o mesmo que a tela inteira faz, e pelo mesmo motivo: os
       cartões de filtro ficam lá em cima, e é para eles que o olho vai
       depois de escolher um. */
    if (!(opcoes && opcoes.fundo)) {
      window.scrollTo(0, 0);
      esconderLoader();
    }
    return true;
  }

  /* ======================================================================
     A TROCA NÃO PODE PARECER UM SOBRESSALTO

     Substituir a área de conteúdo é instantâneo, e instantâneo demais tem
     um problema próprio: a tela pisca de um assunto para outro sem nada
     que ligue os dois, e o olho registra isso como falha, não como
     navegação. Havia uma animação de entrada para suavizar, mas ela era
     do tempo do `document.write`: nascia com o conteúdo em 45% de
     opacidade, ou seja, mostrava a tela nova CHEGANDO -- exatamente o que
     não se quer ver.

     `startViewTransition` resolve pelo caminho certo: o navegador
     fotografa a tela antes, deixa a troca acontecer sem nada na tela, e
     faz a passagem entre as duas fotos. Quem olha vê uma tela virar a
     outra, e em momento nenhum vê o meio do caminho.

     Onde a API não existe (Safari mais antigo, Firefox), a troca é
     direta -- que é o comportamento de antes e continua correto. Nada
     aqui é obrigatório para a tela funcionar; é só a diferença entre
     trocar e trocar bem.
     ====================================================================== */
  function trocarComTransicao(novoDoc, url, modoHistorico, versao) {
    if (versao !== navegacao) return true;
    if (
      !document.startViewTransition
      || window.matchMedia("(prefers-reduced-motion: reduce)").matches
    ) {
      return aplicarTela(novoDoc, url, modoHistorico, versao);
    }

    /* O retorno do callback é assíncrono -- ele roda depois de o
       navegador fotografar a tela --, então a falha é tratada lá dentro,
       e não pelo valor devolvido aqui. Na prática ela não acontece:
       `trocarDocumento` já conferiu que as duas telas existem antes de
       chegar aqui. O caminho fica escrito mesmo assim, porque o dia em
       que acontecer a tela não pode simplesmente ficar parada. */
    try {
      document.startViewTransition(function () {
        if (versao !== navegacao) return;
        if (!aplicarTela(novoDoc, url, modoHistorico, versao)) {
          window.location.assign(url.href);
        }
      });
    } catch (erro) {
      return aplicarTela(novoDoc, url, modoHistorico, versao);
    }
    return true;
  }

  /* DEVOLVE PROMESSA.

     Quem chama `LSAtualizarTela` depois de gravar precisa saber quando a
     lista nova está de fato na tela, para só então tirar a tarja de
     "atualizando". Antes esta função não devolvia nada e a tarja tinha
     de sair no chute, por tempo. */
  function navegar(url, modoHistorico, opcoes) {
    var alvo = urlSegura(url);
    if (!alvo || exigeDocumento(alvo)) {
      var destino = new URL(String(url), window.location.href);
      if (!/^https?:$/.test(destino.protocol)) return Promise.resolve();
      ++navegacao;
      esconderRecuperacao();
      esconderLoader();
      window.location.assign(destino.href);
      return Promise.resolve();
    }

    var minhaNavegacao = ++navegacao;
    esconderRecuperacao();
    /* A gaveta nunca acompanha a pessoa para a tela seguinte. Fechá-la
       já no toque também deixa o conteúdo anterior disponível durante
       os poucos milissegundos em que a próxima tela está chegando. */
    fecharMenuMovel();
    mostrarLoader("Carregando " + (alvo.pathname === window.location.pathname ? "resultados…" : "a tela…"));

    /* Filtro, página e busca da mesma tela pedem só os trechos que
       mudam. Depois de GRAVAR, não: um cliente novo cadastrado dentro do
       modal, um chamado que acabou de virar O.S. -- essas mudanças estão
       fora dos trechos, e a tela precisa vir inteira. Quem grava passa
       `inteira: true`. Ver `LSAtualizarTela`. */
    var soAsPartes = !(opcoes && opcoes.inteira) && ehTrocaDeLista(alvo);
    var modo = modoHistorico || "push";

    function aplicar(html, urlFinal, veioPedaco) {
      if (veioPedaco) {
        if (trocarPartes(html, urlFinal, modo, minhaNavegacao)) return true;
        /* O pedaço não serviu para esta tela (outro caminho, permissão
           mudada, HTML inesperado). Não insistir: pedir inteira é o
           caminho que sempre funciona. */
        removerChave(chave(urlFinal, true));
        return false;
      }
      return Promise.resolve(trocarDocumento(html, urlFinal, modo, minhaNavegacao)).then(function () { return true; });
    }

    var cache = recuperar(alvo, soAsPartes);
    function carregar() {
    return buscar(alvo, false, soAsPartes).then(function (resultado) {
      if (minhaNavegacao !== navegacao) return;
      return Promise.resolve(aplicar(resultado.html, resultado.url, resultado.pedaco)).then(function (aplicado) {
      if (aplicado || minhaNavegacao !== navegacao) return;
      /* Segunda e última tentativa, agora pela tela inteira. */
      return buscar(alvo, false, false).then(function (completo) {
        if (minhaNavegacao !== navegacao) return;
        return trocarDocumento(completo.html, completo.url, modo, minhaNavegacao);
      });
      });
    });
    }
    var operacao = cache
      ? Promise.resolve().then(function () { return aplicar(cache, alvo, soAsPartes); }).then(function (aplicado) { if (!aplicado) return carregar(); })
      : carregar();
    return operacao.catch(function (erro) {
      if (minhaNavegacao !== navegacao) return;
      /* Em falha transitória, navegar a página inteira entregaria o
         operador diretamente ao 502 do proxy e apagaria a tela boa que
         ainda está aberta. Mantemos o painel e continuamos tentando.
         Respostas definitivas (login, permissão, rota inválida) seguem
         pela navegação normal, pois exigem outro documento. */
      if (erro && erro.lsTransitorio) {
        mostrarRecuperacao(alvo, modoHistorico || "push");
        return;
      }
      esconderLoader();
      window.location.assign(alvo.href);
    }).finally(function () {
      if (minhaNavegacao === navegacao) esconderLoader();
    });
  }

  /* POST confirmado não precisa recarregar cabeçalho, menu, fontes e
     scripts globais. Limpa o HTML antigo do cache e busca somente o miolo
     atual, preservando a recuperação de conexão da navegação suave. */
  window.LSAtualizarTela = function (opcoes) {
    limpar();
    /* "ls:atualizada": a tela (ou a lista) depois de gravar chegou -- ou
       desistiu. O relógio da sincronia espera por isto (ls-sincronia.js). */
    function avisar() { document.dispatchEvent(new CustomEvent("ls:atualizada")); }
    return navegar(window.location.href, "replace", { inteira: !(opcoes && opcoes.partes) })
      .then(avisar, function (erro) { avisar(); throw erro; });
  };

  function linkNavegavel(link, evento) {
    if (!link || evento.defaultPrevented) return null;
    if (evento.type === "click" && evento.button !== 0) return null;
    if (evento.metaKey || evento.ctrlKey || evento.shiftKey || evento.altKey) return null;
    if (link.hasAttribute("download") || (link.target && link.target !== "_self")) return null;
    if (link.dataset.noSoftNav === "true" || link.dataset.bsToggle) return null;

    var href = link.getAttribute("href") || "";
    if (!href || href.charAt(0) === "#" || /^(mailto:|tel:|javascript:|whatsapp:|blob:|data:)/i.test(href)) {
      return null;
    }

    var url = urlSegura(link.href);
    if (!url || exigeDocumento(url)) return null;
    if (url.pathname === window.location.pathname && url.search === window.location.search && url.hash) {
      return null;
    }
    return url;
  }

  document.addEventListener("click", function (evento) {
    var link = evento.target.closest ? evento.target.closest("a[href]") : null;
    var url = linkNavegavel(link, evento);
    if (!url) return;
    evento.preventDefault();
    navegar(url, "push");
  });

  document.addEventListener("submit", function (evento) {
    var form = evento.target;
    if (!form || !form.matches("form")) return;

    var metodo = (form.method || "get").toLowerCase();
    if (metodo !== "get") {
      limpar();
      return;
    }
    if (evento.defaultPrevented || form.dataset.noSoftNav === "true") return;

    var url = urlSegura(form.action || window.location.href);
    if (!url || exigeDocumento(url) || (form.target && form.target !== "_self")) return;
    url.search = new URLSearchParams(new FormData(form)).toString();

    evento.preventDefault();
    navegar(url, "push");
  });

  /* ======================================================================
     BUSCAR A TELA ANTES DE ALGUÉM PEDIR

     A troca só é imperceptível quando não há nada a esperar no momento do
     clique. Buscar a tela enquanto o dedo ainda está a caminho é o que
     transforma "clicou e carregou" em "clicou e apareceu".

     A cota era de DUAS buscas por aba, para a sessão inteira. Depois da
     segunda, todo clique voltava a esperar a rede -- e como o painel fica
     aberto o dia todo na bancada, isso significa que a antecipação valia
     nos dois primeiros cliques da manhã e em mais nenhum. A cota se
     renova por minuto: protege de disparar dezenas de pedidos quando
     alguém passa o dedo pelo menu, sem desligar a antecipação para o
     resto do dia.

     O QUE ESTA ANTECIPAÇÃO CUSTOU, E O QUE MUDOU.

     Ela esperava 90ms de mouse parado para decidir que havia intenção.
     Noventa milissegundos é menos que um piscar: um mouse ATRAVESSANDO o
     menu lateral -- vinte e cinco itens, um do lado do outro -- para
     mais de 90ms em cada um que cruza. Cada parada dessas baixava uma
     TELA INTEIRA, de 40 a 150 KB, que quase nunca era aberta e que expira
     da gaveta em 90 segundos. Seis por minuto, o dia inteiro, para um
     painel com um punhado de usuários: foi o maior consumidor de banda do
     sistema depois do CSS que morava dentro do HTML.

     A correção não é desligar -- a antecipação é o que faz o clique
     parecer instantâneo no tablet. É pedir INTENÇÃO DE VERDADE:

       * PASSAR POR CIMA agora espera 320ms. Atravessar não para tanto
         tempo; escolher, sim. Foi o número que separou os dois no teste
         com mouse e com dedo.
       * ENCOSTAR (`pointerdown`) continua disparando na hora, e continua
         sendo o caminho sem desperdício: entre encostar e soltar há uns
         100ms de graça, e a tela que chega neles é sempre a tela que a
         pessoa pediu.
       * A cota caiu de seis para três por minuto. Ninguém abre três
         telas por minuto por muito tempo; o que fazia seis era o mouse
         passeando.

     E há o freio de mão: com a economia de dados ligada na hospedagem
     (`data-ls-economia` no corpo), nada é antecipado. Ver `economia()`.
     ====================================================================== */
  var JANELA_DA_COTA = 60000;
  var cotaAberta = 0;
  var ESPERA_DE_INTENCAO = 320;

  /* O freio de mão da hospedagem. Quando a banda do mês está no fim, o
     que se corta primeiro é o que ninguém pediu -- e antecipação é
     exatamente isso: um palpite que às vezes acerta. */
  function economia() {
    return document.body && document.body.getAttribute("data-ls-economia") === "1";
  }

  function podeAntecipar() {
    if (economia()) return false;
    if (document.querySelector(".modal.show")) return false;
    if (document.visibilityState !== "visible") return false;

    var conexao = navigator.connection || navigator.mozConnection || navigator.webkitConnection;
    if (conexao && (conexao.saveData || /(^|-)2g$/.test(conexao.effectiveType || ""))) {
      /* Economia de dados ou 2G: quem está nessa condição paga por
         megabyte ou espera por ele. Buscar o que talvez não seja aberto
         é justamente o que não se deve fazer. */
      return false;
    }

    var agora = Date.now();
    if (agora - cotaAberta > JANELA_DA_COTA) {
      cotaAberta = agora;
      prefetchsExecutados = 0;
    }
    return prefetchsExecutados < LIMITE_PREFETCH;
  }

  function anteciparTela(url) {
    /* Antecipa no MESMO formato em que a navegação vai pedir: buscar a
       tela inteira para depois trocar só os trechos guardaria a resposta
       na gaveta errada, e o clique pagaria a rede de novo. */
    var pedaco = ehTrocaDeLista(url);
    if (!url || recuperar(url, pedaco) || emVoo.has((pedaco ? "parte:" : "") + url.href)) return;
    prefetchsExecutados += 1;
    /* `true`: de fundo, e portanto mudo. Ver `requisitar`. */
    buscar(url, true, pedaco).catch(function () {});
  }

  function agendarPrefetch(link, evento, atraso) {
    if (!podeAntecipar()) return;
    var url = linkNavegavel(link, evento);
    if (!url) return;
    var pedaco = ehTrocaDeLista(url);
    if (recuperar(url, pedaco) || emVoo.has((pedaco ? "parte:" : "") + url.href)) return;

    window.clearTimeout(prefetchTimer);
    if (!atraso) {
      anteciparTela(url);
      return;
    }
    prefetchTimer = window.setTimeout(function () {
      anteciparTela(url);
    }, atraso);
  }

  document.addEventListener("pointerover", function (evento) {
    var link = evento.target.closest ? evento.target.closest("a[href]") : null;
    if (link) agendarPrefetch(link, evento, ESPERA_DE_INTENCAO);
  });

  /* Encostar já é intenção: aqui não se espera. */
  document.addEventListener("pointerdown", function (evento) {
    var link = evento.target.closest ? evento.target.closest("a[href]") : null;
    if (link) agendarPrefetch(link, evento, 0);
  }, { passive: true });

  document.addEventListener("focusin", function (evento) {
    var link = evento.target.closest ? evento.target.closest("a[href]") : null;
    if (link) agendarPrefetch(link, evento, ESPERA_DE_INTENCAO);
  });

  window.addEventListener("popstate", function () {
    if (documentoNormal && window.location.pathname !== caminhoDocumento) {
      window.location.reload();
      return;
    }
    navegar(window.location.href, "none");
  });
  window.addEventListener("pageshow", function (evento) {
    if (evento.persisted) {
      ++navegacao;
      esconderRecuperacao();
      esconderLoader();
    }
  });

  var revalidacao = null;
  function atualizarPartesAoVivo(bloqueado) {
    if (revalidacao) return revalidacao;
    var url = new URL(window.location.href);
    var versao = navegacao;
    var controle = new AbortController();
    var prazo = window.setTimeout(function () { controle.abort(); }, 10000);
    revalidacao = fetch(url.href, {
      credentials: "same-origin", cache: "no-store", signal: controle.signal,
      headers: { "X-Requested-With": "XMLHttpRequest", "X-LS-Fragmento": "lista" },
    }).then(function (resposta) {
      if (!resposta.ok || resposta.headers.get("X-LS-Fragmento") !== "lista") return null;
      return resposta.text();
    }).then(function (html) {
      if (!html || versao !== navegacao || url.href !== window.location.href) return null;
      var somenteNumeros = Boolean(bloqueado && bloqueado());
      var aplicou = trocarPartes(html, url, "none", versao, { fundo: true, somenteNumeros: somenteNumeros });
      return aplicou ? { listaAtualizada: !somenteNumeros } : null;
    }).catch(function () { return null; }).finally(function () {
      window.clearTimeout(prazo);
      revalidacao = null;
    });
    return revalidacao;
  }

  window.LSNavigation = {
    atualizarPartes: atualizarPartesAoVivo,
    clear: limpar,
    /* `opcoes.inteira` força a tela completa mesmo onde a troca por
       trechos serviria. Quem grava precisa disso (ver `LSAtualizarTela`),
       e é também o que permite comparar os dois caminhos ao medir. */
    go: function (url, opcoes) { return navegar(url, "push", opcoes); },
    /* Atualiza somente o conteúdo. Filtros instantâneos não precisam
       transformar cada escolha em outra URL visível ou outra etapa do
       botão Voltar. */
    silent: function (url) { navegar(url, "none"); }
  };
})(window, document);
