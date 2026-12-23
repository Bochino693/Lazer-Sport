// Mexer nas partes do parque e dos outros brinquedos, em Node, sem tela (LEIA-ME-V10, seção 211). uso: node mexer.mjs <parte>
//   arrastar  toda atração, de todo parque, para todo lugar: vale quase sempre, nada some, nada se atravessa, nada sai da malha
//   costas    o basquete solto na outra parede se vira para ela; a rampa se vira para a espuma; a piscina leva as rampas
//   tamanho   puxar a beira, pôr e tirar: a cama se ajeita em volta
//   escada    a escada da entrada nunca some: soltar, pôr ou trocar em cima dela a manda para outra beira, e a última não se tira
//   outros    no brinquedão e no mundo, soltar em cima de outra parte do mesmo tamanho troca as duas
const D = new URL("../static/interno/arquiteto/", import.meta.url), traz = (f) => import(new URL(f, D)), [parte] = process.argv.slice(2);
let mal = 0, feitas = 0; const ok = (c, t) => { feitas++; if (c) return; mal++; if (mal <= 20) console.log("FALHOU", t); };
const X = await traz("mexer.js"), B = await traz("blocos.js"), M = await traz("motor.js"), copia = (v) => JSON.parse(JSON.stringify(v));
const bate = (a, b) => a.x < b.x + b.w && a.x + a.w > b.x && a.z < b.z + b.d && a.z + a.d > b.z, conta = (l) => { const c = {}; for (const b of l) if (b.t !== "camas") c[b.t] = (c[b.t] || 0) + 1; return JSON.stringify(Object.entries(c).sort()); }, mostra = (b) => `${b.t} ${b.w}×${b.d} em ${b.x},${b.z}`;
const certo = (o, l, onde) => { for (let i = 0; i < l.length; i++) { const a = l[i]; ok(a.x >= 0 && a.z >= 0 && a.x + a.w <= o.nx && a.z + a.d <= o.nz && a.w > 0 && a.d > 0, `${onde}: ${mostra(a)} saiu da malha`); for (let j = i + 1; j < l.length; j++) if (o.area === "parque" ? bate(a, l[j]) : !B.cabeBloco(a, [l[j]], o.nx, o.nz)) ok(false, `${onde}: ${mostra(a)} em cima de ${mostra(l[j])}`); } };
const parques = () => [[4, 5], [5, 4], [6, 5], [8, 6], [10, 6]].flatMap(([nx, nz]) => [1, 2, 3].map((s) => ({ ...M.novoParque(nx * 2, nz * 2, 4.2, s * 7), id: "p", x: 0, z: 0 })));

