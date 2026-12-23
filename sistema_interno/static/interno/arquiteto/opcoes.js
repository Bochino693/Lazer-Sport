/* ======================================================================
   OS MODELOS SALVOS, no editor (LEIA-ME-V10, seções 201 e 204): as ideias
   do gerador guardadas inteiras, para o cliente ver lado a lado e escolher.
   No servidor e na página dele o nome é "opção".

     iniciarOpcoes(E)             uma chamada no arquiteto.js, com a tela montada
     salvarIdeias(E, ideias, op)  um toque: salva sem perguntar nada
     abrirGuardar(E, op)          a janela de escolher quais, quando não cabem todas
     telaDasOpcoes(E, lugar)      a aba "Modelos salvos" do Apresentar
     blocoDasOpcoes(E)            o resumo deles no painel Gerar
     botaoDosSalvos(E)            o "3 salvos" da barra do projeto

   Um conjunto por projeto. `E.dados.opcoes` e `E.dados.link_das_opcoes` são o
   que o servidor disse por último. Com ?opcao=<id> o editor está aberto numa
   opção: guarda nela, e o projeto fica como está.
   ====================================================================== */
import * as M from "./motor.js";
import { LINHAS } from "./repertorio.js";
import { resumoDe, folhasDoDeck, tituloPadrao, CORES_DAS_OPCOES } from "./opcoes-papel.js";
import { carregarLogo } from "./folhas-casa.js";
import { pdfDe } from "./papel.js";
import { abrirMandar } from "./mandar.js";
import { abrirOrcamento } from "./orcar.js";
import { el, icone, botao, fichas, campoTexto, secao, janela, avisar, confirmar, baixar, nomeDeArquivo } from "./ui.js";

/** As fotos guardadas são 3:2: a mesma proporção na página do cliente e no papel. */
const FOTO = [1600, 1066], VISTAS = ["chega", "alto", "fundo"], ouvintes = new Set();
const plural = (n, um, varios) => `${n} ${n === 1 ? um : varios}`, opcoesDe = (E) => E.dados.opcoes || [], linkDe = (E) => E.dados.link_das_opcoes || {}, maximo = (E) => E.dados.max_opcoes || 12, corDe = (o, i) => CORES_DAS_OPCOES[i % CORES_DAS_OPCOES.length];
export const projetoUrl = (E) => E.dados.projeto_url || location.pathname;
/** Uma janela por cima de outra: o Esc fecha só ela. */
export function janelaPorCima(E, op) { const tecla = (e) => { if (e.key !== "Escape" || document.querySelector(".ls-aviso-janela, .modal.show")) return; e.stopPropagation(); e.preventDefault(); j.fechar(); }, j = janela(E.raiz, { ...op, aoFechar: () => window.removeEventListener("keydown", tecla, true) }); window.addEventListener("keydown", tecla, true); return j; }

/** De onde a câmera olha: da porta para dentro, um pouco de lado, na altura em que se vê o salão todo. */
export function olhar(doc, k) {
  const s = M.prepararSala(doc.espaco), cx = (s.x0 + s.x1) / 2, cz = (s.z0 + s.z1) / 2, aberto = s.lados.find((l) => l.tipo === "aberto"), p = s.portas[0] ? s.portas[0].meio : aberto ? [(aberto.a[0] + aberto.b[0]) / 2, (aberto.a[1] + aberto.b[1]) / 2] : [cx, s.z1], lado = s.portas[0] ? s.portas[0].lado : aberto, frente = lado ? Math.atan2(-lado.n[0], -lado.n[1]) : Math.atan2(p[0] - cx, p[1] - cz), t = (p[0] - cx) * Math.cos(frente) - (p[1] - cz) * Math.sin(frente), v = t > 0.2 ? 1 : t < -0.2 ? -1 : 1;
  return { chega: { giro: frente + v * 0.36, inclinacao: 0.4, folga: 0.93, alvoY: 0.17 }, alto: { giro: frente + v * 0.42, inclinacao: 0.92, folga: 1.0, alvoY: 0 }, fundo: { giro: frente + Math.PI + v * 0.5, inclinacao: 0.56, folga: 0.98, alvoY: 0.06 } }[k];
}

