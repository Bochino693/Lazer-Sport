/* ======================================================================
   O ESPAÇO FÍSICO: nada em cima de nada, nada fora do lugar, e o que cabe
   bem no que sobrou. Contas puras (rodam também na linha à parte).

   A regra do que bate é uma só, a da conferência (motor.batem, motor.impede):
   o que esta tela aceita é o que a conferência aprova. Vale para a mão, para
   o teclado, para a medida digitada e para a inteligência artificial.
   A pessoa pode liberar uma coisa para ficar em cima de outra (`o.livre`):
   ela cruza as vizinhas e o pilar, nunca a parede, a porta nem o teto.
   A frente da entrada de um brinquedo e a chegada do tobogã (acessos.js)
   contam como lugar ocupado em todas estas contas.

     acomodar(doc, cat, ids)     o deslocamento até o lugar livre mais perto
     acertar(doc, antes, cat)    depois de uma mudança: ajusta, volta ou tira
     acertarTudo(doc, cat)       refaz os lugares que a conferência reprovou
     vaos(doc, cat)              os vãos livres da sala, do maior para o menor
     sugerir(doc, cat, op)       o que cabe bem neles, já no lugar certo
   ====================================================================== */
import { APOIO, REGRAS, batem, cabeNaSala, conferir, corpoDe, corpos, dentroDoContorno, impede, itemDe, nomeDe, novaArea, novoApoio, novoItem, novoMundo, novoParque, novosBlocos, peDe, prepararSala, sobrepoe, testador, vaoEntre, zonaDe } from "./motor.js";
import { RELACOES, faixasDe } from "./acessos.js";
import { MODELOS_DE_BLOCOS, modulosEm, usarModelo, vaoDe } from "./blocos.js";
import { ELEMENTOS, blocoDoConjunto, comoElemento, desempacotar, lugarPelaMedida, medidaDoElemento, novoElemento, soltarBloco } from "./elementos.js";

const a3 = (v) => Math.round(v * 1000) / 1000, copiar = (o) => JSON.parse(JSON.stringify(o));
const desloca = (q, x, z) => ({ ...q, cx: q.cx + x, cz: q.cz + z, x0: q.x0 + x, x1: q.x1 + x, z0: q.z0 + z, z1: q.z1 + z });
const andar = (c, x, z) => ({ ...c, corpo: desloca(c.corpo, x, z), zona: desloca(c.zona, x, z), ...(c.partes ? { partes: c.partes.map((p) => ({ ...p, q: desloca(p.q, x, z) })) } : {}), ...(c.acessos ? { acessos: c.acessos.map((f) => ({ ...f, x: f.x + x, z: f.z + z, q: desloca(f.q, x, z) })) } : {}) });
const emCima = (a, b) => ["batida", "acesso"].includes(batem(a, b, true)); // um no outro, ou na entrada dele
const blocosComMedida = (v, area) => vaoDe(modulosEm(v, area), area);

/* ---------------------------------------------------------------- nada se sobrepõe */
const separar = (doc, catalogo, ids, sala) => { const s = new Set(ids); return [corpos(doc.objetos.filter((o) => s.has(o.id)), catalogo, sala.pe), corpos(doc.objetos.filter((o) => !s.has(o.id)), catalogo, sala.pe)]; };
/**
 * Com quem a liberação vale. A coisa liberada passa por todas; a que não é liberada só continua em cima de uma liberada
 * se já estava (`antes`): quem chega procura lugar livre, mesmo perto de uma liberada. Devolve a regra de `impede`.
 */
export function quemPode(doc, antes, catalogo) {
  const soltas = doc.objetos.filter((o) => o.livre); if (!soltas.length) return () => null; const pe = prepararSala(doc.espaco).pe, velhos = new Map(((antes || {}).objetos || []).map((o) => [o.id, o])), feitas = new Map();
  return (c) => {
    const v = velhos.get(c.o.id); if (v && c.o.livre) return null; if (!feitas.has(c.o.id)) { const l = v ? soltas.map((o) => velhos.get(o.id)).filter((o) => o && o !== v) : [], meu = l.length ? corpos([v], catalogo, pe)[0] : null; feitas.set(c.o.id, new Set(meu ? corpos(l, catalogo, pe).filter((b) => emCima(meu, b)).map((b) => b.o.id) : [])); }
    return feitas.get(c.o.id);
  };
}
/** O teto: { k: "teto", alto | pede } quando a coisa não cabe em pé onde está, ou null. */
export function noTeto(o, catalogo, sala) {
  if (o.tipo === "peca") return null; if (o.tipo === "area") { const a = (catalogo.areas || {})[o.area]; return a && sala.pe < peDe(a, o) ? { k: "teto", pede: peDe(a, o) } : null; }
  const alto = a3((o.y || 0) + (o.h || 0)); return alto + (o.tipo === "item" ? REGRAS.folgaTeto : 0) > sala.pe + 0.001 ? { k: "teto", alto } : null;
}
/** Só continua liberado o que está mesmo em cima de outro do mesmo lote (a cópia, o conjunto guardado). */
export function semLiberarAToa(l, catalogo, pe) { const q = corpos(l, catalogo, pe); for (const c of q) if (c.o.livre && !q.some((b) => b !== c && emCima(c, b))) delete c.o.livre; return l; }
/** O que impede as coisas `ids` (juntas) de ficarem onde estão: { k, com, o } ou null. */
export function conflito(doc, catalogo, ids, sala = prepararSala(doc.espaco), regra = () => null) {
  const [meus, outros] = separar(doc, catalogo, ids, sala); for (const c of meus) { const r = impede(c, outros, sala, regra(c)); if (r) return { ...r, o: c.o }; } return null;
}
/** Alguma delas está na faixa de uso da outra (dá para montar, mas aperta)? Devolve a vizinha ou null. */
export function aperto(doc, catalogo, ids, sala = prepararSala(doc.espaco)) { const [meus, outros] = separar(doc, catalogo, ids, sala); for (const c of meus) for (const b of outros) if (batem(c, b) === "uso") return b.o; return null; }

