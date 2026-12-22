/* ======================================================================
   O NOME, AS LIGAÇÕES E OS MECANISMOS de um mundo de bolinhas, prontos para
   a fábrica: as folhas (pranchas-mundo.js), o cálculo (execucao.js), a tela
   de produção e o passeio leem daqui.

   A vida de cada brinquedo vem de `vidaDe` (mundo.js): nome, o que faz, o
   que a criança faz e o mecanismo. O que gira, sopra, acende ou mexe na mão
   sai lido do texto do mecanismo, então um brinquedo novo já entra na folha
   de mecanismos no dia em que ganha a vida dele. Só cálculo.
   ====================================================================== */
import * as Mundo from "./mundo.js";

const a3 = (v) => Math.round(v * 1000) / 1000;
export const AVISO_MECANICO = "Motor, redutor e soprador a dimensionar por responsável técnico.";
const RUMO = { 0: "frente", 90: "dir", 180: "tras", 270: "esq" };
export const NOME_DO_LADO = { frente: "pela frente", tras: "por trás", dir: "pela direita", esq: "pela esquerda" };

/** A vida do brinquedo `i` da estrutura: { nome, faz, como, mecanismo, fabrica } (`fabrica`: o nome do bloco). */
export function vidaDoModulo(est, i) {
  const m = (est.modulos || [])[i]; if (!m) return null; const b = (est.blocos || [])[i], D = Mundo.BLOCOS_DO_MUNDO[m.tipo] || {}; let v = null;
  try { v = Mundo.vidaDe ? Mundo.vidaDe(b && b.t === m.tipo ? b : { t: m.tipo }) : null; } catch { v = null; }
  const faz = D.sub ? D.sub[0].toUpperCase() + D.sub.slice(1) + "." : ""; return v && v.nome ? { faz, como: "", mecanismo: "", ...v, fabrica: m.nome } : { nome: m.nome, faz, como: "", mecanismo: "", fabrica: m.nome };
}

