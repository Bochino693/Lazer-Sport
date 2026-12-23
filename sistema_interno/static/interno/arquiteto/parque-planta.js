/* ======================================================================
   A PLANTA DO PARQUE DE TRAMPOLINS: quem decide o que vai em cada módulo.

   Não é sorteio: é uma ideia que evolui. Cada planta nasce de um "gene" (por
   onde se entra, por onde se anda, o que entra e onde cada coisa gosta de
   ficar), é desenhada na malha, ganha nota e as melhores geram as próximas.
   Ganha a de maior nota.

   O que a nota cobra, na ordem:
     1. tudo o que o cliente pediu está lá (o que não coube é dito, nunca some);
     2. dá para chegar a cada atração, e todo salto cai na espuma;
     3. uma arena de camas contínua, de 36 a 66% do parque;
     4. corredor de 10 a 26%, encostado nas atrações;
     5. variedade do tamanho do espaço, sem repetir à toa;
     6. o que é alto no fundo e dos lados, a frente aberta para quem olha.

   `quer`: { itens: o que o cliente pediu (tem que entrar), alma: as peças que
   fazem a ideia ser ela (entram junto do pedido), gosta: o jeito do formato
   (entra primeiro no que sobra), evita: o que fica de fora, H: a altura
   livre, licoes: as plantas aprovadas (o costume da casa) }.

   Parque da casa tem basquete: entra sempre, menos quando o cliente não quer.
   E o pedido do cliente é o que não pode faltar, não o que pode entrar: a
   área que sobra se completa com outras atrações.
   Só cálculo: roda no Worker.
   ====================================================================== */
import { BLOCOS_DO_PARQUE, PROVAS_NINJA } from "./parque.js";

const PASSO = { tras: [0, -1], esq: [-1, 0], dir: [1, 0], frente: [0, 1] }, OPOSTO = { dir: "esq", esq: "dir", frente: "tras", tras: "frente" }, TODOS = ["tras", "esq", "dir", "frente"];
/**
 * Como cada atração entra: `ao` (módulos ao longo, do maior para o menor, pelo tamanho do parque), `fundo` (de profundidade), `borda` (as costas
 * na beira do parque), `casa` (onde costuma ficar: [do lado 0 ao meio 1, do fundo 0 à frente 1]), `teto` (a altura que o lugar precisa ter) e
 * `alto` (tampa a vista: fica no fundo ou do lado). `voo` é a piscina de espuma com quem pula nela.
 */
