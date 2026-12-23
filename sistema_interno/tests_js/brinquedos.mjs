// O Balde Giratório e a Xícara (brinquedos-novos.js), em Node e sem tela. uso: node brinquedos.mjs
//   a medida pedida é a que sai, sem esticar o desenho; o pé fica no chão; o que gira gira em volta do meio, e a base não;
//   a porta existe em cada um; os adesivos do balde são dois e cada imagem que o desenho pede está na pasta; leve para o celular.
import fs from "node:fs";
const D = new URL("../static/interno/arquiteto/", import.meta.url), traz = (f) => import(new URL(f, D)), TRES = new URL("../../core/static/vendor/three/three.module.min.js", import.meta.url);
let mal = 0, feitas = 0; const ok = (c, t) => { feitas++; if (!c) { mal++; console.log("FALHOU", t); } };
const T = await import(TRES), nada = () => new Proxy(function () {}, { get: (a, k) => (k === Symbol.toPrimitive ? () => 0 : k === "width" || k === "height" ? 2 : nada()), apply: () => nada(), set: () => true }), pedidas = new Set();
globalThis.document = { createElement: () => ({ getContext: () => nada(), width: 2, height: 2, style: {} }), createElementNS: () => { const i = { addEventListener() {}, removeEventListener() {}, style: {} }; Object.defineProperty(i, "src", { set: (v) => pedidas.add(String(v)), get: () => "" }); return i; } };
const [{ desenhosBase }, A, U] = await Promise.all([traz("../montar3d-pecas.js"), traz("maquinas3d.js"), import(new URL("BufferGeometryUtils.js", TRES))]), h = desenhosBase(T, U).ferramentas;
for (const [id, nome, medidas, adesivos] of [["77", "Balde Giratório", [1.1, 1.5, 1.5], ["candy", "arco-iris"]], ["82", "Xícara", [1.05, 1.6, 1.6], [""]]]) {
  const m = A.MAQUINAS[Object.keys(A.MAQUINAS).find((k) => A.MAQUINAS[k].id === id)]; ok(m && m.nome === nome, `${nome}: fora da tabela de máquinas`); ok(A.temMaquina3d({ id, nome }), `${nome}: o Montar espaço não acha o desenho`); ok(JSON.stringify(A.adesivosDe({ id, nome }).map((q) => q.slug)) === JSON.stringify(adesivos), `${nome}: os adesivos`);
  for (const adesivo of adesivos) {
    const g = A.maquina3d(T, h, { id, nome, medidas }, { adesivo }); g.updateMatrixWorld(true); const c = new T.Box3().setFromObject(g), t = c.getSize(new T.Vector3()), quem = `${nome} ${adesivo}`;
    for (const [k, v] of [["y", medidas[0]], ["x", medidas[1]], ["z", medidas[2]]]) ok(Math.abs(t[k] - v) < 0.02, `${quem}: ${k} = ${t[k].toFixed(3)}, e a medida é ${v}`); ok(Math.abs(c.min.y) < 0.01, `${quem}: o pé não está no chão (${c.min.y.toFixed(3)})`);
    const aj = g.userData.ajuste; if (aj) for (const v of [].concat(aj.toArray ? aj.toArray() : Object.values(aj))) ok(Math.abs(v - 1) < 0.03, `${quem}: o desenho foi esticado (${v})`);
    let tri = 0, girando = 0; g.traverse((q) => { if (q.isMesh) tri += (q.geometry.index ? q.geometry.index.count : q.geometry.attributes.position.count) / 3 * (q.isInstancedMesh ? q.count : 1); if (q.userData.vida && q.userData.vida.t === "gira" && q.userData.vida.eixo === "y") { girando++; const p = q.getWorldPosition(new T.Vector3()); ok(Math.hypot(p.x, p.z) < 0.02, `${quem}: gira fora do meio`); } });
    ok(tri > 3000 && tri < 24000, `${quem}: ${Math.round(tri)} triângulos`); ok(girando === 1, `${quem}: ${girando} partes girando (é uma só)`);
    // a porta: na altura do assento, um raio da frente entra e só acha o outro lado da casca; os dos lados batem nela
    const bate = (x, y) => { const r = new T.Raycaster(new T.Vector3(x, y, 3), new T.Vector3(0, 0, -1)).intersectObject(g, true)[0]; return r ? 3 - r.distance : -9; }, y = medidas[0] * 0.82; ok(Math.max(bate(0.5, y), bate(-0.5, y)) > 0.25, `${quem}: sem a casca do lado da porta`); ok(bate(0, y) < 0.45, `${quem}: a porta da frente está fechada (${bate(0, y).toFixed(2)})`);
  }
}
// cada imagem que os desenhos pedem está na pasta das máquinas, leve, e nenhuma sobra
const pasta = new URL("maquinas/", D), usadas = new Set([...pedidas].filter((u) => u.includes("/maquinas/")).map((u) => u.split("/maquinas/")[1].split("?")[0])); ok(usadas.size === 10, `${usadas.size} imagens pedidas, deviam ser 10`);
for (const n of usadas) { const f = new URL(n, pasta); ok(fs.existsSync(f) && fs.statSync(f).size < 80 * 1024, `falta (ou pesa demais) ${n}`); }
for (const s of ["balde-giratorio/candy", "balde-giratorio/arco-iris", "xicara"]) for (const n of fs.readdirSync(new URL(`${s}/`, pasta))) ok(usadas.has(`${s}/${n}`), `${s}/${n}: ninguém usa`);
console.log(`brinquedos: ${feitas} conferências, ${mal} falhas`); process.exit(mal ? 1 : 0);
