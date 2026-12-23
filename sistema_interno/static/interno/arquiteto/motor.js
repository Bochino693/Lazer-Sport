/* ======================================================================
   O MOTOR DO ARQUITETO 3D (Comercial > Arquiteto 3D; o servidor é
   sistema_interno/views_arquiteto.py e as regras, sistema_interno/arquiteto.py).

   Só cálculo, sem three.js: roda igual no navegador e no node
   (sistema_interno/tests_js/arquiteto.mjs).

   O DOCUMENTO do projeto (o que se guarda):
     espaco:  { contorno: [[x, z], ...] (m, o meio da caixa em 0,0),
                arestas: ["parede" | "vidro" | "aberto", ...] (uma por lado:
                o lado i vai do ponto i ao i+1), pe_direito,
                portas: [{ aresta, t (m do começo do lado até o meio do vão), largura, tipo }],
                obstaculos: [{ id, tipo: "pilar" | "bloqueio", x, z, w, d, r }] }
     objetos: [{ id, tipo: "area" | "item" | "apoio" | "peca" | "criado", x, y, z, r, w, d, h, travado, ... }]

   A ENTRADA de cada brinquedo e a saída do tobogã (acessos.js) têm uma
   faixa em que nada fica: vale para quem projeta sozinho, para quem mexe
   à mão e para a conferência.

   DUAS CONTAS:
     * `projetar`  põe tudo sozinho (as áreas, as máquinas e o apoio) em
       salas de qualquer formato, desviando de pilar e de porta, e devolve
       três ideias com a nota de cada uma;
     * `conferir`  diz o que está errado em QUALQUER planta, inclusive a
       mexida à mão: fora da sala, um em cima do outro, na faixa de quem
       joga, mais alto que o teto, porta tampada, sem o corredor de 1,20 m.

   O giro é o do three.js: a frente da peça (+z dela) aponta para
   (sen r, cos r). É um RASCUNHO: o projeto final é da engenharia da fábrica
   (NBR 16071; a rota acessível é a da NBR 9050).
   ====================================================================== */
import { BLOCOS, ocupacaoDe, comporBlocos, comporArea, espelhar, medidasDe, modulosEm, vaoDe } from "./blocos.js";
import { querDoParque } from "./parque.js";
import { DESCALCO, FAIXA, RELACOES, acessosLocais, alvosDa, cumpre, faixasDe, impedeAcesso, naParede, naSala, nomeDoAcesso, portaNaEscada, semSapateira, tapaDe, temCostas } from "./acessos.js";

/** O pé-direito que a área pede. O mundo só de peças baixas cabe em teto baixo; com torre ou escorregador, não. Sem `o`: o menor em que ela existe. */
const PE_DE_QUEM_SOBE_POUCO = { vulcao: 2.45, boia: 2.45 }; // têm andar, mas baixo: cabem antes das torres
export const peDe = (area, o) => (area.pe_direito_baixo ? Math.max(area.pe_direito_baixo, ...((o && o.blocos) || []).filter((b) => (BLOCOS[b.t] || {}).alta).map((b) => PE_DE_QUEM_SOBE_POUCO[b.t] || area.pe_direito_minimo || 0)) : area.pe_direito_minimo || 0);


export const REGRAS = {
  corredor: 1.2, // a passagem até cada coisa
  parede: 0.1, // a folga atrás da máquina
  lado: 0.08, // meia folga entre duas máquinas
  folgaTeto: 0.15,
  hallFundo: 1.8, // o livre atrás da porta
  hallLado: 0.4, // o livre de cada lado do vão
  passo: 0.25, // de quanto em quanto a área cresce
};

/** A mobília: o apoio (recepção, bancos...), o faz de conta (mercadinho, oficina...) e a decoração.
    `novo`: ideia nova, que ainda não está no catálogo da fábrica (a lista e as pranchas dizem). */
export const GRUPOS_DO_APOIO = { fazdeconta: "Faz de conta", pequenos: "Para os pequenos", apoio: "Recepção e pais", ilustrativo: "Só ilustrativo", decoracao: "Decoração" };
const casa = (nome, extra) => ({ nome, grupo: "fazdeconta", w: 1.2, d: 0.7, h: 1.9, frente: 1.0, parede: true, perto: "baby", ...extra });
export const APOIO = {
  mercadinho: casa("Mercadinho"),
  oficina: casa("Oficina de engenharia"),
  cozinha: casa("Cozinha infantil"),
  salao: casa("Salão de beleza", { novo: true }),
  petshop: casa("Pet shop", { novo: true }),
  hospital: casa("Hospitalzinho", { novo: true }),
  sorveteria: casa("Sorveteria", { novo: true }),
  estudio: casa("Estúdio de música", { novo: true }),
  foguete: casa("Estação espacial", { novo: true }),
  mesinha: { nome: "Mesinha com banquinhos", grupo: "pequenos", w: 1.3, d: 1.3, h: 0.55, frente: 0.3, tras: 0.3, lados: 0.3, perto: "baby" },
  painel_sensorial: { nome: "Painel sensorial de parede", grupo: "pequenos", w: 1.6, d: 0.12, h: 1.4, frente: 0.9, parede: true, perto: "baby", novo: true },
  pufes: { nome: "Cantinho de leitura", grupo: "pequenos", w: 1.8, d: 1.4, h: 1.1, frente: 0.4, parede: true, perto: "baby", novo: true },
  recepcao: { nome: "Recepção / caixa", grupo: "apoio", w: 2.0, d: 0.8, h: 1.1, frente: 1.0, tras: 0.7, perto: "porta" },
  totem: { nome: "Totem de recarga", grupo: "apoio", w: 0.6, d: 0.45, h: 1.7, frente: 0.8, parede: true, perto: "porta" },
  sapateira: { nome: "Guarda-sapatos", grupo: "apoio", w: 1.2, d: 0.35, h: 1.2, frente: 0.7, parede: true, perto: "porta" },
  armario: { nome: "Guarda-volumes", grupo: "apoio", w: 1.2, d: 0.45, h: 1.8, frente: 0.7, parede: true, perto: "porta" },
  banco: { nome: "Banco dos pais", grupo: "apoio", w: 1.5, d: 0.5, h: 0.45, frente: 0.5, parede: true, perto: "baby" },
  mesa: { nome: "Mesa com 4 cadeiras", grupo: "apoio", w: 1.6, d: 1.6, h: 0.75, frente: 0.3, tras: 0.3, lados: 0.3, perto: "baby" },
  sofa: { nome: "Sofá dos pais", grupo: "apoio", w: 1.8, d: 0.8, h: 0.8, frente: 0.6, parede: true, perto: "baby" },
  jipe: { nome: "Simulador de jipe (ilustrativo, medida a confirmar)", grupo: "ilustrativo", w: 1.7, d: 2.8, h: 2.2, frente: 1.0, lados: 0.5, parede: true, perto: "maquinas", novo: true }, // fora do catálogo: só entra se a pessoa escolher
  vaso: { nome: "Vaso com planta", grupo: "decoracao", w: 0.5, d: 0.5, h: 1.5, perto: "porta" },
  letreiro: { nome: "Letreiro", grupo: "decoracao", w: 3.0, d: 0.12, h: 0.6, y: 2.2, alto: true },
  balao: { nome: "Balão pendurado", grupo: "decoracao", w: 0.7, d: 0.7, h: 0.7, y: 2.6, alto: true },
};

/**
 * OS MODELOS PRONTOS do gerador: as áreas com o peso de cada uma no espaço útil ("eletronicos" são as
 * máquinas do site) e o que mais vai junto. `principal`: o brinquedo grande de cada ideia, na ordem --
 * a primeira ideia sai com o primeiro que couber, a segunda com o seguinte. `bom`: de quantos a quantos
 * m² o modelo rende. `temas`: a cor de cada ideia, quando a pessoa deixa o programa escolher.
 */
export const PROGRAMAS = {
  sobmedida: { nome: "Brinquedão sob medida", sub: "campo, lojinhas, ondas, túnel e tobogã juntos, do jeito que você quiser", icone: "bi-bricks", bom: [30, 260], pesos: { principal: 46, eletronicos: 24 }, principal: ["blocos"], blocos: [["campo", "lojas", "ondas", "toboga"], ["muro", "lojas", "toboga", "tunel", "redev"], []], faz: [], apoio: ["recepcao", "sapateira", "banco"], temas: ["branco", "circo", "colorido"] },
  circuito: { nome: "Circuito suspenso", sub: "o brinquedo passa por cima e as máquinas ficam embaixo", icone: "bi-signpost-split", bom: [32, 300], pe: 3.3, pesos: { principal: 22, eletronicos: 62 }, principal: ["blocos"], blocos: [["maquinas", "tunel", "redev", "toboga"], ["maquinas", "tunel", "redev", "toboga", "piscina"], ["maquinas", "ondas", "tunel", "toboga"]], faz: [], apoio: ["recepcao", "totem"], temas: ["preto", "circo", "neon"] },
  kidplay: { nome: "Kid Play com lojinhas", sub: "lojas de faz de conta embaixo, brincadeira em cima e tobogã", icone: "bi-shop-window", bom: [28, 140], pesos: { principal: 52, eletronicos: 22 }, principal: ["vila"], faz: [], apoio: ["recepcao", "sapateira", "banco"], temas: ["moderno", "cidade", "mar"] },
  completo: { nome: "Shopping completo", sub: "brinquedão, kids, baby, faz de conta e eletrônicos", icone: "bi-stars", bom: [80, 900], pesos: { principal: 28, kids: 14, baby: 12, eletronicos: 28 }, principal: ["vila", "blocos", "linha", "brinquedao"], faz: ["mercadinho", "oficina", "cozinha"], apoio: ["recepcao", "sapateira"], temas: ["moderno", "branco", "mar"] },
  compacto: { nome: "Compacto", sub: "loja pequena ou canto de praça: um brinquedo e poucas máquinas", icone: "bi-aspect-ratio", bom: [16, 55], pesos: { principal: 46, eletronicos: 28 }, principal: ["vila", "linha", "kids"], faz: [], apoio: ["recepcao"], temas: ["moderno", "praia", "doces"] },
  brinquedos: { nome: "Kids + baby", sub: "só brinquedo, sem máquina", icone: "bi-emoji-smile", bom: [45, 400], pesos: { principal: 40, kids: 22, baby: 20 }, principal: ["vila", "linha", "blocos", "brinquedao"], faz: ["mercadinho", "oficina", "cozinha", "mesinha"], apoio: ["recepcao", "sapateira", "banco"], temas: ["selva", "mar", "doces"] },
  buffet: { nome: "Buffet infantil", sub: "brinquedo, baby, máquinas e lugar para os pais", icone: "bi-balloon", bom: [70, 500], pesos: { principal: 32, baby: 14, kids: 10, eletronicos: 18 }, principal: ["vila", "brinquedao", "linha"], faz: ["cozinha", "sorveteria", "mesinha"], apoio: ["recepcao", "sapateira", "mesa", "mesa", "sofa"], temas: ["doces", "moderno", "cidade"] },
  torres: { nome: "Brinquedão grande", sub: "em torres altas, com eletrônicos", icone: "bi-buildings", bom: [60, 600], pesos: { brinquedao: 50, eletronicos: 26 }, faz: [], apoio: ["recepcao", "sapateira"], temas: ["selva", "cidade", "espaco"] },
  eletronicos: { nome: "Arcade", sub: "só eletrônicos, nas paredes e em ilhas", icone: "bi-joystick", bom: [20, 900], pesos: { eletronicos: 85 }, faz: [], apoio: ["recepcao", "totem"], temas: ["neon", "espaco", "moderno"] },
  parque: { nome: "Parque de trampolins", sub: "camas, basquete, ninja, escalada, tirolesa e piscina de espuma", icone: "bi-grid-3x3", bom: [70, 1500], pe: 3.2, pesos: { principal: 72, eletronicos: 10 }, principal: ["parque"], blocos: [[], [], []], faz: [], apoio: ["recepcao", "sapateira", "armario", "banco"], temas: ["luznegra", "colorido", "espaco"] },
  mundo: { nome: "Mundo de bolinhas", sub: "casas em cúpula, nave, vulcão, tubos e pistas num mar de bolinhas", icone: "bi-stars", bom: [36, 900], pe: 2.7, pesos: { principal: 58, eletronicos: 14 }, principal: ["mundo"], faz: [], apoio: ["recepcao", "sapateira", "banco"], temas: ["galaxia", "macaron", "minicidade"] },
  baby: { nome: "Baby", sub: "de 0 a 3 anos, tudo baixo e macio", icone: "bi-balloon-heart", bom: [14, 120], pesos: { baby: 70 }, faz: ["mesinha", "cozinha", "painel_sensorial"], apoio: ["recepcao", "sapateira", "banco"], temas: ["natural", "doces", "mar"] },
  radical: { nome: "Radical", sub: "trampolim, ninja e eletrônicos", icone: "bi-lightning-charge", bom: [90, 900], pesos: { principal: 62, eletronicos: 22 }, principal: ["parque"], opcoes: { parque: { itens: ["camas", "ninja", "basquete"], gosta: ["escalada", "wipeout", "equilibrio", "radical"] } }, faz: [], apoio: ["recepcao", "sapateira", "armario"], temas: ["luznegra", "neon", "espaco"] },
  esportivo: { nome: "Esportivo", sub: "campo com gols, brinquedo e eletrônicos", icone: "bi-dribbble", bom: [90, 1200], pesos: { campo: 44, principal: 18, eletronicos: 18 }, principal: ["linha", "blocos", "esportivo", "vila"], faz: [], apoio: ["recepcao", "sapateira", "banco"], temas: ["cidade", "selva", "moderno"] },
};
/** O modelo pronto que mais combina com a sala, na ordem: [chave]. */
export function modelosPara(m2, pe = 4) {
  const nota = (p) => (m2 < p.bom[0] ? (p.bom[0] - m2) / p.bom[0] : m2 > p.bom[1] ? (m2 - p.bom[1]) / p.bom[1] : -0.2 + Math.abs(Math.log(m2 / Math.sqrt(p.bom[0] * p.bom[1]))) * 0.05) + (pe < 2.9 && (p.principal || [])[0] === "vila" ? 0.3 : 0) + (p.pe && pe < p.pe ? 5 : 0);
  return Object.keys(PROGRAMAS).map((k) => [k, nota(PROGRAMAS[k])]).map((x, i) => [x[0], x[1] < 0 ? -10 + i : x[1]]).sort((a, b) => a[1] - b[1]).map((x) => x[0]);
}
/** O programa da ideia `i`: o brinquedo principal dela no lugar de "principal", só entre os que cabem. */
function daIdeia(programa, i, catalogo, sala) {
  if (!programa.principal || !(programa.pesos || {}).principal) return { programa, principal: "" };
  const W = Math.max(sala.x1 - sala.x0, sala.z1 - sala.z0), D = Math.min(sala.x1 - sala.x0, sala.z1 - sala.z0), cabem = programa.principal.filter((k) => { const a = (catalogo.areas || {})[k]; return a && Math.max(...a.min) <= W && Math.min(...a.min) <= D && peDe(a) <= sala.pe; });
  const k = cabem[i % Math.max(1, cabem.length)] || "", pesos = { ...programa.pesos }; if (k) pesos[k] = (pesos[k] || 0) + pesos.principal; delete pesos.principal;
  const quer = programa.blocos && programa.blocos.length ? programa.blocos[i % programa.blocos.length] : [], op = { ...(programa.opcoes || {}), blocos: { ...((programa.opcoes || {}).blocos || {}), ...(quer.length && !((programa.opcoes || {}).blocos || {}).itens ? { itens: quer } : {}) } };
  return { programa: { ...programa, pesos, opcoes: op }, principal: k };
}

const EPS = 0.012;
const arred = (v) => Math.round(v * 1000) / 1000;
const RAD = Math.PI / 180;
export const metros = (v) => (Math.round(v * 100) / 100).toFixed(2).replace(".", ",");
/** A área sem casas à toa: "140", "136,5". */
export const m2 = (v) => String(Math.round(v * 10) / 10).replace(".", ",");
const limitar = (v, a, b) => Math.min(b, Math.max(a, v));

