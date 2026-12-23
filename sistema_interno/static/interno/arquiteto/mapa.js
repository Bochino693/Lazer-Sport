/* ======================================================================
   O MAPA: para chegar na área que se quer com um toque só.

   O MAPINHA fica num canto, com as cores da sala e o pedaço que a tela está
   mostrando. Tocar nele leva a vista; arrastar o dedo passeia por ela; andando
   por dentro, leva a pessoa até lá.
   O IR PARA abre grande: a planta e a lista do que existe, por grupo.
   O editor, a página do cliente e a da produção usam este mesmo arquivo.
   ====================================================================== */
import { itemDe, nomeDe, prepararSala } from "./motor.js";
import { medidaDe } from "./medidas.js";
import { sequencia } from "./passeio.js";
import { plantaSvg } from "./planta.js";
import { el, icone, botao, janela } from "./ui.js";

const NS = "http://www.w3.org/2000/svg", novo = (tag, at) => { const e = document.createElementNS(NS, tag); for (const [k, v] of Object.entries(at)) e.setAttribute(k, v); return e; };
/** O ponto da sala debaixo do dedo, numa planta em SVG. */
export function pontoDaPlanta(desenho, e) { const m = desenho.getScreenCTM(); if (!m) return null; const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(m.inverse()); return [p.x, p.y]; }
/** A coisa mais perto do ponto: em cima dela, ou a até `folga` metros. */
export function coisaNoPonto(doc, [x, z], folga = 0.4) {
  let m = null; for (const o of doc.objetos) { const a = ((o.r || 0) * Math.PI) / 180, c = Math.cos(a), s = Math.sin(a), dx = x - o.x, dz = z - o.z, lx = Math.abs(dx * c - dz * s) - o.w / 2, lz = Math.abs(dx * s + dz * c) - o.d / 2, fora = Math.hypot(Math.max(0, lx), Math.max(0, lz)), nota = fora > 0 ? 1e6 + fora : o.w * o.d; if (fora <= folga && (!m || nota < m.nota)) m = { nota, o }; } return m && m.o;
}
/** O contorno do chão que a tela mostra agora, recortado perto da sala: [[x, z], ...] ou null (olhando para o horizonte). */
function pedacoVisto(palco, tela) {
  const r = tela.getBoundingClientRect(), l = palco.folga(), p = []; for (const [x, y] of [[l.esq, l.topo], [r.width - l.dir, l.topo], [r.width - l.dir, r.height - l.baixo], [l.esq, r.height - l.baixo]]) { const q = palco.noChao({ clientX: r.left + x, clientY: r.top + y }, 0); if (!q) return null; p.push([...q]); } const s = palco.salaVista; if (!s) return p; const teto = 60; return p.map(([x, z]) => [Math.max(s.x0 - teto, Math.min(s.x1 + teto, x)), Math.max(s.z0 - teto, Math.min(s.z1 + teto, z))]);
}

const GRUPOS = [["area", "Brinquedos e áreas", (o) => o.tipo === "area" || o.tipo === "peca" || o.tipo === "criado"], ["item", "Máquinas", (o) => o.tipo === "item"], ["apoio", "Lojas e móveis", () => true]];

/**
 * `criarMapa({ raiz, palco, doc(), catalogo, focar(id), tudo(), planta(), andar(x, z) })` -> { caixa, abrir, atualizar, mostrar(sim), get visivel }.
 */
