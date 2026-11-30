/* A tela "Anúncios e presentes dos jogos" (LEIA-ME-V10, seção 153).

   Cada formulário salva pelo Painel.ligar, como as outras telas: o erro volta
   na janela de app com o campo aceso, o recado sai num aviso e a tela se
   atualiza. O painel troca de tela sem recarregar: o script roda de novo a
   cada visita e só liga o que está na tela agora. */
(function () {
  "use strict";
  if (!window.Painel || !window.Painel.ligar) return;
  [
    ["formPresentes", "rjPresentesErro"],
    ["formAnuncios", "rjAnunciosErro"],
    ["formGoogle", "rjGoogleErro"],
    ["formVideo", "rjVideoErro"]
  ].forEach(function (par) {
    if (!document.getElementById(par[0])) return;
    window.Painel.ligar({
      form: par[0],
      erro: par[1],
      rotuloCarregando: "Salvando…",
      mensagemPronta: function (json) { return json && json.msg; }
    });
  });
})();
