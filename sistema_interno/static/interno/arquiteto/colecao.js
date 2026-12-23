/* ======================================================================
   PEGAR, PÔR, RECOLHER E GUARDAR: o que a tela faz com os elementos
   (elementos.js) e com a coleção da equipe, que serve em todo projeto.

     E.porElemento(t)            o bloco sozinho entra no melhor lugar
     E.recolher(o, b)            o bloco sai do brinquedo e fica ao lado
     E.juntarBrinquedos(ids)     os encostados viram um só
     E.guardarNaColecao(objs)    pede o nome e guarda para outros projetos
     E.porDaColecao(id)          o que foi guardado entra no projeto
     E.fotoDe(chave, objetos)    a imagem 3D de qualquer coisa, para o cartão
   ====================================================================== */
import * as M from "./motor.js";
import * as L from "./elementos.js";
import { lugarFora } from "./espaco.js";
import { blocoNoEspaco } from "./oficina-pecas.js";
import { criarEstudio } from "./estudio.js";
import { el, botao, campoTexto, avisar, confirmar, janela } from "./ui.js";

export function criarColecao(E) {
  const { palco, cena, raiz } = E; E.colecao = new Map((E.dados.colecao || []).map((g) => [String(g.id), g]));
  /* ------------------------------------------------ as fotos dos cartões, uma por vez */
  const fotos = new Map(), fila = []; let estudio = null, rodando = false;
  async function rodar() {
    if (rodando) return; rodando = true;
    while (fila.length) {
      const { chave, objetos, tema, ok } = fila.shift(); await new Promise((r) => setTimeout(r, 12)); if (palco.modo === "pe") { ok(null); continue; } const grupos = [];
      try {
        const lista = objetos(), doc = { espaco: E.doc.espaco, tema, objetos: lista }; for (const o of lista) { const g = cena.desenharObjeto(o, doc, E.catalogo); cena.posicionar(g, o); grupos.push(g); } const espera = grupos.map((g) => g.userData.espera).filter(Boolean); if (espera.length) await Promise.race([Promise.all(espera), new Promise((r) => setTimeout(r, 5000))]);
        estudio = estudio || criarEstudio(palco); if (estudio.caixaDe(grupos).isEmpty()) { fotos.set(chave, null); ok(null); continue; } /* o vão livre não tem o que fotografar: fica o símbolo */ const f = estudio.fotografar(grupos, { w: 300, h: 214, giro: 32, inclinacao: 21, folga: 1.12, vivo: 1.08 }), u = f.tela.toDataURL("image/webp", 0.86); fotos.set(chave, u); if (fotos.size > 260) fotos.delete(fotos.keys().next().value); ok(u);
      } catch (e) { console.warn("a foto do elemento não saiu", chave, e); ok(null); } finally { for (const g of grupos) { palco.mundo.remove(g); cena.soltar(g); } palco.pedir(true); }
    } rodando = false;
  }
  E.fotoDe = (chave, objetos, tema = E.doc.tema) => { const k = `${chave}|${tema}`; if (fotos.has(k)) return Promise.resolve(fotos.get(k)); return new Promise((ok) => { fila.push({ chave: k, objetos, tema, ok }); rodar(); }); };
  E.semFilaDeFotos = () => { for (const f of fila.splice(0)) f.ok(null); };

  /* ------------------------------------------------ pôr */
  E.elemento = (t) => L.novoElemento(t, { pe: E.sala().pe });
  E.porElemento = (t) => E.por(E.elemento(t));
  /** O bloco sai do brinquedo e vira coisa própria, no lugar livre mais perto de onde estava. */
  E.recolher = (o, b, { copia = false, teimar = false } = {}) => {
    if (o.travado) { avisar("aviso", "O brinquedo está travado", "Destrave para tirar um elemento dele."); return null; }
    if (!copia && b.t === "entrada" && o.blocos.filter((q) => q.t === "entrada").length < 2) { avisar("aviso", "A escada fica no parque", "É por ela que se entra. Para mudar de lugar, arraste a escada para outra beira."); return null; }
    // só sai se tiver onde ficar: o bloco nunca some no caminho
    const p = lugarFora(E.doc, E.catalogo, o, b, { copia }); if (!p && !teimar) { avisar("aviso", copia ? `${L.nomeDoBloco(b)}: não há lugar para a cópia` : `${L.nomeDoBloco(b)} ficou no brinquedo`, "Não há lugar livre para isso fora dele. Libere espaço na sala ou aumente a sala.", { rotulo: "Pôr fora mesmo assim", aoClicar: () => { if (E.objeto(o.id) === o && o.blocos.includes(b)) E.recolher(o, b, { copia, teimar: true }); } }); return null; }
    // no mundo, a ponte que ficou no ar se refaz ou sai junto
    const e = copia ? L.comoElemento(o, b) : L.soltarBloco(o, b), nome = L.nomeDoBloco(b), vazio = !copia && !o.blocos.length, ponte = !copia && !vazio && o.area === "mundo" ? L.religar(o) : []; if (vazio) E.doc.objetos = E.doc.objetos.filter((q) => q.id !== o.id);
    const novo = { ...e, ...(p || { livre: true }) }; E.doc.objetos.push(novo); E.mudou({ ids: [o.id, novo.id], liberar: !p }); if (!E.objeto(novo.id)) { E.desfazer(); return null; } E.escolher(novo.id); avisar("sucesso", copia ? `${nome}: uma cópia solta` : `${nome} saiu do brinquedo`, `${M.metros(novo.w)} × ${M.metros(novo.d)} m. ${ponte.length ? ponte.join(" ") : "Arraste para o lugar que quiser."}`); return novo;
  };
  E.juntarBrinquedos = (ids) => {
    const l = ids.map(E.objeto).filter(Boolean); if (l.some((o) => o.travado)) { avisar("aviso", "Tem brinquedo travado", "Destrave para juntar."); return null; } const r = L.juntar(l); if (r.motivo) { avisar("aviso", "Não deu para juntar", r.motivo); return null; }
    const i = E.doc.objetos.findIndex((o) => o.id === r.objeto.id); E.doc.objetos[i] = r.objeto; E.doc.objetos = E.doc.objetos.filter((o) => !r.tirar.includes(o.id)); E.mudou({ ids: [r.objeto.id, ...r.tirar] }); E.escolher(r.objeto.id); avisar("sucesso", "Viraram um brinquedo só", `${M.metros(r.objeto.w)} × ${M.metros(r.objeto.d)} m, com ${r.objeto.blocos.length} blocos.`); return r.objeto;
  };

  /* ------------------------------------------------ a coleção */
  /** Traz do servidor o conteúdo do que foi guardado (a lista abre só com nome e medida). */
  E.daColecao = async (ids) => { const faltam = ids.map(String).filter((i) => E.colecao.has(i) && !E.colecao.get(i).objetos); if (faltam.length) { const r = await E.pedir("colecao", { ids: JSON.stringify(faltam) }); for (const [k, v] of Object.entries(r.criados || {})) if (!E.receitas.has(k)) E.receitas.set(k, v); for (const g of r.itens) E.colecao.set(String(g.id), g); } return ids.map((i) => E.colecao.get(String(i))).filter((g) => g && g.objetos); };
  E.guardarNaColecao = (objetos) => new Promise((ok) => {
    const so = objetos.length === 1 ? objetos[0] : null, j = janela(raiz, { titulo: "Guardar na coleção", sub: "Fica disponível em todos os projetos, do jeito que está agora.", aoFechar: () => ok(null) }), nome = campoTexto({ rotulo: "Nome", valor: so ? E.nome(so) : objetos[0].nomeGrupo || "", limite: 80, dica: "Ex.: Circuito com lojinhas" }), figura = el("div", { class: "aq-guardar-foto" });
    const g = L.empacotar(objetos), vai = async () => {
      const n = nome.campo.value.trim(); if (!n) { nome.campo.focus(); return; } b.disabled = true;
      try { const r = await E.pedir("guardar_elemento", { nome: n, conteudo: E.comoArquivo(g) }); E.colecao.set(String(r.item.id), r.item); avisar("sucesso", r.msg, "Está em Pôr, na aba Coleção."); ok(r.item); j.fechar(); E.avisa("colecao"); } catch (e) { avisar("erro", "Não deu para guardar", e.message); b.disabled = false; }
    }, b = botao({ icone: "bi-bookmark-check", texto: "Guardar", classe: "aq-botao--ok", aoClicar: vai });
    nome.campo.addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); vai(); } }); j.corpo.append(figura, nome, el("p", { class: "aq-mini", text: `${objetos.length > 1 ? `${objetos.length} coisas, ` : ""}${M.metros(g.w)} × ${M.metros(g.d)} m · alt. ${M.metros(g.h)} m` })); j.pe.append(b); nome.campo.focus(); nome.campo.select();
    E.fotoDe("guardar" + Date.now(), () => g.objetos.map((o) => JSON.parse(JSON.stringify(o)))).then((u) => { if (u) figura.append(el("img", { src: u, alt: "" })); });
  });
  /** O que foi guardado, posto na sala: no melhor lugar para o conjunto inteiro. */
  E.porDaColecao = async (id) => {
    const [g] = await E.daColecao([id]); if (!g) return null; const n = blocoNoEspaco(L, g, E.catalogo); let r = M.encaixar(E.doc, n, E.catalogo, 1 + E.doc.objetos.length).objeto, apertado = false; if (!r) { const p = L.lugarPelaMedida(E.doc, n); apertado = true; const s = E.sala(); r = { ...n, ...(p || { x: (s.x0 + s.x1) / 2, z: (s.z0 + s.z1) / 2, r: 0 }) }; if (!p) { avisar("aviso", `${g.nome} não cabe agora`, "Não há lugar livre para o conjunto inteiro.", { rotulo: "Ver o que cabe", aoClicar: () => E.oQueCabe() }); return null; } avisar("aviso", "Coube justo", "Entrou pela medida, sem toda a faixa livre em volta."); }
    void apertado; const novos = L.desempacotar(g, r); return E.porJunto(novos);
  };
  E.tirarDaColecao = async (id) => { const g = E.colecao.get(String(id)); if (!g || !(await confirmar({ titulo: "Tirar da coleção?", texto: `${g.nome} sai da lista de todos. Os projetos que já usam continuam iguais.`, confirmar: "Tirar", cancelar: "Deixar" }))) return false; try { await E.pedir("elemento", { elemento: id, tirar: "1" }); E.colecao.delete(String(id)); E.avisa("colecao"); return true; } catch (e) { avisar("erro", "Não deu para tirar", e.message); return false; } };
  E.renomearDaColecao = (id) => { const g = E.colecao.get(String(id)), j = janela(raiz, { titulo: "Mudar o nome" }), nome = campoTexto({ rotulo: "Nome", valor: g.nome, limite: 80 }), vai = async () => { const n = nome.campo.value.trim(); if (!n) return; try { const r = await E.pedir("elemento", { elemento: id, nome: n }); E.colecao.set(String(id), { ...g, nome: r.item.nome }); j.fechar(); E.avisa("colecao"); } catch (e) { avisar("erro", "Não deu para mudar", e.message); } }; nome.campo.addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); vai(); } }); j.corpo.append(nome); j.pe.append(botao({ icone: "bi-check-lg", texto: "Guardar", classe: "aq-botao--ok", aoClicar: vai })); nome.campo.focus(); nome.campo.select(); };
}