/**
 * O menor passo que tira as coisas `ids` (juntas, sem mudar uma em relação à outra) de cima das outras, da parede,
 * do pilar e da porta: { dx, dz, dist }, tudo zero se já está certo, null se não há lugar até `raio` metros.
 * Entre dois lugares quase iguais, fica com o que também respeita a faixa de uso.
 */
export function acomodar(doc, catalogo, ids, { raio = Infinity, sala = prepararSala(doc.espaco), regra = () => null } = {}) {
  const [meus, outros] = separar(doc, catalogo, ids, sala); if (!meus.length) return { dx: 0, dz: 0, dist: 0 };
  const livre = (x, z) => meus.every((c) => !impede(x || z ? andar(c, x, z) : c, outros, sala, regra(c))); if (livre(0, 0)) return { dx: 0, dz: 0, dist: 0 };
  const folgado = (x, z) => meus.every((c) => { const n = andar(c, x, z); return outros.every((b) => batem(n, b) !== "uso") && cabeNaSala(n.zona, sala); });
  const x0 = Math.min(...meus.map((c) => c.corpo.x0)), x1 = Math.max(...meus.map((c) => c.corpo.x1)), z0 = Math.min(...meus.map((c) => c.corpo.z0)), z1 = Math.max(...meus.map((c) => c.corpo.z1)), f = 0.02;
  const faixas = meus.flatMap((c) => c.acessos || []);
  // encostar em cada parede, vizinho, pilar e porta; e, entre uma coisa e outra, de 10 em 10 cm
  const linhas = (a, b, k0, k1, s0, s1) => {
    const v = [0, s0 + f - a, s1 - f - b, s0 + REGRAS.parede - a, s1 - REGRAS.parede - b]; for (const q of [...outros.flatMap((c) => (c.partes ? c.partes.map((p) => p.q) : [c.corpo, c.zona]).concat((c.acessos || []).map((f) => f.q))), ...sala.halls, ...sala.obstaculos.map((o) => o.q)]) v.push(q[k1] - a + 0.005, q[k0] - b - 0.005);
    for (const { q } of faixas) { v.push(s0 + f - q[k0], s1 - f - q[k1]); for (const c of outros) v.push(c.corpo[k1] - q[k0] + 0.005, c.corpo[k0] - q[k1] - 0.005); } // e a entrada da própria coisa, livre da parede e das vizinhas
    const passo = Math.max(0.1, (s1 - s0) / 160); for (let t = passo; t <= Math.min(raio, s1 - s0); t += passo) v.push(t, -t);
    return [...new Set(v.map(a3))].filter((t) => Math.abs(t) <= raio && a + t >= s0 - 0.2 && b + t <= s1 + 0.2);
  };
  const xs = linhas(x0, x1, "x0", "x1", sala.x0, sala.x1), zs = linhas(z0, z1, "z0", "z1", sala.z0, sala.z1), l = []; for (const x of xs) for (const z of zs) { const d = x * x + z * z; if (d <= raio * raio) l.push([d, x, z]); } l.sort((a, b) => a[0] - b[0]);
  let m = null; for (const [q, x, z] of l) { const d = Math.sqrt(q); if (m && d > m.dist + 0.6) break; if (!livre(x, z)) continue; const bom = folgado(x, z); if (!m || bom) m = { dx: x, dz: z, dist: d }; if (bom) break; }
  return m;
}

