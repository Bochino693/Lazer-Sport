/* ======================================================================
   MEXER NAS PARTES DE UM BRINQUEDO: mudar de lugar, de tamanho, pôr e tirar.

   É a mesma regra no 3D, no mapa do montador e nas ordens da Arquiteta:
     · soltar em cima de cama ou de corredor vale: a cama se ajeita em volta
       e o buraco que ficou vira cama (ou corredor, se veio de um corredor);
     · soltar em cima de outra atração troca as duas de lugar;
     · quem tem as costas na beira (basquete, paredão, escalada) se vira
       sozinho para a parede em que foi solto;
     · a piscina de espuma leva junto as rampas que caem nela;
     · a escada da entrada nunca some: quem é solto em cima dela a manda para a
       beira livre mais perto, e a última não se tira.
   Só é "não" quando não há mesmo jeito, e aí nada muda.

     planoDeMover(o, b, x, z)      x, z em módulos (podem ser quebrados)
     planoDeMedir(o, b, {x,z,w,d})
     planoDeTirar(o, b)
     planoDePor(o, base)           no melhor lugar
     planoDePorEm(o, base, x, z)   onde a mão soltou
     planoDeTrocar(o, b, t)        uma atração por outra, no mesmo lugar
     semEscada(o), planoDaEscada(o)
   Todos devolvem { blocos, b, trocou, virou } sem mexer em `o`, ou null
   (`virou`: de cada bloco que mudou para o que ficou no lugar dele).
     aplicarPlano(o, plano)        troca os blocos e devolve o bloco da vez

   Sem tela e sem 3D: roda no Worker e no node.
   ====================================================================== */
import { BLOCOS, cabeBloco } from "./blocos.js";
import { notaDaPlanta } from "./parque-planta.js";

const PASSO = { tras: [0, -1], esq: [-1, 0], dir: [1, 0], frente: [0, 1] }, LADOS = ["tras", "esq", "dir", "frente"];
/** Quem fica de costas para a beira do parque. */
const DE_COSTAS = new Set(["basquete", "paredao", "escalada"]);
const parque = (o) => o.area === "parque", dentro = (b, nx, nz) => b.x >= 0 && b.z >= 0 && b.x + b.w <= nx && b.z + b.d <= nz;
const bate = (a, b) => a.x < b.x + b.w && a.x + a.w > b.x && a.z < b.z + b.d && a.z + a.d > b.z;
const prende = (v, a, b) => Math.max(a, Math.min(b, v)), viraDe = (b) => b.vira || BLOCOS[b.t].padrao || "frente";
/** O bloco encosta na beira pelo lado `v`? */
const naBeira = (b, v, nx, nz) => (v === "tras" ? b.z === 0 : v === "frente" ? b.z + b.d === nz : v === "esq" ? b.x === 0 : b.x + b.w === nx);
/** As rampas e plataformas que jogam nesta piscina de espuma. */
function quemPulaEm(o, f) {
  if (f.t !== "fosso") return []; return o.blocos.filter((b) => { if (!BLOCOS[b.t].salta) return false; const [dx, dz] = PASSO[viraDe(b)]; return bate({ ...b, x: b.x + dx, z: b.z + dz }, f) && !bate(b, f); });
}
/** `r` menos `t`: até quatro retângulos, com a mesma cor. */
function recorta(r, t) {
  if (!bate(r, t)) return [r]; const x0 = Math.max(r.x, t.x), x1 = Math.min(r.x + r.w, t.x + t.w), z0 = Math.max(r.z, t.z), z1 = Math.min(r.z + r.d, t.z + t.d), l = [];
  if (z0 > r.z) l.push({ ...r, d: z0 - r.z }); if (z1 < r.z + r.d) l.push({ ...r, z: z1, d: r.z + r.d - z1 }); if (x0 > r.x) l.push({ ...r, z: z0, d: z1 - z0, w: x0 - r.x }); if (x1 < r.x + r.w) l.push({ ...r, z: z0, d: z1 - z0, x: x1, w: r.x + r.w - x1 }); return l;
}
/** Os módulos soltos viram os maiores retângulos de cama que der. */
function enche(cels, cor) {
  const falta = new Set(cels.map(([x, z]) => x + "|" + z)), l = [], ha = (x, z) => falta.has(x + "|" + z);
  while (falta.size) {
    let m = null; for (const c of falta) { const [x, z] = c.split("|").map(Number); let larg = 99; for (let d = 1; ha(x, z + d - 1); d++) { let w = 0; while (w < larg && ha(x + w, z + d - 1)) w++; larg = w; if (!m || w * d > m.w * m.d) m = { x, z, w, d }; } }
    for (let k = m.z; k < m.z + m.d; k++) for (let i = m.x; i < m.x + m.w; i++) falta.delete(i + "|" + k); l.push({ t: "camas", ...m, ...(cor ? { cor } : {}) });
  } return l;
}
/** Camas da mesma cor que se encostam de fora a fora viram uma só: o mapa não vira retalho. */
function emenda(blocos, mexidas) {
  for (let foi = true; foi;) {
    foi = false; const l = blocos.filter((b) => b.t === "camas"); fora: for (const a of l) for (const b of l) {
      if (a === b || (a.cor || "") !== (b.cor || "") || !(mexidas.has(a) || mexidas.has(b))) continue; const lado = a.z === b.z && a.d === b.d && a.x + a.w === b.x, pe = a.x === b.x && a.w === b.w && a.z + a.d === b.z; if (!lado && !pe) continue;
      const n = { ...a, w: a.w + (lado ? b.w : 0), d: a.d + (pe ? b.d : 0) }; blocos.splice(blocos.indexOf(a), 1, n); blocos.splice(blocos.indexOf(b), 1); mexidas.add(n); foi = true; break fora;
    }
  } return blocos;
}
const celulas = (b) => { const l = []; for (let k = b.z; k < b.z + b.d; k++) for (let i = b.x; i < b.x + b.w; i++) l.push([i, k]); return l; };

