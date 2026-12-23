/* ======================================================================
   ALINHAR, REPETIR E ENCOSTAR: a conta das ferramentas de montagem.

   Conta pura, sem tela nenhuma (roda no node): o montador de objeto
   (oficina.js) e o editor de espaço usam a mesma. Quem chama entrega os
   corpos e recebe os lugares prontos; ninguém é mudado aqui dentro.

   CORPO: { id, x, y, z, r, w, d, h } como no documento do Arquiteto (o meio
   em x e z, a base em y, o giro em graus com a frente em (sen r, cos r)),
   ou com `caixa` { x0, x1, y0, y1, z0, z1 } no referencial da própria peça,
   quando o desenho dela não é centrado (o tobogã, a viga inclinada).

   As contas "na base" valem com a base girada: tudo se resolve no
   referencial dela. Os lugares saem em décimos de milímetro, então as
   quatro pontas ficam iguais de verdade.
   ====================================================================== */
const RAD = Math.PI / 180;
export const fino = (v) => { const n = Math.round(v * 10000) / 10000; return n === 0 ? 0 : n; };
const giro360 = (r) => { const g = ((r % 360) + 360) % 360; return fino(g > 359.9999 ? 0 : g); };
/** Seno e cosseno exatos nos giros de 90 em 90: a peça reta não ganha poeira de arredondamento. */
function sc(r) { const g = giro360(r); if (g === 0) return [0, 1]; if (g === 90) return [1, 0]; if (g === 180) return [0, -1]; if (g === 270) return [-1, 0]; return [Math.sin(g * RAD), Math.cos(g * RAD)]; }

/** A caixa no referencial da própria peça. */
export const caixaDe = (o) => o.caixa || { x0: -(o.w || 0) / 2, x1: (o.w || 0) / 2, y0: 0, y1: o.h || 0, z0: -(o.d || 0) / 2, z1: (o.d || 0) / 2 };
/** Do referencial `q` { x, z, r } para o mundo, e de volta. */
export function noMundo(q, u, v) { const [s, c] = sc(q.r || 0); return [(q.x || 0) + u * c + v * s, (q.z || 0) - u * s + v * c]; }
export function noQuadro(q, x, z) { const [s, c] = sc(q.r || 0), dx = x - (q.x || 0), dz = z - (q.z || 0); return [dx * c - dz * s, dx * s + dz * c]; }
/** A caixa do corpo vista do referencial `q` (sem ele, a do mundo): os limites e o meio de cada lado. */
export function limites(o, q = null) {
  const b = caixaDe(o), r = q ? { x: 0, z: 0, r: (o.r || 0) - (q.r || 0) } : { x: 0, z: 0, r: o.r || 0 }, [X, Z] = q ? noQuadro(q, o.x || 0, o.z || 0) : [o.x || 0, o.z || 0], us = [], vs = [];
  for (const x of [b.x0, b.x1]) for (const z of [b.z0, b.z1]) { const [u, v] = noMundo(r, x, z); us.push(u); vs.push(v); }
  const s = { x0: X + Math.min(...us), x1: X + Math.max(...us), y0: (o.y || 0) + b.y0, y1: (o.y || 0) + b.y1, z0: Z + Math.min(...vs), z1: Z + Math.max(...vs) };
  return { ...s, cx: (s.x0 + s.x1) / 2, cy: (s.y0 + s.y1) / 2, cz: (s.z0 + s.z1) / 2, w: s.x1 - s.x0, h: s.y1 - s.y0, d: s.z1 - s.z0 };
}
/** A caixa que envolve todos. */
export function envolve(lista, q = null) {
  const l = lista.map((o) => limites(o, q)), m = (k, f) => f(...l.map((c) => c[k])); if (!l.length) return null;
  const s = { x0: m("x0", Math.min), x1: m("x1", Math.max), y0: m("y0", Math.min), y1: m("y1", Math.max), z0: m("z0", Math.min), z1: m("z1", Math.max) };
  return { ...s, cx: (s.x0 + s.x1) / 2, cy: (s.y0 + s.y1) / 2, cz: (s.z0 + s.z1) / 2, w: s.x1 - s.x0, h: s.y1 - s.y0, d: s.z1 - s.z0 };
}
/** Quanto sobra da peça até cada beira da base, no referencial da base. */
export function folgas(peca, base) { const p = limites(peca, base), b = limites(base, base); return { esq: fino(p.x0 - b.x0), dir: fino(b.x1 - p.x1), fundo: fino(p.z0 - b.z0), frente: fino(b.z1 - p.z1), altura: fino(p.y0 - b.y1) }; }

