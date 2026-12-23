/* ======================================================================
   O MONTADOR: a tela de montar um brinquedo peça a peça. De um lado as peças,
   com foto e nome; no meio o 3D, inteiro e vivo; do outro o mapa, grande, com
   os botões da peça da vez embaixo. No celular o 3D fica em cima e o resto sobe.

   A peça da vez é uma só no app todo (E.blocoTocado): tocar ou arrastar no 3D
   ou no mapa dá no mesmo, e as contas são de mexer.js, feitas por partes.js.

     E.montar(id, bloco)   abre no brinquedo `id` (parque, brinquedão ou mundo)

   As camadas são o térreo, o andar de cima e o 2º andar; o parque e o mundo de
   bolinhas têm uma só.
   ====================================================================== */
import * as B from "./blocos.js";
import { VOLTA_DO_PARQUE } from "./parque.js";
import { MARES, NOMES_DOS_FEITIOS } from "./mundo.js";
import { metros, novaArea } from "./motor.js";
import { pecasDaArea } from "./estruturas.js";
import { NOMES_DAS_LOJAS, TEMAS } from "./casa.js";
import { comoElemento, comoLigar, nomeDoBloco, pontesNoAr, soltosNoAlto, sozinho, vidaDo } from "./elementos.js";
import { planoDeMedir, planoDeMover, planoDePorEm } from "./mexer.js";
import { SETAS, comoChama, emModulos, estica } from "./partes.js";
import { el, icone, botao, fichas, campoMedida, campoTexto, avisar, confirmar, janela } from "./ui.js";

const CAMADAS = [["0", "bi-layers", "Térreo"], ["1", "bi-layer-forward", "Em cima"], ["2", "bi-building-up", "2º andar"]], a3 = (v) => Math.round(v * 1000) / 1000;
/** A camada em que a peça é mostrada por inteiro (9 = do chão ao topo, aparece em todas). */
const camadaDe = (b) => (B.BLOCOS[b.t].camada === 1 ? (b.n === 2 ? 2 : 1) : B.BLOCOS[b.t].camada === 2 ? 9 : 0);

/** No mapa o espaço é pouco: o nome curto, que cabe numa divisão. O inteiro continua no toque e na ficha. */
const CURTO = { camas: "Camas", inclinada: "Inclinada", fosso: "Espuma", rampa: "Rampa", pulo: "Pulo", cotonete: "Cotonete", escorrega: "Escorrega", tobespuma: "Tobogã", trapezio: "Trapézio", paredao: "Paredão", obstaculo: "Ponte", entrada: "Escada", vao: "Vão" };