const PARTES = {
  async arrastar() {
    let sim = 0, nao = 0; for (const o of parques()) for (const b of o.blocos.filter((q) => q.t !== "camas" && q.t !== "entrada")) for (let z = 0; z <= o.nz - 1; z += 1) for (let x = 0; x <= o.nx - 1; x += 1) {
      const antes = JSON.stringify(o.blocos), onde = `${o.nx}×${o.nz}, ${mostra(b)} para ${x},${z}`, r = X.planoDeMover(o, b, x, z); ok(JSON.stringify(o.blocos) === antes, `${onde}: planejar mexeu no parque`); if (!r) { nao++; continue; } sim++; certo(o, r.blocos, onde); ok(conta(r.blocos) === conta(o.blocos), `${onde}: sumiu ou nasceu atração`); ok(r.blocos.includes(r.b), `${onde}: a atração da vez não está na planta`);
      const area = (l) => l.reduce((s, q) => s + q.w * q.d, 0); ok(area(r.blocos) >= area(o.blocos) * 0.7, `${onde}: o parque ficou com buraco (${area(o.blocos)} para ${area(r.blocos)} módulos)`);
    } console.log(`${sim} valeram, ${nao} não`); ok(sim / (sim + nao) > 0.85, `só ${Math.round((100 * sim) / (sim + nao))}% dos arrastos valeram`);
  },
  async costas() {
    const o = { area: "parque", nx: 5, nz: 5, blocos: [{ t: "basquete", x: 0, z: 1, w: 1, d: 3, vira: "esq" }, { t: "camas", x: 1, z: 1, w: 4, d: 3 }, { t: "entrada", x: 4, z: 4, w: 1, d: 1, vira: "frente" }] };
    let r = X.planoDeMover(o, o.blocos[0], 2, -0.3); ok(r && r.b.vira === "tras" && r.b.w === 3 && r.b.d === 1 && r.b.z === 0, `no fundo: ${JSON.stringify(r && r.b)}`); r = X.planoDeMover(o, o.blocos[0], 4.4, 1); ok(r && r.b.vira === "dir" && r.b.x === 4 && r.b.d === 3, `na direita: ${JSON.stringify(r && r.b)}`); r = X.planoDeMover(o, o.blocos[0], 0.1, 0.2); ok(r && r.b.vira === "esq" && r.b.x === 0 && r.b.z === 0, `na mesma parede: ${JSON.stringify(r && r.b)}`);
    const p = { area: "parque", nx: 6, nz: 5, blocos: [{ t: "fosso", x: 0, z: 0, w: 3, d: 1 }, { t: "rampa", x: 0, z: 1, w: 2, d: 1, vira: "tras" }, { t: "pulo", x: 2, z: 1, w: 1, d: 1, vira: "tras" }, { t: "camas", x: 3, z: 0, w: 3, d: 4 }, { t: "camas", x: 0, z: 2, w: 3, d: 2 }, { t: "entrada", x: 5, z: 4, w: 1, d: 1, vira: "frente" }] };
    r = X.planoDeMover(p, p.blocos[0], 3, 0); const cai = r && r.blocos.filter((b) => b.t === "rampa" || b.t === "pulo"); ok(r && r.levou.length === 2 && cai.every((b) => b.z === 1 && b.x >= 3), `a piscina foi sem as rampas: ${JSON.stringify(cai)}`); if (r) certo(p, r.blocos, "piscina");
    const q = { area: "parque", nx: 5, nz: 4, blocos: [{ t: "fosso", x: 0, z: 0, w: 1, d: 3 }, { t: "rampa", x: 3, z: 1, w: 1, d: 1, vira: "tras" }] }; r = X.planoDeMover(q, q.blocos[1], 1, 1); ok(r && r.b.vira === "esq", `a rampa ao lado da espuma ficou virada para ${r && r.b.vira}`);
  },
  async tamanho() {
    for (const o of parques()) {
      for (const t of ["basquete", "cotonete", "wipeout", "fosso", "ninja", "paredao"]) { const r = X.planoDePor(o, { t }), onde = `${o.nx}×${o.nz}, pôr ${t}`; if (o.nx * o.nz >= 24) ok(r, `${onde}: não achou lugar`); if (!r) continue; certo(o, r.blocos, onde); ok(r.blocos.filter((b) => b.t === t).length === o.blocos.filter((b) => b.t === t).length + 1, onde); ok(r.blocos.some((b) => b.t === "entrada") === o.blocos.some((b) => b.t === "entrada"), `${onde}: comeu a entrada`); }
      for (const b of o.blocos.filter((q) => q.t !== "entrada")) { const r = X.planoDeTirar(o, b); ok(r && !r.blocos.includes(b), `tirar ${mostra(b)}`); if (r) certo(o, r.blocos, `tirar ${mostra(b)}`); for (const q of [{ x: b.x, z: b.z, w: b.w + 1, d: b.d }, { x: b.x, z: b.z, w: b.w, d: b.d + 1 }, { x: b.x, z: b.z, w: b.w - 1, d: b.d }]) { const m = X.planoDeMedir(o, b, q); if (m) { certo(o, m.blocos, `medir ${mostra(b)} para ${q.w}×${q.d}`); ok(conta(m.blocos) === conta(o.blocos), `medir ${mostra(b)}: sumiu atração`); } } }
    }
    const o = { area: "parque", nx: 4, nz: 4, blocos: [{ t: "camas", x: 0, z: 0, w: 4, d: 3 }, { t: "entrada", x: 3, z: 3, w: 1, d: 1, vira: "frente" }] }, r = X.planoDePor(o, { t: "basquete" }), s = r && X.planoDeTirar({ ...o, blocos: r.blocos }, r.b); ok(s && s.blocos.filter((b) => b.t === "camas").reduce((a, b) => a + b.w * b.d, 0) === 12, `pôr e tirar tem de devolver as camas: ${JSON.stringify(s && s.blocos)}`);
  },
  async escada() {
    const temEscada = (o, l, onde) => { const e = l.filter((b) => b.t === "entrada"); ok(e.length >= 1, `${onde}: a escada sumiu`); for (const b of e) ok({ frente: b.z + b.d === o.nz, tras: b.z === 0, esq: b.x === 0, dir: b.x + b.w === o.nx }[b.vira || "frente"], `${onde}: a escada ${JSON.stringify(b)} não está virada para fora`); };
    let sim = 0, nao = 0; for (const o of parques()) {
      const e = o.blocos.find((b) => b.t === "entrada"), onde = `${o.nx}×${o.nz}`, vale = (r, t) => { if (!r) { nao++; return; } sim++; certo(o, r.blocos, `${onde}, ${t}`); temEscada(o, r.blocos, `${onde}, ${t}`); };
      ok(X.planoDeTirar(o, e) === null, `${onde}: a última escada foi tirada`); for (const b of o.blocos.filter((q) => q !== e)) { vale(X.planoDeMover(o, b, e.x, e.z), `${mostra(b)} solto na escada`); vale(X.planoDeTrocar(o, b, "camas"), `${mostra(b)} virou cama`); }
      for (const t of ["camas", "basquete", "fosso", "cotonete"]) { const r = X.planoDePorEm(o, { t }, e.x + 0.5, e.z + 0.5); ok(t !== "camas" || r, `${onde}: a cama não entrou no lugar da escada`); vale(r, `pôr ${t} em cima da escada`); }
      const troca = X.planoDeTrocar(o, e, "camas"); ok(troca && troca.b.t === "camas", `${onde}: trocar a escada por cama`); vale(troca, "a escada trocada por cama");
      const sem = { ...o, blocos: o.blocos.filter((q) => q !== e) }; ok(X.semEscada(sem) && !X.semEscada(o), `${onde}: não viu que falta a escada`); const volta = X.planoDaEscada(sem); ok(volta, `${onde}: a escada não voltou`); vale(volta, "a escada de volta");
    } console.log(`${sim} com a escada no lugar, ${nao} sem jeito`); ok(sim / (sim + nao) > 0.85, `só ${sim} de ${sim + nao}`);
  },
  async outros() {
    const o = { area: "blocos", nx: 8, nz: 4, alto: 3, blocos: [{ t: "piscina", x: 0, z: 0, w: 2, d: 2 }, { t: "lojas" in B.BLOCOS ? "lojas" : "loja", x: 4, z: 0, w: 2, d: 2 }] }, r = X.planoDeMover(o, o.blocos[0], 4, 0); ok(r && r.b.x === 4 && r.blocos.find((b) => b !== r.b).x === 0, `não trocou: ${JSON.stringify(r)}`); ok(X.planoDeMover(o, o.blocos[0], 2, 2).b.x === 2, "o lugar livre tem de valer");
    let n = 0; for (const area of ["blocos", "mundo"]) for (const m of Object.values(B.modelosDa(area)).slice(0, 5)) { const q = { ...M.novaArea(area, m.w, m.d), ...copia(m), area }; if (!q.nx) B.ajustarMalha(q); for (const b of q.blocos.slice(0, 8)) for (let z = 0; z < q.nz; z += 2) for (let x = 0; x < q.nx; x += 2) { const p = X.planoDeMover(q, b, x, z); if (!p) continue; n++; certo(q, p.blocos, `${area}: ${mostra(b)} para ${x},${z}`); ok(p.blocos.length === q.blocos.length, `${area}: sumiu bloco`); } } ok(n > 20, `só ${n} arrastos nos outros brinquedos`);
  },
};
for (const k of parte ? [parte] : Object.keys(PARTES)) { const t = Date.now(); await PARTES[k](); console.log(k, Date.now() - t, "ms"); } console.log(`${feitas} conferências, ${mal} falhas`); process.exit(mal ? 1 : 0);
