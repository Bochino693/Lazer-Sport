/* ======================================================================
   O PROJETO DE EXECUÇÃO de uma estrutura do Arquiteto 3D.

   Só cálculo, sem three.js: recebe as peças de um brinquedo sob medida e
   devolve o MODELO DE FÁBRICA dele: a malha de eixos, cada tubo com a
   marca e o corte, as conexões por nó, a base no piso, o plano de corte
   das barras, os materiais, OS PROCESSOS (um a um, da serra à entrega, com
   o que entra em cada um) e o memorial do pré-dimensionamento.

   O QUE É MEDIDO E O QUE É HIPÓTESE. As posições e os vãos vêm do 3D. O
   tubo, o aço, o desconto da conexão e a carga são CRITÉRIOS (CRITERIOS):
   a tela deixa trocar, as pranchas os escrevem como "a confirmar". A
   conta confere travessa e coluna, uma a uma; a estabilidade do conjunto,
   as conexões e a fixação ficam para o engenheiro responsável (CREA/ART),
   e as pranchas dizem isso.
   ====================================================================== */

export const CRITERIOS = {
  diametro: 48.3, // mm, o tubo sem a espuma
  parede: 2.65, // mm
  fy: 230, // MPa
  barra: 6, // m, a barra comercial
  serra: 3, // mm, o que a serra come
  desconto: 24, // mm por ponta: do eixo do nó até onde o tubo começa (a conexão)
  carga: 3, // kN/m² de gente nos pisos
  peso: 0.35, // kN/m² do piso com a espuma
  ponto: 1.5, // kN, uma pessoa pesada no meio da travessa
  piso: 15, // mm, o painel do piso
};
export const NOMES_DOS_CRITERIOS = {
  diametro: ["Diâmetro do tubo", "mm"], parede: ["Parede do tubo", "mm"], fy: ["Escoamento do aço (fy)", "MPa"], barra: ["Barra comercial", "m"],
  serra: ["Perda da serra", "mm"], desconto: ["Desconto da conexão, por ponta", "mm"], carga: ["Carga de uso nos pisos", "kN/m²"],
  peso: ["Peso do piso com espuma", "kN/m²"], ponto: ["Carga concentrada", "kN"], piso: ["Espessura do painel do piso", "mm"],
};
const a3 = (v) => Math.round(v * 1000) / 1000;
const RAD = Math.PI / 180;
const br = (v, n = 2) => Number(v).toFixed(n).replace(".", ",");
export const mm = (v) => Math.round(v * 1000);

/** O que cada tipo de peça é na fábrica: [letra da marca, nome, processo em que entra, unidade do material]. */
const FABRICA = {
  plataforma: ["P", "Piso", "pisos", "m2"], meio_piso: ["P", "Meio piso (subida)", "pisos", "m2"], rampa_rolos: ["K", "Rampa de rolos", "brincadeiras", "un"],
  rede: ["R", "Rede de proteção", "redes", "m2"], cerca: ["R", "Tela de proteção", "redes", "m2"], janela: ["J", "Painel com janela", "redes", "m2"], janela_x: ["J", "Painel com janela em X", "redes", "m2"],
  painel: ["N", "Painel / saia", "acabamento", "m2"], friso: ["N", "Testeira", "acabamento", "m2"], telhado: ["H", "Telhado", "acabamento", "un"], teto_arco: ["H", "Teto em arco", "acabamento", "un"],
  escorregador: ["S", "Escorregador", "descidas", "un"], toboga: ["S", "Tobogã", "descidas", "un"], tunel: ["U", "Túnel", "brincadeiras", "un"], tunel_rede: ["U", "Túnel de rede", "brincadeiras", "un"],
  piscina: ["B", "Piscina de bolinhas", "chao", "un"], piscina_redonda: ["B", "Piscina redonda", "chao", "un"], espuma: ["B", "Piscina de cubos", "chao", "un"], cama: ["L", "Cama elástica", "chao", "un"],
  degraus_espuma: ["D", "Degrau de espuma", "chao", "un"], degraus: ["D", "Degraus ninja", "chao", "un"], escada: ["D", "Escada", "brincadeiras", "un"], piso_eva: ["V", "Piso de EVA", "base", "m2"], colchao: ["V", "Colchão", "chao", "m2"], quadra: ["V", "Piso da quadra", "base", "m2"],
  triangulo: ["O", "Obstáculo de espuma", "brincadeiras", "un"], rolo: ["O", "Rolo de espuma", "brincadeiras", "un"], rolos: ["O", "Conjunto de rolos", "brincadeiras", "un"], sacos: ["O", "Sacos de empurrar", "brincadeiras", "un"], pendulos: ["O", "Bolas penduradas", "brincadeiras", "un"],
  campo: ["V", "Piso do campo", "base", "m2"], rede_volei: ["Q", "Rede com postes", "brincadeiras", "un"], gol: ["Q", "Gol com rede", "brincadeiras", "un"], tabela: ["Q", "Tabela de basquete", "brincadeiras", "un"], arco: ["Q", "Portal", "brincadeiras", "un"],
  loja: ["Y", "Lojinha de faz de conta", "brincadeiras", "un"], painel_arte: ["N", "Painel da frente", "acabamento", "m2"], onda: ["W", "Onda furada", "brincadeiras", "un"], tubo_s: ["S", "Tobogã de tubo em S", "descidas", "un"], teto_rede: ["R", "Rede de teto", "redes", "m2"], fita_led: ["X", "Fita de LED quente", "acabamento", "un"],
  espiral: ["S", "Tobogã em espiral", "descidas", "un"], escorregador_onda: ["S", "Escorregador de pistas", "descidas", "un"], tunel_tela: ["U", "Túnel de tela", "brincadeiras", "un"], rede_v: ["W", "Rede em V", "brincadeiras", "un"], argola: ["W", "Argola com rede", "brincadeiras", "un"],
  arco_entrada: ["Q", "Arco de entrada", "brincadeiras", "un"], almofada: ["O", "Placa de espuma", "brincadeiras", "un"], varas: ["O", "Varas penduradas", "brincadeiras", "un"], tela_furada: ["R", "Tela furada da ponta", "redes", "m2"], janela_castelo: ["J", "Painel de tijolos com janela", "redes", "m2"],
  painel_estadio: ["N", "Painel do estádio", "acabamento", "m2"], colchonete: ["V", "Colchonete da saída", "chao", "un"], disco: ["V", "Tapete redondo", "chao", "un"], base_chao: ["V", "Piso da base", "base", "m2"],
  cama_parque: ["L", "Cama elástica do parque", "chao", "un"], parede_cama: ["L", "Cama de parede inclinada", "chao", "un"], cama_rampa: ["L", "Trampolim inclinado", "chao", "un"], cesta_parque: ["Q", "Cesta com tabela", "brincadeiras", "un"], fosso_espuma: ["B", "Piscina de cubos de espuma", "chao", "un"], bolas_parque: ["B", "Piscina de bolinhas da chegada", "chao", "un"],
  prova_ninja: ["W", "Prova ninja pendurada", "brincadeiras", "un"], wipeout: ["W", "Wipe Out (motor e braços)", "brincadeiras", "un"], trave_duelo: ["O", "Trave do duelo", "brincadeiras", "un"], tronco: ["O", "Tronco de equilíbrio", "brincadeiras", "un"], barra_radical: ["W", "Barra de macaco", "brincadeiras", "un"], trilho_tirolesa: ["W", "Trilho da tirolesa com carrinho", "brincadeiras", "un"],
  degrau_pulo: ["D", "Plataforma do pulo", "chao", "un"], rampa_parque: ["S", "Escorregador com degraus", "descidas", "un"], escada_parque: ["D", "Escada da entrada", "chao", "un"], saia_parque: ["N", "Saia do piso elevado", "acabamento", "m2"], escalada: ["W", "Parede de escalada", "brincadeiras", "m2"],
  roda: ["W", "Roda de ripas", "brincadeiras", "un"], ondas: ["W", "Ondas de rede", "brincadeiras", "un"], colmeia: ["W", "Colmeia", "brincadeiras", "un"], led: ["X", "Fita de LED", "acabamento", "un"],
};
/** As peças compridas do parque: a medida e a pegada são comprimento × largura. */
const COMPRIDAS = ["prova_ninja", "trave_duelo", "barra_radical", "trilho_tirolesa"];
const daFabrica = (tipo) => FABRICA[tipo] || ["Z", tipo.charAt(0).toUpperCase() + tipo.slice(1).replace(/_/g, " "), "brincadeiras", "un"];