const COMO = {
  voo: { ao: (n) => (n < 18 ? [2, 1] : n < 30 ? [3, 2] : n < 60 ? [4, 3, 2] : [6, 5, 4, 3]), fundo: (n) => (n >= 80 ? [3, 2] : [2]), casa: [0.6, 0], prefere: 1 },
  basquete: { ao: (n) => (n < 20 ? [2, 1] : n < 60 ? [3, 2, 1] : [4, 3, 2]), fundo: () => [1], borda: 1, casa: [0, 0.5] },
  paredao: { ao: (n) => (n < 25 ? [2] : n < 60 ? [3, 2] : [5, 4, 3]), fundo: () => [1], borda: 1, casa: [0.5, 0], alto: 1 },
  escalada: { ao: (n) => (n < 40 ? [2, 1] : [3, 2]), fundo: (n) => (n < 40 ? [1] : [2, 1]), borda: 1, casa: [0.2, 0], alto: 1, teto: 2.9 },
  ninja: { ao: (n) => (n < 30 ? [2] : n < 70 ? [3, 2] : [4, 3, 2]), fundo: () => [1], casa: [0, 0.4], alto: 1 },
  wipeout: { ao: () => [2], fundo: () => [2], casa: [0.6, 0.7] },
  queimada: { ao: (n) => (n < 50 ? [3] : [4, 3]), fundo: (n) => (n < 50 ? [2] : [3, 2]), casa: [0.6, 0.5], alto: 1 },
  inclinada: { ao: (n) => (n < 24 ? [2] : [3, 2]), fundo: () => [1], casa: [0.3, 0.8] },
  cotonete: { ao: () => [2], fundo: () => [1], casa: [0.6, 0.6] },
  equilibrio: { ao: () => [2], fundo: () => [1], casa: [0.6, 0.6] },
  radical: { ao: () => [2], fundo: () => [1], casa: [0.4, 0.4], alto: 1 },
  tirolesa: { ao: (n) => (n >= 80 ? [4, 3] : [3]), fundo: () => [1], casa: [0.3, 0.2], alto: 1, teto: 3.3 },
  trapezio: { ao: () => [2], fundo: () => [1], casa: [0.4, 0.2], alto: 1, teto: 3 },
  escorrega: { ao: () => [3], fundo: () => [1], casa: [0.4, 0.8], desce: 1 },
  tobespuma: { ao: () => [3], fundo: () => [1], casa: [0.2, 0.2], desce: 1, alto: 1, teto: 3.5 },
  obstaculo: { ao: () => [1], fundo: () => [1], casa: [1, 0.5], ilha: 1 },
};
/** O que faz parte do que foi pedido: quem pede trampolim aceita outra cama; quem pede piscina de espuma precisa de quem pule nela. */
const FAZ_PARTE = { camas: ["paredao", "obstaculo", "inclinada"], fosso: ["rampa", "pulo"], rampa: ["fosso"], pulo: ["fosso"] };
const DE_VOO = ["fosso", "rampa", "pulo"], DE_ESPUMA = new Set(["fosso", "escalada", "ninja", "cotonete", "equilibrio", "radical", "tirolesa", "trapezio"]), DE_CAMA = new Set(["camas", "basquete", "inclinada", "queimada", "wipeout", "paredao", "obstaculo"]);
/** Sem pedido, o que um bom parque tem, na ordem em que faz falta. */
const DE_PRAXE = ["voo", "basquete", "cotonete", "paredao", "ninja", "escalada", "obstaculo", "wipeout", "tobespuma", "equilibrio", "radical", "tirolesa", "inclinada", "queimada", "trapezio", "escorrega"];
const faixa = (v, a, b) => (v < a ? Math.max(0, 1 - (a - v) / a) : v > b ? Math.max(0, 1 - (v - b) / (b * 0.6)) : 1);
/** O que todo parque da casa tem, se o cliente não disser que não quer. */
const DA_CASA = ["basquete"];
/** Quantas atrações diferentes pede um parque de `n` módulos. */
export const variedadeDe = (n) => Math.max(2, Math.min(15, Math.round(2.4 + n / 7)));

/* ---------------------------------------------------------------- por onde se anda */
/** Os jeitos do corredor: a lista de módulos livres, com a entrada na frente na coluna `e`. */
const VIAS = {
  frente: (nx, nz) => fila(0, nx - 1, nz - 1),
  meia: (nx, nz, e) => (e * 2 >= nx ? fila(Math.floor(nx / 2), nx - 1, nz - 1) : fila(0, Math.ceil(nx / 2) - 1, nz - 1)),
  curta: (nx, nz, e) => (e > 0 ? fila(e - 1, e, nz - 1) : fila(0, Math.min(1, nx - 1), nz - 1)),
  lado: (nx, nz, e) => [...fila(0, nx - 1, nz - 1), ...coluna(e * 2 >= nx ? nx - 1 : 0, Math.min(2, nz - 2), nz - 2)],
  espinha: (nx, nz, e) => coluna(e, Math.min(2, nz - 2), nz - 1),
  te: (nx, nz) => [...fila(0, nx - 1, nz - 1), ...coluna(Math.floor(nx / 2), Math.min(2, nz - 2), nz - 2)],
  duas: (nx, nz, e) => { const m = Math.max(2, Math.round((nz - 1) / 2)); return [...fila(0, nx - 1, nz - 1), ...fila(0, nx - 1, m), ...coluna(e * 2 >= nx ? nx - 1 : 0, m, nz - 2)]; },
};
const fila = (a, b, z) => { const l = []; for (let x = a; x <= b; x++) l.push([x, z]); return l; }, coluna = (x, a, b) => { const l = []; for (let z = a; z <= b; z++) l.push([x, z]); return l; };
const viasPara = (nx, nz) => (nz <= 3 || nx * nz <= 20 ? ["meia", "curta", "frente", "espinha"] : nx * nz <= 48 ? ["frente", "meia", "espinha", "lado", "curta"] : nx * nz <= 80 || nz < 6 ? ["frente", "lado", "te", "espinha"] : ["duas", "lado", "te", "frente"]);

