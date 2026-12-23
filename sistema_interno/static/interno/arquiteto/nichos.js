/* ======================================================================
   O CADERNO DE CADA NICHO: o que é um parque de trampolins, um mundo de
   bolinhas, um espaço de bebê, um arcade, um campo ou um brinquedão, e
   como cada um fica nas três linhas (moderno, padrão da casa, temático).

   A regra que não se quebra: A CATEGORIA QUE A PESSOA PEDIU VALE NAS TRÊS
   LINHAS. A linha muda a cara (cor, jeito das peças, história); nunca o
   assunto. Quem pede trampolim recebe três parques de trampolim.

     nichoDe(programa, cabe)   o nicho do pedido (null = família, livre)
     temasDoNicho(n, linha)    as cores que combinam com ele em cada linha
     formatoDoNicho(n, linha)  o formato simples, quando o repertório não
                               tem um que sirva para a sala
     pedidoNaPlanta(P, objs)   o que foi pedido: { entrou, faltou }

   Sem tela e sem 3D: roda no Worker e no node.
   ====================================================================== */
import { publicoDe } from "./repertorio.js";
import { BLOCOS } from "./blocos.js";

const tem = (P, k) => ((P.pesos || {})[k] || 0) > 0 || (((P.pesos || {}).principal || 0) > 0 && (P.principal || []).includes(k));
const soDe = (P, k) => ((P.pesos || {}).principal || 0) > 0 && (P.principal || []).length > 0 && P.principal.every((x) => x === k);

/**
 * `serve(f, P)`: o formato do repertório fala deste assunto? `area`: a que tem de estar na planta. `roupa`: o que muda no
 * desenho em cada linha. `itens`: o que não pode faltar em cada linha, quando a pessoa não disse o que quer dentro.
 */
export const NICHOS = {
  parque: {
    nome: "Parque de trampolins", area: "parque", reservas: ["trampolim", "camakids"], ocupa: 12,
    serve: (f, P) => f.principal === "parque" || (tem(P, "mundo") && ((f.pesos || {}).parque || 0) > 0),
    temas: { moderno: ["luznegra", "neon", "galaxia", "turbo", "faisca"], padrao: ["colorido", "moderno", "cidade", "preto", "branco"], tematico: ["espaco", "vulcao", "selva", "circo", "mar"] },
    roupa: { moderno: { estilo: "malha", base: "painel" }, tematico: { estilo: "malha", base: "painel" }, padrao: {} },
    livre: {
      moderno: { nome: "Parque aceso", porque: "Uma malha só de camas, com as faixas de cor correndo de ponta a ponta e a espuma no fundo.", parque: ["camas", "paredao", "fosso", "basquete"] },
      padrao: { nome: "Parque na medida", porque: "O parque da casa: camas no meio, espuma no fundo e corredor até cada atração.", parque: ["camas", "fosso", "basquete"] },
      tematico: { nome: "Salto entre planetas", porque: "Cada atração é uma parada da viagem, e o mergulho na espuma é a chegada.", parque: ["camas", "fosso", "pulo", "cotonete"] },
    },
  },
  mundo: {
    nome: "Mundo de bolinhas", area: "mundo", solta: true, serve: (f) => f.principal === "mundo",
    livre: {
      padrao: { nome: "Bolinhas do jeito da casa", porque: "Subida, passagem no alto e descida dentro das bolinhas, com peças simples e fáceis de cuidar.", mundo: ["capsula", "pistas", "cupula", "bolao"], tema: "colorido" },
      tematico: { nome: "Ilha das bolinhas", porque: "A cor, as peças e a parede contam a mesma história, do portal até a última descida.", mundo: ["vulcao", "pistas", "bicho", "doce"], feitios: { doce: "palmeira" }, tema: "praia" },
    },
  },
  esporte: {
    nome: "Esportivo", area: "campo", serve: (f) => ((f.pesos || {}).campo || 0) > 0 || (f.blocos || []).includes("campo"),
    temas: { moderno: ["turbo", "luznegra", "minicidade", "faisca"], padrao: ["cidade", "colorido", "moderno"], tematico: ["cidade", "selva", "espaco"] },
    livre: {
      moderno: { nome: "Campo aceso", porque: "O campo é o palco: tela em volta, chão desenhado e a torcida colada na linha.", pesos: { campo: 50 } },
      padrao: { nome: "Campo e brinquedo", porque: "O campo com gols de um lado e o brinquedo do outro, com passagem livre no meio.", pesos: { campo: 46 } },
      tematico: { nome: "Dia de jogo", porque: "Arquibancada, placar e campo: a sala inteira vira dia de final.", pesos: { campo: 48 } },
    },
  },
};

