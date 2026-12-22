/* ======================================================================
   O MONTADOR DE BLOCOS: a planta do brinquedo em módulos, embaixo da tela,
   com o 3D ao vivo em cima. Cada bloco (campo, lojinha, piscina, ondas,
   túnel, tobogã...) é um retângulo que se arrasta, estica, vira e apaga;
   as camadas são o térreo, o andar de cima e o 2º andar (o parque e o mundo
   de bolinhas têm uma só). No mundo, a ponte acompanha os blocos altos que
   ela liga, e o que ficou solto lá em cima ganha o conserto de um toque.

     E.montar(id)   abre com a área `blocos` de id `id`

   A conta de tudo é de blocos.js: aqui só se mexe em o.blocos, o.nx, o.nz.
   ====================================================================== */
import * as B from "./blocos.js";
import { PROVAS_NINJA, NIVEIS_DO_PULO, VOLTA_DO_PARQUE } from "./parque.js";
import { MARES, NOMES_DOS_FEITIOS } from "./mundo.js";
import { metros, novaArea } from "./motor.js";
import { pecasDaArea } from "./estruturas.js";
import { ESPORTES, LOJAS_DA_VILA, NOMES_DAS_LOJAS, TEMAS } from "./casa.js";
import { melhorLugar, crescerPara, blocoNoPonto, comoElemento, comoLigar, nomeDoBloco, pintavel, pontesNoAr, religar, soltosNoAlto, sozinho, vidaDo } from "./elementos.js";
import { el, icone, botao, fichas, campoMedida, campoTexto, avisar, confirmar, janela, paleta } from "./ui.js";

const CAMADAS = [["0", "bi-layers", "Térreo"], ["1", "bi-layer-forward", "Em cima"], ["2", "bi-building-up", "2º andar"]], copiar = (o) => JSON.parse(JSON.stringify(o)), a3 = (v) => Math.round(v * 1000) / 1000;
const FUNDOS = { estadio: "Estádio", torcida: "Torcida", nenhum: "Só rede" }, SETAS = { frente: "bi-arrow-down", tras: "bi-arrow-up", esq: "bi-arrow-left", dir: "bi-arrow-right" };
/** A camada em que o bloco é mostrado por inteiro (2 = do chão ao topo, aparece em todas). */
const camadaDe = (b) => (B.BLOCOS[b.t].camada === 1 ? (b.n === 2 ? 2 : 1) : B.BLOCOS[b.t].camada === 2 ? 9 : 0);