export function sorteio(semente) {
  let a = ((Number(semente) || 1) * 2654435761) >>> 0 || 1;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/* ---------------------------------------------------------------- retângulos com giro */
/** O retângulo local (x0..x1, z0..z1) de uma peça posta em (x, z) com giro r. */
export function retangulo(x, z, r, x0, z0, x1, z1) {
  const c = Math.cos((r || 0) * RAD), s = Math.sin((r || 0) * RAD);
  const lx = (x0 + x1) / 2, lz = (z0 + z1) / 2;
  const q = { cx: x + lx * c + lz * s, cz: z - lx * s + lz * c, hw: (x1 - x0) / 2, hd: (z1 - z0) / 2, c, s };
  const ex = Math.abs(q.hw * c) + Math.abs(q.hd * s), ez = Math.abs(q.hw * s) + Math.abs(q.hd * c);
  q.reto = Math.abs(c * s) < 1e-9;
  q.x0 = q.cx - ex; q.x1 = q.cx + ex; q.z0 = q.cz - ez; q.z1 = q.cz + ez;
  return q;
}
export const cantos = (q, folga = 0) => [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => {
  const lx = a * Math.max(0.001, q.hw - folga), lz = b * Math.max(0.001, q.hd - folga);
  return [q.cx + lx * q.c + lz * q.s, q.cz - lx * q.s + lz * q.c];
});
function distancia(q, x, z) {
  if (q.reto) {
    const ax = x < q.x0 ? q.x0 - x : x > q.x1 ? x - q.x1 : 0, az = z < q.z0 ? q.z0 - z : z > q.z1 ? z - q.z1 : 0;
    return ax === 0 ? az : az === 0 ? ax : Math.sqrt(ax * ax + az * az);
  }
  const dx = x - q.cx, dz = z - q.cz;
  const lx = Math.abs(dx * q.c - dz * q.s) - q.hw, lz = Math.abs(dx * q.s + dz * q.c) - q.hd;
  return Math.hypot(Math.max(lx, 0), Math.max(lz, 0));
}
export function sobrepoe(a, b, folga = EPS) {
  if (a.x1 <= b.x0 + folga || b.x1 <= a.x0 + folga || a.z1 <= b.z0 + folga || b.z1 <= a.z0 + folga) return false;
  if (a.reto && b.reto) return true;
  const dx = b.cx - a.cx, dz = b.cz - a.cz;
  for (const [ex, ez] of [[a.c, -a.s], [a.s, a.c], [b.c, -b.s], [b.s, b.c]]) {
    const pa = a.hw * Math.abs(ex * a.c - ez * a.s) + a.hd * Math.abs(ex * a.s + ez * a.c);
    const pb = b.hw * Math.abs(ex * b.c - ez * b.s) + b.hd * Math.abs(ex * b.s + ez * b.c);
    if (Math.abs(dx * ex + dz * ez) >= pa + pb - folga) return false;
  }
  return true;
}

/* ---------------------------------------------------------------- a sala */
const distSegmento = (x, z, a, b) => {
  const dx = b[0] - a[0], dz = b[1] - a[1], L2 = dx * dx + dz * dz || 1e-9;
  const t = limitar(((x - a[0]) * dx + (z - a[1]) * dz) / L2, 0, 1);
  return Math.hypot(x - a[0] - t * dx, z - a[1] - t * dz);
};
export function dentroDoContorno(x, z, contorno) {
  let dentro = false;
  for (let i = 0, j = contorno.length - 1; i < contorno.length; j = i++) {
    const [xi, zi] = contorno[i], [xj, zj] = contorno[j];
    if ((zi > z) !== (zj > z) && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) dentro = !dentro;
  }
  return dentro;
}
export function areaDoContorno(p) {
  let s = 0;
  for (let i = 0; i < p.length; i++) { const a = p[i], b = p[(i + 1) % p.length]; s += a[0] * b[1] - b[0] * a[1]; }
  return Math.abs(s) / 2;
}
const cruzam = (a, b, c, d) => {
  const o = (p, q, r) => (q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]);
  return o(a, b, c) * o(a, b, d) < -1e-9 && o(c, d, a) * o(c, d, b) < -1e-9;
};
/** O contorno se cruza (uma parede passa por cima da outra)? */
export function contornoTorto(p) {
  if (p.length < 3 || areaDoContorno(p) < 1) return true;
  for (let i = 0; i < p.length; i++) for (let j = i + 1; j < p.length; j++) if (cruzam(p[i], p[(i + 1) % p.length], p[j], p[(j + 1) % p.length])) return true;
  return false;
}

/** A sala pronta para as contas: os lados com a normal para dentro, as portas, o hall e os pilares. */
export function prepararSala(espaco) {
  const contorno = espaco.contorno;
  const xs = contorno.map((p) => p[0]), zs = contorno.map((p) => p[1]);
  const lados = contorno.map((a, i) => {
    const b = contorno[(i + 1) % contorno.length];
    const L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1e-6;
    const ux = (b[0] - a[0]) / L, uz = (b[1] - a[1]) / L;
    let n = [-uz, ux];
    const mx = (a[0] + b[0]) / 2, mz = (a[1] + b[1]) / 2;
    if (!dentroDoContorno(mx + n[0] * 0.02, mz + n[1] * 0.02, contorno)) n = [uz, -ux];
    return { i, a, b, L, u: [ux, uz], n, tipo: (espaco.arestas || [])[i] || "parede", r: Math.atan2(n[0], n[1]) / RAD };
  });
  const portas = (espaco.portas || []).filter((p) => lados[p.aresta]).map((p) => {
    const l = lados[p.aresta];
    const largura = Math.min(p.largura || 1.6, l.L);
    const t = limitar(p.t ?? l.L / 2, largura / 2, l.L - largura / 2);
    const em = (k) => [l.a[0] + l.u[0] * k, l.a[1] + l.u[1] * k];
    const meio = em(t);
    return { ...p, t, largura, lado: l, meio, de: em(t - largura / 2), ate: em(t + largura / 2) };
  });
  const maior = Math.max(...xs) - Math.min(...xs), menor = Math.max(...zs) - Math.min(...zs);
  const fundoHall = Math.min(REGRAS.hallFundo, Math.min(maior, menor) * 0.35);
  const halls = portas.map((p) => retangulo(p.meio[0], p.meio[1], p.lado.r, -p.largura / 2 - REGRAS.hallLado, 0, p.largura / 2 + REGRAS.hallLado, fundoHall));
  // os trechos de parede de verdade (sem os vãos), para a passagem
  const muros = [];
  for (const l of lados) {
    if (l.tipo === "aberto") continue;
    let k = 0;
    const vaos = portas.filter((p) => p.lado === l).map((p) => [p.t - p.largura / 2, p.t + p.largura / 2]).sort((x, y) => x[0] - y[0]);
    const em = (t) => [l.a[0] + l.u[0] * t, l.a[1] + l.u[1] * t];
    for (const [de, ate] of vaos) { if (de - k > 0.01) muros.push([em(k), em(de)]); k = Math.max(k, ate); }
    if (l.L - k > 0.01) muros.push([em(k), l.b]);
  }
  return {
    caixa: contorno.length === 4 && lados.every((l) => Math.abs(l.u[0] * l.u[1]) < 1e-9), esquadro: lados.every((l) => Math.abs(l.u[0] * l.u[1]) < 1e-9), contorno, lados, portas, halls, muros, pe: Number(espaco.pe_direito) || 4, area: areaDoContorno(contorno),
    x0: Math.min(...xs), x1: Math.max(...xs), z0: Math.min(...zs), z1: Math.max(...zs),
    obstaculos: (espaco.obstaculos || []).map((o) => ({ o, q: retangulo(o.x, o.z, o.r || 0, -o.w / 2, -o.d / 2, o.w / 2, o.d / 2) })),
  };
}
export function cabeNaSala(q, sala) {
  if (q.reto && sala.caixa) return q.x0 > sala.x0 - EPS && q.x1 < sala.x1 + EPS && q.z0 > sala.z0 - EPS && q.z1 < sala.z1 + EPS;
  if (q.reto && sala.esquadro) { // paredes todas em ângulo reto: o meio está dentro e nenhuma parede passa por dentro da coisa
    const x0 = q.x0 + EPS, x1 = q.x1 - EPS, z0 = q.z0 + EPS, z1 = q.z1 - EPS; for (const { a, b } of sala.lados) if (Math.max(a[0], b[0]) > x0 && Math.min(a[0], b[0]) < x1 && Math.max(a[1], b[1]) > z0 && Math.min(a[1], b[1]) < z1) return false;
    return dentroDoContorno(q.cx, q.cz, sala.contorno);
  }
  const c = cantos(q, EPS);
  if (!c.every(([x, z]) => dentroDoContorno(x, z, sala.contorno))) return false;
  for (let i = 0; i < 4; i++) for (const l of sala.lados) if (cruzam(c[i], c[(i + 1) % 4], l.a, l.b)) return false;
  return true;
}

/* ---------------------------------------------------------------- o lugar de cada coisa */
/** A faixa de uso de um objeto: { frente, tras, lados }. */
export function usoDe(o, catalogo) {
  if (o.uso) return o.uso; // o conjunto da coleção já traz a faixa dele
  if (o.tipo === "area") {
    const a = (catalogo.areas || {})[o.area] || {}, s = a.seguranca || 0;
    return a.uso ? { frente: a.uso.frente || 0, tras: a.uso.tras || 0, lados: a.uso.lados || 0 } : { frente: s, tras: s, lados: s };
  }
  if (o.tipo === "apoio") {
    const a = APOIO[o.apoio] || {};
    return { frente: a.frente || 0, tras: a.tras || 0, lados: a.lados || 0 };
  }
  if (o.tipo === "item") {
    const i = itemDe(o.ref, catalogo) || {};
    const u = i.uso || {}, todos = Number(u.todos) || 0;
    return { frente: Math.max(todos, Number(u.frente) || 0), tras: Math.max(todos, Number(u.tras) || 0),
      lados: Math.max(todos, Number(u.lados) || 0, i.parede ? REGRAS.lado : 0) };
  }
  if (o.tipo === "criado") return { frente: o.frente ?? 1, tras: 0, lados: 0 };
  return { frente: 0, tras: 0, lados: 0 };
}
/** O que da medida de uma máquina é estimado: "" (é a do cadastro), "altura" (o cadastro só traz a da mesa) ou "medida". */
export const estimativa = (item) => (item && (item.estimada || (item.medidas_reais === false && !item.modelo ? "medida" : ""))) || "";
/** A mesma coisa em uma frase, para a tela e para as folhas. */
export const sobreAMedida = (item) => ({ medida: "A medida é estimada pela foto: o cadastro ainda não tem a dele.", altura: `A largura e o fundo são os do cadastro. A altura é estimada: o cadastro traz só a da mesa${item && item.altura_mesa ? ` (${metros(item.altura_mesa)} m)` : ""}.` })[estimativa(item)] || (item && item.nota) || "A medida é a do cadastro do site.";
export function itemDe(ref, catalogo) {
  if (!catalogo._porId) Object.defineProperty(catalogo, "_porId", { value: new Map((catalogo.itens || []).flatMap((i) => [[String(i.id), i], ...(i.casa ? [[i.casa, i]] : [])])), enumerable: false });
  return catalogo._porId.get(String(ref));
}
export const corpoDe = (o) => retangulo(o.x, o.z, o.r, -o.w / 2, -o.d / 2, o.w / 2, o.d / 2);
export function zonaDe(o, catalogo) {
  const u = usoDe(o, catalogo);
  return retangulo(o.x, o.z, o.r, -o.w / 2 - u.lados, -o.d / 2 - u.tras, o.w / 2 + u.lados, o.d / 2 + u.frente);
}
/**
 * O brinquedão de blocos não toma o retângulo todo: o circuito suspenso deixa passar por baixo.
 * As partes dele na sala: [{ q, y (de que altura para cima), uso }]; null nas outras coisas.
 */
export function partesDe(o, catalogo, pe) {
  if (o.tipo !== "area" || o.area !== "blocos") return null;
  const oc = ocupacaoDe(o, pe || 4), u = usoDe(o, catalogo), em = (r, y, uso) => ({ q: retangulo(o.x, o.z, o.r, r.x0, r.z0, r.x1, r.z1), y, uso });
  const frente = oc.chao.filter((r) => !oc.chao.some((s) => s !== r && s.z0 > r.z1 - 0.2 && s.x0 < r.x1 - 0.1 && s.x1 > r.x0 + 0.1)).map((r) => em({ ...r, z0: r.z1, z1: r.z1 + u.frente }, 0, true));
  return [...oc.chao.map((r) => em(r, 0, false)), ...oc.postes.map((r) => em(r, 0, false)), ...oc.alto.map((r) => em(r, r.y, false)), ...frente];
}
/** Uma coisa de altura `h` (com a base em `y`) bate na parte? */
const bateNaParte = (q, y, h, p, folga = EPS) => (p.y === 0 ? y < 2 : y + h > p.y - 0.03) && sobrepoe(q, p.q, folga);
/** Ocupa o chão (o piso, a fita de LED e o que está no alto não fecham a passagem)? */
const noChao = (o) => ((o.tipo !== "peca" && o.tipo !== "apoio") || (o.y || 0) < 2) && (o.tipo !== "peca" || (o.h || 0) > 0.12);
/** As peças soltas de um mesmo conjunto contam como um corpo só. */
export function corpos(objetos, catalogo, pe) {
  const lista = [], grupos = new Map();
  for (const o of objetos) {
    if (!noChao(o)) continue;
    if (o.tipo === "peca" && o.grupo) {
      const q = corpoDe(o), g = grupos.get(o.grupo);
      if (g) { g.x0 = Math.min(g.x0, q.x0); g.x1 = Math.max(g.x1, q.x1); g.z0 = Math.min(g.z0, q.z0); g.z1 = Math.max(g.z1, q.z1); g.ids.push(o.id); } else grupos.set(o.grupo, { x0: q.x0, x1: q.x1, z0: q.z0, z1: q.z1, ids: [o.id], o });
    } else { const partes = partesDe(o, catalogo, pe); lista.push({ o, ids: [o.id], corpo: corpoDe(o), zona: zonaDe(o, catalogo), ...(partes ? { partes } : {}), ...(o.tipo === "area" ? { acessos: faixasDe(o, catalogo, pe) } : {}) }); }
  }
  for (const g of grupos.values()) {
    const q = retangulo((g.x0 + g.x1) / 2, (g.z0 + g.z1) / 2, 0, (g.x0 - g.x1) / 2, (g.z0 - g.z1) / 2, (g.x1 - g.x0) / 2, (g.z1 - g.z0) / 2);
    lista.push({ o: g.o, ids: g.ids, corpo: q, zona: q });
  }
  return lista;
}

/** O que fecha o caminho de quem anda: a zona da coisa ou, no brinquedão de blocos, só o que está no chão. */
const tampam = (c) => (c.miolo ? c.miolo.flatMap(tampam) : c.partes ? c.partes.filter((p) => p.y < 1.9).map((p) => p.q) : [c.zona]);
/** O que está mesmo de pé no chão. A faixa de segurança em volta da área fica livre: não serve de corredor, mas é por ela que se chega à porta do brinquedo. */
const dePe = (c) => (c.miolo ? c.miolo.flatMap(dePe) : c.partes ? c.partes.filter((p) => p.y < 1.9 && !p.uso).map((p) => p.q) : [c.o && c.o.tipo === "area" ? c.corpo : c.zona]);

