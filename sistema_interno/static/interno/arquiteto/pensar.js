/* ======================================================================
   A ARQUITETA PENSANDO: de onde saem as três ideias, uma de cada linha
   (moderno, padrão da casa e temático: repertorio.js). Nada é sorteado: a
   mesma sala, com o mesmo pedido e o mesmo aprendizado, dá a mesma resposta.

     aprender(licoes, area)   o gosto da equipe, tirado do que ela aprovou,
                              escolheu, misturou e recusou em salas parecidas
     entenderQueixa(texto)    o que a pessoa escreveu vira queixas de QUEIXAS
     pensar(pedido, cat)      1. forma os conceitos (do repertório, da casa, do que
                                 aprendeu e, com a chave, da inteligência artificial)
                              2. monta dezenas de plantas, na medida real
                              3. critica cada uma em seis critérios
                              4. melhora as finalistas: desfaz aperto, ocupa o vão
                              5. fica com a melhor de cada linha, diferentes entre si
     mesclar(pedido, cat)     junta o que foi marcado em cada ideia numa só

   Roda na linha à parte (trabalho.js). `aoAndar({ fase, texto, f, plantas, fora, amostra })`:
   em "montar", `amostra` são os objetos da planta que acabou de ser testada.
   ====================================================================== */
import { APOIO, cantos, conferir, contornoTorto, corpoDe, itemDe, melhorDe, metros, nomeDe, novoMundo, novoParque, novosBlocos, prepararSala, testador } from "./motor.js";
import { acertarTudo, acomodar, aperto, conflito, familiaDe, sugerir, vaos } from "./espaco.js";
import { BLOCOS, medidasDe } from "./blocos.js";
import { blocoDoConjunto, medidaDoElemento, novoElemento } from "./elementos.js";
import { pecasDaArea } from "./estruturas.js";
import * as MUNDO from "./mundo.js";
import * as HISTORIA from "./historia.js";
import { PELES, vidaDaPele } from "./peles.js";
import { muraisDo } from "./murais.js";
import { paredesBoas, porAdesivo, porAdesivos } from "./adesivos-lugar.js";
import { ADESIVOS, adesivosDo } from "./adesivos.js";
import { adesivosDaHistoria, formatoLivre, formatosPara, GRANDES, LINHAS, publicoDe, TEMAS_DA_LINHA } from "./repertorio.js";

const L = (v, a, b) => Math.min(b, Math.max(a, v)), copiar = (o) => JSON.parse(JSON.stringify(o)), soma = (l) => l.reduce((a, b) => a + b, 0), lista = (l) => (l.length > 1 ? l.slice(0, -1).join(", ") + " e " + l.at(-1) : l[0] || "");
/** Um número que é sempre o mesmo para o mesmo texto: a semente de cada planta. */
const marca = (t) => { let h = 2166136261; for (let i = 0; i < t.length; i++) h = Math.imul(h ^ t.charCodeAt(i), 16777619); return 1 + ((h >>> 0) % 900000); };

/* ---------------------------------------------------------------- o que a equipe ensinou */
const VALE = { aprovado: 3, escolhida: 1.4, mesclada: 1, recusada: -0.7 };
/** `licoes`: [{ tipo, area, dados: { areas: { k: m² }, itens: { id: n }, apoio: [], ocupacao, tema, conceito, motivos } }], da mais nova para a mais velha. */
export function aprender(licoes = [], area = 80, referencias = []) {
  const g = { n: 0, areas: {}, itens: {}, temas: {}, conceitos: {}, formatos: {}, programa: null, ocupacao: 0, falas: [] }, peso = {}, some = (m, k, v) => { if (k) m[k] = (m[k] || 0) + v; }; let bons = 0, ocup = 0; const mix = {}, vezes = {};
  licoes.forEach((l, i) => {
    const d = l.dados || {}, perto = Math.exp(-Math.abs(Math.log(Math.max(8, l.area || 80) / Math.max(8, area))) * 1.1), v = (VALE[l.tipo] || 0) * perto * (1 / (1 + i / 40)); if (Math.abs(v) < 0.05) return; g.n++; peso.t = (peso.t || 0) + Math.abs(v);
    const total = soma(Object.values(d.areas || {})) || 1; for (const [k, m] of Object.entries(d.areas || {})) { some(g.areas, k, v); if (v > 0) { some(mix, k, (m / Math.max(total, 1)) * v); some(vezes, k, 1); } } for (const k of Object.keys(d.itens || {})) some(g.itens, k, v); some(g.temas, d.tema, v); some(g.conceitos, d.conceito, v); some(g.formatos, d.formato, v);
    if (v > 0 && d.ocupacao > 10) { bons += v; ocup += v * d.ocupacao; }
  });
  for (const r of referencias) some(g.temas, r, 0.8);
  for (const m of [g.areas, g.itens, g.temas, g.conceitos, g.formatos]) for (const k of Object.keys(m)) m[k] = L(m[k] / Math.max(2, (peso.t || 0) * 0.6), -1, 1);
  if (bons >= 2) g.ocupacao = L(ocup / bons, 35, 80);
  if (bons >= 3) { const t = soma(Object.values(mix)) || 1, p = Object.entries(mix).map(([k, v]) => [k, Math.round((v / t) * 80)]).filter(([, v]) => v >= 6); if (p.length) g.programa = Object.fromEntries(p); const f = Object.entries(vezes).sort((a, b) => b[1] - a[1]).slice(0, 2); g.gostam = f.map((x) => x[0]); }
  return g;
}

/* ---------------------------------------------------------------- os conceitos */
/** O que a pessoa disse que não ficou bom muda a conta da rodada seguinte. */
export const QUEIXAS = { apertado: "Muito apertado", vazio: "Sobrou espaço vazio", maior: "Quero o brinquedo maior", menor: "O brinquedo está grande demais", mais_maquinas: "Quero mais máquinas", menos_maquinas: "Máquinas demais", pequenos: "Faltou para os pequenos", lugar: "As coisas no lugar errado", outras: "Quero outros brinquedos", cores: "Não gostei das cores" };
/** "Não" vira o contrário: [o que a pessoa diz, a queixa, a queixa quando ela nega]. */
const DITOS = [
  [/\b(apertad|espremid|amontoad|sufocad|corredor(es)? (mais )?(estreit|pequen)|sem (espaco|passagem|circulacao)|mais (espaco|circulacao|folga|corredor|largo)|cheio demais|muito cheio|entulhad|respirar)/, "apertado", ""],
  [/\b(vazi[oa]|sobr(ou|ando|a) (muito )?(espaco|lugar|chao)|buraco|aproveit(ar|e|ou) (melhor|mais)|pouca coisa|mais (cheio|recheado|coisas?)|espaco (sobrando|parado|morto))/, "vazio", ""],
  [/\b(mais|muita|muitas|falt(a|ou|aram|am)|poucas?|aument\w*|coloc\w* mais|poe mais) (as )?(maquinas?|eletronicos?|fliperamas?|jogos?|arcades?|simulador(es)?)/, "mais_maquinas", "menos_maquinas"],
  [/\b(menos|demais de|tir(a|e|ar)|excesso de|sem|muitas demais) (as |os )?(maquinas?|eletronicos?|fliperamas?|jogos?|arcades?)|(maquinas?|eletronicos?|jogos?) (demais|em excesso|sobrando)/, "menos_maquinas", ""],
  [/\b(bebes?|pequen(os|inhos|ininhos)|nenens?|baby|crianc\w* (pequen|menor|mais nov)\w*|menores|primeira infancia|0 a 3|(1|2|3) aninhos?)\b/, "pequenos", ""],
  [/\b(brinquedo|brinquedao|principal|ele|playground|kid ?play)? ?(muito |bem |grande )?(maior(es)?|mais (alto|imponente|grandioso)|pequeno demais|muito pequeno|aumenta(r)? o)/, "maior", "menor"],
  [/\b(menor(es)?|grande demais|muito grande|enorme|exagerad\w*|diminu\w*|mais (baixo|simples|discreto))/, "menor", ""],
  [/\b(lugar(es)? (errado|trocado|ruim)|fora do lugar|mud(a|e|ar) (de )?(lugar|posicao)|troc(a|ar|que) de lugar|posica\w*|do outro lado|na (porta|entrada|frente) (nao|atrapalh\w*)|atrapalh\w*|tamp\w*|esconde\w*|mal (posicionad|colocad)\w*|arrum(a|ar|e))/, "lugar", ""],
  [/\b(cor(es)?|colorid\w*|tema|paleta|tons?|escur\w*|clar[oa]s?|visual)\b/, "cores", ""],
  [/\b(outr[oa]s? (brinquedos?|ideias?|coisas?|opc\w*|estilo|tipo)|divers\w* diferente|diferente|tudo igual|parecid\w*|mesm(a|o) coisa|repetid\w*|comum|sem graca|nao gostei (de nada|de nenhuma?|dos brinquedos)|nenhuma (ideia )?(ficou|serviu|presta|gostei))/, "outras", ""],
];
/** O texto livre da pessoa em queixas (sem a inteligência artificial): "ficou apertado e quero mais máquinas" -> ["apertado", "mais_maquinas"]. */
export function entenderQueixa(texto) {
  const s = new Set(), limpo = String(texto || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/\s+/g, " ");
  for (const f of limpo.split(/[.,;:!?\n]| e (?!mei)| mas | porem | so que | tambem /)) { const nega = /\b(nao (quero|precisa|preciso|coloc\w*|poe|ponha|gost\w* de)|nada de|chega de|nem)\b/.test(f); let achou = false; for (const [r, sim, nao] of DITOS) { if (!r.test(f)) continue; if (sim === "maior" && ((s.has("apertado") && /espaco|corredor/.test(f)) || achou || /(crianc\w*|menin\w*|filh\w*|adolesc\w*|para os|pros) (de idade )?maior/.test(f))) continue; if (sim === "menor" && achou) continue; if (sim === "pequenos" && /pequen\w* demais|muito pequen/.test(f)) continue; const k = nega && nao !== undefined && nao !== "" ? nao : sim; s.add(k); achou = true; } }
  if (s.has("mais_maquinas") && s.has("menos_maquinas")) s.delete("mais_maquinas"); if (s.has("maior") && s.has("menor")) s.delete("maior"); return Object.keys(QUEIXAS).filter((k) => s.has(k));
}
/** Os caminhos que não são os de sempre: na dúvida, ganham dos comuns. */
/** Conceitos que são só um jeito de arrumar as máquinas: com brinquedo grande na sala, quem conta a ideia é ele. */
const SO_ARRUMACAO = new Set(["classico", "corrida", "equilibrio", "folgado"]);
const ASSINATURA = new Set(["suspenso", "estadio", "mergulho", "cidade", "corrida", "disputa", "classico", "miudos", "equipe", "ninja", "quadra", "voo", "vilinha", "descobrir", "torreloja"]);
const VEZES = (p, m) => Object.fromEntries(Object.entries(p).map(([k, v]) => [k, v * (typeof m === "function" ? m(k) : m[k] || 1)]).filter(([, v]) => v > 0));
const cabeEm = (catalogo, sala, P) => { const W = Math.max(sala.x1 - sala.x0, sala.z1 - sala.z0), D = Math.min(sala.x1 - sala.x0, sala.z1 - sala.z0), nao = new Set(P.nao || []); return (k) => { const a = catalogo.areas[k]; return !!a && !nao.has(k) && Math.max(...a.min) <= W && Math.min(...a.min) <= D && (a.pe_direito_minimo || 0) <= sala.pe; }; };
/** Os pesos do pedido já com o gosto da equipe e com o que a pessoa reclamou. */
function pesosDoPedido(P, q, ap, cabe) {
  const base = { ...P.pesos }; for (const k of Object.keys(base)) if (k !== "principal" && k !== "eletronicos") base[k] *= 1 + 0.45 * (ap.areas[k] || 0);
  if (q.has("maior") && base.principal) base.principal *= 1.6; if (q.has("menor") && base.principal) base.principal *= 0.6; if (q.has("mais_maquinas")) base.eletronicos = Math.max(24, (base.eletronicos || 0) * 1.7); if (q.has("menos_maquinas") && base.eletronicos) base.eletronicos *= 0.45;
  if (q.has("pequenos")) for (const k of ["baby", "kids"]) if (cabe(k)) base[k] = Math.max(16, (base[k] || 0) * 1.6);
  return base;
}
/** O chão (m²) que cada brinquedo grande pede para valer a pena como segunda peça da ideia. */
const MINIMOS = { mundo: 28, blocos: 9, parque: 36, vila: 12, linha: 13, brinquedao: 14, campo: 18, esportivo: 20, trampolim: 20, ninja: 14 };
const unicos = (...l) => [...new Set(l.flat().filter(Boolean))];
/** O que enche o mar da sala grande sem mudar a história: entra depois das peças do formato. */
const RECHEIO = ["chafariz", "bolao", "capsula", "telao", "petala", "giro", "sombra", "doce", "cupula", "bicho"];
/**
 * De formato do repertório para conceito: as peças dele, com a fatia de cada parte do que a pessoa pediu. O brinquedo grande do
 * formato toma o lugar do "principal"; o que a pessoa não quer (`P.nao`) ou não pediu (máquina) não entra.
 */
