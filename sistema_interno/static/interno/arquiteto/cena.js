/* ======================================================================
   A CENA do Arquiteto 3D: do documento do projeto para o three.js. Usada
   pelo editor, pela página da produção, pelo passeio do cliente e pelo
   pacote do Blender: todos veem o MESMO desenho.

   Regras do desenho:
     * máquina com objeto 3D no cadastro (.glb) usa o dela, na medida;
     * sem .glb, vai o gabinete em 3D com o adesivo da foto (maquinas3d.js);
     * sem nenhum dos dois, o desenho ilustrativo na medida do cadastro;
     * tudo pode mudar de cor: `pintura` ({ "#original": "#nova" }) troca a
       cor de um material do objeto; as áreas também mudam pelo tema.
   Cada objeto é um grupo com `userData.id`. As malhas do mesmo material
   são juntadas (uma sala cheia cai de milhares de desenhos para centenas).
   ====================================================================== */
import { desenhosDaVila } from "./desenhos-vila.js";
import { desenhosDosBlocos } from "./desenhos-blocos.js";
import { desenhosDoParque } from "./desenhos-parque.js";
import { desenhosDoMundo } from "./desenhos-mundo.js";
import { plantar } from "./vida.js";
import { desenhosDasFormas } from "./desenhos-formas.js";
import { desenhosDasPeles } from "./desenhos-peles.js";
import { pecasDaArea } from "./estruturas.js";
import { desenhosDaCasa, criarApoio } from "./desenhos.js";
import { mural, claridade, mistura, esquecerMurais } from "./murais.js";
import { desenharPiso, livreNoChao } from "./piso.js";
import { criarTeto } from "./teto.js";
import { criarReceitas, BIBLIOTECA, conferirReceita } from "./receitas.js";
import { TEMAS, corDoMovel } from "./casa.js";
import { prepararSala, itemDe, APOIO } from "./motor.js";
import { desenhosBase, desenhosExtra } from "../montar3d-pecas.js";
import { maquina3d, esquecerArtes } from "./maquinas3d.js";
import { esquecerTelao } from "./telao-swish.js";
import { esquecerMaquinas } from "./maquina-nossa.js";
import { criarAdesivos3d } from "./adesivos-3d.js";
import { vestir, esquecerTexturas } from "./texturas.js";
import { tintasDe } from "./pincel.js";
import { folego, comMenosLados, encolher } from "./folego.js";
import { sobrou, registrar } from "./pinturas.js";
import { criarFundidor } from "./fundir.js";

const RAD = Math.PI / 180;
/** O objeto não tem o 3D de verdade: o desenho é só ilustrativo. */
export function eIlustrativo(o, catalogo) {
  if (o.tipo === "item") return !(itemDe(o.ref, catalogo) || {}).modelo;
  return o.tipo === "criado" || (o.tipo === "apoio" && !!(APOIO[o.apoio] || {}).novo);
}
/** A cor de uma máquina sem cor escolhida: sempre a mesma para a mesma máquina, e variada na sala. */
const VIVAS = ["#2563eb", "#dc2626", "#7c3aed", "#0d9488", "#ea580c", "#db2777", "#15803d", "#1e3a8a", "#b45309", "#0369a1"];
export const corDaMaquina = (ref) => { let n = 7; for (const c of String(ref)) n = (n * 31 + c.charCodeAt(0)) >>> 0; return VIVAS[n % VIVAS.length]; };
/** O ambiente (paredes, piso e teto) com o que falta vindo do tema. */
export function ambienteDo(doc) {
  const t = TEMAS[doc.tema] || TEMAS.selva, a = doc.ambiente || {}, p = a.piso || {}, ceu = a.ceu || t.ceu || "liso", padrao = { estrelas: t.escuro && t.teto || "#15132c", nuvens: "#a9dcf5", liso: t.teto || "#f3f4f6" }[ceu];
  const pe = (i) => (a.paredes && a.paredes[i]) || {}, muralDa = (i) => (pe(i).mural !== undefined ? pe(i).mural : i < 2 || t.volta ? t.mural : "");
  // com papel de parede, a cor do fundo é uma só em toda a volta: o desenho continua de uma parede para a outra
  return { paredes: a.paredes || [], corDaParede: (i) => pe(i).cor || t.paredes[muralDa(i) ? 0 : i % t.paredes.length], muralDa, papelDa: (i) => ({ escala: pe(i).escala, sobe: pe(i).sobe, cores: pe(i).cores }),
    // projeto antigo só diz se tem ou não as ondas; sem dizer nada, vale o desenho do tema
    piso: { cor: t.piso.cor, cor2: t.piso.cor2, tipo: "vinilico", ...p, desenho: p.desenho || (p.ondas === false ? "liso" : p.ondas ? "ondas" : t.piso.desenho || (t.piso.ondas === false ? "liso" : "ondas")), adesivos: undefined },
    sanca: a.sanca !== false, rodape: a.rodape ?? !!t.rodape, led: t.led || "#ffd9a6", escuro: !!t.escuro, ceu, teto: ceu === "estrelas" && a.teto && claridade(a.teto) > 0.3 ? mistura(a.teto, "#0b0a1c", 0.82) : a.teto || padrao };
}

