/* ======================================================================
   O PROJETO DE EXECUÇÃO de uma estrutura do Arquiteto 3D.

   Só cálculo, sem three.js: recebe as peças de um brinquedo sob medida e
   devolve o MODELO DE FÁBRICA dele: a malha de eixos, cada tubo com a
   marca e o corte, as conexões por nó, a base no piso, o plano de corte
   das barras, os materiais, OS PROCESSOS (um a um, da serra à entrega, com
   o que entra em cada um) e o memorial do pré-dimensionamento.

   O QUE É MEDIDO E O QUE É HIPÓTESE. As posições e os vãos vêm do 3D. O
   tubo, o aço, o desconto da conexão e a carga são CRITÉRIOS (CRITERIOS):
   o documento do projeto pode trocar, as pranchas os escrevem como "a
   confirmar". O tubo padrão é o que o dono escolheu (Ø 48,3 × 3,00 mm);
   a estrutura em que ele não basta sai com o primeiro tubo comercial em
   que tudo passa, e a folha diz por quê. O corte vai até a face da
   coluna, medida ponta por ponta. A
   conta confere travessa e coluna, uma a uma; a estabilidade do conjunto,
   as conexões e a fixação ficam para o engenheiro responsável (CREA/ART),
   e as pranchas dizem isso.
   ====================================================================== */

import { BLOCOS_DO_MUNDO } from "./mundo.js";
import { PELES } from "./peles.js";
import { AVISO_MECANICO, circuitoDe, ligacoesDe, mecanismosDe, percursoDaEnergia, vidaDoModulo } from "./circuito.js";
import { AVISO_ESCULTURAL, MATERIAIS, MUNDO, bolinhasDe, cadastroDe, cavaletesDe, fichaDaPeca, quemCarrega } from "./materiais.js";