/* ---------------------------------------------------------------- a passagem */
let MAPAS = [new Uint8Array(0), new Uint8Array(0)]; // os de `aindaServe`, do mesmo jeito
let FILA = new Int32Array(0); // a fila de `alcance`, uma para todos: só vale durante a conta
const GRADES = new Map(); // a grade vazia de cada sala: o gerador testa dezenas de plantas na mesma, e só a sala entra na conta
/** Uma grade com o centro de quem anda: a meio corredor de toda parede, pilar e zona. */
export class Passagem {
  constructor(sala, corredor = REGRAS.corredor) {
    const W = sala.x1 - sala.x0, D = sala.z1 - sala.z0, maior = Math.max(W, D);
    this.g = maior <= 25 ? 0.1 : maior <= 40 ? 0.2 : 0.3;
    this.sala = sala;
    this.meio = corredor / 2 - this.g / 2;
    this.nx = Math.max(1, Math.round(W / this.g));
    this.nz = Math.max(1, Math.round(D / this.g));
    const chave = JSON.stringify([corredor, sala.contorno, sala.lados.map((l) => l.tipo), sala.portas.map((p) => [p.de, p.ate]), sala.muros, sala.obstaculos.map((o) => o.q)]), pronta = GRADES.get(chave);
    if (pronta) { this.base = pronta.base; this.inicio = pronta.inicio; return; }
    this.base = new Uint8Array(this.nx * this.nz);
    this.inicio = []; if (GRADES.size > 5) GRADES.delete(GRADES.keys().next().value); GRADES.set(chave, this);
    for (let k = 0; k < this.nz; k++) for (let i = 0; i < this.nx; i++) if (dentroDoContorno(this.x(i), this.z(k), sala.contorno)) this.base[k * this.nx + i] = 1;
    for (const [a, b] of sala.muros) {
      this._marcar(this.base, Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.max(a[0], b[0]), Math.max(a[1], b[1]), (x, z) => distSegmento(x, z, a, b) < this.meio);
    }
    for (const { q } of sala.obstaculos) this._tampar(this.base, q);
    const abertos = sala.lados.filter((l) => l.tipo === "aberto").map((l) => [l.a, l.b]);
    for (const [a, b] of sala.portas.map((p) => [p.de, p.ate]).concat(abertos)) {
      this._marcar(null, Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.max(a[0], b[0]), Math.max(a[1], b[1]), (x, z, c) => {
        if (this.base[c] && distSegmento(x, z, a, b) < this.meio + this.g) this.inicio.push(c);
        return false;
      });
    }
  }
  x(i) { return this.sala.x0 + (i + 0.5) * this.g; }
  z(k) { return this.sala.z0 + (k + 0.5) * this.g; }
  _marcar(mapa, x0, z0, x1, z1, teste, folga = this.meio + 2 * this.g) {
    const g = this.g, s = this.sala;
    const i0 = Math.max(0, Math.floor((x0 - folga - s.x0) / g)), i1 = Math.min(this.nx - 1, Math.ceil((x1 + folga - s.x0) / g));
    const k0 = Math.max(0, Math.floor((z0 - folga - s.z0) / g)), k1 = Math.min(this.nz - 1, Math.ceil((z1 + folga - s.z0) / g));
    for (let k = k0; k <= k1; k++) for (let i = i0; i <= i1; i++) {
      const c = k * this.nx + i;
      if (teste(this.x(i), this.z(k), c)) { if (!mapa) return true; mapa[c] = 0; }
    }
    return false;
  }
  _tampar(mapa, q) {
    if (q.reto) {
      // o miolo de uma vez; só as quinas precisam da distância
      const g = this.g, s = this.sala, m = this.meio;
      const i0 = Math.max(0, Math.floor((q.x0 - m - s.x0) / g)), i1 = Math.min(this.nx - 1, Math.ceil((q.x1 + m - s.x0) / g));
      const k0 = Math.max(0, Math.floor((q.z0 - m - s.z0) / g)), k1 = Math.min(this.nz - 1, Math.ceil((q.z1 + m - s.z0) / g));
      for (let k = k0; k <= k1; k++) {
        const z = this.z(k), az = z < q.z0 ? q.z0 - z : z > q.z1 ? z - q.z1 : 0;
        if (az >= m) continue;
        const alcance = az > 0 ? Math.sqrt(m * m - az * az) : m;
        for (let i = i0; i <= i1; i++) { const x = this.x(i); if (x > q.x0 - alcance && x < q.x1 + alcance) mapa[k * this.nx + i] = 0; }
      }
      return;
    }
    this._marcar(mapa, q.x0, q.z0, q.x1, q.z1, (x, z) => distancia(q, x, z) < this.meio); }
  /** Os centros alcançados a partir das entradas. */
  alcance(zonas) {
    const livre = this.base.slice();
    for (const q of zonas) this._tampar(livre, q);
    const visto = new Uint8Array(livre.length), nx = this.nx, fila = FILA.length < livre.length ? (FILA = new Int32Array(livre.length)) : FILA;
    let ini = 0, fim = 0;
    const por = (c) => { if (livre[c] && !visto[c]) { visto[c] = 1; fila[fim++] = c; } };
    this.inicio.forEach(por);
    while (ini < fim) {
      const c = fila[ini++], i = c % nx; let v;
      if (i > 0 && livre[(v = c - 1)] && !visto[v]) { visto[v] = 1; fila[fim++] = v; }
      if (i < nx - 1 && livre[(v = c + 1)] && !visto[v]) { visto[v] = 1; fila[fim++] = v; }
      if (c >= nx && livre[(v = c - nx)] && !visto[v]) { visto[v] = 1; fila[fim++] = v; }
      if ((v = c + nx) < livre.length && livre[v] && !visto[v]) { visto[v] = 1; fila[fim++] = v; }
    }
    return visto;
  }
  /**
   * Com `zonas` a mais no mapa `antes` (o que já se alcança), `serve(visto)` ainda vale? O que não se alcançava continua
   * sem se alcançar: primeiro se olha sem andar; depois, se em volta das zonas tudo se liga por perto, ninguém ficou
   * ilhado e a resposta é essa; só o resto pede andar pela sala inteira.
   */
  aindaServe(antes, zonas, serve) {
    const n = antes.length, nx = this.nx, nz = this.nz, g = this.g, s = this.sala; if (MAPAS[0].length < n) MAPAS = [new Uint8Array(n), new Uint8Array(n)]; if (FILA.length < n) FILA = new Int32Array(n);
    const livre = MAPAS[0].subarray(0, n), visto = MAPAS[1].subarray(0, n), fila = FILA; livre.set(antes); for (const q of zonas) this._tampar(livre, q);
    if (!serve(livre)) return false; if (!zonas.length) return true;
    let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity; for (const q of zonas) { x0 = Math.min(x0, q.x0); x1 = Math.max(x1, q.x1); z0 = Math.min(z0, q.z0); z1 = Math.max(z1, q.z1); }
    const f = this.meio + 3 * g, i0 = Math.max(0, Math.floor((x0 - f - s.x0) / g)), i1 = Math.min(nx - 1, Math.ceil((x1 + f - s.x0) / g)), k0 = Math.max(0, Math.floor((z0 - f - s.z0) / g)), k1 = Math.min(nz - 1, Math.ceil((z1 + f - s.z0) / g));
    const andar = (a, b, c, d) => {
      let ini = 0, fim = FIM; while (ini < fim) {
        const v = fila[ini++], i = v % nx, k = (v - i) / nx;
        if (i > a && livre[v - 1] && !visto[v - 1]) { visto[v - 1] = 1; fila[fim++] = v - 1; } if (i < b && livre[v + 1] && !visto[v + 1]) { visto[v + 1] = 1; fila[fim++] = v + 1; }
        if (k > c && livre[v - nx] && !visto[v - nx]) { visto[v - nx] = 1; fila[fim++] = v - nx; } if (k < d && livre[v + nx] && !visto[v + nx]) { visto[v + nx] = 1; fila[fim++] = v + nx; }
      }
    };
    let FIM = 0; if (this.inicio.every((c) => livre[c] === antes[c])) {
      for (let k = k0; k <= k1; k++) visto.fill(0, k * nx + i0, k * nx + i1 + 1);
      const beira = (v, i, k) => (i > 0 && antes[v - 1] && !livre[v - 1]) || (i < nx - 1 && antes[v + 1] && !livre[v + 1]) || (k > 0 && antes[v - nx] && !livre[v - nx]) || (k < nz - 1 && antes[v + nx] && !livre[v + nx]);
      let ligado = true; for (let k = k0; k <= k1 && ligado; k++) for (let i = i0; i <= i1; i++) { const v = k * nx + i; if (livre[v] && !visto[v] && beira(v, i, k)) { if (FIM) { ligado = false; break; } visto[v] = 1; fila[0] = v; FIM = 1; andar(i0, i1, k0, k1); } }
      if (ligado) return true; FIM = 0;
    }
    visto.fill(0); for (const c of this.inicio) if (livre[c] && !visto[c]) { visto[c] = 1; fila[FIM++] = c; } andar(0, nx - 1, 0, nz - 1); return serve(visto);
  }
  chega(visto, q) {
    const perto = this.meio + this.g * 1.6;
    if (q.reto) { // o caso de quase sempre, sem uma chamada por quadradinho
      const g = this.g, s = this.sala, i0 = Math.max(0, Math.floor((q.x0 - perto - s.x0) / g)), i1 = Math.min(this.nx - 1, Math.ceil((q.x1 + perto - s.x0) / g)), k0 = Math.max(0, Math.floor((q.z0 - perto - s.z0) / g)), k1 = Math.min(this.nz - 1, Math.ceil((q.z1 + perto - s.z0) / g));
      for (let k = k0; k <= k1; k++) {
        const z = this.z(k), az = z < q.z0 ? q.z0 - z : z > q.z1 ? z - q.z1 : 0; if (az > perto) continue;
        const a = q.x0 - Math.sqrt(perto * perto - az * az), b = q.x1 + (q.x0 - a), n = k * this.nx; for (let i = i0; i <= i1; i++) if (visto[n + i] === 1) { const x = this.x(i); if (x >= a && x <= b) return true; }
      }
      return false;
    }
    return this._marcar(null, q.x0, q.z0, q.x1, q.z1, (x, z, c) => visto[c] === 1 && distancia(q, x, z) <= perto);
  }
}

/* ---------------------------------------------------------------- uma coisa e a outra */
const altoDe = (c) => (c.o.tipo === "area" ? Math.max(c.o.h || 0, 2) : c.o.h || 0);
/** O vão livre entre dois corpos, em metros (0 = encostados ou um sobre o outro). */
export const vaoEntre = (a, b) => { const x = Math.max(a.x0 - b.x1, b.x0 - a.x1, 0), z = Math.max(a.z0 - b.z1, b.z0 - a.z1, 0); return Math.hypot(x, z); };
/**
 * "batida" = um em cima do outro; "acesso" = um tapa a entrada (ou a saída do tobogã) do outro; "uso" = um na faixa que
 * o outro precisa livre; "" = tudo bem.
 * O que a pessoa liberou ("Pode ficar em cima de outro", `o.livre`) não bate em ninguém; `rigor` ignora a liberação.
 */
export function batem(a, b, rigor = false) {
  if (!rigor && (a.o.livre || b.o.livre)) return "";
  // peça solta dentro de uma área ou de outra peça é montagem, não batida
  if (a.o.tipo === "peca" || b.o.tipo === "peca") return "";
  const tapa = (a.acessos || b.acessos) && (tapaDe(a, b) || tapaDe(b, a)) ? "acesso" : "";
  if (a.partes || b.partes) {
    // o que passa por baixo do circuito suspenso só bate se for mais alto que o vão
    const [p, o] = a.partes ? [a, b] : [b, a]; if (!sobrepoe(p.zona, o.corpo, -1.2)) return tapa;
    const doOutro = o.partes ? o.partes.filter((k) => !k.uso).map((k) => ({ q: k.q, y: k.y, h: k.y ? 0.5 : 2 })) : [{ q: o.corpo, y: o.o.y || 0, h: altoDe(o) }];
    if (doOutro.some((k) => p.partes.some((r) => !r.uso && bateNaParte(k.q, k.y, k.h, r)))) return "batida"; if (tapa) return tapa;
    return doOutro.some((k) => p.partes.some((r) => r.uso && bateNaParte(k.q, k.y, k.h, r, 0.03))) ? "uso" : "";
  }
  const [ya, yb] = [a.o.y || 0, b.o.y || 0]; if (ya >= yb + altoDe(b) - 0.02 || yb >= ya + altoDe(a) - 0.02) return ""; // um apoiado em cima do outro (o vaso na mesa)
  if (sobrepoe(a.corpo, b.corpo)) return "batida"; if (tapa) return tapa;
  return (sobrepoe(a.corpo, b.zona, 0.03) && !encostaEm(a.o, b.o)) || (sobrepoe(a.zona, b.corpo, 0.03) && !encostaEm(b.o, a.o)) ? "uso" : "";
}
/** O guarda-sapatos pode encostar no brinquedo em que se entra descalço, e o banco na cerca baixa do baby (menos na entrada deles): ali a folga em volta não é de uso. */
const encostaEm = (o, area) => (o.apoio === "sapateira" && area.tipo === "area" && DESCALCO.has(area.area)) || (o.apoio === "banco" && area.area === "baby");
/** Até onde se anda para usar a coisa `c`: a zona dela. Encostada num brinquedo, ela está na frente dele, que já é lugar de andar: basta chegar à beira dessa frente. */
function chegadaDe(c, vizinhos) {
  if (c.o.apoio !== "sapateira" && c.o.apoio !== "banco") return c.zona; const { o, corpo } = c, dx = Math.sin((o.r || 0) * RAD), dz = Math.cos((o.r || 0) * RAD);
  for (const v of vizinhos) if (v.zona && !v.partes && encostaEm(o, v.o) && sobrepoe(corpo, v.zona)) {
    const z = v.zona, beira = (z.cx - o.x) * dx + (z.cz - o.z) * dz + z.hw * Math.abs(dx * z.c - dz * z.s) + z.hd * Math.abs(dx * z.s + dz * z.c); if (beira > 0 && beira < 2.5) return retangulo(o.x, o.z, o.r, -o.w / 2, -o.d / 2, o.w / 2, Math.max(beira, o.d / 2 + (APOIO[o.apoio].frente || 0)));
  }
  return c.zona;
}
/** A folga em volta de uma área é de passar, e quem usa o guarda-sapatos ou o banco está entrando: destes, só o corpo sai da faixa da entrada. Da máquina e do balcão, sai também quem está na frente. */
const soCorpo = (o) => o.tipo === "area" || ["sapateira", "banco", "sofa", "vaso"].includes(o.apoio);
/**
 * O que impede a coisa de ficar onde está: { k: "fora" | "pilar" | "porta" | "batida", com, acesso, frase } ou null. Com
 * `acesso`, é a entrada de um brinquedo que ficaria tapada (`frase` diz qual). A liberada só respeita a parede e a porta. `juntos` (Set de ids): só com esses a liberação vale; é o rigor de quem acabou de chegar.
 */
export function impede(c, outros, sala, juntos = null) {
  if (c.o.tipo === "peca") return sobraParaFora(c.corpo, sala) ? { k: "fora" } : null;
  if (!cabeNaSala(c.corpo, sala)) return { k: "fora" };
  if (!c.o.livre || juntos) for (const { o, q } of sala.obstaculos) if (noPilar(c, q)) return { k: "pilar", com: o };
  const direta = portaNaEscada(c, sala); for (const [i, h] of sala.halls.entries()) if (i !== direta && naPorta(c, h)) return { k: "porta" };
  let tapa = null; for (const b of outros) { const k = batem(c, b, !!juntos && !juntos.has(b.o.id)); if (k === "batida") return { k, com: b.o }; if (k === "acesso" && !tapa) tapa = impedeAcesso(c, b); }
  if (!tapa && c.acessos && (!c.o.livre || juntos)) for (const f of c.acessos) { const p = naParede(f, sala); if (p) return { k: "batida", com: { id: "", tipo: "acesso", nome: `quem usa ${nomeDoAcesso(f)}` }, acesso: f, frase: `ficaria com ${nomeDoAcesso(f)} virada para ${p.k === "pilar" ? "um pilar" : "a parede"}` }; }
  return tapa;
}
const noPilar = (c, q) => (c.partes ? c.partes.some((p) => !p.uso && sobrepoe(p.q, q)) : sobrepoe(c.corpo, q)), naPorta = (c, h) => (c.partes ? c.partes.some((p) => !p.uso && p.y === 0 && sobrepoe(p.q, h, 0.03)) : sobrepoe(c.corpo, h, 0.03));
/** A peça solta (o tapete, o rodapé) pode passar um palmo da linha; mais que isso está fora do lugar. */
const sobraParaFora = (q, sala) => !cabeNaSala({ ...q, hw: Math.max(0.01, q.hw - 0.15), hd: Math.max(0.01, q.hd - 0.15) }, sala);

/* ---------------------------------------------------------------- conferir (qualquer planta) */
/**
 * O que está errado: { problemas: [{ codigo, nivel: "erro" | "aviso", texto, ids }], numeros, nota, itens }.
 * `erro` é o que impede (em cima do outro, fora da sala, sem passagem); `aviso`, o que se conversa.
 * `liberados`: o que a pessoa deixou ficar em cima de outro, [{ texto, ids }]; é só lembrete, não conta na nota.
 */