/**
 * `extras`: { utilidades (BufferGeometryUtils), maquinas (criarMaquinas), carregarGlb: url -> gltf, cores3d, familias, receitas: Map id -> receita, aoMudar(), aquecer(grupo) }
 */
export function criarCena(biblioteca, extras) {
  const cena = montarCena(biblioteca, extras);
  /** Depois de uma queda em que o navegador apagou as pinturas: larga todas as guardadas e nasce de novo. Quem tem coisas na tela desenha tudo outra vez. */
  cena.renascer = () => { cena.adesivos.parar(); esquecerMurais(); esquecerTexturas(); esquecerArtes(); esquecerTelao(); esquecerMaquinas(); if (extras.esquecerGlb) extras.esquecerGlb(); Object.assign(cena, montarCena(biblioteca, extras)); };
  return cena;
}
function montarCena(biblioteca, extras) {
  const T = comMenosLados(biblioteca, folego.lados), { fundir } = criarFundidor(T); // no celular, as curvas com menos lados: de longe é igual, e a placa agradece
  const base = desenhosBase(T, extras.utilidades), h = Object.assign(base.ferramentas, { imagens: extras.imagens, aoMudar: () => extras.aoMudar && extras.aoMudar() }), DESENHOS = { ...base.desenhos, ...desenhosExtra(T, h) };
  Object.assign(DESENHOS, desenhosDaCasa(T, h), desenhosDaVila(T, h));
  const novos = desenhosDosBlocos(T, h), painel = DESENHOS.painel_arte; Object.assign(DESENHOS, novos, desenhosDoParque(T, h), desenhosDoMundo(T, h), desenhosDasFormas(T, h), desenhosDasPeles(T, h), { painel_arte: (d, cor, extra) => (d.furo ? novos.boca_do_painel(d, cor, extra) : painel(d, cor, extra)) });
  const { desenharTeto } = criarTeto(T, extras.utilidades), apoio = criarApoio(T, h), receita = criarReceitas(T, h), maquina = extras.maquinas(T, () => extras.aoMudar && extras.aoMudar());
  const adesivos = criarAdesivos3d(T, { imagens: extras.imagens, aoMudar: () => extras.aoMudar && extras.aoMudar(), celular: folego.leve });
  /** Por cima da cor: a textura de cada cor da peça e os adesivos colados nela. */
  const vestirTudo = (g, o, doc) => { if (o.texturas) vestir(T, g, o.texturas, tintasDe(o.tema || doc.tema).v); if (o.adesivos && o.adesivos.length) adesivos.noGrupo(o, doc, g); };
  const originais = new WeakMap(), guardaTemas = { userData: {} }, pintados = new Map(), redes = new Map();

  /* ------------------------------------------------ uma peça */
  function desenharPeca(pc) {
    const g = new T.Group(), f = DESENHOS[pc.tipo] || ((d, cor) => { const m = h.malha(h.caixa(d.largura || 0.4, d.altura || 0.4, d.profundidade || 0.2), h.material(cor)); m.position.y = (d.altura || 0.4) / 2; return [m]; });
    for (const m of f(pc.d, pc.cor || "#94a3b8", { cor2: pc.cor2, cor3: pc.cor3, texto: pc.texto })) g.add(m);
    if (pc.tipo === "toboga" && pc.cor2) emDuasCores(g, pc.cor, pc.cor2);
    g.position.set(...pc.p); g.rotation.y = (pc.r || 0) * RAD;
    if (pc.id) g.userData.peca = pc.id;
    return g;
  }
  /** O tobogã em faixas de duas cores: o tubo é um só, com o índice dividido em grupos. */
  function emDuasCores(g, c1, c2) {
    let tubo = null;
    g.traverse((m) => { if (m.isMesh && m.geometry.type === "TubeGeometry" && (!tubo || m.geometry.index.count > tubo.geometry.index.count)) tubo = m; });
    if (!tubo) return;
    const { tubularSegments: seg, radialSegments: rad } = tubo.geometry.parameters, faixa = Math.max(3, Math.round(seg / 7)), mat = tubo.material, a = mat, b = mat.clone(); b.color.set(c2); void c1;
    tubo.geometry.clearGroups();
    for (let i = 0, k = 0; i < seg; i += faixa, k++) tubo.geometry.addGroup(i * rad * 6, Math.min(faixa, seg - i) * rad * 6, k % 2);
    tubo.material = [a, b];
  }

  /* ------------------------------------------------ juntar as malhas do mesmo material */
  function materialDaRede(m) {
    const k = m.color.getHexString() + m.side;
    if (!redes.has(k)) { const n = m.clone(); n.map = m.map.clone(); n.map.repeat.set(1, 1); n.map.needsUpdate = true; n.alphaMap = n.map; redes.set(k, n); }
    return redes.get(k);
  }
  function juntar(grupo) {
    grupo.updateMatrixWorld(true);
    const inv = new T.Matrix4().copy(grupo.matrixWorld).invert(), porMat = new Map(), soltas = [], vivos = [];
    // o que se mexe sozinho (vida.js) fica num grupo à parte, com as malhas dele juntadas lá dentro
    const passar = (m) => { if (m !== grupo && m.userData.vida) { vivos.push(m); return; } tratar(m); m.children.forEach(passar); };
    const tratar = (m) => {
      if (!m.isMesh) return;
      const mats = Array.isArray(m.material) ? m.material : [m.material];
      if (m.isInstancedMesh || m.isSkinnedMesh) { soltas.push(m); return; }
      const matriz = new T.Matrix4().multiplyMatrices(inv, m.matrixWorld);
      mats.forEach((mat, i) => {
        let g = m.geometry;
        if (mats.length > 1) { // só o pedaço deste material
          const pos = g.index ? g.index.array : null, partes = g.groups.filter((q) => q.materialIndex === i); if (!partes.length || !pos) return;
          const ind = []; for (const q of partes) for (let k = q.start; k < q.start + q.count; k++) ind.push(pos[k]); g = g.clone(); g.clearGroups(); g.setIndex(ind); g = g.toNonIndexed();
        } else g = g.index ? g.toNonIndexed() : g.clone();
        for (const n of Object.keys(g.attributes)) if (!["position", "normal", "uv"].includes(n)) g.deleteAttribute(n);
        g.morphAttributes = {}; if (!g.attributes.normal) g.computeVertexNormals();
        if (!g.attributes.uv) g.setAttribute("uv", new T.BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2));
        // a rede repete a textura no material: passa a repetir na malha, e todas as redes da cor viram uma
        if (mat.alphaMap && mat.map && mat.map.repeat.x !== 1) { const uv = g.attributes.uv, rx = mat.map.repeat.x, ry = mat.map.repeat.y; for (let k = 0; k < uv.count; k++) uv.setXY(k, uv.getX(k) * rx, uv.getY(k) * ry); mat = materialDaRede(mat); }
        g.applyMatrix4(matriz);
        if (matriz.determinant() < 0) { const p = g.attributes.position, tr = (at) => { for (let k = 0; k < at.count; k += 3) for (let c = 0; c < at.itemSize; c++) { const x = at.array[(k + 1) * at.itemSize + c]; at.array[(k + 1) * at.itemSize + c] = at.array[(k + 2) * at.itemSize + c]; at.array[(k + 2) * at.itemSize + c] = x; } }; tr(p); tr(g.attributes.normal); tr(g.attributes.uv); }
        if (!porMat.has(mat)) porMat.set(mat, { geos: [], sombra: false }); const x = porMat.get(mat); x.geos.push(g); x.sombra = x.sombra || m.castShadow;
      });
    };
    passar(grupo);
    const saida = new T.Group();
    for (const [mat, { geos, sombra }] of porMat) { const g = geos.length > 1 ? extras.utilidades.mergeGeometries(geos) : geos[0]; if (!g) continue; const m = new T.Mesh(g, mat); m.castShadow = sombra; m.receiveShadow = true; saida.add(m); if (geos.length > 1) geos.forEach((q) => q.dispose()); }
    for (const v of vivos) { const n = juntar(v); n.matrix.multiplyMatrices(inv, v.matrixWorld); n.matrix.decompose(n.position, n.quaternion, n.scale); n.userData.vida = v.userData.vida; saida.add(n); }
    for (const m of soltas) { const n = m.clone(); n.matrix.multiplyMatrices(inv, m.matrixWorld); n.matrix.decompose(n.position, n.quaternion, n.scale); saida.add(n); }
    return saida;
  }

  /* ------------------------------------------------ as cores */
  const hexDe = (mat) => "#" + mat.color.getHexString();
  function pintar(grupo, pintura) {
    grupo.traverse((m) => {
      if (!m.isMesh || m.userData.adesivo) return;
      const troca = (mat) => {
        if (!mat || !mat.color) return mat;
        const orig = mat.userData.orig || hexDe(mat), nova = pintura && pintura[orig];
        if (!nova || nova === orig) return mat.userData.fonte || mat;
        const fonte = mat.userData.fonte || mat, k = fonte.uuid + nova;
        if (!pintados.has(k)) { const n = fonte.clone(); n.color.set(nova); if (n.emissiveIntensity > 0.3 && !n.emissiveMap) n.emissive.set(nova); n.userData = { orig, fonte }; pintados.set(k, n); }
        return pintados.get(k);
      };
      m.material = Array.isArray(m.material) ? m.material.map(troca) : troca(m.material);
    });
  }
  /** As cores de um objeto desenhado, da que mais aparece para a que menos: [{ orig, cor }]. */
  function coresDe(grupo) {
    if (grupo.userData.cores) return grupo.userData.cores.map((c) => ({ ...c })); // já fundido: as cores foram anotadas antes
    const soma = new Map(), t = new T.Box3(), v = new T.Vector3();
    grupo.traverse((m) => { if (!m.isMesh || m.userData.aviso || m.userData.adesivo) return; for (const mat of Array.isArray(m.material) ? m.material : [m.material]) { if (!mat.color) continue; const orig = mat.userData.orig || hexDe(mat), x = soma.get(orig) || { orig, cor: hexDe(mat), peso: 0 }; m.geometry.computeBoundingBox(); t.copy(m.geometry.boundingBox).getSize(v); x.peso += v.x * v.y + v.y * v.z + v.x * v.z + m.geometry.attributes.position.count * 0.0005; soma.set(orig, x); } });
    return [...soma.values()].sort((a, b) => b.peso - a.peso);
  }

  /* ------------------------------------------------ um objeto do projeto */
  function daReceita(id) { return (extras.receitas && extras.receitas.get(String(id))) || BIBLIOTECA[id] || null; }
  /** No aparelho leve, a imagem maior do que a tela mostra vira uma menor. O adesivo já nasce do tamanho certo, e a pintura dele pode ser a mesma de um da parede: não se mexe. */
  function aliviar(g, max = folego.leve ? folego.adesivo : 0) { if (max) g.traverse((m) => { if (m.isMesh && !m.userData.adesivo && !m.userData.piso && m.userData.parede === undefined) for (const mat of Array.isArray(m.material) ? m.material : [m.material]) for (const k of ["map", "emissiveMap", "alphaMap"]) if (mat[k]) encolher(mat[k], max); }); }
  /** O grupo do objeto, no lugar. `op.separado`: cada peça num grupo (a produção anima uma a uma); `op.cru`: sem fundir as cores num material só (o Blender e quem precisa de cada material). */
  /** O mesmo desenho, em pedaços: `respira()` solta a tela entre uma peça e outra da área. */
  async function desenharAosPoucos(o, doc, catalogo, respira) {
    if (o.tipo !== "area") return desenharObjeto(o, doc, catalogo); const e = pecasDaArea(o, doc.espaco, doc.tema), pronto = new T.Group(); for (const pc of e.pecas) { pronto.add(desenharPeca(pc)); await respira(); }
    return desenharObjeto(o, doc, catalogo, { pronto, altura: e.altura });
  }
  function desenharObjeto(o, doc, catalogo, op = {}) {
    const g = new T.Group(); g.userData.id = o.id;
    let dentro = new T.Group();
    if (op.pronto) { dentro = op.pronto; o.h = Math.round(op.altura * 1000) / 1000; } else if (o.tipo === "area") { const e = pecasDaArea(o, doc.espaco, doc.tema); for (const pc of e.pecas) dentro.add(desenharPeca(pc)); o.h = Math.round(e.altura * 1000) / 1000; } else if (o.tipo === "peca") dentro.add(desenharPeca({ ...o.peca, p: [0, 0, 0], r: 0, cor: o.cor || o.peca.cor }));
    else if (o.tipo === "apoio" && o.apoio === "jipe") { const m = maquina3d(T, h, { id: "jipe", nome: "Simulador de jipe", medidas: [o.h, o.w, o.d] }); dentro.add(m); g.userData.espera = m.userData.espera.then(() => { if (extras.aoMudar) extras.aoMudar(); }); }
    else if (o.tipo === "apoio") for (const m of apoio(o.apoio, o.w, o.h, o.d, { cor: o.cor || corDoMovel(o.apoio, o.tema || doc.tema), texto: o.texto })) dentro.add(m);
    else if (o.tipo === "criado") { const r = conferirReceita(daReceita(o.receita)); if (r) for (const m of receita(r, o.w, o.h, o.d)) dentro.add(m); else { const m = h.malha(h.caixa(o.w, o.h, o.d), h.material("#94a3b8")); m.position.y = o.h / 2; dentro.add(m); } } else {
      const i = itemDe(o.ref, catalogo) || {};
      const url = o.modelo || i.modelo, feita = url ? null : maquina3d(T, h, i, { adesivo: o.adesivo, w: o.w, d: o.d, h: o.h });
      dentro.add(feita || maquina(i.desenho || "fliperama", o.w, o.h, o.d, { capa: i.capa, cor: o.cor || i.cor || corDaMaquina(o.ref) }));
      if (feita) g.userData.espera = feita.userData.espera.then(() => { if (extras.aoMudar) extras.aoMudar(); });
      if (url && !op.semGlb) {
        const espera = extras.carregarGlb(url).then(async (gltf) => {
          aliviar(gltf.scene, folego.glb); const c = gltf.scene.clone(true), cx = new T.Box3().setFromObject(c), t = cx.getSize(new T.Vector3());
          c.traverse((m) => { if (m.isMesh) { m.castShadow = m.receiveShadow = true; } });
          const e = new T.Group(); e.add(c); c.position.x -= (cx.min.x + cx.max.x) / 2; c.position.z -= (cx.min.z + cx.max.z) / 2; c.position.y -= cx.min.y;
          // na medida do projeto (o .glb vem na do cadastro; muda se a pessoa mudou a medida)
          e.scale.set(o.w / (t.x || 1), o.h / (t.y || 1), o.d / (t.z || 1));
          if (o.corTema && extras.cores3d) extras.cores3d.vestirObjeto(c, extras.cores3d.temaDeCores("raiz-" + o.corTema, o.corTema, extras.familias(o.corTema)), originais, guardaTemas);
          if (extras.aquecer) await extras.aquecer(e); // as pinturas ficam prontas antes: a troca não engasga
          for (const v of [...g.children]) { v.traverse((m) => { if (m.isMesh) m.geometry.dispose(); }); g.remove(v); } g.add(e); g.userData.glb = true; delete g.userData.cores; pintar(g, o.pintura); vestirTudo(g, o, doc); if (extras.aoMudar) extras.aoMudar(g);
        }).catch(() => {});
        g.userData.espera = espera;
      }
    }
    // a peça que traz imagem (o telão do Swish Arena no parque) avisa quando ela chega: a foto espera por ela
    if (!g.userData.espera) { const esperas = []; dentro.traverse((q) => { if (q.userData.espera) esperas.push(q.userData.espera); }); if (esperas.length) g.userData.espera = Promise.all(esperas).then(() => { if (extras.aoMudar) extras.aoMudar(); }); }
    dentro = op.separado ? dentro : juntar(dentro);
    g.add(dentro); pintar(g, o.pintura); vestirTudo(g, o, doc); plantar(T, g); if (!op.separado && !op.cru) { g.userData.cores = coresDe(g); fundir(dentro); aliviar(g); } posicionar(g, o);
    return g;
  }
  function posicionar(g, o) { g.position.set(o.x, o.y || 0, o.z); g.rotation.y = (o.r || 0) * RAD; }

  /* ------------------------------------------------ a sala: `op` = { semTeto, leve (arrastando uma parede: usa a pintura que já está pronta) } */
  let ultimoPiso = null; // o de quem está arrastando: `leve` só vale para o mesmo projeto (ver uma ideia no meio não troca o piso)
  function desenharSala(doc, op = {}) {
    const s = prepararSala(doc.espaco), amb = ambienteDo(doc), g = new T.Group(), pe = s.pe; g.name = "sala";
    // o piso, com a segunda cor em ondas em volta das áreas
    const manchas = doc.objetos.filter((o) => o.tipo === "area" && !o.base || o.tipo === "apoio" && (APOIO[o.apoio] || {}).grupo === "fazdeconta").map((o) => ({ x: o.x, z: o.z, w: o.w, d: o.d, r: o.r || 0, folga: 0.75 }));
    const p = (ultimoPiso = op.leve && ultimoPiso && ultimoPiso.doc === doc && ultimoPiso || { doc, ...desenharPiso(T, { contorno: s.contorno, piso: amb.piso, manchas, tema: doc.tema, livre: () => livreNoChao(doc) }) }), forma = new T.Shape(s.contorno.map(([x, z]) => new T.Vector2(x, -z))), geo = new T.ShapeGeometry(forma), pos = geo.attributes.position, uv = geo.attributes.uv;
    for (let i = 0; i < pos.count; i++) uv.setXY(i, (pos.getX(i) - p.x0) / p.L, 1 - (-pos.getY(i) - p.z0) / p.C);
    geo.rotateX(-Math.PI / 2);
    // o piso toma a luz de cima em cheio: um tom a menos no material deixa na tela a cor que a pessoa escolheu, e não um branco
    const chao = new T.Mesh(geo, new T.MeshStandardMaterial({ map: p.textura, color: amb.escuro ? "#f3f3f3" : "#dadada", roughness: 0.55, side: T.DoubleSide })); chao.receiveShadow = true; chao.name = "piso"; chao.userData.piso = true; g.add(chao);
    // as paredes: só o lado de dentro (de fora, vê-se através), com o mural correndo por cima da porta
    // a base: uma faixa em volta do piso, um tom abaixo dele, que recorta a sala do fundo em qualquer foto (só do lado de quem olha: atrás, vazava na quina)
    const base = h.material(mistura(amb.piso.cor, amb.escuro ? "#0d0b1c" : "#5a4a52", amb.escuro ? 0.6 : 0.5), { roughness: 0.7 });
    s.lados.forEach((l, i) => {
      const b = new T.Mesh(new T.BoxGeometry(l.L + 0.2, 0.09, 0.1), base); b.position.set((l.a[0] + l.b[0]) / 2 - l.n[0] * 0.05, -0.034, (l.a[1] + l.b[1]) / 2 - l.n[1] * 0.05); b.rotation.y = l.r * RAD; b.userData.semToque = true; b.userData.fachada = { a: l.a, n: l.n, fora: true }; g.add(b);
      if (l.tipo === "aberto") { const q = new T.Mesh(new T.BoxGeometry(l.L, 0.02, 0.05), h.material("#cbd5e1")); q.position.set((l.a[0] + l.b[0]) / 2, 0.012, (l.a[1] + l.b[1]) / 2); q.rotation.y = l.r * RAD; g.add(q); return; }
      const vidro = l.tipo === "vidro", mat = vidro ? new T.MeshPhysicalMaterial({ color: "#bfe6f2", transparent: true, opacity: 0.22, roughness: 0.05, side: T.DoubleSide }) : adesivos.parede(amb, i, l.L, pe, doc.tema) || new T.MeshStandardMaterial({ map: mural(T, amb.muralDa(i), l.L, pe, amb.corDaParede(i), 3, doc.tema, { ...amb.papelDa(i), leve: op.leve }), roughness: 0.78 });
      const painel = (t0, t1, y0, y1) => {
        if (t1 - t0 < 0.01 || y1 - y0 < 0.01) return;
        const q = new T.PlaneGeometry(t1 - t0, y1 - y0), u = q.attributes.uv, m = new T.Mesh(q, mat);
        // olhando de dentro, o começo do lado fica à direita ou à esquerda conforme o contorno roda
        const c = (t0 + t1) / 2, dirX = Math.cos(l.r * RAD), dirZ = -Math.sin(l.r * RAD), inv = dirX * l.u[0] + dirZ * l.u[1] < 0;
        for (let k = 0; k < u.count; k++) { const a = u.getX(k), t = inv ? t1 - a * (t1 - t0) : t0 + a * (t1 - t0); u.setXY(k, inv ? 1 - t / l.L : t / l.L, (y0 + u.getY(k) * (y1 - y0)) / pe); }
        m.position.set(l.a[0] + l.u[0] * c, (y0 + y1) / 2, l.a[1] + l.u[1] * c); m.rotation.y = l.r * RAD; m.receiveShadow = true; m.userData.parede = i; g.add(m);
        // a espessura: a faixa em cima, por fora; embaixo só o fio, que a base já fecha
        for (const y of [y1 >= pe - 0.01 ? pe : null, y0 < 0.01 ? 0.02 : null]) if (y !== null) { const b = new T.Mesh(new T.BoxGeometry(t1 - t0 + 0.01, 0.04, 0.12), h.material(vidro ? "#94a3b8" : amb.escuro ? "#3b3a5c" : "#f4f3f1", { roughness: 0.9 })); b.position.set(m.position.x - l.n[0] * 0.06, y - 0.02, m.position.z - l.n[1] * 0.06); b.rotation.y = l.r * RAD; b.userData.fachada = { a: l.a, n: l.n }; if (y > 0.1) g.add(b); const f = new T.Mesh(new T.BoxGeometry(t1 - t0, 0.012, 0.012), fioDeFora); f.position.copy(b.position); f.rotation.y = b.rotation.y; f.userData.fachada = { a: l.a, n: l.n, fora: true }; g.add(f); }
        if (y0 < 0.01 && !vidro) { const r = new T.Mesh(new T.PlaneGeometry(t1 - t0, 0.1), h.material("#ffffff", { roughness: 0.6 })); r.position.set(m.position.x + l.n[0] * 0.012, 0.05, m.position.z + l.n[1] * 0.012); r.rotation.y = l.r * RAD; g.add(r); if (amb.rodape) fita(l, t0, t1, 0.115, 1, amb, 0.55).forEach((m) => g.add(m)); }
      };
      let t = 0;
      for (const q of s.portas.filter((q) => q.lado === l).sort((a, b) => a.t - b.t)) {
        const t0 = Math.max(0, q.t - q.largura / 2), t1 = Math.min(l.L, q.t + q.largura / 2), alto = Math.min(q.altura || 2.4, pe - 0.05);
        painel(t, t0, 0, pe); painel(t0, t1, alto, pe); t = t1;
        // o batente
        const cor = h.material(q.tipo === "saida" ? "#16a34a" : "#1f2937", { roughness: 0.5 });
        const bt = new T.Group(); bt.userData.fachada = { a: l.a, n: l.n }; g.add(bt); for (const [v, y, a, b] of [[t0, alto / 2, 0.08, alto], [t1, alto / 2, 0.08, alto], [(t0 + t1) / 2, alto, t1 - t0, 0.08]]) { const m = new T.Mesh(new T.BoxGeometry(a, b, 0.16), cor); m.position.set(l.a[0] + l.u[0] * v, y, l.a[1] + l.u[1] * v); m.rotation.y = l.r * RAD; m.castShadow = true; bt.add(m); }
      }
      painel(t, l.L, 0, pe);
      // a sanca: a fita de luz no alto da parede e o clarão que desce dela
      if (!vidro && amb.sanca) fita(l, 0, l.L, pe - 0.05, -1, amb, 1.3).forEach((m) => g.add(m));
    });
    for (const m of adesivos.naSala(doc, s)) g.add(m);
    for (const { o } of s.obstaculos) for (const m of obstaculo(o, pe, doc, amb)) { m.userData.obstaculo = o.id; g.add(m); }
    // o teto: só se vê de baixo, com as luzes e o céu (teto.js)
    if (!op.semTeto && !op.leve) for (const m of desenharTeto({ sala: s, forma, ceu: amb.ceu, teto: amb.teto, tema: doc.tema, escuro: amb.escuro, objetos: doc.objetos.map((o) => (o.tipo === "item" && !o.h ? { ...o, h: 2.2 } : o)) })) g.add(m);
    g.userData.sala = s; plantar(T, g);
    return g;
  }
  // a parede da frente, que se olha através: fica só um fio, sem a espessura
  const fioDeFora = new T.MeshBasicMaterial({ color: "#8f86a3", transparent: true, opacity: 0.5, depthWrite: false });
  let clarao = null;
  /** Uma fita de LED num trecho da parede e o clarão dela na pintura; `para`: 1 sobe, -1 desce, `alto` metros. */
  function fita(l, t0, t1, y, para, { led, escuro }, alto) {
    if (!clarao) { const c = document.createElement("canvas"); c.width = 4; c.height = 128; const q = c.getContext("2d"), r = q.createLinearGradient(0, 0, 0, 128); r.addColorStop(0, "rgba(255,255,255,1)"); r.addColorStop(0.2, "rgba(255,255,255,.42)"); r.addColorStop(0.55, "rgba(255,255,255,.1)"); r.addColorStop(1, "rgba(255,255,255,0)"); q.fillStyle = r; q.fillRect(0, 0, 4, 128); clarao = registrar(new T.CanvasTexture(c)); }
    const c = (t0 + t1) / 2, em = (m, h2, f) => { m.position.set(l.a[0] + l.u[0] * c + l.n[0] * f, h2, l.a[1] + l.u[1] * c + l.n[1] * f); m.rotation.y = l.r * RAD; m.userData.brilho = m.userData.semToque = 1; return m; }, g = new T.PlaneGeometry(t1 - t0, alto); if (para > 0) { const u = g.attributes.uv; for (let i = 0; i < u.count; i++) u.setY(i, 1 - u.getY(i)); }
    return [em(new T.Mesh(new T.PlaneGeometry(t1 - t0, 0.03), new T.MeshBasicMaterial({ color: new T.Color(led).multiplyScalar(2.4) })), y, 0.022), em(new T.Mesh(g, new T.MeshBasicMaterial({ map: clarao, color: led, transparent: true, opacity: escuro ? 0.5 : 0.26, blending: T.AdditiveBlending, depthWrite: false })), y + (para * alto) / 2, 0.015)];
  }
  /** Um pilar ou degrau que já existe no lugar. O pilar sem cor escolhida é vestido no tema: espuma até 1,6 m, dois anéis e a parede até o teto. */
  function obstaculo(o, pe, doc, amb) {
    const pilar = o.tipo === "pilar", alto = pilar ? pe : Math.min(pe, o.h || 1), casa = (TEMAS[doc.tema] || TEMAS.selva).casa, gira = (o.r || 0) * RAD, bloco = (y0, y1, mais, cor, r = 0.85) => { const m = h.malha(new T.BoxGeometry(o.w + mais, y1 - y0, o.d + mais), h.material(cor, { roughness: r })); m.position.set(o.x, (y0 + y1) / 2, o.z); m.rotation.y = gira; return m; };
    if (!pilar || o.cor) return [bloco(0, alto, 0, o.cor || "#d6d3d1")]; const e = casa.forma || casa.espuma, m = Math.min(1.6, pe * 0.5);
    return [bloco(m, pe, 0, mistura(amb.corDaParede(0), "#ffffff", amb.escuro ? 0.12 : 0.35)), bloco(0, m * 0.46, 0.07, e[0], 0.5), bloco(m * 0.46, m * 0.54, 0.09, casa.claro || "#fff7ea", 0.5), bloco(m * 0.54, m, 0.07, e[1 % e.length], 0.5), bloco(m, m + 0.05, 0.1, casa.claro || "#fff7ea", 0.5)];
  }

  function soltar(g) { g.traverse((m) => { if (m.isMesh && !g.userData.glb) m.geometry.dispose(); if (m.isInstancedMesh) m.dispose(); }); if (g.parent) g.parent.remove(g); sobrou(); }
  return { adesivos, desenharObjeto, desenharAosPoucos, desenharPeca, juntar, desenharSala, posicionar, pintar, coresDe, soltar, receita, daReceita, ferramentas: h, desenhos: DESENHOS };
}
