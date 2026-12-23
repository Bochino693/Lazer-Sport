/* ======================================================================
   O FÔLEGO DO APARELHO: quanto o 3D pode pedir desta tela.

   Um celular tem uma fração da memória de vídeo de um computador, e quando
   ela acaba o navegador DERRUBA o 3D (a tela fica branca). Antes, celular e
   computador recebiam o mesmo desenho pesado. Agora quem manda é a classe:

     minimo  já caiu mais de uma vez aqui: sem sombra, sem brilho, tudo menor
     leve    celular, tablet e placa fraca: a sala inteira num desenho só,
             sem os efeitos de foto, texturas menores e menos lados nas curvas
     medio   computador com vídeo comum: sobe de capricho se a conta fechar
     forte   computador com placa de vídeo

   O nome da placa é só um palpite para COMEÇAR. Quem decide se o capricho
   sobe é o relógio do palco.js, que mede quanto cada quadro custou.
   Endereço com `?folego=leve` (ou forte...) força a classe, para conferir.
   ====================================================================== */
const GUARDA = "ls3d.quedas", DIAS = 14;
const CLASSES = {
  minimo: { nome: "minimo", leve: true, dpr: 1.2, pixels: 0.62e6, sombra: 0, amostras: 0, teto: 0, mural: 768, piso: 1024, adesivo: 384, glb: 512, anisotropia: 1, lados: 0.5, descansa: 25 },
  leve: { nome: "leve", leve: true, dpr: 1.75, pixels: 1.15e6, sombra: 1024, amostras: 0, teto: 0, mural: 1024, piso: 1536, adesivo: 512, glb: 768, anisotropia: 2, lados: 0.62, descansa: 60 },
  medio: { nome: "medio", leve: false, dpr: 1.5, pixels: 2.1e6, sombra: 2048, amostras: 2, teto: 2, mural: 2048, piso: 2560, adesivo: 768, glb: 1536, anisotropia: 4, lados: 1, descansa: 240 },
  forte: { nome: "forte", leve: false, dpr: 2, pixels: 3.8e6, sombra: 2048, amostras: 4, teto: 2, mural: 2560, piso: 3072, adesivo: 1024, glb: 2048, anisotropia: 8, lados: 1, descansa: 600 },
};
const DE_PROGRAMA = /swiftshader|llvmpipe|software|basic render/i, FRACA = /mali|adreno|powervr|videocore|\bgma\b|hd graphics( (family|[2-6]\d{2,3}))?\s*([,)(]|direct3d|$)/i, BOA = /nvidia|geforce|\brtx\b|\bgtx\b|quadro|radeon.*\b(rx|pro)\b|\barc\b|apple m\d/i;

/** O fôlego que vale agora. As pinturas (murais, piso, adesivos) leem daqui; até alguém medir, vale o do computador. */
export const folego = { ...CLASSES.forte, medido: false, placa: "", semPlaca: false };

/** Pelo jeito do aparelho e pelo nome da placa. Sem navegador (testes e Worker), a conta é a mesma com o que vier em `d`. */
export function classeDe({ placa = "", toque = false, largura = 1280, memoria = 8, nucleos = 8, quedas = 0 } = {}) {
  if (quedas > 1) return "minimo"; if (quedas || toque || largura <= 900 || DE_PROGRAMA.test(placa) || memoria <= 2 || nucleos <= 2) return "leve";
  if (BOA.test(placa)) return "forte"; return FRACA.test(placa) && memoria <= 4 ? "leve" : "medio";
}
function lerQuedas() { try { const q = JSON.parse(localStorage.getItem(GUARDA) || "null"); return q && Date.now() - q.em < DIAS * 864e5 ? q.n : 0; } catch { return 0; } }
/** O 3D caiu neste aparelho: na próxima vez ele já abre mais leve (e volta ao normal em duas semanas). */
export function anotarQueda() { const n = Math.min(3, lerQuedas() + 1); try { localStorage.setItem(GUARDA, JSON.stringify({ n, em: Date.now() })); } catch { /* sem guardar: vale só agora */ } return n; }

export function usar(classe) { Object.assign(folego, CLASSES[classe] || CLASSES.leve); return folego; }
/** Mede o aparelho pelo contexto do WebGL e passa a valer para todas as pinturas. */
export function medirFolego(gl) {
  const e = gl.getExtension("WEBGL_debug_renderer_info"), placa = String(gl.getParameter(e ? e.UNMASKED_RENDERER_WEBGL : gl.RENDERER) || ""), forca = new URLSearchParams(location.search).get("folego");
  usar(CLASSES[forca] ? forca : classeDe({ placa, toque: matchMedia("(pointer: coarse)").matches && !matchMedia("(any-pointer: fine)").matches, largura: Math.min(window.innerWidth || 1280, 9999), memoria: navigator.deviceMemory || 8, nucleos: navigator.hardwareConcurrency || 8, quedas: lerQuedas() }));
  folego.medido = true; folego.placa = placa; folego.semPlaca = DE_PROGRAMA.test(placa); return folego;
}
/** Quantos pontos por pixel cabem numa tela deste tamanho. `aperto` (0 a 1) vem do relógio: a tela que engasga perde nitidez antes de perder quadro. */
export const nitidez = (l, a, dpr, aperto = 1) => Math.max(0.75, Math.min(dpr, folego.dpr, Math.sqrt(folego.pixels / Math.max(1, l * a))) * aperto);
/** Com a tela parada só se paga um quadro: dá para ser bem mais nítido do que andando. */
export const nitidezParada = (l, a, dpr) => Math.max(1, Math.min(dpr, folego.dpr * 1.25, Math.sqrt((folego.pixels * 1.6) / Math.max(1, l * a))));

