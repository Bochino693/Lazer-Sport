/* ======================================================================
   O PALCO do Arquiteto 3D: a tela 3D (luz, câmera, dedos, zoom de frente e
   passeio a pé). O editor, a produção e a página do cliente usam o mesmo.

   O ZOOM DE FRENTE: a câmera para na frente do objeto, na distância em que
   ele cabe na parte LIVRE da tela (sem os painéis), e o que estiver no
   meio do caminho some enquanto dura o foco -- com muitas máquinas juntas,
   era a da frente que tampava a de trás. As paredes só existem por dentro,
   então nunca tampam.

   Só redesenha quando algo muda (`pedir`): parado, não gasta bateria.
   ====================================================================== */
import { carregarEfeitos, criarLuz, estudio, LUZES } from "./luz.js";
import { criarVida } from "./vida.js";

const RAD = Math.PI / 180;
const limitar = (v, a, b) => Math.min(b, Math.max(a, v));
const suave = (t) => t * t * (3 - 2 * t);

/** Os módulos de fora, pelos endereços do data-* da página. */
export async function carregarBibliotecas(dados) {
  const pasta = dados.three.slice(0, dados.three.lastIndexOf("/") + 1);
  const [T, leitor, utilidades, ambiente, maquinas, cores3d, gerador] = await Promise.all([import(dados.three), import(pasta + "GLTFLoader.js"), import(pasta + "BufferGeometryUtils.js"), import(pasta + "RoomEnvironment.js"), import(dados.maquinas), import(dados.cores), import(dados.gerador)]), efeitos = await carregarEfeitos(pasta).catch(() => null);
  const gltf = new leitor.GLTFLoader(), guardados = new Map();
  return { T, efeitos, utilidades, ambiente, cores3d, familias: gerador.familiasDaCor, maquinas: maquinas.criarMaquinas, pasta, carregarGlb: (url) => { if (!guardados.has(url)) guardados.set(url, gltf.loadAsync(url)); return guardados.get(url); } };
}