export function conferir(doc, catalogo) {
  const sala = prepararSala(doc.espaco);
  const lista = corpos(doc.objetos, catalogo, sala.pe);
  const problemas = [];
  const nome = (c) => nomeDe(c.o, catalogo);
  const por = (codigo, nivel, texto, ids = []) => problemas.push({ codigo, nivel, texto, ids });
  if (contornoTorto(doc.espaco.contorno)) por("sala", "erro", "As paredes se cruzam: arrume os cantos da sala.");
  const direta = new Map(lista.map((c) => [c, portaNaEscada(c, sala)])), temEntrada = sala.portas.length > 0 || sala.lados.some((l) => l.tipo === "aberto");
  if (!temEntrada) por("entrada", "erro", "A sala não tem entrada: ponha uma porta ou abra um dos lados.");
  for (const c of lista) {
    if (c.o.tipo === "peca" ? sobraParaFora(c.corpo, sala) : !cabeNaSala(c.corpo, sala)) por("fora", "erro", `${nome(c)} passa da parede da sala.`, c.ids);
    else if (direta.get(c) < 0 && !cabeNaSala(c.zona, sala)) por("uso-parede", "aviso", `${nome(c)}: a faixa de uso encosta na parede; afaste um pouco.`, c.ids);
    const alto = (c.o.y || 0) + (c.o.h || 0);
    const area = c.o.tipo === "area" ? (catalogo.areas || {})[c.o.area] : null;
    if (area && sala.pe < peDe(area, c.o)) por("altura", "erro", `${nome(c)} pede pé-direito de ${metros(peDe(area, c.o))} m; a sala tem ${metros(sala.pe)} m.`, c.ids);
    else if (!area && alto + (c.o.tipo === "item" ? REGRAS.folgaTeto : 0) > sala.pe + 0.001) por("altura", "erro", `${nome(c)} tem ${metros(alto)} m de altura; o pé-direito é ${metros(sala.pe)} m.`, c.ids);
    if (area && !(c.o.blocos || []).length && (Math.max(c.o.w, c.o.d) < Math.max(...area.min) - 0.01 || Math.min(c.o.w, c.o.d) < Math.min(...area.min) - 0.01)) {
      por("pequena", "aviso", `${nome(c)} está menor que o mínimo (${metros(area.min[0])} × ${metros(area.min[1])} m).`, c.ids);
    }
    if (!c.o.livre) for (const { o, q } of sala.obstaculos) if (noPilar(c, q)) por("pilar", "erro", `${nome(c)} está em cima ${o.tipo === "pilar" ? "de um pilar" : "de uma parte bloqueada"}.`, c.ids);
    if (direta.get(c) >= 0) por("porta-direta", "aviso", `A porta da sala dá direto na escada de ${nome(c)}: deixe o vão sem folha, ou abrindo para fora, e confira a saída de emergência com o engenheiro.`, c.ids);
    sala.halls.forEach((h, i) => { if (i !== direta.get(c) && naPorta(c, h)) por("porta", "erro", `${nome(c)} tampa a ${sala.portas[i].tipo === "saida" ? "saída" : "entrada"}.`, c.ids); });
  }
  // a entrada do brinquedo que dá na parede ou no pilar: se ele tem outra livre, é só aviso
  const tapadas = new Set(); for (const c of lista) if (c.acessos && !c.o.livre) { const presa = c.acessos.map((f) => [f, naParede(f, sala)]).filter((x) => x[1]), sobra = c.acessos.some((f) => f.tipo === "entrada" && !presa.some((x) => x[0] === f)); for (const [f, p] of presa) { tapadas.add(f); por("acesso", f.tipo === "entrada" && sobra ? "aviso" : "erro", `${nomeDoAcesso(f).replace(/^a/, "A")} ${p.k === "pilar" ? "dá num pilar" : `dá na parede${p.dist > 0.05 ? `, a ${metros(p.dist)} m` : ""}`}: vire ou afaste, para sobrar ${metros(f.fundo)} m livres.`, c.ids); } }
  for (let i = 0; i < lista.length; i++) for (let j = i + 1; j < lista.length; j++) {
    const a = lista[i], b = lista[j], k = batem(a, b), ids = a.ids.concat(b.ids);
    if (k === "batida") por("batida", "erro", `${nome(a)} e ${nome(b)} estão um em cima do outro.`, ids);
    else if (k === "acesso") for (const [x, y] of [[a, b], [b, a]]) { const f = tapaDe(x, y); if (f) { por("acesso", "erro", `${nome(x)} tapa ${nomeDoAcesso(f)}.`, x.ids.concat(y.ids)); tapadas.add(f); } }
    else if (k === "uso") { const v = vaoEntre(a.corpo, b.corpo); por("uso", "aviso", a.partes || b.partes ? `${nome(a.partes ? b : a)} está na frente de ${nome(a.partes ? a : b)}: deixe 1 m para entrar e sair.` : `${nome(a)} e ${nome(b)}: um está na faixa de uso do outro${v > 0.01 ? ` (só ${metros(v)} m entre eles)` : ""}.`, ids); }
  }
  const cruza = new Map(); for (const c of lista) if (c.o.livre) cruza.set(c, [...lista.filter((b) => b !== c && ["batida", "acesso"].includes(batem(c, b, true))).map(nome), ...sala.obstaculos.filter((x) => noPilar(c, x.q)).map((x) => (x.o.tipo === "pilar" ? "um pilar" : "uma parte bloqueada"))]);
  const liberados = [...cruza].map(([c, l]) => ({ texto: `Liberado para ficar em cima: ${nome(c)}${l.length ? ` (está em ${l.slice(0, 2).join(" e ")}${l.length > 2 ? ` e mais ${l.length - 2}` : ""})` : " (agora não está em cima de nada)"}.`, ids: c.ids }));
  const passagem = new Passagem(sala);
  const visto = passagem.alcance(lista.flatMap(tampam));
  if (temEntrada) {
    for (const c of lista) if (c.o.tipo !== "peca" && direta.get(c) < 0 && !(cruza.get(c) || []).length && !passagem.chega(visto, chegadaDe(c, lista))) por("passagem", "erro", `Não há corredor de 1,20 m até ${nome(c)}.`, c.ids);
    // e a pé, até a porta de cada brinquedo: 0,90 m no mínimo
    let estreita = null; const chegaA = (f) => passagem.chega(visto, f.q) || (estreita = estreita || (() => { const p = new Passagem(sala, FAIXA.passagem); return { p, v: p.alcance(lista.flatMap(dePe)) }; })()).p.chega(estreita.v, f.q);
    for (const c of lista) if (c.acessos && direta.get(c) < 0 && !(cruza.get(c) || []).length && !problemas.some((p) => p.codigo === "passagem" && p.ids[0] === c.ids[0])) for (const f of c.acessos) if (f.tipo === "entrada" && !tapadas.has(f) && !chegaA(f)) { por("acesso", "erro", `Não se chega a pé até ${nomeDoAcesso(f)}: falta um caminho de ${metros(FAIXA.passagem)} m.`, c.ids); break; }
    sala.portas.forEach((p, i) => {
      if (sala.portas.length > 1 && !passagem.chega(visto, sala.halls[i])) por("porta", "erro", `Não se chega à ${p.tipo === "saida" ? "saída" : "porta"} ${i + 1}.`);
    });
  }
  const soma = (q) => 4 * q.hw * q.hd, dasPartes = (c, uso) => c.partes.filter((p) => p.y === 0 && (uso || !p.uso)).reduce((s, p) => s + soma(p.q), 0);
  const ocupada = lista.reduce((s, c) => s + (c.partes ? dasPartes(c) : soma(c.corpo)), 0), uso = lista.reduce((s, c) => s + (c.partes ? dasPartes(c, true) : soma(c.zona)), 0);
  const maquinas = doc.objetos.filter((o) => o.tipo === "item" && (itemDe(o.ref, catalogo) || {}).tipo !== "grande");
  const numeros = {
    area: arred(sala.area), ocupada: arred(ocupada), livre: arred(Math.max(0, sala.area - uso)),
    ocupacao: Math.round((uso / sala.area) * 100), areas: doc.objetos.filter((o) => o.tipo === "area").length,
    maquinas: maquinas.length, modelos: new Set(maquinas.map((o) => o.ref)).size, objetos: lista.length,
  };
  return { problemas, liberados, numeros, nota: notaDe(problemas, numeros), passagem: { g: passagem.g, nx: passagem.nx, nz: passagem.nz, meio: passagem.meio, visto, x0: sala.x0, z0: sala.z0 }, sala };
}
function notaDe(problemas, n) {
  if (!n.objetos) return 0;
  let s = 100;
  const erros = problemas.filter((p) => p.nivel === "erro").length, avisos = problemas.length - erros;
  s -= Math.min(60, erros * 14) + Math.min(16, avisos * 3);
  // o uso bom do espaço: de 50 a 78% com as faixas (menos sobra chão; mais aperta)
  if (n.ocupacao < 50) s -= Math.min(24, (50 - n.ocupacao) * 0.6);
  if (n.ocupacao > 78) s -= Math.min(16, (n.ocupacao - 78) * 0.8);
  if (n.maquinas > 3) s -= Math.max(0, 0.6 - n.modelos / n.maquinas) * 14;
  return Math.max(0, Math.round(s));
}
export function nomeDe(o, catalogo) {
  if (!o) return "";
  if (o.nome && o.tipo !== "item") return o.nome; // a máquina do site leva sempre o nome do cadastro
  if (o.tipo === "area") return ((catalogo.areas || {})[o.area] || {}).nome || "Área";
  if (o.tipo === "item") return (itemDe(o.ref, catalogo) || {}).nome || "Máquina";
  if (o.tipo === "apoio") return (APOIO[o.apoio] || {}).nome || "Apoio";
  if (o.tipo === "criado") return "Objeto novo";
  return o.rotulo || (o.grupo ? "Conjunto de peças" : "Peça");
}

