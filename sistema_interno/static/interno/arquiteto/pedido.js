/* ======================================================================
   LER O PEDIDO DO CLIENTE: o e-mail ou a mensagem colada vira o pedido do
   gerador, sem depender de internet nem de inteligência artificial.

     lerPedido(texto)            o que foi entendido, com o trecho de onde saiu
     salaPara(m2)                [largura, fundo] para uma área sem medida
     aplicarPedido(lido, g, op)  põe no pedido do gerador (`doc.gerador`)
     responder(lido, ideia, op)  o que já dá para responder e o que falta

   O que ele não entende, diz que não entendeu: nada é adivinhado. Preço,
   prazo e garantia nunca saem daqui; só a lista do que o cliente quer saber.

   Sem tela: roda no node e no Worker.
   ====================================================================== */
import { QUER, querDa } from "./blocos.js";
import { QUER_NO_PARQUE } from "./parque.js";

const DO_MUNDO = querDa("mundo");
/** Sem acento e em minúscula, na mesma posição do texto original (o trecho mostrado é o dele). */
const liso = (t) => [...String(t)].map((c) => { const n = c.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase(); return n.length === c.length ? n : (n + " ").slice(0, c.length) || c; }).join("");
const N = "(\\d{1,3}(?:\\.\\d{3})+(?:,\\d+)?|\\d+(?:[.,]\\d+)?)", M = "\\s*(?:m\\b|mt\\b|mts\\b|metros?\\b)?", num = (t) => (/^\d{1,3}(\.\d{3})+(,\d+)?$/.test(t) ? Number(t.replace(/\./g, "").replace(",", ".")) : Number(t.replace(",", ".")));

