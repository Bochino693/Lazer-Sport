/* ======================================================================
   GUARDAR O OBJETO E USAR FORA DAQUI.

     const G = ligarGuardar(E)
     G.nome, G.bGuardar, G.bEspaco   os botões da barra de cima
     G.guardar()        guarda as peças na hora; o .glb e a foto vão atrás
     G.porNumEspaco()   entra em peças num projeto do Montar espaço kids 3D
     G.ligarAoBrinquedo()   vira o objeto 3D de um produto do site
     G.baixarGlb()  G.baixarFoto()  G.comoOutro()  G.voltar()  G.apagar()
     G.podeSair()       pergunta se há mudança sem guardar -> true se pode ir

   Veio de um espaço (dados.espaco)? O botão principal vira "Devolver ao
   espaço": o objeto volta para onde estava, no mesmo giro, e a pessoa diz se
   a mudança vale só naquele projeto ou no acervo também.

   Sem guardar, fica uma cópia no aparelho (copia-local.js) e a tela avisa
   antes de sair.
   ====================================================================== */
import * as M from "./motor.js";
import * as P from "./oficina-pecas.js";
import * as L from "./elementos.js";
import { criarCopia } from "./copia-local.js";
import { preparar, exportar, fotografar } from "./para-cadastro.js";
import { el, icone, botao, campoTexto, campoMedida, interruptor, secao, janela, avisar, baixar, nomeDeArquivo, confirmar } from "./ui.js";

