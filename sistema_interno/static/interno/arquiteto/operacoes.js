/* ======================================================================
   AS ORDENS da Arquiteta (a inteligência artificial) viram mudança no
   projeto. Cada uma já veio conferida pelo servidor (ia.limpar_operacoes);
   o lugar exato e a passagem são sempre do motor. Devolve o que não deu e o
   que foi feito, com o id de cada coisa, para a pessoa achar e editar.
   ====================================================================== */
import * as M from "./motor.js";
import { BLOCOS, QUER, ajustarMalha, comporArea, eDeBlocos } from "./blocos.js";
import { QUER_NO_PARQUE } from "./parque.js";
import * as L from "./elementos.js";

export async function aplicar(E, ops, { aoCriar = () => {} } = {}) {
  const falhas = [], novos = [], feito = []; let doc = E.doc, tudo = false, desfez = false;
  const sala = () => M.prepararSala(doc.espaco), acha = (id) => doc.objetos.find((o) => o.id === id), lugar = (v, eixo) => { const s = sala(); return Math.round((v + (eixo === "x" ? s.x0 : s.z0)) * 1000) / 1000; };
  const por = (o, op) => {
    if (op.x >= 0 && op.z >= 0) { const n = { ...o, x: lugar(op.x, "x"), z: lugar(op.z, "z"), r: op.giro >= 0 ? op.giro % 360 : 0, y: o.y || 0 }; if (M.cabeNaSala(M.corpoDe(n), sala()) && !doc.objetos.some((x) => M.sobrepoe(M.corpoDe(n), M.corpoDe(x)))) { delete n.inteiro; doc.objetos.push(n); novos.push(n.id); return true; } }
    const r = M.encaixar(doc, o, E.catalogo, 1 + doc.objetos.length); if (!r.objeto && (o.h || 0) <= sala().pe) { const p = L.lugarPelaMedida(doc, o); if (p) r.objeto = { ...o, ...p, y: o.y || 0 }; } if (r.objeto) delete r.objeto.inteiro; if (r.objeto) { if (op.giro >= 0 && op.x < 0) { const g = { ...r.objeto, r: op.giro % 360 }; if (M.cabeNaSala(M.corpoDe(g), sala())) r.objeto = g; } doc.objetos.push(r.objeto); novos.push(r.objeto.id); return true; }
    falhas.push(`${M.nomeDe(o, E.catalogo)}: ${r.motivo}`); return false;
  };
  // os blocos são achados antes de começar: cada mudança troca a ordem deles
  const refs = E.blocosDitos || new Map(), blocoDe = new Map(); for (const op of ops) if (String(op.alvo).includes("#") && !blocoDe.has(op.alvo)) { const o = acha(op.alvo.split("#")[0]), q = refs.get(op.alvo), b = o && q && (o.blocos || []).find((x) => x.t === q.t && x.x === q.x && x.z === q.z && (x.n || 1) === (q.n || 1)); if (b) blocoDe.set(op.alvo, b); }
  const conta = (texto, id, b) => feito.push({ texto, id, ...(b ? { b } : {}) }), VERBO = { remover: "Tirei", mover: "Mudei de lugar", girar: "Virei", medida: "Mudei a medida", cor: "Pintei", opcao: "Mudei", outra_versao: "Refiz", trocar: "Troquei" };
  const solta = (o) => { if (!o.blocos.length) doc.objetos = doc.objetos.filter((x) => x.id !== o.id); };
  /** A ordem sobre um bloco de dentro do brinquedo. Devolve o bloco que ficou no lugar. */
  const noBloco = (op, o, b) => {
    const nome = L.nomeDoBloco(b); if (op.acao !== "focar")
    switch (op.acao) {
      case "remover": o.blocos = o.blocos.filter((q) => q !== b); solta(o); return null;
      case "trocar": { const n = L.trocarBloco(o, b, op.tipo, doc.espaco, doc.tema); if (!n) { falhas.push(`${BLOCOS[op.tipo].nome} não cabe no lugar de ${nome}`); return b; } if (op.cor) n.cor = op.cor; blocoDe.set(op.alvo, n); return n; }
      case "soltar": { const e = L.soltarBloco(o, b), quer = op.x >= 0 && op.z >= 0 ? [lugar(op.x, "x"), lugar(op.z, "z")] : [e.x, e.z]; solta(o); const p = L.lugarPelaMedida(doc, e, quer) || { x: e.x, z: e.z, r: e.r }, n = { ...e, ...p }; doc.objetos.push(n); novos.push(n.id); return null; }
      case "mover": if (!L.moverBloco(o, b, lugar(Math.max(0, op.x), "x"), lugar(Math.max(0, op.z), "z"))) falhas.push(`${nome}: não há módulo livre ali no brinquedo`); return b;
      case "girar": if (!L.virarBloco(o, b, op.giro < 0 ? 0 : op.giro)) falhas.push(`${nome} não tem lado para virar`); return b;
      case "medida": if (!L.medirBloco(o, b, op.largura, op.fundo)) falhas.push(`${nome}: esse tamanho não cabe entre os vizinhos`); return b;
      case "cor": if (BLOCOS[b.t].piso || BLOCOS[b.t].cores) b.cor = op.cor; else falhas.push(`${nome}: a cor deste bloco segue o tema`); return b;
      case "opcao": if (!L.opcaoDoBloco(b, op.tipo, op.texto)) falhas.push(`${nome}: essa opção não existe nele`); return b;
      case "focar": novos.push(o.id); return b; default: return b;
    }
  };
  for (const op of ops) {
    const dono = op.alvo ? String(op.alvo).split("#")[0] : "", ehBloco = dono !== op.alvo && !!op.alvo, o = op.alvo ? acha(dono) : null, bl = ehBloco ? blocoDe.get(op.alvo) : null, erros = falhas.length, nomeAntes = bl ? L.nomeDoBloco(bl) : o ? M.nomeDe(o, E.catalogo) : ""; if (op.alvo && !["paredes", "piso", "teto"].includes(op.alvo) && (!o || (ehBloco && (!bl || !o.blocos.includes(bl))))) { falhas.push("uma das coisas pedidas já não está no projeto"); continue; }
    const preso = o && o.travado && !["travar", "destravar", "focar"].includes(op.acao); if (preso) { falhas.push(`${M.nomeDe(o, E.catalogo)} está travado`); continue; }
    try {
      if (ehBloco) { const b = noBloco(op, o, bl); if (falhas.length === erros && op.acao !== "focar") conta(`${VERBO[op.acao] || "Soltei"}: ${b && op.acao === "trocar" ? `${nomeAntes} por ${L.nomeDoBloco(b)}` : nomeAntes}`, op.acao === "soltar" ? novos.at(-1) : acha(o.id) ? o.id : null, op.acao === "remover" || op.acao === "soltar" ? null : b || bl); continue; }
      const quantos = novos.length;
      switch (op.acao) {
        case "elemento": { const n = L.novoElemento(op.tipo, { pe: sala().pe, largura: op.largura, fundo: op.fundo }); const [w, d, h] = L.medidaDoElemento(n, doc.espaco, doc.tema); por({ ...n, w, d, h, inteiro: true }, op); break; }
        case "bloco": { const D = BLOCOS[op.tipo], base = { t: op.tipo, ...(D.vira ? { vira: D.padrao || "frente" } : {}), ...(op.tipo === "loja" ? { loja: "mercadinho" } : {}) }, V = o.area === "parque" ? 2 : 1.05, tam = { largura: op.largura ? Math.max(D.min[0], Math.round(op.largura / V)) : 0, fundo: op.fundo ? Math.max(D.min[1], Math.round(op.fundo / V)) : 0 }, antes = JSON.stringify(o); let b = L.melhorLugar(o, base, doc.espaco, doc.tema, tam); if (!b) { b = L.crescerPara(o, base, E.limites(o, "w")[1], tam); if (b && !M.cabeNaSala(M.corpoDe(o), sala())) { Object.assign(o, JSON.parse(antes)); b = null; } } if (!b) { falhas.push(`${D.nome} não coube em ${M.nomeDe(o, E.catalogo)}`); break; } if (op.cor) b.cor = op.cor; o.blocos.push(b); conta(`Pus ${L.nomeDoBloco(b)} em ${M.nomeDe(o, E.catalogo)}`, o.id, b); break; }
        case "juntar": { const outros = op.texto ? op.texto.split(",").map(acha).filter(Boolean) : L.vizinhosDe(o, doc.objetos), r = L.juntar([o, ...outros]); if (r.motivo) { falhas.push(r.motivo); break; } doc.objetos[doc.objetos.findIndex((x) => x.id === r.objeto.id)] = r.objeto; doc.objetos = doc.objetos.filter((x) => !r.tirar.includes(x.id)); conta("Juntei num brinquedo só", r.objeto.id); break; }
        case "colecao": { const [g] = await E.daColecao([op.tipo]); doc = E.doc; if (!g) { falhas.push("o guardado saiu da coleção"); break; } const n = L.blocoDoConjunto(g, E.catalogo); if (por(n, op)) { const p = doc.objetos.pop(); novos.pop(); const l = L.desempacotar(g, p); doc.objetos.push(...l); novos.push(l[0].id); feito.push({ texto: `Pus ${g.nome}`, id: l[0].id }); } break; }
        case "sala": { const n = M.salaRetangular(op.largura, op.fundo, op.altura || doc.espaco.pe_direito); doc.espaco = { ...doc.espaco, ...n, obstaculos: [] }; tudo = true; break; }
        case "gerar": { const p = M.PROGRAMAS[op.tipo], g = doc.gerador || {}, quer = Object.entries(g.colecao || {}).filter(([k, n]) => n > 0 && E.colecao.has(k)), cj = await E.daColecao(quer.map(([k]) => k)); doc = E.doc; const r = M.projetar(doc.espaco, { ...p, conjuntos: quer.flatMap(([k, n]) => { const c = cj.find((q) => String(q.id) === k); return c ? Array.from({ length: n }, () => L.blocoDoConjunto(c, E.catalogo)) : []; }), itens: Object.entries(g.qtd || {}).map(([id, qtd]) => ({ id, qtd })), so: g.fora && g.fora.length ? E.catalogo.itens.filter((i) => i.tipo !== "grande" && !g.fora.includes(String(i.id))).map((i) => String(i.id)) : undefined, temas: op.texto ? [op.texto] : p.temas }, E.catalogo, { fixos: doc.objetos.filter((x) => x.travado), semente: 1 + Math.floor(Math.random() * 9999), ideias: 2 })[0]; if (!r) { falhas.push("não achei uma planta que caiba nessa sala"); break; } doc.objetos = r.objetos; doc.tema = op.texto || r.tema || doc.tema; doc.programa = op.tipo; doc.gerador = { ...g, modelo: op.tipo }; delete doc.ambiente; tudo = true; break; }
        case "area": { const a = E.catalogo.areas[op.tipo]; por(op.tipo === "blocos" ? M.novosBlocos(op.largura || a.ideal[0], op.fundo || a.ideal[1], sala().pe, 1 + Math.floor(Math.random() * 9999), { itens: String(op.texto || "").split(/[,; ]+/).filter((k) => k in QUER) }) : op.tipo === "parque" ? M.novoParque(op.largura || a.ideal[0], op.fundo || a.ideal[1], sala().pe, 1 + Math.floor(Math.random() * 9999), { itens: String(op.texto || "").split(/[,; ]+/).filter((k) => k in QUER_NO_PARQUE) }) : M.novaArea(op.tipo, op.largura || a.ideal[0], op.fundo || a.ideal[1], { semente: 1 + Math.floor(Math.random() * 9999) }), op); break; }
        case "item": for (let i = 0; i < op.quantidade; i++) if (!por(M.novoItem(op.tipo, E.catalogo), i ? { ...op, x: -1, z: -1 } : op)) break; break;
        case "apoio": for (let i = 0; i < op.quantidade; i++) if (!por(M.novoApoio(op.tipo), i ? { ...op, x: -1, z: -1 } : op)) break; break;
        case "criar": { aoCriar(op.texto); const r = await E.pedir("criar_objeto", { pedido: op.texto, largura: op.largura, fundo: op.fundo, altura: op.altura }); E.receitas.set(r.chave, r.receita); doc = E.doc; por(M.novoCriado(r.chave, r.receita), op); break; }
        case "remover": doc.objetos = doc.objetos.filter((x) => x.id !== op.alvo && !(o.tipo === "peca" && o.grupo && x.grupo === o.grupo)); break;
        case "mover": { const n = { ...o, x: lugar(Math.max(0, op.x), "x"), z: lugar(Math.max(0, op.z), "z") }; if (!M.cabeNaSala(M.corpoDe(n), sala())) falhas.push(`${M.nomeDe(o, E.catalogo)}: ali não cabe`); else Object.assign(o, n); break; }
        case "girar": o.r = ((op.giro % 360) + 360) % 360; break;
        case "medida": if (o.tipo === "item") { falhas.push(`${M.nomeDe(o, E.catalogo)} é do site: a medida não muda`); break; } for (const [c, v] of [["w", op.largura], ["d", op.fundo], ["h", op.altura]]) if (v && !(c === "h" && o.tipo === "area")) { const l = E.limites(o, c); o[c] = Math.min(l[1], Math.max(l[0], v)); } if (eDeBlocos(o.area)) ajustarMalha(o); break;
        case "cor": {
          if (["paredes", "piso", "teto"].includes(op.alvo)) { const a = (doc.ambiente = doc.ambiente || {}); if (op.alvo === "teto") a.teto = op.cor; else if (op.alvo === "piso") a.piso = { ...(a.piso || {}), cor: op.cor, ...(op.cor2 ? { cor2: op.cor2 } : {}) }; else a.paredes = doc.espaco.contorno.map((_, i) => ({ ...((a.paredes || [])[i] || {}), cor: i % 2 && op.cor2 ? op.cor2 : op.cor })); tudo = true; break; }
          const g = E.grupos.get(o.id), l = g ? E.cena.coresDe(g).filter((c) => !cinza(c.orig)) : []; if (l.length) { o.pintura = { ...(o.pintura || {}), [l[0].orig]: op.cor }; if (op.cor2 && l[1]) o.pintura[l[1].orig] = op.cor2; } break;
        }
        case "tema": doc.tema = op.tipo; delete doc.ambiente; tudo = true; break;
        case "opcao": if (op.tipo === "sem") { const s = new Set(o.sem || []); for (const k of op.texto.split(/[,; ]+/).filter(Boolean)) s.add(k); o.sem = [...s]; } else o[op.tipo] = op.texto; break;
        case "outra_versao": o.semente = 1 + Math.floor(Math.random() * 99999); if (eDeBlocos(o.area)) { ajustarMalha(o); o.blocos = comporArea(o.area, o.nx, o.nz, o.alto || 3.2, {}, o.semente); } break;
        case "travar": o.travado = true; break; case "destravar": delete o.travado; break;
        case "focar": novos.push(op.alvo); break; case "desfazer": E.desfazer(); doc = E.doc; desfez = true; break; default:
      }
      if (falhas.length === erros) { if (VERBO[op.acao]) conta(`${VERBO[op.acao]}: ${o ? nomeAntes : op.alvo}`, op.acao === "remover" ? null : o ? o.id : null); else if (["area", "elemento", "item", "apoio", "criar"].includes(op.acao)) for (const id of novos.slice(quantos)) conta(`Pus ${M.nomeDe(acha(id), E.catalogo)}`, id); else if (op.acao === "gerar") conta("Montei o espaço de novo", null); else if (op.acao === "sala") conta("Mudei a medida da sala", null); else if (op.acao === "tema") conta("Mudei o tema", null); }
    } catch (e) { falhas.push(e.message); }
  }
  if (tudo) M.centrar(doc); if (ops.some((o) => !["focar", "desfazer"].includes(o.acao))) { E.sel.clear(); E.desenharTudo(); E.mudou({}); if (tudo) E.palco.mostrarTudo(E.sala()); }
  const vivos = novos.filter((id) => E.objeto(id)); const celular = typeof matchMedia !== "undefined" && matchMedia("(max-width: 900px)").matches; // no celular a escolha fecharia a conversa, que mostra o que foi feito
  if (vivos.length && !tudo && (!celular || ops.some((o) => o.acao === "focar"))) E.escolher(vivos.at(-1), { focar: ops.some((o) => o.acao === "focar") || vivos.length === 1 }); else E.avisa("escolha"); void desfez; return { falhas, feito };
}
const cinza = (h) => { const n = parseInt(h.slice(1), 16), c = [n >> 16, (n >> 8) & 255, n & 255]; return Math.max(...c) - Math.min(...c) < 34; };

