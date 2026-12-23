/* ======================================================================
   O PASSEIO DO CLIENTE: a página do link. O espaço dele girando na tela,
   o filme que entra pela porta, o andar livre e cada brinquedo de frente,
   com nome e medida. O botão Medidas esconde e mostra (vem ligado).
   ====================================================================== */
import * as M from "./motor.js";
import { carregarBibliotecas, criarPalco } from "./palco.js";
import { criarCena, eIlustrativo } from "./cena.js";
import { temaEscuro } from "./casa.js";
import { criarMedidas, medidaDe, botaoDasMedidas } from "./medidas.js";
import { sequencia } from "./passeio.js";
import { abrirCinema } from "./cinema.js";
import { criarEntrada } from "./entrada.js";
import { criarMapa } from "./mapa.js";
import { el, icone, botao, janela } from "./ui.js";

/** `dados`: os da página, ou os de uma opção (opcoes-cliente.js). `saida`: o sinal que desmonta tudo, para a próxima opção abrir sozinha na memória. */
export async function iniciar(raiz, dados = JSON.parse(document.getElementById("aqDados").textContent), saida = new AbortController().signal) {
  const acha = (s) => raiz.querySelector(s), espera = acha(".aq-abrindo"), doc = dados.documento, catalogo = dados.catalogo, ilustrativo = (o) => eIlustrativo(o, catalogo);
  let libs; try { libs = await carregarBibliotecas(raiz.dataset); } catch (erro) { espera.replaceChildren(el("strong", { text: "O 3D não abriu." }), el("p", { text: "Confira a internet e abra o link de novo." })); throw erro; }
  if (saida.aborted) return; const { T } = libs, estilo = getComputedStyle(raiz), corDe = (v, p) => estilo.getPropertyValue(v).trim() || p, escuro = temaEscuro(doc.tema);
  const palco = criarPalco(acha("canvas"), libs, { camadaNomes: acha(".aq-nomes"), fundo: corDe("--aq-fundo-3d", "#ffe3c4"), luzDoChao: corDe("--aq-luz-3d", "#fffaf2") }), cena = criarCena(T, { ...libs, receitas: new Map(Object.entries(dados.criados || {})), imagens: (id) => (dados.imagens_da_sala || {})[id], aoMudar: () => palco.pedir(true), aquecer: (g) => palco.aquecer(g) }), medidas = criarMedidas(T, palco, { cor: corDe("--acento", "#f2700f"), corSala: corDe("--cota", "#6a4a35") });
  let salaG = cena.desenharSala(doc); const sala = salaG.userData.sala, grupos = new Map(); palco.mundo.add(salaG);
  // a sala na hora; as coisas entram uma a uma (entrada.js), e a que o cliente pedir antes da vez entra já
  const porNaSala = (o, g) => { g.userData.id = o.id; grupos.set(o.id, g); palco.mundo.add(g); }, grupoDe = (id) => { if (!grupos.has(id)) porNaSala(objeto(id), cena.desenharObjeto(objeto(id), doc, catalogo)); return grupos.get(id); }, entrada = criarEntrada({ raiz, palco, cena });
  palco.iluminar(sala, { escuro }); medidas.sala(doc); medidas.nomes(doc, catalogo, { ilustrativo });

  /* ------------------------------------------------ cada brinquedo de frente */
  const ordem = sequencia(doc, catalogo), objeto = (id) => doc.objetos.find((o) => o.id === id), quem = acha(".cli-quem"), barra = acha(".cli-barra"); let aqui = -1, girando = true, cinema = null;
  const nome = el("strong"), medida = el("span"), aviso = el("small");
  function mostrar(i) { girando = false; aqui = (i + ordem.length) % ordem.length; const o = objeto(ordem[aqui]), it = o.tipo === "item" ? M.itemDe(o.ref, catalogo) : null; palco.focar(grupoDe(o.id)); medidas.escolhido(o, doc, { vizinhos: false }); nome.textContent = M.nomeDe(o, catalogo); medida.textContent = medidaDe(o); aviso.textContent = ilustrativo(o) ? `Desenho 3D ilustrativo. ${M.estimativa(it) ? `A ${M.estimativa(it)} é estimada.` : "A medida é a real."}` : ""; quem.replaceChildren(...[it && it.capa ? el("img", { src: it.capa, alt: "" }) : null, el("div", {}, el("b", { text: `${aqui + 1} de ${ordem.length}` }), nome, medidas.ligado.medidas ? medida : null, aviso)].filter(Boolean)); quem.hidden = false; raiz.classList.add("cli-perto"); }
  function tudo() { aqui = -1; quem.hidden = true; raiz.classList.remove("cli-perto"); medidas.escolhido(null); palco.mostrarTudo(sala); }
  medidas.aoLigar.add(() => { if (aqui >= 0) { if (medidas.ligado.medidas) nome.after(medida); else medida.remove(); } });
  palco.ouvir.foco = (g) => { medidas.foco(g && g.userData.id); if (!g && aqui >= 0) { aqui = -1; quem.hidden = true; raiz.classList.remove("cli-perto"); medidas.escolhido(null); } };
  const tocou = (e) => { const a = palco.acertar(e), i = a && a.id ? ordem.indexOf(a.id) : -1; if (i >= 0) mostrar(i); else if (aqui >= 0) tudo(); }; palco.ouvir.clique = tocou; palco.ouvir.duplo = (e) => { const a = palco.acertar(e); if (a && a.id) { tocou(e); return; } const q = palco.noChao(e, 0); if (q && palco.modo === "volta") { girando = false; palco.voarPara(q[0], q[1]); } }; palco.ouvir.camera = () => { girando = false; };
  palco.aCadaQuadro.add((dt) => { if (!girando || cinema || palco.modo !== "volta" || matchMedia("(prefers-reduced-motion: reduce)").matches) return false; palco.vista.giro += dt * 0.07; return true; });

  /* ------------------------------------------------ o filme e o andar */
  function passeio(livre) { girando = false; tudo(); cinema = abrirCinema({ raiz, palco, doc, catalogo, medidas, livre, ilustrativo, aoFechar: () => { cinema = null; girando = true; } }); }
  acha(".cli-acoes").append(botao({ icone: "bi-play-circle-fill", texto: "Fazer o passeio", classe: "aq-botao--magico cli-grande", aoClicar: () => passeio(false) }), botao({ icone: "bi-person-walking", texto: "Andar por dentro", classe: "cli-grande", aoClicar: () => passeio(true) }));
  barra.append(botao({ icone: "bi-chevron-left", titulo: "O brinquedo anterior, de frente", classe: "aq-botao--icone", aoClicar: () => mostrar(aqui < 0 ? ordem.length - 1 : aqui - 1) }), botao({ icone: "bi-geo-alt-fill", texto: "Ir para", titulo: "Escolher o que ver", classe: "cli-um", aoClicar: () => mapa.abrir() }), botao({ icone: "bi-chevron-right", titulo: "O próximo brinquedo, de frente", classe: "aq-botao--icone", aoClicar: () => mostrar(aqui + 1) }), el("span", { class: "aq-barra-risco" }), botao({ icone: "bi-arrows-fullscreen", titulo: "Ver o espaço todo", classe: "aq-botao--icone", aoClicar: () => { girando = true; tudo(); } }), botaoDasMedidas(medidas), dados.imagens.length ? botao({ icone: "bi-images", texto: "Fotos", classe: "cli-fotos", aoClicar: abrirFotos }) : "");
  // no site, a ficha do projeto (o texto e o que tem)
  const ficha = acha(".cli-ficha"); if (ficha) { const abre = botao({ icone: "bi-info-circle", texto: "Sobre", classe: "cli-sobre", ligado: false, aoClicar: () => virar(ficha.hidden) }), virar = (sim) => { ficha.hidden = !sim; abre.setAttribute("aria-pressed", String(sim)); raiz.classList.toggle("cli-lendo", sim); if (sim) ficha.querySelector("button").focus(); else abre.focus(); }; ficha.querySelector("button").addEventListener("click", () => virar(false)); ficha.addEventListener("keydown", (e) => { if (e.key === "Escape") { e.stopPropagation(); virar(false); } }); barra.append(abre); }
  if (!ordem.length) barra.querySelectorAll("button:nth-child(-n+3)").forEach((b) => { b.disabled = true; });
  function abrirFotos() { const j = janela(raiz, { titulo: "Imagens do projeto", classe: "aq-janela--larga" }); j.corpo.append(el("div", { class: "cli-galeria" }, dados.imagens.map((i) => el("figure", {}, i.tipo === "video" ? el("video", { src: i.url, controls: true, preload: "metadata", playsinline: true }) : el("a", { href: i.url, target: "_blank", rel: "noopener" }, el("img", { src: i.url, alt: i.legenda || "Imagem do projeto", loading: "lazy" })), i.legenda ? el("figcaption", { text: i.legenda }) : null)))); }

  /* ------------------------------------------------ começar */
  const celular = matchMedia("(max-width: 760px)"), arrumar = () => palco.margens(celular.matches ? { esq: 0, dir: 0, topo: 150, baixo: 215 } : { esq: 0, dir: 0, topo: 96, baixo: 150 }); celular.addEventListener("change", arrumar, { signal: saida }); arrumar(); palco.mostrarTudo(sala, 0);
  saida.addEventListener("abort", () => { entrada.parar(); if (cinema) cinema.fechar(); cena.adesivos.parar(); palco.destruir(); });
  const mapa = criarMapa({ raiz, palco, doc: () => doc, catalogo, focar: (id) => mostrar(ordem.indexOf(id)), tudo: () => { girando = true; tudo(); }, andar: (x, z) => palco.andarAte(x, z) }); mapa.atualizar(); await palco.comecar(); if (saida.aborted) return;
  document.addEventListener("keydown", (e) => { if (cinema || !ordem.length) return; if (e.key === "ArrowRight") mostrar(aqui + 1); else if (e.key === "ArrowLeft") mostrar(aqui < 0 ? ordem.length - 1 : aqui - 1); else if (e.key === "Escape" && aqui >= 0) tudo(); }, { signal: saida });
  void icone; window.passeio3d = { palco, mostrar, passeio, medidas }; espera.classList.add("aq-abrindo--foi"); setTimeout(() => espera.remove(), 700);
  const entram = () => entrada.entrar({ objetos: doc.objetos, doc, catalogo, vale: (o) => !grupos.has(o.id), por: porNaSala });
  // uma queda em que o navegador apagou as pinturas: a sala e as coisas são pintadas outra vez (pinturas.js)
  palco.ouvir.voltou = ({ apagadas }) => { if (!apagadas || saida.aborted) return; if (aqui >= 0) tudo(); for (const g of [salaG, ...grupos.values()]) cena.soltar(g); grupos.clear(); cena.renascer(); salaG = cena.desenharSala(doc); palco.mundo.add(salaG); palco.iluminar(sala, { escuro }); entram(); };
  await entram(); raiz.dataset.pronto = "1";
}
