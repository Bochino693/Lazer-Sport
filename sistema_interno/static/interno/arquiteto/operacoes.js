/* ======================================================================
   AS ORDENS da Arquiteta (a inteligência artificial) viram mudança no
   projeto. Cada uma já veio conferida pelo servidor (ia.limpar_operacoes);
   o lugar exato e a passagem são sempre do motor, e nada fica em cima de
   nada: o que bateria anda até o lugar livre mais perto, ou volta. Devolve o
   que não deu e o que foi feito, com o id de cada coisa, para achar e editar.
   ====================================================================== */
import * as M from "./motor.js";
import { BLOCOS, ajustarMalha, comporArea, eDeBlocos, moduloDe, querDa } from "./blocos.js";
import * as L from "./elementos.js";
import { pecasDaArea } from "./estruturas.js";
import { aplicarPlano, planoDeMover, planoDeTirar, planoDeTrocar } from "./mexer.js";
import { emModulos } from "./partes.js";
import { acertar, acomodar, lugarFora } from "./espaco.js";
import { porAdesivo, todosOs, trocarTema } from "./adesivos-lugar.js";
import { nomeDaArte } from "./adesivos.js";
import { MURAIS } from "./murais.js";
import { TEXTURAS } from "./texturas.js";
import { blocoNoEspaco } from "./oficina-pecas.js";

const faltam = (o, pedidos) => pedidos.filter((k) => !(o.blocos || []).some((b) => b.t === k));
/** A composição é sorteada, e numa medida justa nem todo sorteio leva tudo o que foi pedido: tenta outros antes de dizer que não coube. */
const comTudo = (monta, pedidos) => { let bom = monta(); for (let i = 0; i < 14 && faltam(bom, pedidos).length; i++) { const o = monta(); if (faltam(o, pedidos).length < faltam(bom, pedidos).length) bom = o; } return bom; };