/** Os que ficam JUNTO da entrada ou da área (acessos.RELACOES) e são leves de mudar: quando um deles tapa a entrada, é ele que sai, para o lado dela. */
const daEntrada = (o) => !!o && o.tipo === "apoio" && !o.travado && ["entrada", "baby"].includes((RELACOES[o.apoio] || {}).junto);
/** O melhor lugar do apoio `o` ao lado da área `id`, virado para quem chega: { x, z, r, dist } ou null. */
export function aoLado(doc, catalogo, o, id) {
  const e = testador({ ...doc, objetos: doc.objetos.filter((q) => q.id !== o.id) }, catalogo)({ ...o }, { alvo: id }).objeto, area = doc.objetos.find((q) => q.id === id); if (!e || !area) return null;
  const regra = RELACOES[o.apoio], faixas = faixasDe(area, catalogo, prepararSala(doc.espaco).pe).filter((f) => f.tipo === "entrada"), perto = regra.junto === "entrada" ? Math.min(...faixas.map((f) => vaoEntre(corpoDe(e), f.q))) : vaoEntre(corpoDe(e), corpoDe(area));
  return perto <= regra.ate * 1.6 ? { x: e.x, z: e.z, r: e.r, dist: Math.hypot(e.x - o.x, e.z - o.z) } : null;
}

const forma = (o) => JSON.stringify([o.x, o.z, o.y || 0, o.r || 0, o.w, o.d, o.tipo === "area" ? 0 : o.h, o.area, o.nx, o.nz, o.alto, o.andar, !!o.livre, (o.blocos || []).map((b) => [b.t, b.x, b.z, b.w, b.d, b.n || 1])]);
/**
 * Depois de uma mudança: o que passou a bater vai para o lugar livre mais perto; sem lugar perto, volta como estava;
 * o que acabou de entrar e não cabe em canto nenhum sai. Mexe em `doc` e conta o que fez:
 * { ajustados: [{ ids, dist, por, pedido }], voltaram: [{ ids, por, pedido }], sairam: [{ nome, por, pedido }], presos: [ids], altos: [ids] }.
 * `pedido`: como a pessoa tinha posto, para o "Pôr aqui mesmo assim" (`liberar`: é ele que está pondo). `altos`: não cabem mais embaixo do teto.
 */
