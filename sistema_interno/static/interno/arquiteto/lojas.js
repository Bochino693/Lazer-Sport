/* ======================================================================
   AS LOJINHAS do faz de conta, com tudo dentro em 3D: mercadinho, pet shop,
   cozinha, médico, oficina, sorveteria, salão, pizzaria, estúdio e espaço.

   A mesma lojinha vai solta no salão (o apoio do motor) ou embutida no
   térreo do Kid Play (a peça `loja` de casa.js, com `soFrente`: sem as
   laterais nem o topo, que são do brinquedão).

   Coordenadas: x = largura (0 no meio), y = altura (0 no chão), z = fundo
   (a frente é +z). Tudo é forma simples com cor: dá para repintar. A placa
   traz um desenho feito aqui; nenhuma marca de terceiros.
   ====================================================================== */
const VIVAS = ["#ef4444", "#facc15", "#22c55e", "#2563eb", "#f97316", "#ec4899", "#14b8a6", "#a855f7"];
const redondo = (g, x, y, w, a, r) => { g.beginPath(); g.roundRect(x, y, w, a, r); };

/** O símbolo de cada placa, num quadrado de lado `s` com o meio em (x, y). */
const SIMBOLOS = {
  carrinho(g, x, y, s) { g.lineWidth = s * 0.09; g.beginPath(); g.moveTo(x - s * 0.48, y - s * 0.32); g.lineTo(x - s * 0.3, y - s * 0.32); g.lineTo(x - s * 0.14, y + s * 0.18); g.lineTo(x + s * 0.34, y + s * 0.18); g.lineTo(x + s * 0.46, y - s * 0.2); g.lineTo(x - s * 0.25, y - s * 0.2); g.stroke(); for (const k of [-0.06, 0.28]) { g.beginPath(); g.arc(x + s * k, y + s * 0.36, s * 0.07, 0, 7); g.fill(); } },
  pata(g, x, y, s) { g.beginPath(); g.ellipse(x, y + s * 0.18, s * 0.24, s * 0.2, 0, 0, 7); g.fill(); for (const [a, b] of [[-0.32, -0.08], [-0.12, -0.3], [0.12, -0.3], [0.32, -0.08]]) { g.beginPath(); g.ellipse(x + s * a, y + s * b, s * 0.095, s * 0.13, 0, 0, 7); g.fill(); } },
  chapeu(g, x, y, s) { for (const [a, b, r] of [[-0.24, -0.12, 0.2], [0, -0.22, 0.24], [0.24, -0.12, 0.2]]) { g.beginPath(); g.arc(x + s * a, y + s * b, s * r, 0, 7); g.fill(); } g.fillRect(x - s * 0.28, y - s * 0.08, s * 0.56, s * 0.42); },
  cruz(g, x, y, s) { g.fillRect(x - s * 0.13, y - s * 0.4, s * 0.26, s * 0.8); g.fillRect(x - s * 0.4, y - s * 0.13, s * 0.8, s * 0.26); },
  engrenagem(g, x, y, s) { g.save(); g.translate(x, y); for (let i = 0; i < 8; i++) { g.rotate(Math.PI / 4); g.fillRect(-s * 0.08, -s * 0.44, s * 0.16, s * 0.2); } g.beginPath(); g.arc(0, 0, s * 0.3, 0, 7); g.arc(0, 0, s * 0.12, 0, 7, true); g.fill(); g.restore(); },
  sorvete(g, x, y, s) { g.beginPath(); g.arc(x, y - s * 0.16, s * 0.25, 0, 7); g.fill(); g.beginPath(); g.moveTo(x - s * 0.22, y + s * 0.02); g.lineTo(x + s * 0.22, y + s * 0.02); g.lineTo(x, y + s * 0.46); g.fill(); },
  tesoura(g, x, y, s) { g.lineWidth = s * 0.09; for (const k of [-1, 1]) { g.beginPath(); g.moveTo(x + s * 0.3 * k, y - s * 0.4); g.lineTo(x - s * 0.17 * k, y + s * 0.16); g.stroke(); g.beginPath(); g.arc(x - s * 0.2 * k, y + s * 0.28, s * 0.12, 0, 7); g.stroke(); } },
  pizza(g, x, y, s) { g.beginPath(); g.moveTo(x - s * 0.36, y - s * 0.26); g.quadraticCurveTo(x, y - s * 0.46, x + s * 0.36, y - s * 0.26); g.lineTo(x, y + s * 0.44); g.closePath(); g.fill(); },
  nota(g, x, y, s) { g.lineWidth = s * 0.08; g.beginPath(); g.moveTo(x - s * 0.14, y + s * 0.26); g.lineTo(x - s * 0.14, y - s * 0.32); g.lineTo(x + s * 0.28, y - s * 0.42); g.lineTo(x + s * 0.28, y + s * 0.16); g.stroke(); for (const [a, b] of [[-0.24, 0.27], [0.18, 0.17]]) { g.beginPath(); g.ellipse(x + s * a, y + s * b, s * 0.13, s * 0.1, -0.3, 0, 7); g.fill(); } },
  foguete(g, x, y, s) { g.beginPath(); g.moveTo(x, y - s * 0.46); g.quadraticCurveTo(x + s * 0.24, y - s * 0.16, x + s * 0.16, y + s * 0.24); g.lineTo(x - s * 0.16, y + s * 0.24); g.quadraticCurveTo(x - s * 0.24, y - s * 0.16, x, y - s * 0.46); g.fill(); for (const k of [-1, 1]) { g.beginPath(); g.moveTo(x + s * 0.17 * k, y + s * 0.02); g.lineTo(x + s * 0.34 * k, y + s * 0.34); g.lineTo(x + s * 0.13 * k, y + s * 0.22); g.fill(); } },
};

