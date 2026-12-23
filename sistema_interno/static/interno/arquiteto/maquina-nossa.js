/* ======================================================================
   A MÁQUINA COM A CARA DE VOCÊS: o gabinete (maquinas3d.js, tirado da foto,
   ou maquinas-simples.js, sem marca) com as cores trocadas e a arte de cada
   face no lugar da do site. Sem tela e sem projeto aberto: vale igual no
   montador de objeto e em qualquer sala (a peça "mq_<gabinete>").

     vestida(T, h, { modelo, w, d, h: altura, cores, liso, nome, faces(face, prop) })
       -> grupo com userData { faces: [{ nome, prop, url }], espera }
     `faces` devolve { textura } | { cor } | { texto, cor, fundo } | null

   A máquina de sempre não muda: as cores entram na receita só enquanto o
   gabinete é montado, e a face trocada usa uma pintura própria.
   ====================================================================== */
import { MAQUINAS, maquina3d } from "./maquinas3d.js";
import { gabinete, coresDoSimples, nomesDosSimples } from "./maquinas-simples.js";
import { novaTela, trocarImagem, registrar, expulsar, insistir } from "./pinturas.js";
import { folego, encolher } from "./folego.js";

const PASTA = new URL("./maquinas/", import.meta.url).href, HEX = /^#[0-9a-f]{6}$/i;
export const eSimples = (modelo) => String(modelo).startsWith("simples-"), existe = (modelo) => !!MAQUINAS[modelo] || nomesDosSimples.includes(modelo), todosOsModelos = [...Object.keys(MAQUINAS), ...nomesDosSimples];
/** As cores que se trocam neste gabinete: { chave: "#..." }. */
export const CORES_DA_MAQUINA = { cor: "Chapa", borda: "Borda", led: "Luz", porta: "Porta", para: "Para-choque", banco: "Banco", almofada: "Almofada", detalhe: "Detalhe", aro: "Rodas", volante: "Volante" };
export function coresDe(modelo) { const m = eSimples(modelo) ? coresDoSimples(modelo) : MAQUINAS[modelo] || {}; return Object.fromEntries(Object.keys(CORES_DA_MAQUINA).filter((k) => HEX.test(String(m[k] || ""))).map((k) => [k, m[k]])); }