export const CRITERIOS = {
  diametro: 48.3, // mm, o tubo sem a espuma
  parede: 3, // mm, o padrão da fábrica; onde a conta pede mais, vale o primeiro tubo comercial em que tudo passa (modeloDaEstrutura)
  fy: 230, // MPa
  barra: 6, // m, a barra comercial
  serra: 3, // mm, o que a serra come
  desconto: 0, // mm por ponta, do eixo do nó até onde o tubo começa. 0: a medida exata, a face da coluna em que ele encosta (pontaDe)
  carga: 3, // kN/m² de gente nos pisos
  peso: 0.35, // kN/m² do piso com a espuma
  ponto: 1.5, // kN, uma pessoa pesada no meio da travessa
  piso: 15, // mm, o painel do piso
  dinamico: 1.5, // vezes o peso da peça que gira (partida, freio e balanço)
};
export const NOMES_DOS_CRITERIOS = {
  diametro: ["Diâmetro do tubo", "mm"], parede: ["Parede do tubo", "mm"], fy: ["Escoamento do aço (fy)", "MPa"], barra: ["Barra comercial", "m"],
  serra: ["Perda da serra", "mm"], desconto: ["Recuo da travessa, por ponta", "mm"], carga: ["Carga de uso nos pisos", "kN/m²"],
  peso: ["Peso do piso com espuma", "kN/m²"], ponto: ["Carga concentrada", "kN"], piso: ["Espessura do painel do piso", "mm"],
  dinamico: ["Majoração da peça que gira", "×"],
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
  cama_parque: ["L", "Cama elástica do parque", "chao", "un"], parede_cama: ["L", "Cama de parede inclinada", "chao", "un"], cama_rampa: ["L", "Trampolim inclinado", "chao", "un"], cesta_parque: ["Q", "Cesta com o telão do Swish Arena", "brincadeiras", "un"], fosso_espuma: ["B", "Piscina de cubos de espuma", "chao", "un"], bolas_parque: ["B", "Piscina de bolinhas da chegada", "chao", "un"],
  prova_ninja: ["W", "Prova ninja pendurada", "brincadeiras", "un"], wipeout: ["W", "Wipe Out (motor e braços)", "brincadeiras", "un"], trave_duelo: ["O", "Trave do duelo", "brincadeiras", "un"], tronco: ["O", "Tronco de equilíbrio", "brincadeiras", "un"], barra_radical: ["W", "Barra de macaco", "brincadeiras", "un"], trilho_tirolesa: ["W", "Trilho da tirolesa com carrinho", "brincadeiras", "un"],
  degrau_pulo: ["D", "Plataforma do pulo", "chao", "un"], rampa_parque: ["S", "Escorregador com degraus", "descidas", "un"], escada_parque: ["D", "Escada da entrada", "chao", "un"], paredao_cama: ["L", "Paredão de camas inclinadas", "chao", "un"], ponte_espuma: ["O", "Ponte de espuma", "brincadeiras", "un"], painel_macio: ["N", "Painel estofado da beira", "acabamento", "m2"], capa_poste: ["O", "Capa de espuma do poste", "acabamento", "un"], trapezio: ["W", "Trapézio com cordas", "brincadeiras", "un"], saia_parque: ["N", "Saia do piso elevado", "acabamento", "m2"], escalada: ["W", "Parede de escalada", "brincadeiras", "m2"],
  roda: ["W", "Roda de ripas", "brincadeiras", "un"], ondas: ["W", "Ondas de rede", "brincadeiras", "un"], colmeia: ["W", "Colmeia", "brincadeiras", "un"], led: ["X", "Fita de LED", "acabamento", "un"],
};
/** As peças compridas do parque: a medida e a pegada são comprimento × largura. */
const COMPRIDAS = ["prova_ninja", "trave_duelo", "barra_radical", "trilho_tirolesa", "ponte_espuma", "trapezio"];
/** As peças de sempre estão em FABRICA; as do mundo (e as que ainda não têm cadastro) vêm de materiais.js. */
const daFabrica = (tipo, d) => { if (FABRICA[tipo]) return FABRICA[tipo]; const c = cadastroDe(tipo, d); return [c.letra, c.nome, c.processo, "un"]; };
/** As do mundo que correm ao longo de z: a medida é largura × comprimento, com o topo atrás. */
const DESCEM = { escorregador_largo: (d) => d.comprimento, escada_colorida: (d) => d.comprimento, pista_boia: (d) => d.comprimento + d.freio, passagem: (d) => d.comprimento };
/** As que têm o comprimento em x e a largura em z. */
const DEITADAS = ["lagarta", "tunel_fitas"], EM_LINHA = ["gradil", "varal"];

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
  if (tipo === "tubo_curvo") return `Ø ${t(d.diametro)} · em ${t(d.largura)} × ${t(d.profundidade)} · altura ${t(d.altura)}`;
  if (tipo === "escorregador_largo") return `${t(d.largura)} × ${t(d.comprimento)} · altura ${t(d.altura)} · ${Math.round(d.pistas)} pista${d.pistas > 1 ? "s" : ""}`;
  if (tipo === "pista_boia") return `${t(d.largura)} × ${t(d.comprimento)} + freio de ${t(d.freio)} · altura ${t(d.altura)}`;
  if (tipo === "escada_colorida") { const n = Math.max(2, Math.round(d.altura / 0.27)); return `${t(d.largura)} × ${t(d.comprimento)} · altura ${t(d.altura)} · ${n} degraus de ${t(d.altura / n)}`; }
  if (tipo === "rede_suspensa") return `${t(d.largura)} × ${t(d.profundidade)} · barriga de ${t(d.flecha)}`;
  if (tipo === "vulcao") return `Ø ${t(d.diametro)} na base · Ø ${t(d.topo)} no topo · altura ${t(d.altura)}`;
  if (tipo === "tunel_giro") return `${t(d.largura)} × ${t(d.profundidade)} × ${t(d.altura)} · boca Ø ${t(d.diametro)}`;
  if (DEITADAS.includes(tipo)) return `${t(d.comprimento)} × ${t(d.largura)} × ${t(d.altura)}`;
  if (tipo === "passagem") return `vão de ${t(d.largura)} × ${t(d.altura)} · comprimento ${t(d.comprimento)}`;
  if (tipo === "nave_chuva") return `Ø ${t(d.diametro)} · galeria Ø ${t(d.galeria * 2)} · topo a ${t(d.altura)}`;
  if (tipo === "colunas_curvas") return `${Math.round(d.quantidade)} un · altura ${t(d.altura)}`;
  if (!FABRICA[tipo] && d.diametro && d.largura && d.profundidade) return `Ø ${t(d.diametro)} · em ${t(d.largura)} × ${t(d.profundidade)} · altura ${t(d.altura)}`;
  if (d.diametro && d.altura && !d.largura && !d.comprimento) return `Ø ${t(d.diametro)} × ${t(d.altura)}`;
  if (d.diametro && !d.altura && !d.largura && !d.comprimento && !d.profundidade) return `Ø ${t(d.diametro)}`;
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
  if (["disco", "argola", "wipeout"].includes(pc.tipo) || (pc.d.diametro && !pc.d.largura && !pc.d.comprimento && !pc.d.profundidade)) { const R = pc.d.diametro / 2; return { x0: pc.p[0] - R, x1: pc.p[0] + R, z0: pc.p[2] - R, z1: pc.p[2] + R }; }
  const d = EM_LINHA.includes(pc.tipo) ? { largura: pc.d.largura ?? pc.d.comprimento, profundidade: 0.06 } : !FABRICA[pc.tipo] && pc.d.comprimento && pc.d.diametro ? { largura: pc.d.comprimento, profundidade: pc.d.diametro } : pc.d.raio1 ? { largura: 2 * pc.d.raio1, profundidade: 2 * pc.d.raio1 } : DESCEM[pc.tipo] ? { largura: pc.d.largura, profundidade: DESCEM[pc.tipo](pc.d) } : DEITADAS.includes(pc.tipo) ? { largura: pc.d.comprimento, profundidade: pc.d.largura } : !FABRICA[pc.tipo] && pc.d.comprimento && pc.d.largura && !pc.d.profundidade ? { largura: pc.d.largura, profundidade: pc.d.comprimento } : COMPRIDAS.includes(pc.tipo) ? { largura: pc.d.comprimento, profundidade: pc.d.largura } : pc.tipo === "tunel_tela" || pc.tipo === "tronco" ? { largura: pc.d.comprimento, profundidade: pc.d.diametro } : pc.tipo === "rede_v" || pc.tipo === "escorregador_onda" ? { largura: pc.d.comprimento, profundidade: pc.d.largura } : pc.tipo === "onda" ? { largura: pc.d.comprimento, profundidade: pc.d.largura } : pc.d, l = (d.largura ?? d.comprimento ?? d.diametro ?? 0.2) / 2, p = (d.profundidade ?? (pc.tipo === "rampa_rolos" || pc.tipo === "escorregador" ? d.largura : d.espessura) ?? 0.1) / 2;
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
  const m = montarModelo(est, criterios), s = m.calculo.sugestao, escolhido = criterios && (criterios.diametro || criterios.parede);
  if (!s || est.tubo || escolhido) return m; // passou, ou quem escolheu o tubo foi a fábrica: aí a folha avisa e não troca
  const n = montarModelo(est, { ...criterios, ...s }), pior = m.calculo.vigas.filter((v) => !v.passa)[0];
  n.tuboTrocado = { padrao: nomeDoTubo(m.criterios), reforcar: m.calculo.vigas.reduce((t, v) => t + (v.passa ? 0 : v.qtd), 0) + m.calculo.colunas.filter((k) => !k.passa).length, onde: pior ? pior.onde : "", uso: m.calculo.maiorUso };
  return n;
}
/** Quanto a travessa recua numa ponta, em mm: do eixo do nó até a face da coluna (ou da travessa que ela encontra). */
function pontaDe(c, colunas, [x, y, z], emX) {
  if (c.desconto) return c.desconto;
  if (!c.ret) return Math.round(c.diametro / 2);
  const naColuna = colunas.some((p) => Math.hypot(p.p[0] - x, p.p[2] - z) < 0.06 && p.p[1] < y + 0.05 && p.p[1] + p.d.altura > y - 0.1);
  return c.ret[naColuna && !emX ? 1 : 0] / 2; // a coluna tem o lado maior na profundidade; a travessa deitada, sempre o menor
}
/** O recuo escrito: "24 mm" no tubo redondo, "30 ou 40 mm" no retangular (depende do lado da coluna). */
export const recuoDe = (c) => (c.desconto ? `${br(c.desconto, 0)} mm` : c.ret ? `${br(c.ret[0] / 2, 0)} ou ${br(c.ret[1] / 2, 0)} mm` : `${Math.round(c.diametro / 2)} mm`);
function montarModelo(est, criterios) {
  const c = { ...CRITERIOS, ...(criterios || {}), ...(est.tubo ? { ret: est.tubo.ret, parede: est.tubo.paredes[0] } : {}) };
  const pecas = est.pecas.map((p) => ({ ...p, r: p.r || 0 }));
  const colunas = pecas.filter((p) => p.tipo === "coluna");
  let barrasDe = pecas.filter((p) => p.tipo === "barra");
  if (!barrasDe.length && colunas.length) barrasDe = travessasDosPisos(pecas, colunas);
  const mods = est.modulos || [], mundo = !!mods.length && mods.every((m) => BLOCOS_DO_MUNDO[m.tipo]), dentroDe = (x, z) => mods.findIndex((m) => x > m.x0 - 0.02 && x < m.x1 + 0.02 && z > m.z0 - 0.02 && z < m.z1 + 0.02);
  const longeDe = (m, x, z) => Math.hypot(Math.max(m.x0 - x, 0, x - m.x1), Math.max(m.z0 - z, 0, z - m.z1));
  /** O bloco da peça: o que a contém; a que sai um pouco para fora (o portal, em cima da borda) é do bloco mais perto. */
  const maisPerto = (x, z) => { const i = dentroDe(x, z); if (i >= 0) return i; let r = -1, d = 0.9; mods.forEach((m, k) => { const q = longeDe(m, x, z); if (q < d) { d = q; r = k; } }); return r; };
  /* De quem é cada tubo do mundo. O pé e a travessa em cima da divisa de dois blocos são de quem tem travessa chegando neles, não do primeiro da lista. */
  const donoDe = new Map(); if (mundo) {
    const cand = (x, z) => mods.map((m, i) => (longeDe(m, x, z) < 0.12 ? i : -1)).filter((i) => i >= 0), T = barrasDe.map((p) => { const m = p.d.comprimento / 2, dx = Math.cos(p.r * RAD) * m, dz = -Math.sin(p.r * RAD) * m; return { p, y: p.p[1], pontas: [[p.p[0] - dx, p.p[2] - dz], [p.p[0] + dx, p.p[2] + dz]], c: cand(p.p[0], p.p[2]) }; }), toca = (t, x, z) => t.pontas.some((q) => Math.hypot(q[0] - x, q[1] - z) < 0.1);
    for (const t of T) t.dono = t.c.length === 1 ? t.c[0] : -1; const certas = T.filter((t) => t.dono >= 0), quem = ([x, z], y) => new Set(certas.filter((t) => Math.abs(t.y - y) < 0.2 && toca(t, x, z)).map((t) => t.dono));
    for (const t of T.filter((t) => t.dono < 0)) { const [A, B] = t.pontas.map((q) => quem(q, t.y)), k = t.c.find((i) => A.has(i) && B.has(i)); t.dono = k ?? maisPerto(t.p.p[0], t.p.p[2]); }
    for (const t of T) donoDe.set(t.p, t.dono); for (const p of colunas) { const n = cand(p.p[0], p.p[2]).map((k) => [k, T.filter((t) => t.dono === k && toca(t, p.p[0], p.p[2])).length]).sort((a, b) => b[1] - a[1]); donoDe.set(p, n.length && n[0][1] ? n[0][0] : maisPerto(p.p[0], p.p[2])); }
  }
  // no mundo cada brinquedo tem a estrutura dele: os eixos são a malha dos módulos e o pé leva o número do bloco (3.1, 3.2...)
  const chao = mundo && est.nx && est.ocupacao && est.ocupacao.chao[0], linhasDe = (a, b, n) => Array.from({ length: n + 1 }, (_, i) => a3(a + ((b - a) * i) / n));
  const eixosX = (chao ? linhasDe(chao.x0, chao.x1, est.nx) : juntarValores(colunas.map((p) => p.p[0]), 0.2)).map((x, i) => ({ nome: letra(i), x }));
  const eixosZ = (chao ? linhasDe(chao.z0, chao.z1, est.nz) : juntarValores(colunas.map((p) => p.p[2]), 0.2)).map((z, i) => ({ nome: String(i + 1), z }));
  const pes = mundo ? mods.flatMap((_, i) => colunas.filter((p) => donoDe.get(p) === i).sort((a, b) => a.p[2] - b.p[2] || a.p[0] - b.p[0]).map((p, k) => ({ x: p.p[0], z: p.p[2], nome: `${i + 1}.${k + 1}` }))) : [];
  const eixo = (x, z) => {
    if (pes.length) return pes.reduce((m, p) => (Math.hypot(p.x - x, p.z - z) < Math.hypot(m.x - x, m.z - z) ? p : m), pes[0]).nome;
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
    if (!mundo) for (const y of lances) { const e = a3(y); if (e > cortes[cortes.length - 1] + 0.5 && topo - e > 0.3) cortes.push(e); }
    cortes.push(a3(topo));
    for (let i = 0; i < cortes.length - 1; i++) {
      const a = cortes[i], b = cortes[i + 1];
      barras.push({ papel: topo - p.p[1] < 0.35 ? "pe" : "coluna", a: [p.p[0], a, p.p[2]], b: [p.p[0], b, p.p[2]], eixo: a3(b - a), corte: a3(b - a), dia: p.d.diametro, cor: p.cor, lance: i, bloco: donoDe.get(p), no: eixo(p.p[0], p.p[2]) });
    }
  }
  for (const p of barrasDe) {
    const m = p.d.comprimento / 2, dx = Math.cos(p.r * RAD) * m, dz = -Math.sin(p.r * RAD) * m, y = a3(p.p[1] + p.d.diametro / 2);
    const a = [a3(p.p[0] - dx), y, a3(p.p[2] - dz)], b = [a3(p.p[0] + dx), y, a3(p.p[2] + dz)], emX = Math.abs(dx) >= Math.abs(dz);
    barras.push({ papel: "travessa", a, b, eixo: a3(p.d.comprimento), corte: a3(p.d.comprimento - (pontaDe(c, colunas, a, emX) + pontaDe(c, colunas, b, emX)) / 1000), dia: p.d.diametro, cor: p.cor, lance: lanceDe(y), bloco: donoDe.get(p), no: `${eixo(a[0], a[2])}–${eixo(b[0], b[2])}`, y });
  }
  for (const p of pecas.filter((x) => x.tipo === "rampa_rolos")) {
    const c2 = Math.cos(p.r * RAD), s2 = Math.sin(p.r * RAD), dia = 0.1, L = p.d.comprimento, H = p.d.altura;
    for (const lz of [-p.d.largura / 2, p.d.largura / 2]) {
      const pt = (lx, y) => [a3(p.p[0] + lx * c2 + lz * s2), a3(p.p[1] + y + dia / 2), a3(p.p[2] - lx * s2 + lz * c2)];
      const a = pt(-L / 2, H), b = pt(L / 2, 0), e = a3(Math.hypot(L, H));
      barras.push({ papel: "inclinada", a, b, eixo: e, corte: a3(e - (2 * pontaDe(c, [], a, true)) / 1000), dia, cor: p.cor, lance: lanceDe(a[1]), no: `${eixo(a[0], a[2])}–${eixo(b[0], b[2])}` });
    }
  }
  /* as marcas dos tubos: um corte, uma marca */
  const LETRA_DO_PAPEL = { coluna: "C", pe: "F", travessa: "T", inclinada: "I" };
  for (const papel of Object.keys(LETRA_DO_PAPEL)) {
    const doPapel = barras.filter((b) => b.papel === papel), cortes = [...new Set(doPapel.map((b) => mm(b.corte)))].sort((a, b) => b - a);
    for (const b of doPapel) b.marca = LETRA_DO_PAPEL[papel] + (cortes.indexOf(mm(b.corte)) + 1);
  }
  barras.forEach((b, i) => { b.id = "b" + i; b.bloco = b.bloco ?? maisPerto((b.a[0] + b.b[0]) / 2, (b.a[2] + b.b[2]) / 2); });

  /* as outras peças, com a marca e o módulo onde ficam */
  // a altura do andar de cada brinquedo é a da chapa em que se pisa: numa pista curta ela fica mais baixa que o andar do conjunto
  const pisoDe = (x) => { const l = est.pecas.filter((p) => p.tipo === "plataforma" && p.p[0] > x.x0 && p.p[0] < x.x1 && p.p[2] > x.z0 && p.p[2] < x.z1).map((p) => p.p[1] + (p.d.espessura || 0.05)); return l.length && (x.lv || [0])[0] > 1 ? [a3(Math.max(...l))] : x.lv; };
  const modulos = mundo ? mods.map((x, i) => ({ ...x, lv: pisoDe(x), vida: vidaDoModulo(est, i) })) : mods;
  const outras = pecas.filter((p) => !["coluna", "barra"].includes(p.tipo));
  const porLetra = new Map();
  const saida = outras.map((p, i) => {
    const [L, nome, processo, unidade] = daFabrica(p.tipo, p.d), medida = medidaDaPeca(p), novo = !FABRICA[p.tipo];
    if (!porLetra.has(L)) porLetra.set(L, []);
    const chaves = porLetra.get(L), k = p.tipo + "|" + medida;
    if (!chaves.includes(k)) chaves.push(k);
    const b = mundo && (p.tipo === "caixa_areia" || !["borda", "cerco", "encher", "base"].includes(processo)) ? maisPerto(p.p[0], p.p[2]) : -1, m = mundo ? modulos[b] : modulos.find((x) => p.p[0] >= x.x0 - 0.02 && p.p[0] <= x.x1 + 0.02 && p.p[2] >= x.z0 - 0.3 && p.p[2] <= x.z1 + 0.6);
    return { ...p, id: "p" + i, marca: L + (chaves.indexOf(k) + 1), nome, medida, processo, unidade, area: unidade === "m2" ? a3(areaDaPeca(p)) : 0, modulo: m ? m.nome : "", bloco: b, pegada: pegada(p), ficha: fichaDaPeca({ tipo: p.tipo, d: p.d, marca: L, mundo: novo }) };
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
  const m = { eixosX, eixosZ, barras, pecas: saida, nos: listaNos, conexoes, bases, montantes: colunas.filter((p) => p.p[1] >= 0.2).map((p) => ({ x: p.p[0], z: p.p[2], y: p.p[1], h: p.d.altura })), suspensas: [...new Set(colunas.filter((p) => p.p[1] >= 0.2).map((p) => eixo(p.p[0], p.p[2])))].filter((e) => !bases.some((b) => b.eixo === e)), lances, modulos, caixa, criterios: c, titulo: est.titulo || "Estrutura", regras: est.regras || [], mundo, malha: chao ? { x0: chao.x0, x1: chao.x1, z0: chao.z0, z1: chao.z1, nx: est.nx, nz: est.nz } : null };
  m.esculturais = [...new Set(saida.filter((p) => p.ficha.escultural).map((p) => p.nome))];
  if (mundo) { m.ligacoes = ligacoesDe(est); m.circuito = circuitoDe(est); m.mecanismos = mecanismosDe(est); m.energia = percursoDaEnergia(est, caixa); m.cargas = cargasProprias(m); }
  // a pele por fora: o peso dela na estrutura e as duas alturas, a do tubo e a do ponto mais alto da fachada
  m.fachada = cargasDaFachada(m); m.alturas = alturasDasPecas(pecas, caixa.h);
  // o tubo retangular do parque: a medida é a da fábrica e a parede é a primeira em que tudo passa
  if (est.tubo) for (const parede of est.tubo.paredes) { c.parede = parede; if (!calcular(m, { ...c }).reprovadas) break; }
  m.corte = planoDeCorte(barras, c);
  m.materiais = materiais(m);
  m.etapas = mundo ? processosDoMundo(m) : processos(m);
  m.peso = { estrutura: Math.round(m.corte.metros * pesoDoTubo(c)), pecas: Math.round(saida.filter((p) => p.ficha.material !== "bolinhas" && p.ficha.material !== "areia").reduce((s, p) => s + p.ficha.peso, 0)) };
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
    for (const n of m.conexoes) por("Estrutura", `Conexão: ${n.nome}`, n.qtd, "un", c.ret ? "modelo da conexão a confirmar" : `para tubo Ø ${br(c.diametro, 1)} mm; modelo a confirmar`);
    por("Estrutura", c.ret ? "Sapata de aço da coluna" : "Base de coluna", m.bases.length, "un", c.ret ? "150 × 150 × 8 mm, 4 furos; fixação a confirmar" : "fixação no piso a confirmar");
    por("Acabamento", c.ret ? `Espuma com capa para tubo ${c.ret[0]} × ${c.ret[1]}` : `Espuma tubular para tubo Ø ${br(c.diametro, 1)} mm`, Math.ceil(tubo * 1.05), "m", "com 5% de perda");
  }
  const grupos = { pisos: "Pisos", redes: "Redes e painéis", brincadeiras: "Brincadeiras", descidas: "Descidas", chao: "Piscinas, camas e degraus", acabamento: "Acabamento", fachada: "Fachada escultural", base: "Pisos", borda: "Borda e entrada", casca: "Formas e cascas", ligacao: "Ligações do circuito alto", guarda: "Subidas, redes e guarda-corpos", cerco: "Borda e entrada", soltos: "Brinquedos do mar", eletrica: "Elétrica", encher: "Recheio" };
  const mapa = new Map();
  for (const p of m.pecas) { if (!mapa.has(p.marca)) mapa.set(p.marca, { ...p, qtd: 0, soma: 0 }); const x = mapa.get(p.marca); x.qtd++; x.soma += p.area; }
  for (const p of [...mapa.values()].sort((a, b) => a.marca.localeCompare(b.marca, "pt-BR", { numeric: true }))) por(grupos[p.processo] || "Outros", `${p.marca} · ${p.nome} · ${p.medida} cm`, p.qtd, "un", p.soma ? `${br(p.soma)} m²` : "");
  if (m.mundo) for (const i of insumos(m)) por("Insumos (estimativa)", i.nome, i.qtd, i.unidade, i.obs);
  return linhas;
}
/** O que comprar de cada material, pela superfície e pelo volume das peças: [{ nome, qtd, unidade, obs }]. */
export function insumos(m) {
  const soma = (k, f) => m.pecas.filter((p) => p.ficha.material === k).reduce((s, p) => s + f(p), 0), area = (k) => soma(k, (p) => p.ficha.superficie), vol = (k) => soma(k, (p) => p.ficha.volume), l = [], por = (nome, v, unidade, obs, dez = 0) => { if (v > 0) l.push({ nome, qtd: dez ? Math.ceil(v / dez) * dez : Math.ceil(v), unidade, obs }); };
  const F = area("fibra"), P = area("painel"), E = vol("espuma"); por("Manta de fibra de vidro 450 g/m²", F * 5 * 1.1, "m²", "5 camadas e 10% de perda", 5); por("Resina de laminação", F * 5.6 * 1.1, "kg", "resina com retardante de chama", 5); por("Gel coat nas cores do projeto", F * 0.7, "kg", "uma demão de 0,5 mm");
  por("Chapa de 18 mm (compensado naval ou PEAD)", (area("chapa") * 1.3) / 3.52, "chapas de 2,20 × 1,60 m", "com 30% de recorte"); por("Compensado de 15 mm dos pisos e degraus", (P * 1.15) / 3.52, "chapas de 2,20 × 1,60 m", "com 15% de recorte"); por("Espuma D33", E * 1.1, "m³", "com 10% de perda");
  por("Capa vinílica com laudo", (E * 10 + P * 1.2) * 1.1, "m²", "peças de espuma e pisos", 5); por("Lona vinílica", area("lona") * 1.15, "m²", "saias, túnel e teto"); por("Rede de proteção", area("rede") * 1.15, "m²", "malha de 4,5 cm"); por("Rede de corda de 12 mm", area("corda") * 1.1, "m²", "malha de 10 cm");
  por("Cavaletes de tubo das descidas", m.pecas.reduce((s, p) => s + p.ficha.cavaletes, 0), "un", "quadro de tubo 60 × 80 com sapata"); por("Guarda-corpo de tubo", soma("tubo", (p) => p.d.largura || p.d.comprimento || 0), "m", "corrimão a 95 cm"); por("Pontos de elétrica com DR", soma("eletrica", () => 1), "un", "tomada fora do mar");
  for (const p of m.pecas.filter((x) => x.tipo === "mar_bolinhas")) { const cs = String(p.texto || "").split(" ").filter(Boolean), n = bolinhasDe(p.d); por("Bolinhas de 7 cm", n * 1.05, "un", `${cs.length || 1} cores em partes iguais; 5% de reserva`, 500); }
  por("Areia lavada", soma("areia", (p) => p.ficha.peso), "kg", "conferir o peso no piso do imóvel", 50); return l;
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
  por("fabrica", "Brinquedos e estofados", { vazio: !brinca.length, desenho: "lista", texto: `${nItens(brinca)}: ${nomesDe(brinca, 5)}.`,
    fazer: ["Separar ou produzir cada item na medida da lista.", "Conferir a cor de cada um com o quadro de cores."], conferir: ["Medida, cor e quantidade por marca.", "Fibra e plástico sem trinca, estofado sem costura aberta."], ferramentas: ["Trena", "Quadro de cores"], pecas: ids(brinca) });
  const cara = do_("fachada"); por("fabrica", "Fachada escultural", { vazio: !cara.length, desenho: "chapas", texto: `${nItens(cara)}: ${nomesDe(cara, 4)}.`,
    fazer: ["Recortar cada painel na CNC pelo contorno da folha, já com o vão da janela.", "Colar os relevos de espuma, arredondar as quinas (5 mm ou mais) e pintar com tinta atóxica.", "Laminar a escultura em fibra sobre o quadro de tubo dela.", "Montar na bancada o que gira, balança ou acende e deixar funcionando 24 horas."], conferir: ["Cada parte passa na porta do local (medir antes).", "Os painéis vizinhos fecham na prova, sem fresta que prenda dedo.", "O que se mexe para com a mão, sem força e sem beliscar."], ferramentas: ["Router CNC", "Tupia", "Cabine de pintura"], pecas: ids(cara) });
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
  const teloes = do_("brincadeiras").filter((p) => p.tipo === "cesta_parque"), brinc = do_("brincadeiras").filter((p) => p.tipo !== "cesta_parque");
  por("montagem", temTubo ? "Brincadeiras dentro dos módulos" : "Brincadeiras", { desenho: "iso", vazio: !brinc.length, texto: nItens(brinc, temTubo ? ", módulo a módulo." : "."), fazer: ["Montar de baixo para cima e do fundo para a frente.", "Prender os itens pendurados só em travessa, nunca na rede."], conferir: ["Cada item puxado com força não sai do lugar.", "Nenhum ponto de aperto ou de laço."], ferramentas: ["Parafusadeira", "Abraçadeiras", "Chaves"], pecas: ids(brinc) });
  por("montagem", "Telões do Swish Arena", { desenho: "iso", vazio: !teloes.length, texto: `${teloes.length} ${teloes.length > 1 ? "telões, cada um com o seu aro" : "telão, com o aro"}.`, fazer: ["Prender as duas colunas atrás da parede inclinada e pendurar a tela nelas, com o cabo de segurança.", "Deixar um ponto de energia com DR atrás de cada tela, fora do alcance das crianças.", "Ligar o jogo e prender o aro no meio da cesta que aparece na tela."], conferir: ["Visto da cama, o aro de ferro cobre o aro desenhado no jogo.", "O aro puxado para baixo com força não encosta na tela.", "Nenhum fio, parafuso ou quina ao alcance de quem pula."], ferramentas: ["Nível a laser", "Parafusadeira", "Multímetro", "Escada"], pecas: ids(teloes) });
  por("montagem", "Escorregadores e tobogãs", { desenho: "iso", vazio: !do_("descidas").length, texto: `${qtd(do_("descidas"))} ${qtd(do_("descidas")) > 1 ? "descidas" : "descida"}.`, fazer: ["Montar os segmentos no chão e conferir as emendas por dentro.", "Erguer e prender a boca no andar de saída; depois, os apoios.", "Descer um peso de prova antes de liberar."], conferir: ["Emendas lisas por dentro, no sentido da descida.", "Saída livre, sem degrau nem obstáculo na frente."], ferramentas: ["Talha ou guincho manual", "Chaves", "Escada"], pecas: ids(do_("descidas")) });
  por("montagem", "Redes e painéis", { desenho: "iso", vazio: !do_("redes").length, texto: `${qtd(do_("redes"))} fechamentos.`, fazer: ["Fechar primeiro os andares altos, sempre de dentro para fora.", "Esticar a rede por igual e amarrar em toda a volta, a cada 15 a 20 cm."], conferir: ["Nenhum lado aberto acima de 60 cm de altura.", "A rede não cede mais que um palmo com o empurrão de um adulto."], ferramentas: ["Agulha de rede", "Abraçadeiras", "Alicate"], pecas: ids(do_("redes")) });
  por("montagem", "Piscinas, camas e degraus", { desenho: "iso", vazio: !do_("chao").length, texto: nItens(do_("chao"), " no chão."), fazer: ["Montar as bordas estofadas e só depois encher a piscina.", "Montar as camas elásticas com a proteção das molas."], conferir: ["Molas cobertas em toda a volta.", "Os degraus não escorregam."], ferramentas: ["Puxador de mola", "Trena"], pecas: ids(do_("chao")) });
  por("montagem", "Fachada escultural", { desenho: "iso", vazio: !cara.length, texto: nItens(cara, ", de baixo para cima; a escultura por último."), fazer: ["Encostar cada painel na face de fora das colunas e prender com abraçadeira nas duas colunas e na travessa.", "Vestir as capas de coluna e fechar o zíper por trás.", "Erguer a escultura com talha, prender o quadro dela nas travessas dos quatro lados e passar o cabo de segurança.", "Ligar motores e luzes em baixa tensão, com a caixa fora do alcance das crianças."], conferir: ["A rede de segurança continua inteira por trás de cada janela.", "Entrada e saída do escorregador livres.", "Nada balança com o empurrão de um adulto.", "Sprinkler, luminária e duto livres acima dela.", "Fixação da escultura conferida pelo engenheiro responsável."], ferramentas: ["Talha ou guincho manual", "Parafusadeira", "Abraçadeiras", "Andaime e cinto"], pecas: ids(cara) });
  por("montagem", "Acabamento e cores", { desenho: "iso", vazio: !do_("acabamento").length && !temTubo, texto: temTubo ? "Espuma nos tubos, saias, testeiras e luz." : "Saias, testeiras e luz.", fazer: ["Cobrir com espuma e capa todo tubo ao alcance das crianças.", "Fixar saias, testeiras e placas.", "Pôr a placa de regras de uso e de idade."], conferir: ["Nenhum tubo, parafuso ou ponta aparente.", "Cores iguais às do projeto aprovado."], ferramentas: ["Abraçadeiras", "Estilete", "Parafusadeira"], pecas: ids(do_("acabamento")) });
  por("montagem", "Conferência final e entrega", { desenho: "iso", texto: "Tudo no lugar, conferido item a item antes de liberar para o público.", fazer: ["Reapertar todas as conexões e marcar cada uma.", "Percorrer o brinquedo inteiro por dentro, em cada andar.", "Fotografar os quatro lados e preencher o termo de entrega."], conferir: ["Lista de segurança da última prancha toda marcada.", "Orientação de uso, limpeza e manutenção entregue ao cliente."], ferramentas: ["Lista de segurança", "Máquina de fotos"], barras: [], pecas: [] });
  return e;
}

/** "2 × piso, 1 × robô e mais 3": as peças juntas pelo nome, para o texto de uma etapa. */
const nomesDe = (l, n = 4) => { const q = new Map(); for (const p of l) q.set(p.nome, (q.get(p.nome) || 0) + 1); const k = [...q]; return k.slice(0, n).map(([t, v]) => `${v} × ${t.toLowerCase().replace(" em s", " em S")}`).join(", ") + (k.length > n ? ` e mais ${k.length - n}` : ""); };
/** O mundo de bolinhas: borda e base, a estrutura de cada bloco, os pisos, as formas, os brinquedos, a luz e, por último, as bolinhas. */
function processosDoMundo(m) {
  const e = [], c = m.criterios, ids = (l) => l.map((x) => x.id), do_ = (...k) => m.pecas.filter((p) => k.includes(p.processo)), de = (mat) => m.pecas.filter((p) => p.ficha.material === mat && p.processo !== "encher"), n = (l, um, dois) => `${l.length} ${l.length === 1 ? um : dois}`, kg = (l) => l.reduce((s, p) => s + p.ficha.peso, 0);
  const por = (fase, titulo, x) => { if (x.vazio) return; delete x.vazio; e.push({ codigo: (fase === "fabrica" ? "F" : "M") + (e.filter((y) => y.fase === fase).length + 1), fase, titulo, texto: "", fazer: [], conferir: [], ferramentas: [], barras: [], pecas: [], ...x }); }, tem = m.barras.length > 0;
  const nomes = nomesDe, avisa = (l) => (l.some((p) => p.ficha.escultural) ? [AVISO_ESCULTURAL] : []);
  /* ------ na fábrica: um material de cada vez */
  por("fabrica", "Corte dos tubos", { vazio: !tem, desenho: "corte", texto: `${m.barras.length} peças em ${m.corte.barras} barras de ${br(c.barra, 0)} m, com ${Math.round(m.corte.aproveitamento * 100)}% de aproveitamento.`, fazer: [`Conferir o tubo recebido: ${nomeDoTubo(c)}.`, "Cortar na ordem do plano, da peça maior para a menor.", "Marcar cada peça na hora (C1, T2...) a 10 cm da ponta."], conferir: ["Comprimento com tolerância de ± 1 mm.", "Corte no esquadro (90°)."], ferramentas: ["Serra de fita ou policorte", "Trena", "Esquadro"], barras: ids(m.barras) });
  por("fabrica", "Solda, sapatas e pintura", { vazio: !tem, desenho: "conexoes", texto: `${n(m.bases, "pé", "pés")} com sapata e ${n(m.nos, "nó", "nós")} de travessa.`, fazer: ["Soldar a sapata de 150 × 150 × 8 mm no pé e a chapa de topo em cada ponta de travessa.", "Furar em gabarito, tirar a rebarba e pintar a pó.", "Montar uma mesa de prova antes de liberar o lote."], conferir: ["A travessa fecha no pé sem forçar.", "Solda cheia, sem respingo nem ponta."], ferramentas: ["Solda MIG", "Furadeira de bancada", "Gabarito de furo"], barras: ids(m.barras) });
  const F = de("fibra"), partes = F.reduce((s, p) => s + p.ficha.partes, 0); por("fabrica", "Modelos e moldes da fibra", { vazio: !F.length, desenho: "chapas", texto: `${nomes(F)}: cerca de ${partes} moldes.`, fazer: MATERIAIS.fibra.como.slice(0, 2).concat("Marcar no molde as bocas, as janelas e os pontos de fixação."), conferir: ["Cada parte passa na porta e no elevador do local (medir antes).", "Medida do modelo igual à da folha da peça."], ferramentas: ["CNC de espuma ou plaina", "Massa e lixadeira", "Cera desmoldante"], pecas: ids(F) });
  por("fabrica", "Laminação, estrutura interna e pintura", { vazio: !F.length, desenho: "chapas", texto: `${br(F.reduce((s, p) => s + p.ficha.superficie, 0), 0)} m² de fibra, cerca de ${Math.round(kg(F))} kg com a estrutura interna.`, fazer: ["Gel coat na cor do projeto e 5 camadas de manta de 450 g/m².", "Colar as costelas de tubo e as porcas de fixação antes da última camada.", "Lixar as bordas, dar polimento e fechar a montagem de prova."], conferir: MATERIAIS.fibra.conferir, ferramentas: ["Rolo de laminação", "Máscara e exaustão", "Politriz"], pecas: ids(F) });
  const C = de("chapa"); por("fabrica", "Chapas recortadas", { vazio: !C.length, desenho: "chapas", texto: `${nomes(C)}.`, fazer: MATERIAIS.chapa.como, conferir: MATERIAIS.chapa.conferir, ferramentas: ["Router CNC", "Tupia", "Cabine de pintura"], pecas: ids(C) });
  const P = de("painel"); por("fabrica", "Pisos, meios pisos e degraus", { vazio: !P.length, desenho: "chapas", texto: `${n(P, "peça", "peças")}, ${br(P.reduce((s, p) => s + p.ficha.superficie, 0), 1)} m².`, fazer: MATERIAIS.painel.como, conferir: MATERIAIS.painel.conferir, ferramentas: ["Serra circular", "Tupia", "Grampeador pneumático"], pecas: ids(P) });
  const E = de("espuma"); por("fabrica", "Espuma e capas", { vazio: !E.length, desenho: "chapas", texto: `${nomes(E)}.`, fazer: MATERIAIS.espuma.como, conferir: MATERIAIS.espuma.conferir, ferramentas: ["Serra de espuma ou fio quente", "Máquina de costura industrial"], pecas: ids(E) });
  const R = de("rede").concat(de("corda"), de("lona")); por("fabrica", "Redes, cordas e lonas", { vazio: !R.length, desenho: "chapas", texto: `${nomes(R)}.`, fazer: ["Cortar cada rede e cada lona no vão da folha, com a sobra da borda.", "Reforçar a borda com corda ou bainha dupla.", "Pôr olhais e ilhoses a cada 50 cm."], conferir: MATERIAIS.rede.conferir, ferramentas: ["Agulha de rede", "Máquina de costura industrial", "Prensa de ilhós"], pecas: ids(R) });
  const T = de("tubo").concat(de("cama")); por("fabrica", "Guarda-corpos e quadros de tubo", { vazio: !T.length, desenho: "chapas", texto: `${nomes(T)}.`, fazer: MATERIAIS.tubo.como, conferir: ["Altura do corrimão de 95 cm ou mais.", ...MATERIAIS.tubo.conferir], ferramentas: ["Curvadora", "Solda MIG", "Pintura a pó"], pecas: ids(T) });
  const X = de("eletrica"); por("fabrica", "Elétrica na bancada", { vazio: !X.length, desenho: "lista", texto: `${nomes(X)}.`, fazer: MATERIAIS.eletrica.como, conferir: MATERIAIS.eletrica.conferir, ferramentas: ["Multímetro", "Alicate de crimpar"], pecas: ids(X) });
  const mec = (m.mecanismos || []).filter((k) => k.motor), comMotor = m.pecas.filter((p) => mec.some((k) => k.i === p.bloco) && ["casca", "descidas", "soltos", "eletrica"].includes(p.processo)).map((p) => p.id); por("fabrica", "Motores e sopradores na bancada", { realca: comMotor, vazio: !mec.length, desenho: "lista", texto: `${mec.map((k) => k.nome).join(", ")}.`, fazer: ["Receber do responsável técnico o motor, o redutor e o soprador já dimensionados.", "Montar cada conjunto na bancada, com tampa, embreagem e fim de curso.", "Rodar 24 horas e medir barulho e temperatura."], conferir: ["Para no botão de parada e quando alguém segura.", "Tampas só abrem com ferramenta.", AVISO_MECANICO], ferramentas: ["Bancada de teste", "Multímetro", "Tacômetro"] });
  por("fabrica", "Separação por etapa e embarque", { desenho: "lista", texto: "Cada etapa da montagem sai num lote com o número dela.", fazer: ["Separar os tubos e as peças por etapa (M1, M2...): o que entra primeiro sai primeiro do caminhão.", "Embalar a fibra em manta, sem empilhar.", "Pôr a folha da etapa em cada lote."], conferir: ["Os lotes fecham com a lista de cada etapa.", "Ferragens contadas e com 5% de reserva."], ferramentas: ["Etiquetas", "Manta e filme de embalagem"], barras: ids(m.barras), pecas: ids(m.pecas) });
  /* ------ no local */
  por("montagem", "Marcação no piso", { desenho: "base", texto: `${tem ? `${n(m.bases, "pé", "pés")} e o contorno de ` : "O contorno de "}${n(m.modulos, "bloco", "blocos")}, a partir do canto ${m.eixosX[0].nome}${m.eixosZ[0].nome}.`, fazer: ["Conferir o nível, o esquadro e a carga que o piso do imóvel aguenta.", "Riscar a malha de módulos da prancha e o contorno de cada bloco.", ...(tem ? ["Marcar o centro de cada pé (1.1, 1.2...)."] : [])], conferir: ["As duas diagonais com a mesma medida (± 5 mm).", "Faixa livre em volta e saída desimpedida."], ferramentas: ["Nível a laser", "Trena de 20 m", "Linha de marcar"], pecas: ids(do_("base")) });
  por("montagem", "Borda macia e entrada", { vazio: !do_("borda").length, desenho: "iso", texto: `${nomes(do_("borda"))}.`, fazer: ["Limpar o piso e estender o forro de proteção.", "Assentar a borda pelo fundo e pelos lados.", "Deixar o trecho da frente solto, para passar a carga, e fechar antes de encher."], conferir: ["Nenhuma fresta entre os trechos.", "A borda não sai do lugar com o empurrão de um adulto."], ferramentas: ["Furadeira", "Trena"], pecas: ids(do_("borda")) });
  const ordem = m.modulos.map((x, i) => [x, i]).sort((a, b) => a[0].z0 - b[0].z0 || a[0].x0 - b[0].x0), T0 = (x) => (x.vida ? x.vida.nome : x.nome.replace(/:.*/, ""));
  for (const [x, i] of ordem) { const b = m.barras.filter((k) => k.bloco === i), cols = b.filter((k) => k.papel === "coluna" || k.papel === "pe"); por("montagem", `Estrutura · ${T0(x)}`, { vazio: !b.length, bloco: i, desenho: "iso", texto: `${n(cols, "pé", "pés")} e ${n(b.filter((k) => !cols.includes(k)), "travessa", "travessas")}, bloco ${i + 1}.`, fazer: [`Pôr os pés nos pontos ${i + 1}.1 a ${i + 1}.${cols.length}.`, "Ligar as travessas de cima e depois as da subida, sem apertar de vez.", "Esquadrejar, chumbar as sapatas e dar o aperto final."], conferir: ["Prumo dos pés (até 3 mm por metro).", "Travessas no nível e diagonais iguais."], ferramentas: ["Chave de impacto", "Nível de bolha", "Escada", "Capacete"], barras: ids(b) }); }
  por("montagem", "Pisos e subidas por dentro", { vazio: !do_("pisos").length, desenho: "iso", texto: `${n(do_("pisos"), "painel", "painéis")}.`, fazer: ["Começar pelos meios pisos, de baixo para cima.", "Apoiar cada painel no quadro dele e aparafusar por baixo.", "Cobrir os parafusos."], conferir: ["O piso não balança nem range com uma pessoa em cima.", "Frestas menores que 8 mm ou maiores que 25 mm (a confirmar com a norma)."], ferramentas: ["Parafusadeira", "Chave Allen"], pecas: ids(do_("pisos")) });
  for (const [x, i] of ordem) { const l = do_("casca", "descidas").filter((p) => p.bloco === i), maior = Math.max(0, ...l.map((p) => p.ficha.peso / p.ficha.partes)), so = l.length === 1; por("montagem", `${l.some((p) => p.ficha.material === "fibra") ? "Fibra" : "Forma"} · ${T0(x)}`, { vazio: !l.length, bloco: i, desenho: "iso", texto: `${so ? `${l[0].ficha.partes} ${l[0].ficha.partes > 1 ? "partes" : "parte"}` : nomes(l)}, bloco ${i + 1}. A parte mais pesada tem cerca de ${Math.round(maior)} kg: ${quemCarrega(maior)}.`, fazer: ["Montar as partes no chão e conferir as emendas.", l.some((p) => p.processo === "descidas") ? "Erguer pela boca, prender no andar e só então apoiar o pé." : "Erguer, vestir na estrutura e aparafusar por dentro, de baixo para cima.", "Fechar as emendas e cobrir os parafusos."], conferir: [l.some((p) => p.processo === "descidas") ? "Emendas lisas no sentido da descida e chegada livre." : "Nenhuma fresta, quina viva ou ponta aparente.", ...avisa(l)], ferramentas: [maior > 100 ? "Talha ou guincho" : "Cintas de içar", "Parafusadeira", "Escada"], pecas: ids(l) }); }
  const L = do_("ligacao"), nomeDe = (i) => T0(m.modulos[i]); por("montagem", "Ligações do circuito alto", { vazio: !L.length && !(m.ligacoes || []).length, desenho: "iso", texto: m.ligacoes && m.ligacoes.length ? m.ligacoes.map((k) => (k.por === null ? `${nomeDe(k.de)} com ${nomeDe(k.para)}` : `${nomeDe(k.de)}, ${nomeDe(k.por)} e ${nomeDe(k.para)}`)).join("; ") + "." : `${nomes(L)}.`, fazer: ["Conferir a cota dos dois pisos antes de abrir a boca.", "Assentar a soleira sobre as duas travessas e nivelar.", "Prender a moldura nas duas cascas e fechar a manga."], conferir: ["Vão livre de 70 cm ou mais, sem coluna no meio.", "Degrau entre os dois pisos de no máximo 5 mm.", "Nenhuma fresta de 8 a 25 mm na soleira."], ferramentas: ["Nível a laser", "Parafusadeira", "Serra tico-tico"], pecas: ids(L) });
  por("montagem", "Escadas, guarda-corpos e redes", { vazio: !do_("guarda").length, desenho: "iso", texto: `${nomes(do_("guarda"))}.`, fazer: ["Prender as escadas na travessa e no piso.", "Fechar os lados altos com guarda-corpo e rede, de dentro para fora.", "Vestir com espuma e capa todo pé ao alcance das crianças."], conferir: ["Nenhum lado aberto acima de 60 cm de altura.", "Cada guarda-corpo aguenta o empurrão de um adulto.", ...avisa(do_("guarda").filter((p) => p.tipo === "rede_suspensa"))], ferramentas: ["Parafusadeira", "Agulha de rede", "Esticador"], pecas: ids(do_("guarda")) });
  const G = do_("cerco"); por("montagem", "Gradil em volta do mar", { vazio: !G.length, desenho: "iso", texto: `${nomes(G)}, ${br(G.reduce((s, p) => s + (p.d.largura || p.d.comprimento || 0), 0), 1)} m no total.`, fazer: ["Prender os montantes na caixa da borda, começando pelos cantos de trás.", "Encaixar os quadros e esticar a rede.", "Regular a mola do portãozinho da entrada."], conferir: ["Nenhum vão entre o gradil e a borda por onde passe uma bolinha.", "O gradil aguenta o empurrão de um adulto.", "O portão fecha sozinho e não prende dedo."], ferramentas: ["Parafusadeira", "Chave Allen", "Agulha de rede"], pecas: ids(G) });
  por("montagem", "Brinquedos do mar", { vazio: !do_("soltos").length, desenho: "iso", texto: `${nomes(do_("soltos"))}.`, fazer: ["Assentar do fundo para a frente.", "Prender mastros e colunas no piso antes de soltar."], conferir: ["O que é alto não balança.", "Distância livre em volta de cada um."], ferramentas: ["Furadeira", "Chaves"], pecas: ids(do_("soltos")) });
  const K = (m.mecanismos || []).filter((k) => k.motor), luz = (m.mecanismos || []).filter((k) => k.energia);
  por("montagem", "Luz e elétrica", { vazio: !do_("eletrica").length && !luz.length, desenho: do_("eletrica").length ? "iso" : "energia", texto: do_("eletrica").length ? `${nomes(do_("eletrica"))}.` : `${luz.length} pontos.`, fazer: ["Assentar o gabinete e prender.", "Passar os cabos por fora do mar, em eletroduto.", "Ligar no circuito com DR e testar."], conferir: ["O DR desliga no botão de teste.", "Nenhum fio ao alcance das crianças."], ferramentas: ["Multímetro", "Alicates"], pecas: ids(do_("eletrica")) });
  por("montagem", "Motores e sopradores", { realca: comMotor, vazio: !K.length, desenho: "energia", texto: `${K.map((k) => k.nome).join(", ")}.`, fazer: ["Prender cada motor na base dele, com a tampa aparafusada por cima.", "Girar à mão uma volta inteira antes de ligar.", "Ligar um de cada vez, na velocidade mais baixa."], conferir: ["O botão de parada desliga tudo o que se mexe.", "Nenhum dedo entra entre o que gira e o que fica parado.", AVISO_MECANICO], ferramentas: ["Chaves", "Multímetro", "Tacômetro"], pecas: [] });
  const mar = m.pecas.find((p) => p.tipo === "mar_bolinhas"); por("montagem", mar ? "Encher o mar de bolinhas" : "Encher de areia", { vazio: !do_("encher").length, desenho: "iso", texto: mar ? `Cerca de ${(Math.round(bolinhasDe(mar.d) / 500) / 2).toFixed(1).replace(".", ",")} mil bolinhas de 7 cm, até ${Math.round(mar.d.altura * 100)} cm.` : "Areia lavada até a marca.", fazer: ["Fechar o trecho da frente da borda.", "Aspirar o fundo e recolher parafuso, prego e ferramenta.", "Encher por último, misturando as cores."], conferir: ["Nada no fundo além das bolinhas.", "Altura marcada na borda em quatro pontos."], ferramentas: ["Aspirador", "Sacos de transporte"], pecas: ids(do_("encher")) });
  por("montagem", "Conferência final e entrega", { desenho: "iso", texto: "Tudo no lugar, conferido item a item antes de abrir para o público.", fazer: ["Reapertar e marcar todas as ligações.", "Percorrer cada brinquedo por dentro, com um adulto.", "Fotografar os quatro lados e preencher o termo de entrega."], conferir: ["Lista de segurança da última prancha toda marcada.", "ART do engenheiro no local."], ferramentas: ["Lista de segurança", "Máquina de fotos"] });
  const usadas = new Set(e.filter((x) => x.fase === "montagem").flatMap((x) => x.pecas)), fora = m.pecas.filter((p) => !usadas.has(p.id)); // nada fica sem etapa: o que sobrar entra com os brinquedos
  if (fora.length) { const k = e.find((x) => x.titulo === "Brinquedos do mar") || e.filter((x) => x.fase === "montagem").slice(-2)[0]; k.pecas.push(...ids(fora)); }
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
/** A chapa que passa por cima de uma travessa do meio descarrega nela também: a peça vira um pedaço por quadro. */
function porQuadro(p, barras) {
  if (p.tipo !== "plataforma") return [p]; const q = p.pegada, meio = (i, a, b, o0, o1) => { const o = i ? 0 : 2, l = barras.filter((k) => k.papel === "travessa" && Math.abs(k.a[i] - k.b[i]) < 0.05 && Math.abs(k.a[1] - p.p[1]) < 0.22 && k.a[i] > a + 0.2 && k.a[i] < b - 0.2 && Math.min(Math.max(k.a[o], k.b[o]), o1) - Math.max(Math.min(k.a[o], k.b[o]), o0) > (o1 - o0) * 0.8); return [a, ...juntarValores(l.map((k) => k.a[i]), 0.1), b]; };
  const xs = meio(0, q.x0, q.x1, q.z0, q.z1), zs = meio(2, q.z0, q.z1, q.x0, q.x1); if (xs.length < 3 && zs.length < 3) return [p];
  return xs.slice(1).flatMap((x, i) => zs.slice(1).map((z, k) => ({ ...p, pegada: { x0: xs[i], x1: x, z0: zs[k], z1: z } })));
}
/** Onde o alto de uma escada ou de um escorregador encosta: { y, emX, linha, u0, u1, vao } (o topo fica atrás, em -z). */
function cabeceira(p) {
  const vao = { escada_colorida: p.d.comprimento, escorregador_largo: p.d.comprimento, pista_boia: p.d.comprimento, escada_parque: p.d.profundidade, rampa_parque: p.d.profundidade }[p.tipo]; if (!vao) return null;
  const g = p.r * RAD, c = Math.cos(g), s = Math.sin(g), t = -((p.tipo === "pista_boia" ? p.d.comprimento + p.d.freio : vao) / 2), x = p.p[0] + t * s, z = p.p[2] + t * c, emX = Math.abs(c) > 0.7, m = p.d.largura / 2, u = emX ? x : z;
  return { y: p.p[1] + p.d.altura - 0.05, emX, linha: emX ? z : x, u0: u - m, u1: u + m, vao: vao / (cavaletesDe(p.tipo, p.d) + 1) };
}
/**
 * O que cada brinquedo do mundo pendura na estrutura dele além do piso e da gente: [{ bloco, y, fixa, movel }] em kN. A casca que fica no alto
 * entra pelo peso estimado (`fixa`); a peça maior do brinquedo com motor entra como carga móvel (`movel`), com a majoração de partida e balanço.
 */
function cargasProprias(m) {
  return m.modulos.map((x, i) => {
    const alto = Math.max(0, ...m.barras.filter((b) => b.bloco === i && b.papel === "travessa").map((b) => b.a[1])); if (!alto) return null; const mec = m.mecanismos.find((k) => k.i === i && k.acoes.includes("gira")), l = m.pecas.filter((p) => p.bloco === i && !["pisos", "descidas", "encher"].includes(p.processo) && !["escada_colorida", "luva_macia"].includes(p.tipo) && p.p[1] + (p.d.altura || 0) > alto + 0.2);
    const gira = mec ? l.reduce((a, p) => (!a || p.ficha.peso > a.ficha.peso ? p : a), null) : null, kN = (p) => (p.ficha.peso * 9.81) / 1000;
    return { bloco: i, y: alto, nome: x.vida ? x.vida.nome : x.nome, fixa: a3(l.filter((p) => p !== gira).reduce((s, p) => s + kN(p), 0)), movel: gira ? a3(kN(gira) * m.criterios.dinamico) : 0, gira: gira ? gira.nome : "" };
  }).filter((k) => k && (k.fixa || k.movel));
}
/**
 * O que a fachada (peles.js) pesa na estrutura, peça por peça: { nome, kg, fixa, movel, y, trechos: [{ emX, linha, u0, u1, parte }], pes }.
 * O painel vai inteiro na travessa em que encosta (a do pé dele ou, se ele nasce no piso, a de cima); a escultura do alto se divide pelas
 * travessas em volta, contada como se só dois lados a segurassem. Se a pele tem motor, a escultura entra como peça que gira.
 */
export const ehDaPele = (p) => /^pele_/.test(p.tipo);
function cargasDaFachada(m) {
  const tr = m.barras.filter((b) => b.papel === "travessa" && b.a[1] > 0.16).map((b) => { const emX = Math.abs(b.a[0] - b.b[0]) >= Math.abs(b.a[2] - b.b[2]), i = emX ? 0 : 2; return { b, emX, y: b.a[1], linha: b.a[emX ? 2 : 0], u0: Math.min(b.a[i], b.b[i]), u1: Math.max(b.a[i], b.b[i]) }; }), noChao = (l) => l.filter((k) => k.altura > 0.3);
  return m.pecas.filter(ehDaPele).map((p) => {
    const heroi = /_heroi$/.test(p.tipo), kN = (p.ficha.peso * 9.81) / 1000, pele = PELES[p.tipo.split("_")[1]], gira = heroi && /motor/i.test((pele && pele.vida.mecanismo) || ""), q = p.pegada, y0 = p.p[1], y1 = y0 + (p.d.altura || 0), trechos = [];
    const emX = Math.abs(Math.sin(((p.r || 0) * Math.PI) / 180)) < 0.5, cobre = (t, a, b) => Math.min(t.u1, b) - Math.max(t.u0, a);
    if (heroi) for (const [ex, linha, a, b] of [[true, q.z0, q.x0, q.x1], [true, q.z1, q.x0, q.x1], [false, q.x0, q.z0, q.z1], [false, q.x1, q.z0, q.z1]]) { const l = tr.filter((t) => t.emX === ex && Math.abs(t.linha - linha) < 0.3 && cobre(t, a, b) > 0.1 && Math.abs(t.y - y0) < 0.4); if (l.length) trechos.push({ emX: ex, linha: l[0].linha, u0: a, u1: b, y: Math.max(...l.map((t) => t.y)), parte: 0.5 }); }
    else if (!/_(pilar|lingua)$/.test(p.tipo)) {
      const f = emX ? p.p[2] : p.p[0], a = emX ? q.x0 : q.z0, b = emX ? q.x1 : q.z1, l = tr.filter((t) => t.emX === emX && Math.abs(t.linha - f) < 0.35 && cobre(t, a, b) > 0.1), pe = l.filter((t) => Math.abs(t.y - y0) < 0.3), alto = l.filter((t) => t.y > y0 && t.y < y1 + 0.3), usa = pe.length ? pe : alto;
      if (usa.length) { const y = usa.reduce((s, t) => (Math.abs(t.y - y0) < Math.abs(s.y - y0) ? t : s)).y; trechos.push({ emX, linha: usa[0].linha, u0: a, u1: b, y, parte: 1 }); }
    }
    // as colunas que recebem: as que ficam na linha e no comprimento da peça; sem nenhuma, as duas mais próximas que chegam ao chão
    const cx = (q.x0 + q.x1) / 2, cz = (q.z0 + q.z1) / 2; let pes = noChao(m.bases).filter((k) => k.x > q.x0 - 0.3 && k.x < q.x1 + 0.3 && k.z > q.z0 - 0.3 && k.z < q.z1 + 0.3); if (!pes.length) pes = noChao(m.bases).map((k) => [Math.hypot(k.x - cx, k.z - cz), k]).sort((a, b) => a[0] - b[0]).slice(0, 2).map((a) => a[1]);
    return { id: p.id, nome: p.nome, kg: p.ficha.peso, y: a3(y0), fixa: gira ? 0 : a3(kN), movel: gira ? a3(kN * m.criterios.dinamico) : 0, trechos, pes: pes.map((k) => k.eixo) };
  });
}
/** Os tubos comerciais, do mais leve ao mais pesado (diâmetro x parede, mm): para sugerir o primeiro que passa. */
const TUBOS = [[42.4, 2.65], [48.3, 2.65], [48.3, 3], [48.3, 3.35], [48.3, 3.75], [60.3, 3], [60.3, 3.75], [60.3, 4.5], [76.1, 3.75]];
function calcular(m, outro = null) {
  const c = outro || m.criterios, s = secao(c), E = 200000, ga = 1.1, gg = 1.4, gq = 1.5;
  const pisos = m.pecas.filter((p) => ["plataforma", "meio_piso", "rampa_rolos", "roda", "tunel_tela", "rede_v", "cama_parque"].includes(p.tipo)).flatMap((p) => porQuadro(p, m.barras)), descidas = m.pecas.map(cabeceira).filter(Boolean), alturaDe = (p) => p.p[1] + (p.tipo === "cama_parque" ? p.d.altura : 0);
  const vigas = new Map(), reacoes = new Map(), nosDe = [...m.bases.map((k) => ({ x: k.x, z: k.z, h: k.altura, chao: true })), ...(m.montantes || [])];
  /** O vão de verdade de uma travessa: quantos quadros existem entre as duas colunas que chegam ao chão, e o maior trecho dela. */
  const livre = (b) => {
    const emX = Math.abs(b.a[0] - b.b[0]) >= Math.abs(b.a[2] - b.b[2]), e = emX ? "x" : "z", f = emX ? "z" : "x", i = emX ? 0 : 2, o = emX ? 2 : 0, y = b.a[1], u0 = Math.min(b.a[i], b.b[i]), u1 = Math.max(b.a[i], b.b[i]);
    const l = nosDe.filter((k) => Math.abs(k[f] - b.a[o]) < 0.13 && (k.chao ? k.h > y - 0.15 : k.y < y + 0.2 && k.y + k.h > y - 0.2)).sort((p, q) => p[e] - q[e]), dentro = l.filter((k) => k[e] > u0 + 0.12 && k[e] < u1 - 0.12), pts = [u0, ...dentro.map((k) => k[e]), u1], a = a3(Math.max(...pts.slice(1).map((v, k) => v - pts[k])));
    const firme = (k) => k.chao, antes = l.filter((k) => k[e] <= u0 + 0.12), depois = l.filter((k) => k[e] >= u1 - 0.12); let q = dentro.some(firme) ? 1 : dentro.length + 1;
    if (!dentro.some(firme)) { const x0 = antes.reverse(), nx = x0.findIndex(firme), ny = depois.findIndex(firme); const cruzado = (k) => { const c = nosDe.filter((p) => Math.abs(p[e] - k[e]) < 0.13 && (p.chao ? p.h > y - 0.15 : p.y < y + 0.2 && p.y + p.h > y - 0.2)); return c.some((p) => p.chao && p[f] < k[f] + 0.05) && c.some((p) => p.chao && p[f] > k[f] - 0.05); }; q += nx > 0 ? nx : nx < 0 && x0.length && !cruzado(x0[0]) ? 1 : 0; q += ny > 0 ? ny : ny < 0 && depois.length && !cruzado(depois[0]) ? 1 : 0; }
    return { quadros: q, a };
  };
  const noAlto = new Map((m.cargas || []).map((k) => [k.bloco, { ...k, metros: Math.max(1, m.barras.filter((b) => b.bloco === k.bloco && b.papel === "travessa" && Math.abs(b.a[1] - k.y) < 0.12).reduce((t, b) => t + b.eixo, 0)) }]));
  // a fachada, em kN espalhados pelo comprimento da travessa que a segura
  const daPele = (b, emX, u0, u1) => { const r = { fixa: 0, movel: 0 }; if (b.papel === "travessa") for (const k of m.fachada || []) for (const t of k.trechos) { if (t.emX !== emX || Math.abs(t.y - b.a[1]) > 0.06 || Math.abs(t.linha - b.a[emX ? 2 : 0]) > 0.13) continue; const junto = (Math.min(u1, t.u1) - Math.max(u0, t.u0)) / Math.max(0.1, t.u1 - t.u0); if (junto > 0.02) { r.fixa += (k.fixa * t.parte * junto) / (u1 - u0); r.movel += (k.movel * t.parte * junto) / (u1 - u0); } } return r; };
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
    // a escada e o escorregador penduram metade do peso deles na travessa em que encostam
    for (const k of descidas) {
      if (b.papel !== "travessa" || Math.abs(k.y - b.a[1]) > 0.24 || emX !== k.emX || Math.abs((emX ? b.a[2] : b.a[0]) - k.linha) > 0.3) continue;
      const u0 = emX ? x0 : z0, u1 = emX ? x1 : z1, junto = Math.min(u1, k.u1) - Math.max(u0, k.u0); if (junto > 0.05) faixa += (k.vao / 2) * (junto / (u1 - u0));
    }
    // a inclinada apoia no pé do meio quando existe um
    let L = b.papel === "inclinada" ? Math.abs(b.a[0] - b.b[0]) || Math.abs(b.a[2] - b.b[2]) : b.eixo;
    const meio = [(b.a[0] + b.b[0]) / 2, (b.a[2] + b.b[2]) / 2], ym = (b.a[1] + b.b[1]) / 2;
    if (b.papel === "inclinada" && m.bases.some((k) => Math.hypot(k.x - meio[0], k.z - meio[1]) < 0.15 && k.altura > ym - 0.25)) L /= 2;
    if (b.papel === "travessa") L = livre(b).a || L;
    // a casca e a peça que gira se espalham pelas travessas do andar do brinquedo
    const pende = b.papel === "travessa" ? noAlto.get(b.bloco) : null, daqui = pende && Math.abs(b.a[1] - pende.y) < 0.12 ? pende : null;
    const frente = daPele(b, emX, emX ? x0 : z0, emX ? x1 : z1), g = c.peso * faixa + (s.peso * 9.81) / 1000 + (daqui ? daqui.fixa / daqui.metros : 0) + frente.fixa, q = c.carga * faixa + (daqui ? daqui.movel / daqui.metros : 0) + frente.movel;
    let Md = Math.max(((gg * g + gq * q) * L * L) / 8, faixa ? ((gg * g * L) / 8 + (gq * c.ponto) / 4) * L : ((gg * g + gq * q) * L * L) / 8);
    const MRd = (Math.min(s.Z, 1.5 * s.W) * c.fy) / ga / 1e6; let uso = Md / MRd;
    let limite = (L * 1000) / 350, flecha = faixa ? Math.max((5 * (g + q) * (L * 1000) ** 4) / (384 * E * s.I), (c.ponto * 1000 * (L * 1000) ** 3) / (48 * E * s.I)) : (5 * (g + q) * (L * 1000) ** 4) / (384 * E * s.I);
    // no trecho suspenso a de baixo, a de cima e os montantes trabalham juntos, como uma viga em quadro: a força passa pelos nós e entorta as duas
    const n = livre(b), comPeso = faixa || daqui || frente.fixa || frente.movel; if (comPeso && n.quadros > 1) { Md *= n.quadros; uso = Md / MRd; flecha *= 1 + 1.6 * (n.quadros - 1); limite *= n.quadros; } const suspensa = n.quadros > 1 ? n.quadros : 0;
    const k = `${b.marca}|${faixa.toFixed(2)}|${L.toFixed(2)}|${suspensa}`, v = { marca: b.marca, onde: b.no, vao: a3(L), faixa: a3(faixa), suspensa, Md, MRd, uso, flecha, limite, passa: uso <= 1 && flecha <= limite, qtd: 1, fachada: a3((frente.fixa + frente.movel) * b.eixo) }, pior = (x) => Math.max(x.uso, x.flecha / x.limite);
    // as iguais viram uma linha só, e a que fica escrita é a mais carregada delas
    const ja = vigas.get(k); if (!ja) vigas.set(k, v); else if (pior(v) > pior(ja)) vigas.set(k, { ...v, qtd: ja.qtd + 1 }); else ja.qtd++;
  }
  for (const p of pisos) {
    const q = p.pegada; let perto = m.bases.filter((k) => k.x >= q.x0 - 0.2 && k.x <= q.x1 + 0.2 && k.z >= q.z0 - 0.2 && k.z <= q.z1 + 0.2 && k.altura >= alturaDe(p) - 0.6);
    const N = (gg * c.peso + gq * c.carga) * (q.x1 - q.x0) * (q.z1 - q.z0) * (p.tipo === "meio_piso" ? 0.5 : 1);
    // piso suspenso: o peso dele desce pelas colunas mais próximas que chegam ao chão
    if (!perto.length) { const cx = (q.x0 + q.x1) / 2, cz = (q.z0 + q.z1) / 2; perto = m.bases.map((k) => [Math.hypot(k.x - cx, k.z - cz), k]).sort((a, b) => a[0] - b[0]).slice(0, 4).map((a) => a[1]); }
    for (const k of perto) reacoes.set(k.eixo, (reacoes.get(k.eixo) || 0) + N / perto.length);
  }
  for (const k of m.cargas || []) { const pes = [...new Set(m.barras.filter((b) => b.bloco === k.bloco && b.papel === "coluna").map((b) => b.no))]; for (const p of pes) reacoes.set(p, (reacoes.get(p) || 0) + (gg * k.fixa + gq * k.movel) / pes.length); }
  for (const k of m.fachada || []) for (const p of k.pes) reacoes.set(p, (reacoes.get(p) || 0) + (gg * k.fixa + gq * k.movel) / k.pes.length);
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
/** O que falta conferir na fachada escultural, escrito no memorial. */
export const AVISO_DA_FACHADA = "Fachada: o peso estimado dos painéis e da escultura do alto entrou nas travessas e nas colunas. Não entraram a torção por ficar até 11 cm para fora da coluna, o empurrão de criança no painel, a fixação (abraçadeira, parafuso e cabo de segurança), o vento se for em lugar aberto e o motor, a dimensionar por responsável técnico.";
/** Até onde sobe o que é da estrutura e até onde sobe a pele por fora (0 quando não tem pele). `total`: a altura do conjunto. */
export function alturasDasPecas(pecas, total) { const alto = (l) => a3(Math.max(0.1, ...l.map((p) => p.p[1] + (p.d.altura || 0)))), v = pecas.filter(ehDaPele); return v.length ? { estrutura: alto(pecas.filter((p) => !ehDaPele(p))), fachada: alto(v) } : { estrutura: total, fachada: 0 }; }
/** As alturas escritas por extenso: uma só, ou a da estrutura e a com a fachada. `f` escreve os metros. */
export const alturasDe = (m, f) => (m.alturas.fachada ? [`altura da estrutura ${f(m.alturas.estrutura)}`, `altura com a fachada ${f(Math.max(m.alturas.fachada, m.alturas.estrutura))}`] : [`altura ${f(m.caixa.h)}`]);
/** O que o memorial NÃO confere (vai escrito na prancha). */
export const NAO_CONFERIDO = [
  "Estabilidade horizontal do conjunto (empurrão, balanço das crianças) e necessidade de contraventamento ou fixação na parede.",
  "Resistência das conexões, dos parafusos e das soldas. No trecho suspenso, a rigidez das ligações entre as travessas e os montantes, que o cálculo supõe firmes.",
  "Fixação das bases e resistência do piso do imóvel.",
  "Cargas dinâmicas da cama elástica, da roda e dos itens pendurados.",
  "Atendimento item a item da NBR 16071 e das exigências do Corpo de Bombeiros e do shopping.",
];
/** O que o engenheiro completa neste brinquedo: a lista de sempre e, no mundo, as peças esculturais pelo nome. */
export const naoConferido = (m) => [...(m.esculturais.length ? [`${m.esculturais.join(", ")}: ${AVISO_ESCULTURAL.charAt(0).toLowerCase() + AVISO_ESCULTURAL.slice(1)}`] : []), ...NAO_CONFERIDO.filter((t) => !m.mundo || !/cama elástica|trecho suspenso/.test(t)), ...(m.mundo && (m.mecanismos || []).some((k) => k.motor) ? [`${m.mecanismos.filter((k) => k.motor).map((k) => k.nome).join(", ")}: ${AVISO_MECANICO.charAt(0).toLowerCase() + AVISO_MECANICO.slice(1)} A peça que gira entrou na conta pelo peso estimado × ${br(m.criterios.dinamico, 1)}; desbalanço, fadiga e freio não entraram.`] : []), ...((m.fachada || []).length ? [AVISO_DA_FACHADA] : []), ...(m.mundo ? ["Resistência das ligações, parafusos e soldas.", "Peso das bolinhas, da areia e das peças de fibra sobre o piso do imóvel."] : [])];
