/* ======================================================================
   OS ADESIVOS NO 3D: na parede (4 mm à frente), no piso e na face de um
   objeto; e a parede com foto ou textura no lugar do papel.

   Na face, o adesivo cola na peça de verdade: a malha vira um mapa de
   profundidade visto daquele lado (uma passada só, guardada) e o adesivo
   acompanha o caimento do painel, ou a curva, se for curvo.

   A tela de cada adesivo é feita uma vez no tamanho que ele tem na sala e
   fica guardada; quarenta deles pesam pouco. A foto da parede também: uma
   só, do tamanho que o aparelho aguenta, e não uma nova a cada desenho.
   A imagem que ainda não chegou deixa o lugar dela pronto e entra sozinha
   (pinturas.js); só some o adesivo da imagem que foi apagada. `.glb`, foto, folha e vídeo levam
   as malhas como estão.
   ====================================================================== */
import { telaDoAdesivo, proporcaoDe, temContorno, coresDaArte, BEIRA } from "./adesivos.js";
import { contornoDe, daParede, FACES, medidaDaFace } from "./adesivos-lugar.js";
import { TEXTURAS, telaDaTextura, coresDaTextura } from "./texturas.js";
import { tintasDe } from "./pincel.js";
import { folego } from "./folego.js";
import { novaTela, trocarImagem, buscarImagem, buscarFonte, registrar, expulsar } from "./pinturas.js";

const RAD = Math.PI / 180, NAFRENTE = 0.004, MAX_TELAS = 140, MAX_FOTOS = 12;
const PASSOS = [96, 160, 256, 384, 512, 768, 1024, 1536, 2048];
/** O maior lado da tela de um adesivo de `m` metros: uns 340 px por metro, sem passar de 1024 (2048 nos gigantes). */
export const pixelsDe = (m, celular = false) => { const teto = celular ? (folego.adesivo < 512 ? 512 : 768) : m > 4 ? 2048 : 1024; return PASSOS.find((p) => p >= Math.min(teto, m * (celular ? 240 : 340))) || teto; };

