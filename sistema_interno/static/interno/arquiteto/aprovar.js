/* O OK: congela a revisão (R01, R02...), monta o PDF do projeto de execução e manda para a Produção. */
import { estruturasDo } from "./estruturas.js";
import { carregarLogo, fotografarAlvo, telasDaAdesivagem } from "./folhas-casa.js";
import { el, icone, botao, campoTexto, secao, janela, avisar, baixar, nomeDeArquivo } from "./ui.js";

/** As folhas e o PDF do documento: { folhas, bytes }. `aoAndar(0..1, texto)`. */
export async function montarExecucao({ projeto, doc, catalogo, imagem, fotos, logo, aoAndar = () => {} }) {
  aoAndar(0.05, "Contando as peças…"); await new Promise((r) => setTimeout(r, 40)); const [{ pranchas }, { pdfDe }] = await Promise.all([import("./pranchas.js"), import("./papel.js")]), estruturas = estruturasDo(doc, catalogo);
  aoAndar(0.25, "Desenhando as pranchas…"); await new Promise((r) => setTimeout(r, 40)); const folhas = pranchas({ projeto, doc, catalogo, imagem, estruturas, fotos, logo });
  const bytes = await pdfDe(folhas, { titulo: `Projeto de execução · ${projeto.nome} · ${projeto.revisao}`, assunto: "Projeto de execução", data: new Date() }, (f) => aoAndar(0.55 + f * 0.4, `Montando o PDF: folha ${Math.max(1, Math.round(f * folhas.length))} de ${folhas.length}`)); return { folhas, bytes };
}
/** As fotos em fundo branco das folhas com chamadas: a sala e cada estrutura, { sala, [código]: { bytes, w, h, em } }. */
export async function fotosDo(E, aoAndar = () => {}) {
  const saida = {}, alvos = [["sala", "sala", { giro: 26, inclinacao: 38 }], ...estruturasDo(E.doc, E.catalogo).filter((e) => e.objeto.tipo === "area").map((e) => [e.codigo, e.objeto.id, { giro: 28, inclinacao: 24 }])];
  for (const [i, [k, alvo, op]] of alvos.entries()) { aoAndar(i / alvos.length); saida[k] = await fotografarAlvo(E, alvo, { vista: "persp", w: 1680, h: 1050, ...op }); await new Promise((r) => setTimeout(r, 10)); } return Object.assign(saida, await telasDaAdesivagem(E.doc, E.catalogo, (id) => ((E.dados.imagens || []).find((i) => i.id === id) || {}).url));
}
export const imagemDo = async (E) => { const b = await E.retrato(E.doc, 1800, 1120, { aqui: true }); return { bytes: new Uint8Array(await b.arrayBuffer()), w: 1800, h: 1120 }; };