/* ------------------------------------------------ pôr na base: cantos, pontas, meios, em toda a volta */
export const LUGARES = { fe: "fundo, esquerda", fd: "fundo, direita", nd: "frente, direita", ne: "frente, esquerda", mf: "meio do fundo", md: "meio da direita", mn: "meio da frente", me: "meio da esquerda", pa: "uma ponta", pb: "a outra ponta" };
const CANTOS = [["fe", -1, -1], ["fd", 1, -1], ["nd", 1, 1], ["ne", -1, 1]], MEIOS = [["mf", 0, -1], ["md", 1, 0], ["mn", 0, 1], ["me", -1, 0]];
/**
 * Os lugares de uma arrumação em cima (ou em volta) da `base`: [{ lugar, x, y, z, r }].
 *   op.tipo    "cantos" | "pontas" | "meios" | "volta"
 *   op.modo    "dentro" (encostada por dentro da borda), "eixo" (o meio da peça na borda) ou "fora" (encostada por fora)
 *   op.recuo   metros a partir da borda (para dentro; no "fora", para fora)
 *   op.altura  "cima" (em cima da base), "chao" (no nível de baixo da base) ou um número (metros)
 *   op.vira    cada uma gira para o seu canto (a peça em L, a cantoneira)
 *   op.eixo    nas pontas: "x" ou "z" (sem isso, o lado mais comprido)
 *   op.cada    na volta: uma a cada tantos metros, no máximo; ou op.quantos: ao todo
 */
