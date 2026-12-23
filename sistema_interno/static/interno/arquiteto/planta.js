/* ======================================================================
   A PLANTA EM MINIATURA (SVG): a sala e as coisas vistas de cima. Usada nas
   ideias do gerador, na lista de projetos e no cartaz.
   ====================================================================== */
import { prepararSala, corpoDe, cantos, nomeDe, metros } from "./motor.js";
import { TEMAS } from "./casa.js";
import { BLOCOS } from "./blocos.js";

const NS = "http://www.w3.org/2000/svg";
const s = (tag, at, texto) => { const e = document.createElementNS(NS, tag); for (const [k, v] of Object.entries(at)) e.setAttribute(k, v); if (texto) e.textContent = texto; return e; };
/** Vistas de cima, estas são redondas. */
const REDONDOS = new Set(["nave", "capsula", "cupula", "vulcao", "carrossel", "tambor", "chafariz", "bolao", "sombra", "petala", "doce", "casulos", "teia", "redonda", "toboga"]);
/** Os blocos de dentro da área: é o que faz a planta parecer o brinquedo, e não uma caixa. */
function blocosDe(o) {
  const a = ((o.r || 0) * Math.PI) / 180, c = Math.cos(a), k = Math.sin(a), mx = o.w / o.nx, mz = o.d / o.nz, onde = (x, z) => [o.x + x * c + z * k, o.z - x * k + z * c].map((v) => v.toFixed(3));
  return o.blocos.filter((b) => BLOCOS[b.t] && b.t !== "vao").map((b) => {
    const w = b.w * mx, d = b.d * mz, x = -o.w / 2 + b.x * mx, z = -o.d / 2 + b.z * mz, fill = `fill:${/^#/.test(b.cor || "") ? b.cor : BLOCOS[b.t].cor}`; if (REDONDOS.has(b.t)) { const [cx, cy] = onde(x + w / 2, z + d / 2), g = Math.min(w, d) * 0.46; return s("circle", { cx, cy, r: g.toFixed(3), class: "aq-planta-bloco", style: fill }); }
    const f = 0.06; return s("polygon", { points: [[x + f, z + f], [x + w - f, z + f], [x + w - f, z + d - f], [x + f, z + d - f]].map(([p, q]) => onde(p, q).join(",")).join(" "), class: "aq-planta-bloco", style: fill });
  });
}
/** `op.cotas`: as medidas da sala; `op.nomes`: o nome dentro das áreas; `op.letra`: quantas vezes maior é a letra (a planta que o cliente lê). */
export function plantaSvg(doc, catalogo, { cotas = true, nomes = true, letra = 1 } = {}) {
  const sala = prepararSala(doc.espaco), tema = TEMAS[doc.tema] || TEMAS.selva, L = sala.x1 - sala.x0, C = sala.z1 - sala.z0, m = cotas ? Math.max(L, C) * 0.09 : 0.15, f = Math.max(L, C) / 30, n = (v) => v.toFixed(3), pts = (l) => l.map((p) => p.map(n).join(",")).join(" ");
  const g = s("svg", { viewBox: [sala.x0 - m, sala.z0 - m, L + 2 * m, C + 2 * m].map(n).join(" "), class: "aq-planta", role: "img", "aria-label": `Planta de ${metros(L)} por ${metros(C)} metros` });
  g.append(s("polygon", { points: pts(sala.contorno), class: "aq-planta-piso" }));
  for (const [i, o] of doc.objetos.entries()) {
    if (o.tipo === "peca" && o.h < 0.1) continue; const cor = o.tipo === "area" ? o.cor || tema.casa.pisos[i % 3] : null;
    g.append(s("polygon", { points: pts(cantos(corpoDe(o))), class: "aq-planta-" + (o.tipo === "criado" ? "item" : o.tipo), ...(cor ? { style: `fill:${cor}` } : {}) })); if (o.blocos && o.blocos.length && o.nx && o.nz) g.append(...blocosDe(o));
    if (o.tipo === "item") { const a = ((o.r || 0) * Math.PI) / 180, k = o.d / 2; g.append(s("circle", { cx: n(o.x + Math.sin(a) * k * 0.72), cy: n(o.z + Math.cos(a) * k * 0.72), r: n(f * 0.12), class: "aq-planta-frente" })); }
  }
  if (nomes) for (const o of doc.objetos) {
    if (o.tipo === "area" && Math.min(o.w, o.d) > f * 2) { const deitado = Math.abs(Math.sin(((o.r || 0) * Math.PI) / 180)) > 0.7 && o.w > o.d * 1.4; g.append(s("text", { x: n(o.x), y: n(o.z), "font-size": n(letra > 1 ? Math.min(f * letra, o.w / (0.62 * nomeDe(o, catalogo).length)) : Math.min(f, o.w / 9)), class: "aq-planta-nome", ...(deitado ? { transform: `rotate(-90 ${n(o.x)} ${n(o.z)})` } : {}) }, nomeDe(o, catalogo))); }
  }
  for (const [a, b] of sala.muros) g.append(s("line", { x1: n(a[0]), y1: n(a[1]), x2: n(b[0]), y2: n(b[1]), class: "aq-planta-parede", "stroke-width": n(f * 0.28) }));
  for (const { q } of sala.obstaculos) g.append(s("polygon", { points: pts(cantos(q)), class: "aq-planta-pilar" }));
  for (const p of sala.portas) g.append(s("line", { x1: n(p.de[0]), y1: n(p.de[1]), x2: n(p.ate[0]), y2: n(p.ate[1]), class: "aq-planta-porta", "stroke-width": n(f * 0.28) }));
  const longe = m * (letra > 1 ? 0.54 : 0.3); // a letra maior fica mais longe da parede
  if (cotas) { g.append(s("text", { x: n((sala.x0 + sala.x1) / 2), y: n(sala.z0 - longe), "font-size": n(f * 1.05 * letra), class: "aq-planta-cota" }, metros(L) + " m")); g.append(s("text", { x: n(sala.x0 - longe), y: n((sala.z0 + sala.z1) / 2), "font-size": n(f * 1.05 * letra), class: "aq-planta-cota", transform: `rotate(-90 ${n(sala.x0 - longe)} ${n((sala.z0 + sala.z1) / 2)})` }, metros(C) + " m")); }
  return g;
}