function doFormato(F, { P, base, sala, cabe, q, alvo, ap, cheio, publico, ordem = 0, k = F.chave, nome = F.nome, porque = F.porque, tema = F.tema, lados = [0, -1, 1], extra = {} }) {
  const grandes = Object.keys(base).filter((a) => a !== "eletronicos" && a !== "baby" && a !== "kids" && a !== "camakids"), doPedido = soma(grandes.map((a) => base[a])), miudo = sala.area < 60, w = {}, cobre = new Set();
  // as áreas grandes do formato repartem a fatia do brinquedo principal; a segunda só entra quando cabe no mínimo dela
  let minhas = Object.entries(F.pesos || {}).filter(([a]) => GRANDES.includes(a) && cabe(a)); if (F.principal && GRANDES.includes(F.principal) && cabe(F.principal) && !minhas.some(([a]) => a === F.principal)) minhas.unshift([F.principal, 50]); if (publico === "arcade" || publico === "baby" || !doPedido) minhas = [];
  if (minhas.length) {
    const total = Math.max(doPedido * (minhas.length > 1 ? 1.5 : 1.3), 46), t = soma(minhas.map((x) => x[1])), util = sala.area * 0.62; for (const [a, v] of minhas) if (a === F.principal || (util * total * (v / t)) / 100 >= (MINIMOS[a] || 10)) w[a] = total * (v / t); if (minhas.length > 1 && Object.keys(w).length === 1) w[F.principal] = Math.max(doPedido * 1.3, 46);
    for (const a of grandes) if (!(a in w) && a !== "principal") cobre.add(a);
  }
  // os pequenos que o mar de bolinhas já atende não disputam o chão com ele na sala menor
  for (const a of ["kids", "camakids", "baby"]) if (base[a] > 0 && cabe(a)) { if (a !== "baby" && (w.mundo || (F.mundo || []).length) && sala.area < 170) cobre.add(a); else w[a] = base[a] * (w.mundo && !q.has("pequenos") ? 0.85 : 1); } if (!w.baby && F.pesos && F.pesos.baby && cabe("baby") && sala.area >= 90 && publico === "familia" && doPedido) w.baby = Math.min(12, F.pesos.baby);
  if (base.eletronicos > 0) w.eletronicos = base.eletronicos * (publico === "arcade" ? 0.94 : w.mundo ? 0.8 : 0.95);
  for (const a of Object.keys(w)) w[a] *= cheio;
  const op = { ...(P.opcoes || {}) }, junta = (a, itens, mais = {}) => { if (w[a] || a === "mundo") op[a] = { ...(op[a] || {}), ...mais, itens: unicos((op[a] || {}).itens || [], itens) }; }, m2 = w.mundo ? (sala.area * 0.62 * w.mundo) / Math.max(60, soma(Object.values(w))) : 0;
  junta("mundo", [...(F.mundo || []), ...(cobre.has("kids") && m2 >= 45 ? ["petala"] : []), ...((F.mundo || []).length ? RECHEIO.slice(0, Math.max(0, Math.round(m2 / 16) - F.mundo.length)) : [])], { feitios: F.feitios || {}, ...(F.base ? { mar: F.base } : {}) }); if ((F.blocos || []).length) junta("blocos", F.blocos); if ((F.parque || []).length) junta("parque", F.parque); if ((F.lojas || []).length) for (const a of ["vila", "blocos"]) op[a] = { ...(op[a] || {}), lojas: ((op[a] || {}).lojas || []).length ? op[a].lojas : F.lojas }; if (F.esporte) op.campo = { ...(op.campo || {}), esporte: F.esporte };
  // na sala grande a mesa dos pais entra junto; na pequena, só o que a pessoa pediu
  const faz = unicos(...(F.linha === "padrao" ? [P.faz || [], F.faz || []] : [F.faz || [], P.faz || []])).slice(0, miudo ? 2 : sala.area < 150 ? 3 : 5), apoio = sala.area >= 100 ? [...(P.apoio || []), ...(F.apoio || []).filter((a) => !(P.apoio || []).includes(a))] : P.apoio || [];
  return { k, nome, porque, linha: F.linha, formato: F.chave === "livre" ? "" : F.chave, F, principal: Object.keys(w).filter((a) => a !== "eletronicos").sort((a, b) => w[b] - w[a])[0] || "", ordem, alvo, lados, tema, ceu: F.ceu || "", pele: F.pele || {}, soltos: F.soltos || [], mini: GRANDES.includes(F.principal) ? [] : F.mundo || [], conta: F.conta || [], cobre, programa: { ...P, pesos: w, opcoes: op, faz, apoio, ...((F.maquinas || []).length ? { clima: F.maquinas } : {}), gosto: ap.itens, ...extra } };
}

/** Os conceitos da rodada, na ordem de tentar, separados por linha: { moderno: [...], padrao: [...], tematico: [...] }. */
function conceitos(pedido, catalogo, sala, ap, linhas) {
  const { programa: P, queixas = [], daIA = [], evitar = [] } = pedido, q = new Set(queixas), cabe = cabeEm(catalogo, sala, P), base = pesosDoPedido(P, q, ap, cabe), publico = publicoDe(P), alvo = L((ap.ocupacao || 64) + (q.has("apertado") ? -14 : 0) + (q.has("vazio") ? 10 : 0), 38, 80), cheio = q.has("apertado") ? 0.8 : 1;
  const forcado = (P.temas || []).length === 1 ? P.temas[0] : "", s = { publico, area: sala.area, lado: Math.min(sala.x1 - sala.x0, sala.z1 - sala.z0), pe: sala.pe, cabe, nao: P.nao, quer: P.quer, semGrande: !Object.keys(base).some((a) => (a === "principal" || GRANDES.includes(a)) && base[a] > 0), tema: forcado, rodada: pedido.rodada || 0, semente: marca(JSON.stringify(pedido.espaco.contorno)), gosto: ap, evitar, foraDeCor: q.has("cores"), porVez: 3 }, comum = { P, base, sala, cabe, q, alvo, ap, cheio, publico }, saida = {};
  const rep = catalogo.repertorio || [], achar = (k) => rep.find((f) => f.chave === k), quantos = Math.max(3, Math.round(12 / linhas.length));
  for (const linha of linhas) {
    const l = linha === "padrao" ? daCasa(pedido, catalogo, sala, ap, base, cabe, alvo, cheio) : [], jaTem = new Set(l.map((c) => c.k)), naCasa = new Set(["blocos", ...(P.principal || [])]);
    // no padrão da casa manda o brinquedo que a pessoa pediu; nas outras linhas, o formato
    const fs = formatosPara(rep, { ...s, linha }).filter((f) => linha !== "padrao" || (!jaTem.has(f.chave) && (publico !== "familia" || naCasa.has(f.principal) || (P.principal || []).every((k) => k === "mundo")))).slice(0, linha === "padrao" ? 3 : quantos); if (!fs.length && !l.length) fs.push(formatoLivre(linha, { ...s }));
    const meus = fs.map((f, i) => doFormato(f, { ...comum, ordem: i })), ia = [];
    for (const c of daIA) {
      const F0 = achar(c.formato), dela = c.linha && LINHAS[c.linha] ? c.linha : F0 ? F0.linha : (c.pesos || {}).mundo ? "moderno" : "padrao"; if (dela !== linha) continue; const w = Object.fromEntries(Object.entries(c.pesos || {}).filter(([k, v]) => v > 0 && (k === "eletronicos" || cabe(k)))); if (!Object.keys(w).length && !F0) continue;
      const F = { ...(F0 || formatoLivre(linha, s)), chave: F0 ? F0.chave : "livre", linha, ...((c.mundo || []).length ? { mundo: c.mundo } : F0 ? {} : { mundo: [] }), ...(c.feitios && Object.keys(c.feitios).length ? { feitios: c.feitios } : {}), ...((c.blocos || []).length ? { blocos: c.blocos } : {}), ...((c.parque || []).length ? { parque: c.parque } : {}), ...(c.pele ? { pele: Object.fromEntries(["blocos", "vila", "linha", "brinquedao"].map((k) => [k, c.pele])) } : F0 ? {} : { pele: {} }), ...(c.ceu ? { ceu: c.ceu } : {}), faz: (c.faz || []).length ? c.faz : F0 ? F0.faz : [], soltos: F0 ? F0.soltos : [] };
      const x = doFormato(F, { ...comum, k: "ia", nome: c.nome, porque: c.porque, tema: c.tema || F.tema, lados: c.lado ? [c.lado] : [0, -1, 1], alvo: c.ocupacao ? L(c.ocupacao, 35, 82) : alvo }); if (Object.keys(w).length) { x.programa.pesos = w; x.principal = Object.keys(w).filter((k) => k !== "eletronicos").sort((a, b) => w[b] - w[a])[0] || ""; } x.programa.itens = [...(P.itens || []), ...(c.maquinas || []).filter((m) => !(P.itens || []).some((i) => String(i.id) === String(m.id)))]; ia.push(x);
    }
    // a cor da casa: a que o pedido traz, se for da linha; senão, uma por rodada
    const cores = [...(P.temas || []).filter((t) => linha !== "padrao" || TEMAS_DA_LINHA.padrao.includes(t)), ...TEMAS_DA_LINHA[linha]].filter((t, i, a) => a.indexOf(t) === i && (publico !== "baby" || linha !== "padrao" || ["natural", "branco", "colorido"].includes(t))), ruins = new Set(q.has("cores") ? evitar.map((e) => e.tema) : []), ordem = [...cores].sort((a, b) => (ruins.has(a) ? 9 : 0) - (ruins.has(b) ? 9 : 0) || (ap.temas[b] || 0) - (ap.temas[a] || 0)), daVez = (i) => ordem[(i + (pedido.rodada || 0)) % Math.max(1, ordem.length - ruins.size || 1)] || ordem[0];
    saida[linha] = [...ia, ...(linha === "padrao" ? intercala(meus, l) : meus)].map((c, i) => ({ ...c, linha, tema: forcado || (c.tema && !ruins.has(c.tema) ? c.tema : daVez(i)) }));
  }
  return saida;
}
const intercala = (a, b) => { const s = []; for (let i = 0; i < Math.max(a.length, b.length); i++) { if (b[i]) s.push(b[i]); if (a[i]) s.push(a[i]); } return s; };