/** Como o cliente chama cada coisa: [onde entra, chave, palavras]. O que é mais específico vem primeiro e tira o trecho de cena. */
const PALAVRAS = [
  ["parque", "fosso", /\b(piscinas? (de|com) (cubos de )?espumas?|fossos?( (de|com) espumas?)?|tanques? de espumas?|foam ?pits?|cubos de espuma|blocos de espuma|colchao inflavel|air ?bags?)\b/],
  ["parque", "cotonete", /\b(((batalhas?|lutas?|duelos?|guerras?|arenas?) (de|com|dos) )?cotonetes?( gigantes?)?|gladiador(es)?|battle ?beam)\b/],
  ["parque", "basquete", /\b(basquetes? (no|na|em|com|sobre) (o |a )?(trampolim|trampolins|camas?( elasticas?)?)|enterradas?|slam ?dunk|cestas? (no|na) (trampolim|cama))\b/],
  ["parque", "tobespuma", /\b((escorregador(es)?|tobog[ao]n?s?|toboas?) (que cai |caindo )?(na|para a|com|em) espuma)\b/],
  ["parque", "paredao", /\b(paredao|paredes? (de salto|inclinadas?|de trampolim|de cama)|wall ?(run|walk|trampolines?)|professional ?wall)\b/],
  ["parque", "inclinada", /\b((camas?|trampolins|trampolim)( elasticas?)? inclinad[ao]s?)\b/],
  ["parque", "queimada", /\b(queimadas?|caçador|dodge ?ball|carimba)\b/],
  ["parque", "wipeout", /\b(wipe ?-?outs?|bracos? girat\w+|derruba(dor)?|varredor(es)?|meltdown)\b/],
  ["parque", "ninja", /\b((circuitos?|percursos?|pistas?|travessias?|arenas?|cursos?) ninjas?|ninjas?( warriors?)?|american ninja)\b/],
  ["parque", "trapezio", /\b(trapezios?|balanco sobre a espuma)\b/],
  ["parque", "tirolesa", /\b(tirolesas?|zip ?-?lines?)\b/],
  ["parque", "escalada", /\b((paredes?|muros?) de (escaladas?|escalar)|escaladas?|climb(ing)?|boulder)\b/],
  ["parque", "equilibrio", /\b(equilibrios?|traves? de equilibrio|slack ?lines?|ponte instavel)\b/],
  ["parque", "obstaculo", /\b(pontes? de espuma|obstaculos? de espuma)\b/],
  ["parque", "pulo", /\b(free ?jump|saltos? (livres?|da plataforma|do alto)|plataformas? de (salto|pulo)s?|pulos? (do alto|da plataforma|na espuma))\b/],
  ["parque", "camas", /\b(trampolins|trampolim|trampoline ?parks?|jump(ing)?s?|camas? elasticas?|parques? de (camas|pulos?))\b/],
  ["mundo", "piscina_de_bolinhas", /\b(piscinas? de (bolinhas?|bolas?)|mar de (bolinhas?|bolas?)|mundo de bolinhas?|ball ?pits?)\b/],
  ["mundo", "vulcao", /\bvulc(ao|oes)\b/], ["mundo", "nave", /\bnaves?( espacia(l|is))?\b/], ["mundo", "robo", /\brobos?( gigantes?)?\b/], ["mundo", "castelo", /\bcastelos?\b/], ["mundo", "barco", /\b(barcos?|navios?)( piratas?)?\b/],
  ["mundo", "trem", /\btre(m|nzinhos?|ns)\b/], ["mundo", "areia", /\b(caixas? de areia|praia de areia|areia (magica|cinetica))\b/], ["mundo", "carrossel", /\bcarross(el|eis)\b/], ["mundo", "teia", /\b(teias?|redes? suspensas?)\b/], ["mundo", "boia", /\b(pistas? de boias?|donut ?slides?|boias?)\b/], ["mundo", "laser", /\b(tunel de (luz|laser)|labirinto de laser|laser ?maze)\b/],
  ["blocos", "lojas", /\b(lojinhas?|mini ?cidades?|cidades? (em miniatura|das profissoes|infantil)|casinhas? de faz de conta|faz[- ]de[- ]conta)\b/], ["blocos", "tunel", /\btune(l|is)\b/], ["blocos", "toboga", /\b(tobog[ao]n?s?|toboas?)\b/], ["blocos", "escorregador", /\bescorregador(es)?\b/], ["blocos", "redev", /\bredes? em v\b/],
  ["area", "campo", /\b(futebol|futsal|society|campos?|campinhos?|quadras?( poliesportivas?)?)\b/],
  ["area", "baby", /\b((areas?|espacos?|cantinhos?|setor) (para |pros? |de |do |dos )?(bebes?|baby|nenens?)|bebes?|baby|berc(ario|arios)|primeira infancia|0 (a|ate) 3( anos)?|1 (a|ate) 3( anos)?)\b/],
  ["area", "kids", /\b(areas? kids|espacos? kids)\b/],
  ["area", "eletronicos", /\b(maquinas? (de jogos?|eletronicas?)|jogos? eletronicos?|eletronicos?|fliperamas?|arcades?|simulador(es)?|games?)\b/],
  ["area", "brinquedao", /\b(brinquedao|brinquedoes|kid ?plays?|play ?grounds?|torres? de brincar)\b/],
];
/** A máquina citada pelo nome: [família do catálogo, palavras]. O basquete de máquina só quando não é o do trampolim. */
const MAQUINAS = [["hockey", /\b(\d+ )?(air ?-?(games?|hockeys?)|aero ?hockeys?|mesas? de (disco|hockey))\b/], ["basquete", /\b(\d+ )?((maquinas?|jogos?) de (basquetes?|cestas?)|basquetes? eletronicos?)\b/], ["pebolim", /\b(\d+ )?(pebolins?|pebolim|totos?|mesas? de toto)\b/], ["boliche", /\b(\d+ )?boliches?( eletronicos?)?\b/], ["pinball", /\b(\d+ )?pinballs?\b/], ["garra", /\b(\d+ )?((maquinas?|gruas?) de (pelucias?|garras?|ursinhos?)|gruas?)\b/], ["simulador", /\b(\d+ )?simulador(es)?( de (corrida|moto|carro)s?)?\b/], ["tiro", /\b(\d+ )?((maquinas?|jogos?) de tiros?|tiro ao alvo)\b/], ["fliperama", /\b(\d+ )?fliperamas?\b/]];
/** O que o cliente quer saber além do desenho. A resposta é da equipe: aqui só se anota. */
export const COMERCIAL = {
  preco: ["Valor do equipamento", /\b(valor(es)?|precos?|orcamentos?|cotac(ao|oes)|custos?|investimento|quanto (custa|fica|sai))\b/], frete: ["Frete", /\b(fretes?|entregas?|transportes?)\b/], montagem: ["Montagem", /\b(montage(m|ns)|instalac(ao|oes)|instalar|montar no local)\b/],
  garantia: ["Garantia", /\bgarantias?\b/], manutencao: ["Manutenção", /\b(manutenc(ao|oes)|assistencia( tecnica)?|suporte)\b/], pecas: ["Peças de reposição", /\b(pecas? (de reposicao|sobressalentes?)|reposicao|sobressalentes?)\b/],
  prazo: ["Prazo", /\b(prazos?|quando (entrega|fica pronto)|data de entrega|quanto tempo)\b/], pagamento: ["Forma de pagamento", /\b(formas? de pagamento|parcel\w+|financiamento|bndes|cartao)\b/], normas: ["Normas e laudos", /\b(normas?|abnt|nbr|laudos?|art\b|certificad\w*|inmetro|bombeiros|avcb)\b/], altura: ["Se serve para a altura do local", /\b((atend\w*|serv\w*|compativ\w*|cab\w*|adequad\w*)[^.?!\n]{0,40}(altura|pe[- ]?direito)|(altura|pe[- ]?direito)[^.?!\n]{0,40}(atend\w*|serv\w*|compativ\w*|cab\w*))\b/],
};
const NEGA = /\b(sem|nao (quero|queremos|precisa(mos)?|preciso|ter|colocar?|inclui[ra]?|por|pomos)|dispens\w+|exceto|menos|tirando|nada de)\b[^.;:!?\n]*$/;
const nomeDe = (onde, k) => (onde === "parque" ? QUER_NO_PARQUE[k] : onde === "mundo" ? DO_MUNDO[k] || "Mar de bolinhas" : onde === "blocos" ? QUER[k] : { campo: "Campo", baby: "Área baby", kids: "Área kids", eletronicos: "Máquinas eletrônicas", brinquedao: "Brinquedão" }[k]);