export function lugares(peca, base, op = {}) {
  const { tipo = "cantos", modo = "dentro", recuo = 0, altura = "cima", vira = false } = op, B = limites(base, base), rel = (peca.r || 0) - (base.r || 0), P = { ...peca, x: 0, y: 0, z: 0 };
  const y = typeof altura === "number" ? altura : (altura === "chao" ? B.y0 : B.y1) - caixaDe(peca).y0;
  const ext = (giro) => limites({ ...P, r: giro }), eixo = op.eixo || (B.w >= B.d ? "x" : "z"), k = fino(recuo);
  /** Onde fica a origem da peça, de um lado da base: `s` -1, 0 (no meio) ou 1. */
  const beira = (s, b0, b1, e0, e1) => (s === 0 ? (b0 + b1) / 2 - (e0 + e1) / 2 : modo === "fora" ? (s > 0 ? b1 + k - e0 : b0 - k - e1) : modo === "eixo" ? (s > 0 ? b1 - k : b0 + k) - (e0 + e1) / 2 : s > 0 ? b1 - k - e1 : b0 + k - e0);
  const [pu, pv] = noQuadro(base, peca.x || 0, peca.z || 0);
  /** Virando, a posição de agora vale para o lugar mais perto de onde a peça está; as outras giram de 90 em 90 a partir dela. */
  const comeca = (l) => { let m = 0, d = Infinity; l.forEach(([, sx, sz], i) => { const q = Math.hypot(pu - (sx * B.w) / 2 - B.cx, pv - (sz * B.d) / 2 - B.cz); if (q < d - 1e-9) { d = q; m = i; } }); return m; };
  const por = (lugar, sx, sz, giro, u = null, v = null) => { const e = ext(giro), a = u === null ? beira(sx, B.x0, B.x1, e.x0, e.x1) : u - (e.x0 + e.x1) / 2, b = v === null ? beira(sz, B.z0, B.z1, e.z0, e.z1) : v - (e.z0 + e.z1) / 2, [x, z] = noMundo(base, a, b); return { lugar, x: fino(x), y: fino(y), z: fino(z), r: giro360(giro + (base.r || 0)) }; };
  const quatro = (l) => { const c = comeca(l); return l.map(([n, sx, sz], i) => por(n, sx, sz, vira ? rel - 90 * (i - c) : rel)); };
  if (tipo === "cantos") return quatro(CANTOS); if (tipo === "meios") return quatro(MEIOS);
  if (tipo === "pontas") { const l = eixo === "x" ? [["pa", -1, 0], ["pb", 1, 0]] : [["pa", 0, -1], ["pb", 0, 1]], c = comeca(l); return l.map(([n, sx, sz], i) => por(n, sx, sz, vira ? rel + 180 * Math.abs(i - c) : rel)); }
  // em toda a volta: os cantos mandam, e cada lado se divide em partes iguais entre os dois cantos dele
  const c = comeca(CANTOS), giros = CANTOS.map((_, i) => (vira ? rel - 90 * (i - c) : rel)), pontos = CANTOS.map(([, sx, sz], i) => { const e = ext(giros[i]); return [beira(sx, B.x0, B.x1, e.x0, e.x1) + (e.x0 + e.x1) / 2, beira(sz, B.z0, B.z1, e.z0, e.z1) + (e.z0 + e.z1) / 2]; });
  const L = pontos.map((p, i) => Math.hypot(pontos[(i + 1) % 4][0] - p[0], pontos[(i + 1) % 4][1] - p[1])), vaos = dividir(L, op), saida = [];
  pontos.forEach((p, i) => { const q = pontos[(i + 1) % 4]; for (let j = 0; j < vaos[i]; j++) { const t = j / vaos[i]; saida.push(por(`v${saida.length}`, 0, 0, giros[i], p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t)); } });
  return saida;
}
/** Em quantas partes cada lado se divide: pela distância (`cada`, no máximo) ou pelo total (`quantos`, com pelo menos os quatro cantos). */
function dividir(L, { cada = 0, quantos = 0 }) {
  if (quantos > 4) { const v = L.map(() => 1); for (let n = 4; n < Math.min(400, Math.round(quantos)); n++) { let m = 0; for (let i = 1; i < 4; i++) if (L[i] / v[i] > L[m] / v[m] + 1e-9) m = i; v[m]++; } return v; }
  return L.map((l) => Math.max(1, cada > 0.01 ? Math.min(200, Math.ceil(fino(l / cada) - 1e-6)) : 1));
}
export const nosCantos = (peca, base, op = {}) => lugares(peca, base, { ...op, tipo: "cantos" });
export const nasPontas = (peca, base, op = {}) => lugares(peca, base, { ...op, tipo: "pontas" });
export const nosMeios = (peca, base, op = {}) => lugares(peca, base, { ...op, tipo: "meios" });
export const emVolta = (peca, base, op = {}) => lugares(peca, base, { cada: 1, ...op, tipo: "volta" });

/** Em qual peça esta se apoia ou está dentro: a base que a pessoa quer dizer sem precisar apontar. A maior das que ficam embaixo. */
export function baseDe(peca, outros) {
  const p = limites(peca), area = (o) => { const c = limites(o); return c.w * c.d; }, l = outros.filter((o) => o.id !== peca.id && area(o) > p.w * p.d * 1.5), dentro = l.filter((o) => { const c = limites(o); return p.cx > c.x0 - 0.3 && p.cx < c.x1 + 0.3 && p.cz > c.z0 - 0.3 && p.cz < c.z1 + 0.3 && c.y0 <= p.y0 + 0.05; });
  // entre o chão e o teto da peça, vale a de baixo; empatadas na altura, a maior
  return (dentro.length ? dentro : l).sort((a, b) => limites(a).y1 - limites(b).y1 > 0.6 ? 1 : limites(b).y1 - limites(a).y1 > 0.6 ? -1 : area(b) - area(a))[0] || null;
}

