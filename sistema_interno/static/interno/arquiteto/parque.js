/* ======================================================================
   O PARQUE DE TRAMPOLINS, na mesma lógica dos blocos (blocos.js): uma
   malha de módulos e uma lista de { t, x, z, w, d, ... }. Aqui o módulo tem
   2 m e tudo fica num piso elevado: onde não há bloco, é corredor.

   Só cálculo e sem importar nada: blocos.js junta estes blocos aos outros
   e o motor roda num Worker. As medidas (módulo de ~2 m, piso a 0,86,
   travessa dupla a 0,19 e 0,84, parede inclinada de 1,74, pórtico a 2,57,
   tirolesa de 6,3 m a 3,5) são as do parque de 20 × 20 m da própria fábrica.
   ====================================================================== */
const a3 = (v) => Math.round(v * 1000) / 1000, m2c = (v) => (Math.round(v * 100) / 100).toFixed(2).replace(".", ",");
export const MEDIDAS_DO_PARQUE = { coluna: 0, modulo: 2, menor: 1.7, maior: 2.5, piso: 0.88, tubo: 0.07, chapa: 0.05, parede: 1.74, recuo: 0.45, portico: 2.6, tirolesa: 3.5 };
const AZUL = "#1583f0", AMARELO = "#ffd21a", LARANJA = "#ff8412", VERMELHO = "#ea1c1c", ROSA = "#ec1690", VERDE = "#12a150", PRETO = "#1b1d21";

/** `pisa`: dá para passar por cima (as camas); `fosso`: buraco de espuma; `vira`: tem lado; `cores`: aceita a cor da borda. */
export const BLOCOS_DO_PARQUE = {
  camas: { nome: "Camas elásticas", w: 3, d: 3, min: [1, 1], icone: "bi-grid-3x3", cor: AZUL, pisa: 1, cores: 1, sub: "uma cama por módulo" },
  basquete: { nome: "Basquete", w: 1, d: 3, min: [1, 1], icone: "bi-dribbble", cor: LARANJA, pisa: 1, cores: 1, vira: 1, padrao: "dir", sub: "cama com parede inclinada e cesta" },
  inclinada: { nome: "Cama inclinada", w: 3, d: 1, min: [2, 1], icone: "bi-chevron-bar-contract", cor: "#1a5fb4", pisa: 1, cores: 1, sub: "paredes de salto nas duas pontas" },
  queimada: { nome: "Queimada", w: 4, d: 3, min: [3, 2], icone: "bi-record-circle", cor: "#8b5cf6", pisa: 1, cores: 1, sub: "camas, paredes nas pontas e rede dos lados" },
  fosso: { nome: "Piscina de espuma", w: 3, d: 1, min: [1, 1], icone: "bi-box-fill", cor: "#2563eb", fosso: 1, cores: 1, sub: "cubos até a borda" },
  rampa: { nome: "Pulo com trampolim inclinado", w: 3, d: 1, min: [1, 1], icone: "bi-graph-up-arrow", cor: VERMELHO, pisa: 1, cores: 1, vira: 1, padrao: "tras", salta: 1, sub: "pista que joga na espuma" },
  pulo: { nome: "Pulo da plataforma", w: 1, d: 1, min: [1, 1], icone: "bi-ladder", cor: "#eab308", cores: 1, vira: 1, padrao: "tras", salta: 1, sub: "alto, médio ou baixo" },
  escalada: { nome: "Escalada", w: 3, d: 2, min: [1, 1], icone: "bi-triangle", cor: "#dc2626", fosso: 1, cores: 1, vira: 1, padrao: "tras", sub: "parede de agarras sobre a espuma" },
  ninja: { nome: "Ninja", w: 1, d: 2, min: [1, 1], max: [3, 6], icone: "bi-lightning-charge", cor: "#111827", fosso: 1, cores: 1, sub: "pórtico com argolas, cordas, varas..." },
  wipeout: { nome: "Wipe Out", w: 2, d: 2, min: [2, 2], max: [2, 2], icone: "bi-arrow-repeat", cor: "#f97316", pisa: 1, cores: 1, sub: "braços que giram sobre as camas" },
  cotonete: { nome: "Luta de cotonete", w: 2, d: 1, min: [2, 1], max: [3, 3], icone: "bi-slash-lg", cor: "#0ea5e9", fosso: 1, cores: 1, sub: "duelo na trave sobre a espuma" },
  equilibrio: { nome: "Equilíbrio", w: 2, d: 1, min: [2, 1], max: [4, 4], icone: "bi-dash-lg", cor: "#06b6d4", fosso: 1, cores: 1, sub: "tronco redondo sobre a espuma" },
  radical: { nome: "Radical", w: 2, d: 1, min: [2, 1], max: [4, 4], icone: "bi-hash", cor: VERDE, fosso: 1, cores: 1, sub: "barra de macaco sobre a espuma" },
  escorrega: { nome: "Escorregador com bolinhas", w: 3, d: 1, min: [3, 1], max: [4, 4], icone: "bi-graph-down", cor: "#facc15", vira: 1, padrao: "esq", sub: "degraus, descida e chegada nas bolinhas" },
  tirolesa: { nome: "Tirolesa", w: 3, d: 1, min: [3, 1], max: [5, 5], icone: "bi-align-top", cor: ROSA, fosso: 1, cores: 1, sub: "trilho alto sobre a espuma" },
  entrada: { nome: "Entrada", w: 1, d: 1, min: [1, 1], max: [2, 2], icone: "bi-door-open", cor: "#64748b", vira: 1, padrao: "frente", sub: "a escada para o piso elevado" },
  vao: { nome: "Vão livre", w: 1, d: 1, min: [1, 1], icone: "bi-square", cor: "#cbd5e1", sub: "sem piso: pilar, recepção, máquina" },
};
for (const k of Object.keys(BLOCOS_DO_PARQUE)) Object.assign(BLOCOS_DO_PARQUE[k], { camada: 0, fam: "parque" });
export const PROVAS_NINJA = { argolas: "Argolas", cordas: "Cordas com nó", varas: "Varas", sacos: "Sacos", barras: "Barras", discos: "Discos" };
export const NIVEIS_DO_PULO = { alto: "Alto, 60 cm", medio: "Médio, 40 cm", baixo: "Baixo, 20 cm" };
export const VOLTA_DO_PARQUE = { "": "Sem rede em volta", rede: "Rede em volta" };
export const QUER_NO_PARQUE = Object.fromEntries(["camas", "basquete", "inclinada", "queimada", "fosso", "rampa", "pulo", "escalada", "ninja", "wipeout", "cotonete", "equilibrio", "radical", "escorrega", "tirolesa"].map((k) => [k, BLOCOS_DO_PARQUE[k].nome]));

