/* ======================================================================
   O PASSEIO pelo projeto: a rota de quem visita o espaço. Entra pela porta,
   vai primeiro aos brinquedos principais e deixa as máquinas e o apoio para
   depois. Nos brinquedos comuns para na frente; no mundo de bolinhas e no
   parque de trampolins ENTRA: passa o portal, anda pelo mar, sobe por
   dentro, atravessa o circuito alto e desce escorregando (andavel.js diz
   onde se pisa). Só cálculo: a tela do cliente, o vídeo e o Blender usam a
   mesma rota.
   ====================================================================== */
import { prepararSala, corpoDe, partesDe, nomeDe, dentroDoContorno, APOIO } from "./motor.js";
import { andavelDe, noRet } from "./andavel.js";
import { circuitoDe, vidaDoModulo } from "./circuito.js";
import { vidaDaPeca } from "./historia.js";

const RAD = Math.PI / 180;
/** A frente de um objeto: { x, z (o ponto de quem olha), alvo: [x, y, z], giro (graus, para onde a frente aponta) }. */
export function frenteDe(o, dist) {
  const s = Math.sin((o.r || 0) * RAD), c = Math.cos((o.r || 0) * RAD), h = o.h || 1.2, d = dist ?? Math.max(1.1, Math.max(o.w * 0.62, h * 0.85));
  return { x: o.x + s * (o.d / 2 + d), z: o.z + c * (o.d / 2 + d), alvo: [o.x, (o.y || 0) + Math.min(h * 0.5, 1.7), o.z], giro: o.r || 0 };
}
/** Quem se visita primeiro: os brinquedos grandes, depois os outros, as máquinas e, por último, o apoio (sapateira, balcão, bancos). */
const vez = (o) => (o.tipo === "area" ? (["mundo", "parque", "blocos", "brinquedao"].includes(o.area) || o.w * o.d >= 12 ? 0 : 1) : o.tipo === "criado" ? 1 : o.tipo === "item" ? 2 : 3);
/** A ordem de visita (a do zoom ‹ › também): em cada grupo, sempre o mais perto. As máquinas iguais lado a lado contam uma vez. */
export function sequencia(doc) {
  const s = prepararSala(doc.espaco), porta = s.portas[0], ini = porta ? porta.meio : [0, s.z1], faltam = doc.objetos.filter((o) => o.tipo !== "peca" || !o.grupo || doc.objetos.find((q) => q.grupo === o.grupo) === o), saida = [];
  let [x, z] = ini;
  while (faltam.length) { const agora = Math.min(...faltam.map(vez)); let m = 0, dm = 1e9; faltam.forEach((o, i) => { const d = Math.hypot(o.x - x, o.z - z); if (vez(o) === agora && d < dm) { dm = d; m = i; } }); const o = faltam.splice(m, 1)[0]; saida.push(o.id); x = o.x; z = o.z; }
  return saida;
}

const DEGRAU = 0.62; // o que uma criança sobe de uma vez (o meio piso tem até 52 cm)
/**
 * A malha do que é livre para o visitante, com 25 cm de folga. Com `dentro`, os brinquedos em que se entra ganham os pisos deles: cada casa da
 * malha pode ter vários andares (`nos`: { n, y, m }), e só se passa de um para o outro por degrau, rampa ou passagem.
 */