/* ====================================================================== o que o servidor disse, e quem está mostrando */
function receber(E, r) { if (r.opcoes) { E.dados.opcoes = r.opcoes; E.dados.link_das_opcoes = r.link_das_opcoes; if (r.situacao) E.dados.situacao = r.situacao; } for (const o of ouvintes) if (o.lugar.isConnected) o.faz(); else ouvintes.delete(o); return r; }
export const pedir = async (E, acao, dados = {}, op) => receber(E, await E.pedir(acao, dados, op));
/** Mostra `faz` agora e sempre que as opções mudarem, enquanto `lugar` estiver na tela. */
const acompanhar = (lugar, faz) => { faz(); ouvintes.add({ lugar, faz }); };

/** A planta de uma opção, com as receitas dos objetos que ela usa. */
async function abrirPlanta(E, id) { const r = await E.pedir("opcao", { opcao: id, fazer: "abrir" }); for (const [k, v] of Object.entries(r.criados || {})) if (!E.receitas.has(k)) E.receitas.set(k, v); return r; }

/* ====================================================================== as fotos que faltam */
let fotografando = null;
/** Tira as fotos que faltam (`so`: destas opções), uma de cada vez, e manda com o resumo da planta de agora. */
export function completarFotos(E, aoAndar = () => {}, so = null) {
  if (fotografando) { fotografando.avisar.add(aoAndar); return fotografando.pronto.then(() => (so ? completarFotos(E, aoAndar, so) : undefined)); }
  const avisa = new Set([aoAndar]), diz = (t) => { for (const f of avisa) f(t); };
  const pronto = (async () => {
    for (const { id } of opcoesDe(E).filter((o) => o.faltam.length && (!so || so.includes(o.id)))) {
      const o = opcoesDe(E).find((x) => x.id === id); if (!o || !o.faltam.length) continue; const { documento: doc, edicao } = await abrirPlanta(E, id), envio = { opcao: id, edicao, resumo: E.comoArquivo(resumoDe(doc, E.catalogo, (o.resumo || {}).linha || "")) }, faltam = o.faltam.slice();
      for (const [i, v] of faltam.entries()) { diz(`Tirando as fotos de “${o.nome}” (${i + 1} de ${faltam.length})…`); envio["foto_" + v] = await E.retrato(doc, ...FOTO, olhar(doc, v)); }
      try { await pedir(E, "opcao_fotos", envio); } catch (e) { if (!(e.dados && e.dados.conflito)) throw e; } // mudou no meio: a próxima vez tira de novo
    }
    diz("");
  })().finally(() => { fotografando = null; });
  fotografando = { avisar: avisa, pronto }; return pronto;
}

/* ====================================================================== salvar as ideias */
/** Esta ideia já é um modelo salvo do projeto (o que foi tirado depois pode ser salvo de novo). */
export const estaSalva = (E, i) => !!i.salva && opcoesDe(E).some((o) => o.id === i.salva);
/** Um toque: salva as ideias inteiras, sem perguntar nada. `pronta(i)` é a foto que já saiu ("" se não); a que faltar vai depois, com `foto(i)`.
    Devolve quantas entraram, ou -1 se não cabem todas (aí quem escolhe é a pessoa, em abrirGuardar). */
