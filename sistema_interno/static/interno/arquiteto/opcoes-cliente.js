/* ======================================================================
   AS OPÇÕES DO CLIENTE: a página do link (LEIA-ME-V10, seção 201). As
   fotos trocam no lugar, a planta sai na hora, e tocar numa opção abre o
   3D dela com o passeio (cliente.js).

   UM 3D DE CADA VEZ: a opção que sai é desmontada antes de a outra entrar,
   e o que ela baixou (JSON) fica guardado para a volta ser na hora. O botão
   de voltar do celular fecha o 3D e devolve as opções onde estavam.
   ====================================================================== */
import { el, icone } from "./ui.js";

export function iniciar(raiz) {
  const cartoes = [...raiz.querySelectorAll(".op-cartao")], molde = document.getElementById("palcoDaOpcao"), baixadas = new Map(), titulo = document.title, csrf = (raiz.querySelector("[name=csrfmiddlewaretoken]") || {}).value || "";
  let palco = null, saida = null, onde = null, gostei = (cartoes.find((c) => c.querySelector(".op-acoes .op-gostei").getAttribute("aria-pressed") === "true") || { dataset: {} }).dataset.opcao || "";
  /** O 3D de uma opção, baixado uma vez só. */
  function dadosDa(c) { const id = c.dataset.opcao; if (!baixadas.has(id)) baixadas.set(id, fetch(c.dataset.url, { credentials: "same-origin" }).then((r) => { if (!r.ok) throw Object.assign(new Error("a opção não abriu"), { fechado: r.status === 404 }); return r.json(); }).catch((e) => { baixadas.delete(id); throw e; })); return baixadas.get(id); }

  /* ------------------------------------------------ as fotos entram duas de cada vez; a que falhar tenta de novo */
  const fila = [...raiz.querySelectorAll("img[data-src]")].sort((a, b) => !!a.closest(".op-vistas") - !!b.closest(".op-vistas"));
  /** Põe a foto na imagem. O servidor cheio devolve erro na hora: espera um pouco e pede outra vez. */
  function carregar(img, url, vezes = 4) { img.dataset.quer = url; return new Promise((ok) => { let n = 0; const fim = () => { img.onload = img.onerror = null; ok(); }; img.onload = () => { delete img.dataset.espera; fim(); }; img.onerror = () => { if (img.dataset.quer !== url) return fim(); if (++n >= vezes) { img.dataset.espera = "nao"; return fim(); } setTimeout(() => { if (img.dataset.quer === url) img.src = `${url}${url.includes("?") ? "&" : "?"}de_novo=${n}`; else fim(); }, 700 * n); }; img.src = url; }); }
  const proxima = async () => { for (let i = fila.shift(); i; i = fila.shift()) await carregar(i, i.dataset.src); }; for (const i of fila) i.dataset.espera = "sim"; proxima(); proxima();

  /* ------------------------------------------------ as fotos e a planta, no cartão */
  for (const c of cartoes) {
    const quadro = c.querySelector(".op-foto"), foto = quadro.querySelector("img"), marcar = (b) => { for (const x of c.querySelectorAll(".op-vistas button")) x.setAttribute("aria-pressed", String(x === b)); }, semPlanta = () => { const p = quadro.querySelector(".op-planta"); if (p) p.remove(); };
    for (const b of c.querySelectorAll("[data-foto]")) b.addEventListener("click", () => { marcar(b); semPlanta(); if (foto) { const k = fila.indexOf(foto); if (k >= 0) fila.splice(k, 1); carregar(foto, b.dataset.foto); foto.alt = `${c.dataset.nome}, ${b.getAttribute("aria-label").toLowerCase()}`; } });
    const bPlanta = c.querySelector(".op-ver-planta"); bPlanta.addEventListener("click", async () => {
      marcar(bPlanta); semPlanta(); const lugar = el("div", { class: "op-planta" }, el("span", { class: "aq-gira" })); quadro.append(lugar);
      try { const [d, m] = await Promise.all([dadosDa(c), import(raiz.dataset.planta)]); lugar.replaceChildren(m.plantaSvg(d.documento, d.catalogo, { letra: 1.6 })); } catch (e) { console.error(e); lugar.replaceChildren(el("p", { text: "A planta não abriu. Confira a internet e toque de novo." })); }
    });
    for (const b of c.querySelectorAll(".op-abrir")) b.addEventListener("click", () => ir(c)); c.querySelector(".op-acoes .op-gostei").addEventListener("click", () => marcarGostei(c));
  }

  /* ------------------------------------------------ gostei desta */
  function mostrarGostei(disse = false) {
    const por = (b, sim) => { b.setAttribute("aria-pressed", String(sim)); b.querySelector("i").className = `bi ${sim ? "bi-heart-fill" : "bi-heart"}`; };
    for (const c of cartoes) { const sim = c.dataset.opcao === gostei; por(c.querySelector(".op-acoes .op-gostei"), sim); c.querySelector(".op-marcou").hidden = !sim; c.dataset.gostei = sim ? "1" : ""; }
    if (palco && onde) { const b = palco.querySelector(".cli-topo .op-gostei"); por(b, onde.dataset.opcao === gostei); if (disse) b.classList.add("op-pulou"); }
  }
  async function marcarGostei(c) {
    const antes = gostei; gostei = gostei === c.dataset.opcao ? "" : c.dataset.opcao; mostrarGostei(true);
    try { const f = new FormData(); f.append("opcao", c.dataset.opcao); const r = await fetch(raiz.dataset.gostei, { method: "POST", body: f, credentials: "same-origin", headers: { "X-CSRFToken": csrf } }), d = await r.json(); if (!r.ok) throw new Error(d.msg); gostei = d.gostei ? String(d.gostei) : ""; mostrarGostei(); } catch (e) { gostei = antes; mostrarGostei(); recado(c, e.message && !/JSON|fetch/i.test(e.message) ? e.message : "Não deu para marcar agora. Confira a internet e toque de novo."); }
  }
  /** Um recado curto embaixo dos botões da opção (ou no alto do 3D). */
  function recado(c, t) { const p = el("p", { class: "op-recado", role: "alert", text: t }), lugar = palco ? palco.querySelector(".cli-topo") : c.querySelector(".op-acoes"); for (const x of lugar.querySelectorAll(".op-recado")) x.remove(); lugar.append(p); setTimeout(() => p.remove(), 6000); }
  mostrarGostei();

  /* ------------------------------------------------ o 3D, um de cada vez */
  function desmontar() { if (saida) saida.abort(); saida = null; if (palco) palco.remove(); palco = null; onde = null; }
  async function montar(c) {
    desmontar(); onde = c; palco = molde.content.firstElementChild.cloneNode(true); saida = new AbortController(); const meu = palco, sinal = saida.signal, acha = (s) => meu.querySelector(s), espera = acha(".aq-abrindo");
    acha("canvas").setAttribute("aria-label", `${c.dataset.nome} em 3D`); acha("h1").textContent = c.dataset.nome; acha(".cli-marca p").textContent = cartoes.length > 1 ? `Opção ${c.dataset.n} de ${cartoes.length}` : "O seu espaço em 3D"; meu.dataset.n = c.dataset.n;
    acha(".op-voltar").addEventListener("click", voltar); acha(".op-gostei").addEventListener("click", () => marcarGostei(c));
    const troca = acha(".op-troca"); if (cartoes.length > 1) troca.append(...cartoes.map((x) => el("button", { type: "button", dados: { n: x.dataset.n }, "aria-pressed": String(x === c), "aria-label": `Opção ${x.dataset.n}: ${x.dataset.nome}`, title: x.dataset.nome, text: x.dataset.n, on: { click: () => { if (x !== onde) ir(x, true); } } }))); else troca.remove();
    document.body.append(meu); document.documentElement.classList.add("op-em-3d"); document.title = `${c.dataset.nome} em 3D | Lazer & Sport`; mostrarGostei(); acha(".op-voltar").focus({ preventScroll: true });
    try { const [d, m] = await Promise.all([dadosDa(c), import(raiz.dataset.motor)]); if (sinal.aborted) return; await m.iniciar(meu, d, sinal); } catch (e) {
      console.error(e); if (sinal.aborted) return; espera.classList.remove("aq-abrindo--foi"); if (!espera.isConnected) meu.append(espera);
      espera.replaceChildren(icone(e.fechado ? "bi-link-45deg" : "bi-wifi-off"), el("strong", { text: e.fechado ? "Este link não vale mais" : "O 3D não abriu" }), el("p", { text: e.fechado ? "Peça o link novo para quem atende você." : "Confira a internet e tente de novo. As fotos e a planta continuam na página das opções." }), e.fechado ? "" : el("button", { type: "button", class: "op-botao op-botao--cheio", text: "Tentar de novo", on: { click: () => montar(c) } }));
    }
  }
  const marca = (c) => `#ver-${c.dataset.n}`, doEndereco = () => cartoes.find((c) => marca(c) === location.hash || `#ver-opcao-${c.dataset.opcao}` === location.hash) || null; // o segundo é o do orçamento: o número da ordem muda, o código não
  /** Abre a opção; trocando de uma para outra, o "voltar" do celular continua levando às opções. */
  function ir(c, trocando = false) { history[trocando ? "replaceState" : "pushState"]({ opcoes: 1 }, "", marca(c)); montar(c); }
  function voltar() { if (history.state && history.state.opcoes) history.back(); else { history.replaceState(null, "", location.pathname); fechar(); } }
  function fechar() { const c = onde; desmontar(); document.documentElement.classList.remove("op-em-3d"); document.title = titulo; if (c) { c.scrollIntoView({ block: "nearest" }); c.querySelector(".op-acoes .op-abrir").focus({ preventScroll: true }); } }
  window.addEventListener("popstate", () => { const c = doEndereco(); if (!c) { if (onde) fechar(); } else if (c !== onde) montar(c); });
  if (doEndereco()) montar(doEndereco());
  window.opcoes3d = { ir: (n) => ir(cartoes[n - 1]), voltar }; raiz.dataset.pronto = "1";
}
