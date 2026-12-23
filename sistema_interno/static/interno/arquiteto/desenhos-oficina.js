/* ======================================================================
   AS FORMAS LIVRES do montador de objeto (oficina.js): bloco, poste, viga,
   painel com abertura, rampa, teto de quatro águas, cano curvo, letreiro...
   Cada uma tem medida, material, quina redonda e inclinação próprios, e
   entra em qualquer projeto como peça comum (cena.js desenha igual).

   Base em y = 0 (o ponto mais baixo, mesmo inclinada), o meio em x = z = 0,
   a frente em +z. `d` só tem números, porque é assim que o projeto guarda:
     mat      o material (MATERIAIS)
     canto    o raio das quinas, em metros
     rx, rz   inclina para a frente e para o lado, em graus
   ====================================================================== */
import { kitDeFormas } from "./kit-formas.js";
import { desenhosDasMaquinas } from "./maquina-nossa.js";

const RAD = Math.PI / 180;
/** O material de uma forma livre: a ordem é o que fica guardado em `d.mat`, então só se acrescenta no fim. */
export const MATERIAIS = [
  { nome: "Espuma", icone: "bi-cloud" }, { nome: "Plástico", icone: "bi-droplet" }, { nome: "Metal", icone: "bi-gear" }, { nome: "Madeira", icone: "bi-tree" },
  { nome: "Vidro", icone: "bi-window" }, { nome: "Rede", icone: "bi-grid-3x3" }, { nome: "Luz", icone: "bi-lightbulb" }, { nome: "Lona", icone: "bi-flag" },
];
export const ABERTURAS = ["Sem abertura", "Janela redonda", "Janela", "Porta em arco"];

const F = (nome, icone, cor, d, extra = {}) => ({ nome, icone, grupo: "formas", cor, d: { ...d, mat: 0, ...extra } });
export const CATALOGO_DA_OFICINA = {
  of_caixa: F("Bloco", "bi-box", "#2563eb", { largura: 1, altura: 0.5, profundidade: 1, canto: 0.03 }),
  of_cilindro: F("Cilindro", "bi-database", "#f97316", { diametro: 0.6, diametro_cima: 0.6, altura: 0.6, canto: 0.02 }),
  of_viga: F("Viga ou cano", "bi-slash-lg", "#facc15", { comprimento: 2, diametro: 0.1, quadrada: 0, sobe: 0 }, { mat: 2 }),
  of_painel: F("Painel", "bi-aspect-ratio", "#0ea5e9", { largura: 1.5, altura: 1, espessura: 0.04, canto: 0.08, abertura: 0 }, { mat: 1 }),
  of_piramide: F("Teto de quatro águas", "bi-caret-up", "#ef4444", { largura: 2, profundidade: 2, altura: 0.7, cume: 0 }, { mat: 7 }),
  of_cunha: F("Rampa", "bi-triangle", "#22c55e", { largura: 1, profundidade: 1.2, altura: 0.5, raso: 0 }),
  of_esfera: F("Bola", "bi-circle", "#ec4899", { largura: 0.6, altura: 0.6, profundidade: 0.6 }, { mat: 1 }),
  of_anel: F("Argola", "bi-record-circle", "#8b5cf6", { diametro: 0.8, grosso: 0.08, abre: 360, rx: 0 }, { mat: 1 }),
  of_meia: F("Meia-lua", "bi-circle-half", "#14b8a6", { largura: 1, altura: 0.5, profundidade: 0.4 }),
  of_prisma: F("Prisma", "bi-hexagon", "#a3e635", { diametro: 1, altura: 0.4, lados: 6 }),
  of_curva: F("Cano curvo", "bi-arrow-90deg-up", "#facc15", { raio: 0.8, graus: 90, diametro: 0.1 }, { mat: 2 }),
  of_letreiro: F("Letreiro de luz", "bi-type", "#ff2fa3", { largura: 2, altura: 0.5, espessura: 0.08, canto: 0.1 }, { mat: 6 }),
};

