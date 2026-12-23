/* ======================================================================
   OS ACESSOS: por onde se entra em cada brinquedo, por onde se sai do
   tobogã e quem deve ficar perto de quem. Contas puras (rodam também na
   linha à parte do gerador).

   A entrada é lida do DESENHO (estruturas.pecasDaArea), não adivinhada: o
   arco da área baby, os degraus de espuma, o portal do mar de bolinhas, a
   escada do parque, a porta da rede do campo, a boca do escorregador.
   Quem mexer no desenho de uma entrada mexe nela aqui sem perceber.

     acessosDe(o, catalogo, pe)   [{ tipo, nome, de, x, z, dir, largura, fundo, q }]
                                  "entrada" e "saida" são de passar; "frente"
                                  é onde fica quem joga ou quem é atendido
     faixasDe(o, catalogo, pe)    só as de passar: ali NADA fica
     tapaDe(a, b)                 o acesso de `b` que o corpo de `a` tapa
     naParede(faixa, sala)        a parede ou o pilar que tapa a faixa
     RELACOES                     quem fica perto de quem, com o motivo
     relacoesDe(doc, catalogo)    como a planta cumpre cada uma delas

   `dir` é o giro do three.js: a faixa sai para (sen dir, cos dir).
   ====================================================================== */
import { nomeDe, prepararSala, retangulo, sobrepoe, usoDe, vaoEntre } from "./motor.js";
import { BLOCOS, moduloDe, ocupacaoDe } from "./blocos.js";
import { viraDoMundo } from "./mundo.js";
import { pecasDaArea } from "./estruturas.js";

/** O que fica livre na frente de cada acesso, em metros. */
export const FAIXA = {
  entrada: 1.2, // para entrar, sair e esperar a vez
  pe: 0.9, // depois do último degrau que sai do brinquedo
  saida: 1.5, // onde a criança chega sentada, com o colchonete
  largura: 0.9, // a menor largura de uma entrada
  passagem: 0.9, // o caminho até ela, no mínimo
};
const RAD = Math.PI / 180, a3 = (v) => Math.round(v * 1000) / 1000, giro = (r) => ((Math.round(r * 100) / 100) % 360 + 360) % 360;
const PASSO = { dir: [1, 0], esq: [-1, 0], frente: [0, 1], tras: [0, -1] }, OPOSTO = { dir: "esq", esq: "dir", frente: "tras", tras: "frente" };

