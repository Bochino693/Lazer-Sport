/* ======================================================================
   O REPERTÓRIO: os formatos que a Arquiteta aprendeu com as imagens do dono
   e as três linhas do sorteio. Só dados e contas: roda no Worker.

   Os formatos vêm do servidor no catálogo (`catalogo.repertorio`, feito em
   arquiteto/repertorio.py), a mesma fonte que a inteligência artificial lê.
   ====================================================================== */
/** As três linhas: cada sorteio traz uma ideia de cada. */
export const LINHAS = {
  moderno: { nome: "Moderno", sub: "formas novas, no estilo dos parques da China", icone: "bi-stars" },
  padrao: { nome: "Padrão da casa", sub: "o jeito da fábrica, bem resolvido", icone: "bi-bricks" },
  tematico: { nome: "Temático", sub: "uma história do começo ao fim", icone: "bi-map" },
};
/** As cores de cada linha, na ordem em que combinam com ela: o que sobra quando o formato não traz a dele. */
export const TEMAS_DA_LINHA = {
  moderno: ["galaxia", "macaron", "minicidade", "turbo", "menta", "faisca", "pop", "laboratorio", "vulcao"],
  padrao: ["moderno", "branco", "colorido", "circo", "cidade", "preto", "uva", "natural", "neon"],
  tematico: ["mar", "selva", "praia", "espaco", "doces", "natural", "cidade", "circo", "vulcao"],
};
/** Os brinquedos grandes: o que ocupa o lugar de "principal" num pedido. */
export const GRANDES = ["mundo", "blocos", "vila", "linha", "brinquedao", "parque", "campo", "esportivo", "trampolim", "ninja"];
const conta = (t) => { let h = 2166136261; for (let i = 0; i < t.length; i++) h = Math.imul(h ^ t.charCodeAt(i), 16777619); return ((h ^ (h >>> 13)) >>> 0) / 4294967296; };

/** O formato da ideia que já apareceu (nos do repertório, o conceito é a chave do formato). */
const jaSaiu = (e) => e.formato || e.conceito || "";
/** Que pedido é este: só máquina, só bebê, trampolim, esporte ou família. */
export function publicoDe(P) {
  const w = P.pesos || {}, tem = (k) => (w[k] || 0) > 0, ha = Object.keys(w).filter(tem); if (ha.length && ha.every((k) => k === "eletronicos")) return "arcade"; if (ha.length && ha.every((k) => k === "baby")) return "baby"; if (tem("campo") || tem("esportivo")) return "esporte";
  return tem("trampolim") || tem("ninja") || tem("parque") || (tem("principal") && (P.principal || []).length && P.principal.every((k) => k === "parque")) ? "pulo" : "familia";
}
/** O formato funciona nesta sala? `cabe(area)`: se a área cabe pela medida dela. */
export const servePara = (f, s) => s.area >= f.m2[0] && s.area <= f.m2[1] && s.lado >= f.lado && s.pe >= f.pe && f.para.includes(s.publico) && (!f.principal || s.cabe(f.principal)) && !(s.nao || []).includes(f.principal) && !(s.semGrande && GRANDES.includes(f.principal));
/**
 * Os formatos da linha para esta sala, do que mais combina para o que menos combina. A mesma pergunta dá a mesma ordem; a
 * rodada nova começa de onde a outra parou. `s` = { linha, publico, area, lado, pe, cabe, nao, semGrande, tema, rodada,
 * porVez, semente, gosto: { formatos, temas, areas }, evitar: [{ formato, principal, tema }], foraDeCor }.
 */
export function formatosPara(repertorio, s) {
  const g = s.gosto || {}, evitar = s.evitar || [], nota = (f) => {
    const meio = Math.sqrt(f.m2[0] * f.m2[1]), largo = Math.log(f.m2[1] / f.m2[0]) / 2 || 1; let n = 4 * (1 - Math.min(1, Math.abs(Math.log(s.area / meio)) / largo)) + conta(`${f.chave}|${s.semente || 0}`) * 5 + (f.ensinado ? 2 : 0);
    n += 6 * ((g.formatos || {})[f.chave] || 0) + 3 * ((g.temas || {})[f.tema] || 0) + 2 * ((g.areas || {})[f.principal] || 0) + (s.tema && f.tema === s.tema ? 6 : 0) + ((s.quer || []).includes(f.principal) ? 6 : 0);
    if (evitar.some((e) => jaSaiu(e) === f.chave)) n -= 40; else if (evitar.some((e) => e.tema === f.tema && e.principal === f.principal)) n -= 12; if (s.foraDeCor && evitar.some((e) => e.tema === f.tema)) n -= 25; return n;
  };
  const l = (repertorio || []).filter((f) => f.linha === s.linha && servePara(f, s)).map((f) => [f, nota(f)]).sort((a, b) => b[1] - a[1] || (a[0].chave < b[0].chave ? -1 : 1)), bons = l.filter((x) => x[1] > -8).map((x) => x[0]), resto = l.filter((x) => x[1] <= -8).map((x) => x[0]);
  // sem saber o que já saiu, a rodada nova anda na fila; sabendo, o que já saiu foi para o fim
  const k = bons.length && !evitar.some(jaSaiu) ? ((s.rodada || 0) * (s.porVez || 3)) % bons.length : 0; return [...bons.slice(k), ...bons.slice(0, k), ...resto];
}
/** Quando nada do repertório serve (sala fora de toda medida, ou catálogo sem ele): o mais simples que a linha faz bem. */
export function formatoLivre(linha, s) {
  const temas = TEMAS_DA_LINHA[linha], tema = temas[Math.floor(conta(`${linha}|${s.semente || 0}|${s.rodada || 0}`) * temas.length)], grande = !s.semGrande && !["arcade", "baby"].includes(s.publico), com = (k) => grande && s.cabe(k) && !(s.nao || []).includes(k) && k;
  const base = { chave: "livre", linha, tema, ceu: linha === "padrao" ? "" : "estrelas", base: "", m2: [0, 1e6], lado: 0, pe: 0, para: [s.publico], pesos: {}, mundo: [], feitios: {}, blocos: [], parque: [], lojas: [], soltos: [], pele: {}, esporte: "", maquinas: [], faz: [], apoio: [], regras: [] };
  if (linha === "moderno") { const mar = (s.area >= 40 && s.lado >= 5.6 && com("mundo")) || ""; return { ...base, ...(mar ? { nome: "Sobe, atravessa e mergulha", porque: "Um circuito só, por cima do mar de bolinhas: sobe de um lado, atravessa pelo alto e desce do outro, já na fila de novo." } : { nome: "Formas soltas", porque: "Peças redondas e coloridas, cada uma no lugar em que mais aparece." }), principal: mar, soltos: [["capsula", "xadrez"], ["bolao", "pontas"], ["doce", "listras"]] }; }
  if (linha === "tematico") return { ...base, nome: "Uma aventura só", porque: "A cor, a fachada e as peças contam a mesma história, da porta ao fundo.", principal: com("linha") || com("vila") || com("kids") || "", pele: { linha: "castelo", vila: "castelo" }, soltos: [["bicho", ""], ["doce", "palmeira"]] };
  return { ...base, nome: "Na medida da sala", porque: "O brinquedo da casa que melhor aproveita esta medida, com passagem livre em volta.", principal: com("blocos") || com("linha") || com("vila") || com("kids") || "" };
}
