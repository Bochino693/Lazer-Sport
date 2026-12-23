/* ======================================================================
   A PLANTA EM QUADRADOS, na tela: a pessoa pinta como o cliente desenhou, ou
   envia a foto e só diz o que é cada cor. As contas são do esboco.js (o que
   vira brinquedo) e do esboco-foto.js (a grade e as cores da foto).

     abrirEsboco(E, g, { aoUsar, gerar, trocarSala, plantaVale })
   ====================================================================== */
import * as M from "./motor.js";
import { BLOCOS_DO_PARQUE } from "./parque.js";
import { problemasDaPlanta } from "./parque-planta.js";
import { GRUPOS, LEGENDA, MODULO, TAMANHO, blocosDoEsboco, casaEm, chaveDoNome, daLegenda, esbocoDosBlocos, limparEsboco, novoEsboco, reamostrar, redimensionar, salaDoEsboco } from "./esboco.js";
import { acharGrade, esbocoDasCores, lerCores } from "./esboco-foto.js";
import { el, icone, botao, campoMedida, campoTexto, fichas, janela, avisar } from "./ui.js";

const br = (v) => String(Math.round(v * 100) / 100).replace(".", ","), VIRA = { frente: "bi-arrow-down", tras: "bi-arrow-up", esq: "bi-arrow-left", dir: "bi-arrow-right" };
/** A letra que se lê em cima da cor: clara no escuro, escura no claro. */
const tinta = (hex) => { const n = parseInt(hex.slice(1), 16); return (((n >> 16) & 255) * 299 + ((n >> 8) & 255) * 587 + (n & 255) * 114) / 1000 > 150 ? "escura" : "clara"; };
const copia = (e) => ({ ...e, casas: e.casas.slice(), nomes: { ...e.nomes } });

async function lerImagem(arq) { const b = await createImageBitmap(arq, { imageOrientation: "from-image" }), k = Math.min(1, 900 / Math.max(b.width, b.height)), c = document.createElement("canvas"); c.width = Math.round(b.width * k); c.height = Math.round(b.height * k); const x = c.getContext("2d", { willReadFrequently: true }); x.fillStyle = "white"; x.fillRect(0, 0, c.width, c.height); x.drawImage(b, 0, 0, c.width, c.height); return { data: x.getImageData(0, 0, c.width, c.height).data, w: c.width, h: c.height }; }