/* ---------------------------------------------------------------- por onde se entra, lido do desenho */
/** Os acessos da área com ela no zero, de frente: [{ tipo, nome, x, z, dir, largura, fundo }]. */
function ler(o, pe) {
  const e = pecasDaArea({ ...o, pele: undefined, tema: undefined }, { pe_direito: pe }, "selva"), hw = o.w / 2, hd = o.d / 2, l = [], blocos = o.area === "blocos", so = (o.blocos || []).length === 1, P = (t) => e.pecas.filter((p) => p.tipo === t);
  // o que barra o caminho entre o pé da escada e a beira: no de blocos, o que está no chão; nos outros, os módulos
  const chao = blocos ? ocupacaoDe(o, pe).chao : e.modulos || [];
  const ate = (x, z, ux, uz) => Math.min(ux > 0.01 ? (hw - x) / ux : ux < -0.01 ? (-hw - x) / ux : Infinity, uz > 0.01 ? (hd - z) / uz : uz < -0.01 ? (-hd - z) / uz : Infinity);
  const aberto = (x, z, ux, uz, falta) => { for (let t = 0.12; t < falta; t += 0.2) { const px = x + ux * t, pz = z + uz * t; if (chao.some((m) => px > m.x0 + 0.05 && px < m.x1 - 0.05 && pz > m.z0 + 0.05 && pz < m.z1 - 0.05 && !(x > m.x0 && x < m.x1 && z > m.z0 && z < m.z1))) return false; } return true; };
  /** O pé da entrada (ou o fim da descida) em (x, z), virado para (ux, uz). `longe`: até onde da beira ainda é por fora. */
  const por = (tipo, nome, x, z, ux, uz, largura, longe = 0.6) => {
    const falta = ate(x, z, ux, uz); if (falta > longe && !(chao.length && aberto(x, z, ux, uz, falta))) return;
    // no de blocos, a faixa começa no pé da escada; nos outros o retângulo todo é do brinquedo, e ela começa na beira
    const t = blocos && falta > 0.1 ? 0 : falta, sai = Math.max(0, -falta);
    l.push({ tipo, nome, x: x + ux * t, z: z + uz * t, dir: giro(Math.atan2(ux, uz) / RAD), largura: Math.max(FAIXA.largura, largura), fundo: tipo === "saida" ? FAIXA.saida : Math.max(FAIXA.entrada, sai + FAIXA.pe) });
  };
  const seno = (p) => Math.sin((p.r || 0) * RAD), cosseno = (p) => Math.cos((p.r || 0) * RAD), entrada = (...a) => por("entrada", "entrada", ...a);

  if (o.area === "baby") { for (const p of P("arco")) entrada(p.p[0], p.p[2], seno(p), cosseno(p), p.d.largura); } // os degraus e o escorregador ficam dentro da cerca
  else {
    // de frente para (sen, cos): o portal do mar e a escada do parque
    for (const p of P("entrada_mar")) entrada(p.p[0] + (seno(p) * p.d.profundidade) / 2, p.p[2] + (cosseno(p) * p.d.profundidade) / 2, seno(p), cosseno(p), p.d.largura);
    for (const p of P("escada_parque")) entrada(p.p[0] + (seno(p) * p.d.profundidade) / 2, p.p[2] + (cosseno(p) * p.d.profundidade) / 2, seno(p), cosseno(p), p.d.largura);
    // os degraus de espuma sobem ao contrário de (cos, −sen); o ninja começa um metro para dentro
    for (const p of P("degraus_espuma")) { const [ux, uz] = [-cosseno(p), seno(p)], m = ((p.d.degraus || 1) * 0.35) / 2; entrada(p.p[0] + ux * m, p.p[2] + uz * m, ux, uz, p.d.largura, o.area === "ninja" ? 1.8 : 0.6); }
    for (const p of P("escada")) entrada(p.p[0], p.p[2], cosseno(p), -seno(p), p.d.largura || 0.6);
    // a subida por dentro da torre é uma porta na rede, sem degrau
    if (!blocos && o.area !== "mundo" && o.area !== "parque") for (const m of e.modulos || []) if (m.tipo === "subida") entrada((m.x0 + m.x1) / 2, m.z1, 0, 1, Math.min(1.2, m.x1 - m.x0));
    if (o.area === "campo") { const n = Math.max(2, Math.round((o.w - 0.1) / 2.4)), v = (o.w - 0.1) / n; entrada(-(o.w - 0.1) / 2 + v * (Math.floor((n - 1) / 2) + 0.5), hd, 0, 1, v - 0.1); }
    if (blocos) { const [mx, mz] = moduloDe(o); for (const b of o.blocos || []) if (b.t === "campo") entrada(-hw + 0.05 + (b.x + Math.floor(b.w / 2) + 0.5) * mx, -hd + 0.05 + (b.z + b.d) * mz, 0, 1, Math.min(1.6, mx)); }
    // por onde se sai: só o que termina fora (o que cai na piscina, no mar ou no colchão fica dentro)
    for (const p of [...P("escorregador"), ...P("escorregador_onda")]) if ((p.p[1] || 0) < 0.3) { const [ux, uz] = [cosseno(p), -seno(p)]; por("saida", "saída do escorregador", p.p[0] + (ux * p.d.comprimento) / 2, p.p[2] + (uz * p.d.comprimento) / 2, ux, uz, p.d.largura, 0.45); }
    for (const p of P("tubo_s")) por("saida", "saída do tobogã", p.p[0] + seno(p) * p.d.avanco, p.p[2] + cosseno(p) * p.d.avanco, seno(p), cosseno(p), p.d.diametro + 0.2);
    for (const p of P("espiral")) if ((p.d.solo || 0) < 0.3) { const x = (p.d.espelhado ? 1 : -1) * p.d.raio, z = 0.62, [s, c] = [seno(p), cosseno(p)]; por("saida", "saída do tobogã", p.p[0] + x * c + z * s, p.p[2] - x * s + z * c, s, c, p.d.diametro + 0.2, 0.7); }
  }
  if (o.area === "mundo" && so) doSozinho(o, e, { por, entrada, seno, cosseno, P });
  if (!l.some((a) => a.tipo === "entrada")) l.push({ tipo: "entrada", nome: "entrada", x: 0, z: hd, dir: 0, largura: Math.max(FAIXA.largura, Math.min(1.6, o.w)), fundo: FAIXA.entrada }); // sem entrada desenhada: a frente
  // dois degraus do mesmo lado, quase juntos, são uma entrada só
  return l.filter((a, i) => !l.some((b, k) => k < i && b.tipo === a.tipo && b.dir === a.dir && Math.hypot(a.x - b.x, a.z - b.z) < 0.35)).map((a) => ({ ...a, x: a3(a.x), z: a3(a.z), largura: a3(a.largura), fundo: a3(a.fundo) }));
}
/** O brinquedo do mundo sozinho na sala, sem o mar: a escada dele, a porta, os dois lados do túnel e o fim da descida. */
function doSozinho(o, e, { por, entrada, seno, cosseno, P }) {
  const b = o.blocos[0], B = BLOCOS[b.t] || {}, hw = o.w / 2, hd = o.d / 2, lado = (v, w = 1.6) => { const [ux, uz] = PASSO[v]; entrada(ux * hw, uz * hd, ux, uz, Math.min(w, ux ? o.d : o.w)); }, v = viraDoMundo(b), longe = Math.max(o.w, o.d);
  let sobe = false; for (const p of P("escada_colorida")) { sobe = true; entrada(p.p[0] + (seno(p) * p.d.comprimento) / 2, p.p[2] + (cosseno(p) * p.d.comprimento) / 2, seno(p), cosseno(p), p.d.largura, longe); }
  const m = P("meio_piso").sort((p, q) => p.p[1] - q.p[1])[0]; if (m) { sobe = true; entrada(m.p[0], m.p[2], seno(m), cosseno(m), 0.9, longe); }
  if (!sobe) { lado(v); if (B.passa && B.fechado) lado(OPOSTO[v]); }
  for (const p of [...P("escorregador_largo"), ...P("pista_boia")]) por("saida", "saída do escorregador", p.p[0] + (seno(p) * p.d.comprimento) / 2, p.p[2] + (cosseno(p) * p.d.comprimento) / 2, seno(p), cosseno(p), p.d.largura, longe);
  for (const p of [...P("tubo_curvo"), ...P("tubo_helice")]) { const x = p.tipo === "tubo_helice" ? p.d.xe - p.d.raio : 0, z = p.d.profundidade / 2; por("saida", "saída do tobogã", p.p[0] + x * cosseno(p) + z * seno(p), p.p[2] - x * seno(p) + z * cosseno(p), seno(p), cosseno(p), 1.1, longe); }
}
const lidos = new Map(); // a leitura de cada formato: o giro e o lugar não entram na chave, e o gerador testa centenas de lugares do mesmo
export function acessosLocais(o, pe = 4) {
  if (o.tipo !== "area") return [];
  const k = JSON.stringify([o.area, o.w, o.d, o.semente, o.porte, o.sem, pe, o.estilo, o.lado, o.blocos, o.nx, o.nz, o.alto, o.andar, o.base]); let l = lidos.get(k);
  if (!l) { try { l = ler(o, pe); } catch { l = [{ tipo: "entrada", nome: "entrada", x: 0, z: o.d / 2, dir: 0, largura: Math.max(FAIXA.largura, Math.min(1.6, o.w)), fundo: FAIXA.entrada }]; } if (lidos.size > 600) lidos.clear(); lidos.set(k, l); }
  return l;
}
/** O acesso local `a` da coisa posta em { x, z, r }, com a faixa `q` que fica livre. */
export function naSala(a, { x = 0, z = 0, r = 0 }) {
  const c = Math.cos(r * RAD), s = Math.sin(r * RAD), dir = giro(a.dir + r), n = { ...a, x: x + a.x * c + a.z * s, z: z - a.x * s + a.z * c, dir };
  n.q = retangulo(n.x, n.z, dir, -a.largura / 2, 0, a.largura / 2, a.fundo); return n;
}
/** As faixas de passar da coisa: por onde se entra e por onde se sai. Ali nada fica. */
export function faixasDe(o, catalogo, pe = 4) {
  if (o.tipo === "conjunto") return ((o.conteudo || {}).objetos || []).flatMap((i) => faixasDe({ ...i }, catalogo, pe).map((a) => naSala(a, o)));
  return o.tipo === "area" ? acessosLocais(o, pe).map((a) => naSala({ ...a, de: nomeDe(o, catalogo) }, o)) : [];
}
/** Todos os acessos da coisa no mundo: as faixas de passar e a frente de quem joga ou é atendido. */
export function acessosDe(o, catalogo, pe = 4) {
  if (o.tipo === "area" || o.tipo === "conjunto") return faixasDe(o, catalogo, pe);
  const u = usoDe(o, catalogo); if (!(u.frente > 0)) return [];
  return [naSala({ tipo: "frente", nome: "frente", de: nomeDe(o, catalogo), x: 0, z: o.d / 2, dir: 0, largura: o.w, fundo: u.frente }, o)];
}