/* ------------------------------------------------ alinhar e distribuir */
export const ALINHAR = { esquerda: ["x", "x0"], meio: ["x", "cx"], direita: ["x", "x1"], fundo: ["z", "z0"], centro: ["z", "cz"], frente: ["z", "z1"], embaixo: ["y", "y0"], altura: ["y", "cy"], emcima: ["y", "y1"] };
/** { id: { x, y, z } } com o que cada um passa a ter. `alvo`: a peça (ou a caixa) que não se mexe; sem ele, a caixa de todos. */
export function alinhar(corpos, como, alvo = null) {
  const [eixo, lado] = ALINHAR[como], ref = alvo ? (alvo.cx === undefined ? limites(alvo) : alvo) : envolve(corpos), saida = {};
  for (const o of corpos) { if (alvo && o.id === alvo.id) continue; saida[o.id] = { [eixo]: fino((o[eixo] || 0) + ref[lado] - limites(o)[lado]) }; } return saida;
}
const LADO = { x: ["x0", "x1", "cx", "w"], z: ["z0", "z1", "cz", "d"], y: ["y0", "y1", "cy", "h"] };
/** O mesmo espaço vazio entre uma e outra: a primeira e a última ficam onde estão, ou `vao` (metros) manda. Devolve { mover, vao }. */
export function distribuir(corpos, eixo = "x", vao = null) {
  const [a, b, c, t] = LADO[eixo], l = corpos.map((o) => ({ o, q: limites(o) })).sort((p, q) => p.q[c] - q.q[c]), mover = {}; if (l.length < 2) return { mover, vao: 0 };
  const livre = l[l.length - 1].q[b] - l[0].q[a] - l.reduce((s, p) => s + p.q[t], 0), v = vao === null ? livre / (l.length - 1) : vao; let em = l[0].q[a];
  for (const { o, q } of l) { mover[o.id] = { [eixo]: fino((o[eixo] || 0) + em - q[a]) }; em += q[t] + v; } return { mover, vao: fino(v) };
}

/* ------------------------------------------------ repetir */
/** Em grade: [{ x, y, z, r }] das cópias (sem a primeira). `vaos`: o espaço vazio entre uma e outra em cada direção. */
export function emGrade(o, { nx = 1, ny = 1, nz = 1, vaoX = 0, vaoY = 0, vaoZ = 0 } = {}) {
  const q = limites(o), saida = []; for (let j = 0; j < ny; j++) for (let k = 0; k < nz; k++) for (let i = 0; i < nx; i++) if (i || j || k) saida.push({ x: fino((o.x || 0) + i * (q.w + vaoX)), y: fino((o.y || 0) + j * (q.h + vaoY)), z: fino((o.z || 0) + k * (q.d + vaoZ)), r: o.r || 0 }); return saida;
}
/** Em linha: `n` ao todo, no eixo x, y ou z; `vao` negativo volta para o outro lado (use `volta`). */
export function emLinha(o, { n = 2, eixo = "x", vao = 0, volta = false } = {}) { const s = volta ? -1 : 1, p = emGrade(o, { nx: eixo === "x" ? n : 1, ny: eixo === "y" ? n : 1, nz: eixo === "z" ? n : 1, vaoX: vao, vaoY: vao, vaoZ: vao }); return p.map((q) => ({ ...q, x: fino((o.x || 0) + (q.x - (o.x || 0)) * s), y: fino((o.y || 0) + (q.y - (o.y || 0)) * s), z: fino((o.z || 0) + (q.z - (o.z || 0)) * s) })); }
/** O corpo girado `graus` em volta de `centro` [x, z]. `vira`: a peça gira junto. */
export function girarEmVolta(o, centro, graus, vira = true) { const [s, c] = sc(graus), dx = (o.x || 0) - centro[0], dz = (o.z || 0) - centro[1]; return { x: fino(centro[0] + dx * c + dz * s), y: o.y || 0, z: fino(centro[1] - dx * s + dz * c), r: vira ? giro360((o.r || 0) + graus) : o.r || 0 }; }
/** Em roda: `n` ao todo em volta de `centro`; num arco menor que a volta, a última cai no fim do arco. */
export function emRoda(o, { n = 6, centro = [0, 0], graus = 360, vira = true } = {}) { const passo = Math.abs(graus) >= 360 ? graus / n : graus / Math.max(1, n - 1); return Array.from({ length: Math.max(0, n - 1) }, (_, i) => girarEmVolta(o, centro, passo * (i + 1), vira)); }
/** O reflexo no espelho em pé, na linha `em` do eixo x (ou z). O canto da peça cai no canto refletido, mesmo a torta. */
export function espelhar(o, eixo = "x", em = 0) {
  const q = limites(o), r = giro360(eixo === "x" ? -(o.r || 0) : 180 - (o.r || 0)), n = { x: o.x || 0, y: o.y || 0, z: o.z || 0, r }, p = limites({ ...o, ...n }), [a, b] = eixo === "x" ? ["x0", "x1"] : ["z0", "z1"], [k, m] = eixo === "x" ? ["z", "z0"] : ["x", "x0"];
  n[eixo] = fino(n[eixo] + (2 * em - q[b]) - p[a]); n[k] = fino(n[k] + q[m] - p[m]); return n;
}