export function acertar(doc, antes, catalogo, { salaMudou = false, juntos = false, liberar = false } = {}) {
  const velhos = new Map(((antes || {}).objetos || []).map((o) => [o.id, o])), sala = prepararSala(doc.espaco), regra = liberar ? () => null : quemPode(doc, antes, catalogo), r = { ajustados: [], voltaram: [], sairam: [], presos: [], altos: [] };
  const mudou = doc.objetos.filter((o) => salaMudou || !velhos.has(o.id) || forma(o) !== forma(velhos.get(o.id))); if (!mudou.length) return r; const ids = new Set(mudou.map((o) => o.id));
  // o que anda junto: a escolha de várias, ou o conjunto que mudou inteiro
  const rel = (o, b) => [Math.hypot(o.x - b.x, o.z - b.z), ((((o.r || 0) - (b.r || 0)) % 360) + 360) % 360], um = mudou[0], inteira = juntos && mudou.every((o) => { const v = velhos.get(o.id), v0 = velhos.get(um.id); if (!v || !v0) return !v === !v0; const [d, g] = rel(o, um), [e, h] = rel(v, v0); return Math.abs(d - e) < 0.01 && Math.abs(g - h) < 0.5 && o.w === v.w && o.d === v.d; }); // alinhar e espaçar mudam uma em relação à outra: aí cada uma responde por si
  const levas = new Map(); for (const o of mudou) { const k = juntos && inteira ? "todos" : o.grupo && doc.objetos.every((q) => q.grupo !== o.grupo || ids.has(q.id)) ? "g" + o.grupo : o.id; if (!levas.has(k)) levas.set(k, []); levas.get(k).push(o); }
  const area = (l) => l.reduce((s, o) => s + o.w * o.d, 0);
  for (const l of [...levas.values()].sort((a, b) => area(b) - area(a))) {
    const seus = l.map((o) => o.id), pedido = l.map(copiar), novo = l.every((o) => !velhos.has(o.id)), preso = l.some((o) => o.travado), alto = (q) => q.map((o) => noTeto(o, catalogo, sala)).find(Boolean) || null;
    const sai = (por) => { doc.objetos = doc.objetos.filter((o) => !seus.includes(o.id)); r.sairam.push({ nome: l[0].nomeGrupo || nomeDe(l[0], catalogo), por, pedido }); }, troca = (q) => l.forEach((o, i) => { for (const k of Object.keys(o)) delete o[k]; Object.assign(o, copiar(q[i])); });
    // o teto: o que está no alto desce o que falta; o que não cabe em pé não entra, ou volta à medida de antes
    let teto = alto(l); if (teto && !preso) {
      const desce = Math.max(...l.map((o) => (noTeto(o, catalogo, sala) && o.tipo !== "area" ? (o.y || 0) + o.h + (o.tipo === "item" ? REGRAS.folgaTeto : 0) - sala.pe : 0))); if (desce > 0 && l.every((o) => (o.y || 0) >= desce - 1e-6)) { for (const o of l) o.y = a3(Math.max(0, o.y - desce)); if (!alto(l)) { r.ajustados.push({ ids: seus, dist: 0, por: teto }); teto = null; } }
      if (teto && novo && !salaMudou) { sai(teto); continue; } if (teto && !salaMudou && l.every((o) => velhos.has(o.id)) && !alto(seus.map((i) => velhos.get(i)))) { troca(seus.map((i) => velhos.get(i))); r.voltaram.push({ ids: seus, por: teto }); continue; } if (teto && salaMudou) r.altos.push(...seus);
    }
    const por = conflito(doc, catalogo, seus, sala, regra); if (!por) continue; if (preso) { r.presos.push(...seus); continue; }
    // o guarda-sapatos na frente da entrada não anda só um palmo para a frente: vai para o lado dela. Vale para quem o pôs ali e para quem trouxe a área até ele
    if (por.acesso && l.length === 1) { const leve = daEntrada(l[0]) ? l[0] : doc.objetos.find((o) => o.id === por.com.id && daEntrada(o)), area = leve === l[0] ? por.com.id : l[0].id, q = leve ? aoLado(doc, catalogo, leve, area) : null; if (q) { const era = copiar(leve); Object.assign(leve, { x: q.x, z: q.z, r: q.r }); const resta = conflito(doc, catalogo, seus, sala, regra); if (!resta) { r.ajustados.push({ ids: [leve.id], dist: q.dist, por, pedido: [era] }); continue; } Object.assign(leve, { x: era.x, z: era.z, r: era.r }); } }
    const p = acomodar(doc, catalogo, seus, { raio: salaMudou || novo ? Infinity : 3, sala, regra }); if (p) { for (const o of l) { o.x = a3(o.x + p.dx); o.z = a3(o.z + p.dz); } r.ajustados.push({ ids: seus, dist: p.dist, por, pedido }); continue; }
    if (novo && !salaMudou) { sai(por); continue; }
    if (!salaMudou && l.every((o) => velhos.has(o.id))) { const agora = l.map(copiar); troca(seus.map((i) => velhos.get(i))); if (!conflito(doc, catalogo, seus, sala, regra)) { r.voltaram.push({ ids: seus, por, pedido }); continue; } troca(agora); }
    r.presos.push(...seus);
  }
  return r;
}
/** Onde o bloco `b` ficaria fora do brinquedo `o`, no lugar livre mais perto: { x, z, r }, ou null quando a sala não tem onde. Não mexe em nada: serve para saber antes de tirar. */
export function lugarFora(doc, catalogo, o, b, { copia = false, perto = null } = {}) {
  const resto = copiar(o), e = copia ? comoElemento(o, b) : soltarBloco(resto, resto.blocos[o.blocos.indexOf(b)]), outros = doc.objetos.flatMap((q) => (q !== o ? [q] : copia ? [o] : resto.blocos.length ? [resto] : []));
  const n = { ...e, ...(lugarPelaMedida({ ...doc, objetos: outros }, e, perto || [e.x, e.z]) || {}) }, p = acomodar({ ...doc, objetos: [...outros, n] }, catalogo, [n.id]); return p && { x: a3(n.x + p.dx), z: a3(n.z + p.dz), r: n.r || 0 };
}