/* ---------------------------------------------------------------- quem tapa quem */
/** O acesso de `b` que o corpo de `a` tapa, ou null (a e b: os corpos de motor.corpos). O circuito suspenso só tapa com o que está no chão. */
export function tapaDe(a, b) {
  if (!b.acessos || !b.acessos.length) return null; const l = a.partes ? a.partes.filter((p) => !p.uso && p.y < 1.9).map((p) => p.q) : [a.corpo];
  for (const f of b.acessos) if (l.some((q) => sobrepoe(f.q, q, 0.03))) return f; return null;
}
/** Um trecho de parede corta o retângulo? */
function corta([a, b], q) {
  let t0 = 0, t1 = 1; const p = (v) => [(v[0] - q.cx) * q.c - (v[1] - q.cz) * q.s, (v[0] - q.cx) * q.s + (v[1] - q.cz) * q.c], A = p(a), B = p(b);
  for (const [i, h] of [[0, q.hw - 0.03], [1, q.hd - 0.03]]) { const d = B[i] - A[i]; if (Math.abs(d) < 1e-9) { if (Math.abs(A[i]) >= h) return false; continue; } let u = (-h - A[i]) / d, v = (h - A[i]) / d; if (u > v) [u, v] = [v, u]; t0 = Math.max(t0, u); t1 = Math.min(t1, v); if (t0 >= t1) return false; }
  return true;
}
/** O que da sala tapa a faixa: { k: "parede", dist } | { k: "pilar", com } | null. O lado aberto e o vão da porta deixam passar. */
export function naParede(f, sala, livre = false) {
  const q = f.q; if (sala.muros.some((m) => Math.min(m[0][0], m[1][0]) < q.x1 && Math.max(m[0][0], m[1][0]) > q.x0 && Math.min(m[0][1], m[1][1]) < q.z1 && Math.max(m[0][1], m[1][1]) > q.z0 && corta(m, q))) return { k: "parede", dist: a3(ateAParede(f, sala)) };
  if (!livre) for (const { o, q } of sala.obstaculos) if (sobrepoe(f.q, q, 0.03)) return { k: "pilar", com: o }; return null;
}
/**
 * A porta da sala que dá direto na escada do parque: quem chega já sobe, e ali não há corredor para reservar. Devolve o número da
 * porta, ou -1. Vale quando o vão da porta está em cima da escada (a sala do tamanho do parque, como o cliente desenhou).
 */