/** O three.js com menos lados nas curvas (`k` de 0 a 1): o mesmo desenho, na mesma medida, com menos triângulos. O que já tem poucos lados fica como está. */
export function comMenosLados(T, k) {
  if (k >= 1) return T; const n = (v, padrao, min) => { const q = v ?? padrao; return q <= min ? q : Math.max(min, Math.round(q * k)); };
  return { ...T, leve: true,
    SphereGeometry: class extends T.SphereGeometry { constructor(r, a, b, ...m) { super(r, n(a, 32, 8), n(b, 16, 5), ...m); } },
    CylinderGeometry: class extends T.CylinderGeometry { constructor(a, b, h, s, ...m) { super(a, b, h, n(s, 32, 8), ...m); } },
    ConeGeometry: class extends T.ConeGeometry { constructor(r, h, s, ...m) { super(r, h, n(s, 32, 8), ...m); } },
    TorusGeometry: class extends T.TorusGeometry { constructor(R, r, a, b, ...m) { super(R, r, n(a, 12, 5), n(b, 48, 14), ...m); } },
    TubeGeometry: class extends T.TubeGeometry { constructor(c, a, r, b, ...m) { super(c, n(a, 64, 10), r, n(b, 8, 6), ...m); } },
    LatheGeometry: class extends T.LatheGeometry { constructor(p, s, ...m) { super(p, n(s, 12, 12), ...m); } },
    CapsuleGeometry: class extends T.CapsuleGeometry { constructor(r, l, a, b) { super(r, l, n(a, 4, 2), n(b, 8, 7)); } },
    // a bolinha: vinte faces com o sombreado redondo; na tela tem o tamanho de um grão
    IcosahedronGeometry: class extends T.IcosahedronGeometry { constructor(r, d = 0) { super(r, Math.max(0, d - 1)); if (d > 0) { const p = this.attributes.position, m = this.attributes.normal; for (let i = 0; i < p.count; i++) { const q = Math.hypot(p.getX(i), p.getY(i), p.getZ(i)) || 1; m.setXYZ(i, p.getX(i) / q, p.getY(i) / q, p.getZ(i) / q); } } } },
    CircleGeometry: class extends T.CircleGeometry { constructor(r, s, ...m) { super(r, n(s, 32, 14), ...m); } },
    ShapeGeometry: class extends T.ShapeGeometry { constructor(f, s) { super(f, n(s, 12, 5)); } },
    ExtrudeGeometry: class extends T.ExtrudeGeometry { constructor(f, o = {}) { super(f, { ...o, curveSegments: n(o.curveSegments, 12, 4), bevelSegments: n(o.bevelSegments, 3, 1), steps: o.steps }); } },
  };
}

/** A imagem de uma textura no tamanho máximo `max` (o maior lado). Vale uma vez por imagem. */
export function encolher(t, max) {
  const im = t.image, w = im && (im.naturalWidth || im.width), h = im && (im.naturalHeight || im.height); if (!w || !h || Math.max(w, h) <= max * 1.05 || typeof document === "undefined") return; const k = max / Math.max(w, h), c = document.createElement("canvas"); c.width = Math.max(1, Math.round(w * k)); c.height = Math.max(1, Math.round(h * k));
  const g = c.getContext("2d"); g.imageSmoothingQuality = "high"; g.drawImage(im, 0, 0, c.width, c.height); t.dispose(); t.image = c; t.needsUpdate = true;
}
/** Faz uma lista de coisas demoradas sem travar a tela: trabalha até `fatia` ms, deixa o navegador respirar e segue. `segue()` falso desiste. */
export async function aosPoucos(lista, faz, { fatia = 12, aoAndar = null, segue = () => true } = {}) {
  let t = performance.now(); for (let i = 0; i < lista.length; i++) { if (!segue()) return false; await faz(lista[i], i); if (aoAndar) aoAndar(i + 1, lista.length); if (performance.now() - t > fatia) { await new Promise((ok) => { const r = setTimeout(ok, 60); requestAnimationFrame(() => { clearTimeout(r); setTimeout(ok); }); }); t = performance.now(); } } return segue();
}