/** `op`: { imagens: id -> endereço ("" = apagada), aoMudar(), celular }. */
export function criarAdesivos3d(T, op = {}) {
  const telas = new Map(), fotos = new Map(), materiais = new Map(), mapas = new Map(), quadros = new Map(), semLetra = new Set(), aviso = () => op.aoMudar && op.aoMudar();
  let fonte = null, esperaLetra = null;
  /** Letreiro desenhado antes de a fonte chegar é refeito quando ela chega. */
  function esperarFonte() { if (fonte !== null || typeof document === "undefined" || !document.fonts) return; try { if (document.fonts.check("800 40px Poppins")) { fonte = true; return; } fonte = false; esperaLetra = buscarFonte("Poppins", 800).then((veio) => { fonte = true; if (veio) for (const e of semLetra) trocarImagem(e.t, e.faz()); semLetra.clear(); if (veio) aviso(); }).catch(() => {}); } catch { fonte = true; } }
  /** A imagem do projeto: `img` nula enquanto não chega (a busca insiste) e `apagada` quando ela não existe mais. */
  function imagemDe(id) { const k = String(id), url = (op.imagens && op.imagens(Number(id))) || "", v = fotos.get(k); if (v && v.url === url) return v; if (v && v.busca) v.busca.parar(); const e = { url, img: null, quem: new Set(), apagada: !url, busca: null }; fotos.set(k, e); if (url) e.busca = buscarImagem(url, (i) => { e.img = i; for (const f of e.quem) f(); e.quem.clear(); aviso(); }); return e; }
  /** A imagem foi apagada (ou não é para quem está vendo): o adesivo não aparece. A que só não chegou ainda guarda o lugar dela. */
  const sumiu = (a) => a.arte === "imagem" && imagemDe(a.imagem).apagada;
  function texturaDe(a, tema, maior) {
    const cores = coresDaArte(a.arte, tema, a.cores), k = [a.arte, cores.join(), a.arte === "texto" ? `${a.texto}|${a.letra}|${tema}` : "", a.imagem || "", a.arte === "imagem" ? (+a.prop || 1).toFixed(3) : "", temContorno(a) ? 1 : 0, a.espelho ? 1 : 0, maior].join("~"); let e = telas.get(k); if (e) { telas.delete(k); telas.set(k, e); return e.t; }
    esperarFonte(); const b = { ...a }, foto = a.arte === "imagem" ? imagemDe(a.imagem) : null, faz = () => telaDoAdesivo(b, tema, maior, { imagem: foto && foto.img, calado: true }), t = registrar(new T.CanvasTexture(faz())); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 8; e = { t, faz }; if (foto && !foto.img) foto.quem.add(() => trocarImagem(t, faz())); if (a.arte === "texto" && fonte === false) semLetra.add(e);
    telas.set(k, e); while (telas.size > MAX_TELAS) { const [k2, v] = telas.entries().next().value; telas.delete(k2); expulsar(v.t); for (const [m, q] of materiais) if (q.map === v.t) { q.dispose(); materiais.delete(m); } } return t;
  }
  /** `ordem`: quem vem depois na lista fica por cima. Sai antes das redes e dos vidros, que passam na frente. */
  function materialDe(a, tema, maior, ordem) { const map = texturaDe(a, tema, maior), k = map.uuid + "|" + ordem; let m = materiais.get(k); if (!m) { m = new T.MeshStandardMaterial({ map, transparent: true, alphaTest: 0.35, roughness: 0.6, metalness: 0, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2 - ordem * 2 }); if (a.letra === "neon" && a.arte === "texto") { m.emissive.set("#ffffff"); m.emissiveMap = map; m.emissiveIntensity = m.userData.luz = 0.9; } m.name = "adesivo"; materiais.set(k, m); } return m; }
  const caixaDe = (a) => { const p = proporcaoDe(a), b = 2 * BEIRA * Math.min(1, p); return [a.w * (1 + b), a.w * (p + b)]; };
  function malhaDe(a, tema, ordem, geo, marca) { const [w, h] = caixaDe(a), m = new T.Mesh(geo || new T.PlaneGeometry(w, h), materialDe(a, tema, pixelsDe(Math.max(w, h), op.celular), ordem)); m.renderOrder = -60 + ordem; m.receiveShadow = true; m.name = "adesivo"; m.userData.adesivo = { id: a.id, ...marca }; if (a.letra === "neon" && a.arte === "texto") m.userData.vida = { t: "pisca", seg: 3.2, min: 0.72, fase: ordem }; return m; }

  /* ------------------------------------------------ a sala */
  /** Os adesivos das paredes e do piso, em metros da sala. */
  function naSala(doc, sala) {
    const saida = [], am = doc.ambiente || {}; (am.paredes || []).forEach((p, i) => { const l = sala.lados[i]; if (!p || !p.adesivos || !l || l.tipo === "aberto") return; p.adesivos.forEach((a, n) => { if (sumiu(a)) return; const m = malhaDe(a, doc.tema, n, null, { onde: "parede", i }), [x, z] = daParede(l, a.x, NAFRENTE + n * 0.0004); m.position.set(x, a.y, z); m.rotation.set(0, l.r * RAD, -(a.giro || 0) * RAD); saida.push(m); }); });
    ((am.piso || {}).adesivos || []).forEach((a, n) => { if (sumiu(a)) return; const m = malhaDe(a, doc.tema, n, null, { onde: "piso" }); m.position.set(a.x, 0.003 + n * 0.0002, a.z ?? a.y ?? 0); m.rotation.set(-Math.PI / 2, 0, -(a.giro || 0) * RAD); saida.push(m); }); return saida;
  }
  /** A foto cortada na medida da parede, na cor dela enquanto não chega. Guardada: redesenhar a sala não leva a foto outra vez para a placa. */
  function quadroDe(foto, id, razao, cor) {
    const k = [id, foto.url, razao.toFixed(3), cor].join("|"); let t = quadros.get(k); if (t) { quadros.delete(k); quadros.set(k, t); return t; }
    const lisa = () => { const c = novaTela(4, 4), g = c.getContext("2d"); g.fillStyle = cor; g.fillRect(0, 0, 4, 4); return c; }, faz = () => { const i = foto.img, w = i.naturalWidth || i.width, a = i.naturalHeight || i.height, L = Math.min(w, a * razao), A = L / razao, q = Math.min(1, folego.mural / Math.max(L, A)), c = novaTela(L * q, A * q), g = c.getContext("2d"); g.fillStyle = cor; g.fillRect(0, 0, c.width, c.height); g.imageSmoothingQuality = "high"; g.drawImage(i, (w - L) / 2, (a - A) / 2, L, A, 0, 0, c.width, c.height); return c; };
    t = registrar(new T.CanvasTexture(foto.img ? faz() : lisa())); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 8; if (!foto.img) foto.quem.add(() => trocarImagem(t, faz())); quadros.set(k, t); while (quadros.size > MAX_FOTOS) { const [a, b] = quadros.entries().next().value; quadros.delete(a); expulsar(b); } return t;
  }
  /** O material da parede com foto ou textura; null = segue o papel ou a cor. */
  function parede(amb, i, L, pe, tema) {
    const p = (amb.paredes || [])[i] || {}; if (p.foto) { const e = imagemDe(p.foto); if (!e.apagada) return new T.MeshStandardMaterial({ map: quadroDe(e, p.foto, L / pe, amb.corDaParede(i)), roughness: 0.7 }); }
    const x = p.textura && TEXTURAS[p.textura]; if (!x) return null; const cs = coresDaTextura(p.textura, amb.corDaParede(i), p.cores, tintasDe(tema).v), k = [p.textura, cs.join(), p.escala || 1, L.toFixed(2), pe].join("|"); let t = mapas.get(k); if (!t) { t = registrar(new T.CanvasTexture(telaDaTextura(p.textura, cs))); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 8; t.wrapS = t.wrapT = T.RepeatWrapping; const m = x.m * (p.escala || 1); t.repeat.set(L / m, pe / m); mapas.set(k, t); while (mapas.size > 40) { const [a, b] = mapas.entries().next().value; mapas.delete(a); expulsar(b); } } return new T.MeshStandardMaterial({ map: t, roughness: x.rug ?? 0.75, metalness: (x.metal || 0) * 0.6 });
  }

  /* ------------------------------------------------ a face de um objeto */
  /** O plano de cada face no grupo do objeto: a origem (meio embaixo), a direita e o cima de quem olha, e a normal. */
  const planoDe = (o, face) => { const w = o.w / 2, d = o.d / 2, V = (x, y, z) => new T.Vector3(x, y, z); return { frente: [V(0, 0, d), V(1, 0, 0), V(0, 1, 0), V(0, 0, 1)], tras: [V(0, 0, -d), V(-1, 0, 0), V(0, 1, 0), V(0, 0, -1)], esq: [V(-w, 0, 0), V(0, 0, 1), V(0, 1, 0), V(-1, 0, 0)], dir: [V(w, 0, 0), V(0, 0, -1), V(0, 1, 0), V(1, 0, 0)], topo: [V(0, o.h || 1, d), V(1, 0, 0), V(0, 0, -1), V(0, 1, 0)] }[face]; };
  const relevos = new WeakMap();
  /** O relevo da face: para cada ponto, quanto a peça está atrás da caixa. NaN = não há nada ali. */
  function relevoDa(grupo, o, face) {
    let g = relevos.get(grupo); if (!g) relevos.set(grupo, (g = {})); if (g[face]) return g[face]; const [L, A] = medidaDaFace(o, face), n = 72, k = n / Math.max(L, A), nx = Math.max(4, Math.ceil(L * k)), ny = Math.max(4, Math.ceil(A * k)), z = new Float32Array(nx * ny).fill(Infinity), [org, dx, dy, dn] = planoDe(o, face), v = new T.Vector3(), q = new T.Matrix4(); grupo.updateMatrixWorld(true); const inv = new T.Matrix4().copy(grupo.matrixWorld).invert();
    grupo.traverse((m) => {
      if (!m.isMesh || m.userData.adesivo || m.userData.aviso || !m.geometry.attributes.position) return; const mt = Array.isArray(m.material) ? m.material[0] : m.material; if (!mt || mt.visible === false || (mt.transparent && (mt.opacity < 0.6 || mt.map || mt.alphaMap))) return; const pos = m.geometry.attributes.position, ix = m.geometry.index, vezes = m.isInstancedMesh ? m.count : 1, t = new Float32Array(pos.count * 3), im = new T.Matrix4();
      for (let c = 0; c < vezes; c++) {
        q.multiplyMatrices(inv, m.matrixWorld); if (m.isInstancedMesh) { m.getMatrixAt(c, im); q.multiply(im); } for (let i = 0; i < pos.count; i++) { v.fromBufferAttribute(pos, i).applyMatrix4(q).sub(org); t[i * 3] = (v.dot(dx) / L + 0.5) * nx - 0.5; t[i * 3 + 1] = (v.dot(dy) / A) * ny - 0.5; t[i * 3 + 2] = -v.dot(dn); }
        const total = ix ? ix.count : pos.count; for (let i = 0; i + 2 < total; i += 3) {
          const a = (ix ? ix.getX(i) : i) * 3, b = (ix ? ix.getX(i + 1) : i + 1) * 3, d = (ix ? ix.getX(i + 2) : i + 2) * 3, x0 = Math.max(0, Math.ceil(Math.min(t[a], t[b], t[d]) - 0.01)), x1 = Math.min(nx - 1, Math.floor(Math.max(t[a], t[b], t[d]) + 0.01)), y0 = Math.max(0, Math.ceil(Math.min(t[a + 1], t[b + 1], t[d + 1]) - 0.01)), y1 = Math.min(ny - 1, Math.floor(Math.max(t[a + 1], t[b + 1], t[d + 1]) + 0.01)); if (x1 < x0 || y1 < y0) continue;
          const det = (t[b + 1] - t[d + 1]) * (t[a] - t[d]) + (t[d] - t[b]) * (t[a + 1] - t[d + 1]); if (Math.abs(det) < 1e-9) continue;
          for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) { const u = ((t[b + 1] - t[d + 1]) * (x - t[d]) + (t[d] - t[b]) * (y - t[d + 1])) / det, w = ((t[d + 1] - t[a + 1]) * (x - t[d]) + (t[a] - t[d]) * (y - t[d + 1])) / det, r = 1 - u - w; if (u < -0.002 || w < -0.002 || r < -0.002) continue; const p = u * t[a + 2] + w * t[b + 2] + r * t[d + 2]; if (p < z[y * nx + x]) z[y * nx + x] = p; }
        }
      }
    });
    return (g[face] = { z, nx, ny, L, A });
  }
  const fundoEm = (r, x, y) => { const i = Math.round((x / r.L + 0.5) * r.nx - 0.5), j = Math.round((y / r.A) * r.ny - 0.5); if (i < 0 || j < 0 || i >= r.nx || j >= r.ny) return NaN; const v = r.z[j * r.nx + i]; return v < Infinity ? v : NaN; };
  /** O mesmo, entre um ponto e outro do mapa (na peça curva o adesivo segue a curva sem afundar nela). Só valem os que estão perto de `z`. */
  const fundoLiso = (r, x, y, z, longe) => { const px = (x / r.L + 0.5) * r.nx - 0.5, py = (y / r.A) * r.ny - 0.5, i = Math.floor(px), j = Math.floor(py); let soma = 0, peso = 0; for (const [a, b] of [[0, 0], [1, 0], [0, 1], [1, 1]]) { const u = i + a, v = j + b, q = (a ? px - i : 1 - px + i) * (b ? py - j : 1 - py + j); if (u < 0 || v < 0 || u >= r.nx || v >= r.ny || q < 1e-4) continue; const f = r.z[v * r.nx + u]; if (Math.abs(f - z) < longe) { soma += f * q; peso += q; } } return peso > 0 ? soma / peso : NaN; };
  /** Os pontos da peça debaixo do adesivo e o quanto ela é inteira ali: { pts, cheio (0 a 1), quebra (degraus entre vizinhos) }. */
  function debaixo(r, a, w, h, N = 11) {
    const c = Math.cos((a.giro || 0) * RAD), s = Math.sin((a.giro || 0) * RAD), g = [], pts = []; for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) { const p = (i / (N - 1) - 0.5) * w * 0.94, q = (j / (N - 1) - 0.5) * h * 0.94, x = p * c + q * s, y = -p * s + q * c, z = fundoEm(r, a.x + x, a.y + y); g.push(z); if (z === z) pts.push([x, y, z]); }
    let quebra = 0, pares = 0; const lim = 0.02 + (Math.max(w, h) / (N - 1)) * 1.5; for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) for (const [k, ok] of [[(i + 1) * N + j, i + 1 < N], [i * N + j + 1, j + 1 < N]]) if (ok) { pares++; if (!(Math.abs(g[i * N + j] - g[k]) < lim)) quebra++; }
    return { pts, cheio: pts.length / (N * N), quebra: quebra / pares };
  }
  /** Para escolher o lugar na face: 1 = chapa lisa e inteira atrás do adesivo, 0 = vão. */
  function apoioDe(o, grupo, face) { const r = relevoDa(grupo, o, face); return (a) => { const [w, h] = caixaDe(a), d = debaixo(r, a, w, h, 7); return Math.max(0, d.cheio - d.quebra * 2.2); }; }
  /** O plano que melhor encosta na peça debaixo do adesivo: { z0, bx, by (o caimento), resto }. */
  function encosto(r, a, w, h) {
    const { pts, quebra, cheio } = debaixo(r, a, w, h); if (pts.length < 12) return { z0: 0, bx: 0, by: 0, resto: 0, curvo: 0 };
    const med = pts.map((q) => q[2]).sort((x, y) => x - y)[Math.floor(pts.length * 0.42)]; let l = pts.filter((q) => Math.abs(q[2] - med) < Math.max(0.12, Math.max(w, h) * 0.75)), f = null;
    for (let volta = 0; volta < 3 && l.length > 8; volta++) { let sx = 0, sy = 0, sz = 0; for (const [x, y, z] of l) { sx += x; sy += y; sz += z; } const n = l.length, mx = sx / n, my = sy / n, mz = sz / n; let xx = 1e-9, xy = 0, yy = 1e-9, xz = 0, yz = 0; for (const [x, y, z] of l) { xx += (x - mx) ** 2; yy += (y - my) ** 2; xy += (x - mx) * (y - my); xz += (x - mx) * (z - mz); yz += (y - my) * (z - mz); } const d = xx * yy - xy * xy || 1e-9, bx = (xz * yy - yz * xy) / d, by = (yz * xx - xz * xy) / d; f = { z0: mz - bx * mx - by * my, bx, by }; const e = l.map((q) => Math.abs(q[2] - f.z0 - bx * q[0] - by * q[1])), lim = Math.max(0.012, [...e].sort((x, y) => x - y)[Math.floor(e.length * 0.72)] * 1.6); if (volta < 2) l = l.filter((_, i) => e[i] <= lim); }
    if (!f) return { z0: med, bx: 0, by: 0, resto: 0, curvo: 0 }; const lim = 1.3; f.bx = Math.max(-lim, Math.min(lim, f.bx)); f.by = Math.max(-lim, Math.min(lim, f.by)); const sobra = pts.map((q) => q[2] - f.z0 - f.bx * q[0] - f.by * q[1]), perto = sobra.filter((e) => Math.abs(e) < 0.05); f.resto = Math.max(...perto.map((e) => -e), 0); f.curvo = sobra.filter((e) => Math.abs(e) > 0.014 && Math.abs(e) < 0.4).length / pts.length;
    // onde a peça tem vão ou degrau (tela, quina, painel recortado) o adesivo não dobra para dentro: vira uma placa, presa no que está mais à frente
    const lisos = sobra.filter((e) => Math.abs(e) < 0.035).length; if (lisos < 121 * 0.8 && (quebra > 0.07 || (cheio < 0.8 && lisos < pts.length * 0.9))) { const zs = pts.map((q) => q[2]).sort((x, y) => x - y); return { z0: zs[Math.floor(zs.length * 0.02)], bx: 0, by: 0, resto: 0.004, curvo: 0 }; } return f;
  }
  /** O recorte plano em volta do desenho (não o retângulo inteiro). */
  function placa(a, w, h) {
    const ct = contornoDe({ ...a, x: 0, y: 0 }, { onde: "objeto" }), c = Math.cos((a.giro || 0) * RAD), s = Math.sin((a.giro || 0) * RAD), l = ct.pts.map(([x, y]) => { const r = Math.hypot(x, y) || 1, f = 1 + (ct.m * 1.15) / r; return [x * f, y * f]; }); let area = 0; l.forEach(([x, y], i) => { const [x2, y2] = l[(i + 1) % l.length]; area += x * y2 - x2 * y; }); if (area < 0) l.reverse();
    const pos = [], uv = [], ix = []; for (const [x, y] of l) { const px = Math.max(-w / 2, Math.min(w / 2, x * c - y * s)), py = Math.max(-h / 2, Math.min(h / 2, x * s + y * c)); pos.push(px * c + py * s, -px * s + py * c, 0); uv.push(px / w + 0.5, py / h + 0.5); } for (let i = 1; i + 1 < l.length; i++) ix.push(0, i, i + 1); const g = new T.BufferGeometry(); g.setAttribute("position", new T.Float32BufferAttribute(pos, 3)); g.setAttribute("uv", new T.Float32BufferAttribute(uv, 2)); g.setIndex(ix); g.computeVertexNormals(); return g;
  }
  /** Os adesivos de um objeto, no grupo dele (que ainda não foi girado nem levado para o lugar, ou já: tanto faz). */
  function noObjeto(o, doc, grupo) {
    const saida = []; (o.adesivos || []).forEach((a, n) => {
      if (sumiu(a)) return;
      const face = FACES[a.face] ? a.face : "frente", [org, dx, dy, dn] = planoDe(o, face), [w, h] = caixaDe(a), r = relevoDa(grupo, o, face), e = encosto(r, a, w, h), curvo = e.curvo > 0.3; let geo = null; const c = Math.cos((a.giro || 0) * RAD), s = Math.sin((a.giro || 0) * RAD), frente = 0.003 + n * 0.0004;
      if (!curvo) { geo = placa(a, w, h); const p = geo.attributes.position; for (let i = 0; i < p.count; i++) p.setZ(i, e.resto - e.z0 - e.bx * p.getX(i) - e.by * p.getY(i)); geo.computeVertexNormals(); } else { // na peça curva a malha já nasce deitada: cada ponto desce até ela
        const q = 14, longe = Math.max(0.12, Math.max(w, h) * 0.45); geo = new T.PlaneGeometry(w, h, q, q); const p = geo.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i) * c + p.getY(i) * s, y = -p.getX(i) * s + p.getY(i) * c; let z = e.z0 + e.bx * x + e.by * y - e.resto, soma = 0, k = 0; { const f = fundoLiso(r, a.x + x, a.y + y, z, longe); if (f === f) { soma = f; k = 1; } } for (let r2 = 0.03; !k && r2 < 0.2; r2 += 0.03) for (let q2 = 0; q2 < 8; q2++) { const f = fundoEm(r, a.x + x + Math.cos(q2 * 0.785) * r2, a.y + y + Math.sin(q2 * 0.785) * r2); if (f === f && Math.abs(f - z) < longe) { soma += f; k++; } } /* a ponta que passa da beira acompanha o que está do lado */ if (k) z = soma / k - 0.004; p.setXYZ(i, x, y, -z); } geo.computeVertexNormals();
      }
      const m = malhaDe(a, doc.tema, n, geo, { onde: "objeto", objeto: o.id, face }); m.position.copy(org).addScaledVector(dx, a.x).addScaledVector(dy, a.y).addScaledVector(dn, frente); m.quaternion.setFromRotationMatrix(new T.Matrix4().makeBasis(dx, dy, dn)); m.userData.comCanto = 1; saida.push(m); // entra na sombra suave dos cantos: na tela da gaiola, o que está atrás não aparece por cima dele
    }); return saida;
  }
  /** Refaz os adesivos de um grupo já desenhado (o .glb que chegou, a peça que mudou de cor). */
  function noGrupo(o, doc, grupo) { for (const m of [...grupo.children]) if (m.userData.adesivo) { grupo.remove(m); m.geometry.dispose(); } relevos.delete(grupo); if (o.adesivos && o.adesivos.length) for (const m of noObjeto(o, doc, grupo)) grupo.add(m); return grupo; }
  /** Espera as imagens e a letra que ainda estão chegando, sem passar de `ms` (as fotos e as folhas chamam antes de fotografar). */
  const prontos = (ms = 6000) => { let r; return Promise.race([Promise.all([...[...fotos.values()].map((e) => e.busca && e.busca.espera), esperaLetra]), new Promise((ok) => { r = setTimeout(ok, ms); })]).finally(() => clearTimeout(r)); };
  return { naSala, noObjeto, noGrupo, apoioDe, parede, imagemDe, prontos, /** O 3D saiu: para de insistir nas imagens. */ parar() { for (const e of fotos.values()) if (e.busca) e.busca.parar(); }, esquecer(id) { const e = fotos.get(String(id)); if (e && e.busca) e.busca.parar(); fotos.delete(String(id)); } };
}
/** Um adesivo solto num plano, para quem monta a própria cena (as fachadas): malha de `a.w` metros virada para +z. */
export function desenharAdesivos(T, lista, { tema = "selva", imagens = null, aoMudar = null } = {}) { const c = criarAdesivos3d(T, { imagens, aoMudar }); return c.naSala({ tema, ambiente: { paredes: [{ adesivos: lista }] } }, { lados: [{ a: [0, 0], b: [100, 0], L: 100, u: [1, 0], n: [0, 1], r: 0, tipo: "parede" }] }); }
