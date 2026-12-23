// O 3D no celular, em Node e sem tela (LEIA-ME-V10, seção 197). uso: node celular.mjs <parte>
//   classe    celular, tablet e placa fraca abrem leves; quem já caiu duas vezes abre no mínimo; a tela que engasga perde nitidez
//   curvas    menos lados nas curvas: a mesma medida com menos triângulos
//   fundir    as malhas de cor lisa viram uma só, e o que tem imagem, vidro ou movimento próprio fica de fora
//   dedos     um dedo leva a sala, tremer não arrasta, segurar pega a coisa, dois toques voam (pela hora do toque)
//   entrar    as áreas grandes entram primeiro e nada se perde
//   mapa      o toque no mapinha acha a coisa girada, a de cima e a de perto
//   comeco    quem começa a andar não dá de cara com um móvel
//   costas    por trás, nenhuma máquina é um vulto preto: a chapa tem a cor dela
const D = new URL("../static/interno/arquiteto/", import.meta.url), traz = (f) => import(new URL(f, D)), TRES = new URL("../../core/static/vendor/three/three.module.min.js", import.meta.url);
let mal = 0, feitas = 0; const ok = (c, t) => { feitas++; if (c) return; mal++; if (mal <= 20) console.log("FALHOU", t); }, espera = (ms) => new Promise((r) => setTimeout(r, ms));

