/* ======================================================================
   SALVAR, na tela (LEIA-ME-V10, seção 205): o botão que diz se o projeto
   está salvo, a janela de quem ia sair sem salvar, a cópia no aparelho e as
   duas janelas abertas no mesmo projeto. A conta está em guarda.js; o
   Histórico, em historico.js.

     const S = criarSalvar(E, { texto, arrastando })   uma vez, no arquiteto.js
     S.botao, S.bHistorico    o que vai na barra de cima
     S.guarda                 mudou(), guardar(), pendente()... (guarda.js)
     S.salvar()               o botão e o Ctrl+S: salva, avisa e deixa uma versão
     await S.garantir()       true se o servidor tem o que está na tela
     S.sair(url)              vai para outra tela, perguntando se falta salvar
     S.abrir()                com a tela pronta: oferece o que ficou neste aparelho
     S.foto                   a foto do projeto na lista (seção 211): se refaz sozinha depois
                              da última mudança e antes de sair desta tela

   Vale igual no projeto e num modelo salvo aberto com ?opcao=<id>: cada um tem a
   edição, a cópia no aparelho e o Histórico dele.
   ====================================================================== */
import { criarGuarda, noTempo, FRASES } from "./guarda.js";
import { criarCopia } from "./copia-local.js";
import { plantaSvg } from "./planta.js";
import { el, icone, botao, janela, avisar } from "./ui.js";

const ICONES = { salvo: "bi-check-circle-fill", mudou: "bi-floppy", salvando: "bi-arrow-repeat", semrede: "bi-wifi-off", erro: "bi-exclamation-triangle-fill", conflito: "bi-people-fill" };

/** Uma janela por cima de outra (o Histórico, o Apresentar): o Esc fecha só a de cima, e quem abriu fica sabendo. */
export function janelaDeCima(E, op) {
  const tecla = (e) => { if (e.key !== "Escape" || document.querySelector(".ls-aviso-janela, .modal.show") || [...E.raiz.querySelectorAll(".aq-janela")].pop() !== j.caixa) return; e.stopImmediatePropagation(); e.preventDefault(); j.fechar(); };
  const j = janela(E.raiz, { ...op, aoFechar: () => { window.removeEventListener("keydown", tecla, true); if (op.aoFechar) op.aoFechar(); } }); window.addEventListener("keydown", tecla, true); return j;
}
/** A planta pequena, vista de cima; planta que não se desenha vira um ícone. */
export function miniatura(E, doc, titulo = "") {
  let dentro; try { dentro = plantaSvg(doc, E.catalogo, { cotas: false, nomes: false }); } catch { dentro = icone("bi-bounding-box"); }
  return el("figure", { class: "aq-sv-mini" }, titulo ? el("figcaption", { text: titulo }) : null, dentro);
}

