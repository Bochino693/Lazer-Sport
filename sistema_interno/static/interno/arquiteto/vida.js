/* ======================================================================
   A VIDA DAS COISAS: o que gira, balança, pisca, corre e chove no 3D.

   O desenho de uma peça marca o que se mexe com um grupo `userData.vida`
   (a ferramenta `vivo` do kit-formas.js); tudo dentro dele se mexe junto, em
   volta da origem do grupo. Os tipos:
     gira    { eixo, rpm }                  balanca { eixo, graus, seg, fase }
     sobe    { m, seg, fase }               pulsa   { k, seg, fase }
     pisca   { seg, fase, min }             corre   { u, v }  (voltas por segundo)
     chuva   { modo, n, seg, cores, r, … }  as bolinhas vivas (ver `ondeCai`)

   A posição de cada coisa é uma conta do tempo, sem memória: o mesmo instante
   dá sempre a mesma imagem. A foto, a folha e o pacote do Blender saem no
   instante INSTANTE, escolhido para a chuva já estar no ar.
   ====================================================================== */
export const INSTANTE = 7.4;
const PI2 = Math.PI * 2, frac = (v) => v - Math.floor(v), onda = (t, v) => Math.sin(PI2 * (t / (v.seg || 4) + (v.fase || 0)));
const EIXOS = { x: [1, 0, 0], y: [0, 1, 0], z: [0, 0, 1] };
/** Um número de 0 a 1 que é sempre o mesmo para a mesma bolinha. */
const dado = (i, k) => frac(Math.sin(i * 127.1 + k * 311.7 + 1.3) * 43758.5453);

/* ------------------------------------------------ as bolinhas */
/** O comprimento acumulado de um caminho, para a bolinha correr no mesmo passo o tempo todo. */
function trilha(v) { if (!v.pontos || v.pontos.length < 2) return null; const L = [0]; for (let i = 1; i < v.pontos.length; i++) L.push(L[i - 1] + Math.hypot(...[0, 1, 2].map((c) => v.pontos[i][c] - v.pontos[i - 1][c]))); return L; }
/** Onde está a bolinha `i` no instante `t`: escreve [x, y, z, tamanho] em `s`. */
export function ondeCai(v, i, t, s, L = null) {
  const seg = v.seg || 3, u = frac(t / seg + dado(i, 1)), a0 = dado(i, 2), k = dado(i, 3); let x = 0, y = 0, z = 0;
  if (v.modo === "fonte") { // sobe pelo miolo e cai aberta em volta
    const sobe = 0.42, a = a0 * PI2, alto = v.alto - k * 0.12; if (u < sobe) { const q = u / sobe, r = 0.05 + 0.03 * k; x = Math.cos(a) * r; z = Math.sin(a) * r; y = v.de + (alto - v.de) * (1 - (1 - q) ** 2); } else { const q = (u - sobe) / (1 - sobe), r = 0.06 + (v.raio * (0.62 + 0.38 * k) - 0.06) * q; x = Math.cos(a) * r; z = Math.sin(a) * r; y = alto - (alto - (v.ate || 0)) * q * q; }
  } else if (v.modo === "espiral") { const a = u * PI2 * (v.voltas || 2) + a0 * 0.5, r = v.raio + (k - 0.5) * 0.06; x = Math.cos(a) * r; z = Math.sin(a) * r; y = v.de + ((v.ate || 0) - v.de) * u;
  } else if (v.modo === "caminho" && L) { const d = L[L.length - 1] * u; let j = 1; while (j < L.length - 1 && L[j] < d) j++; const p = v.pontos[j - 1], q = v.pontos[j], f = (d - L[j - 1]) / (L[j] - L[j - 1] || 1), g = (v.solto || 0.04); x = p[0] + (q[0] - p[0]) * f + (a0 - 0.5) * g; y = p[1] + (q[1] - p[1]) * f + (k - 0.5) * g; z = p[2] + (q[2] - p[2]) * f + (dado(i, 4) - 0.5) * g;
  } else { // cortina: cai dos furos do prato, que andam com o giro; a bolinha guarda o ângulo de quando saiu
    const furos = v.furos || 8, saiu = t - u * seg, a = ((Math.floor(a0 * furos) + (k - 0.5) * 0.35) / furos) * PI2 + ((v.rpm || 0) / 60) * PI2 * saiu * -1, r = v.raio + (v.abre || 0) * u + (dado(i, 5) - 0.5) * 0.08; x = Math.cos(a) * r; z = Math.sin(a) * r; y = v.de - (v.de - (v.ate || 0)) * u * u;
  }
  s[0] = x; s[1] = y; s[2] = z; s[3] = Math.min(1, u * 14, (1 - u) * 22); return s;
}
let bola = null;
/** Põe as bolinhas num grupo de chuva: uma malha por cor. */
function semear(T, g) {
  const v = g.userData.vida, cores = v.cores && v.cores.length ? v.cores : ["#ffffff"], n = Math.min(240, v.n || 60); bola = bola || new T.IcosahedronGeometry(1, 1);
  cores.forEach((c, k) => { const q = Math.floor(n / cores.length) + (k < n % cores.length ? 1 : 0); if (!q) return; const m = new T.InstancedMesh(bola, new T.MeshStandardMaterial({ color: c, roughness: 0.3 }), q); m.frustumCulled = false; m.castShadow = false; m.userData = { semToque: true, bolinhas: k, de: cores.length }; g.add(m); });
}

