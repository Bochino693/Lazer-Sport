/* ======================================================================
   MONTAR UMA MÁQUINA no montador de objeto: escolhe o gabinete, a medida, a
   cor da chapa e da luz, e troca a arte de cada face pela de vocês.

   O desenho é o mesmo do Montar espaço kids 3D: maquina-nossa.js veste o
   gabinete com as cores e as faces de vocês; aqui fica a tela.

     { tipo: "maquina", modelo, nome, w, d, h, cores: { cor, borda, led… },
       faces: { frente: { imagem } | { cor } | { texto, cor, fundo } },
       liso (sem os adesivos da foto), estimada (a medida é estimada),
       produto (o do cadastro de onde ela partiu) }

     desenharMaquina(E, o, op)   -> o grupo, como a cena devolve
     painelDaMaquina(E, o)       -> os cartões do inspetor
     abrirGaleria(E, op)         -> a janela com os gabinetes
     virarMinha(E, o)            a máquina do cadastro vira uma de vocês
   ====================================================================== */
import * as M from "./motor.js";
import { maquinaDo } from "./maquinas3d.js";
import { vestida, arteDe, eSimples, coresDe, CORES_DA_MAQUINA as CORES } from "./maquina-nossa.js";
import { plantar } from "./vida.js";
import { el, icone, botao, fichas, campoMedida, campoTexto, interruptor, paleta, secao, janela, avisar } from "./ui.js";

const FACES = { letreiro: "Letreiro", frente: "Frente", tela: "Tela", esq: "Lado esquerdo", dir: "Lado direito", lado: "Lados", lado2: "Lado de trás", comando: "Painel de comando", coluna: "Coluna", fundo: "Fundo", painel: "Painel", traseira: "Traseira", tampo: "Tampo", longo: "Lado comprido", curto: "Lado curto", vao: "Vão", porta: "Porta", banco: "Banco", testa: "Testeira", dentro: "Dentro", placa: "Placa", nome: "Nome", faixa: "Faixa", corpo: "Corpo", cara: "Rosto", caixa: "Caixa", beira: "Beirada", teto: "Teto", tambor: "Tambor", roda: "Roda", piso: "Piso", perna: "Pé", mesa: "Mesa", grama: "Campo", assento: "Assento", aba: "Aba" };
const nomeDaFace = (k) => FACES[k] || k.replace(/^./, (c) => c.toUpperCase()).replace(/-|(\d)/g, " $1");
const galeriaDe = (E) => E.dados.maquinas || [], modeloDe = (E, k) => galeriaDe(E).find((m) => m.modelo === k);
/** O nome que a pessoa deu, ou o do gabinete. */
export const nomeDaMaquina = (E, o) => o.nome || (modeloDe(E, o.modelo) || {}).nome || "Máquina";

export function novaMaquina(E, modelo, extra = {}) {
  const m = modeloDe(E, modelo), [h, w, d] = m ? m.medidas : [1.8, 0.7, 0.8];
  return { id: M.novoId(), tipo: "maquina", modelo, nome: extra.nome || (m ? m.nome : "Máquina"), x: 0, y: 0, z: 0, r: 0, w, d, h, cores: {}, faces: {}, ...(m && m.produto ? { produto: m.produto } : {}), ...(!m || m.estimada ? { estimada: true } : {}), ...extra };
}

/* ------------------------------------------------ o desenho */
/** A imagem enviada para uma face; enquanto não chega, a face fica na cor da chapa. */
const daImagem = (E, id) => { const i = (E.dados.imagens || []).find((q) => Number(q.id) === Number(id)); return i ? arteDe(E.libs.T, i.url) : null; };
export function desenharMaquina(E, o, { aoChegar = null } = {}) {
  const suas = o.faces || {}, g = new E.libs.T.Group(), m = vestida(E.libs.T, E.cena.ferramentas, { modelo: o.modelo, w: o.w, d: o.d, h: o.h, cores: o.cores, liso: !!o.liso, nome: o.nome, faces: (nome) => { const f = suas[nome]; if (!f) return null; if (f.imagem) { const t = daImagem(E, f.imagem); return t ? { textura: t } : null; } return f; } });
  g.userData.id = o.id; g.add(m); g.userData.faces = m.userData.faces.sort((a, b) => ordem(a.nome) - ordem(b.nome)); g.userData.espera = m.userData.espera.then(() => { E.palco.pedir(true); if (aoChegar) aoChegar(g); }); plantar(E.libs.T, g); E.cena.posicionar(g, o); return g;
}
const ordem = (n) => { const i = Object.keys(FACES).indexOf(n); return i < 0 ? 99 : i; };

