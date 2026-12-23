// As máquinas desenhadas em maquinas-novas.js, em Node e sem tela. uso: node maquinas_novas.mjs <parte>
//   abre      cada uma abre pelo nome e pelo número do cadastro, na medida, de pé no chão, com todas as faces no disco
//   lados     de frente aparecem a arte e a tela; por trás há chapa (ou, na mesa de ar, a mesma arte do outro lado)
//   vida      alguma coisa se mexe, e o peso fica na faixa das vizinhas
//   mesa      a mesa de ar fica na altura do cadastro, com os arcos por cima, até no projeto salvo com a altura da mesa
//   estimada  a medida que não está no cadastro sai escrita como estimada, na frase, na marca e na lista
import { existsSync } from "node:fs";
const D = new URL("../static/interno/arquiteto/", import.meta.url), traz = (f) => import(new URL(f, D)), TRES = new URL("../../core/static/vendor/three/three.module.min.js", import.meta.url);
let mal = 0, feitas = 0; const ok = (c, t) => { feitas++; if (c) return; mal++; if (mal <= 20) console.log("FALHOU", t); }, perto = (a, b, f = 0.004) => Math.abs(a - b) <= f;
const nada = () => new Proxy(function () {}, { get: (a, k) => (k === Symbol.toPrimitive ? () => 0 : k === "width" || k === "height" ? 2 : nada()), apply: () => nada(), set: () => true }); globalThis.document = { createElement: () => ({ getContext: () => nada(), width: 2, height: 2, style: {} }), createElementNS: () => ({ addEventListener() {}, removeEventListener() {}, style: {} }) };
const T = await import(TRES), [{ desenhosBase }, { maquina3d, maquinaDo, MAQUINAS }, U, M] = await Promise.all([traz("../montar3d-pecas.js"), traz("maquinas3d.js"), import(new URL("BufferGeometryUtils.js", TRES)), traz("motor.js")]), h = desenhosBase(T, U).ferramentas;

// o nome como está no cadastro, a medida [altura, largura, fundo] e a face que o jogador olha
const NOVAS = [
  { id: 85, nome: "Simulador de Tiro Transformers", medidas: [2.05, 1.1, 1.15], olha: "tela" },
  { id: 83, nome: "Batman Hammer", medidas: [1.47, 0.57, 0.6], olha: "tela" },
  { id: 80, nome: "AIR GAME PRANCHA  ACRILICO", medidas: [1.9, 1.2, 2.2], olha: "tampo", mesa: true },
];
const monta = (n, op) => { const g = maquina3d(T, h, n, op); g.updateMatrixWorld(true); return g; }, caixa = (g) => new T.Box3().setFromObject(g, true), malhas = (g) => { const l = []; g.traverse((m) => m.isMesh && l.push(m)); return l; };
// o acrílico transparente na frente da tela não conta como coisa no caminho
const face = (m) => (m.name || "").split("|")[0].split("/").pop(), raio = (g, de, para) => new T.Raycaster(new T.Vector3(...de), new T.Vector3(...para).normalize()).intersectObject(g, true).find((b) => !(b.object.material.opacity < 0.5));
/** Uma grade de raios contra a frente (s = 1) ou contra as costas (s = -1): o que cada um acerta primeiro. */
const varre = (g, n, s) => { const [a, w, d] = n.medidas, l = []; for (let i = 0; i < 15; i++) for (let k = 0; k < 24; k++) { const b = raio(g, [w * (-0.47 + (0.94 * i) / 14), a * (0.03 + (0.94 * k) / 23), s * (d + 2)], [0, 0, -s]); if (b) l.push(b.object.material); } return l; };