const PARTES = {
  async costas() {
    const T = await import(TRES), { MAQUINAS, corDeTras } = await traz("maquinas3d.js"), hsl = (c) => c.getHSL({}, T.SRGBColorSpace), l = Object.values(MAQUINAS); ok(l.length > 40, "sumiram máquinas do catálogo de desenhos");
    for (const m of l) { const q = hsl(corDeTras(T, m)); ok(q.l >= 0.355 && q.l <= 0.585, `${m.nome}: as costas saem ${q.l < 0.36 ? "escuras" : "lavadas"} (${q.l.toFixed(2)})`); }
    const de = (m) => hsl(corDeTras(T, m)), perto = (a, cor) => { const b = hsl(new T.Color(cor)), d = Math.abs(a.h - b.h); return Math.min(d, 1 - d) < 0.02; };
    ok(perto(de({ cor: "#c23440", borda: "#1c2340", led: "#9ec5ff" }), "#c23440"), "a chapa não usou a cor da máquina"); ok(perto(de({ cor: "#15151a", borda: "#1c8f9c", led: "#2fe0d0" }), "#1c8f9c"), "a máquina preta devia usar a cor da beirada"); ok(de({ cor: "#0b0b0b" }).l > 0.35, "sem cor nenhuma, a chapa ficou preta");
    // e montadas de verdade: raios vindos de trás, contando quantos batem em chapa quase preta sem imagem (a mesa de ar fica fora: joga-se dos dois lados)
    const nada = () => new Proxy(function () {}, { get: (a, k) => (k === Symbol.toPrimitive ? () => 0 : k === "width" || k === "height" ? 2 : nada()), apply: () => nada(), set: () => true }); globalThis.document = { createElement: () => ({ getContext: () => nada(), width: 2, height: 2, style: {} }), createElementNS: () => ({ addEventListener() {}, removeEventListener() {}, style: {} }) };
    const [{ desenhosBase }, { maquina3d }, U] = await Promise.all([traz("../montar3d-pecas.js"), traz("maquinas3d.js"), import(new URL("BufferGeometryUtils.js", TRES))]), h = desenhosBase(T, U).ferramentas;
    const pretas = (m, olho = -5) => { const g = maquina3d(T, h, { id: m.id, nome: m.nome, medidas: [1.8, 0.8, 1] }); g.updateMatrixWorld(true); const r = new T.Raycaster(); let n = 0, p = 0; for (let i = 0; i < 12; i++) for (let k = 0; k < 14; k++) { r.set(new T.Vector3(-0.38 + (0.76 * i) / 11, 0.08 + (1.68 * k) / 13, olho), new T.Vector3(0, 0, 1)); const b = r.intersectObject(g, true)[0]; if (!b || b.distance > 5.2) continue; n++; if (!b.object.material.map && hsl(b.object.material.color).l < 0.15) p++; } return n ? p / n : 0; };
    for (const m of l.filter((q) => q.id && q.familia !== "ar")) ok(pretas(m) < 0.45, `${m.nome}: ${Math.round(pretas(m) * 100)} % das costas é preto`);
  },
  async classe() {
    const { classeDe, usar, nitidez, nitidezParada } = await traz("folego.js"), pc = { largura: 1366, memoria: 8, nucleos: 8 };
    for (const [d, vale, quem] of [[{ ...pc, toque: true, largura: 390, placa: "Apple GPU" }, "leve", "celular"], [{ ...pc, toque: true, largura: 1180, placa: "Apple GPU" }, "leve", "tablet deitado"], [{ ...pc, placa: "NVIDIA GeForce RTX 3060" }, "forte", "computador com placa"], [{ ...pc, placa: "Google SwiftShader" }, "leve", "computador sem placa"], [{ ...pc, placa: "Intel(R) UHD Graphics 620" }, "medio", "computador comum"], [{ ...pc, placa: "NVIDIA GeForce RTX 3060", quedas: 1 }, "leve", "computador em que o 3D já caiu"], [{ ...pc, toque: true, largura: 390, quedas: 2 }, "minimo", "celular em que caiu duas vezes"]]) ok(classeDe(d) === vale, `${quem}: ${classeDe(d)}, devia ser ${vale}`);
    usar("leve"); ok(nitidez(390, 844, 3) <= 1.75, "o celular passou do limite de pontos"); ok(nitidez(390, 844, 3, 0.6) < nitidez(390, 844, 3), "engasgando, a nitidez não caiu"); ok(nitidez(1360, 628, 1, 0.6) >= 0.75, "a nitidez caiu demais"); ok(nitidezParada(1360, 628, 1) >= 1, "parada, a tela ficou borrada"); ok(nitidezParada(390, 844, 3) > nitidez(390, 844, 3, 0.6), "parada não ficou mais nítida que andando");
  },
  async curvas() {
    const T = await import(TRES), { comMenosLados } = await traz("folego.js"), L = comMenosLados(T, 0.62), lados = (g) => (g.index ? g.index.count : g.attributes.position.count) / 3, caixa = (g) => { g.computeBoundingBox(); return g.boundingBox.getSize(new T.Vector3()); };
    ok(comMenosLados(T, 1) === T, "o computador forte devia usar o three.js como ele é");
    for (const [nome, faz] of [["cilindro", (X) => new X.CylinderGeometry(0.5, 0.5, 2, 32)], ["bola", (X) => new X.SphereGeometry(0.5, 32, 16)], ["argola", (X) => new X.TorusGeometry(1, 0.1, 12, 48)]]) { const a = faz(T), b = faz(L), p = caixa(a), q = caixa(b); ok(lados(b) < lados(a) * 0.75, `${nome}: ${lados(b)} de ${lados(a)} triângulos`); ok(Math.abs(p.y - q.y) < 0.02 && Math.abs(p.x - q.x) < 0.03, `${nome}: mudou de medida`); }
    ok(lados(new L.CylinderGeometry(1, 1, 1, 6)) === lados(new T.CylinderGeometry(1, 1, 1, 6)), "a peça de seis lados perdeu lados"); ok(lados(new L.BoxGeometry(1, 1, 1)) === 12, "a caixa mudou");
  },
  async fundir() {
    const T = await import(TRES), { criarFundidor } = await traz("fundir.js"), g = new T.Group(), cor = (c, op) => new T.MeshStandardMaterial({ color: c, ...op }), por = (pai, x, m) => { const q = new T.Mesh(new T.BoxGeometry(1, 1, 1), m); q.position.x = x; pai.add(q); return q; };
    for (let i = 0; i < 6; i++) por(g, i * 2, cor(["red", "blue", "lime"][i % 3])); const foto = por(g, 20, cor("white", { map: new T.Texture() })), vidro = por(g, 22, cor("white", { transparent: true, opacity: 0.4 })), roda = new T.Group(); roda.userData.vida = { t: "gira" }; por(roda, 0, cor("red")); por(roda, 1, cor("blue")); g.add(roda); const pisca = new T.Group(); pisca.userData.vida = { t: "pisca" }; por(pisca, 0, cor("red")); por(pisca, 1, cor("red")); g.add(pisca);
    const antes = new T.Box3().setFromObject(g), sumiu = criarFundidor(T).fundir(g), depois = new T.Box3().setFromObject(g); ok(sumiu === 6, `sumiram ${sumiu} malhas, deviam ser 6`); ok(foto.parent === g && vidro.parent === g, "a foto ou o vidro foi fundido"); ok(roda.parent === g && roda.children.length === 1, "a roda não foi fundida dentro dela mesma"); ok(pisca.children.length === 2, "o que pisca foi fundido"); ok(antes.min.distanceTo(depois.min) < 1e-4 && antes.max.distanceTo(depois.max) < 1e-4, "a medida mudou");
    g.updateMatrixWorld(true); const raio = new T.Raycaster(new T.Vector3(4, 0, 10), new T.Vector3(0, 0, -1)), t = raio.intersectObject(g, true); ok(t.length && Math.abs(t[0].distance - 9.5) < 1e-3, "o toque não acha mais a peça fundida"); ok(!new T.Raycaster(new T.Vector3(5, 0, 10), new T.Vector3(0, 0, -1)).intersectObject(g, true).length, "o toque no vão entre duas peças acertou uma delas");
  },
  async dedos() {
    globalThis.matchMedia = () => ({ matches: false }); const { criarDedos } = await traz("dedos.js"), nova = (pega = false) => {
      const h = {}, tela = { setPointerCapture() {}, addEventListener: (n, f) => { h[n] = f; } }, c = { cliques: 0, duplos: 0, pegou: 0, fim: 0 }, vista = { alvo: { x: 0, z: 0 }, distancia: 20, giro: 0, inclinacao: 0.8 };
      const D2 = criarDedos({ tela, vista, pe: {}, ouvir: { inicio: (e, op) => (pega ? (op.segurou ? (c.pegou++, true) : "segure") : false), mover() {}, fim: () => c.fim++, clique: () => c.cliques++, duplo: () => c.duplos++ }, modo: () => "volta", foco: () => null, noChao: (e) => [vista.alvo.x + e.clientX * 0.02, vista.alvo.z + e.clientY * 0.02], deslizar(dx, dy) { vista.alvo.x -= dx * 0.02; vista.alvo.z -= dy * 0.02; }, posicionar() {}, parar() {}, depois() {}, alturaDoAlvo: () => 0, longe: () => 80 });
      const e = (n, x, y, t, id = 1) => h["pointer" + n]({ pointerId: id, pointerType: "touch", button: 0, clientX: x, clientY: y, timeStamp: t, preventDefault() {} }); return { D2, c, vista, e, toque: (x, y, t) => { e("down", x, y, t); e("up", x, y, t + 50); } };
    };
    let q = nova(); q.toque(100, 100, 1000); q.toque(102, 101, 1180); ok(q.c.duplos === 1 && q.c.cliques === 1, "dois toques seguidos não voaram"); q = nova(); q.toque(100, 100, 1000); q.toque(100, 100, 1900); ok(q.c.duplos === 0 && q.c.cliques === 2, "dois toques lentos viraram toque duplo");
    q = nova(); q.toque(100, 100, 1000); await espera(420); q.toque(100, 100, 1200); ok(q.c.duplos === 1, "num celular lento o toque duplo se perdeu: vale a hora do dedo, não a hora em que foi atendido");
    q = nova(); q.e("down", 100, 100, 0); q.e("move", 104, 103, 20); q.e("up", 104, 103, 60); ok(q.c.cliques === 1 && q.vista.alvo.x === 0, "o tremor do dedo arrastou a sala"); q = nova(); q.e("down", 100, 100, 0); q.e("move", 150, 100, 30); q.e("move", 200, 100, 60); q.e("up", 200, 100, 90); ok(q.c.cliques === 0 && q.vista.alvo.x < -1 && q.vista.giro === 0, "um dedo não levou a sala");
    q = nova(); q.D2.dedo = "girar"; q.e("down", 100, 100, 0); q.e("move", 160, 100, 30); q.e("move", 200, 100, 60); q.e("up", 200, 100, 90); ok(q.vista.giro !== 0, "o botão Girar não girou"); q = nova(); q.e("down", 100, 300, 0, 1); q.e("down", 200, 300, 5, 2); for (let i = 1; i < 9; i++) { q.e("move", 100 - i * 8, 300, 5 + i * 10, 1); q.e("move", 200 + i * 8, 300, 6 + i * 10, 2); } ok(q.vista.distancia < 14, `afastar dois dedos não aproximou (${q.vista.distancia})`); q.e("up", 36, 300, 200, 1); q.e("up", 264, 300, 205, 2); ok(!q.c.cliques && !q.D2.ocupado, "soltar dois dedos contou como toque");
    q = nova(true); q.e("down", 100, 100, 0); q.e("move", 160, 100, 30); q.e("up", 160, 100, 60); await espera(320); ok(!q.c.pegou, "arrastar sem segurar pegou a coisa"); q = nova(true); q.e("down", 100, 100, 0); await espera(330); ok(q.c.pegou === 1 && q.D2.preso, "segurar não pegou a coisa"); q.e("move", 160, 100, 400); q.e("up", 160, 100, 430); ok(q.c.fim === 1 && !q.c.cliques && q.vista.alvo.x === 0, "arrastar a coisa mexeu a vista");
  },
  async entrar() {
    const { ordemDeEntrar } = await traz("entrada.js"), l = [{ id: "a", tipo: "item", w: 1, d: 1 }, { id: "b", tipo: "area", w: 3, d: 3 }, { id: "c", tipo: "apoio", w: 9, d: 9 }, { id: "d", tipo: "area", w: 8, d: 6 }]; ok(ordemDeEntrar(l).map((o) => o.id).join("") === "dbac", "a ordem de entrar mudou: " + ordemDeEntrar(l).map((o) => o.id).join("")); ok(l.map((o) => o.id).join("") === "abcd", "a ordem do projeto foi mexida");
  },
  async mapa() {
    const { coisaNoPonto } = await traz("mapa.js"), doc = { objetos: [{ id: "mundo", x: 0, z: 0, w: 10, d: 6 }, { id: "banco", x: 2, z: 1, w: 1, d: 1 }, { id: "mesa", x: 9, z: 0, w: 4, d: 1, r: 90 }] }, acha = (x, z, f) => (coisaNoPonto(doc, [x, z], f) || {}).id;
    ok(acha(-3, 0) === "mundo", "não achou o mundo"); ok(acha(2, 1) === "banco", "em cima de duas coisas, vale a menor"); ok(acha(9, 1.8) === "mesa", "não achou a mesa girada"); ok(acha(10.8, 0) === undefined, "achou a mesa onde ela estaria sem girar"); ok(acha(5.3, 0) === "mundo", "perto da beira não achou"); ok(acha(20, 20) === undefined, "achou alguma coisa no vazio");
    const { noMundo } = await traz("medidas.js"), viga = { id: "viga", x: 0, z: 0, w: 4, d: 1, r: 45 }, na = (lx, lz) => (coisaNoPonto({ objetos: [viga] }, noMundo(viga, lx, lz)) || {}).id; ok(na(1.8, 0) === "viga" && na(-1.8, 0.4) === "viga", "não achou a viga na diagonal"); ok(na(2.6, 0) === undefined && na(0, 1.2) === undefined, "achou a viga na diagonal fora dela");
  },
  async comeco() {
    const { comecoLivre } = await traz("passeio.js"), sala = (x, z) => Math.abs(x) < 5 && Math.abs(z) < 5, movel = (x0, x1, z0, z1) => (x, z) => sala(x, z) && !(x > x0 && x < x1 && z > z0 && z < z1), porta = { x: 0, z: 4.2, giro: Math.PI }, ate = (f, vale) => { let d = 0; while (d < 9 && vale(f.x + Math.sin(f.giro) * d, f.z + Math.cos(f.giro) * d)) d += 0.1; return d; };
    const reto = comecoLivre(porta, sala); ok(reto.x === 0 && reto.z === 4.2 && reto.giro === Math.PI, "com a porta livre, devia começar nela, olhando para dentro"); const com = movel(-1, 1, 2, 3.2), f = comecoLivre(porta, com); ok(ate(porta, com) < 1.3, "o caso do teste não tem móvel na frente"); ok(ate(f, com) > 3.5, `ainda dá de cara com o móvel: ${ate(f, com).toFixed(1)} m de vista`); ok(com(f.x, f.z), "começou dentro do móvel"); const nada = comecoLivre(porta, () => false); ok(nada.x === 0 && nada.giro === Math.PI, "sem lugar livre, devia ficar na porta");
  },
};
await PARTES[process.argv[2]](); console.log(`${process.argv[2]}: ${feitas - mal} de ${feitas}`); process.exit(mal ? 1 : 0);
