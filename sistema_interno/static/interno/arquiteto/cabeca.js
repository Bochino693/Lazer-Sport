/* ======================================================================
   A CABEÇA fora da tela: manda pensar, mesclar, sugerir e arrumar para a
   linha à parte (trabalho.js) e traz o andamento. Sem Worker, faz aqui.

     E.pensando(tarefa, pedido, { aoAndar })   promessa com a resposta
     E.parar(tarefa)                           desiste do que está em curso
     E.licoes()                                o que a equipe já ensinou
     E.ensinar(licoes)                         escolheu, gostou, misturou, recusou
   ====================================================================== */
import { TAREFAS } from "./tarefas.js";

/** O servidor recebe até 4 lições por vez. */
const POR_VEZ = 4;
export function criarCabeca(E) {
  const vivos = new Map();
  E.parar = (tarefa) => { const v = vivos.get(tarefa); if (!v) return; vivos.delete(tarefa); if (v.w) v.w.terminate(); v.nao(Object.assign(new Error("parado"), { parado: true })); };
  E.pensando = (tarefa, pedido, { aoAndar = () => {} } = {}) => new Promise((ok, nao) => {
    E.parar(tarefa); const catalogo = { areas: E.catalogo.areas, itens: E.catalogo.itens, ...(E.catalogo.repertorio ? { repertorio: E.catalogo.repertorio } : {}) }; pedido = JSON.parse(JSON.stringify(pedido));
    const eu = { w: null, nao }, vivo = () => vivos.get(tarefa) === eu, fim = () => { if (eu.w) eu.w.terminate(); eu.w = null; if (vivo()) vivos.delete(tarefa); }; vivos.set(tarefa, eu);
    const aqui = () => setTimeout(() => { if (!vivo()) return; try { const r = TAREFAS[tarefa](pedido, catalogo, aoAndar); fim(); ok(r); } catch (e) { fim(); nao(e); } }, 30);
    try { eu.w = new Worker(new URL("./trabalho.js", import.meta.url), { type: "module" }); } catch { aqui(); return; }
    // uma mensagem atrasada de quem já foi mandado parar não conta mais
    eu.w.onmessage = (e) => { if (!vivo()) return; if (e.data.andou) { aoAndar(e.data.andou); return; } fim(); if (e.data.erro) nao(new Error(e.data.erro)); else ok(e.data.r); };
    eu.w.onerror = (e) => { if (e.preventDefault) e.preventDefault(); if (!vivo() || !eu.w) return; eu.w.terminate(); eu.w = null; aqui(); }; eu.w.postMessage({ n: 1, tarefa, pedido, catalogo });
  });

  /* o que veio do servidor e o que foi decidido nesta tela (`foi`: o servidor já guardou) */
  let doServidor = null; const minhas = [];
  /** O formato que a equipe ensinou depois que a tela abriu entra no repertório desta tela. */
  const novosFormatos = (l) => { if (!Array.isArray(l) || !Array.isArray(E.catalogo.repertorio)) return; const tem = new Set(E.catalogo.repertorio.map((f) => f.chave)); for (const f of l) if (f && f.chave && !tem.has(f.chave)) E.catalogo.repertorio.push(f); };
  E.licoes = async () => {
    doServidor = doServidor || E.pedir("licoes").then((r) => { for (let i = minhas.length - 1; i >= 0; i--) if (minhas[i].foi) minhas.splice(i, 1); novosFormatos(r.formatos); return r; }).catch((e) => { console.warn("as lições não vieram", e); doServidor = null; return {}; });
    const r = await doServidor; return { licoes: [...minhas.map(({ tipo, area, dados }) => ({ tipo, area, dados })), ...(r.licoes || [])], referencias: r.referencias || [] };
  };
  /** Guarda o que a pessoa decidiu, sem segurar a tela: a próxima ideia desta mesma tela já leva em conta. Devolve se o servidor guardou. */
  E.ensinar = async (novas) => {
    const l = novas.filter(Boolean).map((n) => ({ tipo: n.tipo, area: n.area, dados: n, foi: false })); if (!l.length) return true; minhas.unshift(...l); let certo = true; for (const n of minhas) if (n.semRede) l.push(n); // o que ficou para trás sem internet vai junto
    for (let i = 0; i < l.length; i += POR_VEZ) { const lote = l.slice(i, i + POR_VEZ); try { await E.pedir("licao", { licoes: JSON.stringify(lote.map((n) => n.dados)) }); for (const n of lote) { n.foi = true; n.semRede = false; } } catch (e) { certo = false; for (const n of lote) n.semRede = !!e.rede; console.warn("a lição não foi guardada", e.message); } }
    return certo;
  };
}