/** A medida de uma peça como a fábrica lê (cm). */
function medidaDaPeca({ tipo, d }) {
  const c = (v) => Math.round(v * 1000) / 10, t = (v) => String(c(v)).replace(".", ",");
  if (tipo === "toboga") return `Ø ${t(0.76)} · giro de ${t(d.raio * 2)} · altura ${t(d.altura)} · ${br(d.voltas, 1)} volta`;
  if (tipo === "tubo_s") return `Ø ${t(d.diametro)} · avanço ${t(d.avanco)} · altura ${t(d.altura)}`;
  if (tipo === "espiral") return `Ø ${t(d.diametro)} · giro de ${t(d.raio * 2 + d.diametro)} · altura ${t(d.altura)} · ${br(d.voltas, 0)} volta${d.voltas > 1 ? "s" : ""}`;
  if (tipo === "escorregador_onda") return `${t(d.comprimento)} × ${t(d.largura)} · altura ${t(d.altura)} · ${Math.round(d.pistas)} pista${d.pistas > 1 ? "s" : ""}`;
  if (tipo === "argola") return `Ø ${t(d.diametro)}${d.cheio === 1 ? " · piso inteiro" : d.cheio ? " · meia rede" : ""}`;
  if (tipo === "disco") return `Ø ${t(d.diametro)} × ${t(d.espessura)}`;
  if (tipo === "rede_v") return `${t(d.comprimento)} × ${t(d.largura)} × ${t(d.altura)}`;
  if (tipo === "onda") return `${t(d.comprimento)} × ${t(d.largura)}`;
  if (tipo === "escorregador") return `${t(d.comprimento)} × ${t(d.largura)} · altura ${t(d.altura)}`;
  if (tipo === "rampa_rolos") return `${t(d.comprimento)} × ${t(d.largura)} · sobe ${t(d.altura)} · ${d.rolos} rolos`;
  if (d.diametro && d.profundidade) return `Ø ${t(d.diametro)} × ${t(d.profundidade)}`;
  if (d.diametro && d.comprimento) return `Ø ${t(d.diametro)} × ${t(d.comprimento)}`;
  const longa = COMPRIDAS.includes(tipo), l = longa ? d.comprimento : d.largura ?? d.comprimento, p = longa ? d.largura : d.profundidade, a = d.altura;
  return [l, p, a].filter((v) => v).map(t).join(" × ") + (d.quantidade > 1 ? ` · ${Math.round(d.quantidade)} un` : d.degraus > 1 ? ` · ${d.degraus} degraus` : "");
}
const areaDaPeca = ({ tipo, d }) => (tipo === "meio_piso" ? (d.largura * d.profundidade) / 2
  : (d.largura || d.comprimento || 0) * (["plataforma", "piso_eva", "colchao", "quadra", "campo", "teto_rede", "base_chao"].includes(tipo) ? d.profundidade || 0 : d.altura || d.profundidade || 0));

/** O retângulo no chão de uma peça ({ x0, x1, z0, z1 }), com o giro dela. */
function pegada(pc) {
  if (pc.tipo === "tubo_s") return { x0: pc.p[0] - pc.d.desvio - pc.d.diametro / 2, x1: pc.p[0] + pc.d.desvio + pc.d.diametro / 2, z0: pc.p[2], z1: pc.p[2] + pc.d.avanco };
  if (pc.tipo === "espiral") { const R = pc.d.raio + pc.d.diametro / 2; return { x0: pc.p[0] - R, x1: pc.p[0] + R, z0: pc.p[2] - R, z1: pc.p[2] + R }; }
  if (["disco", "argola", "wipeout"].includes(pc.tipo)) { const R = pc.d.diametro / 2; return { x0: pc.p[0] - R, x1: pc.p[0] + R, z0: pc.p[2] - R, z1: pc.p[2] + R }; }
  const d = COMPRIDAS.includes(pc.tipo) ? { largura: pc.d.comprimento, profundidade: pc.d.largura } : pc.tipo === "tunel_tela" || pc.tipo === "tronco" ? { largura: pc.d.comprimento, profundidade: pc.d.diametro } : pc.tipo === "rede_v" || pc.tipo === "escorregador_onda" ? { largura: pc.d.comprimento, profundidade: pc.d.largura } : pc.tipo === "onda" ? { largura: pc.d.comprimento, profundidade: pc.d.largura } : pc.d, l = (d.largura ?? d.comprimento ?? d.diametro ?? 0.2) / 2, p = (d.profundidade ?? (pc.tipo === "rampa_rolos" || pc.tipo === "escorregador" ? d.largura : d.espessura) ?? 0.1) / 2;
  const [hx, hz] = pc.tipo === "rampa_rolos" || pc.tipo === "escorregador" ? [d.comprimento / 2, d.largura / 2] : pc.tipo === "degraus_espuma" ? [(Math.round(d.degraus || 1) * 0.3) / 2, d.largura / 2] : [l, p];
  const c = Math.abs(Math.cos(pc.r * RAD)), s = Math.abs(Math.sin(pc.r * RAD)), ex = hx * c + hz * s, ez = hx * s + hz * c;
  return { x0: pc.p[0] - ex, x1: pc.p[0] + ex, z0: pc.p[2] - ez, z1: pc.p[2] + ez };
}
const juntarValores = (v, tol) => { const s = [...v].sort((a, b) => a - b), g = []; for (const n of s) { const u = g[g.length - 1]; if (u && n - u.soma / u.n < tol) { u.soma += n; u.n++; } else g.push({ soma: n, n: 1 }); } return g.map((x) => a3(x.soma / x.n)); };
const LETRAS = "ABCDEFGHJKLMNPQRSTUVWXYZ"; // sem I e O (confundem com 1 e 0)
const letra = (i) => (i < LETRAS.length ? LETRAS[i] : LETRAS[Math.floor(i / LETRAS.length) - 1] + LETRAS[i % LETRAS.length]);

