/* ======================================================================
   O PEDIDO: o que a pessoa diz antes de a Arquiteta pensar -- que espaço é
   este, quais linhas entram no sorteio, o que não pode faltar, o que não
   quer, as cores e o que mais ela quiser contar. As escolhas ficam guardadas
   no projeto (`doc.gerador`). A janela das ideias é a ideias.js.

     E.gerar()        pensa (a conversa da Arquiteta também chama)
     E.verIdeias()    abre de novo as ideias já feitas para esta sala
   ====================================================================== */
import * as M from "./motor.js";
import { TEMAS, LOJAS_DA_VILA, NOMES_DAS_LOJAS } from "./casa.js";
import { QUER, querDa } from "./blocos.js";
import { QUER_NO_PARQUE } from "./parque.js";
import { LINHAS } from "./repertorio.js";
import { blocoDoConjunto } from "./elementos.js";
import { temMaquina3d } from "./maquinas3d.js";
import { criarIdeias } from "./ideias.js";
import { blocoDasOpcoes } from "./opcoes.js";
import { blocoDoPedido, plantaVale } from "./painel-pedido.js";
import { limparEsboco } from "./esboco.js";
import { el, icone, botao, fichas, campoTexto, secao, janela, avisar } from "./ui.js";

const NIVEIS = ["nada", "pouco", "bom", "muito"], limpo = (t) => t.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
export function painelGerar(E, caixa) {
  const s0 = E.sala(), g = (E.doc.gerador = { modelo: E.doc.programa || M.modelosPara(s0.area, s0.pe)[0], fora: [], tema: "", ...(E.doc.gerador || {}) }), maquinas = M.maquinasSoltas(E.catalogo).filter((i) => i.tipo !== "grande"), grandes = E.catalogo.itens.filter((i) => i.tipo === "grande"), itemDe = new Map(E.catalogo.itens.map((i) => [String(i.id), i]));
  // o Quarteto pedido num projeto antigo vira as quatro máquinas, que é o que está na lista
  for (const i of E.catalogo.itens) if (i.conjunto && g.qtd && g.qtd[i.id]) { const n = g.qtd[i.id]; g.qtd = { ...g.qtd }; delete g.qtd[i.id]; for (const id of i.conjunto) g.qtd[id] = Math.max(g.qtd[id] || 0, n); }
  let todos = false, mais = false;
  const guardar = () => { E.doc.gerador = g; E.mudou({}); }, P = () => M.PROGRAMAS[g.modelo] || M.PROGRAMAS.completo;
  const pesosDe = () => ({ ...P().pesos, ...(g.pesos || {}) }), qtd = () => g.qtd || {}, linhasDe = () => { const l = (g.linhas || []).filter((k) => LINHAS[k]); return l.length ? l : Object.keys(LINHAS); };
  const nomeDoPeso = (k) => (k === "principal" ? "Brinquedo principal" : k === "eletronicos" ? "Máquinas eletrônicas" : (E.catalogo.areas[k] || {}).nome || k);

  /* ---- o que a pessoa disse de cada brinquedo: o peso 0 é "não quero"; acima do que o modelo já traz, "quero" */
  const eDePrincipal = (k) => (P().principal || []).includes(k) || (!(k in P().pesos) && Object.values(M.PROGRAMAS).some((p) => (p.principal || []).includes(k)));
  const situacao = (k) => { const v = (g.pesos || {})[k]; return v === 0 ? "nao" : v > 0 && !(k in P().pesos) ? "quero" : "pode"; };
  function dizer(k, oque) { const p = { ...(g.pesos || {}) }; delete p[k]; if (oque === "nao") p[k] = 0; if (oque === "quero" && !(k in P().pesos)) p[k] = eDePrincipal(k) ? 40 : 24; g.pesos = p; }
  const querem = () => Object.keys(E.catalogo.areas).filter((k) => situacao(k) === "quero"), recusam = () => [...Object.keys(E.catalogo.areas), "eletronicos"].filter((k) => situacao(k) === "nao");
  /** Os pedaços pedidos de cada família: [campo do gerador, chave, nome]. */
  const FAMILIAS = [["blocos", QUER], ["parque", QUER_NO_PARQUE], ["mundo", querDa("mundo")]], nomeDaPeca = (k) => (FAMILIAS.find(([, q]) => q[k]) || [, {}])[1][k], pedacos = () => FAMILIAS.flatMap(([c, q]) => (g[c] || []).filter((k) => q[k]).map((k) => [c, k, q[k]]));

  /* ================================================== o painel */
  const etiqueta = (texto, aoTirar, classe = "") => el("span", { class: "aq-gr-tag " + classe }, el("span", { text: texto }), el("button", { type: "button", "aria-label": `Tirar ${texto} da lista`, title: "Tirar da lista", on: { click: () => { aoTirar(); guardar(); mostrar(); } } }, icone("bi-x-lg")));
  function mostrar() {
    const s = E.sala(), ordem = M.modelosPara(s.area, s.pe), i = ordem.indexOf(g.modelo), vista = todos ? ordem : [...new Set([...(i >= 4 ? [g.modelo] : []), ...ordem])].slice(0, 4), travados = E.doc.objetos.filter((o) => o.travado).length, linhas = linhasDe(), feitas = ideias.quantas();
    const quero = [...querem().map((k) => etiqueta(nomeDoPeso(k), () => dizer(k, "pode"))), ...Object.entries(qtd()).filter(([id]) => itemDe.has(id)).map(([id, n]) => etiqueta((n > 1 ? `${n} × ` : "") + itemDe.get(id).nome, () => { g.qtd = { ...qtd() }; delete g.qtd[id]; })), ...pedacos().map(([c, k, nome]) => etiqueta(nome, () => { g[c] = g[c].filter((x) => x !== k); })), ...daColecao().map(([k, n]) => etiqueta((n > 1 ? `${n} × ` : "") + E.colecao.get(k).nome, () => { g.colecao = { ...g.colecao }; delete g.colecao[k]; }))];
    const foraVale = g.fora.filter((id) => itemDe.has(id)), nao = [...recusam().map((k) => etiqueta(nomeDoPeso(k), () => dizer(k, "pode"), "aq-gr-tag--nao")), ...(g.evita || []).filter(nomeDaPeca).map((k) => etiqueta(nomeDaPeca(k), () => { g.evita = g.evita.filter((x) => x !== k); if (!g.evita.length) delete g.evita; }, "aq-gr-tag--nao")), ...(foraVale.length > 4 ? [etiqueta(foraVale.length === maquinas.length ? "todas as máquinas" : `${foraVale.length} máquinas`, () => { g.fora = []; }, "aq-gr-tag--nao")] : foraVale.map((id) => etiqueta(itemDe.get(id).nome, () => { g.fora = g.fora.filter((x) => x !== id); }, "aq-gr-tag--nao")))];
    caixa.replaceChildren(
      el("p", { class: "aq-sala-resumo" }, icone("bi-bounding-box"), el("span", {}, el("b", { text: `${M.metros(s.x1 - s.x0)} × ${M.metros(s.z1 - s.z0)} m` }), ` · ${M.m2(s.area)} m² · pé-direito ${M.metros(s.pe)} m`), botao({ texto: "Mudar", aoClicar: () => E.abrirPainel("espaco") })),
      blocoDoPedido(E, g, { aoUsar: () => { mais = false; guardar(); mostrar(); }, gerar: () => gerar() }),
      secao("1. Que espaço é este?", el("div", { class: "aq-modelos" }, vista.map((k) => { const p = M.PROGRAMAS[k]; return el("button", { type: "button", class: "aq-modelo", "aria-pressed": String(k === g.modelo), on: { click: () => trocarModelo(k) } }, icone(p.icone), el("strong", { text: p.nome }), el("small", { text: p.sub }), k === ordem[0] ? el("em", { text: "combina com a sala" }) : null); })), botao({ texto: todos ? "Ver menos" : `Ver os ${ordem.length} modelos`, icone: todos ? "bi-chevron-up" : "bi-chevron-down", classe: "aq-botao--leve", aoClicar: () => { todos = !todos; mostrar(); } })),
      secao("2. Que linhas entram no sorteio?", el("div", { class: "aq-gr-linhas", role: "group", "aria-label": "As linhas do sorteio" }, Object.entries(LINHAS).map(([k, l]) => el("button", { type: "button", dados: { linha: k }, "aria-pressed": String(linhas.includes(k)), title: `${l.nome}: ${l.sub}`, on: { click: () => { const n = linhas.includes(k) ? linhas.filter((x) => x !== k) : [...linhas, k]; if (!n.length) { avisar("aviso", "Deixe pelo menos uma linha", "É dela que saem as ideias."); return; } g.linhas = Object.keys(LINHAS).filter((x) => n.includes(x)); guardar(); mostrar(); } } }, icone(l.icone), el("strong", { text: l.nome }), el("small", { text: l.sub }))))),
      secao("3. O que entra", quero.length || nao.length ? null : el("p", { class: "aq-mini", text: "Sem pedido, eu escolho o que combina com a sala. Toque para dizer o que não pode faltar e o que você não quer." }),
        quero.length ? el("div", { class: "aq-gr-tags" }, el("b", { text: "Quero" }), quero) : null, nao.length ? el("div", { class: "aq-gr-tags" }, el("b", { text: "Não quero" }), nao) : null,
        el("div", { class: "aq-gr-entra" }, botao({ icone: "bi-joystick", texto: "Máquinas do site", aoClicar: escolherMaquinas }), botao({ icone: "bi-bricks", texto: "Brinquedos", aoClicar: escolherBrinquedos }), E.colecao.size ? botao({ icone: "bi-bookmark-heart", texto: "Da coleção", aoClicar: escolherDaColecao }) : null)),
      secao("4. As cores", fichas({ classe: "aq-fichas--temas", opcoes: [{ v: "", nome: "Você escolhe", icone: "bi-stars" }, ...Object.entries(TEMAS).map(([v, t]) => ({ v, nome: t.nome, cores: [t.casa.coluna, ...t.casa.pisos.slice(0, 2), t.casa.toboga] }))], valor: g.tema || "", aoMudar: (v) => { g.tema = v; guardar(); } })),
      secao("5. Quer contar mais alguma coisa?", campoTexto({ dica: "Ex.: quero mais máquinas e um cantinho para bebês", valor: g.obs || "", limite: 400, linhas: 2, aoMudar: (t) => { g.obs = t; guardar(); } }), E.dados.tem_ia ? null : el("p", { class: "aq-mini", text: "Sem a inteligência artificial ligada, eu entendo pedidos simples: maior, mais máquinas, para os pequenos, menos apertado." })),
      botao({ texto: mais ? "Menos escolhas" : "Mais escolhas (quanto de cada, lojinhas, apoio)", icone: mais ? "bi-chevron-up" : "bi-sliders", classe: "aq-botao--leve", aoClicar: () => { mais = !mais; mostrar(); } }));
    if (mais) {
      const pesos = pesosDe(), niveis = Object.keys({ ...pesos, eletronicos: pesos.eletronicos || 0 }), base = (k) => P().pesos[k] || 24;
      caixa.append(
        secao("Quanto de cada coisa", ...niveis.map((k) => el("div", { class: "aq-peso" }, el("span", { text: nomeDoPeso(k) }), fichas({ classe: "aq-fichas--nivel", rotulo: nomeDoPeso(k), opcoes: NIVEIS.map((n, v) => ({ v, nome: n })), valor: !pesos[k] ? 0 : pesos[k] < base(k) * 0.8 ? 1 : pesos[k] > base(k) * 1.2 ? 3 : 2, aoMudar: (v) => { g.pesos = { ...pesosDe(), [k]: [0, base(k) * 0.5, base(k), base(k) * 1.7][v] }; guardar(); } })))),
        secao("Lojinhas (do Kid Play e do brinquedão)", fichas({ varias: true, opcoes: LOJAS_DA_VILA.map((v) => ({ v, nome: NOMES_DAS_LOJAS[v] })), valor: g.lojas || [], aoMudar: (v) => { g.lojas = v; guardar(); } }), campoTexto({ rotulo: "Nome na placa", valor: g.texto || "", limite: 24, dica: "KIDS PLAY", aoMudar: (t) => { g.texto = t; guardar(); } })),
        secao("Faz de conta solto", fichas({ varias: true, opcoes: Object.entries(M.APOIO).filter(([, a]) => ["fazdeconta", "pequenos"].includes(a.grupo)).map(([v, a]) => ({ v, nome: a.nome })), valor: g.faz || P().faz, aoMudar: (v) => { g.faz = v; guardar(); } })),
        secao("Recepção e pais", fichas({ varias: true, opcoes: Object.entries(M.APOIO).filter(([, a]) => a.grupo === "apoio" || a.grupo === "ilustrativo").map(([v, a]) => ({ v, nome: a.nome })), valor: g.apoio || [...new Set(P().apoio)], aoMudar: (v) => { g.apoio = v; guardar(); } })));
    }
    caixa.append(blocoDasOpcoes(E), el("div", { class: "aq-painel-fim" }, travados ? el("p", { class: "aq-mini", text: `${travados} ${travados === 1 ? "coisa travada fica" : "coisas travadas ficam"} onde ${travados === 1 ? "está" : "estão"}.` }) : null, feitas ? botao({ icone: "bi-collection", texto: feitas === 1 ? "Ver a ideia que eu já fiz" : `Ver as ${feitas} ideias que eu já fiz`, aoClicar: () => ideias.abrir() }) : null, botao({ icone: "bi-stars", texto: feitas ? "Gerar outras 3 ideias" : "Gerar 3 ideias", classe: "aq-botao--magico aq-botao--grande", aoClicar: () => gerar() })));
  }
  /** Outro modelo: o que a pessoa disse que não quer continua valendo; o resto volta ao do modelo. */
  function trocarModelo(k) { const nao = Object.fromEntries(Object.entries(g.pesos || {}).filter(([, v]) => v === 0)), p = M.PROGRAMAS[k].pesos, sobra = Object.keys(p).some((x) => !(x in nao)); g.modelo = k; delete g.faz; delete g.apoio; if (sobra && Object.keys(nao).length) g.pesos = nao; else delete g.pesos; guardar(); mostrar(); }

  /* ================================================== os brinquedos: o que quer e o que não quer */
  const TRES = [{ v: "nao", nome: "Não" }, { v: "pode", nome: "Pode" }, { v: "quero", nome: "Quero" }];
  function escolherBrinquedos() {
    const j = janela(E.raiz, { titulo: "Que brinquedos entram", sub: "Diga só o que importa. No “pode”, quem decide sou eu.", classe: "aq-janela--larga", aoFechar: () => { guardar(); mostrar(); } }), s = E.sala(), W = Math.max(s.x1 - s.x0, s.z1 - s.z0), D = Math.min(s.x1 - s.x0, s.z1 - s.z0); j.pe.append(botao({ texto: "Pronto", classe: "aq-botao--ok", aoClicar: j.fechar }));
    const naoCabe = (a) => (M.peDe(a) > s.pe ? `precisa de ${M.metros(M.peDe(a))} m de altura` : Math.max(...a.min) > W || Math.min(...a.min) > D ? `precisa de ${M.metros(Math.max(...a.min))} × ${M.metros(Math.min(...a.min))} m` : "");
    j.corpo.append(el("div", { class: "aq-gr-brinquedos" }, Object.entries(E.catalogo.areas).map(([k, a]) => { const nao = naoCabe(a), noModelo = k in P().pesos || (P().principal || []).includes(k); return el("div", { class: "aq-gr-brinquedo" }, el("div", {}, el("strong", { text: a.nome }), el("small", { class: nao ? "aq-alerta" : null, text: nao ? `Não cabe: ${nao}` : noModelo ? "já costuma entrar neste modelo" : "não vem neste modelo" })), fichas({ classe: "aq-fichas--nivel", rotulo: a.nome, opcoes: k in P().pesos ? TRES.slice(0, 2) : TRES, valor: situacao(k), aoMudar: (v) => dizer(k, v) })); })),
      ...FAMILIAS.map(([c, q]) => secao(`${E.catalogo.areas[c] ? E.catalogo.areas[c].nome : c}: o que não pode faltar nele`, fichas({ varias: true, opcoes: Object.entries(q).map(([v, nome]) => ({ v, nome })), valor: g[c] || [], aoMudar: (v) => { g[c] = v; if (g.evita) g.evita = g.evita.filter((k) => !v.includes(k)); if (v.length && situacao(c) !== "quero" && !(P().principal || []).includes(c)) dizer(c, "quero"); } }))));
  }

  /* ================================================== as máquinas, uma a uma */
  function escolherMaquinas() {
    let busca = "", so = "todas"; const j = janela(E.raiz, { titulo: "Que máquinas entram", sub: "Só as que estão no site, na medida do cadastro. No “pode”, quem decide sou eu.", classe: "aq-janela--larga", aoFechar: () => { guardar(); mostrar(); } }), grade = el("div", { class: "aq-escolha" }), conta = el("span", { class: "aq-mini" });
    const campo = campoTexto({ dica: "Buscar pelo nome" }); campo.campo.addEventListener("input", () => { busca = campo.campo.value; lista(); });
    j.corpo.append(el("div", { class: "aq-escolha-topo" }, campo, fichas({ opcoes: [{ v: "todas", nome: "Todas" }, { v: "quero", nome: "Quero" }, { v: "nao", nome: "Não quero" }, { v: "3d", nome: "Com 3D próprio" }, { v: "grandes", nome: "Brinquedos grandes" }], valor: so, aoMudar: (v) => { so = v; lista(); } }), el("div", { class: "aq-linha" }, botao({ texto: "Todas podem", aoClicar: () => { g.fora = []; lista(); } }), botao({ texto: "Nenhuma", titulo: "Marcar todas como não quero; depois é só escolher as que entram", aoClicar: () => { g.fora = maquinas.map((m) => String(m.id)); g.qtd = Object.fromEntries(Object.entries(qtd()).filter(([id]) => grandes.some((m) => String(m.id) === id))); lista(); } }))), grade); j.pe.append(conta, botao({ texto: "Pronto", classe: "aq-botao--ok", aoClicar: j.fechar }));
    const por = (id, n) => { g.qtd = { ...qtd(), [id]: Math.min(30, Math.max(0, n)) }; if (!g.qtd[id]) delete g.qtd[id]; if (g.qtd[id]) g.fora = g.fora.filter((x) => x !== id); };
    function cartao(m) {
      const id = String(m.id), grande = m.tipo === "grande" || !!m.conjunto, [h, w, d] = m.medidas, alto = Number(h) + M.REGRAS.folgaTeto > E.sala().pe, q = el("div", { class: "aq-opcao" });
      const ver = () => {
        const n = qtd()[id] || 0, st = n ? "quero" : grande || !g.fora.includes(id) ? "pode" : "nao"; q.dataset.sim = st === "nao" ? "" : "1"; q.dataset.quero = n ? "1" : "";
        q.replaceChildren(el("button", { type: "button", class: "aq-opcao-foto", "aria-pressed": String(st === "quero"), title: n ? "Não precisa mais" : "Quero esta", on: { click: () => { por(id, n ? 0 : 1); ver(); contar(); } } }, m.capa ? el("img", { src: m.capa, alt: "", loading: "lazy" }) : el("span", { class: "aq-figura" }, icone("bi-joystick")), st === "pode" ? null : el("i", { class: "bi " + (n ? "bi-heart-fill" : "bi-slash-circle"), "aria-hidden": "true" }), el("em", { class: m.modelo ? null : "aq-ilus", text: m.modelo ? "3D" : "3D ilustrativo" })), el("strong", { text: m.nome }), el("small", { text: `${M.metros(w)} × ${M.metros(d)} · alt. ${M.metros(h)} m${M.estimativa(m) ? ` (${M.estimativa(m)} estimada)` : ""}` }), ...(alto ? [el("small", { class: "aq-alerta", text: "não cabe neste pé-direito" })] : []),
          fichas({ classe: "aq-fichas--nivel", rotulo: m.nome, opcoes: grande ? TRES.slice(1).map((o) => (o.v === "pode" ? { v: "pode", nome: "Sem pedir" } : o)) : TRES, valor: st, aoMudar: (v) => { por(id, v === "quero" ? Math.max(1, n) : 0); if (!grande) { g.fora = g.fora.filter((x) => x !== id); if (v === "nao") g.fora.push(id); } ver(); contar(); } }),
          ...(n ? [el("div", { class: "aq-quero" }, el("span", { text: "quantas" }), el("button", { type: "button", text: "−", "aria-label": "Menos", on: { click: () => { por(id, n - 1); ver(); contar(); } } }), el("b", { text: String(n) }), el("button", { type: "button", text: "+", "aria-label": "Mais", on: { click: () => { por(id, n + 1); ver(); contar(); } } }))] : []));
      }; ver(); return q;
    }
    function contar() { const p = Object.values(qtd()).reduce((a, b) => a + b, 0), n = maquinas.length - g.fora.length; conta.textContent = `${p ? `${p} pedida${p > 1 ? "s" : ""} · ` : ""}${n === maquinas.length ? "todas podem entrar" : `${n} de ${maquinas.length} podem entrar`}`; }
    function lista() { const l = (so === "grandes" ? grandes : so === "quero" ? E.catalogo.itens : maquinas).filter((m) => (!busca || limpo(`${m.nome} ${m.tambem || ""}`).includes(limpo(busca))) && (so !== "quero" || qtd()[String(m.id)]) && (so !== "nao" || g.fora.includes(String(m.id))) && (so !== "3d" || m.modelo || temMaquina3d(m))); contar(); grade.replaceChildren(...l.map(cartao)); if (!l.length) grade.append(el("p", { class: "aq-mini", text: so === "quero" ? "Nada pedido ainda: toque numa foto para pedir." : "Nenhuma máquina assim." })); }
    lista();
  }

  /* ================================================== a coleção da equipe */
  const daColecao = () => Object.entries(g.colecao || {}).filter(([k, n]) => n > 0 && E.colecao.has(k));
  function escolherDaColecao() {
    const j = janela(E.raiz, { titulo: "O que da coleção não pode faltar", sub: "Entra em todas as ideias, na medida em que foi guardado.", classe: "aq-janela--larga", aoFechar: () => { guardar(); mostrar(); } }), grade = el("div", { class: "aq-escolha" }); j.corpo.append(grade); j.pe.append(botao({ texto: "Pronto", classe: "aq-botao--ok", aoClicar: j.fechar })); const itens = [...E.colecao.values()].sort((a, b) => b.id - a.id);
    const cartoes = itens.map((c) => { const id = String(c.id), foto = el("span", { class: "aq-figura" }, icone("bi-bookmark-heart")), n = el("b"), q = el("div", { class: "aq-opcao" }), por = (v) => { g.colecao = { ...(g.colecao || {}), [id]: Math.max(0, Math.min(12, v)) }; if (!g.colecao[id]) delete g.colecao[id]; ver(); }, tem = () => (g.colecao || {})[id] || 0, ver = () => { n.textContent = String(tem()); q.dataset.sim = tem() ? "1" : ""; b.setAttribute("aria-pressed", String(!!tem())); }, b = el("button", { type: "button", class: "aq-opcao-foto", on: { click: () => por(tem() ? 0 : 1) } }, foto); q.append(b, el("strong", { text: c.nome }), el("small", { text: `${M.metros(c.w)} × ${M.metros(c.d)} · alt. ${M.metros(c.h)} m` }), el("div", { class: "aq-quero" }, el("span", { text: "quero" }), el("button", { type: "button", text: "−", "aria-label": "Menos", on: { click: () => por(tem() - 1) } }), n, el("button", { type: "button", text: "+", "aria-label": "Mais", on: { click: () => por(tem() + 1) } }))); ver(); return { id, q, foto }; });
    grade.append(...cartoes.map((c) => c.q)); E.daColecao(itens.map((c) => c.id)).then(async () => { for (const c of cartoes) { if (!c.q.isConnected) return; const it = E.colecao.get(c.id); if (!it || !it.objetos) continue; const u = await E.fotoDe("col-" + c.id, () => it.objetos); if (u) c.foto.replaceWith(el("img", { src: u, alt: "" })); } }).catch(() => null);
  }

  /* ================================================== o pedido na forma que a cabeça entende (pensar.js) */
  function programa() {
    const p = P(), op = { ...((g.lojas || []).length ? { lojas: g.lojas } : {}), ...(g.texto ? { texto: g.texto } : {}) }, pesos = pesosDe(), nao = new Set(recusam()), grandesPedidos = querem().filter(eDePrincipal); for (const k of grandesPedidos) delete pesos[k];
    let principal = (grandesPedidos.length ? grandesPedidos : p.principal || []).filter((k) => !nao.has(k)); if (grandesPedidos.length && !pesos.principal) pesos.principal = 40; if (!principal.length) delete pesos.principal; if (!principal.length) principal = p.principal;
    for (const k of Object.keys(pesos)) if (!(pesos[k] > 0)) delete pesos[k]; const doModelo = p.opcoes || {}, itens = (c) => ({ ...(doModelo[c] || {}), ...((g[c] || []).length ? { itens: g[c] } : {}) }), planta = plantaVale(g) ? limparEsboco(g.esboco) : null;
    return { pesos, principal, faz: g.faz || p.faz, apoio: g.apoio ? [...g.apoio, ...p.apoio.filter((k, i) => g.apoio.includes(k) && p.apoio.indexOf(k) !== i)] : p.apoio, so: maquinas.filter((m) => !g.fora.includes(String(m.id))).map((m) => String(m.id)), itens: Object.entries(qtd()).filter(([id]) => itemDe.has(id)).map(([id, n]) => ({ id, qtd: n })), conjuntos: daColecao().flatMap(([k, n]) => { const c = E.colecao.get(k); return c.objetos ? Array.from({ length: n }, () => blocoDoConjunto(c, E.catalogo)) : []; }), blocos: p.blocos, nao: [...nao, ...(g.evita || [])], quer: grandesPedidos, opcoes: { ...doModelo, vila: { ...(doModelo.vila || {}), ...op }, blocos: { ...itens("blocos"), ...op }, parque: { ...itens("parque"), ...(planta ? { planta } : {}) }, mundo: itens("mundo") }, temas: g.tema ? [g.tema] : p.temas };
  }
  /** O que as ideias precisam a cada rodada: { programa, linhas, obs, nome, gerador, paraIA }. */
  async function montarPedido() {
    await E.daColecao(daColecao().map(([k]) => k)); const nomes = (id) => (itemDe.get(id) || {}).nome || id, pr = programa();
    return { programa: pr, linhas: linhasDe(), obs: g.obs || "", nome: P().nome, modelo: g.modelo, gerador: g, paraIA: { modelo: P().nome, pesos: pr.pesos, brinquedos_principais: pr.principal, linhas: linhasDe(), maquinas_pedidas: pr.itens.map((i) => ({ id: i.id, nome: nomes(i.id), quantidade: i.qtd })), maquinas_proibidas: g.fora.slice(), tema: g.tema || "" } };
  }
  const ideias = criarIdeias(E, { montarPedido, aoMudar: () => mostrar() });
  function gerar() {
    if (!programa().so.length && Object.keys(pesosDe()).length === 1 && pesosDe().eletronicos && !Object.keys(qtd()).length) { avisar("aviso", "Nenhuma máquina pode entrar", "Este modelo é só de máquinas: libere pelo menos uma."); escolherMaquinas(); return; }
    ideias.gerar();
  }
  mostrar(); E.ao("painel", (k) => { if (k === "gerar") mostrar(); }); E.gerar = gerar; E.verIdeias = () => ideias.abrir();
}
