/* ======================================================================
   A MONTAGEM EM 3D: uma estrutura do projeto desmontada em tubos e peças,
   e cada processo da fábrica e da obra mostrado sozinho, com animação.

   criarMontagem({ palco, cena, medidas, estrutura }) ->
     { etapa(i, { animar }), tocar(aoTrocar), parar(), inteira(), explodir(sim), soltar(), etapas, tocando }

   Em cor, o que entra no processo; em cinza, o que já está no lugar (a
   mesma regra das pranchas). As marcas (C1, T2, P3...) e as medidas ficam
   em cima das peças. No mundo de bolinhas o que gira só gira depois do
   passo dos motores, e o mar enche por último, bolinha por bolinha.
   ====================================================================== */
import { mm } from "./execucao.js";
import { metros } from "./motor.js";
import { plantar } from "./vida.js";

const br = (v, n = 1) => Number(v).toFixed(n).replace(".", ",");
const suave = (t) => 1 - Math.pow(1 - t, 3);
const NOME_DA_CAMADA = ["No chão", "Estrutura", "Pisos", "Os brinquedos", "Ligações, guarda-corpos e redes", "Luz e acabamento"];
/** De onde cada coisa chega, e em que altura fica quando o conjunto se abre em camadas. */
const VEM = { redes: "lado", acabamento: "lado", ligacao: "lado", guarda: "lado", cerco: "lado", borda: "fora", descidas: "frente", soltos: "frente", encher: "chuva" };
const CAMADA = { borda: 0, chao: 0, encher: 0, soltos: 0, barras: 1, pisos: 2, casca: 3, descidas: 3, brincadeiras: 3, ligacao: 4, guarda: 4, cerco: 0, redes: 4, eletrica: 5, acabamento: 5 };