/** Os conceitos da linha padrão: o que a fábrica já faz bem, cada um com um gesto que se conta numa frase. */
function daCasa(pedido, catalogo, sala, ap, base, cabe, alvo, cheio) {
  const { programa: P, queixas = [] } = pedido, q = new Set(queixas), W = Math.max(sala.x1 - sala.x0, sala.z1 - sala.z0), nomeDaArea = (k) => (catalogo.areas[k] || {}).nome || k;
  let principais = P.pesos.principal ? (P.principal || []).filter((k) => k !== "mundo" && cabe(k)) : [""]; if (P.pesos.principal && !principais.length) principais = ["blocos", "vila", "linha", "kids"].filter(cabe); if (!principais.length) principais = [""];
  // o que a equipe mais aprova vem primeiro; o que já foi recusado nesta conversa vai para o fim
  const usados = new Set(q.has("outras") ? (pedido.evitar || []).map((e) => e.principal) : []), ordem = new Map(principais.map((k, i) => [k, i * 0.25 - (ap.areas[k] || 0) + (usados.has(k) ? 3 : 0)])); principais = [...principais].sort((a, b) => ordem.get(a) - ordem.get(b));
  const eletro = (P.pesos.eletronicos || 0) > 0, pequenos = ["baby", "kids"].filter((k) => (P.pesos[k] || 0) > 0 && cabe(k)), saida = [];
  const por = (k, nome, porque, pesos, mais = {}) => { for (const [i, pr] of (mais.principais || principais.slice(0, 3)).entries()) { const w = { ...pesos }; if (w.principal) { if (pr) w[pr] = (w[pr] || 0) + w.principal; delete w.principal; } const lp = (P.blocos || [])[(i + saida.length) % Math.max(1, (P.blocos || []).length)] || [], op = { ...(P.opcoes || {}) }; if (lp.length && !((op.blocos || {}).itens || []).length) op.blocos = { ...(op.blocos || {}), itens: lp }; saida.push({ k, nome: typeof nome === "function" ? nome(pr) : nome, porque: typeof porque === "function" ? porque(pr) : porque, principal: pr, ordem: i, alvo: mais.alvo || alvo, lados: mais.lados || [0, -1, 1], tema: mais.tema || "", programa: { ...P, pesos: w, opcoes: op, ...(mais.programa || {}), gosto: ap.itens } }); } };
  // OS CAMINHOS COM ASSINATURA: o brinquedão desenhado para a sala, com um gesto que se conta numa frase
  const sob = P.pesos.principal && cabe("blocos") && !(P.principal || []).includes("parque"), itensPedidos = ((P.opcoes || {}).blocos || {}).itens || [], gesto = (k, nome, porque, itens, pesos, mais = {}) => { const op = { ...(P.opcoes || {}), blocos: { ...((P.opcoes || {}).blocos || {}), itens: [...new Set([...itens, ...itensPedidos])] } }; por(k, nome, porque, VEZES(pesos, () => cheio), { principais: ["blocos"], ...mais, programa: { opcoes: op, ...(mais.programa || {}) } }); };
  if (sob && !(q.has("outras") && usados.has("blocos") && principais.length > 2)) {
    if (sala.pe >= 3.3 && base.eletronicos && W >= 6) gesto("suspenso", "O circuito passa por cima", "As crianças atravessam lá no alto e as máquinas ficam embaixo: o mesmo metro quadrado trabalha duas vezes.", ["maquinas", "tunel", "redev", "toboga"], VEZES(base, (k) => (k === "principal" ? 1.35 : k === "eletronicos" ? 1.3 : 0.85)));
    if (sala.pe >= 3.05 && sala.area >= 60 && W >= 8.5) gesto("estadio", "Estádio dentro do brinquedo", "Um campo com gol embaixo e as ondas por cima da torcida: futebol e aventura no mesmo brinquedo.", ["campo", "ondas", "toboga", "tunel"], VEZES(base, (k) => (k === "principal" ? 1.5 : 0.85)));
    gesto("mergulho", "Do tobogã para as bolinhas", "O percurso termina num tobogã que cai dentro da piscina de bolinhas: a fila anda sozinha.", ["piscina", "toboga", "tunel", "ondas", "redev"], VEZES(base, (k) => (k === "principal" ? 1.3 : 0.95)));
    if (sala.pe >= 3.05 && W >= 7) gesto("cidade", "Cidade das crianças", "Uma rua de lojinhas: umas dentro do brinquedo, outras em frente, e quem brinca de comprar vê quem escala.", ["lojas", "ondas", "toboga"], VEZES(base, (k) => (k === "principal" ? 1.3 : 0.9)), { programa: { faz: [...new Set([...(P.faz || []), "mercadinho", "sorveteria", "petshop", "hospital"])].slice(0, sala.area < 90 ? 2 : 4) } });
  }
  // o parque de trampolins também se conta numa frase
  if ((P.principal || []).includes("parque") && cabe("parque")) { const pedidos = ((P.opcoes || {}).parque || {}).itens || []; for (const [k, nome, porque, itens] of [["ninja", "A travessia ninja dá a volta", "Quem pula sobe, se pendura, se equilibra e volta: um circuito que não para, em volta das camas.", ["camas", "ninja", "wipeout", "equilibrio", "escalada"]], ["quadra", "Quadra em cima da cama", "Cesta e queimada nas camas elásticas: jogo de time, que traz turma e faz torcida.", ["camas", "basquete", "queimada", "inclinada", "cotonete"]], ["voo", "Do alto para a espuma", "Tirolesa, plataforma e escorregador terminando no fosso de espuma: é o salto que todo mundo filma.", ["camas", "tirolesa", "pulo", "fosso", "escorrega"]]]) por(k, nome, porque, VEZES(base, () => cheio), { principais: ["parque"], programa: { opcoes: { ...(P.opcoes || {}), parque: { ...((P.opcoes || {}).parque || {}), itens: [...new Set([...itens, ...pedidos])] } } } }); }
  if (!P.pesos.principal && !eletro && base.baby) { por("vilinha", "Vilinha dos pequenos", "Cozinha, mercadinho e sorveteria na altura deles, abertos para a área macia: engatinham de uma casa para a outra.", VEZES(base, () => 0.92 * cheio), { programa: { faz: [...new Set([...(P.faz || []), "mercadinho", "sorveteria"])].slice(0, sala.area < 40 ? 3 : 5) } }); por("descobrir", "Canto de descobrir", "Painel de tocar na parede e o cantinho de leitura junto dos pais; o meio fica livre para engatinhar.", VEZES(base, () => 0.95 * cheio), { programa: { faz: [...new Set(["painel_sensorial", "pufes", ...(P.faz || [])])].slice(0, 4) } }); }
  if (base.brinquedao && !P.pesos.principal) por("torreloja", "Vila aos pés da torre", "A torre no fundo e as lojinhas de faz de conta na frente dela: os maiores escalam e os menores brincam de comprar.", VEZES(base, (k) => (k === "eletronicos" ? 0.85 : 1) * cheio), { programa: { faz: [...new Set([...(P.faz || []), "mercadinho", "sorveteria", "petshop"])].slice(0, sala.area < 90 ? 2 : 3) } });
  // o arcade também tem caráter: a família de máquinas que manda, e as outras acompanham
  if (eletro && ((P.pesos.eletronicos || 0) >= 60 || (!P.pesos.principal && P.pesos.eletronicos >= 20))) for (const [k, nome, porque, clima] of [["corrida", "Pista de corrida", "Os simuladores lado a lado, virados para quem passa: um chama o outro para correr.", ["simulador"]], ["disputa", "Arena de disputa", "Air game, basquete, boliche e pebolim perto uns dos outros: tudo para jogar de dois.", ["hockey", "basquete", "boliche", "pebolim"]], ["classico", "Fliperama e tiro ao alvo", "O corredor de telas e de mira, para os maiores e para os pais.", ["fliperama", "pinball", "tiro"]], ["miudos", "Primeiras máquinas", "As de montar e balançar na frente, na altura dos pequenos.", ["montaria", "carrossel"]]]) por(k, nome, porque, VEZES(base, () => cheio), { principais: principais.slice(0, 2), programa: { clima } });
  if (principais[0]) por("estrela", (p) => `${nomeDaArea(p)} como estrela`, (p) => `${nomeDaArea(p)} é a primeira coisa que se vê da entrada, e o resto acompanha.`, VEZES(base, (k) => (k === "principal" ? 1.4 : k === "eletronicos" ? 0.7 : 0.9) * cheio));
  por("equilibrio", (p) => (p ? `Equilíbrio com ${nomeDaArea(p)}` : "Tudo na medida"), "Cada parte do pedido com a sua fatia do espaço, sem uma atropelar a outra.", VEZES(base, () => cheio));
  if (ap.programa) { const w = Object.fromEntries(Object.entries(ap.programa).filter(([k]) => k === "eletronicos" ? eletro : cabe(k) && (k in base || principais.includes(k)))); if (eletro && !w.eletronicos) w.eletronicos = base.eletronicos || 20; if (Object.keys(w).filter((k) => k !== "eletronicos").length) por("equipe", "Do jeito que a equipe aprova", `Segue a mistura dos projetos parecidos que vocês aprovaram${(ap.gostam || []).length ? `: ${lista(ap.gostam.map(nomeDaArea))} aparecem mais` : ""}.`, w, { principais: [Object.keys(w).filter((k) => k !== "eletronicos").sort((a, b) => w[b] - w[a])[0]] }); }
  if (pequenos.length && (principais[0] || eletro)) por("familia", "Família com pequenos", `${lista(pequenos.map(nomeDaArea))} com mais lugar, perto da entrada e dos pais.`, VEZES(base, (k) => (pequenos.includes(k) ? 1.7 : 0.85) * cheio));
  if (eletro && !q.has("menos_maquinas") && Object.keys(base).length > 1) por("giro", "Mais máquinas, mais giro", "As máquinas nas paredes trabalham o tempo todo; o brinquedo segura as famílias.", VEZES(base, (k) => (k === "eletronicos" ? 1.6 : 0.8) * cheio));
  if (!q.has("vazio")) por("folgado", "Circulação larga", "Menos coisas e corredores maiores: dá para passar carrinho e fazer fila.", VEZES(base, () => 0.78 * cheio), { alvo: L(alvo - 8, 36, 72) });
  return saida;
}

/* ---------------------------------------------------------------- a crítica */
export const CRITERIOS = { seguranca: "Passagem e segurança", espaco: "Uso do espaço", brincar: "Variedade de brincadeiras", sintonia: "Um brinquedo puxa o outro", entrada: "O que se vê da entrada", fluxo: "Cada coisa no lugar certo", gosto: "Gosto da equipe" };
const PESO = { seguranca: 0.26, espaco: 0.18, brincar: 0.17, sintonia: 0.13, entrada: 0.11, fluxo: 0.1, gosto: 0.05 };
/** O que a criança FAZ em cada coisa: é a variedade disto que tira o projeto do comum. */
const NO_BLOCO = { campo: "fazer gol", loja: "faz de conta", piscina: "mergulhar nas bolinhas", cubos: "mergulhar nas bolinhas", cama: "pular", camas: "pular", inclinada: "pular", rampa: "pular", percurso: "atravessar obstáculos", sacos: "atravessar obstáculos", rolos: "atravessar obstáculos", triangulos: "atravessar obstáculos", almofadas: "atravessar obstáculos", varas: "atravessar obstáculos", escorregador: "escorregar", escorrega: "escorregar", toboga: "escorregar", ondas: "subir as ondas", tunel: "passar pelo túnel", redev: "andar na rede", redonda: "escalar", muro: "escalar", escalada: "escalar", basquete: "fazer cesta", queimada: "jogar queimada", fosso: "mergulhar na espuma", pulo: "saltar da plataforma", ninja: "se pendurar", wipeout: "desviar", cotonete: "duelar", equilibrio: "se equilibrar", radical: "manobrar", tirolesa: "voar na tirolesa",
  cupula: "faz de conta", capsula: "subir na torre", nave: "fazer chover bolinhas", robo: "passar por dentro do robô", vulcao: "escalar", pistas: "escorregar", tubo: "escorregar", sacada: "olhar lá de cima", ponte: "atravessar a ponte", teia: "andar na rede", chafariz: "soprar as bolinhas", telao: "acertar o alvo", bicho: "montar no bicho macio", boia: "descer de boia", barco: "comandar o barco", giro: "passar pelo túnel", petala: "pular", bolao: "rolar o bolão", areia: "cavar na areia", sombra: "brincar com a luz",
  carrossel: "girar no carrossel", tambor: "escorregar", tunelar: "atravessar pelo alto", laser: "desviar dos raios de luz", casulos: "balançar no casulo", castelo: "escorregar", cordas: "atravessar obstáculos", trem: "passear de trenzinho" };