/** As travessas que faltam: nas torres do projetista, cada piso está preso nas colunas dos cantos dele. */
function travessasDosPisos(pecas, colunas) {
  const novas = [], feitas = new Set();
  const perto = (x, z) => { let m = null, dm = 0.45; for (const c of colunas) { const d = Math.hypot(c.p[0] - x, c.p[2] - z); if (d < dm) { dm = d; m = c; } } return m; };
  const por = (a, b, y) => {
    if (!a || !b || a === b || Math.min(a.d.altura, b.d.altura) < y) return;
    const L = Math.hypot(a.p[0] - b.p[0], a.p[2] - b.p[2]);
    const k = [colunas.indexOf(a), colunas.indexOf(b)].sort((x, z) => x - z).join("|") + "|" + y.toFixed(2);
    if (L < 0.3 || feitas.has(k)) return;
    feitas.add(k);
    novas.push({ tipo: "barra", p: [a3((a.p[0] + b.p[0]) / 2), a3(y), a3((a.p[2] + b.p[2]) / 2)], r: Math.abs(a.p[0] - b.p[0]) >= Math.abs(a.p[2] - b.p[2]) ? 0 : 90, d: { comprimento: a3(L), diametro: a.d.diametro }, cor: a.cor });
  };
  for (const pc of pecas) {
    if (pc.tipo !== "plataforma") continue;
    const q = pegada(pc), cs = [[q.x0, q.z0], [q.x1, q.z0], [q.x1, q.z1], [q.x0, q.z1]].map(([x, z]) => perto(x, z)), dia = (cs.find(Boolean) || { d: { diametro: 0.1 } }).d.diametro;
    for (let i = 0; i < 4; i++) {
      const a = cs[i], b = cs[(i + 1) % 4];
      por(a, b, a3(Math.max(0.02, pc.p[1] - dia)));
      if (a && b) por(a, b, a3(Math.min(a.d.altura, b.d.altura) - dia));
    }
  }
  return novas;
}

/**
 * O modelo de fábrica: { eixosX, eixosZ, barras, pecas, nos, bases, niveis, caixa, etapas, corte, materiais, calculo }.
 * `est`: { pecas, modulos, perfil } (o que casa.js e o projetista devolvem).
 */