export function criarMontagem({ palco, cena, medidas, estrutura }) {
  const T = palco.T, m = estrutura.modelo, raiz = new T.Group(), guia = new T.Group(), pedacos = new Map(), cinzas = new Map(), fantasmas = new Map(), cor = new Map(); palco.mundo.add(raiz); raiz.add(guia);
  const cx = (m.caixa.x0 + m.caixa.x1) / 2, cz = (m.caixa.z0 + m.caixa.z1) / 2, larg = m.caixa.x1 - m.caixa.x0, fundo = m.caixa.z1 - m.caixa.z0; raiz.position.set(-cx, 0, -cz);
  const sala = { x0: -larg / 2 - 1, x1: larg / 2 + 1, z0: -fundo / 2 - 1, z1: fundo / 2 + 1, pe: m.caixa.h, contorno: [[-larg / 2, -fundo / 2], [larg / 2, -fundo / 2], [larg / 2, fundo / 2], [-larg / 2, fundo / 2]] };

  /* ------------------------------------------------ cada tubo e cada peça num grupo */
  const ret = m.criterios.ret, cilindro = ret ? new T.BoxGeometry(1, 1, 1) : new T.CylinderGeometry(0.5, 0.5, 1, 18), cima = new T.Vector3(0, 1, 0), base3 = new T.Matrix4(), deitado = new T.Vector3();
  const guardar = (id, g, dados) => { g.userData.casa = g.position.clone(); g.traverse((q) => { if (q.isMesh) q.userData.cor = q.material; }); pedacos.set(id, { g, ...dados }); raiz.add(g); };
  for (const b of m.barras) {
    const a = new T.Vector3(...b.a), z = new T.Vector3(...b.b), d = z.clone().sub(a), L = d.length(); if (!cor.has(b.cor)) cor.set(b.cor, cena.ferramentas.material(b.cor || "#20242c", { roughness: 0.55 }));
    const q = new T.Mesh(cilindro, cor.get(b.cor)); d.normalize(); q.scale.set(b.dia, L, b.dia); q.quaternion.setFromUnitVectors(cima, d);
    // a travessa trabalha com o lado de 80 mm em pé
    if (ret) { q.scale.set(ret[0] / 1000, L, ret[1] / 1000); if (Math.abs(d.y) < 0.9) { deitado.crossVectors(cima, d).normalize(); q.quaternion.setFromRotationMatrix(base3.makeBasis(deitado, d, new T.Vector3().crossVectors(deitado, d))); } }
    q.castShadow = q.receiveShadow = true; const g = new T.Group(); g.position.copy(a).add(z).multiplyScalar(0.5); g.add(q);
    guardar(b.id, g, { marca: b.marca, texto: `${br(b.corte * 100)} cm`, vem: b.papel === "travessa" ? "lado" : "alto", camada: 1, y: g.position.y });
  }
  for (const p of m.pecas) { const g = new T.Group(), d = new T.Group(); d.add(cena.desenharPeca(p)); d.updateMatrixWorld(true); const c = new T.Box3().setFromObject(d).getCenter(new T.Vector3()); const j = cena.juntar(d); j.position.sub(c); g.position.copy(c); g.add(j); plantar(T, g); const nadando = []; if (p.processo === "encher") g.traverse((q) => { if (q.isInstancedMesh) { q.frustumCulled = false; nadando.push({ q, casa: q.instanceMatrix.array.slice() }); } }); guardar(p.id, g, { marca: p.marca, texto: p.medida ? p.medida + " cm" : p.nome, nome: p.nome, vem: VEM[p.processo] || "alto", camada: CAMADA[p.processo] ?? 3, nadando, y: c.y }); }

  /* ------------------------------------------------ o que se mexe: parado até o passo dos motores */
  const vivia = palco.vida(), mexer = (sim) => palco.vida(vivia && sim), passoDoMotor = m.etapas.findIndex((e) => e.fase === "montagem" && e.realca);
  /** As bolinhas caindo no mar: `t` de 0 (nenhuma) a 1 (o mar cheio). */
  function chover(p, t) {
    for (const { q, casa } of p.nadando) { const a = q.instanceMatrix.array; for (let i = 0; i < q.count; i++) { const k = i * 16, u = Math.min(1, Math.max(0, (t - ((i * 0.618034) % 1) * 0.72) / 0.28)), s = u > 0 ? 1 : 0; a[k] = casa[k] * s; a[k + 5] = casa[k + 5] * s; a[k + 10] = casa[k + 10] * s; a[k + 13] = casa[k + 13] + 2.6 * (1 - u * u); } q.instanceMatrix.needsUpdate = true; }
    p.g.traverse((q) => { if (q.isMesh && !q.isInstancedMesh) q.visible = t > 0.8; });
  }

  /* ------------------------------------------------ em cor, em cinza e transparente */
  function outro(mat, mapa, feito) { if (Array.isArray(mat)) return mat.map((x) => outro(x, mapa, feito)); if (!mapa.has(mat)) mapa.set(mat, feito(mat)); return mapa.get(mat); }
  const cinza = (mat) => (mat.alphaMap || mat.transparent ? (() => { const n = mat.clone(); n.color.set("#8d8aa0"); if (n.emissive) n.emissive.set("#000000"); return n; })() : liso);
  const liso = new T.MeshStandardMaterial({ color: "#a7a4b8", roughness: 0.9, side: T.DoubleSide }), sombra = new T.MeshBasicMaterial({ color: "#a7a4c4", transparent: true, opacity: 0.055, depthWrite: false });
  function vestir(p, jeito) { if (p.jeito === jeito) return; p.jeito = jeito; p.g.visible = jeito !== "fora"; if (jeito === "fora") return; p.g.traverse((q) => { if (!q.isMesh) return; const c = q.userData.cor; q.material = jeito === "cor" ? c : jeito === "cinza" ? outro(c, cinzas, cinza) : outro(c, fantasmas, () => sombra); q.castShadow = jeito !== "fantasma"; }); }

  /* ------------------------------------------------ a malha de eixos no piso (marcação) */
  const linhas = (pts, c, op = 0.9) => { const l = new T.LineSegments(new T.BufferGeometry().setFromPoints(pts), new T.LineBasicMaterial({ color: c, transparent: true, opacity: op })); guia.add(l); return l; };
  function marcacao() {
    guia.clear(); const nomes = [], X = m.eixosX, Z = m.eixosZ, V = (x, z, y = 0.02) => new T.Vector3(x, y, z), no = (x, z, y = 0.05) => V(x, z, y).add(raiz.position); if (!X.length || !Z.length) return nomes;
    const x0 = X[0].x, x1 = X[X.length - 1].x, z0 = Z[0].z, z1 = Z[Z.length - 1].z, f = 0.7, p = [];
    X.forEach((x, i) => { p.push(V(x.x, z0 - f), V(x.x, z1 + f)); nomes.push({ texto: x.nome, p: no(x.x, z1 + f), forte: true, classe: "aq-rotulo--eixo" }); if (i) nomes.push({ texto: metros(x.x - X[i - 1].x), p: no((x.x + X[i - 1].x) / 2, z1 + f * 0.62), soMedida: true, classe: "aq-rotulo--cota" }); });
    Z.forEach((z, i) => { p.push(V(x0 - f, z.z), V(x1 + f, z.z)); nomes.push({ texto: z.nome, p: no(x0 - f, z.z), forte: true, classe: "aq-rotulo--eixo" }); if (i) nomes.push({ texto: metros(z.z - Z[i - 1].z), p: no(x0 - f * 0.62, (z.z + Z[i - 1].z) / 2), soMedida: true, classe: "aq-rotulo--cota" }); }); linhas(p, "#ff9f4a");
    linhas([V(x0, z0), V(x1, z1), V(x1, z0), V(x0, z1)], "#53d6c8", 0.7); nomes.push({ texto: `diagonal ${metros(Math.hypot(x1 - x0, z1 - z0))} m`, p: no((x0 + x1) / 2, (z0 + z1) / 2), forte: true, soMedida: true, classe: "aq-rotulo--livre" });
    const alvo = new T.MeshBasicMaterial({ color: "#ff5a4d" }); for (const b of m.bases) { const q = new T.Mesh(new T.RingGeometry(0.075, 0.12, 24), alvo); q.rotation.x = -Math.PI / 2; q.position.set(b.x, 0.025, b.z); guia.add(q); }
    return nomes;
  }

  /** (No celular a etiqueta leva só o número e a primeira palavra do nome, para caber perto da peça.) O caminho do eletroduto, do quadro a cada brinquedo que se mexe ou acende. */
  function energia(so = null) {
    guia.clear(); const E = m.energia; if (!E || !E.pontos.length) return []; const pontos = so ? E.pontos.filter((k) => k.acoes.some((a) => a === "gira" || a === "sopra")) : E.pontos, p = [], y = 0.06, onde = (x, z, a = y) => new T.Vector3(x, a, z).add(raiz.position);
    for (const k of pontos) for (let i = 1; i < k.rota.length; i++) { const [a, b] = [k.rota[i - 1], k.rota[i]], L = Math.hypot(b[0] - a[0], b[1] - a[1]); if (L < 0.01) continue; const q = new T.Mesh(new T.BoxGeometry(L + 0.05, 0.05, 0.05), fioDaEnergia); q.position.set((a[0] + b[0]) / 2, y, (a[1] + b[1]) / 2); q.rotation.y = -Math.atan2(b[1] - a[1], b[0] - a[0]); guia.add(q); }
    const cx2 = new T.Mesh(new T.BoxGeometry(0.4, 0.55, 0.16), fioDaEnergia); cx2.position.set(E.quadro.x, 1.3, E.quadro.z); guia.add(cx2); const estreita = innerWidth < 700; p.push({ texto: estreita ? "Quadro" : "Quadro e botão de parada", p: onde(E.quadro.x, E.quadro.z, 1.75), forte: true, foge: true, classe: "aq-rotulo--livre" });
    for (const k of pontos) p.push({ texto: estreita ? `${k.n} · ${k.nome.split(" ")[0]}` : `${k.n} · ${k.nome}`, medida: estreita ? "" : k.acoes.map((a) => ACAO[a]).filter(Boolean).join(", "), p: onde(k.x, k.z, k.y + 0.2), foge: true, classe: "aq-rotulo--marca" }); return p;
  }
  const fioDaEnergia = new T.MeshBasicMaterial({ color: "#ff9f4a" }), ACAO = { gira: "gira", sopra: "sopra", acende: "acende" };

  /* ------------------------------------------------ um processo */
  const etapas = m.etapas; let atual = -1, voando = [], tocando = false, relogio = 0, avisa = null, aberto = 0, querAberto = 0;
  const geral = () => medidas.escolhido({ id: "estrutura", x: 0, y: 0, z: 0, r: 0, w: Math.round(larg * 100) / 100, d: Math.round(fundo * 100) / 100, h: m.caixa.h, tubo: m.alturas.fachada && m.caixa.h - m.alturas.estrutura > 0.05 ? m.alturas.estrutura : 0 }, { espaco: { contorno: sala.contorno, arestas: [], pe_direito: 9, portas: [], obstaculos: [] }, objetos: [] }, { vizinhos: false });
  function marcas(ids) { // uma etiqueta por marca, na peça mais à frente
    const vistas = new Map(); for (const id of ids) { const p = pedacos.get(id); if (!p) continue; const v = vistas.get(p.marca), z = p.g.userData.casa; if (!v || z.z + z.x * 0.3 > v.casa.z + v.casa.x * 0.3) vistas.set(p.marca, { p, casa: z, n: (v ? v.n : 0) + 1 }); else v.n++; }
    return [...vistas.values()].slice(0, 46).map(({ p, casa, n }) => ({ id: p.marca, texto: `${p.marca}${n > 1 ? ` · ${n}×` : ""}`, medida: p.texto, p: casa.clone().add(raiz.position), classe: "aq-rotulo--marca" }));
  }
  function chegar(p, atraso) { // de onde a peça vem: do alto, do lado de fora ou da frente
    if (p.vem === "chuva" && p.nadando.length) { voando.push({ p, atraso, t: 0, dur: 4.2, chuva: true }); p.g.visible = true; chover(p, 0); return; }
    const c = p.g.userData.casa, de = p.vem === "alto" ? new T.Vector3(0, 1.5 + c.y * 0.15, 0) : p.vem === "frente" ? new T.Vector3(0, 0.25, 2.4) : (() => { const v = new T.Vector3(c.x - cx, 0, c.z - cz); if (v.length() < 0.2) v.set(0, 0, 1); return v.normalize().multiplyScalar(p.vem === "fora" ? 2.2 : 1.5); })();
    voando.push({ p, de, atraso, t: 0, dur: 0.62 }); p.g.visible = false;
  }
  function etapa(i, { animar = true } = {}) {
    atual = i; voando.forEach((v) => v.chuva && chover(v.p, 1)); voando = []; aberto = querAberto = 0; clearTimeout(relogio); const e = etapas[i], ids = new Set(e.barras.concat(e.pecas, e.realca || [])), montagem = e.fase === "montagem", feitas = new Set(); for (let k = 0; k < i; k++) if (etapas[k].fase === "montagem") for (const id of etapas[k].barras.concat(etapas[k].pecas)) feitas.add(id);
    mexer(!!m.mundo && montagem && passoDoMotor >= 0 && i >= passoDoMotor || !!e.realca);
    const fim = montagem && !ids.size; for (const p of pedacos.values()) p.g.position.copy(p.g.userData.casa);
    for (const [id, p] of pedacos) vestir(p, fim ? "cor" : ids.has(id) ? "cor" : montagem ? (feitas.has(id) ? "cinza" : "fora") : "fantasma");
    guia.clear(); const nomes = e.desenho === "base" ? marcacao() : e.desenho === "energia" ? energia(e.realca) : marcas(ids); medidas.ligar({ nomes: true, sala: false }); medidas.livres(fim ? [] : nomes); if (e.desenho === "base") medidas.escolhido(null); else geral();
    if (animar && !fim && !e.realca) { const l = [...ids].map((id) => pedacos.get(id)).filter(Boolean).sort((a, b) => a.y - b.y || a.g.userData.casa.x - b.g.userData.casa.x || a.g.userData.casa.z - b.g.userData.casa.z), passo = Math.min(0.11, 2.6 / Math.max(1, l.length)); l.forEach((p, k) => chegar(p, k * passo)); }
    if (avisa) avisa(i); palco.pedir(true); if (tocando) seguir();
  }
  const quadro = (dt) => {
    let mexe = false;
    if (voando.length) { mexe = true; for (const v of voando) { v.t += dt; const t = Math.min(1, Math.max(0, (v.t - v.atraso) / v.dur)); if (v.t < v.atraso) continue; if (v.chuva) { chover(v.p, t); v.fim = t >= 1; continue; } v.p.g.visible = true; const k = 1 - suave(t); v.p.g.position.copy(v.p.g.userData.casa).addScaledVector(v.de, k); v.fim = t >= 1; } const antes = voando.length; voando = voando.filter((v) => !v.fim); if (!voando.length || antes !== voando.length) palco.pedir(true); if (!voando.length && tocando) seguir(); }
    if (aberto !== querAberto) { const passo = dt / 0.9; aberto = querAberto > aberto ? Math.min(querAberto, aberto + passo) : Math.max(querAberto, aberto - passo); abrir(); mexe = true; if (aberto === querAberto) palco.pedir(true); }
    if (tocando && palco.modo === "volta") { palco.vista.giro += dt * 0.11; mexe = true; } return mexe;
  }; palco.aCadaQuadro.add(quadro);
  function seguir() { clearTimeout(relogio); if (voando.length) return; const ultima = atual >= etapas.length - 1; relogio = setTimeout(() => { if (!tocando) return; if (ultima) { parar(); if (avisa) avisa(atual); } else etapa(atual + 1); }, etapas[atual].fase === "fabrica" ? 2600 : 1900); }
  function tocar(de = null) { tocando = true; const inicio = etapas.findIndex((e) => e.fase === "montagem"); etapa(de ?? (atual < inicio || atual >= etapas.length - 1 ? inicio : atual)); }
  function parar() { tocando = false; clearTimeout(relogio); }
  /** As camadas separadas no ar, na ordem em que se monta: cada peça sobe conforme a camada dela e se afasta um pouco do meio. */
  const usadas = [...new Set([...pedacos.values()].map((p) => p.camada))].sort((a, b) => a - b), degrau = Math.max(0.9, Math.min(1.7, m.caixa.h * 0.5));
  function abrir() { const k = aberto * aberto * (3 - 2 * aberto); for (const p of pedacos.values()) { const c = p.g.userData.casa, n = usadas.indexOf(p.camada); p.g.position.set(c.x + (c.x - cx) * 0.16 * k * Math.min(1, n), c.y + n * degrau * k, c.z + (c.z - cz) * 0.16 * k * Math.min(1, n)); } }
  function explodir(sim) {
    if (atual >= 0) inteira(); querAberto = sim ? 1 : 0; mexer(!sim); const nomes = []; if (sim) for (const n of usadas) { const l = [...pedacos.values()].filter((p) => p.camada === n), alto = Math.max(...l.map((p) => p.g.userData.casa.y)); nomes.push({ texto: NOME_DA_CAMADA[n], p: new T.Vector3(m.caixa.x0 - 0.3, Math.min(alto, m.caixa.h * 0.7) * 0.5 + usadas.indexOf(n) * degrau, m.caixa.z1).add(raiz.position), forte: true, foge: true, classe: "aq-rotulo--marca" }); }
    medidas.ligar({ nomes: true, sala: false }); medidas.livres(nomes); if (sim) medidas.escolhido(null); else geral(); if (sim) enquadrarAberta(900); else enquadrar(900); palco.pedir(true);
  }
  function inteira() { parar(); atual = -1; voando.forEach((v) => v.chuva && chover(v.p, 1)); voando = []; aberto = querAberto = 0; mexer(true); guia.clear(); for (const p of pedacos.values()) { p.g.position.copy(p.g.userData.casa); vestir(p, "cor"); } medidas.livres([]); geral(); palco.pedir(true); }
  /** Aberto em camadas o conjunto fica alto: a câmera desce, olha o meio da pilha e recua até tudo caber. */
  function enquadrarAberta(ms) { const H = m.caixa.h + degrau * (usadas.length - 1), q = 0.58, w = (m.caixa.x1 - m.caixa.x0) * q, d = (m.caixa.z1 - m.caixa.z0) * q, pontos = [], alvo = { x: cx + raiz.position.x, y: H * 0.47, z: cz + raiz.position.z }, giro = 0.5, inclinacao = 0.42; for (const y of [0, H]) for (const [x, z] of [[-w, -d], [w, -d], [w, d], [-w, d]]) pontos.push([alvo.x + x, y, alvo.z + z]); palco.irPara({ alvo, giro, inclinacao, distancia: palco.distanciaPara(pontos, alvo, giro, inclinacao, 1.03) }, ms); }
  function enquadrar(ms = 700) { if (querAberto) enquadrarAberta(ms); else palco.mostrarTudo(sala, ms); }
  function soltar() { parar(); palco.vida(vivia); palco.aCadaQuadro.delete(quadro); medidas.livres([]); medidas.escolhido(null); for (const p of pedacos.values()) p.g.traverse((q) => { if (q.isMesh && q.geometry !== cilindro) q.geometry.dispose(); }); cilindro.dispose(); palco.mundo.remove(raiz); }
  void mm;
  return { etapas, sala, etapa, tocar, parar, inteira, explodir, enquadrar, soltar, get explodida() { return querAberto === 1; }, aoTrocar(f) { avisa = f; }, get atual() { return atual; }, get tocando() { return tocando; } };
}