export async function salvarIdeias(E, ideias, { pronta, foto }) {
  const novas = ideias.filter((i) => !estaSalva(E, i)), depois = []; if (!novas.length) return 0; if (opcoesDe(E).length + novas.length > maximo(E)) return -1;
  const envio = { quantas: novas.length, trocar: "0" }; for (const [k, i] of novas.entries()) if (!(await porNoEnvio(E, envio, k, i, i.nome, pronta(i)))) depois.push(i);
  const r = await pedir(E, "opcoes_guardar", envio, { url: projetoUrl(E) }); novas.forEach((i, k) => { i.salva = r.novas[k]; });
  (async () => { for (const i of depois) { const u = await foto(i), o = opcoesDe(E).find((x) => x.id === i.salva); if (u && o && !o.fotos.chega) await pedir(E, "opcao_fotos", { opcao: o.id, edicao: o.edicao, foto_chega: await (await fetch(u)).blob() }, { url: projetoUrl(E) }); } })().catch((e) => console.warn("a foto do modelo salvo sai depois", e)); return novas.length;
}
/** Uma ideia no pedido de salvar. Devolve se a foto foi junto. */
async function porNoEnvio(E, envio, k, i, nome, u) { envio[`nome_${k}`] = nome; envio[`dados_${k}`] = E.comoArquivo(i.doc); envio[`resumo_${k}`] = E.comoArquivo(resumoDe(i.doc, E.catalogo, i.linha || "")); if (u) envio[`foto_${k}`] = await (await fetch(u)).blob(); return !!u; }
/** `agora`: as ideias da rodada na tela (entram marcadas); `antes`: as outras; `foto(i)` devolve o endereço da foto dela, tirando se faltar. */
export function abrirGuardar(E, { agora, antes = [], foto, aoGuardar = () => {} }) {
  const todas = [...agora, ...antes].filter((i) => !estaSalva(E, i)), ja = opcoesDe(E), limite = maximo(E), marcadas = new Set(todas.filter((i) => agora.includes(i)).slice(0, limite)), nomes = new Map(todas.map((i) => [i, i.nome])); let trocar = false, ocupado = false;
  const j = janelaPorCima(E, { titulo: "Escolher quais salvar", sub: `Cabem ${limite} modelos salvos por projeto. O projeto aberto não muda.`, classe: "aq-janela--larga aq-janela--opcoes" }), conta = el("p", { class: "aq-mini", role: "status" }), ok = botao({ icone: "bi-bookmark-check", texto: "Salvar", classe: "aq-botao--ok", aoClicar: guardar });
  const cabem = () => limite - (trocar ? 0 : ja.length);
  function cartao(i) {
    const caixa = el("article", { class: "aq-op-escolher", dados: { marcada: String(marcadas.has(i)) } }), marca = el("button", { type: "button", class: "aq-op-foto", role: "checkbox", "aria-checked": String(marcadas.has(i)), "aria-label": `Salvar a ideia ${i.n}: ${i.nome}`, on: { click: () => { if (ocupado) return; if (marcadas.has(i)) marcadas.delete(i); else marcadas.add(i); caixa.dataset.marcada = String(marcadas.has(i)); marca.setAttribute("aria-checked", String(marcadas.has(i))); contar(); } } }, el("span", { class: "aq-gira" }), el("span", { class: "aq-op-marca" }, icone("bi-check-lg")));
    const nome = campoTexto({ rotulo: "Nome que o cliente lê", valor: nomes.get(i), limite: 60, aoMudar: (t) => nomes.set(i, t || i.nome) }); caixa.append(marca, nome, el("small", { text: [(LINHAS[i.linha] || {}).nome, i.numeros && `${Math.round(i.numeros.ocupacao)}% do espaço em uso`].filter(Boolean).join(" · ") }));
    foto(i).then((u) => { const g = marca.querySelector(".aq-gira"); if (u) { if (g) g.replaceWith(el("img", { src: u, alt: "" })); } else if (g) g.replaceWith(icone("bi-image")); }); return caixa;
  }
  function contar() { const n = marcadas.size, passa = n - cabem(); conta.textContent = !n ? "Marque pelo menos um modelo." : passa > 0 ? `Cabem mais ${Math.max(0, cabem())}. Desmarque ${passa}.` : trocar && ja.length ? `${ja.length === 1 ? "O modelo salvo antes sai" : `Os ${ja.length} modelos salvos antes saem`}.` : ""; ok.disabled = ocupado || !n || passa > 0; ok.querySelector("span").textContent = ocupado ? "Salvando…" : n > 1 ? `Salvar os ${n} modelos` : "Salvar este modelo"; }
  async function guardar() {
    ocupado = true; contar(); try {
      const l = todas.filter((i) => marcadas.has(i)), envio = { quantas: l.length, trocar: trocar ? "1" : "0" };
      for (const [k, i] of l.entries()) await porNoEnvio(E, envio, k, i, nomes.get(i), await foto(i));
      const r = await pedir(E, "opcoes_guardar", envio, { url: projetoUrl(E) }); l.forEach((i, k) => { i.salva = r.novas[k]; }); j.fechar(); aoGuardar(l.length);
    } catch (e) { ocupado = false; contar(); avisar("erro", "Não salvou", e.message); }
  }
  j.corpo.append(...(ja.length ? [fichas({ rotulo: "O que fazer com os que já estão salvos", opcoes: [{ v: "juntar", nome: `Juntar com ${ja.length === 1 ? "o que já está" : `os ${ja.length} que já estão`}`, icone: "bi-plus-lg" }, { v: "trocar", nome: "Trocar pelos novos", icone: "bi-arrow-repeat" }], valor: "juntar", aoMudar: (v) => { trocar = v === "trocar"; contar(); } })] : []), el("div", { class: "aq-op-grade" }, todas.filter((i) => agora.includes(i)).map(cartao)), ...(todas.some((i) => antes.includes(i)) ? [el("h4", { class: "aq-op-titulo", text: "Das outras rodadas" }), el("div", { class: "aq-op-grade" }, todas.filter((i) => antes.includes(i)).map(cartao))] : []));
  j.pe.append(conta, ok); contar();
}
/** O projeto aberto como mais um modelo salvo. */
async function guardarOAberto(E, b) {
  b.disabled = true; try { const doc = JSON.parse(JSON.stringify(E.doc)); await pedir(E, "opcoes_guardar", { quantas: 1, trocar: "0", nome_0: E.dados.nome.slice(0, 60), dados_0: E.comoArquivo(doc), resumo_0: E.comoArquivo(resumoDe(doc, E.catalogo)) }, { url: projetoUrl(E) }); avisar("sucesso", "O projeto de agora está nos modelos salvos."); } catch (e) { avisar("erro", "Não salvou", e.message); b.disabled = false; }
}