/* ---------------------------------------------------------------- do gene para a planta */
/** Desenha o gene na malha. Devolve { blocos, faltam }. */
function desenhar(g, nx, nz, ctx) {
  const N = nx * nz, malha = new Int16Array(N), blocos = [], faltam = [], em = (x, z) => (x < 0 || z < 0 || x >= nx || z >= nz ? -9 : malha[z * nx + x]); // 0 livre, -1 corredor, i+1 o bloco i
  const marca = (x, z, w, d, v) => { for (let k = z; k < z + d; k++) for (let i = x; i < x + w; i++) malha[k * nx + i] = v; }, livre = (x, z, w, d) => { if (x < 0 || z < 0 || x + w > nx || z + d > nz) return false; for (let k = z; k < z + d; k++) for (let i = x; i < x + w; i++) if (malha[k * nx + i]) return false; return true; };
  const bota = (t, x, z, w, d, e) => { blocos.push({ t, x, z, w, d, ...e }); marca(x, z, w, d, blocos.length); };
  for (const [x, z] of VIAS[g.via](nx, nz, g.ent)) malha[z * nx + x] = -1; malha[(nz - 1) * nx + g.ent] = 0; bota("entrada", g.ent, nz - 1, 1, 1, { vira: "frente" });
  const eDe = (v, f) => v > 0 && f(blocos[v - 1].t); let provas = g.prova;

  for (const it of g.itens) {
    const M = COMO[it.t], pos = [it.x * (nx - 1), it.z * (nz - 1)]; let achou = null;
    for (const P of M.fundo(N)) {
      for (const A of M.ao(N).slice(it.menor || 0)) {
        const lados = M.borda ? ["tras", "esq", "dir"].filter((l) => !ctx.abertos.includes(l)) : M.desce ? ["esq", "dir", "tras", "frente"] : it.t === "voo" ? ["tras", "esq", "dir"] : A === P ? ["tras"] : ["tras", "esq"];
        for (const v of lados) {
          const deitado = M.desce ? PASSO[v][0] !== 0 : PASSO[v][0] === 0, w = deitado ? A : P, d = deitado ? P : A; if (w > nx || d > nz) continue;
          for (let z = 0; z + d <= nz; z++) {
            if (M.borda && v === "tras" && z) break;
            for (let x = 0; x + w <= nx; x++) {
              if (M.borda && ((v === "esq" && x) || (v === "dir" && x + w !== nx))) continue; if (!livre(x, z, w, d)) continue;
              // quem está em volta: por onde se chega, onde há mais espuma e onde sobra cama
              let chega = 0, corredor = 0, espuma = 0, abertos = 0; const dentro = OPOSTO[v];
              for (const s of TODOS) { const [sx, sz] = PASSO[s], n = sx ? d : w; for (let q = 0; q < n; q++) { const c = em(sx > 0 ? x + w : sx < 0 ? x - 1 : x + q, sz > 0 ? z + d : sz < 0 ? z - 1 : z + q); if (c === -9) continue; const passa = c === 0 || c === -1 || eDe(c, (t) => DE_CAMA.has(t) || t === "entrada"); if (c === 0 || eDe(c, (t) => t === "camas")) abertos++; if (c === -1) corredor++; if (eDe(c, (t) => DE_ESPUMA.has(t))) espuma++; if (passa && (!(M.borda || it.t === "voo") || s === dentro)) chega++; } }
              if (!chega || (M.borda && chega < A * 0.5) || (it.t === "voo" && chega < Math.min(2, A))) continue; if (M.ilha && abertos < 3) continue;
              const cx = x + w / 2 - 0.5, cz = z + d / 2 - 0.5, longe = Math.hypot((cx - pos[0]) / nx, (cz - pos[1]) / nz); let s = -3 * longe + 0.35 * Math.min(2, corredor) + (DE_ESPUMA.has(it.t) ? 0.3 * Math.min(2, espuma) : 0) + (M.ilha ? 0.3 * abertos : 0);
              if (M.prefere && (v === "tras" ? z === 0 : v === "esq" ? x === 0 : x + w === nx)) s += 1.2; if (M.alto && z + d === nz && !(x === 0 || x + w === nx)) s -= 1.4; if (it.lado && it.lado === v) s += 0.5;
              if (!achou || s > achou.s) achou = { s, x, z, w, d, v, A, P };
            }
          }
        }
        if (achou) break;
      }
      if (achou) break;
    }
    if (!achou) { if (it.pedido) faltam.push(it.t); continue; }
    const { x, z, w, d, v, A, P } = achou;
    if (it.t === "voo") { // a espuma na ponta e, antes dela, a fila de quem pula
      const [dx, dz] = PASSO[v], f = P - 1; bota("fosso", dx > 0 ? x + 1 : x, dz > 0 ? z + 1 : z, dx ? f : w, dx ? d : f); const lx = dx > 0 ? x : dx < 0 ? x + w - 1 : x, lz = dz > 0 ? z : dz < 0 ? z + d - 1 : z, usa = it.usa, meio = usa.length > 1 ? Math.max(1, Math.round(A * (it.parte || 0.5))) : usa[0] === "rampa" ? A : 0, R = Math.min(meio, usa.length > 1 && A > 1 ? A - 1 : A);
      if (R) bota("rampa", lx, lz, dx ? 1 : R, dx ? R : 1, { vira: v }); for (let q = R; q < A; q++) bota("pulo", lx + (dx ? 0 : q), lz + (dx ? q : 0), 1, 1, { vira: v, nivel: ["alto", "medio", "baixo"][(q - R + (A - R < 3 ? 1 : 0)) % 3] }); if (usa.length > 1 && A === 1) faltam.push("pulo");
    } else if (it.t === "ninja") { const deX = w >= d; for (let q = 0; q < A;) { const l = Math.min(2, A - q); bota("ninja", x + (deX ? q : 0), z + (deX ? 0 : q), deX ? l : w, deX ? d : l, { prova: ctx.provas[provas++ % 6] }); q += l; } }
    else bota(it.t, x, z, w, d, BLOCOS_DO_PARQUE[it.t].vira ? { vira: v } : {});
  }
  // o que sobrou é arena: os maiores retângulos primeiro (em faixas, quando cada cama tem a sua cor)
  for (;;) {
    let m = null; for (let z = 0; z < nz; z++) for (let x = 0; x < nx; x++) { if (malha[z * nx + x]) continue; let larg = nx; for (let d = 1; z + d <= nz && !malha[(z + d - 1) * nx + x]; d++) { let w = 0; while (w < larg && x + w < nx && !malha[(z + d - 1) * nx + x + w]) w++; larg = w; const a = w * d + Math.min(w, d) * 0.4; if (!m || a > m.a) m = { a, x, z, w, d }; } }
    if (!m) break; if (ctx.malha || m.w < 2) bota("camas", m.x, m.z, m.w, m.d); else for (let q = 0; q < m.w; q++) bota("camas", m.x + q, m.z, 1, m.d);
  }
  return { blocos, faltam, malha };
}