/** O nicho do pedido, quando ele é claro; `null` deixa as linhas livres, como sempre foi no pedido de família. */
export function nichoDe(P, cabe = () => true) {
  const p = publicoDe(P); let k = p === "pulo" ? "parque" : p === "esporte" && tem(P, "campo") ? "esporte" : soDe(P, "mundo") ? "mundo" : ""; if (!k) return null;
  const N = NICHOS[k]; if (cabe(N.area)) return { ...N, chave: k }; const menor = (N.reservas || []).find(cabe); return menor ? { ...N, chave: k, area: menor, serve: () => false, ocupa: 0, apertado: true } : null;
}
/**
 * A sala não comporta o brinquedo do nicho (teto baixo ou chão de menos): o pedido vira o mais perto dele que cabe, e a pessoa fica
 * sabendo por quê. { programa, aviso } ou null, quando cabe.
 */
export function pedidoQueCabe(P, cabe, { sala, area, metros }) {
  const n = nichoDe(P, cabe); if (!n || !n.apertado) return null; const pesos = { ...P.pesos, [n.area]: 46 }; delete pesos.principal; delete pesos.parque; if (n.area === "camakids" && cabe("kids")) pesos.kids = Math.max(18, pesos.kids || 0);
  const alto = area && area.pe_direito_minimo && sala.pe < area.pe_direito_minimo;
  return { programa: { ...P, pesos, principal: [], exige: [n.area] }, area: n.area, aviso: `${n.nome} pede ${alto ? `${metros(area.pe_direito_minimo)} m de altura livre, e esta sala tem ${metros(sala.pe)} m` : `pelo menos ${metros(area.min[0])} × ${metros(area.min[1])} m livres além da entrada`}.`, pus: n.area === "camakids" ? "Pus camas elásticas avulsas no lugar." : "Pus a arena de trampolins menor no lugar.", semLugar: "As camas elásticas avulsas ficaram de fora desta planta, para não fechar a passagem: ficou o que combina com a sala." };
}
/** Com o nicho escolhido, só fala deste assunto; sem nicho, qualquer formato da linha. */
export const falaDoNicho = (n, f, P) => !n || (n.area !== "parque" && n.chave === "parque" ? false : n.serve(f, P));
export const temasDoNicho = (n, linha) => (n && n.temas && n.temas[linha]) || null;
export const roupaDoNicho = (n, linha) => (n && n.roupa && n.roupa[linha]) || {};
/** O formato que a linha sempre consegue fazer neste nicho. */
export function formatoDoNicho(n, linha, base) {
  const l = n && n.livre && n.livre[linha]; if (!l) return null; const temas = temasDoNicho(n, linha), t = l.tema || (temas ? temas[Math.abs(base.volta || 0) % temas.length] : base.tema);
  return { ...base, ...l, chave: "livre", linha, tema: t, principal: n.area, soltos: n.solta ? (l.mundo || []).slice(0, 3).map((k) => [k, (l.feitios || {})[k] || ""]) : [], pele: {}, conta: [] };
}
/** A planta tem o assunto do nicho? */
export const temONicho = (n, objetos) => !n || objetos.some((o) => o.tipo === "area" && (o.area === n.area || (n.reservas || []).includes(o.area) || (n.area === "campo" && (o.blocos || []).some((b) => b.t === "campo"))));

/** O que a pessoa pediu dentro dos brinquedos e o que está mesmo na planta: { entrou: [nome], faltou: [nome], chaves }. */
export function pedidoNaPlanta(P, objetos) {
  const op = P.opcoes || {}, pediu = [...new Set(["parque", "blocos", "mundo"].flatMap((a) => (op[a] || {}).itens || []))].filter((k) => BLOCOS[k] || k === "lojas"), ha = new Set(objetos.flatMap((o) => (o.tipo === "area" ? (o.blocos || []).map((b) => b.t) : []))), cumpre = (k) => ha.has(k) || (k === "lojas" && ha.has("loja")), nome = (k) => (k === "lojas" ? "Lojinhas" : BLOCOS[k].nome);
  return { entrou: pediu.filter(cumpre).map(nome), faltou: pediu.filter((k) => !cumpre(k)).map(nome), chaves: pediu.filter((k) => !cumpre(k)) };
}
