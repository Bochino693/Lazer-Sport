// O Arquiteto 3D em Node, sem tela (LEIA-ME-V10, seção 192). uso: node arquiteto.mjs <parte> <catalogo.json>
//   ideias      as três ideias em várias salas: nada em cima de nada, nada fora, três jeitos diferentes, a mesma pergunta dá a mesma resposta
//   tetobaixo   debaixo de mezanino (2,40 m) também sai brinquedo de verdade, sem torre, e nada passa do teto
//   completo    sala pedida "completa" sai com brinquedo E eletrônicos em toda linha, do teto de 2,45 m para cima
//   fotos       a câmera de cada foto fica num lugar livre da sala, nunca dentro de uma máquina
//   mexer       empurrar, girar e jogar longe: a sala continua certa; o que foi liberado para ficar em cima fica onde foi posto
//   entradas    a entrada lida do desenho; nada na frente dela, nem parede, em todo caminho que põe coisa na sala; o guarda-sapatos ao lado
//   ligacoes    no mundo de bolinhas: o que fica no alto tem por onde subir e descer, e as bocas de uma ligação se encostam
//   elementos   cada elemento solto na medida dele, e todo brinquedo desmonta e monta igual
//   nomes       toda peça do mundo tem nome próprio, o que faz, como se brinca, o mecanismo e desenho nas pranchas
//   tubo        o tubo padrão da fábrica, o primeiro que passa onde ele não basta, e o corte até a face da coluna
//   nichos      a categoria pedida vale nas três linhas, o que foi pedido está na planta, e a sala que não comporta diz por quê
//   parque      o parque de trampolins em muitas medidas: tudo que foi pedido, nada passando do teto, toda atração com acesso
//   pedido      a mensagem do cliente vira escolha do gerador: medida, altura, o que quer, o que não quer; o que não quer não aparece em planta nenhuma
//   esboco      a planta em quadrados: as casas viram brinquedo no lugar certo, a foto é lida pela grade e pelas cores, as três ideias seguem o desenho
//   desenhista  a planta da inteligência artificial é conferida, volta para conserto com o motivo escrito e só entra se passar
//   vida        as bolinhas que caem saem de cima, caem dentro da área e voltam; o relógio parado não mexe em nada
//   adesivos    adesivo nunca sai da parede nem cai em cima de outro, a não ser o que foi liberado
//   deck        as folhas das opções guardadas para o cliente: capa, uma por opção e a comparação; nada fora da folha, nenhum texto em cima de outro
import { readFileSync } from "node:fs";
const D = new URL("../static/interno/arquiteto/", import.meta.url), traz = (f) => import(new URL(f, D));
const [parte, arquivo] = process.argv.slice(2), cat = arquivo ? JSON.parse(readFileSync(arquivo, "utf8")) : null, copia = (v) => JSON.parse(JSON.stringify(v));
let mal = 0, feitas = 0; const ok = (c, t) => { feitas++; if (c) return; mal++; if (mal <= 20) console.log("FALHOU", t); };
const M = await traz("motor.js"), sorte = (a) => () => ((a = (a * 16807) % 2147483647) / 2147483647);
const duros = (doc) => M.conferir(doc, cat).problemas.filter((p) => p.nivel === "erro" && (["batida", "fora", "pilar", "porta"].includes(p.codigo) || (p.codigo === "acesso" && !/a pé/.test(p.texto)))), frases = (l) => l.map((p) => p.texto).join(" / ");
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
  async entradas() {
    const A = await traz("acessos.js"), S = await traz("espaco.js"), E = await traz("estruturas.js"), L = await traz("elementos.js"), P = await traz("pensar.js"), RAD = Math.PI / 180;
    // a régua daqui não usa a do programa: vai de ponto em ponto na frente da entrada e vê se cai dentro de alguma coisa ou fora da sala
    const dentro = (o, x, z, f = 0.02) => { const c = Math.cos((o.r || 0) * RAD), s = Math.sin((o.r || 0) * RAD), dx = x - o.x, dz = z - o.z; return Math.abs(dx * c - dz * s) < o.w / 2 - f && Math.abs(dx * s + dz * c) < o.d / 2 - f; };
    const tapam = (doc) => { const l = [], pe = doc.espaco.pe_direito; for (const o of doc.objetos) if (o.tipo === "area" && !o.livre) for (const a of A.acessosDe(o, cat, pe)) { const s = Math.sin(a.dir * RAD), c = Math.cos(a.dir * RAD); let quem = ""; for (let i = 0; i < 5 && !quem; i++) for (let k = 0; k < 5 && !quem; k++) { const u = ((i - 2) / 4) * a.largura * 0.9, v = 0.08 + (k / 4) * (a.fundo - 0.16), x = a.x + u * c + v * s, z = a.z - u * s + v * c; if (!M.dentroDoContorno(x, z, doc.espaco.contorno)) { const porta = M.prepararSala(doc.espaco).portas.some((p) => Math.hypot(p.meio[0] - x, p.meio[1] - z) < 2); if (!porta) quem = "a parede"; } else for (const q of doc.objetos) if (q !== o && q.tipo !== "peca" && !q.livre && !(q.blocos || []).length && dentro(q, x, z)) { quem = M.nomeDe(q, cat); break; } } if (quem) l.push(`${quem} na frente de ${a.nome} de ${a.de}`); } return l; };
    const longe = (doc) => { const q = doc.objetos.filter((o) => o.apoio === "sapateira"); return q.filter((s) => !doc.objetos.some((o) => o.tipo === "area" && A.acessosDe(o, cat, 4).some((a) => Math.hypot(a.x - s.x, a.z - s.z) < 3.6))).length; };
    // o arco da área baby, girado de qualquer jeito, está onde o desenho o põe, e a faixa sai para fora dela
    for (const r of [0, 90, 200, 37]) { const o = { ...M.novaArea("baby", 5, 4), id: "b", x: 1, z: -2, r }, e = E.pecasDaArea(o, { pe_direito: 4 }, "selva").pecas.find((p) => p.tipo === "arco"), c = Math.cos(r * RAD), s = Math.sin(r * RAD), x = 1 + e.p[0] * c + e.p[2] * s, z = -2 - e.p[0] * s + e.p[2] * c, [a] = A.acessosDe(o, cat); ok(Math.hypot(a.x - x, a.z - z) < 0.35 && a.largura >= e.d.largura, `baby a ${r}°: a entrada lida está a ${Math.hypot(a.x - x, a.z - z).toFixed(2)} m do arco`); ok(!dentro(o, a.x + Math.sin(a.dir * RAD) * 0.4, a.z + Math.cos(a.dir * RAD) * 0.4), `baby a ${r}°: a entrada olha para dentro`); }
    for (const [area, w, d] of [["kids", 6, 3.5], ["vila", 8, 4], ["linha", 9, 3], ["brinquedao", 8, 6], ["trampolim", 8, 6], ["ninja", 9, 4], ["campo", 8, 5]]) if (cat.areas[area]) { const l = A.acessosDe({ ...M.novaArea(area, w, d), id: "a", x: 0, z: 0 }, cat); ok(l.some((a) => a.tipo === "entrada"), `${area} sem entrada`); for (const a of l) ok(a.largura >= 0.9 && a.fundo >= (a.tipo === "saida" ? 1.5 : 1.2) - 1e-6, `${area}: faixa de ${a.largura} × ${a.fundo}`); }
    // o caso da foto: o guarda-sapatos em pé na frente do arco. Antes passava na conferência
    const baby = { ...M.novaArea("baby", 5, 4), id: "b", x: 0, z: -1.5 }, sap = M.novoApoio("sapateira", { id: "s", x: 0, z: 1 }), foto = { espaco: M.salaRetangular(10, 8, 3), tema: "selva", objetos: [baby, sap] }, dela = (c) => c.problemas.filter((p) => p.codigo === "acesso");
    ok(tapam(foto).length === 1, "a régua do teste não viu o guarda-sapatos na frente da entrada"); ok(dela(M.conferir(foto, cat)).some((p) => p.nivel === "erro" && /^Guarda-sapatos tapa a entrada de /.test(p.texto) && p.ids.join() === "s,b"), `Conferir disse: ${frases(M.conferir(foto, cat).problemas)}`);
    ok(/taparia a entrada de /.test((S.conflito(foto, cat, ["s"]) || {}).frase || ""), "pôr o guarda-sapatos ali não acusou a entrada");
    { const r = S.acertarTudo(foto, cat), n = r.doc.objetos.find((o) => o.id === "s"), a = A.acessosDe(baby, cat)[0]; ok(r.mexeu.join() === "s" && !dela(M.conferir(r.doc, cat)).length && !tapam(r.doc).length, `arrumar mexeu em ${r.mexeu} e sobrou ${frases(r.restam)}`); ok(Math.abs(n.x - a.x) > a.largura / 2 && Math.hypot(n.x - a.x, n.z - a.z) < 2.5, `o guarda-sapatos foi para ${n.x}, ${n.z}, e não para o lado da entrada`); ok(foto.objetos[1].z === 1, "conferir mexeu no projeto sozinho"); }
    { const l = copia(foto); l.objetos[1].livre = true; ok(!dela(M.conferir(l, cat)).length && !S.conflito(l, cat, ["s"]), "Pôr aqui mesmo assim deixou de valer na entrada"); }
    { const d = copia(foto), antes = copia(foto); antes.objetos[1].x = 4; antes.objetos[1].z = 3; S.acertar(d, antes, cat); ok(!tapam(d).length, `empurrar para a frente da entrada deixou ${tapam(d)}`); }
    ok(M.conferir({ ...foto, objetos: [{ ...baby, z: -1.3, r: 180 }] }, cat).problemas.some((p) => p.codigo === "acesso" && /dá na parede/.test(p.texto)), "a entrada virada para a parede passou");
    // pôr uma coisa a mais, por qualquer caminho, com a frente da entrada como o maior vão da sala
    { const d = { espaco: M.salaRetangular(6, 7.4, 3), tema: "selva", objetos: [{ ...M.novaArea("baby", 5.2, 4), id: "b", x: 0, z: -1.6 }] }, com = (o) => tapam({ ...d, objetos: [...d.objetos, o] }); for (const k of ["sapateira", "banco", "vaso", "mercadinho", "mesinha"]) { const o = M.novoApoio(k, { id: "n" }), e = M.encaixar(d, o, cat).objeto, m = L.lugarPelaMedida(d, o, [0, 1]); ok(!e || !com(e).length, `encaixar: ${e && com(e)}`); ok(!m || !com({ ...o, ...m }).length, `pela medida: ${m && com({ ...o, ...m })}`); } for (const x of S.sugerir(d, cat).opcoes || []) if (x.objeto) ok(!com(x.objeto).length, `o que cabe: ${com(x.objeto)}`); }
    // duas coisas em fila fecham a sala e deixam o brinquedo ilhado: arrumar tira da fila quem fechou, e não o brinquedo
    { const d = { espaco: M.salaRetangular(5, 9, 3), tema: "", objetos: [{ ...M.novaArea("baby", 4.2, 3.5), id: "b", x: 0, z: -2.3 }, M.novoApoio("recepcao", { id: "r", x: -0.9, z: 2 }), M.novoApoio("sapateira", { id: "s", x: 1.4, z: 2 })] }, ruim = (q) => M.conferir(q, cat).problemas.filter((p) => p.nivel === "erro"); ok(ruim(d).some((p) => p.codigo === "passagem" && p.ids[0] === "b"), "a área ilhada passou"); const r = S.acertarTudo(d, cat); ok(!ruim(r.doc).length && !r.mexeu.includes("b"), `arrumar mexeu em ${r.mexeu} e sobrou ${frases(ruim(r.doc))}`); }
    // 1,20 m livres entre duas áreas bastam para chegar à porta da ilha, mesmo com a faixa de segurança das duas ali; com 80 cm, não
    { const sala = (x) => ({ espaco: { ...M.salaRetangular(22, 16, 5), portas: [{ aresta: 2, t: 11, largura: 1.8, tipo: "entrada" }] }, tema: "", objetos: [{ ...M.novaArea("baby", 5, 4), id: "b", x, z: 5.1, r: 270, semente: 8526 }, { ...M.novaArea("kids", 6.5, 3.25), id: "k", x: 8.575, z: 3.95, r: 270, semente: 1593 }] }), ruim = (q) => dela(M.conferir(q, cat)).filter((p) => p.nivel === "erro" && p.ids.includes("k")); ok(!ruim(sala(3.75)).length, `com 1,20 m livres: ${frases(ruim(sala(3.75)))}`); ok(ruim(sala(4.15)).length, "80 cm entre as duas passaram como caminho"); }
    // ao lado da entrada de um brinquedo que tem um metro de frente livre, o guarda-sapatos está na área de andar: não falta corredor até ele
    if (cat.areas.vila) { const d = { espaco: M.salaRetangular(14, 11, 4), tema: "", objetos: [{ ...M.novaArea("vila", 8, 4), id: "v", x: 0, z: -3 }] }, q = S.aoLado(d, cat, M.novoApoio("sapateira", { id: "s" }), "v"), com = q && { ...d, objetos: [...d.objetos, { ...M.novoApoio("sapateira", { id: "s" }), x: q.x, z: q.z, r: q.r }] }; ok(com && !longe(com) && !tapam(com).length && !M.conferir(com, cat).problemas.length, `ao lado da entrada da vila: ${com ? frases(M.conferir(com, cat).problemas) : "não achou lugar"}`); }
    // o gerador, com e sem canto, e o que a cabeça escolhe
    let areas = 0, sapatos = 0; const conferir = (doc, onde) => { areas += doc.objetos.filter((o) => o.tipo === "area").length; sapatos += doc.objetos.filter((o) => o.apoio === "sapateira").length; const l = tapam(doc), c = dela(M.conferir(doc, cat)).filter((p) => p.nivel === "erro"); ok(!l.length, `${onde}: ${l.join(" / ")}`); ok(!c.length, `${onde}: ${frases(c)}`); ok(!longe(doc), `${onde}: guarda-sapatos longe de toda entrada`); };
    for (const [w, d] of [[8, 6], [10, 9], [14, 11]]) for (const programa of ["completo", "brinquedos", "buffet", "baby"]) for (const espaco of [M.salaRetangular(w, d, 4), ...(w > 9 ? [M.salaEmL(w, d, w * 0.35, d * 0.35, 4)] : [])]) for (const x of M.projetar(espaco, M.PROGRAMAS[programa], cat, { semente: w + d, ideias: 2 })) conferir({ espaco, tema: "", objetos: x.objetos }, `${w} × ${d} ${programa}, ${x.jeito}`);
    for (const [w, d, programa] of [[10, 6, "completo"], [12, 10, "buffet"]]) { const espaco = M.salaRetangular(w, d, 4); for (const i of P.pensar({ espaco, programa: { ...M.PROGRAMAS[programa] }, licoes: [], rodada: 0 }, cat).ideias) conferir({ espaco, tema: i.tema, objetos: i.objetos }, `${w} × ${d}, ${i.nome}`); }
    ok(areas > 60 && sapatos > 25, `só ${areas} áreas e ${sapatos} guarda-sapatos conferidos`);
    // a reclamação de quem viu a sapateira na frente vira a lição certa, e não outra
    for (const [fala, quer] of [["a entrada da área baby ficou com a sapateira na frente", "lugar"], ["tem um banco na frente da porta", "lugar"], ["não dá para entrar no brinquedão", "lugar"], ["a saída do tobogã ficou virada para a parede", "lugar"], ["faltou coisa para os bebês", "pequenos"], ["quero um portal de entrada mais bonito", ""]]) ok(P.entenderQueixa(fala).join() === quer, `“${fala}” virou “${P.entenderQueixa(fala).join()}”`);
    ok(P.aprender([{ tipo: "recusada", area: 80, dados: { motivos: ["lugar"] } }], 80).lugar > 0.3 && !P.aprender([{ tipo: "recusada", area: 80, dados: { motivos: ["cores"] } }], 80).lugar, "a lição do lugar errado não ficou");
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
  async nichos() {
    const P = await traz("pensar.js"), N = await traz("nichos.js"), pede = (modelo, itens) => { const p = M.PROGRAMAS[modelo]; return { ...p, opcoes: { ...(p.opcoes || {}), ...(itens ? { parque: { itens } } : {}) } }; };
    for (const [modelo, w, d, pe, itens] of [["parque", 15, 10, 4.2, ["camas", "basquete", "cotonete", "fosso"]], ["parque", 9, 7, 3.6], ["radical", 12, 11, 4], ["mundo", 10, 8, 3.4], ["esportivo", 16, 10, 4]]) {
      const espaco = M.salaRetangular(w, d, pe), programa = pede(modelo, itens), r = P.pensar({ espaco, programa, licoes: [], rodada: 0 }, cat), n = N.nichoDe(programa), onde = `${modelo} em ${w} × ${d}`;
      ok(r.ideias.length === 3, `${onde}: vieram ${r.ideias.length} ideias`); ok(new Set(r.ideias.map((i) => i.linha)).size === 3, `${onde}: faltou uma linha`); ok(new Set(r.ideias.map((i) => i.tema)).size === 3, `${onde}: duas ideias da mesma cor`);
      for (const i of r.ideias) { const doc = { espaco, tema: i.tema, objetos: i.objetos }; ok(N.temONicho(n, i.objetos), `${onde}, linha ${i.linha}: saiu ${i.nome}, que não é ${n.nome}`); ok(!duros(doc).length, `${onde}, ${i.nome}: ${frases(duros(doc))}`); ok(!i.pedido.faltou.length, `${onde}, ${i.nome}: faltou ${i.pedido.faltou}`); }
      // o parque é o salão, não um canto dele
      if (itens) for (const i of r.ideias) { const q = i.objetos.find((o) => o.area === "parque"); ok(q.w * q.d >= w * d * 0.42, `${onde}, ${i.nome}: o parque ficou com ${Math.round(q.w * q.d)} m²`); }
    }
    const baixo = P.pensar({ espaco: M.salaRetangular(9, 7, 2.9), programa: pede("parque"), licoes: [], rodada: 0 }, cat); ok(baixo.ideias.length === 3 && baixo.ideias.every((i) => /pede 3,20 m de altura/.test(i.atencao) && !i.objetos.some((o) => o.area === "parque")), "a sala baixa ganhou parque, ou não disse por que não ganhou");
    // o caso que reprova: a régua do nicho não aceita outro assunto, e pedido de família continua livre
    ok(!N.temONicho(N.nichoDe(pede("parque")), [{ tipo: "area", area: "mundo" }]), "um mundo de bolinhas passou por parque de trampolins"); ok(N.nichoDe(pede("completo")) === null, "o pedido de família ficou preso num nicho"); ok(N.pedidoNaPlanta(pede("parque", ["fosso", "camas"]), [{ tipo: "area", area: "parque", blocos: [{ t: "camas" }] }]).faltou.length === 1, "não deu falta da espuma");
  },
  async parque() {
    const E = await traz("estruturas.js"), pedidos = [["camas", "basquete", "cotonete", "fosso"], ["camas", "paredao", "tobespuma", "fosso"], ["ninja", "escalada", "fosso", "camas", "wipeout"], []];
    let n = 0; for (const [nx, nz] of [[4, 3], [5, 4], [7, 4], [7, 5], [10, 7], [10, 10]]) for (const [k, itens] of pedidos.entries()) for (const pe of [3.4, 4.2]) for (const estilo of ["", "malha"]) {
      if (nx * nz < itens.length * 4) continue; n++; const o = { ...M.novoParque(nx * 2, nz * 2, pe, 3 + k, { itens, ...(estilo ? { estilo, base: "painel" } : {}) }), id: "p", x: 0, z: 0 }, tem = new Set(o.blocos.map((b) => b.t)), e = E.pecasDaArea(o, M.salaRetangular(nx * 2 + 4, nz * 2 + 4, pe), "luznegra"), onde = `parque de ${nx} × ${nz} módulos, teto ${pe}`;
      for (const t of itens) ok(tem.has(t), `${onde}: faltou ${t}`); ok(e.altura <= pe, `${onde}: tem ${e.altura.toFixed(2)} m`); ok(!(e.avisos || []).some((a) => /sem acesso/.test(a)), `${onde}: ${(e.avisos || []).join(" / ")}`); ok(e.pecas.every((p) => p.p.every(Number.isFinite)), `${onde}: peça sem lugar`);
      const casa = new Set(); for (const b of o.blocos) for (let x = b.x; x < b.x + b.w; x++) for (let z = b.z; z < b.z + b.d; z++) { ok(x >= 0 && z >= 0 && x < nx && z < nz && !casa.has(`${x}|${z}`), `${onde}: ${b.t} saiu da malha ou caiu em cima de outra atração`); casa.add(`${x}|${z}`); }
      ok(JSON.stringify(M.novoParque(nx * 2, nz * 2, pe, 3 + k, { itens, ...(estilo ? { estilo, base: "painel" } : {}) }).blocos) === JSON.stringify(o.blocos), `${onde}: a mesma pergunta deu outra planta`);
    }
    console.log(n, "parques");
  },
  async pedido() {
    const Q = await traz("pedido.js"), B = await traz("blocos.js"), le = (t) => Q.lerPedido(t), tem = (l, ...k) => k.every((x) => l.includes(x));
    const a = le("Olá! Vamos abrir um centro de lazer e queremos trampolins, basquete no trampolim, guerra de cotonetes e piscina de espuma em cerca de 210 m². Informe o valor, o frete e a montagem, a garantia e as peças de reposição. O pé-direito livre é de 4,50 m. Confirmem se atende a essa altura.");
    ok(a.modelo === "parque" && a.m2 === 210 && a.pe === 4.5 && !a.medidas, `parque: ${JSON.stringify([a.modelo, a.m2, a.pe, a.medidas])}`); ok(tem(a.quer.parque, "camas", "basquete", "cotonete", "fosso"), `parque: faltou em ${a.quer.parque}`); ok(tem(a.comercial, "preco", "frete", "montagem", "garantia", "pecas", "altura"), `parque: quer saber ${a.comercial}`); ok(a.duvidas.some((d) => d.includes("largura")), "só a área: tem de perguntar a largura");
    const b = le("Bom dia, tenho uma loja de 8 x 6 m com 3m de altura e quero um brinquedão com tobogã, piscina de bolinhas e 2 air games. Sem área baby."); ok(String(b.medidas) === "8,6" && b.pe === 3 && !b.quer.parque.length && b.nao.some((x) => x.k === "baby") && !b.areas.includes("baby"), `loja: ${JSON.stringify([b.medidas, b.pe, b.quer, b.nao])}`);
    const c = le("Galpão com 1.200 m2 pé direito 7 metros: parque de trampolim com circuito ninja, parede de escalada e queimada. Não queremos wipe out nem tirolesa."); ok(c.m2 === 1200 && c.pe === 7 && tem(c.quer.parque, "ninja", "escalada", "queimada") && !c.quer.parque.some((k) => ["wipeout", "tirolesa"].includes(k)), `galpão: ${JSON.stringify([c.m2, c.pe, c.quer.parque])}`);
    // o que não está escrito não é adivinhado
    const d = le("oi, quanto custa?"); ok(!d.modelo && !d.m2 && !d.medidas && !d.pe && !d.quer.parque.length && !d.areas.length && d.comercial.includes("preco") && d.duvidas.length >= 3, `sem nada: ${JSON.stringify(d)}`);
    for (const m2 of [30, 48, 90, 150, 210, 700]) { const [w, l] = Q.salaPara(m2); ok(Math.abs(w * l - m2) / m2 < 0.05 && w / l < 2.2 && w >= l, `${m2} m²: sala de ${w} × ${l}`); }
    const g = { modelo: "completo", fora: ["7"], linhas: ["moderno"], obs: "azul", pesos: { baby: 5 } }, n = Q.aplicarPedido(c, g, { itens: cat.itens, texto: "x".repeat(5000) }); ok(n.modelo === "parque" && n.fora[0] === "7" && n.obs === "azul" && !n.pesos && n.pedido.texto.length === 4000 && tem(n.evita, "wipeout", "tirolesa") && g.modelo === "completo", `gerador: ${JSON.stringify({ ...n, pedido: 0 })}`); ok(!Q.aplicarPedido(a, n, { itens: cat.itens }).evita, "o que o pedido antigo recusava ficou no novo");
    const r = Q.responder({ saber: ["preco", "frete", "altura"] }, { m2: 150, pe: 4.2, alto: 3.6, cama: 0.88, entrou: ["Camas elásticas"], faltou: ["Tirolesa"] }); ok(/sobram 0,60 m/.test(r.texto) && /3,32 m livres/.test(r.texto) && /Tirolesa/.test(r.texto) && !/R\$/.test(r.texto), r.texto); ok(/não cabe/.test(Q.responder({}, { pe: 3, alto: 3.6 }).texto), "disse que cabe o que não cabe");
    // o que a pessoa não quer não aparece em planta nenhuma, e a planta não sai vazia
    for (const [area, ks] of [["blocos", ["toboga", "escorregador", "campo", "lojas", "piscina", "tunel"]], ["mundo", ["robo", "nave", "vulcao", "castelo", "pistas"]], ["parque", ["ninja", "escalada", "fosso", "cotonete"]]]) for (const k of ks) for (let s = 1; s <= 8; s++) { const q = { evita: [k], esforco: 0.3 }, o = area === "blocos" ? M.novosBlocos(8, 5, 4, s, q) : area === "mundo" ? M.novoMundo(9, 8, 4, s, q) : M.novoParque(12, 10, 4, s, q); ok(o.blocos.length > 1 && !o.blocos.some((x) => x.t === (k === "lojas" ? "loja" : k)), `${area} ${s}: ${k} apareceu, ou a planta saiu vazia`); }
    ok([1, 2, 3, 4, 5, 6, 7, 8].some((s) => M.novoParque(12, 10, 4, s, { esforco: 0.3 }).blocos.some((x) => x.t === "ninja")), "sem recusar, o ninja tinha de aparecer às vezes: este teste não prova nada"); void B;
  },
  async esboco() {
    const S = await traz("esboco.js"), F = await traz("esboco-foto.js"), R = await traz("parque-planta.js"), P = await traz("pensar.js"), Q = await traz("parque.js");
    ok(S.LEGENDA.every((l) => /^#[0-9a-f]{6}$/i.test(l.cor) && l.nome && l.grupo in S.GRUPOS), "toda casa da legenda tem nome, cor e grupo"); ok(new Set(S.LEGENDA.map((l) => l.k)).size === S.LEGENDA.length, "chave repetida na legenda");
    // planta inventada para este teste
    const L = { f: "fosso", b: "pulo:alto", r: "rampa", n: "ninja", ".": "-", o: "basquete", c: "camas", q: "?", k: "cotonete", E: "entrada" }, linhas = ["fffkkfff", "rr....bb", "..cccc..", "o.cccc.n", "o.cccc.n", "qq...E.n"], esb = S.novoEsboco(8, 6); linhas.forEach((l, z) => [...l].forEach((c, x) => { esb.casas[z * 8 + x] = L[c]; })); esb.nomes["0|5"] = "A definir";
    const { blocos, avisos } = S.blocosDoEsboco(esb), acha = (t) => blocos.filter((b) => b.t === t), jeito = (l) => JSON.stringify(l.map((b) => [b.t, b.x, b.z, b.w, b.d]).sort()); ok(!avisos.length, `avisos: ${avisos.join(" / ")}`);
    ok(acha("camas").some((b) => b.x === 2 && b.z === 2 && b.w === 4 && b.d === 3), `camas: ${JSON.stringify(acha("camas"))}`); ok(acha("rampa").every((b) => b.vira === "tras") && acha("pulo").every((b) => b.vira === "tras"), "o salto tem de cair na espuma, para trás"); ok(acha("entrada")[0].vira === "frente", "a escada tem de sair para a frente"); ok(acha("basquete")[0].vira !== "dir", "a cesta tem de ficar na beira"); ok(new Set([0, 1, 2].map((volta) => S.blocosDoEsboco(esb, { volta }).blocos.find((b) => b.x === 0 && b.z === 5)?.t)).size > 1, "nas casas “eu escolho” as três ideias tinham de variar");
    const nota = R.problemasDaPlanta(blocos, 8, 6); ok(!nota.grave && nota.nota > 60, `nota ${nota.nota}: ${nota.erros.join(" / ")}`); ok(jeito(S.blocosDoEsboco(S.esbocoDosBlocos({ nx: 8, nz: 6, blocos })).blocos) === jeito(blocos), "do parque para o desenho e de volta tem de dar o mesmo parque");
    const um = S.novoEsboco(16, 12); um.casas = um.casas.map((_, i) => esb.casas[(Math.floor(i / 16) >> 1) * 8 + ((i % 16) >> 1)]); ok(S.reamostrar(um, 1).casas.join() === esb.casas.join(), "o mesmo desenho em quadrados de 1 m tem de dar a mesma planta");
    for (const [t, k] of [["Pulo de altura BAIXA", "pulo:baixo"], ["Parede de escalada", "escalada"], ["Luta de cotonete", "cotonete"], ["Wipe out", "wipeout"], ["Entrada", "entrada"], ["Cama elástica", "camas"], ["Piscina de espuma", "fosso"], ["xyz", null]]) ok(S.chaveDoNome(t) === k, `“${t}” virou ${S.chaveDoNome(t)}`);
    // os casos que reprovam: sem entrada, e o salto que não cai na espuma
    const ruim = S.novoEsboco(6, 4, "camas"); ruim.casas[8] = "rampa"; const mau = S.blocosDoEsboco(ruim); ok(mau.avisos.some((t) => /entrada/i.test(t)) && mau.avisos.some((t) => /espuma/.test(t)) && R.problemasDaPlanta(mau.blocos, 6, 4).grave, `passou sem avisar: ${mau.avisos}`); ok(S.limparEsboco({ nx: 90, nz: 4, casas: [] }) === null && S.limparEsboco({ nx: 3, nz: 2, casas: ["camas", "x", "-", "?", "", "fosso"] })?.casas[1] === "-", "a grade fora da medida e a chave inventada não passam");
    // três ideias em cima da mesma planta, na sala do tamanho dela e com passagem na frente
    for (const frente of [0, 4]) { const sala = S.salaDoEsboco(esb, blocos, M.salaRetangular, { pe: 4.2, frente }), r = P.pensar({ espaco: sala.espaco, programa: { ...M.PROGRAMAS.parque, opcoes: { parque: { planta: esb } } }, licoes: [], rodada: 0 }, cat); ok(r.ideias.length === 3 && new Set(r.ideias.map((i) => i.tema)).size === 3, `frente ${frente}: ${r.ideias.length} ideias, temas ${r.ideias.map((i) => i.tema)}`);
      for (const i of r.ideias) { const o = i.objetos.find((x) => x.area === "parque"), fixas = (l) => jeito(l.filter((b) => !(b.x <= 1 && b.z === 5))); ok(o && o.nx === 8 && o.nz === 6 && fixas(o.blocos) === fixas(blocos), `${i.linha}: a planta mudou`); ok(!i.problemas.some((p) => p.nivel === "erro"), `${i.linha}, frente ${frente}: ${i.problemas.filter((p) => p.nivel === "erro").map((p) => p.texto)}`); } }
    // a foto: grades inventadas, com risco fraco, ruído, letras em cima e um título
    const rnd = sorte(7), cores = [[230, 220, 200], [190, 220, 150], [236, 155, 131], [107, 51, 95], [20, 20, 20], [255, 255, 255], [120, 180, 240]];
    for (const [nx, nz, passo, ox, oz, risco, ruido, borda] of [[8, 7, 60, 90, 120, 18, 0, 1], [5, 4, 110, 40, 60, 30, 6, 1], [12, 9, 48, 130, 90, 40, 10, 0], [10, 6, 56, 20, 30, 200, 8, 1]]) {
      const w = 760, h = 640, data = new Uint8ClampedArray(w * h * 4), mapa = Array.from({ length: nx * nz }, () => Math.floor(rnd() * 6)); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = Math.floor((x - ox) / passo), k = Math.floor((y - oz) / passo), p = (y * w + x) * 4; let c = [248, 245, 238]; if (i >= 0 && k >= 0 && i < nx && k < nz) { c = cores[mapa[k * nx + i]]; const u = (x - ox) % passo, v = (y - oz) % passo; if (u < 1 || v < 1 || (borda && (x - ox < 3 || y - oz < 3 || ox + nx * passo - x < 3 || oz + nz * passo - y < 3))) c = c.map((q) => Math.max(0, q - risco)); else if (u > passo * 0.08 && u < passo * 0.92 && v > passo * 0.32 && v < passo * 0.68 && (i + k) % 2) c = (x + y) % 5 ? [255, 255, 255] : [30, 30, 30]; } else if (y < oz - 20 && y > 10 && x % 130 > 10 && x % 130 < 100 && y % 40 < 28) c = [255, 255, 255]; for (let j = 0; j < 3; j++) data[p + j] = c[j] + (rnd() - 0.5) * ruido * 2; data[p + 3] = 255; }
      const g = F.acharGrade({ data, w, h }); ok(g && g.nx === nx && g.nz === nz && g.certeza > 0.55, `foto ${nx} × ${nz}: achou ${g && [g.nx, g.nz, g.certeza]}`); if (g && g.nx === nx && g.nz === nz) { const c = F.lerCores({ data, w, h }, g); ok(new Set(mapa.map((m, i) => `${m}|${c.mapa[i]}`)).size === new Set(mapa).size, `foto ${nx} × ${nz}: cor trocada`); }
    }
    const lisa = new Uint8ClampedArray(300 * 200 * 4).fill(200), g = F.acharGrade({ data: lisa, w: 300, h: 200 }); ok(!g || g.certeza < 0.5, "achou grade numa foto lisa"); void Q;
  },
  async desenhista() {
    const D = await traz("desenhista.js"), P = await traz("pensar.js"), U = await traz("parque-planta.js"), espaco = M.salaRetangular(14, 11, 4.5), base = M.PROGRAMAS.parque, itens = ["camas", "basquete", "cotonete", "fosso"], linhas = ["moderno", "padrao", "tematico"];
    for (const [w, d] of [[14, 11], [16, 12], [25, 18], [10, 8]]) { const m = M.parqueQueCabe(M.salaRetangular(w, d, 4.5), cat, { apoio: base.apoio, parte: 0.55 }); ok(m && m.w * m.d > w * d * 0.35 && m.nx * m.nz >= 12, `${w} × ${d}: ${JSON.stringify(m)}`); } ok(!M.parqueQueCabe(M.salaRetangular(4, 4, 4.5), cat), "coube parque numa sala de 4 × 4 m");
    // a de mentira desenha com erro na primeira vez em duas linhas
    const planta = (nx, nz, f) => ({ nx, nz, casas: Array.from({ length: nx * nz }, (_, i) => f(i % nx, Math.floor(i / nx))), nomes: {} }), boa = (nx, nz, l) => planta(nx, nz, (x, z) => { const topo = l === "padrao" ? nx - 1 - x : x; return z === 0 ? (topo < 2 ? "cotonete" : "fosso") : z === nz - 1 ? (x === nx - 1 ? "entrada" : l !== "tematico" && x === 0 ? "basquete" : "-") : l === "tematico" && z === 2 && x < 2 ? "basquete" : l === "padrao" ? (x === nx - 1 ? "-" : z === 2 && x === 0 ? "basquete" : "camas") : x === (l === "tematico" ? nx - 1 : 0) ? (l === "tematico" ? "-" : "basquete") : x === nx - 1 ? "-" : "camas"; }), ruim = (nx, nz) => planta(nx, nz, (x, z) => (z === 0 ? "fosso" : z === 2 ? "-" : "camas"));
    const foi = [], ditos = [], E = { doc: { espaco, objetos: [] }, catalogo: cat, pedir: async (acao, d) => { const p = JSON.parse(d.pedido); foi.push({ acao, ...p }); return { plantas: p.linhas.map((l) => ({ linha: l, ideia: `Caminho ${l}.`, esboco: p.para_consertar || l === "padrao" ? boa(p.nx, p.nz, l) : ruim(p.nx, p.nz) })) }; } };
    const ped = { programa: { ...base, so: [], itens: [], nao: ["tirolesa"], opcoes: { parque: { itens } } } }, l = await D.desenharParque(E, ped, { linhas, diga: (t) => ditos.push(t) });
    ok(l.length === 3 && foi.length === 2 && foi.every((p) => p.acao === "desenhar_parque"), `vieram ${l.length} plantas em ${foi.length} pedidos`); ok(foi[1].linhas.join() === "moderno,tematico" && foi[1].para_consertar.every((p) => p.problemas.some((t) => t.includes("cotonete") || t.includes("Cotonete"))), `o conserto não disse o que faltava: ${JSON.stringify(foi[1].para_consertar.map((p) => p.problemas))}`); ok(foi[0].tem_que_ter.join() === itens.join() && foi[0].nao_quer[0] === "tirolesa", "o pedido não foi inteiro"); ok(ditos.length === 2, `disse ${ditos.length} coisas na tela`);
    ped.programa.opcoes.parque.plantas = l; const r = P.pensar({ espaco, programa: ped.programa, fixos: [], linhas, quantas: 3, rodada: 0, licoes: [], referencias: [], daIA: [], folego: 1 }, cat), dela = r.ideias.map((i) => D.plantaUsada(l, i.objetos)); ok(dela.filter(Boolean).length >= 2 && dela.every((p, k) => !p || p.linha === r.ideias[k].linha), `nenhuma ideia usou a planta desenhada: ${r.ideias.map((i) => i.nome)}`); console.log(dela.filter(Boolean).length, "de 3 ideias com a planta desenhada"); for (const i of r.ideias) { ok(!i.problemas.some((p) => p.nivel === "erro"), `${i.linha}: ${i.problemas.map((p) => p.texto)}`); ok(!i.pedido.faltou.length, `${i.linha}: faltou ${i.pedido.faltou}`); }
    // a planta ruim nunca entra, nem quando é a única; sem resposta, o programa segue sozinho
    const [nx, nz] = [l[0].nx, l[0].nz], teimosa = await D.desenharParque({ ...E, pedir: async (_a, d) => ({ plantas: JSON.parse(d.pedido).linhas.map((k) => ({ linha: k, ideia: "", esboco: ruim(nx, nz) })) }) }, { programa: { ...ped.programa, opcoes: { parque: { itens } } } }, { linhas }); ok(!teimosa.length, "a planta que nunca passou foi aceita"); const forcada = M.novoParque(l[0].w, l[0].d, 4.5, 5, { itens, esforco: 0.3, plantas: [{ nx, nz, blocos: D.conferirPlanta(ruim(nx, nz)).blocos }] }); ok(!U.problemasDaPlanta(forcada.blocos, nx, nz, { itens }).grave, "o gerador trocou a planta dele por uma com erro");
    let caiu = ""; try { await D.desenharParque({ ...E, pedir: async () => { throw new Error("sem resposta"); } }, { programa: { ...ped.programa, opcoes: { parque: { itens } } } }, { linhas }); } catch (e) { caiu = e.message; } ok(caiu === "sem resposta", "engoliu o erro da rede"); ok(!(await D.desenharParque(E, { programa: { ...M.PROGRAMAS.baby, opcoes: {} } }, { linhas })).length && foi.length === 2, "pediu parque para uma área baby");
    // o que a equipe aprovou entra nas próximas: a lição leva a planta do parque
    const ap = P.aprender([["aprovado", 0], ["recusada", 1]].map(([tipo, k]) => ({ tipo, area: 150, dados: { areas: { parque: 90 }, itens: {}, apoio: [], ocupacao: 60, parques: [{ nx, nz, blocos: l[k].blocos }] } })), 150); ok(ap.parques.length === 1 && ap.parques[0].nx === nx, `aprendeu ${ap.parques.length} plantas`); const vinte = P.aprender(Array.from({ length: 20 }, (_, i) => ({ tipo: "aprovado", area: 150, dados: { areas: { parque: 90 }, itens: i % 7 ? {} : { x: 1 }, tema: i % 2 ? "selva" : "mar" } })), 150); ok(vinte.temas.selva < 0.95 && vinte.itens.x < 0.4 && vinte.itens.x > 0, `o que foi aprovado 3 vezes em 20 não pode valer como sempre: ${JSON.stringify([vinte.temas, vinte.itens])}`);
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
  async deck() {
    const O = await traz("opcoes-papel.js"), Q = await traz("papel.js"), P = await traz("pensar.js"), foto = { bytes: new Uint8Array([255, 216, 255]), w: 1600, h: 1066 }, logo = { bytes: new Uint8Array([255, 216, 255]), w: 500, h: 330 };
    // onde cada texto da folha fica (sem os girados)
    const caixas = (f) => f.ops.filter((o) => o.k === "t" && !o.gira).map((o) => { const w = Q.larguraDo(o.s, o.tam, o.fonte), x = o.alinha === "m" ? o.x - w / 2 : o.alinha === "d" ? o.x - w : o.x; return { s: o.s, x0: x, x1: x + w, y0: o.y - o.tam * 0.7, y1: o.y + o.tam * 0.2 }; });
    const defeitos = (f) => { const c = caixas(f), l = c.filter((t) => t.x0 < 5 || t.x1 > f.largura - 5 || t.y0 < 5 || t.y1 > f.altura).map((t) => `“${t.s}” sai da folha`); for (let i = 0; i < c.length; i++) for (let j = i + 1; j < c.length; j++) if (Math.min(c[i].x1, c[j].x1) - Math.max(c[i].x0, c[j].x0) > 0.4 && Math.min(c[i].y1, c[j].y1) - Math.max(c[i].y0, c[j].y0) > 0.4) l.push(`“${c[i].s}” em cima de “${c[j].s}”`); return l; };
    for (const [w, d, programa] of [[14, 10, "completo"], [6, 5, "compacto"], [10, 8, "eletronicos"], [30, 9, "completo"]]) {
      const espaco = M.salaRetangular(w, d, 4), ideias = P.pensar({ espaco, programa: { ...M.PROGRAMAS[programa] }, licoes: [], rodada: 0 }, cat).ideias;
      const opcoes = ideias.map((i, k) => { const doc = { espaco, tema: i.tema, objetos: i.objetos }, a = doc.objetos.filter((o) => o.tipo === "area" && o.w * o.d >= 2), r = { ...O.resumoDe(doc, cat, i.linha), largura: w, comprimento: d, area: w * d, pe: 4, tema: "Moderno preto e laranja", brinquedos: a.length, maquinas: doc.objetos.filter((o) => o.tipo === "item").length, brincar: a.reduce((s, o) => s + o.w * o.d, 0) };
        return { n: k + 1, nome: k ? i.nome : "Um nome comprido que a equipe escreveu para a primeira ideia", resumo: r, doc, fotos: { chega: foto, alto: foto, fundo: foto } }; });
      const folhas = O.folhasDoDeck({ projeto: "Projeto de teste", opcoes, logo, catalogo: cat }), onde = `${w} × ${d} ${programa}`; ok(folhas.length === 5, `${onde}: ${folhas.length} folhas`);
      for (const [i, f] of folhas.entries()) { const m = defeitos(f); ok(!m.length, `${onde}, folha ${i + 1}: ${m.slice(0, 4).join("; ")}`); }
      for (const [i, o] of opcoes.entries()) { const t = folhas[i + 1].ops.filter((q) => q.k === "t").map((q) => q.s).join(" "); ok(t.includes(`${M.metros(w)} × ${M.metros(d)} m`), `${onde}, opção ${i + 1}: sem a medida da sala`); ok(!/\b0 (m²|máquinas|brinquedos)|undefined|NaN/.test(t), `${onde}, opção ${i + 1}: ${t.slice(0, 200)}`); ok(o.resumo.itens.length > 0, `${onde}: opção sem nada`); }
      ok(O.folhasDoDeck({ opcoes: opcoes.slice(0, 1), logo, catalogo: cat }).length === 2, `${onde}: uma opção só não tem o que comparar`);
      const pdf = await Q.pdfDe(folhas, { titulo: "x" }); ok(pdf && (pdf.size || pdf.length) > 2000, `${onde}: o PDF saiu vazio`);
    }
    // o caso que reprova: a conferência pega texto em cima de texto e fora da folha; sem opção não há deck
    const f = new Q.Folha(420, 297); f.texto(20, 50, "um texto", { tam: 8 }).texto(22, 51, "outro em cima", { tam: 8 }).texto(410, 100, "saindo da folha", { tam: 8 }); ok(defeitos(f).length === 2, "a conferência deixou passar texto encavalado ou cortado");
    let erro = ""; try { O.folhasDoDeck({ opcoes: [], logo, catalogo: cat }); } catch (e) { erro = e.message; } ok(/opção guardada/.test(erro), "fez um deck sem opção nenhuma");
    // elemento solto (uma palmeira) não é brinquedo sob medida
    const area = M.novaArea("mundo", 1, 1, { nx: 1, nz: 1 }), itens = O.itensDe({ tema: "mar", objetos: [{ ...area, id: "p", w: 1, d: 1 }, { ...area, id: "m", w: 5, d: 4 }] }, cat); ok(itens.map((i) => i.grupo).sort().join() === "apoio,brinquedo", "o enfeite entrou na conta dos brinquedos");
  },
};
if (!PARTES[parte]) { console.log("partes:", Object.keys(PARTES).join(", ")); process.exit(2); }
const t0 = Date.now(); await PARTES[parte](); console.log(`${parte}: ${feitas} conferências, ${mal} falhas, ${Date.now() - t0} ms`); process.exit(mal ? 1 : 0);