/* ------------------------------------------------ o painel */
export function painelDaMaquina(E, o) {
  const fabrica = coresDe(o.modelo), g = E.grupos.get(o.id), faces = (g && g.userData.faces) || [], mexe = (f) => E.mexer([o.id], f), med = (nome, k, lim) => campoMedida({ rotulo: nome, valor: o[k], min: lim[0], max: lim[1], passo: 0.05, aoMudar: (v) => mexe((q) => { q[k] = v; }) }), base = modeloDe(E, o.modelo);
  const s = [secao("Medidas", el("div", { class: "aq-grade3" }, med("Largura", "w", [0.2, 8]), med("Fundo", "d", [0.2, 8]), med("Altura", "h", [0.2, 6])), interruptor({ rotulo: "Medida estimada", sub: o.estimada ? "sai escrito nas folhas até alguém medir" : "medida conferida", valor: !!o.estimada, aoMudar: (v) => mexe((q) => { if (v) q.estimada = true; else delete q.estimada; }) }))];
  const abaixo = el("div"), linha = el("div", { class: "aq-amostras of-nomeadas" }), chaves = Object.keys(fabrica); let aberta = "";
  const abre = (k) => { aberta = aberta === k ? "" : k; for (const b of linha.children) b.setAttribute("aria-pressed", String(b.dataset.k === aberta)); abaixo.replaceChildren(aberta ? paleta({ valor: (o.cores || {})[k] || fabrica[k], semCor: "A cor de fábrica", rotulo: CORES[k], aoEscolher: (c) => { E.mexer([o.id], (q) => { q.cores = { ...(q.cores || {}) }; if (c) q.cores[k] = c; else delete q.cores[k]; }, { leve: true }); const b = linha.querySelector(`[data-k="${k}"] i`); if (b) b.style.background = c || fabrica[k]; clearTimeout(abre.t); abre.t = setTimeout(E.fechar, 420); } }) : ""); };
  for (const k of chaves) linha.append(el("button", { type: "button", dados: { k }, "aria-pressed": "false", on: { click: () => abre(k) } }, el("i", { class: "aq-cor", estilo: { background: (o.cores || {})[k] || fabrica[k] } }), el("span", { text: CORES[k] }))); s.push(secao("Cores", linha, abaixo));
  if (faces.length) s.push(secao("Arte de cada face", el("p", { class: "aq-mini", text: "Toque numa face para trocar. Use só arte de vocês ou com licença." }), el("div", { class: "of-faces" }, faces.map((f) => { const q = (o.faces || {})[f.nome], im = q && q.imagem && (E.dados.imagens || []).find((i) => Number(i.id) === Number(q.imagem)); return el("button", { type: "button", title: `Trocar: ${nomeDaFace(f.nome)}`, on: { click: () => trocarFace(E, o, f) } }, q && q.texto ? el("span", { class: "of-face-texto", estilo: { background: q.fundo || "", color: q.cor || "" }, text: q.texto }) : im || (!o.liso && !q && f.url) ? el("img", { src: im ? im.url : f.url, alt: "", loading: "lazy" }) : el("span", { class: "of-face-cor", estilo: { background: (q && q.cor) || (o.cores || {}).cor || fabrica.cor || "" } }), el("strong", { text: nomeDaFace(f.nome) })); })),
    interruptor({ rotulo: eSimples(o.modelo) ? "Faces lisas" : "Sem os adesivos da foto", sub: "começa lisa, na cor da chapa", valor: !!o.liso, aoMudar: (v) => mexe((q) => { if (v) q.liso = true; else delete q.liso; }) })));
  s.push(secao("O gabinete", el("p", { class: "aq-mini", text: base ? `${base.nome}. ${eSimples(o.modelo) ? "Desenho simples: vai escrito que é ilustrativo." : "Feito da foto do site: vai escrito que é ilustrativo."}` : "" }), botao({ icone: "bi-arrow-left-right", texto: "Trocar o gabinete", titulo: "Outro formato; o nome e as cores ficam", aoClicar: () => abrirGaleria(E, { titulo: "Trocar o gabinete", aoEscolher: (k) => { const n = novaMaquina(E, k); mexe((q) => { q.modelo = k; q.w = n.w; q.d = n.d; q.h = n.h; q.faces = {}; if (n.produto) q.produto = n.produto; else delete q.produto; if (n.estimada) q.estimada = true; else delete q.estimada; }); } }) })));
  return s;
}
/** A janela de uma face: a arte enviada, um texto, só a cor, ou a da foto de volta. */
function trocarFace(E, o, face) {
  const j = janela(E.raiz, { titulo: nomeDaFace(face.nome), sub: `Mais ou menos ${face.prop >= 1 ? `${M.metros(Math.round(face.prop * 10) / 10)} vezes mais larga que alta` : `${M.metros(Math.round(10 / face.prop) / 10)} vezes mais alta que larga`}. A arte cobre a face inteira.`, classe: "of-janela-face" }), atual = (o.faces || {})[face.nome], por = (v) => { E.mexer([o.id], (q) => { q.faces = { ...(q.faces || {}) }; if (v) q.faces[face.nome] = v; else delete q.faces[face.nome]; }); };
  const grade = el("div", { class: "of-artes" }), mostrar = () => grade.replaceChildren(el("button", { type: "button", class: "of-enviar", on: { click: enviar } }, icone("bi-cloud-arrow-up"), el("strong", { text: "Enviar uma arte" }), el("small", { text: "PNG, JPG ou WEBP" })), ...(E.dados.imagens || []).map((i) => el("button", { type: "button", "aria-pressed": String(!!(o.faces || {})[face.nome] && Number(o.faces[face.nome].imagem) === Number(i.id)), title: i.legenda || "Usar esta arte", on: { click: () => { por({ imagem: Number(i.id) }); j.fechar(); } } }, el("img", { src: i.url, alt: i.legenda || "Arte enviada", loading: "lazy" })))); mostrar();
  async function enviar() { const id = await E.enviarArte(); if (id) { por({ imagem: id }); j.fechar(); } }
  const tx = campoTexto({ rotulo: "Escrever", valor: (atual && atual.texto) || (["letreiro", "placa", "nome"].includes(face.nome) ? o.nome || "" : ""), limite: 30, dica: "O nome da máquina" }); let corT = (atual && atual.texto && atual.cor) || "#ffffff", fundoT = (atual && atual.fundo) || (o.cores || {}).cor || "#17191e";
  j.corpo.append(grade, secao("Ou um texto", tx, el("div", { class: "aq-grade2" }, el("div", { class: "aq-campo" }, el("span", { text: "Letra" }), paleta({ valor: corT, aoEscolher: (c) => { corT = c; } })), el("div", { class: "aq-campo" }, el("span", { text: "Fundo" }), paleta({ valor: fundoT, aoEscolher: (c) => { fundoT = c; } }))), botao({ icone: "bi-fonts", texto: "Pôr o texto", classe: "aq-botao--ok", aoClicar: () => { const v = tx.campo.value.trim(); if (!v) { tx.campo.focus(); return; } por({ texto: v, cor: corT, fundo: fundoT }); j.fechar(); } })), secao("Ou só uma cor", paleta({ valor: atual && !atual.texto && atual.cor, aoEscolher: (c) => { if (c) { por({ cor: c }); j.fechar(); } } })));
  if (atual) j.pe.append(botao({ icone: "bi-arrow-counterclockwise", texto: o.liso ? "Voltar à cor da chapa" : "Voltar à arte da foto", aoClicar: () => { por(null); j.fechar(); } }));
}

