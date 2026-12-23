/* ======================================================================
   O PROJETO NA PRODUÇÃO: a revisão aprovada em 3D. O espaço inteiro, cada
   brinquedo sozinho, os processos um a um (com a montagem animada), as
   pranchas na tela e o que já foi feito.
   ====================================================================== */
import { criarEntrada } from "./entrada.js";
import * as M from "./motor.js";
import { carregarBibliotecas, criarPalco } from "./palco.js";
import { criarCena, eIlustrativo } from "./cena.js";
import { temaEscuro } from "./casa.js";
import { criarMedidas, medidaDe, botaoDasMedidas } from "./medidas.js";
import { estruturasDo } from "./estruturas.js";
import { nomeDoTubo, porMarca } from "./execucao.js";
import { criarMontagem } from "./montagem.js";
import { el, icone, botao, fichas, secao, janela, avisar, confirmar, criarPedido } from "./ui.js";

const br = (v, n = 1) => Number(v).toFixed(n).replace(".", ",");

export async function iniciar(raiz) {
  const dados = JSON.parse(document.getElementById("aqDados").textContent), acha = (s) => raiz.querySelector(s), espera = acha(".aq-abrindo"), pedir = criarPedido(location.pathname, acha("[name=csrfmiddlewaretoken]").value);
  let libs; try { libs = await carregarBibliotecas(raiz.dataset); } catch (erro) { espera.replaceChildren(el("strong", { text: "O 3D não abriu." }), el("p", { text: "Confira a internet e recarregue a página." })); throw erro; }
  const { T } = libs, estilo = getComputedStyle(raiz), corDe = (v, p) => estilo.getPropertyValue(v).trim() || p, doc = dados.documento, catalogo = dados.catalogo, ilustrativo = (o) => eIlustrativo(o, catalogo);
  const palco = criarPalco(acha("canvas"), libs, { camadaNomes: acha(".aq-nomes"), fundo: corDe("--aq-fundo-3d", "#1b1428"), luzDoChao: "#" + new T.Color(corDe("--aq-luz-3d", "#4a3a6b")).lerp(new T.Color(corDe("--aq-fundo-3d", "#1b1428")), 0.42).getHexString() });
  const cena = criarCena(T, { ...libs, receitas: new Map(Object.entries(dados.criados || {})), imagens: (id) => (dados.imagens_da_sala || {})[id], aoMudar: () => palco.pedir(true), aquecer: (g) => palco.aquecer(g) }), medidas = criarMedidas(T, palco, { cor: corDe("--acento-claro", "#ffbe7a"), corSala: corDe("--text-2", "#cfd6e4") });
  const estruturas = estruturasDo(doc, catalogo), feitos = new Map((dados.feitos || []).map((f) => [f.estrutura + "|" + f.processo, f])), painel = acha(".aq-painel"), lado = acha(".aq-inspetor"), barra = acha(".aq-barra"); let onde = null, montagem = null, espaco = null, daPessoa = false;
  const celular = matchMedia("(max-width: 900px)"), feitosDe = (e) => e.modelo.etapas.filter((p) => feitos.has(e.codigo + "|" + p.codigo)).length;

  /* ------------------------------------------------ o topo */
  const estado = el("span", { class: "aq-estado" }), bPronto = botao({ icone: "bi-check2-circle", texto: "Projeto pronto", classe: "aq-botao--ok", aoClicar: concluir });
  acha(".aq-topo-meio").append(el("div", { class: "aq-projeto" }, el("strong", { text: `${dados.nome} · ${dados.revisao.codigo}` }), el("small", { text: [dados.cliente, dados.local].filter(Boolean).join(" · ") || "Projeto de execução" })), estado);
  acha(".aq-topo-fim").append(botao({ icone: "bi-file-earmark-ruled", texto: "Pranchas", titulo: "Ver as pranchas na tela", aoClicar: () => abrirPranchas(onde ? onde.codigo : "geral") }), ...(dados.revisao.pdf ? [el("a", { class: "aq-botao", href: dados.revisao.pdf, target: "_blank", rel: "noopener", title: "O projeto de execução para imprimir" }, icone("bi-printer"), el("span", { text: "PDF" }))] : []), bPronto);
  function noTopo() { const t = estruturas.reduce((s, e) => s + e.modelo.etapas.length, 0), f = estruturas.reduce((s, e) => s + feitosDe(e), 0); estado.replaceChildren(icone("bi-list-check"), el("span", { text: t ? `${f} de ${t} processos` : "" })); const pronto = dados.situacao === "pronto"; bPronto.querySelector("span").textContent = pronto ? "Reabrir a produção" : "Projeto pronto"; bPronto.classList.toggle("aq-botao--ok", !pronto); bPronto.classList.toggle("fab-tudo", !pronto && t > 0 && f === t); }
  async function concluir() {
    const pronto = dados.situacao === "pronto", falta = estruturas.reduce((s, e) => s + e.modelo.etapas.length - feitosDe(e), 0); if (!pronto && falta && !(await confirmar({ titulo: "Concluir o projeto?", texto: `Ainda há ${falta} ${falta > 1 ? "processos" : "processo"} sem marcar.`, confirmar: "Concluir mesmo assim", cancelar: "Voltar" }))) return;
    try { const r = await pedir("concluir", { pronto: pronto ? "" : "1" }); dados.situacao = r.situacao; noTopo(); avisar("sucesso", r.msg); } catch (e) { avisar("erro", "Não deu certo", e.message); }
  }

  /* ------------------------------------------------ o painel: o espaço, os brinquedos e os processos */
  function noPainel() {
    const etapas = onde ? onde.modelo.etapas : [], bloco = (fase, titulo) => { const l = etapas.map((p, i) => [p, i]).filter(([p]) => p.fase === fase); return l.length ? secao(titulo, el("ol", { class: "fab-processos" }, l.map(([p, i]) => { const f = feitos.get(onde.codigo + "|" + p.codigo); return el("li", {}, el("button", { type: "button", class: "fab-processo", "aria-current": String(!!montagem && montagem.atual === i), dados: { i, feito: f ? "1" : "" }, on: { click: () => abrirEtapa(i) } }, el("b", { text: p.codigo }), el("span", { text: p.titulo }), icone(f ? "bi-check-circle-fill" : "bi-circle"))); }))) : null; };
    painel.replaceChildren(el("header", {}, icone(onde ? "bi-tools" : "bi-bounding-box-circles"), el("h3", { text: onde ? onde.nome : "O projeto" }), onde ? botao({ icone: "bi-arrow-left", titulo: "Voltar ao espaço inteiro", classe: "aq-botao--icone", aoClicar: verEspaco }) : null), el("div", { class: "aq-painel-corpo" }, ...(onde
      ? [bloco("fabrica", "Na fábrica"), bloco("montagem", "Montagem no local")]
      : [secao("Brinquedos sob medida", estruturas.length ? el("div", { class: "fab-brinquedos" }, estruturas.map((e) => { const t = e.modelo.etapas.length, f = feitosDe(e), c = e.modelo.caixa; return el("button", { type: "button", class: "fab-brinquedo", on: { click: () => abrirEstrutura(e) } }, el("b", { text: e.codigo }), el("span", {}, el("strong", { text: e.nome }), el("small", { text: `${M.metros(c.x1 - c.x0)} × ${M.metros(c.z1 - c.z0)} · alt. ${M.metros(c.h)} m` }), el("span", { class: "fab-fio" }, el("i", { estilo: { width: `${(f / t) * 100}%` } })), el("small", { text: f === t ? "tudo feito" : `${f} de ${t} processos` })), icone("bi-chevron-right")); })) : el("p", { class: "aq-mini", text: "Este projeto não tem brinquedo sob medida." })), oResto()])
    .filter(Boolean)));
    const agora = painel.querySelector('[aria-current="true"]'); if (agora) agora.scrollIntoView({ block: "nearest" });
  }
  function oResto() { const dentro = new Set(estruturas.flatMap((e) => e.ids)), conta = new Map(); for (const o of doc.objetos.filter((x) => !dentro.has(x.id))) { const n = M.nomeDe(o, catalogo), k = n + medidaDe(o); if (!conta.has(k)) conta.set(k, { n, o, qtd: 0 }); conta.get(k).qtd++; } return conta.size ? secao("Máquinas, apoio e outros itens", el("ul", { class: "aq-lista aq-lista--qtd" }, [...conta.values()].map((x) => el("li", {}, el("b", { text: x.qtd + "×" }), el("span", {}, x.n, el("small", { text: medidaDe(x.o) + (ilustrativo(x.o) ? " · desenho 3D ilustrativo" : "") })))))) : null; }

  /* ------------------------------------------------ o processo aberto */
  function noLado() {
    const i = montagem ? montagem.atual : -1; const eraVazio = lado.hidden; lado.hidden = i < 0; if (eraVazio !== lado.hidden) { arrumar(); if (montagem && !daPessoa) montagem.enquadrar(420); } if (i < 0) return; const p = onde.modelo.etapas[i], m = onde.modelo, f = feitos.get(onde.codigo + "|" + p.codigo), ids = new Set(p.barras.concat(p.pecas)), lista = porMarca(m.barras.filter((b) => ids.has(b.id)).concat(m.pecas.filter((q) => ids.has(q.id))));
    lado.replaceChildren(el("header", {}, el("span", { class: "aq-figura", text: p.codigo }), el("div", {}, el("h3", { text: p.titulo }), el("p", { text: p.fase === "fabrica" ? "Na fábrica" : "Montagem no local" })), botao({ icone: "bi-x-lg", titulo: "Ver o brinquedo inteiro", classe: "aq-botao--icone", aoClicar: () => { montagem.inteira(); tudoDaEtapa(); } })), el("div", { class: "aq-inspetor-corpo" }, ...[
      p.texto ? el("p", { text: p.texto }) : null,
      el("button", { type: "button", class: "aq-botao aq-botao--grande" + (f ? "" : " aq-botao--ok"), on: { click: (e) => marcar(p, !f, e.currentTarget) } }, icone(f ? "bi-arrow-counterclockwise" : "bi-check2-circle"), el("span", { text: f ? "Reabrir este processo" : "Marcar como feito" })), f ? el("p", { class: "fab-feito" }, icone("bi-check-circle-fill"), el("span", { text: `Feito${f.por ? ` por ${f.por}` : ""} em ${f.em}` })) : null,
      p.desenho === "corte" ? planoDeCorte(m) : null,
      secao("Fazer", el("ol", { class: "fab-passos" }, p.fazer.map((t) => el("li", { text: t })))), p.conferir.length ? secao("Conferir", el("ul", { class: "fab-conferir" }, p.conferir.map((t) => el("li", {}, icone("bi-check2-square"), el("span", { text: t }))))) : null,
      p.ferramentas.length ? secao("Ferramentas", el("p", { class: "aq-mini", text: p.ferramentas.join(" · ") })) : null,
      lista.length ? secao("O que separar", el("table", { class: "fab-tabela" }, el("tbody", {}, lista.map((q) => el("tr", {}, el("th", { scope: "row", text: q.marca }), el("td", {}, q.nome, el("small", { text: q.medida + " cm" })), el("td", { text: q.qtd + "×" })))))) : null].filter(Boolean)));
  }
  /** As barras de 6 m com o que sai de cada uma, em escala. */
  function planoDeCorte(m) { const L = m.criterios.barra; return secao("Plano de corte", el("p", { class: "aq-mini", text: `${m.corte.barras} barras de ${br(L, 0)} m · ${Math.round(m.corte.aproveitamento * 100)}% aproveitado` }), el("p", {}, el("b", { text: `Tubo ${nomeDoTubo(m.criterios)}` }), m.tuboTrocado ? ` nesta estrutura, no lugar do padrão (${m.tuboTrocado.padrao}): conexões e espuma na mesma medida.` : ""), el("div", { class: "fab-corte" }, m.corte.jeitos.map((j) => el("div", {}, el("b", { text: j.qtd + "×" }), el("span", { class: "fab-barra" }, j.pecas.map((q) => el("i", { title: `${q.marca}: ${br(q.corte * 100)} cm`, estilo: { width: `${(q.corte / L) * 100}%` }, text: q.marca }))), el("small", { text: `sobra ${br(j.sobra * 100, 0)} cm` }))))); }
  async function marcar(p, feito, b) {
    b.disabled = true; try { const r = await pedir("marcar", { estrutura: onde.codigo, processo: p.codigo, feito: feito ? "1" : "" }), k = onde.codigo + "|" + p.codigo; if (r.feito) feitos.set(k, r.feito); else feitos.delete(k); noTopo(); noPainel(); noLado(); } catch (e) { avisar("erro", "Não deu certo", e.message); b.disabled = false; }
  }

  const bMedidas = botaoDasMedidas(medidas);
  /* ------------------------------------------------ a barra: tocar a montagem */
  function naBarra() {
    if (!onde) { barra.replaceChildren(el("div", { class: "fab-dica" }, icone("bi-hand-index-thumb"), el("span", { text: estruturas.length ? "Toque num brinquedo para ver a montagem dele" : "Gire, aproxime e confira as medidas" })), el("span", { class: "aq-barra-risco" }), botao({ icone: "bi-arrows-fullscreen", titulo: "Ver tudo", classe: "aq-botao--icone", aoClicar: () => palco.mostrarTudo(espaco.sala) }), bMedidas); return; }
    const i = montagem.atual, l = onde.modelo.etapas, p = l[i], vai = (k) => { montagem.parar(); abrirEtapa(k); };
    barra.replaceChildren(botao({ icone: "bi-chevron-left", titulo: "O processo anterior", classe: "aq-botao--icone", desligado: i <= 0, aoClicar: () => vai(i - 1) }), botao({ icone: montagem.tocando ? "bi-pause-fill" : "bi-play-fill", titulo: montagem.tocando ? "Pausar a montagem" : "Assistir à montagem", classe: "aq-botao--icone aq-botao--ok", aoClicar: () => { if (montagem.tocando) { montagem.parar(); naBarra(); } else montagem.tocar(); } }), botao({ icone: "bi-chevron-right", titulo: "O próximo processo", classe: "aq-botao--icone", desligado: i >= l.length - 1, aoClicar: () => vai(i + 1) }),
      el("div", { class: "fab-agora" }, el("strong", { text: p ? `${p.codigo} · ${p.titulo}` : "Brinquedo inteiro" }), el("span", { class: "fab-fio" }, el("i", { estilo: { width: `${((i + 1) / l.length) * 100}%` } }))), el("span", { class: "aq-barra-risco" }), botao({ icone: montagem.explodida ? "bi-arrows-collapse" : "bi-arrows-expand", titulo: montagem.explodida ? "Juntar as camadas" : "Abrir em camadas", classe: "aq-botao--icone", aoClicar: () => { const sim = !montagem.explodida; montagem.inteira(); montagem.explodir(sim); tudoDaEtapa(); } }), botao({ icone: "bi-arrows-fullscreen", titulo: "Ver tudo", classe: "aq-botao--icone", aoClicar: () => { daPessoa = false; montagem.enquadrar(); } }), bMedidas);
  }
  function arrumar() { const cel = celular.matches; painel.classList.toggle("fab-some", cel && !lado.hidden); palco.margens(cel ? { esq: 0, dir: 0, topo: 104, baixo: raiz.clientHeight * 0.5 } : { esq: 340, dir: lado.hidden ? 10 : 316, topo: 70, baixo: 70 }); }
  celular.addEventListener("change", arrumar);

  /* ------------------------------------------------ o que aparece no 3D */
  const entrada = criarEntrada({ raiz, palco, cena });
  /** A sala na hora e as coisas uma a uma, por cima dela. */
  function desenharEspaco() { const g = new T.Group(), s = cena.desenharSala(doc); g.add(s); entrada.entrar({ objetos: doc.objetos, doc, catalogo, por: (o, q) => { q.userData.id = o.id; g.add(q); } }).then(() => { raiz.dataset.pronto = "1"; }); return { g, sala: s.userData.sala }; }
  function verEspaco() { if (montagem) { montagem.soltar(); montagem = null; } onde = null; if (!espaco) espaco = desenharEspaco(); palco.mundo.add(espaco.g); palco.iluminar(espaco.sala, { escuro: temaEscuro(doc.tema) }); medidas.ligar({ sala: true, nomes: true }); medidas.sala(doc); medidas.nomes(doc, catalogo, { ilustrativo }); lado.hidden = true; noPainel(); naBarra(); arrumar(); palco.mostrarTudo(espaco.sala, 0); palco.pedir(true); }
  // uma queda em que o navegador apagou as pinturas: o que está aberto é pintado outra vez (pinturas.js)
  palco.ouvir.voltou = ({ apagadas }) => { if (!apagadas) return; entrada.parar(); if (espaco) { palco.mundo.remove(espaco.g); espaco = null; } cena.renascer(); if (onde) abrirEstrutura(onde, montagem && montagem.atual >= 0 ? montagem.atual : null); else verEspaco(); };
  const tudoDaEtapa = () => { noPainel(); noLado(); naBarra(); };
  function abrirEstrutura(e, i = null) {
    if (espaco) palco.mundo.remove(espaco.g); if (montagem) montagem.soltar(); onde = e; daPessoa = false; medidas.ligar({ sala: false }); montagem = criarMontagem({ palco, cena, medidas, estrutura: e }); montagem.aoTrocar(tudoDaEtapa); palco.iluminar(montagem.sala); if (i === null) { montagem.inteira(); tudoDaEtapa(); } else montagem.etapa(i); montagem.enquadrar(0);
  }
  function abrirEtapa(i) { montagem.parar(); montagem.etapa(i); }
  acha("canvas").addEventListener("pointermove", (e) => { if (e.buttons) daPessoa = true; }); acha("canvas").addEventListener("wheel", () => { daPessoa = true; }, { passive: true });
  palco.ouvir.clique = (e) => { const a = palco.acertar(e), alvo = a && a.id; if (onde || !alvo) return; const x = estruturas.find((q) => q.ids.includes(alvo)); if (x) abrirEstrutura(x); };

  /* ------------------------------------------------ as pranchas na tela */
  async function abrirPranchas(so) {
    const j = janela(raiz, { titulo: "Pranchas do projeto", sub: "As mesmas folhas do PDF, para ver na tela.", classe: "aq-janela--larga fab-pranchas" }), folha = el("div", { class: "fab-folha" }, el("span", { class: "aq-gira" })), miudas = el("div", { class: "fab-miudas" }), abas = el("div"); j.corpo.append(abas, folha, miudas); let urls = [], figuras = null, vez = 0; const limpa = () => { urls.forEach((u) => URL.revokeObjectURL(u)); urls = []; };
    const [{ pranchas }, { svgDe }, { telasDaAdesivagem }] = await Promise.all([import("./pranchas.js"), import("./papel.js"), import("./folhas-casa.js")]), projeto = { nome: dados.nome, cliente: dados.cliente, local: dados.local, revisao: dados.revisao.codigo, data: dados.revisao.data || "", aprovado: true };
    function mostrar(grupo) {
      abas.replaceChildren(fichas({ classe: "aq-abas", rotulo: "Conjunto", valor: grupo, opcoes: [{ v: "geral", nome: "Geral" }, ...estruturas.map((e) => ({ v: e.codigo, nome: `${e.codigo} · ${e.nome}` }))], aoMudar: mostrar })); limpa(); folha.replaceChildren(el("span", { class: "aq-gira" })); miudas.textContent = "";
      const minha = ++vez; setTimeout(async () => { if (grupo === "geral" && !figuras) figuras = await telasDaAdesivagem(doc, catalogo, (id) => (dados.imagens_da_sala || {})[id]).catch(() => ({})); if (minha !== vez) return; const l = pranchas({ projeto, doc, catalogo, estruturas, fotos: figuras || {} }, grupo).map((f) => { const u = URL.createObjectURL(new Blob([svgDe(f)], { type: "image/svg+xml" })); urls.push(u); return { u, t: f.meta.titulo }; }), abrir = (k) => { folha.replaceChildren(el("a", { href: l[k].u, target: "_blank", rel: "noopener", title: "Abrir grande em outra aba" }, el("img", { src: l[k].u, alt: l[k].t }))); [...miudas.children].forEach((b, q) => b.setAttribute("aria-current", String(q === k))); }; miudas.append(...l.map((x, k) => el("button", { type: "button", title: x.t, on: { click: () => abrir(k) } }, el("img", { src: x.u, alt: "", loading: "lazy" }), el("small", { text: x.t })))); abrir(0); }, 30);
    } mostrar(so);
  }

  /* ------------------------------------------------ começar */
  noTopo(); const pede = new URLSearchParams(location.search).get("brinquedo"), um = estruturas.find((e) => e.codigo === pede); if (um) abrirEstrutura(um); else verEspaco(); await palco.comecar();
  document.addEventListener("keydown", (e) => { if (!onde || /input|textarea/i.test(e.target.tagName) || raiz.querySelector(".aq-janela")) return; const i = montagem.atual; if (e.key === "ArrowRight" && i < onde.modelo.etapas.length - 1) abrirEtapa(i + 1); else if (e.key === "ArrowLeft" && i > 0) abrirEtapa(i - 1); else if (e.key === " ") { e.preventDefault(); if (montagem.tocando) { montagem.parar(); naBarra(); } else montagem.tocar(); } else if (e.key === "Escape") verEspaco(); });
  window.fabrica3d = { palco, estruturas, abrirEstrutura, get montagem() { return montagem; } }; if (!espaco) raiz.dataset.pronto = "1"; espera.classList.add("aq-abrindo--foi"); setTimeout(() => espera.remove(), 700);
}