/** O que a Arquiteta precisa saber do projeto aberto, em poucas letras. */
export function situacaoDe(E) {
  const s = E.sala(), c = E.conferir(), f = (v) => Math.round(v * 100) / 100; E.blocosDitos = new Map();
  const blocos = (o) => (o.blocos || []).slice(0, 60).map((b, i) => { const e = L.comoElemento(o, b), id = `${o.id}#${i}`; E.blocosDitos.set(id, { ...b }); return { id, nome: L.nomeDoBloco(b), chave: b.t, x: f(e.x - s.x0), z: f(e.z - s.z0), medida: `${f(e.w)} x ${f(e.d)}`, ...(b.n === 2 ? { andar: 2 } : {}), ...(E.blocoDaVez && E.blocoDaVez(o) === b ? { escolhido: true } : {}) }; });
  return {
    sala: { largura: f(s.x1 - s.x0), fundo: f(s.z1 - s.z0), pe_direito: s.pe, area_m2: f(s.area), lados: s.lados.map((l) => `${l.i + 1}: ${l.tipo} ${f(l.L)} m`), portas: s.portas.map((p) => `${p.tipo} de ${p.largura} m no lado ${p.lado.i + 1}`) }, tema: E.doc.tema, programa: E.doc.programa || "",
    objetos: E.doc.objetos.filter((o, i, l) => !o.grupo || o.tipo !== "peca" || l.findIndex((q) => q.grupo === o.grupo) === i).slice(0, 120).map((o) => ({ id: o.id, nome: E.nome(o), tipo: o.tipo, chave: o.area || o.apoio || o.ref || "", x: f(o.x - s.x0), z: f(o.z - s.z0), giro: Math.round(o.r || 0), medida: `${f(o.w)} x ${f(o.d)} x ${f(o.h)}`, travado: !!o.travado, ...(eDeBlocos(o.area) ? { blocos: blocos(o) } : {}), ...(E.sel.has(o.id) ? { escolhido: true } : {}) })),
    conferencia: c.problemas.slice(0, 12).map((p) => `${p.nivel}: ${p.texto}`), nota: c.nota,
  };
}