/* ------------------------------------------------ os gabinetes */
/** A janela com os gabinetes, por tipo. `aoEscolher(modelo)`. */
export function abrirGaleria(E, { titulo = "Qual máquina?", sub = "Escolha a mais parecida. A medida, as cores e a arte você muda depois.", tipo = "", aoEscolher }) {
  let aba = tipo, busca = ""; const j = janela(E.raiz, { titulo, sub, classe: "of-galeria" }), lista = el("div", { class: "aq-els of-modelos" }), limpo = (s) => String(s).normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
  const olho = new IntersectionObserver((l) => { for (const x of l) if (x.isIntersecting) { olho.unobserve(x.target); const m = x.target.__m, q = x.target.querySelector(".aq-el-foto"); E.fotoDe("maq-" + m.modelo, () => [novaMaquina(E, m.modelo)]).then((u) => { if (u && q.isConnected) { q.replaceChildren(el("img", { src: u, alt: "" })); q.classList.add("aq-el-foto--pronta"); } }); } }, { root: j.corpo, rootMargin: "160px" });
  const mostrar = () => { const l = galeriaDe(E).filter((m) => (!aba || m.tipo === aba) && (!busca || limpo(m.nome).includes(limpo(busca)))); lista.replaceChildren(...(l.length ? l.map((m) => { const [h, w, d] = m.medidas, c = el("div", { class: "aq-el" }, el("button", { type: "button", title: m.nome, on: { click: () => { j.fechar(); aoEscolher(m.modelo); } } }, el("span", { class: "aq-el-foto" }, icone("bi-joystick")), el("strong", { text: m.nome }), el("small", {}, el("span", { text: `${M.metros(w)} × ${M.metros(d)}` }), el("span", { text: `alt. ${M.metros(h)} m` }), m.estimada ? el("span", { text: "medida estimada" }) : null))); c.__m = m; olho.observe(c); return c; }) : [el("p", { class: "aq-vazio", text: "Nenhum gabinete com esse nome." })])); };
  const campo = campoTexto({ dica: "Buscar pelo nome" }); campo.campo.setAttribute("aria-label", "Buscar"); campo.campo.addEventListener("input", () => { busca = campo.campo.value; mostrar(); });
  j.corpo.append(fichas({ classe: "aq-abas", rotulo: "Tipo", valor: aba, opcoes: [{ v: "", nome: "Todas" }, ...(E.dados.tipos_de_maquina || [])], aoMudar: (v) => { aba = v; mostrar(); } }), campo, lista); mostrar(); return j;
}
/** A máquina do cadastro vira uma de vocês, no mesmo lugar: a mesma medida e as mesmas artes, para trocar o que quiser. */
export function virarMinha(E, o) {
  const i = M.itemDe(o.ref, E.catalogo) || {}, m = maquinaDo(i), vai = (modelo) => { const n = novaMaquina(E, modelo, { nome: `${i.nome || "Máquina"} (nossa)`.slice(0, 60), x: o.x, y: o.y || 0, z: o.z, r: o.r || 0 }); if (m) Object.assign(n, { w: o.w, d: o.d, h: o.h, produto: Number(i.id) || n.produto }); E.doc.objetos[E.doc.objetos.indexOf(o)] = n; E.desenharTudo(); E.fechar(); E.escolher(n.id); avisar("sucesso", "Agora é sua", "Troque a cor, a arte de cada face e o nome.", { rotulo: "Desfazer", aoClicar: E.desfazer }); };
  if (m) vai(m.slug); else abrirGaleria(E, { titulo: "Qual gabinete é o mais parecido?", sub: `${i.nome || "Esta máquina"} ainda não tem desenho próprio aqui.`, aoEscolher: vai });
}