/* ------------------------------------------------ encostar, apoiar, juntar pontas */
export function emCimaDe(o, alvo, { centra = false } = {}) { const a = limites(alvo), q = limites(o), n = { y: fino((o.y || 0) + a.y1 - q.y0) }; if (centra) { n.x = fino((o.x || 0) + a.cx - q.cx); n.z = fino((o.z || 0) + a.cz - q.cz); } return n; }
/** Encosta `o` num lado do `alvo`: "esquerda" | "direita" | "frente" | "fundo", com `vao` metros no meio. `centra`: no meio do lado. */
export function encostar(o, alvo, lado, { vao = 0, centra = false } = {}) {
  const a = limites(alvo), q = limites(o), n = {}; if (lado === "direita") n.x = fino((o.x || 0) + a.x1 + vao - q.x0); else if (lado === "esquerda") n.x = fino((o.x || 0) + a.x0 - vao - q.x1); else if (lado === "frente") n.z = fino((o.z || 0) + a.z1 + vao - q.z0); else n.z = fino((o.z || 0) + a.z0 - vao - q.z1);
  if (centra) { if (n.x === undefined) n.x = fino((o.x || 0) + a.cx - q.cx); else n.z = fino((o.z || 0) + a.cz - q.cz); } return n;
}
/** A viga de um ponto a outro ([x, y, z]): { x, y, z (o meio), comprimento, r (o eixo x da peça aponta de `a` para `b`), sobe (graus) }. */
export function entrePontos(a, b) { const dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2], raso = Math.hypot(dx, dz); return { x: fino((a[0] + b[0]) / 2), y: fino((a[1] + b[1]) / 2), z: fino((a[2] + b[2]) / 2), comprimento: fino(Math.hypot(raso, dy)), r: raso < 1e-6 ? 0 : giro360(Math.atan2(-dz, dx) / RAD), sobe: fino(Math.atan2(dy, raso) / RAD) }; }
/** Os pontos de pegar de um corpo: o meio de cima, o de baixo e o do corpo. */
export function pontoDe(o, qual = "cima") { const q = limites(o); return [fino(q.cx), fino(qual === "cima" ? q.y1 : qual === "baixo" ? q.y0 : q.cy), fino(q.cz)]; }
export function medir(a, b) { const d = [0, 1, 2].map((i) => Math.abs(b[i] - a[i])); return { reta: fino(Math.hypot(...d)), x: fino(d[0]), y: fino(d[1]), z: fino(d[2]) }; }

