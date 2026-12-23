/* ======================================================================
   A PARTE NA MÃO: o que se faz com uma peça só de um brinquedo (a atração do
   parque, a parte do brinquedão, a peça do mundo de bolinhas).

   É daqui que saem os botões da ficha, do montador e as teclas: mudar de lugar,
   virar, tamanho, cor, trocar, copiar e tirar. Tudo vale só para a peça da vez,
   na conta de mexer.js; o brinquedo inteiro tem os botões dele, com o nome dele.

     E.partes = criarPartes(E)
   ====================================================================== */
import { BLOCOS, FECHOS, blocosDa, medidasDe, moduloDe, eAberta } from "./blocos.js";
import { PROVAS_NINJA, NIVEIS_DO_PULO } from "./parque.js";
import { ESPORTES, LOJAS_DA_VILA, NOMES_DAS_LOJAS } from "./casa.js";
import { comoElemento, crescerPara, melhorLugar, nomeDoBloco, pintavel, religar } from "./elementos.js";
import { pecasDaArea } from "./estruturas.js";
import { aplicarPlano, planoDaEscada, planoDeMedir, planoDeMover, planoDePor, planoDePorEm, planoDeTirar, planoDeTrocar, planoDeVirar, semEscada } from "./mexer.js";
import { maquinasSoltas, metros } from "./motor.js";
import { avisar, botao, campoTexto, el, fichas, icone, janela, paleta, vazio } from "./ui.js";
import { fichaDaVida, fotosDosFeitios, rotuloDaCor } from "./montador.js";

/** Como a pessoa chama cada pedaço, em cada tipo de brinquedo. */
const CHAMA = {
  parque: { uma: "atração", varias: "atrações", todo: "o parque", do: "do parque", no: "no parque", inteiro: "o parque inteiro", montar: "Montar o parque" },
  mundo: { uma: "peça", varias: "peças", todo: "o mundo de bolinhas", do: "do mundo", no: "no mundo de bolinhas", inteiro: "o mundo inteiro", montar: "Montar o mundo de bolinhas" },
  blocos: { uma: "parte", varias: "partes", todo: "o brinquedão", do: "do brinquedão", no: "no brinquedão", inteiro: "o brinquedão inteiro", montar: "Montar o brinquedão" },
};
export const comoChama = (o) => CHAMA[o.area] || CHAMA.blocos;
const LADOS = [["frente", "Frente"], ["tras", "Fundo"], ["esq", "Esquerda"], ["dir", "Direita"]];
export const SETAS = { frente: "bi-arrow-down", tras: "bi-arrow-up", esq: "bi-arrow-left", dir: "bi-arrow-right" };
const FUNDOS = { estadio: "Estádio", torcida: "Torcida", nenhum: "Só rede" }, RODA = ["frente", "esq", "tras", "dir"], RAD = Math.PI / 180;
/** O ponto da sala, em módulos do brinquedo (com vírgula). */
export function emModulos(o, x, z) { const [mx, mz] = moduloDe(o), pc = medidasDe(o.area).coluna, dx = x - o.x, dz = z - o.z, s = Math.sin((o.r || 0) * RAD), c = Math.cos((o.r || 0) * RAD); return [(dx * c - dz * s + o.w / 2 - pc / 2) / mx, (dx * s + dz * c + o.d / 2 - pc / 2) / mz]; }
/** Ela tem mais de um tamanho? */
export const estica = (b) => { const m = BLOCOS[b.t]; return !(m.max && m.max[0] === m.min[0] && m.max[1] === m.min[1]); };
export const temLado = (b) => !!BLOCOS[b.t].vira;

