/* ======================================================================
   OS ELEMENTOS: qualquer bloco vira uma coisa que se pega, se põe no lugar
   pela medida física dela, se tira de um brinquedo e se junta em outro.

   Só cálculo, sem three.js e sem tela. Um elemento é uma área de blocos com
   um bloco só (a mesma peça que o montador, a fábrica e o gerador já
   conhecem): por isso ele tem estrutura, planta, corte e montagem próprios.

     novoElemento(t)          o bloco `t` sozinho, na medida de fábrica
     soltarBloco(o, b)        tira o bloco `b` do brinquedo `o`
     juntar(lista)            brinquedos encostados viram um só
     blocoNoPonto(o, p)       o bloco que está no ponto [x, y, z] da sala
     melhorLugar(o, base)     onde o bloco novo entra dentro do brinquedo
     vidaDo(b)                o nome próprio, o que faz e como se brinca
     comoLigar(o, b)          a ponte (ou o lugar) que liga o bloco alto solto
     empacotar(objetos)       o conjunto escolhido, pronto para a coleção
     desempacotar(g, lugar)   o conjunto guardado, posto na sala
   ====================================================================== */
import { BLOCOS, BASES, VIRAR, camadasDe, cabeBloco, moduloDe, vaoDe, eAberta, eDeBlocos, blocosDa, medidasDe } from "./blocos.js";
import { VOLTA_DO_PARQUE } from "./parque.js";
import * as Mundo from "./mundo.js";
import { ESPORTES, LOJAS_DA_VILA, NOMES_DAS_LOJAS } from "./casa.js";
import { novoId, novaArea, corpoDe, usoDe, cabeNaSala, sobrepoe, prepararSala } from "./motor.js";
export { desempacotar } from "./motor.js";
import { pecasDaArea } from "./estruturas.js";
import { acessosLocais, faixasDe, naParede, naSala as faixaNaSala } from "./acessos.js";

const a3 = (v) => Math.round(v * 1000) / 1000, RAD = Math.PI / 180, copiar = (o) => JSON.parse(JSON.stringify(o)), giro360 = (r) => ((r % 360) + 360) % 360;
const FRENTE = { frente: 0, dir: 90, tras: 180, esq: 270 }, colunaDe = (o) => medidasDe(o.area).coluna;
/** Do brinquedo para a sala e da sala para o brinquedo. */
const naSala = (o, lx, lz) => { const s = Math.sin((o.r || 0) * RAD), c = Math.cos((o.r || 0) * RAD); return [o.x + lx * c + lz * s, o.z - lx * s + lz * c]; };
const noBrinquedo = (o, x, z) => { const s = Math.sin((o.r || 0) * RAD), c = Math.cos((o.r || 0) * RAD), dx = x - o.x, dz = z - o.z; return [dx * c - dz * s, dx * s + dz * c]; };

/** O bloco que aceita cor própria: os que têm piso, os de borda colorida e todos do mundo de bolinhas. */
export const pintavel = (t) => { const m = BLOCOS[t] || {}; return !!(m.piso || m.cores || m.fam === "mundo"); };
/** A ficha do brinquedo: { nome, faz, como, mecanismo } -- o nome próprio, o que acontece, o que a criança faz e o que a fábrica põe. null = ainda sem ficha. */
export function vidaDo(b) { const D = BLOCOS[b.t] || {}, q = D.vida; let v = null; try { v = Mundo.vidaDe ? Mundo.vidaDe(b) : null; } catch { /* bloco de outra família */ } v = v || (q && (q.nome ? q : q[b.feitio || (D.feitios || [""])[0]] || q[""])) || null; return v && v.nome ? v : null; }
export const nomeDoBloco = (b) => (b.t === "loja" && NOMES_DAS_LOJAS[b.loja]) || (vidaDo(b) || {}).nome || (BLOCOS[b.t] || {}).nome || "Bloco";
/** Os blocos que existem sozinhos: o vão do parque e a ponte (que liga dois) só fazem sentido dentro do brinquedo. */
export const ELEMENTOS = { mundo: Object.keys(blocosDa("mundo")).filter((t) => !BLOCOS[t].liga), blocos: Object.keys(blocosDa("blocos")), parque: Object.keys(blocosDa("parque")).filter((t) => t !== "vao") };
export const eElemento = (o) => o.tipo === "area" && eDeBlocos(o.area) && (o.blocos || []).length === 1;

/** O bloco `t` sozinho na sala, na medida de fábrica (ou na pedida, arredondada para módulos inteiros). */
export function novoElemento(t, { pe = 4, largura = 0, fundo = 0, dados = {} } = {}) {
  const D = BLOCOS[t]; if (!D) return null; const area = D.fam || "blocos", V = medidasDe(area), teto = D.max || [12, 12], n = (v, p, i) => Math.max(D.min[i], Math.min(teto[i], v ? Math.max(1, Math.round((v - V.coluna) / V.modulo)) : p)), w = n(largura, D.w, 0), d = n(fundo, D.d, 1);
  const b = { t, x: 0, z: 0, w, d, ...(D.vira ? { vira: D.padrao || "frente" } : {}), ...(t === "loja" ? { loja: LOJAS_DA_VILA[0] } : {}), ...dados };
  return novaArea(area, vaoDe(w, area), vaoDe(d, area), { semente: 1, nx: w, nz: d, blocos: [b], nome: nomeDoBloco(b), ...(area === "blocos" ? { alto: a3(Math.min(3.2, pe - 0.05)) } : {}) });
}
/** A medida física de um elemento: [largura, fundo, altura]. */
export function medidaDoElemento(o, espaco, tema) { let h = o.h; try { h = pecasDaArea(o, espaco, tema).altura || h; } catch { /* fica a altura da área */ } return [o.w, o.d, h]; }

