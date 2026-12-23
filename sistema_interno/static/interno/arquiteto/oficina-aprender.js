/* ======================================================================
   APRENDER DE UM ARQUIVO DA FÁBRICA: a peça que se repete num .3ds, .dae,
   .kmz ou .obj vira peça do Laboratório, pronta para pôr em qualquer objeto.

     abrirAprender(E, aoGuardar)   a janela; `aoGuardar()` depois de cada peça
   ====================================================================== */
import { el, icone, botao, campoTexto, fichas, janela, avisar, secao } from "./ui.js";

export function abrirAprender(E, aoGuardar = () => {}) {
  const j = janela(E.raiz, { titulo: "Aprender de um arquivo", sub: "As peças que se repetem no arquivo da fábrica viram peças daqui, com nome e medida.", classe: "of-galeria" }), lista = el("div", { class: "aq-els" }), recado = el("p", { class: "aq-mini", role: "status" }), campo = el("input", { type: "file", accept: ".3ds,.dae,.kmz,.obj", hidden: true }), abre = el("button", { type: "button", class: "of-chamada", on: { click: () => campo.click() } }, icone("bi-file-earmark-arrow-up"), el("span", {}, el("strong", { text: "Escolher o arquivo" }), el("small", { text: ".3ds, .dae, .kmz ou .obj" })), icone("bi-chevron-right"));
  campo.addEventListener("change", async () => {
    const f = campo.files[0]; campo.value = ""; if (!f) return; abre.disabled = true; lista.replaceChildren(); recado.textContent = `Lendo ${f.name}…`;
    try { const r = await E.pedir("aprender", { arquivo3d: f }); recado.textContent = r.msg; for (const p of r.pecas) lista.append(cartao(p)); } catch (e) { recado.textContent = ""; avisar("erro", "Não deu para ler o arquivo", e.message); } finally { abre.disabled = false; }
  });
  function cartao(p) {
    const bytes = Uint8Array.from(atob(p.glb), (c) => c.charCodeAt(0)), blob = new Blob([bytes], { type: "model/gltf-binary" }), foto = el("span", { class: "aq-el-foto" }, icone("bi-box")), url = URL.createObjectURL(blob), id = `aprendida-${p.nome}-${bytes.length}`;
    E.dados.biblioteca.aprendidas = (E.dados.biblioteca.aprendidas || []).concat({ id, url, medidas: p.medidas }); E.fotoDe(id, () => [{ id, tipo: "arquivo", de: "aprendida", ref: id, x: 0, y: 0, z: 0, r: 0, w: p.medidas[1], d: p.medidas[2], h: p.medidas[0] }]).then((u) => { if (u) { foto.replaceChildren(el("img", { src: u, alt: "" })); foto.classList.add("aq-el-foto--pronta"); } });
    return el("div", { class: "aq-el" }, el("button", { type: "button", title: "Guardar no Laboratório", on: { click: () => guardar(p, blob) } }, foto, el("strong", { text: p.nome }), el("small", {}, el("span", { text: p.medidas_texto }), el("span", { text: `${p.vezes} no arquivo` }))));
  }
  function guardar(p, blob) {
    let categoria = p.categoria || "estrutura"; const g = janela(E.raiz, { titulo: "Guardar no Laboratório", sub: p.medidas_texto }), nome = campoTexto({ rotulo: "Nome", valor: p.nome, limite: 100 }), b = botao({ icone: "bi-bookmark-check", texto: "Guardar", classe: "aq-botao--ok", aoClicar: vai });
    g.corpo.append(nome, secao("Tipo de peça", fichas({ rotulo: "Tipo de peça", valor: categoria, opcoes: (E.dados.categorias || []).map(([v, n]) => ({ v, nome: n })), aoMudar: (v) => { categoria = v; } }))); g.pe.append(b); nome.campo.focus(); nome.campo.select();
    async function vai() { const n = nome.campo.value.trim() || p.nome; b.disabled = true; try { const r = await E.pedir("modulo_salvar", { nome: n, categoria, descricao: "Aprendida de um arquivo da fábrica.", arquivo: new File([blob], "peca.glb", { type: "model/gltf-binary" }) }, { url: E.dados.urls.objetos }); if (r.id && r.url) E.dados.biblioteca.modulos.push({ id: r.id, nome: n, categoria, url: r.url, medidas: r.medidas || p.medidas }); avisar("sucesso", `${n}: no Laboratório`, "Já está em Pôr, Do acervo."); g.fechar(); aoGuardar(); } catch (e) { avisar("erro", "Não deu para guardar", e.message); b.disabled = false; } }
  }
  j.corpo.append(abre, campo, recado, lista); return j;
}
