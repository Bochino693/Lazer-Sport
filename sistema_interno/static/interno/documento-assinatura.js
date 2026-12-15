/* O cartão do documento de assinatura (LEIA-ME-V10, seção 81).

   O pedido: "um link que vai ser gerado a cada 5 minutos, para o usuário
   assinar, com validações de tempo e tudo". O cartão faz isso sozinho:

     * ao abrir, pede o link (POST) e recebe o VIGENTE do documento: o
       mesmo token e o mesmo prazo em qualquer PC e a cada atualização da
       página (seção 172 -- antes cada abertura emitia um link novo e o
       relógio recomeçava);
     * o anel esvazia até o prazo do link e, quando zera, pede de novo (o
       servidor emite o próximo, um só para todos) -- só com a tela à
       vista: aba escondida não pede link que ninguém vai mostrar;
     * "Gerar novo link" pergunta antes (o anterior deixa de valer) e pede
       um link novo; "Enviar no WhatsApp" manda o link vigente;
     * a cada 10 segundos pergunta se o cliente já assinou (GET leve), e
       troca o QR pelo "Assinado por ..." com o PDF -- sem recarregar.

   O painel troca de tela sem recarregar a página (ls-soft-navigation.js):
   este script roda de novo a cada visita. Por isso os relógios da visita
   anterior são parados aqui no começo, e cada um se desliga sozinho
   quando o cartão sai da tela.
*/
(function () {
  "use strict";

  if (window.LSDocAssinatura && window.LSDocAssinatura.parar) window.LSDocAssinatura.parar();

  var raiz = document.getElementById("docAssinatura");
  if (!raiz) return;

  var URL_PAGINA = raiz.getAttribute("data-url-pagina");
  var URL_LINK = raiz.getAttribute("data-url-link");
  var URL_ESTADO = raiz.getAttribute("data-url-estado");
  var folha = document.getElementById("docAssinaturaFolha");

  var link = "";
  var expira = 0;           // em ms do relógio DESTE navegador
  var validade = 86400;     // segundos (o servidor manda o número certo)
  var validadeTexto = "";   // "24 horas" (o servidor manda; senão, a conta daqui)
  var pedindo = null;       // a promessa do link em voo
  var ultimaResposta = null;
  var relogio = null;
  var sondagem = null;
  var esperarAte = 0;       // depois de uma falha, o pedido automático espera

  /* --------------------------------------------------------- utilidades */
  function aviso(texto, tipo) {
    if (window.Painel && window.Painel.aviso) { window.Painel.aviso(texto, tipo); return; }
    var tarja = document.createElement("div");
    tarja.className = "ls-tarja" + (tipo ? " " + tipo : "");
    tarja.setAttribute("role", "status");
    tarja.textContent = texto;
    document.body.appendChild(tarja);
    requestAnimationFrame(function () { tarja.classList.add("aparece"); });
    setTimeout(function () { tarja.classList.remove("aparece"); setTimeout(function () { tarja.remove(); }, 260); }, 2600);
  }

  /* O ERRO QUE TEM SAÍDA vira a janela de app com o botão que resolve
     (LEIA-ME-V10, seção 174: "Falta a assinatura do representante" leva a
     Dados do contrato). O resto continua no aviso curto. */
  function falhou(erro) {
    var corpo = (erro && erro.corpo) || {};
    if (corpo.acao && corpo.acao.url && window.LSAviso && window.LSAviso.modal) {
      window.LSAviso.modal({
        nivel: "erro",
        titulo: corpo.titulo || "Não deu certo",
        texto: erro.message,
        icone: "alerta",
        acao: { rotulo: corpo.acao.rotulo, url: corpo.acao.url }
      });
      return;
    }
    aviso(erro.message, "erro");
  }

  function csrf() {
    var campo = raiz.querySelector("input[name=csrfmiddlewaretoken]");
    return campo ? campo.value : "";
  }

  function postar(url, dados) {
    var corpo = new FormData();
    Object.keys(dados || {}).forEach(function (chave) { corpo.append(chave, dados[chave]); });
    var opcoes = {
      method: "POST",
      body: corpo,
      credentials: "same-origin",
      headers: { "X-Requested-With": "XMLHttpRequest", "X-CSRFToken": csrf() },
    };
    var envio = window.Painel && window.Painel.rede ? window.Painel.rede.post(url, opcoes) : fetch(url, opcoes);
    return envio.then(lerJson);
  }

  function lerJson(resposta) {
    return resposta.json().catch(function () { return {}; }).then(function (corpo) {
      if (!resposta.ok || corpo.status !== "sucesso") {
        var erro = new Error(corpo.msg || "Não deu certo agora. Tente de novo em instantes.");
        erro.corpo = corpo;
        throw erro;
      }
      return corpo;
    });
  }

  function cartao() { return raiz.querySelector("[data-doc-cartao]"); }
  function situacao() { var c = cartao(); return c ? c.getAttribute("data-situacao") : ""; }
  /* o cliente já está com o contrato aberto: o QR não gira (seção 109) */
  function aberto() { var c = cartao(); return !!c && c.getAttribute("data-aberto") === "1"; }
  function noAr() { return document.body.contains(raiz); }

  /* O prazo em palavras ("24 horas", "10 minutos", "1 hora e 30 minutos")
     e no relógio ("23h59" com uma hora ou mais, "9:59" abaixo disso). */
  function prazoEmPalavras(segundos) {
    var minutos = Math.max(1, Math.floor(segundos / 60));
    var horas = Math.floor(minutos / 60);
    var resto = minutos % 60;
    var partes = [];
    if (horas) partes.push(horas + (horas === 1 ? " hora" : " horas"));
    if (resto) partes.push(resto + (resto === 1 ? " minuto" : " minutos"));
    return partes.join(" e ");
  }
  function prazo() { return validadeTexto || prazoEmPalavras(validade); }
  function doisDigitos(n) { return (n < 10 ? "0" : "") + n; }
  function noRelogio(resta) {
    if (resta >= 3600) return Math.floor(resta / 3600) + "h" + doisDigitos(Math.floor((resta % 3600) / 60));
    return Math.floor(resta / 60) + ":" + doisDigitos(resta % 60);
  }
  function restaEmPalavras(resta) {
    var horas = Math.floor(resta / 3600);
    var min = Math.floor((resta % 3600) / 60);
    var seg = resta % 60;
    if (horas) return horas + (horas === 1 ? " hora e " : " horas e ") + min + (min === 1 ? " minuto" : " minutos");
    return min + (min === 1 ? " minuto e " : " minutos e ") + seg + (seg === 1 ? " segundo" : " segundos");
  }

  /* ------------------------------------------------------------- o link */
  /* `novo`: o "Gerar novo link" (o anterior deixa de valer). Sem ele, o
     servidor devolve o link vigente -- e só emite outro quando o vigente
     venceu. */
  /* Sem a assinatura do representante (seção 174) o documento está
     bloqueado: nenhum link é pedido. O pedido automático cala; o toque
     (mostrar o QR, WhatsApp, novo link) abre a janela com o botão que leva
     a Dados do contrato. */
  function semRepresentante() { var c = cartao(); return !!c && c.getAttribute("data-sem-representante") === "1"; }
  function erroSemRepresentante() {
    var c = cartao();
    var erro = new Error("Falta a assinatura do representante: este documento está bloqueado para o cliente assinar e nenhum link sai até ela ser cadastrada em Dados do contrato.");
    erro.silencioso = true;
    erro.corpo = {
      titulo: "Falta a assinatura do representante",
      acao: { rotulo: "Abrir Dados do contrato", url: (c && c.getAttribute("data-url-dados-contrato")) || "" }
    };
    return erro;
  }

  function pedirLink(canal, novo) {
    if (situacao() !== "aguardando") return Promise.reject(new Error("Sem documento aguardando assinatura."));
    if (semRepresentante()) return Promise.reject(erroSemRepresentante());
    if (pedindo && !novo) return pedindo;
    var qr = raiz.querySelector("[data-doc-qr]");
    if (qr) qr.setAttribute("aria-busy", "true");
    // o canal vai para o diário de bordo ("QR do balcão" ou "WhatsApp")
    var dados = { canal: canal || "painel" };
    if (novo) dados.novo = "1";
    pedindo = postar(URL_LINK, dados).then(function (corpo) {
      pedindo = null;
      ultimaResposta = corpo;
      link = corpo.link;
      validade = corpo.validade || 86400;
      validadeTexto = corpo.validade_texto || "";
      // O prazo vem no relógio do servidor; a diferença entre os dois
      // relógios sai da conta aqui.
      expira = Date.now() + (corpo.expira_em - corpo.agora);
      pintarLink(corpo);
      tique();
      return corpo;
    }, function (erro) {
      pedindo = null;
      // Rede fora ou servidor recusando: o anel zerado não pode virar um
      // pedido por segundo. A próxima tentativa sozinha espera 15 s.
      esperarAte = Date.now() + 15000;
      if (erro.corpo && erro.corpo.situacao && erro.corpo.situacao !== situacao()) consultarEstado(true);
      throw erro;
    });
    return pedindo;
  }

  function pintarLink(corpo) {
    var qr = raiz.querySelector("[data-doc-qr]");
    if (qr) {
      qr.innerHTML = corpo.qr;
      qr.setAttribute("aria-busy", "false");
      qr.classList.remove("velho");
      qr.classList.add("novo");
      setTimeout(function () { qr.classList.remove("novo"); }, 700);
    }
    var campo = raiz.querySelector("[data-doc-link]");
    if (campo) campo.value = corpo.link;
    var numero = raiz.querySelector("[data-doc-numero]");
    if (numero) {
      numero.textContent = "Link nº " + corpo.numero + (corpo.expira_texto ? " · vale até " + corpo.expira_texto : "")
        + " · o mesmo em qualquer computador";
    }
  }

  function tique() {
    if (!noAr()) { parar(); return; }
    var anel = raiz.querySelector("[data-doc-arco]");
    var tempo = raiz.querySelector("[data-doc-tempo]");
    var caixa = raiz.querySelector("[data-doc-relogio]");
    if (!anel || !tempo || !expira) return;
    var resta = Math.max(0, Math.round((expira - Date.now()) / 1000));
    tempo.textContent = noRelogio(resta);
    anel.style.strokeDashoffset = String(100 - Math.min(100, (resta / validade) * 100));
    caixa.classList.toggle("pouco", resta > 0 && resta <= 60);
    caixa.classList.toggle("acabou", resta === 0);
    caixa.setAttribute("aria-label", "O link expira em " + restaEmPalavras(resta));
    if (resta === 0) {
      var qr = raiz.querySelector("[data-doc-qr]");
      if (qr) qr.classList.add("velho");
      // O link venceu: o servidor emite o próximo (um só para todos os
      // PCs) -- com a tela à vista e sem o cliente com o contrato aberto.
      if (document.visibilityState === "visible" && !pedindo && !aberto() && Date.now() >= esperarAte) {
        // um pedido a cada 5 s no máximo: o servidor só emite o próximo
        // quando o relógio DELE passou do prazo (seção 173)
        esperarAte = Date.now() + 5000;
        pedirLink().catch(function () { /* a sondagem conta o que mudou */ });
      }
    }
  }

  /* ---------------------------------------------------- já assinou? */
  function consultarEstado(forcar) {
    if (!noAr()) { parar(); return; }
    if (!forcar && document.visibilityState !== "visible") return;
    var c = cartao();
    var url = URL_ESTADO + "?documento=" + encodeURIComponent(c ? c.getAttribute("data-documento") : "")
      + "&situacao=" + encodeURIComponent(situacao())
      + "&diario=" + encodeURIComponent(c ? (c.getAttribute("data-diario") || "") : "");
    fetch(url, { credentials: "same-origin", headers: { "X-Requested-With": "XMLHttpRequest" }, cache: "no-store" })
      .then(lerJson)
      .then(function (corpo) {
        if (!corpo.mudou || !noAr()) return;
        trocar(corpo);
        if (corpo.msg) aviso(corpo.msg, corpo.assinado ? "ok" : "info");
      })
      .catch(function () { /* rede fora: tenta na próxima volta */ });
  }

  function trocar(corpo) {
    var atual = cartao();
    if (atual && corpo.html) {
      var molde = document.createElement("div");
      molde.innerHTML = corpo.html.trim();
      atual.replaceWith(molde.firstElementChild);
    }
    // a régua do pedido (seção 117) anda junto: assinou, o contrato fica feito
    var regua = document.querySelector("[data-doc-etapas]");
    if (regua && typeof corpo.etapas === "string") regua.innerHTML = corpo.etapas;
    var resumo = document.getElementById("docAssinaturaResumo");
    if (resumo && corpo.resumo) {
      var outro = document.createElement("div");
      outro.innerHTML = corpo.resumo.trim();
      resumo.replaceWith(outro.firstElementChild);
    }
    link = "";
    expira = 0;
    if (situacao() === "aguardando" && !aberto()) pedirLink().catch(function (erro) { if (!erro.silencioso) aviso(erro.message, "erro"); });
  }

  /* ------------------------------------------------------- a folha */
  var acaoDaFolha = null;
  function abrirFolha(opcoes) {
    acaoDaFolha = opcoes.acao;
    folha.querySelector("[data-doc-folha-titulo]").textContent = opcoes.titulo;
    folha.querySelector("[data-doc-folha-texto]").textContent = opcoes.texto;
    var botao = folha.querySelector("[data-doc-confirmar]");
    botao.textContent = opcoes.botao;
    botao.className = "btn btn-lg w-100 " + (opcoes.perigo ? "btn-warning" : "btn-success");
    botao.disabled = false;
    folha.hidden = false;
    requestAnimationFrame(function () { folha.classList.add("aberta"); });
    setTimeout(function () { botao.focus({ preventScroll: true }); }, 80);
  }
  function fecharFolha() {
    folha.classList.remove("aberta");
    setTimeout(function () { folha.hidden = true; }, 220);
    acaoDaFolha = null;
  }
  function aoClicarFolha(evento) {
    if (evento.target.closest("[data-doc-fechar]")) { fecharFolha(); return; }
    var confirmar = evento.target.closest("[data-doc-confirmar]");
    if (!confirmar || !acaoDaFolha) return;
    confirmar.disabled = true;
    confirmar.textContent = "Gerando…";
    var acao = acaoDaFolha;
    acao().then(function () { fecharFolha(); }, function (erro) {
      confirmar.disabled = false;
      fecharFolha();
      falhou(erro);
    });
  }
  function aoTeclar(evento) {
    if (evento.key !== "Escape") return;
    if (!folha.hidden) fecharFolha();
    var adendo = document.getElementById("docAdendoFolha");
    if (adendo && !adendo.hidden) {
      adendo.classList.remove("aberta");
      setTimeout(function () { adendo.hidden = true; }, 220);
    }
  }
  folha.addEventListener("click", aoClicarFolha);
  document.addEventListener("keydown", aoTeclar);

  /* -------------------------------------------------- o "Gerar adendo"
     O documento ASSINADO não muda (seção 172): o adendo é um documento
     novo, curto, que o cliente assina pelo mesmo link. A folha tem o texto
     (com o "Adendo ao contrato" do orçamento, quando há) e o atalho
     "Usar a observação do orçamento"; gerado, a tela do adendo abre. */
  var folhaAdendo = document.getElementById("docAdendoFolha");
  var urlAdendo = "";
  function abrirFolhaAdendo(botao) {
    if (!folhaAdendo) return;
    urlAdendo = botao.getAttribute("data-url") || "";
    var texto = folhaAdendo.querySelector("#docAdendoTexto");
    var usarObs = folhaAdendo.querySelector("[data-doc-adendo-obs]");
    var observacao = botao.getAttribute("data-observacao") || "";
    texto.value = botao.getAttribute("data-sugestao") || "";
    texto.classList.remove("is-invalid");
    usarObs.hidden = !observacao;
    usarObs.setAttribute("data-texto", observacao);
    var confirmar = folhaAdendo.querySelector("[data-doc-adendo-confirmar]");
    confirmar.disabled = false;
    confirmar.textContent = "Gerar adendo";
    folhaAdendo.hidden = false;
    requestAnimationFrame(function () { folhaAdendo.classList.add("aberta"); });
    setTimeout(function () { texto.focus({ preventScroll: true }); }, 80);
  }
  function fecharFolhaAdendo() {
    if (!folhaAdendo) return;
    folhaAdendo.classList.remove("aberta");
    setTimeout(function () { folhaAdendo.hidden = true; }, 220);
  }
  function aoClicarFolhaAdendo(evento) {
    if (evento.target.closest("[data-doc-adendo-fechar]")) { fecharFolhaAdendo(); return; }
    var texto = folhaAdendo.querySelector("#docAdendoTexto");
    var usarObs = evento.target.closest("[data-doc-adendo-obs]");
    if (usarObs) {
      texto.value = usarObs.getAttribute("data-texto") || "";
      texto.classList.remove("is-invalid");
      texto.focus();
      return;
    }
    var confirmar = evento.target.closest("[data-doc-adendo-confirmar]");
    if (!confirmar || !urlAdendo) return;
    if (!texto.value.trim()) {
      texto.classList.add("is-invalid");
      aviso("Escreva o texto do adendo.", "erro");
      texto.focus();
      return;
    }
    confirmar.disabled = true;
    confirmar.textContent = "Gerando…";
    postar(urlAdendo, { texto: texto.value }).then(function (corpo) {
      fecharFolhaAdendo();
      aviso(corpo.msg, "ok");
      window.location.assign(corpo.url);
    }, function (erro) {
      confirmar.disabled = false;
      confirmar.textContent = "Gerar adendo";
      if (erro.corpo && erro.corpo.campo === "texto") texto.classList.add("is-invalid");
      if (erro.corpo && erro.corpo.acao) fecharFolhaAdendo();
      falhou(erro);
    });
  }
  if (folhaAdendo) folhaAdendo.addEventListener("click", aoClicarFolhaAdendo);

  /* O papel escolhido nos chips (seção 124): contrato de compra e venda ou
     ordem de serviço. Sem chips (a O.S., ou "Gerar de novo"), o servidor
     decide: o mesmo papel do documento refeito. */
  function modeloEscolhido() {
    var marcado = raiz.querySelector('[data-doc-modelo][aria-checked="true"]');
    return marcado ? marcado.getAttribute("data-doc-modelo") : "";
  }

  function gerar(comModelo) {
    var dados = { action: "gerar" };
    var modelo = comModelo ? modeloEscolhido() : "";
    if (modelo) dados.modelo = modelo;
    return postar(URL_PAGINA, dados).then(function (corpo) {
      trocar(corpo);
      aviso(corpo.msg, "ok");
    });
  }

  /* -------------------------------------------------------- os botões */
  function copiar(texto) {
    if (navigator.clipboard && window.isSecureContext) return navigator.clipboard.writeText(texto);
    var campo = raiz.querySelector("[data-doc-link]");
    campo.select();
    var ok = document.execCommand && document.execCommand("copy");
    return ok ? Promise.resolve() : Promise.reject(new Error("copiar"));
  }

  function aoClicar(evento) {
    var chip = evento.target.closest("[data-doc-modelo]");
    if (chip && raiz.contains(chip)) {
      raiz.querySelectorAll("[data-doc-modelo]").forEach(function (outro) {
        outro.setAttribute("aria-checked", outro === chip ? "true" : "false");
      });
      // o que só vale para um dos papéis (a Cláusula 2ª e a 3ª da venda)
      var escolhido = chip.getAttribute("data-doc-modelo");
      raiz.querySelectorAll("[data-doc-so-modelo]").forEach(function (no) {
        no.hidden = no.getAttribute("data-doc-so-modelo") !== escolhido;
      });
      return;
    }
    var botao = evento.target.closest("[data-doc-acao]");
    if (!botao || !raiz.contains(botao)) return;
    var acao = botao.getAttribute("data-doc-acao");

    if (acao === "gerar") {
      var servico = modeloEscolhido() === "servico" || raiz.getAttribute("data-doc-papel") === "servico";
      abrirFolha({
        titulo: servico ? "Gerar a ordem de serviço?" : "Gerar o documento para assinatura?",
        texto: raiz.getAttribute("data-texto-gerar") || (servico
          ? "A ordem de serviço é montada com o serviço, as peças, os valores e a situação do pagamento de agora, e fica congelada: o pagamento pode vir antes ou depois da assinatura."
          : "O termo de compra é montado com os itens, o total e as condições de pagamento deste orçamento aprovado, e fica congelado: editar o orçamento — ou registrar o pagamento — depois não muda o que o cliente assina."),
        botao: servico ? "Gerar a ordem de serviço" : "Gerar documento",
        acao: function () { return gerar(true); },
      });
    } else if (acao === "refazer") {
      abrirFolha({
        titulo: "Gerar o documento de novo?",
        texto: raiz.getAttribute("data-texto-refazer") || "Use quando o orçamento mudou. O documento atual é substituído e todos os links dele deixam de valer na hora — inclusive o que o cliente tiver aberto.",
        botao: "Gerar de novo",
        perigo: true,
        acao: function () { return gerar(false); },
      });
    } else if (acao === "adendo") {
      abrirFolhaAdendo(botao);
    } else if (acao === "mostrar-qr") {
      // outro aparelho, ou o cliente fechou a página: o QR volta a girar
      var c = cartao();
      if (c) c.setAttribute("data-aberto", "0");
      pedirLink().catch(falhou);
    } else if (acao === "renovar") {
      // UM LINK SÓ (seção 172): trocar é uma decisão, com a folha antes.
      abrirFolha({
        titulo: "Gerar um link novo?",
        texto: "O link anterior deixa de valer — inclusive o que já foi enviado ao cliente. O novo vale "
          + prazo() + " a partir de agora e aparece em todos os computadores.",
        botao: "Gerar novo link",
        perigo: true,
        acao: function () {
          return pedirLink("painel", true).then(function () {
            aviso("Link novo gerado: vale " + prazo() + " a partir de agora. O anterior deixou de valer.", "ok");
          });
        },
      });
    } else if (acao === "copiar") {
      if (!link) return;
      copiar(link).then(function () { aviso("Link copiado. Ele vale até o anel zerar.", "ok"); },
        function () { aviso("Não deu para copiar: segure o dedo sobre o link e copie.", "erro"); });
    } else if (acao === "whatsapp") {
      // A janela abre JÁ, no toque (senão o navegador a bloqueia), e recebe
      // o endereço quando o link fresco chegar.
      var janela = window.open("", "_blank");
      botao.disabled = true;
      pedirLink("whatsapp").then(function (corpo) {
        var destino = corpo.whatsapp || corpo.whatsapp_sem_numero;
        if (!corpo.whatsapp) aviso("O orçamento não tem WhatsApp do cliente: escolha a conversa.", "ok");
        if (janela && !janela.closed) janela.location.href = destino;
        else window.location.href = destino;
      }, function (erro) {
        if (janela) janela.close();
        falhou(erro);
      }).then(function () { botao.disabled = false; });
    }
  }
  raiz.addEventListener("click", aoClicar);

  function aoVoltar() {
    if (document.visibilityState !== "visible") return;
    tique();
    consultarEstado();
  }
  document.addEventListener("visibilitychange", aoVoltar);

  /* -------------------------------------------------------- começar */
  function parar() {
    clearInterval(relogio);
    clearInterval(sondagem);
    if (folhaAdendo) folhaAdendo.removeEventListener("click", aoClicarFolhaAdendo);
    document.removeEventListener("keydown", aoTeclar);
    document.removeEventListener("visibilitychange", aoVoltar);
    if (window.LSDocAssinatura && window.LSDocAssinatura.parar === parar) window.LSDocAssinatura = null;
  }
  window.LSDocAssinatura = { parar: parar, pedirLink: pedirLink, estado: consultarEstado, ultima: function () { return ultimaResposta; } };

  relogio = setInterval(tique, 1000);
  sondagem = setInterval(consultarEstado, 10000);
  if (situacao() === "aguardando" && !aberto()) {
    pedirLink().catch(function (erro) { if (!erro.silencioso) aviso(erro.message, "erro"); });
  }
})();