export function portaNaEscada(c, sala) {
  if (c.o.area !== "parque" || !c.acessos) return -1; for (const [i, p] of sala.portas.entries()) { const [nx, nz] = p.lado.n, [ux, uz] = p.lado.u; for (const f of c.acessos) { if (f.tipo !== "entrada") continue; const dx = f.x - p.meio[0], dz = f.z - p.meio[1], longe = dx * nx + dz * nz, lado = Math.abs(dx * ux + dz * uz), olha = Math.sin(f.dir * RAD) * nx + Math.cos(f.dir * RAD) * nz; if (olha < -0.9 && longe > -0.1 && longe < 0.4 && Math.min(f.largura, p.largura) >= 0.9 && lado + Math.min(f.largura, p.largura) / 2 <= Math.max(f.largura, p.largura) / 2 + 0.25) return i; } } return -1;
}
/** Quanto há livre da porta do brinquedo até a parede da frente. */
function ateAParede(f, sala) { let a = 0, b = f.fundo; for (let i = 0; i < 9; i++) { const m = (a + b) / 2, q = retangulo(f.x, f.z, f.dir, -f.largura / 2, 0, f.largura / 2, Math.max(0.07, m)); if (sala.muros.some((s) => corta(s, q))) b = m; else a = m; } return a; }
/** "a entrada de Área baby", "a saída do tobogã de Vila". */
export const nomeDoAcesso = (f) => `a ${f.nome} de ${f.de}`;
/** O que não deixa a coisa `c` ficar ali por causa de uma entrada, no formato de motor.impede: `frase` diz o motivo. */
export function impedeAcesso(c, b) {
  const f = tapaDe(c, b), g = f ? null : tapaDe(b, c), com = (nome) => ({ id: b.o.id, tipo: "acesso", nome });
  if (f) return { k: "batida", com: com(`quem usa ${nomeDoAcesso(f)}`), acesso: f, frase: `taparia ${nomeDoAcesso(f)}` };
  return g ? { k: "batida", com: com(`quem usa ${nomeDoAcesso(g)}`), acesso: g, frase: `ficaria com ${nomeDoAcesso(g)} tapada` } : null;
}

