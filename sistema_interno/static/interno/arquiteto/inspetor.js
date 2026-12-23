/* ======================================================================
   O QUE ESTÁ ESCOLHIDO: a medida, o lugar, o giro, as cores e as opções
   de cada coisa (e da parede, quando se toca nela).
   ====================================================================== */
import * as M from "./motor.js";
import { muraisDo } from "./murais.js";
import { TEMAS, MURAIS, ESPORTES, OPCOES_DA_LINHA, LOJAS_DA_VILA, NOMES_DAS_LOJAS } from "./casa.js";
import { pecasDaArea } from "./estruturas.js";
import { ambienteDo } from "./cena.js";
import { BLOCOS, BASES, eAberta, eDeBlocos, espelhar } from "./blocos.js";
import { ROUPAS_DO_PARQUE, VOLTA_DO_PARQUE } from "./parque.js";
import { MARES } from "./mundo.js";
import { nomeDoBloco, comoElemento, vizinhosDe } from "./elementos.js";
import { doSolto, fichaDe } from "./montador.js";
import { comoChama } from "./partes.js";
import { PELES, vidaDaPele } from "./peles.js";
import { medidaDe } from "./medidas.js";
import { adesivosDe, temMaquina3d } from "./maquinas3d.js";
import { el, icone, botao, fichas, campoMedida, campoTexto, interruptor, paleta, secao, avisar, confirmar } from "./ui.js";
import { montagemNoEspaco, alinharNoEspaco } from "./montagem-no-espaco.js";

/** O que dá para tirar ou pôr em cada área: { chave: nome }. As outras áreas vêm do porte (catálogo). */
const PARTES = {
  vila: { ondas: "Torre de ondas", toboga: "Tobogã de tubo", placa: "Placa com o nome", luz: "Luz de LED", sacos: "Sacos de pancada" }, linha: OPCOES_DA_LINHA,
  brinquedao: { toboga: "Tobogã", escorregador: "Escorregador" }, kids: { cama: "Cama elástica", escorregador: "Escorregador" }, campo: { tela: "Tela em volta", gol: "Gols", cesta: "Cestas", rede: "Rede", aba: "Rodapé acolchoado" },
};
export const partesDe = (area, porte, catalogo) => {
  if (PARTES[area]) return PARTES[area]; const a = catalogo.areas[area] || {}, p = (a.portes || []).find((x) => x.chave === porte) || (a.portes || []).at(-1), fixos = new Set(catalogo.fixos || []);
  return Object.fromEntries((p ? p.componentes : []).filter((k) => !fixos.has(k)).map((k) => [k, (catalogo.componentes || {})[k] || k]));
};
const r3 = (v) => Math.round(v * 1000) / 1000, primeira = (s) => s.charAt(0).toUpperCase() + s.slice(1);