/** O lugar de passagem entre dois brinquedos: o meio da beira em que eles se encostam, do lado de `a` para `b`. */
function encontro(a, b) {
  const x = [Math.max(a.x0, b.x0), Math.min(a.x1, b.x1)], z = [Math.max(a.z0, b.z0), Math.min(a.z1, b.z1)], lx = x[1] - x[0], lz = z[1] - z[0];
  return lx < lz ? { x: (x[0] + x[1]) / 2, z: (z[0] + z[1]) / 2, lado: (a.x0 + a.x1) / 2 < (b.x0 + b.x1) / 2 ? "dir" : "esq", vao: lz } : { x: (x[0] + x[1]) / 2, z: (z[0] + z[1]) / 2, lado: (a.z0 + a.z1) / 2 < (b.z0 + b.z1) / 2 ? "frente" : "tras", vao: lx };
}
/** As ligações lá em cima: [{ de, para, por, lado, cota, bocas: [{ em, x, z, lado }] }]; `bocas` são as passagens de verdade (duas quando há ponte). */
export function ligacoesDe(est) {
  const l = est.ligacoes || (Mundo.ligacoesDoMundo && est.blocos ? Mundo.ligacoesDoMundo(est.blocos) : []), M = est.modulos || [];
  return l.filter((q) => M[q.de] && M[q.para]).map((q) => {
    const a = M[q.de], b = M[q.para], p = Number.isInteger(q.por) && q.por !== q.de && q.por !== q.para ? M[q.por] : null, cota = q.cota ?? Math.max(...(a.lv || [0]), ...(b.lv || [0])), e = p ? [[encontro(a, p), q.de], [encontro(b, p), q.para]] : [[encontro(a, b), q.de], [encontro(b, a), q.para]];
    // a casa da passagem, quando o desenho diz qual é, acerta o ponto na beira
    const naCasa = (o, i, casa) => { const B = (est.blocos || [])[i], m = M[i]; if (!B || !Number.isInteger(casa)) return o; return o.lado === "dir" || o.lado === "esq" ? { ...o, z: m.z0 + ((m.z1 - m.z0) * (casa + 0.5)) / B.d } : { ...o, x: m.x0 + ((m.x1 - m.x0) * (casa + 0.5)) / B.w }; };
    const bocas = e.map(([o, i], k) => { const c = naCasa(o, i, k ? q.casaPara : q.casa); return { em: i, x: a3(c.x), z: a3(c.z), lado: c.lado }; });
    return { de: q.de, para: q.para, por: p ? q.por : null, lado: q.lado || RUMO[q.rumo] || bocas[0].lado, cota: a3(cota), bocas };
  });
}
/** O circuito alto mais comprido: a lista de módulos na ordem em que a criança passa, de uma subida até uma descida. `[]` se nada liga. */
export function circuitoDe(est) {
  const lig = ligacoesDe(est), M = est.modulos || [], viz = new Map(), junta = (a, b) => { if (!viz.has(a)) viz.set(a, []); if (!viz.get(a).includes(b)) viz.get(a).push(b); }; if (!lig.length) return [];
  for (const l of lig) for (const [a, b] of l.por === null ? [[l.de, l.para]] : [[l.de, l.por], [l.por, l.para]]) { junta(a, b); junta(b, a); }
  const D = (i) => Mundo.BLOCOS_DO_MUNDO[M[i].tipo] || {}, desce = (i) => !!(D(i).desce || D(i).completo), sobe = (i) => !!D(i).escada, meio = (i) => !!D(i).liga; let melhor = [], conta = 0;
  const anda = (l) => { if (++conta > 20000) return; const u = l.at(-1), fim = desce(u) && l.length > 1, nota = l.length + (fim ? 100 : 0) + (sobe(l[0]) ? 50 : 0) - (desce(l[0]) ? 1 : 0); if (!meio(u) && (!melhor.length || nota > melhor.nota)) { melhor = l.slice(); melhor.nota = nota; } for (const v of viz.get(u) || []) if (!l.includes(v)) anda([...l, v]); };
  for (const i of viz.keys()) if (!meio(i)) anda([i]); return melhor.slice();
}

/* ---------------------------------------------------------------- os mecanismos */
const ACOES = [
  ["gira", "Gira com motor", /motorredutor|motor de passo|\bmotor(es)?\b|mesa giratória/i], ["sopra", "Sopra", /soprador|bomba|ventoinha|compressor/i],
  ["acende", "Acende", /\bled\b|\bluz|lâmpada|projeção|painel de led|semáforo/i], ["mexe", "Mexe na mão ou na mola", /mola|manivela|rolamento|bucha|haste flex|cabo com|corda|leme|peso na base|embreagem|balança/i],
];
const PARTES_MOVEIS = {
  gira: ["Folga entre o que gira e o que fica parado: menor que 4 mm ou maior que 25 mm, para não prender dedo.", "Tampa aparafusada, que só abre com ferramenta, sobre motor, eixo, correia e roletes.", "Embreagem ou limite de força: a peça para se alguém segura."],
  sopra: ["Grade fixa na entrada e na saída do ar, com vão que não passe dedo.", "Soprador fora do alcance, com filtro que se limpa por fora."],
  acende: ["Extra-baixa tensão (12 ou 24 V) dentro do mar e ao alcance da mão; a fonte fica fora do mar.", "Fita e fio atrás de acrílico ou policarbonato, sem emenda aparente."],
  mexe: ["Curso limitado por batente macio.", "Eixo, mola e corda cobertos; nenhuma corda solta que forme laço."],
};
export const NOME_DA_ACAO = Object.fromEntries(ACOES.map(([k, n]) => [k, n]));
/** O que se mexe neste mundo: [{ i, n, nome, fabrica, faz, mecanismo, acoes, motor, x, z, y, protecao }] na ordem dos brinquedos. */
export function mecanismosDe(est) {
  return (est.modulos || []).map((m, i) => {
    const v = vidaDoModulo(est, i), acoes = ACOES.filter((a) => a[2].test(v.mecanismo || "")).map((a) => a[0]); if (!v.mecanismo) return null;
    return { i, n: i + 1, nome: v.nome, fabrica: v.fabrica, faz: v.faz, mecanismo: v.mecanismo, acoes, motor: acoes.includes("gira") || acoes.includes("sopra"), energia: acoes.some((a) => a !== "mexe"), x: a3((m.x0 + m.x1) / 2), z: a3((m.z0 + m.z1) / 2), y: a3(m.topo || 0), protecao: acoes.flatMap((a) => PARTES_MOVEIS[a]) };
  }).filter(Boolean);
}
/**
 * Por onde passa a energia: do quadro, ao lado da entrada e fora das bolinhas, o eletroduto corre por fora da borda até a altura de cada brinquedo e
 * entra em linha reta, sob o piso. { quadro: {x, z}, pontos: [{ n, x, z, y, rota: [[x, z], ...] }] }
 */