/* ---------------------------------------------------------------- a nota */
/** A nota de uma planta pronta (também a de uma feita à mão ou pela IA): { nota, faltam, semAcesso, camas, corredor, espuma, tipos }. */
export function notaDaPlanta(blocos, nx, nz, { itens = [], livre = false } = {}) {
  const N = nx * nz, m = new Array(N).fill(null); let camas = 0, espuma = 0, ocupa = 0; for (const b of blocos) { for (let k = b.z; k < Math.min(nz, b.z + b.d); k++) for (let i = b.x; i < Math.min(nx, b.x + b.w); i++) m[k * nx + i] = b; const a = b.w * b.d; ocupa += a; if (DE_CAMA.has(b.t)) camas += a; if (DE_ESPUMA.has(b.t)) espuma += a; }
  const em = (x, z) => (x < 0 || z < 0 || x >= nx || z >= nz ? undefined : m[z * nx + x]), pisa = (q) => q === null || (q && (q.t === "entrada" || (BLOCOS_DO_PARQUE[q.t].pisa && !BLOCOS_DO_PARQUE[q.t].salta))), corredor = N - ocupa;
  const foi = new Set(), f = blocos.filter((b) => b.t === "entrada").map((b) => [b.x, b.z]); for (const [x, z] of f) foi.add(z * nx + x); while (f.length) { const [x, z] = f.pop(); for (const s of TODOS) { const i = x + PASSO[s][0], k = z + PASSO[s][1], q = em(i, k); if (q === undefined || foi.has(k * nx + i) || !pisa(q)) continue; foi.add(k * nx + i); f.push([i, k]); } }
  const volta = (b, faz) => { for (const s of TODOS) { const [sx, sz] = PASSO[s]; for (let q = 0; q < (sx ? b.d : b.w); q++) faz(sx > 0 ? b.x + b.w : sx < 0 ? b.x - 1 : b.x + q, sz > 0 ? b.z + b.d : sz < 0 ? b.z - 1 : b.z + q, s); } };
  const chega = new Map(); for (let v = 0; v < 3; v++) for (const b of blocos) { if (chega.get(b) || b.t === "vao") continue; let ok = b.t === "entrada" || (pisa(b) && foi.has(b.z * nx + b.x)); if (!ok) volta(b, (x, z) => { const q = em(x, z); if (q === undefined) return; if (foi.has(z * nx + x) || (q && q !== b && ((BLOCOS_DO_PARQUE[q.t].salta && BLOCOS_DO_PARQUE[b.t].fosso && chega.get(q)) || (b.t === "ninja" && q.t === "ninja" && chega.get(q))))) ok = true; }); chega.set(b, ok); }
  const semAcesso = blocos.filter((b) => b.t !== "vao" && !chega.get(b)); let tortos = 0; for (const b of blocos) if (BLOCOS_DO_PARQUE[b.t].salta) volta(b, (x, z, s) => { if (s === b.vira) { const q = em(x, z); if (!q || !BLOCOS_DO_PARQUE[q.t].fosso) tortos++; } });
  // a arena: o maior pedaço contínuo de cama e as ilhas de uma cama só
  const visto = new Set(); let maior = 0, ilhas = 0; for (let c = 0; c < N; c++) { if (visto.has(c) || !m[c] || !DE_CAMA.has(m[c].t)) continue; let n = 0; const l = [c]; visto.add(c); while (l.length) { const q = l.pop(); n++; for (const s of TODOS) { const x = (q % nx) + PASSO[s][0], z = Math.floor(q / nx) + PASSO[s][1], b = em(x, z); if (b && DE_CAMA.has(b.t) && !visto.has(z * nx + x)) { visto.add(z * nx + x); l.push(z * nx + x); } } } maior = Math.max(maior, n); if (n === 1) ilhas++; }
  let quadra = 0; for (const b of blocos) if (b.t === "camas" && Math.min(b.w, b.d) >= 2) quadra = Math.max(quadra, b.w * b.d); // sem faixa de cor, a arena é uma quadra só
  const atracoes = blocos.filter((b) => !["camas", "entrada", "vao"].includes(b.t)), tipos = new Set(atracoes.map((b) => b.t)); let doCorredor = 0, conta = 0; for (const b of atracoes) { if (BLOCOS_DO_PARQUE[b.t].fosso && b.t === "fosso") continue; conta++; let c = 0; volta(b, (x, z) => { if (em(x, z) === null || (em(x, z) || {}).t === "entrada") c = 1; }); doCorredor += c; }
  let naFrente = 0; for (const b of atracoes) if ((COMO[b.t] || {}).alto && b.z + b.d === nz && b.x > 0 && b.x + b.w < nx) naFrente++;
  const quer = itens.filter((t) => t in BLOCOS_DO_PARQUE), faltam = quer.filter((t) => !blocos.some((b) => b.t === t)), rep = [...tipos].reduce((s, t) => s + Math.max(0, atracoes.filter((b) => b.t === t).length - (["pulo", "ninja"].includes(t) ? 6 : 1 + N / 45)), 0), alvo = Math.min(variedadeDe(N), livre ? 15 : 99);
  const nota = 16 * faixa(camas / N, 0.36, 0.66) + 12 * faixa(corredor / N, 0.1, 0.26) + 8 * faixa(espuma / N, 0.1, 0.34) + 20 * Math.min(1, tipos.size / alvo) + (camas ? 10 * (maior / camas) : 0) + 8 * Math.min(1, quadra / Math.max(4, N * 0.2)) + 10 * (conta ? doCorredor / conta : 1)
    + 16 - 45 * faltam.length - 30 * semAcesso.length - 25 * tortos - 3 * ilhas - 4 * naFrente - 3 * rep;
  return { nota, faltam, semAcesso, tortos, camas: camas / N, corredor: corredor / N, espuma: espuma / N, tipos: tipos.size };
}

