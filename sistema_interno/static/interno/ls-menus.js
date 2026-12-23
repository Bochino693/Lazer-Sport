/* ls-menus.js — no celular, todo menu do Bootstrap vira folha de baixo.

   O desenho é do CSS (interno_modern.css, seção 199). Aqui só o que o CSS
   não consegue: pôr a folha POR CIMA DE TUDO e segurar o toque fora dela.

   A folha não sai do lugar no documento -- quem escuta o clique dela
   continua escutando --, ela sobe para a camada de cima do navegador
   (`popover`), que não conhece z-index, `overflow` nem cartão com
   transform. Navegador sem isso mostra a folha com o CSS puro. Uma vez
   por aba, por delegação: vale para menu criado depois, por qualquer tela. */
(function () {
  "use strict";
  if (window.LSMenus) return;
  window.LSMenus = true;

  var estreita = window.matchMedia("(max-width:760px)");
  var raiz = document.documentElement;

  function folhaDe(evento) {
    var gatilho = evento.target;
    var dono = gatilho.closest(".dropdown,.dropup,.btn-group") || gatilho.parentElement;
    return dono && dono.querySelector(".dropdown-menu");
  }

  document.addEventListener("shown.bs.dropdown", function (evento) {
    var folha = folhaDe(evento);
    if (!folha || !estreita.matches) return;
    raiz.classList.add("ls-folha-aberta");
    if (!folha.showPopover) return;
    folha.setAttribute("popover", "manual");
    try { folha.showPopover(); } catch (erro) { folha.removeAttribute("popover"); }
  });

  document.addEventListener("hide.bs.dropdown", function (evento) {
    var folha = folhaDe(evento);
    /* solta o toque só depois do clique que fechou: sem isso, o dedo que
       toca fora acionaria o que está por baixo. */
    setTimeout(function () { raiz.classList.remove("ls-folha-aberta"); }, 0);
    if (!folha || !folha.hasAttribute("popover")) return;
    try { folha.hidePopover(); } catch (erro) { /* já estava fechada */ }
    folha.removeAttribute("popover");
  });
})();