/** A vida do bloco: { nome, faz, como } (o que ele diz de si, mundo.js, ou o que historia.js conta); null enquanto ele não tem a dele. */
const vidaDe = (b) => { try { const v = (MUNDO.vidaDe && MUNDO.vidaDe(b)) || (HISTORIA.vidaDaPeca && b.t !== "vao" ? HISTORIA.vidaDaPeca(b) : null); return v && v.nome ? v : null; } catch { return null; } };
/** O que acontece na ideia, peça por peça e sem repetir: [{ nome, faz, como }], da maior para a menor. */
export function funcoes(objetos) { const l = [], tem = new Set(), poe = (t, v) => { if (v && !tem.has(v.nome)) { tem.add(v.nome); l.push({ t, nome: v.nome, faz: v.faz || "", como: v.como || "" }); } }; for (const o of [...objetos].filter((o) => o.tipo === "area" && (o.blocos || []).length).sort((a, b) => b.w * b.d - a.w * a.d)) { if (o.pele) poe("pele", vidaDaPele(o.pele)); for (const b of [...o.blocos].sort((a, c) => ((BLOCOS[c.t] || {}).heroi || 0) - ((BLOCOS[a.t] || {}).heroi || 0) || c.w * c.d - a.w * a.d)) poe(b.t, vidaDe(b)); } return l; }
const NA_AREA = { vila: ["faz de conta", "escorregar", "atravessar obstáculos"], linha: ["escorregar", "mergulhar nas bolinhas", "atravessar obstáculos"], brinquedao: ["escorregar", "escalar", "atravessar obstáculos"], kids: ["escorregar", "mergulhar nas bolinhas"], camakids: ["pular"], baby: ["engatinhar e explorar"], campo: ["fazer gol"], esportivo: ["fazer gol", "fazer cesta", "pular"], trampolim: ["pular", "fazer cesta"], ninja: ["se pendurar", "se equilibrar"], mundo: ["mergulhar nas bolinhas"] };
const NA_MAQUINA = { hockey: "disputar no air game", montaria: "balançar", basquete: "fazer cesta", fliperama: "jogar na tela", boliche: "derrubar pinos", carrossel: "girar", simulador: "pilotar", tiro: "acertar o alvo", pebolim: "fazer gol", pinball: "jogar na tela", playground: "escorregar", cama_elastica: "pular" };
export function brincadeiras(objetos, catalogo) { const s = new Set(); for (const o of objetos) { if (o.tipo === "area") for (const v of (o.blocos || []).length ? [...o.blocos.map((b) => NO_BLOCO[b.t]), ...(o.area === "mundo" && !o.base && o.blocos.length > 1 ? NA_AREA.mundo : [])] : NA_AREA[o.area] || []) s.add(v); else if (o.tipo === "item") s.add(NA_MAQUINA[(itemDe(o.ref, catalogo) || {}).desenho]); else if (o.tipo === "apoio") { const g = (APOIO[o.apoio] || {}).grupo; if (g === "fazdeconta") s.add("faz de conta"); if (g === "pequenos") s.add("engatinhar e explorar"); } } s.delete(undefined); return [...s]; }
/** Quem combina com quem, e até que distância (m) um ainda puxa o outro. */
const kinds = (o, catalogo) => { if (o.tipo === "area" && o.area === "mundo" && (o.blocos || []).length === 1) return ["forma"]; if (o.tipo === "area") return [o.area, ...(["trampolim", "ninja", "parque"].includes(o.area) ? ["radical"] : []), ...(["campo", "esportivo"].includes(o.area) || (o.blocos || []).some((b) => b.t === "campo") ? ["bola"] : []), ...((o.blocos || []).some((b) => b.t === "loja") || o.area === "vila" ? ["lojas"] : []), ...(["baby", "kids", "camakids"].includes(o.area) ? ["pequenos"] : ["brinquedo"])]; if (o.tipo === "item") { const i = itemDe(o.ref, catalogo) || {}; return [i.desenho, "maquina", ...(/kids|minions|hammer|sorvet|xícara|balde/i.test(i.nome || "") ? ["miuda"] : [])]; } if (o.tipo === "apoio") { const g = (APOIO[o.apoio] || {}).grupo; return [g === "fazdeconta" ? "loja" : g === "pequenos" ? "cantinho" : ["banco", "mesa", "sofa"].includes(o.apoio) ? "pais" : o.apoio]; } return []; };
const COMBINA = [["forma", ["forma", "brinquedo", "pequenos"], 2.6], ["loja", ["loja", "lojas", "pequenos"], 1.6], ["cantinho", ["baby", "pequenos"], 1.6], ["pais", ["pequenos", "brinquedo"], 3], ["baby", ["kids", "camakids", "cantinho", "loja", "forma"], 3], ["simulador", ["simulador"], 1.2], ["tiro", ["tiro", "simulador", "fliperama"], 1.5], ["basquete", ["bola", "basquete", "boliche", "hockey"], 2.5], ["boliche", ["basquete", "hockey", "bola"], 2.5], ["pebolim", ["hockey", "bola", "basquete"], 2.5], ["ninja", ["radical", "brinquedo"], 3.5], ["miuda", ["miuda", "pequenos", "loja"], 2.5], ["fliperama", ["fliperama", "simulador", "pinball", "tiro"], 1.2]];
const corta = (a, b, q) => { const c = cantos(q); for (let i = 0; i < 4; i++) { const p = c[i], r = c[(i + 1) % 4], d = (b[0] - a[0]) * (r[1] - p[1]) - (b[1] - a[1]) * (r[0] - p[0]); if (Math.abs(d) < 1e-9) continue; const t = ((p[0] - a[0]) * (r[1] - p[1]) - (p[1] - a[1]) * (r[0] - p[0])) / d, u = ((p[0] - a[0]) * (b[1] - a[1]) - (p[1] - a[1]) * (b[0] - a[0])) / d; if (t > 0 && t < 1 && u >= 0 && u <= 1) return true; } return false; };
/** O desenho de um brinquedo, feito uma vez só para cada arrumação dele: a crítica volta a ele muitas vezes. */
const FEITOS = new WeakMap(), montado = (o, doc) => { const k = [o.area, o.w, o.d, o.h, o.nx, o.nz, o.alto, o.base, o.pele, o.x, o.z, o.r, doc.tema].join("|"), m = FEITOS.get(o.blocos) || new Map(); if (m.has(k)) return m.get(k); let e; try { e = pecasDaArea(o, doc.espaco, doc.tema || "colorido"); } catch { e = { avisos: ["não deu para desenhar"] }; } const r = { avisos: e.avisos || [], ligacoes: e.ligacoes, blocos: e.blocos }; m.set(k, r); if (typeof o.blocos === "object" && o.blocos) FEITOS.set(o.blocos, m); return r; };
/** O circuito lá de cima, pelas ligações que o desenho abriu: { altos, ligados, avisos }. Bloco alto que não sobe, não atravessa ou não desce é peça solta. */
export function circuitoDe(o, doc) {
  const l = o.blocos || [], alto = (b) => { const B = BLOCOS[b.t] || {}; return B.alta && !B.liga && !B.livre; }, altos = l.filter(alto); if (!MUNDO.circuitosDoMundo || l.length < 2) return { altos: altos.length, ligados: altos.length, avisos: [] }; let g = []; try { g = MUNDO.circuitosDoMundo(l); } catch { g = []; }
  const fora = g.filter((c) => !c.inteiro).flatMap((c) => c.membros.map((i) => l[i])).filter((b) => b && alto(b)); return { altos: altos.length, ligados: altos.length - fora.length, avisos: fora.map((b) => `${(vidaDe(b) || BLOCOS[b.t]).nome} ficou sem ligação lá em cima.`) };
}
const avisosDe = (o, doc) => unicos(montado(o, doc).avisos, o.area === "mundo" ? circuitoDe(o, doc).avisos : []);
/** O caminho que a criança faz, em palavras e só pelo que está ligado de verdade: "sobe pelo Robô Porteiro, Ponte das Fitas, desce pela Pista da Largada". */
const percursoEm = (o, doc) => { try { return HISTORIA.percursoDe ? HISTORIA.percursoDe(o, montado(o, doc)) : ""; } catch { return ""; } };
export function criticar(doc, catalogo, ctx) {
  const { sala, pedido, ap } = ctx, c = conferir(doc, catalogo), erros = c.problemas.filter((p) => p.nivel === "erro").length, avisos = c.problemas.length - erros, areas = doc.objetos.filter((o) => o.tipo === "area" || (o.tipo === "item" && (itemDe(o.ref, catalogo) || {}).tipo === "grande")), maq = doc.objetos.filter((o) => o.tipo === "item" && !areas.includes(o)), maior = [...areas].sort((a, b) => b.w * b.d - a.w * a.d)[0], n = c.numeros, alvo = ctx.alvo || 64, livres = vaos(doc, catalogo, { quantos: 2 }), sobra = livres[0] ? livres[0].area / sala.area : 0, s = {}, porta = sala.portas[0] ? sala.portas[0].meio : ((l) => (l ? [(l.a[0] + l.b[0]) / 2, (l.a[1] + l.b[1]) / 2] : [0, sala.z1]))(sala.lados.find((l) => l.tipo === "aberto"));
  // a estrutura de cada brinquedo também tem de fechar: peça sem apoio ou acesso faltando pesa como erro
  const soltos = doc.objetos.filter((o) => o.tipo === "area" && (o.blocos || []).length).map((o) => [o, avisosDe(o, doc)]).filter((x) => x[1].length), mares = doc.objetos.filter((o) => o.tipo === "area" && o.area === "mundo" && (o.blocos || []).length > 1).map((o) => circuitoDe(o, doc)); s.seguranca = L(100 - erros * 24 - avisos * 6 - soltos.length * 18, 0, 100);
  s.espaco = L(100 - Math.max(0, Math.abs(n.ocupacao - alvo) - 7) * 2.4 - Math.max(0, sobra - 0.13) * 170, 0, 100);
  const pediu = new Set(Object.entries(pedido.programa.pesos || {}).filter(([k, v]) => v > 0 && k !== "principal").map(([k]) => (k === "eletronicos" ? "maquina" : familiaDe({ tipo: "area", area: k })))); if ((pedido.programa.pesos || {}).principal) pediu.add("*"); const tem = new Set(doc.objetos.map((o) => familiaDe(o, catalogo))), cobre = new Set([...(ctx.cobre || [])].map((a) => familiaDe({ tipo: "area", area: a }))), falta = [...pediu].filter((k) => (k === "*" ? !areas.length : !tem.has(k) && !cobre.has(k)));
  const acoes = brincadeiras(doc.objetos, catalogo), meta = L(3.5 + sala.area / 22, 4, 13); s.brincar = L((acoes.length / meta) * 100 - falta.length * 30 - (maq.length > 3 ? Math.max(0, 0.7 - new Set(maq.map((o) => o.ref)).size / maq.length) * 70 : 0) - (ctx.faltou || 0) * 15, 0, 100);
  let tapam = [], solitas = []; if (maior) { // da porta, quanto do brinquedo principal se enxerga por cima do que está no caminho
    const q = corpoDe(maior), altas = doc.objetos.filter((o) => o !== maior && o.tipo !== "peca" && (o.h || (o.tipo === "area" ? 2 : 1)) > 1.35).map(corpoDe), m = q.hw * 0.75, pts = [-1, -0.33, 0.33, 1].map((k) => [q.cx + (maior.d ? q.c * k * m : 0) + q.s * q.hd * 0.9, q.cz - q.s * k * m + q.c * q.hd * 0.9]), ve = pts.filter((p) => !altas.some((a) => corta(porta, p, a))).length / 4; tapam = doc.objetos.filter((o) => (o.tipo === "item" || o.tipo === "apoio") && (o.h || 1) > 1.35 && !o.travado && pts.some((p) => corta(porta, p, corpoDe(o)))); const olha = ((porta[0] - q.cx) * q.s + (porta[1] - q.cz) * q.c) / (Math.hypot(porta[0] - q.cx, porta[1] - q.cz) || 1); s.entrada = L(35 + ve * 45 + Math.max(0, olha) * 20, 0, 100);
  } else s.entrada = maq.length ? 80 : 40;
  const dist = (o, p) => { const q = corpoDe(o); return Math.max(0, Math.hypot(q.cx - p[0], q.cz - p[1]) - Math.min(q.hw, q.hd)); }, vao = (a, b) => { const p = corpoDe(a), q = corpoDe(b); return Math.hypot(Math.max(p.x0 - q.x1, q.x0 - p.x1, 0), Math.max(p.z0 - q.z1, q.z0 - p.z1, 0)); }; let f = 100; const rec = doc.objetos.find((o) => o.apoio === "recepcao"), baby = doc.objetos.find((o) => o.tipo === "area" && o.area === "baby");
  if (rec) f -= L(dist(rec, porta) - 3.5, 0, 8) * 6; if (baby) { if (maq.some((m) => vao(m, baby) < 0.9)) f -= 14; if (dist(baby, porta) < 1.8) f -= 12; }
  // a máquina e o móvel de encostar precisam de costas: parede, outra máquina ou um brinquedo atrás deles
  { const deCostas = [...maq.filter((m) => (itemDe(m.ref, catalogo) || {}).parede), ...doc.objetos.filter((o) => o.tipo === "apoio" && (APOIO[o.apoio] || {}).parede)], sem = deCostas.filter((m) => { const q = corpoDe(m), p = [q.cx - q.s * (q.hd + 0.3), q.cz - q.c * (q.hd + 0.3)]; return p[0] > sala.x0 + 0.05 && p[0] < sala.x1 - 0.05 && p[1] > sala.z0 + 0.05 && p[1] < sala.z1 - 0.05 && !sala.lados.some((l) => { const t = (p[0] - l.a[0]) * l.n[0] + (p[1] - l.a[1]) * l.n[1]; return Math.abs(t) < 0.25; }) && !doc.objetos.some((o) => { if (o === m || o.tipo === "peca") return false; const k = corpoDe(o); return p[0] > k.x0 - 0.15 && p[0] < k.x1 + 0.15 && p[1] > k.z0 - 0.15 && p[1] < k.z1 + 0.15; }); }); if (deCostas.length) f -= (sem.length / deCostas.length) * 40; solitas = sem; }
  if (maq.length > 2) { const so = maq.filter((m) => { const q = corpoDe(m); return !maq.some((o) => o !== m && vao(m, o) < 0.7) && !sala.lados.some((l) => { const t = (q.cx - l.a[0]) * l.n[0] + (q.cz - l.a[1]) * l.n[1]; return t > 0 && t < m.d / 2 + 0.6; }); }); f -= (so.length / maq.length) * 45; solitas = unicos(solitas, so); } if (n.ocupacao > 82) f -= 15; s.fluxo = L(f, 0, 100);
  const tipos = doc.objetos.map((o) => [o, kinds(o, catalogo)]), pares = []; for (const [o, k] of tipos) for (const [quem, comQuem, ate] of COMBINA) { if (!k.includes(quem)) continue; const par = tipos.filter(([x, y]) => x !== o && y.some((t) => comQuem.includes(t))); if (par.length) pares.push(L(1.35 - Math.min(...par.map(([x]) => vao(o, x))) / (ate * 2), 0, 1)); } s.sintonia = pares.length ? L((soma(pares) / pares.length) * 100, 0, 100) : 65;
  // no mundo, o que liga é o circuito lá de cima: alto que não leva a lugar nenhum derruba a ideia
  const altos = soma(mares.map((m) => m.altos)); if (altos > 1) s.sintonia = s.sintonia * 0.45 + (soma(mares.map((m) => m.ligados)) / altos) * 55; const pecas = new Set(doc.objetos.flatMap((o) => (o.tipo === "area" ? [o.area, ...(o.blocos || []).map((b) => b.t)] : []))), semPeca = (ctx.conta || []).filter((t) => !pecas.has(t));
  const g = [...areas.map((o) => ap.areas[o.area]), ...new Set(maq.map((o) => ap.itens[String(o.ref)])), ap.temas[doc.tema]].filter((v) => v !== undefined); s.gosto = L(70 + (g.length ? (soma(g) / g.length) * 60 : 0), 0, 100);
  // na rodada em que se pediu outra coisa, repetir a ideia recusada custa caro
  const igual = Math.max(0, ...(pedido.evitar || []).map((e) => parecidas(digital(doc.objetos), e.digital))), total = soma(Object.keys(PESO).map((k) => s[k] * PESO[k])) - igual * (pedido.queixas && pedido.queixas.includes("lugar") ? 34 : 24) - (erros ? 25 : 0) - soltos.length * 14 - semPeca.length * 10;
  return { total, soltos, semPeca, tapam, solitas, criterios: Object.fromEntries(Object.keys(CRITERIOS).filter((k) => k !== "gosto" || ap.n).map((k) => [k, Math.round(s[k])])), c, erros, livres, falta, acoes };
}
/** O que há e onde (em quadros de 2,5 m), com o peso do tamanho: serve para dizer se duas ideias são a mesma. */
export function digital(objetos) { const d = {}; for (const o of objetos) { if (o.tipo === "peca") continue; const k = o.area || o.ref || o.apoio || o.tipo, p = Math.sqrt(Math.max(0.3, o.w * o.d)); d[`${k}@${Math.round(o.x / 2.5)},${Math.round(o.z / 2.5)}`] = p; d["=" + k] = (d["=" + k] || 0) + p * 0.5; } return d; }
export function parecidas(a, b) { let i = 0, u = 0; for (const k of new Set([...Object.keys(a), ...Object.keys(b || {})])) { const x = a[k] || 0, y = (b || {})[k] || 0; i += Math.min(x, y); u += Math.max(x, y); } return u ? i / u : 0; }