/* ---------------------------------------------------------------- pôr uma coisa no melhor lugar */
/** As coisas de dentro do conjunto da coleção, postas onde ele está. `fechado`: nem num salão vazio se chegaria a ela; a entrada que já veio tapada não conta. */
const fechados = new WeakMap();
function mioloDe(o, catalogo, pe) {
  const lista = corpos(desempacotar(o.conteudo, o), catalogo, pe);
  if (!fechados.has(o.conteudo)) {
    const p = new Passagem(prepararSala(salaRetangular(o.w + 9, o.d + 9, pe, ["fundo", "direita", "frente", "esquerda"]))), la = corpos(desempacotar(o.conteudo), catalogo, pe), visto = p.alcance(la.flatMap(tampam));
    fechados.set(o.conteudo, la.map((c) => ({ fechado: !p.chega(visto, c.zona), abertas: (c.acessos || []).map((a) => p.chega(visto, a.q) && !la.some((b) => b !== c && b.o.tipo !== "peca" && tapaDe(b, { acessos: [a] }))) })));
  }
  const f = fechados.get(o.conteudo); return lista.map((c, i) => ({ ...c, ...(f[i].fechado ? { fechado: true } : {}), ...(c.acessos ? { acessos: c.acessos.filter((_, k) => f[i].abertas[k]) } : {}) }));
}
/** O posto `p` está entre os que a conta deixa de lado (os que estão sendo mexidos)? */
const fora = (p, menos) => !!menos && menos.includes(p);
class Planta {
  constructor(espaco, catalogo, fixos = []) {
    this.sala = prepararSala(espaco);
    this.catalogo = catalogo;
    this.passagem = new Passagem(this.sala);
    this._chave = null;
    this.postos = corpos(fixos, catalogo, this.sala.pe).map((c) => ({ o: c.o, corpo: c.corpo, zona: c.zona, fixo: true, ...(c.partes ? { partes: c.partes } : {}), acessos: c.o.livre ? [] : c.acessos || [] }));
    // a entrada que a pessoa já deixou sem caminho não trava o resto da sala
    if (this.postos.some((p) => p.acessos.length)) { const visto = this.passagem.alcance(this.postos.flatMap(tampam)); for (const p of this.postos) for (const f of p.acessos) if (!this.passagem.chega(visto, f.q)) f.solta = true; }
    this.diagonal = Math.hypot(this.sala.x1 - this.sala.x0, this.sala.z1 - this.sala.z0);
    const aberto = this.sala.lados.find((l) => l.tipo === "aberto");
    this.porta = this.sala.portas.length ? this.sala.portas[0].meio
      : aberto ? [(aberto.a[0] + aberto.b[0]) / 2, (aberto.a[1] + aberto.b[1]) / 2] : [0, this.sala.z1];
    // quem entra anda em frente: a recepção fica de lado
    const s0 = this.sala.portas[0]; this.eixo = s0 ? retangulo(s0.meio[0], s0.meio[1], s0.lado.r, -s0.largura / 2, 0, s0.largura / 2, 4.5) : null;
  }
  /** O posto `p` atrapalha a zona `q` de uma coisa de altura `h`? Nem a faixa da entrada dele se ocupa (`so`: { o, corpo } de quem pode ter a frente nela). */
  atrapalha(p, q, h, so) { return (p.partes ? p.partes.some((k) => bateNaParte(q, 0, h, k)) : sobrepoe(q, so && encostaEm(so.o, p.o) ? p.corpo : p.zona)) || p.acessos.some((f) => sobrepoe(so ? so.corpo : q, f.q)); }
  /** A frente de cada entrada (`faixas`) fica livre: nada nela, nem parede, nem pilar? */
  abertas(faixas, menos) {
    return faixas.every((f) => !naParede(f, this.sala) && !this.postos.some((p) => !fora(p, menos) && p.o.tipo !== "peca" && (p.partes ? p.partes.some((k) => k.y < 1.9 && !k.uso && sobrepoe(f.q, k.q)) : sobrepoe(f.q, soCorpo(p.o) ? p.corpo : p.zona))));
  }
  /** A zona `q` cabe ali? */
  livre(q, menos, h = 9, so = null) {
    for (const h of this.sala.halls) if (sobrepoe(q, h)) return false; for (const b of this.sala.obstaculos) if (sobrepoe(q, b.q)) return false;
    for (const p of this.postos) if (!(menos && menos.includes(p)) && this.atrapalha(p, q, h, so)) return false;
    return cabeNaSala(q, this.sala);
  }
  /** Chega-se ao posto? Do conjunto da coleção, chega-se a cada coisa de dentro (menos à que já era fechada). */
  chegaEm(visto, p) { return (p.miolo ? p.miolo.every((m) => m.fechado || m.o.tipo === "peca" || this.passagem.chega(visto, m.zona)) : this.passagem.chega(visto, p.o ? chegadaDe(p, this.postos) : p.zona)) && p.acessos.every((f) => f.solta || f.tipo !== "entrada" || this.passagem.chega(visto, f.q)); }
  /** `quem`: { o, corpo } da coisa que se quer pôr. `levados`: os que vão junto, com a zona de cada um. */
  acessivel(q, menos, partes, miolo, acessos = [], levados = [], quem = null) {
    const outras = menos ? this.postos.filter((p) => !fora(p, menos)) : this.postos;
    // o mapa com o que já está posto fica guardado: cada tentativa só acrescenta a dela
    const chave = menos ? menos[0].o.id + "-" + outras.length : "p" + outras.length;
    if (this._chave !== chave) {
      this._chave = chave;
      this._visto = this.passagem.alcance(outras.flatMap(tampam));
    }
    const eu = { zona: quem && !miolo ? chegadaDe({ ...quem, zona: q }, outras) : q, miolo, acessos }, deles = levados.map((l) => (l.o ? chegadaDe(l, [{ ...quem, zona: q }]) : l.zona));
    return this.passagem.aindaServe(this._visto, (partes || miolo ? tampam({ partes, miolo }) : [q]).concat(levados.map((l) => l.zona)), (visto) => this.chegaEm(visto, eu) && deles.every((z) => this.passagem.chega(visto, z))
      && outras.every((p) => p.o.tipo === "peca" || this.chegaEm(visto, p)) && this.sala.halls.every((h) => this.passagem.chega(visto, h)));
  }
  /** Quanto da beira encosta em parede ou no vizinho (0 a 1). */
  toque(q) {
    const c = cantos(q);
    let n = 0, t = 0;
    const perto = this.postos.filter((p) => p.zona.x0 < q.x1 + 0.1 && p.zona.x1 > q.x0 - 0.1 && p.zona.z0 < q.z1 + 0.1 && p.zona.z1 > q.z0 - 0.1), paredes = this.sala.muros.filter(([a, b]) => Math.min(a[0], b[0]) < q.x1 + 0.2 && Math.max(a[0], b[0]) > q.x0 - 0.2 && Math.min(a[1], b[1]) < q.z1 + 0.2 && Math.max(a[1], b[1]) > q.z0 - 0.2);
    if (!perto.length && !paredes.length) return 0;
    for (let i = 0; i < 4; i++) for (let j = 0; j < 3; j++) {
      const f = 0.15 + j * 0.35, a = c[i], b = c[(i + 1) % 4], x = a[0] + (b[0] - a[0]) * f, z = a[1] + (b[1] - a[1]) * f; let tem = false;
      t++;
      for (let k = 0; k < paredes.length && !tem; k++) tem = distSegmento(x, z, paredes[k][0], paredes[k][1]) < 0.2;
      for (let k = 0; k < perto.length && !tem; k++) tem = distancia(perto[k].zona, x, z) < 0.06;
      if (tem) n++;
    }
    return n / t;
  }
  lugares(o, naParede) {
    const u = usoDe(o, this.catalogo), saida = [], s = this.sala, alto = o.tipo === "area" ? 9 : (o.h || 0) + (o.tipo === "item" ? REGRAS.folgaTeto : 0);
    const zona = (x, z, r) => retangulo(x, z, r, -o.w / 2 - u.lados, -o.d / 2 - u.tras, o.w / 2 + u.lados, o.d / 2 + u.frente);
    const locais = o.tipo === "conjunto" ? mioloDe({ ...o, x: 0, z: 0, r: 0 }, this.catalogo, s.pe).flatMap((m) => m.acessos || []) : acessosLocais(o, s.pe), leve = soCorpo(o), corpo = (x, z, r) => corpoDe({ ...o, x, z, r });
    // na casa do milímetro desde já: é nesse lugar que a coisa fica, e é nele que a passagem se mede
    const tentar = (x0, z0, r, mais) => { const x = arred(x0), z = arred(z0), q = zona(x, z, r); if (!this.livre(q, null, alto, leve ? { o, corpo: corpo(x, z, r) } : null)) return; const faixas = locais.map((a) => naSala(a, { x, z, r })); if (this.abertas(faixas, null)) saida.push({ x, z, r, zona: q, faixas, ...mais }); };
    const obst = this.postos.flatMap((p) => (p.partes ? p.partes.filter((k) => k.y === 0 || alto > k.y).map((k) => k.q) : [encostaEm(o, p.o) ? p.corpo : p.zona]).concat(p.acessos.map((f) => f.q))).concat(s.halls, s.obstaculos.map((b) => b.q));
    const unicos = (v) => [...new Set(v.map((n) => Math.round(n * 200) / 200))];
    if (naParede) {
      for (const l of s.lados) {
        if (l.tipo === "aberto") continue;
        const meia = o.w / 2 + u.lados;
        if (l.L < 2 * meia) continue;
        const atras = Math.max(REGRAS.parede, u.tras) + o.d / 2;
        let ts = [meia, l.L - meia, l.L / 2];
        for (const q of obst) {
          if (distancia(q, l.a[0], l.a[1]) > l.L + 3) continue;
          const pr = cantos(q).map(([x, z]) => (x - l.a[0]) * l.u[0] + (z - l.a[1]) * l.u[1]);
          ts.push(Math.min(...pr) - meia, Math.max(...pr) + meia);
        }
        ts = unicos(ts).filter((t) => t >= meia - EPS && t <= l.L - meia + EPS);
        for (const t of ts) {
          const x = l.a[0] + l.u[0] * t + l.n[0] * atras, z = l.a[1] + l.u[1] * t + l.n[1] * atras;
          const r = ((Math.round(l.r * 100) / 100) % 360 + 360) % 360;
          tentar(x, z, r, { lado: l });
        }
      }
      return saida;
    }
    const cheios = this.postos.filter((p) => !p.partes && !encostaEm(o, p.o)).map((p) => p.zona).concat(s.halls, s.obstaculos.map((b) => b.q)).filter((q) => q.reto); // o que já se sabe ocupado, sem fazer a conta inteira
    for (const r of [0, 90, 180, 270]) {
      // a caixa da coisa e, se a entrada pede mais, a caixa com a faixa dela: encosta-se por uma ou pela outra
      const q0 = zona(0, 0, r), f0 = locais.map((a) => naSala(a, { r }).q), e0 = { x0: Math.min(q0.x0, ...f0.map((q) => q.x0)), x1: Math.max(q0.x1, ...f0.map((q) => q.x1)), z0: Math.min(q0.z0, ...f0.map((q) => q.z0)), z1: Math.max(q0.z1, ...f0.map((q) => q.z1)) };
      const cand = (eixo) => {
        const a = eixo + "0", b = eixo + "1", v = [s[a] - q0[a], s[b] - q0[b], (s[a] + s[b]) / 2 - (q0[a] + q0[b]) / 2], ea = e0[a] < q0[a] - 0.02, eb = e0[b] > q0[b] + 0.02;
        for (const p of s.contorno) { const n = p[eixo === "x" ? 0 : 1]; v.push(n - q0[a], n - q0[b]); if (ea) v.push(n - e0[a]); if (eb) v.push(n - e0[b]); }
        for (const q of obst) { v.push(q[b] - q0[a], q[a] - q0[b]); if (ea) v.push(q[b] - e0[a]); if (eb) v.push(q[a] - e0[b]); }
        return unicos(v).filter((n) => n + q0[a] >= s[a] - EPS && n + q0[b] <= s[b] + EPS);
      };
      const varrer = (xs, zs) => { for (const x of xs) { const a = arred(x) + q0.x0, b = arred(x) + q0.x1, l = cheios.filter((q) => b > q.x0 + EPS && q.x1 > a + EPS); for (const z of zs) { const c = arred(z) + q0.z0, d = arred(z) + q0.z1; if (!l.some((q) => d > q.z0 + EPS && q.z1 > c + EPS)) tentar(x, z, r); } } };
      const antes = saida.length;
      if (obst.length > 24) {
        // salão grande: em vez de cruzar tudo com tudo, só os lugares encostados em cada vizinho e nos cantos
        const testar = (x, z) => { if (x + q0.x0 < s.x0 - EPS || x + q0.x1 > s.x1 + EPS || z + q0.z0 < s.z0 - EPS || z + q0.z1 > s.z1 + EPS) return; tentar(x, z, r); };
        for (const q of obst) {
          for (const x of [q.x1 - q0.x0, q.x0 - q0.x1]) for (const z of [q.z0 - q0.z0, q.z1 - q0.z1]) { testar(x, z); testar(x + Math.sign(x - q.cx) * REGRAS.corredor, z); }
          for (const z of [q.z1 - q0.z0, q.z0 - q0.z1]) for (const x of [q.x0 - q0.x0, q.x1 - q0.x1]) { testar(x, z); testar(x, z + Math.sign(z - q.cz) * REGRAS.corredor); }
        }
        varrer(unicos([s.x0 - q0.x0, s.x1 - q0.x1, -(q0.x0 + q0.x1) / 2, s.x0 - e0.x0, s.x1 - e0.x1]), unicos([s.z0 - q0.z0, s.z1 - q0.z1, -(q0.z0 + q0.z1) / 2, s.z0 - e0.z0, s.z1 - e0.z1]));
      } else varrer(cand("x"), cand("z"));
      if (saida.length === antes) {
        // parede inclinada ou canto difícil: varre a sala em passos
        const passo = Math.max(0.4, this.diagonal / 50), xs = [], zs = [];
        for (let x = s.x0 - q0.x0; x <= s.x1 - q0.x1 + EPS; x += passo) xs.push(x);
        for (let z = s.z0 - q0.z0; z <= s.z1 - q0.z1 + EPS; z += passo) zs.push(z);
        varrer(xs, zs);
      }
    }
    return saida;
  }
  /** Perto de quem este apoio deve ficar (acessos.RELACOES): feito uma vez para a busca inteira. */
  quemPuxa(o, alvo) { const R = o.tipo === "apoio" ? RELACOES[o.apoio] : null; return R ? { R, alvos: alvosDa(R, o, alvo ? this.postos.filter((p) => p.o === alvo) : this.postos, this.porta) } : null; }
  /** No lugar `c`, a coisa tem encosto atrás? Fica anotado no lugar, que é de uma busca só. */
  costas(o, c) { if (c.costas === undefined) c.costas = temCostas(retangulo(c.x, c.z, c.r, -o.w / 2, -o.d / 2, o.w / 2, o.d / 2), c.r, this.sala, this.postos); return c.costas; }
  /** Quanto o lugar `c` agrada. Quem fica perto de quem, e virado para onde, está em acessos.RELACOES. `alvo`: a área a que o apoio se destina. */
  nota(o, c, jeito, rnd, alvo = null, junto = this.quemPuxa(o, alvo)) {
    const [px, pz] = this.porta, D = this.diagonal, q = c.zona, ent = c.faixas && c.faixas.find((f) => f.tipo === "entrada"), [ox, oz, or] = ent ? [ent.x, ent.z, ent.dir] : [q.cx, q.cz, c.r]; // o brinquedo olha pela entrada dele, que nem sempre é a frente
    const dPorta = Math.hypot(q.cx - px, q.cz - pz) / D;
    const olha = ((px - ox) * Math.sin(or * RAD) + (pz - oz) * Math.cos(or * RAD)) / (Math.hypot(px - ox, pz - oz) || 1);
    const pertoDe = (teste) => { let m = Infinity; for (const p of this.postos) if (teste(p.o)) m = Math.min(m, Math.hypot(p.zona.cx - q.cx, p.zona.cz - q.cz)); return m < Infinity ? m / D : null; };
    let s = 0;
    if (o.tipo === "area") {
      s += this.toque(q) * 1.4 + olha * 0.35;
      const lateral = (q.cx - (this.sala.x0 + this.sala.x1) / 2) / D;
      if (o.area === "baby" || o.area === "kids") {
        // os pequenos: perto da entrada e uns dos outros, fora do caminho
        s -= Math.abs(dPorta - (o.area === "baby" ? 0.3 : 0.4)) * 1.5;
        const irmao = pertoDe((x) => x.area === "baby" || x.area === "kids");
        if (irmao !== null) s -= irmao * 1.1;
      } else s += dPorta * 1.5;
      s += lateral * jeito.lado * 1.1;
      // os bebês longe do pulo, da bola e do barulho (vale para quem chega primeiro e para quem chega depois)
      const L = RELACOES.baby, meu = corpoDe({ ...o, ...c }), longe = o.area === "baby" ? (x) => L.longe.has(x.area) : L.longe.has(o.area) ? (x) => x.area === "baby" : null; if (longe) for (const p of this.postos) if (longe(p.o)) s -= Math.max(0, 1 - vaoEntre(meu, p.corpo) / L.desde) * L.peso;
    } else if (junto) {
      const { R, alvos } = junto, meu = corpoDe({ ...o, x: c.x, z: c.z, r: c.r }), m = cumpre(R, meu, c.r, alvos, !R.encosta || this.costas(o, c));
      s += m.bom * R.peso + this.toque(q) * 0.3 - dPorta * 0.2; if (R.junto === "porta" && this.eixo && sobrepoe(meu, this.eixo, 0.05)) s -= 0.35;
    } else if (o.tipo === "apoio" && (APOIO[o.apoio] || {}).perto === "porta") {
      s += 1 - dPorta * 3 + this.toque(q) * 0.3 + olha * 0.3;
    } else if (o.tipo === "apoio") {
      const b = pertoDe((x) => x.area === "baby" || x.area === "kids");
      s += (b === null ? -dPorta : -b * 2) + this.toque(q) * 0.4;
    } else {
      s += this.toque(q) * 0.5 + (c.lado ? 0.4 + (c.lado.tipo === "vidro" ? -0.3 : 0) : 0);
      const igual = this.postos.some((p) => p.o.ref === o.ref && Math.abs(((p.o.r - c.r) % 360)) < 1 && Math.hypot(p.o.x - c.x, p.o.z - c.z) < o.w + 0.35);
      if (igual) s += 0.8;
      const outra = pertoDe((x) => x.tipo === "item");
      if (outra !== null) s -= outra * 0.7;
      const baby = pertoDe((x) => x.area === "baby");
      if (baby !== null) s += Math.min(baby, 0.4) * 0.5;
      s += dPorta * 0.2; if (!c.lado && this.costas(o, c)) s += 0.3; // no meio da sala, de costas para outra
    }
    return s + rnd() * (o.tipo === "area" && jeito.solto ? jeito.solto : 0.12);
  }
  /** Põe `o` no melhor lugar com passagem; devolve { ok } ou { motivo }. */
  por(o, jeito, rnd, serve = null, alvo = null) {
    const item = o.tipo === "item" ? itemDe(o.ref, this.catalogo) : null;
    const area = o.tipo === "area" ? this.catalogo.areas[o.area] : null;
    if (area && this.sala.pe < peDe(area, o)) return { motivo: `pede pé-direito de ${metros(peDe(area, o))} m; a sala tem ${metros(this.sala.pe)} m`, codigo: "altura" };
    if (item && o.h + REGRAS.folgaTeto > this.sala.pe) return { motivo: `tem ${metros(o.h)} m de altura; o pé-direito é ${metros(this.sala.pe)} m`, codigo: "altura" };
    const parede = item ? item.parede : area ? area.parede : (APOIO[o.apoio] || {}).parede;
    let achou = false;
    // as de parede vão para a parede; as que ficam junto de alguém (acessos.RELACOES) escolhem entre a parede e o lado dele
    const junto = parede && o.tipo === "apoio" && RELACOES[o.apoio], puxa = this.quemPuxa(o, alvo);
    for (const modo of parede ? (area ? [true] : [true, false]) : [false]) {
      const todos = junto && modo ? this.lugares(o, true).concat(this.lugares(o, false).filter((c) => this.costas(o, c))) : this.lugares(o, modo), lugares = serve ? todos.filter(serve) : todos;
      achou = achou || lugares.length > 0;
      lugares.forEach((c) => { c.nota = this.nota(o, c, jeito, rnd, alvo, puxa); });
      lugares.sort((a, b) => b.nota - a.nota);
      const c0 = lugares.length && lugares[0].faixas.length; // com entrada, o lugar mais bonito pode deixar a porta sem caminho: tenta mais
      for (const c of lugares.slice(0, o.tipo !== "item" && c0 ? (this.sala.area > 500 ? 18 : 40) : this.sala.area > 500 ? 6 : modo ? 14 : 10)) {
        const partes = partesDe({ ...o, x: c.x, z: c.z, r: c.r }, this.catalogo, this.sala.pe);
        const miolo = o.tipo === "conjunto" ? mioloDe({ ...o, x: c.x, z: c.z, r: c.r }, this.catalogo, this.sala.pe) : null;
        if (!this.acessivel(c.zona, null, partes, miolo, c.faixas, [], soCorpo(o) && o.tipo === "apoio" ? { o: { ...o, x: c.x, z: c.z, r: c.r }, corpo: retangulo(c.x, c.z, c.r, -o.w / 2, -o.d / 2, o.w / 2, o.d / 2) } : null)) continue;
        Object.assign(o, { x: arred(c.x), z: arred(c.z), r: c.r, y: o.y || 0 });
        this.postos.push({ o, corpo: corpoDe(o), zona: c.zona, acessos: c.faixas, alvo, ...(partes ? { partes } : {}), ...(miolo ? { miolo } : {}) });
        return { ok: true };
      }
    }
    return achou ? { motivo: "não sobrou passagem de 1,20 m até ele", codigo: "passagem" }
      : { motivo: `não há ${metros(o.w)} × ${metros(o.d)} m livres com a faixa de uso`, codigo: "lugar" };
  }
  /** A área sob medida cresce no que sobrou, sem fechar passagem. O guarda-sapatos dela fica onde está ou vai junto com a entrada. */
  crescer(posto, maxW, maxD, maxArea) {
    const deles = this.postos.filter((q) => q.alvo === posto.o), meus = [posto, ...deles];
    /** Com a área na medida `n`, onde fica cada um dos dela: no lugar em que estava ou acompanhando a entrada. null: não dá. */
    const levar = (b, n) => {
      const saida = [], area = corpoDe({ ...posto.o, ...n }), [f0, f1] = [b.faixas, n.faixas].map((l) => l.filter((f) => f.tipo === "entrada")); for (const [i, q] of deles.entries()) {
        const de = b.levados[i], c0 = corpoDe({ ...q.o, ...de }), k = f0.map((f, j) => [vaoEntre(c0, f.q), j]).sort((p, v) => p[0] - v[0])[0][1], a = f0[k], d = f1[Math.min(k, f1.length - 1)]; let bom = null;
        for (const [x, z] of [[de.x, de.z], [de.x + d.x - a.x, de.z + d.z - a.z], [de.x + (n.x - b.x) + (d.x - a.x - n.x + b.x), de.z]]) {
          const o = { ...q.o, x: arred(x), z: arred(z), r: de.r }, corpo = corpoDe(o), zona = zonaDe(o, this.catalogo);
          if (sobrepoe(zona, encostaEm(o, posto.o) ? area : n.zona) || n.faixas.some((f) => sobrepoe(corpo, f.q)) || saida.some((l) => sobrepoe(zona, l.zona)) || vaoEntre(corpo, d.q) > Math.max(RELACOES.sapateira.ate, vaoEntre(c0, a.q)) || !this.livre(zona, meus, o.h, { o, corpo })) continue;
          bom = { o, x: o.x, z: o.z, r: o.r, corpo, zona }; break;
        }
        if (!bom) return null; saida.push(bom);
      }
      return saida;
    };
    const o = posto.o, u = usoDe(o, this.catalogo), p = this.sala.area > 500 ? REGRAS.passo * 2 : REGRAS.passo;
    const ativos = new Set([[1, 0], [-1, 0], [0, 1], [0, -1]]);
    const mudar = (b, [lx, lz]) => {
      const w = b.w + (lx ? p : 0), d = b.d + (lz ? p : 0);
      if (Math.max(w, d) > Math.max(maxW, maxD) + EPS || Math.min(w, d) > Math.min(maxW, maxD) + EPS || w * d > maxArea) return null;
      const c = Math.cos(b.r * RAD), s = Math.sin(b.r * RAD);
      const n = { r: b.r, w, d, x: arred(b.x + (lx * c + lz * s) * p / 2), z: arred(b.z + (-lx * s + lz * c) * p / 2) };
      n.zona = retangulo(n.x, n.z, n.r, -w / 2 - u.lados, -d / 2 - u.tras, w / 2 + u.lados, d / 2 + u.frente);
      n.faixas = acessosLocais({ ...o, w: arred(w), d: arred(d) }, this.sala.pe).map((a) => naSala(a, n)); // a entrada anda quando a área cresce
      if (!this.livre(n.zona, meus, 9, { o, corpo: corpoDe({ ...o, ...n }) }) || !this.abertas(n.faixas, meus)) return null; n.levados = levar(b, n); return n.levados && n;
    };
    let b = { x: o.x, z: o.z, r: o.r, w: o.w, d: o.d, zona: posto.zona, faixas: posto.acessos, levados: deles.map((q) => ({ o: { ...q.o }, x: q.o.x, z: q.o.z, r: q.o.r, corpo: q.corpo, zona: q.zona })) };
    for (let volta = 0; volta < 200 && ativos.size; volta++) {
      let rodada = b;
      const mexidos = [];
      for (const lado of [...ativos]) { const n = mudar(rodada, lado); if (n) { rodada = n; mexidos.push(lado); } else ativos.delete(lado); }
      if (!mexidos.length) break;
      if (this.acessivel(rodada.zona, meus, null, null, rodada.faixas, rodada.levados, posto)) { b = rodada; continue; }
      for (const lado of mexidos) { const n = mudar(b, lado); if (n && this.acessivel(n.zona, meus, null, null, n.faixas, n.levados, posto)) b = n; else ativos.delete(lado); }
    }
    posto.zona = b.zona; posto.acessos = b.faixas;
    this._chave = null;
    Object.assign(o, { x: arred(b.x), z: arred(b.z), w: arred(b.w), d: arred(b.d) }); posto.corpo = corpoDe(o);
    deles.forEach((q, i) => { const l = b.levados[i]; Object.assign(q.o, { x: l.x, z: l.z, r: l.r }); q.corpo = l.corpo; q.zona = l.zona; });
  }
  tirar(l) { this.postos = this.postos.filter((p) => !l.includes(p)); this._chave = null; }
  /** Guarda como está; a função devolvida volta a planta a este ponto. */
  foto() {
    const l = this.postos.map((p) => [p, { ...p }, { x: p.o.x, z: p.o.z, r: p.o.r, w: p.o.w, d: p.o.d }]);
    return () => { this.postos = l.map(([p, era, o]) => { Object.assign(p, era); Object.assign(p.o, o); return p; }); this._chave = null; };
  }
  /** Põe um guarda-sapatos junto da entrada de cada área de tirar o tênis que ainda não tem um perto. `primeiro`: esse entra nem que seja longe. */
  sapateiras(jeito, rnd, maximo = 3) {
    const novas = []; let sem = semSapateira(this.postos).sort((a, b) => (b.o.area === "baby") - (a.o.area === "baby") || b.o.w * b.o.d - a.o.w * a.o.d);
    while (sem.length && novas.length < maximo) {
      const a = sem.shift(), o = novoApoio("sapateira"), ent = a.acessos.filter((f) => f.tipo === "entrada"), r = this.por(o, jeito, rnd, (c) => { const q = corpoDe({ ...o, x: c.x, z: c.z, r: c.r }); return ent.some((f) => vaoEntre(q, f.q) <= RELACOES.sapateira.ate * 1.6) && temCostas(q, c.r, this.sala, this.postos); }, a.o);
      if (r.ok) { novas.push(o); const servidas = new Set(semSapateira(this.postos)); sem = sem.filter((p) => servidas.has(p)); }
    }
    return novas;
  }
  /** Depois que as áreas cresceram, a entrada mudou de lugar: o apoio que fica junto dela procura o melhor lugar de novo. */
  achegar(jeito, rnd) {
    for (const p of this.postos.filter((q) => !q.fixo && q.o.tipo === "apoio" && ["entrada", "baby"].includes((RELACOES[q.o.apoio] || {}).junto))) {
      const de = { x: p.o.x, z: p.o.z, r: p.o.r }, i = this.postos.indexOf(p), n = (x) => this.nota(x.o, { ...x.o, zona: x.zona, faixas: [] }, jeito, () => 0, p.alvo); this.postos.splice(i, 1); this._chave = null; const era = n(p), r = this.por(p.o, jeito, rnd, null, p.alvo);
      if (r.ok) { const novo = this.postos.pop(); if (n(novo) > era + 0.15) { this.postos.push(novo); this._chave = null; continue; } }
      Object.assign(p.o, de); this.postos.splice(i, 0, p); this._chave = null;
    }
  }
}

