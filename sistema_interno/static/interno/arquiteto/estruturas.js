/* ======================================================================
   DE UMA ÁREA DO PROJETO PARA AS PEÇAS DELA: junta o jeito da casa
   (casa.js) e o projetista do "Montar em 3D" (montar3d-gerador.js) atrás
   de uma função só. A mesma semente dá sempre o mesmo brinquedo: é o que
   deixa o projeto aprovado refazer as peças iguais na fábrica.
   ====================================================================== */
import { gerar, paletaDaCor } from "../montar3d-gerador.js";
import { DA_CASA, TEMAS, coresDaCasa, paletaDoTema } from "./casa.js";
import { modeloDaEstrutura, CRITERIOS } from "./execucao.js";
import { nomeDe } from "./motor.js";
import { vestida } from "./peles.js";

const guardadas = new Map();
/** As peças da área `o`: { pecas, modulos, regras, altura, titulo }, com o meio em (0, 0) e a frente em +z. */
export function pecasDaArea(o, espaco, tema) {
  const pe = Number(espaco.pe_direito) || 4, t = TEMAS[o.tema || tema] ? o.tema || tema : "selva", cor = o.cor || TEMAS[t].cor;
  const k = JSON.stringify([o.area, o.w, o.d, o.semente, o.porte, o.sem, pe, t, cor, o.estilo, o.esporte, o.tela, o.piso, o.piso2, o.lojas, o.texto, o.lado, o.blocos, o.nx, o.nz, o.alto, o.andar, o.base, o.pele]);
  if (guardadas.has(k)) return guardadas.get(k);
  let e;
  if (DA_CASA[o.area]) e = DA_CASA[o.area](o.w, o.d, pe - 0.02, o.semente || 1, { cores: coresDaCasa(t, o.cor, paletaDaCor), sem: o.sem, esporte: o.esporte, tela: o.tela, piso: o.piso, piso2: o.piso2, lojas: o.lojas, texto: o.texto, lado: o.lado, blocos: o.blocos, nx: o.nx, nz: o.nz, alto: o.alto, andar: o.andar, base: o.base });
  else {
    e = gerar(o.area, { largura: o.w, profundidade: o.d, altura: pe }, cor, o.semente || 1, { estilo: o.estilo || TEMAS[t].estilo || "colorido", porte: o.porte, sem: o.sem, paleta: !o.cor || o.cor === TEMAS[t].cor ? paletaDoTema(t) : null });
    e = { ...e, modulos: e.modulos || [], altura: Math.max(0.3, ...e.pecas.map((p) => (p.p[1] || 0) + (p.d.altura || 0))) };
  }
  if (o.pele) e = vestida(e, o, { pe, cores: coresDaCasa(t, o.cor, paletaDaCor), semente: o.semente || 1 }); // a fachada escultural, por fora
  if (guardadas.size > 80) guardadas.delete(guardadas.keys().next().value);
  guardadas.set(k, e);
  return e;
}
/** Guarda em cada bloco do mundo a cor que ele tem agora: tirar ou pôr um bloco não muda a cor dos outros. */
export function fixarTons(o, espaco, tema) {
  if (o.area !== "mundo" || !(o.blocos || []).some((b) => !Number.isInteger(b.tom))) return;
  const e = pecasDaArea(o, espaco, tema), chave = (b) => [b.t, b.x, b.z].join(); const tons = new Map((e.blocos || []).map((b, i) => [chave(b), (e.tons || [])[i]]));
  for (const b of o.blocos) if (!Number.isInteger(b.tom) && Number.isInteger(tons.get(chave(b)))) b.tom = tons.get(chave(b));
}
/** As peças soltas de um grupo viram uma estrutura também (o que foi explodido e mexido à mão). */
function pecasDoGrupo(lista) {
  const xs = lista.map((o) => o.x), zs = lista.map((o) => o.z), cx = (Math.min(...xs) + Math.max(...xs)) / 2, cz = (Math.min(...zs) + Math.max(...zs)) / 2;
  return { cx, cz, est: { pecas: lista.map((o) => ({ ...o.peca, p: [o.x - cx, o.y || 0, o.z - cz], r: o.r || 0, cor: o.cor || o.peca.cor })), modulos: [], regras: [], titulo: lista[0].nomeGrupo || "Conjunto de peças" } };
}
/** Todas as estruturas do projeto, com o modelo de fábrica: [{ codigo, nome, objeto: {x, z, r, w, d}, est, modelo }]. */
export function estruturasDo(doc, catalogo) {
  const c = { ...CRITERIOS, ...(doc.criterios || {}) }, saida = [], grupos = new Map();
  for (const o of doc.objetos) {
    if (o.tipo === "area") { const est = pecasDaArea(o, doc.espaco, doc.tema); saida.push({ ids: [o.id], nome: nomeDe(o, catalogo), objeto: o, est }); } else if (o.tipo === "peca" && o.grupo) { if (!grupos.has(o.grupo)) grupos.set(o.grupo, []); grupos.get(o.grupo).push(o); }
  }
  for (const l of grupos.values()) { const g = pecasDoGrupo(l); saida.push({ ids: l.map((o) => o.id), nome: g.est.titulo, objeto: { x: g.cx, z: g.cz, r: 0 }, est: g.est }); }
  return saida.map((e, i) => ({ codigo: "E" + (i + 1), ...e, modelo: modeloDaEstrutura(e.est, c) }));
}
