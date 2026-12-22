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
     empacotar(objetos)       o conjunto escolhido, pronto para a coleção
     desempacotar(g, lugar)   o conjunto guardado, posto na sala
   ====================================================================== */
import { BLOCOS, BASES, VIRAR, camadasDe, cabeBloco, moduloDe, vaoDe, eDeBlocos, blocosDa, MEDIDAS } from "./blocos.js";
import { MEDIDAS_DO_PARQUE, VOLTA_DO_PARQUE } from "./parque.js";
import { ESPORTES, LOJAS_DA_VILA, NOMES_DAS_LOJAS } from "./casa.js";
import { novoId, novaArea, corpoDe, usoDe, cabeNaSala, sobrepoe, prepararSala } from "./motor.js";
export { desempacotar } from "./motor.js";
import { pecasDaArea } from "./estruturas.js";

const a3 = (v) => Math.round(v * 1000) / 1000, RAD = Math.PI / 180, copiar = (o) => JSON.parse(JSON.stringify(o)), giro360 = (r) => ((r % 360) + 360) % 360;
const FRENTE = { frente: 0, dir: 90, tras: 180, esq: 270 }, colunaDe = (o) => (o.area === "parque" ? MEDIDAS_DO_PARQUE : MEDIDAS).coluna;
/** Do brinquedo para a sala e da sala para o brinquedo. */
const naSala = (o, lx, lz) => { const s = Math.sin((o.r || 0) * RAD), c = Math.cos((o.r || 0) * RAD); return [o.x + lx * c + lz * s, o.z - lx * s + lz * c]; };
const noBrinquedo = (o, x, z) => { const s = Math.sin((o.r || 0) * RAD), c = Math.cos((o.r || 0) * RAD), dx = x - o.x, dz = z - o.z; return [dx * c - dz * s, dx * s + dz * c]; };

export const nomeDoBloco = (b) => (b.t === "loja" && NOMES_DAS_LOJAS[b.loja]) || (BLOCOS[b.t] || {}).nome || "Bloco";
/** Os blocos que existem sozinhos: a escada de entrada e o vão só fazem sentido dentro do parque. */
export const ELEMENTOS = { parque: Object.keys(blocosDa("parque")).filter((t) => t !== "vao"), blocos: Object.keys(blocosDa("blocos")) };
export const eElemento = (o) => o.tipo === "area" && eDeBlocos(o.area) && (o.blocos || []).length === 1;

