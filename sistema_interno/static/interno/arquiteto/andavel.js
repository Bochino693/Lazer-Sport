/* ======================================================================
   POR ONDE SE ANDA DENTRO DO BRINQUEDO: os pisos, as subidas, as descidas e
   o que barra o caminho, lidos das mesmas peças que o 3D desenha.

     andavelDe(o, doc) -> null, ou {
       tipo: "mundo" | "parque", est,
       barra:    [ret]                      o que não se atravessa no chão
       pisos:    [{ ret, y(lx, lz), m }]    onde se pisa; `m`: o módulo (null: passagem, que liga todos)
       descidas: { [módulo]: { pontos, tubo } }   por onde se escorrega, em metros da sala
       porta:    { fora, meio, dentro }     [x, z] antes, no meio e depois da entrada
     }
   `ret` = { cx, cz, c, s, hw, hd, tri } na sala (`tri`: true, meio piso em triângulo; "roda", redondo). O passeio (passeio.js) põe
   isto na malha dele e anda com altura: do salão ao mar, do mar ao circuito
   alto, do salão ao piso do parque. Só cálculo.
   ====================================================================== */
import { pecasDaArea } from "./estruturas.js";
import { viraDoMundo } from "./mundo.js";
import { caminhoDoS, caminhoDaHelice } from "./axono-mundo.js";

const RAD = Math.PI / 180, PASSO = { dir: [1, 0], esq: [-1, 0], frente: [0, 1], tras: [0, -1] };
export const noRet = (q, x, z, folga = 0) => { const dx = x - q.cx, dz = z - q.cz, lx = dx * q.c - dz * q.s, lz = dx * q.s + dz * q.c; if (Math.abs(lx) > q.hw + folga || Math.abs(lz) > q.hd + folga) return null; if (q.tri === true && lx / q.hw + lz / q.hd > 0.12) return null; if (q.tri === "roda" && Math.hypot(lx, lz) > q.hw + folga) return null; return [lx, lz]; };

