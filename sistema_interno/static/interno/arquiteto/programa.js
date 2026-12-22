/* ======================================================================
   O PROGRAMA DO WINDOWS (ferramentas/arquiteto): quando a tela está aberta
   dentro dele, ou com ele aberto ao lado, ela manda o projeto para o Blender
   deste computador e recebe as fotos prontas. O Blender vem junto: na
   primeira vez o programa traz o oficial sozinho e a tela mostra quanto falta.

   Ele atende só em 127.0.0.1 e só esta tela. A porta vem no endereço
   (?programa=47831) quando é ele que abre a janela, e fica guardada; num
   navegador comum só se procura quando a pessoa pede, porque o navegador
   pergunta antes de deixar um site falar com o computador.
   ====================================================================== */
const CHAVE = "aq-programa", PORTAS = [47831, 47832, 47833, 47834];
let porta = 0;
/** A versão que o painel entrega (a mesma `versao` de ferramentas/arquiteto/main.go). */
export const VERSAO_DO_PROGRAMA = "1.1";
const conta = (v) => String(v || "0").split(".").reduce((t, n) => t * 1000 + (+n || 0), 0);
export const programaVelho = (quem) => !!quem && conta(quem.versao) < conta(VERSAO_DO_PROGRAMA);
/** O Blender está a caminho (e não deu errado)? */
export const blenderChegando = (quem) => !!(quem && !quem.blender && quem.trazendo && quem.trazendo.estado !== "erro");
const lembrada = () => { try { const q = +new URLSearchParams(location.search).get("programa"); if (PORTAS.includes(q)) localStorage.setItem(CHAVE, q); return +localStorage.getItem(CHAVE) || 0; } catch { return 0; } };
/** Já se sabe do programa neste navegador? (lê o ?programa= de quando é ele que abre a janela) */
export const noPrograma = () => !!lembrada();
const esquecer = () => { porta = 0; try { localStorage.removeItem(CHAVE); } catch { /* sem armazenamento */ } };
async function chamar(p, caminho, op = {}, espera = 0) {
  const c = new AbortController(), t = espera ? setTimeout(() => c.abort(), espera) : 0;
  try { const r = await fetch(`http://127.0.0.1:${p}${caminho}`, { cache: "no-store", ...op, signal: c.signal }); if (!r.ok) { let e = ""; try { e = (await r.json()).erro; } catch { /* sem texto */ } throw Object.assign(new Error(e || "O programa não respondeu direito."), { resposta: true }); } return r; } finally { clearTimeout(t); }
}
/** Está aberto? { versao, blender, versao_blender, trazendo } ou null. `procurar`: tenta mesmo sem saber dele (a pessoa pediu). */
export async function programaAberto(procurar = false) {
  const l = lembrada(), portas = l ? [l, ...(procurar ? PORTAS.filter((p) => p !== l) : [])] : procurar ? PORTAS : [];
  for (const p of portas) try { const r = await (await chamar(p, "/quem", {}, procurar ? 20000 : 2500)).json(); if (r.programa !== "arquiteto-3d") continue; porta = p; try { localStorage.setItem(CHAVE, p); } catch { /* sem armazenamento */ } return r; } catch { /* a próxima */ }
  if (procurar) esquecer(); return null;
}
export const andamentoDoBlender = async () => (await chamar(porta, "/andamento", {}, 8000)).json();
/** Começa (ou tenta de novo) a vinda do Blender. */
export const trazerBlender = () => chamar(porta, "/trazer", { method: "POST" }, 30000);
export const pararBlender = () => chamar(porta, "/parar", { method: "POST" });
export const abrirNoBlender = () => chamar(porta, "/abrir", { method: "POST" });
export const abrirPastaDoBlender = () => chamar(porta, "/pasta", { method: "POST" });
export const arquivoDoBlender = async (nome) => (await chamar(porta, "/pronto/" + encodeURIComponent(nome))).blob();
/** Manda o pacote e acompanha até o fim: `aoAndar(a)` a cada segundo, `aoSair(nome, blob)` a cada foto. */
export async function fotografarNoBlender(bytes, { filme = false, largura = 1920, amostras = 160, aoAndar, aoSair, parou = () => false }) {
  await chamar(porta, `/montar?fotos=1&filme=${filme ? 1 : 0}&largura=${largura}&amostras=${amostras}`, { method: "POST", headers: { "Content-Type": "application/zip" }, body: bytes }); return acompanhar({ aoAndar, aoSair, parou });
}
export async function acompanhar({ aoAndar, aoSair, parou = () => false }) {
  const ja = new Set(); let falhas = 0;
  for (;;) {
    await new Promise((r) => setTimeout(r, 1000)); if (parou()) return null; let a; try { a = await andamentoDoBlender(); falhas = 0; } catch (e) { if (++falhas > 6) throw new Error("O programa foi fechado no meio. As fotos que saíram estão na pasta dele."); continue; }
    aoAndar(a); for (const f of a.fotos) if (!ja.has(f)) { ja.add(f); await aoSair(f, await arquivoDoBlender(f)); }
    if (a.estado === "erro") throw new Error(a.texto); if (a.estado !== "fazendo") return a;
  }
}