export function lerPedido(texto) {
  const cru = String(texto || "").slice(0, 8000), t = liso(cru), usado = [], livre = (a, b) => !usado.some(([x, y]) => a < y && b > x), pega = (re, faz, gasta = true) => { for (const m of t.matchAll(new RegExp(re.source, "g"))) { if (!livre(m.index, m.index + m[0].length)) continue; if (faz(m, cru.slice(m.index, m.index + m[0].length).trim()) !== false && gasta) usado.push([m.index, m.index + m[0].length]); } };
  const r = { m2: 0, medidas: null, pe: 0, quer: { parque: [], mundo: [], blocos: [] }, areas: [], nao: [], maquinas: [], comercial: [], achados: [], modelo: "", publico: "", duvidas: [] }, anota = (tipo, nome, trecho) => { if (!r.achados.some((a) => a.tipo === tipo && a.nome === nome)) r.achados.push({ tipo, nome, trecho }); };
  // a altura primeiro: o número dela não é largura nem área
  const alto = `(?:pe[- ]?direito|altura (?:livre|util|do (?:teto|galpao|local|espaco))|(?:altura|teto|forro|viga)s?)`;
  pega(new RegExp(`\\b${alto}[^\\d.;\\n]{0,45}?${N}\\s*(m\\b|metros?\\b|cm\\b)?`), (m, trecho) => { let v = num(m[1]); if (/cm/.test(m[2] || "") || v > 100) v /= 100; if (v < 1.8 || v > 25 || r.pe) return false; r.pe = v; anota("altura", `${String(v.toFixed(2)).replace(".", ",")} m de altura livre`, trecho); });
  if (!r.pe) pega(new RegExp(`\\b${N}\\s*(?:m|metros?)\\s+(?:de\\s+)?${alto}\\b`), (m, trecho) => { const v = num(m[1]); if (v < 1.8 || v > 25 || r.pe) return false; r.pe = v; anota("altura", `${String(v.toFixed(2)).replace(".", ",")} m de altura livre`, trecho); });
  pega(new RegExp(`\\b${N}${M}\\s*(?:x|×|por)\\s*${N}${M}(?:\\s*(?:x|×|por)\\s*${N}${M})?`), (m, trecho) => { const [a, b, c] = [num(m[1]), num(m[2]), m[3] ? num(m[3]) : 0]; if (r.medidas || a < 2 || b < 2 || a > 200 || b > 200) return false; r.medidas = [a, b]; if (c >= 1.8 && c <= 25 && !r.pe) { r.pe = c; anota("altura", `${String(c.toFixed(2)).replace(".", ",")} m de altura livre`, trecho); } anota("medida", `Sala de ${String(a).replace(".", ",")} × ${String(b).replace(".", ",")} m`, trecho); });
  pega(new RegExp(`\\b${N}\\s*(?:m2|m²|m\\^2|mts2|metros? quadrados?|m quadrados?)`), (m, trecho) => { const v = num(m[1]); if (v < 6 || v > 20000) return false; if (!r.m2) { r.m2 = v; anota("medida", `${String(v).replace(".", ",")} m²`, trecho); } });
  for (const [desenho, re] of MAQUINAS) pega(re, (m, trecho) => { if (NEGA.test(t.slice(Math.max(0, m.index - 60), m.index))) return false; const q = parseInt(m[0], 10) || 1, ja = r.maquinas.find((x) => x.desenho === desenho); if (ja) ja.qtd = Math.max(ja.qtd, q); else r.maquinas.push({ desenho, qtd: Math.min(12, q), trecho }); anota("maquina", trecho, trecho); });
  // o basquete sozinho, num pedido que fala de trampolim, é o da cama
  const deParque = /\b(trampolins|trampolim|trampoline|jump|camas? elasticas?|piscinas? (de|com) espumas?|cotonetes?)\b/.test(t);
  const lista = [...PALAVRAS, ...(deParque ? [["parque", "basquete", /\b(basquetes?|cestas?)\b/]] : [])];
  for (const [onde, k, re] of lista) pega(re, (m, trecho) => {
    const antes = t.slice(Math.max(0, m.index - 70), m.index), nega = NEGA.test(antes) && !/\b(sem falta|sem (duvida|problema))\b/.test(antes), nome = nomeDe(onde, k); if (nega) { if (!r.nao.some((x) => x.k === k)) { r.nao.push({ onde, k, nome }); anota("nao", nome, trecho); } return; }
    if (onde === "area") { if (!r.areas.includes(k)) r.areas.push(k); } else { const kk = k === "piscina_de_bolinhas" ? "" : k; if (kk && !r.quer[onde].includes(kk)) r.quer[onde].push(kk); if (!kk && !r.areas.includes("mundo")) r.areas.push("mundo"); } anota("quer", nome, trecho);
  });
  for (const [k, [nome, re]] of Object.entries(COMERCIAL)) { const m = re.exec(t); if (m) { r.comercial.push(k); anota("saber", nome, cru.slice(m.index, m.index + m[0].length).replace(/\s+/g, " ").trim().slice(0, 80)); } }
  // o que foi recusado não entra pela outra porta
  for (const n of r.nao) { if (n.onde !== "area") r.quer[n.onde] = r.quer[n.onde].filter((k) => k !== n.k); r.areas = r.areas.filter((k) => k !== n.k); }
  // escorregador, túnel e tobogã dentro de um parque de trampolins são os do parque
  if (r.quer.parque.length && !r.areas.includes("brinquedao") && r.quer.blocos.some((k) => ["toboga", "escorregador"].includes(k))) { r.quer.blocos = r.quer.blocos.filter((k) => !["toboga", "escorregador"].includes(k)); const k = r.quer.parque.includes("fosso") ? "tobespuma" : "escorrega"; if (!r.quer.parque.includes(k)) r.quer.parque.push(k); }
  r.modelo = modeloDe(r, t); if (r.quer.parque.length && !r.quer.parque.includes("camas") && r.modelo === "parque") r.quer.parque.unshift("camas");
  if (!r.m2 && !r.medidas) r.duvidas.push("O tamanho do espaço"); if (!r.pe) r.duvidas.push("O pé-direito livre"); if (!r.modelo) r.duvidas.push("Que tipo de espaço é"); if (r.m2 && !r.medidas) r.duvidas.push("A largura e o comprimento (só veio a área)");
  return r;
}

