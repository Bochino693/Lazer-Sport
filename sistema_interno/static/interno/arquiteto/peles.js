/* ======================================================================
   AS PELES: a fachada escultural que veste um brinquedão da casa.

   Por dentro nada muda (o mesmo tubo, os mesmos módulos, a mesma rede de
   segurança); por fora cada vão da frente ganha um painel recortado, o
   topo ganha silhueta e um módulo ganha a escultura. A pele é lida das
   PEÇAS prontas, e não do modelo: por isso serve em blocos, vila, linha e
   brinquedão, em qualquer medida.

   Onde encosta: nas costas do painel está a face de fora da coluna; ele
   avança até 11 cm, preso na coluna e na travessa. Onde não vai nada: na
   boca e na saída dos escorregadores, na frente das lojinhas, no vão livre
   das máquinas, no letreiro da casa e em tudo que já sai para a frente. A
   rede fica inteira atrás de cada janela.

   Só conta (roda também no Worker): os desenhos são desenhos-peles.js.
   ====================================================================== */
import { sorteio } from "./motor.js";

const TODAS = ["blocos", "vila", "linha", "brinquedao"], a3 = (v) => Math.round(v * 1000) / 1000, cm = (v) => String(Math.round(v * 1000) / 10).replace(".", ",");
/** O quanto a pele avança da face da coluna, a maior chapa que passa na porta e a folga até o teto. */
export const MEDIDAS_DA_PELE = { avanco: 0.11, porta: [1.25, 2.45], teto: 0.04, passagem: 0.7, lado: 0.045 };
const V = MEDIDAS_DA_PELE;