const PARTES = {
  async abre() {
    for (const n of NOVAS) {
      const c = maquinaDo(n); ok(c && Number(c.id) === n.id, `${n.nome}: não achou o desenho`); ok(c === maquinaDo({ ...n, id: 9999 }), `${n.nome}: pelo nome é outra`); const g = monta(n), b = caixa(g), t = b.getSize(new T.Vector3()), [a, w, d] = n.medidas;
      ok(perto(t.x, w) && perto(t.y, a) && perto(t.z, d), `${n.nome}: saiu ${t.y.toFixed(3)} × ${t.x.toFixed(3)} × ${t.z.toFixed(3)}`); ok(perto(b.min.y, 0), `${n.nome}: não está no chão`); ok(perto(b.min.x, -b.max.x) && perto(b.min.z, -b.max.z), `${n.nome}: fora do centro`);
      // o ajuste final é um acerto de dedo: o desenho já nasce na proporção
      ok(g.userData.ajuste.every((v) => v > 0.96 && v < 1.04), `${n.nome}: o desenho foi esticado ${g.userData.ajuste.map((v) => v.toFixed(2))}`);
      const usadas = new Set(malhas(g).flatMap((m) => [m.material].flat()).map((m) => (m.name || "").split("|")[0]).filter((x) => x.startsWith(c.slug + "/"))); ok(usadas.size >= 5, `${n.nome}: só ${usadas.size} faces`); for (const u of usadas) ok(existsSync(new URL(`maquinas/${u}.webp`, D)), `${n.nome}: falta a imagem ${u}`);
      // e numa medida diferente (o cadastro muda), continua cabendo
      const o = caixa(monta({ ...n, medidas: n.medidas.map((v) => v * 1.12) })).getSize(new T.Vector3()); ok(perto(o.y, a * 1.12) && perto(o.x, w * 1.12) && perto(o.z, d * 1.12), `${n.nome}: não acompanhou a medida nova`);
    }
  },
  async lados() {
    const claro = (m) => m.color.getHSL({}, T.SRGBColorSpace).l;
    for (const n of NOVAS) {
      const g = monta(n), f = varre(g, n, 1), t = varre(g, n, -1), arte = (l) => l.filter((m) => m.map).length / l.length; ok(f.length > 60 && arte(f) > 0.3, `${n.nome}: de frente, só ${Math.round(arte(f) * 100)} % tem a arte da foto`);
      // a face do jogo aparece de quem joga: em pé na frente (ou no lado curto da mesa), olhando para baixo
      const de = n.mesa ? [0.12, 2.4, 1.9] : [0, 1.6, 2.4], alvo = malhas(g).filter((m) => face(m.material) === n.olha); ok(alvo.length, `${n.nome}: não tem ${n.olha}`); let v = 0, q = 0; for (const m of alvo) { const b = caixa(m), c = b.getCenter(new T.Vector3()), s = b.getSize(new T.Vector3()); for (const [i, k] of [[0, 0], [0.3, 0.3], [-0.3, 0.3], [0.3, -0.3], [-0.3, -0.3]]) { const p = new T.Vector3(c.x + s.x * i, c.y + (n.mesa ? 0 : s.y * k), c.z + (n.mesa ? s.z * k : 0)); q++; const r = raio(g, de, p.sub(new T.Vector3(...de)).toArray()); if (r && face(r.object.material) === n.olha) v++; } } ok(v / q > 0.55, `${n.nome}: o que se joga está tapado (${v} de ${q})`);
      // as costas: a mesa de ar se joga dos dois lados; as outras têm chapa com cor, com o respiro
      if (n.mesa) ok(arte(t) > 0.3, `${n.nome}: por trás sumiu a arte`); else ok(t.filter((m) => !m.map && claro(m) < 0.15).length / t.length < 0.45, `${n.nome}: as costas são um vulto preto`);
    }
  },
  async vida() {
    for (const n of NOVAS) { const g = monta(n); let vivos = 0, tri = 0; g.traverse((o) => { if (o.userData.vida) vivos++; if (o.isMesh) tri += (o.geometry.index ? o.geometry.index.count : o.geometry.attributes.position.count) / 3; }); ok(vivos >= 2, `${n.nome}: está parada`); ok(tri < 11000, `${n.nome}: ${Math.round(tri)} triângulos`); }
    const t = monta(NOVAS[0]), armas = []; t.traverse((o) => { if (o.userData.vida && o.userData.vida.t === "balanca") armas.push(o); }); ok(armas.length === 2, `o Transformers tem ${armas.length} armas que viram, deviam ser 2`);
  },
  async mesa() {
    const n = NOVAS[2], altura = (g) => { const b = raio(g, [0.2, 1.2, 0], [0, -1, 0]); return b && face(b.object.material) === "tampo" ? b.point.y : 0; };
    const g = monta(n), y = altura(g); ok(y > 0.86 && y <= 0.9, `o campo ficou a ${y.toFixed(2)} m do chão`); const borda = raio(g, [0.52, 1.1, 0.5], [0, -1, 0]); ok(borda && perto(borda.point.y, 0.9, 0.015), "a borda não está na altura do cadastro (0,90 m)");
    // o projeto salvo antes deste desenho guardou 0,90: a mesa continua em 0,90 e os arcos sobem dela
    const v = monta({ ...n, medidas: [0.9, 1.2, 2.2] }, { w: 1.2, d: 2.2, h: 0.9 }); ok(perto(caixa(v).max.y, 1.9), "com a altura da mesa, os arcos foram achatados"); ok(perto(altura(v), y), "a mesa mudou de altura");
    ok(!("mesa" in MAQUINAS.transformers), "a regra da mesa pegou outra máquina");
  },
  async estimada() {
    const real = { id: "83", nome: "Batman Hammer", medidas: [1.47, 0.57, 0.6], medidas_reais: true }, foto = { id: "85", nome: "Simulador de Tiro Transformers", medidas: [2.05, 1.1, 1.15], medidas_reais: false, estimada: "medida" }, arcos = { id: "80", nome: "Air Game", medidas: [1.9, 1.2, 2.2], medidas_reais: true, estimada: "altura", altura_mesa: 0.9 };
    ok(M.estimativa(real) === "" && M.estimativa(foto) === "medida" && M.estimativa(arcos) === "altura", "a marca trocou"); ok(M.estimativa({ medidas_reais: false }) === "medida", "máquina sem medida no cadastro passou por real"); ok(M.estimativa({ medidas_reais: false, modelo: "x.glb" }) === "" && M.estimativa(null) === "", "a marca apareceu onde não devia");
    ok(/estimada/.test(M.sobreAMedida(foto)) && /0,90 m/.test(M.sobreAMedida(arcos)) && /estimada/.test(M.sobreAMedida(arcos)) && !/estimada/.test(M.sobreAMedida(real)), "a frase não diz o que é estimado");
    const cat = { itens: [real, foto, arcos], areas: {} }, doc = { objetos: cat.itens.map((i) => ({ id: "o" + i.id, tipo: "item", ref: i.id, x: 0, y: 0, z: 0, r: 0, h: i.medidas[0], w: i.medidas[1], d: i.medidas[2] })) }, l = M.lista(doc, cat).map((x) => x.medida); ok(l.filter((x) => /estimada\)$/.test(x)).length === 2, "a lista do projeto não marca a estimada: " + l.join(" | "));
    // na linha da máquina, só tem `medidas` quem é estimado, e o Batman, que tem a dele no cadastro, não tem
    ok(MAQUINAS.transformers.medidas && MAQUINAS["air-game-prancha"].medidas && !MAQUINAS["batman-hammer"].medidas, "a medida estimada está na linha errada");
  },
};
if (!PARTES[process.argv[2]]) { console.log("partes:", Object.keys(PARTES).join(", ")); process.exit(2); }
await PARTES[process.argv[2]](); console.log(`${process.argv[2]}: ${feitas - mal} de ${feitas}`); process.exit(mal ? 1 : 0);
