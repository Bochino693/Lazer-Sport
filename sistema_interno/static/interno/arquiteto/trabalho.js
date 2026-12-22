/* A cabeça da Arquiteta numa linha de trabalho à parte: a tela não trava enquanto ela pensa. */
import { TAREFAS } from "./tarefas.js";
self.onmessage = (e) => {
  const { n, tarefa, pedido, catalogo } = e.data;
  try { self.postMessage({ n, r: TAREFAS[tarefa](pedido, catalogo, (a) => self.postMessage({ n, andou: a })) }); } catch (erro) { console.error(erro); self.postMessage({ n, erro: String((erro && erro.message) || erro) }); }
};
