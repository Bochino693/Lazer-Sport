/* ======================================================================
   OS OBJETOS 3D NOVOS do Arquiteto: uma RECEITA é uma lista de formas
   simples (caixa, cilindro, esfera, anel, tubo, letreiro...) com medida,
   lugar e cor. É dado, nunca código: por isso o Claude pode criar um
   objeto novo e a tela desenha na hora, sem risco nenhum.

   O mesmo formato serve para as duas coisas:
     * a BIBLIOTECA daqui (as máquinas que ainda não estão no catálogo);
     * os objetos criados na conversa (guardados no banco, ObjetoCriado).

   Todo objeto de receita é ilustrativo: as medidas valem, o desenho é para
   ver o lugar e a ideia. A tela e as pranchas dizem isso.

   Receita: { nome, w, h, d, partes: [parte] } (em metros, base em y = 0,
   meio em x = z = 0, a frente em +z).
   Parte: { f: forma, p: [x, y, z] (o MEIO dela), t: [medidas], r: [rx, ry,
   rz] em graus, cor, acab, nome, texto, pontos, rep }.
   Formas e medidas (t):
     caixa [larg, alt, prof, canto]     cilindro [diâm, alt, diâm de cima]
     esfera [dx, dy, dz]                cone [diâm, alt]
     anel [diâm, grossura, graus]       capsula [diâm, comprimento]
     cunha [larg, alt, prof] (alta atrás, desce para a frente)
     tubo [grossura] com `pontos`       letreiro [larg, alt] com `texto`
     disco [diâm, grossura] (de frente) tela [larg, alt] (acesa)
   rep: { n, giro: "x"|"y"|"z" } repete em volta do eixo; { n, passo: [x,y,z] } repete em linha.
   ====================================================================== */
export const FORMAS = ["caixa", "cilindro", "esfera", "cone", "anel", "capsula", "cunha", "tubo", "letreiro", "disco", "tela"];
export const ACABAMENTOS = ["fosco", "brilho", "metal", "luz", "vidro", "espuma"];
export const MAX_PARTES = 160;
export const AVISO = "Objeto 3D meramente ilustrativo. As medidas são as do cadastro.";

const num = (v, a, b, p = 0) => { const n = Number(v); return Number.isFinite(n) ? Math.max(a, Math.min(b, n)) : p; };
const tri = (v, a, b, p = [0, 0, 0]) => [0, 1, 2].map((i) => num(Array.isArray(v) ? v[i] : undefined, a, b, p[i]));
const COR = /^#[0-9a-f]{6}$/i;
/** A receita só com o que a tela sabe desenhar (a do Claude passa aqui e no servidor). Devolve null se não sobrar nada. */
export function conferirReceita(r) {
  if (!r || !Array.isArray(r.partes)) return null;
  const partes = [];
  for (const q of r.partes.slice(0, MAX_PARTES)) {
    if (!q || !FORMAS.includes(q.f)) continue;
    const s = { f: q.f, p: tri(q.p, -15, 15), t: (Array.isArray(q.t) ? q.t : []).slice(0, 4).map((v) => num(v, 0, 360, 0.1)), cor: COR.test(q.cor || "") ? q.cor : "#94a3b8" };
    if (q.r && q.r.some((v) => v)) s.r = tri(q.r, -360, 360);
    if (ACABAMENTOS.includes(q.acab)) s.acab = q.acab;
    if (q.nome) s.nome = String(q.nome).slice(0, 60);
    if (q.f === "letreiro") s.texto = String(q.texto || "").slice(0, 24);
    if (q.f === "tubo") { s.pontos = (q.pontos || []).slice(0, 24).map((p) => tri(p, -15, 15)); if (s.pontos.length < 2) continue; }
    if (q.rep && q.rep.n > 1) { const n = Math.round(num(q.rep.n, 2, 24, 2)); if (["x", "y", "z"].includes(q.rep.giro)) s.rep = { n, giro: q.rep.giro }; else if (Array.isArray(q.rep.passo)) s.rep = { n, passo: tri(q.rep.passo, -5, 5) }; }
    partes.push(s);
  }
  if (!partes.length) return null;
  return { nome: String(r.nome || "Objeto").slice(0, 80), w: num(r.w, 0.1, 15, 1), h: num(r.h, 0.05, 12, 1), d: num(r.d, 0.1, 15, 1), partes };
}