const LADO = { frente: 0, dir: 90, tras: 180, esq: 270 }, PASSO = { dir: [1, 0], esq: [-1, 0], frente: [0, 1], tras: [0, -1] }, OPOSTO = { dir: "esq", esq: "dir", frente: "tras", tras: "frente" };
const PULO = { alto: [0.6, 3], medio: [0.4, 2], baixo: [0.2, 1] }, dados = (t) => BLOCOS_DO_PARQUE[t];
const viraDe = (b) => (PASSO[b.vira] ? b.vira : dados(b.t).padrao || "frente");

/** De blocos para peças, no formato de montarBlocos. `lista` já vem limpa (blocos.js). `op`: { cores, alto, base, sem }. */
export function montarParque(W, D, H, semente, lista, nx, nz, op = {}) {
  const V = MEDIDAS_DO_PARQUE, C = op.cores || {}, mx = W / nx, mz = D / nz, Y = a3(Math.max(0.4, Math.min(1.4, op.andar || V.piso))), t = V.tubo, X = (i) => a3(-W / 2 + i * mx), Z = (k) => a3(-D / 2 + k * mz);
  const pecas = [], modulos = [], avisos = [], por = (tipo, p, d, r, cor, extra) => pecas.push({ tipo, p: p.map(a3), r: (((r || 0) % 360) + 360) % 360, d, cor, ...(extra || {}) });
  const alto = a3(Math.max(2.3, Math.min(H, op.alto || V.portico))), altoT = a3(Math.min(H, V.tirolesa)), TUBO = PRETO, PISO = "#4b4e54", SAIA = C.toboga || LARANJA, CUBOS = { cor2: (C.espuma || [])[1] || AMARELO, cor3: VERMELHO };
  const CORES = [AZUL, AMARELO, LARANJA, VERMELHO], corDe = (b, i = 0) => b.cor || (dados(b.t).cores ? { basquete: LARANJA, fosso: AZUL, rampa: VERMELHO, escalada: VERMELHO, tirolesa: ROSA, wipeout: VERMELHO, queimada: LARANJA }[b.t] || CORES[(b.x + b.z + i + semente) % (b.t === "ninja" ? 4 : 3)] : AMARELO);

  /* quem está em cada módulo (sem ninguém: corredor) */
  const mapa = new Map(), ch = (i, k) => i + "|" + k; for (const b of lista) for (let k = b.z; k < b.z + b.d; k++) for (let i = b.x; i < b.x + b.w; i++) mapa.set(ch(i, k), b);
  const em = (i, k) => (i < 0 || k < 0 || i >= nx || k >= nz ? undefined : mapa.get(ch(i, k)) || null), fora = (q) => q === undefined || (q && q.t === "vao"), eCorredor = (q) => q === null || (q && q.t === "entrada"), buraco = (q) => q && dados(q.t).fosso;

  /* ------------------------------------------------ os pés e as travessas saem dos blocos */
  const alturaDoNo = new Map(), sobe = (i, k, h) => alturaDoNo.set(ch(i, k), Math.max(alturaDoNo.get(ch(i, k)) || 0, h)), altas = new Map(), viga = (i0, k0, i1, k1, h) => altas.set([i0, k0, i1, k1, h.toFixed(2)].join("|"), [i0, k0, i1, k1, h]);
  const px = (i) => a3(Math.max(-W / 2 + t / 2, Math.min(W / 2 - t / 2, X(i)))), pz = (k) => a3(Math.max(-D / 2 + t / 2, Math.min(D / 2 - t / 2, Z(k)))), Yc = Y - V.chapa;
  const barra = (x0, z0, x1, z1, eixo) => { const L = Math.hypot(x1 - x0, z1 - z0); if (L > 0.2) por("barra", [(x0 + x1) / 2, eixo - t / 2, (z0 + z1) / 2], { comprimento: a3(L), diametro: t, lados: [0.06, 0.08] }, Math.abs(x1 - x0) >= Math.abs(z1 - z0) ? 0 : 90, TUBO); };
  /** Um pórtico em volta do retângulo de nós, com travessas no alto. */
  const portico = (i0, k0, i1, k1, h) => { for (let i = i0; i <= i1; i++) for (const k of [k0, k1]) sobe(i, k, h); for (let k = k0; k <= k1; k++) for (const i of [i0, i1]) sobe(i, k, h); for (let i = i0; i < i1; i++) for (const k of [k0, k1]) viga(i, k, i + 1, k, h); for (let k = k0; k < k1; k++) for (const i of [i0, i1]) viga(i, k, i, k + 1, h); };

  /* ------------------------------------------------ cada bloco */
  const cama = (x, z, l, p, cor) => por("cama_parque", [x, 0, z], { largura: a3(l - 0.012), profundidade: a3(p - 0.012), altura: Y }, 0, cor);
  const fosso = (x, z, l, p, cor) => por("fosso_espuma", [x, 0, z], { largura: a3(l - 0.012), profundidade: a3(p - 0.012), altura: Y }, 0, cor, CUBOS);
  const chapa = (x0, z0, x1, z1) => { if (x1 - x0 > 0.05 && z1 - z0 > 0.05) por("plataforma", [(x0 + x1) / 2, Yc, (z0 + z1) / 2], { largura: a3(x1 - x0 - 0.006), profundidade: a3(z1 - z0 - 0.006), espessura: V.chapa }, 0, PISO); };
  /** O corredor de um módulo: duas chapas com uma travessa no meio. */
  const deck = (i, k) => { const x0 = X(i), xm = a3(X(i) + mx / 2), x1 = X(i + 1); chapa(x0, Z(k), xm, Z(k + 1)); chapa(xm, Z(k), x1, Z(k + 1)); barra(xm, pz(k), xm, pz(k + 1), Yc - t / 2); };
  const boca = new Set(), fechados = new Set(), fecha = (i, k, lado) => fechados.add([i, k, lado].join("|"));
  /** A parede de salto na beira `lado` do módulo (i, k) e a cama encurtada na frente dela. */
  const parede = (i, k, lado, cor) => { const [dx, dz] = PASSO[lado], e = V.recuo, l = dx ? mz : mx, cx = X(i + 0.5) + (dx * (mx - e)) / 2, cz = Z(k + 0.5) + (dz * (mz - e)) / 2; por("parede_cama", [cx, Y, cz], { largura: a3(l - 0.012), profundidade: e, altura: V.parede }, LADO[OPOSTO[lado]], cor, { cor2: VERMELHO }); fecha(i, k, lado); return [cx, cz]; };
  const encurtada = (i, k, lados, cor) => { let x0 = X(i), x1 = X(i + 1), z0 = Z(k), z1 = Z(k + 1); for (const s of lados) { if (s === "dir") x1 -= V.recuo; if (s === "esq") x0 += V.recuo; if (s === "frente") z1 -= V.recuo; if (s === "tras") z0 += V.recuo; } cama((x0 + x1) / 2, (z0 + z1) / 2, x1 - x0, z1 - z0, cor); };

  for (const b of lista) {
    const B = dados(b.t), x0 = X(b.x), x1 = X(b.x + b.w), z0 = Z(b.z), z1 = Z(b.z + b.d), cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, L = x1 - x0, P = z1 - z0, emX = b.w >= b.d, longo = Math.max(L, P), curto = Math.min(L, P), giro = emX ? 0 : 90, v = viraDe(b), [dx, dz] = PASSO[v], cor = corDe(b), cels = [], n = [b.x, b.z, b.x + b.w, b.z + b.d]; let topo = Y;
    for (let k = b.z; k < b.z + b.d; k++) for (let i = b.x; i < b.x + b.w; i++) cels.push([i, k]);
    const naPonta = (i, k) => (dx > 0 ? i === n[2] - 1 : dx < 0 ? i === n[0] : dz > 0 ? k === n[3] - 1 : k === n[1]);
    if (b.t === "camas") for (const [i, k] of cels) cama(X(i + 0.5), Z(k + 0.5), mx, mz, cor);
    else if (b.t === "basquete") {
      for (const [i, k] of cels) { if (!naPonta(i, k)) { cama(X(i + 0.5), Z(k + 0.5), mx, mz, cor); continue; } encurtada(i, k, [v], cor); const [qx, qz] = parede(i, k, v, AZUL), r = V.recuo / 2 - 0.13; por("cesta_parque", [qx + dx * r, Y + 1.5, qz + dz * r], { largura: 0.92, altura: 0.62, aro: 0.4 }, LADO[OPOSTO[v]], LARANJA); } topo = Y + 2.1;
    } else if (b.t === "inclinada" || b.t === "queimada") {
      const pontas = emX ? ["esq", "dir"] : ["tras", "frente"]; topo = Y + V.parede;
      for (const [i, k] of cels) { const u = emX ? i - b.x : k - b.z, N = emX ? b.w : b.d, l = [...(u === 0 ? [pontas[0]] : []), ...(u === N - 1 ? [pontas[1]] : [])], c = b.t === "queimada" ? [cor, AZUL][u < N / 2 ? 0 : 1] : l.length ? cor : AMARELO; encurtada(i, k, l, c); for (const s of l) parede(i, k, s, AZUL); }
      if (b.t === "queimada") { const h = Math.min(alto, Y + 2.4); topo = h; portico(...n, h); for (const [i, k] of cels) for (const s of emX ? ["tras", "frente"] : ["esq", "dir"]) if (em(i + PASSO[s][0], k + PASSO[s][1]) !== b) { const nx1 = PASSO[s][0], nz1 = PASSO[s][1]; por("rede", [X(i + 0.5) + (nx1 * mx) / 2, Y + 0.06, Z(k + 0.5) + (nz1 * mz) / 2], { largura: a3((nx1 ? mz : mx) - t), altura: a3(h - Y - 0.14) }, nx1 ? 90 : 0, "#2a2e35", { cor2: TUBO }); fecha(i, k, s); } }
    } else if (b.t === "fosso") fosso(cx, cz, L, P, cor);
    else if (b.t === "rampa" || b.t === "pulo") {
      const [h, deg] = PULO[b.nivel] || PULO.alto; topo = Y + (b.t === "rampa" ? 0.42 : h);
      for (const [i, k] of cels) { // a corrida, e na última fila o salto
        const mX = X(i + 0.5), mZ = Z(k + 0.5), l = dx ? mz : mx, p = dx ? mx : mz; if (!naPonta(i, k)) { if (b.t === "rampa") cama(mX, mZ, mx, mz, cor); else deck(i, k); continue; }
        const em1 = (f, c) => [mX + dx * (f + c / 2 - 0.5) * p, mZ + dz * (f + c / 2 - 0.5) * p]; // f: onde começa, c: quanto toma (0..1, no sentido do salto)
        if (b.t === "rampa") { const [ax, az] = em1(0, 0.52), [bx, bz] = em1(0.52, 0.48); cama(ax, az, dx ? p * 0.52 : l, dx ? l : p * 0.52, cor); por("cama_rampa", [bx, Y, bz], { largura: a3(l - 0.012), profundidade: a3(p * 0.48 - 0.012), altura: 0.42 }, LADO[OPOSTO[v]], cor); }
        else { const [ax, az] = em1(0, 0.56), [bx, bz] = em1(0.56, 0.44); por("degrau_pulo", [ax, Y, az], { largura: a3(l - 0.012), profundidade: a3(p * 0.56 - 0.006), altura: h, degraus: deg }, LADO[OPOSTO[v]], cor, { cor2: LARANJA }); chapa(ax - (dx ? p * 0.28 : l / 2), az - (dx ? l / 2 : p * 0.28), ax + (dx ? p * 0.28 : l / 2), az + (dx ? l / 2 : p * 0.28)); cama(bx, bz, dx ? p * 0.44 : l, dx ? l : p * 0.44, VERMELHO); }
      }
    } else if (b.t === "escalada") {
      fosso(cx, cz, L, P, cor); const h = Math.min(H - 0.04, 3.45), l = dx ? P : L; topo = h; por("escalada", [cx + dx * (L / 2 - 0.13), 0.12, cz + dz * (P / 2 - 0.13)], { largura: a3(l - 0.1), altura: a3(h - 0.16) }, LADO[OPOSTO[v]], "#3a3e46");
      const c = dx > 0 ? n[2] : dx < 0 ? n[0] : dz > 0 ? n[3] : n[1]; for (let q = dx ? n[1] : n[0]; q <= (dx ? n[3] : n[2]); q++) { sobe(dx ? c : q, dx ? q : c, h); if (q < (dx ? n[3] : n[2])) { if (dx) viga(c, q, c, q + 1, h); else viga(q, c, q + 1, c, h); if (dx) fecha(dx > 0 ? c - 1 : c, q, v); else fecha(q, dz > 0 ? c - 1 : c, v); } }
    } else if (b.t === "ninja") {
      fosso(cx, cz, L, P, cor); portico(...n, alto); topo = alto; const larg = Math.round(curto / Math.min(mx, mz)), prova = PROVAS_NINJA[b.prova] ? b.prova : Object.keys(PROVAS_NINJA)[(b.x * 3 + Math.floor(b.z / Math.max(1, b.d)) + semente) % 6];
      for (let f = 0; f < larg; f++) { const des = ((f + 0.5) / larg - 0.5) * curto, ox = emX ? 0 : des, oz = emX ? des : 0; barra(cx + ox - (emX ? longo / 2 - t / 2 : 0), cz + oz - (emX ? 0 : longo / 2 - t / 2), cx + ox + (emX ? longo / 2 - t / 2 : 0), cz + oz + (emX ? 0 : longo / 2 - t / 2), alto - t / 2); por("prova_ninja", [cx + ox, Y, cz + oz], { comprimento: a3(longo - 0.7), largura: 0.56, altura: a3(alto - Y - t), quantidade: Math.max(2, Math.round((longo - 0.7) / 0.55)), prova: Object.keys(PROVAS_NINJA).indexOf(prova) }, giro, VERMELHO, { cor2: AMARELO, cor3: AZUL }); }
    } else if (b.t === "wipeout") { for (const [i, k] of cels) cama(X(i + 0.5), Z(k + 0.5), mx, mz, (i + k) % 2 ? AMARELO : cor); por("wipeout", [cx, Y, cz], { diametro: a3(curto * 0.86), altura: 0.95 }, 28, LARANJA, { cor2: AMARELO, cor3: VERMELHO }); topo = Y + 0.95; }
    else if (b.t === "cotonete") { fosso(cx, cz, L, P, cor); por("trave_duelo", [cx, Y - 0.12, cz], { comprimento: a3(longo - 0.4), largura: 0.3, altura: 0.3 }, giro, VERMELHO, { cor2: AMARELO, cor3: AZUL }); topo = Y + 1.1; }
    else if (b.t === "equilibrio") { fosso(cx, cz, L, P, cor); por("tronco", [cx, Y - 0.1, cz], { comprimento: a3(longo - 0.4), diametro: 0.34 }, giro, AMARELO, { cor2: VERMELHO }); topo = Y + 0.25; }
    else if (b.t === "radical") { fosso(cx, cz, L, P, cor); por("barra_radical", [cx, Y, cz], { comprimento: a3(longo - 0.36), largura: a3(Math.min(0.9, curto * 0.42)), altura: a3(Math.min(1.75, alto - Y)) }, giro, VERDE); topo = Y + 1.75; }
    else if (b.t === "tirolesa") {
      fosso(cx, cz, L, P, cor); portico(...n, altoT); topo = altoT; const e = altoT - t - 0.02; por("trilho_tirolesa", [cx, Y, cz], { comprimento: a3(longo - 0.16), largura: 0.34, altura: a3(e - Y) }, giro, "#3f5bd8", { cor2: AMARELO });
      for (let q = 0; q <= (emX ? b.w : b.d); q++) { const i = emX ? b.x + q : b.x, k = emX ? b.z : b.z + q; if (q && q < (emX ? b.w : b.d)) viga(i, k, emX ? i : n[2], emX ? n[3] : k, altoT); }
    } else if (b.t === "escorrega") {
      const eX = dx !== 0, comp = eX ? L : P, larg = eX ? P : L, bol = Math.min(2, comp * 0.34), desce = comp - bol, em1 = (f) => [cx + dx * f, cz + dz * f], [ax, az] = em1(comp / 2 - bol / 2), [bx, bz] = em1(-comp / 2 + desce / 2);
      por("bolas_parque", [ax, 0, az], { largura: a3((eX ? bol : larg) - 0.012), profundidade: a3((eX ? larg : bol) - 0.012), altura: Y }, 0, AMARELO, { cor2: ROSA, cor3: "#c8e61e" }); por("rampa_parque", [bx, Y, bz], { largura: a3(larg - 0.02), profundidade: a3(desce - 0.02), altura: 0.86, degraus: 4 }, LADO[v], VERMELHO, { cor2: AZUL, cor3: AMARELO }); chapa(bx - (eX ? desce : larg) / 2, bz - (eX ? larg : desce) / 2, bx + (eX ? desce : larg) / 2, bz + (eX ? larg : desce) / 2); topo = Y + 1.75;
    } else if (b.t === "entrada") {
      const p = dx ? L : P, l = dx ? P : L, f = Math.min(p - 0.3, 1.25), qx = cx + (dx * (p - f)) / 2, qz = cz + (dz * (p - f)) / 2; por("escada_parque", [qx, 0, qz], { largura: a3(l - 0.1), profundidade: a3(f), altura: Y, degraus: Math.max(2, Math.round(Y / 0.175)) }, LADO[v], PISO, { cor2: AMARELO });
      chapa(dx > 0 ? x0 : dx < 0 ? x0 + f : x0, dz > 0 ? z0 : dz < 0 ? z0 + f : z0, dx > 0 ? x1 - f : x1, dz > 0 ? z1 - f : z1); for (const [i, k] of cels) if (naPonta(i, k)) { fecha(i, k, v); boca.add([i, k, v].join("|")); }
      const bx = cx + dx * (p / 2 - f), bz = cz + dz * (p / 2 - f), m = l / 2 - t / 2; for (const y of [0.19, Yc - t / 2]) barra(bx - (dx ? 0 : m), bz - (dx ? m : 0), bx + (dx ? 0 : m), bz + (dx ? m : 0), y);
      for (const s of [-1, 1]) por("saia_parque", [qx + (dx ? 0 : s * (l / 2 - 0.03)), 0.015, qz + (dx ? s * (l / 2 - 0.03) : 0)], { largura: a3(f), altura: a3(Y - 0.03), espessura: 0.03 }, dx ? 0 : 90, "#2a2d33", { cor2: SAIA });
    }
    if (b.t !== "vao") modulos.push({ nome: b.t === "ninja" ? `Ninja: ${(PROVAS_NINJA[b.prova] || "provas").toLowerCase()}` : b.t === "pulo" ? "Pulo " + { alto: "alto", medio: "médio", baixo: "baixo" }[PULO[b.nivel] ? b.nivel : "alto"] : B.nome, tipo: b.t, x0: a3(x0), x1: a3(x1), z0: a3(z0), z1: a3(z1), lv: [Y], topo: a3(topo) });
  }
  let nDeck = 0; for (let k = 0; k < nz; k++) for (let i = 0; i < nx; i++) if (em(i, k) === null) { deck(i, k); nDeck++; }

  /* a rede em volta, quando pedida: só na beira que dá para fora e não tem parede nem escada */
  const beiras = []; for (let k = 0; k < nz; k++) for (let i = 0; i < nx; i++) if (!fora(em(i, k))) for (const s of Object.keys(PASSO)) if (fora(em(i + PASSO[s][0], k + PASSO[s][1]))) beiras.push([i, k, s]);
  const noDaBeira = ([i, k, s]) => (s === "frente" ? [i, k + 1, i + 1, k + 1] : s === "tras" ? [i, k, i + 1, k] : s === "dir" ? [i + 1, k, i + 1, k + 1] : [i, k, i, k + 1]);
  for (const q of beiras) {
    const [i, k, s] = q, [dx, dz] = PASSO[s], escada = (em(i, k) || {}).t === "entrada" && fechados.has([i, k, s].join("|")), x = X(i + 0.5) + dx * (mx / 2 - 0.02), z = Z(k + 0.5) + dz * (mz / 2 - 0.02);
    if (!escada) por("saia_parque", [x, 0.015, z], { largura: a3(dx ? mz : mx), altura: a3(Y - 0.03), espessura: 0.03 }, dx ? 90 : 0, "#2a2d33", { cor2: SAIA });
    if (op.base === "rede" && !fechados.has([i, k, s].join("|"))) { const [i0, k0, i1, k1] = noDaBeira(q); sobe(i0, k0, alto); sobe(i1, k1, alto); viga(i0, k0, i1, k1, alto); por("rede", [X(i + 0.5) + dx * (mx / 2 - t / 2), Y + 0.04, Z(k + 0.5) + dz * (mz / 2 - t / 2)], { largura: a3((dx ? mz : mx) - t), altura: a3(alto - Y - 0.12) }, dx ? 90 : 0, "#2a2e35", { cor2: TUBO }); }
  }
  /* os pés: em todo nó que toca um módulo, menos no meio de uma piscina */
  const usa = (i, k) => { const q = [em(i - 1, k - 1), em(i, k - 1), em(i - 1, k), em(i, k)]; return q.some((b) => !fora(b)) && !(buraco(q[0]) && q.every((b) => b === q[0])); };
  for (let k = 0; k <= nz; k++) for (let i = 0; i <= nx; i++) { const h = alturaDoNo.get(ch(i, k)) || 0; if (h || usa(i, k)) por("coluna", [px(i), 0, pz(k)], { altura: a3(h || Yc), diametro: t, lados: [0.06, 0.08] }, 0, TUBO); }
  const daBoca = (i, k, i2, k2) => (k === k2 ? boca.has([i, k - 1, "frente"].join("|")) || boca.has([i, k, "tras"].join("|")) : boca.has([i - 1, k, "dir"].join("|")) || boca.has([i, k, "esq"].join("|")));
  const liga = (i, k, i2, k2, a, b) => { if (daBoca(i, k, i2, k2) || (fora(a) && fora(b)) || (buraco(a) && a === b)) return; for (const y of [0.19, Yc - t / 2]) barra(px(i), pz(k), px(i2), pz(k2), y); };
  for (let k = 0; k <= nz; k++) for (let i = 0; i < nx; i++) liga(i, k, i + 1, k, em(i, k - 1), em(i, k));
  for (let k = 0; k < nz; k++) for (let i = 0; i <= nx; i++) liga(i, k, i, k + 1, em(i - 1, k), em(i, k));
  for (const [i0, k0, i1, k1, h] of altas.values()) barra(px(i0), pz(k0), px(i1), pz(k1), h - t / 2);

  /* ------------------------------------------------ o que falta para funcionar */
  const chegou = new Set(), fila = []; for (const b of lista) if (b.t === "entrada") { const [dx, dz] = PASSO[viraDe(b)]; if (!fora(em(b.x + (dx > 0 ? b.w : dx < 0 ? -1 : 0), b.z + (dz > 0 ? b.d : dz < 0 ? -1 : 0)))) avisos.push("A escada da entrada precisa ficar virada para fora do parque."); fila.push([b.x, b.z]); chegou.add(ch(b.x, b.z)); }
  if (!fila.length) avisos.push("Falta a entrada: ponha a escada numa beira do parque.");
  while (fila.length) { const [i, k] = fila.pop(); for (const [dx, dz] of Object.values(PASSO)) { const q = em(i + dx, k + dz), c = ch(i + dx, k + dz); if (q === undefined || chegou.has(c) || !(eCorredor(q) || (q && dados(q.t).pisa && !dados(q.t).salta))) continue; chegou.add(c); fila.push([i + dx, k + dz]); } }
  const passaNinja = new Set(), semAcesso = new Set(); // de um ninja se passa para o outro
  if (lista.some((b) => b.t === "entrada")) for (const b of [...lista, ...lista.filter((q) => q.t === "ninja"), ...lista.filter((q) => q.t === "ninja").reverse()]) { if (b.t === "vao" || b.t === "entrada") continue; let ok = false; for (let k = b.z; k < b.z + b.d && !ok; k++) for (let i = b.x; i < b.x + b.w && !ok; i++) ok = chegou.has(ch(i, k)) || Object.values(PASSO).some(([dx, dz]) => { const q = em(i + dx, k + dz); return chegou.has(ch(i + dx, k + dz)) || (q && q !== b && ((dados(q.t).salta && dados(b.t).fosso) || (b.t === "ninja" && passaNinja.has(q)))); }); if (ok) passaNinja.add(b); if (!ok) semAcesso.add(b); else semAcesso.delete(b); }
  for (const b of semAcesso) avisos.push(`${dados(b.t).nome} ficou sem acesso: deixe um corredor encostado.`);
  for (const b of lista) if (dados(b.t).salta) { const [dx, dz] = PASSO[viraDe(b)], l = []; for (let q = 0; q < (dx ? b.d : b.w); q++) l.push(em(dx > 0 ? b.x + b.w : dx < 0 ? b.x - 1 : b.x + q, dz > 0 ? b.z + b.d : dz < 0 ? b.z - 1 : b.z + q)); if (!l.every(buraco)) avisos.push(`${dados(b.t).nome}: o salto precisa cair numa piscina de espuma.`); }
  if (lista.some((b) => b.t === "tirolesa") && H < 3.2) avisos.push(`A tirolesa pede 3,50 m de altura; aqui há ${m2c(H)} m.`);
  const altura = a3(Math.max(Y, ...alturaDoNo.values(), ...modulos.map((m) => m.topo))), tem = (k) => lista.some((b) => b.t === k);
  const regras = [`Piso elevado a ${m2c(Y)} m, em módulos de ${m2c(mx)} × ${m2c(mz)} m, sobre pés com travessa dupla.`, `Corredor de ${m2c(Math.min(mx, mz))} m entre as atrações; cada cama é de uma pessoa por vez.`, "Molas e tubos ao alcance sempre cobertos de espuma.",
    ...(lista.some((b) => dados(b.t).fosso) ? ["Piscinas com cubos de espuma de 20 cm até a borda e fundo macio."] : []), ...(tem("rampa") || tem("pulo") ? ["Todo salto cai na espuma; um por raia."] : []),
    op.base === "rede" ? `Rede em volta até ${m2c(alto)} m, menos na entrada.` : "Beiras encostadas em parede; onde ficar aberta, usar a rede em volta.", "Cadeira de rodas (NBR 9050): rampa ou plataforma elevatória até o piso, a definir com o local.", "Conferir com a ISO 23659 (parques de trampolim) e com o Corpo de Bombeiros."];
  return { pecas, modulos, regras, avisos: lista.length > 1 ? [...new Set(avisos)] : [], tubo: { ret: [60, 80], paredes: [3, 3.75, 4.75, 6.35] }, niveis: [Y], topo: alto, andar: Y, altura, perfil: "parque", titulo: "Parque de trampolins", nx, nz, blocos: lista, corredores: nDeck, ocupacao: { chao: [{ x0: -W / 2, x1: W / 2, z0: -D / 2, z1: D / 2 }], alto: [], postes: [] } };
}