/** `area`: as famílias em que serve; `minimo`: pé-direito e largura; `vida`: o nome e a função; `partes`: como a fábrica chama cada peça. */
export const PELES = {
  arcos: { nome: "Arcos e molduras", sub: "Arcos em camadas, sol que gira e luzinhas correndo", icone: "bi-rainbow", area: TODAS, minimo: { altura: 2.5, largura: 2 }, janelas: ["arco", "redondo"],
    vida: { nome: "Portal dos Mil Arcos", faz: "As luzinhas correm pelas molduras e os cata-ventos giram devagar no meio dos arcos.", como: "Entra pelo arco grande, aparece em cada janela e gira o cata-vento do meio pela manivela de dentro.", mecanismo: "Cata-vento em eixo com rolamento e manivela por dentro, com trava de velocidade; fita de LED em 12 V com controlador de sequência. Motorredutor do sol de cima a dimensionar." },
    partes: { janela: "Painel com arco e moldura", dupla: "Painel de dois arcos com cata-vento", crista: "Recorte de meia-lua", heroi: "Arco-íris de cima com sol giratório", portal: "Portal em arco com luzes", pilar: "Capa de coluna listrada" } },
  engrenagens: { nome: "Engrenagens e tambores", sub: "Rodas dentadas que giram encaixadas em volta das janelas", icone: "bi-gear-wide-connected", area: TODAS, minimo: { altura: 2.5, largura: 2 }, janelas: ["redondo", "redondo"],
    vida: { nome: "Fábrica de Voltas", faz: "As engrenagens grandes giram em volta das janelas e levam as pequenas para o outro lado, até o tambor de cima.", como: "Gira o volante por dentro e vê a fachada inteira andar; o relógio de pressão sobe junto.", mecanismo: "Engrenagens de espuma e PEAD em eixo com rolamento, encaixe coberto por disco para não pegar dedo, embreagem que patina se alguém segurar. Volante na altura da criança; motorredutor de apoio a dimensionar." },
    partes: { janela: "Painel com coroa dentada", dupla: "Painel das duas engrenagens", crista: "Engrenagens de cima", heroi: "Tambor giratório com engrenagem", portal: "Portal da casa de máquinas", pilar: "Capa de coluna em cano" } },
  som: { nome: "Caixa de som gigante", sub: "Alto-falantes que batem no ritmo, fone e globo", icone: "bi-boombox", area: TODAS, minimo: { altura: 2.5, largura: 2 }, janelas: ["redondo", "quadro"],
    vida: { nome: "Pancadão Colorido", faz: "Os alto-falantes pulsam no ritmo, as barras de luz sobem e descem e o globo gira no alto.", como: "Aperta os botões grandes por dentro, escolhe a batida e vê a fachada dançar.", mecanismo: "Botões de toque macios ligados a um módulo de som de volume limitado; aro do falante em espuma sobre membrana com pistão de curso curto; LED em 12 V. Motor do globo a dimensionar." },
    partes: { janela: "Painel de alto-falante", dupla: "Frente do rádio gigante", crista: "Barras do equalizador", heroi: "Fone gigante com globo giratório", portal: "Portal com botões de luz", pilar: "Capa de coluna em discos" } },
  bicho: { nome: "Bicho gente boa", sub: "Cada janela é um olho ou uma boca, e ele olha para você", icone: "bi-emoji-grin", area: TODAS, minimo: { altura: 2.5, largura: 2 }, janelas: ["redondo", "arco"],
    vida: { nome: "Bocão Engole-Bolinhas", faz: "Os olhos acompanham quem passa, as orelhas mexem e a bolinha que entra na boca desce pela língua transparente.", como: "Joga a bolinha na boca pelo andar de cima e corre para pegar no pratinho lá embaixo.", mecanismo: "Olhos em eixo com motor de giro curto; tubo transparente de 10 cm da boca ao pratinho, com saída larga e sem canto; sensor que acende o riso. Motores a dimensionar." },
    partes: { janela: "Painel de bicho com janela", dupla: "Cara do bicho", crista: "Orelhas e topete", heroi: "Cabeça do bicho", portal: "Portal da boca", pilar: "Capa de coluna em pata", lingua: "Tubo da língua (desce bolinha)" } },
  castelo: { nome: "Castelo", sub: "Muralha, torres com telhado, ameias e bandeiras ao vento", icone: "bi-bricks", area: TODAS, minimo: { altura: 2.5, largura: 2 }, janelas: ["ogiva", "arco"],
    vida: { nome: "Castelo das Janelas Acesas", faz: "As janelinhas das torres acendem uma por uma e as bandeiras balançam lá no alto.", como: "Entra pelo portão, toca o sino da torre e acende as janelas do castelo.", mecanismo: "Sino de espuma com corda curta e sensor; LED âmbar em 12 V nas janelinhas, com liga e desliga suave; mastro flexível de bandeira." },
    partes: { janela: "Muro com janela em ogiva", dupla: "Muro das duas janelas com brasão", crista: "Ameias", heroi: "Torre do castelo com telhado", portal: "Portão do castelo", pilar: "Capa de coluna em pedra" } },
  robo: { nome: "Robô", sub: "Cabeça que olha em volta, peito aceso e braços na porta", icone: "bi-robot", area: TODAS, minimo: { altura: 2.5, largura: 2 }, janelas: ["quadro", "oito"],
    vida: { nome: "Robô Vigia", faz: "A cabeça olha de um lado ao outro, o peito pulsa e as antenas piscam quando alguém entra.", como: "Passa pela porta entre os braços, sobe até o peito e comanda a cabeça pelas alavancas.", mecanismo: "Cabeça de fibra em mesa giratória com fim de curso e proteção na junta; alavancas de curso livre ligadas às luzes; LED em 12 V. Motorredutor a dimensionar." },
    partes: { janela: "Chapa de robô com janela", dupla: "Peito do robô", crista: "Antenas e aletas", heroi: "Cabeça do robô", portal: "Porta do robô com braços", pilar: "Capa de coluna em pistão" } },
  circo: { nome: "Circo", sub: "Lona listrada, estrelas que giram e bandeirinhas", icone: "bi-balloon", area: TODAS, minimo: { altura: 2.5, largura: 2 }, janelas: ["redondo", "arco"],
    vida: { nome: "Circo da Estrela Giratória", faz: "A estrela gira entre as janelas, as luzes correm em volta do picadeiro e as bandeirinhas balançam na lona.", como: "Abre a cortina, sobe ao picadeiro e gira a roda da estrela para sortear a próxima brincadeira.", mecanismo: "Roda da estrela em rolamento com catraca macia, girada à mão; LED em 12 V com controlador de sequência; lona com laudo de reação ao fogo." },
    partes: { janela: "Painel listrado com janela", dupla: "Picadeiro de duas janelas com estrela", crista: "Bandô com bandeirinhas", heroi: "Lona do circo", portal: "Entrada com cortina", pilar: "Mastro listrado" } },
  oceano: { nome: "Fundo do mar", sub: "Polvo no alto, tentáculos que mexem e ondas andando", icone: "bi-water", area: TODAS, minimo: { altura: 2.5, largura: 2 }, janelas: ["redondo", "arco"],
    vida: { nome: "Polvo Abraça-Barco", faz: "Os tentáculos balançam em volta das escotilhas, as ondas vão e voltam e os olhos do polvo passeiam.", como: "Entra pela concha, olha pelas escotilhas e aperta as ventosas para o polvo responder com luz.", mecanismo: "Ponta dos tentáculos em espuma com alma flexível e motor de curso curto; ondas em trilho com biela coberta; ventosas de silicone com sensor e LED em 12 V. Motores a dimensionar." },
    partes: { janela: "Painel de ondas com escotilha", dupla: "Tentáculos e duas escotilhas", crista: "Ondas de cima", heroi: "Polvo gigante", portal: "Portal da concha", pilar: "Capa de coluna em coral" } },
};
/** O que cada parte é na fábrica: [letra, material, processo, superfície em m², op], no formato de materiais.js. */
const FRENTE = (d) => d.largura * d.altura * 1.35, FEITO = { janela: ["N", "chapa", "fachada", FRENTE], dupla: ["N", "chapa", "fachada", FRENTE], crista: ["N", "chapa", "fachada", FRENTE], portal: ["N", "chapa", "fachada", (d) => (d.largura * d.altura - d.jl * d.ja) * 1.5], pilar: ["N", "espuma", "fachada", (d) => d.largura * d.altura * 0.05], heroi: ["G", "fibra", "fachada", (d) => 2 * (d.largura + d.profundidade) * d.altura * 0.75], lingua: ["U", "policarbonato", "fachada", (d) => 0.33 * d.altura] };
const PRENDE = { janela: "Abraçadeira de aço nas duas colunas e na travessa, parafuso de cabeça chata com tampa.", crista: "Aparafusada na travessa de cima, com arruela larga, em dois pontos ou mais.", heroi: "Quadro da base assentado e preso nas travessas de cima dos quatro lados do módulo, com cabo de segurança.", pilar: "Velcro e cinta em volta da coluna, com zíper por trás.", lingua: "Três abraçadeiras na coluna do meio." };
export const FABRICA_DAS_PELES = Object.fromEntries(Object.entries(PELES).flatMap(([k, p]) => Object.entries(p.partes).map(([q, nome]) => { const [l, m, pr, f] = FEITO[q]; return [`pele_${k}_${q}`, [l, nome, m, pr, f, { prende: PRENDE[q] || PRENDE.janela, ...(q === "heroi" ? { esc: 1, partes: 2, dentro: "estrutura interna de tubo" } : {}) }]]; })));

