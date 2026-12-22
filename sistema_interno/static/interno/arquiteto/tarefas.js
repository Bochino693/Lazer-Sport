/* O que pode ser feito fora da tela (trabalho.js) -- e na própria tela, no navegador sem Worker. */
import { pensar, mesclar } from "./pensar.js";
import { sugerir, acertarTudo } from "./espaco.js";
export const TAREFAS = {
  pensar: (p, c, aoAndar) => pensar(p, c, { aoAndar }),
  mesclar: (p, c, aoAndar) => mesclar(p, c, { aoAndar }),
  sugerir: ({ doc, ...op }, c, aoAndar) => sugerir(doc, c, { ...op, aoAndar: (f) => aoAndar({ f }) }),
  arrumar: ({ doc }, c) => acertarTudo(doc, c),
};