/* ---------------------------------------------------------------- o desenho (three.js) */
const JEITO = { fosco: { roughness: 0.75, metalness: 0.02 }, brilho: { roughness: 0.22, metalness: 0.05 }, metal: { roughness: 0.28, metalness: 0.75 }, espuma: { roughness: 0.95, metalness: 0 } };
/** desenhar(receita, w, h, d, { cores, texturaDoTexto }) -> [malhas], na medida pedida. */
export function criarReceitas(T, h) {
  const telas = new Map();
  function textura(chave, larg, alt, pintar) {
    if (telas.has(chave)) return telas.get(chave);
    const c = document.createElement("canvas"); c.width = 512; c.height = Math.max(32, Math.min(512, Math.round((512 * alt) / larg)));
    pintar(c.getContext("2d"), c.width, c.height);
    const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 4; telas.set(chave, t); return t;
  }
  const letreiro = (texto, larg, alt, cor) => textura(`l|${texto}|${(larg / alt).toFixed(2)}|${cor}`, larg, alt, (g, w, a) => {
    g.fillStyle = cor; g.fillRect(0, 0, w, a); let s = a * 0.62; g.font = `900 ${s}px "Arial Rounded MT Bold", "Trebuchet MS", Arial, sans-serif`; const m = g.measureText(texto).width; if (m > w * 0.9) s *= (w * 0.9) / m;
    g.font = `900 ${s}px "Arial Rounded MT Bold", "Trebuchet MS", Arial, sans-serif`; g.textAlign = "center"; g.textBaseline = "middle"; g.lineJoin = "round"; g.lineWidth = s * 0.16; g.strokeStyle = "rgba(15,23,42,.55)"; g.strokeText(texto, w / 2, a / 2 + s * 0.04); g.fillStyle = "#ffffff"; g.fillText(texto, w / 2, a / 2 + s * 0.04);
  });
  const tela = (cor, larg, alt) => textura(`t|${cor}|${(larg / alt).toFixed(1)}`, larg, alt, (g, w, a) => {
    const f = g.createLinearGradient(0, 0, w, a); f.addColorStop(0, cor); f.addColorStop(1, "#0b1020"); g.fillStyle = f; g.fillRect(0, 0, w, a);
    const r = h.aleatorio ? h.aleatorio(cor.length * 97 + w) : Math.random; for (let i = 0; i < 26; i++) { g.fillStyle = ["#ffffff", "#facc15", "#22d3ee", "#f472b6"][i % 4]; g.globalAlpha = 0.25 + r() * 0.6; const s = 4 + r() * 18; g.beginPath(); g.arc(r() * w, r() * a, s, 0, 7); g.fill(); } g.globalAlpha = 1;
    g.fillStyle = "#ffffff"; g.font = `900 ${a * 0.2}px Arial, sans-serif`; g.textAlign = "center"; g.fillText("JOGAR", w / 2, a * 0.58);
  });
  function material(q, cor) {
    if (q.acab === "luz") return h.material(cor, { emissive: cor, emissiveIntensity: 0.85, roughness: 0.4 });
    if (q.acab === "vidro") return h.material(cor, { transparent: true, opacity: 0.26, roughness: 0.05, metalness: 0.1, side: T.DoubleSide });
    return h.material(cor, JEITO[q.acab] || {});
  }
  function geometria(q) {
    const t = q.t, v = (i, p) => (t[i] > 0 ? t[i] : p);
    switch (q.f) {
      case "caixa": {
        const w = v(0, 0.2), a = v(1, 0.2), p = v(2, 0.2), r = Math.min(v(3, 0), w / 2.01, a / 2.01, p / 2.01);
        if (r < 0.006) return new T.BoxGeometry(w, a, p);
        const s = new T.Shape(), x = w / 2 - r, y = a / 2 - r; s.moveTo(-x, -a / 2 + 0); s.lineTo(x, -a / 2); s.absarc(x, -y, r, -Math.PI / 2, 0); s.lineTo(w / 2, y); s.absarc(x, y, r, 0, Math.PI / 2); s.lineTo(-x, a / 2); s.absarc(-x, y, r, Math.PI / 2, Math.PI); s.lineTo(-w / 2, -y); s.absarc(-x, -y, r, Math.PI, 1.5 * Math.PI);
        const b = Math.min(r, p / 2.2) * 0.55, g = new T.ExtrudeGeometry(s, { depth: Math.max(0.001, p - 2 * b), bevelEnabled: true, bevelSize: b * 0.6, bevelOffset: -b * 0.6, bevelThickness: b, bevelSegments: 2, curveSegments: 5 }); g.translate(0, 0, -p / 2 + b); return g;
      }
      case "cilindro": return new T.CylinderGeometry(v(2, v(0, 0.2)) / 2, v(0, 0.2) / 2, v(1, 0.2), 28);
      case "esfera": { const g = new T.SphereGeometry(0.5, 24, 16); g.scale(v(0, 0.2), v(1, v(0, 0.2)), v(2, v(0, 0.2))); return g; }
      case "cone": return new T.ConeGeometry(v(0, 0.2) / 2, v(1, 0.2), 24);
      case "anel": return new T.TorusGeometry(Math.max(0.01, (v(0, 0.4) - v(1, 0.05)) / 2), v(1, 0.05) / 2, 10, 36, ((v(2, 360)) * Math.PI) / 180);
      case "capsula": return new T.CapsuleGeometry(v(0, 0.2) / 2, Math.max(0.001, v(1, 0.4) - v(0, 0.2)), 6, 18);
      case "cunha": { const w = v(0, 0.4) / 2, a = v(1, 0.4), p = v(2, 0.4) / 2, s = new T.Shape(); s.moveTo(p, 0); s.lineTo(-p, 0); s.lineTo(-p, a); s.lineTo(p, 0); const g = new T.ExtrudeGeometry(s, { depth: 2 * w, bevelEnabled: false }); g.translate(0, -a / 2, -w); g.rotateY(-Math.PI / 2); return g; }
      case "disco": { const g = new T.CylinderGeometry(v(0, 0.4) / 2, v(0, 0.4) / 2, v(1, 0.04), 36); g.rotateX(Math.PI / 2); return g; }
      case "tubo": return new T.TubeGeometry(new T.CatmullRomCurve3(q.pontos.map((p) => new T.Vector3(...p)), false, "catmullrom", 0.35), Math.max(8, q.pontos.length * 7), Math.max(0.004, v(0, 0.05) / 2), 10);
      default: return new T.PlaneGeometry(v(0, 0.4), v(1, 0.2));
    }
  }
  const RAD = Math.PI / 180;
  return function desenhar(receita, w, alt, d, op = {}) {
    const sx = w / receita.w, sy = alt / receita.h, sz = d / receita.d, g = new T.Group();
    g.scale.set(sx, sy, sz);
    for (const q of receita.partes) {
      const cor = (op.cores && op.cores[q.cor.toLowerCase()]) || q.cor;
      let mat;
      if (q.f === "letreiro") { const t = letreiro(q.texto || "", q.t[0] || 1, q.t[1] || 0.3, cor); mat = new T.MeshStandardMaterial({ map: t, emissive: "#ffffff", emissiveMap: t, emissiveIntensity: 0.5, roughness: 0.5, side: T.DoubleSide }); } else if (q.f === "tela") { const t = tela(cor, q.t[0] || 1, q.t[1] || 0.6); mat = new T.MeshStandardMaterial({ map: t, emissive: "#ffffff", emissiveMap: t, emissiveIntensity: 0.7, roughness: 0.3, side: T.DoubleSide }); } else mat = material(q, cor);
      const geo = geometria(q), n = q.rep ? q.rep.n : 1;
      for (let i = 0; i < n; i++) {
        const m = h.malha(geo, mat); if (q.acab === "vidro") m.castShadow = false;
        if (q.f === "tubo") m.position.set(...q.p); else m.position.set(...q.p);
        if (q.r) m.rotation.set(q.r[0] * RAD, q.r[1] * RAD, q.r[2] * RAD);
        if (q.nome) m.name = q.nome;
        m.userData.corDaReceita = q.cor.toLowerCase();
        if (q.rep && q.rep.passo) m.position.add(new T.Vector3(...q.rep.passo).multiplyScalar(i));
        if (q.rep && q.rep.giro && i) { const eixo = new T.Group(), c = new T.Group(); eixo.rotation[q.rep.giro] = (i / n) * 2 * Math.PI; c.add(m); eixo.add(c); if (q.rep.em) eixo.position.set(...q.rep.em); g.add(eixo); } else g.add(m);
      }
    }
    return [g];
  };
}

