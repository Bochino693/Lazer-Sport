// O montador de objeto em Node, sem tela (LEIA-ME-V10, "Um Arquiteto só"). uso: node oficina.mjs <parte>
//   cantos      as quatro peças iguais no décimo de milímetro, por dentro, no eixo e por fora, com a base reta e girada
//   volta       as pontas, os meios e a volta inteira: o mesmo vão em cada lado, sem dobrar nos cantos
//   alinhar     alinhar, distribuir, repetir, espelhar, girar em volta, encostar e juntar pontas
//   ima         o ímã gruda na borda certa, solta longe e mostra a linha
//   documento   a arrumação se refaz quando a base ou a peça muda, trocar um canto não mexe nos outros, e a montagem de antes abre inteira
//   espaco      o objeto vai para a sala, volta para o mesmo lugar e não perde peça
//   queda       o vídeo do aparelho caiu e o navegador apagou as pinturas: a placa, a arte e a cor de cada face voltam; a arte que falhou é pedida de novo
import { readFileSync } from "node:fs";
const D = new URL("../static/interno/arquiteto/", import.meta.url), traz = (f) => import(new URL(f, D));
const A = await traz("alinhar.js"); let mal = 0, feitas = 0;
const ok = (c, t) => { feitas++; if (c) return; mal++; if (mal <= 20) console.log("FALHOU", t); }, perto = (a, b, e = 1e-4) => Math.abs(a - b) <= e;
const corpo = (id, x, y, z, w, h, d, r = 0) => ({ id, x, y, z, w, h, d, r });

