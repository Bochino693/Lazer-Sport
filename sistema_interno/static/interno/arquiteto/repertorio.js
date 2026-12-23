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
/** As famílias de adesivo (adesivos.js, `FAMILIAS`) de cada tema: a sala conta uma história só, sem ônibus no circo. */
const FAMILIAS_DO_TEMA = {
  selva: ["selva", "bichos"], natural: ["bichos", "natureza"], menta: ["natureza", "bichos"], mar: ["mar"], praia: ["mar", "natureza"], vulcao: ["selva", "natureza"], espaco: ["espaco", "robos"], galaxia: ["espaco", "robos"], uva: ["natureza", "monstros"],
  cidade: ["cidade"], minicidade: ["cidade", "natureza"], turbo: ["cidade", "robos"], circo: ["circo"], doces: ["doces", "natureza"], macaron: ["doces", "natureza"], branco: ["doces", "natureza"], colorido: ["bichos", "natureza"], pop: ["formas", "monstros"],
  neon: ["formas", "esportes"], luznegra: ["formas", "esportes"], preto: ["formas", "esportes"], moderno: ["formas", "esportes"], faisca: ["robos", "formas"], laboratorio: ["robos", "monstros"],
};
/** O formato cuja história não é a da cor dele. */
const FAMILIAS_DO_FORMATO = { oficina_dos_robos: ["robos"], dia_de_final: ["esportes", "formas"], estadio: ["esportes", "formas"], quadra: ["esportes", "formas"], jogo_e_circuito: ["esportes", "formas"], campo_e_mar: ["esportes", "formas"], cidade: ["cidade"], rua_de_lojinhas: ["cidade"], cidade_do_faz_de_conta: ["cidade"], fliperama_na_lua: ["espaco"], reino_do_castelo: ["natureza", "bichos"], castelo_da_rainha: ["natureza", "doces"], clareira_dos_ursos: ["bichos", "natureza"], porto_do_tesouro: ["mar"] };
/** Os adesivos de chão que continuam a história de cada família. */
const NO_CHAO = { cidade: ["largada", "amarelinha", "setacurva"], esportes: ["largada", "alvochao", "setacurva"], formas: ["setacurva", "alvochao", "amarelinha"], mar: ["ondachao", "pedras", "caracol"], espaco: ["alvochao", "pegadas", "amarelinha"], robos: ["setachao", "alvochao", "amarelinha"], monstros: ["pegadas", "amarelinha", "caracol"], bichos: ["pegadas", "pedras", "amarelinha"], selva: ["patas", "pedras", "trilha"], natureza: ["pedras", "trilha", "caracol"], doces: ["amarelinha", "caracol", "pegadas"], circo: ["amarelinha", "caracol", "setacurva"] };
/** { paredes, chao }: as famílias dos adesivos de parede e as artes de chão que combinam com a ideia. Espaço de bebê fica nos bichos. */
export function adesivosDaHistoria(tema, formato = "", publico = "", linha = "") {
  if (publico === "pulo" && linha !== "tematico") return { paredes: ["esportes", "formas"], chao: ["setacurva", "alvochao", "largada", "setachao"], qualquer: true };
  const f = FAMILIAS_DO_FORMATO[formato] || (publico === "baby" && !["mar", "doces", "praia"].includes(tema) ? ["bichos", "natureza"] : FAMILIAS_DO_TEMA[tema]) || ["formas"]; return { paredes: f, chao: NO_CHAO[f[0]] || NO_CHAO.formas };
}
/** O parque de trampolins recebe do pequeno ao adulto: nas linhas Moderno e Padrão a parede é de esporte, luz e forma, e não de bichinho. */
const PAREDES_DO_PULO = ["zigue", "raios", "neon", "tunel", "grafite", "retro", "estadio", "volumes", "supergrafico", "cubos", "faixas", "faiscas", "circuito", "orbitas", "base"];
/** Os papéis de parede que servem à ideia, dos que combinam com o tema. */
export function paredesDaHistoria(murais, publico = "", linha = "") { if (publico !== "pulo" || linha === "tematico") return murais; const l = murais.filter((k) => PAREDES_DO_PULO.includes(k)); return l.length ? l : ["supergrafico", "estadio", "volumes"]; }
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
export const servePara = (f, s) => s.area >= f.m2[0] && s.area <= f.m2[1] && s.lado >= f.lado && s.pe >= f.pe && s.pe <= (f.pe_max || 99) && f.para.includes(s.publico) && (!f.principal || s.cabe(f.principal)) && !(s.nao || []).includes(f.principal) && !(s.semGrande && GRANDES.includes(f.principal));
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

/** Os formatos modernos que têm o tema no próprio nome, contados sem ele: valem quando a cor pedida é outra. [nome, por quê (o de sempre, se vazio)]. */
export const SEM_O_TEMA = {
  arena_de_luz: ["Arena de parede a parede", "A malha de camas corre de parede a parede, sobe pela parede do fundo, e a espuma recebe o salto."],
  arena_turbo: ["Arena dos saltos", ""],
  cidade_das_luzes: ["A torre do relógio", "A torre do relógio no fundo chama, e a pista larga desce no meio de todo mundo."],
  tubo_na_noite: ["O tubo em S", "Um tubo em S cruza a sala inteira: dá para ver quem desce de qualquer lugar."],
  jardim_macaron: ["Jardim redondo", "Tudo redondo e macio: o guarda-sol aceso faz teto para as bolinhas e a foto sai sozinha."],
  casinha_macaron: ["Casinha redonda", ""],
  laboratorio_de_bolinhas: ["A cabine e o tubo", "Uma cabine no alto e um tubo até as bolinhas: entra por cima e aparece lá embaixo."],
  torres_faisca: ["Duas torres no alto", ""],
  cabine_na_lua: ["Cabine no alto", ""],
};