/* ---------------------------------------------------------------- a cor de cada peça */
const rgb = (h) => [1, 3, 5].map((i) => parseInt(String(h).slice(i, i + 2), 16) || 0), hex = (v) => "#" + v.map((n) => Math.round(Math.min(255, Math.max(0, n))).toString(16).padStart(2, "0")).join(""), misturar = (a, b, t) => { const p = rgb(a), q = rgb(b); return hex(p.map((v, i) => v + (q[i] - v) * t)); };
const brilhoDe = (h) => { const [r, g, b] = rgb(h); return (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255; }, longe = (a, b) => { const p = rgb(a), q = rgb(b); return Math.hypot(...p.map((v, i) => v - q[i])) / 441 + Math.abs(brilhoDe(a) - brilhoDe(b)) * 0.6; }, vivacidade = (h) => { const v = rgb(h); return (Math.max(...v) - Math.min(...v)) / 255; };
/** As cores do tema que servem de fachada: vivas, diferentes entre si, da mais forte para a mais fraca. */
export function coresDaPele(C) {
  const l = [...(C.forma || []), C.painel, ...(C.espuma || []), ...(C.pisos || []), C.painel2, C.toboga, C.roda].filter((c) => /^#[0-9a-f]{6}$/i.test(c || "")), s = []; for (const c of l) if (vivacidade(c) > 0.16 && brilhoDe(c) > 0.045 && brilhoDe(c) < 0.93 && s.every((x) => longe(x, c) > 0.17)) s.push(c);
  while (s.length < 3) s.push(["#2f6fe0", "#ffc531", "#ef5a3c", "#27b3a0"].find((c) => s.every((x) => longe(x, c) > 0.17)) || "#ffc531"); return s.slice(0, 5);
}
/** O jogo de uma peça: a chapa, a moldura que mais aparece nela e o detalhe. */
function trio(vivas, base) { const r = vivas.filter((c) => c !== base).sort((a, b) => longe(b, base) - longe(a, base)); return { cor: base, cor2: r[0] || "#fff5e4", cor3: r[1] || r[0] || "#ffc531" }; }
const COMO_PINTA = { // a base de cada pele, pelo lugar do vão
  castelo: (v) => { const p = misturar(v[0], "#fff0dc", 0.74); return (i, q) => ({ ...trio(v, v[0]), cor: p, cor2: v[0], cor3: v.find((c) => c !== v[0] && brilhoDe(c) > 0.35) || v[1], ...(q === "heroi" && i % 2 ? { cor2: v[1], cor3: v[0] } : {}) }); },
  robo: (v) => { const p = misturar("#c4ccd9", v[0], 0.1); return (i) => { const t = trio(v, v[i % 2]); return i % 2 ? { ...t, cor: v[1], cor2: p, cor3: v[0] } : { ...t, cor: p, cor2: v[0], cor3: v[1] }; }; },
  engrenagens: (v) => (i) => trio(v, v[i % 2]), som: (v) => (i, q) => trio(v, v[q === "dupla" || q === "heroi" ? 0 : (i % 2) + (v.length > 3 && i % 4 === 3 ? 1 : 0)]),
  circo: (v) => { const [a, b] = [...v].sort((x, y) => vivacidade(y) - vivacidade(x)); return () => ({ cor: a, cor2: b, cor3: v.find((c) => c !== a && c !== b) || b }); },
  oceano: (v) => { const frias = [...v].sort((a, b) => { const f = (c) => { const [r, g, bb] = rgb(c); return bb + g * 0.5 - r; }; return f(b) - f(a); }), quente = frias.at(-1); return (i, q) => ({ cor: q === "heroi" ? quente : frias[0], cor2: q === "heroi" ? frias[0] : q === "dupla" ? quente : frias[1], cor3: q === "heroi" || q === "dupla" ? frias[1] : quente }); },
};

/* ---------------------------------------------------------------- lê a estrutura: vãos da frente e dos lados */
const NEUTRAS = new Set(["coluna", "barra", "plataforma", "meio_piso", "teto_rede", "fita_led", "led", "base_chao", "friso", "piso_eva", "campo"]), REDES = new Set(["rede", "tela_furada"]), VIGIAS = new Set(["janela_x", "janela_castelo", "janela"]);
/** A caixa de uma peça no espaço, com folga de quem não sabe o desenho por dentro. */
export function caixaDaPeca({ tipo, p, r = 0, d }) {
  let hx = (d.largura ?? d.comprimento ?? d.diametro ?? 0.3) / 2, hz = (d.profundidade ?? (d.comprimento && d.largura ? d.largura : null) ?? d.diametro ?? d.espessura ?? 0.05) / 2, x = p[0], z = p[2], a = d.altura ?? d.diametro ?? d.espessura ?? d.amplitude ?? 0.1; if (d.comprimento && d.largura && !d.profundidade) hx = d.comprimento / 2;
  if (tipo === "degraus_espuma") { hx = ((d.degraus || 1) * 0.35) / 2; hz = d.largura / 2; } else if (tipo === "espiral") { hx = hz = d.raio + d.diametro / 2 + 0.04; a = d.altura + d.diametro; } else if (tipo === "toboga") { hx = hz = d.raio + 0.39; a = d.altura + 0.76; } else if (tipo === "tubo_s") { hx = d.desvio + d.diametro / 2 + 0.05; z += d.avanco / 2; hz = d.avanco / 2; a = d.altura + d.diametro + 0.1; }
  if (tipo === "rampa_rolos") { hz += 0.05; a += 0.25; } else if (tipo === "argola") { hx = hz = d.diametro / 2 + 0.05; }
  const c = Math.abs(Math.cos((r * Math.PI) / 180)), s = Math.abs(Math.sin((r * Math.PI) / 180)), ex = hx * c + hz * s, ez = hx * s + hz * c; return { x0: x - ex, x1: x + ex, y0: p[1], y1: p[1] + a, z0: z - ez, z1: z + ez };
}
/** Os vãos entre colunas vizinhas de um plano: `eixo` "x" (planos de frente) ou "z" (os lados). */
function vaosDoPlano(e, eixo) {
  const o = eixo === "x" ? 0 : 2, q = eixo === "x" ? 2 : 0, planos = new Map(), giro = eixo === "x" ? 0 : 90, colunas = e.pecas.filter((p) => p.tipo === "coluna"), barras = e.pecas.filter((p) => p.tipo === "barra" && Math.abs((((p.r || 0) % 180) + 180) % 180 - giro) < 1), saida = [];
  for (const c of colunas) { const k = Math.round(c.p[q] / 0.04), v = planos.get(k) || planos.get(k - 1) || planos.get(k + 1); if (v) v.push(c); else planos.set(k, [c]); }
  for (const l of planos.values()) {
    l.sort((a, b) => a.p[o] - b.p[o]); const fixo = l[0].p[q], daqui = barras.filter((b) => Math.abs(b.p[q] - fixo) < 0.06), cume = (c) => c.p[1] + c.d.altura, pares = [];
    // colunas vizinhas; e, por cima de uma coluna baixa no meio (a rampa), as duas altas dos lados dela
    for (let i = 1; i < l.length; i++) { pares.push([l[i - 1], l[i], 0]); for (let k = i + 1, m = cume(l[i]); k < l.length && l[k].p[o] - l[i - 1].p[o] < 2.75; m = Math.max(m, cume(l[k])), k++) if (Math.min(cume(l[k]), cume(l[i - 1])) > m + 0.7) { pares.push([l[i - 1], l[k], m]); break; } }
    for (const [a, b, sobre] of pares) {
      const v = b.p[o] - a.p[o]; if (v < 0.55 || v > 2.75) continue; const meio = (a.p[o] + b.p[o]) / 2, bs = daqui.filter((x) => Math.abs(x.p[o] - meio) < x.d.comprimento / 2).map((x) => x.p[1] + x.d.diametro / 2), topo = Math.min(a.p[1] + a.d.altura, b.p[1] + b.d.altura); if (!bs.length) continue;
      const pe = Math.max(a.p[1], b.p[1], sobre), r = Math.max(a.d.diametro || 0.1, b.d.diametro || 0.1) / 2, base = { fixo, r, topo, pe, barras: bs, cols: [a, b] }; if (v <= 1.36) saida.push({ ...base, a0: a.p[o], a1: b.p[o] }); else for (const k of [0, 1]) saida.push({ ...base, a0: a.p[o] + (v / 2) * k, a1: a.p[o] + (v / 2) * (k + 1), meio: 1 });
    }
  }
  return saida;
}
/** Os lances de um vão, de baixo para cima: cada um entre dois andares com travessa. */
function lancesDe(v, niveis, entra = false) { const y = [Math.max(v.pe, 0), ...niveis.filter((n) => n > v.pe + 0.85 && n < v.topo - 0.6 && v.barras.some((b) => Math.abs(b - n) < 0.16)), v.topo], l = []; const vao = y.at(-1) - y.at(-2); if (vao > (entra ? 2.52 : 2.35)) y.splice(-1, 0, entra ? Math.max(v.topo - 1.05, y.at(-2) + 1.76) : v.topo - 1.05); /* vão alto sem andar: o painel de cima se prende nas colunas e na travessa do topo, acima da cabeça de quem entra */ for (let i = 1; i < y.length; i++) l.push({ y0: y[i - 1], y1: y[i], chao: y[i - 1] < 0.5 }); return l; }

/* ---------------------------------------------------------------- veste */
/**
 * O que a pele `o.pele` põe e tira da estrutura `e` (o resultado de pecasDaArea). `op`: { pe, cores, semente }.
 * Devolve { pecas: as novas, saem: Set das que saem, regras, altura, vida } ou null quando não há onde pôr.
 */
export function vestir(e, o, op) {
  const chave = o.pele, pele = PELES[chave]; if (!pele || !e || !e.pecas || !e.pecas.length) return null;
  const rnd = sorteio((Number(op.semente) || 1) * 7 + chave.length), teto = (Number(op.pe) || 4) - V.teto, vivas = coresDaPele(op.cores || {}), jogo = (COMO_PINTA[chave] || ((v) => (i) => trio(v, v[i % Math.min(3, v.length)])))(vivas), novas = [], saem = new Set(), niveis = (e.niveis || []).filter((n) => n > 0.5), caixas = e.pecas.filter((p) => !NEUTRAS.has(p.tipo)).flatMap((p) => { const c = caixaDaPeca(p); if (p.tipo !== "tubo_s") return [{ p, c }]; const r = p.d.diametro / 2 + 0.06; return [{ p, c: { ...c, y1: p.p[1] + p.d.altura * 0.94, z0: p.p[2] + 0.36 } }, { p, c: { ...c, x0: p.p[0] - r, x1: p.p[0] + r, y0: p.p[1] + p.d.altura - 0.12 } }]; }); // o tubo em S: a boca é estreita, a curva é longe do painel
  const por = (parte, i, p, d, r = 0) => { const q = { tipo: `pele_${chave}_${parte}`, p: p.map(a3), r, d: Object.fromEntries(Object.entries(muitas ? { ...d, leve: 1 } : d).filter(([, v]) => v !== undefined).map(([k, v]) => [k, a3(v)])), ...jogo(i, parte) }; novas.push(q); return q; };
  const alto = Math.max(...e.pecas.filter((p) => p.tipo === "coluna").map((p) => p.p[1] + p.d.altura), 0); let vivosNaFrente = 0; if (!alto) return null;

  /* ------------------------------ a frente: o plano mais à frente em cada x, e o de trás que aparece por cima */
  const planos = vaosDoPlano(e, "x").sort((a, b) => b.fixo - a.fixo || a.a0 - b.a0), muitas = planos.length > 24, frente = []; // `muitas`: brinquedão comprido leva o desenho com menos faces
  for (const v of planos) { const antes = frente.filter((f) => f.fixo > v.fixo + 0.05 && Math.min(f.a1, v.a1) - Math.max(f.a0, v.a0) > 0.25), de = Math.max(0, ...antes.map((f) => f.topo)); if (de > v.topo - 0.3) continue; v.de = de; v.tapa = 0; antes.forEach((f) => (f.tapa = 1)); frente.push(v); }
  /** O vão alto sem rede (o túnel, as ondas): tem brinquedo logo atrás, então o painel com janela pode cobrir. */
  const dentroDeModulo = (v) => (e.modulos || []).some((m) => Math.min(m.x1, v.a1) - Math.max(m.x0, v.a0) > (v.a1 - v.a0) * 0.7 && Math.abs(m.z1 - v.fixo) < 0.12);
  const noPlano = (c, v, l, folga = 0.05) => Math.min(c.x1, v.a1) - Math.max(c.x0, v.a0) > folga && Math.min(c.y1, l.y1) - Math.max(c.y0, l.y0) > folga;
  for (const v of frente) {
    v.F = v.fixo + v.r; v.xc = (v.a0 + v.a1) / 2; v.w = Math.min(v.a1 - v.a0 - 0.006, V.porta[0] - 0.01);
    const degraus = caixas.filter(({ p, c }) => p.tipo === "degraus_espuma" && c.z0 < v.F + 0.5 && c.z1 > v.F + 0.04 && Math.min(c.x1, v.a1) - Math.max(c.x0, v.a0) > 0.2), agua = Math.max(0, ...caixas.filter(({ p, c }) => (p.tipo === "piscina" || p.tipo === "cama" || (p.tipo === "painel" && Math.abs(c.z1 - v.fixo) < 0.12)) && c.y0 < 0.3 && c.z1 > v.fixo - 0.3 && Math.min(c.x1, v.a1) - Math.max(c.x0, v.a0) > 0.2).map(({ p, c }) => (p.tipo === "painel" ? c.y1 : p.d.altura))); v.lances = lancesDe(v, niveis, degraus.length > 0).filter((l) => l.y1 > v.de + 0.3).map((l) => ({ ...l, y0: Math.max(l.y0, v.de ? Math.min(v.de + 0.02, l.y1) : 0) }));
    for (const l of v.lances) {
      const aqui = caixas.filter(({ c }) => noPlano(c, v, l)), sai = aqui.filter(({ p, c }) => p.tipo !== "degraus_espuma" && p.tipo !== "arco_entrada" && !REDES.has(p.tipo) && !VIGIAS.has(p.tipo) && c.z1 > v.F + 0.03 && c.z0 < v.F + 0.35), chapa = aqui.filter(({ p, c }) => (REDES.has(p.tipo) || VIGIAS.has(p.tipo) || p.tipo === "painel_arte") && Math.abs((((p.r || 0) % 180) + 180) % 180) < 1 && Math.abs((c.z0 + c.z1) / 2 - v.fixo) < 0.1);
      const cobre = chapa.reduce((s, { c }) => Math.max(s, (Math.min(c.y1, l.y1) - Math.max(c.y0, l.y0)) / (l.y1 - l.y0)), 0); l.vigias = chapa.filter(({ p }) => VIGIAS.has(p.tipo) || p.tipo === "painel_arte").map((x) => x.p); l.agua = l.chao ? agua : 0;
      l.jeito = sai.length || l.vigias.some((p) => p.d.furo || (p.tipo === "painel_arte" && (p.d.arte === 4 || p.d.arte === 5))) ? "fica" : l.chao && degraus.length ? (l.y1 - l.y0 >= 1.5 ? "porta" : "fica") : cobre > 0.4 || (!l.chao && l.y0 > 1.2 && l.y1 - l.y0 < 1.5 && dentroDeModulo(v)) ? "painel" : "aberto"; l.passa = l.jeito === "porta" ? { x0: Math.min(...degraus.map(({ c }) => c.x0)), x1: Math.max(...degraus.map(({ c }) => c.x1)) } : null;
    }
  }
  // a boca e a saída do escorregador pedem o vão limpo de cima a baixo: nem a capa da coluna chega perto
  const saidas = caixas.filter(({ p }) => ["escorregador", "escorregador_onda", "espiral", "toboga", "tubo_s", "colchonete", "disco"].includes(p.tipo));

  const topoBom = frente.filter((v) => v.topo > alto - 0.05 && !v.meio), ceu = teto - alto, colunaEm = (x, z) => e.pecas.some((p) => p.tipo === "coluna" && Math.abs(p.p[0] - x) < 0.04 && Math.abs(p.p[2] - z) < 0.04 && p.p[1] + p.d.altura > alto - 0.05), zs = [...new Set(e.pecas.filter((p) => p.tipo === "coluna").map((p) => p.p[2]))];
  const fundoDe = (a0, a1, z) => { const l = zs.filter((q) => q < z - 0.5 && z - q < 1.5 && colunaEm(a0, q) && colunaEm(a1, q)); return l.length ? z - Math.max(...l) : 0; }, herois = [];

  /* ------------------------------ a frente de dois vãos: onde a pele mostra a cara */
  const livre = (v) => v.lances.at(-1), pares = []; for (const a of frente) for (const b of frente) if (Math.abs(a.a1 - b.a0) < 0.02 && a.fixo === b.fixo && Math.abs(a.topo - b.topo) < 0.02 && !a.tapa && !b.tapa && b.a1 - a.a0 <= V.porta[1] && Math.abs(a.a1 - a.a0 - b.a1 + b.a0) < 0.04 && !!a.meio === !!b.meio && (!a.meio || a.cols[0] === b.cols[0])) { const la = livre(a), lb = livre(b); if (la && lb && la.jeito === "painel" && lb.jeito === "painel" && Math.abs(la.y0 - lb.y0) < 0.02 && la.y1 - la.y0 >= 0.7 && la.y1 - la.y0 < 1.24) pares.push({ a, b, xc: a.a1, w: b.a1 - a.a0, chao: fundoDe(a.a0, b.a1, a.fixo) }); }
  // a cara fica onde a escultura também pode assentar: com quatro colunas embaixo
  const x0 = Math.min(...frente.map((v) => v.a0), 0), x1 = Math.max(...frente.map((v) => v.a1), 0), largo = x1 - x0, quantas = largo > 9.5 ? 2 : 1, caras = [], alvos = quantas > 1 ? [x0 + largo * 0.27, x0 + largo * 0.75] : [x0 + largo * (0.42 + rnd() * 0.16)];
  for (const t of alvos) { const p = pares.filter((q) => caras.every((c) => Math.abs(c.xc - q.xc) > q.w * 1.2)).sort((m, n) => Math.abs(m.xc - t) + (m.chao ? 0 : 2) - Math.abs(n.xc - t) - (n.chao ? 0 : 2) || m.xc - n.xc)[0]; if (p) { caras.push(p); p.a.cara = p.b.cara = p; } }

  /* ------------------------------ o que cabe em cima de cada módulo */
  if (ceu >= 0.4) {
    const torre = chave === "castelo", vagas = torre ? topoBom.filter((v, i) => i === 0 || i === topoBom.length - 1).map((v) => ({ xc: v.xc, w: v.a1 - v.a0, v, l: [v] })) : caras.map((c) => ({ xc: c.xc, w: c.w, v: c.a, l: [c.a, c.b] })); if (!vagas.length && topoBom.length) { const v = topoBom[Math.floor(topoBom.length / 2)]; vagas.push({ xc: v.xc, w: v.a1 - v.a0, v, l: [v] }); } if (torre && topoBom.length > 6 && caras[0]) vagas.push({ xc: caras[0].xc, w: caras[0].w, v: caras[0].a, l: [caras[0].a, caras[0].b] });
    for (const [i, g] of vagas.entries()) { const f = fundoDe(g.l[0].a0, g.l.at(-1).a1, g.v.fixo); if (!f || (herois.length && torre && vagas[0].v === g.v)) continue; const P = Math.min(f * 0.92, 1.0), A = Math.min(ceu, torre ? 1.2 : 1.05), L = Math.min(g.w * (g.l.length > 1 ? 0.94 : 0.98), V.porta[1] - 0.03); por("heroi", i, [g.xc, alto, g.v.fixo + g.v.r - P / 2 - 0.01], { largura: L, altura: A, profundidade: P, feitio: g.l.some((v) => v.cara) ? 0 : 1 }); g.l.forEach((v) => (v.heroi = 1)); herois.push(g); }
  }

  /* ------------------------------ vão a vão, de baixo para cima */
  const P = V.avanco, miudo = (w, A) => { const k = Math.min(1, w / 0.92, A / 0.86); return k < 0.97 ? k : 0; }; // vão estreito: o mesmo desenho em escala menor
  const abre = (w, A, y0, l, f) => { const k = miudo(w, A); if (k) { const q = abre(w / k, A / k, 0, { ...l, agua: (l.agua || 0) / k }, f); return { jl: q.jl * k, ja: q.ja * k, jy: q.jy * k, feitio: f, escala: k }; } // a abertura: do tamanho do lance, com moldura que cabe
    if (l.chao || A > 1.45) { const jy = Math.min(Math.max((l.agua || 0) + 0.12, A > 1.45 ? 0.46 : 0.24), A * 0.5), jl = w - 0.36; return { jl, ja: A - jy - 0.22, jy, feitio: f }; } const jl = Math.min(w - 0.44, A - 0.42, 0.66), q = pele.janelas[f] === "redondo"; return { jl, ja: q ? jl : Math.min(A - 0.36, jl * 1.12), jy: (A - (q ? jl : Math.min(A - 0.36, jl * 1.12))) / 2 + 0.01, feitio: f }; };
  let maior = [0, 0], n = 0; const conta = (d) => { n++; if (d.largura * d.altura > maior[0] * maior[1]) maior = [d.largura, d.altura]; };
  for (const [i, v] of frente.entries()) {
    const z = v.F + P / 2, ultimo = v.lances.at(-1);
    for (const [k, l] of v.lances.entries()) {
      const y0 = l.chao ? l.y0 + 0.015 : l.y0 - 0.06, y1 = l === ultimo ? l.y1 - 0.075 : l.y1 - 0.065; let A = y1 - y0; if (A < 0.55) continue;
      if (l.jeito === "porta") {
        const meia = (l.passa.x1 - l.passa.x0) / 2 + 0.03, dx = Math.abs((l.passa.x0 + l.passa.x1) / 2 - v.xc), jl = Math.min(Math.max((meia + dx) * 2, V.passagem), v.w - 0.14); if (jl < (meia + dx) * 2 - 0.06) continue; A = Math.min(A, V.porta[1]); const ja = A > 1.72 ? A - 0.24 : A - 0.1, d = { largura: v.w, altura: A, profundidade: P, jl, ja, jy: 0, feitio: 0 }; por("portal", i, [v.xc, y0, z], d); conta(d); v.vestido = 1; continue;
      }
      if (l.jeito !== "painel") continue; if (l === ultimo && v.cara) { if (v.cara.a !== v) continue; const c = v.cara, sobe = Math.min((c.a.heroi && c.b.heroi) || ceu < 0.3 ? 0.1 : 0, V.porta[0] - A - 0.01, teto - y1), H = A + Math.max(0, sobe), jx = (c.w / 2 - 0.036) / 2, // o par cabe no painel com a engrenagem encaixada
          escala = miudo(c.w / 2, A) || undefined, jl = Math.min(jx * 2 - 0.4 * (escala || 1), A - 0.36 * (escala || 1), 0.66), d = { largura: c.w - 0.006, altura: H, profundidade: P, jl, ja: jl, escala, jy: (A - jl) / 2 + 0.02, jx }; por("dupla", i, [c.xc, y0, z], d); conta(d); c.y0 = y0; for (const q of [c.a, c.b]) for (const p of livre(q).vigias) saem.add(p); continue; }
      const partes = A > V.porta[1] - 0.02 ? 2 : 1, h = A / partes, parado = vivosNaFrente >= 8 || (frente.length > 5 && (i + k) % 2) ? 1 : undefined; for (let s = 0; s < partes; s++) { const d = { largura: v.w, altura: h - (partes > 1 ? 0.006 : 0), profundidade: P, ...abre(v.w, h, 0, s ? { ...l, chao: false, agua: 0 } : l, (i + k + s) % 2), parado }; por("janela", i + k, [v.xc, y0 + s * h, z], d); conta(d); } if (!parado) vivosNaFrente++; if (l.chao) v.vestido = 1; for (const p of l.vigias) saem.add(p);
    }
    // o recorte de cima: preso na travessa, alto perto da cara e baixo nas pontas
    if (!v.heroi && !(v.cara && ceu < 0.3) && v.barras.some((b) => b > v.topo - 0.16 && b < v.topo + 0.08)) { const sobra = teto - v.topo, longeDaCara = caras.length ? Math.min(...caras.map((c) => Math.abs(c.xc - v.xc))) / (v.a1 - v.a0) : 2, quer = v.tapa || v.topo < alto - 0.3 ? 0.24 : v.cara ? 0.62 : longeDaCara < 2.2 ? 0.52 : 0.4 + (i % 2) * 0.08, A = Math.min(sobra, quer) + 0.07; if (A >= 0.24 && !caixas.some(({ c }) => Math.min(c.x1, v.a1) - Math.max(c.x0, v.a0) > 0.04 && c.y1 > v.topo + 0.03 && c.y0 < v.topo + A && c.z1 > v.F + 0.01 && c.z0 < v.F + P)) por("crista", i, [v.xc, v.topo - 0.07, z], { largura: v.w, altura: A, profundidade: P, feitio: i % 2, parado: vivosNaFrente >= 9 ? 1 : (vivosNaFrente++, undefined) }); }
  }
  // a capa das colunas que ficam à vista no térreo, longe das saídas
  const feitas = new Set(); for (const [i, v] of frente.entries()) if (!v.de && !v.vestido) for (const [s, c] of v.cols.entries()) { const x = c.p[0], k = Math.round(x * 50); if (feitas.has(k) || frente.some((f) => f.vestido && f.fixo >= v.fixo - 0.05 && (Math.abs(f.a0 - x) < 0.05 || Math.abs(f.a1 - x) < 0.05)) || saidas.some(({ c: q }) => q.x0 - 0.12 < x && q.x1 + 0.12 > x && q.z1 > v.F - 0.05)) continue; const H = Math.min(v.lances[0] ? v.lances[0].y1 : v.topo, V.porta[1]) - 0.11; if (H < 0.8 || c.p[1] > 0.1 || caixas.some(({ p, c: q }) => !REDES.has(p.tipo) && !VIGIAS.has(p.tipo) && p.tipo !== "painel" && q.x0 < x + v.r + 0.03 && q.x1 > x - v.r - 0.03 && q.z1 > v.fixo + 0.02 && q.z0 < v.F + 0.3 && q.y0 < H)) continue; feitas.add(k); const rp = caixas.some(({ p, c: q }) => p.tipo === "loja" && q.x0 < x + 0.12 && q.x1 > x - 0.12) ? v.r * 1.42 : v.r + 0.04; // ao lado da lojinha a capa é justa, para o toldo caber
      por("pilar", i + s, [x, 0, v.fixo + rp / 2], { largura: rp * 2, altura: H, profundidade: rp }); }
  // a língua do bicho: só quando a coluna do meio desce livre até perto do chão
  if (chave === "bicho") for (const c of caras) { const y = c.y0 + 0.04, x = c.xc, tapada = caixas.some(({ p, c: q }) => q.x0 < x + 0.1 && q.x1 > x - 0.1 && q.z1 > c.a.F + 0.02 && q.y0 < y && p.tipo !== "rede"), z = c.a.F + 0.045, base = Math.max(0.42, y - V.porta[1] + 0.05); if (tapada || y < 1.2 || c.a.vestido || c.b.vestido) continue; for (let i = novas.length - 1; i >= 0; i--) if (novas[i].tipo === "pele_bicho_pilar" && Math.abs(novas[i].p[0] - x) < 0.05) novas.splice(i, 1); por("lingua", 0, [x, base, z], { largura: 0.13, profundidade: 0.13, altura: y - base }); }

  /* ------------------------------ os lados: painel fino, entre as colunas, sem passar da medida */
  const lados = vaosDoPlano(e, "z"), xe = Math.min(...lados.map((v) => v.fixo)), xd = Math.max(...lados.map((v) => v.fixo));
  for (const [x, r, s] of [[xd, 90, 1], [xe, 270, -1]]) {
    const l = lados.filter((v) => Math.abs(v.fixo - x) < 0.05 && !v.meio).sort((a, b) => b.a1 - a.a1); for (const [i, v] of l.entries()) {
      const px = x + s * (v.r - V.lado / 2), w = Math.min(v.a1 - v.a0 - v.r * 2 - 0.012, V.porta[0]), zc = (v.a0 + v.a1) / 2, ls = lancesDe(v, niveis); if (w < 0.5) continue;
      for (const [k, q] of ls.entries()) {
        const aqui = caixas.filter(({ c }) => Math.min(c.z1, v.a1) - Math.max(c.z0, v.a0) > 0.05 && Math.min(c.y1, q.y1) - Math.max(c.y0, q.y0) > 0.05), chapa = aqui.filter(({ p, c }) => (REDES.has(p.tipo) || VIGIAS.has(p.tipo) || p.tipo === "painel_arte") && Math.abs((((p.r || 0) % 180) + 180) % 180 - 90) < 1 && Math.abs((c.x0 + c.x1) / 2 - x) < 0.1), sai = aqui.some(({ p, c }) => !REDES.has(p.tipo) && !VIGIAS.has(p.tipo) && (s > 0 ? c.x1 > x + v.r + 0.03 && c.x0 < x + 0.35 : c.x0 < x - v.r - 0.03 && c.x1 > x - 0.35));
        if (sai || !chapa.length || chapa.some(({ p }) => p.d.furo || p.d.arte === 4 || p.d.arte === 5) || (i > 2 && i % 2) || (q.chao && ls.length > 1 && i > 1)) continue; q.agua = q.chao ? Math.max(0, ...aqui.filter(({ p }) => p.tipo === "painel" || p.tipo === "piscina" || p.tipo === "cama").map(({ p }) => p.p[1] + p.d.altura)) : 0; const y0 = q.y0 + (q.chao ? 0.12 : 0.045), A = Math.min(q.y1 - 0.09 - y0, V.porta[1]); if (A < 0.6) continue; const d = { largura: w, altura: A, profundidade: V.lado, ...abre(w, A, 0, q, (i + k) % 2), parado: 1 }; por("janela", i + k + 1, [px, y0, zc], d, r); conta(d); for (const { p } of chapa) if (VIGIAS.has(p.tipo) || p.tipo === "painel_arte") saem.add(p);
      }
      const A = Math.min(teto - v.topo, 0.34); if (A >= 0.24 && i < 4 && !caixas.some(({ c }) => Math.min(c.z1, v.a1) - Math.max(c.z0, v.a0) > 0.04 && c.y1 > v.topo + 0.03 && c.y0 < v.topo + A && c.x1 > x - v.r && c.x0 < x + v.r) && v.barras.some((b) => b > v.topo - 0.16 && b < v.topo + 0.08) && !herois.some((h) => Math.abs(h.xc - x) < 1.3 && i === 0)) por("crista", i + 1, [px, v.topo - 0.01, zc], { largura: v.a1 - v.a0 - 0.02, altura: A, profundidade: V.lado, feitio: (i + 1) % 2, parado: 1 }, r);
    }
  }
  if (!novas.length) return null;
  // atrás de cada janela da pele fica a rede: a vigia que saiu deixa a rede no lugar
  const redes = [...saem].map((p) => ({ tipo: "rede", p: p.tipo === "painel_arte" ? [p.p[0], p.p[1], p.p[2]] : p.p, r: p.r, d: { largura: p.d.largura, altura: p.d.altura }, cor: "#2b303b" })), alturas = novas.map((p) => p.p[1] + p.d.altura), q = novas.filter((p) => p.tipo.endsWith("_heroi"));
  return { pecas: [...redes, ...novas], saem, altura: a3(Math.max(e.altura || 0, ...alturas)), vida: pele.vida, regras: [`Fachada "${pele.nome}" (${pele.vida.nome}): ${n} painéis de compensado naval ou PEAD com relevo em espuma, o maior de ${cm(maior[0])} × ${cm(maior[1])} cm. Todas as partes passam por porta de ${cm(V.porta[0])} × ${cm(V.porta[1])} cm.`, `Cada painel encosta na face de fora das colunas e avança ${cm(V.avanco)} cm: abraçadeira nas duas colunas e na travessa. A rede de segurança fica inteira por trás das janelas.`, q.length ? `${q.length > 1 ? `${q.length} esculturas` : "Uma escultura"} de fibra sobre as travessas de cima (${q.map((p) => `${cm(p.d.largura)} × ${cm(p.d.profundidade)} × ${cm(p.d.altura)}`).join("; ")} cm), com base presa nos quatro lados do módulo e cabo de segurança. Fixação a detalhar por engenheiro.` : "", `O que se mexe: ${pele.vida.faz} ${pele.vida.mecanismo}`].filter(Boolean) };
}
/** A estrutura já vestida, no mesmo formato (ou a própria, quando a pele não cabe). */
export function vestida(e, o, op) { const v = vestir(e, o, op); return v ? { ...e, pecas: [...e.pecas.filter((p) => !v.saem.has(p)), ...v.pecas], regras: [...(e.regras || []), ...v.regras], altura: v.altura, vida: v.vida, pele: o.pele } : e; }

/* ---------------------------------------------------------------- a escolha automática */
const COMBINA = { moderno: ["arcos", "engrenagens", "som"], colorido: ["arcos", "circo", "bicho", "engrenagens"], preto: ["som", "engrenagens", "robo"], circo: ["circo", "engrenagens", "som"], branco: ["arcos", "bicho", "robo"], uva: ["castelo", "bicho", "som"], mar: ["oceano"], selva: ["bicho", "castelo"], praia: ["oceano", "arcos"], espaco: ["robo", "engrenagens"], neon: ["som", "robo", "arcos"], doces: ["arcos", "castelo", "circo"], cidade: ["engrenagens", "robo", "som"], natural: ["arcos", "bicho", "castelo"], minicidade: ["engrenagens", "castelo", "arcos"], galaxia: ["robo", "som", "engrenagens"], macaron: ["castelo", "arcos", "bicho"], turbo: ["engrenagens", "robo", "som"], menta: ["arcos", "bicho", "oceano"], vulcao: ["bicho", "oceano", "engrenagens"], pop: ["som", "arcos", "circo"], faisca: ["engrenagens", "robo", "arcos"], laboratorio: ["robo", "engrenagens", "oceano"] };
/** A pele que conversa com o tema na família `area` ("" quando nenhuma serve ali): a mesma semente dá sempre a mesma. `medida`: { w, pe } para respeitar o mínimo. */
export function peleQueCombina(tema, area, semente = 1, medida = null) { const serve = (k) => PELES[k].area.includes(area) && (!medida || ((medida.w ?? 99) >= PELES[k].minimo.largura && (medida.pe ?? 99) >= PELES[k].minimo.altura)), l = (COMBINA[tema] || Object.keys(PELES)).filter(serve); return l.length ? l[Math.floor(sorteio((Number(semente) || 1) * 13 + 5)() * l.length)] : ""; }
/** A vida da fachada de uma área, para a ficha e o texto do cliente. */
export const vidaDaPele = (chave) => (PELES[chave] ? PELES[chave].vida : null);
