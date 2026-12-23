/* ======================================================================
   AS IDEIAS: a janela em que a Arquiteta pensa à vista de todos, mostra o
   que achou e ouve a resposta. Uma conversa por sala, em rodadas:

     pensar      as etapas, a barra e a planta que está sendo tentada vêm
                 do próprio trabalho (cabeca.js): nada aqui é encenado
     comparar    cada ideia com a foto de quem chega, a planta e as notas
     gostei      por parte (o brinquedo, as máquinas, as cores, a arrumação):
                 em duas ideias ou mais, mescla; numa só, refaz mantendo
     recusar     diz por quê e pensa de novo, sem perder as rodadas de antes
     usar        vira o projeto (um passo do desfazer)
     salvar      um toque guarda as 3 (ou uma), e daí é mandar para o
                 cliente ou achar depois em "Modelos salvos" (opcoes.js)

   Tudo o que a pessoa decide vira lição para as próximas (E.ensinar).
   ====================================================================== */
import * as M from "./motor.js";
import * as P from "./pensar.js";
import { desenharParque, plantaUsada } from "./desenhista.js";
import { LINHAS } from "./repertorio.js";
import { TEMAS } from "./casa.js";
import { plantaSvg } from "./planta.js";
import { historiaDe } from "./historia.js";
import { abrirGuardar, abrirOpcoes, estaSalva, janelaPorCima, olhar, salvarIdeias } from "./opcoes.js";
import { abrirMandar } from "./mandar.js";
import { el, icone, botao, fichas, campoTexto, janela, avisar } from "./ui.js";

/** As etapas do trabalho, na ordem em que a cabeça avisa (`fase`). */
const ETAPAS = { ia: "Perguntar à inteligência artificial", sala: "Medir a sala", aprendi: "Lembrar do que a equipe decidiu", conceitos: "Pensar nos caminhos", montar: "Montar as plantas na medida real", mescla: "Encaixar as partes juntas", criticar: "Criticar e descartar", melhorar: "Melhorar as finalistas", pronto: "Escolher" };
const ROTEIRO = { pensar: ["sala", "aprendi", "conceitos", "montar", "criticar", "melhorar", "pronto"], mesclar: ["mescla", "criticar", "melhorar", "pronto"] };
const VISTAS = [["chega", "De quem chega", "bi-door-open"], ["alto", "Do alto", "bi-box"], ["fundo", "Do outro lado", "bi-arrow-repeat"], ["planta", "A planta", "bi-grid-1x2"]];
const FRESCOR = 180, PEQUENAS = ["baby", "kids", "camakids"], CONTRARIAS = { maior: "menor", menor: "maior", mais_maquinas: "menos_maquinas", menos_maquinas: "mais_maquinas", apertado: "vazio", vazio: "apertado" };
const maiuscula = (t) => (t ? t[0].toUpperCase() + t.slice(1) : ""), lista = (l) => (l.length > 1 ? l.slice(0, -1).join(", ") + " e " + l.at(-1) : l[0] || ""), plural = (n, um, varios) => `${n} ${n === 1 ? um : varios}`;

