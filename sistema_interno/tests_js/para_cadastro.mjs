// A fila que transforma o desenho em Objeto 3D (LEIA-ME-V10, seção 200), sem tela. uso: node para_cadastro.mjs
//   a ordem dos pedidos, o que falha fica para depois com nome, três falhas seguidas não derrubam as outras, parar para,
//   "refazer este" manda refazer, sem repetir o começo, e o arquivo sai enxuto e do mesmo tamanho
const D = new URL("../static/interno/arquiteto/", import.meta.url), TRES = new URL("../../core/static/vendor/three/", import.meta.url);
let mal = 0, feitas = 0; const ok = (c, t) => { feitas++; if (c) return; mal++; console.log("FALHOU", t); };

// o mínimo da tela que o módulo pede para abrir
globalThis.window = globalThis; globalThis.document = { hidden: false, querySelector: () => null, createElement: () => ({ getContext: () => null, style: {} }), documentElement: { style: {}, dataset: {} }, addEventListener() {} };
globalThis.matchMedia = () => ({ matches: false, addEventListener() {} }); globalThis.innerWidth = 1366; globalThis.addEventListener = () => {};
const pedidos = []; let respostas = [];
globalThis.fetch = async (url, op) => {
  const c = Object.fromEntries([...op.body.entries()].map(([k, v]) => [k, v])); c.pular = op.body.getAll("pular"); pedidos.push(c);
  const r = respostas.shift() || { tarefa: null, faltam: 0 }, j = { ok: true, msg: "", ...r };
  return { ok: (r.status || 200) < 400, status: r.status || 200, headers: { get: () => "application/json" }, json: async () => j, text: async () => JSON.stringify(j) };
};
const P = await import(new URL("para-cadastro.js", D));

// quem desenha é o módulo de verdade; aqui as bibliotecas dizem se o desenho saiu (nenhuma: o desenho falha)
const quebradas = async () => { throw new Error("sem desenho"); };
const espera = async (vale) => { for (let i = 0; i < 400 && !vale(); i++) await new Promise((r) => setTimeout(r, 10)); };
const nova = (op = {}) => { const andou = []; pedidos.length = 0; const f = P.criarFila({ url: "/fila/", csrf: "x", bibliotecas: quebradas, catalogo: async () => ({ itens: [] }), aoAndar: (a) => andou.push(a), ...op }); return { f, andou, fase: (n) => andou.filter((a) => a.fase === n) }; };
const T = (id) => ({ tarefa: { tipo: "produto", id, nome: `Máquina ${id}`, objetos: [] }, faltam: 3 });
console.warn = () => {};

{
  respostas = [T(1), T(2), { tarefa: null, faltam: 2 }]; const { f, fase } = nova({ preferir: () => [7] }); f.comecar(); f.comecar(); await espera(() => fase("acabou").length);
  ok(pedidos.length === 3, `chamada duas vezes, a fila pediu ${pedidos.length} e não 3`); ok(pedidos[0].comeco === "1" && pedidos[1].comeco === "0", "o começo (que olha os projetos antigos) foi pedido mais de uma vez");
  ok(pedidos[2].pular.join() === "produto-1,produto-2", `o que falhou voltou para a fila: ${pedidos[2].pular}`); ok(fase("falhou").map((a) => a.tarefa.nome).join() === "Máquina 1,Máquina 2", "o que não saiu perdeu o nome");
  ok(!f.estado.rodando, "acabou e continua marcada como andando");
  respostas = [{ tarefa: null, faltam: 0 }]; f.comecar(); await espera(() => fase("acabou").length > 1); ok(pedidos[3].pular.length === 0, "começar de novo não tentou outra vez o que falhou");
}
{ respostas = [T(1), T(2), T(3), T(4), T(5)]; const { f, fase } = nova(); f.comecar(); await espera(() => fase("parou").length); ok(pedidos.length === 4 && !f.estado.rodando, `tudo falhando, a fila insistiu ${pedidos.length} vezes`); }
{ respostas = [{ status: 403, msg: "não pode" }]; const { f, fase } = nova(); f.comecar(); await espera(() => fase("parou").length); ok(pedidos.length === 1 && fase("parou")[0].erro.message === "não pode", "sem permissão, a fila insistiu"); }
{ respostas = [T(1), T(2)]; const { f, fase } = nova(); f.comecar(); await espera(() => fase("falhou").length); f.parar(); await new Promise((r) => setTimeout(r, 200)); ok(pedidos.length === 1 && fase("pausou").length === 1, "parar não parou"); }
{ respostas = [{ tarefa: null, faltam: 1 }]; const { f } = nova(); let e = null; try { await f.fazer("produto-9"); } catch (x) { e = x; } ok(pedidos[0].so === "produto-9" && pedidos[0].refazer === "1" && /já está fazendo/.test(e && e.message), "refazer o que outra pessoa pegou não avisou"); }
{ let livre = false; respostas = []; const { f, fase } = nova({ livre: () => livre }); f.comecar(); await new Promise((r) => setTimeout(r, 300)); ok(pedidos.length === 0, "a pessoa mexendo e a fila trabalhando"); f.parar(); ok(fase("acabou").length === 0, ""); }

// no celular e na tela estreita, nada começa
globalThis.innerWidth = 390; ok(P.serve() === false, "serve() disse sim na tela do celular"); globalThis.innerWidth = 1366; globalThis.matchMedia = () => ({ matches: true, addEventListener() {} }); ok(P.serve() === false, "serve() disse sim no toque");

// a forma enxuta tem os mesmos triângulos, no mesmo lugar, com muito menos pontos
{
  const L = await import(new URL("three.module.min.js", TRES)), U = await import(new URL("BufferGeometryUtils.js", TRES)), g = new L.CylinderGeometry(0.4, 0.4, 1.8, 32, 6).toNonIndexed(), q = P.enxugar(L, U, g, false);
  g.computeBoundingBox(); q.computeBoundingBox(); ok(q.index.count === g.attributes.position.count, "perdeu triângulo"); ok(q.attributes.position.count < g.attributes.position.count / 2, "não juntou os pontos"); ok(!q.attributes.uv && q.attributes.normal.array instanceof Int8Array, "o que não se usa foi junto");
  ok(q.boundingBox.min.distanceTo(g.boundingBox.min) < 1e-3 && q.boundingBox.max.distanceTo(g.boundingBox.max) < 1e-3, "mudou de tamanho"); ok(!!P.enxugar(L, U, g, true).attributes.uv, "a imagem ficou sem o UV"); ok(!!g.attributes.uv, "mexeu na forma do desenho");
}
console.log(`${feitas} conferências, ${mal} falhas`); process.exit(mal ? 1 : 0);
