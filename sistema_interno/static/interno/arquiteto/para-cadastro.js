/* ======================================================================
   O DESENHO VIRA OBJETO 3D DO CADASTRO (LEIA-ME-V10, seção 200).

   A máquina que o Montar espaço desenha e o brinquedo que ficou de um
   projeto saem daqui num .glb de verdade: em metros, a base no chão, no
   meio, a frente para +z, com nome nas peças e nos materiais e o que se
   mexe em animação. O servidor diz o que falta e guarda (fila_3d.py).

     const f = criarFila({ url, csrf, bibliotecas, catalogo, aoAndar })
     f.comecar()  f.parar()  f.fazer("produto-22")   -> um só, a pedido

   Só no computador, uma coisa por vez e nas horas em que a tela está
   parada: quem está trabalhando nem percebe.
   ====================================================================== */
import { criarCena } from "./cena.js";
import { pecasDaArea } from "./estruturas.js";
import { comMenosLados, folego, medirFolego } from "./folego.js";
import { trilhasDe } from "./blender.js";
import { criarPedido } from "./ui.js";
import { carregarBibliotecas } from "./palco.js";

/** A máquina sai com as curvas inteiras; o mundo de bolinhas, com um terço a menos de lados (são centenas de tubos e milhares de bolinhas). */
const LADOS_DO_MUNDO = 0.66, TEXTURA = 1024;
const dormir = (ms) => new Promise((ok) => setTimeout(ok, ms));
/** Espera a tela ficar parada (o Safari não tem requestIdleCallback). */
const ocioso = (max = 2500) => new Promise((ok) => (window.requestIdleCallback ? window.requestIdleCallback(ok, { timeout: max }) : setTimeout(ok, 60)));

/* ------------------------------------------------ enxugar as formas */
const limpar = (t) => String(t || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^\w ]+/g, " ").trim().slice(0, 40);
/** A geometria com os pontos repetidos juntos, a normal em bytes e o UV só onde há imagem: os mesmos triângulos, menos da metade do peso. */
export function enxugar(T, utilidades, g, comImagem) {
  const q = g.clone(); for (const n of Object.keys(q.attributes)) if (!["position", "normal", "color", ...(comImagem ? ["uv"] : [])].includes(n)) q.deleteAttribute(n);
  q.morphAttributes = {}; const r = utilidades.mergeVertices(q, 1e-4), n = r.attributes.normal;
  if (n) { const b = new Int8Array(n.count * 3), v = new T.Vector3(); for (let i = 0; i < n.count; i++) v.fromBufferAttribute(n, i).normalize().multiplyScalar(127).round().toArray(b, i * 3); r.setAttribute("normal", new T.BufferAttribute(b, 3, true)); }
  return r;
}
/** As bolinhas repetidas viram uma malha só: o programa de 3D da equipe (e a medida do servidor) não leem instâncias. */
function semInstancias(T, utilidades, m) {
  const partes = [], q = new T.Matrix4(), base = m.geometry.index ? m.geometry.toNonIndexed() : m.geometry.clone(); for (const n of Object.keys(base.attributes)) if (!["position", "normal"].includes(n)) base.deleteAttribute(n);
  for (let i = 0; i < m.count; i++) { m.getMatrixAt(i, q); const g = base.clone(); g.applyMatrix4(q); partes.push(g); }
  const junta = new T.Mesh(utilidades.mergeGeometries(partes), m.material); junta.name = m.name; junta.position.copy(m.position); junta.quaternion.copy(m.quaternion); junta.scale.copy(m.scale); return junta;
}