/** Onde a atração empurrada pode ficar: de preferência no lugar que vagou. */
function realoja(q, blocos, vagas, nx, nz) {
  const M = BLOCOS[q.t], outros = blocos.filter((b) => b.t !== "camas"), camas = blocos.filter((b) => b.t === "camas"), encosta = q.t === "entrada" || (DE_COSTAS.has(q.t) && naBeira(q, viraDe(q), nx, nz)), escada = q.t === "entrada"; let m = null;
  const formas = [[q.w, q.d, q.vira]]; if (q.w !== q.d) formas.push([q.d, q.w, q.vira]); if (M.vira) for (const v of LADOS) if (v !== q.vira) formas.push([q.w, q.d, v], [q.d, q.w, v]);
  for (const [w, d, vira] of formas) for (let z = 0; z + d <= nz; z++) for (let x = 0; x + w <= nx; x++) {
    const n = { ...q, x, z, w, d, ...(vira ? { vira } : {}) }; if (outros.some((b) => bate(b, n))) continue; const beira = !(DE_COSTAS.has(q.t) || escada) || naBeira(n, viraDe(n), nx, nz); if (encosta && !beira) continue; if (M.vira && !DE_COSTAS.has(q.t) && !escada && vira !== q.vira) continue;
    let custo = Math.hypot(x + w / 2 - q.x - q.w / 2, z + d / 2 - q.z - q.d / 2) * 0.25 + (w !== q.w ? 0.8 : 0) + (escada && vira !== q.vira ? 1.2 : 0); for (const [i, k] of celulas(n)) if (!vagas.has(i + "|" + k)) custo += camas.some((b) => bate(b, { x: i, z: k, w: 1, d: 1 })) ? 0.9 : 2.6; if (!m || custo < m.custo) m = { custo, n };
  } return m && m.n;
}
/**
 * O coração: `antes` (os blocos que saem do lugar) viram `depois`; o resto se arruma em volta.
 * No parque a cama é o recheio; nos outros brinquedos o lugar tem de estar livre, ou a troca é um por um.
 */
