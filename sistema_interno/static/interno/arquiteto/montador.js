/* ======================================================================
   O MONTADOR DE BLOCOS: a planta do brinquedo em módulos, embaixo da tela,
   com o 3D ao vivo em cima. Cada bloco (campo, lojinha, piscina, ondas,
   túnel, tobogã...) é um retângulo que se arrasta, estica, vira e apaga;
   as camadas são o térreo, o andar de cima e o 2º andar.

     E.montar(id)   abre com a área `blocos` de id `id`

   A conta de tudo é de blocos.js: aqui só se mexe em o.blocos, o.nx, o.nz.
   ====================================================================== */
import * as B from "./blocos.js";
import { PROVAS_NINJA, NIVEIS_DO_PULO, VOLTA_DO_PARQUE } from "./parque.js";
import { metros } from "./motor.js";
import { pecasDaArea } from "./estruturas.js";
import { ESPORTES, LOJAS_DA_VILA, NOMES_DAS_LOJAS, TEMAS } from "./casa.js";
import { el, icone, botao, fichas, campoMedida, campoTexto, avisar, confirmar, janela, paleta } from "./ui.js";

const CAMADAS = [["0", "bi-layers", "Térreo"], ["1", "bi-layer-forward", "Em cima"], ["2", "bi-building-up", "2º andar"]], copiar = (o) => JSON.parse(JSON.stringify(o)), a3 = (v) => Math.round(v * 1000) / 1000;
const FUNDOS = { estadio: "Estádio", torcida: "Torcida", nenhum: "Só rede" }, SETAS = { frente: "bi-arrow-down", tras: "bi-arrow-up", esq: "bi-arrow-left", dir: "bi-arrow-right" };
/** A camada em que o bloco é mostrado por inteiro (2 = do chão ao topo, aparece em todas). */
const camadaDe = (b) => (B.BLOCOS[b.t].camada === 1 ? (b.n === 2 ? 2 : 1) : B.BLOCOS[b.t].camada === 2 ? 9 : 0);

