/* ======================================================================
   A INTELIGÊNCIA ARTIFICIAL QUE DESENHA O PARQUE: ela põe casa por casa
   (servidor: ia_parque.desenhar_parque), aqui a planta é conferida com a
   mesma régua das plantas da casa (parque-planta.js, problemasDaPlanta) e o
   que está errado volta escrito, para ela consertar. O que passa vai para o
   gerador em `opcoes.parque.plantas` e concorre com a planta da casa.

     desenharParque(E, ped, { linhas, fixos, disse, vivo, diga })
        → [{ linha, ideia, nx, nz, w, d, blocos, nota, chave }]
   ====================================================================== */
import { parqueQueCabe, prepararSala } from "./motor.js";
import { blocosDoEsboco, limparEsboco, TAMANHO } from "./esboco.js";
import { plantaPronta, problemasDaPlanta } from "./parque-planta.js";

/** Quantas vezes a mesma planta volta para conserto. */
export const VOLTAS = 2;
const temParque = (P) => (P.principal || []).includes("parque") || (P.pesos || {}).parque > 0;

/** A planta da inteligência artificial que está dentro desta ideia, se alguma entrou: { ideia, … } ou null. */
export const plantaUsada = (plantas, objetos) => { for (const o of objetos) { const p = plantaPronta(plantas, o); if (p) return p; } return null; };

/** Confere uma planta da inteligência artificial: { blocos, nota, problemas, grave }. */
export function conferirPlanta(esb, { itens = [], evita = [] } = {}) {
  const e = limparEsboco(esb); if (!e) return { blocos: [], nota: -99, problemas: ["A planta veio fora da grade."], grave: true }; const { blocos, avisos } = blocosDoEsboco(e), r = problemasDaPlanta(blocos, e.nx, e.nz, { itens, evita });
  return { blocos, nota: r.nota, problemas: [...new Set([...avisos, ...r.problemas])], grave: r.grave };
}

export async function desenharParque(E, ped, { linhas, fixos = [], disse = "", vivo = () => true, diga = () => {} }) {
  const P = ped.programa, op = (P.opcoes || {}).parque || {}; if (op.planta || !temParque(P)) return [];
  const w = P.pesos || {}, total = Object.values(w).reduce((a, b) => a + (b > 0 ? b : 0), 0) || 1, m = parqueQueCabe(E.doc.espaco, E.catalogo, { fixos, apoio: P.apoio || [], parte: Math.max(0.3, Math.min(0.66, (0.8 * ((w.parque || 0) + ((P.principal || []).includes("parque") ? w.principal || 0 : 0))) / total)) }); if (!m || m.nx > TAMANHO.max || m.nz > TAMANHO.max || Math.min(m.nx, m.nz) < TAMANHO.min || m.nx * m.nz < 12) return [];
  const regua = { itens: op.itens || [], evita: P.nao || [] }, prontas = new Map(), mede = { w: m.w, d: m.d }, base = { nx: m.nx, nz: m.nz, pe: prepararSala(E.doc.espaco).pe, tem_que_ter: regua.itens, nao_quer: regua.evita, disse: disse.slice(0, 400) }; let faltam = [...linhas], consertar = null, consertei = 0;
  for (let v = 0; v <= VOLTAS && faltam.length; v++) {
    let r; try { r = await E.pedir("desenhar_parque", { pedido: JSON.stringify({ ...base, linhas: faltam, ...(consertar ? { para_consertar: consertar } : {}) }) }); } catch (e) { if (!prontas.size) throw e; break; } if (!vivo()) return [];
    consertar = []; for (const p of r.plantas || []) { const c = conferirPlanta(p.esboco, regua); if (c.grave) { consertar.push({ linha: p.linha, esboco: p.esboco, problemas: c.problemas }); continue; } if (v) consertei++; prontas.set(p.linha, { linha: p.linha, ideia: p.ideia || "", nx: m.nx, nz: m.nz, ...mede, blocos: c.blocos, nota: Math.round(c.nota), chave: `${p.linha}|${JSON.stringify(p.esboco.casas)}` }); }
    faltam = consertar.map((p) => p.linha); if (faltam.length && v < VOLTAS) diga(`Conferi a planta que ela desenhou e devolvi para conserto: ${consertar[0].problemas[0]}`);
  }
  if (prontas.size) diga(`Ela desenhou ${prontas.size === 1 ? "uma planta" : prontas.size + " plantas"} em ${m.nx} × ${m.nz} módulos${consertei ? ", com conserto" : ""}. ${prontas.size === 1 ? "Passou" : "Passaram"} na conferência.`); return [...prontas.values()];
}
