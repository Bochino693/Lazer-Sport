/* ======================================================================
   O PASSEIO: a chegada pelo alto, o filme que entra pela porta e para na
   frente de cada brinquedo, e o andar livre (teclado, ou o direcional no
   celular). O editor e a página do cliente usam este mesmo arquivo.

   abrirCinema({ raiz, palco, doc, catalogo, medidas, livre, aoFechar, semFechar })
     -> { fechar, tocar, andar, gravar(aoAndar) }
   ====================================================================== */
import { prepararSala, nomeDe, itemDe, estimativa } from "./motor.js";
import { rotaDoPasseio, criarChao, comecoLivre } from "./passeio.js";
import { medidaDe, botaoDasMedidas } from "./medidas.js";
import { el, icone, botao } from "./ui.js";

export function abrirCinema({ raiz, palco, doc, catalogo, medidas = null, livre = false, aoFechar = null, semFechar = false, ilustrativo = () => false }) {
  const T = palco.T, sala = prepararSala(doc.espaco), rota = rotaDoPasseio(doc, catalogo), chao = criarChao(doc, catalogo, { dentro: true }), antes = medidas ? { sala: medidas.ligado.sala, nomes: medidas.ligado.nomes } : null; let andando = false, fechado = false, parada = -1, chegada = 0;
  const quem = el("div", { class: "aq-cinema-quem", "aria-live": "polite" }), fio = el("i"), bToca = botao({ icone: "bi-pause-fill", titulo: "Pausar", classe: "aq-botao--icone", aoClicar: () => (andando ? tocar(0) : pausar()) }), bLivre = botao({ icone: "bi-person-walking", texto: "Andar sozinho", titulo: "Andar por conta própria", aoClicar: () => (andando ? tocar(0) : andar()) });
  const pontos = el("div", { class: "aq-cinema-pontos" }, rota.paradas.map((p, i) => el("button", { type: "button", title: p.nome, "aria-label": p.nome, on: { click: () => ir(i) } }))), manche = el("div", { class: "aq-manche", hidden: true, "aria-label": "Andar" }, el("i")), dica = el("p", { class: "aq-cinema-dica", hidden: true });
  const caixa = el("div", { class: "aq-cinema" }, quem, manche, dica, el("div", { class: "aq-cinema-barra" }, el("div", { class: "aq-cinema-fio" }, fio), el("div", { class: "aq-cinema-botoes" }, botao({ icone: "bi-skip-start-fill", titulo: "O brinquedo anterior", classe: "aq-botao--icone", aoClicar: () => ir(Math.max(0, parada - 1)) }), bToca, botao({ icone: "bi-skip-end-fill", titulo: "O próximo brinquedo", classe: "aq-botao--icone", aoClicar: () => ir(Math.min(rota.paradas.length - 1, parada + 1)) }), pontos, medidas ? botaoDasMedidas(medidas) : null, bLivre, semFechar ? null : botao({ icone: "bi-x-lg", texto: "Sair", titulo: "Voltar (Esc)", aoClicar: fechar }))));
  raiz.append(caixa); raiz.classList.add("aq-no-cinema"); if (medidas) medidas.ligar({ sala: true, nomes: true });

  function mostrar(i) { if (i === parada) return; parada = i; [...pontos.children].forEach((b, k) => b.setAttribute("aria-current", String(k === i))); const p = rota.paradas[i]; if (!p) { quem.classList.remove("aq-cinema-quem--sim"); return; } const o = doc.objetos.find((q) => q.id === p.id), it = o.tipo === "item" ? itemDe(o.ref, catalogo) : null; quem.replaceChildren(...(it && it.capa ? [el("img", { src: it.capa, alt: "" })] : []), el("div", {}, el("strong", { text: p.nome }), p.faz ? el("span", { class: "aq-cinema-faz", text: p.faz }) : !medidas || medidas.ligado.medidas ? el("span", { text: medidaDe(o) }) : null, ilustrativo(o) ? el("small", { text: "desenho 3D ilustrativo" + (estimativa(it) ? `, ${estimativa(it)} estimada` : "") }) : null)); quem.classList.add("aq-cinema-quem--sim"); }
  function andou(q, total) { fio.style.width = `${(q / total) * 100}%`; let i = -1; rota.paradas.forEach((p, k) => { if (q >= p.quadro - rota.fps * 0.7) i = k; }); const p = rota.paradas[i]; mostrar(p && q > p.quadro + rota.fps * 2.4 ? -1 : i); }
  function tocar(de = 0) { clearTimeout(chegada); andando = false; manche.hidden = dica.hidden = true; bLivre.setAttribute("aria-pressed", "false"); if (!rota.quadros.length) { andar(); return; } icones(true); palco.tocar(rota, { de, aoAndar: andou, aoFim: () => { icones(false); mostrar(-1); fio.style.width = "100%"; terminou = true; } }); }
  let terminou = false; const icones = (toca) => { bToca.querySelector("i").className = "bi " + (toca ? "bi-pause-fill" : "bi-play-fill"); bToca.title = toca ? "Pausar" : "Continuar"; };
  function pausar() { if (chegada) { clearTimeout(chegada); chegada = 0; tocar(0); return; } const f = palco.pe.filme; if (!f) { terminou = false; tocar(0); return; } f.parado = !f.parado; icones(!f.parado); palco.pedir(); }
  function ir(i) { const p = rota.paradas[i]; if (p) { parada = -1; tocar(Math.max(0, p.quadro - 2)); } }
  function andar() { clearTimeout(chegada); chegada = 0; const pe = palco.pe, porta = sala.portas[0], f = palco.modo === "pe" ? { x: pe.x, z: pe.z, giro: pe.giro, piso: pe.piso || 0 } : comecoLivre(porta ? { x: porta.meio[0] + porta.lado.n[0] * 0.8, z: porta.meio[1] + porta.lado.n[1] * 0.8, giro: Math.atan2(porta.lado.n[0], porta.lado.n[1]) } : { x: 0, z: sala.z1 - 1, giro: Math.PI }, (x, z) => chao.eLivre(x, z)); andando = true; mostrar(-1); icones(false); fio.style.width = "0"; bLivre.setAttribute("aria-pressed", "true"); let modulo = null; palco.entrarAPe({ ...f, eLivre: (x, z) => chao.eLivre(x, z), chaoEm: (x, z, y, pisou) => { const v = chao.alturaEm(x, z, y, modulo); if (pisou && v !== null) modulo = chao.modulo; return v; } }); const dedo = matchMedia("(pointer: coarse)").matches; manche.hidden = !dedo; dica.hidden = false; dica.textContent = dedo ? "Toque no chão para ir até lá, ou ande pelo botão redondo. Arraste para olhar em volta." : "Ande com W A S D ou as setas · olhe arrastando · Shift anda mais rápido"; setTimeout(() => { dica.hidden = true; }, 5500); }
  /** A chegada: um giro pelo alto antes de entrar pela porta. */
  function chegar() { const c = new T.Vector3((sala.x0 + sala.x1) / 2, sala.pe * 0.2, (sala.z0 + sala.z1) / 2), cantos = sala.contorno.flatMap(([x, z]) => [[x, 0, z], [x, sala.pe * 0.7, z]]), v = palco.vista; icones(true); if (matchMedia("(prefers-reduced-motion: reduce)").matches) { tocar(0); return; } palco.desfocar(); v.alvo.copy(c); v.giro = 1.15; v.inclinacao = 0.95; v.distancia = palco.distanciaPara(cantos, c, 1.15, 0.95, 1.15); palco.pedir(true); palco.irPara({ alvo: c, giro: -0.35, inclinacao: 0.42, distancia: palco.distanciaPara(cantos, c, -0.35, 0.42, 0.92) }, 4200); chegada = setTimeout(() => { chegada = 0; tocar(0); }, 4300); }

  // andando: tocar no chão leva até lá (e quem segura o direcional manda mais que o toque)
  const cliqueDeAntes = palco.ouvir.clique, duploDeAntes = palco.ouvir.duplo; palco.ouvir.clique = palco.ouvir.duplo = (e) => { if (!andando) return; const a = palco.acertar(e), o = a && a.id && doc.objetos.find((q) => q.id === a.id), c = palco.noChao(e, 0), eu = palco.pe, d = o ? [o.x, o.z] : c; if (!d) return; const x = Math.max(sala.x0 + 0.3, Math.min(sala.x1 - 0.3, d[0])), z = Math.max(sala.z0 + 0.3, Math.min(sala.z1 - 0.3, d[1])); if (Math.hypot(x - eu.x, z - eu.z) > 0.35) palco.andarAte(x, z); dica.hidden = true; };

  // o direcional do celular
  let dedo = null; manche.addEventListener("pointerdown", (e) => { dedo = e.pointerId; manche.setPointerCapture(dedo); mexe(e); }); manche.addEventListener("pointermove", (e) => { if (e.pointerId === dedo) mexe(e); });
  const solta = () => { dedo = null; palco.pe.manche = [0, 0]; manche.firstChild.style.transform = ""; }; manche.addEventListener("pointerup", solta); manche.addEventListener("pointercancel", solta);
  function mexe(e) { const r = manche.getBoundingClientRect(), R = r.width / 2; let x = (e.clientX - r.left - R) / R, y = (e.clientY - r.top - R) / R; const m = Math.hypot(x, y); if (m > 1) { x /= m; y /= m; } palco.pe.manche = [x, -y]; manche.firstChild.style.transform = `translate(${x * R * 0.55}px, ${y * R * 0.55}px)`; palco.pedir(); }
  const tecla = (e) => { if (e.key === "Escape" && !semFechar) fechar(); else if (e.key === " ") { e.preventDefault(); if (!andando) pausar(); } else if (!andando && e.key === "ArrowRight") ir(Math.min(rota.paradas.length - 1, parada + 1)); else if (!andando && e.key === "ArrowLeft") ir(Math.max(0, parada - 1)); }; document.addEventListener("keydown", tecla);
  function fechar() { if (fechado) return; fechado = true; clearTimeout(chegada); document.removeEventListener("keydown", tecla); caixa.remove(); palco.ouvir.clique = cliqueDeAntes; palco.ouvir.duplo = duploDeAntes; raiz.classList.remove("aq-no-cinema"); palco.sairDoPe(); palco.mostrarTudo(sala); if (medidas && antes) medidas.ligar(antes); if (aoFechar) aoFechar(); }
  if (livre) andar(); else chegar(); void terminou; void nomeDe; void icone;
  return { fechar, tocar, andar, rota, caixa };
}