export async function aplicar(E, ops, { aoCriar = () => {} } = {}) {
  const falhas = [], novos = [], feito = []; let doc = E.doc, inicio = JSON.parse(JSON.stringify(doc)), tudo = false;
  const sala = () => M.prepararSala(doc.espaco), acha = (id) => doc.objetos.find((o) => o.id === id), lugar = (v, eixo) => { const s = sala(); return Math.round((v + (eixo === "x" ? s.x0 : s.z0)) * 1000) / 1000; };
  const por = (o, op) => {
    // onde ela pediu, ou o lugar livre mais perto dali; só depois, o melhor da sala
    if (op.x >= 0 && op.z >= 0) { const n = { ...o, x: lugar(op.x, "x"), z: lugar(op.z, "z"), r: op.giro >= 0 ? op.giro % 360 : 0, y: o.y || 0 }; delete n.inteiro; doc.objetos.push(n); const p = acomodar(doc, E.catalogo, [n.id], { raio: 2.5 }); if (p) { n.x = Math.round((n.x + p.dx) * 1000) / 1000; n.z = Math.round((n.z + p.dz) * 1000) / 1000; novos.push(n.id); return true; } doc.objetos.pop(); }
    const r = M.encaixar(doc, o, E.catalogo, 1 + doc.objetos.length); if (!r.objeto && (o.h || 0) <= sala().pe) { const p = L.lugarPelaMedida(doc, o); if (p) r.objeto = { ...o, ...p, y: o.y || 0 }; } if (r.objeto) delete r.objeto.inteiro; if (r.objeto) { if (op.giro >= 0 && op.x < 0) { const g = { ...r.objeto, r: op.giro % 360 }; if (M.cabeNaSala(M.corpoDe(g), sala())) r.objeto = g; } doc.objetos.push(r.objeto); novos.push(r.objeto.id); return true; }
    falhas.push(`${M.nomeDe(o, E.catalogo)}: ${r.motivo}`); return false;
  };
  // os blocos são achados antes de começar: cada mudança troca a ordem deles
  const refs = E.blocosDitos || new Map(), blocoDe = new Map(); for (const op of ops) if (String(op.alvo).includes("#") && !blocoDe.has(op.alvo)) { const o = acha(op.alvo.split("#")[0]), q = refs.get(op.alvo), b = o && q && (o.blocos || []).find((x) => x.t === q.t && x.x === q.x && x.z === q.z && (x.n || 1) === (q.n || 1)); if (b) blocoDe.set(op.alvo, b); }
  const paredeDe = (i) => { const l = sala().lados[i]; if (l && l.tipo !== "aberto") return true; falhas.push(l ? `o lado ${i + 1} é aberto: não tem parede` : `a sala não tem o lado ${i + 1}`); return false; };
  const conta = (texto, id, b) => feito.push({ texto, id, ...(b ? { b } : {}) }), VERBO = { remover: "Tirei", mover: "Mudei de lugar", girar: "Virei", medida: "Mudei a medida", cor: "Pintei", opcao: "Mudei", outra_versao: "Refiz", trocar: "Troquei" };
  /** A cor e o feitio que vieram junto da ordem de pôr ou trocar. */
  const vestir = (b, op) => { if (op.cor && L.pintavel(b.t)) b.cor = op.cor; if (op.texto) L.opcaoDoBloco(b, "feitio", op.texto); };
  const solta = (o) => { if (!o.blocos.length) doc.objetos = doc.objetos.filter((x) => x.id !== o.id); };
  /** A ordem sobre um bloco de dentro do brinquedo. Devolve o bloco que ficou no lugar. */
  /** O plano entra e as outras ordens da mesma leva continuam achando as peças que mudaram de lugar. */
  const vale = (o, p, op) => { for (const [k, v] of blocoDe) if (p.virou && p.virou.has(v)) blocoDe.set(k, p.virou.get(v)); const b = aplicarPlano(o, p); if (op && b) blocoDe.set(op.alvo, b); return b; };
  const noBloco = (op, o, b) => {
    const nome = L.nomeDoBloco(b); if (op.acao !== "focar")
    switch (op.acao) {
      case "remover": { const p = planoDeTirar(o, b); if (!p) { falhas.push("a escada de entrada fica: sem ela não se entra no parque"); return b; } vale(o, p); solta(o); return null; }
      case "trocar": { const p = o.area === "parque" && (BLOCOS[op.tipo] || {}).fam === "parque" ? planoDeTrocar(o, b, op.tipo) : null, n = p ? vale(o, p, op) : b.t === "entrada" ? null : L.trocarBloco(o, b, op.tipo, doc.espaco, doc.tema); if (!n) { falhas.push(`${BLOCOS[op.tipo].nome} não cabe no lugar de ${nome}`); return b; } vestir(n, op); blocoDe.set(op.alvo, n); return n; }
      case "soltar": { if (b.t === "entrada") { falhas.push("a escada de entrada fica no parque"); return b; } const p = lugarFora(doc, E.catalogo, o, b, { perto: op.x >= 0 && op.z >= 0 ? [lugar(op.x, "x"), lugar(op.z, "z")] : null }); if (!p) { falhas.push(`${nome}: não há lugar livre fora do brinquedo, então ficou nele`); return b; } const n = { ...L.soltarBloco(o, b), ...p }; solta(o); doc.objetos.push(n); novos.push(n.id); return null; }
      case "mover": if (o.area === "parque") { const [i, k] = emModulos(o, lugar(Math.max(0, op.x), "x"), lugar(Math.max(0, op.z), "z")), p = planoDeMover(o, b, i - b.w / 2, k - b.d / 2); if (!p) { falhas.push(`${nome} não cabe ali no parque`); return b; } return vale(o, p, op); } if (!L.moverBloco(o, b, lugar(Math.max(0, op.x), "x"), lugar(Math.max(0, op.z), "z"))) falhas.push(`${nome}: não há módulo livre ali no brinquedo`); return b;
      case "girar": if (!L.virarBloco(o, b, op.giro < 0 ? 0 : op.giro)) falhas.push(`${nome} não tem lado para virar`); return b;
      case "medida": if (!L.medirBloco(o, b, op.largura, op.fundo)) falhas.push(`${nome}: esse tamanho não cabe entre os vizinhos`); return b;
      case "cor": if (L.pintavel(b.t)) b.cor = op.cor; else falhas.push(`${nome}: a cor deste bloco segue o tema`); return b;
      case "opcao": if (!L.opcaoDoBloco(b, op.tipo, op.texto)) falhas.push(`${nome}: essa opção não existe nele`); return b;
      case "focar": novos.push(o.id); return b; default: return b;
    }
  };
  for (const op of ops) {
    const colado = op.acao === "remover" && op.alvo ? todosOs(doc).find(({ a }) => a.id === op.alvo) : null; if (colado) { colado.lista.splice(colado.lista.indexOf(colado.a), 1); conta(`Tirei o adesivo ${nomeDaArte(colado.a)}`, null); continue; }
    const dono = op.alvo ? String(op.alvo).split("#")[0] : "", ehBloco = dono !== op.alvo && !!op.alvo, o = op.alvo ? acha(dono) : null, bl = ehBloco ? blocoDe.get(op.alvo) : null, erros = falhas.length, nomeAntes = bl ? L.nomeDoBloco(bl) : o ? M.nomeDe(o, E.catalogo) : ""; if (op.alvo && !["paredes", "piso", "teto"].includes(op.alvo) && ladoDe(op.alvo) === null && (!o || (ehBloco && (!bl || !o.blocos.includes(bl))))) { falhas.push("uma das coisas pedidas já não está no projeto"); continue; }
    const preso = o && o.travado && !["travar", "destravar", "focar"].includes(op.acao); if (preso) { falhas.push(`${M.nomeDe(o, E.catalogo)} está travado`); continue; }
    try {
      if (ehBloco) { const b = noBloco(op, o, bl); if (falhas.length === erros && op.acao !== "focar") conta(`${VERBO[op.acao] || "Soltei"}: ${b && op.acao === "trocar" ? `${nomeAntes} por ${L.nomeDoBloco(b)}` : nomeAntes}`, op.acao === "soltar" ? novos.at(-1) : acha(o.id) ? o.id : null, op.acao === "remover" || op.acao === "soltar" ? null : b || bl); continue; }
      const quantos = novos.length;
      switch (op.acao) {
        case "elemento": { const n = L.novoElemento(op.tipo, { pe: sala().pe, largura: op.largura, fundo: op.fundo }); vestir(n.blocos[0], op); const [w, d, h] = L.medidaDoElemento(n, doc.espaco, doc.tema); por({ ...n, w, d, h, inteiro: true }, op); break; }
        case "bloco": { const D = BLOCOS[op.tipo], base = { t: op.tipo, ...(D.vira ? { vira: D.padrao || "frente" } : {}), ...(op.tipo === "loja" ? { loja: "mercadinho" } : {}) }, [mx, mz] = moduloDe(o), tam = { largura: op.largura ? Math.max(D.min[0], Math.round(op.largura / mx)) : 0, fundo: op.fundo ? Math.max(D.min[1], Math.round(op.fundo / mz)) : 0 }, antes = JSON.stringify(o); let b = L.melhorLugar(o, base, doc.espaco, doc.tema, tam); if (!b) { b = L.crescerPara(o, base, E.limites(o, "w")[1], tam); if (b && !M.cabeNaSala(M.corpoDe(o), sala())) { Object.assign(o, JSON.parse(antes)); b = null; } } if (!b) { falhas.push(`${D.nome} não coube em ${M.nomeDe(o, E.catalogo)}`); break; } vestir(b, op); o.blocos.push(b); const menor = (tam.largura || tam.fundo) && !((b.w >= tam.largura && b.d >= tam.fundo) || (b.d >= tam.largura && b.w >= tam.fundo)); conta(`Pus ${L.nomeDoBloco(b)} em ${M.nomeDe(o, E.catalogo)}${menor ? `, com ${M.metros(b.w * mx)} × ${M.metros(b.d * mz)} m: do tamanho pedido não cabia` : ""}`, o.id, b); break; }
        case "juntar": { const outros = op.texto ? op.texto.split(",").map(acha).filter(Boolean) : L.vizinhosDe(o, doc.objetos), r = L.juntar([o, ...outros]); if (r.motivo) { falhas.push(r.motivo); break; } doc.objetos[doc.objetos.findIndex((x) => x.id === r.objeto.id)] = r.objeto; doc.objetos = doc.objetos.filter((x) => !r.tirar.includes(x.id)); conta("Juntei num brinquedo só", r.objeto.id); break; }
        case "colecao": { const [g] = await E.daColecao([op.tipo]); doc = E.doc; if (!g) { falhas.push("o guardado saiu da coleção"); break; } const n = blocoNoEspaco(L, g, E.catalogo); if (por(n, op)) { const p = doc.objetos.pop(); novos.pop(); const l = L.desempacotar(g, p); doc.objetos.push(...l); novos.push(l[0].id); feito.push({ texto: `Pus ${g.nome}`, id: l[0].id }); } break; }
        case "sala": { const n = M.salaRetangular(op.largura, op.fundo, op.altura || doc.espaco.pe_direito); doc.espaco = { ...doc.espaco, ...n, obstaculos: [] }; tudo = true; break; }
        case "gerar": { const p = M.PROGRAMAS[op.tipo], g = doc.gerador || {}, nao = (g.nao || []).filter((k) => !(p.principal || []).includes(k)), quer = Object.entries(g.colecao || {}).filter(([k, n]) => n > 0 && E.colecao.has(k)), cj = await E.daColecao(quer.map(([k]) => k)); doc = E.doc; const sabe = E.licoes ? await E.licoes() : {}, fora = new Set((g.fora || []).map(String)); doc = E.doc;
          const r = (await E.pensando("pensar", { espaco: doc.espaco, quantas: 1, folego: 0.5, rodada: Date.now() % 100000, fixos: doc.objetos.filter((x) => x.travado), licoes: sabe.licoes || [], referencias: sabe.referencias || [], programa: { ...p, nao, conjuntos: quer.flatMap(([k, n]) => { const c = cj.find((q) => String(q.id) === k); return c ? Array.from({ length: n }, () => L.blocoDoConjunto(c, E.catalogo)) : []; }), itens: Object.entries(g.qtd || {}).map(([id, qtd]) => ({ id, qtd })), so: E.catalogo.itens.filter((i) => i.tipo !== "grande" && !fora.has(String(i.id))).map((i) => String(i.id)), temas: op.texto ? [op.texto] : p.temas } })).ideias[0]; doc = E.doc; if (!r) { falhas.push("não achei uma planta que caiba nessa sala"); break; } doc.objetos = r.objetos; doc.tema = op.texto || r.tema || doc.tema; doc.programa = op.tipo; doc.gerador = { ...g, modelo: op.tipo }; delete doc.ambiente; if (r.ambiente || r.ceu) doc.ambiente = { ...(r.ambiente || {}), ...(r.ceu ? { ceu: r.ceu } : {}) }; tudo = true; break; }
        case "area": { const a = E.catalogo.areas[op.tipo]; const monta = { blocos: M.novosBlocos, parque: M.novoParque, mundo: M.novoMundo }[op.tipo]; const ditos = monta ? String(op.texto || "").split(/[,; ]+/).map((k) => k.split(":")).filter(([k]) => k in querDa(op.tipo)) : [], pedidos = [...new Set(ditos.map(([k]) => k))], feitios = Object.fromEntries(ditos.filter(([k, f]) => f && (BLOCOS[k].feitios || []).includes(f))), quantas = novos.length; por(monta ? comTudo(() => monta(op.largura || a.ideal[0], op.fundo || a.ideal[1], sala().pe, 1 + Math.floor(Math.random() * 9999), { itens: pedidos, feitios }), pedidos) : M.novaArea(op.tipo, op.largura || a.ideal[0], op.fundo || a.ideal[1], { semente: 1 + Math.floor(Math.random() * 9999) }), op);
          const n = novos.length > quantas && acha(novos.at(-1)), sem = n ? faltam(n, pedidos) : []; if (sem.length) { conta(`Pus ${M.nomeDe(n, E.catalogo)}`, n.id); falhas.push(`${sem.map((k) => BLOCOS[k].nome).join(" e ")}: não ${sem.length > 1 ? "couberam" : "coube"} em ${M.metros(n.w)} × ${M.metros(n.d)} m com o resto; aumente a medida`); } break; }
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
        case "papel": case "textura": { // o papel de parede e a textura: a volta toda, um lado, ou a cor de uma peça
          const T = op.acao === "textura", nome = ((T ? TEXTURAS : MURAIS)[op.tipo] || {}).nome || op.tipo, so = ladoDe(op.alvo); if (so !== null && !paredeDe(so)) break; if (o) { const g = E.grupos.get(o.id), l = g ? E.cena.coresDe(g).filter((c) => !cinza(c.orig)) : [], c = l.find((q) => q.orig === op.cor) || l[0]; if (!c) { falhas.push(`${nomeAntes} não tem cor que receba textura`); break; } o.texturas = { ...(o.texturas || {}), [c.orig]: op.tipo }; conta(`Pus ${nome} em ${nomeAntes}`, o.id); break; }
          const a = (doc.ambiente = doc.ambiente || {}); a.paredes = doc.espaco.contorno.map((_, i) => { const p = { ...((a.paredes || [])[i] || {}) }; if (so !== null && so !== i) return p; delete p.foto; delete p.textura; if (T) p.textura = op.tipo; else { p.mural = op.tipo; delete p.cores; } return p; }); conta(op.tipo ? `Pus ${nome} ${so === null ? "nas paredes" : `na parede ${so + 1}`}` : `Deixei ${so === null ? "as paredes lisas" : `a parede ${so + 1} lisa`}`, null); break;
        }
        case "adesivo": {
          const so = ladoDe(op.alvo), alvo = o ? { objeto: o.id, face: "frente" } : op.alvo === "piso" ? { piso: true } : { parede: so }; if (so !== null && !paredeDe(so)) break; const onde = o ? `em ${nomeAntes}` : alvo.piso ? "no piso" : `na parede ${so + 1}`, cores = [op.cor, op.cor2].filter(Boolean), dado = { arte: op.tipo, ...(op.tipo === "texto" ? { texto: op.texto, letra: "contorno" } : {}), ...(op.largura ? { w: op.largura } : {}), ...(op.giro > 0 ? { giro: op.giro % 360 } : {}), ...(cores.length ? { cores } : {}), ...(op.x >= 0 && !o ? (alvo.piso ? (op.z >= 0 ? { x: lugar(op.x, "x"), z: lugar(op.z, "z") } : {}) : { x: op.x, y: op.altura || Math.min(1.7, sala().pe * 0.5) }) : {}) };
          const g = o && E.grupos.get(o.id), a = porAdesivo(doc, alvo, dado, E.catalogo, { raio: 3, ...(g ? { apoio: E.cena.adesivos.apoioDe(o, g, "frente"), menor: 0.4 } : {}) }); if (a) conta(`Pus o adesivo ${nomeDaArte(a)} ${onde}`, o ? o.id : null); else falhas.push(`o adesivo ${nomeDaArte(dado)} não coube ${onde}`); break;
        }
        case "tema": trocarTema(doc, op.tipo); tudo = true; break;
        case "opcao": if (op.tipo === "sem") { const s = new Set(o.sem || []); for (const k of op.texto.split(/[,; ]+/).filter(Boolean)) s.add(k); o.sem = [...s]; } else o[op.tipo] = op.texto; break;
        case "outra_versao": o.semente = 1 + Math.floor(Math.random() * 99999); if (eDeBlocos(o.area)) { ajustarMalha(o); o.blocos = comporArea(o.area, o.nx, o.nz, o.alto || 3.2, {}, o.semente); } break;
        case "travar": o.travado = true; break; case "destravar": delete o.travado; break;
        case "focar": novos.push(op.alvo); break; case "desfazer": E.desfazer(); doc = E.doc; inicio = JSON.parse(JSON.stringify(doc)); break; default:
      }
      if (falhas.length === erros) { if (VERBO[op.acao]) conta(`${VERBO[op.acao]}: ${o ? nomeAntes : op.alvo}`, op.acao === "remover" ? null : o ? o.id : null); else if (["area", "elemento", "item", "apoio", "criar"].includes(op.acao)) for (const id of novos.slice(quantos)) conta(`Pus ${M.nomeDe(acha(id), E.catalogo)}`, id); else if (op.acao === "gerar") conta("Montei o espaço de novo", null); else if (op.acao === "sala") conta("Mudei a medida da sala", null); else if (op.acao === "tema") conta("Mudei o tema", null); }
    } catch (e) { falhas.push(e.message); }
  }
  if (ops.some((o) => !["focar", "desfazer"].includes(o.acao))) {
    // o mundo de bolinhas em que ela mexeu: nenhuma ponte no ar, nenhum bloco alto solto
    for (const o of doc.objetos) { if (o.area !== "mundo" || o.travado || (o.blocos || []).length < 2) continue; const v = inicio.objetos.find((q) => q.id === o.id); if (!v || JSON.stringify(v.blocos) === JSON.stringify(o.blocos)) continue; const r = L.ligarTudo(o, (q) => { try { return (pecasDaArea(q, doc.espaco, doc.tema).avisos || []).length; } catch { return 99; } }); for (const t of r.feito) conta(t.replace(/\.$/, ""), o.id); if (r.solto) conta(`Atenção: ${L.nomeDoBloco(r.solto)} ficou sem caminho lá em cima. Abra Montar para ligar`, o.id); }
    // a última palavra é da sala: compara com o começo e resolve o que ficou batendo
    const r = acertar(doc, inicio, E.catalogo, { salaMudou: JSON.stringify(doc.espaco) !== JSON.stringify(inicio.espaco) }), nome = (l) => (l.length === 1 && acha(l[0]) ? M.nomeDe(acha(l[0]), E.catalogo) : `${l.length} coisas`), por_ = (p) => p.frase || E.motivo(p), esquece = (serve) => { for (let i = feito.length - 1; i >= 0; i--) if (feito[i].id && serve(feito[i].id)) feito.splice(i, 1); };
    for (const v of r.voltaram) { esquece((id) => v.ids.includes(id)); falhas.push(`${nome(v.ids)} ${por_(v.por)}: deixei como estava`); } for (const s of r.sairam) falhas.push(`${s.nome} ${por_(s.por)}${s.por.k === "teto" ? "" : ", e não há outro lugar livre"}`); esquece((id) => !acha(id));
    for (const a of r.ajustados) if (a.dist > 0.1) conta(`Ajustei o lugar de ${nome(a.ids)} em ${M.metros(a.dist)} m, ${(a.por || {}).acesso ? "para deixar a entrada do brinquedo livre" : "para nada ficar em cima de nada"}`, a.ids[0]); else if (a.por.k === "teto") conta(`Desci ${nome(a.ids)}, para caber embaixo do teto`, a.ids[0]); if (r.altos.length) conta(`Atenção: ${nome(r.altos)} não ${r.altos.length > 1 ? "cabem" : "cabe"} mais embaixo do teto`, r.altos[0]); if (r.presos.length) conta(`Atenção: ${nome(r.presos)} ${r.presos.length > 1 ? "ficaram batendo" : "ficou batendo"}. Veja em Conferir`, r.presos[0]);
    if (tudo) M.centrar(doc); E.sel.clear(); E.desenharTudo(); E.mudou({ confiar: true }); if (tudo) E.palco.mostrarTudo(E.sala()); }
  const vivos = novos.filter((id) => E.objeto(id)); const celular = typeof matchMedia !== "undefined" && matchMedia("(max-width: 900px)").matches; // no celular a escolha fecharia a conversa, que mostra o que foi feito
  if (vivos.length && !tudo && (!celular || ops.some((o) => o.acao === "focar"))) E.escolher(vivos.at(-1), { focar: ops.some((o) => o.acao === "focar") || vivos.length === 1 }); else E.avisa("escolha"); return { falhas, feito };
}
/** "lado2" → 1 (o índice da parede, na numeração que a situação manda); null = não é lado. */
const ladoDe = (alvo) => { const m = /^lado(\d+)$/.exec(String(alvo)); return m ? +m[1] - 1 : null; };
const cinza = (h) => { const n = parseInt(h.slice(1), 16), c = [n >> 16, (n >> 8) & 255, n & 255]; return Math.max(...c) - Math.min(...c) < 34; };