/** O que o elemento leva do brinquedo de onde saiu: as cores e as alturas. */
const levar = (o) => Object.fromEntries(["alto", "andar", "tema", "pintura", "texto", "semente"].filter((k) => o[k] !== undefined).map((k) => [k, copiar(o[k])]));
/** O bloco `b` de `o` como coisa própria, exatamente onde ele está. */
export function comoElemento(o, b) {
  const [mx, mz] = moduloDe(o), pc = colunaDe(o), [x, z] = naSala(o, -o.w / 2 + pc / 2 + (b.x + b.w / 2) * mx, -o.d / 2 + pc / 2 + (b.z + b.d / 2) * mz);
  return { ...novaArea(o.area, a3(b.w * mx + pc), a3(b.d * mz + pc), { ...levar(o), nx: b.w, nz: b.d, blocos: [{ ...copiar(b), x: 0, z: 0 }], nome: nomeDoBloco(b) }), x: a3(x), z: a3(z), r: o.r || 0, y: 0 };
}
/** Tira do brinquedo as fileiras vazias das pontas, sem sair do lugar (o parque e o mundo ficam: ali é corredor ou mar). */
export function enxugar(o) {
  const l = o.blocos || []; if (!l.length || eAberta(o.area)) return o; const [mx, mz] = moduloDe(o), pc = colunaDe(o), x0 = Math.min(...l.map((b) => b.x)), z0 = Math.min(...l.map((b) => b.z)), nx = Math.max(...l.map((b) => b.x + b.w)) - x0, nz = Math.max(...l.map((b) => b.z + b.d)) - z0;
  if (nx === o.nx && nz === o.nz) return o; const [x, z] = naSala(o, -o.w / 2 + pc / 2 + (x0 + nx / 2) * mx, -o.d / 2 + pc / 2 + (z0 + nz / 2) * mz);
  for (const b of l) { b.x -= x0; b.z -= z0; } return Object.assign(o, { nx, nz, w: a3(nx * mx + pc), d: a3(nz * mz + pc), x: a3(x), z: a3(z) });
}
/** Tira o bloco `b` de dentro de `o` e devolve o elemento, no lugar em que estava. `o` fica sem ele (e pode ficar vazio). */
export function soltarBloco(o, b) { const e = comoElemento(o, b); o.blocos = o.blocos.filter((q) => q !== b); enxugar(o); return e; }