/* ---------------------------------------------------------------- melhorar o que já está bom */
/** O brinquedo de blocos que cresceu sem ganhar módulo fica com peça esticada: a malha é refeita na medida em que ele parou. */
function acertarModulo(o, pe, P) {
  if (o.tipo !== "area" || !["mundo", "parque", "blocos"].includes(o.area) || (o.blocos || []).length < 2) return o; const V = medidasDe(o.area), c = V.coluna; if ((o.w - c) / o.nx <= V.maior + 1e-6 && (o.d - c) / o.nz <= V.maior + 1e-6) return o;
  const inteiro = (v) => c + Math.floor((v - c) / V.modulo + 1e-6) * V.modulo, n = noTamanho(o, inteiro(o.w), inteiro(o.d), { sala: { pe } }, P); return { ...n, w: o.w, d: o.d };
}
/** O mesmo brinquedo noutra medida: o de blocos, o parque e o mundo são redesenhados, com as mesmas brincadeiras pedidas. */
function noTamanho(o, w, d, ctx, P) { const op = (P.opcoes || {})[o.area] || {}, pe = ctx.sala.pe; if (o.area === "mundo") { const n = novoMundo(w, d, pe, o.semente || 1, { itens: op.itens, feitios: op.feitios, mar: o.base }); return { ...o, w: n.w, d: n.d, nx: n.nx, nz: n.nz, alto: n.alto, blocos: n.blocos }; } if (o.area === "blocos") { const n = novosBlocos(w, d, pe, o.semente || 1, { itens: op.itens, lojas: op.lojas }, op.texto ? { texto: op.texto } : {}); return { ...o, w: n.w, d: n.d, nx: n.nx, nz: n.nz, alto: n.alto, blocos: n.blocos }; } if (o.area === "parque") { const n = novoParque(w, d, pe, o.semente || 1, { itens: op.itens }); return { ...o, w: n.w, d: n.d, nx: n.nx, nz: n.nz, alto: n.alto, blocos: n.blocos }; } return { ...o, w, d }; }
function esticar(objetos, ideia, catalogo, ctx, veja, critica) {
  const P = ideia.conceito.programa, fixo = new Set([...(ctx.pedido.fixos || []), ...(ctx.pedido.partes || []).flatMap((p) => p.objetos)].map((o) => o.id)); let m = null;
  for (const o of objetos.filter((q) => q.tipo === "area" && !q.travado && !fixo.has(q.id) && !q.grupo && (q.blocos || []).length !== 1 && P.pesos && P.pesos[q.area]).sort((a, b) => b.w * b.d - a.w * a.d).slice(0, 4)) {
    const a = catalogo.areas[o.area], max = a.max_principal || a.max, V = ["blocos", "parque", "mundo"].includes(o.area) ? medidasDe(o.area).modulo : 0.5, [W, D] = [Math.max(...max), Math.min(...max)], ops = []; for (const i of [5, 4, 3, 2, 1, 0]) for (const k of [3, 2, 1, 0]) if (i + k) ops.push([i * V, k * V]); ops.sort((x, y) => (o.w + y[0]) * (o.d + y[1]) - (o.w + x[0]) * (o.d + x[1])); let achou = 0;
    for (const [dw, dd] of ops) {
      const w = o.w + dw, d = o.d + dd; if (Math.max(w, d) > W + 0.2 || Math.min(w, d) > D + 0.2) continue; const s = Math.sin((o.r || 0) * Math.PI / 180), c = Math.cos((o.r || 0) * Math.PI / 180); let n = null;
      for (const [ax, az] of [[1, 1], [-1, 1], [0, 1], [1, -1], [-1, -1], [0, -1], [1, 0], [-1, 0], [0, 0]]) { const lx = (ax * dw) / 2, lz = (az * dd) / 2, q = { ...o, w, d, x: Math.round((o.x + lx * c + lz * s) * 1000) / 1000, z: Math.round((o.z - lx * s + lz * c) * 1000) / 1000 }, vazio = o.blocos ? { ...q, area: "vila", blocos: undefined } : q, l = objetos.map((x) => (x.id === o.id ? vazio : x)), dc = { espaco: ctx.pedido.espaco, objetos: l }; if (conflito(dc, catalogo, [o.id], ctx.sala) || aperto(dc, catalogo, [o.id], ctx.sala)) continue; n = q; break; }
      if (!n) continue; const novo = noTamanho(n, w, d, ctx, P), l = objetos.map((x) => (x.id === o.id ? novo : x)), v = veja(l); if (v.total > critica.total + 0.3 && (!m || v.total > m.v.total)) m = { l, v, o, novo }; if (++achou >= 3) break;
    }
  }
  return m;
}
/** O que a crítica precisa saber de cada ideia: a meta dela, o que ela já atende e as peças que a história promete. */
const contexto = (ctx, x) => ({ ...ctx, alvo: x.conceito.alvo, faltou: x.faltou, cobre: x.conceito.cobre, conta: x.conceito.conta });
function melhorar(ideia, catalogo, ctx, voltas) {
  const { pedido, ap } = ctx, P = ideia.conceito.programa, pode = { areas: new Set(Object.keys(P.pesos || {})), maquinas: (P.pesos.eletronicos || 0) > 0, apoio: new Set([...(P.faz || []), ...(P.apoio || [])]) }, fora = P.so ? catalogo.itens.filter((i) => !P.so.map(String).includes(String(i.id))).map((i) => i.id) : []; let { objetos, critica } = ideia; const fez = [];
  const doc = (l) => ({ espaco: pedido.espaco, tema: ideia.tema, objetos: l }), veja = (l) => criticar(doc(l), catalogo, contexto(ctx, ideia)), meus = new Set([...(pedido.fixos || []), ...(pedido.partes || []).flatMap((p) => p.objetos)].map((o) => o.id)), pedidas = new Set((P.itens || []).map((i) => String(i.id)));
  for (let v = 0; v < voltas; v++) {
    let mudou = false;
    for (const [o] of critica.soltos) { // a composição que não fecha é trocada por outra, na mesma medida
      const P0 = ideia.conceito.programa; for (let i = 1; i <= 8; i++) { const novo = noTamanho({ ...o, semente: (o.semente || 1) + i * 13 }, o.w, o.d, ctx, P0); if (avisosDe(novo, { espaco: pedido.espaco, tema: ideia.tema }).length) continue; const l = objetos.map((x) => (x.id === o.id ? novo : x)), n = veja(l); if (n.total > critica.total) { objetos = l; critica = n; mudou = true; break; } }
    }
    if (critica.c.problemas.length) { const r = acertarTudo(doc(objetos), catalogo), n = veja(r.doc.objetos); if (r.mexeu.length && n.total > critica.total) { objetos = r.doc.objetos; critica = n; mudou = true; fez.push(`afastei ${r.mexeu.length === 1 ? "uma coisa que estava apertada" : `${r.mexeu.length} coisas que estavam apertadas`}`); } }
    // o que tapa o brinquedo principal sai da frente; a máquina largada no meio do salão ganha uma parede, ou sai
    for (const [quem, frase] of [[critica.tapam.slice(0, 3), "saiu da frente do brinquedo principal"], [critica.solitas.slice(0, 3), "foi para junto da parede"]]) for (const o of quem) {
      if (meus.has(o.id) || o.travado || !objetos.some((x) => x.id === o.id)) continue; const resto = objetos.filter((x) => x.id !== o.id), t = testador({ espaco: pedido.espaco, objetos: resto }, catalogo), ops = [t({ ...o }, { semente: 3, serve: (c) => c.lado }).objeto, t({ ...o }, { semente: 5 }).objeto].filter(Boolean).map((n) => resto.concat([n])); if (o.tipo === "item" && !pedidas.has(String(o.ref))) ops.push(resto);
      let m = null; for (const l of ops) { const n = veja(l); if (n.total > critica.total + 0.4 && (!m || n.total > m.n.total)) m = { l, n }; } if (m) { const ficou = m.l.length === objetos.length; objetos = m.l; critica = m.n; mudou = true; fez.push(`${nomeDe(o, catalogo)} ${ficou ? frase : "saiu: ficava solta no meio do salão"}`); }
    }
    if (critica.c.numeros.ocupacao < ideia.conceito.alvo + 6) { const m = esticar(objetos, ideia, catalogo, ctx, veja, critica); if (m) { objetos = m.l; critica = m.v; mudou = true; fez.push(`${nomeDe(m.o, catalogo)} cresceu de ${metros(m.o.w)} × ${metros(m.o.d)} para ${metros(m.novo.w)} × ${metros(m.novo.d)} m, até usar o vão`); } }
    const vao = critica.livres[0]; if (vao && vao.area > 3 && critica.c.numeros.ocupacao < ideia.conceito.alvo + 5) {
      const l = sugerir(doc(objetos), catalogo, { fora, pode, gosto: { ...ap.itens, ...ap.areas }, porTipo: { brinquedos: 2, elementos: 0, maquinas: 3, faz: 2, colecao: 0 } }).sugestoes; let m = null; for (const s of l) { if (s.tipo === "faz" && objetos.some((o) => o.apoio && o.apoio === s.objetos[0].apoio)) continue; const n = veja(objetos.concat(s.objetos)); if (n.total > critica.total + 0.2 && (!m || n.total > m.n.total)) m = { s, n }; }
      if (m) { objetos = objetos.concat(m.s.objetos); critica = m.n; mudou = true; fez.push(`usei a sobra ${m.s.onde} para ${m.s.nome}`); }
    }
    if (!mudou) break;
  }
  // bloco alto que não ficou ligado a nada não vai para a tela: sem ele, o resto do brinquedo fecha
  for (const [o, av] of critica.soltos) { let b = objetos.find((x) => x.id === o.id), n = av.length; if (!b || meus.has(o.id) || (b.blocos || []).length < 3) continue; for (let volta = 0; volta < 3 && n; volta++) { let m = null; for (const q of b.blocos) { if (q.t === "portal") continue; const x = { ...b, blocos: b.blocos.filter((y) => y !== q) }, k = avisosDe(x, doc(objetos)).length; if (k < n && (!m || k < m.k || (k === m.k && q.w * q.d < m.q.w * m.q.d))) m = { x, k, q }; } if (!m) break; b = m.x; n = m.k; } if (n < av.length) { const l = objetos.map((x) => (x.id === o.id ? b : x)), c = veja(l); if (c.total > critica.total) { objetos = l; critica = c; } } }
  return { ...ideia, objetos, critica, fez: [...(ideia.fez || []), ...fez] };
}