class Chao {
  constructor(doc, catalogo, { dentro = false } = {}) {
    const s = (this.sala = prepararSala(doc.espaco)); this.g = Math.max(0.2, Math.max(s.x1 - s.x0, s.z1 - s.z0) / 160);
    this.nx = Math.ceil((s.x1 - s.x0) / this.g) + 1; this.nz = Math.ceil((s.z1 - s.z0) / this.g) + 1; this.livre = new Uint8Array(this.nx * this.nz);
    const entra = (this.entra = new Map()); if (dentro) for (const o of doc.objetos) { const a = andavelDe(o, doc); if (a && a.porta) entra.set(o.id, a); }
    const corpos = doc.objetos.filter((o) => !entra.has(o.id) && (o.y || 0) < 1.9 && !(o.tipo === "area" && o.area === "campo") && !(o.tipo === "peca" && o.h < 0.1)).flatMap((o) => { const ps = partesDe(o, catalogo, s.pe); return ps ? ps.filter((k) => k.y < 1.9 && !k.uso).map((k) => k.q) : [corpoDe(o)]; }).concat(s.obstaculos.map((q) => q.q)), folga = 0.25;
    const barra = [...entra.values()].flatMap((a) => a.barra);
    for (let k = 0; k < this.nz; k++) for (let i = 0; i < this.nx; i++) {
      const x = s.x0 + i * this.g, z = s.z0 + k * this.g;
      if (!dentroDoContorno(x, z, s.contorno)) continue;
      let ok = true;
      for (const l of s.lados) { const dx = x - l.a[0], dz = z - l.a[1], t = dx * l.u[0] + dz * l.u[1]; if (t > -folga && t < l.L + folga && Math.abs(dx * l.n[0] + dz * l.n[1]) < folga) { ok = false; break; } }
      if (ok) for (const q of corpos) { const dx = x - q.cx, dz = z - q.cz, lx = dx * q.c - dz * q.s, lz = dx * q.s + dz * q.c; if (Math.abs(lx) < q.hw + folga && Math.abs(lz) < q.hd + folga) { ok = false; break; } }
      if (ok) for (const q of barra) if (noRet(q, x, z, q.fino ? 0.08 : 0.16) && !(q.menos || []).some((c) => noRet(c, x, z))) { ok = false; break; }
      if (ok) this.livre[k * this.nx + i] = 1;
    }
    this.N = this.nx * this.nz; this.nos = []; this.andares = new Map();
    for (const [id, a] of entra) for (const q of a.pisos) { const { ret } = q, R = Math.hypot(ret.hw, ret.hd), [i0, k0] = this.cel(ret.cx - R, ret.cz - R), [i1, k1] = this.cel(ret.cx + R, ret.cz + R); for (let k = k0; k <= k1; k++) for (let i = i0; i <= i1; i++) { const n = k * this.nx + i, p = noRet(ret, ...this.ponto(n)); if (!p) continue; const y = q.y(...p), l = this.andares.get(n) || [], j = l.find((v) => Math.abs(this.nos[v].y - y) < 0.12); if (j !== undefined) { if (this.nos[j].m !== null && q.m === null) this.nos[j].m = null; continue; } l.push(this.nos.length); this.andares.set(n, l); this.nos.push({ n, y, m: q.m, id }); } }
  }
  /** Os pontos da malha: 0..N-1 é o piso do salão; dali em diante, os andares. */
  no(v) { return v < this.N ? { n: v, y: 0, m: null, id: null } : this.nos[v - this.N]; }
  daqui(n) { return [...(this.livre[n] ? [n] : []), ...(this.andares.get(n) || []).map((j) => this.N + j)]; }
  passa(a, b) { return Math.abs(a.y - b.y) <= DEGRAU && (a.m === b.m || a.m === null || b.m === null || a.y < 0.1 || b.y < 0.1); }
  /** O piso debaixo de quem está em (x, z) vindo da altura `y`: o mais alto que se alcança com um passo. `null`: não passa. */
  alturaEm(x, z, y = 0, m) { const [i, k] = this.cel(x, z), l = this.daqui(k * this.nx + i).map((v) => this.no(v)).filter((q) => Math.abs(q.y - y) <= DEGRAU && (m === undefined || this.passa({ y, m }, q))); if (!l.length) return null; const q = l.reduce((a, b) => (b.y > a.y ? b : a)); this.modulo = q.m; return q.y; }
  /** O ponto da malha mais perto de (x, z) na altura `y` (e no módulo `m`, se vier). */
  noPerto(x, z, y = 0, m = null) { let melhor = -1, dm = 1e9; const ver = (v) => { const q = this.no(v); if (m !== null && v >= this.N && q.m !== m) return; const [a, b] = this.ponto(q.n), d = Math.hypot(a - x, b - z) + Math.abs(q.y - y) * 3; if (d < dm) { dm = d; melhor = v; } }; if (y > 0.3) this.nos.forEach((q, j) => ver(this.N + j)); else { const n = this.perto(x, z); if (n >= 0) ver(n); } return melhor; }
  cel(x, z) { return [Math.max(0, Math.min(this.nx - 1, Math.round((x - this.sala.x0) / this.g))), Math.max(0, Math.min(this.nz - 1, Math.round((z - this.sala.z0) / this.g)))]; }
  ponto(n) { return [this.sala.x0 + (n % this.nx) * this.g, this.sala.z0 + Math.floor(n / this.nx) * this.g]; }
  eLivre(x, z) { const [i, k] = this.cel(x, z); return this.livre[k * this.nx + i] === 1; }
  perto(x, z) { const [i, k] = this.cel(x, z); if (this.livre[k * this.nx + i]) return k * this.nx + i; for (let r = 1; r < 40; r++) for (let a = -r; a <= r; a++) for (const [di, dk] of [[a, -r], [a, r], [-r, a], [r, a]]) { const ii = i + di, kk = k + dk; if (ii >= 0 && kk >= 0 && ii < this.nx && kk < this.nz && this.livre[kk * this.nx + ii]) return kk * this.nx + ii; } return -1; }
  /** O caminho entre dois pontos: [[x, z], ...] ou null. */
  caminho(a, b) {
    const ini = this.perto(...a), fim = this.perto(...b); if (ini < 0 || fim < 0) return null;
    const custo = new Float32Array(this.livre.length).fill(1e9), de = new Int32Array(this.livre.length).fill(-1), fila = [[0, ini]], [fx, fz] = [fim % this.nx, Math.floor(fim / this.nx)]; custo[ini] = 0;
    const por = (v) => { fila.push(v); let i = fila.length - 1; while (i) { const p = (i - 1) >> 1; if (fila[p][0] <= fila[i][0]) break; [fila[p], fila[i]] = [fila[i], fila[p]]; i = p; } }, tirar = () => { const t = fila[0], u = fila.pop(); if (fila.length) { fila[0] = u; let i = 0; for (;;) { let m = i; for (const c of [2 * i + 1, 2 * i + 2]) if (c < fila.length && fila[c][0] < fila[m][0]) m = c; if (m === i) break; [fila[m], fila[i]] = [fila[i], fila[m]]; i = m; } } return t; };
    while (fila.length) {
      const [, n] = tirar(); if (n === fim) break; const i = n % this.nx, k = Math.floor(n / this.nx);
      for (let di = -1; di <= 1; di++) for (let dk = -1; dk <= 1; dk++) { if (!di && !dk) continue; const ii = i + di, kk = k + dk; if (ii < 0 || kk < 0 || ii >= this.nx || kk >= this.nz) continue; const m = kk * this.nx + ii; if (!this.livre[m] || (di && dk && (!this.livre[k * this.nx + ii] || !this.livre[kk * this.nx + i]))) continue; const c = custo[n] + (di && dk ? 1.414 : 1); if (c < custo[m] - 1e-6) { custo[m] = c; de[m] = n; por([c + Math.hypot(ii - fx, kk - fz), m]); } }
    }
    if (ini !== fim && de[fim] < 0) return null;
    const c = [fim]; while (c[c.length - 1] !== ini) c.push(de[c[c.length - 1]]);
    return this.alisar(c.reverse().map((n) => this.ponto(n)));
  }
  /** O caminho com altura entre dois pontos da malha: [[x, z, y], ...] ou null. Anda pelo meio do piso, não pela beira. */
  caminhoAlto(ini, fim) {
    if (ini < 0 || fim < 0) return null; const T = this.N + this.nos.length, custo = new Float32Array(T).fill(1e9), de = new Int32Array(T).fill(-1); custo[ini] = 0;
    // uma fila por faixa de custo: a malha é pequena e os passos custam de 1 a 3
    const cestos = [[ini]]; let c0 = 0;
    const viz = (v) => { const a = this.no(v), i = a.n % this.nx, k = Math.floor(a.n / this.nx), l = []; for (let di = -1; di <= 1; di++) for (let dk = -1; dk <= 1; dk++) { const ii = i + di, kk = k + dk; if (ii < 0 || kk < 0 || ii >= this.nx || kk >= this.nz) continue; for (const w of this.daqui(kk * this.nx + ii)) { if (w === v) continue; const b = this.no(w); if (!this.passa(a, b)) continue; if (di && dk && ![[ii, k], [i, kk]].every(([p, q]) => this.daqui(q * this.nx + p).some((u) => this.passa(a, this.no(u))))) continue; l.push([w, (di && dk ? 1.414 : di || dk ? 1 : 0.6) + Math.abs(a.y - b.y) * 2]); } } return l; };
    while (c0 < cestos.length) { const l = cestos[c0]; if (!l || !l.length) { c0++; continue; } const v = l.pop(); if (Math.floor(custo[v] * 2) < c0) continue; if (v === fim) break; const q = viz(v), beira = q.length < 8 ? 0.9 : 0; for (const [w, p] of q) { const c = custo[v] + p + beira; if (c < custo[w] - 1e-6) { custo[w] = c; de[w] = v; const k = Math.floor(c * 2); (cestos[k] = cestos[k] || []).push(w); } } }
    if (ini !== fim && de[fim] < 0) return null; const c = [fim]; while (c.at(-1) !== ini) c.push(de[c.at(-1)]);
    const p = c.reverse().map((v) => { const q = this.no(v); return [...this.ponto(q.n), q.y, q.m]; }); return this.alisarAlto(p);
  }
  /** Onde o caminho é plano, corta reto; na subida fica passo a passo. */
  alisarAlto(p) { const s = [p[0]]; let i = 0; while (i < p.length - 1) { let j = Math.min(p.length - 1, i + 60); const reto = (a, b) => { let y = a[2], m = a[3]; const n = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / (this.g * 0.5)); for (let k = 1; k <= n; k++) { y = this.alturaEm(a[0] + ((b[0] - a[0]) * k) / n, a[1] + ((b[1] - a[1]) * k) / n, y, m); if (y === null || Math.abs(y - a[2]) > 0.1) return false; m = this.modulo; } return Math.abs(y - b[2]) < 0.1; }; while (j > i + 1 && !reto(p[i], p[j])) j--; s.push(p[j]); i = j; } return s; }
  reta(a, b) { const n = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / (this.g * 0.5)); for (let i = 0; i <= n; i++) if (!this.eLivre(a[0] + ((b[0] - a[0]) * i) / n, a[1] + ((b[1] - a[1]) * i) / n)) return false; return true; }
  alisar(p) { const s = [p[0]]; let i = 0; while (i < p.length - 1) { let j = p.length - 1; while (j > i + 1 && !this.reta(p[i], p[j])) j--; s.push(p[j]); i = j; } return s; }
}
/**
 * De onde fotografar `o` dentro da sala: um ponto livre (nunca dentro de uma máquina nem fora da parede), na altura do olho, com a frente dele à
 * vista e o mínimo de coisas no meio. Prefere três quartos de frente, na distância pedida. { x, z, alvo } ou null, se não há lugar.
 */