/**
 * Os blocos sozinhos: faixas de atrações com um corredor entre elas, a frente toda livre e a entrada na ponta.
 * `cabe(b, lista)` vem de blocos.js; `rnd` é o sorteio. `quer.itens`: o que a pessoa quer ver (sem nada: de tudo).
 */
export function comporParque(nx, nz, quer, rnd, cabe) {
  const s = [], pede = quer && quer.itens && quer.itens.length ? new Set(quer.itens) : null, usados = new Map(), por = (t, x, z, w, d, e) => { const b = { t, x, z, w, d, ...e }; if (w < 1 || d < 1 || !cabe(b, s)) return false; s.push(b); usados.set(t, (usados.get(t) || 0) + 1); return true; };
  const querem = (t) => (!pede || pede.has(t) ? 1 : 0), CORES = [AZUL, AMARELO, LARANJA, AZUL], sorteia = (l) => l[Math.floor(rnd() * l.length)], provas = Object.keys(PROVAS_NINJA).sort(() => rnd() - 0.5); let nPista = 0, corV = Math.floor(rnd() * 4), nN = 0;
  if (nz < 2 || nx < 2) { por("camas", 0, 0, nx, nz); return s; }
  por("entrada", nx - 1, nz - 1, 1, 1, { vira: "frente" });
  // as faixas, de trás para a frente: 2 ou 3 de fundo, com um corredor entre elas
  const faixas = []; let resto = nz - 1; while (resto > 0) { const h = resto <= 3 ? resto : resto === 4 ? 2 : resto === 5 ? 2 : resto === 6 ? 3 : (faixas.length ? 3 : 2); faixas.push([nz - 1 - resto, h]); resto -= h + 1; }
  const lado = faixas.length > 1 ? 1 : 0, fim = nx - lado; // a coluna da direita liga os corredores
  const camas = (x, z, w, d) => { let i = x; while (i < x + w) { const l = Math.min(x + w - i, 1 + Math.floor(rnd() * 2)); por("camas", i, z, l, d, { cor: CORES[corV++ % 4] }); i += l; } };
  const deUm = (x, z, sobra) => { const l = [["inclinada", 3], ["tirolesa", 3], ["escorrega", 3], ["cotonete", 2], ["equilibrio", 2], ["radical", 2]].filter(([t, w]) => w <= sobra && querem(t)).map((q) => [...q, (usados.get(q[0]) || 0) * 2 + rnd()]).sort((a, b) => a[2] - b[2]); if (!l.length || l[0][2] > 5) return 0; por(l[0][0], x, z, l[0][1], 1, l[0][0] === "escorrega" ? { vira: sorteia(["esq", "dir"]) } : {}); return l[0][1]; };
  /** Uma linha de um módulo de fundo, cheia do começo ao fim. */
  const linha = (x, z, w) => { let i = x; while (i < x + w) { const n = deUm(i, z, x + w - i); if (!n) { camas(i, z, x + w - i, 1); return; } i += n; } };
  faixas.forEach(([z, h], f) => {
    const doFundo = f === 0; let i = 0;
    while (i < fim) {
      const r = fim - i, ops = [], op = (t, w, faz, peso = 1) => { if (w <= r && querem(t)) ops.push([(usados.get(t) || 0) * 1.6 + rnd() - peso, w, faz]); };
      if (h === 1) { linha(i, z, r); break; }
      op("ninja", 1, () => por("ninja", i, z, 1, h, { prova: provas[nN++ % 6] }), usados.get("ninja") > 1 ? 0 : 0.6); op("camas", Math.min(r, r === 4 ? 4 : 3), () => camas(i, z, Math.min(r, r === 4 ? 4 : 3), h), 0.9);
      if (h === 2) op("escalada", Math.min(3, r), () => por("escalada", i, z, Math.min(3, r), 2, { vira: "tras" }), doFundo ? 1.2 : -1); else if (doFundo) op("escalada", Math.min(3, r), () => { por("escalada", i, z, Math.min(3, r), 2, { vira: "tras" }); camas(i, z + 2, Math.min(3, r), 1); }, 1.2);
      op("wipeout", 2, () => { por("wipeout", i, z, 2, 2); if (h === 3) { if (doFundo) camas(i, z + 2, 2, 1); else linha(i, z + 2, 2); } }, 0.7);
      if (r >= 2) for (const t of ["rampa", "pulo"]) op(t, Math.min(4, r), () => { const w = Math.min(4, r); por("fosso", i, z, w, h - 1); if (t === "rampa") por("rampa", i, z + h - 1, w, 1, { vira: "tras" }); else for (let q = 0; q < w; q++) por("pulo", i + q, z + h - 1, 1, 1, { vira: "tras", nivel: ["alto", "medio", "baixo"][q % 3] }); nPista++; }, doFundo && !nPista ? 1.4 : 0.1);
      if (r >= 3 && (i + 3 === fim || i === 0)) op("basquete", 3, () => { const na = i === 0 ? 0 : 2; por("basquete", i + na, z, 1, h, { vira: i === 0 ? "esq" : "dir" }); camas(i + (na ? 0 : 1), z, 2, h); }, 0.8);
      if (h === 3 && r >= 4) op("queimada", 4, () => por("queimada", i, z, 4, 3), 0.3);
      if (!doFundo) for (const t of ["inclinada", "tirolesa", "escorrega", "cotonete", "equilibrio", "radical"]) { const w = ["cotonete", "equilibrio", "radical"].includes(t) ? 2 : 3; op(t, w, () => { por(t, i, z, w, 1, t === "escorrega" ? { vira: "esq" } : {}); if (h === 3) camas(i, z + 1, w, 2); else linha(i, z + 1, w); }, 0.6); }
      if (!ops.length) { camas(i, z, r, h); break; }
      ops.sort((a, b) => a[0] - b[0]); const antes = s.length; ops[0][2](); if (s.length === antes) { camas(i, z, 1, h); i += 1; } else i += ops[0][1];
    }
  });
  if (rnd() < 0.5 && !(quer && quer.semEspelho)) return s.map((b) => ({ ...b, x: nx - b.x - b.w, ...(b.vira === "esq" ? { vira: "dir" } : b.vira === "dir" ? { vira: "esq" } : {}) }));
  return s;
}