export function criarMontador(E) {
  const { raiz, palco } = E; let caixa = null, id = "", camada = 0, marcado = null, relogio = 0, vistaDe = [0, 0];
  const area = () => E.objeto(id), larguraDoModulo = (o) => B.moduloDe(o)[0], fundoDoModulo = (o) => B.moduloDe(o)[1], eParque = (o) => o.area === "parque";
  /** Mexeu: o 3D acompanha na hora (com um respiro) e o projeto guarda um passo do desfazer. */
  function mexeu(ja) { const vai = () => { relogio = 0; if (area()) { E.mudou({ ids: [id] }); recado(); if (caixa && (Math.abs(vistaDe[0] - (area().h || 3)) > 0.35 || Math.abs(vistaDe[1] - area().w) > 1.6)) olhar(); } }; clearTimeout(relogio); if (ja) vai(); else relogio = setTimeout(vai, 90); }
  function abrir(qual) {
    const o = E.objeto(qual); if (!o || !B.eDeBlocos(o.area)) return; if (caixa) fechar(); id = qual; if (!o.nx || !o.nz) B.ajustarMalha(o); if (!o.blocos) { o.blocos = B.comporArea(o.area, o.nx, o.nz, o.alto || 3.2, {}, o.semente || 1); mexeu(true); }
    camada = 0; marcado = null; raiz.classList.add("aq-montando"); caixa = el("section", { class: "aq-montador", "aria-label": "Montador de blocos" }); raiz.append(caixa); desenhar(); document.addEventListener("keydown", tecla, true); E.arrumarMargens(); E.focar(id); setTimeout(() => { if (caixa) olhar(); }, 60);
  }
  /** De frente e um pouco de cima, com o brinquedo inteiro na parte livre da tela. */
  function olhar() { const o = area(); vistaDe = [o.h || 3, o.w]; const T = palco.T, r = ((o.r || 0) * Math.PI) / 180, s = Math.sin(r), c = Math.cos(r), pts = []; for (const x of [-o.w / 2, o.w / 2]) for (const z of [-o.d / 2, o.d / 2 + 0.6]) for (const y of [0, o.h || 3]) pts.push([o.x + x * c + z * s, y, o.z - x * s + z * c]); const alvo = new T.Vector3(o.x, (o.h || 3) * 0.42, o.z), giro = r + 0.42, inc = 0.42; palco.desfocar(); palco.irPara({ alvo, giro, inclinacao: inc, distancia: palco.distanciaPara(pts, alvo, giro, inc, 1.06) }, 500); }
  function fechar() { if (!caixa) return; if (relogio) mexeu(true); caixa.remove(); caixa = null; raiz.classList.remove("aq-montando"); document.removeEventListener("keydown", tecla, true); E.arrumarMargens(); if (E.objeto(id)) { E.escolher(id); E.focar(id); } }
  function tecla(e) {
    if (!caixa || /^(INPUT|TEXTAREA)$/.test(e.target.tagName) || raiz.querySelector(".aq-janela-fundo")) return; const l = area() && area().blocos, b = l && l[marcado]; const para = () => { e.preventDefault(); e.stopPropagation(); };
    if (e.key === "Escape") { para(); if (marcado !== null) { marcado = null; desenhar(); } else fechar(); return; }
    if ((e.ctrlKey || e.metaKey) && /^[zy]$/i.test(e.key)) { setTimeout(() => { if (caixa) { if (!area()) fechar(); else { marcado = null; desenhar(); } } }, 30); return; }
    if (!b) { if (e.key === "Delete" || e.key === "Backspace") para(); return; }
    if (e.key === "Delete" || e.key === "Backspace") { para(); apagar(); } const p = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key]; if (p) { para(); const n = { ...b, x: b.x + p[0], z: b.z + p[1] }; if (cabe(n, b)) { Object.assign(b, n); desenhar(); mexeu(); } }
    if (/^r$/i.test(e.key)) { para(); if (B.BLOCOS[b.t].vira) virar(b, ["frente", "esq", "tras", "dir"][(["frente", "esq", "tras", "dir"].indexOf(b.vira || B.BLOCOS[b.t].padrao) + 1) % 4]); else trocarLados(b); }
  }
  const cabe = (n, eu) => { const o = area(); return B.cabeBloco(n, o.blocos.filter((q) => q !== eu), o.nx, o.nz); };
  const apagar = () => { const o = area(); o.blocos.splice(marcado, 1); marcado = null; desenhar(); mexeu(); };
  const virar = (b, v) => { b.vira = v; desenhar(); mexeu(); };
  function trocarLados(b) { const n = { ...b, w: b.d, d: b.w }; for (const [dx, dz] of [[0, 0], [-1, 0], [0, -1], [1, 0], [0, 1], [-2, 0], [0, -2]]) { const q = { ...n, x: n.x + dx, z: n.z + dz }; if (cabe(q, b)) { Object.assign(b, q); desenhar(); mexeu(); return; } } avisar("aviso", "Não cabe virado", "Abra espaço em volta e tente de novo."); }
  /** Põe um bloco no primeiro lugar livre (encolhe até o menor tamanho dele, se precisar). */
  function por(t) {
    const o = area(), M = B.BLOCOS[t], tam = [[M.w, M.d], [M.d, M.w], [Math.min(M.w, 2), Math.min(M.d, 2)], [M.w, Math.min(M.d, 1)], [Math.min(M.w, 2), 1], [1, Math.min(M.w, 2)], M.min].filter(([w, d]) => Math.max(w, d) >= Math.max(...M.min) && Math.min(w, d) >= Math.min(...M.min)); let livre = null;
    const base = { t, ...(M.camada === 1 && camada === 2 ? { n: 2 } : {}), ...(M.vira ? { vira: M.padrao || "frente" } : {}), ...(t === "loja" ? { loja: LOJAS_DA_VILA[o.blocos.filter((b) => b.t === "loja").length % LOJAS_DA_VILA.length] } : {}) };
    // entre os lugares livres, o que encosta nos vizinhos do mesmo andar e deixa menos coisa por resolver
    const cam = B.camadasDe(base), viz = (b) => { let s = 0; for (const q of o.blocos) { if (!B.camadasDe(q).some((c) => cam.includes(c))) continue; const ox = Math.min(b.x + b.w, q.x + q.w) - Math.max(b.x, q.x), oz = Math.min(b.z + b.d, q.z + q.d) - Math.max(b.z, q.z); if (ox === 0 && oz > 0) s += oz; else if (oz === 0 && ox > 0) s += M.camada === 1 ? ox : -ox; else if (ox > 0 && oz > 0) s += 2; } return M.camada === 1 ? s : eParque(o) ? s * 0.2 : s - b.z * 0.4; }, avisos = (b) => { try { return (pecasDaArea({ ...o, blocos: [...o.blocos, b] }, E.doc.espaco, E.doc.tema).avisos || []).length; } catch { return 9; } };
    for (const [w, d] of tam) { const l = []; for (let z = 0; z <= o.nz - d; z++) for (let x = 0; x <= o.nx - w; x++) for (const v of M.vira ? [base.vira, "frente", "esq", "tras", "dir"].filter((q, i, a) => a.indexOf(q) === i) : [undefined]) { const b = { ...base, ...(v ? { vira: v } : {}), x, z, w, d }; if (cabe(b)) l.push([viz(b), b]); } if (l.length) { livre = l.sort((a, b) => b[0] - a[0]).slice(0, M.vira ? 14 : 6).map(([n, b]) => [avisos(b), -n, b]).sort((a, b) => a[0] - b[0] || a[1] - b[1])[0][2]; break; } }
    if (!livre) { avisar("aviso", `${M.nome} não coube`, "Tire um bloco, diminua o vizinho ou aumente o brinquedo."); return; }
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
    return el("header", {}, el("div", { class: "aq-mt-nome" }, el("strong", { text: eParque(o) ? "Montar o parque" : "Montar o brinquedão" }), el("small", { text: medida(o) })),
      eParque(o) ? el("p", { class: "aq-mt-dica", text: "Onde não houver bloco, é corredor." }) : fichas({ classe: "aq-mt-camadas", rotulo: "Andar", valor: String(camada), opcoes: CAMADAS.map(([v, ic, nome]) => ({ v, icone: ic, nome: nome + (cheias[v] ? ` · ${cheias[v]}` : "") })), aoMudar: (v) => { camada = +v; marcado = null; desenhar(); } }),
      el("div", { class: "aq-mt-acoes" }, botao({ icone: "bi-grid-1x2", texto: "Modelos", titulo: "Começar de um modelo pronto", aoClicar: modelos }), botao({ icone: "bi-shuffle", texto: "Outra ideia", titulo: "O sistema monta outro, nesta medida", aoClicar: sortear }), botao({ icone: "bi-symmetry-vertical", titulo: "Espelhar", classe: "aq-botao--icone", aoClicar: () => { o.blocos = B.espelhar(o.blocos, o.nx); marcado = null; desenhar(); mexeu(); } }), botao({ icone: "bi-arrow-counterclockwise", titulo: "Desfazer (Ctrl+Z)", classe: "aq-botao--icone", aoClicar: () => { E.desfazer(); if (!area()) fechar(); else { marcado = null; desenhar(); } } }), botao({ icone: "bi-check-lg", texto: "Pronto", classe: "aq-botao--ok", aoClicar: fechar })));
  }
  function paletaDeBlocos() {
    const l = Object.entries(B.blocosDa(area().area)).filter(([, m]) => (camada === 0 ? m.camada === 0 || m.camada === 2 : m.camada === 1 || (m.camada === 2 && camada === 1)));
    return el("div", { class: "aq-mt-blocos", role: "group", "aria-label": "Pôr um bloco" }, l.map(([t, m]) => el("button", { type: "button", title: `Pôr ${m.nome}${m.sub ? ": " + m.sub : ""}`, on: { click: () => por(t) } }, el("i", { class: "bi " + m.icone, estilo: { "--cor": m.cor } }), el("span", { text: m.nome }), icone("bi-plus-lg"))));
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
      const solta = () => { k.removeEventListener("pointermove", anda); k.removeEventListener("pointerup", solta); k.removeEventListener("pointercancel", solta); marcado = i; if (mexe) { const mudou = ["x", "z", "w", "d"].some((c) => bom[c] !== de[c]); Object.assign(b, bom); if (k.classList.contains("aq-mt-bloco--nao")) avisar("aviso", "Aí já tem outro bloco", "Ele voltou para o último lugar livre."); if (mudou) mexeu(); } desenhar(); };
      k.addEventListener("pointermove", anda); k.addEventListener("pointerup", solta); k.addEventListener("pointercancel", solta);
    });
    return k;
  }
  /* ------------------------------------------------ o bloco escolhido */
  function doBloco(o, b) {
    const m = B.BLOCOS[b.t], c = [], dado = (k) => (v) => { if (v) b[k] = v; else delete b[k]; desenhar(); mexeu(); }, L = larguraDoModulo(o), P = fundoDoModulo(o);
    c.push(el("div", { class: "aq-mt-quem" }, el("i", { class: "bi " + m.icone, estilo: { "--cor": m.cor } }), el("div", {}, el("strong", { text: m.nome }), el("small", { text: `${metros(b.w * L)} × ${metros(b.d * P)} m` })), m.vira ? null : botao({ icone: "bi-arrow-repeat", titulo: "Virar de lado (R)", classe: "aq-botao--icone", aoClicar: () => trocarLados(b), desligado: b.w === b.d }), botao({ icone: "bi-trash3", titulo: "Tirar este bloco (Delete)", classe: "aq-botao--icone aq-botao--perigo", aoClicar: apagar })));
    if (m.vira) c.push(fichas({ rotulo: "Virado para", valor: b.vira || m.padrao || "frente", opcoes: Object.entries(B.VIRAR).map(([v, nome]) => ({ v, icone: SETAS[v], nome })), aoMudar: (v) => virar(b, v) }));
    if (b.t === "loja") c.push(fichas({ rotulo: "Qual lojinha", valor: b.loja || "", opcoes: LOJAS_DA_VILA.map((v) => ({ v, nome: NOMES_DAS_LOJAS[v] })), aoMudar: dado("loja") }));
    if (b.t === "campo") c.push(fichas({ rotulo: "Esporte", valor: b.esporte || "futebol", opcoes: Object.entries(ESPORTES).map(([v, e]) => ({ v, nome: e.nome })), aoMudar: dado("esporte") }), fichas({ rotulo: "Fundo do campo", valor: b.fundo || "estadio", opcoes: Object.entries(FUNDOS).map(([v, nome]) => ({ v, nome })), aoMudar: dado("fundo") }));
    if (b.t === "piscina" || b.t === "cubos") c.push(fichas({ rotulo: "Entrada", valor: b.entrada || "esq", opcoes: [{ v: "esq", nome: "Entrada à esquerda" }, { v: "dir", nome: "À direita" }], aoMudar: dado("entrada") }));
    if (b.t === "piso" || b.t === "torre" || b.t === "subida") c.push(fichas({ rotulo: "Fechamento", valor: b.arte || "", opcoes: Object.entries(B.FECHOS).map(([v, nome]) => ({ v, nome })), aoMudar: dado("arte") }));
    if (m.camada === 1) c.push(fichas({ rotulo: "Andar", valor: b.n === 2 ? "2" : "", opcoes: [{ v: "", nome: "1º andar" }, { v: "2", nome: "2º andar" }], aoMudar: (v) => { const n = { ...b }; if (v) n.n = 2; else delete n.n; if (!cabe(n, b)) { avisar("aviso", "Esse lugar está ocupado no outro andar", "Libere os módulos e tente de novo."); desenhar(); return; } delete b.n; Object.assign(b, n); camada = v ? 2 : 1; desenhar(); mexeu(); } }));
    if (b.t === "ninja") c.push(fichas({ rotulo: "O que fica pendurado", valor: b.prova || "", opcoes: [{ v: "", nome: "O sistema escolhe" }, ...Object.entries(PROVAS_NINJA).map(([v, nome]) => ({ v, nome }))], aoMudar: dado("prova") }));
    if (b.t === "pulo") c.push(fichas({ rotulo: "Plataforma", valor: b.nivel || "alto", opcoes: Object.entries(NIVEIS_DO_PULO).map(([v, nome]) => ({ v, nome })), aoMudar: dado("nivel") }));
    if (m.piso || m.cores) c.push(el("div", { class: "aq-campo" }, el("span", { text: m.cores ? "Cor da borda" : "Cor do piso deste bloco" }), paleta({ valor: b.cor || "", semCor: "A do tema", aoEscolher: (v) => { if (v) b.cor = v; else delete b.cor; mexeu(); } })));
    return c;
  }
  /* ------------------------------------------------ o brinquedo todo */
  function doBrinquedo(o) {
    const lw = E.limites(o, "w"), muda = (campo, n, usados) => (v) => { const q = Math.round(v); if (q < usados) { avisar("aviso", "Há blocos na ponta", "Tire ou encolha o bloco da ponta para diminuir."); desenhar(); return; } const antes = campo === "w" ? larguraDoModulo(o) : fundoDoModulo(o), novo = a3(q * antes + (eParque(o) ? 0 : B.MEDIDAS.coluna)); if (novo > lw[1] + 0.01) { avisar("aviso", "Passou do tamanho máximo", `Vai até ${metros(lw[1])} m.`); desenhar(); return; } o[campo] = novo; o[n] = q; desenhar(); mexeu(); };
    const ux = Math.max(1, ...o.blocos.map((b) => b.x + b.w)), uz = Math.max(1, ...o.blocos.map((b) => b.z + b.d)), pe = E.doc.espaco.pe_direito || 4, est = pecasDaArea(o, E.doc.espaco, E.doc.tema);
    const metro = (campo, n) => (v) => { const q = n === "nx" ? o.nx : o.nz, k = eParque(o) ? v / q : (v - B.MEDIDAS.coluna) / q; if (eParque(o) ? k < 1.7 || k > 2.5 : k < B.MEDIDAS.menor || k > B.MEDIDAS.maior) { o[campo] = v; B.ajustarMalha(o); } else o[campo] = v; desenhar(); mexeu(); };
    return [el("div", { class: "aq-grade2" }, campoMedida({ rotulo: "Largura", valor: o.w, min: 1.1, max: lw[1], passo: 0.1, aoMudar: metro("w", "nx") }), campoMedida({ rotulo: "Fundo", valor: o.d, min: 1.0, max: lw[1], passo: 0.1, aoMudar: metro("d", "nz") }), campoMedida({ rotulo: "Módulos na largura", valor: o.nx, min: 1, max: 40, passo: 1, casas: 0, unidade: "", aoMudar: muda("w", "nx", ux) }), campoMedida({ rotulo: "Módulos no fundo", valor: o.nz, min: 1, max: 40, passo: 1, casas: 0, unidade: "", aoMudar: muda("d", "nz", uz) }), campoMedida({ rotulo: eParque(o) ? "Altura dos pórticos" : "Altura", valor: o.alto || est.topo || o.h, min: eParque(o) ? 2.3 : 1.8, max: Math.max(1.8, pe), passo: 0.05, aoMudar: (v) => { o.alto = v; mexeu(); } }), campoMedida({ rotulo: eParque(o) ? "Altura do piso" : "Piso de cima", valor: o.andar || est.andar || 1.5, min: eParque(o) ? 0.4 : 0.9, max: eParque(o) ? 1.4 : 5, passo: 0.05, aoMudar: (v) => { o.andar = v; mexeu(); } })),
      fichas({ rotulo: eParque(o) ? "Em volta" : "Base", valor: o.base || "", opcoes: Object.entries(eParque(o) ? VOLTA_DO_PARQUE : B.BASES).map(([v, nome]) => ({ v, nome })), aoMudar: (v) => { if (v) o.base = v; else delete o.base; mexeu(); } }),
      eParque(o) ? null : campoTexto({ rotulo: "Nome na placa", valor: o.texto || "", limite: 24, dica: "LAZER & SPORT", aoMudar: (t) => { if (t) o.texto = t; else delete o.texto; mexeu(); } }),
      fichas({ classe: "aq-fichas--temas", rotulo: "Cores", valor: o.tema || "", opcoes: [{ v: "", nome: "Cores do projeto" }, ...Object.entries(TEMAS).map(([v, t]) => ({ v, nome: t.nome, cores: [t.casa.coluna, ...t.casa.pisos.slice(0, 2), t.casa.toboga] }))], aoMudar: (v) => { if (v) o.tema = v; else delete o.tema; delete o.pintura; mexeu(); } })].filter(Boolean);
  }
  /** O que falta para o brinquedo funcionar (sem subida, sem descida, bloco solto...). */
  function recado() { const o = area(); if (!o || !caixa) return; const l = pecasDaArea(o, E.doc.espaco, E.doc.tema).avisos || [], velho = caixa.querySelector(".aq-mt-recado"); if (velho) velho.remove(); const p = caixa.querySelector(".aq-mt-planta"); if (p) p.append(el("p", { class: "aq-mt-recado", dados: { nivel: l.length ? "aviso" : "ok" } }, icone(l.length ? "bi-exclamation-triangle" : "bi-check-circle"), el("span", { text: l.length ? l[0] + (l.length > 1 ? ` (e mais ${l.length - 1})` : "") : eParque(o) ? `${o.blocos.length} blocos. Dá para chegar em todas as atrações e todo salto cai na espuma.` : `${o.blocos.length} blocos. Tudo encaixado: tem como subir e como descer.` }))); }
  function sortear() { const o = area(); o.semente = 1 + Math.floor(Math.random() * 99999); o.blocos = B.comporArea(o.area, o.nx, o.nz, o.alto || 3.2, {}, o.semente); marcado = null; desenhar(); mexeu(); }
  function modelos() {
    const j = janela(raiz, { titulo: "Começar de um modelo", sub: "O modelo entra inteiro, na medida dele, e você muda o que quiser.", classe: "aq-janela--larga" });
    j.corpo.append(el("div", { class: "aq-mt-modelos" }, Object.entries(B.modelosDa(area().area)).map(([k, m]) => el("button", { type: "button", on: { click: async () => { if (area().blocos.length && !(await confirmar({ titulo: "Trocar pelos blocos do modelo?", texto: `${m.nome}, ${m.sub}. Dá para desfazer.`, confirmar: "Trocar", cancelar: "Deixar como está" }))) return; j.fechar(); usarModelo(area(), k); marcado = null; camada = 0; desenhar(); mexeu(true); olhar(); } } }, miniatura(m), el("strong", { text: m.nome }), el("small", { text: m.sub })))));
  }
  return { abrir, fechar, get aberto() { return !!caixa; } };
}
/** Põe um modelo pronto dentro da área `o`. */
export function usarModelo(o, k) { const m = copiar(B.modelosDa(o.area)[k]); Object.assign(o, { w: m.w, d: m.d, alto: m.alto, nx: m.nx, nz: m.nz, blocos: m.blocos, tema: m.tema }); delete o.andar; delete o.pintura; if (m.base) o.base = m.base; else delete o.base; return o; }
/** A plantinha de um modelo: os retângulos dos blocos, com a cor de cada um. */
export function miniatura(m) { return el("span", { class: "aq-mt-mini", estilo: { "--nx": m.nx, "--nz": m.nz } }, [...m.blocos].sort((a, b) => B.BLOCOS[a.t].camada - B.BLOCOS[b.t].camada).map((b) => el("i", { estilo: { "--x": b.x, "--z": b.z, "--w": b.w, "--d": b.d, "--cor": B.BLOCOS[b.t].cor } }))); }