/* ---------------------------------------------------------------- evoluir */
/** Onde cada atração costuma ficar nas plantas aprovadas: { tipo: [[x, z] de 0 a 1, ...] }. A escolha da casa pesa mais que o palpite do caderno. */
function costume(licoes, nx, nz) {
  const c = {}; void nx; void nz; for (const l of licoes || []) for (const b of l.blocos || []) { if (!BLOCOS_DO_PARQUE[b.t] || !l.nx || !l.nz) continue; const t = DE_VOO.includes(b.t) ? "voo" : b.t; (c[t] = c[t] || []).push([l.nx > 1 ? Math.min(1, (b.x + b.w / 2 - 0.5) / (l.nx - 1)) : 0.5, l.nz > 1 ? Math.min(1, (b.z + b.d / 2 - 0.5) / (l.nz - 1)) : 0.5]); } return c;
}
/**
 * A melhor planta para a malha `nx` × `nz`: { blocos, faltam (o que foi pedido e não coube), nota, geracoes }.
 * `esforco`: quantas vezes a mais ela pensa (1 é o de sempre).
 */
export function evoluirParque(nx, nz, quer, rnd, { esforco = 1 } = {}) {
  const N = nx * nz, H = quer.H || 9, evita = new Set(quer.evita || []), pedidos = [...new Set((quer.itens || []).filter((t) => t in BLOCOS_DO_PARQUE && !evita.has(t)))], livre = !pedidos.length, sorteia = (l) => l[Math.floor(rnd() * l.length)], ctx = { abertos: (quer.abertos || []).length < 3 ? quer.abertos || [] : [], malha: quer.malha, provas: Object.keys(PROVAS_NINJA).sort(() => rnd() - 0.5) }, habito = costume(quer.licoes, nx, nz);
  if (nx < 2 || nz < 2) { const b = [{ t: "camas", x: 0, z: 0, w: nx, d: nz }]; return { blocos: b, faltam: pedidos.filter((t) => t !== "camas"), nota: 0, geracoes: 0 }; }
  const cabeNoTeto = (t) => !(COMO[t] || {}).teto || H >= COMO[t].teto, nome = (t) => (DE_VOO.includes(t) ? "voo" : t), gosta = [...new Set((quer.gosta || []).filter((t) => (t in BLOCOS_DO_PARQUE || t === "voo") && !evita.has(t)).map(nome))].filter((t) => COMO[t]);
  const doPedido = [...new Set(pedidos.filter((t) => t !== "camas").map(nome))].filter((t) => COMO[t]), alma = [...new Set([...DA_CASA, ...(quer.alma || [])].filter((t) => !evita.has(t)).map(nome))].filter((t) => COMO[t] && !doPedido.includes(t) && cabeNoTeto(t) && !(t === "voo" && evita.has("fosso")) && Math.min(...COMO[t].ao(N)) * Math.min(...COMO[t].fundo(N)) <= N * 0.45), obriga = [...doPedido, ...alma], usaDoVoo = (() => { const u = pedidos.filter((t) => t === "rampa" || t === "pulo"); return u.length ? u : null; })();
  // o que pode completar: primeiro o que faz parte do pedido, depois o jeito do formato e, no fim, o que todo bom parque tem
  const completa = [...new Set([...pedidos.flatMap((t) => FAZ_PARTE[t] || []).map(nome), ...gosta, ...DE_PRAXE])].filter((t) => COMO[t] && !obriga.includes(t) && !evita.has(t) && !(t === "voo" && evita.has("fosso")) && cabeNoTeto(t) && Math.min(...COMO[t].ao(N)) * Math.min(...COMO[t].fundo(N)) <= N * 0.3), alvo = variedadeDe(N);
  const gene = (t, pedido) => { const h = habito[t], c = h && rnd() < 0.6 ? sorteia(h) : COMO[t].casa, lado = rnd() < 0.5 ? 0 : 1, solto = () => (rnd() - 0.5) * 0.35, x = h ? c[0] : lado ? 1 - c[0] / 2 : c[0] / 2; return { t, x: Math.max(0, Math.min(1, x + solto())), z: Math.max(0, Math.min(1, c[1] + solto())), pedido, ...(t === "voo" ? { usa: usaDoVoo || (rnd() < 0.55 || N < 24 ? [rnd() < 0.7 ? "rampa" : "pulo"] : ["rampa", "pulo"]), parte: 0.35 + rnd() * 0.35 } : {}), ...(COMO[t].borda ? { lado: sorteia(["tras", "esq", "dir"]) } : {}) }; };
  const nasce = () => {
    const itens = [...doPedido.map((t) => gene(t, 1)), ...alma.map((t) => gene(t, 0.5))]; if (livre) for (const t of gosta.slice(0, Math.max(2, Math.round(alvo * 0.6)))) if (completa.includes(t)) itens.push(gene(t)); const falta = () => itens.reduce((s, i) => s + (i.t === "voo" ? i.usa.length + 1 : 1), 0) < alvo;
    const fila2 = completa.filter((t) => !itens.some((i) => i.t === t)).map((t, i) => [t, i * 0.5 + rnd() * 4]).sort((a, b) => a[1] - b[1]).map((q) => q[0]); while (falta() && fila2.length) itens.push(gene(fila2.shift()));
    // o parque grande repete o que foi pedido, em vez de virar um campo de camas
    for (let v = Math.floor(N / 40); v > 0; v--) if (falta() && doPedido.length) itens.push(gene(sorteia(doPedido)));
    itens.sort((a, b) => (b.pedido || 0) - (a.pedido || 0) || COMO[b.t].ao(N)[0] * COMO[b.t].fundo(N)[0] - COMO[a.t].ao(N)[0] * COMO[a.t].fundo(N)[0] + (rnd() - 0.5) * 3); return { via: sorteia(viasPara(nx, nz)), ent: sorteia([nx - 1, nx - 1, 0, 0, Math.floor(nx / 2)]), prova: Math.floor(rnd() * 6), itens };
  };
  const muda = (g) => {
    const n = { ...g, itens: g.itens.map((i) => ({ ...i })) }, vezes = 1 + Math.floor(rnd() * 2); for (let v = 0; v < vezes; v++) {
      const q = rnd(), i = Math.floor(rnd() * n.itens.length), it = n.itens[i];
      if (q < 0.34 && it) { it.x = Math.max(0, Math.min(1, it.x + (rnd() - 0.5) * 0.8)); it.z = Math.max(0, Math.min(1, it.z + (rnd() - 0.5) * 0.8)); if (it.lado) it.lado = sorteia(["tras", "esq", "dir"]); } else if (q < 0.5 && n.itens.length > 1) { const j = Math.floor(rnd() * n.itens.length); [n.itens[i], n.itens[j]] = [n.itens[j], n.itens[i]]; } else if (q < 0.62) n.via = sorteia(viasPara(nx, nz)); else if (q < 0.7) n.ent = sorteia([nx - 1, 0, Math.floor(nx / 2)]); else if (q < 0.8 && it) it.menor = it.menor ? 0 : Math.min(1, COMO[it.t].ao(N).length - 1);
      else if (q < 0.9 && completa.length) { const t = sorteia(completa); if (!n.itens.some((k) => k.t === t)) n.itens.push(gene(t)); } else if (it && !it.pedido && n.itens.length > 2) n.itens.splice(i, 1);
    } return n;
  };
  const julga = (g) => { const p = desenhar(g, nx, nz, ctx), n = notaDaPlanta(p.blocos, nx, nz, { itens: pedidos, livre }); const ha = new Set(p.blocos.map((b) => (DE_VOO.includes(b.t) ? "voo" : b.t))); return { g, blocos: p.blocos, ...n, nota: n.nota - (pedidos.includes("camas") && n.camas < 0.3 ? 12 : 0) - alma.reduce((t, k) => t + (ha.has(k) ? 0 : DA_CASA.includes(k) ? 36 : 18), 0) + 1.5 * Math.min(4, gosta.filter((t) => ha.has(t)).length) }; };
  let povo = Array.from({ length: Math.round(16 * Math.min(2, esforco)) }, () => julga(nasce())).sort((a, b) => b.nota - a.nota).slice(0, 6), voltas = Math.round(5 * esforco); const filhos = 9;
  for (let v = 0; v < voltas; v++) { const novos = []; for (let f = 0; f < filhos; f++) novos.push(julga(f === 0 ? nasce() : muda(povo[Math.floor(rnd() * rnd() * povo.length)].g))); povo = [...povo, ...novos].sort((a, b) => b.nota - a.nota).slice(0, 6); }
  // o que foi pedido e ainda não entrou ganha mais uma chance, com tudo o que é complemento fora
  const semCesta = alma.includes("basquete") && !povo[0].blocos.some((b) => b.t === "basquete"); if (povo[0].faltam.length || semCesta) for (let v = 0; v < 24; v++) { const g = nasce(); g.itens = g.itens.filter((i) => i.pedido === 1 || (i.pedido && (!semCesta || i.t === "basquete"))); for (const i of g.itens) i.menor = COMO[i.t].ao(N).length - 1; g.via = sorteia(["curta", "meia", "espinha"]); const j = julga(g); if (j.nota > povo[0].nota) povo[0] = j; }
  const m = povo[0]; return { blocos: m.blocos, faltam: m.faltam, nota: Math.round(m.nota), geracoes: voltas, camas: m.camas, corredor: m.corredor };
}

