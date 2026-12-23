/* ======================================================================
   MAIS UM CANTO, MENOS UM CANTO. As contas da sala que ganha ou perde uma
   parede, sem tela.

   O papel, a cor e os adesivos ficam guardados pelo NÚMERO da parede, e o
   papel do tema também vai pelo número. Mexer nos cantos sem cuidar disso
   fazia a decoração pular para a vizinha, sumir ou aparecer duas vezes.
   Aqui cada parede leva a decoração dela: a que se divide reparte os
   adesivos pelos dois pedaços, e a que se junta recebe os da outra.
   ====================================================================== */
import { prepararSala } from "./motor.js";
import { ambienteDo } from "./cena.js";
import { daParede, naParede } from "./adesivos-lugar.js";

const a3 = (v) => Math.round(v * 1000) / 1000, copiar = (o) => JSON.parse(JSON.stringify(o));
/** O que cada parede mostra agora, com o papel e a cor do tema por extenso. */
function vestidas(doc) { const a = ambienteDo(doc); return doc.espaco.contorno.map((_, i) => ({ ...copiar(a.paredes[i] || {}), mural: a.muralDa(i), cor: a.corDaParede(i) })); }
/** Põe as paredes de volta no projeto. O que é igual ao do tema não fica escrito: trocando o tema, elas acompanham. */
function vestir(doc, paredes) {
  const am = (doc.ambiente = doc.ambiente || {}), l = (am.paredes = paredes.map(({ mural: _m, cor: _c, adesivos, ...resto }) => ({ ...resto, ...(adesivos && adesivos.length ? { adesivos } : {}) })));
  paredes.forEach((p, i) => { if (ambienteDo(doc).muralDa(i) !== p.mural) l[i].mural = p.mural; }); paredes.forEach((p, i) => { if (ambienteDo(doc).corDaParede(i) !== p.cor) l[i].cor = p.cor; });
}
/** Os adesivos `colados` na parede velha `l`, repartidos pelas novas `lados`: cada um na que ficou mais perto dele, no mesmo ponto da sala. */
function repartir(colados, l, lados) {
  const r = lados.map(() => []); for (const a of colados || []) { const p = daParede(l, a.x), onde = lados.map((n) => { const { x, d } = naParede(n, ...p); return { x, longe: Math.abs(d) + Math.max(0, -x, x - n.L) }; }); let i = 0; onde.forEach((o, k) => { if (o.longe < onde[i].longe - 1e-6) i = k; }); r[i].push({ ...a, x: a3(Math.min(lados[i].L, Math.max(0, onde[i].x))) }); } return r;
}
/** Divide a parede maior no meio, com o canto novo meio metro para fora. */
export function maisCanto(doc) {
  const e = doc.espaco, l = [...prepararSala(e).lados].sort((a, b) => b.L - a.L)[0], i = l.i, paredes = vestidas(doc), meio = l.L / 2;
  e.contorno.splice(i + 1, 0, [a3((l.a[0] + l.b[0]) / 2 - l.n[0] * 0.5), a3((l.a[1] + l.b[1]) / 2 - l.n[1] * 0.5)]); e.arestas.splice(i + 1, 0, e.arestas[i] || "parede");
  for (const p of e.portas) { if (p.aresta > i) p.aresta++; else if (p.aresta === i && p.t > meio) { p.aresta++; p.t = a3(p.t - meio); } }
  const novos = prepararSala(e).lados, r = repartir(paredes[i].adesivos, l, [novos[i], novos[i + 1]]); paredes.splice(i, 1, { ...copiar(paredes[i]), adesivos: r[0] }, { ...copiar(paredes[i]), adesivos: r[1] }); vestir(doc, paredes);
}
/** Tira o canto que menos muda a sala: as duas paredes dele viram uma só, com o papel da primeira e os adesivos das duas. Falso = a sala já tem só três. */
export function menosCanto(doc) {
  const e = doc.espaco, n = e.contorno.length; if (n < 4) return false; let m = 0, k = 1e9; for (let i = 0; i < n; i++) { const a = e.contorno[(i + n - 1) % n], b = e.contorno[i], c = e.contorno[(i + 1) % n], ar = Math.abs((b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1])); if (ar < k) { k = ar; m = i; } }
  const { lados } = prepararSala(e), vem = (m + n - 1) % n, paredes = vestidas(doc);
  e.contorno.splice(m, 1); e.arestas.splice(m, 1); e.portas = e.portas.filter((p) => p.aresta !== m).map((p) => ({ ...p, aresta: p.aresta > m ? p.aresta - 1 : p.aresta }));
  const uma = [prepararSala(e).lados[m ? m - 1 : n - 2]]; paredes[vem].adesivos = [...repartir(paredes[vem].adesivos, lados[vem], uma)[0], ...repartir(paredes[m].adesivos, lados[m], uma)[0]]; paredes.splice(m, 1); vestir(doc, paredes); return true;
}