export function criarIdeias(E, { montarPedido, aoMudar = () => {} }) {
  let S = null, j = null, topo = null, vez = 0, vista = "", voltarDaqui = null, camera = Promise.resolve(), relogio = 0, faixa = null;
  const celular = () => matchMedia("(max-width: 900px)").matches, travados = () => E.doc.objetos.filter((o) => o.travado);
  const chaveDaSala = () => JSON.stringify([E.doc.espaco, travados()]);
  /** A conversa desta sala. Mudou a sala (ou o que está travado), as ideias de antes não servem mais. */
  function conversa() { if (S && S.chave === chaveDaSala()) return S; if (S) for (const r of S.rodadas) for (const i of r.ideias) for (const u of Object.values(i.fotos)) URL.revokeObjectURL(u); S = { chave: chaveDaSala(), rodadas: [], salvou: 0, vendo: 0, n: 0, marcas: new Map(), queixas: [], falas: [], recusadas: new Map(), ensinei: new Set() }; return S; }
  const quantas = () => (S && S.chave === chaveDaSala() ? new Set(S.rodadas.flatMap((r) => r.ideias)).size : 0), rodada = () => S.rodadas[S.vendo], todas = () => [...new Set(S.rodadas.flatMap((r) => r.ideias))];

  /* ================================================== a janela */
  function abrir() {
    conversa(); if (!S.rodadas.length) { gerar(); return; } moldura(); mostrarIdeias();
  }
  function moldura() {
    if (j) return; const s = E.sala(); j = janela(E.raiz, { titulo: "As ideias", sub: `${M.metros(s.x1 - s.x0)} × ${M.metros(s.z1 - s.z0)} m · ${M.m2(s.area)} m² · pé-direito ${M.metros(s.pe)} m`, classe: "aq-janela--gerador", aoFechar: fechou }); topo = el("nav", { class: "aq-gr-rodadas", "aria-label": "As rodadas" }); j.corpo.before(topo);
    window.addEventListener("keydown", tecla, true);
  }
  function fechou() { const pensava = vista === "pensando"; vez++; clearInterval(relogio); window.removeEventListener("keydown", tecla, true); j = null; vista = ""; if (pensava) { E.parar("pensar"); E.parar("mesclar"); } if (S) { S.salvou = 0; ensinarGostos(); } aoMudar(); }
  /** Esc, dentro de uma ideia ou da recusa, volta um passo em vez de fechar tudo. */
  function tecla(e) { if (e.key !== "Escape" || !voltarDaqui || document.querySelector(".ls-aviso-janela, .modal.show") || [...E.raiz.querySelectorAll(".aq-janela-fundo")].at(-1) !== j.caixa.parentNode) return; e.stopPropagation(); e.preventDefault(); voltarDaqui(); }
  function cena(nome, titulo, { corpo = [], pe = [], volta = null }) { vista = nome; voltarDaqui = volta; j.caixa.dataset.vista = nome; j.caixa.querySelector("h3").textContent = titulo; j.corpo.replaceChildren(...corpo.filter(Boolean)); j.pe.replaceChildren(...pe.filter(Boolean)); mostrarSalvou(); j.corpo.scrollTop = 0; mostrarRodadas(); }
  function mostrarRodadas() { topo.hidden = !(vista === "ideias" && S.rodadas.length > 1); if (topo.hidden) return; topo.replaceChildren(fichas({ rotulo: "Rodadas", opcoes: S.rodadas.map((r, i) => ({ v: i, nome: `${i + 1}ª rodada`, sub: r.nome })), valor: S.vendo, aoMudar: (v) => { S.vendo = v; mostrarIdeias(); } })); const a = topo.querySelector('[aria-pressed="true"]'); if (a) requestAnimationFrame(() => { a.parentNode.scrollLeft = a.offsetLeft - 16; }); }

  /* ================================================== pensando, à vista */
  /** `fazer(tela, vivo)` devolve o pedido pronto (ou null, se já desistiram); `depois(r)` recebe a resposta. */
  async function rodar(tarefa, { titulo, comIA = false, fazer, depois, deNovo }) {
    moldura(); S.salvou = 0; const minha = ++vez, vivo = () => minha === vez && !!j, tela = mostrarPensando(tarefa, titulo, comIA);
    try { const pedido = await fazer(tela, vivo); if (!vivo() || !pedido) return; const r = await E.pensando(tarefa, pedido, { aoAndar: (m) => { if (vivo()) tela.andar(m); } }); if (!vivo()) return; clearInterval(relogio); depois(r); } catch (e) {
      if (!vivo()) return; clearInterval(relogio); if (e.parado) { if (S.rodadas.length) mostrarIdeias(); else mostrarRecado("bi-stop-circle", "Parei", "Nada foi guardado. Quando quiser, eu começo de novo.", deNovo, "Pensar"); return; }
      console.warn("o gerador parou", e); mostrarRecado("bi-exclamation-triangle", "Não consegui terminar de pensar", "Alguma coisa travou no meio da conta. O seu projeto não mudou, e as ideias que já estavam prontas continuam guardadas.", deNovo, "Tentar de novo");
    }
  }
  function mostrarPensando(tarefa, titulo, comIA) {
    const etapas = new Map(), roteiro = [...(comIA ? ["ia"] : []), ...ROTEIRO[tarefa]], ol = el("ol", { class: "aq-gr-etapas" }), barra = el("i"), porCento = el("b", { text: "0%" }), agora = el("p", { class: "aq-gr-agora", "aria-live": "polite" }), planta = el("div", { class: "aq-gr-tentativa" }), nPlantas = el("b", { text: "0" }), nFora = el("b", { text: "0" }), nTempo = el("b", { text: "0 s" }), t0 = performance.now();
    const por = (k, nome) => { const t = el("small"), li = el("li", { dados: { estado: "" } }, el("span", { class: "aq-gr-marca" }), el("div", {}, el("strong", { text: nome }), t)); etapas.set(k, { li, t }); ol.append(li); }; for (const k of roteiro) por(k, ETAPAS[k]);
    const marcar = (k, estado) => { const e = etapas.get(k); if (!e || e.li.dataset.estado === estado) return; e.li.dataset.estado = estado; e.li.firstChild.replaceChildren(...(estado === "feito" ? [icone("bi-check-lg")] : estado === "falhou" ? [icone("bi-dash-lg")] : [])); };
    const doc = (objetos, tema) => ({ espaco: E.doc.espaco, tema: tema || E.doc.tema, objetos }); let atual = "", tentada = 0, guardada = null, espera = 0;
    const desenhar = () => { espera = 0; if (!guardada || !planta.isConnected) return; tentada = performance.now(); const o = guardada; guardada = null; try { planta.replaceChildren(plantaSvg(doc(o.objetos, o.tema), E.catalogo, { cotas: true, nomes: true })); } catch { /* a planta seguinte aparece */ } };
    planta.append(plantaSvg(doc(travados()), E.catalogo));
    const tela = {
      etapa(k, texto = "", estado = "agora") { if (!etapas.has(k)) por(k, ETAPAS[k] || maiuscula(texto) || k); if (k !== atual) { if (atual && etapas.get(atual).li.dataset.estado === "agora") marcar(atual, "feito"); atual = k; } marcar(k, estado); if (texto) { etapas.get(k).t.textContent = texto; agora.textContent = texto; } const li = etapas.get(k).li, cx = ol.parentNode; if (cx && !celular()) cx.scrollTop = Math.max(0, li.offsetTop + li.offsetHeight - cx.offsetTop - cx.clientHeight); },
      /** O que já está decidido antes de começar: o que fica no lugar, ou as partes que vão se juntar. */
      comeco(objetos, tema) { if (objetos.length) { guardada = { objetos, tema }; desenhar(); } },
      andar(m) {
        if (m.fase) tela.etapa(m.fase, m.texto); if (Number.isFinite(m.f)) { const f = Math.round(Math.min(1, Math.max(0, m.f)) * 100); barra.style.width = f + "%"; porCento.textContent = f + "%"; barra.parentNode.setAttribute("aria-valuenow", String(f)); }
        if (m.plantas !== undefined) nPlantas.textContent = String(m.plantas); if (m.fora !== undefined) nFora.textContent = String(m.fora);
        // a tentativa da vez: a mais nova, no ritmo que o olho acompanha
        const a = Array.isArray(m.amostra) ? m.amostra : m.amostra && m.amostra.objetos; if (a) { guardada = { objetos: a, tema: m.tema || (m.amostra && m.amostra.tema) }; if (!espera) espera = setTimeout(desenhar, Math.max(0, FRESCOR - (performance.now() - tentada))); }
      },
    };
    clearInterval(relogio); relogio = setInterval(() => { nTempo.textContent = `${Math.round((performance.now() - t0) / 1000)} s`; }, 500);
    const conta = (b, nome) => el("div", {}, b, el("span", { text: nome }));
    cena("pensando", titulo, { corpo: [el("div", { class: "aq-gr-pensando" }, el("figure", {}, planta, el("figcaption", {}, el("span", { class: "aq-gr-vivo" }), agora)), el("div", { class: "aq-gr-trabalho" }, el("div", { class: "aq-gr-barra" }, el("div", { role: "progressbar", "aria-label": "Andamento", "aria-valuemin": "0", "aria-valuemax": "100", "aria-valuenow": "0" }, barra), porCento), el("div", { class: "aq-gr-contas" }, conta(nPlantas, tarefa === "mesclar" ? "encaixes testados" : "plantas testadas"), conta(nFora, "descartadas"), conta(nTempo, "pensando")), ol))], pe: [botao({ icone: "bi-stop-fill", texto: "Parar", aoClicar: () => { E.parar(tarefa); if (vista === "pensando") { vez++; clearInterval(relogio); if (S.rodadas.length) mostrarIdeias(); else mostrarRecado("bi-stop-circle", "Parei", "Nada foi guardado. Quando quiser, eu começo de novo.", () => gerar(), "Pensar"); } } })] });
    return tela;
  }
  function mostrarRecado(ic, titulo, texto, deNovo, rotulo, mais = []) { cena("recado", titulo, { corpo: [el("div", { class: "aq-gr-recado" }, icone(ic), el("p", { text: texto }), ...mais)], pe: [botao({ texto: "Mudar o pedido", icone: "bi-sliders", aoClicar: () => { j.fechar(); E.abrirPainel("gerar"); } }), S.rodadas.length ? botao({ texto: "Voltar às ideias", icone: "bi-arrow-left", aoClicar: mostrarIdeias }) : null, deNovo ? botao({ texto: rotulo, icone: "bi-stars", classe: "aq-botao--magico", aoClicar: deNovo }) : null] }); }

  /* ================================================== os pedidos à cabeça */
  const medidaDaSala = () => { const s = E.sala(), p = s.portas[0]; return { largura: s.x1 - s.x0, fundo: s.z1 - s.z0, area_m2: Math.round(s.area * 10) / 10, pe_direito: s.pe, cantos: E.doc.espaco.contorno.length, pilares: s.obstaculos.length, entrada: p ? { x: Math.round((p.meio[0] - s.x0) * 100) / 100, z: Math.round((p.meio[1] - s.z0) * 100) / 100, largura: p.largura || 0 } : null }; };
  const resumoParaIA = (i) => ({ nome: i.nome, linha: i.linha || "", principal: i.principal, tema: i.tema, areas: i.objetos.filter((o) => o.tipo === "area").map((o) => `${M.nomeDe({ ...o, nome: "" }, E.catalogo)} ${M.metros(o.w)} x ${M.metros(o.d)} m`), maquinas: i.objetos.filter((o) => o.tipo === "item").length });
  /** O que a frase da pessoa quer dizer, nas queixas que a cabeça conhece. */
  function entender(texto) { if (!texto || !P.entenderQueixa) return []; try { const r = P.entenderQueixa(texto); return (Array.isArray(r) ? r : (r && r.queixas) || []).filter((k) => P.QUEIXAS[k]); } catch { return []; } }

  /**
   * Uma rodada nova. `linha`: refaz só aquela, as outras ideias vêm junto; `fixos`: o que ficou marcado como bom;
   * `troca`: a ideia que sai; `programa`: muda o pedido desta rodada.
   */
  async function pensar({ nome = "", linha = "", fixos = [], troca = null, programa = (p) => p, titulo = "Pensando nas ideias", de = null } = {}) {
    conversa(); const args = { nome, linha, fixos, troca, programa, titulo, de }, comIA = !!E.dados.tem_ia; let ped = null, licoes = null, ia = { estado: comIA ? "" : "sem" };
    await rodar("pensar", { titulo, comIA, deNovo: () => pensar(args), fazer: async (tela, vivo) => {
      ped = await montarPedido(); licoes = await E.licoes(); if (!vivo()) return null; const frase = [ped.obs, ...S.falas].filter(Boolean).join(". "), queixas = [...new Set([...entender(ped.obs), ...S.queixas])], evitar = [...S.recusadas.values()].map((i) => ({ digital: i.digital, principal: i.principal, tema: i.tema, linha: i.linha || "", conceito: i.conceito, nome: i.nome })); let daIA = [];
      if (comIA) {
        tela.etapa("ia", "Mandei a medida da sala, o pedido e o que você escreveu. O cadastro do cliente não vai. Esperando a resposta."); try { const r = await E.pedir("pensar", { pedido: JSON.stringify({ ...ped.paraIA, ...(linha ? { linhas: [linha] } : {}), sala: medidaDaSala(), ja_no_projeto: [...travados(), ...fixos].map((o) => M.nomeDe({ ...o, nome: "" }, E.catalogo)), recusadas: [...S.recusadas.values()].slice(-9).map(resumoParaIA), queixas: queixas.map((k) => P.QUEIXAS[k]), comentario: frase.slice(0, 400) }) }); daIA = r.conceitos || []; ia = { estado: "sim", texto: r.leitura || "", n: daIA.length }; if (vivo()) tela.etapa("ia", `Ela propôs ${plural(daIA.length, "caminho", "caminhos")}: ${lista(daIA.map((c) => c.nome))}.`, "feito"); } catch (e) { ia = { estado: "falhou", texto: e.message }; if (vivo()) tela.etapa("ia", "Não respondeu agora. Sigo com o cérebro da casa.", "falhou"); }
        if (!vivo()) return null; if (ia.estado === "sim") { try { const l = await desenharParque(E, ped, { linhas: linha ? [linha] : ped.linhas, fixos: [...travados(), ...fixos.filter((o) => !o.travado)], disse: frase, vivo, diga: (t) => { if (vivo()) tela.etapa("ia", t); } }); if (l.length) { ped.programa.opcoes.parque = { ...(ped.programa.opcoes.parque || {}), plantas: l }; if (vivo()) tela.etapa("ia", `Ela também desenhou ${plural(l.length, "planta", "plantas")} de parque, e ${l.length > 1 ? "elas passaram" : "ela passou"} na conferência.`, "feito"); } } catch (e) { console.warn("a planta da inteligência artificial não veio", e.message); if (vivo()) tela.etapa("ia", "As ideias vieram, a planta não. Desenho o parque aqui mesmo.", "feito"); } if (!vivo()) return null; }
      }
      const daSala = [...travados(), ...fixos.filter((o) => !o.travado)]; tela.comeco(daSala); return { espaco: E.doc.espaco, programa: programa(ped.programa), fixos: daSala, licoes: licoes.licoes, referencias: licoes.referencias, daIA, linhas: linha ? [linha] : ped.linhas, quantas: linha ? 1 : 3, rodada: S.rodadas.length, folego: Math.min(2.2, 1 + 0.4 * S.rodadas.filter((r) => r.pensada).length), evitar, queixas, comentario: frase, outrosTemas: Object.keys(TEMAS) };
    }, depois: (r) => {
      // a sala em que nada cabe volta com plantas vazias: isso não é ideia
      const novas = (r.ideias || []).filter((d) => d.objetos.some((o) => !o.travado)).map((d) => ideiaNova(d, ped)); if (!novas.length) { nadaCoube(r, args); return; } if (de) for (const i of novas) i.de = de(i);
      const antes = troca ? rodada().ideias : [], ficam = troca ? antes.filter((i) => i !== troca) : [], onde = troca ? Math.max(0, antes.indexOf(troca)) : 0, ideias = troca ? [...ficam.slice(0, onde), ...novas, ...ficam.slice(onde)] : novas;
      S.rodadas.push({ nome: nome || (S.rodadas.length ? "outras ideias" : "a primeira"), ideias, passos: r.passos || [], plantas: r.plantas || 0, descartadas: r.descartadas || 0, licoes: r.licoes ?? licoes.licoes.length, ia, queixas: S.queixas.slice(), fala: S.falas.at(-1) || "", pensada: true }); S.vendo = S.rodadas.length - 1; mostrarIdeias();
    } });
  }
  const gerar = async () => { if (!(await salvarAntes())) return; conversa(); S.queixas = []; S.falas = []; pensar(); };
  function nadaCoube(r, args) {
    const s = E.sala(), p = (r.passos || []).filter((t) => t && !/^Fiquei com /.test(t)); mostrarRecado("bi-aspect-ratio", args.linha ? "Não achei outra ideia nessa linha" : "Nada coube nesta sala", args.linha ? "Todas as plantas novas ficaram apertadas ou iguais à que você já viu. As ideias de antes continuam guardadas." : `Em ${M.m2(s.area)} m², com pé-direito de ${M.metros(s.pe)} m, nenhuma planta passou na conferência${r.plantas ? `, e eu testei ${r.plantas}` : ""}. Tente um modelo menor, tire um pedido ou confira a medida da sala.`, null, "", [p.length ? comoCheguei({ passos: p, plantas: r.plantas || 0, descartadas: r.descartadas || 0 }) : null, args.linha ? null : botao({ icone: "bi-bounding-box", texto: "Conferir a sala", aoClicar: () => { j.fechar(); E.abrirPainel("espaco"); } })].filter(Boolean));
  }

  /* ================================================== a ideia e as partes dela */
  function ideiaNova(d, ped) {
    const doc = { ...E.doc, espaco: JSON.parse(JSON.stringify(E.doc.espaco)), tema: d.tema || E.doc.tema, programa: ped.modelo, gerador: ped.gerador, objetos: d.objetos }; delete doc.ambiente; if (d.ambiente || d.ceu) doc.ambiente = { ...(d.ambiente || {}), ...(d.ceu ? { ceu: d.ceu } : {}) };
    const dela = plantaUsada(((ped.programa.opcoes || {}).parque || {}).plantas, d.objetos), i = { ...d, ...(dela ? { porque: [dela.ideia, ...(d.porque || [])].filter(Boolean), daIA: true } : {}), linha: LINHAS[d.linha] ? d.linha : "", n: ++S.n, doc, fotos: {}, de: null, avisa: [] }; i.partes = partesDe(i); return i;
  }
  /** As partes que a pessoa pode dizer que gostou: { k, nome, icone, objetos }. */
  function partesDe(i) {
    const areas = i.objetos.filter((o) => o.tipo === "area" && !o.travado), itens = i.objetos.filter((o) => o.tipo === "item" && !o.travado), tam = (o) => o.w * o.d, brinca = areas.filter((o) => !PEQUENAS.includes(o.area)), maior = [...(brinca.length ? brinca : areas)].sort((a, b) => tam(b) - tam(a))[0], chave = i.principal && areas.some((o) => o.area === i.principal) ? i.principal : maior && maior.area, l = [];
    const nomes = (v) => { const m = new Map(); for (const o of v) m.set(E.nome(o), (m.get(E.nome(o)) || 0) + 1); return lista([...m].map(([n, q]) => (q > 1 ? `${q} × ${n}` : n))); }, por = (k, ic, objetos, nome = nomes(objetos)) => { if (objetos.length) l.push({ k, icone: ic, nome, objetos }); };
    por("principal", "bi-bricks", areas.filter((o) => o.area === chave)); por("pequenos", "bi-balloon-heart", areas.filter((o) => o.area !== chave && PEQUENAS.includes(o.area))); for (const a of new Set(areas.filter((o) => o.area !== chave && !PEQUENAS.includes(o.area)).map((o) => o.area))) por("area-" + a, "bi-boxes", areas.filter((o) => o.area === a));
    const faz = i.objetos.filter((o) => o.tipo === "apoio" && !o.travado && ["fazdeconta", "pequenos"].includes((M.APOIO[o.apoio] || {}).grupo)); por("maquinas", "bi-joystick", itens, itens.length === 1 ? E.nome(itens[0]) : `As ${itens.length} máquinas`); por("faz", "bi-shop-window", faz, faz.length === 1 ? E.nome(faz[0]) : "O faz de conta");
    if (i.tema) l.push({ k: "cores", icone: "bi-palette", nome: `As cores: ${(TEMAS[i.tema] || {}).nome || i.tema}`, objetos: [] }); l.push({ k: "arrumacao", icone: "bi-columns-gap", nome: "A arrumação", objetos: [] }); return l;
  }
  const marcasDe = (i) => S.marcas.get(i.n) || new Set(), marcadas = () => todas().filter((i) => marcasDe(i).size);
  const comMarca = (i) => i.partes.filter((p) => marcasDe(i).has(p.k));

  /* ================================================== comparar */
  function mostrarIdeias() {
    const r = rodada(), misturas = r.ideias.filter((i) => i.mescla), outras = r.ideias.filter((i) => !i.mescla), n = outras.length;
    cena("ideias", S.rodadas.length > 1 && r.nome ? maiuscula(r.nome) : misturas.length ? "Sua mescla e as outras ideias" : n === 3 ? "Três ideias para este espaço" : n === 1 ? "Uma ideia para este espaço" : `${n} ideias para este espaço`, { corpo: [legenda(r, n), ...misturas.map((i) => cartao(i, true)), el("div", { class: "aq-gr-ideias", dados: { n: String(Math.min(3, n)) } }, outras.map((i) => cartao(i)))] }); rodape(); fotografar(r.ideias);
  }
  function comoCheguei(r) { return el("details", { class: "aq-gr-passos" }, el("summary", {}, icone("bi-journal-text"), "Como eu cheguei aqui"), el("ol", {}, r.passos.map((t) => el("li", { text: t })))); }
  /** O que foi feito nesta rodada, com os números de verdade, e quem pensou. */
  function legenda(r, n) {
    const cerebro = r.ia.estado === "sim" ? ["bi-stars", `Com a inteligência artificial${r.ia.texto ? `: ${r.ia.texto}` : "."}`] : r.ia.estado === "falhou" ? ["bi-wifi-off", "A inteligência artificial não respondeu agora; segui com o cérebro da casa, que conhece as regras da fábrica."] : ["bi-cpu", `Pensei sem inteligência artificial: com as regras da fábrica${r.licoes ? ` e ${plural(r.licoes, "decisão", "decisões")} da equipe` : ""}.`];
    const pediu = [...r.queixas.map((k) => P.QUEIXAS[k]), r.fala && `“${r.fala}”`].filter(Boolean);
    return el("div", { class: "aq-gr-legenda" }, el("p", {}, icone("bi-rulers"), el("span", {}, el("b", { text: plural(r.plantas, "planta testada", "plantas testadas") }), r.descartadas ? `, ${plural(r.descartadas, "descartada", "descartadas")}` : "", n < 3 && r.pensada && !r.so ? `. ${n === 1 ? "Só esta passou" : "Só estas passaram"} na conferência e ${n === 1 ? "é" : "são"} diferente${n === 1 ? "" : "s"} do resto.` : ".")), el("p", {}, icone(cerebro[0]), el("span", { text: cerebro[1] })), pediu.length ? el("p", {}, icone("bi-chat-left-text"), el("span", {}, el("b", { text: "Você pediu: " }), pediu.join(" · "))) : null, r.passos.length ? comoCheguei(r) : null);
  }
  const seloDaLinha = (i) => { const l = LINHAS[i.linha]; return i.mescla ? el("span", { class: "aq-gr-linha" }, icone("bi-intersect"), "Mescla") : l ? el("span", { class: "aq-gr-linha", title: l.sub }, icone(l.icone), l.nome) : null; };
  /** A nota do cartão junta todos os critérios das barras: é a que põe as ideias em ordem. */
  const nota = (i) => { const n = Math.max(0, Math.min(100, Math.round(i.total ?? i.nota ?? 0))); return el("span", { class: "aq-gr-nota", title: "Junta passagem, uso do espaço, brincadeiras e o que se vê da entrada", dados: { nivel: n >= 80 ? "bom" : n >= 60 ? "medio" : "baixo" } }, el("small", { text: "Nota" }), String(n)); };
  function notas(i) { return el("dl", { class: "aq-gr-notas" }, Object.entries(i.criterios || {}).filter(([k]) => P.CRITERIOS[k]).map(([k, v]) => el("div", { dados: { nivel: v >= 80 ? "bom" : v >= 60 ? "medio" : "baixo" } }, el("dt", { text: P.CRITERIOS[k] }), el("dd", {}, el("i", { estilo: { "--v": `${Math.max(2, v)}%` } }), el("b", { text: String(v) }))))); }
  function brincadeiras(i, ate = 6) { const l = (i.brinca || []).map(maiuscula); return l.length ? el("ul", { class: "aq-gr-brinca", "aria-label": "O que dá para brincar" }, l.slice(0, ate).map((t) => el("li", { text: t })), l.length > ate ? el("li", { class: "aq-gr-resto", title: l.slice(ate).join(", "), text: `e mais ${l.length - ate}` }) : null) : null; }
  /** O que a pessoa (ou o cliente) pediu e o que desta planta atende: { entrou, faltou } (nichos.js, pedidoNaPlanta). */
  function doPedido(i) { const p = i.pedido || {}, tem = p.entrou || [], falta = p.faltou || []; if (!tem.length && !falta.length) return null; const min = (l) => lista(l.map((t) => t.toLowerCase())); return el("p", { class: "aq-gr-pediu", dados: { falta: falta.length ? "1" : "" } }, icone(falta.length ? "bi-exclamation-circle" : "bi-check2-circle"), el("span", {}, el("b", { text: falta.length ? "Do pedido, ficou de fora: " : "Tudo o que foi pedido entrou: " }), falta.length ? `${min(falta)}.${tem.length ? ` Entrou: ${min(tem)}.` : ""}` : `${min(tem)}.`)); }
  const naoCoube = (i) => [...new Map((i.fora || []).filter((f) => f.exigido).map((f) => [f.nome, f])).values()];
  function avisos(i, inteiro = false) { const f = naoCoube(i), erros = (i.problemas || []).filter((p) => p.nivel === "erro"); return el("div", { class: "aq-gr-avisos" }, erros.length ? el("p", { dados: { nivel: "erro" } }, icone("bi-exclamation-octagon"), el("span", {}, el("b", { text: "Precisa de acerto: " }), erros[0].texto)) : null, f.length ? el("p", { dados: { nivel: "fora" } }, icone("bi-box-arrow-up-right"), el("span", {}, el("b", { text: "Não coube: " }), inteiro ? f.map((x) => `${x.nome}${x.motivo ? ` (${x.motivo})` : ""}`).join("; ") : lista(f.map((x) => x.nome)))) : null, i.atencao ? el("p", { dados: { nivel: "atencao" } }, icone("bi-eye"), el("span", {}, el("b", { text: "Atenção: " }), i.atencao)) : null); }
  function gostei(i) { return el("div", { class: "aq-gr-gostei" }, el("h5", { text: "Gostei" }), fichas({ varias: true, rotulo: `O que você gostou na ideia ${i.n}`, opcoes: i.partes.map((p) => ({ v: p.k, nome: p.nome, icone: p.icone })), valor: [...marcasDe(i)], aoMudar: (v) => { if (v.length) S.marcas.set(i.n, new Set(v)); else S.marcas.delete(i.n); for (const c of j.corpo.querySelectorAll(`[data-ideia="${i.n}"]`)) c.dataset.gostei = v.length ? "1" : ""; if (vista === "ideias") rodape(); } })); }
  function origem(i) { return i.de && i.de.length ? el("ul", { class: "aq-gr-origem", "aria-label": "De onde veio cada parte" }, i.de.map((d) => el("li", { dados: { ficou: d.ficou } }, icone(d.ficou === "nao" ? "bi-x-circle" : d.icone), el("span", {}, el("b", { text: d.nome }), el("small", { text: `${d.ficou === "nao" ? "não coube junto" : d.ficou === "parte" ? d.quanto : /^(As|Os) /.test(d.nome) ? "vieram" : "veio"}${d.n ? ` da ideia ${d.n}` : ""}` }))))) : null; }
  function cartao(i, larga = false) {
    const foto = el("button", { type: "button", class: "aq-gr-foto", dados: { foto: String(i.n) }, title: "Ver de perto", "aria-label": `Ver de perto a ideia ${i.n}: ${i.nome}`, on: { click: () => mostrarUma(i) } }, seloDaLinha(i), nota(i), el("span", { class: "aq-gr-lupa" }, icone("bi-arrows-angle-expand"))); porFoto(foto, i);
    const outra = i.linha && !i.mescla ? botao({ icone: "bi-arrow-repeat", titulo: `Trocar só esta ideia por outra ${LINHAS[i.linha].nome}`, classe: "aq-botao--icone aq-gr-outra", aoClicar: () => mostrarRecusa(i) }) : null, porque = (i.porque || []).filter(Boolean);
    return el("article", { class: "aq-gr-ideia" + (larga ? " aq-gr-ideia--larga" : ""), dados: { linha: i.mescla ? "mescla" : i.linha || "", ideia: String(i.n), gostei: marcasDe(i).size ? "1" : "" } }, foto,
      el("header", {}, el("b", { class: "aq-gr-n", text: String(i.n) }), el("div", {}, el("h4", { text: i.nome }), el("small", { text: [(TEMAS[i.tema] || {}).nome, i.numeros && `${Math.round(i.numeros.ocupacao)}% do espaço em uso`, i.daIA ? "planta desenhada pela inteligência artificial" : i.conceito === "ia" ? "ideia da inteligência artificial" : ""].filter(Boolean).join(" · ") }))),
      el("div", { class: "aq-gr-porque" }, porque.slice(0, 2).map((t) => el("p", { text: t })), origem(i), doPedido(i)), el("div", { class: "aq-gr-meio" }, plantaSvg(i.doc, E.catalogo, { cotas: false, nomes: false }), notas(i)), el("div", { class: "aq-gr-tem" }, brincadeiras(i), avisos(i)), gostei(i),
      el("footer", {}, botao({ icone: "bi-check2-circle", texto: "Usar esta ideia", classe: "aq-botao--ok aq-gr-usar", aoClicar: (e) => usar(i, e.currentTarget) }), salvarEsta(i), outra));
  }
  function rodape() {
    const m = marcadas(), n = m.reduce((a, i) => a + marcasDe(i).size, 0), fora = m.filter((i) => !rodada().ideias.includes(i)).length, texto = !n ? "Toque no que você gostou em cada ideia: eu junto tudo numa só." : `Gostei: ${lista(m.map((i) => `${lista(comMarca(i).map((p) => p.nome.replace(/^As? cores: /, "as cores ").replace(/^As /, "as ").replace(/^([AO]) /, (_, a) => a.toLowerCase() + " ")))} (ideia ${i.n})`))}.`;
    j.pe.replaceChildren(el("p", { class: "aq-gr-resumo", title: texto }, icone(n ? "bi-heart-fill" : "bi-heart"), el("span", { text: texto })), ...(n ? [botao({ icone: "bi-x-lg", titulo: `Limpar o que marquei${fora ? " (tem marca em outra rodada)" : ""}`, classe: "aq-botao--icone aq-gr-limpar", aoClicar: () => { S.marcas.clear(); mostrarIdeias(); } })] : []), botao({ icone: "bi-hand-thumbs-down", texto: "Nenhuma ficou boa", classe: "aq-gr-nenhuma", aoClicar: () => mostrarRecusa() }), botao({ icone: "bi-send", texto: "Mandar para o cliente", classe: "aq-gr-mandar", aoClicar: mandar }), salvarTodas(), ...(m.length > 1 ? [botao({ icone: "bi-intersect", texto: "Mesclar o que gostei", classe: "aq-botao--magico", aoClicar: mesclar })] : m.length ? [botao({ icone: "bi-stars", texto: "Refazer mantendo o que gostei", classe: "aq-botao--magico", aoClicar: () => refazer(m[0]) })] : []));
  }

  /* ================================================== as fotos: uma de cada vez, com a planta no lugar até sair */
  function porFoto(caixa, i, k = "chega") { for (const x of caixa.querySelectorAll(":scope > img, :scope > .aq-planta, :scope > .aq-gr-tirando")) x.remove(); if (i.fotos[k]) caixa.prepend(el("img", { src: i.fotos[k], alt: `Imagem 3D da ideia ${i.n}` })); else caixa.prepend(plantaSvg(i.doc, E.catalogo, { cotas: false }), el("span", { class: "aq-gr-tirando" }, el("i", { class: "aq-gira" }), i.semFoto ? "A foto não saiu" : "Tirando a foto…")); caixa.dataset.pronta = i.fotos[k] ? "1" : ""; }
  /** A câmera é uma só: cada foto espera a anterior. Devolve o endereço da imagem ("" se não saiu). */
  function tirarFoto(i, k = "chega", grande = false) {
    const [w, h] = grande ? [1600, 1000] : celular() ? [900, 600] : [1140, 760], nome = grande ? k + "+" : k;
    const eu = camera.then(async () => { if (i.fotos[nome]) return i.fotos[nome]; if (!j) return ""; try { const b = await E.retrato(i.doc, w, h, olhar(i.doc, k)), u = URL.createObjectURL(b); i.fotos[nome] = u; return u; } catch (e) { console.warn("a imagem da ideia não saiu", e); i.semFoto = true; return ""; } }); camera = eu.catch(() => null); return eu;
  }
  async function fotografar(l) { const minha = vez; for (const i of l) { if (i.fotos.chega) continue; await new Promise((r) => setTimeout(r, 30)); if (minha !== vez || !j || vista === "pensando") return; await tirarFoto(i); if (!j) return; for (const c of j.corpo.querySelectorAll(`[data-foto="${i.n}"]`)) porFoto(c, i); } }

  /* ================================================== uma ideia de perto */
  /** O porquê sem o caminho e sem as peças, que de perto têm a parte delas. */
  const semRepetir = (i) => (i.porque || []).filter((t) => t && !/^O caminho: /.test(t) && !(i.vida || []).some((v) => t.startsWith(v.nome + ": ")));
  /** O que acontece aqui: o caminho lá em cima e o nome e a função de cada peça principal (historia.js). */
  function acontece(i) {
    if (!i.historia) try { i.historia = historiaDe(i.doc, E.catalogo); } catch (e) { console.warn("a história da ideia não saiu", e); i.historia = { pecas: [], percursos: [] }; } const { pecas, percursos } = i.historia; if (!pecas.length) return [];
    const linha = (p) => el("li", {}, el("i", { class: "bi " + (p.icone || "bi-stars"), "aria-hidden": "true" }), el("div", {}, el("strong", { text: p.nome + (p.n > 1 ? ` (${p.n})` : "") }), p.faz ? el("p", { text: p.faz }) : null, p.como ? el("small", { text: p.como }) : null)), resto = pecas.slice(6);
    return [el("h5", { text: "O que acontece aqui" }), ...percursos.slice(0, 2).map((t) => el("p", { class: "aq-gr-percurso" }, icone("bi-signpost-split"), el("span", {}, t.split(" › ").flatMap((x, q) => [q ? el("i", { text: " › " }) : "", x])))), el("ul", { class: "aq-gr-vida" }, pecas.slice(0, 6).map(linha)), resto.length ? el("details", { class: "aq-gr-passos" }, el("summary", {}, icone("bi-plus-lg"), `Ver ${resto.length === 1 ? "mais 1 peça" : `mais ${resto.length} peças`}`), el("ul", { class: "aq-gr-vida" }, resto.map(linha))) : null];
  }
  function mostrarUma(i, k = "chega") {
    const l = rodada().ideias, aqui = l.indexOf(i), quadro = el("div", { class: "aq-gr-quadro" }), conteudo = new Map(); for (const o of i.objetos) { if (o.tipo === "peca") continue; const n = E.nome(o), x = conteudo.get(n) || { n: 0, m: `${M.metros(o.w)} × ${M.metros(o.d)} m` }; x.n++; conteudo.set(n, x); }
    const ver = async (q) => {
      k = q; if (q === "planta") { quadro.replaceChildren(plantaSvg(i.doc, E.catalogo)); quadro.dataset.planta = "1"; return; } quadro.dataset.planta = ""; const pronta = i.fotos[q + "+"] || i.fotos[q]; quadro.replaceChildren(...(pronta ? [el("img", { src: pronta, alt: `Ideia ${i.n}, ${VISTAS.find((v) => v[0] === q)[1].toLowerCase()}` })] : [el("span", { class: "aq-gr-tirando" }, el("i", { class: "aq-gira" }), "Tirando a foto…")])); if (i.fotos[q + "+"]) return;
      const u = await tirarFoto(i, q, true); if (k !== q || !quadro.isConnected) return; quadro.replaceChildren(...(u ? [el("img", { src: u, alt: `Ideia ${i.n}` })] : pronta ? [el("img", { src: pronta, alt: `Ideia ${i.n}` })] : [el("p", { class: "aq-mini", text: "A foto não saiu neste aparelho. Veja a planta." })]));
    };
    cena("uma", `${i.n}. ${i.nome}`, { volta: mostrarIdeias, corpo: [el("div", { class: "aq-gr-uma", dados: { linha: i.mescla ? "mescla" : i.linha || "", ideia: String(i.n) } },
      el("div", { class: "aq-gr-olhar" }, quadro, fichas({ rotulo: "De onde olhar", opcoes: VISTAS.map(([v, nome, ic]) => ({ v, nome, icone: ic })), valor: k, aoMudar: ver })),
      el("div", { class: "aq-gr-ficha" }, el("p", { class: "aq-gr-selos" }, seloDaLinha(i), nota(i), el("span", { text: [(TEMAS[i.tema] || {}).nome, i.numeros && `${Math.round(i.numeros.ocupacao)}% do espaço em uso`].filter(Boolean).join(" · ") })), el("div", { class: "aq-gr-porque" }, semRepetir(i).map((t) => el("p", { text: t })), origem(i)), ...acontece(i), el("h5", { text: "As notas" }), notas(i), avisos(i, true), el("h5", { text: "O que dá para brincar" }), brincadeiras(i, 40), el("h5", { text: "O que tem" }), el("ul", { class: "aq-lista aq-lista--qtd" }, [...conteudo].map(([n, x]) => el("li", {}, el("b", { text: String(x.n) }), el("span", { text: n }), el("small", { text: x.m })))), gostei(i)))],
      pe: [botao({ icone: "bi-arrow-left", texto: "Voltar", aoClicar: mostrarIdeias }), l.length > 1 ? el("div", { class: "aq-gr-passa" }, botao({ icone: "bi-chevron-left", titulo: "A ideia anterior", classe: "aq-botao--icone", aoClicar: () => mostrarUma(l[(aqui + l.length - 1) % l.length], k) }), el("span", { text: `${aqui + 1} de ${l.length}` }), botao({ icone: "bi-chevron-right", titulo: "A próxima ideia", classe: "aq-botao--icone", aoClicar: () => mostrarUma(l[(aqui + 1) % l.length], k) })) : null, salvarEsta(i), botao({ icone: "bi-check2-circle", texto: "Usar esta ideia", classe: "aq-botao--ok", aoClicar: (e) => usar(i, e.currentTarget) })] }); ver(k);
  }

  /* ================================================== gostei: mesclar ou refazer em volta */
  const daParte = (k) => (o) => (k === "maquinas" ? o.tipo === "item" : k === "faz" ? o.tipo === "apoio" && ["fazdeconta", "pequenos"].includes((M.APOIO[o.apoio] || {}).grupo) : false);
  /** A arrumação de uma ideia: tudo o que ela tem, onde está, menos aquilo que foi escolhido de outra. */
  function arrumacaoDe(i, l) { const tomadas = new Set(l.filter((q) => q !== i).flatMap((q) => [...marcasDe(q)])), saem = new Set(i.partes.filter((p) => tomadas.has(p.k) && !marcasDe(i).has(p.k)).flatMap((p) => p.objetos.map((o) => o.id))); return i.objetos.filter((o) => !o.travado && !saem.has(o.id) && ![...tomadas].some((k) => !marcasDe(i).has(k) && daParte(k)(o))); }
  const nomeCurto = (p) => p.nome.replace(/^As cores: /, "cores "), noMeio = (p) => nomeCurto(p).replace(/^([AO]s?) /, (t) => t.toLowerCase()), quemFicou = (i, p, ids) => { const n = p.objetos.filter((o) => ids.has(o.id)).length; return p.k === "cores" || p.k === "arrumacao" || n === p.objetos.length ? { ficou: "sim" } : n ? { ficou: "parte", quanto: `${n} de ${p.objetos.length} vieram` } : { ficou: "nao" }; };
  const contarOrigem = (l) => (nova) => { const ids = new Set(nova.objetos.map((o) => o.id)); return l.flatMap((i) => comMarca(i).map((p) => ({ n: i.n, k: p.k, nome: p.nome, icone: p.icone, ...quemFicou(i, p, ids) }))); };
  function mesclar() {
    const l = marcadas(), cores = l.find((i) => marcasDe(i).has("cores")), dono = l.find((i) => marcasDe(i).has("principal")) || l[0]; ensinarGostos();
    const partes = l.flatMap((i) => comMarca(i).filter((p) => p.k !== "cores").map((p) => ({ ideia: i.n, nome: `${noMeio(p)} (ideia ${i.n})`, objetos: p.k === "arrumacao" ? arrumacaoDe(i, l) : p.objetos }))).filter((p) => p.objetos.length); let ped = null;
    if (!partes.length) { avisar("aviso", "Duas pinturas não se juntam", "Marque também uma parte de uma das ideias: o brinquedo, as máquinas ou a arrumação."); return; }
    if (new Set(partes.map((p) => p.ideia)).size < 2) { // só as cores vieram da outra: é a mesma planta, com a outra pintura
      const base = l.find((i) => i.n === partes[0].ideia); if (cores && cores !== base && base.partes.every((p) => p.k === "cores" || marcasDe(base).has(p.k) || marcasDe(base).has("arrumacao"))) { montarPedido().then((q) => entrarMescla({ ...base, tema: cores.tema, conceito: "mescla", nome: `${base.nome}, nas cores de ${(TEMAS[cores.tema] || {}).nome || "outra ideia"}`, porque: ["A mesma planta, com a outra pintura."] }, q, l)); return; }
    }
    rodar("mesclar", { titulo: "Juntando o que você gostou", deNovo: mesclar, fazer: async (tela) => { tela.comeco([...travados(), ...new Map(partes.flatMap((p) => p.objetos).map((o) => [o.id, o])).values()], (cores || dono).tema); ped = await montarPedido(); const ap = await E.licoes(); return { espaco: E.doc.espaco, programa: ped.programa, fixos: travados(), licoes: ap.licoes, referencias: ap.referencias, partes, temaDe: (cores || dono).tema, nome: `Mescla das ideias ${lista(l.map((i) => String(i.n)))}`, porque: "O que você gostou, numa planta só. O resto eu completei em volta.", linhas: ped.linhas, linha: dono.linha || "", rodada: S.rodadas.length }; },
      depois: (r) => { const m = (r.ideias || [])[0]; if (!m) { mostrarRecado("bi-intersect", "As partes não couberam juntas", "Tentei encaixar de vários jeitos e nenhum passou na conferência. Tire uma das marcas e tente de novo: as ideias continuam guardadas.", null, ""); return; } entrarMescla(m, ped, l, r); } });
  }
  function entrarMescla(m, ped, l, r = null) { if (!j) return; const i = ideiaNova({ ...m, linha: m.linha || "" }, ped); i.mescla = true; i.de = contarOrigem(l)(i); if (r) i.passos = r.passos; rodada().ideias.unshift(i); S.marcas.clear(); mostrarIdeias(); }
  /** Uma ideia só marcada: o que agradou fica no lugar e o resto é pensado de novo em volta. */
  function refazer(i) {
    const p = comMarca(i), quer = new Set(p.map((x) => x.k)), fixos = [...new Map([...p.flatMap((x) => x.objetos), ...(quer.has("arrumacao") ? i.objetos.filter((o) => o.tipo !== "item" && !o.travado) : [])].map((o) => [o.id, o])).values()]; ensinarGostos(); const l = [i], de = contarOrigem(l), marcas = new Set(quer); S.queixas = []; S.falas = [];
    const temArea = new Set(fixos.filter((o) => o.tipo === "area").map((o) => o.area)), temPrincipal = quer.has("principal") || quer.has("arrumacao"), temMaquinas = quer.has("maquinas"), jaTem = fixos.filter((o) => o.tipo === "apoio").map((o) => o.apoio), falta = (v) => { const r = jaTem.slice(); return (v || []).filter((a) => { const k = r.indexOf(a); if (k < 0) return true; r.splice(k, 1); return false; }); };
    const programa = (P0) => ({ ...P0, pesos: Object.fromEntries(Object.entries(P0.pesos).filter(([k]) => !temArea.has(k) && !(temPrincipal && k === "principal") && !(temMaquinas && k === "eletronicos"))), faz: quer.has("faz") ? [] : falta(P0.faz), apoio: falta(P0.apoio), itens: (P0.itens || []).map((x) => ({ ...x, qtd: x.qtd - fixos.filter((o) => String(o.ref) === String(x.id)).length })).filter((x) => x.qtd > 0), temas: quer.has("cores") ? [i.tema] : P0.temas });
    pensar({ nome: `mantendo ${lista(p.map(noMeio))}`, titulo: "Refazendo em volta do que você gostou", fixos: fixos.map((o) => ({ ...o })), programa, de: (nova) => { S.marcas = new Map([[i.n, marcas]]); const d = de(nova); S.marcas = new Map(); return d; } });
  }

  /* ================================================== nenhuma ficou boa */
  function mostrarRecusa(so = null) {
    const r = rodada(), l = so ? [so] : r.ideias.filter((i) => !marcasDe(i).size), linhas = [...new Set(r.ideias.filter((i) => i.linha && !i.mescla).map((i) => i.linha))]; let queixas = [], alvo = so ? String(so.n) : "";
    const texto = campoTexto({ rotulo: "Do seu jeito", dica: "Ex.: quero o tobogã maior e menos máquinas na entrada", limite: 300, linhas: 2 }), entendi = el("p", { class: "aq-gr-entendi", "aria-live": "polite" }), ouvir = () => { const t = texto.campo.value.trim(), e = entender(t); entendi.hidden = !t; entendi.dataset.nivel = e.length ? "sim" : "nao"; entendi.replaceChildren(icone(e.length ? "bi-check2" : "bi-info-circle"), el("span", { text: e.length ? `Entendi: ${lista(e.map((k) => P.QUEIXAS[k].toLowerCase()))}.` : E.dados.tem_ia ? "Vou mandar para a inteligência artificial com as suas palavras." : "Sem a inteligência artificial eu só entendo pedidos simples: use também as fichas acima." })); }; texto.campo.addEventListener("input", ouvir); entendi.hidden = true;
    const mini = (i) => el("figure", { class: "aq-gr-mini", dados: { linha: i.mescla ? "mescla" : i.linha || "", ideia: String(i.n) } }, el("span", { dados: { foto: String(i.n) } }), el("figcaption", {}, el("b", { text: String(i.n) }), el("span", { text: i.nome })));
    const minis = el("div", { class: "aq-gr-minis" }, r.ideias.map(mini)); for (const i of r.ideias) porFoto(minis.querySelector(`[data-foto="${i.n}"]`), i); const pintar = () => { for (const m of minis.children) m.dataset.sai = String(alvo ? m.dataset.ideia === alvo : !marcasDe(r.ideias.find((i) => String(i.n) === m.dataset.ideia)).size); };
    const opcoes = [{ v: "", nome: r.ideias.length > 1 ? "Todas" : "Esta", icone: "bi-stars" }, ...r.ideias.filter((i) => i.linha && !i.mescla && linhas.length > 0 && r.ideias.length > 1).map((i) => ({ v: String(i.n), nome: `Só a ${i.n}: ${LINHAS[i.linha].nome}`, icone: LINHAS[i.linha].icone }))];
    cena("recusa", so ? "O que não ficou bom nesta?" : "O que não ficou bom?", { volta: mostrarIdeias, corpo: [el("div", { class: "aq-gr-recusa" }, minis, opcoes.length > 1 ? el("section", {}, el("h5", { text: "O que eu penso de novo" }), fichas({ rotulo: "O que pensar de novo", opcoes, valor: alvo, aoMudar: (v) => { alvo = v; pintar(); } })) : null, el("section", {}, el("h5", { text: "Por quê" }), fichas({ varias: true, rotulo: "Por quê", opcoes: Object.entries(P.QUEIXAS).map(([v, nome]) => ({ v, nome })), valor: [], aoMudar: (v, ultima) => { queixas = v; const c = CONTRARIAS[ultima]; if (c && v.includes(ultima) && v.includes(c)) { const b = [...j.corpo.querySelectorAll(".aq-gr-recusa .aq-ficha")].find((x) => x.textContent === P.QUEIXAS[c]); if (b) b.click(); } } })), el("section", {}, texto, entendi), porSalvar(r.ideias).length ? el("div", { class: "aq-gr-ainda" }, icone("bi-bookmark"), el("p", { text: `${porSalvar(r.ideias).length === 1 ? "Um destes modelos ainda não foi salvo" : `Estes ${porSalvar(r.ideias).length} modelos ainda não foram salvos`}. Dá para voltar a eles nas rodadas até você sair do projeto.` }), botaoDeSalvar(r.ideias, "")) : null)],
      pe: [botao({ icone: "bi-arrow-left", texto: "Voltar", aoClicar: mostrarIdeias }), botao({ icone: "bi-stars", texto: "Pensar de novo", classe: "aq-botao--magico", aoClicar: () => recusar(alvo ? [r.ideias.find((i) => String(i.n) === alvo)] : l.length ? l : r.ideias, queixas, texto.campo.value.trim(), !!alvo) })] }); pintar();
  }
  function recusar(l, queixas, fala, soUma) {
    const ditas = entender(fala), novas = [...new Set([...queixas.filter((k) => !ditas.includes(CONTRARIAS[k])), ...ditas])]; // o que a pessoa escreveu vale mais que a ficha contrária
    S.queixas = [...S.queixas.filter((k) => !novas.includes(k) && !novas.includes(CONTRARIAS[k])), ...novas]; if (fala) S.falas.push(fala); for (const i of l) S.recusadas.set(i.n, i);
    ensinarGostos(); ensinar(l.filter((i) => novo(i, "recusada")).map((i) => licaoDe(i, "recusada", i.objetos, { motivos: novas, tema: i.tema }))); const i = l[0];
    if (soUma) pensar({ nome: `outra ideia: ${LINHAS[i.linha].nome}`, linha: i.linha, troca: i, titulo: `Pensando noutra ideia: ${LINHAS[i.linha].nome}` }); else pensar({ nome: novas.length ? lista(novas.map((k) => P.QUEIXAS[k].toLowerCase())) : "outras ideias", titulo: "Pensando de novo" });
  }

  /* ================================================== salvar: um toque, sem perguntar nada antes */
  let salvoEm = 0; // o segundo toque de quem tocou duas vezes não pode levar embora da tela
  const salvando = new Set(), porSalvar = (l) => l.filter((i) => !estaSalva(E, i));
  const nomeDoSalvar = (l) => (l.some((i) => salvando.has(i)) ? ["bi-hourglass-split", "Salvando…"] : !porSalvar(l).length ? ["bi-bookmark-check-fill", l.length > 1 ? "Salvos" : "Salvo"] : ["bi-bookmark-plus", l.length > 1 ? `Salvar ${porSalvar(l).length === l.length ? `os ${l.length} modelos` : porSalvar(l).length > 1 ? `os outros ${porSalvar(l).length}` : "o que falta"}` : "Salvar este"]);
  /** O botão de salvar `l`. Salvo, ele diz que está salvo e leva aos modelos salvos. */
  function botaoDeSalvar(l, classe) {
    const b = botao({ icone: "bi-bookmark-plus", texto: "Salvar", classe: "aq-gr-salva " + classe, aoClicar: () => { if (porSalvar(l).length) salvar(l); else if (Date.now() - salvoEm > 1200) verSalvos(); } });
    b.pintar = () => { const [ic, t] = nomeDoSalvar(l), salvo = !porSalvar(l).length; b.querySelector("i").className = "bi " + ic; b.querySelector("span").textContent = t; b.disabled = l.some((i) => salvando.has(i)); b.dataset.salvo = salvo ? "1" : ""; b.title = salvo ? "Ver os modelos salvos" : l.length > 1 ? "Guarda os modelos inteiros neste projeto, com as fotos" : `Guarda a ideia ${l[0].n} inteira neste projeto, com a foto`; }; b.pintar(); return b;
  }
  const salvarEsta = (i) => botaoDeSalvar([i], "aq-gr-salva--uma"), salvarTodas = () => botaoDeSalvar(rodada().ideias, rodada().ideias.length > 1 ? "aq-gr-salva--todas aq-botao--ok" : "aq-botao--ok"), pintarSalvar = () => { if (j) for (const b of j.caixa.querySelectorAll(".aq-gr-salva")) b.pintar(); };
  /** Devolve se `l` ficou salva. Um segundo toque enquanto grava não faz nada. */
  async function salvar(l) {
    const novas = porSalvar(l).filter((i) => !salvando.has(i)); if (!novas.length) return !l.some((i) => salvando.has(i));
    for (const i of novas) salvando.add(i); pintarSalvar(); let n = 0;
    try { n = await salvarIdeias(E, novas, { pronta: (i) => i.fotos.chega || "", foto: (i) => tirarFoto(i) }); } catch (e) { avisar("erro", novas.length > 1 ? "Os modelos não foram salvos" : "O modelo não foi salvo", e.message, { rotulo: "Tentar de novo", aoClicar: () => salvar(l) }); } finally { for (const i of novas) salvando.delete(i); salvoEm = Date.now(); pintarSalvar(); }
    if (n < 0) { abrirGuardar(E, { agora: l, antes: todas().filter((i) => !l.includes(i)).reverse(), foto: (i) => tirarFoto(i), aoGuardar: salvou }); return false; }
    if (n) salvou(n); return n > 0;
  }
  /** A confirmação, com o que dá para fazer agora: fica à vista até a pessoa seguir. */
  function salvou(n) { S.salvou = n; pintarSalvar(); if (j) mostrarSalvou(); else avisar("sucesso", n === 1 ? "Modelo salvo" : `${n} modelos salvos`, "Estão em Modelos salvos, neste projeto.", { rotulo: "Ver salvos", aoClicar: verSalvos }); }
  function mostrarSalvou() {
    if (faixa) faixa.remove(); faixa = null; if (!S.salvou || !["ideias", "uma"].includes(vista)) return; const n = S.salvou;
    faixa = el("div", { class: "aq-gr-salvou", role: "status" }, icone("bi-check-circle-fill"), el("strong", { text: n === 1 ? "Modelo salvo" : `${n} modelos salvos` }), botao({ icone: "bi-bookmark-check", texto: "Ver salvos", aoClicar: verSalvos }), botao({ icone: "bi-send", texto: "Mandar para o cliente", classe: "aq-botao--ok", aoClicar: mandar }), botao({ icone: "bi-x-lg", titulo: "Fechar este aviso", classe: "aq-botao--icone", aoClicar: () => { S.salvou = 0; mostrarSalvou(); } })); j.pe.before(faixa);
  }
  function verSalvos() { if (j) j.fechar(); abrirOpcoes(E); }
  /** Salva o que faltar da rodada e abre a folha de mandar com ela marcada. */
  async function mandar(ev) {
    const l = rodada().ideias, b = ev && ev.currentTarget; if (b) b.disabled = true; const ok = await salvar(l); if (b && b.isConnected) b.disabled = false;
    if (ok || !porSalvar(l).length) abrirMandar(E, { oque: "modelos", ids: l.filter((i) => estaSalva(E, i)).map((i) => i.salva) });
  }
  /** Antes de pensar em outras: as que estão na tela ainda não foram salvas. Uma vez por rodada. Devolve se é para seguir. */
  function salvarAntes() {
    const r = S && S.rodadas[S.vendo], l = r ? porSalvar(r.ideias) : []; if (!l.length || r.perguntei) return Promise.resolve(true); r.perguntei = true;
    return new Promise((segue) => {
      let sim = false; const n = l.length, w = janelaPorCima(E, { titulo: n === 1 ? "Salvar o modelo antes?" : `Salvar os ${n} modelos antes?`, sub: n === 1 ? "Este ainda não foi salvo. Salvando, ele fica guardado no projeto." : "Estes ainda não foram salvos. Salvando, eles ficam guardados no projeto.", classe: "aq-janela--antes", aoFechar: () => segue(sim) });
      w.corpo.append(el("div", { class: "aq-gr-antes" }, l.map((i) => el("figure", {}, i.fotos.chega ? el("img", { src: i.fotos.chega, alt: "" }) : plantaSvg(i.doc, E.catalogo, { cotas: false, nomes: false }), el("figcaption", { text: i.nome })))));
      w.pe.append(botao({ texto: "Gerar sem salvar", aoClicar: () => { sim = true; w.fechar(); } }), botao({ icone: "bi-bookmark-plus", texto: n === 1 ? "Salvar e gerar outros" : `Salvar os ${n} e gerar outros`, classe: "aq-botao--ok", aoClicar: async (e) => { const b = e.currentTarget; b.disabled = true; b.querySelector("span").textContent = "Salvando…"; if (await salvar(l)) { sim = true; w.fechar(); } else { b.disabled = false; b.querySelector("span").textContent = "Tentar de novo"; } } }));
    });
  }

  /* ================================================== usar */
  async function usar(i, b) {
    if (b) { b.disabled = true; const t = b.querySelector("span"); if (t) t.textContent = "Aplicando…"; } vez++; // para de tirar fotos: a câmera precisa estar livre para trocar o projeto
    await camera; if (!j) return; if (novo(i, "escolhida")) ensinar([licaoDe(i, "escolhida", i.objetos, { tema: i.tema, ocupacao: (i.numeros || {}).ocupacao || 0 })]); const doc = JSON.parse(JSON.stringify({ ...E.doc, tema: i.doc.tema, programa: i.doc.programa, objetos: i.doc.objetos, ambiente: i.doc.ambiente })); j.fechar(); E.trocarDoc(doc); if (celular()) E.abrirPainel(null); else aoMudar();
    avisar("sucesso", `Ideia ${i.n} aplicada`, "Agora é só ajustar: tudo se move, gira e muda de cor.", { rotulo: "Ver as outras", aoClicar: () => abrir() });
  }

  /* ================================================== o que fica de lição (nunca segura a tela) */
  const novo = (i, tipo) => { const k = `${i.n}|${tipo}`; if (S.ensinei.has(k)) return false; S.ensinei.add(k); return true; };
  function licaoDe(i, tipo, objetos, { tema = "", ocupacao = 0, motivos = [] } = {}) { const l = { tipo, area: Math.round(E.sala().area * 10) / 10, areas: {}, itens: {}, apoio: [], ocupacao: Math.round(ocupacao), tema, conceito: String(i.conceito || ""), linha: i.linha || "", formato: i.formato || "", principal: i.principal || "", motivos }; for (const o of objetos) { if (o.tipo === "area") l.areas[o.area] = Math.round(((l.areas[o.area] || 0) + o.w * o.d) * 10) / 10; else if (o.tipo === "item") l.itens[String(o.ref)] = (l.itens[String(o.ref)] || 0) + 1; else if (o.tipo === "apoio") l.apoio.push(o.apoio); } const parques = objetos.filter((o) => o.area === "parque" && (o.blocos || []).length > 2).slice(0, 2); if (parques.length && tipo !== "recusada") l.parques = parques.map((o) => ({ nx: o.nx, nz: o.nz, blocos: o.blocos })); return l; }
  /** O que ficou marcado como bom, uma vez só por parte: só o que foi marcado, para não aprender o que ninguém disse. */
  function ensinarGostos() { ensinar(marcadas().map((i) => { const p = comMarca(i).filter((x) => novo(i, "gostei-" + x.k)); if (!p.length) return null; const o = p.flatMap((x) => (x.k === "arrumacao" ? [] : x.objetos)), tema = p.some((x) => x.k === "cores") ? i.tema : ""; return o.length || tema ? licaoDe(i, "mesclada", o, { tema }) : null; }).filter(Boolean)); }
  const ensinar = (l) => { if (l.length) Promise.resolve(E.ensinar(l)).catch((e) => console.warn("a lição não foi guardada", e)); };

  return { gerar, abrir, quantas };
}
