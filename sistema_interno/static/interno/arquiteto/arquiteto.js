/* ======================================================================
   O EDITOR do Arquiteto 3D. Este arquivo guarda o projeto aberto e o que
   mexe direto no 3D: escolher, arrastar, girar, esticar, desfazer, guardar.
   Os painéis ficam cada um no seu arquivo (painel-*.js) e falam com o
   editor pelo objeto `E`:

     E.doc                       o documento (motor.js explica o formato)
     E.mudou({ ids, sala, tudo, posicao, leve })   depois de mexer no doc
     E.escolher(ids, { focar })  E.por(objeto)  E.tirar(ids)
     E.trocarDoc(doc)            uma planta inteira nova (o gerador)
     E.porJunto(objetos)         o que já vem no lugar certo (O que cabe, coleção)

   NADA FICA EM CIMA DE NADA: toda mudança passa por `validar` (espaco.js)
   antes de entrar na história. O que bateu vai para o lugar livre mais
   perto; sem lugar perto, volta; o que acabou de entrar e não cabe, sai.
     E.ao("mudou" | "escolha" | "conferiu" | "painel", f)

   As medidas vêm sempre à vista; o botão Medidas esconde (medidas.js).
   ====================================================================== */
import * as M from "./motor.js";
import { carregarBibliotecas, criarPalco } from "./palco.js";
import { criarCena, eIlustrativo } from "./cena.js";
import { temaEscuro } from "./casa.js";
import { criarMedidas, medidaDe, noMundo, botaoDasMedidas } from "./medidas.js";
import { sequencia } from "./passeio.js";
import { el, icone, botao, avisar, confirmar, criarPedido, janela, campoTexto, fichas } from "./ui.js";
import { acertar, acomodar, conflito, quemPode, semLiberarAToa } from "./espaco.js";
import { criarCabeca } from "./cabeca.js";
import { painelGerar } from "./painel-gerar.js";
import { painelAdicionar } from "./painel-adicionar.js";
import { painelEspaco } from "./painel-espaco.js";
import { painelCores } from "./painel-cores.js";
import { painelFotos } from "./painel-fotos.js";
import { painelArquiteta } from "./painel-arquiteta.js";
import { painelConferir } from "./painel-conferir.js";
import { criarInspetor } from "./inspetor.js";
import { criarMontador } from "./montador.js";
import { criarColecao } from "./colecao.js";
import { blocoNoPonto, comoElemento, lugarPelaMedida, nomeDoBloco, soltosNoAlto } from "./elementos.js";
import { pecasDaArea, fixarTons } from "./estruturas.js";
import { BLOCOS, ajustarMalha, eAberta, eDeBlocos } from "./blocos.js";
import { abrirApresentar } from "./apresentar.js";
import { abrirAprovar } from "./aprovar.js";
import { abrirParedes } from "./editor-paredes.js";
import { criarEntrada, criarRespiro } from "./entrada.js";
import { criarMapa } from "./mapa.js";
import { iniciarOpcoes } from "./opcoes.js";
import { camposDoCliente } from "./campo-cliente.js";
import * as Cola from "./adesivos-lugar.js";

const RAD = Math.PI / 180, copiar = (o) => JSON.parse(JSON.stringify(o)), a3 = (v) => Math.round(v * 1000) / 1000, giro360 = (r) => ((r % 360) + 360) % 360;
const PAINEIS = [
  ["gerar", "bi-stars", "Gerar"], ["adicionar", "bi-plus-square", "Pôr"], ["espaco", "bi-bounding-box", "Sala"], ["cores", "bi-palette", "Cores"],
  ["fotos", "bi-camera", "Fotos"], ["arquiteta", "bi-chat-dots", "Arquiteta"], ["conferir", "bi-clipboard-check", "Conferir"],
];

