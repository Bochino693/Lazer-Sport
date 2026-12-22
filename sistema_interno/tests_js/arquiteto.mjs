// O Arquiteto 3D em Node, sem tela (LEIA-ME-V10, seção 192). uso: node arquiteto.mjs <parte> <catalogo.json>
//   ideias      as três ideias em várias salas: nada em cima de nada, nada fora, três jeitos diferentes, a mesma pergunta dá a mesma resposta
//   tetobaixo   debaixo de mezanino (2,40 m) também sai brinquedo de verdade, sem torre, e nada passa do teto
//   completo    sala pedida "completa" sai com brinquedo E eletrônicos em toda linha, do teto de 2,45 m para cima
//   fotos       a câmera de cada foto fica num lugar livre da sala, nunca dentro de uma máquina
//   mexer       empurrar, girar e jogar longe: a sala continua certa; o que foi liberado para ficar em cima fica onde foi posto
//   ligacoes    no mundo de bolinhas: o que fica no alto tem por onde subir e descer, e as bocas de uma ligação se encostam
//   elementos   cada elemento solto na medida dele, e todo brinquedo desmonta e monta igual
//   nomes       toda peça do mundo tem nome próprio, o que faz, como se brinca, o mecanismo e desenho nas pranchas
//   tubo        o tubo padrão da fábrica, o primeiro que passa onde ele não basta, e o corte até a face da coluna
//   vida        as bolinhas que caem saem de cima, caem dentro da área e voltam; o relógio parado não mexe em nada
//   adesivos    adesivo nunca sai da parede nem cai em cima de outro, a não ser o que foi liberado
import { readFileSync } from "node:fs";
const D = new URL("../static/interno/arquiteto/", import.meta.url), traz = (f) => import(new URL(f, D));
const [parte, arquivo] = process.argv.slice(2), cat = arquivo ? JSON.parse(readFileSync(arquivo, "utf8")) : null, copia = (v) => JSON.parse(JSON.stringify(v));
let mal = 0, feitas = 0; const ok = (c, t) => { feitas++; if (c) return; mal++; if (mal <= 20) console.log("FALHOU", t); };
const M = await traz("motor.js"), sorte = (a) => () => ((a = (a * 16807) % 2147483647) / 2147483647);
const duros = (doc) => M.conferir(doc, cat).problemas.filter((p) => p.nivel === "erro" && ["batida", "fora", "pilar", "porta"].includes(p.codigo)), frases = (l) => l.map((p) => p.texto).join(" / ");
const emCima = (doc, vale = () => true) => { const q = M.corpos(doc.objetos.filter((o) => o.tipo !== "peca"), cat, doc.espaco.pe_direito), l = []; for (let i = 0; i < q.length; i++) for (let j = i + 1; j < q.length; j++) if (M.batem(q[i], q[j], true) === "batida" && vale(q[i].o, q[j].o)) l.push(M.nomeDe(q[i].o, cat) + " em cima de " + M.nomeDe(q[j].o, cat)); return l; };

