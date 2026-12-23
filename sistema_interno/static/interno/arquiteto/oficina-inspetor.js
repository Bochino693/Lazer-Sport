/* ======================================================================
   O QUE ESTÁ ESCOLHIDO no montador de objeto: a arrumação ("Nos 4 cantos"),
   as medidas, o lugar, o material, a cor e o texto. Tudo o que se vê aqui
   se escreve também em número. Com várias escolhidas: alinhar, distribuir,
   juntar em grupo e pintar de uma vez.
   ====================================================================== */
import { comoChama } from "./partes.js";
import * as A from "./alinhar.js";
import * as P from "./oficina-pecas.js";
import * as M from "./motor.js";
import { MATERIAIS } from "./desenhos-oficina.js";
import { TEMAS } from "./casa.js";
import { eDeBlocos, ajustarMalha } from "./blocos.js";
import { painelDaMaquina } from "./oficina-maquina.js";
import { el, icone, botao, fichas, campoMedida, campoTexto, interruptor, paleta, secao, avisar, confirmar } from "./ui.js";

const a4 = A.fino, giro360 = (r) => ((r % 360) + 360) % 360, COM_COR2 = new Set(["plataforma", "piso_eva", "rede", "of_piramide", "of_letreiro", "of_caixa", "of_painel"]);
/** Os quatro jeitos de repetir em volta da base, na ordem em que se usa. */
export const JEITOS = [["cantos", "bi-bounding-box-circles", "Nos 4 cantos"], ["pontas", "bi-arrows-expand-vertical", "Nas 2 pontas"], ["meios", "bi-plus-circle-dotted", "Nos meios"], ["volta", "bi-border-outer", "Em volta"]];

/** Põe a peça escolhida nos lugares da base. `base`: a que a pessoa tocou, ou a que está embaixo. */
export function arrumarNa(E, tipo, { base = null, op = {} } = {}) {
  const o = E.escolhidos()[0]; if (!o || E.sel.size !== 1) { avisar("aviso", "Escolha uma peça", "Toque na peça que vai para os cantos."); return; }
  const outros = E.corpos().filter((q) => q.id !== o.id), b = base || (E.doc.arranjos[o.arr] && E.objeto(E.doc.arranjos[o.arr].base)) || (A.baseDe(E.corpo(o), outros.filter((q) => { const p = E.objeto(q.id); return !(o.liga && p.liga === o.liga); })) && E.objeto(A.baseDe(E.corpo(o), outros.filter((q) => { const p = E.objeto(q.id); return !(o.liga && p.liga === o.liga); })).id)) || E.base([o.id]);
  if (!b || b.id === o.id) { escolherBase(E, tipo); return; }
  const velho = o.arr && E.doc.arranjos[o.arr], pedido = { tipo, modo: "dentro", recuo: 0, altura: "cima", vira: false, ...(velho ? { modo: velho.modo, recuo: velho.recuo, altura: velho.altura, vira: velho.vira } : {}), ...(tipo === "volta" ? { cada: 1 } : {}), ...op };
  const novas = P.arrumar(E.doc, o, b, pedido, E.corpo); E.desenharTudo(); E.fechar(); E.escolher(o.id, { solta: true }); if (!velho) { E.enquadrar(420); avisar("sucesso", `${E.nome(o)}: ${novas.length + 1} iguais ${{ cantos: "nos 4 cantos", pontas: "nas 2 pontas", meios: "nos meios dos lados", volta: "em toda a volta" }[tipo]}`, `Encostadas certinho em ${E.nome(b)}. Mudar uma muda todas.`, { rotulo: "Desfazer", aoClicar: E.desfazer }); }
}
export function escolherBase(E, tipo) { const id = [...E.sel][0]; E.pedirToque({ texto: "Toque na peça que serve de base.", icone: "bi-bounding-box", aoTocar: ([b]) => { if (!b || b.id === id) return; E.escolher(id, { solta: true }); arrumarNa(E, tipo, { base: b }); } }); }

