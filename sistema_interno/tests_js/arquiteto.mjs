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
