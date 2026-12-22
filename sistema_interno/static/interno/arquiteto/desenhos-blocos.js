/* ======================================================================
   OS DESENHOS do brinquedão de blocos (blocos.js): o tobogã em espiral em
   gomos de cor, o escorregador de pistas, o túnel de tela, a rede em V, as
   ondas furadas, a torre de argolas, o arco da entrada, o estádio do fundo
   do campo, a janela de castelo e a base do conjunto.

   A convenção é a do montar3d-pecas.js: base em y = 0, meio em x = z = 0,
   frente em +z; cada desenho devolve uma lista de malhas. As artes são
   desenhos próprios, sem personagem nem marca de ninguém.
   ====================================================================== */
export const CATALOGO_DOS_BLOCOS = {
  espiral: { nome: "Tobogã em espiral", d: { altura: 2.2, raio: 0.55, voltas: 2, diametro: 0.74, reto: 0.05, solo: 0.06, espelhado: 0 }, cor: "#d81118", cor2: "#d6e021", cor3: "#0a6fe0" },
  escorregador_onda: { nome: "Escorregador de pistas", d: { comprimento: 2.4, altura: 1.5, largura: 1.05, pistas: 3 }, cor: "#1673e6" },
  tunel_tela: { nome: "Túnel de tela", d: { comprimento: 2, diametro: 0.84 }, cor: "#e8e21a" },
  rede_v: { nome: "Rede em V", d: { comprimento: 2, largura: 0.95, altura: 0.9 }, cor: "#e8e21a", cor2: "#17191d" },
  onda: { nome: "Onda furada", d: { comprimento: 2, largura: 0.72, amplitude: 0.09, ciclos: 1 }, cor: "#f0641a" },
  argola: { nome: "Argola com rede", d: { diametro: 1.15, cheio: 1, inclina: 0 }, cor: "#f2f4f6", cor2: "#ffd400" },
  arco_entrada: { nome: "Arco de entrada", d: { largura: 0.66, altura: 0.54 }, cor: "#5a0fa6" },
  almofada: { nome: "Placa de espuma", d: { largura: 0.14, altura: 0.9, profundidade: 0.45 }, cor: "#a5cf3a" },
  varas: { nome: "Varas penduradas", d: { largura: 0.8, altura: 0.9, quantidade: 5 }, cor: "#2458d3" },
  tela_furada: { nome: "Tela furada", d: { largura: 0.86, altura: 0.8 }, cor: "#f0641a" },
  janela_castelo: { nome: "Painel de tijolos com janela", d: { largura: 0.95, altura: 0.94 }, cor: "#7b39c4", cor2: "#b4e04a" },
  painel_estadio: { nome: "Painel de estádio", d: { largura: 4, altura: 1.9, arte: 0 }, cor: "#0f2c52" },
  colchonete: { nome: "Colchonete", d: { largura: 0.95, profundidade: 0.75, espessura: 0.08 }, cor: "#f58220" },
  disco: { nome: "Tapete redondo", d: { diametro: 1.9, espessura: 0.05 }, cor: "#e31b14" },
  base_chao: { nome: "Base do conjunto", d: { largura: 6, profundidade: 3, espessura: 0.016, arte: 1 }, cor: "#3b8f3e" },
};