export function deOndeSeVe(o, doc, catalogo, dist, olho = 1.55, chao = new Chao(doc, catalogo)) {
  const f = frenteDe(o, dist), base = (o.r || 0) * RAD, d = Math.hypot(f.x - o.x, f.z - o.z), alvo = f.alvo, outros = doc.objetos.filter((q) => q !== o && q.tipo !== "peca" && (q.y || 0) < 2.2).map((q) => ({ c: corpoDe(q), y0: q.y || 0, y1: (q.y || 0) + (q.h || 1.5) }));
  let melhor = null, menos = 1e9;
  for (const a of [0.42, -0.42, 0.2, -0.2, 0.68, -0.68, 0, 0.95, -0.95]) for (const k of [1, 0.86, 1.16, 0.72, 1.35]) {
    const x = o.x + Math.sin(base + a) * d * k, z = o.z + Math.cos(base + a) * d * k; if (!dentroDoContorno(x, z, chao.sala.contorno) || !chao.eLivre(x, z)) continue;
    let tapa = 0; for (let i = 1; i < 14; i++) { const t = i / 14, px = x + (alvo[0] - x) * t, pz = z + (alvo[2] - z) * t, py = olho + (alvo[1] - olho) * t; if (outros.some((q) => py > q.y0 && py < q.y1 && noRet(q.c, px, pz))) tapa++; }
    const custo = Math.abs(Math.abs(a) - 0.42) * 0.6 + Math.abs(k - 1) * 1.1 + tapa * 0.5; if (custo < menos) { menos = custo; melhor = { x, z, alvo }; }
  }
  return melhor;
}
export const criarChao = (doc, catalogo, op) => new Chao(doc, catalogo, op);
/** Quem começa a andar pela porta não pode dar de cara com um móvel: perto dela, o lugar e o rumo com a vista mais aberta. */
export function comecoLivre({ x, z, giro }, eLivre, { longe = 4.5 } = {}) {
  const abre = (px, pz, g) => { let d = 0; while (d < longe && eLivre(px + Math.sin(g) * d, pz + Math.cos(g) * d)) d += 0.2; return Math.min(d, longe); }, dx = Math.sin(giro), dz = Math.cos(giro); let melhor = null;
  for (const frente of [0, 0.5, 1]) for (const lado of [0, 0.6, -0.6, 1.2, -1.2, 1.8, -1.8]) {
    const px = x + dx * frente + dz * lado, pz = z + dz * frente - dx * lado; if (!eLivre(px, pz)) continue;
    for (const v of [0, 0.3, -0.3, 0.6, -0.6, 0.95, -0.95]) { const g = giro + v, n = abre(px, pz, g) + 0.35 * (abre(px, pz, g + 0.32) + abre(px, pz, g - 0.32)) - Math.abs(v) * 0.9 - Math.abs(lado) * 0.35 - frente * 0.2; if (!melhor || n > melhor.n + 1e-6) melhor = { n, x: px, z: pz, giro: g }; }
  }
  return melhor ? { x: melhor.x, z: melhor.z, giro: melhor.giro } : { x, z, giro };
}