export function criarPartes(E) {
  const preso = (o) => { if (!o.travado) return false; avisar("aviso", "Está travado", `Destrave ${comoChama(o).todo} para mexer nele.`); return true; };
  /** O plano vale: o 3D, o mapa e a ficha acompanham, e fica um passo no desfazer. */
  function fazer(o, plano, { naoCoube = "" } = {}) {
    if (!plano) { if (naoCoube) avisar("aviso", "Não coube", naoCoube); return null; } if (plano.igual) { E.tocarBloco(o, plano.b); return plano.b; }
    const b = aplicarPlano(o, plano), notas = o.area === "mundo" ? religar(o, b || null) : []; E.blocoTocado = b && o.blocos.includes(b) ? { id: o.id, b } : null; E.mudou({ ids: [o.id] }); E.avisa("escolha");
    if (plano.trocou.some((q) => q.t === "entrada")) avisar("info", "A escada mudou de beira", "Ela foi para o lugar livre mais perto. Arraste se quiser outro."); else if (notas.length) avisar("info", "A ponte mudou", notas.join(" ")); return b;
  }
  const P = {
    fazer, preso,
    mover: (o, b, x, z) => !preso(o) && fazer(o, planoDeMover(o, b, x, z), { naoCoube: `${nomeDoBloco(b)} não cabe ali.` }),
    /** Um passo para o lado (as setas do teclado): anda até o próximo lugar que vale. */
    passo(o, b, dx, dz) { if (preso(o)) return null; for (let k = 1; k < 40; k++) { const x = b.x + dx * k, z = b.z + dz * k; if (x < 0 || z < 0 || x + b.w > o.nx || z + b.d > o.nz) return null; const p = planoDeMover(o, b, x, z); if (p && !p.igual) return fazer(o, p); } return null; },
    medir: (o, b, q) => !preso(o) && fazer(o, planoDeMedir(o, b, q), { naoCoube: "Esse tamanho não cabe entre as vizinhas." }),
    /** Um módulo a mais ou a menos: cresce para a direita (ou para a frente) e, sem lugar, para o outro lado. */
    planoDeCrescer(o, b, eixo, n) { const [c, t, total] = eixo === "x" ? ["x", "w", o.nx] : ["z", "d", o.nz], l = n > 0 ? [0, -n] : [0]; for (const k of l) { const q = { x: b.x, z: b.z, w: b.w, d: b.d }; q[c] += k; q[t] += n; if (q[c] < 0 || q[c] + q[t] > total || q[t] < 1) continue; const p = planoDeMedir(o, b, q); if (p) return p; } return null; },
    virar(o, b, v) {
      if (preso(o)) return null; if (temLado(b)) return fazer(o, planoDeVirar(o, b, v || RODA[(RODA.indexOf(b.vira || BLOCOS[b.t].padrao || "frente") + 1) % 4]), { naoCoube: "Virada assim ela não cabe aqui." });
      for (const [dx, dz] of [[0, 0], [-1, 0], [0, -1], [1, 0], [0, 1], [-2, 0], [0, -2]]) { const q = { x: b.x + dx, z: b.z + dz, w: b.d, d: b.w }; if (q.x < 0 || q.z < 0 || q.x + q.w > o.nx || q.z + q.d > o.nz) continue; const p = planoDeMedir(o, b, q); if (p) return fazer(o, p); } return fazer(o, null, { naoCoube: "Deitada para o outro lado ela não cabe aqui." });
    },
    podeVirar: (b) => temLado(b) || b.w !== b.d,
    /** Só a peça da vez sai. A última do brinquedo leva o brinquedo; a única escada fica. */
    tirar(o, b) {
      if (preso(o)) return false; const nome = nomeDoBloco(b); if (o.blocos.length < 2) { E.tirar(o.id); return true; } const p = planoDeTirar(o, b); if (!p) { avisar("aviso", "A escada fica", "É por ela que se entra no parque. Para mudar de lugar, arraste a escada para outra beira."); return false; }
      fazer(o, p); if (E.objeto(o.id)) avisar("info", `${nome}: tirado`, `O resto ${comoChama(o).do} ficou como estava.`, { rotulo: "Desfazer", aoClicar: () => E.desfazer() }); return true;
    },
    /** Mais uma, no melhor lugar. O brinquedão e o mundo aumentam se não houver vaga; no parque ela entra por cima das camas. */
    por(o, base) {
      if (preso(o)) return null; const M = BLOCOS[base.t], n = { ...(M.vira ? { vira: M.padrao || "frente" } : {}), ...(base.t === "loja" ? { loja: LOJAS_DA_VILA[o.blocos.filter((q) => q.t === "loja").length % LOJAS_DA_VILA.length] } : {}), ...base };
      if (o.area === "parque") return fazer(o, planoDePor(o, n), { naoCoube: `Não há lugar para ${nomeDoBloco(n)}. Tire uma atração ou aumente o parque.` });
      const livre = melhorLugar(o, n, E.doc.espaco, E.doc.tema) || (M.camada === 0 || M.camada === 2 ? crescerPara(o, n, E.limites(o, "w")[1]) : null); if (!livre) { avisar("aviso", M.liga ? `${M.nome}: não há duas peças altas de frente` : `${nomeDoBloco(n)} não coube`, M.liga ? "Deixe duas peças altas na mesma linha, com espaço no meio." : `Tire uma ${comoChama(o).uma}, diminua a vizinha ou aumente ${comoChama(o).todo}.`); return null; }
      return fazer(o, { blocos: [...o.blocos, livre], b: livre, trocou: [] });
    },
    /** Onde a mão soltou, em módulos. */
    porEm: (o, base, x, z) => !preso(o) && fazer(o, planoDePorEm(o, base, x, z), { naoCoube: `${nomeDoBloco(base)} não cabe ali.` }),
    copiar(o, b) { const { x, z, ...base } = b; void x; void z; return P.por(o, JSON.parse(JSON.stringify(base))); },
    trocar(o, b, t) { if (preso(o)) return null; const mais = t === "loja" ? { loja: "mercadinho" } : {}, p = planoDeTrocar(o, b, t, mais); return fazer(o, p, { naoCoube: `${nomeDoBloco({ t })} não cabe no lugar de ${nomeDoBloco(b)}.` }); },
    semEscada, porEscada(o) { if (preso(o)) return null; const b = fazer(o, planoDaEscada(o), { naoCoube: "Não há beira livre para a escada." }); if (b) avisar("sucesso", "A escada voltou", "Arraste para outra beira, se quiser."); return b; },
    bEscada: (o) => botao({ icone: "bi-door-open", texto: "Pôr a escada de volta", classe: "aq-botao--ok", desligado: !!o.travado, aoClicar: () => P.porEscada(o) }),

    /** A foto de cada tipo de peça (a mesma da aba Elementos). */
    foto(t, classe = "") { const m = BLOCOS[t], q = el("span", { class: "aq-el-foto " + classe, estilo: { "--cor": m.cor } }, icone(m.icone)); E.fotoDe("el-" + t, () => [E.elemento(t)]).then((u) => { if (u) { q.replaceChildren(el("img", { src: u, alt: "", draggable: "false" })); q.classList.add("aq-el-foto--pronta"); } }).catch(() => null); return q; },
    /** Os cartões com foto e nome. `serve(t, m)` escolhe quais; `ouvir(t)` devolve os eventos do cartão. */
    galeria: (o, { serve = () => true, ouvir, rotulo, vez = "" }) => el("div", { class: "aq-galeria", role: "group", "aria-label": rotulo }, Object.entries(blocosDa(o.area)).filter(([t, m]) => serve(t, m)).map(([t, m]) => el("button", { type: "button", "aria-pressed": vez ? String(vez === t) : null, title: `${nomeDoBloco({ t })}${m.sub ? ": " + m.sub : ""}`, on: ouvir(t) }, P.foto(t), el("strong", { text: nomeDoBloco({ t }) })))),
    trocarPor(o, b) {
      const j = janela(E.raiz, { titulo: `Trocar ${nomeDoBloco(b)}`, sub: `A nova ${comoChama(o).uma} entra no mesmo lugar.`, classe: "aq-janela--larga" }), cam = BLOCOS[b.t].camada;
      j.corpo.append(P.galeria(o, { rotulo: "Trocar por", serve: (t, m) => t !== b.t && !m.liga && (eAberta(o.area) || (m.camada === 1) === (cam === 1)), ouvir: (t) => ({ click: () => { j.fechar(); P.trocar(o, b, t); } }) }));
    },
    /** A máquina dá lugar a outra do site, no mesmo ponto e virada para o mesmo lado. */
    trocarMaquina(o) {
      const j = janela(E.raiz, { titulo: `Trocar ${E.nome(o)}`, sub: "A nova entra no mesmo lugar, na medida do cadastro.", classe: "aq-janela--larga" }), busca = campoTexto({ rotulo: "Procurar", valor: "", limite: 60, dica: "Nome da máquina" }), lista = el("div", { class: "aq-galeria" }), limpo = (t) => String(t).normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
      const pe = E.sala().pe, l = maquinasSoltas(E.catalogo).filter((i) => String(i.id) !== String(o.ref)).map((i) => { const [h, w, d] = i.medidas; return { i, h, w, d, longe: Math.abs(w - o.w) + Math.abs(d - o.d) }; }).filter((q) => q.h <= pe).sort((a, b) => a.longe - b.longe);
      const mostrar = () => { const t = limpo(busca.campo.value.trim()), q = l.filter(({ i }) => !t || limpo(`${i.nome} ${i.tambem || ""}`).includes(t)); lista.replaceChildren(...(q.length ? q.map(({ i, w, d }) => el("button", { type: "button", on: { click: () => { j.fechar(); E.trocarItem(o, i.id); } } }, i.capa ? el("span", { class: "aq-el-foto aq-el-foto--pronta" }, el("img", { src: i.capa, alt: "", loading: "lazy" })) : el("span", { class: "aq-el-foto" }, icone("bi-joystick")), el("strong", { text: i.nome }), el("small", { text: `${metros(w)} × ${metros(d)} m` }))) : [vazio("bi-search", "Nada com esse nome.")])); };
      busca.campo.addEventListener("input", mostrar); mostrar(); j.corpo.append(busca, lista);
    },

    /** Largura e fundo, de um em um módulo, com a medida em metros. */
    tamanho(o, b) {
      if (!estica(b)) return el("p", { class: "aq-mini", text: "Tem tamanho único." }); const [mx, mz] = moduloDe(o), passo = (rotulo, eixo, metro) => { const vai = (n) => P.planoDeCrescer(o, b, eixo, n), menos = vai(-1), mais = vai(1); return el("div", { class: "aq-passo" }, el("span", { text: rotulo }), el("div", {}, botao({ icone: "bi-dash-lg", titulo: `Diminuir: ${rotulo.toLowerCase()}`, classe: "aq-botao--icone", desligado: !menos || !!o.travado, aoClicar: () => fazer(o, menos) }), el("output", { text: `${metros(metro)} m` }), botao({ icone: "bi-plus-lg", titulo: `Aumentar: ${rotulo.toLowerCase()}`, classe: "aq-botao--icone", desligado: !mais || !!o.travado, aoClicar: () => fazer(o, mais) }))); };
      return el("div", { class: "aq-grade2" }, passo("Largura", "x", b.w * mx), passo("Fundo", "z", b.d * mz));
    },
    lado: (o, b) => (temLado(b) ? fichas({ classe: "aq-lados", rotulo: "Virar para", valor: b.vira || BLOCOS[b.t].padrao || "frente", opcoes: LADOS.map(([v, nome]) => ({ v, icone: SETAS[v], nome })), aoMudar: (v) => P.virar(o, b, v) }) : null),
    cor(o, b) {
      const c = []; if ((BLOCOS[b.t].feitios || []).length > 1) c.push(fotosDosFeitios(E, b, (v) => { b.feitio = v; mudou(o); })); if (!pintavel(b.t)) return c;
      return [...c, el("div", { class: "aq-campo" }, el("span", { text: rotuloDaCor(b.t) }), paleta({ valor: b.cor || "", semCor: "A do tema", aoEscolher: (v) => { if (v) b.cor = v; else delete b.cor; mudou(o, true); } }))];
    },
    /** O que só aquele tipo tem: a lojinha, o esporte, a prova do ninja, a altura da plataforma... */
    opcoes(o, b) {
      const m = BLOCOS[b.t], c = [], dado = (k) => (v) => { if (v) b[k] = v; else delete b[k]; mudou(o); }, f = (rotulo, valor, opcoes, aoMudar) => c.push(el("div", { class: "aq-campo" }, el("span", { text: rotulo }), fichas({ rotulo, valor, opcoes, aoMudar }))), lista = (l) => Object.entries(l).map(([v, nome]) => ({ v, nome }));
      if (b.t === "loja") f("Qual lojinha", b.loja || "", LOJAS_DA_VILA.map((v) => ({ v, nome: NOMES_DAS_LOJAS[v] })), dado("loja"));
      if (b.t === "campo") { f("Esporte", b.esporte || "futebol", Object.entries(ESPORTES).map(([v, e]) => ({ v, nome: e.nome })), dado("esporte")); f("Fundo do campo", b.fundo || "estadio", lista(FUNDOS), dado("fundo")); }
      if (b.t === "piscina" || b.t === "cubos") f("Entrada", b.entrada || "esq", [{ v: "esq", nome: "À esquerda" }, { v: "dir", nome: "À direita" }], dado("entrada"));
      if (b.t === "piso" || b.t === "torre" || b.t === "subida") f("Fechamento", b.arte || "", lista(FECHOS), dado("arte"));
      if (m.camada === 1) f("Andar", b.n === 2 ? "2" : "", [{ v: "", nome: "1º andar" }, { v: "2", nome: "2º andar" }], (v) => { const n = { ...b }; if (v) n.n = 2; else delete n.n; const p = planoDeTrocarPor(o, b, n); if (!p) { avisar("aviso", "Esse lugar está ocupado no outro andar", "Libere o lugar e tente de novo."); E.avisa("escolha"); return; } fazer(o, p); });
      if (b.t === "ninja") f("O que fica pendurado", b.prova || "", [{ v: "", nome: "O sistema escolhe" }, ...lista(PROVAS_NINJA)], dado("prova"));
      if (b.t === "pulo") f("Altura da plataforma", b.nivel || "alto", lista(NIVEIS_DO_PULO), dado("nivel")); return c;
    },
    /** Os botões da peça da vez, com nome: os mesmos na ficha e no montador. `ir(qual)`: onde está o ajuste de cor ou de tamanho. */
    botoes(o, b, { ir = null } = {}) {
      const t = !!o.travado, a = (ic, texto, titulo, f, mais = {}) => botao({ icone: ic, texto, titulo, desligado: t || mais.nao, classe: mais.classe || "", aoClicar: f });
      return el("div", { class: "aq-acoes aq-acoes--nomes" }, E.levar ? a("bi-arrows-move", "Mover", "Toque onde ela vai ficar (ou segure e arraste)", E.levar, { classe: "aq-so-toque" }) : null, a("bi-arrow-repeat", "Virar", "Virar para o outro lado (R)", () => P.virar(o, b), { nao: !P.podeVirar(b) }), ir ? a("bi-palette", "Cor", "Mudar a cor só dela", () => ir("cor"), { nao: !P.cor(o, b).length }) : null, ir && estica(b) ? a("bi-arrows-angle-expand", "Medida", "Mudar o tamanho dela", () => ir("tamanho")) : null, a("bi-arrow-left-right", "Trocar", "Pôr outra no lugar desta", () => P.trocarPor(o, b)), a("bi-copy", "Copiar", "Pôr mais uma igual (Ctrl+D)", () => P.copiar(o, b)), a("bi-trash3", "Tirar", "Tirar só esta (Delete)", () => P.tirar(o, b), { classe: "aq-botao--perigo" }));
    },
    /** Tamanho, lado, cor e opções dela, cada um com seu título. */
    ajustes(o, b) {
      const q = (nome, titulo, ...f) => { const l = f.flat().filter(Boolean); return l.length ? el("section", { class: "aq-secao", dados: { ajuste: nome } }, el("h4", { text: titulo }), ...l) : null; };
      return [q("tamanho", "Tamanho", P.tamanho(o, b)), q("lado", "Virada para", P.lado(o, b)), q("cor", "Cor", P.cor(o, b)), q("opcoes", "Opções", P.opcoes(o, b)), q("mais", "Usar em outro lugar", el("div", { class: "aq-linha" }, botao({ icone: "bi-box-arrow-up-right", texto: `Soltar ${comoChama(o).do}`, titulo: "Vira uma coisa própria na sala, na mesma medida", desligado: !!o.travado, aoClicar: () => E.recolher(o, b) }), botao({ icone: "bi-bookmark-plus", texto: "Guardar na coleção", titulo: "Para usar em outros projetos", aoClicar: () => { const e = comoElemento(o, b); E.guardarNaColecao([{ ...e, h: pecasDaArea(e, E.doc.espaco, E.doc.tema).altura || o.h }]); } }))), P.ficha(b)].filter(Boolean);
    },
    ficha: (b) => fichaDaVida(b),
  };
  const planoDeTrocarPor = (o, b, n) => { const outros = o.blocos.filter((q) => q !== b), p = planoDePorEm({ ...o, blocos: outros }, { ...n }, b.x + b.w / 2, b.z + b.d / 2); return p && p.b.x === b.x && p.b.z === b.z && p.b.w === b.w && p.b.d === b.d ? p : null; };
  /** Mudou um dado dela (cor, formato, opção): só o desenho muda. */
  function mudou(o, daPaleta) { E.mudou({ ids: [o.id] }); if (!daPaleta) E.avisa("escolha"); }
  return P;
}