export function criarSalvar(E, { texto, arrastando = () => false }) {
  const { dados, palco } = E, opcao = dados.opcao || 0, oQue = opcao ? "modelo" : "projeto", copia = criarCopia(`p${dados.id}${opcao ? `-o${opcao}` : ""}`); let avisouRede = false, aberta = null;
  /** O aviso de salvar é um só, curto: o novo tira o anterior, e abrir uma janela tira ele da frente. */
  let recadoAberto = null; const semRecado = () => { if (recadoAberto) recadoAberto.fechar(); recadoAberto = null; }, avisaSalvo = (nivel, titulo, txt = "", duracao = 2600) => { semRecado(); if (window.LSAviso) recadoAberto = window.LSAviso.toast({ nivel, titulo, texto: txt, duracao }); };
  const blob = (t) => new Blob([t], { type: "application/json" });

  /* ------------------------------------------------------------ o botão */
  const diz = el("small"), sinal = icone(ICONES.salvo), bSalvar = el("button", { type: "button", class: "aq-salvar", title: "Salvar (Ctrl+S)", on: { click: () => (guarda.estado().k === "conflito" ? resolverConflito() : salvar()) } }, sinal, el("span", {}, el("strong", { text: "Salvar" }), diz));
  const bHistorico = botao({ icone: "bi-clock-history", texto: "Histórico", titulo: "Voltar à forma original ou a uma versão salva", classe: "aq-historico", aoClicar: () => { semRecado(); import("./historico.js").then((m) => m.abrirHistorico(E, S)).catch(() => avisar("aviso", "O Histórico não abriu", "Confira a internet e tente de novo.")); } }); bHistorico.hidden = !dados.tem_historico;
  function mostrar(e) { const t = FRASES[e.k](e); bSalvar.dataset.estado = e.k; diz.textContent = t; sinal.className = "bi " + ICONES[e.k]; bSalvar.setAttribute("aria-label", `Salvar. ${t}`); }

  /* ------------------------------------------------------------ mandar */
  async function enviar(indo, { edicao, versao, rapido }) {
    const envio = { dados: blob(indo), resumo: JSON.stringify(E.resumo()), edicao, ...(versao ? { versao } : {}) };
    const r = await E.pedir("salvar", envio); if (dados.revisao && !opcao) dados.mudou = true; foto.velha(); return r;
  }

  /* ------------------------------------------------------------ a foto do projeto */
  /** Quem muda o projeto quer ver a mudança na lista: a foto sai de novo quando a pessoa para de mexer, e antes de deixar esta tela. */
  const foto = (() => {
    let velha = !opcao && !dados.capa_em_dia, relogio = 0, tirando = null, vazias = 0;
    const calma = () => !palco.foco && palco.modo !== "pe" && !arrastando() && !document.hidden && !guarda.pendente(), marca = (ms) => { clearTimeout(relogio); relogio = setTimeout(async () => { if (!velha) return; if (!calma()) { marca(4000); return; } await tirar().catch(() => null); }, ms); };
    /** Tira e manda. No modelo salvo são as três vistas dele (opcoes.js). */
    const tirar = () => (tirando = tirando || (async () => {
      velha = false;
      try { if (opcao) { const m = await import("./opcoes.js"); await m.pedir(E, "opcoes"); await m.completarFotos(E, () => {}, [opcao]); } else { const edicao = guarda.edicao(), capa = await E.retrato(E.doc, 960, 600, { aqui: true }); if (!capa) throw new Error("o navegador não entregou a foto"); await E.pedir("capa", { edicao, capa }); } vazias = 0; }
      catch (erro) { velha = !(erro && erro.dados && erro.status === 400); if (velha && !(erro && erro.dados) && vazias++ < 3) marca(15000); }
    })().finally(() => { tirando = null; }));
    return { velha() { velha = true; marca(opcao ? 12000 : 5000); }, abriu() { if (velha) marca(2500); }, falta: () => velha || !!tirando,
      /** Antes de sair: espera a foto um pouco, e nunca prende a pessoa aqui. */
      async antesDeSair() { clearTimeout(relogio); if (tirando) await Promise.race([tirando, new Promise((r) => setTimeout(r, 5000))]); if (!velha || guarda.pendente() || palco.modo === "pe") return; await Promise.race([tirar(), new Promise((r) => setTimeout(r, 5000))]); } };
  })();
  const guarda = criarGuarda({
    enviar, texto, copia, edicao: dados.edicao, salvoEm: Date.parse(dados.salvo_em) || 0, conferir: (t) => E.pedir("copia", { dados: blob(t) }),
    aoMudar(e) {
      mostrar(e); if (e.k === "salvo") avisouRede = false;
      // um aviso só por queda, seja qual for o motivo: daqui em diante quem conta é o botão
      if ((e.k === "semrede" || e.k === "erro") && !avisouRede && !aberta) {
        avisouRede = true; const guardada = e.temCopia ? "Uma cópia fica neste aparelho até dar certo." : "Não feche esta tela.";
        if (e.k === "semrede") avisaSalvo("aviso", "Sem internet: ainda não salvou", `Pode continuar. ${guardada}`, 7000); else avisaSalvo("aviso", "Não salvou", `${e.recado} ${guardada}`, 9000);
      }
      if (e.k === "conflito" && !aberta) resolverConflito();
    },
  });
  mostrar(guarda.estado());

  /** O botão e o Ctrl+S: o que está num campo ainda aberto entra junto. */
  let salvando = null;
  function salvar() {
    if (salvando) return salvando; const campo = document.activeElement; if (campo && E.raiz.contains(campo) && /^(input|textarea)$/i.test(campo.tagName)) campo.dispatchEvent(new Event("change", { bubbles: true }));
    return (salvando = (async () => {
      const ok = await guarda.guardar({ versao: "manual" }), e = guarda.estado();
      if (ok) avisaSalvo("sucesso", opcao ? "Modelo salvo" : "Projeto salvo", dados.tem_historico ? "Esta versão ficou no Histórico." : ""); else if (e.k === "semrede") avisaSalvo("aviso", "Sem internet: ainda não salvou", e.temCopia ? "Uma cópia está neste aparelho. Salvo sozinho quando a internet voltar." : "Tento de novo quando a internet voltar.", 7000); else if (e.k !== "conflito") avisaSalvo("aviso", "Não salvou", e.recado, 9000);
      return ok;
    })().finally(() => { salvando = null; }));
  }
  window.addEventListener("keydown", (e) => { if (!(e.ctrlKey || e.metaKey) || e.altKey || e.shiftKey || String(e.key).toLowerCase() !== "s" || !E.raiz.isConnected) return; e.preventDefault(); e.stopImmediatePropagation(); if (!e.repeat && !aberta) salvar(); }, true);

  /* ------------------------------------------------------------ sair */
  /** `seguir()` leva embora; `ficar()` quando a pessoa continua aqui. */
  function perguntar(seguir, ficar = () => {}) {
    if (aberta) return; semRecado(); const e = guarda.estado(), recado = el("p", { class: "aq-sv-recado", role: "status", hidden: true }); let foi = false;
    guarda.pausar(true); const j = janelaDeCima(E, { titulo: "Salvar antes de sair?", classe: "aq-janela--sair", aoFechar: () => { aberta = null; if (!foi) { guarda.pausar(false); ficar(); } } }); aberta = j;
    const vai = async (comFoto = false) => { foi = true; j.fechar(); if (comFoto) await fotoESegue(seguir); else seguir(); }, ocupa = (sim, t) => { for (const b of [bSair, bSalva]) b.disabled = sim; bSalva.querySelector("span").textContent = t; };
    const bFica = botao({ texto: "Continuar aqui", aoClicar: j.fechar }), bSair = botao({ icone: "bi-box-arrow-left", texto: "Sair sem salvar", classe: "aq-botao--perigo", aoClicar: async () => { ocupa(true, "Salvar e sair"); await guarda.sairSemSalvar(); vai(); } });
    const bSalva = botao({ icone: "bi-floppy", texto: "Salvar e sair", classe: "aq-botao--ok", aoClicar: async () => {
      if (guarda.estado().k === "conflito") { j.fechar(); resolverConflito(seguir); return; }
      ocupa(true, "Salvando…"); const ok = await guarda.guardar({ rapido: true }); if (!j.caixa.isConnected) return; if (ok) { vai(true); return; }
      const q = guarda.estado(); if (q.k === "conflito") { j.fechar(); resolverConflito(seguir); return; }
      ocupa(false, "Tentar de novo"); recado.hidden = false; recado.replaceChildren(icone(ICONES[q.k] || ICONES.erro), el("span", { text: q.k === "semrede" ? "Sem internet: não deu para salvar agora." : `Não deu para salvar. ${q.recado}` }), ...(q.temCopia ? [botao({ icone: "bi-phone", texto: "Sair e recuperar depois", titulo: "As alterações ficam neste aparelho; quando você abrir de novo aqui, a tela oferece trazer de volta", aoClicar: async () => { await guarda.sairSemSalvar({ comCopia: true }); vai(); } })] : []));
    } });
    j.corpo.append(el("p", { class: "aq-sv-frase", text: e.desde ? `O que você mudou desde o último salvamento, ${noTempo(e.desde)}, ainda não foi salvo.` : "O que você mudou aqui ainda não foi salvo." }), recado); j.pe.append(bFica, bSair, bSalva); bSalva.focus();
  }
  /** O que falta já está indo: espera um pouco antes de incomodar. */
  async function fotoESegue(seguir) { if (foto.falta()) { bSalvar.classList.add("aq-salvar--espera"); await foto.antesDeSair().catch(() => null); bSalvar.classList.remove("aq-salvar--espera"); } seguir(); }
  async function deixar(seguir) {
    const indo = guarda.indo(); if (indo) { bSalvar.classList.add("aq-salvar--espera"); const ok = await Promise.race([indo, new Promise((r) => setTimeout(r, 6000, false))]); bSalvar.classList.remove("aq-salvar--espera"); if (ok && !guarda.pendente()) { await fotoESegue(seguir); return; } }
    if (guarda.pendente()) perguntar(seguir); else await fotoESegue(seguir);
  }
  const sair = (url) => deixar(() => { location.href = url; });
  let saindoJa = false; // a foto já teve a vez dela: o clique repetido passa direto
  // todo link desta aba (o voltar, o menu do painel, o botão de um aviso) passa por aqui antes de qualquer outro ouvinte
  window.addEventListener("click", (e) => {
    const a = e.target.closest && e.target.closest("a[href]"); if (!a || !E.raiz.isConnected || !(guarda.pendente() || (foto.falta() && !saindoJa)) || e.button || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey || a.hasAttribute("download") || (a.target && a.target !== "_self")) return;
    const u = new URL(a.href, location.href); if (!/^https?:$/.test(u.protocol) || (u.pathname === location.pathname && u.search === location.search)) return;
    e.preventDefault(); e.stopImmediatePropagation(); deixar(() => { saindoJa = true; if (a.isConnected) a.click(); else location.href = u.href; });
  }, true);
  // fechar a aba, recarregar, o voltar do navegador: quem pergunta é o navegador, e a cópia fica no aparelho
  window.addEventListener("beforeunload", (e) => { if (!guarda.pendente()) return; guarda.copiar(); guarda.guardar({ rapido: true }); e.preventDefault(); e.returnValue = ""; });
  window.addEventListener("pagehide", () => { if (guarda.pendente()) guarda.copiar(); });
  window.addEventListener("pageshow", (e) => { if (e.persisted) guarda.voltou(); });
  window.addEventListener("online", () => guarda.tentar());
  document.addEventListener("visibilitychange", () => { if (!document.hidden || !guarda.pendente()) return; guarda.copiar(); if (!aberta) guarda.guardar({ rapido: true }); });

  /* ------------------------------------------------------------ duas janelas no mesmo projeto */
  async function resolverConflito(depois = null) {
    if (aberta) return; semRecado(); const quem = el("p", { class: "aq-sv-frase", text: "Alguém salvou uma versão mais nova depois que você abriu esta tela." }), recado = el("p", { class: "aq-sv-recado", role: "status", hidden: true });
    const j = janelaDeCima(E, { titulo: `Este ${oQue} mudou em outro lugar`, classe: "aq-janela--sair", aoFechar: () => { aberta = null; } }); aberta = j;
    const escolha = (ic, t, sub, faz) => el("button", { type: "button", class: "aq-sv-escolha", on: { click: async () => { const l = [...j.corpo.querySelectorAll("button")]; for (const b of l) b.disabled = true; try { await faz(); } catch (erro) { for (const b of l) b.disabled = false; recado.hidden = false; recado.replaceChildren(icone(ICONES.erro), el("span", { text: erro.message })); } } } }, icone(ic), el("span", {}, el("strong", { text: t }), el("small", { text: sub })));
    j.corpo.append(quem,
      escolha("bi-cloud-arrow-down", "Abrir a versão mais nova", "O que está nesta tela vai para o Histórico, e você continua da mais nova.", async () => { await E.pedir("conflito", { fazer: "abrir_a_nova", dados: blob(texto()) }); await guarda.sairSemSalvar(); if (depois) { j.fechar(); depois(); } else location.reload(); }),
      escolha("bi-display", "Ficar com a desta tela", "A mais nova vai para o Histórico, e vale o que você está vendo aqui.", async () => { const r = await E.pedir("conflito", { fazer: "ficar_com_a_minha" }); guarda.resolver(r.edicao); j.fechar(); if (await guarda.guardar({ rapido: true })) { avisar("sucesso", "Ficou a desta tela", "A outra está no Histórico."); if (depois) depois(); } }), recado);
    j.pe.append(el("p", { class: "aq-mini", text: "Nada é salvo até você escolher." }), botao({ texto: "Decidir depois", aoClicar: j.fechar }));
    try { const r = await E.pedir("conflito", { fazer: "ver" }); if (r.eu) quem.textContent = `Você salvou este ${oQue} em outra janela ou aparelho ${noTempo(r.em)}, depois de abrir esta tela.`; else if (r.quem) quem.textContent = `${r.quem} salvou uma versão mais nova ${noTempo(r.em)}, depois que você abriu esta tela.`; } catch { /* sem o nome, a frase geral serve */ }
  }

  /** Para quem vai usar o que está no servidor: no conflito ainda sem resposta, a pergunta volta. */
  async function garantir(op) { const ok = await guarda.guardar(op); if (!ok && guarda.estado().k === "conflito") resolverConflito(); return ok; }

  /* ------------------------------------------------------------ o que ficou neste aparelho */
  let deixada = null;
  async function abrir() {
    foto.abriu(); const c = await copia.achar(); if (!c) return; if (c.texto === texto()) { copia.largar(); return; }
    // a gravação pode ter chegado com a aba já fechada: aí não há o que recuperar
    try { const r = await E.pedir("copia", { dados: blob(c.texto) }); if (r.igual) { copia.largar(); return; } } catch (erro) { if (erro.status === 400) { copia.largar(); return; } }
    try { c.doc = JSON.parse(c.texto); } catch { copia.largar(); return; } deixada = c; oferecer();
  }
  async function recuperar(c = deixada) {
    if (E.doc.objetos.length && !(await guarda.guardar({ versao: "antes", rapido: true }))) throw new Error(guarda.estado().recado || "Não deu para guardar o que está na tela. Tente de novo.");
    // a do aparelho só sai de lá quando o servidor confirmar
    E.trocarDoc(JSON.parse(c.texto)); deixada = null; guarda.guardar().then((ok) => ok && copia.largar());
    avisar("sucesso", "Alterações recuperadas", "", { rotulo: "Desfazer", aoClicar: () => E.desfazer() });
  }
  const descartar = () => { deixada = null; copia.largar(); };
  function oferecer() {
    if (!deixada || aberta) return; const c = deixada, recado = el("p", { class: "aq-sv-recado", role: "status", hidden: true }), j = janelaDeCima(E, { titulo: "Recuperar o que não foi salvo?", classe: "aq-janela--sair aq-janela--duas", aoFechar: () => { aberta = null; } }); aberta = j;
    const traz = botao({ icone: "bi-arrow-counterclockwise", texto: "Recuperar", classe: "aq-botao--ok", aoClicar: async () => { traz.disabled = larga.disabled = true; try { await recuperar(c); j.fechar(); } catch (erro) { traz.disabled = larga.disabled = false; recado.hidden = false; recado.replaceChildren(icone(ICONES.erro), el("span", { text: erro.message })); } } }), larga = botao({ texto: "Ficar com o que está salvo", aoClicar: () => { descartar(); j.fechar(); } });
    j.corpo.append(el("p", { class: "aq-sv-frase", text: `Neste aparelho ficaram alterações ${/^às/.test(noTempo(c.em)) ? `de hoje ${noTempo(c.em)}` : noTempo(c.em).replace(/^em/, "de").replace(/^ontem/, "de ontem")} que não chegaram a ser salvas.` }), el("div", { class: "aq-sv-duas" }, miniatura(E, E.doc, "O que está salvo"), miniatura(E, c.doc, "Neste aparelho")), recado); j.pe.append(larga, traz); traz.focus();
  }

  const S = { guarda, botao: bSalvar, bHistorico, salvar, garantir, sair, abrir, oQue, recuperar, descartar, oferecer, get deixada() { return deixada; }, foto, semRecado };
  return S;
}