/* ---------------------------------------------------------------- a biblioteca: máquinas que ainda não estão no catálogo */
const cx = (p, t, cor, x = {}) => ({ f: "caixa", p, t, cor, ...x }), cl = (p, t, cor, x = {}) => ({ f: "cilindro", p, t, cor, ...x }), es = (p, t, cor, x = {}) => ({ f: "esfera", p, t, cor, ...x }), lt = (p, t, texto, cor, x = {}) => ({ f: "letreiro", p, t, texto, cor, ...x }), tl = (p, t, cor, x = {}) => ({ f: "tela", p, t, cor, ...x }), an = (p, t, cor, x = {}) => ({ f: "anel", p, t, cor, ...x }), ds = (p, t, cor, x = {}) => ({ f: "disco", p, t, cor, ...x }), tb = (pontos, g, cor, x = {}) => ({ f: "tubo", p: [0, 0, 0], t: [g], pontos, cor, ...x });
const B = { acab: "brilho" }, M = { acab: "metal" }, LZ = { acab: "luz" }, V = { acab: "vidro" }, EP = { acab: "espuma" };
const roda = (n, raio, f) => Array.from({ length: n }, (_, i) => f((i / n) * 2 * Math.PI, i)).flat();
const CORES6 = ["#ef4444", "#f59e0b", "#facc15", "#22c55e", "#3b82f6", "#a855f7"];

