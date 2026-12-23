/* ======================================================================
   AS MEDIDAS SEMPRE À VISTA: as cotas da sala, o nome com a medida de cada
   coisa e, no que está escolhido, a largura, o fundo, a altura e a
   distância até a parede ou o vizinho. O editor, a página do cliente e a
   da produção usam o mesmo desenho.
   ====================================================================== */
import { prepararSala, corpoDe, metros, nomeDe, APOIO, cantos, itemDe, estimativa } from "./motor.js";
import { botao } from "./ui.js";

const RAD = Math.PI / 180;
export const medidaDe = (o) => `${metros(o.w)} × ${metros(o.d)}` + (o.h ? ` · alt.\u00a0${metros(o.h)}\u00a0m` : "\u00a0m");
/** Um ponto do objeto (x para o lado, z para a frente) no mundo. */
export const noMundo = (o, x, z) => { const s = Math.sin((o.r || 0) * RAD), c = Math.cos((o.r || 0) * RAD); return [o.x + x * c + z * s, o.z - x * s + z * c]; };

export function criarMedidas(T, palco, { cor = "#ffb35c", corSala = "#cfd6e4" } = {}) {
  const grupo = new T.Group(), daSala = new T.Group(), doObjeto = new T.Group(); grupo.name = "medidas"; grupo.add(daSala, doObjeto); palco.ajudas.add(grupo);
  const mat = (c, op = 1) => new T.LineBasicMaterial({ color: c, transparent: true, opacity: op, depthTest: false }), linhaDaSala = mat(corSala, 0.75), linhaDoObjeto = mat(cor), guia = new T.LineDashedMaterial({ color: "#5ce1c5", dashSize: 0.12, gapSize: 0.07, depthTest: false, transparent: true });
  const V = (x, y, z) => new T.Vector3(x, y, z);
  const riscar = (g, pontos, m) => { const l = new T.LineSegments(new T.BufferGeometry().setFromPoints(pontos), m); l.renderOrder = 20; l.userData.semToque = true; if (m.isLineDashedMaterial) l.computeLineDistances(); g.add(l); return l; };
  const limpar = (g) => { for (const l of [...g.children]) { l.geometry.dispose(); g.remove(l); } };
  /** Uma cota de `a` a `b` (vetores), com o risco de cada ponta na direção `t`. */
  const cota = (a, b, t) => [a, b, a.clone().addScaledVector(t, 0.09), a.clone().addScaledVector(t, -0.09), b.clone().addScaledVector(t, 0.09), b.clone().addScaledVector(t, -0.09)];
  let nomesDaSala = [], nomesDosObjetos = [], nomesDoEscolhido = [], ligado = { sala: true, nomes: true, medidas: true }; const aoLigar = new Set();
  let deFrente = null; // no zoom de frente só ficam o nome e a medida de quem se olha
  const estreita = matchMedia("(max-width: 900px)"), daVez = (n) => !deFrente || n.id === deFrente, mandar = () => {
    const com = ligado.medidas; daSala.visible = com && ligado.sala && !deFrente; doObjeto.visible = com;
    const nome = (n) => (com || !n.medida ? { ...n, sub: [n.medida, n.sub].filter(Boolean).join(estreita.matches || (n.sub || "").length > 12 ? "\n" : " · ") } : n);
    palco.porNomes([...(daSala.visible ? nomesDaSala : []), ...(com ? nomesDoEscolhido.filter((n) => (!deFrente && ligado.sala) || !n.livre) : []), ...(ligado.nomes ? nomesDosObjetos.filter(daVez).filter((n) => com || !n.soMedida).map(nome) : [])]); for (const m of doObjeto.children) if (m.material === guia) m.visible = !deFrente && ligado.sala;
  };

  /** As cotas da sala: cada lado por fora, o pé-direito num canto. */
  function sala(doc) {
    limpar(daSala); nomesDaSala = []; const s = prepararSala(doc.espaco), folga = Math.min(0.7, 0.3 + Math.max(s.x1 - s.x0, s.z1 - s.z0) * 0.02), p = [];
    for (const l of s.lados) {
      if (l.L < 0.3) continue; const f = -folga, a = V(l.a[0] + l.n[0] * f, 0.02, l.a[1] + l.n[1] * f), b = V(l.b[0] + l.n[0] * f, 0.02, l.b[1] + l.n[1] * f), n = V(l.n[0], 0, l.n[1]);
      p.push(...cota(a, b, n), a.clone(), V(l.a[0], 0.02, l.a[1]), b.clone(), V(l.b[0], 0.02, l.b[1])); nomesDaSala.push({ texto: metros(l.L) + " m", p: a.clone().add(b).multiplyScalar(0.5), forte: true, classe: "aq-rotulo--cota" });
    }
    const c = s.contorno.reduce((m, q) => (q[0] - q[1] < m[0] - m[1] ? q : m)), x = c[0] - folga * 0.7, z = c[1] + folga * 0.7; // o canto da esquerda, na frente
    p.push(...cota(V(x, 0, z), V(x, s.pe, z), V(0.7, 0, -0.7))); nomesDaSala.push({ texto: `pé-direito ${metros(s.pe)} m`, p: V(x, s.pe * 0.62, z), forte: true, classe: "aq-rotulo--cota" });
    riscar(daSala, p, linhaDaSala); mandar();
  }
  /** O nome e a medida de cada coisa. `op.ilustrativo(o)`: o que leva o aviso de desenho ilustrativo. */
  function nomes(doc, catalogo, op = {}) {
    const vistos = new Set(), grandes = new Set([...doc.objetos].filter((o) => o.tipo !== "peca" && o.w * o.d >= 4).sort((a, b) => b.w * b.d - a.w * a.d).slice(0, 6).map((o) => o.id)); // o nome dos maiores não some: procura um lugar livre ao lado
    nomesDosObjetos = doc.objetos.filter((o) => (o.tipo !== "peca" || !o.grupo || (!vistos.has(o.grupo) && vistos.add(o.grupo))) && !(o.tipo === "apoio" && (APOIO[o.apoio] || {}).grupo === "decoracao")).map((o) => ({ id: o.id, texto: o.tipo === "peca" && o.grupo ? o.nomeGrupo || "Conjunto de peças" : nomeDe(o, catalogo), medida: o.tipo === "peca" && o.grupo ? "" : medidaDe(o), sub: op.ilustrativo && op.ilustrativo(o) ? "ilustrativo" + (o.tipo === "item" && estimativa(itemDe(o.ref, catalogo)) ? `, ${estimativa(itemDe(o.ref, catalogo))} estimada` : "") : "", p: V(o.x, (o.y || 0) + (o.h || 1) + 0.12, o.z), foge: grandes.has(o.id), classe: "aq-rotulo--" + o.tipo })); mandar();
  }
  /** (`o.tubo`: a altura só da estrutura, quando a fachada passa dela.) As medidas do que está escolhido e, com `vizinhos`, a distância livre para os quatro lados. */
  function escolhido(o, doc, { vizinhos = true } = {}) {
    limpar(doObjeto); nomesDoEscolhido = []; if (!o) { mandar(); return; }
    const y = (o.y || 0) + 0.04, W = o.w / 2, D = o.d / 2, f = 0.22, no = (x, z, a = y) => { const [mx, mz] = noMundo(o, x, z); return V(mx, a, mz); }, ex = no(1, 0).sub(no(0, 0)), ez = no(0, 1).sub(no(0, 0)), p = [];
    const por = (a, b, t, texto) => { p.push(...cota(a, b, t)); nomesDoEscolhido.push({ texto, p: a.clone().add(b).multiplyScalar(0.5), forte: true, classe: "aq-rotulo--escolhido" }); };
    por(no(-W, D + f), no(W, D + f), ez, metros(o.w)); por(no(W + f, -D), no(W + f, D), ex, metros(o.d)); if (o.h > 0.05) por(no(-W - f, D), no(-W - f, D, (o.y || 0) + o.h), ex, (o.tubo ? "com a fachada " : "alt. ") + metros(o.h)); if (o.tubo) por(no(W + f, D), no(W + f, D, (o.y || 0) + o.tubo), ex.clone().negate(), "estrutura " + metros(o.tubo));
    riscar(doObjeto, p, linhaDoObjeto);
    if (vizinhos) {
      const q = corpoDe(o), s = prepararSala(doc.espaco), outros = doc.objetos.filter((x) => x.id !== o.id && !(o.grupo && x.grupo === o.grupo) && !(x.tipo === "peca" && x.h < 0.1)).map((x) => cantos(corpoDe(x))).concat(s.obstaculos.map((b) => cantos(b.q))), g = [];
      const segs = s.lados.filter((l) => l.tipo !== "aberto").map((l) => [l.a, l.b]).concat(outros.flatMap((c) => c.map((a, i) => [a, c[(i + 1) % 4]])));
      for (const [lx, lz, meia] of [[1, 0, W], [-1, 0, W], [0, 1, D], [0, -1, D]]) {
        const a = noMundo(o, lx * meia, lz * meia), dir = [ex.x * lx + ez.x * lz, ex.z * lx + ez.z * lz]; let m = 1e9;
        for (const [c, d] of segs) { const vx = d[0] - c[0], vz = d[1] - c[1], det = dir[0] * vz - dir[1] * vx; if (Math.abs(det) < 1e-9) continue; const wx = c[0] - a[0], wz = c[1] - a[1], t = (wx * vz - wz * vx) / det, k = (wx * dir[1] - wz * dir[0]) / det; if (t > -0.02 && k >= -0.001 && k <= 1.001 && t < m) m = Math.max(0, t); }
        if (m > 0.02 && m < 1e8) { const de = V(a[0], 0.06, a[1]), ate = V(a[0] + dir[0] * m, 0.06, a[1] + dir[1] * m); g.push(de, ate); nomesDoEscolhido.push({ texto: metros(m), p: de.clone().add(ate).multiplyScalar(0.5), forte: true, livre: true, classe: "aq-rotulo--livre" }); }
      }
      void q; if (g.length) riscar(doObjeto, g, guia);
    }
    mandar();
  }
  return { grupo, sala, nomes, escolhido, mandar, get ligado() { return ligado; }, livres(l) { nomesDosObjetos = l; mandar(); }, ligar(x) { ligado = { ...ligado, ...x }; mandar(); palco.pedir(); for (const f of aoLigar) f(ligado); }, aoLigar, foco(id) { deFrente = id || null; mandar(); }, cores(sala2, obj) { linhaDaSala.color.set(sala2); linhaDoObjeto.color.set(obj); } };
}

/** O botão que esconde e mostra as medidas. Vem sempre ligado: cada tela que abre começa com elas à vista. */
export function botaoDasMedidas(medidas, { classe = "" } = {}) {
  const b = botao({ icone: "bi-rulers", texto: "Medidas", titulo: "Esconder as medidas", classe: "aq-botao--medidas " + classe, ligado: true, aoClicar: () => medidas.ligar({ medidas: !medidas.ligado.medidas }) });
  const acerta = () => { const v = medidas.ligado.medidas; b.setAttribute("aria-pressed", String(v)); b.title = v ? "Esconder as medidas" : "Mostrar as medidas"; b.setAttribute("aria-label", "Medidas"); }; medidas.aoLigar.add(acerta); acerta(); return b;
}