const copiar = (o) => JSON.parse(JSON.stringify(o)), limpo = (s) => String(s || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
const ESTADOS = { salvo: ["bi-check-circle-fill", "Guardado", "tudo certo"], mudou: ["bi-floppy2-fill", "Guardar", "tem mudança"], novo: ["bi-floppy2-fill", "Guardar", "ainda não guardado"], vazio: ["bi-floppy2", "Guardar", "ponha uma peça"], salvando: ["bi-arrow-repeat", "Guardando", "um instante"], semrede: ["bi-wifi-off", "Sem internet", "tentar de novo"], erro: ["bi-exclamation-triangle-fill", "Não guardou", "tentar de novo"] };

export function ligarGuardar(E) {
  const d = E.dados, esp = d.espaco || null, chave = () => (esp ? `of-e${esp.id}-${esp.grupo || esp.ids[0]}` : `of-m${d.montagem ? d.montagem.id : 0}`); let copia = criarCopia(chave()), nome = (d.montagem && d.montagem.nome) || (esp && esp.nome) || (d.partida && d.partida.nome) || "", falha = "", indo = null, arquivoIndo = null, saindo = false, tempo = 0;

  /* ------------------------------------------------ os botões */
  const nTexto = el("strong"), nSub = el("small"), bNome = el("button", { type: "button", class: "aq-projeto", title: "Mudar o nome", on: { click: () => pedirNome({ titulo: "O nome do objeto" }) } }, el("span", {}, nTexto, nSub), icone("bi-pencil"));
  const bGuardar = el("button", { type: "button", class: "aq-salvar", on: { click: () => (esp ? devolver() : guardar()) } }), bEspaco = botao({ icone: "bi-building-add", texto: "Pôr num espaço", titulo: "Entra em peças num projeto do Montar espaço kids 3D", classe: "of-no-espaco", aoClicar: () => porNumEspaco() }); bEspaco.hidden = !!esp;
  function pinta() {
    const n = E.doc.objetos.length, k = indo ? "salvando" : falha || (!n ? "vazio" : !d.montagem && !esp ? "novo" : E.mexido() ? "mudou" : "salvo"), [ic, titulo, sub] = ESTADOS[k]; bGuardar.dataset.estado = k === "novo" ? "mudou" : k; bGuardar.disabled = k === "vazio";
    bGuardar.title = esp ? "Põe de volta no projeto, no lugar de onde saiu" : "Guardar (Ctrl+S)"; bGuardar.replaceChildren(icone(esp && k !== "salvando" ? "bi-box-arrow-in-left" : ic), el("span", {}, el("strong", { text: esp && k !== "salvando" ? "Devolver ao espaço" : titulo }), el("small", { text: esp && !falha && k !== "salvando" ? (E.mexido() ? "com as mudanças" : "como veio") : sub })));
    nTexto.textContent = nome || "Objeto sem nome"; nSub.textContent = esp ? `do espaço ${esp.projeto}` : arquivoIndo ? "Preparando o arquivo 3D…" : "Objeto 3D"; bEspaco.disabled = !n;
  }
  E.ao("mudou", () => { falha = ""; pinta(); clearTimeout(tempo); tempo = setTimeout(guardarCopia, 900); }); E.ao("estado", pinta);
  const guardarCopia = () => (E.mexido() && E.doc.objetos.length && !saindo ? copia.gravar({ texto: E.texto(), nome, edicao: 0, em: Date.now() }) : null);

  /* ------------------------------------------------ o nome */
  function pedirNome({ titulo = "Como ele se chama?", sub = "", confirma = "Pronto" } = {}) {
    return new Promise((ok) => {
      let vale = null; const j = janela(E.raiz, { titulo, sub, aoFechar: () => ok(vale) }), c = campoTexto({ rotulo: "Nome", valor: nome, limite: 100, dica: "Ex.: Palco com 4 postes" }), vai = () => { const v = c.campo.value.trim(); if (!v) { c.campo.focus(); return; } if (v !== nome) { nome = vale = v; if (d.montagem) d.montagem.renomear = true; } vale = v; pinta(); j.fechar(); };
      c.campo.addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); vai(); } }); j.corpo.append(c); j.pe.append(botao({ icone: "bi-check-lg", texto: confirma, classe: "aq-botao--ok", aoClicar: vai })); c.campo.focus(); c.campo.select();
    }).then((v) => { if (v && d.montagem && d.montagem.renomear) { delete d.montagem.renomear; guardar({ silencio: true, soNome: true }); } return v; });
  }
  /** O nome de partida, sem perguntar: a pessoa muda quando quiser. */
  const batizar = (n) => { const o = E.doc.objetos[0]; if (!nome || n) nome = String(n || (o ? E.nome(o) : "")).slice(0, 100); pinta(); };

  /* ------------------------------------------------ guardar */
  const caminho = (u) => String(u || "").replace(/^https?:\/\/[^/]+|\?.*$/g, "");
  const ref = (o) => { const i = o.tipo === "maquina" ? o.produto : o.de === "objeto" ? o.ref : /* o da fábrica: o item do site que usa este arquivo */ o.de === "fabrica" ? (E.catalogo.itens.find((x) => x.modelo && caminho(x.modelo) === caminho((E.fonteDe(o) || {}).url)) || {}).id : null; if (!i || !E.catalogo.itens.some((x) => String(x.id) === String(i))) return null; if (o.tipo === "maquina" && (Object.keys(o.cores || {}).length || Object.keys(o.faces || {}).length || o.liso || (d.maquinas.find((m) => m.modelo === o.modelo) || {}).nome !== o.nome)) return null; if (o.tipo === "arquivo" && ((o.s || 1) !== 1 || o.tema)) return null; return i; };
  /** O objeto na língua do espaço: { objetos, trocados }. */
  const paraSala = (l = null) => P.paraEspaco(l ? { objetos: l } : E.doc, { ref, nome: E.nome }), conjunto = (l = null) => P.conjunto(paraSala(l).objetos, nome || "Objeto"), comoArquivo = (o) => new Blob([JSON.stringify(o)], { type: "application/json" });
  const medidas = () => { const t = E.total(); return [t.h, t.w, t.d].map((v) => Math.round(v * 1000) / 1000); };
  /** O servidor trocou o número de alguma imagem (veio de um projeto): o objeto passa a usar a da casa. */
  function trocarImagens(mapa, novas) { if (!mapa || !Object.keys(mapa).length) return; for (const i of novas || []) if (!d.imagens.some((x) => x.id === i.id)) d.imagens.push(i); const t = (v) => (mapa[v] ? Number(mapa[v]) : v); for (const o of E.doc.objetos) { for (const a of o.adesivos || []) if (a.imagem) a.imagem = t(a.imagem); for (const f of Object.values(o.faces || {})) if (f && f.imagem) f.imagem = t(f.imagem); } }
  async function guardar({ silencio = false, comNome = false, soNome = false } = {}) {
    if (indo) return indo; if (!E.doc.objetos.length) { avisar("aviso", "Ainda não há peça", "Ponha pelo menos uma peça para guardar."); return false; }
    if (!d.montagem && !comNome) { const antes = nome; if (!(await pedirNome({ titulo: "Guardar o objeto", sub: "Fica no acervo e aparece em Pôr, em todos os espaços.", confirma: "Guardar" }))) { nome = antes; return false; } }
    const foi = E.texto(), trabalho = (async () => {
      try {
        const g = conjunto(), r = await E.pedir("salvar", { id: d.montagem ? d.montagem.id : "", nome, pecas: comoArquivo(P.guardar(E.doc)), conteudo: comoArquivo(g), medidas: JSON.stringify(medidas()), lado: P.ladoDe(E.doc) });
        const novo = !d.montagem; trocarImagens(r.trocadas, r.imagens); d.montagem = { ...(d.montagem || {}), id: r.id, nome, pecas: [] }; const m = (d.montagens = d.montagens || []).find((x) => x.id === r.id), dado = { id: r.id, nome, pecas: E.doc.objetos.length, medidas: r.medidas_texto, lado: P.ladoDe(E.doc) }; if (m) Object.assign(m, dado); else d.montagens.unshift(dado); if (r.item) { E.colecao.set(String(r.item.id), r.item); E.avisa("colecao"); }
        if (E.texto() === foi || Object.keys(r.trocadas || {}).length) E.guardou(); copia.apagar(); if (novo) { copia = criarCopia(chave()); const u = new URL(location.href); u.search = `?m=${r.id}`; history.replaceState(history.state, "", u); } falha = "";
        if (!silencio) avisar("sucesso", soNome ? "Nome guardado" : `${nome}: guardado`, r.recado || "Está no acervo e em Pôr, nos espaços."); E.avisa("guardou"); if (!soNome) mandarArquivo(r.id); return true;
      } catch (e) { falha = e.rede ? "semrede" : "erro"; await guardarCopia(); avisar("erro", e.rede ? "Sem internet" : "Não deu para guardar", `${e.message} O que você fez está guardado neste aparelho.`, { rotulo: "Tentar de novo", aoClicar: () => guardar({ comNome: true }) }); return false; }
    })(); indo = trabalho; pinta(); const r = await trabalho; indo = null; pinta(); return r;
  }

  /* ------------------------------------------------ o arquivo 3D e a foto */
  /** O .glb e a foto do que está na tela (o que está escondido não vai). */
  async function fazerArquivo(l = null, comFoto = true) {
    const T = E.libs.T, raiz = new T.Group(), grupos = []; raiz.name = nome || "Objeto"; const lista = (l || E.doc.objetos).filter((o) => !o.oculto).map(copiar);
    try {
      for (const o of lista) { const g = E.desenhar(o, { cru: true }); grupos.push(g); raiz.add(g); if (grupos.length % 25 === 0) await new Promise((r) => setTimeout(r, 0)); }
      const esperas = grupos.map((g) => g.userData.espera).filter(Boolean); if (esperas.length) await Promise.race([Promise.all(esperas), new Promise((r) => setTimeout(r, 25000))]);
      const m = await preparar(E.libs, raiz), v = m.caixa.getSize(new T.Vector3()), glb = await exportar(E.libs, m), foto = comFoto ? await fotografar(E.libs, m) : null; return { glb, foto, medidas: [v.y, v.x, v.z] };
    } finally { for (const g of grupos) { if (g.parent) g.parent.remove(g); E.cena.soltar(g); } E.palco.pedir(true); }
  }
  function mandarArquivo(id) {
    const vez = {}; arquivoIndo = vez; pinta(); fazerArquivo().then(async (r) => { if (arquivoIndo !== vez && arquivoIndo) return; const x = await E.pedir("arquivo", { id, arquivo: new File([r.glb], "objeto.glb", { type: "model/gltf-binary" }), foto: new File([r.foto], "foto.jpg", { type: "image/jpeg" }) }); const m = (d.montagens || []).find((q) => q.id === id); if (m && x.foto) m.foto = x.foto; }).catch((e) => { console.warn("o arquivo 3D não foi", e); avisar("aviso", "As peças estão guardadas; o arquivo 3D não", e.message || "Guarde de novo daqui a pouco para refazer o arquivo."); }).finally(() => { if (arquivoIndo === vez) arquivoIndo = null; pinta(); });
  }
  const trabalhando = async (oque, f) => { avisar("info", oque, "Leva alguns segundos."); try { return await f(); } catch (e) { avisar("erro", "Não deu certo", e.message); return null; } };
  const baixarGlb = (l = null, n = nome) => trabalhando("Preparando o arquivo 3D", async () => { const r = await fazerArquivo(l, false); baixar(r.glb, nomeDeArquivo(n || "objeto") + ".glb"); });
  const baixarFoto = () => trabalhando("Tirando a foto", async () => { baixar(await E.palco.foto(1920, 1200, { qualidade: 0.92 }), nomeDeArquivo(nome || "objeto") + ".jpg"); });

  /* ------------------------------------------------ uma peça para a coleção e para o laboratório */
  async function comoPeca(l) {
    l = [l].flat().map(copiar); const j = janela(E.raiz, { titulo: "Guardar a peça", sub: "Fica em Pôr, na aba Guardados, aqui e nos espaços.", classe: "of-guardar-peca" }), c = campoTexto({ rotulo: "Nome", valor: l.length === 1 ? E.nome(l[0]) : l[0].nomeGrupo || "", limite: 80, dica: "Ex.: Poste de 3,5 m com sapata" }); let lab = false;
    const vai = async () => { const n = c.campo.value.trim(); if (!n) { c.campo.focus(); return; } b.disabled = true; try { const g = P.conjunto(paraSala(l).objetos, n), r = await E.pedir("guardar_elemento", { nome: n, conteudo: comoArquivo(g) }); E.colecao.set(String(r.item.id), r.item); if (lab) { const a = await fazerArquivo(l, false); await E.pedir("modulo_salvar", { nome: n, categoria: "estrutura", arquivo: new File([a.glb], "peca.glb", { type: "model/gltf-binary" }) }, { url: d.urls.objetos }); } avisar("sucesso", `${n}: guardada`, "Está em Pôr, em Guardados."); E.avisa("colecao"); j.fechar(); } catch (e) { avisar("erro", "Não deu para guardar", e.message); b.disabled = false; } }, b = botao({ icone: "bi-bookmark-check", texto: "Guardar", classe: "aq-botao--ok", aoClicar: vai });
    c.campo.addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); vai(); } }); j.corpo.append(c); if (d.pode_site) j.corpo.append(interruptor({ rotulo: "Também no Laboratório", sub: "guarda o arquivo 3D da peça", valor: false, aoMudar: (v) => { lab = v; } })); j.pe.append(b); c.campo.focus(); c.campo.select();
  }

  /* ------------------------------------------------ num espaço */
  async function porNumEspaco() {
    if (!E.doc.objetos.some((o) => !o.oculto)) return; let espacos = null, busca = ""; const { trocados } = paraSala(), g = conjunto(), j = janela(E.raiz, { titulo: "Pôr num espaço", sub: `${nome || "O objeto"}: ${M.metros(g.w)} × ${M.metros(g.d)} m, altura ${M.metros(g.h)} m. Entra em peças, no lugar livre.`, classe: "of-galeria of-espacos" });
    if (g.objetos.length > 400) { j.corpo.append(el("p", { class: "aq-nota" }, icone("bi-info-circle"), el("span", { text: `São ${g.objetos.length} peças; um espaço recebe até 400 de uma vez. Junte ou esconda algumas.` }))); return; }
    const lista = el("div", { class: "of-montados" }), campo = campoTexto({ dica: "Buscar o projeto" }); campo.campo.setAttribute("aria-label", "Buscar o projeto"); campo.campo.addEventListener("input", () => { busca = campo.campo.value; mostra(); }); const novo = { largura: Math.max(6, Math.ceil(g.w + 4)), comprimento: Math.max(6, Math.ceil(g.d + 4)), pe: Math.max(4, Math.ceil((g.h + 0.4) * 10) / 10) }, nNome = campoTexto({ rotulo: "Nome do espaço", valor: "", limite: 120, dica: "Ex.: Buffet do centro" });
    const mostra = () => { if (!espacos) { lista.replaceChildren(el("p", { class: "aq-vazio", text: "Buscando os projetos…" })); return; } const l = espacos.filter((p) => limpo(p.nome + " " + (p.cliente || "")).includes(limpo(busca))).slice(0, 80); lista.replaceChildren(...(l.length ? l.map((p) => el("button", { type: "button", on: { click: () => entra(p) } }, E.miniatura(p.capa, "bi-building"), el("span", {}, el("strong", { text: p.nome }), el("small", { text: [p.medidas, p.situacao].filter(Boolean).join(" · ") })))) : [el("p", { class: "aq-vazio", text: espacos.length ? "Nenhum projeto com esse nome." : "Ainda não há projeto. Comece um aqui." })])); }; mostra();
    if (trocados.length) j.corpo.append(el("p", { class: "aq-nota" }, icone("bi-info-circle"), el("span", { text: `${trocados.join(", ")}: arquivo 3D fechado. No espaço entra como um bloco na medida, com o nome.` })));
    j.corpo.append(el("div", { class: "of-duas" }, secao("Num projeto que já existe", campo, lista), secao("Ou num espaço novo", nNome, el("div", { class: "aq-grade3" }, ...[["Largura", "largura", 2, 100], ["Comprimento", "comprimento", 2, 100], ["Altura do teto", "pe", 2.2, 30]].map(([r, k, min, max]) => campoMedida({ rotulo: r, valor: novo[k], min, max, passo: 0.5, aoMudar: (v) => { novo[k] = v; } }))), botao({ icone: "bi-plus-lg", texto: "Criar e pôr", classe: "aq-botao--ok", aoClicar: async () => { const n = nNome.campo.value.trim(); if (!n) { nNome.campo.focus(); return; } try { const r = await E.pedir("criar", { nome: n, largura: novo.largura, comprimento: novo.comprimento, pe_direito: novo.pe, tema: E.doc.tema }, { url: d.urls.arquiteto }); await entra({ id: r.id, nome: n, url: r.url.split("?")[0] }); } catch (e) { avisar("erro", "Não deu para criar", e.message); } } }))));
    try { espacos = (await E.pedir("espacos")).espacos; } catch (e) { espacos = []; avisar("erro", "Não deu para buscar os projetos", e.message); } mostra();
    async function entra(p, { teimar = false } = {}) {
      lista.classList.add("of-ocupada"); try {
        for (let vez = 0; ; vez++) {
          const r = await E.pedir("ler_espaco", { projeto: p.id }), doc = r.documento, c = { ...g, id: 0, nome: nome || "Objeto" }, bloco = P.blocoNoEspaco(L, c, E.catalogo); let livre = false, em = M.encaixar(doc, bloco, E.catalogo, 1 + doc.objetos.length).objeto; if (!em) { const q = L.lugarPelaMedida(doc, bloco); if (q) em = { ...bloco, ...q }; }
          if (!em && !teimar) { lista.classList.remove("of-ocupada"); if (!(await confirmar({ titulo: `Não há lugar livre em ${p.nome}`, texto: "Pode entrar assim mesmo, no meio da sala, em cima do que já está. Lá você arruma.", confirmar: "Pôr assim mesmo", cancelar: "Escolher outro" }))) return; teimar = true; }
          if (!em) { const s = M.prepararSala(doc.espaco); em = { ...bloco, x: (s.x0 + s.x1) / 2, z: (s.z0 + s.z1) / 2, r: 0 }; livre = true; }
          let postos = L.desempacotar(c, em); const marca = `${d.montagem && !E.mexido() ? `mt${d.montagem.id}-` : ""}${M.novoId()}`; for (const o of postos) { if (postos.length > 1) { o.grupo = marca; o.nomeGrupo = nome || "Objeto"; } else o.nome = nome || o.nome; if (livre) o.livre = true; }
          postos = await levarImagens(p.id, postos); doc.objetos.push(...postos);
          try { await E.pedir("salvar", { dados: comoArquivo(doc), resumo: JSON.stringify(r.resumo || {}), edicao: r.edicao }, { url: p.url }); } catch (e) { if (e.status === 409 && vez < 2) continue; throw e; } break;
        }
        j.fechar(); const f = janela(E.raiz, { titulo: `Está em ${p.nome}`, sub: teimar ? "Entrou no meio da sala, em cima do que já estava: arrume lá." : "Entrou num lugar livre. Lá você arrasta para onde quiser.", classe: "of-pronto" }); f.pe.append(botao({ texto: "Continuar aqui", aoClicar: f.fechar }), botao({ icone: "bi-box-arrow-up-right", texto: "Abrir o espaço", classe: "aq-botao--ok", aoClicar: async () => { /* veio só para pôr num espaço: não há o que guardar */ if ((d.usar && !d.montagem && E.doc.objetos.length < 2) || await podeSair()) ir(p.url); } })); f.corpo.append(el("p", { class: "aq-sv-frase", text: "O objeto continua aqui também: o que você mudar agora não muda o que já está no espaço." }));
      } catch (e) { avisar("erro", "Não deu para pôr no espaço", e.message); } finally { lista.classList.remove("of-ocupada"); }
    }
  }
  /** As artes enviadas daqui vão para o projeto: cada projeto só mostra as imagens dele. */
  async function levarImagens(projeto, l) {
    const ids = new Set(); for (const o of l) { for (const a of o.adesivos || []) if (a.imagem) ids.add(a.imagem); for (const [k, v] of Object.entries((o.peca || {}).d || {})) if (k.startsWith("arte_")) ids.add(Math.round(v * 1e4)); } if (!ids.size) return l;
    const { trocadas } = await E.pedir("levar_imagens", { projeto, imagens: JSON.stringify([...ids]) }), t = (v) => Number(trocadas[v] || v); for (const o of l) { for (const a of o.adesivos || []) if (a.imagem) a.imagem = t(a.imagem); for (const k of Object.keys((o.peca || {}).d || {})) if (k.startsWith("arte_")) o.peca.d[k] = t(Math.round(o.peca.d[k] * 1e4)) / 1e4; } return l;
  }

  /* ------------------------------------------------ de volta para o espaço de onde veio */
  async function devolver() {
    if (!E.doc.objetos.length) return; const j = janela(E.raiz, { titulo: "Devolver ao espaço", sub: `Volta para ${esp.projeto}, no lugar de onde saiu.`, classe: "of-devolver" }), op = (ic, t, s, f) => el("button", { type: "button", class: "aq-sv-escolha", on: { click: f } }, icone(ic), el("span", {}, el("strong", { text: t }), el("small", { text: s })));
    j.corpo.append(op("bi-building-check", "Só neste projeto", "O acervo e os outros projetos continuam iguais.", () => { j.fechar(); volta(false); }), op("bi-collection", "Neste projeto e no acervo", esp.montagem ? `Muda também ${esp.montagem.nome}, para os próximos usos.` : "Guarda este objeto para usar em outros projetos.", () => { j.fechar(); volta(true); })); j.pe.append(botao({ texto: "Continuar mexendo", aoClicar: j.fechar }));
  }
  async function volta(noAcervo, livre = false) {
    indo = true; pinta(); try {
      let grupo = esp.grupo; if (noAcervo) { indo = null; if (esp.montagem) d.montagem = { ...esp.montagem }; if (!(await guardar({ silencio: true, comNome: !!nome }))) return; indo = true; pinta(); grupo = `mt${d.montagem.id}-${M.novoId()}`; }
      for (let vez = 0; ; vez++) {
        const r = await E.pedir("ler_espaco", { projeto: esp.id }), doc = r.documento, i = Math.max(0, doc.objetos.findIndex((o) => esp.ids.includes(o.id))), outros = doc.objetos.filter((o) => !esp.ids.includes(o.id)), sala = paraSala().objetos; let l = P.deVolta(sala, E.ancora, grupo, nome);
        // ficou maior e bate em alguma coisa? vai para o lugar livre mais perto
        const s = M.prepararSala(doc.espaco), baixo = (o) => (o.y || 0) < 1.9, bate = (q) => q.filter(baixo).some((o) => { const c = M.corpoDe(o); return !M.cabeNaSala(c, s) || outros.some((k) => baixo(k) && !k.livre && M.sobrepoe(c, M.corpoDe(k))); }), antes = bate(doc.objetos.filter((o) => esp.ids.includes(o.id) && !o.livre));
        if (!livre && !antes && bate(l)) { const c = { ...P.conjunto(sala, nome), id: 0 }, b = P.blocoNoEspaco(L, c, E.catalogo), q = L.lugarPelaMedida({ ...doc, objetos: outros }, { ...b, r: E.ancora.r }, [E.ancora.x, E.ancora.z]); if (q) { l = P.deVolta(sala, { ...q, y: E.ancora.y }, grupo, nome); } else { indo = null; pinta(); if (await confirmar({ titulo: "Não cabe mais neste espaço", texto: "Ficou maior do que o lugar livre. Pode voltar assim mesmo, em cima do que está ao lado, para você arrumar lá.", confirmar: "Voltar assim mesmo", cancelar: "Mexer mais" })) return volta(false, true); return; } }
        if (livre || esp.livre) for (const o of l) o.livre = true; l = await levarImagens(esp.id, l); doc.objetos = [...outros.slice(0, i), ...l, ...outros.slice(i)];
        try { await E.pedir("salvar", { dados: comoArquivo(doc), resumo: JSON.stringify(r.resumo || {}), edicao: r.edicao }, { url: esp.url }); } catch (e) { if (e.status === 409 && vez < 2) continue; throw e; } copia.apagar(); ir(esp.url); return;
      }
    } catch (e) { falha = e.rede ? "semrede" : "erro"; guardarCopia(); avisar("erro", "Não deu para devolver", e.message); } finally { indo = null; pinta(); }
  }

  /* ------------------------------------------------ ligar a um produto do site */
  async function ligarAoBrinquedo() {
    const escolhidos = new Set(), j = janela(E.raiz, { titulo: "Ligar a um brinquedo do site", sub: "O produto passa a ter este objeto 3D. Você pode ligar a mais de um.", classe: "of-galeria of-ligar" }), lista = el("div", { class: "of-montados of-marcar" }), campo = campoTexto({ dica: "Buscar o brinquedo" }); let busca = "", arena = false; campo.campo.setAttribute("aria-label", "Buscar o brinquedo"); campo.campo.addEventListener("input", () => { busca = campo.campo.value; mostra(); });
    const b = botao({ icone: "bi-link-45deg", texto: "Ligar", classe: "aq-botao--ok", desligado: true, aoClicar: vai }), mostra = () => { const l = d.brinquedos.filter((x) => limpo(x.nome).includes(limpo(busca))).slice(0, 120); lista.replaceChildren(...l.map((x) => el("button", { type: "button", "aria-pressed": String(escolhidos.has(x.id)), on: { click: (e) => { if (escolhidos.has(x.id)) escolhidos.delete(x.id); else escolhidos.add(x.id); e.currentTarget.setAttribute("aria-pressed", String(escolhidos.has(x.id))); b.disabled = !escolhidos.size; } } }, E.miniatura(x.capa, "bi-box"), el("span", {}, el("strong", { text: x.nome }), el("small", { text: x.tem_3d ? "já tem objeto 3D: este entra no lugar" : "sem objeto 3D" }))))); if (!l.length) lista.replaceChildren(el("p", { class: "aq-vazio", text: "Nenhum brinquedo com esse nome." })); }; mostra();
    j.corpo.append(campo, lista, interruptor({ rotulo: "Mostrar também na Arena 3D", sub: "a página pública com os brinquedos em 3D", valor: false, aoMudar: (v) => { arena = v; } })); j.pe.append(b);
    async function vai() { const troca = d.brinquedos.filter((x) => escolhidos.has(x.id) && x.tem_3d); if (troca.length && !(await confirmar({ titulo: "Trocar o objeto 3D que já existe?", texto: `${troca.map((x) => x.nome).join(", ")}: o objeto de agora sai e este entra no lugar.`, confirmar: "Trocar", cancelar: "Deixar" }))) return; b.disabled = true; try { const r = await fazerArquivo(null, false), x = await E.pedir("gerado_salvar", { brinquedos: [...escolhidos], arquivo: new File([r.glb], "objeto.glb", { type: "model/gltf-binary" }), origem: "montagem", modo: "montagem", ...(arena ? { exibir_na_arena: "on" } : {}) }, { url: d.urls.objetos }); for (const q of d.brinquedos) if (escolhidos.has(q.id)) q.tem_3d = true; avisar("sucesso", "Ligado", x.msg || ""); j.fechar(); } catch (e) { avisar("erro", "Não deu para ligar", e.message); b.disabled = false; } }
  }

  /* ------------------------------------------------ voltar, sair, apagar */
  async function voltar() { if (!E.mexido()) return; const l = await pecasGuardadas(); E.trocarDoc(l ? P.abrir(l) : P.doEspaco(esp.objetos)); E.guardou(); avisar("info", "Voltou à forma guardada", "Se foi engano, desfaça.", { rotulo: "Desfazer", aoClicar: E.desfazer }); }
  const pecasGuardadas = async () => (esp ? null : (await E.pedir("ler", { id: d.montagem.id })).pecas);
  function comoOutro() { const antes = { m: d.montagem, nome }; d.montagem = null; nome = nome ? `${nome} (outro)` : ""; guardar().then((ok) => { if (!ok) { d.montagem = antes.m; nome = antes.nome; pinta(); } }); }
  async function apagar() { try { await E.pedir("apagar", { id: d.montagem.id }); const id = d.montagem.id; saindo = true; avisar("sucesso", `${nome}: saiu do acervo`, "Os espaços que já usam continuam iguais.", { rotulo: "Desfazer", aoClicar: async () => { saindo = false; await E.pedir("restaurar", { id }); avisar("sucesso", "Voltou para o acervo", ""); } }); } catch (e) { avisar("erro", "Não deu para tirar", e.message); } }
  const temQue = () => !saindo && E.doc.objetos.length > 0 && (E.mexido() || (!d.montagem && !esp && E.podeVoltar()[0]));
  /** Pode ir embora? Com mudança sem guardar, pergunta. */
  function podeSair() {
    if (!temQue()) return Promise.resolve(true); return new Promise((ok) => { let r = false; const j = janela(E.raiz, { titulo: "Guardar antes de sair?", classe: "aq-janela--sair", aoFechar: () => ok(r) }), vai = (v) => { r = v; j.fechar(); };
      j.corpo.append(el("p", { class: "aq-sv-frase", text: esp ? "O que você mudou ainda não voltou para o espaço." : `${nome || "O objeto"} tem mudança que ainda não foi guardada.` })); j.pe.append(botao({ texto: "Continuar aqui", aoClicar: () => vai(false) }), botao({ icone: "bi-box-arrow-left", texto: "Sair sem guardar", classe: "aq-botao--perigo", aoClicar: async () => { await copia.apagar(); saindo = true; vai(true); } }), botao({ icone: "bi-floppy2-fill", texto: esp ? "Devolver ao espaço" : "Guardar e sair", classe: "aq-botao--ok", aoClicar: async () => { if (esp) { vai(false); devolver(); return; } if (await guardar({ silencio: true, comNome: !!nome })) { if (arquivoIndo) await Promise.race([new Promise((q) => { const t = setInterval(() => { if (!arquivoIndo) { clearInterval(t); q(); } }, 150); }), new Promise((q) => setTimeout(q, 20000))]); saindo = true; vai(true); } } })); });
  }
  const ir = (url) => { saindo = true; location.href = url; };
  /** Folha em branco: outro objeto, sem ligação com o que estava aberto. */
  function zerar() { d.montagem = null; nome = ""; copia = criarCopia(chave()); E.trocarDoc({ objetos: [] }); E.guardou(); const u = new URL(location.href); u.search = ""; history.replaceState(history.state, "", u); pinta(); }
  window.addEventListener("beforeunload", (e) => { if (!E.raiz.isConnected || (!temQue() && !arquivoIndo && !indo)) return; guardarCopia(); e.preventDefault(); e.returnValue = ""; });
  const bSair = E.raiz.querySelector(".aq-sair"); if (bSair) bSair.addEventListener("click", async (e) => { if (e.ctrlKey || e.metaKey) return; e.preventDefault(); if (await podeSair()) ir(bSair.href); });
  /** Ao abrir: a cópia deste aparelho que não chegou ao servidor. */
  async function abrir() {
    pinta(); const c = await copia.achar(); if (!c || !c.texto || c.texto === E.texto()) { if (c) copia.largar(); return; } let doc; try { doc = JSON.parse(c.texto); } catch (_) { copia.largar(); return; } if (!Array.isArray(doc.objetos) || !doc.objetos.length) { copia.largar(); return; }
    d.temCopia = true; avisar("aviso", c.nome ? `${c.nome}: ficou sem guardar` : "Um objeto ficou sem guardar", `Neste aparelho, com ${doc.objetos.length} ${doc.objetos.length === 1 ? "peça" : "peças"}.`, { rotulo: "Recuperar", aoClicar: () => { for (const f of E.raiz.querySelectorAll(".aq-janela-fundo")) f.remove(); if (c.nome) nome = c.nome; E.trocarDoc(doc); copia.largar(); pinta(); } });
  }
  return { nome: bNome, bGuardar, bEspaco, guardar: () => (esp ? devolver() : guardar()), porNumEspaco, ligarAoBrinquedo, baixarGlb: () => baixarGlb(), baixarFoto, comoPeca, comoOutro, voltar, apagar, podeSair, ir, zerar, batizar, abrir, pinta };
}