/* ---------------------------------------------------------------- pensar */
const temasDe = (pedido, ap) => { const l = (pedido.programa.temas || []).slice(), ruins = new Set((pedido.queixas || []).includes("cores") ? (pedido.evitar || []).map((e) => e.tema) : []); const todos = l.length > 1 ? [...l, ...Object.entries(ap.temas).filter(([k, v]) => v > 0.25 && !l.includes(k)).map(([k]) => k), ...((pedido.queixas || []).includes("cores") ? (pedido.outrosTemas || []).filter((k) => !l.includes(k)) : [])] : l; const n = (k) => (ap.temas[k] || 0) - l.indexOf(k) * 0.05 - (ruins.has(k) ? 5 : 0); return [...todos].sort((a, b) => n(b) - n(a)); };
export function pensar(pedido, catalogo, { aoAndar = () => {} } = {}) {
  const { espaco, fixos = [], licoes = [], folego = 1 } = pedido; if (contornoTorto(espaco.contorno)) return { ideias: [], passos: [], plantas: 0 };
  const sala = prepararSala(espaco), ap = aprender(licoes, sala.area, pedido.referencias), ctx = { sala, pedido, ap }, passos = [], conta = { plantas: 0, fora: 0 }, diga = (fase, texto, f, mais = {}) => { if (texto && passos.at(-1) !== texto) passos.push(texto); aoAndar({ fase, texto, f, plantas: conta.plantas, fora: conta.fora, ...mais }); };
  const porta = sala.portas[0], W = sala.x1 - sala.x0, D = sala.z1 - sala.z0; diga("sala", `Medi a sala: ${metros(W)} × ${metros(D)} m, ${Math.round(sala.area)} m², pé-direito ${metros(sala.pe)} m${porta ? `, entrada de ${metros(porta.largura || 0)} m` : ""}${sala.obstaculos.length ? `, ${sala.obstaculos.length} pilar${sala.obstaculos.length > 1 ? "es" : ""} no caminho` : ""}.`, 0.02);
  diga("aprendi", ap.n ? `Lembrei de ${ap.n} decis${ap.n > 1 ? "ões" : "ão"} da equipe em salas parecidas${ap.ocupacao ? `: vocês costumam ocupar ${Math.round(ap.ocupacao)}% do espaço` : ""}.` : "Ainda não tenho decisões da equipe para salas assim: vou pelas regras da casa.", 0.04);
  const pedidas = (pedido.linhas || []).filter((k) => LINHAS[k]), linhas = pedidas.length ? unicos(pedidas) : Object.keys(LINHAS), quantas = pedido.quantas || 3, vez = Array.from({ length: Math.max(1, quantas) }, (_, i) => linhas[i % linhas.length]), daLinha = conceitos(pedido, catalogo, sala, ap, linhas);
  if (!linhas.some((l) => daLinha[l].length)) return { ideias: [], passos, plantas: 0 };
  // cada linha com a mesma chance, e nela todo conceito ganha a vez antes de qualquer um repetir: conceito, brinquedo principal e lado
  const tentativas = {}, max = Math.round(L((sala.area > 500 ? 21 : sala.area > 250 ? 30 : 39) * Math.min(1.35, folego), 6, 60)), cota = Math.max(3, Math.ceil(max / linhas.length)); for (const linha of linhas) { const cs = daLinha[linha], t = []; for (let volta = 0; volta < 9; volta++) for (const k of new Set(cs.map((c) => c.k + c.nome))) { const l = cs.filter((c) => c.k + c.nome === k), n = l.flatMap((c) => c.lados.map((lado, i) => ({ c, lado, n: c.ordem + i * 1.5 }))).sort((a, b) => a.n - b.n)[volta]; if (n) t.push(n); } tentativas[linha] = t.slice(0, cota); }
  const fila = []; for (let i = 0; i < cota; i++) for (const l of linhas) if (tentativas[l][i]) fila.push(tentativas[l][i]); const feitas = [], chaves = unicos(fila.map((t) => t.c.nome));
  diga("conceitos", `Pensei em ${chaves.length} caminhos: ${lista(chaves.slice(0, 4))}${chaves.length > 4 ? "…" : "."}`, 0.06);
  const mares = maresDaSala(espaco, catalogo, fixos, sala, pedido.programa), testar = (t) => { const x = montarIdeia(t, pedido, catalogo, sala, fixos, mares); x.critica = criticar({ espaco, tema: x.tema, objetos: x.objetos }, catalogo, contexto(ctx, x)); conta.plantas++; if (x.critica.erros || x.faltou || x.critica.soltos.length) conta.fora++; feitas.push(x); return x; };
  for (const [i, t] of fila.entries()) { const x = testar(t); diga("montar", i % 6 === 0 ? `Montando na medida real: ${t.c.nome}.` : "", 0.06 + 0.56 * ((i + 1) / fila.length), { amostra: x.objetos, tema: x.tema, linha: t.c.linha }); }
  // no moderno, sala que comporta um mar de bolinhas não fica só com forma solta
  const temMar = (x) => x.objetos.some((o) => o.area === "mundo" && (o.blocos || []).length > 1), naLinha = (x) => x.conceito.linha !== "moderno" || !(mares.inteiro || mares.medidas.length) || sala.area < 34 || !Object.keys(pedido.programa.pesos).some((k) => k === "principal" || GRANDES.includes(k)) || temMar(x), inteira = (x) => !x.faltou && !x.critica.erros, limpa = (x) => inteira(x) && !x.critica.soltos.length, completa = (x) => limpa(x) && !x.critica.semPeca.length;
  // a linha em que nada coube tenta o jeito mais simples dela, com cada vez menos coisa
  for (const linha of linhas) if (!feitas.some((x) => x.conceito.linha === linha && inteira(x) && naLinha(x))) for (const c of maisSimples(daLinha[linha][0], linha, pedido, sala, cabeEm(catalogo, sala, pedido.programa), ap)) { const x = testar({ c, lado: 0 }); diga("montar", "", 0.62, { amostra: x.objetos, tema: x.tema, linha }); if (inteira(x) && naLinha(x) && sala.area >= 40) break; }
  diga("criticar", `Montei ${conta.plantas} plantas e descartei ${conta.fora} por falta de passagem, por peça sem ligação ou porque algo não coube.`, 0.64);
  // as finalistas de cada linha: as melhores, sem levar a mesma planta duas vezes
  const propria = (x) => (x.conceito.k === "ia" ? 9 : x.conceito.formato || ASSINATURA.has(x.conceito.k) ? 7 : 0), cheias = sala.area > 500 || Math.max(...feitas.map((x) => x.objetos.length)) > 22, daFamilia = publicoDe(pedido.programa) === "familia", ja = new Set((pedido.evitar || []).flatMap((e) => [e.formato, e.conceito]).filter(Boolean)), valor = (x) => x.critica.total + propria(x) - (daFamilia && x.conceito.linha === "padrao" && SO_ARRUMACAO.has(x.conceito.k) ? 8 : 0) - (x.critica.soltos.length ? 10 : 0) - (naLinha(x) ? 0 : 25) - (ja.has(x.conceito.formato || x.conceito.k) ? 14 : 0), finais = [];
  for (const linha of linhas) {
    const meus = [], teto = Math.max(cheias ? 2 : 3, vez.filter((l) => l === linha).length * 2 + (linhas.length === 1 ? 1 : 0)), notas = feitas.filter((x) => x.conceito.linha === linha).sort((a, b) => valor(b) - valor(a)), leva = (l, por) => { for (const x of l) { if (meus.length >= teto) break; if (meus.includes(x) || meus.filter((y) => y.conceito.nome === x.conceito.nome).length >= por || meus.some((y) => parecidas(digital(x.objetos), digital(y.objetos)) > 0.86)) continue; meus.push(x); } };
    leva(notas.filter(completa), 1); leva(notas.filter(limpa), 1); leva(notas.filter(inteira), 1); if (meus.length < Math.min(2, teto)) leva(notas.filter(inteira), 9); if (!meus.length) leva(notas, 2); finais.push(...meus);
  }
  const boas = finais.map((x, i) => { const m = melhorar(x, catalogo, ctx, cheias ? 2 : 3); diga("melhorar", m.fez.length ? `Em “${m.conceito.nome}”, ${m.fez[0]}.` : "", 0.64 + 0.32 * ((i + 1) / finais.length)); return m; });
  // uma de cada linha, e que valha a pena comparar com as outras: com erro de física, de passagem ou de ligação só sai se a linha não der nada melhor
  const tres = [], serve = (l) => { for (const f of [completa, limpa, inteira, (x) => !x.critica.erros, () => true]) { const q = l.filter(f); if (q.length) return q; } return l; };
  for (const linha of vez) {
    const n = (x) => valor(x) - Math.max(0, ...tres.map((y) => parecidas(digital(x.objetos), digital(y.objetos)) * 34 + (y.conceito.nome === x.conceito.nome ? 14 : 0) + (y.tema === x.tema ? 5 : 0) + (y.conceito.principal && y.conceito.principal === x.conceito.principal ? 4 : 0))) - x.faltou * 12, l = serve(boas.filter((x) => x.conceito.linha === linha && !tres.includes(x) && !tres.some((y) => parecidas(digital(x.objetos), digital(y.objetos)) > 0.93))).sort((a, b) => n(b) - n(a)); if (l.length && (!l[0].critica.erros || !tres.length)) tres.push(l[0]);
  }
  nomesDiferentes(tres); const nomesDasLinhas = unicos(tres.map((x) => LINHAS[x.conceito.linha].nome.toLowerCase())); diga("pronto", tres.length ? `Fiquei com ${tres.length === 1 ? "a melhor" : `as ${tres.length} melhores`}${nomesDasLinhas.length > 1 ? `, uma de cada linha: ${lista(nomesDasLinhas)}` : ""}.` : "Nada passou na conferência.", 1);
  return { ideias: tres.map((x) => pronta(x, catalogo, ap, espaco, pedido.rodada || 0)), passos, plantas: conta.plantas, descartadas: conta.fora, licoes: ap.n };
}
/** Duas ideias nunca saem com o mesmo nome: a segunda diz em que é diferente. */
function nomesDiferentes(l) { const ha = new Set(); for (const x of l) { let n = x.conceito.nome; if (ha.has(n)) { const y = l.find((z) => z.conceito.nome === n), maq = (z) => z.objetos.filter((o) => o.tipo === "item").length, ops = [maq(x) > maq(y) ? "com mais máquinas" : "", x.critica.c.numeros.ocupacao < y.critica.c.numeros.ocupacao - 3 ? "mais aberto" : "", x.lado !== y.lado ? "do outro lado" : "", "outra arrumação", "mais um jeito", "de outro ângulo"].filter(Boolean); n = ops.map((t) => `${n}, ${t}`).find((t) => !ha.has(t)) || `${n} ${ha.size + 1}`; x.conceito = { ...x.conceito, nome: n }; } ha.add(n); } }