/** O menor passo que também deixa livre a faixa de uso: a folga da área até a parede e até a vizinha. null quando até 60 cm não resolvem. */
function folgar(doc, catalogo, ids) {
  const sala = prepararSala(doc.espaco), [meus, outros] = separar(doc, catalogo, ids, sala), l = []; for (let i = -12; i <= 12; i++) for (let k = -12; k <= 12; k++) l.push([Math.hypot(i, k) * 0.05, i * 0.05, k * 0.05]); l.sort((a, b) => a[0] - b[0]);
  const m = l.find(([, x, z]) => meus.every((c) => { const n = andar(c, x, z); return cabeNaSala(n.zona, sala) && !impede(n, outros, sala) && outros.every((b) => batem(n, b) !== "uso"); })); return m ? { dx: m[1], dz: m[2], dist: m[0] } : null;
}
/** Refaz os lugares que a conferência reprovou, mexendo no mínimo: { doc, mexeu: [ids], restam }. */
export function acertarTudo(doc, catalogo) {
  let d = copiar(doc); const peso = (q) => { const c = conferir(q, catalogo); return { c, n: c.problemas.reduce((s, p) => s + (p.nivel === "erro" ? 10 : 1), 0) }; }; let agora = peso(d); const mexeu = new Set();
  /** Quem fechou o caminho quase nunca é quem ficou ilhado: a coisa sem a qual mais gente volta a ter passagem sai dali e procura outro lugar. */
  const destrancar = () => {
    if (!agora.c.problemas.some((p) => p.nivel === "erro" && ["passagem", "porta", "acesso"].includes(p.codigo))) return false;
    const l = d.objetos.filter((o) => !o.travado && !o.livre && o.tipo !== "peca").map((o) => ({ o, n: peso({ ...d, objetos: d.objetos.filter((x) => x.id !== o.id) }).n })).filter((x) => x.n <= agora.n - 10).sort((a, b) => a.n - b.n || a.o.w * a.o.d - b.o.w * b.o.d).slice(0, 4);
    for (const { o } of l) {
      const e = testador({ ...d, objetos: d.objetos.filter((x) => x.id !== o.id) }, catalogo)({ ...o, inteiro: true }).objeto || lugarDeFolga(d, o); if (!e) continue; const n = { ...d, objetos: d.objetos.map((x) => (x.id === o.id ? { ...x, x: e.x, z: e.z, r: e.r } : x)) }, q = peso(n);
      if (q.n < agora.n) { mexeu.add(o.id); d = n; agora = q; return true; }
    }
    return false;
  };
  /** Sem lugar perfeito (outra coisa ainda está ilhada), o lugar livre mais perto que deixa menos gente presa. */
  const lugarDeFolga = (d0, o) => { let bom = null; for (const r of [o.r || 0, (o.r || 0) + 90]) for (const [fx, fz] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, 1], [1, -1], [-1, -1]]) for (const m of [0.7, 1.4, 2.2, 3.2]) { const v = { ...o, x: a3(o.x + fx * m), z: a3(o.z + fz * m), r: r % 360 }, n = { ...d0, objetos: d0.objetos.map((x) => (x.id === o.id ? v : x)) }; if (conflito(n, catalogo, [o.id])) continue; const q = peso(n).n; if (!bom || q < bom.q) bom = { x: v.x, z: v.z, r: v.r, q }; } return bom; };
  for (let volta = 0; volta < 6 && agora.n; volta++) {
    const antes = agora.n, ids = [...new Set(agora.c.problemas.flatMap((p) => p.ids || []))].map((i) => d.objetos.find((o) => o.id === i)).filter((o) => o && !o.travado && o.tipo !== "peca").sort((a, b) => a.w * a.d - b.w * b.d);
    for (const { id } of ids) {
      const o = d.objetos.find((q) => q.id === id); if (!agora.c.problemas.some((p) => (p.ids || []).includes(id))) continue; const com = (m) => ({ ...d, objetos: d.objetos.map((q) => (m[q.id] ? { ...q, ...m[q.id] } : q)) }), leva = (l, p) => (p && p.dist ? com(Object.fromEntries(l.map((k) => { const q = d.objetos.find((x) => x.id === k); return [k, { x: a3(q.x + p.dx), z: a3(q.z + p.dz) }]; }))) : null), tentativas = [];
      // o guarda-sapatos e o banco vão para o lado da entrada que tapavam; a área anda com os que já estão encostados nela
      const b = daEntrada(o) && agora.c.problemas.find((x) => x.codigo === "acesso" && x.ids[0] === id && x.ids[1]), q = b && aoLado(d, catalogo, o, b.ids[1]); if (q) tentativas.push(com({ [id]: { x: q.x, z: q.z, r: q.r } }));
      const dela = o.tipo === "area" ? d.objetos.filter((x) => daEntrada(x) && vaoEntre(corpoDe(x), corpoDe(o)) < 0.6).map((x) => x.id) : []; if (dela.length) tentativas.push(leva([id, ...dela], acomodar(d, catalogo, [id, ...dela])), leva([id, ...dela], folgar(d, catalogo, [id, ...dela])));
      tentativas.push(leva([id], acomodar(d, catalogo, [id])), leva([id], folgar(d, catalogo, [id])));
      const e = testador({ ...d, objetos: d.objetos.filter((x) => x.id !== id && !dela.includes(x.id)) }, catalogo)({ ...o, inteiro: true }).objeto; if (e) { let n = com({ [id]: { x: e.x, z: e.z, r: e.r } }); for (const k of dela) { const m = aoLado(n, catalogo, n.objetos.find((x) => x.id === k), id); if (m) n = { ...n, objetos: n.objetos.map((x) => (x.id === k ? { ...x, x: m.x, z: m.z, r: m.r } : x)) }; } tentativas.push(n); }
      for (const n of tentativas) { if (!n) continue; const q = peso(n); if (q.n < agora.n) { for (const x of n.objetos) { const v = d.objetos.find((y) => y.id === x.id); if (v.x !== x.x || v.z !== x.z || (v.r || 0) !== (x.r || 0)) mexeu.add(x.id); } d = n; agora = q; break; } }
    }
    if (agora.n && destrancar()) continue; if (agora.n >= antes) break;
  }
  return { doc: d, mexeu: [...mexeu], restam: agora.c.problemas };
}

