/* ======================================================================
   O DOCUMENTO DO OBJETO MONTADO e as peças que entram nele. Contas puras,
   sem tela (rodam no node); a tela é a oficina.js.

   O objeto montado fala a MESMA língua do projeto do espaço: cada coisa é
   um objeto do documento do Arquiteto (motor.js), por isso ele entra em
   qualquer sala como peças de verdade e volta de lá para ser mexido aqui.
     { ficha, tema, objetos, arranjos }
   Além do que o espaço guarda, cada objeto pode ter:
     liga     as cópias ligadas: mudar uma muda todas
     arr, lugar   de qual arrumação ele faz parte ("Nos 4 cantos") e em que
              lugar dela: mudou a base ou a peça, o lugar se refaz sozinho
     oculto   escondido (não sai na foto nem no arquivo)
   arranjos: { id: { tipo, modo, recuo, altura, vira, eixo, cada, quantos, base } }
             (o pedido de alinhar.js, com o id da base)

   E dois tipos só daqui: "arquivo" (um .glb do laboratório, de um brinquedo
   ou de um projeto) e "maquina" (oficina-maquina.js).
   ====================================================================== */
import { CATALOGO_BASE, CATALOGO_EXTRA, GRUPO_DAS_ANTIGAS } from "../montar3d-pecas.js";
import { CATALOGO_DA_CASA } from "./desenhos.js";
import { CATALOGO_DA_OFICINA, ABERTURAS } from "./desenhos-oficina.js";
import { pecasDaArea } from "./estruturas.js";
import { novoId, nomeDe } from "./motor.js";
import { coresDe, paraNumeros, deNumeros } from "./maquina-nossa.js";
import * as A from "./alinhar.js";

const copiar = (o) => JSON.parse(JSON.stringify(o)), a3 = (v) => Math.round(v * 1000) / 1000;

/* ------------------------------------------------ as peças */
export const GRUPOS_DE_PECAS = { formas: "Formas livres", estrutura: "Estrutura", brincar: "Brincadeiras", esporte: "Esporte e ninja" };
const DA_CASA = { roda: "brincar", ondas: "brincar", rampa_rolos: "brincar", sacos: "brincar", rolo: "brincar", triangulo: "brincar", meio_piso: "estrutura", janela_x: "estrutura", friso: "estrutura", campo: "esporte", rede_volei: "esporte" };
export const PECAS = {};
for (const [k, v] of Object.entries(CATALOGO_DA_OFICINA)) PECAS[k] = v;
for (const [k, v] of Object.entries(CATALOGO_BASE)) PECAS[k] = { ...v, grupo: GRUPO_DAS_ANTIGAS[k] || "estrutura" };
for (const [k, v] of Object.entries({ ...CATALOGO_EXTRA, ...CATALOGO_DA_CASA })) PECAS[k] = { ...v, grupo: v.grupo || DA_CASA[k] || "brincar" };

