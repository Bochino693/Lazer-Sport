/* ======================================================================
   O PASSEIO pelo projeto: a rota de quem visita o espaço. Entra pela porta,
   anda pelos corredores (nunca por dentro de um brinquedo), para na frente
   de cada coisa e volta. Só cálculo: a tela do cliente, o vídeo e o Blender
   usam a mesma rota.
   ====================================================================== */
import { prepararSala, corpoDe, partesDe, nomeDe, usoDe, dentroDoContorno, APOIO } from "./motor.js";

const RAD = Math.PI / 180;
/** A frente de um objeto: { x, z (o ponto de quem olha), alvo: [x, y, z], giro (graus, para onde a frente aponta) }. */
export function frenteDe(o, dist) {
  const s = Math.sin((o.r || 0) * RAD), c = Math.cos((o.r || 0) * RAD), h = o.h || 1.2, d = dist ?? Math.max(1.1, Math.max(o.w * 0.62, h * 0.85));
  return { x: o.x + s * (o.d / 2 + d), z: o.z + c * (o.d / 2 + d), alvo: [o.x, (o.y || 0) + Math.min(h * 0.5, 1.7), o.z], giro: o.r || 0 };
}
/** A ordem de visita (a do zoom ‹ › também): da porta, sempre o mais perto. As máquinas iguais lado a lado contam uma vez. */
export function sequencia(doc, catalogo) {
  const s = prepararSala(doc.espaco), porta = s.portas[0], ini = porta ? porta.meio : [0, s.z1], faltam = doc.objetos.filter((o) => o.tipo !== "peca" || !o.grupo || doc.objetos.find((q) => q.grupo === o.grupo) === o), saida = [];
  let [x, z] = ini;
  while (faltam.length) { let m = 0, dm = 1e9; faltam.forEach((o, i) => { const d = Math.hypot(o.x - x, o.z - z); if (d < dm) { dm = d; m = i; } }); const o = faltam.splice(m, 1)[0]; saida.push(o.id); x = o.x; z = o.z; }
  void catalogo;
  return saida;
}

/** A malha do que é livre para o visitante, com 25 cm de folga. */
class Chao {
  constructor(doc, catalogo) {
    const s = (this.sala = prepararSala(doc.espaco)); this.g = Math.max(0.2, Math.max(s.x1 - s.x0, s.z1 - s.z0) / 160);
    this.nx = Math.ceil((s.x1 - s.x0) / this.g) + 1; this.nz = Math.ceil((s.z1 - s.z0) / this.g) + 1; this.livre = new Uint8Array(this.nx * this.nz);
    const corpos = doc.objetos.filter((o) => (o.y || 0) < 1.9 && !(o.tipo === "area" && o.area === "campo") && !(o.tipo === "peca" && o.h < 0.1)).flatMap((o) => { const ps = partesDe(o, catalogo, s.pe); return ps ? ps.filter((k) => k.y < 1.9 && !k.uso).map((k) => k.q) : [corpoDe(o)]; }).concat(s.obstaculos.map((q) => q.q)), folga = 0.25;
    void usoDe;
    for (let k = 0; k < this.nz; k++) for (let i = 0; i < this.nx; i++) {
      const x = s.x0 + i * this.g, z = s.z0 + k * this.g;
      if (!dentroDoContorno(x, z, s.contorno)) continue;
      let ok = true;
      for (const l of s.lados) { const dx = x - l.a[0], dz = z - l.a[1], t = dx * l.u[0] + dz * l.u[1]; if (t > -folga && t < l.L + folga && Math.abs(dx * l.n[0] + dz * l.n[1]) < folga) { ok = false; break; } }
      if (ok) for (const q of corpos) { const dx = x - q.cx, dz = z - q.cz, lx = dx * q.c - dz * q.s, lz = dx * q.s + dz * q.c; if (Math.abs(lx) < q.hw + folga && Math.abs(lz) < q.hd + folga) { ok = false; break; } }
      if (ok) this.livre[k * this.nx + i] = 1;
    }
  }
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
  reta(a, b) { const n = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / (this.g * 0.5)); for (let i = 0; i <= n; i++) if (!this.eLivre(a[0] + ((b[0] - a[0]) * i) / n, a[1] + ((b[1] - a[1]) * i) / n)) return false; return true; }
  alisar(p) { const s = [p[0]]; let i = 0; while (i < p.length - 1) { let j = p.length - 1; while (j > i + 1 && !this.reta(p[i], p[j])) j--; s.push(p[j]); i = j; } return s; }
}
export const criarChao = (doc, catalogo) => new Chao(doc, catalogo);