export function abrirAprovar(E) {
  const c = E.conferir(), erros = c.problemas.filter((p) => p.nivel === "erro"), avisos = [...c.problemas.filter((p) => p.nivel !== "erro"), ...(c.soltos || [])], est = E.doc.objetos.length ? estruturasDo(E.doc, E.catalogo) : [], j = janela(E.raiz, { titulo: "Dar o OK no projeto", sub: "Congela esta versão, gera o projeto de execução e manda para a Produção." }), nova = `R${String((E.dados.revisao || 0) + 1).padStart(2, "0")}`; let ciente = !erros.length;
  const nota = campoTexto({ rotulo: "O que mudou ou o que a fábrica precisa saber", valor: "", limite: 400, linhas: 3 }), andar = el("div", { class: "aq-andar", hidden: true }, el("i"), el("span")), ok = botao({ icone: "bi-check2-circle", texto: `Aprovar ${nova} e gerar o projeto`, classe: "aq-botao--ok", desligado: !E.doc.objetos.length || !ciente, aoClicar: aprovar }), ver = botao({ icone: "bi-file-earmark-pdf", texto: "Só ver o PDF antes", desligado: !E.doc.objetos.length, aoClicar: () => rodar(false) });
  j.corpo.append(...[
    el("div", { class: "aq-nota-grande", dados: { nivel: erros.length ? "erro" : avisos.length ? "aviso" : "ok" } }, el("strong", { text: String(c.nota) }), el("div", {}, el("b", { text: erros.length ? "Tem erro que impede a montagem" : "Pronto para aprovar" }), el("small", { text: `${erros.length} erros · ${avisos.length} avisos` }))),
    erros.length ? el("ul", { class: "aq-lista aq-problemas" }, erros.slice(0, 6).map((p) => el("li", {}, el("button", { type: "button", dados: { nivel: "erro" }, on: { click: () => { j.fechar(); if (p.ids[0]) E.escolher(p.ids[0], { focar: true }); } } }, icone("bi-exclamation-octagon-fill"), el("span", { text: p.texto }))))) : null,
    (c.soltos || []).length ? el("ul", { class: "aq-lista aq-problemas" }, c.soltos.slice(0, 4).map((p) => el("li", {}, el("button", { type: "button", dados: { nivel: "aviso" }, on: { click: () => { j.fechar(); E.escolher(p.id, { focar: true }); } } }, icone("bi-exclamation-triangle"), el("span", { text: p.texto }))))) : null,
    erros.length ? el("label", { class: "aq-chave" }, el("input", { type: "checkbox", on: { change: (e) => { ciente = e.target.checked; ok.disabled = !ciente; } } }), el("span", { text: "Sei dos erros e quero aprovar mesmo assim" })) : null,
    secao("O que sai no projeto de execução", el("ul", { class: "aq-lista" }, el("li", {}, el("span", { text: "Perspectiva, locação, pontos de elétrica, elevações e adesivagem da sala" })), ...est.map((e) => el("li", {}, el("span", {}, `${e.codigo} · ${e.nome}`, el("small", { text: "plantas, vistas, lista de corte, peças da fábrica, montagem passo a passo e memorial" })))), el("li", {}, el("span", { text: "Conferência final e assinaturas" })))), nota,
    el("p", { class: "aq-nota" }, icone("bi-info-circle"), el("span", { text: "O cálculo é um pré-dimensionamento. Antes de fabricar, um engenheiro com CREA confere, completa e assina (ART)." })), andar].filter(Boolean)); j.pe.append(ver, ok);
  const mostra = (f, t) => { andar.hidden = false; andar.firstChild.style.width = f * 100 + "%"; andar.lastChild.textContent = t; };
  async function rodar(aprovando) {
    ok.disabled = ver.disabled = true; try {
      mostra(0.02, "Tirando a foto do projeto…"); await new Promise((r) => setTimeout(r, 40)); const projeto = { nome: E.dados.nome, cliente: E.dados.cliente, local: E.dados.local, revisao: aprovando ? nova : "Prévia", data: new Date().toLocaleDateString("pt-BR"), aprovado: aprovando }, { folhas, bytes } = await montarExecucao({ projeto, doc: E.doc, catalogo: E.catalogo, imagem: await imagemDo(E), fotos: await fotosDo(E, (f) => mostra(0.03 + f * 0.02, "Fotografando cada brinquedo…")), logo: await carregarLogo(E.raiz.dataset.logo), aoAndar: mostra });
      const arq = new Blob([bytes], { type: "application/pdf" }), nome = `projeto-de-execucao-${nomeDeArquivo(E.dados.nome)}-${projeto.revisao.toLowerCase()}.pdf`;
      if (!aprovando) { baixar(arq, nome); avisar("sucesso", "PDF pronto", `${folhas.length} folhas A3.`); return; }
      mostra(0.97, "Guardando a revisão…"); await E.guardar(); const r = await E.pedir("aprovar", { dados: E.comoArquivo(E.doc), resumo: JSON.stringify(E.resumo()), pdf: new File([arq], nome, { type: "application/pdf" }), folhas: folhas.length, nota: nota.campo.value, ciente: erros.length ? "1" : "" });
      E.edicao(r.edicao); Object.assign(E.dados, { revisao: (E.dados.revisao || 0) + 1, mudou: false, situacao: r.situacao }); E.dados.revisoes = [r.revisao, ...(E.dados.revisoes || [])]; E.avisa("aprovado", r.revisao);
      j.corpo.replaceChildren(el("div", { class: "aq-pronto" }, icone("bi-check-circle-fill"), el("h4", { text: `${r.revisao.codigo} aprovada` }), el("p", { text: `${folhas.length} folhas A3 prontas. A Produção já vê o projeto, com a montagem passo a passo em 3D.` }))); j.pe.replaceChildren(el("a", { class: "aq-botao", href: r.revisao.pdf, target: "_blank", rel: "noopener" }, icone("bi-file-earmark-pdf"), el("span", { text: "Abrir o PDF" })), ...(E.dados.pode_producao ? [el("a", { class: "aq-botao aq-botao--ok", href: r.revisao.producao, "data-no-soft-nav": "true" }, icone("bi-tools"), el("span", { text: "Ver na Produção" }))] : []));
    } catch (e) { console.error(e); avisar("erro", "Não deu certo", e.message); } finally { andar.hidden = true; ok.disabled = !ciente; ver.disabled = false; }
  }
  function aprovar() { rodar(true); }
}
