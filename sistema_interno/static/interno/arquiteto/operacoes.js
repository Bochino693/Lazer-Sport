/* ======================================================================
   AS ORDENS da Arquiteta (a inteligência artificial) viram mudança no
   projeto. Cada uma já veio conferida pelo servidor (ia.limpar_operacoes);
   o lugar exato e a passagem são sempre do motor. Devolve o que não deu.
   ====================================================================== */
import * as M from "./motor.js";
import { QUER, ajustarMalha, comporArea, eDeBlocos } from "./blocos.js";
import { QUER_NO_PARQUE } from "./parque.js";

export async function aplicar(E, ops, { aoCriar = () => {} } = {}) {
  const falhas = [], novos = []; let doc = E.doc, tudo = false, desfez = false;
  const sala = () => M.prepararSala(doc.espaco), acha = (id) => doc.objetos.find((o) => o.id === id), lugar = (v, eixo) => { const s = sala(); return Math.round((v + (eixo === "x" ? s.x0 : s.z0)) * 1000) / 1000; };
  const por = (o, op) => {
    if (op.x >= 0 && op.z >= 0) { const n = { ...o, x: lugar(op.x, "x"), z: lugar(op.z, "z"), r: op.giro >= 0 ? op.giro % 360 : 0, y: o.y || 0 }; if (M.cabeNaSala(M.corpoDe(n), sala()) && !doc.objetos.some((x) => M.sobrepoe(M.corpoDe(n), M.corpoDe(x)))) { doc.objetos.push(n); novos.push(n.id); return true; } }
    const r = M.encaixar(doc, o, E.catalogo, 1 + doc.objetos.length); if (r.objeto) { if (op.giro >= 0 && op.x < 0) { const g = { ...r.objeto, r: op.giro % 360 }; if (M.cabeNaSala(M.corpoDe(g), sala())) r.objeto = g; } doc.objetos.push(r.objeto); novos.push(r.objeto.id); return true; }
    falhas.push(`${M.nomeDe(o, E.catalogo)}: ${r.motivo}`); return false;
  };
  for (const op of ops) {
    const o = op.alvo ? acha(op.alvo) : null, preso = o && o.travado && !["travar", "destravar", "focar"].includes(op.acao); if (preso) { falhas.push(`${M.nomeDe(o, E.catalogo)} está travado`); continue; }
    try {
      switch (op.acao) {
        case "sala": { const n = M.salaRetangular(op.largura, op.fundo, op.altura || doc.espaco.pe_direito); doc.espaco = { ...doc.espaco, ...n, obstaculos: [] }; tudo = true; break; }
        case "gerar": { const p = M.PROGRAMAS[op.tipo], g = doc.gerador || {}, r = M.projetar(doc.espaco, { ...p, itens: Object.entries(g.qtd || {}).map(([id, qtd]) => ({ id, qtd })), so: g.fora && g.fora.length ? E.catalogo.itens.filter((i) => i.tipo !== "grande" && !g.fora.includes(String(i.id))).map((i) => String(i.id)) : undefined, temas: op.texto ? [op.texto] : p.temas }, E.catalogo, { fixos: doc.objetos.filter((x) => x.travado), semente: 1 + Math.floor(Math.random() * 9999), ideias: 2 })[0]; if (!r) { falhas.push("não achei uma planta que caiba nessa sala"); break; } doc.objetos = r.objetos; doc.tema = op.texto || r.tema || doc.tema; doc.programa = op.tipo; doc.gerador = { ...g, modelo: op.tipo }; delete doc.ambiente; tudo = true; break; }
        case "area": { const a = E.catalogo.areas[op.tipo]; por(op.tipo === "blocos" ? M.novosBlocos(op.largura || a.ideal[0], op.fundo || a.ideal[1], sala().pe, 1 + Math.floor(Math.random() * 9999), { itens: String(op.texto || "").split(/[,; ]+/).filter((k) => k in QUER) }) : op.tipo === "parque" ? M.novoParque(op.largura || a.ideal[0], op.fundo || a.ideal[1], sala().pe, 1 + Math.floor(Math.random() * 9999), { itens: String(op.texto || "").split(/[,; ]+/).filter((k) => k in QUER_NO_PARQUE) }) : M.novaArea(op.tipo, op.largura || a.ideal[0], op.fundo || a.ideal[1], { semente: 1 + Math.floor(Math.random() * 9999) }), op); break; }
        case "item": for (let i = 0; i < op.quantidade; i++) if (!por(M.novoItem(op.tipo, E.catalogo), i ? { ...op, x: -1, z: -1 } : op)) break; break;
        case "apoio": for (let i = 0; i < op.quantidade; i++) if (!por(M.novoApoio(op.tipo), i ? { ...op, x: -1, z: -1 } : op)) break; break;
        case "criar": { aoCriar(op.texto); const r = await E.pedir("criar_objeto", { pedido: op.texto, largura: op.largura, fundo: op.fundo, altura: op.altura }); E.receitas.set(r.chave, r.receita); doc = E.doc; por(M.novoCriado(r.chave, r.receita), op); break; }
        case "remover": doc.objetos = doc.objetos.filter((x) => x.id !== op.alvo && !(o.grupo && x.grupo === o.grupo)); break;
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
    } catch (e) { falhas.push(e.message); }
  }
  if (tudo) M.centrar(doc); if (ops.some((o) => !["focar", "desfazer"].includes(o.acao))) { E.sel.clear(); E.desenharTudo(); E.mudou({}); if (tudo) E.palco.mostrarTudo(E.sala()); }
  const vivos = novos.filter((id) => E.objeto(id)); if (vivos.length && !tudo) E.escolher(vivos.at(-1), { focar: ops.some((o) => o.acao === "focar") || vivos.length === 1 }); else E.avisa("escolha"); void desfez; return falhas;
}
const cinza = (h) => { const n = parseInt(h.slice(1), 16), c = [n >> 16, (n >> 8) & 255, n & 255]; return Math.max(...c) - Math.min(...c) < 34; };

/** O que a Arquiteta precisa saber do projeto aberto, em poucas letras. */
export function situacaoDe(E) {
  const s = E.sala(), c = E.conferir(), f = (v) => Math.round(v * 100) / 100;
  return {
    sala: { largura: f(s.x1 - s.x0), fundo: f(s.z1 - s.z0), pe_direito: s.pe, area_m2: f(s.area), lados: s.lados.map((l) => `${l.i + 1}: ${l.tipo} ${f(l.L)} m`), portas: s.portas.map((p) => `${p.tipo} de ${p.largura} m no lado ${p.lado.i + 1}`) }, tema: E.doc.tema, programa: E.doc.programa || "",
    objetos: E.doc.objetos.filter((o, i, l) => !o.grupo || l.findIndex((q) => q.grupo === o.grupo) === i).slice(0, 120).map((o) => ({ id: o.id, nome: E.nome(o), tipo: o.tipo, chave: o.area || o.apoio || o.ref || "", x: f(o.x - s.x0), z: f(o.z - s.z0), giro: Math.round(o.r || 0), medida: `${f(o.w)} x ${f(o.d)} x ${f(o.h)}`, travado: !!o.travado, ...(E.sel.has(o.id) ? { escolhido: true } : {}) })),
    conferencia: c.problemas.slice(0, 12).map((p) => `${p.nivel}: ${p.texto}`), nota: c.nota,
  };
}
