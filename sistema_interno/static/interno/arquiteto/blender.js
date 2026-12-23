/* ======================================================================
   O PACOTE DO BLENDER: o projeto inteiro em 3D (.glb) com as câmeras, as
   luzes e a rota do passeio, mais o programa que monta tudo sozinho no
   Blender do computador e tira as fotos realistas e o filme.

   É o MESMO desenho da tela (cena.js) e a MESMA rota do passeio
   (passeio.js): o que sai do Blender confere com o projeto aprovado.
   ====================================================================== */
import { prepararSala } from "./motor.js";
import { deOndeSeVe, rotaDoPasseio, sequencia } from "./passeio.js";
import { nomeDeArquivo } from "./ui.js";

const n3 = (v) => Math.round(v * 1000) / 1000;
const RAD = Math.PI / 180;

/* ------------------------------------------------ o .zip (sem compressão: a foto e o .glb já vêm comprimidos) */
let tabela = null;
export function crc32(b) { if (!tabela) tabela = Uint32Array.from({ length: 256 }, (_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1; return n >>> 0; }); let c = 0xffffffff; for (let i = 0; i < b.length; i++) c = tabela[(c ^ b[i]) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; }
/** arquivos: [{ nome, bytes }] -> Uint8Array de um .zip que qualquer sistema abre. */
export function zipar(arquivos, quando = new Date()) {
  const cod = new TextEncoder(), partes = [], indice = [], hora = (quando.getHours() << 11) | (quando.getMinutes() << 5) | (quando.getSeconds() >> 1), dia = ((quando.getFullYear() - 1980) << 9) | ((quando.getMonth() + 1) << 5) | quando.getDate(); let pos = 0;
  const junta = (campos) => { const b = new Uint8Array(campos.reduce((a, [t]) => a + t, 0)), v = new DataView(b.buffer); let i = 0; for (const [t, x] of campos) { if (t === 4) v.setUint32(i, x, true); else v.setUint16(i, x, true); i += t; } return b; };
  for (const { nome, bytes } of arquivos) {
    const q = cod.encode(nome), soma = crc32(bytes), comum = [[2, 20], [2, 0x0800], [2, 0], [2, hora], [2, dia], [4, soma], [4, bytes.length], [4, bytes.length], [2, q.length], [2, 0]];
    const cab = junta([[4, 0x04034b50], ...comum]); indice.push(junta([[4, 0x02014b50], [2, 20], ...comum, [2, 0], [2, 0], [2, 0], [4, 0], [4, pos]]), q); partes.push(cab, q, bytes); pos += cab.length + q.length + bytes.length;
  }
  const tam = indice.reduce((a, b) => a + b.length, 0), todas = [...partes, ...indice, junta([[4, 0x06054b50], [2, 0], [2, 0], [2, arquivos.length], [2, arquivos.length], [4, tam], [4, pos], [2, 0]])], fim = new Uint8Array(pos + tam + 22); let i = 0; for (const b of todas) { fim.set(b, i); i += b.length; } return fim;
}

/* ------------------------------------------------ as câmeras e a rota */
const ABERTURA = 40;
/** A distância em que todos os pontos cabem numa foto 16:9 (a da tela depende dos painéis abertos; esta não). */
function distancia(pontos, alvo, giro, inclinacao, folga) { const ty = Math.tan((ABERTURA / 2) * RAD) / folga, tx = (ty * 16) / 9, sg = Math.sin(giro), cg = Math.cos(giro), si = Math.sin(inclinacao), ci = Math.cos(inclinacao); let D = 1; for (const [px, py, pz] of pontos) { const x = px - alvo.x, y = py - alvo.y, z = pz - alvo.z, u = x * cg - z * sg, f = x * sg + z * cg, w = f * ci + y * si, v = y * ci - f * si; D = Math.max(D, Math.abs(u) / tx + w, Math.abs(v) / ty + w); } return D; }
/** A foto de fora com a sala no meio do quadro e do maior tamanho que cabe: a perspectiva puxa o canto de perto para baixo, então a mira sobe ou desce até sobrar igual dos dois lados. */
function enquadrar(pontos, meio, giro, inclinacao, folga) {
  const sg = Math.sin(giro), cg = Math.cos(giro), si = Math.sin(inclinacao), ci = Math.cos(inclinacao); let alvo = { ...meio }, D = distancia(pontos, alvo, giro, inclinacao, folga);
  for (let n = 0; n < 6; n++) { let u0 = 1e9, u1 = -1e9, v0 = 1e9, v1 = -1e9; for (const [px, py, pz] of pontos) { const x = px - alvo.x, y = py - alvo.y, z = pz - alvo.z, f = x * sg + z * cg, w = D - (f * ci + y * si), u = (x * cg - z * sg) / w, v = (y * ci - f * si) / w; u0 = Math.min(u0, u); u1 = Math.max(u1, u); v0 = Math.min(v0, v); v1 = Math.max(v1, v); } const du = ((u0 + u1) / 2) * D, dv = ((v0 + v1) / 2) * D; alvo = { x: alvo.x + cg * du - sg * si * dv, y: alvo.y + ci * dv, z: alvo.z - sg * du - cg * si * dv }; D = distancia(pontos, alvo, giro, inclinacao, folga); }
  return { alvo, D };
}
/** O que o Blender precisa saber além das formas: { nome, sala, luz, cameras: [{ nome, de, para, abertura, fora }], passeio: { fps, quadros: [[x, y, z, ax, ay, az]] } } em metros, y para cima. */
export function cenasDe(E) {
  const s = prepararSala(E.doc.espaco), cantos = s.contorno.flatMap(([x, z]) => [[x, 0, z], [x, s.pe * 0.85, z]]), meio = { x: (s.x0 + s.x1) / 2, y: s.pe * 0.22, z: (s.z0 + s.z1) / 2 }, olho = 1.55;
  const deFora = (nome, giro, inclinacao) => { const { alvo, D: d } = enquadrar(cantos, meio, giro, inclinacao, 1.08), c = Math.cos(inclinacao); return { nome, de: [alvo.x + d * Math.sin(giro) * c, alvo.y + d * Math.sin(inclinacao), alvo.z + d * Math.cos(giro) * c].map(n3), para: [alvo.x, alvo.y, alvo.z].map(n3), abertura: ABERTURA, fora: true }; };
  const cameras = [deFora("de frente", 0, 0.42), deFora("canto direito", 0.62, 0.5), deFora("canto esquerdo", -0.62, 0.5), deFora("do alto", 0.001, 1.15)], porta = s.portas[0];
  if (porta) cameras.push({ nome: "quem chega", de: [porta.meio[0] + porta.lado.n[0] * 0.2, olho, porta.meio[1] + porta.lado.n[1] * 0.2] /* um passo para dentro: o batente não tapa a foto */.map(n3), para: [meio.x, 1.25, meio.z].map(n3), abertura: 62, fora: false });
  const grandes = sequencia(E.doc, E.catalogo).map(E.objeto).filter((o) => o && o.tipo !== "peca").sort((a, b) => (b.tipo === "area") - (a.tipo === "area") || b.w * b.h - a.w * a.h).slice(0, 5);
  for (const o of grandes) { const v = deOndeSeVe(o, E.doc, E.catalogo, o.tipo === "area" ? Math.min(5, Math.max(1.8, o.w * 0.55)) : 1.8, olho); if (v) cameras.push({ nome: E.nome(o), de: [v.x, olho, v.z].map(n3), para: v.alvo.map(n3), abertura: 58, fora: false }); }
  const rota = E.doc.objetos.length ? rotaDoPasseio(E.doc, E.catalogo, { maximo: 9, pausa: 1.3 }) : { quadros: [], fps: 30 };
  return { versao: 1, nome: E.dados.nome, sala: { contorno: s.contorno, pe: s.pe, area: n3(s.area || 0) }, cameras, passeio: { fps: rota.fps, passo: 3, quadros: rota.quadros.filter((_, i) => i % 3 === 0).map((q) => [q.x, q.y ?? olho, q.z, ...q.alvo].map(n3)) } };
}

/* ------------------------------------------------ as formas */
/** A cena pronta para sair: sem o que é só da tela (contornos, clarões de mentira, o fio das paredes), com nome em cada coisa. */
export function cenaParaFora(E) {
  const T = E.libs.T, raiz = new T.Group(), sala = E.cena.desenharSala(E.doc); raiz.name = "Projeto"; sala.name = "Sala"; raiz.add(sala);
  for (const o of E.doc.objetos) { const g = E.cena.desenharObjeto(o, E.doc, E.catalogo, { cru: true }), pronto = [...E.palco.mundo.children].find((q) => q.userData.id === o.id && q.userData.glb); const q = pronto ? pronto.clone(true) : g; E.cena.posicionar(q, o); q.name = E.nome(o); raiz.add(q); }
  const fora = []; let paredes = 0;
  raiz.traverse((m) => {
    if (m.userData.brilho || (m.isMesh && m.material.blending === T.AdditiveBlending) || m.isSprite || m.isLine || m.userData.aviso || (m.isMesh && m.userData.fachada)) { fora.push(m); return; } if (!m.isMesh) return;
    if (m.userData.parede !== undefined || (m.userData.adesivo || {}).onde === "parede") m.name = `parede ${++paredes}`; /* só existem de dentro: de fora não tapam a sala nem ficam flutuando */ else if (m.name === "teto" || m.name === "piso") m.name = m.name; if (!m.userData.vida) m.userData = {};
  });
  fora.forEach((m) => m.parent && m.parent.remove(m)); raiz.updateMatrixWorld(true); return raiz;
}
/** O movimento das coisas (vida.js) em trilhas que o Blender entende: o que gira, balança, sobe e pulsa. As bolinhas vão no instante da foto. */
export function trilhasDe(T, raiz, segundos) {
  const trilhas = [], q = new T.Quaternion(), b = new T.Quaternion(), eixos = { x: new T.Vector3(1, 0, 0), y: new T.Vector3(0, 1, 0), z: new T.Vector3(0, 0, 1) }; let n = 0;
  raiz.traverse((g) => {
    const v = g.userData.vida; if (!v || !v.base || !["gira", "balanca", "sobe", "pulsa"].includes(v.t)) return; g.name = `${g.name || "movimento"} ${++n}`.replace(/[\s.[\]:/]+/g, "_");
    const passo = v.t === "gira" ? 15 / Math.max(0.2, Math.abs(v.rpm || 4)) : (v.seg || 4) / 8, tempos = [], valores = []; for (let t = 0; t <= segundos + passo && tempos.length < 900; t += passo) { tempos.push(t); const o = Math.sin(Math.PI * 2 * (t / (v.seg || 4) + (v.fase || 0)));
      if (v.t === "gira" || v.t === "balanca") { q.setFromAxisAngle(eixos[v.eixo] || eixos.y, v.t === "gira" ? ((v.rpm || 4) / 60) * Math.PI * 2 * t : ((v.graus || 4) * Math.PI) / 180 * o); valores.push(...b.fromArray(v.base.q).multiply(q).toArray()); } else if (v.t === "sobe") valores.push(v.base.p[0], v.base.p[1] + (v.m || 0.05) * o, v.base.p[2]); else { const k = 1 + (v.k || 0.05) * (0.5 + 0.5 * o); valores.push(v.base.s[0] * k, v.base.s[1] * k, v.base.s[2] * k); } }
    trilhas.push(v.t === "sobe" ? new T.VectorKeyframeTrack(g.name + ".position", tempos, valores) : v.t === "pulsa" ? new T.VectorKeyframeTrack(g.name + ".scale", tempos, valores) : new T.QuaternionKeyframeTrack(g.name + ".quaternion", tempos, valores));
  });
  return trilhas.length ? [new T.AnimationClip("Movimento", -1, trilhas)] : [];
}
/** O projeto num .glb (Uint8Array), com as mesmas cores, texturas e medidas da tela. */
export async function glbDoProjeto(E, segundos = 60) {
  const { GLTFExporter } = await import(E.libs.pasta + "GLTFExporter.js"), raiz = cenaParaFora(E), animations = trilhasDe(E.libs.T, raiz, segundos), sai = new GLTFExporter(); raiz.traverse((m) => { m.userData = {}; }); const b = await sai.parseAsync(raiz, { binary: true, animations, onlyVisible: true, maxTextureSize: 2048, includeCustomExtensions: false }); return new Uint8Array(b);
}
/** O .zip que a pessoa baixa: abrir, dois cliques, e o Blender faz o resto. */
export async function pacoteDoBlender(E, aoAndar = () => {}) {
  const cod = new TextEncoder(), pega = async (n) => { const r = await fetch(new URL("./blender/" + n + new URL(import.meta.url).search, import.meta.url)); if (!r.ok) throw new Error("o programa do Blender não veio do servidor"); return new Uint8Array(await r.arrayBuffer()); };
  aoAndar("Juntando as câmeras e o passeio…"); await new Promise((r) => setTimeout(r, 30)); const cenas = cenasDe(E); aoAndar("Montando o projeto em 3D…"); await new Promise((r) => setTimeout(r, 30)); const glb = await glbDoProjeto(E, Math.max(20, (cenas.passeio.quadros.length * cenas.passeio.passo) / cenas.passeio.fps)); aoAndar("Fechando o pacote…");
  const [py, bat, sh, leia] = await Promise.all(["montar_no_blender.py", "abrir-no-windows.bat", "abrir-no-mac-e-linux.command", "LEIA-ME.txt"].map(pega));
  return { nome: `${nomeDeArquivo(E.dados.nome)}-blender.zip`, bytes: zipar([{ nome: "projeto.glb", bytes: glb }, { nome: "cenas.json", bytes: cod.encode(JSON.stringify(cenas)) }, { nome: "montar_no_blender.py", bytes: py }, { nome: "Abrir no Blender.bat", bytes: bat }, { nome: "abrir-no-mac-e-linux.command", bytes: sh }, { nome: "LEIA-ME.txt", bytes: leia }]), cameras: cenas.cameras.length, quadros: cenas.passeio.quadros.length };
}