export const BIBLIOTECA = {
  bateria: { nome: "Bateria musical", idade: "a partir de 6 anos", texto: "Tambores que acendem no ritmo da tela.", w: 1.6, h: 2.2, d: 1.5, partes: [
    cx([0, 0.08, 0], [1.6, 0.16, 1.5, 0.06], "#312e81", B), cx([0, 1.15, -0.6], [1.5, 2, 0.26, 0.06], "#4c1d95", B), tl([0, 1.42, -0.455], [1.26, 0.72], "#7c3aed"), lt([0, 2.02, -0.455], [1.3, 0.24], "BATERIA", "#db2777"),
    ...[[-0.5, 0.82, 0.02, 0.4, "#ef4444"], [-0.17, 0.95, -0.12, 0.34, "#facc15"], [0.17, 0.95, -0.12, 0.34, "#22c55e"], [0.5, 0.82, 0.02, 0.4, "#3b82f6"]].flatMap(([x, y, z, t, c]) => [cl([x, y, z], [t, 0.2], c, { ...B, r: [16, 0, 0] }), cl([x, y + 0.105, z + 0.03], [t * 0.9, 0.02], "#f8fafc", { ...LZ, r: [16, 0, 0] }), cl([x, y / 2, z], [0.05, y], "#94a3b8", M)]),
    ds([0, 0.42, 0.02], [0.56, 0.36], "#db2777", B), ds([0, 0.42, 0.21], [0.48, 0.02], "#fdf2f8", LZ), ...[-0.68, 0.68].flatMap((x) => [cl([x, 0.68, -0.28], [0.03, 1.2], "#94a3b8", M), cl([x, 1.28, -0.28], [0.42, 0.02], "#fbbf24", { ...M, r: [12, 0, x > 0 ? 10 : -10] })]),
    cl([0, 0.3, 0.52], [0.09, 0.42], "#94a3b8", M), cl([0, 0.54, 0.52], [0.36, 0.09], "#111827", EP)] },
  danca: { nome: "Pista de dança", idade: "a partir de 7 anos", texto: "Dois lugares, com setas que acendem no chão.", w: 2, h: 2.3, d: 2.1, partes: [
    cx([0, 0.1, 0.3], [2, 0.2, 1.5, 0.05], "#1e1b4b", B), ...[-0.5, 0.5].flatMap((x) => [[0, 0, "#0f172a"], [0, -0.3, "#22d3ee"], [0, 0.3, "#22d3ee"], [-0.3, 0, "#f472b6"], [0.3, 0, "#f472b6"]].map(([a, b, c]) => cx([x + a, 0.215, 0.32 + b], [0.27, 0.03, 0.27], c, c === "#0f172a" ? {} : LZ))),
    cx([0, 1.2, -0.75], [1.9, 2.1, 0.5, 0.08], "#4338ca", B), tl([0, 1.5, -0.485], [1.5, 0.86], "#ec4899"), lt([0, 2.12, -0.485], [1.6, 0.26], "DANÇA", "#7c3aed"), cx([0, 0.86, -0.4], [1.4, 0.12, 0.26, 0.04], "#1e1b4b", B), ...[-0.2, 0.2].map((x) => cl([x, 0.94, -0.36], [0.1, 0.05], "#facc15", LZ)),
    ...[-0.8, 0.8].flatMap((x) => [ds([x, 0.5, -0.49], [0.34, 0.03], "#0f172a"), ds([x, 0.5, -0.47], [0.16, 0.03], "#22d3ee", LZ)]), ...[-0.5, 0.5].map((x) => tb([[x - 0.36, 0.2, -0.3], [x - 0.36, 1, -0.24], [x + 0.36, 1, -0.24], [x + 0.36, 0.2, -0.3]], 0.05, "#f8fafc", M))] },
  roleta: { nome: "Roda de prêmios", idade: "a partir de 4 anos", texto: "Gira a roda e ganha tíquetes.", w: 1.3, h: 2.4, d: 0.9, partes: [
    cx([0, 0.4, 0], [1.3, 0.8, 0.9, 0.08], "#dc2626", B), cx([0, 1.55, -0.2], [1.2, 1.6, 0.34, 0.1], "#7f1d1d", B), ds([0, 1.5, 0], [1.1, 0.08], "#facc15", M), ...roda(12, 0, (g, i) => [ds([Math.sin(g) * 0.38, 1.5 + Math.cos(g) * 0.38, 0.055], [0.19, 0.03], CORES6[i % 6], LZ), cl([Math.sin(g) * 0.52, 1.5 + Math.cos(g) * 0.52, 0.06], [0.035, 0.06], "#f8fafc", { ...M, r: [90, 0, 0] })]),
    ds([0, 1.5, 0.07], [0.46, 0.05], "#1e3a8a", B), ds([0, 1.5, 0.11], [0.2, 0.06], "#facc15", M), { f: "cone", p: [0, 2.1, 0.08], t: [0.14, 0.24], r: [180, 0, 0], cor: "#f8fafc", acab: "brilho" }, lt([0, 2.29, 0.0], [1.0, 0.2], "GIRE", "#f59e0b"), cx([0, 0.62, 0.42], [0.7, 0.28, 0.14, 0.04], "#fbbf24", B), cl([0, 0.8, 0.42], [0.18, 0.08], "#22c55e", LZ), cx([0.4, 0.42, 0.455], [0.2, 0.05, 0.03], "#0f172a"), tb([[0.5, 1, 0.1], [0.62, 1.3, 0.2], [0.58, 1.6, 0.25]], 0.05, "#94a3b8", M), es([0.58, 1.66, 0.25], [0.12], "#ef4444", B)] },
  batebate: { nome: "Carrinho bate-bate", idade: "a partir de 3 anos", texto: "Bateria recarregável, gira no lugar. Um carrinho; a pista é à parte.", w: 1.2, h: 0.9, d: 1.2, partes: [
    an([0, 0.2, 0], [1.2, 0.24], "#111827", { r: [90, 0, 0], ...EP }), cl([0, 0.3, 0], [0.94, 0.28, 0.86], "#f97316", B), an([0, 0.42, 0], [0.96, 0.05], "#fde047", { r: [90, 0, 0], ...LZ }), cx([0, 0.48, -0.12], [0.52, 0.12, 0.44, 0.05], "#1f2937", EP), cx([0, 0.7, -0.33], [0.54, 0.4, 0.12, 0.06], "#1f2937", { ...EP, r: [-10, 0, 0] }), cx([0, 0.52, 0.28], [0.5, 0.18, 0.2, 0.06], "#ea580c", B), ...[-0.34, 0.34].flatMap((x) => [cl([x, 0.62, 0.02], [0.04, 0.28], "#cbd5e1", M), es([x, 0.77, 0.02], [0.11], "#22d3ee", LZ)]), ...[-0.22, 0.22].map((x) => es([x, 0.44, 0.42], [0.13, 0.1, 0.08], "#fef9c3", LZ))] },
  moto: { nome: "Moto de corrida", idade: "a partir de 8 anos", texto: "Simulador: a moto inclina com o corpo.", w: 1, h: 2.1, d: 2.2, partes: [
    cx([0, 0.09, 0.05], [0.95, 0.18, 2.1, 0.05], "#111827", B), cx([0, 1.1, -0.9], [1, 2, 0.36, 0.08], "#b91c1c", B), tl([0, 1.42, -0.715], [0.86, 0.56], "#2563eb"), lt([0, 1.93, -0.715], [0.9, 0.22], "CORRIDA", "#dc2626"),
    an([0, 0.45, 0.85], [0.6, 0.13], "#111827", { r: [0, 90, 0] }), an([0, 0.45, -0.32], [0.6, 0.13], "#111827", { r: [0, 90, 0] }), ds([0, 0.45, 0.85], [0.34, 0.08], "#cbd5e1", { ...M, r: [0, 90, 0] }), ds([0, 0.45, -0.32], [0.34, 0.08], "#cbd5e1", { ...M, r: [0, 90, 0] }), cx([0, 0.62, 0.25], [0.3, 0.34, 0.72, 0.1], "#1f2937", B), { f: "capsula", p: [0, 0.86, 0.08], t: [0.36, 0.72], r: [80, 0, 0], cor: "#dc2626", acab: "brilho" }, cx([0, 0.92, 0.62], [0.28, 0.1, 0.62, 0.05], "#111827", { ...EP, r: [10, 0, 0] }), cx([0, 0.96, 0.98], [0.2, 0.14, 0.24, 0.05], "#dc2626", { ...B, r: [25, 0, 0] }), cx([0, 0.88, -0.3], [0.34, 0.34, 0.26, 0.08], "#ef4444", { ...B, r: [-18, 0, 0] }), tb([[-0.36, 1.02, -0.06], [-0.18, 1.08, -0.2], [0.18, 1.08, -0.2], [0.36, 1.02, -0.06]], 0.05, "#94a3b8", M), ...[-0.36, 0.36].map((x) => cl([x, 1.02, -0.05], [0.065, 0.16], "#111827", { r: [0, 0, 90], ...EP })), es([0, 0.9, -0.44], [0.2, 0.14, 0.06], "#fef9c3", LZ), ...[-0.12, 0.12].map((x) => cl([x, 0.42, 0.66], [0.09, 0.5], "#cbd5e1", { ...M, r: [80, 0, 0] }))].filter(Boolean) },
  martelo: { nome: "Martelo de força", idade: "a partir de 6 anos", texto: "Bate na almofada e a luz sobe até o sino.", w: 1.1, h: 2.6, d: 1.3, partes: [
    cx([0, 0.12, 0.1], [1.1, 0.24, 1.1, 0.06], "#1e3a8a", B), cl([0, 0.31, 0.28], [0.52, 0.16], "#dc2626", EP), an([0, 0.3, 0.28], [0.62, 0.07], "#facc15", { r: [90, 0, 0], ...LZ }), cx([0, 1.4, -0.45], [0.62, 2.3, 0.26, 0.08], "#2563eb", B), ...Array.from({ length: 10 }, (_, i) => cx([0, 0.62 + i * 0.16, -0.31], [0.3 + i * 0.012, 0.1, 0.03], CORES6[Math.min(5, Math.floor(i / 2))], LZ)), es([0, 2.42, -0.28], [0.3, 0.26, 0.2], "#fbbf24", M), lt([0, 2.24, -0.31], [0.56, 0.12], "FORÇA", "#dc2626"), tb([[0.42, 0.3, 0.3], [0.46, 0.7, 0.1], [0.44, 1.05, -0.1]], 0.05, "#b45309"), cl([0.44, 1.12, -0.12], [0.24, 0.36], "#ef4444", { ...EP, r: [0, 0, 90] })] },
  cabinefoto: { nome: "Cabine de foto", idade: "todas", texto: "Foto na hora, com fundo e adereços.", w: 1.7, h: 2.1, d: 0.95, partes: [
    cx([-0.5, 1.05, 0], [0.7, 2.1, 0.95, 0.06], "#db2777", B), cx([0.82, 1.05, 0], [0.06, 2.1, 0.95], "#db2777", B), cx([0.33, 2.03, 0], [1.02, 0.14, 0.95, 0.04], "#be185d", B), cx([0.33, 0.06, 0], [1.02, 0.12, 0.95], "#831843"), cx([0.33, 1.05, -0.44], [1.0, 1.95, 0.05], "#fce7f3"), cl([0.45, 0.32, -0.05], [0.36, 0.42], "#111827", M), cl([0.45, 0.56, -0.05], [0.42, 0.08], "#facc15", EP), ...Array.from({ length: 7 }, (_, i) => cl([0.02 + i * 0.075, 1.35, 0.42 + (i % 2) * 0.03], [0.085, 1.25], i % 2 ? "#6d28d9" : "#7c3aed", EP)), lt([-0.5, 1.82, 0.482], [0.6, 0.24], "FOTO", "#7c3aed"), ds([-0.5, 1.2, 0.48], [0.42, 0.05], "#f8fafc", LZ), ds([-0.5, 1.2, 0.51], [0.26, 0.05], "#0f172a", B), ds([-0.5, 1.2, 0.54], [0.12, 0.03], "#38bdf8", B), ...[0, 1, 2].map((i) => cx([-0.66 + i * 0.16, 0.62, 0.485], [0.13, 0.2, 0.02], ["#fde68a", "#a7f3d0", "#bfdbfe"][i])), an([0.33, 2.12, 0.42], [0.18, 0.03], "#fde047", LZ)] },
  karaoke: { nome: "Cabine de karaokê", idade: "todas", texto: "Vidro acústico, banco e tela com as letras.", w: 2, h: 2.4, d: 1.6, partes: [
    cx([0, 0.06, 0], [2, 0.12, 1.6, 0.04], "#1e1b4b", B), cx([0, 2.32, 0], [2, 0.16, 1.6, 0.05], "#4c1d95", B), cx([0, 1.2, -0.76], [1.96, 2.2, 0.08], "#312e81"), ...[-0.96, 0.96].flatMap((x) => [cx([x, 1.2, 0.02], [0.03, 2.1, 1.44], "#a5b4fc", V), cl([x, 1.2, 0.74], [0.08, 2.2], "#7c3aed", M)]), cx([-0.45, 1.2, 0.76], [0.9, 2.1, 0.03], "#a5b4fc", V), tl([0, 1.5, -0.71], [1.3, 0.76], "#c026d3"), cx([0, 0.32, 0.36], [1.3, 0.4, 0.42, 0.08], "#db2777", EP), cx([0, 0.72, 0.56], [1.3, 0.46, 0.1, 0.05], "#db2777", EP), ...[-0.3, 0.3].flatMap((x) => [cl([x, 0.62, -0.3], [0.03, 1.05], "#cbd5e1", M), { f: "capsula", p: [x, 1.2, -0.26], t: [0.09, 0.2], r: [30, 0, 0], cor: "#fbbf24", acab: "metal" }]), lt([0, 2.32, 0.812], [1.5, 0.15], "KARAOKÊ", "#db2777"), ...Array.from({ length: 6 }, (_, i) => es([-0.75 + i * 0.3, 2.21, 0.2], [0.09], CORES6[i], LZ))] },
  plinko: { nome: "Cascata de fichas", idade: "a partir de 5 anos", texto: "A ficha cai pelos pinos até o prêmio.", w: 1.1, h: 2.4, d: 0.9, partes: [
    cx([0, 0.42, 0], [1.1, 0.84, 0.9, 0.06], "#0e7490", B), cx([0, 1.55, -0.22], [1.06, 1.5, 0.3, 0.05], "#155e75", B), cx([0, 1.5, -0.05], [0.92, 1.24, 0.03], "#cffafe"), ...Array.from({ length: 6 }, (_, l) => Array.from({ length: 6 - (l % 2) }, (_, i) => cl([-0.38 + i * 0.152 + (l % 2) * 0.076, 1.98 - l * 0.15, 0], [0.028, 0.1], CORES6[l], { ...M, r: [90, 0, 0] }))).flat(), ...Array.from({ length: 6 }, (_, i) => cx([-0.46 + i * 0.184, 0.98, 0], [0.02, 0.22, 0.12], "#f8fafc")), ...Array.from({ length: 5 }, (_, i) => ds([-0.37 + i * 0.184, 0.98, -0.02], [0.13, 0.02], CORES6[i], LZ)), cx([0, 1.5, 0.08], [0.96, 1.28, 0.02], "#e0f2fe", V), lt([0, 2.28, -0.06], [1, 0.22], "CASCATA", "#f59e0b"), cx([0, 0.86, 0.34], [0.9, 0.08, 0.22, 0.03], "#fbbf24", B), ...[-0.2, 0.2].map((x) => cl([x, 0.92, 0.34], [0.1, 0.05], "#ef4444", LZ))] },
  cabinevr: { nome: "Realidade virtual", idade: "a partir de 8 anos", texto: "Duas poltronas que balançam com o filme.", w: 2.2, h: 2.1, d: 1.9, partes: [
    { f: "cilindro", p: [0, 0.12, 0], t: [1.9, 0.24, 1.8], cor: "#0f172a", acab: "brilho" }, an([0, 0.24, 0], [1.84, 0.05], "#22d3ee", { r: [90, 0, 0], ...LZ }), ...[-0.42, 0.42].flatMap((x) => [cx([x, 0.55, 0.05], [0.62, 0.3, 0.7, 0.12], "#f8fafc", B), cx([x, 0.72, 0.1], [0.46, 0.12, 0.5, 0.05], "#2563eb", EP), cx([x, 1.12, -0.26], [0.6, 0.9, 0.22, 0.1], "#f8fafc", { ...B, r: [-12, 0, 0] }), cx([x, 1.12, -0.16], [0.42, 0.72, 0.12, 0.06], "#2563eb", { ...EP, r: [-12, 0, 0] }), cx([x, 1.46, 0.02], [0.24, 0.14, 0.14, 0.05], "#111827", B), cx([x, 1.46, 0.1], [0.2, 0.06, 0.02], "#22d3ee", LZ)]), tb([[-1.02, 0.2, -0.3], [-1.0, 1.5, -0.5], [0, 2.02, -0.55], [1.0, 1.5, -0.5], [1.02, 0.2, -0.3]], 0.12, "#e2e8f0", B), lt([0, 1.88, -0.47], [0.8, 0.24], "VR", "#2563eb"), cl([0.92, 0.6, 0.66], [0.06, 0.8], "#94a3b8", M), tl([0.92, 1.12, 0.68], [0.34, 0.24], "#0ea5e9", { r: [-20, 0, 0] })] },
  trenzinho: { nome: "Trenzinho", idade: "de 2 a 8 anos", texto: "Locomotiva e dois vagões; pista oval no chão.", w: 4.2, h: 1.5, d: 2.6, partes: [
    ...[1, 0.78].map((k) => tb(Array.from({ length: 25 }, (_, i) => [Math.cos((i / 24) * 2 * Math.PI) * 1.95 * (k === 1 ? 1 : 0.86), 0.05, Math.sin((i / 24) * 2 * Math.PI) * 1.15 * (k === 1 ? 1 : 0.76)]), 0.05, "#94a3b8", M)), ...roda(20, 0, (g) => [cx([Math.cos(g) * 1.8, 0.02, Math.sin(g) * 1.0], [0.36, 0.03, 0.09], "#92400e", { r: [0, (-g * 180) / Math.PI, 0] })]),
    { f: "cilindro", p: [0.95, 0.62, 1.0], t: [0.5, 0.8], r: [0, 0, 90], cor: "#dc2626", acab: "brilho" }, cx([0.35, 0.72, 1.0], [0.5, 0.9, 0.62, 0.05], "#1d4ed8", B), cx([0.35, 1.22, 1.0], [0.66, 0.1, 0.76, 0.04], "#facc15", B), cl([1.15, 1.02, 1.0], [0.14, 0.4, 0.24], "#111827", M), es([0.8, 0.95, 1.0], [0.2], "#facc15", M), ds([1.37, 0.66, 1.0], [0.24, 0.05], "#fef9c3", { ...LZ, r: [0, 90, 0] }), cx([0.75, 0.3, 1.0], [1.3, 0.14, 0.6, 0.03], "#111827"), ...[0.3, 0.75, 1.15].flatMap((x) => [0.7, 1.3].map((z) => ds([x, 0.22, z], [0.3, 0.06], "#fbbf24", B))),
    ...[[-0.6, "#22c55e"], [-1.5, "#f97316"]].flatMap(([x, c], i) => { const z = i ? 0.62 : 0.98, g = i ? 40 : 6; return [cx([x, 0.5, z], [0.78, 0.4, 0.62, 0.06], c, { ...B, r: [0, g, 0] }), cx([x, 0.62, z], [0.6, 0.2, 0.46, 0.04], "#1f2937", { ...EP, r: [0, g, 0] }), cx([x, 0.24, z], [0.72, 0.08, 0.5], "#111827", { r: [0, g, 0] }), ...[-0.24, 0.24].map((q) => cl([x + q, 0.2, z + 0.3], [0.26, 0.05], "#fbbf24", { ...B, r: [90, 0, 0] }))]; }), cl([0, 0.6, 0], [0.12, 1.2], "#94a3b8", M), lt([0, 1.3, 0], [1.1, 0.36], "TREM", "#dc2626")] },
  foguete: { nome: "Foguete infantil", idade: "de 2 a 6 anos", texto: "Sobe, desce e gira de leve, com sons.", w: 1.3, h: 2.1, d: 1.3, partes: [
    cl([0, 0.12, 0], [1.2, 0.24, 1.1], "#1e3a8a", B), an([0, 0.24, 0], [1.1, 0.05], "#facc15", { r: [90, 0, 0], ...LZ }), cl([0, 0.36, 0], [0.3, 0.3], "#94a3b8", M), { f: "cilindro", p: [0, 1.0, 0], t: [0.76, 1.0, 0.66], cor: "#f8fafc", acab: "brilho" }, es([0, 1.5, 0], [0.66, 1.0, 0.66], "#dc2626", B), an([0, 1.5, 0], [0.7, 0.06], "#facc15", { r: [90, 0, 0], ...M }), ds([0, 1.12, 0.34], [0.34, 0.1], "#facc15", M), ds([0, 1.12, 0.37], [0.26, 0.08], "#38bdf8", B), cx([0, 0.76, 0.3], [0.44, 0.34, 0.3, 0.08], "#2563eb", EP), ...[0, 1, 2, 3].map((i) => ({ f: "cunha", p: [Math.cos((i * Math.PI) / 2 + 0.78) * 0.48, 0.66, Math.sin((i * Math.PI) / 2 + 0.78) * 0.48], t: [0.07, 0.6, 0.36], r: [0, 90 - ((i * 90 + 45)), 0], cor: "#dc2626", acab: "brilho" })), { f: "cone", p: [0, 0.4, 0], t: [0.5, 0.26], cor: "#f97316", acab: "luz" }] },
  helicoptero: { nome: "Helicóptero infantil", idade: "de 2 a 6 anos", texto: "Balança e gira a hélice.", w: 1.2, h: 1.7, d: 1.8, partes: [
    cx([0, 0.1, 0], [1.1, 0.2, 1.6, 0.08], "#166534", B), cl([0, 0.34, 0], [0.24, 0.32], "#94a3b8", M), es([0, 0.86, 0.14], [0.84, 0.8, 1.1], "#facc15", B), es([0, 1.0, 0.34], [0.72, 0.56, 0.66], "#7dd3fc", V), cx([0, 0.76, 0.14], [0.44, 0.14, 0.44, 0.05], "#1f2937", EP), { f: "cilindro", p: [0, 0.98, -0.62], t: [0.24, 0.8, 0.12], r: [-84, 0, 0], cor: "#facc15", acab: "brilho" }, cx([0, 1.16, -0.88], [0.05, 0.36, 0.22, 0.02], "#dc2626", B), an([0.06, 1.04, -0.86], [0.34, 0.03], "#dc2626", { r: [0, 90, 0], ...B }), cl([0, 1.36, 0.05], [0.09, 0.26], "#94a3b8", M), ...[25, 115].map((r) => cx([0, 1.5, 0.05], [1.16, 0.03, 0.12, 0.01], "#dc2626", { ...B, r: [0, r, 0] })), es([0, 1.54, 0.05], [0.14, 0.1, 0.14], "#1f2937", M), ...[-0.4, 0.4].map((x) => tb([[x, 0.3, 0.7], [x, 0.26, 0.3], [x, 0.26, -0.5]], 0.05, "#94a3b8", M))] },
  xicaras: { nome: "Xícaras giratórias", idade: "a partir de 3 anos", texto: "Três xícaras num prato que gira.", w: 3.2, h: 1.9, d: 3.2, partes: [
    cl([0, 0.12, 0], [3.2, 0.24, 3.1], "#be185d", B), an([0, 0.24, 0], [3.1, 0.07], "#fde047", { r: [90, 0, 0], ...LZ }), cl([0, 0.26, 0], [2.96, 0.04], "#fbcfe8"), ...roda(3, 0, (g, i) => { const x = Math.sin(g) * 0.92, z = Math.cos(g) * 0.92, c = ["#22d3ee", "#a855f7", "#f97316"][i]; return [cl([x, 0.31, z], [1.24, 0.06, 1.3], "#f8fafc", B), cl([x, 0.62, z], [0.76, 0.56, 1.12], c, B), an([x, 0.9, z], [1.16, 0.07], "#f8fafc", { r: [90, 0, 0], ...B }), cl([x, 0.89, z], [1.02, 0.03], "#1f2937", EP), cl([x, 0.95, z], [0.38, 0.08], "#fde047", M), an([x + Math.sin(g) * 0.56, 0.62, z + Math.cos(g) * 0.56], [0.36, 0.08], c, { ...B, r: [0, (g * 180) / Math.PI - 90, 0] })]; }), cl([0, 0.7, 0], [0.3, 0.9], "#f8fafc", B), es([0, 1.3, 0], [0.72, 0.56, 0.72], "#f8fafc", B), cl([0, 1.6, 0], [0.3, 0.12, 0.2], "#be185d", B), es([0, 1.74, 0], [0.16], "#fde047", LZ), tb([[0.3, 1.24, 0], [0.5, 1.3, 0], [0.58, 1.5, 0]], 0.1, "#f8fafc", B), an([-0.4, 1.32, 0], [0.38, 0.07], "#f8fafc", B)] },
  rodagigante: { nome: "Mini roda-gigante", idade: "a partir de 3 anos", texto: "Seis cadeirinhas cobertas. Precisa de pé-direito de 4 m.", w: 3.4, h: 3.8, d: 2, partes: [
    cx([0, 0.1, 0], [3.2, 0.2, 2, 0.05], "#1e3a8a", B), ...[-0.72, 0.72].flatMap((z) => [tb([[-1, 0.2, z], [0, 2, z]], 0.12, "#facc15", B), tb([[1, 0.2, z], [0, 2, z]], 0.12, "#facc15", B), ...[1, 0.55].map((k) => an([0, 2, z * 0.72], [2.9 * k, 0.07], k === 1 ? "#dc2626" : "#f8fafc", B)), ...Array.from({ length: 6 }, (_, i) => tb([[0, 2, z * 0.72], [Math.sin((i * Math.PI) / 3) * 1.42, 2 + Math.cos((i * Math.PI) / 3) * 1.42, z * 0.72]], 0.05, "#f8fafc", M)), ds([0, 2, z * 0.78], [0.42, 0.06], "#facc15", LZ)]), cl([0, 2, 0], [0.16, 1.5], "#94a3b8", { ...M, r: [90, 0, 0] }), ...roda(6, 0, (g, i) => { const x = Math.sin(g) * 1.4, y = 2 + Math.cos(g) * 1.4; return [cl([x, y, 0], [0.05, 1.0], "#94a3b8", { ...M, r: [90, 0, 0] }), cx([x, y - 0.42, 0], [0.48, 0.24, 0.66, 0.08], CORES6[i], B), cx([x, y - 0.06, 0], [0.56, 0.08, 0.76, 0.03], CORES6[(i + 2) % 6], B), ...[-0.28, 0.28].map((z) => cl([x, y - 0.24, z], [0.03, 0.34], "#e2e8f0", M))]; })] },
  torrequeda: { nome: "Torre de queda infantil", idade: "a partir de 4 anos", texto: "Banco que sobe e desce aos pulinhos. Precisa de pé-direito de 4 m.", w: 1.9, h: 3.7, d: 1.6, partes: [
    cx([0, 0.12, 0], [1.9, 0.24, 1.6, 0.06], "#7c2d12", B), cx([0, 1.9, -0.45], [0.7, 3.4, 0.4, 0.06], "#f97316", B), ...[-0.42, 0.42].map((x) => cl([x, 1.9, -0.3], [0.09, 3.4], "#e2e8f0", M)), ...Array.from({ length: 7 }, (_, i) => cx([0, 0.7 + i * 0.4, -0.235], [0.34, 0.14, 0.03], CORES6[i % 6], LZ)), cx([0, 1.5, 0.02], [1.7, 0.16, 0.5, 0.06], "#1d4ed8", B), cx([0, 1.86, -0.16], [1.7, 0.72, 0.12, 0.05], "#1d4ed8", B), ...[-0.6, -0.2, 0.2, 0.6].flatMap((x) => [cx([x, 1.62, 0.04], [0.34, 0.1, 0.4, 0.04], "#facc15", EP), cx([x, 1.92, -0.08], [0.32, 0.5, 0.08, 0.04], "#facc15", EP), tb([[x - 0.13, 2.1, -0.04], [x - 0.13, 1.86, 0.2], [x + 0.13, 1.86, 0.2], [x + 0.13, 2.1, -0.04]], 0.05, "#111827", EP)]), lt([0, 3.4, -0.24], [0.66, 0.26], "UAU!", "#dc2626"), es([0, 3.66, -0.45], [0.2, 0.12, 0.2], "#facc15", LZ)] },
  barco: { nome: "Barco viking", idade: "a partir de 4 anos", texto: "Balança para a frente e para trás.", w: 3, h: 2.6, d: 1.7, partes: [
    ...[-0.72, 0.72].flatMap((z) => [tb([[-0.95, 0.05, z], [0, 2.4, z]], 0.12, "#92400e", B), tb([[0.95, 0.05, z], [0, 2.4, z]], 0.12, "#92400e", B), cx([0, 0.05, z], [2.2, 0.1, 0.16], "#78350f")]), cl([0, 2.4, 0], [0.12, 1.56], "#94a3b8", { ...M, r: [90, 0, 0] }), ...[-0.5, 0.5].flatMap((z) => [tb([[0, 2.4, z], [-0.7, 0.9, z * 0.8]], 0.06, "#e2e8f0", M), tb([[0, 2.4, z], [0.7, 0.9, z * 0.8]], 0.06, "#e2e8f0", M)]), ...Array.from({ length: 7 }, (_, i) => { const x = -1.05 + i * 0.35, y = 0.5 + Math.abs(i - 3) ** 2 * 0.045; return cx([x, y, 0], [0.38, 0.36, 0.92 - Math.abs(i - 3) * 0.08, 0.05], i % 2 ? "#b45309" : "#d97706", { ...B, r: [0, 0, (i - 3) * 7] }); }), ...[-0.72, -0.25, 0.25, 0.72].map((x) => cx([x, 0.78 + Math.abs(x) * 0.16, 0], [0.1, 0.24, 0.72, 0.03], "#dc2626", EP)), tb([[1.2, 0.8, 0], [1.42, 1.2, 0], [1.34, 1.6, 0], [1.16, 1.66, 0]], 0.2, "#16a34a", B), es([1.1, 1.66, 0], [0.34, 0.22, 0.24], "#16a34a", B), ...[-0.1, 0.1].map((z) => es([1.08, 1.75, z], [0.07], "#fef9c3", LZ)), tb([[-1.2, 0.85, 0], [-1.4, 1.2, 0], [-1.3, 1.5, 0]], 0.14, "#16a34a", B), lt([0, 0.52, 0.475], [0.9, 0.2], "VIKING", "#b91c1c")] },
  mesainterativa: { nome: "Mesa interativa", idade: "a partir de 2 anos", texto: "Tela de toque para até seis crianças.", w: 1.4, h: 0.68, d: 0.9, partes: [
    cx([0, 0.58, 0], [1.4, 0.14, 0.9, 0.06], "#f8fafc", B), tl([0, 0.656, 0], [1.16, 0.68], "#22c55e", { r: [-90, 0, 0] }), { f: "cilindro", p: [0, 0.3, 0], t: [0.62, 0.5, 0.34], cor: "#0ea5e9", acab: "brilho" }, cl([0, 0.03, 0], [0.8, 0.06], "#0369a1", B), an([0, 0.5, 0], [0.4, 0.04], "#22d3ee", { r: [90, 0, 0], ...LZ })] },
  autorama: { nome: "Pista de carrinhos", idade: "a partir de 5 anos", texto: "Quatro volantes, carrinhos de controle na pista.", w: 3, h: 1.9, d: 2, partes: [
    cx([0, 0.4, 0], [3, 0.8, 2, 0.06], "#1f2937", B), cx([0, 0.815, 0], [2.86, 0.03, 1.86], "#15803d"), ...[[1.24, 0.72, 0.34, "#334155"], [1.24, 0.72, 0.03, "#fde047"]].map(([a, b, g, c]) => ({ ...tb(Array.from({ length: 25 }, (_, i) => [Math.cos((i / 24) * 2 * Math.PI) * a * 0.92, 0, Math.sin((i / 24) * 2 * Math.PI) * b * 0.9]), g, c), p: [0, g > 0.1 ? 0.68 : 0.852, 0] })), ...[[0.9, 0.42, "#ef4444", 30], [-0.8, 0.46, "#3b82f6", -30], [0.1, -0.64, "#facc15", 0]].map(([x, z, c, r]) => cx([x, 0.9, z], [0.26, 0.09, 0.14, 0.03], c, { ...B, r: [0, r, 0] })), ...[-1.1, -0.4, 0.4, 1.1].flatMap((x) => [an([x, 0.98, 0.98], [0.24, 0.035], "#111827", { r: [-30, 0, 0], ...EP }), cx([x, 0.88, 0.94], [0.3, 0.12, 0.12, 0.03], "#dc2626", B)]), tb([[-1.35, 0.8, -0.9], [-1.3, 1.6, -0.9], [0, 1.75, -0.9], [1.3, 1.6, -0.9], [1.35, 0.8, -0.9]], 0.08, "#e2e8f0", M), lt([0, 1.56, -0.86], [1.7, 0.32], "PISTA", "#dc2626"), ...[-0.35, 0.35].map((x) => cx([x, 0.99, 0], [0.16, 0.3, 0.16, 0.03], "#f8fafc"))] },
  ticket: { nome: "Troca de tíquetes", idade: "todas", texto: "Conta os tíquetes e mostra os prêmios.", w: 2.4, h: 2.3, d: 0.9, partes: [
    cx([0, 0.5, 0.18], [2.4, 1, 0.54, 0.06], "#7c3aed", B), cx([0, 0.62, 0.42], [2.2, 0.6, 0.06], "#e0e7ff", V), cx([0, 1.02, 0.18], [2.44, 0.06, 0.6, 0.02], "#f8fafc", B), cx([0, 1.6, -0.4], [2.3, 1.3, 0.08], "#5b21b6", B), ...[1.15, 1.55].flatMap((y) => [cx([0, y, -0.26], [2.2, 0.04, 0.24], "#f8fafc"), ...Array.from({ length: 8 }, (_, i) => (i % 2 ? es([-0.96 + i * 0.275, y + 0.15, -0.26], [0.22], CORES6[i % 6], EP) : cx([-0.96 + i * 0.275, y + 0.14, -0.26], [0.2, 0.22, 0.16, 0.03], CORES6[(i + 3) % 6], B)))]), ...Array.from({ length: 7 }, (_, i) => es([-0.9 + i * 0.3, 0.55, 0.32], [0.18], CORES6[(i + 1) % 6], EP)), lt([0, 2.12, -0.35], [2, 0.3], "PRÊMIOS", "#f59e0b"), tl([0.85, 1.2, 0.2], [0.36, 0.26], "#0ea5e9", { r: [-15, 0, 0] })] },
};
for (const [id, r] of Object.entries(BIBLIOTECA)) { r.id = id; r.novo = true; r.partes = r.partes.filter(Boolean); }
/** As cores que dá para trocar numa receita: as mais usadas primeiro. */
export function coresDaReceita(r) { const c = new Map(); for (const q of r.partes) { const k = q.cor.toLowerCase(); c.set(k, (c.get(k) || 0) + 1); } return [...c].sort((a, b) => b[1] - a[1]).map(([k]) => k); }