const OLHO = 1.6, OLHO_ALTO = 1.18, metade = (a, b) => (a + b) / 2;
/** Por onde se começa: logo depois da porta, no ponto mais livre, para a primeira vista não ser a sapateira. */
function chegada(chao, doc) {
  const s = chao.sala, porta = s.portas[0]; if (!porta) return [0, s.z1 - 0.8]; const [nx, nz] = porta.lado.n, [ux, uz] = porta.lado.u || [-nz, nx], larg = Math.min(1.2, (porta.w || porta.l || 1.8) / 2 - 0.3), perto = doc.objetos.filter((o) => (o.h || 1) > 0.3).map(corpoDe); let melhor = null;
  for (let d = 0.6; d <= 2.2; d += 0.2) for (const t of [0, -0.5, 0.5, -1, 1]) { const x = porta.meio[0] + nx * d + ux * t * larg, z = porta.meio[1] + nz * d + uz * t * larg; if (!chao.eLivre(x, z)) continue; let folga = 3; for (const q of perto) { const dx = x - q.cx, dz = z - q.cz, a = Math.max(0, Math.abs(dx * q.c - dz * q.s) - q.hw), b = Math.max(0, Math.abs(dx * q.s + dz * q.c) - q.hd); folga = Math.min(folga, Math.hypot(a, b)); } const nota = Math.min(folga, 1.6) - Math.abs(t) * 0.15 - d * 0.06; if (!melhor || nota > melhor.nota) melhor = { nota, p: [x, z] }; }
  return melhor ? melhor.p : [porta.meio[0] + nx * 0.7, porta.meio[1] + nz * 0.7];
}
/** Os brinquedos altos sem janela: de dentro não se vê nada, então a parada é do lado de fora. */
const FECHADOS = new Set(["robo"]);
/** O que é chato e tem frente: de lado só se vê a beira, então a parada é diante da tela. */
const COM_FRENTE = new Set(["telao"]);
/** O que se visita dentro de um mundo ou de um parque: [{ nome, faz, x, z, y, alvo, vai: "piso" | "sobe" | "desce", pausa }] a partir da entrada. */
function visitaPorDentro(o, a, chao, maximo) {
  const { est, porta } = a, M = est.modulos, g = (o.r || 0) * RAD, sala = (x, z) => [o.x + x * Math.cos(g) + z * Math.sin(g), o.z - x * Math.sin(g) + z * Math.cos(g)], meio = (i) => sala(metade(M[i].x0, M[i].x1), metade(M[i].z0, M[i].z1)), topoDe = (i) => M[i].topo || 1, l = [], feitos = new Set();
  const dentro = chao.noPerto(...porta.dentro, porta.y || 0); if (dentro < 0) return []; const vida = (i) => (a.tipo === "mundo" ? vidaDoModulo(est, i) : vidaDaPeca({ t: M[i].tipo }));
  /** Para onde o rosto do que é fechado aponta (graus), e o ponto do lado de fora do brinquedo de onde ele se vê de frente. */
  const deLado = new Set(), rostoDe = (i) => { const p = est.pecas.find((q) => q.tipo === M[i].tipo && Math.hypot(q.p[0] - metade(M[i].x0, M[i].x1), q.p[2] - metade(M[i].z0, M[i].z1)) < 1); return (p && p.r) || 0; };
  const deFora = (i) => { for (const a of [0, 20, -20, 40, -40]) for (const r of [3.8, 4.6, 3.2, 5.4]) { const lx = metade(M[i].x0, M[i].x1) + Math.sin((rostoDe(i) + a) * RAD) * r, lz = metade(M[i].z0, M[i].z1) + Math.cos((rostoDe(i) + a) * RAD) * r; if (Math.abs(lx) < o.w / 2 + 0.3 && Math.abs(lz) < o.d / 2 + 0.3) continue; const [x, z] = sala(lx, lz); if (chao.eLivre(x, z)) return { x, z }; } return null; };
  /** De onde se olha o módulo `i` do chão (ou do piso do parque): o ponto livre em volta, o mais perto de `de`. O que é fechado se olha de frente para o rosto, ou o mais perto disso que couber. */
  const vista = (i, de, y) => {
    const m = M[i], w = m.x1 - m.x0, d = m.z1 - m.z0, cx = metade(m.x0, m.x1), cz = metade(m.z0, m.z1), pontos = []; let melhor = null;
    if (FECHADOS.has(m.tipo)) { const r0 = rostoDe(i); for (const a of [0, 20, -20, 40, -40, ...(deLado.has(i) ? [60, -60, 90, -90] : [])]) for (const r of [3.8, 3.2, 2.7]) pontos.push([cx + Math.sin((r0 + a) * RAD) * r, cz + Math.cos((r0 + a) * RAD) * r, Math.abs(a) / 14 + (3.8 - r)]); }
    else if (COM_FRENTE.has(m.tipo)) { const r0 = rostoDe(i); for (const a of [0, 15, -15, 30, -30, 45, -45, 60, -60]) for (const r of [2.8, 2.3, 3.4, 1.8]) pontos.push([cx + Math.sin((r0 + a) * RAD) * r, cz + Math.cos((r0 + a) * RAD) * r, Math.abs(a) / 12 + Math.abs(2.8 - r)]); }
    if (!pontos.length) { const f = Math.min(2.4, Math.max(0.9, topoDe(i) * 0.55)); for (const [dx, dz] of [[0, 1], [1, 0], [-1, 0], [0, -1]]) for (const k of [1, 0.7, 0.45]) pontos.push([cx + dx * (w / 2 + f * k), cz + dz * (d / 2 + f * k), (dz === 1 ? 0 : 0.6) + (1 - k) * 2]); }
    for (const [lx0, lz0, pena] of pontos) { const [x, z] = sala(lx0, lz0), v = chao.noPerto(x, z, y); if (v < 0) continue; const q = chao.no(v), [a1, b1] = chao.ponto(q.n), erro = Math.hypot(a1 - x, b1 - z), ex = a1 - o.x, ez = b1 - o.z, [lx, lz] = [ex * Math.cos(g) - ez * Math.sin(g), ex * Math.sin(g) + ez * Math.cos(g)]; if (erro > 0.7 || (FECHADOS.has(m.tipo) && !deLado.has(i) && Math.hypot(lx - cx, lz - cz) < 2.8) || Math.abs(q.y - y) > 0.3 || Math.abs(lx) > o.w / 2 - 0.4 || Math.abs(lz) > o.d / 2 - 0.4) continue; const nota = erro * 3 + Math.hypot(a1 - de[0], b1 - de[1]) * (FECHADOS.has(m.tipo) ? 0.05 : 0.3) + pena; if (!melhor || nota < melhor.nota) melhor = { nota, v }; }
    return melhor ? melhor.v : -1;
  };
  let aqui = porta.dentro, no = dentro; const anda = (v) => { const c = chao.caminhoAlto(no, v); if (!c) return null; no = v; aqui = c.at(-1); return c; };
  if (a.tipo === "parque") {
    const ordem = M.map((_, i) => i).filter((i) => M[i].tipo !== "entrada").sort((p, q) => (M[q].x1 - M[q].x0) * (M[q].z1 - M[q].z0) - (M[p].x1 - M[p].x0) * (M[p].z1 - M[p].z0)); const nomes = new Set(), fica = ordem.filter((i) => !nomes.has(M[i].nome) && nomes.add(M[i].nome)).slice(0, maximo);
    while (fica.length) { fica.sort((p, q) => Math.hypot(meio(p)[0] - aqui[0], meio(p)[1] - aqui[1]) - Math.hypot(meio(q)[0] - aqui[0], meio(q)[1] - aqui[1])); const i = fica.shift(), v = vista(i, aqui, porta.y), c = v < 0 ? null : anda(v); if (c) l.push({ ...vida(i), i, caminho: c, alvo: [...meio(i)].toSpliced(1, 0, porta.y + Math.min(1.2, (topoDe(i) - porta.y) * 0.5)) }); }
    const volta = anda(dentro); return volta ? [...l, { volta: true, caminho: volta }] : l;
  }
  const mar = M.map((_, i) => i).filter((i) => (M[i].lv || [0])[0] < 1 && M[i].tipo !== "portal"), circuito = circuitoDe(est), D = (i) => a.descidas[i], sobeEm = (i) => { const [x, z] = meio(i); let v = -1, dm = 1e9; const teto = Math.max(1.1, ...chao.nos.filter((q) => q.id === o.id && q.m === i).map((q) => q.y)); chao.nos.forEach((q, j) => { if (q.id !== o.id || q.m !== i || q.y < teto - 0.15) return; const [a1, b1] = chao.ponto(q.n), d = Math.hypot(a1 - x, b1 - z); if (d < dm) { dm = d; v = chao.N + j; } }); return v; };
  // no mar, até três brinquedos do caminho; depois o circuito alto, do começo da subida até a descida
  const altos = circuito.length ? circuito : M.map((_, i) => i).filter((i) => D(i)).slice(0, 1), baixo = mar.sort((p, q) => topoDe(q) * (M[q].x1 - M[q].x0) - topoDe(p) * (M[p].x1 - M[p].x0)).slice(0, Math.max(1, Math.min(3, maximo - Math.ceil(altos.length / 2))));
  // o robô é visto de frente, do mar ou, se ele fica rente à borda, do lado de fora antes de entrar; o circuito depois só atravessa a barriga dele
  for (const i of altos.filter((q) => FECHADOS.has(M[q].tipo))) { if (vista(i, aqui, 0) >= 0) { baixo.push(i); continue; } const f = deFora(i); if (f) { feitos.add(i); l.push({ ...vida(i), i, fora: true, ...f, alvo: [...meio(i)].toSpliced(1, 0, topoDe(i) * 0.62) }); } else { deLado.add(i); baixo.push(i); } }
  while (baixo.length) { baixo.sort((p, q) => Math.hypot(meio(p)[0] - aqui[0], meio(p)[1] - aqui[1]) - Math.hypot(meio(q)[0] - aqui[0], meio(q)[1] - aqui[1])); const i = baixo.shift(), v = vista(i, aqui, 0), c = v < 0 ? null : anda(v); if (c) { feitos.add(i); l.push({ ...vida(i), i, caminho: c, alvo: [...meio(i)].toSpliced(1, 0, FECHADOS.has(M[i].tipo) ? topoDe(i) * 0.62 : Math.min(1.5, topoDe(i) * 0.5)) }); } }
  const guarda = [no, aqui], subida = []; let ok = altos.length > 0; altos.forEach((i, k) => { if (!ok) return; const v = sobeEm(i), c = v < 0 ? null : anda(v); if (!c) { ok = k > 1 && subida.length > 0; if (!ok) subida.length = 0; altos.length = k; return; } const p = altos[k + 1], q = altos[k - 1], olha = p !== undefined ? meio(p) : D(i) ? [D(i).pontos.at(-1)[0], D(i).pontos.at(-1)[2]] : meio(q ?? i), ponte = ["ponte", "tunelar"].includes(M[i].tipo); subida.push({ ...vida(i), i, caminho: c, alvo: [olha[0], aqui[2] + (p === undefined && D(i) ? -0.2 : 0.95), olha[1]], pausa: ponte ? 0 : undefined, passa: FECHADOS.has(M[i].tipo) && feitos.has(i) }); });
  if (subida.length) {
    const fim = subida.at(-1), d = D(fim.i); let desce = null; if (d) { const u = d.pontos.at(-1), v = chao.noPerto(u[0], u[2], 0); if (v >= 0) { desce = { desce: true, tubo: d.tubo, pontos: d.pontos }; no = v; aqui = chao.ponto(chao.no(v).n); } }
    if (desce) l.push(...subida, desce); else { const c = anda(guarda[0]); if (c) l.push(...subida, { volta: true, caminho: c }); else [no, aqui] = guarda; }
  }
  const volta = anda(dentro); return volta ? [...l, { volta: true, caminho: volta }] : l;
}