/* ====================================================================== o que se faz com uma opção */
/** Vai para outra tela do editor com o que está aberto já guardado. */
async function irPara(E, url, b) { if (b) b.disabled = true; if (await E.guardar()) location.href = url; else { if (b) b.disabled = false; avisar("erro", "O que está aberto ainda não foi salvo", "Espere aparecer “Salvo” e tente de novo."); } }
function renomear(E, o) {
  const j = janelaPorCima(E, { titulo: `O nome do modelo ${opcoesDe(E).findIndex((x) => x.id === o.id) + 1}` }), nome = campoTexto({ rotulo: "Nome que o cliente lê", valor: o.nome, limite: 60 }), b = botao({ texto: "Guardar", classe: "aq-botao--ok", aoClicar: async () => { b.disabled = true; try { await pedir(E, "opcao", { opcao: o.id, fazer: "nome", nome: nome.campo.value }); j.fechar(); } catch (e) { avisar("erro", "Não guardou", e.message); b.disabled = false; } } });
  nome.campo.addEventListener("keydown", (e) => { if (e.key === "Enter") b.click(); }); j.corpo.append(nome); j.pe.append(b); nome.campo.focus(); nome.campo.select();
}
async function tirar(E, o) { if (!(await confirmar({ titulo: `Tirar o modelo “${o.nome}”?`, texto: "A planta e as fotos dele saem daqui e não voltam. O projeto não muda.", confirmar: "Tirar", cancelar: "Deixar", perigo: true }))) return; try { avisar("sucesso", (await pedir(E, "opcao", { opcao: o.id, fazer: "tirar" })).msg); if (E.dados.opcao === o.id) location.href = projetoUrl(E); } catch (e) { avisar("erro", "Não deu para tirar", e.message); } }
/** A planta da opção vira o projeto aberto: um passo do desfazer. */
async function usar(E, o, b, antes = () => {}) {
  if (E.dados.opcao) { irPara(E, `${projetoUrl(E)}?usar=${o.id}`, b); return; }
  if (b) b.disabled = true; try { const { documento } = await abrirPlanta(E, o.id); antes(); E.trocarDoc(documento); avisar("sucesso", `“${o.nome}” agora é o projeto`, "Os modelos salvos continuam aqui.", { rotulo: "Desfazer", aoClicar: () => E.desfazer() }); } catch (e) { avisar("erro", "Não abriu", e.message); if (b) b.disabled = false; }
}