const feitas = new Map();
/** O que está errado numa planta, em frases que dá para consertar: a mesma régua para a pessoa, para a casa e para a inteligência artificial. */
export function problemasDaPlanta(blocos, nx, nz, { itens = [], evita = [] } = {}) {
  const n = notaDaPlanta(blocos, nx, nz, { itens, livre: !itens.length }), nome = (t) => BLOCOS_DO_PARQUE[t].nome, casa = (b) => String.fromCharCode(65 + b.x) + (b.z + 1), l = [], pc = (v) => Math.round(v * 100) + "%";
  if (!blocos.some((b) => b.t === "entrada")) l.push("Falta a escada de entrada na beira."); for (const t of n.faltam) l.push(`Falta ${nome(t)}, que foi pedido.`); for (const t of new Set(blocos.map((b) => b.t))) if (evita.includes(t)) l.push(`Tem ${nome(t)}, que não pode ter.`);
  for (const b of n.semAcesso) l.push(`${nome(b.t)} em ${casa(b)} não tem passarela nem cama por onde chegar.`); for (const b of blocos) if (BLOCOS_DO_PARQUE[b.t].salta && n.tortos) { const [sx, sz] = PASSO[b.vira] || [0, 0], x = b.x + (sx > 0 ? b.w : sx), z = b.z + (sz > 0 ? b.d : sz), q = blocos.find((c) => x >= c.x && z >= c.z && x < c.x + c.w && z < c.z + c.d); if (!q || !BLOCOS_DO_PARQUE[q.t].fosso) l.push(`${nome(b.t)} em ${casa(b)} não cai na espuma: encoste uma piscina de espuma.`); }
  const dicas = []; if (n.camas < 0.3) dicas.push(`Só ${pc(n.camas)} da área é cama; o bom é de 36% a 66%.`); if (n.camas > 0.72) dicas.push(`${pc(n.camas)} da área é cama; troque um pouco por atração.`); if (n.corredor > 0.32) dicas.push(`${pc(n.corredor)} é passarela; junte as atrações, o bom é de 10% a 26%.`); return { nota: n.nota, erros: l, dicas, problemas: [...l, ...dicas], grave: !blocos.some((b) => b.t === "entrada") || n.faltam.length > 0 || n.semAcesso.length > 0 || n.tortos > 0 };
}
const marcaDe = (l) => JSON.stringify(l.map((b) => [b.t, b.x, b.z, b.w, b.d]).sort());
/** A planta pronta que está neste parque `o`, se ele nasceu de uma delas; senão null. */
export function plantaPronta(plantas, o) { if (!(plantas || []).length || !o || o.area !== "parque" || !o.blocos) return null; const m = marcaDe(o.blocos); return plantas.find((p) => p.nx === o.nx && p.nz === o.nz && marcaDe(p.blocos) === m) || null; }
/** A planta que veio pronta (a inteligência artificial desenhou, `quer.plantas`): entra se passa na conferência, sem erro nenhum, e fica perto da que a casa evoluiu para a mesma medida (a nota da casa é o ótimo da régua dela; a ideia vale a folga). */
function daMesa(nx, nz, quer, daCasa) {
  let m = null; const regua = { itens: quer.itens || [], evita: quer.evita || [] }, alvo = problemasDaPlanta(daCasa, nx, nz, regua).nota - 15; for (const p of quer.plantas || []) { if (p.nx !== nx || p.nz !== nz) continue; const r = problemasDaPlanta(p.blocos, nx, nz, regua); if (!r.grave && r.nota >= alvo && (!m || r.nota > m.nota)) m = { nota: r.nota, blocos: p.blocos }; } return m && m.blocos.map((b) => ({ ...b }));
}
/** Os blocos de um parque novo. A mesma pergunta tem a mesma resposta (e não é pensada duas vezes). `semente`: a rodada. */
export function comporParque(nx, nz, quer, semente, sorteio) {
  const k = JSON.stringify([nx, nz, quer.itens, quer.abertos, quer.alma, quer.gosta, quer.evita, quer.H && Math.round(quer.H * 10), quer.malha, quer.esforco, (quer.licoes || []).map((l) => l.chave || (l.blocos || []).length), (quer.plantas || []).map((p) => p.chave), semente]); if (feitas.has(k)) return feitas.get(k).map((b) => ({ ...b }));
  let { blocos } = evoluirParque(nx, nz, quer, sorteio(semente * 11 + 5), { esforco: quer.esforco || 1 }); const feita = daMesa(nx, nz, quer, blocos); if (feita) blocos = feita; if (feitas.size > 240) feitas.delete(feitas.keys().next().value); feitas.set(k, blocos); return blocos.map((b) => ({ ...b }));
}