/** O que se faz ao entrar, dito na primeira parada do brinquedo. */
const CHEGADA = { mundo: "Entra pelo portal e anda no mar de bolinhas.", parque: "Sobe a escada e escolhe por onde começar a pular." };
/** O passeio inteiro: { paradas: [{ id, nome, faz, x, z, alvo, quadro }], quadros: [{ x, z, y (o olho), piso, alvo: [x, y, z], parada }], duracao (s) } a `fps`. */
export function rotaDoPasseio(doc, catalogo, { fps = 30, velocidade = 1.15, pausa = 1.6, maximo = 16 } = {}) {
  const chao = new Chao(doc, catalogo, { dentro: true }), s = chao.sala, dentro = chegada(chao, doc), alvos = [], usados = new Set();
  for (const id of sequencia(doc)) {
    const o = doc.objetos.find((q) => q.id === id); if (usados.has(id) || o.tipo === "peca" && !o.grupo || o.tipo === "apoio" && !["fazdeconta", "pequenos"].includes((APOIO[o.apoio] || {}).grupo)) continue;
    const a = chao.entra.get(id); if (a) { usados.add(id); alvos.push({ id, nome: nomeDe(o, catalogo), x: a.porta.fora[0], z: a.porta.fora[1], alvo: [metade(o.x, a.porta.meio[0]), 1.5, metade(o.z, a.porta.meio[1])], peso: 9, o, a }); continue; }
    // as máquinas vizinhas entram na mesma parada
    const junto = o.tipo === "area" ? [o] : doc.objetos.filter((q) => !usados.has(q.id) && q.tipo === o.tipo && Math.abs(((q.r || 0) - (o.r || 0)) % 360) < 1 && Math.hypot(q.x - o.x, q.z - o.z) < 2.6); junto.forEach((q) => usados.add(q.id)); if (!junto.includes(o)) junto.push(o);
    const m = [junto.reduce((a, q) => a + q.x, 0) / junto.length, junto.reduce((a, q) => a + q.z, 0) / junto.length], f = frenteDe({ ...o, x: m[0], z: m[1], w: junto.length > 1 ? 2.6 : o.w }, o.tipo === "area" ? Math.min(3.2, Math.max(1.4, o.w * 0.5)) : 1.7);
    alvos.push({ id, nome: junto.length > 1 ? `${nomeDe(o, catalogo)} e mais ${junto.length - 1}` : nomeDe(o, catalogo), x: f.x, z: f.z, alvo: [m[0], f.alvo[1], m[1]], peso: o.tipo === "area" ? 3 : junto.length });
  }
  let escolhidos = alvos; if (alvos.length > maximo) { const corte = [...alvos].sort((a, b) => b.peso - a.peso).slice(0, maximo); escolhidos = alvos.filter((a) => corte.includes(a)); }
  const quadros = [], paradas = []; let aqui = [...dentro, 0];
  const olho = (piso) => piso + (piso > 0.62 ? OLHO_ALTO : OLHO - (OLHO - OLHO_ALTO) * Math.min(1, piso / 0.62) * 0.5);
  /** A curva pelos pontos [x, z, piso], a passo de gente; o olhar vai virando para o alvo. */
  const andar = (pontos, alvoFinal, parada, { passo = velocidade, fixo = null } = {}) => {
    let total = 0; const L = [0]; for (let i = 1; i < pontos.length; i++) { total += Math.hypot(pontos[i][0] - pontos[i - 1][0], pontos[i][1] - pontos[i - 1][1], (pontos[i][2] || 0) - (pontos[i - 1][2] || 0)); L.push(total); } if (total < 0.02) return;
    const n = Math.max(2, Math.round((total / passo) * fps)), em = (d) => { let i = 1; while (i < L.length - 1 && L[i] < d) i++; const t = L[i] - L[i - 1] ? (d - L[i - 1]) / (L[i] - L[i - 1]) : 0, a = pontos[i - 1], b = pontos[i]; return [0, 1, 2].map((k) => (a[k] || 0) + ((b[k] || 0) - (a[k] || 0)) * t); }, alvo1 = alvoFinal || (() => { const a = em(total), b = em(Math.max(0, total - 1)); return [a[0] + (a[0] - b[0]) * 3, olho(a[2]) - 0.1, a[1] + (a[1] - b[1]) * 3]; })();
    for (let k = 1; k <= n; k++) { const t = k / n, e = fixo ? t : t * t * (3 - 2 * t), p = em(total * e), f = em(Math.min(total, total * e + (fixo ? 0.9 : 1.4))), y = fixo ? p[2] + fixo : olho(p[2]), mistura = fixo ? 0 : Math.max(0, Math.min(1, (t - 0.45) / 0.5)), adiante = total > 1.2 && t < 0.95 ? [f[0] + (f[0] - p[0]) * 2, (fixo ? f[2] + fixo : olho(f[2]) - 0.25) + (f[2] - p[2]) * (fixo ? 1 : 0.6), f[1] + (f[1] - p[1]) * 2] : fixo ? null : alvo1, u = adiante || quadros.at(-1).alvo; quadros.push({ x: p[0], z: p[1], y, piso: p[2], alvo: [0, 1, 2].map((i) => u[i] + (alvo1[i] - u[i]) * mistura), parada }); }
  };
  /** Parado, a cabeça passeia de leve de um lado ao outro do brinquedo. */
  const parar = (alvo, seg) => { const n = Math.round(seg * fps), [x, z, piso] = aqui, y = olho(piso || 0); for (let k = 0; k < n; k++) { const g = Math.sin((k / n) * Math.PI * 2) * 0.35, dx = alvo[0] - x, dz = alvo[2] - z; quadros.push({ x, z, y, piso: piso || 0, alvo: [alvo[0] - dz * g * 0.3, alvo[1], alvo[2] + dx * g * 0.3], parada: paradas.length - 1 }); } };
  const chega = (a, x) => { const { nome, id } = a, o = doc.objetos.find((q) => q.id === id), faz = a.faz || (o && CHEGADA[o.area]) || ""; paradas.push({ id, nome, faz, x: aqui[0], z: aqui[1], alvo: a.alvo, quadro: quadros.length }); if (x > 0) parar(a.alvo, x); };
  let falta = maximo; for (const a of escolhidos) {
    const c = chao.caminho(aqui, [a.x, a.z]); if (!c) continue;
    andar(c, a.alvo, paradas.length); aqui = [...c.at(-1), 0]; chega(a, pausa); if (!a.a) continue;
    // por dentro: o portal, o mar ou o piso alto, e cada brinquedo com o nome e a função dele
    const tudo = visitaPorDentro(a.o, a.a, chao, Math.max(3, Math.min(9, falta - escolhidos.length))), v = tudo.filter((q) => !q.fora);
    for (const q of tudo) if (q.fora) { const c2 = chao.caminho(aqui, [q.x, q.z]); if (c2) { andar(c2, q.alvo, paradas.length); aqui = [...c2.at(-1), 0]; chega({ ...q, id: a.id }, pausa); } }
    const ent = chao.noPerto(...a.a.porta.dentro, a.a.porta.y || 0), ini = chao.noPerto(aqui[0], aqui[1], 0), ida = v.length ? chao.caminhoAlto(ini, ent) : null; if (!ida) continue; andar(ida, null, paradas.length); aqui = ida.at(-1); falta -= v.length;
    for (const q of v) { if (q.desce) { andar(q.pontos.map(([x, y, z]) => [x, z, y]), null, paradas.length, { passo: 2.3, fixo: q.tubo ? 0.02 : 0.72 }); const u = q.pontos.at(-1); aqui = [u[0], u[2], 0]; continue; } andar([aqui, ...q.caminho.slice(1)], q.volta ? null : q.alvo, paradas.length); aqui = q.caminho.at(-1); if (!q.volta && !q.passa) chega({ ...q, id: a.id }, q.pausa ?? pausa); }
    const sai = chao.caminhoAlto(chao.noPerto(aqui[0], aqui[1], aqui[2]), ini); if (sai) { andar(sai, null, paradas.length); aqui = [...sai.at(-1).slice(0, 2), 0]; }
  }
  if (paradas.length) { const v = chao.caminho(aqui, dentro); if (v) andar(v, [(s.x0 + s.x1) / 2, 1.5, (s.z0 + s.z1) / 2], paradas.length); }
  // tira os trancos do olhar e do passo (média móvel)
  const j = Math.round(fps * 0.45), liso = quadros.map((q, i) => { let n = 0, x = 0, z = 0, y = 0; const al = [0, 0, 0]; for (let k = Math.max(0, i - j); k <= Math.min(quadros.length - 1, i + j); k++) { const w = 1 + j - Math.abs(k - i), r = quadros[k]; n += w; x += r.x * w; z += r.z * w; y += r.y * w; for (let c = 0; c < 3; c++) al[c] += r.alvo[c] * w; } const a3 = (v) => Math.round((v / n) * 1000) / 1000; return { x: a3(x), z: a3(z), y: a3(y), piso: Math.round(q.piso * 100) / 100, alvo: al.map(a3), parada: q.parada }; });
  return { paradas, quadros: liso, duracao: liso.length / fps, fps };
}
