/* A lista do Arquiteto 3D: o projeto novo (com a sala desenhada enquanto se digita) e as ações de cada um. */
import { criarPedido, avisar, confirmar } from "./ui.js";
import { camposDoCliente } from "./campo-cliente.js";
import { noPrograma, programaAberto, programaVelho, blenderChegando } from "./programa.js";

const numero = (v) => parseFloat(String(v).replace(",", ".")) || 0;
/** Dentro do programa, o convite vira o aviso do Blender que está chegando (ou da versão nova) e some quando está tudo pronto. */
async function dentroDoPrograma(oferta) {
  oferta.hidden = true; const titulo = oferta.querySelector("strong"), texto = oferta.querySelector("p"), link = oferta.querySelector("a");
  for (;;) { const r = await programaAberto(); if (!oferta.isConnected || !r) return; if (programaVelho(r)) { titulo.textContent = "Tem uma versão nova do programa"; texto.textContent = "Baixe, feche esta janela e abra a nova: ela já traz o Blender junto."; oferta.hidden = false; return; } if (!blenderChegando(r)) { oferta.hidden = true; return; } titulo.textContent = "Preparando o Blender"; texto.textContent = r.trazendo.texto; link.hidden = true; oferta.hidden = false; await new Promise((q) => setTimeout(q, 1500)); }
}
export function iniciar(raiz) {
  if (raiz.dataset.pronto) return; raiz.dataset.pronto = "1"; const oferta = raiz.querySelector("#aqlPrograma"); if (noPrograma() && oferta) dentroDoPrograma(oferta);
  // quem volta do editor pelo botão do navegador vê a foto e a data de agora, e não a página guardada
  window.addEventListener("pageshow", (e) => { if (e.persisted && raiz.isConnected) location.reload(); });
  // capa que não abre dá lugar ao desenho de quem ainda não tem capa
  const semCapa = (img) => { const s = document.createElement("span"); s.className = "aql-sem-capa"; s.innerHTML = '<i class="bi bi-bounding-box-circles" aria-hidden="true"></i>'; img.replaceWith(s); }; for (const img of raiz.querySelectorAll(".aql-capa img")) { if (img.complete && img.currentSrc && !img.naturalWidth) semCapa(img); else img.addEventListener("error", () => semCapa(img), { once: true }); }
  const pedir = criarPedido(raiz.dataset.url, raiz.querySelector("[name=csrfmiddlewaretoken]").value), form = raiz.querySelector("#aqlNovo"), svg = raiz.querySelector("#aqlPrevia"), pedido = new URLSearchParams(location.search).get("pedido");
  function desenhar() {
    // a sala em perspectiva simples: o piso, as duas paredes do fundo e as cotas
    const w = Math.min(100, Math.max(2, numero(form.largura.value))), c = Math.min(100, Math.max(2, numero(form.comprimento.value))), h = Math.min(30, Math.max(2, numero(form.pe_direito.value))), cs = Math.cos(Math.PI / 6), P = (x, y, z) => [(x - z) * cs, (x + z) * 0.5 - y];
    const pts = [[0, 0, 0], [w, 0, 0], [w, 0, c], [0, 0, c], [0, h, 0], [w, h, 0], [0, h, c]].map((p) => P(...p)), xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]), k = Math.min(470 / (Math.max(...xs) - Math.min(...xs)), 300 / (Math.max(...ys) - Math.min(...ys))), ox = 300 - ((Math.max(...xs) + Math.min(...xs)) / 2) * k, oy = 205 - ((Math.max(...ys) + Math.min(...ys)) / 2) * k, Q = (x, y, z) => { const p = P(x, y, z); return [ox + p[0] * k, oy + p[1] * k]; }, d = (...l) => l.map((p) => Q(...p).map((v) => v.toFixed(1)).join(",")).join(" ");
    let s = `<polygon class="p1" points="${d([0, 0, 0], [w, 0, 0], [w, h, 0], [0, h, 0])}"/><polygon class="p2" points="${d([0, 0, 0], [0, 0, c], [0, h, c], [0, h, 0])}"/><polygon class="piso" points="${d([0, 0, 0], [w, 0, 0], [w, 0, c], [0, 0, c])}"/>`;
    const passo = Math.max(w, c) > 40 ? 5 : Math.max(w, c) > 18 ? 2 : 1; for (let i = passo; i < w; i += passo) s += `<polyline class="g" points="${d([i, 0, 0], [i, 0, c])}"/>`; for (let i = passo; i < c; i += passo) s += `<polyline class="g" points="${d([0, 0, i], [w, 0, i])}"/>`;
    const lv = Math.min(3, Math.max(1, w * 0.3)); s += `<polyline class="porta" points="${d([w / 2 - lv / 2, 0, c], [w / 2 + lv / 2, 0, c])}"/>`; const t = (p, txt, dx, dy) => { const [x, y] = Q(...p); s += `<text x="${(x + dx).toFixed(1)}" y="${(y + dy).toFixed(1)}">${txt}</text>`; }, br = (v) => v.toLocaleString("pt-BR", { minimumFractionDigits: 2 });
    t([w / 2, 0, c], br(w) + " m", -34, 30); t([w, 0, c / 2], br(c) + " m", 40, 22); t([0, h / 2, c], br(h) + " m", -42, 0); const [mx, my] = Q(w / 2, 0, c / 2); s += `<text class="area" x="${mx.toFixed(1)}" y="${(my + 8).toFixed(1)}">${(w * c).toLocaleString("pt-BR", { maximumFractionDigits: 1 })} m²</text>`; svg.innerHTML = s;
  }
  form.addEventListener("input", desenhar); desenhar();
  const quem = camposDoCliente({ dados: JSON.parse(document.getElementById("aqlCampoCliente").textContent), csrf: form.closest("#arquitetoLista").querySelector("[name=csrfmiddlewaretoken]").value }); form.querySelector("#aqlQuem").replaceWith(quem.raiz);
  form.addEventListener("submit", async (e) => {
    e.preventDefault(); const b = form.querySelector(".aql-criar"); if (!form.nome.value.trim()) { form.nome.focus(); avisar("aviso", "Falta o nome", "Dê um nome ao projeto para achar depois."); return; } b.disabled = true; b.querySelector("span").textContent = "Abrindo a sala…";
    try { const r = await pedir("criar", { ...Object.fromEntries(new FormData(form)), ...quem.valores(), ...(pedido ? { pedido } : {}) }); location.href = r.url; } catch (x) { avisar("erro", "Não criou o projeto", x.message); b.disabled = false; b.querySelector("span").textContent = "Projetar este espaço"; const campo = x.dados && x.dados.campo, c = campo && !quem.focar(campo) && form[campo]; if (c) c.focus(); }
  });
  raiz.addEventListener("click", async (e) => {
    const b = e.target.closest("[data-fazer]"); if (!b) return; const id = b.closest("[data-id]").dataset.id, fazer = b.dataset.fazer, dados = { id };
    if (fazer === "excluir") { if (!(await confirmar({ titulo: `Excluir “${b.dataset.nome}”?`, texto: "O projeto, as fotos, as revisões aprovadas e o link do cliente saem de vez.", confirmar: "Excluir", cancelar: "Deixar", perigo: true }))) return; dados.confirmacao_exclusao = "CONFIRMAR"; } if (fazer === "situacao") dados.situacao = b.dataset.valor;
    if (fazer === "site") { const mostrar = b.getAttribute("aria-checked") !== "true"; b.disabled = true; try { const r = await pedir("site", { id, mostrar: mostrar ? 1 : 0 }); b.setAttribute("aria-checked", String(r.visivel)); b.querySelector("span").textContent = r.visivel ? "Aparece no site" : "Fora do site"; avisar("sucesso", r.msg); } catch (x) { avisar("erro", "Não deu certo", x.message); } b.disabled = false; return; }
    try { const r = await pedir(fazer, dados); if (r.url) location.href = r.url; else { avisar("sucesso", r.msg); location.reload(); } } catch (x) { avisar("erro", "Não deu certo", x.message); }
  });
}