/* ---------------------------------------------------------------- o que sobrou da sala */
/** Em que parte da sala fica: "no fundo, à direita". A frente é o lado da porta da planta. */
export function onde(x, z, sala) {
  const fx = (x - sala.x0) / (sala.x1 - sala.x0), fz = (z - sala.z0) / (sala.z1 - sala.z0), v = fz < 0.36 ? "no fundo" : fz > 0.64 ? "na frente" : "", l = fx < 0.36 ? "à esquerda" : fx > 0.64 ? "à direita" : ""; return v && l ? `${v}, ${l}` : v ? `${v}, no meio` : l ? `do lado ${l === "à esquerda" ? "esquerdo" : "direito"}` : "no meio da sala";
}
/** Os vãos livres: os maiores retângulos sem nada, já fora as faixas de uso, as portas e os pilares. */
export function vaos(doc, catalogo, { quantos = 4, menor = 1.1, ponto = null } = {}) {
  const sala = prepararSala(doc.espaco), W = sala.x1 - sala.x0, D = sala.z1 - sala.z0, g = Math.max(0.1, Math.min(0.4, Math.max(W, D) / 110)), nx = Math.floor(W / g), nz = Math.floor(D / g), livre = new Uint8Array(nx * nz), X = (i) => sala.x0 + (i + 0.5) * g, Z = (k) => sala.z0 + (k + 0.5) * g;
  const cheios = [...corpos(doc.objetos, catalogo, sala.pe).filter((c) => c.o.tipo !== "peca" || c.corpo.hw > 0.2).flatMap((c) => (c.partes ? c.partes.filter((p) => p.y < 1.9).map((p) => p.q) : [c.zona]).concat((c.acessos || []).map((f) => f.q))), ...sala.halls, ...sala.obstaculos.map((o) => o.q)], c1 = (x, z) => ({ cx: x, cz: z, hw: g / 2, hd: g / 2, c: 1, s: 0, reto: true, x0: x - g / 2, x1: x + g / 2, z0: z - g / 2, z1: z + g / 2 });
  for (let k = 0; k < nz; k++) for (let i = 0; i < nx; i++) if (dentroDoContorno(X(i), Z(k), sala.contorno)) livre[k * nx + i] = 1;
  for (const q of cheios) for (let k = Math.max(0, Math.floor((q.z0 - sala.z0) / g)); k < Math.min(nz, Math.ceil((q.z1 - sala.z0) / g)); k++) for (let i = Math.max(0, Math.floor((q.x0 - sala.x0) / g)); i < Math.min(nx, Math.ceil((q.x1 - sala.x0) / g)); i++) if (livre[k * nx + i] && sobrepoe(c1(X(i), Z(k)), q, 0.02)) livre[k * nx + i] = 0;
  const maior = () => { // o maior retângulo de casas livres (com o ponto dentro, se pedido)
    const alt = new Int32Array(nx); let m = null; const pi = ponto ? Math.floor((ponto[0] - sala.x0) / g) : -1, pk = ponto ? Math.floor((ponto[1] - sala.z0) / g) : -1;
    for (let k = 0; k < nz; k++) { for (let i = 0; i < nx; i++) alt[i] = livre[k * nx + i] ? alt[i] + 1 : 0; const pilha = []; for (let i = 0; i <= nx; i++) { const h = i < nx ? alt[i] : 0; let ini = i; while (pilha.length && pilha.at(-1)[1] >= h) { const [p, q] = pilha.pop(), w = (i - p) * g, d = q * g, n = w * d * (Math.min(w, d) < menor ? 0.2 : 1); if (q && (!m || n > m.n) && (!ponto || (p <= pi && pi < i && k - q < pk && pk <= k))) m = { n, i0: p, i1: i, k0: k - q + 1, k1: k + 1 }; ini = p; } if (h) pilha.push([ini, h]); } }
    return m;
  };
  const saida = []; while (saida.length < quantos) { const m = maior(); if (!m) break; const w = a3((m.i1 - m.i0) * g), d = a3((m.k1 - m.k0) * g); if (Math.min(w, d) < menor - 0.01) break; const x0 = sala.x0 + m.i0 * g, z0 = sala.z0 + m.k0 * g; saida.push({ x0: a3(x0), x1: a3(x0 + w), z0: a3(z0), z1: a3(z0 + d), w, d, area: a3(w * d), onde: onde(x0 + w / 2, z0 + d / 2, sala) }); if (ponto) break; for (let k = m.k0; k < m.k1; k++) for (let i = m.i0; i < m.i1; i++) livre[k * nx + i] = 0; }
  return saida;
}