export function percursoDaEnergia(est, caixa) {
  const l = mecanismosDe(est).filter((m) => m.energia), M = est.modulos || [], fora = 0.35, x0 = caixa.x0 - fora, x1 = caixa.x1 + fora, z0 = caixa.z0 - fora, z1 = caixa.z1 + fora, porta = M.find((m) => m.tipo === "portal") || { x0: caixa.x1 - 2, x1: caixa.x1, z0: caixa.z1 - 1, z1: caixa.z1 };
  // o contorno, medido a partir do canto de trás à esquerda, em volta
  const W = x1 - x0, D = z1 - z0, T = 2 * (W + D), em = (t) => { t = ((t % T) + T) % T; return t < W ? [x0 + t, z0] : t < W + D ? [x1, z0 + t - W] : t < 2 * W + D ? [x1 - (t - W - D), z1] : [x0, z1 - (t - 2 * W - D)]; }, de = (x, z, lado) => (lado === "tras" ? x - x0 : lado === "dir" ? W + z - z0 : lado === "frente" ? W + D + x1 - x : 2 * W + D + z1 - z);
  const cantos = [0, W, W + D, 2 * W + D], pertoDe = (m) => [["tras", m.z0 - caixa.z0], ["dir", caixa.x1 - m.x1], ["frente", caixa.z1 - m.z1], ["esq", m.x0 - caixa.x0]].sort((a, b) => a[1] - b[1])[0][0];
  const ladoP = pertoDe(porta), livre = ladoP === "frente" || ladoP === "tras" ? (porta.x1 + 0.9 < caixa.x1 ? porta.x1 + 0.5 : porta.x0 - 0.5) : porta.z1 + 0.9 < caixa.z1 ? porta.z1 + 0.5 : porta.z0 - 0.5, tq = ladoP === "frente" || ladoP === "tras" ? de(livre, 0, ladoP) : de(0, livre, ladoP), q = em(tq);
  const pontos = l.map((p) => {
    const m = M[p.i], lado = pertoDe(m), dentro = lado === "tras" ? [p.x, m.z0 + 0.15] : lado === "frente" ? [p.x, m.z1 - 0.15] : lado === "esq" ? [m.x0 + 0.15, p.z] : [m.x1 - 0.15, p.z], t = de(dentro[0], dentro[1], lado), ida = (((t - tq) % T) + T) % T, passo = ida <= T / 2 ? 1 : -1, anda = passo > 0 ? ida : T - ida, rota = [q];
    for (const c of cantos.map((c) => (((c - tq) * passo) % T + T) % T).filter((c) => c > 0.01 && c < anda - 0.01).sort((a, b) => a - b)) rota.push(em(tq + passo * c)); rota.push(em(t), dentro); return { ...p, ponto: [a3(dentro[0]), a3(dentro[1])], rota: rota.map((v) => v.map(a3)), metros: a3(rota.slice(1).reduce((s, v, k) => s + Math.hypot(v[0] - rota[k][0], v[1] - rota[k][1]), 0)) };
  });
  return { quadro: { x: a3(q[0]), z: a3(q[1]) }, pontos };
}
