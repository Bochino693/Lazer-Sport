// O que os brinquedões feitos da FOTO do produto (o Modelo 1 e o Kid Play)
// dividem: as peças de playground e o acabamento do .glb.
//
//  * tubos com a bola em cada encontro, espuma de quina redonda, placas,
//    rede de losangos, tela de proteção, tobogã em espiral de gomos, escada
//    de espuma, arco de entrada e bolinhas em meia esfera (só o que se vê);
//  * o objeto junta tudo por material (uma malha por cor), centraliza,
//    assenta no chão e exporta com as pinturas em JPEG (as redes em PNG).
//
// Coordenadas em METROS: x para a direita, y para cima, z para a frente.
import * as THREE from "three";
import { RoomEnvironment } from "/vendor/three/RoomEnvironment.js";
import { GLTFExporter } from "three/examples/jsm/exporters/GLTFExporter.js";
import { mergeGeometries, mergeVertices } from "three/examples/jsm/utils/BufferGeometryUtils.js";

export const PI = Math.PI;
export const V = (x, y, z) => new THREE.Vector3(x, y, z);

export function criarObra(nomeRaiz) {
  const pecas = new Map(); // nome -> { material, geometrias }
  const material = (nome, opcoes = {}) => { if (!pecas.has(nome)) pecas.set(nome, { material: new THREE.MeshStandardMaterial({ name: nome, roughness: 0.5, metalness: 0, ...opcoes }), geometrias: [] }); return nome; };
  const por = (nome, g, m) => { if (m) g.applyMatrix4(m); pecas.get(nome).geometrias.push(g); return g; };
  const mover = (x, y, z) => new THREE.Matrix4().makeTranslation(x, y, z);

  /** Uma pintura feita no canvas: `jpg` para as grandes (sem transparência). */
  function tela(w, h, pintar, { repete = false, jpg = false } = {}) {
    const c = document.createElement("canvas"); c.width = w; c.height = h; pintar(c.getContext("2d"), w, h);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; if (repete) t.wrapS = t.wrapT = THREE.RepeatWrapping; if (jpg) t.userData.mimeType = "image/jpeg"; return t;
  }

  /* ---------------------------------------------------------------- as formas simples */
  const caixa = (nome, x0, x1, y0, y1, z0, z1) => por(nome, new THREE.BoxGeometry(Math.abs(x1 - x0), Math.abs(y1 - y0), Math.abs(z1 - z0)), mover((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2));
  /** A espuma: a caixa de quinas roliças (raio r), deitada no lugar ou levada por uma matriz. */
  function espuma(nome, l, a, p, m, r = 0.02) {
    const X = l / 2 - r, Z = p / 2 - r, s = new THREE.Shape(); s.moveTo(-X, -Z); s.lineTo(X, -Z); s.lineTo(X, Z); s.lineTo(-X, Z); s.closePath();
    const g = new THREE.ExtrudeGeometry(s, { depth: a - 2 * r, bevelEnabled: true, bevelSize: r, bevelThickness: r, bevelSegments: 2, curveSegments: 3 }); g.rotateX(-PI / 2); g.translate(0, r, 0); return por(nome, g, m);
  }
  const almofada = (nome, x0, x1, y0, y1, z0, z1, r = 0.02) => espuma(nome, x1 - x0, y1 - y0, z1 - z0, mover((x0 + x1) / 2, y0, (z0 + z1) / 2), r);
  /** Uma placa deitada: o contorno [[x, z]] visto de cima, de y0 a y0 + e. */
  function laje(nome, pts, y0, e, furos = []) { const f = (l) => l.map(([x, z]) => new THREE.Vector2(x, -z)), s = new THREE.Shape(f(pts)); furos.forEach((h) => s.holes.push(new THREE.Path(f(h)))); const g = new THREE.ExtrudeGeometry(s, { depth: e, bevelEnabled: false, curveSegments: 6 }); g.rotateX(-PI / 2); return por(nome, g, mover(0, y0, 0)); }
  /** Um painel de quatro cantos (de baixo à esquerda, em volta), com a pintura `uv` = [u0, v0, u1, v1] (v para cima). */
  function quadro(nome, a, b, c, d, uv = [0, 0, 1, 1]) { const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute([...a, ...b, ...c, ...a, ...c, ...d], 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute([uv[0], uv[1], uv[2], uv[1], uv[2], uv[3], uv[0], uv[1], uv[2], uv[3], uv[0], uv[3]], 2)); g.computeVertexNormals(); return por(nome, g); }
  /** A rede em pé, esticada entre quatro cantos: a trama repete a cada `passo` metros, contada no chão e na altura (rede cortada em rampa não entorta o losango). */
  function rede(nome, a, b, c, d, passo = 0.1) { const g = quadro(nome, a, b, c, d), p = g.attributes.position, u = g.attributes.uv; for (let i = 0; i < p.count; i++) u.setXY(i, Math.hypot(p.getX(i) - a[0], p.getZ(i) - a[2]) / passo, p.getY(i) / passo); return g; }
  function cilindro(nome, a, b, r, { lados = 12, r2 = r, aberto = false } = {}) { const p = V(...a), q = V(...b), d = q.clone().sub(p), g = new THREE.CylinderGeometry(r2, r, d.length(), lados, 1, aberto); return por(nome, g, new THREE.Matrix4().compose(p.clone().add(q).multiplyScalar(0.5), new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), d.normalize()), V(1, 1, 1))); }
  const esfera = (nome, p, r, w = 12, h = 8) => por(nome, new THREE.SphereGeometry(r, w, h), mover(...p));
  /** O perfil girado em volta do eixo y: [[raio, y]]. */
  const torno = (nome, pts, p, seg = 20) => por(nome, new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(Math.max(1e-4, r), y)), seg), mover(...p));
  /** O tubo redondo que passa pelos pontos (o arco, o aro, a corda). */
  function fio(nome, pts, r, { seg = pts.length * 3, lados = 8, fecha = false, reto = false } = {}) { const l = pts.map((p) => V(...p)), c = reto ? new THREE.CurvePath() : new THREE.CatmullRomCurve3(l, fecha, "centripetal"); if (reto) for (let i = 1; i < l.length; i++) c.add(new THREE.LineCurve3(l[i - 1], l[i])); return por(nome, new THREE.TubeGeometry(c, seg, r, lados, fecha)); }

  /* ---------------------------------------------------------------- a estrutura de tubos */
  /** Os tubos de uma cor e raio, com a bola em cada encontro (uma só por ponto; no chão a coluna termina reta). */
  function tubos(nome, r, lados = 12) {
    const juntas = new Map(), marca = (p) => { if (p[1] > r * 0.8) juntas.set(p.map((v) => Math.round(v * 200)).join(), p); };
    const T = (a, b) => { cilindro(nome, a, b, r, { lados, aberto: true }); marca(a); marca(b); };
    T.fechar = () => { for (const p of juntas.values()) esfera(nome, p, r * 1.02, lados, 8); juntas.clear(); }; return T;
  }
  /** O arco de entrada: dois pés e a meia volta em cima. */
  const arco = (nome, x, y, z, meia, alto, r) => fio(nome, [[x - meia, y, z], [x - meia, y + (alto - meia) * 0.5, z], [x - meia, y + alto - meia, z], ...Array.from({ length: 9 }, (_, i) => { const t = PI - ((i + 1) * PI) / 10; return [x + Math.cos(t) * meia, y + alto - meia + Math.sin(t) * meia, z]; }), [x + meia, y + alto - meia, z], [x + meia, y + (alto - meia) * 0.5, z], [x + meia, y, z]], r, { seg: 40, lados: 10 });
  /** A escada de espuma: `n` degraus encostados em z0, saindo para a frente. */
  function escada(nome, x0, x1, z0, alto, passo, n = 2) { for (let i = 0; i < n; i++) almofada(nome, x0, x1, (alto / n) * (n - 1 - i) + (i === n - 1 ? 0 : 0.001), (alto / n) * (n - i), z0 + (i ? passo * i - 0.012 : 0), z0 + passo * (i + 1), 0.014); }

  /* ---------------------------------------------------------------- o tobogã de tubo */
  /**
   * O tobogã de tubo fechado por um caminho de pontos: `gomos` cores (nomes de material) que se alternam,
   * com o anel da emenda em cada troca. A parede é aberta nas pontas (dá para ver por dentro).
   */
  function toboga(caminho, r, gomos, { seg = 60, lados = 20, anel = gomos[0], e = 0.012 } = {}) {
    const C = new THREE.CatmullRomCurve3(caminho.map((p) => V(...p)), false, "centripetal"), P = C.getSpacedPoints(seg), t0 = P.map((_, i) => P[Math.min(seg, i + 1)].clone().sub(P[Math.max(0, i - 1)]).normalize()), n = gomos.length;
    // o quadro anda junto do caminho com a vertical do mundo: a emenda dos gomos fica sempre em pé
    const quadroDe = (i) => { const t = t0[i], l = V(0, 1, 0).cross(t); if (l.length() < 1e-3) l.set(1, 0, 0); l.normalize(); return [l, t.clone().cross(l).normalize()]; };
    const aro = (i, R) => { const [a, b] = quadroDe(i); return Array.from({ length: lados + 1 }, (_, k) => { const q = (k / lados) * 2 * PI, d = a.clone().multiplyScalar(Math.cos(q)).addScaledVector(b, Math.sin(q)); return [P[i].clone().addScaledVector(d, R), d]; }); };
    const faixa = (nome, i0, i1, R, dentro) => { const pos = [], nor = [], ind = []; for (let i = i0; i <= i1; i++) { aro(i, R).forEach(([p, d]) => { pos.push(...p); nor.push(...(dentro ? d.clone().negate() : d)); }); if (i > i0) for (let k = 0; k < lados; k++) { const a = (i - i0 - 1) * (lados + 1) + k, b = a + lados + 1; ind.push(...(dentro ? [a, b, a + 1, a + 1, b, b + 1] : [a, a + 1, b, a + 1, b + 1, b])); } } const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3)); g.setIndex(ind); por(nome, g); };
    for (let j = 0; j < n; j++) { const i0 = Math.round((seg * j) / n), i1 = Math.round((seg * (j + 1)) / n); faixa(gomos[j], i0, i1, r, false); faixa(gomos[j], i0, i1, r - e, true); }
    // o anel das emendas e das duas pontas: uma argola fina, que também fecha a espessura da parede
    for (let j = 0; j <= n; j++) { const i = Math.round((seg * j) / n), g = new THREE.TorusGeometry(r - e / 2 + (j && j < n ? e * 0.5 : 0), e * 0.85, 6, lados + 4); por(j === n ? gomos[n - 1] : anel === gomos[0] ? gomos[Math.min(n - 1, j)] : anel, g, new THREE.Matrix4().compose(P[i], new THREE.Quaternion().setFromUnitVectors(V(0, 0, 1), t0[i]), V(1, 1, 1))); }
    return { pontos: P, fim: P[seg], sai: t0[seg] };
  }
  /** O caminho em espiral: centro (x, z), raio R, do ângulo g0 ao g1 (graus, 0 = +z, 90 = +x), da altura y0 à y1. */
  const espiral = (x, z, R, g0, g1, y0, y1, n = 14) => Array.from({ length: n + 1 }, (_, i) => { const f = i / n, t = ((g0 + (g1 - g0) * f) * PI) / 180; return [x + Math.sin(t) * R, y0 + (y1 - y0) * f, z + Math.cos(t) * R]; });

  /** As bolinhas da piscina: a camada de cima, em fileiras desencontradas, uma cor por fileira na diagonal. */
  function bolinhas(nomes, x0, x1, z0, z1, y, r) {
    const passo = r * 2.02, nx = Math.floor((x1 - x0) / passo), nz = Math.floor((z1 - z0) / (passo * 0.93)), base = new THREE.SphereGeometry(r, 9, 5, 0, 2 * PI, 0, PI * 0.56), sorte = (i, j) => { const s = Math.sin(i * 127.1 + j * 311.7) * 43758.5453; return s - Math.floor(s); };
    for (let j = 0; j < nz; j++) for (let i = 0; i < nx - (j % 2); i++) { const g = base.clone(), s = sorte(i, j); por(nomes[(i + (j >> 1) * 2 + (j % 2 ? 1 : 0)) % nomes.length], g, mover(x0 + ((x1 - x0) - nx * passo) / 2 + (i + 0.5 + (j % 2) * 0.5) * passo, y - r * 0.55 + s * 0.012, z0 + ((z1 - z0) - nz * passo * 0.93) / 2 + (j + 0.5) * passo * 0.93)); }
  }

  /* ---------------------------------------------------------------- o fim: junta, centraliza e mostra */
  function terminar({ largura = 1600, altura = 1000 } = {}) {
    const raiz = new THREE.Group(); raiz.name = nomeRaiz;
    for (const [nome, { material: mat, geometrias }] of pecas) {
      if (!geometrias.length) continue;
      const l = geometrias.map((g) => { const h = g.index ? g.toNonIndexed() : g; if (!h.attributes.uv) h.setAttribute("uv", new THREE.Float32BufferAttribute(new Float32Array(h.attributes.position.count * 2), 2)); if (!h.attributes.normal) h.computeVertexNormals(); if (!mat.map) h.attributes.uv.array.fill(0); for (const k of Object.keys(h.attributes)) if (!["position", "normal", "uv"].includes(k)) h.deleteAttribute(k); h.clearGroups(); return h; });
      const m = new THREE.Mesh(mergeVertices(mergeGeometries(l, false), 1e-5), mat); m.name = nome; raiz.add(m);
    }
    const b = new THREE.Box3().setFromObject(raiz), c = b.getCenter(V(0, 0, 0)), t = b.getSize(V(0, 0, 0)); raiz.children.forEach((m) => m.geometry.translate(-c.x, -b.min.y, -c.z));
    window.medidas = [t.x, t.y, t.z].map((v) => +v.toFixed(4)); window.centro = [c.x, b.min.y, c.z]; window.triangulos = raiz.children.reduce((s, m) => s + m.geometry.index.count / 3, 0); window.malhas = raiz.children.length;
    // as vistas de conferência: a luz de ambiente dos visores do site e um sol com sombra macia
    const cena = new THREE.Scene(), R = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true }); cena.add(raiz); R.setSize(largura, altura); R.outputColorSpace = THREE.SRGBColorSpace; R.toneMapping = THREE.NeutralToneMapping; R.shadowMap.enabled = true; R.shadowMap.type = THREE.PCFSoftShadowMap; document.body.append(R.domElement);
    cena.environment = new THREE.PMREMGenerator(R).fromScene(new RoomEnvironment(), 0.04).texture; cena.environmentIntensity = 0.62;
    const sol = new THREE.DirectionalLight("#ffffff", 1.35); sol.position.set(-3, 9, 6); sol.castShadow = true; sol.shadow.mapSize.set(2048, 2048); Object.assign(sol.shadow.camera, { left: -6, right: 6, top: 6, bottom: -6, near: 1, far: 30 }); sol.shadow.bias = -0.0004; sol.shadow.radius = 4; cena.add(sol);
    raiz.traverse((o) => { if (o.isMesh) { o.castShadow = !/rede|tela|led/.test(o.name); o.receiveShadow = true; } });
    const chao = new THREE.Mesh(new THREE.PlaneGeometry(40, 40), new THREE.ShadowMaterial({ opacity: 0.28 })); chao.rotation.x = -PI / 2; chao.receiveShadow = true; cena.add(chao);
    const cam = new THREE.PerspectiveCamera(34, largura / altura, 0.05, 100);
    window.ver = (x, y, z, alvo = [0, 1, 0], fundo = "#e9edf3", fov = 34) => { cena.background = new THREE.Color(fundo); cam.fov = fov; cam.updateProjectionMatrix(); cam.position.set(x, y, z); cam.lookAt(...alvo); R.render(cena, cam); return R.domElement.toDataURL("image/jpeg", 0.92); };
    /** A foto do cadastro: a última vista recortada no objeto, 1600 × 1000, em .webp. */
    window.recortar = (margem = 0.05, q = 0.86) => {
      const s = R.domElement, c1 = document.createElement("canvas"); c1.width = s.width; c1.height = s.height; const g = c1.getContext("2d"); g.drawImage(s, 0, 0); const px = g.getImageData(0, 0, s.width, s.height).data, f = [px[0], px[1], px[2]]; let x0 = s.width, y0 = s.height, x1 = 0, y1 = 0;
      for (let y = 0; y < s.height; y++) for (let x = 0; x < s.width; x++) { const i = (y * s.width + x) * 4; if (Math.abs(px[i] - f[0]) + Math.abs(px[i + 1] - f[1]) + Math.abs(px[i + 2] - f[2]) > 18) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); } }
      let w = (x1 - x0) * (1 + 2 * margem), h = (y1 - y0) * (1 + 2 * margem); if (w / h > 1.6) h = w / 1.6; else w = h * 1.6; const c2 = document.createElement("canvas"); c2.width = 1600; c2.height = 1000; const d = c2.getContext("2d"); d.fillStyle = `rgb(${f})`; d.fillRect(0, 0, 1600, 1000); d.imageSmoothingQuality = "high"; d.drawImage(s, (x0 + x1 - w) / 2, (y0 + y1 - h) / 2, w, h, 0, 0, 1600, 1000); return c2.toDataURL("image/webp", q);
    };
    window.exportar = async () => { const antes = HTMLCanvasElement.prototype.toBlob; HTMLCanvasElement.prototype.toBlob = function (f, t2, q) { return antes.call(this, f, t2, t2 === "image/jpeg" ? 0.86 : q); }; try { const u = new Uint8Array(await new GLTFExporter().parseAsync(raiz, { binary: true })); let s = ""; for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode.apply(null, u.subarray(i, i + 0x8000)); return btoa(s); } finally { HTMLCanvasElement.prototype.toBlob = antes; } };
    window.fundoDaVista = "#e9edf3"; window.pronto = true; return raiz;
  }
  return { pecas, material, por, mover, tela, caixa, espuma, almofada, laje, quadro, rede, cilindro, esfera, torno, fio, tubos, arco, escada, toboga, espiral, bolinhas, terminar };
}