/* ------------------------------------------------ as ligações lá em cima (mundo de bolinhas) */
// quem abre para quem é regra de mundo.js (abreEm, ligacoesDoMundo, circuitosDoMundo); aqui se acha o conserto
const NO_RUMO = { 0: [0, 1], 90: [1, 0], 180: [0, -1], 270: [-1, 0] }, daPonte = (b) => !!(BLOCOS[b.t] || {}).liga, eAlto = (b) => !!(BLOCOS[b.t] || {}).bocas && !daPonte(b);
const quemEsta = (l, x, z) => l.find((b) => !(BLOCOS[b.t] || {}).livre && x >= b.x && x < b.x + b.w && z >= b.z && z < b.z + b.d);
/** O retrato do alto: quem liga em quem e o circuito de cada bloco ({ membros, sobe, desce, inteiro }). */
function noAlto(l) {
  const lig = Mundo.ligacoesDoMundo(l), cs = Mundo.circuitosDoMundo(l, lig), circuito = new Map(); for (const c of cs) for (const n of c.membros) circuito.set(l[n], c);
  return { lig, circuito, juntos: (a, b) => lig.some((q) => (l[q.de] === a && l[q.para] === b) || (l[q.de] === b && l[q.para] === a)), ligado: (b) => lig.some((q) => l[q.de] === b || l[q.para] === b) };
}
/** Do lado `g` de `b`, por onde o andar dele abre: { q: o bloco alto de frente, n: quantos módulos livres no meio, x, z: o primeiro, fora: quanto foge do meio }. */
function emFrente(b, g, l, nx, nz) {
  const [dx, dz] = NO_RUMO[g], lado = dx ? b.d : b.w, saida = [], dentro = (x, z) => x >= 0 && z >= 0 && x < nx && z < nz;
  for (let i = 0; i < lado; i++) {
    if (!Mundo.abreEm(b, g, i)) continue; const x0 = dx > 0 ? b.x + b.w : dx < 0 ? b.x - 1 : b.x + i, z0 = dz > 0 ? b.z + b.d : dz < 0 ? b.z - 1 : b.z + i; let x = x0, z = z0, n = 0; while (dentro(x, z) && !quemEsta(l, x, z)) { x += dx; z += dz; n++; }
    const q = dentro(x, z) ? quemEsta(l, x, z) : null; if (q && q !== b && eAlto(q) && Mundo.abreEm(q, (g + 180) % 360, dx ? z - q.z : x - q.x)) saida.push({ q, n, x: x0, z: z0, fora: Math.abs(i - (lado - 1) / 2) });
  } return saida;
}
/** A frente do bloco: colada na borda ou noutro bloco ela não se vê (o telão é que mora na beira, olhando para dentro). */
function deCara(b, o) { const g = FRENTE[b.vira || BLOCOS[b.t].padrao || "frente"], [dx, dz] = NO_RUMO[g], x0 = dx > 0 ? b.x + b.w : dx < 0 ? b.x - 1 : b.x + Math.floor(b.w / 2), z0 = dz > 0 ? b.z + b.d : dz < 0 ? b.z - 1 : b.z + Math.floor(b.d / 2); let n = 0; for (let x = x0, z = z0; n < 3 && x >= 0 && z >= 0 && x < o.nx && z < o.nz && !quemEsta(o.blocos, x, z); x += dx, z += dz) n++; return (3 - n) * 3 + (g === 180 ? 3 : g ? 1 : 0); }
/** O primeiro bloco alto: sobra lado aberto com chão reto para uma ponte e outro bloco alto depois dela? */
const temFuturo = (b, o) => [0, 90, 180, 270].some((g) => { const [dx, dz] = NO_RUMO[g], n = dx ? b.d : b.w, reto = dx > 0 ? o.nx - b.x - b.w : dx < 0 ? b.x : dz > 0 ? o.nz - b.z - b.d : b.z, larg = dx ? o.nz : o.nx; if (reto < 5) return false; for (let i = 0; i < n; i++) if (Mundo.abreEm(b, g, i)) { const r = (dx ? b.z : b.x) + i; if (r >= 1 && r <= larg - 3) return true; } return false; });
/** Fica nos dois módulos logo depois do portal, por onde todo mundo passa. */
const tapaPortal = (b, l) => l.some((q) => { if (q.t !== "portal" || q === b) return false; const [dx, dz] = NO_RUMO[FRENTE[q.vira || "frente"]], x0 = q.x - (dx > 0 ? 2 : 0), x1 = q.x + q.w + (dx < 0 ? 2 : 0), z0 = q.z - (dz > 0 ? 2 : 0), z1 = q.z + q.d + (dz < 0 ? 2 : 0); return b.x < x1 && b.x + b.w > x0 && b.z < z1 && b.z + b.d > z0; });
/** Os blocos altos fora de um caminho inteiro (com subida e descida). `sozinho(o, b)`: nem ligação ele tem. */
export function soltosNoAlto(o) { const l = o.blocos || []; if (o.area !== "mundo" || l.length < 2) return []; const { circuito } = noAlto(l); return [...circuito].filter(([b, c]) => !c.inteiro && !daPonte(b)).map(([b]) => b); }
export const sozinho = (o, b) => !noAlto(o.blocos).ligado(b);
/** As pontes que terminam no ar. */
export const pontesNoAr = (o) => { if (o.area !== "mundo" || !(o.blocos || []).some(daPonte)) return []; const { lig } = noAlto(o.blocos); return o.blocos.filter((p, n) => daPonte(p) && !lig.some((q) => q.por === n)); };
/** Onde uma ponte `t` serve, da melhor para a pior: [{ t, x, z, w, d, de, para }]. `de`: só as que saem deste bloco. */
export function lugaresDaPonte(o, { t = "ponte", de = null } = {}) {
  const D = BLOCOS[t], l = o.blocos || [], saida = []; if (!D || o.area !== "mundo") return saida; const [m0, m1] = [Math.max(...D.min), Math.max(...(D.max || [6, 6]))], alto = noAlto(l), inteiro = (b) => (alto.circuito.get(b) || {}).inteiro;
  for (const a of l.filter(eAlto)) { if (de && a !== de) continue; for (const g of de ? [0, 90, 180, 270] : [0, 90]) for (const f of emFrente(a, g, l, o.nx, o.nz)) {
    if (f.n < m0 || f.n > m1 || alto.juntos(a, f.q)) continue; const [dx, dz] = NO_RUMO[g], n = { t, x: dx < 0 ? f.x - f.n + 1 : f.x, z: dz < 0 ? f.z - f.n + 1 : f.z, w: dx ? f.n : 1, d: dz ? f.n : 1 };
    // primeiro as que completam um caminho; ligar quem já está junto por outro lado é a última escolha
    if (cabeBloco(n, l, o.nx, o.nz)) saida.push({ ...n, de: a, para: f.q, custo: f.n + f.fora * 0.7 + (tapaPortal(n, l) ? 6 : 0) + (alto.circuito.get(a) === alto.circuito.get(f.q) ? 12 : inteiro(a) !== inteiro(f.q) ? -5 : inteiro(a) ? 3 : 0) }); } }
  return saida.sort((p, q) => p.custo - q.custo);
}
/**
 * O conserto do bloco alto que ficou solto, do menor para o maior: a ponte que serve; mudar o bloco de lugar até encostar
 * noutro alto ou ficar de frente para ele; pôr uma descida encostada. { ponte, desce, x, z, com } (x e z: onde o bloco
 * fica) ou null. `avisos(o)` conta os problemas: o conserto nunca cria outro.
 */
