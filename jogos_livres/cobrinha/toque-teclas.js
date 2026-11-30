/* Lazer & Sport: botões na tela para os jogos livres que só têm teclado (LEIA-ME-V10, seção 164).
 * Só aparece em tela de toque. Cada botão "aperta" uma tecla de verdade (keydown ao encostar,
 * keyup ao soltar), com o keyCode e o key que o jogo original espera.
 *   <script src="toque-teclas.js" data-teclas="esquerda:37,direita:39,pular:32"></script>
 * Nomes aceitos: esquerda, direita, cima, baixo (as setas) e qualquer outro rótulo curto
 * (pular, A, B...) com o código da tecla. Código escrito pela Lazer & Sport (MIT). */
(function () {
  var script = document.currentScript;
  if (!('ontouchstart' in window) && !(navigator.maxTouchPoints > 0)) return;
  var NOMES = { 37: 'ArrowLeft', 38: 'ArrowUp', 39: 'ArrowRight', 40: 'ArrowDown', 32: ' ', 13: 'Enter', 90: 'z', 88: 'x' };
  var CODIGOS = { 37: 'ArrowLeft', 38: 'ArrowUp', 39: 'ArrowRight', 40: 'ArrowDown', 32: 'Space', 13: 'Enter', 90: 'KeyZ', 88: 'KeyX' };
  var SETAS = { esquerda: '◀', direita: '▶', cima: '▲', baixo: '▼' };
  var pares = (script && script.getAttribute('data-teclas') || 'esquerda:37,direita:39,cima:38,baixo:40').split(',');
  function tecla(tipo, codigo) {
    var ev = new KeyboardEvent(tipo, { key: NOMES[codigo] || String.fromCharCode(codigo), code: CODIGOS[codigo] || '', bubbles: true, cancelable: true });
    ['keyCode', 'which'].forEach(function (p) { try { Object.defineProperty(ev, p, { get: function () { return codigo; } }); } catch (e) {} });
    (document.activeElement || document.body).dispatchEvent(ev);
  }
  function montar() {
    var caixa = document.createElement('div');
    caixa.setAttribute('style', 'position:fixed;left:0;right:0;bottom:0;display:flex;justify-content:space-between;align-items:flex-end;' +
      'padding:10px;pointer-events:none;z-index:99999;font:700 20px system-ui,sans-serif;-webkit-user-select:none;user-select:none');
    var esquerda = document.createElement('div'), direita = document.createElement('div');
    [esquerda, direita].forEach(function (lado) { lado.setAttribute('style', 'display:flex;gap:8px;flex-wrap:wrap;max-width:50%'); caixa.appendChild(lado); });
    pares.forEach(function (par) {
      var partes = par.split(':'), nome = partes[0].trim(), codigo = parseInt(partes[1], 10);
      if (!codigo) return;
      var b = document.createElement('button');
      b.type = 'button';
      b.textContent = SETAS[nome] || nome;
      b.setAttribute('aria-label', nome);
      b.setAttribute('style', 'pointer-events:auto;width:56px;height:56px;border-radius:50%;border:2px solid rgba(255,255,255,.55);' +
        'background:rgba(10,20,40,.45);color:#fff;font:inherit;touch-action:none;padding:0');
      var preso = false;
      function soltar(e) { if (e) e.preventDefault(); if (preso) { preso = false; tecla('keyup', codigo); b.style.background = 'rgba(10,20,40,.45)'; } }
      b.addEventListener('touchstart', function (e) { e.preventDefault(); if (!preso) { preso = true; tecla('keydown', codigo); b.style.background = 'rgba(255,210,63,.6)'; } }, { passive: false });
      b.addEventListener('touchend', soltar, { passive: false });
      b.addEventListener('touchcancel', soltar, { passive: false });
      (SETAS[nome] ? esquerda : direita).appendChild(b);
    });
    document.body.appendChild(caixa);
  }
  if (document.body) montar(); else document.addEventListener('DOMContentLoaded', montar);
})();
