/* A tela "Anúncios e presentes dos jogos" (LEIA-ME-V10, seção 153).

   Cada formulário salva pelo Painel.ligar, como as outras telas: o erro volta
   na janela de app com o campo aceso, o recado sai num aviso e a tela se
   atualiza. O cadastro do vídeo abre na folha (#modalVideo), vazia em "Novo
   vídeo" e preenchida em "Editar" (os dados vêm no #rjVideosDados).
   Desativar pede confirmação na folha do LSAviso. O painel troca de tela sem
   recarregar: o script roda de novo a cada visita e só liga o que está na
   tela agora. */
(function () {
  "use strict";
  var Painel = window.Painel;
  if (!Painel || !Painel.ligar || !document.getElementById("formPresentes")) return;
  [
    ["formPresentes", "rjPresentesErro"],
    ["formAnuncios", "rjAnunciosErro"],
    ["formFichas", "rjFichasErro"],
    ["formAndroid", "rjAndroidErro"],
    ["formAndroidTeste", "rjAndroidTesteErro"],
    ["formGoogle", "rjGoogleErro"],
    ["formVideo", "rjVideoErro"]
  ].forEach(function (par) {
    if (!document.getElementById(par[0])) return;
    Painel.ligar({
      form: par[0],
      erro: par[1],
      rotuloCarregando: "Salvando…",
      mensagemPronta: function (json) { return json && json.msg; }
    });
  });

  /* ---------------------------------------------------------------- a folha do vídeo */
  var form = document.getElementById("formVideo");
  var dados = {};
  try { dados = JSON.parse((document.getElementById("rjVideosDados") || {}).textContent || "{}"); } catch (e) { dados = {}; }

  function preencher(v) {
    form.reset();
    Painel.erro("rjVideoErro", "");
    document.getElementById("rjVideoId").value = v ? v.id : "";
    document.getElementById("rjVideoFormTitulo").textContent = v ? "Editar vídeo" : "Novo vídeo";
    var avisoArquivo = form.querySelector("[data-rj-video-arquivo]");
    if (avisoArquivo) avisoArquivo.hidden = !(v && v.tem_arquivo);
    if (!v) return;
    ["titulo", "parceiro", "video_link", "duracao_minima", "link", "botao", "inicio", "fim", "ordem"].forEach(function (campo) {
      var n = form.querySelector('[name="' + campo + '"]');
      if (n) n.value = v[campo] == null ? "" : v[campo];
    });
    form.querySelector('[name="ativo"]').checked = Boolean(v.ativo);
  }

  if (form) {
    document.querySelectorAll("[data-rj-video-novo]").forEach(function (b) {
      b.addEventListener("click", function () { preencher(null); Painel.abrir("modalVideo"); });
    });
    document.querySelectorAll("[data-rj-video-editar]").forEach(function (b) {
      b.addEventListener("click", function () {
        preencher(dados[b.getAttribute("data-rj-video-editar")] || null);
        Painel.abrir("modalVideo");
      });
    });
  }

  /* ---------------------------------------------------------------- ativar e desativar */
  document.querySelectorAll("form[data-rj-alternar]").forEach(function (f) {
    f.addEventListener("submit", function (e) {
      e.preventDefault();
      var desativar = f.querySelector(".btn-outline-danger");
      var pergunta = desativar && window.LSAviso && window.LSAviso.confirmar
        ? window.LSAviso.confirmar({
            titulo: "Desativar este vídeo?",
            texto: "Ele sai do rodízio dos anúncios na hora. Os números dele continuam aqui, e dá para ativar de novo.",
            confirmar: "Desativar", perigo: true
          })
        : Promise.resolve(true);
      pergunta.then(function (sim) {
        if (!sim) return;
        Painel.ocupado("Salvando…");
        Painel.enviar(f).then(function (json) {
          Painel.pronto();
          Painel.aviso((json && json.msg) || "Salvo.", "ok");
          if (typeof window.LSAtualizarTela === "function") window.LSAtualizarTela({});
          else window.location.reload();
        }, function (erro) {
          Painel.pronto();
          if (window.LSAviso) window.LSAviso.toast({ nivel: "erro", titulo: "Não deu para salvar", texto: erro.message });
        });
      });
    });
  });
})();