export function criarMontador(E) {
  const { raiz, palco } = E; let caixa = null, id = "", camada = 0, marcado = null, relogio = 0, vistaDe = [0, 0], notas = [];
  const area = () => E.objeto(id), larguraDoModulo = (o) => B.moduloDe(o)[0], fundoDoModulo = (o) => B.moduloDe(o)[1], eParque = (o) => o.area === "parque", eMundo = (o) => o.area === "mundo", retrato = (o) => JSON.stringify([o.blocos, o.nx, o.nz, o.w, o.d]);
  /** Mexeu: o 3D acompanha na hora (com um respiro) e o projeto guarda um passo do desfazer. */
  function mexeu(ja, daPonte) {
    // a ponte acompanha: mexeu num bloco alto, ela se refaz entre os dois (a que a própria pessoa mexeu fica onde ela pôs)
    const eu = area(); if (eu && eMundo(eu)) { const escolhido = eu.blocos[marcado]; notas = daPonte ? [] : religar(eu, escolhido || null); if (notas.length) { marcado = escolhido ? eu.blocos.indexOf(escolhido) : null; if (marcado < 0) marcado = null; desenhar(); } }
    const vai = () => { relogio = 0; if (area()) { const antes = retrato(area()); E.mudou({ ids: [id] }); if (!area()) { fechar(); return; } if (retrato(area()) !== antes) { marcado = null; desenhar(); } recado(); if (caixa && (Math.abs(vistaDe[0] - (area().h || 3)) > 0.35 || Math.abs(vistaDe[1] - area().w) > 1.6)) olhar(); } }; clearTimeout(relogio); if (ja) vai(); else relogio = setTimeout(vai, 90);
  }
  function abrir(qual, bloco) {
    const o = E.objeto(qual); if (!o || !B.eDeBlocos(o.area)) return; if (caixa) fechar(); id = qual; if (!o.nx || !o.nz) B.ajustarMalha(o); if (!o.blocos) { o.blocos = B.comporArea(o.area, o.nx, o.nz, o.alto || 3.2, {}, o.semente || 1); mexeu(true); }
    camada = 0; marcado = null; notas = []; if (bloco && !B.eAberta(o.area)) camada = camadaDe(bloco) === 9 ? 0 : camadaDe(bloco); if (bloco && o.blocos.includes(bloco)) marcado = o.blocos.indexOf(bloco); raiz.classList.add("aq-montando"); caixa = el("section", { class: "aq-montador", "aria-label": "Montador de blocos" }); raiz.append(caixa); desenhar(); document.addEventListener("keydown", tecla, true); E.arrumarMargens(); E.focar(id); E.avisa("montou", id); setTimeout(() => { if (caixa) olhar(); }, 60);
  }
  /** De frente e um pouco de cima, com o brinquedo inteiro na parte livre da tela. */
  function olhar() { const o = area(); vistaDe = [o.h || 3, o.w]; const T = palco.T, r = ((o.r || 0) * Math.PI) / 180, s = Math.sin(r), c = Math.cos(r), pts = []; for (const x of [-o.w / 2, o.w / 2]) for (const z of [-o.d / 2, o.d / 2 + 0.6]) for (const y of [0, o.h || 3]) pts.push([o.x + x * c + z * s, y, o.z - x * s + z * c]); const alvo = new T.Vector3(o.x, (o.h || 3) * 0.42, o.z), giro = r + 0.42, inc = 0.42; palco.desfocar(); palco.irPara({ alvo, giro, inclinacao: inc, distancia: palco.distanciaPara(pts, alvo, giro, inc, 1.06) }, 500); }
  /** Um toque no 3D escolhe o bloco que está ali. */
  function tocar(qual, p) { const o = area(); if (!o || qual !== id) return; const b = blocoNoPonto(o, [p.x, p.y, p.z]); marcado = b ? o.blocos.indexOf(b) : null; if (b && camadaDe(b) !== 9) camada = camadaDe(b); desenhar(); const k = caixa.querySelector('.aq-mt-bloco[aria-pressed="true"]'); if (k) k.focus({ preventScroll: true }); }
  function fechar() { if (!caixa) return; if (relogio) mexeu(true); caixa.remove(); caixa = null; clearTimeout(relogio); raiz.classList.remove("aq-montando"); document.removeEventListener("keydown", tecla, true); E.arrumarMargens(); if (E.objeto(id)) { E.escolher(id); E.focar(id); } E.avisa("montou", null); }
  function tecla(e) {
    if (!caixa || /^(INPUT|TEXTAREA)$/.test(e.target.tagName) || raiz.querySelector(".aq-janela-fundo")) return; const l = area() && area().blocos, b = l && l[marcado]; const para = () => { e.preventDefault(); e.stopPropagation(); };
    if (e.key === "Escape") { para(); if (marcado !== null) { marcado = null; desenhar(); } else fechar(); return; }
    if ((e.ctrlKey || e.metaKey) && /^[zy]$/i.test(e.key)) { setTimeout(() => { if (caixa) { if (!area()) fechar(); else { marcado = null; desenhar(); } } }, 30); return; }
    if (!b) { if (e.key === "Delete" || e.key === "Backspace") para(); return; }
    if (e.key === "Delete" || e.key === "Backspace") { para(); apagar(); } const p = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key]; if (p) { para(); const n = { ...b, x: b.x + p[0], z: b.z + p[1] }; if (cabe(n, b)) { Object.assign(b, n); desenhar(); mexeu(false, B.BLOCOS[b.t].liga); } }
    if (/^r$/i.test(e.key)) { para(); if (B.BLOCOS[b.t].vira) virar(b, ["frente", "esq", "tras", "dir"][(["frente", "esq", "tras", "dir"].indexOf(b.vira || B.BLOCOS[b.t].padrao) + 1) % 4]); else trocarLados(b); }
  }
  const cabe = (n, eu) => { const o = area(); return B.cabeBloco(n, o.blocos.filter((q) => q !== eu), o.nx, o.nz); };
  const apagar = () => { const o = area(); o.blocos.splice(marcado, 1); marcado = null; desenhar(); mexeu(); };
  const virar = (b, v) => { b.vira = v; desenhar(); mexeu(); };
  function trocarLados(b) { const n = { ...b, w: b.d, d: b.w }; for (const [dx, dz] of [[0, 0], [-1, 0], [0, -1], [1, 0], [0, 1], [-2, 0], [0, -2]]) { const q = { ...n, x: n.x + dx, z: n.z + dz }; if (cabe(q, b)) { Object.assign(b, q); desenhar(); mexeu(); return; } } avisar("aviso", "Não cabe virado", "Abra espaço em volta e tente de novo."); }
  /** Põe um bloco no primeiro lugar livre (encolhe até o menor tamanho dele, se precisar). */
  function por(t) {
    const o = area(), M = B.BLOCOS[t], base = { t, ...(M.camada === 1 && camada === 2 ? { n: 2 } : {}), ...(M.vira ? { vira: M.padrao || "frente" } : {}), ...(t === "loja" ? { loja: LOJAS_DA_VILA[o.blocos.filter((b) => b.t === "loja").length % LOJAS_DA_VILA.length] } : {}) };
    const livre = melhorLugar(o, base, E.doc.espaco, E.doc.tema) || (M.camada === 0 || M.camada === 2 ? crescerPara(o, base, E.limites(o, "w")[1]) : null);
    if (!livre) { avisar("aviso", M.liga ? `${M.nome}: não há dois blocos altos de frente` : `${M.nome} não coube`, M.liga ? "Deixe dois blocos altos na mesma linha, com 2 a 6 módulos livres no meio." : "Tire um bloco, diminua o vizinho ou aumente o brinquedo."); return; }
    o.blocos.push(livre); marcado = o.blocos.length - 1; desenhar(); mexeu();
  }

  /* ------------------------------------------------ a tela */
  function desenhar() {
    const o = area(); if (!o || !caixa) return; const b = o.blocos[marcado] || null, r2 = caixa.querySelector(".aq-mt-blocos"), onde = r2 ? r2.scrollTop : 0;
    caixa.replaceChildren(topo(o), el("div", { class: "aq-mt-corpo" }, paletaDeBlocos(), planta(o), el("aside", { class: "aq-mt-lado" }, b ? doBloco(o, b) : doBrinquedo(o)))); const n = caixa.querySelector(".aq-mt-blocos"); if (n) n.scrollTop = onde; recado();
  }
  const medida = (o) => `${metros(o.w)} × ${metros(o.d)} m · ${o.nx} × ${o.nz} módulos`;
  function topo(o) {
    const cheias = [0, 1, 2].map((c) => o.blocos.filter((b) => camadaDe(b) === c).length);
    return el("header", {}, el("div", { class: "aq-mt-nome" }, el("strong", { text: eParque(o) ? "Montar o parque" : eMundo(o) ? "Montar o mundo" : "Montar o brinquedão" }), el("small", { text: medida(o) })),
      B.eAberta(o.area) ? el("p", { class: "aq-mt-dica", text: eParque(o) ? "Onde não houver bloco, é corredor." : `Onde não houver bloco, é ${MARES[o.base || ""].toLowerCase()}.` }) : fichas({ classe: "aq-mt-camadas", rotulo: "Andar", valor: String(camada), opcoes: CAMADAS.map(([v, ic, nome]) => ({ v, icone: ic, nome: nome + (cheias[v] ? ` · ${cheias[v]}` : "") })), aoMudar: (v) => { camada = +v; marcado = null; desenhar(); } }),
      el("div", { class: "aq-mt-acoes" }, botao({ icone: "bi-grid-1x2", texto: "Modelos", titulo: "Começar de um modelo pronto", aoClicar: modelos }), botao({ icone: "bi-shuffle", texto: "Outra ideia", titulo: "O sistema monta outro, nesta medida", aoClicar: sortear }), botao({ icone: "bi-symmetry-vertical", titulo: "Espelhar", classe: "aq-botao--icone", aoClicar: () => { o.blocos = B.espelhar(o.blocos, o.nx); marcado = null; desenhar(); mexeu(); } }), botao({ icone: "bi-arrow-counterclockwise", titulo: "Desfazer (Ctrl+Z)", classe: "aq-botao--icone", aoClicar: () => { E.desfazer(); if (!area()) fechar(); else { marcado = null; desenhar(); } } }), botao({ icone: "bi-check-lg", texto: "Pronto", classe: "aq-botao--ok", aoClicar: fechar })));
  }
  function paletaDeBlocos() {
    const l = Object.entries(B.blocosDa(area().area)).filter(([, m]) => (camada === 0 ? m.camada === 0 || m.camada === 2 : m.camada === 1 || (m.camada === 2 && camada === 1)));
    return el("div", { class: "aq-mt-blocos", role: "group", "aria-label": "Pôr um bloco" }, l.map(([t, m]) => el("button", { type: "button", title: `Pôr ${nomeDoBloco({ t })}${m.sub ? ": " + m.sub : ""}`, on: { click: () => por(t) } }, el("i", { class: "bi " + m.icone, estilo: { "--cor": m.cor } }), el("span", {}, m.nome, vidaDo({ t }) ? el("small", { text: vidaDo({ t }).nome }) : null), icone("bi-plus-lg"))));
  }
  function planta(o) {
    const folha = el("div", { class: "aq-mt-planta" }), grade = el("div", { class: "aq-mt-grade", estilo: { "--nx": o.nx, "--nz": o.nz, "--prop": larguraDoModulo(o) / fundoDoModulo(o) } }); folha.append(el("small", { class: "aq-mt-fundo", text: "fundo" }), grade, el("small", { class: "aq-mt-frente", text: "frente" }));
    grade.addEventListener("pointerdown", (e) => { if (e.target === grade && marcado !== null) { marcado = null; desenhar(); } });
    o.blocos.forEach((b, i) => { const c = camadaDe(b), vivo = c === camada || c === 9; grade.append(vivo ? bloco(o, b, i, grade) : el("span", { class: "aq-mt-sombra", estilo: lugar(b), title: B.BLOCOS[b.t].nome })); });
    // as sombras ficam atrás
    [...grade.children].filter((x) => x.classList.contains("aq-mt-sombra")).forEach((x) => grade.prepend(x)); return folha;
  }
  const lugar = (b) => ({ "--x": b.x, "--z": b.z, "--w": b.w, "--d": b.d, "--cor": B.BLOCOS[b.t].cor });
  function bloco(o, b, i, grade) {
    const m = B.BLOCOS[b.t], nome = b.t === "loja" ? NOMES_DAS_LOJAS[b.loja] || m.nome : m.nome, k = el("button", { type: "button", class: "aq-mt-bloco", "aria-pressed": String(i === marcado), "aria-label": nome, title: nome, estilo: lugar(b) }, icone(m.icone), el("span", { text: nome }), m.vira ? el("i", { class: "aq-mt-seta bi " + SETAS[b.vira || m.padrao || "frente"] }) : null);
    if (i === marcado && !(m.max && m.max[0] === m.min[0] && m.max[1] === m.min[1])) for (const lado of ["x", "z", "xz"]) k.append(el("i", { class: "aq-mt-puxa aq-mt-puxa--" + lado, dados: { lado } }));
    k.addEventListener("click", (e) => { if (e.detail === 0 && marcado !== i) { marcado = i; desenhar(); } });
    k.addEventListener("pointerdown", (e) => {
      e.preventDefault(); e.stopPropagation(); const cx = grade.clientWidth / o.nx, cz = grade.clientHeight / o.nz, puxa = e.target.dataset.lado, de = copiar(b), x0 = e.clientX, y0 = e.clientY; let bom = copiar(b), mexe = false; k.setPointerCapture(e.pointerId);
      const anda = (ev) => {
        const dx = (ev.clientX - x0) / cx, dz = (ev.clientY - y0) / cz; if (!mexe && Math.hypot(ev.clientX - x0, ev.clientY - y0) < 5) return; mexe = true; const n = { ...b, ...de };
        if (puxa) { const teto = m.max || [40, 40]; if (puxa.includes("x")) n.w = Math.max(1, Math.min(teto[0], o.nx - de.x, Math.round(de.w + dx))); if (puxa.includes("z")) n.d = Math.max(1, Math.min(teto[1], o.nz - de.z, Math.round(de.d + dz))); if (Math.max(n.w, n.d) < Math.max(...m.min) || Math.min(n.w, n.d) < Math.min(...m.min)) return; } else { n.x = Math.max(0, Math.min(o.nx - de.w, Math.round(de.x + dx))); n.z = Math.max(0, Math.min(o.nz - de.d, Math.round(de.z + dz))); }
        const ok = cabe(n, b); k.classList.toggle("aq-mt-bloco--nao", !ok); for (const [c, v] of Object.entries(lugar(n))) k.style.setProperty(c, v); if (ok) bom = n;
      };
      const solta = () => { k.removeEventListener("pointermove", anda); k.removeEventListener("pointerup", solta); k.removeEventListener("pointercancel", solta); marcado = i; if (mexe) { const mudou = ["x", "z", "w", "d"].some((c) => bom[c] !== de[c]); Object.assign(b, bom); if (k.classList.contains("aq-mt-bloco--nao")) avisar("aviso", "Aí já tem outro bloco", "Ele voltou para o último lugar livre."); if (mudou) { desenhar(); mexeu(false, m.liga); return; } } desenhar(); };
      k.addEventListener("pointermove", anda); k.addEventListener("pointerup", solta); k.addEventListener("pointercancel", solta);
    });
    return k;
  }
  /* ------------------------------------------------ o bloco escolhido */
  function doBloco(o, b) {
    const m = B.BLOCOS[b.t], c = [], dado = (k) => (v) => { if (v) b[k] = v; else delete b[k]; desenhar(); mexeu(); }, L = larguraDoModulo(o), P = fundoDoModulo(o);
    c.push(el("div", { class: "aq-mt-quem" }, el("i", { class: "bi " + m.icone, estilo: { "--cor": m.cor } }), el("div", {}, el("strong", { text: nomeDoBloco(b) }), el("small", { text: `${nomeDoBloco(b) !== m.nome && b.t !== "loja" ? m.nome + " · " : ""}${metros(b.w * L)} × ${metros(b.d * P)} m` })), m.vira ? null : botao({ icone: "bi-arrow-repeat", titulo: "Virar de lado (R)", classe: "aq-botao--icone", aoClicar: () => trocarLados(b), desligado: b.w === b.d }), botao({ icone: "bi-trash3", titulo: "Tirar este bloco (Delete)", classe: "aq-botao--icone aq-botao--perigo", aoClicar: apagar })),
      el("div", { class: "aq-linha" }, botao({ icone: "bi-box-arrow-up-right", texto: "Tirar para fora", titulo: "Vira um elemento solto na sala, na mesma medida", aoClicar: () => { const e = E.recolher(o, b); marcado = null; if (!e) return; if (area()) { fechar(); E.escolher(e.id); E.focar(e.id); } else fechar(); } }), botao({ icone: "bi-bookmark-plus", texto: "Guardar", titulo: "Guardar na coleção, para usar em outros projetos", aoClicar: () => E.guardarNaColecao([{ ...comoElemento(o, b), h: (pecasDaArea(comoElemento(o, b), E.doc.espaco, E.doc.tema) || {}).altura || o.h }]) })));
    if ((m.feitios || []).length > 1) c.push(fotosDosFeitios(E, b, dado("feitio")));
    if (m.vira) c.push(fichas({ rotulo: "Virado para", valor: b.vira || m.padrao || "frente", opcoes: Object.entries(B.VIRAR).map(([v, nome]) => ({ v, icone: SETAS[v], nome })), aoMudar: (v) => virar(b, v) }));
    if (b.t === "loja") c.push(fichas({ rotulo: "Qual lojinha", valor: b.loja || "", opcoes: LOJAS_DA_VILA.map((v) => ({ v, nome: NOMES_DAS_LOJAS[v] })), aoMudar: dado("loja") }));
    if (b.t === "campo") c.push(fichas({ rotulo: "Esporte", valor: b.esporte || "futebol", opcoes: Object.entries(ESPORTES).map(([v, e]) => ({ v, nome: e.nome })), aoMudar: dado("esporte") }), fichas({ rotulo: "Fundo do campo", valor: b.fundo || "estadio", opcoes: Object.entries(FUNDOS).map(([v, nome]) => ({ v, nome })), aoMudar: dado("fundo") }));
    if (b.t === "piscina" || b.t === "cubos") c.push(fichas({ rotulo: "Entrada", valor: b.entrada || "esq", opcoes: [{ v: "esq", nome: "Entrada à esquerda" }, { v: "dir", nome: "À direita" }], aoMudar: dado("entrada") }));
    if (b.t === "piso" || b.t === "torre" || b.t === "subida") c.push(fichas({ rotulo: "Fechamento", valor: b.arte || "", opcoes: Object.entries(B.FECHOS).map(([v, nome]) => ({ v, nome })), aoMudar: dado("arte") }));
    if (m.camada === 1) c.push(fichas({ rotulo: "Andar", valor: b.n === 2 ? "2" : "", opcoes: [{ v: "", nome: "1º andar" }, { v: "2", nome: "2º andar" }], aoMudar: (v) => { const n = { ...b }; if (v) n.n = 2; else delete n.n; if (!cabe(n, b)) { avisar("aviso", "Esse lugar está ocupado no outro andar", "Libere os módulos e tente de novo."); desenhar(); return; } delete b.n; Object.assign(b, n); camada = v ? 2 : 1; desenhar(); mexeu(); } }));
    if (b.t === "ninja") c.push(fichas({ rotulo: "O que fica pendurado", valor: b.prova || "", opcoes: [{ v: "", nome: "O sistema escolhe" }, ...Object.entries(PROVAS_NINJA).map(([v, nome]) => ({ v, nome }))], aoMudar: dado("prova") }));
    if (b.t === "pulo") c.push(fichas({ rotulo: "Plataforma", valor: b.nivel || "alto", opcoes: Object.entries(NIVEIS_DO_PULO).map(([v, nome]) => ({ v, nome })), aoMudar: dado("nivel") }));
    if (pintavel(b.t)) c.push(el("div", { class: "aq-campo" }, el("span", { text: rotuloDaCor(b.t) }), paleta({ valor: b.cor || "", semCor: "A do tema", aoEscolher: (v) => { if (v) b.cor = v; else delete b.cor; mexeu(); } }))); const ficha = fichaDaVida(b); if (ficha) c.push(ficha);
    return c;
  }
  /* ------------------------------------------------ o brinquedo todo */
  function doBrinquedo(o) {
    const lw = E.limites(o, "w"), V = B.medidasDe(o.area), ab = B.eAberta(o.area), voltas = eParque(o) ? VOLTA_DO_PARQUE : eMundo(o) ? MARES : B.BASES, muda = (campo, n, usados) => (v) => { const q = Math.round(v); if (q < usados) { avisar("aviso", "Há blocos na ponta", "Tire ou encolha o bloco da ponta para diminuir."); desenhar(); return; } const antes = campo === "w" ? larguraDoModulo(o) : fundoDoModulo(o), novo = a3(q * antes + V.coluna); if (novo > lw[1] + 0.01) { avisar("aviso", "Passou do tamanho máximo", `Vai até ${metros(lw[1])} m.`); desenhar(); return; } o[campo] = novo; o[n] = q; desenhar(); mexeu(); };
    const ux = Math.max(1, ...o.blocos.map((b) => b.x + b.w)), uz = Math.max(1, ...o.blocos.map((b) => b.z + b.d)), pe = E.doc.espaco.pe_direito || 4, est = pecasDaArea(o, E.doc.espaco, E.doc.tema);
    const metro = (campo, n) => (v) => { const q = n === "nx" ? o.nx : o.nz, k = (v - V.coluna) / q; if (k < V.menor || k > V.maior) { o[campo] = v; B.ajustarMalha(o); } else o[campo] = v; desenhar(); mexeu(); };
    return [el("div", { class: "aq-grade2" }, campoMedida({ rotulo: "Largura", valor: o.w, min: 1.1, max: lw[1], passo: 0.1, aoMudar: metro("w", "nx") }), campoMedida({ rotulo: "Fundo", valor: o.d, min: 1.0, max: lw[1], passo: 0.1, aoMudar: metro("d", "nz") }), campoMedida({ rotulo: "Módulos na largura", valor: o.nx, min: 1, max: 40, passo: 1, casas: 0, unidade: "", aoMudar: muda("w", "nx", ux) }), campoMedida({ rotulo: "Módulos no fundo", valor: o.nz, min: 1, max: 40, passo: 1, casas: 0, unidade: "", aoMudar: muda("d", "nz", uz) }), campoMedida({ rotulo: eParque(o) ? "Altura dos pórticos" : "Altura", valor: o.alto || est.topo || o.h, min: eParque(o) ? 2.3 : 1.8, max: Math.max(1.8, pe), passo: 0.05, aoMudar: (v) => { o.alto = v; mexeu(); } }), campoMedida({ rotulo: eParque(o) ? "Altura do piso" : "Piso de cima", valor: o.andar || est.andar || 1.5, min: eParque(o) ? 0.4 : 0.9, max: eParque(o) ? 1.4 : eMundo(o) ? Math.max(0.9, a3((o.alto || pe) - 1.2)) : 5, passo: 0.05, aoMudar: (v) => { o.andar = v; mexeu(); } })),
      el("div", { class: "aq-campo" }, el("span", { text: eParque(o) ? "Em volta" : eMundo(o) ? "O mar" : "Base" }), fichas({ rotulo: eParque(o) ? "Em volta" : eMundo(o) ? "O mar" : "Base", valor: o.base || "", opcoes: Object.entries(voltas).map(([v, nome]) => ({ v, nome })), aoMudar: (v) => { if (v) o.base = v; else delete o.base; desenhar(); mexeu(); } })),
      ab ? null : campoTexto({ rotulo: "Nome na placa", valor: o.texto || "", limite: 24, dica: "LAZER & SPORT", aoMudar: (t) => { if (t) o.texto = t; else delete o.texto; mexeu(); } }),
      fichas({ classe: "aq-fichas--temas", rotulo: "Cores", valor: o.tema || "", opcoes: [{ v: "", nome: "Cores do projeto" }, ...Object.entries(TEMAS).map(([v, t]) => ({ v, nome: t.nome, cores: [t.casa.coluna, ...t.casa.pisos.slice(0, 2), t.casa.toboga] }))], aoMudar: (v) => { if (v) o.tema = v; else delete o.tema; delete o.pintura; mexeu(); } })].filter(Boolean);
  }
  /** O que falta para o brinquedo funcionar (sem subida, sem descida, bloco solto...), com o conserto de um toque quando há um. */
  function recado() {
    const o = area(); if (!o || !caixa) return; const est = pecasDaArea(o, E.doc.espaco, E.doc.tema), solto = doSolto(E, o, () => { marcado = null; desenhar(); mexeu(true); }), l = est.avisos || [], velho = caixa.querySelector(".aq-mt-recado"), p = caixa.querySelector(".aq-mt-planta"); if (velho) velho.remove(); if (!p) return; const certo = eParque(o) ? "Dá para chegar em todas as atrações e todo salto cai na espuma." : eMundo(o) ? "Tudo ligado: dá para chegar em todos e toda descida cai livre." : "Tudo encaixado: tem como subir e como descer.";
    const texto = solto ? solto.texto : l.length ? l[0] + (l.length > 1 ? ` (e mais ${l.length - 1})` : "") : !o.blocos.length ? "Escolha o primeiro bloco na lista." : `${notas[0] ? notas[0] + " " : ""}${o.blocos.length} ${o.blocos.length === 1 ? "bloco" : "blocos"}. ${certo}`;
    p.append(el("div", { class: "aq-mt-recado", role: "status", dados: { nivel: solto || l.length ? "aviso" : "ok" } }, icone(solto || l.length ? "bi-exclamation-triangle" : "bi-check-circle"), el("span", { text: texto }), solto && solto.conserto));
  }
  function sortear() { const o = area(); o.semente = 1 + Math.floor(Math.random() * 99999); o.blocos = B.comporArea(o.area, o.nx, o.nz, o.alto || 3.2, {}, o.semente); marcado = null; desenhar(); mexeu(); }
  function modelos() {
    const j = janela(raiz, { titulo: "Começar de um modelo", sub: "O modelo entra inteiro, na medida dele, e você muda o que quiser.", classe: "aq-janela--larga" });
    j.corpo.append(el("div", { class: "aq-mt-modelos" }, Object.entries(B.modelosDa(area().area)).map(([k, m]) => el("button", { type: "button", on: { click: async () => { if (area().blocos.length && !(await confirmar({ titulo: "Trocar pelos blocos do modelo?", texto: `${m.nome}, ${m.sub}. Dá para desfazer.`, confirmar: "Trocar", cancelar: "Deixar como está" }))) return; j.fechar(); B.usarModelo(area(), k); marcado = null; camada = 0; desenhar(); mexeu(true); olhar(); } } }, fotoDoModelo(m, k), el("strong", { text: m.nome }), el("small", { text: m.sub })))));
  }
  function fotoDoModelo(m, k) { const q = el("span", { class: "aq-el-foto" }, miniatura(m)), a = area().area; E.fotoDe(`modelo-${a}-${k}`, () => [B.usarModelo(novaArea(a, 4, 2, { semente: 7 }), k)]).then((u) => { if (u) { q.replaceChildren(el("img", { src: u, alt: "", draggable: "false" })); q.classList.add("aq-el-foto--pronta"); } }).catch(() => null); return q; }
  return { abrir, fechar, tocar, get aberto() { return !!caixa; } };
}
/** A plantinha de um modelo: os retângulos dos blocos, com a cor de cada um. */
export function miniatura(m) { return el("span", { class: "aq-mt-mini", estilo: { "--nx": m.nx, "--nz": m.nz } }, [...m.blocos].sort((a, b) => B.BLOCOS[a.t].camada - B.BLOCOS[b.t].camada).map((b) => el("i", { estilo: { "--x": b.x, "--z": b.z, "--w": b.w, "--d": b.d, "--cor": B.BLOCOS[b.t].cor } }))); }
/** O bloco alto que ficou solto, em palavras, e o conserto de um toque: { texto, conserto } ou null. `depois()` roda quando a pessoa aceita. */
export function doSolto(E, o, depois) {
  const b = o.area === "mundo" ? soltosNoAlto(o)[0] : null; if (!b) return null; const avisos = (q) => { try { return (pecasDaArea(q, E.doc.espaco, E.doc.tema).avisos || []).length; } catch { return 99; } }, so = sozinho(o, b), j = comoLigar(o, b, avisos), andou = j && (j.x !== b.x || j.z !== b.z);
  const fazer = () => { const ar = pontesNoAr(o); o.blocos = o.blocos.filter((q) => !ar.includes(q)); Object.assign(b, { x: j.x, z: j.z }); for (const n of [j.ponte, j.desce]) if (n) o.blocos.push({ ...n }); depois(); };
  return { texto: `${so ? `${nomeDoBloco(b)} ficou sem ligação lá em cima` : `${nomeDoBloco(b)}: o caminho lá em cima não chega a uma descida`}${j ? "" : so ? ": deixe outro bloco alto de frente para ele" : ": ponha um escorregador encostado"}.`,
    conserto: j && botao({ icone: j.desce ? "bi-graph-down" : j.ponte ? "bi-bezier2" : "bi-arrows-move", texto: j.desce ? "Pôr uma descida" : j.ponte ? (andou ? "Mudar de lugar e ligar" : "Ligar com uma ponte") : `Encostar em ${B.BLOCOS[j.com.t].nome}`, titulo: j.desce ? `${nomeDoBloco(j.desce)} encostado em ${nomeDoBloco(j.com)}` : `Liga ${nomeDoBloco(j.de)} com ${nomeDoBloco(j.com)}`, desligado: !!o.travado, aoClicar: fazer }) };
}
export const rotuloDaCor = (t) => (B.BLOCOS[t].fam === "mundo" ? "Cor desta peça" : B.BLOCOS[t].cores ? "Cor da borda" : "Cor do piso deste bloco");
/** O feitio em fotos: o mesmo bloco, em cada formato que a fábrica faz. */
export function fotosDosFeitios(E, b, aoMudar) {
  const m = B.BLOCOS[b.t], vez = b.feitio || m.feitios[0];
  return el("div", { class: "aq-campo" }, el("span", { text: "Formato" }), el("div", { class: "aq-feitios", role: "group", "aria-label": "Formato" }, m.feitios.map((f) => {
    const q = el("span", { class: "aq-el-foto", estilo: { "--cor": m.cor } }, icone(m.icone)); E.fotoDe(`el-${b.t}-${f}-${b.cor || ""}`, () => { const e = E.elemento(b.t); e.blocos[0].feitio = f; if (b.cor) e.blocos[0].cor = b.cor; return [e]; }).then((u) => { if (u) { q.replaceChildren(el("img", { src: u, alt: "", draggable: "false" })); q.classList.add("aq-el-foto--pronta"); } }).catch(() => null);
    return el("button", { type: "button", "aria-pressed": String(f === vez), title: NOMES_DOS_FEITIOS[f] || f, on: { click: () => aoMudar(f) } }, q, el("span", { text: NOMES_DOS_FEITIOS[f] || f })); })));
}
/** A ficha do brinquedo: o que faz, como a criança brinca e o que a fábrica põe. Sem ficha, não aparece. */
export function fichaDaVida(b) { return fichaDe(vidaDo(b)); }
/** A mesma ficha, de qualquer { faz, como, mecanismo }: o bloco, a fachada. */
export function fichaDe(v) { return v && el("dl", { class: "aq-vida" }, [["bi-stars", "O que faz", v.faz], ["bi-emoji-smile", "Como brinca", v.como], ["bi-tools", "O que a fábrica põe", v.mecanismo]].filter((q) => q[2]).map(([ic, t, x]) => el("div", {}, icone(ic), el("dt", { text: t }), el("dd", { text: x })))); }