export function criarInspetor(E, caixa) {
  let corAberta = "", doQuem = "";
  function desenhar() {
    const l = E.escolhidos(), quem = l.map((o) => o.id).join(), antes = caixa.querySelector(".aq-inspetor-corpo"), onde = quem === doQuem && antes ? antes.scrollTop : 0; if (quem !== doQuem) corAberta = ""; doQuem = quem; if (!l.length) { caixa.replaceChildren(); return; }
    caixa.replaceChildren(...(l.length === 1 ? um(l[0]) : varias(l))); const c = caixa.querySelector(".aq-inspetor-corpo"); if (c) c.scrollTop = onde;
  }
  function cabeca(titulo, sub, figura) {
    const recolhe = botao({ icone: caixa.classList.contains("of-recolhido") ? "bi-chevron-left" : "bi-chevron-right", titulo: "Recolher", classe: "aq-botao--icone of-recolher", aoClicar: () => { caixa.classList.toggle("of-recolhido"); desenha(); E.ajeitar(); } });
    return el("header", {}, figura, el("div", {}, titulo, el("p", { text: sub })), botao({ icone: "bi-sliders", texto: "Ajustar", titulo: "Medida, lugar, cores e o resto", classe: "aq-ajustar", ligado: caixa.classList.contains("aq-aberto"), aoClicar: () => { const sim = caixa.classList.toggle("aq-aberto"); caixa.querySelector(".aq-ajustar").setAttribute("aria-pressed", String(sim)); E.ajeitar(); } }), recolhe, botao({ icone: "bi-x-lg", titulo: "Fechar", classe: "aq-botao--icone", aoClicar: () => E.escolher([]) }));
  }
  const desenha = () => E.inspetor(), med = (v) => M.metros(v);
  function acoes(l) {
    const ids = l.map((o) => o.id), trav = l.every((o) => o.travado), a = (ic, titulo, f, x = {}) => botao({ icone: ic, titulo, classe: "aq-botao--icone " + (x.classe || ""), aoClicar: f, ligado: x.ligado, desligado: x.desligado });
    return el("div", { class: "aq-acoes" }, a("bi-copy", "Fazer outra igual (Ctrl+D)", () => E.duplicar()), a("bi-arrow-repeat", "Girar 90 graus (R)", () => E.girar(90), { desligado: trav }), a("bi-eye-slash", "Esconder (H)", () => E.marcarNaPeca(ids, "oculto", true)), a(trav ? "bi-lock-fill" : "bi-unlock", trav ? "Destravar (L)" : "Travar no lugar (L)", () => E.marcarNaPeca(ids, "travado", !trav), { ligado: trav }), a("bi-trash3", "Tirar (Delete)", () => E.tirar(ids), { classe: "aq-botao--perigo", desligado: trav }));
  }
  const num = (rotulo, valor, aoMudar, x = {}) => campoMedida({ rotulo, valor, min: -100, max: 100, passo: E.passo || 0.05, aoMudar, ...x });

  /* ------------------------------------------------ uma peça */
  function um(o) {
    const corpo = el("div", { class: "aq-inspetor-corpo" }, acoes([o])), nome = el("button", { type: "button", class: "of-nome", title: "Mudar o nome", on: { click: () => { const c = campoTexto({ valor: E.nome(o), limite: 60, aoMudar: (v) => { if (v && v !== o.nome) { o.nome = v; E.fechar(); } desenha(); } }); c.campo.setAttribute("aria-label", "Nome da peça"); c.campo.addEventListener("blur", () => setTimeout(desenha, 0)); c.campo.addEventListener("keydown", (e) => { if (e.key === "Enter") c.campo.blur(); }); nome.replaceWith(c); c.campo.focus(); c.campo.select(); } } }, el("h3", { text: E.nome(o) }));
    const partes = o.tipo === "maquina" ? painelDaMaquina(E, o) : o.tipo === "peca" ? daPeca(o) : o.tipo === "arquivo" ? doArquivo(o) : doConjunto(o); const lig = P.ligadas(E.doc, o);
    corpo.append(...[repetir(o), lig.length ? ligada(o, lig) : null, ...partes, lugar(o), mais(o)].filter(Boolean));
    return [cabeca(nome, `${med(o.w)} × ${med(o.d)} · alt. ${med(o.h)} m`, el("span", { class: "aq-figura" }, icone((P.PECAS[(o.peca || {}).tipo] || {}).icone || (o.tipo === "maquina" ? "bi-joystick" : o.tipo === "area" ? (E.catalogo.areas[o.area] || {}).icone || "bi-bricks" : "bi-box")))), corpo];
  }
  /** O botão que mais se usa: a mesma peça nos quatro cantos. E, arrumada, os ajustes dela. */
  function repetir(o) {
    const a = o.arr && E.doc.arranjos[o.arr], muda = (m) => { Object.assign(a, m); if (["tipo", "cada", "quantos"].some((k) => k in m)) { arrumarNa(E, a.tipo, { op: { ...a } }); return; } const suas = E.doc.objetos.filter((q) => q.arr === o.arr).map((q) => q.id); P.refazerArranjos(E.doc, suas, E.corpo); E.desenharTudo(); E.fechar(); desenha(); };
    const s = secao("Repetir na base", el("div", { class: "of-jeitos" }, JEITOS.map(([t, ic, n]) => el("button", { type: "button", "aria-pressed": String(!!a && a.tipo === t), on: { click: () => arrumarNa(E, t) } }, icone(ic), el("span", { text: n })))));
    if (!a) { if (E.doc.objetos.length > 1) s.append(botao({ icone: "bi-hand-index-thumb", texto: "Escolher a base", titulo: "Tocar na peça em que os cantos valem", classe: "aq-botao--leve", aoClicar: () => escolherBase(E, "cantos") })); return s; }
    const base = E.objeto(a.base), qtd = E.doc.objetos.filter((q) => q.arr === o.arr).length;
    s.append(el("p", { class: "aq-mini", text: `${qtd} em ${base ? E.nome(base) : "outra peça"}. Mudou a base, elas vão junto.` }), fichas({ classe: "aq-fichas--nivel", rotulo: "Onde encosta", valor: a.modo || "dentro", opcoes: [{ v: "dentro", nome: "Por dentro" }, { v: "eixo", nome: "Na borda" }, { v: "fora", nome: "Por fora" }], aoMudar: (v) => muda({ modo: v }) }),
      el("div", { class: "aq-grade2" }, num("Recuo", (a.recuo || 0) * 100, (v) => muda({ recuo: v / 100 }), { unidade: "cm", casas: 0, min: -200, max: 400, passo: 1 }), a.tipo === "volta" ? num("Quantas", a.quantos || qtd, (v) => muda({ quantos: Math.round(v), cada: 0 }), { unidade: "", casas: 0, min: 4, max: 300, passo: 1 }) : num("Do chão", typeof a.altura === "number" ? a.altura : o.y || 0, (v) => muda({ altura: v }), { min: 0, max: 20 }), a.tipo === "volta" ? num("De quanto em quanto", a.cada || 1, (v) => muda({ cada: v, quantos: 0 }), { min: 0.1, max: 20 }) : null),
      a.tipo !== "volta" || typeof a.altura === "number" ? fichas({ classe: "aq-fichas--nivel", rotulo: "Altura", valor: typeof a.altura === "number" ? "" : a.altura || "cima", opcoes: [{ v: "cima", nome: "Em cima da base" }, { v: "chao", nome: "No pé da base" }], aoMudar: (v) => muda({ altura: v }) }) : null,
      interruptor({ rotulo: "Virar para cada canto", sub: "a peça em L ou com frente gira junto", valor: a.vira, aoMudar: (v) => muda({ vira: v }) }), el("div", { class: "aq-linha" }, botao({ icone: "bi-shuffle", texto: "Trocar só este", titulo: "Outra peça neste canto; as demais ficam", aoClicar: () => trocar(o) }), botao({ icone: "bi-x-circle", texto: "Soltar da base", titulo: "Todas ficam onde estão e deixam de seguir a base", aoClicar: () => { const k = o.arr; for (const q of E.doc.objetos) if (q.arr === k) { delete q.arr; delete q.lugar; } E.fechar(); desenha(); } })));
    return s;
  }
  const ligada = (o, l) => el("div", { class: "aq-nota of-ligada" }, icone("bi-link-45deg"), el("span", {}, `Ligada a mais ${l.length}: o que mudar aqui muda ${l.length > 1 ? "nas outras" : "na outra"}.`, el("span", { class: "aq-linha" }, botao({ texto: "Soltar só esta", classe: "aq-botao--leve", aoClicar: () => { delete o.liga; E.fechar(); desenha(); avisar("info", "Esta ficou solta", "Mudar a cor ou a medida dela não mexe nas outras."); } }), botao({ texto: "Escolher todas", classe: "aq-botao--leve", aoClicar: () => E.escolher([o.id, ...l.map((q) => q.id)], { solta: true }) }))));
  function trocar(o) { E.trocando = o.id; E.abrirPainel("por", { trocar: o.id }); }

  function daPeca(o) {
    const s = [], d = o.peca.d, campos = P.medidasDaPeca(o), numeros = campos.filter((c) => !c.opcoes), jeitos = campos.filter((c) => c.opcoes), muda = (k, v) => E.mexer([o.id], (q) => E.porMedida(q, "d." + k, v));
    s.push(secao("Medidas", el("div", { class: "aq-grade2" }, numeros.map((c) => num(c.nome, c.vezes ? c.valor * c.vezes : c.valor, (v) => muda(c.k, a4(c.vezes ? v / c.vezes : v)), { unidade: c.un, casas: c.casas ?? 2, min: c.min * (c.vezes || 1), max: c.max * (c.vezes || 1), passo: c.passo * (c.vezes || 1) }))), ...jeitos.map((c) => el("div", { class: "aq-campo" }, el("span", { text: c.nome }), fichas({ rotulo: c.nome, valor: Math.round(c.valor), opcoes: c.opcoes.map((n, i) => ({ v: i, nome: n })), aoMudar: (v) => muda(c.k, v) })))));
    if (P.eLivre(o) && o.peca.tipo !== "of_letreiro") s.push(secao("Material", fichas({ rotulo: "Material", valor: Math.round(d.mat || 0), opcoes: MATERIAIS.map((m, i) => ({ v: i, nome: m.nome, icone: m.icone })), aoMudar: (v) => muda("mat", v) })));
    s.push(secao("Cor", ...cores(o))); if (P.aceitaTexto(o)) { const c = campoTexto({ rotulo: "Texto na frente", valor: o.peca.texto || "", limite: 24, dica: "Ex.: ENTRADA", aoMudar: (v) => E.mexer([o.id], (q) => { if (v) q.peca.texto = v; else delete q.peca.texto; }) }); s.push(secao("", c)); }
    if (P.eLivre(o) && !["of_viga", "of_letreiro"].includes(o.peca.tipo)) s.push(secao("Inclinar", el("div", { class: "aq-grade2" }, num("Para a frente", d.rx || 0, (v) => muda("rx", v), { unidade: "°", casas: 0, min: -180, max: 180, passo: 5 }), num("Para o lado", d.rz || 0, (v) => muda("rz", v), { unidade: "°", casas: 0, min: -180, max: 180, passo: 5 }))));
    return s;
  }
  /** As cores da peça em linhas: a principal e a segunda, cada uma com a paleta embaixo. */
  function cores(o) {
    const linhas = [["cor", "Cor", o.peca.cor], ...(COM_COR2.has(o.peca.tipo) || o.peca.cor2 ? [["cor2", o.peca.tipo === "of_letreiro" ? "Fundo" : ["of_caixa", "of_painel"].includes(o.peca.tipo) ? "Cor do texto" : "Segunda cor", o.peca.cor2 || ""]] : []), ...(o.peca.cor3 ? [["cor3", "Terceira cor", o.peca.cor3]] : [])].filter(([k]) => k !== "cor2" || !["of_caixa", "of_painel"].includes(o.peca.tipo) || o.peca.texto), por = (k, c) => { E.mexer([o.id], (q) => { delete q.pintura; delete q.cor; if (c) q.peca[k] = c; else if (k !== "cor") delete q.peca[k]; }, { leve: true }); clearTimeout(por.t); por.t = setTimeout(E.fechar, 420); };
    corAberta = corAberta || "cor"; const caixaC = el("div", { class: "aq-cores" }), monta = () => caixaC.replaceChildren(...linhas.map(([k, nome, cor]) => { const am = el("span", { class: "aq-cor", estilo: { background: o.peca[k] || cor || "transparent" } }); return el("div", { class: "aq-cor-linha" }, linhas.length > 1 ? el("button", { type: "button", "aria-expanded": String(corAberta === k), on: { click: () => { corAberta = corAberta === k ? "-" : k; monta(); } } }, am, el("span", { text: nome }), icone(corAberta === k ? "bi-chevron-up" : "bi-chevron-down")) : null, corAberta === k || linhas.length === 1 ? paleta({ valor: o.peca[k] || cor, semCor: k === "cor" ? null : "Sem cor própria", rotulo: nome, aoEscolher: (c) => { por(k, c); am.style.background = c; } }) : null); }));
    monta(); const nota = [caixaC]; if (E.abrirParedes) nota.push(el("div", { class: "aq-linha" }, botao({ icone: "bi-stickies", texto: "Adesivos", titulo: "Colar desenho, letreiro ou logotipo nesta peça", aoClicar: () => E.abrirParedes({ alvo: { objeto: o.id, face: "frente" }, aba: "adesivos" }) }), botao({ icone: "bi-grid-3x3", texto: "Textura", titulo: "Madeira, listras, glitter… na cor escolhida", aoClicar: () => E.abrirParedes({ alvo: { objeto: o.id, face: "frente" }, aba: "textura", cor: "" }) }))); return nota;
  }
  function doArquivo(o) {
    const f = E.fonteDe(o); return [secao("Tamanho", el("p", { class: "aq-mini", text: f ? `${f.nome}. O arquivo não se redesenha: aumenta e diminui por inteiro.` : "O arquivo deste objeto não está mais no acervo." }), num("Do tamanho original", (o.s || 1) * 100, (v) => E.mexer([o.id], (q) => { q.s = a4(v / 100); }), { unidade: "%", casas: 0, min: 5, max: 2000, passo: 5 })), secao("Cor", paleta({ valor: o.tema || "", semCor: "As cores de fábrica", aoEscolher: (c) => { clearTimeout(doArquivo.t); doArquivo.t = setTimeout(() => E.mexer([o.id], (q) => { if (c) q.tema = c; else delete q.tema; }), 200); } }))];
  }
  /** O brinquedo do gerador, o móvel, a máquina do cadastro e o objeto criado: entram inteiros. */
  function doConjunto(o) {
    const s = [], refaz = (f) => E.mexer([o.id], f), area = o.tipo === "area", lim = area ? E.limites(o, "w") : [0.05, 12], cria = o.tipo !== "item";
    if (cria) s.push(secao("Medidas", el("div", { class: "aq-grade3" }, num("Largura", o.w, (v) => refaz((q) => { q.w = v; if (eDeBlocos(q.area)) ajustarMalha(q); }), { min: lim[0], max: lim[1], passo: 0.1 }), num("Fundo", o.d, (v) => refaz((q) => { q.d = v; if (eDeBlocos(q.area)) ajustarMalha(q); }), { min: lim[0], max: lim[1], passo: 0.1 }), area ? (eDeBlocos(o.area) ? num("Até onde vai", o.alto || 2.6, (v) => refaz((q) => { q.alto = v; ajustarMalha(q); }), { min: 2, max: 6 }) : null) : num("Altura", o.h, (v) => refaz((q) => { q.h = v; }), { min: 0.05, max: 6 }))));
    if (area) {
      s.push(secao("Este brinquedo", el("div", { class: "aq-linha" }, eDeBlocos(o.area) && E.montar ? botao({ icone: "bi-bricks", texto: comoChama(o).montar, titulo: "Pôr, mover, trocar e tirar cada parte", classe: "aq-botao--ok", aoClicar: () => E.montar(o.id) }) : botao({ icone: "bi-shuffle", texto: "Outra versão", aoClicar: () => refaz((q) => { q.semente = 1 + Math.floor(Math.random() * 9999); }) }), botao({ icone: "bi-bricks", texto: "Abrir em peças", titulo: "Cada barra, piso e tobogã vira uma peça solta", aoClicar: () => abrirEmPecas(E, o) }))));
      s.push(secao("Cores do tema", fichas({ rotulo: "Tema", valor: E.doc.tema, opcoes: Object.entries(TEMAS).map(([k, t]) => ({ v: k, nome: t.nome, cores: [t.cor, ...((t.casa || {}).pisos || []).slice(0, 2)].filter(Boolean) })), aoMudar: (v) => { E.doc.tema = v; delete o.pintura; for (const b of o.blocos || []) if (b.cor && b.tema) delete b.cor; E.desenharTudo(true); E.fechar(); desenha(); } })));
    } else if (o.tipo === "item") s.push(el("p", { class: "aq-nota" }, icone("bi-info-circle"), el("span", { text: "Máquina do cadastro, na medida do site. Para mudar a arte e as cores, faça a sua a partir desta." })), botao({ icone: "bi-joystick", texto: "Fazer a minha a partir desta", classe: "aq-botao--ok", aoClicar: () => import("./oficina-maquina.js").then((m) => m.virarMinha(E, o)) }));
    const g = E.grupos.get(o.id), lista = g && !g.userData.glb ? E.cena.coresDe(g).filter((c) => c.peso > 0.02).slice(0, 14) : [];
    if (lista.length) { const linha = el("div", { class: "aq-amostras" }), abaixo = el("div"), abre = (orig) => { corAberta = orig; for (const b of linha.children) b.setAttribute("aria-pressed", String(b.dataset.orig === orig)); abaixo.replaceChildren(paleta({ valor: (o.pintura || {})[orig] || orig, semCor: "A cor original", aoEscolher: (c) => { o.pintura = { ...(o.pintura || {}) }; if (c && c !== orig) o.pintura[orig] = c; else delete o.pintura[orig]; if (!Object.keys(o.pintura).length) delete o.pintura; E.cena.pintar(E.grupos.get(o.id), o.pintura); E.palco.pedir(); linha.querySelector(`[data-orig="${orig}"]`).style.background = c || orig; clearTimeout(abre.t); abre.t = setTimeout(() => { E.grupos.get(o.id).userData.forma = ""; E.fechar(); }, 420); } })); }; for (const c of lista) linha.append(el("button", { type: "button", class: "aq-cor", dados: { orig: c.orig }, estilo: { background: c.cor }, title: "Trocar esta cor", "aria-pressed": "false", on: { click: () => abre(c.orig) } })); s.push(secao("Trocar uma cor", linha, abaixo)); }
    return s;
  }

  /** Onde está e para onde olha, em números. */
  function lugar(o) {
    const livre = !o.travado, c = A.limites(E.corpo(o)), t = E.base([o.id]), por = (k) => (v) => E.mover({ [o.id]: { [k]: a4(v) } });
    return secao("Lugar", el("div", { class: "aq-grade2" }, num("Para os lados", o.x, por("x"), { travado: !livre }), num("Fundo e frente", o.z, por("z"), { travado: !livre }), num("Altura do chão", o.y || 0, por("y"), { min: 0, max: 30, travado: !livre }), num("Giro", o.r || 0, (v) => { const k = giro360(v); if (o.arr) { o.r = k; E.andou([o.id], { solta: false }); } else E.mover({ [o.id]: { r: k } }); }, { unidade: "°", casas: 0, min: -360, max: 360, passo: 15, travado: !livre })),
      livre ? el("div", { class: "aq-linha" }, botao({ icone: "bi-arrow-bar-down", texto: "Apoiar", titulo: "Desce ou sobe até encostar no que está embaixo", aoClicar: () => E.mover({ [o.id]: { y: a4((o.y || 0) + A.apoio(E.corpo(o), E.corpos().filter((q) => q.id !== o.id), c.y0 + 0.3) - c.y0) } }) }), t && t.id !== o.id ? botao({ icone: "bi-bullseye", texto: "No meio da base", titulo: `No meio de ${E.nome(t)}`, aoClicar: () => { const b = A.limites(E.corpo(t)); E.mover({ [o.id]: { x: a4(o.x + b.cx - c.cx), z: a4(o.z + b.cz - c.cz) } }); } }) : null, o.tipo === "peca" && t && t.id !== o.id && o.peca.d.largura && o.peca.d.profundidade ? botao({ icone: "bi-aspect-ratio", texto: "Do tamanho da base", titulo: `A mesma largura e profundidade de ${E.nome(t)}`, aoClicar: () => { const b = A.limites(E.corpo(t)); E.mexer([o.id], (q) => { q.peca.d.largura = b.w; q.peca.d.profundidade = b.d; q.x = b.cx; q.z = b.cz; q.r = 0; }); } }) : null) : el("p", { class: "aq-mini", text: "Travada: destrave no cadeado para mudar de lugar." }));
  }
  function mais(o) { return secao("Mais", el("div", { class: "aq-linha" }, botao({ icone: "bi-shuffle", texto: "Trocar por outra", titulo: "Outra peça no mesmo lugar", aoClicar: () => trocar(o) }), botao({ icone: "bi-collection", texto: "Escolher iguais", titulo: "Todas do mesmo tipo", aoClicar: () => E.escolher(E.doc.objetos.filter((q) => !q.oculto && q.tipo === o.tipo && (o.tipo !== "peca" || q.peca.tipo === o.peca.tipo)).map((q) => q.id), { solta: true }) }), botao({ icone: "bi-bookmark-plus", texto: "Guardar a peça", titulo: "Fica pronta em Pôr, para usar em qualquer objeto", aoClicar: () => E.guardar.comoPeca([o]) }))); }

  /* ------------------------------------------------ várias */
  function varias(l) {
    const grupo = l[0].grupo && l.every((o) => o.grupo === l[0].grupo), corpo = el("div", { class: "aq-inspetor-corpo" }, acoes(l)), t = A.envolve(l.map(E.corpo));
    corpo.append(secao("Juntar", el("div", { class: "aq-linha" }, grupo ? botao({ icone: "bi-node-minus", texto: "Separar", titulo: "Cada peça volta a andar sozinha (Ctrl+Shift+G)", aoClicar: E.separar }) : botao({ icone: "bi-node-plus", texto: "Juntar em grupo", titulo: "Andam e giram juntas (Ctrl+G)", classe: "aq-botao--ok", aoClicar: E.agrupar }), grupo ? nomeDoGrupo(l) : null, botao({ icone: "bi-bookmark-plus", texto: "Guardar", titulo: "Fica pronto em Pôr, para usar em qualquer objeto", aoClicar: () => E.guardar.comoPeca(l) }))));
    if (E.painel !== "organizar") corpo.append(...alinhares(E)); const pecas = l.filter((o) => o.tipo === "peca");
    if (pecas.length) { const cs = [...new Set(pecas.map((o) => o.peca.cor))]; corpo.append(secao(pecas.length < l.length ? `Cor das ${pecas.length} peças` : "Cor de todas", paleta({ valor: cs.length === 1 ? cs[0] : "", aoEscolher: (c) => { E.mexer(pecas.map((o) => o.id), (q) => { delete q.pintura; delete q.cor; q.peca.cor = c; }, { leve: true }); clearTimeout(varias.t); varias.t = setTimeout(E.fechar, 420); } }))); }
    if (pecas.length > 1 && pecas.every((o) => o.peca.tipo === pecas[0].peca.tipo) && pecas.length === l.length) { const modelo = pecas[0]; corpo.append(secao("Medida de todas", el("div", { class: "aq-grade2" }, P.medidasDaPeca(modelo).filter((c) => !c.opcoes && !c.vezes).slice(0, 6).map((c) => num(c.nome, c.valor, (v) => E.mexer(pecas.map((o) => o.id), (q) => E.porMedida(q, "d." + c.k, v)), { unidade: c.un, casas: c.casas ?? 2, min: c.min, max: c.max, passo: c.passo })))), !pecas[0].liga || pecas.some((o) => o.liga !== pecas[0].liga) ? botao({ icone: "bi-link-45deg", texto: "Ligar: mudar uma muda todas", aoClicar: () => { const k = M.novoId(); for (const q of pecas) q.liga = k; E.mexer([modelo.id], () => {}); desenha(); } }) : ""); }
    return [cabeca(el("h3", { text: grupo ? l[0].nomeGrupo || "Grupo" : `${l.length} peças` }), `${med(t.w)} × ${med(t.d)} · alt. ${med(t.h)} m`, el("span", { class: "aq-figura" }, icone("bi-collection"))), corpo];
  }
  function nomeDoGrupo(l) { return botao({ icone: "bi-pencil", texto: "Dar nome", aoClicar: (e) => { const c = campoTexto({ valor: l[0].nomeGrupo || "", limite: 60, dica: "Nome do grupo", aoMudar: (v) => { for (const o of l) o.nomeGrupo = v || "Grupo"; E.fechar(); desenha(); } }); e.currentTarget.replaceWith(c); c.campo.focus(); } }); }
  return desenhar;
}