export function modeloDaEstrutura(est, criterios) {
  const c = { ...CRITERIOS, ...(criterios || {}), ...(est.tubo ? { ret: est.tubo.ret, parede: est.tubo.paredes[0] } : {}) };
  const pecas = est.pecas.map((p) => ({ ...p, r: p.r || 0 }));
  const colunas = pecas.filter((p) => p.tipo === "coluna");
  let barrasDe = pecas.filter((p) => p.tipo === "barra");
  if (!barrasDe.length && colunas.length) barrasDe = travessasDosPisos(pecas, colunas);
  const eixosX = juntarValores(colunas.map((p) => p.p[0]), 0.2).map((x, i) => ({ nome: letra(i), x }));
  const eixosZ = juntarValores(colunas.map((p) => p.p[2]), 0.2).map((z, i) => ({ nome: String(i + 1), z }));
  const eixo = (x, z) => {
    const mais = (l, k, v) => l.reduce((m, e) => (Math.abs(e[k] - v) < Math.abs(m[k] - v) ? e : m), l[0]);
    return eixosX.length ? mais(eixosX, "x", x).nome + mais(eixosZ, "z", z).nome : "";
  };

  /* os níveis de travessa: cada um é um lance da estrutura */
  const alturas = juntarValores(barrasDe.map((b) => b.p[1] + b.d.diametro / 2), 0.12);
  const lances = alturas.length ? alturas : colunas.length ? [0.1] : [];
  const lanceDe = (y) => { let m = 0; lances.forEach((v, i) => { if (Math.abs(v - y) < Math.abs(lances[m] - y)) m = i; }); return m; };

  const barras = [];
  for (const p of colunas) {
    // a coluna emenda no eixo da travessa de cada andar, dentro da conexão, como nos dois .3ds da fábrica
    const topo = p.p[1] + p.d.altura, cortes = [p.p[1]];
    for (const y of lances) { const e = a3(y); if (e > cortes[cortes.length - 1] + 0.5 && topo - e > 0.3) cortes.push(e); }
    cortes.push(a3(topo));
    for (let i = 0; i < cortes.length - 1; i++) {
      const a = cortes[i], b = cortes[i + 1];
      barras.push({ papel: topo - p.p[1] < 0.35 ? "pe" : "coluna", a: [p.p[0], a, p.p[2]], b: [p.p[0], b, p.p[2]], eixo: a3(b - a), corte: a3(b - a), dia: p.d.diametro, cor: p.cor, lance: i, no: eixo(p.p[0], p.p[2]) });
    }
  }
  for (const p of barrasDe) {
    const m = p.d.comprimento / 2, dx = Math.cos(p.r * RAD) * m, dz = -Math.sin(p.r * RAD) * m, y = a3(p.p[1] + p.d.diametro / 2);
    const a = [a3(p.p[0] - dx), y, a3(p.p[2] - dz)], b = [a3(p.p[0] + dx), y, a3(p.p[2] + dz)];
    barras.push({ papel: "travessa", a, b, eixo: a3(p.d.comprimento), corte: a3(p.d.comprimento - (2 * c.desconto) / 1000), dia: p.d.diametro, cor: p.cor, lance: lanceDe(y), no: `${eixo(a[0], a[2])}–${eixo(b[0], b[2])}`, y });
  }
  for (const p of pecas.filter((x) => x.tipo === "rampa_rolos")) {
    const c2 = Math.cos(p.r * RAD), s2 = Math.sin(p.r * RAD), dia = 0.1, L = p.d.comprimento, H = p.d.altura;
    for (const lz of [-p.d.largura / 2, p.d.largura / 2]) {
      const pt = (lx, y) => [a3(p.p[0] + lx * c2 + lz * s2), a3(p.p[1] + y + dia / 2), a3(p.p[2] - lx * s2 + lz * c2)];
      const a = pt(-L / 2, H), b = pt(L / 2, 0), e = a3(Math.hypot(L, H));
      barras.push({ papel: "inclinada", a, b, eixo: e, corte: a3(e - (2 * c.desconto) / 1000), dia, cor: p.cor, lance: lanceDe(a[1]), no: `${eixo(a[0], a[2])}–${eixo(b[0], b[2])}` });
    }
  }
  /* as marcas dos tubos: um corte, uma marca */
  const LETRA_DO_PAPEL = { coluna: "C", pe: "F", travessa: "T", inclinada: "I" };
  for (const papel of Object.keys(LETRA_DO_PAPEL)) {
    const doPapel = barras.filter((b) => b.papel === papel), cortes = [...new Set(doPapel.map((b) => mm(b.corte)))].sort((a, b) => b - a);
    for (const b of doPapel) b.marca = LETRA_DO_PAPEL[papel] + (cortes.indexOf(mm(b.corte)) + 1);
  }
  barras.forEach((b, i) => { b.id = "b" + i; });

  /* as outras peças, com a marca e o módulo onde ficam */
  const modulos = est.modulos || [];
  const outras = pecas.filter((p) => !["coluna", "barra"].includes(p.tipo));
  const porLetra = new Map();
  const saida = outras.map((p, i) => {
    const [L, nome, processo, unidade] = daFabrica(p.tipo), medida = medidaDaPeca(p);
    if (!porLetra.has(L)) porLetra.set(L, []);
    const chaves = porLetra.get(L), k = p.tipo + "|" + medida;
    if (!chaves.includes(k)) chaves.push(k);
    const m = modulos.find((x) => p.p[0] >= x.x0 - 0.02 && p.p[0] <= x.x1 + 0.02 && p.p[2] >= x.z0 - 0.3 && p.p[2] <= x.z1 + 0.6);
    return { ...p, id: "p" + i, marca: L + (chaves.indexOf(k) + 1), nome, medida, processo, unidade, area: unidade === "m2" ? a3(areaDaPeca(p)) : 0, modulo: m ? m.nome : "", pegada: pegada(p) };
  });

  /* os nós: quantas travessas chegam em cada coluna, em cada lance */
  const nos = new Map();
  for (const b of barras) {
    if (b.papel !== "travessa" && b.papel !== "inclinada") continue;
    for (const [p, q] of [[b.a, b.b], [b.b, b.a]]) {
      const k = eixo(p[0], p[2]) + "|" + lanceDe(p[1]);
      if (!nos.has(k)) nos.set(k, { eixo: eixo(p[0], p[2]), lance: lanceDe(p[1]), p, dirs: new Set(), inclinada: false });
      const n = nos.get(k), ax = q[0] - p[0], az = q[2] - p[2];
      if (b.papel === "inclinada") n.inclinada = true; else n.dirs.add(Math.abs(ax) >= Math.abs(az) ? (ax > 0 ? "+x" : "-x") : az > 0 ? "+z" : "-z");
    }
  }
  const NOME_DO_NO = (n) => { const s = n.dirs, k = s.size; return (k >= 4 ? "Cruz (4 travessas)" : k === 3 ? "T (3 travessas)" : k === 2 ? ((s.has("+x") && s.has("-x")) || (s.has("+z") && s.has("-z")) ? "Passante (2 em linha)" : "Canto (2 travessas)") : "Ponta (1 travessa)") + (n.inclinada ? " + inclinada" : ""); };
  const listaNos = [...nos.values()].map((n) => ({ eixo: n.eixo, lance: n.lance, p: n.p, tipo: NOME_DO_NO(n), chegam: n.dirs.size + (n.inclinada ? 1 : 0) }));
  const conexoes = contar(listaNos, (n) => n.tipo);
  const bases = colunas.filter((p) => p.p[1] < 0.2).map((p) => ({ eixo: eixo(p.p[0], p.p[2]), x: p.p[0], z: p.p[2], altura: p.d.altura })).sort((a, b) => a.x - b.x || a.z - b.z);

  const xs = saida.flatMap((p) => [p.pegada.x0, p.pegada.x1]).concat(colunas.flatMap((p) => [p.p[0] - p.d.diametro / 2, p.p[0] + p.d.diametro / 2]));
  const zs = saida.flatMap((p) => [p.pegada.z0, p.pegada.z1]).concat(colunas.flatMap((p) => [p.p[2] - p.d.diametro / 2, p.p[2] + p.d.diametro / 2]));
  const caixa = { x0: a3(Math.min(...xs)), x1: a3(Math.max(...xs)), z0: a3(Math.min(...zs)), z1: a3(Math.max(...zs)), h: a3(Math.max(0.1, est.altura || 0, ...colunas.map((p) => p.p[1] + p.d.altura), ...saida.map((p) => p.p[1] + (p.d.altura || 0)))) };
  const m = { eixosX, eixosZ, barras, pecas: saida, nos: listaNos, conexoes, bases, montantes: colunas.filter((p) => p.p[1] >= 0.2).map((p) => ({ x: p.p[0], z: p.p[2], y: p.p[1], h: p.d.altura })), suspensas: [...new Set(colunas.filter((p) => p.p[1] >= 0.2).map((p) => eixo(p.p[0], p.p[2])))].filter((e) => !bases.some((b) => b.eixo === e)), lances, modulos, caixa, criterios: c, titulo: est.titulo || "Estrutura", regras: est.regras || [] };
  // o tubo retangular do parque: a medida é a da fábrica e a parede é a primeira em que tudo passa
  if (est.tubo) for (const parede of est.tubo.paredes) { c.parede = parede; if (!calcular(m, { ...c }).reprovadas) break; }
  m.corte = planoDeCorte(barras, c);
  m.materiais = materiais(m);
  m.etapas = processos(m);
  m.calculo = calcular(m);
  return m;
}
const contar = (l, f) => { const m = new Map(); for (const x of l) { const k = f(x); m.set(k, (m.get(k) || 0) + 1); } return [...m].map(([nome, qtd]) => ({ nome, qtd })).sort((a, b) => b.qtd - a.qtd); };

/* ---------------------------------------------------------------- o corte */
/** A lista de tubos por marca e as barras de 6 m com o que sai de cada uma (o maior primeiro). */
export function planoDeCorte(barras, c) {
  const porMarca = new Map();
  for (const b of barras) {
    if (!porMarca.has(b.marca)) porMarca.set(b.marca, { marca: b.marca, papel: b.papel, corte: b.corte, eixo: b.eixo, qtd: 0, onde: [] });
    const m = porMarca.get(b.marca); m.qtd++; m.onde.push(b.no);
  }
  const serra = c.serra / 1000, lista = barras.map((b) => ({ marca: b.marca, corte: b.corte })).sort((a, b) => b.corte - a.corte);
  const cheias = [], maiores = [];
  for (const p of lista) {
    if (p.corte > c.barra) { maiores.push(p); continue; }
    let alvo = null;
    for (const t of cheias) if (t.livre >= p.corte + serra - 1e-9 && (!alvo || t.livre < alvo.livre)) alvo = t;
    if (!alvo) cheias.push((alvo = { livre: c.barra, pecas: [] }));
    alvo.pecas.push(p);
    alvo.livre = a3(alvo.livre - p.corte - serra);
  }
  const jeitos = new Map();
  for (const t of cheias) {
    const k = t.pecas.map((p) => p.marca).join("+");
    if (!jeitos.has(k)) jeitos.set(k, { qtd: 0, pecas: t.pecas, sobra: Math.max(0, t.livre) });
    jeitos.get(k).qtd++;
  }
  const usado = lista.reduce((s, p) => s + p.corte, 0), comprado = cheias.length * c.barra;
  return { marcas: [...porMarca.values()].sort((a, b) => "CFTI".indexOf(a.marca[0]) - "CFTI".indexOf(b.marca[0]) || b.corte - a.corte), jeitos: [...jeitos.values()].sort((a, b) => b.qtd - a.qtd), barras: cheias.length, metros: a3(usado), aproveitamento: comprado ? usado / comprado : 0, maiores };
}