/* ------------------------------------------------ montar */
/** As fotos do objeto já chegaram? A forma simples usa a capa do site, que vem da rede e não avisa. */
async function comAsFotos(raiz, ate = 12000) {
  const faltam = () => { let n = 0; raiz.traverse((m) => { if (m.isMesh) for (const mt of Array.isArray(m.material) ? m.material : [m.material]) if (mt.map && !mt.map.isCanvasTexture && !mt.map.isDataTexture) { const i = mt.map.image; if (!i || i.complete === false || i.naturalWidth === 0) n++; } }); return n; };
  for (const t0 = performance.now(); faltam() && performance.now() - t0 < ate;) await dormir(150);
}
/** O grupo do objeto pronto para sair: sem os clarões de mentira e os contornos, com nome em tudo, a base em y = 0 e no meio. */
export async function montar(libs, tarefa, { catalogo, respira = () => dormir(0) }) {
  const receitas = new Map(Object.entries(tarefa.criados || {})), cena = criarCena(tarefa.item ? libs.T : comMenosLados(libs.T, LADOS_DO_MUNDO), { ...libs, receitas, aoMudar: () => {} }), T = libs.T;
  const doc = { espaco: { contorno: [[-20, -20], [20, -20], [20, 20], [-20, 20]], arestas: ["parede", "parede", "parede", "parede"], pe_direito: 6, portas: [], obstaculos: [] }, tema: tarefa.tema || "selva", objetos: JSON.parse(JSON.stringify(tarefa.objetos)) };
  const cat = tarefa.item ? { ...catalogo, itens: [tarefa.item] } : catalogo, raiz = new T.Group(); raiz.name = limpar(tarefa.nome) || "Objeto"; let simples = false;
  for (const o of doc.objetos) {
    const op = { cru: true }; if (o.tipo === "area") { const e = pecasDaArea(o, doc.espaco, doc.tema); op.pronto = new T.Group(); op.altura = e.altura; for (const p of e.pecas) { op.pronto.add(cena.desenharPeca(p)); await respira(); } }
    const g = cena.desenharObjeto(o, doc, cat, op); if (g.userData.espera) await Promise.race([g.userData.espera, dormir(20000)]); else if (o.tipo === "item") simples = true; raiz.add(g); await respira();
  }
  return { cena, simples, ...(await preparar(libs, raiz, respira)) };
}
/** Um grupo já desenhado (de `cena.desenharObjeto` com `cru`), pronto para `exportar` e `fotografar`: { raiz, nomes, caixa }. O montador de objeto usa direto. */
export async function preparar(libs, raiz, respira = () => dormir(0)) {
  const { T } = libs; await comAsFotos(raiz);
  // o clarão da loja no chão (que soma luz) é um efeito da sala, não do objeto
  const fora = [], instancias = []; raiz.traverse((m) => { if (m.userData.brilho || m.isSprite || m.isLine || m.isPoints || m.userData.aviso || (m.isMesh && m.material.blending === T.AdditiveBlending)) fora.push(m); else if (m.isInstancedMesh) instancias.push(m); });
  for (const m of fora) if (m.parent) m.parent.remove(m); for (const m of instancias) { const p = m.parent; p.remove(m); p.add(semInstancias(T, libs.utilidades, m)); await respira(); }
  // nome em cada malha e em cada material; a imagem opaca vai em JPEG (a recortada, em PNG)
  const nomes = new Map(); let n = 0; raiz.traverse((m) => { if (!m.isMesh) return; m.name = limpar(m.name) || `peca ${++n}`; for (const mt of Array.isArray(m.material) ? m.material : [m.material]) { if (!nomes.has(mt)) { nomes.set(mt, limpar(mt.name) || `${mt.map ? "arte" : "cor " + (mt.color ? mt.color.getHexString() : "")} ${nomes.size + 1}`.trim()); } } });
  raiz.updateMatrixWorld(true); const caixa = new T.Box3().setFromObject(raiz), meio = caixa.getCenter(new T.Vector3()); raiz.userData.centro = [meio.x, caixa.min.y, meio.z]; for (const g of raiz.children) { g.position.x -= meio.x; g.position.y -= caixa.min.y; g.position.z -= meio.z; } raiz.updateMatrixWorld(true);
  return { raiz, nomes, caixa: new T.Box3().setFromObject(raiz) };
}

/** O .glb (Blob) do que `montar` devolveu. Não mexe no original: as texturas e os materiais são também os da tela. */
export async function exportar(libs, { raiz, nomes }, { respira = () => dormir(0) } = {}) {
  const { GLTFExporter } = await import(libs.pasta + "GLTFExporter.js"), T = libs.T, animations = trilhasDe(T, raiz, 24), trocas = [], mats = new Map(), geos = new Map();
  const material = (mt) => { if (!mats.has(mt)) { const c = mt.clone(); c.name = nomes.get(mt) || "cor"; for (const k of ["map", "emissiveMap"]) if (c[k]) { const t = c[k].clone(); t.userData = { ...t.userData, mimeType: c.transparent || c.alphaTest > 0 ? "image/png" : "image/jpeg" }; c[k] = t; } mats.set(mt, c); } return mats.get(mt); };
  const malhas = []; raiz.traverse((m) => { if (m.isMesh) malhas.push(m); });
  for (const m of malhas) {
    trocas.push([m, m.geometry, m.material, m.userData]); const lista = Array.isArray(m.material) ? m.material : [m.material], imagem = lista.some((q) => q.map || q.emissiveMap || q.normalMap || q.roughnessMap), k = m.geometry.uuid + imagem;
    m.material = Array.isArray(m.material) ? m.material.map(material) : material(m.material); if (!Array.isArray(m.material)) { if (!geos.has(k)) geos.set(k, enxugar(T, libs.utilidades, m.geometry, imagem)); m.geometry = geos.get(k); } if (geos.size % 12 === 0) await respira();
  }
  const dados = new Map(); raiz.traverse((m) => { dados.set(m, m.userData); m.userData = {}; });
  try { const b = await new GLTFExporter().parseAsync(raiz, { binary: true, animations, onlyVisible: true, maxTextureSize: TEXTURA, includeCustomExtensions: false }); return new Blob([b], { type: "model/gltf-binary" }); }
  finally { for (const [m, u] of dados) m.userData = u; for (const [m, g, mt] of trocas) { m.geometry = g; m.material = mt; } for (const g of geos.values()) g.dispose(); for (const c of mats.values()) { for (const k of ["map", "emissiveMap"]) if (c[k]) c[k].dispose(); c.dispose(); } }
}

