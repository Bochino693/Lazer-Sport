// Quem pede trampolim recebe um parque de trampolim, em Node, sem tela (LEIA-ME-V10, seção 211). uso: node trampolim.mjs <parte> <catalogo.json>
//   ideias   as três ideias, em salas de 80 a 400 m²: só o parque como brinquedo, com basquete, atrações diversas e a sala aproveitada
//   recusa   "sem basquete" vale, e o que a pessoa não quer nunca entra
//   tema     o tema pedido vale nas três linhas, e o nome e a história falam dele, nunca do outro
import { readFileSync } from "node:fs";
const D = new URL("../static/interno/arquiteto/", import.meta.url), traz = (f) => import(new URL(f, D)), [parte, arquivo] = process.argv.slice(2), cat = JSON.parse(readFileSync(arquivo, "utf8"));
let mal = 0, feitas = 0; const ok = (c, t) => { feitas++; if (c) return; mal++; if (mal <= 20) console.log("FALHOU", t); }, copia = (v) => JSON.parse(JSON.stringify(v));
const M = await traz("motor.js"), P = await traz("pensar.js"), { TEMAS } = await traz("casa.js"), { BLOCOS_DO_PARQUE, montarParque } = await traz("parque.js");
const pensar = (sala, programa, rodada = 0, folego = 0.5) => P.pensar({ espaco: M.salaRetangular(...sala), programa: { ...copia(M.PROGRAMAS.parque), ...programa }, licoes: [], rodada, folego }, cat).ideias;
const areas = (i) => i.objetos.filter((o) => o.tipo === "area"), parqueDa = (i) => areas(i).find((o) => o.area === "parque"), tipos = (o) => new Set(o.blocos.map((b) => b.t).filter((t) => !["camas", "entrada", "vao"].includes(t)));

const PARTES = {
  ideias() {
    let basquete = 0, todas = 0; for (const sala of [[10, 8, 3.6], [15, 10, 4.2], [12, 12, 4], [20, 20, 5]]) for (const rodada of [0, 1]) for (const i of pensar(sala, {}, rodada)) {
      const quem = `${sala.join("×")} ${i.linha}, ${i.nome}`, o = parqueDa(i), m2 = sala[0] * sala[1]; todas++; ok(!!o, `${quem}: sem parque nenhum`); if (!o) continue;
      ok(areas(i).every((a) => a.area === "parque"), `${quem}: veio ${areas(i).map((a) => a.area)} no meio do trampolim`); ok(!i.objetos.some((q) => q.tipo === "elemento"), `${quem}: veio peça solta de outro brinquedo`);
      const t = tipos(o), n = o.blocos.filter((b) => b.t === "entrada").length; if (t.has("basquete")) basquete++; ok(t.size >= 3, `${quem}: só ${[...t]}`); ok(n >= 1, `${quem}: sem escada`); ok(o.w * o.d >= m2 * 0.38, `${quem}: o parque ocupa ${Math.round((100 * o.w * o.d) / m2)}% da sala`);
      ok(!montarParque(o.w, o.d, sala[2], 1, copia(o.blocos), o.nx, o.nz, {}).avisos.some((a) => /Falta|sem acesso|precisa/.test(a)), `${quem}: ${montarParque(o.w, o.d, sala[2], 1, copia(o.blocos), o.nx, o.nz, {}).avisos}`);
    }
    ok(todas >= 24, `${todas} ideias`); ok(basquete === todas, `${basquete} de ${todas} com basquete`); console.log(`${basquete} de ${todas} com basquete`);
  },
  recusa() {
    for (const evita of [["basquete"], ["wipeout", "tirolesa"], ["ninja"]]) for (const i of pensar([15, 10, 4.2], { nao: evita })) { const o = parqueDa(i); ok(o && !evita.some((k) => tipos(o).has(k)), `${i.linha}, sem ${evita}: veio ${o ? [...tipos(o)] : "nada"}`); }
    ok(BLOCOS_DO_PARQUE.basquete && BLOCOS_DO_PARQUE.wipeout, "o nome da atração mudou, e a recusa não confere mais nada");
  },
  tema() {
    const DE_QUEM = { selva: /selva|cip[óo]|clareira/i, vulcao: /vulc|erup|lava|cratera/i, luznegra: /luz negra|sala escura/i, circo: /picadeiro|trupe|lona/i, espaco: /planeta|\blua\b|crateras/i, turbo: /turbo/i, minicidade: /cidadezinha|à noite/i, macaron: /macaron|doce claro/i };
    let outras = 0; for (const tema of ["selva", "turbo", "luznegra"]) for (const [rodada, programa] of [[0, {}], [1, {}], [0, copia(M.PROGRAMAS.completo)]]) for (const i of pensar([14, 11, 4.2], { ...programa, temas: [tema] }, rodada, 0.35)) {
      const texto = [i.nome, i.porque[0]].join(" "); ok(i.tema === tema, `pediu ${tema} e a linha ${i.linha} veio em ${i.tema}`); for (const [t, re] of Object.entries(DE_QUEM)) if (t !== tema) { outras++; ok(!re.test(texto), `com o tema ${TEMAS[tema].nome}, ${i.linha} conta a história de ${t}: ${texto}`); }
    } ok(outras > 150, `só ${outras} textos lidos`);
  },
};
if (!PARTES[parte]) { console.log("partes:", Object.keys(PARTES).join(", ")); process.exit(2); }
const t0 = Date.now(); PARTES[parte](); console.log(`${parte}: ${feitas} conferências, ${mal} falhas, ${Date.now() - t0} ms`); process.exit(mal ? 1 : 0);
