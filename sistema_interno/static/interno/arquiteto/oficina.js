/* ======================================================================
   O MONTADOR DE OBJETO (LEIA-ME-V10, "Um Arquiteto só"): a outra metade do
   Montar espaço kids 3D. A janela inteira é do desenho e os painéis
   flutuam por cima, com a mesma cara e os mesmos gestos do editor de
   espaço (arquiteto.css, palco.js, dedos.js, ui.js).

   Este arquivo guarda o objeto aberto e o que mexe direto no 3D: escolher,
   arrastar com o ímã, girar, esticar, desfazer. O resto fala com ele por `E`:
     oficina-paineis.js     Pôr, Organizar, Peças e Objeto
     oficina-inspetor.js    o que está escolhido
     oficina-guardar.js     guardar, o .glb, "Pôr num espaço", ligar ao cadastro
     oficina-maquina.js     o desenho e o painel da máquina
     oficina-pecas.js, alinhar.js   as contas, sem tela

     E.mexer(ids, f, { leve, so })   muda a FORMA: as ligadas acompanham, o que
                                     está em cima sobe ou desce junto e as
                                     arrumações ("Nos 4 cantos") se refazem
     E.andou(ids, op)                depois de mudar só o lugar
     E.por(objetos)  E.tirar(ids)  E.escolher(ids, op)  E.trocarDoc(doc)
     E.pedirToque({ ... })           a ferramenta que espera a pessoa tocar numa peça
     E.ao("mudou" | "escolha" | "painel" | "guardou", f)
   ====================================================================== */
import * as M from "./motor.js";
import * as A from "./alinhar.js";
import * as P from "./oficina-pecas.js";
import { carregarBibliotecas, criarPalco } from "./palco.js";
import { criarCenaDaOficina, ouvirQueda } from "./oficina-cena.js";
import { temaEscuro } from "./casa.js";
import { el, icone, botao, avisar, criarPedido, fichas } from "./ui.js";
import { painelPor, painelOrganizar, painelPecas, painelObjeto } from "./oficina-paineis.js";
import { criarInspetor } from "./oficina-inspetor.js";
import { ligarGuardar } from "./oficina-guardar.js";
import { desenharMaquina } from "./oficina-maquina.js";
import { abrirInicio, abrirAjuda } from "./oficina-inicio.js";
import { criarColecao } from "./colecao.js";
import { criarMontador } from "./montador.js";
import { criarPartes, emModulos } from "./partes.js";
import { planoDeMover } from "./mexer.js";
import { blocoNoPonto, comoElemento } from "./elementos.js";
import { abrirParedes } from "./editor-paredes.js";

const RAD = Math.PI / 180, copiar = (o) => JSON.parse(JSON.stringify(o)), a4 = A.fino, giro360 = (r) => ((r % 360) + 360) % 360, m2 = M.metros;
const PAINEIS = [["por", "bi-plus-square", "Pôr", "Pôr uma peça"], ["organizar", "bi-bounding-box-circles", "Arrumar", "Arrumar as peças"], ["pecas", "bi-list-nested", "Peças", "As peças do objeto"], ["objeto", "bi-box-seam", "Objeto", "O objeto"]];
/** O que muda o desenho da peça; o resto (lugar, nome, ligação) não pede desenho novo. */
const SO_LUGAR = new Set(["x", "y", "z", "r", "id", "nome", "grupo", "nomeGrupo", "liga", "arr", "lugar", "travado", "oculto"]);
const formaDe = (o) => JSON.stringify(o, (k, v) => (SO_LUGAR.has(k) && typeof v !== "object" ? undefined : v));