const placas = new Map(), pinturas = new Map(), artes = new Map(), CHUTE = { letreiro: 3, placa: 3, nome: 3, frente: 0.7, esq: 0.6, dir: 0.6, lado: 0.6 };
/** O navegador apagou as pinturas (o vídeo do aparelho caiu): as placas se pintam e as artes se buscam de novo (`cena.renascer`). */
export function esquecerMaquinas() { placas.clear(); pinturas.clear(); artes.clear(); }
/** A lista cheia larga o mais antigo; o que ainda está em alguma sala continua inteiro. */
const cabe = (mapa, teto, sai = () => {}) => { if (mapa.size > teto) { const [k, v] = mapa.entries().next().value; mapa.delete(k); sai(v); } };
/** Uma frase numa placa. `prop`: largura por altura da face. */
export function placaDeTexto(T, { texto, cor = "#ffffff", fundo = "#17191e" }, prop) {
  const k = `${texto}|${cor}|${fundo}|${prop.toFixed(2)}`; if (placas.has(k)) return placas.get(k); const W = Math.round(Math.min(1024, 512 * Math.max(1, prop))), H = Math.max(64, Math.round(W / prop)), c = document.createElement("canvas"); c.width = W; c.height = H; const g = c.getContext("2d"), f = Math.max(4, H * 0.045); g.fillStyle = fundo; g.fillRect(0, 0, W, H); g.strokeStyle = cor; g.lineWidth = f; g.strokeRect(f, f, W - f * 2, H - f * 2);
  const l = prop < 1.4 && texto.includes(" ") ? texto.split(" ") : [texto]; let px = (H * 0.7) / l.length; const mede = () => { g.font = `900 ${px}px Nunito, "Arial Black", sans-serif`; return Math.max(...l.map((x) => g.measureText(x).width)); }, L = mede(); if (L > W * 0.86) { px *= (W * 0.86) / L; mede(); } g.textAlign = "center"; g.textBaseline = "middle"; g.fillStyle = cor; l.forEach((x, i) => g.fillText(x, W / 2, H / 2 + px * 0.04 + (i - (l.length - 1) / 2) * px * 1.08));
  const t = registrar(new T.CanvasTexture(c)); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 8; placas.set(k, t); cabe(placas, 80, expulsar); return t;
}
export function vestida(T, h, { modelo, w, d, h: a, cores = {}, liso = false, nome = "", faces = () => null }) {
  const simples = eSimples(modelo), m = MAQUINAS[modelo], tintas = Object.fromEntries(Object.entries(cores).filter(([k, v]) => CORES_DA_MAQUINA[k] && HEX.test(v || ""))); let g;
  if (simples || !m) g = gabinete(T, h, simples ? modelo : "simples-fliperama", { w, a, d, cores: tintas, nome });
  else { const antes = { ...m }; try { Object.assign(m, tintas); g = maquina3d(T, h, { id: m.id, nome: m.nome, medidas: [a, w, d] }, { w, d, h: a }); } finally { for (const k of Object.keys(m)) if (!(k in antes)) delete m[k]; Object.assign(m, antes); } }
  // cada pintura de face traz no nome de qual gabinete e de qual face ela é
  const achadas = new Map(), esperas = [g.userData.espera], re = new RegExp(`^(${simples ? modelo : modelo + "(?:/[\\w-]+)?"})/([\\w-]+)\\|(-?[\\d.]+)$`), chapa = tintas.cor || coresDe(modelo).cor || "#2563eb";
  const troca = (mat) => {
    const r = re.exec((mat && mat.name) || ""); if (!r) return mat; const [, pasta, face, brilho] = r, im = mat.map && mat.map.image, prop = im && im.width > 2 ? im.width / im.height : CHUTE[face] || 1.5; if (!achadas.has(face)) achadas.set(face, { nome: face, prop, url: simples ? (im && im.toDataURL ? im.toDataURL("image/webp", 0.7) : "") : `${PASTA}${pasta}/${face}.webp?v=2` });
    const f = faces(face, prop); if (!f && !liso) return mat; const t = f && f.textura ? f.textura : f && f.texto ? placaDeTexto(T, f, prop) : null, cor = t ? "#ffffff" : (f && f.cor) || chapa, aceso = brilho > 0 && t, k = `${aceso ? brilho : 0}|${t ? t.uuid : cor}`; if (t && t.userData.espera) esperas.push(t.userData.espera);
    if (!pinturas.has(k)) { const n = mat.clone(); n.name = "arte de vocês"; n.map = t; n.color.set(cor); n.emissiveMap = aceso ? t : null; n.emissive.set(aceso ? "#ffffff" : "#000000"); n.emissiveIntensity = aceso ? Number(brilho) : 0; n.needsUpdate = true; pinturas.set(k, n); cabe(pinturas, 240); if (t && t.userData.espera) t.userData.espera.then((ok) => { if (ok) return; n.map = n.emissiveMap = null; n.emissive.set("#000000"); n.color.set(chapa); n.needsUpdate = true; }); } return pinturas.get(k);
  };
  g.traverse((q) => { if (q.isMesh) q.material = Array.isArray(q.material) ? q.material.map(troca) : troca(q.material); }); g.userData.faces = [...achadas.values()]; g.userData.espera = Promise.all(esperas.filter(Boolean)); return g;
}
/* ------------------------------------------------ a máquina como peça de qualquer sala
   A peça do projeto guarda três cores, um texto e números (regras.py). O que sobra da máquina vira número: a cor com 7 bits por
   canal ("cor_porta"), a face lisa ("lisa_frente") e o número da imagem ("arte_frente"), divididos por 10 mil para caber. */