/** O modelo pronto (PROGRAMAS, motor.js) do pedido; "" quando o texto não diz. */
function modeloDe(r, t) {
  if (r.quer.parque.length) return "parque"; if (/\bbuff?et\b/.test(t)) return "buffet"; const a = new Set(r.areas); if (a.has("campo")) return "esportivo"; if ((r.quer.mundo.length || a.has("mundo")) && !a.has("brinquedao")) return "mundo"; if (a.has("eletronicos") && !a.has("brinquedao") && !a.has("baby") && !a.has("kids") && !r.quer.blocos.length) return "eletronicos";
  if (a.has("baby") && a.size === 1 && !r.quer.blocos.length) return "baby"; if (r.quer.blocos.includes("lojas")) return "kidplay"; if (a.has("brinquedao") && a.has("eletronicos")) return "completo"; if (a.has("brinquedao") && a.has("baby")) return "brinquedos"; if (a.has("brinquedao") || r.quer.blocos.length) return "sobmedida"; if (a.has("kids")) return "completo"; if (r.maquinas.length) return "eletronicos"; return "";
}

/** Uma sala boa para a área pedida, quando o cliente só mandou os m²: perto de 3 por 2, em meio metro. */
export function salaPara(m2) { let m = null; const lado = Math.sqrt(m2 / 1.45); for (let d = Math.max(3, Math.floor(lado * 2 - 4) / 2); d <= lado + 2; d += 0.5) { const w = Math.round((m2 / d) * 2) / 2, erro = Math.abs(w * d - m2) / m2 + Math.abs(w / d - 1.45) * 0.08; if (w >= 3 && (!m || erro < m.erro)) m = { w, d, erro }; } return m ? [m.w, m.d] : [Math.max(3, Math.round(lado * 2.9) / 2), Math.max(3, Math.round(lado * 2) / 2)]; }

