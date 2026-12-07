/* Licenças das máquinas (LEIA-ME-V10, seções 167 e 169): copiar o serial e a
 * janela de gerar serial (folha que sobe de baixo no celular).
 *
 * A navegação suave do painel roda este arquivo de novo a cada visita à
 * tela: os ouvintes ficam no documento e são ligados UMA vez só (a guarda
 * abaixo), e os elementos são buscados na hora do clique -- assim nada
 * duplica (dois avisos de "copiado") nem aponta para a tela antiga.
 */
(function (window, document) {
  "use strict";
  if (window.__lsLicencasLigado) return;
  window.__lsLicencasLigado = true;

  function aviso(nivel, titulo, texto) {
    if (window.LSAviso && window.LSAviso.toast) {
      window.LSAviso.toast({ nivel: nivel, titulo: titulo, texto: texto || "" });
    }
  }

  function el(id) { return document.getElementById(id); }
  function pad(n) { return ("000" + n).slice(-4); }

  /* ---- copiar o serial ---- */
  function copiar(botao) {
    var serial = botao.getAttribute("data-serial") || "";
    function feito() {
      var icone = botao.querySelector("i");
      if (icone) icone.className = "bi bi-check2";
      aviso("sucesso", "Serial copiado", serial);
      setTimeout(function () {
        var i = botao.querySelector("i");
        if (i) i.className = "bi bi-clipboard";
      }, 1500);
    }
    function falhou() { aviso("alerta", "Não deu para copiar", "Selecione o serial e copie à mão: " + serial); }
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(serial).then(feito, falhou);
      return;
    }
    var campo = document.createElement("textarea");
    campo.value = serial;
    campo.setAttribute("readonly", "");
    campo.style.position = "fixed";
    campo.style.opacity = "0";
    document.body.appendChild(campo);
    campo.select();
    try { if (document.execCommand("copy")) feito(); else falhou(); } catch (_) { falhou(); }
    document.body.removeChild(campo);
  }

  /* ---- a janela de gerar serial ---- */
  function quantidade() {
    var campo = el("ls-qtd");
    var n = parseInt(campo && campo.value, 10);
    return isNaN(n) ? 0 : n;
  }

  function atualizarNumero() {
    var alvo = el("ls-num");
    if (!alvo) return;
    var base = parseInt(alvo.getAttribute("data-base"), 10) || 1;
    var q = Math.max(1, Math.min(500, quantidade() || 1));
    alvo.textContent = q > 1 ? (pad(base) + "–" + pad(base + q - 1)) : pad(base);
  }

  function abrir(card) {
    var fundo = el("ls-modal");
    if (!fundo) return;
    var janela = fundo.querySelector(".ls-lic-janela");
    el("ls-modal-slug").value = card.getAttribute("data-slug") || "";
    el("ls-modal-titulo").textContent = card.getAttribute("data-titulo") || "";
    el("ls-modal-maquina").textContent = card.getAttribute("data-maquina") || "";
    var cor = card.getAttribute("data-cor");
    if (cor) janela.style.setProperty("--cor", cor); else janela.style.removeProperty("--cor");
    var capa = card.getAttribute("data-capa");
    el("ls-modal-capa").style.backgroundImage = capa ? "url('" + capa + "')" : "none";
    el("ls-estab").value = "";
    el("ls-apelido").value = "";
    el("ls-qtd").value = 1;
    el("ls-qtd").classList.remove("is-invalid");
    atualizarNumero();
    var enviar = fundo.querySelector("button[type=submit]");
    if (enviar) enviar.disabled = false;
    fundo.classList.add("aberto");
    fundo.setAttribute("aria-hidden", "false");
    document.body.classList.add("ls-lic-travado", "modal-open");
    setTimeout(function () { var c = el("ls-estab"); if (c) c.focus(); }, 180);
  }

  function fechar() {
    var fundo = el("ls-modal");
    if (!fundo) return;
    fundo.classList.remove("aberto");
    fundo.setAttribute("aria-hidden", "true");
    document.body.classList.remove("ls-lic-travado", "modal-open");
  }

  document.addEventListener("click", function (e) {
    var alvo = e.target;
    if (!alvo || !alvo.closest) return;
    var botaoCopiar = alvo.closest(".js-copiar");
    if (botaoCopiar) { copiar(botaoCopiar); return; }
    var card = alvo.closest(".js-abrir-modal");
    if (card) { abrir(card); return; }
    if (alvo.closest(".js-fechar-modal")) { fechar(); return; }
    if (alvo.id === "ls-modal") fechar();  // tocar no fundo escuro fecha
  });

  document.addEventListener("input", function (e) {
    if (e.target && e.target.id === "ls-qtd") {
      e.target.classList.remove("is-invalid");
      atualizarNumero();
    }
  });

  document.addEventListener("keydown", function (e) {
    var fundo = el("ls-modal");
    if (e.key === "Escape" && fundo && fundo.classList.contains("aberto")) fechar();
  });

  document.addEventListener("submit", function (e) {
    if (!e.target || e.target.id !== "ls-modal-form") return;
    var n = quantidade();
    if (n < 1 || n > 500) {
      e.preventDefault();
      var campo = el("ls-qtd");
      campo.classList.add("is-invalid");
      campo.focus();
      aviso("alerta", "Quantidade inválida", "Gere de 1 a 500 seriais de uma vez.");
      return;
    }
    var enviar = e.target.querySelector("button[type=submit]");
    if (enviar) enviar.disabled = true;  // um toque só: nada de seriais em dobro
  });

  /* Saindo da tela pela navegação suave, a janela não fica aberta por cima. */
  document.addEventListener("ls:tela", fechar);
})(window, document);