/* ====================================================================== as telas */
const numeros = (r) => el("p", { class: "aq-op-numeros" }, [r.brincar ? `${M.m2(r.brincar)} m² de brinquedo` : "", r.maquinas ? plural(r.maquinas, "máquina", "máquinas") : "", r.uso ? `${r.uso}% em uso` : ""].filter(Boolean).map((t) => el("span", { text: t })));
function cartaoDaOpcao(E, o, i, fechar, foto = o.fotos.chega) {
  const aberta = E.dados.opcao === o.id;
  return el("article", { class: "aq-op-cartao", dados: { gostou: o.gostaram ? "1" : "", aberta: aberta ? "1" : "" }, estilo: { "--op": corDe(o, i) } },
    el("div", { class: "aq-op-foto" }, foto ? el("img", { src: foto, alt: `A opção ${i + 1}, de quem chega`, loading: "lazy" }) : el("span", { class: "aq-gira" }), el("b", { class: "aq-op-n", text: String(i + 1) }), o.gostaram ? el("span", { class: "aq-op-gostou", title: `Marcada em ${o.gostou_em}` }, icone("bi-heart-fill"), "O cliente gostou desta") : null),
    el("div", { class: "aq-op-texto" }, el("div", { class: "aq-op-nome" }, el("h4", { text: o.nome }), botao({ icone: "bi-pencil", titulo: `Mudar o nome de “${o.nome}”`, classe: "aq-botao--icone", aoClicar: () => renomear(E, o) })), numeros(o.resumo)),
    el("div", { class: "aq-op-acoes" }, aberta ? el("span", { class: "aq-op-aberta" }, icone("bi-eye"), "Aberta") : botao({ icone: "bi-pencil-square", texto: "Editar", titulo: "Abrir este modelo para mudar", aoClicar: (e) => irPara(E, o.editar, e.currentTarget) }), botao({ icone: "bi-check2-circle", texto: "Usar como projeto", classe: "aq-op-usar", aoClicar: (e) => usar(E, o, e.currentTarget, fechar) }), ...(E.dados.pode_orcar ? [botao({ icone: "bi-receipt", texto: "Orçamento", titulo: `Gerar o orçamento de “${o.nome}”`, classe: "aq-op-orcar", aoClicar: () => abrirOrcamento(E, o) })] : []), botao({ icone: "bi-trash3", titulo: `Tirar “${o.nome}”`, classe: "aq-botao--icone aq-botao--perigo", aoClicar: () => tirar(E, o) })));
}
/** Abre o Apresentar já na aba das opções. */
export const abrirOpcoes = (E) => { E.abaDaApresentacao = "opcoes"; import("./apresentar.js").then((m) => m.abrirApresentar(E)); };
/** Na barra do projeto: quantos modelos estão salvos; tocar mostra. Some quando não há nenhum. */
export function botaoDosSalvos(E) {
  const b = botao({ icone: "bi-bookmark-check", texto: "Salvos", classe: "aq-op-salvos", aoClicar: () => abrirOpcoes(E) }), n = el("b"); b.append(n);
  acompanhar(b, () => { const q = opcoesDe(E).length; b.hidden = !q; n.textContent = String(q); b.title = `Ver ${q === 1 ? "o modelo salvo" : `os ${q} modelos salvos`}`; b.setAttribute("aria-label", b.title); }); return b;
}
/** No painel Gerar: os salvos em miniatura. */
export function blocoDasOpcoes(E) {
  const lugar = el("div", { class: "aq-op-bloco" }); acompanhar(lugar, () => { const l = opcoesDe(E); lugar.hidden = !l.length; lugar.replaceChildren(...(l.length ? [secao(plural(l.length, "modelo salvo", "modelos salvos"), el("div", { class: "aq-op-lista" }, l.map((o, i) => cartaoDaOpcao(E, o, i, undefined, o.mini))), botao({ icone: "bi-send", texto: "Mandar para o cliente", classe: "aq-botao--ok aq-botao--grande", aoClicar: () => abrirMandar(E, { oque: "modelos" }) }))] : [])); }); return lugar;
}