/** O que a Arquiteta precisa saber do projeto aberto, em poucas letras. */
export function situacaoDe(E) {
  const s = E.sala(), c = E.conferir(), f = (v) => Math.round(v * 100) / 100; E.blocosDitos = new Map();
  const blocos = (o) => (o.blocos || []).slice(0, 60).map((b, i) => { const e = L.comoElemento(o, b), id = `${o.id}#${i}`; E.blocosDitos.set(id, { ...b }); return { id, nome: L.nomeDoBloco(b), chave: b.t, x: f(e.x - s.x0), z: f(e.z - s.z0), medida: `${f(e.w)} x ${f(e.d)}`, ...(b.n === 2 ? { andar: 2 } : {}), ...(E.blocoDaVez && E.blocoDaVez(o) === b ? { escolhido: true } : {}) }; });
  return {
    sala: { largura: f(s.x1 - s.x0), fundo: f(s.z1 - s.z0), pe_direito: s.pe, area_m2: f(s.area), lados: s.lados.map((l) => `${l.i + 1}: ${l.tipo} ${f(l.L)} m`), portas: s.portas.map((p) => `${p.tipo} de ${p.largura} m no lado ${p.lado.i + 1}`) }, tema: E.doc.tema, programa: E.doc.programa || "",
    // o que está escrito num adesivo pode ser o nome do cliente: não sai daqui
    ambiente: { papel: ((E.doc.ambiente || {}).paredes || []).slice(0, 24).map((p, i) => `${i + 1}: ${(p || {}).textura || ((p || {}).mural ?? "o do tema") || "lisa"}`), adesivos: todosOs(E.doc).slice(0, 60).map(({ alvo, a }) => ({ id: a.id, arte: a.arte, onde: alvo.piso ? "piso" : alvo.objeto || `lado${alvo.parede + 1}` })) },
    objetos: E.doc.objetos.filter((o, i, l) => !o.grupo || o.tipo !== "peca" || l.findIndex((q) => q.grupo === o.grupo) === i).slice(0, 120).map((o) => ({ id: o.id, nome: E.nome(o), tipo: o.tipo, chave: o.area || o.apoio || o.ref || "", x: f(o.x - s.x0), z: f(o.z - s.z0), giro: Math.round(o.r || 0), medida: `${f(o.w)} x ${f(o.d)} x ${f(o.h)}`, travado: !!o.travado, ...(o.livre ? { liberado_para_ficar_em_cima: true } : {}), ...(eDeBlocos(o.area) ? { blocos: blocos(o) } : {}), ...(E.sel.has(o.id) ? { escolhido: true } : {}) })),
    conferencia: c.problemas.slice(0, 12).map((p) => `${p.nivel}: ${p.texto}`), nota: c.nota,
  };
}