/** As que se usa em quase todo objeto, já na medida e com o nome do que são. */
export const PRONTAS = {
  base: { nome: "Base", icone: "bi-square-fill", tipo: "of_caixa", d: { largura: 6, altura: 0.12, profundidade: 6, canto: 0.02, mat: 0 }, cor: "#f97316" },
  poste: { nome: "Poste", icone: "bi-distribute-vertical", tipo: "of_cilindro", d: { diametro: 0.12, diametro_cima: 0.12, altura: 3.5, canto: 0.01, mat: 2 }, cor: "#2563eb" },
  viga: { nome: "Viga", icone: "bi-dash-lg", tipo: "of_viga", d: { comprimento: 3, diametro: 0.1, quadrada: 0, sobe: 0, mat: 2 }, cor: "#facc15" },
  teto: { nome: "Teto plano", icone: "bi-badge-hd", tipo: "of_caixa", d: { largura: 6, altura: 0.1, profundidade: 6, canto: 0.04, mat: 1 }, cor: "#0ea5e9" },
  aguas: { nome: "Teto de quatro águas", icone: "bi-caret-up-fill", tipo: "of_piramide", d: { largura: 6, profundidade: 6, altura: 1.2, cume: 0, mat: 7 }, cor: "#ef4444", cor2: "#facc15" },
  parede: { nome: "Painel com janela", icone: "bi-window", tipo: "of_painel", d: { largura: 2, altura: 1.8, espessura: 0.05, canto: 0.12, abertura: 1, mat: 1 }, cor: "#8b5cf6" },
  tela: { nome: "Tela de rede", icone: "bi-grid-3x3-gap", tipo: "of_painel", d: { largura: 2, altura: 2, espessura: 0.012, canto: 0, abertura: 0, mat: 5 }, cor: "#1f2937" },
  degrau: { nome: "Degrau de espuma", icone: "bi-bar-chart-steps", tipo: "of_caixa", d: { largura: 1, altura: 0.3, profundidade: 0.4, canto: 0.04, mat: 0 }, cor: "#22c55e" },
};
export function novaPeca(chave, extra = {}) {
  const p = PRONTAS[chave] || PECAS[chave]; if (!p) return null; const tipo = PRONTAS[chave] ? p.tipo : chave;
  return { id: novoId(), tipo: "peca", nome: p.nome, x: 0, y: 0, z: 0, r: 0, w: p.d.largura || p.d.comprimento || p.d.diametro || 1, d: p.d.profundidade || p.d.diametro || 1, h: p.d.altura || 0.1, peca: { tipo, d: copiar(p.d), cor: p.cor, ...(p.cor2 ? { cor2: p.cor2 } : {}) }, ...extra };
}
export const nomeDaPeca = (o, catalogo) => o.nome || (o.tipo === "peca" ? (PECAS[o.peca.tipo] || {}).nome || o.rotulo || "Peça" : o.tipo === "maquina" ? "Máquina" : o.tipo === "arquivo" ? "Objeto 3D" : nomeDe(o, catalogo) || "Peça");

const metro = (nome, min = 0.02, max = 40, passo = 0.1) => ({ nome, un: "m", min, max, passo }), graus = (nome, min = -90, max = 90) => ({ nome, un: "°", min, max, passo: 5, casas: 0 }), conta = (nome, min, max) => ({ nome, un: "", min, max, passo: 1, casas: 0 });
/** O nome, a unidade e o limite de cada medida. `opcoes`: escolhe por ficha, em vez de número. */
export const MEDIDAS = {
  largura: metro("Largura"), comprimento: metro("Comprimento"), profundidade: metro("Profundidade"), altura: metro("Altura", 0.01, 12), espessura: metro("Espessura", 0.004, 2, 0.01),
  diametro: metro("Diâmetro", 0.01, 20, 0.01), diametro_cima: metro("No topo", 0, 20, 0.01), raio: metro("Raio", 0.05, 10), grosso: metro("Grossura", 0.01, 2, 0.01), base: metro("Altura da base", 0, 4), canto: metro("Quina redonda", 0, 2, 0.01), raso: metro("Altura embaixo", 0, 4, 0.05),
  sobe: graus("Inclinação"), rx: graus("Inclinar para a frente", -180, 180), rz: graus("Inclinar para o lado", -180, 180), graus: graus("Curva", 10, 360), abre: graus("Abertura", 20, 360),
  degraus: conta("Degraus", 1, 60), quantidade: conta("Quantidade", 1, 60), lados: conta("Lados", 3, 24), rolos: conta("Rolos", 1, 12), voltas: { nome: "Voltas", un: "", min: 0.25, max: 6, passo: 0.25 }, cume: { nome: "Topo plano", un: "%", min: 0, max: 0.95, passo: 0.05, vezes: 100, casas: 0 },
  fechado: { nome: "Formato", opcoes: ["Aberto", "Fechado"] }, espelhado: { nome: "Lado", opcoes: ["Normal", "Espelhado"] }, quadrada: { nome: "Perfil", opcoes: ["Redondo", "Quadrado"] }, abertura: { nome: "Abertura", opcoes: ABERTURAS },
};
const FORA_DA_LISTA = new Set(["mat", "rx", "rz", "tela", "linhas"]);
/** As medidas que a pessoa muda nesta peça, na ordem do cadastro dela. */
export function medidasDaPeca(o) {
  const p = PECAS[o.peca.tipo], chaves = [...new Set([...Object.keys(p ? p.d : {}), ...Object.keys(o.peca.d)])]; return chaves.filter((k) => !FORA_DA_LISTA.has(k) && MEDIDAS[k] && (typeof o.peca.d[k] === "number" || (o.peca.d[k] === undefined && p && typeof p.d[k] === "number"))).map((k) => ({ k, ...MEDIDAS[k], valor: o.peca.d[k] ?? p.d[k] }));
}
export const eLivre = (o) => o.tipo === "peca" && o.peca.tipo.startsWith("of_");
export const aceitaTexto = (o) => o.tipo === "peca" && ["of_caixa", "of_painel", "of_letreiro"].includes(o.peca.tipo);

