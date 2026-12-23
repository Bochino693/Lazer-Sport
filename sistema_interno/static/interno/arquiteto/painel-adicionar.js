/* ======================================================================
   PÔR NO PROJETO: o que cabe nos espaços livres (já no lugar certo),
   brinquedos sob medida, os elementos (cada bloco sozinho, na medida dele),
   a coleção da equipe, as máquinas do site, os esportes, o faz de conta, o
   apoio, as peças soltas e os objetos criados. Um toque acha o melhor lugar
   livre; segurando, a pessoa arrasta até onde quer.
   ====================================================================== */
import * as M from "./motor.js";
import { ESPORTES } from "./casa.js";
import { BLOCOS, eDeBlocos, modelosDa, usarModelo } from "./blocos.js";
import { ELEMENTOS, medidaDoElemento, nomeDoBloco, vidaDo } from "./elementos.js";
import { NOMES_DOS_FEITIOS } from "./mundo.js";
import { vaos } from "./espaco.js";
import { aprender } from "./pensar.js";
import { miniatura } from "./montador.js";
import { temMaquina3d } from "./maquinas3d.js";
import { el, icone, fichas, vazio, avisar, botao, campoTexto, campoMedida } from "./ui.js";

const PECAS = {
  plataforma: ["Plataforma", { largura: 1.07, profundidade: 1.07, espessura: 0.06 }, "#f28c1e"], barra: ["Barra", { comprimento: 1.07, diametro: 0.1 }, "#17191e"], coluna: ["Coluna", { altura: 2.2, diametro: 0.12 }, "#17191e"], rede: ["Rede", { largura: 1.07, altura: 1 }, "#17191e"], toboga: ["Tobogã", { altura: 1.2, comprimento: 2.4, diametro: 0.75 }, "#ef4444"], escorregador: ["Escorregador", { altura: 1, comprimento: 2, largura: 0.6 }, "#facc15"], cama_elastica: ["Cama elástica", { largura: 1.8, profundidade: 1.8, altura: 0.5 }, "#2563eb"], rolo: ["Rolo de espuma", { comprimento: 0.95, diametro: 0.2 }, "#f97316"], sacos: ["Sacos de empurrar", { largura: 0.8, altura: 0.9, quantidade: 2, profundidade: 0.7 }, "#facc15"], friso: ["Testeira", { largura: 1.8, altura: 0.34 }, "#1d8fe0"], painel_arte: ["Painel com arte", { largura: 1.1, altura: 1, arte: 2 }, "#f28c1e"], fita_led: ["Fita de LED", { comprimento: 2 }, "#ffb35c"], onda: ["Onda", { largura: 1.2, profundidade: 1.2, altura: 0.4 }, "#8f8bd6"],
};
export function painelAdicionar(E, caixa) {
  let aba = "cabe", busca = ""; const lista = el("div", { class: "aq-cartoes" }), abas = fichas({ classe: "aq-abas", rotulo: "O que pôr", valor: aba, opcoes: [{ v: "cabe", nome: "O que cabe" }, { v: "brinquedos", nome: "Brinquedos" }, { v: "elementos", nome: "Elementos" }, { v: "colecao", nome: "Coleção" }, { v: "maquinas", nome: "Máquinas" }, { v: "esportes", nome: "Esportes" }, { v: "faz", nome: "Faz de conta" }, { v: "apoio", nome: "Apoio" }, { v: "pecas", nome: "Peças" }, { v: "criados", nome: "Criados" }], aoMudar: (v) => { aba = v; E.semFilaDeFotos(); busca = ""; campo.campo.value = ""; mostrar(); } });
  const campo = campoTexto({ dica: "Buscar pelo nome" }); campo.campo.addEventListener("input", () => { busca = campo.campo.value; mostrar(); }); campo.campo.setAttribute("aria-label", "Buscar"); caixa.append(abas, campo, lista);
  const irPara = (v) => { aba = v; busca = ""; campo.campo.value = ""; [...abas.children].forEach((b, i) => b.setAttribute("aria-pressed", String(ABAS[i] === v))); abas.scrollLeft = 0; }, ABAS = ["cabe", "brinquedos", "elementos", "colecao", "maquinas", "esportes", "faz", "apoio", "pecas", "criados"];
  /** Segurar e arrastar até a sala põe no ponto exato; o toque simples deixa o sistema achar o lugar. */
  let arrastou = 0; const pega = (fazer) => (e) => { if (fazer) E.arrastarNovo(e, fazer, (saiu) => { if (saiu) arrastou = performance.now(); }); }, toca = (f) => () => { if (performance.now() - arrastou > 250) f(); };
  const cartao = ({ nome, sub, foto, ic, selo, aoClicar, fazer }) => el("button", { type: "button", class: "aq-cartao", on: { click: toca(aoClicar), pointerdown: pega(fazer), dragstart: (e) => e.preventDefault() }, title: "Pôr no projeto: " + nome }, foto ? el("img", { src: foto, alt: "", loading: "lazy" }) : el("span", { class: "aq-figura" }, icone(ic || "bi-box-seam")), el("span", {}, el("strong", { text: nome }), el("small", { text: sub })), selo ? el("em", { text: selo }) : null, icone("bi-plus-lg"));
  const limpo = (s) => String(s).normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase(), acha = (n) => !busca || limpo(n).includes(limpo(busca));
  const med = (w, d, h) => `${M.metros(w)} × ${M.metros(d)}${h ? ` · alt. ${M.metros(h)}` : ""} m`;
  /** O cartão com a imagem 3D: ela só é feita quando o cartão aparece na tela. */
  const olho = new IntersectionObserver((l) => { for (const x of l) if (x.isIntersecting) { olho.unobserve(x.target); const f = x.target.__foto; if (f) f(); } }, { root: null, rootMargin: "120px" });
  const pinta = (q, chave, objetos) => () => Promise.resolve(objetos()).then((l) => l && E.fotoDe(chave, () => l)).then((u) => { if (u && q.isConnected) { q.replaceChildren(el("img", { src: u, alt: "", draggable: "false" })); q.classList.add("aq-el-foto--pronta"); } }).catch(() => null);
  function figura({ chave, objetos, nome, sub, ic, cor, espera, aoClicar, fazer, acoes }) {
    const q = el("span", { class: "aq-el-foto", estilo: { "--cor": cor || "" } }, espera || icone(ic || "bi-bricks")), b = el("button", { type: "button", title: `Pôr no projeto: ${nome}`, on: { click: toca(aoClicar), pointerdown: pega(fazer), dragstart: (e) => e.preventDefault() } }, q, el("strong", { text: nome }), el("small", {}, ...String(sub).split(" · ").map((t) => el("span", { text: t })))), c = el("div", { class: "aq-el" }, b, acoes || null);
    c.__foto = pinta(q, chave, objetos); olho.observe(c); return c;
  }
  /** A peça numa linha: a foto e, ao lado, o nome próprio, a medida, o que ela faz e como a criança usa. */
  function linha({ chave, objetos, nome, sub, faz, como, ic, cor, aoClicar, fazer }) {
    const q = el("span", { class: "aq-el-foto", estilo: { "--cor": cor || "" } }, icone(ic || "bi-bricks")); q.__foto = pinta(q, chave, objetos); olho.observe(q);
    return el("button", { type: "button", class: "aq-cabe-item", title: `Pôr no projeto: ${nome}`, on: { click: toca(aoClicar), pointerdown: pega(fazer), dragstart: (e) => e.preventDefault() } }, q, el("span", {}, el("strong", { text: nome }), el("small", { class: "aq-cabe-medida", text: sub }), faz ? el("small", { text: faz }) : null), icone("bi-plus-lg"), como ? el("small", { class: "aq-cabe-como" }, icone("bi-emoji-smile"), el("span", { text: como })) : null);
  }
  const medidas = new Map(), medidaDe = (t) => { const k = t + E.sala().pe; if (!medidas.has(k)) medidas.set(k, medidaDoElemento(E.elemento(t), E.doc.espaco, E.doc.tema)); return med(...medidas.get(k)); };
  const GRUPOS = [["Mundo de bolinhas", (t) => ELEMENTOS.mundo.includes(t)], ["Brinquedão: no chão", (t) => ELEMENTOS.blocos.includes(t) && BLOCOS[t].camada === 0], ["Brinquedão: do chão ao topo", (t) => ELEMENTOS.blocos.includes(t) && BLOCOS[t].camada === 2], ["Brinquedão: no andar de cima", (t) => ELEMENTOS.blocos.includes(t) && BLOCOS[t].camada === 1], ["Parque de trampolins", (t) => ELEMENTOS.parque.includes(t)]];
  function elementos() {
    const c = [el("p", { class: "aq-mini", text: "Cada um entra na medida dele. Toque para o sistema achar o lugar" + (matchMedia("(pointer: coarse)").matches ? "." : ", ou segure e arraste até a sala.") })];
    for (const [titulo, serve] of GRUPOS) { const l = Object.values(ELEMENTOS).flat().filter((t) => serve(t) && acha([BLOCOS[t].nome, nomeDoBloco({ t }), ...(BLOCOS[t].feitios || []).map((f) => NOMES_DOS_FEITIOS[f])].join(" "))); if (!l.length) continue; const comFicha = l.some((t) => vidaDo({ t }) || BLOCOS[t].fam === "mundo");
      const de = (t) => { const v = vidaDo({ t }), n = (BLOCOS[t].feitios || []).length; return { chave: "el-" + t, objetos: () => [E.elemento(t)], nome: nomeDoBloco({ t }), sub: medidaDe(t) + (n > 1 ? ` · ${n} formatos` : ""), faz: v ? v.faz : BLOCOS[t].sub && BLOCOS[t].sub.replace(/^./, (x) => x.toUpperCase()) + ".", como: v && v.como, ic: BLOCOS[t].icone, cor: BLOCOS[t].cor, aoClicar: () => E.porElemento(t), fazer: () => { const [w, d, h] = medidas.get(t + E.sala().pe); return [{ ...E.elemento(t), w, d, h }]; } }; };
      c.push(el("h4", { class: "aq-subtitulo", text: titulo }), comFicha ? el("div", { class: "aq-cabe-lista" }, l.map((t) => linha(de(t)))) : el("div", { class: "aq-els" }, l.map((t) => figura(de(t))))); }
    return c.length > 1 ? c : [];
  }
  function colecao() {
    const l = [...E.colecao.values()].filter((g) => acha(g.nome)).sort((a, b) => b.id - a.id); if (!E.colecao.size) return [vazio("bi-bookmark-heart", "Sua coleção está vazia. Escolha qualquer coisa do projeto e toque em Guardar na coleção.")]; if (!l.length) return [];
    const grade = (q) => el("div", { class: "aq-els" }, q.map((g) => figura({ chave: "col-" + g.id, objetos: async () => ((await E.daColecao([g.id]))[0] || {}).objetos, nome: g.nome, sub: med(g.w, g.d, g.h) + (g.quantos > 1 ? ` · ${g.quantos} coisas` : ""), ic: "bi-bookmark-heart", aoClicar: () => E.porDaColecao(g.id).catch((e) => avisar("erro", "Não deu para pôr", e.message)),
      acoes: el("span", { class: "aq-el-acoes" }, botao({ icone: "bi-pencil", titulo: "Mudar o nome de " + g.nome, classe: "aq-botao--icone", aoClicar: () => E.renomearDaColecao(g.id) }), botao({ icone: "bi-trash3", titulo: "Tirar da coleção: " + g.nome, classe: "aq-botao--icone aq-botao--perigo", aoClicar: () => E.tirarDaColecao(g.id) })) })));
    // os da equipe primeiro; os que ficaram de projetos salvos (até dos apagados) vêm depois, e entram nas cores deste projeto
    return [["Guardados pela equipe", "Serve em todos os projetos.", l.filter((g) => !g.projeto)], ["Dos projetos salvos", "Brinquedos que a IA montou em outros projetos. Entram nas cores deste.", l.filter((g) => g.projeto)]]
      .flatMap(([titulo, sobre, q]) => (q.length ? [el("h4", { class: "aq-subtitulo", text: titulo }), el("p", { class: "aq-mini", text: sobre }), grade(q)] : []));
  }
  /** Um brinquedão pronto (modelo) entra na medida dele; o "do zero" abre direto no montador. */
  const modelo = (k, area, semente) => { const o = usarModelo(M.novaArea(area, 4, 2, { semente }), k), pe = E.doc.espaco.pe_direito || 4; if (o.alto > pe) o.alto = Math.max(2.4, pe - 0.05); return o; };
  function porModelo(k, area = "blocos") { E.por({ ...modelo(k, area, 1 + Math.floor(Math.random() * 9999)), inteiro: true }); }
  function porArea(k, extra = {}) { if (eDeBlocos(k)) { E.por(brinquedoNovo(E, k)); return; } const a = E.catalogo.areas[k], s = E.sala(), W = Math.max(s.x1 - s.x0, s.z1 - s.z0), D = Math.min(s.x1 - s.x0, s.z1 - s.z0); E.por(M.novaArea(k, Math.max(Math.max(...a.min), Math.min(Math.max(...a.ideal), W - 0.6)), Math.max(Math.min(...a.min), Math.min(Math.min(...a.ideal), D * 0.6)), { semente: 1 + Math.floor(Math.random() * 9999), ...extra })); }
  function mostrar() {
    const c = []; if (aba === "cabe") { campo.hidden = true; lista.replaceChildren(cabe.caixa); cabe.abrir(); return; } cabe.fechar(); campo.hidden = !["maquinas", "pecas", "elementos", "colecao"].includes(aba); if (aba === "elementos") c.push(...elementos()); if (aba === "colecao") c.push(...colecao());
    if (aba === "brinquedos") for (const [k, a] of Object.entries(E.catalogo.areas)) { if (k !== "campo") c.push(cartao({ nome: a.nome, sub: eDeBlocos(k) ? "você escolhe cada bloco e onde vai" : `a partir de ${med(a.min[0], a.min[1])}`, ic: a.icone, aoClicar: () => porArea(k) })); }
    if (aba === "brinquedos") for (const [titulo, area] of [["Mundos prontos para mudar", "mundo"], ["Brinquedões prontos para mudar", "blocos"], ["Parques prontos para mudar", "parque"]]) c.push(el("h4", { class: "aq-subtitulo", text: titulo }), el("div", { class: "aq-els" }, Object.entries(modelosDa(area)).map(([k, m]) => figura({ chave: `modelo-${area}-${k}`, objetos: () => [modelo(k, area, 7)], nome: m.nome, sub: med(m.w, m.d), espera: miniatura(m), aoClicar: () => porModelo(k, area) }))));
    if (aba === "maquinas") for (const i of M.maquinasSoltas(E.catalogo)) { if (!acha(`${i.nome} ${i.tambem || ""}`)) continue; const [h, w, d] = i.medidas, n = E.doc.objetos.filter((o) => String(o.ref) === String(i.id)).length; c.push(cartao({ nome: i.nome, sub: med(w, d, h) + (M.estimativa(i) ? ` · ${M.estimativa(i)} estimada` : "") + (i.modelo ? "" : " · ilustrativo"), foto: i.capa, selo: n ? `${n} no projeto` : i.modelo ? "3D" : temMaquina3d(i) ? "3D da foto" : "", aoClicar: () => { E.por(M.novoItem(i.id, E.catalogo)); mostrar(); }, fazer: () => [M.novoItem(i.id, E.catalogo)] })); }
    if (aba === "esportes") for (const [k, e] of Object.entries(ESPORTES)) c.push(cartao({ nome: e.nome, sub: e.gol ? "com gols" + (e.cesta ? " e cestas" : "") : e.cesta ? "com cestas" : "com rede", ic: k === "basquete" ? "bi-dribbble" : "bi-flag", aoClicar: () => porArea("campo", { esporte: k }) }));
    if (aba === "faz" || aba === "apoio") for (const [k, a] of Object.entries(M.APOIO)) { const faz = a.grupo === "fazdeconta" || a.grupo === "pequenos"; if (faz === (aba === "faz")) c.push(cartao({ nome: a.nome, sub: med(a.w, a.d, a.h), ic: faz ? "bi-shop" : a.grupo === "decoracao" ? "bi-flower1" : "bi-person-workspace", selo: a.novo ? "ideia nova" : "", aoClicar: () => E.por(M.novoApoio(k), { livre: !!a.alto }), fazer: () => [M.novoApoio(k)] })); }
    if (aba === "pecas") for (const [k, [nome, d, cor]] of Object.entries(PECAS)) if (acha(nome)) c.push(cartao({ nome, sub: "peça solta, na medida que você quiser", ic: "bi-bricks", aoClicar: () => porPeca(k, nome, d, cor) }));
    if (aba === "criados") {
      for (const [k, r] of [...E.receitas].sort((a, b) => b[1].id - a[1].id)) c.push(cartao({ nome: r.nome, sub: med(r.w, r.d, r.h), ic: "bi-magic", selo: "ilustrativo", aoClicar: () => E.por(M.novoCriado(k, r)), fazer: () => [M.novoCriado(k, r)] }));
      if (!c.length) c.push(vazio("bi-magic", "Nenhum objeto criado ainda."));
      c.unshift(novoObjeto());
    }
    lista.replaceChildren(...(c.length ? c : [vazio("bi-search", "Nada com esse nome.")]));
  }
  function porPeca(tipo, nome, d, cor) { const T = E.libs.T, g = E.cena.desenharPeca({ tipo, p: [0, 0, 0], d, cor }), t = new T.Box3().setFromObject(g).getSize(new T.Vector3()); E.cena.soltar(g); const f = (v) => Math.max(0.03, Math.round(v * 1000) / 1000); E.por({ id: M.novoId(), tipo: "peca", rotulo: nome, x: 0, y: 0, z: 0, r: 0, w: f(t.x), d: f(t.z), h: f(t.y), peca: { tipo, d: { ...d }, cor } }); }
  /** Pedir um objeto 3D novo para a inteligência artificial (só quando a pessoa pede). */
  function novoObjeto() {
    const pedido = campoTexto({ rotulo: "Criar um objeto 3D novo", limite: 600, linhas: 3, dica: "Ex.: máquina de garra em forma de foguete, azul e laranja" }), m = { largura: 0, fundo: 0, altura: 0 }, g = el("div", { class: "aq-grade3" }, [["Largura", "largura"], ["Fundo", "fundo"], ["Altura", "altura"]].map(([n, k]) => campoMedida({ rotulo: n, valor: 0, min: 0, max: 15, aoMudar: (v) => { m[k] = v; } })));
    const b = botao({ icone: "bi-magic", texto: "Criar", classe: "aq-botao--ok", desligado: !E.dados.tem_ia, aoClicar: async () => { if (pedido.campo.value.trim().length < 3) { pedido.campo.focus(); return; } b.disabled = true; b.querySelector("span").textContent = "Desenhando… (até 1 minuto)"; try { const r = await E.pedir("criar_objeto", { pedido: pedido.campo.value.trim(), ...m }); E.receitas.set(r.chave, r.receita); E.por(M.novoCriado(r.chave, r.receita)); avisar("sucesso", r.msg, r.explicacao); mostrar(); } catch (e) { avisar("erro", "Não deu para criar", e.message); b.disabled = false; b.querySelector("span").textContent = "Criar"; } } });
    return el("div", { class: "aq-secao" }, pedido, g, el("p", { class: "aq-mini", text: E.dados.tem_ia ? "Deixe 0 para usar a medida comum desse tipo de objeto." : "A inteligência artificial ainda não está ligada neste servidor." }), b);
  }
  const cabe = criarOQueCabe(E, { med, pega, toca, foto: (q, chave, objetos) => { q.__foto = pinta(q, chave, objetos); olho.observe(q); return q; } });
  const chegou = () => { if (E.abaDePor) { irPara(E.abaDePor); E.abaDePor = null; } mostrar(); };
  chegou(); E.ao("painel", (k) => { if (k === "adicionar") chegou(); else { cabe.fechar(); E.semFilaDeFotos(); } }); E.ao("colecao", () => { if (aba === "colecao") mostrar(); });
}