/** O parque de 20 × 20 m da fábrica, na planta dela (a entrada no canto da frente) e outros dois, menores. */
export const MODELOS_DO_PARQUE = {
  parque20: { nome: "Parque completo", sub: "20 × 20 m, 10 × 10 módulos", w: 20, d: 20, alto: 2.6, nx: 10, nz: 10, tema: "colorido", base: "", blocos: [
    { t: "entrada", x: 9, z: 9, w: 1, d: 1, vira: "frente" },
    { t: "ninja", x: 9, z: 7, w: 1, d: 2, prova: "argolas", cor: VERMELHO }, { t: "ninja", x: 9, z: 5, w: 1, d: 2, prova: "cordas", cor: AMARELO }, { t: "ninja", x: 9, z: 4, w: 1, d: 1, prova: "discos", cor: AMARELO }, { t: "ninja", x: 9, z: 2, w: 1, d: 2, prova: "varas", cor: VERMELHO }, { t: "ninja", x: 9, z: 0, w: 1, d: 2, prova: "barras", cor: VERMELHO },
    { t: "wipeout", x: 7, z: 7, w: 2, d: 2, cor: VERMELHO }, { t: "cotonete", x: 7, z: 6, w: 2, d: 1, cor: AZUL }, { t: "equilibrio", x: 7, z: 5, w: 2, d: 1, cor: AZUL }, { t: "radical", x: 7, z: 4, w: 2, d: 1, cor: AZUL }, { t: "radical", x: 7, z: 3, w: 2, d: 1, cor: AZUL },
    { t: "escorrega", x: 3, z: 8, w: 3, d: 1, vira: "dir" }, { t: "tirolesa", x: 3, z: 7, w: 3, d: 1, cor: ROSA }, { t: "inclinada", x: 0, z: 8, w: 3, d: 1, cor: LARANJA }, { t: "inclinada", x: 0, z: 7, w: 3, d: 1, cor: LARANJA },
    { t: "camas", x: 4, z: 3, w: 2, d: 3, cor: AZUL }, { t: "camas", x: 3, z: 3, w: 1, d: 3, cor: AMARELO }, { t: "camas", x: 2, z: 3, w: 1, d: 3, cor: LARANJA }, { t: "camas", x: 1, z: 3, w: 1, d: 3, cor: AMARELO }, { t: "basquete", x: 0, z: 3, w: 1, d: 3, vira: "esq", cor: LARANJA },
    { t: "escalada", x: 6, z: 0, w: 3, d: 2, vira: "tras", cor: VERMELHO }, { t: "fosso", x: 0, z: 0, w: 6, d: 1, cor: AZUL }, { t: "rampa", x: 3, z: 1, w: 3, d: 1, vira: "tras", cor: VERMELHO }, { t: "pulo", x: 2, z: 1, w: 1, d: 1, vira: "tras", nivel: "alto", cor: AMARELO }, { t: "pulo", x: 1, z: 1, w: 1, d: 1, vira: "tras", nivel: "medio", cor: AMARELO }, { t: "pulo", x: 0, z: 1, w: 1, d: 1, vira: "tras", nivel: "baixo", cor: LARANJA }] },
  parque12: { nome: "Parque médio", sub: "14 × 12 m, 7 × 6 módulos", w: 14, d: 12, alto: 2.6, nx: 7, nz: 6, tema: "colorido", base: "rede", blocos: [
    { t: "entrada", x: 6, z: 5, w: 1, d: 1, vira: "frente" }, { t: "ninja", x: 0, z: 0, w: 1, d: 2, prova: "argolas", cor: VERMELHO }, { t: "fosso", x: 1, z: 0, w: 3, d: 1, cor: AZUL }, { t: "rampa", x: 1, z: 1, w: 2, d: 1, vira: "tras", cor: VERMELHO }, { t: "pulo", x: 3, z: 1, w: 1, d: 1, vira: "tras", nivel: "alto", cor: AMARELO }, { t: "escalada", x: 4, z: 0, w: 2, d: 2, vira: "tras", cor: VERMELHO },
    { t: "basquete", x: 0, z: 3, w: 1, d: 2, vira: "esq", cor: LARANJA }, { t: "camas", x: 1, z: 3, w: 1, d: 2, cor: AMARELO }, { t: "camas", x: 2, z: 3, w: 2, d: 2, cor: AZUL }, { t: "wipeout", x: 4, z: 3, w: 2, d: 2, cor: VERMELHO }] },
  parque8: { nome: "Parque compacto", sub: "10 × 6 m, 5 × 3 módulos", w: 10, d: 6, alto: 2.6, nx: 5, nz: 3, tema: "colorido", base: "rede", blocos: [
    { t: "entrada", x: 4, z: 2, w: 1, d: 1, vira: "frente" }, { t: "basquete", x: 0, z: 0, w: 1, d: 2, vira: "esq", cor: LARANJA }, { t: "camas", x: 1, z: 0, w: 1, d: 2, cor: AMARELO }, { t: "camas", x: 2, z: 0, w: 1, d: 2, cor: AZUL }, { t: "fosso", x: 3, z: 0, w: 2, d: 1, cor: AZUL }, { t: "rampa", x: 3, z: 1, w: 1, d: 1, vira: "tras", cor: VERMELHO }, { t: "pulo", x: 4, z: 1, w: 1, d: 1, vira: "tras", nivel: "medio", cor: AMARELO }] },
};
