/* ======================================================================
   A SALA QUE SE MONTA NA FRENTE DA PESSOA.

   Antes a tela esperava TUDO ficar pronto (e o celular travava alguns
   segundos). Agora a sala aparece primeiro e cada coisa entra na sua vez:
   desenha um pedaço, deixa a tela respirar, prepara as pinturas na placa
   e só então aparece. Dá para girar e aproximar enquanto as outras chegam.
   ====================================================================== */
import { el } from "./ui.js";

/** Devolve uma função para chamar entre um pedaço e outro: a cada `fatia` ms de trabalho ela solta a tela. */
export function criarRespiro(fatia = 12) {
  let t = performance.now(); return async () => { if (performance.now() - t < fatia) return; await new Promise((ok) => { const r = setTimeout(ok, 50); requestAnimationFrame(() => { clearTimeout(r); setTimeout(ok); }); }); t = performance.now(); };
}
/** As maiores primeiro (a sala toma forma logo), depois as outras na ordem do projeto. */
export const ordemDeEntrar = (objetos) => { const v = (o) => (o.tipo === "area" ? 1e4 + o.w * o.d : 0); return objetos.map((o, i) => [o, i]).sort((a, b) => v(b[0]) - v(a[0]) || a[1] - b[1]).map(([o]) => o); };
/** Espera a promessa, mas não mais que `ms`. */
const ate = (p, ms) => { let r; return Promise.race([Promise.resolve(p).catch(() => {}), new Promise((ok) => { r = setTimeout(ok, ms); })]).finally(() => clearTimeout(r)); };

/** Quantas máquinas buscam os arquivos ao mesmo tempo, e quanto se espera por eles antes de a máquina entrar com o que já tem. */
const JUNTAS = 3, ESPERA = 2600;

/**
 * `criarEntrada({ raiz, palco, cena })` -> entrar({ objetos, doc, catalogo, por(o, grupo), vale(o) }).
 * `vale(o)`: falso quando a coisa saiu do projeto ou já foi desenhada. Chamar de novo larga a entrada anterior.
 * A promessa acaba em true quando todas entraram.
 */
export function criarEntrada({ raiz, palco, cena }) {
  let vez = 0; const fio = el("i"), conta = el("span"), selo = el("div", { class: "aq-entrando", role: "status", hidden: true }, conta, el("span", { class: "aq-entrando-fio" }, fio)); raiz.append(selo);
  async function entrar({ objetos, doc, catalogo, por, vale = () => true }) {
    const minha = ++vez, segue = () => minha === vez, l = ordemDeEntrar(objetos), respira = criarRespiro(palco.folego.leve ? 9 : 14); let n = 0, sombraEm = 0; palco.montando(true); const relogio = setTimeout(() => { if (segue()) selo.hidden = false; }, 350);
    const contar = () => { conta.textContent = n < l.length ? `Montando ${n + 1} de ${l.length}` : "Pronto"; fio.style.width = `${(n / l.length) * 100}%`; }, andam = new Set(); contar();
    // desenhada: espera a foto ou o arquivo da máquina, prepara as pinturas e só então aparece
    const terminar = async (o, g) => {
      if (g.userData.espera) await ate(g.userData.espera, ESPERA); if (segue()) await palco.aquecer(g); if (!segue() || !vale(o)) { cena.soltar(g); return; }
      por(o, g); const agora = performance.now(); palco.pedir(agora - sombraEm > 300); if (agora - sombraEm > 300) sombraEm = agora; await respira();
    };
    try {
      for (const o of l) {
        await respira(); if (!segue()) return false; if (!vale(o)) { n++; contar(); continue; }
        try { const g = await cena.desenharAosPoucos(o, doc, catalogo, respira); if (!segue()) { cena.soltar(g); return false; } const p = terminar(o, g).catch((erro) => console.error("uma peça não entrou", o.id, erro)).finally(() => { andam.delete(p); if (segue()) { n++; contar(); } }); andam.add(p); if (andam.size >= JUNTAS) await Promise.race(andam); } catch (erro) { n++; console.error("uma peça não entrou", o.id, erro); }
      }
      await Promise.all(andam); if (!segue()) return false; palco.pedir(true); return true;
    } finally { clearTimeout(relogio); if (segue()) { selo.hidden = true; palco.montando(false); } }
  }
  return { entrar, parar() { vez++; selo.hidden = true; palco.montando(false); } };
}