/** Um brinquedo de peças, já montado e numa medida boa para a sala: o parque de trampolins, o brinquedão ou o mundo de bolinhas. */
export function brinquedoNovo(E, k) {
  const s = E.sala(), W = s.x1 - s.x0, D = s.z1 - s.z0, maior = Math.max(W, D), menor = Math.min(W, D), semente = 1 + Math.floor(Math.random() * 9999);
  if (k === "mundo") { const v = (x) => Math.max(5, Math.min(12, Math.floor(x - 1.4))); return M.novoMundo(v(maior), Math.min(9, v(menor)), s.pe, semente); }
  if (k === "parque") { const v = (x) => Math.max(3, Math.min(10, Math.floor((x - 0.2) / 2))) * 2; return M.novoParque(v(W), v(D), s.pe, semente, { rede: true }); }
  return M.novosBlocos(Math.min(9.54, Math.max(4.4, maior - 1)), Math.min(2.19, Math.max(1.2, menor * 0.5)), s.pe, semente);
}

/* ---------------------------------------------------------------- o que cabe */
const TIPOS = [["brinquedos", "Brinquedos"], ["elementos", "Elementos"], ["maquinas", "Máquinas"], ["faz", "Faz de conta e apoio"], ["colecao", "Da sua coleção"]];
/** Cópias com nome próprio: tocar duas vezes na mesma sugestão nunca repete o id. */
const copias = (l, dx = 0, dz = 0) => { const g = new Map(); return l.map((o) => { const n = JSON.parse(JSON.stringify(o)); n.id = M.novoId(); n.x = Math.round((n.x - dx) * 1000) / 1000; n.z = Math.round((n.z - dz) * 1000) / 1000; if (n.grupo) { if (!g.has(n.grupo)) g.set(n.grupo, M.novoId()); n.grupo = g.get(n.grupo); } return n; }); };
/** Os vãos livres da sala, pintados no chão, e o que entra bem em cada um. A conta é de espaco.js, fora da tela. */
function criarOQueCabe(E, { med, pega, toca, foto }) {
  const quais = el("div", { class: "aq-cabe-vaos", role: "group", "aria-label": "Espaços livres" }), recado = el("p", { class: "aq-cabe-recado", role: "status" }), lista = el("div", { class: "aq-cabe-lista" }), caixa = el("div", { class: "aq-cabe" }, quais, recado, lista);
  let livres = [], vez = 0, centro = null, marca = "", relogio = 0, vivo = false, pondo = false;
  const dentro = (v, p) => p[0] > v.x0 && p[0] < v.x1 && p[1] > v.z0 && p[1] < v.z1, tamanho = (v) => `${M.metros(v.w)} × ${M.metros(v.d)} m`, montando = () => E.raiz.classList.contains("aq-montando");
  const dizer = (ic, texto) => recado.replaceChildren(...(texto ? [icone(ic), el("span", { text: texto })] : []));
  function abrir() { vivo = true; atualizar(); } function fechar() { if (!vivo) return; vivo = false; clearTimeout(relogio); E.parar("sugerir"); E.marcarVaos([]); if (caixa.classList.contains("aq-cabe--vendo")) marca = ""; }
  function atualizar() { if (!vivo || montando()) return; livres = vaos(E.doc, E.catalogo); vez = Math.max(0, centro ? livres.findIndex((v) => dentro(v, centro)) : 0); pintar(); buscar(); }
  function escolher(i) { if (!livres[i]) return; vez = i; const v = livres[i]; centro = [(v.x0 + v.x1) / 2, (v.z0 + v.z1) / 2]; pintar(); buscar(); }
  function pintar() {
    E.marcarVaos(livres, vez, escolher); quais.dataset.quantos = livres.length;
    quais.replaceChildren(...livres.map((v, i) => el("button", { type: "button", "aria-pressed": String(i === vez), title: `Ver o que cabe em ${tamanho(v)}, ${v.onde}`, on: { click: () => escolher(i) } }, el("b", { text: String(i + 1) }), el("span", {}, el("strong", { text: tamanho(v) }), el("small", { text: v.onde })))));
  }
  async function buscar() {
    const v = livres[vez], fora = (E.doc.gerador || {}).fora || [], eu = JSON.stringify([E.doc.espaco, E.doc.objetos, v || 0, fora, E.colecao.size]); if (eu === marca) return; marca = eu; const minha = () => marca === eu && vivo;
    if (!v) { E.parar("sugerir"); caixa.classList.remove("aq-cabe--vendo"); pondo = false; dizer(); semNada(null); return; }
    caixa.classList.add("aq-cabe--vendo"); dizer("bi-arrow-repeat", `Vendo o que cabe em ${tamanho(v)}…`);
    try {
      // da coleção vão só os que têm chance pela medida: os da equipe na frente, os mais novos primeiro
      const maior = Math.max(v.w, v.d) + 0.3, menor = Math.min(v.w, v.d) + 0.3, ids = [...E.colecao.values()].filter((g) => Math.max(g.w, g.d) <= maior && Math.min(g.w, g.d) <= menor).sort((a, b) => !!a.projeto - !!b.projeto || b.id - a.id).slice(0, 12).map((g) => g.id);
      const [conjuntos, sabe] = await Promise.all([ids.length ? E.daColecao(ids).catch(() => []) : [], E.licoes().catch(() => ({}))]); if (!minha()) return; const ap = aprender(sabe.licoes, E.sala().area, sabe.referencias);
      const r = await E.pensando("sugerir", { doc: { espaco: E.doc.espaco, tema: E.doc.tema, objetos: E.doc.objetos }, vao: v, fora, conjuntos, gosto: { ...ap.areas, ...ap.itens } }, { aoAndar: (a) => { if (minha() && a.f) dizer("bi-arrow-repeat", `Vendo o que cabe em ${tamanho(v)}… ${Math.round(a.f * 100)}%`); } }); if (!minha()) return;
      caixa.classList.remove("aq-cabe--vendo"); pondo = false; if (!r.sugestoes.length) { dizer(); semNada(v); return; } dizer("bi-hand-index-thumb", "Um toque põe no lugar certo."); mostrar(r.sugestoes);
    } catch (e) { if (e.parado || !minha()) return; console.warn("o que cabe não saiu", e); caixa.classList.remove("aq-cabe--vendo"); pondo = false; marca = ""; dizer(); lista.replaceChildren(vazio("bi-exclamation-triangle", "Não consegui ver o que cabe agora."), botao({ icone: "bi-arrow-repeat", texto: "Tentar de novo", aoClicar: atualizar })); }
  }
  function mostrar(l) {
    // na frente, as melhores -- no máximo duas do mesmo tipo, para dar para comparar
    const topo = []; for (const s of l) if (topo.length < 4 && topo.filter((q) => q.tipo === s.tipo).length < 2) topo.push(s); const resto = l.filter((s) => !topo.includes(s));
    lista.replaceChildren(el("h4", { class: "aq-subtitulo", text: "Vai bem aqui" }), ...topo.map((s, i) => item(s, i === 0)), ...TIPOS.flatMap(([k, nome]) => { const q = resto.filter((s) => s.tipo === k); return q.length ? [el("h4", { class: "aq-subtitulo", text: nome }), ...q.map((s) => item(s))] : []; }));
  }
  function item(s, melhor) {
    const xs = s.objetos.map((o) => o.x), zs = s.objetos.map((o) => o.z), cx = (Math.min(...xs) + Math.max(...xs)) / 2, cz = (Math.min(...zs) + Math.max(...zs)) / 2, so = s.objetos.length === 1, i = s.ref && s.tipo === "maquinas" ? E.catalogo.itens.find((q) => String(q.id) === String(s.ref)) : null, cara = () => copias(s.objetos, cx, cz).map((o) => (so ? { ...o, r: 0 } : o));
    const q = el("span", { class: "aq-el-foto" }, i && i.capa ? el("img", { src: i.capa, alt: "", loading: "lazy", draggable: "false" }) : icone(s.tipo === "maquinas" ? "bi-joystick" : s.tipo === "faz" ? "bi-shop" : "bi-bricks")); if (!i || i.modelo || !i.capa) foto(q, "cabe-" + JSON.stringify(s.objetos.map(({ id, x, z, r, grupo, ...o }) => (void id, void x, void z, void grupo, so ? o : { ...o, r }))), cara);
    return el("button", { type: "button", class: "aq-cabe-item" + (melhor ? " aq-cabe-item--melhor" : ""), title: `Pôr aqui: ${s.nome}`, on: { click: toca(() => { if (pondo) return; pondo = true; if (!E.porJunto(copias(s.objetos))) { pondo = false; marca = ""; atualizar(); } }), pointerdown: pega(() => cara()), dragstart: (e) => e.preventDefault() } }, q, el("span", {}, melhor ? el("em", { text: "O melhor para este espaço" }) : null, el("strong", { text: so && s.tipo === "elementos" ? nomeDoBloco(s.objetos[0].blocos[0]) : s.nome }), el("small", { class: "aq-cabe-medida", text: med(s.w, s.d, s.h) }), so && s.tipo === "elementos" && (vidaDo(s.objetos[0].blocos[0]) || {}).faz ? el("small", { text: vidaDo(s.objetos[0].blocos[0]).faz }) : null, el("small", { text: s.porque })), icone("bi-plus-lg"));
  }
  /** Nada entra: diz o que falta, com a menor coisa da lista servindo de régua. */
  function semNada(v) {
    const s = E.sala(), acoes = el("div", { class: "aq-linha" }, botao({ icone: "bi-bounding-box", texto: "Mudar a sala", aoClicar: () => E.abrirPainel("espaco") }), botao({ icone: "bi-clipboard2-check", texto: "Ver a conferência", aoClicar: () => E.abrirPainel("conferir") }));
    if (!v) { lista.replaceChildren(vazio("bi-arrows-angle-contract", E.doc.objetos.length ? `Não sobrou nenhum espaço livre com 1,10 m ou mais de largura. A sala tem ${M.m2(s.area)} m²: para pôr mais, tire ou diminua alguma coisa.` : "A sala não tem lugar livre: veja o formato e os pilares."), acoes); return; }
    const nao = new Set(((E.doc.gerador || {}).fora || []).map(String)), regua = [...Object.keys(M.APOIO).filter((k) => ["fazdeconta", "pequenos"].includes(M.APOIO[k].grupo)).map((k) => M.novoApoio(k)), ...E.catalogo.itens.filter((i) => !nao.has(String(i.id))).map((i) => M.novoItem(i.id, E.catalogo))].filter(Boolean).map((o) => { const u = M.usoDe(o, E.catalogo), w = o.w + 2 * u.lados, d = o.d + u.frente + u.tras; return { o, maior: Math.max(w, d), menor: Math.min(w, d) }; }), vM = Math.max(v.w, v.d), vm = Math.min(v.w, v.d), falta = (r) => [Math.max(0, r.menor - vm), Math.max(0, r.maior - vM)], perto = regua.sort((a, b) => falta(a)[0] + falta(a)[1] - falta(b)[0] - falta(b)[1])[0];
    const f = perto ? falta(perto) : [0, 0], nome = perto && E.nome(perto.o), t = !perto ? "Nenhuma máquina está marcada para usar." : f[0] > 0.02 || f[1] > 0.02 ? `Falta ${[f[0] > 0.02 ? `${M.metros(f[0])} m de largura` : "", f[1] > 0.02 ? `${M.metros(f[1])} m de comprimento` : ""].filter(Boolean).join(" e ")} para a menor coisa entrar: ${nome}, que pede ${M.metros(perto.maior)} × ${M.metros(perto.menor)} m com a frente livre.` : `${nome} caberia pela medida, mas ${String((M.testador(E.doc, E.catalogo)(perto.o, { serve: (c) => c.zona.cx > v.x0 && c.zona.cx < v.x1 && c.zona.cz > v.z0 && c.zona.cz < v.z1 }) || {}).motivo || "criaria um problema novo na conferência")}.`;
    lista.replaceChildren(vazio("bi-arrows-angle-contract", `Em ${tamanho(v)}, ${v.onde}, nada entra bem. ${t}`), acoes);
  }
  E.ao("mudou", () => { clearTimeout(relogio); if (vivo) relogio = setTimeout(atualizar, 260); }); E.ao("montou", () => { if (!vivo) return; if (montando()) E.marcarVaos([]); else atualizar(); }); E.ao("colecao", () => { if (vivo) atualizar(); });
  return { caixa, abrir, fechar };
}