/** As medidas do mar pequeno (módulos), da maior para a menor: na sala em que o mundo inteiro (5 × 5 com a frente livre) não entra. */
const MARES_PEQUENOS = [[9, 5], [10, 4], [9, 4], [7, 5], [8, 4], [6, 5], [7, 4], [6, 4], [5, 5], [5, 4], [4, 4], [4, 3]];
/** O que cabe de mar nesta sala, com a recepção no lugar: { inteiro, medidas: [[w, d]] }. Medido uma vez por sala. */
function maresDaSala(espaco, catalogo, fixos, sala, programa) {
  const caixa = (programa.apoio || []).includes("recepcao") && sala.area >= 34 ? melhorDe(espaco, { pesos: {}, apoio: ["recepcao"] }, catalogo, fixos.map((o) => ({ ...o })), { nome: "", lado: 0 }, 7).objetos : fixos, t = testador({ espaco, objetos: caixa }, catalogo), cabe = ([w, d]) => !!t({ id: "mar", tipo: "conjunto", x: 0, y: 0, z: 0, r: 0, w, d, h: 2.6, uso: { frente: 1.2, tras: 0.02, lados: 0.05 }, conteudo: { nome: "", objetos: [{ id: "m", tipo: "area", area: "mundo", x: 0, z: 0, r: 0, w, d, h: 2.6 }] } }).objeto;
  return { inteiro: sala.area >= 60 && cabe([5.5, 5]) && cabe([6, 5]), medidas: sala.area > 170 ? [] : MARES_PEQUENOS.filter(([w, d]) => w * d <= sala.area * 0.54).filter(cabe) };
}
/** Uma planta para o conceito, na medida real: o que o motor pôs, com a malha certa, a fachada, o céu e as formas soltas do formato. */
function montarIdeia({ c, lado }, pedido, catalogo, sala, fixos, mares) {
  const { espaco } = pedido, pe = sala.pe, noPequeno = c.programa.pesos.mundo > 0 && !mares.inteiro && mares.medidas.length > 0, semente = marca([JSON.stringify(espaco.contorno), c.k, c.nome, c.principal, lado, pedido.rodada || 0].join("|")), P = noPequeno ? { ...c.programa, pesos: Object.fromEntries(Object.entries(c.programa.pesos).filter(([k]) => k !== "mundo")) } : c.programa, quer = noPequeno ? (c.programa.opcoes.mundo || {}).itens || [] : sala.area >= 24 ? c.mini || [] : [], conjunto = (o, nome) => blocoDoConjunto({ id: 0, nome, w: o.w, d: o.d, h: medidaDoElemento(o, espaco, c.tema)[2] || 2.6, objetos: [o] }, catalogo), forma = ([t, feitio]) => { const D = BLOCOS[t]; if (!D) return null; const curta = sala.area < 34; return novoElemento(t, { pe, ...(curta ? { largura: D.min[0], fundo: D.min[1] } : {}), dados: feitio ? { feitio } : {} }); };
  const promete = (t) => ((c.conta || []).includes(t) ? 0 : 1), pecas = (c.soltos || []).filter(([t]) => BLOCOS[t] && (!BLOCOS[t].alta || pe >= 2.7)).sort((a, b) => promete(a[0]) - promete(b[0])), semGrande = !GRANDES.includes(c.principal) || !(P.pesos[c.principal] > 0); let r = null, resto = pecas, custo = 1e9; const tenta = (conjuntos, sobra) => { const n = melhorDe(espaco, conjuntos.length ? { ...P, conjuntos: [...(P.conjuntos || []), ...conjuntos] } : P, catalogo, fixos.map((o) => ({ ...o })), { nome: "", lado }, semente), k = n.fora.filter((x) => x.exigido).length; if (k < custo) { custo = k; r = n; resto = sobra; } return !k; };
  // sem brinquedo grande, a peça principal é um mar pequeno com o circuito dentro ou, na sala miúda, uma forma só
  let ok = false, vezes = 0; if (semGrande && quer.length) for (const [w, d] of mares.medidas) { if (vezes >= 3) break; const feitios = ((P.opcoes || {}).mundo || {}).feitios, mar = ((P.opcoes || {}).mundo || {}).mar; let o = null; for (let i = 0; i < 4 && !o; i++) { const n = novoMundo(w, d, pe, (semente % 9999) + i * 17, { itens: quer, feitios, mar }); if (!avisosDe(n, { espaco, tema: c.tema }).length && !(c.conta || []).some((t) => quer.includes(t) && !n.blocos.some((b) => b.t === t))) o = n; } if (!o) continue; vezes++; ok = tenta([conjunto(o, "Mar de bolinhas")], []); if (ok) break; }
  if (!ok && semGrande && sala.area >= 18) { const l = pecas.filter(([t], i, a) => (c.conta || []).includes(t) && a.findIndex((x) => x[0] === t) === i).slice(0, 2), f = l.map(forma).filter(Boolean); if (f.length === 2) ok = tenta(f.map((o) => conjunto(o, o.nome)), pecas.filter((x) => !l.includes(x))); }
  if (!ok && semGrande && pecas.length) { for (let i = 0; i < Math.min(3, pecas.length) && !ok; i++) { const o = forma(pecas[i]); if (o) ok = tenta([conjunto(o, o.nome)], pecas.filter((_, j) => j !== i)); } } if (!ok) tenta([], pecas);
  const objetos = r.objetos.map((o) => { const n = acertarModulo(o, pe, P); const k = n.tipo === "area" && !n.pele && !fixos.some((x) => x.id === n.id) ? (c.pele || {})[n.area] : "", F = PELES[k]; return F && F.area.includes(n.area) && n.w >= F.minimo.largura && pe >= F.minimo.altura ? { ...n, pele: k } : n; });
  // as outras formas da história, no lugar que sobrou: poucas, para não virar enfeite espalhado
  let faltam = Math.min(resto.length, Math.floor(sala.area / 16)); for (const p of resto) { if (faltam <= 0) break; const o = forma(p); if (!o) continue; const t = testador({ espaco, objetos }, catalogo)(o, { semente: 1 + (semente % 97) }); if (t.objeto) { objetos.push(t.objeto); faltam--; } }
  // sala só com o balcão e o banco não é ideia
  return { conceito: c, lado, tema: c.tema || "", objetos, fora: r.fora, faltou: custo + (brincadeiras(objetos, catalogo).length ? 0 : 1) };
}
/** O conceito com cada vez menos coisa: sem os pequenos, sem o apoio, só o brinquedo, só as formas, só as máquinas. */
function maisSimples(c0, linha, pedido, sala, cabe, ap) {
  const P = pedido.programa, q = new Set(pedido.queixas || []), base = pesosDoPedido(P, q, ap, cabe), s = { publico: publicoDe(P), area: sala.area, lado: Math.min(sala.x1 - sala.x0, sala.z1 - sala.z0), pe: sala.pe, cabe, nao: P.nao, rodada: pedido.rodada || 0, semente: 1 }, F = formatoLivre(linha, s), livre = doFormato(F, { P, base, sala, cabe, q, alvo: 58, ap, cheio: 0.8, publico: s.publico }), c = c0 || livre, com = (x, pesos, mais = {}) => ({ ...x, linha, alvo: Math.min(x.alvo, 58), tema: (P.temas || []).length === 1 ? P.temas[0] : x.tema, programa: { ...x.programa, pesos, faz: [], conjuntos: P.conjuntos || [], ...mais }, cobre: new Set([...(x.cobre || []), "kids", "camakids", "baby"]) }), so = (x, f) => Object.fromEntries(Object.entries(x.programa.pesos).filter(([k]) => f(k)));
  return [...(s.publico === "baby" ? [com(c, c.programa.pesos, { apoio: [], faz: (c.programa.faz || []).slice(0, 1) }), com(c, {}, { apoio: ["recepcao"], faz: (c.programa.faz || []).slice(0, 3) })] : []), com(c, so(c, (k) => k !== "kids" && k !== "baby" && k !== "camakids")), com(livre, livre.programa.pesos), com(c, so(c, (k) => k === c.principal || k === "eletronicos"), { apoio: ["recepcao"] }), com({ ...livre, principal: "" }, base.eletronicos ? { eletronicos: 40 } : {}, { apoio: ["recepcao"] }), com({ ...livre, soltos: [], mini: [], principal: "" }, base.eletronicos ? { eletronicos: 40 } : Object.fromEntries([...(s.publico === "baby" ? ["baby"] : []), "kids", "camakids", "baby", "linha", "blocos"].filter(cabe).slice(0, 1).map((k) => [k, 40])), { apoio: [] })];
}
/** Temas em que o próprio piso já tem a ruazinha pintada: adesivo no chão cairia por cima dela. */
const COM_RUA = new Set(["cidade", "minicidade"]);
const temPorta = (q) => (q.sup.bloqueios.some((b) => b.jeito === "porta") ? 1 : 0);
/**
 * O ambiente da ideia: um papel de parede do tema em toda a volta (a arte continua de uma parede para a outra), o céu do
 * formato e de 3 a 8 adesivos onde se enxerga, dois deles de brincar no chão; na linha temática, o nome da história vai na
 * parede. Mesma ideia, mesmo ambiente; na rodada nova, outro.
 */
