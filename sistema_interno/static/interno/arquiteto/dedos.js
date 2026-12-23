/* ======================================================================
   OS DEDOS E O MOUSE na tela 3D.

   NO TOQUE é como o mapa do celular, que todo mundo já sabe usar:
     um dedo        leva a sala junto, com o chão preso embaixo do dedo
     dois dedos     afastar aproxima, torcer gira, subir ou descer juntos
                    deita e levanta a vista; o ponto entre eles fica parado
     dois toques    voa para onde tocou (numa coisa: para na frente dela)
     toca e desliza no segundo toque sem soltar, aproxima com um dedo só
     segurar        pega a coisa escolhida para mudar de lugar
   Vendo uma coisa de frente, um dedo gira em volta dela. O botão Girar
   (`dedo = "girar"`) faz o mesmo com a sala inteira.

   NO MOUSE nada mudou: arrastar gira, o botão direito (ou Shift) leva, a
   roda aproxima para onde a seta aponta, e a coisa escolhida se arrasta na hora.
   ====================================================================== */
const SEGURAR = 260, FOLGA = 9, DUPLO = 320;
const limitar = (v, a, b) => Math.min(b, Math.max(a, v));

/**
 * `P`: { tela, vista, pe, ouvir, modo(), foco(), noChao(e, y), deslizar(dx, dy), posicionar(), parar() (a viagem da câmera), depois() (mexeu: redesenhar), alturaDoAlvo(), longe() }.
 * `ouvir.inicio(e, op)` devolve true (pegou), "segure" (pega se a pessoa segurar) ou false.
 */
