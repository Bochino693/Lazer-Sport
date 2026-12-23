/* ======================================================================
   MANDAR PARA O CLIENTE (LEIA-ME-V10, seção 204): um toque e a folha se
   apronta sozinha, com o andamento à vista.

     abrirMandar(E, { oque, ids, titulo })
       oque     "modelos" (os salvos) ou "projeto" (o que está aberto);
                sem dizer, a folha pergunta quando há os dois
       ids      quais modelos vão marcados

   Guarda o que mudou, tira as fotos que faltam e liga o link. Se nada mudou
   desde a última vez, abre direto na folha pronta. NADA SAI SOZINHO: a
   mensagem abre no WhatsApp da pessoa, e quem envia é ela. O telefone e o
   texto ficam nesta janela: não são guardados nem vão para o servidor.
   ====================================================================== */
import * as M from "./motor.js";
import { completarFotos, baixarDeck, janelaPorCima, pedir, projetoUrl } from "./opcoes.js";
import { folhasDaCasa, FOLHAS } from "./folhas-casa.js";
import { pdfDe } from "./papel.js";
import { el, icone, botao, fichas, campoTexto, avisar, baixar, nomeDeArquivo } from "./ui.js";

const plural = (n, um, varios) => `${n} ${n === 1 ? um : varios}`;

/* ====================================================================== a mensagem e o endereço */
/** Só os números, com o 55 na frente. "" se não dá um telefone inteiro com DDD. */
export function numeroDoWhatsApp(telefone) {
  const d = String(telefone || "").replace(/\D/g, "").replace(/^0+/, ""); if (d.length < 10 || d.length > 13) return "";
  const daCasa = typeof window !== "undefined" && window.Painel && window.Painel.whatsapp; return daCasa ? daCasa.numero(d) : d.length <= 11 ? "55" + d : d;
}
/** Sem telefone, o WhatsApp abre para a pessoa escolher o contato. */
export const enderecoDoWhatsApp = (telefone, mensagem) => `https://wa.me/${numeroDoWhatsApp(telefone)}?text=${encodeURIComponent(mensagem)}`;
/** (11) 95555-0000 */
export function telefoneBonito(t) { const d = String(t || "").replace(/\D/g, "").replace(/^0+/, "").replace(/^55(?=\d{10,11}$)/, ""); return d.length === 11 ? `(${d.slice(0, 2)}) ${d.slice(2, 7)}-${d.slice(7)}` : d.length === 10 ? `(${d.slice(0, 2)}) ${d.slice(2, 6)}-${d.slice(6)}` : String(t || "").trim(); }
/** O texto pronto: quem é, o que a pessoa vai ver e o link. `sala`: { largura, comprimento }. */
export function mensagemPronta({ nome = "", quantos = 0, sala = null, url = "" }) {
  const espaco = sala && sala.largura && sala.comprimento ? `o seu espaço de ${M.metros(sala.largura)} × ${M.metros(sala.comprimento)} m` : "o seu espaço", ola = `Olá${nome ? `, ${nome}` : ""}! Aqui é da Lazer & Sport.`;
  const oque = !quantos ? `O projeto d${espaco} está pronto para você ver em 3D.\n\nToque no link para girar, passear por dentro e conferir as medidas:` : quantos === 1 ? `Preparei uma ideia para ${espaco}.\n\nToque no link para ver em 3D, com as fotos e as medidas:` : `Preparei ${quantos} ideias para ${espaco}.\n\nToque no link para ver cada uma em 3D, com as fotos e as medidas, e marque a que mais gostou:`;
  return `${ola}\n\n${oque}\n${url}`;
}