/* ---------------------------------------------------------------- projetar sozinho */
let contador = 0;
export const novoId = () => "o" + Date.now().toString(36) + (contador++).toString(36) + Math.floor(Math.random() * 1296).toString(36);

export function novoItem(ref, catalogo, extra) {
  const i = itemDe(ref, catalogo);
  if (!i) return null;
  const [h, w, d] = i.medidas.map(Number);
  return { id: novoId(), tipo: "item", ref: String(i.id), x: 0, y: 0, z: 0, r: 0, w: w || 1, d: d || 1, h: h || 1.8, ...extra };
}
/** As máquinas para escolher: cada uma solta. O item que junta outras (o Quarteto Kids) só existe para os projetos que já o têm. */
export const maquinasSoltas = (catalogo) => (catalogo.itens || []).filter((i) => !i.conjunto);
/** O item que junta máquinas, desfeito nelas, cada uma no lugar em que já estava: [objetos], ou [] quando não é um. */
export function separarMaquinas(o, catalogo) {
  const l = ((itemDe(o.ref, catalogo) || {}).conjunto || []).map((id) => novoItem(id, catalogo)); if (!l.length || l.some((q) => !q)) return [];
  const passo = (o.w - l.reduce((s, q) => s + q.w, 0)) / Math.max(1, l.length - 1), g = ((o.r || 0) * Math.PI) / 180; let x = -o.w / 2;
  return l.map((q) => { const meio = x + q.w / 2; x += q.w + passo; return { ...q, x: arred(o.x + Math.cos(g) * meio), z: arred(o.z - Math.sin(g) * meio), r: o.r || 0, ...(o.y ? { y: o.y } : {}), ...(o.livre ? { livre: true } : {}) }; });
}
export function novoApoio(apoio, extra) {
  const a = APOIO[apoio];
  return a ? { id: novoId(), tipo: "apoio", apoio, x: 0, y: 0, z: 0, r: 0, w: a.w, d: a.d, h: a.h, ...(a.y ? { y: a.y } : {}), ...extra } : null;
}
/** Um objeto de receita (receitas.js): da biblioteca (`receita`: o id) ou criado na conversa (`receita`: "c12"). */
export const novoCriado = (receita, r, extra) => ({ id: novoId(), tipo: "criado", receita: String(receita), nome: r.nome, x: 0, y: 0, z: 0, r: 0, w: arred(r.w), d: arred(r.d), h: arred(r.h), frente: r.frente ?? 1, ...extra });
export function novaArea(area, w, d, extra) {
  return { id: novoId(), tipo: "area", area, x: 0, y: 0, z: 0, r: 0, w: arred(w), d: arred(d), h: 0, semente: 1, ...extra };
}

/** O que foi pedido a cada parque desta conta, para pensar nele de novo (altoNaParede). */
const pedidoDo = new WeakMap();
/** O parque de trampolins já montado para a medida: `quer` = { itens (o pedido: tem que entrar), gosta (o jeito do formato), evita, licoes, estilo: "malha", base, rede: false para as beiras encostadas em parede }. */
export function novoParque(w, d, pe, semente, quer = {}, extra) {
  const nx = modulosEm(w, "parque"), nz = modulosEm(d, "parque");
  const o = novaArea("parque", w, d, { semente, nx, nz, alto: arred(Math.min(2.6, pe - 0.05)), base: quer.base ?? (quer.rede === false ? "" : "rede"), ...(quer.estilo ? { estilo: quer.estilo } : {}), ...((quer.itens || []).length ? { pede: [...quer.itens] } : {}), blocos: comporArea("parque", nx, nz, pe, { ...quer, malha: quer.estilo === "malha" }, semente), ...extra }); pedidoDo.set(o, quer); return o;
}
/** O mundo de bolinhas já composto para a medida: `quer` = { itens, feitios, mar: "" | "areia" | "macio" }. */
export function novoMundo(w, d, pe, semente, quer = {}, extra) {
  const nx = modulosEm(w, "mundo"), nz = modulosEm(d, "mundo");
  return novaArea("mundo", vaoDe(nx, "mundo"), vaoDe(nz, "mundo"), { semente, nx, nz, alto: arred(Math.min(4.2, pe - 0.05)), ...(quer.mar ? { base: quer.mar } : {}), blocos: comporArea("mundo", nx, nz, Math.min(4.2, pe - 0.05), quer, semente), ...extra });
}
/** O brinquedão de blocos já montado para a medida: `quer` = { itens, lojas, alto }. */
export function novosBlocos(w, d, pe, semente, quer = {}, extra) {
  const nx = modulosEm(w), nz = modulosEm(d), maquinas = (quer.itens || []).includes("maquinas"), alto = quer.alto || (pe >= 3.95 && nz >= 2 && nx <= 7 && !maquinas && !(quer.itens || []).length && semente % 3 === 0 ? 4 : pe >= 3.6 && maquinas ? 3.5 : pe >= 3.3 ? 3.2 : Math.min(2.6, pe - 0.1));
  return novaArea("blocos", w, d, { semente, nx, nz, alto: arred(Math.min(alto, pe - 0.05)), blocos: comporBlocos(nx, nz, alto, { ...quer, maquinas }, semente), ...extra });
}

/** O tamanho da área para `alvo` m²: perto da proporção ideal dela, dentro do mínimo e do máximo. */
function tamanhoDaArea(a, alvo, sala) {
  const max = a.max_principal || a.max, prop = Math.max(...a.ideal) / Math.min(...a.ideal);
  let menor = limitar(Math.sqrt(alvo / prop), Math.min(...a.min), Math.min(...max));
  const maior = limitar(alvo / menor, Math.max(...a.min), Math.max(...max));
  menor = limitar(alvo / maior, Math.min(...a.min), Math.min(...max));
  const W = sala.x1 - sala.x0, D = sala.z1 - sala.z0, s2 = 2 * (a.seguranca || 0);
  return [Math.max(Math.max(...a.min), Math.min(maior, Math.max(W, D) - s2)), Math.max(Math.min(...a.min), Math.min(menor, Math.min(W, D) - s2))]
    .map((v, i) => Math.max(i ? Math.min(...a.min) : Math.max(...a.min), Math.round(v * 4) / 4));
}

/**
 * O parque é o salão: as medidas que ele pode ter nesta sala, da maior para a menor, em módulos inteiros ou de parede a parede.
 * Quem monta tenta a primeira e só diminui se a passagem fechar. [[largura, fundo]], com a frente sempre no lado comprido.
 */
function tamanhosDoParque(a, alvo, sala, f) {
  const V = medidasDe("parque"), max = Math.max(...a.max), min = Math.min(...a.min), inteiro = (v) => Math.abs(v / V.modulo - Math.round(v / V.modulo)) < 0.01;
  // módulo inteiro primeiro; e as medidas que encostam nas duas paredes ou param na faixa da entrada, que aproveitam a sala quebrada
  const lados = (L) => { const l = [min]; for (let n = 1; n * V.modulo <= Math.min(L, max) + EPS; n++) if (n * V.modulo >= min - EPS) l.push(n * V.modulo); for (const tira of [0.04, 1.25, 1.85, 3.1]) { const v = Math.floor((L - tira) * 20) / 20; if (v > min && v <= max && !l.some((x) => Math.abs(x - v) < 0.3)) l.push(v); } return l; };
  const W = Math.max(sala.x1 - sala.x0, sala.z1 - sala.z0), D = Math.min(sala.x1 - sala.x0, sala.z1 - sala.z0), teto = Math.max(min * min, alvo * 1.25 * (0.5 + 0.5 * f)), nota = ([w, d]) => w * d * (1 - 0.1 * Math.max(0, Math.max(w / d, d / w) - 1.8)) * (inteiro(w) && inteiro(d) ? 1.08 : 1) * (w >= d ? 1.03 : 1);
  // [largura, fundo] ao longo da sala e atravessado: numa sala rasa a frente do parque olha para o lado
  const l = lados(W).flatMap((x) => lados(D).flatMap((z) => (Math.max(W - x, D - z) < 1.2 ? [] : [[x, z], [z, x]]))).filter(([w, d]) => w * d <= teto + EPS).sort((p, q) => nota(q) - nota(p)), saida = [];
  for (const [w, d] of l) if (!saida.some((x) => Math.abs(x[0] - w) + Math.abs(x[1] - d) < 0.9)) { saida.push([w, d]); if (saida.length > 9) break; }
  return saida.length ? saida : [[min, min]];
}
const CABIDAS = new Map();
/**
 * As maiores medidas em que um parque cabe mesmo nesta planta, com o que já está posto (a recepção, o que veio travado) e a
 * passagem livre, de no máximo `teto` m²: experimenta a sala toda, de 45 em 45 cm, e guarda a resposta. [[largura, fundo]].
 */
