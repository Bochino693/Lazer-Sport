/* A escolha "Espaço | Objeto" no alto da lista de projetos: troca o que aparece e guarda no endereço (?ver=objetos), para o voltar cair no lugar certo. */
LSTela.pronto(function () {
  "use strict";
  var caixa = document.getElementById("espacoOuObjeto"); if (!caixa || caixa.dataset.ligada) return; caixa.dataset.ligada = "1";
  var botoes = Array.from(caixa.querySelectorAll("[data-eoo]"));
  function mostrar(sim, guarda) {
    caixa.dataset.objetos = sim ? "1" : "0"; document.getElementById("eooObjetos").hidden = !sim; botoes.forEach(function (b) { b.setAttribute("aria-selected", String((b.dataset.eoo === "1") === sim)); });
    if (guarda) { var u = new URL(location.href); if (sim) u.searchParams.set("ver", "objetos"); else u.searchParams.delete("ver"); history.replaceState(history.state, "", u); }
  }
  botoes.forEach(function (b, i) {
    b.addEventListener("click", function () { mostrar(b.dataset.eoo === "1", true); });
    b.addEventListener("keydown", function (e) { if (e.key === "ArrowLeft" || e.key === "ArrowRight") { var o = botoes[1 - i]; o.focus(); o.click(); } });
  });
});