function arruma(o, antes, depois) {
  const { nx, nz } = o; if (depois.some((b) => !dentro(b, nx, nz))) return null; const sai = new Set(antes), resto = o.blocos.filter((b) => !sai.has(b)), trocou = [], virou = new Map(antes.flatMap((b, i) => (depois[i] ? [[b, depois[i]]] : [])));
  if (!parque(o)) {
    for (const n of depois) if (!cabeBloco(n, resto, nx, nz)) {
      const hits = resto.filter((q) => !cabeBloco(n, [q], nx, nz)); if (hits.length !== 1 || antes.length !== 1) return null; const [q] = hits, a = antes[0], livres = resto.filter((r) => r !== q); let v = null;
      for (const [x, z] of [[a.x, a.z], [a.x + a.w - q.w, a.z], [a.x, a.z + a.d - q.d], [a.x + a.w - q.w, a.z + a.d - q.d]]) { const t = { ...q, x, z }; if (cabeBloco(t, [...livres, n], nx, nz)) { v = t; break; } } if (!v || !cabeBloco(n, [...livres, v], nx, nz)) return null; resto[resto.indexOf(q)] = v; trocou.push(q); virou.set(q, v);
    }
    const blocos = o.blocos.map((b) => (sai.has(b) ? depois[antes.indexOf(b)] : null)).filter(Boolean); return { blocos: [...resto, ...blocos], trocou, virou };
  }
  const chave = ([i, k]) => i + "|" + k, novas = new Set(depois.flatMap(celulas).map(chave)), vagas = new Set(antes.flatMap(celulas).map(chave).filter((c) => !novas.has(c)));
  let blocos = resto.slice(), cobriuCama = 0, cobriuPiso = 0, cor = ""; const mexidas = new Set(), poe = (n) => { const s = []; for (const b of blocos) { if (b.t !== "camas" || !bate(b, n)) { s.push(b); continue; } const l = recorta(b, n); cor = cor || b.cor || ""; for (const p of l) mexidas.add(p); s.push(...l); } blocos = s; blocos.push(n); };
  const ocupa = new Map(); for (const b of resto) for (const c of celulas(b)) ocupa.set(chave(c), b); const conta = (n) => { for (const c of celulas(n)) { const k = chave(c); if (vagas.has(k)) continue; const q = ocupa.get(k); if (!q) cobriuPiso++; else if (q.t === "camas") cobriuCama++; } }; const minhas = new Set(antes.flatMap(celulas).map(chave)); for (const n of depois) for (const c of celulas(n)) { const k = chave(c); if (minhas.has(k)) continue; const q = ocupa.get(k); if (!q) cobriuPiso++; else if (q.t === "camas") cobriuCama++; }
  const empurradas = blocos.filter((q) => q.t !== "camas" && depois.some((n) => bate(n, q))); blocos = blocos.filter((b) => !empurradas.includes(b)); for (const q of empurradas) for (const c of celulas(q)) if (!novas.has(chave(c))) vagas.add(chave(c));
  for (const n of depois) poe(n);
  for (const q of empurradas.sort((a, b) => (b.t === "entrada") - (a.t === "entrada") || b.w * b.d - a.w * a.d)) { const n = realoja(q, blocos, vagas, nx, nz); if (!n) return null; conta(n); for (const c of celulas(n)) vagas.delete(chave(c)); poe(n); trocou.push(q); virou.set(q, n); }
  // o buraco vira cama quando a atração tomou lugar de cama; quando ela veio para o corredor, fica corredor
  const cama = (i, k) => blocos.some((b) => b.t === "camas" && bate(b, { x: i, z: k, w: 1, d: 1 })), vizinhas = [...vagas].filter((c) => { const [i, k] = c.split("|").map(Number); return LADOS.some((s) => cama(i + PASSO[s][0], k + PASSO[s][1])); }).length;
  if (vagas.size && (cobriuCama > cobriuPiso || (!cobriuCama && !cobriuPiso && vizinhas))) for (const n of enche([...vagas].map((c) => c.split("|").map(Number)), cor)) { mexidas.add(n); blocos.push(n); }
  return { blocos: emenda(blocos, mexidas), trocou, virou };
}