export function abrirEsboco(E, g, { aoUsar, gerar, trocarSala, plantaVale }) {
  const s = E.sala(), parque = E.doc.objetos.find((o) => o.area === "parque" && (o.blocos || []).length > 1), cabeN = (v) => Math.max(TAMANHO.min, Math.min(TAMANHO.max, Math.floor((v + 0.05) / MODULO)));
  let esb = limparEsboco(g.esboco) || (parque && limparEsboco(esbocoDosBlocos(parque))) || novoEsboco(Math.max(4, cabeN(s.x1 - s.x0)), Math.max(3, cabeN(s.z1 - s.z0))), chave = "camas", modo = "retangulo", modulo = MODULO, foto = null, corEm = -1, sala = "", escolhi = false, lendo = false, cursor = [0, 0]; const volta = [];
  const j = janela(E.raiz, { titulo: "Planta em quadrados", sub: "Pinte como o cliente desenhou, ou envie a foto da planta. As 3 ideias saem em cima dela.", classe: "aq-janela--larga aq-janela--esboco", aoFechar: () => { if (foto) URL.revokeObjectURL(foto.url); } });
  const topo = el("div", { class: "aq-esb-topo" }), lado = el("div", { class: "aq-esb-lado" }), mesa = el("div", { class: "aq-esb-mesa" }), recado = el("div", { class: "aq-esb-recado", "aria-live": "polite" }); j.corpo.append(topo, el("div", { class: "aq-esb-corpo" }, lado, el("div", { class: "aq-esb-meio" }, mesa, recado)));
  const guarda = () => { volta.push(copia(esb)); if (volta.length > 60) volta.shift(); }, tudo = () => { pintarTopo(); pintarLado(); pintarMesa(); pintarPe(); pintarRecado(); };
  /** O desenho já na malha do parque, que é o que vai para o projeto. */
  const final = () => reamostrar(esb, modulo);

  /* ---------------------------------------------- em cima: a foto, o tamanho e o desfazer */
  function pintarTopo() {
    const casas = (rotulo, c, outro) => campoMedida({ rotulo, valor: esb[c], min: TAMANHO.min, max: TAMANHO.max, passo: 1, casas: 0, unidade: "", aoMudar: (v) => { guarda(); esb = redimensionar(esb, c === "nx" ? v : outro(), c === "nz" ? v : outro()); foto = foto && { ...foto, lido: null }; corEm = -1; tudo(); } });
    topo.replaceChildren(botao({ icone: "bi-image", texto: foto ? "Outra foto" : "Enviar a foto", classe: foto ? "" : "aq-botao--ok", aoClicar: pedirFoto }), el("div", { class: "aq-esb-medidas" }, casas("Colunas", "nx", () => esb.nz), casas("Fileiras", "nz", () => esb.nx), campoMedida({ rotulo: "Lado do quadrado", valor: modulo, min: 0.5, max: 6, passo: 0.5, aoMudar: (v) => { modulo = v; tudo(); } })),
      el("div", { class: "aq-esb-acoes" }, botao({ icone: "bi-arrow-counterclockwise", texto: "Desfazer", desligado: !volta.length, aoClicar: () => { esb = volta.pop(); tudo(); } }), botao({ icone: "bi-eraser", texto: "Limpar", titulo: "Deixar tudo como passarela", aoClicar: () => { guarda(); esb = novoEsboco(esb.nx, esb.nz); tudo(); } })));
  }

  /* ---------------------------------------------- do lado: o que se pinta (ou o que é cada cor da foto) */
  function pintarLado() {
    const cores = foto && foto.lido ? foto.lido.cores : [], escolher = (k) => { if (corEm >= 0) { guarda(); foto.chaves[corEm] = k; const nomes = esb.nomes; esb = { ...esbocoDasCores(foto.lido, foto.chaves, esb.nx, esb.nz), nomes }; corEm = cores.findIndex((_, i) => i > corEm && !foto.visto.has(i)); if (corEm >= 0) foto.visto.add(corEm); tudo(); return; } chave = k; if (modo === "nome") modo = "retangulo"; pintarLado(); };
    lado.replaceChildren(...[
      foto ? el("section", { class: "aq-esb-foto" }, el("button", { type: "button", title: "Ver a foto grande", on: { click: () => { const v = janela(E.raiz, { titulo: "A foto da planta", classe: "aq-janela--larga" }); v.corpo.append(el("img", { class: "aq-esb-grande", src: foto.url, alt: "A planta que o cliente mandou" })); v.pe.append(botao({ texto: "Pronto", classe: "aq-botao--ok", aoClicar: v.fechar })); } } }, el("img", { src: foto.url, alt: "A planta que o cliente mandou" })), E.dados.tem_ia ? el("div", {}, botao({ icone: lendo ? "bi-hourglass-split" : "bi-stars", texto: lendo ? "Lendo os nomes…" : "Ler os nomes da foto", desligado: lendo, aoClicar: comIA }), el("p", { class: "aq-mini", text: "A foto vai para a inteligência artificial e não fica guardada." })) : null) : null,
      cores.length ? el("section", {}, el("h5", { text: "O que é cada cor da foto" }), el("p", { class: "aq-mini", text: corEm >= 0 ? "Escolha na lista abaixo o que é a cor marcada." : "Toque numa cor para mudar o que ela é." }), el("div", { class: "aq-esb-cores" }, cores.map((c, i) => el("button", { type: "button", "aria-pressed": String(i === corEm), on: { click: () => { corEm = i === corEm ? -1 : i; pintarLado(); } } }, el("i", { estilo: { background: `rgb(${c.rgb.join(",")})` } }), el("span", {}, el("strong", { text: daLegenda(foto.chaves[i]).nome }), el("small", { text: `${c.casas} ${c.casas === 1 ? "quadrado" : "quadrados"}` })))))) : null,
      cores.length ? null : el("section", {}, fichas({ classe: "aq-esb-modos", rotulo: "Como pintar", opcoes: [{ v: "retangulo", nome: "Arrastar", icone: "bi-bounding-box", titulo: "Arraste de um canto ao outro" }, { v: "pincel", nome: "Pincel", icone: "bi-brush" }, { v: "nome", nome: "Nome", icone: "bi-fonts", titulo: "Escrever um nome no quadrado" }], valor: modo, aoMudar: (v) => { modo = v; } })),
      ...Object.entries(GRUPOS).map(([k, nome]) => el("section", {}, el("h5", { text: nome }), el("div", { class: "aq-esb-paleta" }, LEGENDA.filter((l) => l.grupo === k).map((l) => el("button", { type: "button", title: l.sub || null, dados: { k: l.k }, "aria-pressed": String(corEm >= 0 ? foto.chaves[corEm] === l.k : chave === l.k), on: { click: () => escolher(l.k) } }, el("i", { estilo: { background: l.cor } }), el("span", { text: l.nome })))))) ].filter(Boolean));
  }

  /* ---------------------------------------------- a mesa: os quadrados e, por cima, o que eles viram */
  function pintarMesa() {
    const e = esb, justo = Math.abs(modulo - MODULO) < 0.31, blocos = justo ? blocosDoEsboco(e).blocos : []; mesa.style.setProperty("--nx", e.nx); mesa.style.setProperty("--nz", e.nz);
    const grade = el("div", { class: "aq-esb-grade", role: "application", tabindex: "0", "aria-label": `Planta de ${e.nx} colunas por ${e.nz} fileiras. Setas andam, espaço pinta.` }, e.casas.map((k, i) => el("i", { dados: { i }, estilo: { background: daLegenda(k).cor } })));
    const nomes = el("div", { class: "aq-esb-nomes", "aria-hidden": "true" }, blocos.filter((b) => b.t !== "vao").map((b) => { const B = BLOCOS_DO_PARQUE[b.t], cor = daLegenda(b.t === "pulo" ? `pulo:${b.nivel}` : e.casas[b.z * e.nx + b.x]).cor; return el("span", { dados: { tinta: tinta(cor), um: b.w === 1 ? "1" : "" }, estilo: { "grid-area": `${b.z + 1} / ${b.x + 1} / span ${b.d} / span ${b.w}` } }, icone(b.t === "entrada" || ["rampa", "pulo", "tobespuma", "escorrega"].includes(b.t) ? VIRA[b.vira] || B.icone : B.icone), el("b", { text: b.rotulo || B.nome })); }), ...(justo ? [] : Object.entries(e.nomes).map(([c, t]) => { const [x, z] = c.split("|").map(Number); return el("span", { dados: { tinta: tinta(daLegenda(e.casas[z * e.nx + x]).cor), um: "1" }, estilo: { "grid-area": `${z + 1} / ${x + 1}` } }, el("b", { text: t })); })));
    mesa.replaceChildren(el("div", { class: "aq-esb-letras", "aria-hidden": "true" }, Array.from({ length: e.nx }, (_, x) => el("span", { text: String.fromCharCode(65 + x) }))), el("div", { class: "aq-esb-numeros", "aria-hidden": "true" }, Array.from({ length: e.nz }, (_, z) => el("span", { text: String(z + 1) }))), el("div", { class: "aq-esb-tela" }, grade, nomes)); ligar(grade);
  }
  function ligar(grade) {
    let ini = null, fim = null; const casas = grade.children, onde = (ev) => { const r = grade.getBoundingClientRect(), x = Math.floor(((ev.clientX - r.left) / r.width) * esb.nx), z = Math.floor(((ev.clientY - r.top) / r.height) * esb.nz); return [Math.max(0, Math.min(esb.nx - 1, x)), Math.max(0, Math.min(esb.nz - 1, z))]; }, cor = () => daLegenda(chave).cor;
    const por = (x, z) => { esb.casas[z * esb.nx + x] = chave; delete esb.nomes[`${x}|${z}`]; casas[z * esb.nx + x].style.background = cor(); }, moldura = () => { const [a, b, c, d] = [Math.min(ini[0], fim[0]), Math.max(ini[0], fim[0]), Math.min(ini[1], fim[1]), Math.max(ini[1], fim[1])]; [...casas].forEach((q, i) => { const x = i % esb.nx, z = Math.floor(i / esb.nx), dentro = x >= a && x <= b && z >= c && z <= d; q.style.background = dentro ? cor() : daLegenda(esb.casas[i]).cor; q.dataset.vai = dentro ? "1" : ""; }); };
    grade.addEventListener("pointerdown", (ev) => { if (ev.button) return; ev.preventDefault(); grade.focus({ preventScroll: true }); const p = onde(ev); if (modo === "nome") { darNome(...p); return; } guarda(); corEm = -1; ini = fim = p; grade.setPointerCapture(ev.pointerId); if (modo === "pincel") por(...p); else moldura(); });
    grade.addEventListener("pointermove", (ev) => { if (!ini) return; const p = onde(ev); if (p[0] === fim[0] && p[1] === fim[1]) return; fim = p; if (modo === "pincel") por(...p); else moldura(); });
    const solta = (ev) => { if (!ini) return; if (ev.type === "pointercancel") { esb = volta.pop(); ini = null; tudo(); return; } if (modo !== "pincel") for (let z = Math.min(ini[1], fim[1]); z <= Math.max(ini[1], fim[1]); z++) for (let x = Math.min(ini[0], fim[0]); x <= Math.max(ini[0], fim[0]); x++) por(x, z); ini = null; if (foto) foto.lido = null; tudo(); }; grade.addEventListener("pointerup", solta); grade.addEventListener("pointercancel", solta);
    const marca = () => { [...casas].forEach((q, i) => { q.dataset.cursor = i === cursor[1] * esb.nx + cursor[0] && document.activeElement === grade && grade.matches(":focus-visible") ? "1" : ""; }); }; cursor = [Math.min(cursor[0], esb.nx - 1), Math.min(cursor[1], esb.nz - 1)]; grade.addEventListener("focus", marca); grade.addEventListener("blur", marca);
    grade.addEventListener("keydown", (ev) => { const a = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[ev.key]; if (a) { ev.preventDefault(); ev.stopPropagation(); cursor = [Math.max(0, Math.min(esb.nx - 1, cursor[0] + a[0])), Math.max(0, Math.min(esb.nz - 1, cursor[1] + a[1]))]; marca(); } else if (ev.key === " " || ev.key === "Enter") { ev.preventDefault(); ev.stopPropagation(); if (modo === "nome") { darNome(...cursor); return; } guarda(); por(...cursor); tudo(); mesa.querySelector(".aq-esb-grade").focus(); } });
  }
  function darNome(x, z) {
    const c = `${x}|${z}`, v = janela(E.raiz, { titulo: `Quadrado ${casaEm(x, z)}`, sub: "O nome que o cliente escreveu nele." }), campo = campoTexto({ rotulo: "Nome", valor: esb.nomes[c] || "", limite: 40, dica: "Ex.: Escorregador 1" }), pronto = () => { const t = campo.campo.value.trim(); guarda(); const k = chaveDoNome(t); if (t) { esb.nomes[c] = t; if (k !== null) esb.casas[z * esb.nx + x] = k; } else delete esb.nomes[c]; v.fechar(); tudo(); };
    campo.campo.addEventListener("keydown", (ev) => { if (ev.key === "Enter") { ev.preventDefault(); pronto(); } }); v.corpo.append(campo, el("p", { class: "aq-mini", text: "Se eu conhecer o brinquedo pelo nome, já pinto o quadrado com ele." })); v.pe.append(botao({ texto: "Pronto", classe: "aq-botao--ok", aoClicar: pronto })); campo.campo.focus();
  }

  /* ---------------------------------------------- o que precisa de atenção */
  function pintarRecado() {
    const f = final(), { blocos, avisos } = blocosDoEsboco(f), r = problemasDaPlanta(blocos, f.nx, f.nz), l = [...new Set([...avisos, ...r.erros.filter((t) => !(t.startsWith("Falta a entrada") && avisos.some((a) => a.includes("não tem entrada"))))])], justo = f === esb, raso = sala === "agora" && s.z1 - s.z0 - f.nz * MODULO < 1.5; recado.replaceChildren(...[
      el("p", { class: "aq-esb-tamanho" }, el("strong", { text: `${br(f.nx * MODULO)} × ${br(f.nz * MODULO)} m` }), ` · ${br(f.nx * f.nz * MODULO * MODULO)} m²`, justo ? "" : `. O parque é montado em módulos de 2 m: eu passo a planta para ${f.nx} × ${f.nz} módulos.`),
      raso ? el("p", { class: "aq-esb-raso" }, icone("bi-door-open"), "Na sala de agora não sobra 1,50 m na frente do parque: a porta pode ficar tapada.") : null,
      l.length ? el("ul", {}, l.slice(0, 5).map((t) => el("li", {}, icone("bi-exclamation-triangle"), el("span", { text: t }))), l.length > 5 ? el("li", { text: `e mais ${l.length - 5}` }) : null) : el("p", { class: "aq-esb-ok" }, icone("bi-check-circle-fill"), "Tudo se liga: dá para chegar em cada atração.")].filter(Boolean));
  }
  function pintarPe() {
    const f = final(), W = f.nx * MODULO, D = f.nz * MODULO, cabe = (Math.max(W, D) <= Math.max(s.x1 - s.x0, s.z1 - s.z0) + 0.02 && Math.min(W, D) <= Math.min(s.x1 - s.x0, s.z1 - s.z0) + 0.02), ops = [{ v: "planta", nome: "Sala do tamanho da planta" }, { v: "frente", nome: "Com 3 m livres na entrada" }, ...(cabe ? [{ v: "agora", nome: `A sala de agora (${br(s.x1 - s.x0)} × ${br(s.z1 - s.z0)} m)` }] : [])]; const folga = s.z1 - s.z0 - D >= 1.5; if (!escolhi || (sala === "agora" && !cabe)) sala = cabe && (folga || E.doc.objetos.length) ? "agora" : "planta"; const nada = f.casas.every((k) => k === "-" || k === "" || k === "entrada");
    j.pe.replaceChildren(fichas({ classe: "aq-esb-salas", rotulo: "Em que sala", opcoes: ops, valor: sala, aoMudar: (v) => { sala = v; escolhi = true; pintarRecado(); } }), botao({ texto: "Usar esta planta", classe: "aq-botao--ok", desligado: nada, aoClicar: () => usar(false) }), botao({ texto: "Usar e gerar 3 ideias", icone: "bi-stars", classe: "aq-botao--magico", desligado: nada, aoClicar: () => usar(true) }));
  }
  function usar(ideias) {
    const f = limparEsboco(final()); g.esboco = f; if (!plantaVale(g)) { g.modelo = "parque"; delete g.pesos; } if (sala !== "agora") trocarSala(E, salaDoEsboco(f, blocosDoEsboco(f).blocos, M.salaRetangular, { pe: s.pe, frente: sala === "frente" ? 3 : 0 }).espaco); j.fechar(); aoUsar(); if (ideias) gerar(); else avisar("sucesso", "Planta em uso", "As próximas ideias saem em cima dela.");
  }

  /* ---------------------------------------------- a foto da planta */
  function pedirFoto() { const c = el("input", { type: "file", accept: "image/*" }); c.addEventListener("change", () => { if (c.files[0]) abrirFoto(c.files[0]); }); c.click(); }
  async function abrirFoto(arq) {
    let img; try { img = await lerImagem(arq); } catch { avisar("erro", "A imagem não abriu", "Mande em JPG ou PNG."); return; } if (foto) URL.revokeObjectURL(foto.url); foto = { arq, url: URL.createObjectURL(arq), lido: null, chaves: [], visto: new Set() }; const q = acharGrade(img);
    if (q && q.certeza > 0.55 && q.nx <= TAMANHO.max && q.nz <= TAMANHO.max) { guarda(); const lido = lerCores(img, q); foto = { ...foto, lido, chaves: lido.cores.map((c) => c.chave) }; esb = esbocoDasCores(lido, foto.chaves, q.nx, q.nz); if (!E.dados.tem_ia) { corEm = 0; foto.visto.add(0); } avisar("sucesso", `Achei ${q.nx} × ${q.nz} quadrados e ${lido.cores.length} cores`, E.dados.tem_ia ? "Confira o que é cada cor, ou peça para eu ler os nomes." : "Diga o que é cada cor; depois pinte por cima o que tem nome."); }
    else avisar("aviso", "Não achei os quadrados nesta foto", E.dados.tem_ia ? "Peça para eu ler os nomes, ou diga o número de colunas e fileiras e pinte olhando para ela." : "Diga o número de colunas e fileiras e pinte olhando para ela."); tudo();
  }
  async function comIA() {
    const eu = foto; lendo = true; pintarLado(); try { const r = await E.pedir("ler_esboco", { arquivo: eu.arq }); if (foto !== eu || !j.caixa.isConnected) return; const lido = limparEsboco(r.esboco); if (!lido) throw new Error("A planta voltou incompleta."); guarda(); esb = lido; foto = { ...eu, lido: null }; if (r.modulo) modulo = r.modulo; avisar("sucesso", `Li ${esb.nx} × ${esb.nz} quadrados`, (r.duvidas || [])[0] || "Confira antes de usar."); }
    catch (e) { avisar("aviso", "Não consegui ler os nomes", e.message); } finally { lendo = false; if (j.caixa.isConnected) tudo(); }
  }
  tudo();
}