/* ------------------------------------------------ a miniatura */
/** Uma foto do objeto num fundo claro, com um desenhista que nasce para isso e morre em seguida (a memória de vídeo é da tela). */
export async function fotografar(libs, { raiz, caixa }, { w = 768, h = 432 } = {}) {
  const { T } = libs, tela = document.createElement("canvas"); tela.width = w; tela.height = h; const r = new T.WebGLRenderer({ canvas: tela, antialias: true, preserveDrawingBuffer: true });
  try {
    r.setPixelRatio(1); r.setSize(w, h, false); r.outputColorSpace = T.SRGBColorSpace; r.toneMapping = T.NeutralToneMapping; r.toneMappingExposure = 1.12; const c = new T.Scene(), pm = new T.PMREMGenerator(r), sala = new libs.ambiente.RoomEnvironment(); c.background = new T.Color("#f6f3ee"); c.environment = pm.fromScene(sala, 0.04).texture; c.environmentIntensity = 0.55;
    const sol = new T.DirectionalLight("#ffffff", 2); sol.position.set(4, 9, 7); c.add(sol, new T.HemisphereLight("#ffffff", "#c9bba8", 0.9), raiz); const alvo = caixa.getCenter(new T.Vector3()), dir = new T.Vector3(0.5, 0.36, 0.86).normalize(), cam = new T.PerspectiveCamera(26, w / h, 0.05, 200); cam.position.copy(alvo).add(dir); cam.lookAt(alvo); cam.updateMatrixWorld(); let longe = 0; const lado = new T.Vector3().setFromMatrixColumn(cam.matrixWorld, 0), cima = new T.Vector3().setFromMatrixColumn(cam.matrixWorld, 1), ty = Math.tan((13 * Math.PI) / 180), tx = ty * w / h;
    for (const x of [caixa.min.x, caixa.max.x]) for (const y of [caixa.min.y, caixa.max.y]) for (const z of [caixa.min.z, caixa.max.z]) { const q = new T.Vector3(x, y, z).sub(alvo), k = q.dot(dir); longe = Math.max(longe, k + Math.abs(q.dot(lado)) / tx, k + Math.abs(q.dot(cima)) / ty); } // os oito cantos cabem na foto
    cam.position.copy(alvo).addScaledVector(dir, longe * 1.08); cam.lookAt(alvo); r.render(c, cam); c.remove(raiz); const foto = await new Promise((ok) => tela.toBlob(ok, "image/jpeg", 0.86)); c.environment.dispose(); pm.dispose(); return foto;
  } finally { r.dispose(); r.forceContextLoss(); }
}

/** Uma tarefa inteira: { glb, foto, caixa } */
export async function desenhar(libs, tarefa, op) {
  const m = await montar(libs, tarefa, op); try { const glb = await exportar(libs, m, op); return { glb, simples: m.simples, foto: tarefa.tipo === "guardado" ? await fotografar(libs, m) : null, medidas: m.caixa.getSize(new libs.T.Vector3()).toArray() }; } finally { m.cena.soltar(m.raiz); }
}

/* ------------------------------------------------ a fila */
/**
 * op: { url, csrf, bibliotecas: async () => libs, catalogo: async () => catálogo, preferir: () => [ids], livre: () => bool (a pessoa não está
 *       mexendo), saiu: () => bool (a tela fechou), descanso (ms entre um e outro), cartao (pede o cartão pronto), aoAndar({ fase, tarefa, faltam, feitos, cartao, erro }) }
 */