export const LOJAS = {
  mercadinho: { nome: "Mercadinho", placa: "#b3202a", toldo: "#d92626", corpo: "#f59e1b", fundo: "#ffb648", madeira: "#c9772a", simbolo: "carrinho" },
  petshop: { nome: "Pet Shop", placa: "#1d4fa8", toldo: "#2563eb", corpo: "#2f6fd0", fundo: "#a9cdf5", madeira: "#5b93de", simbolo: "pata" },
  cozinha: { nome: "Cozinha", placa: "#e8940f", toldo: "#facc15", corpo: "#f7b733", fundo: "#ffd98a", madeira: "#d98a2b", simbolo: "chapeu" },
  hospital: { nome: "Médico", placa: "#c81e2b", toldo: "#dc2626", corpo: "#e14b4b", fundo: "#f7dcd0", madeira: "#e9b9a6", simbolo: "cruz" },
  oficina: { nome: "Oficina", placa: "#111827", toldo: "#f97316", corpo: "#374151", fundo: "#6b7f99", madeira: "#475569", simbolo: "engrenagem" },
  sorveteria: { nome: "Sorveteria", placa: "#db2777", toldo: "#f472b6", corpo: "#f9a8d4", fundo: "#fde2ef", madeira: "#ec8fbd", simbolo: "sorvete" },
  salao: { nome: "Salão", placa: "#7c3aed", toldo: "#a78bfa", corpo: "#b794f4", fundo: "#f0e3ff", madeira: "#c4a6f0", simbolo: "tesoura" },
  pizzaria: { nome: "Pizzaria", placa: "#166534", toldo: "#16a34a", corpo: "#b45309", fundo: "#f6cf9b", madeira: "#92400e", simbolo: "pizza" },
  estudio: { nome: "Estúdio", placa: "#1e1b4b", toldo: "#7c3aed", corpo: "#312e81", fundo: "#6d5bd0", madeira: "#4338ca", simbolo: "nota" },
  foguete: { nome: "Espacial", placa: "#0f172a", toldo: "#0ea5e9", corpo: "#1e293b", fundo: "#334a80", madeira: "#475b8f", simbolo: "foguete" },
};
export const CHAVES_DAS_LOJAS = Object.keys(LOJAS);