export function comoLigar(o, b, avisos = null) {
  const l = o.blocos, outros = l.filter((q) => q !== b), eu = noAlto(l).circuito.get(b), meus = eu ? eu.membros.map((n) => l[n]).filter((q) => !daPonte(q)) : [b], quantos = (blocos) => soltosNoAlto({ ...o, blocos }).length, antes = quantos(l), base = avisos ? avisos(o) : 0, limpo = ({ t, x, z, w, d }) => ({ t, x, z, w, d });
  const melhora = (blocos, igual) => (igual ? quantos(blocos) <= antes : quantos(blocos) < antes) && (!avisos || avisos({ ...o, blocos }) <= base), pontes = meus.flatMap((q) => lugaresDaPonte(o, { de: q })).filter((p) => !meus.includes(p.para)).sort((p, q) => p.custo - q.custo).slice(0, 8);
  // quem está sozinho e de frente para outro alto se liga nele, mesmo que a descida ainda falte: é o conserto seguinte
  for (const p of pontes) if (melhora([...l, limpo(p)], meus.length === 1)) return { ponte: limpo(p), x: b.x, z: b.z, com: p.para, de: p.de };
  const mudar = (igual) => {
    if (meus.length > 1) return null; const lugares = []; let provas = 0; for (let z = 0; z <= o.nz - b.d; z++) for (let x = 0; x <= o.nx - b.w; x++) { const n = Math.abs(x - b.x) + Math.abs(z - b.z), q = { ...b, x, z }; if (n && !tapaPortal(q, outros) && cabeBloco(q, outros, o.nx, o.nz)) lugares.push([n, q]); }
    for (const [, n] of lugares.sort((p, q) => p[0] - q[0])) { const q = { ...o, blocos: [...outros, n] }, a = noAlto(q.blocos), perto = outros.find((v) => eAlto(v) && a.juntos(v, n)); if (perto) { if (melhora(q.blocos, igual)) return { ponte: null, x: n.x, z: n.z, com: perto, de: b }; } else { const p = lugaresDaPonte(q, { de: n })[0]; if (p && melhora([...q.blocos, limpo(p)], igual)) return { ponte: limpo(p), x: n.x, z: n.z, com: p.para, de: b }; } if (++provas > 60) break; }
    return null;
  };
  const mudou = mudar(false); if (mudou) return mudou;
  if (!eu || !eu.desce) for (const t of ["tubo", "pistas"]) {
    const D = BLOCOS[t], achou = []; if (!D) continue; for (const [w, d] of [[D.w, D.d], D.min]) for (const v of ["frente", "dir", "esq", "tras"]) { const [lw, ld] = v === "frente" || v === "tras" ? [w, d] : [d, w]; for (let z = 0; z <= o.nz - ld; z++) for (let x = 0; x <= o.nx - lw; x++) { const n = { t, x, z, w: lw, d: ld, vira: v }; if (!cabeBloco(n, l, o.nx, o.nz) || tapaPortal(n, l)) continue; const a = noAlto([...l, n]), q = meus.find((m) => a.juntos(m, n)); if (q) achou.push({ n, q }); } }
    for (const { n, q } of achou.slice(0, 24)) if (melhora([...l, n])) return { ponte: null, desce: n, x: b.x, z: b.z, com: q, de: b };
  }
  return mudar(true);
}
/** Depois de mover ou tirar um bloco (`quem`): a ponte que ficou no ar é refeita, de preferência entre os mesmos dois, ou sai. Devolve o que mudou, em palavras. */
export function religar(o, quem = null) {
  const feito = []; for (const p of pontesNoAr(o)) {
    o.blocos = o.blocos.filter((q) => q !== p); const alto = noAlto(o.blocos), emX = p.w >= p.d, ponta = (emX ? [[p.x - 1, p.z, 90, p.z], [p.x + p.w, p.z, 270, p.z]] : [[p.x, p.z - 1, 0, p.x], [p.x, p.z + p.d, 180, p.x]]).map(([x, z, g, q]) => { const b = quemEsta(o.blocos, x, z); return b && b !== quem && eAlto(b) && Mundo.abreEm(b, g, q - (emX ? b.z : b.x)) ? b : null; }).find(Boolean) || null;
    const l = lugaresDaPonte(o, { t: p.t, de: ponta || (quem && o.blocos.includes(quem) && eAlto(quem) ? quem : null) }), n = l.find((q) => q.de === quem || q.para === quem) || l.find((q) => alto.circuito.get(q.de) !== alto.circuito.get(q.para));
    if (n) { o.blocos.push({ ...copiar(p), x: n.x, z: n.z, w: n.w, d: n.d }); feito.push(`${nomeDoBloco(p)}: refiz entre ${nomeDoBloco(n.de)} e ${nomeDoBloco(n.para)}.`); } else feito.push(`${nomeDoBloco(p)} saiu: terminava no ar.`);
  } return feito;
}