export async function iniciar(raiz) {
  const dados = JSON.parse(document.getElementById("ofDados").textContent), tela = raiz.querySelector("canvas"), camada = raiz.querySelector(".aq-nomes"), espera = raiz.querySelector(".aq-abrindo"), csrf = raiz.querySelector("[name=csrfmiddlewaretoken]").value;
  let libs; try { libs = await carregarBibliotecas(raiz.dataset); } catch (erro) { espera.replaceChildren(el("strong", { text: "O 3D não abriu." }), el("p", { text: "Confira a internet e recarregue a página." })); throw erro; }
  const { T } = libs, estilo = getComputedStyle(raiz), corDe = (v, p) => estilo.getPropertyValue(v).trim() || p, celular = matchMedia("(max-width: 900px)"), receitas = new Map(Object.entries(dados.criados || {}));
  const palco = criarPalco(tela, libs, { camadaNomes: camada, fundo: corDe("--aq-fundo-3d", "#1b1428"), luzDoChao: "#" + new T.Color(corDe("--aq-luz-3d", "#4a3a6b")).lerp(new T.Color(corDe("--aq-fundo-3d", "#1b1428")), 0.42).getHexString() });
  const ouvintes = {}, grupos = new Map(), sel = new Set(), caixas = new Map(), medidas = new Map();
  const E = {
    raiz, dados, libs, palco, receitas, catalogo: dados.catalogo, sel, grupos, celular, pedir: criarPedido(dados.urls.montar, csrf), csrf, passo: 0.05, montando: () => false, mostra: { medidas: true, grade: true, ima: true }, ladoEscolhido: null,
    ao(n, f) { (ouvintes[n] = ouvintes[n] || []).push(f); }, avisa(n, x) { for (const f of ouvintes[n] || []) f(x); },
    objeto: (id) => E.doc.objetos.find((o) => o.id === id), escolhidos: () => E.doc.objetos.filter((o) => sel.has(o.id)), nome: (o) => P.nomeDaPeca(o, E.catalogo),
    corpo: (o) => ({ id: o.id, x: o.x, y: o.y || 0, z: o.z, r: o.r || 0, w: o.w, d: o.d, h: o.h, ...(caixas.has(o.id) ? { caixa: caixas.get(o.id) } : {}) }), corpos: (vistos = true) => E.doc.objetos.filter((o) => !vistos || !o.oculto).map(E.corpo),
  };
  window.oficina3d = E; // para quem confere pelo console
  const comEspaco = (doc) => ({ ...doc, espaco: M.salaRetangular(24, 24, dados.pe || 6) });
  if (dados.espaco) { const v = P.doEspaco(dados.espaco.objetos); E.ancora = v.ancora; E.doc = comEspaco({ tema: dados.espaco.tema || "selva", arranjos: {}, objetos: v.objetos }); if (dados.espaco.montagem) P.religar(E.doc, dados.espaco.montagem.pecas); } else if ((dados.partida || {}).do_espaco) E.doc = comEspaco({ tema: dados.partida.tema || "selva", arranjos: {}, objetos: P.doEspaco(dados.partida.pecas).objetos }); else E.doc = comEspaco(P.abrir((dados.montagem || dados.partida || {}).pecas || []));
  const cena = E.cena = criarCenaDaOficina(T, { ...libs, receitas, imagens: (id) => ((dados.imagens || []).find((i) => i.id === id) || {}).url, aoMudar: () => palco.pedir(true), aquecer: (g) => palco.aquecer(g) }, (o, op) => E.desenhar(o, op));
  /** A "sala" para a luz e a câmera: o tamanho do que está montado, com folga. */
  E.total = () => { const l = E.corpos(); return l.length ? A.envolve(l) : { x0: -2, x1: 2, y0: 0, y1: 1.5, z0: -2, z1: 2, cx: 0, cy: 0.75, cz: 0, w: 4, h: 1.5, d: 4 }; };
  E.sala = () => { const t = E.total(), f = 1.2, s = { x0: t.x0 - f, x1: t.x1 + f, z0: t.z0 - f, z1: t.z1 + f, pe: Math.max(1.5, t.y1 + 0.3), lados: [], portas: [], obstaculos: [] }; s.contorno = [[s.x0, s.z0], [s.x1, s.z0], [s.x1, s.z1], [s.x0, s.z1]]; return s; };
  E.limites = (o, campo) => { if (o.tipo !== "area") return [0.05, 40]; const a = E.catalogo.areas[o.area] || {}, max = a.max_principal || a.max || [40, 40], min = a.min_elemento || a.min || [0.5, 0.5]; void campo; return [Math.min(...min), Math.max(...max)]; };

  /* ================================================== o desenho */
  const chao = new T.Mesh(new T.PlaneGeometry(1, 1), new T.ShadowMaterial({ opacity: 0.2, polygonOffset: true, polygonOffsetFactor: 2, polygonOffsetUnits: 8 })); chao.rotation.x = -Math.PI / 2; chao.position.y = -0.004; chao.receiveShadow = true; chao.userData.semToque = true; palco.mundo.add(chao);
  const marcas = new T.Group(), guias = new T.Group(), gradeG = new T.Group(); palco.ajudas.add(gradeG, marcas, guias);
  const limpar = (g) => { for (const c of [...g.children]) { c.traverse((m) => { if (m.geometry) m.geometry.dispose(); }); g.remove(c); } };
  let ladoDaGrade = 0;
  function grade() {
    const t = E.total(), L = Math.max(6, Math.ceil((Math.max(Math.abs(t.x0), Math.abs(t.x1), Math.abs(t.z0), Math.abs(t.z1)) + 1.5) * 2 / 2) * 2); chao.scale.set(L * 2.5, L * 2.5, 1); if (L === ladoDaGrade) return; ladoDaGrade = L; limpar(gradeG);
    const forte = new T.Color(corDe("--text-2", "#cfd6e4")), linhas = (passo, op) => { const p = []; for (let v = -L / 2; v <= L / 2 + 1e-6; v += passo) { if (passo < 1 && Math.abs(v - Math.round(v)) < 1e-6) continue; p.push(v, 0, -L / 2, v, 0, L / 2, -L / 2, 0, v, L / 2, 0, v); } const g = new T.BufferGeometry(); g.setAttribute("position", new T.Float32BufferAttribute(p, 3)); const m = new T.LineSegments(g, new T.LineBasicMaterial({ color: forte, transparent: true, opacity: op, depthWrite: false, toneMapped: false })); m.position.y = -0.002; m.userData.semToque = true; m.renderOrder = -1; return m; };
    gradeG.add(linhas(1, 0.2), ...(L <= 16 ? [linhas(0.5, 0.075)] : [])); gradeG.visible = E.mostra.grade;
  }
  const caixa3 = new T.Box3();
  function medir(o, g) {
    if (o.tipo !== "peca" && o.tipo !== "arquivo") { caixas.delete(o.id); return; } const k = formaDe(o); let c = medidas.get(k);
    if (!c || o.tipo === "arquivo") { const p = g.position.clone(), r = g.rotation.y; g.position.set(0, 0, 0); g.rotation.y = 0; g.updateMatrixWorld(true); caixa3.setFromObject(g, o.tipo === "peca"); g.position.copy(p); g.rotation.y = r; g.updateMatrixWorld(true); c = caixa3.isEmpty() ? null : { x0: a4(caixa3.min.x), x1: a4(caixa3.max.x), y0: a4(caixa3.min.y), y1: a4(caixa3.max.y), z0: a4(caixa3.min.z), z1: a4(caixa3.max.z) }; if (c && o.tipo === "peca") { medidas.set(k, c); if (medidas.size > 900) medidas.delete(medidas.keys().next().value); } }
    if (!c) return; caixas.set(o.id, c); const meio = (a, b) => (Math.abs(a + b) < 0.003 ? a4(b - a) : a4(2 * Math.max(Math.abs(a), Math.abs(b)))); o.w = Math.max(0.01, meio(c.x0, c.x1)); o.d = Math.max(0.01, meio(c.z0, c.z1)); o.h = Math.max(0.01, a4(c.y1 - Math.min(0, c.y0)));
  }
  /** A foto num cartão; sem foto (ou com o arquivo perdido), o ícone. */
  E.miniatura = (src, ic) => { const i = icone(ic); if (!src) return i; const f = el("img", { src, alt: "", loading: "lazy" }); f.addEventListener("error", () => f.replaceWith(i), { once: true }); return f; };
  E.fonteDe = (o) => ((dados.biblioteca[{ modulo: "modulos", objeto: "objetos", projeto: "projetos", fabrica: "fabrica", aprendida: "aprendidas" }[o.de]] || []).find((x) => String(x.id) === String(o.ref))) || null;
  const originais = new Map(), roupas = new Map(); cena.aoRenascer(() => { originais.clear(); roupas.clear(); });
  /** O .glb do laboratório, de um brinquedo ou de um projeto: de pé, no meio, com a escala e a cor-tema da peça. */
  function desenharArquivo(o, { aoChegar = null } = {}) {
    const g = new T.Group(); g.userData.id = o.id; const f = E.fonteDe(o), t = (f && f.medidas) || [1, 1, 1], s = o.s || 1, provisorio = new T.Mesh(new T.BoxGeometry((t[1] || 1) * s, (t[0] || 1) * s, (t[2] || 1) * s), new T.MeshStandardMaterial({ color: "#94a3b8", transparent: true, opacity: 0.45 })); provisorio.position.y = ((t[0] || 1) * s) / 2; g.add(provisorio);
    if (f && f.url) g.userData.espera = libs.carregarGlb(f.url).then((gltf) => {
      const c = gltf.scene.clone(true), b = new T.Box3().setFromObject(c), e = new T.Group(); c.traverse((m) => { if (m.isMesh) m.castShadow = m.receiveShadow = true; }); c.position.x -= (b.min.x + b.max.x) / 2; c.position.z -= (b.min.z + b.max.z) / 2; c.position.y -= b.min.y; e.add(c); e.scale.setScalar(s);
      if (o.tema && libs.cores3d) libs.cores3d.vestirObjeto(c, libs.cores3d.temaDeCores("raiz-" + o.tema, o.tema, libs.familias(o.tema)), originais, roupas);
      g.remove(provisorio); provisorio.geometry.dispose(); g.add(e); g.userData.glb = true; if (aoChegar) aoChegar(g);
    }).catch(() => {}); cena.posicionar(g, o); return g;
  }
  /** O desenho de qualquer peça do objeto. `op.cru`: para o .glb, sem juntar as malhas. */
  E.desenhar = (o, op = {}) => (o.tipo === "arquivo" ? desenharArquivo(o, op) : o.tipo === "maquina" ? desenharMaquina(E, o, op) : cena.desenharObjeto(o, E.doc, E.catalogo, op));
  function tirarDaCena(id) { const g = grupos.get(id); if (g) { palco.mundo.remove(g); cena.soltar(g); grupos.delete(id); } }
  function desenharUm(o) {
    const g = E.desenhar(o, { aoChegar: (gr) => { if (grupos.get(o.id) !== gr) return; medir(E.objeto(o.id) || o, gr); marcar(); palco.pedir(true); } }); tirarDaCena(o.id); g.visible = !o.oculto; grupos.set(o.id, g); palco.mundo.add(g); medir(o, g); const forma = formaDe(o); g.userData.forma = forma; return g;
  }
  /** Só o que mudou de forma se desenha de novo; o resto troca de lugar. */
  E.desenharTudo = (forcar = false) => {
    const vivos = new Set(E.doc.objetos.map((o) => o.id)); for (const id of [...grupos.keys()]) if (!vivos.has(id)) { tirarDaCena(id); caixas.delete(id); }
    for (const o of E.doc.objetos) { const g = grupos.get(o.id); if (!g || forcar || g.userData.forma !== formaDe(o)) desenharUm(o); else { g.visible = !o.oculto; cena.posicionar(g, o); } }
    chaoELuz(); marcar(); palco.pedir(true);
  };
  ouvirQueda(palco, { grupos, tirar: tirarDaCena, cena, desenhar: () => E.desenharTudo(true) });
  function chaoELuz() { grade(); palco.iluminar(E.sala(), { escuro: false && temaEscuro(E.doc.tema) }); }
  const posicionar = (ids) => { for (const id of ids) { const o = E.objeto(id), g = grupos.get(id); if (o && g) cena.posicionar(g, o); } };

  /* ================================================== a história */
  const semSala = () => JSON.stringify({ ...E.doc, espaco: 0 });
  let historia = [], onde = 0, salvo = "";
  E.podeVoltar = () => [onde > 0, onde < historia.length - 1]; E.texto = semSala; E.mexido = () => semSala() !== salvo; E.guardou = () => { salvo = semSala(); E.avisa("estado"); };
  function registrar() { P.enxugar(E.doc); const s = semSala(); if (s === historia[onde]) return false; historia.length = onde + 1; historia.push(s); if (historia.length > 120) historia.shift(); onde = historia.length - 1; E.avisa("mudou"); return true; }
  function voltarPara(i) { if (i < 0 || i >= historia.length) return; onde = i; E.doc = comEspaco(JSON.parse(historia[i])); for (const id of [...sel]) if (!E.objeto(id)) sel.delete(id); E.desenharTudo(); E.avisa("mudou"); E.avisa("escolha"); }
  E.desfazer = () => voltarPara(onde - 1); E.refazer = () => voltarPara(onde + 1);
  /** O documento inteiro de uma vez (abrir outro, voltar à forma guardada): vale um passo do desfazer. */
  E.trocarDoc = (doc) => { E.doc = comEspaco(copiar({ tema: "selva", arranjos: {}, ...doc })); sel.clear(); E.desenharTudo(true); registrar(); E.enquadrar(); E.avisa("escolha"); };
  /** O formato que os painéis do editor de espaço usam (adesivos, blocos do brinquedo). */
  E.mudou = ({ ids = [], leve = false, posicao = false } = {}) => { for (const id of ids) { const o = E.objeto(id); if (!o) tirarDaCena(id); else if (posicao && grupos.has(id)) posicionar([id]); else desenharUm(o); } if (!leve) { chaoELuz(); registrar(); } marcar(); palco.pedir(true); };

  /* ================================================== mudar */
  const cima = (id) => A.limites(E.corpo(E.objeto(id))).y1;
  E.mexer = (ids, f, { leve = false, so = false } = {}) => {
    const alvo = [ids].flat().map(E.objeto).filter((o) => o && !o.travado); if (!alvo.length) { if (!leve) avisar("aviso", "A peça está travada", "Destrave para mudar."); return; }
    const todos = new Set(alvo.map((o) => o.id)); if (!so) for (const o of alvo) for (const q of P.ligadas(E.doc, o)) todos.add(q.id);
    const corpos = E.corpos(false), antes = new Map(corpos.map((c) => [c.id, A.limites(c)])), emCima = A.apoiadosEm([...todos], corpos).sort((a, b) => antes.get(a).y0 - antes.get(b).y0), sobe = new Map([...todos].map((id) => [id, cima(id)]));
    for (const o of alvo) { f(o); if (!so) for (const q of P.ligadas(E.doc, o)) P.mesmaForma(o, q); }
    for (const id of todos) { const o = E.objeto(id), g = grupos.get(id); if (!g || g.userData.forma !== formaDe(o)) desenharUm(o); else cena.posicionar(g, o); }
    for (const id of todos) sobe.set(id, cima(id) - sobe.get(id));
    for (const id of emCima) { const c = antes.get(id), pes = [...sobe].filter(([k]) => Math.abs(antes.get(k).y1 - c.y0) < 0.012 && A.limites && antes.get(k).x0 < c.x1 && antes.get(k).x1 > c.x0 && antes.get(k).z0 < c.z1 && antes.get(k).z1 > c.z0).map(([, v]) => v), dy = pes.length ? Math.max(...pes) : 0, o = E.objeto(id); o.y = a4((o.y || 0) + dy); sobe.set(id, dy); }
    const andou = P.refazerArranjos(E.doc, [...todos, ...emCima], E.corpo); posicionar([...todos, ...emCima, ...andou]);
    if (leve) { marcar(); palco.pedir(true); return; } fechar();
  };
  function fechar() { chaoELuz(); marcar(); palco.pedir(true); if (registrar()) E.avisa("escolha"); }
  /** Só o lugar mudou. Quem saiu da arrumação à mão deixa de fazer parte dela; o que está em cima vai junto. */
  E.andou = (ids, { solta = true } = {}) => { const s = new Set(ids); if (solta) for (const id of ids) { const o = E.objeto(id); if (o && o.arr) { const a = E.doc.arranjos[o.arr]; if (!a || !s.has(a.base)) { delete o.arr; delete o.lugar; } } } posicionar([...ids, ...P.refazerArranjos(E.doc, ids, E.corpo)]); fechar(); };
  /** `ids` e tudo o que se apoia só neles: o que se leva junto ao arrastar. */
  E.comOsDeCima = (ids) => [...new Set([...ids, ...A.apoiadosEm(ids, E.corpos(false))])];
  E.mover = (mapa, op) => { const ids = Object.keys(mapa).filter((id) => { const o = E.objeto(id); if (!o || o.travado) return false; Object.assign(o, mapa[id]); return true; }); if (ids.length) E.andou(ids, op); return ids; };
  E.girar = (graus) => { const l = E.escolhidos().filter((o) => !o.travado); if (!l.length) return; const ids = E.comOsDeCima(l.map((o) => o.id)), t = l.length === 1 ? { cx: l[0].x, cz: l[0].z } : A.envolve(l.map(E.corpo)), m = {}; for (const id of ids) m[id] = A.girarEmVolta(E.objeto(id), [t.cx, t.cz], graus); if (l.length === 1 && l[0].arr) m[l[0].id] = { r: giro360((l[0].r || 0) + graus) }; E.mover(m, { solta: l.length > 1 }); };
  E.tirar = (ids) => {
    ids = [ids].flat().filter((id) => E.objeto(id) && !E.objeto(id).travado); if (!ids.length) { avisar("aviso", "Está travada", "Destrave para tirar."); return; } const n = ids.length, nome = n === 1 ? E.nome(E.objeto(ids[0])) : `${n} peças`;
    E.doc.objetos = E.doc.objetos.filter((o) => !ids.includes(o.id)); ids.forEach((id) => sel.delete(id)); E.desenharTudo(); registrar(); E.avisa("escolha"); avisar("info", `${nome}: ${n > 1 ? "saíram" : "saiu"}`, "", { rotulo: "Desfazer", aoClicar: E.desfazer });
  };
  /** Cópias com lugar próprio, sem ligação nem arrumação; os grupos continuam grupos. */
  E.clonar = (l) => { const g = new Map(), liga = new Map(), novo = (m, k) => { if (!m.has(k)) m.set(k, M.novoId()); return m.get(k); }; return l.map((o) => { const n = { ...copiar(o), id: M.novoId() }; delete n.arr; delete n.lugar; delete n.travado; if (n.grupo) n.grupo = novo(g, n.grupo); if (n.liga) n.liga = novo(liga, n.liga); return n; }); };
  E.por = (l, { escolher = true, avisar: diz } = {}) => { l = [l].flat().filter(Boolean); if (!l.length) return []; E.doc.objetos.push(...l); for (const o of l) desenharUm(o); if (escolher) { sel.clear(); for (const o of l) sel.add(o.id); } fechar(); if (escolher) E.avisa("escolha"); if (diz) avisar("sucesso", diz); return l.map((o) => o.id); };
  /** Um conjunto pronto (da coleção, várias peças): num grupo só, no meio quando está vazio, ao lado do que há quando não. */
  E.porConjunto = (l, nome) => { l = E.clonar(l); if (l.length > 1) { const g = M.novoId(); for (const o of l) { o.grupo = g; o.nomeGrupo = nome || o.nomeGrupo || "Conjunto"; } } const vazio = !E.doc.objetos.length, c = A.envolve(l.map((o) => ({ ...o }))), t = E.total(); for (const o of l) { o.x = a4(o.x - c.cx + (vazio ? 0 : t.x1 + 0.4 + c.w / 2)); o.z = a4(o.z - c.cz + (vazio ? 0 : t.cz)); o.y = a4((o.y || 0) - Math.min(0, c.y0)); } const r = E.por(l); E.enquadrar(420); return r; };
  E.duplicar = (quais) => { const l = quais || E.escolhidos(); if (!l.length) return; const t = A.envolve(l.map(E.corpo)), n = E.clonar(l); for (const o of n) o.x = a4(o.x + t.w + 0.1); E.por(n); };
  E.andar = (dx, dy, dz) => { const l = E.escolhidos().filter((o) => !o.travado), ids = dy ? l.map((o) => o.id) : E.comOsDeCima(l.map((o) => o.id)), m = {}; for (const id of ids) { const o = E.objeto(id); m[id] = { x: a4(o.x + dx), y: a4(Math.max(0, (o.y || 0) + dy)), z: a4(o.z + dz) }; } E.mover(m); };

  /* ------------------------------------------------ pôr uma peça nova no melhor lugar */
  /** A peça de baixo que serve de base ao objeto: a maior no chão. */
  E.base = (menos = []) => { const l = E.doc.objetos.filter((o) => !o.oculto && !menos.includes(o.id)).map((o) => [o, A.limites(E.corpo(o))]).filter(([, c]) => c.y0 < 0.3 && c.h < 1.2); return l.length ? l.reduce((m, q) => (q[1].w * q[1].d > m[1].w * m[1].d + 1e-6 ? q : m))[0] : null; };
  E.porNova = (o, { em = null } = {}) => {
    const outros = E.corpos(), g = E.desenhar(o); medir(o, g); cena.soltar(g); const c = E.corpo(o), q = A.limites(c), eTeto = /teto|telhado/i.test(o.nome || "") || ["of_piramide", "telhado", "teto_arco"].includes((o.peca || {}).tipo), base = E.base();
    if (em) { o.x = a4(em[0]); o.z = a4(em[1]); o.y = a4(em[2] ?? 0); }
    else if (!outros.length) { o.x = a4(-q.cx); o.z = a4(-q.cz); o.y = 0; }
    else if (eTeto && base && o.tipo === "peca" && outros.some((k) => A.limites(k).y1 > 1.2)) {
      // o teto cobre o que está montado e assenta no ponto mais alto
      const t = A.envolve(outros), d = o.peca.d; if (d.largura) d.largura = a4(t.w); if (d.profundidade) d.profundidade = a4(t.d); o.x = a4(t.cx); o.z = a4(t.cz); o.y = a4(t.y1); o.r = 0;
    } else {
      const b = base && A.limites(E.corpo(base)), chaoB = b ? b.y1 : 0, livre = (x, z) => { const k = { ...q, x0: x - q.w / 2, x1: x + q.w / 2, z0: z - q.d / 2, z1: z + q.d / 2 }; return !outros.some((p) => { if (base && p.id === base.id) return false; const a = A.limites(p); return a.x0 < k.x1 - 0.01 && a.x1 > k.x0 + 0.01 && a.z0 < k.z1 - 0.01 && a.z1 > k.z0 + 0.01 && a.y0 < chaoB + q.h && a.y1 > chaoB + 0.01; }); };
      let p = null; if (b && q.w <= b.w + 0.01 && q.d <= b.d + 0.01) { const px = Math.max(0.25, Math.min(1, q.w)), pz = Math.max(0.25, Math.min(1, q.d)), l = []; for (let x = 0; x <= (b.w - q.w) / 2 + 1e-6; x += px) for (let z = 0; z <= (b.d - q.d) / 2 + 1e-6; z += pz) for (const [i, k] of [[1, 1], [-1, 1], [1, -1], [-1, -1]]) l.push([b.cx + x * i, b.cz + z * k]); p = l.sort((u, v) => Math.hypot(u[0] - b.cx, u[1] - b.cz) - Math.hypot(v[0] - b.cx, v[1] - b.cz)).slice(0, 900).find(([x, z]) => livre(x, z)); if (p) o.y = chaoB; }
      if (!p) { const t = A.envolve(outros); p = [t.x1 + 0.4 + q.w / 2, t.cz]; o.y = 0; } o.x = a4(p[0] - q.cx); o.z = a4(p[1] - q.cz); if (q.y0 < 0) o.y = a4(o.y - q.y0);
    }
    const veio = !outros.length || !em; const r = E.por(o); if (veio && (outros.length < 3 || !naTela())) E.enquadrar(420); return r;
  };
  const naTela = () => { const t = E.total(), c = palco.cameraAtiva, v = new T.Vector3(); return [[t.x0, t.y0, t.z0], [t.x1, t.y1, t.z1], [t.x0, t.y1, t.z1], [t.x1, t.y1, t.z0]].every((p) => { v.set(...p).project(c); return Math.abs(v.x) < 0.98 && Math.abs(v.y) < 0.98; }); };

  /* ================================================== escolher */
  const doGrupo = (id) => { const o = E.objeto(id); return o && o.grupo ? E.doc.objetos.filter((q) => q.grupo === o.grupo).map((q) => q.id) : [id]; };
  E.escolher = (ids, { soma = false, solta = false, tira = true } = {}) => { if (!soma) sel.clear(); for (const id of [ids].flat().filter(Boolean)) for (const x of solta ? [id] : doGrupo(id)) { if (soma && tira && sel.has(x)) sel.delete(x); else if (E.objeto(x)) sel.add(x); } marcar(); palco.pedir(); E.avisa("escolha"); };
  const mL = (cor, op = 1) => new T.LineBasicMaterial({ color: cor, depthTest: false, transparent: true, opacity: op, toneMapped: false }), mB = (cor, op = 1) => new T.MeshBasicMaterial({ color: cor, depthTest: false, transparent: true, opacity: op, toneMapped: false, side: T.DoubleSide });
  const acento = corDe("--acento", "#ff9238"), verde = corDe("--green", "#3ddc84"), apoioCor = corDe("--apoio", "#5cc8ff"), mSel = mL(acento), mLigada = mL(apoioCor, 0.75), mGuia = mL(verde), mCota = mL(acento, 0.9), mMedir = mL(verde), mA = mB(acento), mA2 = mB("#ffffff"), mAnel = mB(acento, 0.4);
  const contorno = (o, mat) => { const c = A.caixaDe(E.corpo(o)), f = 0.012, g = new T.LineSegments(new T.EdgesGeometry(new T.BoxGeometry(c.x1 - c.x0 + f, c.y1 - c.y0 + f, c.z1 - c.z0 + f)), mat), q = new T.Group(); g.position.set((c.x0 + c.x1) / 2, (c.y0 + c.y1) / 2, (c.z0 + c.z1) / 2); g.renderOrder = 19; g.userData.semToque = true; q.position.set(o.x, o.y || 0, o.z); q.rotation.y = (o.r || 0) * RAD; q.add(g); q.userData.semToque = true; return q; };
  const alca = (x, y, z, dado, t = 1, quadrada = false) => { const g = new T.Group(); g.position.set(x, y, z); g.userData.alca = dado; g.userData.tamanho = t; for (const [r, m, k] of [[0.13, mA2, 21], [0.1, mA, 22]]) { const e = new T.Mesh(quadrada ? new T.BoxGeometry(r * 1.7, r * 1.7, r * 1.7) : new T.SphereGeometry(r, 16, 12), m); e.renderOrder = k; g.add(e); } const alvo = new T.Mesh(new T.SphereGeometry(0.24, 8, 6), new T.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false })); g.add(alvo); return g; };
  const linha = (pts, mat) => { const g = new T.BufferGeometry(); g.setAttribute("position", new T.Float32BufferAttribute(pts.flat(), 3)); const l = new T.LineSegments(g, mat); l.renderOrder = 20; l.userData.semToque = true; return l; };
  const EIXOS = { x: ["largura", "comprimento", "diametro", "raio"], z: ["profundidade", "largura", "espessura", "diametro", "raio"], y: ["altura", "espessura"] };
  /** Qual medida da peça é esta face do desenho: a que tem o mesmo tamanho. Peça inclinada só se mede pelos números. */
  E.medidaDoEixo = (o, eixo) => {
    if (o.tipo === "maquina" || o.tipo === "criado" || o.tipo === "apoio") return { x: "w", y: "h", z: "d" }[eixo]; if (o.tipo === "area") return eixo === "y" ? null : { x: "w", z: "d" }[eixo]; if (o.tipo !== "peca") return null;
    const d = o.peca.d, c = A.caixaDe(E.corpo(o)), t = eixo === "x" ? c.x1 - c.x0 : eixo === "z" ? c.z1 - c.z0 : c.y1 - c.y0; if (d.rx || d.rz || d.sobe) return null; const k = EIXOS[eixo].find((n) => d[n] !== undefined && Math.abs(d[n] * (n === "raio" ? 2 : 1) - t) < 0.06); return k ? "d." + k : null;
  };
  E.lerMedida = (o, k) => (k.startsWith("d.") ? o.peca.d[k.slice(2)] : o[k]); E.porMedida = (o, k, v) => { if (k.startsWith("d.")) { o.peca.d[k.slice(2)] = v; if (k === "d.diametro" && o.peca.d.diametro_cima !== undefined) o.peca.d.diametro_cima = v; } else o[k] = v; };
  let toque = null, medicao = null, pxMarcado = 0;
  function marcar() {
    limpar(marcas); pxMarcado = porPx(); const l = E.escolhidos(), um = l.length === 1 ? l[0] : null, nomes = [], cm = (v) => (v < 1 ? `${String(Math.round(v * 1000) / 10).replace(".", ",")} cm` : `${m2(v)} m`), rot = (texto, p, classe = "aq-rotulo--cota", x = {}) => nomes.push({ texto, p: new T.Vector3(...p), classe, foge: true, ...x });
    if (l.length <= 60) for (const o of l) marcas.add(contorno(o, mSel)); if (um) for (const q of P.ligadas(E.doc, um)) if (!q.oculto) marcas.add(contorno(q, mLigada));
    const cota = (q, a, b, texto, x) => { const [p0, p1] = [a, b].map(([u, y, v]) => { const [X, Z] = A.noMundo(q, u, v); return [X, y, Z]; }); marcas.add(linha([p0, p1], mCota)); rot(texto, [(p0[0] + p1[0]) / 2, (p0[1] + p1[1]) / 2, (p0[2] + p1[2]) / 2], "aq-rotulo--cota aq-rotulo--escolhido", x); };
    if (E.mostra.medidas && l.length && !medicao) {
      const q = um ? E.corpo(um) : { x: 0, y: 0, z: 0, r: 0 }, c = um ? A.caixaDe(q) : A.envolve(l.map(E.corpo)), y = (um ? q.y : 0) + c.y0 + 0.01, f = 0.14, topo = (um ? q.y : 0) + c.y1;
      // de longe, a peça miúda: uma etiqueta só, fora do anel, para não tapar a peça
      const px = porPx(), miuda = Math.max(c.x1 - c.x0, c.z1 - c.z0, palco.modo === "planta" ? 0 : c.y1 - c.y0) < 46 * px, e = um ? A.limites(q) : c;
      if (miuda) rot([...new Set([cm(c.x1 - c.x0), cm(c.z1 - c.z0)])].join(" × ") + ` · alt. ${cm(c.y1 - c.y0)}`, [e.cx, y, e.cz - 88 * px], "aq-rotulo--cota aq-rotulo--escolhido", { forte: true });
      else cota(q, [c.x0, y, c.z1 + f], [c.x1, y, c.z1 + f], cm(c.x1 - c.x0), { forte: true });
      // o poste e a viga: a grossura numa etiqueta só, senão as medidas tapam a peça
      const fina = c.x1 - c.x0 < 0.3 && c.z1 - c.z0 < 0.3 && c.y1 - c.y0 > 0.6; if (!fina && !miuda) cota(q, [c.x1 + f, y, c.z0], [c.x1 + f, y, c.z1], cm(c.z1 - c.z0), { forte: true }); if (!miuda) cota(q, [c.x1 + f, y, c.z1 + f], [c.x1 + f, topo, c.z1 + f], `alt. ${cm(c.y1 - c.y0)}`, { forte: true });
    } else if (E.mostra.medidas && E.doc.objetos.length && !medicao) { const c = E.total(), f = 0.22, w = { x: 0, z: 0, r: 0 }; cota(w, [c.x0, 0.01, c.z1 + f], [c.x1, 0.01, c.z1 + f], cm(c.w)); cota(w, [c.x1 + f, 0.01, c.z0], [c.x1 + f, 0.01, c.z1], cm(c.d)); cota(w, [c.x1 + f, 0.01, c.z1 + f], [c.x1 + f, c.y1, c.z1 + f], `alt. ${cm(c.y1)}`); }
    const parte = um && E.blocoDaVez(um); if (parte) { const q = comoElemento(um, arrasto && arrasto.tipo === "parte" && arrasto.plano ? arrasto.plano.b : parte), h = (um.area === "parque" ? um.andar || 0.95 : 0) + 1.6; marcas.add(contorno({ ...q, y: 0, h }, mSel)); }
    if (um && !um.travado && !toque && !E.montando()) {
      const q = E.corpo(um), c = A.caixaDe(q), L = A.limites(q), R = Math.max(0.22, Math.hypot(L.w, L.d) / 2 + 0.3), y = L.y0 + 0.02, anel = new T.Mesh(new T.RingGeometry(R - 0.02, R + 0.02, 72), mAnel); anel.rotation.x = -Math.PI / 2; anel.position.set(L.cx, y, L.cz); anel.renderOrder = 18; anel.userData.alca = { tipo: "giro", id: um.id, c: [L.cx, L.cz] }; anel.userData.raio = R; marcas.add(anel);
      // peça pequena na tela: as alças se afastam do meio dela, para o dedo ainda pegar a peça
      const longe = (g, px) => { g.userData.casa = { c: [L.cx, L.cz], v: [g.position.x - L.cx, g.position.z - L.cz], px }; return g; }, planta = palco.modo === "planta";
      const s = Math.sin((um.r || 0) * RAD), k = Math.cos((um.r || 0) * RAD); marcas.add(longe(alca(L.cx + s * R, y, L.cz + k * R, { tipo: "giro", id: um.id, c: [L.cx, L.cz] }, 1.1), 66));
      const meioX = (c.x0 + c.x1) / 2, meioZ = (c.z0 + c.z1) / 2, meioY = q.y + (c.y0 + c.y1) / 2, por = (e, lado, u, v) => { const m = E.medidaDoEixo(um, e); if (!m) return; const [X, Z] = A.noMundo(q, u, v); marcas.add(longe(alca(X, Math.min(meioY, L.y0 + 1.2), Z, { tipo: "lado", id: um.id, eixo: e, lado, m }, 0.72, true), 32)); };
      por("x", 1, c.x1, meioZ); por("x", -1, c.x0, meioZ); por("z", 1, meioX, c.z1); por("z", -1, meioX, c.z0);
      const [X, Z] = A.noMundo(q, meioX, meioZ), h = !planta && E.medidaDoEixo(um, "y"); if (h) marcas.add(alca(X, L.y1, Z, { tipo: "alto", id: um.id, m: h }, 0.72, true)); if (!planta) marcas.add(alca(X, L.y1 + (celular.matches ? 0.4 : 0.32) * Math.max(1, palco.vista.distancia / 12), Z, { tipo: "sobe", id: um.id }, 0.9));
    } else if (l.length > 1 && !toque && !E.montando()) { const c = A.envolve(l.map(E.corpo)), R = Math.hypot(c.w, c.d) / 2 + 0.35, anel = new T.Mesh(new T.RingGeometry(R - 0.02, R + 0.02, 72), mAnel); anel.rotation.x = -Math.PI / 2; anel.position.set(c.cx, c.y0 + 0.02, c.cz); anel.renderOrder = 18; anel.userData.alca = { tipo: "giro", c: [c.cx, c.cz] }; marcas.add(anel, alca(c.cx, c.y0 + 0.02, c.cz + R, { tipo: "giro", c: [c.cx, c.cz] }, 1.1), alca(c.cx, c.y1 + 0.35, c.cz, { tipo: "sobe" }, 0.9)); }
    if (toque) for (const p of toque.pontos) marcas.add(alca(p[0], p[1], p[2], { tipo: "nada" }, 0.7));
    if (medicao) { const [a, b] = medicao, m = A.medir(a, b); marcas.add(linha([a, b], mMedir), alca(...a, { tipo: "nada" }, 0.6), alca(...b, { tipo: "nada" }, 0.6)); rot(cm(m.reta), a.map((v, i) => (v + b[i]) / 2), "aq-rotulo--cota aq-rotulo--escolhido", { forte: true, sub: [m.x && `lado ${cm(m.x)}`, m.z && `fundo ${cm(m.z)}`, m.y && `altura ${cm(m.y)}`].filter(Boolean).length > 1 ? [m.x && `lado ${cm(m.x)}`, m.z && `fundo ${cm(m.z)}`, m.y && `altura ${cm(m.y)}`].filter(Boolean).join("\n") : "" }); }
    for (const g of guiasAgora) if (g.vao > 0.004) rot(cm(g.vao), g.meio, "aq-rotulo--cota aq-rotulo--guia");
    palco.porNomes(nomes); escalar(); palco.pedir();
  }
  E.marcar = marcar;
  E.tocarBloco = (o, b) => { E.blocoTocado = o && b ? { id: o.id, b } : null; marcar(); E.avisa("escolha"); };
  E.blocoDaVez = (o) => (E.blocoTocado && E.blocoTocado.id === o.id && (o.blocos || []).includes(E.blocoTocado.b) ? E.blocoTocado.b : null);
  let guiasAgora = [];
  function porGuias(l, y) { limpar(guias); guiasAgora = l; for (const g of l) { const p = g.eixo === "x" ? [[g.em, y, g.de - 0.4], [g.em, y, g.ate + 0.4]] : [[g.de - 0.4, y, g.em], [g.ate + 0.4, y, g.em]]; g.meio = p[0].map((v, i) => (v + p[1][i]) / 2); guias.add(linha(p, mGuia)); } }
  /** As alças têm o mesmo tamanho na tela, de perto ou de longe. */
  function escalar() {
    const c = palco.cameraAtiva, px = porPx(), planta = palco.modo === "planta", v = new T.Vector3(), f = matchMedia("(pointer: coarse)").matches ? 1.3 : 1;
    for (const a of marcas.children) {
      const h = a.userData.casa, r = a.userData.raio; if (r) a.scale.setScalar(Math.max(1, (66 * f * px) / r)); if (h) { const t = Math.hypot(...h.v) || 1, k = Math.max(1, (h.px * f * px) / t); a.position.x = h.c[0] + h.v[0] * k; a.position.z = h.c[1] + h.v[1] * k; }
      if (!a.userData.tamanho) continue;  a.getWorldPosition(v); a.scale.setScalar(a.userData.tamanho * f * (planta ? palco.vista.distancia * 0.032 : Math.max(0.06, v.distanceTo(c.position) * 0.062)));
    }
  }
  palco.ouvir.desenhou = escalar;

  /* ------------------------------------------------ as ferramentas que esperam um toque */
  /** `op`: { texto, quantos (1), ponto: true (vale o ponto; senão, a peça), vazio: true (o chão também serve), aoTocar(lista) }. */
  E.pedirToque = (op) => { medicao = null; toque = op ? { quantos: 1, pontos: [], lista: [], ...op } : null; faixa.hidden = !toque; if (toque) { faixa.firstChild.replaceChildren(icone(op.icone || "bi-hand-index-thumb"), el("span", { text: op.texto })); if (celular.matches) E.abrirPainel(null); } marcar(); };
  const faixa = el("div", { class: "of-faixa", hidden: true, role: "status" }, el("p"), botao({ texto: "Cancelar", aoClicar: () => E.pedirToque(null) })); raiz.append(faixa);
  /** O ponto certo da peça tocada: o canto, o meio da borda ou o meio da face mais perto do dedo. */
  function pontoCerto(e, a) {
    const o = a && E.objeto(a.id); if (!o) { const p = palco.noChao(e, 0); return p ? [a4(p[0]), 0, a4(p[1])] : null; } const q = E.corpo(o), c = A.caixaDe(q), v = new T.Vector3(), r = tela.getBoundingClientRect(); let m = null;
    for (const i of [c.x0, (c.x0 + c.x1) / 2, c.x1]) for (const j of [c.y0, (c.y0 + c.y1) / 2, c.y1]) for (const k of [c.z0, (c.z0 + c.z1) / 2, c.z1]) { const [X, Z] = A.noMundo(q, i, k), p = [a4(X), a4(q.y + j), a4(Z)]; v.set(...p).project(palco.cameraAtiva); const d = Math.hypot(((v.x + 1) / 2) * r.width + r.left - e.clientX, ((1 - v.y) / 2) * r.height + r.top - e.clientY); if (d < (e.pointerType === "mouse" ? 26 : 40) && (!m || d < m.d)) m = { d, p }; }
    return m ? m.p : [a.ponto.x, a.ponto.y, a.ponto.z].map(a4);
  }
  function tocou(e) {
    const a = palco.acertar(e, { so: [palco.mundo] }), o = a && E.objeto(a.id); if (!o && !toque.vazio) return; toque.lista.push(toque.ponto ? { o, p: pontoCerto(e, a) } : o); if (toque.ponto) toque.pontos.push(toque.lista.at(-1).p);
    if (toque.lista.length < toque.quantos) { if (toque.depois) faixa.firstChild.lastChild.textContent = toque.depois; marcar(); return; } const t = toque; toque = null; faixa.hidden = true; marcar(); t.aoTocar(t.lista);
  }
  E.medirDoisPontos = () => E.pedirToque({ texto: "Medir: toque no primeiro ponto. Perto de um canto, ele gruda.", depois: "Agora o segundo ponto.", icone: "bi-rulers", quantos: 2, ponto: true, vazio: true, aoTocar: ([a, b]) => { medicao = [a.p, b.p]; marcar(); } });

  /* ================================================== arrastar, girar, esticar */
  let arrasto = null, desenhouEm = 0; E.varias = false; const quadro = el("div", { class: "of-quadro", hidden: true }); raiz.append(quadro);
  const inteiro = (doc) => JSON.parse(doc), refaz = (de) => { E.doc.objetos = inteiro(de); };
  /** O dedo em cima (ou quase) da peça miúda que já está escolhida pega ela, e não a base que está debaixo. */
  function pertoDoEscolhido(e, folga) {
    if (sel.size !== 1) return null; const o = E.escolhidos()[0], r = tela.getBoundingClientRect(), v = new T.Vector3(), c = o && !o.oculto && A.limites(E.corpo(o)); if (!c) return null; const b = [1e9, 1e9, -1e9, -1e9];
    for (const x of [c.x0, c.x1]) for (const y of [c.y0, c.y1]) for (const z of [c.z0, c.z1]) { v.set(x, y, z).project(palco.cameraAtiva); const X = ((v.x + 1) / 2) * r.width + r.left, Y = ((1 - v.y) / 2) * r.height + r.top; b[0] = Math.min(b[0], X); b[1] = Math.min(b[1], Y); b[2] = Math.max(b[2], X); b[3] = Math.max(b[3], Y); }
    if (Math.min(b[2] - b[0], b[3] - b[1]) > folga * 1.6 || Math.max(b[2] - b[0], b[3] - b[1]) > folga * 6) return null; const fora = Math.hypot(Math.max(b[0] - e.clientX, 0, e.clientX - b[2]), Math.max(b[1] - e.clientY, 0, e.clientY - b[3])); if (fora > folga * 0.75) return null;
    const a = palco.acertar(e); if (a && (a.alca || a.id === o.id)) return a; const p = palco.noChao(e, c.y1) || [c.cx, c.cz]; return { id: o.id, ponto: new T.Vector3(p[0], c.y1, p[1]) };
  }
  // com o montador aberto o 3D é dele: a mão pega a atração (ou a parte do brinquedão), e não o brinquedo inteiro
  const parteEm = (a) => { const o = a && a.id && a.id === montador.id && a.ponto && E.objeto(a.id), b = o && blocoNoPonto(o, [a.ponto.x, a.ponto.y, a.ponto.z]); return b ? { o, b } : null; };
  palco.ouvir.inicio = (e, op = {}) => {
    if (montador.aberto) { const a = palco.acertar(e, { so: [palco.mundo] }), q = parteEm(a); if (!q || q.o.travado) return false; if (op.toque && !op.segurou) return "segure"; const ini = palco.noChao(e, a.ponto.y); if (!ini) return false; if (op.segurou) E.tocarBloco(q.o, q.b); arrasto = { tipo: "parte", ...q, y: a.ponto.y, m0: emModulos(q.o, ...ini), plano: null, mexeu: false }; tela.style.cursor = "grabbing"; return true; }
    if (toque) return false; if (medicao) { medicao = null; marcar(); } const espera = op.toque && !op.segurou, a = pertoDoEscolhido(e, op.toque ? 30 : 16) || palco.acertar(e), veio = () => JSON.stringify(E.doc.objetos);
    if (!a || (!a.id && !a.alca)) { if (!((e.shiftKey && !op.toque) || E.varias)) return false; arrasto = { tipo: "quadro", x: e.clientX, y: e.clientY }; return true; }
    if (a.alca) { if (a.alca.tipo === "nada") return false; const o = a.alca.id && E.objeto(a.alca.id); arrasto = { ...a.alca, de: veio(), o0: o && copiar(o), y0: e.clientY, ini: palco.noChao(e, a.ponto.y), alt: a.ponto.y, mexeu: false }; tela.style.cursor = "grabbing"; return true; }
    const o = E.objeto(a.id); if (!o) return false; if (espera) return "segure"; if (!sel.has(a.id)) { if (op.toque) { E.escolher(a.id, { soma: sel.size > 0 }); arrasto = { tipo: "nada" }; return true; } if (palco.modo !== "planta") return false; E.escolher(a.id); }
    if (E.escolhidos().some((q) => q.travado)) return false; let ids = [...sel];
    if (e.ctrlKey || e.metaKey) { const n = E.clonar(E.escolhidos()); E.doc.objetos.push(...n); for (const q of n) desenharUm(q); sel.clear(); for (const q of n) sel.add(q.id); ids = n.map((q) => q.id); marcar(); } else ids = E.comOsDeCima(ids);
    const deFrente = palco.modo === "volta" && palco.vista.inclinacao < 0.24, g = palco.vista.giro, plano = deFrente ? { n: [Math.sin(g), Math.cos(g)], a: [a.ponto.x, a.ponto.z] } : null, ini = plano ? palco.noLado(e, plano) : palco.noChao(e, a.ponto.y); if (!ini) return false;
    const c = A.envolve(E.escolhidos().map(E.corpo)), corpos = E.corpos().filter((q) => !ids.includes(q.id)), so = [...sel].map((id) => E.corpo(E.objeto(id))), y = c.y0; arrasto = { tipo: "mover", ids, ini, plano, y: a.ponto.y, c, outros: corpos, apoiado: Math.abs(y - A.apoio({ id: "", x: 0, z: 0, r: 0, y: 0, caixa: c }, corpos, y + 0.01)) < 0.012, de: ids.map((id) => { const q = E.objeto(id); return { id, x: q.x, y: q.y || 0, z: q.z }; }), mexeu: false }; void so; tela.style.cursor = "grabbing"; return true;
  };
  function porPx() { return (palco.modo === "planta" ? (palco.vista.distancia * 0.36) / tela.clientHeight : (palco.vista.distancia * 2 * Math.tan(20 * RAD)) / tela.clientHeight); }
  palco.ouvir.mover = (e, andou) => {
    const a = arrasto; if (!a || a.tipo === "nada") return; if (a.tipo === "quadro") { const r = raiz.getBoundingClientRect(), x = Math.min(a.x, e.clientX), y = Math.min(a.y, e.clientY); a.x2 = e.clientX; a.y2 = e.clientY; quadro.hidden = false; Object.assign(quadro.style, { left: `${x - r.left}px`, top: `${y - r.top}px`, width: `${Math.abs(e.clientX - a.x)}px`, height: `${Math.abs(e.clientY - a.y)}px` }); return; }
    if (!a.mexeu && andou < 5) return; a.mexeu = true; if (a.tipo === "parte") { const p = palco.noChao(e, a.y); if (!p) return; const m = emModulos(a.o, ...p); if (E.blocoDaVez(a.o) !== a.b) E.tocarBloco(a.o, a.b); a.plano = planoDeMover(a.o, a.b, a.b.x + m[0] - a.m0[0], a.b.z + m[1] - a.m0[1]); montador.preve(a.plano); marcar(); return; } const solto = e.altKey || !E.mostra.ima, passo = e.altKey ? 0.001 : E.passo || 0.001, no = (v) => Math.round(v / passo) * passo, raio = Math.min(0.5, Math.max(0.02, porPx() * 11));
    if (a.tipo === "mover") {
      const p = a.plano ? palco.noLado(e, a.plano) : palco.noChao(e, a.y); if (!p) return; let dx = a.plano ? p[0] - a.ini[0] : p[0] - a.ini[0], dz = a.plano ? p[2] - a.ini[2] : p[1] - a.ini[1], dy = a.plano ? p[1] - a.ini[1] : 0; if (e.shiftKey && !a.plano) { if (Math.abs(dx) > Math.abs(dz)) dz = 0; else dx = 0; }
      // o passo da grade vale para a borda da peça; o ímã, por cima dele, gruda na outra peça
      const c = a.c; dx = no(c.x0 + dx) - c.x0; dz = no(c.z0 + dz) - c.z0; let l = [];
      if (!solto) { const q = { id: "", ...c, x0: c.x0 + dx, x1: c.x1 + dx, cx: c.cx + dx, z0: c.z0 + dz, z1: c.z1 + dz, cz: c.cz + dz }, g = A.ima(q, a.outros, { raio }); dx += g.dx; dz += g.dz; l = g.guias; }
      if (!a.plano && a.apoiado) { const novo = A.apoio({ id: "", x: dx, z: dz, r: 0, y: 0, caixa: { ...c, y0: 0, y1: c.h } }, a.outros, c.y0 + 0.62); dy = novo - c.y0; } else if (a.plano) { dy = no(c.y0 + dy) - c.y0; if (!solto) { let m = null; for (const q of a.outros) { const k = A.limites(q); for (const v of [k.y1 - c.y0, k.y0 - c.y1, k.y1 - c.y1]) if (Math.abs(v - dy) < raio && (!m || Math.abs(v - dy) < Math.abs(m - dy))) m = v; } if (m !== null) dy = m; } if (c.y0 + dy < 0) dy = -c.y0; }
      for (const q of a.de) { const o = E.objeto(q.id); o.x = a4(q.x + dx); o.y = a4(q.y + dy); o.z = a4(q.z + dz); cena.posicionar(grupos.get(q.id), o); } porGuias(l, c.y0 + dy + 0.015); marcar(); palco.pedir(true); return;
    }
    if (a.tipo === "giro") { const p = palco.noChao(e, a.alt); if (!p) return; const ang = (q) => Math.atan2(q[0] - a.c[0], q[1] - a.c[1]) / RAD; let g = ang(p) - ang(a.ini); refaz(a.de); if (a.id && !e.altKey) { const alvo = Math.round((a.o0.r + g) / 15) * 15; g = alvo - a.o0.r; } else g = Math.round(g / (e.altKey ? 1 : 15)) * (e.altKey ? 1 : 15); const ids = E.comOsDeCima([...sel]); for (const id of ids) { const o = E.objeto(id); Object.assign(o, a.id && o.arr ? { r: giro360(o.r + g) } : A.girarEmVolta(o, a.id ? [a.o0.x, a.o0.z] : a.c, g)); } a.ids = ids; posicionar(ids); marcar(); palco.pedir(true); return; }
    if (a.tipo === "sobe") { let dy = (a.y0 - e.clientY) * porPx() * (palco.modo === "planta" ? 0 : 1); refaz(a.de); const ids = [...sel], c = A.envolve(ids.map((id) => E.corpo(E.objeto(id)))), outros = E.corpos().filter((q) => !ids.includes(q.id)); dy = no(c.y0 + dy) - c.y0; if (!solto) { let m = null; for (const q of outros) { const k = A.limites(q); for (const v of [k.y1 - c.y0, k.y0 - c.y1]) if (Math.abs(v - dy) < raio * 1.4 && (!m || Math.abs(v - dy) < Math.abs(m - dy))) m = v; } if (m !== null) dy = m; } dy = Math.max(-c.y0, dy); for (const id of ids) { const o = E.objeto(id); o.y = a4((o.y || 0) + dy); } a.ids = ids; a.altura = true; posicionar(ids); marcar(); palco.pedir(true); return; }
    if (a.tipo === "lado" || a.tipo === "alto") {
      const t = performance.now(), pesado = a.o0.tipo === "area" || a.o0.tipo === "maquina"; if (pesado && t - desenhouEm < 120) return; desenhouEm = t; const velho = E.lerMedida(a.o0, a.m), dobro = a.m === "d.raio" ? 2 : 1; let novo;
      if (a.tipo === "alto") novo = velho + (a.y0 - e.clientY) * porPx() / Math.max(0.35, Math.cos(palco.vista.inclinacao)); else { const p = palco.noChao(e, a.alt); if (!p) return; const [u, v] = A.noQuadro(a.o0, p[0], p[1]), [u0, v0] = A.noQuadro(a.o0, a.ini[0], a.ini[1]); novo = velho * dobro + a.lado * (a.eixo === "x" ? u - u0 : v - v0); if (!solto) { const c = A.caixaDe(E.corpo(a.o0)), b = a.eixo === "x" ? (a.lado > 0 ? c.x1 : c.x0) : a.lado > 0 ? c.z1 : c.z0, borda = b + a.lado * (novo - velho * dobro), [X, Z] = A.noMundo(a.o0, a.eixo === "x" ? borda : 0, a.eixo === "x" ? 0 : borda); let m = null; for (const q of E.corpos()) { if (q.id === a.id) continue; const k = A.limites(q, a.o0), l = a.eixo === "x" ? [k.x0, k.x1] : [k.z0, k.z1]; for (const x of l) if (Math.abs(x - borda) < raio && (!m || Math.abs(x - borda) < Math.abs(m - borda))) m = x; } void X; void Z; if (m !== null) novo += a.lado * (m - borda); else novo = no(novo); } }
      if (a.tipo === "alto") { novo = no(novo); if (!solto) { const c = A.limites(E.corpo(a.o0)); for (const q of E.corpos()) if (q.id !== a.id) { const k = A.limites(q); for (const v of [k.y1, k.y0]) if (Math.abs(v - (c.y0 + novo)) < raio) novo = v - c.y0; } } }
      const lim = a.m.startsWith("d.") ? P.MEDIDAS[a.m.slice(2)] || { min: 0.01, max: 40 } : { min: E.limites(a.o0, a.m)[0], max: E.limites(a.o0, a.m)[1] }; novo = a4(Math.min(lim.max, Math.max(Math.max(0.02, lim.min), novo / dobro))); refaz(a.de); for (const id of [a.id, ...P.ligadas(E.doc, a.o0).map((q) => q.id)]) { const g = grupos.get(id); if (g) g.userData.forma = ""; }
      E.mexer([a.id], (o) => { E.porMedida(o, a.m, novo); if (a.tipo === "lado" && !o.arr) { const k = (a.lado * (novo - velho) * dobro) / 2, [x, z] = A.noMundo(a.o0, a.eixo === "x" ? k : 0, a.eixo === "z" ? k : 0); o.x = a4(x); o.z = a4(z); } }, { leve: true });
    }
  };
  palco.ouvir.fim = (e, cancelou) => {
    const a = arrasto; arrasto = null; tela.style.cursor = ""; porGuias([], 0); if (!a || a.tipo === "nada") return;
    if (a.tipo === "quadro") { quadro.hidden = true; if (a.x2 === undefined) return; const r = tela.getBoundingClientRect(), v = new T.Vector3(), x0 = Math.min(a.x, a.x2), x1 = Math.max(a.x, a.x2), y0 = Math.min(a.y, a.y2), y1 = Math.max(a.y, a.y2), dentro = E.doc.objetos.filter((o) => { if (o.oculto) return false; const c = A.limites(E.corpo(o)); v.set(c.cx, c.cy, c.cz).project(palco.cameraAtiva); const x = ((v.x + 1) / 2) * r.width + r.left, y = ((1 - v.y) / 2) * r.height + r.top; return x > x0 && x < x1 && y > y0 && y < y1; }); E.escolher(dentro.map((o) => o.id), { soma: e.shiftKey && sel.size > 0, tira: false }); return; }
    if (a.tipo === "parte") { if (!a.mexeu) return; if (!cancelou && a.plano) E.partes.fazer(a.o, a.plano); else { montador.preve(null); marcar(); if (!cancelou) avisar("aviso", "Não coube ali", "Voltou para onde estava."); } return; }
    if (cancelou) { voltarPara(onde); return; } if (!a.mexeu) { marcar(); return; }
    if (a.tipo === "mover") E.andou(a.ids); else if (a.tipo === "giro") E.andou(a.ids || [...sel], { solta: !a.id }); else if (a.tipo === "sobe") E.andou(a.ids); else fechar(); E.avisa("escolha");
  };
  let solo = false;
  palco.ouvir.clique = (e) => {
    if (toque) { tocou(e); return; } if (medicao) { medicao = null; marcar(); } let a = palco.acertar(e); if (a && a.alca) a = palco.acertar(e, { so: [palco.mundo] }); if (!a || !a.id) { solo = false; if (!E.varias) E.escolher([]); return; }
    if (montador.aberto) { const q = parteEm(a); if (q) E.tocarBloco(q.o, E.blocoDaVez(q.o) === q.b ? null : q.b); return; }
    const soma = E.varias || e.shiftKey || e.ctrlKey || e.metaKey; E.escolher(a.id, { soma, solta: solo });
  };
  palco.ouvir.duplo = (e) => { if (montador.aberto) return; const a = palco.acertar(e, { so: [palco.mundo] }); if (!a || !a.id) { E.enquadrar(); return; } const o = E.objeto(a.id); if (o && o.grupo && sel.size > 1) { solo = true; E.escolher(a.id, { solta: true }); avisar("info", "Só esta peça do grupo", "Toque no vazio para voltar ao grupo."); return; } E.escolher(a.id); E.enquadrar(520, [a.id]); };
  palco.ouvir.sobre = (e) => { const a = palco.acertar(e); tela.style.cursor = toque ? "crosshair" : a && a.alca ? "grab" : a && a.id ? (sel.has(a.id) || palco.modo === "planta" ? "move" : "pointer") : ""; };
  let mexeuNaVista = false; palco.ouvir.camera = () => { mexeuNaVista = true; if (sel.size && !arrasto && Math.abs(porPx() / pxMarcado - 1) > 0.12) marcar(); if (vistas) for (const b of vistas.children) b.setAttribute("aria-pressed", String(b === vistas.children[1] && palco.modo === "planta")); }; tela.addEventListener("wheel", () => { mexeuNaVista = true; }, { passive: true });
  /** Do cartão para o desenho, segurando (no mouse): `fazer()` devolve a peça. */
  E.arrastarNovo = (e, fazer, aoSoltar = () => {}) => {
    if (e.button !== 0 || e.pointerType === "touch") return; const x0 = e.clientX, y0 = e.clientY; let ids = null, saiu = false;
    const anda = (ev) => {
      if (!saiu && Math.hypot(ev.clientX - x0, ev.clientY - y0) < 9) return; saiu = true; document.body.style.cursor = "grabbing";
      if (!ids) { if (document.elementFromPoint(ev.clientX, ev.clientY) !== tela) return; const p = palco.noChao(ev, 0), l = p && [fazer()].flat().filter(Boolean); if (!l || !l.length) return; for (const o of l) { o.x = a4((o.x || 0) + p[0]); o.z = a4((o.z || 0) + p[1]); } E.doc.objetos.push(...l); for (const o of l) desenharUm(o); ids = l.map((o) => o.id); sel.clear(); for (const id of ids) sel.add(id); const c = A.envolve(l.map(E.corpo)); arrasto = { tipo: "mover", ids, ini: p, y: 0, c, outros: E.corpos().filter((q) => !ids.includes(q.id)), apoiado: true, de: l.map((o) => ({ id: o.id, x: o.x, y: o.y || 0, z: o.z })), mexeu: true }; arrasto.c = { ...c }; }
      palco.ouvir.mover(ev, 99);
    };
    const solta = (ev) => { for (const [n, f] of [["pointermove", anda], ["pointerup", solta], ["pointercancel", solta]]) window.removeEventListener(n, f); document.body.style.cursor = ""; if (ids) palco.ouvir.fim(ev, false); aoSoltar(saiu, ids); };
    for (const [n, f] of [["pointermove", anda], ["pointerup", solta], ["pointercancel", solta]]) window.addEventListener(n, f);
  };

  /* ================================================== a vista */
  /** Enquadra o objeto todo, ou só `ids`. `vista`: { giro, inclinacao }. */
  E.enquadrar = (ms = 520, ids = null, vista = {}) => {
    mexeuNaVista = !!ids; const c = ids ? A.envolve(ids.map((id) => E.corpo(E.objeto(id)))) : E.total(), alvo = new T.Vector3(c.cx, (c.y0 + c.y1) / 2, c.cz), giro = vista.giro ?? palco.vista.giro, inc = vista.inclinacao ?? Math.max(0.02, palco.vista.inclinacao), pontos = [];
    if (palco.modo === "planta") { const s = E.sala(); palco.mostrarTudo(ids ? { ...s, x0: c.x0 - 0.3, x1: c.x1 + 0.3, z0: c.z0 - 0.3, z1: c.z1 + 0.3 } : s, ms); return; }
    { const v = palco.vista, de = { giro: v.giro, inclinacao: v.inclinacao, distancia: v.distancia }, onde = v.alvo.clone(); palco.mostrarTudo(E.sala(), 0); Object.assign(v, de); v.alvo.copy(onde); } // só para a câmera poder andar até onde o objeto vai
    for (const x of [c.x0, c.x1]) for (const y of [c.y0, c.y1]) for (const z of [c.z0, c.z1]) pontos.push([x, y, z]); palco.irPara({ alvo, giro, inclinacao: inc, distancia: Math.max(1.1, palco.distanciaPara(pontos, alvo, giro, inc, celular.matches ? 1.16 : 1.22)) }, ms);
  };
  E.vista = (v) => { palco.mudarModo(v === "cima" ? "planta" : "volta"); E.enquadrar(520, null, { "3d": { giro: 0.62, inclinacao: 0.5 }, frente: { giro: 0, inclinacao: 0.06 }, lado: { giro: Math.PI / 2, inclinacao: 0.06 }, cima: {} }[v]); [...vistas.children].forEach((b, i) => b.setAttribute("aria-pressed", String(["3d", "cima", "frente", "lado"][i] === v))); marcar(); };

  /* ================================================== a tela */
  const topo = raiz.querySelector(".aq-topo"), trilho = raiz.querySelector(".aq-trilho"), caixaPainel = raiz.querySelector(".aq-painel"), caixaInspetor = raiz.querySelector(".aq-inspetor"), barra = raiz.querySelector(".aq-barra");
  let painel = null, vistas = null; const fabricas = { por: painelPor, organizar: painelOrganizar, pecas: painelPecas, objeto: painelObjeto }, feitos = {};
  for (const [k, ic, nome] of PAINEIS) trilho.append(el("button", { type: "button", dados: { painel: k }, "aria-pressed": "false", title: nome, on: { click: () => E.abrirPainel(painel === k ? null : k) } }, icone(ic), el("span", { text: nome })));
  const bMedir = el("button", { type: "button", title: "Medir entre dois pontos (M)", on: { click: () => (toque ? E.pedirToque(null) : E.medirDoisPontos()) } }, icone("bi-rulers"), el("span", { text: "Medir" })); trilho.append(bMedir);
  const inspetor = criarInspetor(E, caixaInspetor); E.inspetor = inspetor;
  E.abrirPainel = (k, x) => {
    painel = k; for (const b of trilho.children) if (b.dataset.painel) b.setAttribute("aria-pressed", String(b.dataset.painel === k)); caixaPainel.hidden = !k;
    if (k) { if (!feitos[k]) { feitos[k] = el("div", { class: "aq-painel-corpo" }); feitos[k].abriu = fabricas[k](E, feitos[k]); } const [, ic, , titulo] = PAINEIS.find((p) => p[0] === k); caixaPainel.replaceChildren(el("header", {}, icone(ic), el("h3", { text: titulo }), botao({ icone: "bi-x-lg", titulo: "Fechar o painel", classe: "aq-botao--icone", aoClicar: () => E.abrirPainel(null) })), feitos[k]); if (feitos[k].abriu) feitos[k].abriu(x); if (celular.matches) caixaInspetor.classList.remove("aq-aberto"); }
    if (sel.size) inspetor(); ajeitar(); E.avisa("painel", k);
  };
  Object.defineProperty(E, "painel", { get: () => painel });
  E.arrumarMargens = () => { const cel = celular.matches, insp = !caixaInspetor.hidden; if (raiz.classList.contains("aq-montando")) { palco.margens(montador.margens()); return; } if (cel) palco.margens({ esq: 0, dir: 0, topo: Math.max(60, topo.offsetHeight + 8), baixo: painel ? Math.round(raiz.clientHeight * 0.48) : insp && caixaInspetor.classList.contains("aq-aberto") ? Math.round(raiz.clientHeight * 0.48) : insp ? 176 : 118 }); else palco.margens({ esq: painel ? 416 : 84, dir: insp && !caixaInspetor.classList.contains("of-recolhido") ? 316 : 8, topo: 64, baixo: 64 }); };
  const ajeitar = () => { E.arrumarMargens(); if (!mexeuNaVista) E.enquadrar(380); else palco.pedir(); }; E.ajeitar = ajeitar; celular.addEventListener("change", ajeitar);
  E.ao("escolha", () => { const antes = caixaInspetor.hidden; caixaInspetor.hidden = !sel.size; if (sel.size) { inspetor(); if (celular.matches && painel) E.abrirPainel(null); } else caixaInspetor.classList.remove("aq-aberto"); if (antes !== caixaInspetor.hidden) ajeitar(); });
  palco.cobertos.add(() => (caixaInspetor.hidden ? null : caixaInspetor)); palco.cobertos.add(() => (caixaPainel.hidden ? null : caixaPainel)); palco.cobertos.add(() => barra); palco.cobertos.add(() => trilho); for (const q of raiz.querySelectorAll(".aq-topo > *")) palco.cobertos.add(() => q);
  /* a barra de baixo: desfazer, as vistas, o ímã e o que aparece */
  const ic = (i, titulo, f, x = {}) => botao({ icone: i, titulo, classe: "aq-botao--icone " + (x.classe || ""), ligado: x.ligado, aoClicar: f }), bDesfaz = ic("bi-arrow-counterclockwise", "Desfazer (Ctrl+Z)", E.desfazer), bRefaz = ic("bi-arrow-clockwise", "Refazer (Ctrl+Y)", E.refazer);
  vistas = fichas({ classe: "aq-modos of-vistas", rotulo: "Vista", valor: "3d", opcoes: [{ v: "3d", nome: "3D", icone: "bi-box" }, { v: "cima", nome: "Cima", icone: "bi-grid-1x2" }, { v: "frente", nome: "Frente", icone: "bi-square" }, { v: "lado", nome: "Lado", icone: "bi-layout-sidebar-inset-reverse" }], aoMudar: (v) => E.vista(v) });
  const zoom = (k) => { mexeuNaVista = true; palco.irPara({ distancia: palco.vista.distancia * k }, 220); }, liga = (b, k) => { E.mostra[k] = !E.mostra[k]; b.setAttribute("aria-pressed", String(E.mostra[k])); };
  const bIma = ic("bi-magnet", "Ímã: gruda nas bordas, nos cantos e nos meios (I). Alt solta.", () => { liga(bIma, "ima"); }, { ligado: true }), bVarias = ic("bi-ui-checks-grid", "Escolher várias: toque em cada uma, ou passe um quadro por cima", () => { E.varias = !E.varias; bVarias.setAttribute("aria-pressed", String(E.varias)); raiz.classList.toggle("of-varias", E.varias); }, { ligado: false });
  const bCotas = ic("bi-rulers", "Mostrar as medidas", () => { liga(bCotas, "medidas"); marcar(); }, { ligado: true, classe: "of-menos" }), bGrade = ic("bi-grid-3x3", "Mostrar a grade do chão", () => { liga(bGrade, "grade"); gradeG.visible = E.mostra.grade; palco.pedir(); }, { ligado: true, classe: "of-menos" });
  E.alternarIma = () => bIma.click();
  barra.append(bDesfaz, bRefaz, el("span", { class: "aq-barra-risco" }), vistas, ic("bi-dash-lg", "Afastar", () => zoom(1.25), { classe: "of-menos" }), ic("bi-plus-lg", "Aproximar", () => zoom(0.8), { classe: "of-menos" }), ic("bi-arrows-fullscreen", "Enquadrar tudo (F)", () => E.enquadrar(520, null)), el("span", { class: "aq-barra-risco" }), bIma, bVarias, bCotas, bGrade);
  const historiaMuda = () => { const [a, b] = E.podeVoltar(); bDesfaz.disabled = !a; bRefaz.disabled = !b; }; E.ao("mudou", historiaMuda);
  // a tela cheia do navegador
  const bCheia = ic("bi-fullscreen", "Tela cheia", () => (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen({ navigationUI: "hide" })).catch(() => {})); bCheia.hidden = !document.fullscreenEnabled; document.addEventListener("fullscreenchange", () => { const c = !!document.fullscreenElement; bCheia.querySelector("i").className = "bi " + (c ? "bi-fullscreen-exit" : "bi-fullscreen"); bCheia.title = c ? "Sair da tela cheia" : "Tela cheia"; });
  /* as partes que são do editor de espaço e servem aqui: a coleção com as fotos dos cartões, o montador de blocos e os adesivos */
  const porAqui = E.por; criarColecao(E); E.por = porAqui; E.porJunto = (l) => E.porConjunto(l); E.oQueCabe = () => {}; E.comoArquivo = (o) => new Blob([JSON.stringify(o)], { type: "application/json" }); E.lado = () => P.ladoDe(E.doc);
  E.focar = (id) => { E.enquadrar(420, [id], { giro: 0.32, inclinacao: 0.42 }); }; const montador = criarMontador(E); E.partes = criarPartes(E); E.montando = () => montador.aberto; E.montar = (id, b) => { E.abrirPainel(null); montador.abrir(id, b); }; E.montador = montador; E.abrirParedes = (op) => abrirParedes(E, op);
  /** A pessoa escolhe a arte no aparelho e ela fica na casa: devolve o número da imagem, ou null. */
  E.enviarArte = () => new Promise((ok) => { const c = el("input", { type: "file", accept: "image/png,image/jpeg,image/webp", hidden: true }); c.addEventListener("change", async () => { const f = c.files[0]; c.remove(); if (!f) { ok(null); return; } avisar("info", "Enviando a arte", f.name); try { const r = await E.pedir("imagem", { arquivos: f }); dados.imagens.push(...r.imagens); ok(Number(r.imagens[0].id)); } catch (e) { avisar("erro", "Não deu para enviar", e.message); ok(null); } }); c.addEventListener("cancel", () => { c.remove(); ok(null); }); raiz.append(c); c.click(); });
  const G = ligarGuardar(E); E.guardar = G; topo.querySelector(".aq-topo-meio").append(G.nome); topo.querySelector(".aq-topo-fim").append(ic("bi-question-lg", "Ajuda e atalhos (?)", () => abrirAjuda(E), { classe: "of-ajuda" }), bCheia, G.bEspaco, G.bGuardar);

  /* ================================================== o teclado */
  let copiados = []; const digita = (e) => /^(input|textarea|select)$/i.test(e.target.tagName || "") || e.target.isContentEditable;
  E.copiar = () => { copiados = E.escolhidos().map(copiar); if (copiados.length) avisar("info", copiados.length > 1 ? `${copiados.length} peças copiadas` : `${E.nome(copiados[0])}: copiada`, "Ctrl+V põe outra igual."); }; E.colar = () => { if (copiados.length) E.duplicar(copiados); };
  E.agrupar = () => { const l = E.escolhidos(); if (l.length < 2) return; const g = M.novoId(); for (const o of l) { o.grupo = g; o.nomeGrupo = o.nomeGrupo || "Grupo"; } const n = l.find((o) => o.nomeGrupo !== "Grupo"); for (const o of l) o.nomeGrupo = n ? n.nomeGrupo : "Grupo"; fechar(); avisar("sucesso", `${l.length} peças num grupo só`, "Um toque pega todas; dois toques pegam só uma."); };
  E.separar = () => { const l = E.escolhidos().filter((o) => o.grupo); for (const o of l) { delete o.grupo; delete o.nomeGrupo; } if (l.length) { solo = false; fechar(); } };
  E.marcarNaPeca = (ids, k, v) => { for (const id of ids) { const o = E.objeto(id); if (v) o[k] = true; else delete o[k]; const g = grupos.get(id); if (g && k === "oculto") g.visible = !v; } if (k === "oculto" && v) for (const id of ids) sel.delete(id); fechar(); E.avisa("escolha"); };
  E.fechar = fechar; E.desenharUm = desenharUm;
  /** Com uma peça do brinquedo na mão, as teclas de sempre valem só para ela. */
  function daPeca(e) { const o = E.escolhidos()[0], b = o && E.blocoDaVez(o); if (!b || !montador.aberto || digita(e)) return false; const p = E.partes, f = (e.ctrlKey || e.metaKey) ? { d: () => p.copiar(o, b), z: () => (e.shiftKey ? E.refazer() : E.desfazer()), y: E.refazer }[e.key.toLowerCase()] : { delete: () => p.tirar(o, b), backspace: () => p.tirar(o, b), r: () => p.virar(o, b), escape: () => E.tocarBloco(null), arrowleft: () => p.passo(o, b, -1, 0), arrowright: () => p.passo(o, b, 1, 0), arrowup: () => p.passo(o, b, 0, -1), arrowdown: () => p.passo(o, b, 0, 1) }[e.key.toLowerCase()]; if (f) { e.preventDefault(); f(); } return false; }
  document.addEventListener("keydown", (e) => {
    if (!raiz.isConnected || digita(e) || raiz.querySelector(".aq-janela-fundo") || (raiz.classList.contains("aq-montando") && !daPeca(e)) || document.querySelector(".ls-aviso-janela, .modal.show")) return; const k = e.key.toLowerCase(), ctrl = e.ctrlKey || e.metaKey, p = e.shiftKey ? 0.5 : e.altKey ? 0.001 : E.passo || 0.01, n = sel.size;
    // as setas andam como na tela: para a direita de quem olha
    const q = palco.modo === "planta" ? 0 : Math.round(palco.vista.giro / (Math.PI / 2)) * 90, anda = (x, z) => { const [s, c] = [Math.round(Math.sin(q * RAD)), Math.round(Math.cos(q * RAD))]; E.andar((x * c + z * s) * p, 0, (-x * s + z * c) * p); };
    const f = ctrl ? { z: () => (e.shiftKey ? E.refazer() : E.desfazer()), y: E.refazer, d: () => E.duplicar(), c: String(getSelection()) || !n ? null : E.copiar, v: E.colar, a: () => E.escolher(E.doc.objetos.filter((o) => !o.oculto).map((o) => o.id)), g: () => (e.shiftKey ? E.separar() : E.agrupar()), s: () => G.guardar() }[k]
      : { delete: () => n && E.tirar([...sel]), backspace: () => n && E.tirar([...sel]), r: () => E.girar(e.shiftKey ? -90 : 90), q: () => E.girar(15), e: () => E.girar(-15), f: () => E.enquadrar(520, n ? [...sel] : null), h: () => n && E.marcarNaPeca([...sel], "oculto", true), l: () => n && E.marcarNaPeca([...sel], "travado", !E.escolhidos().every((o) => o.travado)), m: () => E.medirDoisPontos(), i: E.alternarIma, p: () => E.abrirPainel(painel === "por" ? null : "por"), 1: () => E.vista("3d"), 2: () => E.vista("cima"), 3: () => E.vista("frente"), 4: () => E.vista("lado"), "?": () => abrirAjuda(E),
        escape: () => { if (toque) E.pedirToque(null); else if (medicao) { medicao = null; marcar(); } else if (n) E.escolher([]); else E.abrirPainel(null); }, arrowleft: () => n && anda(-1, 0), arrowright: () => n && anda(1, 0), arrowup: () => n && anda(0, -1), arrowdown: () => n && anda(0, 1), pageup: () => n && E.andar(0, p, 0), pagedown: () => n && E.andar(0, -p, 0) }[k];
    if (f) { e.preventDefault(); f(); }
  });

  /* ================================================== abrir */
  E.arrumarMargens(); E.desenharTudo(); historia = [semSala()]; onde = 0; salvo = historia[0]; historiaMuda(); palco.vista.giro = 0.62; palco.vista.inclinacao = 0.5; E.enquadrar(0); await palco.comecar();
  espera.classList.add("aq-abrindo--foi"); setTimeout(() => espera.remove(), 700); await G.abrir(); await abrirInicio(E); raiz.dataset.pronto = "1"; E.avisa("mudou");
  // veio de um botão do acervo: "Usar num espaço" e "Outras cores" já abrem no lugar certo
  if (E.doc.objetos.length && dados.usar) G.porNumEspaco(); else if (E.doc.objetos.length && dados.cores) { if (E.doc.objetos.length === 1) E.escolher([E.doc.objetos[0].id]); else { E.escolher([]); E.abrirPainel("objeto"); const s = raiz.querySelector(".of-cores-todas"); if (s) s.scrollIntoView({ block: "start" }); } }
  return E;
}