const MIL = 1e4, corEmNumero = (c) => { const n = parseInt(c.slice(1), 16); return (((n >> 17) & 127) * 16384 + ((n >> 9) & 127) * 128 + ((n >> 1) & 127)) / MIL; }, sete = (v) => Math.round((v * 255) / 127).toString(16).padStart(2, "0"), numeroEmCor = (v) => { const n = Math.round(v * MIL); return "#" + sete((n >> 14) & 127) + sete((n >> 7) & 127) + sete(n & 127); };
export function paraNumeros({ modelo, cores = {}, faces = {}, liso = false }) {
  const d = liso ? { liso: 1 } : {}; for (const [f, v] of Object.entries(faces)) if (v && v.imagem) d["arte_" + f] = Number(v.imagem) / MIL; else if (v && v.cor && !v.texto) d["lisa_" + f] = corEmNumero(v.cor); void modelo;
  for (const [k, v] of Object.entries(cores)) if (!["cor", "borda", "led"].includes(k) && CORES_DA_MAQUINA[k] && HEX.test(v || "")) d["cor_" + k] = corEmNumero(v); return Object.fromEntries(Object.entries(d).slice(0, 20));
}
export function deNumeros(d = {}) {
  const cores = {}, faces = {}; for (const [k, v] of Object.entries(d)) { const [, t, nome] = /^(arte|lisa|cor)_(.+)$/.exec(k) || []; if (t === "arte") faces[nome] = { imagem: Math.round(v * MIL) }; else if (t === "lisa") faces[nome] = { cor: numeroEmCor(v) }; else if (t === "cor") cores[nome] = numeroEmCor(v); } return { cores, faces, liso: !!d.liso };
}
/** As imagens que esta peça mostra: [ids]. */
export const imagensDaMaquina = (peca) => Object.values(deNumeros((peca || {}).d).faces).map((f) => f.imagem).filter(Boolean);
const LETREIROS = ["letreiro", "placa", "nome"];
/** Uma arte enviada: a imagem chega depois, e a que falhou é pedida de novo. Sem ela (o link do cliente não abre o cofre), a face fica na cor da chapa. */
export function arteDe(T, url, cor = "#cbd5e1") {
  if (!artes.has(url)) {
    const c = novaTela(2, 2), g = c.getContext("2d"); g.fillStyle = cor; g.fillRect(0, 0, 2, 2); const t = registrar(new T.Texture(c)); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 8; t.needsUpdate = true;
    t.userData.espera = insistir(() => new T.ImageLoader().loadAsync(url)).then((im) => { trocarImagem(t, im); if (folego.leve) encolher(t, folego.adesivo); return true; }, () => { t.userData.falhou = true; if (artes.get(url) === t) artes.delete(url); return false; }); artes.set(url, t);
  }
  return artes.get(url);
}
export function desenhosDasMaquinas(T, h) {
  return Object.fromEntries(todosOsModelos.map((modelo) => ["mq_" + modelo, (d, cor, x = {}) => {
    const n = deNumeros(d), daFace = (f) => { const q = n.faces[f]; if (q && q.imagem) { const url = (h.imagens && h.imagens(q.imagem)) || `/arquiteto/arquivo/${q.imagem}/`; return { textura: arteDe(T, url, cor) }; } return q || (x.texto && !eSimples(modelo) && LETREIROS.includes(f) ? { texto: x.texto, cor: x.cor3 || "#ffffff", fundo: x.cor2 || cor || "#17191e" } : null); };
    const g = vestida(T, h, { modelo, w: d.largura || 0.8, d: d.profundidade || 0.9, h: d.altura || 1.8, liso: n.liso, nome: x.texto || "", cores: { ...n.cores, cor, borda: x.cor2, led: x.cor3 }, faces: daFace }); if (h.aoMudar) g.userData.espera.then(() => h.aoMudar()); return [g];
  }]));
}