export async function iniciar(raiz) {
  const dados = JSON.parse(document.getElementById("aqDados").textContent), tela = raiz.querySelector("canvas"), camada = raiz.querySelector(".aq-nomes"), espera = raiz.querySelector(".aq-abrindo"), csrf = raiz.querySelector("[name=csrfmiddlewaretoken]").value;
  let libs;
  try { libs = await carregarBibliotecas(raiz.dataset); } catch (erro) { espera.replaceChildren(el("strong", { text: "O 3D não abriu." }), el("p", { text: "Confira a internet e recarregue a página." })); throw erro; }
  const { T } = libs, estilo = getComputedStyle(raiz), corDe = (v, p) => estilo.getPropertyValue(v).trim() || p;
  const palco = criarPalco(tela, libs, { camadaNomes: camada, fundo: corDe("--aq-fundo-3d", "#1b1428"), luzDoChao: "#" + new T.Color(corDe("--aq-luz-3d", "#4a3a6b")).lerp(new T.Color(corDe("--aq-fundo-3d", "#1b1428")), 0.42).getHexString() }), receitas = new Map(Object.entries(dados.criados || {}));
  const cena = criarCena(T, { ...libs, receitas, imagens: (id) => ((dados.imagens || []).find((i) => i.id === id) || {}).url, aoMudar: () => palco.pedir(true), aquecer: (g) => palco.aquecer(g) }), medidas = criarMedidas(T, palco, { cor: corDe("--acento-claro", "#ffbe7a"), corSala: corDe("--text-2", "#cfd6e4") });
  const ouvintes = {}, grupos = new Map(), sel = new Set();
  const E = {
    raiz, dados, libs, palco, cena, medidas, receitas, catalogo: dados.catalogo, doc: dados.documento, sel, grupos, conf: null, ladoEscolhido: null, pedir: criarPedido(location.pathname, csrf),
    ao(n, f) { (ouvintes[n] = ouvintes[n] || []).push(f); }, avisa(n, x) { for (const f of ouvintes[n] || []) f(x); },
    objeto: (id) => E.doc.objetos.find((o) => o.id === id), escolhidos: () => E.doc.objetos.filter((o) => sel.has(o.id)), ilustrativo: (o) => eIlustrativo(o, E.catalogo), nome: (o) => M.nomeDe(o, E.catalogo),
  };
  window.arquiteto3d = E; // para quem confere pelo console
  E.doc.espaco = E.doc.espaco || M.salaRetangular(10, 8, 4);

  /* ================================================== o desenho */
  let salaG = null;
  function desenharSala(leve = false) { if (salaG) { palco.mundo.remove(salaG); cena.soltar(salaG); } salaG = cena.desenharSala(E.doc, { leve }); palco.mundo.add(salaG); palco.iluminar(salaG.userData.sala, { escuro: temaEscuro(E.doc.tema) }); medidas.sala(E.doc); desenharAlcas(); }
  function desenharUm(o) { faltam.delete(o.id); const v = grupos.get(o.id); if (v) { palco.mundo.remove(v); cena.soltar(v); } const g = cena.desenharObjeto(o, E.doc, E.catalogo); grupos.set(o.id, g); palco.mundo.add(g); if (palco.foco === v && v) palco.focar(g, true); return g; }
  function tirarDaCena(id) { const g = grupos.get(id); if (g) { palco.mundo.remove(g); cena.soltar(g); grupos.delete(id); } }
  const entrada = criarEntrada({ raiz, palco, cena }), assinatura = (o) => JSON.stringify(o); let faltam = new Set(); E.pronto = Promise.resolve(true);
  /** A coisa que ainda não entrou e a pessoa já pediu: entra agora. */
  E.grupoDe = (id) => grupos.get(id) || (E.objeto(id) ? desenharUm(E.objeto(id)) : null);
  /** A sala na hora e as coisas uma a uma (entrada.js); o que já estava na tela fica até a versão nova chegar. `so`: os ids que mudaram. */
  E.desenharTudo = ({ so = null, sala = true } = {}) => {
    const vivos = new Set(E.doc.objetos.map((o) => o.id)); for (const id of [...grupos.keys()]) if (!vivos.has(id)) tirarDaCena(id); if (sala) desenharSala(); const l = E.doc.objetos.filter((o) => !so || so.has(o.id) || faltam.has(o.id) || !grupos.has(o.id)); faltam = new Set(l.map((o) => o.id)); const meu = faltam;
    medidas.nomes(E.doc, E.catalogo, { ilustrativo: E.ilustrativo }); marcar(); palco.pedir(true); if (!l.length) { entrada.parar(); return (E.pronto = Promise.resolve(true)); }
    return (E.pronto = entrada.entrar({ objetos: l, doc: E.doc, catalogo: E.catalogo, vale: (o) => meu.has(o.id) && E.objeto(o.id) === o, por: (o, g) => { const v = grupos.get(o.id); if (v) { palco.mundo.remove(v); cena.soltar(v); } g.position.set(o.x, o.y || 0, o.z); g.rotation.y = (o.r || 0) * RAD; grupos.set(o.id, g); palco.mundo.add(g); meu.delete(o.id); if (palco.foco === v && v) palco.focar(g, true); } }).then((ok) => { if (ok && meu === faltam) { medidas.nomes(E.doc, E.catalogo, { ilustrativo: E.ilustrativo }); E.avisa("desenhou"); if (sel.size) E.avisa("escolha"); } return ok; }));
  };
  E.sala = () => (salaG ? salaG.userData.sala : M.prepararSala(E.doc.espaco));

  /* ================================================== a história e o guardar */
  const tons = () => { for (const o of E.doc.objetos) try { fixarTons(o, E.doc.espaco, E.doc.tema); } catch (e) { console.warn("sem os tons", e); } }; tons();
  const historia = [JSON.stringify(E.doc)]; let onde = 0, relogio = 0, relogioConf = 0, edicao = dados.edicao, sujo = false, guardando = null, capaEm = 0, travou = false;
  /** O motivo em palavras: "bateria em Área baby". */
  E.motivo = (p) => (!p ? "" : p.frase ? p.frase : p.k === "fora" ? "ficaria fora da sala" : p.k === "pilar" ? "bateria num pilar" : p.k === "porta" ? "taparia a porta" : p.k === "teto" ? (p.pede ? `pede ${M.metros(p.pede)} m de pé-direito e a sala tem ${M.metros(E.sala().pe)} m` : `passaria do teto: chega a ${M.metros(p.alto)} m e o pé-direito é ${M.metros(E.sala().pe)} m`) : `ficaria em cima de ${p.com ? E.nome(p.com) : "outra coisa"}`);
  const maiuscula = (t) => t.replace(/^./, (c) => c.toUpperCase()), FORMA = ["x", "y", "z", "r", "w", "d", "h", "nx", "nz", "alto", "andar", "blocos", "peca"];
  /** "Pôr aqui mesmo assim": a coisa fica onde a pessoa tinha posto, liberada para ficar em cima de outra (a parede, a porta e o teto continuam valendo). */
  function teimar(pedido, nova) {
    const ids = []; for (const p of pedido) { let o = E.objeto(p.id); if (o) { for (const c of FORMA) if (p[c] !== undefined) o[c] = copiar(p[c]); } else if (nova) { o = copiar(p); E.doc.objetos.push(o); } else continue; o.livre = true; ids.push(o.id); }
    if (!ids.length) return; mudou({ ids, liberar: true }); const vivos = ids.filter((i) => E.objeto(i)); if (vivos.length) E.escolher(vivos); E.avisa("escolha");
  }
  const mesmoAssim = (a, nova = false) => (a.pedido && a.por && (a.por.k === "batida" || a.por.k === "pilar") ? { rotulo: "Pôr aqui mesmo assim", aoClicar: () => teimar(a.pedido, nova) } : null);
  function validar({ sala, juntos, liberar }) {
    const r = acertar(E.doc, JSON.parse(historia[onde]), E.catalogo, { salaMudou: sala, juntos, liberar }), nomeDo = (l) => { const o = l.length === 1 && E.objeto(l[0]); return o ? E.nome(o) : `${l.length} coisas`; }, longe = r.ajustados.filter((a) => a.dist > 0.35 || a.por.k === "teto"), teto = longe.length === 1 && longe[0].por.k === "teto";
    if (r.sairam.length) avisar("aviso", `${r.sairam[0].nome} não entrou`, maiuscula(r.sairam[0].por.k === "teto" ? `${E.motivo(r.sairam[0].por)}.` : `${E.motivo(r.sairam[0].por)} e não há outro lugar livre para ${r.sairam.length > 1 ? "elas" : "isso"}.`), mesmoAssim(r.sairam[0], true) || { rotulo: "Ver o que cabe", aoClicar: () => E.oQueCabe() });
    else if (r.voltaram.length) avisar("aviso", `${nomeDo(r.voltaram[0].ids)} não cabe assim`, `${r.voltaram[0].por.k === "teto" ? "Assim" : "Ali"} ${E.motivo(r.voltaram[0].por)}. Voltou para como estava.`, mesmoAssim(r.voltaram[0]));
    else if (r.presos.length) avisar("aviso", `${nomeDo(r.presos)} ${r.presos.length > 1 ? "ficaram batendo" : "ficou batendo"}`, "Não achei lugar livre. Diminua a medida, tire alguma coisa ou veja em Conferir.", { rotulo: "Conferir", aoClicar: () => E.abrirPainel("conferir") });
    else if (r.altos.length) avisar("aviso", `${nomeDo(r.altos)} ${r.altos.length > 1 ? "não cabem" : "não cabe"} mais embaixo do teto`, "Diminua a altura, troque por outra coisa ou aumente o pé-direito.");
    else if (longe.length) avisar("info", longe.length > 1 ? `Ajustei ${longe.length} lugares` : `${nomeDo(longe[0].ids)}: ${teto ? "desci para caber" : "ajustei o lugar"}`, longe.length > 1 ? "Para nada ficar em cima de nada." : teto ? `Ali ${E.motivo(longe[0].por)}.` : `Ali ${E.motivo(longe[0].por)}. Andou ${M.metros(longe[0].dist)} m.`, longe.length === 1 ? mesmoAssim(longe[0]) : null);
    return [...r.ajustados, ...r.voltaram].flatMap((a) => a.ids);
  }
  function mudou({ ids = [], sala = false, tudo = false, posicao = false, leve = false, confiar = false, liberar = false } = {}) {
    if (!leve && !confiar) { const mexidos = validar({ sala: sala || JSON.stringify(JSON.parse(historia[onde]).espaco) !== JSON.stringify(E.doc.espaco), juntos: ids.length > 1 && ids.every((i) => sel.has(i)), liberar }); if (mexidos.length) { ids = [...new Set([...ids, ...mexidos])]; posicao = false; } }
    // os adesivos acompanham a mudança: a parede que encolheu, a porta que andou, o brinquedo que foi para cima do desenho do piso
    if (!leve) { const colados = Cola.revisarAdesivos(E.doc, E.catalogo); if (colados.length) { for (const { alvo } of colados) if (alvo.objeto) ids = [...new Set([...ids, alvo.objeto])], posicao = false; else sala = true; avisar("info", colados.length > 1 ? "Ajeitei os adesivos" : "Ajeitei um adesivo", Cola.recadoDaRevisao(colados), { rotulo: "Desfazer", aoClicar: () => E.desfazer() }); } }
    if (tudo) E.desenharTudo();
    else {
      const areas = ids.map(E.objeto).some((o) => o && (o.tipo === "area" || o.tipo === "apoio"));
      for (const id of ids) { const o = E.objeto(id); if (!o) tirarDaCena(id); else if (posicao && (grupos.has(id) || faltam.has(id))) { if (grupos.has(id)) cena.posicionar(grupos.get(id), o); } else desenharUm(o); }
      if (sala || (areas && M && !leve)) desenharSala(); // o piso em ondas acompanha as áreas
      medidas.nomes(E.doc, E.catalogo, { ilustrativo: E.ilustrativo }); marcar(); palco.pedir(true);
    }
    if (leve) return; tons();
    const s = JSON.stringify(E.doc); if (s === historia[onde]) return;
    historia.length = onde + 1; historia.push(s); if (historia.length > 80) historia.shift(); onde = historia.length - 1; depoisDeMudar();
  }
  function depoisDeMudar() { sujo = true; estado("mudou"); clearTimeout(relogio); relogio = setTimeout(guardar, 2200); clearTimeout(relogioConf); relogioConf = setTimeout(conferir, 140); botoesDaHistoria(); E.avisa("mudou"); }
  function voltarPara(i) {
    if (i < 0 || i >= historia.length) return; const antes = E.doc, tinha = new Map(antes.objetos.map((o) => [o.id, assinatura(o)])); onde = i; E.doc = JSON.parse(historia[i]); for (const id of [...sel]) if (!E.objeto(id)) sel.delete(id);
    // só o que mudou se desenha de novo: desfazer um passo não remonta a sala inteira
    const resto = (d) => JSON.stringify({ ...d, objetos: 0 }), igual = resto(antes) === resto(E.doc); E.desenharTudo(igual ? { so: new Set(E.doc.objetos.filter((o) => tinha.get(o.id) !== assinatura(o)).map((o) => o.id)) } : {}); depoisDeMudar(); E.avisa("escolha");
  }
  E.podeVoltar = () => [onde > 0, onde < historia.length - 1]; E.abrirParedes = (op) => abrirParedes(E, op); E.mudou = mudou; E.desfazer = () => voltarPara(onde - 1); E.refazer = () => voltarPara(onde + 1);
  function conferir() {
    E.conf = M.conferir(E.doc, E.catalogo); // e o que o motor não vê: peça alta do mundo sem caminho para chegar ou descer
    E.conf.soltos = E.doc.objetos.flatMap((o) => soltosNoAlto(o).map((b) => ({ id: o.id, texto: `${nomeDoBloco(b)}: falta caminho lá em cima.` }))); E.conf.nota = Math.max(0, E.conf.nota - Math.min(24, 8 * E.conf.soltos.length));
    medidas.mandar(); E.avisa("conferiu", E.conf); selo();
  }
  E.conferir = () => { conferir(); return E.conf; };
  E.resumo = () => { const c = E.conf || E.conferir(); return { nota: c.nota, graves: c.problemas.filter((p) => p.nivel === "erro").length, avisos: c.problemas.filter((p) => p.nivel !== "erro").length + (c.soltos || []).length }; };
  E.comoArquivo = (o) => new Blob([JSON.stringify(o)], { type: "application/json" });
  async function guardar() {
    clearTimeout(relogio); if (!sujo || travou) return true; if (guardando) return guardando.then(guardar);
    guardando = (async () => {
      sujo = false; estado("salvando"); const envio = { dados: E.comoArquivo(E.doc), resumo: JSON.stringify(E.resumo()), edicao };
      if (E.doc.objetos.length && Date.now() - capaEm > 60000 && !palco.foco && palco.modo !== "pe" && !arrasto) { try { envio.capa = await E.retrato(E.doc, 960, 600, { aqui: true }); capaEm = Date.now(); } catch { /* a capa fica para a próxima */ } }
      try { const r = await E.pedir("salvar", envio); edicao = r.edicao; if (dados.revisao) dados.mudou = true; estado(sujo ? "mudou" : "salvo"); return true; } catch (erro) {
        sujo = true;
        if (erro.dados && erro.dados.conflito) { travou = true; estado("conflito"); if (await confirmar({ titulo: "Este projeto mudou em outro lugar", texto: "Alguém guardou uma versão mais nova. Abra de novo para continuar em cima dela.", confirmar: "Abrir a versão nova", cancelar: "Ficar aqui" })) { sujo = false; location.reload(); } return false; }
        estado(erro.rede ? "semrede" : "erro", erro.message); relogio = setTimeout(guardar, 12000); return false;
      }
    })(); const ok = await guardando; guardando = null; return ok;
  }
  E.guardar = async () => { sujo = sujo || !!historia.length; return guardar(); };
  E.edicao = (n) => { if (n) edicao = n; return edicao; };
  document.addEventListener("visibilitychange", () => { if (document.hidden && sujo) guardar(); });
  window.addEventListener("beforeunload", (e) => { if (sujo && !travou) { guardar(); e.preventDefault(); } });

  /** Uma imagem de um documento qualquer (as ideias do gerador, a capa, o cartaz) sem mexer no que está aberto. */
  E.retrato = async (doc, w, h, { aqui = false, giro = 0.5, inclinacao = 0.6, folga = 1.02, alvoY = 0.22, vista = null } = {}) => {
    const mundo = palco.mundo, antes = mundo.children.map((c) => [c, c.visible]), sala = M.prepararSala(doc.espaco), novos = [];
    if (aqui) await E.pronto; if (!aqui) { const respira = criarRespiro(14); novos.push(cena.desenharSala(doc)); await respira(); for (const o of doc.objetos) novos.push(await cena.desenharAosPoucos(o, doc, E.catalogo, respira)); await Promise.race([Promise.all([...novos.map((g) => g.userData.espera).filter(Boolean), cena.adesivos.prontos()]), new Promise((r) => setTimeout(r, 6000))]); await palco.capricho(); antes.length = 0; for (const c of mundo.children) { antes.push([c, c.visible]); c.visible = false; } for (const g of novos) mundo.add(g); palco.iluminar(sala, { escuro: temaEscuro(doc.tema) }); }
    try {
      const pontos = sala.contorno.flatMap(([x, z]) => [[x, 0, z], [x, sala.pe * 0.75, z]]), alvo = new T.Vector3((sala.x0 + sala.x1) / 2, sala.pe * alvoY, (sala.z0 + sala.z1) / 2);
      return await palco.foto(w, h, { vista: vista || (() => ({ alvo, giro, inclinacao, distancia: palco.distanciaPara(pontos, alvo, giro, inclinacao, folga) })) });
    } finally { if (!aqui) { for (const g of novos) { mundo.remove(g); cena.soltar(g); } for (const [c, v] of antes) c.visible = v; palco.iluminar(E.sala(), { escuro: temaEscuro(E.doc.tema) }); palco.pedir(true); } }
  };

  /* ================================================== escolher */
  const doGrupo = (id) => { const o = E.objeto(id); return o && o.grupo ? E.doc.objetos.filter((q) => q.grupo === o.grupo).map((q) => q.id) : [id]; };
  E.escolher = (ids, { focar = false, soma = false, solta = false } = {}) => {
    if (!soma) sel.clear(); for (const id of [ids].flat().filter(Boolean)) for (const x of solta ? [id] : doGrupo(id)) { if (soma && sel.has(x)) sel.delete(x); else if (E.objeto(x)) sel.add(x); }
    if (E.blocoTocado && !(sel.size === 1 && sel.has(E.blocoTocado.id))) E.blocoTocado = null; E.ladoEscolhido = null; marcar(); E.avisa("escolha"); if (focar && sel.size) E.focar([...sel][0]);
  };
  E.escolherLado = (i) => { sel.clear(); E.ladoEscolhido = i; marcar(); E.avisa("escolha"); };

  const marcas = new T.Group(), alcasSala = new T.Group(), chaoLivre = new T.Group(); palco.ajudas.add(chaoLivre, marcas, alcasSala);
  const mLinha = new T.LineBasicMaterial({ color: corDe("--acento", "#ff9238"), depthTest: false, transparent: true }), mBloco = new T.LineBasicMaterial({ color: "#ffffff", depthTest: false, transparent: true }), mErro = new T.LineBasicMaterial({ color: corDe("--red", "#ff6470"), depthTest: false, transparent: true }), mCerto = new T.LineBasicMaterial({ color: corDe("--green", "#3ddc84"), depthTest: false, transparent: true }), mAlca = new T.MeshBasicMaterial({ color: corDe("--acento", "#ff9238"), depthTest: false, transparent: true, toneMapped: false }), mAlca2 = new T.MeshBasicMaterial({ color: "#ffffff", depthTest: false, transparent: true, toneMapped: false }), mAnel = new T.MeshBasicMaterial({ color: corDe("--acento", "#ff9238"), depthTest: false, transparent: true, opacity: 0.4, side: T.DoubleSide, toneMapped: false });
  const limpar = (g) => { for (const c of [...g.children]) { c.traverse((m) => { if (m.geometry) m.geometry.dispose(); }); g.remove(c); } };
  const contornoDe = (o, mat) => { const g = new T.LineSegments(new T.EdgesGeometry(new T.BoxGeometry(o.w + 0.05, Math.max(0.05, o.h) + 0.04, o.d + 0.05)), mat); g.position.set(o.x, (o.y || 0) + Math.max(0.05, o.h) / 2, o.z); g.rotation.y = (o.r || 0) * RAD; g.renderOrder = 19; g.userData.semToque = true; return g; };
  const botaoAlca = (x, y, z, alca, t = 1) => { const g = new T.Group(); g.position.set(x, y, z); g.userData.alca = alca; g.userData.tamanho = t; for (const [r, m, k] of [[0.13, mAlca2, 21], [0.1, mAlca, 22]]) { const e = new T.Mesh(new T.SphereGeometry(r, 16, 12), m); e.renderOrder = k; g.add(e); } const alvo = new T.Mesh(new T.SphereGeometry(0.24, 8, 6), new T.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false })); g.add(alvo); return g; };
  E.podeEsticar = (o) => o.tipo === "area" || o.tipo === "peca" || o.tipo === "criado" || o.tipo === "apoio";
  /** Arrastando para cima de alguma coisa: o contorno fica vermelho e um verde mostra onde vai parar ao soltar. */
  let destino = null, destinoEm = 0;
  /** Com quem vale a liberação enquanto se arrasta: a mesma regra de quando soltar. */
  const regraDaVez = () => (arrasto ? (arrasto.regra = arrasto.regra || quemPode(E.doc, JSON.parse(historia[onde]), E.catalogo)) : () => null);
  function ondeCai(ids, bateu) { if (!bateu || !arrasto || arrasto.tipo !== "mover") { destino = null; return null; } const t = performance.now(); if (t - destinoEm > 90 || !destino) { destinoEm = t; destino = acomodar(E.doc, E.catalogo, ids, { raio: E.doc.objetos.length > JSON.parse(historia[onde]).objetos.length ? Infinity : 3, regra: regraDaVez() }); if (destino) destino.de = arrasto.o.id, destino.x = arrasto.o.x + destino.dx, destino.z = arrasto.o.z + destino.dz; } return destino && { dx: destino.x - arrasto.o.x, dz: destino.z - arrasto.o.z }; }
  function marcar() {
    limpar(marcas); const l = E.escolhidos(), um = l.length === 1 ? l[0] : null; const seus = l.map((o) => o.id), bateu = l.length ? conflito(E.doc, E.catalogo, seus, E.sala(), regraDaVez()) : null, cai = ondeCai(seus, bateu); for (const o of l) { marcas.add(contornoDe(o, bateu ? mErro : mLinha)); if (cai) marcas.add(contornoDe({ ...o, x: o.x + cai.dx, z: o.z + cai.dz }, mCerto)); } medidas.escolhido(um, E.doc);
    const bl = um && E.blocoDaVez && E.blocoDaVez(um); if (bl) { const est = pecasDaArea(um, E.doc.espaco, E.doc.tema), q = comoElemento(um, bl), c = BLOCOS[bl.t].camada, y0 = c === 1 && !eAberta(um.area) ? est.andar : 0, y1 = Math.max(y0 + 0.3, um.area === "parque" ? est.andar + 1.6 : um.area === "mundo" ? alturaNoMundo(est, bl, um) : c === 0 ? est.andar : est.topo || um.h); marcas.add(contornoDe({ ...q, y: y0, h: y1 - y0, w: q.w - 0.12, d: q.d - 0.12 }, mBloco)); }
    if (um && !um.travado && !bl) {
      const R = Math.hypot(um.w, um.d) / 2 + 0.42, y = (um.y || 0) + 0.05, anel = new T.Mesh(new T.RingGeometry(R - 0.035, R + 0.035, 64), mAnel); anel.rotation.x = -Math.PI / 2; anel.position.set(um.x, y, um.z); anel.renderOrder = 18; anel.userData.alca = { tipo: "giro", id: um.id }; marcas.add(anel);
      const [gx, gz] = noMundo(um, 0, R); marcas.add(botaoAlca(gx, y, gz, { tipo: "giro", id: um.id }, 1.25));
      if (E.podeEsticar(um)) for (const [k, lx, lz] of [["x+", um.w / 2, 0], ["x-", -um.w / 2, 0], ["z+", 0, um.d / 2], ["z-", 0, -um.d / 2]]) { const [x, z] = noMundo(um, lx, lz); marcas.add(botaoAlca(x, y + 0.02, z, { tipo: "lado", id: um.id, k }, 0.85)); }
      if (um.tipo === "peca" || (um.y || 0) > 0 || um.tipo === "criado") marcas.add(botaoAlca(um.x, (um.y || 0) + um.h + 0.28, um.z, { tipo: "alto", id: um.id }, 0.9));
    } else if (l.length > 1) { const c = centro(l), R = Math.max(...l.map((o) => Math.hypot(o.x - c[0], o.z - c[1]) + Math.hypot(o.w, o.d) / 2)) + 0.4, anel = new T.Mesh(new T.RingGeometry(R - 0.035, R + 0.035, 72), mAnel); anel.rotation.x = -Math.PI / 2; anel.position.set(c[0], 0.05, c[1]); anel.renderOrder = 18; anel.userData.alca = { tipo: "giro", varios: true }; marcas.add(anel, botaoAlca(c[0], 0.05, c[1] + R, { tipo: "giro", varios: true }, 1.25)); }
    if (E.ladoEscolhido !== null) { const s = E.sala().lados[E.ladoEscolhido]; if (s) { const g = new T.LineSegments(new T.EdgesGeometry(new T.PlaneGeometry(s.L, E.sala().pe)), mLinha); g.position.set((s.a[0] + s.b[0]) / 2, E.sala().pe / 2, (s.a[1] + s.b[1]) / 2); g.rotation.y = s.r * RAD; g.renderOrder = 19; g.userData.semToque = true; marcas.add(g); } }
    escalar(); palco.pedir();
  }
  E.marcar = marcar;
  /** Até onde sobe o bloco do mundo: cada um tem a altura dele. */
  function alturaNoMundo(est, b, o) { const x = -o.w / 2 + (b.x * o.w) / o.nx, z = -o.d / 2 + (b.z * o.d) / o.nz, q = (est.modulos || []).find((m) => m.tipo === b.t && Math.abs(m.x0 - x) < 0.06 && Math.abs(m.z0 - z) < 0.06); return (q && q.topo) || est.topo || o.h; }
  /** Os vãos livres pintados no chão, com o número de cada um, enquanto "O que cabe" está aberto. */
  const verde = corDe("--green", "#3ddc84"), tintas = [0.13, 0.34].map((opacity) => new T.MeshBasicMaterial({ color: verde, transparent: true, opacity, depthWrite: false, toneMapped: false })), mVao = new T.LineBasicMaterial({ color: verde, transparent: true, toneMapped: false }), numeros = new Map(); let tocarVao = null;
  function numeroDoVao(n, vez) { const k = `${n}|${vez}`; if (!numeros.has(k)) { const c = document.createElement("canvas"), g = c.getContext("2d"); c.width = c.height = 128; g.beginPath(); g.arc(64, 64, 56, 0, 7); g.fillStyle = vez ? verde : corDe("--panel", "#1d1433"); g.fill(); g.lineWidth = 8; g.strokeStyle = vez ? corDe("--panel", "#1d1433") : verde; g.stroke(); g.fillStyle = vez ? corDe("--tinta", "#1d1433") : verde; g.font = `800 66px ${estilo.fontFamily || "sans-serif"}`; g.textAlign = "center"; g.textBaseline = "middle"; g.fillText(String(n), 64, 69); const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; numeros.set(k, new T.SpriteMaterial({ map: t, transparent: true, depthTest: false, toneMapped: false })); } return numeros.get(k); }
  E.marcarVaos = (l = [], vez = -1, aoTocar = null) => {
    for (const c of [...chaoLivre.children]) { if (!c.isSprite && c.geometry) c.geometry.dispose(); chaoLivre.remove(c); } tocarVao = aoTocar;
    l.forEach((v, i) => { const alca = { tipo: "vao", i }, x = (v.x0 + v.x1) / 2, z = (v.z0 + v.z1) / 2, p = new T.Mesh(new T.PlaneGeometry(Math.max(0.2, v.w - 0.08), Math.max(0.2, v.d - 0.08)), tintas[+(i === vez)]); p.rotation.x = -Math.PI / 2; p.position.set(x, 0.025, z); p.renderOrder = 4; const b = new T.LineSegments(new T.EdgesGeometry(p.geometry), mVao); b.rotation.copy(p.rotation); b.position.copy(p.position); b.renderOrder = 5; b.userData.semToque = true; const n = new T.Sprite(numeroDoVao(i + 1, i === vez)); n.position.set(x, 0.12, z); n.renderOrder = 17; n.userData.tamanho = celular.matches ? 0.36 : 0.62; for (const q of [p, n]) q.userData.alca = alca; chaoLivre.add(p, b, n); });
    escalar(); palco.pedir();
  };
  const centro = (l) => { const q = l.map((o) => M.corpoDe(o)), x0 = Math.min(...q.map((a) => a.x0)), x1 = Math.max(...q.map((a) => a.x1)), z0 = Math.min(...q.map((a) => a.z0)), z1 = Math.max(...q.map((a) => a.z1)); return [(x0 + x1) / 2, (z0 + z1) / 2]; };
  /** Os cantos, os meios e as portas da sala: só com o painel da sala aberto. */
  function desenharAlcas() {
    limpar(alcasSala); if (painel !== "espaco") return; const s = E.sala();
    s.contorno.forEach(([x, z], i) => alcasSala.add(botaoAlca(x, 0.05, z, { tipo: "canto", i }, 1.3))); for (const l of s.lados) if (l.L > 1.2) alcasSala.add(botaoAlca((l.a[0] + l.b[0]) / 2, 0.05, (l.a[1] + l.b[1]) / 2, { tipo: "parede", i: l.i }, 0.8));
    s.portas.forEach((p, i) => alcasSala.add(botaoAlca(p.meio[0] + p.lado.n[0] * 0.4, 0.05, p.meio[1] + p.lado.n[1] * 0.4, { tipo: "porta", i }, 1))); escalar(); palco.pedir();
  }
  /** As alças têm o mesmo tamanho na tela, de perto ou de longe. */
  function escalar() { const c = palco.cameraAtiva, planta = palco.modo === "planta", v = new T.Vector3(), fator = matchMedia("(pointer: coarse)").matches ? 1.15 : 1; for (const g of [chaoLivre, marcas, alcasSala]) for (const a of g.children) if (a.userData.tamanho) { a.getWorldPosition(v); a.scale.setScalar(a.userData.tamanho * fator * (planta ? palco.vista.distancia * 0.36 * 0.09 : Math.max(0.25, v.distanceTo(c.position) * 0.062))); } }
  palco.ouvir.desenhou = escalar;
  palco.ouvir.foco = (g) => { raiz.classList.toggle("aq-de-frente", !!g); marcas.visible = !g || !!E.blocoTocado; medidas.foco(g && g.userData.id); };

  /* ================================================== arrastar, girar, esticar */
  let arrasto = null, ultimaArea = 0;
  palco.ouvir.inicio = (e, op = {}) => {
    // no toque, um dedo leva a sala: só a alça pega na hora; a coisa escolhida espera a pessoa segurar
    const espera = op.toque && !op.segurou, a = palco.acertar(e); if (!a || (a.alca && a.alca.tipo === "vao")) return false;
    if (a.alca) { const x = a.alca, o = x.id && E.objeto(x.id); arrasto = { ...x, mexeu: false, y0: e.clientY, de: o ? copiar(o) : null, espaco: copiar(E.doc.espaco), lista: E.escolhidos().map(copiar), ini: palco.noChao(e, o ? o.y || 0 : 0) }; if (x.varios) arrasto.c = centro(E.escolhidos()); tela.style.cursor = "grabbing"; return true; }
    // o adesivo da parede escolhida se arrasta ali mesmo, no 3D
    if (a.adesivo && a.adesivo.onde === "parede" && a.adesivo.i === E.ladoEscolhido && palco.modo === "volta") { const alvo = { parede: a.adesivo.i }, lista = Cola.listaDe(E.doc, alvo), i = lista.findIndex((q) => q.id === a.adesivo.id), l = E.sala().lados[alvo.parede], p = palco.noLado(e, l); if (i < 0 || !p) return false; if (espera) return "segure"; arrasto = { tipo: "adesivo", lista, i, l, malha: a.objeto, sup: Cola.superficieDe(E.doc, alvo, E.catalogo), de: { ...lista[i] }, ini: [Cola.naParede(l, p[0], p[2]).x, p[1]], mexeu: false }; tela.style.cursor = "grabbing"; return true; }
    if (a.obstaculo && painel === "espaco") { if (espera) return "segure"; const b = E.doc.espaco.obstaculos.find((q) => q.id === a.obstaculo); arrasto = { tipo: "pilar", b, dx: b.x - a.ponto.x, dz: b.z - a.ponto.z, mexeu: false }; return true; }
    if (!a.id || palco.modo === "pe") return false; const o = E.objeto(a.id); if (!o || (palco.modo !== "planta" && !sel.has(a.id))) return false; if (espera) return "segure";
    if (!sel.has(a.id)) E.escolher(a.id); if (E.escolhidos().some((q) => q.travado)) return false; const ini = palco.noChao(e, a.ponto.y); if (!ini) return false;
    arrasto = { tipo: "mover", o, ini, y: a.ponto.y, lista: E.escolhidos().map((q) => ({ q, x: q.x, z: q.z, r: q.r })), mexeu: false }; tela.style.cursor = "grabbing"; return true;
  };
  palco.ouvir.mover = (e, andou) => {
    const a = arrasto; if (!a || (!a.mexeu && andou < 5)) return; a.mexeu = true; const fino = e.altKey || e.ctrlKey, passo = fino ? 0.01 : 0.05, no = (v) => Math.round(v / passo) * passo;
    if (a.tipo === "adesivo") { const p = palco.noLado(e, a.l); if (!p) return; const q = Cola.ajustar({ ...a.de, x: a.de.x + Cola.naParede(a.l, p[0], p[2]).x - a.ini[0], y: a.de.y + p[1] - a.ini[1] }, a.sup, { raio: Math.max(0.5, a.de.w * 0.7), encolhe: false }); if (q) { a.lista[a.i] = q; const [x, z] = Cola.daParede(a.l, q.x, 0.006); a.malha.position.set(x, q.y, z); palco.pedir(true); } return; }
    if (a.tipo === "mover") {
      const p = palco.noChao(e, a.y); if (!p) return; let dx = p[0] - a.ini[0], dz = p[1] - a.ini[1]; const b = a.lista.find((x) => x.q === a.o);
      if (!fino) { const g = grudar(a.o, b, b.x + dx, b.z + dz, a.lista.length === 1); if (a.lista.length === 1) { a.o.r = g.r; } dx = g.x - b.x; dz = g.z - b.z; }
      for (const x of a.lista) { x.q.x = a3(x.x + dx); x.q.z = a3(x.z + dz); cena.posicionar(grupos.get(x.q.id), x.q); } marcar(); palco.pedir(true); return;
    }
    if (a.tipo === "giro") {
      const c = a.varios ? a.c : [a.de.x, a.de.z], p = palco.noChao(e, a.varios ? 0 : a.de.y || 0); if (!p) return; let g = Math.atan2(p[0] - c[0], p[1] - c[1]) / RAD; g = Math.round(g / (fino ? 1 : 15)) * (fino ? 1 : 15);
      if (a.varios) girarVarios(a.lista, a.c, g); else { const o = E.objeto(a.id); o.r = giro360(g); cena.posicionar(grupos.get(o.id), o); } marcar(); palco.pedir(true); return;
    }
    if (a.tipo === "lado") {
      const o = E.objeto(a.id), p = palco.noChao(e, a.de.y || 0); if (!p) return; const s = Math.sin((o.r || 0) * RAD), c = Math.cos((o.r || 0) * RAD), dx = p[0] - a.de.x, dz = p[1] - a.de.z, lx = dx * c - dz * s, lz = dx * s + dz * c, eixo = a.k[0], sinal = a.k[1] === "+" ? 1 : -1, campo = eixo === "x" ? "w" : "d", velho = a.de[campo], lim = E.limites(o, campo);
      const novo = a3(Math.min(lim[1], Math.max(lim[0], no(velho / 2 + sinal * (eixo === "x" ? lx : lz))))), k = (sinal * (novo - velho)) / 2; o[campo] = novo; const [nx, nz] = noMundo(a.de, eixo === "x" ? k : 0, eixo === "z" ? k : 0); o.x = a3(nx); o.z = a3(nz); esticarPeca(o, a.de);
      const agora = performance.now(); if (o.tipo !== "area" || agora - ultimaArea > 110) { ultimaArea = agora; desenharUm(o); } marcar(); palco.pedir(true); return;
    }
    if (a.tipo === "alto") { const o = E.objeto(a.id), k = (palco.vista.distancia * 2 * Math.tan(20 * RAD)) / tela.clientHeight; o.y = a3(Math.max(0, Math.min(E.sala().pe - o.h, no((a.de.y || 0) + (a.y0 - e.clientY) * k)))); cena.posicionar(grupos.get(o.id), o); marcar(); palco.pedir(true); return; }
    const p = palco.noChao(e, 0); if (!p) return; const esp = E.doc.espaco;
    if (a.tipo === "pilar") { a.b.x = a3(no(p[0] + a.dx)); a.b.z = a3(no(p[1] + a.dz)); } else if (a.tipo === "canto") { let [x, z] = p; const n = esp.contorno.length, v = esp.contorno[(a.i + n - 1) % n], q = esp.contorno[(a.i + 1) % n]; if (!fino) { for (const t of [v, q]) { if (Math.abs(x - t[0]) < 0.3) x = t[0]; if (Math.abs(z - t[1]) < 0.3) z = t[1]; } } esp.contorno[a.i] = [a3(no(x)), a3(no(z))]; } else if (a.tipo === "parede") {
      // a parede anda inteira, para dentro ou para fora
      const l = M.prepararSala(a.espaco).lados[a.i], k = no((p[0] - (l.a[0] + l.b[0]) / 2) * l.n[0] + (p[1] - (l.a[1] + l.b[1]) / 2) * l.n[1]), n = esp.contorno.length; for (const i of [a.i, (a.i + 1) % n]) esp.contorno[i] = [a3(a.espaco.contorno[i][0] + l.n[0] * k), a3(a.espaco.contorno[i][1] + l.n[1] * k)];
    } else if (a.tipo === "porta") { const q = esp.portas[a.i], s = M.prepararSala(esp); let m = null; for (const l of s.lados) { const t = (p[0] - l.a[0]) * l.u[0] + (p[1] - l.a[1]) * l.u[1], f = Math.abs((p[0] - l.a[0]) * l.n[0] + (p[1] - l.a[1]) * l.n[1]) + Math.max(0, -t, t - l.L); if (!m || f < m.f) m = { f, t, l }; } if (m) { q.aresta = m.l.i; q.t = a3(Math.min(m.l.L - q.largura / 2, Math.max(q.largura / 2, no(m.t)))); } }
    if (!M.contornoTorto(esp.contorno)) desenharSala(true); marcar(); palco.pedir(true);
  };
  palco.ouvir.fim = (e, cancelou) => {
    const a = arrasto; arrasto = null; tela.style.cursor = ""; if (!a || !a.mexeu) return;
    if (cancelou) { voltarPara(onde); return; }
    if (a.tipo === "adesivo") { mudou({ sala: true, confiar: true }); return; }
    if (["pilar", "canto", "parede", "porta"].includes(a.tipo)) { if (M.contornoTorto(E.doc.espaco.contorno)) { E.doc.espaco = a.espaco; desenharSala(); avisar("aviso", "As paredes se cruzariam", "O canto voltou para onde estava."); return; } mudou({ sala: true }); return; }
    mudou({ ids: a.id ? [a.id] : E.escolhidos().map((o) => o.id), posicao: a.tipo !== "lado" }); E.avisa("escolha");
  };
  E.limites = (o, campo) => {
    if (o.tipo !== "area") return [0.05, 40]; const a = E.catalogo.areas[o.area], max = a.max_principal || a.max, min = a.min_elemento || a.min;
    // a área deitada ou em pé: o lado maior vai até o máximo do maior
    return [Math.min(...min), Math.max(...(eAberta(o.area) ? a.max : max))];
  };
  /** A peça solta: esticar o grupo estica a medida dela (largura, profundidade, comprimento...). */
  function esticarPeca(o, de) { if (eDeBlocos(o.area) && (o.w !== de.w || o.d !== de.d)) ajustarMalha(o); if (o.tipo !== "peca") return; const d = o.peca.d, pares = [["w", ["largura", "comprimento", "diametro"]], ["d", ["profundidade", "largura"]], ["h", ["altura"]]]; for (const [c, nomes] of pares) { if (Math.abs(o[c] - de[c]) < 1e-6) continue; const n = nomes.find((k) => d[k] !== undefined && Math.abs((de.peca.d[k] ?? 0) - de[c]) < 0.06) || nomes.find((k) => d[k] !== undefined); if (n) d[n] = a3((de.peca.d[n] || de[c]) + (o[c] - de[c])); } }
  E.esticarPeca = esticarPeca;
  function girarVarios(lista, c, g) { const s = Math.sin(g * RAD), k = Math.cos(g * RAD); for (const b of lista) { const o = E.objeto(b.id), dx = b.x - c[0], dz = b.z - c[1]; o.x = a3(c[0] + dx * k + dz * s); o.z = a3(c[1] - dx * s + dz * k); o.r = giro360((b.r || 0) + g); cena.posicionar(grupos.get(o.id), o); } }
  /** O ímã: encosta na parede (de costas para ela) e alinha com o vizinho; o resto anda de 5 em 5 cm. */
  function grudar(o, b, x, z, vira) {
    const s = E.sala(), u = M.usoDe(o, E.catalogo); let r = b.r;
    if (vira && o.tipo !== "peca") { let m = null; for (const l of s.lados) { if (l.tipo === "aberto") continue; const t = (x - l.a[0]) * l.u[0] + (z - l.a[1]) * l.u[1], f = (x - l.a[0]) * l.n[0] + (z - l.a[1]) * l.n[1]; if (t < 0 || t > l.L || f < -0.3) continue; const livre = f - o.d / 2; if (livre < 0.4 && (!m || f < m.f)) m = { l, t, f }; }
      if (m) { const tras = Math.max(M.REGRAS.parede, u.tras) + o.d / 2; r = giro360(Math.round(m.l.r * 100) / 100); let t = Math.min(m.l.L - o.w / 2 - 0.05, Math.max(o.w / 2 + 0.05, Math.round(m.t / 0.05) * 0.05)); x = m.l.a[0] + m.l.u[0] * t + m.l.n[0] * tras; z = m.l.a[1] + m.l.u[1] * t + m.l.n[1] * tras; } }
    const reto = Math.abs(((r % 90) + 90) % 90) < 0.01; if (!reto) return { x: Math.round(x / 0.05) * 0.05, z: Math.round(z / 0.05) * 0.05, r };
    const deitado = Math.abs(((r % 180) + 180) % 180 - 90) < 0.01, hx = (deitado ? o.d : o.w) / 2, hz = (deitado ? o.w : o.d) / 2, gx = [], gz = [];
    for (const q of E.doc.objetos) { if (sel.has(q.id) || (q.y || 0) > 1.9) continue; const k = M.corpoDe(q); if (Math.abs(k.cz - z) < (k.z1 - k.z0) / 2 + hz + 1.5) gx.push(k.x0 - hx, k.x1 + hx, k.x0 + hx, k.x1 - hx, k.cx); if (Math.abs(k.cx - x) < (k.x1 - k.x0) / 2 + hx + 1.5) gz.push(k.z0 - hz, k.z1 + hz, k.z0 + hz, k.z1 - hz, k.cz); }
    const im = (v, l) => { let m = Math.round(v / 0.05) * 0.05, d = 0.13; for (const c of l) if (Math.abs(c - v) < d) { d = Math.abs(c - v); m = c; } return m; };
    return { x: im(x, gx), z: im(z, gz), r };
  }

  /** O bloco tocado dentro do brinquedo escolhido: { id, b }. */
  E.tocarBloco = (o, b) => { E.blocoTocado = o && b ? { id: o.id, b } : null; marcas.visible = !palco.foco || !!b; marcar(); E.avisa("escolha"); };
  E.blocoDaVez = (o) => (E.blocoTocado && E.blocoTocado.id === o.id && (o.blocos || []).includes(E.blocoTocado.b) ? E.blocoTocado.b : null);
  palco.ouvir.clique = (e) => {
    let a = palco.acertar(e); if (a && a.alca && a.alca.tipo === "vao") { if (tocarVao && !montador.aberto) tocarVao(a.alca.i); return; } if (a && a.alca) { a = palco.acertar(e, { so: [palco.mundo] }); if (!a || !sel.has(a.id)) return; } if (montador.aberto) { if (a && a.id) montador.tocar(a.id, a.ponto); return; }
    // o adesivo abre o editor nele; o que está num brinquedo, só com o brinquedo já escolhido (o primeiro toque escolhe)
    if (a && a.adesivo && !e.shiftKey && !e.ctrlKey && !e.metaKey && (a.adesivo.onde !== "objeto" || (sel.size === 1 && sel.has(a.adesivo.objeto)))) { const q = a.adesivo; abrirParedes(E, { alvo: q.onde === "piso" ? { piso: true } : q.onde === "objeto" ? { objeto: q.objeto, face: q.face } : { parede: q.i }, adesivo: q.id }); return; }
    if (a && a.id && sel.size === 1 && sel.has(a.id) && !e.shiftKey && !e.ctrlKey && !e.metaKey) { const o = E.objeto(a.id); if (eDeBlocos(o.area) && (o.blocos || []).length > 1) { const b = blocoNoPonto(o, [a.ponto.x, a.ponto.y, a.ponto.z]); E.tocarBloco(o, b === E.blocoDaVez(o) ? null : b); return; } }
    if (a && a.id) { if (soloAtivo && E.objeto(a.id) && E.objeto(a.id).grupo) E.escolher(a.id, { solta: true }); else E.escolher(a.id, { soma: e.shiftKey || e.ctrlKey || e.metaKey }); return; }
    if (a && a.obstaculo) { E.abrirPainel("espaco"); return; } if (a && a.parede !== undefined && palco.modo !== "pe") { if (sel.size) { E.escolher([]); return; } E.escolherLado(a.parede); return; } soloAtivo = false; E.escolher([]); E.ladoEscolhido = null; marcar(); E.avisa("escolha");
  };
  let soloAtivo = false;
  palco.ouvir.duplo = (e) => { const a = palco.acertar(e); if (!a || !a.id) { if (palco.foco) { palco.desfocar(); palco.mostrarTudo(E.sala()); atualizarBarra(); return; } const p = palco.noChao(e, 0); if (p) { vistaDaPessoa = true; palco.voarPara(p[0], p[1]); } return; } const o = E.objeto(a.id); if (o && o.grupo && sel.size > 1) { soloAtivo = true; E.escolher(a.id, { solta: true }); return; } E.escolher(a.id); E.focar(a.id); };
  palco.ouvir.sobre = (e) => { const a = palco.acertar(e); tela.style.cursor = a && a.alca ? (a.alca.tipo === "vao" ? "pointer" : "grab") : a && a.id ? (sel.has(a.id) || palco.modo === "planta" ? "move" : "pointer") : ""; };
  palco.ouvir.camera = () => { vistaDaPessoa = true; atualizarBarra(); };

  /* ================================================== pôr, tirar, girar, copiar */
  E.por = (o, { livre = false, focar = false } = {}) => {
    let r = livre ? null : M.encaixar(E.doc, o, E.catalogo, 1 + E.doc.objetos.length), novo = r && r.objeto;
    const justo = !novo && !livre && r.motivo && (o.h || 0) <= E.sala().pe ? lugarPelaMedida(E.doc, o) : null; if (justo) { novo = { ...o, ...justo, y: o.y || 0 }; avisar("aviso", `${E.nome(o)} coube justo`, "Entrou pela medida, sem toda a faixa livre em volta. Arraste para ajustar."); }
    if (!novo && !livre) { avisar("aviso", `${E.nome(o)} não cabe agora`, `${String(r.motivo || "não há lugar livre").replace(/^./, (c) => c.toUpperCase())}. Libere espaço ou escolha o que cabe.`, { rotulo: "Ver o que cabe", aoClicar: () => E.oQueCabe() }); return null; }
    if (!novo) { const s = E.sala(); novo = { ...o, x: a3((s.x0 + s.x1) / 2), z: a3((s.z0 + s.z1) / 2), r: o.r || 0, y: o.y || 0 }; }
    delete novo.inteiro; E.doc.objetos.push(novo); mudou({ ids: [novo.id] }); if (!E.objeto(novo.id)) return null; E.escolher(novo.id, { focar }); return novo;
  };
  /** Coisas que já vêm com o lugar (a sugestão, o conjunto da coleção): entram juntas, num passo só. */
  E.porJunto = (l) => { for (const o of l) delete o.inteiro; semLiberarAToa(l, E.catalogo, E.sala().pe); E.doc.objetos.push(...l); mudou({ ids: l.map((o) => o.id) }); const vivos = l.filter((o) => E.objeto(o.id)); if (vivos.length) E.escolher(vivos.map((o) => o.id)); return vivos.length ? vivos : null; };
  E.oQueCabe = () => { E.abaDePor = "cabe"; E.abrirPainel("adicionar"); };
  /** Do cartão para a sala, segurando: `fazer()` devolve os objetos em volta de (0, 0). Devolve true se chegou a arrastar. */
  E.arrastarNovo = (e, fazer, aoSoltar = () => {}) => {
    if (e.button !== 0 || e.pointerType === "touch") return; const x0 = e.clientX, y0 = e.clientY; let novos = null, saiu = false;
    const anda = (ev) => {
      if (!saiu && Math.hypot(ev.clientX - x0, ev.clientY - y0) < 9) return; saiu = true; document.body.style.cursor = "grabbing";
      if (!novos) { if (palco.modo === "pe" || document.elementFromPoint(ev.clientX, ev.clientY) !== tela) return; const p = palco.noChao(ev, 0), l = p && fazer(); if (!l || !l.length) return; novos = l; for (const o of l) { delete o.inteiro; o.x = a3((o.x || 0) + p[0]); o.z = a3((o.z || 0) + p[1]); } E.doc.objetos.push(...l); mudou({ ids: l.map((o) => o.id), leve: true }); E.escolher(l.map((o) => o.id)); arrasto = { tipo: "mover", o: l[0], ini: p, y: 0, lista: l.map((q) => ({ q, x: q.x, z: q.z, r: q.r })), mexeu: true }; }
      palco.ouvir.mover(ev, 99);
    };
    const solta = (ev) => { window.removeEventListener("pointermove", anda); window.removeEventListener("pointerup", solta); window.removeEventListener("pointercancel", solta); document.body.style.cursor = ""; if (novos) palco.ouvir.fim(ev, false); aoSoltar(saiu, novos); };
    window.addEventListener("pointermove", anda); window.addEventListener("pointerup", solta); window.addEventListener("pointercancel", solta);
  };
  E.tirar = (ids) => { ids = [ids].flat().filter((id) => E.objeto(id) && !E.objeto(id).travado); if (!ids.length) { avisar("aviso", "Está travado", "Destrave para tirar do projeto."); return; } E.doc.objetos = E.doc.objetos.filter((o) => !ids.includes(o.id)); ids.forEach((id) => sel.delete(id)); if (palco.foco && ids.includes(palco.foco.userData.id)) palco.desfocar(); mudou({ ids }); E.avisa("escolha"); };
  E.girar = (graus) => { const l = E.escolhidos().filter((o) => !o.travado); if (!l.length) return; if (l.length === 1) { l[0].r = giro360((l[0].r || 0) + graus); } else girarVarios(l.map(copiar), centro(l), graus); mudou({ ids: l.map((o) => o.id), posicao: true }); E.avisa("escolha"); };
  let copiados = [];
  E.duplicar = (quais) => {
    const l = Array.isArray(quais) ? quais : E.escolhidos(); if (!l.length) return; const novos = [], mapa = new Map();
    for (const o of l) { const n = copiar(o); n.id = M.novoId(); delete n.travado; if (n.grupo) { if (!mapa.has(n.grupo)) mapa.set(n.grupo, M.novoId()); n.grupo = mapa.get(n.grupo); } novos.push(n); }
    semLiberarAToa(novos, E.catalogo, E.sala().pe); // a cópia não herda a liberação: procura lugar livre como todo mundo
    if (novos.length === 1 && novos[0].tipo !== "peca") { const o = novos[0], lado = noMundo(o, o.w + 0.16, 0), q = { ...o, x: a3(lado[0]), z: a3(lado[1]) }; if (M.cabeNaSala(M.corpoDe(q), E.sala()) && !E.doc.objetos.some((x) => M.sobrepoe(M.corpoDe(q), M.corpoDe(x)))) { E.porJunto([q]); } else E.por({ ...o, inteiro: true }); return; }
    for (const n of novos) { n.x = a3(n.x + 0.5); n.z = a3(n.z + 0.5); } E.porJunto(novos);
  };
  E.andar = (dx, dz) => { const l = E.escolhidos().filter((o) => !o.travado); for (const o of l) { o.x = a3(o.x + dx); o.z = a3(o.z + dz); } if (l.length) mudou({ ids: l.map((o) => o.id), posicao: true }); };
  /** Troca o projeto inteiro (o gerador, a Arquiteta): vale um passo do desfazer. */
  E.trocarDoc = (doc) => { E.doc = doc; sel.clear(); vistaDaPessoa = false; palco.desfocar(); for (const id of [...grupos.keys()]) tirarDaCena(id); E.desenharTudo(); mudou({ confiar: true }); palco.mostrarTudo(E.sala()); E.avisa("escolha"); };

  /* ================================================== o zoom de frente, um atrás do outro */
  let ordem = [], voltas = 0;
  E.focar = (id, lado = 0) => { const g = E.grupoDe(id); if (!g) return; if (palco.modo === "pe") palco.sairDoPe(); voltas = lado; raiz.classList.add("aq-de-frente"); arrumarMargens(); palco.focar(g, false, lado); atualizarBarra(); };
  E.passar = (n) => { ordem = sequencia(E.doc, E.catalogo); if (!ordem.length) return; const aqui = palco.foco ? palco.foco.userData.id : [...sel][0], i = ordem.indexOf(aqui), id = ordem[(i < 0 ? (n > 0 ? 0 : ordem.length - 1) : i + n + ordem.length) % ordem.length]; E.escolher(id); E.focar(id); };
  E.verTudo = () => { vistaDaPessoa = false; palco.desfocar(); if (palco.modo === "pe") palco.sairDoPe(); palco.mostrarTudo(E.sala()); atualizarBarra(); };

  /* ================================================== a moldura */
  const topo = raiz.querySelector(".aq-topo"), trilho = raiz.querySelector(".aq-trilho"), caixaPainel = raiz.querySelector(".aq-painel"), barra = raiz.querySelector(".aq-barra"), caixaInspetor = raiz.querySelector(".aq-inspetor");
  let painel = null; const celular = matchMedia("(max-width: 900px)");
  const nomeProjeto = el("button", { type: "button", class: "aq-projeto", title: "Mudar o nome, o cliente e o local", on: { click: dadosDoProjeto } }), estadoEl = el("span", { class: "aq-estado", "aria-live": "polite" }), seloEl = el("button", { type: "button", class: "aq-selo", on: { click: () => E.abrirPainel("conferir") } });
  const bDesfaz = botao({ icone: "bi-arrow-counterclockwise", titulo: "Desfazer (Ctrl+Z)", classe: "aq-botao--icone", aoClicar: E.desfazer }), bRefaz = botao({ icone: "bi-arrow-clockwise", titulo: "Refazer (Ctrl+Y)", classe: "aq-botao--icone", aoClicar: E.refazer });
  const modos = fichas({ classe: "aq-modos", rotulo: "Vista", valor: "volta", opcoes: [{ v: "volta", nome: "3D", icone: "bi-box" }, { v: "planta", nome: "Planta", icone: "bi-grid-1x2" }, { v: "pe", nome: "Andar", icone: "bi-person-walking" }], aoMudar: (m) => E.modo(m) });
  topo.querySelector(".aq-topo-meio").append(nomeProjeto, estadoEl); topo.querySelector(".aq-topo-fim").append(bDesfaz, bRefaz, modos, seloEl, botao({ icone: "bi-easel2", texto: "Apresentar", titulo: "Fotos, cartaz, passeio e link do cliente", aoClicar: () => abrirApresentar(E) }), botao({ icone: "bi-check2-circle", texto: "Dar o OK", titulo: "Aprovar e gerar o projeto de execução", classe: "aq-botao--ok", aoClicar: () => abrirAprovar(E) }));
  function mostrarNome() { nomeProjeto.replaceChildren(el("strong", { text: dados.nome }), el("small", { text: [dados.cliente, dados.local].filter(Boolean).join(" · ") || "sem cliente ainda" })); }
  function estado(k, texto) { const t = { salvo: ["bi-cloud-check", "Guardado"], mudou: ["bi-pencil", "Mudou"], salvando: ["bi-arrow-repeat", "Guardando…"], semrede: ["bi-wifi-off", "Sem internet: guardo assim que voltar"], erro: ["bi-exclamation-triangle", texto || "Não guardou"], conflito: ["bi-exclamation-triangle", "Aberto em outro lugar"] }[k]; estadoEl.dataset.estado = k; estadoEl.replaceChildren(icone(t[0]), el("span", { text: t[1] })); }
  function selo() { seloEl.hidden = !E.doc.objetos.length; const r = E.resumo(), n = E.conf.nota; seloEl.dataset.nivel = r.graves ? "erro" : r.avisos ? "aviso" : "ok"; seloEl.replaceChildren(icone(r.graves ? "bi-exclamation-octagon" : r.avisos ? "bi-exclamation-triangle" : "bi-shield-check"), el("span", { text: r.graves ? `${r.graves} para corrigir` : `Nota ${n}` })); seloEl.title = "A conferência do projeto"; }
  function botoesDaHistoria() { bDesfaz.disabled = onde === 0; bRefaz.disabled = onde >= historia.length - 1; }
  function dadosDoProjeto() {
    const quem = camposDoCliente({ dados: dados.campo_cliente, csrf, valor: { cliente: dados.cliente, ligado: dados.campo_cliente.ligado, cidade: dados.cidade, uf: dados.uf } });
    const j = janela(raiz, { titulo: "O projeto", sub: "O nome, o cliente e o lugar saem nas pranchas.", aoFechar: () => quem.destruir() }), nome = campoTexto({ rotulo: "Nome do projeto", valor: dados.nome, limite: 140 });
    const b = botao({ texto: "Guardar", classe: "aq-botao--ok", aoClicar: async () => { b.disabled = true; try { const r = await E.pedir("dados", { nome: nome.campo.value, ...quem.valores() }); Object.assign(dados, { nome: r.nome, cliente: r.cliente, local: r.local, cidade: r.cidade, uf: r.uf }); dados.campo_cliente.ligado = r.ligado; mostrarNome(); j.fechar(); } catch (e) { avisar("erro", "Não guardou", e.message); b.disabled = false; if (e.dados && e.dados.campo && !quem.focar(e.dados.campo)) nome.campo.focus(); } } });
    j.corpo.append(nome, quem.raiz); j.pe.append(b); nome.campo.focus();
  }
  const fabricas = { gerar: painelGerar, adicionar: painelAdicionar, espaco: painelEspaco, cores: painelCores, fotos: painelFotos, arquiteta: painelArquiteta, conferir: painelConferir }, feitos = {};
  for (const [k, ic, nome] of PAINEIS) trilho.append(el("button", { type: "button", dados: { painel: k }, "aria-pressed": "false", title: nome, on: { click: () => E.abrirPainel(painel === k ? null : k) } }, icone(ic), el("span", { text: nome })));
  E.abrirPainel = (k) => {
    painel = k; for (const b of trilho.children) b.setAttribute("aria-pressed", String(b.dataset.painel === k)); caixaPainel.hidden = !k;
    if (k) { if (!feitos[k]) { feitos[k] = el("div", { class: "aq-painel-corpo" }); fabricas[k](E, feitos[k]); } const [, ic, nome] = PAINEIS.find((p) => p[0] === k); caixaPainel.replaceChildren(el("header", {}, icone(ic), el("h3", { text: { gerar: "Gerar o projeto", adicionar: "Pôr no projeto", espaco: "A sala", cores: "Cores e tema", fotos: "Fotos do espaço", arquiteta: "Arquiteta", conferir: "Conferência" }[k] || nome }), botao({ icone: "bi-x-lg", titulo: "Fechar o painel", classe: "aq-botao--icone", aoClicar: () => E.abrirPainel(null) })), feitos[k]); if (celular.matches && sel.size) E.escolher([]); }
    desenharAlcas(); ajeitar(); E.avisa("painel", k);
  };
  Object.defineProperty(E, "painel", { get: () => painel });
  E.arrumarMargens = arrumarMargens;
  function arrumarMargens() {
    const cel = celular.matches, insp = !caixaInspetor.hidden && (!cel || caixaInspetor.classList.contains("aq-aberto")); if (raiz.classList.contains("aq-montando")) { palco.margens({ esq: 8, dir: 8, topo: cel ? 56 : 64, baixo: (raiz.querySelector(".aq-montador") || raiz).clientHeight + 12 }); return; }
    if (cel) palco.margens({ esq: 0, dir: 0, topo: 104, baixo: !raiz.classList.contains("aq-de-frente") && (painel || insp) ? Math.round(raiz.clientHeight * 0.48) : 118 }); else palco.margens({ esq: painel ? 416 : 84, dir: insp ? 316 : 8, topo: 64, baixo: 64 });
  }
  let vistaDaPessoa = false; tela.addEventListener("wheel", () => { vistaDaPessoa = true; }, { passive: true });
  // abriu um painel e ninguém mexeu na câmera: a sala se ajeita no espaço que sobrou
  const ajeitar = () => { arrumarMargens(); if (!palco.foco && !vistaDaPessoa && palco.modo !== "pe") palco.mostrarTudo(E.sala(), 420); };
  celular.addEventListener("change", ajeitar);
  E.modo = (m) => { for (const [i, b] of [...modos.children].entries()) b.setAttribute("aria-pressed", String(["volta", "planta", "pe"][i] === m)); if (m === "pe") { abrirApresentar.andar(E); return; } vistaDaPessoa = false; if (palco.modo === "pe") palco.sairDoPe(); palco.mudarModo(m); palco.mostrarTudo(E.sala()); marcar(); atualizarBarra(); };
  const bNomes = botao({ icone: "bi-tag", titulo: "Mostrar o nome de cada coisa", classe: "aq-botao--icone", ligado: true, aoClicar: () => { const v = !medidas.ligado.nomes; medidas.ligar({ nomes: v }); bNomes.setAttribute("aria-pressed", String(v)); } }), bCotas = botaoDasMedidas(medidas);
  // o que gira, balança e solta bolinhas: ligado por padrão; o botão só aparece quando a sala tem alguma coisa que se mexe
  const bVida = botao({ icone: "bi-wind", titulo: "Movimento", classe: "aq-botao--icone", ligado: true, aoClicar: () => { if (palco.vida) palco.vida(!palco.vida()); acertaVida(); } });
  function acertaVida() { const v = palco.vida ? !!palco.vida() : false; bVida.hidden = !(palco.temVida && palco.temVida()); bVida.setAttribute("aria-pressed", String(v)); bVida.title = v ? "Movimento ligado: parar as peças" : "Movimento parado: ligar as peças"; bVida.setAttribute("aria-label", "Movimento"); }
  /* ------------------------------------------------ o mapa e a barra: chegar onde se quer com um toque */
  const mapa = criarMapa({ raiz, palco, doc: () => E.doc, catalogo: E.catalogo, focar: (id) => { if (palco.modo === "planta") E.modo("volta"); E.escolher(id); E.focar(id); }, tudo: () => E.verTudo(), planta: () => E.modo("planta"), andar: (x, z) => palco.andarAte(x, z) }); E.mapa = mapa;
  const quem = el("button", { type: "button", class: "aq-quem", title: "Escolher a área que quer ver", on: { click: () => mapa.abrir() } }), bLado = botao({ icone: "bi-arrow-90deg-right", titulo: "Ver o outro lado", classe: "aq-botao--icone aq-so-perto", aoClicar: () => { if (palco.foco) E.focar(palco.foco.userData.id, (voltas + 90) % 360); } });
  // no toque, um dedo leva a sala; quem prefere, troca para girar
  const bDedo = botao({ icone: "bi-arrows-move", texto: "Mover", titulo: "O que um dedo faz na tela", classe: "aq-dedo", aoClicar: () => { palco.dedos.dedo = palco.dedos.dedo === "girar" ? "mover" : "girar"; acertaDedo(); } });
  function acertaDedo() { const g = palco.dedos.dedo === "girar"; bDedo.querySelector("i").className = "bi " + (g ? "bi-arrow-repeat" : "bi-arrows-move"); bDedo.querySelector("span").textContent = g ? "Girar" : "Mover"; bDedo.setAttribute("aria-label", `Um dedo ${g ? "gira" : "move"} a sala. Tocar troca.`); }
  const bMapa = botao({ icone: "bi-map", titulo: "Mapa da sala", classe: "aq-botao--icone", ligado: true, aoClicar: () => { mapa.mostrar(!mapa.visivel); bMapa.setAttribute("aria-pressed", String(mapa.visivel)); } });
  const mostrar = el("div", { class: "aq-mostrar" }, bNomes, bCotas, bVida, bMapa), bMostrar = botao({ icone: "bi-eye", titulo: "O que aparece na tela", classe: "aq-botao--icone aq-abre-mostrar", ligado: false, aoClicar: () => abreMostrar(!mostrar.classList.contains("aq-mostrar--aberto")) });
  function abreMostrar(sim) { mostrar.classList.toggle("aq-mostrar--aberto", sim); bMostrar.setAttribute("aria-pressed", String(sim)); bMostrar.setAttribute("aria-expanded", String(sim)); }
  raiz.addEventListener("pointerdown", (e) => { if (mostrar.classList.contains("aq-mostrar--aberto") && !e.target.closest(".aq-mostrar, .aq-abre-mostrar")) abreMostrar(false); }, true);
  for (const b of mostrar.querySelectorAll("button")) if (!b.querySelector("span")) b.append(el("span", { class: "aq-mostrar-nome", text: b === bNomes ? "Nomes" : b === bVida ? "Movimento" : "Mapa" }));
  barra.append(botao({ icone: "bi-chevron-left", titulo: "O anterior, de frente", classe: "aq-botao--icone aq-so-perto", aoClicar: () => E.passar(-1) }), quem, botao({ icone: "bi-chevron-right", titulo: "O próximo, de frente", classe: "aq-botao--icone aq-so-perto", aoClicar: () => E.passar(1) }), bLado, el("span", { class: "aq-barra-risco" }), bDedo, botao({ icone: "bi-arrows-fullscreen", titulo: "Ver a sala toda", classe: "aq-botao--icone", aoClicar: E.verTudo }), bMostrar, mostrar);
  function atualizarBarra() { const id = palco.foco ? palco.foco.userData.id : [...sel][0], o = id && E.objeto(id); ordem = ordem.length ? ordem : sequencia(E.doc, E.catalogo); const i = ordem.indexOf(id); quem.replaceChildren(icone(o ? "bi-zoom-in" : "bi-geo-alt-fill"), el("span", {}, o ? E.nome(o) : "Ir para…", el("small", { text: o ? `${i >= 0 ? `${i + 1} de ${ordem.length}` : ""}${celular.matches ? "" : `${i >= 0 ? " · " : ""}${medidaDe(o)}`}` : ordem.length ? "escolha a área" : "a sala está vazia" }))); bLado.disabled = !palco.foco; for (const b of barra.querySelectorAll(".aq-so-perto")) if (b !== bLado) b.disabled = !ordem.length; }
  E.ao("mudou", () => mapa.atualizar()); E.ao("desenhou", () => { mapa.atualizar(); acertaVida(); });
  E.ao("mudou", () => { ordem = []; atualizarBarra(); }); E.ao("conferiu", () => { acertaVida(); setTimeout(acertaVida, 600); }); E.ao("escolha", atualizarBarra);
  criarCabeca(E); criarColecao(E); const inspetor = criarInspetor(E, caixaInspetor), montador = criarMontador(E); E.montar = (id, b) => montador.abrir(id, b);
  E.ao("escolha", () => { const quer = sel.size > 0 || E.ladoEscolhido !== null; const antes = caixaInspetor.hidden; caixaInspetor.hidden = !quer; if (quer) { inspetor(); if (celular.matches && painel) E.abrirPainel(null); } else caixaInspetor.classList.remove("aq-aberto"); if (antes !== caixaInspetor.hidden && !celular.matches) ajeitar(); });
  palco.cobertos.add(() => (celular.matches && !caixaInspetor.hidden ? caixaInspetor : null)); for (const q of raiz.querySelectorAll(".aq-topo > *")) palco.cobertos.add(() => q);

  /* ================================================== o teclado */
  const digita = (e) => /^(input|textarea|select)$/i.test(e.target.tagName || "") || e.target.isContentEditable;
  document.addEventListener("keydown", (e) => {
    if (digita(e) || raiz.querySelector(".aq-janela-fundo, .aq-cinema") || palco.modo === "pe") return; if (montador.aberto && !(e.ctrlKey || e.metaKey)) return; const k = e.key.toLowerCase(), ctrl = e.ctrlKey || e.metaKey, p = e.shiftKey ? 0.5 : 0.05;
    const f = ctrl ? { z: () => (e.shiftKey ? E.refazer() : E.desfazer()), y: E.refazer, d: () => E.duplicar(), c: String(getSelection()) || !sel.size ? null : () => { copiados = E.escolhidos().map(copiar); avisar("info", copiados.length > 1 ? `${copiados.length} coisas copiadas` : `${E.nome(copiados[0])}: copiado`, "Ctrl+V põe outra igual."); }, v: copiados.length ? () => E.duplicar(copiados) : null, s: () => E.guardar(), a: () => E.escolher(E.doc.objetos.map((o) => o.id)) }[k] : { delete: () => sel.size && E.tirar([...sel]), backspace: () => sel.size && E.tirar([...sel]), r: () => E.girar(e.shiftKey ? -90 : 90), q: () => E.girar(-15), e: () => E.girar(15), f: () => sel.size && E.focar([...sel][0]), h: E.verTudo, escape: () => { if (palco.foco) E.verTudo(); else E.escolher([]); }, arrowleft: () => sel.size && E.andar(-p, 0), arrowright: () => sel.size && E.andar(p, 0), arrowup: () => sel.size && E.andar(0, -p), arrowdown: () => sel.size && E.andar(0, p), pageup: () => E.passar(-1), pagedown: () => E.passar(1) }[k];
    if (f) { e.preventDefault(); f(); }
  });

  /* ================================================== abrir */
  mostrarNome(); iniciarOpcoes(E); estado("salvo"); botoesDaHistoria(); desenharSala(); arrumarMargens(); mapa.atualizar(); palco.mostrarTudo(E.sala(), 0); atualizarBarra(); await palco.comecar();
  espera.classList.add("aq-abrindo--foi"); setTimeout(() => espera.remove(), 700);
  const q = new URLSearchParams(location.search); if (q.has("gerar") || q.has("comecar") || !E.doc.objetos.length) E.abrirPainel("gerar");
  if (q.has("gerar") || q.has("comecar")) history.replaceState(null, "", location.pathname);
  E.desenharTudo({ sala: false }); setTimeout(conferir, 60); await E.pronto; raiz.dataset.pronto = "1"; import("./para-cadastro.js").then((m) => m.ligarNoEditor(E)).catch(() => {}); return E;
}