/* ------------------------------------------------ as cores do objeto inteiro */
const EM_TRES = ["cor", "cor2", "cor3"], hexa = (c) => (/^#[0-9a-f]{6}$/i.test(c || "") ? c.toLowerCase() : "");
/** Cada lugar com cor de uma peça: { cor, por(nova) }. A do brinquedo do gerador é o tema, e não entra aqui. */
function lugaresDeCor(o) {
  const l = []; if (o.tipo === "peca") for (const k of EM_TRES) if (hexa(o.peca[k])) l.push({ cor: hexa(o.peca[k]), por: (c) => { o.peca[k] = c; } });
  if (o.tipo === "maquina") for (const k of Object.keys(o.cores || {})) if (hexa(o.cores[k])) l.push({ cor: hexa(o.cores[k]), por: (c) => { o.cores[k] = c; } });
  if (o.tipo === "arquivo" && hexa(o.tema)) l.push({ cor: hexa(o.tema), por: (c) => { o.tema = c; } }); return l;
}
/** As cores que o objeto usa, da mais usada para a menos: [{ cor, pecas }]. */
export function coresDoObjeto(doc) {
  const m = new Map(); for (const o of doc.objetos) for (const c of new Set(lugaresDeCor(o).map((l) => l.cor))) m.set(c, (m.get(c) || 0) + 1); return [...m].map(([cor, pecas]) => ({ cor, pecas })).sort((a, b) => b.pecas - a.pecas);
}
/** Troca uma cor por outra em todas as peças: os números das que mudaram. */
export function trocarCor(doc, de, para) {
  de = hexa(de); para = hexa(para); if (!de || !para || de === para) return []; const ids = []; for (const o of doc.objetos) { const l = lugaresDeCor(o).filter((x) => x.cor === de); if (!l.length) continue; for (const x of l) x.por(para); ids.push(o.id); } return ids;
}

/* ------------------------------------------------ a montagem de antes (peças em `p`, .glb por tipo) */
export function deAntes(pecas) {
  return pecas.filter((p) => p && Array.isArray(p.p)).map((p) => {
    const base = { id: novoId(), x: a3(p.p[0]), y: a3(p.p[1]), z: a3(p.p[2]), r: ((p.r || 0) % 360 + 360) % 360, w: 1, d: 1, h: 1 };
    if (["modulo", "objeto", "projeto"].includes(p.tipo)) return { ...base, tipo: "arquivo", de: p.tipo, ref: Number(p.ref), ...(p.s ? { s: p.s } : {}), ...(p.tema ? { tema: p.tema } : {}) };
    return { ...base, tipo: "peca", nome: (PECAS[p.tipo] || {}).nome, peca: { tipo: p.tipo, d: { ...((PECAS[p.tipo] || {}).d || {}), ...(p.d || {}) }, cor: p.cor || (PECAS[p.tipo] || {}).cor, ...(p.cor2 ? { cor2: p.cor2 } : {}) } };
  });
}
/** O documento da montagem guardada: a de agora começa com a ficha; a de antes é convertida, sem perder peça. */
export function abrir(pecas) {
  const l = Array.isArray(pecas) ? pecas : [], ficha = l[0] && l[0].tipo === "ficha" ? l[0] : null, objetos = ficha ? copiar(l.slice(1)) : deAntes(l), arranjos = ficha ? copiar(ficha.arranjos || {}) : {};
  return { tema: (ficha && ficha.tema) || "selva", ...(ficha && ficha.lado ? { lado: ficha.lado } : {}), objetos, arranjos };
}
export const guardar = (doc) => { enxugar(doc); return [{ tipo: "ficha", v: 2, tema: doc.tema, lado: ladoDe(doc), arranjos: doc.arranjos }, ...doc.objetos]; };
/** De que lado do acervo ele fica: o que a pessoa disse, ou o que ele é. */
export const ladoDe = (doc) => doc.lado || (doc.objetos.some((o) => o.tipo === "maquina" || o.tipo === "item") && !doc.objetos.some((o) => o.tipo === "area") && doc.objetos.length < 12 ? "maquinas" : "brinquedos");
/** Arrumação sem base ou sem ninguém e ligação de um só não ficam para trás. */
export function enxugar(doc) {
  const ids = new Set(doc.objetos.map((o) => o.id)), conta = {}; doc.arranjos = doc.arranjos || {};
  for (const [k, a] of Object.entries(doc.arranjos)) if (!ids.has(a.base) || !doc.objetos.some((o) => o.arr === k)) delete doc.arranjos[k];
  for (const o of doc.objetos) if (o.liga) conta[o.liga] = (conta[o.liga] || 0) + 1; for (const o of doc.objetos) { if (o.arr && !doc.arranjos[o.arr]) { delete o.arr; delete o.lugar; } if (o.liga && conta[o.liga] < 2) delete o.liga; }
  return doc;
}

/* ------------------------------------------------ as ligadas e as arrumações */
export const ligadas = (doc, o) => (o.liga ? doc.objetos.filter((q) => q.liga === o.liga && q !== o) : []);
const FORMA = ["peca", "cor", "pintura", "texturas", "adesivos", "w", "d", "h", "texto", "corTema", "cores", "faces", "liso", "modelo", "estimada", "s", "tema", "de", "ref"];
/** A forma de `de` passa para `para` (o lugar, o giro e o nome ficam os dela). */
export function mesmaForma(de, para) { for (const k of FORMA) { if (de[k] === undefined) delete para[k]; else para[k] = copiar(de[k]); } return para; }
/** Uma cópia da peça, ligada a ela. */
export function copiaLigada(o, extra = {}) { o.liga = o.liga || novoId(); const n = { ...copiar(o), id: novoId(), ...extra }; delete n.arr; delete n.lugar; delete n.travado; return n; }
/**
 * Põe `peca` em todos os lugares da arrumação: ela fica no mais perto e as outras são cópias ligadas. `corpo(o)`: a caixa
 * medida no desenho. Devolve os ids novos. Refeita a mesma arrumação, as cópias de antes saem e nada fica dobrado.
 */
export function arrumar(doc, peca, base, op, corpo) {
  const antes = peca.arr && doc.arranjos[peca.arr], velho = peca.arr; if (antes) { const suas = doc.objetos.filter((q) => q.arr === velho && q !== peca && q.liga && q.liga === peca.liga).map((q) => q.id); doc.objetos = doc.objetos.filter((q) => !suas.includes(q.id)); }
  const l = A.lugares(corpo(peca), corpo(base), op), k = novoId(), perto = l.reduce((m, p) => (Math.hypot(p.x - peca.x, p.z - peca.z) < Math.hypot(m.x - peca.x, m.z - peca.z) - 1e-6 ? p : m), l[0]), novas = [];
  doc.arranjos[k] = { ...op, base: base.id }; Object.assign(peca, { x: perto.x, y: perto.y, z: perto.z, r: perto.r, arr: k, lugar: perto.lugar });
  for (const p of l) if (p !== perto) { const n = Object.assign(copiaLigada(peca), { x: p.x, y: p.y, z: p.z, r: p.r, arr: k, lugar: p.lugar }); novas.push(n); doc.objetos.push(n); }
  enxugar(doc); return novas.map((n) => n.id);
}
/** Mudou a base ou alguma das peças: cada uma volta para o seu lugar certo. Devolve os ids que andaram. `corpo` já com a medida nova. */
export function refazerArranjos(doc, mudados, corpo) {
  const andou = new Set(), porId = new Map(doc.objetos.map((o) => [o.id, o])), quem = new Set(mudados);
  for (const [k, a] of Object.entries(doc.arranjos || {})) {
    const base = porId.get(a.base), suas = doc.objetos.filter((o) => o.arr === k); if (!base || !(quem.has(a.base) || suas.some((o) => quem.has(o.id)))) continue;
    for (const o of suas) { const p = A.lugares(corpo(o), corpo(base), a).find((q) => q.lugar === o.lugar); if (!p) continue; if (Math.abs(p.x - o.x) + Math.abs(p.y - (o.y || 0)) + Math.abs(p.z - o.z) > 5e-5 || p.r !== o.r) { Object.assign(o, { x: p.x, y: p.y, z: p.z, r: p.r }); andou.add(o.id); } }
  }
  return [...andou];
}
/** Põe outra peça no lugar desta: ela fica no mesmo canto da arrumação, e as demais continuam ligadas entre si. */
export function trocarNoLugar(doc, o, nova) { const i = doc.objetos.indexOf(o), n = { ...nova, id: novoId(), x: o.x, y: o.y || 0, z: o.z, r: o.r || 0 }; for (const k of ["arr", "lugar", "grupo", "nomeGrupo"]) if (o[k] !== undefined) n[k] = o[k]; doc.objetos[i] = n; enxugar(doc); return n; }

/* ------------------------------------------------ abrir em peças */
/** O brinquedo do gerador em peças soltas, no mesmo lugar e com as mesmas cores. As medidas de cada uma saem do desenho. */
export function emPecas(o, espaco, tema, nome) {
  const e = pecasDaArea(o, espaco, tema), grupo = novoId(), s = Math.sin(((o.r || 0) * Math.PI) / 180), c = Math.cos(((o.r || 0) * Math.PI) / 180);
  return e.pecas.map((p) => { const [x, y, z] = p.p; return { id: novoId(), tipo: "peca", grupo, nomeGrupo: nome, rotulo: p.tipo, nome: (PECAS[p.tipo] || {}).nome, x: a3(o.x + x * c + z * s), y: a3((o.y || 0) + y), z: a3(o.z - x * s + z * c), r: ((((o.r || 0) + (p.r || 0)) % 360) + 360) % 360, w: 1, d: 1, h: 1, peca: { tipo: p.tipo, d: { ...p.d }, cor: p.cor, ...(p.cor2 ? { cor2: p.cor2 } : {}), ...(p.cor3 ? { cor3: p.cor3 } : {}), ...(p.texto ? { texto: p.texto } : {}) }, ...(o.pintura ? { pintura: { ...o.pintura } } : {}) }; });
}

/* ------------------------------------------------ do objeto para o espaço, e de volta */
const SO_DAQUI = ["liga", "arr", "lugar", "oculto", "caixa"];
/** Um bloco simples na medida do que o espaço ainda não sabe desenhar. */
const bloco = (o, nome) => ({ id: o.id, tipo: "peca", nome, rotulo: nome, x: o.x, y: o.y || 0, z: o.z, r: o.r || 0, w: o.w, d: o.d, h: o.h, ...(o.grupo ? { grupo: o.grupo, nomeGrupo: o.nomeGrupo } : {}), peca: { tipo: "of_caixa", d: { largura: a3(o.w), altura: a3(o.h), profundidade: a3(o.d), canto: 0.03, mat: 0 }, cor: "#94a3b8", texto: nome.slice(0, 24) } });
/** A máquina de vocês como peça de sala: o gabinete, as cores, o nome e a arte de cada face vão junto (maquina-nossa.js, paraNumeros). */
const mq = (o) => { const f = Object.values(o.faces || {}).find((q) => q && q.texto), c = o.cores || {}, nome = o.nome || ""; return { id: o.id, tipo: "peca", nome, rotulo: nome, x: o.x, y: o.y || 0, z: o.z, r: o.r || 0, w: o.w, d: o.d, h: o.h, ...(o.grupo ? { grupo: o.grupo, nomeGrupo: o.nomeGrupo } : {}), peca: { tipo: "mq_" + o.modelo, d: { largura: a3(o.w), altura: a3(o.h), profundidade: a3(o.d), ...(o.estimada ? { estimada: 1 } : {}), ...paraNumeros(o) }, cor: c.cor || coresDe(o.modelo).cor || "#2563eb", ...(c.borda ? { cor2: c.borda } : {}), ...(c.led ? { cor3: c.led } : {}), ...(f ? { texto: f.texto.slice(0, 24) } : o.modelo.startsWith("simples-") && nome ? { texto: nome.slice(0, 24) } : {}) } }; };
/** E de volta: a peça de sala que é uma máquina abre como máquina. */
const daMq = (o) => { const p = o.peca, modelo = p.tipo.slice(3), n = deNumeros(p.d), cores = n.cores, faces = n.faces; if (p.cor && p.cor !== coresDe(modelo).cor) cores.cor = p.cor; if (p.cor2) cores.borda = p.cor2; if (p.cor3) cores.led = p.cor3; if (p.texto && !modelo.startsWith("simples-") && !faces.letreiro) faces.letreiro = { texto: p.texto, cor: p.cor3 || "#ffffff", fundo: p.cor2 || p.cor || "#17191e" }; return { id: o.id, tipo: "maquina", modelo, nome: o.nome || o.rotulo || p.texto || "Máquina", x: o.x, y: o.y || 0, z: o.z, r: o.r || 0, w: p.d.largura || o.w, d: p.d.profundidade || o.d, h: p.d.altura || o.h, cores, faces, ...(n.liso ? { liso: true } : {}), ...(p.d.estimada ? { estimada: true } : {}) }; };
/** { objetos, trocados } : as coisas que o espaço entende. `ref(o)`: o produto do cadastro que desenha esta máquina ou este .glb, ou null. */
export function paraEspaco(doc, { ref = () => null, nome = (o) => nomeDaPeca(o, { itens: [], areas: {} }) } = {}) {
  const trocados = [], objetos = doc.objetos.filter((o) => !o.oculto).map((q) => {
    const o = copiar(q); for (const k of SO_DAQUI) delete o[k]; if (o.tipo !== "arquivo" && o.tipo !== "maquina") return o;
    const r = ref(o); if (r) return { id: o.id, tipo: "item", ref: String(r), nome: o.nome, x: o.x, y: o.y || 0, z: o.z, r: o.r || 0, w: o.w, d: o.d, h: o.h, ...(o.grupo ? { grupo: o.grupo, nomeGrupo: o.nomeGrupo } : {}) };
    if (o.tipo === "maquina") return mq(o);
    trocados.push(nome(o)); return bloco(o, nome(o));
  });
  return { objetos, trocados };
}
/** O giro que mais área tem entre as peças (de 0 a 90): o lado em que o conjunto está virado na sala. */
export function giroDoConjunto(l) { const m = new Map(); for (const o of l) { const r = a3((((o.r || 0) % 90) + 90) % 90) % 90; m.set(r, (m.get(r) || 0) + Math.max(0.01, o.w * o.d)); } return [...m].sort((a, b) => b[1] - a[1])[0][0]; }
/** Do espaço para cá: o conjunto em volta do centro e de frente. `ancora` guarda onde ele estava. */
const emOrdem = (v) => (v && typeof v === "object" && !Array.isArray(v) ? Object.fromEntries(Object.keys(v).sort().map((k) => [k, emOrdem(v[k])])) : v), igual = (a, b) => FORMA.every((k) => JSON.stringify(emOrdem(a[k])) === JSON.stringify(emOrdem(b[k])));
/** O que o espaço não guarda (quem está ligado a quem, a arrumação nos cantos) volta do objeto do acervo de onde este saiu, se as peças ainda são as mesmas, na mesma ordem. Mexe no `doc`; devolve se deu. */
export function religar(doc, pecas) {
  const de = abrir(pecas || []), q = de.objetos.filter((o) => !o.oculto), tipo = (o) => (o.peca || {}).tipo || o.modelo || o.area || o.item || o.tipo; if (!q.length || q.length !== doc.objetos.length || q.some((o, i) => tipo(o) !== tipo(doc.objetos[i]))) return false;
  const por = new Map(q.map((o, i) => [o.id, doc.objetos[i].id])), fica = {}; for (const [k, a] of Object.entries(de.arranjos)) if (por.has(a.base)) fica[k] = { ...a, base: por.get(a.base) };
  // só fica ligado o que ainda é igual, e arrumado o que ainda está na medida do lugar
  q.forEach((o, i) => { const n = doc.objetos[i]; if (o.liga && q.every((v, j) => v.liga !== o.liga || igual(doc.objetos[j], n))) n.liga = o.liga; if (o.arr && fica[o.arr]) { n.arr = o.arr; n.lugar = o.lugar; } });
  Object.assign(doc.arranjos, fica); return true;
}
export function doEspaco(objetos) {
  const r = objetos.length === 1 ? objetos[0].r || 0 : giroDoConjunto(objetos), q = { x: 0, z: 0, r }, c = A.envolve(objetos.map((o) => ({ ...o })), q), [x, z] = A.noMundo(q, c.cx, c.cz), y = Math.max(0, a3(c.y0)), ancora = { x: a3(x), y, z: a3(z), r };
  return { ancora, objetos: objetos.map((o) => { const [u, v] = A.noQuadro({ x, z, r }, o.x, o.z), n = { ...(o.tipo === "peca" && String(o.peca.tipo).startsWith("mq_") ? daMq(o) : copiar(o)), x: a3(u), y: a3((o.y || 0) - y), z: a3(v), r: ((((o.r || 0) - r) % 360) + 360) % 360 }; delete n.grupo; delete n.nomeGrupo; return n; }) };
}
/** O conjunto como o motor procura lugar para ele, com a frente das máquinas livre: a máquina sozinha vai como as do site, de costas para a parede; no meio de outras peças, a faixa de quem joga conta. */
export function blocoNoEspaco(L, g, catalogo) {
  const mq = (o) => o.tipo === "peca" && String(o.peca.tipo).startsWith("mq_"), modelo = (catalogo.itens || []).find((i) => i.tipo !== "grande" && i.parede), b = L.blocoDoConjunto(g, catalogo); if (!modelo || !g.objetos.some(mq)) return b;
  if (g.objetos.length === 1 && !((g.objetos[0].r || 0) % 360)) return { id: b.id, tipo: "item", ref: String(modelo.id), nome: g.nome, w: g.w, d: g.d, h: g.h };
  return { ...b, uso: L.usoDoConjunto({ ...g, objetos: g.objetos.map((o) => (mq(o) ? { ...o, tipo: "item", ref: String(modelo.id) } : o)) }, catalogo) };
}
/** De volta: no lugar e no giro de onde saiu, num grupo só. */
export function deVolta(objetos, ancora, grupo, nome) {
  const um = objetos.length === 1, c = A.envolve(objetos), g = grupo || novoId();
  return objetos.map((o) => { const [x, z] = A.noMundo(ancora, o.x - c.cx, o.z - c.cz), n = { ...copiar(o), id: novoId(), x: a3(x), y: a3((o.y || 0) + ancora.y), z: a3(z), r: a3((((o.r || 0) + ancora.r) % 360 + 360) % 360) }; if (um) { delete n.grupo; delete n.nomeGrupo; n.nome = nome || n.nome; } else { n.grupo = g; n.nomeGrupo = nome; } return n; });
}
/** O conjunto em volta do centro, com a medida total: o que vai para a coleção. */
export function conjunto(objetos, nome) {
  const c = A.envolve(objetos), y = Math.min(0, c.y0); return { nome, w: a3(c.w), d: a3(c.d), h: a3(c.y1 - y), objetos: objetos.map((o) => ({ ...copiar(o), x: a3(o.x - c.cx), y: a3((o.y || 0) - y), z: a3(o.z - c.cz) })) };
}
