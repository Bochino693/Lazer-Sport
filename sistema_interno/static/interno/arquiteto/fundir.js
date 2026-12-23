/* ======================================================================
   UM DESENHO SÓ POR BRINQUEDO.

   Cada malha é uma ordem para a placa de vídeo, e um mundo de bolinhas tinha
   mais de duzentas: uma por cor, brilho e acabamento. Aqui tudo o que é cor
   lisa vira UMA malha: a cor, a rugosidade, o metal e a luz de cada peça vão
   guardados nos próprios pontos, e um material só pinta tudo.

   Fica de fora o que tem imagem, rede ou vidro, o que pisca e o que corre
   (vida.js mexe no material deles). O que gira ou balança é fundido dentro do
   grupo dele, e continua se mexendo.
   ====================================================================== */
const LUZ_MAIOR = 8, PEDACO = 64;

export function criarFundidor(T) {
  const feitos = new Map();
  /** O material de todos: branco na ficha, pintado ponto a ponto. */
  function material(side) {
    if (feitos.has(side)) return feitos.get(side); const m = new T.MeshStandardMaterial({ color: "#ffffff", roughness: 1, metalness: 1, side, name: "fundido" }); m.userData.fundido = true;
    m.onBeforeCompile = (s) => {
      s.vertexShader = s.vertexShader.replace("#include <common>", "#include <common>\nattribute vec4 tinta; attribute vec4 brasa; varying vec4 vTinta; varying vec4 vBrasa;").replace("#include <begin_vertex>", `#include <begin_vertex>\nvTinta = vec4(tinta.rgb * tinta.rgb, tinta.a); vBrasa = vec4(brasa.rgb * brasa.rgb * ${LUZ_MAIOR.toFixed(1)}, brasa.a);`);
      s.fragmentShader = s.fragmentShader.replace("#include <common>", "#include <common>\nvarying vec4 vTinta; varying vec4 vBrasa;").replace("#include <color_fragment>", "diffuseColor.rgb = vTinta.rgb;").replace("#include <roughnessmap_fragment>", "float roughnessFactor = vTinta.a;").replace("#include <metalnessmap_fragment>", "float metalnessFactor = vBrasa.a;").replace("#include <emissivemap_fragment>", "totalEmissiveRadiance = vBrasa.rgb;");
    }; m.customProgramCacheKey = () => "fundido"; feitos.set(side, m); return m;
  }
  const IMAGENS = ["map", "alphaMap", "normalMap", "bumpMap", "roughnessMap", "metalnessMap", "emissiveMap", "aoMap", "lightMap", "envMap", "displacementMap"];
  const liso = (m) => m && m.isMeshStandardMaterial && !m.isMeshPhysicalMaterial && !m.userData.fundido && !m.transparent && m.opacity === 1 && !m.alphaTest && !m.polygonOffset && !m.flatShading && !m.wireframe && !m.vertexColors && m.depthTest && m.depthWrite && m.visible && m.toneMapped && IMAGENS.every((k) => !m[k]) && m.onBeforeCompile === T.Material.prototype.onBeforeCompile;
  const serve = (m) => m.isMesh && !m.isInstancedMesh && !m.isSkinnedMesh && m.visible && !m.children.length && !m.renderOrder && !Array.isArray(m.material) && liso(m.material) && Object.keys(m.userData).length === 0 && m.geometry.attributes.normal;
  const byte = (v) => Math.max(0, Math.min(255, Math.round(v * 255)));

  function juntas(l, side, sombra) {
    let n = 0; for (const m of l) n += m.geometry.index ? m.geometry.index.count : m.geometry.attributes.position.count; const pos = new Float32Array(n * 3), nor = new Int8Array(n * 4), tinta = new Uint8Array(n * 4), brasa = new Uint8Array(n * 4), v = new T.Vector3(), nm = new T.Matrix3(); let k = 0;
    for (const m of l) {
      m.updateMatrix(); const g = m.geometry, P = g.attributes.position, N = g.attributes.normal, ind = g.index, mat = m.material, c = mat.color, e = mat.emissive, f = mat.emissiveIntensity, t = [byte(Math.sqrt(c.r)), byte(Math.sqrt(c.g)), byte(Math.sqrt(c.b)), byte(mat.roughness)], b = [byte(Math.sqrt((e.r * f) / LUZ_MAIOR)), byte(Math.sqrt((e.g * f) / LUZ_MAIOR)), byte(Math.sqrt((e.b * f) / LUZ_MAIOR)), byte(mat.metalness)], q = ind ? ind.count : P.count, reta = m.matrix.equals(NADA); if (!reta) nm.getNormalMatrix(m.matrix);
      for (let i = 0; i < q; i++, k++) { const j = ind ? ind.getX(i) : i; v.fromBufferAttribute(P, j); if (!reta) v.applyMatrix4(m.matrix); pos[k * 3] = v.x; pos[k * 3 + 1] = v.y; pos[k * 3 + 2] = v.z; v.fromBufferAttribute(N, j); if (!reta) v.applyMatrix3(nm).normalize(); nor[k * 4] = Math.round(v.x * 127); nor[k * 4 + 1] = Math.round(v.y * 127); nor[k * 4 + 2] = Math.round(v.z * 127); tinta.set(t, k * 4); brasa.set(b, k * 4); }
    }
    const g = new T.BufferGeometry(); g.setAttribute("position", new T.BufferAttribute(pos, 3)); g.setAttribute("normal", new T.BufferAttribute(nor, 4, true)); g.setAttribute("tinta", new T.BufferAttribute(tinta, 4, true)); g.setAttribute("brasa", new T.BufferAttribute(brasa, 4, true));
    const m = new T.Mesh(g, material(side)); m.castShadow = sombra; m.receiveShadow = true; m.raycast = tocar; return m;
  }
  const NADA = new T.Matrix4(), inv = new T.Matrix4(), raio = new T.Ray(), esfera = new T.Sphere(), caixa = new T.Box3(), A = new T.Vector3(), B = new T.Vector3(), C = new T.Vector3(), onde = new T.Vector3();
  /** O toque numa malha com dezenas de milhares de triângulos: olha primeiro a caixa de cada punhado deles. */
  function tocar(rc, saida) {
    const g = this.geometry, p = g.attributes.position; if (!g.boundingSphere) g.computeBoundingSphere(); esfera.copy(g.boundingSphere).applyMatrix4(this.matrixWorld); if (!rc.ray.intersectsSphere(esfera)) return; raio.copy(rc.ray).applyMatrix4(inv.copy(this.matrixWorld).invert());
    if (!g.userData.punhados) { const l = [], a = p.array; for (let i = 0; i < p.count; i += PEDACO * 3) { const fim = Math.min(p.count, i + PEDACO * 3); let x0 = 1e9, y0 = 1e9, z0 = 1e9, x1 = -1e9, y1 = -1e9, z1 = -1e9; for (let k = i * 3; k < fim * 3; k += 3) { const x = a[k], y = a[k + 1], z = a[k + 2]; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; if (z < z0) z0 = z; if (z > z1) z1 = z; } l.push([x0, y0, z0, x1, y1, z1, i, fim]); } g.userData.punhados = l; }
    let melhor = Infinity, achou = null; const frente = this.material.side === T.FrontSide;
    for (const [x0, y0, z0, x1, y1, z1, i0, i1] of g.userData.punhados) { caixa.min.set(x0, y0, z0); caixa.max.set(x1, y1, z1); if (!raio.intersectsBox(caixa)) continue; for (let i = i0; i < i1; i += 3) { A.fromBufferAttribute(p, i); B.fromBufferAttribute(p, i + 1); C.fromBufferAttribute(p, i + 2); if (!raio.intersectTriangle(A, B, C, frente, onde)) continue; const d = onde.distanceToSquared(raio.origin); if (d < melhor) { melhor = d; achou = achou || new T.Vector3(); achou.copy(onde); } } }
    if (!achou) return; achou.applyMatrix4(this.matrixWorld); const d = rc.ray.origin.distanceTo(achou); if (d >= rc.near && d <= rc.far) saida.push({ distance: d, point: achou, object: this });
  }
  /** Funde o que dá dentro de `grupo` (e de cada parte que se mexe). Devolve quantas malhas sumiram. */
  function fundir(grupo) {
    let sumiu = 0; const olhar = (g) => {
      const v = g.userData.vida; if (v && (v.t === "pisca" || v.t === "corre")) return; const lotes = new Map();
      for (const m of [...g.children]) { if (serve(m)) { const k = m.material.side + "|" + m.castShadow; if (!lotes.has(k)) lotes.set(k, []); lotes.get(k).push(m); } else if (!m.isMesh && m.children.length) olhar(m); }
      for (const l of lotes.values()) { if (l.length < 2) continue; const m = juntas(l, l[0].material.side, l[0].castShadow); for (const q of l) { g.remove(q); q.geometry.dispose(); } g.add(m); sumiu += l.length - 1; }
    }; olhar(grupo); return sumiu;
  }
  return { fundir, material };
}