/** Liga o que ficou solto lá em cima, sem ninguém pedir (a Arquiteta): refaz as pontes e põe o que falta, sem criar problema novo. { feito: [texto], solto: bloco | null }. */
export function ligarTudo(o, avisos) {
  const feito = religar(o); for (let n = 0; n < 6; n++) { const b = soltosNoAlto(o)[0]; if (!b) break; const j = comoLigar(o, b, avisos); if (!j) return { feito, solto: b }; const andou = j.x !== b.x || j.z !== b.z; Object.assign(b, { x: j.x, z: j.z }); for (const q of [j.ponte, j.desce]) if (q) o.blocos.push({ ...q }); feito.push(j.desce ? `Pus ${nomeDoBloco(j.desce)} encostado em ${nomeDoBloco(j.com)}, para ter descida.` : `Liguei ${nomeDoBloco(j.de)} com ${nomeDoBloco(j.com)}${j.ponte ? " por uma ponte" : ""}${andou ? `, mudando ${nomeDoBloco(b)} de lugar` : ""}.`); }
  return { feito, solto: soltosNoAlto(o)[0] || null };
}

/** Brinquedos da mesma família, encostados e alinhados, viram um só: { objeto, tirar } ou { motivo }. */
export function juntar(lista) {
  const l = lista.filter((o) => o.tipo === "area" && eDeBlocos(o.area)); if (l.length < 2) return { motivo: "Escolha dois ou mais brinquedos de blocos." }; if (l.length < lista.length) return { motivo: "Só brinquedos de blocos se juntam. Tire as outras coisas da escolha." };
  if (l.some((o) => o.area !== l[0].area)) return { motivo: "São famílias diferentes, com módulos diferentes: ficam lado a lado, sem juntar." };
  const base = [...l].sort((a, b) => (b.blocos || []).length - (a.blocos || []).length || b.w * b.d - a.w * a.d)[0], [mx, mz] = moduloDe(base), pc = colunaDe(base), blocos = copiar(base.blocos || []);
  for (const o of l) {
    if (o === base) continue; const dr = giro360((o.r || 0) - (base.r || 0)), q = Math.round(dr / 90) % 4; if (Math.abs(dr - Math.round(dr / 90) * 90) > 1) return { motivo: "Deixe os dois no mesmo alinhamento para juntar." };
    const [ox, oz] = moduloDe(o), pq = colunaDe(o), [px, pz] = q % 2 ? [oz, ox] : [ox, oz]; if (Math.abs(px / mx - 1) > 0.14 || Math.abs(pz / mz - 1) > 0.14) return { motivo: "Os módulos têm tamanhos diferentes. Ajuste a medida de um deles." };
    for (const b of o.blocos || []) {
      const [x, z] = noBrinquedo(base, ...naSala(o, -o.w / 2 + pq / 2 + (b.x + b.w / 2) * ox, -o.d / 2 + pq / 2 + (b.z + b.d / 2) * oz)), n = { ...copiar(b), ...(q % 2 ? { w: b.d, d: b.w } : {}) }, gx = (x + base.w / 2 - pc / 2) / mx - n.w / 2, gz = (z + base.d / 2 - pc / 2) / mz - n.d / 2;
      n.x = Math.round(gx); n.z = Math.round(gz); if (Math.abs(gx - n.x) > 0.4 || Math.abs(gz - n.z) > 0.4) return { motivo: `${nomeDoBloco(b)} ficou no meio de dois módulos. Encoste um no outro e alinhe.` };
      if (q && BLOCOS[b.t].vira) { const a = giro360(FRENTE[b.vira || BLOCOS[b.t].padrao || "frente"] + q * 90); n.vira = Object.keys(FRENTE).find((k) => FRENTE[k] === a); }
      blocos.push(n);
    }
  }
  const x0 = Math.min(...blocos.map((b) => b.x), eAberta(base.area) ? 0 : 99), z0 = Math.min(...blocos.map((b) => b.z), eAberta(base.area) ? 0 : 99), nx = Math.max(...blocos.map((b) => b.x + b.w), eAberta(base.area) ? base.nx : 0) - x0, nz = Math.max(...blocos.map((b) => b.z + b.d), eAberta(base.area) ? base.nz : 0) - z0; if (nx > 40 || nz > 40) return { motivo: "Ficou longe demais: um brinquedo vai até 40 módulos." };
  for (const b of blocos) { b.x -= x0; b.z -= z0; } for (const [i, b] of blocos.entries()) if (!cabeBloco(b, blocos.slice(0, i), nx, nz)) return { motivo: `${nomeDoBloco(b)} ficou em cima de outro bloco. Afaste um pouco e tente de novo.` };
  const [x, z] = naSala(base, -base.w / 2 + pc / 2 + (x0 + nx / 2) * mx, -base.d / 2 + pc / 2 + (z0 + nz / 2) * mz), o = { ...copiar(base), nx, nz, w: a3(nx * mx + pc), d: a3(nz * mz + pc), x: a3(x), z: a3(z), blocos }; if (eElemento(base)) delete o.nome;
  return { objeto: o, tirar: l.filter((q) => q !== base).map((q) => q.id) };
}
/** Os brinquedos da mesma família encostados em `o` (até meio palmo). */
export const vizinhosDe = (o, objetos) => { const f = 0.14, q = corpoDe({ ...o, w: o.w + f * 2, d: o.d + f * 2 }); return objetos.filter((p) => p !== o && p.tipo === "area" && p.area === o.area && !p.travado && Math.abs((((p.r || 0) - (o.r || 0)) % 90 + 90) % 90) < 1 && sobrepoe(q, corpoDe(p))); };