function ambienteDaIdeia(C, tema, espaco, objetos, catalogo, rodada = 0) {
  const l = muraisDo(tema), n = marca(C.k + C.linha) + rodada, mural = l.length ? l[n % l.length] : "", ambiente = { ...(mural ? { paredes: espaco.contorno.map((_, i) => (((espaco.arestas || [])[i] || "parede") === "parede" ? { mural } : {})) } : {}), ...(C.ceu ? { ceu: C.ceu } : {}) }, doc = { espaco, objetos, tema, ambiente }, m2 = prepararSala(espaco).area, da = adesivosDaHistoria(tema, C.formato, publicoDe(C.programa || {})), artes = adesivosDo(tema).filter((k) => da.paredes.includes(ADESIVOS[k].fam)), doChao = da.chao.filter((k) => ADESIVOS[k]);
  try { // sem adesivo a ideia continua boa: nada aqui derruba uma planta pronta
    let letreiro = null; const chao = m2 >= 36 && !COM_RUA.has(tema); // o nome da história fica de frente para quem entra: parede sem porta primeiro
    if (C.linha === "tematico" && C.formato && C.nome.length <= 28) for (const { i, sup } of paredesBoas(doc, catalogo).filter((q) => q.sup.L >= 3).sort((a, b) => temPorta(a) - temPorta(b) || b.area - a.area)) if ((letreiro = porAdesivo(doc, { parede: i }, { arte: "texto", texto: C.nome, letra: ["bloco", "arco", "fita"][n % 3], w: Math.min(3.4, sup.L * 0.42) }, catalogo, { visivel: true, olhos: sup.A * 0.7, menor: 0.6 }))) break;
    porAdesivos(doc, { tema, quantos: Math.max(chao ? 2 : 3, Math.min(chao ? 6 : 8, Math.round(2 + m2 / 30))) - (letreiro ? 1 : 0), sorte: 1 + (n % 997), catalogo, piso: chao, doChao, ...(artes.length > 3 ? { artes } : {}) });
  } catch { /* parede estranha: fica só o papel */ }
  return doc.ambiente;
}
/** O que a tela precisa de cada ideia, com o porquê em palavras. */
function pronta(x, catalogo, ap, espaco, rodada = 0) {
  const { c, criterios, total } = x.critica, C = x.conceito, fraco = Object.entries(criterios).filter(([k]) => k !== "gosto").sort((a, b) => a[1] - b[1])[0], vida = funcoes(x.objetos), percurso = x.objetos.filter((o) => o.tipo === "area" && (o.blocos || []).length > 1).map((o) => percursoEm(o, { espaco, tema: x.tema })).sort((a, b) => b.split("›").length - a.split("›").length)[0] || "", minusculo = (t) => t[0].toLowerCase() + t.slice(1), frase = (t) => (t ? t[0].toUpperCase() + t.slice(1).replace(/[.\s]*$/, "") + "." : "");
  // só conta o que está mesmo na planta: a história que perdeu uma peça é contada pelas que ficaram
  const falta = (x.critica.semPeca || []).length > 0, ha = unicos(x.objetos.filter((o) => o.tipo === "area").sort((a, b) => b.w * b.d - a.w * a.d).flatMap((o) => ((o.blocos || []).length && o.area === "mundo" ? [...o.blocos].filter((b) => b.t !== "portal").sort((a, b) => b.w * b.d - a.w * a.d).map((b) => (vidaDe(b) || BLOCOS[b.t]).nome) : [nomeDe(o, catalogo)]))).slice(0, 3), abre = falta && ha.length ? `Nesta medida a história fica com ${lista(ha)}, sem apertar a passagem.` : C.porque, porque = unicos(abre, percurso ? `O caminho: ${minusculo(percurso).replace(/ › /g, ", ")}.` : "", ...(vida.slice(0, C.linha === "padrao" ? 1 : 2).map((v) => (v.faz ? `${v.nome}: ${minusculo(frase(v.faz))}` : ""))), ...(x.fez || []).filter((t) => !/ saiu: /.test(t)).slice(0, 2).map(frase));
  const baixo = { seguranca: c.problemas[0] ? c.problemas[0].texto : x.critica.soltos.length ? x.critica.soltos[0][1][0] : "Há um ponto de aperto.", espaco: c.numeros.ocupacao > C.alvo ? "Está cheio: sobra pouco chão livre." : "Ainda sobra chão para mais coisa.", brincar: x.critica.falta.length ? "Uma parte do que você pediu não coube." : "Dá para ter mais tipos de brincadeira.", sintonia: "Há brinquedos que combinam e ficaram longe um do outro.", entrada: "O brinquedo principal aparece só em parte para quem chega.", fluxo: "Alguma máquina ficou solta no meio do salão." };
  return { nome: C.nome, linha: C.linha || "", formato: C.formato || "", conceito: C.k, principal: C.principal, tema: x.tema, ceu: C.ceu || "", ambiente: ambienteDaIdeia(C, x.tema, espaco, x.objetos, catalogo, rodada), objetos: x.objetos, fora: x.fora, numeros: c.numeros, problemas: c.problemas, brinca: x.critica.acoes, vida, percurso, nota: Math.max(0, c.nota - x.faltou * 12), total: Math.round(total * 10) / 10, criterios, porque, atencao: fraco && fraco[1] < 72 ? baixo[fraco[0]] : "", digital: digital(x.objetos), gosto: ap.n };
}

/* ---------------------------------------------------------------- mesclar */
/**
 * `pedido.partes`: [{ ideia, nome, objetos }] marcadas pela pessoa; `pedido.temaDe`: o tema escolhido. Cada parte entra onde
 * estava; se duas disputam o lugar, a menor procura o mais perto; o que falta do pedido completa em volta.
 */
export function mesclar(pedido, catalogo, { aoAndar = () => {} } = {}) {
  const { espaco, partes, licoes = [] } = pedido, sala = prepararSala(espaco), ap = aprender(licoes, sala.area, pedido.referencias), ctx = { sala, pedido, ap }, quem = [...new Set(partes.map((p) => p.ideia))], temas = temasDe(pedido, ap), passos = [], saida = [], conta = { plantas: 0, fora: 0 }, diga = (fase, texto, f) => { if (texto) passos.push(texto); aoAndar({ fase, texto, f, plantas: conta.plantas, fora: conta.fora }); };
  const travados = (pedido.fixos || []).map(copiar), valor = (x) => x.critica.total - x.faltou * 20 - x.fora.filter((q) => q.area).length * 60 - (x.critica.erros ? 40 : 0); diga("mescla", `Juntando ${lista(partes.map((p) => p.nome))}.`, 0.05);
  const ordens = [...quem.map((q) => (p) => (p.ideia === q ? 0 : 1)), () => 0]; let k = 0;
  for (const dono of ordens) for (const lado of [0, -1, 1]) for (const livre of [false, true]) {
    // os maiores primeiro; na dúvida, manda a ideia da vez
    const pecas = partes.flatMap((p) => p.objetos.map((o) => ({ o: copiar(o), p }))).sort((a, b) => dono(a.p) - dono(b.p) || b.o.w * b.o.d - a.o.w * a.o.d), objetos = travados.map(copiar), fez = [], fora = [], ids = new Set(objetos.map((o) => o.id));
    for (const { o, p } of pecas) {
      if (ids.has(o.id)) continue; if (livre && o.tipo !== "area") { const t = testador({ espaco, objetos }, catalogo)(o); if (t.objeto) { objetos.push(t.objeto); ids.add(o.id); } else fora.push({ nome: nomeDe(o, catalogo), motivo: t.motivo, exigido: true }); continue; } objetos.push(o); const d = { espaco, objetos }; if (!conflito(d, catalogo, [o.id], sala)) { ids.add(o.id); continue; }
      const a = acomodar(d, catalogo, [o.id], { sala, raio: Math.max(4, Math.hypot(sala.x1 - sala.x0, sala.z1 - sala.z0) / 3) }); if (a) { o.x = Math.round((o.x + a.dx) * 1000) / 1000; o.z = Math.round((o.z + a.dz) * 1000) / 1000; ids.add(o.id); if (o.tipo === "area") fez.push(`cheguei ${nomeDe(o, catalogo)} ${metros(a.dist)} m para o lado, para caber com o resto`); continue; }
      objetos.pop(); const t = testador({ espaco, objetos }, catalogo)(o); if (t.objeto) { objetos.push(t.objeto); ids.add(o.id); if (o.tipo === "area") fez.push(`${nomeDe(o, catalogo)} mudou de lugar${t.objeto.w * t.objeto.d < o.w * o.d - 0.1 ? ` e ficou com ${metros(t.objeto.w)} × ${metros(t.objeto.d)} m` : ""}`); } else fora.push({ nome: nomeDe(o, catalogo), motivo: t.motivo, exigido: true, ...(o.tipo === "area" ? { area: o.area } : {}) }); // brinquedo marcado que não coube pesa mais que uma máquina
      void p;
    }
    // o resto do pedido completa em volta do que foi marcado, sem repetir o que já veio
    const tem = new Set(objetos.map((o) => o.area || (o.tipo === "item" ? "eletronicos" : ""))), P = pedido.programa, pesos = Object.fromEntries(Object.entries(P.pesos || {}).filter(([q]) => q !== "principal" && !tem.has(q))); if (P.pesos.principal && !objetos.some((o) => o.tipo === "area" && (P.principal || []).includes(o.area))) { const q = (P.principal || []).find((a) => catalogo.areas[a] && catalogo.areas[a].pe_direito_minimo <= sala.pe); if (q) pesos[q] = P.pesos.principal; }
    const jaApoio = objetos.filter((o) => o.tipo === "apoio").map((o) => o.apoio), falta = (l) => { const j = jaApoio.slice(); return (l || []).filter((a) => { const i = j.indexOf(a); if (i < 0) return true; j.splice(i, 1); return false; }); }, itens = (P.itens || []).map((i) => ({ ...i, qtd: i.qtd - objetos.filter((o) => String(o.ref) === String(i.id)).length })).filter((i) => i.qtd > 0);
    const conceito = { k: "mescla", nome: pedido.nome || "Mescla", porque: pedido.porque || "", principal: "", alvo: ap.ocupacao || 64, programa: { ...P, pesos, faz: falta(P.faz), apoio: falta(P.apoio), itens, conjuntos: [], gosto: ap.itens } }; const r = melhorDe(espaco, conceito.programa, catalogo, objetos, { nome: "", lado }, marca(["mescla", lado, quem.join(), partes.map((p) => p.nome).join()].join("|"))); conta.plantas++;
    const x = { conceito: { ...conceito, programa: { ...conceito.programa, pesos: P.pesos } }, tema: pedido.temaDe || temas[0] || "", objetos: r.objetos, fora: [...fora, ...r.fora.filter((q) => !q.exigido)], faltou: fora.length, fez }; x.critica = criticar({ espaco, tema: x.tema, objetos: x.objetos }, catalogo, { ...ctx, alvo: conceito.alvo, faltou: fora.length }); if (x.critica.erros || fora.length) conta.fora++; saida.push(x); diga("mescla", "", 0.05 + 0.65 * (++k / (ordens.length * 6)));
  }
  diga("criticar", `Testei ${conta.plantas} jeitos de encaixar as partes juntas.`, 0.72); saida.sort((a, b) => valor(b) - valor(a)); const m = saida.slice(0, 3).map((x, i) => { const y = melhorar(x, catalogo, ctx, 3); diga("melhorar", "", 0.72 + 0.09 * (i + 1)); return y; }).sort((a, b) => valor(b) - valor(a))[0]; diga("pronto", "Mescla pronta.", 1);
  return { ideias: m ? [{ ...pronta(m, catalogo, ap, pedido.espaco, pedido.rodada || 0), linha: LINHAS[pedido.linha] ? pedido.linha : m.objetos.some((o) => o.area === "mundo") ? "moderno" : "padrao", ceu: pedido.ceuDe || "" }] : [], passos, plantas: conta.plantas };
}
