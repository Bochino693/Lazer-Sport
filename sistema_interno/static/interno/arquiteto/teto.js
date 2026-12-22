/* ======================================================================
   O TETO da sala no Arquiteto 3D: a laje, a luz e o céu.

     * "estrelas": teto escuro com pontos de fibra ótica que piscam de leve,
       lua e planetas girando, um ou outro balão e os trilhos de luz;
     * "nuvens": teto azul-claro com nuvens de espuma e balões de passeio que
       sobem e descem uns centímetros, pendurados no cabo;
     * "liso": só a laje e os perfis de LED.

   Nada fica a menos de 2,6 m do chão nem encosta num brinquedo alto: cada
   enfeite só entra onde sobra altura, e tudo tem cabo até a laje. A laje e
   as luzes olham para baixo (de cima não se vê); o que está pendurado fica
   num grupo que o palco só mostra com a câmera embaixo do teto
   (`userData.soDentro`). O que se mexe leva `userData.vida` (vida.js).
   ====================================================================== */
import { mistura, sorte, tintasDe, guardar, texturaDe, claridade } from "./murais.js";
import { dentroDoContorno } from "./motor.js";

const PI = Math.PI, VOLTA = PI * 2, ALTURA_LIVRE = 2.6, BALANCO = 0.05;
export const CEUS = { liso: "Liso", estrelas: "Céu de estrelas", nuvens: "Nuvens e balões" };