function medidasQueCabem(planta, a, teto) {
  const s = planta.sala, chave = JSON.stringify([s.contorno, s.pe, s.lados.map((l) => l.tipo), s.portas.map((p) => [p.de, p.ate]), s.obstaculos.map((o) => o.q), planta.postos.map((p) => [p.zona.x0, p.zona.x1, p.zona.z0, p.zona.z1]), Math.round(teto / 4)]); if (CABIDAS.has(chave)) return CABIDAS.get(chave);
  const V = medidasDe("parque"), max = Math.max(...a.max), min = Math.min(...a.min), W = Math.max(s.x1 - s.x0, s.z1 - s.z0), D = Math.min(s.x1 - s.x0, s.z1 - s.z0), lados = (L) => { const l = []; for (let v = min; v <= Math.min(max, L - 0.04) + EPS; v += 0.45) l.push(arred(v)); const cheio = Math.floor((L - 0.04) * 20) / 20; if (cheio > min && cheio <= max) l.push(cheio); for (let n = Math.ceil(min / V.modulo); n * V.modulo <= Math.min(L, max) + EPS; n++) l.push(n * V.modulo); return [...new Set(l)]; };
  const inteiro = (v) => Math.abs(v / V.modulo - Math.round(v / V.modulo)) < 0.01, nota = ([w, d]) => w * d * (1 - 0.08 * Math.max(0, Math.max(w / d, d / w) - 1.8)) * (inteiro(w) && inteiro(d) ? 1.05 : 1) * (w >= d ? 1.02 : 1);
  const l = lados(W).flatMap((x) => lados(D).flatMap((z) => (Math.max(W - x, D - z) < 1.2 ? [] : [[x, z], [z, x]]))).filter(([w, d]) => w * d <= teto + EPS && w * d >= teto * 0.42).sort((p, q) => nota(q) - nota(p)), saida = []; let vezes = 0;
  for (const [w, d] of l) { if (saida.length > 4 || ++vezes > 260) break; if (saida.some((x) => Math.abs(x[0] - w) + Math.abs(x[1] - d) < 0.9)) continue; const o = novoParque(w, d, s.pe, 1); if (planta.por(o, JEITOS[0], sorteio(7)).ok) { planta.tirar(planta.postos.filter((p) => p.o === o)); saida.push([w, d]); } }
  if (CABIDAS.size > 60) CABIDAS.delete(CABIDAS.keys().next().value); CABIDAS.set(chave, saida); return saida;
}
/**
 * O parque que cabe nesta sala, com a recepção (`apoio`) já na porta e a passagem livre: { w, d, nx, nz }, ou null. É a grade em
 * que a inteligência artificial desenha: tem de ser o tamanho que o gerador vai mesmo conseguir pôr.
 */
export function parqueQueCabe(espaco, catalogo, { fixos = [], apoio = [], parte = 0.66 } = {}) {
  const a = (catalogo.areas || {}).parque; if (!a) return null; const planta = new Planta(espaco, catalogo, fixos), sala = planta.sala, r = novoApoio("recepcao"), naPorta = sala.area >= 46 && apoio.includes("recepcao") && !fixos.some((o) => o.apoio === "recepcao") && planta.por(r, JEITOS[0], sorteio(7)).ok;
  const [certa] = medidasQueCabem(naPorta ? new Planta(espaco, catalogo, [...fixos, r]) : planta, a, sala.area * parte * 1.25); if (certa) return { w: certa[0], d: certa[1], nx: modulosEm(certa[0], "parque"), nz: modulosEm(certa[1], "parque") };
  const vistos = new Set(), l = []; for (const f of [1, 0.75, 0.5, 0.25]) for (const [w, d] of tamanhosDoParque(a, sala.area * parte, sala, f)) { const k = w + "|" + d; if (!vistos.has(k)) { vistos.add(k); l.push([w, d]); } }
  l.sort((p, q) => q[0] * q[1] - p[0] * p[1]); for (const [w, d] of l) { const p = new Planta(espaco, catalogo, naPorta ? [...fixos, r] : fixos); if (p.por(novoParque(w, d, sala.pe, 1, { esforco: 0 }), JEITOS[0], sorteio(7)).ok) return { w, d, nx: modulosEm(w, "parque"), nz: modulosEm(d, "parque") }; } return null;
}

/** As máquinas do sortimento (só as do site; com `so`, só as escolhidas; o conjunto de máquinas só entra pedido, porque as dele já estão na lista): um modelo de cada tipo antes de repetir, as com objeto 3D na frente. */
function sortimento(catalogo, sala, rnd, so, gosto = {}, clima = []) {
  const grupos = new Map();
  for (const i of catalogo.itens || []) {
    if (i.tipo === "grande" || i.conjunto || Number(i.medidas[0]) + REGRAS.folgaTeto > sala.pe || (so && !so.has(String(i.id)))) continue;
    if (!grupos.has(i.desenho)) grupos.set(i.desenho, []);
    grupos.get(i.desenho).push(i);
  }
  const listas = [...grupos.values()].map((l) => l.map((i) => ({ i, n: (i.modelo ? 0.5 : 0) + (gosto[String(i.id)] || 0) * 1.5 + rnd() })).sort((a, b) => b.n - a.n)).sort((a, b) => b[0].n - a[0].n).map((l) => l.map((x) => x.i));
  const fila = [];
  // o clima do conceito (corrida, disputa, clássico...) entra na frente e em dobro; as outras famílias acompanham
  const doClima = (l) => clima.includes(l[0].desenho); listas.sort((a, b) => doClima(b) - doClima(a));
  const vai = listas.map(() => 0); while (listas.some((l, i) => vai[i] < l.length)) listas.forEach((l, i) => { for (let k = 0; k < (doClima(l) ? 2 : 1); k++) if (vai[i] < l.length) fila.push(l[vai[i]++]); });
  return fila;
}

const JEITOS = [{ nome: "Equilibrado", lado: 0 }, { nome: "Brinquedos à esquerda", lado: -1 }, { nome: "Brinquedos à direita", lado: 1 }];

/**
 * Monta uma planta. `programa`: { pesos: { area: peso, eletronicos: peso }, itens: [{ id, qtd }], apoio: [], opcoes: { area: { porte, sem } } }.
 * `fixos`: os objetos travados (ficam onde estão). Volta { objetos, fora: [{ nome, motivo }] }.
 */
function montar(espaco, programa, catalogo, fixos, jeito, semente, f) {
  const rnd = sorteio(semente);
  const planta = new Planta(espaco, catalogo, fixos);
  const sala = planta.sala;
  const pesos = Object.entries(programa.pesos || {}).filter(([k, v]) => v > 0 && (k === "eletronicos" || (catalogo.areas || {})[k]));
  const somaPesos = pesos.reduce((s, [, v]) => s + v, 0) || 1;
  const utilTodo = sala.area * 0.66 - planta.postos.reduce((s, p) => s + 4 * p.zona.hw * p.zona.hd, 0);
  // o que veio da coleção entra inteiro, na medida dele, e ocupa a parte dele do espaço
  const conjuntos = (programa.conjuntos || []).slice(0, 24).map((c) => ({ ...c, id: novoId() })), jaVem = (k) => conjuntos.some((c) => c.conteudo.objetos.some((o) => o.tipo === "area" && o.area === k && (o.blocos || []).length !== 1)), util = Math.max(sala.area * 0.05, utilTodo - conjuntos.reduce((s, c) => s + c.w * c.d * 1.2, 0));
  const fora = [], novos = [];
  const recusar = (o, r, exigido) => fora.push({ nome: nomeDe(o, catalogo), motivo: r.motivo, codigo: r.codigo, exigido });
  // num salão grande, a área que já está no máximo se repete (até 3) em vez de sobrar chão
  const vezes = pesos.filter(([k]) => k !== "eletronicos" && !jaVem(k) && !fixos.some((o) => o.tipo === "area" && o.area === k)).flatMap(([k, v]) => {
    const a = catalogo.areas[k], alvo = Math.max(0, util) * (v / Math.max(somaPesos, 60)), max = a.max_principal || a.max;
    const n = limitar(Math.round(alvo / (max[0] * max[1] * 1.3)), 1, k === "baby" ? 1 : 3);
    return Array.from({ length: n }, () => [k, alvo / n]);
  });
  const areas = vezes.map(([k, alvo]) => {
    const a = catalogo.areas[k];
    const [w, d] = tamanhoDaArea(a, alvo, sala);
    const [wm, dm] = [Math.max(...a.min), Math.min(...a.min)];
    const q = (v2, minimo) => Math.max(minimo, Math.round(v2 * 4) / 4); // de 25 em 25 cm, nunca abaixo do mínimo
    const op = (programa.opcoes || {})[k] || {};
    if (k === "blocos") { const miudo = sala.area < 46 && f < 0.5, L = Math.max(miudo ? (f ? 4.2 : 3.2) : 4.4, q(wm + (w - wm) * f, wm)), P = Math.max(miudo && !f ? 1.1 : 2.2, q(dm + (d - dm) * f, dm)); return { a, alvo, o: novosBlocos(vaoDe(modulosEm(L)), vaoDe(modulosEm(P)), sala.pe, 1 + Math.floor(rnd() * 9999), { itens: op.itens, lojas: op.lojas, evita: op.evita }, op.texto ? { texto: op.texto } : {}) }; }
    if (k === "mundo") return { a, alvo, o: novoMundo(q(wm + (w - wm) * f, wm), q(dm + (d - dm) * f, dm), sala.pe, 1 + Math.floor(rnd() * 9999), { itens: op.itens, feitios: op.feitios, mar: op.mar, evita: op.evita }) };
    if (k === "parque") { const daMesa = (op.plantas || []).filter((p) => p.w && p.d && (f > 0 || p.w * p.d <= alvo * 1.4)).map((p) => [p.w, p.d]), [t, ...outros] = [...daMesa, ...tamanhosDoParque(a, alvo, sala, f)], s = 1 + Math.floor(rnd() * 9999), faz = ([lw, ld], volta = 0) => novoParque(lw, ld, sala.pe, s + volta * 17, op); return { a, alvo, o: faz(t), menores: outros.map((x) => () => faz(x)), cabidas: () => (daMesa.length ? [] : medidasQueCabem(planta, a, Math.max(27, alvo * 1.25 * (0.5 + 0.5 * f))).slice(0, 3).flatMap((x) => [0, 1, 2].map((volta) => () => faz(x, volta)))) }; }
    return { a, alvo, o: novaArea(k, q(wm + (w - wm) * f, wm), q(dm + (d - dm) * f, dm), { semente: 1 + Math.floor(rnd() * 9999), ...(op.porte ? { porte: op.porte } : {}), ...(op.sem && op.sem.length ? { sem: op.sem } : {}), ...(op.lojas && op.lojas.length ? { lojas: op.lojas } : {}), ...(op.texto ? { texto: op.texto } : {}), ...(op.esporte ? { esporte: op.esporte } : {}) }) };
  }).concat(conjuntos.map((o) => ({ a: null, alvo: 0, o }))).sort((x, y) => y.o.w * y.o.d - x.o.w * x.o.d);
  // a recepção antes de tudo (é a única que tem de ficar na porta), depois as áreas, o que foi pedido, o sortimento e o resto do apoio
  const apoio = (programa.apoio || []).filter((k) => APOIO[k]);
  const porApoio = (lista) => lista.forEach((k) => { const o = novoApoio(k); const r = planta.por(o, jeito, rnd); if (r.ok) novos.push(o); else recusar(o, r, false); });
  const pequena = sala.area < 46; if (!pequena) porApoio(apoio.filter((k) => k === "recepcao"));
  for (const x of areas) { let r = { ok: false }; for (const faz of x.cabidas ? x.cabidas() : []) { const n = faz(), q = planta.por(n, jeito, rnd); if (q.ok) { r = q; x.o = n; break; } } if (!r.ok) r = planta.por(x.o, jeito, rnd); for (const menor of r.ok || r.codigo === "altura" ? [] : x.menores || []) { const n = menor(), q = planta.por(n, jeito, rnd); if (q.ok) { r = q; x.o = n; break; } } if (r.ok) novos.push(x.o); else recusar(x.o, r, !(x.o.area === "camakids" && novos.some((n) => n.area === "camakids"))); }
  if (pequena) porApoio(apoio.filter((k) => k === "recepcao"));
  // o guarda-sapatos logo depois das áreas, enquanto o lado da entrada ainda está vago
  const sapatos = apoio.includes("sapateira") ? planta.sapateiras(jeito, rnd, sala.area < 60 ? 1 : 3) : []; novos.push(...sapatos);
  porApoio((programa.faz || []).filter((k) => APOIO[k]).slice(0, sala.area < 50 ? 1 : sala.area < 90 ? 2 : 12));
  const pedidos = [];
  for (const { id, qtd } of programa.itens || []) for (let k = 0; k < limitar(Math.round(Number(qtd) || 0), 0, 30); k++) { const o = novoItem(id, catalogo); if (o) pedidos.push(o); }
  pedidos.sort((x, y) => y.w * y.d - x.w * x.d || (x.ref < y.ref ? -1 : 1));
  for (const o of pedidos) { const r = planta.por(o, jeito, rnd); if (r.ok) novos.push(o); else recusar(o, r, true); }
  let meta = 0, postas = 0;
  const pesoE = (programa.pesos || {}).eletronicos || 0;
  if (pesoE > 0) {
    meta = Math.max(4, util * (pesoE / Math.max(somaPesos, 60)));
    const jaTem = planta.postos.filter((p) => p.o.tipo === "item");
    postas = jaTem.reduce((s, p) => s + 4 * p.zona.hw * p.zona.hd, 0);
    // quem já veio dentro de um conjunto pedido (o Quarteto Kids) não vem de novo, avulso, sem ninguém pedir
    const noConjunto = new Set(jaTem.flatMap((p) => (itemDe(p.o.ref, catalogo) || {}).conjunto || []));
    const fila = sortimento(catalogo, sala, rnd, programa.so ? new Set(programa.so.map(String)) : null, programa.gosto, programa.clima).filter((i) => !noConjunto.has(String(i.id)));
    let falhas = 0;
    for (let volta = 0; volta < 3 + Math.floor(sala.area / 300) && postas < meta && falhas < 6; volta++) {
      for (const i of fila) {
        if (postas >= meta || falhas >= 6) break;
        const o = novoItem(i.id, catalogo);
        // sem parede livre, a máquina de encostar fica de costas para outra ou para um brinquedo; ilha solta, só em salão grande
        if (planta.por(o, jeito, rnd, i.parede && sala.area < 150 ? (c) => c.lado || planta.costas(o, c) : null).ok) { novos.push(o); const z = zonaDe(o, catalogo); postas += 4 * z.hw * z.hd; falhas = 0; } else falhas++;
      }
    }
  }
  porApoio(apoio.filter((k) => k !== "recepcao" && !APOIO[k].alto && !(k === "sapateira" && (sapatos.length || planta.postos.some((p) => p.o.apoio === k)))));
  const crescer = () => {
    for (const { a, o, alvo } of areas) {
      if (!a) continue;
      const posto = planta.postos.find((p) => p.o === o);
      const max = a.max_principal || a.max;
      if (posto && !posto.partes) planta.crescer(posto, max[0], max[1], Math.max(alvo * 1.5, a.min[0] * a.min[1] * 1.2));
    }
  };
  // os bancos e o guarda-volumes não seguram o brinquedo: saem, ele cresce e eles voltam. Se um não voltar, cresce com eles no lugar
  const leves = planta.postos.filter((p) => !p.fixo && ["banco", "sofa", "armario", "totem", "vaso"].includes(p.o.apoio)), volta = leves.length ? planta.foto() : null;
  if (leves.length) { planta.tirar(leves); crescer(); if (!leves.every((p) => planta.por(p.o, jeito, rnd).ok)) { volta(); crescer(); } } else crescer();
  planta.achegar(jeito, rnd);
  return { objetos: fixos.concat(novos.flatMap((o) => (o.tipo === "conjunto" ? desempacotar(o.conteudo, o) : [o]))), fora, cumpriu: meta ? Math.min(1, postas / meta) : 1, grande: sala.area > 500 };
}

/** O que no parque é alto e tem costas: a tela da cesta, o paredão, a escalada. */
const ALTAS_DO_PARQUE = { basquete: 3, paredao: 3, escalada: 2, voo: 1 };
/**
 * O parque virado de lado para a sala mostra a quem chega as costas do que é alto, se a cesta caiu na beira aberta. Espelhado, o
 * alto vai para a parede; se ainda sobra costas na frente, a planta é pensada de novo sem usar as beiras abertas. Só vale se a
 * sala não piora. Mexe em `objetos`; devolve quantos arrumou.
 */