/**
 * Põe o que foi lido no pedido do gerador. `itens`: as máquinas do catálogo, para achar a que o cliente citou. Troca só o que o
 * texto diz; as linhas, as cores e o que a pessoa escreveu ficam como estavam. Devolve o pedido novo.
 */
export function aplicarPedido(lido, g = {}, { itens = [], texto = "" } = {}) {
  const n = { ...g }; if (lido.modelo) n.modelo = lido.modelo; for (const c of ["parque", "mundo", "blocos"]) n[c] = lido.quer[c].slice();
  const pesos = {}; for (const k of lido.areas) { if (k === "eletronicos") { if (!["eletronicos", "completo"].includes(n.modelo)) pesos.eletronicos = 20; } else if (["baby", "kids"].includes(k) && !["baby", "completo", "buffet", "brinquedos"].includes(n.modelo)) pesos[k] = 16; else if (k === "campo" && n.modelo !== "esportivo") pesos.campo = 24; }
  const recusa = lido.nao.filter((x) => x.onde !== "area" && x.k !== "piscina_de_bolinhas").map((x) => x.k); if (recusa.length) n.evita = recusa; else delete n.evita; if (lido.quer.parque.length && n.modelo !== "parque") pesos.parque = 40; for (const x of lido.nao) if (x.onde === "area") pesos[x.k] = 0; if (Object.keys(pesos).length) n.pesos = pesos; else delete n.pesos;
  const qtd = {}; for (const m of lido.maquinas) { const it = itens.find((i) => i.desenho === m.desenho && i.tipo !== "grande"); if (it) qtd[String(it.id)] = m.qtd; } if (Object.keys(qtd).length) n.qtd = { ...(g.qtd || {}), ...qtd };
  n.pedido = { texto: String(texto || "").slice(0, 4000), saber: lido.comercial.slice(), ...(lido.m2 ? { m2: lido.m2 } : {}), ...(lido.pe ? { pe: lido.pe } : {}) }; return n;
}

const br = (v, c = 2) => Number(v).toFixed(c).replace(".", ",");
/**
 * O que já dá para responder ao cliente com a planta pronta. `alto`: a altura da peça mais alta (m); `cama`: a altura da tela das camas.
 * O que depende da equipe (preço, prazo, garantia) sai na lista `falta`, sem número nenhum.
 */
export function responder(pedido, { m2, pe, alto = 0, cama = 0, entrou = [], faltou = [] }) {
  const sim = [], falta = (pedido.saber || []).filter((k) => k !== "altura" && COMERCIAL[k]).map((k) => COMERCIAL[k][0]); if (entrou.length) sim.push(`Atrações no projeto: ${entrou.join(", ")}.`); if (faltou.length) sim.push(`Não couberam nesta medida: ${faltou.join(", ")}.`); if (m2) sim.push(`Área do projeto: ${br(m2, m2 % 1 ? 1 : 0)} m².`);
  if (pe && alto) sim.push(alto <= pe ? `Pé-direito: a peça mais alta tem ${br(alto)} m e o local tem ${br(pe)} m livres; sobram ${br(pe - alto)} m.${cama ? ` Acima das camas ficam ${br(pe - cama)} m livres.` : ""}` : `Pé-direito: a peça mais alta tem ${br(alto)} m e não cabe nos ${br(pe)} m do local.`);
  return { sim, falta, texto: [...sim, ...(falta.length ? ["", "Seguem na proposta: " + falta.join(", ").toLowerCase() + "."] : [])].join("\n") };
}