export function criarLojas(T, h) {
  const { material, malha, caixa } = h, guardados = new Map();
  const guardar = (k, f) => { if (!guardados.has(k)) guardados.set(k, f()); return guardados.get(k); };
  const textura = (c) => { const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 8; return t; };
  const tela = (w, a) => { const c = document.createElement("canvas"); c.width = Math.max(8, Math.round(w)); c.height = Math.max(8, Math.round(a)); return [c, c.getContext("2d")]; };
  const PL = { roughness: 0.32 }, FO = { roughness: 0.75 }, ME = { roughness: 0.25, metalness: 0.75 };

  /** A placa de topo redondo com o nome, o contorno claro e o símbolo. */
  function placa(texto, cor, simbolo, w, a) {
    return guardar(["placa", texto, cor, simbolo, w.toFixed(2), a.toFixed(2)].join("|"), () => {
      const k = 520, [c, g] = tela(w * k, a * k), W = c.width, H = c.height, forma = (m) => { g.beginPath(); g.moveTo(m, H * 0.62); g.quadraticCurveTo(m, H * 0.26 + m * 0.4, W * 0.12 + m, H * 0.24 + m * 0.6); g.quadraticCurveTo(W * 0.24, H * 0.2 + m * 0.5, W * 0.3, H * 0.09 + m * 0.7); g.quadraticCurveTo(W * 0.5, -H * 0.04 + m * 1.2, W * 0.7, H * 0.09 + m * 0.7); g.quadraticCurveTo(W * 0.76, H * 0.2 + m * 0.5, W * 0.88 - m, H * 0.24 + m * 0.6); g.quadraticCurveTo(W - m, H * 0.26 + m * 0.4, W - m, H * 0.62); g.quadraticCurveTo(W - m, H - m, W * 0.9, H - m); g.lineTo(W * 0.1, H - m); g.quadraticCurveTo(m, H - m, m, H * 0.62); g.closePath(); };
      forma(H * 0.01); g.fillStyle = "#fff4dd"; g.fill(); forma(H * 0.065); g.fillStyle = cor; g.fill(); const luz = g.createLinearGradient(0, 0, 0, H); luz.addColorStop(0, "rgba(255,255,255,.28)"); luz.addColorStop(0.55, "rgba(255,255,255,0)"); luz.addColorStop(1, "rgba(0,0,0,.22)"); g.fillStyle = luz; g.fill();
      const s = H * 0.36; let tam = H * 0.36; g.textAlign = "left"; g.textBaseline = "middle"; for (; tam > 8; tam -= 2) { g.font = `800 ${tam}px "Trebuchet MS", "Segoe UI", Arial, sans-serif`; if (g.measureText(texto).width + s * 1.35 < W * 0.84) break; }
      const lw = g.measureText(texto).width, x0 = (W - lw - s * 1.25) / 2, y = H * 0.6; g.fillStyle = "#fffdf6"; g.strokeStyle = "#fffdf6"; g.lineJoin = g.lineCap = "round"; g.shadowColor = "rgba(0,0,0,.45)"; g.shadowBlur = H * 0.03; g.shadowOffsetY = H * 0.015; (SIMBOLOS[simbolo] || SIMBOLOS.carrinho)(g, x0 + s * 0.5, y, s); g.fillText(texto, x0 + s * 1.2, y + tam * 0.04);
      const t = textura(c); return new T.MeshStandardMaterial({ map: t, emissive: "#ffffff", emissiveMap: t, emissiveIntensity: 0.4, roughness: 0.35, transparent: false, alphaToCoverage: true, alphaTest: 0.5, name: "placa" });
    });
  }
  const morna = (c) => guardar("m|" + c, () => "#" + new T.Color(c).lerp(new T.Color("#ffb560"), 0.22).getHexString());
  /** Um cartaz desenhado: { chave, w, a (m), f(g, W, H), luz }. */
  const cartaz = (chave, w, a, f, luz = 0) => guardar("cz|" + chave, () => { const [c, g] = tela(w * 640, a * 640); f(g, c.width, c.height); const t = textura(c); return new T.MeshStandardMaterial({ map: t, roughness: 0.55, ...(luz ? { emissive: "#ffffff", emissiveMap: t, emissiveIntensity: luz } : {}), name: "cartaz" }); });

  /**
   * A lojinha: [malhas]. `op`: { texto, cor (o corpo), soFrente (embutida no brinquedão), semToldo }.
   */
  function loja(tipo, w, a, d, op = {}) {
    const L = { ...LOJAS[tipo] || LOJAS.mercadinho }, g = [], e = 0.045; if (op.cor) L.corpo = op.cor;
    let aceso = 0; const M = (c, x) => (typeof c === "string" ? material(c, aceso ? { ...(x || PL), emissive: morna(c), emissiveIntensity: aceso } : x || PL) : c);
    const cx = (x, y, z, l, al, p, c, m) => { const b = malha(caixa(l, al, p), M(c, m)); b.position.set(x, y + al / 2, z); g.push(b); return b; };
    const cl = (x, y, z, dia, al, c, m, dia2) => { const b = malha(new T.CylinderGeometry((dia2 ?? dia) / 2, dia / 2, al, 16), M(c, m)); b.position.set(x, y + al / 2, z); g.push(b); return b; };
    const es = (x, y, z, dia, c, m, sy = 1) => { const b = malha(new T.SphereGeometry(dia / 2, 16, 12), M(c, m)); b.scale.y = sy; b.position.set(x, y, z); g.push(b); return b; };
    const ds = (x, y, z, dia, c, m, esp = 0.02) => { const b = malha(new T.CylinderGeometry(dia / 2, dia / 2, esp, 24), M(c, m)); b.rotation.x = Math.PI / 2; b.position.set(x, y, z); g.push(b); return b; };
    const an = (x, y, z, dia, esp, c, m, arco = Math.PI * 2) => { const b = malha(new T.TorusGeometry(dia / 2, esp / 2, 8, 26, arco), M(c, m)); b.position.set(x, y, z); g.push(b); return b; };
    const tb = (pontos, dia, c, m) => { const b = malha(new T.TubeGeometry(new T.CatmullRomCurve3(pontos.map((p) => new T.Vector3(...p)), false, "catmullrom", 0.3), pontos.length * 6, dia / 2, 8), M(c, m)); g.push(b); return b; };
    const qd = (x, y, z, l, al, mat, ry = 0) => { const b = malha(new T.PlaneGeometry(l, al), mat); b.position.set(x, y, z); b.rotation.y = ry; b.castShadow = false; g.push(b); return b; };

    const aPlaca = Math.min(0.34, a * 0.2), yT = a - aPlaca * 0.92, W = w - 2 * e, zt = -d / 2 + e, zf = d / 2, base = 0.07, P = zf - zt; // yT: onde o toldo começa
    // o fundo, as laterais, o piso e o forro; por dentro tudo claro, para a luz render
    aceso = 0.34; cx(0, 0, -d / 2 + e / 2, w, yT, e, L.fundo, FO); aceso = 0; for (const s of [-1, 1]) { cx(s * (w / 2 - e / 2), 0, 0, e, yT, d, L.corpo); aceso = 0.26; cx(s * (w / 2 - e - 0.006), base, -0.02, 0.012, yT - base - 0.04, P - 0.06, L.fundo, FO); aceso = 0; }
    aceso = 0.2; cx(0, 0, 0, W, base, d - 0.01, L.madeira, FO); aceso = 0; cx(0, yT - 0.045, 0, W, 0.045, d, L.corpo);
    // a luz por dentro: a fita embaixo do forro e a do rodapé
    const luz = material("#ffd9a0", { emissive: "#ffb45c", emissiveIntensity: 1.7, roughness: 0.4 }); for (const [y, z] of [[yT - 0.062, zf - 0.07], [yT - 0.062, zt + 0.05]]) { const f = cx(0, y, z, W * 0.94, 0.016, 0.03, luz); f.castShadow = false; f.userData.luz = 1; }
    const y0 = base, H = yT - base - 0.06, x0 = -W / 2, U = (f) => x0 + W * f, V = (f) => y0 + H * f; // frações de dentro: x da esquerda, y de baixo
    const prateleira = (y, f0 = 0.03, f1 = 0.97, fundo = 0.2, c = L.madeira) => cx(U((f0 + f1) / 2), y - 0.022, zt + fundo / 2, W * (f1 - f0), 0.022, fundo, c, FO);
    let r = 11 + tipo.length * 7; const rnd = () => ((r = (r * 1664525 + 1013904223) >>> 0) / 4294967296);
    /** Uma fileira de pacotes, latas e garrafas em cima da prateleira y. */
    const fileira = (y, f0, f1, alt, cores = VIVAS, fundo = 0.13) => { let x = U(f0) + 0.02; const fim = U(f1) - 0.02; let i = Math.floor(rnd() * 8); while (x < fim) { const l = 0.045 + rnd() * 0.035, al = alt * (0.62 + rnd() * 0.38), c = cores[i++ % cores.length], j = rnd(); if (x + l > fim) break; if (j < 0.45) { cx(x + l / 2, y, zt + fundo, l, al, 0.075, c); cx(x + l / 2, y + al * 0.35, zt + fundo + 0.039, l * 0.72, al * 0.28, 0.004, "#fff7e6"); } else if (j < 0.75) { cl(x + l / 2, y, zt + fundo, l, al * 0.8, c); cl(x + l / 2, y + al * 0.8, zt + fundo, l * 0.96, 0.008, "#e5e7eb", ME); } else { cl(x + l / 2, y, zt + fundo, l * 0.9, al * 0.62, c); cl(x + l / 2, y + al * 0.62, zt + fundo, l * 0.84, al * 0.2, c, PL, l * 0.34); cl(x + l / 2, y + al * 0.82, zt + fundo, l * 0.4, al * 0.12, "#ffffff"); } x += l + 0.012; } };
    const balcao = (f0, f1, alt, prof, c, tampo = "#f8f4ea") => { const m = U((f0 + f1) / 2), l = W * (f1 - f0); cx(m, y0, zt + prof / 2, l, alt - 0.03, prof, c); cx(m, y0 + alt - 0.03, zt + prof / 2 + 0.01, l + 0.012, 0.03, prof + 0.03, tampo, { roughness: 0.2 }); return zt + prof; };
    const porta = (f0, f1, ya, yb, z, c, puxador = "#9ca3af") => { const m = U((f0 + f1) / 2), l = W * (f1 - f0) - 0.014; cx(m, ya, z + 0.006, l, yb - ya, 0.014, c); cx(m, (ya + yb) / 2 + (yb - ya) * 0.3, z + 0.02, Math.min(0.09, l * 0.5), 0.012, 0.014, puxador, ME); };

    const DENTRO = {
      mercadinho() {
        for (const [i, f] of [0.13, 0.33, 0.52, 0.7].entries()) { prateleira(V(f)); fileira(V(f), 0.03, 0.97, H * 0.15, [VIVAS, ["#ef4444", "#facc15", "#16a34a", "#f97316"], ["#fde047", "#dc2626", "#2563eb", "#fff1d6"], VIVAS][i]); }
        for (const s of [0.03, 0.97]) cx(U(s), y0, zt + 0.1, 0.016, H * 0.86, 0.2, L.madeira, FO);
        // as caixas de fruta na frente e o carrinho
        for (const [i, c] of ["#f97316", "#dc2626"].entries()) { const x = U(0.17 + i * 0.2); cx(x, y0, zt + 0.33, W * 0.17, 0.12, 0.2, "#b9772f", FO); for (let q = 0; q < 8; q++) es(x + (q % 4 - 1.5) * W * 0.04, y0 + 0.135 + (q > 3 ? 0.02 : 0), zt + 0.28 + Math.floor(q / 4) * 0.09, 0.055, c); }
        const k = U(0.72), z = Math.min(zf - 0.2, zt + 0.5), R = "#dc1f2b"; for (const yy of [0.2, 0.27, 0.34]) tb([[k - 0.13, y0 + yy, z - 0.13], [k + 0.13, y0 + yy, z - 0.13], [k + 0.15, y0 + yy, z + 0.12], [k - 0.15, y0 + yy, z + 0.12], [k - 0.13, y0 + yy, z - 0.13]], 0.013, R); for (let i = 0; i < 5; i++) for (const s of [-1, 1]) cx(k - 0.12 + i * 0.06, y0 + 0.2, z + s * 0.125, 0.008, 0.15, 0.008, R); cx(k, y0 + 0.19, z, 0.26, 0.012, 0.23, R); tb([[k + 0.15, y0 + 0.34, z - 0.1], [k + 0.22, y0 + 0.44, z - 0.1], [k + 0.22, y0 + 0.44, z + 0.1], [k + 0.15, y0 + 0.34, z + 0.1]], 0.016, R); for (const s of [-1, 1]) for (const q of [-0.1, 0.11]) { tb([[k + q, y0 + 0.19, z + s * 0.09], [k + q, y0 + 0.05, z + s * 0.09]], 0.012, "#374151"); ds(k + q, y0 + 0.028, z + s * 0.09, 0.05, "#111827"); }
      },
      petshop() {
        prateleira(V(0.82), 0.05, 0.7, 0.17, "#f3f7ff"); prateleira(V(0.62), 0.05, 0.7, 0.17, "#f3f7ff"); fileira(V(0.82), 0.07, 0.68, H * 0.12, ["#facc15", "#f8fafc", "#f97316", "#38bdf8"]); fileira(V(0.62), 0.07, 0.3, H * 0.12, ["#16a34a", "#facc15", "#ef4444"]);
        const pata = (x, y, s, c) => { ds(x, y, zt + 0.004, s, c, FO, 0.006); for (const [a2, b] of [[-0.62, 0.42], [-0.22, 0.75], [0.22, 0.75], [0.62, 0.42]]) ds(x + a2 * s, y + b * s, zt + 0.004, s * 0.4, c, FO, 0.006); }; pata(U(0.83), V(0.8), 0.1, L.placa); pata(U(0.9), V(0.6), 0.07, L.placa); pata(U(0.76), V(0.6), 0.06, L.toldo);
        const ze = balcao(0.03, 0.56, H * 0.36, 0.24, "#7fb2ee"); for (const f of [[0.05, 0.3], [0.31, 0.54]]) porta(f[0], f[1], y0 + 0.03, y0 + H * 0.31, ze, "#eaf3ff"); void ze;
        // o cachorrinho de pelúcia em cima do balcão
        const x = U(0.4), y = y0 + H * 0.36, z = zt + 0.14, P1 = "#f4e4cc", P2 = "#d8b78c"; es(x, y + 0.075, z, 0.15, P1, FO); es(x, y + 0.185, z + 0.02, 0.12, P1, FO); es(x, y + 0.17, z + 0.075, 0.055, "#fffaf0", FO); es(x, y + 0.182, z + 0.102, 0.02, "#1f2937"); for (const s of [-1, 1]) { es(x + s * 0.058, y + 0.2, z + 0.01, 0.055, P2, FO, 1.5); es(x + s * 0.026, y + 0.202, z + 0.073, 0.014, "#111827"); es(x + s * 0.05, y + 0.03, z + 0.07, 0.06, P1, FO); }
        // a casinha e os potes
        const k = U(0.77), zc = zt + 0.26, lc = W * 0.34, hc = H * 0.25; for (const s of [-1, 1]) cx(k + s * (lc / 2 - 0.012), y0, zc, 0.024, hc, 0.3, "#c26a24", FO); cx(k, y0, zc - 0.138, lc, hc, 0.024, "#c26a24", FO); const f = new T.Shape(); f.moveTo(-lc / 2, 0); f.lineTo(lc / 2, 0); f.lineTo(lc / 2, hc); f.lineTo(0, hc + lc * 0.42); f.lineTo(-lc / 2, hc); f.closePath(); const furo = new T.Path(); furo.moveTo(-lc * 0.23, 0.02); furo.lineTo(-lc * 0.23, hc * 0.56); furo.absarc(0, hc * 0.56, lc * 0.23, Math.PI, 0, true); furo.lineTo(lc * 0.23, 0.02); f.holes.push(furo); const gf = malha(new T.ExtrudeGeometry(f, { depth: 0.024, bevelEnabled: false }), material("#d97f33", FO)); gf.position.set(k, y0, zc + 0.126); g.push(gf); for (const s of [-1, 1]) { const t = malha(caixa(lc * 0.76, 0.024, 0.36), material("#1d4fa8", FO)); t.position.set(k + s * lc * 0.27, y0 + hc + lc * 0.21, zc); t.rotation.z = -s * Math.atan(0.84); g.push(t); }
        for (const [q, c] of [[0.12, "#2563eb"], [0.3, "#f97316"]]) { cl(U(q), y0, zt + 0.34, 0.12, 0.045, c, PL, 0.1); cl(U(q), y0 + 0.04, zt + 0.34, 0.085, 0.008, "#8a5a2b", FO); }
      },
      cozinha() {
        cx(U(0.29), V(0.62), zt + 0.08, W * 0.46, H * 0.28, 0.02, L.madeira, FO); prateleira(V(0.62), 0.06, 0.52, 0.16); prateleira(V(0.76), 0.06, 0.52, 0.16); prateleira(V(0.905), 0.06, 0.52, 0.16); for (const f of [0.06, 0.52]) cx(U(f), V(0.6), zt + 0.08, 0.018, H * 0.3, 0.16, L.madeira, FO);
        for (let i = 0; i < 4; i++) { cl(U(0.12 + i * 0.105), V(0.62), zt + 0.09, 0.055, 0.05, ["#fff7e6", "#ef4444", "#facc15", "#fff7e6"][i]); cl(U(0.12 + i * 0.105), V(0.76), zt + 0.09, 0.05, 0.07, ["#f97316", "#fff7e6", "#16a34a", "#dc2626"][i]); }
        // os utensílios pendurados
        tb([[U(0.6), V(0.88), zt + 0.05], [U(0.95), V(0.88), zt + 0.05]], 0.014, "#9ca3af", ME); for (let i = 0; i < 4; i++) { const x = U(0.64 + i * 0.09), y = V(0.88); tb([[x, y, zt + 0.055], [x, y - 0.14, zt + 0.055]], 0.012, "#c2571a"); i % 2 ? ds(x, y - 0.17, zt + 0.055, 0.07, "#f97316") : cx(x, y - 0.21, zt + 0.055, 0.04, 0.075, 0.012, "#f97316"); }
        const ze = balcao(0.03, 0.56, H * 0.42, 0.34, "#f5efe2"), y = y0 + H * 0.42; porta(0.045, 0.2, y0 + 0.03, y - 0.05, ze, "#aab4c0"); porta(0.21, 0.375, y0 + 0.03, y - 0.05, ze, "#ffffff"); porta(0.385, 0.545, y0 + 0.03, y - 0.05, ze, "#ffffff"); cx(U(0.24), y - 0.008, zt + 0.18, 0.2, 0.012, 0.17, "#9aa3ad", ME); tb([[U(0.24), y, zt + 0.06], [U(0.24), y + 0.13, zt + 0.06], [U(0.24), y + 0.14, zt + 0.12], [U(0.24), y + 0.1, zt + 0.14]], 0.018, "#cbd5e1", ME);
        // o fogão amarelo com o forno
        const k = U(0.77), lf = W * 0.38, za = zt + 0.36; cx(k, y0, zt + 0.18, lf, H * 0.42, 0.36, "#f5b301"); cx(k, y - 0.002, zt + 0.18, lf, 0.014, 0.35, "#1f2937", ME); cx(k, y0 + 0.05, za + 0.004, lf * 0.82, H * 0.2, 0.012, "#111827", { roughness: 0.12 }); cx(k, y0 + 0.06 + H * 0.2, za + 0.02, lf * 0.7, 0.014, 0.018, "#e5e7eb", ME); for (let i = 0; i < 4; i++) ds(k - lf * 0.3 + i * lf * 0.2, y - 0.06, za + 0.008, 0.034, "#1f2937"); for (const [q, z] of [[-0.24, 0.1], [0.24, 0.1], [-0.24, 0.26], [0.24, 0.26]]) an(k + q * lf, y + 0.016, zt + z, 0.09, 0.012, "#374151", ME).rotation.x = Math.PI / 2; cl(k - lf * 0.22, y + 0.02, zt + 0.12, 0.12, 0.08, "#374151", ME); cl(k + lf * 0.24, y + 0.02, zt + 0.13, 0.1, 0.06, "#dc2626"); tb([[k + lf * 0.24 + 0.05, y + 0.06, zt + 0.13], [k + lf * 0.24 + 0.14, y + 0.07, zt + 0.16]], 0.014, "#111827");
      },
      hospital() {
        const mon = cartaz("monitor", 0.36, 0.24, (q, A, B) => { q.fillStyle = "#06263f"; q.fillRect(0, 0, A, B); q.strokeStyle = "#0f4a72"; q.lineWidth = 1; for (let i = 1; i < 10; i++) { q.beginPath(); q.moveTo((i * A) / 10, 0); q.lineTo((i * A) / 10, B); q.moveTo(0, (i * B) / 8); q.lineTo(A, (i * B) / 8); q.stroke(); } q.strokeStyle = "#4ff0ff"; q.lineWidth = B * 0.035; q.lineJoin = "round"; q.beginPath(); [[0, 0.5], [0.24, 0.5], [0.3, 0.4], [0.36, 0.5], [0.42, 0.5], [0.47, 0.12], [0.54, 0.86], [0.6, 0.5], [0.72, 0.5], [0.78, 0.38], [0.84, 0.5], [1, 0.5]].forEach(([x, y], i) => (i ? q.lineTo(x * A, y * B) : q.moveTo(x * A, y * B))); q.stroke(); }, 0.9);
        cx(U(0.36), V(0.6), zt + 0.03, 0.38, 0.27, 0.04, "#e5e7eb"); qd(U(0.36), V(0.6) + 0.135, zt + 0.052, 0.34, 0.225, mon); prateleira(V(0.9), 0.08, 0.6, 0.15, "#ffffff"); fileira(V(0.9), 0.1, 0.58, H * 0.08, ["#ffffff", "#38bdf8", "#ef4444", "#fde68a"]);
        // o estetoscópio na parede
        const sx = U(0.79), sy = V(0.9), zs = zt + 0.03; tb([[sx - 0.045, sy, zs], [sx - 0.055, sy - 0.12, zs], [sx, sy - 0.2, zs], [sx + 0.055, sy - 0.12, zs], [sx + 0.045, sy, zs]], 0.014, "#1f2937"); tb([[sx, sy - 0.2, zs], [sx + 0.03, sy - 0.3, zs + 0.01], [sx - 0.03, sy - 0.36, zs + 0.01]], 0.014, "#1f2937"); ds(sx - 0.035, sy - 0.385, zs + 0.012, 0.06, "#cbd5e1", ME);
        const ze = balcao(0.03, 0.68, H * 0.4, 0.32, "#fbfaf6", "#d8323a"), y = y0 + H * 0.4; porta(0.045, 0.24, y0 + 0.03, y - 0.05, ze, "#ffffff"); porta(0.25, 0.46, y0 + 0.03, y - 0.05, ze, "#ffffff"); porta(0.47, 0.665, y0 + 0.03, y - 0.05, ze, "#ffffff"); const cxr = U(0.355), cy = (y0 + y) / 2 - 0.02; ds(cxr, cy, ze + 0.022, 0.16, "#dc2626"); cx(cxr, cy - 0.05, ze + 0.034, 0.034, 0.1, 0.008, "#ffffff"); cx(cxr, cy - 0.017, ze + 0.034, 0.1, 0.034, 0.008, "#ffffff");
        for (const [f, c] of [[0.1, "#38bdf8"], [0.17, "#ffffff"], [0.24, "#22c55e"]]) { cl(U(f), y, zt + 0.12, 0.055, 0.1, c); cl(U(f), y + 0.1, zt + 0.12, 0.034, 0.03, "#dc2626"); } cx(U(0.52), y, zt + 0.16, 0.16, 0.1, 0.11, "#dc2626"); cx(U(0.52), y + 0.03, zt + 0.218, 0.016, 0.05, 0.006, "#ffffff"); cx(U(0.52), y + 0.047, zt + 0.218, 0.05, 0.016, 0.006, "#ffffff");
        // as gavetas vermelhas do outro lado
        for (let i = 0; i < 3; i++) { cx(U(0.84), y0 + i * H * 0.13, zt + 0.15, W * 0.26, H * 0.125, 0.3, "#d8323a"); cx(U(0.84), y0 + i * H * 0.13 + H * 0.06, zt + 0.308, 0.09, 0.014, 0.014, "#ffffff"); } cl(U(0.84), y0 + H * 0.385, zt + 0.15, 0.08, 0.1, "#ffffff"); for (let i = 0; i < 3; i++) tb([[U(0.84) + (i - 1) * 0.018, y0 + H * 0.4, zt + 0.15], [U(0.84) + (i - 1) * 0.04, y0 + H * 0.4 + 0.17, zt + 0.15]], 0.01, ["#38bdf8", "#facc15", "#22c55e"][i]);
      },
      oficina() {
        cx(U(0.5), V(0.5), zt + 0.012, W * 0.92, H * 0.44, 0.014, "#d9a35a", FO); const y = V(0.9), AC = "#d1d5db"; for (let i = 0; i < 7; i++) { const x = U(0.12 + i * 0.125), c = ["#ef4444", "#2563eb", "#facc15"][i % 3], z = zt + 0.03; if (i % 3 === 0) { tb([[x, y - 0.02, z], [x, y - 0.2, z]], 0.018, c); cx(x, y - 0.06, z, 0.09, 0.045, 0.03, AC, ME); } else if (i % 3 === 1) { tb([[x, y - 0.08, z], [x, y - 0.24, z]], 0.02, AC, ME); an(x, y - 0.05, z, 0.06, 0.018, AC, ME, 4.6).rotation.z = -0.7; } else { cl(x, y - 0.24, z, 0.032, 0.1, c); tb([[x, y - 0.14, z], [x, y - 0.02, z]], 0.01, AC, ME); } }
        const ze = balcao(0.03, 0.6, H * 0.4, 0.34, "#ef4444", "#cfa06a"), yb = y0 + H * 0.4; for (let i = 0; i < 3; i++) { const yy = y0 + 0.03 + i * H * 0.115; cx(U(0.315), yy, ze + 0.006, W * 0.53, H * 0.1, 0.014, "#dc2626"); cx(U(0.315), yy + H * 0.05, ze + 0.02, 0.2, 0.014, 0.014, AC, ME); } cx(U(0.16), yb, zt + 0.16, 0.13, 0.09, 0.1, "#2563eb"); cx(U(0.16), yb + 0.09, zt + 0.16, 0.09, 0.05, 0.02, AC, ME); for (let i = 0; i < 3; i++) { const x = U(0.36 + i * 0.09); an(x, yb + 0.05, zt + 0.14, 0.075, 0.025, ["#facc15", "#22c55e", "#f97316"][i]); }
        for (let i = 0; i < 3; i++) { const p = an(U(0.8), y0 + 0.06 + i * 0.105, zt + 0.24, 0.22, 0.1, "#1f2937", { roughness: 0.85 }); p.rotation.x = Math.PI / 2; } ds(U(0.8), V(0.3), zt + 0.06, 0.2, "#facc15");
      },
      sorveteria() {
        prateleira(V(0.7), 0.05, 0.95, 0.16, "#ffffff"); for (let i = 0; i < 6; i++) { const x = U(0.12 + i * 0.152), c = ["#ec4899", "#8a4b2a", "#7fdcd0", "#fff3c4", "#a78bfa", "#facc15"][i]; const k = malha(new T.ConeGeometry(0.035, 0.12, 14), material("#d9984f", FO)); k.rotation.x = Math.PI; k.position.set(x, V(0.7) + 0.07, zt + 0.09); g.push(k); es(x, V(0.7) + 0.15, zt + 0.09, 0.078, c); es(x, V(0.7) + 0.195, zt + 0.09, 0.056, c); es(x, V(0.7) + 0.228, zt + 0.09, 0.02, "#dc2626"); }
        const ze = balcao(0.03, 0.97, H * 0.42, 0.36, "#fff1f7", "#f9a8d4"), y = y0 + H * 0.42; for (let i = 0; i < 7; i++) cx(U(0.11 + i * 0.13), y0 + 0.02, ze + 0.006, W * 0.062, H * 0.36, 0.012, i % 2 ? "#7fdcd0" : "#f472b6"); for (let i = 0; i < 5; i++) { const x = U(0.16 + i * 0.17); cx(x, y, zt + 0.18, W * 0.14, 0.035, 0.2, "#e2e8f0", ME); es(x, y + 0.045, zt + 0.18, W * 0.12, ["#ec4899", "#8a4b2a", "#7fdcd0", "#fff3c4", "#a78bfa"][i], FO, 0.6); } const v = qd(U(0.5), y + 0.11, ze - 0.01, W * 0.88, 0.2, material("#dff6ff", { transparent: true, opacity: 0.25, roughness: 0.05 })); v.rotation.x = -0.25;
      },
      salao() {
        cx(U(0.36), V(0.44), zt + 0.012, W * 0.44, H * 0.48, 0.02, "#ffffff"); cx(U(0.36), V(0.47), zt + 0.026, W * 0.36, H * 0.42, 0.01, "#cfe8f7", { roughness: 0.05, metalness: 0.75 }); const lz = material("#fff3d0", { emissive: "#ffe3a3", emissiveIntensity: 1.6 }); for (let i = 0; i < 5; i++) for (const s of [-1, 1]) es(U(0.36) + s * W * 0.2, V(0.49 + i * 0.095), zt + 0.036, 0.032, lz);
        prateleira(V(0.76), 0.64, 0.96, 0.16, "#ffffff"); prateleira(V(0.58), 0.64, 0.96, 0.16, "#ffffff"); fileira(V(0.76), 0.65, 0.95, H * 0.11, ["#ec4899", "#a855f7", "#facc15", "#7fdcd0"]); fileira(V(0.58), 0.65, 0.95, H * 0.11, ["#f472b6", "#ffffff", "#a78bfa"]);
        const ze = balcao(0.05, 0.96, H * 0.37, 0.24, "#fdf4ff", "#e9d5ff"), y = y0 + H * 0.37; for (const f of [[0.065, 0.34], [0.35, 0.65], [0.66, 0.945]]) porta(f[0], f[1], y0 + 0.03, y - 0.05, ze, "#f5d0fe"); tb([[U(0.16), y + 0.05, zt + 0.13], [U(0.25), y + 0.06, zt + 0.13]], 0.05, "#ec4899"); cx(U(0.17), y, zt + 0.13, 0.03, 0.06, 0.03, "#db2777"); for (let i = 0; i < 3; i++) cl(U(0.44 + i * 0.07), y, zt + 0.12, 0.035, 0.07, ["#ef4444", "#a855f7", "#f472b6"][i]);
        cl(U(0.42), y0, zt + 0.42, 0.24, 0.03, "#cbd5e1", ME); cl(U(0.42), y0 + 0.03, zt + 0.42, 0.05, H * 0.17, "#cbd5e1", ME); cl(U(0.42), y0 + H * 0.19, zt + 0.42, 0.26, 0.07, "#ec4899");
      },
      pizzaria() {
        // o forno de tijolo com o fogo
        const k = U(0.68), zf2 = zt + 0.3; cx(k, y0, zt + 0.15, W * 0.52, H * 0.42, 0.3, "#b4552d", FO); const s = new T.Shape(), R = W * 0.26; s.absarc(0, 0, R, 0, Math.PI); s.lineTo(-R, 0); const q = new T.Path(); q.absarc(0, 0.02, R * 0.6, 0, Math.PI); q.lineTo(-R * 0.6, 0.02); s.holes.push(q); const f = malha(new T.ExtrudeGeometry(s, { depth: 0.3, bevelEnabled: false, curveSegments: 20 }), material("#c9683a", FO)); f.position.set(k, y0 + H * 0.42, zt); g.push(f); cx(k, y0 + H * 0.42, zt + 0.02, R * 1.1, R * 0.5, 0.01, material("#ff7a1a", { emissive: "#ff5a00", emissiveIntensity: 1.8 })); for (let i = 0; i < 8; i++) { const a2 = (i + 0.5) * Math.PI / 8, b = cx(k + Math.cos(a2) * R * 0.82, y0 + H * 0.42 + Math.sin(a2) * R * 0.82 - 0.02, zf2 + 0.004, 0.04, 0.05, 0.012, i % 2 ? "#e08a57" : "#8f3f1f", FO); b.rotation.z = a2 - Math.PI / 2; }
        const pz = (x, y, z, dia, de) => { const b = ds(x, y, z, dia, "#e8b45e", FO, 0.016), c = ds(x, y, z, dia * 0.86, "#fbd34d", FO, 0.022); if (de) { b.rotation.x = c.rotation.x = 0; } for (let i = 0; i < 6; i++) { const a2 = i * 1.05, px = x + Math.cos(a2) * dia * 0.27, pv = Math.sin(a2) * dia * 0.27, m = ds(px, de ? y : y + pv, de ? z + pv : z, dia * 0.15, "#c81e1e", FO, 0.03); if (de) m.rotation.x = 0; } }; pz(k, y0 + H * 0.42 + 0.02, zt + 0.24, 0.17, true); pz(U(0.22), V(0.76), zt + 0.02, 0.26, false);
        const y = y0 + H * 0.4, ze = balcao(0.03, 0.4, H * 0.4, 0.32, "#166534", "#f3e3c3"); porta(0.045, 0.215, y0 + 0.03, y - 0.05, ze, "#ffffff"); porta(0.225, 0.39, y0 + 0.03, y - 0.05, ze, "#dc2626"); pz(U(0.21), y + 0.012, zt + 0.2, 0.22, true); for (let i = 0; i < 3; i++) cl(U(0.08 + i * 0.05), y, zt + 0.06, 0.035, 0.1, ["#dc2626", "#16a34a", "#facc15"][i]);
      },
      estudio() {
        // o teclado, a bateria e as caixas de som
        const y = y0 + H * 0.4; for (const f of [0.1, 0.46]) cx(U(f), y0, zt + 0.16, 0.03, H * 0.38, 0.2, "#111827"); cx(U(0.28), y, zt + 0.17, W * 0.46, 0.05, 0.22, "#111827"); cx(U(0.28), y + 0.05, zt + 0.21, W * 0.42, 0.012, 0.12, "#ffffff"); for (let i = 0; i < 9; i++) cx(U(0.1 + i * 0.045), y + 0.06, zt + 0.19, 0.014, 0.012, 0.075, "#111827"); const k = U(0.76), z = zt + 0.28; const b = ds(k, y0 + 0.15, z, 0.3, "#ef4444", PL, 0.2); void b; ds(k, y0 + 0.15, z + 0.102, 0.26, "#fff7e6", FO, 0.006); for (const [q, yy, dia, c] of [[-0.14, 0.34, 0.17, "#ef4444"], [0.12, 0.35, 0.17, "#ef4444"]]) { cl(k + q, y0 + yy, z - 0.02, dia, 0.1, c); cl(k + q, y0 + yy + 0.1, z - 0.02, dia, 0.006, "#fff7e6"); } for (const s of [-1, 1]) { tb([[k + s * 0.2, y0, z - 0.08], [k + s * 0.2, y0 + 0.55, z - 0.08]], 0.014, "#cbd5e1", ME); cl(k + s * 0.2, y0 + 0.55, z - 0.08, 0.2, 0.008, "#fbbf24", ME); }
        for (const f of [0.12, 0.88]) { cx(U(f), V(0.68), zt + 0.08, 0.16, 0.26, 0.14, "#0f172a"); ds(U(f), V(0.68) + 0.09, zt + 0.155, 0.11, "#6d28d9"); ds(U(f), V(0.68) + 0.2, zt + 0.155, 0.055, "#22d3ee"); } const n = cartaz("ondas", 0.5, 0.2, (q, A, B) => { q.fillStyle = "#120b2e"; q.fillRect(0, 0, A, B); for (let i = 0; i < 26; i++) { const v = (0.25 + 0.7 * Math.abs(Math.sin(i * 0.9) * Math.cos(i * 0.37))) * B * 0.8; q.fillStyle = `hsl(${190 + i * 6} 95% 60%)`; q.fillRect(((i + 0.5) * A) / 27, (B - v) / 2, A / 42, v); } }, 1); qd(U(0.5), V(0.8), zt + 0.02, W * 0.46, 0.2, n);
      },
      foguete() {
        const cz = cartaz("espaco", 0.8, 0.5, (q, A, B) => { q.fillStyle = "#0b1030"; q.fillRect(0, 0, A, B); let s = 9; for (let i = 0; i < 90; i++) { s = (s * 1664525 + 1013904223) >>> 0; const x = (s / 4294967296) * A; s = (s * 1664525 + 1013904223) >>> 0; q.fillStyle = "rgba(255,255,255,.8)"; q.fillRect(x, (s / 4294967296) * B, 2, 2); } for (const [x, y, d2, c1, c2] of [[0.25, 0.4, 0.34, "#ffb26b", "#b43d12"], [0.7, 0.3, 0.2, "#7dd3fc", "#1d4ed8"], [0.62, 0.75, 0.14, "#fde68a", "#ca8a04"]]) { const gr = q.createRadialGradient(x * A - d2 * B * 0.3, y * B - d2 * B * 0.3, 2, x * A, y * B, d2 * B); gr.addColorStop(0, c1); gr.addColorStop(1, c2); q.fillStyle = gr; q.beginPath(); q.arc(x * A, y * B, d2 * B, 0, 7); q.fill(); } }, 0.7); qd(U(0.5), V(0.69), zt + 0.02, W * 0.9, H * 0.48, cz);
        const ze = balcao(0.04, 0.96, H * 0.36, 0.3, "#64748b", "#e2e8f0"), y = y0 + H * 0.36; for (let i = 0; i < 14; i++) { const x = U(0.12 + (i % 7) * 0.127), yy = y0 + 0.09 + Math.floor(i / 7) * 0.11; ds(x, yy, ze + 0.012, 0.055, material(VIVAS[i % 8], { emissive: VIVAS[i % 8], emissiveIntensity: 0.7 })); } for (const f of [0.28, 0.72]) { cl(U(f), y, zt + 0.17, 0.09, 0.02, "#111827"); tb([[U(f), y + 0.02, zt + 0.17], [U(f), y + 0.13, zt + 0.19]], 0.022, "#111827"); es(U(f), y + 0.15, zt + 0.195, 0.05, "#ef4444"); }
      },
    };
    aceso = 0.24; (DENTRO[tipo] || DENTRO.mercadinho)(); aceso = 0;

    // o toldo listrado, em arcos na ponta
    if (!op.semToldo) {
      const saia = Math.min(0.24, P * 0.3), cai = 0.17, n = Math.max(7, Math.round(w / 0.115) | 1), l = w / n;
      for (let i = 0; i < n; i++) {
        const c = i % 2 ? "#fff8ec" : L.toldo, x = -w / 2 + l * (i + 0.5), m = material(c, { roughness: 0.6, side: T.DoubleSide }), t = malha(new T.PlaneGeometry(l, Math.hypot(saia, cai)), m); t.position.set(x, yT - cai / 2, zf + saia / 2 - 0.02); t.rotation.x = -(Math.PI / 2 - Math.atan2(cai, saia)); g.push(t);
        const s = new T.Shape(); s.moveTo(-l / 2, 0); s.lineTo(l / 2, 0); s.lineTo(l / 2, -0.05); s.absarc(0, -0.05, l / 2, 0, Math.PI, true); s.closePath(); const f = malha(new T.ShapeGeometry(s, 8), m); f.position.set(x, yT - cai, zf + saia - 0.02); g.push(f);
      }
    }
    // a placa
    const wp = w * 0.9, z = zf + 0.03, pl = malha(new T.PlaneGeometry(wp, aPlaca), placa(op.texto || L.nome, L.placa, L.simbolo, wp, aPlaca)); pl.position.set(0, a - aPlaca / 2, z); pl.castShadow = false; g.push(pl); cx(0, a - aPlaca * 0.8, z - 0.03, wp * 0.8, aPlaca * 0.6, 0.045, L.placa);
    if (!op.soFrente) for (const s of [-1, 1]) cx(s * (w / 2 - e / 2), yT - 0.02, 0, e, 0.04, d, L.corpo);
    // solta no salão, ela é vista por trás e de lado: as costas e as laterais também são da loja
    if (!op.soFrente) {
      const costas = (l, al, nome) => cartaz(["costas", tipo, L.corpo, op.texto || "", l.toFixed(2), al.toFixed(2), nome].join("|"), l, al, (g, W, H) => {
        const n = Math.max(5, Math.round(l / 0.16) | 1), f = W / n, y = H * 0.13, r = Math.min(W * 0.33, H * 0.2); g.fillStyle = L.corpo; g.fillRect(0, 0, W, H);
        g.fillStyle = L.placa; g.globalAlpha = 0.22; g.fillRect(0, H * 0.8, W, H * 0.2); g.globalAlpha = 1; g.fillStyle = "#fffdf6"; g.fillRect(0, H * 0.795, W, H * 0.012);
        for (let i = 0; i < n; i++) { g.fillStyle = i % 2 ? "#fff8ec" : L.toldo; g.fillRect(i * f, 0, f + 1, y); g.beginPath(); g.arc((i + 0.5) * f, y, f / 2, 0, Math.PI); g.fill(); }
        g.fillStyle = "#fffdf6"; g.beginPath(); g.arc(W / 2, H * 0.46, r, 0, 7); g.fill(); g.fillStyle = g.strokeStyle = L.placa; g.lineJoin = g.lineCap = "round"; (SIMBOLOS[L.simbolo] || SIMBOLOS.carrinho)(g, W / 2, H * 0.46, r * 1.25);
        if (nome) { let t = H * 0.075; g.textAlign = "center"; g.textBaseline = "middle"; for (; t > 8; t -= 2) { g.font = `800 ${t}px "Trebuchet MS", "Segoe UI", Arial, sans-serif`; if (g.measureText(nome).width < W * 0.86) break; } g.fillStyle = "#fffdf6"; g.shadowColor = "rgba(0,0,0,.4)"; g.shadowBlur = t * 0.12; g.fillText(nome, W / 2, H * 0.73); g.shadowBlur = 0; }
      });
      qd(0, yT / 2, -d / 2 - 0.004, w - 0.01, yT - 0.01, costas(w, yT, op.texto || L.nome), Math.PI); for (const s of [-1, 1]) qd(s * (w / 2 + 0.004), yT / 2, 0, d - 0.01, yT - 0.01, costas(d, yT, ""), (s * Math.PI) / 2);
    }
    return g;
  }
  return { loja, placa, cartaz };
}