export function criarTeto(T, utilidades) {
  const cor = new T.Color(), V = (x, y, z) => new T.Vector3(x, y, z), tinta = new T.MeshBasicMaterial({ vertexColors: true, name: "ceu" });
  /** Põe a cor na malha já sombreada para quem olha de baixo (só pela altura: girando, a sombra não roda junto; `lado` põe a luz lateral no que não gira). `pinta(x, y, z, i)` devolve a cor do ponto. */
  function pintada(g, pinta, x = 0, y = 0, z = 0, brilho = 0, lado = 0) {
    g = g.index ? g.toNonIndexed() : g; for (const n of Object.keys(g.attributes)) if (!["position", "normal"].includes(n)) g.deleteAttribute(n); const p = g.attributes.position, n = g.attributes.normal, c = new Float32Array(p.count * 3);
    for (let i = 0; i < p.count; i += 3) { const m = (e) => (p[e](i) + p[e](i + 1) + p[e](i + 2)) / 3; cor.set(typeof pinta === "string" ? pinta : pinta(m("getX"), m("getY"), m("getZ"), i / 3)); for (let q = i; q < i + 3; q++) { const s = brilho || 0.8 - 0.2 * n.getY(q) - lado * (1.15 - 0.55 * n.getX(q) - 0.83 * n.getZ(q)); c[q * 3] = cor.r * s; c[q * 3 + 1] = cor.g * s; c[q * 3 + 2] = cor.b * s; } }
    g.setAttribute("color", new T.BufferAttribute(c, 3)); g.translate(x, y, z); return g;
  }
  const junta = (l) => { const g = l.length > 1 ? utilidades.mergeGeometries(l) : l[0]; if (l.length > 1) l.forEach((q) => q.dispose()); const m = new T.Mesh(g, tinta); m.name = "ceu"; m.userData.semToque = true; return m; };
  const vivo = (vida, filhos, x = 0, y = 0, z = 0) => { const g = new T.Group(); g.add(...filhos); g.position.set(x, y, z); g.userData.vida = vida; return g; };
  const bola = (r, k, x = 0, y = 0, z = 0, seg = 18, brilho = 0, lado = 0) => pintada(new T.SphereGeometry(r, seg, Math.round(seg * 0.7)), k, x, y, z, brilho, lado), fio = (y0, y1) => pintada(new T.CylinderGeometry(0.005, 0.005, Math.max(0.01, y1 - y0), 5), "#c8ccd8", 0, (y0 + y1) / 2, 0);

  /* ------------------------------------------------ os enfeites, com o meio na origem; devolvem geometrias */
  /** Uma nuvem de espuma de meia largura `t`. */
  const nuvem = (t, k, r) => { const gira = r() * PI, c = Math.cos(gira), s = Math.sin(gira); return [[-0.68, -0.05, 0, 0.32], [-0.34, 0.08, 0.1, 0.42], [0.06, 0.14, -0.04, 0.5], [0.44, 0.03, 0.08, 0.38], [0.76, -0.07, -0.02, 0.27], [0.12, -0.06, 0.28, 0.32], [-0.2, -0.08, -0.26, 0.3]].map(([a, b, d, q]) => bola(q * t, k, (a * c - d * s) * t, b * t, (a * s + d * c) * t, 22, 0, 0.2)); };
  /** Faixas onduladas e uma mancha: girando, dá para ver que gira. */
  const planeta = (R, a, b, anel) => { const g = [bola(R, (x, y, z) => { const v = Math.atan2(x, z), h = y / R; return (h + 0.25) ** 2 * 5 + (Math.abs(v - 0.8) / 0.5) ** 2 < 0.28 ? mistura(a, "#ffffff", 0.75) : Math.floor((h + 1 + 0.07 * Math.sin(v * 3)) * 3.2) % 2 ? a : b; }, 0, 0, 0, 36)]; if (anel) for (const [r0, e, k] of [[1.62, 0.09, mistura(a, "#ffffff", 0.45)], [1.36, 0.045, b]]) { const t = new T.TorusGeometry(R * r0, R * e, 8, 44); t.scale(1, 1, 0.28); t.rotateX(PI / 2); g.push(pintada(t, k)); } return g; };
  const lua = (R) => { const cr = [[0.2, -0.5, 0.8, 0.26], [-0.55, -0.3, 0.7, 0.2], [0.6, 0.1, 0.72, 0.17], [-0.1, 0.35, 0.92, 0.22], [-0.6, -0.72, 0.1, 0.24], [0.1, -0.95, -0.1, 0.2], [0.75, -0.45, -0.3, 0.22], [-0.3, -0.4, -0.85, 0.28], [0.35, 0, -0.9, 0.18], [-0.9, 0.1, -0.2, 0.2]].map(([a, b, c, q]) => [V(a, b, c).normalize(), q]), n = V(0, 0, 0); return [pintada(new T.SphereGeometry(R, 48, 32), (a, b, c) => { n.set(a, b, c).normalize(); return cr.some(([v, q]) => v.angleTo(n) < q) ? "#e9cf97" : "#fff3d2"; }, 0, 0, 0, 1.2)]; };
  /** Um balão de passeio de raio `R` em gomos, com o cesto (que termina 1,8 R abaixo do meio). */
  const balao = (R, cs) => { const perfil = []; for (let i = 0; i <= 14; i++) { const a = -PI / 2 + 0.36 + (i / 14) * (PI - 0.36); perfil.push(new T.Vector2(Math.max(0.001, Math.cos(a) * R * (a < 0 ? 0.86 + 0.14 * Math.cos(a) : 1)), Math.sin(a) * R * (a < 0 ? 1.18 : 1))); } const n = 16, k = 0.2 * R, s = [pintada(new T.LatheGeometry(perfil, n), (a, b, c) => cs[Math.floor(((Math.atan2(a, c) + PI) / VOLTA) * n + 0.01) % n % cs.length]), pintada(new T.CylinderGeometry(k * 1.15, k * 0.9, R * 0.3, 12), "#b77b42", 0, -R * 1.62, 0), pintada(new T.TorusGeometry(k * 1.15, k * 0.16, 6, 14).rotateX(PI / 2), "#8a5628", 0, -R * 1.48, 0)]; for (let i = 0; i < 4; i++) { const a = (i / 4) * VOLTA + 0.4; s.push(pintada(new T.CylinderGeometry(0.006, 0.006, R * 0.46, 4), "#8a5628", Math.cos(a) * R * 0.26, -R * 1.27, Math.sin(a) * R * 0.26)); } return s; };
  const estrela = (R, k) => { const s = new T.Shape(); for (let i = 0; i < 10; i++) { const a = (i * PI) / 5, q = i % 2 ? R * 0.48 : R; s[i ? "lineTo" : "moveTo"](Math.sin(a) * q, Math.cos(a) * q); } const g = new T.ExtrudeGeometry(s, { depth: R * 0.2, bevelEnabled: true, bevelSize: R * 0.09, bevelThickness: R * 0.09, bevelSegments: 2 }); g.translate(0, 0, -R * 0.1); return [pintada(g, k, 0, 0, 0, 1.05)]; };

  /** A nebulosa (ou o degradê do dia) pintada na laje. */
  const lajePintada = (ceu, base, tema) => guardar(["teto", ceu, base, tema].join("|"), () => {
    const t = tintasDe(tema), r = sorte(23), c = document.createElement("canvas"); c.width = c.height = 512; const g = c.getContext("2d"), mancha = (x, y, R, k, o) => { const q = g.createRadialGradient(x, y, 0, x, y, R), n = parseInt(k.slice(1), 16), v = `${n >> 16},${(n >> 8) & 255},${n & 255}`; q.addColorStop(0, `rgba(${v},${o})`); q.addColorStop(1, `rgba(${v},0)`); g.fillStyle = q; g.fillRect(0, 0, 512, 512); }; g.fillStyle = base; g.fillRect(0, 0, 512, 512);
    if (ceu === "estrelas") { for (let i = 0; i < 9; i++) mancha(r() * 512, r() * 512, 90 + r() * 130, mistura(t.v[i % t.v.length], "#3a3fb0", 0.55), 0.17); for (let i = 0; i < 900; i++) { g.fillStyle = `rgba(255,255,255,${0.15 + r() * 0.5})`; g.fillRect(r() * 512, r() * 512, 1, 1); } } else for (let i = 0; i < 14; i++) mancha(r() * 512, r() * 512, 50 + r() * 90, "#ffffff", 0.5);
    return texturaDe(T, c);
  });

  /** As malhas do teto. `sala`: a de prepararSala; `forma`: o contorno dela; `objetos`: os do projeto, com a altura. */
  function desenharTeto({ sala: s, forma, ceu, teto, tema, objetos, escuro }) {
    const saida = [], pe = s.pe, W = s.x1 - s.x0, D = s.z1 - s.z0, noite = ceu === "estrelas", r = sorte(41), t = tintasDe(tema), ceuG = new T.Group(), dentro = (x, z, f = 0) => [[0, 0], [f, 0], [-f, 0], [0, f], [0, -f]].every(([a, b]) => dentroDoContorno(x + a, z + b, s.contorno)), M = new T.Matrix4();
    ceuG.name = "ceu"; ceuG.userData.soDentro = pe; ceuG.userData.pendurado = true; ceuG.visible = false;
    // a laje: só o lado de baixo, com luz própria (o sol do estúdio vem de cima e não a alcança)
    const ft = new T.ShapeGeometry(forma), pos = ft.attributes.position, uv = ft.attributes.uv; ft.rotateX(-PI / 2); for (let i = 0; i < pos.count; i++) uv.setXY(i, (pos.getX(i) - s.x0) / Math.max(W, D), (pos.getZ(i) - s.z0) / Math.max(W, D)); if (ft.attributes.normal.getY(0) > 0) { const q = ft.index.array; for (let i = 0; i < q.length; i += 3) { const a = q[i]; q[i] = q[i + 1]; q[i + 1] = a; } ft.computeVertexNormals(); }
    const laje = new T.Mesh(ft, new T.MeshBasicMaterial(ceu !== "liso" ? { map: lajePintada(ceu, teto, tema), color: noite ? "#ffffff" : "#e9edf2" } : { color: mistura(teto, claridade(teto) > 0.4 ? "#8d8b90" : "#000000", claridade(teto) > 0.4 ? 0.24 : 0.1) })); laje.position.y = pe; laje.name = "teto"; saida.push(laje);

    // as luzes: trilhos com spots no teto escuro, perfis de LED no claro
    const nx = Math.max(1, Math.round(W / 3)), nz = Math.max(1, Math.round(D / 3)), pontos = [], preso = []; for (let k = 0; k < nz; k++) for (let i = 0; i < nx; i++) { const x = s.x0 + ((i + 0.5) * W) / nx, z = s.z0 + ((k + 0.5) * D) / nz; if (dentro(x, z, 0.4)) pontos.push([x, z]); }
    const varias = (geo, mat, lista) => { const m = new T.InstancedMesh(geo, mat, lista.length); lista.forEach((q, i) => m.setMatrixAt(i, q)); m.name = "luminarias"; m.userData.semToque = true; return m; };
    if (claridade(teto) < 0.4) {
      const l = []; for (const [x, z] of pontos) { preso.push(pintada(new T.BoxGeometry(Math.min(2.2, W / nx) * 0.96, 0.045, 0.05), "#24262e", x, pe - 0.035, z)); for (const d of [-0.55, 0.55]) { l.push(M.makeTranslation(x + d, pe - 0.235, z).clone()); preso.push(pintada(new T.CylinderGeometry(0.05, 0.075, 0.17, 14), "#24262e", x + d, pe - 0.145, z)); } } if (l.length) saida.push(varias(new T.CircleGeometry(0.06, 18).rotateX(PI / 2), new T.MeshBasicMaterial({ color: new T.Color("#fff4dc").multiplyScalar(3.2) }), l));
    } else if (pontos.length) { const deitado = W >= D, a = Math.min(1.9, ((deitado ? W : D) / (deitado ? nx : nz)) * 0.62); saida.push(varias(new T.PlaneGeometry(deitado ? a : 0.09, deitado ? 0.09 : a).rotateX(PI / 2), new T.MeshBasicMaterial({ color: new T.Color("#fffaf0").multiplyScalar(2.2) }), pontos.map(([x, z]) => M.makeTranslation(x, pe - 0.012, z).clone()))); }
    // os pontos de fibra ótica em três ramais, que piscam cada um no seu tempo (a maioria fininha, uns fortes)
    if (noite) for (const g of [0, 1, 2]) {
      const n = Math.min(900, Math.round(s.area * 2.4)), l = [], cs = [], q = new T.Quaternion(); for (let i = 0; i < n; i++) { const x = s.x0 + r() * W, z = s.z0 + r() * D, f = r(); if (!dentro(x, z)) continue; const e = f > 0.96 ? 2.4 : f > 0.8 ? 1.4 : 0.7; l.push(new T.Matrix4().compose(V(x, pe - 0.008, z), q, V(e, 1, e))); cs.push(new T.Color(f > 0.9 ? mistura("#ffffff", t.v[i % t.v.length], 0.35) : "#ffffff").multiplyScalar(f > 0.96 ? 2.6 : 0.9 + r() * 0.8)); }
      if (l.length) { const m = varias(new T.CircleGeometry(0.0085, 6).rotateX(PI / 2), new T.MeshBasicMaterial({ color: "#ffffff" }), l); cs.forEach((c, i) => m.setColorAt(i, c)); ceuG.add(vivo({ t: "pisca", seg: 5 + g * 1.7, fase: g / 3, min: g ? 0.35 : 0.6 }, [m])); }
    }

    // o que fica pendurado, só onde sobra altura (já contando o sobe e desce)
    if (preso.length) ceuG.add(junta(preso));
    if (ceu !== "liso" && pe - ALTURA_LIVRE > 0.3) {
      const altos = objetos.filter((o) => o.tipo !== "peca" || (o.h || 0) > 1).map((o) => ({ o, topo: (o.y || 0) + (o.h || 2.2), c: Math.cos(((o.r || 0) * PI) / 180), n: Math.sin(((o.r || 0) * PI) / 180) })), livre = (x, z, R) => { let m = ALTURA_LIVRE; for (const { o, topo, c, n } of altos) { const dx = x - o.x, dz = z - o.z, lx = Math.abs(dx * c - dz * n), lz = Math.abs(dx * n + dz * c); if (lx < o.w / 2 + R && lz < o.d / 2 + R) m = Math.max(m, topo + 0.15); } return pe - m - BALANCO; };
      const quer = Math.min(30, Math.max(4, Math.round(s.area / 6.5))), postos = [], porta = s.portas[0]; let feitos = 0, temLua = false; for (let i = 0; i < quer * 26 && postos.length < quer; i++) {
        const x = s.x0 + 0.75 + r() * (W - 1.5), z = s.z0 + 0.75 + r() * (D - 1.5), a = Math.min(1.5, livre(x, z, 0.75)); if (noite && !temLua && i < quer * 8 && (a < 0.9 || porta && Math.hypot(porta.meio[0] - x, porta.meio[1] - z) < Math.hypot(W, D) * 0.45)) continue; if (a < 0.26 || !dentro(x, z, 0.75) || postos.some((q) => Math.hypot(q[0] - x, q[1] - z) < 0.8 + q[2]) || pontos.some((q) => Math.abs(q[1] - z) < 0.55 && Math.abs(q[0] - x) < 1.3)) continue;
        // R: o tamanho; y: a altura do meio, com o cabo dali até a laje (o cabo passa dela o tanto que a peça sobe)
        const k = feitos++, sobe = { t: "sobe", m: BALANCO * 0.8, seg: 7 + (k % 4) * 1.3, fase: (k * 0.37) % 1 }, gira = (rpm) => ({ t: "gira", eixo: "y", rpm: k % 2 ? rpm : -rpm }), v = (n) => t.v[n % t.v.length]; let R, y;
        const poe = (alto, vida, partes, dentroDele = null) => { const g = vivo(vida, [junta([...partes, fio(alto, pe - y + (vida.t === "sobe" ? BALANCO : 0))]), ...(dentroDele || [])], x, y, z); ceuG.add(g); };
        const umaNuvem = (k2) => { y = pe - Math.min(a - R * 0.38, 0.14 + R * 0.45 + r() * 0.2); poe(R * 0.3, sobe, nuvem(R, k2, r)); }, umBalao = (cs) => { y = pe - Math.min(a - R * 1.8, R + 0.1 + r() * 0.15); poe(R * 0.98, sobe, [bola(R * 0.06, "#8a5628", 0, R, 0, 8)], [vivo(gira(0.7), [junta(balao(R, cs))])]); };
        if (noite) {
          if (!temLua && a > 0.6) { temLua = true; R = Math.min(0.42, a * 0.36); y = pe - Math.min(a - R, R + 0.3); poe(R * 0.98, gira(0.5), lua(R)); } else if (k % 5 === 1) { R = Math.min(0.62, a * 0.8); umaNuvem(escuro ? "#dfe3f6" : "#ffffff"); } else if (k % 5 === 3 && a > 0.85) { R = Math.min(0.36, a * 0.29); umBalao([v(k), t.claro, v(k + 2), t.claro]); } else if (k % 5 === 4) { R = Math.min(0.17, a * 0.3); y = pe - Math.min(a - R, 0.3 + r() * 0.4); poe(R * 0.95, gira(1.4), estrela(R, "#ffe08a")); } else { R = Math.min(0.2 + r() * 0.13, a * 0.36); y = pe - Math.min(a - R, R + 0.18 + r() * 0.4); poe(R * 0.98, gira(1), planeta(R, v(k), mistura(v(k), "#ffffff", 0.35), k % 2 === 0)); }
        } else if (k % 3 === 1 && a > 0.75) { R = Math.min(0.42, a * 0.3); umBalao([v(k), t.claro, v(k + 1), v(k + 3)]); } else { R = Math.min(0.55 + r() * 0.35, a * 0.85); umaNuvem("#ffffff"); }
        postos.push([x, z, R]);
      }
    }
    if (ceuG.children.length) saida.push(ceuG); return saida;
  }
  return { desenharTeto };
}
