/* O arrumador numa linha de trabalho à parte: a tela não trava enquanto ele procura as plantas. */
import { projetar } from "./motor.js";
self.onmessage = (e) => {
  const { n, espaco, programa, catalogo, op } = e.data;
  try { self.postMessage({ n, ideias: projetar(espaco, programa, catalogo, { ...op, aoAndar: (f) => self.postMessage({ n, andou: f }) }) }); } catch (erro) { self.postMessage({ n, erro: String((erro && erro.message) || erro) }); }
};