/* ------------------------------------------------ a pose de um grupo num instante */
function criarPose(T) {
  const eixo = new T.Vector3(), q = new T.Quaternion(), M = new T.Matrix4(), s = [0, 0, 0, 1], trilhas = new WeakMap();
  const material = (m, v) => { // a luz que pisca e a pintura que corre: o material é só deste grupo
    const unico = (mat) => { if (mat.userData.vivo === m.uuid) return mat; const ud = mat.userData; mat.userData = {}; const n = mat.clone(); mat.userData = ud; n.userData = { ...ud, fonte: ud.fonte || mat, vivo: m.uuid, luz: n.emissiveIntensity, tom: n.color ? n.color.clone() : null }; if (v.t === "corre") for (const k of ["map", "emissiveMap"]) if (n[k]) { n[k] = n[k].clone(); n[k].wrapS = n[k].wrapT = T.RepeatWrapping; n[k].needsUpdate = true; } return n; };
    m.material = Array.isArray(m.material) ? m.material.map(unico) : unico(m.material); return Array.isArray(m.material) ? m.material : [m.material];
  };
  return function pose(g, t) {
    const v = g.userData.vida, b = v.base;
    if (v.t === "gira" || v.t === "balanca") { eixo.set(...(EIXOS[v.eixo] || EIXOS.y)); q.setFromAxisAngle(eixo, v.t === "gira" ? ((v.rpm || 4) / 60) * PI2 * t : ((v.graus || 4) * Math.PI) / 180 * onda(t, v)); g.quaternion.fromArray(b.q).multiply(q); }
    else if (v.t === "sobe") g.position.set(b.p[0], b.p[1] + (v.m || 0.05) * onda(t, v), b.p[2]);
    else if (v.t === "pulsa") { const k = 1 + (v.k || 0.05) * (0.5 + 0.5 * onda(t, v)); g.scale.set(b.s[0] * k, b.s[1] * k, b.s[2] * k); }
    else if (v.t === "pisca") { const f = (v.min ?? 0.25) + (1 - (v.min ?? 0.25)) * (0.5 + 0.5 * onda(t, v)); g.traverse((m) => { if (m.isMesh) for (const x of material(m, v)) { if (x.emissive && x.userData.luz > 0) x.emissiveIntensity = x.userData.luz * f; else if (x.isMeshBasicMaterial) x.color.copy(x.userData.tom).multiplyScalar(f); } }); }
    else if (v.t === "corre") g.traverse((m) => { if (m.isMesh) for (const x of material(m, v)) for (const k of ["map", "emissiveMap"]) if (x[k]) x[k].offset.set(frac(t * (v.u || 0)), frac(t * (v.v || 0))); });
    else if (v.t === "chuva") { let L = trilhas.get(v); if (L === undefined) { L = trilha(v); trilhas.set(v, L); } const r = v.r || 0.045; for (const m of g.children) { if (m.userData.bolinhas === undefined) continue; for (let i = 0; i < m.count; i++) { ondeCai(v, i * m.userData.de + m.userData.bolinhas, t, s, L); const k = Math.max(0.001, r * s[3]); m.setMatrixAt(i, M.makeScale(k, k, k).setPosition(s[0], s[1], s[2])); } m.instanceMatrix.needsUpdate = true; } }
  };
}

