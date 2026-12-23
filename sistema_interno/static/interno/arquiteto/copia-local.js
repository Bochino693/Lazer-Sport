/* ======================================================================
   A CÓPIA NO APARELHO: a planta que ainda não chegou ao servidor (sem
   internet, a aba que caiu) fica guardada aqui, só até ele confirmar
   (LEIA-ME-V10, seção 205). IndexedDB, e não localStorage: a planta de um
   salão grande não caberia, e gravar ali para a tela inteira.

   Cada projeto (e cada opção) tem dois lugares: a cópia de agora e a que
   ficou de outra vez, que espera a pessoa dizer se recupera. Assim, mexer
   antes de responder não apaga o que ficou para trás.

   Navegador que não deixa guardar: tudo devolve null e o editor segue; quem
   avisa ao sair é a janela dele.
   ====================================================================== */
const BANCO = "arquiteto3d", GUARDA = "copias", VALE = 45 * 864e5;
let aberto = null;
const banco = () => (aberto = aberto || new Promise((sim, nao) => {
  const p = indexedDB.open(BANCO, 1); p.onupgradeneeded = () => p.result.createObjectStore(GUARDA);
  p.onsuccess = () => { p.result.onversionchange = () => { p.result.close(); aberto = null; }; sim(p.result); }; p.onerror = () => nao(p.error);
}));
async function fazer(modo, f) {
  try { const b = await banco(); return await new Promise((sim, nao) => { const t = b.transaction(GUARDA, modo), caixa = { fica: null }; f(t.objectStore(GUARDA), caixa); t.oncomplete = () => sim(caixa.fica); t.onerror = t.onabort = () => nao(t.error); }); } catch (e) { aberto = null; console.warn("sem a cópia no aparelho", e); return null; }
}

/** `chave`: "p12" ou "p12-o3". O que se guarda: { texto, edicao, em }. */
export function criarCopia(chave) {
  const antiga = chave + ":antes";
  return {
    /** Devolve true só quando ficou mesmo guardada. */
    gravar: async (v) => !!(await fazer("readwrite", (g, c) => { g.put(v, chave).onsuccess = () => { c.fica = true; }; })),
    apagar: () => fazer("readwrite", (g) => { g.delete(chave); }),
    /** A que ficou de outra vez, ou null. A de agora passa para o lugar da que espera; a velha demais sai. */
    achar: () => fazer("readwrite", (g, c) => {
      g.openCursor().onsuccess = (e) => { const k = e.target.result; if (!k) return; if (!k.value || !k.value.em || Date.now() - k.value.em > VALE) k.delete(); k.continue(); };
      g.get(antiga).onsuccess = (a) => { g.get(chave).onsuccess = (b) => { const nova = b.target.result, v = nova || a.target.result; if (!v || !v.texto || Date.now() - v.em > VALE) return; if (nova) { g.put(nova, antiga); g.delete(chave); } c.fica = v; }; };
    }),
    /** A pessoa respondeu: a que esperava sai. */
    largar: () => fazer("readwrite", (g) => { g.delete(antiga); }),
  };
}
