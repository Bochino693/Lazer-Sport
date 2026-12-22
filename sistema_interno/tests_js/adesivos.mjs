/* 500 colocações e movimentos sorteados de adesivos, em paredes com porta: nenhum pode ficar em cima de outro, da
   porta ou fora da parede sem estar liberado (`livre`). Depois a sala encolhe e a revisão tem de deixar tudo certo.
   Roda pelo tests_arquiteto.py (que passa a pasta do desenho); sai com erro se algum falhar. */
import { pathToFileURL } from "node:url";
const pasta = pathToFileURL(process.argv[2].replace(/\/?$/, "/")).href, [M, L, A] = await Promise.all(["motor.js", "adesivos-lugar.js", "adesivos.js"].map((f) => import(pasta + f)));
let s = 12345; const r = () => ((s = (s * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff), artes = Object.keys(A.ADESIVOS).filter((k) => !A.ADESIVOS[k].chao), conta = { feitos: 0, fora: 0, sobre: 0, livres: 0, semLugar: 0, postos: 0, revistos: 0 };
/** Todos os adesivos do alvo, conferidos um por um. */
function conferir(doc, alvo) { const sup = L.superficieDe(doc, alvo); for (const a of L.listaDe(doc, alvo)) { const c = L.contornoDe(a, sup), f = 0.001; if (sup.onde === "piso" ? !sup.dentro(a.x, L.altoDe(a, sup)) : c.x0 < sup.x0 - f || c.x1 > sup.x1 + f || c.y0 < -f || c.y1 > sup.A + f) { conta.fora++; console.error("fora", a); } if (a.livre) { conta.livres++; continue; } conta.postos++; const b = L.batidas(a, sup); if (b.length) { conta.sobre++; console.error("bate", a, b[0]); } } }
for (let n = 0; n < 25; n++) {
  const espaco = M.salaRetangular(5 + r() * 9, 4 + r() * 7, 2.6 + r() * 2.4), i = n % 4, face = n % 5 === 4, piso = n % 5 === 3; espaco.portas = [{ aresta: i, t: 1.4 + r() * 1.4, largura: 1.2 + r(), tipo: "entrada" }]; const doc = { espaco, tema: "selva", objetos: [{ id: "o1", tipo: "criado", receita: "c1", x: 0, z: 0, w: 2.4, d: 1.6, h: 2, r: 30 }] }, alvo = face ? { objeto: "o1", face: ["frente", "esq", "topo"][n % 3] } : piso ? { piso: true } : { parede: i };
  for (let k = 0; k < 20; k++) {
    conta.feitos++; const lista = L.listaDe(doc, alvo), sup = L.superficieDe(doc, alvo), xs = () => sup.x0 + r() * (sup.x1 - sup.x0), vs = () => { const v = sup.y0 + r() * (sup.y1 - sup.y0); return piso ? { z: -v } : { y: v }; };
    if (lista.length < 4 || r() < 0.4) { const d = r() < 0.15 ? { arte: "texto", texto: "Vem brincar", letra: "arco" } : { arte: artes[Math.floor(r() * artes.length)] }; if (!L.porAdesivo(doc, alvo, { ...d, giro: r() < 0.5 ? 0 : Math.round(r() * 360 - 180), ...(r() < 0.5 ? { x: xs(), ...vs(), w: 0.2 + r() * 1.6 } : {}), ...(r() < 0.06 ? { livre: true } : {}) })) conta.semLugar++; } else { const j = Math.floor(r() * lista.length), q = { ...lista[j] }, t = r(); if (t < 0.5) Object.assign(q, { x: xs() * 1.3 - 0.4 }, vs()); else if (t < 0.75) q.w = 0.1 + r() * 3; else q.giro = Math.round(r() * 360 - 180); const f = L.ajustar(q, sup, { raio: 9 }); if (f) lista[lista.findIndex((a) => a.id === f.id)] = f; else conta.semLugar++; }
    conferir(doc, alvo);
  }
  // a sala diminui e a porta anda: a revisão reacomoda, avisa e não deixa nada errado
  const w = Math.max(3.4, Math.abs(espaco.contorno[1][0] - espaco.contorno[0][0]) * 0.8), novo = M.salaRetangular(w, 3.6, 2.5); novo.portas = [{ ...espaco.portas[0], t: 2 }]; doc.espaco = novo; doc.objetos[0].w = 1.5; const antes = L.todosOs(doc).length, l = L.revisarAdesivos(doc); conta.revistos += l.length; if (antes && l.length && !L.recadoDaRevisao(l)) throw new Error("a revisão mudou e não disse"); novo.contorno.forEach((_, q) => conferir(doc, { parede: q })); if (piso || face) conferir(doc, alvo); if (L.revisarAdesivos(doc).length) { conta.sobre++; console.error("a segunda revisão ainda mexeu"); }
}
console.log(JSON.stringify(conta)); if (conta.fora || conta.sobre || conta.feitos !== 500 || conta.postos < 1000) process.exit(1);