/** O fundo de toda foto (capa, ideias, cartaz, link): claro e quente, com o clarão embaixo da sala; `fundo: null` deixa o da tela. */
export const FUNDO_DA_FOTO = ["#fbe6cf", "#fffaf2"];
export function criarPalco(tela, libs, { camadaNomes = null, fundo = "#14171f", luzDoChao = null, sombras = true, nivel = null } = {}) {
  const { T } = libs;
  const renderer = new T.WebGLRenderer({ canvas: tela, antialias: true, preserveDrawingBuffer: false });
  const proporcao = () => Math.min(window.devicePixelRatio || 1, matchMedia("(max-width: 800px)").matches ? 1.6 : 2);
  renderer.setPixelRatio(proporcao()); renderer.outputColorSpace = T.SRGBColorSpace; renderer.toneMapping = T.NeutralToneMapping; renderer.toneMappingExposure = 1.14;
  renderer.shadowMap.enabled = sombras; renderer.shadowMap.type = T.PCFShadowMap; renderer.shadowMap.autoUpdate = false;
  const cena = new T.Scene(); cena.background = new T.Color(fundo);
  cena.environment = estudio(T, renderer); cena.environmentIntensity = 0.5;
  const ceu = new T.HemisphereLight(...LUZES.ceu), sol = new T.DirectionalLight(LUZES.sol), apoio = new T.DirectionalLight(LUZES.apoio); sol.castShadow = true; sol.shadow.mapSize.set(2048, 2048); sol.shadow.radius = 3.2; sol.shadow.bias = -0.0005; sol.shadow.normalBias = 0.025; cena.add(ceu, sol, sol.target, apoio, apoio.target);
  const mesa = new T.Mesh(new T.CircleGeometry(300, 48), new T.MeshBasicMaterial({ color: fundo, toneMapped: false, polygonOffset: true, polygonOffsetFactor: 4, polygonOffsetUnits: 40 })); mesa.rotation.x = -Math.PI / 2; mesa.position.y = -0.04; cena.add(mesa);
  // o chão de estúdio: um clarão redondo embaixo da sala, que some no fundo
  const roda = document.createElement("canvas"); roda.width = roda.height = 256; const clarao = new T.Mesh(new T.PlaneGeometry(1, 1), new T.MeshBasicMaterial({ map: new T.CanvasTexture(roda), transparent: true, depthWrite: false, toneMapped: false })); clarao.material.map.colorSpace = T.SRGBColorSpace; clarao.rotation.x = -Math.PI / 2; clarao.position.y = -0.035; clarao.userData.semToque = true; cena.add(clarao);
  let pintado = [fundo, luzDoChao];
  function pintarFundo(cor, luzDoChao) { pintado = [cor, luzDoChao]; cena.background.set(cor); mesa.material.color.set(cor); const q = roda.getContext("2d"), k = new T.Color(luzDoChao || cor), rgba = (a) => `rgba(${Math.round(255 * k.clone().convertLinearToSRGB().r)},${Math.round(255 * k.clone().convertLinearToSRGB().g)},${Math.round(255 * k.clone().convertLinearToSRGB().b)},${a})`, r = q.createRadialGradient(128, 128, 0, 128, 128, 128); for (const [p, a] of [[0, 1], [0.35, 0.86], [0.6, 0.42], [0.82, 0.12], [1, 0]]) r.addColorStop(p, rgba(a)); q.clearRect(0, 0, 256, 256); q.fillStyle = r; q.fillRect(0, 0, 256, 256); clarao.material.map.needsUpdate = true; }
  pintarFundo(fundo, luzDoChao);
  const mundo = new T.Group(), ajudas = new T.Group(); cena.add(mundo, ajudas);
  // a luz de apresentação (luz.js): o nível cai sozinho se a placa não aguenta, e parado volta ao mais alto
  const luz = libs.efeitos ? criarLuz(T, libs.efeitos, renderer, cena, { esconder: () => [mesa, clarao, ajudas] }) : null, fixo = nivel !== null; let nivelMexendo = fixo ? nivel : 1, custo = 0, bonitoEm = 0, mexeuEm = 0, lentos = 0;

  /* ------------------------------------------------ a câmera */
  const camera = new T.PerspectiveCamera(40, 1, 0.06, 600), topo = new T.OrthographicCamera(-10, 10, 10, -10, 0.1, 400);
  const vista = { alvo: new T.Vector3(0, 0.6, 0), giro: 0.6, inclinacao: 0.75, distancia: 24 };
  let modo = "volta", sujo = true, viagem = null, foco = null, margens = { esq: 0, dir: 0, topo: 0, baixo: 0 }, larg = 800, alt = 500, raioDaSala = 12, escondidos = [];
  const pe = { x: 0, z: 0, olho: 1.6, giro: 0, inclinacao: 0, eLivre: null, teclas: new Set(), manche: [0, 0], filme: null };
  const livres = () => ({ w: Math.max(80, larg - margens.esq - margens.dir), h: Math.max(80, alt - margens.topo - margens.baixo) });
  /** De fora, os batentes da parede que está entre a câmera e a sala somem. */
  function fachadas() { const dentroOuPlanta = modo !== "volta"; mundo.traverse((m) => { const f = m.userData.fachada; if (f) m.visible = (dentroOuPlanta || (camera.position.x - f.a[0]) * f.n[0] + (camera.position.z - f.a[1]) * f.n[1] > 0) === !f.fora; else if (m.userData.soDentro) m.visible = modo !== "planta" && camera.position.y < m.userData.soDentro && !(modo === "volta" && m.userData.pendurado); }); }
  function posicionar() {
    if (modo === "pe") { camera.position.set(pe.x, pe.olho, pe.z); const c = Math.cos(pe.inclinacao); camera.lookAt(pe.x + Math.sin(pe.giro) * c, pe.olho + Math.sin(pe.inclinacao), pe.z + Math.cos(pe.giro) * c); return; }
    vista.inclinacao = limitar(vista.inclinacao, 0.02, 1.54); vista.distancia = limitar(vista.distancia, 0.5, 260);
    if (modo === "planta") { const l = livres(), m = vista.distancia * 0.36, k = m / l.h; topo.top = (alt / 2) * k; topo.bottom = -topo.top; topo.right = (larg / 2) * k; topo.left = -topo.right; const dx = ((margens.dir - margens.esq) / 2) * k, dz = ((margens.baixo - margens.topo) / 2) * k; topo.position.set(vista.alvo.x + dx, 200, vista.alvo.z + dz); topo.up.set(0, 0, -1); topo.lookAt(vista.alvo.x + dx, 0, vista.alvo.z + dz); topo.updateProjectionMatrix(); return; }
    const c = Math.cos(vista.inclinacao); camera.position.set(vista.alvo.x + vista.distancia * c * Math.sin(vista.giro), vista.alvo.y + vista.distancia * Math.sin(vista.inclinacao), vista.alvo.z + vista.distancia * c * Math.cos(vista.giro)); camera.lookAt(vista.alvo);
  }
  const ativa = () => (modo === "planta" ? topo : camera);
  function tamanho() {
    larg = tela.clientWidth || 800; alt = tela.clientHeight || 500; renderer.setPixelRatio(proporcao()); renderer.setSize(larg, alt, false); if (luz) luz.tamanho(larg, alt, renderer.getPixelRatio()); camera.aspect = larg / alt; camera.fov = modo === "pe" ? (camera.aspect < 0.8 ? 78 : 62) : 40;
    // o meio do desenho fica no meio da parte livre da tela
    if (modo !== "pe" && (margens.esq || margens.dir || margens.topo || margens.baixo)) camera.setViewOffset(larg, alt, (margens.dir - margens.esq) / 2, (margens.baixo - margens.topo) / 2, larg, alt); else camera.clearViewOffset();
    camera.updateProjectionMatrix(); sujo = true;
  }
  const vigia = new ResizeObserver(() => { tamanho(); if (foco) focar(foco, true); }); vigia.observe(tela);
  /** A distância em que todos os `pontos` cabem na parte livre da tela, olhando `alvo` desse ângulo. */
  function distanciaPara(pontos, alvo, giro, inclinacao, folga = 1.08) {
    const t = Math.tan(20 * RAD), l = livres(), ty = (t * l.h) / alt / folga, tx = (t * l.w) / alt / folga, sg = Math.sin(giro), cg = Math.cos(giro), si = Math.sin(inclinacao), ci = Math.cos(inclinacao); let D = 0.4;
    for (const [px, py, pz] of pontos) { const x = px - alvo.x, y = py - alvo.y, z = pz - alvo.z, u = x * cg - z * sg, f = x * sg + z * cg, w = f * ci + y * si, v = y * ci - f * si; D = Math.max(D, Math.abs(u) / tx + w, Math.abs(v) / ty + w); }
    return D;
  }
  function irPara(para, ms = 650) {
    const de = { alvo: vista.alvo.clone(), giro: vista.giro, inclinacao: vista.inclinacao, distancia: vista.distancia }, fim = { alvo: para.alvo ? new T.Vector3().copy(para.alvo) : de.alvo.clone(), giro: para.giro ?? de.giro, inclinacao: para.inclinacao ?? de.inclinacao, distancia: para.distancia ?? de.distancia };
    let dg = (fim.giro - de.giro) % (Math.PI * 2); if (dg > Math.PI) dg -= Math.PI * 2; if (dg < -Math.PI) dg += Math.PI * 2;
    if (!ms || matchMedia("(prefers-reduced-motion: reduce)").matches) { vista.alvo.copy(fim.alvo); vista.giro = de.giro + dg; vista.inclinacao = fim.inclinacao; vista.distancia = fim.distancia; viagem = null; sujo = true; return; }
    // longe um do outro: a câmera levanta no meio do caminho, para não atravessar as coisas
    const salto = Math.min(1, de.alvo.distanceTo(fim.alvo) / 9) * 0.45;
    viagem = { t0: performance.now(), ms, passo(t) { const e = suave(t); vista.alvo.lerpVectors(de.alvo, fim.alvo, e); vista.giro = de.giro + dg * e; vista.inclinacao = de.inclinacao + (fim.inclinacao - de.inclinacao) * e + Math.sin(Math.PI * e) * salto * 0.6; vista.distancia = (de.distancia + (fim.distancia - de.distancia) * e) * (1 + Math.sin(Math.PI * e) * salto); } }; sujo = true;
  }
  function mostrarTudo(sala, ms = 700) {
    desfocar(); const w = sala.x1 - sala.x0, d = sala.z1 - sala.z0, l = livres(), alvo = new T.Vector3((sala.x0 + sala.x1) / 2, 0, (sala.z0 + sala.z1) / 2); raioDaSala = Math.max(w, d);
    if (modo === "planta") return irPara({ alvo, distancia: (Math.max(d, (w * l.h) / l.w) * 1.12) / 0.36 }, ms);
    const pontos = []; for (const [x, z] of sala.contorno) pontos.push([x, 0, z], [x, sala.pe * 0.8, z]); const giro = l.w / l.h < 0.9 ? 0.28 : 0.5, inclinacao = 0.72; alvo.y = sala.pe * 0.25;
    irPara({ alvo, giro, inclinacao, distancia: distanciaPara(pontos, alvo, giro, inclinacao, 1.05) }, ms);
  }

  /* ------------------------------------------------ o zoom de frente */
  const caixa = new T.Box3(), v3 = new T.Vector3(), v4 = new T.Vector3(), raio = new T.Raycaster();
  function soltarEscondidos() { for (const g of escondidos) g.visible = true; escondidos = []; }
  /** Para na frente de `g` (um grupo da cena com userData.id). `lado`: graus a mais em volta dele. */
  function focar(g, rapido, lado = 0) {
    if (!g) return; if (modo === "pe") sairDoPe(); if (modo === "planta") mudarModo("volta"); soltarEscondidos(); foco = g; foco.userData.lado = lado; g.updateMatrixWorld(true);
    // a medida no referencial do objeto (girado, a caixa do mundo seria maior)
    const inv = new T.Matrix4().copy(g.matrixWorld).invert(), b = new T.Box3(), tmp = new T.Box3(); g.traverse((m) => { if (!m.isMesh || !m.geometry) return; if (!m.geometry.boundingBox) m.geometry.computeBoundingBox(); tmp.copy(m.geometry.boundingBox).applyMatrix4(new T.Matrix4().multiplyMatrices(inv, m.matrixWorld)); b.union(tmp); });
    if (b.isEmpty()) b.setFromCenterAndSize(new T.Vector3(0, 0.5, 0), new T.Vector3(1, 1, 1)); const s = b.getSize(new T.Vector3()), m = b.getCenter(new T.Vector3()).applyMatrix4(g.matrixWorld), a = lado * RAD, w = Math.abs(Math.cos(a)) * s.x + Math.abs(Math.sin(a)) * s.z, d = Math.abs(Math.sin(a)) * s.x + Math.abs(Math.cos(a)) * s.z, raso = s.y < Math.max(w, d) * 0.22, inclinacao = raso ? 0.62 : Math.min(0.34, 0.1 + d * 0.035), giro = g.rotation.y + a, pontos = [];
    for (const x of [b.min.x, b.max.x]) for (const y of [b.min.y, b.max.y]) for (const z of [b.min.z, b.max.z]) { v3.set(x, y, z).applyMatrix4(g.matrixWorld); pontos.push([v3.x, v3.y, v3.z]); } const dist = distanciaPara(pontos, m, giro, inclinacao, 1.14 + Math.max(0, 0.34 - Math.max(s.x, s.y, s.z) * 0.05)); if (ouvir.foco) ouvir.foco(g);
    irPara({ alvo: m, giro, inclinacao, distancia: dist }, rapido ? 0 : 620); esconderNaFrente(g, m, s, giro, inclinacao, dist);
  }
  function esconderNaFrente(g, m, s, giro, inclinacao, dist) {
    const c = Math.cos(inclinacao), olho = new T.Vector3(m.x + dist * c * Math.sin(giro), m.y + dist * Math.sin(inclinacao), m.z + dist * c * Math.cos(giro)), dir = new T.Vector3(), lado = new T.Vector3(Math.cos(giro), 0, -Math.sin(giro));
    // some o que tampa: a caixa do vizinho no caminho do olhar, ou à frente do objeto e dentro da tela
    dir.subVectors(m, olho).normalize(); const frente = dist - s.z / 2 - 0.1, t = Math.tan(20 * RAD) * 1.05, alto = new T.Vector3().crossVectors(dir, lado).negate();
    const pontos = []; for (const i of [-0.48, 0, 0.48]) for (const j of [-0.45, 0, 0.42]) pontos.push(new T.Vector3().copy(m).addScaledVector(lado, i * Math.max(s.x, 0.4)).add(v4.set(0, j * s.y, 0)));
    const olhar = dir.clone();
    for (const q of mundo.children) {
      if (q === g || !q.userData.id || !q.visible) continue; caixa.setFromObject(q); let bate = caixa.containsPoint(olho);
      if (!bate) { const c0 = caixa.getCenter(v4).sub(olho), f = c0.dot(olhar), r = caixa.getSize(v3).length() / 2; if (f + r > 0 && f < frente) { let u = 1e9, v = 1e9; for (const x of [caixa.min.x, caixa.max.x]) for (const y of [caixa.min.y, caixa.max.y]) for (const z of [caixa.min.z, caixa.max.z]) { v3.set(x, y, z).sub(olho); const k = Math.max(0.05, v3.dot(olhar)); u = Math.min(u, Math.abs(v3.dot(lado)) / k / camera.aspect); v = Math.min(v, Math.abs(v3.dot(alto)) / k); } bate = u < t && v < t; } }
      for (const p of pontos) { if (bate) break; const L = dir.subVectors(p, olho).length() - 0.15; raio.ray.set(olho, dir.normalize()); const x = raio.ray.intersectBox(caixa, v3); if (x && x.distanceTo(olho) < L - s.z * 0.45) bate = true; }
      if (bate) { q.visible = false; escondidos.push(q); }
    }
    renderer.shadowMap.needsUpdate = true;
  }
  function desfocar() { if (!foco) return; foco = null; if (ouvir.foco) ouvir.foco(null); soltarEscondidos(); renderer.shadowMap.needsUpdate = true; sujo = true; }
  /** O ponto de vista de quem gira em volta do foco continua valendo; ao afastar muito, o foco acaba. */
  function talvezDesfocar() { if (foco && vista.distancia > raioDaSala * 0.9 + 4) desfocar(); }

  /* ------------------------------------------------ a pé */
  function mudarModo(m) { if (m === modo) return; if (m !== "volta") desfocar(); modo = m; const teto = mundo.getObjectByName("teto"); void teto; ajudas.visible = m !== "pe"; tamanho(); sujo = true; }
  function entrarAPe({ x, z, giro = 0, eLivre, olho = 1.6, chaoEm = null, piso = 0 }) { Object.assign(pe, { x, z, giro, inclinacao: -0.05, eLivre, olho: chaoEm ? pe.olho : olho, chaoEm, piso, filme: null, manche: [0, 0] }); pe.teclas.clear(); mudarModo("pe"); }
  function sairDoPe() { pe.filme = null; pe.teclas.clear(); mudarModo("volta"); }
  /** Toca a rota do passeio (passeio.js). `aoAndar(quadro, total)`, `aoFim()`. */
  function tocar(rota, { aoAndar, aoFim, de = 0 } = {}) { pe.filme = { rota, i: de, t: performance.now(), aoAndar, aoFim, parado: false }; if (modo !== "pe") mudarModo("pe"); sujo = true; }
  function quadroDoFilme(q) { pe.x = q.x; pe.z = q.z; if (q.y !== undefined) { pe.olho = q.y; pe.piso = q.piso || 0; } const dx = q.alvo[0] - q.x, dz = q.alvo[2] - q.z, h = Math.hypot(dx, dz) || 1; pe.giro = Math.atan2(dx, dz); pe.inclinacao = limitar(Math.atan2(q.alvo[1] - pe.olho, h), -0.6, 0.5); }
  function passoAPe(dt) {
    const f = pe.filme;
    if (f) { if (f.parado) return false; f.i += dt * f.rota.fps; const n = f.rota.quadros.length; if (f.i >= n - 1) { quadroDoFilme(f.rota.quadros[n - 1]); pe.filme = null; if (f.aoFim) f.aoFim(); return true; } const i = Math.floor(f.i), a = f.rota.quadros[i], b = f.rota.quadros[i + 1], t = f.i - i; quadroDoFilme({ x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t, y: a.y === undefined ? undefined : a.y + (b.y - a.y) * t, piso: a.piso, alvo: a.alvo.map((v, k) => v + (b.alvo[k] - v) * t) }); if (f.aoAndar) f.aoAndar(f.i, n, a.parada); return true; }
    const T0 = pe.teclas, frente = (T0.has("w") || T0.has("arrowup") ? 1 : 0) - (T0.has("s") || T0.has("arrowdown") ? 1 : 0) + pe.manche[1], lado = (T0.has("d") ? 1 : 0) - (T0.has("a") ? 1 : 0), vira = (T0.has("arrowleft") || T0.has("q") ? 1 : 0) - (T0.has("arrowright") || T0.has("e") ? 1 : 0) - pe.manche[0] * 0.9;
    // a altura do olho segue o piso (passeio.js): sobe a escada, anda no andar de cima e desce, sem tranco
    const assenta = () => { if (!pe.chaoEm) return false; const d = pe.piso + (pe.piso > 0.62 ? 1.18 : 1.6) - pe.olho; if (Math.abs(d) < 0.004) return false; pe.olho += d * Math.min(1, dt * 7); return true; };
    if (!frente && !lado && !vira) return assenta();
    pe.giro += vira * dt * 1.7; const v = (T0.has("shift") ? 3.4 : 1.9) * dt, sx = Math.sin(pe.giro), cx = Math.cos(pe.giro), dx = (sx * frente - cx * lado) * v, dz = (cx * frente + sx * lado) * v, ok = pe.chaoEm ? (x, z) => pe.chaoEm(x, z, pe.piso) !== null : pe.eLivre || (() => true), preso = !ok(pe.x, pe.z);
    if (preso || ok(pe.x + dx, pe.z + dz)) { pe.x += dx; pe.z += dz; } else if (ok(pe.x + dx, pe.z)) pe.x += dx; else if (ok(pe.x, pe.z + dz)) pe.z += dz;
    if (pe.chaoEm) { const y = pe.chaoEm(pe.x, pe.z, pe.piso, true); if (y !== null) pe.piso = y; assenta(); }
    return true;
  }

  /* ------------------------------------------------ os dedos e o mouse */
  const ouvir = { inicio: null, mover: null, fim: null, clique: null, duplo: null, sobre: null, camera: null, foco: null };
  const dedos = new Map(); let preso = false, andou = 0, ultimo = { t: 0, x: 0, y: 0 };
  const noQuadro = (e) => { const r = tela.getBoundingClientRect(); return [((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1]; };
  /** O que está debaixo do ponteiro: { id, grupo, ponto, parede, obstaculo, piso, extra }. */
  function acertar(e, { so = null } = {}) {
    posicionar(); ativa().updateMatrixWorld(true); raio.setFromCamera(new T.Vector2(...noQuadro(e)), ativa());
    for (const a of raio.intersectObjects(so || (ajudas.visible ? [ajudas, mundo] : [mundo]), true)) {
      let o = a.object, visivel = true; const r = { ponto: a.point, objeto: a.object }; if (a.object.name === "teto" || a.object.name === "luminarias" || a.object.userData.semToque) continue;
      for (let p = o; p; p = p.parent) if (!p.visible) visivel = false; if (!visivel) continue;
      if (a.object.userData.parede !== undefined) r.parede = a.object.userData.parede; if (a.object.userData.piso) r.piso = true; const ad = a.object.userData.adesivo; if (ad) { r.adesivo = ad; if (ad.onde === "parede") r.parede = ad.i; else if (ad.onde === "piso") r.piso = true; } if (a.object.userData.obstaculo) r.obstaculo = a.object.userData.obstaculo;
      while (o && o !== mundo && o !== ajudas) { if (o.userData.alca) { r.alca = o.userData.alca; return r; } if (o.userData.peca && r.peca === undefined) r.peca = o.userData.peca; if (o.userData.id) { r.id = o.userData.id; r.grupo = o; break; } o = o.parent; }
      return r;
    }
    return null;
  }
  const chao = new T.Plane(new T.Vector3(0, 1, 0), 0);
  /** Onde o ponteiro toca o plano de altura y: [x, z] ou null. */
  function noChao(e, y = 0) { raio.setFromCamera(new T.Vector2(...noQuadro(e)), ativa()); chao.constant = -y; const p = raio.ray.intersectPlane(chao, v3); return p ? [p.x, p.z] : null; }
  /** Onde o ponteiro toca a parede `l` (um lado da sala): [x, y, z] ou null. */
  function noLado(e, l) { const n = new T.Vector3(l.n[0], 0, l.n[1]), plano = new T.Plane().setFromNormalAndCoplanarPoint(n, new T.Vector3(l.a[0], 0, l.a[1])); raio.setFromCamera(new T.Vector2(...noQuadro(e)), ativa()); const q = raio.ray.intersectPlane(plano, v3); return q ? [q.x, q.y, q.z] : null; }
  function deslizar(dx, dy) { if (modo === "planta") { const k = (vista.distancia * 0.36) / livres().h; vista.alvo.x -= dx * k; vista.alvo.z -= dy * k; return; } const k = (vista.distancia * 2 * Math.tan(20 * RAD)) / alt, s = Math.sin(vista.giro), c = Math.cos(vista.giro), f = Math.max(0.35, Math.sin(vista.inclinacao)); vista.alvo.x -= c * dx * k + (s * dy * k) / f; vista.alvo.z -= -s * dx * k + (c * dy * k) / f; }
  tela.addEventListener("pointerdown", (e) => { tela.setPointerCapture(e.pointerId); dedos.set(e.pointerId, { x: e.clientX, y: e.clientY, b: e.button }); andou = 0; viagem = null; if (dedos.size > 1) { if (preso && ouvir.fim) ouvir.fim(e, true); preso = false; return; } preso = modo !== "pe" && e.button === 0 && !e.altKey && !!(ouvir.inicio && ouvir.inicio(e)); });
  tela.addEventListener("pointermove", (e) => {
    const d = dedos.get(e.pointerId); if (!d) { if (ouvir.sobre && e.pointerType === "mouse") ouvir.sobre(e); return; } const dx = e.clientX - d.x, dy = e.clientY - d.y; andou += Math.abs(dx) + Math.abs(dy);
    if (preso) { ouvir.mover(e, andou); d.x = e.clientX; d.y = e.clientY; sujo = true; return; }
    if (modo === "pe") { if (pe.filme) { if (andou > 8) pe.filme.parado = false; } pe.giro += dx * 0.0042; pe.inclinacao = limitar(pe.inclinacao + dy * 0.0036, -1.1, 0.9); }
    else if (dedos.size === 2) { const o = [...dedos.entries()].find(([i]) => i !== e.pointerId)[1], a = Math.hypot(d.x - o.x, d.y - o.y), b = Math.hypot(e.clientX - o.x, e.clientY - o.y); if (a > 0 && b > 0) vista.distancia *= a / b; deslizar(dx / 2, dy / 2); }
    else if (d.b === 2 || d.b === 1 || e.shiftKey || modo === "planta") deslizar(dx, dy); else { vista.giro -= dx * 0.0062; vista.inclinacao += dy * 0.005; }
    d.x = e.clientX; d.y = e.clientY; talvezDesfocar(); if (ouvir.camera) ouvir.camera(); sujo = true;
  });
  const soltar = (e, cancelou) => { if (!dedos.has(e.pointerId)) return; const so = dedos.size === 1; dedos.delete(e.pointerId); if (preso) { preso = false; if (ouvir.fim) ouvir.fim(e, cancelou, andou); } if (!so || cancelou || andou > 7) return; const agora = performance.now(); if (agora - ultimo.t < 340 && Math.hypot(e.clientX - ultimo.x, e.clientY - ultimo.y) < 24) { ultimo.t = 0; if (ouvir.duplo) ouvir.duplo(e); return; } ultimo = { t: agora, x: e.clientX, y: e.clientY }; if (ouvir.clique) ouvir.clique(e); };
  tela.addEventListener("pointerup", (e) => soltar(e, false)); tela.addEventListener("pointercancel", (e) => soltar(e, true)); tela.addEventListener("contextmenu", (e) => e.preventDefault());
  tela.addEventListener("wheel", (e) => {
    e.preventDefault(); viagem = null; if (modo === "pe") return; const k = Math.exp(limitar(e.deltaY, -240, 240) * 0.0013), antes = noChao(e, modo === "planta" ? 0 : vista.alvo.y); vista.distancia = limitar(vista.distancia * k, 0.5, 260);
    // aproxima para onde o mouse aponta
    if (antes && !foco) { posicionar(); ativa().updateMatrixWorld(true); const d = noChao(e, modo === "planta" ? 0 : vista.alvo.y); if (d && Math.hypot(antes[0] - d[0], antes[1] - d[1]) < vista.distancia) { vista.alvo.x += antes[0] - d[0]; vista.alvo.z += antes[1] - d[1]; } } talvezDesfocar(); if (ouvir.camera) ouvir.camera(); sujo = true;
  }, { passive: false });
  const digita = (e) => /^(input|textarea|select)$/i.test((e.target || {}).tagName || "") || (e.target || {}).isContentEditable;
  const desce = (e) => { if (modo !== "pe" || digita(e)) return; const k = e.key.toLowerCase(); if (/^(w|a|s|d|q|e|shift|arrow(up|down|left|right))$/.test(k)) { pe.teclas.add(k); if (k !== "shift") pe.filme = null; e.preventDefault(); sujo = true; } }, sobe = (e) => pe.teclas.delete(e.key.toLowerCase());
  window.addEventListener("keydown", desce); window.addEventListener("keyup", sobe); window.addEventListener("blur", () => pe.teclas.clear());

  /* ------------------------------------------------ os nomes na tela */
  let nomes = [];
  /** [{ id, texto, sub (a medida, na linha de baixo), p: Vector3, forte, classe }]: os que se encostam somem (o mais perto da câmera fica). */
  function porNomes(lista) { if (!camadaNomes) return; camadaNomes.textContent = ""; nomes = lista.map((n) => { const e = document.createElement("span"); e.className = "aq-rotulo" + (n.classe ? " " + n.classe : ""); e.append(n.texto); if (n.sub) { const m = document.createElement("small"); m.textContent = n.sub; e.append(m); } camadaNomes.append(e); return { ...n, e, w: 0, h: 0 }; }); for (const n of nomes) { n.w = n.e.offsetWidth; n.h = n.e.offsetHeight; } sujo = true; }
  function ajeitarNomes() {
    if (!camadaNomes || !nomes.length) return; const c = ativa(), postos = [], ordem = []; for (const n of nomes) { v3.copy(n.p).project(c); ordem.push([n.forte ? -1 : n.p.distanceTo(c.position), v3.x, v3.y, v3.z, n]); } ordem.sort((a, b) => a[0] - b[0]);
    // a etiqueta que cairia debaixo de um painel ou fora da tela encosta na beira livre; a que está longe demais some
    const na = modo === "pe" ? { esq: 0, dir: 0, topo: 0, baixo: 0 } : margens, dentro = (v, a, b, sobra) => { const q = a < b ? Math.max(a, Math.min(b, v)) : v; return Math.abs(q - v) <= sobra ? q : NaN; };
    for (const [, x, y, z, n] of ordem) { const px = dentro(((x + 1) / 2) * larg, na.esq + n.w / 2 + 6, larg - na.dir - n.w / 2 - 6, n.w / 2 + 60); let py = dentro(((1 - y) / 2) * alt, na.topo + n.h + 4, alt - na.baixo - 4, n.h + 30); const bate = (a) => postos.some((q) => a.x0 < q.x1 && a.x1 > q.x0 && a.y0 < q.y1 && a.y1 > q.y0);
      // a etiqueta que não pode sumir (`foge`) sobe ou desce até o lugar livre mais perto
      if (n.foge) for (const s of [0, -1, 1, -2, 2, -3, 3]) { const t = py + s * (n.h + 5); if (t >= na.topo + n.h + 3 && t <= alt - na.baixo - 3 && !bate({ x0: px - n.w / 2 - 3, x1: px + n.w / 2 + 3, y0: t - n.h - 2, y1: t + 2 })) { py = t; break; } }
      const a = { x0: px - n.w / 2 - 3, x1: px + n.w / 2 + 3, y0: py - n.h - 2, y1: py + 2 }, ok = z < 1 && px > 0 && px < larg && py > 0 && py < alt && !(n.id && escondidos.some((g) => g.userData.id === n.id)) && (n.forte || !bate(a)); if (ok) postos.push(a); n.e.style.visibility = ok ? "visible" : "hidden"; if (ok) n.e.style.transform = `translate(${Math.round(px - n.w / 2)}px, ${Math.round(py - n.h)}px)`; }
  }

  /* ------------------------------------------------ a luz e o laço */
  function iluminar(sala, { escuro = false } = {}) {
    clarao.position.set((sala.x0 + sala.x1) / 2, -0.035, (sala.z0 + sala.z1) / 2); clarao.scale.setScalar(Math.hypot(sala.x1 - sala.x0, sala.z1 - sala.z0) * 2.7);
    const w = sala.x1 - sala.x0, d = sala.z1 - sala.z0, r = Math.hypot(w, d) / 2 + 1.5, cx = (sala.x0 + sala.x1) / 2, cz = (sala.z0 + sala.z1) / 2; sol.position.set(cx + r * 0.6, r * 1.2 + 5, cz + r * 0.9); sol.target.position.set(cx, 0, cz); const c = sol.shadow.camera; c.left = c.bottom = -r; c.right = c.top = r; c.near = 1; c.far = r * 4 + 20; c.updateProjectionMatrix();
    apoio.position.set(cx + r * 0.7, r * 0.45 + 3, cz + r * 1.5); apoio.target.position.set(cx, 0, cz);
    const f = LUZES[escuro ? "escura" : "clara"]; ceu.intensity = f.ceu; sol.intensity = f.sol; apoio.intensity = f.apoio; cena.environmentIntensity = f.estudio; if (luz) mundo.traverse((m) => { if (m.userData.piso) luz.reflexo.piso(m); }); raioDaSala = Math.max(w, d); renderer.shadowMap.needsUpdate = true; sujo = true;
  }
  const vida = criarVida(T, mundo); let nivelVivo = 2, custosos = 0, desenhouVida = false, tampado = false, olhada = 0;
  /** Com uma janela aberta por cima, a cena espera: o computador fica livre para as fotos e as folhas. */
  const coberta = () => { if (olhada++ % 12 === 0) tampado = !!document.querySelector(".aq-janela-fundo, .modal.show"); return tampado; };
  const aCadaQuadro = new Set(); let antes = performance.now(), vivo = true, sombraEm = 0;
  function quadro(agora) {
    if (!vivo) return; requestAnimationFrame(quadro); const real = (agora - antes) / 1000, dt = Math.min(0.1, real); antes = agora;
    if (document.hidden) { desenhouVida = false; return; } if (desenhouVida) { desenhouVida = false; vida.custou(real); custosos = real > 0.05 ? custosos + 1 : Math.max(0, custosos - 0.25); if (custosos > 6 && nivelVivo > 0) { nivelVivo--; custosos = 0; } } for (const f of aCadaQuadro) if (f(dt, agora)) sujo = true;
    if (sujo || viagem || modo === "pe") { if (modo !== "planta") vida.passo(dt, 0); }
    if (viagem) { const t = limitar((agora - viagem.t0) / viagem.ms, 0, 1); viagem.passo(t); if (t >= 1) viagem = null; sujo = true; } if (modo === "pe" && passoAPe(dt)) sujo = true; if (sujo) { sujo = false; mexeuEm = agora; bonitoEm = 0; const t0 = performance.now(); pintar(nivelMexendo); custo = custo * 0.8 + (performance.now() - t0) * 0.2; if (!fixo && dt > 0.05 && dt < 0.1) lentos++; else lentos = Math.max(0, lentos - 0.34); if (!fixo && lentos > 9 && nivelMexendo > 0) { nivelMexendo--; lentos = 0; } return; }
    // a câmera parada e as coisas vivas: gira, pisca e chove no capricho que o computador aguentar
    if (modo !== "planta" && !fixo && !coberta() && vida.passo(dt, real)) { desenhouVida = true; bonitoEm = 0; mexeuEm = agora; pintar(nivelVivo); return; }
    // parado há um instante: um quadro só, no capricho
    if (!fixo && luz && !bonitoEm && agora - mexeuEm > 160) { bonitoEm = agora; pintar(2); }
  }
  /** Em fundo claro a borda escura da lente parece sujeira: só entra no fundo escuro e andando. */
  const semBorda = () => { const c = cena.background; luz.semVinheta = modo === "volta" && !!c && c.isColor && c.r * 0.21 + c.g * 0.72 + c.b * 0.07 > 0.4; };
  const pintar = (n) => { posicionar(); fachadas(); if (luz) { semBorda(); luz.desenhar(ativa(), n); } else renderer.render(cena, ativa()); ajeitarNomes(); if (ouvir.desenhou) ouvir.desenhou(); };
  // os tetos e luminárias só aparecem por dentro
  function desenhar() { pintar(fixo ? nivel : 2); }
  requestAnimationFrame(quadro);

  /** Uma imagem da vista de agora (ou de outra), em w x h: devolve um Blob. */
  async function foto(w = 1600, h = 1000, { tipo = "image/jpeg", qualidade = 0.9, vista: outra = null, modo: outroModo = null, fundo: papel = FUNDO_DA_FOTO } = {}) {
    const tela0 = pintado; if (papel) pintarFundo(...papel);
    const g = { alvo: vista.alvo.clone(), giro: vista.giro, inclinacao: vista.inclinacao, distancia: vista.distancia }, m = { ...margens }, mo = modo, aj = ajudas.visible, pr = renderer.getPixelRatio(); margens = { esq: 0, dir: 0, topo: 0, baixo: 0 }; if (outroModo) modo = outroModo; ajudas.visible = false; const L = larg, A = alt; larg = w; alt = h; camera.clearViewOffset(); camera.aspect = w / h; camera.updateProjectionMatrix(); if (outra) { const o = typeof outra === "function" ? outra() : outra; Object.assign(vista, { giro: o.giro ?? vista.giro, inclinacao: o.inclinacao ?? vista.inclinacao, distancia: o.distancia ?? vista.distancia }); if (o.alvo) vista.alvo.copy(o.alvo); }
    renderer.setPixelRatio(1); renderer.setSize(w, h, false); posicionar(); fachadas(); if (luz) { semBorda(); luz.tamanho(w, h, 1); luz.desenhar(ativa(), 2); } else renderer.render(cena, ativa()); const c = document.createElement("canvas"); c.width = w; c.height = h; c.getContext("2d").drawImage(tela, 0, 0);
    if (papel) pintarFundo(...tela0); larg = L; alt = A; modo = mo; margens = m; ajudas.visible = aj; Object.assign(vista, { giro: g.giro, inclinacao: g.inclinacao, distancia: g.distancia }); vista.alvo.copy(g.alvo); renderer.setPixelRatio(pr); tamanho(); desenhar(); return new Promise((ok) => c.toBlob(ok, tipo, qualidade));
  }
  tamanho();
  return { T, luz, renderer, cena, /** Liga ou desliga o movimento das coisas; sem nada, diz se está ligado. */ vida(sim) { if (sim !== undefined) { vida.ligar(sim); sujo = true; } return vida.ligada && !vida.cansou; }, temVida: () => vida.tem(), /** Põe as coisas no instante `t` (segundos): para gravar quadro a quadro. */ noInstante: (t) => { vida.ir(t); sujo = true; }, camera, vista, mundo, ajudas, ouvir, pe, aCadaQuadro, acertar, noChao, noLado, focar, desfocar, irPara, mostrarTudo, distanciaPara, mudarModo, entrarAPe, sairDoPe, tocar, porNomes, iluminar, foto, tamanho,
    get modo() { return modo; }, get foco() { return foco; }, get cameraAtiva() { return ativa(); }, margens(m) { margens = { ...margens, ...m }; tamanho(); if (foco) focar(foco, true, foco.userData.lado || 0); }, pedir(sombra) { if (sombra) renderer.shadowMap.needsUpdate = true; sujo = true; }, fundo(c, luzChao) { pintarFundo(c, luzChao); sujo = true; },
    destruir() { vivo = false; vigia.disconnect(); window.removeEventListener("keydown", desce); window.removeEventListener("keyup", sobe); if (luz) luz.soltar(); renderer.dispose(); } };
}