export function criarMapa({ raiz, palco, doc, catalogo, focar, tudo, planta = null, andar = null }) {
  const caixa = el("div", { class: "aq-mapa", role: "button", tabindex: "0", title: "Toque no lugar que quer ver", "aria-label": "Mapa da sala: abre a lista do que existe" }), tela = palco.renderer.domElement; raiz.append(caixa);
  let svg = null, dentro = null, olho = null, quarto = 0, medida = [0, 0, 1, 1], antes = "", quer = true, preso = null, moveu = false, relogio = 0;
  function desenhar() {
    caixa.hidden = !quer || !doc().objetos.length; // sala vazia: não há para onde ir
    svg = plantaSvg(doc(), catalogo, { cotas: false, nomes: false }); svg.removeAttribute("role"); svg.setAttribute("aria-hidden", "true"); olho = novo("g", { class: "aq-mapa-olho" }); dentro = novo("g", {}); dentro.append(...svg.childNodes, olho); svg.append(dentro); medida = svg.getAttribute("viewBox").split(" ").map(Number); caixa.replaceChildren(svg); virar(); antes = "";
  }
  /** O mapinha fica virado como a tela: o que está em cima dela está em cima dele (de 90 em 90 graus). */
  function virar() { const [x, z, w, h] = medida, cx = x + w / 2, cz = z + h / 2, deitado = quarto % 2 !== 0, W = deitado ? h : w, H = deitado ? w : h; dentro.setAttribute("transform", `rotate(${quarto * 90} ${cx} ${cz})`); svg.setAttribute("viewBox", [cx - W / 2, cz - H / 2, W, H].map((n) => n.toFixed(3)).join(" ")); caixa.style.setProperty("--prop", (W / H).toFixed(3)); }
  function acertarVolta(giro) { const q = (giro / Math.PI) * 2; let d = q - quarto; d -= Math.round(d / 4) * 4; if (Math.abs(d) < 0.62) return; quarto = ((Math.round(q) % 4) + 4) % 4; virar(); }
  /** Só onde a tela está olhando: barato, roda junto com o 3D. */
  function olhar() {
    if (!svg || caixa.hidden) return; const v = palco.vista, pe = palco.pe, modo = palco.modo, k = modo === "pe" ? [pe.x, pe.z, pe.giro].map((n) => n.toFixed(2)).join() : [v.alvo.x, v.alvo.z, v.giro, v.inclinacao, v.distancia, modo].map((n) => (n.toFixed ? n.toFixed(2) : n)).join(); if (k === antes) return; antes = k; olho.textContent = ""; acertarVolta(modo === "planta" ? 0 : modo === "pe" ? pe.giro + Math.PI : v.giro);
    if (modo === "pe") { const L = Math.max(medida[2], medida[3]), R = L * 0.26, a = pe.giro, q = (d) => [pe.x + Math.sin(a + d) * R, pe.z + Math.cos(a + d) * R].map((n) => n.toFixed(2)).join(" "); olho.append(novo("path", { d: `M${pe.x.toFixed(2)} ${pe.z.toFixed(2)} L${q(-0.5)} A${R} ${R} 0 0 0 ${q(0.5)} Z`, class: "aq-mapa-vista" }), novo("circle", { cx: pe.x.toFixed(2), cy: pe.z.toFixed(2), r: (L * 0.035).toFixed(2), class: "aq-mapa-eu" })); return; }
    const p = pedacoVisto(palco, tela); if (p) olho.append(novo("polygon", { points: p.map((q) => q.map((n) => n.toFixed(2)).join(",")).join(" "), class: "aq-mapa-vista" }));
  }
  const irAte = (x, z, ms) => { if (palco.modo === "pe") { if (andar) andar(x, z); return; } palco.voarPara(x, z, { ms }); };
  caixa.addEventListener("pointerdown", (e) => { e.preventDefault(); preso = e.pointerId; moveu = false; caixa.setPointerCapture(preso); caixa.dataset.x = e.clientX; caixa.dataset.y = e.clientY; });
  caixa.addEventListener("pointermove", (e) => { if (e.pointerId !== preso) return; if (!moveu && Math.hypot(e.clientX - caixa.dataset.x, e.clientY - caixa.dataset.y) < 6) return; moveu = true; const p = svg && pontoDaPlanta(dentro, e), agora = performance.now(); if (p && agora - relogio > 40) { relogio = agora; if (palco.modo === "pe") return; palco.levar(p[0], p[1]); } });
  caixa.addEventListener("pointerup", (e) => { if (e.pointerId !== preso) return; preso = null; const p = svg && pontoDaPlanta(dentro, e); if (p && (!moveu || palco.modo === "pe")) irAte(p[0], p[1], 520); }); caixa.addEventListener("pointercancel", () => { preso = null; });
  caixa.addEventListener("keydown", (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); abrir(); } });
  palco.aCadaQuadro.add(() => { olhar(); return false; }); palco.cobertos.add(() => (caixa.hidden || !caixa.offsetWidth ? null : caixa));

  /** Ir para: a planta grande e a lista. */
  function abrir() {
    const d = doc(), s = prepararSala(d.espaco), j = janela(raiz, { titulo: "Ir para", sub: "Toque na planta ou escolha na lista.", classe: "aq-janela--larga aq-janela--irpara" }), ordem = sequencia(d, catalogo), vistos = new Set(), lista = el("div", { class: "aq-irpara-lista" }), g = plantaSvg(d, catalogo, { cotas: true, nomes: true }), vai = (f) => { j.fechar(); f(); };
    g.classList.add("aq-irpara-planta"); g.addEventListener("click", (e) => { const p = pontoDaPlanta(g, e); if (!p) return; const o = coisaNoPonto(d, p, 0.35); vai(() => (o ? focar(o.id) : irAte(Math.max(s.x0, Math.min(s.x1, p[0])), Math.max(s.z0, Math.min(s.z1, p[1])), 620))); });
    for (const [, nome, serve] of GRUPOS) {
      const l = ordem.filter((id) => !vistos.has(id)).map((id) => d.objetos.find((o) => o.id === id)).filter((o) => o && serve(o)); if (!l.length) continue; for (const o of l) vistos.add(o.id);
      lista.append(el("h4", { text: nome }), el("div", { class: "aq-irpara-grupo" }, l.map((o) => { const it = o.tipo === "item" ? itemDe(o.ref, catalogo) : null; return el("button", { type: "button", dados: { id: o.id }, on: { click: () => vai(() => focar(o.id)) } }, it && it.capa ? el("img", { src: it.capa, alt: "", loading: "lazy" }) : el("span", { class: "aq-figura" }, icone(o.tipo === "area" ? "bi-stars" : o.tipo === "apoio" ? "bi-shop" : "bi-box-seam")), el("span", {}, el("b", { text: o.tipo === "peca" && o.grupo ? o.nomeGrupo || "Conjunto de peças" : nomeDe(o, catalogo) }), el("small", { text: medidaDe(o) }))); })));
    }
    if (!vistos.size) lista.append(el("p", { class: "aq-vazio" }, icone("bi-box-seam"), el("span", { text: "Ainda não há nada nesta sala." })));
    j.corpo.append(el("div", { class: "aq-irpara" }, el("div", { class: "aq-irpara-mapa" }, g, el("div", { class: "aq-linha" }, botao({ icone: "bi-arrows-fullscreen", texto: "A sala toda", aoClicar: () => vai(tudo) }), planta ? botao({ icone: "bi-grid-1x2", texto: "Ver de cima", aoClicar: () => vai(planta) }) : null)), lista)); return j;
  }
  return { caixa, abrir, atualizar: desenhar, mostrar(sim) { quer = sim; caixa.hidden = !sim || !doc().objetos.length; antes = ""; palco.pedir(); }, get visivel() { return quer; } };
}