/* ---------------------------------------------------------------- o que cabe bem */
const FAMILIA = { blocos: "brinquedao", mundo: "brinquedao", vila: "brinquedao", linha: "brinquedao", brinquedao: "brinquedao", kids: "kids", camakids: "kids", baby: "baby", campo: "esporte", esportivo: "esporte", trampolim: "radical", parque: "radical", ninja: "radical" };
const FALTA = { brinquedao: "Ainda não tem brinquedão", kids: "Falta uma área para os menores", baby: "Falta um canto para os bebês", esporte: "Ainda não tem esporte", radical: "Nada ainda para os maiores pularem", maquina: "Ainda não tem máquina", fazdeconta: "Falta um faz de conta", apoio: "" };
export const familiaDe = (o, catalogo) => (o.tipo === "item" ? (catalogo && (itemDe(o.ref, catalogo) || {}).tipo === "grande" ? "brinquedao" : "maquina") : o.tipo === "area" ? FAMILIA[o.area] || "brinquedao" : o.tipo === "apoio" ? (["fazdeconta", "pequenos"].includes((APOIO[o.apoio] || {}).grupo) ? "fazdeconta" : "apoio") : "outro");
/**
 * O que cabe bem no que sobrou, do melhor para o pior: [{ tipo, nome, objetos, w, d, h, onde, porque, nota }].
 * Cada sugestão já vem no lugar em que entraria, com a faixa de uso e o corredor conferidos: pôr é só pôr.
 * op: { vao (só neste), fora (máquinas desmarcadas), conjuntos (da coleção), tema, porTipo }.
 */