/* ---------------------------------------------------------------- os materiais */
/** O nome do tubo adotado: "Ø 48,3 × 2,65 mm" ou "60 × 80 × 3,00 mm". */
export const nomeDoTubo = (c) => (c.ret ? `${c.ret[0]} × ${c.ret[1]} × ${br(c.parede)} mm` : `Ø ${br(c.diametro, 1)} × ${br(c.parede)} mm`);
const pesoDoTubo = (c) => c.ret ? 0.00785 * (2 * (c.ret[0] + c.ret[1]) * c.parede - 4 * c.parede ** 2) : 0.0246615 * (c.diametro - c.parede) * c.parede; // kg/m
function materiais(m) {
  const c = m.criterios, linhas = [], tubo = m.corte.metros;
  const por = (grupo, nome, qtd, unidade, obs) => { if (qtd) linhas.push({ grupo, nome, qtd, unidade, obs: obs || "" }); };
  if (tubo) {
    por("Estrutura", `Tubo ${nomeDoTubo(c)}`, m.corte.barras, `barras de ${br(c.barra, 0)} m`, `${br(tubo, 1)} m cortados · ${br(tubo * pesoDoTubo(c), 0)} kg`);
    for (const n of m.conexoes) por("Estrutura", `Conexão: ${n.nome}`, n.qtd, "un", "modelo da conexão a confirmar");
    por("Estrutura", "Base de coluna", m.bases.length, "un", "fixação no piso a confirmar");
    por("Acabamento", "Espuma tubular", Math.ceil(tubo * 1.05), "m", "com 5% de perda");
  }
  const grupos = { pisos: "Pisos", redes: "Redes e painéis", brincadeiras: "Brincadeiras", descidas: "Descidas", chao: "Piscinas, camas e degraus", acabamento: "Acabamento", base: "Pisos" };
  const mapa = new Map();
  for (const p of m.pecas) { if (!mapa.has(p.marca)) mapa.set(p.marca, { ...p, qtd: 0, soma: 0 }); const x = mapa.get(p.marca); x.qtd++; x.soma += p.area; }
  for (const p of [...mapa.values()].sort((a, b) => a.marca.localeCompare(b.marca, "pt-BR", { numeric: true }))) por(grupos[p.processo] || "Outros", `${p.marca} · ${p.nome} · ${p.medida} cm`, p.qtd, "un", p.soma ? `${br(p.soma)} m²` : "");
  return linhas;
}
/** As peças juntas por marca: [{ marca, nome, medida, qtd, area }]. */
export function porMarca(pecas) {
  const mapa = new Map();
  for (const p of pecas) { if (!mapa.has(p.marca)) mapa.set(p.marca, { marca: p.marca, nome: p.nome || { coluna: "Coluna", pe: "Pé de apoio", travessa: "Travessa", inclinada: "Travessa inclinada" }[p.papel], medida: p.medida || `corte ${br(p.corte * 100, 1)}`, qtd: 0, area: 0 }); const x = mapa.get(p.marca); x.qtd++; x.area += p.area || 0; }
  return [...mapa.values()].sort((a, b) => a.marca.localeCompare(b.marca, "pt-BR", { numeric: true }));
}

