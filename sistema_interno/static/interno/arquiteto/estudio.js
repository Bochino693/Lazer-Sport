/* ======================================================================
   O ESTÚDIO do Arquiteto 3D: o brinquedo (ou a sala) sozinho num fundo
   branco, com a sombra no chão, para as folhas de apresentação no formato
   da casa (folhas-casa.js), a ficha do projeto no site e as pranchas.

     const s = criarEstudio(palco)
     const f = s.fotografar(grupos, { vista: "persp", giro, inclinacao, w, h })
     (cortar: a caixa em planta { x0, x1, z0, z1 } de onde nada passa)
     f = { tela (canvas), em(p) -> [x, y] em px, porMetro (nas vistas retas) }

   Vistas: "persp" (a lente longa, que não entorta o brinquedo), "frente",
   "fundo", "esq", "dir" e "topo" (retas, na escala: a cota bate no pixel).
   ====================================================================== */
const RAD = Math.PI / 180;
export function criarEstudio(palco) {
  const { T, renderer, cena, luz, mundo } = palco, chao = new T.Mesh(new T.PlaneGeometry(1, 1), new T.ShadowMaterial({ opacity: 0.26, color: "#26324a" })); chao.rotation.x = -Math.PI / 2; chao.receiveShadow = true; chao.position.y = -0.004;
  const lente = new T.PerspectiveCamera(24, 1, 0.1, 400), reta = new T.OrthographicCamera(-1, 1, 1, -1, 0.1, 400), v = new T.Vector3();
  /** A caixa de tudo o que vai na foto. */
  function caixaDe(grupos) { const c = new T.Box3(); for (const g of grupos) { g.updateMatrixWorld(true); c.expandByObject(g); } return c; }
  function fotografar(grupos, { vista = "persp", giro = 28, inclinacao = 22, w = 1600, h = 1000, folga = 1.06, caixa = null, fundo = "#ffffff", chao: comChao = true, escuro = false, olhar = null, cortar = null, vivo = 1.02 } = {}) {
    const c = caixa || caixaDe(grupos), t = c.getSize(new T.Vector3()), m = c.getCenter(new T.Vector3()), antes = { mundo: mundo.children.map((x) => [x, x.visible]), soltos: cena.children.filter((x) => x !== mundo && x.isMesh || x === palco.ajudas).map((x) => [x, x.visible]), fundo: cena.background.clone(), pr: renderer.getPixelRatio(), pai: grupos.map((g) => g.parent) };
    for (const [x] of antes.mundo) x.visible = grupos.includes(x); for (const [x] of antes.soltos) x.visible = false; for (const g of grupos) { if (!g.parent) mundo.add(g); g.visible = true; } if (comChao) { chao.scale.setScalar(Math.max(t.x, t.z) * 6 + 10); chao.position.x = m.x; chao.position.z = m.z; cena.add(chao); }
    cena.background.set(fundo); const pad = 0.6; palco.iluminar({ x0: c.min.x - pad, x1: c.max.x + pad, z0: c.min.z - pad, z1: c.max.z + pad }, { escuro, estudio: true }); const U = luz && luz.acabamento, V = luz ? { vinheta: luz.semVinheta, branco: U.branco.value, contraste: U.contraste.value, vivo: U.vivo.value, brilho: luz.bloom.strength } : null; if (luz) { luz.semVinheta = true; U.branco.value = BRANCO; U.contraste.value = 0.98; U.vivo.value = vivo; luz.bloom.strength = 0.05; }
    let cam, porMetro = 0;
    if (vista === "persp") {
      const g = giro * RAD, i = inclinacao * RAD, dir = new T.Vector3(Math.sin(g) * Math.cos(i), Math.sin(i), Math.cos(g) * Math.cos(i)), alvo = olhar ? new T.Vector3(...olhar) : m.clone(); cam = lente; cam.aspect = w / h; cam.updateProjectionMatrix(); const ty = Math.tan((cam.fov * RAD) / 2) / folga, tx = ty * cam.aspect, cantos = []; for (const x of [c.min.x, c.max.x]) for (const y of [c.min.y, c.max.y]) for (const z of [c.min.z, c.max.z]) cantos.push(new T.Vector3(x, y, z));
      // o alvo vai para o meio do que se vê e a distância é a menor em que tudo cabe
      for (let volta = 0; volta < 6; volta++) { let D = 0.5; const lx = new T.Vector3(Math.cos(g), 0, -Math.sin(g)), ly = new T.Vector3().crossVectors(dir, lx); for (const p of cantos) { v.copy(p).sub(alvo); const a = v.dot(lx), b = v.dot(ly), f = v.dot(dir); D = Math.max(D, Math.abs(a) / tx + f, Math.abs(b) / ty + f); } cam.position.copy(alvo).addScaledVector(dir, D); cam.lookAt(alvo); cam.updateMatrixWorld(true); if (olhar) break; let x0 = 9, x1 = -9, y0 = 9, y1 = -9; for (const p of cantos) { v.copy(p).project(cam); x0 = Math.min(x0, v.x); x1 = Math.max(x1, v.x); y0 = Math.min(y0, v.y); y1 = Math.max(y1, v.y); } alvo.addScaledVector(lx, ((x0 + x1) / 2) * tx * folga * D).addScaledVector(ly, ((y0 + y1) / 2) * ty * folga * D); }
    } else {
      const topo = vista === "topo", ladoX = vista === "esq" || vista === "dir", L = ladoX ? t.z : t.x, A = topo ? t.z : t.y; porMetro = Math.min(w / (L * folga), h / (A * folga)); cam = reta; cam.left = -w / porMetro / 2; cam.right = -cam.left; cam.top = h / porMetro / 2; cam.bottom = -cam.top; const D = Math.hypot(t.x, t.y, t.z) + 5, d = { frente: [0, 0, 1], fundo: [0, 0, -1], dir: [1, 0, 0], esq: [-1, 0, 0], topo: [0, 1, 0] }[vista]; cam.up.set(0, topo ? 0 : 1, topo ? -1 : 0); cam.position.set(m.x + d[0] * D, m.y + d[1] * D, m.z + d[2] * D); cam.near = 0.1; cam.far = D * 3; cam.lookAt(m); cam.updateProjectionMatrix(); cam.updateMatrixWorld(true);
    }
    renderer.clippingPlanes = cortar ? [new T.Plane(new T.Vector3(1, 0, 0), -cortar.x0), new T.Plane(new T.Vector3(-1, 0, 0), cortar.x1), new T.Plane(new T.Vector3(0, 0, 1), -cortar.z0), new T.Plane(new T.Vector3(0, 0, -1), cortar.z1)] : [];
    const k = palco.folego && palco.folego.leve ? Math.min(1, 1400 / Math.max(w, h)) : 1, lw = Math.round(w * k), lh = Math.round(h * k); /* no celular a foto sai menor e é ampliada: a de tamanho cheio não cabe na memória dele */
    renderer.setPixelRatio(1); renderer.setSize(lw, lh, false); renderer.shadowMap.needsUpdate = true; luz.tamanho(lw, lh, 1); luz.desenhar(cam, 2); const perdeu = renderer.getContext().isContextLost();
    const tela = document.createElement("canvas"); tela.width = w; tela.height = h; tela.getContext("2d").drawImage(renderer.domElement, 0, 0, w, h); const vp = new T.Matrix4().multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse), em = (p) => { v.set(p[0], p[1], p[2]).applyMatrix4(vp); return [((v.x + 1) / 2) * w, ((1 - v.y) / 2) * h]; };
    // tudo de volta como estava
    renderer.clippingPlanes = [];    cena.remove(chao); cena.background.copy(antes.fundo); grupos.forEach((g, i) => { if (!antes.pai[i]) mundo.remove(g); }); for (const [x, s] of [...antes.mundo, ...antes.soltos]) x.visible = s; if (luz) { luz.semVinheta = V.vinheta; U.branco.value = V.branco; U.contraste.value = V.contraste; U.vivo.value = V.vivo; luz.bloom.strength = V.brilho; } renderer.setPixelRatio(antes.pr); palco.tamanho(); palco.reacender(); renderer.shadowMap.needsUpdate = true; if (perdeu) throw Object.assign(new Error("O 3D caiu no meio da foto. Tente de novo."), { caiu: true });
    return { tela, em, porMetro, caixa: c, w, h };
  }
  return { fotografar, caixaDe };
}
/**
 * De onde fotografar o objeto `o` sem nada na frente: { giro, inclinacao }. Olha de alguns lados e alturas, liga a câmera a pontos da
 * frente do objeto e conta quantas linhas batem na caixa de outro. Vence o lado mais livre; empate, o mais perto do jeito preferido.
 */
