/* ======================================================================
   AS PEÇAS DO PARQUE DE TRAMPOLINS em 3D: a cama com a borda de espuma, a
   parede inclinada, a cesta com o telão do Swish Arena, a piscina de cubos, as provas do ninja, o wipe
   out, a trave do duelo, o tronco, a barra de macaco, a tirolesa, o
   escorregador com bolinhas, os degraus do pulo e a escada da entrada.

   Todas com a base em y = 0, o meio em x = z = 0 e a frente em +z. As
   medidas vêm de parque.js; aqui é só o desenho. `d.brilho` acende a espuma
   como na luz negra; `d.roupa` são as faixas contínuas nas cores do tema.
   ====================================================================== */
import { criarTelao } from "./telao-swish.js";
import { medidasDoTelao } from "./parque.js";

export function desenhosDoParque(T, h) {
  const { material, malha, caixa } = h, telao = criarTelao(T, h), guardados = new Map(), guardar = (k, f) => { if (!guardados.has(k)) guardados.set(k, f()); return guardados.get(k); };
  let aceso = 0; // o brilho da peça que está sendo desenhada
  const comLuz = (c, x) => (aceso ? { ...x, emissive: c, emissiveIntensity: aceso } : x), comBrilho = (f) => (d, cor, extra) => { aceso = +d.brilho || 0; try { return f(d, cor, extra || {}); } finally { aceso = 0; } };
  const V = (x, y, z) => new T.Vector3(x, y, z), lona = (c) => material(c, comLuz(c, { roughness: 0.46, envMapIntensity: 0.9 })), aco = (c) => material(c, { metalness: 0.35, roughness: 0.38 });
  const sorte = (s) => { let r = s >>> 0 || 7; return () => ((r = (r * 1664525 + 1013904223) >>> 0) / 4294967296); };
  const mistura = (a, b, t) => "#" + new T.Color(a).lerp(new T.Color(b), t).getHexString();
  /** Uma almofada: caixa de quinas redondas, com o centro em (x, y, z). */
  const macio = (l, a, p, cor, x = 0, y = 0, z = 0, r = 0.035) => {
    const q = Math.min(r, l / 2.2, a / 2.2, p / 2.2), s = new T.Shape(), w = l / 2 - q, d = p / 2 - q, R = 0.001 + q; s.moveTo(-w - q + R, -d - q); s.lineTo(w + q - R, -d - q); s.quadraticCurveTo(w + q, -d - q, w + q, -d - q + R); s.lineTo(w + q, d + q - R); s.quadraticCurveTo(w + q, d + q, w + q - R, d + q); s.lineTo(-w - q + R, d + q); s.quadraticCurveTo(-w - q, d + q, -w - q, d + q - R); s.lineTo(-w - q, -d - q + R); s.quadraticCurveTo(-w - q, -d - q, -w - q + R, -d - q);
    const g = new T.ExtrudeGeometry(s, { depth: Math.max(0.001, a - q), bevelEnabled: true, bevelSize: q * 0.5, bevelOffset: -q * 0.5, bevelThickness: q * 0.5, bevelSegments: 2, curveSegments: 3 }); g.rotateX(-Math.PI / 2); g.translate(x, y - a / 2 + q * 0.5, z); return malha(g, lona(cor));
  };
  const cano = (a, b, r, m, seg = 12) => { const d = V(...b).sub(V(...a)), g = new T.CylinderGeometry(r, r, d.length(), seg); g.translate(0, d.length() / 2, 0); g.applyQuaternion(new T.Quaternion().setFromUnitVectors(V(0, 1, 0), d.normalize())); g.translate(...a); return malha(g, m); };
  /** A trama da lona de pular: fios cruzados bem finos e a cruz do centro. */
  const trama = (cor) => guardar("trama|" + cor, () => {
    const c = document.createElement("canvas"); c.width = c.height = 256; const g = c.getContext("2d"); g.fillStyle = cor; g.fillRect(0, 0, 256, 256); for (let i = 0; i < 256; i += 4) { g.fillStyle = "rgba(255,255,255,.07)"; g.fillRect(i, 0, 1.6, 256); g.fillStyle = "rgba(0,0,0,.22)"; g.fillRect(0, i, 256, 1.6); }
    const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.wrapS = t.wrapT = T.RepeatWrapping; t.anisotropy = 8; return new T.MeshStandardMaterial({ map: t, roughness: 0.72, name: "trama" });
  });
  const pano = (l, p, cor) => { const g = new T.PlaneGeometry(l, p), u = g.attributes.uv; for (let i = 0; i < u.count; i++) u.setXY(i, u.getX(i) * l * 1.6, u.getY(i) * p * 1.6); return malha(g, trama(cor)); };
  /** A moldura de espuma de um vão l × p (as quatro bordas, com a costura no canto), com o topo em y. */
  const moldura = (l, p, bl, bp, y, cor, alt = 0.09) => { const f = 0.012, c = lona(mistura(cor, "#000000", 0.35)); return [macio(l, alt, bp, cor, 0, y - alt / 2, p / 2 - bp / 2), macio(l, alt, bp, cor, 0, y - alt / 2, -p / 2 + bp / 2), macio(bl, alt, p - 2 * bp - f, cor, l / 2 - bl / 2, y - alt / 2, 0), macio(bl, alt, p - 2 * bp - f, cor, -l / 2 + bl / 2, y - alt / 2, 0), ...[[0, 1], [0, -1], [1, 0], [-1, 0]].map(([sx, sz]) => { const m = malha(caixa(sx ? 0.012 : l - 2 * bl + 0.03, 0.05, sz ? 0.012 : p - 2 * bp + 0.03), c); m.position.set(sx * (l / 2 - bl), y - 0.055, sz * (p / 2 - bp)); return m; })]; };
  /** Um monte de cubos de espuma até a altura y num vão l × p, em quatro cores. */
  const cubos = (l, p, y, cores, sem) => {
    const s = sorte(Math.round(l * 977 + p * 131 + (sem || 0))), t = 0.2, passo = 0.185, nx = Math.max(1, Math.floor(l / passo)), nz = Math.max(1, Math.floor(p / passo)), por = cores.map(() => []);
    for (let k = 0; k < nz; k++) for (let i = 0; i < nx; i++) { const g = new T.BoxGeometry(t, t, t); g.rotateX((s() - 0.5) * 1.5); g.rotateZ((s() - 0.5) * 1.5); g.rotateY(s() * 3); const f = (v, m) => Math.max(-m, Math.min(m, v)); g.translate(f(-l / 2 + ((i + 0.5) * l) / nx + (s() - 0.5) * 0.09, l / 2 - 0.11), y - 0.13 + (s() - 0.4) * 0.17, f(-p / 2 + ((k + 0.5) * p) / nz + (s() - 0.5) * 0.09, p / 2 - 0.11)); por[Math.floor(s() * cores.length)].push(g); }
    const fundo = malha(caixa(l, 0.02, p), material(mistura(cores[0], "#20242c", 0.6), { roughness: 0.95 })); fundo.position.y = y - 0.2; fundo.castShadow = false; return [fundo, ...por.map((g, i) => (g.length ? malha(h.juntar(g), material(cores[i], comLuz(cores[i], { roughness: 0.92, envMapIntensity: 0.6 }))) : null)).filter(Boolean)];
  };
  const quatro = (cor, e, d) => (d && d.roupa ? [e.cor2, e.cor3, cor, mistura(e.cor2, "#ffffff", 0.35)] : [(e && e.cor2) || "#ffd21a", (e && e.cor3) || "#ea1c1c", "#1f86ee", "#b9df1c"]);
  const LONA = "#23262b", LONA_PAREDE = "#1f4d4c", LONA_ESCURA = "#14161b";

  const pecas = {
    cama_parque(d, cor, extra) {
      if (d.roupa) { // as faixas contínuas: a comprida (`cor`) passa direto, a de atravessar (`cor2`) encosta nela e a moldura (`cor3`) fecha a beira do conjunto
        const L = d.largura, P = d.profundidade, y = d.altura + 0.035, bl = Math.min(0.3, L * 0.17), bp = Math.min(0.3, P * 0.19), n = Math.round(d.beira || 0), fora = { dir: n & 1, esq: n & 2, frente: n & 4, tras: n & 8 }, g = [], longa = d.eixo ? "x" : "z";
        const deita = (x0, x1, z0, z1, c, baixa = 0) => { if (x1 - x0 > 0.03 && z1 - z0 > 0.03) g.push(macio(x1 - x0, 0.09, z1 - z0, c, (x0 + x1) / 2, y - 0.045 - baixa, (z0 + z1) / 2, 0.022)); }, X0 = -L / 2, X1 = L / 2, Z0 = -P / 2, Z1 = P / 2;
        for (const [s, z] of [["frente", 1], ["tras", -1]]) if (fora[s]) deita(X0, X1, z > 0 ? Z1 - bp : Z0, z > 0 ? Z1 : Z0 + bp, extra.cor3); const z0 = fora.tras ? Z0 + bp : Z0, z1 = fora.frente ? Z1 - bp : Z1;
        for (const [s, x] of [["dir", 1], ["esq", -1]]) if (fora[s]) deita(x > 0 ? X1 - bl : X0, x > 0 ? X1 : X0 + bl, z0, z1, extra.cor3); const x0 = fora.esq ? X0 + bl : X0, x1 = fora.dir ? X1 - bl : X1;
        const [aZ, bZ] = longa === "z" ? [z0, z1] : [Z0 + bp, Z1 - bp], [aX, bX] = longa === "x" ? [x0, x1] : [X0 + bl, X1 - bl];
        if (!fora.dir) deita(X1 - bl, X1, aZ, bZ, longa === "z" ? cor : extra.cor2, longa === "z" ? 0 : 0.012); if (!fora.esq) deita(X0, X0 + bl, aZ, bZ, longa === "z" ? cor : extra.cor2, longa === "z" ? 0 : 0.012);
        if (!fora.frente) deita(aX, bX, Z1 - bp, Z1, longa === "x" ? cor : extra.cor2, longa === "x" ? 0 : 0.012); if (!fora.tras) deita(aX, bX, Z0, Z0 + bp, longa === "x" ? cor : extra.cor2, longa === "x" ? 0 : 0.012);
        const m = pano(L - 2 * bl + 0.06, P - 2 * bp + 0.06, LONA_ESCURA); m.rotation.x = -Math.PI / 2; m.position.y = d.altura - 0.045; m.castShadow = false; g.push(m); return g;
      }
      const L = d.largura, P = d.profundidade, A = d.altura, bl = Math.min(0.3, L * 0.17), bp = Math.min(0.3, P * 0.19), m = pano(L - 2 * bl + 0.04, P - 2 * bp + 0.04, LONA); m.rotation.x = -Math.PI / 2; m.position.y = A - 0.045; m.castShadow = false; return [...moldura(L, P, bl, bp, A + 0.035, cor), m];
    },
    parede_cama(d, cor, extra) {
      const L = d.largura, P = d.profundidade, A = d.altura, ang = Math.atan2(A, P - 0.1), C = Math.hypot(A, P - 0.1), g = [], corpo = new T.Group(), b = 0.24, lado = (extra && extra.cor2) || cor;
      // a cama deitada no plano dela e depois levantada: o pé na frente (+z), o topo atrás
      const q = [macio(L, 0.1, b, cor, 0, 0, C / 2 - b / 2), macio(L, 0.1, b, cor, 0, 0, -C / 2 + b / 2), macio(b, 0.1, C - 2 * b - 0.012, cor, L / 2 - b / 2, 0, 0), macio(b, 0.1, C - 2 * b - 0.012, cor, -L / 2 + b / 2, 0, 0)], m = pano(L - 2 * b + 0.04, C - 2 * b + 0.04, d.roupa ? LONA_ESCURA : LONA_PAREDE); m.rotation.x = -Math.PI / 2; m.position.y = -0.03; for (const x of [...q, m]) corpo.add(x); corpo.rotation.x = ang; corpo.position.set(0, A / 2 + 0.02, 0.02); g.push(corpo);
      for (const s of [-1, 1]) { const f = new T.Shape(); f.moveTo(P / 2, 0); f.lineTo(-P / 2, 0); f.lineTo(-P / 2, A + 0.04); f.lineTo(-P / 2 + 0.07, A + 0.04); f.closePath(); const e = new T.ExtrudeGeometry(f, { depth: 0.03, bevelEnabled: false }); e.rotateY(-Math.PI / 2); e.translate(s * (L / 2 - 0.004) + (s > 0 ? 0 : 0.03), 0, 0); g.push(malha(e, lona(lado))); }
      const costas = malha(caixa(L - 0.02, A, 0.02), lona(mistura(lado, "#000000", 0.55))); costas.position.set(0, A / 2, -P / 2 + 0.012); g.push(costas); return g;
    },
    paredao_cama(d, cor, extra) {
      // a parede de fora a fora: moldura (`cor`), uma faixa entre os vãos (`cor2`) e as laterais (`cor3`); o pé na frente (+z), o topo atrás
      const L = d.largura, P = d.profundidade, A = d.altura, n = Math.max(1, Math.round(d.vaos || 1)), ang = Math.atan2(A, P - 0.16), C = Math.hypot(A, P - 0.16), g = [], corpo = new T.Group(), b = 0.26, meio = 0.36, c2 = extra.cor2 || cor, c3 = extra.cor3 || cor, vao = (L - 2 * b) / n;
      corpo.add(macio(L, 0.11, b, cor, 0, 0.004, -C / 2 + b / 2, 0.025), macio(L, 0.1, 0.2, c3, 0, 0, C / 2 - 0.1, 0.025)); for (const s of [-1, 1]) corpo.add(macio(b, 0.11, C - b - 0.2, cor, s * (L / 2 - b / 2), 0.004, (b - 0.2) / 2, 0.025));
      for (let i = 1; i < n; i++) corpo.add(macio(meio, 0.1, C - b - 0.2, c2, -L / 2 + b + vao * i, 0, (b - 0.2) / 2, 0.025)); const m = pano(L - 2 * b + 0.06, C - b - 0.2 + 0.04, LONA_ESCURA); m.rotation.x = -Math.PI / 2; m.position.set(0, -0.035, (b - 0.2) / 2); corpo.add(m); corpo.rotation.x = ang; corpo.position.set(0, A / 2 + 0.02, 0.05); g.push(corpo);
      for (const s of [-1, 1]) { const f = new T.Shape(); f.moveTo(P / 2, 0); f.lineTo(-P / 2, 0); f.lineTo(-P / 2, A + 0.05); f.lineTo(-P / 2 + 0.13, A + 0.05); f.closePath(); const e = new T.ExtrudeGeometry(f, { depth: 0.035, bevelEnabled: false }); e.rotateY(-Math.PI / 2); e.translate(s * (L / 2 - 0.004) + (s > 0 ? 0 : 0.035), 0, 0); g.push(malha(e, lona(c3))); }
      g.push(macio(L, 0.1, 0.16, cor, 0, A + 0.02, -P / 2 + 0.08, 0.025)); const costas = malha(caixa(L - 0.02, A, 0.02), lona(mistura(c3, "#000000", 0.55))); costas.position.set(0, A / 2, -P / 2 + 0.012); g.push(costas); return g;
    },
    ponte_espuma(d, cor, extra) {
      // os pés em cima das almofadas, um em cada divisa de cama, e a mesa por cima: passa por baixo, pula por cima
      const C = d.comprimento, W = d.largura, A = d.altura, n = Math.max(1, Math.round(d.vaos || 1)), g = [macio(C, 0.17, W * 0.78, cor, 0, A - 0.085, 0, 0.04)], pe = 0.27, a = A - 0.17;
      for (let i = 0; i <= n; i++) { const x = i === 0 ? -C / 2 + pe / 2 : i === n ? C / 2 - pe / 2 : -C / 2 + (C * i) / n, f = new T.Shape(); f.moveTo(-W / 2, 0); f.lineTo(W / 2, 0); f.lineTo(W * 0.36, a); f.lineTo(-W * 0.36, a); f.closePath(); const e = new T.ExtrudeGeometry(f, { depth: pe, bevelEnabled: false }); e.rotateY(-Math.PI / 2); e.translate(x + pe / 2, 0, 0); g.push(malha(e, lona(cor))); const t = macio(pe + 0.02, 0.05, W * 1.02, extra.cor2 || cor, x, 0.025, 0, 0.02); g.push(t); } return g;
    },
    painel_macio(d, cor) { return [macio(d.largura, d.altura, d.profundidade || d.espessura, cor, 0, d.altura / 2, 0, 0.03)]; },
    capa_poste(d, cor) { return [macio(d.largura, d.altura, d.profundidade, cor, 0, d.altura / 2, 0, 0.05)]; },
    trapezio(d, cor, extra) {
      // a barra parada na mão de quem vai saltar: as cordas saem da viga e vão até a beira do bloco de saída
      const C = d.comprimento, W = d.largura, A = d.altura, v = +d.viga || 0, g = [], cabo = material("#d6c39a", { roughness: 0.9 }), corda = Math.min(A - 0.75, 1.55), x = Math.max(v - corda * 0.72, -C / 2 + 0.55), y = A - Math.sqrt(Math.max(0.05, corda * corda - (v - x) * (v - x)));
      for (const s of [-1, 1]) g.push(cano([v, A, (s * W) / 2], [x, y, (s * W) / 2], 0.012, cabo, 7)); g.push(cano([x, y, -W / 2 - 0.08], [x, y, W / 2 + 0.08], 0.024, aco(cor))); for (const s of [-1, 1]) { const m = malha(new T.SphereGeometry(0.045, 14, 10), lona(extra.cor3 || cor)); m.position.set(x, y, s * (W / 2 + 0.08)); g.push(m); }
      g.push(macio(0.6, 0.42, Math.min(1.1, W + 0.35), extra.cor2 || cor, -C / 2 + 0.38, 0.13, 0, 0.05), macio(0.5, 0.2, Math.min(1.05, W + 0.3), extra.cor3 || cor, -C / 2 + 0.33, 0.43, 0, 0.05)); return g;
    },
    cama_rampa(d, cor) {
      const L = d.largura, P = d.profundidade, A = d.altura, C = Math.hypot(P, A), ang = Math.atan2(A, P), b = Math.min(0.17, P * 0.2), corpo = new T.Group(), m = pano(L - 2 * b + 0.04, C - 2 * b + 0.04, LONA); m.rotation.x = -Math.PI / 2; m.position.y = -0.03; for (const x of [macio(L, 0.09, b, cor, 0, 0, C / 2 - b / 2), macio(L, 0.09, b, cor, 0, 0, -C / 2 + b / 2), macio(b, 0.09, C - 2 * b, cor, L / 2 - b / 2, 0, 0), macio(b, 0.09, C - 2 * b, cor, -L / 2 + b / 2, 0, 0), m]) corpo.add(x); corpo.rotation.x = ang; corpo.position.set(0, A / 2 + 0.02, 0);
      const f = new T.Shape(); f.moveTo(P / 2, -0.02); f.lineTo(-P / 2 + 0.01, -0.02); f.lineTo(-P / 2 + 0.01, A - 0.03); f.closePath(); const e = new T.ExtrudeGeometry(f, { depth: L - 0.01, bevelEnabled: false }); e.rotateY(-Math.PI / 2); e.translate(L / 2 - 0.005, 0, 0); return [corpo, malha(e, lona(mistura(cor, "#000000", 0.4)))];
    },
    /** O Swish Arena do parque: a origem é o meio do aro do jogo, na frente da tela; o aro de ferro sai dali, na altura do que está desenhado. `pe`: quanto as colunas descem atrás da parede. */
    cesta_parque(d, cor) {
      const L = d.largura, D = d.aro, tela = telao.tela(L), g = [tela], ferro = aco("#22252b"), topo = medidasDoTelao(L, L).cima, esperas = [tela.userData.espera];
      for (const s of [-1, 1]) g.push(cano([s * L * 0.3, -(d.pe || 0.4), -0.085], [s * L * 0.3, topo - 0.06, -0.085], 0.03, ferro, 8));
      if (d.letreiro) { const q = telao.letreiro(d.letreiro); q.position.set(0, topo + d.letreiro / 8 + 0.05, 0.004); esperas.push(q.userData.espera); g.push(q); for (const s of [-1, 1]) g.push(cano([s * d.letreiro * 0.35, topo - 0.08, -0.075], [s * d.letreiro * 0.35, topo + d.letreiro / 4, -0.075], 0.02, ferro, 8)); }
      // o aro com o suporte, preso onde o jogo desenha o suporte da tabela
      const za = D / 2 + 0.09, aro = malha(new T.TorusGeometry(D / 2, 0.016, 10, 36), aco(cor)), base = malha(caixa(0.16, 0.1, 0.024), ferro); aro.rotation.x = Math.PI / 2; aro.position.set(0, 0, za); base.position.set(0, -0.01, 0.018); g.push(aro, base, ...[-1, 1].map((s) => cano([s * 0.05, -0.02, 0.02], [s * 0.07, -0.004, za - D / 2 + 0.02], 0.011, aco(cor), 8)));
      const n = 12, fio = material("#ffffff", { roughness: 0.8 }), pt = (k, r, y) => [Math.cos((k / n) * 2 * Math.PI) * r, y, za + Math.sin((k / n) * 2 * Math.PI) * r], f = D / 0.4; for (let k = 0; k < n; k++) for (const s of [-1, 1]) { g.push(cano(pt(k, D / 2, 0), pt(k + s, D * 0.38, -0.17 * f), 0.004, fio, 5), cano(pt(k + s, D * 0.38, -0.17 * f), pt(k + 2 * s, D * 0.3, -0.34 * f), 0.004, fio, 5)); }
      tela.userData.espera = Promise.all(esperas); return g;
    },
    fosso_espuma(d, cor, extra) { const L = d.largura, P = d.profundidade, A = d.altura, b = Math.min(0.2, Math.min(L, P) * 0.13); return [...moldura(L, P, b, b, A + 0.035, cor, 0.16), ...cubos(L - 2 * b + 0.02, P - 2 * b + 0.02, A, quatro(cor, extra, d), A)]; },
    bolas_parque(d, cor, extra) {
      const L = d.largura, P = d.profundidade, A = d.altura, b = 0.16, l = L - 2 * b, p = P - 2 * b, cs = [(extra && extra.cor2) || "#ec1690", (extra && extra.cor3) || "#c8e61e"], r = 0.052, passo = 0.098, nx = Math.floor(l / passo), nz = Math.floor(p / (passo * 0.88)), molde = new T.SphereGeometry(r, 9, 5, 0, Math.PI * 2, 0, Math.PI * 0.55), s = sorte(Math.round(L * 919)), por = cs.map(() => []);
      for (let k = 0; k < nz; k++) for (let i = 0; i < nx; i++) { const g = molde.clone(); g.translate(-l / 2 + ((i + 0.5 + (k % 2 ? 0.22 : -0.22)) * l) / nx, A - 0.05 + s() * 0.035, -p / 2 + ((k + 0.5) * p) / nz); por[Math.floor(s() * 2)].push(g); } const f = malha(caixa(l, 0.02, p), material(mistura(cs[0], "#20242c", 0.45))); f.position.y = A - 0.075; f.castShadow = false;
      return [...moldura(L, P, b, b, A + 0.035, cor, 0.16), f, ...por.map((g, i) => { const m = malha(h.juntar(g), material(cs[i], { roughness: 0.26, envMapIntensity: 1.2 })); m.castShadow = false; return m; })];
    },
    prova_ninja(d, cor, extra) {
      const C = d.comprimento, A = d.altura, n = Math.max(1, Math.round(d.quantidade)), q = Math.round(d.prova || 0), cs = [cor, (extra && extra.cor2) || "#ffd21a", (extra && extra.cor3) || "#1583f0"], g = [], cabo = material("#d6c39a", { roughness: 0.9 }), preto = aco("#22252b"), em = (i) => -C / 2 + (C * (i + 0.5)) / n;
      if (q === 4) { const W = d.largura / 2, y = A - 0.32; for (const z of [-W, W]) { g.push(cano([-C / 2, y, z], [C / 2, y, z], 0.028, preto)); for (const x of [-C / 2 + 0.05, 0, C / 2 - 0.05]) g.push(cano([x, y, z], [x, A, 0], 0.016, preto)); } const N = Math.round(C / 0.32); for (let i = 0; i <= N; i++) g.push(cano([-C / 2 + (C * i) / N, y, -W], [-C / 2 + (C * i) / N, y, W], 0.021, aco(cs[i % 3]))); return g; }
      for (let i = 0; i < n; i++) {
        const x = em(i), c = lona(cs[i % 3]);
        if (q === 0) { for (const z of [-0.17, 0.17]) { g.push(cano([x, A, z * 0.6], [x, A * 0.52, z], 0.009, cabo, 6)); const a = malha(new T.TorusGeometry(0.095, 0.018, 9, 26), lona(cs[(i + (z > 0 ? 1 : 0)) % 3])); a.position.set(x, A * 0.52 - 0.09, z); g.push(a); } }
        else if (q === 1) { g.push(cano([x, A, 0], [x, 0.16, 0], 0.02, cabo, 9)); for (let k = 0; k < 4; k++) { const m = malha(new T.SphereGeometry(0.05, 12, 8), c); m.position.set(x, 0.2 + ((A - 0.45) * k) / 3.4, 0); g.push(m); } }
        else if (q === 2) { for (const z of [-0.2, 0.2]) { g.push(cano([x, A, z], [x, A * 0.72, z], 0.008, cabo, 6)); g.push(cano([x, A * 0.72, z], [x, 0.14, z], 0.034, lona(cs[(i + (z > 0 ? 1 : 0)) % 3]))); } }
        else if (q === 3) { g.push(cano([x, A, 0], [x, A * 0.8, 0], 0.011, cabo, 6)); const s = malha(new T.CapsuleGeometry(0.13, A * 0.5, 5, 18), c); s.position.set(x, A * 0.42, 0); g.push(s); }
        else { g.push(cano([x, A, 0], [x, 0.3, 0], 0.014, cabo, 7)); const s = malha(new T.CylinderGeometry(0.2, 0.2, 0.07, 26), c); s.position.set(x, 0.3 + (i % 2) * 0.12, 0); g.push(s); }
      }
      return g;
    },
    wipeout(d, cor, extra) {
      const R = d.diametro / 2, c2 = (extra && extra.cor2) || "#ffd21a", c3 = (extra && extra.cor3) || "#ea1c1c", g = [], cil = (r1, r2, a, y, c) => { const m = malha(new T.CylinderGeometry(r1, r2, a, 36), lona(c)); m.position.y = y; g.push(m); }; cil(0.42, 0.52, 0.16, 0.08, c3); cil(0.24, 0.3, 0.34, 0.33, cor); cil(0.25, 0.25, 0.12, 0.56, c2); cil(0.17, 0.2, 0.3, 0.77, cor); const t = malha(new T.SphereGeometry(0.17, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2), lona(c2)); t.position.y = 0.92; g.push(t);
      for (const [s, y, c] of [[1, 0.36, c2], [-1, 0.72, cor]]) { const L = R - 0.3, b = malha(new T.CapsuleGeometry(0.095, L - 0.19, 6, 18), lona(c)); b.rotation.z = Math.PI / 2; b.position.set(s * (0.22 + L / 2), y, 0); g.push(b); for (const k of [0.35, 0.68]) { const a = malha(new T.CylinderGeometry(0.099, 0.099, 0.09, 20), lona(s > 0 ? c3 : c2)); a.rotation.z = Math.PI / 2; a.position.set(s * (0.22 + L * k), y, 0); g.push(a); } } return g;
    },
    trave_duelo(d, cor, extra) {
      const C = d.comprimento, W = d.largura, A = d.altura, c2 = (extra && extra.cor2) || "#ffd21a", c3 = (extra && extra.cor3) || "#1583f0", g = [macio(C, 0.22, W, cor, 0, A - 0.11, 0, 0.06)]; for (const s of [-1, 1]) { const p = malha(new T.CylinderGeometry(0.34, 0.38, 0.12, 32), lona(s > 0 ? c2 : c3)); p.position.set(s * C * 0.3, A + 0.05, 0); g.push(p); }
      // os dois cotonetes, de pé, cruzados como na hora do duelo
      for (const s of [-1, 1]) { const a = [s * C * 0.3 - s * 0.1, A + 0.12, 0.08 * s], b = [s * C * 0.3 - s * 0.42, A + 1.02, 0.08 * s], q = V(...b).sub(V(...a)).normalize(), rot = new T.Quaternion().setFromUnitVectors(V(0, 1, 0), q), c = s > 0 ? c3 : cor; g.push(cano(a, b, 0.02, aco("#eef2f6"))); for (const p of [a, b]) { const m = new T.CapsuleGeometry(0.085, 0.17, 6, 16); m.applyQuaternion(rot); m.translate(...p); g.push(malha(m, lona(c))); } } return g;
    },
    tronco(d, cor, extra) {
      const C = d.comprimento, r = d.diametro / 2, c2 = (extra && extra.cor2) || "#ea1c1c", g = [], n = Math.max(3, Math.round(C / 0.5)); for (let i = 0; i < n; i++) { const m = new T.CylinderGeometry(r, r, C / n + 0.002, 30); m.rotateZ(Math.PI / 2); m.translate(-C / 2 + (C * (i + 0.5)) / n, r, 0); g.push(malha(m, lona(i % 2 ? c2 : cor))); } for (const s of [-1, 1]) { const m = new T.CylinderGeometry(r * 1.16, r * 1.16, 0.07, 30); m.rotateZ(Math.PI / 2); m.translate(s * (C / 2), r, 0); g.push(malha(m, lona("#23262b"))); } return g;
    },
    barra_radical(d, cor) {
      const C = d.comprimento / 2, W = d.largura / 2, A = d.altura, m = aco(cor), g = []; for (const z of [-W, W]) { g.push(cano([-C, A, z], [C, A, z], 0.026, m)); for (const x of [-C, C]) g.push(cano([x, -0.05, z], [x, A, z], 0.026, m)); for (const s of [-1, 1]) g.push(cano([s * (C - 0.42), A, z], [s * C, A - 0.5, z], 0.018, m)); }
      const n = Math.max(3, Math.round((2 * C) / 0.33)), k = Math.max(2, Math.round(A / 0.32)); for (let i = 0; i <= n; i++) g.push(cano([-C + (2 * C * i) / n, A, -W], [-C + (2 * C * i) / n, A, W], 0.019, m)); for (let i = 1; i < k; i++) for (const x of [-C, C]) g.push(cano([x, (A * i) / k, -W], [x, (A * i) / k, W], 0.019, m)); return g;
    },
    trilho_tirolesa(d, cor, extra) {
      const C = d.comprimento, W = d.largura, A = d.altura, c2 = (extra && extra.cor2) || "#ffd21a", g = [macio(C, 0.2, W, cor, 0, A - 0.1, 0, 0.03)], x = -C * 0.3, y = A - 0.2, m = aco("#d7dde5"); const f = malha(caixa(C - 0.1, 0.03, 0.06), m); f.position.y = y - 0.02; g.push(f);
      const car = malha(caixa(0.26, 0.09, 0.13), aco("#22252b")); car.position.set(x, y - 0.08, 0); g.push(car); for (const s of [-1, 1]) g.push(cano([x, y - 0.1, s * 0.03], [x, y - 0.62, s * 0.2], 0.013, m)); g.push(cano([x, y - 0.62, -0.26], [x, y - 0.62, 0.26], 0.022, lona(c2)));
      // o banco de saída e a almofada da chegada
      g.push(macio(0.62, 0.42, 0.95, c2, -C / 2 + 0.44, 0.13, 0, 0.05), macio(0.18, 0.9, 1.3, cor, C / 2 - 0.16, 0.5, 0, 0.06)); return g;
    },
    degrau_pulo(d, cor, extra) {
      const L = d.largura, P = d.profundidade, A = d.altura, n = Math.max(1, Math.round(d.degraus)), g = [], c2 = (extra && extra.cor2) || cor, fr = Math.min(0.3, (P * 0.62) / n); // os degraus na frente (+z); a plataforma atrás
      for (let i = 0; i < n; i++) { const a = (A * (i + 1)) / n, p = P - fr * i - (n > 1 ? 0 : 0), z = -P / 2 + p / 2, y0 = (A * i) / n; g.push(macio(L, a - y0 - 0.004, p, i === n - 1 ? cor : mistura(cor, c2, 0.35 * ((i + 1) % 2)), 0, (a + y0) / 2, z, 0.03)); } return g;
    },
    rampa_parque(d, cor, extra) {
      // a descida para +z na faixa da esquerda (-x) e os degraus na da direita
      const L = d.largura, P = d.profundidade, A = d.altura, n = Math.max(2, Math.round(d.degraus)), azul = (extra && extra.cor2) || "#1583f0", lat = (extra && extra.cor3) || "#ffd21a", g = [], e = 0.09, w = (L - 3 * e) / 2, plat = 0.95, lado = d.espelho ? -1 : 1, xR = lado * (-L / 2 + e + w / 2), xD = -xR, desce = P - plat, guarda = d.guarda || 0;
      g.push(macio(L - 2 * e, A, plat, azul, 0, A / 2, -P / 2 + plat / 2, 0.03)); const s = new T.Shape(); s.moveTo(-P / 2 + plat, 0); s.lineTo(-P / 2 + plat, A); for (let i = 1; i <= 12; i++) { const t = i / 12, u = 1 - t; s.lineTo(-P / 2 + plat + desce * t, A * u ** 1.18 + 0.02); } s.lineTo(P / 2, 0); s.closePath(); const r = new T.ExtrudeGeometry(s, { depth: w, bevelEnabled: false }); r.rotateY(-Math.PI / 2); r.translate(xR + w / 2, 0, 0); g.push(malha(r, material(cor, { roughness: 0.24, envMapIntensity: 1.25 })));
      const ped = Math.min(0.42, (desce * 0.8) / n); for (let i = 0; i < n; i++) { const a = (A * (i + 1)) / (n + 1), p = ped * (n - i), y0 = (A * i) / (n + 1); g.push(macio(w, a - y0 - 0.003, p, i % 2 ? mistura(azul, "#ffffff", 0.18) : azul, xD, (a + y0) / 2, -P / 2 + plat + p / 2, 0.03)); }
      const lateral = (x, alt) => { const f = new T.Shape(), k = 0.3; f.moveTo(-P / 2, 0); f.lineTo(-P / 2, A + alt); f.lineTo(-P / 2 + plat, A + alt); f.quadraticCurveTo(-P / 2 + plat + desce * 0.45, A * 0.6 + k, P / 2, k * 0.72); f.lineTo(P / 2, 0); f.closePath(); const q = new T.ExtrudeGeometry(f, { depth: e, bevelEnabled: false }); q.rotateY(-Math.PI / 2); q.translate(x + e / 2, 0, 0); g.push(malha(q, lona(lat))); }; lateral(lado * (-L / 2 + e / 2), guarda || 0.42); if (!guarda) lateral(lado * (L / 2 - e / 2), 0.42); lateral(0, guarda ? 0.34 : 0.16);
      const costas = A + (guarda || 0.86); g.push(macio(L, costas, 0.09, guarda ? lat : cor, 0, costas / 2, -P / 2 + 0.045, 0.03)); if (!guarda) return g;
      // a escada alta: aberta do lado, para entrar por ali, com corrimão até a guarda da plataforma
      const m = aco("#22252b"), x = lado * (L / 2 - 0.05), fim = -P / 2 + plat + ped * n, topo = -P / 2 + plat; g.push(macio(e, A + guarda, plat, lat, lado * (L / 2 - e / 2), (A + guarda) / 2, -P / 2 + plat / 2, 0.03)); for (const y of [0.9, 0.5]) g.push(cano([x, y, fim], [x, A + y, topo], y > 0.8 ? 0.024 : 0.015, y > 0.8 ? lona(azul) : m)); for (const [y, z] of [[0, fim], [(A * n) / (n + 1) / 2, (fim + topo) / 2]]) g.push(cano([x, y, z], [x, y + 0.9 + (y ? A * 0.04 : 0), z], 0.02, m)); return g;
    },
    escada_parque(d, cor, extra) {
      const L = d.largura, P = d.profundidade, A = d.altura, n = Math.max(2, Math.round(d.degraus)), g = [], c2 = (extra && extra.cor2) || "#ffd21a", m = aco("#22252b"); for (let i = 0; i < n; i++) { const a = (A * (i + 1)) / n, z1 = P / 2 - (P * i) / n, p = P / n; const b = malha(caixa(L - 0.1, a, p + 0.002), lona(i % 2 ? mistura(cor, "#ffffff", 0.08) : cor)); b.position.set(0, a / 2, z1 - p / 2); g.push(b); const f = malha(caixa(L - 0.1, 0.03, 0.045), lona(c2)); f.position.set(0, a + 0.004, z1 - 0.022); g.push(f); }
      for (const s of [-1, 1]) { const x = s * (L / 2 - 0.05); g.push(cano([x, 0, P / 2 - 0.05], [x, A * 0.3 + 0.86, P / 2 - 0.05], 0.022, m), cano([x, 0, -P / 2 + 0.05], [x, A + 0.86, -P / 2 + 0.05], 0.022, m), cano([x, A * 0.3 + 0.86, P / 2 - 0.05], [x, A + 0.86, -P / 2 + 0.05], 0.024, lona(c2)), cano([x, A * 0.3 + 0.42, P / 2 - 0.05], [x, A + 0.42, -P / 2 + 0.05], 0.016, m)); } return g;
    },
    saia_parque(d, cor, extra) { const m = malha(caixa(d.largura, d.altura, d.espessura), lona(cor)), f = malha(caixa(d.largura, 0.07, d.espessura + 0.012), lona((extra && extra.cor2) || cor)); m.position.y = d.altura / 2; f.position.y = d.altura - 0.13; return [m, f]; },
  };
  return Object.fromEntries(Object.entries(pecas).map(([k, f]) => [k, comBrilho(f)]));
}