export function sugerir(doc, catalogo, { vao = null, fora = [], conjuntos = [], porTipo = { brinquedos: 6, elementos: 6, maquinas: 6, faz: 4, colecao: 4 }, pode = null, gosto = {}, aoAndar = () => {} } = {}) {
  const sala = prepararSala(doc.espaco), pe = sala.pe, testar = testador(doc, catalogo), livres = vaos(doc, catalogo), alvo = vao || livres[0]; if (!alvo) return { livres, sugestoes: [] };
  const serve = vao ? (c) => c.zona.cx > vao.x0 && c.zona.cx < vao.x1 && c.zona.cz > vao.z0 && c.zona.cz < vao.z1 : null, base = conferir(doc, catalogo), errosAntes = base.problemas.filter((p) => p.nivel === "erro").length, tem = new Map(); for (const o of doc.objetos) { const k = familiaDe(o, catalogo); tem.set(k, (tem.get(k) || 0) + 1); }
  const maior = Math.max(alvo.w, alvo.d), menor = Math.min(alvo.w, alvo.d), cands = [], L = (v, a, b) => Math.max(a, Math.min(b, v));
  // as áreas, do tamanho do vão (entre o mínimo e o máximo de cada uma)
  for (const [k, a] of Object.entries(catalogo.areas)) {
    if (pe < peDe(a) || (pode && !pode.areas.has(k)) || !porTipo.brinquedos) continue; const max = a.max_principal || a.max, [M1, M2] = [Math.max(...max), Math.min(...max)], [m1, m2] = [Math.max(...a.min), Math.min(...a.min)], [i1, i2] = [Math.max(...a.ideal), Math.min(...a.ideal)]; if (m1 > maior + 0.3 || m2 > menor + 0.3) continue; const q = (v) => Math.floor(v * 4) / 4, w = q(L(maior - 0.4, m1, Math.min(M1, Math.max(i1, maior * 0.85)))), d = q(L(menor - 1, m2, Math.min(M2, Math.max(i2, menor * 0.7))));
    if (k === "blocos") cands.push(["brinquedos", novosBlocos(blocosComMedida(L(w, 3.3, 16)), blocosComMedida(L(d, 1.15, 4.4)), pe, 7)]); else if (k === "mundo") cands.push(["brinquedos", novoMundo(L(w, 5, 16), L(d, 5, 12), pe, 7)]); else if (k === "parque") cands.push(["brinquedos", novoParque(blocosComMedida(L(w, 6, 24), "parque"), blocosComMedida(L(d, 6, 24), "parque"), pe, 7, { rede: true })]); else cands.push(["brinquedos", novaArea(k, w, d, { semente: 7 })]);
  }
  if (porTipo.brinquedos && !pode) for (const [k, m] of Object.entries(MODELOS_DE_BLOCOS)) { if (Math.max(m.w, m.d) > maior + 0.3 || Math.min(m.w, m.d) > menor + 0.3) continue; const o = usarModelo(novaArea("blocos", 4, 2, { semente: 7 }), k); if ((o.alto || 0) > pe - 0.05) continue; cands.push(["brinquedos", { ...o, nome: m.nome, inteiro: true }]); }
  if (porTipo.elementos) for (const t of [...ELEMENTOS.mundo, ...ELEMENTOS.blocos, ...ELEMENTOS.parque]) { if (t === "entrada" || t === "piso" || t === "portal") continue; const o = novoElemento(t, { pe }); if (Math.max(o.w, o.d) > maior + 0.3 || Math.min(o.w, o.d) > menor + 0.3) continue; cands.push(["elementos", { ...o, inteiro: true }]); }
  const nao = new Set(fora.map(String)); if (porTipo.maquinas) for (const i of catalogo.itens) if (!nao.has(String(i.id)) && !(pode && (i.tipo === "grande" || i.conjunto || !pode.maquinas)) && !(i.conjunto && doc.objetos.some((o) => i.conjunto.includes(String(o.ref))))) { const o = novoItem(i.id, catalogo); if (o && Math.max(o.w, o.d) <= maior + 0.3) cands.push(["maquinas", o]); }
  if (porTipo.faz) for (const [k, a] of Object.entries(APOIO)) if (!a.alto && (!pode || pode.apoio.has(k)) && (a.grupo === "fazdeconta" || a.grupo === "pequenos" || (k === "recepcao" && !doc.objetos.some((o) => o.apoio === k)))) cands.push(["faz", novoApoio(k)]);
  for (const g of conjuntos) cands.push(["colecao", blocoDoConjunto(g, catalogo)]);
  const boas = [];
  cands.forEach(([tipo, c], n) => {
    if (n % 12 === 0) aoAndar(n / cands.length); const r = testar(c, { semente: 3, serve }); if (!r.objeto) return; const o = r.objeto, objetos = o.tipo === "conjunto" ? desempacotar(o.conteudo, o) : [o], z = zonaDe(o, catalogo), zona = 4 * z.hw * z.hd, casa = livres.find((v) => z.cx > v.x0 && z.cx < v.x1 && z.cz > v.z0 && z.cz < v.z1) || alvo;
    const k = o.tipo === "conjunto" ? familiaDe(objetos[0], catalogo) : familiaDe(o, catalogo), igual = doc.objetos.filter((q) => (o.tipo === "item" ? q.ref === o.ref : o.tipo === "apoio" ? q.apoio === o.apoio : q.tipo === "area" && q.area === o.area && (o.blocos || []).length !== 1)).length, cheio = Math.min(1, 0.55 * Math.min(1, zona / Math.max(1, casa.area)) + 0.45 * Math.min(1, zona / Math.max(1, alvo.area)));
    // o que falta no projeto vale mais, depois o que enche bem o vão sem atulhar, depois o que não repete
    const s = (tem.get(k) ? 0 : tipo === "elementos" ? 6 : 22) + (cheio > 0.95 ? 16 : cheio * 28) - igual * 12 + (tipo === "maquinas" && (catalogo._porId.get(String(o.ref)) || {}).modelo ? 5 : 0) + (gosto[o.tipo === "item" ? String(o.ref) : o.area || o.apoio] || 0) * 14; boas.push({ tipo, k, o, objetos, cheio, casa, s });
  });
  // as melhores de cada tipo passam pela conferência inteira: só fica a que não cria problema novo
  const saida = [], vistos = new Set(), conta = {};
  for (const b of boas.sort((x, y) => y.s - x.s)) {
    if ((conta[b.tipo] || 0) >= (porTipo[b.tipo] || 0)) continue; const chave = b.o.tipo === "area" ? b.o.nome || b.o.area : b.o.ref || b.o.apoio; if (vistos.has(chave)) continue; const c = conferir({ ...doc, objetos: doc.objetos.concat(b.objetos) }, catalogo), erros = c.problemas.filter((p) => p.nivel === "erro").length; if (erros > errosAntes || c.problemas.length > base.problemas.length) continue;
    vistos.add(chave); conta[b.tipo] = (conta[b.tipo] || 0) + 1; const o = b.o, h = o.tipo === "area" ? medidaDoElemento(o, doc.espaco, doc.tema || "colorido")[2] : o.h, lugar = onde(o.x, o.z, sala);
    saida.push({ tipo: b.tipo, nome: nomeDe(o, catalogo), objetos: b.objetos, w: o.w, d: o.d, h: a3(h || 0), onde: lugar, ref: o.ref, porque: porque(b, tem, lugar), nota: c.nota, ganho: c.nota - base.nota, s: b.s + (c.nota - base.nota) * 0.7 });
  }
  aoAndar(1); return { livres, livre: base.numeros.livre, sugestoes: saida.sort((a, b) => b.s - a.s) };
}
function porque(b, tem, lugar) {
  const falta = !tem.get(b.k) && b.tipo !== "elementos" ? FALTA[b.k] : "", enche = b.cheio > 0.55 ? `aproveita bem o vão ${lugar}` : b.o.tipo === "item" ? `fica ${lugar}, com a frente livre para jogar` : `cabe ${lugar}, com folga em volta`; return falta ? `${falta}; ${enche}.` : enche[0].toUpperCase() + enche.slice(1) + ".";
}