const PARTES = {
  async ideias() {
    const P = await traz("pensar.js");
    for (const [w, d, programa] of [[12, 9, "completo"], [6, 5, "compacto"], [10, 8, "eletronicos"]]) {
      const pedido = { espaco: M.salaRetangular(w, d, 4), programa: { ...M.PROGRAMAS[programa] }, licoes: [], outrosTemas: ["selva", "mar", "neon", "doces"] }, r = P.pensar(copia(pedido), cat), onde = `${w} × ${d} ${programa}`;
      ok(r.ideias.length === 3, `${onde}: vieram ${r.ideias.length} ideias`);
      for (const i of r.ideias) { const doc = { espaco: pedido.espaco, tema: i.tema, objetos: i.objetos }; ok(!duros(doc).length, `${onde}, ${i.nome}: ${frases(duros(doc))}`); ok(!emCima(doc).length, `${onde}, ${i.nome}: ${emCima(doc).join(", ")}`); ok(i.objetos.length > 1, `${onde}, ${i.nome}: ficou vazia`); }
      for (let a = 0; a < 3; a++) for (let b = a + 1; b < 3; b++) if (r.ideias[b]) ok(P.parecidas(r.ideias[a].digital, r.ideias[b].digital) < 0.9, `${onde}: a ideia ${a + 1} e a ${b + 1} são quase a mesma`);
      if (w === 6) ok(JSON.stringify(P.pensar(copia(pedido), cat).ideias.map((i) => i.digital)) === JSON.stringify(r.ideias.map((i) => i.digital)), `${onde}: a mesma pergunta deu outra resposta`);
    }
  },
  async tetobaixo() {
    const P = await traz("pensar.js"), B = await traz("blocos.js"), E = await traz("estruturas.js");
    for (const [w, d, programa] of [[10, 8, "completo"], [6, 5, "compacto"], [9, 7, "mundo"]]) {
      const espaco = M.salaRetangular(w, d, 2.4), r = P.pensar({ espaco, programa: { ...M.PROGRAMAS[programa] }, licoes: [], linhas: ["moderno", "padrao", "tematico"], rodada: 0 }, cat), onde = `${w} × ${d} ${programa}, teto de 2,40 m`;
      ok(r.ideias.length === 3, `${onde}: vieram ${r.ideias.length} ideias`); ok(r.ideias.filter((i) => i.objetos.some((o) => o.tipo === "area")).length >= 2, `${onde}: quase só máquina`);
      for (const i of r.ideias) { ok(!i.problemas.some((p) => p.nivel === "erro"), `${onde}, ${i.nome}: ${frases(i.problemas)}`); for (const o of i.objetos.filter((q) => q.tipo === "area")) { ok(!(o.blocos || []).some((b) => B.BLOCOS[b.t].alta), `${onde}, ${i.nome}: tem torre`); const e = E.pecasDaArea(o, espaco, i.tema); ok(e.altura <= 2.4, `${onde}, ${i.nome}: ${M.nomeDe(o, cat)} tem ${e.altura.toFixed(2)} m`); } }
    }
    const espaco = M.salaRetangular(12, 10, 2.4), teto = (blocos) => M.conferir({ espaco, tema: "mar", objetos: [{ ...M.novaArea("mundo", 7, 6, { nx: 7, nz: 6 }), id: "a", x: 0, z: -1, blocos }] }, cat).problemas.some((p) => p.codigo === "altura"), portal = { t: "portal", x: 3, z: 5, w: 2, d: 1, vira: "frente" };
    ok(!teto([portal, { t: "cupula", x: 0, z: 0, w: 3, d: 3, vira: "frente" }]), "o mundo só de peças baixas foi recusado no teto baixo"); ok(teto([portal, { t: "pistas", x: 0, z: 0, w: 4, d: 4, vira: "frente" }]), "o escorregador alto passou no teto baixo");
  },
  async completo() {
    const P = await traz("pensar.js"), E = await traz("estruturas.js");
    for (const [w, d, pe] of [[11, 8, 2.5], [10, 7, 2.5], [10, 7, 3.2], [10, 8, 3.2], [11, 8, 3.2]]) {
      const espaco = M.salaRetangular(w, d, pe), r = P.pensar({ espaco, programa: { ...M.PROGRAMAS.completo }, licoes: [], rodada: 0 }, cat), onde = `${w} × ${d}, teto de ${pe} m`; ok(r.ideias.length === 3, `${onde}: vieram ${r.ideias.length} ideias`);
      for (const i of r.ideias) { ok(!i.problemas.some((p) => p.nivel === "erro"), `${onde}, ${i.nome}: ${frases(i.problemas)}`); ok(i.objetos.some((o) => o.tipo === "area" && !["baby", "kids", "camakids"].includes(o.area)), `${onde}, ${i.nome}: sem brinquedo grande`); ok(i.objetos.some((o) => o.tipo === "item"), `${onde}, ${i.nome}: sem eletrônico`); }
    }
    // o mundo que o próprio gerador compõe cabe no teto para o qual foi composto, com ou sem vulcão
    for (const pe of [2.3, 2.45, 2.5, 2.6, 2.75, 3]) for (let s = 1; s < 25; s++) { const espaco = M.salaRetangular(13, 12, pe), o = { ...M.novoMundo(5 + (s % 4), 4 + (s % 3), pe, s, { itens: s % 2 ? ["laser", "cupula", "petala", "chafariz"] : [] }), id: "a", x: 0, z: 0 }, e = E.pecasDaArea(o, espaco, "mar"); ok(e.altura <= pe, `mundo ${s} tem ${e.altura.toFixed(2)} m no teto de ${pe} m`); const erros = M.conferir({ espaco, tema: "mar", objetos: [o] }, cat).problemas.filter((p) => p.nivel === "erro"); ok(!erros.length, `mundo ${s} no teto de ${pe} m: ${frases(erros)}`); }
  },
  async fotos() {
    const P = await traz("pensar.js"), V = await traz("passeio.js"), E = await traz("estruturas.js"), dentro = (o, x, z) => { const a = (-(o.r || 0) * Math.PI) / 180, dx = x - o.x, dz = z - o.z; return Math.abs(dx * Math.cos(a) + dz * Math.sin(a)) < o.w / 2 + 0.05 && Math.abs(-dx * Math.sin(a) + dz * Math.cos(a)) < o.d / 2 + 0.05; };
    for (const [w, d, pe] of [[12, 9, 2.7], [7, 6, 3], [16, 12, 4]]) {
      const espaco = M.salaRetangular(w, d, pe); for (const i of P.pensar({ espaco, programa: { ...M.PROGRAMAS.completo }, licoes: [], rodada: 1 }, cat).ideias) {
        const doc = { espaco, tema: i.tema, objetos: i.objetos }; for (const o of doc.objetos) if (o.tipo === "area") o.h = E.pecasDaArea(o, espaco, i.tema).altura; let achou = 0;
        for (const o of doc.objetos) { const v = V.deOndeSeVe(o, doc, cat, o.tipo === "area" ? Math.min(5, Math.max(1.8, o.w * 0.55)) : 1.8); if (!v) continue; achou++; const bate = doc.objetos.find((q) => dentro(q, v.x, v.z)); ok(!bate, `${w} × ${d}, ${i.nome}: a foto de ${M.nomeDe(o, cat)} sai de dentro de ${bate && M.nomeDe(bate, cat)}`); ok(Math.abs(v.x) < w / 2 && Math.abs(v.z) < d / 2, `${w} × ${d}, ${i.nome}: a foto de ${M.nomeDe(o, cat)} sai de fora da sala`); }
        ok(achou >= Math.min(3, doc.objetos.length), `${w} × ${d}, ${i.nome}: só ${achou} fotos`);
      }
    }
  },
  async mexer() {
    const S = await traz("espaco.js"), salas = [M.salaRetangular(8, 7, 4), M.salaRetangular(13, 10, 4), M.salaEmL(14, 12, 5, 5, 4)], rnd = sorte(77); salas[1].obstaculos = [{ id: "p1", tipo: "pilar", x: 1, z: 0, w: 0.5, d: 0.5, r: 0 }];
    for (const [i, espaco] of salas.entries()) {
      let doc = { espaco, tema: "colorido", objetos: M.projetar(espaco, M.PROGRAMAS.completo, cat, { semente: 3 + i, ideias: 1 })[0].objetos }; ok(!duros(doc).length, `sala ${i} já começou com erro: ${frases(duros(doc))}`); if (duros(doc).length) continue;
      const sala = M.prepararSala(espaco);
      for (let k = 0; k < 60; k++) {
        const antes = copia(doc), l = doc.objetos.filter((o) => o.tipo !== "peca"), o = l[Math.floor(rnd() * l.length)], outro = l[Math.floor(rnd() * l.length)]; if (k % 9 === 8) { o.livre = true; antes.objetos.find((q) => q.id === o.id).livre = true; }
        if (k % 4 === 1) o.r = ((o.r || 0) + 90) % 360; else if (k % 4 === 2) { o.x = (rnd() - 0.5) * 30; o.z = (rnd() - 0.5) * 30; } else { o.x = outro.x + rnd() - 0.5; o.z = outro.z + rnd() - 0.5; }
        const posto = copia(o), livre = !!o.livre, corpo = M.corpos([posto], cat, sala.pe)[0], cabe = !corpo || !M.impede(corpo, [], sala); S.acertar(doc, antes, cat); const t = `sala ${i}, mexida ${k}, ${M.nomeDe(posto, cat)}`, agora = doc.objetos.find((q) => q.id === posto.id);
        ok(agora && doc.objetos.length === antes.objetos.length, t + ": sumiu objeto"); if (!agora) break; const e = duros(doc); ok(!e.length, `${t}: ${frases(e)}`); const dois = emCima(doc, (a, b) => !a.livre && !b.livre); ok(!dois.length, `${t}: ${dois.join(", ")}`);
        if (livre && cabe) ok(agora.x === posto.x && agora.z === posto.z, t + ": foi liberado e mesmo assim saiu do lugar");
      }
    }
  },
  async ligacoes() {
    const B = await traz("blocos.js"), W = await traz("mundo.js"), C = await traz("casa.js"), cores = C.TEMAS.galaxia.casa; let circuitos = 0;
    const casos = Object.entries(W.MODELOS_DO_MUNDO).map(([k, m]) => [k, m.w, m.d, m.nx, m.nz, m.blocos]); for (let nx = 6; nx <= 18; nx += 2) for (let nz = 6; nz <= 12; nz += 2) for (let s = 1; s <= 3; s++) casos.push([`${nx} × ${nz} nº ${s}`, nx, nz, nx, nz, B.comporArea("mundo", nx, nz, 3.95, {}, s)]);
    for (const [nome, w, d, nx, nz, blocos] of casos) {
      ok(B.limparBlocos(copia(blocos), nx, nz).length === blocos.length, `${nome}: bloco em cima de bloco`); const e = B.montarOMundo(w, d, 3.95, 1, { blocos, nx, nz, cores }); ok(e.pecas.length > 0 && !e.avisos.length, `${nome}: ${e.avisos.join(", ")}`);
      ok(!e.pecas.some((p) => [...p.p, p.r].some((v) => !Number.isFinite(v))), `${nome}: medida sem número`); const lig = W.ligacoesDoMundo(blocos), c = W.circuitosDoMundo(blocos, lig); circuitos += c.length; for (const q of c) ok(q.inteiro, `${nome}: circuito no alto sem subida ou sem descida`);
      for (const q of lig) ok(blocos[q.de] && blocos[q.para] && q.de !== q.para, `${nome}: ligação que não leva a lugar nenhum`);
    }
    ok(circuitos > casos.length / 3, `só ${circuitos} circuitos em ${casos.length} montagens`); console.log(casos.length, "montagens,", circuitos, "circuitos");
  },
  async elementos() {
    const L = await traz("elementos.js"), B = await traz("blocos.js"), E = await traz("estruturas.js"), sala = M.salaRetangular(16, 12, 4); let voltas = 0;
    for (const [area, l] of Object.entries(L.ELEMENTOS)) for (const t of l) { const o = L.novoElemento(t, { pe: 4 }), e = E.pecasDaArea(o, sala, "colorido"); ok(o.area === area && e.pecas.length > 0 && !e.avisos.length, `${t}: ${e.pecas.length} peças, ${e.avisos.join(", ")}`); ok(e.altura <= 4, `${t}: ${e.altura} m não cabe no pé-direito`); }
    const chave = (o) => JSON.stringify(o.blocos.map((b) => [b.t, b.x, b.z, b.w, b.d]).sort()); for (const area of ["blocos", "parque"]) for (const [k, m] of Object.entries(B.modelosDa(area))) for (let i = 0; i < m.blocos.length; i += 2) { const o = { ...M.novaArea(area, m.w, m.d), ...copia(m), tipo: "area", area, x: 3, z: -1, r: 90 }, antes = chave(o), solto = L.soltarBloco(o, o.blocos[i]); if (!o.blocos.length) continue; const j = L.juntar([o, solto]); voltas++; ok(j.objeto && chave(j.objeto) === antes, `${k}: ${L.nomeDoBloco(solto.blocos[0])} não voltou igual ${j.motivo || ""}`); }
    console.log(voltas, "peças tiradas e devolvidas");
  },
  async nomes() {
    { const { MUNDO } = await traz("materiais.js"), folha = readFileSync(new URL("axono-mundo.js", D), "utf8"); for (const t of Object.keys(MUNDO)) ok(folha.includes(`case "${t}"`), `${t}: sem desenho próprio nas pranchas`); }
    const W = await traz("mundo.js"), vistos = new Map(); for (const [t, b] of Object.entries(W.BLOCOS_DO_MUNDO)) for (const feitio of ["", ...(b.feitios || [])]) { const v = W.vidaDe({ t, feitio }), nome = `${b.nome}${feitio ? ", " + feitio : ""}`; ok(v && v.nome && v.nome !== t, `${nome}: sem nome próprio`); if (v) for (const q of ["faz", "como", "mecanismo"]) ok(String(v[q] || "").length > 8, `${nome}: falta "${q}"`); if (v && vistos.has(v.nome)) ok(vistos.get(v.nome) === t, `${v.nome}: dois brinquedos diferentes com o mesmo nome`); if (v) vistos.set(v.nome, t); } console.log(vistos.size, "nomes");
  },
  async tubo() {
    const X = await traz("execucao.js"), B = await traz("blocos.js"), { TEMAS } = await traz("casa.js"), { estruturasDo } = await traz("estruturas.js"), cores = TEMAS.galaxia.casa, monta = { blocos: B.montarBlocos, mundo: B.montarOMundo, parque: B.montarOParque }; let trocadas = 0, padrao = 0;
    const est = (fam, w, d, H, s) => monta[fam](w, d, H, s, { cores, blocos: B.comporArea(fam, w, d, H, {}, s), nx: w, nz: d }), recuos = (m) => new Set(m.barras.filter((b) => b.papel === "travessa").map((b) => Math.round((b.eixo - b.corte) * 1000)));
    const todas = [...Object.entries(B.modelosDa("blocos")).map(([k, m]) => ["blocos " + k, monta.blocos(m.w, m.d, 3.98, 1, { ...m, cores })]), ...[[6, 5], [8, 6], [12, 9], [18, 12]].flatMap(([w, d]) => [2.6, 3.6, 5].flatMap((H) => ["blocos", "mundo", "parque"].map((f) => [`${f} ${w} × ${d} × ${H}`, est(f, w, d, H, 1)])))];
    for (const [nome, e] of todas) {
      const m = X.modeloDaEstrutura(e), c = m.criterios, q = recuos(m); ok(!m.calculo.reprovadas, `${nome}: ${m.calculo.reprovadas} barras acima do limite com ${X.nomeDoTubo(c)}`);
      if (c.ret) { ok([...q].every((v) => [60, 70, 80].includes(v)), `${nome}: corte fora da face da coluna (${[...q]})`); continue; }
      ok([...q].every((v) => v === 2 * Math.round(c.diametro / 2)), `${nome}: corte fora da face do tubo de ${c.diametro} (${[...q]})`);
      if (m.tuboTrocado) { trocadas++; ok(m.tuboTrocado.padrao === "Ø 48,3 × 3,00 mm" && m.tuboTrocado.reforcar > 0 && X.nomeDoTubo(c) !== m.tuboTrocado.padrao, `${nome}: trocou o tubo sem dizer por quê`); } else { padrao++; ok(X.nomeDoTubo(c) === "Ø 48,3 × 3,00 mm", `${nome}: saiu com ${X.nomeDoTubo(c)} e não com o padrão`); }
      ok(m.materiais.some((l) => l.nome === `Tubo ${X.nomeDoTubo(c)}`), `${nome}: a lista de compra não leva o tubo da conta`);
    }
    ok(padrao > trocadas && trocadas > 0, `padrão em ${padrao} e trocado em ${trocadas}`);
    // quem escolheu o tubo foi a fábrica: a conta avisa e não troca; o recuo digitado também vale
    const o = { ...M.novaArea("blocos", 6, 5, { nx: 6, nz: 5 }), id: "a", x: 0, z: 0 }, doc = { espaco: M.salaRetangular(10, 9, 4), tema: "galaxia", objetos: [o] }, fino = estruturasDo({ ...doc, criterios: { diametro: 48.3, parede: 2.65, desconto: 20 } }, cat)[0].modelo;
    ok(X.nomeDoTubo(fino.criterios) === "Ø 48,3 × 2,65 mm" && fino.calculo.reprovadas > 0 && fino.calculo.sugestao && !fino.tuboTrocado, "o tubo escolhido pela fábrica foi trocado sem ela pedir"); ok([...recuos(fino)].join() === "40", "o recuo digitado não valeu");
    ok(!estruturasDo(doc, cat)[0].modelo.calculo.reprovadas, "o mesmo brinquedo com o tubo padrão ficou acima do limite");
  },
  async vida() {
    const V = await traz("vida.js"), T = await import(new URL("../../core/static/vendor/three/three.module.min.js", import.meta.url)).catch(() => import(new URL("../../core/static/vendor/three/three.module.js", import.meta.url))), p = [0, 0, 0, 0];
    for (const v of [{ modo: "cortina", raio: 1, de: 1.2, ate: 0.5, seg: 2, rpm: 4 }, { modo: "fonte", raio: 0.9, de: 0.4, alto: 1.8, ate: 0.5, seg: 3 }, { modo: "espiral", raio: 0.4, de: 2, ate: 0.5, seg: 4 }]) for (let i = 0; i < 60; i++) for (let t = 0; t < 12; t += 0.37) { V.ondeCai(v, i, t, p); ok(p.every(Number.isFinite) && Math.hypot(p[0], p[2]) <= v.raio + 0.12 && p[1] >= Math.min(v.de, v.ate) - 0.01 && p[1] <= Math.max(v.de, v.alto || 0) + 0.01 && p[3] >= 0 && p[3] <= 1, `${v.modo}: a bolinha ${i} saiu da área em ${t.toFixed(1)} s`); }
    const mundo = new T.Group(), peca = new T.Group(), disco = new T.Group(), chuva = new T.Group(); disco.userData.vida = { t: "gira", eixo: "y", rpm: 6 }; disco.add(new T.Mesh(new T.BoxGeometry(), new T.MeshStandardMaterial())); chuva.userData.vida = { t: "chuva", modo: "cortina", raio: 1, de: 1.2, ate: 0.5, n: 30, cores: ["#ff0000", "#00ff00"] }; peca.add(disco, chuva); mundo.add(peca);
    ok(V.plantar(T, peca) === 2, "plantou os dois"); ok(chuva.children.reduce((n, m) => n + (m.count || 0), 0) === 30, "trinta bolinhas"); const vida = V.criarVida(T, mundo), giro = () => disco.quaternion.y; ok(vida.tem(), "tem o que se mexer"); const g0 = giro(); ok(vida.passo(0.2, 0.2) && giro() !== g0, "o disco girou"); vida.ligar(false); const g1 = giro(); ok(!vida.passo(0.2, 0.2) && giro() === g1, "desligado, nada se mexe"); vida.ligar(true); ok(vida.passo(0.2, 0.2) && giro() !== g1, "ligado de novo, volta a girar"); vida.ir(V.INSTANTE); ok(Math.abs(giro() - g0) < 1e-6, "o instante das fotos é sempre a mesma pose");
    for (let i = 0; i < 12; i++) vida.custou(1.5); ok(vida.cansou && !vida.passo(1, 1), "quando cada quadro leva mais de um segundo, descansa"); vida.ligar(true); ok(!vida.cansou, "ligar de novo acorda");
  },
  async adesivos() {
    const A = await traz("adesivos-lugar.js"), T = await traz("casa.js"), rnd = sorte(9); let postos = 0;
    for (const [i, tema] of Object.keys(T.TEMAS).entries()) {
      const espaco = M.salaRetangular(10, 8, 4), doc = { espaco, tema, objetos: M.projetar(espaco, M.PROGRAMAS.completo, cat, { semente: 5 + (i % 3), ideias: 1 })[0].objetos, ambiente: { paredes: [], piso: {} } }; A.porAdesivos(doc, { tema, quantos: 6, sorte: i + 1, catalogo: cat, piso: true }); const l = A.todosOs(doc); postos += l.length;
      for (const { alvo, a, lista } of l) { const sup = A.superficieDe(doc, alvo, cat), b = A.batidas(a, sup); ok(!b.length, `${tema}: adesivo ${a.arte} fora do lugar ou em cima de outro`); void lista; }
      const a = l[0]; if (a) { const sup = A.superficieDe(doc, a.alvo, cat); a.a.x = (rnd() - 0.5) * 40; A.prender(a.a, sup); A.revisarAdesivos(doc, cat); for (const q of A.todosOs(doc)) ok(!A.batidas(q.a, A.superficieDe(doc, q.alvo, cat)).length, `${tema}: depois de empurrar, ${q.a.arte} ficou em cima de outro`); }
    }
    ok(postos > 20, `só ${postos} adesivos postos`); console.log(postos, "adesivos");
  },
};
if (!PARTES[parte]) { console.log("partes:", Object.keys(PARTES).join(", ")); process.exit(2); }
const t0 = Date.now(); await PARTES[parte](); console.log(`${parte}: ${feitas} conferências, ${mal} falhas, ${Date.now() - t0} ms`); process.exit(mal ? 1 : 0);
