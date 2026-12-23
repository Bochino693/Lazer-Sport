/* ======================================================================
   AS PINTURAS DO 3D: o papel da parede, o piso, os adesivos, as fotos e
   as artes das máquinas. Aqui fica o que faz elas nunca caírem da parede.

   1. VOLTAM DA QUEDA. Quando o vídeo do aparelho cai, o navegador apaga
      também o que já estava pintado nos canvas. O three.js voltava e subia
      telas vazias: a parede ficava preta e os adesivos sumiam, sem aviso.
      A `prova` conta que apagou, e a cena se pinta de novo.
   2. NÃO SE ACUMULAM. Cada arrasto pinta um piso novo, e o velho ficava na
      placa: um celular ia de 33 a 445 MB em 24 arrastos, e era aí que o 3D
      caía. Agora só fica na placa o que está na cena (`varrer`); o resto
      espera pintado e sobe de novo se voltar a aparecer.
   3. A IMAGEM INSISTE. A internet do celular pisca: a foto que falhou uma
      vez é pedida de novo, em vez de sumir até alguém recarregar a página.
   ====================================================================== */

/** Um canvas de `w` x `h` (nunca menor que 1). */
export function novaTela(w, h) { const c = document.createElement("canvas"); c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(h)); return c; }
/** Troca a imagem de uma textura. A placa guarda o tamanho da primeira: sem o `dispose`, uma de outro tamanho não sobe e o enfeite fica invisível. */
export function trocarImagem(t, imagem) { t.dispose(); t.image = imagem; t.needsUpdate = true; }

/* ---------------------------------------------------------------- 1. a pintura que se apagou */
let provas = [];
/** As pinturas de prova, feitas ao abrir: uma pequena e uma grande, porque o navegador pode guardar cada uma num lugar. */
export function provar() { if (provas.length || typeof document === "undefined") return; provas = [64, 400].map((n) => { const c = novaTela(n, n), g = c.getContext("2d"); g.fillStyle = "#f2700f"; g.fillRect(0, 0, n, n); return c; }); }
/** Depois de uma queda: as pinturas ainda estão lá? Falso = o navegador apagou, e tudo tem de ser pintado de novo (`cena.renascer`). */
export function dePe() { const viva = (c) => { try { const d = c.getContext("2d").getImageData(c.width / 2, c.height / 2, 1, 1).data; return d[0] > 200 && d[3] > 200; } catch { return false; } }; if (provas.every(viva)) return true; provas = []; provar(); return false; }

/* ---------------------------------------------------------------- 2. só o que está na cena fica na placa */
const CAMPOS = ["map", "emissiveMap", "alphaMap"], vivas = new Set(); let desde = 0; const agora = () => (typeof performance === "undefined" ? Date.now() : performance.now());
/** Toda pintura nova passa por aqui, para a faxina saber dela. */
export const registrar = (t) => { vivas.add(t); return t; };
/** Alguma coisa saiu da cena (ou uma lista expulsou uma pintura): há o que varrer. */
export const sobrou = () => { if (!desde) desde = agora(); };
/** Há quanto tempo (ms) há sobra; 0 = nada. */
export const sobraHa = () => (desde ? Math.max(1, agora() - desde) : 0);
/** A lista cheia expulsou esta pintura: se a sala ainda a usa, ela continua inteira e só sai quando a sala sair. */
export const expulsar = (t) => { t.userData.fora = true; vivas.add(t); sobrou(); };
/** Solta da placa as pinturas que `raiz` não mostra (sem `raiz`, todas: a placa caiu ou o 3D saiu da página). Elas continuam pintadas, à espera. Devolve quantas. */
export function varrer(raiz = null) {
  desde = 0; const usa = new Set(); if (raiz) raiz.traverse((m) => { for (const mt of [m.material].flat()) if (mt) for (const k of CAMPOS) if (mt[k]) usa.add(mt[k]); }); let n = 0;
  for (const t of vivas) { if (usa.has(t)) continue; t.dispose(); n++; if (t.userData.fora) vivas.delete(t); } return n;
}

/* ---------------------------------------------------------------- 3. a imagem que insiste */
/** Quanto se espera (ms) entre uma tentativa e outra, e depois de quantas quem espera (a foto) segue sem ela. */
const INSISTE = [500, 1500, 4000, 10000, 25000, 60000], LOGO = 3;
/**
 * Busca uma imagem e insiste se ela falhar. Devolve { img, espera, parar() }: `espera` acaba quando ela chega ou depois das primeiras
 * tentativas, e as outras seguem sozinhas (a última, quando a internet voltar). `aoChegar(img)` é chamado na hora em que ela chega.
 */
export function buscarImagem(url, aoChegar = null) {
  let n = 0, fim = false, solta = null; const e = { img: null, espera: new Promise((ok) => { solta = ok; }), parar() { fim = true; solta(); } };
  const pede = () => {
    if (fim || e.img) return; const i = new Image(); i.crossOrigin = "anonymous";
    i.onload = () => { if (fim || e.img) return; e.img = i; if (aoChegar) aoChegar(i); solta(); };
    i.onerror = () => { if (fim || e.img) return; if (++n >= LOGO) solta(); if (n <= INSISTE.length) setTimeout(pede, INSISTE[n - 1]); else if (typeof window !== "undefined" && window.addEventListener) window.addEventListener("online", () => { n = 0; pede(); }, { once: true }); }; i.src = url;
  };
  pede(); return e;
}

/** Um pedido qualquer à internet (o arquivo 3D de uma máquina), com mais algumas chances. */
export async function insistir(pede, vezes = 3) { for (let n = 0; ; n++) { try { return await pede(); } catch (e) { if (n >= vezes) throw e; await new Promise((ok) => setTimeout(ok, INSISTE[n])); } } }

/** A letra dos letreiros, com a mesma insistência: um arquivo de fonte que falhou não é pedido de novo pelo navegador, então a letra entra por outro pedido. */
export async function buscarFonte(nome, peso, texto = `${peso} 40px ${nome}`) {
  for (let n = 0; ; n++) {
    try { return (await document.fonts.load(texto)).length > 0; } catch { if (n >= INSISTE.length) return false; }
    await new Promise((ok) => setTimeout(ok, INSISTE[n]));
    const r = [...document.styleSheets].flatMap((s) => { try { return [...s.cssRules].filter((q) => q.type === 5 && q.style.getPropertyValue("font-family").replace(/["']/g, "") === nome && q.style.getPropertyValue("font-weight") === String(peso)).map((q) => [q, s.href || document.baseURI]); } catch { return []; } })[0]; if (!r) return false;
    const url = /url\(["']?([^"')]+)/.exec(r[0].style.getPropertyValue("src")); if (!url) return false;
    try { const f = new FontFace(nome, `url("${new URL(url[1], r[1]).href}?de_novo=${n + 1}")`, { weight: String(peso) }); await f.load(); document.fonts.add(f); return true; } catch { /* mais uma volta */ }
  }
}