/** O bloco `t` sozinho na sala, na medida de fábrica (ou na pedida, arredondada para módulos inteiros). */
export function novoElemento(t, { pe = 4, largura = 0, fundo = 0, dados = {} } = {}) {
  const D = BLOCOS[t]; if (!D) return null; const area = D.fam || "blocos", V = area === "parque" ? MEDIDAS_DO_PARQUE : MEDIDAS, teto = D.max || [12, 12], n = (v, p, i) => Math.max(D.min[i], Math.min(teto[i], v ? Math.max(1, Math.round((v - V.coluna) / V.modulo)) : p)), w = n(largura, D.w, 0), d = n(fundo, D.d, 1);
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
/** Tira do brinquedo as fileiras vazias das pontas, sem sair do lugar (o parque fica: ali é corredor). */
export function enxugar(o) {
  const l = o.blocos || []; if (!l.length || o.area === "parque") return o; const [mx, mz] = moduloDe(o), pc = colunaDe(o), x0 = Math.min(...l.map((b) => b.x)), z0 = Math.min(...l.map((b) => b.z)), nx = Math.max(...l.map((b) => b.x + b.w)) - x0, nz = Math.max(...l.map((b) => b.z + b.d)) - z0;
  if (nx === o.nx && nz === o.nz) return o; const [x, z] = naSala(o, -o.w / 2 + pc / 2 + (x0 + nx / 2) * mx, -o.d / 2 + pc / 2 + (z0 + nz / 2) * mz);
  for (const b of l) { b.x -= x0; b.z -= z0; } return Object.assign(o, { nx, nz, w: a3(nx * mx + pc), d: a3(nz * mz + pc), x: a3(x), z: a3(z) });
}
/** Tira o bloco `b` de dentro de `o` e devolve o elemento, no lugar em que estava. `o` fica sem ele (e pode ficar vazio). */
export function soltarBloco(o, b) { const e = comoElemento(o, b); o.blocos = o.blocos.filter((q) => q !== b); enxugar(o); return e; }

/** Brinquedos da mesma família, encostados e alinhados, viram um só: { objeto, tirar } ou { motivo }. */
export function juntar(lista) {
  const l = lista.filter((o) => o.tipo === "area" && eDeBlocos(o.area)); if (l.length < 2) return { motivo: "Escolha dois ou mais brinquedos de blocos." }; if (l.length < lista.length) return { motivo: "Só brinquedos de blocos se juntam. Tire as outras coisas da escolha." };
  if (l.some((o) => o.area !== l[0].area)) return { motivo: "O brinquedão e o parque de trampolins têm módulos diferentes: eles ficam lado a lado, sem juntar." };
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
  const x0 = Math.min(...blocos.map((b) => b.x), base.area === "parque" ? 0 : 99), z0 = Math.min(...blocos.map((b) => b.z), base.area === "parque" ? 0 : 99), nx = Math.max(...blocos.map((b) => b.x + b.w), base.area === "parque" ? base.nx : 0) - x0, nz = Math.max(...blocos.map((b) => b.z + b.d), base.area === "parque" ? base.nz : 0) - z0; if (nx > 40 || nz > 40) return { motivo: "Ficou longe demais: um brinquedo vai até 40 módulos." };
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
  const D = BLOCOS[base.t], tam = [...(largura || fundo ? [[largura || D.w, fundo || D.d]] : []), [D.w, D.d], [D.d, D.w], [Math.min(D.w, 2), Math.min(D.d, 2)], [D.w, Math.min(D.d, 1)], [Math.min(D.w, 2), 1], [1, Math.min(D.w, 2)], D.min].filter(([w, d]) => Math.max(w, d) >= Math.max(...D.min) && Math.min(w, d) >= Math.min(...D.min));
  const cam = camadasDe(base), pq = o.area === "parque", viz = (b) => { let s = 0; for (const q of o.blocos) { if (!camadasDe(q).some((c) => cam.includes(c))) continue; const ox = Math.min(b.x + b.w, q.x + q.w) - Math.max(b.x, q.x), oz = Math.min(b.z + b.d, q.z + q.d) - Math.max(b.z, q.z); if (ox === 0 && oz > 0) s += oz; else if (oz === 0 && ox > 0) s += D.camada === 1 ? ox : -ox; else if (ox > 0 && oz > 0) s += 2; } return D.camada === 1 ? s : pq ? s * 0.2 : s - b.z * 0.4; };
  const avisos = (b) => { try { return (pecasDaArea({ ...o, blocos: [...o.blocos, b] }, espaco, tema).avisos || []).length; } catch { return 9; } };
  for (const [w, d] of tam) {
    const l = []; for (let z = 0; z <= o.nz - d; z++) for (let x = 0; x <= o.nx - w; x++) for (const v of D.vira ? [base.vira || D.padrao || "frente", "frente", "esq", "tras", "dir"].filter((q, i, a) => a.indexOf(q) === i) : [undefined]) { const b = { ...base, ...(v ? { vira: v } : {}), x, z, w, d }; if (cabeBloco(b, o.blocos, o.nx, o.nz)) l.push([viz(b), b]); }
    if (l.length) return l.sort((a, b) => b[0] - a[0]).slice(0, D.vira ? 14 : 6).map(([n, b]) => [avisos(b), -n, b]).sort((a, b) => a[0] - b[0] || a[1] - b[1])[0][2];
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
  const D = BLOCOS[b.t], pode = { vira: D.vira && valor in VIRAR, loja: b.t === "loja" && LOJAS_DA_VILA.includes(valor), prova: b.t === "ninja", nivel: b.t === "pulo" && ["alto", "medio", "baixo"].includes(valor), esporte: b.t === "campo" && valor in ESPORTES, arte: ["piso", "torre", "subida"].includes(b.t), fundo: b.t === "campo", entrada: b.t === "piscina" || b.t === "cubos" }; if (!pode[chave]) return false; if (valor) b[chave] = valor; else delete b[chave]; return true;
}
/** Muda o bloco de lugar para perto do ponto (x, z) da sala, sem sair do brinquedo. false = ali não há módulo livre. */
export function moverBloco(o, b, x, z) {
  const [mx, mz] = moduloDe(o), pc = colunaDe(o), [lx, lz] = noBrinquedo(o, x, z), gx = (lx + o.w / 2 - pc / 2) / mx - b.w / 2, gz = (lz + o.d / 2 - pc / 2) / mz - b.d / 2, outros = o.blocos.filter((q) => q !== b); let m = null;
  for (let k = 0; k <= o.nz - b.d; k++) for (let i = 0; i <= o.nx - b.w; i++) { const n = Math.hypot(i - gx, k - gz); if (n < 1.6 && (!m || n < m.n) && cabeBloco({ ...b, x: i, z: k }, outros, o.nx, o.nz)) m = { n, i, k }; }
  if (!m) return false; b.x = m.i; b.z = m.k; return true;
}
/** Muda o tamanho do bloco, em metros, para módulos inteiros (0 = fica). false = não cabe. */
export function medirBloco(o, b, largura, fundo) {
  const D = BLOCOS[b.t], V = o.area === "parque" ? MEDIDAS_DO_PARQUE : MEDIDAS, teto = D.max || [40, 40], outros = o.blocos.filter((q) => q !== b), n = (v, era, i) => (v ? Math.max(D.min[i], Math.min(teto[i], Math.max(1, Math.round((v - V.coluna) / moduloDe(o)[i])))) : era), w = n(largura, b.w, 0), d = n(fundo, b.d, 1);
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
export const baseServe = (o, v) => v in (o.area === "parque" ? VOLTA_DO_PARQUE : BASES);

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
/** O lugar mais perto de `perto` (ou do meio) onde a coisa cabe pela medida, mesmo sem a faixa livre em volta: { x, z, r } ou null. */
export function lugarPelaMedida(doc, o, perto = null) {
  const s = prepararSala(doc.espaco), outros = doc.objetos.filter((q) => q.id !== o.id && (q.y || 0) < 1.9).map(corpoDe), cx = perto ? perto[0] : (s.x0 + s.x1) / 2, cz = perto ? perto[1] : (s.z0 + s.z1) / 2; let melhor = null;
  for (const r of [o.r || 0, (o.r || 0) + 90]) { const m = corpoDe({ ...o, x: 0, z: 0, r }), hx = (m.x1 - m.x0) / 2, hz = (m.z1 - m.z0) / 2, eixo = (a, b, h) => { const l = [], n = b - a - 2 * h; if (n < -0.001) return l; const p = Math.max(1, Math.min(60, Math.ceil(n / 0.2))); for (let i = 0; i <= p; i++) l.push(a + h + (n * i) / p); return l; };
    for (const x of eixo(s.x0 + 0.02, s.x1 - 0.02, hx)) for (const z of eixo(s.z0 + 0.02, s.z1 - 0.02, hz)) { const d = Math.hypot(x - cx, z - cz) + (r === (o.r || 0) ? 0 : 0.5); if (melhor && d >= melhor.d) continue; const q = corpoDe({ ...o, x, z, r }); if (!cabeNaSala(q, s) || outros.some((k) => sobrepoe(q, k)) || s.obstaculos.some((b) => sobrepoe(q, b.q))) continue; melhor = { x: a3(x), z: a3(z), r: giro360(r), d }; } if (melhor) break; }
  return melhor && { x: melhor.x, z: melhor.z, r: melhor.r };
}