export function criarInspetor(E, caixa) {
  const { palco, cena } = E; let corAberta = null, doQuem = "";
  return function desenhar() {
    const l = E.escolhidos(), quem = E.ladoEscolhido !== null ? "lado" + E.ladoEscolhido : l.map((o) => o.id).join() + (l.length === 1 && E.blocoDaVez(l[0]) ? "#" + l[0].blocos.indexOf(E.blocoDaVez(l[0])) : ""); if (quem !== doQuem) { corAberta = null; caixa.scrollTop = 0; } doQuem = quem; const rol = caixa.querySelector(".aq-inspetor-corpo"), onde = rol && quem === caixa.dataset.quem ? rol.scrollTop : 0; caixa.dataset.quem = quem;
    caixa.replaceChildren(...(E.ladoEscolhido !== null ? parede(E.ladoEscolhido) : l.length === 1 ? um(l[0]) : l.length ? varios(l) : [])); const r2 = caixa.querySelector(".aq-inspetor-corpo"); if (r2) r2.scrollTop = onde;
  };
  function cabeca(titulo, sub, figura) { return el("header", {}, figura, el("div", {}, el("h3", { text: titulo }), el("p", { text: sub })), botao({ icone: "bi-sliders", texto: "Ajustar", titulo: "Medida, lugar, cores e o resto", classe: "aq-ajustar", ligado: caixa.classList.contains("aq-aberto"), aoClicar: (e) => { const sim = caixa.classList.toggle("aq-aberto"), b = caixa.querySelector(".aq-ajustar"); b.setAttribute("aria-pressed", String(sim)); E.arrumarMargens(); void e; } }), botao({ icone: "bi-x-lg", titulo: "Fechar", classe: "aq-botao--icone", aoClicar: () => { E.ladoEscolhido = null; E.escolher([]); } })); }
  /** Os botões do que está escolhido, com nome embaixo: servem para uma coisa ou para várias. */
  function acoes(l) {
    const trav = l.every((o) => o.travado), o = l.length === 1 ? l[0] : null, a = (ic, texto, titulo, f, mais = {}) => botao({ icone: ic, texto, titulo, desligado: mais.nao || (trav && !mais.sempre), classe: mais.classe || "", aoClicar: f }), estica = o && E.podeEsticar(o) && o.tipo !== "peca";
    return el("div", { class: "aq-acoes aq-acoes--nomes" }, a("bi-arrows-move", "Mover", "Toque onde vai ficar (ou segure e arraste)", E.levar, { classe: "aq-so-toque" }), a("bi-arrow-clockwise", "Virar", "Girar 90° (R)", () => E.girar(-90)), o ? a("bi-palette", "Cor", "Mudar as cores", () => irPara("cor")) : null, estica ? a("bi-arrows-angle-expand", "Medida", "Mudar a medida", () => irPara("tamanho")) : null, o && o.tipo === "item" ? a("bi-arrow-left-right", "Trocar", "Pôr outra máquina no lugar desta", () => E.partes.trocarMaquina(o)) : null, a("bi-copy", "Copiar", "Fazer outro igual (Ctrl+D)", () => E.duplicar()), a("bi-trash3", "Tirar", "Tirar do projeto (Delete)", E.tirarEscolha, { classe: "aq-botao--perigo" }));
  }
  /** O que se usa menos: travar, ver de frente, guardar. */
  function outras(l) {
    const trav = l.every((o) => o.travado); return el("div", { class: "aq-linha aq-outras" }, botao({ icone: "bi-zoom-in", texto: "Ver de frente", titulo: "Ver de frente (F)", aoClicar: () => E.focar(l[0].id) }), botao({ icone: trav ? "bi-lock-fill" : "bi-unlock", texto: trav ? "Travado" : "Travar", titulo: trav ? "Destravar" : "Travar no lugar (nem você nem o gerador mexem sem destravar)", ligado: trav, aoClicar: () => { for (const o of l) if (trav) delete o.travado; else o.travado = true; E.mudou({ ids: l.map((o) => o.id), posicao: true }); E.avisa("escolha"); } }), botao({ icone: "bi-bookmark-plus", texto: "Guardar na coleção", titulo: "Para usar em outros projetos", aoClicar: () => E.guardarNaColecao(l) }));
  }
  /** Leva até o ajuste pedido (no celular a ficha se abre antes) e dá um brilho nele. */
  function irPara(qual) {
    if (matchMedia("(max-width: 900px)").matches && !caixa.classList.contains("aq-aberto")) { caixa.classList.add("aq-aberto"); const b = caixa.querySelector(".aq-ajustar"); if (b) b.setAttribute("aria-pressed", "true"); E.arrumarMargens(); }
    const q = caixa.querySelector(`[data-ajuste="${qual}"]`), rol = caixa.querySelector(".aq-inspetor-corpo"); if (!q) return; rol.scrollTo({ top: q.offsetTop - rol.offsetTop - 10, behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" }); q.classList.remove("aq-brilha"); void q.offsetWidth; q.classList.add("aq-brilha");
  }
  function ajuste(nome, s) { if (s) s.dataset.ajuste = nome; return s; }
  function refaz(o, op = {}) { E.mudou({ ids: [o.id], ...op }); E.avisa("escolha"); } // função: o que vem depois do `return` de cima nunca roda

  /* ------------------------------------------------ uma coisa só */
  function um(o) {
    const i = o.tipo === "item" ? M.itemDe(o.ref, E.catalogo) || {} : null, a = o.tipo === "area" ? E.catalogo.areas[o.area] || {} : null, ilus = E.ilustrativo(o), foto = i && i.capa ? el("img", { src: i.capa, alt: "", loading: "lazy" }) : el("span", { class: "aq-figura" }, icone(a ? a.icone : o.tipo === "apoio" ? "bi-shop" : o.tipo === "peca" ? "bi-bricks" : "bi-box-seam"));
    const corpo = el("div", { class: "aq-inspetor-corpo" }), da = o.tipo === "area" && eDeBlocos(o.area) ? E.blocoDaVez(o) : null; if (da && (o.blocos || []).length > 1) return daPeca(o, da);
    corpo.append(acoes([o])); if (o.grupo) corpo.append(el("p", { class: "aq-nota" }, icone("bi-collection"), el("span", { text: `Faz parte de um conjunto${o.nomeGrupo ? `: ${o.nomeGrupo}` : ""}. Aqui você muda só esta.` })), botao({ icone: "bi-collection", texto: "Escolher o conjunto todo", aoClicar: () => E.escolher(o.id) }));
    if (i && i.conjunto && E.separar) corpo.append(botao({ icone: "bi-distribute-horizontal", texto: `Separar as ${i.conjunto.length} máquinas`, titulo: "Cada uma vira uma máquina solta, no mesmo lugar", classe: "aq-botao--ok", aoClicar: () => E.separar(o) }));
    if (o.tipo === "area" && eDeBlocos(o.area)) corpo.append(...montar(o)); corpo.append(ajuste("cor", secao("Cores", cores(o))));
    if (ilus) corpo.append(el("p", { class: "aq-nota" }, icone("bi-info-circle"), el("span", { text: o.tipo === "item" ? (temMaquina3d(i) ? "3D feito pela foto do site: o lado que a foto não mostra é ilustrativo. " : "O desenho 3D é meramente ilustrativo. ") + M.sobreAMedida(i) : "Desenho 3D meramente ilustrativo." })));
    corpo.append(ajuste("tamanho", secao("Medidas", medidas(o, i))), secao("Lugar", lugar(o), ...emCima([o])));
    if (o.tipo === "area" || o.tipo === "criado") corpo.append(secao("Nome no projeto", campoTexto({ valor: o.nome || "", limite: 60, dica: M.nomeDe({ ...o, nome: "" }, E.catalogo), aoMudar: (t) => { if (t) o.nome = t; else delete o.nome; E.mudou({ tudo: false, ids: [o.id] }); E.avisa("escolha"); } })));
    if (o.tipo === "area") corpo.append(...area(o, a));
    // os adesivos do objeto 3D do site ou, quando o desenho é o da casa, os dele (o Balde Giratório)
    const ades = i ? ((i.adesivos || []).length ? i.adesivos : i.modelo ? [] : adesivosDe(i)) : [];
    if (ades.length > 1) corpo.append(secao("Adesivo", fichas({ opcoes: ades.map((x) => ({ v: x.slug, nome: x.nome })), valor: o.adesivo || (ades.find((x) => x.url && x.url === i.modelo) || ades[0]).slug, aoMudar: (v) => { o.adesivo = v; refaz(o); } })));
    if (o.tipo === "apoio" && (M.APOIO[o.apoio].grupo === "fazdeconta" || o.apoio === "letreiro")) corpo.append(secao("Letreiro", campoTexto({ valor: o.texto || "", limite: 24, dica: "O nome na placa", aoMudar: (t) => { if (t) o.texto = t; else delete o.texto; refaz(o); } })));
    corpo.append(...montagemNoEspaco(E, [o]));
    corpo.append(secao("Anotação", campoTexto({ valor: o.nota || "", limite: 300, linhas: 2, dica: "Sai na lista do projeto (o cliente não vê)", aoMudar: (t) => { if (t) o.nota = t; else delete o.nota; E.mudou({ ids: [o.id], posicao: true }); } })), outras([o]));
    return [cabeca(E.nome(o), medidaDe(o) + (i && M.estimativa(i) ? ` · ${M.estimativa(i)} estimada` : "") + (ilus ? " · ilustrativo" : ""), foto), corpo];
  }
  function medidas(o, i) {
    const g = el("div", { class: "aq-grade2" }), fixa = !!i, muda = (c) => (v) => { const de = JSON.parse(JSON.stringify(o)); o[c] = v; E.esticarPeca(o, de); refaz(o); }, lw = E.limites(o, "w"), ld = E.limites(o, "d");
    g.append(campoMedida({ rotulo: "Largura", valor: o.w, min: lw[0], max: lw[1], passo: 0.1, travado: fixa, aoMudar: muda("w") }), campoMedida({ rotulo: "Fundo", valor: o.d, min: ld[0], max: ld[1], passo: 0.1, travado: fixa, aoMudar: muda("d") }));
    if (o.tipo === "area") g.append(campoMedida({ rotulo: "Altura (calculada)", valor: o.h, travado: true, aoMudar: () => {} })); else g.append(campoMedida({ rotulo: "Altura", valor: o.h, min: 0.02, max: 12, passo: 0.05, travado: fixa, aoMudar: muda("h") }));
    if (o.tipo === "area" && (o.blocos || []).length !== 1) { const a = E.catalogo.areas[o.area], m = a.max_principal || a.max; g.append(el("p", { class: "aq-mini", text: `De ${M.metros(a.min[0])} × ${M.metros(a.min[1])} até ${M.metros(m[0])} × ${M.metros(m[1])} m` })); } else if (fixa) g.append(el("p", { class: "aq-mini", text: M.estimativa(i) ? M.sobreAMedida(i) : i && i.conjunto ? "Cada máquina na medida do cadastro, com a passagem entre elas" : "Medida do cadastro do site" }));
    return g;
  }
  function lugar(o) {
    const s = E.sala(), q = M.corpoDe(o), g = el("div", { class: "aq-grade2" }), t = !!o.travado, vai = (c, k) => (v) => { o[c] = Math.round((o[c] + v - k()) * 1000) / 1000; E.mudou({ ids: [o.id], posicao: true }); E.avisa("escolha"); };
    g.append(campoMedida({ rotulo: "Da esquerda", valor: q.x0 - s.x0, min: -5, max: 200, passo: 0.05, travado: t, aoMudar: vai("x", () => M.corpoDe(o).x0 - s.x0) }), campoMedida({ rotulo: "Do fundo", valor: q.z0 - s.z0, min: -5, max: 200, passo: 0.05, travado: t, aoMudar: vai("z", () => M.corpoDe(o).z0 - s.z0) }),
      campoMedida({ rotulo: "Do chão", valor: o.y || 0, min: 0, max: 12, passo: 0.05, travado: t || o.tipo === "area", aoMudar: (v) => { o.y = v; E.mudou({ ids: [o.id], posicao: true }); E.avisa("escolha"); } }), campoMedida({ rotulo: "Giro", valor: Math.round(o.r || 0), min: -360, max: 720, passo: 15, casas: 0, unidade: "°", travado: t, aoMudar: (v) => { o.r = ((v % 360) + 360) % 360; E.mudou({ ids: [o.id], posicao: true }); E.avisa("escolha"); } })); return g;
  }
  /** "Pode ficar em cima de outro": sem isso, tudo procura o lugar livre mais perto. A parede, a porta e o teto valem sempre. */
  function emCima(l) {
    const q = l.filter((o) => o.tipo !== "peca"); if (!q.length) return []; const o = q.length === 1 && l.length === 1 ? q[0] : null, sala = E.sala(), eu = o && o.livre && o.tipo !== "area" && !(o.y > 0) ? M.corpos([o], E.catalogo, sala.pe)[0] : null, base = eu && M.corpos(E.doc.objetos.filter((x) => x !== o && x.tipo !== "peca" && x.h > 0.05), E.catalogo, sala.pe).filter((b) => M.batem(eu, b, true) === "batida").map((b) => b.o).sort((a, b) => b.h - a.h)[0], y = base ? r3((base.y || 0) + base.h) : 0, cabe = base && y + o.h + (o.tipo === "item" ? M.REGRAS.folgaTeto : 0) <= sala.pe;
    return [interruptor({ rotulo: "Pode ficar em cima de outro", sub: "Encosta, cruza ou sobe em outra coisa. Parede, porta e teto continuam valendo.", valor: q.every((x) => x.livre), aoMudar: (v) => { for (const x of q) if (v) x.livre = true; else delete x.livre; E.mudou({ ids: q.map((x) => x.id), posicao: true }); E.avisa("escolha"); } }),
      cabe ? botao({ icone: "bi-layers", texto: `Subir em ${E.nome(base)}`, titulo: `Fica a ${M.metros(y)} m do chão`, desligado: !!o.travado, aoClicar: () => { o.y = y; E.mudou({ ids: [o.id], posicao: true }); E.avisa("escolha"); } }) : null];
  }
  function area(o, a) {
    if (eDeBlocos(o.area)) return blocos(o);
    const s = [], sem = new Set(o.sem || []), partes = partesDe(o.area, o.porte, E.catalogo), chaves = Object.keys(partes);
    s.push(secao("Desenho", el("div", { class: "aq-linha" }, botao({ icone: "bi-shuffle", texto: "Outra versão", titulo: "Outro arranjo, na mesma medida", aoClicar: () => { o.semente = 1 + Math.floor(Math.random() * 99999); refaz(o); } }), o.area === "vila" ? botao({ icone: "bi-symmetry-vertical", texto: "Espelhar", aoClicar: () => { const x = pecasDaArea(o, E.doc.espaco, E.doc.tema); o.lado = -(o.lado || x.lado || 1); refaz(o); } }) : null, botao({ icone: "bi-bricks", texto: "Soltar as peças", titulo: "Cada peça vira um objeto: dá para mover, trocar a cor e tirar uma a uma", aoClicar: () => soltarPecas(o) }))));
    if ((a.portes || []).length) s.push(secao("Porte", fichas({ opcoes: a.portes.map((p) => ({ v: p.chave, nome: p.nome })), valor: o.porte || a.portes.at(-1).chave, aoMudar: (v) => { o.porte = v; delete o.sem; refaz(o); } })));
    if (o.area === "campo") s.push(secao("Esporte", fichas({ opcoes: Object.entries(ESPORTES).map(([v, e]) => ({ v, nome: e.nome, cores: e.piso })), valor: o.esporte || "futebol", aoMudar: (v) => { o.esporte = v; delete o.piso; delete o.piso2; refaz(o); } }), campoMedida({ rotulo: "Altura da tela", valor: typeof o.tela === "number" ? o.tela : 3, min: 1, max: 8, passo: 0.25, aoMudar: (v) => { o.tela = v; refaz(o); } })));
    if (o.area === "vila") s.push(secao("Lojinhas (na ordem que você tocar)", fichas({ varias: true, opcoes: LOJAS_DA_VILA.map((v) => ({ v, nome: NOMES_DAS_LOJAS[v] })), valor: o.lojas || [], aoMudar: (v) => { if (v.length) o.lojas = v; else delete o.lojas; refaz(o); } }), campoTexto({ rotulo: "Nome na placa", valor: o.texto || "", limite: 24, dica: "KIDS PLAY", aoMudar: (t) => { if (t) o.texto = t; else delete o.texto; refaz(o); } })));
    if (chaves.length) s.push(secao("O que tem", ...chaves.map((k) => interruptor({ rotulo: partes[k], valor: !sem.has(k), aoMudar: (v) => { if (v) sem.delete(k); else sem.add(k); if (sem.size) o.sem = [...sem]; else delete o.sem; refaz(o); } }))));
    s.push(...fachada(o), tema(o)); return s;
  }
  /** A fachada: o que veste o brinquedo por fora. Só as que servem na família, na largura e no pé-direito. */
  function fachada(o) {
    const pe = E.sala().pe, l = Object.entries(PELES).filter(([, p]) => p.area.includes(o.area)), cabe = (p) => o.w >= p.minimo.largura - 0.01 && Math.min(pe, o.alto || pe) >= p.minimo.altura - 0.01, serve = l.filter(([k, p]) => cabe(p) || k === o.pele); if (!l.length || (o.blocos || []).length === 1) return [];
    return [secao("Fachada", serve.length ? fichas({ rotulo: "Fachada", opcoes: [{ v: "", nome: "Sem fachada" }, ...serve.map(([v, p]) => ({ v, nome: p.nome, icone: p.icone, titulo: p.sub }))], valor: o.pele || "", aoMudar: (v) => { if (v) o.pele = v; else delete o.pele; refaz(o); } }) : el("p", { class: "aq-mini", text: "A fachada pede pelo menos 2,00 m de largura e 2,50 m de altura." }), PELES[o.pele] ? el("p", { class: "aq-mini", text: `${(vidaDaPele(o.pele) || {}).nome || PELES[o.pele].nome}: ${PELES[o.pele].sub}.` }) : null, PELES[o.pele] ? fichaDe(vidaDaPele(o.pele)) : null)];
  }
  function tema(o) {
    return secao("Tema desta área", fichas({ classe: "aq-fichas--temas", opcoes: [{ v: "", nome: "O do projeto" }, ...Object.entries(TEMAS).map(([v, t]) => ({ v, nome: t.nome, cores: [t.casa.coluna, ...t.casa.pisos.slice(0, 2), t.casa.toboga] }))], valor: o.tema || "", aoMudar: (v) => { if (v) o.tema = v; else delete o.tema; delete o.cor; delete o.pintura; refaz(o); } }));
  }
  /** A peça da vez, sozinha na ficha: o que se muda aqui vale só para ela. */
  function daPeca(o, b) {
    const e = comoElemento(o, b), c = comoChama(o), corpo = el("div", { class: "aq-inspetor-corpo" }, E.partes.botoes(o, b, { ir: irPara }), ...E.partes.ajustes(o, b), el("section", { class: "aq-secao" }, el("h4", { text: E.nome(o) }), el("div", { class: "aq-linha" }, botao({ icone: "bi-bricks", texto: c.montar, classe: "aq-botao--ok", aoClicar: () => E.montar(o.id, b) }), botao({ icone: "bi-bounding-box", texto: `Escolher ${c.inteiro}`, aoClicar: () => E.tocarBloco(null) }))));
    return [cabeca(nomeDoBloco(b), `${M.metros(e.w)} × ${M.metros(e.d)} m · ${c.uma} ${c.do}`, E.partes.foto(b.t, "aq-foto-ficha")), corpo];
  }
  /** O brinquedo montado em peças: a porta do montador, a lista delas e o que falta. */
  function montar(o) {
    const est = pecasDaArea(o, E.doc.espaco, E.doc.tema), c = comoChama(o), lista = o.blocos || [], so = lista.length === 1, conta = new Map(), viz = vizinhosDe(o, E.doc.objetos), sem = E.partes.semEscada(o), solto = sem ? { texto: "O parque está sem a escada de entrada.", conserto: E.partes.bEscada(o) } : doSolto(E, o, () => refaz(o)); for (const b of lista) { const n = nomeDoBloco(b); if (!conta.has(n)) conta.set(n, []); conta.get(n).push(b); }
    const aviso = (t) => el("p", { class: "aq-nota" }, icone("bi-exclamation-triangle"), el("span", { text: t }));
    return [secao("", botao({ icone: "bi-bricks", texto: so ? "Mudar ou aumentar" : c.montar, classe: "aq-botao--ok aq-botao--grande", aoClicar: () => E.montar(o.id) }), ...(so ? [E.partes.ficha(lista[0]), ...E.partes.cor(o, lista[0])] : []), ...(solto ? [aviso(solto.texto), solto.conserto] : []), ...(est.avisos || []).filter((t) => !solto || !/lá em cima|escada/.test(t)).slice(0, 3).map(aviso)),
      so ? null : secao(`Toque numa ${c.uma} para mudar só ela`, el("ul", { class: "aq-lista aq-lista--blocos" }, [...conta].flatMap(([n, l]) => (l[0].t === "camas" ? [[n, l[0], l.length > 1 ? String(l.length) : ""]] : l.map((b, i) => [l.length > 1 ? `${n} ${i + 1}` : n, b, ""]))).map(([n, b, q]) => el("li", {}, el("button", { type: "button", on: { click: () => E.tocarBloco(o, b) } }, el("i", { class: "bi " + BLOCOS[b.t].icone, estilo: { "--cor": BLOCOS[b.t].cor } }), el("span", { text: n }), el("small", { text: q })))))),
      ...(viz.length ? [secao("Encostado", el("p", { class: "aq-mini", text: `${viz.map((v) => E.nome(v)).join(", ")} ${viz.length > 1 ? "estão encostados" : "está encostado"} aqui.` }), botao({ icone: "bi-puzzle", texto: "Juntar num brinquedo só", titulo: "A estrutura passa a ser uma só", aoClicar: () => E.juntarBrinquedos([o.id, ...viz.map((v) => v.id)]) }))] : [])].filter(Boolean);
  }
  function blocos(o) {
    const est = pecasDaArea(o, E.doc.espaco, E.doc.tema), pq = o.area === "parque", mu = o.area === "mundo", ab = eAberta(o.area), nomeado = (t, f) => el("div", { class: "aq-campo" }, el("span", { text: t }), f);
    return [secao("Estrutura", el("div", { class: "aq-grade2" }, campoMedida({ rotulo: pq ? "Altura dos pórticos" : "Altura", valor: o.alto || est.topo, min: pq ? 2.3 : 1.8, max: Math.max(1.8, E.doc.espaco.pe_direito || 4), passo: 0.05, aoMudar: (v) => { o.alto = v; refaz(o); } }), campoMedida({ rotulo: pq ? "Altura do piso" : "Piso de cima", valor: est.andar, min: pq ? 0.4 : 0.9, max: pq ? 1.4 : mu ? Math.max(0.9, r3((o.alto || est.topo) - 1.2)) : 5, passo: 0.05, aoMudar: (v) => { o.andar = v; refaz(o); } })),
      nomeado(pq ? "Em volta" : mu ? "O mar" : "Base", fichas({ rotulo: pq ? "Em volta" : mu ? "O mar" : "Base", valor: o.base || "", opcoes: Object.entries(pq ? VOLTA_DO_PARQUE : mu ? MARES : BASES).map(([v, nome]) => ({ v, nome })), aoMudar: (v) => { if (v) o.base = v; else delete o.base; refaz(o); } })),
      pq ? nomeado("Cor das camas", fichas({ rotulo: "Cor das camas", valor: o.estilo || "", opcoes: Object.entries(ROUPAS_DO_PARQUE).map(([v, nome]) => ({ v, nome })), aoMudar: (v) => { if (v) { o.estilo = v; for (const b of o.blocos || []) delete b.cor; } else delete o.estilo; refaz(o); } })) : null, ab ? null : campoTexto({ rotulo: "Nome na placa", valor: o.texto || "", limite: 24, dica: "LAZER & SPORT", aoMudar: (t) => { if (t) o.texto = t; else delete o.texto; refaz(o); } }),
      el("div", { class: "aq-linha" }, botao({ icone: "bi-symmetry-vertical", texto: "Espelhar", titulo: "Trocar a esquerda com a direita", aoClicar: () => { o.blocos = espelhar(est.blocos, est.nx); refaz(o); } }), botao({ icone: "bi-bricks", texto: "Desmontar em peças", titulo: "Cada tubo, placa e lona passa a se mover sozinho", aoClicar: () => soltarPecas(o) }))), ...fachada(o), tema(o)];
  }
  /** A área vira peças soltas, no mesmo lugar e com as mesmas cores: cada uma se mexe sozinha. */
  async function soltarPecas(o) {
    if (!(await confirmar({ titulo: "Soltar as peças?", texto: "Cada peça vira um objeto que se move e muda de cor sozinho. A área deixa de se ajustar pela medida (dá para desfazer).", confirmar: "Soltar as peças", cancelar: "Deixar inteira" }))) return;
    const e = pecasDaArea(o, E.doc.espaco, E.doc.tema), grupo = M.novoId(), nome = E.nome(o), T = E.libs.T, s = Math.sin(((o.r || 0) * Math.PI) / 180), c = Math.cos(((o.r || 0) * Math.PI) / 180), novas = [], cx = new T.Box3(), t = new T.Vector3();
    if (e.pecas.length + E.doc.objetos.length > 860) { avisar("aviso", "Peças demais", "Este projeto já está perto do limite. Solte as peças num projeto só desta área."); return; }
    for (const pc of e.pecas) { const g = cena.desenharPeca({ ...pc, p: [0, 0, 0], r: 0 }); cx.setFromObject(g).getSize(t); cena.soltar(g); const [x, y, z] = pc.p; novas.push({ id: M.novoId(), tipo: "peca", grupo, nomeGrupo: nome, rotulo: pc.tipo, x: r3(o.x + x * c + z * s), y: r3(y), z: r3(o.z - x * s + z * c), r: ((((o.r || 0) + (pc.r || 0)) % 360) + 360) % 360, w: Math.max(0.02, r3(t.x)), d: Math.max(0.02, r3(t.z)), h: Math.max(0.02, r3(t.y)), peca: { tipo: pc.tipo, d: { ...pc.d }, cor: pc.cor, cor2: pc.cor2, ...(pc.texto ? { texto: pc.texto } : {}) }, ...(o.pintura ? { pintura: { ...o.pintura } } : {}) }); }
    E.doc.objetos = E.doc.objetos.filter((q) => q.id !== o.id).concat(novas); E.sel.clear(); E.mudou({ ids: [o.id, ...novas.map((n) => n.id)] }); E.escolher(novas[0].id); avisar("sucesso", `${novas.length} peças soltas`, "Dois toques numa peça escolhem só ela.");
  }

  /* ------------------------------------------------ as cores: cada material do desenho */
  function cores(o) {
    const g = E.grupos.get(o.id), lista = g ? cena.coresDe(g).filter((c) => c.peso > 0.02).slice(0, 14) : [], caixaC = el("div", { class: "aq-cores" }), linha = el("div", { class: "aq-amostras" }), abaixo = el("div");
    const abrir = (orig) => { corAberta = orig; for (const b of linha.children) b.setAttribute("aria-pressed", String(b.dataset.orig === orig)); abaixo.replaceChildren(paleta({ valor: (o.pintura || {})[orig] || orig, semCor: "A cor original", aoEscolher: (c) => { o.pintura = { ...(o.pintura || {}) }; if (c && c !== orig) o.pintura[orig] = c; else delete o.pintura[orig]; if (!Object.keys(o.pintura).length) delete o.pintura; if (!o.texturas) cena.pintar(E.grupos.get(o.id), o.pintura); palco.pedir(); const b = linha.querySelector(`[data-orig="${orig}"]`); if (b) b.style.background = c || orig; clearTimeout(abrir.t); abrir.t = setTimeout(() => E.mudou({ ids: [o.id], posicao: !o.texturas }), 350); } })); };
    for (const c of lista) linha.append(el("button", { type: "button", class: "aq-cor", dados: { orig: c.orig }, estilo: { background: c.cor }, title: "Trocar esta cor em todo o objeto", "aria-pressed": "false", on: { click: () => abrir(c.orig) } }));
    caixaC.append(linha, abaixo); caixaC.append(el("div", { class: "aq-linha" }, botao({ icone: "bi-stickies", texto: "Adesivos", titulo: "Colar desenho, letreiro ou logotipo nesta peça", aoClicar: () => E.abrirParedes({ alvo: { objeto: o.id, face: "frente" }, aba: "adesivos" }) }), lista.length ? botao({ icone: "bi-grid-3x3", texto: "Textura", titulo: "Madeira, listras, glitter… na cor escolhida", aoClicar: () => E.abrirParedes({ alvo: { objeto: o.id, face: "frente" }, aba: "textura", cor: corAberta || "" }) }) : null)); if (corAberta && lista.some((c) => c.orig === corAberta)) abrir(corAberta); else if (lista.length) abaixo.append(el("p", { class: "aq-mini", text: "Toque numa cor para trocar." }));
    if (o.pintura) caixaC.append(botao({ icone: "bi-arrow-counterclockwise", texto: "Voltar às cores originais", aoClicar: () => { delete o.pintura; delete o.cor; refaz(o); } }));
    return caixaC;
  }

  /* ------------------------------------------------ vários de uma vez */
  function varios(l) {
    const conjunto = l[0].grupo && l.every((o) => o.grupo === l[0].grupo), corpo = el("div", { class: "aq-inspetor-corpo" }, acoes(l), conjunto ? el("p", { class: "aq-nota" }, icone("bi-hand-index-thumb"), el("span", { text: "Andam juntas. Toque mais uma vez numa delas para pegar só ela." })) : null, outras(l));
    const blocosJuntos = !conjunto && l.every((o) => o.tipo === "area" && eDeBlocos(o.area)); if (blocosJuntos) corpo.append(secao("Juntar", botao({ icone: "bi-puzzle", texto: "Juntar num brinquedo só", titulo: "Encoste e alinhe antes: a estrutura passa a ser uma só", classe: "aq-botao--ok", aoClicar: () => E.juntarBrinquedos(l.map((o) => o.id)) })));
    if (conjunto && l[0].tipo !== "peca") corpo.append(el("div", { class: "aq-linha" }, botao({ icone: "bi-node-minus", texto: "Desfazer o conjunto", titulo: "Cada coisa volta a andar sozinha", aoClicar: () => { for (const o of l) { delete o.grupo; delete o.nomeGrupo; } E.mudou({ ids: l.map((o) => o.id), posicao: true }); E.avisa("escolha"); } })));
    if (!conjunto) {
      corpo.append(...alinharNoEspaco(E, l));
      const cima = emCima(l); corpo.append(...(cima.length ? [secao("Espaço", ...cima)] : []), secao("Escolhidos", el("ul", { class: "aq-lista" }, l.slice(0, 40).map((o) => el("li", {}, el("button", { type: "button", on: { click: () => E.escolher(o.id, { focar: true }) } }, el("span", { text: E.nome(o) }), el("small", { text: medidaDe(o) })))))));
    } else corpo.append(...montagemNoEspaco(E, l), el("p", { class: "aq-nota" }, icone("bi-hand-index"), el("span", { text: "O conjunto anda junto. Dois toques numa coisa escolhem só ela." })));
    return [cabeca(conjunto ? l[0].nomeGrupo || "Conjunto de peças" : `${l.length} coisas`, conjunto ? `${l.length} ${l[0].tipo === "peca" ? "peças" : "coisas"}` : "escolhidas juntas", el("span", { class: "aq-figura" }, icone("bi-collection"))), corpo];
  }

  /* ------------------------------------------------ uma parede */
  function parede(i) {
    const s = E.sala(), l = s.lados[i]; if (!l) return []; const amb = ambienteDo(E.doc), esp = E.doc.espaco, corpo = el("div", { class: "aq-inspetor-corpo" });
    const naParede = (f) => { const a = (E.doc.ambiente = E.doc.ambiente || {}); a.paredes = a.paredes || []; while (a.paredes.length <= i) a.paredes.push({}); f(a.paredes[i]); E.mudou({ sala: true }); };
    corpo.append(secao("O que é este lado", fichas({ opcoes: [{ v: "parede", nome: "Parede", icone: "bi-bricks" }, { v: "vidro", nome: "Vidro", icone: "bi-window" }, { v: "aberto", nome: "Aberto", icone: "bi-door-open" }], valor: l.tipo, aoMudar: (v) => { while (esp.arestas.length < esp.contorno.length) esp.arestas.push("parede"); esp.arestas[i] = v; if (v === "aberto") esp.portas = esp.portas.filter((p) => p.aresta !== i); E.mudou({ sala: true }); E.avisa("escolha"); } })));
    corpo.append(secao("Porta", el("div", { class: "aq-linha" }, botao({ icone: "bi-door-open", texto: "Pôr entrada", desligado: l.tipo === "aberto", aoClicar: () => porPorta("entrada") }), botao({ icone: "bi-box-arrow-right", texto: "Pôr saída", desligado: l.tipo === "aberto", aoClicar: () => porPorta("saida") }))));
    function porPorta(tipo) { esp.portas.push({ aresta: i, t: r3(l.L / 2), largura: Math.min(1.8, l.L * 0.6), tipo }); E.mudou({ sala: true }); E.abrirPainel("espaco"); }
    if (l.tipo !== "aberto") corpo.append(botao({ icone: "bi-stickies", texto: "Adesivos e papel de parede", titulo: "Editar esta parede de frente", classe: "aq-botao--ok aq-botao--grande", aoClicar: () => E.abrirParedes({ alvo: { parede: i } }) }));
    if (l.tipo === "parede") corpo.append(secao("Papel de parede", fichas({ opcoes: [...new Set(["", amb.muralDa(i) || "", ...muraisDo(E.doc.tema)])].map((v) => ({ v, nome: MURAIS[v] || v })), valor: amb.muralDa(i) || "", aoMudar: (v) => naParede((p) => { p.mural = v; }) })), secao("Cor", paleta({ valor: amb.corDaParede(i), semCor: "A do tema", aoEscolher: (c) => naParede((p) => { if (c) p.cor = c; else delete p.cor; }) }), botao({ icone: "bi-paint-bucket", texto: "Pintar todas assim", aoClicar: () => { const a = (E.doc.ambiente = E.doc.ambiente || {}), v = a.paredes || [], p = { ...(v[i] || {}), cor: amb.corDaParede(i), mural: amb.muralDa(i) }; delete p.adesivos; a.paredes = esp.contorno.map((_, k) => ({ ...p, ...((v[k] || {}).adesivos ? { adesivos: v[k].adesivos } : {}) })); E.mudou({ sala: true }); } })));
    return [cabeca(primeira(l.tipo === "aberto" ? "lado aberto" : l.tipo) + ` ${i + 1}`, `${M.metros(l.L)} × ${M.metros(s.pe)} m`, el("span", { class: "aq-figura" }, icone("bi-bricks"))), corpo];
  }
}