export function criarMontador(E) {
  const { raiz, palco } = E; let caixa = null, id = "", camada = 0, vistaDe = [0, 0], puxando = false, levou = 0, antesDe = {};
  const area = () => E.objeto(id), vez = () => { const o = area(); return o ? E.blocoDaVez(o) : null; }, chama = () => comoChama(area());
  function abrir(qual, bloco) {
    const o = E.objeto(qual); if (!o || !B.eDeBlocos(o.area)) return; if (caixa) fechar(); id = qual; if (!o.nx || !o.nz) B.ajustarMalha(o); if (!o.blocos) { o.blocos = B.comporArea(o.area, o.nx, o.nz, o.alto || 3.2, {}, o.semente || 1); E.mudou({ ids: [id] }); }
    const b = bloco && o.blocos.includes(bloco) ? bloco : null; camada = 0; if (E.abrirPainel && E.painel) E.abrirPainel(null); if (E.medidas) { antesDe = { ...E.medidas.ligado }; E.medidas.ligar({ sala: false, nomes: false }); } E.escolher(id, { solta: true }); E.blocoTocado = b ? { id, b } : null; if (b) mostrarCamadaDe(b); raiz.classList.add("aq-montando"); caixa = el("section", { class: "aq-montador", "aria-label": chama().montar }); raiz.append(caixa); desenhar(); E.arrumarMargens(); E.marcar(); E.avisa("montou", id); olhar(); setTimeout(() => { if (caixa) olhar(); }, 60);
  }
  const mostrarCamadaDe = (b) => { const c = camadaDe(b); if (c !== 9 && !B.eAberta(area().area)) camada = c; };
  /** De frente e um pouco de cima, com o brinquedo inteiro na parte livre da tela. */
  function olhar() { const o = area(); if (!o) return; vistaDe = [o.h || 3, o.w, o.d]; const T = palco.T, r = ((o.r || 0) * Math.PI) / 180, s = Math.sin(r), c = Math.cos(r), pts = []; for (const x of [-o.w / 2, o.w / 2]) for (const z of [-o.d / 2, o.d / 2 + 0.6]) for (const y of [0, o.h || 3]) pts.push([o.x + x * c + z * s, y, o.z - x * s + z * c]); const alto = B.eAberta(o.area) ? 0.72 : 0.42, alvo = new T.Vector3(o.x, (o.h || 3) * 0.3, o.z), giro = r + 0.3; palco.desfocar(); palco.irPara({ alvo, giro, inclinacao: alto, distancia: palco.distanciaPara(pts, alvo, giro, alto, 1.05) }, 500); }
  function fechar() { if (!caixa) return; caixa.remove(); caixa = null; raiz.classList.remove("aq-montando"); if (E.medidas) E.medidas.ligar({ sala: antesDe.sala, nomes: antesDe.nomes }); E.arrumarMargens(); if (area()) { const b = vez(); E.escolher(id, { solta: true }); if (b && E.levar) E.tocarBloco(area(), b); else if (!E.levar) E.tocarBloco(null); E.focar(id); } E.marcar(); E.avisa("montou", null); }
  // só o Esc é daqui: com uma peça na mão as outras teclas são as de sempre (arquiteto.js)
  document.addEventListener("keydown", (e) => { if (!caixa || e.key !== "Escape" || /^(INPUT|TEXTAREA)$/.test(e.target.tagName) || raiz.querySelector(".aq-janela-fundo") || vez() || raiz.classList.contains("aq-levando")) return; e.preventDefault(); e.stopPropagation(); fechar(); }, true);
  const segue = () => { if (!caixa || puxando) return; const o = area(); if (!o) { fechar(); return; } const b = vez(); if (b) mostrarCamadaDe(b); desenhar(); }; E.ao("escolha", segue); E.ao("mudou", () => { segue(); const o = caixa && area(); if (o && (Math.abs(vistaDe[0] - (o.h || 3)) > 0.35 || Math.abs(vistaDe[1] - o.w) > 0.6 || Math.abs(vistaDe[2] - o.d) > 0.6)) olhar(); });
  const mexeu = () => { E.mudou({ ids: [id] }); segue(); };

  /* ------------------------------------------------ a tela */
  function desenhar() {
    const o = area(), b = vez(), rol = (q) => { const n = caixa.querySelector(q); return n ? [n.scrollTop, n.scrollLeft] : [0, 0]; }, volta = (q, [y, x]) => { const n = caixa.querySelector(q); if (n) { n.scrollTop = y; n.scrollLeft = x; } }, onde = [".aq-mt-pecas > .aq-galeria", ".aq-mt-lado", ".aq-mt-direita"].map((q) => [q, rol(q)]), quem = b ? o.blocos.indexOf(b) : -1, mesmo = caixa.dataset.quem === String(quem); caixa.dataset.quem = quem;
    caixa.replaceChildren(pecas(o), el("div", { class: "aq-mt-direita" }, topo(o), planta(o), el("aside", { class: "aq-mt-lado" }, b ? daPeca(o, b) : doTodo(o))), ferramentas(o)); for (const [q, p] of onde) if (mesmo || q !== ".aq-mt-lado") volta(q, p); recado();
  }
  const quantas = (o) => { const n = o.blocos.filter((b) => b.t !== "camas" && b.t !== "entrada").length; return `${n} ${n === 1 ? chama().uma : chama().varias}`; };
  const topo = (o) => el("header", {}, el("div", { class: "aq-mt-nome" }, el("strong", { text: chama().montar }), el("small", { text: `${metros(o.w)} × ${metros(o.d)} m · ${quantas(o)}` })), botao({ icone: "bi-check-lg", texto: "Pronto", classe: "aq-botao--ok", aoClicar: fechar }));
  const ferramentas = (o) => el("div", { class: "aq-mt-ferramentas" }, botao({ icone: "bi-arrow-counterclockwise", texto: "Desfazer", titulo: "Desfazer (Ctrl+Z)", desligado: !E.podeVoltar()[0], aoClicar: () => E.desfazer() }), botao({ icone: "bi-grid-1x2", texto: "Modelos", titulo: "Começar de um modelo pronto", aoClicar: modelos }), botao({ icone: "bi-stars", texto: "Sugerir outro", titulo: "O sistema monta outro, nesta medida", aoClicar: sortear }), botao({ icone: "bi-symmetry-vertical", texto: "Espelhar", titulo: "Trocar a esquerda com a direita", aoClicar: () => { o.blocos = B.espelhar(o.blocos, o.nx); E.blocoTocado = null; mexeu(); } }));
  /** As peças, com foto: um toque põe no melhor lugar; arrastando, vai para onde a mão soltar (no mapa ou no 3D). */
  function pecas(o) {
    const aberta = B.eAberta(o.area), serve = (t, m) => aberta || (camada === 0 ? m.camada === 0 || m.camada === 2 : m.camada === 1 || (m.camada === 2 && camada === 1)), base = (t) => ({ t, ...(B.BLOCOS[t].camada === 1 && camada === 2 ? { n: 2 } : {}) });
    return el("aside", { class: "aq-mt-pecas" }, el("h4", { text: `Pôr ${chama().no}` }), el("p", { class: "aq-mini", text: "Toque para pôr no melhor lugar ou arraste para onde quiser." }), E.partes.galeria(o, { rotulo: `Pôr ${chama().no}`, serve, ouvir: (t) => ({ click: () => { if (performance.now() - levou > 250) E.partes.por(area(), base(t)); }, pointerdown: (e) => arrastarNova(e, base(t)), dragstart: (e) => e.preventDefault() }) }));
  }
  function arrastarNova(e, base) {
    if (e.button !== 0 || e.pointerType === "touch") return; const x0 = e.clientX, y0 = e.clientY; let voa = null, plano = null, sobre = false; const onde = (ev) => {
      const g = caixa.querySelector(".aq-mt-grade"), r = g.getBoundingClientRect(), o = area(); if (ev.clientX > r.left && ev.clientX < r.right && ev.clientY > r.top && ev.clientY < r.bottom) return [((ev.clientX - r.left) / r.width) * o.nx, ((ev.clientY - r.top) / r.height) * o.nz];
      if (document.elementFromPoint(ev.clientX, ev.clientY) !== raiz.querySelector("canvas")) return null; const p = palco.noChao(ev, o.area === "parque" ? o.andar || 0.95 : 0); if (!p) return null; const m = emModulos(o, ...p); return m[0] > -0.4 && m[1] > -0.4 && m[0] < o.nx + 0.4 && m[1] < o.nz + 0.4 ? m : null; };
    const anda = (ev) => { if (!voa) { if (Math.hypot(ev.clientX - x0, ev.clientY - y0) < 9) return; voa = el("div", { class: "aq-mt-voa" }, E.partes.foto(base.t), el("strong", { text: nomeDoBloco(base) })); document.body.append(voa); } voa.style.transform = `translate(${ev.clientX + 12}px, ${ev.clientY + 12}px)`; const m = onde(ev); sobre = !!m; plano = m && planoDePorEm(area(), base, ...m); voa.classList.toggle("aq-mt-voa--nao", !!m && !plano); if (caixa) preve(plano); };
    const solta = () => { window.removeEventListener("pointermove", anda); window.removeEventListener("pointerup", solta); window.removeEventListener("pointercancel", solta); if (!voa) return; levou = performance.now(); voa.remove(); if (plano) { E.partes.fazer(area(), plano); return; } preve(null); if (sobre) avisar("aviso", "Não coube ali", `${nomeDoBloco(base)}: solte num espaço maior ou toque para eu achar o melhor lugar.`); };
    window.addEventListener("pointermove", anda); window.addEventListener("pointerup", solta); window.addEventListener("pointercancel", solta);
  }
  /** O mapa como ficaria se a mão soltasse agora. */
  function preve(plano) { const g = caixa.querySelector(".aq-mt-grade"), o = area(); if (!g) return; g.replaceChildren(...cartoes(plano ? { ...o, blocos: plano.blocos } : o, g, plano && plano.b)); }

  /* ------------------------------------------------ o mapa */
  const lugar = (b) => ({ "--x": b.x, "--z": b.z, "--w": b.w, "--d": b.d, "--cor": b.cor && /^#/.test(b.cor) ? b.cor : B.BLOCOS[b.t].cor });
  function planta(o) {
    const [mx, mz] = B.moduloDe(o), grade = el("div", { class: "aq-mt-grade", estilo: { "--nx": o.nx, "--nz": o.nz, "--prop": mx / mz } }), folha = el("div", { class: "aq-mt-planta" }, B.eAberta(o.area) ? null : fichas({ classe: "aq-mt-camadas", rotulo: "Andar", valor: String(camada), opcoes: CAMADAS.map(([v, ic, nome]) => { const n = o.blocos.filter((b) => camadaDe(b) === +v).length; return { v, icone: ic, nome: nome + (n ? ` · ${n}` : "") }; }), aoMudar: (v) => { camada = +v; E.tocarBloco(null); desenhar(); } }), el("div", { class: "aq-mt-folha", estilo: { "--nx": o.nx, "--nz": o.nz } }, el("small", { class: "aq-mt-fundo", text: "fundo" }), grade, el("small", { class: "aq-mt-frente", text: "frente" })));
    grade.addEventListener("pointerdown", (e) => { if (e.target === grade && vez()) E.tocarBloco(null); }); grade.append(...cartoes(o, grade)); return folha;
  }
  /** As sombras (outro andar) atrás; as camas depois; as atrações por cima. */
  function cartoes(o, grade, novo = null) { const l = o.blocos.map((b, i) => [b, i]), viva = (b) => camadaDe(b) === camada || camadaDe(b) === 9; return [...l.filter(([b]) => !viva(b)).map(([b]) => el("span", { class: "aq-mt-sombra", estilo: lugar(b), title: nomeDoBloco(b) })), ...l.filter(([b]) => viva(b)).sort((a, b) => (b[0].t === "camas") - (a[0].t === "camas")).map(([b]) => cartao(o, b, grade, novo))]; }
  function cartao(o, b, grade, novo) {
    const m = B.BLOCOS[b.t], nome = b.t === "loja" ? NOMES_DAS_LOJAS[b.loja] || m.nome : nomeDoBloco(b), eu = novo ? b === novo : b === vez(), k = el("button", { type: "button", class: `aq-mt-bloco${b.t === "camas" ? " aq-mt-bloco--cama" : ""}${m.vira ? " aq-mt-bloco--vira" : ""}${novo && eu ? " aq-mt-bloco--vai" : ""}`, "aria-pressed": String(eu), "aria-label": nome, title: nome, estilo: lugar(b) }, icone(m.icone), el("span", { text: CURTO[b.t] || nome }), m.vira ? el("i", { class: "aq-mt-seta bi " + SETAS[b.vira || m.padrao || "frente"] }) : null);
    if (eu && !novo && estica(b)) for (const lado of ["x", "z", "xz"]) k.append(el("i", { class: "aq-mt-puxa aq-mt-puxa--" + lado, dados: { lado } }));
    k.addEventListener("click", (e) => { if (e.detail === 0) E.tocarBloco(area(), b); }); if (!novo) k.addEventListener("pointerdown", (e) => pegar(e, b, k, grade)); return k;
  }
  /** Arrastar (ou esticar) no mapa: as vizinhas já aparecem onde vão ficar; soltar vale. */
  function pegar(e, b, k, grade) {
    if (e.button) return; e.preventDefault(); e.stopPropagation(); const o = area(), cx = grade.clientWidth / o.nx, cz = grade.clientHeight / o.nz, puxa = e.target.dataset.lado, x0 = e.clientX, y0 = e.clientY; let plano = null, mexe = false, chave = ""; if (o.travado) { E.tocarBloco(o, b); E.partes.preso(o); return; } k.setPointerCapture(e.pointerId); puxando = true;
    const anda = (ev) => {
      if (!mexe && Math.hypot(ev.clientX - x0, ev.clientY - y0) < 5) return; mexe = true; const dx = (ev.clientX - x0) / cx, dz = (ev.clientY - y0) / cz; let q = null;
      if (puxa) { const n = { x: b.x, z: b.z, w: puxa.includes("x") ? Math.max(1, Math.min(o.nx - b.x, Math.round(b.w + dx))) : b.w, d: puxa.includes("z") ? Math.max(1, Math.min(o.nz - b.z, Math.round(b.d + dz))) : b.d }; q = planoDeMedir(o, b, n); if (q) for (const [c, v] of Object.entries(lugar(n))) if (c !== "--cor") k.style.setProperty(c, v); } else { q = planoDeMover(o, b, b.x + dx, b.z + dz); k.style.setProperty("--x", b.x + dx); k.style.setProperty("--z", b.z + dz); }
      k.classList.add("aq-mt-bloco--na-mao"); k.classList.toggle("aq-mt-bloco--nao", !q); if (q) plano = q; const nova = q ? JSON.stringify(q.b) : "nao"; if (nova === chave) return; chave = nova; const d = q ? { ...o, blocos: q.blocos } : o; for (const x of [...grade.children]) if (x !== k) x.remove(); grade.append(...cartoes({ ...d, blocos: d.blocos.filter((y) => y !== b) }, grade, q ? q.b : {})); if (puxa && q) for (const x of grade.querySelectorAll(".aq-mt-bloco--vai")) x.remove();
    };
    const solta = (ev) => { k.removeEventListener("pointermove", anda); k.removeEventListener("pointerup", solta); k.removeEventListener("pointercancel", solta); puxando = false; const nao = k.classList.contains("aq-mt-bloco--nao"); if (!mexe || ev.type === "pointercancel") { E.tocarBloco(area(), b); return; } if (nao || !plano) { avisar("aviso", "Não coube ali", "Voltou para onde estava."); E.tocarBloco(area(), b); return; } E.partes.fazer(area(), plano); };
    k.addEventListener("pointermove", anda); k.addEventListener("pointerup", solta); k.addEventListener("pointercancel", solta);
  }

  /* ------------------------------------------------ a peça da vez */
  function daPeca(o, b) { return [el("div", { class: "aq-mt-quem" }, E.partes.foto(b.t), el("div", {}, el("strong", { text: nomeDoBloco(b) }), el("small", { text: medidaDe(o, b) })), botao({ icone: "bi-x-lg", titulo: "Soltar a escolha", classe: "aq-botao--icone", aoClicar: () => E.tocarBloco(null) })), E.partes.botoes(o, b), ...E.partes.ajustes(o, b)].filter(Boolean); }
  const medidaDe = (o, b) => { const e = comoElemento(o, b); return `${metros(e.w)} × ${metros(e.d)} m`; };
  /* ------------------------------------------------ o brinquedo todo */
  function doTodo(o) {
    const lw = E.limites(o, "w"), V = B.medidasDe(o.area), ab = B.eAberta(o.area), pq = o.area === "parque", mu = o.area === "mundo", voltas = pq ? VOLTA_DO_PARQUE : mu ? MARES : B.BASES, emVolta = pq ? "Em volta" : mu ? "O mar" : "Base", ux = Math.max(1, ...o.blocos.map((b) => b.x + b.w)), uz = Math.max(1, ...o.blocos.map((b) => b.z + b.d)), pe = E.doc.espaco.pe_direito || 4, est = pecasDaArea(o, E.doc.espaco, E.doc.tema);
    const muda = (campo, n, usados) => (v) => { const q = Math.round(v); if (q < usados) { avisar("aviso", "Há peças na ponta", "Tire ou diminua a que está na ponta para encolher."); desenhar(); return; } const novo = a3(q * B.moduloDe(o)[campo === "w" ? 0 : 1] + V.coluna); if (novo > lw[1] + 0.01) { avisar("aviso", "Passou do tamanho máximo", `Vai até ${metros(lw[1])} m.`); desenhar(); return; } o[campo] = novo; o[n] = q; mexeu(); }, metro = (campo, n) => (v) => { const k = (v - V.coluna) / o[n]; o[campo] = v; if (k < V.menor || k > V.maior) B.ajustarMalha(o); mexeu(); };
    return [el("p", { class: "aq-mini", text: `Toque numa ${chama().uma}, no mapa ou no 3D, para mudar só ela.${pq ? " O que ficar vazio no mapa é corredor." : mu ? ` O que ficar vazio no mapa é ${MARES[o.base || ""].toLowerCase()}.` : ""}` }), el("h4", { class: "aq-subtitulo", text: `Tamanho ${chama().do}` }),
      el("div", { class: "aq-grade2" }, campoMedida({ rotulo: "Largura", valor: o.w, min: 1.1, max: lw[1], passo: 0.1, aoMudar: metro("w", "nx") }), campoMedida({ rotulo: "Fundo", valor: o.d, min: 1.0, max: lw[1], passo: 0.1, aoMudar: metro("d", "nz") }), campoMedida({ rotulo: "Divisões na largura", valor: o.nx, min: 1, max: 40, passo: 1, casas: 0, unidade: "", aoMudar: muda("w", "nx", ux) }), campoMedida({ rotulo: "Divisões no fundo", valor: o.nz, min: 1, max: 40, passo: 1, casas: 0, unidade: "", aoMudar: muda("d", "nz", uz) }), campoMedida({ rotulo: pq ? "Altura dos pórticos" : "Altura", valor: o.alto || est.topo || o.h, min: pq ? 2.3 : 1.8, max: Math.max(1.8, pe), passo: 0.05, aoMudar: (v) => { o.alto = v; mexeu(); } }), campoMedida({ rotulo: pq ? "Altura do piso" : "Piso de cima", valor: o.andar || est.andar || 1.5, min: pq ? 0.4 : 0.9, max: pq ? 1.4 : mu ? Math.max(0.9, a3((o.alto || pe) - 1.2)) : 5, passo: 0.05, aoMudar: (v) => { o.andar = v; mexeu(); } })),
      el("div", { class: "aq-campo" }, el("span", { text: emVolta }), fichas({ rotulo: emVolta, valor: o.base || "", opcoes: Object.entries(voltas).map(([v, nome]) => ({ v, nome })), aoMudar: (v) => { if (v) o.base = v; else delete o.base; mexeu(); } })),
      ab ? null : campoTexto({ rotulo: "Nome na placa", valor: o.texto || "", limite: 24, dica: "LAZER & SPORT", aoMudar: (t) => { if (t) o.texto = t; else delete o.texto; mexeu(); } }),
      el("div", { class: "aq-campo" }, el("span", { text: "Cores" }), fichas({ classe: "aq-fichas--temas", rotulo: "Cores", valor: o.tema || "", opcoes: [{ v: "", nome: "Cores do projeto" }, ...Object.entries(TEMAS).map(([v, t]) => ({ v, nome: t.nome, cores: [t.casa.coluna, ...t.casa.pisos.slice(0, 2), t.casa.toboga] }))], aoMudar: (v) => { if (v) o.tema = v; else delete o.tema; delete o.pintura; mexeu(); } }))].filter(Boolean);
  }
  /** O que falta para o brinquedo funcionar (sem escada, sem descida, peça solta...), com o conserto de um toque quando há um. */
  function recado() {
    const o = area(), p = o && caixa && caixa.querySelector(".aq-mt-planta"); if (!p) return; const est = pecasDaArea(o, E.doc.espaco, E.doc.tema), sem = E.partes.semEscada(o), solto = sem ? { texto: "O parque está sem a escada de entrada.", conserto: E.partes.bEscada(o) } : doSolto(E, o, mexeu), l = est.avisos || [];
    const texto = solto ? solto.texto : l.length ? l[0] + (l.length > 1 ? ` (e mais ${l.length - 1})` : "") : !o.blocos.length ? `Escolha a primeira ${chama().uma}.` : o.area === "parque" ? "Dá para chegar em todas as atrações e todo salto cai na espuma." : o.area === "mundo" ? "Tudo ligado: dá para chegar em todas e toda descida cai livre." : "Tudo encaixado: tem como subir e como descer.";
    p.append(el("div", { class: "aq-mt-recado", role: "status", dados: { nivel: solto || l.length ? "aviso" : "ok" } }, icone(solto || l.length ? "bi-exclamation-triangle" : "bi-check-circle"), el("span", { text: texto }), solto && solto.conserto));
  }
  function sortear() { const o = area(); if (o.travado) { E.partes.preso(o); return; } o.semente = 1 + Math.floor(Math.random() * 99999); o.blocos = B.comporArea(o.area, o.nx, o.nz, o.area === "parque" ? E.doc.espaco.pe_direito || 4 : o.alto || 3.2, {}, o.semente); E.blocoTocado = null; mexeu(); avisar("info", "Montei outro nesta medida", "Não gostou? Dá para voltar.", { rotulo: "Desfazer", aoClicar: () => E.desfazer() }); }
  function modelos() {
    const j = janela(raiz, { titulo: "Começar de um modelo", sub: "O modelo entra inteiro, na medida dele, e você muda o que quiser.", classe: "aq-janela--larga" });
    j.corpo.append(el("div", { class: "aq-mt-modelos" }, Object.entries(B.modelosDa(area().area)).map(([k, m]) => el("button", { type: "button", on: { click: async () => { if (area().blocos.length && !(await confirmar({ titulo: "Trocar pelo modelo?", texto: `${m.nome}, ${m.sub}. O que está montado sai; dá para desfazer.`, confirmar: "Trocar", cancelar: "Deixar como está" }))) return; j.fechar(); B.usarModelo(area(), k); E.blocoTocado = null; camada = 0; mexeu(); olhar(); } } }, fotoDoModelo(m, k), el("strong", { text: m.nome }), el("small", { text: m.sub })))));
  }
  function fotoDoModelo(m, k) { const q = el("span", { class: "aq-el-foto" }, miniatura(m)), a = area().area; E.fotoDe(`modelo-${a}-${k}`, () => [B.usarModelo(novaArea(a, 4, 2, { semente: 7 }), k)]).then((u) => { if (u) { q.replaceChildren(el("img", { src: u, alt: "", draggable: "false" })); q.classList.add("aq-el-foto--pronta"); } }).catch(() => null); return q; }
  /** A parte da tela que o 3D tem com o montador aberto. */
  const margens = () => { const q = (c, m) => { const n = caixa && caixa.querySelector(c); return n ? n.clientWidth + 18 : m; }; return matchMedia("(max-width: 900px)").matches ? { esq: 6, dir: 6, topo: 14, baixo: (caixa ? caixa.clientHeight : 0) + 8 } : { esq: q(".aq-mt-pecas", 254), dir: q(".aq-mt-direita", 400), topo: 76, baixo: 70 }; };
  return { abrir, fechar, margens, preve: (plano) => { if (caixa) preve(plano); }, get aberto() { return !!caixa; }, get id() { return caixa ? id : ""; } };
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
export const rotuloDaCor = (t) => (B.BLOCOS[t].fam === "mundo" ? "Cor desta peça" : B.BLOCOS[t].cores ? "Cor da borda" : "Cor do piso desta parte");
/** O feitio em fotos: o mesmo bloco, em cada formato que a fábrica faz. */
export function fotosDosFeitios(E, b, aoMudar) {
  const m = B.BLOCOS[b.t], vez = b.feitio || m.feitios[0];
  return el("div", { class: "aq-campo" }, el("span", { text: "Formato" }), el("div", { class: "aq-feitios", role: "group", "aria-label": "Formato" }, m.feitios.map((f) => {
    const q = el("span", { class: "aq-el-foto", estilo: { "--cor": m.cor } }, icone(m.icone)); E.fotoDe(`el-${b.t}-${f}-${b.cor || ""}`, () => { const e = E.elemento(b.t); e.blocos[0].feitio = f; if (b.cor) e.blocos[0].cor = b.cor; return [e]; }).then((u) => { if (u) { q.replaceChildren(el("img", { src: u, alt: "", draggable: "false" })); q.classList.add("aq-el-foto--pronta"); } }).catch(() => null);
    return el("button", { type: "button", "aria-pressed": String(f === vez), title: NOMES_DOS_FEITIOS[f] || f, on: { click: () => aoMudar(f) } }, q, el("span", { text: NOMES_DOS_FEITIOS[f] || f })); })));
}
/** A ficha da peça: o que faz, como a criança brinca e o que a fábrica põe. Sem ficha, não aparece. */
export function fichaDaVida(b) { return fichaDe(vidaDo(b)); }
/** A mesma ficha, de qualquer { faz, como, mecanismo }: o bloco, a fachada. */
export function fichaDe(v) { return v && el("dl", { class: "aq-vida" }, [["bi-stars", "O que faz", v.faz], ["bi-emoji-smile", "Como brinca", v.como], ["bi-tools", "O que a fábrica põe", v.mecanismo]].filter((q) => q[2]).map(([ic, t, x]) => el("div", {}, icone(ic), el("dt", { text: t }), el("dd", { text: x })))); }