/* ---------------------------------------------------------------- quem fica perto de quem */
/** As áreas em que se entra descalço: cada uma pede o guarda-sapatos dela. */
export const DESCALCO = new Set(["baby", "kids", "camakids", "vila", "linha", "blocos", "brinquedao", "mundo", "parque", "trampolim", "ninja"]);
/** Onde se corre, se pula e se grita: longe dos bebês. */
export const AGITADO = new Set(["trampolim", "parque", "ninja", "campo", "esportivo"]);
const PEQUENAS = new Set(["baby", "kids", "camakids"]);
/**
 * QUEM FICA PERTO DE QUEM. É a tabela que o gerador segue (Planta.nota, em motor.js), que a nota da ideia cobra
 * (criticar, em pensar.js) e que explica o porquê na tela. Uma linha por regra:
 *   quem    a coisa (o `apoio` dela, ou a área)
 *   junto   de quê: "entrada" (a porta de quem se entra descalço), "baby" (a área dos pequenos), "porta" (a da sala)
 *   ate     até quantos metros está bom; daí para longe vai perdendo
 *   vira    para onde fica a frente: "quem chega", "a área", "a porta"
 *   encosta as costas pedem uma parede ou outra coisa
 *   longe   o contrário: de quem fica longe, a partir de quantos metros está bom
 *   porque  a frase que a pessoa lê
 */