/** A aba "Modelos salvos" do Apresentar. `fechar`: fecha a janela em volta. */
export function telaDasOpcoes(E, fechar) {
  const corpo = el("div", { class: "aq-op-tela" }), estado = el("p", { class: "aq-mini", role: "status" }), cartoes = el("div", { class: "aq-op-grade" }), lado = el("div", { class: "aq-op-saidas" }); let titulo = null, fazendo = false;
  const cheia = () => opcoesDe(E).length >= maximo(E), diz = (t) => { estado.textContent = t; };
  const comFotos = async (faz) => { if (fazendo) return; fazendo = true; mostrar(); try { await completarFotos(E, diz); await faz(); } catch (e) { avisar("erro", "Não deu certo", e.message); } finally { fazendo = false; diz(""); mostrar(); } };
  const soLink = (fazer) => pedir(E, "opcoes_link", { fazer }, { url: projetoUrl(E) }).then((r) => avisar("sucesso", r.msg)).catch((e) => avisar("erro", "Não deu certo", e.message));
  function doLink() {
    const k = linkDe(E), n = opcoesDe(E).length; titulo = campoTexto({ rotulo: "Título que o cliente lê", valor: titulo ? titulo.campo.value : k.titulo, limite: 90, dica: tituloPadrao(n) });
    const manda = botao({ icone: "bi-send", texto: "Mandar para o cliente", classe: "aq-botao--ok aq-botao--grande", aoClicar: () => { const t = titulo.campo.value.trim(); abrirMandar(E, { oque: "modelos", ...(t === (k.titulo || "") ? {} : { titulo: t }) }); } });
    if (!k.ligado) return secao("Para o cliente", el("p", { class: "aq-mini", text: "Uma página só, com os modelos lado a lado. Ele vê as fotos e as medidas, abre cada um em 3D e marca o que gostou. Não aparecem anotações nem dados da fábrica." }), titulo, manda);
    return secao("Para o cliente", el("p", { class: k.mudou ? "aq-nota" : "aq-mini", text: k.mudou ? "Os modelos mudaram depois que você mandou. O cliente ainda vê os de antes." : `Mandado em ${k.em}. ${k.visitas ? `Aberto ${plural(k.visitas, "vez", "vezes")}${k.visto ? `, a última em ${k.visto}` : ""}.` : "O cliente ainda não abriu."}` }), titulo, manda,
      el("div", { class: "aq-linha" }, botao({ icone: "bi-key", texto: "Trocar o link", aoClicar: async () => { if (await confirmar({ titulo: "Trocar o link?", texto: "O link antigo para de abrir para quem já recebeu.", confirmar: "Trocar", cancelar: "Deixar" })) soLink("trocar"); } }), botao({ icone: "bi-eye-slash", texto: "Desligar", aoClicar: () => soLink("desligar") })));
  }
  const doPapel = () => secao("Em papel", el("p", { class: "aq-mini", text: `Folhas A3 para imprimir ou mandar no WhatsApp: a capa, uma folha por modelo com a planta e as medidas${opcoesDe(E).length > 1 ? " e a comparação" : ""}.` }), botao({ icone: "bi-file-earmark-pdf", texto: fazendo ? "Preparando…" : "Baixar o PDF", classe: "aq-botao--grande", desligado: fazendo, aoClicar: () => comFotos(async () => { await baixarDeck(E, { titulo: titulo ? titulo.campo.value.trim() || linkDe(E).titulo : linkDe(E).titulo, diz }); }) }));
  function mostrar() {
    const l = opcoesDe(E);
    if (!l.length) { corpo.replaceChildren(el("div", { class: "aq-op-nada" }, icone("bi-columns-gap"), el("h4", { text: "Nenhum modelo salvo" }), el("p", { text: "Gere as ideias, salve os modelos que quiser e mostre para o cliente lado a lado. Ele escolhe pelo link ou no papel." }), el("div", { class: "aq-linha" }, botao({ icone: "bi-stars", texto: "Gerar 3 ideias", classe: "aq-botao--magico", aoClicar: () => { fechar(); E.abrirPainel("gerar"); if (E.gerar) E.gerar(); } }), E.doc.objetos.length ? botao({ icone: "bi-bookmark-plus", texto: "Salvar o projeto de agora", aoClicar: (e) => guardarOAberto(E, e.currentTarget) }) : null))); return; }
    if (!corpo.contains(cartoes)) corpo.replaceChildren(cartoes, el("div", { class: "aq-linha aq-op-mais" }, estado), lado); const rodape = corpo.querySelector(".aq-op-mais");
    cartoes.replaceChildren(...l.map((o, i) => cartaoDaOpcao(E, o, i, fechar))); rodape.replaceChildren(estado, ...(cheia() || !E.doc.objetos.length || E.dados.opcao ? [] : [botao({ icone: "bi-bookmark-plus", texto: "Salvar o projeto de agora como modelo", aoClicar: (e) => guardarOAberto(E, e.currentTarget) })]));
    lado.replaceChildren(doLink(), doPapel());
  }
  acompanhar(corpo, mostrar);
  // na opção aberta, o que mudou vai antes para o servidor; e a lista vem de novo: o cliente pode ter marcado uma
  (async () => { if (E.dados.opcao) await E.guardar(); await pedir(E, "opcoes"); if (corpo.isConnected && corpo.contains(cartoes)) await completarFotos(E, diz); })().catch((e) => { console.warn("as opções não atualizaram", e); diz("As fotos de um modelo não saíram. Tente de novo daqui a pouco."); });
  return corpo;
}