export function vistaLivre(o, objetos, { giro = 0.32, inclinacao = 0.16, longe = 9 } = {}) {
  const outros = objetos.filter((q) => q !== o && q.id !== o.id && q.w && q.d).map((q) => ({ x: q.x, z: q.z, s: Math.sin((q.r || 0) * RAD), c: Math.cos((q.r || 0) * RAD), a: q.w / 2, b: q.d / 2, y0: q.y || 0, y1: (q.y || 0) + (q.h || 2) })), r0 = (o.r || 0) * RAD, s0 = Math.sin(r0), c0 = Math.cos(r0), pts = [-0.42, -0.15, 0.15, 0.42].flatMap((a) => [0.12, 0.45, 0.8].map((h) => [o.x + a * o.w * c0 + (o.d / 2) * s0, (o.y || 0) + h * (o.h || 2), o.z - a * o.w * s0 + (o.d / 2) * c0]));
  /** O pedaço de reta de p a p + v entra na caixa q? */
  const bate = (q, p, v) => { const dx = p[0] - q.x, dz = p[2] - q.z, P = [dx * q.c - dz * q.s, p[1], dx * q.s + dz * q.c], V = [v[0] * q.c - v[2] * q.s, v[1], v[0] * q.s + v[2] * q.c]; let t0 = 0.02, t1 = 1; for (const [k, m, n] of [[0, -q.a, q.a], [1, q.y0, q.y1], [2, -q.b, q.b]]) { if (Math.abs(V[k]) < 1e-6) { if (P[k] < m || P[k] > n) return false; continue; } const a = (m - P[k]) / V[k], b = (n - P[k]) / V[k]; t0 = Math.max(t0, Math.min(a, b)); t1 = Math.min(t1, Math.max(a, b)); if (t0 > t1) return false; } return true; };
  let melhor = null; for (const i of [inclinacao, 0.32, 0.5, 0.72]) for (const g of [giro, -giro, 0, 0.62, -0.62, 0.95, -0.95]) { const G = r0 + g, v = [Math.sin(G) * Math.cos(i) * longe, Math.sin(i) * longe, Math.cos(G) * Math.cos(i) * longe], tapado = pts.filter((p) => outros.some((q) => bate(q, p, v))).length / pts.length, nota = tapado * 3 + Math.abs(i - inclinacao) * 0.8 + Math.abs(Math.abs(g) - Math.abs(giro)) * 0.3 + (g === giro ? 0 : 0.02); if (!melhor || nota < melhor.nota) melhor = { giro: G, inclinacao: i, nota, tapado }; }
  return melhor;
}
/** O branco do fundo depois do tom e do acabamento: dividindo por ele, o papel fica branco de verdade. */
const BRANCO = 0.94;
