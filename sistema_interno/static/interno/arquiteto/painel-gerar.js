/* ======================================================================
   O GERADOR: um modelo pronto, o que entra (só máquinas do site, escolhidas
   uma a uma) e três ideias diferentes para comparar, com a imagem 3D e a
   planta. As escolhas ficam guardadas no projeto (`doc.gerador`).
   ====================================================================== */
import * as M from "./motor.js";
import { TEMAS, LOJAS_DA_VILA, NOMES_DAS_LOJAS } from "./casa.js";
import { plantaSvg } from "./planta.js";
import { QUER } from "./blocos.js";
import { QUER_NO_PARQUE } from "./parque.js";
import { el, icone, botao, fichas, campoTexto, secao, janela, avisar, campoMedida } from "./ui.js";

const NIVEIS = ["nada", "pouco", "bom", "muito"];
export function painelGerar(E, caixa) {
  const s0 = E.sala(), g = (E.doc.gerador = { modelo: E.doc.programa || M.modelosPara(s0.area, s0.pe)[0], fora: [], tema: "", ...(E.doc.gerador || {}) }), maquinas = E.catalogo.itens.filter((i) => i.tipo !== "grande"), grandes = E.catalogo.itens.filter((i) => i.tipo === "grande");
  let todos = false, mais = false, trabalhador = null, semente = 1 + Math.floor(Math.random() * 900);
  const guardar = () => { E.doc.gerador = g; E.mudou({}); }, P = () => M.PROGRAMAS[g.modelo] || M.PROGRAMAS.completo;
  const pesosDe = () => ({ ...P().pesos, ...(g.pesos || {}) }), qtd = () => g.qtd || {};
  const nomeDoPeso = (k) => (k === "principal" ? "Brinquedo principal" : k === "eletronicos" ? "Máquinas eletrônicas" : (E.catalogo.areas[k] || {}).nome || k);

  function mostrar() {
    const s = E.sala(), ordem = M.modelosPara(s.area, s.pe), i = ordem.indexOf(g.modelo), vista = todos ? ordem : [...new Set([...(i >= 4 ? [g.modelo] : []), ...ordem])].slice(0, 4), podem = maquinas.filter((m) => !g.fora.includes(String(m.id))).length, pedidas = Object.values(qtd()).reduce((a, b) => a + b, 0), pesos = pesosDe(), travados = E.doc.objetos.filter((o) => o.travado).length;
    caixa.replaceChildren(
      el("p", { class: "aq-sala-resumo" }, icone("bi-bounding-box"), el("span", {}, el("b", { text: `${M.metros(s.x1 - s.x0)} × ${M.metros(s.z1 - s.z0)} m` }), ` · ${M.m2(s.area)} m² · pé-direito ${M.metros(s.pe)} m`), botao({ texto: "Mudar", aoClicar: () => E.abrirPainel("espaco") })),
      secao("1. O modelo", el("div", { class: "aq-modelos" }, vista.map((k) => { const p = M.PROGRAMAS[k]; return el("button", { type: "button", class: "aq-modelo", "aria-pressed": String(k === g.modelo), on: { click: () => { g.modelo = k; delete g.pesos; delete g.faz; delete g.apoio; guardar(); mostrar(); } } }, icone(p.icone), el("strong", { text: p.nome }), el("small", { text: p.sub }), k === ordem[0] ? el("em", { text: "combina com a sala" }) : null); })), botao({ texto: todos ? "Ver menos" : `Ver os ${ordem.length} modelos`, icone: todos ? "bi-chevron-up" : "bi-chevron-down", classe: "aq-botao--leve", aoClicar: () => { todos = !todos; mostrar(); } })),
      pesos.eletronicos !== undefined || pedidas ? secao("2. As máquinas do site", el("button", { type: "button", class: "aq-maquinas-botao", on: { click: escolherMaquinas } }, el("span", { class: "aq-pilha" }, maquinas.filter((m) => m.capa && !g.fora.includes(String(m.id))).slice(0, 5).map((m) => el("img", { src: m.capa, alt: "", loading: "lazy" }))), el("span", {}, el("strong", { text: podem === maquinas.length ? "Todas podem entrar" : `${podem} de ${maquinas.length} podem entrar` }), el("small", { text: pedidas ? `${pedidas} pedida${pedidas > 1 ? "s" : ""} por você` : "toque para escolher uma a uma" })), icone("bi-chevron-right"))) : secao("2. As máquinas do site", el("p", { class: "aq-mini", text: "Este modelo é sem máquinas." }), botao({ icone: "bi-plus-lg", texto: "Pedir máquinas", classe: "aq-botao--leve", aoClicar: escolherMaquinas })),
      secao("3. As cores", fichas({ classe: "aq-fichas--temas", opcoes: [{ v: "", nome: "Você escolhe", icone: "bi-stars" }, ...Object.entries(TEMAS).map(([v, t]) => ({ v, nome: t.nome, cores: [t.casa.coluna, ...t.casa.pisos.slice(0, 2), t.casa.toboga] }))], valor: g.tema || "", aoMudar: (v) => { g.tema = v; guardar(); } })),
      botao({ texto: mais ? "Menos escolhas" : "Mais escolhas (quanto de cada, lojinhas, apoio)", icone: mais ? "bi-chevron-up" : "bi-sliders", classe: "aq-botao--leve", aoClicar: () => { mais = !mais; mostrar(); } }));
    if (mais) {
      const niveis = Object.keys({ ...pesos, eletronicos: pesos.eletronicos || 0 }), base = (k) => P().pesos[k] || 24;
      caixa.append(
        secao("Quanto de cada coisa", ...niveis.map((k) => el("div", { class: "aq-peso" }, el("span", { text: nomeDoPeso(k) }), fichas({ classe: "aq-fichas--nivel", rotulo: nomeDoPeso(k), opcoes: NIVEIS.map((n, v) => ({ v, nome: n })), valor: !pesos[k] ? 0 : pesos[k] < base(k) * 0.8 ? 1 : pesos[k] > base(k) * 1.2 ? 3 : 2, aoMudar: (v) => { g.pesos = { ...pesosDe(), [k]: [0, base(k) * 0.5, base(k), base(k) * 1.7][v] }; guardar(); } }))), fichas({ rotulo: "Mais áreas", opcoes: Object.entries(E.catalogo.areas).filter(([k]) => !(k in pesos)).map(([v, a]) => ({ v, nome: "+ " + a.nome })), valor: null, aoMudar: (k) => { g.pesos = { ...pesosDe(), [k]: 24 }; guardar(); mostrar(); } })),
        secao("Brinquedão sob medida: o que não pode faltar", fichas({ varias: true, opcoes: Object.entries(QUER).map(([v, nome]) => ({ v, nome })), valor: g.blocos || [], aoMudar: (v) => { g.blocos = v; if (v.length && !pesosDe().blocos) g.pesos = { ...pesosDe(), blocos: 40 }; guardar(); } })),
        secao("Parque de trampolins: o que não pode faltar", fichas({ varias: true, opcoes: Object.entries(QUER_NO_PARQUE).map(([v, nome]) => ({ v, nome })), valor: g.parque || [], aoMudar: (v) => { g.parque = v; if (v.length && !pesosDe().parque && g.modelo !== "parque") g.pesos = { ...pesosDe(), parque: 40 }; guardar(); } })),
        secao("Lojinhas (do Kid Play e do brinquedão)", fichas({ varias: true, opcoes: LOJAS_DA_VILA.map((v) => ({ v, nome: NOMES_DAS_LOJAS[v] })), valor: g.lojas || [], aoMudar: (v) => { g.lojas = v; guardar(); } }), campoTexto({ rotulo: "Nome na placa", valor: g.texto || "", limite: 24, dica: "KIDS PLAY", aoMudar: (t) => { g.texto = t; guardar(); } })),
        secao("Faz de conta solto", fichas({ varias: true, opcoes: Object.entries(M.APOIO).filter(([, a]) => ["fazdeconta", "pequenos"].includes(a.grupo)).map(([v, a]) => ({ v, nome: a.nome })), valor: g.faz || P().faz, aoMudar: (v) => { g.faz = v; guardar(); } })),
        secao("Recepção e pais", fichas({ varias: true, opcoes: Object.entries(M.APOIO).filter(([, a]) => a.grupo === "apoio").map(([v, a]) => ({ v, nome: a.nome })), valor: g.apoio || [...new Set(P().apoio)], aoMudar: (v) => { g.apoio = v; guardar(); } })));
    }
    caixa.append(el("div", { class: "aq-painel-fim" }, travados ? el("p", { class: "aq-mini", text: `${travados} ${travados === 1 ? "coisa travada fica" : "coisas travadas ficam"} onde ${travados === 1 ? "está" : "estão"}.` }) : null, botao({ icone: "bi-stars", texto: "Gerar 3 ideias", classe: "aq-botao--magico aq-botao--grande", aoClicar: () => gerar() })));
  }

  /* ------------------------------------------------ as máquinas, uma a uma */
  function escolherMaquinas() {
    let busca = "", so = "todas"; const j = janela(E.raiz, { titulo: "Quais máquinas podem entrar", sub: "Só as que estão no site, na medida do cadastro. Marcada, o gerador pode usar; no “quero”, você diz quantas não podem faltar.", classe: "aq-janela--larga", aoFechar: () => { guardar(); mostrar(); } }), grade = el("div", { class: "aq-escolha" }), conta = el("span", { class: "aq-mini" }), limpo = (t) => t.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
    const campo = campoTexto({ dica: "Buscar pelo nome" }); campo.campo.addEventListener("input", () => { busca = campo.campo.value; lista(); });
    j.corpo.append(el("div", { class: "aq-escolha-topo" }, campo, fichas({ opcoes: [{ v: "todas", nome: "Todas" }, { v: "marcadas", nome: "Marcadas" }, { v: "3d", nome: "Com 3D próprio" }, { v: "grandes", nome: "Brinquedos grandes" }], valor: so, aoMudar: (v) => { so = v; lista(); } }), el("div", { class: "aq-linha" }, botao({ texto: "Marcar todas", aoClicar: () => { g.fora = []; lista(); } }), botao({ texto: "Desmarcar todas", aoClicar: () => { g.fora = maquinas.map((m) => String(m.id)); lista(); } }))), grade); j.pe.append(conta, botao({ texto: "Pronto", classe: "aq-botao--ok", aoClicar: j.fechar }));
    function lista() {
      const l = (so === "grandes" ? grandes : maquinas).filter((m) => (!busca || limpo(m.nome).includes(limpo(busca))) && (so !== "marcadas" || !g.fora.includes(String(m.id))) && (so !== "3d" || m.modelo)); conta.textContent = `${maquinas.length - g.fora.length} de ${maquinas.length} marcadas`;
      grade.replaceChildren(...l.map((m) => {
        const id = String(m.id), grande = m.tipo === "grande", [h, w, d] = m.medidas, n = qtd()[id] || 0, sim = grande ? n > 0 : !g.fora.includes(id), alto = Number(h) + M.REGRAS.folgaTeto > E.sala().pe, por = (v) => { g.qtd = { ...qtd(), [id]: Math.max(0, v) }; if (!g.qtd[id]) delete g.qtd[id]; if (g.qtd[id] && !grande) g.fora = g.fora.filter((x) => x !== id); lista(); };
        return el("div", { class: "aq-opcao", dados: { sim: sim ? "1" : "" } }, el("button", { type: "button", class: "aq-opcao-foto", "aria-pressed": String(sim), title: sim ? "Tirar do gerador" : "Deixar o gerador usar", on: { click: () => { if (grande) por(n ? 0 : 1); else { g.fora = sim ? [...g.fora, id] : g.fora.filter((x) => x !== id); if (sim && n) por(0); else lista(); } } } }, m.capa ? el("img", { src: m.capa, alt: "", loading: "lazy" }) : el("span", { class: "aq-figura" }, icone("bi-joystick")), el("i", { class: "bi " + (sim ? "bi-check-circle-fill" : "bi-circle"), "aria-hidden": "true" }), m.modelo ? el("em", { text: "3D" }) : el("em", { class: "aq-ilus", text: "3D ilustrativo" })), el("strong", { text: m.nome }), el("small", { text: `${M.metros(w)} × ${M.metros(d)} · alt. ${M.metros(h)} m` }), alto ? el("small", { class: "aq-alerta", text: "não cabe neste pé-direito" }) : null, el("div", { class: "aq-quero" }, el("span", { text: "quero" }), el("button", { type: "button", text: "−", "aria-label": "Menos", disabled: !n, on: { click: () => por(n - 1) } }), el("b", { text: String(n) }), el("button", { type: "button", text: "+", "aria-label": "Mais", on: { click: () => por(n + 1) } })));
      })); if (!l.length) grade.append(el("p", { class: "aq-mini", text: "Nenhuma máquina assim." }));
    }
    lista();
  }

  /* ------------------------------------------------ as três ideias */
  function programa() { const p = P(), op = { ...((g.lojas || []).length ? { lojas: g.lojas } : {}), ...(g.texto ? { texto: g.texto } : {}) }; return { pesos: pesosDe(), principal: p.principal, faz: g.faz || p.faz, apoio: g.apoio ? [...g.apoio, ...p.apoio.filter((k, i) => g.apoio.includes(k) && p.apoio.indexOf(k) !== i)] : p.apoio, so: maquinas.filter((m) => !g.fora.includes(String(m.id))).map((m) => String(m.id)), itens: Object.entries(qtd()).map(([id, n]) => ({ id, qtd: n })), blocos: p.blocos, opcoes: { vila: op, blocos: { ...((g.blocos || []).length ? { itens: g.blocos } : {}), ...op }, parque: (g.parque || []).length ? { itens: g.parque } : {} }, temas: g.tema ? [g.tema] : p.temas }; }
  /** Roda o arrumador à parte (Worker); sem Worker, na própria tela. */
  function calcular(aoAndar) {
    const fixos = E.doc.objetos.filter((o) => o.travado), pedido = { espaco: E.doc.espaco, programa: programa(), catalogo: { areas: E.catalogo.areas, itens: E.catalogo.itens }, op: { fixos, semente: semente++ } };
    return new Promise((ok, nao) => {
      if (trabalhador) trabalhador.terminate(); const daqui = () => { trabalhador = null; setTimeout(() => { try { ok(M.projetar(pedido.espaco, pedido.programa, E.catalogo, pedido.op)); } catch (e) { nao(e); } }, 30); };
      try { trabalhador = new Worker(new URL("./trabalho.js", import.meta.url), { type: "module" }); } catch { daqui(); return; }
      trabalhador.onmessage = (e) => { if (e.data.andou) { aoAndar(e.data.andou); return; } trabalhador.terminate(); trabalhador = null; if (e.data.erro) nao(new Error(e.data.erro)); else ok(e.data.ideias); }; trabalhador.onerror = () => { if (trabalhador) trabalhador.terminate(); daqui(); }; trabalhador.postMessage(pedido);
    });
  }
  async function gerar() {
    if (g.fora.length === maquinas.length && pesosDe().eletronicos && !Object.keys(qtd()).length && g.modelo === "eletronicos") { avisar("aviso", "Nenhuma máquina marcada", "Marque pelo menos uma máquina do site."); escolherMaquinas(); return; }
    let vivo = true; const j = janela(E.raiz, { titulo: "Três ideias para este espaço", sub: `${P().nome} · ${M.m2(E.sala().area)} m²`, classe: "aq-janela--ideias", aoFechar: () => { vivo = false; if (trabalhador) { trabalhador.terminate(); trabalhador = null; } } }), grade = el("div", { class: "aq-ideias" }); j.corpo.append(grade); const outra = botao({ icone: "bi-shuffle", texto: "Outras 3 ideias", aoClicar: rodar }); j.pe.append(el("span", { class: "aq-mini", text: "As passagens de 1,20 m, a porta e as faixas de uso já vêm conferidas." }), outra); await rodar();
    async function rodar() {
      outra.disabled = true; grade.replaceChildren(...[0, 1, 2].map((i) => el("article", { class: "aq-ideia aq-ideia--espera" }, el("div", { class: "aq-ideia-foto" }, el("span", { class: "aq-gira" }), el("small", { text: ["Medindo a sala…", "Encaixando os brinquedos…", "Conferindo as passagens…"][i] }))))); let ideias;
      try { ideias = await calcular((f) => { const n = Math.round(f * 3); [...grade.children].slice(0, n).forEach((c) => c.classList.add("aq-ideia--quase")); }); } catch (e) { grade.replaceChildren(el("p", { class: "aq-nota", text: "Não deu para gerar: " + e.message })); outra.disabled = false; return; }
      if (!vivo) return; outra.disabled = false; if (!ideias.length) { grade.replaceChildren(el("p", { class: "aq-nota" }, icone("bi-exclamation-triangle"), el("span", { text: "Não achei nenhuma planta que caiba. Confira os cantos da sala ou escolha um modelo menor." }))); return; }
      const docs = ideias.map((d) => ({ ...E.doc, tema: d.tema || E.doc.tema, ambiente: undefined, programa: g.modelo, objetos: d.objetos, gerador: g })), fotos = []; grade.replaceChildren(...ideias.map((d, i) => cartao(d, docs[i], i)));
      for (let i = 0; i < ideias.length && vivo; i++) { await new Promise((r) => setTimeout(r, 40)); try { const b = await E.retrato(docs[i], 960, 620, {}); if (!vivo) return; const u = URL.createObjectURL(b); fotos.push(u); const alvo = grade.children[i] && grade.children[i].querySelector(".aq-ideia-foto"); if (alvo) { alvo.classList.add("aq-ideia-foto--pronta"); alvo.prepend(el("img", { src: u, alt: `Imagem 3D da ideia ${i + 1}` })); } } catch (e) { console.warn("a imagem da ideia não saiu", e); } }
    }
    function cartao(d, doc, i) {
      const n = d.numeros, areas = d.objetos.filter((o) => o.tipo === "area"), nomes = [...new Set(areas.map((o) => E.nome(o)))], maq = d.objetos.filter((o) => o.tipo === "item"), modelos = [...new Set(maq.map((o) => E.nome(o)))], erros = d.problemas.filter((p) => p.nivel === "erro").length;
      return el("article", { class: "aq-ideia" }, el("div", { class: "aq-ideia-foto" }, plantaSvg(doc, E.catalogo)), el("div", { class: "aq-ideia-texto" }, el("header", {}, el("h4", { text: `${i + 1}. ${d.nome}` }), el("b", { class: "aq-ideia-nota", dados: { nivel: erros ? "erro" : "ok" }, title: "Nota da conferência", text: String(d.nota) })), el("p", { class: "aq-mini", text: (TEMAS[doc.tema] || {}).nome || "" }), el("ul", { class: "aq-ideia-itens" }, nomes.length ? el("li", {}, icone("bi-boxes"), el("span", { text: nomes.join(", ") })) : null, maq.length ? el("li", {}, icone("bi-joystick"), el("span", { text: `${maq.length} máquina${maq.length > 1 ? "s" : ""}: ${modelos.slice(0, 5).join(", ")}${modelos.length > 5 ? ` e mais ${modelos.length - 5} modelos` : ""}` })) : null, el("li", {}, icone("bi-aspect-ratio"), el("span", { text: `${Math.round(n.ocupacao)}% do espaço em uso` })), d.fora.some((f) => f.exigido) ? el("li", { class: "aq-alerta" }, icone("bi-exclamation-triangle"), el("span", { text: "Não coube: " + [...new Set(d.fora.filter((f) => f.exigido).map((f) => f.nome))].join(", ") })) : null), botao({ icone: "bi-check2", texto: "Usar esta", classe: "aq-botao--ok aq-botao--grande", aoClicar: () => { j.fechar(); const novo = { ...doc }; delete novo.ambiente; E.trocarDoc(novo); if (matchMedia("(max-width: 900px)").matches) E.abrirPainel(null); avisar("sucesso", "Ideia aplicada", "Agora é só ajustar: tudo se move, gira e muda de cor."); } })));
    }
  }
  void campoMedida; mostrar(); E.ao("painel", (k) => { if (k === "gerar") mostrar(); }); E.gerar = gerar;
}