/** O bloco de `o` que está no ponto da sala (o de cima ou o de baixo, pela altura); null no corredor. */
export function blocoNoPonto(o, p) {
  const [mx, mz] = moduloDe(o), pc = colunaDe(o), [lx, lz] = noBrinquedo(o, p[0], p[2]), lim = (v, n) => Math.max(0.02, Math.min(n - 0.02, v)), gx = lim((lx + o.w / 2 - pc / 2) / mx, o.nx), gz = lim((lz + o.d / 2 - pc / 2) / mz, o.nz), l = (o.blocos || []).filter((b) => gx >= b.x && gx <= b.x + b.w && gz >= b.z && gz <= b.z + b.d); if (l.length < 2) return l[0] || null;
  const andar = o.andar || pecasDaArea(o, { pe_direito: 4 }, "colorido").andar || 2, alto = p[1] - (o.y || 0) > andar - 0.12; return l.find((b) => camadasDe(b).some((c) => (alto ? c === 1 || c === 2 : c === 0 || c === 3))) || l[0];
}
/** Onde o bloco novo entra em `o`: encostado nos vizinhos e deixando menos coisa por resolver. null = não coube. */
export function melhorLugar(o, base, espaco, tema, { largura = 0, fundo = 0 } = {}) {
  // a ponte só existe entre dois blocos altos, de frente um para o outro
  if (BLOCOS[base.t].liga && o.area === "mundo") { const p = lugaresDaPonte(o, { t: base.t })[0]; return p ? { ...base, x: p.x, z: p.z, w: p.w, d: p.d } : null; }
  const D = BLOCOS[base.t], tam = [...(largura || fundo ? [[largura || D.w, fundo || D.d]] : []), [D.w, D.d], [D.d, D.w], [Math.min(D.w, 2), Math.min(D.d, 2)], [D.w, Math.min(D.d, 1)], [Math.min(D.w, 2), 1], [1, Math.min(D.w, 2)], D.min].filter(([w, d]) => Math.max(w, d) >= Math.max(...D.min) && Math.min(w, d) >= Math.min(...D.min));
  const cam = camadasDe(base), pq = eAberta(o.area), viz = (b) => { let s = 0; if (b.t === "portal") { const v = b.vira || "frente"; if (v === "frente" ? b.z + b.d === o.nz : v === "tras" ? b.z === 0 : v === "dir" ? b.x + b.w === o.nx : b.x === 0) s += (v === "frente" ? 30 : 20) - Math.abs(b.x + b.w / 2 - o.nx / 2); } for (const q of o.blocos) { if (!camadasDe(q).some((c) => cam.includes(c))) continue; const ox = Math.min(b.x + b.w, q.x + q.w) - Math.max(b.x, q.x), oz = Math.min(b.z + b.d, q.z + q.d) - Math.max(b.z, q.z); if (ox === 0 && oz > 0) s += oz; else if (oz === 0 && ox > 0) s += D.camada === 1 ? ox : -ox; else if (ox > 0 && oz > 0) s += 2; } return D.camada === 1 ? s : o.area === "mundo" && b.t !== "portal" ? s * 0.2 - (b.z + b.d) * 0.3 - (tapaPortal(b, o.blocos) ? 8 : 0) + (eAlto(b) ? ligacaoDe(b) : 0) - (D.vira ? deCara(b, o) : 0) : pq ? s * 0.2 : s - b.z * 0.4; };
  // bloco alto novo prefere o lugar de onde já sai uma passagem para outro alto
  const ligacaoDe = (b) => { const l = [...o.blocos, b]; return o.blocos.some(eAlto) ? (noAlto(l).ligado(b) ? 9 : lugaresDaPonte({ ...o, blocos: l }, { de: b }).length ? 12 : 0) + (soltosNoAlto({ ...o, blocos: l }).length < soltosNoAlto(o).length ? 10 : 0) : temFuturo(b, o) ? 4 : 0; };
  const avisos = (b) => { try { return (pecasDaArea({ ...o, blocos: [...o.blocos, b] }, espaco, tema).avisos || []).length; } catch { return 9; } };
  for (const [w, d] of tam) {
    const l = []; for (let z = 0; z <= o.nz - d; z++) for (let x = 0; x <= o.nx - w; x++) for (const v of D.vira ? [base.vira || D.padrao || "frente", "frente", "esq", "tras", "dir"].filter((q, i, a) => a.indexOf(q) === i) : [undefined]) { const b = { ...base, ...(v ? { vira: v } : {}), x, z, w, d }; if (cabeBloco(b, o.blocos, o.nx, o.nz)) l.push([viz(b), b]); }
    if (l.length) return l.sort((a, b) => b[0] - a[0]).slice(0, o.area === "mundo" ? 40 : D.vira ? 14 : 6).map(([n, b]) => [avisos(b), -n, b]).sort((a, b) => a[0] - b[0] || a[1] - b[1])[0][2];
  }
  return null;
}
/** Aumenta o brinquedo para a direita (ou para a frente) até o bloco caber. Devolve o lugar do bloco, ou null. */
export function crescerPara(o, base, maximo, op = {}) {
  const D = BLOCOS[base.t], [mx, mz] = moduloDe(o), pc = colunaDe(o), w = op.largura || D.w, d = Math.min(op.fundo || D.d, Math.max(o.nz, D.min[1])), nx = o.nx + w, nz = Math.max(o.nz, d); if (nx > 40 || a3(nx * mx + pc) > maximo) return null;
  const [x, z] = naSala(o, ((nx - o.nx) * mx) / 2, ((nz - o.nz) * mz) / 2), b = { ...base, ...(D.vira ? { vira: base.vira || D.padrao || "frente" } : {}), x: o.nx, z: 0, w, d }; Object.assign(o, { nx, nz, w: a3(nx * mx + pc), d: a3(nz * mz + pc), x: a3(x), z: a3(z) }); return b;
}
/** Uma opção de bloco vinda por escrito ("vira" = "esq", "loja" = "mercadinho"): true se valeu. */
export function opcaoDoBloco(b, chave, valor) {
  const D = BLOCOS[b.t], pode = { vira: D.vira && valor in VIRAR, loja: b.t === "loja" && LOJAS_DA_VILA.includes(valor), prova: b.t === "ninja", nivel: b.t === "pulo" && ["alto", "medio", "baixo"].includes(valor), esporte: b.t === "campo" && valor in ESPORTES, arte: ["piso", "torre", "subida"].includes(b.t), fundo: b.t === "campo", feitio: (D.feitios || []).includes(valor), entrada: b.t === "piscina" || b.t === "cubos" }; if (!pode[chave]) return false; if (valor) b[chave] = valor; else delete b[chave]; return true;
}
/** Muda o bloco de lugar para perto do ponto (x, z) da sala, sem sair do brinquedo. false = ali não há módulo livre. */
export function moverBloco(o, b, x, z) {
  const [mx, mz] = moduloDe(o), pc = colunaDe(o), [lx, lz] = noBrinquedo(o, x, z), gx = (lx + o.w / 2 - pc / 2) / mx - b.w / 2, gz = (lz + o.d / 2 - pc / 2) / mz - b.d / 2, outros = o.blocos.filter((q) => q !== b); let m = null;
  for (let k = 0; k <= o.nz - b.d; k++) for (let i = 0; i <= o.nx - b.w; i++) { const n = Math.hypot(i - gx, k - gz); if (n < 1.6 && (!m || n < m.n) && cabeBloco({ ...b, x: i, z: k }, outros, o.nx, o.nz)) m = { n, i, k }; }
  if (!m) return false; b.x = m.i; b.z = m.k; return true;
}
/** Muda o tamanho do bloco, em metros, para módulos inteiros (0 = fica). false = não cabe. */
export function medirBloco(o, b, largura, fundo) {
  const D = BLOCOS[b.t], V = medidasDe(o.area), teto = D.max || [40, 40], outros = o.blocos.filter((q) => q !== b), n = (v, era, i) => (v ? Math.max(D.min[i], Math.min(teto[i], Math.max(1, Math.round((v - V.coluna) / moduloDe(o)[i])))) : era), w = n(largura, b.w, 0), d = n(fundo, b.d, 1);
  for (let k = b.z; k >= Math.max(0, b.z - d + 1); k--) for (let i = b.x; i >= Math.max(0, b.x - w + 1); i--) if (cabeBloco({ ...b, x: i, z: k, w, d }, outros, o.nx, o.nz)) { Object.assign(b, { x: i, z: k, w, d }); return true; } return false;
}
/** Vira o bloco para o rumo pedido na sala (0 = para a frente dela). false = este bloco não tem lado. */
export function virarBloco(o, b, graus) { if (!BLOCOS[b.t].vira) return false; const a = giro360(Math.round((graus - (o.r || 0)) / 90) * 90); b.vira = Object.keys(FRENTE).find((k) => FRENTE[k] === a) || "frente"; return true; }
/** Põe outro bloco onde estava `b`, do mesmo tamanho quando dá. Devolve o novo, ou null (e nada muda). */
export function trocarBloco(o, b, t, espaco, tema) {
  const D = BLOCOS[t]; if (!D || (D.fam || "blocos") !== o.area) return null; const teto = D.max || [40, 40], outros = o.blocos.filter((q) => q !== b), base = { t, ...(D.camada === 1 && b.n ? { n: b.n } : {}), ...(D.vira ? { vira: BLOCOS[b.t].vira ? b.vira || BLOCOS[b.t].padrao || "frente" : D.padrao || "frente" } : {}), ...(t === "loja" ? { loja: LOJAS_DA_VILA[outros.filter((q) => q.t === "loja").length % LOJAS_DA_VILA.length] } : {}) };
  const w = Math.max(D.min[0], Math.min(teto[0], b.w)), d = Math.max(D.min[1], Math.min(teto[1], b.d)); let novo = null; for (let k = b.z; !novo && k > b.z - d && k >= 0; k--) for (let i = b.x; !novo && i > b.x - w && i >= 0; i--) { const q = { ...base, x: i, z: k, w, d }; if (cabeBloco(q, outros, o.nx, o.nz)) novo = q; }
  novo = novo || melhorLugar({ ...o, blocos: outros }, base, espaco, tema); if (!novo) return null; o.blocos[o.blocos.indexOf(b)] = novo; return novo;
}
export const baseServe = (o, v) => v in (o.area === "parque" ? VOLTA_DO_PARQUE : o.area === "mundo" ? Mundo.MARES : BASES);