/** Os jeitos de pousar a atração perto de (x, z): como ela está e, se tem as costas na beira, virada para a parede de lá. */
function pousos(o, b, x, z) {
  const { nx, nz } = o, cx = x + b.w / 2, cz = z + b.d / 2, em = (w, d, vira) => ({ ...b, w, d, ...(vira ? { vira } : {}), x: prende(Math.round(cx - w / 2), 0, nx - w), z: prende(Math.round(cz - d / 2), 0, nz - d) }), l = [em(b.w, b.d, b.vira)]; if (!parque(o)) return l;
  if (DE_COSTAS.has(b.t)) {
    // a parede de que a mão chegou perto é a dona: a atração encosta nela, já virada
    const v0 = viraDe(b), deitado = (v) => PASSO[v][0] !== 0, aoLongo = deitado(v0) ? b.d : b.w, fundo = deitado(v0) ? b.w : b.d, longe = { tras: z, esq: x, dir: nx - x - b.w, frente: nz - z - b.d }; l[0].nota = naBeira(l[0], v0, nx, nz) ? 0 : 3;
    for (const v of LADOS) { const w = deitado(v) ? fundo : aoLongo, d = deitado(v) ? aoLongo : fundo, q = Math.max(0, longe[v]); if (w > nx || d > nz || q > 0.75) continue; const n = em(w, d, v); if (v === "tras") n.z = 0; else if (v === "frente") n.z = nz - d; else if (v === "esq") n.x = 0; else n.x = nx - w; n.nota = q + (v === v0 ? -0.35 : 0.2) + (v === "frente" ? 0.3 : 0); l.push(n); }
  } else if (BLOCOS[b.t].salta) { // a rampa se vira para a espuma que estiver do lado
    const n = l[0], cai = (v) => { const [dx, dz] = PASSO[v]; return o.blocos.some((q) => q !== b && q.t === "fosso" && bate({ ...n, x: n.x + dx, z: n.z + dz }, q)); }, v = [viraDe(b), ...LADOS].find(cai); if (v) n.vira = v;
  } else if (b.t === "entrada") { const n = l[0], v = ["frente", "esq", "dir", "tras"].find((s) => naBeira(n, s, nx, nz)); if (v && !naBeira(n, viraDe(n), nx, nz)) n.vira = v; }
  return l.sort((p, q) => (p.nota || 0) - (q.nota || 0)).map(({ nota, ...n }) => (void nota, n));
}
/** Mudar de lugar. `x`, `z`: o canto de cima, em módulos (a mão passa por números quebrados). */
export function planoDeMover(o, b, x, z) {
  const juntos = parque(o) ? quemPulaEm(o, b) : [];
  for (const n of pousos(o, b, x, z)) {
    const dx = n.x - b.x, dz = n.z - b.z; if (!dx && !dz && n.w === b.w && n.d === b.d && viraDe(n) === viraDe(b)) return { blocos: o.blocos, b, trocou: [], igual: true };
    for (const leva of juntos.length ? [juntos, []] : [[]]) { const todos = [b, ...leva], novos = [n, ...leva.map((q) => ({ ...q, x: q.x + dx, z: q.z + dz }))], r = arruma(o, todos, novos); if (r) return { ...r, b: n, levou: leva }; }
  } return null;
}
/** Mudar de tamanho: `q` é o retângulo novo, em módulos inteiros. */
export function planoDeMedir(o, b, q) {
  const M = BLOCOS[b.t], teto = M.max || [40, 40], n = { ...b, x: q.x, z: q.z, w: q.w, d: q.d }; if (n.w === b.w && n.d === b.d && n.x === b.x && n.z === b.z) return { blocos: o.blocos, b, trocou: [], igual: true };
  if (Math.max(n.w, n.d) < Math.max(...M.min) || Math.min(n.w, n.d) < Math.min(...M.min) || n.w > teto[0] || n.d > teto[1]) return null; const r = arruma(o, [b], [n]); return r && { ...r, b: n };
}
/** Tirar: no parque o lugar vira cama, se há cama do lado. */
export function planoDeTirar(o, b) { if (parque(o) && b.t === "entrada" && o.blocos.filter((q) => q.t === "entrada").length < 2) return null; const r = arruma(o, [b], []); return r && { ...r, b: null }; }
/** Virar para outro lado; quem é comprido se deita junto, se for o caso. */
export function planoDeVirar(o, b, v) {
  const deitado = (s) => PASSO[s][0] !== 0, gira = b.w !== b.d && DE_COSTAS.has(b.t) && deitado(v) !== deitado(viraDe(b)), l = [{ ...b, vira: v }]; if (gira) l.unshift({ ...b, vira: v, w: b.d, d: b.w });
  for (const n of l) { n.x = prende(n.x, 0, o.nx - n.w); n.z = prende(n.z, 0, o.nz - n.d); const r = arruma(o, [b], [n]); if (r) return { ...r, b: n }; } return null;
}
/** Pôr mais uma: no parque, no lugar que deixa a planta melhor (com acesso, na beira quem é de beira), por cima das camas se preciso. */
export function planoDePor(o, base) {
  const M = BLOCOS[base.t], { nx, nz } = o; if (!parque(o)) return null; const tam = [], poe = (w, d) => { if (w <= nx && d <= nz && Math.max(w, d) >= Math.max(...M.min) && Math.min(w, d) >= Math.min(...M.min) && !tam.some((t) => t[0] === w && t[1] === d)) tam.push([w, d]); };
  const [w0, d0] = [base.w || M.w, base.d || M.d]; poe(w0, d0); poe(d0, w0); if (nx * nz < 30 || base.t === "camas") { poe(Math.min(w0, 2), Math.min(d0, 2)); } poe(Math.min(w0, 2), 1); poe(1, Math.min(Math.max(w0, d0), 2)); poe(...M.min); let m = null; const nota0 = (l) => notaDaPlanta(l, nx, nz, { livre: true });
  // primeiro só por cima de cama e corredor; se não há jeito, empurrando a vizinha para outro canto
  for (const empurra of [false, true]) { if (m) break; for (const [k, [w, d]] of tam.entries()) for (const vira of M.vira ? LADOS : [undefined]) for (let z = 0; z + d <= nz; z++) for (let x = 0; x + w <= nx; x++) {
    const n = { ...base, x, z, w, d, ...(vira ? { vira } : {}) }; if (o.blocos.some((q) => q.t !== "camas" && !empurra && bate(q, n))) continue; if ((DE_COSTAS.has(n.t) || n.t === "entrada") && !naBeira(n, vira, nx, nz)) continue; const r = arruma(o, [], [n]); if (!r) continue;
    const q = nota0(r.blocos), nota = q.nota - k * 2.5 - q.semAcesso.length * 20; if (!m || nota > m.nota) m = { nota, r: { ...r, b: n } };
  } }
  return m && m.r;
}
/** Pôr onde a mão soltou: a atração se ajeita em volta do ponto (o meio dela), encolhendo até o menor tamanho se for preciso. */
export function planoDePorEm(o, base, x, z) {
  const M = BLOCOS[base.t], tam = [[base.w || M.w, base.d || M.d], [Math.max(...M.min), Math.min(...M.min)], [Math.min(...M.min), Math.max(...M.min)]];
  for (const [w0, d0] of tam) { const w = Math.min(w0, o.nx), d = Math.min(d0, o.nz), b = { ...base, w, d, x: 0, z: 0, ...(M.vira ? { vira: base.vira || M.padrao || "frente" } : {}) }; for (const n of pousos(o, b, x - w / 2, z - d / 2)) { const r = arruma(o, [], [n]); if (r) return { ...r, b: n }; } } return null;
}
/** O parque ficou sem a escada de entrar? */
export const semEscada = (o) => parque(o) && (o.blocos || []).length > 0 && !o.blocos.some((b) => b.t === "entrada");
export const planoDaEscada = (o) => planoDePor(o, { t: "entrada", w: 1, d: 1 });
/** Trocar uma atração por outra no mesmo lugar. A escada trocada vai para outra beira. */
export function planoDeTrocar(o, b, t, mais = {}) {
  const M = BLOCOS[t], x = b.x + b.w / 2, z = b.z + b.d / 2, base = { t, ...mais, ...(M.vira && b.vira ? { vira: b.vira } : {}) }, cabe = (w, d) => Math.max(w, d) >= Math.max(...M.min) && Math.min(w, d) >= Math.min(...M.min) && w <= (M.max || [40])[0] && d <= (M.max || [0, 40])[1], sem = { ...o, blocos: o.blocos.filter((q) => q !== b) };
  let r = null; for (const [w, d] of [[b.w, b.d], [M.w, M.d], [M.d, M.w], [Math.max(...M.min), Math.min(...M.min)], [Math.min(...M.min), Math.max(...M.min)]]) { if (r || !cabe(w, d) || w > o.nx || d > o.nz) continue; const p = { ...base, w, d, x: w === b.w ? b.x : prende(Math.round(x - w / 2), 0, o.nx - w), z: d === b.d ? b.z : prende(Math.round(z - d / 2), 0, o.nz - d) }; for (const n of parque(o) ? pousos(sem, p, p.x, p.z) : [p]) { const q = arruma(o, [b], [n]); if (q) { r = { ...q, b: n }; break; } } }
  if (r && b.t === "entrada" && t !== "entrada" && semEscada({ ...o, blocos: r.blocos })) { const e = planoDaEscada({ ...o, blocos: r.blocos }); if (!e || !e.blocos.includes(r.b)) return e && e.blocos.some((q) => q.t === t) ? { ...e, b: e.blocos.find((q) => q.t === t), trocou: [b] } : null; r = { ...r, blocos: e.blocos, trocou: [...r.trocou, b] }; } return r;
}
/** Vale: os blocos novos entram em `o`. Devolve o bloco da vez. */
export function aplicarPlano(o, plano) { if (!plano.igual) o.blocos = plano.blocos; return plano.b; }