export function andavelDe(o, doc) {
  if (o.tipo !== "area" || !["mundo", "parque"].includes(o.area)) return null; let est; try { est = pecasDaArea(o, doc.espaco, doc.tema); } catch { return null; } if (!est || !est.modulos) return null;
  const g = (o.r || 0) * RAD, co = Math.cos(g), se = Math.sin(g), sala = (x, z) => [o.x + x * co + z * se, o.z - x * se + z * co], de = (r) => ({ c: Math.cos(g + r * RAD), s: Math.sin(g + r * RAD) });
  const ret = (x, z, w, d, r = 0, tri = false) => { const [cx, cz] = sala(x, z); return { cx, cz, ...de(r), hw: w / 2, hd: d / 2, tri }; }, M = est.modulos, barra = [], pisos = [], descidas = {}, P = (t) => est.pecas.filter((p) => t.includes(p.tipo));
  /** O módulo que tem o ponto dentro (o do alto, se houver um em cima do outro). */
  const dono = (x, z) => { let m = -1; M.forEach((q, i) => { if (x > q.x0 - 0.02 && x < q.x1 + 0.02 && z > q.z0 - 0.02 && z < q.z1 + 0.02 && (m < 0 || (q.lv || [0])[0] > (M[m].lv || [0])[0])) m = i; }); return m; };
  const plano = (p, w, d, y, m, o2 = {}) => pisos.push({ ret: ret(p.p[0], p.p[2], w, d, p.r || 0, o2.tri), y: typeof y === "function" ? y : () => y, m });
  let porta = null;

  if (o.area === "parque") {
    for (const p of P(["plataforma"])) plano(p, p.d.largura, p.d.profundidade, p.p[1] + (p.d.espessura || 0.05), 0);
    const giram = M.filter((m) => ["wipeout", "obstaculo"].includes(m.tipo)); for (const p of P(["cama_parque"])) if (!giram.some((m) => p.p[0] > m.x0 && p.p[0] < m.x1 && p.p[2] > m.z0 && p.p[2] < m.z1)) plano(p, p.d.largura, p.d.profundidade, p.p[1] + p.d.altura, 0);
    barra.push(ret(0, 0, o.w, o.d));
    for (const p of P(["escada_parque"])) { const Y = p.d.altura, f = p.d.profundidade; plano(p, p.d.largura - 0.1, f + 0.5, (lx, lz) => Math.max(0, Math.min(Y, Y * (0.5 - lz / f))), 0); const a = { c: Math.cos((p.r || 0) * RAD), s: Math.sin((p.r || 0) * RAD) }, em = (l) => sala(p.p[0] + a.s * l, p.p[2] + a.c * l); if (!porta) porta = { fora: em(f / 2 + 2.2), meio: em(0), dentro: em(-f / 2 - 0.5), y: Y }; }
    return { tipo: "parque", est, barra, pisos, descidas, porta };
  }

  // a borda, os pés dos tubos e o corpo de cada brinquedo no chão
  for (const p of P(["borda_macia", "canto_macio"])) barra.push(ret(p.p[0], p.p[2], p.d.largura, p.d.profundidade, p.r || 0)); for (const p of P(["coluna"])) barra.push({ ...ret(p.p[0], p.p[2], 0.09, 0.09), fino: true });
  const subidas = P(["meio_piso"]).map((p) => ({ p, m: dono(p.p[0], p.p[2]) })), baixas = new Map(); for (const s of subidas) { const k = [s.m, Math.round(s.p.p[0] * 10), Math.round(s.p.p[2] * 10)].join(); if (!baixas.has(k) || baixas.get(k).p.p[1] > s.p.p[1]) baixas.set(k, s); }
  /** O corredor que vai do pé de uma subida até a beira do módulo, por onde a criança chega do mar. */
  const corredores = [...baixas.values()].map(({ p, m }) => {
    const q = M[m], B = (est.blocos || [])[m], [x, z] = [p.p[0], p.p[2]], ate = { dir: q.x1 - x, esq: x - q.x0, frente: q.z1 - z, tras: z - q.z0 }, livre = (l) => { const [dx, dz] = PASSO[l], fx = x + dx * (ate[l] + 0.5), fz = z + dz * (ate[l] + 0.5); return dono(fx, fz) < 0 && Math.abs(fx) < o.w / 2 - 0.4 && Math.abs(fz) < o.d / 2 - 0.4; };
    const ordem = [viraDoMundo(B || { t: q.tipo }), ...Object.keys(ate).sort((a, b) => ate[a] - ate[b])], lado = ordem.find(livre) || ordem[0], [dx, dz] = PASSO[lado], a = ate[lado] + 0.3, w = Math.min(p.d.largura, 0.9);
    return { m, ret: ret(x + (dx * a) / 2, z + (dz * a) / 2, dx ? a + 0.4 : w, dz ? a + 0.4 : w) };
  });
  for (const p of P(["escada_colorida"])) { const m = dono(p.p[0], p.p[2]), q = M[m]; if (!q) continue; const a = (p.r || 0) * RAD, dx = Math.round(Math.sin(a)), dz = Math.round(Math.cos(a)), x = p.p[0] + (dx * p.d.comprimento) / 2, z = p.p[2] + (dz * p.d.comprimento) / 2, l = (dx > 0 ? q.x1 - x : dx < 0 ? x - q.x0 : dz > 0 ? q.z1 - z : z - q.z0) + 0.6, w = p.d.largura; corredores.push({ m, ret: ret(x + dx * (l / 2 - 0.3), z + dz * (l / 2 - 0.3), dx ? l : w, dz ? l : w) }); }
  M.forEach((m, i) => {
    if (["portal", "nave", "ponte", "tunelar", "sacada", "teia"].includes(m.tipo)) return; const p = est.pecas.find((q) => q.d.diametro > 1 && dono(q.p[0], q.p[2]) === i), f = 0.12, [cx, cz] = [(m.x0 + m.x1) / 2, (m.z0 + m.z1) / 2], l = p ? Math.min(p.d.diametro, m.x1 - m.x0) * 0.92 : 0;
    barra.push({ ...(p ? ret(p.p[0], p.p[2], l, l, 0, "roda") : ret(cx, cz, m.x1 - m.x0 - 2 * f, m.z1 - m.z0 - 2 * f)), menos: corredores.filter((c) => c.m === i).map((c) => c.ret) });
  });
  for (const p of P(["chafariz", "nave_chuva", "palmeira"])) barra.push(ret(p.p[0], p.p[2], 0.6, 0.6));

  // onde se pisa: os degraus de dentro, os pisos lá de cima, as passagens, a escada e a rampa
  const alto = (y) => y + 0.05; for (const { p, m } of subidas) plano(p, p.d.largura, p.d.profundidade, alto(p.p[1]), m, { tri: true });
  for (const p of P(["plataforma"])) { const m = dono(p.p[0], p.p[2]), f = 0.08; plano(p, p.d.largura + f, p.d.profundidade + f, alto(p.p[1]), m < 0 ? null : m); }
  // o miolo redondo das cabines: o piso vai até perto da parede
  for (const p of P(["cabine_redonda", "cabine_tambor", "nave_chuva"])) { const m = dono(p.p[0], p.p[2]), l = p.d.diametro - 2 * (p.d.galeria || 0) - 0.3; if (M[m] && !p.d.poco) plano(p, l, l, (M[m].lv || [0])[0], m, { tri: "roda" }); }
  for (const p of P(["caixa_areia", "camas_petala"])) plano(p, p.d.largura - 0.2, p.d.profundidade - 0.2, Math.max(0.1, p.d.altura - 0.05), dono(p.p[0], p.p[2]));
  for (const p of P(["passagem"])) plano(p, p.d.largura - 0.16, p.d.comprimento + 0.85, p.p[1], null);
  for (const p of P(["escada_colorida"])) { const Y = p.d.altura, L = p.d.comprimento; plano(p, p.d.largura - 0.1, L + 0.3, (lx, lz) => Math.max(0, Math.min(Y, Y * (0.5 - lz / L))), dono(p.p[0], p.p[2])); }
  for (const p of P(["escorregador_largo"])) { const Y = p.d.altura, L = p.d.comprimento, F = p.d.fim || 0.4, m = dono(p.p[0], p.p[2]), a = (p.r || 0) * RAD, em = (l, y) => { const [x, z] = sala(p.p[0] + Math.sin(a) * l + Math.cos(a) * p.d.largura * 0.13, p.p[2] + Math.cos(a) * l - Math.sin(a) * p.d.largura * 0.13); return [x, y, z]; }; descidas[m] = { tubo: false, pontos: [em(-L / 2 - 0.35, Y), em(-L / 2 + 0.05, Y - 0.02), em(-L * 0.25, F + (Y - F) * 0.72), em(0, F + (Y - F) * 0.42), em(L * 0.3, F + (Y - F) * 0.14), em(L / 2, F), em(L / 2 + 0.7, F * 0.3)] }; }
  const descer = (p, pts) => { const m = dono(p.p[0], p.p[2]), a = (p.r || 0) * RAD, c = pts.map(([x, y, z]) => { const [wx, wz] = sala(p.p[0] + x * Math.cos(a) + z * Math.sin(a), p.p[2] - x * Math.sin(a) + z * Math.cos(a)); return [wx, p.p[1] + y, wz]; }), u = c.at(-1), v = c.at(-2), d = Math.hypot(u[0] - v[0], u[2] - v[2]) || 1; descidas[m] = { tubo: true, pontos: [...c, [u[0] + ((u[0] - v[0]) / d) * 0.8, 0.1, u[2] + ((u[2] - v[2]) / d) * 0.8]] }; };
  for (const p of P(["tubo_curvo"])) descer(p, caminhoDoS(p.d));
  for (const p of P(["tubo_helice"])) descer(p, caminhoDaHelice(p.d));
  const e = P(["entrada_mar"])[0]; if (e) { const L = e.d.profundidade, a = (e.r || 0) * RAD, em = (l) => sala(e.p[0] + Math.sin(a) * l, e.p[2] + Math.cos(a) * l), h = Math.max(0.2, e.d.altura - 0.1); plano(e, Math.min(1.5, e.d.largura - 0.9), L + 0.2, (lx, lz) => h * Math.max(0, Math.sin(Math.PI * Math.min(1, Math.max(0, 0.5 - lz / (L + 0.2))))), null); porta = { fora: em(L / 2 + 2.3), meio: em(0), dentro: em(-L / 2 - 0.5), y: 0 }; }
  return { tipo: "mundo", est, barra, pisos, descidas, porta };
}