const PARTES = {
  async cantos() {
    const base = corpo("base", 0, 0, 0, 6, 0.12, 6), poste = corpo("p", 1.234, 0.4, -0.7, 0.12, 3.5, 0.12), l = A.nosCantos(poste, base);
    ok(l.length === 4 && new Set(l.map((p) => p.lugar)).size === 4, "não são quatro cantos diferentes");
    for (const p of l) { const f = A.folgas({ ...poste, ...p }, base); ok([Math.min(f.esq, f.dir), Math.min(f.fundo, f.frente)].every((v) => v === 0), `por dentro: sobrou ${JSON.stringify(f)}`); ok(p.y === 0.12, `o poste não ficou em cima da base: ${p.y}`); }
    ok(l.every((p) => Math.abs(p.x) === 2.94 && Math.abs(p.z) === 2.94), `cantos: ${JSON.stringify(l)}`);
    for (const [modo, recuo, quer] of [["dentro", 0.1, 2.84], ["eixo", 0, 3], ["eixo", 0.25, 2.75], ["fora", 0, 3.06], ["fora", 0.05, 3.11]]) ok(A.nosCantos(poste, base, { modo, recuo }).every((p) => perto(Math.abs(p.x), quer) && perto(Math.abs(p.z), quer)), `${modo} ${recuo}: devia dar ${quer}`);
    // a base torta e fora do centro: as quatro com a mesma folga na conta da base, e a mesma distância do meio dela
    const torta = corpo("b", 3.3, 0.2, -1.7, 4.21, 0.3, 2.77, 33), alto = corpo("q", 0, 0, 0, 0.2, 2, 0.31, 33), m = A.nosCantos(alto, torta, { recuo: 0.07 }), d = m.map((p) => Math.hypot(p.x - 3.3, p.z + 1.7));
    for (const p of m) { const f = A.folgas({ ...alto, ...p }, torta); ok(perto(Math.min(f.esq, f.dir), 0.07, 2e-4) && perto(Math.min(f.fundo, f.frente), 0.07, 2e-4) && perto(p.y, 0.5), `base girada: ${JSON.stringify(f)}`); } ok(Math.max(...d) - Math.min(...d) < 2e-4, `as quatro não estão iguais: ${d}`);
    // a peça em L vira para cada canto; a que não é centrada no desenho encosta pela caixa de verdade
    const v = A.nosCantos({ ...poste, x: -2, z: -2 }, base, { vira: true }); ok(JSON.stringify(v.map((p) => p.r)) === "[0,270,180,90]", `virando: ${v.map((p) => p.r)}`);
    const torto = { id: "t", x: 0, y: 0, z: 0, r: 0, caixa: { x0: -0.1, x1: 0.9, y0: 0, y1: 1, z0: -0.2, z1: 0.2 } }; for (const p of A.nosCantos(torto, base)) { const f = A.folgas({ ...torto, ...p }, base); ok(Math.min(f.esq, f.dir) === 0 && Math.min(f.fundo, f.frente) === 0, `peça fora do centro: ${JSON.stringify(f)}`); }
    // o caso do dono: postos à mão, os quatro ficam tortos, e a conta percebe
    const mao = [[-2.9, -2.94], [2.94, -2.94], [2.94, 2.97], [-2.94, 2.94]].map(([x, z]) => A.folgas({ ...poste, x, z }, base)); ok(mao.some((f) => Math.min(f.esq, f.dir) !== 0 || Math.min(f.fundo, f.frente) !== 0), "a conferência não viu os postes tortos");
  },
  async volta() {
    const base = corpo("b", 0, 0, 0, 6, 0.1, 3), p = corpo("p", 0, 0, 0, 0.1, 1, 0.1);
    const pontas = A.nasPontas(p, base); ok(pontas.length === 2 && perto(pontas[0].x, -2.95) && perto(pontas[1].x, 2.95) && pontas.every((q) => q.z === 0), `pontas: ${JSON.stringify(pontas)}`); ok(A.nasPontas(p, base, { eixo: "z" }).every((q) => q.x === 0 && perto(Math.abs(q.z), 1.45)), "pontas no outro lado");
    const meios = A.nosMeios(p, base); ok(meios.length === 4 && meios.filter((q) => q.x === 0).length === 2 && meios.filter((q) => q.z === 0).length === 2, `meios: ${JSON.stringify(meios)}`);
    for (const op of [{ cada: 1 }, { cada: 0.4 }, { quantos: 12 }, { quantos: 7 }]) {
      const l = A.emVolta(p, base, op), f = l.filter((q) => perto(q.z, -1.45)).map((q) => q.x).sort((a, b) => a - b), lado = l.filter((q) => perto(q.x, 2.95)).map((q) => q.z).sort((a, b) => a - b); ok(new Set(l.map((q) => `${q.x}|${q.z}`)).size === l.length, `${JSON.stringify(op)}: duas no mesmo lugar`);
      for (const c of [f, lado]) { const v = c.slice(1).map((x, i) => x - c[i]); ok(Math.max(...v) - Math.min(...v) < 3e-4, `${JSON.stringify(op)}: vãos diferentes ${v}`); if (op.cada) ok(Math.max(...v) <= op.cada + 1e-4, `passou de ${op.cada}: ${v}`); }
      if (op.quantos) ok(l.length === op.quantos, `pedi ${op.quantos}, vieram ${l.length}`);
    }
  },
  async alinhar() {
    const l = [corpo("a", 0, 0, 0, 1, 1, 1), corpo("b", 2.3, 0.5, 1, 0.4, 2, 0.4), corpo("c", 5, 0, -1, 1, 1, 2, 90)], com = (m) => l.map((o) => ({ ...o, ...m[o.id] }));
    for (const [como, lado] of [["esquerda", "x0"], ["direita", "x1"], ["meio", "cx"], ["frente", "z1"], ["fundo", "z0"], ["centro", "cz"], ["embaixo", "y0"], ["emcima", "y1"], ["altura", "cy"]]) { const v = com(A.alinhar(l, como)).map((o) => A.limites(o)[lado]); ok(v.every((x) => perto(x, v[0])), `${como}: ${v}`); }
    const fixo = A.alinhar(l, "esquerda", l[1]); ok(!fixo.b && perto(fixo.a.x - 0.5, 2.1), "alinhar pela peça escolhida");
    const { mover, vao } = A.distribuir(l, "x"), o = com(mover).map((q) => A.limites(q)).sort((a, b) => a.cx - b.cx); ok(perto(o[1].x0 - o[0].x1, vao) && perto(o[2].x0 - o[1].x1, vao) && perto(o[0].x0, -0.5) && perto(o[2].x1, 6), `distribuir: ${vao}`);
    ok(perto(A.distribuir(l, "x", 0.25).vao, 0.25), "distribuir com o vão pedido");
    const g = A.emGrade(l[0], { nx: 3, nz: 2, vaoX: 0.5, vaoZ: 0.25 }); ok(g.length === 5 && g.some((p) => p.x === 3 && p.z === 1.25), `grade: ${JSON.stringify(g)}`); ok(A.emLinha(l[0], { n: 3, vao: 0.5, volta: true }).every((p, i) => p.x === -1.5 * (i + 1)), "linha para o outro lado");
    const roda = [l[1], ...A.emRoda(l[1], { n: 6, centro: [0, 0] })], R = roda.map((p) => Math.hypot(p.x, p.z)); ok(roda.length === 6 && Math.max(...R) - Math.min(...R) < 2e-4, `roda: ${R}`); ok(A.girarEmVolta(corpo("k", 1, 0, 0, 1, 1, 1), [0, 0], 90).z === -1, "girar 90 em volta do meio");
    const torto = { id: "t", x: 2, y: 0, z: 1, r: 30, caixa: { x0: -0.1, x1: 0.9, y0: 0, y1: 1, z0: -0.2, z1: 0.2 } }; for (const [e, a, b] of [["x", "x0", "x1"], ["z", "z0", "z1"]]) { const q = A.limites(torto), m = A.limites({ ...torto, ...A.espelhar(torto, e, 0.5) }); ok(perto(m[a], 1 - q[b], 2e-4) && perto(m[b], 1 - q[a], 2e-4), `espelho em ${e}`); }
    const v = A.entrePontos([0, 1, 0], [3, 5, 0]); ok(v.comprimento === 5 && v.r === 0 && perto(v.sobe, 53.1301, 1e-3) && v.x === 1.5 && v.y === 3, `viga: ${JSON.stringify(v)}`); const w = A.entrePontos([0, 1, 0], [0, 1, 2]); ok(w.r === 270, `viga para a frente: ${w.r}`);
    ok(A.emCimaDe(l[2], l[1], { centra: true }).y === 2.5, "em cima"); const e = A.encostar(l[0], l[1], "direita", { vao: 0.1, centra: true }); ok(perto(e.x - 0.5, 2.6) && perto(e.z, 1), `encostar: ${JSON.stringify(e)}`);
  },
  async ima() {
    const base = corpo("b", 0, 0, 0, 6, 0.12, 6), outro = corpo("o", -2.94, 0.12, -2.94, 0.12, 3.5, 0.12), p = corpo("p", 2.9, 0.12, -2.9, 0.12, 3.5, 0.12);
    const g = A.ima(p, [base, outro]); ok(perto(p.x + g.dx, 2.94) && perto(p.z + g.dz, -2.94) && g.guias.length === 2, `não grudou no canto: ${JSON.stringify(g)}`); ok(g.guias.find((q) => q.eixo === "z").com === "o" || g.guias.find((q) => q.eixo === "z").com === "b", "a guia não diz com quem");
    const longe = A.ima({ ...p, x: 1.9, z: 1.1 }, [base, outro]); ok(!longe.dx && !longe.dz && !longe.guias.length, "grudou longe de tudo"); ok(perto(A.ima({ ...p, x: 0.05, z: 1 }, [base]).dx, -0.05), "não grudou no meio");
    const teto = corpo("t", 0, 3.62, 0, 6, 0.1, 6), postes = A.nosCantos(p, base).map((q, i) => ({ ...p, ...q, id: "p" + i }));
    ok(A.apoiadosEm(postes.map((q) => q.id), [base, ...postes, teto]).join() === "t", "o teto não acompanha os quatro postes"); ok(!A.apoiadosEm(["p0"], [base, ...postes, teto]).length, "o teto foi atrás de um poste só"); ok(A.apoiadosEm(["b"], [base, ...postes, teto]).length === 5, "a base não leva o que está nela");
    ok(A.apoio({ ...p, x: 0, z: 0 }, [base]) === 0.12 && A.apoio({ ...p, x: 9 }, [base]) === 0, "o apoio"); ok(A.baseDe(p, [base, ...postes, teto]).id === "b", "a base de um poste é a base, não o teto");
  },
  async documento() {
    const P = await traz("oficina-pecas.js"), med = (o) => { const d = o.peca.d; return { ...o, w: d.largura || d.comprimento || d.diametro, d: d.profundidade || d.diametro, h: d.altura || d.diametro }; }, doc = { tema: "selva", arranjos: {}, objetos: [] };
    const base = P.novaPeca("base"), poste = P.novaPeca("poste", { x: 1, z: 1, y: 0.12 }); doc.objetos.push(base, poste); const novas = P.arrumar(doc, poste, base, { tipo: "cantos", modo: "dentro", recuo: 0 }, med); ok(novas.length === 3 && doc.objetos.length === 5, `ficaram ${doc.objetos.length} coisas`);
    const quatro = () => doc.objetos.filter((o) => o.arr), certo = (b = base) => quatro().every((o) => { const f = A.folgas(med(o), med(b)); return Math.min(f.esq, f.dir) === 0 && Math.min(f.fundo, f.frente) === 0 && f.altura === 0; });
    ok(certo(), "os quatro não encostaram"); ok(new Set(quatro().map((o) => o.liga)).size === 1, "não ficaram ligados");
    base.peca.d.largura = 8; ok(!certo() && P.refazerArranjos(doc, [base.id], med).length === 4 && certo(), "a base cresceu e os postes não foram atrás");
    poste.peca.d.diametro = 0.3; for (const o of P.ligadas(doc, poste)) P.mesmaForma(poste, o); P.refazerArranjos(doc, [poste.id], med); ok(certo() && quatro().every((o) => o.peca.d.diametro === 0.3), "engrossou um e os outros não");
    const um = quatro()[2], lugar = um.lugar, troca = P.trocarNoLugar(doc, um, P.novaPeca("degrau")); ok(troca.lugar === lugar && !troca.liga && quatro().length === 4 && quatro().filter((o) => o.liga).length === 3, "trocar um canto mexeu nos outros"); P.refazerArranjos(doc, [troca.id], med); ok(certo(), "o trocado não encostou no canto dele");
    P.arrumar(doc, poste, base, { tipo: "volta", quantos: 8 }, med); ok(quatro().filter((o) => o.peca.tipo === "of_cilindro").length === 8, `refazer dobrou as cópias: ${quatro().length}`);
    const volta = P.abrir(JSON.parse(JSON.stringify(P.guardar(doc)))); ok(volta.objetos.length === doc.objetos.length && JSON.stringify(volta.arranjos) === JSON.stringify(doc.arranjos), "guardar e abrir mudou o documento");
    doc.objetos = doc.objetos.filter((o) => o !== base); P.enxugar(doc); ok(!Object.keys(doc.arranjos).length && doc.objetos.every((o) => !o.arr), "a arrumação ficou sem base");
    const antiga = [{ tipo: "coluna", p: [1, 0, 2], r: -90, d: { altura: 3, diametro: 0.2 }, cor: "#112233" }, { tipo: "modulo", ref: 7, p: [0, 1, 0], s: 2 }, { tipo: "plataforma", p: [0, 0, 0], cor: "#445566", cor2: "#778899" }], a = P.abrir(antiga);
    ok(a.objetos.length === 3 && a.objetos[0].r === 270 && a.objetos[0].peca.d.altura === 3 && a.objetos[1].tipo === "arquivo" && a.objetos[1].ref === 7 && a.objetos[1].s === 2 && a.objetos[2].peca.cor2 === "#778899" && a.objetos[2].peca.d.largura > 0, "a montagem de antes não abriu inteira");
    const cor = { objetos: [P.novaPeca("base"), P.novaPeca("poste"), P.novaPeca("poste"), { id: "m", tipo: "maquina", cores: { cor: "#2563EB", led: "#00ff00" } }, { id: "t", tipo: "area", area: "mundo" }] }, usa = () => P.coresDoObjeto(cor).map((c) => `${c.cor}:${c.pecas}`).join(); ok(usa() === "#2563eb:3,#f97316:1,#00ff00:1", `as cores do objeto: ${usa()}`);
    ok(P.trocarCor(cor, "#2563EB", "#FF0055").length === 3 && usa().startsWith("#ff0055:3") && cor.objetos[0].peca.cor === "#f97316", "trocar a cor em todas"); ok(!P.trocarCor(cor, "#123123", "#000000").length && !P.trocarCor(cor, "#ff0055", "azul").length && usa().startsWith("#ff0055:3"), "trocou por uma cor que não é cor");
    ok(Object.entries(P.PECAS).every(([k, v]) => v.nome && P.GRUPOS_DE_PECAS[v.grupo] && P.medidasDaPeca(P.novaPeca(k)).length), "peça sem nome, grupo ou medida");
  },
  async espaco() {
    const P = await traz("oficina-pecas.js"), M = await traz("motor.js"), doc = { arranjos: {}, objetos: [P.novaPeca("base"), P.novaPeca("poste", { x: 2.94, y: 0.12, z: 2.94, liga: "k", arr: "z", lugar: "nd" }), { ...P.novaPeca("teto"), oculto: true }, { id: "m1", tipo: "maquina", modelo: "simples-garra", nome: "Minha máquina", cores: { cor: "#112233", led: "#ffee00" }, faces: { letreiro: { imagem: 5 } }, x: 1, y: 0, z: 1, r: 90, w: 0.9, d: 1.2, h: 2 }] };
    doc.objetos[1].w = doc.objetos[1].d = 0.12; const e = P.paraEspaco(doc); ok(e.objetos.length === 3 && e.objetos.every((o) => !o.liga && !o.arr) && e.objetos[2].peca.tipo === "mq_simples-garra" && !e.trocados.length, "o que vai para o espaço"); ok(P.paraEspaco({ objetos: [{ id: "a1", tipo: "arquivo", de: "modulo", ref: 3, nome: "Torre", x: 0, y: 0, z: 0, r: 0, w: 1, d: 1, h: 1 }] }).trocados.join() === "Torre", "o .glb sem produto vai como bloco, e avisa"); ok(P.paraEspaco(doc, { ref: () => 9 }).objetos[2].tipo === "item", "a máquina com produto vira a do cadastro");
    const c = P.conjunto(e.objetos, "Palco"), posto = M.desempacotar({ ...c, id: 1 }, { x: 4.2, z: -1.3, r: 90 }), la = P.doEspaco(posto); ok(perto(la.ancora.x, 4.2, 2e-3) && perto(la.ancora.z, -1.3, 2e-3), `a âncora: ${JSON.stringify(la.ancora)}`); ok(la.objetos.every((o) => !o.grupo) && la.objetos.length === 3, "veio com grupo"); const mv = la.objetos[2]; ok(mv.tipo === "maquina" && mv.modelo === "simples-garra" && mv.cores.cor === "#112233" && mv.cores.led === "#ffee00" && mv.w === 0.9 && mv.faces.letreiro.imagem === 5, "a máquina voltou máquina, com as cores");
    const v = P.deVolta(la.objetos, la.ancora, posto[0].grupo, "Palco"); ok(v.every((o, i) => perto(o.x, posto[i].x, 3e-3) && perto(o.z, posto[i].z, 3e-3) && perto(o.r % 360, posto[i].r % 360) && o.grupo === posto[0].grupo), "não voltou para onde estava");
    const N = await traz("maquina-nossa.js"), nu = N.paraNumeros({ cores: { cor: "#123456", porta: "#ff8800" }, faces: { frente: { imagem: 123456 }, esq: { cor: "#00aaff" } }, liso: true }), vo = N.deNumeros(JSON.parse(JSON.stringify(nu, (k, v) => (typeof v === "number" ? Math.round(Math.min(400, v) * 1e4) / 1e4 : v)))), junto = (a, b) => [1, 3, 5].every((i) => Math.abs(parseInt(a.slice(i, i + 2), 16) - parseInt(b.slice(i, i + 2), 16)) <= 2); ok(vo.faces.frente.imagem === 123456 && junto(vo.faces.esq.cor, "#00aaff") && junto(vo.cores.porta, "#ff8800") && vo.liso && !("cor" in vo.cores), `a máquina em números: ${JSON.stringify(vo)}`);
    const torto = M.desempacotar({ ...c, id: 1 }, { x: 0, z: 0, r: 30 }), t = P.doEspaco(torto); ok(perto(t.ancora.r, 30) && t.objetos.every((o) => perto(o.r % 90, 0)), `virado 30 graus: ${t.ancora.r}`);
    const area = M.novoMundo(6, 4, 3.5, 5), pecas = P.emPecas(area, { pe_direito: 3.5 }, "selva", "Mundo"); ok(pecas.length > 20 && new Set(pecas.map((p) => p.grupo)).size === 1 && pecas.every((p) => p.peca.tipo && p.peca.cor), "abrir o brinquedo em peças");
    const copia = (v) => JSON.parse(JSON.stringify(v));
    // a volta do espaço religa as quatro iguais e a arrumação do objeto do acervo; a que mudou lá fica solta
    const dono = P.abrir([]); const b0 = { ...P.novaPeca("base"), id: "b0" }, p0 = { ...P.novaPeca("poste"), id: "p0", liga: "L" }; b0.h = 0.12; dono.objetos.push(b0, ...A.nosCantos({ ...p0, w: 0.12, d: 0.12, h: 3.5 }, { ...b0, w: 6, d: 6, h: 0.12 }).map((q, i) => ({ ...copia(p0), id: "p" + i, x: q.x, y: q.y, z: q.z, arr: "a", lugar: q.lugar }))); dono.arranjos = { a: { tipo: "cantos", modo: "dentro", base: "b0" } };
    const guardada = [{ tipo: "ficha", v: 2, arranjos: dono.arranjos }, ...dono.objetos], volta = { arranjos: {}, objetos: dono.objetos.map((o, i) => { const n = copia(o); n.id = "v" + i; delete n.liga; delete n.arr; delete n.lugar; return n; }) };
    const outra = copia(volta), pouca = { arranjos: {}, objetos: copia(volta.objetos.slice(1)) }; ok(P.religar(volta, guardada) && volta.objetos.slice(1).every((o) => o.liga === "L" && o.arr === "a") && volta.arranjos.a.base === "v0", "não religou os postes na volta do espaço");
    outra.objetos[2].peca.cor = "#000000"; ok(P.religar(outra, guardada) && !outra.objetos.some((o) => o.liga), "religou peças que já não são iguais"); ok(!P.religar(pouca, guardada) && !Object.keys(pouca.arranjos).length, "religou com peça faltando");
  },
  async queda() {
    // o mínimo do navegador: telas que lembram se têm tinta (a queda apaga) e imagens que chegam ou falham quando o teste manda; o relógio anda 50 vezes mais rápido
    const espera0 = globalThis.setTimeout, dormir = (ms) => new Promise((r) => espera0(r, ms)); globalThis.setTimeout = (f, ms = 0, ...a) => espera0(f, ms / 50, ...a); const telas = [], pedidas = [], nada = () => new Proxy(function () {}, { get: (q, k) => (k === Symbol.toPrimitive ? () => 0 : k === "width" ? 40 : nada()), apply: () => nada(), set: () => true });
    const canvas = () => { const c = { width: 300, height: 150, style: {}, tinta: false, toDataURL: () => "" }; let g = null; c.getContext = () => (g = g || new Proxy({}, { get: (q, k) => (["fillRect", "fillText", "drawImage", "fill"].includes(k) ? () => { c.tinta = true; } : k in q ? q[k] : nada()), set: (q, k, v) => { q[k] = v; return true; } })); telas.push(c); return c; };
    const imagem = () => { const l = {}, i = { width: 0, height: 0, addEventListener: (n, f) => { l[n] = f; }, removeEventListener() {}, chega() { i.width = 900; i.height = 1200; l.load.call(i); }, falha() { l.error.call(i, new Error("sem internet")); } }; Object.defineProperty(i, "src", { set(v) { i.url = v; pedidas.push(i); }, get: () => i.url }); return i; };
    globalThis.window = globalThis; globalThis.matchMedia = () => ({ matches: false, addEventListener() {} }); globalThis.Path2D = globalThis.DOMMatrix = function () { return nada(); }; globalThis.document = { documentElement: { style: {}, dataset: {} }, fonts: { check: () => true, load: async () => [1] }, body: { append() {} }, addEventListener() {}, querySelector: () => null, createElement: (n) => (n === "canvas" ? canvas() : { style: {} }), createElementNS: imagem };
    const T = await import(new URL("../../core/static/vendor/three/three.module.min.js", import.meta.url)), utilidades = await import(new URL("../../core/static/vendor/three/BufferGeometryUtils.js", import.meta.url)), N = await traz("maquina-nossa.js"), C = await traz("oficina-cena.js"), H = { desenha: null };
    const faces = { frente: { imagem: 7 }, lado: { texto: "Festa", cor: "#ffffff", fundo: "#112233" }, tela: { cor: "#00aa55" } }, maquina = { id: "m1", tipo: "maquina", modelo: "simples-fliperama", x: 0, y: 0, z: 0, r: 0, w: 0.8, d: 0.9, h: 1.8 };
    const cena = C.criarCenaDaOficina(T, { T, utilidades, maquinas: () => () => new T.Group(), cores3d: null, receitas: new Map(), aoMudar() {}, imagens: (id) => `/arte/${id}`, carregarGlb: async () => ({ scene: new T.Group() }) }, () => H.desenha()), h = (await traz("../montar3d-pecas.js")).desenhosBase(T, utilidades).ferramentas;
    H.desenha = () => N.vestida(T, h, { modelo: "simples-fliperama", w: 0.8, d: 0.9, h: 1.8, faces: (f) => (faces[f] ? (faces[f].imagem ? { textura: N.arteDe(T, "/arte/7") } : faces[f]) : null) });
    const pinturasDe = (r) => { const s = new Set(); r.traverse((m) => { for (const t of [m.material].flat()) if (t && t.name === "arte de vocês") s.add(t); }); return [...s]; }, mapas = (r) => pinturasDe(r).map((m) => m.map).filter(Boolean), grupos = new Map(), palco = { ouvir: {} }, tirar = (id) => grupos.delete(id), desenhar = () => grupos.set("m1", cena.desenharObjeto(maquina, {}, {})); desenhar();
    const antes = grupos.get("m1"), velhas = new Set(mapas(antes)), materiais = new Set(pinturasDe(antes)); ok(velhas.size === 2 && materiais.size === 3, `o teste não prova nada: ${velhas.size} pinturas, ${materiais.size} faces`); const arte = [...velhas].find((t) => t.isCanvasTexture !== true); ok(arte.image.tinta, "a face com a arte a caminho nasceu preta");
    // a internet pisca duas vezes: a arte é pedida de novo e entra
    for (let i = 0; i < 2; i++) { ok(pedidas.length === 1, `tentativa ${i + 1}: ${pedidas.length} pedidos da arte`); for (const q of pedidas.splice(0)) q.falha(); await dormir(60); } ok(pedidas.length === 1, "a arte que falhou não foi pedida de novo"); for (const q of pedidas.splice(0)) q.chega(); await dormir(5); ok(arte.image.width === 900 && !arte.userData.falhou, "a arte chegou e a face não mudou");
    // a queda com as pinturas inteiras não desenha nada de novo; com elas apagadas, tudo nasce outra vez
    C.ouvirQueda(palco, { grupos, tirar, cena, desenhar }); palco.ouvir.voltou({ apagadas: false }); ok(grupos.get("m1") === antes, "desenhou de novo sem precisar"); for (const c of telas) c.tinta = false; const adesivos = cena.adesivos; palco.ouvir.voltou({ apagadas: true });
    const depois = grupos.get("m1"); ok(depois !== antes && mapas(depois).length === 2, "a máquina não foi desenhada de novo"); ok(mapas(depois).every((t) => !velhas.has(t)), "depois da queda, a face usou pintura apagada"); ok(pinturasDe(depois).every((m) => !materiais.has(m)), "depois da queda, a face usou a cor de antes"); ok(mapas(depois).every((t) => t.image.tinta || t.image.width === 900), "ficou placa em branco"); ok(pedidas.length === 1 && cena.adesivos !== adesivos, "a arte não foi buscada de novo");
    // a arte que não vem de jeito nenhum: a face fica na cor da chapa, e o próximo desenho pede outra vez
    for (let i = 0; i < 4; i++) { for (const q of pedidas.splice(0)) q.falha(); await dormir(110); } const sem = pinturasDe(depois).find((m) => !m.map && m.color.getHexString() !== "00aa55"); ok(sem, "a face sem arte não ficou na cor da chapa"); desenhar(); ok(pedidas.length === 1, "o desenho seguinte não pediu a arte de novo");
    const tela = readFileSync(new URL("oficina.js", D), "utf-8"); ok(/ouvirQueda\(palco, \{ grupos/.test(tela) && !/criarCena\(/.test(tela), "o montador não trata a queda do 3D"); globalThis.setTimeout = espera0;
  },
};
const parte = process.argv[2]; if (!PARTES[parte]) { console.log("partes:", Object.keys(PARTES).join(" ")); process.exit(2); }
await PARTES[parte](); console.log(`${parte}: ${feitas} contas, ${mal} erradas`); process.exit(mal ? 1 : 0);