export function altoNaParede(objetos, espaco, catalogo, fixos = []) {
  let n = 0; const sala = prepararSala(espaco), seus = new Set(fixos.map((o) => o.id)), graves = () => conferir({ espaco, objetos }, catalogo).problemas.reduce((t, p) => t + (p.nivel === "erro" ? 100 : 1), 0);
  for (const o of objetos) {
    if (o.area !== "parque" || !(o.blocos || []).length || seus.has(o.id)) continue; const nx = o.nx || Math.max(...o.blocos.map((b) => b.x + b.w)), nz = o.nz || Math.max(...o.blocos.map((b) => b.z + b.d)), c = Math.cos((o.r || 0) * RAD), s = Math.sin((o.r || 0) * RAD);
    const aberto = (v) => { const kx = { esq: -1, dir: 1, tras: 0 }[v] * (o.w / 2 + 0.7), kz = v === "tras" ? -(o.d / 2 + 0.7) : 0; return dentroDoContorno(o.x + c * kx + s * kz, o.z - s * kx + c * kz, sala.contorno); }, abertos = ["tras", "esq", "dir"].filter(aberto); if (!abertos.length || abertos.length > 2) continue;
    const costas = () => o.blocos.reduce((t, b) => t + (abertos.includes(b.vira) && ALTAS_DO_PARQUE[b.t] && (b.vira === "tras" ? b.z === 0 : b.vira === "esq" ? b.x === 0 : b.x + b.w === nx) ? ALTAS_DO_PARQUE[b.t] : 0), 0);
    let antes = -1, agora = costas(); const tenta = (novos) => { if (!novos) return; if (antes < 0) antes = graves(); const eram = o.blocos; o.blocos = novos; const q = costas(); if (q < agora && graves() <= antes) { agora = q; n++; } else o.blocos = eram; };
    if (agora) tenta(espelhar(o.blocos, nx)); const quer = pedidoDo.get(o); if (agora && quer && !(quer.plantas || []).length) tenta(comporArea("parque", nx, nz, sala.pe, { ...quer, malha: quer.estilo === "malha", abertos }, o.semente || 1));
  }
  return n;
}
export function melhorDe(espaco, programa, catalogo, fixos, jeito, semente) {
  let melhor = null; const w = programa.pesos || {}, doParque = (w.parque || 0) > 0 && (w.eletronicos || 0) < w.parque * 0.3; // no parque de trampolins quem manda é o parque: ele não encolhe para caber mais uma máquina
  // no tamanho cheio, uma segunda arrumação antes de encolher: com a porta de cada brinquedo livre, a primeira escolha às vezes tranca o resto
  // (quem compara dezenas de plantas, como pensar.js, pede `jeito.ligeiro`: a variedade dela já vem dos conceitos)
  for (const [f, solto] of jeito.ligeiro ? [[1, 0], [0.7, 0], [0.4, 0], [0, 0]] : [[1, 0], [1, 1], [0.85, 0], [0.7, 0], [0.4, 0], [0, 0]]) {
    const r = montar(espaco, programa, catalogo, fixos, solto ? { ...jeito, solto: 0.9 } : jeito, solto ? semente + 1009 : semente, f);
    const faltou = r.fora.filter((x) => x.exigido && x.codigo !== "altura").length;
    const custo = faltou * 100 + (1 - r.cumpriu) * (doParque ? 8 : 40) + (1 - f) * (doParque ? 30 : 12);
    if (!melhor || custo < melhor.custo) melhor = { ...r, custo };
    if (!faltou && (r.cumpriu >= 0.75 || r.grande || doParque)) break;
  }
  if (melhor) altoNaParede(melhor.objetos, espaco, catalogo, fixos); return melhor;
}

/** Três ideias para o mesmo espaço, da melhor nota para a pior: [{ nome, objetos, fora, nota, numeros, problemas }]. */
export function projetar(espaco, programa, catalogo, { fixos = [], semente = 1, ideias = 3, aoAndar = null } = {}) {
  if (contornoTorto(espaco.contorno)) return [];
  const saida = [], vistas = new Set(), sala = prepararSala(espaco);
  for (let i = 0; i < ideias; i++) {
    const jeito = JEITOS[i % JEITOS.length], { programa: prog, principal } = daIdeia(programa, i, catalogo, sala);
    // numa sala apertada, dois jeitos podem cair na mesma planta: tenta outra semente antes de repetir
    let r = null, marca = "";
    for (let t = 0; t < (espaco.contorno.length && saida.length ? 3 : 1); t++) {
      r = melhorDe(espaco, prog, catalogo, fixos.map((o) => ({ ...o })), jeito, semente * 31 + i * 7 + t * 101);
      marca = r.objetos.map((o) => `${o.area || o.ref || o.apoio}|${o.x}|${o.z}`).sort().join(";");
      if (!vistas.has(marca)) break;
    }
    if (vistas.has(marca)) continue;
    vistas.add(marca);
    if (aoAndar) aoAndar((i + 1) / ideias);
    const c = conferir({ espaco, objetos: r.objetos }, catalogo);
    const faltou = r.fora.filter((x) => x.exigido).length;
    saida.push({ nome: principal ? catalogo.areas[principal].nome : jeito.nome, jeito: jeito.nome, principal, tema: (programa.temas || [])[i % Math.max(1, (programa.temas || []).length)] || "", objetos: r.objetos, fora: r.fora, numeros: c.numeros, problemas: c.problemas, nota: Math.max(0, c.nota - faltou * 12) });
  }
  return saida.sort((a, b) => b.nota - a.nota);
}

/** Põe UMA coisa a mais no melhor lugar da planta que já existe (os outros não se mexem). */
export function encaixar(doc, objeto, catalogo, semente = 1) {
  return testador({ ...doc, objetos: doc.objetos.filter((o) => o.id !== objeto.id) }, catalogo)(objeto, { semente });
}
/** Uma pergunta atrás da outra sobre a mesma planta: `(objeto, { semente, serve, alvo }) => { objeto } | { motivo }`, sem pôr nada. `alvo`: o id da área a que o apoio serve. */
export function testador(doc, catalogo) {
  const planta = new Planta(doc.espaco, catalogo, doc.objetos), pe = doc.espaco.pe_direito || 4;
  return (objeto, { semente = 1, serve = null, alvo = "" } = {}) => {
    const o = { ...objeto };
    // o que tem medida própria (o modelo pronto, o elemento, a cópia) entra na medida dele ou não entra
    const inteiro = objeto.inteiro || (o.blocos || []).length === 1; delete o.inteiro; const tentativas = inteiro ? [1] : o.tipo === "area" ? [1, 0.85, 0.7, 0.5, 0.3, 0] : [1];
    const a = o.tipo === "area" ? catalogo.areas[o.area] : null; let r = null;
    for (const f of tentativas) {
      if (a && !inteiro) {
        const [wm, dm] = [Math.max(...a.min), Math.min(...a.min)], maior = Math.max(objeto.w, objeto.d), menor = Math.min(objeto.w, objeto.d);
        o.w = arred(Math.max(Math.min(wm, maior), wm + (maior - wm) * f));
        o.d = arred(Math.max(Math.min(dm, menor), dm + (menor - dm) * f));
        if (o.area === "mundo" && f < 1) { const n = novoMundo(o.w, o.d, pe, o.semente || 1, { mar: o.base }); Object.assign(o, { w: n.w, d: n.d, nx: n.nx, nz: n.nz, alto: n.alto, blocos: n.blocos }); }
        if (o.area === "parque" && f < 1) { const n = novoParque(vaoDe(Math.max(3, Math.floor(o.w / 2)), "parque"), vaoDe(Math.max(3, Math.floor(o.d / 2)), "parque"), pe, o.semente || 1, querDoParque(o)); Object.assign(o, { w: n.w, d: n.d, nx: n.nx, nz: n.nz, blocos: n.blocos }); }
        if (o.area === "blocos" && f < 1) { const n = novosBlocos(vaoDe(modulosEm(Math.max(o.w, 3.3))), vaoDe(modulosEm(Math.max(o.d, 1.1))), pe, o.semente || 1); Object.assign(o, { w: n.w, d: n.d, nx: n.nx, nz: n.nz, alto: n.alto, blocos: n.blocos }); }
      }
      r = planta.por(o, JEITOS[0], sorteio(semente), serve, alvo ? (planta.postos.find((p) => p.o.id === alvo) || {}).o || null : null);
      if (r.ok) { planta.postos.pop(); return { objeto: o }; }
      if (r.codigo === "altura") break;
    }
    return { motivo: r.motivo, codigo: r.codigo };
  };
}

/** O conjunto guardado posto em { x, z, r }: objetos novos, com o mesmo grupo se forem vários. */
export function desempacotar(g, { x = 0, z = 0, r = 0 } = {}) {
  const grupo = g.objetos.length > 1 ? novoId() : "", s = Math.sin(r * RAD), c = Math.cos(r * RAD), grupos = new Map();
  return g.objetos.map((o) => { const n = { ...JSON.parse(JSON.stringify(o)), id: novoId(), x: arred(x + o.x * c + o.z * s), z: arred(z - o.x * s + o.z * c), r: ((((o.r || 0) + r) % 360) + 360) % 360, y: o.y || 0 }; if (grupo) { n.grupo = grupo; n.nomeGrupo = g.nome; } else if (n.grupo) { if (!grupos.has(n.grupo)) grupos.set(n.grupo, novoId()); n.grupo = grupos.get(n.grupo); } return n; });
}

/* ---------------------------------------------------------------- a sala: formatos e ajustes */
export function salaRetangular(largura, comprimento, pe = 4, abertos = []) {
  const w = largura / 2, d = comprimento / 2;
  // fundo, direita, frente, esquerda
  const arestas = ["fundo", "direita", "frente", "esquerda"].map((k) => (abertos.includes(k) ? "aberto" : "parede"));
  const portas = abertos.length ? [] : [{ aresta: 2, t: arred(largura / 2), largura: Math.min(1.8, largura * 0.5), tipo: "entrada" }];
  return { contorno: [[-w, -d], [w, -d], [w, d], [-w, d]], arestas, portas, obstaculos: [], pe_direito: pe };
}
export function salaEmL(largura, comprimento, corteL, corteC, pe = 4) {
  const w = largura / 2, d = comprimento / 2;
  return {
    contorno: [[-w, -d], [w - corteL, -d], [w - corteL, -d + corteC], [w, -d + corteC], [w, d], [-w, d]],
    arestas: Array(6).fill("parede"), portas: [{ aresta: 4, t: arred(largura / 2), largura: 1.8, tipo: "entrada" }], obstaculos: [], pe_direito: pe,
  };
}
/** Traz o meio da caixa da sala para (0, 0), com tudo o que está nela. Devolve quanto andou. */
export function centrar(doc) {
  const xs = doc.espaco.contorno.map((p) => p[0]), zs = doc.espaco.contorno.map((p) => p[1]);
  const dx = (Math.min(...xs) + Math.max(...xs)) / 2, dz = (Math.min(...zs) + Math.max(...zs)) / 2;
  if (Math.abs(dx) < 1e-6 && Math.abs(dz) < 1e-6) return [0, 0];
  doc.espaco.contorno = doc.espaco.contorno.map(([x, z]) => [arred(x - dx), arred(z - dz)]);
  for (const o of doc.espaco.obstaculos.concat(doc.objetos, ((doc.ambiente || {}).piso || {}).adesivos || [])) { o.x = arred(o.x - dx); o.z = arred(o.z - dz); } // os adesivos do piso andam com a sala
  if (doc.espaco.fundo) { doc.espaco.fundo.x -= dx; doc.espaco.fundo.z -= dz; }
  return [dx, dz];
}
export function caixaDaSala(espaco) {
  const xs = espaco.contorno.map((p) => p[0]), zs = espaco.contorno.map((p) => p[1]);
  return { largura: arred(Math.max(...xs) - Math.min(...xs)), comprimento: arred(Math.max(...zs) - Math.min(...zs)) };
}

/* ---------------------------------------------------------------- a lista e o arquivo do AutoCAD */
/** O quantitativo: [{ grupo, nome, qtd, medida }]. */
export function lista(doc, catalogo) {
  const mapa = new Map();
  for (const o of doc.objetos) {
    const grupo = { area: "Áreas sob medida", apoio: o.tipo === "apoio" ? { fazdeconta: "Faz de conta", pequenos: "Faz de conta", decoracao: "Decoração" }[(APOIO[o.apoio] || {}).grupo] || "Apoio (sugestão)" : "", peca: "Peças soltas", criado: "Objetos novos (ilustrativos)" }[o.tipo] || ((itemDe(o.ref, catalogo) || {}).tipo === "grande" ? "Brinquedos grandes" : "Máquinas");
    const nome = o.tipo === "peca" ? (o.nome || o.rotulo || o.peca.tipo) : nomeDe(o, catalogo);
    const estimada = o.tipo === "item" ? estimativa(itemDe(o.ref, catalogo)) : "", medida = `${metros(o.w)} × ${metros(o.d)} m${o.h ? ` · ${metros(o.h)} m de altura` : ""}${estimada ? ` (${estimada} estimada)` : ""}`;
    const k = [grupo, nome, medida].join("|");
    if (!mapa.has(k)) mapa.set(k, { grupo, nome, medida, qtd: 0, novo: !!(o.tipo === "apoio" && (APOIO[o.apoio] || {}).novo) });
    mapa.get(k).qtd++;
  }
  const ordem = ["Áreas sob medida", "Brinquedos grandes", "Máquinas", "Objetos novos (ilustrativos)", "Faz de conta", "Peças soltas", "Decoração", "Apoio (sugestão)"];
  return [...mapa.values()].sort((a, b) => ordem.indexOf(a.grupo) - ordem.indexOf(b.grupo) || a.nome.localeCompare(b.nome, "pt-BR"));
}

/** A planta em DXF (R12, em metros, uma camada por assunto): abre no AutoCAD, no SketchUp e nos leitores de graça. */
export function dxf(doc, catalogo) {
  const sala = prepararSala(doc.espaco);
  const l = [];
  const par = (c, v) => l.push(String(c), String(v));
  const n = (v) => (Math.round(v * 10000) / 10000).toString();
  // o R12 não tem acento garantido: o texto vai sem
  const limpo = (s) => String(s).normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/×/g, "x").replace(/[^\x20-\x7e]/g, " ").trim();
  const linha = (camada, a, b) => { par(0, "LINE"); par(8, camada); par(10, n(a[0])); par(20, n(-a[1])); par(30, 0); par(11, n(b[0])); par(21, n(-b[1])); par(31, 0); };
  const poligono = (camada, pts) => pts.forEach((p, i) => linha(camada, p, pts[(i + 1) % pts.length]));
  const texto = (camada, x, z, alt, s) => { par(0, "TEXT"); par(8, camada); par(10, n(x)); par(20, n(-z)); par(30, 0); par(40, n(alt)); par(1, limpo(s)); };
  const CAMADAS = [["PAREDES", 7], ["VIDRO", 4], ["PORTAS", 3], ["PILARES", 8], ["AREAS", 5], ["MAQUINAS", 1], ["APOIO", 6], ["PECAS", 2], ["USO", 9], ["TEXTOS", 7], ["COTAS", 3]];
  par(0, "SECTION"); par(2, "HEADER"); par(9, "$ACADVER"); par(1, "AC1009"); par(9, "$INSUNITS"); par(70, 6); par(0, "ENDSEC");
  par(0, "SECTION"); par(2, "TABLES"); par(0, "TABLE"); par(2, "LAYER"); par(70, CAMADAS.length);
  for (const [nome, cor] of CAMADAS) { par(0, "LAYER"); par(2, nome); par(70, 0); par(62, cor); par(6, "CONTINUOUS"); }
  par(0, "ENDTAB"); par(0, "ENDSEC"); par(0, "SECTION"); par(2, "ENTITIES");
  for (const m of sala.muros) linha("PAREDES", m[0], m[1]);
  for (const s of sala.lados) {
    if (s.tipo === "vidro") linha("VIDRO", s.a, s.b);
    texto("COTAS", (s.a[0] + s.b[0]) / 2 - s.n[0] * 0.5, (s.a[1] + s.b[1]) / 2 - s.n[1] * 0.5, 0.25, `${metros(s.L)} m`);
  }
  for (const p of sala.portas) { linha("PORTAS", p.de, p.ate); texto("TEXTOS", p.meio[0], p.meio[1], 0.2, p.tipo === "saida" ? "SAIDA" : "ENTRADA"); }
  for (const { q } of sala.obstaculos) poligono("PILARES", cantos(q));
  for (const o of doc.objetos) {
    const camada = { area: "AREAS", item: "MAQUINAS", apoio: "APOIO", peca: "PECAS" }[o.tipo];
    const q = corpoDe(o);
    poligono(camada, cantos(q));
    if (o.tipo === "peca") continue;
    poligono("USO", cantos(zonaDe(o, catalogo)));
    texto("TEXTOS", q.cx - q.hw * 0.8, q.cz, o.tipo === "area" ? 0.3 : 0.12, `${nomeDe(o, catalogo)} ${metros(o.w)}x${metros(o.d)}`);
  }
  par(0, "ENDSEC"); par(0, "EOF");
  return l.join("\r\n") + "\r\n";
}