/* ---------------------------------------------------------------- os processos, um a um */
/** Da serra à entrega: [{ codigo, fase, titulo, texto, fazer, conferir, ferramentas, barras: [ids], pecas: [ids] }]. */
function processos(m) {
  const e = [], c = m.criterios, ids = (l) => l.map((x) => x.id), do_ = (k) => m.pecas.filter((p) => p.processo === k);
  const por = (fase, titulo, x) => { if (x.vazio) return; delete x.vazio; e.push({ codigo: (fase === "fabrica" ? "F" : "M") + (e.filter((y) => y.fase === fase).length + 1), fase, titulo, texto: "", fazer: [], conferir: [], ferramentas: [], barras: [], pecas: [], ...x }); };
  const temTubo = m.barras.length > 0, qtd = (l) => l.length, nItens = (l, resto = "") => `${l.length} ${l.length === 1 ? "item" : "itens"}${resto}`;
  /* ------ na fábrica */
  por("fabrica", "Corte dos tubos", { vazio: !temTubo, desenho: "corte", texto: `${m.barras.length} peças em ${m.corte.barras} barras de ${br(c.barra, 0)} m, com ${Math.round(m.corte.aproveitamento * 100)}% de aproveitamento.`,
    fazer: ["Conferir o diâmetro e a parede do tubo recebido com o critério da prancha.", "Cortar as barras na ordem do plano, da peça maior para a menor.", "Marcar cada peça na hora (C1, T2...) com caneta industrial, a 10 cm da ponta."], conferir: ["Comprimento com tolerância de ± 1 mm.", "Corte no esquadro (90°).", "Quantidade por marca igual à da lista."], ferramentas: ["Serra de fita ou policorte", "Trena", "Esquadro", "Caneta industrial"], barras: ids(m.barras) });
  por("fabrica", "Preparo das pontas e furos", { vazio: !temTubo, desenho: "conexoes", texto: `${m.nos.length} nós, em ${m.conexoes.length} ${m.conexoes.length > 1 ? "tipos" : "tipo"} de conexão.`,
    fazer: ["Tirar a rebarba por dentro e por fora de todas as pontas.", "Furar ou preparar a ponta conforme a conexão adotada pela fábrica.", "Montar um nó de cada tipo na bancada antes de liberar o lote."], conferir: ["Nenhuma ponta com rebarba ou canto vivo.", "O nó de prova fecha sem forçar."], ferramentas: ["Lixadeira", "Furadeira de bancada", "Gabarito de furo"], barras: ids(m.barras) });
  por("fabrica", "Pisos", { vazio: !do_("pisos").length, desenho: "chapas", texto: `${qtd(do_("pisos"))} painéis, ${br(do_("pisos").reduce((s, p) => s + p.area, 0))} m².`,
    fazer: ["Cortar os painéis na medida da lista, com o recorte das colunas nos cantos.", "Arredondar os cantos e lixar as bordas.", "Aplicar a espuma e forrar, com a cor da prancha."], conferir: ["O painel entra com folga de 1 cm de cada lado.", "Nenhum grampo do lado de quem brinca."], ferramentas: ["Serra circular", "Tupia", "Grampeador pneumático"], pecas: ids(do_("pisos")) });
  por("fabrica", "Redes, painéis e janelas", { vazio: !do_("redes").length && !do_("acabamento").length, desenho: "chapas", texto: `${qtd(do_("redes"))} redes e painéis, ${br(do_("redes").reduce((s, p) => s + p.area, 0))} m².`,
    fazer: ["Cortar cada rede na medida do vão, com a borda reforçada.", "Cortar e forrar os painéis e as janelas."], conferir: ["Malha da rede sem abertura onde a cabeça ou os dedos de uma criança fiquem presos (medida da malha a confirmar com a norma).", "Costura da borda firme nos quatro lados."], ferramentas: ["Máquina de costura industrial", "Tesoura", "Trena"], pecas: ids(do_("redes").concat(do_("acabamento"))) });
  const brinca = do_("brincadeiras").concat(do_("descidas"), do_("chao"));
  por("fabrica", "Brinquedos e estofados", { vazio: !brinca.length, desenho: "lista", texto: `${nItens(brinca)}: ${porMarca(brinca).slice(0, 5).map((p) => `${p.qtd} × ${p.nome.toLowerCase()}`).join(", ")}${porMarca(brinca).length > 5 ? "..." : ""}.`,
    fazer: ["Separar ou produzir cada item na medida da lista.", "Conferir a cor de cada um com o quadro de cores."], conferir: ["Medida, cor e quantidade por marca.", "Fibra e plástico sem trinca, estofado sem costura aberta."], ferramentas: ["Trena", "Quadro de cores"], pecas: ids(brinca) });
  por("fabrica", "Separação por etapa e embarque", { desenho: "lista", texto: "Cada etapa da montagem sai da fábrica num lote com o número dela.", fazer: ["Separar os tubos e as peças por etapa (M1, M2...), na ordem inversa da montagem no caminhão: o que entra primeiro sai primeiro.", "Pôr a folha da etapa em cada lote."], conferir: ["Os lotes fecham com a lista de cada etapa.", "Ferragens contadas e com 5% de reserva."], ferramentas: ["Etiquetas", "Filme de embalagem"], barras: ids(m.barras), pecas: ids(m.pecas) });
  /* ------ no local */
  por("montagem", "Marcação no piso", { desenho: "base", texto: temTubo ? `${m.bases.length} pontos de coluna, medidos a partir do eixo ${m.eixosX[0].nome}${m.eixosZ[0].nome}.` : "Marcar no piso o contorno e o lugar de cada item.",
    fazer: ["Conferir o nível e o esquadro do piso antes de descarregar.", ...(temTubo ? ["Riscar o eixo de referência e, a partir dele, a malha de eixos da prancha.", "Marcar o centro de cada coluna."] : ["Riscar o contorno e o lugar de cada peça, com as cotas da planta."])], conferir: ["As duas diagonais do retângulo com a mesma medida (± 5 mm).", "Folga de circulação livre em volta."], ferramentas: ["Nível a laser", "Trena de 20 m", "Linha de marcar", "Esquadro grande"], pecas: ids(do_("base")) });
  const total = m.barras.reduce((s, b) => Math.max(s, b.lance + 1), 0);
  for (let i = 0; i < total; i++) {
    const b = m.barras.filter((x) => x.lance === i);
    if (!b.length) continue;
    const cols = b.filter((x) => x.papel === "coluna" || x.papel === "pe").length, tr = b.length - cols, y = m.lances[i];
    por("montagem", i === 0 ? "Primeira fiada: bases e travessas de baixo" : cols ? `Travessas e colunas do nível +${br(y)} m` : i < total - 1 ? `Travessas do nível +${br(y)} m` : `Fechamento do topo, nível +${br(y)} m`, {
      desenho: "iso", texto: [cols ? `${cols} colunas` : "", tr ? `${tr} travessas` : ""].filter(Boolean).join(" e ") + ".",
      fazer: i === 0 ? ["Pôr as colunas nos pontos marcados, começando pelo eixo de referência.", "Ligar as travessas de baixo sem apertar de vez.", "Esquadrejar o conjunto e só então dar o aperto final."] : [`Encaixar as travessas do nível +${br(y)} m nas conexões, sem o aperto final.`, cols ? "Emendar as colunas de cima, uma torre de cada vez, sempre com duas pessoas." : "Fechar o quadro de cima em toda a volta.", "Conferir o prumo e apertar."],
      conferir: ["Prumo das colunas (até 3 mm por metro).", "Nível das travessas.", i === 0 ? "Diagonais iguais em cada módulo." : "Todas as conexões com o aperto conferido e marcado."], ferramentas: ["Chave da conexão", "Nível de bolha", "Martelo de borracha", ...(i ? ["Escada ou andaime", "Cinto e capacete"] : [])], barras: ids(b) });
  }
  const pisos = do_("pisos").sort((a, b) => a.p[1] - b.p[1]);
  // o meio piso entra junto com o andar logo acima dele
  const andarDe = (y) => { const i = m.lances.findIndex((v) => v >= y - 0.16); return i < 0 ? m.lances.length - 1 : i; };
  [...new Set(pisos.map((p) => andarDe(p.p[1])))].forEach((i) => { const l = pisos.filter((p) => andarDe(p.p[1]) === i); por("montagem", `Pisos do nível +${br(m.lances[i] ?? 0)} m`, { desenho: "iso", texto: `${l.length} ${l.length > 1 ? "painéis" : "painel"}.`, fazer: ["Apoiar cada painel no quadro de travessas dele, com o recorte nas colunas.", "Prender por baixo e cobrir os parafusos."], conferir: ["O piso não balança nem range com uma pessoa em cima.", "Frestas menores que 8 mm ou maiores que 25 mm, para não prender dedo (a confirmar com a norma)."], ferramentas: ["Parafusadeira", "Chave Allen"], pecas: ids(l) }); });
  por("montagem", temTubo ? "Brincadeiras dentro dos módulos" : "Brincadeiras", { desenho: "iso", vazio: !do_("brincadeiras").length, texto: nItens(do_("brincadeiras"), temTubo ? ", módulo a módulo." : "."), fazer: ["Montar de baixo para cima e do fundo para a frente.", "Prender os itens pendurados só em travessa, nunca na rede."], conferir: ["Cada item puxado com força não sai do lugar.", "Nenhum ponto de aperto ou de laço."], ferramentas: ["Parafusadeira", "Abraçadeiras", "Chaves"], pecas: ids(do_("brincadeiras")) });
  por("montagem", "Escorregadores e tobogãs", { desenho: "iso", vazio: !do_("descidas").length, texto: `${qtd(do_("descidas"))} ${qtd(do_("descidas")) > 1 ? "descidas" : "descida"}.`, fazer: ["Montar os segmentos no chão e conferir as emendas por dentro.", "Erguer e prender a boca no andar de saída; depois, os apoios.", "Descer um peso de prova antes de liberar."], conferir: ["Emendas lisas por dentro, no sentido da descida.", "Saída livre, sem degrau nem obstáculo na frente."], ferramentas: ["Talha ou guincho manual", "Chaves", "Escada"], pecas: ids(do_("descidas")) });
  por("montagem", "Redes e painéis", { desenho: "iso", vazio: !do_("redes").length, texto: `${qtd(do_("redes"))} fechamentos.`, fazer: ["Fechar primeiro os andares altos, sempre de dentro para fora.", "Esticar a rede por igual e amarrar em toda a volta, a cada 15 a 20 cm."], conferir: ["Nenhum lado aberto acima de 60 cm de altura.", "A rede não cede mais que um palmo com o empurrão de um adulto."], ferramentas: ["Agulha de rede", "Abraçadeiras", "Alicate"], pecas: ids(do_("redes")) });
  por("montagem", "Piscinas, camas e degraus", { desenho: "iso", vazio: !do_("chao").length, texto: nItens(do_("chao"), " no chão."), fazer: ["Montar as bordas estofadas e só depois encher a piscina.", "Montar as camas elásticas com a proteção das molas."], conferir: ["Molas cobertas em toda a volta.", "Os degraus não escorregam."], ferramentas: ["Puxador de mola", "Trena"], pecas: ids(do_("chao")) });
  por("montagem", "Acabamento e cores", { desenho: "iso", vazio: !do_("acabamento").length && !temTubo, texto: temTubo ? "Espuma nos tubos, saias, testeiras e luz." : "Saias, testeiras e luz.", fazer: ["Cobrir com espuma e capa todo tubo ao alcance das crianças.", "Fixar saias, testeiras e placas.", "Pôr a placa de regras de uso e de idade."], conferir: ["Nenhum tubo, parafuso ou ponta aparente.", "Cores iguais às do projeto aprovado."], ferramentas: ["Abraçadeiras", "Estilete", "Parafusadeira"], pecas: ids(do_("acabamento")) });
  por("montagem", "Conferência final e entrega", { desenho: "iso", texto: "Tudo no lugar, conferido item a item antes de liberar para o público.", fazer: ["Reapertar todas as conexões e marcar cada uma.", "Percorrer o brinquedo inteiro por dentro, em cada andar.", "Fotografar os quatro lados e preencher o termo de entrega."], conferir: ["Lista de segurança da última prancha toda marcada.", "Orientação de uso, limpeza e manutenção entregue ao cliente."], ferramentas: ["Lista de segurança", "Máquina de fotos"], barras: [], pecas: [] });
  return e;
}