export function desenhosDaOficina(T, h) {
  const { malha, material, rede } = h, { fibra, lona, metal, luz, tela, fio } = kitDeFormas(T, h), V = (x, y, z) => new T.Vector3(x, y, z);
  const madeira = (cor) => tela(`madeira|${cor}`, 256, 256, (g, w, a) => {
    g.fillStyle = cor; g.fillRect(0, 0, w, a); let s = 11; const r = () => ((s = (s * 16807) % 2147483647) / 2147483647);
    for (let i = 0; i < 46; i++) { const y = r() * a, f = 3 + r() * 7; g.strokeStyle = `rgba(${r() < 0.6 ? "40,20,8" : "255,240,215"},${0.06 + r() * 0.13})`; g.lineWidth = 0.8 + r() * 2.4; g.beginPath(); for (let x = 0; x <= w; x += 16) g.lineTo(x, y + Math.sin((x / w) * Math.PI * 2 + i) * f); g.stroke(); }
    g.fillStyle = "rgba(30,14,4,.28)"; for (const y of [0, a / 2]) g.fillRect(0, y, w, 2);
  }, { rep: true, roughness: 0.7 });
  /** O material da peça; `l` e `a`: a medida da face maior, para a rede e a madeira ficarem do tamanho certo. */
  const pele = (d, cor, l = 1, a = 1) => {
    switch (Math.round(d.mat || 0)) {
      case 1: return fibra(cor); case 2: return metal(cor); case 3: return madeira(cor); case 5: return rede(l, a, cor); case 6: return luz(cor, 1.15); case 7: return material(cor, { roughness: 0.6, side: T.DoubleSide, envMapIntensity: 0.7 });
      case 4: return material(cor, { transparent: true, opacity: 0.34, roughness: 0.06, metalness: 0.02, side: T.DoubleSide, depthWrite: false });
      default: return lona(cor);
    }
  };
  /** O veio da madeira em metros, e não esticado na peça inteira. */
  // Curvas com lados sempre múltiplos de 4: a caixa da peça sai igual dos quatro lados e com o diâmetro certo em qualquer aparelho (o leve tem menos lados, folego.js)
  const menos = T.leve ? new T.CylinderGeometry(1, 1, 1, 400, 1, true).parameters.radialSegments / 400 : 1, lados4 = (n) => Math.max(16, Math.round((n * menos) / 4) * 4) / menos;
  const emMetros = (g, d) => {
    if (Math.round(d.mat || 0) !== 3 || !g.attributes.uv) return g; const p = g.attributes.position, n = g.attributes.normal, u = g.attributes.uv;
    for (let i = 0; i < p.count; i++) { const x = Math.abs(n.getX(i)), y = Math.abs(n.getY(i)), z = Math.abs(n.getZ(i)); if (y > x && y > z) u.setXY(i, p.getX(i), p.getZ(i)); else if (x > z) u.setXY(i, p.getZ(i), p.getY(i)); else u.setXY(i, p.getX(i), p.getY(i)); } return g;
  };
  /** O bloco de quinas redondas: cada aresta vira um quarto de volta de raio `r`, e o miolo das faces continua plano. */
  function quinaRedonda(w, a, p, r) {
    r = Math.min(r || 0, w / 2, a / 2, p / 2); if (r < 0.002) return new T.BoxGeometry(w, a, p);
    const k = T.leve ? 2 : 3, n = 2 * k + 1, g = new T.BoxGeometry(2, 2, 2, n, n, n), pos = g.attributes.position, nor = g.attributes.normal, miolo = [w / 2 - r, a / 2 - r, p / 2 - r], q = V(0, 0, 0);
    /** Do ponto da malha (-1 a 1) para [o lado, a direção]: as primeiras `k` fatias fazem a curva de um lado, as últimas a do outro. */
    const eixo = (v) => { const i = Math.round(((v + 1) / 2) * n); return i <= k ? [-1, Math.tan((i / k - 1) * Math.PI / 4)] : [1, Math.tan(((i - k - 1) / k) * Math.PI / 4)]; };
    for (let i = 0; i < pos.count; i++) { const e = [pos.getX(i), pos.getY(i), pos.getZ(i)].map(eixo); q.set(e[0][1], e[1][1], e[2][1]).normalize(); nor.setXYZ(i, q.x, q.y, q.z); pos.setXYZ(i, e[0][0] * miolo[0] + q.x * r, e[1][0] * miolo[1] + q.y * r, e[2][0] * miolo[2] + q.z * r); }
    return g;
  }
  const claro = (cor) => { const c = new T.Color(cor), l = c.r * 0.3 + c.g * 0.59 + c.b * 0.11; return l > 0.42; };
  /** O texto escrito na face da frente, em `z`, dentro de l × a. */
  function escrito(texto, l, a, z, cor, brilha) {
    const px = 1024, py = Math.max(64, Math.min(1024, Math.round((px * a) / l))), m = tela(`of|${texto}|${cor}|${px}x${py}|${brilha ? 1 : 0}`, px, py, (g, w, alt) => {
      g.clearRect(0, 0, w, alt); g.textAlign = "center"; g.textBaseline = "middle"; let t = alt * 0.8; g.font = `900 ${t}px Nunito, "Baloo 2", Arial Black, sans-serif`; const larg = g.measureText(texto).width; if (larg > w * 0.94) t *= (w * 0.94) / larg; g.font = `900 ${t}px Nunito, "Baloo 2", Arial Black, sans-serif`; g.fillStyle = cor; g.fillText(texto, w / 2, alt / 2 + t * 0.04);
    }, { transparent: true, alphaTest: 0.35, side: T.FrontSide, ...(brilha ? { emissive: new T.Color("#ffffff"), emissiveIntensity: 0.55 } : {}) }); if (brilha && !m.emissiveMap) m.emissiveMap = m.map;
    const q = malha(new T.PlaneGeometry(l, a), m); q.position.z = z; q.castShadow = false; return q;
  }
  /** Inclina e assenta: o ponto mais baixo vai para y = 0. */
  function pronta(lista, d) {
    const g = new T.Group(); for (const m of lista) g.add(m); if (d.rx || d.rz) g.rotation.set((d.rx || 0) * RAD, 0, (d.rz || 0) * RAD, "ZXY");
    const fora = new T.Group(); fora.add(g); fora.updateMatrixWorld(true); const c = new T.Box3(), t = new T.Box3(); g.traverse((m) => { if (m.isMesh) { const p = m.geometry.attributes.position, v = V(0, 0, 0); t.makeEmpty(); for (let i = 0; i < p.count; i++) t.expandByPoint(v.fromBufferAttribute(p, i).applyMatrix4(m.matrixWorld)); c.union(t); } });
    g.position.y = -c.min.y; return [fora];
  }
  const passa = (x) => (x && x.texto ? String(x.texto).trim() : "");
  /** O painel: contorno de quina redonda com a abertura recortada. */
  function chapa(l, a, e, r, abertura) {
    r = Math.min(r || 0, l / 2, a / 2); const s = new T.Shape(), x = l / 2, y = a / 2;
    s.moveTo(-x + r, -y); s.lineTo(x - r, -y); if (r) s.absarc(x - r, -y + r, r, -Math.PI / 2, 0); s.lineTo(x, y - r); if (r) s.absarc(x - r, y - r, r, 0, Math.PI / 2); s.lineTo(-x + r, y); if (r) s.absarc(-x + r, y - r, r, Math.PI / 2, Math.PI); s.lineTo(-x, -y + r); if (r) s.absarc(-x + r, -y + r, r, Math.PI, Math.PI * 1.5);
    const f = new T.Path(); if (abertura === 1) { f.absarc(0, 0, Math.min(l, a) * 0.32, 0, Math.PI * 2, true); s.holes.push(f); } else if (abertura === 2) { const w = l * 0.3, q = a * 0.28; f.moveTo(-w, -q); f.lineTo(-w, q); f.lineTo(w, q); f.lineTo(w, -q); f.lineTo(-w, -q); s.holes.push(f); } else if (abertura === 3) { const w = Math.min(l * 0.32, a * 0.4), topo = -y + Math.max(w + 0.05, a * 0.82) - w; f.moveTo(-w, -y + 0.02); f.lineTo(-w, topo); f.absarc(0, topo, w, Math.PI, 0, true); f.lineTo(w, -y + 0.02); f.lineTo(-w, -y + 0.02); s.holes.push(f); }
    const g = new T.ExtrudeGeometry(s, { depth: e, bevelEnabled: false, curveSegments: 12 }); g.translate(0, 0, -e / 2); const u = g.attributes.uv, p = g.attributes.position; for (let i = 0; i < p.count; i++) u.setXY(i, p.getX(i) / l + 0.5, p.getY(i) / a + 0.5); return g;
  }

  return {
    ...desenhosDasMaquinas(T, h),
    of_caixa(d, cor, x) {
      const l = d.largura, a = d.altura, p = d.profundidade, m = pele(d, cor, Math.max(l, p), a > 0.3 ? a : p), g = [malha(emMetros(quinaRedonda(l, a, p, d.canto), d), m)], t = passa(x);
      if (t) g.push(escrito(t, l * 0.9, a * 0.86, p / 2 + 0.004, x.cor2 || (claro(cor) ? "#1d1f26" : "#ffffff"))); return pronta(g, d);
    },
    of_cilindro(d, cor) {
      const r1 = d.diametro / 2, r2 = Math.max(0.002, (d.diametro_cima ?? d.diametro) / 2), a = d.altura, q = Math.min(d.canto || 0, r1, Math.max(r2, 0.003), a / 2), pts = [[0.0001, -a / 2]], arco = (cx, cy, r, de) => { for (let i = 0; i <= 5; i++) { const t = (de + i * 18) * RAD; pts.push([Math.max(0.0001, cx + Math.cos(t) * r), cy + Math.sin(t) * r]); } };
      if (q > 0.003) { arco(r1 - q, -a / 2 + q, q, -90); arco(Math.max(0, r2 - q), a / 2 - q, q, 0); } else pts.push([r1, -a / 2], [r1, -a / 2], [r2, a / 2], [r2, a / 2]); pts.push([0.0001, a / 2]);
      return pronta([malha(emMetros(new T.LatheGeometry(pts.map(([u, v]) => new T.Vector2(u, v)), lados4(40)), d), pele(d, cor, Math.PI * d.diametro, a))], d);
    },
    of_viga(d, cor) {
      const L = d.comprimento, r = d.diametro / 2, g = d.quadrada ? quinaRedonda(L, d.diametro, d.diametro, Math.min(0.008, r * 0.3)) : new T.CylinderGeometry(r, r, L, lados4(20)).rotateZ(Math.PI / 2); return pronta([malha(emMetros(g, d), pele(d, cor, L, d.diametro))], { rz: d.sobe || 0, rx: d.rx || 0 });
    },
    of_painel(d, cor, x) { const t = passa(x), g = [malha(emMetros(chapa(d.largura, d.altura, d.espessura, d.canto, Math.round(d.abertura || 0)), d), pele(d, cor, Math.round(d.mat || 0) === 5 ? 1 : d.largura, Math.round(d.mat || 0) === 5 ? 1 : d.altura))]; if (Math.round(d.mat || 0) === 5) { const m = rede(d.largura, d.altura, cor); g[0].material = m; } if (t) g.push(escrito(t, d.largura * 0.9, d.altura * 0.8, d.espessura / 2 + 0.004, x.cor2 || (claro(cor) ? "#1d1f26" : "#ffffff"))); return pronta(g, d); },
    of_letreiro(d, cor, x) { const c2 = x.cor2 || "#1b1428", g = [malha(chapa(d.largura, d.altura, d.espessura, d.canto, 0), fibra(c2)), malha(chapa(d.largura + 0.04, d.altura + 0.04, d.espessura * 0.5, (d.canto || 0) + 0.02, 0), luz(cor, 1.2))]; g[1].position.z = -d.espessura * 0.4; g.push(escrito(passa(x) || "SEU NOME", d.largura * 0.9, d.altura * 0.82, d.espessura / 2 + 0.004, cor, true)); return pronta(g, d); },
    of_piramide(d, cor, x) {
      const L = d.largura / 2, P = d.profundidade / 2, A = d.altura, q = Math.min(0.96, Math.max(0, d.cume || 0)), a = [[-L, 0, -P], [L, 0, -P], [L, 0, P], [-L, 0, P]], b = a.map(([u, , v]) => [u * q, A, v * q]), faces = [[], []], cor2 = x.cor2 || cor;
      for (let i = 0; i < 4; i++) { const j = (i + 1) % 4, t = [a[j], a[i], b[i], a[j], b[i], b[j]]; faces[i % 2].push(t); } const m = []; for (const [k, c] of [cor, cor2].entries()) { const pts = faces[k].flat(2); if (k === 0 && q > 0.01) pts.push(...[b[0], b[3], b[2], b[0], b[2], b[1]].flat()); if (k === 0) pts.push(...[a[0], a[1], a[2], a[0], a[2], a[3]].flat()); const g = new T.BufferGeometry(); g.setAttribute("position", new T.Float32BufferAttribute(pts, 3)); g.setAttribute("uv", new T.Float32BufferAttribute(new Float32Array((pts.length / 3) * 2), 2)); g.computeVertexNormals(); m.push(malha(emMetros(g, d), pele(d, c))); }
      for (const k of m) k.material.side = T.DoubleSide; return pronta(m, d);
    },
    of_cunha(d, cor) { const s = new T.Shape(), P = d.profundidade / 2, A = d.altura, r = Math.min(A, d.raso || 0); s.moveTo(-P, 0); s.lineTo(P, 0); if (r > 0.004) s.lineTo(P, r); s.lineTo(-P, A); s.lineTo(-P, 0); const g = new T.ExtrudeGeometry(s, { depth: d.largura, bevelEnabled: false }); g.translate(0, 0, -d.largura / 2); g.rotateY(-Math.PI / 2); return pronta([malha(emMetros(g, d), pele(d, cor, d.largura, d.profundidade))], d); },
    of_esfera(d, cor) { const g = new T.SphereGeometry(0.5, lados4(36), lados4(24)); g.scale(d.largura, d.altura, d.profundidade); return pronta([malha(g, pele(d, cor, Math.PI * d.largura, d.altura * 1.6))], d); },
    of_anel(d, cor) { const g = new T.TorusGeometry(Math.max(0.01, d.diametro / 2 - d.grosso / 2), d.grosso / 2, lados4(14), lados4(56), Math.min(360, Math.max(20, d.abre || 360)) * RAD); return pronta([malha(g, pele(d, cor, Math.PI * d.diametro, d.grosso * 3))], d); },
    of_meia(d, cor) { const s = new T.Shape(); s.absarc(0, 0, 1, 0, Math.PI); s.lineTo(1, 0); const q = new T.ExtrudeGeometry(s, { depth: 1, bevelEnabled: false, curveSegments: 28 }); q.translate(0, 0, -0.5); q.scale(d.largura / 2, d.altura, d.profundidade); q.computeVertexNormals(); return pronta([malha(emMetros(q, d), pele(d, cor, d.largura, d.altura))], d); },
    of_prisma(d, cor) { const n = Math.min(24, Math.max(3, Math.round(d.lados || 6))), g = new T.CylinderGeometry(d.diametro / 2, d.diametro / 2, d.altura, n).toNonIndexed(); g.computeVertexNormals(); g.rotateY(Math.PI / n); return pronta([malha(emMetros(g, d), pele(d, cor, Math.PI * d.diametro, d.altura))], d); },
    of_curva(d, cor) { const n = 24, R = d.raio, g = Math.min(360, Math.max(10, d.graus || 90)) * RAD, pts = Array.from({ length: n + 1 }, (_, i) => { const t = (g * i) / n; return [Math.sin(t) * R - (Math.sin(g) * R) / 2, 0, Math.cos(t) * R - (R * (1 + Math.cos(g))) / 2]; }); return pronta([fio(pts, d.diametro / 2, pele(d, cor), { seg: 48, lados: 14, fecha: g > 6.28 })], d); },
  };
}