export function desenhosDosBlocos(T, h) {
  const { material, malha, caixa } = h, guardados = new Map(), guardar = (k, f) => { if (!guardados.has(k)) guardados.set(k, f()); return guardados.get(k); };
  const V = (x, y, z) => new T.Vector3(x, y, z), espuma = (c) => material(c, { roughness: 0.62 }), plastico = (c) => material(c, { side: T.DoubleSide, roughness: 0.2, metalness: 0, envMapIntensity: 1.35 });
  const mistura = (a, b, t) => "#" + new T.Color(a).lerp(new T.Color(b), t).getHexString();
  const tela = (l, a) => { const c = document.createElement("canvas"); c.width = Math.round(l); c.height = Math.round(a); return [c, c.getContext("2d")]; };
  const textura = (c) => { const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 8; return t; };
  const sorte = (s) => { let r = s >>> 0 || 7; return () => ((r = (r * 1664525 + 1013904223) >>> 0) / 4294967296); };
  /** A lona furada: os furos têm sempre o mesmo tamanho (o UV vai em metros; um ladrilho = 30 cm). */
  const furada = (cor) => guardar("furada|" + cor, () => {
    const [c, g] = tela(256, 256); g.fillStyle = "#fff"; g.fillRect(0, 0, 256, 256); g.fillStyle = "#000"; const n = 3, p = 256 / n, r = p * 0.3; for (let i = 0; i < n; i++) for (let k = 0; k < n; k++) { g.beginPath(); g.roundRect((i + 0.5) * p - r, (k + 0.5) * p - r, 2 * r, 2 * r, r * 0.62); g.fill(); }
    const t = new T.CanvasTexture(c); t.wrapS = t.wrapT = T.RepeatWrapping; t.anisotropy = 8; const m = new T.MeshStandardMaterial({ color: cor, alphaMap: t, alphaTest: 0.42, alphaToCoverage: true, side: T.DoubleSide, roughness: 0.5, name: "furada" }); m.userData.sombraFurada = 1; return m;
  });
  const emMetros = (geo, l, a) => { const u = geo.attributes.uv; for (let i = 0; i < u.count; i++) u.setXY(i, (u.getX(i) * Math.max(1, Math.round(l / 0.3))), u.getY(i) * Math.max(1, Math.round(a / 0.3))); return geo; };
  const fio = (pontos, r, m, seg) => malha(new T.TubeGeometry(new T.CatmullRomCurve3(pontos), seg || pontos.length * 3, r, 8), m);
  /** Um retângulo de canto redondo no plano xy, da base para cima. */
  const placa = (L, A, r) => { const s = new T.Shape(), l = L / 2; s.moveTo(-l + r, 0); s.lineTo(l - r, 0); s.quadraticCurveTo(l, 0, l, r); s.lineTo(l, A - r); s.quadraticCurveTo(l, A, l - r, A); s.lineTo(-l + r, A); s.quadraticCurveTo(-l, A, -l, A - r); s.lineTo(-l, r); s.quadraticCurveTo(-l, 0, -l + r, 0); return s; };
  const macio = (L, A, P, cor, r = 0.03) => { const s = placa(L - 2 * r * 0.5, A - r, Math.min(r, L / 3)), g = new T.ExtrudeGeometry(s, { depth: Math.max(0.01, P - 2 * r * 0.5), bevelEnabled: true, bevelSize: r * 0.5, bevelThickness: r * 0.5, bevelSegments: 2, curveSegments: 4 }); g.translate(0, r * 0.5, -(P - r) / 2); return malha(g, espuma(cor)); };

  /** O estádio: a torcida em arquibancadas, os refletores e o céu. */
  const estadio = (L, A, qual) => guardar(["estadio", L.toFixed(1), A.toFixed(1), qual].join("|"), () => {
    const [c, g] = tela(Math.min(2048, L * 380), Math.min(1024, A * 380)), W = c.width, H = c.height, r = sorte(qual ? 91 : 17), ceu = g.createLinearGradient(0, 0, 0, H * 0.6); if (qual) { ceu.addColorStop(0, "#8fd0ff"); ceu.addColorStop(1, "#e8f6ff"); } else { ceu.addColorStop(0, "#071a3a"); ceu.addColorStop(1, "#1f5fae"); } g.fillStyle = ceu; g.fillRect(0, 0, W, H);
    const curva = (y, f) => { g.beginPath(); g.moveTo(0, y - H * f); g.quadraticCurveTo(W / 2, y + H * f, W, y - H * f); g.lineTo(W, H); g.lineTo(0, H); g.closePath(); }, cores = qual ? ["#ffffff", "#ffd400", "#1f6fd6", "#e31b14", "#22a35a"] : ["#ffffff", "#ffd400", "#38a1ff", "#ff5fa8", "#7ee081"];
    // a cobertura e as duas arquibancadas
    g.fillStyle = qual ? "#dfe7ee" : "#e8eef5"; curva(H * 0.16, 0.045); g.fill(); g.fillStyle = qual ? "#1f6fd6" : "#0c2446"; curva(H * 0.215, 0.045); g.fill();
    for (const [y0, y1, fundo] of [[0.24, 0.45, qual ? "#24508f" : "#0b1f3f"], [0.49, 0.74, qual ? "#1d4580" : "#0e274c"]]) { g.save(); curva(H * y0, 0.04); g.clip(); g.fillStyle = fundo; g.fillRect(0, 0, W, H); const p = H * 0.021; for (let y = H * (y0 - 0.05); y < H * (y1 + 0.05); y += p) for (let x = 0; x < W; x += p * 0.92) { const d = 1 - Math.pow((x / W - 0.5) * 2, 2), yy = y + H * 0.04 * d; if (r() < 0.1) continue; g.fillStyle = ["#f2c9a1", "#8d5a3b", "#d79b6c", "#5e3b28"][Math.floor(r() * 4)]; g.beginPath(); g.arc(x + r() * 2, yy - p * 0.32, p * 0.23, 0, 7); g.fill(); g.fillStyle = cores[Math.floor(r() * cores.length)]; g.fillRect(x - p * 0.3, yy - p * 0.12, p * 0.62, p * 0.5); } g.restore(); g.fillStyle = qual ? "#f5f7fa" : "#dbe5f0"; curva(H * y1, 0.04); g.fill(); }
    // a faixa e o gramado que emenda no chão
    g.save(); curva(H * 0.755, 0.036); g.clip(); g.fillStyle = qual ? "#e31b14" : "#123c78"; g.fillRect(0, 0, W, H); g.fillStyle = "#ffffff"; for (let i = 0; i < 12; i++) { const x = (W * (i + 0.5)) / 12, y = H * (0.795 + 0.03 * (1 - Math.pow(((i + 0.5) / 12 - 0.5) * 2, 2))); g.beginPath(); for (let k = 0; k < 10; k++) { const a = (k * Math.PI) / 5 - Math.PI / 2, q = H * (k % 2 ? 0.009 : 0.021); g.lineTo(x + Math.cos(a) * q, y + Math.sin(a) * q); } g.fill(); } g.restore();
    g.save(); curva(H * 0.85, 0.03); g.clip(); for (let i = 0; i < 14; i++) { g.fillStyle = i % 2 ? "#37a84b" : "#2f9e44"; g.fillRect((W * i) / 14, 0, W / 14 + 1, H); } g.restore();
    // os refletores
    for (const f of [0.1, 0.9]) { const x = W * f, y = H * 0.1; g.fillStyle = "#c9d3de"; g.fillRect(x - W * 0.003, y, W * 0.006, H * 0.16); const b = g.createRadialGradient(x, y, 2, x, y, H * 0.3); b.addColorStop(0, "rgba(255,255,240,.95)"); b.addColorStop(0.25, "rgba(255,255,220,.35)"); b.addColorStop(1, "rgba(255,255,255,0)"); if (!qual) { g.fillStyle = b; g.fillRect(x - H * 0.3, y - H * 0.3, H * 0.6, H * 0.6); } g.fillStyle = "#33414f"; g.fillRect(x - H * 0.07, y - H * 0.045, H * 0.14, H * 0.09); g.fillStyle = qual ? "#e9edf2" : "#fffef0"; for (let i = 0; i < 4; i++) for (let k = 0; k < 2; k++) { g.beginPath(); g.arc(x + (i - 1.5) * H * 0.032, y + (k - 0.5) * H * 0.04, H * 0.013, 0, 7); g.fill(); } }
    const t = textura(c); return new T.MeshStandardMaterial({ map: t, roughness: 0.6, emissive: "#ffffff", emissiveMap: t, emissiveIntensity: qual ? 0.12 : 0.22, name: "estadio" });
  });
  /** O chão da base: grama, madeira ou liso azul, com o desenho em metros. */
  const chaoDaBase = (arte, cor) => guardar("base|" + arte + cor, () => {
    if (arte === 3) return material(cor, { roughness: 0.55 }); const [c, g] = tela(512, 512), r = sorte(5 + arte); g.fillStyle = cor; g.fillRect(0, 0, 512, 512);
    if (arte === 1) for (let i = 0; i < 26000; i++) { const x = r() * 512, y = r() * 512; g.strokeStyle = ["rgba(20,70,20,.30)", "rgba(120,190,80,.30)", "rgba(200,230,120,.16)", "rgba(10,50,15,.28)"][i % 4]; g.lineWidth = 1.1; g.beginPath(); g.moveTo(x, y); g.lineTo(x + (r() - 0.5) * 5, y - 3 - r() * 6); g.stroke(); }
    else for (let i = 0; i < 6; i++) { const y = (i * 512) / 6; g.fillStyle = `rgba(${i % 2 ? "120,80,30" : "255,240,210"},.10)`; g.fillRect(0, y, 512, 512 / 6); for (let k = 0; k < 26; k++) { const yy = y + r() * 85; g.strokeStyle = `rgba(110,70,30,${0.05 + r() * 0.09})`; g.lineWidth = 0.6 + r() * 1.4; g.beginPath(); g.moveTo(0, yy); g.bezierCurveTo(170, yy + (r() - 0.5) * 9, 340, yy + (r() - 0.5) * 9, 512, yy); g.stroke(); } g.fillStyle = "rgba(70,45,20,.42)"; g.fillRect(0, y, 512, 1.6); g.fillRect(((i * 197) % 512), y, 1.6, 512 / 6); }
    const t = textura(c); t.wrapS = t.wrapT = T.RepeatWrapping; return new T.MeshStandardMaterial({ map: t, roughness: arte === 1 ? 0.95 : 0.5, name: "base" });
  });
  const tijolos = (cor) => guardar("tijolos|" + cor, () => { const [c, g] = tela(512, 512); g.fillStyle = cor; g.fillRect(0, 0, 512, 512); g.strokeStyle = mistura(cor, "#000000", 0.38); g.lineWidth = 5; for (let i = 0; i < 9; i++) { const y = (i * 512) / 9; g.beginPath(); g.moveTo(0, y); g.lineTo(512, y); g.stroke(); for (let k = 0; k < 6; k++) { const x = (k * 512) / 5 - (i % 2 ? 51 : 0); g.fillStyle = `rgba(255,255,255,${((i * 7 + k * 5) % 4) * 0.035})`; g.fillRect(x + 3, y + 3, 512 / 5 - 6, 512 / 9 - 6); g.beginPath(); g.moveTo(x, y); g.lineTo(x, y + 512 / 9); g.stroke(); } } return new T.MeshStandardMaterial({ map: textura(c), roughness: 0.5, name: "tijolos" }); });
  /** O furo redondo num painel, com o aro. */
  const comFuro = (L, A, r, y, mat, corAro) => { const s = placa(L, A, 0.03), f = new T.Path(); f.absarc(0, y, r, 0, Math.PI * 2, true); s.holes.push(f); const g = new T.ExtrudeGeometry(s, { depth: 0.03, bevelEnabled: false, curveSegments: 28 }); g.translate(0, 0, -0.015); const a = malha(new T.TorusGeometry(r + 0.006, 0.03, 10, 44), espuma(corAro)); a.position.set(0, y, 0.012); return [malha(g, mat), a]; };

  return {
    /** A espiral: a boca em (−raio, altura, −reto), de frente para +z; dá as voltas em torno da origem e termina na calha aberta. */
    espiral(d, cor, extra) {
      const r = d.diametro / 2, R = d.raio, s = d.espelhado ? -1 : 1, voltas = Math.max(1, Math.round(d.voltas)), y0 = d.altura + r + 0.02, y1 = (d.solo || 0.05) + r + 0.02, cores = [cor, (extra && extra.cor2) || cor, (extra && extra.cor3) || (extra && extra.cor2) || cor], arco = 2 * Math.PI * voltas, reto = Math.max(0.02, d.reto || 0), compArco = arco * R;
      const pontos = [V(-s * R, y0, -reto - 0.1)]; const n = 28 * voltas; for (let i = 0; i <= n; i++) { const t = i / n, a = arco * t, q = t < 0.06 ? t * t * 8.33 : t; pontos.push(V(-s * R * Math.cos(a), y0 + (y1 - y0) * (q - (t < 0.06 ? 0 : 0.03) * (1 - t)), R * Math.sin(a))); }
      const curva = new T.CatmullRomCurve3(pontos, false, "centripetal"), g = [], gomos = Math.max(4, Math.round(compArco / 0.78)), liso = cores.every((c) => c === cores[0]); curva.arcLengthDivisions = 400;
      class Parte extends T.Curve { constructor(a, b) { super(); this.a = a; this.b = b; } getPoint(t, alvo = new T.Vector3()) { return alvo.copy(curva.getPointAt(Math.min(1, this.a + (this.b - this.a) * t))); } }
      for (let i = 0; i < gomos; i++) {
        const c = cores[i % (cores[2] === cores[0] && !liso ? 2 : 3)], q = new Parte(i / gomos, (i + 1) / gomos); g.push(malha(new T.TubeGeometry(q, 14, r, 26, false), plastico(c)));
        for (const [t, dt] of [[i / gomos, 0.012], [(i + 1) / gomos, -0.012]]) { const f = malha(new T.CylinderGeometry(r + 0.03, r + 0.03, 0.022, 34, 1, true), plastico(c)), aba = malha(new T.RingGeometry(r - 0.004, r + 0.03, 34), plastico(c)), tt = Math.min(1, Math.max(0, t + dt / 6)), p = curva.getPointAt(tt), v = curva.getTangentAt(tt); f.quaternion.setFromUnitVectors(V(0, 1, 0), v); f.position.copy(p); aba.quaternion.setFromUnitVectors(V(0, 0, 1), v); aba.position.copy(p).addScaledVector(v, dt > 0 ? 0.011 : -0.011); g.push(f, aba); }
      }
      // a calha da saída: do tubo inteiro à meia-cana, para a frente
      const seg = 12, lado = 24, comp = 0.62, pos = [], idx = [], cf = cores[gomos % (cores[2] === cores[0] && !liso ? 2 : 3)]; for (let i = 0; i <= seg; i++) { const t = i / seg, ab = Math.PI * (0.04 + 0.5 * Math.pow(t, 0.6)), ra = r * (1.02 + 0.08 * t); for (let j = 0; j <= lado; j++) { const a = Math.PI / 2 + ab + ((Math.PI * 2 - 2 * ab) * j) / lado; pos.push(-s * R + Math.cos(a) * ra, y1 - 0.02 * t + Math.sin(a) * ra * (1 - 0.12 * t), comp * t); } } for (let i = 0; i < seg; i++) for (let j = 0; j < lado; j++) { const a = i * (lado + 1) + j, b = a + lado + 1; idx.push(a, b, a + 1, b, b + 1, a + 1); }
      const geo = new T.BufferGeometry(); geo.setAttribute("position", new T.Float32BufferAttribute(pos, 3)); geo.setAttribute("uv", new T.Float32BufferAttribute(new Float32Array((pos.length / 3) * 2), 2)); geo.setIndex(idx); geo.computeVertexNormals(); g.push(malha(geo, plastico(cf)));
      const em = (i, j) => { const o = (i * (lado + 1) + j) * 3; return V(pos[o], pos[o + 1], pos[o + 2]); }; g.push(fio(Array.from({ length: lado + 1 }, (_, j) => em(seg, j)), 0.018, plastico(cf), 40)); for (const j of [0, lado]) g.push(fio(Array.from({ length: seg + 1 }, (_, i) => em(i, j)), 0.018, plastico(cf), 22));
      // o mastro no meio e os braços que seguram os gomos
      const aco = material("#cfd5db", { metalness: 0.55, roughness: 0.35 }); if (R - r > 0.06) { const m = malha(new T.CylinderGeometry(0.032, 0.032, d.altura + r, 14), aco); m.position.y = (d.altura + r) / 2; g.push(m); }
      return g;
    },
    /** As pistas em onda: desce de −x para +x. */
    escorregador_onda(d, cor, extra) {
      const L = d.comprimento, H = d.altura, W = d.largura, n = Math.max(1, Math.round(d.pistas || 2)), lp = W / n, g = [], N = 34, cor2 = (extra && extra.cor2) || cor, perfil = (t) => { const c = t * L, plano = Math.min(0.14, L * 0.08), u = Math.min(1, Math.max(0, (c - plano) / (L - plano - 0.22))), s = u * u * (3 - 2 * u); return 0.07 + (H - 0.07) * (1 - (0.35 * u + 0.65 * s)) + (L > 1.9 ? Math.sin(u * Math.PI * 2) * 0.035 : 0); };
      for (let i = 0; i < n; i++) {
        const z0 = -W / 2 + i * lp, geo = new T.PlaneGeometry(L, lp, N, 8); geo.rotateX(-Math.PI / 2); const p = geo.attributes.position; for (let k = 0; k < p.count; k++) { const x = p.getX(k), z = p.getZ(k), u = (z / (lp / 2)); p.setXYZ(k, x, perfil((x + L / 2) / L) + Math.pow(Math.abs(u), 4) * 0.1, z0 + lp / 2 + z); } geo.computeVertexNormals(); g.push(malha(geo, plastico(i % 2 ? cor2 : cor)));
      }
      const linha = (z, alto) => Array.from({ length: 15 }, (_, i) => V(-L / 2 + (L * i) / 14, perfil(i / 14) + alto, z)); for (let i = 0; i <= n; i++) g.push(fio(linha(-W / 2 + i * lp, 0.105), i % n ? 0.022 : 0.034, plastico(cor), 40));
      // as laterais fechadas até embaixo, como a peça de fábrica
      for (const z of [-W / 2, W / 2]) { const s = new T.Shape(); s.moveTo(-L / 2, Math.max(0, perfil(0) - 0.32)); for (let i = 0; i <= 14; i++) s.lineTo(-L / 2 + (L * i) / 14, perfil(i / 14) + 0.1); for (let i = 14; i >= 0; i--) s.lineTo(-L / 2 + (L * i) / 14, Math.max(0, perfil(i / 14) - 0.14)); g.push((() => { const m = malha(new T.ShapeGeometry(s), plastico(cor)); m.position.z = z; return m; })()); }
      const fim = malha(caixa(0.05, 0.1, W), plastico(cor)); fim.position.set(L / 2 - 0.02, 0.05, 0); g.push(fim); return g;
    },
    tunel_tela(d, cor) {
      const L = d.comprimento, r = d.diametro / 2, geo = new T.CylinderGeometry(r, r, L, 30, 1, true); emMetros(geo, 2 * Math.PI * r, L); geo.rotateZ(Math.PI / 2); geo.translate(0, r, 0); const g = [malha(geo, furada(cor))], n = Math.max(2, Math.round(L / 0.5)); for (let i = 0; i <= n; i++) { const a = malha(new T.TorusGeometry(r, i % n ? 0.014 : 0.026, 8, 36), espuma(mistura(cor, "#000000", 0.12))); a.rotation.y = Math.PI / 2; a.position.set(-L / 2 + (L * i) / n, r, 0); g.push(a); } return g;
    },
    /** A rede em V: dois panos furados inclinados e a passarela estreita no meio. */
    rede_v(d, cor, extra) {
      const L = d.comprimento, W = d.largura / 2, A = d.altura, b = 0.13, H = Math.hypot(W - b, A), g = [], beira = espuma(mistura(cor, "#000000", 0.18)); for (const s of [-1, 1]) { const geo = emMetros(new T.PlaneGeometry(L, H), L, H), m = malha(geo, furada(cor)); m.position.set(0, A / 2, s * (W + b) / 2); m.rotation.x = s * Math.atan2(W - b, A); g.push(m); for (const [y, z] of [[A, W], [0.02, b]]) g.push(fio([V(-L / 2, y, s * z), V(0, y - 0.012, s * z), V(L / 2, y, s * z)], 0.02, beira, 8)); }
      const p = malha(caixa(L, 0.05, b * 2), espuma((extra && extra.cor2) || "#17191d")); p.position.y = 0.02; g.push(p); return g;
    },
    /** A onda de lona furada, com o rolinho nas beiras. `sobe`: quanto uma ponta fica acima da outra. */
    onda(d, cor, extra) {
      const L = d.comprimento, P = d.largura, A = d.amplitude || 0.09, c = Math.max(1, d.ciclos || 1), sobe = d.sobe || 0, n = Math.max(12, Math.round(L / 0.09)), f = (x) => Math.sin((x / L + 0.5) * Math.PI * 2 * c) * A + (x / L) * sobe, geo = emMetros(new T.PlaneGeometry(L, P, n, 1), L, P); geo.rotateX(-Math.PI / 2); const p = geo.attributes.position; for (let i = 0; i < p.count; i++) p.setY(i, f(p.getX(i))); geo.computeVertexNormals(); const g = [malha(geo, furada(cor))], m = espuma(cor), k = Math.max(9, 6 * c + 3);
      for (const z of [-P / 2, P / 2]) g.push(fio(Array.from({ length: k }, (_, i) => V(-L / 2 + (L * i) / (k - 1), f(-L / 2 + (L * i) / (k - 1)), z)), 0.019, m, k * 3)); for (const x of [-L / 2, L / 2]) { const b = malha(new T.CylinderGeometry(0.026, 0.026, P + 0.03, 10), espuma((extra && extra.cor2) || "#17191e")); b.rotation.x = Math.PI / 2; b.position.set(x, f(x), 0); g.push(b); } return g;
    },
    /** O aro grosso da torre redonda, com a rede inteira, em meia-lua (para passar) ou vazio. */
    argola(d, cor, extra) {
      const R = d.diametro / 2, g = [], G = new T.Group(), a = malha(new T.TorusGeometry(R, 0.05, 12, 52), espuma(cor)); a.rotation.x = Math.PI / 2; G.add(a); const cf = d.cheio === undefined ? 1 : d.cheio;
      if (cf > 0) { const de = cf < 1 ? 0 : 0, geo = new T.CircleGeometry(R, 40, de, Math.PI * 2 * cf), u = geo.attributes.uv; for (let i = 0; i < u.count; i++) u.setXY(i, u.getX(i) * Math.round(R / 0.15), u.getY(i) * Math.round(R / 0.15)); const m = malha(geo, furada((extra && extra.cor2) || cor)); m.rotation.x = -Math.PI / 2; m.position.y = 0.01; G.add(m); if (cf < 1) { const b = malha(new T.CylinderGeometry(0.04, 0.04, 2 * R, 12), espuma((extra && extra.cor2) || cor)); b.rotation.z = Math.PI / 2; G.add(b); } }
      G.rotation.z = ((d.inclina || 0) * Math.PI) / 180; g.push(G); return g;
    },
    arco_entrada(d, cor) { const L = d.largura / 2, A = d.altura, r = 0.035, m = espuma(cor), c = new T.CurvePath(); void c; const pts = [V(-L + r, 0, 0), V(-L + r, A * 0.3, 0)]; for (let i = 0; i <= 10; i++) { const a = Math.PI - (Math.PI * i) / 10; pts.push(V(Math.cos(a) * (L - r), A * 0.42 + Math.sin(a) * (A * 0.58 - r), 0)); } pts.push(V(L - r, A * 0.3, 0), V(L - r, 0, 0)); const base = malha(caixa(d.largura, 0.07, 0.1), m); base.position.y = 0; return [fio(pts, r, m, 60), base]; },
    almofada(d, cor) { return [macio(d.largura, d.altura, d.profundidade, cor, 0.05)]; },
    varas(d, cor) { const n = Math.max(2, Math.round(d.quantidade)), g = [], m = espuma(cor), corda = material("#1f2937"); for (let i = 0; i < n; i++) { const x = -d.largura / 2 + (d.largura * i) / (n - 1), a = d.altura - 0.14, v = malha(new T.CapsuleGeometry(0.034, Math.max(0.1, a - 0.07), 5, 12), m); v.position.set(x, a / 2, (i % 2 ? 0.16 : -0.16)); const c = malha(new T.CylinderGeometry(0.006, 0.006, 0.14, 6), corda); c.position.set(x, d.altura - 0.07, i % 2 ? 0.16 : -0.16); g.push(v, c); } for (const z of [-0.16, 0.16]) { const b = malha(new T.CylinderGeometry(0.024, 0.024, d.largura + 0.14, 10), m); b.rotation.z = Math.PI / 2; b.position.set(0, d.altura, z); g.push(b); } return g; },
    tela_furada(d, cor, extra) { const s = placa(d.largura, d.altura, 0.12), geo = new T.ShapeGeometry(s, 6), p = geo.attributes.position, u = geo.attributes.uv; for (let i = 0; i < u.count; i++) u.setXY(i, p.getX(i) / 0.3, p.getY(i) / 0.3); const b = s.getPoints(6).map((q) => V(q.x, q.y, 0)); b.push(b[0].clone()); void extra; return [malha(geo, furada(cor)), malha(new T.TubeGeometry(new T.CatmullRomCurve3(b, true, "catmullrom", 0.1), 70, 0.024, 8, true), espuma(cor))]; },
    /** O painel de tijolos com a janela em arco. */
    janela_castelo(d, cor, extra) {
      const L = d.largura, A = d.altura, l = L * 0.27, y0 = A * 0.24, y1 = A * 0.52, s = placa(L, A, 0.02), f = new T.Path(); f.moveTo(-l, y0); f.lineTo(-l, y1); f.absarc(0, y1, l, Math.PI, 0, true); f.lineTo(l, y0); f.closePath(); s.holes.push(f); const geo = new T.ExtrudeGeometry(s, { depth: 0.03, bevelEnabled: false, curveSegments: 18 }), p = geo.attributes.position, u = geo.attributes.uv; for (let i = 0; i < u.count; i++) u.setXY(i, p.getX(i) / L + 0.5, p.getY(i) / A); geo.translate(0, 0, -0.015);
      const m = espuma((extra && extra.cor2) || "#b4e04a"), aro = [V(-l, y0, 0), V(-l, y1, 0)]; for (let i = 1; i < 12; i++) { const a = Math.PI - (Math.PI * i) / 12; aro.push(V(Math.cos(a) * l, y1 + Math.sin(a) * l, 0)); } aro.push(V(l, y1, 0), V(l, y0, 0)); const b = malha(caixa(l * 2 + 0.12, 0.06, 0.09), m); b.position.set(0, y0, 0); const g = [malha(geo, tijolos(cor)), fio(aro, 0.03, m, 50), b]; for (const x of [-l / 2.6, l / 2.6]) { const v = malha(new T.CylinderGeometry(0.014, 0.014, y1 + l * 0.9 - y0, 8), m); v.position.set(x, (y0 + y1 + l * 0.9) / 2, 0); g.push(v); } return g;
    },
    janela_x(d, cor, extra) { const L = d.largura, A = d.altura, r = Math.min(L, A) * 0.36, aro = (extra && (extra.cor3 || extra.cor2)) || "#facc15", m = espuma((extra && extra.cor2) || "#facc15"), g = comFuro(L, A, r, A / 2, material(cor, { roughness: 0.42 }), aro); for (const a of [Math.PI / 4, -Math.PI / 4]) { const b = malha(new T.CylinderGeometry(0.026, 0.026, r * 2, 10), m); b.position.y = A / 2; b.rotation.z = a; g.push(b); } return g; },
    painel_estadio(d, cor) { const L = d.largura, A = d.altura, b = malha(caixa(L, A, 0.03), material(cor)), m = malha(new T.PlaneGeometry(L, A), estadio(L, A, Math.round(d.arte || 0))); b.position.y = A / 2; m.position.set(0, A / 2, 0.017); m.castShadow = false; return [b, m]; },
    degraus_espuma(d, cor, extra) { const n = Math.max(1, Math.round(d.degraus)), s = 0.3, cor2 = (extra && extra.cor2) || mistura(cor, "#ffffff", 0.28); return Array.from({ length: n }, (_, k) => { const m = macio(s, (d.altura * (k + 1)) / n, d.largura, k % 2 ? cor2 : cor, 0.03); m.position.x = -(n * s) / 2 + (k + 0.5) * s; return m; }); },
    colchonete(d, cor) { const m = macio(d.largura, d.espessura, d.profundidade, cor, 0.025); return [m]; },
    disco(d, cor) { const g = new T.CylinderGeometry(d.diametro / 2 - 0.02, d.diametro / 2, d.espessura, 56); g.translate(0, d.espessura / 2, 0); return [malha(g, espuma(cor))]; },
    base_chao(d, cor) { const L = d.largura, P = d.profundidade, s = placa(L, P, Math.min(0.55, L / 3, P / 3)), geo = new T.ExtrudeGeometry(s, { depth: d.espessura, bevelEnabled: false, curveSegments: 14 }); geo.translate(0, -P / 2, 0); geo.rotateX(-Math.PI / 2); const p = geo.attributes.position, u = geo.attributes.uv; for (let i = 0; i < u.count; i++) u.setXY(i, p.getX(i) / 1.5, p.getZ(i) / 1.5); const m = malha(geo, chaoDaBase(Math.round(d.arte || 1), cor)); m.castShadow = false; return [m]; },
    triangulo(d, cor) { const k = d.pendurado ? -1 : 1, s = new T.Shape([[-d.largura / 2, 0], [d.largura / 2, 0], [0, k * d.altura]].map(([x, y]) => new T.Vector2(x, y))), g = new T.ExtrudeGeometry(s, { depth: d.profundidade, bevelEnabled: false }); g.translate(0, 0, -d.profundidade / 2); return [malha(g, espuma(cor))]; },
    /** A piscina cheia de bolinhas: a camada de cima inteira, sem buraco. As cores: as do projeto ou as cinco de sempre. */
    piscina(d, cor, extra) {
      const L = d.largura, P = d.profundidade, A = d.altura, e = 0.1, g = [], parede = espuma(cor), Li = L - 2 * e, Pi = P - 2 * e; for (const [l, p, x, z] of [[L, e, 0, P / 2 - e / 2], [L, e, 0, -P / 2 + e / 2], [e, Pi, L / 2 - e / 2, 0], [e, Pi, -L / 2 + e / 2, 0]]) { const b = malha(caixa(l, A, p), parede); b.position.set(x, A / 2, z); g.push(b); }
      const cs = extra && extra.cor2 ? [extra.cor2, extra.cor3 || extra.cor2, extra.cor2] : ["#ef4444", "#facc15", "#2563eb", "#22c55e", "#ec4899"], passo = Math.max(0.076, Math.sqrt((Li * Pi) / 1500)), r = passo * 0.54, nx = Math.floor(Li / passo), nz = Math.floor(Pi / (passo * 0.87)), s = sorte(Math.round(L * 1000 + P * 37)), por = cs.map(() => []), molde = new T.SphereGeometry(r, 8, 4, 0, Math.PI * 2, 0, Math.PI * 0.55), y = A * 0.78;
      const cheio = malha(caixa(Li, 0.02, Pi), espuma(mistura(cs[0], "#1b2430", 0.45))); cheio.position.y = y - r * 0.35; cheio.castShadow = false; g.push(cheio); for (let k = 0; k < nz; k++) for (let i = 0; i < nx; i++) { const q = molde.clone(); q.translate(-Li / 2 + (i + 0.5 + (k % 2 ? 0.25 : -0.25)) * (Li / nx), y - r * 0.55 + s() * r * 0.9, -Pi / 2 + (k + 0.5) * (Pi / nz)); por[Math.floor(s() * cs.length)].push(q); }
      cs.forEach((c, i) => { if (por[i].length) { const m = malha(h.juntar(por[i]), material(c, { roughness: 0.28, envMapIntensity: 1.2 })); m.castShadow = false; g.push(m); } }); return g;
    },
    boca_do_painel(d, cor, extra) { return comFuro(d.largura, d.altura, d.furo, d.alto, material(cor, { roughness: 0.35 }), (extra && extra.cor2) || "#ffe01b"); },
  };
}