/* ---------------------------------------------------------------- o memorial */
/** O tubo: área (mm²), inércia (mm⁴), módulo resistente elástico e plástico (mm³), raio de giração (mm), peso (kg/m). */
export function secao(c) {
  if (c.ret) { // de pé: a altura maior na vertical; a coluna confere pelo lado fraco
    const [b, h] = c.ret, t = c.parede, A = b * h - (b - 2 * t) * (h - 2 * t), I = (b * h ** 3 - (b - 2 * t) * (h - 2 * t) ** 3) / 12, Im = (h * b ** 3 - (h - 2 * t) * (b - 2 * t) ** 3) / 12;
    return { A, I, Im, W: I / (h / 2), Z: (b * h ** 2 - (b - 2 * t) * (h - 2 * t) ** 2) / 4, r: Math.sqrt(Im / A), peso: pesoDoTubo(c) };
  }
  const D = c.diametro, d = D - 2 * c.parede, A = (Math.PI / 4) * (D ** 2 - d ** 2), I = (Math.PI / 64) * (D ** 4 - d ** 4);
  return { A, I, W: I / (D / 2), Z: (D ** 3 - d ** 3) / 6, r: Math.sqrt(I / A), peso: pesoDoTubo(c) };
}
/** Confere cada travessa (flexão e flecha) e cada coluna (compressão) com o critério dado. */
/** Os tubos comerciais, do mais leve ao mais pesado (diâmetro x parede, mm): para sugerir o primeiro que passa. */
const TUBOS = [[42.4, 2.65], [48.3, 2.65], [48.3, 3], [48.3, 3.35], [48.3, 3.75], [60.3, 3], [60.3, 3.75], [60.3, 4.5], [76.1, 3.75]];
function calcular(m, outro = null) {
  const c = outro || m.criterios, s = secao(c), E = 200000, ga = 1.1, gg = 1.4, gq = 1.5;
  const pisos = m.pecas.filter((p) => ["plataforma", "meio_piso", "rampa_rolos", "roda", "tunel_tela", "rede_v", "cama_parque"].includes(p.tipo)), alturaDe = (p) => p.p[1] + (p.tipo === "cama_parque" ? p.d.altura : 0);
  const vigas = new Map(), reacoes = new Map(), nosDe = [...m.bases.map((k) => ({ x: k.x, z: k.z, h: k.altura, chao: true })), ...(m.montantes || [])];
  /** O vão de verdade de uma travessa: quantos quadros existem entre as duas colunas que chegam ao chão, e o maior trecho dela. */
  const livre = (b) => {
    const emX = Math.abs(b.a[0] - b.b[0]) >= Math.abs(b.a[2] - b.b[2]), e = emX ? "x" : "z", f = emX ? "z" : "x", i = emX ? 0 : 2, o = emX ? 2 : 0, y = b.a[1], u0 = Math.min(b.a[i], b.b[i]), u1 = Math.max(b.a[i], b.b[i]);
    const l = nosDe.filter((k) => Math.abs(k[f] - b.a[o]) < 0.13 && (k.chao ? k.h > y - 0.15 : k.y < y + 0.2 && k.y + k.h > y - 0.2)).sort((p, q) => p[e] - q[e]), dentro = l.filter((k) => k[e] > u0 + 0.12 && k[e] < u1 - 0.12), pts = [u0, ...dentro.map((k) => k[e]), u1], a = a3(Math.max(...pts.slice(1).map((v, k) => v - pts[k])));
    const firme = (k) => k.chao, antes = l.filter((k) => k[e] <= u0 + 0.12), depois = l.filter((k) => k[e] >= u1 - 0.12); let q = dentro.some(firme) ? 1 : dentro.length + 1;
    if (!dentro.some(firme)) { const x0 = antes.reverse(), nx = x0.findIndex(firme), ny = depois.findIndex(firme); const cruzado = (k) => { const c = nosDe.filter((p) => Math.abs(p[e] - k[e]) < 0.13 && (p.chao ? p.h > y - 0.15 : p.y < y + 0.2 && p.y + p.h > y - 0.2)); return c.some((p) => p.chao && p[f] < k[f] + 0.05) && c.some((p) => p.chao && p[f] > k[f] - 0.05); }; q += nx > 0 ? nx : nx < 0 && x0.length && !cruzado(x0[0]) ? 1 : 0; q += ny > 0 ? ny : ny < 0 && depois.length && !cruzado(depois[0]) ? 1 : 0; }
    return { quadros: q, a };
  };
  for (const b of m.barras) {
    if (b.papel !== "travessa" && b.papel !== "inclinada") continue;
    if (b.papel === "travessa" && b.a[1] < 0.16) continue; // deitada no piso: apoia no comprimento todo
    const emX = Math.abs(b.a[0] - b.b[0]) >= Math.abs(b.a[2] - b.b[2]), x0 = Math.min(b.a[0], b.b[0]), x1 = Math.max(b.a[0], b.b[0]), z0 = Math.min(b.a[2], b.b[2]), z1 = Math.max(b.a[2], b.b[2]);
    let faixa = 0;
    for (const p of pisos) {
      const q = p.pegada, y = alturaDe(p);
      if (b.papel === "inclinada" ? p.tipo !== "rampa_rolos" : p.tipo === "rampa_rolos" || Math.abs(y - b.a[1]) > 0.22) continue;
      // o piso apoia metade em cada travessa da beira dele
      const naBeira = emX ? Math.min(Math.abs(b.a[2] - q.z0), Math.abs(b.a[2] - q.z1)) < 0.12 && x1 > q.x0 + 0.1 && x0 < q.x1 - 0.1 : Math.min(Math.abs(b.a[0] - q.x0), Math.abs(b.a[0] - q.x1)) < 0.12 && z1 > q.z0 + 0.1 && z0 < q.z1 - 0.1;
      if (!naBeira) continue;
      const lx = q.x1 - q.x0, lz = q.z1 - q.z0, menor = Math.min(lx, lz, emX ? lz : lx), maior = Math.max(lx, lz);
      if (p.tipo === "rampa_rolos" || p.tipo === "roda") faixa += emX === lx >= lz ? menor / 2 : 0; // apoiam só nas duas laterais
      else faixa += (emX === lx >= lz ? 1 - (menor / maior) ** 2 / 3 : 2 / 3) * (menor / 2); // as quatro bordas, a 45°
    }
    // a inclinada apoia no pé do meio quando existe um
    let L = b.papel === "inclinada" ? Math.abs(b.a[0] - b.b[0]) || Math.abs(b.a[2] - b.b[2]) : b.eixo;
    const meio = [(b.a[0] + b.b[0]) / 2, (b.a[2] + b.b[2]) / 2], ym = (b.a[1] + b.b[1]) / 2;
    if (b.papel === "inclinada" && m.bases.some((k) => Math.hypot(k.x - meio[0], k.z - meio[1]) < 0.15 && k.altura > ym - 0.25)) L /= 2;
    if (b.papel === "travessa") L = livre(b).a || L;
    const g = c.peso * faixa + (s.peso * 9.81) / 1000, q = c.carga * faixa;
    let Md = Math.max(((gg * g + gq * q) * L * L) / 8, faixa ? ((gg * g * L) / 8 + (gq * c.ponto) / 4) * L : (gg * g * L * L) / 8);
    const MRd = (Math.min(s.Z, 1.5 * s.W) * c.fy) / ga / 1e6; let uso = Md / MRd;
    let limite = (L * 1000) / 350, flecha = faixa ? Math.max((5 * (g + q) * (L * 1000) ** 4) / (384 * E * s.I), (c.ponto * 1000 * (L * 1000) ** 3) / (48 * E * s.I)) : (5 * g * (L * 1000) ** 4) / (384 * E * s.I);
    // no trecho suspenso a de baixo, a de cima e os montantes trabalham juntos, como uma viga em quadro: a força passa pelos nós e entorta as duas
    const n = livre(b); if (faixa && n.quadros > 1) { Md *= n.quadros; uso = Md / MRd; flecha *= 1 + 1.6 * (n.quadros - 1); limite *= n.quadros; } const suspensa = n.quadros > 1 ? n.quadros : 0;
    const k = `${b.marca}|${faixa.toFixed(2)}|${L.toFixed(2)}|${suspensa}`, v = { marca: b.marca, onde: b.no, vao: a3(L), faixa: a3(faixa), suspensa, Md, MRd, uso, flecha, limite, passa: uso <= 1 && flecha <= limite, qtd: 1 };
    if (vigas.has(k)) vigas.get(k).qtd++; else vigas.set(k, v);
  }
  for (const p of pisos) {
    const q = p.pegada; let perto = m.bases.filter((k) => k.x >= q.x0 - 0.2 && k.x <= q.x1 + 0.2 && k.z >= q.z0 - 0.2 && k.z <= q.z1 + 0.2 && k.altura >= alturaDe(p) - 0.6);
    const N = (gg * c.peso + gq * c.carga) * (q.x1 - q.x0) * (q.z1 - q.z0) * (p.tipo === "meio_piso" ? 0.5 : 1);
    // piso suspenso: o peso dele desce pelas colunas mais próximas que chegam ao chão
    if (!perto.length) { const cx = (q.x0 + q.x1) / 2, cz = (q.z0 + q.z1) / 2; perto = m.bases.map((k) => [Math.hypot(k.x - cx, k.z - cz), k]).sort((a, b) => a[0] - b[0]).slice(0, 4).map((a) => a[1]); }
    for (const k of perto) reacoes.set(k.eixo, (reacoes.get(k.eixo) || 0) + N / perto.length);
  }
  const colunas = m.bases.map((k) => {
    const lances = m.barras.filter((b) => b.papel === "coluna" && b.no === k.eixo), Lmax = Math.max(0.1, ...lances.map((b) => b.eixo));
    const N = (reacoes.get(k.eixo) || 0) + (gg * k.altura * 3 * s.peso * 9.81) / 1000;
    // NBR 8800: curva única, comprimento de flambagem igual ao lance (nós ligados nas duas direções)
    const Ne = (Math.PI ** 2 * E * (s.Im || s.I)) / (Lmax * 1000) ** 2, l0 = Math.sqrt((s.A * c.fy) / Ne), chi = l0 <= 1.5 ? 0.658 ** (l0 ** 2) : 0.877 / l0 ** 2, NRd = (chi * s.A * c.fy) / ga / 1000;
    return { eixo: k.eixo, lance: a3(Lmax), N, NRd, uso: N / NRd, esbeltez: (Lmax * 1000) / s.r, passa: N <= NRd };
  }).sort((a, b) => b.uso - a.uso);
  const lista = [...vigas.values()].sort((a, b) => Math.max(b.uso, b.flecha / b.limite) - Math.max(a.uso, a.flecha / a.limite));
  const reprovadas = lista.filter((v) => !v.passa).concat(colunas.filter((k) => !k.passa));
  let sugestao = null;
  if (reprovadas.length && !outro && !c.ret) for (const [diametro, parede] of TUBOS) { const k = { ...c, diametro, parede }; if (pesoDoTubo(k) <= pesoDoTubo(c)) continue; if (!calcular(m, k).reprovadas) { sugestao = { diametro, parede }; break; } }
  return { sugestao, secao: s, vigas: lista, colunas, reprovadas: reprovadas.length, maiorUso: Math.max(0, ...lista.map((v) => Math.max(v.uso, v.flecha / v.limite)), ...colunas.map((k) => k.uso)), maiorBase: Math.max(0, ...colunas.map((k) => k.N)), temEstrutura: m.barras.length > 0 };
}
/** O que o memorial NÃO confere (vai escrito na prancha). */
export const NAO_CONFERIDO = [
  "Estabilidade horizontal do conjunto (empurrão, balanço das crianças) e necessidade de contraventamento ou fixação na parede.",
  "Resistência das conexões, dos parafusos e das soldas. No trecho suspenso, a rigidez das ligações entre as travessas e os montantes, que o cálculo supõe firmes.",
  "Fixação das bases e resistência do piso do imóvel.",
  "Cargas dinâmicas da cama elástica, da roda e dos itens pendurados.",
  "Atendimento item a item da NBR 16071 e das exigências do Corpo de Bombeiros e do shopping.",
];