/** Prepara o que se mexe dentro de `raiz` (um objeto recém-desenhado): guarda a pose de partida, semeia as bolinhas e congela no instante da foto. */
export function plantar(T, raiz) {
  const pose = criarPose(T); raiz.traverse((g) => { const v = g.userData.vida; if (!v || v.base) return; g.userData.vida = { ...v, base: { p: g.position.toArray(), q: g.quaternion.toArray(), s: g.scale.toArray() } }; });
  const l = []; raiz.traverse((g) => { if (g.userData.vida) l.push(g); }); for (const g of l) { if (g.userData.vida.t === "chuva" && !g.children.some((m) => m.userData.bolinhas !== undefined)) semear(T, g); pose(g, INSTANTE); } return l.length;
}

/** Quem faz o palco se mexer: { ligada, passo(dt) -> se mexeu, ligar(sim), tem() }. */
export function criarVida(T, mundo, { ritmo = 30 } = {}) {
  const pose = criarPose(T), guarda = new Map(); let t = INSTANTE, conta = 0, resto = 0, lentos = 0, peso = 0; const calmo = typeof matchMedia !== "undefined" && matchMedia("(prefers-reduced-motion: reduce)").matches;
  const V = { ligada: !calmo, cansou: false, get instante() { return t; }, tem() { recolher(); for (const e of guarda.values()) if (e.l.length) return true; return false; }, ligar(sim) { V.ligada = !!sim; V.cansou = false; lentos = peso = 0; }, passo, ir(x) { t = x; recolher(); for (const [g, e] of guarda) if (g.visible) for (const q of e.l) pose(q, t); } };
  /** A lista do que se mexe, por objeto: refeita quando o objeto é redesenhado ou o .glb dele chega. */
  function recolher() { for (const g of guarda.keys()) if (g.parent !== mundo) guarda.delete(g); for (const g of mundo.children) { const e = guarda.get(g), a = g.children[0]; if (e && e.a === a && e.n === g.children.length) continue; const l = []; g.traverse((q) => { if (q.userData.vida && q.userData.vida.base) l.push(q); }); guarda.set(g, { a, n: g.children.length, l }); } }
  /** O céu do teto, visto de cima, fica escondido: não gasta quadro. */
  const aVista = (q) => { for (let p = q; p && p !== mundo; p = p.parent) if (!p.visible) return false; return true; };
  /** Anda o relógio. `ritmo` quadros por segundo bastam (30; no celular, 24); num computador fraco ela anda com menos quadros, no mesmo passo, e só para se cada um levar quase um segundo. */
  function passo(dt, real = dt) {
    if (!V.ligada || V.cansou) return false; resto += real || dt; if (resto < Math.max(1 / (ritmo + 1), peso * 2.2)) return false; const d = Math.min(resto, 0.5); resto = 0; if (conta++ % 20 === 0) recolher(); let mexeu = false; t += d;
    for (const [g, e] of guarda) if (g.visible) for (const q of e.l) if (aVista(q)) { mexeu = true; pose(q, t); }
    return mexeu;
  }
  /** O palco conta quanto o quadro custou (segundos): é o que marca o ritmo. */
  V.custou = (s) => { const c = Math.max(0, s - 1 / 55); peso = peso * 0.7 + Math.min(2, c) * 0.3; lentos = c > 0.7 ? lentos + 1 : 0; if (lentos > 5) V.cansou = true; };
  return V;
}