export function criarFila(op) {
  const pedir = criarPedido(op.url, op.csrf), pular = new Set(), estado = { rodando: false, feitos: 0, faltam: null }; let vez = 0, comeco = true;
  const avisar = (x) => { if (op.aoAndar) op.aoAndar({ ...x, feitos: estado.feitos, faltam: estado.faltam, rodando: estado.rodando }); }, chave = (t) => `${t.tipo}-${t.id}`;
  async function pegar(extra = {}) { const r = await pedir("proximo", { preferir: op.preferir ? op.preferir() : [], pular: [...pular], comeco: comeco ? 1 : 0, ...extra }); comeco = false; estado.faltam = r.faltam; return r.tarefa; }
  async function resolver(t) {
    avisar({ fase: "desenhando", tarefa: t }); const [libs, catalogo] = await Promise.all([op.bibliotecas(), op.catalogo()]), r = await desenhar(libs, t, { catalogo, respira: () => ocioso(120) });
    const j = await pedir("guardar", { alvo: chave(t), arquivo: new File([r.glb], "objeto.glb", { type: "model/gltf-binary" }), foto: r.foto ? new File([r.foto], "foto.jpg", { type: "image/jpeg" }) : null, impressao: t.impressao || "", simples: r.simples ? 1 : 0, cartao: op.cartao ? 1 : 0 });
    if (j.entrou) { estado.feitos++; if (estado.faltam) estado.faltam--; } avisar({ fase: "pronto", tarefa: t, cartao: j.cartao, bytes: r.glb.size }); return j;
  }
  /** Um só, na hora, porque a pessoa pediu (mesmo com a fila andando). */
  async function fazer(alvo) { const t = await pegar({ so: alvo, refazer: 1 }); if (!t) throw new Error("Outra pessoa já está fazendo este agora. Espere um minuto."); return resolver(t); }
  async function comecar() {
    if (estado.rodando) return; estado.rodando = true; pular.clear(); const minha = ++vez, vale = () => estado.rodando && minha === vez; let seguidos = 0; avisar({ fase: "comecou" });
    try {
      while (vale()) {
        await ocioso(); if (op.saiu && op.saiu()) return; if (document.hidden && op.descanso || (op.livre && !op.livre())) { await dormir(1500); continue; }
        const t = await pegar(); if (!vale()) return; if (!t) { avisar({ fase: "acabou" }); if (!op.descanso) break; await dormir(300000); continue; } // no editor, o projeto salvo daqui a pouco traz mais
        try { await resolver(t); seguidos = 0; } catch (e) { console.warn("o objeto 3D não saiu", t.nome, e); pular.add(chave(t)); avisar({ fase: "falhou", tarefa: t, erro: e }); if (e.rede || e.status === 403 || ++seguidos > 3) throw e; }
        await dormir(op.descanso || 60);
      }
    } catch (e) { if (vale()) avisar({ fase: "parou", erro: e }); } finally { if (minha === vez) estado.rodando = false; }
  }
  return { comecar, fazer, estado, parar() { estado.rodando = false; vez++; avisar({ fase: "pausou" }); } };
}

/* ------------------------------------------------ onde a fila roda */
/** Só no computador e com placa de vídeo de verdade: no celular e no aparelho fraco, nada disto começa. */
export function serve() {
  if (matchMedia("(pointer: coarse)").matches || innerWidth < 900) return false;
  if (!folego.medido) { const gl = document.createElement("canvas").getContext("webgl2"); if (!gl) return false; medirFolego(gl); const x = gl.getExtension("WEBGL_lose_context"); if (x) x.loseContext(); }
  return !folego.leve;
}
/** A tela Objetos 3D: uma fila que põe as bibliotecas dela mesma. */
export const filaDaTela = (dados, op) => criarFila({ url: dados.fila, csrf: dados.csrf, catalogo: async () => ({ itens: [], areas: {}, componentes: {} }), bibliotecas: (() => { let p; return () => (p = p || carregarBibliotecas(dados)); })(), cartao: true, ...op });
/** O editor do Montar espaço: a pessoa parou de mexer há meio minuto? Então sai um objeto, os deste projeto na frente. Um por minuto. */
export function ligarNoEditor(E) {
  if (!E.dados || !E.dados.fila_3d || !serve()) return null;
  let mexeu = performance.now(); for (const n of ["pointerdown", "pointermove", "wheel", "keydown"]) addEventListener(n, () => { mexeu = performance.now(); }, { passive: true, capture: true });
  const f = criarFila({ url: E.dados.fila_3d, csrf: (document.querySelector("[name=csrfmiddlewaretoken]") || {}).value || "", bibliotecas: async () => E.libs, catalogo: async () => E.catalogo, descanso: 60000,
    livre: () => performance.now() - mexeu > 30000 && !document.querySelector(".modal.show, .aq-folha, .aq-gerando"), preferir: () => [...new Set(E.doc.objetos.filter((o) => o.tipo === "item").map((o) => o.ref))].slice(0, 60) });
  setTimeout(() => f.comecar(), 45000); return f;
}