/* ====================================================================== a janela */
export function abrirMandar(E, { oque = "", ids = null, titulo } = {}) {
  const modelos = () => E.dados.opcoes || [], link = () => E.dados.link_das_opcoes || {}, limite = E.dados.max_no_link || 6, temProjeto = !!E.doc.objetos.length && !E.dados.opcao, cliente = () => (E.dados.campo_cliente || {}).ligado || null, nomeDoCliente = E.dados.cliente || "";
  if (!modelos().length && !temProjeto) { avisar("aviso", "Ainda não há o que mandar", "Gere as ideias ou ponha um brinquedo no projeto."); return null; }
  if (!oque && !(modelos().length && temProjeto)) oque = modelos().length ? "modelos" : "projeto";
  const j = janelaPorCima(E, { titulo: "Mandar para o cliente", sub: nomeDoCliente || "Projeto sem cliente ainda", classe: "aq-janela--mandar" }), topo = el("div", { class: "aq-md-topo" }), meio = el("div", { class: "aq-md-meio", "aria-live": "polite" });
  const quais = new Set(ids && ids.length ? ids : link().ligado && modelos().some((o) => o.no_link) ? modelos().filter((o) => o.no_link).map((o) => o.id) : modelos().slice(-limite).map((o) => o.id)); let vez = 0, telefone = null, mensagem = null, mexida = false; j.corpo.append(topo, meio);

  /* ------------------------------------------------ o que vai */
  const trocar = (v) => { oque = v; mexida = false; mensagem = null; mostrarTopo(); preparar(); };
  /** Há modelos salvos e um projeto aberto, e a pessoa não disse qual: a pergunta, com a cara de cada um. */
  function perguntar() {
    const l = modelos(), escolha = (v, titulo, sub, cara) => el("button", { type: "button", class: "aq-md-escolha", on: { click: () => trocar(v) } }, el("span", { class: "aq-md-cara", "aria-hidden": "true" }, cara), el("span", {}, el("strong", { text: titulo }), el("small", { text: sub })), icone("bi-chevron-right"));
    topo.replaceChildren(); meio.replaceChildren(el("p", { class: "aq-md-pergunta", text: "O que você quer mandar?" }), escolha("modelos", l.length === 1 ? "O modelo salvo" : `Os ${l.length} modelos salvos`, "O cliente vê lado a lado, abre cada um em 3D e marca o que gostou.", l.slice(-3).map((o) => (o.mini || o.fotos.chega ? el("img", { src: o.mini || o.fotos.chega, alt: "" }) : icone("bi-image")))), escolha("projeto", "O projeto aberto", "O cliente passeia em 3D pelo projeto como ele está agora.", [icone("bi-box")]));
  }
  function mostrarTopo() {
    topo.replaceChildren(...(modelos().length && temProjeto ? [fichas({ classe: "aq-md-oque", rotulo: "O que mandar", valor: oque, opcoes: [{ v: "modelos", nome: modelos().length === 1 ? "O modelo salvo" : `${modelos().length} modelos salvos`, icone: "bi-columns-gap" }, { v: "projeto", nome: "Projeto aberto", icone: "bi-box" }], aoMudar: trocar })] : []), ...(oque === "modelos" && modelos().length > 1 ? [el("div", { class: "aq-md-quais", role: "group", "aria-label": "Quais modelos vão no link" }, modelos().map(cartao))] : []));
  }
  function cartao(o, i) {
    const vai = () => quais.has(o.id), b = el("button", { type: "button", class: "aq-md-modelo", role: "checkbox", "aria-checked": String(vai()), "aria-label": `Mandar o modelo ${i + 1}: ${o.nome}`, on: { click: () => {
      if (vai()) quais.delete(o.id); else if (quais.size >= limite) { avisar("aviso", `Vão até ${limite} modelos`, "Desmarque um para pôr este: mais que isso o cliente não compara."); return; } else quais.add(o.id); b.setAttribute("aria-checked", String(vai())); escolheu();
    } } }, o.mini || o.fotos.chega ? el("img", { src: o.mini || o.fotos.chega, alt: "" }) : icone("bi-image"), el("span", { class: "aq-md-marca" }, icone("bi-check-lg")), el("strong", { text: o.nome }), o.gostaram ? el("small", {}, icone("bi-heart-fill"), "O cliente gostou") : null); return b;
  }
  const marcados = () => modelos().filter((o) => quais.has(o.id)), iguais = () => { const la = modelos().filter((o) => o.no_link); return la.length === quais.size && la.every((o) => quais.has(o.id)); };
  /** Mudou a escolha: o link só muda quando a pessoa manda. */
  function escolheu() {
    vez++; j.pe.replaceChildren(); const n = quais.size; if (n && link().ligado && !link().mudou && iguais()) { pronto(); return; }
    meio.replaceChildren(el("div", { class: "aq-md-espera" }, el("p", { text: !n ? "Marque pelo menos um modelo." : link().ligado ? "O link ainda mostra a escolha de antes." : "Tudo certo com a escolha?" }), n ? botao({ icone: "bi-send", texto: n === 1 ? "Preparar este modelo" : `Preparar estes ${n} modelos`, classe: "aq-botao--ok aq-botao--grande", aoClicar: preparar }) : null));
  }

  /* ------------------------------------------------ apronta sozinho */
  async function preparar() {
    const minha = ++vez, vivo = () => minha === vez && meio.isConnected; j.pe.replaceChildren();
    if (!oque) { perguntar(); return; }
    if (oque === "modelos" && link().ligado && !link().mudou && iguais() && titulo === undefined && !E.dados.opcao) { pronto(); return; }
    const passos = oque === "modelos" ? [["guardar", E.dados.opcao ? "Guardar o que mudou neste modelo" : "Conferir os modelos salvos"], ["fotos", "Tirar as fotos que faltam"], ["link", "Preparar o link do cliente"]] : [["guardar", "Guardar o projeto"], ["link", "Preparar o link do cliente"]], linhas = new Map(passos.map(([k, nome]) => { const t = el("small"); return [k, { t, li: el("li", { dados: { estado: "" } }, el("span", { class: "aq-md-ponto" }), el("div", {}, el("strong", { text: nome }), t)) }]; }));
    const passo = (k, estado, texto = "") => { const p = linhas.get(k); p.li.dataset.estado = estado; p.t.textContent = texto; p.li.firstChild.replaceChildren(...(estado === "feito" ? [icone("bi-check-lg")] : estado === "agora" ? [el("i", { class: "aq-gira" })] : estado === "falhou" ? [icone("bi-exclamation-lg")] : [])); }; let atual = "guardar";
    meio.replaceChildren(el("ol", { class: "aq-md-passos" }, [...linhas.values()].map((p) => p.li)));
    try {
      passo("guardar", "agora"); if (!(await E.guardar())) throw new Error("O projeto não foi guardado agora. Confira a internet e tente de novo."); if (!vivo()) return; if (oque === "modelos") { await pedir(E, "opcoes", {}, { url: projetoUrl(E) }); for (const id of [...quais]) if (!modelos().some((o) => o.id === id)) quais.delete(id); if (!quais.size) throw new Error("Estes modelos não estão mais salvos."); mostrarTopo(); } passo("guardar", "feito");
      if (oque === "modelos") {
        atual = "fotos"; passo("fotos", "agora"); const ids = [...quais]; let aviso = "";
        try { await completarFotos(E, (t) => { if (vivo() && t) passo("fotos", "agora", t); }, ids); } catch (e) { console.warn("as fotos não saíram todas", e); if (marcados().some((o) => !o.fotos.chega)) throw new Error("As fotos não saíram neste aparelho. Tente de novo ou use um computador."); aviso = "Algumas não saíram: vão as que já estavam prontas."; }
        if (!vivo()) return; mostrarTopo(); passo("fotos", aviso ? "falhou" : "feito", aviso);
        atual = "link"; passo("link", "agora"); await pedir(E, "opcoes_link", { fazer: link().ligado ? "atualizar" : "ligar", quais: ids.join(","), ...(titulo === undefined ? {} : { titulo }) }, { url: projetoUrl(E) }); titulo = undefined;
      } else { atual = "link"; passo("link", "agora"); const r = await E.pedir("passeio", { fazer: "mandar", dados: E.comoArquivo(E.doc) }); E.dados.passeio = r.passeio; if (r.situacao) E.dados.situacao = r.situacao; }
      if (!vivo()) return; passo("link", "feito"); pronto();
    } catch (e) {
      if (!vivo()) return; console.warn("mandar para o cliente parou", e); passo(atual, "falhou", e.message); meio.append(botao({ icone: "bi-arrow-repeat", texto: "Tentar de novo", classe: "aq-botao--ok aq-botao--grande", aoClicar: preparar }));
    }
  }

  /* ------------------------------------------------ a folha pronta */
  function pronto() {
    const deModelos = oque === "modelos", k = deModelos ? link() : E.dados.passeio || {}, n = deModelos ? quais.size : 0, s = E.sala(), url = k.url;
    const ver = el("a", { class: "aq-botao aq-md-ver", href: url, target: "_blank", rel: "noopener" }, icone("bi-eye"), el("span", { text: "Abrir como o cliente vê" })), copia = botao({ icone: "bi-link-45deg", texto: "Copiar o link", aoClicar: () => copiar(url, copia) }), pdf = botao({ icone: "bi-file-earmark-pdf", texto: "Baixar o PDF", aoClicar: () => papel(pdf) });
    if (!telefone) { const c = cliente() || {}; telefone = campoTexto({ rotulo: "WhatsApp do cliente", valor: telefoneBonito(c.whatsapp || c.telefone), limite: 24, dica: "(00) 00000-0000" }); telefone.campo.type = "tel"; telefone.campo.inputMode = "tel"; telefone.campo.autocomplete = "off"; }
    if (!mensagem) { mensagem = campoTexto({ rotulo: "A mensagem (mude o que quiser)", valor: "", limite: 1200, linhas: 8 }); }
    const texto = mensagemPronta({ nome: nomeDoCliente, quantos: n, sala: { largura: s.x1 - s.x0, comprimento: s.z1 - s.z0 }, url }); if (!mexida) mensagem.campo.value = texto;
    const zap = el("a", { class: "aq-botao aq-botao--grande aq-md-zap", target: "_blank", rel: "noopener" }, icone("bi-whatsapp"), el("span")), dica = el("p", { class: "aq-mini", role: "status" });
    function arrumar() {
      const t = mensagem.campo.value, numero = numeroDoWhatsApp(telefone.campo.value), digitou = telefone.campo.value.replace(/\D/g, ""), c = cliente() || {}, semZap = c.canal_telefone === "telefone" && !c.whatsapp && numero && numero === numeroDoWhatsApp(c.telefone);
      zap.href = enderecoDoWhatsApp(telefone.campo.value, t); zap.querySelector("span").textContent = numero ? "Abrir no WhatsApp" : "Escolher o contato no WhatsApp"; dica.dataset.nivel = (digitou && !numero) || semZap || !t.includes(url) ? "aviso" : "";
      dica.replaceChildren(...(!t.includes(url) ? ["A mensagem está sem o link. ", botao({ texto: "Pôr de volta", classe: "aq-md-volta", aoClicar: () => { mensagem.campo.value = `${t.trim()}\n${url}`.trim(); arrumar(); } })] : digitou && !numero ? ["Confira o telefone: precisa do DDD e do número inteiro."] : semZap ? ["O cadastro diz que este número é só telefone, sem WhatsApp."] : ["Abre no seu WhatsApp com a mensagem pronta. Quem envia é você."]));
    }
    telefone.campo.oninput = arrumar; mensagem.campo.oninput = () => { mexida = true; arrumar(); };
    meio.replaceChildren(el("div", { class: "aq-md-pronto" }, icone("bi-check-circle-fill"), el("div", {}, el("strong", { text: deModelos ? (n === 1 ? "O modelo está no link" : `Os ${n} modelos estão no link`) : "O projeto está no link" }), el("small", { text: `${k.em ? `Link de ${k.em}. ` : ""}${k.visitas ? `Aberto ${plural(k.visitas, "vez", "vezes")}${k.visto ? `, a última em ${k.visto}` : ""}.` : "O cliente ainda não abriu."}` }))), el("div", { class: "aq-md-saidas" }, ver, copia, pdf), el("section", { class: "aq-md-mensagem" }, telefone, mensagem)); j.pe.replaceChildren(dica, zap); arrumar();
  }
  async function copiar(url, b) { try { await navigator.clipboard.writeText(url); const t = b.querySelector("span"); t.textContent = "Link copiado"; setTimeout(() => { t.textContent = "Copiar o link"; }, 2200); } catch { const c = el("input", { type: "text", readonly: true, value: url, class: "aq-md-url", "aria-label": "O link do cliente" }); b.replaceWith(c); c.focus(); c.select(); avisar("aviso", "Copie pelo campo", "O navegador não deixou copiar sozinho."); } }
  async function papel(b) {
    const t = b.querySelector("span"), diz = (x) => { if (x) t.textContent = x; }; b.disabled = true; try {
      if (oque === "modelos") await baixarDeck(E, { titulo: link().titulo, ids: [...quais], diz });
      else { const folhas = await folhasDaCasa(E, { alvo: "sala", folhas: Object.keys(FOLHAS), medidas: true, titulo: "", sub: "", parou: () => !b.isConnected, aoPronta: (f) => diz(`Montando: ${FOLHAS[f.chave]}`) }); if (!b.isConnected || !folhas.length) return; baixar(new Blob([await pdfDe(folhas, { titulo: folhas[0].titulo, autor: "Lazer & Sport", assunto: "Projeto" })], { type: "application/pdf" }), `projeto-${nomeDeArquivo(E.dados.nome)}.pdf`); avisar("sucesso", "PDF pronto", plural(folhas.length, "folha A3", "folhas A3") + "."); }
    } catch (e) { avisar("erro", "O PDF não saiu", e.message); } finally { b.disabled = false; t.textContent = "Baixar o PDF"; }
  }
  if (oque) mostrarTopo(); preparar(); return j;
}