export function criarDedos(P) {
  const { tela, vista, pe, ouvir } = P, dedos = new Map(), calmo = () => matchMedia("(prefers-reduced-motion: reduce)").matches; let porCima = null;
  let preso = false, andou = 0, ultimo = { t: 0, x: 0, y: 0 }, espera = 0, gesto = null, par = null, solto = null, zoomDeUm = null, chao = null, teveDois = false, rapidez = [];
  const D = { dedo: "mover", passo, limpar, get ocupado() { return dedos.size > 0; }, get preso() { return preso; } };
  const dois = () => { const [a, b] = [...dedos.values()]; return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, d: Math.hypot(a.x - b.x, a.y - b.y) || 1, g: Math.atan2(b.y - a.y, b.x - a.x), ya: a.y, yb: b.y }; };
  const aqui = (x, y) => ({ clientX: x, clientY: y }), semEspera = () => { clearTimeout(espera); espera = 0; };
  /** O ponto do chão debaixo do dedo, sem ir parar no horizonte. */
  function pisa(x, y) { P.posicionar(); const p = P.noChao(aqui(x, y), P.alturaDoAlvo()); return p && Math.hypot(p[0] - vista.alvo.x, p[1] - vista.alvo.z) < vista.distancia * 2.2 ? p : null; }
  /** Leva a vista até o ponto `de` do chão ficar de novo embaixo de (x, y). */
  function prende(de, x, y, dx, dy) { const p = de && pisa(x, y); if (!p) { P.deslizar(dx, dy); return; } const mx = de[0] - p[0], mz = de[1] - p[1], teto = vista.distancia * 0.35, k = Math.min(1, teto / (Math.hypot(mx, mz) || 1)); vista.alvo.x += mx * k; vista.alvo.z += mz * k; }
  const mede = (x, y) => { const t = performance.now(); rapidez.push([t, x, y]); while (rapidez.length > 2 && t - rapidez[0][0] > 90) rapidez.shift(); };
  function velocidade() { if (rapidez.length < 2) return null; const a = rapidez[0], b = rapidez[rapidez.length - 1], dt = b[0] - a[0]; if (dt < 12 || performance.now() - b[0] > 60) return null; const vx = (b[1] - a[1]) / dt, vy = (b[2] - a[2]) / dt; return Math.hypot(vx, vy) > 0.12 ? [limitar(vx, -2.6, 2.6), limitar(vy, -2.6, 2.6)] : null; }
  function limpar() { semEspera(); dedos.clear(); preso = false; gesto = par = solto = zoomDeUm = chao = null; }
  const gira = (e, d) => { const modo = P.modo(); if (modo === "planta") return false; if (e.pointerType === "mouse") return !(d.b === 2 || d.b === 1 || e.shiftKey); return !!P.foco() || D.dedo === "girar"; };

  tela.addEventListener("pointerdown", (e) => {
    try { tela.setPointerCapture(e.pointerId); } catch { /* o dedo já saiu */ } dedos.set(e.pointerId, { x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY, b: e.button }); solto = null; rapidez = []; P.parar(); semEspera();
    if (dedos.size > 1) { if (preso && ouvir.fim) ouvir.fim(e, true); preso = false; zoomDeUm = null; teveDois = true; par = dedos.size === 2 ? dois() : null; gesto = null; chao = par && P.modo() !== "pe" ? pisa(par.x, par.y) : null; return; }
    andou = 0; teveDois = false; const toque = e.pointerType !== "mouse", modo = P.modo(); if (modo === "pe") return;
    if (toque && e.timeStamp - ultimo.t < DUPLO && Math.hypot(e.clientX - ultimo.x, e.clientY - ultimo.y) < 30) { zoomDeUm = { y: e.clientY, chao: pisa(e.clientX, e.clientY), x0: e.clientX, y0: e.clientY }; return; }
    if (e.button === 0 && !e.altKey && ouvir.inicio) { const r = ouvir.inicio(e, { toque }); preso = r === true; if (r === "segure") espera = setTimeout(() => { espera = 0; if (dedos.size !== 1 || andou > FOLGA) return; preso = ouvir.inicio(e, { toque, segurou: true }) === true; if (preso && dedos.has(e.pointerId)) dedos.get(e.pointerId).segurou = true; if (preso && navigator.vibrate) try { navigator.vibrate(14); } catch { /* sem vibrar */ } P.depois(); }, SEGURAR); }
    if (!preso) chao = pisa(e.clientX, e.clientY);
  });
  tela.addEventListener("pointermove", (e) => {
    const d = dedos.get(e.pointerId); if (!d) { if (ouvir.sobre && e.pointerType === "mouse") { const havia = porCima; porCima = e; if (!havia) requestAnimationFrame(() => { const q = porCima; porCima = null; if (ouvir.sobre && !dedos.size) ouvir.sobre(q); }); } return; } const dx = e.clientX - d.x, dy = e.clientY - d.y; if (!dx && !dy) return; andou += Math.abs(dx) + Math.abs(dy); const modo = P.modo();
    if (preso) { d.x = e.clientX; d.y = e.clientY; ouvir.mover(e, andou); P.depois(true); return; }
    // o dedo treme: até sair da folga, é toque e não arrasto
    if (e.pointerType !== "mouse" && dedos.size === 1 && !d.foi) { if (Math.hypot(e.clientX - d.x0, e.clientY - d.y0) < FOLGA) return; d.foi = true; semEspera(); if (!zoomDeUm && !gira(e, d)) chao = pisa(d.x, d.y) || chao; }
    d.x = e.clientX; d.y = e.clientY;
    if (modo === "pe") { if (dedos.size === 1) { const k = e.pointerType === "mouse" ? 1 : 1.25; pe.giro += dx * 0.0042 * k; pe.inclinacao = limitar(pe.inclinacao + dy * 0.0036 * k, -1.1, 0.9); if (ouvir.olhou) ouvir.olhou(); } }
    else if (dedos.size >= 2) { if (dedos.size === 2 && par) comDois(modo); }
    else if (zoomDeUm) { vista.distancia *= Math.exp(-dy * 0.0085); if (zoomDeUm.chao && !P.foco()) prende(zoomDeUm.chao, zoomDeUm.x0, zoomDeUm.y0, 0, 0); }
    else if (gira(e, d)) { vista.giro -= dx * 0.0062; vista.inclinacao += dy * 0.005; mede(e.clientX, e.clientY); }
    else if (e.pointerType === "mouse") P.deslizar(dx, dy); else { prende(chao, e.clientX, e.clientY, dx, dy); mede(e.clientX, e.clientY); }
    P.depois();
  });
  /** Dois dedos: a primeira coisa que se nota (afastar, torcer ou subir juntos) escolhe o gesto, e ele vale até soltar. */
  function comDois(modo) {
    const a = par, b = dois(); if (!gesto) { const abre = Math.abs(b.d - a.d), torce = Math.abs(volta(b.g - a.g)) * Math.min(b.d, 160), sa = b.ya - a.ya, sb = b.yb - a.yb, juntos = Math.sign(sa) === Math.sign(sb) ? Math.min(Math.abs(sa), Math.abs(sb)) : 0; if (juntos > 12 && abre < juntos * 0.7 && torce < juntos * 0.8 && Math.abs(b.x - a.x) < juntos && modo !== "planta") gesto = "deita"; else if (abre > 12 || torce > 14 || Math.hypot(b.x - a.x, b.y - a.y) > 26) gesto = "pinca"; else return; par = b; chao = pisa(b.x, b.y); return; }
    if (gesto === "deita") vista.inclinacao += (b.y - a.y) * 0.0075;
    else { vista.distancia = limitar((vista.distancia * a.d) / b.d, 0.5, P.longe()); if (modo !== "planta") vista.giro += volta(b.g - a.g); if (!P.foco()) prende(chao, b.x, b.y, b.x - a.x, b.y - a.y); } par = b;
  }
  const volta = (g) => (g > Math.PI ? g - Math.PI * 2 : g < -Math.PI ? g + Math.PI * 2 : g);
  const soltar = (e, cancelou) => {
    const d = dedos.get(e.pointerId); if (!d) return; const so = dedos.size === 1, veio = zoomDeUm; dedos.delete(e.pointerId); semEspera(); if (preso) { preso = false; if (ouvir.fim) ouvir.fim(e, cancelou, andou); if (d.segurou) return; }
    if (!so) { par = dedos.size === 2 ? dois() : null; gesto = null; rapidez = []; const r = [...dedos.values()][0]; if (dedos.size === 1) { r.foi = true; chao = P.modo() === "pe" ? null : pisa(r.x, r.y); } return; }
    zoomDeUm = null; const toque = e.pointerType !== "mouse", foi = toque ? !!d.foi : andou > 7; if (cancelou || teveDois) return;
    if (foi) { const v = toque && !veio && P.modo() !== "pe" && !calmo() ? velocidade() : null; if (v) { solto = { v, gira: gira(e, d) }; P.depois(); } return; }
    const agora = e.timeStamp; /* a hora em que o dedo tocou, não a hora em que o aparelho conseguiu atender */ if (veio || (agora - ultimo.t < DUPLO && Math.hypot(e.clientX - ultimo.x, e.clientY - ultimo.y) < 24)) { ultimo.t = 0; if (ouvir.duplo) ouvir.duplo(e); return; } ultimo = { t: agora, x: e.clientX, y: e.clientY }; if (ouvir.clique) ouvir.clique(e);
  };
  tela.addEventListener("pointerup", (e) => soltar(e, false)); tela.addEventListener("pointercancel", (e) => soltar(e, true)); tela.addEventListener("contextmenu", (e) => e.preventDefault());
  // o navegador não pode roubar o gesto (rolar a página, voltar, dar zoom na tela)
  tela.addEventListener("touchmove", (e) => { if (e.cancelable) e.preventDefault(); }, { passive: false }); tela.addEventListener("gesturestart", (e) => e.preventDefault());
  /** Depois de soltar, a vista desliza e para sozinha. Devolve true enquanto anda. */
  function passo(dt) { if (!solto) return false; const { v } = solto, ms = Math.min(dt, 0.05) * 1000, dx = v[0] * ms, dy = v[1] * ms; if (solto.gira) { vista.giro -= dx * 0.0062; vista.inclinacao += dy * 0.005; } else P.deslizar(dx, dy); const k = Math.exp(-ms / 170); v[0] *= k; v[1] *= k; if (Math.hypot(...v) < 0.02) solto = null; return true; }
  return D;
}