/** Alinhar, distribuir e encostar, para o painel Arrumar e para o que está escolhido. */
export function alinhares(E) {
  const l = E.escolhidos().filter((o) => !o.travado), corpos = () => { /* o grupo se alinha inteiro */ const g = new Map(); for (const o of l) { const k = o.grupo || o.id; if (!g.has(k)) g.set(k, []); g.get(k).push(o); } return [...g].map(([id, q]) => ({ id, q, corpo: q.length === 1 ? { ...E.corpo(q[0]), id } : { id, x: 0, y: 0, z: 0, r: 0, caixa: A.envolve(q.map(E.corpo)) } })); };
  const leva = (c, mapa) => { const m = {}; for (const { id, q, corpo } of c) { const p = mapa[id]; if (!p) continue; const dx = (p.x ?? corpo.x) - corpo.x, dy = (p.y ?? corpo.y) - corpo.y, dz = (p.z ?? corpo.z) - corpo.z; for (const o of q) m[o.id] = { x: a4(o.x + dx), y: a4((o.y || 0) + dy), z: a4(o.z + dz) }; } E.mover(m); };
  const n = new Set(l.map((o) => o.grupo || o.id)).size; if (n < 2) return [el("p", { class: "aq-mini", text: "Para alinhar e distribuir, escolha duas ou mais: Shift e clique, ou segurando o dedo na segunda." })];
  const bt = (ic, nome, titulo, faz) => el("button", { type: "button", title: titulo, on: { click: faz } }, icone(ic), el("span", { text: nome })), b = (ic, nome, titulo, como) => bt(ic, nome, titulo, () => { const c = corpos(); leva(c, A.alinhar(c.map((q) => q.corpo), como)); }), dist = (ic, nome, titulo, eixo) => bt(ic, nome, titulo, () => { const c = corpos(); leva(c, A.distribuir(c.map((q) => q.corpo), eixo).mover); });
  return [secao("Alinhar", el("div", { class: "of-alinhar" }, b("bi-align-start", "Esquerda", "Pela esquerda", "esquerda"), b("bi-align-center", "Meio", "Pelo meio, de lado a lado", "meio"), b("bi-align-end", "Direita", "Pela direita", "direita"), b("bi-align-top", "Fundo", "Pelo fundo", "fundo"), b("bi-align-middle", "Centro", "Pelo meio, de fundo a frente", "centro"), b("bi-align-bottom", "Frente", "Pela frente", "frente"), b("bi-chevron-bar-down", "Embaixo", "Pela altura de baixo", "embaixo"), b("bi-chevron-bar-contract", "Meia altura", "Pelo meio da altura", "altura"), b("bi-chevron-bar-up", "Em cima", "Pela altura de cima", "emcima"))),
    n > 2 ? secao("Deixar o mesmo espaço", el("div", { class: "of-alinhar" }, dist("bi-distribute-horizontal", "De lado", "De lado a lado", "x"), dist("bi-distribute-vertical", "No fundo", "De fundo a frente", "z"), dist("bi-layers", "Na altura", "De baixo para cima", "y"))) : el("p", { class: "aq-mini", text: "Para deixar o mesmo espaço entre elas, escolha três ou mais." })];
}

export async function abrirEmPecas(E, o) {
  const novas = P.emPecas(o, E.doc.espaco, E.doc.tema, E.nome(o)); if (novas.length > 700 && !(await confirmar({ titulo: `Abrir em ${novas.length} peças?`, texto: "É muita peça: num aparelho simples pode ficar lento. Dá para desfazer.", confirmar: "Abrir", cancelar: "Deixar inteiro" }))) return;
  const i = E.doc.objetos.indexOf(o); E.doc.objetos.splice(i, 1, ...novas); E.desenharTudo(); E.fechar(); E.escolher(novas[0].id); avisar("sucesso", `${novas.length} peças`, "Um toque pega o conjunto; dois toques pegam só uma.", { rotulo: "Desfazer", aoClicar: E.desfazer });
}