const cruza = (a, b, f = 0.005) => a.x0 < b.x1 - f && a.x1 > b.x0 + f && a.z0 < b.z1 - f && a.z1 > b.z0 + f;
/** A altura em que `o` se apoia ali onde está: o topo mais alto debaixo dele (até `teto`), ou o chão. */
export function apoio(o, outros, teto = Infinity) { const q = limites(o); let y = 0; for (const p of outros) { if (p.id === o.id) continue; const c = limites(p); if (c.y1 > y && c.y1 <= teto + 0.002 && cruza(q, c)) y = c.y1; } return fino(y); }
/**
 * Quem está em cima de `ids` e só deles (e quem está em cima desses): sobe, desce e anda junto. O teto que se apoia em
 * quatro postes só acompanha se os quatro forem.
 */
export function apoiadosEm(ids, corpos) {
  const q = new Map(corpos.map((o) => [o.id, limites(o)])), vai = new Set(ids), achou = [], sustenta = new Map();
  for (const [id, c] of q) sustenta.set(id, c.y0 < 0.012 ? [""] : [...q].filter(([k, p]) => k !== id && Math.abs(c.y0 - p.y1) < 0.012 && cruza(c, p)).map(([k]) => k));
  for (let mudou = true; mudou;) { mudou = false; for (const [id, l] of sustenta) if (!vai.has(id) && l.length && l.every((k) => vai.has(k))) { vai.add(id); achou.push(id); mudou = true; } } return achou;
}

/* ------------------------------------------------ o ímã */
/**
 * O que está sendo arrastado gruda no canto, na borda e no meio dos outros. `corpo`: já no lugar do ponteiro.
 * Devolve { dx, dz, guias }: guia = { eixo, em, de, ate, y, com, vao } (a linha a desenhar e a distância até a peça de referência).
 */
export function ima(corpo, outros, { raio = 0.12 } = {}) {
  const q = corpo.cx === undefined ? limites(corpo) : corpo, saida = { dx: 0, dz: 0, guias: [] }, l = outros.filter((o) => o.id !== corpo.id).map((o) => [o, limites(o)]);
  for (const [eixo, a, b, c] of [["x", "x0", "x1", "cx"], ["z", "z0", "z1", "cz"]]) {
    const [p0, p1] = eixo === "x" ? ["z0", "z1"] : ["x0", "x1"]; let m = null;
    for (const [o, k] of l) {
      const longe = Math.max(0, k[p0] - q[p1], q[p0] - k[p1]) + Math.max(0, k.y0 - q.y1, q.y0 - k.y1) * 0.5;
      for (const [meu, dele, peso] of [[a, a, 0], [b, b, 0], [a, b, 0], [b, a, 0], [c, c, 0.0005]]) { const delta = k[dele] - q[meu]; if (Math.abs(delta) > raio) continue; const nota = Math.abs(delta) + peso + Math.min(longe, 20) * 0.004; if (!m || nota < m.nota) m = { nota, delta, em: k[dele], o, k }; }
    }
    if (m) { saida["d" + eixo] = fino(m.delta); saida.guias.push({ eixo, em: fino(m.em), de: fino(Math.min(q[p0], m.k[p0])), ate: fino(Math.max(q[p1], m.k[p1])), y: fino(Math.max(q.y0, 0)), com: m.o.id }); }
  }
  // depois de grudar: a distância livre até a referência, para a medida aparecer junto da linha
  const f = { ...q, x0: q.x0 + saida.dx, x1: q.x1 + saida.dx, z0: q.z0 + saida.dz, z1: q.z1 + saida.dz };
  for (const g of saida.guias) { const k = l.find(([o]) => o.id === g.com)[1], [p0, p1] = g.eixo === "x" ? ["z0", "z1"] : ["x0", "x1"]; g.vao = fino(Math.max(0, k[p0] - f[p1], f[p0] - k[p1])); }
  return saida;
}