/** O filme do passeio num arquivo de vídeo (webm ou mp4, o que o navegador souber gravar). */
export async function gravarPasseio({ palco, doc, catalogo, aoAndar, parou = () => false }) {
  const tela = palco.renderer.domElement; if (!tela.captureStream || !window.MediaRecorder) throw new Error("este navegador não grava vídeo; use o Chrome ou o Edge");
  const tipo = ["video/mp4;codecs=avc1", "video/webm;codecs=vp9", "video/webm"].find((t) => MediaRecorder.isTypeSupported(t)), rota = rotaDoPasseio(doc, catalogo, { maximo: 9, pausa: 1.3 }), fluxo = tela.captureStream(30), g = new MediaRecorder(fluxo, { mimeType: tipo, videoBitsPerSecond: 9_000_000 }), partes = []; if (!rota.quadros.length) throw new Error("ponha alguma coisa no projeto antes");
  g.ondataavailable = (e) => e.data.size && partes.push(e.data); const fim = new Promise((ok) => { g.onstop = ok; }); g.start(1000);
  await new Promise((ok) => { palco.tocar(rota, { aoAndar: (q, t) => { aoAndar(q / t); if (parou()) { palco.pe.filme = null; ok(); } }, aoFim: ok }); }); g.stop(); await fim; palco.sairDoPe(); if (parou()) return null; return new Blob(partes, { type: tipo.split(";")[0] });
}
