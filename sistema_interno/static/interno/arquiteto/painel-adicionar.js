/* ======================================================================
   PÔR NO PROJETO: brinquedos sob medida, as máquinas do site, os esportes,
   o faz de conta, o apoio, as peças soltas e os objetos criados. Um toque
   acha o melhor lugar livre sozinho.
   ====================================================================== */
import * as M from "./motor.js";
import { ESPORTES } from "./casa.js";
import { MODELOS_DE_BLOCOS } from "./blocos.js";
import { MODELOS_DO_PARQUE } from "./parque.js";
import { usarModelo, miniatura } from "./montador.js";
import { el, icone, fichas, vazio, avisar, botao, campoTexto, campoMedida } from "./ui.js";

const PECAS = {
  plataforma: ["Plataforma", { largura: 1.07, profundidade: 1.07, espessura: 0.06 }, "#f28c1e"], barra: ["Barra", { comprimento: 1.07, diametro: 0.1 }, "#17191e"], coluna: ["Coluna", { altura: 2.2, diametro: 0.12 }, "#17191e"], rede: ["Rede", { largura: 1.07, altura: 1 }, "#17191e"], toboga: ["Tobogã", { altura: 1.2, comprimento: 2.4, diametro: 0.75 }, "#ef4444"], escorregador: ["Escorregador", { altura: 1, comprimento: 2, largura: 0.6 }, "#facc15"], cama_elastica: ["Cama elástica", { largura: 1.8, profundidade: 1.8, altura: 0.5 }, "#2563eb"], rolo: ["Rolo de espuma", { comprimento: 0.95, diametro: 0.2 }, "#f97316"], sacos: ["Sacos de empurrar", { largura: 0.8, altura: 0.9, quantidade: 2, profundidade: 0.7 }, "#facc15"], friso: ["Testeira", { largura: 1.8, altura: 0.34 }, "#1d8fe0"], painel_arte: ["Painel com arte", { largura: 1.1, altura: 1, arte: 2 }, "#f28c1e"], fita_led: ["Fita de LED", { comprimento: 2 }, "#ffb35c"], onda: ["Onda", { largura: 1.2, profundidade: 1.2, altura: 0.4 }, "#8f8bd6"],
};
export function painelAdicionar(E, caixa) {
  let aba = "brinquedos", busca = ""; const lista = el("div", { class: "aq-cartoes" }), abas = fichas({ classe: "aq-abas", rotulo: "O que pôr", valor: aba, opcoes: [{ v: "brinquedos", nome: "Brinquedos" }, { v: "maquinas", nome: "Máquinas" }, { v: "esportes", nome: "Esportes" }, { v: "faz", nome: "Faz de conta" }, { v: "apoio", nome: "Apoio" }, { v: "pecas", nome: "Peças" }, { v: "criados", nome: "Criados" }], aoMudar: (v) => { aba = v; busca = ""; campo.campo.value = ""; mostrar(); } });
  const campo = campoTexto({ dica: "Buscar pelo nome" }); campo.campo.addEventListener("input", () => { busca = campo.campo.value; mostrar(); }); campo.campo.setAttribute("aria-label", "Buscar"); caixa.append(abas, campo, lista);
  const cartao = ({ nome, sub, foto, ic, selo, aoClicar }) => el("button", { type: "button", class: "aq-cartao", on: { click: aoClicar }, title: "Pôr no projeto: " + nome }, foto ? el("img", { src: foto, alt: "", loading: "lazy" }) : el("span", { class: "aq-figura" }, icone(ic || "bi-box-seam")), el("span", {}, el("strong", { text: nome }), el("small", { text: sub })), selo ? el("em", { text: selo }) : null, icone("bi-plus-lg"));
  const limpo = (s) => String(s).normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase(), acha = (n) => !busca || limpo(n).includes(limpo(busca));
  const med = (w, d, h) => `${M.metros(w)} × ${M.metros(d)}${h ? ` · alt. ${M.metros(h)}` : ""} m`;
  /** Um brinquedão pronto (modelo) entra na medida dele; o "do zero" abre direto no montador. */
  function porModelo(k, area = "blocos") { const o = usarModelo(M.novaArea(area, 4, 2, { semente: 1 + Math.floor(Math.random() * 9999) }), k); if (o.alto > (E.doc.espaco.pe_direito || 4)) o.alto = Math.max(2.4, (E.doc.espaco.pe_direito || 4) - 0.05); E.por({ ...o, inteiro: true }); }
  function porArea(k, extra = {}) { if (k === "blocos") { const s = E.sala(), W = Math.max(s.x1 - s.x0, s.z1 - s.z0), D = Math.min(s.x1 - s.x0, s.z1 - s.z0); E.por(M.novosBlocos(Math.min(9.54, Math.max(4.4, W - 1)), Math.min(2.19, Math.max(1.2, D * 0.5)), s.pe, 1 + Math.floor(Math.random() * 9999))); return; } if (k === "parque") { const s = E.sala(), v = (x) => Math.max(3, Math.min(10, Math.floor((x - 0.2) / 2))) * 2; E.por(M.novoParque(v(s.x1 - s.x0), v(s.z1 - s.z0), s.pe, 1 + Math.floor(Math.random() * 9999), { rede: true })); return; } const a = E.catalogo.areas[k], s = E.sala(), W = Math.max(s.x1 - s.x0, s.z1 - s.z0), D = Math.min(s.x1 - s.x0, s.z1 - s.z0); E.por(M.novaArea(k, Math.max(Math.max(...a.min), Math.min(Math.max(...a.ideal), W - 0.6)), Math.max(Math.min(...a.min), Math.min(Math.min(...a.ideal), D * 0.6)), { semente: 1 + Math.floor(Math.random() * 9999), ...extra })); }
  function mostrar() {
    const c = []; campo.hidden = aba !== "maquinas" && aba !== "pecas";
    if (aba === "brinquedos") for (const [k, a] of Object.entries(E.catalogo.areas)) { if (k !== "campo") c.push(cartao({ nome: a.nome, sub: k === "blocos" || k === "parque" ? "você escolhe cada bloco e onde vai" : `a partir de ${med(a.min[0], a.min[1])}`, ic: a.icone, aoClicar: () => porArea(k) })); }
    if (aba === "brinquedos") c.push(el("h4", { class: "aq-subtitulo", text: "Brinquedões prontos para mudar" }), ...[...Object.entries(MODELOS_DE_BLOCOS).map((q) => [...q, "blocos"]), ...Object.entries(MODELOS_DO_PARQUE).map((q) => [...q, "parque"])].map(([k, m, area]) => { const b = cartao({ nome: m.nome, sub: m.sub, ic: "bi-bricks", aoClicar: () => porModelo(k, area) }); b.querySelector(".aq-figura").replaceWith(el("span", { class: "aq-figura aq-figura--mini" }, miniatura(m))); return b; }));
    if (aba === "maquinas") for (const i of E.catalogo.itens) { if (!acha(i.nome)) continue; const [h, w, d] = i.medidas, n = E.doc.objetos.filter((o) => String(o.ref) === String(i.id)).length; c.push(cartao({ nome: i.nome, sub: med(w, d, h) + (i.modelo ? "" : " · ilustrativo"), foto: i.capa, selo: n ? `${n} no projeto` : i.modelo ? "3D" : "", aoClicar: () => { E.por(M.novoItem(i.id, E.catalogo)); mostrar(); } })); }
    if (aba === "esportes") for (const [k, e] of Object.entries(ESPORTES)) c.push(cartao({ nome: e.nome, sub: e.gol ? "com gols" + (e.cesta ? " e cestas" : "") : e.cesta ? "com cestas" : "com rede", ic: k === "basquete" ? "bi-dribbble" : "bi-flag", aoClicar: () => porArea("campo", { esporte: k }) }));
    if (aba === "faz" || aba === "apoio") for (const [k, a] of Object.entries(M.APOIO)) { const faz = a.grupo === "fazdeconta" || a.grupo === "pequenos"; if (faz === (aba === "faz")) c.push(cartao({ nome: a.nome, sub: med(a.w, a.d, a.h), ic: faz ? "bi-shop" : a.grupo === "decoracao" ? "bi-flower1" : "bi-person-workspace", selo: a.novo ? "ideia nova" : "", aoClicar: () => E.por(M.novoApoio(k), { livre: !!a.alto }) })); }
    if (aba === "pecas") for (const [k, [nome, d, cor]] of Object.entries(PECAS)) if (acha(nome)) c.push(cartao({ nome, sub: "peça solta, na medida que você quiser", ic: "bi-bricks", aoClicar: () => porPeca(k, nome, d, cor) }));
    if (aba === "criados") {
      for (const [k, r] of [...E.receitas].sort((a, b) => b[1].id - a[1].id)) c.push(cartao({ nome: r.nome, sub: med(r.w, r.d, r.h), ic: "bi-magic", selo: "ilustrativo", aoClicar: () => E.por(M.novoCriado(k, r)) }));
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
  mostrar(); E.ao("painel", (k) => { if (k === "adicionar") mostrar(); });
}