export const RELACOES = {
  sapateira: { junto: "entrada", ate: 1.5, vira: "quem chega", encosta: true, peso: 3, porque: "o guarda-sapatos fica ao lado da entrada, sem tapar: a criança tira o tênis e já entra" },
  banco: { junto: "baby", ate: 2.5, vira: "a área", encosta: true, peso: 1.6, porque: "o banco fica virado para os pequenos: os pais sentam sem perder ninguém de vista" },
  sofa: { junto: "baby", ate: 3, vira: "a área", encosta: true, peso: 1.6, porque: "o sofá fica virado para os pequenos: os pais sentam sem perder ninguém de vista" },
  mesa: { junto: "baby", ate: 3.5, peso: 1.2, porque: "a mesa fica perto dos pequenos, com vista para eles" },
  recepcao: { junto: "porta", ate: 3, vira: "a porta", peso: 2.4, porque: "a recepção vê quem entra e quem sai, sem estreitar a passagem" },
  totem: { junto: "porta", ate: 4, encosta: true, peso: 1.6, porque: "a recarga fica logo na chegada" },
  armario: { junto: "porta", ate: 4, encosta: true, peso: 1.6, porque: "o guarda-volumes fica na chegada: a bolsa sai da mão antes de brincar" },
  vaso: { junto: "porta", ate: 4, encosta: true, peso: 1.2, porque: "" },
  baby: { longe: AGITADO, desde: 3, peso: 1, porque: "os bebês ficam longe do pulo, da bola e do barulho" },
};
/** Quanto a distância agrada: 1 até a medida boa, caindo até 0 em quatro vezes ela. */
const perto = (d, ate) => (d <= ate ? 1 - (0.15 * d) / ate : Math.max(0, 0.85 * (1 - (d - ate) / (3 * ate))));
/** O ponto um passo à frente da entrada: é ali que está quem chega. */
const chegada = (f, passo = f.fundo) => [f.x + Math.sin(f.dir * RAD) * passo, f.z + Math.cos(f.dir * RAD) * passo];
const olha = (q, r, [x, z]) => ((x - q.cx) * Math.sin(r * RAD) + (z - q.cz) * Math.cos(r * RAD)) / (Math.hypot(x - q.cx, z - q.cz) || 1);
/** Perto de quê a coisa deve ficar: [{ q (o retângulo), alvo (para onde olha), com }]. `vizinhos`: { o, corpo, acessos }. */
export function alvosDa(regra, o, vizinhos, porta) {
  const daPorta = porta ? [{ q: retangulo(porta[0], porta[1], 0, -0.05, -0.05, 0.05, 0.05), alvo: porta, com: null }] : [];
  if (regra.junto === "porta") return daPorta;
  if (regra.junto === "entrada") { const l = vizinhos.filter((v) => v.o.tipo === "area" && DESCALCO.has(v.o.area) && (v.o.blocos || []).length !== 1).flatMap((v) => (v.acessos || []).filter((f) => f.tipo === "entrada").map((f) => ({ q: f.q, alvo: chegada(f), com: v.o }))); return l.length ? l : daPorta; }
  // sem área dos pequenos, os pais olham para o brinquedo que tiver
  const de = vizinhos.filter((v) => v.o.area === "baby"), dois = de.length ? de : vizinhos.filter((v) => PEQUENAS.has(v.o.area)), l = dois.length ? dois : vizinhos.filter((v) => v.o.tipo === "area"); return l.length ? l.map((v) => ({ q: v.corpo, alvo: [v.corpo.cx, v.corpo.cz], com: v.o })) : daPorta;
}
/** Quanto a coisa cumpre a regra dela ali: { bom (0 a 1), dist, alvo }. `costas`: tem algo encostado atrás. */
export function cumpre(regra, corpo, r, alvos, costas = true) {
  let m = null; for (const a of alvos) { const dist = vaoEntre(corpo, a.q), v = regra.vira ? olha(corpo, r, a.alvo) : 1, bom = perto(dist, regra.ate) * (0.4 + 0.6 * Math.max(0, Math.min(1, (v + 0.35) / 1))) * (regra.encosta && !costas ? 0.6 : 1); if (!m || bom > m.bom) m = { bom, dist, vira: v, com: a.com }; }
  return m || { bom: 1, dist: 0, vira: 1, com: null };
}
/** Tem parede, brinquedo ou máquina atrás da peça, a menos de um palmo e meio? Outro móvel solto não serve de encosto. */
export function temCostas(corpo, r, sala, vizinhos) {
  const n = [-Math.sin(r * RAD), -Math.cos(r * RAD)], x = corpo.cx + n[0] * (corpo.hd + 0.12), z = corpo.cz + n[1] * (corpo.hd + 0.12), q = retangulo(x, z, r, -corpo.hw * 0.5, -0.16, corpo.hw * 0.5, 0.12);
  for (const v of vizinhos) { const b = v.corpo; if (q.x1 > b.x0 && b.x1 > q.x0 && q.z1 > b.z0 && b.z1 > q.z0 && v.o.tipo !== "apoio" && v.o.tipo !== "peca" && sobrepoe(q, b, 0)) return true; }
  let maior = null; for (const m of sala.muros) { const [a, b] = m; if (Math.min(a[0], b[0]) < q.x1 + 0.05 && Math.max(a[0], b[0]) > q.x0 - 0.05 && Math.min(a[1], b[1]) < q.z1 + 0.05 && Math.max(a[1], b[1]) > q.z0 - 0.05 && corta(m, maior || (maior = { ...q, hw: q.hw + 0.03, hd: q.hd + 0.03 }))) return true; } return false;
}
/** Como a planta cumpre a tabela: [{ quem, o, com, bom, dist, falta }], do pior para o melhor. `falta`: "longe" | "de costas" | "solto" | "". */
export function relacoesDe(doc, catalogo, corpos, sala = prepararSala(doc.espaco)) {
  const porta = sala.portas.length ? sala.portas[0].meio : null, saida = [];
  for (const c of corpos) {
    const o = c.o, k = o.tipo === "apoio" ? o.apoio : o.tipo === "area" ? o.area : "", R = RELACOES[k]; if (!R) continue; const outros = corpos.filter((b) => b !== c);
    if (R.longe) { const l = outros.filter((b) => R.longe.has(b.o.area)).map((b) => ({ b, d: vaoEntre(c.corpo, b.corpo) })).sort((p, q) => p.d - q.d)[0]; if (l) saida.push({ quem: k, o, com: l.b.o, bom: Math.min(1, l.d / R.desde), dist: l.d, falta: l.d < R.desde * 0.5 ? "perto demais" : "" }); continue; }
    const alvos = alvosDa(R, o, outros, porta); if (!alvos.length) continue; const costas = !R.encosta || temCostas(c.corpo, o.r || 0, sala, outros), m = cumpre(R, c.corpo, o.r || 0, alvos, costas);
    saida.push({ quem: k, o, com: m.com, bom: m.bom, dist: m.dist, falta: m.dist > R.ate * 2 ? "longe" : m.vira < -0.35 ? "de costas" : !costas ? "solto" : "" });
  }
  return saida.sort((a, b) => a.bom - b.bom);
}
/** As áreas de tirar o sapato que não têm guarda-sapatos a até `ate` metros da entrada: [corpo]. */
export function semSapateira(corpos, ate = 2.5) {
  const s = corpos.filter((c) => c.o.apoio === "sapateira"); return corpos.filter((c) => c.o.tipo === "area" && DESCALCO.has(c.o.area) && (c.o.blocos || []).length !== 1 && !(c.acessos || []).some((f) => f.tipo === "entrada" && s.some((b) => vaoEntre(b.corpo, f.q) <= ate)));
}