/** O passeio inteiro: { paradas: [{ id, nome, x, z, alvo }], quadros: [{ x, z, alvo: [x, y, z], parada }], duracao (s) } a `fps`. */
export function rotaDoPasseio(doc, catalogo, { fps = 30, velocidade = 1.15, pausa = 1.6, maximo = 16 } = {}) {
  const chao = new Chao(doc, catalogo), s = chao.sala, porta = s.portas[0], dentro = porta ? [porta.meio[0] + porta.lado.n[0] * 0.7, porta.meio[1] + porta.lado.n[1] * 0.7] : [0, s.z1 - 0.8];
  const alvos = [], usados = new Set();
  for (const id of sequencia(doc, catalogo)) {
    const o = doc.objetos.find((q) => q.id === id); if (usados.has(id) || o.tipo === "peca" && !o.grupo || o.tipo === "apoio" && !["fazdeconta", "pequenos"].includes((APOIO[o.apoio] || {}).grupo)) continue;
    // as máquinas vizinhas entram na mesma parada
    const junto = o.tipo === "area" ? [o] : doc.objetos.filter((q) => !usados.has(q.id) && q.tipo === o.tipo && Math.abs(((q.r || 0) - (o.r || 0)) % 360) < 1 && Math.hypot(q.x - o.x, q.z - o.z) < 2.6); junto.forEach((q) => usados.add(q.id)); if (!junto.includes(o)) junto.push(o);
    const m = [junto.reduce((a, q) => a + q.x, 0) / junto.length, junto.reduce((a, q) => a + q.z, 0) / junto.length], f = frenteDe({ ...o, x: m[0], z: m[1], w: junto.length > 1 ? 2.6 : o.w }, o.tipo === "area" ? Math.min(3.2, Math.max(1.4, o.w * 0.5)) : 1.7);
    alvos.push({ id, nome: junto.length > 1 ? `${nomeDe(o, catalogo)} e mais ${junto.length - 1}` : nomeDe(o, catalogo), x: f.x, z: f.z, alvo: [m[0], f.alvo[1], m[1]], peso: o.tipo === "area" ? 3 : junto.length });
  }
  let escolhidos = alvos; if (alvos.length > maximo) { const corte = [...alvos].sort((a, b) => b.peso - a.peso).slice(0, maximo); escolhidos = alvos.filter((a) => corte.includes(a)); }
  const quadros = [], paradas = []; let aqui = dentro, olha = escolhidos[0] ? escolhidos[0].alvo : [0, 1.4, 0];
  const andar = (pontos, alvoFinal, parada) => {
    // a curva pelos pontos, a passo de gente; o olhar vai virando para o alvo
    let total = 0; const L = [0]; for (let i = 1; i < pontos.length; i++) { total += Math.hypot(pontos[i][0] - pontos[i - 1][0], pontos[i][1] - pontos[i - 1][1]); L.push(total); }
    const n = Math.max(2, Math.round((total / velocidade) * fps)), em = (d) => { let i = 1; while (i < L.length - 1 && L[i] < d) i++; const t = L[i] - L[i - 1] ? (d - L[i - 1]) / (L[i] - L[i - 1]) : 0; return [pontos[i - 1][0] + (pontos[i][0] - pontos[i - 1][0]) * t, pontos[i - 1][1] + (pontos[i][1] - pontos[i - 1][1]) * t]; };
    for (let k = 1; k <= n; k++) { const t = k / n, e = t * t * (3 - 2 * t), p = em(total * e), f = em(Math.min(total, total * e + 1.4)), mistura = Math.max(0, Math.min(1, (t - 0.45) / 0.5)), adiante = total > 1.2 && t < 0.95 ? [f[0] + (f[0] - p[0]) * 2, 1.35, f[1] + (f[1] - p[1]) * 2] : alvoFinal; quadros.push({ x: p[0], z: p[1], alvo: [0, 1, 2].map((i) => adiante[i] + (alvoFinal[i] - adiante[i]) * mistura), parada }); }
  };
  for (const a of escolhidos) {
    const c = chao.caminho(aqui, [a.x, a.z]); if (!c) continue;
    const fim = c[c.length - 1]; andar(c, a.alvo, paradas.length); paradas.push({ ...a, x: fim[0], z: fim[1], quadro: quadros.length });
    // parado, a cabeça passeia de leve de um lado ao outro do brinquedo
    const n = Math.round(pausa * fps); for (let k = 0; k < n; k++) { const g = Math.sin((k / n) * Math.PI * 2) * 0.35, dx = a.alvo[0] - fim[0], dz = a.alvo[2] - fim[1]; quadros.push({ x: fim[0], z: fim[1], alvo: [a.alvo[0] - dz * g * 0.3, a.alvo[1], a.alvo[2] + dx * g * 0.3], parada: paradas.length - 1 }); }
    aqui = fim; olha = a.alvo;
  }
  if (paradas.length) { const v = chao.caminho(aqui, dentro); if (v) andar(v, [(s.x0 + s.x1) / 2, 1.5, (s.z0 + s.z1) / 2], paradas.length); }
  void olha;
  // tira os trancos do olhar e do passo (média móvel)
  const j = Math.round(fps * 0.45), liso = quadros.map((q, i) => { let n = 0, x = 0, z = 0; const al = [0, 0, 0]; for (let k = Math.max(0, i - j); k <= Math.min(quadros.length - 1, i + j); k++) { const w = 1 + j - Math.abs(k - i), r = quadros[k]; n += w; x += r.x * w; z += r.z * w; for (let c = 0; c < 3; c++) al[c] += r.alvo[c] * w; } const a3 = (v) => Math.round((v / n) * 1000) / 1000; return { x: a3(x), z: a3(z), alvo: al.map(a3), parada: q.parada }; });
  return { paradas, quadros: liso, duracao: liso.length / fps, fps };
}