/* ---------------------------------------------------------------- a coleção */
/** O conjunto de `objetos` em volta do centro dele: { objetos, w, d, h }. */
export function empacotar(objetos) {
  const q = objetos.map(corpoDe), x0 = Math.min(...q.map((c) => c.x0)), x1 = Math.max(...q.map((c) => c.x1)), z0 = Math.min(...q.map((c) => c.z0)), z1 = Math.max(...q.map((c) => c.z1)), cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, so = objetos.length === 1 ? objetos[0] : null;
  // uma coisa só é guardada de frente, na medida dela
  const l = objetos.map((o) => { const n = copiar(o); delete n.travado; delete n.nota; if (so) Object.assign(n, { x: 0, z: 0, r: 0 }); else Object.assign(n, { x: a3(o.x - cx), z: a3(o.z - cz) }); return n; });
  return { objetos: l, w: a3(so ? so.w : x1 - x0), d: a3(so ? so.d : z1 - z0), h: a3(Math.max(...objetos.map((o) => (o.y || 0) + (o.h || (o.tipo === "area" ? medidaDoElemento(o, { pe_direito: 4 }, "colorido")[2] : 0) || 0)))) };
}
/** A faixa livre que o conjunto pede em volta, juntando a de cada coisa. */
export function usoDoConjunto(g, catalogo) {
  const u = { frente: 0, tras: 0, esq: 0, dir: 0 }; for (const o of g.objetos) { const k = usoDe(o, catalogo), q = corpoDe(o), z = corpoDe({ ...o, x: o.x, z: o.z, w: o.w + k.lados * 2, d: o.d }); u.esq = Math.max(u.esq, -g.w / 2 - z.x0); u.dir = Math.max(u.dir, z.x1 - g.w / 2); const v = Math.round(giro360(o.r || 0) / 90) % 4; if (v === 0) { u.frente = Math.max(u.frente, q.z1 + k.frente - g.d / 2); u.tras = Math.max(u.tras, -g.d / 2 - q.z0 + k.tras); } else if (v === 2) u.tras = Math.max(u.tras, k.frente - (q.z0 + g.d / 2)); else if (v === 1) u.dir = Math.max(u.dir, q.x1 + k.frente - g.w / 2); else u.esq = Math.max(u.esq, k.frente - (q.x0 + g.w / 2)); }
  return { frente: a3(Math.max(0, u.frente)), tras: a3(Math.max(0, u.tras)), lados: a3(Math.max(0, u.esq, u.dir)) };
}
/** O conjunto como uma coisa só, para o motor achar o lugar. */
export const blocoDoConjunto = (g, catalogo) => ({ id: novoId(), tipo: "conjunto", ref: g.id, nome: g.nome, w: g.w, d: g.d, h: g.h, uso: usoDoConjunto(g, catalogo), conteudo: { nome: g.nome, objetos: g.objetos } });
/** O lugar mais perto de `perto` (ou do meio) onde a coisa cabe pela medida, mesmo sem a faixa livre em volta: { x, z, r } ou null. A frente de cada entrada fica livre também aqui. */
export function lugarPelaMedida(doc, o, perto = null) {
  const s = prepararSala(doc.espaco), outros = doc.objetos.filter((q) => q.id !== o.id && (q.y || 0) < 1.9).map(corpoDe), tapadas = doc.objetos.filter((q) => q.id !== o.id && q.tipo === "area" && !q.livre).flatMap((q) => faixasDe(q, {}, s.pe).map((f) => f.q)), minhas = acessosLocais(o, s.pe), cx = perto ? perto[0] : (s.x0 + s.x1) / 2, cz = perto ? perto[1] : (s.z0 + s.z1) / 2; let melhor = null;
  for (const r of minhas.length ? [0, 90, 180, 270].map((g) => (o.r || 0) + g) : [o.r || 0, (o.r || 0) + 90]) { const m = corpoDe({ ...o, x: 0, z: 0, r }), hx = (m.x1 - m.x0) / 2, hz = (m.z1 - m.z0) / 2, eixo = (a, b, h) => { const l = [], n = b - a - 2 * h; if (n < -0.001) return l; const p = Math.max(1, Math.min(60, Math.ceil(n / 0.2))); for (let i = 0; i <= p; i++) l.push(a + h + (n * i) / p); return l; };
    for (const x of eixo(s.x0 + 0.02, s.x1 - 0.02, hx)) for (const z of eixo(s.z0 + 0.02, s.z1 - 0.02, hz)) { const d = Math.hypot(x - cx, z - cz) + (r === (o.r || 0) ? 0 : 0.5); if (melhor && d >= melhor.d) continue; const q = corpoDe({ ...o, x, z, r }); if (!cabeNaSala(q, s) || outros.some((k) => sobrepoe(q, k)) || s.obstaculos.some((b) => sobrepoe(q, b.q)) || tapadas.some((k) => sobrepoe(q, k)) || minhas.some((a) => { const f = faixaNaSala(a, { x, z, r }); return naParede(f, s) || outros.some((k) => sobrepoe(f.q, k)); })) continue; melhor = { x: a3(x), z: a3(z), r: giro360(r), d }; } if (melhor) break; }
  return melhor && { x: melhor.x, z: melhor.z, r: melhor.r };
}