/* ====================================================================== o papel */
/** O PDF em A3 dos modelos (`ids`: só estes). */
export async function baixarDeck(E, { titulo = "", ids = null, diz = () => {} } = {}) {
  const jpeg = async (b) => { const i = await createImageBitmap(b), r = { bytes: new Uint8Array(await b.arrayBuffer()), w: i.width, h: i.height }; i.close(); return r; }, leve = E.palco.folego && E.palco.folego.leve, opcoes = [], quais = opcoesDe(E).filter((o) => !ids || ids.includes(o.id));
  for (const [i, o] of quais.entries()) {
    diz(`Montando a folha ${i + 1} de ${quais.length}…`); const { documento: doc } = await abrirPlanta(E, o.id), fotos = {};
    for (const v of VISTAS) fotos[v] = o.fotos[v] ? await jpeg(await (await fetch(o.fotos[v])).blob()) : null;
    if (!leve) try { fotos.chega = await jpeg(await E.retrato(doc, 2700, 1800, olhar(doc, "chega"))); } catch (e) { console.warn("a foto grande não saiu; vai a guardada", e); } // a do papel tem mais pontos que a da tela
    opcoes.push({ n: i + 1, nome: o.nome, resumo: o.resumo, doc, fotos });
  }
  diz("Fechando o PDF…"); const nome = E.dados.opcao ? "" : E.dados.nome, folhas = folhasDoDeck({ titulo, projeto: nome, opcoes, catalogo: E.catalogo, logo: await carregarLogo(E.raiz.dataset.logoGrande || E.raiz.dataset.logo) });
  baixar(new Blob([await pdfDe(folhas, { titulo: folhas[0].titulo, autor: "Lazer & Sport", assunto: "Opções para o cliente" })], { type: "application/pdf" }), `opcoes-${nomeDeArquivo(nome || "projeto")}.pdf`); avisar("sucesso", "PDF pronto", plural(folhas.length, "folha A3", "folhas A3") + ".");
}

/* ====================================================================== o editor aberto numa opção */
export function iniciarOpcoes(E) {
  // a câmera das fotos é uma só: a foto de uma ideia, a de uma opção e a capa esperam a vez
  const tira = E.retrato; let vez = Promise.resolve(); E.retrato = (...a) => { const eu = vez.then(() => tira(...a)); vez = eu.catch(() => null); return eu; };
  const { dados } = E, id = dados.opcao, usarEsta = Number(new URLSearchParams(location.search).get("usar"));
  if (usarEsta && !id) { history.replaceState(null, "", location.pathname); const o = opcoesDe(E).find((x) => x.id === usarEsta); if (o) setTimeout(() => usar(E, o), 0); }
  if (new URLSearchParams(location.search).has("salvos")) { history.replaceState(null, "", location.pathname); setTimeout(() => abrirOpcoes(E), 0); }
  if (!id) return;
  const i = opcoesDe(E).findIndex((o) => o.id === id), esta = () => opcoesDe(E).find((o) => o.id === id), pede = E.pedir, projeto = dados.nome, topo = E.raiz.querySelector(".aq-topo"); E.pedir = (acao, d, op = {}) => pede(acao, d, { url: `${projetoUrl(E)}?opcao=${id}`, ...op }); E.raiz.classList.add("aq-na-opcao");
  const nome = () => { const o = esta(); if (!o) return; dados.nome = o.nome; topo.querySelector(".aq-projeto").replaceChildren(el("strong", { text: o.nome }), el("small", { text: `Modelo ${i + 1} do projeto ${projeto}` })); };
  acompanhar(topo, nome);
  topo.addEventListener("click", (e) => { const p = e.target.closest(".aq-projeto, .aq-sair, .aq-topo-fim > .aq-botao--ok"); if (!p) return; e.preventDefault(); e.stopImmediatePropagation(); if (p.matches(".aq-projeto")) renomear(E, esta()); else if (p.matches(".aq-sair")) irPara(E, projetoUrl(E), null); else usar(E, esta(), p); }, true);
  const sair = topo.querySelector(".aq-sair"), ok = topo.querySelector(".aq-topo-fim > .aq-botao--ok"); sair.title = "Voltar ao projeto"; sair.setAttribute("aria-label", "Voltar ao projeto"); ok.title = "A planta deste modelo vira o projeto"; ok.setAttribute("aria-label", "Usar como projeto"); ok.querySelector("span").textContent = "Usar como projeto";
  avisar("info", `Você está no modelo ${i + 1}`, "O que mudar aqui fica só nele. O projeto não muda.");
}
